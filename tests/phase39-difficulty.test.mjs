// Phase 39 難易度選択UI・新難易度出現演出
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  createProfile, serializeProfile, deserializeProfile,
  difficultyStatus, visibleDifficultyIds, initialTicketWindow,
  selectDifficulty, moveTicketWindow, recordDifficultyFirstClear,
  consumePendingDifficultyFx, pendingDifficultyFx,
  ensureDifficultyProgress,
} from '../src/run/run.js';
import { DIFFICULTIES, COUNTRIES } from '../src/data/growth.js';
import { WORLD_SELECT_ASSETS } from '../src/data/assets.js';
import { commitTransaction } from '../src/session/commit.js';

const root = new URL('..', import.meta.url).pathname;
const clear = (p, country, diff, n = 1) => {
  p.countryProgress[country][diff].clears = n;
  p.countryProgress[country][diff].firstClear = n >= 1;
  ensureDifficultyProgress(p);
};

test('phase39/40: 難易度4種・おもちゃHardのみ実装（ボス直接対決1戦）', () => {
  assert.deepEqual(DIFFICULTIES.map(d => d.difficultyId),
    ['normal', 'hard', 'expert', 'lunatic']);
  assert.equal(DIFFICULTIES[0].playable, true);
  assert.equal(DIFFICULTIES[1].playable, true);
  assert.deepEqual(DIFFICULTIES[1].playableCountries, ['toy']);
  for (const d of DIFFICULTIES.slice(2)) {
    assert.equal(d.playable, false, `${d.difficultyId} は準備中`);
    assert.match(d.description, /準備中/);
  }
  for (const d of DIFFICULTIES.slice(1)) {
    assert.equal(d.mode, 'boss');
    assert.match(d.description, /直接対決1戦/);
  }
  for (const c of COUNTRIES)
    assert.deepEqual(c.difficulties,
      ['normal', 'hard', 'expert', 'lunatic']);
});

test('phase39: 初期表示はNormal・Hardのみ、出現と解放は分離', () => {
  const p = createProfile();
  assert.deepEqual(visibleDifficultyIds(p, 'toy'), ['normal', 'hard']);
  assert.equal(difficultyStatus(p, 'toy', 'normal').state, 'challengeable');
  // Hardは出現しているがNormal未クリアでは未解放
  assert.equal(difficultyStatus(p, 'toy', 'hard').appeared, true);
  assert.equal(difficultyStatus(p, 'toy', 'hard').state, 'locked');
  assert.equal(difficultyStatus(p, 'toy', 'expert').state, 'hidden');
  assert.equal(difficultyStatus(p, 'toy', 'lunatic').state, 'hidden');
  clear(p, 'toy', 'normal');
  // NormalクリアでおもちゃHard解放・出発可能、Expertは未出現
  assert.equal(difficultyStatus(p, 'toy', 'hard').state, 'challengeable');
  assert.equal(difficultyStatus(p, 'toy', 'hard').canDepart, true);
  assert.equal(difficultyStatus(p, 'toy', 'expert').appeared, false);
  // 国ごとに個別管理（魔法は未解放のまま）
  assert.equal(difficultyStatus(p, 'magic', 'hard').state, 'locked');
});

test('phase39: 攻略状況ごとの初期表示（2枚窓）', () => {
  const p = createProfile();
  assert.deepEqual(initialTicketWindow(p, 'toy').window, ['normal', 'hard']);
  clear(p, 'toy', 'normal');
  assert.deepEqual(initialTicketWindow(p, 'toy').window, ['normal', 'hard']);
  clear(p, 'toy', 'hard');
  assert.deepEqual(visibleDifficultyIds(p, 'toy'),
    ['normal', 'hard', 'expert']);
  assert.deepEqual(initialTicketWindow(p, 'toy').window, ['hard', 'expert']);
  clear(p, 'toy', 'expert');
  assert.deepEqual(initialTicketWindow(p, 'toy').window,
    ['expert', 'lunatic']);
  clear(p, 'toy', 'lunatic');
  selectDifficulty(p, 'toy', 'hard');
  const init = initialTicketWindow(p, 'toy');
  assert.equal(init.selected, 'hard'); // Lunaticクリア後は前回選択維持
  assert.ok(init.window.includes('hard'));
  assert.equal(init.window.length, 2);
});

test('phase39: 選択・窓移動は国ごとに保持され未出現は選択不可', () => {
  const p = createProfile();
  clear(p, 'toy', 'normal'); clear(p, 'toy', 'hard');
  clear(p, 'toy', 'expert');
  assert.equal(selectDifficulty(p, 'toy', 'lunatic'), true);
  assert.equal(p.difficultyProgress.toy.selected, 'lunatic');
  assert.equal(p.difficultyProgress.magic.selected, 'normal');
  const p2 = createProfile();
  assert.equal(selectDifficulty(p2, 'toy', 'expert'), false);
  assert.equal(moveTicketWindow(p, 'toy', -1), true);
  assert.equal(moveTicketWindow(p, 'toy', -1), true);
  assert.equal(moveTicketWindow(p, 'toy', -1), false); // 左端
});

