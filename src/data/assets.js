// 素材マニフェスト（Phase 02.2: 戦闘UI素材を追加）
// status: 'approved' 正式採用 / 'provisional' 仮素材・検証用アート案 / 'pending' 制作待ち
// 画像は安定IDで参照し、エンジン・カード効果・UIロジックに実ファイル名を
// ハードコードしない。後続フェーズで画像を差し替える場合は、ここの file を
// 更新するだけでよい（ID・差分枠は維持する）。
//
// status: 'approved' 採用済み本番素材 / 'provisional' 仮素材 / 'pending' 制作待ち
// pending の差分は fallback（通常枠）へ自動フォールバックし、欠落表示や
// 例外を起こさない。差分の切替条件（ダメージ閾値等）は未確定のため、
// 枠のみ用意し、ゲームロジックには一切影響させない。

export const ASSET_MANIFEST_VERSION = 'phase03-assets-3.9-finalboss-awakening';

const pending = () => ({ file: null, status: 'pending' });

export const ASSET_MANIFEST = {
  // 忘れられた人形の少女（最終ボス／解放リーダー共用）。
  // 2026-12-20 ユーザー提供の新画像（赤リボン・テディベア）へ表示を切り替え。
  // 元画像は source/ に保持し、加工はトリミング＋アルファ縁の整えのみ。
  // 従来の採用済みPNGは legacyApproved 枠に原本保持し、削除しない。
  'char.toy-doll-girl': {
    label: '忘れられた人形の少女',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/toy_doll_girl_v2.png',
        status: 'provisional',
        sha256: 'e311e0123d7482764f20fc521646be6680ffe6c40396b696948853d14063b91b',
        source: 'ユーザー提供画像（2026-12-20、加工可。原画は assets/characters/source/toy_doll_girl_source_20261220.png）',
      },
      legacyApproved: {
        file: 'assets/characters/toy_doll_girl_approved.png',
        status: 'approved',
        sha256: 'a896fbf05fb23306ecf376aa9f14164778868724acb92a5d16a8d27aa57a4819',
        source: 'alternate_red_ribbon_doll_bear_v1.png（2026-12-19 ユーザー採用、原本保持）',
      },
      bearless: pending(),    // クマなし
      smile: pending(),       // 笑顔
      sad: pending(),         // 悲しみ
      battle: pending(),      // 戦闘（真剣）
      damaged: pending(),     // ダメージ（切替条件は未確定。枠のみ）
      leaderIcon: pending(),  // リーダーアイコン（完成までは顔中心表示で仮対応）
      // Phase 02.2 リーダー状態切替枠（未制作は通常へフォールバック。HP閾値ルールは作らない）
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(),
      // Phase 03.3H: 最終ボス覚醒後差分（王冠・黒赤ドレス）。
      // 解放リーダー側では使わず、最終ボスの覚醒後にのみ表示する。
      // 正式素材へ差し替える場合はこの file を更新するだけでよい。
      awakened: {
        file: 'assets/characters/forgotten_doll_girl_awakened_v1.png',
        status: 'provisional',
        sha256: '7f1280135b7674e1e0fcf179ebdd8fa12e03720ff75023fba69891b16d671cff',
        source: 'ユーザー提供画像（2026-12-21、provisional。透過済み原画のアルファ整え＋トリミングのみ。原画は assets/characters/source/forgotten_doll_girl_awakened_source_20261221.png、演出図は同 source/awakening_direction_20261221.png）',
      },
    },
  },
  // ぬいぐるみの守護者（中ボス／toy_u08共用）。2026-12-20 ユーザー提供の
  // 王冠・マント・星杖・星盾クマ（黒背景除去）へ差し替え、provisional。
  // 従来のクマ兵士素材は小型ぬいぐるみ toy_t02 用に保持する。
  'char.plush-guardian': {
    label: 'ぬいぐるみの守護者',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/units/toy_u08.png',
        status: 'provisional',
        sha256: '03263aee0a60a08e26ee2cddba8e021bf796a23d3660bbcff1d749ac2cbe5065',
        source: 'ユーザー提供画像（2026-12-20、provisional。原画は assets/cards/reference/toy_u08_standee_source_20261220.jpg）',
      },
      battle: pending(),
      damaged: pending(),
      leaderIcon: pending(),
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(),
    },
  },
  // 花園の管理人（Phase 09 クエスト「贈り物の庭」敵リーダー）。
  // 2026-12-23 ユーザー提供の白背景立ち絵を純白背景透過化＋リサイズのみで
  // 使用（衣装のクリーム色は保持）。正式採否は確認待ち（provisional）。
  'char.garden-keeper': {
    label: '花園の管理人', status: 'provisional', fallback: 'normal',
    variants: {
      normal: { file: 'assets/ticket-post/garden_keeper.webp', status: 'provisional',
        sha256: 'fe30efe7e305058d5617b3cdcd308490546ebcd45459ebe02b064b41e3684a53',
        source: 'ユーザー提供画像（2026-12-23、provisional。白背景透過化＋リサイズのみ。原画は assets/ticket-post/reference/garden_keeper_source_20261223.jpg）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  // 敵リーダー4種（2026-12-21 ユーザー提供の立ち絵シート4分割で切り出し、provisional）。
  // 戦闘右リーダー・マップ敵情報に反映。差分は未制作で通常へフォールバック。
  'char.plush-gatekeeper': {
    label: 'ぬいぐるみの門番', status: 'provisional', fallback: 'normal',
    variants: {
      normal: { file: 'assets/enemies/plush_gatekeeper_v1.png', status: 'provisional',
        sha256: '11446b7c2fc8b8ac263a6b2ee2b21497598086e9c784bc8cd7fd451f47f869ef',
        source: 'ユーザー提供立ち絵シート（2026-12-21、provisional。原画は assets/cards/reference/standee_sheet_enemies_20261221.png）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.windup-playmate': {
    label: 'ぜんまいの遊び相手', status: 'provisional', fallback: 'normal',
    variants: {
      normal: { file: 'assets/enemies/windup_playmate_v1.png', status: 'provisional',
        sha256: 'f21ab2072a185b048c977e7344914cdec04d73a16b3b89a48702eb0012556e38',
        source: 'ユーザー提供立ち絵シート（2026-12-21、provisional。原画は assets/cards/reference/standee_sheet_enemies_20261221.png）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.toy-train-conductor': {
    label: '玩具列車の車掌', status: 'provisional', fallback: 'normal',
    variants: {
      normal: { file: 'assets/enemies/toy_train_conductor_v1.png', status: 'provisional',
        sha256: '78e2e1ee8e380e03a08f8c09a7e2198f965552953fec540845af6f5a024882bd',
        source: 'ユーザー提供立ち絵シート（2026-12-21、provisional。原画は assets/cards/reference/standee_sheet_enemies_20261221.png）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.clockwork-knight-captain': {
    label: 'からくり騎士団長', status: 'provisional', fallback: 'normal',
    variants: {
      normal: { file: 'assets/enemies/clockwork_knight_captain_v1.png', status: 'provisional',
        sha256: 'dbcd12c2a22231221e10062b0f9f97ae3e99a67b8281512da69cc4de6298aea4',
        source: 'ユーザー提供立ち絵シート（2026-12-21、provisional。原画は assets/cards/reference/standee_sheet_enemies_20261221.png）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  // タイトル画面キービジュアル（Closed Beta 0.1 正式採用。改変禁止、原本保持）
  'bg.title': {
    label: 'タイトル画面（絵本から発車する境界列車）',
    status: 'approved',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/backgrounds/title_key_visual_v1.png',
        status: 'approved',
        sha256: '9ff79918a554686d784c374f3e170c88c9e1d4b8e0709f87e4f6b72b8da2417f',
        source: 'ユーザー提供・正式採用（2026-12-21）。画素無改変、原本は assets/backgrounds/source/title_key_visual_source_20261221.png',
      },
    },
  },
  // 境界駅 正式背景（2026-12-21 ユーザー採用。改変・再生成・焼き込み禁止、原本保持）
  'bg.boundary-station': {
    label: '境界駅（時空を渡る境界駅）',
    status: 'approved',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/backgrounds/boundary_station_v1.png',
        status: 'approved',
        sha256: 'ee2063eb3d9ca99d3fbce342d052fe17887452e4549d2dfb021d40d111198c0b',
        source: 'ユーザー提供・正式採用（2026-12-21）。1672x941 PNG、画素無改変',
      },
    },
  },
  // 時空航路室 背景（Phase 03.1 正式採用。改変・再生成・焼き込み禁止、原本保持）
  'bg.route-room': {
    label: '時空航路室（列車内の航路室）',
    status: 'approved',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/backgrounds/route_room_v1.png',
        status: 'approved',
        sha256: '2dfb9edbbdadb05d3ebedb80b91b389e642a9ce71552bf75b7b1bc3aae1b7625',
        source: 'ユーザー提供・正式採用（2026-12-21）。1672x941 PNG、画素無改変',
      },
    },
  },
  // 時空魔法工房 背景（Phase 03.3A 正式採用。改変・再生成・焼き込み禁止、原本保持）
  'bg.repair-workshop': {
    label: '時空魔法工房（カード修復工房）',
    status: 'approved',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/backgrounds/repair_workshop_v1.png',
        status: 'approved',
        sha256: 'c343a7dd6a87afdb16033198a579d52e0c0bba1440355b1528cde7ca5b7d8324',
        source: 'ユーザー提供・正式採用（2026-12-21）。1672x941 PNG、画素無改変',
      },
    },
  },
  // 時空の記憶書庫 背景（Phase 03.3B 正式採用。改変・再生成・焼き込み禁止、原本保持）
  'bg.memory-library': {
    label: '時空の記憶書庫',
    status: 'approved',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/backgrounds/memory_library_v1.png',
        status: 'approved',
        sha256: 'ba6c31145da35461691be29f33ade39d72ca79dd75f6cc7d76523464c3f04b1b',
        source: 'ユーザー提供・正式採用（2026-12-21）。1672x941 PNG、画素無改変',
      },
    },
  },
  // デッキ編成室 背景（Phase 03.3C 正式採用。改変・再生成・焼き込み禁止、原本保持）
  'bg.deck-room': {
    label: 'デッキ編成室',
    status: 'approved',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/backgrounds/deck_room_v1.png',
        status: 'approved',
        sha256: '060de2cd4021b0d5ecda498cbeea9cf433454bf1ba20aeb9d9f8eacb879e621a',
        source: 'ユーザー提供・正式採用（2026-12-21）。1672x941 PNG、画素無改変',
      },
    },
  },
  // 旅人の休憩室 共通個室背景（Phase 03.3D 正式採用。改変・再生成・焼き込み禁止、原本保持）
  'bg.traveler-room': {
    label: '旅人の休憩室（共通個室）',
    status: 'approved',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/backgrounds/traveler_room_v1.png',
        status: 'approved',
        sha256: '0ec9c4f8ffc601bcfae006b9914ddb38356ce882470221b169c842b2f35ad756',
        source: 'ユーザー提供・正式採用（2026-12-21）。1672x941 PNG、画素無改変',
      },
    },
  },
  'bg.ticket-office': {
    label: '切符売り場',
    status: 'approved',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/backgrounds/ticket_office_bg.png',
        status: 'approved',
        sha256: '9419c220520e568f1164184fc98f93483c93bb3c843853b6f2e52582bd7ec0c2',
        source: 'ユーザー提供・正式候補背景（2026-12-21）。1672x941 PNG、画素無改変',
      },
    },
  },
  'bg.summon-railway': {
    label: '召喚演出背景（星空の線路と時空の門）',
    status: 'approved',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/backgrounds/summon_railway_bg.png',
        status: 'approved',
        sha256: '5eb4c1049e824c2cf08f4fa0e0d931036776e48b9b19f4d15b0e4e31f866ac1c',
        source: 'ユーザー提供（2026-12-21）。1672x941 PNG、画素無改変',
      },
    },
  },
  // 人形の少女 メイド衣装（Phase 03.3D ユーザー提供。名称・解放条件未確定の
  // 仮衣装 provisional。白背景除去して透過化、原本保持。初期衣装は保持し差し替え可能）
  'char.doll-girl-maid': {
    label: '人形の少女 メイド衣装（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/doll_girl_maid_v1.png',
        status: 'provisional',
        sha256: 'bf79912dc65524312500e11c760a214756601334d5b326c1ca8ca9d683c9c94f',
        source: 'ユーザー提供画像（2026-12-21、provisional。白背景除去＋トリミング。原画は assets/characters/source/doll_girl_maid_source_20261221.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  // 人形の少女 好感度衣装（Phase 06.5 ユーザー提供。名称は仮名・
  // provisional、正式名・正式採否は確認待ち。透過済み原本を余白
  // トリミングのみで使用し絵柄・色は無改変。原本保持）
  'char.doll-girl-bond50': {
    label: '人形の少女 花咲くお出かけ日和（仮称）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/doll_girl_bond50_v1.png',
        status: 'provisional',
        sha256: 'bb55884d4be7f39ac992341606dcfca51e3a60b9b5eb6c303e90dc706b441620',
        source: 'ユーザー提供画像（2026-12-23、provisional。透過済み・余白トリミングのみ。原画は assets/characters/source/doll_girl_bond50_source_20261223.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.doll-girl-bond100': {
    label: '人形の少女 星巡りの衣装',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/doll_girl_bond100_v1.png',
        status: 'provisional',
        sha256: 'c5b4d144879e563ace00d3f5162fa03361dde78091fe96432a83a7bed9b69b2d',
        source: 'ユーザー提供画像（2026-12-23、provisional。透過済み・余白トリミングのみ。原画は assets/characters/source/doll_girl_bond100_source_20261223.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  // 人形の少女 着せ替え7種（Phase 44 ユーザー提供。名称は仮名・
  // provisional。透過済み素材の分割＋alphaトリミングのみ。原本保持）
  'char.doll-girl-marine-light': {
    label: '人形の少女 潮風のマリンドレス（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/doll_girl_marine_light_v1.png',
        status: 'provisional',
        sha256: 'e8e5d4cfad037c16da0afe5798fd0f64aea3d86883ffc9dbc41a4c24d08d1d35',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_doll_outfits_sheet1_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.doll-girl-hard': {
    label: '人形の少女 黒薔薇のドレス（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/doll_girl_hard_v1.png',
        status: 'provisional',
        sha256: '6e07fef059d11953dcf7470ff4bcdfe8042fc3df7b909fe6843aee2b3a6da9fe',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_doll_outfits_sheet1_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.doll-girl-bunny': {
    label: '人形の少女 うさ耳ピンクドレス（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/doll_girl_bunny_v1.png',
        status: 'provisional',
        sha256: '4c099bb6e63a5c7d447ef9653f04b07024683101b1c1f64f38b07a78240fb043',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_doll_outfits_sheet1_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.doll-girl-expert': {
    label: '人形の少女 桜の振袖（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/doll_girl_expert_v1.png',
        status: 'provisional',
        sha256: '977df7ef61a16f53da6b25448a552f70bb3a512aaccf57712b88d1b7ada122e8',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_doll_outfits_sheet2_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.doll-girl-maid-rose': {
    label: '人形の少女 薔薇メイド衣装（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/doll_girl_maid_rose_v1.png',
        status: 'provisional',
        sha256: 'eb2599e9d21e46578a50d8c6750a1729c4ce9cd9b6f64d801e828fb40cdac122',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_doll_outfits_sheet2_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.doll-girl-pajama': {
    label: '人形の少女 星月パジャマ（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/doll_girl_pajama_v1.png',
        status: 'provisional',
        sha256: '9955f221b79e674250684ce0a9a02c8d81c467f88e19269617765ef995fa4ebf',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_doll_outfits_sheet2_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.doll-girl-marine-navy': {
    label: '人形の少女 紺碧マリンドレス（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/doll_girl_marine_navy_v1.png',
        status: 'provisional',
        sha256: '13c3e86106dcf921288338a1d7ca24b6f89d03ac1931b56bd70e46f647cb9f5b',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_doll_outfits_single_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  // 天才魔法少女 着せ替え8種（Phase 44 ユーザー提供。名称は仮名・
  // provisional。透過済み素材の分割＋alphaトリミングのみ。原本保持）
  'char.magic-girl-alchemist': {
    label: '天才魔法少女 白衣の錬金術師（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/magic_girl_alchemist_v1.png',
        status: 'provisional',
        sha256: 'd97d0186d39a4db9b65184f7473d59629c2af14f181819d961ed161078a9cd3b',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_magic_outfits_sheet1_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.magic-girl-green-dress': {
    label: '天才魔法少女 翠のドレス（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/magic_girl_green_dress_v1.png',
        status: 'provisional',
        sha256: '4d3e7fb9989680f1c7bc284597f1f5b808fcfb5655572dd7d8dfa1b5c3fb1c4e',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_magic_outfits_sheet1_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.magic-girl-witch': {
    label: '天才魔法少女 紫の魔女衣装（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/magic_girl_witch_v1.png',
        status: 'provisional',
        sha256: '03dfd1d29b9e1cd87a1d86a250960a0b96c1cc94539a4aca4fabeca716d23190',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_magic_outfits_sheet1_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.magic-girl-beret': {
    label: '天才魔法少女 ベレー帽の私服（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/magic_girl_beret_v1.png',
        status: 'provisional',
        sha256: 'f1a43d3d5bdf3c3a6e052b370c3885b58212afdbbb6b71e2eeed6ff56d5b7114',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_magic_outfits_sheet2_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.magic-girl-white-gold': {
    label: '天才魔法少女 白金の衣装（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/magic_girl_white_gold_v1.png',
        status: 'provisional',
        sha256: 'ed45adb3a14066bf6ae7711ad74b5bf3d3fec4ca48b30a681834184d4d6372f0',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_magic_outfits_sheet2_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.magic-girl-swimsuit': {
    label: '天才魔法少女 水着（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/magic_girl_swimsuit_v1.png',
        status: 'provisional',
        sha256: '72233d302f071c724dd890eb3a76ef75c3642c2e237c2efcf5a792df6ee60641',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_magic_outfits_sheet3_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.magic-girl-bunny-tailcoat': {
    label: '天才魔法少女 バニー帽子の燕尾服（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/magic_girl_bunny_tailcoat_v1.png',
        status: 'provisional',
        sha256: '3ac15cd21d3bae779329393d25fd37e9679e2af5f4a096efb4a5fe22797d382c',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_magic_outfits_sheet3_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'char.magic-girl-apron': {
    label: '天才魔法少女 料理エプロン（仮）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/magic_girl_apron_v1.png',
        status: 'provisional',
        sha256: '74fca389101d023ca2e01d793a6c89e7f900adf13b584c82d76fa38bac4504e2',
        source: 'ユーザー提供画像（2026-12-26、provisional。透過済み素材を分割＋alphaトリミングのみ。原画は assets/characters/source/phase44_magic_outfits_sheet3_source_20261226.png）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  // おもちゃの国メイン背景（駅／マップ／イベント共用）。生成イラストの仮素材。
  'bg.toy-country': {
    label: 'おもちゃの国メイン背景',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: { file: 'assets/toy-country-bg.webp', status: 'provisional' },
    },
  },
  // Phase 02.2 見開き絵本の戦場背景。2026-12-19 ユーザー提供の
  // ポップアップ城下町つき見開き絵本（左上に窓の光源）へ差し替え。
  // 画素内容は改変しない。旧背景は比較用に assets/ 内へ保持する。
  'bg.open-book-battle': {
    label: '見開き絵本・ポップアップ城下町 戦闘背景',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/backgrounds/toy_kingdom_popup_book_battle_v2.png',
        status: 'provisional',
        sha256: 'd54060d1ae9f9d960b120b8800830cce07b64606dd65fb58154d1afedcd6b097',
        source: 'ユーザー提供画像（2026-12-19、provisional）',
      },
    },
  },
  // 迷子の紙兵（検証用アート案。敵リーダー表示・立体感検証用）
  'char.lost-paper-soldier': {
    label: '迷子の紙兵（検証用）',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/enemies/lost_paper_soldier_v1.png',
        status: 'provisional',
        sha256: '41e4b221a9328242d58e5fc743ba7e957e63ddb4b692628711b773f61aa6d1d2',
        source: 'Phase 02.2 UI引継ぎ（provisional_test_art）',
      },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  // 絵本の旅人（初期リーダー）。2026-12-20 ユーザー提供画像（ランタンの少年）。
  // 黒背景を除去して透過PNG化。原画は source/ に保持する。
  'char.traveler': {
    label: '絵本の旅人',
    status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: {
        file: 'assets/characters/traveler_v1.png',
        status: 'provisional',
        sha256: 'bc3e530f32553fb7e07217b8787e078b34868dba394eb50dbc413d153b320a3f',
        source: 'ユーザー提供画像（2026-12-20、加工可。原画は assets/characters/source/traveler_source_20261220.jpg）',
      },
      conversation: pending(), victory: pending(),
      defeat: pending(), hurt: pending(), skill: pending(), leaderIcon: pending(),
    },
  },
  'enemy.lost-magic-creature': {
    label: '迷子の魔法生物（魔法の国敵）', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/enemies/lost_magic_creature_v1.png', status: 'provisional',
      sha256: 'a56e5a1cf296e16e2344ae2525fad96fa80df853deefb62f24f6a8da6d342d1b',
      source: 'Phase 21 ユーザー提供シート切り出し（provisional。原本・cropは asset_manifest.json）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending() },
  },
  'enemy.runaway-student': {
    label: '暴走した学院生（魔法の国敵）', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/enemies/runaway_student_v1.png', status: 'provisional',
      sha256: '37bad603340db3e5ab4a18ab161c281dc5cdeee8f2d78703b3a07ddc8208b75d',
      source: 'Phase 21 ユーザー提供シート切り出し（provisional。原本・cropは asset_manifest.json）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending() },
  },
  'enemy.academy-guard': {
    label: '魔導学院の警備兵（魔法の国敵）', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/enemies/academy_guard_v1.png', status: 'provisional',
      sha256: 'b98d046f267f12151cc4de8cac34eb6248313d42501dac5e32323920b8aa554f',
      source: 'Phase 21 ユーザー提供シート切り出し（provisional。原本・cropは asset_manifest.json）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending() },
  },
  'enemy.forgotten-chant-spirit': {
    label: '忘れられた詠唱精霊（魔法の国敵）', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/enemies/forgotten_chant_spirit_v1.png', status: 'provisional',
      sha256: 'b70fe1ed7220cf107578e20d8bb401a7b7541fe3d5cf3d9076ecd3cc562015d9',
      source: 'Phase 21 ユーザー提供シート切り出し（provisional。原本・cropは asset_manifest.json）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending() },
  },
  'enemy.forbidden-giant': {
    label: '禁忌の魔導巨兵（魔法の国敵）', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/enemies/forbidden_giant_v1.png', status: 'provisional',
      sha256: '104c5d18457e160da6d4584fae89c4e5512991ef39cdc44958e0595bd602d28a',
      source: 'Phase 21 ユーザー提供シート切り出し（provisional。原本・cropは asset_manifest.json）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending() },
  },
  'enemy.forbidden-witch': {
    label: '禁術に溺れた魔女（魔法の国敵）', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/enemies/forbidden_witch_v1.png', status: 'provisional',
      sha256: 'c722201f536e96193dc69c91d36ecd414994b32e34e2f548310dc00295a81fb7',
      source: 'Phase 21 ユーザー提供シート切り出し（provisional。原本・cropは asset_manifest.json）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending() },
  },
  'enemy.forbidden-grimoire-guardian': {
    label: '禁書の守護者（仮）（魔法の国敵）', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/enemies/forbidden_grimoire_guardian_v1.png', status: 'provisional',
      sha256: '2884975c96b96bfcf08cf08d3cb0f35a47abc06c2453c6f99f3476fa401b80c6',
      source: 'Phase 21 ユーザー提供シート切り出し（provisional。原本・cropは asset_manifest.json）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending() },
  },
  // Phase 22/23 魔法最終ボス（仮）。覚醒前・覚醒後とも2枚目の衣装
  // （ユーザー指示。差分素材が届いたら awakened のみ同名差し替え可能）
  'enemy.magic-final-boss': {
    label: '魔法の国の最終ボス（仮）（魔法の国敵）', status: 'provisional',
    fallback: 'normal',
    variants: {
      normal: { file: 'assets/enemies/magic_final_boss_v1.png',
        status: 'provisional',
        sha256: 'd154f9346d68d65e7259483a60a2facf8f7b45b0255db7d28dc59524fb26564a',
        source: 'Phase 22/23 ユーザー提供2枚目（provisional。原本・cropは asset_manifest.json）' },
      awakened: { file: 'assets/enemies/magic_final_boss_awakened_v1.png',
        status: 'provisional',
        sha256: 'd154f9346d68d65e7259483a60a2facf8f7b45b0255db7d28dc59524fb26564a',
        source: 'Phase 22/23 ユーザー指示により覚醒後も2枚目の衣装（provisional）' },
      conversation: pending(), victory: pending(), defeat: pending(),
      hurt: pending(), skill: pending(), leaderIcon: pending() },
  },
  // Phase 22 魔法陣4種（戦闘UI表示）
  'magic-circle.flame': {
    label: '炎の魔法陣', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/magic-circles/circle_flame_v1.png',
      status: 'provisional',
      sha256: 'a3aa5ff8a14ad7eb37ee78605d7ebca77ea457264134338cf7e0bb233698aefc',
      source: 'Phase 22 ユーザー提供シート切り出し（provisional）' } },
  },
  'magic-circle.healing': {
    label: '癒しの魔法陣', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/magic-circles/circle_healing_v1.png',
      status: 'provisional',
      sha256: 'c5a9e868b1fd782ef7d835d30177449c4608660cece453bb98960a135b42120b',
      source: 'Phase 22 ユーザー提供シート切り出し（provisional）' } },
  },
  'magic-circle.knowledge': {
    label: '知識の魔法陣', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/magic-circles/circle_knowledge_v1.png',
      status: 'provisional',
      sha256: '74679143d8ef537649660616e676f73f7d3668760bd8553d336a0df62bd6eab4',
      source: 'Phase 22 ユーザー提供シート切り出し（provisional）' } },
  },
  'magic-circle.amplification': {
    label: '増幅の魔法陣', status: 'provisional', fallback: 'normal',
    variants: { normal: {
      file: 'assets/magic-circles/circle_amplification_v1.png',
      status: 'provisional',
      sha256: 'ea935521bffe40092e9f0ba8e339f98d5b53a11c1c40f7c236fd3a3a8f552115',
      source: 'Phase 22 ユーザー提供シート切り出し（provisional）' } },
  },
  // Phase 22 世界法則「尽きない探求」アイコン/カード絵
  'world-law.endless-quest': {
    label: '世界法則「尽きない探求」', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/world-laws/endless_quest_v1.png',
      status: 'provisional',
      sha256: '855380d4e677ce458e1e2654b200bbd3111576f991b942f91187f3db0ad64872',
      source: 'Phase 22 ユーザー提供（provisional）' } },
  },
  'bg.magic-academy-city': {
    label: '浮遊学院都市 戦闘背景', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/backgrounds/magic_academy_city_battle_v1.webp', status: 'provisional',
      sha256: '4201098de237c998641363fa3a882ba35bcd16c3156b6de50f0d7057bd458c66',
      source: 'Phase 21 ユーザー提供（provisional。WebP化のみ、原本保持）' } },
  },
  // Phase 28 高解像度版へ差し替え（旧v1ファイル・原本は保持）
  'bg.magic-forbidden-archive': {
    label: '禁書保管庫 戦闘背景', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/backgrounds/magic_forbidden_archive_battle_v2.webp', status: 'provisional',
      sha256: '40adff7726955a97ca276295a56b595d38501805bf1ba6790b459da60a6dad54',
      source: 'Phase 28 ユーザー提供（provisional。WebP化のみ、原本保持）' } },
  },
  // Phase 28 素材提供によりpending解消
  'bg.magic-celestial-palace': {
    label: '天穹の魔導宮 戦闘背景', status: 'provisional', fallback: 'normal',
    variants: { normal: { file: 'assets/backgrounds/magic_celestial_palace_battle_v1.webp', status: 'provisional',
      sha256: '226b48c085d5a7cfe8cce5092d466f82938364c0dfc10650aa3fe0d6f6542aaf',
      source: 'Phase 28 ユーザー提供（provisional。WebP化のみ、原本保持）' } },
  },
  // Phase 49 ロゼリア立ち絵差し替え（ユーザー提供、provisional。原本・SHAは
  // asset_manifest.json の phase49_moonshadow_art_20261226。通常=黒髪→深紅
  // 毛先・白ドレス、覚醒=黒髪→銀白色毛先・黒赤ドレス）
  'char.roselia-day': {
    label: '血の女王ロザリア（通常・昼）', status: 'provisional',
    fallback: 'normal',
    variants: { normal: { file: 'assets/characters/roselia_day_v1.png',
      status: 'provisional',
      sha256: 'aef31771c2551cbef9cede4c3b60ed282d2ffb99880ef9308b7db7aab10c3ba2',
      source: 'Phase 49 ユーザー提供（provisional）' } },
  },
  'char.roselia-night': {
    label: 'ロゼリア・ヴァルクレア（覚醒・夜）', status: 'provisional',
    fallback: 'normal',
    variants: { normal: { file: 'assets/characters/roselia_night_v1.png',
        status: 'provisional',
        sha256: '56ffe50f79f93802f4aceab701f13f50eafae9dcc70ebd5d087161f2f5333387',
        source: 'Phase 49 ユーザー提供（provisional）' },
      awakened: { file: 'assets/characters/roselia_night_v1.png',
        status: 'provisional',
        sha256: '56ffe50f79f93802f4aceab701f13f50eafae9dcc70ebd5d087161f2f5333387',
        source: 'Phase 49 ユーザー提供（provisional）' } },
  },
  'enemy.roselia-final-boss': {
    label: 'ロゼリア・ヴァルクレア（最終ボス）', status: 'provisional',
    fallback: 'normal',
    variants: { normal: { file: 'assets/characters/roselia_day_v1.png',
        status: 'provisional',
        sha256: 'aef31771c2551cbef9cede4c3b60ed282d2ffb99880ef9308b7db7aab10c3ba2',
        source: 'Phase 49 ユーザー提供（provisional）' },
      awakened: { file: 'assets/characters/roselia_night_v1.png',
        status: 'provisional',
        sha256: '56ffe50f79f93802f4aceab701f13f50eafae9dcc70ebd5d087161f2f5333387',
        source: 'Phase 49 ユーザー提供（provisional）' } },
  },
  'enemy.moonshadow-masked-count': {
    label: '仮面の伯爵（仮・中ボス）', status: 'pending', fallback: 'normal',
    variants: { normal: pending(), leaderIcon: pending() },
  },
  'bg.moonshadow-capital-day': {
    label: '王都の昼 戦闘背景（仮）', status: 'pending', fallback: 'normal',
    variants: { normal: pending(), day: pending(), night: pending() },
  },
  'bg.moonshadow-capital-night': {
    label: '王都の夜 戦闘背景（仮）', status: 'pending', fallback: 'normal',
    variants: { normal: pending(), day: pending(), night: pending() },
  },
  'bg.moonshadow-valcrea-palace': {
    label: 'ヴァルクレア宮 戦闘背景（仮）', status: 'pending', fallback: 'normal',
    variants: { normal: pending(), day: pending(), night: pending() },
  },
};

