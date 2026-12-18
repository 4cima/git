/**
 * ألوان شارات التصنيف ونوع المحتوى.
 *
 * ديسمبر 2026: كل تصنيف كان له لون (أحمر/بنفسجي/أصفر/وردي...) وكل نوع محتوى
 * كمان، فالكارت الواحد كان عليه 4 ألوان مختلفة. دلوقتي الشارات كلها بنفس
 * الأسلوب الهادي، والبوستر هو اللي بيلفت النظر. نفس الدوال ونفس الشكل
 * عشان كل الأماكن اللي بتستخدمها تشتغل زي ما هي.
 */

export interface GenreColorScheme {
  bg: string
  text: string
  border: string
  glow: string
}

const genreChip: GenreColorScheme = {
  bg: 'bg-white/[0.06]',
  text: 'text-paper',
  border: 'border-line',
  glow: '',
}

/** @deprecated الألوان بقت موحّدة — اتسابت للتوافق فقط */
export const genreColors: Record<string, GenreColorScheme> = {}

export function getGenreColor(_genre?: string | null): GenreColorScheme {
  return genreChip
}

export interface MediaTypeColorScheme {
  bg: string
  text: string
  border: string
  icon: string
  label: string
}

const typeChip = { bg: 'bg-ink/75', text: 'text-paper', border: 'border-white/15' }

export const mediaTypeColors: Record<string, MediaTypeColorScheme> = {
  movie: { ...typeChip, icon: '', label: 'فيلم' },
  movies: { ...typeChip, icon: '', label: 'فيلم' },
  tv: { ...typeChip, icon: '', label: 'مسلسل' },
  series: { ...typeChip, icon: '', label: 'مسلسل' },
}

const defaultMediaTypeColor: MediaTypeColorScheme = { ...typeChip, icon: '', label: 'محتوى' }

export function getMediaTypeColor(mediaType: string | null | undefined): MediaTypeColorScheme {
  if (!mediaType) return defaultMediaTypeColor
  return mediaTypeColors[mediaType.toLowerCase().trim()] || defaultMediaTypeColor
}

export function getGenreClasses(genre: string | null | undefined): string {
  const c = getGenreColor(genre)
  return `${c.bg} ${c.text} ${c.border}`
}

export function getMediaTypeClasses(mediaType: string | null | undefined): string {
  const c = getMediaTypeColor(mediaType)
  return `${c.bg} ${c.text} ${c.border}`
}
