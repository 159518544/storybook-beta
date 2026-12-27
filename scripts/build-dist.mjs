// Closed Beta 0.1 配布ビルド。
//
// 生成物:
//   dist/github-pages/                     GitHub Pages 公開用（ルートに index.html）
//   ~/workspace/your_files/storybook-beta01-ga4-github-pages.zip  公開用ZIP（中身がルート）
//   ~/workspace/your_files/storybook-beta01-ga4-source.zip        開発用ソースZIP（全体）
//   ~/workspace/your_files/storybook-beta01-ga4-source-light.zip  軽量ソースZIP（assets/ 除外）
//   results/beta01-dist.json               サイズ・SHA-256・最適化・検証の記録
//
// 方針:
//   - index.html / src/ は編集しない。index.html はそのままコピーし、
//     絶対パス参照（/assets/...）の相対化と、WebP変換した画像の参照置換だけを
//     dist 側コピーに対して行う（タイトル/バージョン表記は index.html 側の前提）。
//   - dist の assets/ には、index.html と src/ から実際に参照される画像だけを入れる。
//     source/・reference/ 配下の原本（マニフェストの source 注記にだけ現れる）と
//     未使用画像は除外する。`assets/vfx/${id}.png` のような動的テンプレートは、
//     そのフォルダ内の同拡張子ファイルへ展開して収集する（取りこぼし防止）。
//   - 大きい PNG/JPG は WebP 変換を試みる（python3+Pillow があれば使用、
//     次点 cwebp、どちらも無ければコピーのみ）。正式原本は変更せず dist 内のみ。
//     変換した場合は dist の index.html 内の参照も置換する。動的テンプレートの
//     フォルダは全ファイルを変換してテンプレート側の拡張子を置換する
//     （1件でも失敗したらそのフォルダは丸ごとコピーに戻す）。
//   - ZIP は Node 標準（zlib）だけで生成する（外部 zip コマンド不要・決定的）。
//     画像等の圧縮済み形式は無圧縮格納、テキストは deflate。
//   - 検証: dist を /repo/ サブパス相当でローカル配信し、index.html と
//     参照画像数点が 200 で取得できることを確認する。
//
// 使い方: node scripts/build-dist.mjs [--no-webp] [--webp-threshold=100000]
//         [--webp-quality=88] [--out-dir=DIR] [--allow-missing]
// 再実行可能（dist は毎回作り直し、ZIP/JSON は上書き）。
import {
  readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync,
  statSync, copyFileSync, createReadStream,
} from 'node:fs';
import { join, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { createServer } from 'node:http';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist', 'github-pages');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const a = args.find(x => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : def;
};
const NO_WEBP = args.includes('--no-webp');
const ALLOW_MISSING = args.includes('--allow-missing');
const WEBP_THRESHOLD = Number(opt('webp-threshold', '100000'));
const WEBP_QUALITY = Number(opt('webp-quality', '88'));
const OUT_DIR = resolve(opt('out-dir', join(ROOT, '..', 'your_files')));
const ZIP_NAMES = {
  githubPages: 'storybook-beta01-ga4-github-pages.zip',
  source: 'storybook-beta01-ga4-source.zip',
  sourceLight: 'storybook-beta01-ga4-source-light.zip',
};
const IMG_EXT = /\.(png|jpe?g|webp|gif|svg|avif|webm)$/i;
const posix = p => p.split(sep).join('/');

// ---------- 小道具 ----------
function walk(dir, base = dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, base));
    else if (e.isFile()) out.push(posix(relative(base, p)));
  }
  return out;
}
const sha256File = path => new Promise((res, rej) => {
  const h = createHash('sha256');
  createReadStream(path).on('data', d => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej);
});
const which = cmd => {
  const r = spawnSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};

