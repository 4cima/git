/**
 * src/lib/safe-next.ts
 *
 * فحص موحّد لمسار "الرجوع بعد الدخول/الخروج" (open-redirect protection).
 *
 * المسموح فقط:
 *   - رابط مطلق https على 4cima.stream أو 4cima.com (مع www اختياري)
 *   - مسار نسبي يبدأ بـ "/" واحدة — بشرط ألا يليها "/" أو "\" ثانية.
 *
 * ليه الشرط الأخير؟ الـregex القديم `^...|\/` كان يقبل أي نص بيبدأ بـ "/"،
 * يعني `//evil.com` و`/\evil.com` كانوا يعدّوا — والمتصفح بيفسّرهم كـ
 * protocol-relative URL إلى evil.com بعد `new URL(target, req.url)`.
 * كمان بنرفض أي محارف تحكّم (\r \n \t ...) لأنها بتتشال من الـURL وبتسمح
 * بتهريب `/\t/evil.com`.
 */
const ABSOLUTE_OK = /^https:\/\/(www\.)?4cima\.(stream|com)(\/|$)/i
const RELATIVE_OK = /^\/(?![/\\])/
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/

export function isSafeNext(next: string | null | undefined): next is string {
  if (!next || next.length > 2048) return false
  if (CONTROL_CHARS.test(next)) return false
  return ABSOLUTE_OK.test(next) || RELATIVE_OK.test(next)
}

/** رابط مطلق على الـplayer (4cima.stream)؟ */
export function isStreamUrl(next: string): boolean {
  return /^https:\/\/(www\.)?4cima\.stream(\/|$)/i.test(next)
}
