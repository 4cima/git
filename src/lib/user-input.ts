/**
 * src/lib/user-input.ts
 *
 * تحقق موحّد من مدخلات واجهات المستخدم (المفضلة / تم المشاهدة / سجل المشاهدة).
 * قبل كده كل route كان بياخد content_type و tmdb_id و title و poster_path من
 * الـbody كما هي ويكتبها في D1: أي نص كـcontent_type، وtmdb_id ممكن يبقى نص
 * أو سالب أو كائن، وعنوان بمئات الكيلوبايت — يعني تلويث جداول المستخدم وتضخيم
 * التخزين، وتكرارات 'series' مقابل 'tv' بتكسر مطابقة الحالة.
 */

export type ContentType = 'movie' | 'tv'

export interface CardItem {
  content_type: ContentType
  tmdb_id: number
  title: string | null
  poster_path: string | null
}

/** movie | tv (و'series' القديمة بتتحوّل إلى tv). غير كده → null */
export function normalizeContentType(v: unknown): ContentType | null {
  if (v === 'movie') return 'movie'
  if (v === 'tv' || v === 'series') return 'tv'
  return null
}

/** معرّف TMDB: عدد صحيح موجب منطقي (قبول رقم أو نص رقمي). غير كده → null */
export function normalizeTmdbId(v: unknown): number | null {
  const n = typeof v === 'string' && /^\d{1,9}$/.test(v) ? Number(v) : v
  if (typeof n !== 'number' || !Number.isInteger(n) || n <= 0 || n > 999_999_999) return null
  return n
}

function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t ? t.slice(0, max) : null
}

/** مسار صورة TMDB فقط ("/abc123.jpg") — أي حاجة تانية تتجاهل. */
function cleanPoster(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return /^\/[A-Za-z0-9_./-]{1,200}$/.test(t) && !t.includes('..') ? t : null
}

/** يرجّع عنصر نظيف أو null لو content_type/tmdb_id غير صالحين. */
export function parseCardItem(raw: unknown): CardItem | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const content_type = normalizeContentType(o.content_type)
  const tmdb_id = normalizeTmdbId(o.tmdb_id)
  if (!content_type || tmdb_id === null) return null
  return {
    content_type,
    tmdb_id,
    title: cleanText(o.title, 300),
    poster_path: cleanPoster(o.poster_path),
  }
}

/** "movie" → ['movie'] ، "tv" → ['tv','series'] — لاستعلامات القراءة/الحذف. */
export function contentTypeFamily(t: ContentType): string[] {
  return t === 'movie' ? ['movie'] : ['tv', 'series']
}

/** يقسّم مصفوفة لدفعات (حد D1: 100 باراميتر لكل استعلام). */
export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}
