import Link from 'next/link'

/**
 * شريط ترقيم قابل للزحف لصفحات القوائم — روابط <a> حقيقية في الـSSR
 * (جوجل لا يرى أي شيء تُولّده JS فقط). يُمرَّر كبيانات ساكنة من الـServer:
 * basePath بلا شرطة مائلة نهائية، والصفحة 1 تُخدم على المسار الأصلي نفسه
 * والصفحات 2..N على `${basePath}/page/${p}` (مسارات ثابتة ISR — لا searchParams).
 */
export interface StaticPagination {
  current: number
  totalPages: number
  basePath: string
}

export function paginationHref(basePath: string, page: number): string {
  return page <= 1 ? basePath : `${basePath}/page/${page}`
}

export function ListingPagination({ current, totalPages, basePath }: StaticPagination) {
  if (totalPages <= 1) return null

  /* نافذة أرقام حول الصفحة الحالية: 1 … (c-1, c, c+1) … N */
  const pages: (number | '…')[] = []
  const push = (p: number | '…') => pages.push(p)
  push(1)
  const start = Math.max(2, current - 1)
  const end = Math.min(totalPages - 1, current + 1)
  if (start > 2) push('…')
  for (let p = start; p <= end; p++) push(p)
  if (end < totalPages - 1) push('…')
  if (totalPages > 1) push(totalPages)

  const linkCls =
    'flex h-10 min-w-10 items-center justify-center rounded-full border border-line bg-surface px-2 text-sm font-bold tabular-nums text-muted transition-colors hover:border-line-strong hover:text-paper'
  const activeCls =
    'flex h-10 min-w-10 items-center justify-center rounded-full bg-accent px-2 text-sm font-extrabold tabular-nums text-accent-ink'
  const labelCls =
    'flex h-10 items-center justify-center rounded-full border border-line bg-surface px-4 text-sm font-bold text-muted transition-colors hover:border-line-strong hover:text-paper'

  return (
    <nav
      aria-label="تصفح الصفحات"
      className="mt-8 flex flex-wrap items-center justify-center gap-2"
      dir="rtl"
    >
      {current > 1 && (
        <Link href={paginationHref(basePath, current - 1)} className={labelCls} rel="prev">
          السابق
        </Link>
      )}
      {pages.map((p, i) =>
        p === '…' ? (
          <span key={`dots-${i}`} className="px-1 text-sm text-subtle">
            …
          </span>
        ) : p === current ? (
          <span key={p} aria-current="page" className={activeCls}>
            {p}
          </span>
        ) : (
          <Link key={p} href={paginationHref(basePath, p)} className={linkCls}>
            {p}
          </Link>
        )
      )}
      {current < totalPages && (
        <Link href={paginationHref(basePath, current + 1)} className={labelCls} rel="next">
          التالي
        </Link>
      )}
    </nav>
  )
}
