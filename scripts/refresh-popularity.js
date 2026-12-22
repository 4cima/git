#!/usr/bin/env node
'use strict';
/**
 * تحديث الشهرة والتقييمات من TMDB للأعمال الموجودة على الموقع.
 *
 *   node scripts/refresh-popularity.js --dry-run
 *   node scripts/refresh-popularity.js
 *
 * 1) أشهر الأعمال وأكترها تقييمًا دلوقتي (discover)
 * 2) أعمال الموقع اللي شهرتها المسجّلة عالية ومش في القايمة دي = نزلت، بنسأل عنها واحد واحد
 * بيكتب اللي اتغير بشكل ملحوظ بس. بعده: node scripts/rebuild-lists.js --purge=lists
 */
const { d1, run, usage, chunks } = require('./services/d1');
const { fetchTMDB } = require('./services/tmdb-api');

const DRY = process.argv.includes('--dry-run');
const SIDES = [
  { type: 'movie', table: 'movies' },
  { type: 'tv', table: 'tv_series' },
];
const PAGES = { 'popularity.desc': 250, 'vote_count.desc': 150 };
const MAX_LOOKUPS = 5000;
const PARALLEL = 15;

const stats = r => ({ p: r.popularity || 0, a: r.vote_average || 0, c: r.vote_count || 0 });

async function current(type) {
  const found = new Map();
  let floor = 0;
  let missed = 0;
  for (const [sort, pages] of Object.entries(PAGES)) {
    for (const part of chunks(Array.from({ length: pages }, (_, i) => i + 1), PARALLEL)) {
      const replies = await Promise.all(part.map(page => fetchTMDB(`/discover/${type}`, { sort_by: sort, include_adult: false, page })));
      for (const data of replies) {
        if (!data?.results) { missed++; continue; }
        for (const r of data.results) found.set(r.id, stats(r));
        if (sort === 'popularity.desc' && data.results.length) floor = data.results[data.results.length - 1].popularity;
      }
    }
  }
  if (missed > 20) throw new Error(`TMDB: ${missed} صفحة فشلت`);
  return { found, floor };
}

const changed = (old, now) =>
  Math.abs(now.p - old.popularity) > Math.max(0.3, old.popularity * 0.05)
  || Math.abs(now.a - old.vote_average) >= 0.1
  || Math.abs(now.c - old.vote_count) > Math.max(5, old.vote_count * 0.03);

async function refresh({ type, table }) {
  const { found, floor } = await current(type);
  const cols = 'id, tmdb_id, IFNULL(popularity, 0) popularity, IFNULL(vote_average, 0) vote_average, IFNULL(vote_count, 0) vote_count';
  const mine = new Map();
  for (const part of chunks([...found.keys()], 3000)) {
    for (const r of await d1(`SELECT ${cols} FROM ${table} WHERE tmdb_id IN (${part.join(',')})`)) mine.set(r.tmdb_id, r);
  }
  const high = await d1(`SELECT ${cols} FROM ${table} WHERE popularity >= ? ORDER BY popularity DESC LIMIT 30000`, [floor]);
  const dropped = high.filter(r => !found.has(r.tmdb_id));
  console.log(`${table}: TMDB رجّع ${found.size}، منهم على الموقع ${mine.size}. أعمال شهرتها قديمة: ${dropped.length} (الحد ${floor})`);

  for (const part of chunks(dropped.slice(0, MAX_LOOKUPS), PARALLEL)) {
    const works = await Promise.all(part.map(r => fetchTMDB(`/${type}/${r.tmdb_id}`)));
    works.forEach((w, i) => {
      if (!w) return;
      found.set(w.id, stats(w));
      mine.set(w.id, part[i]);
    });
  }

  const updates = [...mine].filter(([id, old]) => changed(old, found.get(id))).map(([id, old]) => {
    const n = found.get(id);
    return [old.id, n.p, n.a, n.c];
  });
  console.log(`${table}: هيتحدث ${updates.length}`);
  if (DRY) return;
  for (const part of chunks(updates, 500)) {
    await run(`UPDATE ${table} SET popularity = v.p, vote_average = v.a, vote_count = v.c
      FROM (SELECT json_extract(value, '$[0]') AS id, json_extract(value, '$[1]') AS p, json_extract(value, '$[2]') AS a, json_extract(value, '$[3]') AS c FROM json_each(?)) v
      WHERE ${table}.id = v.id`, [JSON.stringify(part)]);
  }
}

(async () => {
  for (const side of SIDES) await refresh(side);
  console.log(`✅ مقروء ${usage.read.toLocaleString('en')} | مكتوب ${usage.written.toLocaleString('en')}`);
})().catch(e => { console.error('❌', e.message); process.exit(1); });
