'use strict';
/* عميل D1 مشترك للسكربتات: إعادة محاولة + عدّاد الصفوف المقروءة/المكتوبة (للفاتورة). */
const path = require('path');
// على GitHub Actions القيم جاية من الـsecrets ومفيش ملف
try { process.loadEnvFile(path.join(__dirname, '../../.env.local')); } catch {}

const ACCOUNT_ID = '834bca43d616c73db23cf95311cfe17e';
const DATABASE_ID = 'b50ec43e-b6c9-4b4e-937d-9ac8d9c975e6';
const BASE = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}`;
const TOKEN = process.env.CLOUDFLARE_D1_TOKEN || process.env.CLOUDFLARE_API_TOKEN;

const usage = { read: 0, written: 0 };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function call(sql, params, endpoint = 'query') {
  if (!TOKEN) throw new Error('CLOUDFLARE_D1_TOKEN مش موجود');
  for (let attempt = 1; ; attempt++) {
    let message;
    try {
      const res = await fetch(`${BASE}/${endpoint}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(params && params.length ? { sql, params } : { sql }),
        signal: AbortSignal.timeout(90000),
      });
      const body = await res.json();
      if (body.success) {
        for (const r of body.result) {
          usage.read += r.meta?.rows_read || 0;
          usage.written += r.meta?.rows_written || 0;
        }
        return body.result;
      }
      message = body.errors?.[0]?.message || `HTTP ${res.status}`;
      // خطأ في الجملة نفسها: الإعادة مش هتفيد
      if (/SQLITE_ERROR|syntax|no such|not authorized/i.test(message)) attempt = 99;
    } catch (e) {
      message = e.message;
    }
    if (attempt >= 7) throw new Error(`D1: ${message} | ${sql.slice(0, 140).replace(/\s+/g, ' ')}`);
    await sleep(attempt * 4000);
  }
}

/** صفوف أول نتيجة. */
const d1 = async (sql, params) => (await call(sql, params))[0]?.results || [];
/** نتيجة التنفيذ (meta.changes / rows_written). */
const run = async (sql, params) => (await call(sql, params))[0]?.meta || {};

/** صفوف كمصفوفات من غير أسماء أعمدة — للقراءات الكبيرة. */
const raw = async (sql, params) => (await call(sql, params, 'raw'))[0]?.results?.rows || [];

const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/* القوايم وصفحات التصنيفات بس — صفحات الأعمال بتفضل في الكاش (بتوفر طلبات D1). */
const LIST_PATHS = {
  files: ['https://4cima.com/', 'https://4cima.com/movies', 'https://4cima.com/series', 'https://4cima.com/genres'],
  prefixes: ['4cima.com/movies/genres', '4cima.com/series/genres', '4cima.com/genres', '4cima.com/movies/lang', '4cima.com/series/lang',
    '4cima.com/api/home-sections', '4cima.com/api/movies', '4cima.com/api/series', '4cima.com/api/genres', '4cima.com/api/listing'],
};

/** مسح كاش الموقع ('all' أو 'lists') — دايمًا آخر خطوة، بعد ما القوايم تكون جاهزة. */
async function purgeSiteCache(scope = 'all') {
  const token = process.env.CF_CACHE_PURGE_TOKEN;
  const zone = process.env.CF_ZONE_ID;
  if (!token || !zone) { console.warn('⚠ مفيش CF_CACHE_PURGE_TOKEN / CF_ZONE_ID — الكاش ما اتمسحش'); return false; }
  const bodies = scope === 'all' ? [{ purge_everything: true }] : [{ files: LIST_PATHS.files }, { prefixes: LIST_PATHS.prefixes }];
  for (const body of bodies) {
    const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${zone}/purge_cache`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const reply = await res.json().catch(() => ({}));
    if (!res.ok || reply.success === false) {
      console.error(`⚠ مسح الكاش فشل: ${res.status} ${JSON.stringify(reply.errors || '').slice(0, 200)}`);
      return false;
    }
  }
  console.log(`✅ الكاش اتمسح (${scope === 'all' ? 'كله' : 'القوايم'})`);
  return true;
}

module.exports = { d1, run, raw, usage, chunks, sleep, purgeSiteCache };