// 国別戦闘UIテーマ（背景・配色は設定で差替え可能。他国は未制作）
export const BATTLE_THEMES = {
  toy: {
    label: 'おもちゃの国',
    backgroundAssetId: 'bg.open-book-battle',
    palette: { ally: '#2e5fa3', enemy: '#a33b2e', accent: '#c9930a', thread: '#7ec8e3' },
  },
  // Phase 21/26 魔法の国テーマ（階層別背景）
  'magic-academy-city': {
    label: '浮遊学院都市',
    backgroundAssetId: 'bg.magic-academy-city',
    palette: { ally: '#2e5fa3', enemy: '#6b2e8f', accent: '#c9930a', thread: '#9fd8ff' },
  },
  'magic-forbidden-archive': {
    label: '禁書保管庫',
    backgroundAssetId: 'bg.magic-forbidden-archive',
    palette: { ally: '#2e5fa3', enemy: '#6b2e8f', accent: '#c9930a', thread: '#b79cff' },
  },
  // 第4・5階層 天穹の魔導宮（Phase 28 素材差し替え済み）
  'magic-sky-palace': {
    label: '天穹の魔導宮',
    backgroundAssetId: 'bg.magic-celestial-palace',
    palette: { ally: '#2e5fa3', enemy: '#6b2e8f', accent: '#c9930a', thread: '#d8c8ff' },
  },
  // Phase 48 月影の国テーマ（背景素材未添付のため仮背景で表示）
  moonshadow: {
    label: '月影の国',
    backgroundAssetId: 'bg.moonshadow-capital-day',
    palette: { ally: '#3a4a7a', enemy: '#7a1f2b', accent: '#c9930a', thread: '#b8c4e8' },
  },
  'moonshadow-capital-day': {
    label: '王都の昼（仮）', backgroundAssetId: 'bg.moonshadow-capital-day',
    palette: { ally: '#3a4a7a', enemy: '#7a1f2b', accent: '#c9930a', thread: '#e8d8b8' },
  },
  'moonshadow-capital-night': {
    label: '王都の夜（仮）', backgroundAssetId: 'bg.moonshadow-capital-night',
    palette: { ally: '#3a4a7a', enemy: '#7a1f2b', accent: '#c9930a', thread: '#8fa3d9' },
  },
  'moonshadow-masked-count-mansion': {
    label: '仮面の伯爵邸（仮）', backgroundAssetId: 'bg.moonshadow-capital-night',
    palette: { ally: '#3a4a7a', enemy: '#7a1f2b', accent: '#c9930a', thread: '#8fa3d9' },
  },
  'moonshadow-rose-garden': {
    label: '薔薇園（仮）', backgroundAssetId: 'bg.moonshadow-capital-day',
    palette: { ally: '#3a4a7a', enemy: '#7a1f2b', accent: '#c9930a', thread: '#e8b8c4' },
  },
  'moonshadow-valcrea-palace': {
    label: 'ヴァルクレア宮（仮）', backgroundAssetId: 'bg.moonshadow-valcrea-palace',
    palette: { ally: '#3a4a7a', enemy: '#7a1f2b', accent: '#c9930a', thread: '#d8b8e8' },
  },
};
export const battleTheme = countryId => BATTLE_THEMES[countryId] || BATTLE_THEMES.toy;

