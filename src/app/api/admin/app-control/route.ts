/**
 * /api/admin/app-control — قراءة/حفظ التحكم في التطبيقات (أدمن كامل فقط).
 */
import { NextResponse } from 'next/server'
import { requireFullAdmin } from '@/lib/requireAdmin'
import { readControl, sanitizeControl, writeControl } from '@/lib/appControl'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: Request) {
  const denied = await requireFullAdmin(request)
  if (denied) return denied
  return NextResponse.json({ ok: true, control: await readControl() }, { headers: NO_STORE })
}

export async function POST(request: Request) {
  const denied = await requireFullAdmin(request)
  if (denied) return denied
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'بيانات غير صالحة' }, { status: 400, headers: NO_STORE })
  }
  const control = sanitizeControl(body)
  try {
    await writeControl(control)
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500, headers: NO_STORE })
  }
  return NextResponse.json({ ok: true, control }, { headers: NO_STORE })
}
