/**
 * src/lib/avatar.ts
 *
 * الصورة المرفوعة بتتخزن في users.avatar_url كـdata:URL (لحد ~1.4MB). قراءتها
 * مع كل getCurrentUser كانت بتنقل الحجم ده من D1 للعامل ومنه للمتصفح في كل
 * /api/auth/me. دلوقتي الاستعلامات بترجّع طولها بس، والصورة نفسها بتتخدم من
 * /api/avatar/[id] عند الحاجة (والـ?v=الطول بيكسر كاش المتصفح لما تتغير).
 */

/** أعمدة SELECT: avatar_url (NULL للصور المرفوعة) + avatar_len (طولها) */
export function avatarSelectSql(col = 'avatar_url'): string {
  return (
    `CASE WHEN ${col} LIKE 'data:%' THEN NULL ELSE ${col} END AS avatar_url, ` +
    `CASE WHEN ${col} LIKE 'data:%' THEN LENGTH(${col}) ELSE NULL END AS avatar_len`
  )
}

export const AVATAR_PROXY_PREFIX = '/api/avatar/'

export function avatarProxyUrl(userId: string, len: number): string {
  return `${AVATAR_PROXY_PREFIX}${encodeURIComponent(userId)}?v=${len}`
}

/** الرابط اللي بيتعرض للواجهة: رابط الوكيل للصور المرفوعة، وإلا القيمة كما هي */
export function resolveAvatar(
  userId: string,
  url: string | null | undefined,
  len: number | null | undefined,
): string {
  const n = Number(len) || 0
  if (n > 0) return avatarProxyUrl(userId, n)
  return url || ''
}

export function isAvatarProxyUrl(v: string | null | undefined): boolean {
  return typeof v === 'string' && v.startsWith(AVATAR_PROXY_PREFIX)
}

/** للروابط اللي بتخرج برا الموقع (مشغّل 4cima.stream): https قصير فقط */
export function publicAvatar(url: string | null | undefined): string {
  const v = (url || '').trim()
  return /^https:\/\//i.test(v) && v.length <= 512 ? v : ''
}
