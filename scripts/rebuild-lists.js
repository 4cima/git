#!/usr/bin/env node
'use strict';
/**
 * تحديث كل القوايم الجاهزة من الكتالوج — بيكتب الفرق بس ومبيفضّيش أي جدول.
 *
 *   node scripts/rebuild-lists.js                  كل القوايم + مسح الكاش كله
 *   node scripts/rebuild-lists.js --purge=lists    مسح كاش صفحات القوايم بس (التحديث اليومي)
 *   node scripts/rebuild-lists.js --purge=none
 *
 * الجداول: movies_by_genre / series_by_genre، excluded_genre_*، genre_counts،
 * list_*_popular / list_*_top_rated / list_*_genre، short_titles_lookup، sitemap_urls.
 *
 * ⚠️ قواعد العضوية هنا لازم تفضل مطابقة لـ src/lib/genre-siblings.ts
 *    والاستبعاد مطابق لـ src/utils/excludedGenres.ts (بيتفحص في الأول).
 */
const fs = require('fs');
const path = require('path');
const { d1, run, raw, usage, chunks, purgeSiteCache } = require('./services/d1');

const EXCLUDED = [10767, 99]; // حواري، وثائقي
const SHARD_SIZE = 10000;
const LIST_SIZE = 300;
const GENRE_LIST_SIZE = 500;

const SIDES = [
  { type: 'movie', table: 'movies', year: 'release_year', ar: 'title_ar', en: 'title_en',
    byGenre: 'movies_by_genre', excluded: 'excluded_genre_movie_ids', count: 'movie_count',
    popular: 'list_movies_popular', top: 'list_movies_top_rated', topVotes: 300, genre: 'list_movies_genre', short: 'movie', sitemap: 'movie' },
  { type: 'series', table: 'tv_series', year: 'first_air_year', ar: 'name_ar', en: 'name_en',
    byGenre: 'series_by_genre', excluded: 'excluded_genre_series_ids', count: 'series_count',
    popular: 'list_series_popular', top: 'list_series_top_rated', topVotes: 200, genre: 'list_series_genre', short: 'tv', sitemap: 'series' },
];

const num = v => Number(v) || 0;

/** نسخة من buildTvGenreClause: تصنيفات المسلسلات عند TMDB مدموجة وإحنا بنفرّقها. */
function seriesMember(gid, set) {
  const has = (...ids) => ids.some(id => set.has(id));
  switch (gid) {
    case 28: return has(10759) && !has(53, 10765, 14, 878);
    case 12: return has(10765) && has(10759) && !has(16);
    case 27: return has(9648) && has(10765);
    case 14: return has(10765) && has(16);
    case 878: return has(878) || (has(10765) && !has(10759) && !has(16));
    case 53: return has(9648, 80);
    case 10752: return has(10768);
    default: return has(gid);
  }
}

function checkExclusions() {
  const src = fs.readFileSync(path.join(__dirname, '../src/utils/excludedGenres.ts'), 'utf8');
  const block = src.match(/EXCLUDED_GENRE_IDS_LIST[^=]*=\s*\[([^\]]*)\]/)?.[1] || '';
  const ids = (block.match(/^\s*(\d+)|,\s*(\d+)/gm) || []).map(x => Number(x.replace(/\D/g, '')));
  if ([...ids].sort().join() !== [...EXCLUDED].sort().join()) {
    throw new Error(`قايمة الاستبعاد مختلفة عن الموقع: هنا ${EXCLUDED} وهناك ${ids}`);
  }
}