// Phase 21 魔法の国 戦闘背景と階層対応（データ化。正式ルート未確定のため
// 通常戦闘には適用せず、DEV検証戦闘で切替確認できる接続点として登録）
export const MAGIC_BATTLE_BACKGROUNDS = {
  'magic-academy-city': { assetId: 'bg.magic-academy-city',
    name: '浮遊学院都市', file: 'assets/backgrounds/magic_academy_city_battle_v1.webp',
    status: 'provisional' },
  'magic-forbidden-archive': { assetId: 'bg.magic-forbidden-archive',
    name: '禁書保管庫', file: 'assets/backgrounds/magic_forbidden_archive_battle_v2.webp',
    status: 'provisional',
    note: 'Phase 28 高解像度版（1672×941）へ差し替え' },
  'magic-celestial-palace': { assetId: 'bg.magic-celestial-palace',
    name: '天穹の魔導宮', file: 'assets/backgrounds/magic_celestial_palace_battle_v1.webp',
    status: 'provisional',
    note: 'Phase 28 素材提供によりpending解消' },
};
export const MAGIC_BATTLE_FLOORS = [
  { floor: 1, name: '浮遊学院都市', backgroundId: 'magic-academy-city' },
  { floor: 2, name: '禁書保管庫', backgroundId: 'magic-forbidden-archive' },
  { floor: 3, name: '禁書保管庫', backgroundId: 'magic-forbidden-archive' },
  { floor: 4, name: '天穹の魔導宮', backgroundId: 'magic-celestial-palace' },
  { floor: 5, name: '天穹の魔導宮', backgroundId: 'magic-celestial-palace' },
];
export const magicBattleFloor = (floor) =>
  MAGIC_BATTLE_FLOORS.find(f => f.floor === floor) || null;
export const magicBattleBackgroundForFloor = (floor) => {
  const f = magicBattleFloor(floor);
  return f ? MAGIC_BATTLE_BACKGROUNDS[f.backgroundId] : null;
};

// Phase 22 魔法陣・世界法則の表示素材（circleId / lawId → 素材ID）
export const MAGIC_CIRCLE_ASSET_IDS = {
  flame: 'magic-circle.flame',
  healing: 'magic-circle.healing',
  knowledge: 'magic-circle.knowledge',
  amplification: 'magic-circle.amplification',
};
export const magicCircleAssetFile = (circleId) =>
  MAGIC_CIRCLE_ASSET_IDS[circleId]
    ? assetFile(MAGIC_CIRCLE_ASSET_IDS[circleId]) : null;
export const WORLD_LAW_ASSET_IDS = {
  'endless-quest': 'world-law.endless-quest',
};
export const worldLawAssetFile = (lawId) =>
  WORLD_LAW_ASSET_IDS[lawId] ? assetFile(WORLD_LAW_ASSET_IDS[lawId]) : null;

// カードイラスト枠: 未制作は仮アイコン（emoji）＋シルエット立ち絵で表示する。
// 正式イラストが届いたら file を入れるだけで差し替わる。
const cardArtPending = icon => ({ file: null, status: 'pending', icon });
export const CARD_ART = {
  // 紙片の兵士・鼓笛隊・からくり騎士・小型人形（2026-12-21 立ち絵シート4分割、provisional）
  neu_u01: { file: 'assets/units/neu_u01.png', status: 'provisional', icon: '🗡️' },
  // 無属性ユニット6種（2026-12-20 ユーザー提供シートから切り出し、provisional）。
  // 盤面立ち絵は assets/units/、カード絵は CARD_UI_ASSETS.art 側で分離管理。
  // displayScale は翼・盾など横幅の大きい素材の最大配置時の重なり緩和用（表示専用）。
  neu_u02: { file: 'assets/units/neu_u02.png', status: 'provisional', icon: '🛡️' },
  neu_u03: { file: 'assets/units/neu_u03.png', status: 'provisional', icon: '🧭' },
  neu_u04: { file: 'assets/units/neu_u04.png', status: 'provisional', icon: '🪽', displayScale: 0.9 },
  neu_u05: { file: 'assets/units/neu_u05.png', status: 'provisional', icon: '🖋️' },
  neu_u06: { file: 'assets/units/neu_u06.png', status: 'provisional', icon: '🪵', displayScale: 0.96 },
  neu_u07: { file: 'assets/units/neu_u07.png', status: 'provisional', icon: '📚', displayScale: 0.96 },
  // 旅の魔法使い・星灯の騎士（2026-12-20 ユーザー提供シート2分割、provisional）。
  // 等身が高く細身のため表示倍率を少し上げる（表示専用）。
  neu_u08: { file: 'assets/units/neu_u08.png', status: 'provisional', icon: '🧙', displayScale: 1.05 },
  neu_u09: { file: 'assets/units/neu_u09.png', status: 'provisional', icon: '⭐', displayScale: 1.05 }, neu_s01: cardArtPending('💧'),
  neu_s02: cardArtPending('🌪️'), neu_s03: cardArtPending('✨'),
  neu_s04: cardArtPending('🔖'), neu_s05: cardArtPending('📄'),
  neu_s06: cardArtPending('↩️'),
  // おもちゃの国4種（2026-12-20 ユーザー提供、provisional）。
  // 立ち絵は黒背景除去した透過PNG。toy_u03 は等身が高く細身のため
  // 表示倍率を少し上げて存在感を合わせる（表示専用、配置座標は不変）。
  toy_u01: { file: 'assets/units/toy_u01.png', status: 'provisional', icon: '🧱' },
  toy_u02: { file: 'assets/units/toy_u02.png', status: 'provisional', icon: '🧸' },
  toy_u03: { file: 'assets/units/toy_u03.png', status: 'provisional', icon: '🪆', displayScale: 1.05 },
  toy_s01: cardArtPending('🎁'),
  toy_u04: { file: 'assets/units/toy_u04.png', status: 'provisional', icon: '🥁' }, toy_s02: cardArtPending('🔧'),
  // 玩具職人・守護者（2026-12-20 ユーザー提供、provisional）。
  // 職人は等身が高く細身のため表示倍率を少し上げる（表示専用）。
  toy_u05: { file: 'assets/units/toy_u05.png', status: 'provisional', icon: '🪚', displayScale: 1.05 },
  toy_u06: { file: 'assets/units/toy_u06.png', status: 'provisional', icon: '⚙️', displayScale: 0.95 },
  toy_s03: cardArtPending('🎭'),
  // 忘れられた玩具の王（2026-12-20 ユーザー提供の立つ王・透過PNG、provisional）
  toy_u07: { file: 'assets/units/toy_u07.png', status: 'provisional', icon: '👑' },
  toy_u08: { file: 'assets/units/toy_u08.png', status: 'provisional', icon: '🧸' },
  // 小型人形トークンは少し小さめに表示する（表示専用）
  toy_t01: { file: 'assets/units/toy_t01.png', status: 'provisional', icon: '🧸', displayScale: 0.85 },
  toy_t02: { file: 'assets/enemies/plush_bear_soldier_v1.png', status: 'provisional', icon: '🧸' },
  // 合体人形（Phase 04.2 ユーザー提供のピンク合体クマ、provisional。
  // 透過済み原画のトリミングのみ。原画は assets/characters/source/fused_doll_source_20261221.png。
  // 正式イラストへ差し替える場合はこの file を更新するだけでよい）
  toy_t03: { file: 'assets/units/toy_t03.png', status: 'provisional', icon: '🧸',
    sha256: '6bd1a534afb1c3f9895fb296bf2e74ff5841376c478d8a20da987aa67ea9755a',
    source: 'ユーザー提供画像（2026-12-21、provisional。原画は assets/characters/source/fused_doll_source_20261221.png）' },
  // Beta 0.2.2 立ち絵14種（2026-12-21 ユーザー提供シート3点から連結成分
  // マスクで抽出、provisional。原本シートは assets/cards/reference/beta022_*、
  // 割り当て・切り出し範囲・SHAは assets/asset_manifest.json の
  // beta022_standees_20261221。displayScale は横幅の大きい素材の最大配置時
  // の重なり緩和と、細身・小柄素材の存在感調整用（表示専用））
  neu_u10: { file: 'assets/units/neu_u10.png', status: 'provisional', icon: '🖋️', displayScale: 0.88 },
  neu_u11: { file: 'assets/units/neu_u11.png', status: 'provisional', icon: '✉️', displayScale: 0.97 },
  neu_u12: { file: 'assets/units/neu_u12.png', status: 'provisional', icon: '📚', displayScale: 1.05 },
  neu_u13: { file: 'assets/units/neu_u13.png', status: 'provisional', icon: '🔮', displayScale: 1.05 },
  neu_s07: cardArtPending('🔖'),
  neu_s08: cardArtPending('🧵'),
  neu_s09: cardArtPending('💌'),
  neu_s10: cardArtPending('📖'),
  neu_s11: cardArtPending('🌫️'),
  // いたずら人形・修理見習い・人形工房の見習い・糸操りの人形師の4種は
  // Beta 0.2.3 で立ち絵シート流用許可を受け、立ち絵＋自作背景の合成
  // カード絵を CARD_UI_ASSETS.art へ登録済み（盤面立ち絵はここで分離管理）
  toy_u09: { file: 'assets/units/toy_u09.png', status: 'provisional', icon: '🪆' },
  toy_u10: { file: 'assets/units/toy_u10.png', status: 'provisional', icon: '🧰' },
  toy_u11: { file: 'assets/units/toy_u11.png', status: 'provisional', icon: '🏭' },
  toy_u12: { file: 'assets/units/toy_u12.png', status: 'provisional', icon: '🧶' },
  toy_u13: { file: 'assets/units/toy_u13.png', status: 'provisional', icon: '🎺', displayScale: 0.97 },
  toy_u14: { file: 'assets/units/toy_u14.png', status: 'provisional', icon: '♻️' },
  toy_u15: { file: 'assets/units/toy_u15.png', status: 'provisional', icon: '🎬' },
  toy_u16: { file: 'assets/units/toy_u16.png', status: 'provisional', icon: '👑', displayScale: 0.94 },
  toy_u17: { file: 'assets/units/toy_u17.png', status: 'provisional', icon: '🪄' },
  toy_s04: cardArtPending('🚶'),
  toy_s05: cardArtPending('🪆'),
  toy_s06: cardArtPending('✂️'),
  toy_s07: cardArtPending('🏭'),
  toy_s08: cardArtPending('🎭'),
  toy_s09: cardArtPending('🎁'),
  // 防壁人形トークン（変身先。カード絵は不要で、詳細表示は他トークンと
  // 同様に立ち絵をフォールバック表示する。少し小さめに表示）
  toy_t04: { file: 'assets/units/toy_t04.png', status: 'provisional', icon: '🛡️', displayScale: 0.9 },
  // Phase 10 限定7種。フォロワー5種の立ち絵は Phase 12.3（2026-12-24）
  // でユーザー提供立ち絵へ差し替え済み（assets/units/、provisional）。
  toy_u18: { file: 'assets/units/toy_u18.png', status: 'provisional', icon: '🎵' },
  toy_u19: { file: 'assets/units/toy_u19.png', status: 'provisional', icon: '🎼' },
  toy_u20: { file: 'assets/units/toy_u20.png', status: 'provisional', icon: '🪆' },
  toy_u21: { file: 'assets/units/toy_u21.png', status: 'provisional', icon: '🐴' },
  toy_u22: { file: 'assets/units/toy_u22.png', status: 'provisional', icon: '🎻' },
  toy_s10: cardArtPending('✂️'),
  toy_s11: cardArtPending('🕰️'),
  // Phase 12 無属性限定12種。カード絵は Phase 12／12.1 で統合済み。
  // フォロワー7種の立ち絵は Phase 12.2（2026-12-24）でユーザー提供
  // 立ち絵へ差し替え済み（assets/units/、provisional）。スペルは盤面に出ない。
  neu_l01: cardArtPending('🧭'),
  neu_l02: cardArtPending('🌀'),
  neu_l03: { file: 'assets/units/neu_l03.png', status: 'provisional', icon: '🚪' },
  neu_l04: { file: 'assets/units/neu_l04.png', status: 'provisional', icon: '⭐' },
  neu_l05: { file: 'assets/units/neu_l05.png', status: 'provisional', icon: '⚗️' },
  neu_l06: cardArtPending('📚'),
  neu_l07: { file: 'assets/units/neu_l07.png', status: 'provisional', icon: '🕰️' },
  neu_l08: cardArtPending('📄'),
  neu_l09: { file: 'assets/units/neu_l09.png', status: 'provisional', icon: '🌌' },
  neu_l10: cardArtPending('🪞'),
  neu_l11: { file: 'assets/units/neu_l11.png', status: 'provisional', icon: '🔭' },
  neu_l12: { file: 'assets/units/neu_l12.png', status: 'provisional', icon: '🌟' },
  // Phase 17 魔法の国38種＋生成4種。Phase 18で20種、Phase 19で残り22種の
  // カード絵を CARD_UI_ASSETS.art へ登録済み（魔法42種すべてカード絵あり）。
  // フォロワー20種の盤面立ち絵は Phase 20（2026-12-24）でユーザー提供
  // シート4点から差し替え済み（assets/units/、provisional。原本・割り当て・
  // SHAは asset_manifest.json の phase20_magic_standees_20261224）。
  // スペルは盤面に出ないため仮アイコン（pending）のまま分離管理する。
  mgc_n01: { file: 'assets/units/mgc_n01.png', status: 'provisional', icon: '📖' },
  mgc_n02: { file: 'assets/units/mgc_n02.png', status: 'provisional', icon: '🎓' },
  mgc_n03: { file: 'assets/units/mgc_n03.png', status: 'provisional', icon: '✨' },
  mgc_n04: { file: 'assets/units/mgc_n04.png', status: 'provisional', icon: '🧙' },
  mgc_n05: cardArtPending('🔥'),
  mgc_n06: cardArtPending('📚'),
  mgc_n07: cardArtPending('🏹'),
  mgc_n08: cardArtPending('🔮'),
  mgc_n09: cardArtPending('🛡️'),
  mgc_n10: cardArtPending('💚'),
  mgc_n11: cardArtPending('❄️'),
  mgc_n12: cardArtPending('🐉'),
  mgc_r01: { file: 'assets/units/mgc_r01.png', status: 'provisional', icon: '🔬' },
  mgc_r02: { file: 'assets/units/mgc_r02.png', status: 'provisional', icon: '⛓️' },
  mgc_r03: { file: 'assets/units/mgc_r03.png', status: 'provisional', icon: '🛡️' },
  mgc_r04: { file: 'assets/units/mgc_r04.png', status: 'provisional', icon: '⚔️' },
  mgc_r05: { file: 'assets/units/mgc_r05.png', status: 'provisional', icon: '📕' },
  mgc_r06: cardArtPending('⏩'),
  mgc_r07: cardArtPending('🚫'),
  mgc_r08: cardArtPending('💠'),
  mgc_r09: cardArtPending('⭕'),
  mgc_r10: cardArtPending('⭐'),
  mgc_r11: cardArtPending('🌀'),
  mgc_sr01: { file: 'assets/units/mgc_sr01.png', status: 'provisional', icon: '🎓' },
  mgc_sr02: { file: 'assets/units/mgc_sr02.png', status: 'provisional', icon: '🧹' },
  mgc_sr03: { file: 'assets/units/mgc_sr03.png', status: 'provisional', icon: '👑' },
  mgc_sr04: cardArtPending('🔓'),
  mgc_ur01: { file: 'assets/units/mgc_ur01.png', status: 'provisional', icon: '📕' },
  mgc_sr05: { file: 'assets/units/mgc_sr05.png', status: 'provisional', icon: '💎' },
  mgc_sr06: { file: 'assets/units/mgc_sr06.png', status: 'provisional', icon: '👭' },
  mgc_sr07: { file: 'assets/units/mgc_sr07.png', status: 'provisional', icon: '🔭' },
  mgc_sr08: cardArtPending('📄'),
  mgc_sr09: cardArtPending('🔄'),
  mgc_sr10: cardArtPending('😈'),
  mgc_ur02: cardArtPending('📖'),
  mgc_ur03: { file: 'assets/units/mgc_ur03.png', status: 'provisional', icon: '🌌' },
  mgc_ur04: cardArtPending('☄️'),
  mgc_ur05: cardArtPending('🌍'),
  mgc_t01: cardArtPending('✨'),
  mgc_t02: { file: 'assets/units/mgc_t02.png', status: 'provisional', icon: '🐉' },
  mgc_t03: { file: 'assets/units/mgc_t03.png', status: 'provisional', icon: '🌀' },
  mgc_t04: { file: 'assets/units/mgc_t04.png', status: 'provisional', icon: '😈' },
  mgc_t05: cardArtPending('📕'), // Phase 21 禁書解放（生成詠唱・カード絵未制作）
  mgc_t06: cardArtPending('🌌'), // Phase 24 世界改変の詠唱（生成詠唱・カード絵未制作）
  // Phase 31 新規スペル6種（盤面に出ないため仮アイコン。カード絵は別登録）
  mgc_ur06: cardArtPending('⚔️'), mgc_sr11: cardArtPending('🔥'),
  mgc_sr12: cardArtPending('🌊'), mgc_r12: cardArtPending('🔮'),
  mgc_ur07: cardArtPending('☄️'), mgc_t07: cardArtPending('✨'),
  // Phase 34 新規3種（立ち絵2種はシート2から透過抽出、provisional）
  mgc_sr13: cardArtPending('💠'),
  mgc_r13: { file: 'assets/units/mgc_r13.png', status: 'provisional', icon: '🛡️' },
  mgc_r14: { file: 'assets/units/mgc_r14.png', status: 'provisional', icon: '⚡' },
  // Phase 48 月影の国36種＋生成専用1種。カード絵は Phase 49/50 で
  // 全41点登録済み。盤面用立ち絵は Phase 51（2026-12-26）で
  // N01〜N06・R01〜R06 の12種をユーザー提供シートから差し替え
  // （provisional。原本・SHAは asset_manifest.json の
  // phase51_moonshadow_standees_20261226）。二重形態 N05/R01/R05/SR01 は昼夜両形態を個別登録し、
  // 戦闘中の昼夜で立ち絵も切り替える（standeeArt）。
  // スペルは盤面に出ないため仮アイコン pending のまま。
  moon_n01: { file: 'assets/units/moon_n01.png', status: 'provisional', icon: '🌙' },
  moon_n02: { file: 'assets/units/moon_n02.png', status: 'provisional', icon: '🛡️' },
  moon_n03: { file: 'assets/units/moon_n03.png', status: 'provisional', icon: '🦇' },
  moon_n04: { file: 'assets/units/moon_n04.png', status: 'provisional', icon: '🩸' },
  moon_n05: { file: 'assets/units/moon_n05_day.png', status: 'provisional', icon: '🎩' },
  moon_n06: { file: 'assets/units/moon_n06.png', status: 'provisional', icon: '🌹' },
  moon_n07: cardArtPending('🔴'),
  moon_n08: cardArtPending('🌕'),
  moon_n09: cardArtPending('🌃'),
  moon_n10: cardArtPending('🌅'),
  moon_r01: { file: 'assets/units/moon_r01_day.png', status: 'provisional', icon: '🌹' },
  moon_r02: { file: 'assets/units/moon_r02.png', status: 'provisional', icon: '⚔️' },
  moon_r03: { file: 'assets/units/moon_r03.png', status: 'provisional', icon: '🏹' },
  moon_r04: { file: 'assets/units/moon_r04.png', status: 'provisional', icon: '💎' },
  moon_r05: { file: 'assets/units/moon_r05_day.png', status: 'provisional', icon: '🎭' },
  moon_r06: { file: 'assets/units/moon_r06.png', status: 'provisional', icon: '🌓' },
  moon_r07: cardArtPending('🍷'),
  moon_r08: cardArtPending('🩸'),
  moon_r09: cardArtPending('♾️'),
  moon_r10: cardArtPending('✨'),
  moon_sr01: { file: 'assets/units/moon_sr01_day.png', status: 'provisional', icon: '🎭' },
  moon_sr02: { file: 'assets/units/moon_sr02.png', status: 'provisional', icon: '🪓' },
  moon_sr03: { file: 'assets/units/moon_sr03.png', status: 'provisional', icon: '🔮' },
  moon_sr04: cardArtPending('🌕'),
  moon_sr05: cardArtPending('💎'),
  moon_ur01: { file: 'assets/units/moon_ur01.png', status: 'provisional', icon: '👑' },
  moon_ur02: { file: 'assets/units/moon_ur02.png', status: 'provisional', icon: '🕊️' },
  moon_ur03: { file: 'assets/units/moon_ur03.png', status: 'provisional', icon: '🧛' },
  moon_ur04: cardArtPending('🌕'),
  moon_ur05: cardArtPending('📜'),
  moon_gsr01: cardArtPending('⏳'),
  moon_gsr02: cardArtPending('⚔️'),
  moon_gsr03: { file: 'assets/units/moon_gsr03.png', status: 'provisional', icon: '🕊️' },
  moon_gur01: { file: 'assets/units/moon_gur01.png', status: 'provisional', icon: '🌗' },
  moon_gur02: { file: 'assets/units/moon_gur02.png', status: 'provisional', icon: '🩸' },
  moon_gur03: { file: 'assets/units/moon_gur03.png', status: 'provisional', icon: '🗡️' },
  moon_t01: { file: 'assets/units/moon_t01.png', status: 'provisional', icon: '🛡️' },
};
// Phase 48 カード画像の個別指定枠。画像差し替え時はここへ file を登録する
// だけでよく、カード性能・ID・セーブデータは変更しない。未登録は仮アイコン。
// Phase 49 N01〜N10・R01〜R10、Phase 50 SR01〜SR05・UR01〜UR05・
// 生成専用T01・限定GSR01〜GSR03/GUR01〜GUR03のカード絵を登録
// （provisional。原本・SHAは asset_manifest.json の
// phase49_moonshadow_art_20261226 / phase50_moonshadow_art_20261226）。
// 二重形態 N05/R01/R05/SR01は昼夜両形態を個別登録し、戦闘中の昼夜で
// 表示を切り替える（UR01は二重形態だがカード絵1点のため昼夜共通）。
// 盤面用立ち絵はカード絵を流用せず分離管理。Phase 51でフォロワー
// 27点の立ち絵を登録（二重形態は昼夜両形態を個別登録）。
const MOONSHADOW_CARD_ART_FILES = {
  moon_n01: 'moon_n01', moon_n02: 'moon_n02', moon_n03: 'moon_n03',
  moon_n04: 'moon_n04', moon_n06: 'moon_n06', moon_n07: 'moon_n07',
  moon_n08: 'moon_n08', moon_n09: 'moon_n09', moon_n10: 'moon_n10',
  moon_r02: 'moon_r02', moon_r03: 'moon_r03', moon_r04: 'moon_r04',
  moon_r06: 'moon_r06', moon_r07: 'moon_r07', moon_r08: 'moon_r08',
  moon_r09: 'moon_r09', moon_r10: 'moon_r10',
  moon_sr02: 'moon_sr02', moon_sr03: 'moon_sr03', moon_sr04: 'moon_sr04',
  moon_sr05: 'moon_sr05',
  moon_ur01: 'moon_ur01', moon_ur02: 'moon_ur02', moon_ur03: 'moon_ur03',
  moon_ur04: 'moon_ur04', moon_ur05: 'moon_ur05',
  moon_gsr01: 'moon_gsr01', moon_gsr02: 'moon_gsr02',
  moon_gsr03: 'moon_gsr03',
  moon_gur01: 'moon_gur01', moon_gur02: 'moon_gur02',
  moon_gur03: 'moon_gur03',
  moon_t01: 'moon_t01',
};
const MOONSHADOW_DUAL_ART_FILES = {
  moon_n05: ['moon_n05_day', 'moon_n05_night'],
  moon_r01: ['moon_r01_day', 'moon_r01_night'],
  moon_r05: ['moon_r05_day', 'moon_r05_night'],
  moon_sr01: ['moon_sr01_day', 'moon_sr01_night'],
};
const moonArtSlot = name => name
  ? { file: `assets/cards/art/${name}.png`, status: 'provisional' }
  : { file: null, status: 'pending' };
