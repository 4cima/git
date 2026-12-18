import { Metadata } from 'next'
import Link from 'next/link'
import { Film, Tv } from 'lucide-react'
import { getGenresWithCounts } from '@/lib/genres'
import { AdFrame } from '@/components/features/system/AdsterraBanner'
import { VignetteSlot } from '@/components/features/system/adsV2'
import { MobileStickyAd } from '@/components/features/system/MobileStickyAd'
import { Footer } from '@/components/layout/Footer'
import { getAdByNum } from '@/data/ads/4cima.com'
import { safeJsonLd } from '@/lib/jsonld';

const AD_HEADER = getAdByNum(1)! // 728×90

export const metadata: Metadata = {
  // بدون «| فور سيما» — template في layout يضيفها تلقائياً
  title: 'التصنيفات — تصفح الأفلام والمسلسلات حسب النوع',
  description:
    'استكشف جميع تصنيفات الأفلام والمسلسلات: أكشن، دراما، كوميديا، رعب، خيال علمي وأنواع أخرى — تصفح كل تصنيف مقسّم لأفلام ومسلسلات مترجمة بجودة عالية على 4cima.',
  keywords: [
    'تصنيفات الأفلام',
    'أنواع الأفلام',
    'تصنيفات المسلسلات',
    'أفلام أكشن',
    'أفلام دراما',
    'أفلام رعب',
    'أفلام كوميديا',
    'مسلسلات حسب التصنيف',
    'أفلام مترجمة حسب النوع',
    '4cima',
  ],
  alternates: { canonical: '/genres' },
  openGraph: {
    title: 'التصنيفات — تصفح الأفلام والمسلسلات حسب النوع | فور سيما',
    description:
      'استكشف جميع تصنيفات الأفلام والمسلسلات مقسّمة: أفلام ومسلسلات لكل نوع — أكشن، دراما، كوميديا، رعب وخيال علمي.',
    url: '/genres',
    siteName: 'فور سيما',
    type: 'website',
    locale: 'ar_EG',
    images: [
      {
        url: 'https://4cima.com/og-image.png',
        width: 1200,
        height: 630,
        alt: 'التصنيفات — تصفح الأفلام والمسلسلات حسب النوع',
      },
    ],
  },
}

// Uses direct DB query via shared function (genre_counts table, ~75ms)
export const dynamic = 'force-dynamic' // D1 not available at build time on CI

export default async function GenresPage() {
  const genres = (await getGenresWithCounts())
    // لا يُعرض أي تصنيف بلا أعمال (0 أفلام و0 مسلسلات)
    .filter((g: any) => g.total_count > 0)
    // الأكثر محتوى أولًا — الأكثر فائدة للزائر
    .sort((a: any, b: any) => b.total_count - a.total_count)

  const totalMovies = genres.reduce((s: number, g: any) => s + g.movie_count, 0)
  const totalSeries = genres.reduce((s: number, g: any) => s + g.series_count, 0)

  /* JSON-LD — CollectionPage + ItemList بكل التصنيفات وروابطها (SEO) */
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'تصنيفات الأفلام والمسلسلات',
    description: 'استكشف جميع تصنيفات الأفلام والمسلسلات على 4cima',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: genres.length,
      itemListElement: genres.map((g: any, i: number) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: g.name_ar,
        url: `/genres/${g.slug}`,
      })),
    },
  }

  return (
    <div className="min-h-screen bg-ink text-paper" dir="rtl">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />

      {/* أعلى الصفحة: Monetag Vignette Banner بعرض الشاشة — pt-24 تزاح تحته من النافبار الثابت */}
      <div className="w-full flex justify-center px-3 sm:px-5 md:px-8 lg:px-12 pt-24 pb-3">
        <VignetteSlot guard="vignette-top" />
      </div>

      <div className="mx-auto max-w-[1600px] px-3 sm:px-5 md:px-8 pb-16">

        {/* الترويسة السينمائية */}
        <header className="py-8 md:py-12">
          <h1 className="text-3xl font-extrabold text-paper md:text-5xl">التصنيفات</h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-muted md:text-lg">
            اختر النوع، ثم الأفلام أو المسلسلات من نفس البطاقة.
          </p>
          <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted">
            <span><span className="font-bold tabular-nums text-paper">{genres.length.toLocaleString('ar-EG')}</span> تصنيف</span>
            <span><span className="font-bold tabular-nums text-paper">{totalMovies.toLocaleString('ar-EG')}</span> فيلم</span>
            <span><span className="font-bold tabular-nums text-paper">{totalSeries.toLocaleString('ar-EG')}</span> مسلسل</span>
          </p>
        </header>

        {/* شبكة كروت التصنيفات المنقسمة */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-5">
          {genres.map((genre: any) => {
            const slug: string = genre.slug
            return (
              <div
                key={genre.id}
                className="group relative overflow-hidden rounded-2xl border border-line bg-surface transition-colors duration-150 hover:border-line-strong"
              >
                {/* الجزء العلوي — نظرة عامة على التصنيف */}
                <Link
                  href={`/genres/${slug}`}
                  className="relative block px-5 pb-4 pt-5"
                  aria-label={`نظرة عامة على تصنيف ${genre.name_ar}`}
                >
                  <div className="flex items-center gap-3">
                    <h2 className="text-xl font-extrabold text-paper transition-colors duration-150 group-hover:text-accent">
                      {genre.name_ar}
                    </h2>
                  </div>
                  {genre.name_en && genre.name_en !== genre.name_ar && (
                    <p className="mt-1 text-right font-english text-[12px] text-subtle" dir="ltr">
                      {genre.name_en}
                    </p>
                  )}
                </Link>

                {/* الجزء السفلي — الزر المنقسم: أفلام | مسلسلات
                    (نصفه الفارغ لا يُعرض: تصنيفٌ بلا مسلسلات يُظهر زر أفلام بعرض كامل والعكس) */}
                <div className="relative grid grid-cols-2 border-t border-line/80">
                  {genre.movie_count > 0 && (
                    <Link
                      href={`/movies/genres/${slug}`}
                      className={`group/m flex items-center justify-center gap-2 bg-inherit py-3.5 transition-colors duration-300 hover:bg-accent/10 ${
                        genre.series_count > 0 ? '' : 'col-span-2'
                      }`}
                      aria-label={`أفلام ${genre.name_ar}`}
                    >
                      <Film className="h-4 w-4 text-muted" />
                      <span className="text-sm font-bold text-muted transition-colors duration-300 group-hover/m:text-accent">أفلام</span>
                      <span className="text-sm font-bold tabular-nums text-paper">{genre.movie_count.toLocaleString('ar-EG')}</span>
                    </Link>
                  )}
                  {genre.series_count > 0 && (
                    <Link
                      href={`/series/genres/${slug}`}
                      className={`group/s flex items-center justify-center gap-2 transition-colors duration-300 hover:bg-accent/10 ${
                        genre.movie_count > 0 ? 'border-r border-line/80' : 'col-span-2'
                      }`}
                      aria-label={`مسلسلات ${genre.name_ar}`}
                    >
                      <Tv className="h-4 w-4 text-muted" />
                      <span className="text-sm font-bold text-muted transition-colors duration-300 group-hover/s:text-accent">مسلسلات</span>
                      <span className="text-sm font-bold tabular-nums text-paper">{genre.series_count.toLocaleString('ar-EG')}</span>
                    </Link>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="pb-12"><Footer /></div>

      {/* شريط الموبايل الثابت — إعلان 6 (320×50) */}
      <MobileStickyAd />
    </div>
  )
}
