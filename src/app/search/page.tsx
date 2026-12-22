import type { Metadata } from 'next'
import Link from 'next/link'
import { MovieCard, type Movie } from '@/components/features/media/MovieCard'
import { searchContent, type SearchContentItem } from '@/lib/search-content'
import { AdFrame } from '@/components/features/system/AdsterraBanner'
import { MobileStickyAd } from '@/components/features/system/MobileStickyAd'
import { getAdByNum } from '@/data/ads/4cima.com'

// إعلان أسفل نتائج البحث (300×250 — يتصغر تلقائيًا على الشاشات الضيقة) + شريط موبايل ثابت
const AD_SEARCH_BOTTOM = getAdByNum(2)!

export const dynamic = 'force-dynamic'

interface SearchPageProps {
  searchParams: Promise<{ q?: string | string[] }>
}

function readQuery(q?: string | string[]): string {
  const raw = Array.isArray(q) ? q[0] : q
  return (raw ?? '').trim().slice(0, 100)
}

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const { q } = await searchParams
  const query = readQuery(q)
  return {
    // title مطلق لتجاوز قالب layout («%s | فور سيما | 4cima») ومطابقة الصيغة المطلوبة
    title: { absolute: query ? `بحث: ${query} | فور سيما` : 'بحث | فور سيما' },
    // لا فهرسة لصفحات الاستعلامات (منع تكاثر صفحات q في Google) — مع المتابعة في الروابط
    robots: { index: false, follow: true },
  }
}

// نفس قاعدة SearchBox (السطر 757): media_type 'tv' → /series، وإلا /movies
function toCardMovie(r: SearchContentItem): Movie {
  return {
    id: r.id,
    slug: r.slug,
    title_ar: r.title_ar ?? null,
    title_en: r.title_en ?? null,
    name_ar: r.name_ar ?? null,
    name_en: r.name_en ?? null,
    poster_path: r.poster_path ?? null,
    backdrop_path: r.backdrop_path ?? null,
    vote_average: r.vote_average,
    release_year: r.release_year,
    first_air_year: r.first_air_year,
    media_type: r.media_type === 'tv' ? 'tv' : 'movie',
    genres_json: r.genres_json,
  }
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const { q } = await searchParams
  const query = readQuery(q)

  // نفس مصدر الهيدر: دالة البحث المشتركة التي تخدم /api/search
  let results: SearchContentItem[] = []
  let totalFound = 0
  let closest = false
  let failed = false
  if (query) {
    try {
      const res = await searchContent(query)
      results = res.results
      totalFound = res.totalFound
      closest = res.closest === true
    } catch (err) {
      console.error('Search page failed:', err)
      failed = true
    }
  }

  // MovieCard يخفي العناصر بلا slug/ملصق/عنوان — نفلترها مسبقاً لتجنب خانات فارغة في الشبكة
  const cards = results
    .filter(r => r.slug && r.slug.trim() !== '' && r.poster_path && (r.title_ar || r.title_en || r.name_ar || r.name_en))
    .map(toCardMovie)

  return (
    <div className="min-h-screen bg-ink text-paper" dir="rtl">
      <div className="page-container pb-12 pt-32 md:pt-28">
        {/* رأس الصفحة */}
        <header className="mb-8">
          <h1 className="text-2xl font-extrabold md:text-4xl">
            {query ? (
              <span>
                نتائج البحث عن: <span className="text-accent">{query}</span>
              </span>
            ) : (
              <span>البحث</span>
            )}
          </h1>
          {query && (
            <p className="text-muted mt-2 text-sm">
              {failed
                ? 'البحث غير متاح الآن'
                : closest
                  ? 'لا يوجد اسم مطابق تمامًا، وهذه أقرب النتائج:'
                  : totalFound > 0
                    ? `تم العثور على ${totalFound} نتيجة`
                    : 'لا توجد نتائج مطابقة'}
            </p>
          )}
        </header>

        {/* الحالات: فاضي / لا نتائج / نتائج */}
        {!query ? (
          <div className="py-16 text-center">
            <p className="text-muted font-semibold mb-2">اكتب كلمة للبحث عن أفلام ومسلسلات</p>
            <p className="text-subtle text-sm">استخدم حقل البحث في الأعلى أو اضغط Ctrl + K</p>
          </div>
        ) : cards.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-muted font-semibold mb-2">{failed ? 'تعذّر البحث مؤقتًا' : 'لا توجد نتائج'}</p>
            <p className="text-subtle text-sm mb-6">{failed ? 'حدّث الصفحة وأعد المحاولة' : 'جرّب كلمات بحث مختلفة أو أقصر'}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/movies" className="btn-secondary px-5 py-2.5 text-sm">
                تصفح الأفلام
              </Link>
              <Link href="/series" className="btn-secondary px-5 py-2.5 text-sm">
                تصفح المسلسلات
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {cards.map((movie, index) => (
              <MovieCard key={`${movie.media_type}-${movie.id}`} movie={movie} index={index} initialCardState="neutral" />
            ))}
          </div>
        )}

        {/* إعلان أسفل منطقة النتائج — باحث نشط = نية عالية، والموضع بعد النتائج يحفظ نظافة البحث */}
        <div className="mt-10 flex justify-center">
          <AdFrame ad={AD_SEARCH_BOTTOM} variant="x" />
        </div>
      </div>

      {/* شريط إعلان الموبايل الثابت (320×50) — مطابق لباقي صفحات الموقع */}
      <MobileStickyAd />
    </div>
  )
}
