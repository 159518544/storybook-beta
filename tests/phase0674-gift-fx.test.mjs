// Phase 06.7.4 贈り物送信時エフェクト削除
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');

test('贈り物送信は fx_affection を抑制する', () => {
  assert.match(app, /triggerBondFx\(st, \{ \.\.\.r, points: r\.pointsTotal \},\s*\{ suppressAffectionFx: true \}\)/);
  assert.match(app, /options\.suppressAffectionFx \? null : 'fx_affection'/);
  assert.match(app, /if \(!fx\) \{ clearBondFx\(st\); return; \}/);
});

test('Rank上昇・報酬解放演出は贈り物でも維持される', () => {
  // 抑制は通常上昇（fx_affection）の分岐にのみかかる
  const i = app.indexOf('function triggerBondFx');
  const body = app.slice(i, i + 900);
  assert.ok(body.indexOf("'fx_bond_reward'") < body.indexOf('suppressAffectionFx'));
  assert.ok(body.indexOf("'fx_rank_up'") < body.indexOf('suppressAffectionFx'));
});

test('特別会話の好感度演出は維持される（抑制オプションなし）', () => {
  assert.match(app, /triggerBondFx\(st, r\);/);
});

test('エフェクト素材自体は保持される', () => {
  for (const name of ['fx_affection', 'fx_rank_up', 'fx_bond_reward'])
    assert.ok(existsSync(new URL(
      `../assets/affection/fx/${name}.png`, import.meta.url)), name);
});

test('贈り物の消費・加算・通知表示は維持される', () => {
  assert.match(app, /sendGift\(profile, leaderId, gift\.giftId/);
  assert.match(app, /好感度\+\$\{r\.pointsTotal\}pt/);
  assert.match(app, /Rank\$\{r\.toRank\}になった！/);
});
