// Phase 29 魔法の国クリア表示・キャラクター描画の不具合修正（再現・回帰）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COUNTRIES } from '../src/data/growth.js';
import { characterAssetFile, assetFile } from '../src/data/assets.js';

const app = readFileSync('src/ui/app.js', 'utf8');

test('phase29: クリアタイトルは国名で切り替わりおもちゃ固定でない', () => {
  assert.ok(!app.includes("clear: '🎉 おもちゃの国を制覇！'"));
  assert.ok(app.includes('clear: `🎉 ${countryName}'));
  assert.ok(app.includes("' Hard'")); // Phase40 難易度表示
  assert.equal(COUNTRIES.find(c => c.countryId === 'magic').name, '魔法の国');
  assert.equal(COUNTRIES.find(c => c.countryId === 'toy').name, 'おもちゃの国');
  // 結果データへ国を保持する
  assert.ok(app.includes("country: run?.country || 'toy'"));
});

test('phase29: クリア立ち絵は国ごとのキャラ（魔法=天才魔法少女）', () => {
  const magic = characterAssetFile('magic-girl');
  const doll = assetFile('char.toy-doll-girl', 'smile');
  assert.ok(magic && doll && magic !== doll);
  assert.ok(app.includes("portraitFor({ leaderId: 'magic-girl'"));
  assert.ok(app.includes("img.dataset.testid = 'result-portrait'"));
  // 魔法クリア本文におもちゃ側の文面を使わない分岐がある
  assert.ok(app.includes('天才魔法少女との戦いを制し、魔法の国の冒険を終えました'));
});

test('phase29: 覚醒カットイン・リーダー解放報酬の立ち絵がキャラ別', () => {
  assert.ok(app.includes('isMagicBoss'));
  assert.ok(app.includes('覚醒した天才魔法少女'));
  assert.ok(app.includes("leaderImg.dataset.testid = 'reward-leader-portrait'"));
});

test('phase29: 統計・続き表示が国別', () => {
  assert.ok(app.includes('country-stats-${country.countryId}-${diff.difficultyId}'));
  assert.ok(!app.includes("return 'おもちゃの国・戦闘中'"));
  assert.ok(app.includes('${countryName}・戦闘中'));
});

test('phase29: 版表示', () => {
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
});
