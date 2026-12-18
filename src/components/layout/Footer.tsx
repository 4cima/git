'use client'

import Link from 'next/link'

/* الفوتر: أعمدة روابط بسيطة + التصنيفات (روابط داخلية في كل الصفحات للـSEO) */

const movieGenres = [
  ['action', 'أكشن'],
  ['comedy', 'كوميديا'],
  ['drama', 'دراما'],
  ['horror', 'رعب'],
  ['romance', 'رومانسي'],
  ['thriller', 'إثارة'],
  ['animation', 'أنيميشن'],
  ['family', 'عائلي'],
] as const

const seriesGenres = [
  ['action', 'أكشن'],
  ['comedy', 'كوميديا'],
  ['drama', 'دراما'],
  ['horror', 'رعب'],
  ['romance', 'رومانسي'],
  ['mystery', 'غموض'],
  ['animation', 'أنيميشن'],
] as const

const linkCls = 'text-[14px] text-muted transition-colors duration-150 hover:text-paper'
const headCls = 'mb-3 text-[13px] font-bold text-paper'

export const Footer = () => {
  return (
    <footer className="relative z-10 w-full border-t border-line bg-ink">
      <div className="mx-auto max-w-[1920px] px-4 pb-8 pt-12 sm:px-6 md:px-8 lg:px-12">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-12">
          <div className="col-span-2 md:col-span-4">
            <p className="text-lg font-extrabold text-paper">فور سيما</p>
            <p className="mt-2 max-w-sm text-[14px] leading-7 text-muted">
              دليل الأفلام والمسلسلات المترجمة: القصة بالعربي، طاقم العمل، التريلر والتقييمات لكل عمل.
            </p>
          </div>

          <nav aria-label="تصفح" className="md:col-span-2">
            <p className={headCls}>تصفح</p>
            <ul className="flex flex-col gap-2">
              <li><Link href="/movies" className={linkCls}>الأفلام</Link></li>
              <li><Link href="/series" className={linkCls}>المسلسلات</Link></li>
              <li><Link href="/genres" className={linkCls}>كل التصنيفات</Link></li>
            </ul>
          </nav>

          <nav aria-label="قانوني" className="md:col-span-2">
            <p className={headCls}>قانوني</p>
            <ul className="flex flex-col gap-2">
              <li><Link href="/dmca" className={linkCls}>DMCA</Link></li>
              <li><Link href="/copyright" className={linkCls}>حقوق النشر</Link></li>
              <li><Link href="/terms" className={linkCls}>الشروط</Link></li>
              <li><Link href="/privacy" className={linkCls}>الخصوصية</Link></li>
            </ul>
          </nav>

          <nav aria-label="تواصل" className="md:col-span-2">
            <p className={headCls}>تواصل</p>
            <ul className="flex flex-col gap-2">
              <li><Link href="/contact" className={linkCls}>اتصل بنا</Link></li>
              <li>
                <a href="https://www.facebook.com/4cima2" target="_blank" rel="noopener noreferrer" className={linkCls}>
                  فيسبوك
                </a>
              </li>
            </ul>
          </nav>
        </div>

        <div className="mt-10 grid gap-6 border-t border-line pt-8 md:grid-cols-2">
          <div>
            <p className={headCls}>تصنيفات الأفلام</p>
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              {movieGenres.map(([slug, label]) => (
                <li key={slug}><Link href={`/movies/genres/${slug}`} className={linkCls}>{label}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <p className={headCls}>تصنيفات المسلسلات</p>
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              {seriesGenres.map(([slug, label]) => (
                <li key={slug}><Link href={`/series/genres/${slug}`} className={linkCls}>{label}</Link></li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-10 text-[12px] text-subtle">
          © {new Date().getFullYear()} فور سيما. جميع الحقوق محفوظة.
        </p>
      </div>
    </footer>
  )
}
