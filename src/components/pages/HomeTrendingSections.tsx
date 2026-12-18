'use client'

/**
 * HomePageClient — قسم الرائج المُدمج + الأقسام الإضافية
 *
 * الهيكلة الجديدة: قسم واحد مختلط (أفلام + مسلسلات بتداخل الكروت: فيلم/مسلسل/فيلم...)
 * بعنوان = الزر المنقسم السينمائي (SectionSplitHeader): زر «أفلام» | كلمة القسم | زر «مسلسلات».
 * نفس المفهوم مستنسَخ لكل الأقسام الإضافية (خيال علمي، أنمي، جريمة، عربي).
 * لا زر «عرض الكل» ولا كارت CTA — الروابط كلها من الزر المنقسم.
 *
 * يُحمَّل عبر `next/dynamic` (ssr:true) خارج مسار الرندر الحرج لتحسين INP وحجم الباندل.
 */
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Flame } from 'lucide-react'
import { HomePosterCard } from './HomePosterCard'
import { sanitizeTitle } from '@/utils/textSanitizer'
import { HomeCardHeart } from './HomeCardHeart'
import { useDragScroll } from '@/hooks/useDragScroll'
import { HomeExtraSections, type ExtraSectionDef } from './HomeExtraSections'
import { interleave, mapItems } from './homeSectionUtils'
import { AdInRowCard } from './HomeAdCard'
import { SectionSplitHeader, SectionNavArrows } from './SectionSplitHeader'

export interface MediaItem {
  id: number
  tmdb_id?: number
  slug: string
  title: string
  title_ar: string
  title_en: string
  poster_path: string
  backdrop_path: string
  vote_average: number
  overview_ar: string
  year: number
  media_type: 'movie' | 'tv'
  primary_genre: string | null
}

export type CardState = 'neutral' | 'favorite' | 'completed'

interface HomeData {
  trendingMovies: MediaItem[]
  trendingSeries: MediaItem[]
  sciFi?: MediaItem[]
  anime?: MediaItem[]
  crime?: MediaItem[]
  arabicMovies?: MediaItem[]
  arabicSeries?: MediaItem[]
}

export interface HomeTrendingSectionsProps {
  data: HomeData
  isLoggedIn: boolean
  trendingDisplayCount: number
  onTrendingLoadMore: () => void
  getCardState: (item: MediaItem) => CardState
  isCardLoading: (item: MediaItem) => boolean
  toggleCardState: (item: MediaItem, e?: React.MouseEvent) => void
}

type ScrollRef = React.RefObject<HTMLDivElement | null>

/** كارت موحّد للرائج (فيلم أو مسلسل) — نفس هوية الكارت السابقة تمامًا */
function TrendingCard({
  item,
  isLoggedIn,
  getCardState,
  isCardLoading,
  toggleCardState,
  onCardClick,
}: {
  item: MediaItem
  isLoggedIn: boolean
  getCardState: (item: MediaItem) => CardState
  isCardLoading: (item: MediaItem) => boolean
  toggleCardState: (item: MediaItem, e?: React.MouseEvent) => void
  onCardClick?: (e: React.MouseEvent) => void
}) {
  const href = item.media_type === 'movie' ? `/movies/${item.slug}` : `/series/${item.slug}`

  return (
    <HomePosterCard
      href={href}
      onClick={onCardClick}
      title={sanitizeTitle(item.title_ar)}
      titleEn={item.title_en}
      posterPath={item.poster_path}
      year={item.year}
      rating={item.vote_average}
      genre={item.primary_genre}
      isSeries={item.media_type !== 'movie'}
      heart={
        <HomeCardHeart
          state={getCardState(item)}
          loading={isCardLoading(item)}
          onClick={(e) => toggleCardState(item, e)}
          isLoggedIn={isLoggedIn}
        />
      }
    />
  )
}

