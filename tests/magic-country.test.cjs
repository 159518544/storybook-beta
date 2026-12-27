// 魔法の国 基盤の自動テスト（node tests/magic-country.test.js）
// index.html / dev.html の両方を読み込み、同一の検証を行う。
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

function load(file) {
  const html = fs.readFileSync(file, 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(m => m[1]);
  const code = scripts[scripts.length - 1];
  new vm.Script(code); // 構文チェック
  const store = new Map();
  const el = () => ({ style: { setProperty() {} }, dataset: {},
    classList: { add() {}, remove() {}, toggle() {} },
    append() {}, appendChild() {}, addEventListener() {}, setAttribute() {},
    querySelector: () => null, querySelectorAll: () => [] });
  const sandbox = { console, structuredClone, URLSearchParams, TextEncoder,
    TextDecoder, Event: class {}, CustomEvent: class {},
    HTMLElement: class {}, Node: class {}, getComputedStyle: () => ({}),
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    addEventListener() {}, removeEventListener() {},
    dispatchEvent: () => true,
    setTimeout, clearTimeout, setInterval, clearInterval, URL,
    Blob: class {}, navigator: {}, location: { href: 'http://localhost/' },
    localStorage: { getItem: k => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k) },
    document: { addEventListener() {}, querySelector: () => null,
      querySelectorAll: () => [], createElement: el, createElementNS: el,
      body: el(), documentElement: el() },
    requestAnimationFrame: () => 0,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    Audio: class { play() { return Promise.resolve(); } } };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code + ';globalThis.__sb_exports=__sb_exports;', sandbox,
    { filename: file });
  return sandbox.__sb_exports;
}

