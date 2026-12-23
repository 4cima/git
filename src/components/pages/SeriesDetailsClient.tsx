'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import { Star, Clock, Calendar, Heart, Play, ChevronDown } from 'lucide-react'
import clsx from 'clsx'
import Link from 'next/link'
import { sanitizeTitle, sanitizeOverview } from '@/utils/textSanitizer'
import { StealthText, encodeStealthText } from '@/components/ui/StealthText'
import { genreSlugById } from '@/lib/genre-slugs'
import { Footer } from '../layout/Footer'
import { useImageBrightness } from '@/utils/imageAnalysis'
import { MovieCard } from '@/components/features/media/MovieCard'
import { useAuth } from '@/hooks/useAuth'
import { openWatchWithPlayer } from '@/lib/openWatch'
import { preArmPopunder } from '@/lib/ads/waterfall'
import { AdFrame } from '@/components/features/system/AdsterraBanner'
import { VignetteSlot, InPagePushSlot, NativeCardSlot, StickyBottomAd, MultiTagSlot } from '@/components/features/system/adsV2'
import { getAdByNum } from '@/data/ads/4cima.com'

/* الإعلانات لصفحة تفاصيل المسلسل — مطابقة لصفحة تفاصيل الفيلم:
   2 = 300×250 تحت البوستر (بنر أدستيرا الرابح) */
const AD_AFTER_PLAYER = getAdByNum(2)!

interface SeriesDetailsClientProps {
  series: any
  seasons: any[]
  /** «قد يعجبك أيضاً» من السيرفر (series_similar_cache عبر /lib/similar-server) —
   *  لا جلب كلاينتي إطلاقًا: النداء القديم كان ثقيل القراءة على D1 لكل زيارة */
  initialSimilar?: any[]
}

