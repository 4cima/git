#!/usr/bin/env node
'use strict';
/**
 * تحديث المحتوى على الموقع: أعمال جديدة + حلقات جديدة.
 *
 *   node scripts/update-content.js --dry-run      يعدّ بس، من غير أي كتابة
 *   node scripts/update-content.js --limit=20     دفعة تجربة (20 لكل نوع)
 *   node scripts/update-content.js                التحديث كله + إعادة بناء القوائم
 *
 * خيارات: --since=YYYY-MM-DD (تاريخ صدور الأعمال)، --episodes-since=YYYY-MM-DD، --no-chain
 *
 * قواعد الأمان: عمل موجود على الموقع مبيتكتبش فوقه (الحلقات والمواسم بس بتتزود)،
 * والعمل اللي اتشال من الموقع أو اتحجب قبل كده مبيرجعش.
 */
const path = require('path');
const fs = require('fs');
process.chdir(path.join(__dirname, '..'));
require('dotenv').config({ path: '.env.local', quiet: true });

const Database = require('better-sqlite3');
const { fetchTMDB, fetchMovieDetails, fetchSeriesDetails } = require('./services/tmdb-api');
const { getFilterDetails, shouldRejectWork } = require('./services/content-filter');
const { getGenreNameAr } = require('./services/genre-translations');
const { toArabic, ARABIC } = require('./services/arabic-translate');

const D1_URL = 'https://api.cloudflare.com/client/v4/accounts/834bca43d616c73db23cf95311cfe17e/d1/database/b50ec43e-b6c9-4b4e-937d-9ac8d9c975e6/query';
const D1_TOKEN = process.env.CLOUDFLARE_D1_TOKEN;
const BLOCKED = { movie: new Set([226674, 39688, 943315, 269955, 27]), tv: new Set() };
const EXCLUDED_ALONE = new Set([99, 10763, 10764, 10767]); // وثائقي، أخبار، واقع، حواري

const arg = name => process.argv.find(a => a === `--${name}` || a.startsWith(`--${name}=`));
const val = (name, fallback) => (arg(name) || '').split('=')[1] || fallback;
const DRY = !!arg('dry-run');
const LIMIT = Number(val('limit', 0));
const SINCE = val('since', '2026-07-01');
const EPISODES_SINCE = val('episodes-since', '2026-10-01');
const TODAY = new Date().toISOString().slice(0, 10);

const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = v => (v === null || v === undefined || v === '') ? 'NULL'
  : typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'";
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const json = v => JSON.stringify(v);

