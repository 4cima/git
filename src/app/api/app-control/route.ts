/**
 * GET /api/app-control — يقراه تطبيق أندرويد وبرنامج ويندوز كل ما يتفتحوا:
 * إيقاف التطبيق وأقل إصدار مسموح (تحديث إجباري).
 * بيتعدّل من لوحة الأدمن ← «التطبيقات». ذاكرة قصيرة 30ث عشان مايبقاش كل فتح = قراءة D1.
 */
import { NextResponse } from 'next/server'
import { readControl, type AppControl } from '@/lib/appControl'
import { guard } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

let memo: { at: number; value: AppControl } | null = null

export async function GET(request: Request) {
  const limited = guard(request, 'app-control', 60)
  if (limited) return limited
  const now = Date.now()
  if (!memo || now - memo.at > 30_000) memo = { at: now, value: await readControl() }
  return NextResponse.json(memo.value, {
    headers: { 'Cache-Control': 'public, max-age=30', 'Access-Control-Allow-Origin': '*' },
  })
}
