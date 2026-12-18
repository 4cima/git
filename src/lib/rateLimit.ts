/**
 * src/lib/rateLimit.ts
 * Lightweight in-memory fixed-window rate limiter (per instance).
 * Good enough for light abuse protection on public ad endpoints.
 */
import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

// Periodic cleanup to avoid unbounded growth
let lastSweep = Date.now();
function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt < now) buckets.delete(key);
  }
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; remaining: number } {
  const now = Date.now();
  sweep(now);

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1 };
  }

  if (bucket.count >= limit) {
    return { allowed: false, remaining: 0 };
  }

  bucket.count += 1;
  return { allowed: true, remaining: limit - bucket.count };
}

/** Stable client key without storing raw IPs: hash of ip+UA. */
export function clientKey(request: Request, bucket: string): string {
  const ip =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-real-ip') ||
    'unknown';
  const ua = request.headers.get('user-agent') || '';
  let hash = 0;
  const raw = `${ip}|${ua}`;
  for (let i = 0; i < raw.length; i++) {
    hash = ((hash << 5) - hash + raw.charCodeAt(i)) | 0;
  }
  return `${bucket}:${hash.toString(36)}`;
}

/**
 * جاهز للاستخدام في المسارات — أول سطر في الهاندل قبل أي استعلام D1:
 * يرجّع رد 429 جاهز لو عدّى الحد، أو null لو مسموح.
 * نفس شكل رد ads/serve حرفيًا (error: 'rate_limited' + no-store).
 */
export function guard(
  request: Request,
  bucket: string,
  limit: number,
  windowMs = 60_000,
): Response | null {
  const rl = rateLimit(clientKey(request, bucket), limit, windowMs);
  if (rl.allowed) return null;
  return NextResponse.json(
    { error: 'rate_limited', remaining: 0 },
    { status: 429, headers: { 'Cache-Control': 'private, no-store' } },
  );
}

type EdgeLimiter = { limit: (opts: { key: string }) => Promise<{ success: boolean }> };

/**
 * حارس للمسارات الحساسة (الدخول، رسائل الزوار، حذف الحساب): بيستخدم ربط
 * SENSITIVE_RATE_LIMITER (Rate Limiting API — مشترك بين كل نسخ العامل في نفس
 * الموقع الجغرافي، 10 طلبات/دقيقة لكل مفتاح) لو متاح، وبعده الحارس المحلي
 * العادي بالحد المطلوب. أي فشل في الربط = نكمل بالمحلي (مانقفلش الموقع بخطأ).
 */
export async function guardEdge(
  request: Request,
  bucket: string,
  limit: number,
  windowMs = 60_000,
): Promise<Response | null> {
  try {
    const env = getCloudflareContext().env as unknown as { SENSITIVE_RATE_LIMITER?: EdgeLimiter };
    const limiter = env?.SENSITIVE_RATE_LIMITER;
    if (limiter?.limit) {
      const res = await limiter.limit({ key: clientKey(request, bucket) });
      if (res && res.success === false) {
        return NextResponse.json(
          { error: 'rate_limited', remaining: 0 },
          { status: 429, headers: { 'Cache-Control': 'private, no-store' } },
        );
      }
    }
  } catch {
    /* الربط مش متاح (تشغيل محلي) — الحارس المحلي تحت كافي */
  }
  return guard(request, bucket, limit, windowMs);
}