// Phase 51 盤面用立ち絵（assets/units/）。二重形態 N05/R01/R05/SR01 は
// 昼夜両形態を個別登録し、戦闘中の昼夜で切り替える。
const MOONSHADOW_STANDEE_FILES = {
  moon_n01: 'moon_n01', moon_n02: 'moon_n02', moon_n03: 'moon_n03',
  moon_n04: 'moon_n04', moon_n06: 'moon_n06',
  moon_r02: 'moon_r02', moon_r03: 'moon_r03', moon_r04: 'moon_r04',
  moon_r06: 'moon_r06',
  moon_sr02: 'moon_sr02', moon_sr03: 'moon_sr03',
  moon_ur01: 'moon_ur01', moon_ur02: 'moon_ur02', moon_ur03: 'moon_ur03',
  moon_gsr03: 'moon_gsr03', moon_gur01: 'moon_gur01',
  moon_gur02: 'moon_gur02', moon_gur03: 'moon_gur03',
  moon_t01: 'moon_t01',
};
const MOONSHADOW_DUAL_STANDEE_FILES = {
  moon_n05: ['moon_n05_day', 'moon_n05_night'],
  moon_r01: ['moon_r01_day', 'moon_r01_night'],
  moon_r05: ['moon_r05_day', 'moon_r05_night'],
  moon_sr01: ['moon_sr01_day', 'moon_sr01_night'],
};
const moonStandeeSlot = name => name
  ? { file: `assets/units/${name}.png`, status: 'provisional' }
  : { file: null, status: 'pending' };
export const MOONSHADOW_CARD_ART_SLOTS = Object.fromEntries(
  Object.keys(CARD_ART).filter(id => id.startsWith('moon_')).map(id => [id, {
    cardArt: moonArtSlot(MOONSHADOW_CARD_ART_FILES[id] ||
      MOONSHADOW_DUAL_ART_FILES[id]?.[0]),
    dayCardArt: moonArtSlot(MOONSHADOW_DUAL_ART_FILES[id]?.[0]),
    nightCardArt: moonArtSlot(MOONSHADOW_DUAL_ART_FILES[id]?.[1]),
    standee: moonStandeeSlot(MOONSHADOW_STANDEE_FILES[id] ||
      MOONSHADOW_DUAL_STANDEE_FILES[id]?.[0]),
    dayStandee: moonStandeeSlot(MOONSHADOW_DUAL_STANDEE_FILES[id]?.[0]),
    nightStandee: moonStandeeSlot(MOONSHADOW_DUAL_STANDEE_FILES[id]?.[1]),
  }]));
export const moonshadowCardArtSlot = (cardId, phase = null) => {
  const slot = MOONSHADOW_CARD_ART_SLOTS[cardId];
  if (!slot) return null;
  if (phase === 'day' && slot.dayCardArt.file) return slot.dayCardArt;
  if (phase === 'night' && slot.nightCardArt.file) return slot.nightCardArt;
  return slot.cardArt;
};
export const cardArt = cardId => CARD_ART[cardId] || cardArtPending('🃏');
// Phase 51 盤面用立ち絵。月影二重形態は戦闘中の昼夜（phase）に対応した
// 立ち絵を返し、それ以外は cardArt をそのまま返す（表示専用）。
export const standeeArt = (cardId, phase = null) => {
  const slot = MOONSHADOW_CARD_ART_SLOTS[cardId];
  const base = cardArt(cardId);
  if (!slot || !phase) return base;
  const picked = phase === 'night' ? slot.nightStandee : slot.dayStandee;
  return picked?.file ? { ...base, ...picked } : base;
};


