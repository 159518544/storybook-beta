// src/ のESモジュールを依存順に連結し、CSSと共に index.html へインライン化する。
// これにより file:// でも単体起動できる（外部ネットワーク不要）。
// 画像はインライン化せず assets/ 相対パスで参照する（index.html と assets/ を
// 同じフォルダに置くこと。単体index.htmlでも相対参照は壊れない）。
//
// 連結方式: 各モジュールを関数スコープで包み、export を共通レジストリへ登録、
// 後続モジュールはレジストリから必要な名前を取り出す。これによりモジュール間で
// 非exportの同名ヘルパ（fx 等）が衝突しない。
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const files = [
  'src/engine/rng.js',
  'src/data/cards.js',
  'src/data/growth.js',
  'src/data/deck-synergy.js',
  'src/data/constellation.js',
  'src/data/enemies.js',
  'src/data/magic-route.js', // Phase 24
  'src/data/moonshadow-route.js', // Phase 48
  'src/data/run-masters.js',
  'src/data/assets.js',
  'src/data/library.js',
  'src/data/rest-room.js',
  'src/data/quest-masters.js',
  'src/data/gacha-masters.js',
  'src/data/ticket-office.js',
  'src/data/skip-masters.js',
  'src/data/auto-masters.js',
  'src/data/animation-defs.js',
  'src/data/affection-masters.js',
  'src/data/story-masters.js',
  'src/engine/engine.js',
  'src/run/affection.js',
  'src/run/quest.js',
  'src/run/story.js',
  'src/run/tutorial.js',
  'src/run/difficulty.js', // Phase 39
  'src/run/run.js',
  'src/run/deck-builder.js',
  'src/run/deck-code.js',
  'src/run/skip.js',
  'src/ai/rule-agent.js',
  'src/auto/policy.js',
  'src/ui/animation-manager.js',
  'src/ui/station-fx.js',
  'src/ui/world-select.js',
  'src/ui/constellation-map.js',
  'src/ui/workshop.js',
  'src/ui/library.js',
  'src/ui/deck-room.js',
  'src/ui/card-text.js',
  'src/ui/rest-room.js',
  'src/ui/keyboard-nav.js',
  'src/ui/gacha-book.js', // Phase 47
  'src/session/save-store.js',
  'src/session/analytics.js',
  'src/session/audio.js',
  'src/session/save-machine.js',
  'src/session/commit.js',
  'src/ui/app.js',
];

function transformModule(src, providedNames) {
  const exportsMap = new Map(); // 公開名 -> ローカル名
  const aliases = new Map();    // import別名 -> 元の名前
  const imported = new Map();   // importしたローカル名 -> 元の名前
  // import 文を除去し、import名と別名（a as b）を記録
  src = src.replace(/^[ \t]*import[\s\S]*?from\s+'[^']+';?[ \t]*$/gm, stmt => {
    const brace = stmt.match(/\{([\s\S]*?)\}/);
    if (brace) for (const part of brace[1].split(',')) {
      const m = part.trim().match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/);
      if (m) { imported.set(m[2] || m[1], m[1]); if (m[2]) aliases.set(m[2], m[1]); }
    }
    return '';
  });
  src = src.replace(/^[ \t]*import\s+'[^']+';?[ \t]*$/gm, '');
  // export { a, b as c };
  src = src.replace(/^[ \t]*export\s*\{([^}]*)\};?[ \t]*$/gm, (_, inner) => {
    for (const part of inner.split(',')) {
      const m = part.trim().match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/);
      if (m) exportsMap.set(m[2] || m[1], m[1]);
    }
    return '';
  });
  // export const/function/class/async function/let/var 名前
  src = src.replace(/^export\s+(?=(?:async\s+)?(?:const|let|var|function|class)\s+([\w$]+))/gm,
    (_, name) => { exportsMap.set(name, name); return ''; });
  // export default は未使用前提。あれば default として公開する
  if (/^export\s+default\s+/m.test(src)) {
    src = src.replace(/^export\s+default\s+/m, 'const __defaultExport = ');
    exportsMap.set('default', '__defaultExport');
  }
  // このモジュール自身が宣言するトップレベル名（取り出し対象から除外）
  const declared = new Set();
  for (const m of src.matchAll(/^(?:async\s+)?(?:const|let|var|function|class)\s+([\w$]+)/gm))
    declared.add(m[1]);
  for (const m of src.matchAll(/^(?:const|let|var)\s*\{([^}]*)\}/gm))
    for (const part of m[1].split(',')) {
      const name = part.split(':').pop().split('=')[0].trim();
      if (/^[\w$]+$/.test(name)) declared.add(name);
    }
  const prelude = [];
  // import名はレジストリから取り出す（未着モジュールの名前は undefined になり、
  // ReferenceErrorで全体が落ちない。UI側は未定義を防御的に扱う）
  for (const [local, orig] of imported)
    if (!declared.has(local))
      prelude.push(`const ${local} = __sb_exports[${JSON.stringify(orig)}];`);
  const take = [...providedNames].filter(n =>
    !declared.has(n) && !imported.has(n) && n !== 'default');
  if (take.length) prelude.push(`const { ${take.join(', ')} } = __sb_exports;`);
  const ret = [...exportsMap.entries()]
    .map(([pub, local]) => pub === local ? pub : `${JSON.stringify(pub)}: ${local}`)
    .join(', ');
  return { code: `${prelude.join('\n')}\n${src}\nreturn { ${ret} };`,
           exported: [...exportsMap.keys()] };
}

