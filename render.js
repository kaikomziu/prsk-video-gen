// 動画1フレームぶんの描画（映像＋オーバーレイ）をまとめたファイル
// 選択肢（フォント・イージング・登場アニメ・切り替え）は下の「登録表」に1行足すだけで増やせる
'use strict';

// ============================================================
//  登録表
// ============================================================
const FALLBACK_FONT = '"Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif';
// w = そのフォントの一番太いウェイト
const FONTS = [
  { id: 'mplus',     name: 'M PLUS Rounded', css: '"M PLUS Rounded 1c"', w: 900 },
  { id: 'zenmaru',   name: 'Zen Maru Gothic', css: '"Zen Maru Gothic"', w: 900 },
  { id: 'dela',      name: 'Dela Gothic One', css: '"Dela Gothic One"', w: 400 },
  { id: 'mochiy',    name: 'Mochiy Pop One', css: '"Mochiy Pop One"', w: 400 },
  { id: 'rocknroll', name: 'RocknRoll One', css: '"RocknRoll One"', w: 400 },
  { id: 'kosugi',    name: 'Kosugi Maru', css: '"Kosugi Maru"', w: 400 },
  { id: 'noto',      name: 'Noto Sans JP', css: '"Noto Sans JP"', w: 900 },
];

// ゲームの登録表。1つ足すだけで選べるゲームが増える
//  diffs   : 難易度（c = 色、c2 があればグラデーション）
//  level   : レベルの形。int = 整数 / dec = 小数（osu! の★）/ plus = 整数＋「+」/ text = 自由入力
//  results : 結果。tier 0 = クリア系、1 = フルコンボ系、2 = 全部パーフェクト系（光り方が変わる）
//  tagHead : 縛りタグの先頭に出す見出し、tags = よく使う縛り
const D = (id, c, c2) => (c2 ? { id, c, c2 } : { id, c });
// 結果3つ（クリア系・フルコンボ系・パーフェクト系）をまとめて作る
const RES = (...a) => a.map(([id, big], i) => ({ id, label: big.replace(/[!！]+$/, ''), big, tier: i }));
// group: mobile = スマホ / arcade = ゲーセン / pc = PC・家庭用・VR / free = 自由入力
const GAME_GROUPS = [
  { id: 'browser', name: 'ブラウザ' }, { id: 'mobile', name: 'スマホ' }, { id: 'arcade', name: 'ゲーセン' }, { id: 'pc', name: 'PC・家庭用・VR' },
  { id: 'mine', name: '自分で登録したゲーム' }, { id: 'free', name: 'その他' },
];
const GAMES = [
  { id: 'prsk', group: 'mobile', name: 'プロセカ', song: '例：ロキ', defDiff: 'MASTER', defResult: 'AP', tagHead: '縛り',
    diffs: [
      { id: 'EASY', c: '#47d16c' }, { id: 'NORMAL', c: '#3fa7ff' }, { id: 'HARD', c: '#ffbe2e' },
      { id: 'EXPERT', c: '#ff4f6d' }, { id: 'MASTER', c: '#b65cff' }, { id: 'APPEND', c: '#ff8ad8', c2: '#b88cff' },
    ],
    level: { kind: 'int', min: 5, max: 40, def: 30, name: 'レベル' },
    results: [
      { id: 'CLEAR', label: 'CLEAR', big: 'CLEAR!', tier: 0 },
      { id: 'FC', label: 'FULL COMBO', big: 'FULL COMBO!', tier: 1 },
      { id: 'AP', label: 'ALL PERFECT', big: 'ALL PERFECT!', tier: 2 },
    ],
    tags: ['片手', '親指', '初見', '低速', '高速', 'ミラー', '逆手', '目隠し'],
    detail: '例：GREAT 2 / GOOD 0' },
  { id: 'gd', group: 'pc', name: 'Geometry Dash', song: '例：Bloodbath', defDiff: 'Extreme Demon', defResult: 'COMPLETE', tagHead: '縛り',
    diffs: [
      { id: 'Auto', c: '#b9c2d6' }, { id: 'Easy', c: '#38b6ff' }, { id: 'Normal', c: '#3ccf5a' },
      { id: 'Hard', c: '#ffc21f' }, { id: 'Harder', c: '#ff7a2e' }, { id: 'Insane', c: '#ff4fa3' },
      { id: 'Easy Demon', c: '#a57bff' }, { id: 'Medium Demon', c: '#8f5cff' }, { id: 'Hard Demon', c: '#ff3b3b' },
      { id: 'Insane Demon', c: '#e0245e' }, { id: 'Extreme Demon', c: '#c4122f', c2: '#5a0a1a' },
    ],
    level: { kind: 'int', min: 1, max: 10, def: 10, name: '星（★）', fmt: v => v + '★' },
    results: [
      { id: 'NEWBEST', label: 'NEW BEST', big: 'NEW BEST!', tier: 0 },
      { id: 'COMPLETE', label: 'LEVEL COMPLETE', big: 'LEVEL COMPLETE!', tier: 1 },
      { id: 'COINS', label: 'COMPLETE＋全コイン', big: 'ALL COINS!', tier: 2 },
    ],
    tags: ['初見', 'ノーミス', 'Startpos なし', '練習なし', '60Hz', 'LDM', '片手'],
    detail: '例：87% / Attempt 1234' },
  { id: 'osu', group: 'pc', name: 'osu!', song: '例：Blue Zenith', defDiff: 'Insane', defResult: 'FC', tagHead: 'MODS',
    diffs: [
      { id: 'Easy', c: '#4fc0ff' }, { id: 'Normal', c: '#66e04f' }, { id: 'Hard', c: '#f2d74c' },
      { id: 'Insane', c: '#ff6b6b' }, { id: 'Expert', c: '#c644b8' }, { id: 'Expert+', c: '#6563de', c2: '#1b1464' },
    ],
    level: { kind: 'dec', min: 0, max: 15, step: 0.01, def: 5.5, name: '★（スター）', fmt: v => (+v).toFixed(2) + '★' },
    results: [
      { id: 'PASS', label: 'PASS', big: 'PASS!', tier: 0 },
      { id: 'S', label: 'S ランク', big: 'S RANK!', tier: 1 },
      { id: 'FC', label: 'FULL COMBO', big: 'FULL COMBO!', tier: 1 },
      { id: 'SS', label: 'SS（100%）', big: 'SS!', tier: 2 },
    ],
    tags: ['HD', 'HR', 'DT', 'NC', 'FL', 'EZ', 'HT', 'NF', 'SD', 'PF'],
    detail: '例：98.76% / 512pp / 1234x' },
  { id: 'taiko', group: 'arcade', name: '太鼓の達人', song: '例：曲名', defDiff: 'おに', defResult: 'FC', tagHead: '縛り',
    diffs: [
      { id: 'かんたん', c: '#ff7a3d' }, { id: 'ふつう', c: '#7bc94a' }, { id: 'むずかしい', c: '#5f8fd9' },
      { id: 'おに', c: '#e0337f' }, { id: 'おに（裏）', c: '#7a3dd9', c2: '#2a1a5e' },
    ],
    level: { kind: 'int', min: 1, max: 10, def: 10, name: '★の数', fmt: v => '★' + v },
    results: [
      { id: 'CLEAR', label: 'クリア', big: 'クリア！', tier: 0 },
      { id: 'FC', label: 'フルコンボ', big: 'フルコンボ！', tier: 1 },
      { id: 'AP', label: '全良', big: '全良！', tier: 2 },
    ],
    tags: ['初見', 'ばいそく', 'さんばい', 'ドロン', 'あべこべ', 'でたらめ', '片手'],
    detail: '例：可 3 / 不可 0' },
  { id: 'maimai', group: 'arcade', name: 'maimai', song: '例：曲名', defDiff: 'MASTER', defResult: 'AP', tagHead: '縛り',
    diffs: [
      { id: 'BASIC', c: '#45c124' }, { id: 'ADVANCED', c: '#ffb400' }, { id: 'EXPERT', c: '#ff6b81' },
      { id: 'MASTER', c: '#9f51dc' }, { id: 'Re:MASTER', c: '#e7c8ff', c2: '#b17cff' },
    ],
    level: { kind: 'plus', min: 1, max: 15, def: 13, name: 'レベル' },
    results: [
      { id: 'CLEAR', label: 'CLEAR', big: 'CLEAR!', tier: 0 },
      { id: 'FC', label: 'FC', big: 'FULL COMBO!', tier: 1 },
      { id: 'FCP', label: 'FC+', big: 'FULL COMBO+!', tier: 1 },
      { id: 'AP', label: 'AP', big: 'ALL PERFECT!', tier: 2 },
      { id: 'APP', label: 'AP+', big: 'ALL PERFECT+!', tier: 2 },
    ],
    tags: ['初見', '片手', 'ミラー', '高速', '目隠し'],
    detail: '例：100.5000% SSS+' },
  { id: 'chuni', group: 'arcade', name: 'CHUNITHM', song: '例：曲名', defDiff: 'MASTER', defResult: 'AJ', tagHead: '縛り',
    diffs: [
      { id: 'BASIC', c: '#3cc07a' }, { id: 'ADVANCED', c: '#ff9c2a' }, { id: 'EXPERT', c: '#ff4a6e' },
      { id: 'MASTER', c: '#a24bff' }, { id: 'ULTIMA', c: '#3a3a3a', c2: '#d9254a' },
    ],
    level: { kind: 'plus', min: 1, max: 15, def: 14, name: 'レベル' },
    results: [
      { id: 'CLEAR', label: 'CLEAR', big: 'CLEAR!', tier: 0 },
      { id: 'FC', label: 'FULL COMBO', big: 'FULL COMBO!', tier: 1 },
      { id: 'AJ', label: 'ALL JUSTICE', big: 'ALL JUSTICE!', tier: 2 },
    ],
    tags: ['初見', '片手', 'ミラー', '高速'],
    detail: '例：1,009,900 / JUSTICE 12' },
  { id: 'arcaea', group: 'mobile', name: 'Arcaea', song: '例：曲名', defDiff: 'FUTURE', defResult: 'FR', tagHead: '縛り',
    diffs: [
      { id: 'PAST', c: '#3a9ddc' }, { id: 'PRESENT', c: '#78b945' }, { id: 'FUTURE', c: '#8b4fa8' },
      { id: 'ETERNAL', c: '#6f6ab8' }, { id: 'BEYOND', c: '#c2203a', c2: '#5c0f1c' },
    ],
    level: { kind: 'plus', min: 1, max: 12, def: 10, name: 'レベル' },
    results: [
      { id: 'TC', label: 'TRACK COMPLETE', big: 'TRACK COMPLETE!', tier: 0 },
      { id: 'FR', label: 'FULL RECALL', big: 'FULL RECALL!', tier: 1 },
      { id: 'PM', label: 'PURE MEMORY', big: 'PURE MEMORY!', tier: 2 },
    ],
    tags: ['初見', '片手', '親指', '目隠し'],
    detail: '例：10,001,234' },
  // ---- v0.7：MUSIC LiDAR（https://music-lidar.com 4キーのブラウザ音ゲー。色はサイトの CSS と同じ）----
  { id: 'musiclidar', name: 'MUSIC LiDAR', group: 'browser', song: '例：First Light', defDiff: 'HARD', defResult: 'AP', tagHead: '縛り',
    diffs: [D('EASY', '#6dffb0'), D('NORMAL', '#ffd25e'), D('HARD', '#ff5a8a'), D('EXTRA', '#c06bff'), D('INFERNO', '#ff7a45', '#ff4fd8')],
    level: { kind: 'int', min: 1, max: 20, def: 12, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['AP', 'ALL PERFECT!']),
    tags: ['初見', '片手', '親指', '練習モードなし', '段位道場', 'ハイスピード'],
    detail: '例：1,000,000 / MAX / ACCURACY 100.00%' },
  // ---- ここから v0.6 で追加 ----
  { id: 'musedash', name: 'Muse Dash', group: 'mobile', defDiff: 'MASTER', defResult: 'AP', tagHead: '縛り',
    diffs: [D('EASY', '#3cc0ff'), D('HARD', '#ffb300'), D('MASTER', '#d63cff'), D('HIDDEN', '#4a4a6a', '#ff3c8a')],
    level: { kind: 'int', min: 1, max: 12, def: 10, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['AP', 'ALL PERFECT!']),
    tags: ['初見', '片手', '親指', 'エルフィン無し'], detail: '例：100.00% / スコア 1,234,567' },
  { id: 'phigros', name: 'Phigros', group: 'mobile', defDiff: 'IN', defResult: 'AP', tagHead: '縛り',
    diffs: [D('EZ', '#4fc07a'), D('HD', '#3f8fff'), D('IN', '#e0334b'), D('AT', '#7a7a8a', '#2c2c38'), D('SP', '#ffffff', '#c8c8d8')],
    level: { kind: 'int', min: 1, max: 17, def: 15, name: 'レベル', pre: 'Lv.' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['AP', 'ALL PERFECT!']),
    tags: ['初見', '片手', '親指', 'ミラー'], detail: '例：1,000,000 / 100.00%' },
  { id: 'cytus2', name: 'Cytus II', group: 'mobile', defDiff: 'CHAOS', defResult: 'MM', tagHead: '縛り',
    diffs: [D('EASY', '#3fb6ff'), D('HARD', '#ff9c2e'), D('CHAOS', '#e0336b'), D('GLITCH', '#3fe0a0', '#1a6a50'), D('CRASH', '#ffd23f', '#6a4a00'), D('DREAM', '#ff8ad8', '#6a3a9a'), D('DROP', '#9ad0ff', '#2a4a7a')],
    level: { kind: 'int', min: 1, max: 16, def: 14, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['MM', 'MILLION MASTER!']),
    tags: ['初見', '片手', '親指'], detail: '例：1,000,000 / TP 100.00' },
  { id: 'deemo', name: 'DEEMO', group: 'mobile', defDiff: 'HARD', defResult: 'AC', tagHead: '縛り',
    diffs: [D('EASY', '#6ab8ff'), D('NORMAL', '#ffb84a'), D('HARD', '#ff5a6e'), D('EXTRA', '#9a7aff')],
    level: { kind: 'int', min: 1, max: 13, def: 10, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['AC', 'ALL CHARMING!']),
    tags: ['初見', '片手', '親指'], detail: '例：100.00%' },
  { id: 'lanota', name: 'Lanota', group: 'mobile', defDiff: 'Master', defResult: 'AP', tagHead: '縛り',
    diffs: [D('Whisper', '#5ac8ff'), D('Acoustic', '#7ad05a'), D('Ultra', '#ff6a4a'), D('Master', '#b05aff')],
    level: { kind: 'int', min: 1, max: 16, def: 13, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['AP', 'ALL PERFECT!']),
    tags: ['初見', '片手', '親指'], detail: '例：1,000,000' },
  { id: 'rotaeno', name: 'Rotaeno', group: 'mobile', defDiff: 'IV', defResult: 'AP', tagHead: '縛り',
    diffs: [D('I', '#5ad0a0'), D('II', '#5aa8ff'), D('III', '#ff7a5a'), D('IV', '#c05aff'), D('IV-α', '#3a3a5a', '#ff5ab0')],
    level: { kind: 'plus', min: 1, max: 16, def: 13, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['AP', 'ALL PERFECT!']),
    tags: ['初見', '座って', '立って', 'ミラー'], detail: '例：1,000,000' },
  { id: 'bandori', name: 'ガルパ（バンドリ）', group: 'mobile', defDiff: 'EXPERT', defResult: 'AP', tagHead: '縛り',
    diffs: [D('EASY', '#4f8fff'), D('NORMAL', '#4fc06a'), D('HARD', '#ffb02e'), D('EXPERT', '#ff4a5a'), D('SPECIAL', '#ff5ad0')],
    level: { kind: 'int', min: 5, max: 35, def: 28, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['AP', 'ALL PERFECT!']),
    tags: ['片手', '親指', '初見', 'ミラー', '高速'], detail: '例：GREAT 3 / GOOD 0' },
  { id: 'deresute', name: 'デレステ', group: 'mobile', defDiff: 'MASTER+', defResult: 'FC', tagHead: '縛り',
    diffs: [D('DEBUT', '#6ab8ff'), D('REGULAR', '#6ad06a'), D('PRO', '#ffb02e'), D('MASTER', '#ff5a9a'), D('MASTER+', '#ff5ad0', '#b05aff'), D('WITCH', '#3a2a5a', '#b05aff'), D('PIANO', '#ffffff', '#c8c8e8'), D('FORTE', '#2a2a3a', '#ff5a5a')],
    level: { kind: 'int', min: 1, max: 33, def: 30, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['AP', 'ALL PERFECT!']),
    tags: ['片手', '親指', '初見', 'ミラー'], detail: '例：GREAT 1 / NICE 0' },
  { id: 'mirishita', name: 'ミリシタ', group: 'mobile', defDiff: 'MM', defResult: 'AP', tagHead: '縛り',
    diffs: [D('2M', '#6ab8ff'), D('2M+', '#5a9aff'), D('4M', '#6ad06a'), D('6M', '#ffb02e'), D('MM', '#ff5a9a'), D('OM', '#b05aff', '#ff5ad0')],
    level: { kind: 'int', min: 1, max: 20, def: 18, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['AP', 'ALL PERFECT!']),
    tags: ['片手', '親指', '初見', 'ミラー'], detail: '例：GREAT 0 / GOOD 0' },
  { id: 'd4dj', name: 'D4DJ', group: 'mobile', defDiff: 'EXPERT', defResult: 'AP', tagHead: '縛り',
    diffs: [D('EASY', '#4fc0ff'), D('NORMAL', '#6ad06a'), D('HARD', '#ffb02e'), D('EXPERT', '#ff4a6a')],
    level: { kind: 'plus', min: 1, max: 16, def: 13, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['AP', 'ALL PERFECT!']),
    tags: ['片手', '親指', '初見'], detail: '例：1,000,000' },
  { id: 'iidx', name: 'beatmania IIDX', group: 'arcade', defDiff: 'ANOTHER', defResult: 'HARD', tagHead: 'OPTION',
    diffs: [D('BEGINNER', '#5ad05a'), D('NORMAL', '#4f9fff'), D('HYPER', '#ffc02e'), D('ANOTHER', '#ff3a4a'), D('LEGGENDARIA', '#b05aff', '#5a2a9a')],
    level: { kind: 'int', min: 1, max: 12, def: 12, name: '☆（レベル）', pre: '☆' },
    results: [
      { id: 'EASY', label: 'EASY CLEAR', big: 'EASY CLEAR!', tier: 0 }, { id: 'CLEAR', label: 'CLEAR', big: 'CLEAR!', tier: 0 },
      { id: 'HARD', label: 'HARD CLEAR', big: 'HARD CLEAR!', tier: 1 }, { id: 'EXH', label: 'EX HARD CLEAR', big: 'EX HARD CLEAR!', tier: 1 },
      { id: 'FC', label: 'FULL COMBO', big: 'FULL COMBO!', tier: 2 },
    ],
    tags: ['RANDOM', 'S-RANDOM', 'R-RANDOM', 'MIRROR', 'FLIP', '皿ハンドル'], detail: '例：AAA / EX SCORE 3456' },
  { id: 'sdvx', name: 'SOUND VOLTEX', group: 'arcade', defDiff: 'EXHAUST', defResult: 'UC', tagHead: '縛り',
    diffs: [D('NOVICE', '#8a5ad6'), D('ADVANCED', '#f0c000'), D('EXHAUST', '#e84a4a'), D('MAXIMUM', '#c8c8d0'), D('INFINITE', '#ff4ab0'), D('GRAVITY', '#ff8c1a'), D('HEAVENLY', '#3fb8ff'), D('VIVID', '#ff6ad5'), D('EXCEED', '#4a6aff')],
    level: { kind: 'int', min: 1, max: 20, def: 18, name: 'レベル' },
    results: [
      { id: 'COMP', label: 'COMPLETE', big: 'COMPLETE!', tier: 0 }, { id: 'EXC', label: 'EXCESSIVE COMPLETE', big: 'EXCESSIVE COMPLETE!', tier: 0 },
      { id: 'UC', label: 'ULTIMATE CHAIN', big: 'ULTIMATE CHAIN!', tier: 1 }, { id: 'PUC', label: 'PERFECT', big: 'PERFECT!', tier: 2 },
    ],
    tags: ['初見', '片手', 'ミラー', 'HARD'], detail: '例：9,950,000 / S' },
  { id: 'ddr', name: 'DanceDanceRevolution', group: 'arcade', defDiff: 'EXPERT', defResult: 'FC', tagHead: '縛り',
    diffs: [D('BEGINNER', '#6ad0ff'), D('BASIC', '#ffc02e'), D('DIFFICULT', '#ff4a5a'), D('EXPERT', '#5ad05a'), D('CHALLENGE', '#c05aff')],
    level: { kind: 'int', min: 1, max: 19, def: 15, name: 'レベル' },
    results: [
      { id: 'CLEAR', label: 'CLEAR', big: 'CLEAR!', tier: 0 }, { id: 'FC', label: 'FULL COMBO', big: 'FULL COMBO!', tier: 1 },
      { id: 'PFC', label: 'PERFECT FC', big: 'PERFECT FULL COMBO!', tier: 1 }, { id: 'MFC', label: 'MARVELOUS FC', big: 'MARVELOUS FULL COMBO!', tier: 2 },
    ],
    tags: ['初見', 'バーなし', 'MIRROR', 'SHUFFLE'], detail: '例：990,000 / AAA' },
  { id: 'popn', name: "pop'n music", group: 'arcade', defDiff: 'EX', defResult: 'FC', tagHead: '縛り',
    diffs: [D('EASY', '#5ad05a'), D('NORMAL', '#4f9fff'), D('HYPER', '#ffb02e'), D('EX', '#ff4a6a')],
    level: { kind: 'int', min: 1, max: 50, def: 45, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['PERFECT', 'PERFECT!']),
    tags: ['初見', 'RANDOM', 'MIRROR', 'HI-SPEED'], detail: '例：99,000点' },
  { id: 'jubeat', name: 'jubeat', group: 'arcade', defDiff: 'EXTREME', defResult: 'FC', tagHead: '縛り',
    diffs: [D('BASIC', '#5ad05a'), D('ADVANCED', '#ffb02e'), D('EXTREME', '#ff4a5a')],
    level: { kind: 'dec', min: 1, max: 10.9, step: 0.1, def: 10, name: 'レベル' },
    results: RES(['CLEAR', 'CLEARED!'], ['FC', 'FULL COMBO!'], ['EXC', 'EXCELLENT!']),
    tags: ['初見', '片手', 'MIRROR'], detail: '例：1,000,000 / EXC' },
  { id: 'ongeki', name: 'オンゲキ', group: 'arcade', defDiff: 'MASTER', defResult: 'AB', tagHead: '縛り',
    diffs: [D('BASIC', '#5ad05a'), D('ADVANCED', '#ffb02e'), D('EXPERT', '#ff4a6a'), D('MASTER', '#b05aff'), D('LUNATIC', '#2a2a3a', '#e8e8ff')],
    level: { kind: 'plus', min: 1, max: 15, def: 14, name: 'レベル' },
    results: [
      { id: 'CLEAR', label: 'CLEAR', big: 'CLEAR!', tier: 0 }, { id: 'FC', label: 'FULL COMBO', big: 'FULL COMBO!', tier: 1 },
      { id: 'FB', label: 'FULL BELL', big: 'FULL BELL!', tier: 1 }, { id: 'AB', label: 'ALL BREAK', big: 'ALL BREAK!', tier: 2 },
    ],
    tags: ['初見', 'ミラー', '高速'], detail: '例：1,007,500 / SSS+' },
  { id: 'gitadora', name: 'GITADORA', group: 'arcade', defDiff: 'EXTREME', defResult: 'FC', tagHead: '縛り',
    diffs: [D('BASIC', '#4f9fff'), D('ADVANCED', '#ffc02e'), D('EXTREME', '#ff4a5a'), D('MASTER', '#b05aff')],
    level: { kind: 'dec', min: 1, max: 9.99, step: 0.01, def: 8.5, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['EXC', 'EXCELLENT!']),
    tags: ['初見', 'ギター', 'ドラム', 'RANDOM'], detail: '例：SS / 98.50%' },
  { id: 'groove', name: 'グルーヴコースター', group: 'arcade', defDiff: 'HARD', defResult: 'FC', tagHead: '縛り',
    diffs: [D('SIMPLE', '#4fc0ff'), D('NORMAL', '#6ad06a'), D('HARD', '#ff4a6a'), D('EXTRA', '#b05aff')],
    level: { kind: 'int', min: 1, max: 15, def: 12, name: 'レベル' },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL CHAIN!'], ['PERFECT', 'PERFECT!']),
    tags: ['初見', '片手', 'リバース'], detail: '例：1,000,000' },
  { id: 'wacca', name: 'WACCA', group: 'arcade', defDiff: 'EXPERT', defResult: 'AM', tagHead: '縛り',
    diffs: [D('NORMAL', '#4fc0ff'), D('HARD', '#ffc02e'), D('EXPERT', '#ff3aa0'), D('INFERNO', '#2a1a2a', '#ff2a2a')],
    level: { kind: 'plus', min: 1, max: 15, def: 13, name: 'レベル' },
    results: [
      { id: 'CLEAR', label: 'CLEAR', big: 'CLEAR!', tier: 0 }, { id: 'ML', label: 'MISSLESS', big: 'MISSLESS!', tier: 1 },
      { id: 'FC', label: 'FULL COMBO', big: 'FULL COMBO!', tier: 1 }, { id: 'AM', label: 'ALL MARVELOUS', big: 'ALL MARVELOUS!', tier: 2 },
    ],
    tags: ['初見', 'ミラー', '高速'], detail: '例：1,000,000 / MASTER' },
  { id: 'beatsaber', name: 'Beat Saber', group: 'pc', defDiff: 'Expert+', defResult: 'FC', tagHead: 'MODIFIERS',
    diffs: [D('Easy', '#3fd07a'), D('Normal', '#3fa7ff'), D('Hard', '#ff9a2e'), D('Expert', '#ff3a5a'), D('Expert+', '#a05aff')],
    level: { kind: 'dec', min: 0, max: 16, step: 0.01, def: 8, name: '★（ランク譜面）', suf: '★', show: false },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['SS', 'SS RANK!']),
    tags: ['No Fail', 'Faster Song', 'Super Fast', 'Ghost Notes', 'Disappearing Arrows', 'Pro Mode'], detail: '例：95.12% / 420pp' },
  { id: 'fnf', name: "Friday Night Funkin'", group: 'pc', defDiff: 'Hard', defResult: 'FC', tagHead: '縛り',
    diffs: [D('Easy', '#5ad05a'), D('Normal', '#ffc02e'), D('Hard', '#ff4a5a'), D('Erect', '#b05aff'), D('Nightmare', '#2a1a3a', '#ff2a6a')],
    level: { kind: 'int', min: 1, max: 30, def: 10, name: 'レベル', show: false },
    results: RES(['CLEAR', 'CLEAR!'], ['FC', 'FULL COMBO!'], ['SFC', 'SICK FULL COMBO!']),
    tags: ['初見', 'ゴーストタップなし', 'ダウンスクロール', 'ボットプレイなし'], detail: '例：Accuracy 99.5% / Misses 0' },
  { id: 'adofai', name: 'A Dance of Fire and Ice', group: 'pc', defDiff: 'Strict', defResult: 'PP', tagHead: '縛り',
    diffs: [D('Lenient', '#5ad05a'), D('Normal', '#4f9fff'), D('Strict', '#ff4a5a')],
    level: { kind: 'dec', min: 1, max: 21.5, step: 0.1, def: 20, name: 'レベル', show: false },
    results: RES(['CLEAR', 'CLEAR!'], ['NM', 'NO MISS!'], ['PP', 'PURE PERFECT!']),
    tags: ['初見', '片手', 'NO FAIL なし', 'チェックポイントなし'], detail: '例：X-Accuracy 99.80%' },
  { id: 'rhythmdoctor', name: 'Rhythm Doctor', group: 'pc', defDiff: 'Hard', defResult: 'A', tagHead: '縛り',
    diffs: [D('Easy', '#5ad05a'), D('Medium', '#ffc02e'), D('Hard', '#ff4a5a'), D('Very Hard', '#b05aff')],
    level: { kind: 'int', min: 1, max: 10, def: 8, name: 'レベル', show: false },
    results: RES(['CLEAR', 'CLEAR!'], ['A', 'RANK A+!'], ['PERFECT', 'PERFECT!']),
    tags: ['初見', '片手', '目を閉じて'], detail: '例：Mistakes 0' },
  // その他：難易度も結果も自分で入力する
  { id: 'custom', group: 'free', name: 'その他（自由入力）', song: '例：曲名', custom: true, tagHead: '縛り',
    diffs: [], level: { kind: 'text', def: '', name: 'レベル（自由に）' },
    results: [
      { id: 't0', label: 'クリア系', tier: 0 }, { id: 't1', label: 'フルコンボ系', tier: 1 }, { id: 't2', label: 'パーフェクト系', tier: 2 },
    ],
    tags: ['初見', '片手', '親指', '目隠し', 'ミラー'],
    detail: '例：スコア 1,000,000' },
];
const THEMES = [
  { id: 'teal',   name: 'ミント',   a: '#3dd6c8', b: '#7af0e4' },
  { id: 'pink',   name: 'ピンク',   a: '#ff6fa8', b: '#ffb3d1' },
  { id: 'purple', name: 'パープル', a: '#9d7bff', b: '#d0c0ff' },
  { id: 'orange', name: 'オレンジ', a: '#ff9a3d', b: '#ffd29a' },
  { id: 'mono',   name: 'モノクロ', a: '#ffffff', b: '#cfd3e6' },
  { id: 'custom', name: '自分で選ぶ', a: '#3dd6c8', b: '#9ff0e8' }, // a は設定の色で上書き
];

