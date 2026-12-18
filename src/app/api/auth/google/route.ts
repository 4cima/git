import { NextRequest, NextResponse } from 'next/server';
import { beginGoogleAuth } from '@/lib/auth-server';
import { guardEdge } from '@/lib/rateLimit';
import { isSafeNext } from '@/lib/safe-next';

export async function GET(req: NextRequest) {
  // حد بداية تسجيل الدخول — نفس دلو callback (20/دقيقة لكل IP) فمحاولة دخول
  // كاملة بتاخد 2 (بدء + رجوع) = 10 محاولات/دقيقة (تدقيق أمني 2026-10-04).
  const limited = await guardEdge(req, 'auth', 20);
  if (limited) return limited;
  const origin = new URL(req.url).origin;
  const auth   = await beginGoogleAuth(origin);
  const res    = NextResponse.redirect(auth.url);
  const host = new URL(req.url).hostname;
  const isLocalhost = host === 'localhost' || host === '127.0.0.1';

  // Optional post-login redirect target. Allowed: 4cima.stream, 4cima.com
  // (absolute) or a relative path starting with a single "/" — anything else
  // (including "//host" and "/\host") is rejected (open-redirect protection).
  // Stored in a short-lived httpOnly cookie.
  const next = req.nextUrl.searchParams.get('next') || '';
  if (isSafeNext(next)) {
    res.cookies.set('auth_next', next, {
      httpOnly: true,
      secure:   !isLocalhost,
      sameSite: 'lax',
      path:     '/',
      maxAge:   600, // ten minutes
    });
  }

  res.cookies.set('oauth_state', auth.state, {
    httpOnly: true,
    secure:   !isLocalhost, // false on localhost, true on production
    sameSite: 'lax',
    path:     '/',
    maxAge:   600,
  });
  return res;
}
