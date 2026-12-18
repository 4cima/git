'use client'

/**
 * HomePageClient — أقسام إضافية للصفحة الرئيسية (8 أقسام ثابتة من كاشات السيرفر)
 * بنفس هوية كروت الرائج تمامًا وبالآلية نفسها: سحب/لمس، أسهم، وعجلة،
 * عرض أول 25 ثم تحميل كسول حتى 100، وإعلان كل 20 كارت.
 */
import { Fragment, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Clapperboard, Drama, Fingerprint, Flame, Globe, Rocket, Star } from 'lucide-react'
import { HomePosterCard } from './HomePosterCard'
import { sanitizeTitle } from '@/utils/textSanitizer'
import { useDragScroll } from '@/hooks/useDragScroll'
import type { CardState, MediaItem } from './HomeTrendingSections'
import { HomeCardHeart } from './HomeCardHeart'
import { AdInRowCard } from './HomeAdCard'
import { SectionSplitHeader, SectionNavArrows } from './SectionSplitHeader'

/** عدد الكروت المعروضة أول مرة — نفس رقم الرائج بالظبط */
const EXTRA_PAGE_SIZE = 25

export interface ExtraSectionDef {
  title: string
  icon: 'star' | 'flame' | 'drama' | 'rocket' | 'clapperboard' | 'fingerprint' | 'globe'
  /** رابط صفحة القسم المختلط (عنوان القسم + كارت CTA الأخير) */
  labelHref?: string
  /** رابط صفحة أفلام القسم (زر «أفلام» في الزر المنقسم) */
  moviesHref: string
  /** رابط صفحة مسلسلات القسم (زر «مسلسلات» في الزر المنقسم) */
  seriesHref: string
  items: MediaItem[]
}

function SectionIcon({ name }: { name: ExtraSectionDef['icon'] }) {
  switch (name) {
    case 'star':
      return <Star className="w-7 h-7 text-yellow-400" />
    case 'flame':
      return <Flame className="w-7 h-7 text-red-500" />
    case 'drama':
      return <Drama className="w-7 h-7 text-pink-400" />
    case 'rocket':
      return <Rocket className="w-7 h-7 text-violet-400" />
    case 'clapperboard':
      return <Clapperboard className="w-7 h-7 text-amber-300" />
    case 'fingerprint':
      return <Fingerprint className="w-7 h-7 text-emerald-400" />
    case 'globe':
      return <Globe className="w-7 h-7 text-sky-400" />
  }
}