// Phase 11/13: 開発ビルド分離。通常版 index.html と検証版 dev.html を同時生成する。
// 公開ビルド（index.html）からは __DEV_ONLY__ マーカー間と src/dev/ を除去し、
// 検証版へのリンクのみ残す。--dev は互換のため dev.html のみ再生成する。
function buildHtml(devBuild) {
  const buildFiles = devBuild ? [...files, 'src/dev/dev-core.js', 'src/dev/dev-panel.js'] : files;
  const provided = new Set();
  let js = 'const __sb_exports = {};\n';
  for (const f of buildFiles) {
    if (!existsSync(root + f)) {
      console.warn(`warn: ${f} がまだありません（並行実装中）。連結をスキップします。`);
      continue;
    }
    let src = readFileSync(root + f, 'utf8');
    if (!devBuild)
      src = src.replace(/\/\*__DEV_ONLY_START__\*\/[\s\S]*?\/\*__DEV_ONLY_END__\*\//g, '');
    const { code, exported } = transformModule(src, provided);
    js += `\n// ===== ${f} =====\nObject.assign(__sb_exports, (() => {\n${code}\n})());\n`;
    for (const name of exported) provided.add(name);
  }
  js = js.replaceAll('</script', '<\\/script');
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  return `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>境界列車と幻想の絵本 Closed Beta 0.2${devBuild ? '（開発者用検証）' : ''}</title><style>${css}</style></head>
<body><div id="app">
<header><div><h1>🚂 境界列車と幻想の絵本</h1>
<div class="sub">Closed Beta 0.2「おもちゃの国」— 矢印キー／Enter／Esc／Q・Eで全画面操作可能</div></div></header>
<p class="sub">遊び方：境界駅でリーダー・法則・デッキを整えて出発 → マップでマスを選択 → 戦闘・イベント・宝箱・休憩を越えて中ボスと最終ボスへ。防壁がいる間は防壁を先に攻撃します。</p>
<div id="message"></div><main id="game"></main>
</div>${devBuild ? '<script>window.__STORYBOOK_DEV__=true;</script>' : ''}<script>${js}<\/script></body></html>`;
}
for (const asset of ['assets/characters/toy_doll_girl_approved.png', 'assets/characters/toy_doll_girl_v2.png', 'assets/characters/traveler_v1.png', 'assets/toy-country-bg.webp', 'assets/backgrounds/toy_kingdom_popup_book_battle_v2.png', 'assets/enemies/lost_paper_soldier_v1.png', 'assets/enemies/plush_bear_soldier_v1.png'])
  if (!existsSync(root + asset)) console.warn(`warn: ${asset} がありません（画像は非表示になります）`);
const indexHtml = buildHtml(false);
const devHtml = buildHtml(true);
if (process.argv.includes('--check')) {
  for (const [name, html] of [['index.html', indexHtml], ['dev.html', devHtml]]) {
    const current = readFileSync(root + name, 'utf8');
    if (current !== html) { console.error(`${name} is stale: run node scripts/build.mjs`); process.exit(1); }
  }
  console.log('build check ok:', indexHtml.length, devHtml.length, 'bytes');
} else if (process.argv.includes('--dev')) {
  writeFileSync(root + 'dev.html', devHtml);
  console.log('built dev.html (developer build)', devHtml.length, 'bytes');
} else {
  writeFileSync(root + 'index.html', indexHtml);
  writeFileSync(root + 'dev.html', devHtml);
  console.log('built index.html', indexHtml.length, 'bytes');
  console.log('built dev.html (developer build)', devHtml.length, 'bytes');
}