// カードUI（2026-12-20 採用素材パック v1.0）。
// フレーム・数値装飾・種別アイコン・裏面は正式採用。個別イラスト7点は
// 採用済み比較画像からの切り出し検証素材であり、盤面立ち絵には流用しない。
// 未制作カードは同じレア度枠＋既存仮アイコン／仮画像でフォールバックする。
const cardUiAsset = (file, status = 'approved') => ({ file, status });
export const CARD_UI_ASSETS = {
  version: 'storybook-card-ui-handoff-1.0',
  canvas: { width: 600, height: 1000 },
  frames: {
    N: cardUiAsset('assets/cards/frames/N.png'),
    R: cardUiAsset('assets/cards/frames/R.png'),
    // Phase 14: SR=金フレーム、UR=虹フレーム（ユーザー提供、provisional。
    // 原本・旧フレーム・SHAは asset_manifest.json の
    // phase14_card_frames_20261224。N/Rは既存の正式採用を維持）
    SR: cardUiAsset('assets/cards/frames/SR.png', 'provisional'),
    UR: cardUiAsset('assets/cards/frames/UR.png', 'provisional'),
    // トークンは収集カードではないため、表示時はN枠を流用する。
    TOKEN: cardUiAsset('assets/cards/frames/N.png'),
  },
  ui: {
    back: cardUiAsset('assets/cards/ui/card_back.png'),
    mana: cardUiAsset('assets/cards/ui/mana.png'),
    attack: cardUiAsset('assets/cards/ui/attack.png'),
    hp: cardUiAsset('assets/cards/ui/hp.png'),
    unit: cardUiAsset('assets/cards/ui/unit.png'),
    spell: cardUiAsset('assets/cards/ui/spell.png'),
  },
  art: {
    neu_u01: cardUiAsset('assets/cards/art/neu_u01.png', 'provisional'),
    toy_u04: cardUiAsset('assets/cards/art/toy_u04.png', 'provisional'),
    toy_u06: cardUiAsset('assets/cards/art/toy_u06.png', 'provisional'),
    toy_u07: cardUiAsset('assets/cards/art/toy_u07.png', 'provisional'),
    neu_s04: cardUiAsset('assets/cards/art/neu_s04.png', 'provisional'),
    // 無属性ユニット6種（2026-12-20 背景付きシート3分割、provisional）
    neu_u02: cardUiAsset('assets/cards/art/neu_u02.png', 'provisional'),
    neu_u03: cardUiAsset('assets/cards/art/neu_u03.png', 'provisional'),
    neu_u04: cardUiAsset('assets/cards/art/neu_u04.png', 'provisional'),
    neu_u05: cardUiAsset('assets/cards/art/neu_u05.png', 'provisional'),
    neu_u06: cardUiAsset('assets/cards/art/neu_u06.png', 'provisional'),
    neu_u07: cardUiAsset('assets/cards/art/neu_u07.png', 'provisional'),
    toy_s02: cardUiAsset('assets/cards/art/toy_s02.png', 'provisional'),
    toy_s03: cardUiAsset('assets/cards/art/toy_s03.png', 'provisional'),
    // 無属性スペル追加第1弾（2026-12-20、provisional。neu_s04は置き換えない）
    neu_s01: cardUiAsset('assets/cards/art/neu_s01.png', 'provisional'),
    neu_s02: cardUiAsset('assets/cards/art/neu_s02.png', 'provisional'),
    neu_s03: cardUiAsset('assets/cards/art/neu_s03.png', 'provisional'),
    neu_s05: cardUiAsset('assets/cards/art/neu_s05.png', 'provisional'),
    neu_s06: cardUiAsset('assets/cards/art/neu_s06.png', 'provisional'),
    // おもちゃの国4種（2026-12-20 背景付き画像をイラスト窓比率へクロップ、provisional）
    toy_u01: cardUiAsset('assets/cards/art/toy_u01.png', 'provisional'),
    toy_u02: cardUiAsset('assets/cards/art/toy_u02.png', 'provisional'),
    toy_u03: cardUiAsset('assets/cards/art/toy_u03.png', 'provisional'),
    toy_s01: cardUiAsset('assets/cards/art/toy_s01.png', 'provisional'),
    // 玩具職人（R）・ぬいぐるみの守護者（SR）（2026-12-20 背景付き画像クロップ、provisional）
    toy_u05: cardUiAsset('assets/cards/art/toy_u05.png', 'provisional'),
    toy_u08: cardUiAsset('assets/cards/art/toy_u08.png', 'provisional'),
    // 旅の魔法使い（R）・星灯の騎士（SR）・忘れられた玩具の王（UR）
    // （2026-12-20 ユーザー提供。王は切り出し検証絵から独立絵へ置換、provisional）
    neu_u08: cardUiAsset('assets/cards/art/neu_u08.png', 'provisional'),
    neu_u09: cardUiAsset('assets/cards/art/neu_u09.png', 'provisional'),
    // Beta 0.2新規カード20種（2026-12-21 ユーザー提供シート5点＋単体2点から
    // 切り出し、provisional。原本シートは assets/cards/reference/beta021_*、
    // 割り当て・切り出し座標・SHAは assets/asset_manifest.json の
    // beta021_card_art_20261221。盤面立ち絵は CARD_ART 側で分離管理し、
    // カード絵を立ち絵に流用しない。ユニット9種の立ち絵は Beta 0.2.2 で
    // 別途登録済み、スペル11種は盤面に出ない）
    toy_u13: cardUiAsset('assets/cards/art/toy_u13.png', 'provisional'),
    toy_s04: cardUiAsset('assets/cards/art/toy_s04.png', 'provisional'),
    toy_s05: cardUiAsset('assets/cards/art/toy_s05.png', 'provisional'),
    toy_s06: cardUiAsset('assets/cards/art/toy_s06.png', 'provisional'),
    toy_s07: cardUiAsset('assets/cards/art/toy_s07.png', 'provisional'),
    toy_u14: cardUiAsset('assets/cards/art/toy_u14.png', 'provisional'),
    toy_s08: cardUiAsset('assets/cards/art/toy_s08.png', 'provisional'),
    toy_u17: cardUiAsset('assets/cards/art/toy_u17.png', 'provisional'),
    toy_s09: cardUiAsset('assets/cards/art/toy_s09.png', 'provisional'),
    toy_u15: cardUiAsset('assets/cards/art/toy_u15.png', 'provisional'),
    toy_u16: cardUiAsset('assets/cards/art/toy_u16.png', 'provisional'),
    neu_u10: cardUiAsset('assets/cards/art/neu_u10.png', 'provisional'),
    neu_u11: cardUiAsset('assets/cards/art/neu_u11.png', 'provisional'),
    neu_u12: cardUiAsset('assets/cards/art/neu_u12.png', 'provisional'),
    neu_u13: cardUiAsset('assets/cards/art/neu_u13.png', 'provisional'),
    neu_s07: cardUiAsset('assets/cards/art/neu_s07.png', 'provisional'),
    neu_s08: cardUiAsset('assets/cards/art/neu_s08.png', 'provisional'),
    neu_s09: cardUiAsset('assets/cards/art/neu_s09.png', 'provisional'),
    neu_s10: cardUiAsset('assets/cards/art/neu_s10.png', 'provisional'),
    neu_s11: cardUiAsset('assets/cards/art/neu_s11.png', 'provisional'),
    // Beta 0.2.3 残り4種（2026-12-21 立ち絵シート流用をユーザーが明示許可。
    // 抽出済み透過立ち絵＋絵本調の自作背景を合成、provisional。
    // 処理・SHAは asset_manifest.json の beta023_card_art_20261221。
    // これでBeta 0.2新規24種全てにカード絵が揃った）
    toy_u09: cardUiAsset('assets/cards/art/toy_u09.png', 'provisional'),
    toy_u10: cardUiAsset('assets/cards/art/toy_u10.png', 'provisional'),
    toy_u11: cardUiAsset('assets/cards/art/toy_u11.png', 'provisional'),
    toy_u12: cardUiAsset('assets/cards/art/toy_u12.png', 'provisional'),
    // Phase 10 限定7種（2026-12-24 ユーザー提供画像の中心クロップ546x600、
    // provisional。原本・クロップ範囲・SHAは asset_manifest.json の
    // phase10_limited_card_art_20261224）
    toy_s10: cardUiAsset('assets/cards/art/toy_s10.png', 'provisional'),
    toy_u18: cardUiAsset('assets/cards/art/toy_u18.png', 'provisional'),
    toy_u19: cardUiAsset('assets/cards/art/toy_u19.png', 'provisional'),
    toy_u20: cardUiAsset('assets/cards/art/toy_u20.png', 'provisional'),
    toy_u21: cardUiAsset('assets/cards/art/toy_u21.png', 'provisional'),
    toy_u22: cardUiAsset('assets/cards/art/toy_u22.png', 'provisional'),
    toy_s11: cardUiAsset('assets/cards/art/toy_s11.png', 'provisional'),
    // Phase 12 無属性限定SR6種＋Phase 12.1 UR6種（2026-12-24
    // ユーザー提供画像の中心クロップ546x600、provisional。原本・
    // クロップ範囲・SHAは asset_manifest.json の
    // phase12_neutral_limited_card_art_20261224）
    neu_l01: cardUiAsset('assets/cards/art/neu_l01.png', 'provisional'),
    neu_l02: cardUiAsset('assets/cards/art/neu_l02.png', 'provisional'),
    neu_l03: cardUiAsset('assets/cards/art/neu_l03.png', 'provisional'),
    neu_l04: cardUiAsset('assets/cards/art/neu_l04.png', 'provisional'),
    neu_l05: cardUiAsset('assets/cards/art/neu_l05.png', 'provisional'),
    neu_l06: cardUiAsset('assets/cards/art/neu_l06.png', 'provisional'),
    neu_l07: cardUiAsset('assets/cards/art/neu_l07.png', 'provisional'),
    neu_l08: cardUiAsset('assets/cards/art/neu_l08.png', 'provisional'),
    neu_l09: cardUiAsset('assets/cards/art/neu_l09.png', 'provisional'),
    neu_l10: cardUiAsset('assets/cards/art/neu_l10.png', 'provisional'),
    neu_l11: cardUiAsset('assets/cards/art/neu_l11.png', 'provisional'),
    neu_l12: cardUiAsset('assets/cards/art/neu_l12.png', 'provisional'),
    // Phase 18 魔法の国20種（2026-12-24 ユーザー提供シート4点から
    // 象限分割＋中心クロップ546x600、provisional。原本シート・割り当て・
    // クロップ範囲・SHAは asset_manifest.json の
    // phase18_magic_card_art_20261224。フォロワー9種の立ち絵は未提供の
    // ため盤面表示は現行の仮アイコン維持、カード絵を立ち絵に流用しない）
    mgc_n01: cardUiAsset('assets/cards/art/mgc_n01.png', 'provisional'),
    mgc_n02: cardUiAsset('assets/cards/art/mgc_n02.png', 'provisional'),
    mgc_n03: cardUiAsset('assets/cards/art/mgc_n03.png', 'provisional'),
    mgc_n04: cardUiAsset('assets/cards/art/mgc_n04.png', 'provisional'),
    mgc_n05: cardUiAsset('assets/cards/art/mgc_n05.png', 'provisional'),
    mgc_n06: cardUiAsset('assets/cards/art/mgc_n06.png', 'provisional'),
    mgc_n07: cardUiAsset('assets/cards/art/mgc_n07.png', 'provisional'),
    mgc_n08: cardUiAsset('assets/cards/art/mgc_n08.png', 'provisional'),
    mgc_n09: cardUiAsset('assets/cards/art/mgc_n09.png', 'provisional'),
    mgc_r01: cardUiAsset('assets/cards/art/mgc_r01.png', 'provisional'),
    mgc_r02: cardUiAsset('assets/cards/art/mgc_r02.png', 'provisional'),
    mgc_r03: cardUiAsset('assets/cards/art/mgc_r03.png', 'provisional'),
    mgc_r04: cardUiAsset('assets/cards/art/mgc_r04.png', 'provisional'),
    mgc_r05: cardUiAsset('assets/cards/art/mgc_r05.png', 'provisional'),
    mgc_r06: cardUiAsset('assets/cards/art/mgc_r06.png', 'provisional'),
    mgc_r07: cardUiAsset('assets/cards/art/mgc_r07.png', 'provisional'),
    mgc_r08: cardUiAsset('assets/cards/art/mgc_r08.png', 'provisional'),
    mgc_r09: cardUiAsset('assets/cards/art/mgc_r09.png', 'provisional'),
    mgc_r10: cardUiAsset('assets/cards/art/mgc_r10.png', 'provisional'),
    mgc_r11: cardUiAsset('assets/cards/art/mgc_r11.png', 'provisional'),
    // Phase 19 魔法の国残り22種（2026-12-24 ユーザー提供シート4点から
    // 象限分割＋中心クロップ546x600、provisional。原本シート・割り当て・
    // クロップ範囲・SHAは asset_manifest.json の
    // phase19_magic_card_art_20261224。これで魔法42種すべてカード絵あり。
    // フォロワー立ち絵は未提供のため盤面表示は現行の仮アイコン維持）
    mgc_n10: cardUiAsset('assets/cards/art/mgc_n10.png', 'provisional'),
    mgc_n11: cardUiAsset('assets/cards/art/mgc_n11.png', 'provisional'),
    mgc_n12: cardUiAsset('assets/cards/art/mgc_n12.png', 'provisional'),
    mgc_sr01: cardUiAsset('assets/cards/art/mgc_sr01.png', 'provisional'),
    mgc_sr02: cardUiAsset('assets/cards/art/mgc_sr02.png', 'provisional'),
    mgc_sr03: cardUiAsset('assets/cards/art/mgc_sr03.png', 'provisional'),
    mgc_sr04: cardUiAsset('assets/cards/art/mgc_sr04.png', 'provisional'),
    mgc_sr05: cardUiAsset('assets/cards/art/mgc_sr05.png', 'provisional'),
    mgc_sr06: cardUiAsset('assets/cards/art/mgc_sr06.png', 'provisional'),
    mgc_sr07: cardUiAsset('assets/cards/art/mgc_sr07.png', 'provisional'),
    mgc_sr08: cardUiAsset('assets/cards/art/mgc_sr08.png', 'provisional'),
    mgc_sr09: cardUiAsset('assets/cards/art/mgc_sr09.png', 'provisional'),
    mgc_sr10: cardUiAsset('assets/cards/art/mgc_sr10.png', 'provisional'),
    mgc_ur01: cardUiAsset('assets/cards/art/mgc_ur01.png', 'provisional'),
    mgc_ur02: cardUiAsset('assets/cards/art/mgc_ur02.png', 'provisional'),
    mgc_ur03: cardUiAsset('assets/cards/art/mgc_ur03.png', 'provisional'),
    mgc_ur04: cardUiAsset('assets/cards/art/mgc_ur04.png', 'provisional'),
    mgc_ur05: cardUiAsset('assets/cards/art/mgc_ur05.png', 'provisional'),
    mgc_t01: cardUiAsset('assets/cards/art/mgc_t01.png', 'provisional'),
    mgc_t02: cardUiAsset('assets/cards/art/mgc_t02.png', 'provisional'),
    mgc_t03: cardUiAsset('assets/cards/art/mgc_t03.png', 'provisional'),
    mgc_t04: cardUiAsset('assets/cards/art/mgc_t04.png', 'provisional'),
    // Phase 31 新規6種（provisional。原本・SHAは asset_manifest.json の
    // phase31_magic_card_art_20261225）
    mgc_ur06: cardUiAsset('assets/cards/art/mgc_ur06.png', 'provisional'),
    mgc_sr11: cardUiAsset('assets/cards/art/mgc_sr11.png', 'provisional'),
    mgc_sr12: cardUiAsset('assets/cards/art/mgc_sr12.png', 'provisional'),
    mgc_r12: cardUiAsset('assets/cards/art/mgc_r12.png', 'provisional'),
    mgc_ur07: cardUiAsset('assets/cards/art/mgc_ur07.png', 'provisional'),
    mgc_t07: cardUiAsset('assets/cards/art/mgc_t07.png', 'provisional'),
    // Phase 34 新規3種（provisional。原本・SHAは asset_manifest.json の
    // phase34_magic_card_art_20261225）
    mgc_sr13: cardUiAsset('assets/cards/art/mgc_sr13.png', 'provisional'),
    mgc_r13: cardUiAsset('assets/cards/art/mgc_r13.png', 'provisional'),
    mgc_r14: cardUiAsset('assets/cards/art/mgc_r14.png', 'provisional'),
    // Phase 48 月影36種＋生成1種。Phase 49でN01〜N10・R01〜R10、
    // Phase 50でSR01〜SR05・UR01〜UR05・限定6種・生成専用T01のカード絵を
    // 登録（provisional、二重形態は昼形態が既定・夜はスロット切替）。
    // これで月影36種＋生成専用1種のカード絵が揃った
    moon_n01: cardUiAsset('assets/cards/art/moon_n01.png', 'provisional'),
    moon_n02: cardUiAsset('assets/cards/art/moon_n02.png', 'provisional'),
    moon_n03: cardUiAsset('assets/cards/art/moon_n03.png', 'provisional'),
    moon_n04: cardUiAsset('assets/cards/art/moon_n04.png', 'provisional'),
    moon_n05: cardUiAsset('assets/cards/art/moon_n05_day.png', 'provisional'),
    moon_n06: cardUiAsset('assets/cards/art/moon_n06.png', 'provisional'),
    moon_n07: cardUiAsset('assets/cards/art/moon_n07.png', 'provisional'),
    moon_n08: cardUiAsset('assets/cards/art/moon_n08.png', 'provisional'),
    moon_n09: cardUiAsset('assets/cards/art/moon_n09.png', 'provisional'),
    moon_n10: cardUiAsset('assets/cards/art/moon_n10.png', 'provisional'),
    moon_r01: cardUiAsset('assets/cards/art/moon_r01_day.png', 'provisional'),
    moon_r02: cardUiAsset('assets/cards/art/moon_r02.png', 'provisional'),
    moon_r03: cardUiAsset('assets/cards/art/moon_r03.png', 'provisional'),
    moon_r04: cardUiAsset('assets/cards/art/moon_r04.png', 'provisional'),
    moon_r05: cardUiAsset('assets/cards/art/moon_r05_day.png', 'provisional'),
    moon_r06: cardUiAsset('assets/cards/art/moon_r06.png', 'provisional'),
    moon_r07: cardUiAsset('assets/cards/art/moon_r07.png', 'provisional'),
    moon_r08: cardUiAsset('assets/cards/art/moon_r08.png', 'provisional'),
    moon_r09: cardUiAsset('assets/cards/art/moon_r09.png', 'provisional'),
    moon_r10: cardUiAsset('assets/cards/art/moon_r10.png', 'provisional'),
    moon_sr01: cardUiAsset('assets/cards/art/moon_sr01_day.png', 'provisional'),
    moon_sr02: cardUiAsset('assets/cards/art/moon_sr02.png', 'provisional'),
    moon_sr03: cardUiAsset('assets/cards/art/moon_sr03.png', 'provisional'),
    moon_sr04: cardUiAsset('assets/cards/art/moon_sr04.png', 'provisional'),
    moon_sr05: cardUiAsset('assets/cards/art/moon_sr05.png', 'provisional'),
    moon_ur01: cardUiAsset('assets/cards/art/moon_ur01.png', 'provisional'),
    moon_ur02: cardUiAsset('assets/cards/art/moon_ur02.png', 'provisional'),
    moon_ur03: cardUiAsset('assets/cards/art/moon_ur03.png', 'provisional'),
    moon_ur04: cardUiAsset('assets/cards/art/moon_ur04.png', 'provisional'),
    moon_ur05: cardUiAsset('assets/cards/art/moon_ur05.png', 'provisional'),
    moon_gsr01: cardUiAsset('assets/cards/art/moon_gsr01.png', 'provisional'),
    moon_gsr02: cardUiAsset('assets/cards/art/moon_gsr02.png', 'provisional'),
    moon_gsr03: cardUiAsset('assets/cards/art/moon_gsr03.png', 'provisional'),
    moon_gur01: cardUiAsset('assets/cards/art/moon_gur01.png', 'provisional'),
    moon_gur02: cardUiAsset('assets/cards/art/moon_gur02.png', 'provisional'),
    moon_gur03: cardUiAsset('assets/cards/art/moon_gur03.png', 'provisional'),
    moon_t01: cardUiAsset('assets/cards/art/moon_t01.png', 'provisional'),
  },
  layout: {
    art: { left: 0.045, top: 0.05, width: 0.91, height: 0.6 },
    mana: { left: 0.0017, top: 0.008, width: 0.29 },
    typeIcon: { right: 0.045, top: 0.045, width: 0.105 },
    title: { left: 0.1, top: 0.649, width: 0.8, height: 0.077 },
    meta: { left: 0.095, top: 0.741, width: 0.81, height: 0.032 },
    unitEffect: { left: 0.09, top: 0.782, width: 0.82, height: 0.126 },
    spellEffect: { left: 0.09, top: 0.782, width: 0.82, height: 0.163 },
    attack: { left: 0.018, bottom: 0.016, width: 0.17 },
    hp: { right: 0.018, bottom: 0.016, width: 0.17 },
  },
};
export const cardFrameFile = rarity =>
  (CARD_UI_ASSETS.frames[rarity] || CARD_UI_ASSETS.frames.N).file;
export const cardUiFile = name => CARD_UI_ASSETS.ui[name]?.file ?? null;
// カード表示専用イラスト。未制作は既存の仮画像／仮アイコンへフォールバックし、
// 盤面立ち絵用の cardArt とは分離する（切り出し画像を立ち絵にしない）。
export function cardUiArt(cardId, phase = null) {
  // Phase 49 二重形態カードは戦闘中の昼夜に対応したカード絵を表示する
  if (phase === 'day' || phase === 'night') {
    const slot = moonshadowCardArtSlot(cardId, phase);
    if (slot?.file)
      return { ...slot, icon: cardArt(cardId).icon, adoptedCrop: true };
  }
  const adopted = CARD_UI_ASSETS.art[cardId];
  if (adopted?.file) return { ...adopted, icon: cardArt(cardId).icon, adoptedCrop: true };
  const standee = cardArt(cardId);
  // カード絵未送付の収集カード（standeeOnly）は立ち絵をカード絵へ流用せず
  // 仮アイコンのままにする。トークンは従来どおり立ち絵をフォールバック表示
  if (standee.standeeOnly)
    return { file: null, status: 'pending', icon: standee.icon, adoptedCrop: false };
  return { ...standee, adoptedCrop: false };
}