// イージング（0→1 の進み方）。x は 0〜1
const EASINGS = [
  { id: 'linear',     name: 'リニア',     fn: x => x },
  { id: 'inOutSine',  name: 'なめらか',   fn: x => -(Math.cos(Math.PI * x) - 1) / 2 },
  { id: 'outQuad',    name: 'ふんわり',   fn: x => 1 - (1 - x) * (1 - x) },
  { id: 'outCubic',   name: 'しゅっと',   fn: x => 1 - Math.pow(1 - x, 3) },
  { id: 'outExpo',    name: 'キレ',       fn: x => x >= 1 ? 1 : 1 - Math.pow(2, -10 * x) },
  { id: 'outBack',    name: 'ぷるん',     fn: x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); } },
  { id: 'outElastic', name: 'ぼよよん',   fn: x => x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * (2 * Math.PI / 3)) + 1 },
  { id: 'outBounce',  name: 'バウンド',   fn: x => {
    const n = 7.5625, d = 2.75;
    if (x < 1 / d) return n * x * x;
    if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
    return n * (x -= 2.625 / d) * x + 0.984375;
  } },
];

// 登場アニメ。e = イージング後の進み（はみ出すこともある）、l = 元の進み(0〜1)、(ax, ay) = 要素の中心
const ENTRANCES = [
  { id: 'fade',  name: 'フェード', apply: (c, e, l) => { c.globalAlpha *= clamp(e); } },
  { id: 'up',    name: '下から',   apply: (c, e, l, ax, ay, u) => { c.globalAlpha *= clamp(l * 2.5); c.translate(0, (1 - e) * 80 * u); } },
  { id: 'down',  name: '上から',   apply: (c, e, l, ax, ay, u) => { c.globalAlpha *= clamp(l * 2.5); c.translate(0, -(1 - e) * 80 * u); } },
  { id: 'left',  name: '左から',   apply: (c, e, l, ax, ay, u) => { c.globalAlpha *= clamp(l * 2.5); c.translate(-(1 - e) * 180 * u, 0); } },
  { id: 'right', name: '右から',   apply: (c, e, l, ax, ay, u) => { c.globalAlpha *= clamp(l * 2.5); c.translate((1 - e) * 180 * u, 0); } },
  { id: 'zoom',  name: 'ズーム',   apply: (c, e, l, ax, ay) => { c.globalAlpha *= clamp(l * 2.5); scaleAt(c, ax, ay, 0.4 + 0.6 * e); } },
  { id: 'pop',   name: 'ポン',     apply: (c, e, l, ax, ay) => { c.globalAlpha *= clamp(l * 4); scaleAt(c, ax, ay, Math.max(0.001, e)); } },
  { id: 'shrink', name: '大きく→戻る', apply: (c, e, l, ax, ay) => { c.globalAlpha *= clamp(l * 2); scaleAt(c, ax, ay, 2.2 - 1.2 * e); } },
  { id: 'spin',  name: '回転',     apply: (c, e, l, ax, ay) => { c.globalAlpha *= clamp(l * 2.5); c.translate(ax, ay); c.rotate((1 - e) * -0.6); c.scale(0.5 + 0.5 * e, 0.5 + 0.5 * e); c.translate(-ax, -ay); } },
  { id: 'blur',  name: 'ぼかし',   apply: (c, e, l, ax, ay, u) => { c.globalAlpha *= clamp(l * 1.5); const b = (1 - clamp(e)) * 24 * u; if (b > 0.3) c.filter = `blur(${b}px)`; } },
  { id: 'none',  name: 'なし',     apply: () => {} },
];

