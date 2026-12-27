// Phase 02.1: 素材マニフェスト・採用素材統合の回帰テスト
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  ASSET_MANIFEST, assetFile, characterAssetFile, assetInventory,
} from '../src/data/assets.js';

const root = new URL('..', import.meta.url).pathname;
const APPROVED = 'assets/characters/toy_doll_girl_approved.png';
const APPROVED_SHA = 'a896fbf05fb23306ecf376aa9f14164778868724acb92a5d16a8d27aa57a4819';
// 2026-12-20 ユーザー提供の新画像へ表示切替（加工可）。旧採用PNGは原本保持。
const GIRL_V2 = 'assets/characters/toy_doll_girl_v2.png';
const TRAVELER = 'assets/characters/traveler_v1.png';
const shaOf = f => createHash('sha256').update(readFileSync(root + f)).digest('hex');

test('旧採用少女PNGが改変されず原本保持され、表示は新画像へ切り替わる', () => {
  assert.equal(shaOf(APPROVED), APPROVED_SHA);
  const legacy = ASSET_MANIFEST['char.toy-doll-girl'].variants.legacyApproved;
  assert.equal(legacy.file, APPROVED);
  assert.equal(legacy.status, 'approved');
  assert.equal(legacy.sha256, APPROVED_SHA);
  assert.equal(assetFile('char.toy-doll-girl'), GIRL_V2);
  assert.equal(shaOf(GIRL_V2),
    ASSET_MANIFEST['char.toy-doll-girl'].variants.normal.sha256);
  assert.equal(shaOf(TRAVELER),
    ASSET_MANIFEST['char.traveler'].variants.normal.sha256);
});

test('未制作差分はすべて新少女画像へフォールバックする', () => {
  for (const variant of ['bearless', 'smile', 'sad', 'battle', 'damaged', 'leaderIcon']) {
    assert.equal(ASSET_MANIFEST['char.toy-doll-girl'].variants[variant].status, 'pending');
    assert.equal(assetFile('char.toy-doll-girl', variant), GIRL_V2, variant);
  }
});

test('最終ボスと解放リーダーは同一素材を参照し、旅人にも立ち絵がある', () => {
  assert.equal(characterAssetFile('forgotten-doll-girl'), GIRL_V2);
  assert.equal(characterAssetFile('doll-girl'), GIRL_V2);
  assert.equal(characterAssetFile('doll-girl', 'leaderIcon'), GIRL_V2);
  assert.equal(characterAssetFile('plush-guardian'), 'assets/units/toy_u08.png'); // 2026-12-20 守護者専用画像へ差し替え（provisional）
  assert.equal(characterAssetFile('traveler'), TRAVELER);
  assert.equal(characterAssetFile('traveler', 'leaderIcon'), TRAVELER);
  assert.equal(assetFile('char.unknown'), null);
});

test('マニフェストの実ファイルがすべて存在し、旧少女画像を参照しない', () => {
  for (const row of assetInventory()) {
    if (row.file) assert.ok(existsSync(root + row.file), row.file);
    assert.ok(!String(row.file).includes('doll-girl.webp'), '旧生成少女画像を正式素材にしない');
  }
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(!app.includes('doll-girl.webp'));
  assert.ok(!app.includes(APPROVED), 'UIロジックに実ファイル名をハードコードしない');
  const engine = readFileSync(root + 'src/engine/engine.js', 'utf8');
  assert.ok(!engine.includes('.png') && !engine.includes('.webp'),
    'エンジン内に画像ファイル名を持たない');
});

test('素材一覧で採用済み・仮素材・制作待ちが区別できる', () => {
  const inv = assetInventory();
  const byStatus = s => inv.filter(r => r.status === s);
  assert.equal(byStatus('approved').length, 77); // Phase 14: SR金/UR虹フレーム2点がprovisionalへ（79-2）
  assert.ok(byStatus('provisional').length >= 2);
  assert.ok(byStatus('pending').length >= 6);
  for (const r of byStatus('pending')) assert.ok(r.fallbackFile, `${r.assetId}/${r.variant}`);
});
