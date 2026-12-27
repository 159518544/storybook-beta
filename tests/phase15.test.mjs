// Phase 15 ノベル表情・主人公台詞時表示／連続・100連召喚／天井ポイント
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STORY_EPISODES } from '../src/data/story-masters.js';
import {
  createProfile, ensureTicketOffice, summonStatus, performSummon,
  acknowledgeSummonResult, exchangeCeilingPoints, ceilingExchangeCost,
  serializeProfile, deserializeProfile,
} from '../src/run/run.js';
import { commitTransaction } from '../src/session/commit.js';

const root = new URL('..', import.meta.url).pathname;
const read = f => readFileSync(root + f, 'utf8');
const rich = (tickets = 200) => {
  const p = createProfile();
  ensureTicketOffice(p);
  p.ticketOffice.tickets.summon = tickets;
  return p;
};

test('phase15: 驚き表情は全話で通常表情へ差し替え・本文不変', () => {
  let neutral = 0;
  for (const ep of STORY_EPISODES)
    for (const line of ep.lines) {
      assert.notEqual(line.expr, 'doll_surprised',
        `${ep.storyId}: ${line.text}`);
      if (line.expr === 'doll_neutral') neutral++;
    }
  assert.ok(neutral >= 20);
  const ep3 = STORY_EPISODES.find(e => e.episode === 3);
  const idx = ep3.lines.findIndex(l => l.text === 'あれ？');
  assert.equal(ep3.lines[idx].expr, 'doll_neutral');
  assert.equal(ep3.lines[idx + 1].text, 'どうしたの？');
  assert.equal(ep3.lines[idx + 1].speaker, 'hero');
  // 素材自体は削除していない
  assert.ok(read('src/data/story-masters.js').includes('doll_surprised'));
});

test('phase15: 主人公台詞時も立ち絵を表示する描画条件', () => {
  const app = read('src/ui/app.js');
  assert.ok(app.includes('主人公台詞時も現在のキャラを表示し続ける'));
  assert.ok(!app.includes("line.speaker !== 'hero'"));
  assert.ok(app.includes("if (!scene.cg) {"));
});

test('phase15: 100連は所持85枚で85連・消費と結果が一致', () => {
  const p = rich(85);
  const r = performSummon(p, 'limited-neutral', 85, 12345);
  assert.equal(r.count, 85);
  assert.equal(r.results.length, 85);
  assert.equal(p.ticketOffice.tickets.summon, 0);
  assert.equal(r.ceilingPointsGained, 85);
  assert.equal(p.ticketOffice.ceilingPoints['limited-neutral'], 85);
  acknowledgeSummonResult(p);
  assert.throws(() => performSummon(p, 'limited-neutral', 1, 1),
    /not enough summon tickets/);
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(restored.ticketOffice.ceilingPoints['limited-neutral'], 85);
  assert.equal(
    restored.ticketOffice.summon.banners['limited-neutral'].totalCount, 85);
});

test('phase15: 連続召喚（結果確認→もう10連）を同一commitで実行', () => {
  const p = rich(30);
  performSummon(p, 'normal', 10, 7);
  // UI executeSummon(ackFirst) と同じ経路: ack＋次召喚を1commit
  const committed = commitTransaction('summon:phase15-again', {
    kind: 'hold',
    processId: 'summon:phase15-again:1',
    snapshot: () => JSON.parse(serializeProfile(p)),
    restore: snap => {
      const restored = deserializeProfile(JSON.stringify(snap));
      for (const k of Object.keys(p)) delete p[k];
      Object.assign(p, restored);
    },
    validate: () => { serializeProfile(p); },
    save: () => {},
    apply: () => {
      acknowledgeSummonResult(p);
      return performSummon(p, 'normal', 10, 8, undefined,
        { processId: 'summon:phase15-again:1' });
    },
  });
  assert.equal(committed.ok, true);
  assert.equal(committed.result.results.length, 10);
  assert.equal(p.ticketOffice.tickets.summon, 10);
  assert.equal(p.ticketOffice.ceilingPoints.normal, 20);
});

test('phase15: 天井ポイント付与・上限1000・ガチャごと分離', () => {
  const p = rich(300);
  p.ticketOffice.ceilingPoints.normal = 995;
  const r = performSummon(p, 'normal', 10, 3);
  assert.equal(r.ceilingPointsGained, 5); // 上限で切り捨て
  assert.equal(p.ticketOffice.ceilingPoints.normal, 1000);
  acknowledgeSummonResult(p);
  performSummon(p, 'limited-toy', 10, 4);
  assert.equal(p.ticketOffice.ceilingPoints['limited-toy'], 10);
  assert.equal(p.ticketOffice.ceilingPoints.normal, 1000);
  const st = summonStatus(p, 'limited-toy');
  assert.equal(st.ceilingPoints, 10);
  assert.equal(st.ceilingPointsMax, 1000);
  assert.deepEqual(st.ceilingExchangeCostByRarity,
    { N: 5, R: 10, SR: 50, UR: 100 });
});