/** قراءة واحدة للكتالوج: كل القوايم بتتحسب منها في الذاكرة. */
async function readCatalog(s) {
  const works = [];
  for (let last = 0; ;) {
    const rows = await raw(
      `SELECT id, tmdb_id, popularity, vote_average, vote_count, ${s.year},
              CASE WHEN json_valid(genres_json) THEN (SELECT group_concat(json_extract(value, '$.tmdb_id')) FROM json_each(genres_json)) END,
              (length(${s.ar}) BETWEEN 1 AND 2 OR length(${s.en}) BETWEEN 1 AND 2)
       FROM ${s.table}
       WHERE id > ? AND IFNULL(filter_status, 'clean') IN ('clean', 'reviewed_approved') AND ${s.year} >= 2000
       ORDER BY id LIMIT 6000`, [last]);
    if (!rows.length) return works;
    for (const [id, tmdb, pop, va, vc, year, g, short] of rows) {
      const genres = String(g || '').split(',').filter(Boolean).map(Number);
      works.push({ id, tmdb, pop: num(pop), va: num(va), vc: num(vc), year, genres, short: !!short });
    }
    last = rows[rows.length - 1][0];
  }
}

const slot = (gid, id) => id * 100000 + gid;

async function syncGenreIndex(s, works, genreIds) {
  const wanted = new Map();
  const members = new Map(genreIds.map(g => [g, []]));
  for (const w of works) {
    const set = new Set(w.genres);
    for (const gid of genreIds) {
      if (s.type === 'movie' ? set.has(gid) : seriesMember(gid, set)) {
        wanted.set(slot(gid, w.id), [gid, w]);
        members.get(gid).push(w);
      }
    }
  }

  const stale = [];
  const fresh = new Map(wanted);
  for (let last = 0; ;) {
    const rows = await raw(
      `SELECT rowid, genre_id, id, tmdb_id, popularity, vote_average, vote_count, ${s.year} FROM ${s.byGenre} WHERE rowid > ? ORDER BY rowid LIMIT 15000`, [last]);
    if (!rows.length) break;
    for (const [rowid, gid, id, tmdb, pop, va, vc, year] of rows) {
      const w = wanted.get(slot(gid, id))?.[1];
      if (!w || w.pop !== pop) { stale.push(rowid); continue; } // الشهرة جزء من المفتاح: صف جديد ومسح القديم
      if (w.tmdb === tmdb && w.va === va && w.vc === vc && w.year === year) fresh.delete(slot(gid, id));
    }
    last = rows[rows.length - 1][0];
  }

  // الإضافة قبل المسح: مفيش لحظة العمل فيها مختفي من تصنيفه
  for (const part of chunks([...fresh.values()], 900)) {
    await run(`INSERT INTO ${s.byGenre} (genre_id, tmdb_id, id, popularity, vote_average, vote_count, ${s.year}) VALUES ${
      part.map(([gid, w]) => `(${gid},${w.tmdb},${w.id},${w.pop},${w.va},${w.vc},${num(w.year)})`).join(',')
    } ON CONFLICT(genre_id, popularity, id) DO UPDATE SET tmdb_id=excluded.tmdb_id, vote_average=excluded.vote_average, vote_count=excluded.vote_count, ${s.year}=excluded.${s.year}`);
  }
  for (const part of chunks(stale, 5000)) await run(`DELETE FROM ${s.byGenre} WHERE rowid IN (${part.join(',')})`);
  console.log(`${s.byGenre}: ${wanted.size} صف (+${fresh.size} / -${stale.length})`);
  return members;
}

async function syncExcluded(s, tmdbIds) {
  const have = new Set((await raw(`SELECT tmdb_id FROM ${s.excluded}`)).map(r => r[0]));
  const add = [...tmdbIds].filter(id => !have.has(id));
  const drop = [...have].filter(id => !tmdbIds.has(id));
  for (const part of chunks(add, 5000)) await run(`INSERT OR IGNORE INTO ${s.excluded} (tmdb_id) VALUES ${part.map(id => `(${id})`).join(',')}`);
  for (const part of chunks(drop, 5000)) await run(`DELETE FROM ${s.excluded} WHERE tmdb_id IN (${part.join(',')})`);
  console.log(`${s.excluded}: ${tmdbIds.size} عمل مخفي (+${add.length} / -${drop.length})`);
}

