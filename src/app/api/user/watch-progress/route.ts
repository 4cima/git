import { NextRequest, NextResponse } from 'next/server';
import { executeAll, executeFirst } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth-server';
import { guard } from '@/lib/rateLimit';
import { parseCardItem } from '@/lib/user-input';

// Create rate_events table (+ index) on first use per isolate
let tableCreated = false;
async function ensureRateTable() {
  if (tableCreated) return;
  try {
    await executeAll(`
      CREATE TABLE IF NOT EXISTS rate_events (
        user_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        tmdb_id INTEGER,
        ts TEXT NOT NULL
      )
    `);
    // الفهرس ضروري: كل طلب بيعمل COUNT(*) بـ user_id+kind+ts — من غيره بيبقى
    // مسح كامل للجدول ومع نمو الجدول بيحرق حصة قراءات D1.
    await executeAll(
      `CREATE INDEX IF NOT EXISTS idx_rate_events_user_kind_ts ON rate_events (user_id, kind, ts)`,
    );
    tableCreated = true;
  } catch (error) {
    // Table might already exist
  }
}

async function checkRateLimit(userId: string, kind: string, tmdbId?: number): Promise<boolean> {
  await ensureRateTable();

  // تنظيف الأحداث القديمة (> ساعتين) — بشكل احتمالي (≈5% من الطلبات) بدل كل
  // طلب. وصيغة `DELETE ... LIMIT` القديمة مش مدعومة في SQLite/D1 (غير مفعّل
  // فيها SQLITE_ENABLE_UPDATE_DELETE_LIMIT) فكانت بتفشل بصمت والجدول بيكبر
  // بلا نهاية؛ استعلام فرعي على rowid بيشتغل في كل الحالات.
  if (Math.random() < 0.05) {
    try {
      await executeAll(
        `DELETE FROM rate_events WHERE rowid IN (
           SELECT rowid FROM rate_events WHERE ts < datetime('now', '-2 hours') LIMIT 200
         )`,
      );
    } catch {}
  }

  // Check user total limit (50/min)
  const userCount = await executeFirst<{cnt: number}>(
    `SELECT COUNT(*) as cnt FROM rate_events WHERE user_id=? AND kind=? AND ts>=datetime('now','-1 minute')`,
    [userId, kind]
  );
  if (userCount && userCount.cnt >= 50) return false;

  // Check per-item limit (10/min) if tmdb_id provided
  if (tmdbId !== undefined) {
    const itemCount = await executeFirst<{cnt: number}>(
      `SELECT COUNT(*) as cnt FROM rate_events WHERE user_id=? AND kind=? AND tmdb_id=? AND ts>=datetime('now','-1 minute')`,
      [userId, kind, tmdbId]
    );
    if (itemCount && itemCount.cnt >= 10) return false;
  }

  return true;
}

async function logRateEvent(userId: string, kind: string, tmdbId?: number) {
  await ensureRateTable();
  await executeAll(
    `INSERT INTO rate_events (user_id, kind, tmdb_id, ts) VALUES (?,?,?,datetime('now'))`,
    [userId, kind, tmdbId || null]
  );
}

function intIn(v: unknown, min: number, max: number): number | null {
  const n = typeof v === 'string' && /^\d{1,9}$/.test(v) ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export async function PUT(request: NextRequest) {
  // فلتر IP رخيص قبل الجلسة — الحد الداخلي بالـrate_events بيفضل شغال بعده
  const limited = guard(request, 'user', 30);
  if (limited) return limited;
  const user = await getCurrentUser(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const b = await request.json().catch(() => null);
  const item = parseCardItem(b);
  if (!item) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  const { content_type, tmdb_id, title, poster_path } = item;

  // قيم رقمية محدودة: المدة بالثواني (سقف 24 ساعة)، موسم/حلقة موجبين
  const watchDuration = intIn(b.watch_duration, 0, 86_400) ?? 0;
  const season  = intIn(b.season_number, 0, 1000)  ?? 0;
  const episode = intIn(b.episode_number, 0, 100_000) ?? 0;
  const contentId = intIn(b.content_id, 0, 999_999_999) ?? 0;
  const completed = b.completed ? 1 : 0;

  // Check rate limit
  const allowed = await checkRateLimit(user.id, 'watch', tmdb_id);
  if (!allowed) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

  // 'tv' يشمل صفوف 'series' القديمة
  const types = content_type === 'movie' ? ['movie'] : ['tv', 'series'];
  const tph = types.map(() => '?').join(',');
  const existing = await executeFirst<{id:number}>(
    `SELECT id FROM watch_history WHERE user_id=? AND content_type IN (${tph}) AND tmdb_id=? AND COALESCE(season_number,0)=? AND COALESCE(episode_number,0)=?`,
    [user.id, ...types, tmdb_id, season, episode]
  );

  if (existing) {
    await executeAll(
      `UPDATE watch_history SET watch_duration=?, completed=?, watch_date=datetime('now'), title=COALESCE(?,title), poster_path=COALESCE(?,poster_path) WHERE id=?`,
      [watchDuration, completed, title, poster_path, existing.id]
    );
  } else {
    await executeAll(
      `INSERT INTO watch_history (user_id, content_type, content_id, tmdb_id, title, poster_path, watch_duration, completed, season_number, episode_number)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [user.id, content_type, contentId, tmdb_id, title, poster_path, watchDuration, completed, season || null, episode || null]
    );
  }

  // Log rate event
  await logRateEvent(user.id, 'watch', tmdb_id);

  return NextResponse.json({ ok: true });
}

export async function GET(request: NextRequest) {
  const limited = guard(request, 'user', 60);
  if (limited) return limited;
  const user = await getCurrentUser(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rows = await executeAll(
    `SELECT * FROM watch_history WHERE user_id=? ORDER BY watch_date DESC LIMIT 50`, [user.id]
  );
  return NextResponse.json({ ok: true, items: rows });
}