test('phase15: 天井交換レート・プール制限・上限変換', () => {
  assert.equal(ceilingExchangeCost('N'), 5);
  assert.equal(ceilingExchangeCost('R'), 10);
  assert.equal(ceilingExchangeCost('SR'), 50);
  assert.equal(ceilingExchangeCost('UR'), 100);
  const p = rich(0);
  p.ticketOffice.ceilingPoints['limited-toy'] = 200;
  const ur = exchangeCeilingPoints(p, 'limited-toy', 'toy_u20');
  assert.equal(ur.cost, 100);
  assert.equal(p.ticketOffice.ceilingPoints['limited-toy'], 100);
  assert.ok(p.unlockedCards.includes('toy_u20'));
  assert.ok(p.ticketOffice.limitedCardsObtained.includes('toy_u20'));
  // プール外（既存SR）は交換不可・ポイント不変
  assert.throws(() => exchangeCeilingPoints(p, 'limited-toy', 'toy_u15'),
    /not in summon pool/);
  assert.equal(p.ticketOffice.ceilingPoints['limited-toy'], 100);
  // 所持上限3枚超過は欠片変換
  p.ownedCardCounts.toy_u20 = 3;
  const materials = p.materials;
  const dup = exchangeCeilingPoints(p, 'limited-toy', 'toy_u20');
  assert.equal(dup.converted, true);
  assert.ok(p.materials > materials);
  assert.equal(p.ticketOffice.ceilingPoints['limited-toy'], 0);
  assert.throws(() => exchangeCeilingPoints(p, 'limited-toy', 'toy_u01'),
    /not enough ceiling points/);
});

test('phase15: 旧セーブ補完（遡及なし）・改変拒否・保存失敗ロールバック', () => {
  const p = rich(20);
  performSummon(p, 'normal', 10, 11);
  acknowledgeSummonResult(p);
  const data = JSON.parse(serializeProfile(p));
  delete data.ticketOffice.ceilingPoints; // Phase14以前のセーブ
  for (const b of Object.values(data.ticketOffice.summon.banners))
    for (const h of b.history) delete h.ceilingPointsGained;
  const restored = deserializeProfile(JSON.stringify(data));
  assert.equal(restored.ticketOffice.ceilingPoints.normal, 0); // 遡及なし
  assert.equal(
    restored.ticketOffice.summon.banners.normal.totalCount, 10);
  // 改変: 上限超過・未知バナー
  const bad = JSON.parse(serializeProfile(p));
  bad.ticketOffice.ceilingPoints.normal = 1001;
  assert.throws(() => deserializeProfile(JSON.stringify(bad)),
    /ceilingPoints invalid/);
  const bad2 = JSON.parse(serializeProfile(p));
  bad2.ticketOffice.ceilingPoints.unknown = 1;
  assert.throws(() => deserializeProfile(JSON.stringify(bad2)),
    /ceilingPoints invalid/);
  // 保存失敗: 天井交換がロールバックされる
  const q = rich(0);
  q.ticketOffice.ceilingPoints.normal = 100;
  const before = serializeProfile(deserializeProfile(serializeProfile(q)));
  const committed = commitTransaction('ceiling:phase15-rollback', {
    kind: 'restore',
    snapshot: () => JSON.parse(serializeProfile(q)),
    restore: snap => {
      const r = deserializeProfile(JSON.stringify(snap));
      for (const k of Object.keys(q)) delete q[k];
      Object.assign(q, r);
    },
    validate: () => { serializeProfile(q); },
    save: () => { throw new Error('disk full'); },
    apply: () => exchangeCeilingPoints(q, 'normal',
      summonStatus(q, 'normal').pool.find(c => c.rarity === 'SR').cardId),
  });
  assert.equal(committed.ok, false);
  assert.deepEqual(JSON.parse(serializeProfile(q)), JSON.parse(before));
});

test('phase15: UI導線（100連・連続・天井ボタン）が存在する', () => {
  const app = read('src/ui/app.js');
  for (const s of ['summon-run-${count}', 'summon-again-${count}',
    'summon-ceiling-btn', 'summon-ceiling-exchange-',
    '100連・所持分', '天井ポイント'])
    assert.ok(app.includes(s), s);
});
