'use client'

import Link from 'next/link'
import { Film, Tv, ChevronLeft } from 'lucide-react'
import { MovieCard } from '@/components/features/media/MovieCard'
import { VignetteSlot } from '@/components/features/system/adsV2'
import { MobileStickyAd } from '@/components/features/system/MobileStickyAd'
import { Footer } from '@/components/layout/Footer'
import { getAdByNum } from '@/data/ads/4cima.com'

/* ===== إعلانات صفحة النظرة العامة — أرقام موحّدة من src/data/ads/4cima.com (نفس نظام صفحات الأقسام) =====
   1: 728×90 هيدر | 6: 320×50 شريط الموبايل الثابت (MobileStickyAd) */
const AD_HEADER = getAdByNum(1)! // 728×90

interface GenreOverviewPageClientProps {
  genre: any
  slug: string
  topMovies: any[]
  topSeries: any[]
  /** رابط صفحة أفلام القسم (افتراضي: /movies/genres/{slug}) — تستخدمه صفحة /genres/arabic */
  moviesHref?: string
  /** رابط صفحة مسلسلات القسم (افتراضي: /series/genres/{slug}) */
  seriesHref?: string
}

export function GenreOverviewPageClient({
  genre,
  slug,
  topMovies,
  topSeries,
  moviesHref,
  seriesHref
}: GenreOverviewPageClientProps) {
  const moviesLink = moviesHref ?? `/movies/genres/${slug}`
  const seriesLink = seriesHref ?? `/series/genres/${slug}`

  return (
    <div className="min-h-screen bg-ink text-paper pt-20 pb-12">
      <div className="page-container">
        {/* أعلى الصفحة: Monetag Vignette Banner بعرض الشاشة */}
        <div className="mb-6 flex justify-center">
          <VignetteSlot guard="vignette-top" />
        </div>

        {/* مسار التنقل (SEO + UX) */}
        <nav aria-label="مسار التنقل" className="mb-5 flex flex-wrap items-center gap-2 text-sm text-subtle">
          <Link href="/" className="transition-colors hover:text-muted">الرئيسية</Link>
          <span aria-hidden="true">/</span>
          <Link href="/genres" className="transition-colors hover:text-muted">التصنيفات</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="font-semibold text-paper">{genre.name_ar}</span>
        </nav>

        {/* الترويسة البطولية */}
        <header className="mb-10">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3">
            <h1 className="text-3xl font-extrabold text-paper md:text-5xl">
              {genre.name_ar}
            </h1>
            {genre.name_en && genre.name_en !== genre.name_ar && (
              <span dir="ltr" className="font-english text-lg text-subtle">{genre.name_en}</span>
            )}
          </div>
          <p className="text-base text-muted md:text-lg">
            أشهر أفلام ومسلسلات {genre.name_ar} المترجمة
          </p>

          {/* بوابتي القسم — نفس ثنائية هوية الموقع (أحمر/أزرق)
              البوابة التي لا محتوى لها لا تُعرض (لا صفحات فارغة) */}
          <div className={`mt-6 grid gap-4 ${topMovies.length > 0 && topSeries.length > 0 ? 'sm:grid-cols-2' : ''}`}>
            {topMovies.length > 0 && (
            <Link
              href={moviesLink}
              className="group relative overflow-hidden rounded-2xl border border-line bg-surface p-5 transition-colors duration-150 hover:border-accent/50 hover:bg-raised"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft">
                    <Film className="h-6 w-6 text-accent" />
                  </span>
                  <div>
                    <div className="text-lg font-black text-paper transition-colors group-hover:text-accent">أفلام {genre.name_ar}</div>
                    <div className="text-sm text-subtle">{topMovies.length > 0 ? `${topMovies.length}+ عمل من الأعلى شهرة` : 'تصفح كل الأفلام'}</div>
                  </div>
                </div>
                <ChevronLeft className="h-5 w-5 text-accent opacity-0 transition-all duration-300 group-hover:-translate-x-1 group-hover:opacity-100" />
              </div>
            </Link>
            )}
            {topSeries.length > 0 && (
            <Link
              href={seriesLink}
              className="group relative overflow-hidden rounded-2xl border border-line bg-surface p-5 transition-colors duration-150 hover:border-accent/50 hover:bg-raised"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft">
                    <Tv className="h-6 w-6 text-accent" />
                  </span>
                  <div>
                    <div className="text-lg font-black text-paper transition-colors group-hover:text-accent">مسلسلات {genre.name_ar}</div>
                    <div className="text-sm text-subtle">{topSeries.length > 0 ? `${topSeries.length}+ عمل من الأعلى شهرة` : 'تصفح كل المسلسلات'}</div>
                  </div>
                </div>
                <ChevronLeft className="h-5 w-5 text-accent opacity-0 transition-all duration-300 group-hover:-translate-x-1 group-hover:opacity-100" />
              </div>
            </Link>
            )}
          </div>
        </header>

        {/* قسم الأفلام */}
        <section className="mb-14">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-extrabold text-paper sm:text-2xl">
              أفلام {genre.name_ar}
            </h2>
            {topMovies.length > 0 && (
              <Link
                href={moviesLink}
                className="group inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-bold text-muted transition-colors duration-150 hover:border-line-strong hover:bg-surface hover:text-paper"
              >
                <span>عرض الكل</span>
                <ChevronLeft className="h-4 w-4" />
              </Link>
            )}
          </div>

          {topMovies.length > 0 ? (
            <div className="grid-responsive gap-x-4 gap-y-6">
              {topMovies.map((movie: any, index: number) => (
                <MovieCard key={movie.id} movie={{...movie, media_type: 'movie'}} index={index} />
              ))}
            </div>
          ) : (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-line/60 bg-surface/30 text-center">
              <Film className="mb-3 h-12 w-12 text-subtle" />
              <p className="text-muted">لا توجد أفلام في هذا التصنيف</p>
            </div>
          )}
        </section>

        {/* قسم المسلسلات */}
        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-extrabold text-paper sm:text-2xl">
              مسلسلات {genre.name_ar}
            </h2>
            {topSeries.length > 0 && (
              <Link
                href={seriesLink}
                className="group inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-bold text-muted transition-colors duration-150 hover:border-line-strong hover:bg-surface hover:text-paper"
              >
                <span>عرض الكل</span>
                <ChevronLeft className="h-4 w-4" />
              </Link>
            )}
          </div>

          {topSeries.length > 0 ? (
            <div className="grid-responsive gap-x-4 gap-y-6">
              {topSeries.map((series: any, index: number) => (
                <MovieCard key={series.id} movie={{...series, media_type: 'tv'}} index={index} forceTv={true} />
              ))}
            </div>
          ) : (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-line/60 bg-surface/30 text-center">
              <Tv className="mb-3 h-12 w-12 text-subtle" />
              <p className="text-muted">لا توجد مسلسلات في هذا التصنيف</p>
            </div>
          )}
        </section>
      </div>

      <div className="pb-12"><Footer /></div>

      {/* شريط الموبايل الثابت — إعلان 6 (320×50) */}
      <MobileStickyAd />
    </div>
  )
}