// 場面の切り替え。cov = 画面がどれだけ覆われているか(0〜1)、dir = 'out'(場面の終わり) / 'in'(場面の始まり)
const TRANSITIONS = [
  { id: 'black', name: '黒フェード', draw: (c, W, H, cov) => { c.fillStyle = `rgba(0,0,0,${cov})`; c.fillRect(0, 0, W, H); } },
  { id: 'white', name: '白フラッシュ', draw: (c, W, H, cov) => { c.fillStyle = `rgba(255,255,255,${cov})`; c.fillRect(0, 0, W, H); } },
  { id: 'blur',  name: 'ぼかし', draw: (c, W, H, cov) => {
    if (cov <= 0.01) return;
    snapBlur(c, W, H, 4 + cov * 28);
    c.fillStyle = `rgba(6,8,18,${cov * 0.35})`; c.fillRect(0, 0, W, H);
  } },
  { id: 'wipe',  name: 'ワイプ', draw: (c, W, H, cov, dir, th) => {
    const s = H * 0.35, span = W + s * 2;
    const edge = -s + (dir === 'out' ? cov : 1 - cov) * span;
    const band = (col, off) => {
      c.beginPath();
      if (dir === 'out') { c.moveTo(-s, 0); c.lineTo(edge + s / 2 + off, 0); c.lineTo(edge - s / 2 + off, H); c.lineTo(-s, H); }
      else { c.moveTo(edge + s / 2 - off, 0); c.lineTo(W + s, 0); c.lineTo(W + s, H); c.lineTo(edge - s / 2 - off, H); }
      c.closePath(); c.fillStyle = col; c.fill();
    };
    band(th.a, 0); band('#10131f', -s * 0.25 * (dir === 'out' ? 1 : -1));
  } },
  { id: 'iris',  name: 'まる', draw: (c, W, H, cov, dir, th) => {
    const r = (1 - cov) * Math.hypot(W, H) / 2;
    c.beginPath(); c.rect(0, 0, W, H); c.arc(W / 2, H / 2, Math.max(0, r), 0, Math.PI * 2, true);
    c.fillStyle = '#10131f'; c.fill('evenodd');
    if (r > 0) { c.beginPath(); c.arc(W / 2, H / 2, r, 0, Math.PI * 2); c.lineWidth = Math.min(W, H) * 0.012; c.strokeStyle = th.a; c.stroke(); }
  } },
  { id: 'none',  name: 'なし', draw: () => {} },
];

