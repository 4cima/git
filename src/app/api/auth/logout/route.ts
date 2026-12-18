import { NextRequest, NextResponse } from 'next/server';
import { killSession, SESSION_COOKIE } from '@/lib/auth-server';
import { isSafeNext, isStreamUrl } from '@/lib/safe-next';

export async function GET(req: NextRequest) {
  // حماية من الخروج الإجباري: صورة/سكريبت/إطار مخفي من موقع تاني كان يقدر
  // يطلّع الزائر. المسموح: فتح الصفحة نفسها (رابط خروج — من 4cima.stream كمان)
  // أو fetch من نفس الموقع. المتصفحات القديمة من غير Sec-Fetch-* بتعدّي زي الأول.
  const dest = req.headers.get('sec-fetch-dest');
  const site = req.headers.get('sec-fetch-site');
  if (dest && dest !== 'document' && site !== 'same-origin') {
    return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }

  await killSession(req);
  // Optional post-logout redirect: 4cima.stream / 4cima.com / relative "/".
  // When returning to the player, session params (who/avatar/pt) are stripped
  // so no stale identity remains in the URL.
  const next = req.nextUrl.searchParams.get('next') || '';
  let target = '/';
  if (isSafeNext(next)) {
    if (isStreamUrl(next)) {
      try {
        const u = new URL(next);
        u.searchParams.delete('who');
        u.searchParams.delete('avatar');
        u.searchParams.delete('pt');
        target = u.toString();
      } catch {
        target = '/';
      }
    } else {
      target = next;
    }
  }
  const res = NextResponse.redirect(new URL(target, req.url));
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
