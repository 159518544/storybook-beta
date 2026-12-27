// 『境界列車と幻想の絵本』Phase 02 カードマスター。
// 無属性15種の性能・テキストはPhase 01.1から変更なし。おもちゃの国11種＋トークン2種を追加。
// 効果は trigger / target / condition / effect / value に分離したデータ駆動定義。
// 表示文(text)は効果量と一致させること。
export const GAME_ID = 'storybook-boundary-train';
export const GAME_VERSION = 'closed-beta-0.2';
export const RULES_VERSION = 'storybook-rules-beta02-1.0';
// deserializeで受理するバージョンの明示リスト（旧セーブはデフォルト補完で受理する）
export const SUPPORTED_GAME_VERSIONS = ['phase01-1.0', 'phase01.1-1.0', 'phase02-1.0', 'closed-beta-0.2'];
export const SUPPORTED_RULES_VERSIONS = ['storybook-rules-p01-1.0', 'storybook-rules-p02-1.0', 'storybook-rules-beta02-1.0'];
export const STATE_SCHEMA = 'storybook-state-1.0';
export const OBS_SCHEMA = 'storybook-obs-beta02-1.0';
export const ACTION_SCHEMA = 'storybook-act-beta02-1.0';
export const SUPPORTED_OBS_SCHEMAS = ['storybook-obs-p01-1.0', 'storybook-obs-p02-1.0', OBS_SCHEMA];
export const SUPPORTED_ACTION_SCHEMAS = ['storybook-act-p01-1.0', 'storybook-act-p02-1.0', ACTION_SCHEMA];

const fx = (trigger, target, effect, value = 0, value2 = 0, condition = null, extra = {}) =>
  ({ trigger, target, condition, effect, value, value2, ...extra });