export function HomeTrendingSections({
  data,
  isLoggedIn,
  trendingDisplayCount,
  onTrendingLoadMore,
  getCardState,
  isCardLoading,
  toggleCardState,
}: HomeTrendingSectionsProps) {
  const trendingScrollRef = useRef<HTMLDivElement>(null)
  const trendingEndRef = useRef<HTMLDivElement>(null)

  /* الأقسام الإضافية — تصل في SSR من initialData (Googlebot يراها في HTML الأول).
     /api/home-sections يبقى احتياطياً للتحيين إن لم تصل البيانات مع الصفحة. */
  type ExtraRaw = { sciFi?: unknown[]; anime?: unknown[]; crime?: unknown[]; arabicMovies?: unknown[]; arabicSeries?: unknown[] }
  const initialExtra: ExtraRaw | null =
    (data?.sciFi?.length || data?.arabicMovies?.length || data?.crime?.length)
      ? { sciFi: data?.sciFi, anime: data?.anime, crime: data?.crime, arabicMovies: data?.arabicMovies, arabicSeries: data?.arabicSeries }
      : null
  const [extraRaw, setExtraRaw] = useState<ExtraRaw | null>(initialExtra)
  const [extraLoading, setExtraLoading] = useState(!initialExtra)

  useEffect(() => {
    if (initialExtra) return
    let cancelled = false
    /* تأجيل جلب الأقسام الإضافية بعد idle (تحت الfold — لا يزاحم الـLCP).
       requestIdleCallback مع timeout أمان، وfallback لـsetTimeout للمتصفحات القديمة. */
    const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }
    const startFetch = () => {
      if (cancelled) return
      fetch('/api/home-sections')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((json: ExtraRaw) => {
          if (!cancelled) {
            setExtraRaw(json)
            setExtraLoading(false)
          }
        })
        .catch(() => {
          if (!cancelled) setExtraLoading(false)
        })
    }
    let idleId = 0
    if (typeof w.requestIdleCallback === 'function') {
      idleId = w.requestIdleCallback(startFetch, { timeout: 4000 })
    } else {
      idleId = window.setTimeout(startFetch, 1500)
    }
    return () => {
      cancelled = true
      if (typeof w.requestIdleCallback === 'function') cancelIdleCallback?.(idleId)
      else window.clearTimeout(idleId)
    }
  }, [])

  // Mouse drag-to-scroll (desktop only). Uses mouse events only, so native touch
  // scrolling & wheel scrolling are unaffected.
  const trendingDrag = useDragScroll<HTMLDivElement>()

  const setTrendingRef = (el: HTMLDivElement | null) => {
    trendingScrollRef.current = el
    ;(trendingDrag.ref as React.MutableRefObject<HTMLDivElement | null>).current = el
  }

  /* قسم الرائج الموحّد — أفلام + مسلسلات بتداخل الكروت (فيلم/مسلسل/فيلم...) */
  const trendingItems = interleave([
    ...(data?.trendingMovies || []),
    ...(data?.trendingSeries || []),
  ])

  // Intersection Observer → lazy-load more trending items
  useEffect(() => {
    if (!trendingEndRef.current || !data || trendingDisplayCount >= trendingItems.length) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          onTrendingLoadMore()
        }
      },
      {
        root: trendingScrollRef.current,
        rootMargin: '400px',
        threshold: 0,
      }
    )

    observer.observe(trendingEndRef.current)
    return () => observer.disconnect()
  }, [trendingDisplayCount, data, onTrendingLoadMore, trendingItems.length])


  // Scroll helper functions
  const scrollHorizontal = useCallback((ref: ScrollRef, direction: 'left' | 'right') => {
    if (!ref.current) return
    const scrollAmount = 800
    ref.current.scrollBy({
      left: direction === 'right' ? scrollAmount : -scrollAmount,
      behavior: 'smooth',
    })
  }, [])

  // العجلة (wheel): لا نعترضها إطلاقاً — التمرير الرأسي بالعجلة يبقى يسكرول الصفحة
  // فوق وتحت بشكل طبيعي، والتنقل الأفقي يكون عبر الأسهم/السحب/لوحة المفاتيح فقط.

  // Keyboard navigation (← →)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && trendingScrollRef.current?.contains(document.activeElement)) {
        e.preventDefault()
        scrollHorizontal(trendingScrollRef, 'left')
      } else if (e.key === 'ArrowRight' && trendingScrollRef.current?.contains(document.activeElement)) {
        e.preventDefault()
        scrollHorizontal(trendingScrollRef, 'right')
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [scrollHorizontal])

  /* 4 أقسام إضافية — كل قسم مختلط (أفلام + مسلسلات) مع تداخل الكروت
     والزر المنقسم يوصل لصفحتي الأفلام والمسلسلات الخاصة بكل قسم */
  const extraSections: ExtraSectionDef[] = [
    {
      title: 'الخيال العلمي',
      icon: 'rocket',
      labelHref: '/genres/science-fiction',
      moviesHref: '/movies/genres/science-fiction',
      seriesHref: '/series/genres/science-fiction',
      items: interleave(mapItems(extraRaw?.sciFi, 'tv')).slice(0, 100),
    },
    {
      title: 'الأنمي والرسوم المتحركة',
      icon: 'clapperboard',
      labelHref: '/genres/animation',
      moviesHref: '/movies/genres/animation',
      seriesHref: '/series/genres/animation',
      items: interleave(mapItems(extraRaw?.anime, 'tv')).slice(0, 100),
    },
    {
      title: 'الجريمة والغموض',
      icon: 'fingerprint',
      labelHref: '/genres/crime',
      moviesHref: '/movies/genres/crime',
      seriesHref: '/series/genres/crime',
      items: interleave(mapItems(extraRaw?.crime, 'movie')).slice(0, 100),
    },
    {
      title: 'عربي',
      icon: 'globe',
      labelHref: '/genres/arabic',
      moviesHref: '/movies/lang/ar',
      seriesHref: '/series/lang/ar',
      items: interleave([
        ...mapItems(extraRaw?.arabicMovies, 'movie').slice(0, 50),
        ...mapItems(extraRaw?.arabicSeries, 'tv').slice(0, 50),
      ].slice(0, 100)),
    },
  ]

  /* أسهم التنقل السينمائية (ديسكتوب) — نفس هوية الزر المنقسم */
  const trendingArrows = (
    <div className="hidden md:block">
      <SectionNavArrows scrollRef={trendingScrollRef} />
    </div>
  )

  return (
    <>
      {/* قسم الرائج الموحّد — عنوانه الزر المنقسم السينمائي (أفلام | الرائج | مسلسلات) */}
      {data && trendingItems.length > 0 && (
        <div className="space-y-6">
          <SectionSplitHeader
            label="الرائج"
            labelIcon={<Flame className="w-6 h-6 text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.6)]" />}
            moviesHref="/movies"
            seriesHref="/series"
            actions={trendingArrows}
          />

          <div
            ref={setTrendingRef}
            onMouseDown={trendingDrag.handleMouseDown}
            className="horizontal-scroll -mx-4 px-4 cursor-grab active:cursor-grabbing min-h-[318px] sm:min-h-[356px]"
            tabIndex={0}
            style={{ userSelect: 'none' }}
          >
            <div className="flex gap-4 pb-4" style={{ width: 'max-content' }}>
              {trendingItems.slice(0, trendingDisplayCount).map((item, idx) => (
                <Fragment key={`trending-${item.media_type}-${item.id}`}>
                  <TrendingCard
                    item={item}
                    isLoggedIn={isLoggedIn}
                    getCardState={getCardState}
                    isCardLoading={isCardLoading}
                    toggleCardState={toggleCardState}
                    onCardClick={(e) => { if (trendingDrag.consumeIfDragged()) e.preventDefault() }}
                  />
                </Fragment>
              ))}

              {/* إعلان رقم 5 — في المكان الفاضي أسفل القائمة (نهاية الصف فقط:
                  كروت منتصف الصف أزيلت — 25 تركيبًا لنفس الزون يثقلون الطابور التسلسلي بلا قيمة) */}
              <AdInRowCard pos="t-end" />

              {/* Sentinel for lazy loading */}
              {trendingDisplayCount < trendingItems.length && (
                <div ref={trendingEndRef} className="flex-shrink-0 w-10" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* الأقسام الإضافية — نفس المفهوم بالضبط (زر منقسم + كروت مختلطة) */}
      <HomeExtraSections
        sections={extraSections}
        loading={extraLoading}
        isLoggedIn={isLoggedIn}
        getCardState={getCardState}
        isCardLoading={isCardLoading}
        toggleCardState={toggleCardState}
      />
    </>
  )
}
