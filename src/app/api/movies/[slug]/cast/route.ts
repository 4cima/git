import { NextRequest, NextResponse } from 'next/server'
import { resolveCanonicalSlug } from '@/lib/slug-resolve'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || 'http://127.0.0.1:8787'
    const { slug } = await params
    /* المرحلة 2 بند 3: حلّ أي صيغة سلاج إلى السلاج القانوني قبل التمرير للـ worker
       (يحفظ حظوظ أي صيغة قديمة/احتياطية، وبالنهاية يعمل النداء للسلاج المخزّن). */
    const canonical = await resolveCanonicalSlug(slug, 'movies').catch(() => null)
    const target = canonical || slug
    // limit: عدد صحيح 1..50 فقط — القيمة الخام كانت بتتمرّر للـworker كما هي
    const rawLimit = Number.parseInt(request.nextUrl.searchParams.get('limit') || '8', 10)
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 50) : 8
    // encodeURIComponent: Next بيفك ترميز الـslug (%2e%2e%2f → ../) فكان ممكن
    // يتحوّل الطلب لمسار تاني في الـworker. الترميز بيخلّيه جزء مسار واحد.
    const response = await fetch(`${WORKER_URL}/api/movies/${encodeURIComponent(target)}/cast?limit=${limit}`)
    if (!response.ok) return NextResponse.json({ data: [] }, { status: 200 })
    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ data: [] }, { status: 200 })
  }
}
