// Phase 46 Phase 45公開後の表示整合点検（回帰）
// 世界選択詳細の報酬・衣装文言と素材マニフェスト表記が、衣装マスター
// （OUTFITS）と現行仕様に一致し、旧表記が残っていないことを検証する。
// 表示文言のみ。カード性能・報酬数値・解放条件・セーブ形式・IDは不変。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COUNTRIES, OUTFITS, isPlayableCountryDifficulty }
  from '../src/data/growth.js';
import { WORLD_SELECT_ASSETS } from '../src/data/assets.js';

const root = new URL('..', import.meta.url).pathname;
const country = id => COUNTRIES.find(c => c.countryId === id);
const outfit = id => OUTFITS.find(o => o.outfitId === id);
const pendingOf = leaderId => OUTFITS.filter(o =>
  o.leaderId === leaderId && o.unlockPending);

test('phase46: 世界選択の報酬・衣装文言に旧表記が残っていない', () => {
  for (const c of COUNTRIES) {
    const text = [c.rewards.byDifficulty, c.rewards.outfit,
      ...c.rewards.firstClear, c.rewards.cards].join('\n');
    assert.doesNotMatch(text,
      /未制作・名称未確定|Hard初回攻略報酬予定|初回固定報酬・衣装は後日|衣装は後日/,
      `${c.countryId}: ${text}`);
  }
});

test('phase46: おもちゃの国文言がHard/Expert衣装・未決定5種と一致する', () => {
  const toy = country('toy');
  // 衣装名はマスター（仮名）から導出し、文言との一致を汎用に検証する
  assert.ok(toy.rewards.outfit.includes(outfit('doll-girl-hard').name));
  assert.ok(toy.rewards.outfit.includes(outfit('doll-girl-expert').name));
  assert.match(toy.rewards.outfit, /Hard初回完全手動クリア/);
  assert.match(toy.rewards.outfit, /Expert（準備中）初回完全手動クリア/);
  assert.ok(toy.rewards.outfit.includes(
    `その他${pendingOf('doll-girl').length}種は入手方法未決定`));
  // Hard報酬2倍は維持し、衣装以外の初回固定報酬は未決定と明記（断定しない）
  assert.match(toy.rewards.byDifficulty, /Normal最終ボス報酬の2倍/);
  assert.match(toy.rewards.byDifficulty, /衣装以外の初回固定報酬は未決定/);
  assert.match(toy.rewards.byDifficulty, /Expert／Lunatic：準備中/);
  // 仕様側の前提（おもちゃHardのみ挑戦可能）も合わせて固定する
  assert.equal(isPlayableCountryDifficulty('toy', 'hard'), true);
  assert.equal(isPlayableCountryDifficulty('toy', 'expert'), false);
  assert.equal(isPlayableCountryDifficulty('toy', 'lunatic'), false);
});

test('phase46: 魔法の国文言が入手未決定8種・Hard以降準備中と一致する', () => {
  const magic = country('magic');
  assert.ok(magic.rewards.outfit.includes(
    `衣装${pendingOf('magic-girl').length}種は入手方法未決定`));
  assert.match(magic.rewards.outfit, /名称は仮名/);
  assert.match(magic.rewards.byDifficulty, /Hard以降：.*準備中/);
  assert.equal(isPlayableCountryDifficulty('magic', 'normal'), true);
  assert.equal(isPlayableCountryDifficulty('magic', 'hard'), false);
  // 入手未決定は人形5＋天才魔法少女8＝13種（Phase 44仕様）
  assert.equal(pendingOf('doll-girl').length +
    pendingOf('magic-girl').length, 13);
});

test('phase46: 素材マニフェスト表記が現行仕様と矛盾しない', () => {
  // Hard切符はおもちゃの国で使用可能。「未実装・出発不可」は旧表記
  assert.doesNotMatch(WORLD_SELECT_ASSETS['ticket.hard'].use,
    /未実装|出発不可/);
  // 魔法の国はおもちゃNormalクリアで解放される通常出発可能な国
  assert.doesNotMatch(WORLD_SELECT_ASSETS['world.magic'].use, /（未解放）/);
  assert.match(WORLD_SELECT_ASSETS['world.magic'].use,
    /おもちゃの国Normalクリアで解放/);
  // Expert/Lunaticは準備中のまま維持する（捏造しない）
  for (const id of ['ticket.expert', 'ticket.lunatic'])
    assert.match(WORLD_SELECT_ASSETS[id].use, /準備中・出発不可/);
  // asset_manifest.json 側のExpert衣装解放表記も準備中で統一する
  const manifest = readFileSync(root + 'assets/asset_manifest.json', 'utf8');
  assert.doesNotMatch(manifest, /Expert未実装/);
  assert.ok(manifest.includes(
    'おもちゃの国Expert初回完全手動クリア報酬（Expertは準備中）'));
});

test('phase46: Phase表示46・セーブキー不変', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(app.includes("const prefix = 'storybook-dev11:';"));
});