// レイヤーの文字スタイル
const TEXT_STYLES = [
  { id: 'outline', name: 'ふちどり' },
  { id: 'pill',    name: '帯' },
  { id: 'plain',   name: '影だけ' },
  { id: 'neon',    name: 'ネオン' },
];
const POSITIONS = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];

const findBy = (list, id, fb = 0) => list.find(x => x.id === id) || list[fb];
// 自分で登録したゲーム（app.js が中身を入れる）
let MY_GAMES = [];
const allGames = () => [...GAMES, ...MY_GAMES];
const gameOf = id => findBy(allGames(), id);
// いまの難易度（その他のときは入力した名前と色）
function diffOf(S) {
  const g = gameOf(S.game);
  if (g.custom) return { id: (S.cDiff || '').trim() || 'DIFFICULTY', c: S.cDiffColor || '#b65cff' };
  return g.diffs.find(d => d.id === S.diff) || g.diffs.find(d => d.id === g.defDiff) || g.diffs[0];
}
// いまの結果 { id, label, big, tier }
function resOf(S) {
  const g = gameOf(S.game);
  if (g.custom) {
    const t = Math.max(0, Math.min(2, +S.cResTier || 0)), txt = (S.cRes || '').trim() || 'CLEAR!';
    return { id: 'custom', label: txt, big: txt, tier: t };
  }
  return g.results.find(r => r.id === S.result) || g.results.find(r => r.id === g.defResult) || g.results[0];
}
// レベルの表示用の文字（出さないときは空）
function levelText(S) {
  const L = gameOf(S.game).level;
  if (S.levelOn === false) return '';
  if (L.kind === 'text') return String(S.levelTxt || '').trim();
  if (L.fmt) return L.fmt(S.level);
  let v = String(S.level);
  if (L.kind === 'dec') v = (+S.level).toFixed(Math.max(0, (String(L.step || 1).split('.')[1] || '').length));
  if (L.kind === 'plus' && S.plus) v += '+';
  return (L.pre || '') + v + (L.suf || '');
}
const tagHead = S => gameOf(S.game).tagHead || '縛り';
// 明るい色か（文字を黒にするため）
function isLight(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return false;
  const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 186;
}
const easeOf = id => findBy(EASINGS, id, 3);
const entOf = id => findBy(ENTRANCES, id, 1);
const transOf = id => findBy(TRANSITIONS, id);
const fontOf = id => findBy(FONTS, id);
function themeOf(id) {
  const t = findBy(THEMES, id);
  if (t.id !== 'custom') return t;
  const a = (R.S && R.S.customColor) || t.a;
  return { ...t, a, b: mixWhite(a, 0.5) };
}

