import { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { executeFirst } from '@/lib/db'
import { getSimilarMovies } from '@/lib/similar-server'
import { MovieDetailsClient } from '@/components/pages/MovieDetailsClient'
import { safeJsonLd } from '@/lib/jsonld';
import { buildDetailsTitle, cleanOverviewText, truncateDescription, sanitizeSeoKeywords } from '@/lib/details-seo'
import { extractTmdbIdFromSlug } from '@/lib/slugGenerator'

// ساعة بدل دقيقة: كاش الحافة (edge-cache-worker) بيغطي الزيارات، وده بيقلل إعادة التوليد من D1
// 60 مرة. التحديثات بعد المزامنة بتوصل فورًا عبر purge_everything في سلسلة ما بعد المزامنة.
export const revalidate = 3600

interface PageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  // المرحلة 2 بند 1: الأعمدة المخزّنة seo_title_ar/seo_description_ar لا تُقرأ ولا تُستخدم
  // أبدًا (قد تحوي كلمات مشاهدة/تحميل أو الاسم الإنجليزي) — التوليد الحي الآمن هو المصدر.
  // المرحلة 2 بند 3: احتياط tmdb_id — استخراج المعرّف من أي صيغة سلاج للجلب المباشر.
  const tmdbId = extractTmdbIdFromSlug(slug) ?? -1
  const movie = await executeFirst(
    `SELECT title_ar, title_en, overview_ar, seo_keywords_json, poster_path, backdrop_path, release_year, genres_json, vote_count, trailer_key, slug
     FROM movies
     WHERE (slug = ? OR tmdb_id = ?)
       AND (filter_status IN ('clean', 'reviewed_approved') OR filter_status IS NULL)
     AND release_year IS NOT NULL AND release_year >= 2000
     ORDER BY (slug = ?) DESC
     LIMIT 1`,
    [slug, tmdbId, slug]
  )
  // العمل غير موجود → 404 فعلي (كان يُرجع { title: 'فيلم غير موجود' } مع HTTP 200 — سبب الـ soft 404)
  if (!movie) notFound()

/* الشمول الكامل 100% (تعديل 2026-10-17): شرط noindex الهزيل مُلغى — كل صفحة
     عمل (clean/reviewed_approved أو NULL) قابلة للفهرسة (index,follow) وتطابق
     وجودها في السايت ماب. */

  // تفادي تكرار اسم الموقع داخل العنوان (يُعاد { absolute } لتجاوز قالب layout)
  const stripBrand = (s: unknown): string =>
    String(s ?? '')
      .replace(/فور\s*سيما/gi, '')
      .replace(/^[\s\-–—|·:]+/, '')
      .replace(/[\s\-–—|·:]+$/, '')
      .replace(/\s{2,}/g, ' ')
      .trim()

  const nameAr = stripBrand(movie.title_ar || movie.title_en) || 'فيلم'

  // القالب (تعديل 2026-10): «فيلم {عربي} ({سنة}) – القصة والأبطال والتريلر | فور سيما»
  // الاسم الإنجليزي لم يعد يدخل وسم <title> إطلاقًا (حماية من تصنيف الصفحة كبث مقرصن)
  const title = buildDetailsTitle({
    typePrefix: 'فيلم',
    nameAr,
    year: movie.release_year,
    intent: ' – القصة والأبطال والتريلر',
  })

  // التصنيفات للقالب الاحتياطي للوصف
  let genres: string[] = []
  try {
    const parsed = movie.genres_json ? JSON.parse(String(movie.genres_json)) : []
    if (Array.isArray(parsed)) {
      genres = parsed.map((g: any) => g?.name_ar || g?.name_en).filter(Boolean).slice(0, 2)
    }
  } catch {}

  // القالب الجديد (بند 3): الوصف يبدأ بالقصة ويُقتطع عند حد جملة/كلمة،
  // وقالب احتياطي فريد من بيانات حقيقية لو مفيش قصة
  const overview = cleanOverviewText(movie.overview_ar || movie.overview)
  const fallbackDesc = `فيلم ${nameAr}${movie.release_year ? ` (${movie.release_year})` : ''} — ${genres.join('، ') || 'عمل سينمائي'} من أفلام فور سيما.`
  const description = truncateDescription(overview || fallbackDesc)
  
  // المرحلة 2 بند 1: الكلمات المفتاحية تُفحص — يُسقط أي كلمة لاتينية أو كلمات
  // (مشاهدة/تحميل/اون لاين/اونلاين/مباشر) المتبقية من الجيل القديم في القاعدة.
  const keywords = sanitizeSeoKeywords(movie.seo_keywords_json)
  
  // og:image: خلفية 16:9 إن توفّرت (أقرب مقاس متاح من TMDB لـ 1200×630 هو w1280 بـ 1280×720)،
  // وإلا الملصق، وإلا صورة الموقع العامة — الصور عبر بروكسي /img/ (مسار عام محايد) وليس image.tmdb.org مباشرة
  const ogImage = movie.backdrop_path
    ? { url: `https://4cima.com/img/w1280${movie.backdrop_path}`, width: 1280, height: 720, alt: title }
    : movie.poster_path
      ? { url: `https://4cima.com/img/w500${movie.poster_path}`, width: 500, height: 750, alt: title }
      : { url: 'https://4cima.com/og-image.png', width: 1200, height: 630, alt: 'فور سيما' }
  // canonical دائمًا على السلاج المخزّن (لو الطلب عبر سلاج قديم/احتياط tmdb_id)
  const pageUrl = `https://4cima.com/movies/${movie.slug || slug}`

  return {
    title: { absolute: title },
    description,
    keywords,
    alternates: { canonical: pageUrl },
    // الشمول الكامل 100%: كل الصفحات قابلة للفهرسة — ترث الافتراضي من layout
    openGraph: {
      type: 'video.movie' as const,
      url: pageUrl,
      title,
      description,
      siteName: 'فور سيما',
      images: [ogImage],
    },
    twitter: {
      card: 'summary_large_image' as const,
      title,
      description,
      images: [ogImage.url],
    },
  }
}

