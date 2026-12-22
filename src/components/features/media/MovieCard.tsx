'use client'

// Updated: Card layout redesign with overview on hover
import { memo, useState, useEffect, useRef, lazy, Suspense } from 'react'
import type { DragEvent } from 'react'
import { Play, Star, Heart } from 'lucide-react'
import Link from 'next/link'
import { TmdbImage } from '../../common/TmdbImage'
import { translateGenre } from '../../../utils/genreTranslator'
import { getMediaTypeColor } from '../../../utils/genreColors'
import { useAuth } from '@/hooks/useAuth'
import { useInViewOnce } from '@/hooks/useInViewOnce'

const LazyReactPlayer = lazy(() => import('react-player'))

export type Movie = {
  id: number
  slug?: string | null
  title?: string | null
  title_ar?: string | null
  title_en?: string | null
  name?: string | null
  name_ar?: string | null
  name_en?: string | null
  release_date?: string
  first_air_date?: string
  release_year?: number
  first_air_year?: number
  poster_path?: string | null
  backdrop_path?: string | null
  vote_average?: number
  overview?: string
  overview_ar?: string
  overview_en?: string
  media_type?: 'movie' | 'tv' | string
  genre_ids?: number[]
  genres_json?: string
  original_language?: string
  category?: string
  primary_genre?: string
  thumbnail?: string
  videos?: any[]
  aggregate_rating?: number | null
  rating_count?: number
  review_count?: number
  tmdb_id?: number
}

type CardState = 'neutral' | 'favorite' | 'completed'

interface MovieCardProps {
  movie: Movie
  index?: number
  initialCardState?: CardState // Optional: if provided, skip individual API call
  onStateChange?: (newState: CardState, key: string) => void // key = `movie-<tmdb_id>` أو `tv-<tmdb_id>`
  forceTv?: boolean // Force series path regardless of media_type
  /** كروت الثنية الأولى (أول صفوف الديسكتوب): صورة eager + لا إخفاء عند الهيدرايشن */
  eager?: boolean
}

