/**
 * src/lib/requireAdmin.ts
 * Same protection as src/middleware.ts for /api/admin:
 * admin/supervisor session only (Google sign-in). Password login (Basic Auth) was removed 2026-12-17.
 * Returns a 401 NextResponse when unauthorized, or null when allowed.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-server';

export async function requireAdmin(request: Request): Promise<NextResponse | null> {
  try {
    const user = await getCurrentUser(request as NextRequest);
    if (user && (user.role === 'admin' || user.role === 'supervisor')) {
      return null;
    }
  } catch (error) {
    console.error('requireAdmin: session check failed:', error);
  }

  return NextResponse.json(
    { error: 'Unauthorized — admin session required' },
    { status: 401 },
  );
}

/**
 * Admin only (المشرف supervisor مرفوض): للعمليات اللي بتغيّر الصلاحيات نفسها.
 * من غيرها المشرف كان يقدر يرقّي نفسه أدمن أو ينزّل الأدمن لمستخدم.
 */
export async function requireFullAdmin(request: Request): Promise<NextResponse | null> {
  try {
    const user = await getCurrentUser(request as NextRequest);
    if (user?.role === 'admin') return null;
    if (user?.role === 'supervisor') {
      return NextResponse.json(
        { ok: false, error: 'هذه العملية للمدير فقط' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  } catch (error) {
    console.error('requireFullAdmin: session check failed:', error);
  }

  return NextResponse.json(
    { error: 'Unauthorized — admin session required' },
    { status: 401 },
  );
}
