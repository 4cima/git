/* ============================================================
   ألوان صفحات القوائم الموحّدة
   (/movies • /series • /movies/genres/* • /series/genres/* • /movies/lang/* • /series/lang/*)
   ============================================================ */

export type ListingAccent = 'movie' | 'series'

/* ديسمبر 2026: الأفلام والمسلسلات بقوا بنفس اللون الأساسي (عنبري) بدل
   أحمر/ذهبي — نفس الأسماء والحقول عشان كل الصفحات تشتغل زي ما هي. */
const ACCENT_STYLE = {
  dark: '#c98f1f',
  mid: '#f0b43c',
  light: '#ffc65a',
  glow: 'rgba(240, 180, 60, 0.35)',
  softText: 'text-accent',
  softBg: 'bg-accent-soft',
  softBgHover: 'hover:bg-accent-soft',
  softBorder: 'border-accent/30',
} as const

export const LISTING_ACCENT = {
  movie: ACCENT_STYLE,
  series: ACCENT_STYLE,
} as const

/* ---------- العنوان الكبير (H1) ---------- */

/** مقاسات H1 الموحّدة لكل صفحات القوائم */
export const LISTING_TITLE_TYPE = 'text-3xl md:text-5xl font-extrabold leading-[1.15]'

export const LISTING_TITLE_3D: Record<ListingAccent, { title: string; underline: string; shadow: string }> = {
  movie: { title: 'text-paper', underline: 'from-accent to-accent', shadow: '' },
  series: { title: 'text-paper', underline: 'from-accent to-accent', shadow: '' },
}

/** زر/شريحة نشطة: عنبري مصمت بنص داكن */
export const activeBtnClasses = (_accent: ListingAccent): string =>
  'border border-transparent bg-accent text-accent-ink font-bold'

/** زر غير نشط: سطح بحد رفيع */
export const LISTING_BTN_INACTIVE =
  'border border-line bg-surface text-muted hover:text-paper hover:border-line-strong hover:bg-raised transition-colors duration-150'
