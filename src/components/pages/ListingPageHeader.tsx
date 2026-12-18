'use client'

import { Fragment } from 'react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import {
  LISTING_TITLE_3D,
  LISTING_TITLE_TYPE,
  type ListingAccent,
} from './listingTheme'

/* ============================================================
   ListingPageHeader — الهيدر الموحّد لكل صفحات القوائم
   (Breadcrumb مرئي + H1 كبير + وصف + أزرار تنقّل اختيارية)
   يوضع داخل عمود المحتوى الرئيسي (يمين الصفحة في RTL) — نفس موضع هيدر صفحات التصنيفات بالظبط،
   والإعلان الجانبي 300×250 يجاوره في نفس الـgrid.
   ============================================================ */

export interface ListingBreadcrumbSegment {
  label: string
  href?: string
}

interface ListingPageHeaderProps {
  /** movie = أفلام (نقطة/لمسات حمراء داكنة) | series = مسلسلات (ذهبي داكن) */
  variant: ListingAccent
  title: string
  description: string
  breadcrumb: ListingBreadcrumbSegment[]
  /** أزرار تنقّل سريع (اختيارية) */
  actions?: ReactNode
}

export function ListingPageHeader({ variant, title, description, breadcrumb, actions }: ListingPageHeaderProps) {
  const title3d = LISTING_TITLE_3D[variant]
  const last = breadcrumb.length - 1

  return (
    <div>
      {/* مسار التنقل */}
      <nav aria-label="مسار التنقل" className="mb-3 flex flex-wrap items-center gap-2 text-sm text-subtle">
        {breadcrumb.map((seg, i) => (
          <Fragment key={`${seg.label}-${i}`}>
            {i > 0 && <span aria-hidden="true">/</span>}
            {seg.href && i !== last ? (
              <Link href={seg.href} className="transition-colors hover:text-muted">{seg.label}</Link>
            ) : (
              <span aria-current={i === last ? 'page' : undefined} className={`font-semibold ${i === last ? 'text-paper' : 'text-muted'}`}>{seg.label}</span>
            )}
          </Fragment>
        ))}
      </nav>

      <h1 className={`listing-title-in ${LISTING_TITLE_TYPE} ${title3d.title} [text-wrap:balance]`}>
        {title}
      </h1>

      {/* الوصف */}
      <p className="mb-4 mt-3 max-w-2xl text-base leading-7 text-muted md:text-lg">{description}</p>

      {/* أزرار التنقّل السريع */}
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  )
}

/* ---------- زر تنقّل سريع داخل الهيدر (نفس نمط صفحات التصنيفات) ---------- */

interface HeaderLinkButtonProps {
  href: string
  children: ReactNode
  /** neutral = زجاجي محايد | movie = أحمر داكن | series = ذهبي داكن */
  accent?: ListingAccent | 'neutral'
  chevron?: boolean
}

export function HeaderLinkButton({ href, children, accent = 'neutral', chevron }: HeaderLinkButtonProps) {
  const cls =
    accent === 'neutral'
      ? 'border-line bg-surface text-muted hover:border-line-strong hover:bg-raised hover:text-paper'
      : 'border-accent/30 bg-accent-soft text-accent hover:border-accent/60'
  return (
    <Link
      href={href}
      className={`group flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${cls}`}
    >
      <span>{children}</span>
      {chevron && <ChevronLeft className="h-4 w-4 transition-transform duration-300 group-hover:-translate-x-1" />}
    </Link>
  )
}
