import { NextRequest, NextResponse } from 'next/server';
import { executeAll } from '@/lib/db';
import { getCurrentUser, SESSION_COOKIE } from '@/lib/auth-server';
import { guardEdge } from '@/lib/rateLimit';

export async function DELETE(request: NextRequest) {
  const limited = await guardEdge(request, 'profile-delete', 5);
  if (limited) return limited;
  const user = await getCurrentUser(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const userId = user.id;
  // completed_watch و rate_events كانوا ناقصين: بعد حذف الحساب كانت بيانات
  // "تم المشاهدة" وسجل الاستهلاك بتفضل يتيمة في D1 (خصوصية + تضخيم تخزين).
  const tables = [
    'sessions',
    'favorites',
    'completed_watch',
    'watch_history',
    'user_reviews',
    'user_achievements',
    'user_notification_settings',
    'user_privacy_settings',
    'rate_events',
    'operations_log',
  ];

  // كل جدول في try/catch: جدول مش موجود (أو بدون عمود user_id) ماينفعش يوقف
  // الحذف في النص ويسيب الحساب نصف محذوف مع رد 500. فشل حقيقي يتجمّع ونرجّعه.
  const failed: string[] = [];
  for (const table of tables) {
    try {
      await executeAll(`DELETE FROM ${table} WHERE user_id = ?`, [userId]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/no such table|no such column/i.test(msg)) failed.push(table);
    }
  }
  if (failed.length > 0) {
    // ما نحذفش صف المستخدم لو بيانات تابعة فشل حذفها — المستخدم يقدر يعيد المحاولة
    return NextResponse.json({ error: 'delete_failed', tables: failed }, { status: 500 });
  }
  await executeAll(`DELETE FROM users WHERE id = ?`, [userId]);

  const res = NextResponse.json({ ok: true, deleted: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
