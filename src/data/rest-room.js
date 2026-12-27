// 『境界列車と幻想の絵本』Phase 03.3D 旅人の休憩室マスター。
// 個室レイアウト・家具操作領域・リーダー固有小物・会話（仮台詞）の定義。
// 会話は正式台詞未制作のため仮台詞（provisional）であり、新たな過去設定や
// 人物関係を確定する内容は含めない。好感度・会話報酬は実装しない。

// 背景1672x941基準。家具ポリゴンは背景画像内の家具位置に合わせる。
export const REST_ROOM_DEFS = {
  stage: { width: 1672, height: 941 },
  // 中央窓前・床のリーダー立ち絵（頭・髪・足が切れない範囲）
  leader: { left: 50, bottom: 6, height: 74 },
  // 左手前机上の記憶の宝箱（育成画面を開く。素材・報酬は得られない）
  memoryChest: { left: 8.5, bottom: 15.5, width: 11.5 },
  // リーダー名・状態の簡潔表示（上部中央）
  status: { left: 50, top: 2.2 },
};

// 家具の操作領域（SVG viewBox 1672x941）。通常時は枠なし、
// ホバー/フォーカス時に白輪郭＋機能名、クリック/タップで開く。
export const REST_ROOM_FURNITURE = [
  { id: 'bed', label: 'ベッド（リーダー切替）',
    points: '60,330 430,300 470,470 430,640 120,660 55,560', labelX: 250, labelY: 300 },
  { id: 'chest', label: '記憶の宝箱（リーダー育成）',
    points: '95,690 330,655 455,700 455,830 120,875 60,790', labelX: 270, labelY: 640 },
  { id: 'closet', label: 'クローゼット（衣装コレクション）',
    points: '1120,150 1330,130 1365,180 1365,650 1130,650 1105,300', labelX: 1235, labelY: 120 },
  { id: 'mirror', label: '全身鏡（衣装プレビュー・鑑賞）',
    points: '1380,190 1510,170 1545,240 1545,660 1400,660 1370,420', labelX: 1460, labelY: 155 },
];

// リーダー固有小物（D案）。共通個室背景の別レイヤーに配置する装飾のみで、
// 装備効果・戦闘性能は付与しない。将来の専用個室は roomId を追加して
// 背景・小物セットを差し替える（今回は共通背景 'common' のみ）。
export const REST_ROOM_PROPS = {
  traveler: [
    { assetId: 'room.traveler.suitcase', label: '旅行鞄',
      left: 31.5, bottom: 7.5, width: 10.5 },
    { assetId: 'room.traveler.lantern', label: 'ランタン',
      left: 64.5, bottom: 9, width: 5.2 },
    { assetId: 'room.traveler.compass', label: '羅針盤',
      left: 60.5, bottom: 5.5, width: 5.6 },
    { assetId: 'room.traveler.journal', label: '旅行記',
      left: 33.5, bottom: 16, width: 6.4 },
  ],
  'doll-girl': [
    { assetId: 'room.doll.bear', label: 'クマのぬいぐるみ',
      left: 31, bottom: 7, width: 9 },
    { assetId: 'room.doll.doll', label: '小さな人形',
      left: 63.5, bottom: 6.5, width: 8 },
    { assetId: 'room.doll.toybox', label: '玩具箱',
      left: 58.5, bottom: 17.5, width: 9.5 },
    { assetId: 'room.doll.ribbon', label: '赤いリボン',
      left: 23.5, bottom: 32, width: 6.2 },
  ],
};
export const REST_ROOM_ROOMS = [
  { roomId: 'common', backgroundAssetId: 'bg.traveler-room', label: '共通個室' },
];

// ---------------------------------------------------------------- 会話
// 出現条件（トリガー）。pending キュー（profile.restRoom.pending）と
// 現在の攻略状況・レベルから判定する。正式台詞が届いたら text を差し替える。
export const CONVERSATION_TRIGGERS = [
  'normal',          // 通常のランダム会話
  'leader-unlocked', // リーダー解放後
  'return-clear',    // 冒険からの帰還後（攻略）
  'return-defeat',   // 冒険で敗北した後
  'level-milestone', // Lv10などの成長段階到達後
  'country-clear',   // 特定国の攻略後
  'outfit-change',   // 衣装変更後
];
export const LEVEL_MILESTONES = [10, 20, 30];

const line = (lineId, leaderId, trigger, text) =>
  ({ lineId, leaderId, trigger, text, provisional: true });

// 仮台詞（provisional）。設定を確定しない範囲の日常会話のみ。
export const CONVERSATIONS = [
  // 絵本の旅人
  line('traveler-normal-1', 'traveler', 'normal',
    '「次の国は、どんな絵本なんだろう。切符売り場で確かめてみようか。」'),
  line('traveler-normal-2', 'traveler', 'normal',
    '「ランタンの明かりがあると、夜の列車も少し安心するよ。」'),
  line('traveler-normal-3', 'traveler', 'normal',
    '「旅行記に今日のことを書いておこう。忘れないうちにね。」'),
  line('traveler-return-clear-1', 'traveler', 'return-clear',
    '「おかえり。無事に帰ってこられてよかった。少し休んでいこう。」'),
  line('traveler-return-defeat-1', 'traveler', 'return-defeat',
    '「大丈夫、今日はここまで。絵本は逃げないから、また挑戦しよう。」'),
  line('traveler-level-milestone-1', 'traveler', 'level-milestone',
    '「なんだか、前より少しだけ強くなれた気がするよ。」'),
  line('traveler-country-clear-1', 'traveler', 'country-clear',
    '「一つの国を巡り終えたね。この景色も、旅行記に残しておこう。」'),
  line('traveler-outfit-change-1', 'traveler', 'outfit-change',
    '「着替えたよ。どうかな、次の旅にも似合いそう？」'),
  // 人形の少女
  line('doll-normal-1', 'doll-girl', 'normal',
    '「この部屋、静かで落ち着くの。みんなも、ここなら安心できるかな。」'),
  line('doll-normal-2', 'doll-girl', 'normal',
    '「クマさんのおリボン、曲がってない？　直してあげるね。」'),
  line('doll-normal-3', 'doll-girl', 'normal',
    '「玩具箱の中、ちゃんと片付いてるか見てくるね。」'),
  line('doll-leader-unlocked-1', 'doll-girl', 'leader-unlocked',
    '「私も、列車に乗っていいの……？　みんなと一緒に、旅ができるの？」'),
  line('doll-return-clear-1', 'doll-girl', 'return-clear',
    '「帰ってこられたね。みんな無事で、本当によかった。」'),
  line('doll-return-defeat-1', 'doll-girl', 'return-defeat',
    '「ごめんね、今日は守りきれなかった。でも、直して、また一緒に行こう。」'),
  line('doll-level-milestone-1', 'doll-girl', 'level-milestone',
    '「前より、みんなを守れるようになった気がするの。」'),
  line('doll-country-clear-1', 'doll-girl', 'country-clear',
    '「おもちゃの国を、最後まで見届けられたね。ありがとう。」'),
  line('doll-outfit-change-1', 'doll-girl', 'outfit-change',
    '「この服、似合ってるかな……？　少し、照れちゃう。」'),
];
export const CONVERSATION_MAP = Object.fromEntries(
  CONVERSATIONS.map(c => [c.lineId, c]));
export const conversationsFor = (leaderId, trigger) =>
  CONVERSATIONS.filter(c => c.leaderId === leaderId && c.trigger === trigger);