// 無属性24種（既存15種はPhase 01.1と同一性能。Beta 0.2で新規9種を追加）
export const NEUTRAL_CARDS = [
  { cardId:'neu_u01', name:'紙片の兵士', kind:'unit', faction:'neutral', rarity:'N', cost:1, atk:2, hp:1, keywords:[], effects:[], text:'', starter:2, drawPool:true, collectible:true, token:false },
  { cardId:'neu_u02', name:'裏路地の衛兵', kind:'unit', faction:'neutral', rarity:'N', cost:2, atk:3, hp:2, keywords:[], effects:[], text:'', starter:2, drawPool:true, collectible:true, token:false },
  { cardId:'neu_u03', name:'小さな案内人', kind:'unit', faction:'neutral', rarity:'N', cost:2, atk:1, hp:2, keywords:[], effects:[fx('onSummon','none','draw',1)], text:'登場時：1枚引く', starter:2, drawPool:true, collectible:true, token:false },
  { cardId:'neu_u04', name:'銀翼の駆け手', kind:'unit', faction:'neutral', rarity:'N', cost:3, atk:3, hp:3, keywords:['rush'], effects:[], text:'即時攻撃', starter:1, drawPool:true, collectible:true, token:false },
  { cardId:'neu_u05', name:'ペン先の騎士', kind:'unit', faction:'neutral', rarity:'N', cost:4, atk:4, hp:3, keywords:[], effects:[fx('onSummon','enemyUnit','damage',1)], text:'登場時：敵ユニット1体に1ダメージ', starter:1, drawPool:true, collectible:true, token:false },
  { cardId:'neu_u06', name:'木盾の番人', kind:'unit', faction:'neutral', rarity:'N', cost:2, atk:1, hp:3, keywords:['guard'], effects:[], text:'防壁', starter:2, drawPool:true, collectible:true, token:false },
  { cardId:'neu_u07', name:'書庫の守護者', kind:'unit', faction:'neutral', rarity:'N', cost:3, atk:1, hp:5, keywords:['guard'], effects:[], text:'防壁', starter:2, drawPool:true, collectible:true, token:false },
  { cardId:'neu_u08', name:'旅の魔法使い', kind:'unit', faction:'neutral', rarity:'R', cost:5, atk:3, hp:4, keywords:[], effects:[fx('onSummon','otherAllies','buffAtk',1)], text:'登場時：他の味方ユニット全体の攻撃力+1', starter:0, drawPool:true, collectible:true, token:false },
  { cardId:'neu_u09', name:'星灯の騎士', kind:'unit', faction:'neutral', rarity:'SR', cost:6, atk:5, hp:6, keywords:['guard'], effects:[fx('onSummon','selfLeader','healLeader',3)], text:'防壁。登場時：自分のリーダーHPを3回復', starter:0, drawPool:true, collectible:true, token:false },
  { cardId:'neu_s01', name:'インクの一閃', kind:'spell', faction:'neutral', rarity:'N', cost:1, atk:null, hp:null, keywords:[], effects:[fx('onPlay','enemyUnit','damage',2)], text:'敵ユニット1体に2ダメージ', starter:2, drawPool:true, collectible:true, token:false },
  { cardId:'neu_s02', name:'ページの嵐', kind:'spell', faction:'neutral', rarity:'N', cost:4, atk:null, hp:null, keywords:[], effects:[fx('onPlay','allEnemyUnits','damage',2)], text:'敵ユニット全体に2ダメージ', starter:1, drawPool:true, collectible:true, token:false },
  { cardId:'neu_s03', name:'星の加護', kind:'spell', faction:'neutral', rarity:'N', cost:2, atk:null, hp:null, keywords:[], effects:[fx('onPlay','allyUnit','buff',2,2)], text:'味方ユニット1体を+2/+2', starter:2, drawPool:true, collectible:true, token:false },
  { cardId:'neu_s04', name:'癒しのしおり', kind:'spell', faction:'neutral', rarity:'N', cost:3, atk:null, hp:null, keywords:[], effects:[fx('onPlay','selfLeader','healLeader',4)], text:'自分のリーダーHPを4回復', starter:2, drawPool:true, collectible:true, token:false },
  { cardId:'neu_s05', name:'次のページ', kind:'spell', faction:'neutral', rarity:'N', cost:3, atk:null, hp:null, keywords:[], effects:[fx('onPlay','none','draw',2)], text:'カードを2枚引く', starter:1, drawPool:true, collectible:true, token:false },
  { cardId:'neu_s06', name:'余白への退避', kind:'spell', faction:'neutral', rarity:'R', cost:3, atk:null, hp:null, keywords:[], effects:[fx('onPlay','enemyUnit','bounce',0)], text:'敵ユニット1体を所有者の手札に戻す', starter:0, drawPool:true, collectible:true, token:false },
  // ---- Closed Beta 0.2 新規無属性9種（初期仮値。仮素材・素材IDで差し替え可能） ----
  { cardId:'neu_u10', name:'インクの精霊', kind:'unit', faction:'neutral', rarity:'N', cost:1, atk:1, hp:1, keywords:[], effects:[fx('onSpellPlay','self','buffSelf',1,0,null,{ perTurnLimit:1 })], text:'自分がスペルを使用した時、自身の攻撃力+1（ターン1回）', starter:1, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'neu_u11', name:'小さな配達人', kind:'unit', faction:'neutral', rarity:'N', cost:2, atk:1, hp:2, keywords:[], effects:[fx('onDeath','none','draw',1)], text:'破壊時：1枚引く', starter:1, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'neu_u12', name:'記憶の収集者', kind:'unit', faction:'neutral', rarity:'SR', cost:4, atk:2, hp:4, keywords:[], effects:[fx('onTurnEnd','none','draw',1,0,'handCount<=2')], text:'自分のターン終了時、手札が2枚以下なら1枚引く', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'neu_u13', name:'星詠みの魔女', kind:'unit', faction:'neutral', rarity:'SR', cost:4, atk:3, hp:3, keywords:[], effects:[fx('onSpellPlay','enemyLeader','damageLeader',1,0,null,{ perTurnLimit:2 })], text:'自分がスペルを使用した時、敵リーダーに1ダメージ（ターン2回まで）', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'neu_s07', name:'絵本のしおり', kind:'spell', faction:'neutral', rarity:'N', cost:1, atk:null, hp:null, keywords:[], effects:[fx('onPlay','none','draw',1), fx('onPlay','selfLeader','healLeader',0)], text:'1枚引く', starter:2, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'neu_s08', name:'記憶の修復', kind:'spell', faction:'neutral', rarity:'N', cost:1, atk:null, hp:null, keywords:[], effects:[fx('onPlay','graveyardCard','returnGraveyardToDeck',1,0,null,{ choice:true })], text:'墓地のカード1枚を選択して山札へ戻す', starter:1, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'neu_s09', name:'壊れた手紙', kind:'spell', faction:'neutral', rarity:'R', cost:1, atk:null, hp:null, keywords:[], effects:[fx('onPlay','allyUnit','destroyAllyAndDraw',2), fx('onPlay','selfLeader','healLeader',0)], text:'味方ユニット1体を破壊して2枚引く', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'neu_s10', name:'絵本の再編', kind:'spell', faction:'neutral', rarity:'R', cost:2, atk:null, hp:null, keywords:[], effects:[fx('onPlay','none','returnGraveyardToDeck',3,0,null,{ choice:false })], text:'墓地のランダムなカード最大3枚を山札へ戻す', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'neu_s11', name:'忘れられた記憶', kind:'spell', faction:'neutral', rarity:'SR', cost:5, atk:null, hp:null, keywords:[], effects:[fx('onPlay','none','returnGraveyardToDeck',5,0,null,{ choice:false }), fx('onPlay','none','draw',2)], text:'墓地のカード最大5枚を山札へ戻し、2枚引く', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
];

// おもちゃの国: ランダム抽選10種（toy_u01..u07, toy_s01..s03）＋中ボス撃破報酬 toy_u08（Phase 04.2で初回限定を廃止）
export const TOY_CARDS = [
  { cardId:'toy_u01', name:'積み木の兵士', kind:'unit', faction:'toy', rarity:'N', cost:1, atk:2, hp:1, keywords:[], effects:[], text:'', starter:0, drawPool:true, collectible:true, token:false },
  { cardId:'toy_u02', name:'ぬいぐるみの番人', kind:'unit', faction:'toy', rarity:'N', cost:2, atk:1, hp:3, keywords:['guard'], effects:[], text:'防壁', starter:0, drawPool:true, collectible:true, token:false },
  { cardId:'toy_u03', name:'ぜんまい人形', kind:'unit', faction:'toy', rarity:'N', cost:2, atk:2, hp:1, keywords:[], effects:[fx('onDeath','none','summonToken',1,0,null,{ tokenId:'toy_t01' })], text:'破壊時：小型人形を1体召喚', starter:0, drawPool:true, collectible:true, token:false },
  { cardId:'toy_s01', name:'おもちゃ箱', kind:'spell', faction:'toy', rarity:'N', cost:2, atk:null, hp:null, keywords:[], effects:[fx('onPlay','none','summonToken',2,0,null,{ tokenId:'toy_t01' })], text:'小型人形を2体召喚', starter:0, drawPool:true, collectible:true, token:false },
  { cardId:'toy_u04', name:'鼓笛隊の人形', kind:'unit', faction:'toy', rarity:'R', cost:3, atk:2, hp:2, keywords:[], effects:[fx('onSummon','otherAllies','buffAtk',1)], text:'登場時：他の味方ユニット全体の攻撃力+1', starter:0, drawPool:true, collectible:true, token:false },
  { cardId:'toy_s02', name:'おもちゃの修理', kind:'spell', faction:'toy', rarity:'R', cost:3, atk:null, hp:null, keywords:[], effects:[fx('onPlay','graveyardUnit','resurrect',1,0,null,{ maxCost:2, choice:true })], text:'墓地のコスト2以下の味方ユニット1体を選び再召喚', starter:0, drawPool:true, collectible:true, token:false },
  { cardId:'toy_u05', name:'玩具職人', kind:'unit', faction:'toy', rarity:'R', cost:3, atk:2, hp:3, keywords:[], effects:[fx('onTurnEnd','none','summonToken',1,0,'allyCount>=3',{ tokenId:'toy_t01' })], text:'自陣営ターン終了時：味方ユニット3体以上なら小型人形1体召喚', starter:0, drawPool:true, collectible:true, token:false },
  { cardId:'toy_u06', name:'からくり騎士', kind:'unit', faction:'toy', rarity:'SR', cost:5, atk:3, hp:4, keywords:['guard'], effects:[fx('onAllyDeath','self','buff',1,1)], text:'防壁。他の味方ユニット破壊ごとに攻撃力・HP+1', starter:0, drawPool:true, collectible:true, token:false },
  { cardId:'toy_s03', name:'真夜中の人形劇', kind:'spell', faction:'toy', rarity:'SR', cost:5, atk:null, hp:null, keywords:[], effects:[fx('onPlay','graveyardUnit','resurrect',3,0,null,{ maxCost:2, choice:false })], text:'墓地のコスト2以下の味方ユニットを最大3体再召喚', starter:0, drawPool:true, collectible:true, token:false },
  { cardId:'toy_u07', name:'忘れられた玩具の王', kind:'unit', faction:'toy', rarity:'UR', cost:7, atk:5, hp:6, keywords:['guard'], effects:[
      fx('onSummon','self','buffByDestroyed',2,5), // 破壊累計 value体ごとに+1/+1、上限+value2
      fx('onDeath','none','summonToken',3,0,null,{ tokenId:'toy_t01' })],
    text:'防壁。登場時：味方破壊累計2体ごとに+1/+1（上限+5/+5）。破壊時：小型人形3体召喚', starter:0, drawPool:true, collectible:true, token:false },
  { cardId:'toy_u08', name:'ぬいぐるみの守護者', kind:'unit', faction:'toy', rarity:'SR', cost:5, atk:2, hp:6, keywords:['guard'], effects:[fx('onDeath','none','summonToken',2,0,null,{ tokenId:'toy_t02' })], text:'防壁。破壊時：小型ぬいぐるみ2体召喚', starter:0, drawPool:false, collectible:true, token:false, bossReward:true, bossRewardKind:'midboss' },
  // ---- Closed Beta 0.2 新規おもちゃ15種（初期仮値。仮素材） ----
  { cardId:'toy_u09', name:'いたずら人形', kind:'unit', faction:'toy', rarity:'N', cost:1, atk:1, hp:1, keywords:[], effects:[fx('onDeath','enemyLeader','damageLeader',1)], text:'破壊時：敵リーダーに1ダメージ', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_u10', name:'修理見習い', kind:'unit', faction:'toy', rarity:'N', cost:1, atk:1, hp:2, keywords:[], effects:[fx('onSummon','allyUnit','healUnit',1)], text:'登場時：他の味方ユニット1体を1回復', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_u11', name:'人形工房の見習い', kind:'unit', faction:'toy', rarity:'R', cost:2, atk:1, hp:2, keywords:[], effects:[fx('onSummon','none','generateCard',1,0,null,{ generateCardId:'toy_t01' })], text:'登場時：小型人形カード1枚を手札に追加', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_u12', name:'糸操りの人形師', kind:'unit', faction:'toy', rarity:'R', cost:2, atk:1, hp:2, keywords:[], effects:[fx('onAllyDeath','none','draw',1,0,null,{ tag:'doll', perTurnLimit:1 })], text:'他の味方人形が破壊された時、1枚引く（ターン1回）', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_u13', name:'小さな行進隊長', kind:'unit', faction:'toy', rarity:'R', cost:2, atk:1, hp:3, keywords:[], effects:[fx('onTurnEnd','self','buffSelf',1,1,'summonsThisTurn>=2')], text:'自分のターン終了時、このターンに2体以上召喚していれば自身+1/+1', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_u14', name:'人形の回収屋', kind:'unit', faction:'toy', rarity:'R', cost:3, atk:2, hp:3, keywords:[], effects:[fx('onSummon','graveyardUnit','returnGraveyardToHand',1,0,null,{ choice:true, maxCost:2 })], text:'登場時：墓地のコスト2以下のユニット1枚を選択して手札へ戻す', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_u15', name:'人形劇の演出家', kind:'unit', faction:'toy', rarity:'SR', cost:4, atk:2, hp:4, keywords:[], effects:[fx('onSummon','selfLeader','grantLeaderAura',1,5,null,{ auraId:'puppet-director', generateCardId:'toy_t01', auraCondition:'destroyedCount>=5' })], text:'登場時：味方累計破壊数が5体以上ならリーダーに永続効果を付与。自分のターン終了時、味方累計破壊数が5体以上なら小型人形カード1枚を手札へ追加（重複しない）', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_u16', name:'人形劇の支配者', kind:'unit', faction:'toy', rarity:'SR', cost:5, atk:2, hp:4, keywords:[], effects:[fx('onTurnEnd','allAllies','buffAllies',1,1,'destroyedCount>=5')], text:'自分のターン終了時、味方累計破壊数が5体以上なら味方全体+1/+1', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_u17', name:'人形遣いの魔女', kind:'unit', faction:'toy', rarity:'SR', cost:5, atk:3, hp:4, keywords:[], effects:[fx('onSummon','anyUnit','transform',0,0,null,{ tokenId:'toy_t04' })], text:'登場時：味方または敵ユニット1体を3/3防壁人形へ変身させる', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_s04', name:'人形たちの行進', kind:'spell', faction:'toy', rarity:'R', cost:2, atk:null, hp:null, keywords:[], effects:[fx('onPlay','none','draw',2,0,'allyCount>=3')], text:'味方が3体以上なら2枚引く', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_s05', name:'身代わりの人形', kind:'spell', faction:'toy', rarity:'R', cost:2, atk:null, hp:null, keywords:[], effects:[fx('onPlay','allyAndEnemy','destroyBoth',0)], text:'味方1体と敵1体を選んで両方を破壊', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_s06', name:'断ち切られた糸', kind:'spell', faction:'toy', rarity:'R', cost:5, atk:null, hp:null, keywords:[], effects:[fx('onPlay','enemyUnit','destroyUnit',0)], text:'敵ユニット1体を破壊', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_s07', name:'人形合成工房', kind:'spell', faction:'toy', rarity:'R', cost:2, atk:null, hp:null, keywords:[], effects:[fx('onPlay','twoAllyDolls','fuseDolls',0,0,null,{ tokenId:'toy_t03' })], text:'小型人形2体を選んで3/3疾走の合成人形に変換', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_s08', name:'壊れた人形の行進', kind:'spell', faction:'toy', rarity:'SR', cost:4, atk:null, hp:null, keywords:[], effects:[fx('onPlay','none','summonByDestroyed',2,3,null,{ tokenId:'toy_t01' })], text:'味方累計破壊数2体ごとに小型人形1体召喚（最大3体）', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
  { cardId:'toy_s09', name:'不思議なおもちゃ箱', kind:'spell', faction:'toy', rarity:'SR', cost:3, atk:null, hp:null, keywords:[], effects:[fx('onPlay','none','generateRandom',2,0,null,{ faction:'toy', maxCost:2 })], text:'おもちゃの国のコスト2以下のカードをランダムに2枚手札へ追加', starter:0, drawPool:true, collectible:true, token:false, provisionalArt:true },
];

// ---- Phase 10 おもちゃの国限定召喚 新規限定カード7種 ----
// 入手経路は限定召喚（gachaId: limited-toy）のみ。通常召喚・報酬抽選・
// オート報酬・回想の旅・交換所・宝箱/イベント/クエスト報酬のプールには
// 含めない（drawPool:false ＋ acquisition:'limited-gacha' で所属国と
// 入手経路を分離管理し、各抽選プール生成側で除外を保証する）。
// 入手後は編成・強化・図鑑・自動構築AIの対象になる（collectible:true）。
// カード絵はユーザー提供画像の中心クロップ（provisional）。立ち絵未提供の
// ため盤面表示はカード絵流用（src/data/assets.js の CARD_ART 参照）。
export const TOY_LIMITED_CARDS = [
  { cardId:'toy_s10', name:'ほどかれた運命', kind:'spell', faction:'toy', rarity:'SR', cost:3, atk:null, hp:null, keywords:[],
    effects:[fx('onPlay','allyAndEnemy','destroyBothAndDraw',2)],
    text:'味方ユニット1体と敵ユニット1体を選んで両方を破壊し、カードを2枚引く',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-toy' },
  { cardId:'toy_u18', name:'終幕を知らない人形', kind:'unit', faction:'toy', rarity:'SR', cost:4, atk:2, hp:3, keywords:[],
    effects:[fx('onSummon','selfLeader','grantLeaderAura',1,0,null,
      { auraId:'unfinished-doll-draw', auraKind:'drawOnFirstDeckDeath' })],
    text:'登場時：リーダーに永続効果を付与。各ターン、最初に味方のデッキ由来ユニットが破壊されたとき、カードを1枚引く（重複しない）',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-toy' },
  { cardId:'toy_u19', name:'永遠の人形劇', kind:'unit', faction:'toy', rarity:'UR', cost:7, atk:5, hp:5, keywords:[],
    effects:[fx('onSummon','none','fillBoardWithTokens',10,1,null,
      { tokenId:'toy_t01', grantKeyword:'rush', buffAtk:1, buffHp:1 })],
    text:'登場時：味方累計破壊数が10体以上なら、盤面の空きを小型人形で埋め、味方ユニット全体を+1/+1する。この効果で召喚された小型人形は疾走を持つ',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-toy' },
  { cardId:'toy_u20', name:'原初の傀儡・ノクス', kind:'unit', faction:'toy', rarity:'UR', cost:8, atk:5, hp:5, keywords:[],
    effects:[fx('onSummon','self','destroyedTierAwaken',0,0,null,{ tiers:[
      { min:5, destroyAllEnemies:true },
      { min:10, atk:10, destroyAllEnemies:true, grantKeyword:'rush' },
      { min:15, atk:15, destroyAllEnemies:true, grantKeyword:'rush' },
    ] })],
    text:'登場時：味方累計破壊数に応じて変化する。5体以上：敵ユニット全体を破壊。10体以上：攻撃力10・疾走になり、敵ユニット全体を破壊。15体以上：攻撃力15・疾走になり、敵ユニット全体を破壊',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-toy' },
  { cardId:'toy_u21', name:'駆け巡る人形騎兵', kind:'unit', faction:'toy', rarity:'SR', cost:5, atk:3, hp:3, keywords:['rush'],
    effects:[fx('static','otherAllies','grantKeyword',0,0,null,{ keyword:'rush' })],
    text:'疾走。このユニットが場にいる間、ほかの味方ユニットは疾走を持つ',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-toy' },
  { cardId:'toy_u22', name:'終末の人形・レクイエム', kind:'unit', faction:'toy', rarity:'UR', cost:8, atk:5, hp:5, keywords:['rush','guardPierce'],
    effects:[fx('onAttackLeader','allUnitsExceptSelf','damageAllExceptSelf',3)],
    text:'疾走。防壁貫通。敵リーダーを攻撃したとき、自身を除く全てのユニットに3ダメージ',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-toy' },
  { cardId:'toy_s11', name:'終演へのカウントダウン', kind:'spell', faction:'toy', rarity:'UR', cost:6, atk:null, hp:null, keywords:[],
    effects:[fx('onPlay','allEnemyUnits','tieredEnemyBlast',0,0,null,{ tiers:[
      { min:0, damage:3 },
      { min:5, damage:5 },
      { min:10, damage:5, aura:{ id:'countdown-dot', kind:'dotEnemyLeader', value:2 } },
    ] })],
    text:'味方累計破壊数に応じて変化する。敵ユニット全体に3ダメージ。5体以上：代わりに5ダメージ。10体以上：5ダメージに加え、リーダーに永続効果を付与。敵ターン開始時、敵リーダーに2ダメージ（重複しない）',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-toy' },
];
// ---- Phase 12 無属性限定召喚 新規限定カード12種（SR6＋UR6） ----
// 入手経路は無属性限定召喚（gachaId: limited-neutral）のみ。通常召喚・
// 報酬抽選・オート報酬・回想の旅・交換所・宝箱/イベント/クエスト報酬の
// プールには含めない（drawPool:false ＋ acquisition:'limited-gacha'）。
// SR6種はユーザー提供画像のカード絵クロップ（provisional）。UR6種は
// イラスト未提供のため枠のみ実装し、仮アイコンフォールバックで表示する
// （差し替え可能なマニフェスト登録済み。assets.js / asset_manifest.json）。
export const NEUTRAL_LIMITED_CARDS = [
  { cardId:'neu_l01', name:'星屑の羅針盤', kind:'spell', faction:'neutral', rarity:'SR', cost:2, atk:null, hp:null, keywords:[],
    effects:[fx('onPlay','none','drawThenBottom',2,1)],
    text:'カードを2枚引き、その後手札1枚を選んで山札の底へ戻す（破壊扱いにはならない）',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-neutral' },
  { cardId:'neu_l02', name:'時空の断裂', kind:'spell', faction:'neutral', rarity:'SR', cost:2, atk:null, hp:null, keywords:[],
    effects:[fx('onPlay','enemyUnit','damageDrawIfDestroyed',3,1)],
    text:'敵ユニット1体に3ダメージ。そのユニットを破壊したらカードを1枚引く',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-neutral' },
  { cardId:'neu_l03', name:'境界の守門者', kind:'unit', faction:'neutral', rarity:'SR', cost:4, atk:2, hp:5, keywords:['guard'],
    effects:[fx('onSummon','selfLeader','healLeader',3)],
    text:'防壁。登場時：自分のリーダーHPを3回復',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-neutral' },
  { cardId:'neu_l04', name:'双星の旅人', kind:'unit', faction:'neutral', rarity:'SR', cost:3, atk:2, hp:1, keywords:['rush'],
    effects:[fx('onSummon','none','summonCopy',1)],
    text:'疾走。登場時：もう1体の双星の旅人を召喚する（追加の1体は登場時効果を発動せず、破壊時はトークンとして扱う）',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-neutral' },
  { cardId:'neu_l05', name:'歪みの錬金術師', kind:'unit', faction:'neutral', rarity:'SR', cost:3, atk:2, hp:2, keywords:[],
    effects:[fx('onSummon','anyUnit','modifyStats',2,-2)],
    text:'登場時：味方または敵ユニット1体の攻撃力+2・HP-2（能力値の変更。HPが0以下になれば破壊される）',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-neutral' },
  { cardId:'neu_l06', name:'知識の書庫', kind:'spell', faction:'neutral', rarity:'SR', cost:3, atk:null, hp:null, keywords:[],
    effects:[fx('onPlay','none','drawUpTo',5)],
    text:'手札が5枚になるまでカードを引く',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-neutral' },
  { cardId:'neu_l07', name:'時を告げる車掌', kind:'unit', faction:'neutral', rarity:'UR', cost:5, atk:3, hp:4, keywords:[],
    effects:[fx('onSummon','selfLeader','grantLeaderAura',1,2,null,
      { auraId:'conductor-draw', auraKind:'drawIfHandLowAtTurnStart' })],
    text:'登場時：リーダーに永続効果を付与。自分のターン開始時、通常ドローの後に手札が2枚以下ならカードを1枚引く（重複しない）',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-neutral' },
  { cardId:'neu_l08', name:'白紙への回帰', kind:'spell', faction:'neutral', rarity:'UR', cost:6, atk:null, hp:null, keywords:[],
    effects:[fx('onPlay','allUnits','destroyAllUnits',0)],
    text:'全てのユニットを破壊する',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-neutral' },
  { cardId:'neu_l09', name:'星海の守護者', kind:'unit', faction:'neutral', rarity:'UR', cost:7, atk:4, hp:7, keywords:['guard'],
    effects:[fx('onSummon','selfLeader','healLeader',5),
             fx('onTurnEnd','otherAllies','healOtherAllies',2)],
    text:'防壁。登場時：自分のリーダーHPを5回復。自分のターン終了時、他の味方ユニット全体を2回復',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-neutral' },
  { cardId:'neu_l10', name:'鏡界反転', kind:'spell', faction:'neutral', rarity:'UR', cost:8, atk:null, hp:null, keywords:[],
    effects:[fx('onPlay','allUnits','swapBoards',0)],
    text:'自分と相手の盤面のユニットを全て入れ替える（召喚・破壊扱いにはならない。能力値・付与効果・攻撃済み状態は維持され、破壊されたときは元の所有者の墓地へ送られる）',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-neutral' },
  { cardId:'neu_l11', name:'星骸の観測者', kind:'unit', faction:'neutral', rarity:'UR', cost:5, atk:2, hp:5, keywords:[],
    effects:[fx('onTurnEnd','randomEnemyUnit','damageRandomEnemy',3)],
    text:'自分のターン終了時、ランダムな敵ユニット1体に3ダメージ',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-neutral' },
  { cardId:'neu_l12', name:'永劫の幼星', kind:'unit', faction:'neutral', rarity:'UR', cost:3, atk:1, hp:1, keywords:[],
    effects:[fx('onTurnStart','self','buffSelf',2,2)],
    text:'自分のターン開始時、自身を+2/+2する（召喚したターンの開始時には発動しない）',
    starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true,
    acquisition:'limited-gacha', limitedGachaId:'limited-neutral' },
];

// ---- 魔法の国（第2の国・基盤実装。画像は仮素材、数値はLv1初期案） ----
// 魔力蓄積・魔法陣は魔法の国リーダー固有、魔力連鎖・詠唱は全リーダー共通。
// Phase 27で報酬はおもちゃの国準拠（枚数・金貨等同数、カードは魔法のみ）に
// 確定。通常35種は魔法の国の報酬抽選・宝箱・イベントで入手でき（中ボス固定
// mgc_sr01 は抽選除外、mgc_ur01 はUR枠＋初回完全手動クリア固定）、
// 限定11種は魔法の国限定召喚のみ。drawPool は無属性・おもちゃ通常召喚用。
export const MAGIC_SYSTEM = {
  chantSlots: 2, chantMaxRemaining: 10, // Phase31 詠唱10対応
  // Phase 43: 魔法陣は最大2つまで展開でき、Lv上限は3（効果は線形に増加）
  circleSlots: 2, circleMaxLevel: 3,
};
export const MAGIC_CIRCLES = [
  { circleId:'flame', name:'炎の魔法陣', color:'red', pattern:'flame',
    text:['スペルのダメージ+1', 'スペルのダメージ+2', 'スペルのダメージ+3'] },
  { circleId:'healing', name:'癒しの魔法陣', color:'green', pattern:'leaf',
    text:['自分のターン終了時、リーダーHPを2回復', '自分のターン終了時、リーダーHPを4回復', '自分のターン終了時、リーダーHPを6回復'] },
  { circleId:'knowledge', name:'知識の魔法陣', color:'blue', pattern:'book',
    text:['毎ターン最初のスペル使用時、1枚引く', '毎ターン最初のスペル使用時、2枚引く', '毎ターン最初のスペル使用時、3枚引く'] },
  { circleId:'amplification', name:'増幅の魔法陣', color:'purple', pattern:'spiral',
    text:['毎ターン最初のスペル使用時、魔力+1', '毎ターン最初のスペル使用時、魔力+2', '毎ターン最初のスペル使用時、魔力+3'] },
];
const mgc = (cardId, name, kind, rarity, cost, atk, hp, keywords, effects, text, extra = {}) =>
  ({ cardId, name, kind, faction:'magic', rarity, cost, atk, hp, keywords, effects, text,
     starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true, ...extra });
export const MAGIC_CARDS = [
  mgc('mgc_n01','魔導書の使い魔','unit','N',2,1,2,[],
    [fx('onSummon','none','generateCard',1,0,null,{ generateCardId:'mgc_t01' })],
    '登場時：「魔力の火花」1枚を手札に加える'),
  mgc('mgc_n02','学院の優等生','unit','N',2,2,2,[],
    [fx('onSummon','self','buffSelf',1,1,'chain>=2')],
    '登場時：魔力連鎖2以上なら自身を+1/+1'),
  mgc('mgc_n03','魔力喰らいの精霊','unit','N',3,2,3,[],
    [fx('onSpellPlay','self','buffSelf',1,0)],
    '自分がスペルを使用するたび、自身の攻撃力+1'),
  mgc('mgc_n04','見習い魔法使い','unit','N',5,4,5,[],
    [fx('onSummon','self','buffSelf',1,1,'chantingActive')],
    '登場時：詠唱中のカードがあるなら自身を+1/+1'),
  mgc('mgc_n05','初級火炎魔法','spell','N',1,null,null,[],
    [fx('onPlay','enemyUnit','damage',2)],
    '敵ユニット1体に2ダメージ'),
  mgc('mgc_n06','魔導書の解読','spell','N',2,null,null,[],
    [fx('onPlay','none','drawChain',1,2,null,{ chainThreshold:2 })],
    '1枚引く。魔力連鎖2以上なら代わりに2枚引く'),
  mgc('mgc_n07','魔力の矢','spell','N',2,null,null,[],
    [fx('onPlay','enemyAny','damageEnemyAny',2,4,null,{ chainThreshold:3 })],
    '敵1体に2ダメージ。魔力連鎖3以上なら代わりに4ダメージ'),
  mgc('mgc_n08','魔力の供給','spell','N',1,null,null,[],
    [fx('onPlay','none','gainMagicOrHeal',1,2)],
    '魔力+1。魔力ゲージが無い場合はリーダーHPを2回復'),
  mgc('mgc_n09','魔法の障壁','spell','N',3,null,null,[],
    [fx('onPlay','allyUnit','buffAndGuard',0,3)],
    '味方ユニット1体を+0/+3し、防壁を与える'),
  mgc('mgc_n10','癒しの光','spell','N',1,null,null,[],
    [fx('onChant','selfLeader','healLeader',3)],
    '詠唱1：自分のリーダーHPを3回復', { chantTurns:1 }),
  mgc('mgc_n11','氷結の予言','spell','N',3,null,null,[],
    [fx('onChant','allEnemyUnits','damage',2)],
    '詠唱1：敵ユニット全体に2ダメージ', { chantTurns:1 }),
  mgc('mgc_n12','魔法生物の召喚','spell','N',3,null,null,[],
    [fx('onChant','none','summonToken',1,0,null,{ tokenId:'mgc_t02' })],
    '詠唱2：4/4の魔法生物を1体召喚', { chantTurns:2 }),
  mgc('mgc_r01','魔導学院の研究者','unit','R',2,1,2,[],
    [fx('onSummon','allyChant','reduceChant',1)],
    '登場時：味方の詠唱1つのカウントを1減らす'),
  mgc('mgc_r02','連鎖の魔術師','unit','R',3,2,2,[],
    [fx('onSummon','none','generateCard',2,0,'chain>=2',{ generateCardId:'mgc_t01' })],
    '登場時：魔力連鎖2以上なら「魔力の火花」2枚を手札に加える'),
  mgc('mgc_r03','魔法陣の守護者','unit','R',3,2,3,['guard'],
    [fx('onSummon','self','buffSelf',1,2,'circleActive')],
    '防壁。魔法陣が設置されている場合、登場時に自身を+1/+2'),
  mgc('mgc_r04','魔力を宿す魔剣士','unit','R',4,3,3,['rush'],
    [fx('onSummon','self','buffSelf',2,0,'chain>=3')],
    '疾走。登場時：魔力連鎖3以上なら自身の攻撃力+2'),
  mgc('mgc_r05','禁書の管理人','unit','R',5,3,5,[],
    [fx('onSpellPlay','none','drawEvery3Spells',1)],
    '自分のターン中にスペルを3回使用するたび、1枚引く'),
  mgc('mgc_r06','詠唱促進','spell','R',1,null,null,[],
    [fx('onPlay','allyChant','reduceChant',1)],
    '味方の詠唱1つのカウントを1減らす'),
  mgc('mgc_r07','魔法妨害','spell','R',2,null,null,[],
    [fx('onPlay','enemyChant','delayChantDraw',1,1)],
    '敵の詠唱1つのカウントを1増やし、1枚引く'),
  mgc('mgc_r08','魔力収束','spell','R',3,null,null,[],
    [fx('onPlay','enemyAny','consumeChainDamage',0)],
    '魔力連鎖をすべて消費し、その数だけ敵1体にダメージ'),
  mgc('mgc_r09','魔法陣の強化','spell','R',2,null,null,[],
    [fx('onPlay','none','enhanceCircle',1)],
    '自分の魔法陣1つをLv+1する（未設置・全て最大Lvでは使用できない）'),
  mgc('mgc_r10','星降る魔法','spell','R',4,null,null,[],
    [fx('onChant','allEnemyUnits','damage',4)],
    '詠唱2：敵ユニット全体に4ダメージ', { chantTurns:2 }),
  mgc('mgc_r11','混沌の召喚術','spell','R',5,null,null,[],
    [fx('onChant','none','summonToken',2,0,null,{ tokenId:'mgc_t03' })],
    '詠唱2：3/3の魔法精霊を2体召喚', { chantTurns:2 }),
  // Phase 27: 中ボス固定報酬（撃破のたび、通常抽選・宝箱・イベント除外）
  mgc('mgc_sr01','魔導学院の主席研究官','unit','SR',3,2,3,[],
    [fx('onSummon','none','reduceAllChants',1)],
    '登場時：味方の詠唱すべてのカウントを1減らす',
    { bossReward:true, bossRewardKind:'midboss' }),
  mgc('mgc_sr02','連鎖を紡ぐ魔女','unit','SR',4,2,4,[],
    [fx('static','none','extraChainFirst',1)],
    '毎ターン最初のスペル使用時、魔力連鎖を追加で+1'),
  mgc('mgc_sr03','魔法陣の支配者','unit','SR',5,3,4,[],
    [fx('onSummon','none','enhanceCircleMax',0),
     fx('onTurnEnd','randomEnemyUnit','damageRandomEnemy',2,0,'circleActive')],
    '登場時：自分の魔法陣1つをLv+1。魔法陣がある場合、自分のターン終了時にランダムな敵ユニット1体に2ダメージ'),
  mgc('mgc_sr04','禁忌の解呪','spell','SR',3,null,null,[],
    [fx('onPlay','enemyChant','cancelEnemyChant',0,0,null,{ chainThreshold:3 })],
    '敵の詠唱1つを取消する。魔力連鎖3以上なら敵の魔法陣も破壊する'),
  // Phase 27: UR01 は最終ボスUR枠抽選＋初回完全手動クリア固定報酬で正式化
  mgc('mgc_ur01','禁書を統べる少女','unit','UR',7,5,6,[],
    [fx('onSummon','none','triggerAllChants',0),
     fx('onTurnEnd','none','chainBlast',3,0,'chain>=2')],
    '登場時：自分の詠唱すべてを即時発動。自分のターン終了時、魔力連鎖2以上なら敵リーダーと敵ユニット全体に3ダメージ',
    { bossReward:true, bossRewardKind:'finalboss' }),
  // Phase 31 新規通常ドロップ4種（繰り返し詠唱・リーダー付与）
  mgc('mgc_ur06','永劫の断罪','spell','UR',2,null,null,[],
    [fx('onChant','randomEnemyUnit','destroyRandomEnemyUnit',1)],
    '詠唱4：ランダムな敵フォロワー1体を破壊し、詠唱4を再開する（解除まで繰り返す）',
    { chantTurns:4, chantRepeat:true }),
  mgc('mgc_sr11','繰り返す災禍','spell','SR',4,null,null,[],
    [fx('onChant','allEnemyUnits','damage',4)],
    '詠唱3：敵フォロワーすべてに4ダメージ。詠唱3を再開する（解除まで繰り返す）',
    { chantTurns:3, chantRepeat:true }),
  mgc('mgc_sr12','魔力の奔流','spell','SR',5,null,null,[],
    [fx('onPlay','none','grantLeaderAura',1,0,null,
      { auraId:'magic-torrent', auraKind:'consumeMagicBlastAtTurnEnd' })],
    'リーダー付与：ターン終了時、蓄積魔力を全て消費し同値のダメージを敵リーダーと敵フォロワー全体に与える'),
  mgc('mgc_r12','魔導の刻印','spell','R',5,null,null,[],
    [fx('onPlay','enemyUnit','destroyUnit',0),
     fx('onPlay','none','grantLeaderAura',1,0,null,
       { auraId:'magic-mark', auraKind:'generateCardAtTurnStart',
         generateCardId:'mgc_t07' })],
    '敵フォロワー1体を破壊。リーダー付与：ターン開始時「魔導弾」1枚を手札に加える（重複しない）'),
  // Phase 34 新規通常ドロップ3種（蓄積魔力の消費）
  mgc('mgc_sr13','魔力の連弾','spell','SR',5,null,null,[],
    [fx('onPlay','allEnemyUnits','consumeMagicSequentialDamage',2)],
    '蓄積魔力を全て消費し、2倍のダメージを敵フォロワーへ召喚順に割り振る（余りは敵リーダーへ与えない）'),
  mgc('mgc_r13','魔晶の守護騎士','unit','R',3,2,2,['guard'],
    [fx('onTurnEnd','self','consumeMagicBuffSelfHp',1)],
    '防壁。自分のターン終了時、蓄積魔力を全て消費し、自身を+0/+Xする（Xは消費魔力）'),
  mgc('mgc_r14','閃光の魔導剣士','unit','R',4,3,3,[],
    [fx('onSummon','self','spendMagicBuffSelfRush',2,2)],
    '登場時：魔力が2以上なら魔力を2消費し、自身を+2/+0して疾走を付与する'),
];
export const MAGIC_LIMITED_CARDS = [
  mgc('mgc_sr05','翠玉の魔導騎士','unit','SR',3,3,2,['rush'],
    [fx('onSummon','self','buffSelf',0,2,'circleActive')],
    '疾走。魔法陣がある場合、登場時に自身を+0/+2',
    { acquisition:'limited-gacha', limitedGachaId:'limited-magic' }),
  mgc('mgc_sr06','魔力を写す双子','unit','SR',3,2,2,[],
    [fx('onSummon','none','copyLastSpell',0,0,null,{ maxCost:2 })],
    '登場時：このターン最後に使用したコスト2以下のスペル1枚をコピーして手札に加える',
    { acquisition:'limited-gacha', limitedGachaId:'limited-magic' }),
  mgc('mgc_sr07','星詠みの預言者','unit','SR',4,2,4,[],
    [fx('static','none','chantResolveDrawBuff',1,1)],
    '自分の詠唱スペルが発動するたび、1枚引き、自身を+1/+1',
    { acquisition:'limited-gacha', limitedGachaId:'limited-magic' }),
  mgc('mgc_sr08','禁書の欠片','spell','SR',2,null,null,[],
    [fx('onPlay','handSpell','drawAndReduceHandSpell',2,1,null,{ chainThreshold:3 })],
    '2枚引く。魔力連鎖3以上なら手札のスペル1枚のコストを1減らす（最低1）',
    { acquisition:'limited-gacha', limitedGachaId:'limited-magic' }),
  mgc('mgc_sr09','魔力反転','spell','SR',3,null,null,[],
    [fx('onPlay','enemyUnit','swapAtkHp',2,0,null,{ chainThreshold:3 })],
    '敵ユニット1体の攻撃力とHPを入れ替える。魔力連鎖3以上なら追加で2ダメージ',
    { acquisition:'limited-gacha', limitedGachaId:'limited-magic' }),
  mgc('mgc_sr10','魔女の契約','spell','SR',4,null,null,[],
    [fx('onChant','selfLeader','damageSelfLeader',3),
     fx('onChant','none','summonToken',1,0,null,{ tokenId:'mgc_t04' })],
    '詠唱1：自分のリーダーに3ダメージを与え、疾走を持つ5/5の契約魔人を召喚',
    { chantTurns:1, acquisition:'limited-gacha', limitedGachaId:'limited-magic' }),
  mgc('mgc_ur02','永遠の魔導書','spell','UR',4,null,null,[],
    [fx('onPlay','none','grantLeaderAura',1,0,null,
      { auraId:'eternal-grimoire', auraKind:'drawEvery3Spells' })],
    '戦闘終了まで、自分のターン中にスペルを3回使用するたび1枚引く（重複しない）',
    { acquisition:'limited-gacha', limitedGachaId:'limited-magic' }),
  mgc('mgc_ur03','魔力の根源・アルカナ','unit','UR',6,4,6,[],
    [fx('onSummon','none','enhanceCircleMaxAndRefill',0),
     fx('onTurnEnd','allEnemyUnits','circleCountBlast',3,0,'circleActive')],
    '登場時：魔法陣1つをLv+1し魔力を最大まで回復。ターン終了時、敵全体に3×魔法陣の数のダメージ',
    { acquisition:'limited-gacha', limitedGachaId:'limited-magic' }),
  mgc('mgc_ur04','天穹を裂く大魔法','spell','UR',6,null,null,[],
    [fx('onChant','allEnemyUnits','damage',8),
     fx('onChant','enemyLeader','damageLeader',6)],
    '詠唱3：敵ユニット全体に8ダメージ、敵リーダーに6ダメージ。詠唱開始時に魔力連鎖4以上なら詠唱2',
    { chantTurns:3, chantChainDiscount:{ threshold:4, turns:2 },
      acquisition:'limited-gacha', limitedGachaId:'limited-magic' }),
  mgc('mgc_ur05','世界改変の儀式','spell','UR',8,null,null,[],
    [fx('onPlay','allEnemyUnits','banishAllEnemy',0),
     fx('onPlay','none','triggerAllChants',0),
     fx('onPlay','none','enhanceCircleMax',0)],
    '敵ユニット全体を消滅させ、自分の詠唱すべてを即時発動し、自分の魔法陣1つをLv+1する',
    { acquisition:'limited-gacha', limitedGachaId:'limited-magic' }),
  // Phase 31 ガチャ限定UR（通常ドロップ混入なし）
  mgc('mgc_ur07','世界終焉の大魔法','spell','UR',8,null,null,[],
    [fx('onChant','allEnemyUnits','damage',15),
     fx('onChant','enemyLeader','damageLeader',15)],
    '詠唱10：敵リーダーと敵フォロワーすべてに15ダメージ',
    { chantTurns:10, acquisition:'limited-gacha', limitedGachaId:'limited-magic' }),
];
export const MAGIC_LIMITED_CARD_IDS = MAGIC_LIMITED_CARDS.map(c => c.cardId);
// 生成専用（収集・ガチャ・通常デッキ構築の対象外）
export const MAGIC_TOKEN_CARDS = [
  { cardId:'mgc_t01', name:'魔力の火花', kind:'spell', faction:'magic', rarity:'TOKEN', cost:1, atk:null, hp:null, keywords:[],
    effects:[fx('onPlay','enemyUnit','damage',1)], text:'敵ユニット1体に1ダメージ',
    starter:0, drawPool:false, collectible:false, token:true, provisionalArt:true },
  { cardId:'mgc_t02', name:'召喚された魔法生物', kind:'unit', faction:'magic', rarity:'TOKEN', cost:0, atk:4, hp:4, keywords:[],
    effects:[], text:'', starter:0, drawPool:false, collectible:false, token:true, provisionalArt:true },
  { cardId:'mgc_t03', name:'混沌の魔法精霊', kind:'unit', faction:'magic', rarity:'TOKEN', cost:0, atk:3, hp:3, keywords:[],
    effects:[], text:'', starter:0, drawPool:false, collectible:false, token:true, provisionalArt:true },
  { cardId:'mgc_t04', name:'契約魔人', kind:'unit', faction:'magic', rarity:'TOKEN', cost:0, atk:5, hp:5, keywords:['rush'],
    effects:[], text:'疾走', starter:0, drawPool:false, collectible:false, token:true, provisionalArt:true },
  // Phase 21 中ボス固有能力「禁書解放」の生成詠唱（デッキ・収集・抽選対象外。
  // 戦闘開始時に敵側へ設置され、詠唱妨害の対象になる汎用効果）
  { cardId:'mgc_t05', name:'禁書解放', kind:'spell', faction:'magic', rarity:'TOKEN', cost:0, atk:null, hp:null, keywords:[],
    effects:[fx('onChant','allEnemyUnits','damage',3)],
    text:'詠唱3：敵フォロワー全体に3ダメージ',
    starter:0, drawPool:false, collectible:false, token:true, provisionalArt:true,
    chantTurns:3 },
  // Phase 24 最終ボス覚醒「世界改変の詠唱」（生成専用）。
  // 効果・詠唱ターンは仮値（判断待ち）。ボス自身の短縮・即時発動対象外は
  // エンジン側の protectedFromOwner フラグで汎用実装する。
  { cardId:'mgc_t06', name:'世界改変の詠唱', kind:'spell', faction:'magic', rarity:'TOKEN', cost:0, atk:null, hp:null, keywords:[],
    effects:[fx('onChant','allEnemyUnits','banishAllEnemy',0),
             fx('onChant','none','enhanceCircleMax',0)],
    text:'詠唱3：敵フォロワー全体を消滅させ、自分の魔法陣1つをLv+1する（仮効果）',
    starter:0, drawPool:false, collectible:false, token:true, provisionalArt:true,
    chantTurns:3 },
  // Phase 31 魔導の刻印の生成専用スペル
  { cardId:'mgc_t07', name:'魔導弾', kind:'spell', faction:'magic', rarity:'TOKEN', cost:1, atk:null, hp:null, keywords:[],
    effects:[fx('onPlay','enemyAny','damageEnemyAny',2,2,null,{ chainThreshold:0 })],
    text:'敵リーダーまたは敵フォロワー1体に2ダメージ',
    starter:0, drawPool:false, collectible:false, token:true, provisionalArt:true },
];


// ---- Phase 48 月影の国（第3の国・基盤実装。画像は仮素材、性能は初期調整値） ----
// 昼夜・二重形態・自傷・吸血・血晶・血の契約はエンジンの汎用システムで処理する。
// カードIDは固定し、通常/昼/夜イラスト・立ち絵は assets.js 側で個別指定する。
export const MOONSHADOW_SYSTEM = {
  naturalSwitchRounds: 2, // 2ラウンドごとに自然切替
  bloodCrystal: { initial: 1, max: 5, gainPerTurnCap: 3 },
};
const moon = (cardId, name, kind, rarity, cost, atk, hp, keywords, effects, text, extra = {}) =>
  ({ cardId, name, kind, faction:'moonshadow', rarity, cost, atk, hp, keywords, effects, text,
     starter:0, drawPool:false, collectible:true, token:false, provisionalArt:true, ...extra });
const dual = (day, night) => ({ dualForm: { day, night } });
export const MOONSHADOW_CARDS = [
  moon('moon_n01','夜に怯える街の少女','unit','N',1,1,2,[],
    [fx('onSummon','selfLeader','healLeader',1,0,'day')],
    '登場時：昼なら自分のリーダーのHPを1回復する'),
  moon('moon_n02','白銀の見習い騎士','unit','N',2,2,2,[],[],
    '昼の間、防壁を持つ',
    { conditionalKeywords:[{ keyword:'guard', phase:'day' }] }),
  moon('moon_n03','紅月のコウモリ','unit','N',1,1,1,[],[],
    '夜の間、吸血を持つ',
    { conditionalKeywords:[{ keyword:'lifesteal', phase:'night' }] }),
  moon('moon_n04','血に飢えた眷属','unit','N',2,3,3,[],
    [fx('onSummon','selfLeader','damageSelfLeader',2)],
    '登場時：自分のリーダーに2ダメージ（自傷）'),
  moon('moon_n05','王都の使用人','unit','N',3,2,3,[],[],
    '擬態：昼は2/3。夜は3/3になり、吸血を持つ',
    dual({ atk:2, hp:3, keywords:[] }, { atk:3, hp:3, keywords:['lifesteal'] })),
  moon('moon_n06','薔薇園の庭師','unit','N',3,2,4,[],
    [fx('onTurnEnd','selfLeader','healLeader',2,0,'day')],
    '自分のターン終了時：昼なら自分のリーダーのHPを2回復する'),
  moon('moon_n07','血の魔弾','spell','N',1,null,null,[],
    [fx('onPlay','selfLeader','damageSelfLeader',1),
     fx('onPlay','enemyUnit','damage',3)],
    '自分のリーダーに1ダメージ（自傷）。敵フォロワー1体に3ダメージ'),
  moon('moon_n08','月明かりの祝福','spell','N',2,null,null,[],
    [fx('onPlay','selfLeader','healLeaderByPhase',3,5)],
    '自分のリーダーのHPを3回復する。夜なら代わりに5回復する'),
  moon('moon_n09','夜の訪れ','spell','N',2,null,null,[],
    [fx('onPlay','none','setDayNight',0,0,null,{ phase:'night' }),
     fx('onPlay','none','draw',1)],
    '戦場を夜に変更する。カードを1枚ドローする'),
  moon('moon_n10','朝焼けの祈り','spell','N',2,null,null,[],
    [fx('onPlay','none','setDayNight',0,0,null,{ phase:'day' }),
     fx('onPlay','selfLeader','healLeader',2)],
    '戦場を昼に変更する。自分のリーダーのHPを2回復する'),
  moon('moon_r01','薔薇園の令嬢','unit','R',3,2,3,[],
    [fx('onTurnEnd','selfLeader','healLeader',1,0,'day')],
    '擬態：昼は2/3で、自分のターン終了時にリーダーのHPを1回復する。夜は4/3になり、吸血を持つ',
    dual({ atk:2, hp:3, keywords:[] }, { atk:4, hp:3, keywords:['lifesteal'] })),
  moon('moon_r02','白銀の聖騎士','unit','R',4,3,5,['guard'],
    [fx('onSummon','enemyUnit','damage',3,0,'day')],
    '防壁。登場時：昼なら敵フォロワー1体に3ダメージ'),
  moon('moon_r03','紅月の狩人','unit','R',3,3,2,[],[],
    '夜の間、疾走を持つ',
    { conditionalKeywords:[{ keyword:'rush', phase:'night' }] }),
  moon('moon_r04','血晶の管理人','unit','R',2,2,2,[],
    [fx('onSummon','none','gainBloodCrystalOrHeal',1,2)],
    '登場時：血晶+1。血晶ゲージを持たない場合、自分のリーダーのHPを2回復する'),
  moon('moon_r05','仮面の伯爵','unit','R',4,3,4,[],
    [fx('onTurnEnd','none','selfHarmAndDraw',1,1,'night')],
    '擬態：昼は3/4。夜は5/4になる。自分のターン終了時、夜なら自分のリーダーに1ダメージを与え、カードを1枚ドローする',
    dual({ atk:3, hp:4, keywords:[] }, { atk:5, hp:4, keywords:[] })),
  moon('moon_r06','追放された混血児','unit','R',3,2,3,[],
    [fx('onSelfHarm','self','buffSelf',1,1)],
    '場にいる間、自分のリーダーが自傷するたび、自身を+1/+1する'),
  moon('moon_r07','血の供物','spell','R',2,null,null,[],
    [fx('onPlay','selfLeader','damageSelfLeader',2),
     fx('onPlay','none','draw',2)],
    '自分のリーダーに2ダメージ（自傷）。カードを2枚ドローする'),
  moon('moon_r08','吸血の烙印','spell','R',2,null,null,[],
    [fx('onPlay','allyUnit','buffAndKeyword',1,1,null,{ keyword:'lifesteal' })],
    '味方フォロワー1体を+1/+1し、吸血を付与する'),
  moon('moon_r09','不死の契約','spell','R',3,null,null,[],
    [fx('onPlay','selfLeader','grantLeaderAura',1,0,null,
      { auraId:'undying-contract', auraKind:'healAtTurnEnd' })],
    '血の契約：自分のリーダーに「自分のターン終了時、HPを1回復する」を付与する（戦闘終了まで・重複不可）'),
  moon('moon_r10','白銀の制裁','spell','R',4,null,null,[],
    [fx('onPlay','allEnemyUnits','damageAllEnemyByPhase',3,2)],
    '敵フォロワーすべてに2ダメージ。昼なら代わりに3ダメージ'),
  moon('moon_sr01','仮面舞踏会の女主人','unit','SR',5,3,5,[],
    [fx('onTurnEnd','none','summonCardCopy',1,0,'day',{ summonCardId:'moon_n05' }),
     fx('onTurnEnd','none','summonCardCopy',2,0,'night',{ summonCardId:'moon_n03' })],
    '擬態：昼は3/5で、自分のターン終了時に王都の使用人を1体召喚する。夜は5/5で吸血を持ち、自分のターン終了時に紅月のコウモリを2体召喚する',
    dual({ atk:3, hp:5, keywords:[] }, { atk:5, hp:5, keywords:['lifesteal'] })),
  moon('moon_sr02','血狂いの処刑人','unit','SR',4,3,4,[],
    [fx('onSelfHarm','randomEnemyUnit','damageRandomEnemyOrLeader',2,1)],
    '自分のリーダーが自傷するたび、ランダムな敵フォロワー1体に2ダメージ。敵フォロワーがいない場合、代わりに敵リーダーに1ダメージ'),
  moon('moon_sr03','月影を操る魔女','unit','SR',3,2,3,[],
    [fx('onSummon','none','toggleDayNight',0),
     fx('onDayNightChange','none','draw',1)],
    '登場時：戦場の昼夜を切り替える。場にいる間、昼夜が切り替わるたび、カードを1枚ドローする'),
  moon('moon_sr04','紅月の契約','spell','SR',4,null,null,[],
    [fx('onPlay','selfLeader','grantLeaderAura',2,0,null,
      { auraId:'red-moon-contract', auraKind:'redMoonContract' })],
    '血の契約：自分のターン終了時、夜なら敵リーダーに2ダメージを与え、自分のリーダーのHPを2回復する（戦闘終了まで・重複不可）'),
  moon('moon_sr05','血晶の奔流','spell','SR',3,null,null,[],
    [fx('onPlay','randomEnemyUnit','bloodCrystalBlast',2)],
    '血晶をすべて消費する。消費した血晶1個につき、ランダムな敵フォロワー1体に2ダメージを与える処理を繰り返す。血晶がない場合、敵フォロワー1体に2ダメージを与える'),
  moon('moon_ur01','紅月の吸血姫','unit','UR',7,4,6,[],
    [fx('onSummon','none','chooseDayNight',0),
     fx('onTurnEnd','selfLeader','healLeader',3,0,'day'),
     fx('static','otherAllies','grantKeyword',0,0,'night',{ keyword:'lifesteal' })],
    '登場時：戦場を昼または夜に変更できる。擬態：昼は4/6で防壁を持ち、自分のターン終了時に自分のリーダーのHPを3回復する。夜は7/6で疾走と吸血を持ち、自分以外の味方フォロワーすべてに吸血を付与する',
    dual({ atk:4, hp:6, keywords:['guard'] },
         { atk:7, hp:6, keywords:['rush','lifesteal'] })),
  moon('moon_ur02','白銀の聖女','unit','UR',6,4,6,['guard'],
    [fx('onSummon','none','setDayNight',0,0,null,{ phase:'day' }),
     fx('onSummon','selfLeader','healLeader',5),
     fx('onSummon','allEnemyUnits','damage',3),
     fx('onTurnEnd','allAllies','buffAllies',0,1,'day')],
    '防壁。登場時：戦場を昼に変更し、自分のリーダーのHPを5回復し、敵フォロワーすべてに3ダメージ。自分のターン終了時、昼なら味方フォロワーすべてを+0/+1する'),
  moon('moon_ur03','原初の吸血鬼','unit','UR',5,3,5,[],
    [fx('onSummon','selfLeader','damageSelfLeader',3)],
    '登場時：自分のリーダーに3ダメージ（自傷）。自分のリーダーが自傷した累計回数1回につき+2/+0を持つ。自傷回数が3回以上なら疾走を持つ。夜の間、防壁貫通を持つ',
    { selfHarmAtkBonus:2, selfHarmRushThreshold:3,
      conditionalKeywords:[{ keyword:'guardPierce', phase:'night' }] }),
  moon('moon_ur04','永遠の紅月','spell','UR',6,null,null,[],
    [fx('onPlay','none','setDayNight',0,0,null,{ phase:'night' }),
     fx('onPlay','none','stopNaturalDayNight',0),
     fx('onPlay','allAllies','buffAllies',2,2),
     fx('onPlay','allEnemyUnits','damage',3)],
    '戦場を夜に変更する。次の自分のターン終了時まで自然経過による昼夜切替を停止する。味方フォロワーすべてを+2/+2する。敵フォロワーすべてに3ダメージ'),
  moon('moon_ur05','原初の血契約','spell','UR',5,null,null,[],
    [fx('onPlay','selfLeader','grantLeaderAura',2,0,null,
      { auraId:'primal-blood-contract', auraKind:'primalBloodContract' })],
    '血の契約：自分のターン開始時、自分のリーダーに2ダメージ。自分のリーダーが自傷するたび、敵リーダーに1ダメージ。自分のターン終了時、夜なら自分のリーダーのHPを2回復する（戦闘終了まで・重複不可）'),
];
export const MOONSHADOW_LIMITED_CARDS = [
  moon('moon_gsr01','永夜のカウントダウン','spell','SR',5,null,null,[],
    [fx('onPlay','none','nightTurnBlast',1)],
    'この戦闘中に自分が経験した夜の累計ターン数と同じダメージを、敵リーダーと敵フォロワーすべてに与える',
    { acquisition:'limited-gacha', limitedGachaId:'limited-moonshadow' }),
  moon('moon_gsr02','白銀騎士団の総進撃','spell','SR',8,null,null,[],
    [fx('onPlay','none','fillBoardKnightsBuffHeal',3,2,null,{ summonCardId:'moon_t01' })],
    '昼の間のみ使用可能。自分の盤面が埋まるまで白銀騎士（3/3）を召喚する。味方フォロワーすべてを+0/+2する。自分のリーダーのHPを3回復する',
    { playablePhase:'day', acquisition:'limited-gacha', limitedGachaId:'limited-moonshadow' }),
  moon('moon_gsr03','偽りの聖女・ヴェルリア','unit','SR',5,5,5,[],
    [fx('onSummon','enemyLeader','healEnemyLeader',3,0,'day'),
     fx('onSummon','otherAllies','buffOtherAlliesGuard',0,2,'day'),
     fx('onSummon','enemyLeader','damageLeader',5,0,'night'),
     fx('onSummon','allEnemyUnits','damage',3,0,'night')],
    '登場時：昼なら敵リーダーのHPを3回復し、自分以外の味方フォロワーすべてを+0/+2して防壁を付与する。夜なら敵リーダーに5ダメージ、敵フォロワーすべてに3ダメージ',
    { acquisition:'limited-gacha', limitedGachaId:'limited-moonshadow' }),
  moon('moon_gur01','白夜と紅月の守護姫','unit','UR',7,5,5,[],
    [fx('onSummon','none','moonGuardianSummon',2,3,'day',{ maxCost:3 }),
     fx('onSummon','enemyUnit','destroyUpToTwoEnemyUnits',2,0,'night')],
    '登場時：昼なら自分の墓地から3コスト以下のフォロワーをランダムに2体召喚し（重複選択可能・墓地は消費せず登場時効果は発動しない）、+0/+2して防壁を付与する。夜なら敵フォロワーを最大2体選択して破壊する',
    { acquisition:'limited-gacha', limitedGachaId:'limited-moonshadow' }),
  moon('moon_gur02','血禍の支配者','unit','UR',7,5,5,[],
    [fx('onSummon','selfLeader','grantLeaderAura',1,0,null,
      { auraId:'blood-calamity', auraKind:'bloodCalamity' }),
     fx('onSummon','selfLeader','damageSelfLeader',3),
     fx('onSummon','allEnemyUnits','damage',3)],
    '登場時：自分のリーダーに血の契約「自分のリーダーが自傷するたび、そのダメージと同じ数値のダメージを敵フォロワーに割り振る。敵フォロワーがいない場合、敵リーダーにダメージを与える」を付与する。付与後、自分のリーダーに3ダメージ（自傷）。さらに敵フォロワーすべてに3ダメージ',
    { acquisition:'limited-gacha', limitedGachaId:'limited-moonshadow' }),
  moon('moon_gur03','終夜の執行者・ノクティス','unit','UR',8,6,6,['rush'],
    [fx('onSummon','allEnemyUnits','destroyAllEnemyUnits',0)],
    '疾走。夜の間のみ使用可能。登場時：敵フォロワーすべてを破壊する',
    { playablePhase:'night', acquisition:'limited-gacha', limitedGachaId:'limited-moonshadow' }),
];
export const MOONSHADOW_LIMITED_CARD_IDS = MOONSHADOW_LIMITED_CARDS.map(c => c.cardId);
export const MOONSHADOW_TOKEN_CARDS = [
  { cardId:'moon_t01', name:'白銀騎士', kind:'unit', faction:'moonshadow', rarity:'TOKEN', cost:0, atk:3, hp:3, keywords:[], effects:[], text:'',
    starter:0, drawPool:false, collectible:false, token:true, provisionalArt:true },
];

export const NEUTRAL_LIMITED_CARD_IDS = NEUTRAL_LIMITED_CARDS.map(c => c.cardId);
export const LIMITED_GACHA_CARD_IDS = [
  ...TOY_LIMITED_CARDS.map(c => c.cardId), ...NEUTRAL_LIMITED_CARD_IDS,
  ...MAGIC_LIMITED_CARD_IDS, ...MOONSHADOW_LIMITED_CARD_IDS];
export const isLimitedGachaCard = cardId =>
  LIMITED_GACHA_CARD_IDS.includes(cardId);

// 生成トークン（収集・抽選・デッキ構築対象外）
export const TOKEN_CARDS = [
  { cardId:'toy_t01', name:'小型人形', kind:'unit', faction:'toy', rarity:'TOKEN', cost:0, atk:1, hp:1, keywords:[], effects:[], text:'', starter:0, drawPool:false, collectible:false, token:true },
  { cardId:'toy_t02', name:'小型ぬいぐるみ', kind:'unit', faction:'toy', rarity:'TOKEN', cost:0, atk:1, hp:3, keywords:['guard'], effects:[], text:'防壁', starter:0, drawPool:false, collectible:false, token:true },
  // Phase 04.2 人形合成の生成トークン（敵専用能力。編成・恒久強化・収集・召喚抽選の対象外）
  { cardId:'toy_t03', name:'合体人形', kind:'unit', faction:'toy', rarity:'TOKEN', cost:0, atk:3, hp:3, keywords:['rush'], effects:[], text:'即時攻撃（疾走）', starter:0, drawPool:false, collectible:false, token:true },
  // Beta 0.2 変身先専用トークン
  { cardId:'toy_t04', name:'防壁人形', kind:'unit', faction:'toy', rarity:'TOKEN', cost:0, atk:3, hp:3, keywords:['guard'], effects:[], text:'防壁', starter:0, drawPool:false, collectible:false, token:true, provisionalArt:true },
];

// 種族・カテゴリタグ（国属性とは別。将来の玩具/機械/兵士/魔法使い/旅人等を参照可能にする）
export const CARD_TAGS = {
  neu_u01:['soldier'], neu_u02:['soldier'], neu_u03:['traveler'], neu_u04:['traveler'],
  neu_u05:['soldier'], neu_u06:['soldier'], neu_u07:['soldier'], neu_u08:['mage'],
  neu_u09:['soldier','traveler'], neu_u10:['mage'], neu_u11:['traveler'],
  neu_u12:['mage','traveler'], neu_u13:['mage'],
  toy_u01:['toy','soldier'], toy_u02:['toy'], toy_u03:['toy','doll','machine'],
  toy_u04:['toy','doll'], toy_u05:['toy','machine'], toy_u06:['toy','machine','soldier'],
  toy_u07:['toy','doll'], toy_u08:['toy'], toy_u09:['toy','doll'], toy_u10:['toy'],
  toy_u11:['toy'], toy_u12:['toy','mage'], toy_u13:['toy','doll','soldier'],
  toy_u14:['toy'], toy_u15:['toy','doll'], toy_u16:['toy','doll'], toy_u17:['toy','mage'],
  toy_u18:['toy','doll'], toy_u19:['toy','doll'], toy_u20:['toy','doll'],
  toy_u21:['toy','doll','soldier'], toy_u22:['toy','doll'],
  neu_l03:['soldier'], neu_l04:['traveler'], neu_l05:['mage'],
  neu_l07:['traveler'], neu_l09:['soldier','traveler'], neu_l11:['mage','traveler'],
  toy_t01:['toy','doll'], toy_t02:['toy'], toy_t03:['toy','doll'], toy_t04:['toy','doll'],
  moon_n02:['soldier'], moon_r02:['soldier'], moon_gsr03:['mage'],
  moon_ur02:['mage'], moon_t01:['soldier'],
};
export const TAG_LABELS = { doll:'人形', toy:'玩具', machine:'機械', soldier:'兵士', mage:'魔法使い', traveler:'旅人' };
for (const c of [...NEUTRAL_CARDS, ...TOY_CARDS, ...TOY_LIMITED_CARDS, ...NEUTRAL_LIMITED_CARDS, ...MAGIC_CARDS, ...MAGIC_LIMITED_CARDS, ...MOONSHADOW_CARDS, ...MOONSHADOW_LIMITED_CARDS, ...TOKEN_CARDS, ...MAGIC_TOKEN_CARDS, ...MOONSHADOW_TOKEN_CARDS]) {
  c.tags = CARD_TAGS[c.cardId] ?? [];
  c.assetId = `card.${c.cardId}`; // 安定素材ID（画像のみ差し替え可能）
  if (c.provisionalArt === undefined) c.provisionalArt = false;
  // 入手経路は所属国（faction）と分離管理する。限定召喚カードは
  // acquisition:'limited-gacha' を明示し、通常プール生成から除外する。
  if (c.acquisition === undefined)
    c.acquisition = c.token ? 'token' : c.bossReward ? 'boss-reward' : 'standard';
}
// CARDS = 全マスター（無属性24＋おもちゃ26＋おもちゃ限定7＋無属性限定12＋
// 魔法32＋魔法限定11＋トークン4＋魔法生成7 = 122種（Phase31新規6種含む））
export const CARDS = [...NEUTRAL_CARDS, ...TOY_CARDS, ...TOY_LIMITED_CARDS,
  ...NEUTRAL_LIMITED_CARDS, ...MAGIC_CARDS, ...MAGIC_LIMITED_CARDS,
  ...MOONSHADOW_CARDS, ...MOONSHADOW_LIMITED_CARDS,
  ...TOKEN_CARDS, ...MAGIC_TOKEN_CARDS, ...MOONSHADOW_TOKEN_CARDS];
export const COLLECTIBLE_CARDS = CARDS.filter(c => c.collectible); // 115種（従来69＋魔法46、Phase34）
// Phase 30: カード所属国マスター。検索・フィルターの国選択肢はここから生成する。
// 新国追加時はここへ1件追加し、カードの faction を合わせるだけで
// デッキ編成・工房・冒険中編集など全画面の国フィルターへ反映される。
export const CARD_FACTION_DEFS = [
  { id: 'neutral', label: '無属性', countryName: '無属性' },
  { id: 'toy', label: 'おもちゃ', countryName: 'おもちゃの国' },
  { id: 'magic', label: '魔法', countryName: '魔法の国' },
  { id: 'moonshadow', label: '月影', countryName: '月影の国' },
];
export const CARD_FACTION_LABELS = Object.fromEntries(
  CARD_FACTION_DEFS.map(f => [f.id, f.label]));
export const cardFactionDef = faction =>
  CARD_FACTION_DEFS.find(f => f.id === faction) || null;
// 国フィルター選択肢（先頭は全件）。allLabel は画面ごとの表記（全国／国）。
export const factionFilterOptions = (allLabel = '全国') => [
  ['all', allLabel],
  ...CARD_FACTION_DEFS.map(f => [f.id, f.label]),
];
// キーワード検索用: 所属国の短縮名・正式名でもカードが見つかるようにする
export const cardFactionSearchText = card => {
  const def = cardFactionDef(card?.faction);
  return def ? `${def.label} ${def.countryName}` : '';
};
export const DRAW_POOL_CARDS = CARDS.filter(c => c.drawPool); // 無属性24＋おもちゃ25 = 49種（toy_u08は中ボス報酬）
export const CARD_MAP = Object.fromEntries(CARDS.map(c => [c.cardId, c]));
export function getCard(cardId) {
  const c = CARD_MAP[cardId];
  if (!c) throw new Error(`unknown cardId: ${cardId}`);
  return c;
}
export const PLAYER_DECK = NEUTRAL_CARDS.flatMap(c => Array(c.starter).fill(c.cardId));
export const ENEMY_DECK = [
  ...Array(3).fill('neu_u01'), ...Array(3).fill('neu_u02'), ...Array(3).fill('neu_u03'),
  ...Array(2).fill('neu_u04'), ...Array(3).fill('neu_u06'), ...Array(2).fill('neu_u07'),
  ...Array(2).fill('neu_s01'), 'neu_s03', 'neu_s04',
];

// 既存2人（Phase 01.1互換。デフォルト leaders=[traveler, lost-paper-soldier]）
export const LEADERS = [
  { leaderId:'traveler', name:'絵本の旅人', maxHp:30,
    passive:{ trigger:'battleStart', target:'selfLeader', condition:null, effect:'healLeader', value:2, text:'戦闘開始時（マリガン後）にHPを2回復（上限は最大HP）' },
    active:{ name:'ページをめくる', trigger:'active', target:'none', condition:null, effect:'draw', value:1, cost:2, oncePerTurn:true, text:'2マナ：1枚引く（1ターン1回）' } },
  { leaderId:'lost-paper-soldier', name:'迷子の紙兵', maxHp:14, passive:null, active:null },
];

export const DOLL_GIRL_LEADER = {
  leaderId:'doll-girl', name:'人形の少女', maxHp:28,
  passive:{ trigger:'battleStart', target:'none', condition:null, effect:'summonToken', value:1, tokenId:'toy_t01',
    text:'戦闘開始時（マリガン後）に小型人形1体を召喚。味方のデッキ由来ユニット破壊ごとに修理ゲージ+1（最大5、トークンは加算しない）' },
  active:{ name:'もう一度、一緒に', trigger:'active', target:'graveyardUnit', condition:null, effect:'resurrect',
    value:1, maxCost:3, cost:0, gaugeCost:5, gaugeMax:5, oncePerTurn:true,
    text:'修理ゲージ5消費：墓地のコスト3以下の味方ユニット1体を選び再召喚（マナ0、自ターン1回）' },
};

// 敵リーダー定義（指示書6.1の初期HP。ボス特殊行動は config.boss で有効化する）
export const ENEMY_LEADERS = [
  { leaderId:'lost-paper-soldier', name:'迷子の紙兵', maxHp:14, passive:null, active:null, enemyKind:'normal' },
  { leaderId:'plush-gatekeeper', name:'ぬいぐるみの門番', maxHp:12, passive:null, active:null, enemyKind:'normal' },
  { leaderId:'windup-playmate', name:'ぜんまいの遊び相手', maxHp:14, passive:null, active:null, enemyKind:'normal' },
  { leaderId:'toy-train-conductor', name:'玩具列車の車掌', maxHp:20, passive:null, active:null, enemyKind:'elite' },
  { leaderId:'clockwork-knight-captain', name:'からくり騎士団長', maxHp:22, passive:null, active:null, enemyKind:'elite' },
  { leaderId:'plush-guardian', name:'ぬいぐるみの守護者', maxHp:18, passive:null, active:null, enemyKind:'mid-boss' },
  { leaderId:'forgotten-doll-girl', name:'忘れられた人形の少女', maxHp:32, passive:null, active:null, enemyKind:'final-boss' },
];

// 魔法の国リーダー（正式名「天才魔法少女」。攻略後加入の接続点。通常選択には出さない）
export const MAGIC_LEADER = {
  leaderId:'magic-girl', name:'天才魔法少女', maxHp:28, countryId:'magic',
  magicPower:{ initial:1, max:5 },
  passive:{ name:'魔導の探求', trigger:'onSpellPlay', target:'none', condition:null,
    effect:'gainMagic', value:1,
    text:'スペルを使用するたび魔力+1（魔力はターンをまたいで保持）' },
  active:{ name:'魔法陣展開', trigger:'active', target:'magicCircle', condition:null,
    effect:'installMagicCircle', value:1, cost:0, magicCost:3, oncePerTurn:true,
    text:'魔力3消費：魔法陣（炎／癒し／知識／増幅）から1つを選んで設置（1ターン1回）' },
};

// Phase 55 リーダー「血の女王ロザリア」確定能力（2026-12-26）。
// 従来名ロゼリア・ヴァルクレアから表示名変更（内部ID roselia 維持）。
// 敵（最終ボス）の名前は「ロゼリア・ヴァルクレア」のまま変更しない（確定）。
// 初期HP30、血晶初期1・最大5（獲得は自傷・吸血、1ターン上限3）。
// パッシブ「二つの血統」＋アクティブ4種選択式（A案：毎ターン1つだけ）。
// スキル名は仮称。最終ボス（roselia-final-boss）はPhase 54確定仕様のまま別管理。
export const ROSELIA_ACTIVES = [
  { skillId:'blood-price', name:'血の代償', trigger:'active', target:'none',
    condition:null, effect:'roseliaBloodPrice', value:1, cost:0,
    bloodCrystalCost:1, oncePerTurn:true, summary:'自傷1・1ドロー',
    text:'血晶1消費：自分のリーダーに1ダメージ。カードを1枚引く' },
  { skillId:'day-night-boundary', name:'昼夜の境界', trigger:'active',
    target:'none', condition:null, effect:'roseliaToggleDayNight', value:1,
    cost:0, bloodCrystalCost:1, oncePerTurn:true, summary:'昼夜切替',
    text:'血晶1消費：戦場の昼夜を切り替える' },
  { skillId:'crimson-blessing', name:'紅月の祝福', trigger:'active',
    target:'allyUnit', condition:null, effect:'roseliaCrimsonBlessing',
    value:1, cost:0, bloodCrystalCost:2, oncePerTurn:true,
    summary:'+1/+1・吸血付与',
    text:'血晶2消費：味方フォロワー1体を+1/+1し、吸血を付与する' },
  { skillId:'blood-crystal-release', name:'血晶の解放', trigger:'active',
    target:'enemyUnit', condition:null, effect:'roseliaBloodCrystalRelease',
    value:1, cost:0, bloodCrystalCost:'all', oncePerTurn:true,
    summary:'敵フォロワーに血晶数ダメージ',
    text:'血晶すべて消費：消費した血晶の数と同じダメージを敵フォロワー1体に与える' },
];
export const ROSELIA_PASSIVE = {
  name:'二つの血統', trigger:'passive', target:'none', condition:null,
  effect:'roseliaTwoBloodlines', value:1,
  text:'自分のターン中、最初に召喚した味方フォロワーを、昼は+0/+1、夜は+1/+0する（各ターン1回まで。途中で昼夜を切り替えても再発動しない）。血晶ゲージを持つ（初期1・最大5。自傷・吸血が発生するたび血晶+1、1ターンの獲得上限3）',
};
export const ROSELIA_LEADER = {
  leaderId:'roselia', name:'血の女王ロザリア', maxHp:30, countryId:'moonshadow',
  bloodCrystal:{ initial:1, max:5, gainPerTurnCap:3 },
  passive:ROSELIA_PASSIVE,
  // active は表示・互換用の要約。実際の選択肢は actives（4種）を使う。
  active:{ name:'リーダースキル（4種選択）', trigger:'active', target:'none',
    condition:null, effect:'roseliaSkillChoice', value:1, cost:0,
    oncePerTurn:true,
    text:'血晶を消費して4種のスキルから1つを選ぶ（1ターンに1つまで）：血の代償（血晶1：自傷1・1ドロー）／昼夜の境界（血晶1：昼夜切替）／紅月の祝福（血晶2：味方1体+1/+1・吸血付与）／血晶の解放（血晶すべて：敵フォロワー1体に消費数ダメージ）' },
  actives:ROSELIA_ACTIVES,
};
export const ALL_LEADERS = [LEADERS[0], DOLL_GIRL_LEADER, MAGIC_LEADER, ROSELIA_LEADER, ...ENEMY_LEADERS,
  { leaderId:'roselia-final-boss', name:'ロゼリア・ヴァルクレア', maxHp:32, countryId:'moonshadow',
    bloodCrystal:{ initial:1, max:5, gainPerTurnCap:3 },
    passive:{ name:'昼夜の境界', trigger:'onTurnEnd', target:'none', condition:null,
      effect:'roseliaDayNightBoundary', value:1,
      text:'自分のターン終了時、昼なら自分のリーダーのHPを1回復し、夜ならランダムな敵フォロワー1体に1ダメージ（敵フォロワーがいない場合は不発）。' },
    active:{ name:'月影の支配者', trigger:'active', target:'none', condition:null,
      effect:'toggleDayNightDraw', value:1, cost:0, bloodCrystalCost:3, oncePerTurn:true,
      text:'血晶3消費：昼夜を切り替え、カードを1枚引く（1ターン1回）' },
    enemyKind:'final-boss' }];
export const LEADER_MAP = Object.fromEntries(ALL_LEADERS.map(l => [l.leaderId, l]));
export function getLeader(leaderId) {
  const l = LEADER_MAP[leaderId];
  if (!l) throw new Error(`unknown leaderId: ${leaderId}`);
  return structuredClone(l);
}

// 祝福・呪いID（runEffects.blessings / curses で使う安定ID。日本語名も別名として受理する）
export const BLESSINGS = [
  { id:'secret-toy-box', name:'秘密のおもちゃ箱', text:'毎戦闘開始時に小型人形1体召喚' },
  { id:'plush-comfort', name:'ぬいぐるみの安心感', text:'勝利した戦闘終了時にHP3回復（最大HPまで）' },
  { id:'golden-windup', name:'金色のぜんまい', text:'各戦闘で最初に手札から召喚するユニットのコスト-1（最低1）' },
  { id:'play-invitation', name:'遊びの招待状', text:'初期手札+1（手札上限を守る）' },
];
export const CURSES = [
  { id:'broken-windup', name:'壊れたぜんまい', text:'自身の初ターンの使用可能マナ-1（最低0）' },
  { id:'heavy-toy-box', name:'重たいおもちゃ箱', text:'最大手札-2。戦闘開始時に小型人形1体' },
  { id:'torn-plush', name:'破れたぬいぐるみ', text:'ラン中最大HP-5（下限1、現在HPを新上限以下に丸める）' },
  { id:'endless-cleanup', name:'終わらない片付け', text:'戦闘開始時にリーダーHP-2（0以下で即終端）' },
];
export const LAWS = [
  { id:'endless-play', name:'終わらない遊び', text:'味方のデッキ由来ユニットが3体破壊されるごとに小型人形1体召喚（トークンは数えない）' },
  { id:'endless-quest', name:'尽きない探求', text:'自分のターン中、最初のスペル使用時に魔力連鎖を追加で+1する（1ターンに1回）' },
];
// デッキ枚数は設定値で管理する（将来30枚構築へ変更可能）。敵デッキは独立。
export const DECK_SIZE_CONFIG = { player: 25, enemy: 20, futurePlayerMax: 30 };
export const PLAYER_DECK_SIZE = DECK_SIZE_CONFIG.player;
export const ENEMY_DECK_SIZE = DECK_SIZE_CONFIG.enemy;
export const LIMITS = { maxHand:8, maxBoard:5, maxMana:8, maxPlayerTurns:80, deckSize:PLAYER_DECK_SIZE, enemyDeckSize:ENEMY_DECK_SIZE, maxCopies:3 };
