#!/usr/bin/env node
'use strict';
/**
 * فهرس البحث الموحّد: movies_search / series_search (trigram على الاسم بعد التوحيد).
 *
 *   node scripts/setup-search-index.js              ينشئ الجداول والـtriggers ويملاهم
 *   node scripts/setup-search-index.js --rebuild    يمسح الفهرس ويبنيه من الأول
 *   node scripts/setup-search-index.js --drop-old   يشيل الفهرس القديم (بعد نشر الكود الجديد)
 *
 * الـtriggers بتشتغل على تغيير الاسم بس، فتحديث الشهرة أو الحلقات مبيلمسش الفهرس.
 */
const { d1, run, usage } = require('./services/d1');
const { searchTextSql } = require('./services/search-normalize');

const SIDES = [
  { table: 'movies', index: 'movies_search', ar: 'title_ar', en: 'title_en', old: 'movies_fts',
    oldTriggers: ['movies_fts_insert', 'movies_fts_update', 'movies_fts_delete', 'movies_fts_update_del', 'movies_fts_update_ins'] },
  { table: 'tv_series', index: 'series_search', ar: 'name_ar', en: 'name_en', old: 'series_fts',
    oldTriggers: ['series_fts_insert', 'series_fts_update', 'series_fts_delete', 'series_fts_update_del', 'series_fts_update_ins'] },
];
const STEP = 4000;

async function create(s) {
  await run(`CREATE VIRTUAL TABLE IF NOT EXISTS ${s.index} USING fts5(t, tokenize='trigram')`);
  await run(`CREATE TRIGGER IF NOT EXISTS ${s.index}_ai AFTER INSERT ON ${s.table} BEGIN
    INSERT INTO ${s.index}(rowid, t) VALUES (new.id, ${searchTextSql(`new.${s.ar}`, `new.${s.en}`)}); END`);
  await run(`CREATE TRIGGER IF NOT EXISTS ${s.index}_au AFTER UPDATE OF ${s.ar}, ${s.en} ON ${s.table} BEGIN
    DELETE FROM ${s.index} WHERE rowid = old.id;
    INSERT INTO ${s.index}(rowid, t) VALUES (new.id, ${searchTextSql(`new.${s.ar}`, `new.${s.en}`)}); END`);
  await run(`CREATE TRIGGER IF NOT EXISTS ${s.index}_ad AFTER DELETE ON ${s.table} BEGIN
    DELETE FROM ${s.index} WHERE rowid = old.id; END`);
}

async function fill(s) {
  let last = 0;
  for (;;) {
    const [edge] = await d1(`SELECT MAX(id) AS top, COUNT(*) AS n FROM (SELECT id FROM ${s.table} WHERE id > ? ORDER BY id LIMIT ${STEP})`, [last]);
    if (!edge.n) break;
    // المسح الأول بيخلي إعادة التشغيل آمنة: مفيش صف بيتكرر
    await run(`DELETE FROM ${s.index} WHERE rowid > ? AND rowid <= ?`, [last, edge.top]);
    await run(`INSERT INTO ${s.index}(rowid, t) SELECT id, ${searchTextSql(s.ar, s.en)} FROM ${s.table} WHERE id > ? AND id <= ?`, [last, edge.top]);
    last = edge.top;
  }
  const [a] = await d1(`SELECT COUNT(*) AS n FROM ${s.table}`);
  const [b] = await d1(`SELECT COUNT(*) AS n FROM ${s.index}`);
  console.log(`${s.index}: ${b.n} من ${a.n} ${a.n === b.n ? '✅' : '⚠'}`);
}

async function dropOld(s) {
  for (const t of s.oldTriggers) await run(`DROP TRIGGER IF EXISTS ${t}`);
  await run(`DROP TABLE IF EXISTS ${s.old}`);
  console.log(`${s.old}: اتشال`);
}

(async () => {
  for (const s of SIDES) {
    if (process.argv.includes('--drop-old')) { await dropOld(s); continue; }
    if (process.argv.includes('--rebuild')) await run(`DELETE FROM ${s.index}`);
    await create(s);
    await fill(s);
  }
  console.log(`صفوف مقروءة ${usage.read.toLocaleString('en')} | مكتوبة ${usage.written.toLocaleString('en')}`);
})().catch(e => { console.error('❌', e.message); process.exit(1); });
