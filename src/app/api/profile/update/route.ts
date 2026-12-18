import { NextRequest, NextResponse } from 'next/server'
import { executeAll, executeFirst } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth-server'
import { validateUsername, canChangeUsername } from '@/lib/usernameValidator'
import { guard } from '@/lib/rateLimit'
import { isAvatarProxyUrl } from '@/lib/avatar'

export async function PUT(request: NextRequest) {
  const limited = guard(request, 'profile-update', 20)
  if (limited) return limited
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // request.json() من غير catch كان بيرمي على body فاضي/مشوّه فيرجّع 500
  const parsed = await request.json().catch(() => null) as { username?: unknown; avatar_url?: unknown } | null
  if (!parsed || typeof parsed !== 'object') {
    return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 })
  }
  const username = typeof parsed.username === 'string' ? parsed.username : ''
  const avatar_url = typeof parsed.avatar_url === 'string' ? parsed.avatar_url : null

  if (!username.trim()) {
    return NextResponse.json({ error: 'اسم المستخدم مطلوب' }, { status: 400 })
  }

  /* قفل مصدر avatar_url — نفس قايمة upload-avatar البيضا:
     null (مسح) أو data:URL بصيغة JPG/PNG/WebP أو رابط Google https.
   بيمنع data:image/svg+xml (سكريبت بنفس الأصل لو اتفتح مباشرة)
     وأي scheme تاني (javascript:/text/html وغيرها). */
  const SAFE_AVATAR_DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/
  // الواجهة بترجّع نفس رابط /api/avatar/… اللي استلمته من /api/auth/me = الصورة
  // المرفوعة مااتغيرتش ⇒ مانلمسش عمود الصورة خالص.
  const keepAvatar = isAvatarProxyUrl(avatar_url)
  const avatar = keepAvatar ? null : (avatar_url || null)
  if (avatar && !avatar.startsWith('https://') && !SAFE_AVATAR_DATA_URL.test(avatar)) {
    return NextResponse.json({ error: 'صيغة الصورة غير مدعومة — المسموح: JPG أو PNG أو WebP' }, { status: 400 })
  }
  // سقف الحجم: upload-avatar بيحدّ الملف بـ1MB (≈1.4MB كـbase64) لكن المسار ده
  // كان بيقبل data:URL بأي حجم — صف مستخدم ضخم بيتقرأ في كل getCurrentUser.
  const MAX_AVATAR_CHARS = 1_500_000
  if (avatar && (avatar.length > MAX_AVATAR_CHARS || (avatar.startsWith('https://') && avatar.length > 512))) {
    return NextResponse.json({ error: 'الصورة كبيرة جدًا' }, { status: 413 })
  }

  const trimmed = username.trim()

  // Get current user row from D1
  const current = await executeFirst<{ name: string | null; name_last_changed: string | null }>(
    `SELECT name, name_last_changed FROM users WHERE id = ?`,
    [user.id]
  )

  const isNameChanging = current?.name !== trimmed

  if (isNameChanging) {
    const validation = validateUsername(trimmed)
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    // 24h cooldown on name change
    if (current?.name_last_changed) {
      const check = canChangeUsername(current.name_last_changed)
      if (!check.canChange) {
        return NextResponse.json({ error: check.error }, { status: 429 })
      }
    }
  }

  const now = new Date().toISOString()
  const sets: string[] = []
  const params: (string | null)[] = []
  if (isNameChanging) {
    sets.push('name = ?', 'name_last_changed = ?')
    params.push(trimmed, now)
  }
  if (!keepAvatar) {
    sets.push('avatar_url = ?')
    params.push(avatar)
  }

  if (sets.length > 0) {
    await executeAll(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...params, user.id])
  }

  return NextResponse.json({ ok: true })
}