/** قايمة مرتبة: بيتكتب بس الترتيب أو البيانات اللي اتغيرت. */
async function syncList(s, table, works, gid) {
  const extra = gid === undefined ? [] : ['popularity'];
  const cols = ['id', 'tmdb_id', 'slug', s.ar, s.en, 'poster_path', 'backdrop_path', 'vote_average', s.year, 'overview_ar', 'genres_json', ...extra];
  const key = gid === undefined ? ['rank'] : ['genre_tmdb_id', 'rank'];
  const lead = gid === undefined ? '' : `${gid}, `;
  for (const [i, part] of chunks(works.map(w => w.id), 250).entries()) {
    await run(
      `INSERT INTO ${table} (${[...key, ...cols].join(', ')})
       SELECT ${lead}v.key + ${i * 250 + 1}, ${cols.map(c => `m.${c}`).join(', ')}
       FROM json_each(?) v JOIN ${s.table} m ON m.id = v.value WHERE true
       ON CONFLICT(${key.join(', ')}) DO UPDATE SET ${cols.map(c => `${c}=excluded.${c}`).join(', ')}
       WHERE (${cols.map(c => `${table}.${c}`).join(', ')}) IS NOT (${cols.map(c => `excluded.${c}`).join(', ')})`,
      [JSON.stringify(part)]);
  }
  await run(`DELETE FROM ${table} WHERE ${gid === undefined ? '' : `genre_tmdb_id = ${gid} AND `}rank > ${works.length}`);
}

async function syncLists(s, visible, members) {
  const byPop = (a, b) => b.pop - a.pop || a.id - b.id;
  await syncList(s, s.popular, [...visible].sort(byPop).slice(0, LIST_SIZE));
  // حد الأصوات زي topRatedMinVotes في src/lib/listing-config.ts
  await syncList(s, s.top, visible.filter(w => w.vc >= s.topVotes).sort((a, b) => b.va - a.va || b.vc - a.vc || a.id - b.id).slice(0, LIST_SIZE));
  // الأعمال اللي التصنيف ده أول تصنيف ليها، وبعدها الأشهر
  for (const [gid, works] of members) {
    const first = w => (w.genres[0] === gid ? 0 : 1);
    await syncList(s, s.genre, [...works].sort((a, b) => first(a) - first(b) || byPop(a, b)).slice(0, GENRE_LIST_SIZE), gid);
  }
  await run(`DELETE FROM ${s.genre} WHERE genre_tmdb_id NOT IN (${[...members.keys()].join(',')})`);
  console.log(`${s.popular} / ${s.top} / ${s.genre}: جاهزين`);
}

async function syncCounts(s, members) {
  const values = [...members].map(([gid, works]) => `(${gid}, ${works.length})`).join(',');
  await run(`INSERT INTO genre_counts (genre_id, ${s.count}) VALUES ${values}
    ON CONFLICT(genre_id) DO UPDATE SET ${s.count}=excluded.${s.count}, updated_at=datetime('now') WHERE ${s.count} IS NOT excluded.${s.count}`);
}

