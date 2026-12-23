#!/usr/bin/env node
'use strict';
/**
 * حارس المفاتيح: بيقف قبل أي رفع لـGitHub لو فيه مفتاح سري في السطور الجديدة.
 * المستودع مفتوح، فاللي بيترفع بيتشاف فورًا حتى لو اتمسح بعدها.
 *
 * بيشتغل لوحده من .githooks/pre-push (التفعيل مرة لكل جهاز: git config core.hooksPath .githooks).
 * بيقارن بالقيم الحقيقية في .env.local + أشكال المفاتيح المعروفة، ومبيطبعش القيمة أبدًا.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SECRET_NAME = /TOKEN|KEY|SECRET|PASSWORD/;
const SHAPES = {
  'مفتاح خاص': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  JWT: /\beyJ[\w-]{15,}\.eyJ[\w-]{15,}\.[\w-]{10,}/,
  'توكن Turso': /\beyJhbGciOiJFZERTQSI[\w-]*\.[\w-]{15,}\.[\w-]{10,}/,
  GitHub: /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{40,})/,
  'Hugging Face': /\bhf_[A-Za-z0-9]{25,}/,
  Google: /\b(AIza[\w-]{30,}|GOCSPX-[\w-]{20,})/,
  'Groq / xAI / OpenAI': /\b(gsk_[A-Za-z0-9]{30,}|xai-[A-Za-z0-9]{30,}|sk-[A-Za-z0-9_-]{32,})/,
  Cloudflare: /\bcf(ut|at|k)_[A-Za-z0-9]{30,}/,
};

function liveSecrets() {
  const found = new Map();
  for (const name of ['.env.local', '.dev.vars', 'player-worker/.dev.vars']) {
    const file = path.join(ROOT, name);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*["']?(.+?)["']?\s*$/);
      if (m && SECRET_NAME.test(m[1]) && !m[1].startsWith('NEXT_PUBLIC_') && m[2].length >= 16) found.set(m[2], m[1]);
    }
  }
  return found;
}

const git = (...args) => {
  const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(r.stderr.trim());
  return r.stdout;
};

/** السطور المضافة في كل commit هيترفع (مش الفرق النهائي بس: اللي اتضاف واتمسح بيفضل في التاريخ). */
function outgoing() {
  const refs = process.stdin.isTTY ? [] : fs.readFileSync(0, 'utf8').trim().split('\n').filter(Boolean).map(l => l.split(' '));
  const ranges = refs.filter(r => !/^0+$/.test(r[1])).map(r => (/^0+$/.test(r[3]) ? [r[1], '--not', '--remotes'] : [`${r[3]}..${r[1]}`]));
  if (!ranges.length) ranges.push(['@{upstream}..HEAD']);
  return ranges.map(r => git('log', '-p', '--unified=0', '--no-color', '--format=', ...r)).join('\n');
}

const secrets = liveSecrets();
const problems = new Set();
let file = '';
for (const line of outgoing().split('\n')) {
  if (line.startsWith('+++ ')) { file = line.slice(6); continue; }
  if (line[0] !== '+') continue;
  for (const [value, name] of secrets) if (line.includes(value)) problems.add(`${file}: قيمة ${name} الحقيقية`);
  for (const [name, shape] of Object.entries(SHAPES)) if (shape.test(line)) problems.add(`${file}: شكل ${name}`);
}
if (problems.size) {
  console.error('\n⛔ الرفع اتوقف: فيه مفتاح سري في الكود، والمستودع مفتوح للناس.\n');
  for (const p of problems) console.error(`   - ${p}`);
  console.error('\nشيل القيمة وحطها في .env.local، وعدّل الـcommit نفسه قبل ما ترفع.\n');
  process.exit(1);
}