// 汎用戦闘VFX（2026-12-20 v1.0、provisional）。512×512透過PNGの静止画
// スプライトであり連続コマではない。AnimationManager側で位置・拡大率・
// 動きを制御し、pointer-events:none・終了/遷移/省略時に除去する。
const vfxAsset = (id, anchor, durationMs, layer, motion) => ({
  file: `assets/vfx/${id}.png`, status: 'provisional', anchor, durationMs, layer, motion,
});
export const VFX_ASSETS = {
  summon_circle: vfxAsset('summon_circle', 'unit_feet', 350, 'ground', 'rotate-scale-flatten'),
  slash_gold: vfxAsset('slash_gold', 'hit_target', 160, 'over_unit', 'rotate-mirror-fade'),
  impact_flash: vfxAsset('impact_flash', 'hit_target', 140, 'over_unit', 'flash'),
  paper_fragments: vfxAsset('paper_fragments', 'unit_center', 400, 'over_unit', 'rise-rotate-fade'),
  gold_sparkles: vfxAsset('gold_sparkles', 'affected_target', 450, 'over_unit', 'rise-fade'),
  brass_gear: vfxAsset('brass_gear', 'affected_unit', 500, 'over_unit', 'rotate-center'),
  heal_green: vfxAsset('heal_green', 'healed_target', 450, 'over_unit', 'expand-rotate'),
  buff_gold: vfxAsset('buff_gold', 'affected_target_feet', 350, 'over_unit', 'rise-scale'),
  shield_aura: vfxAsset('shield_aura', 'protected_unit', 250, 'over_unit', 'pulse'),
  musical_notes: vfxAsset('musical_notes', 'affected_target_or_source', 500, 'over_unit', 'expand-rotate'),
  puppet_threads: vfxAsset('puppet_threads', 'above_resummon_target', 550, 'over_unit', 'reveal-down'),
  resummon_vortex: vfxAsset('resummon_vortex', 'legal_spawn_slot', 450, 'ground', 'rotate-scale-flatten'),
};
export const vfxFile = id => VFX_ASSETS[id]?.file ?? null;

// 境界駅ホーム演出素材（2026-12-21 ユーザー提供エフェクトシート8点を個別切り出し、
// provisional）。原本シートは assets/cards/reference/station_fx_sheet_20261221.png に保持。
// 切り出しは領域分割＋アルファトリミング＋背景の薄いアルファノイズ除去のみで、
// 絵柄・色は改変していない。演出の配置・速度・透明度は src/ui/station-fx.js の
// STATION_FX_DEFS で調整する（表示専用、ゲームロジック無関係）。
const stationFxAsset = (id, label, use, sha256) => ({
  file: `assets/station-fx/${id}.png`, status: 'provisional', label, use, sha256,
});
export const STATION_FX_ASSETS = {
  cloud_blue: stationFxAsset('cloud_blue', '青い雲', '蒸気',
    '26979b576ccebf58d5eec6f29b46d4df426930b6fff36ebbba1775ffe3baaa18'),
  cloud_purple: stationFxAsset('cloud_purple', '紫の雲', '蒸気',
    'bcc198a077eb948bb7900c12b07d62af1ea421ab70cc77ac17664e37c3a315a8'),
  star_gold: stationFxAsset('star_gold', '金の星', '星空の瞬き',
    '0453483db34a9260428263778b7b3322db032ed764b38480d1ff11b5c6acfb05'),
  star_blue: stationFxAsset('star_blue', '青い星', '星空の瞬き・機関車装飾',
    '8e3ba769d74266ace4f692f88cfce12b1c5026a2e69b6e482dd96d7340c293f1'),
  glow_warm: stationFxAsset('glow_warm', '暖色の光球', 'ランタン明滅・機関車発光',
    '71dd44904b3416d69a899f2d571f364675c6218ace392344817c39ea654d0468'),
  magic_circle: stationFxAsset('magic_circle', '時空魔法陣', '大時計周囲の回転',
    '6d6a18379a9a4fc536f3a6fe08360ea4241b9e5c24c48ff83d5263ef0a7fed21'),
  trail_blue: stationFxAsset('trail_blue', '青紫の光の軌跡', '時空の線路',
    'ffbd17c8b4d81926c1a16e0d68222c2fd081e6a0c4337d812eb07611262e9787'),
  trail_gold: stationFxAsset('trail_gold', '金の光の軌跡', '時空の線路',
    '4a8dfad448e781d095242326f36de15373590956b3d7aa1eaa493eba82697ca8'),
};
export const stationFxFile = id => STATION_FX_ASSETS[id]?.file ?? null;

// 世界選択素材（Phase 03.1 正式素材。素材シート6点を個別切り出し＋透過処理。
// 原本シートは assets/cards/reference/world_select_sheet_20261221.png に保持。
// rank_dial は元の針＋ルビーを拡散インペイントで覆い、針はUI側の個別レイヤーで
// 描画する（二重表示防止）。それ以外は切り出し＋アルファトリミングのみ。）
const worldSelectAsset = (file, label, use, sha256) => ({
  file, status: 'approved', label, use, sha256,
});
export const WORLD_SELECT_ASSETS = {
  'world.toy': worldSelectAsset('assets/world-select/world_toy.png',
    'おもちゃの国の浮遊島', '世界選択・解放済みの国',
    '420523219514b9316dda60afde9c065ee768a7366c05b1a90dfb4f994649faf7'),
  'world.locked': worldSelectAsset('assets/world-select/world_locked.png',
    '未解放の国の浮遊島', '世界選択・未解放の国',
    'ea48c6a0e38bbd19bbf73e2c80d6f4133c518bb30de0abdc8f04c101f9615020'),
  // Phase 21 魔法の国浮遊島（provisional。Phase 26で通常出発可能）
  'world.moonshadow': { file: null, status: 'pending',
    label: '月影の国の浮遊島（仮）',
    use: '世界選択・月影の国（魔法の国Normalクリアで解放・暫定）' },
  'world.magic': { file: 'assets/world-select/world_magic.png',
    status: 'provisional', label: '魔法の国の浮遊島',
    use: '世界選択・魔法の国（おもちゃの国Normalクリアで解放）',
    sha256: 'e8e1710bab389ded74acf93f05a36bb93af68a55fe611af5a5959b817fa5ccbd' },
  'ui.rank_dial': worldSelectAsset('assets/world-select/rank_dial.png',
    'ランク切替ダイヤル', '世界ランク切替（針は個別レイヤー）',
    'a7bf3a8c43c1be7e252d1da810c7d3e9e5d5ad14534d2c95da31695366fa4ee9'),
  'ticket.normal': worldSelectAsset('assets/world-select/ticket_normal.png',
    'Normal乗車切符', '難易度選択 Normal',
    '0685f998991ee799d623449934e8d21a818a2bb4a91738ca0d466514e45b08b3'),
  'ticket.hard': worldSelectAsset('assets/world-select/ticket_hard.png',
    'Hard乗車切符', '難易度選択 Hard',
    'fa88dd1fed20b8027ffcde3f2f92044b0836856badc879067aeb74a4891bf612'),
  // Phase 39 Expert/Lunatic切符（provisional。名称・鍵・NEWはUI表示）
  'ticket.expert': { file: 'assets/world-select/ticket_expert.png',
    status: 'provisional', label: 'Expert乗車切符',
    use: '難易度選択 Expert（準備中・出発不可）',
    sha256: '97469b4093705d35e757961e7902fdac23ab8422a96e396b1f0921c0132579d1' },
  'ticket.lunatic': { file: 'assets/world-select/ticket_lunatic.png',
    status: 'provisional', label: 'Lunatic乗車切符',
    use: '難易度選択 Lunatic（準備中・出発不可）',
    sha256: '7abd4ced6e39f00c37461f9a2ce3d19ac6ab79dd33ebec855f152dfa3c5c30cf' },
  'icon.train': worldSelectAsset('assets/world-select/icon_train.png',
    '列車アイコン', '出発時の航路移動演出',
    '004c5b4068d352224da4f5c6a1fff35ad7fe14f6d1d9fa14bba5c92fd024ba6f'),
};
export const worldSelectFile = id => WORLD_SELECT_ASSETS[id]?.file ?? null;


// 星座型冒険マップ素材（Phase 03.2 正式素材。素材シート4枚を個別切り出し＋
// アルファトリミング。原本シートは assets/cards/reference/ に保持:
// star_sheet_20261221.png / constellation_fx_sheet_20261221.png /
// map_facility_sheet_20261221.png / teddy_constellation_source_20261221.png。
// 絵柄・色は改変していない。地形背景は既存 bg.toy-country で仮対応し、
// 星座専用の地形背景は未制作。）
const constellationAsset = (file, label, use, sha256, status = 'approved') => ({
  file, status, label, use, sha256,
});
export const CONSTELLATION_ASSETS = {
  'constellation.teddy': constellationAsset('assets/constellation/teddy_constellation.png',
    'テディベア座シルエット', 'マップ全体の巨大な半透明装飾',
    '5bb067539c8c8b99b9b125e22a7f400610dfe22d7284e2b0b9ea7547103e3622'),
  'map.facility.town': constellationAsset('assets/constellation/facility_town.png',
    '積み木の街', '通常戦マス', '776ea997f3889afe9b7fc80f2a9548ab55f3752bef457c7a38da6948f26c9a7b'),
  'map.facility.factory': constellationAsset('assets/constellation/facility_factory.png',
    'からくり工場', '強敵マス', '19b141bbc7457f3124373f4cfff4491e8fc2f372d436947b4ef485058616618e'),
  'map.facility.shop': constellationAsset('assets/constellation/facility_shop.png',
    'おもちゃ屋', 'イベントマス', 'ceaa773cad9e235d6ae07e2aa7365ea764bc6bcff6fc08afc944337d5a6e59e3'),
  'map.facility.chest': constellationAsset('assets/constellation/facility_chest.png',
    '玩具箱', '宝箱マス', '1241d408b469e4a002fa02bf20fb898acefe29ae9440dff626ebf53ee02a2209'),
  'map.facility.garden': constellationAsset('assets/constellation/facility_garden.png',
    'ぬいぐるみの庭', '休憩マス', '8dc345336fff872db037f7ea54fd00c2fbb23b79b21c21b96571bd5c5ec6d24e'),
  'map.facility.fortress': constellationAsset('assets/constellation/facility_fortress.png',
    'ぬいぐるみの砦', '中ボスマス', 'bce8d288a56e25bef8ac302bb15edb80569ac9c18c191537c3292b64f11c14c8'),
  'map.facility.castle': constellationAsset('assets/constellation/facility_castle.png',
    '人形の城', '最終ボスマス', '07e6abbda4a98ab3457f4c9dc2f36e16c669c4a10164848851e0e463802c0947'),
  'map.star.silver': constellationAsset('assets/constellation/star_silver.png',
    '銀星', '未攻略の星', 'd17d854f783e0eb7906a038d1f52ecf60aad72bc99167f604ebf5623afeb0ed3'),
  'map.star.gold': constellationAsset('assets/constellation/star_gold.png',
    '金星', '攻略済みの星', 'ed6d6b8c2b21544c8dbc73e7fff706cd763de2d0da58f107814a19a9fc95eb74'),
  'map.star.white': constellationAsset('assets/constellation/star_white.png',
    '白金星', '選択可能・選択中の星', '21905aa9f26a165a50a8fcbb4be4bbeabd75a9f82a42819ff8177deeb8392942'),
  'map.star.laurel': constellationAsset('assets/constellation/star_laurel.png',
    '月桂樹付き金星', '中ボスの星', 'b553988947c825f06197e81fae5e510eb5179f5c576bd715cdac5fdc8c3ed5b5'),
  'map.star.red': constellationAsset('assets/constellation/star_red.png',
    '赤星', '強敵の星', '8ab74e7ac05e0eb7b47c8b9733750678a876da4489e45ec8b53f2d6b43b9843d'),
  'map.star.crown': constellationAsset('assets/constellation/star_crown.png',
    '王冠付き紫星', '最終ボスの星', 'f1802246b303e419cba46c25022dda64fa2164ad839f8c4f0f619c732e13b7a9'),
  'map.fx.magic-circle': constellationAsset('assets/constellation/fx_magic_circle.png',
    '黄金の魔法陣', '星座完成演出', 'bb51f42142a271a14abe585772d358eb6570690755ee334ddf6fd2da47e94c58'),
  'map.fx.big-star': constellationAsset('assets/constellation/fx_big_star.png',
    '大きな星光', '星の点灯演出', '19085938977b9b2127f5c9196e693476fcf0a5577c123b4ddb83bfd1648b5f28'),
  'map.fx.orbit': constellationAsset('assets/constellation/fx_orbit.png',
    '楕円の光軌跡', '選択・移動エフェクト', 'c20a11737d53147a9ae60fc91793ee3bdd97718c7d01091dde34f61415941e2f'),
  'map.fx.stardust': constellationAsset('assets/constellation/fx_stardust.png',
    '星屑', '星座完成演出', '2d11033e457035ec4f337d4d44ed18cc199ca09baad94f048701453319a54fa5'),
  // Phase 28 魔法の国マップ素材（provisional。原本シートは
  // assets/cards/reference/phase28_*_source_20261225.png に保持）
  'constellation.magic-book': constellationAsset(
    'assets/constellation/magic_book_constellation.png',
    '魔導書座シルエット', '魔法の国マップ全体の巨大な半透明装飾',
    '3ffa6e49f677b215462366e1983e0cb8ce0061372fbcd77db7ddfefc7e8f0a25', 'provisional'),
  'map.facility.magic-town': constellationAsset(
    'assets/constellation/facility_magic_town.png',
    '学院街', '魔法の国 通常戦マス',
    'cd6e1e3d545fc6f2b5306bf715e3c0cb1edeed619093c825542ab0b5762b64ec', 'provisional'),
  'map.facility.magic-tower': constellationAsset(
    'assets/constellation/facility_magic_tower.png',
    '禁忌の研究塔', '魔法の国 強敵マス',
    '7ce6370f927d0412c01b5e66f0dab3ae48dd3cbe646a572ecab321b6b49fab68', 'provisional'),
  'map.facility.magic-lab': constellationAsset(
    'assets/constellation/facility_magic_lab.png',
    '魔法研究室', '魔法の国 イベントマス',
    'b1c68c11194db60ad173640f1f47e0764a967b41edb2241ff39a29903228b24c', 'provisional'),
  'map.facility.magic-chest': constellationAsset(
    'assets/constellation/facility_magic_chest.png',
    '魔導宝箱', '魔法の国 宝箱マス',
    '646883a907d62113a3681dcc2fa02b7983e8f0b9ca2d6d171afbee7b136d7340', 'provisional'),
  'map.facility.magic-spring': constellationAsset(
    'assets/constellation/facility_magic_spring.png',
    '魔力の泉', '魔法の国 休憩マス',
    'f0dfddb31b7a8fb91de5a4d1fb2de45670fdb1ad0b75448d7614cbcfb60f945f', 'provisional'),
  'map.facility.magic-archive': constellationAsset(
    'assets/constellation/facility_magic_archive.png',
    '禁書保管庫', '魔法の国 中ボスマス',
    'd71e3e8c408ee7849dbff23ea74d0f85911d86a816c41c82310b6bac2d05000c', 'provisional'),
  'map.facility.magic-palace': constellationAsset(
    'assets/constellation/facility_magic_palace.png',
    '天穹の魔導宮', '魔法の国 最終ボスマス',
    '746e4272cef7f1ef256bb77d264d34b00e6fa7a87fbc624deed2d24e55bc4951', 'provisional'),
};
export const constellationFile = id =>
  CONSTELLATION_ASSETS[id]?.file ?? WORLD_SELECT_ASSETS[id]?.file ?? assetFile(id);

