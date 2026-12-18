'use client'

import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { useState, useMemo, memo, useEffect } from 'react'
import { Home, Film, Tv, Menu, X, LogIn, User, LogOut, ChevronDown, Settings, Info, LayoutGrid } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { SearchBox } from './SearchBox'
import { getAvatarUrl } from '@/utils/avatarUtils'
import { NAVBAR_LANGUAGES } from '@/lib/language-nav'
import { SiteLogo } from './SiteLogo'

export const QuantumNavbar = memo(() => {
  const router = useRouter()
  const pathname = usePathname()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const { user, profile, signOut } = useAuth()
  // داخل تطبيق فور سيما فقط (الـUA فيه بصمة FourCimaApp) — لعنصر إعدادات التطبيق
  const [isApp, setIsApp] = useState(false)
  useEffect(() => {
    setIsApp(/FourCimaApp/.test(navigator.userAgent))
  }, [])
  // رابط الدخول ثابت (/login) — مسار الرجوع بيتحفظ وقت الضغط فقط
  // (بدل رابط مختلف لكل صفحة بيظهر للزواحف).
  const rememberLoginReturn = () => {
    try {
      sessionStorage.setItem('login_next', (window.location.pathname + window.location.search) || '/')
    } catch { /* storage blocked */ }
  }

  // الشريط: شفاف فوق الهيرو، ومصمت بخلفية داكنة أول ما الصفحة تتحرك
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // اقفل القائمة الجانبية بزرار Escape
  useEffect(() => {
    if (!sidebarOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false)
        setUserMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sidebarOpen])

  const primaryLinks = useMemo(() => [
    { to: '/', label: 'الرئيسية', icon: Home, exact: true },
    { to: '/movies', label: 'أفلام', icon: Film, exact: false },
    { to: '/series', label: 'مسلسلات', icon: Tv, exact: false },
    { to: '/genres', label: 'التصنيفات', icon: LayoutGrid, exact: false },
  ], [])

  const isActive = (to: string, exact: boolean) =>
    exact ? pathname === to : pathname === to || !!pathname?.startsWith(`${to}/`)

  // لغات الأقسام — مصدر موحّد يشاركه Navbar وصفحات /movies/lang/[code] و /series/lang/[code]
  const countryLinks = NAVBAR_LANGUAGES

  const genreLinks = useMemo(() => [
    { slug: 'action', label: 'أكشن' },
    { slug: 'comedy', label: 'كوميديا' },
    { slug: 'drama', label: 'دراما' },
    { slug: 'romance', label: 'رومانسي' },
    { slug: 'thriller', label: 'إثارة' },
    { slug: 'horror', label: 'رعب' },
    { slug: 'crime', label: 'جريمة' },
    { slug: 'adventure', label: 'مغامرات' },
    { slug: 'fantasy', label: 'فانتازيا' },
    { slug: 'animation', label: 'أنمي' }
  ], [])

  const closeAll = () => {
    setUserMenuOpen(false)
    setSidebarOpen(false)
  }

  const displayName = (profile?.username || user?.email?.split('@')[0] || 'User').split(' ')[0]
  const isStaff = profile?.role === 'admin' || profile?.role === 'supervisor'

  const iconBtn =
    'flex h-10 w-10 items-center justify-center rounded-full text-paper transition-colors duration-150 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
  const menuItem =
    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14px] font-semibold text-paper transition-colors duration-150 hover:bg-white/[0.06]'
  const sectionTitle = 'px-3 pb-2 text-[12px] font-bold text-subtle'

  return (
    <>
      <nav
        className={`fixed left-0 right-0 top-0 z-[9999] border-b transition-[background-color,border-color] duration-200 ${
          scrolled || sidebarOpen
            ? 'border-line bg-ink/90 backdrop-blur-md'
            : 'border-transparent bg-gradient-to-b from-ink/80 to-transparent'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1920px] items-center justify-between gap-3 px-3 sm:px-6 md:px-8 lg:px-12">
          {/* اليمين: القائمة + اللوجو + روابط الديسكتوب */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className={iconBtn}
              aria-label="القائمة"
              aria-expanded={sidebarOpen}
            >
              <Menu size={22} />
            </button>

            <SiteLogo />

            <ul className="mr-4 hidden items-center gap-1 lg:flex">
              {primaryLinks.map((l) => {
                const active = isActive(l.to, l.exact)
                return (
                  <li key={l.to}>
                    <Link
                      href={l.to}
                      aria-current={active ? 'page' : undefined}
                      className={`relative rounded-lg px-3 py-2 text-[14px] font-bold transition-colors duration-150 ${
                        active ? 'text-paper' : 'text-muted hover:text-paper'
                      }`}
                    >
                      {l.label}
                      {active && <span aria-hidden className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-accent" />}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>

          {/* اليسار: البحث */}
          <div className="flex min-w-0 items-center justify-end gap-2 sm:gap-3">
            <SearchBox />
          </div>
        </div>
      </nav>

      {/* خلفية القائمة الجانبية */}
      <div
        onClick={closeAll}
        aria-hidden={!sidebarOpen}
        className={`nav-sidebar-backdrop fixed inset-0 z-[1100] bg-black/60 ${sidebarOpen ? 'nav-sidebar-backdrop-open' : ''}`}
      />

      {/* القائمة الجانبية */}
      <aside
        aria-label="القائمة الرئيسية"
        aria-hidden={!sidebarOpen}
        className={`nav-sidebar-panel ${sidebarOpen ? 'nav-sidebar-panel-open' : ''} fixed right-0 top-16 z-[1200] flex max-h-[calc(100%-4rem)] w-80 max-w-[92vw] flex-col overflow-hidden rounded-bl-2xl border-b border-l border-line bg-surface shadow-[-24px_0_60px_-20px_rgba(0,0,0,0.9)]`}
      >
        {/* الرأس: المستخدم أو الدخول + الإغلاق */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 py-3">
          {user ? (
            <div className="relative min-w-0">
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                aria-expanded={userMenuOpen}
                className="flex min-w-0 items-center gap-2 rounded-full border border-line py-1 pl-2 pr-1 transition-colors duration-150 hover:bg-white/[0.06]"
              >
                <img
                  src={getAvatarUrl(profile?.avatar_url, user.id, user.email)}
                  alt={displayName}
                  width={28}
                  height={28}
                  className="h-7 w-7 rounded-full object-cover"
                />
                <span className="max-w-[110px] truncate text-[13px] font-bold text-paper">{displayName}</span>
                <ChevronDown size={14} className={`text-muted transition-transform duration-200 ${userMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              <div
                aria-hidden={!userMenuOpen}
                className={`nav-dropdown ${userMenuOpen ? 'nav-dropdown-open' : ''} absolute right-0 top-full z-[1300] mt-2 w-60 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-line bg-raised shadow-[0_20px_45px_-12px_rgba(0,0,0,0.95)]`}
              >
                <div className="flex items-center gap-2.5 border-b border-line px-3 py-3">
                  <img
                    src={getAvatarUrl(profile?.avatar_url, user.id, user.email)}
                    alt={displayName}
                    width={36}
                    height={36}
                    className="h-9 w-9 shrink-0 rounded-full object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-paper">{profile?.username || user.email?.split('@')[0]}</p>
                    <p className="truncate text-[11px] text-muted">{user.email}</p>
                    {isStaff && (
                      <span className="mt-1 inline-block rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-accent">مشرف</span>
                    )}
                  </div>
                </div>
                <div className="flex flex-col p-1.5">
                  <Link href="/profile" onClick={closeAll} className={menuItem}>
                    <User size={16} className="text-muted" />
                    الملف الشخصي
                  </Link>
                  {isStaff && (
                    <Link href="/admin" onClick={closeAll} className={menuItem}>
                      <Settings size={16} className="text-muted" />
                      لوحة التحكم
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await signOut()
                        closeAll()
                        router.push('/')
                        router.refresh()
                      } catch (error) {
                        console.error('Sign out error:', error)
                      }
                    }}
                    className={`${menuItem} w-full text-right text-danger hover:bg-danger/10`}
                  >
                    <LogOut size={16} />
                    تسجيل الخروج
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <Link
              href="/login"
              onClick={() => { rememberLoginReturn(); setSidebarOpen(false) }}
              className="btn-primary h-9 px-4 py-0 text-[13px]"
            >
              <LogIn size={15} />
              تسجيل الدخول
            </Link>
          )}
          <button type="button" onClick={closeAll} aria-label="إغلاق" className={iconBtn}>
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto pb-4">
          {/* الروابط الأساسية */}
          <nav aria-label="الأقسام" className="flex flex-col gap-0.5 p-2">
            {primaryLinks.map((l) => {
              const active = isActive(l.to, l.exact)
              return (
                <Link
                  key={l.to}
                  href={l.to}
                  onClick={closeAll}
                  aria-current={active ? 'page' : undefined}
                  className={`${menuItem} ${active ? 'bg-accent-soft text-accent hover:bg-accent-soft' : ''}`}
                >
                  <l.icon size={18} className={active ? 'text-accent' : 'text-muted'} />
                  {l.label}
                </Link>
              )
            })}
          </nav>

          {/* التصنيفات: أفلام | مسلسلات */}
          <div className="mx-2 mt-2 border-t border-line pt-4">
            <div className="grid grid-cols-2 gap-x-1">
              {([
                { base: '/movies/genres/', title: 'تصنيفات الأفلام' },
                { base: '/series/genres/', title: 'تصنيفات المسلسلات' },
              ] as const).map((col) => (
                <div key={col.base}>
                  <p className={sectionTitle}>{col.title}</p>
                  <ul className="flex flex-col">
                    {genreLinks.map((genre) => {
                      const href = `${col.base}${genre.slug}`
                      const active = !!pathname?.startsWith(href)
                      return (
                        <li key={genre.slug}>
                          <Link
                            href={href}
                            onClick={closeAll}
                            aria-current={active ? 'page' : undefined}
                            className={`block truncate rounded-md px-3 py-1.5 text-[13px] font-semibold transition-colors duration-150 ${
                              active ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-white/[0.05] hover:text-paper'
                            }`}
                          >
                            {genre.label}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* اللغات: كل لغة ليها رابطين واضحين */}
          <div className="mx-2 mt-4 border-t border-line pt-4">
            <p className={sectionTitle}>حسب اللغة</p>
            <ul className="flex flex-col">
              {countryLinks.map((country) => (
                <li key={country.code} className="flex items-center justify-between gap-2 rounded-md px-3 py-1.5 hover:bg-white/[0.03]">
                  <span className="truncate text-[13px] font-semibold text-paper">{country.label}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Link
                      href={`/movies/lang/${country.code}`}
                      onClick={closeAll}
                      aria-label={`أفلام ${country.label}`}
                      className="rounded-full border border-line px-2.5 py-0.5 text-[12px] font-semibold text-muted transition-colors duration-150 hover:border-line-strong hover:text-paper"
                    >
                      أفلام
                    </Link>
                    <Link
                      href={`/series/lang/${country.code}`}
                      onClick={closeAll}
                      aria-label={`مسلسلات ${country.label}`}
                      className="rounded-full border border-line px-2.5 py-0.5 text-[12px] font-semibold text-muted transition-colors duration-150 hover:border-line-strong hover:text-paper"
                    >
                      مسلسلات
                    </Link>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* تطبيقات فور سيما — للزوار من المتصفح */}
          {!isApp && (
            <div className="mx-2 mt-4 border-t border-line pt-3">
              <p className={sectionTitle}>حمّل فور سيما</p>
              <a href="/app/4cima-app.apk" download onClick={closeAll} className={`${menuItem} w-full`}>
                <svg className="h-4 w-4 shrink-0 text-ok" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85a.637.637 0 0 0-.83.22l-1.88 3.24a11.43 11.43 0 0 0-8.94 0L5.65 5.67a.643.643 0 0 0-.87-.2c-.28.18-.37.54-.22.83L6.4 9.48A10.81 10.81 0 0 0 1 18h22a10.81 10.81 0 0 0-5.4-8.52M7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5m10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5"/>
                </svg>
                تطبيق أندرويد
              </a>
              <a href="/app/4cima-desktop.exe" download onClick={closeAll} className={`${menuItem} w-full`}>
                <svg className="h-4 w-4 shrink-0 text-[#4cc2ff]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M3 5.1l7.4-1v7.3H3zm8.4-1.15L21 2.6v8.8h-9.6zM3 12.6h7.4v7.3L3 18.9zm8.4 0H21v8.8l-9.6-1.35z"/>
                </svg>
                برنامج ويندوز
              </a>
            </div>
          )}

          {/* إعدادات التطبيق — يظهر داخل تطبيق فور سيما فقط */}
          {isApp && (
            <div className="mx-2 mt-4 border-t border-line pt-3">
              {(
                [
                  ['settings', 'إعدادات التطبيق', Settings],
                  ['about', 'حول التطبيق', Info],
                ] as const
              ).map(([target, label, Icon]) => (
                <button
                  key={target}
                  type="button"
                  onClick={() => {
                    setSidebarOpen(false)
                    // برنامج الكمبيوتر بيستقبل رسالة مباشرة، وتطبيق أندرويد بيلتقط الرابط
                    const bridge = (window as unknown as { chrome?: { webview?: { postMessage: (m: string) => void } } }).chrome?.webview
                    if (bridge) bridge.postMessage(target)
                    else window.location.href = `fourcima://${target}`
                  }}
                  className={`${menuItem} w-full`}
                >
                  <Icon size={16} className="text-muted" />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
    </>
  )
})

QuantumNavbar.displayName = 'QuantumNavbar'


