'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react'
import {
  activeBtnClasses,
  LISTING_ACCENT,
  LISTING_BTN_INACTIVE,
  type ListingAccent,
} from './listingTheme'

/* ============================================================
   CinematicFilterBar — بار الفلاتر الموحّد لصفحات القوائم.
   الموبايل: البحث ظاهر، والفلاتر ورا زر «فلترة» عشان الأعمال تبان من أول الشاشة.
   الكمبيوتر: البحث في صف، والفلاتر والترتيب في الصف اللي تحته.
   ============================================================ */

interface CinematicFilterBarProps {
  search: ReactNode
  /** عدد الفلاتر الشغالة (من غير البحث) — بيظهر على زر «فلترة» */
  activeCount: number
  children: ReactNode
}

export function CinematicFilterBar({ search, activeCount, children }: CinematicFilterBarProps) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  return (
    <div className="relative z-30 my-6 rounded-2xl border border-line bg-surface p-3 md:p-4">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">{search}</div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={panelId}
          className={`flex h-11 shrink-0 items-center gap-2 rounded-lg border px-3.5 text-sm font-bold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:hidden ${
            open || activeCount > 0 ? 'border-accent/60 text-accent' : 'border-line text-paper'
          } bg-ink`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          فلترة
          {activeCount > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs tabular-nums text-accent-ink">
              {activeCount}
            </span>
          )}
        </button>
      </div>
      <div
        id={panelId}
        className={`${open ? 'flex' : 'hidden'} mt-3 flex-col gap-3 md:flex md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-x-4`}
      >
        {children}
      </div>
    </div>
  )
}

/* ---------- قائمة منسدلة — حالة الفتح جواها: فتحها مابيعيدش رسم شبكة الأعمال ---------- */

export interface CinematicOption {
  value: string
  label: string
}

interface CinematicDropdownProps {
  currentLabel: string
  ariaLabel: string
  accent: ListingAccent
  options: CinematicOption[]
  isSelected: (value: string) => boolean
  onSelect: (value: string) => void
  minWidth?: string
}

export function CinematicDropdown({
  currentLabel,
  ariaLabel,
  accent,
  options,
  isSelected,
  onSelect,
  minWidth = 'min-w-[120px]',
}: CinematicDropdownProps) {
  const a = LISTING_ACCENT[accent]
  const [open, setOpen] = useState(false)

  /* Escape يغلق القائمة — يُسجَّل فقط وهي مفتوحة */
  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:h-10 md:w-auto ${minWidth} ${
          open ? 'border-accent/60 bg-raised text-paper' : 'border-line bg-ink text-paper hover:border-line-strong hover:bg-raised'
        }`}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span className="truncate">{currentLabel}</span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <>
          {/* حاجب شفاف بملء الشاشة تحت اللوحة مباشرة: أي نقرة في أي مكان خارج اللوحة
              (خارج البار، على الكروت، على الإعلانات...) تُغلق القائمة فوراً وبموثوقية —
              بلا سباق مع أي مستمع mousedown على document، لأن اللوحة نفسها z-50 فوقه z-40 */}
          <div aria-hidden="true" className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            className="custom-scrollbar absolute left-0 top-full z-50 mt-2 max-h-[255px] min-w-full overflow-x-hidden overflow-y-scroll overscroll-contain rounded-xl border border-line bg-raised p-1 shadow-[0_20px_45px_-12px_rgba(0,0,0,0.95)]"
            role="listbox"
          >
            {options.map(o => (
              <button
                type="button"
                key={o.value}
                onClick={() => { setOpen(false); onSelect(o.value) }}
                className={`w-full whitespace-nowrap rounded-md px-3 py-2 text-right text-sm transition-colors ${
                  isSelected(o.value) ? `${a.softBg} ${a.softText} font-bold` : 'text-paper hover:bg-white/[0.06]'
                }`}
                role="option"
                aria-selected={isSelected(o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/* ---------- مجموعة الترتيب: أزرار ظاهرة مباشرة (مش dropdown) ---------- */

export interface CinematicSortOption {
  value: string
  order: string
  label: string
  icon: string
}

interface CinematicSortGroupProps {
  accent: ListingAccent
  options: CinematicSortOption[]
  value: string
  order: string
  onChange: (value: string, order: string) => void
  className?: string
}

export function CinematicSortGroup({ accent, options, value, order, onChange, className = '' }: CinematicSortGroupProps) {
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {options.map((o, idx) => {
        const active = o.value === value && o.order === order
        return (
          <button
            key={`${o.value}-${o.order}-${idx}`}
            onClick={() => onChange(o.value, o.order)}
            className={`h-9 rounded-full px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              active ? activeBtnClasses(accent) : LISTING_BTN_INACTIVE
            }`}
            aria-label={`ترتيب حسب ${o.label}`}
            aria-pressed={active}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/* ---------- حقل البحث السينمائي ---------- */

interface CinematicSearchProps {
  id: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  ariaLabel: string
  accent: ListingAccent
}

export function CinematicSearch({ id, value, onChange, placeholder, ariaLabel }: CinematicSearchProps) {
  // تخزين داخلي مؤجل: الكتابة تحدّث هذا المكوّن وحده — الصفحة كلها (جريد
  // الكتالوج) ما بتتعادش رسمتها مع كل حرف، وده كان سبب INP بطيء على خانات
  // البحث. الإبلاغ للأب يوصل بعد 250ms سكون بعد آخر حرف، وأي تغيير خارجي
  // (مسح شيبس البحث/تزامن الرابط) يتزامن فورًا مع الإنبوت.
  const [inner, setInner] = useState(value)
  const committedRef = useRef(value)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (value !== committedRef.current) {
      setInner(value)
      committedRef.current = value
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [value])
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current) }, [])
  const handleChange = (v: string) => {
    setInner(v)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      committedRef.current = v
      onChange(v)
    }, 250)
  }
  return (
    <div className="relative">
      <input
        type="text"
        id={id}
        name="search"
        placeholder={placeholder}
        value={inner}
        onChange={e => handleChange(e.target.value)}
        className="h-11 w-full rounded-lg border border-line bg-ink px-4 pr-10 text-sm text-paper placeholder-subtle transition-colors duration-150 hover:border-line-strong focus:border-accent/70 focus:outline-none focus:ring-2 focus:ring-accent/25"
        aria-label={ariaLabel}
      />
      <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
    </div>
  )
}
