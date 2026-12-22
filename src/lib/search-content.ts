/**
 * البحث في الأفلام والمسلسلات — مصدر واحد لـ/api/search وصفحة /search.
 *
 * 1) حرف أو حرفين → short_titles_lookup
 * 2) كل الكلمات موجودة في الاسم (عربي أو إنجليزي) بعد توحيد الكتابة
 * 3) مفيش نتيجة → أقرب الأسماء (خطأ إملائي)، ومعاها closest: true
 */
import { executeAll } from '@/lib/db'
import { normalizeSearch, parseQuery, similarity, MAX_QUERY_LENGTH, type ParsedQuery } from '@/lib/search-utils'
import { filterExcludedGenres } from '@/utils/excludedGenres'

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface SearchContentItem {
  id: number
  slug: string
  media_type?: string
  title_ar?: string
  title_en?: string
  name_ar?: string
  name_en?: string
  poster_path?: string | null
  backdrop_path?: string | null
  release_year?: number
  first_air_year?: number
  vote_average?: number
  popularity?: number
  filter_status?: string | null
  genres_json?: string
  [key: string]: any
}

export interface SearchContentResult {
  results: SearchContentItem[]
  totalFound: number
  searchStrategy: string
  /** مفيش تطابق: دي أقرب أسماء للي اتكتب */
  closest?: boolean
}

const MAX_RESULTS = 50

const SIDES = [
  { type: 'movie', table: 'movies', index: 'movies_search', ar: 'title_ar', en: 'title_en', year: 'release_year' },
  { type: 'tv', table: 'tv_series', index: 'series_search', ar: 'name_ar', en: 'name_en', year: 'first_air_year' },
] as const

/** أفضل المرشحين من كل جدول. الحد الداخلي بيمنع كلمة زي «the» إنها تقرا عشرات الآلاف. */
async function candidates(match: string, inner: number, limit: number, orderBy: string): Promise<SearchContentItem[]> {
  const rows = await Promise.all(
    SIDES.map((s) =>
      executeAll<SearchContentItem>(
        `SELECT m.id, m.tmdb_id, m.slug, m.${s.en}, m.${s.ar}, m.poster_path, m.${s.year}, m.vote_average,
                m.vote_count, m.popularity, m.filter_status, m.genres_json, '${s.type}' AS media_type
         FROM (SELECT rowid AS rid, rank AS r FROM ${s.index} WHERE ${s.index} MATCH ? ORDER BY rank LIMIT ${inner}) f
         JOIN ${s.table} m ON m.id = f.rid
         WHERE IFNULL(m.filter_status, 'clean') IN ('clean', 'reviewed_approved') AND m.${s.year} >= 2000
         ORDER BY ${orderBy}
         LIMIT ${limit}`,
        [match]
      )
    )
  )
  return filterExcludedGenres(rows.flat())
}

const titlesOf = (i: SearchContentItem) =>
  [i.title_ar || i.name_ar, i.title_en || i.name_en].map(normalizeSearch).filter(Boolean)

/** شهرة العمل: 0 لعمل محدش قيّمه، وحوالي 50 لأشهر الأعمال. */
const fame = (i: SearchContentItem) =>
  12 * Math.log10(1 + (Number(i.vote_count) || 0)) + Math.min(6, (Number(i.popularity) || 0) / 20)

function score(item: SearchContentItem, q: ParsedQuery): number {
  let best = 25
  for (const t of titlesOf(item)) {
    if (t === q.text || t === q.name) best = Math.max(best, 100)
    else if (t.startsWith(`${q.name} `)) best = Math.max(best, 75)
    else if (` ${t} `.includes(` ${q.name} `)) best = Math.max(best, 60)
    else if (t.includes(q.name)) best = Math.max(best, 45)
    else if (q.words.every((w) => t.includes(w))) best = Math.max(best, 40)
  }
  const year = item.release_year || item.first_air_year
  return best + fame(item) + (q.year && year === q.year ? 60 : 0)
}

const rank = (items: SearchContentItem[], value: (i: SearchContentItem) => number) =>
  items
    .map((item) => ({ item, s: value(item) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, MAX_RESULTS)
    .map(({ item }) => item)

async function shortTitles(q: string): Promise<SearchContentResult> {
  const results = await executeAll<SearchContentItem>(
    `SELECT source_id as id, media_type, slug,
            title_ar, title_en, name_ar, name_en,
            poster_path, release_year, first_air_year,
            vote_average, popularity, filter_status
     FROM short_titles_lookup
     WHERE title_length = ?
       AND (LOWER(title_ar) LIKE LOWER(?) || '%' OR LOWER(title_en) LIKE LOWER(?) || '%'
         OR LOWER(name_ar)  LIKE LOWER(?) || '%' OR LOWER(name_en)  LIKE LOWER(?) || '%')
       AND (filter_status IN ('clean', 'reviewed_approved') OR filter_status IS NULL)
       AND ((media_type = 'movie' AND release_year IS NOT NULL AND release_year >= 2000)
         OR (media_type = 'tv' AND first_air_year IS NOT NULL AND first_air_year >= 2000))
     ORDER BY
       CASE WHEN LOWER(title_ar) = LOWER(?) OR LOWER(title_en) = LOWER(?)
                 OR LOWER(name_ar) = LOWER(?) OR LOWER(name_en) = LOWER(?) THEN 1
            ELSE 2 END,
       popularity DESC
     LIMIT 50`,
    [q.length, q, q, q, q, q, q, q, q]
  )
  return { results, totalFound: results.length, searchStrategy: 'short-title-lookup' }
}

export async function searchContent(input: string): Promise<SearchContentResult> {
  const raw = input.trim().slice(0, MAX_QUERY_LENGTH)
  const q = parseQuery(raw)
  if (!q.text) return { results: [], totalFound: 0, searchStrategy: 'empty' }
  if (q.text.length <= 2) return shortTitles(q.text)

  if (q.match) {
    const found = await candidates(q.match, 1500, 120, 'm.vote_count DESC')
    // الكلمات القصيرة («of»، «2») مش في الفهرس: بترفع اللي فيه الجملة كاملة من غير ما تخفي الباقي
    const results = rank(found, (i) => score(i, q))
    if (results.length) return { results, totalFound: results.length, searchStrategy: 'words' }
  }

  if (q.fuzzy) {
    const near = await candidates(q.fuzzy, 200, 200, 'f.r')
    const close = near
      .map((item) => ({ item, s: Math.max(0, ...titlesOf(item).map((t) => similarity(t, q.name))) }))
      .filter((x) => x.s >= 0.5)
    const best = Math.max(0, ...close.map((x) => x.s))
    const byItem = new Map(close.map((x) => [x.item, x.s]))
    const results = rank(
      close.filter((x) => x.s >= best - 0.25).map((x) => x.item),
      (i) => 100 * (byItem.get(i) ?? 0) + fame(i) / 2
    )
    return { results, totalFound: results.length, searchStrategy: 'closest', closest: results.length > 0 }
  }

  return { results: [], totalFound: 0, searchStrategy: 'words' }
}
