import { NextRequest, NextResponse } from 'next/server';
import { executeAll, executeFirst } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth-server';
import { guard } from '@/lib/rateLimit';
import { parseCardItem, contentTypeFamily } from '@/lib/user-input';

export const runtime = 'nodejs'

// Toggle card state: neutral → favorite → completed → neutral
export async function POST(request: NextRequest) {
  // قبل فحص الجلسة — أرخص نقطة إيقاف (كل طلب بيمرّ كان هيبعت استعلام D1)
  const limited = guard(request, 'user', 30);
  if (limited) return limited;
  const user = await getCurrentUser(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => null);
  // تحقق صارم: content_type ∈ {movie,tv} (و'series' القديمة بتتحوّل tv)،
  // tmdb_id عدد صحيح موجب، العنوان/البوستر مقصوصين ومنظّفين.
  const item = parseCardItem(body);
  if (!item) return NextResponse.json({ error: 'Bad request' }, { status: 400 });

  const { content_type, tmdb_id, title, poster_path } = item;
  // قراءة/حذف عبر عائلة النوع: صفوف 'series' القديمة تفضل تتطابق مع 'tv'
  const fam = contentTypeFamily(content_type);
  const ph = fam.map(() => '?').join(',');

  // Check current state
  const fav = await executeFirst<{id: number}>(
    `SELECT id FROM favorites WHERE user_id=? AND content_type IN (${ph}) AND tmdb_id=?`,
    [user.id, ...fam, tmdb_id]
  );

  if (fav) {
    // Current: favorite → Move to completed
    await executeAll(
      `DELETE FROM favorites WHERE user_id=? AND content_type IN (${ph}) AND tmdb_id=?`,
      [user.id, ...fam, tmdb_id]
    );

    await executeAll(
      `INSERT OR IGNORE INTO completed_watch (user_id, content_type, tmdb_id, title, poster_path)
       VALUES (?,?,?,?,?)`,
      [user.id, content_type, tmdb_id, title, poster_path]
    );

    return NextResponse.json({ ok: true, newState: 'completed' });
  }

  const comp = await executeFirst<{id: number}>(
    `SELECT id FROM completed_watch WHERE user_id=? AND content_type IN (${ph}) AND tmdb_id=?`,
    [user.id, ...fam, tmdb_id]
  );

  if (comp) {
    // Current: completed → Move to neutral
    await executeAll(
      `DELETE FROM completed_watch WHERE user_id=? AND content_type IN (${ph}) AND tmdb_id=?`,
      [user.id, ...fam, tmdb_id]
    );

    return NextResponse.json({ ok: true, newState: 'neutral' });
  }

  // Current: neutral → Move to favorite
  await executeAll(
    `INSERT OR IGNORE INTO favorites (user_id, content_type, content_id, tmdb_id, title, poster_path)
     VALUES (?,?,?,?,?,?)`,
    [user.id, content_type, 0, tmdb_id, title, poster_path]
  );

  return NextResponse.json({ ok: true, newState: 'favorite' });
}