// ============================================================
//  小さなヘルパー
// ============================================================
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
// 決まった並びの乱数（毎フレーム同じ位置にキラキラを出すため）
function rand(i) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function mixWhite(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => Math.round(((n >> s) & 255) * (1 - k) + 255 * k);
  return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('');
}
function scaleAt(c, ax, ay, s) { c.translate(ax, ay); c.scale(s, s); c.translate(-ax, -ay); }
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

// いま描いているフレームの共通情報
const R = { ctx: null, W: 0, H: 0, u: 1, S: null, ease: x => x, speed: 1, ent: 'up', fontCss: '', fontW: 900 };

function font(px, w = 900) { return `${Math.min(w, R.fontW)} ${Math.max(1, Math.round(px))}px ${R.fontCss}, ${FALLBACK_FONT}`; }
// 幅に収まるまで文字を小さくする
function fitFont(ctx, text, maxW, px, w = 900) {
  ctx.font = font(px, w);
  const m = ctx.measureText(text).width;
  if (m > maxW) { px = px * maxW / m; ctx.font = font(px, w); }
  return px;
}
// フォントを読み込む（canvas は読み込み前だと代わりのフォントで描いてしまうため）
function loadFont(id) {
  const f = fontOf(id);
  return document.fonts ? document.fonts.load(`${f.w} 40px ${f.css}`, 'あA1').catch(() => {}) : Promise.resolve();
}

// 登場アニメつきで描く。delay・dur は秒（速さの設定で伸び縮み）
function enter(t, delay, ax, ay, fn, style, dur = 0.55) {
  const sp = R.speed;
  const l = clamp((t - delay / sp) / (dur / sp));
  if (l <= 0) return;
  const e = l >= 1 ? 1 : R.ease(l);
  const c = R.ctx;
  c.save();
  entOf(style || R.ent).apply(c, e, l, ax, ay, R.u);
  fn();
  c.restore();
}
// アニメの進み（背景などに使う。イージングあり）
function prog(t, delay, dur) { const l = clamp((t - delay / R.speed) / (dur / R.speed)); return l >= 1 ? 1 : R.ease(l); }

// ============================================================
//  映像
// ============================================================
let curZoom = 'fit';
function videoRect(W, H, v) {
  const vw = v.videoWidth || 16, vh = v.videoHeight || 9;
  const fit = Math.min(W / vw, H / vh), cov = Math.max(W / vw, H / vh);
  const s = curZoom === 'fill' ? cov : curZoom === 'mid' ? fit + (cov - fit) * 0.45 : fit;
  const w = vw * s, h = vh * s;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}
