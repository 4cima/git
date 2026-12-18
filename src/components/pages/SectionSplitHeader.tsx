'use client'

/**
 * SectionSplitHeader — رأس أقسام الصفحة الرئيسية: عنوان القسم + رابطين
 * هادئين (أفلام / مسلسلات) + أسهم التمرير في الطرف التاني (ديسكتوب فقط —
 * على الموبايل السحب بالإصبع).
 */
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Film, Tv } from 'lucide-react'

interface SectionSplitHeaderProps {
  /** كلمة القسم الثابتة في الوسط */
  label: string
  /** أيقونة اختيارية تظهر بجانب كلمة القسم */
  labelIcon?: React.ReactNode
  /** رابط صفحة أفلام القسم */
  moviesHref: string
  /** رابط صفحة مسلسلات القسم */
  seriesHref: string
  /** رابط صفحة القسم المختلط — عند توفره تصبح كلمة القسم heading (h2) قابلًا للضغط */
  labelHref?: string
  /** عناصر إضافية تُعرض في الطرف الآخر من الصف (مثل أسهم التنقل) */
  actions?: React.ReactNode
}

export function SectionSplitHeader({
  label,
  labelIcon,
  moviesHref,
  seriesHref,
  labelHref,
  actions,
}: SectionSplitHeaderProps) {
  const linkBase =
    'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line px-3 text-[13px] font-bold text-muted transition-colors duration-150 hover:border-line-strong hover:bg-surface hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        {/* عنوان القسم — عند توفر labelHref يصبح رابطًا لصفحة القسم المختلط */}
        <h2 className="flex min-w-0 items-center gap-2 text-xl font-extrabold leading-tight text-paper sm:text-2xl">
          {labelIcon ? <span className="text-accent [&_svg]:h-5 [&_svg]:w-5">{labelIcon}</span> : null}
          {labelHref ? (
            <Link href={labelHref} className="min-w-0 transition-colors hover:text-accent">
              <span className="line-clamp-1 break-words">{label}</span>
            </Link>
          ) : (
            <span className="line-clamp-1 break-words">{label}</span>
          )}
        </h2>

        {/* روابط القسم: أفلام / مسلسلات */}
        <nav aria-label={`تصفح ${label}`} className="flex items-center gap-2">
          <Link href={moviesHref} aria-label={`تصفح أفلام ${label}`} className={linkBase}>
            <Film className="h-3.5 w-3.5" />
            أفلام
          </Link>
          <Link href={seriesHref} aria-label={`تصفح مسلسلات ${label}`} className={linkBase}>
            <Tv className="h-3.5 w-3.5" />
            مسلسلات
          </Link>
        </nav>
      </div>

      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  )
}

/**
 * SectionNavArrows — أسهم التنقل السينمائية لأقسام الصفحة الرئيسية.
 *
 * حبّة واحدة (pill) بنفس هوية الزر المنقسم تماماً:
 *   - إطار متدرج (أحمر ← عنبري ← أزرق) + توهج خلفي عند الـhover
 *   - سهمان ملتحمان داخل كبسولة زجاجية داكنة + لمعة ضوئية تمسح الحبّة
 *   - السهم الأيمن (تقدّم) يتوهّج أحمر والسهم الأيسر (رجوع) يتوهّج أزرق
 *   - يتعطّل تلقائياً عند أطراف الصف (شفاف + بدون تفاعل)
 * العجلة واللمس لا يتأثران إطلاقاً — التأثير فقط عبر أزرار التنقل.
 */
export function SectionNavArrows({
  scrollRef,
}: {
  scrollRef: React.RefObject<HTMLDivElement | null>
}) {
  const [canLeft, setCanLeft] = useState(false)
  const [canRight, setCanRight] = useState(false)

  const update = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    // RTL: قد يكون scrollLeft بالسالب — نستخدم القيمة المطلقة للمقارنة
    const pos = Math.abs(el.scrollLeft)
    const max = el.scrollWidth - el.clientWidth
    setCanLeft(pos > 4)
    setCanRight(pos < max - 4)
  }, [scrollRef])

  /* انتظر ظهور عنصر الصف (يُرندر بعد هذا المكوّن في الشجرة) ثم اربط مستمع السكرول */
  useEffect(() => {
    let raf = 0
    let el: HTMLDivElement | null = null
    const tryAttach = () => {
      el = scrollRef.current
      if (el) {
        update()
        el.addEventListener('scroll', update, { passive: true })
        window.addEventListener('resize', update)
        return
      }
      raf = requestAnimationFrame(tryAttach)
    }
    raf = requestAnimationFrame(tryAttach)
    return () => {
      cancelAnimationFrame(raf)
      if (el) el.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [scrollRef, update])

  const scroll = useCallback(
    (direction: 'left' | 'right') => {
      const el = scrollRef.current
      if (!el) return
      el.scrollBy({ left: direction === 'right' ? 800 : -800, behavior: 'smooth' })
    },
    [scrollRef]
  )

  const arrowBase =
    'flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-paper transition-colors duration-150 hover:border-line-strong hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-surface'

  return (
    <div className="hidden items-center gap-2 sm:flex">
      <button
        type="button"
        onClick={() => scroll('right')}
        disabled={!canRight}
        aria-label="تمرير للأمام"
        className={arrowBase}
      >
        <ChevronRight className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={() => scroll('left')}
        disabled={!canLeft}
        aria-label="تمرير للخلف"
        className={arrowBase}
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
    </div>
  )
}
