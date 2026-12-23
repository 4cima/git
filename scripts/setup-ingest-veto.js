#!/usr/bin/env node
'use strict';
/**
 * ingest_veto: أعمال ممنوع السحب التلقائي يرجّعها (اتشالت من الموقع بقصد أو محجوبة).
 *
 *   node scripts/setup-ingest-veto.js
 *
 * مرة واحدة من الجهاز اللي عليه data/4cima-local.db؛ بعدها الـtrigger بيسجل لوحده
 * أي عمل يتمسح من الموقع. لرجوع عمل: امسح صفه من الجدول وشغّل السحب.
 */
const path = require('path');
const Database = require('better-sqlite3');
const { d1, run, raw, chunks } = require('./services/d1');

const SIDES = [{ type: 'movie', table: 'movies' }, { type: 'tv', table: 'tv_series' }];

(async () => {
  await run('CREATE TABLE IF NOT EXISTS ingest_veto (media_type TEXT NOT NULL, tmdb_id INTEGER NOT NULL, PRIMARY KEY (media_type, tmdb_id)) WITHOUT ROWID');
  const local = new Database(path.join(__dirname, '../data/4cima-local.db'), { readonly: true });
  for (const { type, table } of SIDES) {
    await run(`CREATE TRIGGER IF NOT EXISTS ingest_veto_${table} AFTER DELETE ON ${table} BEGIN
      INSERT OR IGNORE INTO ingest_veto (media_type, tmdb_id) VALUES ('${type}', old.tmdb_id); END`);
    const live = new Set();
    for (let last = 0; ;) {
      const rows = await raw(`SELECT tmdb_id FROM ${table} WHERE tmdb_id > ? ORDER BY tmdb_id LIMIT 20000`, [last]);
      if (!rows.length) break;
      rows.forEach(r => live.add(r[0]));
      last = rows[rows.length - 1][0];
    }
    if (live.size < 1000) throw new Error(`${table}: رجع ${live.size} عمل بس`);
    const ids = local.prepare(`SELECT tmdb_id FROM ${table}
      WHERE synced_to_d1 = 1 OR synced_to_turso = 1 OR filter_status IN ('blocked', 'needs_review')`).pluck().all().filter(id => !live.has(id));
    for (const part of chunks(ids, 5000)) {
      await run(`INSERT OR IGNORE INTO ingest_veto (media_type, tmdb_id) VALUES ${part.map(id => `('${type}',${id})`).join(',')}`);
    }
    const [{ n }] = await d1(`SELECT COUNT(*) AS n FROM ingest_veto WHERE media_type = '${type}'`);
    console.log(`${table}: على الموقع ${live.size}، ممنوع يرجع ${n}`);
  }
})().catch(e => { console.error('❌', e.message); process.exit(1); });
