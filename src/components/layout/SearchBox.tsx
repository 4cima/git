'use client'

import { memo, startTransition, useCallback, useState, useEffect, useRef, useMemo } from 'react'
import { X, Film, Tv, Loader2, Star, ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

interface SearchResult {
  id: number
  slug: string
  title_ar?: string
  title_en?: string
  name_ar?: string
  name_en?: string
  poster_path: string
  backdrop_path?: string
  vote_average: number
  media_type: 'movie' | 'tv'
  release_year?: number
  first_air_year?: number
  overview_ar?: string
  genres_json?: string
  popularity?: number
}

type SortOption = 'relevance' | 'rating' | 'year' | 'popularity'
type FilterOption = 'all' | 'movie' | 'tv'

// YouTube-Style Keyboard Component
function YouTubeKeyboard({ onKeyPress, onClose }: { onKeyPress: (key: string) => void; onClose: () => void }) {
  const [layout, setLayout] = useState<'arabic' | 'english' | 'numbers'>('arabic')
  
  const layouts = {
    arabic: [
      ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج'],
      ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ط'],
      ['ئ', 'ء', 'ؤ', 'ر', 'ى', 'ة', 'و', 'ز', 'ظ', 'د', 'ذ']
    ],
    english: [
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
      ['z', 'x', 'c', 'v', 'b', 'n', 'm']
    ],
    numbers: [
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
      ['-', '/', ':', ';', '(', ')', '$', '&', '@', '"'],
      ['.', ',', '?', '!', "'", '#', '%', '*', '+', '=']
    ]
  }
  
  const currentLayout = layouts[layout]
  
  return (
    <div className="space-y-2">
      {currentLayout.map((row, rowIndex) => (
        <div key={rowIndex} className="flex gap-1 justify-center">
          {row.map((key) => (
            <button
              key={key}
              onClick={() => onKeyPress(key)}
              className="px-3 py-2.5 min-w-[32px] bg-raised hover:bg-white/10 active:bg-white/15 border border-line-strong rounded text-sm text-paper font-medium transition-all active:scale-95"
            >
              {key}
            </button>
          ))}
        </div>
      ))}
      
      {/* Bottom Row - Control Keys */}
      <div className="flex gap-1 justify-center items-center pt-1">
        {/* Language Toggle */}
        <button
          onClick={() => setLayout(layout === 'arabic' ? 'english' : 'arabic')}
          className="px-4 py-2.5 bg-accent/30 hover:bg-accent/50 border border-accent/50 rounded text-xs text-accent font-semibold transition-all active:scale-95"
        >
          {layout === 'arabic' ? 'EN' : 'عر'}
        </button>
        
        {/* Numbers Toggle */}
        <button
          onClick={() => setLayout(layout === 'numbers' ? 'arabic' : 'numbers')}
          className="px-4 py-2.5 bg-accent/30 hover:bg-accent/50 border border-accent/50 rounded text-xs text-accent font-semibold transition-all active:scale-95"
        >
          123
        </button>
        
        {/* Space */}
        <button
          onClick={() => onKeyPress('space')}
          className="flex-1 px-8 py-2.5 bg-white/10 hover:bg-white/15 active:bg-white/20 border border-line-strong rounded text-sm text-paper font-medium transition-all active:scale-95"
        >
          مسافة
        </button>
        
        {/* Backspace */}
        <button
          onClick={() => onKeyPress('backspace')}
          className="px-4 py-2.5 bg-accent/30 hover:bg-accent/50 border border-accent/50 rounded text-sm text-accent font-semibold transition-all active:scale-95"
        >
          ⌫
        </button>
        
        {/* Close */}
        <button
          onClick={onClose}
          className="px-4 py-2.5 bg-white/10 hover:bg-white/15 border border-line-strong rounded text-sm text-muted font-semibold transition-all active:scale-95"
        >
          ✕
        </button>
      </div>
    </div>
  )
}

const PAGE = 24

function genreLabel(genresJson?: string): string {
  try {
    const first = JSON.parse(genresJson || '[]')[0]
    return first?.name_ar || first?.name || ''
  } catch {
    return ''
  }
}

/** شبكة النتائج — memo: الكتابة في خانة البحث ماتعيدش رسم الكروت غير لما النتايج تتغير. */
const SearchResults = memo(function SearchResults({ items, onPick }: { items: SearchResult[]; onPick: () => void }) {
  const [limit, setLimit] = useState(PAGE)
  useEffect(() => setLimit(PAGE), [items])

  return (
    <div className="p-2">
      <div className="grid grid-cols-2 gap-2">
        {items.slice(0, limit).map((result) => {
          const year = result.release_year || result.first_air_year
          const titleAr = result.title_ar || result.name_ar || ''
          const titleEn = result.title_en || result.name_en || ''
          const mainGenre = genreLabel(result.genres_json)
          return (
            <Link
              key={`${result.media_type}-${result.id}`}
              href={`/${result.media_type === 'movie' ? 'movies' : 'series'}/${result.slug}`}
              onClick={onPick}
              prefetch={false}
              className="block overflow-hidden rounded-lg border border-line-strong/50 bg-surface/50 transition-colors duration-150 hover:border-accent/50 hover:bg-raised/70"
            >
              <div className="relative aspect-[2/3] bg-raised">
                {result.poster_path ? (
                  <img
                    src={`/img/w154${result.poster_path}`}
                    alt={titleAr}
                    width={154}
                    height={231}
                    className="h-full w-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-subtle">
                    {result.media_type === 'movie' ? <Film size={24} /> : <Tv size={24} />}
                  </div>
                )}
                {result.vote_average > 0 && (
                  <div className="absolute left-1 top-1 flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-accent">
                    <Star size={9} className="fill-accent" />
                    {result.vote_average.toFixed(1)}
                  </div>
                )}
                {year && (
                  <div className="absolute right-1 top-1 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-muted">{year}</div>
                )}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-ink/95 to-transparent px-2 pb-1 pt-4 text-[10px]">
                  <span className="font-bold text-paper">{result.media_type === 'movie' ? 'فيلم' : 'مسلسل'}</span>
                  {mainGenre && <span className="max-w-[60px] truncate text-muted">{mainGenre}</span>}
                </div>
              </div>
              <div className="space-y-0.5 p-1.5">
                <h4 className="line-clamp-1 text-[11px] font-bold leading-tight text-paper">{titleAr}</h4>
                <p className="line-clamp-1 text-[10px] leading-tight text-muted">{titleEn}</p>
              </div>
            </Link>
          )
        })}
      </div>
      {limit < items.length && (
        <button
          type="button"
          onClick={() => setLimit((n) => n + PAGE)}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm font-semibold text-accent transition-colors duration-150 hover:border-accent/50 hover:bg-accent/20"
        >
          عرض المزيد ({items.length - limit})
          <ChevronDown size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  )
})

export function SearchBox() {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  // زرار التحميل حسب الجهاز: أندرويد ← التطبيق (APK)، ويندوز ← برنامج الكمبيوتر (EXE)
  // ومخفي داخل تطبيق/برنامج فور سيما نفسه وعلى باقي الأنظمة
  const [download, setDownload] = useState<'android' | 'windows' | null>(null)
  useEffect(() => {
    const ua = navigator.userAgent
    if (/FourCimaApp/.test(ua)) return
    if (/Android/i.test(ua)) setDownload('android')
    else if (/Windows NT/i.test(ua)) setDownload('windows')
  }, [])
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [closest, setClosest] = useState(false) // مفيش اسم مطابق: المعروض أقرب أسماء
  const [sortBy, setSortBy] = useState<SortOption>('relevance')
  const [filterBy, setFilterBy] = useState<FilterOption>('all')
  const [isListening, setIsListening] = useState(false) // البحث الصوتي
  const [showKeyboard, setShowKeyboard] = useState(false) // الكيبورد الافتراضي
  const searchRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const recognitionRef = useRef<any>(null)
  
  // Auto-collapse on scroll down
  const [isCollapsed, setIsCollapsed] = useState(false)
  const lastScrollY = useRef(0)

  // Close on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Simple auto-collapse on scroll down
  useEffect(() => {
    if (window.innerWidth < 640) { setIsCollapsed(true); return; }

    const handleScroll = () => {
      const currentScrollY = window.scrollY
      
      // Collapse when scrolling down past 100px
      if (currentScrollY > lastScrollY.current && currentScrollY > 100) {
        setIsCollapsed(true)
      } 
      // Expand when scrolling back to top
      else if (currentScrollY < 50) {
        setIsCollapsed(false)
      }
      
      lastScrollY.current = currentScrollY
    }
    
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  // Focus input when opened
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus()
    }
  }, [isOpen])

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl/Cmd + K to open search
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        setIsOpen(true)
      }
      // Escape to close
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false)
        setShowKeyboard(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  // Voice Search Setup
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      if (SpeechRecognition) {
        recognitionRef.current = new SpeechRecognition()
        recognitionRef.current.continuous = false
        recognitionRef.current.interimResults = false
        recognitionRef.current.lang = 'ar-SA' // Arabic by default
        
        recognitionRef.current.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript
          setQuery(transcript)
          setIsListening(false)
        }
        
        recognitionRef.current.onerror = () => {
          setIsListening(false)
        }
        
        recognitionRef.current.onend = () => {
          setIsListening(false)
        }
      }
    }
    
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop()
      }
    }
  }, [])
  
  // Remote Control & Gamepad Support
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return
      
      // Remote Control Keys
      switch(e.key) {
        case 'Enter':
          // Open keyboard or close search
          if (showKeyboard) {
            setShowKeyboard(false)
          }
          break
        case 'ArrowUp':
          e.preventDefault()
          // Navigate results up
          break
        case 'ArrowDown':
          e.preventDefault()
          // Navigate results down
          break
        case 'Back':
        case 'Backspace':
          if (!query) {
            e.preventDefault()
            setIsOpen(false)
          }
          break
      }
    }
    
    // Gamepad support for TV remotes
    let gamepadInterval: NodeJS.Timeout | null = null
    if (isOpen && typeof window !== 'undefined' && 'getGamepads' in navigator) {
      gamepadInterval = setInterval(() => {
        const gamepads = navigator.getGamepads()
        const gamepad = gamepads[0]
        
        if (gamepad) {
          // D-pad up (button 12)
          if (gamepad.buttons[12]?.pressed) {
            // Navigate up
          }
          // D-pad down (button 13)
          if (gamepad.buttons[13]?.pressed) {
            // Navigate down
          }
          // A button (button 0) or Enter
          if (gamepad.buttons[0]?.pressed) {
            // Select result
          }
          // B button (button 1) or Back
          if (gamepad.buttons[1]?.pressed) {
            setIsOpen(false)
          }
        }
      }, 100)
    }
    
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      if (gamepadInterval) clearInterval(gamepadInterval)
    }
  }, [isOpen, showKeyboard, query])
  
  // Touch Gestures Support
  useEffect(() => {
    if (!isOpen || !searchRef.current) return
    
    let touchStartY = 0
    let touchStartX = 0
    
    const handleTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0].clientY
      touchStartX = e.touches[0].clientX
    }
    
    const handleTouchEnd = (e: TouchEvent) => {
      const touchEndY = e.changedTouches[0].clientY
      const touchEndX = e.changedTouches[0].clientX
      const deltaY = touchStartY - touchEndY
      const deltaX = touchStartX - touchEndX
      
      // Swipe down to close search
      if (deltaY < -100 && Math.abs(deltaX) < 50) {
        setIsOpen(false)
      }
      
      // Swipe right to open keyboard
      if (deltaX < -100 && Math.abs(deltaY) < 50) {
        setShowKeyboard(true)
      }
      
      // Swipe left to close keyboard
      if (deltaX > 100 && Math.abs(deltaY) < 50 && showKeyboard) {
        setShowKeyboard(false)
      }
    }
    
    const element = searchRef.current
    element.addEventListener('touchstart', handleTouchStart, { passive: true })
    element.addEventListener('touchend', handleTouchEnd, { passive: true })
    
    return () => {
      element.removeEventListener('touchstart', handleTouchStart)
      element.removeEventListener('touchend', handleTouchEnd)
    }
  }, [isOpen, showKeyboard])
  
  // Start/Stop Voice Search
  const toggleVoiceSearch = () => {
    if (!recognitionRef.current) {
      alert('البحث الصوتي غير مدعوم في هذا المتصفح')
      return
    }
    
    if (isListening) {
      recognitionRef.current.stop()
      setIsListening(false)
    } else {
      recognitionRef.current.start()
      setIsListening(true)
    }
  }

  // Search with debounce
  useEffect(() => {
    if (!query.trim() || query.length < 1) {
      setResults([])
      return
    }

    const controller = new AbortController()
    const timeoutId = setTimeout(async () => {
      setLoading(true)
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal })
        if (response.ok) {
          const data = await response.json()
          // رسم الكروت أولوية أقل من الكتابة: الحرف الجاي يظهر فورًا
          startTransition(() => {
            setResults(data.results || [])
            setClosest(data.closest === true)
          })
        }
      } catch (error) {
        if (!controller.signal.aborted) console.error('Search error:', error)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 200)

    return () => {
      clearTimeout(timeoutId)
      controller.abort()
    }
  }, [query])

  // «الأفضل» = ترتيب السيرفر (الأقرب للاسم ثم الأشهر) زي ما هو
  const filteredAndSortedResults = useMemo(() => {
    const shown = filterBy === 'all' ? results : results.filter(r => r.media_type === filterBy)
    if (sortBy === 'relevance') return shown
    const value = (r: SearchResult) =>
      sortBy === 'rating' ? r.vote_average || 0
        : sortBy === 'year' ? r.release_year || r.first_air_year || 0
        : r.popularity || 0
    return [...shown].sort((a, b) => value(b) - value(a))
  }, [results, sortBy, filterBy])

  const handleClear = () => {
    setQuery('')
    setResults([])
    setClosest(false)
    inputRef.current?.focus()
  }

  const handleResultClick = useCallback(() => {
    setIsOpen(false)
    setQuery('')
    setResults([])
    setClosest(false)
  }, [])
  
