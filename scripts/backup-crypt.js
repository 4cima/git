#!/usr/bin/env node
'use strict';
/**
 * تشفير النسخ الاحتياطية: المستودع مفتوح، وأي حد يقدر ينزّل ملفات الـArtifacts.
 *
 *   node scripts/backup-crypt.js keygen <مكان المفتاح الخاص>   مرة واحدة من جهاز إسلام
 *   node scripts/backup-crypt.js encrypt <فولدر>               كل *.json.gz ← *.json.gz.enc (وبيمسح الأصل)
 *   node scripts/backup-crypt.js decrypt <فولدر> <المفتاح الخاص>  كل *.enc ← الملف الأصلي
 *
 * المفتاح العام (scripts/backup-public.pem) بيقفل بس، فوجوده في المستودع آمن.
 * اللي بيفتح هو المفتاح الخاص، ومكانه بره المستودع.
 *
 * شكل الملف: "4CB1" | مفتاح AES مقفول بـRSA (512 بايت) | IV (12) | البيانات | بصمة GCM (16)
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');

const PUBLIC_KEY = path.join(__dirname, 'backup-public.pem');
const MAGIC = Buffer.from('4CB1');
const WRAPPED = 512;
const HEAD = MAGIC.length + WRAPPED + 12;
const TAG = 16;
const oaep = key => ({ key, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' });

function keygen(privatePath) {
  if (!privatePath) throw new Error('اكتب مكان حفظ المفتاح الخاص');
  const inside = path.relative(path.join(__dirname, '..'), path.resolve(privatePath));
  if (!inside.startsWith('..') && !path.isAbsolute(inside)) throw new Error('المفتاح الخاص لازم يكون بره فولدر المشروع');
  // مفتاح جديد = النسخ القديمة تفضل محتاجة المفتاح القديم
  if (fs.existsSync(privatePath) || fs.existsSync(PUBLIC_KEY)) throw new Error('فيه مفتاح موجود بالفعل');
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 4096,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  fs.mkdirSync(path.dirname(privatePath), { recursive: true });
  fs.writeFileSync(privatePath, privateKey, { mode: 0o600, flag: 'wx' });
  fs.writeFileSync(PUBLIC_KEY, publicKey);
  console.log(`✅ المفتاح الخاص: ${privatePath}`);
}

async function encryptFile(file) {
  const key = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const out = fs.createWriteStream(`${file}.enc`);
  out.write(Buffer.concat([MAGIC, crypto.publicEncrypt(oaep(fs.readFileSync(PUBLIC_KEY)), key), iv]));
  await pipeline(fs.createReadStream(file), cipher, out, { end: false });
  await new Promise((done, fail) => out.on('error', fail).end(cipher.getAuthTag(), done));
  if (fs.statSync(`${file}.enc`).size !== fs.statSync(file).size + HEAD + TAG) throw new Error(`${file}: ملف التشفير ناقص`);
  fs.rmSync(file);
}

async function decryptFile(file, privateKey) {
  const { size } = fs.statSync(file);
  const fd = fs.openSync(file, 'r');
  const head = Buffer.alloc(HEAD);
  const tag = Buffer.alloc(TAG);
  fs.readSync(fd, head, 0, HEAD, 0);
  fs.readSync(fd, tag, 0, TAG, size - TAG);
  fs.closeSync(fd);
  if (!head.subarray(0, 4).equals(MAGIC)) throw new Error(`${file}: مش ملف نسخة احتياطية مشفّرة`);
  const key = crypto.privateDecrypt(oaep(privateKey), head.subarray(4, 4 + WRAPPED));
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, head.subarray(4 + WRAPPED)).setAuthTag(tag);
  const target = file.replace(/\.enc$/, '');
  try {
    await pipeline(fs.createReadStream(file, { start: HEAD, end: size - TAG - 1 }), decipher, fs.createWriteStream(target));
  } catch (e) {
    fs.rmSync(target, { force: true }); // بصمة غلط = ملف تالف أو متلاعب فيه: مايتسابش نصه
    throw e;
  }
}

const filesIn = (dir, ending) => fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, String(f))).filter(f => f.endsWith(ending));

async function main() {
  const [command, target, keyPath] = process.argv.slice(2);
  if (command === 'keygen') return keygen(target);
  if (!target || !['encrypt', 'decrypt'].includes(command)) throw new Error('الاستخدام: keygen | encrypt <فولدر> | decrypt <فولدر> <المفتاح الخاص>');
  const files = filesIn(target, command === 'encrypt' ? '.json.gz' : '.enc');
  if (!files.length) throw new Error(`مفيش ملفات في ${target}`);
  const privateKey = command === 'decrypt' ? fs.readFileSync(keyPath) : null;
  for (const f of files) {
    if (command === 'encrypt') await encryptFile(f); else await decryptFile(f, privateKey);
    console.log(`✅ ${path.basename(f)}`);
  }
}

main().catch(e => { console.error('❌', e.message); process.exit(1); });
