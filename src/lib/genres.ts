/**
 * التصنيفات وعدد أعمال كل تصنيف (جدول genre_counts — بيحدّثه scripts/rebuild-lists.js).
 * بيستخدمها /api/genres وصفحة /genres.
 */

import { executeAll, executeFirst } from '@/lib/db'
import { GENRES_WITHOUT_PAGE } from '@/utils/excludedGenres'

let cachedCounts: { at: number; data: any[] } | null = null
const COUNTS_TTL_MS = 60_000

async function computeVisibleGenreCounts() {
  if (cachedCounts && Date.now() - cachedCounts.at < COUNTS_TTL_MS) {
    return cachedCounts.data
  }

  const rows = await executeAll(
    `SELECT g.*, COALESCE(gc.movie_count, 0) AS movie_count, COALESCE(gc.series_count, 0) AS series_count
     FROM genres g
     LEFT JOIN genre_counts gc ON gc.genre_id = g.tmdb_id`,
    []
  )

  const visible = rows
    .map((g: any) => {
      const id = Number(g.tmdb_id)
      if (GENRES_WITHOUT_PAGE.has(id)) return null
      const movie_count = Number(g.movie_count || 0)
      const series_count = Number(g.series_count || 0)
      return {
        ...g,
        movie_count,
        series_count,
        total_count: movie_count + series_count,
      }
    })
    .filter((g: any) => g && g.total_count > 0)
    .sort((a: any, b: any) => b.total_count - a.total_count)

  cachedCounts = { at: Date.now(), data: visible }
  return visible
}

export async function getGenresWithCounts(type?: 'movie' | 'tv') {
  const all = await computeVisibleGenreCounts()
  if (type === 'movie') return all.filter((g: any) => g.movie_count > 0)
  if (type === 'tv') return all.filter((g: any) => g.series_count > 0)
  return all
}

/** عدد الأعمال الفعلي في القوايم — العمل بيتعد مرة واحدة حتى لو في 3 تصنيفات */
export async function getCatalogTotals(): Promise<{ movies: number; series: number }> {
  const row = await executeFirst<{ movies: number; series: number }>(
    `SELECT
       (SELECT COUNT(*) FROM movies WHERE IFNULL(filter_status, 'clean') IN ('clean', 'reviewed_approved') AND release_year >= 2000)
         - (SELECT COUNT(*) FROM excluded_genre_movie_ids) AS movies,
       (SELECT COUNT(*) FROM tv_series WHERE IFNULL(filter_status, 'clean') IN ('clean', 'reviewed_approved') AND first_air_year >= 2000)
         - (SELECT COUNT(*) FROM excluded_genre_series_ids) AS series`
  )
  return { movies: Number(row?.movies ?? 0), series: Number(row?.series ?? 0) }
}
