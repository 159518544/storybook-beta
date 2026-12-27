// Phase 06.4 休憩室交流UI・表示名管理・演出発動条件
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProfile, ensureProfileFields } from '../src/run/run.js';
import {
  addAffection, characterDisplayName, completeAffectionEvent,
} from '../src/run/affection.js';
import { AFFECTION_CHARACTERS } from '../src/data/affection-masters.js';

const dollProfile = () => {
  const p = createProfile();
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.leaderId = 'doll-girl';
  ensureProfileFields(p);
  return p;
};

test('表示名: Rank30名付けイベント読了前はルディアと表示しない', () => {
  const p = dollProfile();
  assert.equal(characterDisplayName(p, 'doll-girl'), '人形の少女');
  // Rank30到達だけでは変わらない（読了が条件）
  addAffection(p, 'doll-girl', 100000, 'test');
  assert.equal(characterDisplayName(p, 'doll-girl'), '人形の少女');
  // 旧IDの名付けイベントは存在しない（第3話が正式イベント）
  assert.throws(
    () => completeAffectionEvent(p, 'doll-girl', 'stories', 'doll-naming'),
    /unknown affection event/);
  assert.equal(characterDisplayName(p, 'doll-girl'), '人形の少女');
  // 第3話読了フラグが立った場合のみ表示名が変わる
  p.affectionEvents['doll-girl'].stories['doll-story-3'] = true;
  assert.equal(characterDisplayName(p, 'doll-girl'), 'ルディア');
  assert.equal(AFFECTION_CHARACTERS['doll-girl'].nameReveal.requiredRank, 30);
});

test('表示名: Rank30未満では読了フラグがあっても変わらない', () => {
  const p = dollProfile();
  p.affectionEvents['doll-girl'].stories['doll-story-3'] = true;
  assert.equal(characterDisplayName(p, 'doll-girl'), '人形の少女');
});

test('UI構造: 絆詳細は初期非表示・小型メニュー・演出は加算時のみ', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  // 絆詳細は panel==='bond' のときだけ描画される
  assert.match(app, /st\.panel === 'bond' && leaderId === 'doll-girl'/);
  assert.doesNotMatch(app, /if \(!st\.panel && leaderId === 'doll-girl'\) \{\s*const bond = bondPanel/);
  // 小型メニュー（アイコン＋短い機能名）
  assert.match(app, /function bondMenu\(st, leaderId\)/);
  for (const label of ['会話', '贈り物', 'お出かけ', '思い出', '衣装', '育成', '絆'])
    assert.ok(app.includes(`'${label}'`), label);
  // 演出は points>0 のときだけ発動し、タイマーで消去される
  assert.match(app, /function triggerBondFx\(st, result, options = \{\}\) \{\s*if \(!result \|\| !\(result\.points > 0\)\) return;/);
  assert.match(app, /bondFxTimer = setTimeout/);
  assert.doesNotMatch(app, /st\.bondFx = 'fx_affection'/);
  // 立ち絵クリックで会話開始
  assert.match(app, /if \(leaderId === 'doll-girl'\) \{ startBondTalk\(st, leaderId\); return; \}/);
});