export const SeriesDetailsClient = ({ series, seasons, initialSimilar }: SeriesDetailsClientProps) => {
  const { user } = useAuth() // Check if user is logged in
  const [selectedSeason, setSelectedSeason] = useState<number>(
    seasons.find((s: any) => s.season_number > 0)?.season_number || 1
  )
  const [selectedEpisode, setSelectedEpisode] = useState<number>(1)
  const [isModalOpen, setIsModalOpen] = useState(false)
  /* «قد يعجبك أيضاً» بيانات جاهزة من الـSSR — تُرندر ضمن HTML أولي (روابط حقيقية لمحركات البحث) */
  const similarSeries = initialSimilar ?? []
  const [similarStates, setSimilarStates] = useState<Record<string, 'neutral' | 'favorite' | 'completed'>>({})
  const [volume, setVolume] = useState(100)
  const [isMuted, setIsMuted] = useState(false)
  const [showVolumeSlider, setShowVolumeSlider] = useState(false)
  const [watchLogged, setWatchLogged] = useState(false)
  const [cardState, setCardState] = useState<'neutral' | 'favorite' | 'completed'>('neutral')
  const [stateLoading, setStateLoading] = useState(false)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  // ارتفاع البوستر ثابت هندسيًا (بعرض 300px × نسبة 2/3 = 450px) — لا قياس JS.
  // الأعمدة المطابقة (المعلومات/الطاقم/الإعلان) تحصل على نفس الارتفاع برمجيًا
  // بالكلاسات md:h-[450px] — فلا إعادة رسم بعد التحميل ولا قفز في التخطيط.

  const title = sanitizeTitle(series?.name_ar || series?.name || series?.original_name || 'مسلسل')
  const titleEn = sanitizeTitle(series?.name_en || series?.name || series?.original_name)
  const overview = sanitizeOverview(series?.overview_ar || series?.overview || '')
  const year = series?.first_air_date ? new Date(series.first_air_date).getFullYear() : 'غير محدد'
  // بوابة التقييم: لا يُعرض إلا مع 50 صوتًا فأكثر (تقييمات الأصوات القليلة غير موثوقة)
  const rating = series?.vote_average && (series?.vote_count || 0) >= 50 ? Math.round(series.vote_average * 10) / 10 : 0
  const poster = series?.poster_url || (series?.poster_path ? `/img/w342${series.poster_path}` : '')
  const backdrop = series?.backdrop_url || (series?.backdrop_path ? `/img/w780${series.backdrop_path}` : '')
  
  // Analyze backdrop brightness for adaptive overlay
  const overlayConfig = useImageBrightness(backdrop)
  
  // Parse episode runtime (can be array or single value)
  const episodeRuntime = useMemo(() => {
    if (!series?.episode_run_time) return null
    try {
      // If it's a JSON string array
      if (typeof series.episode_run_time === 'string') {
        const parsed = JSON.parse(series.episode_run_time)
        return Array.isArray(parsed) ? parsed[0] : parsed
      }
      // If it's already an array
      if (Array.isArray(series.episode_run_time)) {
        return series.episode_run_time[0]
      }
      // If it's a number
      return series.episode_run_time
    } catch {
      return null
    }
  }, [series?.episode_run_time])
  
  const effectiveId = series?.tmdb_id || series?.id || 0
  
  // Parse genres from JSON with fallback
  const genres = useMemo(() => {
    if (!series?.genres_json) return []
    try {
      return JSON.parse(series.genres_json) || []
    } catch {
      return []
    }
  }, [series?.genres_json])

  // Parse cast from JSON with fallback
  const cast = useMemo(() => {
    if (!series?.cast_json) return []
    try {
      const castData = JSON.parse(series.cast_json) || []
      return castData.slice(0, 10)
    } catch {
      return []
    }
  }, [series?.cast_json])

  // Parse keywords from seo_keywords_json
  const keywords = useMemo(() => {
    if (!series?.seo_keywords_json) return []
    try {
      const keywordsData = typeof series.seo_keywords_json === 'string' 
        ? JSON.parse(series.seo_keywords_json) 
        : series.seo_keywords_json
      return keywordsData || []
    } catch {
      return []
    }
  }, [series?.seo_keywords_json])

  const trailerKey = useMemo(() => {
    if (series?.trailer_key) return series.trailer_key
    if (!series?.videos) return null
    try {
      const videos = typeof series.videos === 'string' ? JSON.parse(series.videos) : series.videos
      const trailer = videos?.find((v: any) => v.site === 'YouTube' && v.type === 'Trailer')
      return trailer?.key || null
    } catch {
      return null
    }
  }, [series])
  
  // Build YouTube embed URL with quality restriction
  const trailerUrl = useMemo(() => {
    if (!trailerKey) return null
    const params = new URLSearchParams({
      autoplay: '1',
      controls: '0', // واجهتنا الخاصة (إغلاق/صوت/فول سكرين) — من غير شريط يوتيوب
      modestbranding: '1',
      rel: '0',
      fs: '0', // Disable YouTube's fullscreen button
      iv_load_policy: '3',
      disablekb: '1', // Disable keyboard controls to prevent conflicts
      enablejsapi: '1' // Required for postMessage volume/mute control
    })
    return `https://www.youtube.com/embed/${trailerKey}?${params.toString()}`
  }, [trailerKey])

  /* تسليح البوباندَر فور فتح الصفحة (بلا أي تأخير): سكربت الشبكة محتاج 1-2s
     يتجهز بعد التحميل — أي تأخير إضافي كان بيخلي ضغطة المشاهدة تسبقه فيفتح
     البوبندر في الضغطة التالية بدل الأولى */
  useEffect(() => {
    preArmPopunder()
  }, [])

  // Close trailer on scroll
  useEffect(() => {
    if (!isModalOpen) return

    const handleScroll = () => {
      // جوه الفول سكرين المتصفح بيطلق scroll وهو بيكبّر العنصر/بيدوّر الشاشة — ماتقفلش
      if (document.fullscreenElement) return
      handleCloseTrailer()
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    document.addEventListener('wheel', handleScroll, { passive: true })

    return () => {
      window.removeEventListener('scroll', handleScroll)
      document.removeEventListener('wheel', handleScroll)
    }
  }, [isModalOpen])

  // حالات المفضلة لبطاقات "قد يعجبك" — طلب واحد مجمّع بدل طلب لكل بطاقة (كان يسبب 12+ POST بطيئة)
  useEffect(() => {
    if (!user || similarSeries.length === 0) return

    const items = similarSeries
      .filter((it: any) => it.tmdb_id || it.id)
      .map((it: any) => ({ content_type: 'tv', tmdb_id: it.tmdb_id || it.id }))
    if (items.length === 0) return

    let cancelled = false
    fetch('/api/user/card-state', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items })
    })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!cancelled && data?.states) setSimilarStates(data.states)
      })
      .catch(() => {
        // Silent fail — cards fall back to their own behavior
      })

    return () => {
      cancelled = true
    }
  }, [user, similarSeries])

  // Check card state on mount
  useEffect(() => {
    // Don't fetch if user is not logged in
    if (!user || !series?.tmdb_id) return
    
    const fetchState = async () => {
      try {
        const res = await fetch('/api/user/card-state', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: [{ content_type: 'tv', tmdb_id: series.tmdb_id }]
          })
        })
        if (res.ok) {
          const data = await res.json()
          const key = `tv-${series.tmdb_id}`
          if (data.states && data.states[key]) {
            setCardState(data.states[key])
          }
        }
      } catch {
        // Silent fail - user might not be logged in
      }
    }
    
    fetchState()
  }, [user, series?.tmdb_id])

  // Reset watch log when episode changes
  useEffect(() => {
    setWatchLogged(false)
  }, [selectedSeason, selectedEpisode])

  const logWatch = async () => {
    if (watchLogged || !series?.tmdb_id) return
    
    try {
      await fetch('/api/user/watch-progress', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content_type: 'tv',
          tmdb_id: series.tmdb_id,
          title: series.name_ar || series.name_en,
          poster_path: series.poster_path,
          season_number: selectedSeason,
          episode_number: selectedEpisode,
          watch_duration: 0,
          completed: false
        })
      })
      setWatchLogged(true)
    } catch (error) {
      // Silent fail - don't break player
    }
  }

  const handleWatch = () => {
    // Log watch progress, then open the external player (hosted on
    // 4cima.stream) passing series id + season/episode.
    // البوبندر/السمارتلينك يتفعّلان داخل openWatchWithPlayer — طابور الضغطات
    // (src/lib/ads/waterfall.ts) من نفس الضغطة، ولا يوقف المشاهدة أبدًا.
    const id = Number(series?.tmdb_id)
    if (!(Number.isFinite(id) && id > 0)) return
    logWatch()
    openWatchWithPlayer({
      type: 'tv',
      id,
      slug: series?.slug,
      season: selectedSeason,
      episode: selectedEpisode,
      who: user
        ? (user.user_metadata?.name || user.email?.split('@')[0] || '').trim()
        : '',
    })
  }

  const toggleCardState = async () => {
    if (stateLoading || !series?.tmdb_id) return
    
    setStateLoading(true)
    const prevState = cardState
    
    // Optimistic update
    const nextState = cardState === 'neutral' ? 'favorite' : 
                      cardState === 'favorite' ? 'completed' : 'neutral'
    setCardState(nextState)
    
    try {
      const res = await fetch('/api/user/card-action', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content_type: 'tv',
          tmdb_id: series.tmdb_id,
          title: series.name_ar || series.name_en,
          poster_path: series.poster_path
        })
      })
      
      if (!res.ok) {
        // Revert on error
        setCardState(prevState)
      } else {
        const data = await res.json()
        if (data.newState) {
          setCardState(data.newState)
        }
      }
    } catch {
      setCardState(prevState)
    } finally {
      setStateLoading(false)
    }
  }

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseInt(e.target.value)
    setVolume(newVolume)
    if (newVolume === 0) {
      setIsMuted(true)
    } else {
      setIsMuted(false)
    }
  }
  const toggleFullscreen = async () => {
    const modalElement = document.querySelector('.trailer-modal') as HTMLElement
    if (!modalElement) return

    try {
      if (!document.fullscreenElement) {
        // Request fullscreen with different browser methods
        if (modalElement.requestFullscreen) {
          await modalElement.requestFullscreen()
        } else if ((modalElement as any).webkitRequestFullscreen) {
          await (modalElement as any).webkitRequestFullscreen()
        } else if ((modalElement as any).mozRequestFullScreen) {
          await (modalElement as any).mozRequestFullScreen()
        } else if ((modalElement as any).msRequestFullscreen) {
          await (modalElement as any).msRequestFullscreen()
        }
      } else {
        // Exit fullscreen
        if (document.exitFullscreen) {
          await document.exitFullscreen()
        } else if ((document as any).webkitExitFullscreen) {
          await (document as any).webkitExitFullscreen()
        } else if ((document as any).mozCancelFullScreen) {
          await (document as any).mozCancelFullScreen()
        } else if ((document as any).msExitFullscreen) {
          await (document as any).msExitFullscreen()
        }
      }
    } catch (err) {
      console.error('Fullscreen error:', err)
    }
  }

  const toggleMute = () => {
    setIsMuted(!isMuted)
  }

  const handleOpenTrailer = () => {
    setIsModalOpen(true)
    // فول سكرين أفقي فوري — لازم يتنفذ جوه نطاق ضغطة المستخدم (transient activation)
    requestAnimationFrame(() => {
      const modalElement = document.querySelector('.trailer-modal') as HTMLElement | null
      if (modalElement && !document.fullscreenElement) {
        modalElement.requestFullscreen?.()
          .then(() => {
            ;(screen.orientation as any)?.lock?.('landscape')?.catch(() => {})
          })
          .catch(() => {})
      }
    })
  }

  const handleCloseTrailer = () => {
    setIsModalOpen(false)
    // لو المودال ماخدة فول سكرين — نخرج عشان الصفحة ماتفضلش فول سكرين بعد القفل
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {})
    }
  }

  // دفعة تشغيل فورية مزدوجة — autoplay الجاهز بيتعوق أحيانًا، بنكبه بأمر playVideo بعد تحميل الإطار
  useEffect(() => {
    if (!isModalOpen) return
    const sendPlay = () => {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
        'https://www.youtube.com'
      )
    }
    const t1 = setTimeout(sendPlay, 600)
    const t2 = setTimeout(sendPlay, 1800)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [isModalOpen])

  // مزامنة الصوت/الكتم مع iframe يوتيوب — بدونها أزرار الصوت في المودال لا تعمل
  useEffect(() => {
    if (!iframeRef.current || !isModalOpen) return

    const sendVolumeToYouTube = () => {
      const volumeValue = isMuted ? 0 : volume
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({
          event: 'command',
          func: 'setVolume',
          args: [volumeValue]
        }),
        'https://www.youtube.com'
      )

      if (isMuted) {
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({
            event: 'command',
            func: 'mute',
            args: []
          }),
          'https://www.youtube.com'
        )
      } else {
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({
            event: 'command',
            func: 'unMute',
            args: []
          }),
          'https://www.youtube.com'
        )
      }
    }

    // Small delay to ensure iframe is ready
    const timeout = setTimeout(sendVolumeToYouTube, 100)
    return () => clearTimeout(timeout)
  }, [volume, isMuted, isModalOpen])

  // Get episodes for selected season
  const currentSeason = seasons.find((s: any) => s.season_number === selectedSeason)
  const episodeCount = currentSeason?.episode_count || 1
  const episodes = Array.from({ length: episodeCount }, (_, i) => i + 1)

  // (P3 بند 17) بيانات الحلقات الحقيقية من episodes_json — اسم الحلقة يظهر في السيلاكت
  // لما يتوفر: lookup [season][episode] → { name_en, air_date } يُحسب مرة واحدة
  const episodeMeta = useMemo(() => {
    try {
      const rows = series?.episodes_json ? JSON.parse(String(series.episodes_json)) : []
      if (!Array.isArray(rows) || rows.length === 0) return null
      const map: Record<string, Record<string, { name_en?: string; air_date?: string }>> = {}
      for (const r of rows) {
        if (!r || typeof r.season_number !== 'number' || typeof r.episode_number !== 'number') continue
        const sKey = String(r.season_number)
        ;(map[sKey] ||= {})[String(r.episode_number)] = {
          name_en: r.name_en || undefined,
          air_date: r.air_date || undefined,
        }
      }
      return map
    } catch {
      return null
    }
  }, [series?.episodes_json])
  const currentEpisodeMeta = episodeMeta?.[String(selectedSeason)]?.[String(selectedEpisode)]

  return (
    <div className="relative min-h-screen overflow-hidden bg-ink text-paper">
      {/* الخلفية: صورة العمل تحت الجزء العلوي وبتختفي في لون الصفحة */}
      <div className="absolute inset-x-0 top-0 h-[85vh]">
        {backdrop && (
          <div className="absolute inset-0">
            <img src={backdrop} alt="" className="h-full w-full object-cover object-top opacity-50" loading="eager" fetchPriority="high" crossOrigin="anonymous" />
            <div className={`absolute inset-0 ${overlayConfig.gradient}`} />
            <div className="absolute inset-0 bg-gradient-to-b from-ink/40 via-ink/70 to-ink" />
          </div>
        )}
      </div>

      <div className="page-container relative z-10 pb-0 pt-24">
        {/* بانر عريض بعرض الشاشة أعلى الصفحة (Monetag Vignette) */}
        <div className="flex w-full justify-center pb-4">
          <VignetteSlot guard="vignette-top" />
        </div>

        {/* [المحتوى] [إعلان سايدبار 160px على lg فقط] */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_160px]">
          <div className="min-w-0">
            {/* [البوستر] [البيانات] */}
            <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[260px_minmax(0,1fr)] md:gap-10">
              <div className="mx-auto w-full max-w-[260px] md:mx-0">
                <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-raised shadow-[0_30px_60px_-20px_rgba(0,0,0,0.85)] ring-1 ring-white/10">
                  {poster && (
                    <img src={poster} alt={title} className="h-full w-full object-cover" loading="eager" fetchPriority="high" />
                  )}
                </div>
                {/* 300×250 تحت البوستر — سلوت ذكي: هيلتوب In-Page شغال، وبنر أدستيرا القديم احتياطي */}
                <div className="mt-4 flex justify-center">
                  <MultiTagSlot legacy={<AdFrame ad={AD_AFTER_PLAYER} variant="x" />} />
                </div>
              </div>

              <div className="min-w-0">
                {/* سطر المعلومات */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-semibold text-muted">
                  <span className="rounded-md bg-white/10 px-2 py-0.5 text-paper">مسلسل</span>
                  {year && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="h-3.5 w-3.5" />
                      {year}
                    </span>
                  )}
                  {episodeRuntime ? (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      {episodeRuntime}د للحلقة
                    </span>
                  ) : null}
                  {rating > 0 && (
                    <span className="inline-flex items-center gap-1 tabular-nums text-paper">
                      <Star className="h-3.5 w-3.5 fill-accent text-accent" />
                      {rating}
                    </span>
                  )}
                </div>

                <h1 className="mt-3 text-3xl font-extrabold leading-[1.15] text-paper [text-wrap:balance] md:text-5xl">{title}</h1>
                {titleEn && titleEn !== title && (
                  <StealthText
                    as="h2"
                    encodedText={encodeStealthText(titleEn)}
                    className="mt-2 block text-right font-english text-lg font-medium text-muted md:text-xl"
                  />
                )}

                {/* التصنيفات — روابط حقيقية لصفحات التصنيفات (SEO: روابط داخلية) */}
                {genres.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {genres.map((g: any, idx: number) => {
                      const chipCls = 'rounded-full border border-line bg-white/[0.04] px-3 py-1 text-[13px] font-semibold text-paper transition-colors duration-150 hover:border-accent/50 hover:text-accent'
                      const gSlug = genreSlugById(g.tmdb_id ?? g.id)
                      return gSlug ? (
                        <Link key={g.tmdb_id || g.id || `genre-${idx}`} href={`/series/genres/${gSlug}`} className={chipCls}>
                          {g.name_ar || g.name_en || g.name}
                        </Link>
                      ) : (
                        <span key={g.tmdb_id || g.id || `genre-${idx}`} className={chipCls}>
                          {g.name_ar || g.name_en || g.name}
                        </span>
                      )
                    })}
                  </div>
                )}

                {/* المشاهدة + المفضلة */}
                <div className="mt-6 flex min-h-[56px] flex-wrap items-stretch gap-3">
                  <button
                    type="button"
                    onClick={handleWatch}
                    className="btn-primary min-w-[220px] flex-1 justify-start gap-3 px-4 py-3 sm:max-w-[340px] sm:flex-none"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-ink/15">
                      <Play className="h-5 w-5 translate-x-px fill-current" />
                    </span>
                    {/* النص متشفّر بقرار المالك (2026-12-23) — وكذلك الاسم الإنجليزي فوق */}
                    <span className="flex min-w-0 flex-col text-right">
                      <StealthText
                        encodedText={encodeStealthText('مشاهدة المسلسل')}
                        className="whitespace-nowrap text-base font-extrabold leading-tight sm:text-lg"
                      />
                      <span className="text-xs font-semibold leading-tight text-accent-ink/75">الموسم {selectedSeason} - الحلقة {selectedEpisode}</span>
                    </span>
                  </button>
                  {user ? (
                    <button
                      type="button"
                      onClick={toggleCardState}
                      disabled={stateLoading}
                      className={clsx(
                        'flex w-14 shrink-0 items-center justify-center rounded-[10px] border transition-colors duration-150',
                        cardState === 'favorite'
                          ? 'border-transparent bg-danger text-white'
                          : cardState === 'completed'
                          ? 'border-transparent bg-ok text-ink'
                          : 'border-line-strong bg-surface text-paper hover:bg-raised',
                        stateLoading && 'cursor-not-allowed opacity-60'
                      )}
                      title={
                        cardState === 'neutral' ? 'إضافة للمفضلة' :
                        cardState === 'favorite' ? 'نقل لتمت المشاهدة' :
                        'إزالة من تمت المشاهدة'
                      }
                      aria-label={
                        cardState === 'neutral' ? 'إضافة للمفضلة' :
                        cardState === 'favorite' ? 'نقل لتمت المشاهدة' :
                        'إزالة من تمت المشاهدة'
                      }
                    >
                      <Heart className={clsx('h-6 w-6', (cardState === 'favorite' || cardState === 'completed') && 'fill-current')} />
                    </button>
                  ) : (
                    <div aria-hidden="true" className="w-14 shrink-0" />
                  )}
                  {seasons.length > 0 && (
                    <div className="relative min-w-[96px] flex-1 sm:flex-none">
                      <select
                        value={selectedSeason}
                        onChange={(e) => setSelectedSeason(Number(e.target.value))}
                        aria-label="اختر الموسم"
                        className="h-full min-h-[56px] w-full cursor-pointer appearance-none rounded-[10px] border border-line-strong bg-surface pl-8 pr-3 text-sm font-bold text-paper transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {seasons
                          .filter((s: any) => s.season_number > 0)
                          .map((season: any, idx: number) => (
                            <option
                              key={season.id || `season-${season.season_number}-${idx}`}
                              value={season.season_number}
                              className="bg-surface text-paper"
                            >
                              موسم {season.season_number}
                            </option>
                          ))}
                      </select>
                      <ChevronDown aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    </div>
                  )}
                  <div className="relative min-w-[96px] flex-1 sm:flex-none">
                    <select
                      value={selectedEpisode}
                      onChange={(e) => setSelectedEpisode(Number(e.target.value))}
                      aria-label="اختر الحلقة"
                      className="h-full min-h-[56px] w-full cursor-pointer appearance-none rounded-[10px] border border-line-strong bg-surface pl-8 pr-3 text-sm font-bold text-paper transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:max-w-[220px]"
                    >
                      {episodes.map((ep) => {
                        const meta = episodeMeta?.[String(selectedSeason)]?.[String(ep)]
                        return (
                          <option key={ep} value={ep} className="bg-surface text-paper">
                            {meta?.name_en ? `حلقة ${ep} · ${meta.name_en}` : `حلقة ${ep}`}
                          </option>
                        )
                      })}
                    </select>
                    <ChevronDown aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  </div>
                </div>

                {/* القصة */}
                {overview && (
                  <section className="mt-8">
                    <h2 className="text-[15px] font-bold text-paper">القصة</h2>
                    <p className="mt-2 max-w-[68ch] text-[16px] leading-8 text-paper/80">{overview}</p>
                  </section>
                )}

                {keywords.length > 0 && (
                  <section className="mt-6">
                    <h2 className="text-[13px] font-bold text-subtle">كلمات مفتاحية</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {keywords.slice(0, 10).map((keyword: any, index: number) => (
                        <span key={index} className="rounded-md bg-white/[0.05] px-2 py-1 text-xs text-muted">
                          {keyword.name || keyword}
                        </span>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>

            {/* طاقم العمل — صف أفقي بيتسحب (ظاهر على الموبايل كمان) */}
            {cast.length > 0 && (
              <section className="mt-12">
                <h2 className="text-xl font-extrabold text-paper">طاقم العمل</h2>
                <ul className="horizontal-scroll mt-4 flex gap-4 pb-2">
                  {cast.map((person: any, idx: number) => (
                    <li key={person.tmdb_id || person.id || `cast-${idx}`} className="w-24 shrink-0 text-center" dir="ltr">
                      <div className="mx-auto h-20 w-20 overflow-hidden rounded-full bg-raised ring-1 ring-white/10">
                        {person.profile_path ? (
                          <img src={`/img/w185${person.profile_path}`} alt={person.name_ar || person.name_en} className="h-full w-full object-cover" loading="lazy" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-lg text-subtle">؟</div>
                        )}
                      </div>
                      <p className="mt-2 line-clamp-2 text-[12px] font-semibold leading-tight text-paper">{person.name_en || person.name_ar}</p>
                      {(person.character_name || person.character) && (
                        <p className="mt-0.5 line-clamp-1 text-[11px] leading-tight text-subtle">{person.character_name || person.character}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* التريلر */}
            {backdrop && (
              <section className="mt-12">
                <h2 className="text-xl font-extrabold text-paper">التريلر</h2>
                <div
                  className={`group relative mt-4 aspect-video w-full max-w-3xl overflow-hidden rounded-xl bg-raised ring-1 ring-line md:aspect-[21/9] ${trailerKey ? 'cursor-pointer' : ''}`}
                  onClick={trailerKey ? handleOpenTrailer : undefined}
                >
                  <img src={backdrop} alt={title} className="h-full w-full object-cover" loading="lazy" crossOrigin="anonymous" />
                  {trailerKey && (
                    <div className="absolute inset-0 flex items-center justify-center bg-ink/40 transition-colors duration-150 group-hover:bg-ink/25">
                      <button
                        type="button"
                        aria-label="تشغيل التريلر"
                        title="شاهد التريلر"
                        className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-accent-ink shadow-2xl transition-transform duration-150 group-hover:scale-105"
                      >
                        <Play className="h-7 w-7 translate-x-px fill-current" />
                      </button>
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>

          {/* Monetag In-Page Push (عمودي) — lg فقط */}
          <div className="hidden flex-col items-center justify-start lg:flex">
            <InPagePushSlot />
          </div>
        </div>
      </div>

      {/* قد يعجبك أيضاً — بيانات من الـSSR (روابط حقيقية في HTML أولي) */}
      {similarSeries.length > 0 && (
        <div className="page-container relative z-10 pb-12 pt-14">
          <h2 className="mb-5 text-xl font-extrabold text-paper sm:text-2xl">قد يعجبك أيضاً</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {similarSeries.map((item: any, i: number) => (
                  <MovieCard
                    key={item.id}
                    movie={{
                      ...item,
                      media_type: 'tv',
                      title_ar: item.name_ar,
                      title_en: item.name_en,
                      name: item.name_ar || item.name_en
                    }}
                    index={i}
                    initialCardState={(item.tmdb_id || item.id) ? similarStates[`tv-${item.tmdb_id || item.id}`] : undefined}
                  />
                ))}
          </div>

          {/* Native Banner (Adsterra) — بعد «قد يعجبك أيضاً» (خارج الجريد عمدًا) */}
          <NativeCardSlot fit="block" />
        </div>
      )}

      {/* Trailer Modal — في مستوى الجذر عمدًا: حاوية المحتوى (relative z-10) كانت بتعمل stacking context
          بيحبس z-[100] جواها، فقسم «قد يعجبك» الشقيق (نفس z-10 وجاي بعده في الـDOM) كان يظهر فوق النافذة */}
      {isModalOpen && trailerUrl && (
        <div className="fixed inset-0 z-[100] bg-black flex items-center justify-center trailer-modal" onClick={handleCloseTrailer}>
          <div className="relative w-full h-full flex items-center justify-center p-1 sm:p-0" onClick={(e) => e.stopPropagation()}>
            <div className="w-full h-full max-w-full overflow-hidden relative" style={{aspectRatio: '16/9', maxHeight: '100vh'}}>
              <iframe ref={iframeRef} src={trailerUrl} className="absolute inset-0 w-full h-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen style={{border: 'none'}} />
              <div className="absolute top-0 left-0 right-0 h-20 sm:h-24 md:h-28 bg-gradient-to-b from-black via-black to-transparent z-[10]" />
              <div className="absolute bottom-0 left-0 right-0 h-12 sm:h-14 md:h-16 bg-black z-[3]" />
            </div>
            <button onClick={handleCloseTrailer} className="absolute bottom-2 sm:bottom-3 md:bottom-4 right-2 sm:right-3 md:right-4 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors flex items-center gap-1.5 z-50 shadow-lg text-xs sm:text-sm font-bold">
              <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              <span>إغلاق</span>
            </button>
            <div className="absolute bottom-2 sm:bottom-3 md:bottom-4 right-[100px] sm:right-[120px] md:right-[140px] z-50 flex items-center gap-2" onMouseEnter={() => setShowVolumeSlider(true)} onMouseLeave={() => setShowVolumeSlider(false)} dir="ltr">
              <button onClick={toggleMute} aria-label={isMuted || volume === 0 ? 'إلغاء كتم الصوت' : 'كتم الصوت'} className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shadow-lg">
                {isMuted || volume === 0 ? (<svg className="w-5 h-5 sm:w-6 sm:h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>)
                : volume < 50 ? (<svg className="w-5 h-5 sm:w-6 sm:h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M7 9v6h4l5 5V4l-5 5H7z"/></svg>)
                : (<svg className="w-5 h-5 sm:w-6 sm:h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>)}
              </button>
              <div className={`transition-all duration-200 overflow-hidden ${showVolumeSlider ? 'w-24 opacity-100' : 'w-0 opacity-0'}`}>
                <input type="range" min="0" max="100" value={isMuted ? 0 : volume} onChange={handleVolumeChange} className="w-full h-1 bg-white/20 rounded-lg appearance-none cursor-pointer" style={{background: `linear-gradient(to right, #fff ${isMuted ? 0 : volume}%, rgba(255,255,255,0.2) ${isMuted ? 0 : volume}%)`}} />
              </div>
            </div>
            <button onClick={toggleFullscreen} aria-label="ملء الشاشة" className="absolute bottom-2 sm:bottom-3 md:bottom-4 left-2 sm:left-3 md:left-4 w-10 h-10 sm:w-12 sm:h-12 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center z-50 shadow-lg">
              <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>
            </button>
          </div>
        </div>
      )}

      <Footer />

      {/* الشريط السفلي الثابت للموبايل (هيلتوب 300×100) — نفس باقي الصفحات */}
      <StickyBottomAd />
    </div>
  )
}
