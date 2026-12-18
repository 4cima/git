/**
 * التحكم في تطبيقات فور سيما (أندرويد + ويندوز) من لوحة الأدمن: إيقاف فوري وتحديث إجباري.
 * مخزّن في site_config.app_control (JSON) — التطبيقات بتقراه من /api/app-control
 * كل ما تتفتح، وبتحفظ آخر نسخة عندها (فالإيقاف بيفضل شغال حتى من غير نت).
 */
import { executeFirst, executeAll } from '@/lib/db'

export type PlatformControl = {
  /** إيقاف التطبيق بالكامل — بيظهر للمستخدم «message» بدل الموقع */
  disabled: boolean
  /** رسالة الإيقاف (أو رسالة افتراضية) */
  message: string
  /** تحديث إجباري: أقل إصدار مسموح يشتغل (أندرويد: رقم versionCode، ويندوز: "1.2.0") */
  minVersion: string
}

export type AppControl = {
  android: PlatformControl
  windows: PlatformControl
  updatedAt: string
}

export const DEFAULT_CONTROL: AppControl = {
  android: { disabled: false, message: '', minVersion: '0' },
  windows: { disabled: false, message: '', minVersion: '0.0.0' },
  updatedAt: '',
}

const KEY = 'app_control'
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

function cleanPlatform(v: unknown, fallback: PlatformControl, versionRe: RegExp): PlatformControl {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const min = str(o.minVersion, 20)
  return {
    disabled: o.disabled === true,
    message: str(o.message, 400),
    minVersion: versionRe.test(min) ? min : fallback.minVersion,
  }
}

export function sanitizeControl(v: unknown): AppControl {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return {
    android: cleanPlatform(o.android, DEFAULT_CONTROL.android, /^\d{1,6}$/),
    windows: cleanPlatform(o.windows, DEFAULT_CONTROL.windows, /^\d{1,3}(\.\d{1,3}){0,3}$/),
    updatedAt: str(o.updatedAt, 40),
  }
}

export async function readControl(): Promise<AppControl> {
  try {
    const row = await executeFirst<{ value: string }>('SELECT value FROM site_config WHERE key = ?', [KEY])
    if (row?.value) return sanitizeControl(JSON.parse(row.value))
  } catch {
    // جدول/قيمة مش موجودة ⇒ الافتراضي (كل حاجة شغالة)
  }
  return DEFAULT_CONTROL
}

export async function writeControl(c: AppControl): Promise<void> {
  await executeAll(
    `INSERT OR REPLACE INTO site_config (key, value, updated_at) VALUES (?, ?, datetime('now'))`,
    [KEY, JSON.stringify({ ...c, updatedAt: new Date().toISOString() })],
  )
}