export const MovieCard = memo(({ 
  movie, 
  index = 0, 
  initialCardState,
  onStateChange,
  forceTv = false,
  eager = false
}: MovieCardProps) => {
  const { user } = useAuth() // Check if user is logged in
  const [isHovered, setIsHovered] = useState(false)
  const [trailerKey, setTrailerKey] = useState<string | null>(null)
  const [thumbSrc, setThumbSrc] = useState<string>(((movie as any).thumbnail || '').trim())
  const [cardState, setCardState] = useState<CardState>(initialCardState || 'neutral')
  const hasInteractedRef = useRef(false) // Track if user has clicked

  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Determine titles
  const titleAr = movie.title_ar || movie.name_ar
  const titleEn = movie.title_en || movie.name_en || movie.title || movie.name
  const mainTitle = titleAr || titleEn || 'Untitled'
  const subTitle = titleAr && titleEn && titleAr !== titleEn ? titleEn : null

  // Extract year: priority to release_year/first_air_year integers, fallback to date string prefix
  let year: number | string = ''
  const releaseYear = (movie as any).release_year
  const firstAirYear = (movie as any).first_air_year
  
  if (releaseYear && typeof releaseYear === 'number' && releaseYear > 1800 && releaseYear < 2100) {
    year = releaseYear
  } else if (firstAirYear && typeof firstAirYear === 'number' && firstAirYear > 1800 && firstAirYear < 2100) {
    year = firstAirYear
  } else {
    const date = movie.release_date || movie.first_air_date || ''
    if (date && typeof date === 'string' && /^\d{4}/.test(date)) {
      year = parseInt(date.substring(0, 4), 10)
    }
  }

  const isTv = forceTv || movie.media_type === 'tv' || movie.media_type === 'series' || (movie as any).isSeries === true || (movie as any).type === 'tv' || (movie as any).type === 'series'

  const getMediaType = () => {
    if (isTv) return 'series'
    return 'movies'
  }

  const mediaType = getMediaType()

  // Skip items without slug
  if (!movie.slug || movie.slug.trim() === '' || movie.slug === 'content') {
    return null
  }

  // Build watchUrl with forceTv priority, then location check, then media_type
  let watchUrl: string
  if (forceTv) {
    watchUrl = `/series/${movie.slug}`
  } else if (typeof window !== 'undefined' && window.location.pathname.startsWith('/series')) {
    watchUrl = `/series/${movie.slug}`
  } else {
    watchUrl = `/${mediaType}/${movie.slug}`
  }
  
  const voteAvg = typeof movie.vote_average === 'number' ? movie.vote_average : parseFloat(String(movie.vote_average || 0))
  // بوابة التقييم: لو الصف جاي معاه vote_count نعرض النجمة فقط من 50 صوتًا فأكثر
  // (صفوف مش بتوصل vote_count زي بعض القوائم المجمّعة — سلوكها الحالي زي ما هو لحد ما البايلود يتحدث)
  const votesKnown = typeof (movie as any).vote_count === 'number'
  const votesEnough = !votesKnown || (movie as any).vote_count >= 50
  const rating = voteAvg > 0 && votesEnough ? Math.round(voteAvg * 10) / 10 : null

  // Extract and translate genre to Arabic
  const extractGenre = (genresJson: string | undefined): string | null => {
    if (!genresJson) return null
    try {
      const genres = typeof genresJson === 'string' ? JSON.parse(genresJson) : genresJson
      return Array.isArray(genres) && genres.length > 0 ? genres[0]?.name_ar || null : null
    } catch {
      return null
    }
  }

  const genreRaw = movie.primary_genre || extractGenre(movie.genres_json) || (movie as any).category
  const genre = genreRaw ? (typeof genreRaw === 'string' && /[\u0600-\u06FF]/.test(genreRaw) ? genreRaw : translateGenre(genreRaw)) : null
  
  // Get color schemes
  const mediaTypeColorScheme = getMediaTypeColor(mediaType)

  const hasPosterPath = Boolean(movie.poster_path && movie.poster_path.trim())
  const hasValidTitle = Boolean(mainTitle && mainTitle !== 'Untitled')

  useEffect(() => {
    let mounted = true

    if (isHovered && !trailerKey) {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current)
      hoverTimeoutRef.current = setTimeout(async () => {
        try {
          // Check if videos are already in the movie object
          if (movie.videos && Array.isArray(movie.videos) && movie.videos.length > 0) {
            const trailer = movie.videos.find(
              (v: any) => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser')
            )
            if (mounted && trailer?.key) {
              setTrailerKey(trailer.key)
            }
          } else {
            // Fetch from API if not available
            const apiType = mediaType === 'movies' ? 'movies' :
                           mediaType === 'series' ? 'series' :
                           mediaType
            const endpoint = `/api/${apiType}/${movie.slug}`
            const response = await fetch(endpoint)
            const data = await response.json()

            const videos = data.videos ? (typeof data.videos === 'string' ? JSON.parse(data.videos) : data.videos) : []
            const trailer = videos.find(
              (v: any) => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser')
            )
            if (mounted && trailer?.key) {
              setTrailerKey(trailer.key)
            }
          }
        } catch {
          // Silent fail
        }
      }, 500)
    } else if (!isHovered && hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current)
      hoverTimeoutRef.current = null
    }

    return () => {
      mounted = false
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current)
        hoverTimeoutRef.current = null
      }
    }
  }, [isHovered, trailerKey, mediaType, movie.slug, movie.videos])

  useEffect(() => {
    setThumbSrc(((movie as any).thumbnail || '').trim())
  }, [(movie as any).thumbnail])

  // Update card state when initialCardState changes (only if user hasn't interacted)
  useEffect(() => {
    if (initialCardState !== undefined && !hasInteractedRef.current) {
      setCardState(initialCardState)
    }
  }, [initialCardState])

  // Fetch card state on mount (only if not provided via prop and user logged in)
  useEffect(() => {
    // Skip if state provided via prop, or user not logged in, or user has interacted
    if (initialCardState !== undefined || !user || hasInteractedRef.current) return
    
    const tmdbId = movie.tmdb_id
    if (!tmdbId) return
    
    const fetchState = async () => {
      try {
        const contentType = isTv ? 'tv' : 'movie'
        const res = await fetch('/api/user/card-state', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: [{ content_type: contentType, tmdb_id: tmdbId }]
          })
        })
        if (res.ok) {
          const data = await res.json()
          const key = `${contentType}-${tmdbId}`
          if (data.states && data.states[key]) {
            setCardState(data.states[key])
          }
        }
      } catch {
        // Silent fail - user might not be logged in
      }
    }
    
    fetchState()
  }, [user, movie.tmdb_id, isTv, initialCardState])

  const toggleCardState = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    
    const tmdbId = movie.tmdb_id
    if (!tmdbId) return
    
    // Mark as interacted
    hasInteractedRef.current = true
    
    const prevState = cardState
    const stateKey = `${isTv ? 'tv' : 'movie'}-${tmdbId}`
    
    // Optimistic update - change color immediately
    const nextState = cardState === 'neutral' ? 'favorite' : 
                      cardState === 'favorite' ? 'completed' : 'neutral'
    setCardState(nextState)
    
    // Notify parent if callback provided
    if (onStateChange) {
      onStateChange(nextState, stateKey)
    }
    
    // Fire-and-forget API call
    try {
      const contentType = isTv ? 'tv' : 'movie'
      const res = await fetch('/api/user/card-action', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content_type: contentType,
          tmdb_id: tmdbId,
          title: mainTitle,
          poster_path: movie.poster_path
        })
      })
      
      if (!res.ok) {
        // Silently revert on error (401 or other)
        setCardState(prevState)
        if (onStateChange) {
          onStateChange(prevState, stateKey)
        }
      } else {
        const data = await res.json()
        if (data.newState && data.newState !== nextState) {
          // Server returned different state, sync it
          setCardState(data.newState)
          if (onStateChange) {
            onStateChange(data.newState, stateKey)
          }
        }
      }
    } catch {
      // Silently revert on network error
      setCardState(prevState)
      if (onStateChange) {
        onStateChange(prevState, stateKey)
      }
    }
  }

  // ظهور الكارت عند دخوله الشاشة (بديل whileInView في framer-motion — مرة واحدة، هامش -40px)
  const { ref: revealRef, inView: revealInView } = useInViewOnce<HTMLDivElement>(!eager)

  if (!hasPosterPath || !hasValidTitle) return null

  return (
    <div
      ref={revealRef}
      style={eager ? undefined : { transitionDelay: `${Math.min(index, 8) * 0.03}s` }}
      className={`relative z-0 group/card ${
        eager || revealInView
          ? 'opacity-100 translate-y-0'
          : 'opacity-0 translate-y-3 will-change-[opacity,translate]'
      } ${eager ? '' : 'transition-[opacity,translate] duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)]'}`}
    >
      <Link
        href={watchUrl}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        draggable={false}
        onDragStart={(e: DragEvent<HTMLAnchorElement>) => e.preventDefault()}
        className="block h-full w-full rounded-xl card-polished touch-pan-y focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
      >
        <div className="flex h-full flex-col">
          {/* البوستر — هو نجم الكارت: من غير شارات ملونة فوقه */}
          <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-raised ring-1 ring-line transition-[box-shadow] duration-200 group-hover/card:ring-accent/60">
            {thumbSrc ? (
              <img
                draggable={false}
                src={thumbSrc}
                alt={mainTitle}
                width={342}
                height={513}
                loading={eager ? 'eager' : 'lazy'}
                decoding={eager ? 'sync' : 'async'}
                fetchPriority={eager ? 'high' : 'auto'}
                className="h-full w-full object-cover"
                onError={() => setThumbSrc('')}
              />
            ) : (
              <TmdbImage
                path={movie.poster_path || movie.backdrop_path}
                alt={mainTitle}
                size="w92"
                priority={eager}
                className="h-full w-full"
                fallback={
                  <div className="flex h-full w-full flex-col items-center justify-center bg-raised p-4 text-center text-subtle">
                    <Play size={28} strokeWidth={1.5} className="mb-2 opacity-60" />
                    <span className="line-clamp-2 text-[11px] font-medium">{mainTitle}</span>
                  </div>
                }
              />
            )}

            {/* Lazy Video Layer — ظهور بـCSS (fade 0.3s) */}
            {isHovered && trailerKey && (
              <div className="absolute inset-0 z-10 bg-black animate-[card-fade-in_0.3s_ease-out]">
                <Suspense fallback={null}>
                  <LazyReactPlayer
                    src={`https://www.youtube.com/watch?v=${trailerKey}`}
                    width="100%"
                    height="100%"
                    playing
                    muted
                    loop
                    config={{
                      youtube: {
                        rel: 0,
                        iv_load_policy: 3
                      }
                    }}
                    className="pointer-events-none scale-150"
                  />
                </Suspense>
              </div>
            )}

            {/* التقييم — ركن واحد هادي */}
            {rating != null && (
              <span className="absolute right-2 top-2 z-20 inline-flex items-center gap-1 rounded-md bg-ink/75 px-1.5 py-0.5 text-[12px] font-bold tabular-nums text-paper backdrop-blur-sm">
                <Star size={11} fill="currentColor" className="shrink-0 text-accent" />
                {rating}
              </span>
            )}

            {/* زر القلب (للمسجّلين) */}
            {user && (
              <div className="absolute left-2 top-2 z-30">
                <button
                  type="button"
                  onClick={toggleCardState}
                  aria-label={
                    cardState === 'neutral' ? 'إضافة للمفضلة' :
                    cardState === 'favorite' ? 'نقل لتمت المشاهدة' :
                    'إزالة من تمت المشاهدة'
                  }
                  className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border backdrop-blur-sm transition-colors duration-200 ${
                    cardState === 'favorite'
                      ? 'border-transparent bg-danger text-white'
                      : cardState === 'completed'
                      ? 'border-transparent bg-ok text-ink'
                      : 'border-white/25 bg-ink/70 text-paper hover:bg-ink/90'
                  }`}
                  title={
                    cardState === 'neutral' ? 'إضافة للمفضلة' :
                    cardState === 'favorite' ? 'نقل لتمت المشاهدة' :
                    'إزالة من تمت المشاهدة'
                  }
                >
                  <Heart size={16} className={cardState === 'neutral' ? '' : 'fill-current'} />
                </button>
              </div>
            )}

            {/* عند الـhover (ديسكتوب): التصنيف + القصة + زر التشغيل */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2 bg-gradient-to-t from-ink via-ink/85 to-transparent p-3 pt-12 opacity-0 transition-opacity duration-200 group-hover/card:opacity-100">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-accent-ink">
                <Play size={18} fill="currentColor" className="translate-x-px" />
              </span>
              {genre && <span className="text-[12px] font-bold text-accent">{genre}</span>}
              {(movie.overview_ar || movie.overview) && (
                <p className="line-clamp-3 text-[12px] leading-relaxed text-paper/90">
                  {movie.overview_ar || movie.overview}
                </p>
              )}
            </div>
          </div>

          {/* العنوان + سطر معلومات واحد */}
          <div className="px-0.5 pt-2.5">
            <h3 className="line-clamp-1 text-[14px] font-bold leading-snug text-paper transition-colors duration-200 group-hover/card:text-accent">
              {mainTitle}
            </h3>
            <div className="mt-1 flex min-w-0 items-center gap-2 text-[12px] leading-tight text-muted">
              {isTv && <span className="shrink-0 font-semibold text-paper/80">{mediaTypeColorScheme.label}</span>}
              {isTv && year && <span aria-hidden className="h-3 w-px shrink-0 bg-line-strong" />}
              {year && <span className="shrink-0 tabular-nums">{year}</span>}
              {subTitle && year && <span aria-hidden className="h-3 w-px shrink-0 bg-line-strong" />}
              {subTitle && (
                <span dir="ltr" className="min-w-0 truncate font-english text-subtle">
                  {subTitle}
                </span>
              )}
            </div>
          </div>
        </div>
      </Link>
    </div>
  )
}, (prev, next) => {
  return prev.movie.id === next.movie.id && prev.index === next.index
})

MovieCard.displayName = 'MovieCard'
