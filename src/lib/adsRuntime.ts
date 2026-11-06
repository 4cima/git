/**
 * src/lib/adsRuntime.ts
 *
 * قاطع الإعلانات "وقت التشغيل" (runtime kill switch).
 *
 * المشكلة القديمة: زر "إيقاف الإعلانات" في لوحة التحكم كان بيكتب بس في جداول
 * وساطة قديمة (ad_providers / ads) ما بيقراهاش أي كود في الواجهة — الإعلانات
 * كلها مكتوبة ثابتة في الكود (src/config/adsV2.ts) ومتحكَّم فيها بـ
 * FLAGS.ADS_ENABLED وقت البناء فقط. فالزر ماكانش عنده أي تأثير.
 *
 * الحل: طبقتين —
 *   1) FLAGS.ADS_ENABLED (وقت البناء) = البوابة الرئيسية. false ⇒ لا إعلانات إطلاقًا.
 *   2) هذا الملف (وقت التشغيل): لو البوابة الرئيسية true، الصفحة بتسأل
 *      /api/site-flags (قيمة site_config.ads_enabled اللي بيكتبها الزر) وبتعرض
 *      الإعلانات بس لو الرد "شغّال".
 *
 * السلوك:
 *   - لحد ما الرد يوصل: الإعلانات مقفولة (fail-closed) — عشان القاطع يشتغل فعلًا
 *     وما يتحقنش أي سكربت إعلان قبل معرفة الحالة.
 *   - لو الطلب فشل (شبكة/خطأ): بنفتح الإعلانات (fail-open) حتى لا يخسر الموقع
 *     عائده بسبب عطل في endpoint واحد.
 *   - بيتحدّث كل 60 ثانية والتاب ظاهر، فالإيقاف بيوصل لكل الزوار خلال ~دقيقة.
 *   - السكربتات اللي اتحقنت فعلًا (بوباندر مثلًا) مش بتتشال من الصفحة الحالية —
 *     الإيقاف بيمنع أي عرض/حقن جديد، والتنظيف الكامل بيحصل مع أول تنقل/تحديث.
 */
import { useEffect, useSyncExternalStore } from 'react'
import { FLAGS } from '@/lib/constants'

type Remote = 'unknown' | 'on' | 'off'

let remote: Remote = 'unknown'
let started = false
const listeners = new Set<() => void>()

function setRemote(next: Remote): void {
  if (remote === next) return
  remote = next
  listeners.forEach((l) => l())
}

async function refresh(): Promise<void> {
  try {
    const res = await fetch('/api/site-flags', { cache: 'no-store' })
    if (!res.ok) throw new Error(String(res.status))
    const j = (await res.json()) as { ads?: boolean }
    setRemote(j && j.ads === false ? 'off' : 'on')
  } catch {
    // أول مرة: fail-open. بعد كده نحافظ على آخر حالة معروفة.
    if (remote === 'unknown') setRemote('on')
  }
}

/** بداية الاستعلام (مرة واحدة). آمنة للاستدعاء المتكرر وعلى السيرفر (no-op). */
export function startAdsRuntime(): void {
  if (started || typeof window === 'undefined') return
  started = true
  if (!FLAGS.ADS_ENABLED) return // البوابة الرئيسية مقفولة — مفيش حاجة تتسأل عنها
  void refresh()
  window.setInterval(() => {
    if (document.visibilityState === 'visible') void refresh()
  }, 60_000)
}

function snapshot(): boolean {
  return FLAGS.ADS_ENABLED && remote === 'on'
}

/** فحص متزامن (للدوال العادية زي waterfall) — يبدأ الاستعلام لو لسه. */
export function adsAllowedNow(): boolean {
  startAdsRuntime()
  return snapshot()
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/**
 * نفّذ cb أول ما تبقى الإعلانات مسموحة (فورًا لو مسموحة الآن). لو البوابة
 * الرئيسية مقفولة أو القاطع شغّال، cb ما بتتنفّذش. مفيد للتسليح المبكر اللي
 * بيتنادى قبل ما يوصل رد /api/site-flags.
 */
export function onAdsEnabled(cb: () => void): void {
  startAdsRuntime()
  if (snapshot()) {
    cb()
    return
  }
  if (!FLAGS.ADS_ENABLED) return
  const off = subscribe(() => {
    if (snapshot()) {
      off()
      cb()
    }
  })
}

/** Hook للمكوّنات: true فقط لو البوابة الرئيسية مفتوحة والقاطع مش مفعّل. */
export function useAdsEnabled(): boolean {
  useEffect(() => {
    startAdsRuntime()
  }, [])
  // getServerSnapshot = false ⇒ نفس أول رسمة على السيرفر والعميل (لا hydration mismatch)
  return useSyncExternalStore(subscribe, snapshot, () => false)
}
