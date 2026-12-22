/**
 * التصنيفات المخفية من كل أقسام الموقع: البرامج الحوارية والوثائقي.
 * (التاريخي والحربي رجعوا 2026-12-23: كانوا مخفيين 383 عمل مشهور زي Oppenheimer وVikings.)
 *
 * ⚠️ نفس القايمة في scripts/rebuild-lists.js (بيقف لو اختلفت). بعد أي تغيير:
 *    node scripts/rebuild-lists.js
 */
export const EXCLUDED_GENRE_IDS_LIST: readonly number[] = [10767, 99]

/**
 * تصنيفات ملهاش صفحة ولا كارت: المخفي + «حرب وسياسة» (10768) لأن أعماله
 * معروضة في صفحة «حرب» (genre-siblings.ts) والصفحتين هيبقوا نسخة من بعض.
 */
export const GENRES_WITHOUT_PAGE: ReadonlySet<number> = new Set([...EXCLUDED_GENRE_IDS_LIST, 10768])

const EXCLUDED = new Set<number>(EXCLUDED_GENRE_IDS_LIST)

export function isExcludedGenreId(id: number | string | undefined | null): boolean {
  return id != null && EXCLUDED.has(Number(id))
}

/** فحص على صف قاعدة بيانات: genres_json نص JSON أو مصفوفة جاهزة */
export function hasExcludedGenre(genresJson: string | unknown[] | null | undefined): boolean {
  if (!genresJson) return false
  try {
    const genres = typeof genresJson === 'string' ? JSON.parse(genresJson) : genresJson
    return (
      Array.isArray(genres) &&
      genres.some((g: { id?: number; tmdb_id?: number } | number) =>
        EXCLUDED.has(Number(typeof g === 'number' ? g : (g?.id ?? g?.tmdb_id)))
      )
    )
  } catch {
    return false
  }
}

/** العناصر اللي مش في أي تصنيف مخفي */
export function filterExcludedGenres<T extends { genres_json?: string | unknown[] | null }>(
  items: readonly T[] | null | undefined
): T[] {
  return (items ?? []).filter((item) => !hasExcludedGenre(item.genres_json))
}

/** نفس الاستبعاد جوه SQL — عشان عدد عناصر الصفحة يفضل ثابت. alias زي 'm.' */
export const excludedGenreSql = (alias = ''): string =>
  `(NOT EXISTS (SELECT 1 FROM json_each(${alias}genres_json) WHERE json_extract(value, '$.tmdb_id') IN (${EXCLUDED_GENRE_IDS_LIST.join(', ')})))`

export const EXCLUDED_GENRE_SQL_CLAUSE = excludedGenreSql()
