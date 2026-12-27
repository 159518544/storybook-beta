// Phase 59: 開発用ソースをGit管理へ追加する場合の対象一覧・容量を実測する。
// 公開リポジトリへの追加pushは行わない（判断材料の生成のみ）。
// 使い方: node scripts/source-inventory.mjs [--json]
import { readdirSync, statSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const posix = p => p.split(sep).join('/');
function walk(dir, base = ROOT) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, base));
    else if (e.isFile()) out.push({ path: posix(relative(base, p)), bytes: statSync(p).size });
  }
  return out;
}

// 追加対象（案）: 開発用ソース・テスト・ビルド/検証スクリプト・ドキュメント・
// 素材マニフェスト。素材原本・配布物・スクリーンショット・提出ZIPは含めない。
const INCLUDE_DIRS = ['src', 'tests', 'scripts', 'docs'];
const INCLUDE_FILES = ['package.json', 'README.md', '.gitignore', 'assets/asset_manifest.json'];
const files = [
  ...INCLUDE_DIRS.flatMap(d => walk(join(ROOT, d))),
  ...INCLUDE_FILES.filter(f => existsSync(join(ROOT, f)))
    .map(f => ({ path: f, bytes: statSync(join(ROOT, f)).size })),
].sort((a, b) => a.path.localeCompare(b.path));

// 認証情報らしいファイル名・内容が混入していないかの簡易確認（値は出力しない）
const suspiciousName = files.filter(f =>
  /(^|\/)(\.env|.*credential.*|.*secret.*|.*\.pem|.*\.key|id_rsa.*)$/i.test(f.path));
const suspiciousContent = [];
for (const f of files) {
  if (!/\.(js|mjs|json|md)$/.test(f.path) || f.bytes > 5_000_000) continue;
  const text = readFileSync(join(ROOT, f.path), 'utf8');
  if (/ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text))
    suspiciousContent.push(f.path);
}

const byTop = {};
for (const f of files) {
  const top = f.path.split('/')[0];
  byTop[top] ??= { files: 0, bytes: 0 };
  byTop[top].files++; byTop[top].bytes += f.bytes;
}
const total = { files: files.length, bytes: files.reduce((s, f) => s + f.bytes, 0) };
const dist = walk(join(ROOT, 'dist', 'github-pages'));
const assets = walk(join(ROOT, 'assets'));
const sourceOriginals = assets.filter(f => /\/(source|reference)\//.test(f.path));

const result = {
  generatedAt: new Date().toISOString(),
  include: { dirs: INCLUDE_DIRS, files: INCLUDE_FILES, byTop, total },
  exclude: [
    'dist/（配布ビルド生成物。mainのindex.html/dev.html/assets/が公開実体）',
    'assets/ の素材原本・実行時PNG/JPG（asset_manifest.jsonのみ追加対象）',
    'screenshots/（検証画像）',
    'results/（実測JSON。必要分のみ個別判断）',
    'index.html / dev.html（生成物。ただしmain公開用として既に存在）',
    '*.zip（提出物）',
  ],
  suspiciousName: suspiciousName.map(f => f.path),
  suspiciousContent,
  reference: {
    dist: { files: dist.length, bytes: dist.reduce((s, f) => s + f.bytes, 0) },
    assetsAll: { files: assets.length, bytes: assets.reduce((s, f) => s + f.bytes, 0) },
    assetsSourceOriginals: {
      files: sourceOriginals.length,
      bytes: sourceOriginals.reduce((s, f) => s + f.bytes, 0),
    },
  },
  files,
};
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(result, null, 2));
} else {
  const mb = n => (n / 1e6).toFixed(2) + ' MB';
  console.log('追加対象（案）:');
  for (const [k, v] of Object.entries(byTop)) console.log(`  ${k}: ${v.files} files, ${mb(v.bytes)}`);
  console.log(`  合計: ${total.files} files, ${mb(total.bytes)}`);
  console.log(`認証情報らしいファイル名: ${result.suspiciousName.length}件 / 内容: ${suspiciousContent.length}件`);
  console.log(`参考 dist: ${result.reference.dist.files} files, ${mb(result.reference.dist.bytes)}`);
  console.log(`参考 assets全体: ${result.reference.assetsAll.files} files, ${mb(result.reference.assetsAll.bytes)}（うちsource/reference原本 ${result.reference.assetsSourceOriginals.files} files, ${mb(result.reference.assetsSourceOriginals.bytes)}）`);
}
if (result.suspiciousName.length || suspiciousContent.length) process.exit(1);