async function d1(sql) {
  for (let attempt = 1; ; attempt++) {
    let message;
    try {
      const res = await fetch(D1_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${D1_TOKEN}`, 'Content-Type': 'application/json' },
        body: json({ sql }),
        signal: AbortSignal.timeout(60000),
      });
      const body = await res.json();
      if (body.success) return body.result[0].results;
      message = body.errors?.[0]?.message || res.status;
    } catch (e) { message = e.message; }
    if (attempt >= 6) throw new Error(`D1: ${message}`);
    await sleep(attempt * 5000);
  }
}

async function discover(type, params) {
  const ids = [];
  for (let page = 1; page <= 500; page++) {
    const data = await fetchTMDB(`/discover/${type}`, {
      include_adult: false, sort_by: 'popularity.desc', 'vote_average.gte': 5, ...params, page,
    });
    if (!data) throw new Error(`TMDB discover ${type} page ${page} failed`);
    ids.push(...data.results.map(r => r.id));
    if (page >= data.total_pages) break;
  }
  return [...new Set(ids)];
}

async function existingRows(table, ids, cols) {
  const found = new Map();
  for (const part of chunks(ids, 90)) {
    const rows = await d1(`SELECT ${cols} FROM ${table} WHERE tmdb_id IN (${part.join(',')})`);
    rows.forEach(r => found.set(r.tmdb_id, r));
  }
  return found;
}

/* اتنشر قبل كده ومش موجود دلوقتي = اتشال بقصد؛ ومحجوب محليًا = يفضل محجوب. */
function localVeto(table) {
  const file = 'data/4cima-local.db';
  if (!fs.existsSync(file)) return () => false;
  const db = new Database(file, { readonly: true });
  const q = db.prepare(`SELECT filter_status s, synced_to_d1 a, synced_to_turso b FROM ${table} WHERE tmdb_id = ?`);
  return id => {
    const r = q.get(id);
    return !!r && (r.a === 1 || r.b === 1 || r.s === 'blocked' || r.s === 'needs_review');
  };
}

function refused(work, type) {
  if (BLOCKED[type].has(work.id)) return true;
  if (shouldRejectWork(work, { mediaType: type, mode: 'ingest' }).reject) return true;
  return !!getFilterDetails(work, { mediaType: type, mode: 'ingest' }).blocked;
}

/** العربي من TMDB لو موجود، وإلا ترجمة. */
async function arabicFor(work, type) {
  const ar = (work.translations?.translations || []).find(t => t.iso_639_1 === 'ar')?.data || {};
  const titleEn = type === 'movie' ? work.title : work.name;
  const original = type === 'movie' ? work.original_title : work.original_name;
  let title = [type === 'movie' ? ar.title : ar.name, work.original_language === 'ar' ? original : null]
    .find(t => t && ARABIC.test(t)) || null;
  if (!title) title = await toArabic(titleEn);
  let overview = ar.overview && ARABIC.test(ar.overview) ? ar.overview : null;
  if (!overview && work.overview) {
    overview = await toArabic(work.overview);
    if (!overview) return null; // نسيبه للمرة الجاية بدل ما يتنشر من غير ترجمة
  }
  return { title, overview };
}

const seasonsOf = w => (w.seasons || []).filter(s => s.season_number >= 0).map(s => ({
  season_number: s.season_number, name_en: s.name, episode_count: s.episode_count || 0,
  air_date: s.air_date, poster_path: s.poster_path,
}));
const statusOf = w => (w.status === 'Ended' || w.status === 'Canceled') ? 'ended' : 'ongoing';

function rowFor(w, type, ar, genreTable) {
  const movie = type === 'movie';
  const date = movie ? w.release_date : w.first_air_date;
  const genres = (w.genres || []).map(g => genreTable.get(g.id) || {
    tmdb_id: g.id, name_en: g.name, name_ar: getGenreNameAr(g.name), slug: g.name.toLowerCase().replace(/\s+/g, '-'),
  });
  const cast = (w.credits?.cast || []).slice(0, 10).map((p, i) => ({
    tmdb_id: p.id, name_en: p.name, name_ar: null, profile_path: p.profile_path,
    character_name: p.character || '', cast_order: i,
  }));
  const countries = (w.production_countries || []).slice(0, 1).map(c => c.iso_3166_1);
  const keywords = (movie ? w.keywords?.keywords : w.keywords?.results) || [];
  const videos = w.videos?.results || [];
  const rating = movie
    ? w.release_dates?.results?.find(r => r.iso_3166_1 === 'US')?.release_dates?.find(d => d.certification)?.certification
    : w.content_ratings?.results?.find(r => r.iso_3166_1 === 'US')?.rating;
  const common = {
    tmdb_id: w.id, slug: String(w.id),
    overview_en: w.overview, overview_ar: ar.overview,
    poster_path: w.poster_path, backdrop_path: w.backdrop_path,
    vote_average: w.vote_average, vote_count: w.vote_count, popularity: w.popularity,
    trailer_key: videos.find(v => v.site === 'YouTube' && v.type === 'Trailer')?.key,
    original_language: w.original_language, country_of_origin: countries[0],
    primary_genre: w.genres?.[0]?.name?.toLowerCase(), age_rating: rating,
    genres_json: json(genres), cast_json: json(cast), keywords_json: keywords.length ? json(keywords) : null,
    canonical_url: `https://4cima.com/${movie ? 'movies' : 'series'}/${w.id}`,
    is_fetched: 1, is_filtered: 0, is_complete: 1, filter_status: 'clean',
  };
  return movie ? {
    ...common, title_en: w.title, title_ar: ar.title, title_original: w.original_title,
    release_date: date, release_year: Number(date.slice(0, 4)), runtime: w.runtime, imdb_id: w.imdb_id,
    countries_json: json(countries.map(name => ({ name }))),
  } : {
    ...common, name_en: w.name, name_ar: ar.title, name_original: w.original_name,
    first_air_date: date, first_air_year: Number(date.slice(0, 4)), last_air_date: w.last_air_date,
    number_of_seasons: w.number_of_seasons, number_of_episodes: w.number_of_episodes, status: statusOf(w),
    imdb_id: w.external_ids?.imdb_id, countries_json: json(countries), seasons_json: json(seasonsOf(w)),
  };
}

const insertSql = (table, row) => {
  const cols = Object.keys(row);
  return `INSERT INTO ${table} (${cols.join(',')},created_at,updated_at) VALUES (${cols.map(c => esc(row[c])).join(',')},datetime('now'),datetime('now')) ON CONFLICT(tmdb_id) DO NOTHING`;
};

async function addNew(type, table, ids, genreTable, report) {
  const have = await existingRows(table, ids, 'tmdb_id');
  const veto = localVeto(table);
  let todo = ids.filter(id => !have.has(id) && !veto(id));
  console.log(`${table}: ${ids.length} مرشح، ${todo.length} مش على الموقع`);
  if (DRY) return;
  let added = 0;
  for (const part of chunks(todo, 8)) {
    if (LIMIT && added >= LIMIT) break;
    const works = await Promise.all(part.map(type === 'movie' ? fetchMovieDetails : fetchSeriesDetails));
    for (const w of works) {
      if (LIMIT && added >= LIMIT) break;
      if (!w) continue;
      const year = Number(String(type === 'movie' ? w.release_date : w.first_air_date).slice(0, 4));
      const genres = (w.genres || []).map(g => g.id);
      if (!(year >= 2000) || !(w.vote_average >= 5) || !w.poster_path) continue;
      if (genres.length === 1 && EXCLUDED_ALONE.has(genres[0])) continue;
      if (refused(w, type)) { report.refused++; continue; }
      const ar = await arabicFor(w, type);
      if (!ar) { report.untranslated++; continue; }
      const row = rowFor(w, type, ar, genreTable);
      try {
        await d1(insertSql(table, row));
        added++;
        report[type].push({ id: w.id, en: row.title_en || row.name_en, ar: ar.title, overview_ar: ar.overview });
        if (added % 50 === 0) console.log(`  +${added} ${table}`);
      } catch (e) {
        report.failed.push({ type, id: w.id, error: e.message.slice(0, 200) });
      }
    }
  }
  console.log(`${table}: اتضاف ${added}`);
}

async function addEpisodes(ids, report) {
  const have = await existingRows('tv_series', ids, 'tmdb_id, number_of_seasons, number_of_episodes');
  let todo = ids.filter(id => have.has(id));
  console.log(`مسلسلات موجودة واتعرض لها حلقات من ${EPISODES_SINCE}: ${todo.length}`);
  if (DRY) return;
  if (LIMIT) todo = todo.slice(0, LIMIT);
  for (const part of chunks(todo, 8)) {
    const works = await Promise.all(part.map(id => fetchTMDB(`/tv/${id}`)));
    for (const w of works) {
      if (!w) continue;
      const old = have.get(w.id);
      if (!(w.number_of_episodes > (old.number_of_episodes || 0) || w.number_of_seasons > (old.number_of_seasons || 0))) continue;
      try {
        await d1(`UPDATE tv_series SET seasons_json=${esc(json(seasonsOf(w)))}, number_of_seasons=${esc(w.number_of_seasons)}, number_of_episodes=${esc(w.number_of_episodes)}, last_air_date=${esc(w.last_air_date)}, status=${esc(statusOf(w))}, updated_at=datetime('now') WHERE tmdb_id=${w.id}`);
        report.episodes.push({ id: w.id, from: old.number_of_episodes, to: w.number_of_episodes });
      } catch (e) {
        report.failed.push({ type: 'episodes', id: w.id, error: e.message.slice(0, 200) });
      }
    }
  }
  console.log(`حلقات جديدة: ${report.episodes.length} مسلسل`);
}

function rebuildLists() {
  const { spawnSync } = require('child_process');
  for (const cmd of [['scripts/5-precompute-lists.js'], ['scripts/3-sync-to-d1.js', '--chain-only']]) {
    const res = spawnSync(process.execPath, cmd, { stdio: 'inherit' });
    if (res.status !== 0) console.error(`⚠ فشل ${cmd.join(' ')}`);
  }
}

async function main() {
  if (!D1_TOKEN) throw new Error('CLOUDFLARE_D1_TOKEN مش موجود في .env.local');
  const report = { movie: [], tv: [], episodes: [], failed: [], refused: 0, untranslated: 0 };
  const released = { movie: { 'primary_release_date.gte': SINCE, 'primary_release_date.lte': TODAY },
    tv: { 'first_air_date.gte': SINCE, 'first_air_date.lte': TODAY } };
  const movieIds = await discover('movie', released.movie);
  const newTv = await discover('tv', released.tv);
  const airingTv = await discover('tv', { 'air_date.gte': EPISODES_SINCE, 'air_date.lte': TODAY });
  const genreTable = new Map((await d1('SELECT tmdb_id, name_en, name_ar, slug FROM genres')).map(g => [g.tmdb_id, g]));
  try {
    await addEpisodes(airingTv, report);
    await addNew('movie', 'movies', movieIds, genreTable, report);
    await addNew('tv', 'tv_series', [...new Set([...newTv, ...airingTv])], genreTable, report);
  } finally {
    if (!DRY) fs.writeFileSync('data/update-report.json', JSON.stringify(report, null, 1));
    console.log(`النتيجة: أفلام ${report.movie.length} | مسلسلات ${report.tv.length} | حلقات ${report.episodes.length} | مرفوض بالفلتر ${report.refused} | من غير ترجمة ${report.untranslated} | فشل ${report.failed.length}`);
  }
  if (!DRY && !arg('no-chain') && report.movie.length + report.tv.length + report.episodes.length) rebuildLists();
}

main().catch(e => { console.error('❌', e.message); process.exit(1); });