// ---------- CRC32 / ZIP（Nodeのみ） ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const STORE_EXT = /\.(png|jpe?g|webp|gif|zip|mp3|mp4|webm|woff2?)$/i;
// entries: [{name, data?:Buffer, file?:absPath, mtime?:Date}]（name末尾/はディレクトリ）
function writeZip(outPath, entries) {
  const chunks = [], central = [];
  let offset = 0;
  for (const e of entries) {
    const isDir = e.name.endsWith('/');
    const data = isDir ? Buffer.alloc(0) : (e.data ?? readFileSync(e.file));
    const method = !isDir && !STORE_EXT.test(e.name) && data.length > 0 ? 8 : 0;
    const body = method === 8 ? deflateRawSync(data, { level: 6 }) : data;
    const crc = crc32(data);
    const d = e.mtime ?? new Date(2020, 0, 1);
    const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
    const dosDate = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const nameBuf = Buffer.from(e.name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6); // UTF-8
    local.writeUInt16LE(method, 8); local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, body);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x800, 8); cen.writeUInt16LE(method, 10);
    cen.writeUInt16LE(dosTime, 12); cen.writeUInt16LE(dosDate, 14);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(body.length, 20);
    cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(isDir ? 0x10 : 0, 38); // DOS directory attribute
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += local.length + nameBuf.length + body.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12); end.writeUInt32LE(offset, 16);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, Buffer.concat([...chunks, centralBuf, end]));
  return { entries: entries.length, files: entries.filter(e => !e.name.endsWith('/')).length };
}
// ファイル一覧（相対パス）→ ディレクトリエントリ込みのZIPエントリ
function zipEntries(relFiles, baseDir, prefix) {
  const dirs = new Set([prefix]);
  for (const f of relFiles) {
    const parts = f.split('/');
    for (let i = 1; i < parts.length; i++) dirs.add(prefix + parts.slice(0, i).join('/') + '/');
  }
  const entries = [...dirs].filter(Boolean).sort().map(name => {
    const rel = name.slice(prefix.length).replace(/\/$/, '');
    const abs = join(baseDir, rel);
    return { name, mtime: existsSync(abs) ? statSync(abs).mtime : undefined };
  });
  for (const f of [...relFiles].sort()) {
    const abs = join(baseDir, f);
    entries.push({ name: prefix + f, file: abs, mtime: statSync(abs).mtime });
  }
  return entries;
}

// ---------- 参照画像の収集 ----------
function collectReferences() {
  const scanFiles = ['index.html', 'dev.html',
    ...walk(join(ROOT, 'src'), ROOT).filter(f => /\.(js|css|html)$/.test(f))];
  const literal = new Set(), originalsOnly = new Set(), dynamic = [];
  let absoluteRefs = 0;
  const litRe = /(\.\/|\/)?(assets\/[A-Za-z0-9_.\-/]+?\.(?:png|jpe?g|webp|gif|svg|avif|mp3|webm))/gi;
  const dynRe = /assets\/([A-Za-z0-9_.\-/]+?)\/\$\{[^}]+\}\.(png|jpe?g|webp|gif|svg|avif|mp3)/gi;
  for (const f of scanFiles) {
    const text = readFileSync(join(ROOT, f), 'utf8');
    for (const m of text.matchAll(litRe)) {
      if (m[1] === '/') absoluteRefs++;
      const p = m[2];
      // source/・reference/ はマニフェストの原画注記であり実行時参照ではない
      if (/\/(source|reference)\//.test(p)) originalsOnly.add(p);
      else literal.add(p);
    }
    for (const m of text.matchAll(dynRe)) {
      const dir = `assets/${m[1]}`, ext = m[2].toLowerCase();
      if (!dynamic.some(d => d.dir === dir && d.ext === ext))
        dynamic.push({ dir, ext, template: m[0] });
    }
  }
  const dynamicFiles = new Set();
  for (const d of dynamic) {
    const abs = join(ROOT, d.dir);
    d.files = existsSync(abs)
      ? readdirSync(abs).filter(n => n.toLowerCase().endsWith('.' + d.ext))
          .map(n => `${d.dir}/${n}`).sort()
      : [];
    for (const f of d.files) dynamicFiles.add(f);
  }
  const used = new Set([...literal, ...dynamicFiles]);
  const missing = [...used].filter(p => !existsSync(join(ROOT, p))).sort();
  return { scanFiles, literal, originalsOnly, dynamic, dynamicFiles, used, missing, absoluteRefs };
}

