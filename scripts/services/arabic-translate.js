'use strict';
/* ترجمة إنجليزي → عربي. أي رد مش عربي (رسالة خطأ، نفس النص، فاضي) بيترفض
   ويرجع null — فمفيش رسالة خطأ تتحفظ على إنها اسم أو قصة. */

const ENDPOINT = 'https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=ar&q=';
const ARABIC = /[\u0621-\u064A]/;
const GAP_MS = 250;
const WAITS = [5000, 20000, 60000, 120000];

const sleep = ms => new Promise(r => setTimeout(r, ms));
let queue = Promise.resolve();
let failuresInRow = 0;

async function request(text) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(ENDPOINT + encodeURIComponent(text), { signal: AbortSignal.timeout(30000) });
      if (res.ok) {
        const body = await res.json();
        const first = Array.isArray(body) ? body[0] : null;
        const out = String((Array.isArray(first) ? first[0] : first) || '').trim();
        return ARABIC.test(out) ? out : null;
      }
      if (res.status !== 429 && res.status < 500) return null;
    } catch { /* انقطاع مؤقت */ }
    if (attempt >= WAITS.length) throw new Error('TRANSLATOR_DOWN');
    await sleep(WAITS[attempt]);
  }
}

/** طلب واحد في المرة؛ يرمي TRANSLATOR_DOWN لو الخدمة وقعت. */
function toArabic(text) {
  const clean = String(text || '').trim().slice(0, 1500);
  if (!clean) return Promise.resolve(null);
  const job = queue.then(async () => {
    const out = await request(clean);
    failuresInRow = out ? 0 : failuresInRow + 1;
    if (failuresInRow >= 25) throw new Error('TRANSLATOR_DOWN');
    await sleep(GAP_MS);
    return out;
  });
  queue = job.catch(() => {});
  return job;
}

module.exports = { toArabic, ARABIC };