// 時空魔法工房素材（Phase 03.3A 正式素材。素材シート5点を個別切り出し＋
// アルファトリミング＋薄いアルファノイズ除去のみで、絵柄・色は改変していない。
// 原本シートは assets/cards/reference/workshop_sheet_20261221.png、
// レイアウト案は同 workshop_layout_mock_20261221.png に保持（参照用・数値は仮値）。
// 天球儀は台座と回転部分を分離し、UI側で回転中心を合わせて重ねる。）
const workshopAsset = (file, label, use, sha256) => ({
  file, status: 'approved', label, use, sha256,
});
export const WORKSHOP_ASSETS = {
  'workshop.pedestal': workshopAsset('assets/workshop/pedestal.png',
    '時空修復台', '工房テーブル中央の修復台',
    'e47b93e3312248316e0170e2a9421df2f9a7b87ba4b0378a365308b02a22269b'),
  'workshop.book': workshopAsset('assets/workshop/book.png',
    '修復用の絵本', '修復台上の開いた絵本',
    '6baa29c56cdb341e4c63e1e98c4c9985e4d71401b532eec3920417a1b9bc2f03'),
  'item.story-fragment': workshopAsset('assets/workshop/story_fragment.png',
    '絵本の欠片', '素材所持数表示・強化時の飛翔演出',
    'a3c2dc1296968348417206a09a4abe53a871cf0bf49c06d505a36f02e4d622de'),
  'workshop.armillary-base': workshopAsset('assets/workshop/armillary_base.png',
    '天球儀の台座', 'テーブル装飾（静止部分）',
    'ea1c7bbd651afaee72d977c4850458fcd794102dfa8dc39c8a0e92e07c0b1ca9'),
  'workshop.armillary-ring': workshopAsset('assets/workshop/armillary_ring.png',
    '天球儀の回転部分', 'テーブル装飾（回転アニメーション）',
    'f34575493e300391c79a24b4f6e54252d5863ae189d1ff8ab707825fd244f811'),
};
// Phase 05.5 修復演出素材（ユーザー提供シート2x2を分割＋白背景透過化のみ、
// 絵柄・色は無改変。原本 assets/cards/reference/workshop_fx_sheet_20261222.png。
// 正式採否未明示のため provisional。）
const workshopFxAsset = (file, label, use, sha256) => ({
  file, status: 'provisional', label, use, sha256,
});
Object.assign(WORKSHOP_ASSETS, {
  'workshop.fx.paper-swirl': workshopFxAsset('assets/workshop/fx_paper_swirl.webp',
    '紙片の渦', '修復演出（通常Lv）',
    'ab5525da4b805a4cdab8e5e5547e99f9ac58a483c49ce4a3d4d0175925b34291'),
  'workshop.fx.circle-gold': workshopFxAsset('assets/workshop/fx_circle_gold.webp',
    '金色の魔法陣', '修復演出（Lv5到達）',
    '13d4bb1889c9f4f3d23f282e9e97f127f67d1442e5efe25ee7a65b22684fad25'),
  'workshop.fx.circle-rainbow': workshopFxAsset('assets/workshop/fx_circle_rainbow.webp',
    '虹色の魔法陣', '修復演出（Lv10到達）',
    'c12b084f220155df36641cca8629b7f285846289c5a3fc0504e8faadbdcdc265'),
  'workshop.fx.star-light': workshopFxAsset('assets/workshop/fx_star_light.webp',
    '星の光', '修復演出（完了の閃光）',
    'ef480ded44edc45b0df1d5036f23b4f3be50f9d35f9e91142dc947fb6ae149a3'),
});
export const workshopFile = id => WORKSHOP_ASSETS[id]?.file ?? assetFile(id);

// 時空の記憶書庫素材（Phase 03.3B 正式素材。共通見開き絵本は薄い
// アルファノイズ除去＋トリミングのみ。表紙4種は白背景シートから
// 個別切り出しし、境界接続の白背景のみを透過化した（絵柄・色は無改変）。
// 原本は assets/cards/reference/library_open_book_source_20261221.png と
// library_book_sheet_20261221.jpg に保持する。）
const libraryAsset = (file, label, use, sha256, status = 'approved') => ({
  file, status, label, use, sha256,
});
export const LIBRARY_ASSETS = {
  'library.open-book': libraryAsset('assets/library/open_book.png',
    '共通見開き絵本', '書庫初期画面・閲覧画面の見開き',
    '0294798bd0657cbd85656fcc0c8e233dc01743419bf4a2ad93f6225bfb5edfa9'),
  'book.neutral': libraryAsset('assets/library/book_neutral.png',
    '旅人の絵本表紙', '無属性カードの絵本',
    '2eb984beb3e9b0491e28537210b1cc9a3d81fc867da7c82a688a6d8ddb59e6a9'),
  'book.toy': libraryAsset('assets/library/book_toy.png',
    'おもちゃの国の絵本表紙', 'おもちゃの国の絵本',
    '99f484d6c55bbdd1e5df4ad01e3047d04608b676b18763e35ddc1415722e2ddb'),
  'book.toy.complete': libraryAsset('assets/library/book_toy_complete.png',
    'おもちゃの国の完全収集版表紙', '国別収集100%達成時の限定表紙',
    '442ae44ee5c3c7129a17fec9a244fc77959f813d071408b38e96531129bd4148'),
  // Phase 37 魔法の国絵本（provisional。星座はユーザー提供画像の白背景透過、
  // 表紙は星座を用いた仮表紙。原本は assets/cards/reference/ に保持）
  'book.magic': libraryAsset('assets/library/book_magic.png',
    '魔法の国の絵本表紙（仮）', '魔法の国の絵本',
    'db829108a73301164be45082395762e493331fa9ecacdcbe1e4cda9491d98550',
    'provisional'),
  'constellation.magic-library': libraryAsset(
    'assets/library/magic_constellation.png',
    '魔導書座（書庫用）', '魔法の国絵本・星の足跡の星座表示',
    'c4356ef11c46922575caa700a32a4ad1bbe4aaa74029f75894cabd8090f312b9',
    'provisional'),
  'book.moonshadow': { file: null, status: 'pending',
    label: '月影の国の絵本表紙（仮）', use: '月影の国の絵本' },
  'constellation.moonshadow-moon': { file: null, status: 'pending',
    label: '紅月座（仮）', use: '月影の国絵本・星の足跡の星座表示' },
  'book.locked': libraryAsset('assets/library/book_locked.png',
    '未解放絵本表紙', '未制作・未解放国の絵本',
    'ed6843746d57c31056390f30b7dcd6987844839e75fc5a0a4a3154f7454133b3'),
};
export const libraryFile = id => LIBRARY_ASSETS[id]?.file ?? assetFile(id);

// デッキ編成室素材（Phase 03.3C 正式採用。素材シートから個別切り出し、
// 薄いアルファノイズ(α<=12)除去＋トリミングのみ。絵柄・色は無改変。
// 原本シートとレイアウト案は assets/cards/reference/ に保持する。）
export const DECK_ROOM_ASSETS = {
  'deck.display-stand': libraryAsset('assets/deck-room/display_stand.png',
    'カード展示台', '詳細確認中カードの拡大表示',
    '48acb4b1ddfddfec4b3a2cb12f668eec24e2d3db702f5056eaa9dbbfc2ea96a7'),
  'deck.storage-box': libraryAsset('assets/deck-room/storage_box.png',
    'デッキ収納箱', '保存デッキ3枠の表示・選択',
    'fa55b70f029d240525f5c975eaf5230737fda3ac330a14ba65e46de7730a2546'),
  'deck.strategy-meter': libraryAsset('assets/deck-room/strategy_meter.png',
    '戦術計器', 'マナ分布・デッキ分析の表示',
    '6d31b80aceac75f27ba2f990b94ca70473d455c24dae16ddd3fd0e25f725c317'),
};
export const deckRoomFile = id => DECK_ROOM_ASSETS[id]?.file ?? assetFile(id);

// 旅人の休憩室素材（Phase 03.3D 正式採用）。
// 記憶の欠片・記憶の宝箱・衣装フレームは素材シートから個別切り出し
// （薄いアルファノイズ(α<=12)除去＋トリミングのみ）。
// 小物8種は白背景シートから切り出し、境界接続の白背景のみを透過化した
// （ランタン・羅針盤の囲まれた白も透過。絵柄・色は無改変）。
// 原本シートは assets/cards/reference/ に保持する。
export const REST_ROOM_ASSETS = {
  'item.memory-fragment': libraryAsset('assets/rest-room/memory_fragment.png',
    '記憶の欠片', 'リーダー育成の素材表示・演出',
    '1221c9b50003514512c782a6c95adebb1e6a8101da7ba33d39fa2297037f7a13'),
  'room.memory-chest': libraryAsset('assets/rest-room/memory_chest.png',
    '記憶の宝箱', '机上の育成入口',
    'fd019c985a0e45b3ace709d897cd62799bdf4dc2d2503cd59d6f75e064b2437a'),
  'room.costume-frame': libraryAsset('assets/rest-room/costume_frame.png',
    '衣装選択フレーム', '衣装コレクション一覧の共通フレーム',
    'fac6038a2218cf28ca7cb56279db2cc1fa0179a794145306dbb8fb99f2e8fd9b'),
  'room.traveler.suitcase': libraryAsset('assets/rest-room/traveler_suitcase.png',
    '旅人の旅行鞄', '旅人の固有小物（装飾）',
    '4a02b51e595250a2d62c3db90ab6e01fcaafd4c1e87b561765c03f6d132fa40c'),
  'room.traveler.lantern': libraryAsset('assets/rest-room/traveler_lantern.png',
    '旅人のランタン', '旅人の固有小物（装飾）',
    'b7117b3df599523becc02cf89920a9e5fb6138b0d4f52dce72c47d523524f5cf'),
  'room.traveler.compass': libraryAsset('assets/rest-room/traveler_compass.png',
    '旅人の羅針盤', '旅人の固有小物（装飾）',
    '4d25f56abedffdbaafde9669f35a9475c3625b8d5384bedf91a58486fd8676b9'),
  'room.traveler.journal': libraryAsset('assets/rest-room/traveler_journal.png',
    '旅人の旅行記', '旅人の固有小物（装飾）',
    '323af9483fa04f7f9aee2c65c363f1ad342fd97fd211700bcd7138a2da513625'),
  'room.doll.bear': libraryAsset('assets/rest-room/doll_bear.png',
    '少女のぬいぐるみ', '人形の少女の固有小物（装飾）',
    '0465eecb0c37975e02317e2cb224cbdd86774cb230dcc5672acf0c4c16fd48d1'),
  'room.doll.doll': libraryAsset('assets/rest-room/doll_doll.png',
    '少女の人形', '人形の少女の固有小物（装飾）',
    'dd8619c3cfe8c74a6db2d85f262b289b1ae5c9405fbb8c8c200c19bfba58abbd'),
  'room.doll.toybox': libraryAsset('assets/rest-room/doll_toybox.png',
    '少女の玩具箱', '人形の少女の固有小物（装飾）',
    '39472c22a88a90d498ddf302dd04e6c98d39c39bb6b4f83042ed29837830b20e'),
  'room.doll.ribbon': libraryAsset('assets/rest-room/doll_ribbon.png',
    '少女の赤いリボン', '人形の少女の固有小物（装飾）',
    'e6cc9c9f06d01efb3bab4db38f90b3323206918848cbb56737e5b9a2d39e98fe'),
};
export const restRoomFile = id => REST_ROOM_ASSETS[id]?.file ?? assetFile(id);

// Phase 03.3E 切符売り場・交換所・召喚素材（正式採用）。
// 切符シートはα≤12ノイズ除去＋切り出し、召喚機シートは白かぶり除去
// つき白背景透過化。原本シートは assets/cards/reference/ に保持。
// 名称・価格・所持数は画像に書き込まずゲーム側で動的描画する。
export const TICKET_OFFICE_ASSETS = {
  'summon.machine.body': libraryAsset('assets/ticket-office/summon_machine_body.png',
    '時空召喚機 本体', '切符売り場左側・召喚演出。円窓中心は幅49.85%・高さ39.48%',
    'c4a616c5d3307d8584d283da04854996b7a60596416d7961bc8f74cbdb107bef'),
  'summon.machine.ring': libraryAsset('assets/ticket-office/summon_machine_ring.png',
    '時空召喚機 回転歯車', '本体円窓中心へ中心合わせして回転',
    '9b6b82c55f25417f13d60002e0861109cd3cb6944a06528f70b1056bbf0cdae2'),
  'summon.machine.core': libraryAsset('assets/ticket-office/summon_machine_core.png',
    '時空召喚機 魔力コア', '本体円窓中心へ中心合わせして明滅',
    'febd896d1f91123c3208e480c192f2198a9be4995d225de3cca125360ab4a80c'),
  'ticket.gold': libraryAsset('assets/ticket-office/ticket_gold.png',
    '黄金の切符', '特別切符（未実装）・記念切符表示',
    '68d491b8a98071f3523f67f27f7d53c3d4c1728c69f881c8c6d4f4093b6b30dd'),
  'ticket.curse': libraryAsset('assets/ticket-office/ticket_curse.png',
    '呪われた切符', '特別切符（未実装）',
    '8c04141f727a92bc0861c0b5b724f47f23b609a59ed28fb9ac788504b1fd894d'),
  'ticket.phantom': libraryAsset('assets/ticket-office/ticket_phantom.png',
    '幻影の切符', '特別切符（未実装）・記念切符表示',
    '38991c3fbcc8d6255190e793b29abc81a8a1aa8b0cc3a187dc52dcfda4abfe87'),
  'ticket.reverse': libraryAsset('assets/ticket-office/ticket_reverse.png',
    '逆行の切符', '特別切符（未実装）・記念切符表示',
    'cf4a9594dcc11bb9195f01b72eb5a984586acd5d2b3a5ae9d87d3e7e7132b990'),
  'ticket.trial': libraryAsset('assets/ticket-office/ticket_trial.png',
    '試練の切符', '特別切符（未実装）・記念切符表示',
    'a674b6b69217e6a7c85bc19defe58c9bbf99b5a09c1f3112c5ede874c41e839d'),
  // Phase 09 ピンクの切符（実装済み特別切符。provisional、原本保持）
  'ticket.pink': { file: 'assets/ticket-post/ticket_pink.webp',
    status: 'provisional', label: 'ピンクの切符',
    use: '特別切符（実装済み）・贈り物の庭への切符',
    sha256: '06f76402a19f595479be965c479959b7738d8733832e73e2cf47c8f783b205ed' },
  'ticket.summon': libraryAsset('assets/ticket-office/ticket_summon.png',
    '召喚切符', '時空召喚の消費アイテム・投入演出',
    '7a51b71766fa5d63a343f9eac87683b7ff79764874f7e451ce5c90c4decebf84'),
  'currency.gold': libraryAsset('assets/ticket-office/currency_gold.png',
    '金貨', '所持通貨表示',
    '754278ba4682af6adb9ae588455bebd6fda8b209db2c574a62e6a46790cb55a4'),
  'currency.exchange-point': libraryAsset('assets/ticket-office/currency_exchange_point.png',
    '交換ポイント', '召喚の交換ポイント表示',
    '612db27f5d68d01e7fd5e6afe88e8a40b439a41dff6776730fafebb232d817ad'),
};
export const ticketOfficeFile = id => TICKET_OFFICE_ASSETS[id]?.file ?? assetFile(id);

// Phase 09 切符ポスト・クエスト素材（2026-12-23 ユーザー提供、
// 加工は透過・トリミング・リサイズのみ。正式採否は確認待ちのため
// 全て provisional。原本は assets/ticket-post/reference/ に保持し、
// 加工手順は scripts/process-phase09-assets.py に再現可能に記録）。
export const TICKET_POST_ASSETS = {
  'facility.ticket-post': { file: 'assets/ticket-post/ticket_post.webp',
    status: 'provisional', label: '切符ポスト本体',
    use: '境界駅（切符売り場左隣・境界列車右下）に別レイヤー配置',
    sha256: '1ea1e2a54a1b75a085b7b97ec741231ca09f038c47a05ce7e7be426c4aea7fa2' },
  'ticket.pink': { file: 'assets/ticket-post/ticket_pink.webp',
    status: 'provisional', label: 'ピンクの切符',
    use: '切符ポスト所持数表示・切符売り場「特別切符」一覧・結果画面',
    sha256: '06f76402a19f595479be965c479959b7738d8733832e73e2cf47c8f783b205ed' },
  'quest.gift-garden.bg': { file: 'assets/ticket-post/gift_garden_bg.webp',
    status: 'provisional', label: '贈り物の庭 絵本背景（薔薇・温室）',
    use: 'クエスト選択・出発準備・結果・クエスト戦闘の背景',
    sha256: 'a11d5b0c5b3d959ff4e5f0ef10fba7a9d905b4ba9af6316d3dcf8ebeb46966f9' },
};
export const ticketPostFile = id =>
  TICKET_POST_ASSETS[id]?.file ?? ticketOfficeFile(id);

