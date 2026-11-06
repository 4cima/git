/**
 * /api/admin/ads/kill — قاطع الطوارئ: إيقاف/تشغيل كل الإعلانات.
 *
 * التأثير الفعلي (مهم): الواجهة بتقرأ site_config.ads_enabled عبر /api/site-flags
 * (src/lib/adsRuntime.ts). إيقاف الكل ⇒ ads_enabled='0' ⇒ كل الزوار بيوقفوا عرض/حقن
 * الإعلانات خلال ~دقيقة. ده كان الجزء المفقود: التحديثات القديمة على ad_providers/ads
 * ما كانش بيقراها أي كود في الواجهة (الإعلانات مكتوبة ثابتة في src/config/adsV2.ts).
 * بنفضل نحدّث الجدولين برضه للتوافق مع شاشات الإدارة القديمة.
 *
 * ملحوظة: قاطع شبكة واحدة (provider_id) بيعدّل جدول الوساطة القديم فقط — مش بيأثر على
 * الإعلانات الثابتة في الكود، والرد بيوضح ده بدل ما يوهم بنجاح.
 *
 * Body: { provider_id?: number, restore?: boolean } — restore يُعيد تشغيل الكل.
 */
import { NextResponse } from 'next/server'
import { executeAll, executeFirst } from '@/lib/db'
import { requireAdmin } from '@/lib/requireAdmin'
import { FLAGS } from '@/lib/constants'

export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }

async function count(sql: string, params: unknown[] = []): Promise<number> {
  const row = await executeFirst<{ c: number }>(sql, params as never[])
  return Number(row?.c ?? 0)
}

export async function POST(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  try {
    const body = ((await request.json().catch(() => null)) as {
      provider_id?: unknown
      restore?: boolean
    } | null)
    const providerId = body && typeof body.provider_id === 'number' ? body.provider_id : null
    const restore = body && body.restore === true
    const perProvider = !!(providerId && Number.isInteger(providerId) && providerId > 0)

    let providersAffected = 0
    let houseAffected = 0
    let runtimeFlagSet = false

    try {
      if (perProvider) {
        const provider = await executeAll<{ id: number }>('SELECT id FROM ad_providers WHERE id = ?', [providerId])
        if (provider.length === 0)
          return NextResponse.json({ ok: false, error: 'الشبكة غير موجودة' }, { status: 404, headers: NO_STORE })
        const status = restore ? 'active' : 'paused'
        await executeAll(
          `UPDATE ad_providers SET status = ?, updated_at = datetime('now') WHERE id = ?`,
          [status, providerId],
        )
        providersAffected = 1
      } else {
        // 1) القاطع الحقيقي: علم وقت التشغيل اللي تقراه الواجهة
        await executeAll(
          `INSERT OR REPLACE INTO site_config (key, value, updated_at) VALUES ('ads_enabled', ?, datetime('now'))`,
          [restore ? '1' : '0'],
        )
        runtimeFlagSet = true

        // 2) توافق قديم: جدول الوساطة — العدّ قبل التحديث (executeAll مابترجّعش meta)
        const target = restore ? 'active' : 'paused'
        try {
          providersAffected = await count(`SELECT COUNT(*) AS c FROM ad_providers WHERE status != ?`, [target])
          await executeAll(`UPDATE ad_providers SET status = ?, updated_at = datetime('now')`, [target])
        } catch (e) {
          if (!/no such table/i.test((e as Error).message)) throw e
        }

        // 3) الإعلانات الداخلية (House Ads)
        try {
          const from = restore ? 0 : 1
          houseAffected = await count(`SELECT COUNT(*) AS c FROM ads WHERE active = ?`, [from])
          await executeAll(
            `UPDATE ads SET active = ?, updated_at = datetime('now') WHERE active = ?`,
            [restore ? 1 : 0, from],
          )
        } catch {
          // جدول ads غير موجود في نُسخ قديمة — يُتجاهل ولا يؤثر على النتيجة
        }
      }
    } catch (err) {
      if ((err as Error).message.includes('no such table'))
        return NextResponse.json({ ok: false, error: 'جداول الوساطة/الإعدادات غير منشأة بعد' }, { status: 409, headers: NO_STORE })
      throw err
    }

    let message: string
    if (perProvider) {
      message = 'تم تحديث حالة الشبكة في جدول الوساطة القديم فقط — الإعلانات الثابتة في الكود لا تتأثر بقاطع شبكة واحدة. استخدم "إيقاف الكل" للإيقاف الفعلي.'
    } else if (!FLAGS.ADS_ENABLED) {
      message = restore
        ? 'تم حفظ "تشغيل" — لكن الإعلانات ما زالت مقفولة من الكود (FLAGS.ADS_ENABLED=false) حتى تفعّله وتعمل نشر.'
        : 'تم الإيقاف — والإعلانات أصلًا مقفولة من الكود (FLAGS.ADS_ENABLED=false).'
    } else {
      message = restore
        ? 'تم إعادة تشغيل الإعلانات — ستظهر لكل الزوار خلال نحو دقيقة'
        : 'تم الإيقاف الطارئ — ستتوقف الإعلانات عند كل الزوار خلال نحو دقيقة'
    }

    return NextResponse.json(
      {
        ok: true,
        restore,
        providers: providersAffected,
        houseAds: houseAffected,
        runtimeFlag: runtimeFlagSet ? (restore ? 'on' : 'off') : null,
        codeGate: FLAGS.ADS_ENABLED ? 'on' : 'off',
        message,
      },
      { headers: NO_STORE },
    )
  } catch {
    return NextResponse.json({ ok: false, error: 'فشل تطبيق قاطع الطوارئ' }, { status: 500, headers: NO_STORE })
  }
}