let passed = 0;
const deepEq = (a,b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
function test(name, fn) {
  fn();
  passed++;
  console.log('ok -', name);
}

for (const file of ['index.html', 'dev.html']) {
  const X = load(file);
  console.log('==', file);

  const magicLeader = () => X.resolveLeader('magic-girl', 1);
  const enemyLeader = () => X.getLeader('lost-paper-soldier');
  function battle({ leader0 = magicLeader(), leader1 = enemyLeader(),
                    deck0 = null, deck1 = null } = {}) {
    const b = new X.Battle({ seed: 7, shuffle: false,
      decks: [deck0 ?? Array(25).fill('neu_u01'),
              deck1 ?? Array(20).fill('neu_u02')],
      leaders: [leader0, leader1], deckSizes: [25, 20],
      maxCopies: null, fusionSide: null });
    b.mulligan([]);
    return b;
  }
  function setHand(b, side, ids) {
    b.hand[side] = [...ids];
    b.handCardLevels[side] = ids.map(() => 1);
    b.handGenerated[side] = ids.map(() => false);
    b.handCostDelta[side] = ids.map(() => 0);
  }
  function addUnit(b, side, cardId) {
    const u = b._makeUnit(side, cardId,
      { token: !!X.CARD_MAP[cardId].token,
        deckOrigin: !X.CARD_MAP[cardId].token,
        generated: !!X.CARD_MAP[cardId].token, source: 'test' });
    b.board[side].push(u);
    return u;
  }
  function play(b, side, cardId, targetPred = null) {
    if (!b._naturalMana) b.mana[side] = Math.max(b.mana[side], 8); // 効果検証用
    const handIndex = b.hand[side].indexOf(cardId);
    assert(handIndex >= 0, `${cardId} not in hand ${b.hand[side]}`);
    const actions = b.legalActions(side)
      .filter(a => a.type === 'play' && a.handIndex === handIndex);
    assert(actions.length, `no legal play for ${cardId}`);
    const action = targetPred ? actions.find(targetPred) : actions[0];
    assert(action, `no matching target for ${cardId}`);
    b.apply(action);
    return action;
  }

  test('マスター構成: 38種+生成4種・レアリティ・限定分離', () => {
    assert.strictEqual(X.MAGIC_CARDS.length, 28);
    assert.strictEqual(X.MAGIC_LIMITED_CARDS.length, 10);
    assert.strictEqual(X.MAGIC_TOKEN_CARDS.length, 4);
    const all = [...X.MAGIC_CARDS, ...X.MAGIC_LIMITED_CARDS];
    const byRarity = r => all.filter(c => c.rarity === r).length;
    deepEq(
      [byRarity('N'), byRarity('R'), byRarity('SR'), byRarity('UR')],
      [12, 11, 10, 5]);
    for (const c of X.MAGIC_LIMITED_CARDS) {
      assert.strictEqual(c.acquisition, 'limited-gacha');
      assert.strictEqual(c.limitedGachaId, 'limited-magic');
      assert.strictEqual(c.drawPool, false);
    }
    for (const c of all) assert.strictEqual(c.provisionalArt, true);
    assert.strictEqual(X.CARD_MAP.mgc_ur01.bossReward, true);
    assert.strictEqual(X.COLLECTIBLE_CARDS.length, 107);
    assert.strictEqual(X.CARDS.length, 115);
  });

  test('既存プール不変: drawPool49・CARD_POOL49・通常ガチャに魔法なし', () => {
    assert.strictEqual(X.DRAW_POOL_CARDS.length, 49);
    assert.strictEqual(X.CARD_POOL.length, 49);
    assert(!X.DRAW_POOL_CARDS.some(c => c.faction === 'magic'));
    assert(!X.CARD_POOL.some(c => c.faction === 'magic'));
    for (const g of X.GACHA_MASTERS) {
      if (g.gachaId === 'limited-magic') continue;
      assert(!(g.poolCardIds ?? []).some(id => id.startsWith('mgc_')),
        g.gachaId);
    }
    const g = X.gachaMasterDef('limited-magic');
    deepEq(g.rates, { N: 70, R: 26, SR: 3, UR: 1 });
    assert.strictEqual(X.gachaRatesTotal(g), 100);
    assert(g.poolCardIds.includes('mgc_sr05'));
    assert(!g.poolCardIds.includes('mgc_ur01'));
    assert.strictEqual(X.COUNTRIES.find(c => c.countryId === 'magic').playable,
      false);
    assert.strictEqual(X.COUNTRIES.find(c => c.countryId === 'toy').playable,
      true);
  });

  test('成長: 全38種Lv10解決・リーダー成長表', () => {
    for (const c of [...X.MAGIC_CARDS, ...X.MAGIC_LIMITED_CARDS]) {
      const lv10 = X.resolveCard(c.cardId, 10);
      assert.strictEqual(lv10.level, 10);
      assert.strictEqual(lv10.text, c.text);
    }
    const at = lv => X.resolveLeader('magic-girl', lv);
    assert.strictEqual(at(1).maxHp, 28);
    deepEq(at(1).magicPower, { initial: 1, max: 5 });
    assert.strictEqual(at(5).maxHp, 30);
    assert.strictEqual(at(10).magicPower.initial, 2);
    assert.strictEqual(at(15).maxHp, 32);
    assert.strictEqual(at(20).magicPower.max, 6);
    assert.strictEqual(at(25).maxHp, 34);
    assert.strictEqual(at(30).active.magicCost, 2);
    assert.strictEqual(X.leaderGrowthTable('magic-girl').length, 30);
    assert(!X.PLAYER_LEADER_IDS.includes('magic-girl'));
  });

  test('魔力蓄積・連鎖: スペル使用で魔力+1/連鎖+1、ターン終了で連鎖リセット', () => {
    const b = battle();
    b.mana[0] = 8;
    setHand(b, 0, ['mgc_n08', 'mgc_n06', 'mgc_n08']);
    assert.strictEqual(b.magic[0].power, 1);
    play(b, 0, 'mgc_n08'); // 魔力+1(効果)+1(パッシブ)
    assert.strictEqual(b.magic[0].power, 3);
    assert.strictEqual(b.magic[0].chain, 1);
    const handBefore = b.hand[0].length;
    play(b, 0, 'mgc_n06'); // 連鎖2で2枚引く
    assert.strictEqual(b.magic[0].chain, 2);
    assert.strictEqual(b.hand[0].length, handBefore - 1 + 2);
    assert.strictEqual(b.magic[0].spellsThisTurn, 2);
    b.apply({ type: 'endTurn' });
    assert.strictEqual(b.magic[0].chain, 0);
    assert.strictEqual(b.magic[0].power, 4); // 魔力は保持
  });

  test('魔力ゲージなし: N08は回復、魔法陣展開は合法手にならない', () => {
    const b = battle({ leader0: X.resolveLeader('traveler', 1) });
    b.mana[0] = 8; b.hp[0] = 20;
    setHand(b, 0, ['mgc_n08']);
    play(b, 0, 'mgc_n08');
    assert.strictEqual(b.hp[0], 22);
    assert.strictEqual(b.magic[0].power, null);
    assert(!b.legalActions(0).some(a => a.type === 'leaderSkill' &&
      a.target?.circleId));
  });

  test('魔法陣: 設置・炎増幅・上書きLv1・強化・知識ドロー', () => {
    const b = battle();
    b.mana[0] = 8; b.magic[0].power = 5;
    const enemy = addUnit(b, 1, 'neu_u07'); // 1/5
    const skill = circleId => b.legalActions(0).find(a =>
      a.type === 'leaderSkill' && a.target?.circleId === circleId);
    b.apply(skill('flame'));
    deepEq(b.magic[0].circle,
      { circleId: 'flame', level: 1 });
    assert.strictEqual(b.magic[0].power, 2);
    setHand(b, 0, ['mgc_n05', 'mgc_r09']);
    play(b, 0, 'mgc_n05', a => a.target?.uid === enemy.uid);
    assert.strictEqual(enemy.hp, 5 - 3); // 2+炎1
    play(b, 0, 'mgc_r09');
    assert.strictEqual(b.magic[0].circle.level, 2);
    // 次ターンに上書き
    b.apply({ type: 'endTurn' });
    b.apply({ type: 'endTurn' });
    b.mana[0] = 8; b.magic[0].power = 5;
    b.apply(skill('knowledge'));
    deepEq(b.magic[0].circle,
      { circleId: 'knowledge', level: 1 });
    setHand(b, 0, ['mgc_n08']);
    const handBefore = b.hand[0].length;
    play(b, 0, 'mgc_n08'); // 知識で1枚引く
    assert.strictEqual(b.hand[0].length, handBefore);
  });

  test('癒し・増幅の魔法陣', () => {
    const b = battle();
    b.mana[0] = 8; b.hp[0] = 20;
    b.magic[0].circle = { circleId: 'healing', level: 2 };
    b.apply({ type: 'endTurn' });
    assert.strictEqual(b.hp[0], 24);
    const b2 = battle();
    b2.mana[0] = 8;
    b2.magic[0].circle = { circleId: 'amplification', level: 2 };
    setHand(b2, 0, ['mgc_n08', 'mgc_n08']);
    play(b2, 0, 'mgc_n08'); // 効果+1 パッシブ+1 増幅+2
    assert.strictEqual(b2.magic[0].power, 5);
    play(b2, 0, 'mgc_n08'); // 2回目は増幅なし、上限5
    assert.strictEqual(b2.magic[0].power, 5);
  });

  test('詠唱: 開始時加算・次ターン発動・2枠制限・墓地移動', () => {
    const b = battle();
    b.mana[0] = 8;
    const enemy = addUnit(b, 1, 'neu_u07');
    setHand(b, 0, ['mgc_n11', 'mgc_n10', 'mgc_n12']);
    play(b, 0, 'mgc_n11');
    assert.strictEqual(enemy.hp, 5); // まだ発動しない
    assert.strictEqual(b.magic[0].chain, 1);
    assert.strictEqual(b.magic[0].chanting.length, 1);
    play(b, 0, 'mgc_n10');
    assert.strictEqual(b.magic[0].chanting.length, 2);
    // 3つ目は枠不足で使用不可
    assert(!b.legalActions(0).some(a => a.type === 'play' &&
      b.hand[0][a.handIndex] === 'mgc_n12'));
    b.apply({ type: 'endTurn' });
    b.apply({ type: 'endTurn' }); // 自ターン開始で両方発動
    assert.strictEqual(enemy.hp, 3);
    assert.strictEqual(b.magic[0].chanting.length, 0);
    assert(b.graveyard[0].includes('mgc_n11'));
    assert.strictEqual(b.magic[0].chain, 0); // 発動時に連鎖は増えない
  });

  test('詠唱操作: 短縮即時発動・延長・取消と魔法陣破壊', () => {
    const b = battle();
    b.mana[0] = 8;
    const enemy = addUnit(b, 1, 'neu_u07');
    setHand(b, 0, ['mgc_n11', 'mgc_r06']);
    play(b, 0, 'mgc_n11');
    play(b, 0, 'mgc_r06', a => a.target?.chantUid !== undefined);
    assert.strictEqual(enemy.hp, 3); // 短縮で即時発動
    // 敵詠唱への妨害・取消
    b.magic[1].chanting.push({ uid: 9001, cardId: 'mgc_r10', level: 1,
      generated: false, remaining: 2, order: 99, chainAtStart: 1 });
    b.magic[1].circle = { circleId: 'flame', level: 1 };
    setHand(b, 0, ['mgc_r07', 'mgc_n08', 'mgc_sr04']);
    play(b, 0, 'mgc_r07', a => a.target?.chantUid === 9001);
    assert.strictEqual(b.magic[1].chanting[0].remaining, 3);
    play(b, 0, 'mgc_n08');
    b.mana[0] = 8;
    play(b, 0, 'mgc_sr04', a => a.target?.chantUid === 9001);
    assert.strictEqual(b.magic[1].chanting.length, 0);
    assert.strictEqual(b.magic[1].circle, null); // 連鎖3以上で破壊
    assert(b.graveyard[1].includes('mgc_r10'));
  });

  test('代表カード: 生成・連鎖条件・詠唱条件・防壁付与', () => {
    const b = battle();
    b.mana[0] = 8;
    setHand(b, 0, ['mgc_n01', 'mgc_n08', 'mgc_n02', 'mgc_n04', 'mgc_n09']);
    play(b, 0, 'mgc_n01');
    assert(b.hand[0].includes('mgc_t01'));
    play(b, 0, 'mgc_n08');
    play(b, 0, 'mgc_n02'); // 連鎖1では強化なし
    assert.strictEqual(b.board[0].find(u => u.cardId === 'mgc_n02').atk, 2);
    b.magic[0].chanting.push({ uid: 9002, cardId: 'mgc_n10', level: 1,
      generated: false, remaining: 1, order: 98, chainAtStart: 1 });
    play(b, 0, 'mgc_n04');
    const apprentice = b.board[0].find(u => u.cardId === 'mgc_n04');
    assert.strictEqual(apprentice.atk, 5);
    play(b, 0, 'mgc_n09', a => a.target?.uid === apprentice.uid);
    assert.strictEqual(apprentice.hp, 9);
    assert(b.hasKeyword(0, apprentice, 'guard'));
  });

  test('代表カード: 連鎖ダメージ・消費・精霊成長・管理人ドロー', () => {
    const b = battle();
    b.mana[0] = 8;
    addUnit(b, 0, 'mgc_n03');
    addUnit(b, 0, 'mgc_r05');
    setHand(b, 0, ['mgc_n08', 'mgc_n08', 'mgc_n07', 'mgc_r08']);
    const hpBefore = b.hp[1];
    play(b, 0, 'mgc_n08');
    play(b, 0, 'mgc_n08');
    const handBefore = b.hand[0].length;
    play(b, 0, 'mgc_n07', a => a.target?.kind === 'leader');
    assert.strictEqual(b.hp[1], hpBefore - 4); // 連鎖3で4ダメージ
    assert.strictEqual(b.hand[0].length, handBefore); // 3回目で管理人ドロー
    assert.strictEqual(b.board[0].find(u => u.cardId === 'mgc_n03').atk, 5);
    play(b, 0, 'mgc_r08', a => a.target?.kind === 'leader');
    assert.strictEqual(b.hp[1], hpBefore - 4 - 4); // 連鎖4を消費
    assert.strictEqual(b.magic[0].chain, 0);
  });

  test('代表カード: SR02追加連鎖・SR06コピー・SR08軽減・SR09入替', () => {
    const b = battle();
    b.mana[0] = 8;
    addUnit(b, 0, 'mgc_sr02');
    const enemy = addUnit(b, 1, 'neu_u07'); // 1/5
    setHand(b, 0, ['mgc_n05', 'mgc_sr06', 'mgc_sr08', 'mgc_sr09']);
    play(b, 0, 'mgc_n05', a => a.target?.uid === enemy.uid);
    assert.strictEqual(b.magic[0].chain, 2); // 1+追加1
    assert.strictEqual(b.magic[0].spellsThisTurn, 1);
    enemy.hp = 5; enemy.maxHp = 5; enemy.atk = 3;
    play(b, 0, 'mgc_sr06');
    assert(b.hand[0].includes('mgc_n05')); // コピー生成
    // Phase 17: 禁書の欠片は2枚ドロー後に軽減対象を選択する
    play(b, 0, 'mgc_sr08');
    assert.strictEqual(b.pendingChoice?.kind, 'reduceHandSpell');
    const targetIdx = b.hand[0].indexOf('mgc_sr09');
    b.apply({ type: 'chooseHand', handIndex: targetIdx });
    assert.strictEqual(
      b.effectiveCost(0, 'mgc_sr09', 1, b.hand[0].indexOf('mgc_sr09')), 2);
    play(b, 0, 'mgc_sr09', a => a.target?.uid === enemy.uid);
    assert.strictEqual(enemy.atk, 5); // HPと入替
    assert(enemy.hp <= 1); // 攻撃力3→HP3、連鎖3以上で2ダメージ
  });

  test('代表カード: SR03/SR05/SR07/UR01/UR02/UR03/UR04/UR05/SR10', () => {
    const b = battle();
    b.mana[0] = 8;
    b.magic[0].circle = { circleId: 'flame', level: 1 };
    setHand(b, 0, ['mgc_sr05', 'mgc_sr03']);
    play(b, 0, 'mgc_sr05');
    assert.strictEqual(b.board[0].find(u => u.cardId === 'mgc_sr05').hp, 4);
    play(b, 0, 'mgc_sr03');
    assert.strictEqual(b.magic[0].circle.level, 2);

    const b2 = battle();
    b2.mana[0] = 8;
    addUnit(b2, 0, 'mgc_sr07');
    setHand(b2, 0, ['mgc_n10', 'mgc_ur01']);
    b2.hp[0] = 20;
    play(b2, 0, 'mgc_n10');
    play(b2, 0, 'mgc_ur01'); // 詠唱即時発動
    assert.strictEqual(b2.hp[0], 23);
    const prophet = b2.board[0].find(u => u.cardId === 'mgc_sr07');
    assert.strictEqual(prophet.atk, 3);

    const b3 = battle();
    b3.mana[0] = 8;
    setHand(b3, 0, ['mgc_ur02', 'mgc_ur02']);
    play(b3, 0, 'mgc_ur02');
    assert.strictEqual(b3.leaderAuras[0].length, 1);
    assert(!b3.legalActions(0).some(a => a.type === 'play' &&
      b3.hand[0][a.handIndex] === 'mgc_ur02')); // 重複不可

    const b4 = battle();
    b4.mana[0] = 8;
    b4.magic[0].circle = { circleId: 'knowledge', level: 1 };
    b4.magic[0].power = 1;
    const e4 = addUnit(b4, 1, 'neu_u07');
    setHand(b4, 0, ['mgc_ur03']);
    play(b4, 0, 'mgc_ur03');
    assert.strictEqual(b4.magic[0].circle.level, 2);
    assert.strictEqual(b4.magic[0].power, 5);
    b4.magic[0].power = 5; b4.skillUsed[0] = false;
    b4.apply(b4.legalActions(0).find(a => a.type === 'leaderSkill' &&
      a.target?.circleId === 'flame'));
    assert.strictEqual(e4.hp, 2); // 設置時3ダメージ

    const b5 = battle();
    b5.mana[0] = 8;
    b5.magic[0].chain = 3;
    setHand(b5, 0, ['mgc_ur04']);
    play(b5, 0, 'mgc_ur04');
    assert.strictEqual(b5.magic[0].chanting[0].remaining, 2); // 連鎖4で短縮
    assert.strictEqual(b5.magic[0].chanting[0].chainAtStart, 4);

    const b6 = battle();
    b6.mana[0] = 8;
    const e6 = addUnit(b6, 1, 'neu_u09');
    setHand(b6, 0, ['mgc_n10', 'mgc_ur05']);
    b6.hp[0] = 20;
    play(b6, 0, 'mgc_n10');
    play(b6, 0, 'mgc_ur05');
    assert.strictEqual(b6.board[1].length, 0); // 消滅
    assert(!b6.graveyard[1].includes('neu_u09'));
    assert.strictEqual(b6.destroyedCount[1], 0);
    assert.strictEqual(b6.hp[0], 23); // 詠唱即時発動

    const b7 = battle();
    b7.mana[0] = 8; b7.hp[0] = 20;
    setHand(b7, 0, ['mgc_sr10']);
    play(b7, 0, 'mgc_sr10');
    b7.apply({ type: 'endTurn' });
    b7.apply({ type: 'endTurn' });
    assert.strictEqual(b7.hp[0], 17);
    const demon = b7.board[0].find(u => u.cardId === 'mgc_t04');
    assert(demon && b7.hasKeyword(0, demon, 'rush'));
  });

  test('セーブ往復・旧セーブ互換', () => {
    const deck = [...Array(22).fill('neu_u01'),
      'mgc_n08', 'mgc_n11', 'mgc_n01'];
    const b = battle({ deck0: deck });
    b._naturalMana = true;
    // 初期手札は山札末尾から: mgc_n01, mgc_n11, mgc_n08, neu_u01
    play(b, 0, 'mgc_n08');
    b.apply({ type: 'endTurn' }); b.apply({ type: 'endTurn' });
    b.apply({ type: 'endTurn' }); b.apply({ type: 'endTurn' });
    play(b, 0, 'mgc_n11'); // マナ3で詠唱開始
    const saved = b.serialize();
    const restored = X.Battle.deserialize(saved);
    deepEq(restored.magic, b.magic);
    assert.strictEqual(restored.magic[0].chanting.length, 1);
    // 旧セーブ（魔法項目なし）
    const old = structuredClone(saved);
    delete old.magic; delete old.handCostDelta; delete old.nextChantOrder;
    // 詠唱中カードは旧形式では保存則を満たせないため、詠唱なし局面で確認
    const b2 = battle({ deck0: deck });
    b2._naturalMana = true;
    play(b2, 0, 'mgc_n08');
    const old2 = b2.serialize();
    delete old2.magic; delete old2.handCostDelta; delete old2.nextChantOrder;
    const restored2 = X.Battle.deserialize(old2);
    assert.strictEqual(restored2.magic[0].power, 1); // 初期値で補完
    assert.strictEqual(restored2.magic[0].chain, 0);
  });

  test('AI: 魔法陣選択・詠唱・連鎖カードで合法手を返す', () => {
    const b = battle();
    b.mana[0] = 8; b.magic[0].power = 5;
    setHand(b, 0, ['mgc_n11', 'mgc_n08', 'mgc_n06']);
    addUnit(b, 1, 'neu_u07');
    for (let i = 0; i < 12 && b.winner === null && b.current === 0; i++) {
      const legal = b.legalActions(0);
      const action = X.chooseAction(b.observation(0), legal, 'balanced');
      assert(action && legal.some(a =>
        JSON.stringify(b.canonicalAction(a, 0)) ===
        JSON.stringify(b.canonicalAction(action, 0))),
        `AI illegal: ${JSON.stringify(action)}`);
      if (action.type === 'endTurn') break;
      b.apply(action);
    }
  });

  test('オート戦闘: 魔法デッキで完走・終了状態の保存往復', () => {
    const magicDeck = ['mgc_n01','mgc_n01','mgc_n02','mgc_n02','mgc_n03',
      'mgc_n05','mgc_n05','mgc_n06','mgc_n07','mgc_n08','mgc_n08','mgc_n09',
      'mgc_n10','mgc_n11','mgc_n12','mgc_r01','mgc_r02','mgc_r03','mgc_r04',
      'mgc_r06','mgc_r10','mgc_sr01','mgc_sr02','mgc_sr05','mgc_sr07'];
    for (let seed = 1; seed <= 5; seed++) {
      const b = new X.Battle({ seed, decks: [magicDeck, X.ENEMY_DECK],
        leaders: [magicLeader(), enemyLeader()], fusionSide: null });
      b.mulligan([]);
      let steps = 0;
      while (b.winner === null && steps < 500) {
        const side = b.current;
        const action = X.chooseAction(b.observation(side),
          b.legalActions(side), 'balanced');
        assert(action, 'AI returned no action');
        b.apply(action);
        steps++;
      }
      assert(b.winner !== null, `seed ${seed} did not finish`);
      assert.strictEqual(X.Battle.deserialize(b.serialize()).winner, b.winner);
    }
  });

  test('プロフィール: 魔法カード所持の保存往復・コレクション', () => {
    const p = X.createProfile();
    X.grantCards(p, ['mgc_n01', 'mgc_ur05', 'mgc_ur01']);
    const p2 = X.deserializeProfile(X.serializeProfile(p));
    assert.strictEqual(p2.ownedCardCounts.mgc_n01, 1);
    assert.strictEqual(p2.ownedCardCounts.mgc_ur05, 1);
    const status = X.collectionStatusFor('magic', p2.unlockedCards);
    assert.strictEqual(status.total, 38);
  });

  test('既存回帰: おもちゃの国戦闘・修理ゲージ・チュートリアル定義', () => {
    const b = battle({ leader0: X.resolveLeader('doll-girl', 1),
      deck0: [...Array(22).fill('toy_u01'), 'toy_u03', 'toy_s01', 'toy_u02'] });
    b.mana[0] = 8;
    assert(b.legalActions(0).length > 1);
    assert.strictEqual(b.magic[0].power, null);
    assert(X.TUTORIAL_DECK_ORDER.every(id => X.CARD_MAP[id]));
    assert.strictEqual(X.PLAYER_DECK.length, 25);
    // 既存カード性能のスポット確認
    assert.strictEqual(X.CARD_MAP.toy_u08.atk, X.getCard('toy_u08').atk);
    assert.strictEqual(X.DRAW_POOL_CARDS.filter(c => c.faction === 'toy').length, 25);
  });
}

console.log(`\n${passed} tests passed`);
