import { NextRequest, NextResponse } from 'next/server';
import { executeAll } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth-server';
import { guard } from '@/lib/rateLimit';
import { normalizeContentType, normalizeTmdbId, chunk, type ContentType } from '@/lib/user-input';

export const runtime = 'nodejs'

// حد D1: 100 باراميتر لكل استعلام (واحد منهم user_id) — نقسّم على دفعات 90.
const CHUNK = 90
const MAX_ITEMS = 300

type State = 'neutral' | 'favorite' | 'completed'

async function fetchIds(table: 'favorites' | 'completed_watch', userId: string, type: ContentType, ids: number[]) {
  const found = new Set<number>()
  // tv يشمل صفوف 'series' القديمة
  const types = type === 'movie' ? ['movie'] : ['tv', 'series']
  const tph = types.map(() => '?').join(',')
  for (const part of chunk(ids, CHUNK - types.length)) {
    const ph = part.map(() => '?').join(',')
    const rows = await executeAll<{ tmdb_id: number }>(
      `SELECT tmdb_id FROM ${table} WHERE user_id=? AND content_type IN (${tph}) AND tmdb_id IN (${ph})`,
      [userId, ...types, ...part],
    )
    rows.forEach((r) => found.add(r.tmdb_id))
  }
  return found
}

// Get card states for multiple items
export async function POST(request: NextRequest) {
  const limited = guard(request, 'user', 30);
  if (limited) return limited;
  const user = await getCurrentUser(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body?.items || !Array.isArray(body.items)) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
  if (body.items.length > MAX_ITEMS) {
    return NextResponse.json({ error: `Too many items (max ${MAX_ITEMS})` }, { status: 400 });
  }

  // عناصر صالحة فقط، ومفاتيح الرد بنفس صيغة العميل (`${content_type}-${tmdb_id}`)
  const movieIds = new Set<number>();
  const tvIds = new Set<number>();
  const keys: Array<{ key: string; type: ContentType; id: number }> = [];
  for (const it of body.items) {
    const type = normalizeContentType(it?.content_type);
    const id = normalizeTmdbId(it?.tmdb_id);
    if (!type || id === null) continue;
    (type === 'movie' ? movieIds : tvIds).add(id);
    keys.push({ key: `${it.content_type}-${it.tmdb_id}`, type, id });
  }

  const [favMovies, favTv, compMovies, compTv] = await Promise.all([
    movieIds.size ? fetchIds('favorites', user.id, 'movie', [...movieIds]) : new Set<number>(),
    tvIds.size ? fetchIds('favorites', user.id, 'tv', [...tvIds]) : new Set<number>(),
    movieIds.size ? fetchIds('completed_watch', user.id, 'movie', [...movieIds]) : new Set<number>(),
    tvIds.size ? fetchIds('completed_watch', user.id, 'tv', [...tvIds]) : new Set<number>(),
  ]);

  const states: Record<string, State> = {};
  for (const { key, type, id } of keys) {
    const fav = (type === 'movie' ? favMovies : favTv).has(id);
    const comp = (type === 'movie' ? compMovies : compTv).has(id);
    states[key] = fav ? 'favorite' : comp ? 'completed' : 'neutral';
  }

  return NextResponse.json({ ok: true, states });
}