/** أسماء من حرف أو حرفين (زي Up) — فهرس البحث محتاج 3 حروف على الأقل. */
async function syncShortTitles(shortWorks) {
  const cols = ['source_id', 'media_type', 'title_ar', 'title_en', 'name_ar', 'name_en', 'poster_path', 'release_year', 'first_air_year', 'vote_average', 'popularity', 'filter_status', 'slug', 'title_length'];
  const wanted = [];
  for (const [s, works] of shortWorks) {
    for (const part of chunks(works, 500)) {
      wanted.push(...await raw(
        `SELECT tmdb_id, '${s.short}', ${s.ar}, ${s.en}, ${s.ar}, ${s.en}, poster_path,
                ${s.short === 'movie' ? 'release_year, NULL' : 'NULL, first_air_year'}, vote_average, popularity, filter_status, slug,
                min(CASE WHEN length(${s.ar}) > 0 THEN length(${s.ar}) ELSE 2 END, CASE WHEN length(${s.en}) > 0 THEN length(${s.en}) ELSE 2 END, 2)
         FROM ${s.table} WHERE id IN (${part.map(w => w.id).join(',')}) ORDER BY id`));
    }
  }
  const have = await raw(`SELECT id, ${cols.join(', ')} FROM short_titles_lookup ORDER BY id`);
  const left = new Map();
  for (const [id, ...row] of have) left.set(JSON.stringify(row), id);
  const add = wanted.filter(row => !left.delete(JSON.stringify(row)));
  const keep = new Set(wanted.map(row => JSON.stringify(row)));
  const drop = have.filter(([, ...row]) => !keep.has(JSON.stringify(row))).map(r => r[0]);
  for (const part of chunks(add, 7)) {
    await run(`INSERT INTO short_titles_lookup (${cols.join(', ')}) VALUES ${part.map(() => `(${cols.map(() => '?').join(',')})`).join(',')}`, part.flat());
  }
  for (const part of chunks(drop, 5000)) await run(`DELETE FROM short_titles_lookup WHERE id IN (${part.join(',')})`);
  console.log(`short_titles_lookup: ${wanted.length} (+${add.length} / -${drop.length})`);
}

/** الروابط القديمة بتفضل في مكانها، والجديد بيتضاف في الآخر — خريطة ثابتة لجوجل. */
async function syncSitemap(s) {
  const t = s.table;
  const eligible = `${t}.filter_status = 'clean' AND ${t}.slug IS NOT NULL AND ${t}.slug != '' AND ${t}.tmdb_id IS NOT NULL AND ${t}.${s.year} IS NOT NULL
    AND (${t}.genres_json IS NULL
      OR (${t}.${s.year} >= 2000 AND NOT EXISTS (SELECT 1 FROM ${s.excluded} eg WHERE eg.tmdb_id = ${t}.tmdb_id))
      OR NOT EXISTS (SELECT 1 FROM json_each(${t}.genres_json) WHERE json_extract(value, '$.tmdb_id') IN (${EXCLUDED.join(', ')})))`;
  const gone = await run(`DELETE FROM sitemap_urls WHERE media_type = '${s.sitemap}'
    AND NOT EXISTS (SELECT 1 FROM ${t} WHERE ${t}.slug = sitemap_urls.slug AND ${eligible})`);
  const touched = await run(`UPDATE sitemap_urls SET updated_at = (SELECT updated_at FROM ${t} WHERE ${t}.slug = sitemap_urls.slug)
    WHERE media_type = '${s.sitemap}' AND updated_at IS NOT (SELECT updated_at FROM ${t} WHERE ${t}.slug = sitemap_urls.slug)`);
  const [{ last }] = await d1(`SELECT IFNULL(MAX(ordinal), 0) AS last FROM sitemap_urls WHERE media_type = '${s.sitemap}'`);
  const added = await run(`INSERT INTO sitemap_urls (media_type, ordinal, shard, seq, slug, updated_at)
    SELECT '${s.sitemap}', ${last} + rn, (${last} + rn - 1) / ${SHARD_SIZE}, ((${last} + rn - 1) % ${SHARD_SIZE}) + 1, slug, updated_at FROM (
      SELECT ROW_NUMBER() OVER (ORDER BY popularity DESC, id) AS rn, slug, updated_at FROM ${t}
      WHERE ${eligible} AND slug NOT IN (SELECT slug FROM sitemap_urls WHERE media_type = '${s.sitemap}'))`);
  console.log(`sitemap_urls (${s.sitemap}): +${added.changes} / -${gone.changes} / تاريخ اتحدث ${touched.changes}`);
}

