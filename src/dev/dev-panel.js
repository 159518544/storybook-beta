// Phase 11 開発者用検証パネル（開発ビルド専用・公開ビルドには含めない）
import { createDevProfile, applyDevGrants, grantMagicCards, grantMoonshadowCards, unlockRoseliaForDev, ensureRoseliaPlayableForDev, setCardLevel, setAllCardLevels,
  setLeaderLevel, setBondRank, setUnlocks, simulateGacha,
  checkOverflowConversion, checkSummonRollback, devEnemyList,
  buildDevBattleConfig, buildCustomBattleState, exportBattleJson,
  importBattleJson, runAiBattles, createDevBattleState,
  simulateMagicRun, generateMagicRoute,
  simulateMoonshadowRun, generateMoonshadowRoute } from './dev-core.js';
import { getEnemy } from '../data/enemies.js';
import { performSummon, acknowledgeSummonResult } from '../run/run.js';

const bridge = () => window.__sbDev;
function el(tag, text, attrs = {}) {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  Object.assign(e, attrs);
  return e;
}
function initDevPanel() {
  if (!bridge()) return;
  const style = el('style', `
    #dev11-toggle{position:fixed;right:10px;top:10px;z-index:9999;background:#7a1f3d;color:#fff}
    #dev11-panel{position:fixed;right:0;top:0;width:min(430px,96vw);height:100dvh;overflow:auto;
      z-index:9998;background:rgba(20,16,34,.97);color:#f3e9d2;padding:54px 14px 14px;font-size:13px}
    #dev11-panel[hidden]{display:none}
    #dev11-panel h2{font-size:16px;margin:14px 0 6px;color:#ffd98a}
    #dev11-panel button{margin:2px;padding:5px 9px}
    #dev11-panel input,#dev11-panel select,#dev11-panel textarea{width:100%;margin:2px 0;padding:5px}
    #dev11-out{white-space:pre-wrap;word-break:break-all;background:#0d0a18;padding:8px;min-height:120px}
    #dev11-badge{position:fixed;left:10px;top:10px;z-index:9999;background:#7a1f3d;
      color:#fff;padding:6px 10px;border-radius:6px;font-size:13px}
    #dev11-back{position:fixed;right:130px;top:10px;z-index:9999}`);
  document.head.append(style);
  const badge = el('div', `DEV検証中 / ${bridge().phase || ''} / ${bridge().version || ''}`,
    { id: 'dev11-badge' });
  badge.dataset.testid = 'dev11-badge'; badge.dataset.devUi = '1';
  const back = el('button', '通常版へ戻る', { id: 'dev11-back' });
  back.dataset.testid = 'dev11-back'; back.dataset.devUi = '1';
  back.addEventListener('click', () => { window.location.href = 'index.html'; });
  document.body.append(badge, back);
  const toggle = el('button', '🛠 DEV検証', { id: 'dev11-toggle' });
  toggle.dataset.testid = 'dev11-toggle'; toggle.dataset.devUi = '1';
  const panel = el('div', '', { id: 'dev11-panel', hidden: true });
  panel.dataset.testid = 'dev11-panel'; panel.dataset.devUi = '1';
  const out = el('pre', '検証結果がここに表示されます', { id: 'dev11-out' });
  out.dataset.testid = 'dev11-out';
  const show = v => { out.textContent = typeof v === 'string' ? v
    : JSON.stringify(v, null, 2); };
  const run = fn => () => {
    try { show(fn()); } catch (e) { show(`エラー: ${e.message}`); }
  };
  const profile = () => bridge().profile;
  const saveAndRender = () => { const ok = bridge().saveNow();
    bridge().render(); return ok ? '保存しました' : '保存失敗'; };

  // Phase 56: 検証版を開いた時点で、解放ボタンを押さなくても
  // 通常導線（リーダー選択・編成・出発・戦闘）で血の女王ロザリアを
  // 操作できるよう、検証セーブ内でのみ解放・月影カード・月影デッキを
  // 冪等に用意して保存する。通常版・通常セーブには影響しない。
  try {
    ensureRoseliaPlayableForDev(profile());
    bridge().saveNow(); bridge().render();
  } catch (e) { /* 用意に失敗しても検証パネル自体は開けるようにする */ }

  panel.append(el('h2', '開発者用検証環境（通常セーブとは分離）'));
  panel.append(el('p', '保存キー: storybook-dev11:* / GA4計測: 無効'));
  const ver = el('p', `Phase: ${bridge().phase || ''} / ビルド: ${bridge().version || ''}`);
  ver.dataset.testid = 'dev11-version'; panel.append(ver);
  const backBtn = el('button', '通常タイトル画面に戻る');
  backBtn.dataset.testid = 'dev11-back-panel';
  backBtn.addEventListener('click', () => { window.location.href = 'index.html'; });
  panel.append(backBtn);
  const btn = (label, fn, testid) => {
    const b = el('button', label); if (testid) b.dataset.testid = testid;
    b.addEventListener('click', run(fn)); panel.append(b); return b;
  };
  const input = (label, value, testid) => {
    panel.append(el('label', label));
    const i = el('input', '', { value }); if (testid) i.dataset.testid = testid;
    panel.append(i); return i;
  };
  const select = (label, options, testid) => {
    panel.append(el('label', label));
    const s = el('select'); if (testid) s.dataset.testid = testid;
    for (const [v, t] of options) s.append(el('option', t, { value: v }));
    panel.append(s); return s;
  };

  panel.append(el('h2', 'プロフィール'));
  btn('新規プレイヤー生成', () =>
    bridge().setProfile(createDevProfile('new')) ? '新規生成・保存' : '保存失敗',
    'dev11-new');
  btn('検証用リッチ生成（チケット10000・全カード3枚・素材99999）', () =>
    bridge().setProfile(createDevProfile('rich')) ? '生成・保存' : '保存失敗',
    'dev11-rich');
  btn('現在のプロフィールへ一括付与', () => {
    applyDevGrants(profile()); return saveAndRender(); });
  btn('検証データを初期化（devキーのみ削除）', () => {
    const keys = bridge().clearDevData();
    return `削除: ${keys.join(', ') || 'なし'}（再読み込みで新規開始）`; },
    'dev11-clear');
  btn('現在の状態を表示', () => {
    const p = profile();
    return { coins: p.coins, materials: p.materials,
      memoryFragments: p.memoryFragments,
      summonTickets: p.ticketOffice.tickets.summon,
      unlockedCards: p.unlockedCards.length,
      leaders: p.unlockedLeaders, laws: p.unlockedLaws,
      bondRankPoints: p.affection?.['doll-girl']?.totalPoints }; });

  panel.append(el('h2', 'レベル・絆・解放'));
  const cardId = input('カードID', 'toy_u20');
  const cardLv = input('カードLv（1-10）', '10');
  btn('カードLv変更', () => { setCardLevel(profile(), cardId.value,
    Number(cardLv.value)); return saveAndRender(); });
  btn('全カードLv一括', () => { setAllCardLevels(profile(),
    Number(cardLv.value)); return saveAndRender(); });
  const leaderId = select('リーダー', [['traveler', '絵本の旅人'],
    ['doll-girl', '人形の少女'], ['magic-girl', '天才魔法少女'],
    ['roselia', '血の女王ロザリア']]);
  const leaderLv = input('リーダーLv', '30');
  btn('リーダーLv変更', () => { setLeaderLevel(profile(), leaderId.value,
    Number(leaderLv.value)); return saveAndRender(); });
  const rank = input('絆Rank（1-100）', '100', 'dev11-rank');
  btn('絆Rank変更', () => { const r = setBondRank(profile(), 'doll-girl',
    Number(rank.value)); saveAndRender(); return `Rank ${r}`; });
  btn('世界法則・衣装・ストーリー全解放', () => {
    setUnlocks(profile(), { laws: 'all', outfits: 'all', stories: 'all' });
    return saveAndRender(); });

  panel.append(el('h2', 'ガチャ検証'));
  const banner = select('バナー', [['normal', '通常召喚'],
    ['limited-neutral', '無属性限定召喚'],
    ['limited-toy', 'おもちゃの国限定召喚'],
    ['limited-magic', '魔法の国限定召喚（未開催・検証用）'],
    ['limited-moonshadow', '月影の国限定召喚（未開催・検証用）']], 'dev11-banner');
  btn('1回召喚（実操作・検証セーブ）', () => {
    const r = performSummon(profile(), banner.value, 1);
    acknowledgeSummonResult(profile()); saveAndRender();
    return r.results; }, 'dev11-summon1');
  btn('10回召喚（実操作・検証セーブ）', () => {
    const r = performSummon(profile(), banner.value, 10);
    acknowledgeSummonResult(profile()); saveAndRender();
    return r.results; }, 'dev11-summon10');
  const simCount = select('抽選試験回数（所持・チケット不変）',
    [1000, 10000, 100000, 1000000].map(n => [n, n.toLocaleString()]),
    'dev11-sim-count');
  btn('抽選試験を実行', () => simulateGacha(banner.value,
    Number(simCount.value), 1), 'dev11-sim');
  btn('上限超過の素材変換チェック', () =>
    checkOverflowConversion(profile(), cardId.value));
  btn('保存失敗ロールバックチェック', () =>
    checkSummonRollback(profile(), banner.value, 10));
  // Phase 47: レアリティ指定の開帳演出プレビュー（抽選・所持・pending不変）
  const gachaKind = select('ガチャ演出レアリティ指定',
    [['N', 'N'], ['R', 'R'], ['SR', 'SR'], ['UR', 'UR'],
     ['PROMOTION', 'UR昇格']], 'dev47-gacha-kind');
  const gachaQuality = select('ガチャ演出画質指定',
    [['', '現在の設定'], ['1440p', '高画質1440p'],
     ['1080p', '標準画質1080p'], ['720p', '軽量画質720p'],
     ['off', '演出完全省略']], 'dev47-gacha-quality');
  btn('ガチャ開帳演出を再生（結果・所持不変）', () => {
    const r = bridge().previewGachaBook(gachaKind.value,
      gachaQuality.value || null);
    panel.hidden = true;
    return r;
  }, 'dev47-gacha-preview');

  panel.append(el('h2', '戦闘検証'));
  const enemy = select('敵', devEnemyList().map(e =>
    [e.enemyId, `${e.name}（${e.kind} HP${e.maxHp}）`]), 'dev11-enemy');
  const seed = input('シード', '1');
  let lastConfig = null;
  btn('直接戦闘を開始', () => {
    lastConfig = buildDevBattleConfig(profile(), enemy.value,
      { seed: Number(seed.value) });
    bridge().startDevBattle(structuredClone(lastConfig),
      getEnemy(enemy.value));
    panel.hidden = true; return '戦闘開始'; }, 'dev11-battle');
  btn('同じ条件で再実行', () => {
    if (!lastConfig) throw new Error('先に直接戦闘を開始してください');
    bridge().startDevBattle(structuredClone(lastConfig),
      getEnemy(enemy.value));
    panel.hidden = true; return '再実行'; });
  panel.append(el('label', '自由配置JSON（player/enemy: hand,deck,graveyard,board,destroyed）'));
  const setup = el('textarea', '', { rows: 5,
    value: JSON.stringify({ player: { hand: ['toy_u20'],
      deck: profile()?.deck?.slice(0, 20) || [], board: ['toy_t01'],
      graveyard: [], destroyed: 10 } }) });
  setup.dataset.testid = 'dev11-setup';
  panel.append(setup);
  btn('自由配置で戦闘開始', () => {
    const state = buildCustomBattleState(profile(), enemy.value,
      { ...JSON.parse(setup.value), seed: Number(seed.value) });
    bridge().setBattleState(state, getEnemy(enemy.value));
    panel.hidden = true; return '配置戦闘開始'; }, 'dev11-custom-battle');
  btn('おもちゃ限定立ち絵5種・最大盤面で戦闘開始', () => {
    const ids = ['toy_u18', 'toy_u19', 'toy_u20', 'toy_u21', 'toy_u22'];
    const state = buildCustomBattleState(profile(), enemy.value, {
      player: { hand: ['toy_u18', 'toy_u22'], deck: profile()?.deck?.slice(0, 20) || [],
        board: ids, graveyard: [], destroyed: 0 },
      enemy: { board: [...ids].reverse() },
      seed: Number(seed.value) });
    bridge().setBattleState(state, getEnemy(enemy.value));
    panel.hidden = true; return 'おもちゃ限定立ち絵5種・最大盤面で開始';
  }, 'dev11-toy-standees');
  const battleJson = el('textarea', '', { rows: 5 });
  battleJson.dataset.testid = 'dev11-battle-json';
  panel.append(el('label', '戦闘状態JSON'));
  panel.append(battleJson);
  btn('戦闘JSONを出力', () => {
    if (!bridge().battle) throw new Error('戦闘中ではありません');
    battleJson.value = exportBattleJson(bridge().battle);
    return '出力しました'; });
  btn('戦闘JSONを読込', () => {
    const b = importBattleJson(battleJson.value);
    bridge().setBattleState(b.serialize(), getEnemy(enemy.value));
    panel.hidden = true; return '読み込みました'; });
  const aiCount = input('AI連続戦闘回数', '10', 'dev11-ai-count');
  btn('AI連続戦闘', () => runAiBattles(profile(), enemy.value,
    Number(aiCount.value), { seed: Number(seed.value) }), 'dev11-ai');

  panel.append(el('h2', '魔法の国検証（Phase 17）'));
  btn('魔法カード全38種×3枚を付与', () => {
    grantMagicCards(profile(), 3); return saveAndRender();
  }, 'dev17-magic-grant');
  const magicLeaderLv = input('魔法の国リーダーLv（1-30・戦闘用）', '30',
    'dev17-magic-leader-lv');
  const magicPower = input('魔力（現在値）', '5', 'dev17-magic-power');
  const magicChain = input('魔力連鎖数', '2', 'dev17-magic-chain');
  const circleOpts = [['', '魔法陣なし'], ['flame', '炎の魔法陣'],
    ['healing', '癒しの魔法陣'], ['knowledge', '知識の魔法陣'],
    ['amplification', '増幅の魔法陣']];
  const allyCircle = select('味方魔法陣', circleOpts, 'dev17-ally-circle');
  allyCircle.value = 'knowledge';
  const allyCircleLv = select('味方魔法陣Lv', [['1', 'Lv1'], ['2', 'Lv2']],
    'dev17-ally-circle-lv');
  const enemyCircle = select('敵魔法陣', circleOpts, 'dev17-enemy-circle');
  enemyCircle.value = 'flame';
  const enemyCircleLv = select('敵魔法陣Lv', [['1', 'Lv1'], ['2', 'Lv2']],
    'dev17-enemy-circle-lv');
  const allyChant = input('味方詠唱カードID（空欄なし）', 'mgc_n11',
    'dev17-ally-chant');
  const allyChantRemain = input('味方詠唱 残りターン', '1',
    'dev17-ally-chant-remain');
  const enemyChant = input('敵詠唱カードID（空欄なし）', 'mgc_r10',
    'dev17-enemy-chant');
  const enemyChantRemain = input('敵詠唱 残りターン', '2',
    'dev17-enemy-chant-remain');
  const magicDeck = ['mgc_n01','mgc_n01','mgc_n02','mgc_n02','mgc_n05',
    'mgc_n05','mgc_n06','mgc_n07','mgc_n08','mgc_n09','mgc_n10','mgc_n11',
    'mgc_n12','mgc_r01','mgc_r02','mgc_r03','mgc_r06','mgc_r07','mgc_r08',
    'mgc_r09','mgc_sr02','mgc_sr04','mgc_sr08','mgc_ur05','mgc_ur02'];
  btn('魔法の国検証戦闘を開始（両陣営・魔法陣/詠唱設定）', () => {
    const chant = (id, remain) => id.trim()
      ? [{ cardId: id.trim(), remaining: Number(remain) || 1 }] : [];
    const circle = (sel, lv) => sel.value
      ? { circleId: sel.value, level: Number(lv.value) } : null;
    const state = buildCustomBattleState(profile(), enemy.value, {
      leaderId: 'magic-girl',
      leaderLevel: Number(magicLeaderLv.value) || 1,
      enemyLeaderId: 'magic-girl', enemyLeaderLevel: 1,
      player: { hand: ['mgc_n05', 'mgc_sr08', 'mgc_ur05', 'mgc_sr04'],
        deck: magicDeck.slice(0, 20), board: ['mgc_sr02'],
        graveyard: [], destroyed: 0 },
      enemy: { hand: ['mgc_n05'], deck: magicDeck.slice(0, 20),
        board: [], graveyard: [], destroyed: 0 },
      magic: {
        player: { power: Number(magicPower.value) || 0,
          chain: Number(magicChain.value) || 0,
          circle: circle(allyCircle, allyCircleLv),
          chanting: chant(allyChant.value, allyChantRemain.value) },
        enemy: { power: 3, chain: 0,
          circle: circle(enemyCircle, enemyCircleLv),
          chanting: chant(enemyChant.value, enemyChantRemain.value) },
      },
      seed: Number(seed.value) });
    bridge().setBattleState(state, getEnemy(enemy.value));
    panel.hidden = true; return '魔法の国検証戦闘開始';
  }, 'dev17-magic-battle');
  btn('魔法立ち絵20種・最大盤面Aで戦闘開始', () => {
    const state = buildCustomBattleState(profile(), enemy.value, {
      leaderId: 'magic-girl', enemyLeaderId: 'magic-girl',
      player: { hand: ['mgc_n01', 'mgc_ur01'],
        deck: magicDeck.slice(0, 20),
        board: ['mgc_n01', 'mgc_n02', 'mgc_n03', 'mgc_n04', 'mgc_r01'],
        graveyard: [], destroyed: 0 },
      enemy: { hand: [], deck: magicDeck.slice(0, 20),
        board: ['mgc_r02', 'mgc_r03', 'mgc_r04', 'mgc_r05', 'mgc_sr01'],
        graveyard: [], destroyed: 0 },
      seed: Number(seed.value) });
    bridge().setBattleState(state, getEnemy(enemy.value));
    panel.hidden = true; return '魔法立ち絵20種・最大盤面Aで開始';
  }, 'dev20-magic-standees');
  panel.append(el('h2', '魔法の国 敵・背景（Phase 21）'));
  const island = el('img', '', { src: 'assets/world-select/world_magic.png',
    alt: '魔法の国の浮遊島' });
  island.dataset.testid = 'dev21-magic-island';
  island.style.cssText = 'width:180px;display:block;margin:4px 0';
  panel.append(island);
  panel.append(el('p', '浮遊島アイコン登録済み（通常出発は未解放のまま）。' +
    '階層: 第1=浮遊学院都市 / 第2・3=禁書保管庫 / 第4・5=天穹の魔導宮'));
  const bgSelect = select('戦闘背景（階層）', [
    ['magic-academy-city', '第1階層 浮遊学院都市（青空）'],
    ['magic-forbidden-archive', '第2・3階層 禁書保管庫（書庫）'],
    ['magic-sky-palace', '第4・5階層 天穹の魔導宮（紫星空）'],
    ['toy', 'おもちゃの国（絵本）'],
  ], 'dev21-bg');
  btn('選択中の敵で戦闘開始（背景切替）', () => {
    bridge().setBattleState(createDevBattleState(profile(), enemy.value,
      { seed: Number(seed.value) }),
      getEnemy(enemy.value), { themeId: bgSelect.value });
    panel.hidden = true; return 'Phase 21 敵戦闘開始';
  }, 'dev21-enemy-battle');
  btn('中ボス最大盤面（禁書解放・背景切替）', () => {
    const state = buildCustomBattleState(profile(),
      'forbidden-grimoire-guardian', {
        leaderId: 'magic-girl',
        player: { hand: ['mgc_n01', 'mgc_sr04'],
          deck: magicDeck.slice(0, 20),
          board: ['mgc_n01', 'mgc_n02', 'mgc_n03', 'mgc_n04', 'mgc_r01'],
          graveyard: [], destroyed: 0 },
        enemy: { hand: [], deck: magicDeck.slice(0, 20),
          board: ['mgc_r02', 'mgc_r03', 'mgc_r04', 'mgc_r05', 'mgc_sr01'],
          graveyard: [], destroyed: 0 },
        seed: Number(seed.value) });
    bridge().setBattleState(state,
      getEnemy('forbidden-grimoire-guardian'),
      { themeId: bgSelect.value });
    panel.hidden = true; return '中ボス最大盤面で開始';
  }, 'dev21-midboss-full');
  btn('魔法デッキAI連続戦闘', () => runAiBattles(profile(), enemy.value,
    Number(aiCount.value), { seed: Number(seed.value),
      leaderId: 'magic-girl', leaderLevel: Number(magicLeaderLv.value) || 1,
      enemyLeaderId: 'magic-girl', deck: magicDeck,
      enemyDeck: magicDeck }), 'dev17-magic-ai');

  panel.append(el('h2', '魔法陣・世界法則・最終ボス（Phase 22）'));
  const circleImgs = el('div', '');
  for (const [cid, cname] of [['flame', '炎の魔法陣'],
      ['healing', '癒しの魔法陣'], ['knowledge', '知識の魔法陣'],
      ['amplification', '増幅の魔法陣']]) {
    const im = el('img', '', {
      src: `assets/magic-circles/circle_${cid}_v1.png`, alt: cname });
    im.dataset.testid = `dev22-circle-${cid}`;
    im.style.cssText = 'width:76px;height:76px;object-fit:contain;margin:2px';
    circleImgs.append(im);
  }
  const lawImg = el('img', '', {
    src: 'assets/world-laws/endless_quest_v1.png', alt: '尽きない探求' });
  lawImg.dataset.testid = 'dev22-law-img';
  lawImg.style.cssText = 'width:76px;height:90px;object-fit:contain;margin:2px';
  circleImgs.append(lawImg);
  panel.append(circleImgs);
  panel.append(el('p', '世界法則「尽きない探求」: 魔法の国Normal初回クリアで解放' +
    '（通常プレイでは未解放）。DEVでは下のボタンで解放・装備確認できます。'));
  btn('世界法則「尽きない探求」を解放（DEV）', () => {
    const p = profile();
    if (!p.unlockedLaws.includes('endless-quest'))
      p.unlockedLaws.push('endless-quest');
    return saveAndRender();
  }, 'dev22-law-unlock');
  btn('法則「尽きない探求」＋魔法陣4種確認戦闘', () => {
    const p = profile();
    if (!p.unlockedLaws.includes('endless-quest'))
      p.unlockedLaws.push('endless-quest');
    bridge().saveNow();
    const state = buildCustomBattleState(p, 'magic-final-boss', {
      leaderId: 'magic-girl', lawId: 'endless-quest',
      player: { hand: ['mgc_n08', 'mgc_n05', 'mgc_n07'],
        deck: magicDeck.slice(0, 20),
        board: ['mgc_sr02'], graveyard: [], destroyed: 0 },
      enemy: { hand: [], deck: magicDeck.slice(0, 20),
        board: ['mgc_r03'], graveyard: [], destroyed: 0 },
      magic: {
        player: { power: 5, chain: 0,
          circle: { circleId: 'knowledge', level: 1 }, chanting: [] },
        enemy: { chain: 0,
          circle: { circleId: 'flame', level: 1 }, chanting: [] },
      },
      seed: Number(seed.value) });
    bridge().setBattleState(state, getEnemy('magic-final-boss'),
      { themeId: 'magic-academy-city' });
    panel.hidden = true; return 'Phase 22 確認戦闘開始';
  }, 'dev22-law-battle');
  btn('最終ボス（仮）戦闘開始', () => {
    bridge().setBattleState(createDevBattleState(profile(),
      'magic-final-boss', { seed: Number(seed.value),
        leaderId: 'magic-girl',
        leaderLevel: Number(magicLeaderLv.value) || 1,
        deck: magicDeck }),
      getEnemy('magic-final-boss'), { themeId: 'magic-academy-city' });
    panel.hidden = true; return '最終ボス（仮）戦闘開始';
  }, 'dev22-finalboss-battle');

  panel.append(el('h2', '魔法の国ルート（Phase 24）'));
  panel.append(el('p', '3-3-1-3-1（1周5地点）。通常出発は未解放のまま、' +
    'DEVでルート生成とラン通し（AI同士・HP引継ぎ）を確認できます。'));
  const routePolicy = select('攻略方針', [
    ['safe', '安全重視（2〜3戦）'], ['balance', 'バランス（3〜4戦）'],
    ['battle', '戦闘・報酬重視（最大5戦）']], 'dev24-policy');
  const routeView = el('pre', '', { id: 'dev24-route-view' });
  routeView.dataset.testid = 'dev24-route';
  routeView.style.cssText = 'white-space:pre-wrap;background:#0d0a18;padding:8px';
  panel.append(routeView);
  const typeLabel = { battle: '通常', elite: '強敵', event: 'イベント',
    rest: '休憩', chest: '宝箱', midboss: '中ボス', finalboss: '最終ボス' };
  const renderRoute = () => {
    const route = generateMagicRoute(Number(seed.value) || 1);
    routeView.textContent = route.layers.map((layer, i) =>
      `第${i + 1}階層: ` + layer.map(n =>
        typeLabel[n.type] + (n.enemyId
          ? `(${getEnemy(n.enemyId).name})` : '')).join(' / ')).join('\n');
    return route;
  };
  renderRoute();
  btn('ルートを生成（シード反映）', () => {
    renderRoute(); return 'ルート生成しました';
  }, 'dev24-route-gen');
  btn('魔法の国ラン通し（AI同士）', () => simulateMagicRun(profile(), {
    seed: Number(seed.value) || 1, policy: routePolicy.value,
    leaderId: 'magic-girl',
    leaderLevel: Number(magicLeaderLv.value) || 30, deck: magicDeck,
  }), 'dev24-magic-run');
  btn('最終ボス 天才魔法少女 戦闘開始', () => {
    bridge().setBattleState(createDevBattleState(profile(),
      'magic-final-boss', { seed: Number(seed.value),
        leaderId: 'magic-girl',
        leaderLevel: Number(magicLeaderLv.value) || 1,
        deck: magicDeck }),
      getEnemy('magic-final-boss'), { themeId: 'magic-academy-city' });
    panel.hidden = true; return '天才魔法少女戦開始';
  }, 'dev24-finalboss-battle');


  panel.append(el('h2', '月影の国検証（Phase 48）'));
  panel.append(el('p', '昼夜・二重形態・自傷・吸血・血晶・血の契約の検証。' +
    '血の女王ロザリアは検証版を開いた時点で解放済みです。通常導線で' +
    'デッキ編成室のリーダー切替→月影デッキ（検証）→時空航路室から' +
    '月影の国Normalへ出発できます。限定ガチャは未開催（active:false）のため抽選試験のみ可能。'));
  btn('月影カード36種×3枚を付与', () => {
    grantMoonshadowCards(profile(), 3); return saveAndRender();
  }, 'dev48-moon-grant');
  btn('血の女王ロザリアを解放し直す（検証セーブのみ・月影カード／デッキ補充）', () => {
    unlockRoseliaForDev(profile()); return saveAndRender();
  }, 'dev55-roselia-unlock');
  const moonPhase = select('昼夜', [['day', '☀ 昼'], ['night', '🌙 夜']],
    'dev48-phase');
  moonPhase.value = 'night';
  const moonRounds = input('自然切替まで残りラウンド（1-2）', '1',
    'dev48-rounds');
  const moonSelfHarm = input('自傷回数（自分,敵）', '2,0', 'dev48-selfharm');
  const moonSelfHarmDmg = input('自傷累計ダメージ（自分,敵）', '5,0',
    'dev48-selfharm-dmg');
  const moonNightTurns = input('夜の経過ターン数（自分,敵）', '3,1',
    'dev48-night-turns');
  const moonBlood = input('血晶（自分,敵）', '4,2', 'dev48-blood');
  const moonAura = select('リーダー付与（血の契約・自分）', [
    ['', 'なし'],
    ['undying-contract|healAtTurnEnd|moon_r09', '不死の契約'],
    ['red-moon-contract|redMoonContract|moon_sr04', '紅月の契約'],
    ['primal-blood-contract|primalBloodContract|moon_ur05', '原初の血契約'],
    ['blood-calamity|bloodCalamity|moon_gur02', '血禍の支配者'],
  ], 'dev48-aura');
  const moonHand = input('手札カードID（カンマ区切り）',
    'moon_n05,moon_n09,moon_ur01,moon_gsr01,moon_gur03', 'dev48-hand');
  const moonBoard = input('盤面カードID（カンマ区切り・二重形態確認）',
    'moon_n05,moon_r01,moon_r05', 'dev48-board');
  const moonDeck = ['moon_n01','moon_n01','moon_n02','moon_n03','moon_n04',
    'moon_n05','moon_n06','moon_n07','moon_n08','moon_n09','moon_n10',
    'moon_r01','moon_r02','moon_r03','moon_r04','moon_r05','moon_r06',
    'moon_r07','moon_r08','moon_r09','moon_r10','moon_sr01','moon_sr02',
    'moon_sr03','moon_sr05'];
  const pair = v => v.split(',').map(x => Number(x.trim()) || 0);
  const ids = v => v.split(',').map(x => x.trim()).filter(Boolean);
  btn('月影検証戦闘を開始（昼夜・自傷・血晶・付与設定）', () => {
    const auras = moonAura.value ? [(() => {
      const [auraId, kind, sourceCardId] = moonAura.value.split('|');
      return { side: 0, auraId, kind, sourceCardId };
    })()] : [];
    const state = buildCustomBattleState(profile(), enemy.value, {
      leaderId: 'roselia', leaderLevel: 30,
      player: { hand: ids(moonHand.value), deck: moonDeck.slice(0, 20),
        board: ids(moonBoard.value), graveyard: ['moon_n01', 'moon_n03'],
        destroyed: 0 },
      enemy: { hand: [], deck: moonDeck.slice(0, 20),
        board: ['moon_n05'], graveyard: [], destroyed: 0 },
      moon: { phase: moonPhase.value,
        roundsUntilSwitch: Number(moonRounds.value) || 2,
        selfHarmCount: pair(moonSelfHarm.value),
        selfHarmDamage: pair(moonSelfHarmDmg.value),
        nightTurns: pair(moonNightTurns.value),
        bloodCrystal: pair(moonBlood.value), auras },
      seed: Number(seed.value) });
    bridge().setBattleState(state, getEnemy(enemy.value),
      { themeId: 'moonshadow' });
    panel.hidden = true; return '月影検証戦闘開始';
  }, 'dev48-moon-battle');
  btn('月影デッキAI連続戦闘', () => runAiBattles(profile(), enemy.value,
    Number(aiCount.value), { seed: Number(seed.value),
      leaderId: 'roselia', leaderLevel: 30, deck: moonDeck }),
    'dev48-moon-ai');
  const moonRouteView = el('pre', '', { id: 'dev48-route-view' });
  moonRouteView.dataset.testid = 'dev48-route';
  moonRouteView.style.cssText =
    'white-space:pre-wrap;background:#0d0a18;padding:8px';
  panel.append(moonRouteView);
  const renderMoonRoute = () => {
    const route = generateMoonshadowRoute(Number(seed.value) || 1);
    moonRouteView.textContent = route.layers.map((layer, i) =>
      `第${i + 1}階層: ` + layer.map(n =>
        typeLabel[n.type] + (n.enemyId
          ? `(${getEnemy(n.enemyId).name})` : '')).join(' / ')).join('\n');
    return route;
  };
  renderMoonRoute();
  btn('月影ルートを生成（シード反映）', () => {
    renderMoonRoute(); return '月影ルート生成しました';
  }, 'dev48-route-gen');
  btn('月影の国ラン通し（AI同士）', () => simulateMoonshadowRun(profile(), {
    seed: Number(seed.value) || 1, policy: routePolicy.value,
    leaderId: 'roselia', leaderLevel: 30, deck: moonDeck,
  }), 'dev48-moon-run');
  btn('最終ボス ロゼリア 戦闘開始', () => {
    bridge().setBattleState(createDevBattleState(profile(),
      'roselia-final-boss', { seed: Number(seed.value),
        leaderId: 'roselia', leaderLevel: 30, deck: moonDeck }),
      getEnemy('roselia-final-boss'), { themeId: 'moonshadow' });
    panel.hidden = true; return 'ロゼリア戦開始';
  }, 'dev48-finalboss-battle');

  panel.append(el('h2', '結果'));
  panel.append(out);
  toggle.addEventListener('click', () => { panel.hidden = !panel.hidden; });
  document.body.append(toggle, panel);
}
if (document.readyState === 'loading')
  document.addEventListener('DOMContentLoaded', initDevPanel);
else initDevPanel();
