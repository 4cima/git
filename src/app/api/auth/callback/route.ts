import { NextRequest, NextResponse } from 'next/server';
import { handleAuthCallback, SESSION_COOKIE, SESSION_MAX_AGE } from '@/lib/auth-server';
import { signPlayerToken } from '@/lib/player-bridge';
import { guardEdge } from '@/lib/rateLimit';
import { isSafeNext, isStreamUrl } from '@/lib/safe-next';

export async function GET(req: NextRequest) {
  // نفس دلو /api/auth/google — الفحص الأول في handleAuthCallback هو حالة
  // state الكوكي، والحد هنا بيمنع العبث قبل أي قراءة D1 (تدقيق 2026-10-04).
  const limited = await guardEdge(req, 'auth', 20);
  if (limited) return limited;
  const result = await handleAuthCallback(req);

  if (!result?.sessionId) {
    const res = NextResponse.redirect(new URL('/login?error=google', req.url));
    res.cookies.delete('oauth_state');
    return res;
  }

  // اسم الدومين نفسه (مش أي جزء من الرابط): ?x=localhost كانت بتشيل secure من الكوكي
  const host = new URL(req.url).hostname;
  const isLocalhost = host === 'localhost' || host === '127.0.0.1';

  // Post-login redirect target — validated on read (stream, 4cima.com or
  // relative path starting with "/" only; open-redirect protection).
  const rawNext = req.cookies.get('auth_next')?.value || '';
  const nextOk = isSafeNext(rawNext);
  const toStream = nextOk && isStreamUrl(rawNext);
  const display = result.user?.name?.trim() || '';
  // الصورة بتتبعت في الـURL — نقبل بس رابط https قصير (صورة Google). صورة
  // data:URL المرفوعة من المستخدم (حتى 1MB base64) كانت بتنفخ الرابط والتوكن
  // لمئات الكيلوبايت فيرفضه 4cima.stream/الحافة (414/431) ويتكسر الرجوع للمشغّل.
  const rawAvatar = (result.user?.avatar_url || '').trim();
  const avatarUrl = /^https:\/\//i.test(rawAvatar) && rawAvatar.length <= 512 ? rawAvatar : '';
  let target = '/';
  if (nextOk) {
    if (toStream) {
      // Back to the player: display name + avatar (public values) plus the
      // short-lived signed player bridge token for the watch-page heart.
      // بنبني الرابط بـURL بدل لصق نص — عشان لو فيه #fragment ما تنزلقش
      // الباراميترات جواه.
      try {
        const u = new URL(rawNext);
        if (display) u.searchParams.set('who', display);
        if (avatarUrl) u.searchParams.set('avatar', avatarUrl);
        try {
          u.searchParams.set('pt', await signPlayerToken({ ...result.user!, avatar_url: avatarUrl }));
        } catch { /* no bridge */ }
        target = u.toString();
      } catch {
        target = '/';
      }
    } else {
      target = rawNext;
    }
  }

  const res = NextResponse.redirect(new URL(target, req.url));
  res.cookies.set(SESSION_COOKIE, result.sessionId, {
    httpOnly: true,
    secure:   !isLocalhost, // false on localhost, true on production
    sameSite: 'lax',
    path:     '/',
    maxAge:   SESSION_MAX_AGE,
  });
  res.cookies.delete('oauth_state');
  res.cookies.delete('auth_next');
  return res;
}