// Virtual Keyboard - Handle key press
  const handleKeyPress = (key: string) => {
    if (key === 'backspace') {
      setQuery(prev => prev.slice(0, -1))
    } else if (key === 'space') {
      setQuery(prev => prev + ' ')
    } else if (key === 'clear') {
      setQuery('')
    } else {
      setQuery(prev => prev + key)
    }
    inputRef.current?.focus()
  }

  const stats = useMemo(() => {
    const movies = results.filter(r => r.media_type === 'movie').length
    const series = results.filter(r => r.media_type === 'tv').length
    return { movies, series, total: results.length }
  }, [results])

  return (
    <div ref={searchRef} className="relative flex items-center gap-3">
      {/* تحميل التطبيق — APK موقّع على /app/4cima-app.apk أو برنامج ويندوز على /app/4cima-desktop.exe */}
      {!isOpen && download && (
        <a
          href={download === 'android' ? '/app/4cima-app.apk' : '/app/4cima-desktop.exe'}
          download
          aria-label={download === 'android' ? 'تحميل تطبيق أندرويد' : 'تحميل برنامج ويندوز'}
          className="flex h-10 items-center gap-2 rounded-full px-2.5 text-paper transition-colors duration-150 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3"
        >
          {download === 'android' ? (
            <svg className="h-5 w-5 shrink-0 text-ok" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85a.637.637 0 0 0-.83.22l-1.88 3.24a11.43 11.43 0 0 0-8.94 0L5.65 5.67a.643.643 0 0 0-.87-.2c-.28.18-.37.54-.22.83L6.4 9.48A10.81 10.81 0 0 0 1 18h22a10.81 10.81 0 0 0-5.4-8.52M7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5m10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5"/>
            </svg>
          ) : (
            <svg className="h-[18px] w-[18px] shrink-0 text-[#4cc2ff]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M3 5.1l7.4-1v7.3H3zm8.4-1.15L21 2.6v8.8h-9.6zM3 12.6h7.4v7.3L3 18.9zm8.4 0H21v8.8l-9.6-1.35z"/>
            </svg>
          )}
          <span className="hidden whitespace-nowrap text-[13px] font-bold sm:inline">
            {download === 'android' ? 'تحميل التطبيق' : 'تحميل البرنامج'}
          </span>
        </a>
      )}

      {/* زر البحث — حقل بحث شكلي على الديسكتوب، وأيقونة على الموبايل */}
      {!isOpen && (
        <button
          ref={buttonRef}
          onClick={() => {
            setIsOpen(true)
            setIsCollapsed(false)
          }}
          className={`flex h-10 items-center gap-2 rounded-full border border-line-strong bg-white/[0.06] text-muted backdrop-blur-sm transition-colors duration-150 hover:border-white/30 hover:bg-white/10 hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
            isCollapsed ? 'w-10 justify-center' : 'w-10 justify-center sm:w-56 sm:justify-start sm:px-3.5'
          }`}
          aria-label="بحث"
        >
          <svg className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" aria-hidden="true">
            <circle cx="10" cy="10" r="7"/>
            <path d="M21 21l-6-6"/>
          </svg>
          <span className={`hidden whitespace-nowrap text-[13px] font-semibold ${isCollapsed ? '' : 'sm:inline'}`}>
            ابحث عن فيلم أو مسلسل
          </span>
        </button>
      )}

      {/* Search Modal — مثبت في الـDOM والتحكم بـCSS (بديل framer) — نفس الحركة بالعين */}
      <div
        inert={!isOpen}
        className={`nav-search-modal ${isOpen ? 'nav-search-modal-open' : ''} w-[280px] sm:w-[320px] max-h-screen z-[999] flex flex-col`}
        style={{
          position: 'fixed',
          top: '10px',
          left: '12px',
        }}
      >
              {/* Main Search Container */}
              <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-[0_24px_60px_-20px_rgba(0,0,0,0.95)]">
                
                {/* Header with Search Input */}
                <div className="relative border-b border-line bg-raised/60">
                  <div className="flex items-center gap-2 px-2.5 py-2">
                    <input
                      ref={inputRef}
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(e) => {
                        // Enter → صفحة /search (لا يكسر النتائج المنسدلة ولا مستمع الأسهم/الريموت العام)
                        if (e.key === 'Enter' && query.trim().length >= 1) {
                          e.preventDefault()
                          router.push(`/search?q=${encodeURIComponent(query.trim())}`)
                          handleResultClick()
                        }
                      }}
                      placeholder="اسم الفيلم أو المسلسل..."
                      className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 text-sm font-medium text-paper placeholder-subtle outline-none transition-colors focus:border-accent/60"
                      autoComplete="off"
                    />
                    
                    {loading && (
                      <Loader2 size={20} className="text-accent animate-spin flex-shrink-0" />
                    )}
                    
                    {/* Voice Search Button */}
                    {!loading && (
                      <button
                        onClick={toggleVoiceSearch}
                        className={`flex-shrink-0 transition-all hover:scale-110 active:scale-90 ${
                          isListening
                            ? 'text-accent animate-pulse'
                            : 'text-muted hover:text-accent'
                        }`}
                        aria-label="بحث صوتي"
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
                          <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                          <line x1="12" y1="19" x2="12" y2="22"/>
                        </svg>
                      </button>
                    )}

                    {/* Virtual Keyboard Toggle Button */}
                    {!loading && (
                      <button
                        onClick={() => setShowKeyboard(!showKeyboard)}
                        className={`flex-shrink-0 transition-all hover:scale-110 active:scale-90 ${
                          showKeyboard
                            ? 'text-accent'
                            : 'text-muted hover:text-accent'
                        }`}
                        aria-label="لوحة مفاتيح"
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="2" y="4" width="20" height="16" rx="2"/>
                          <path d="M6 8h.01"/>
                          <path d="M10 8h.01"/>
                          <path d="M14 8h.01"/>
                          <path d="M18 8h.01"/>
                          <path d="M8 12h.01"/>
                          <path d="M12 12h.01"/>
                          <path d="M16 12h.01"/>
                          <path d="M7 16h10"/>
                        </svg>
                      </button>
                    )}

                    {query && !loading && (
                      <button
                        onClick={handleClear}
                        className="text-muted hover:text-accent transition-all hover:scale-110 hover:rotate-90 active:scale-90 flex-shrink-0"
                        aria-label="مسح"
                      >
                        <X size={20} />
                      </button>
                    )}
                  </div>

                  {/* Virtual Keyboard - YouTube Style — انهيار ارتفاع بـCSS grid (بديل framer height auto) */}
                  <div
                    aria-hidden={!showKeyboard}
                    className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-200 ${
                      showKeyboard ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    } bg-ink/95 border-t border-line-strong/30`}
                  >
                    <div className="min-h-0 overflow-hidden px-3 py-3">
                      {showKeyboard && (
                        <YouTubeKeyboard
                          onKeyPress={handleKeyPress}
                          onClose={() => setShowKeyboard(false)}
                        />
                      )}
                    </div>
                  </div>

                  {closest && results.length > 0 && (
                    <p className="border-t border-line-strong/30 px-3 py-2 text-xs text-muted">لا يوجد اسم مطابق تمامًا، وهذه أقرب النتائج:</p>
                  )}

                  {/* Stats Bar with External Type Filter */}
                  {results.length > 0 && (
                    <div
                      className="px-3 py-2 bg-ink/50 border-t border-line-strong/30 space-y-1.5 animate-[nav-fade-down_0.25s_ease-out]"
                    >
                      {/* Type Filter - Row 1 */}
                      <div className="flex items-center gap-1.5">
                        {/* All Button */}
                        <button
                          onClick={() => setFilterBy('all')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${
                            filterBy === 'all'
                              ? 'bg-accent/20 text-accent border border-accent/50'
                              : 'bg-raised/50 text-muted border border-line-strong hover:bg-raised hover:text-muted'
                          }`}
                        >
                          الكل {stats.total}
                        </button>
                        
                        {/* Movies Button */}
                        {stats.movies > 0 && (
                          <button
                            onClick={() => setFilterBy('movie')}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${
                              filterBy === 'movie'
                                ? 'bg-accent/20 text-accent border border-accent/50'
                                : 'bg-raised/50 text-muted border border-line-strong hover:bg-raised hover:text-muted'
                            }`}
                          >
                            أفلام {stats.movies}
                          </button>
                        )}
                        
                        {/* Series Button */}
                        {stats.series > 0 && (
                          <button
                            onClick={() => setFilterBy('tv')}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${
                              filterBy === 'tv'
                                ? 'bg-accent/20 text-accent border border-accent/50'
                                : 'bg-raised/50 text-muted border border-line-strong hover:bg-raised hover:text-muted'
                            }`}
                          >
                            مسلسلات {stats.series}
                          </button>
                        )}
                      </div>
                      
                      {/* Sort Options - Row 2 */}
                      <div className="flex gap-1.5 flex-wrap">
                        {[
                          { value: 'relevance', label: 'الأفضل' },
                          { value: 'rating', label: 'الأعلى تقييماً' },
                          { value: 'year', label: 'الأحدث' },
                          { value: 'popularity', label: 'الأشهر' },
                        ].map((option) => (
                          <button
                            key={option.value}
                            onClick={() => setSortBy(option.value as SortOption)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${
                              sortBy === option.value
                                ? 'bg-accent/20 text-accent border border-accent/50'
                                : 'bg-raised/50 text-muted border border-line-strong hover:bg-raised hover:text-paper'
                            }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                </div>

                {/* Results Area - 2 Columns Grid */}
                <div className="overflow-y-auto max-h-[calc(100vh-120px)] custom-scrollbar">
                  {query.length >= 1 && (
                    <>
                      {filteredAndSortedResults.length > 0 ? (
                        <SearchResults items={filteredAndSortedResults} onPick={handleResultClick} />
                      ) : (
                        !loading && (
                          <div
                            className="py-8 text-center px-3 animate-[nav-card-in_0.25s_ease-out]"
                          >
                            <p className="text-muted text-sm font-semibold mb-1">لا توجد نتائج</p>
                            <p className="text-muted text-xs">جرب كلمات بحث مختلفة</p>
                          </div>
                        )
                      )}
                    </>
                  )}

                  {/* Initial State - Clean and Simple */}
                  {query.length === 0 && (
                    <div
                      className="py-6 px-3 text-center animate-[card-fade-in_0.3s_ease-out]"
                    >
                      <p className="text-muted text-xs">ابدأ البحث للعثور على أفلام ومسلسلات</p>
                    </div>
                  )}

                  {/* No more "write 2 chars" message - now supports 1 char search! */}
                </div>
              </div>
      </div>

      {/* Custom Scrollbar Styles */}
      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(15, 23, 42, 0.5);
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(100, 116, 139, 0.5);
          border-radius: 3px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(148, 163, 184, 0.7);
        }
      `}</style>
    </div>
  )
}

