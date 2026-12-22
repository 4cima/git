'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import Link from 'next/link'
import {
  Film,
  Tv,
  Star,
  Play,
  ArrowLeft,
  Heart,
} from 'lucide-react'
import { sanitizeTitle, sanitizeOverview } from '@/utils/textSanitizer'
import { Footer } from '@/components/layout/Footer'
import { AdFrame } from '@/components/features/system/AdsterraBanner'
import { VignetteSlot } from '@/components/features/system/adsV2'
import { MobileStickyAd } from '@/components/features/system/MobileStickyAd'
import { getAdByNum } from '@/data/ads/4cima.com'

/* الإعلان المرجعي المتبقي للصفحة الرئيسية — رقم 2 (300×250) بين زر الأفلام وزر المسلسلات.
   (رقم 1 تحت الهيرو ورقم 3 السايد بار حُذفا بناءً على طلب المالك،
    ورقم 5 في صفوف الرائج/الأقسام في HomeAdCard) */
const AD_CTA = getAdByNum(2)!
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'

// Trending sections are chunk-split via next/dynamic to keep them off the very
// first render's critical-path bundle, but they are server-rendered (ssr:true)
// and stable-height placeholders are shown while the chunk hydrates so the page
// does not shift (CLS) when the content arrives.
import dynamic from 'next/dynamic'
import type { HomeTrendingSectionsProps } from './HomeTrendingSections'

