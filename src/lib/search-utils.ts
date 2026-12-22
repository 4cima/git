/**
 * أدوات البحث: توحيد الكتابة + بناء شرط FTS5.
 *
 * الفهرس (movies_search / series_search) مخزّن بنفس قواعد التوحيد دي على مستوى
 * SQL — scripts/services/search-normalize.js. أي تعديل هنا لازم يتعمل هناك،
 * وبعده: node scripts/setup-search-index.js --rebuild
 */

export const MAX_QUERY_LENGTH = 100

/** كلمات بيكتبها الزائر قبل الاسم ومش جزء منه: «فيلم بين النجوم» → «بين النجوم». */
const TYPE_WORDS = new Set(['فيلم', 'فلم', 'مسلسل', 'مسلسلات', 'افلام', 'انمي', 'كرتون', 'movie', 'film', 'series'])

/** «الحبّار» = «الحبار»، «أوبنهايمر» = «اوبنهايمر»، «Kuruluş» = «kurulus»، «Spider-Man» = «spider man». */
export function normalizeSearch(text: unknown): string {
  return String(text ?? '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064B-\u0655\u0670\u0640]/g, '')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[گڭ]/g, 'ك')
    .replace(/ڤ/g, 'ف')
    .replace(/پ/g, 'ب')
    .replace(/چ/g, 'ج')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const quote = (s: string) => `"${s.replace(/"/g, '""')}"`

export interface ParsedQuery {
  /** النص بعد التوحيد وحذف كلمات النوع */
  text: string
  /** النص من غير السنة */
  name: string
  words: string[]
  /** سنة مكتوبة مع الاسم («oppenheimer 2023») — بترفع الترتيب ومش شرط */
  year: number | null
  /** شرط MATCH لكل الكلمات — null لو مفيش كلمة من 3 حروف */
  match: string | null
  /** شرط MATCH تقريبي (أخطاء إملائية) */
  fuzzy: string | null
}

export function parseQuery(input: string): ParsedQuery {
  let words = normalizeSearch(input.slice(0, MAX_QUERY_LENGTH)).split(' ').filter(Boolean)
  if (words.length > 1 && TYPE_WORDS.has(words[0])) words = words.slice(1)
  const text = words.join(' ')

  const yearWord = words.length > 1 ? words.find((w) => /^(19|20)\d\d$/.test(w)) : undefined
  const required = words.filter((w) => w.length >= 3 && w !== yearWord)
  const and = required.slice(0, 8).map(quote).join(' AND ')
  // الجملة كاملة الأول: bm25 بيرفع «the last of us» فوق أي اسم فيه the و last متفرقين
  const match = and ? (text.length >= 3 && words.length > 1 ? `${quote(text)} OR (${and})` : and) : null

  const grams = new Set<string>()
  for (const w of required) for (let i = 0; i + 3 <= w.length; i++) grams.add(w.slice(i, i + 3))
  const fuzzy = grams.size >= 2 ? [...grams].slice(0, 24).map(quote).join(' OR ') : null

  return { text, name: words.filter((w) => w !== yearWord).join(' '), words, year: yearWord ? Number(yearWord) : null, match, fuzzy }
}

/** تشابه بين 0 و1 (Dice على ثنائيات الحروف) — للنتايج التقريبية. */
export function similarity(a: string, b: string): number {
  const grams = (s: string) => {
    const m = new Map<string, number>()
    const t = ` ${s} `
    for (let i = 0; i + 2 <= t.length; i++) m.set(t.slice(i, i + 2), (m.get(t.slice(i, i + 2)) ?? 0) + 1)
    return m
  }
  const x = grams(a)
  const y = grams(b)
  let shared = 0
  for (const [g, n] of x) shared += Math.min(n, y.get(g) ?? 0)
  const total = a.length + b.length + 2
  return total ? (2 * shared) / total : 0
}

/** جزء JOIN + شرط للـAPIs اللي بتفلتر القوايم بـ?search= */
export function listSearchFilter(input: string, table: 'movies' | 'tv_series') {
  const q = parseQuery(input)
  if (!q.text) return null
  const index = table === 'movies' ? 'movies_search' : 'series_search'
  if (q.match) {
    return {
      join: `JOIN ${index} ON ${index}.rowid = ${table}.id`,
      condition: `${index} MATCH ?`,
      args: [q.match],
      // الاسم المطابق بالظبط الأول، وبعده ترتيب القايمة العادي
      order: `(' | ' || ${index}.t || ' | ' LIKE '%| ${q.text.replace(/['%_]/g, '')} |%') DESC,`,
    }
  }
  // حرف أو حرفين: قايمة الأسماء القصيرة الجاهزة بدل مسح الكتالوج
  return {
    join: '',
    condition: `${table}.tmdb_id IN (SELECT source_id FROM short_titles_lookup WHERE media_type = ? AND (LOWER(title_ar) = ? OR LOWER(title_en) = ?))`,
    args: [table === 'movies' ? 'movie' : 'tv', q.text, q.text],
    order: '',
  }
}
