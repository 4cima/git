/**
 * GET /api/avatar/[id] — يخدم صورة الحساب المرفوعة (data:URL المخزّن في D1)
 * كصورة عادية، بدل ما تتبعت جوه كل /api/auth/me.
 * مسموح لصاحب الحساب نفسه أو للأدمن/المشرف (صفحة المستخدمين) فقط.
 */
import { NextRequest, NextResponse } from 'next/server'
import { executeFirst } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth-server'
import { guard } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/
const NO_STORE = { 'Cache-Control': 'private, no-store' }

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const limited = guard(request, 'avatar', 120)
  if (limited) return limited

  const viewer = await getCurrentUser(request)
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE })

  const { id: rawId } = await params
  let id = rawId
  try { id = decodeURIComponent(rawId) } catch { /* القيمة متفكّة أصلًا */ }

  const isStaff = viewer.role === 'admin' || viewer.role === 'supervisor'
  if (viewer.id !== id && !isStaff) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: NO_STORE })
  }

  const row = await executeFirst<{ avatar_url: string | null }>(
    'SELECT avatar_url FROM users WHERE id = ?',
    [id],
  )
  const value = row?.avatar_url || ''

  const m = DATA_URL.exec(value)
  if (m) {
    const bytes = Buffer.from(m[2], 'base64')
    return new Response(bytes, {
      headers: {
        'Content-Type': m[1],
        // الرابط فيه ?v=طول الصورة، فأي تغيير بيعمل رابط جديد
        'Cache-Control': 'private, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'",
      },
    })
  }
  if (/^https:\/\//i.test(value)) {
    return NextResponse.redirect(value, { status: 302, headers: NO_STORE })
  }
  return NextResponse.json({ error: 'Not found' }, { status: 404, headers: NO_STORE })
}