test('phase39: 初回クリアで次難易度出現pending、二重実行防止', () => {
  const p = createProfile();
  clear(p, 'toy', 'normal');
  // Normal初回クリアでは出現イベントなし（Hardは初期出現）
  assert.equal(recordDifficultyFirstClear(p, 'toy', 'normal', 'proc-n'), null);
  clear(p, 'toy', 'hard');
  const ev = recordDifficultyFirstClear(p, 'toy', 'hard', 'proc-h');
  assert.equal(ev.difficultyId, 'expert');
  assert.equal(pendingDifficultyFx(p, 'toy').difficultyId, 'expert');
  assert.equal(difficultyStatus(p, 'toy', 'expert').isNew, true);
  // 同一・別processIdでも二重に積まない
  assert.equal(recordDifficultyFirstClear(p, 'toy', 'hard', 'proc-h'), null);
  assert.equal(recordDifficultyFirstClear(p, 'toy', 'hard', 'proc-h2'), null);
  // 消費は1回だけ
  assert.equal(consumePendingDifficultyFx(p, 'toy', 'wrong'), false);
  assert.equal(consumePendingDifficultyFx(p, 'toy', 'proc-h'), true);
  assert.equal(consumePendingDifficultyFx(p, 'toy', 'proc-h'), false);
  assert.equal(pendingDifficultyFx(p, 'toy'), null);
  // 視聴済みは再出現しない
  assert.equal(recordDifficultyFirstClear(p, 'toy', 'hard', 'proc-h3'), null);
});

test('phase39: 保存失敗時は出現pendingを残さず演出しない（変更復元型）', () => {
  const p = createProfile();
  clear(p, 'toy', 'normal'); clear(p, 'toy', 'hard');
  let fxPlayed = false;
  const before = structuredClone(p);
  const res = commitTransaction('phase39-save-fail-test', {
    kind: 'restore',
    processId: 'phase39-save-fail-1',
    snapshot: () => structuredClone(p),
    apply: () => recordDifficultyFirstClear(p, 'toy', 'hard', 'proc-fail'),
    save: () => { throw new Error('quota'); },
    restore: (snap) => {
      for (const k of Object.keys(p)) delete p[k];
      Object.assign(p, structuredClone(snap));
    },
    onCommit: () => { fxPlayed = true; },
  });
  assert.equal(res.ok, false);
  assert.equal(fxPlayed, false);
  assert.equal(pendingDifficultyFx(p, 'toy'), null);
  assert.deepEqual(p.difficultyProgress, before.difficultyProgress);
});

test('phase39: セーブ互換（旧セーブ補完・往復・改変拒否）', () => {
  const p = createProfile();
  clear(p, 'toy', 'normal');
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl'))
    p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play'))
    p.unlockedLaws.push('endless-play');
  const json = serializeProfile(p);
  const restored = deserializeProfile(json);
  assert.deepEqual(visibleDifficultyIds(restored, 'toy'), ['normal', 'hard']);
  assert.equal(difficultyStatus(restored, 'toy', 'hard').state, 'challengeable');
  // 旧セーブ（difficultyProgress・expert/lunatic統計なし）から補完
  const legacy = JSON.parse(json);
  delete legacy.difficultyProgress;
  for (const cid of ['toy', 'magic']) {
    delete legacy.countryProgress[cid].expert;
    delete legacy.countryProgress[cid].lunatic;
  }
  const migrated = deserializeProfile(JSON.stringify(legacy));
  assert.ok(migrated.difficultyProgress.toy);
  assert.equal(migrated.countryProgress.toy.expert.clears, 0);
  // 改変: 未実装難易度のクリア記録・出現状態の捏造は拒否
  const tampered = JSON.parse(json);
  tampered.countryProgress.toy.hard.clears = 1;
  tampered.countryProgress.toy.hard.firstClear = true;
  assert.throws(() => deserializeProfile(JSON.stringify(tampered)));
  const tampered2 = JSON.parse(json);
  tampered2.difficultyProgress.toy.appeared.expert = true;
  assert.throws(() => deserializeProfile(JSON.stringify(tampered2)));
});

test('phase39: 切符素材が登録され実ファイルとハッシュ一致', () => {
  for (const id of ['ticket.expert', 'ticket.lunatic']) {
    const asset = WORLD_SELECT_ASSETS[id];
    assert.ok(asset, id);
    assert.equal(asset.status, 'provisional');
    assert.ok(existsSync(root + asset.file), asset.file);
    const sha = createHash('sha256')
      .update(readFileSync(root + asset.file)).digest('hex');
    assert.equal(sha, asset.sha256);
  }
  const manifest = JSON.parse(
    readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  assert.ok(manifest.phase39_difficulty_tickets_20261225);
});

test('phase39/40: UI文字列（Phase 40・出現演出・準備中）', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(app.includes('新たな難易度が出現しました'));
  assert.ok(app.includes('difficulty-prev'));
  assert.ok(app.includes('ticket-carousel'));
  assert.ok(css.includes('ticket-glow-expert'));
  assert.ok(css.includes('ticket-glow-lunatic'));
  assert.ok(css.includes('prefers-reduced-motion'));
});
