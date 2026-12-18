'use client'

/**
 * التطبيقات — تحكم كامل في تطبيق أندرويد وبرنامج ويندوز:
 * إيقاف فوري وتحديث إجباري (أقل إصدار مسموح).
 * التطبيقات بتقرا الإعدادات دي كل ما تتفتح (خلال دقيقة تقريبًا من الحفظ).
 */
import { useEffect, useState } from 'react'
import { Save, Loader, Smartphone, Monitor, ShieldAlert } from 'lucide-react'

type Platform = { disabled: boolean; message: string; minVersion: string }
type Control = {
  android: Platform
  windows: Platform
  updatedAt: string
}
type Latest = { android?: { versionCode: number; versionName: string }; windows?: { version: string } }

const inputCls = 'w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-cyan-500'

function Toggle({ checked, onChange, danger }: { checked: boolean; onChange: (v: boolean) => void; danger?: boolean }) {
  return (
    <label className="relative inline-flex shrink-0 cursor-pointer items-center">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <div className={`peer h-6 w-11 rounded-full bg-zinc-700 after:absolute after:top-0.5 after:right-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:-translate-x-5 ${danger ? 'peer-checked:bg-red-600' : 'peer-checked:bg-cyan-500'}`} />
    </label>
  )
}

export default function AppsAdminPage() {
  const [c, setC] = useState<Control | null>(null)
  const [latest, setLatest] = useState<Latest>({})
  const [saving, setSaving] = useState(false)
  const [flash, setFlash] = useState<{ ok: boolean; msg: string } | null>(null)

  useEffect(() => {
    fetch('/api/admin/app-control', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => (d.ok ? setC(d.control) : setFlash({ ok: false, msg: d.error || 'فشل التحميل' })))
      .catch(() => setFlash({ ok: false, msg: 'فشل التحميل' }))
    fetch('/app/version.json', { cache: 'no-store' }).then((r) => r.json()).then(setLatest).catch(() => {})
  }, [])

  const save = async (next: Control) => {
    setSaving(true)
    try {
      const r = await fetch('/api/admin/app-control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      })
      const d = await r.json()
      if (!d.ok) throw new Error(d.error || 'فشل الحفظ')
      setC(d.control)
      setFlash({ ok: true, msg: 'اتحفظ — التطبيقات هتلتزم بيه أول ما تتفتح (خلال دقيقة تقريبًا).' })
    } catch (e) {
      setFlash({ ok: false, msg: (e as Error).message })
    } finally {
      setSaving(false)
      setTimeout(() => setFlash(null), 6000)
    }
  }

  if (!c) {
    return (
      <div className="flex items-center gap-2 p-6 text-zinc-400">
        <Loader className="h-4 w-4 animate-spin" /> جاري التحميل…
      </div>
    )
  }

  const set = (k: 'android' | 'windows', patch: Partial<Platform>) => setC({ ...c, [k]: { ...c[k], ...patch } })

  const platform = (k: 'android' | 'windows') => {
    const p = c[k]
    const isAndroid = k === 'android'
    const latestLabel = isAndroid
      ? latest.android ? `${latest.android.versionName} (رقم ${latest.android.versionCode})` : '—'
      : latest.windows?.version ?? '—'
    return (
      <div className={`rounded-xl border p-5 ${p.disabled ? 'border-red-500/50 bg-red-950/20' : 'border-zinc-800 bg-zinc-900'}`}>
        <h3 className="mb-1 flex items-center gap-2 font-bold text-zinc-100">
          {isAndroid ? <Smartphone className="h-5 w-5 text-emerald-400" /> : <Monitor className="h-5 w-5 text-sky-400" />}
          {isAndroid ? 'تطبيق أندرويد' : 'برنامج ويندوز'}
        </h3>
        <p className="mb-4 text-xs text-zinc-500">آخر إصدار منشور على الموقع: <b className="text-zinc-300">{latestLabel}</b></p>

        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="font-bold text-zinc-200">إيقاف التطبيق</p>
            <p className="mt-0.5 text-xs text-zinc-500">كل النسخ هتقفل وتعرض رسالتك بدل الموقع — لحد ما تشغّله تاني.</p>
          </div>
          <Toggle checked={p.disabled} onChange={(v) => set(k, { disabled: v })} danger />
        </div>
        <label className="mb-1 block text-xs font-bold text-zinc-400">رسالة الإيقاف (اختياري)</label>
        <textarea
          rows={2}
          value={p.message}
          onChange={(e) => set(k, { message: e.target.value })}
          placeholder="التطبيق متوقف مؤقتًا للصيانة — تابعنا على 4cima.com"
          className={`mb-4 ${inputCls}`}
        />

        <label className="mb-1 block text-xs font-bold text-zinc-400">
          تحديث إجباري — أقل إصدار مسموح {isAndroid ? '(رقم الإصدار versionCode، مثلًا 11)' : '(مثلًا 1.2.0)'}
        </label>
        <div className="flex gap-2">
          <input
            dir="ltr"
            value={p.minVersion}
            onChange={(e) => set(k, { minVersion: e.target.value.trim() })}
            className={inputCls}
          />
          <button
            type="button"
            onClick={() =>
              set(k, {
                minVersion: isAndroid ? String(latest.android?.versionCode ?? p.minVersion) : latest.windows?.version ?? p.minVersion,
              })
            }
            className="shrink-0 rounded-lg bg-zinc-800 px-3 py-2 text-xs font-bold text-cyan-400 hover:bg-zinc-700"
          >
            إجباري لآخر إصدار
          </button>
        </div>
        <p className="mt-1 text-xs text-zinc-600">
          أي نسخة أقدم من الرقم ده مش هتشتغل غير لما تتحدّث. {isAndroid ? '0' : '0.0.0'} = مفيش تحديث إجباري.
        </p>
      </div>
    )
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white">التطبيقات</h1>
        <p className="mt-1 text-sm text-zinc-500">
          تحكم في تطبيق أندرويد وبرنامج ويندوز من هنا. النسخ المعدّلة أو المسروقة بتقف لوحدها (أندرويد بيتأكد من بصمته، وويندوز من ملفه).
        </p>
      </div>

      {flash && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${flash.ok ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300' : 'border-red-500/40 bg-red-950/30 text-red-300'}`}>
          {flash.msg}
        </div>
      )}

      {(c.android.disabled || c.windows.disabled) && (
        <div className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-3 text-sm text-red-300">
          <ShieldAlert className="h-4 w-4 shrink-0" /> فيه تطبيق متوقف دلوقتي — المستخدمين شايفين رسالة الإيقاف.
        </div>
      )}

      {platform('android')}
      {platform('windows')}

      <button
        onClick={() => void save(c)}
        disabled={saving}
        className="flex items-center gap-2 rounded-lg bg-cyan-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-cyan-500 disabled:opacity-50"
      >
        {saving ? <Loader className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} حفظ
      </button>
      {c.updatedAt && <p className="text-xs text-zinc-600">آخر حفظ: {new Date(c.updatedAt).toLocaleString('ar-EG')}</p>}
    </div>
  )
}