// ---------- WebP変換ツール ----------
function probeWebpTool() {
  if (NO_WEBP) return { name: null, reason: '--no-webp 指定' };
  const python3 = which('python3');
  if (python3) {
    const r = spawnSync(python3, ['-c',
      'from PIL import Image, features; import sys; sys.exit(0 if features.check("webp") else 1)'],
      { encoding: 'utf8' });
    if (r.status === 0) return { name: 'python3+Pillow', path: python3 };
  }
  const cwebp = which('cwebp');
  if (cwebp) return { name: 'cwebp', path: cwebp };
  return { name: null, reason: 'python3+Pillow(webp) / cwebp いずれも利用不可' };
}
// jobs: [{src(abs), dst(abs)}] → 成功した dst の Set
function convertWebp(tool, jobs) {
  const ok = new Set();
  if (!tool.name || jobs.length === 0) return ok;
  for (const j of jobs) mkdirSync(dirname(j.dst), { recursive: true });
  if (tool.name === 'python3+Pillow') {
    const script = `
import json, sys
from PIL import Image
jobs = json.load(sys.stdin)
for src, dst in jobs:
    try:
        im = Image.open(src)
        if im.mode not in ('RGB', 'RGBA'):
            im = im.convert('RGBA' if 'transparency' in im.info or im.mode in ('LA', 'PA') else 'RGB')
        im.save(dst, 'WEBP', quality=${WEBP_QUALITY}, alpha_quality=100, method=4)
        print('OK\\t' + dst)
    except Exception as e:
        print('NG\\t' + dst + '\\t' + str(e))
`;
    const r = spawnSync(tool.path, ['-c', script], {
      input: JSON.stringify(jobs.map(j => [j.src, j.dst])), encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    for (const line of (r.stdout || '').split('\n'))
      if (line.startsWith('OK\t')) ok.add(line.slice(3));
    if (r.status !== 0 && ok.size === 0)
      console.warn('warn: Pillow変換プロセス失敗:', (r.stderr || '').slice(0, 500));
  } else { // cwebp
    for (const j of jobs) {
      const r = spawnSync(tool.path, ['-q', String(WEBP_QUALITY), '-alpha_q', '100', j.src, '-o', j.dst],
        { encoding: 'utf8' });
      if (r.status === 0 && existsSync(j.dst)) ok.add(j.dst);
    }
  }
  return ok;
}

// ---------- サブパス配信検証 ----------
async function verifySubpath(distDir, sampleRelPaths) {
  const mime = { '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
    '.webm': 'video/webm', '.mp3': 'audio/mpeg' };
  const server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!url.startsWith('/repo/')) { res.writeHead(404); return res.end(); }
    const rel = url.slice('/repo/'.length) || 'index.html';
    const abs = join(distDir, rel);
    if (!abs.startsWith(distDir) || !existsSync(abs) || !statSync(abs).isFile()) {
      res.writeHead(404); return res.end();
    }
    const ext = rel.slice(rel.lastIndexOf('.')).toLowerCase();
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    res.end(readFileSync(abs));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const checks = [];
  try {
    for (const rel of ['index.html', 'dev.html', ...sampleRelPaths]) {
      const url = `http://127.0.0.1:${port}/repo/${rel}`;
      const resp = await fetch(url);
      const buf = Buffer.from(await resp.arrayBuffer());
      checks.push({ path: `/repo/${rel}`, status: resp.status, bytes: buf.length });
    }
  } finally { server.close(); }
  return checks;
}

// ---------- メイン ----------
const startedAt = new Date().toISOString();
const tools = {
  node: process.version, zip: which('zip'), python3: which('python3'),
  cwebp: which('cwebp'), convert: which('convert'), magick: which('magick'),
};
const refs = collectReferences();
if (refs.missing.length && !ALLOW_MISSING) {
  console.error('参照されているが存在しない画像があります:', refs.missing);
  console.error('（--allow-missing で続行可能）');
  process.exit(1);
}
const allAssets = walk(join(ROOT, 'assets'), ROOT);
const unused = allAssets.filter(p => !refs.used.has(p));
const sizeOf = p => statSync(join(ROOT, p)).size;

// dist 作り直し（安全確認つき）
if (!DIST.endsWith(join('dist', 'github-pages'))) throw new Error('dist path check failed');
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

// --- 画像配置＋WebP最適化 ---
const webpTool = probeWebpTool();
const dynamicSet = refs.dynamicFiles;
const convertCandidates = [...refs.used].filter(p =>
  /\.(png|jpe?g)$/i.test(p) && existsSync(join(ROOT, p)) &&
  (dynamicSet.has(p) || sizeOf(p) >= WEBP_THRESHOLD));
const jobs = convertCandidates.map(p => ({
  rel: p, src: join(ROOT, p),
  dstRel: p.replace(/\.(png|jpe?g)$/i, '.webp'),
  dst: join(DIST, p.replace(/\.(png|jpe?g)$/i, '.webp')),
}));
// 変換先が既存参照と衝突するものは変換しない
const collisions = jobs.filter(j => refs.used.has(j.dstRel) && j.dstRel !== j.rel);
for (const j of collisions) console.warn('warn: WebP変換先が既存ファイルと衝突するためコピー:', j.rel);
const activeJobs = jobs.filter(j => !collisions.includes(j));
const convertedOk = convertWebp(webpTool, activeJobs);

// 動的テンプレートのフォルダは全件成功した場合のみWebP化（参照置換の一貫性）
const dynamicConvertedDirs = new Set();
for (const d of refs.dynamic) {
  const dirJobs = activeJobs.filter(j => j.rel.startsWith(d.dir + '/'));
  if (dirJobs.length && dirJobs.length === d.files.filter(f => /\.(png|jpe?g)$/i.test(f)).length
      && dirJobs.every(j => convertedOk.has(j.dst)))
    dynamicConvertedDirs.add(d.dir);
}
const finalMap = new Map(); // 元相対パス -> dist内相対パス
const optimizationFiles = [];
for (const p of [...refs.used].sort()) {
  if (!existsSync(join(ROOT, p))) continue;
  const job = activeJobs.find(j => j.rel === p);
  let useWebp = false;
  if (job && convertedOk.has(job.dst)) {
    const before = sizeOf(p), after = statSync(job.dst).size;
    if (dynamicSet.has(p)) useWebp = dynamicConvertedDirs.has(p.slice(0, p.lastIndexOf('/')));
    else useWebp = after < before; // 小さくならない変換は採用しない
    if (useWebp) optimizationFiles.push({ from: p, to: job.dstRel, before, after });
    else rmSync(job.dst, { force: true });
  }
  const dstRel = useWebp ? job.dstRel : p;
  finalMap.set(p, dstRel);
  if (!useWebp) {
    mkdirSync(dirname(join(DIST, p)), { recursive: true });
    copyFileSync(join(ROOT, p), join(DIST, p));
  }
}

// --- index.html / dev.html（コピー＋最小限の参照置換のみ、素材共通） ---
// Phase 13: 通常版と検証版を同時更新する。通常版に検証ロジックは含めずリンクのみ。
let absoluteRewritten = 0, refReplacements = 0;
function distHtml(name) {
  let html = readFileSync(join(ROOT, name), 'utf8');
  html = html.replace(/(["'`(=])\/assets\//g, (_, pre) => { absoluteRewritten++; return `${pre}assets/`; });
  // Phase 59: 動的テンプレート対象フォルダ内のファイルでも、マニフェスト等の
  // リテラル参照（assets/units/toy_u08.png 等）は個別に置換する。従来は
  // dynamicSet のファイルを一律スキップしていたため、配布側にWebPしかない
  // 247種類のリテラル参照がPNGのまま残り、読込エラー後の代替読み込みが
  // 毎回発生していた。
  for (const f of optimizationFiles) {
    const parts = html.split(f.from);
    refReplacements += parts.length - 1;
    html = parts.join(f.to);
  }
  for (const d of refs.dynamic) {
    if (!dynamicConvertedDirs.has(d.dir)) continue;
    const re = new RegExp(
      `(assets/${d.dir.slice('assets/'.length).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/\\$\\{[^}]+\\})\\.${d.ext}`, 'g');
    html = html.replace(re, (_, pre) => { refReplacements++; return `${pre}.webp`; });
  }
  // Phase 59: 接頭辞・接尾辞付きテンプレート（assets/magic-circles/circle_${id}_v1.png 等）も
  // 配布フォルダ内の実ファイルに合わせて置換する。対象パターンに一致する
  // PNG/JPGが配布側に残っておらずWebPのみ存在する場合に限る。
  html = html.replace(
    /(assets\/([A-Za-z0-9_.\-/]+?)\/)([A-Za-z0-9_.\-]*)\$\{[^}]+\}([A-Za-z0-9_.\-]*)\.(png|jpe?g)/gi,
    (whole, dirPart, dir, prefix, suffix, ext) => {
      const absDir = join(DIST, 'assets', dir);
      if (!existsSync(absDir)) return whole;
      const names = readdirSync(absDir);
      const match = (e) => names.filter(n =>
        n.startsWith(prefix) && n.endsWith(`${suffix}.${e}`));
      if (match(ext.toLowerCase()).length === 0 && match('webp').length > 0) {
        refReplacements++;
        return `${dirPart}${prefix}\${${whole.match(/\$\{([^}]+)\}/)[1]}}${suffix}.webp`;
      }
      return whole;
    });
  // 公開配布ではデバッグを無効化する
  html = html.replace('<script>',
    '<script>window.__STORYBOOK_PUBLIC__=true;</script><script>', 1);
  return html;
}
const htmlOriginalBytes = Buffer.byteLength(readFileSync(join(ROOT, 'index.html'), 'utf8'));
const html = distHtml('index.html');
writeFileSync(join(DIST, 'index.html'), html);
const devHtml = distHtml('dev.html');
writeFileSync(join(DIST, 'dev.html'), devHtml);
writeFileSync(join(DIST, '.nojekyll'), ''); // GitHub Pages で Jekyll 処理を避ける

// Phase 59: 配布HTMLの参照先と配布実ファイルの拡張子一致を検証する。
// source/・reference/ はマニフェストの原画注記であり実行時参照ではないため除外。
// 代替読み込み（エラー後に別拡張子を試す）が必要な参照が残っていたら失敗させる。
function verifyDistReferences() {
  const literal = new Set(), templates = new Set();
  for (const text of [html, devHtml]) {
    for (const m of text.matchAll(/assets\/[A-Za-z0-9_.\-/]+?\.(?:png|jpe?g|webp|gif|svg|avif|mp3|webm)/gi)) {
      if (!/\/(source|reference)\//.test(m[0])) literal.add(m[0]);
    }
    for (const m of text.matchAll(/assets\/[A-Za-z0-9_.\-/]+?\/[A-Za-z0-9_.\-]*\$\{[^}]+\}[A-Za-z0-9_.\-]*\.(?:png|jpe?g|webp|gif|svg|avif|mp3)/gi))
      templates.add(m[0]);
  }
  const missing = [...literal].filter(p => !existsSync(join(DIST, p))).sort();
  const fallbackNeeded = missing.filter(p =>
    /\.(png|webp)$/i.test(p) && existsSync(join(DIST,
      p.replace(/\.(png|webp)$/i, m => m.toLowerCase() === '.png' ? '.webp' : '.png'))));
  const templateMissing = [...templates].filter(t => {
    const m = t.match(/^assets\/([A-Za-z0-9_.\-/]+?)\/([A-Za-z0-9_.\-]*)\$\{[^}]+\}([A-Za-z0-9_.\-]*)\.([a-z0-9]+)$/i);
    if (!m) return true;
    const absDir = join(DIST, 'assets', m[1]);
    if (!existsSync(absDir)) return true;
    return !readdirSync(absDir).some(n =>
      n.startsWith(m[2]) && n.endsWith(`${m[3]}.${m[4].toLowerCase()}`));
  }).sort();
  return {
    literalRefs: literal.size, missing, fallbackNeeded,
    templateRefs: templates.size, templateMissing,
  };
}
const distRefCheck = verifyDistReferences();
console.log(`dist reference check: literal ${distRefCheck.literalRefs}, missing ${distRefCheck.missing.length}, fallback-needed ${distRefCheck.fallbackNeeded.length}, templates ${distRefCheck.templateRefs}, template-missing ${distRefCheck.templateMissing.length}`);
if ((distRefCheck.missing.length || distRefCheck.templateMissing.length) && !ALLOW_MISSING) {
  console.error('配布HTMLの参照先が配布実ファイルと一致しません:',
    [...distRefCheck.missing, ...distRefCheck.templateMissing].slice(0, 30));
  process.exit(1);
}

const distFiles = walk(DIST, DIST);
const distBytes = distFiles.reduce((s, f) => s + statSync(join(DIST, f)).size, 0);

// --- ZIP生成 ---
mkdirSync(OUT_DIR, { recursive: true });
const zips = {};
async function makeZip(key, entries, note) {
  const path = join(OUT_DIR, ZIP_NAMES[key]);
  const info = writeZip(path, entries);
  zips[key] = { path, note, ...info, bytes: statSync(path).size, sha256: await sha256File(path) };
  console.log(`${ZIP_NAMES[key]}: ${info.entries} entries, ${zips[key].bytes} bytes`);
}
// 公開用: dist/github-pages の中身（ルートに index.html）。再現性のため日時は固定。
await makeZip('githubPages',
  zipEntries(distFiles, DIST, '').map(e => ({ ...e, mtime: new Date(2020, 0, 1) })),
  'dist/github-pages の中身（ルートに index.html）');
// ソース系: ルートフォルダ storybook-museb-beta01-ga4/ で包む（従来Phase ZIPの慣習）
const EXCLUDE_TOP = new Set(['dist', 'screenshots', 'space', 'node_modules', '.git']);
const sourceFiles = walk(ROOT, ROOT).filter(f =>
  !EXCLUDE_TOP.has(f.split('/')[0]) && f !== 'results/beta01-dist.json');
await makeZip('source', zipEntries(sourceFiles, ROOT, 'storybook-museb-beta01-ga4/'),
  '全体（dist/screenshots/space/node_modules/results/beta01-dist.json 除外）');
const lightFiles = sourceFiles.filter(f => !f.startsWith('assets/'));
await makeZip('sourceLight', zipEntries(lightFiles, ROOT, 'storybook-museb-beta01-ga4/'),
  'assets/ 除外（src/scripts/tests/docs/index.html/package.json/README/results 等）');

// --- 検証（サブパス /repo/ 相当） ---
const sampleImages = [...finalMap.values()].sort()
  .filter((_, i, a) => i === 0 || i === Math.floor(a.length / 2) || i === a.length - 1);
const largest = [...finalMap.values()]
  .sort((a, b) => statSync(join(DIST, b)).size - statSync(join(DIST, a)).size)[0];
const checks = await verifySubpath(DIST, [...new Set([...sampleImages, largest])]);
for (const c of checks) console.log(`verify ${c.path} -> ${c.status} (${c.bytes} bytes)`);
const verifyOk = checks.every(c => c.status === 200 && c.bytes > 0);

// --- 記録 ---
const optBefore = optimizationFiles.reduce((s, f) => s + f.before, 0);
const optAfter = optimizationFiles.reduce((s, f) => s + f.after, 0);
const result = {
  generatedAt: startedAt,
  root: ROOT,
  tools,
  webp: {
    tool: webpTool.name, unavailableReason: webpTool.reason ?? null,
    thresholdBytes: WEBP_THRESHOLD, quality: WEBP_QUALITY,
    note: 'しきい値以上のPNG/JPG（動的テンプレートのフォルダは全件）をWebP化し、'
      + '小さくならないものはコピーに戻す。原本は変更せずdist内のみ。'
      + 'マニフェスト内sha256は原本PNGに対する値のまま（distのWebPとは一致しない）。',
  },
  references: {
    scannedFiles: refs.scanFiles.length,
    literalImages: refs.literal.size,
    dynamicPatterns: refs.dynamic.map(d => ({
      template: d.template, files: d.files.length, webpConverted: dynamicConvertedDirs.has(d.dir),
    })),
    usedImages: refs.used.size,
    usedBytes: [...refs.used].filter(p => existsSync(join(ROOT, p)))
      .reduce((s, p) => s + sizeOf(p), 0),
    originalsOnlyRefs: [...refs.originalsOnly].sort(),
    missing: refs.missing,
    absoluteAssetRefs: refs.absoluteRefs,
    absoluteRefsRewrittenInDist: absoluteRewritten,
    webpRefReplacementsInDistIndex: refReplacements,
    distVerification: distRefCheck,
  },
  assets: {
    totalFiles: allAssets.length,
    totalBytes: allAssets.reduce((s, p) => s + sizeOf(p), 0),
    unusedFiles: unused.length,
    unusedBytes: unused.reduce((s, p) => s + sizeOf(p), 0),
    unused: unused.map(p => ({
      path: p, bytes: sizeOf(p),
      category: /\/(source|reference)\//.test(p) ? 'source/reference原本'
        : IMG_EXT.test(p) ? '未使用画像' : '非画像（マニフェスト等）',
    })),
  },
  optimization: {
    convertedFiles: optimizationFiles.length,
    beforeBytes: optBefore, afterBytes: optAfter,
    savedBytes: optBefore - optAfter,
    savedRatio: optBefore ? +(1 - optAfter / optBefore).toFixed(4) : 0,
    files: optimizationFiles,
  },
  dist: {
    path: DIST, files: distFiles.length, totalBytes: distBytes,
    indexHtmlBytes: Buffer.byteLength(html), indexHtmlOriginalBytes: htmlOriginalBytes,
    devHtmlBytes: Buffer.byteLength(devHtml),
  },
  zips,
  verification: { subpath: '/repo/', ok: verifyOk, checks },
};
mkdirSync(join(ROOT, 'results'), { recursive: true });
writeFileSync(join(ROOT, 'results', 'beta01-dist.json'),
  JSON.stringify(result, null, 2) + '\n');

console.log(`dist: ${distFiles.length} files, ${distBytes} bytes -> ${DIST}`);
console.log(`used images: ${refs.used.size} (literal ${refs.literal.size} + dynamic ${refs.dynamicFiles.size}), unused excluded: ${unused.length}`);
console.log(`webp: ${optimizationFiles.length} files, ${optBefore} -> ${optAfter} bytes (tool: ${webpTool.name ?? 'none'})`);
console.log('results/beta01-dist.json written');
if (!verifyOk) { console.error('verification failed'); process.exit(1); }
