/**
 * GET /api/site-flags — أعلام عامة خفيفة يقرأها المتصفح (حاليًا: قاطع الإعلانات).
 * القيمة بتتكتب من زر الإيقاف الطارئ (/api/admin/ads/kill) في site_config.ads_enabled.
 * ads:false ⇒ الإعلانات موقوفة. أي حاجة تانية/غياب الصف ⇒ ads:true.
 * ذاكرة قصيرة (10ث) داخل الـisolate + max-age=10 عشان كل زيارة ماتبقاش قراءة D1.
 */
import { NextResponse } from 'next/server'
import { executeFirst } from '@/lib/db'
import { guard } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

const TTL_MS = 10_000
let memo: { at: number; ads: boolean } | null = null

export async function GET(request: Request) {
  const limited = guard(request, 'site-flags', 120)
  if (limited) return limited

  const now = Date.now()
  if (!memo || now - memo.at >= TTL_MS) {
    let ads = true
    try {
      const row = await executeFirst<{ value: string }>(
        `SELECT value FROM site_config WHERE key = 'ads_enabled'`,
      )
      ads = !(row && String(row.value).trim() === '0')
    } catch {
      // فشل القراءة ⇒ نحتفظ بآخر قيمة معروفة (أو true أول مرة)
      ads = memo ? memo.ads : true
    }
    memo = { at: now, ads }
  }

  return NextResponse.json(
    { ads: memo.ads },
    { headers: { 'Cache-Control': 'public, max-age=10' } },
  )
}
