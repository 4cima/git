'use client'

/**
 * شريط «تحديث جديد للتطبيق» — يظهر جوه تطبيق أندرويد القديم بس (1.7 / 2.0 اللي من غير
 * تحديث تلقائي قوي، أو أي نسخة أقدم من الحد الأدنى في version.json). الموقع بيوصل لكل
 * الأجهزة فورًا، فده الضمان إن النسخ القديمة تعرف إن فيه تحديث. الضغط بيحمّل الـ APK
 * عن طريق مدير التنزيلات بتاع التطبيق نفسه.
 */

import { useEffect, useState } from 'react'

const STRONG_UPDATER = '2.1' // من النسخة دي التطبيق بيحدّث نفسه بنفسه
const DISMISS_KEY = 'fc_app_update_dismissed'

function cmp(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d
  }
  return 0
}

type AndroidRelease = { versionCode: number; versionName: string; url: string; minVersionName?: string }

export function AppUpdateBanner() {
  const [latest, setLatest] = useState<AndroidRelease | null>(null)

  useEffect(() => {
    const ua = navigator.userAgent
    const m = ua.match(/FourCimaApp\/([\d.]+)/)
    if (!m || /\(Desktop\)/.test(ua)) return
    const current = m[1]
    let cancelled = false
    fetch('/app/version.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((v: { android?: AndroidRelease } | null) => {
        const a = v?.android
        if (cancelled || !a?.versionName) return
        if (cmp(current, a.versionName) >= 0) return
        const belowMin = !!a.minVersionName && cmp(current, a.minVersionName) < 0
        if (cmp(current, STRONG_UPDATER) >= 0 && !belowMin) return
        try {
          if (!belowMin && sessionStorage.getItem(DISMISS_KEY) === a.versionName) return
        } catch {}
        setLatest(a)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  if (!latest) return null

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, latest.versionName)
    } catch {}
    setLatest(null)
  }

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-3 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line-strong bg-raised/95 p-3 shadow-2xl backdrop-blur"
    >
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold text-paper">تحديث جديد لتطبيق فور سيما</p>
        <p className="mt-0.5 text-[12.5px] leading-5 text-muted">
          الإصدار {latest.versionName}: إعدادات كاملة، نافذة عائمة، وترجمة عربي تلقائي.
        </p>
      </div>
      <a href="/app/4cima-app.apk" download className="btn-primary shrink-0 px-4 py-2 text-[13px]">
        تحديث
      </a>
      <button
        type="button"
        onClick={dismiss}
        aria-label="إغلاق"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-subtle hover:bg-white/10 hover:text-paper"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  )
}
