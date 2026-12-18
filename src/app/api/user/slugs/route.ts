import { NextRequest, NextResponse } from 'next/server';
import { executeAll } from '@/lib/db';
import { guard } from '@/lib/rateLimit';

export const runtime = 'nodejs'

// Get slugs for tmdb_ids - minimal endpoint
export async function POST(request: NextRequest) {
  const limited = guard(request, 'user', 30);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  if (!body?.items || !Array.isArray(body.items)) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
  // السقف 100 = حد D1 لعدد المعاملات في الاستعلام الواحد (IN تحت)
  if (body.items.length > 100) {
    return NextResponse.json({ error: 'Too many items (max 100)' }, { status: 400 });
  }

  const slugs: Record<string, string | null> = {};
  // استعلام واحد لكل جدول (IN) بدل استعلام لكل عنصر — كان لحد 100 استعلام للطلب
  const groups: Record<'movies' | 'tv_series', Map<number, string[]>> = {
    movies: new Map(),
    tv_series: new Map(),
  };

  for (const item of body.items) {
    const { content_type, tmdb_id } = item ?? {};
    if (!content_type || !tmdb_id) continue;

    const key = `${content_type}-${tmdb_id}`;
    slugs[key] = null;
    const id = Number(tmdb_id);
    if (!Number.isInteger(id) || id <= 0) continue;

    const table = content_type === 'movie' ? 'movies' : 'tv_series';
    const keys = groups[table].get(id);
    if (keys) keys.push(key);
    else groups[table].set(id, [key]);
  }

  for (const table of ['movies', 'tv_series'] as const) {
    const ids = [...groups[table].keys()];
    if (ids.length === 0) continue;
    const rows = await executeAll<{ tmdb_id: number; slug: string | null }>(
      `SELECT tmdb_id, slug FROM ${table} WHERE tmdb_id IN (${ids.map(() => '?').join(',')})`,
      ids
    );
    for (const row of rows) {
      const slug = (row.slug ?? '').trim();
      if (!slug || /^\d+$/.test(slug)) continue;
      for (const key of groups[table].get(Number(row.tmdb_id)) ?? []) slugs[key] = row.slug;
    }
  }

  return NextResponse.json({ ok: true, slugs });
}