/** كارت بنفس هوية كارت الرائج بالظبط (بوستر + شارات + قلب الحالة + عنوان) */
function ExtraCard({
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

type ScrollRef = React.RefObject<HTMLDivElement | null>

/** صف قسم واحد — نفس آلية صفوف الرائج (سحب + أسهم + عرض ثابت 25 + تحميل كسول + إعلان وسط الكروت) */
function ExtraRow({
  section,
  isLoggedIn,
  getCardState,
  isCardLoading,
  toggleCardState,
}: {
  section: ExtraSectionDef
  isLoggedIn: boolean
  getCardState: (item: MediaItem) => CardState
  isCardLoading: (item: MediaItem) => boolean
  toggleCardState: (item: MediaItem, e?: React.MouseEvent) => void
}) {
  const [displayCount, setDisplayCount] = useState(Math.min(EXTRA_PAGE_SIZE, section.items.length))
  const scrollRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const drag = useDragScroll<HTMLDivElement>()

  const setRef = (el: HTMLDivElement | null) => {
    scrollRef.current = el
    ;(drag.ref as React.MutableRefObject<HTMLDivElement | null>).current = el
  }

  // Intersection Observer → تحميل كسول زي الرائج (من نفس البيانات — بدون ريكوست)
  useEffect(() => {
    if (!endRef.current || displayCount >= section.items.length) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setDisplayCount((prev) => Math.min(prev + EXTRA_PAGE_SIZE, section.items.length))
        }
      },
      { root: scrollRef.current, rootMargin: '400px', threshold: 0 }
    )
    observer.observe(endRef.current)
    return () => observer.disconnect()
  }, [displayCount, section.items])

  return (
    /* content-visibility: auto — الصف تحت الfold: المتصفح يتخطى رسمه لو مش ظاهر،
       والـcontain-intrinsic-size يحجز ارتفاع الصف النهائي تقريباً (لا قفز عند الظهور) */
    <div
      className="space-y-6"
      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 460px' } as React.CSSProperties}
    >
      <SectionSplitHeader
        label={section.title}
        labelIcon={<SectionIcon name={section.icon} />}
        moviesHref={section.moviesHref}
        seriesHref={section.seriesHref}
        actions={
          <div className="hidden md:block">
            <SectionNavArrows scrollRef={scrollRef} />
          </div>
        }
      />

      <div
        ref={setRef}
        onMouseDown={drag.handleMouseDown}
        className="horizontal-scroll -mx-4 px-4 cursor-grab active:cursor-grabbing min-h-[318px] sm:min-h-[356px]"
        tabIndex={0}
        style={{ userSelect: 'none' }}
      >
        <div className="flex gap-4 pb-4" style={{ width: 'max-content' }}>
              {section.items.slice(0, displayCount).map((item, idx) => (
                <Fragment key={`${section.title}-${item.media_type}-${item.tmdb_id || item.id}`}>
                  <ExtraCard
                    item={item}
                    isLoggedIn={isLoggedIn}
                    getCardState={getCardState}
                    isCardLoading={isCardLoading}
                    toggleCardState={toggleCardState}
                    onCardClick={(e) => { if (drag.consumeIfDragged()) e.preventDefault() }}
                  />
                </Fragment>
              ))}

              {/* إعلان رقم 5 — في المكان الفاضي أسفل القائمة (كل الأقسام — نهاية الصف فقط) */}
              <AdInRowCard pos={`x-end-${section.title}`} />

              {/* كارت CTA الأخير — نفس href صفحة القسم المختلط (نفس مقاس كارت البوستر — لا قفز) */}
              {section.labelHref && (
                <Link href={section.labelHref} className="group flex-shrink-0 w-40 sm:w-48">
                  <div className="flex aspect-[2/3] w-full flex-col items-center justify-center gap-3 rounded-2xl border border-line/60 bg-surface/20 text-center transition-all duration-300 hover:-translate-y-1.5 hover:border-line-strong/80 hover:shadow-xl hover:shadow-slate-950/50">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 transition-transform duration-300 group-hover:scale-110">
                      <ArrowLeft className="h-5 w-5 text-amber-300" />
                    </span>
                    <span className="px-3 text-sm font-black text-paper">اكتشف المزيد</span>
                  </div>
                </Link>
              )}

              {/* Sentinel for lazy loading */}
              {displayCount < section.items.length && (
                <div ref={endRef} className="flex-shrink-0 w-10" />
              )}
            </div>
          </div>
        </div>
      )
}

/** التوزيع الإعلاني: كل قسم يعرض إعلانًا واحدًا في نهاية صفه — لا كروت منتصف الصف (تباعد يحافظ على قيمة الظهور) */

/** هيكل عظمي مطابق هيكليًا لصف القسم الحقيقي (نفس الارتفاعات الدقيقة):
    رأس بحجم SectionSplitHeader + شريط بنفس min-h للحاويات الأفقية —
    أي استبداله بالمحتوى لا يغيّر ارتفاع الصفحة (لا قفز للفوتر). */
function ExtraSkeletonRow() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="h-14 w-72 max-w-full rounded-2xl bg-raised/60 animate-pulse" />
      <div className="min-h-[318px] sm:min-h-[356px] flex gap-4 overflow-hidden pb-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex-shrink-0 w-40 sm:w-48">
            <div className="aspect-[2/3] w-full rounded-2xl bg-raised/50 animate-pulse" />
            <div className="h-3 w-3/4 mt-3 rounded bg-raised/40 animate-pulse" />
            <div className="h-3 w-1/2 mt-2 rounded bg-raised/30 animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function HomeExtraSections({
  sections,
  loading,
  isLoggedIn,
  getCardState,
  isCardLoading,
  toggleCardState,
}: {
  sections: ExtraSectionDef[]
  loading?: boolean
  isLoggedIn: boolean
  getCardState: (item: MediaItem) => CardState
  isCardLoading: (item: MediaItem) => boolean
  toggleCardState: (item: MediaItem, e?: React.MouseEvent) => void
}) {
  const visible = sections.filter((s) => s.items.length > 0)
  if (visible.length === 0) {
    // أثناء التحميل: هيكل عظمي بدل فراغ — وبعد فشل الجلب: لا شيء (صامت)
    if (loading) {
      return (
        <>
          <ExtraSkeletonRow />
          <ExtraSkeletonRow />
          <ExtraSkeletonRow />
          <ExtraSkeletonRow />
        </>
      )
    }
    return null
  }

  return (
    <>
      {visible.map((section) => (
        <ExtraRow
          key={section.title}
          section={section}
          isLoggedIn={isLoggedIn}
          getCardState={getCardState}
          isCardLoading={isCardLoading}
          toggleCardState={toggleCardState}
        />
      ))}
    </>
  )
}