async function ensureTables() {
  for (const s of SIDES) {
    await run(`CREATE TABLE IF NOT EXISTS ${s.byGenre} (genre_id INTEGER NOT NULL, tmdb_id INTEGER NOT NULL, id INTEGER NOT NULL,
      popularity REAL NOT NULL DEFAULT 0, vote_average REAL NOT NULL DEFAULT 0, vote_count INTEGER NOT NULL DEFAULT 0, ${s.year} INTEGER,
      PRIMARY KEY (genre_id, popularity, id))`);
    await run(`CREATE INDEX IF NOT EXISTS idx_${s.byGenre}_va ON ${s.byGenre}(genre_id, vote_average, id)`);
    await run(`CREATE INDEX IF NOT EXISTS idx_${s.byGenre}_vc ON ${s.byGenre}(genre_id, vote_count, id)`);
    await run(`CREATE INDEX IF NOT EXISTS idx_${s.byGenre}_ry ON ${s.byGenre}(genre_id, ${s.year}, id)`);
    await run(`CREATE TABLE IF NOT EXISTS ${s.excluded} (tmdb_id INTEGER PRIMARY KEY)`);
    const list = `id INTEGER NOT NULL, slug TEXT NOT NULL, ${s.ar} TEXT, ${s.en} TEXT, poster_path TEXT, backdrop_path TEXT, vote_average REAL, ${s.year} INTEGER, overview_ar TEXT, genres_json TEXT, tmdb_id INTEGER`;
    await run(`CREATE TABLE IF NOT EXISTS ${s.popular} (rank INTEGER PRIMARY KEY, ${list})`);
    await run(`CREATE TABLE IF NOT EXISTS ${s.top} (rank INTEGER PRIMARY KEY, ${list})`);
    await run(`CREATE TABLE IF NOT EXISTS ${s.genre} (genre_tmdb_id INTEGER NOT NULL, rank INTEGER NOT NULL, ${list}, popularity REAL, PRIMARY KEY(genre_tmdb_id, rank))`);
  }
  await run(`CREATE TABLE IF NOT EXISTS sitemap_urls (media_type TEXT NOT NULL, ordinal INTEGER NOT NULL, shard INTEGER NOT NULL, seq INTEGER NOT NULL,
    slug TEXT NOT NULL, updated_at TEXT, PRIMARY KEY (media_type, ordinal))`);
  await run('CREATE INDEX IF NOT EXISTS idx_sitemap_shard ON sitemap_urls(media_type, shard, seq)');
  await run('CREATE INDEX IF NOT EXISTS idx_sitemap_updated ON sitemap_urls(media_type, updated_at DESC)');
}

async function main() {
  const purge = (process.argv.find(a => a.startsWith('--purge=')) || '=all').split('=')[1];
  const started = Date.now();
  checkExclusions();
  await ensureTables();
  const genreIds = (await d1('SELECT tmdb_id FROM genres')).map(g => g.tmdb_id).filter(g => !EXCLUDED.includes(g));
  const short = [];
  for (const s of SIDES) {
    const works = await readCatalog(s);
    // قراءة ناقصة = قوايم ناقصة: نقف قبل أي كتابة
    if (works.length < 1000) throw new Error(`${s.table}: رجع ${works.length} عمل بس`);
    const hidden = w => w.genres.some(g => EXCLUDED.includes(g));
    const visible = works.filter(w => !hidden(w));
    console.log(`\n${s.table}: ${works.length} عمل، الظاهر ${visible.length}`);
    const members = await syncGenreIndex(s, visible, genreIds);
    await syncExcluded(s, new Set(works.filter(hidden).map(w => w.tmdb)));
    await syncCounts(s, members);
    await syncLists(s, visible, members);
    await syncSitemap(s);
    short.push([s, visible.filter(w => w.short)]);
  }
  await run(`DELETE FROM genre_counts WHERE genre_id IN (${EXCLUDED.join(',')})`);
  await syncShortTitles(short);
  if (purge !== 'none') await purgeSiteCache(purge);
  console.log(`\n✅ خلص في ${Math.round((Date.now() - started) / 1000)} ث | مقروء ${usage.read.toLocaleString('en')} | مكتوب ${usage.written.toLocaleString('en')}`);
}

main().catch(e => { console.error('❌', e.message); process.exit(1); });