// Phase 47 ガチャ演出「幻想の絵本」素材（2026-12-26 ユーザー提供・完成済み）。
// 動画15本（N/R/SR/UR/昇格 × 720p/1080p/1440p）と待機画像。再生成・再圧縮なし。
// 演出開始時に必要な画質のものだけ遅延読み込みする。
export const GACHA_BOOK_ASSETS = {
  'gacha.book.video.01_book_n': { file: 'assets/gacha-book/videos/01_book_n.webm', status: 'approved',
    label: 'ガチャ開帳動画 01_book_n.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: '86e12e38950d11150f3e5b212573db26732573df0764e86e1567751c831f71c2' },
  'gacha.book.video.01_book_n_1080p': { file: 'assets/gacha-book/videos/01_book_n_1080p.webm', status: 'approved',
    label: 'ガチャ開帳動画 01_book_n_1080p.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: 'c360fef3f793d1accb8ddf1acc7bd98ea40f6eaf9a2e306f51b8d8d5d7971142' },
  'gacha.book.video.01_book_n_1440p': { file: 'assets/gacha-book/videos/01_book_n_1440p.webm', status: 'approved',
    label: 'ガチャ開帳動画 01_book_n_1440p.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: '74f72e59c00a57b7e9fdba314d0cabe4bd94877d8d322f8a9945fb5aa188f3a6' },
  'gacha.book.video.02_book_r': { file: 'assets/gacha-book/videos/02_book_r.webm', status: 'approved',
    label: 'ガチャ開帳動画 02_book_r.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: '9050e66ca2804209e633c1738be898c083c3a0dff7d3fbe1d8c7d17b13c9de8b' },
  'gacha.book.video.02_book_r_1080p': { file: 'assets/gacha-book/videos/02_book_r_1080p.webm', status: 'approved',
    label: 'ガチャ開帳動画 02_book_r_1080p.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: '256d8bacdbdc08a56fa85ada76e070450c5f923e468f4ca80212d3540b8327f9' },
  'gacha.book.video.02_book_r_1440p': { file: 'assets/gacha-book/videos/02_book_r_1440p.webm', status: 'approved',
    label: 'ガチャ開帳動画 02_book_r_1440p.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: '9f6c06393ab2fa7091ced153d92cb9aa0a1b4f0b285f134d13d167c8cb7aae0a' },
  'gacha.book.video.03_book_sr': { file: 'assets/gacha-book/videos/03_book_sr.webm', status: 'approved',
    label: 'ガチャ開帳動画 03_book_sr.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: '4ce26ad9b3440c555d5c45d2f89848c39c5d7390aae1dd72d92e0049deca9668' },
  'gacha.book.video.03_book_sr_1080p': { file: 'assets/gacha-book/videos/03_book_sr_1080p.webm', status: 'approved',
    label: 'ガチャ開帳動画 03_book_sr_1080p.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: '4b83f9d0673c97bc6e1e800126f30d3a93631bda9ab2456302fde2dba26fa0d3' },
  'gacha.book.video.03_book_sr_1440p': { file: 'assets/gacha-book/videos/03_book_sr_1440p.webm', status: 'approved',
    label: 'ガチャ開帳動画 03_book_sr_1440p.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: '9d5306a8f7a4637d6fb6042b4e75b8a8c3a579b1d4b0443752f76de3530200f7' },
  'gacha.book.video.04_book_ur': { file: 'assets/gacha-book/videos/04_book_ur.webm', status: 'approved',
    label: 'ガチャ開帳動画 04_book_ur.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: 'af0d57dd016acd9aab7850996c0f0831af8b2ad93234aa9fe028dc9ddc93f362' },
  'gacha.book.video.04_book_ur_1080p': { file: 'assets/gacha-book/videos/04_book_ur_1080p.webm', status: 'approved',
    label: 'ガチャ開帳動画 04_book_ur_1080p.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: '07ed1c0dd3224da8fa1f8ebacc94b327b3e6f88da542120f16d08813b8c71d0c' },
  'gacha.book.video.04_book_ur_1440p': { file: 'assets/gacha-book/videos/04_book_ur_1440p.webm', status: 'approved',
    label: 'ガチャ開帳動画 04_book_ur_1440p.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: '7e0d2de0fa7ca9a83f167a7bfb9fbb4c1c6839ddb9fe41336bbd6f7692b23378' },
  'gacha.book.video.05_book_promotion': { file: 'assets/gacha-book/videos/05_book_promotion.webm', status: 'approved',
    label: 'ガチャ開帳動画 05_book_promotion.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: 'a7b1e69361caed21598a329ed718947dd204b776b9455ed4a5bf0cc08c158212' },
  'gacha.book.video.05_book_promotion_1080p': { file: 'assets/gacha-book/videos/05_book_promotion_1080p.webm', status: 'approved',
    label: 'ガチャ開帳動画 05_book_promotion_1080p.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: '43bc0aaa8defea50e069069ce7a7f1034f26a975daec2e033f0992f1c2417844' },
  'gacha.book.video.05_book_promotion_1440p': { file: 'assets/gacha-book/videos/05_book_promotion_1440p.webm', status: 'approved',
    label: 'ガチャ開帳動画 05_book_promotion_1440p.webm', use: 'ガチャ演出の開帳動画（完成済み素材・再圧縮なし）', sha256: 'fbbb548c6ab0b91ca49dfb43cc971714afd128464da255d2aff45c2b177089f8' },
  'gacha.book.closed': { file: 'assets/gacha-book/images/book_closed.jpg', status: 'approved',
    label: '閉じた幻想の絵本（待機画像）', use: 'ガチャ演出の待機表示（最高レアリティ不明の共通表示）', sha256: '00db50aad2f9b44a8b1563a6aeca8dfbb57075db90a5e4861fd8e445d286a66a' },
};
export const gachaBookFile = id => GACHA_BOOK_ASSETS[id]?.file ?? null;


// Phase 06.6 個別ストーリー背景・イベントCG（完成画像・加工なし）。
// 原本は assets/story/reference/ に保持。正式採否は確認待ち（provisional）。
export const STORY_ASSETS = {
  'bg.lounge': { file: 'assets/story/bg_lounge.png', status: 'provisional',
    sha256: '63e0e7b56498de3d04628b3e2e3af8b422d744ee6db5f01045ef7ab7d09ce693' },
  'cg1-new-ribbon': { file: 'assets/story/cg1_new_ribbon.png', status: 'provisional',
    sha256: '10bbab6eebc1e2f687941a73ee83b2f1e817509ab1d68ff82b75d6b646e6efe5' },
  'cg2-waiting-girl': { file: 'assets/story/cg2_waiting_girl.jpg', status: 'provisional',
    sha256: 'cd99e9670c8dee092cab53febe9d599fcca6f0b4de0441eed71965d7fe295ebf' },
  'cg3-sound-again': { file: 'assets/story/cg3_sound_again.jpg', status: 'provisional',
    sha256: '93a72d0304055ee574e608c2f7a66e86f97beeb08a53323714de3578d9cbcf41' },
  'cg4-star-river': { file: 'assets/story/cg4_star_river.jpg', status: 'provisional',
    sha256: '88a1347a47e54e0943c221e64860957bf3ce82da0f767e178ad879118f54b39d' },
  'cg5-white-page': { file: 'assets/story/cg5_white_page.jpg', status: 'provisional',
    sha256: '774a0a36f927066e6b86a6e0cc5709a6df520813827f65d9c99e1e6754da5138' },
};
export const storyAssetFile = id => STORY_ASSETS[id]?.file ?? null;

// Phase 09.1 チュートリアル背景（ユーザー提供・provisional）。
// 原本は assets/tutorial/reference/ に保持し、加工はWebP化のみ。
// 戦闘背景は未提供のため既存 bg.open-book-battle で仮実装（不足素材）。
export const TUTORIAL_ASSETS = {
  'tutorial.map-bg': { file: 'assets/tutorial/beginning_island_map.webp',
    status: 'provisional', label: 'はじまりの島マップ背景',
    sha256: '5ea96b1de8888e1e9c298951c01aaa1a9ce4be4a79c0fdfe4ea9a2218675ce27',
    source: 'ユーザー提供画像（2026-12-24、provisional。原本は assets/tutorial/reference/beginning_island_map_source_20261224.png、WebP化のみ）' },
  'tutorial.destination-bg': { file: 'assets/tutorial/destination_select.webp',
    status: 'provisional', label: '行き先選択背景',
    sha256: 'ee509750db0336880b745355ed064426bd2e6830d1f2a7fec151e90ee5ebc4d3',
    source: 'ユーザー提供画像（2026-12-24、provisional。原本は assets/tutorial/reference/destination_select_source_20261224.png、WebP化のみ）' },
  'tutorial.island-icon': { file: 'assets/tutorial/beginning_island_icon.webp',
    status: 'provisional', label: 'はじまりの島アイコン',
    sha256: 'd06a7aa2e558f3cf687188e65c2d7497b7e50227a8864965f0bd8bb4e6123aad',
    source: 'ユーザー提供画像（2026-12-24、provisional。原本は assets/tutorial/reference/beginning_island_icon_source_20261224.png、透過維持・640pxへリサイズ＋WebP化のみ）' },
  'tutorial.battle-bg': { file: null, status: 'pending',
    label: 'はじまりの島 戦闘背景（未提供・既存絵本背景で仮実装）' },
};
export const tutorialFile = id =>
  TUTORIAL_ASSETS[id]?.file ??
  (id === 'tutorial.battle-bg' ? assetFile('bg.open-book-battle') : null);

// 衣装ID → 立ち絵素材ID。未制作衣装は null（シルエット表示）。
// 衣装は性能に影響せず、表示の差し替えのみを行う。
export const OUTFIT_ASSET_IDS = {
  'traveler-default': 'char.traveler',
  'doll-girl-default': 'char.toy-doll-girl',
  'doll-girl-maid': 'char.doll-girl-maid',
  'doll-girl-bond50': 'char.doll-girl-bond50',
  'doll-girl-bond100': 'char.doll-girl-bond100',
  'doll-girl-marine-light': 'char.doll-girl-marine-light',
  'doll-girl-hard': 'char.doll-girl-hard',
  'doll-girl-bunny': 'char.doll-girl-bunny',
  'doll-girl-expert': 'char.doll-girl-expert',
  'doll-girl-maid-rose': 'char.doll-girl-maid-rose',
  'doll-girl-pajama': 'char.doll-girl-pajama',
  'doll-girl-marine-navy': 'char.doll-girl-marine-navy',
  'magic-girl-default': 'enemy.magic-final-boss',
  'magic-girl-alchemist': 'char.magic-girl-alchemist',
  'magic-girl-green-dress': 'char.magic-girl-green-dress',
  'magic-girl-witch': 'char.magic-girl-witch',
  'magic-girl-beret': 'char.magic-girl-beret',
  'magic-girl-white-gold': 'char.magic-girl-white-gold',
  'magic-girl-swimsuit': 'char.magic-girl-swimsuit',
  'magic-girl-bunny-tailcoat': 'char.magic-girl-bunny-tailcoat',
  'magic-girl-apron': 'char.magic-girl-apron',
  'roselia-default': 'char.roselia-day', // Phase 49 ロゼリア通常衣装
};
export function outfitAssetFile(outfitId, variant = 'normal') {
  const assetId = OUTFIT_ASSET_IDS[outfitId];
  return assetId ? assetFile(assetId, variant) : null;
}

// リーダーID／敵ID → 素材ID。新しい国・リーダー・敵を追加する場合は
// ここへ1行追加するだけでよい（未登録は仮アイコン表示になる）。
export const CHARACTER_ASSET_IDS = {
  'doll-girl': 'char.toy-doll-girl',            // 解放リーダー「人形の少女」
  'forgotten-doll-girl': 'char.toy-doll-girl',  // 最終ボス「忘れられた人形の少女」
  'plush-guardian': 'char.plush-guardian',      // 中ボス「ぬいぐるみの守護者」
  'lost-paper-soldier': 'char.lost-paper-soldier', // 通常敵「迷子の紙兵」（検証用）
  'plush-gatekeeper': 'char.plush-gatekeeper',    // 通常敵「ぬいぐるみの門番」
  'windup-playmate': 'char.windup-playmate',      // 通常敵「ぜんまいの遊び相手」
  'toy-train-conductor': 'char.toy-train-conductor', // 強敵「玩具列車の車掌」
  'clockwork-knight-captain': 'char.clockwork-knight-captain', // 強敵「からくり騎士団長」
  'traveler': 'char.traveler',                  // 主人公「絵本の旅人」
  'garden-keeper': 'char.garden-keeper',        // Phase 09 クエスト敵「花園の管理人」
  // Phase 21 魔法の国 敵7種
  'lost-magic-creature': 'enemy.lost-magic-creature',
  'runaway-student': 'enemy.runaway-student',
  'academy-guard': 'enemy.academy-guard',
  'forgotten-chant-spirit': 'enemy.forgotten-chant-spirit',
  'forbidden-giant': 'enemy.forbidden-giant',
  'forbidden-witch': 'enemy.forbidden-witch',
  'forbidden-grimoire-guardian': 'enemy.forbidden-grimoire-guardian',
  'magic-final-boss': 'enemy.magic-final-boss', // Phase 22/23 最終ボス（仮）
  'magic-girl': 'enemy.magic-final-boss', // Phase 26 解放リーダー（同立ち絵流用）
  'roselia': 'char.roselia-day', // Phase 49 月影リーダー（通常・昼）
  'roselia-final-boss': 'enemy.roselia-final-boss', // Phase 49 最終ボス
};

// 素材ID＋差分名から実ファイルパスを返す。未制作差分は通常枠へ
// フォールバックし、素材自体がなければ null（呼び出し側は仮表示にする）。
export function assetFile(assetId, variant = 'normal') {
  const entry = ASSET_MANIFEST[assetId];
  if (!entry) return null;
  const v = entry.variants?.[variant];
  if (v?.file) return v.file;
  return entry.variants?.[entry.fallback || 'normal']?.file ?? null;
}

export function characterAssetFile(characterId, variant = 'normal') {
  const assetId = CHARACTER_ASSET_IDS[characterId];
  return assetId ? assetFile(assetId, variant) : null;
}

// 素材一覧（報告書・UI確認用）。採用済み／仮素材／制作待ちを区別する。
export function assetInventory() {
  const rows = [];
  for (const [assetId, entry] of Object.entries(ASSET_MANIFEST)) {
    for (const [variant, v] of Object.entries(entry.variants || {})) {
      rows.push({
        assetId, label: entry.label, variant,
        status: v.status, file: v.file,
        fallbackFile: v.file ? null : assetFile(assetId, variant) || '仮シルエット表示',
      });
    }
  }
  for (const [rarity, frame] of Object.entries(CARD_UI_ASSETS.frames)) {
    if (rarity === 'TOKEN') continue;
    rows.push({ assetId: `card-ui.frame.${rarity}`, label: `カード枠 ${rarity}`,
      variant: 'normal', status: frame.status, file: frame.file, fallbackFile: null });
  }
  for (const [name, ui] of Object.entries(CARD_UI_ASSETS.ui))
    rows.push({ assetId: `card-ui.ui.${name}`, label: `カードUI ${name}`,
      variant: 'normal', status: ui.status, file: ui.file, fallbackFile: null });
  for (const [cardId, art] of Object.entries(CARD_UI_ASSETS.art))
    rows.push({ assetId: `card-ui.art.${cardId}`, label: cardId,
      variant: 'normal', status: art.status, file: art.file, fallbackFile: null });
  for (const [id, vfx] of Object.entries(VFX_ASSETS))
    rows.push({ assetId: `vfx.${id}`, label: id, variant: 'normal',
      status: vfx.status, file: vfx.file, fallbackFile: null });
  for (const [id, fx] of Object.entries(STATION_FX_ASSETS))
    rows.push({ assetId: `station-fx.${id}`, label: fx.label, variant: 'normal',
      status: fx.status, file: fx.file, fallbackFile: null });
  for (const [id, ws] of Object.entries(WORLD_SELECT_ASSETS))
    rows.push({ assetId: id, label: ws.label, variant: 'normal',
      status: ws.status, file: ws.file, fallbackFile: null });
  for (const [id, cs] of Object.entries(CONSTELLATION_ASSETS))
    rows.push({ assetId: id, label: cs.label, variant: 'normal',
      status: cs.status, file: cs.file, fallbackFile: null });
  for (const [id, ws] of Object.entries(WORKSHOP_ASSETS))
    rows.push({ assetId: id, label: ws.label, variant: 'normal',
      status: ws.status, file: ws.file, fallbackFile: null });
  for (const [id, lb] of Object.entries(LIBRARY_ASSETS))
    rows.push({ assetId: id, label: lb.label, variant: 'normal',
      status: lb.status, file: lb.file, fallbackFile: null });
  for (const [id, dr] of Object.entries(DECK_ROOM_ASSETS))
    rows.push({ assetId: id, label: dr.label, variant: 'normal',
      status: dr.status, file: dr.file, fallbackFile: null });
  for (const [id, rr] of Object.entries(REST_ROOM_ASSETS))
    rows.push({ assetId: id, label: rr.label, variant: 'normal',
      status: rr.status, file: rr.file, fallbackFile: null });
  for (const [id, to] of Object.entries(TICKET_OFFICE_ASSETS))
    rows.push({ assetId: id, label: to.label, variant: 'normal',
      status: to.status, file: to.file, fallbackFile: null });
  for (const [id, tp] of Object.entries(TICKET_POST_ASSETS))
    rows.push({ assetId: id, label: tp.label, variant: 'normal',
      status: tp.status, file: tp.file, fallbackFile: null });
  for (const [cardId, art] of Object.entries(CARD_ART)) {
    rows.push({ assetId: `card.${cardId}`, label: cardId, variant: 'normal',
      status: art.status, file: art.file,
      fallbackFile: art.file ? null : `仮アイコン ${art.icon}`, icon: art.icon });
  }
  // Phase 48: pending素材は必ず仮表示（フォールバック）を持つ
  for (const row of rows)
    if (row.status === 'pending' && !row.file && !row.fallbackFile)
      row.fallbackFile = '仮表示（シルエット／未解放表示）';
  return rows;
}
