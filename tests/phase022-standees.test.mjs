// 立ち絵シート統合（2026-12-21）: ユニット4種＋敵リーダー4種
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cardUiArt, cardArt, assetInventory, characterAssetFile, ASSET_MANIFEST_VERSION }
  from '../src/data/assets.js';
import { CARD_MAP, CARDS, getCard } from '../src/data/cards.js';
import { ENEMIES } from '../src/data/enemies.js';
import { createBattle } from '../src/engine/engine.js';

const root = new URL('..', import.meta.url).pathname;
const sha = f => createHash('sha256').update(readFileSync(root + f)).digest('hex');
const UNITS = {
  neu_u01: ['紙片の兵士', 'neutral', 'N', 1, 2, 1, []],
  toy_u04: ['鼓笛隊の人形', 'toy', 'R', 3, 2, 2, []],
  toy_u06: ['からくり騎士', 'toy', 'SR', 5, 3, 4, ['guard']],
  toy_t01: ['小型人形', 'toy', null, null, 1, 1, []],
};
const ENEMY_LEADERS = {
  'plush-gatekeeper': ['ぬいぐるみの門番', 'assets/enemies/plush_gatekeeper_v1.png'],
  'windup-playmate': ['ぜんまいの遊び相手', 'assets/enemies/windup_playmate_v1.png'],
  'toy-train-conductor': ['玩具列車の車掌', 'assets/enemies/toy_train_conductor_v1.png'],
  'clockwork-knight-captain': ['からくり騎士団長', 'assets/enemies/clockwork_knight_captain_v1.png'],
};
const started = () => {
  const b = createBattle({ seed: 7, shuffle: false });
  b.apply({ type: 'mulligan', indices: [] });
  return b;
};
const unit = (b, cardId, over = {}) => {
  const c = getCard(cardId);
  return { uid: b.nextUid++, cardId, atk: c.atk, hp: c.hp, maxHp: c.hp,
    keywords: [...c.keywords], attacked: false, summonedTurn: 0, ...over };
};

test('ユニット4種はマスター無変更で専用立ち絵を持ちカード絵は不変', () => {
  for (const [id, [name, faction, rarity, cost, atk, hp, kw]] of Object.entries(UNITS)) {
    const c = CARD_MAP[id];
    assert.equal(c.name, name, id);
    assert.deepEqual([c.faction, c.atk, c.hp, c.keywords], [faction, atk, hp, kw], id);
    if (rarity) assert.deepEqual([c.rarity, c.cost], [rarity, cost], id);
    const standee = cardArt(id);
    assert.equal(standee.file, `assets/units/${id}.png`, id);
    assert.equal(standee.status, 'provisional', id);
    assert.ok(existsSync(root + standee.file), standee.file);
    assert.equal(readFileSync(root + standee.file)[25], 6, `${id} 透過PNG(RGBA)`);
  }
  // カード絵は従来の切り出し絵のまま（立ち絵へ差し替えていない）
  for (const id of ['neu_u01', 'toy_u04', 'toy_u06'])
    assert.equal(cardUiArt(id).file, `assets/cards/art/${id}.png`, id);
  assert.ok(cardArt('toy_t01').displayScale < 1, 'トークンは小さめ表示');
  // Beta0.1までのユニットには立ち絵、Beta0.2新規は仮アイコンで差し替え可能
  const units = CARDS.filter(c => c.kind === 'unit');
  for (const c of units) {
    const art = cardArt(c.cardId);
    assert.ok(art.file || art.icon, c.cardId);
    if (!c.provisionalArt) assert.ok(art.file, c.cardId);
  }
});

test('敵リーダー4種に立ち絵が登録され既存ボス・紙兵は不変', () => {
  for (const [id, [name, file]] of Object.entries(ENEMY_LEADERS)) {
    assert.equal(characterAssetFile(id), file, id);
    assert.ok(existsSync(root + file), file);
    assert.equal(readFileSync(root + file)[25], 6, `${id} 透過PNG(RGBA)`);
    const enemy = ENEMIES.find(e => e.enemyId === id);
    assert.equal(enemy.name, name, id);
    assert.equal(enemy.leaderId, id, id);
  }
  // 迷子の紙兵・中ボス・最終ボスは従来どおり
  assert.equal(characterAssetFile('lost-paper-soldier'),
    'assets/enemies/lost_paper_soldier_v1.png');
  assert.equal(characterAssetFile('plush-guardian'), 'assets/units/toy_u08.png');
  assert.equal(characterAssetFile('forgotten-doll-girl'),
    'assets/characters/toy_doll_girl_v2.png');
  // 全敵7種にリーダー立ち絵が揃った
  for (const e of ENEMIES) assert.ok(characterAssetFile(e.leaderId), e.enemyId);
  // 版数は駅演出素材追加（2026-12-21）で更新。立ち絵自体の登録は不変
  assert.equal(ASSET_MANIFEST_VERSION, 'phase03-assets-3.9-finalboss-awakening'); // Phase 03.3B 書庫素材登録で更新
});

test('原本2点が保持されマニフェストと一致し実効果も不変', () => {
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.standees_20261221;
  assert.ok(section, 'standees_20261221');
  assert.equal(section.status, 'provisional');
  assert.equal(section.assets.length, 10); // 立ち絵8＋原本2
  for (const a of section.assets) {
    assert.ok(existsSync(root + a.file), a.file);
    assert.equal(sha(a.file), a.sha256, a.file);
  }
  const inv = assetInventory();
  for (const id of Object.keys(UNITS))
    assert.ok(inv.some(r => r.assetId === `card.${id}` &&
      r.file === `assets/units/${id}.png`), id);
  // 鼓笛隊: 他味方全体+1攻撃 / からくり騎士: 他味方破壊で+1/+1
  let b = started();
  b.board[0] = [unit(b, 'neu_u01')];
  b.hand[0] = ['toy_u04']; b.mana[0] = 8; b.maxMana[0] = 8;
  b.apply({ type: 'play', handIndex: 0, target: null });
  assert.equal(b.board[0].find(u => u.cardId === 'neu_u01').atk, 3);
  assert.equal(b.board[0].find(u => u.cardId === 'toy_u04').atk, 2);
  b = started();
  b.board[0] = [unit(b, 'toy_u06'), unit(b, 'toy_t01')];
  b.board[1] = [unit(b, 'neu_u02', { atk: 6, hp: 6, maxHp: 6 })];
  b.hand[0] = [];
  const token = b.board[0][1];
  b.apply({ type: 'attack', uid: token.uid,
    target: { kind: 'unit', uid: b.board[1][0].uid } });
  const knight = b.board[0].find(u => u.cardId === 'toy_u06');
  assert.deepEqual([knight.atk, knight.hp], [4, 5]);
});