// 小さく描いてから引きのばす、軽いぼかし
const blurCanvas = document.createElement('canvas');
const bctx = blurCanvas.getContext('2d');
function blurInto(src, sw, sh, W, H, strength, cover) {
  const k = Math.max(3, Math.min(30, strength / 2));
  const bw = Math.max(16, Math.round(W / k)), bh = Math.max(16, Math.round(H / k));
  if (blurCanvas.width !== bw || blurCanvas.height !== bh) { blurCanvas.width = bw; blurCanvas.height = bh; }
  const s = cover ? Math.max(bw / sw, bh / sh) * 1.1 : bw / sw;
  const w = sw * s, h = sh * s;
  bctx.filter = 'blur(2px)';
  bctx.drawImage(src, (bw - w) / 2, (bh - h) / 2, w, h);
  bctx.filter = 'none';
}
function drawBlurCover(ctx, W, H, v, strength) {
  blurInto(v, v.videoWidth, v.videoHeight, W, H, strength, true);
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(blurCanvas, 0, 0, W, H); ctx.restore();
}
// いま描けている画面そのものをぼかして上に重ねる（切り替え用）
function snapBlur(ctx, W, H, strength) {
  blurInto(ctx.canvas, ctx.canvas.width, ctx.canvas.height, W, H, strength, false);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(blurCanvas, 0, 0, W, H); ctx.restore();
}
function drawVideo(ctx, W, H, v, blur = 0, dark = 0) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  if (v && v.videoWidth) {
    if (blur) drawBlurCover(ctx, W, H, v, blur);
    else {
      const r = videoRect(W, H, v);
      // 上下・左右にすき間ができるときは、ぼかした映像で埋める
      if (r.w < W - 1 || r.h < H - 1) {
        drawBlurCover(ctx, W, H, v, 40);
        ctx.fillStyle = 'rgba(6,8,18,.45)'; ctx.fillRect(0, 0, W, H);
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = Math.min(W, H) * 0.03;
        ctx.fillStyle = '#000'; ctx.fillRect(r.x, r.y, r.w, r.h); ctx.restore();
      }
      ctx.drawImage(v, r.x, r.y, r.w, r.h);
    }
  }
  if (dark) { ctx.fillStyle = `rgba(6,8,18,${dark})`; ctx.fillRect(0, 0, W, H); }
}

// ============================================================
//  部品
// ============================================================
// 難易度のバッジ（例：MASTER 32）。幅を返す
function drawDiffBadge(ctx, cx, cy, S, u, scale = 1, align = 'center') {
  const d = diffOf(S), name = d.id, lv = levelText(S);
  const h = 58 * u * scale;
  ctx.font = font(34 * u * scale, 900);
  const nameW = ctx.measureText(name).width;
  ctx.font = font(40 * u * scale, 900);
  const lvW = lv ? ctx.measureText(lv).width : 0;
  const pad = 22 * u * scale, gap = 18 * u * scale;
  const w = lv ? pad + nameW + gap + lvW + pad * 1.1 : pad * 2 + nameW;
  const x = align === 'center' ? cx - w / 2 : align === 'right' ? cx - w : cx;
  const y = cy - h / 2;
  let fill = d.c;
  if (d.c2) { const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, d.c); g.addColorStop(1, d.c2); fill = g; }
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 16 * u; ctx.shadowOffsetY = 4 * u;
  rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = fill; ctx.fill();
  ctx.restore();
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const light = isLight(d.c);
  ctx.fillStyle = light ? '#1a1d33' : '#fff'; ctx.font = font(34 * u * scale, 900);
  ctx.fillText(name, x + pad, cy + 1 * u);
  if (lv) {
    const lx = x + pad + nameW + gap * 0.6;
    rr(ctx, lx, y + 6 * u * scale, lvW + gap * 1.1, h - 12 * u * scale, (h - 12 * u * scale) / 2);
    ctx.fillStyle = light ? 'rgba(26,29,51,.92)' : 'rgba(255,255,255,.95)'; ctx.fill();
    ctx.fillStyle = light ? '#fff' : d.c; ctx.font = font(40 * u * scale, 900);
    ctx.fillText(lv, lx + gap * 0.55, cy + 2 * u);
  }
  return w;
}

// 縛りのタグを横に並べる。先頭が「縛り」ならラベルとして白地にする
function drawTags(ctx, tags, x, y, u, align = 'left', size = 26, maxW = 1e9) {
  if (!tags.length) return 0;
  ctx.font = font(size * u, 800);
  const pad = 16 * u, gap = 10 * u, h = size * u * 1.7;
  const ws = tags.map(t => ctx.measureText(t).width + pad * 2);
  const total = ws.reduce((a, b) => a + b, 0) + gap * (tags.length - 1);
  const sc = total > maxW ? maxW / total : 1;
  const cx = align === 'center' ? x - total * sc / 2 : align === 'right' ? x - total * sc : x;
  ctx.save();
  ctx.translate(cx, y); ctx.scale(sc, sc);
  let px = 0;
  tags.forEach((t, i) => {
    const head = i === 0 && t === R.tagHead;
    rr(ctx, px, 0, ws[i], h, h / 2);
    ctx.fillStyle = head ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.14)'; ctx.fill();
    ctx.lineWidth = 2 * u; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
    ctx.fillStyle = head ? '#1a1d33' : '#fff';
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(t, px + pad, h / 2 + 1 * u);
    px += ws[i] + gap;
  });
  ctx.restore();
  return h;
}

function resultFill(ctx, tier, x, w, time) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  if (tier === 2) {
    const cols = ['#ff7ad9', '#ffd36e', '#7dffb2', '#6ed8ff', '#b88cff', '#ff7ad9'];
    const off = (time * 0.35) % 1;
    for (let i = 0; i < cols.length; i++) g.addColorStop(((i / (cols.length - 1)) + off) % 1, cols[i]);
  } else if (tier === 1) {
    g.addColorStop(0, '#ff8fc8'); g.addColorStop(0.5, '#ffe27a'); g.addColorStop(1, '#ff9f6e');
  } else {
    g.addColorStop(0, '#9ff5ff'); g.addColorStop(1, '#ffffff');
  }
  return g;
}
// 結果の文字（CLEAR! / FULL COMBO! / ALL PERFECT!）
function drawResultText(ctx, S, cx, cy, u, maxW, size, time) {
  const r = resOf(S);
  const px = fitFont(ctx, r.big, maxW, size * u, 900);
  const w = ctx.measureText(r.big).width;
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = px * 0.16; ctx.strokeStyle = 'rgba(20,12,40,.85)'; ctx.strokeText(r.big, cx, cy);
  ctx.lineWidth = px * 0.06; ctx.strokeStyle = '#fff'; ctx.strokeText(r.big, cx, cy);
  ctx.fillStyle = resultFill(ctx, r.tier, cx - w / 2, w, time);
  ctx.fillText(r.big, cx, cy);
  ctx.restore();
}

function drawSparkles(ctx, W, H, u, time, n, color) {
  ctx.save();
  for (let i = 0; i < n; i++) {
    const x = rand(i) * W;
    const sp = 0.25 + rand(i + 50) * 0.6;
    const y = H - ((rand(i + 99) * H + time * sp * 260 * u) % (H * 1.1));
    const tw = 0.5 + 0.5 * Math.sin(time * 5 + i);
    const s = (6 + rand(i + 7) * 14) * u * tw;
    ctx.globalAlpha = 0.25 + 0.6 * tw;
    ctx.fillStyle = i % 3 === 0 ? '#fff' : color;
    ctx.beginPath();
    ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.28, y - s * 0.28); ctx.lineTo(x + s, y);
    ctx.lineTo(x + s * 0.28, y + s * 0.28); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.28, y + s * 0.28);
    ctx.lineTo(x - s, y); ctx.lineTo(x - s * 0.28, y - s * 0.28); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// 長い曲名は2行に分けて描く。使った高さを返す