function TrendingSectionsLoading() {
  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <div className="w-52 h-9 bg-lumen-muted animate-pulse rounded-2xl" />
        <div className="horizontal-scroll -mx-4 px-4 overflow-hidden">
          <div className="flex gap-4 pb-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton
                key={i}
                variant="card"
                aspectRatio="2/3"
                className="w-40 sm:w-48 shrink-0"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

const HomeTrendingSections = dynamic<HomeTrendingSectionsProps>(
  () => import('./HomeTrendingSections').then((m) => m.HomeTrendingSections),
  {
    ssr: true,
    loading: () => <TrendingSectionsLoading />,
  }
)

interface MediaItem {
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

type CardState = 'neutral' | 'favorite' | 'completed'

interface HomeData {
  trendingMovies: MediaItem[]
  trendingSeries: MediaItem[]
  sciFi?: MediaItem[]
  anime?: MediaItem[]
  crime?: MediaItem[]
  arabicMovies?: MediaItem[]
  arabicSeries?: MediaItem[]
}

interface HomePageClientProps {
  initialData: HomeData
}

/** فلتر مركزي للـ genres الممنوعة (Talk Show + War & Politics + Documentary + History).
 *  الفلتر الفعلي مُطبَّق في الـ server (page.tsx + API routes) — هنا كـ safety net
 *  للحالات اللي ممكن تجيب داتا قديمة من الكاش.
 *  + فلتر السنوات: لا يُعرض أبداً أي عمل أقدم من 10 سنوات في أقسام الصفحة الرئيسية. */
export function HomePageClient({ initialData }: HomePageClientProps) {
  const { user } = useAuth() // Check if user is logged in

  // البيانات تصل من السيرفر جاهزة كـ MediaItem (مُوحَّدة في page.tsx) —
  // الأقسام الإضافية تُجلب كلاينت بعد idle داخل HomeTrendingSections (/api/home-sections)
  const data = useMemo<HomeData>(() => ({
    trendingMovies: initialData.trendingMovies,
    trendingSeries: initialData.trendingSeries,
    sciFi: initialData.sciFi,
    anime: initialData.anime,
    crime: initialData.crime,
    arabicMovies: initialData.arabicMovies,
    arabicSeries: initialData.arabicSeries,
  }), [initialData])

  const [heroIndex, setHeroIndex] = useState(0)
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right'>('left')
  const intervalRef = useRef<NodeJS.Timeout | null>(null)

  // Lazy loading state — قسم الرائج الموحّد (أفلام + مسلسلات مدمجة)
  // 8 كروت فقط في أول شاشة (موبايل-أولاً) — الباقي عبر الـsentinel (IntersectionObserver)
  const [trendingDisplayCount, setTrendingDisplayCount] = useState(8)

  // Card states for hearts
  const [cardStates, setCardStates] = useState<Record<string, CardState>>({})
  const [stateLoading, setStateLoading] = useState<Record<string, boolean>>({})

  // إنشاء قائمة الهيرو — useMemo ليُرسم الهيرو من أول Render على السيرفر
  // (كان useState+useEffect → الهيرو لا يظهر إلا بعد الـhydration = تأخير LCP)
  const heroItems = useMemo<MediaItem[]>(() => {
    if (!data) return []

    const trendingMovies = data.trendingMovies
    const trendingSeries = data.trendingSeries

    // إنشاء قائمة الهيرو من أول 20 عمل فقط
    const heroList: MediaItem[] = []
    const addedIds = new Set<number>()

    // السنة الحالية ديناميكياً — لا سنوات مكتوبة يدوياً (كانت 2026 ثابتة!)
    const currentYear = new Date().getFullYear()
    const currentYearMovies = trendingMovies.filter(item => item.year === currentYear).slice(0, 10)
    const currentYearTv = trendingSeries.filter(item => item.year === currentYear).slice(0, 10)

    const maxItems = Math.max(currentYearMovies.length, currentYearTv.length)
    for (let i = 0; i < maxItems && heroList.length < 10; i++) {
      if (currentYearMovies[i] && !addedIds.has(currentYearMovies[i].id)) {
        heroList.push(currentYearMovies[i])
        addedIds.add(currentYearMovies[i].id)
      }
      if (currentYearTv[i] && !addedIds.has(currentYearTv[i].id) && heroList.length < 10) {
        heroList.push(currentYearTv[i])
        addedIds.add(currentYearTv[i].id)
      }
    }

    if (heroList.length < 10) {
      const allMovies = trendingMovies.slice(0, 20)
      const allTvShows = trendingSeries.slice(0, 20)

      const maxExtra = Math.max(allMovies.length, allTvShows.length)
      for (let i = 0; i < maxExtra && heroList.length < 10; i++) {
        if (allMovies[i] && !addedIds.has(allMovies[i].id) && heroList.length < 10) {
          heroList.push(allMovies[i])
          addedIds.add(allMovies[i].id)
        }
        if (allTvShows[i] && !addedIds.has(allTvShows[i].id) && heroList.length < 10) {
          heroList.push(allTvShows[i])
          addedIds.add(allTvShows[i].id)
        }
      }
    }

    return heroList
  }, [data])


  // دالة لإعادة تشغيل مهلة التبديل التلقائي
  const resetAutoRotate = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
    }
    
    intervalRef.current = setInterval(() => {
      setSwipeDirection('left')
      setHeroIndex((prev) => (prev + 1) % heroItems.length)
    }, 7000)
  }, [heroItems.length])

  // تبديل الهيرو تلقائياً كل 7 ثوانٍ (يرمى لليسار)
  useEffect(() => {
    if (heroItems.length === 0) return
    
    resetAutoRotate()

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
      }
    }
  }, [heroItems.length, resetAutoRotate])



  const handleHeroChange = useCallback((newIndex: number, direction: 'left' | 'right') => {
    setSwipeDirection(direction)
    setHeroIndex(newIndex)
    resetAutoRotate() // إعادة تشغيل المهلة
  }, [resetAutoRotate])

  // سحب الخلفية/المساحة الفارغة لتغيير عمل الهيرو (ماوس) — يُتجاهل على عناصر المعلومات والمربع الملحوظ بـ data-hero-no-swipe
  const beginHeroMouseSwipe = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement
    if (target.closest('[data-hero-no-swipe]')) return
    // منع تحديد النص فقط عند بدء السحب من المساحة الفارغة — النصوص تبقى قابلة للتحديد والنسخ
    e.preventDefault()

    const startX = e.clientX
    const handleMouseMove = (moveEvent: MouseEvent) => {
      const diffX = moveEvent.clientX - startX
      if (Math.abs(diffX) > 50) {
        if (diffX > 0) {
          const newIndex = (heroIndex - 1 + heroItems.length) % heroItems.length
          handleHeroChange(newIndex, 'right')
        } else {
          const newIndex = (heroIndex + 1) % heroItems.length
          handleHeroChange(newIndex, 'left')
        }
        document.removeEventListener('mousemove', handleMouseMove)
        document.removeEventListener('mouseup', handleMouseUp)
      }
    }
    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
  }, [heroIndex, heroItems.length, handleHeroChange])

  // سحب الخلفية/المساحة الفارغة لتغيير عمل الهيرو (لمس) — نفس الاستثناءات
  const beginHeroTouchSwipe = useCallback((e: React.TouchEvent) => {
    const target = e.target as HTMLElement
    if (target.closest('[data-hero-no-swipe]')) return

    const startX = e.touches[0].clientX
    const handleTouchMove = (moveEvent: TouchEvent) => {
      const diffX = moveEvent.touches[0].clientX - startX
      if (Math.abs(diffX) > 50) {
        if (diffX > 0) {
          const newIndex = (heroIndex - 1 + heroItems.length) % heroItems.length
          handleHeroChange(newIndex, 'right')
        } else {
          const newIndex = (heroIndex + 1) % heroItems.length
          handleHeroChange(newIndex, 'left')
        }
        document.removeEventListener('touchmove', handleTouchMove)
        document.removeEventListener('touchend', handleTouchEnd)
      }
    }
    const handleTouchEnd = () => {
      document.removeEventListener('touchmove', handleTouchMove)
      document.removeEventListener('touchend', handleTouchEnd)
    }
    // passive: true — لا نستدعي preventDefault، فلا نحجب thread التمرير
    document.addEventListener('touchmove', handleTouchMove, { passive: true })
    document.addEventListener('touchend', handleTouchEnd)
  }, [heroIndex, heroItems.length, handleHeroChange])
  
  const heroSectionRef = useRef<HTMLElement>(null)

  const heroItem = heroItems.length > 0 ? heroItems[heroIndex] : null

  // Fetch card states — مرة واحدة لكل جلسة تسجيل دخول (كان يُعاد مع كل تحميل
  // كسول: كل زيادة عرض كانت ترسل POST بكل العناصر الظاهرة من جديد!)
  const cardStatesFetchedRef = useRef(false)
  useEffect(() => {
    // Don't fetch if user is not logged in
    if (!user || cardStatesFetchedRef.current) return

    const allItems = [...(data?.trendingMovies || []), ...(data?.trendingSeries || []), ...(heroItems || [])]
    // إزالة التكرار (الهيرو يشارك العناصر مع صفوف الرائج)
    const unique = new Map<string, { content_type: string; tmdb_id: number }>()
    for (const item of allItems) {
      if (!item.tmdb_id && !item.id) continue
      const contentType = item.media_type === 'tv' ? 'tv' : 'movie'
      const tmdbId = item.tmdb_id || item.id
      unique.set(`${contentType}-${tmdbId}`, { content_type: contentType, tmdb_id: tmdbId })
    }
    const items = Array.from(unique.values())
    if (items.length === 0) return

    cardStatesFetchedRef.current = true

    const fetchStates = async () => {
      try {
        const res = await fetch('/api/user/card-state', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items })
        })
        if (res.ok) {
          const result = await res.json()
          setCardStates(result.states || {})
        }
      } catch {
        // Silent fail - user might not be logged in
      }
    }

    fetchStates()
  }, [user, data, heroItems])

  // Toggle card state function
  const toggleCardState = async (item: MediaItem, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    
    const tmdbId = item.tmdb_id
    if (!tmdbId) return
    
    const contentType = item.media_type === 'tv' ? 'tv' : 'movie'
    const key = `${contentType}-${tmdbId}`
    
    if (stateLoading[key]) return
    
    setStateLoading(prev => ({ ...prev, [key]: true }))
    
    const currentState = cardStates[key] || 'neutral'
    const nextState = currentState === 'neutral' ? 'favorite' : 
                      currentState === 'favorite' ? 'completed' : 'neutral'
    
    // Optimistic update
    setCardStates(prev => ({ ...prev, [key]: nextState }))
    
    try {
      const res = await fetch('/api/user/card-action', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content_type: contentType,
          tmdb_id: tmdbId,
          title: item.title_ar || item.title_en,
          poster_path: item.poster_path
        })
      })
      
      if (!res.ok) {
        // Revert on error
        setCardStates(prev => ({ ...prev, [key]: currentState }))
      } else {
        const data = await res.json()
        if (data.newState) {
          setCardStates(prev => ({ ...prev, [key]: data.newState }))
        }
      }
    } catch {
      // Revert on error
      setCardStates(prev => ({ ...prev, [key]: currentState }))
    } finally {
      setStateLoading(prev => ({ ...prev, [key]: false }))
    }
  }
  
  // Get card state for an item
  const getCardState = (item: MediaItem): CardState => {
    const tmdbId = item.tmdb_id
    if (!tmdbId) return 'neutral'
    const contentType = item.media_type === 'tv' ? 'tv' : 'movie'
    const key = `${contentType}-${tmdbId}`
    return cardStates[key] || 'neutral'
  }
  
  // Check if loading
  const isCardLoading = (item: MediaItem): boolean => {
    const tmdbId = item.tmdb_id
    if (!tmdbId) return false
    const contentType = item.media_type === 'tv' ? 'tv' : 'movie'
    const key = `${contentType}-${tmdbId}`
    return stateLoading[key] || false
  }
  
  return (
    <div className="min-h-screen bg-ink text-paper" dir="rtl">

      {/* Single page H1 for SEO (visually hidden — the hero title stays as-is) */}
      <h1 className="sr-only">أحدث الأفلام والمسلسلات المترجمة</h1>

      {/* 2. Hero Banner with Frame and Auto-Rotate - Full Width */}
      {heroItem && (
        <section ref={heroSectionRef} className="w-full">
          <div className="mx-auto max-w-[1920px] px-0 sm:px-6 md:px-8 lg:px-12">
            <div
              className="relative flex h-[72vh] min-h-[480px] w-full items-end overflow-hidden bg-ink sm:rounded-2xl md:h-[78vh]"
              onMouseDown={beginHeroMouseSwipe}
              onTouchStart={beginHeroTouchSwipe}
            >
              {/* Backdrop — عنصر الـLCP الوحيد في الصفحة:
                  موبايل w300 (ديسكتوب w780/w1280 عبر srcset — الموبايل ما ينزّلوش).
                  الـpreload as=image يتولّد تلقائياً من React 19 للـimg ذات fetchPriority="high". */}
              {(heroItem.backdrop_path || heroItem.poster_path) ? (
                <img
                    key={`backdrop-${heroItem.id}`}
                    src={`/img/w780${heroItem.backdrop_path || heroItem.poster_path}`}
                    srcSet={`/img/w300${heroItem.backdrop_path || heroItem.poster_path} 300w, /img/w780${heroItem.backdrop_path || heroItem.poster_path} 780w, /img/w1280${heroItem.backdrop_path || heroItem.poster_path} 1280w`}
                    sizes="(max-width: 640px) 100vw, 1280px"
                    alt=""
                    aria-hidden="true"
                    width={780}
                    height={439}
                    fetchPriority="high"
                    decoding="sync"
                    loading="eager"
                    draggable="false"
                    className="absolute inset-0 h-full w-full cursor-grab object-cover object-[center_30%] active:cursor-grabbing"
                  />
              ) : null}
              {/* تدرّجان: من تحت (للنص) ومن ناحية البداية (يمين) */}
              <div className="absolute inset-0 cursor-grab bg-gradient-to-t from-ink via-ink/55 to-ink/10" />
              <div className="absolute inset-0 cursor-grab bg-gradient-to-l from-ink/85 via-ink/20 to-transparent" />

              {/* Hero Content */}
              <div className="relative z-10 grid h-full w-full grid-cols-1 gap-8 px-5 pb-8 pt-24 md:px-10 md:pb-12 lg:grid-cols-12">
                <div className="flex flex-col justify-end text-right lg:col-span-8">
                  <div className="max-w-xl">
                    {/* سطر معلومات واحد بدل الشارات الملونة */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-semibold text-paper/85" data-hero-no-swipe>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 text-paper backdrop-blur-sm">
                        {heroItem.media_type === 'movie' ? 'فيلم' : 'مسلسل'}
                      </span>
                      {heroItem.year ? <span className="tabular-nums">{heroItem.year}</span> : null}
                      {heroItem.vote_average > 0 && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Star className="h-3.5 w-3.5 fill-accent text-accent" />
                          {heroItem.vote_average.toFixed(1)}
                        </span>
                      )}
                      {heroItem.primary_genre && <span className="text-accent">{heroItem.primary_genre}</span>}
                    </div>

                    <h2
                      className="mt-3 text-4xl font-extrabold leading-[1.1] text-paper [text-wrap:balance] md:text-6xl animate-slideInRight"
                      data-hero-no-swipe
                      key={`title-ar-${heroItem.id}`}
                    >
                      {sanitizeTitle(heroItem.title_ar)}
                    </h2>

                    {heroItem.title_en && (
                      <p
                        dir="ltr"
                        className="mt-2 text-right font-english text-base text-muted md:text-lg"
                        data-hero-no-swipe
                        key={`title-en-${heroItem.id}`}
                      >
                        {sanitizeTitle(heroItem.title_en)}
                      </p>
                    )}

                    <p className="mt-4 line-clamp-3 max-w-lg text-[15px] leading-7 text-paper/80 md:line-clamp-4 md:text-base" data-hero-no-swipe>
                      {sanitizeOverview(heroItem.overview_ar)}
                    </p>

                    <div className="mt-6 flex items-center gap-3" data-hero-no-swipe>
                      <Link
                        href={heroItem.media_type === 'movie' ? `/movies/${heroItem.slug}` : `/series/${heroItem.slug}`}
                        className="btn-primary h-12 px-6 text-[15px]"
                      >
                        <Play className="h-5 w-5 fill-current" />
                        شاهد الآن
                      </Link>

                      {user && (
                        <button
                          type="button"
                          onClick={(e) => toggleCardState(heroItem, e)}
                          disabled={isCardLoading(heroItem)}
                          aria-label={
                            getCardState(heroItem) === 'neutral' ? 'إضافة للمفضلة' :
                            getCardState(heroItem) === 'favorite' ? 'نقل لتمت المشاهدة' :
                            'إزالة من تمت المشاهدة'
                          }
                          className={`flex h-12 w-12 items-center justify-center rounded-[10px] border transition-colors duration-150 ${
                            getCardState(heroItem) === 'favorite'
                              ? 'border-transparent bg-danger text-white'
                              : getCardState(heroItem) === 'completed'
                              ? 'border-transparent bg-ok text-ink'
                              : 'border-white/20 bg-ink/50 text-paper backdrop-blur-sm hover:bg-ink/80'
                          } ${isCardLoading(heroItem) ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                          title={
                            getCardState(heroItem) === 'neutral' ? 'إضافة للمفضلة' :
                            getCardState(heroItem) === 'favorite' ? 'نقل لتمت المشاهدة' :
                            'إزالة من تمت المشاهدة'
                          }
                        >
                          <Heart size={20} className={getCardState(heroItem) === 'neutral' ? '' : 'fill-current'} />
                        </button>
                      )}
                    </div>

                    {/* مؤشر الأعمال المعروضة — بيقول فين انت وبيسمح بالانتقال */}
                    {heroItems.length > 1 && (
                      <div className="mt-5 flex items-center" data-hero-no-swipe>
                        {heroItems.map((item, idx) => (
                          <button
                            key={`dot-${item.id}`}
                            type="button"
                            aria-label={`عرض ${sanitizeTitle(item.title_ar)}`}
                            aria-current={idx === heroIndex ? 'true' : undefined}
                            onClick={() => idx !== heroIndex && handleHeroChange(idx, idx > heroIndex ? 'left' : 'right')}
                            className="flex h-11 min-w-6 items-center justify-center px-1"
                          >
                            <span
                              className={`block h-1 rounded-full transition-all duration-300 ${
                                idx === heroIndex ? 'w-7 bg-accent' : 'w-3 bg-white/30 hover:bg-white/55'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Animated Poster Thumbnail with Swipe Gesture */}
                <div className="hidden items-end justify-center pb-4 lg:col-span-4 lg:flex">
                  <div
                    className="relative aspect-[2/3] w-60 cursor-grab select-none active:cursor-grabbing"
                    data-hero-no-swipe
                    onMouseDown={(e) => {
                      const startX = e.clientX
                      const handleMouseMove = (moveEvent: MouseEvent) => {
                        const diffX = moveEvent.clientX - startX
                        if (Math.abs(diffX) > 50) {
                          if (diffX > 0) {
                            // سحب لليمين - العمل السابق - يرمى لليمين
                            const newIndex = (heroIndex - 1 + heroItems.length) % heroItems.length
                            handleHeroChange(newIndex, 'right')
                          } else {
                            // سحب لليسار - العمل التالي - يرمى لليسار
                            const newIndex = (heroIndex + 1) % heroItems.length
                            handleHeroChange(newIndex, 'left')
                          }
                          document.removeEventListener('mousemove', handleMouseMove)
                          document.removeEventListener('mouseup', handleMouseUp)
                        }
                      }
                      const handleMouseUp = () => {
                        document.removeEventListener('mousemove', handleMouseMove)
                        document.removeEventListener('mouseup', handleMouseUp)
                      }
                      document.addEventListener('mousemove', handleMouseMove)
                      document.addEventListener('mouseup', handleMouseUp)
                    }}
                    onTouchStart={(e) => {
                      const startX = e.touches[0].clientX
                      const handleTouchMove = (moveEvent: TouchEvent) => {
                        const diffX = moveEvent.touches[0].clientX - startX
                        if (Math.abs(diffX) > 50) {
                          if (diffX > 0) {
                            const newIndex = (heroIndex - 1 + heroItems.length) % heroItems.length
                            handleHeroChange(newIndex, 'right')
                          } else {
                            const newIndex = (heroIndex + 1) % heroItems.length
                            handleHeroChange(newIndex, 'left')
                          }
                          document.removeEventListener('touchmove', handleTouchMove)
                          document.removeEventListener('touchend', handleTouchEnd)
                        }
                      }
                      const handleTouchEnd = () => {
                        document.removeEventListener('touchmove', handleTouchMove)
                        document.removeEventListener('touchend', handleTouchEnd)
                      }
                      document.addEventListener('touchmove', handleTouchMove, { passive: true })
                      document.addEventListener('touchend', handleTouchEnd)
                    }}
                  >
                    {heroItems.map((item, idx) => {
                      const isActive = idx === heroIndex
                      const isPrevious = idx === (heroIndex - 1 + heroItems.length) % heroItems.length
                      
                      return (
                        <div
                          key={`hero-${idx}-${item.id}`}
                          className={`absolute inset-0 h-full w-full overflow-hidden rounded-xl shadow-[0_30px_60px_-20px_rgba(0,0,0,0.8)] ring-1 ring-white/10 transition-all duration-700 ${
                            isActive
                              ? swipeDirection === 'left'
                                ? 'opacity-100 rotate-2 z-10 animate-cardEnterFromRight'
                                : 'opacity-100 rotate-2 z-10 animate-cardEnterFromLeft'
                              : isPrevious && swipeDirection === 'left'
                              ? 'opacity-0 -translate-x-32 -translate-y-8 rotate-[-15deg] scale-90 z-0 animate-cardThrowLeft'
                              : isPrevious && swipeDirection === 'right'
                              ? 'opacity-0 translate-x-32 translate-y-8 rotate-[15deg] scale-90 z-0 animate-cardThrowRight'
                              : 'opacity-0 scale-95 z-0'
                          }`}
                        >
                          {/* بوستر جوّه الهيرو — مش LCP: w92/w154 مع low/lazy (باقة B) */}
                          <img
                            src={`/img/w92${item.poster_path}`}
                            srcSet={`/img/w92${item.poster_path} 92w, /img/w154${item.poster_path} 154w`}
                            sizes="(max-width: 640px) 160px, 192px"
                            alt={item.title_ar}
                            width={92}
                            height={138}
                            decoding="async"
                            fetchPriority="low"
                            loading="lazy"
                            className="w-full h-full object-cover pointer-events-none"
                            draggable="false"
                          />
                          
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* تحت الهيرو مباشرة: بنر 300×250 الرابح (eCPM $0.381 — أعلى موضع مشاهدة في الموقع)
          + خانة الفيجنت القديمة (معطلة — ترجيعها سطر) */}
      <div className="flex w-full justify-center px-4 py-4 sm:px-6 md:px-8 lg:px-12">
        <VignetteSlot guard="vignette-home-hero" />
        <AdFrame ad={AD_CTA} variant="x" />
      </div>

      {/* 3. Trending Content Sections — lazy client chunk (off critical path) */}
      <section className="w-full">
        <div className="mx-auto max-w-[1920px] px-4 py-8 sm:px-6 md:px-8 lg:px-12">

          <HomeTrendingSections
            data={data}
            isLoggedIn={!!user}
            trendingDisplayCount={trendingDisplayCount}
            onTrendingLoadMore={() => setTrendingDisplayCount(prev => Math.min(prev + 25, (data.trendingMovies.length + data.trendingSeries.length)))}
            getCardState={getCardState}
            isCardLoading={isCardLoading}
            toggleCardState={toggleCardState}
          />

          {/* بوابة المكتبة — بلاطتان هادئتان: كل الأفلام | إعلان 300×250 (lg) | كل المسلسلات */}
          <div className="mt-12 grid w-full grid-cols-1 items-stretch gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
            <Link
              href="/movies"
              className="group flex min-h-[132px] items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-6 transition-colors duration-150 hover:border-accent/50 hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-[180px] lg:min-h-[220px]"
            >
              <span>
                <Film className="mb-4 h-7 w-7 text-accent" />
                <span className="block text-xl font-extrabold text-paper sm:text-2xl">كل الأفلام</span>
                <span className="mt-1 block text-sm text-muted">تصفّح المكتبة بالتصنيف والسنة والتقييم</span>
              </span>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line-strong text-paper transition-colors duration-150 group-hover:border-transparent group-hover:bg-accent group-hover:text-accent-ink">
                <ArrowLeft className="h-4 w-4" />
              </span>
            </Link>

            {/* إعلان 300×250 (بنر Adsterra الرابح — لمسة صفرية) */}
            <div className="relative flex items-center justify-center overflow-visible py-2">
              <AdFrame ad={AD_CTA} variant="x" />
            </div>

            <Link
              href="/series"
              className="group flex min-h-[132px] items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-6 transition-colors duration-150 hover:border-accent/50 hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-[180px] lg:min-h-[220px]"
            >
              <span>
                <Tv className="mb-4 h-7 w-7 text-accent" />
                <span className="block text-xl font-extrabold text-paper sm:text-2xl">كل المسلسلات</span>
                <span className="mt-1 block text-sm text-muted">كل المواسم والحلقات</span>
              </span>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line-strong text-paper transition-colors duration-150 group-hover:border-transparent group-hover:bg-accent group-hover:text-accent-ink">
                <ArrowLeft className="h-4 w-4" />
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer Component */}
      <Footer />

      {/* إعلان رقم 6 (320×50) — شريط ثابت أسفل الشاشة للموبايل (مطابق لصفحات الكتالوج) */}
      <MobileStickyAd />
    </div>
  )
}
