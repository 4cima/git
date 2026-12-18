'use client'

import Link from 'next/link'
import { Film, Play, Star } from 'lucide-react'

/**
 * كارت بوستر صفوف الرئيسية — نفس شكل MovieCard في باقي الموقع:
 * البوستر نظيف (تقييم في ركن واحد)، والعنوان وسطر معلومات تحت.
 * الصور: w92 افتراضي + srcset w92/w154 (ممنوع أكبر على كروت الرئيسية).
 */
export function HomePosterCard({
  href,
  onClick,
  title,
  titleEn,
  posterPath,
  year,
  rating,
  genre,
  isSeries,
  heart,
}: {
  href: string
  onClick?: (e: React.MouseEvent) => void
  title: string
  titleEn?: string | null
  posterPath?: string | null
  year?: number | string | null
  rating?: number | null
  genre?: string | null
  isSeries?: boolean
  heart?: React.ReactNode
}) {
  const showRating = typeof rating === 'number' && rating > 0
  return (
    <Link
      href={href}
      onClick={onClick}
      className="group flex w-40 flex-shrink-0 flex-col rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent sm:w-48"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-raised ring-1 ring-line transition-[box-shadow] duration-200 group-hover:ring-accent/60">
        {posterPath ? (
          <img
            draggable={false}
            src={`/img/w92${posterPath}`}
            srcSet={`/img/w92${posterPath} 92w, /img/w154${posterPath} 154w`}
            sizes="(max-width: 640px) 160px, 192px"
            alt={title}
            width={92}
            height={138}
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
            fetchPriority="low"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-subtle">
            <Film className="mb-2 h-7 w-7" />
            <span className="text-[11px]">{title}</span>
          </div>
        )}

        {showRating && (
          <span className="absolute right-2 top-2 z-20 inline-flex items-center gap-1 rounded-md bg-ink/75 px-1.5 py-0.5 text-[12px] font-bold tabular-nums text-paper backdrop-blur-sm">
            <Star className="h-[11px] w-[11px] shrink-0 fill-accent text-accent" />
            {rating!.toFixed(1)}
          </span>
        )}

        {heart ? <div className="absolute left-2 top-2 z-40">{heart}</div> : null}

        {/* hover (ديسكتوب): زر تشغيل + التصنيف */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex items-end justify-between gap-2 bg-gradient-to-t from-ink via-ink/70 to-transparent p-3 pt-14 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          {genre ? <span className="text-[12px] font-bold text-accent">{genre}</span> : <span />}
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accent-ink">
            <Play className="h-4 w-4 translate-x-px fill-current" />
          </span>
        </div>
      </div>

      <div className="px-0.5 pt-2.5">
        <h3 className="line-clamp-1 text-[14px] font-bold leading-snug text-paper transition-colors duration-200 group-hover:text-accent">
          {title}
        </h3>
        <div className="mt-1 flex min-w-0 items-center gap-2 text-[12px] leading-tight text-muted">
          {isSeries && <span className="shrink-0 font-semibold text-paper/80">مسلسل</span>}
          {isSeries && year ? <span aria-hidden className="h-3 w-px shrink-0 bg-line-strong" /> : null}
          {year ? <span className="shrink-0 tabular-nums">{year}</span> : null}
          {titleEn && year ? <span aria-hidden className="h-3 w-px shrink-0 bg-line-strong" /> : null}
          {titleEn ? (
            <span dir="ltr" className="min-w-0 truncate font-english text-subtle">
              {titleEn}
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  )
}