function titleLines(ctx, text, maxW, px) {
  ctx.font = font(px, 900);
  if (ctx.measureText(text).width <= maxW * 1.45 || text.length < 6) return [text];
  const mid = text.length / 2;
  let cut = -1, best = 1e9;
  for (let i = 1; i < text.length - 1; i++) {
    if (!/[\s・\-~〜／/(（]/.test(text[i]) || Math.abs(i - mid) >= best) continue;
    best = Math.abs(i - mid);
    cut = /[\s(（]/.test(text[i]) ? i : i + 1; // 「・」などは1行目の終わりに残す
  }
  if (cut < 0 || best > text.length / 4) cut = Math.ceil(mid);
  return [text.slice(0, cut).trim(), text.slice(cut).trim()];
}
function drawTitle(ctx, text, cx, cy, maxW, px) {
  const lines = titleLines(ctx, text, maxW, px);
  let size = px;
  for (const ln of lines) { ctx.font = font(px, 900); const m = ctx.measureText(ln).width; if (m > maxW) size = Math.min(size, px * maxW / m); }
  ctx.font = font(size, 900);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const lh = size * 1.18, top = cy - lh * (lines.length - 1) / 2;
  lines.forEach((ln, i) => {
    ctx.lineWidth = size * 0.14; ctx.strokeStyle = 'rgba(0,0,0,.5)';
    ctx.strokeText(ln, cx, top + i * lh);
    ctx.fillStyle = '#fff'; ctx.fillText(ln, cx, top + i * lh);
  });
  return lh * lines.length;
}
function titleHeight(ctx, text, maxW, px) { return titleLines(ctx, text, maxW, px).length * px * 1.18; }

// 複数行テキスト（中央ぞろえ・ふちどり）
function drawLines(ctx, text, cx, y, u, size, maxW, color = '#fff', w = 800) {
  const lines = String(text).split('\n').map(s => s.trim()).filter(Boolean).slice(0, 6);
  let yy = y;
  for (const ln of lines) {
    const px = fitFont(ctx, ln, maxW, size * u, w);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = px * 0.18; ctx.strokeStyle = 'rgba(0,0,0,.55)';
    ctx.strokeText(ln, cx, yy);
    ctx.fillStyle = color; ctx.fillText(ln, cx, yy);
    yy += size * u * 1.45;
  }
  return yy - y;
}

// ============================================================
//  場面
// ============================================================
const sz = (S, k) => ((S.sz && S.sz[k]) || 100) / 100;

function drawIntro(ctx, W, H, u, S, v, t) {
  const th = themeOf(S.theme);
  const su = u * sz(S, 'title');
  drawVideo(ctx, W, H, v, 18 * u, 0.6);
  // 斜めの帯
  const a = prog(t, 0, 0.5);
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.rotate(-0.06);
  const bandH = 300 * su, bw = W * 2 * clamp(a, 0, 1.2);
  const g = ctx.createLinearGradient(-W, 0, W, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, th.a + '55'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = g; ctx.fillRect(-bw / 2, -bandH / 2, bw, bandH);
  ctx.fillStyle = th.a;
  ctx.fillRect(-bw / 2, -bandH / 2 - 6 * u, bw, 6 * u);
  ctx.fillRect(-bw / 2, bandH / 2, bw, 6 * u);
  ctx.restore();

  const cx = W / 2, cy = H / 2;
  const song = S.song || '曲名';
  const sy = cy - 40 * su;
  const th2 = titleHeight(ctx, song, W * 0.86, 110 * su);
  const extraH = Math.max(0, th2 - 130 * su) / 2; // 2行になったぶん下へずらす
  enter(t, 0.15, cx, sy, () => drawTitle(ctx, song, cx, sy, W * 0.86, 110 * su));
  const by = cy + 80 * su + extraH;
  enter(t, 0.35, cx, by, () => drawDiffBadge(ctx, cx, by, S, su, 1.1));
  const ty = cy + 150 * su + extraH;
  if (S.shibari.length) enter(t, 0.5, cx, ty + 24 * su, () => drawTags(ctx, [tagHead(S), ...S.shibari], cx, ty, su, 'center', 28, W * 0.9));
  if (S.introShowResult) {
    const ry = cy - 190 * su - extraH;
    enter(t, 0.6, cx, ry, () => drawResultText(ctx, S, cx, ry, su, W * 0.7, 80, t), S.entResult, 0.6);
  }
}

function drawHud(ctx, W, H, u, S, t, v) {
  if (W < H) u *= 1.25; // 縦画面はスマホで見るので少し大きめ
  u *= sz(S, 'hud');
  const th = themeOf(S.theme);
  const pos = S.hudPos || 'tl';
  const right = pos[1] === 'r', bottom = pos[0] === 'b';
  // 縦画面で映像の上下にすき間があるときは、パネルをそのすき間に置く
  const r = v && v.videoWidth ? videoRect(W, H, v) : { x: 0, y: 0, w: W, h: H };
  const ph = 110 * u, tagH = S.shibari.length ? 50 * u : 0, boxH = ph + tagH;
  const song = S.song || '曲名';
  ctx.font = font(36 * u, 900);
  const sw = Math.min(ctx.measureText(song).width, W * (W < H ? 0.8 : 0.45));
  const bw = Math.max(sw, 260 * u) + 48 * u;
  const m = 36 * u;
  const x = right ? W - m - bw : m;
  let y;
  if (!bottom) y = r.y > boxH + 50 * u ? r.y - boxH - 30 * u : 30 * u;
  else y = H - (r.y + r.h) > boxH + 50 * u ? r.y + r.h + 30 * u : H - boxH - 30 * u;

  enter(t, 0, x + bw / 2, y + ph / 2, () => {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 18 * u;
    rr(ctx, x, y, bw, ph, 18 * u); ctx.fillStyle = 'rgba(10,12,26,.72)'; ctx.fill();
    ctx.restore();
    ctx.fillStyle = th.a; rr(ctx, x, y, 8 * u, ph, [18 * u, 0, 0, 18 * u]); ctx.fill();
    fitFont(ctx, song, bw - 48 * u, 36 * u, 900);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(song, x + 26 * u, y + 34 * u);
    drawDiffBadge(ctx, x + 24 * u, y + 78 * u, S, u, 0.6, 'left');
    if (S.shibari.length) {
      if (right) drawTags(ctx, S.shibari, x + bw, y + ph + 12 * u, u, 'right', 20, W * 0.5);
      else drawTags(ctx, S.shibari, x, y + ph + 12 * u, u, 'left', 20, W * (W < H ? 0.85 : 0.5));
    }
  });
}

function drawResult(ctx, W, H, u, S, v, t) {
  if (W < H) u *= 1.15; // 縦画面は余白が多いので少し大きく
  u *= sz(S, 'result');
  const th = themeOf(S.theme);
  const a = clamp(t * R.speed / 0.45);
  drawVideo(ctx, W, H, v, 0, 0);
  ctx.save(); ctx.globalAlpha = a; drawVideo(ctx, W, H, v, 16 * R.u, 0.62); ctx.restore();
  const cx = W / 2, cy = H / 2 - 60 * u;
  // 光
  ctx.save();
  const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 560 * u);
  const tier = resOf(S).tier;
  const col = tier === 2 ? '#ffffff' : tier === 1 ? '#ffd36e' : th.a;
  rg.addColorStop(0, col + '55'); rg.addColorStop(1, col + '00');
  ctx.globalAlpha = a; ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  if (tier > 0 && S.sparkle !== false) drawSparkles(ctx, W, H, R.u, t, tier === 2 ? 46 : 28, tier === 2 ? '#ffe6fb' : '#ffe27a');

  enter(t, 0.15, cx, cy, () => drawResultText(ctx, S, cx, cy, u, W * 0.9, 150, t), S.entResult, 0.6);
  const detail = (S.detail || '').trim();
  if (detail) enter(t, 0.45, cx, cy + 100 * u, () => {
    fitFont(ctx, detail, W * 0.8, 42 * u, 800);
    ctx.save(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 10 * u;
    ctx.fillText(detail, cx, cy + 100 * u); ctx.restore();
  });
  const song = S.song || '曲名';
  const py = cy + (detail ? 175 : 130) * u;
  enter(t, 0.6, cx, py, () => {
    fitFont(ctx, song, W * 0.8, 52 * u, 900);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(song, cx, py);
  });
  enter(t, 0.75, cx, py + 72 * u, () => drawDiffBadge(ctx, cx, py + 72 * u, S, u, 0.85));
  if (S.shibari.length) enter(t, 0.9, cx, py + 140 * u, () => drawTags(ctx, [tagHead(S), ...S.shibari], cx, py + 120 * u, u, 'center', 26, W * 0.9));
}

function drawEnd(ctx, W, H, u, S, v, t) {
  u *= sz(S, 'end');
  const th = themeOf(S.theme);
  drawVideo(ctx, W, H, v, 22 * R.u, 0.78);
  const cx = W / 2, cy = H / 2;
  // 背景の流れる線
  ctx.save();
  ctx.globalAlpha = 0.18; ctx.strokeStyle = th.a; ctx.lineWidth = 3 * R.u;
  for (let i = 0; i < 9; i++) {
    const yy = ((i * 140 * R.u + t * 80 * R.u) % (H + 200 * R.u)) - 100 * R.u;
    ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy - 200 * R.u); ctx.stroke();
  }
  ctx.restore();

  let y = cy - 120 * u;
  if (S.channel) enter(t, 0, cx, y - 105 * u, () => {
    fitFont(ctx, S.channel, W * 0.8, 40 * u, 800);
    ctx.fillStyle = th.b; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(S.channel, cx, y - 105 * u);
  });
  if (S.subOn) {
    const bob = Math.sin(t * 3) * 6 * u;
    enter(t, 0.1, cx, y, () => drawLines(ctx, S.subText || 'チャンネル登録お願いします！', cx, y + bob, u, 76, W * 0.9, '#fff', 900), S.entResult);
    const bw = 360 * u, bh = 92 * u, by = y + 120 * u;
    const press = (t % 1.6 > 1.2 && t % 1.6 < 1.35) ? 0.93 : 1;
    enter(t, 0.5, cx, by + bh / 2, () => {
      ctx.save();
      scaleAt(ctx, cx, by + bh / 2, press);
      ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 20 * u;
      rr(ctx, cx - bw / 2, by, bw, bh, bh / 2); ctx.fillStyle = '#ff3b4e'; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(40 * u, 900); ctx.fillText('チャンネル登録', cx, by + bh / 2 + 2 * u);
      ctx.restore();
    });
    y = by + bh + 40 * u;
  } else y = cy - 20 * u;
  if (S.likeOn) enter(t, 0.8, cx, y + 30 * u, () => drawLines(ctx, S.likeText || '高評価もよろしくね！', cx, y + 30 * u, u, 48, W * 0.85, th.b, 900));
}

// ============================================================
//  レイヤー（自由に足せるテキスト・画像）
// ============================================================
const imgCache = new Map();
function getImg(src) {
  if (!src) return null;
  let im = imgCache.get(src);
  if (!im) { im = new Image(); im.src = src; imgCache.set(src, im); }
  return im.complete && im.naturalWidth ? im : null;
}

// phase の中の時間 t、動画全体の時間 gt
function drawLayer(ctx, W, H, u, L, phase, t, gt) {
  if (L.hidden) return;
  if (L.phase !== 'all' && L.phase !== phase) return;
  const time = L.phase === 'all' ? gt : t;
  const from = +L.from || 0, to = +L.to || 0;
  if (time < from) return;
  if (to > 0 && time > to) return;
  const lt = time - from;
  const outA = to > 0 ? clamp((to - time) / 0.3) : 1; // 消えるときは0.3秒でフェード

  let w, h, drawFn;
  if (L.type === 'image') {
    const im = getImg(L.src);
    if (!im) return;
    w = W * (+L.size || 20) / 100; h = w * im.naturalHeight / im.naturalWidth;
    drawFn = (x, y) => { ctx.globalAlpha *= (L.opacity ?? 100) / 100; ctx.drawImage(im, x, y, w, h); };
  } else {
    const text = String(L.text || '');
    if (!text.trim()) return;
    const lines = text.split('\n');
    const px = (+L.size || 48) * u;
    ctx.font = font(px, 900);
    const tw = Math.max(...lines.map(s => ctx.measureText(s).width));
    const lh = px * 1.3;
    const padX = L.style === 'pill' ? px * 0.7 : 0, padY = L.style === 'pill' ? px * 0.35 : 0;
    w = tw + padX * 2; h = lh * lines.length + padY * 2;
    const align = L.pos ? L.pos[1] : 'c';
    drawFn = (x, y) => {
      ctx.font = font(px, 900);
      if (L.style === 'pill') { rr(ctx, x, y, w, h, Math.min(h / 2, px)); ctx.fillStyle = 'rgba(10,12,26,.72)'; ctx.fill(); }
      ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.textAlign = align === 'l' ? 'left' : align === 'r' ? 'right' : 'center';
      const tx = align === 'l' ? x + padX : align === 'r' ? x + w - padX : x + w / 2;
      lines.forEach((ln, i) => {
        const yy = y + padY + lh * (i + 0.5);
        ctx.save();
        if (L.style === 'outline') { ctx.lineWidth = px * 0.18; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(ln, tx, yy); }
        if (L.style === 'plain') { ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = px * 0.25; ctx.shadowOffsetY = px * 0.06; }
        if (L.style === 'neon') { ctx.shadowColor = L.color || '#fff'; ctx.shadowBlur = px * 0.6; }
        ctx.fillStyle = L.style === 'neon' ? '#fff' : (L.color || '#fff');
        ctx.fillText(ln, tx, yy);
        if (L.style === 'neon') { ctx.fillStyle = L.color || '#fff'; ctx.globalAlpha *= 0.35; ctx.fillText(ln, tx, yy); }
        ctx.restore();
      });
    };
  }
  // 位置（9マス）＋ずらし
  const pos = L.pos || 'bc', m = 50 * u;
  let x = pos[1] === 'l' ? m : pos[1] === 'r' ? W - m - w : (W - w) / 2;
  let y = pos[0] === 't' ? m : pos[0] === 'b' ? H - m - h : (H - h) / 2;
  x += (+L.dx || 0) * W / 100; y += (+L.dy || 0) * H / 100;
  ctx.save();
  ctx.globalAlpha *= outA;
  enter(lt, 0, x + w / 2, y + h / 2, () => drawFn(x, y), L.anim || null);
  ctx.restore();
}

// ============================================================
//  1フレームを描く
// ============================================================
const PHASES = ['intro', 'play', 'result', 'end'];
function renderFrame(ctx, W, H, phase, t, S, v, tl) {
  // 文字の大きさの基準。縦画面は幅1080を基準にする
  const u = H > W ? W / 1080 : Math.min(W / 1920, H / 1080);
  const f = fontOf(S.font);
  Object.assign(R, {
    ctx, W, H, u, S,
    ease: easeOf(S.ease).fn, speed: Math.max(0.25, +S.speed || 1), ent: S.ent || 'up',
    fontCss: f.css, fontW: f.w, tagHead: tagHead(S),
  });
  curZoom = S.zoom || 'fit';
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1; ctx.filter = 'none';

  if (phase === 'intro') drawIntro(ctx, W, H, u, S, v, t);
  else if (phase === 'play') { drawVideo(ctx, W, H, v); if (S.hudOn) drawHud(ctx, W, H, u, S, t, v); }
  else if (phase === 'result') drawResult(ctx, W, H, u, S, v, t);
  else if (phase === 'end') drawEnd(ctx, W, H, u, S, v, t);

  // 動画全体での時間
  const order = PHASES.filter(p => tl[p] > 0);
  const idx = order.indexOf(phase);
  let gt = t;
  for (let i = 0; i < idx; i++) gt += tl[order[i]];
  for (const L of (S.layers || [])) drawLayer(ctx, W, H, u, L, phase, t, gt);

  // 場面の切り替え
  if (idx >= 0) {
    const dur = tl[phase];
    const tr = transOf(S.trans);
    const td = Math.min(0.5 / R.speed, dur / 3);
    const th = themeOf(S.theme);
    ctx.save(); ctx.globalAlpha = 1; ctx.filter = 'none';
    if (idx > 0 && t < td) tr.draw(ctx, W, H, smooth(1 - t / td), 'in', th);
    if (idx < order.length - 1 && t > dur - td) tr.draw(ctx, W, H, smooth((t - (dur - td)) / td), 'out', th);
    // 最初は黒から、最後は黒へ
    if (idx === 0 && t < 0.35) { ctx.fillStyle = `rgba(0,0,0,${1 - t / 0.35})`; ctx.fillRect(0, 0, W, H); }
    if (idx === order.length - 1 && t > dur - 0.5) { ctx.fillStyle = `rgba(0,0,0,${clamp((t - (dur - 0.5)) / 0.5)})`; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }
  ctx.restore();
}