export default async function MovieDetails({ params }: PageProps) {
  const { slug }    = await params
  /* بوابة الإخفاء: المحجوب (blocked) → 404 نظيف بلا JSON-LD ولا بيانات صفحة
     المرحلة 2 بند 3: احتياط tmdb_id — أي صيغة سلاج تُحلّ عبر المعرّف،
     والسلاج غير المطابق للسلاج المخزّن → permanentRedirect 308 للرابط القانوني. */
  const tmdbId      = extractTmdbIdFromSlug(slug) ?? -1
  const movieData   = await executeFirst(
    `SELECT * FROM movies
     WHERE (slug = ? OR tmdb_id = ?)
       AND (filter_status IN ('clean', 'reviewed_approved') OR filter_status IS NULL)
     AND release_year IS NOT NULL AND release_year >= 2000
     ORDER BY (slug = ?) DESC
     LIMIT 1`,
    [slug, tmdbId, slug]
  )
  if (!movieData) notFound()
  if (movieData.slug && movieData.slug !== slug) {
    permanentRedirect(`/movies/${movieData.slug}`)
  }
  const movie       = JSON.parse(JSON.stringify(movieData))

  /* «قد يعجبك أيضاً» — SSR من جداول similar-cache (~15 صفًا بالـPK بدل ~145K في
     نداء الـAPI القديم) — الروابط تظهر في HTML أولي يجعل 86K صفحة التفاصيل
     شبكة مترابطة بدل صفحات يتيمة (علاج Discovered - currently not indexed). */
  const initialSimilar = await getSimilarMovies(Number(movieData.tmdb_id))

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Movie',
    name:            movie.title_ar || movie.title_en || 'فيلم',
    description:     movie.overview_ar || movie.overview || undefined,
    image:           movie.poster_path ? `https://4cima.com/img/w500${movie.poster_path}` : undefined,
    datePublished:   movie.release_date || undefined,
    genre:           (() => {
      try {
        return movie.genres_json ? JSON.parse(String(movie.genres_json)).map((g: any) => g.name_ar || g.name_en) : undefined
      } catch {
        return undefined
      }
    })(),
    inLanguage:      movie.original_language || 'ar',
    // الممثلون من cast_json (P3) — أسماء إنجليزية/عربية كما هي في البيانات
    actor: (() => {
      try {
        const cast = movie.cast_json ? JSON.parse(String(movie.cast_json)) : []
        if (!Array.isArray(cast)) return undefined
        const actors = cast
          .filter((p: any) => p?.name_en || p?.name_ar)
          .slice(0, 8)
          .map((p: any) => ({ '@type': 'Person', name: p.name_ar || p.name_en }))
        return actors.length ? actors : undefined
      } catch {
        return undefined
      }
    })(),
    url:             `https://4cima.com/movies/${slug}`,
    // بوابة التقييم: لا يُصدَّر aggregateRating إلا مع 50 صوتًا فأكثر (يمنع تقييمات غير موثوقة مثل 10/10 بصوت واحد)
    aggregateRating: movie.vote_average && (movie.vote_count || 0) >= 50 ? {
      '@type': 'AggregateRating', ratingValue: movie.vote_average,
      ratingCount: movie.vote_count || 0, bestRating: 10, worstRating: 0
    } : undefined
  }
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: 'https://4cima.com/' },
      { '@type': 'ListItem', position: 2, name: 'أفلام', item: 'https://4cima.com/movies' },
      { '@type': 'ListItem', position: 3, name: movie.title_ar || movie.title_en || 'فيلم', item: `https://4cima.com/movies/${slug}` },
    ],
  }
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbLd) }} />
      <MovieDetailsClient movie={movie} initialSimilar={initialSimilar} />
    </>
  )
}
