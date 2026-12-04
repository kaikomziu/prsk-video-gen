// 画面の操作・切り抜き・プレビュー・書き出し
'use strict';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const vid = $('#vid');
const thumbVid = $('#thumbVid');
const out = $('#out');
const octx = out.getContext('2d');
const trimView = $('#trimView');
const tctx = trimView.getContext('2d');

const QUALS = [
  { id: 'source', name: '元の画質' },
  { id: '1080', name: '1080p' },
  { id: '720', name: '720p' },
];
const FPSS = [{ id: 30, name: '30fps' }, { id: 60, name: '60fps' }];
const ASPECTS = [
  { id: 'source', name: '元の動画のまま' },
  { id: '16:9', name: '横（16:9）' },
  { id: '9:16', name: '縦（9:16）ショート向け' },
];
const ZOOMS = [
  { id: 'fit', name: '全体を見せる' },
  { id: 'mid', name: '少し拡大' },
  { id: 'fill', name: '画面いっぱい（はみ出しはカット）' },
];
const HUD_POS = [
  { id: 'tl', name: '左上' }, { id: 'tr', name: '右上' },
  { id: 'bl', name: '左下' }, { id: 'br', name: '右下' },
];
const LAYER_PHASES = [
  { id: 'all', name: 'ずっと（動画全体）' },
  { id: 'intro', name: 'タイトル' },
  { id: 'play', name: 'プレイ中' },
  { id: 'result', name: '結果' },
  { id: 'end', name: '最後' },
];

const uid = () => Math.random().toString(36).slice(2, 9);
const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
function newTextLayer(over = {}) {
  return { id: uid(), type: 'text', text: '', phase: 'result', pos: 'bc', dx: 0, dy: 0, size: 44,
    color: '#ffffff', style: 'outline', from: 0.8, to: 0, anim: '', hidden: false, ...over };
}

// ---- 状態 ----
const S = {
  mode: 'full', url: null, fileName: '', duration: 0, start: 0, end: 0,
  song: '', game: 'prsk', diff: 'MASTER', level: 30, result: 'AP', shibari: [], customShibari: [],
  plus: false, levelOn: true, levelTxt: '', detail: '',
  cDiff: '', cDiffColor: '#b65cff', cRes: '', cResTier: 1, perGame: {}, myGames: [], recentGames: [],
  subOn: true, subText: 'チャンネル登録お願いします！',
  likeOn: true, likeText: '高評価もよろしくね！', channel: '',
  introOn: true, introShowResult: false, hudOn: true, resultOn: true, sparkle: true,
  introSec: 3, resultSec: 4, endSec: 4,
  // 見た目
  theme: 'teal', customColor: '#3dd6c8', font: 'mplus', hudPos: 'tl',
  sz: { title: 100, hud: 100, result: 100, end: 100 },
  aspect: 'source', zoom: 'fit',
  // アニメ
  ease: 'outCubic', speed: 1, ent: 'up', entResult: 'pop', trans: 'black',
  // 追加した文字・画像
  layers: [newTextLayer({ text: '' })],
  // BGM（音楽ファイルそのものは保存しない）
  bgmVol: 60, gameVol: 100, bgmFade: 1, bgmLoop: true, bgmStart: 0, bgmMode: 'resume',
  bgmScenes: { intro: true, play: false, result: true, end: true },
  // 書き出し
  quality: 'source', fps: 30, exportMode: 'fast',
};
// プリセットに入れる設定（曲ごとの情報は入れない）
const STYLE_KEYS = ['subOn', 'subText', 'likeOn', 'likeText', 'channel', 'introOn', 'introShowResult', 'hudOn',
  'resultOn', 'sparkle', 'introSec', 'resultSec', 'endSec', 'theme', 'customColor', 'font', 'hudPos', 'sz',
  'aspect', 'zoom', 'ease', 'speed', 'ent', 'entResult', 'trans', 'layers',
  'bgmVol', 'gameVol', 'bgmFade', 'bgmLoop', 'bgmStart', 'bgmMode', 'bgmScenes'];
// 次回も残しておく設定
// ゲームごとに別々に覚えておく項目（ゲームを切り替えても前の入力が戻る）
const GAME_KEYS = ['diff', 'level', 'plus', 'levelOn', 'levelTxt', 'result', 'shibari', 'customShibari', 'detail',
  'cDiff', 'cDiffColor', 'cRes', 'cResTier'];
const KEEP = [...STYLE_KEYS, 'quality', 'fps', 'exportMode', 'customShibari', 'diff', 'game', 'perGame', 'myGames', 'recentGames'];
const EXPORT_MODES = [
  { id: 'fast', name: '高速（おすすめ）' },
  { id: 'realtime', name: 'リアルタイム録画（予備）' },
];
const DEFAULTS = clone(Object.fromEntries(STYLE_KEYS.map(k => [k, S[k]])));

try {
  const saved = JSON.parse(localStorage.getItem('prskvm') || '{}');
  for (const k of KEEP) if (k in saved) S[k] = saved[k];
  S.sz = { ...DEFAULTS.sz, ...(S.sz || {}) };
  S.bgmScenes = { ...DEFAULTS.bgmScenes, ...(S.bgmScenes || {}) };
  if (!Array.isArray(S.layers)) S.layers = clone(DEFAULTS.layers);
  if (!Array.isArray(S.myGames)) S.myGames = [];
  if (!Array.isArray(S.recentGames)) S.recentGames = [];
} catch (e) { /* 読めなくても初期値で動く */ }
MY_GAMES = S.myGames;
S.game = gameOf(S.game).id; // 消したゲームが選ばれていたら最初のゲームに戻す
let saveTimer = 0;
function savePrefs() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    stashGame();
    try { const o = {}; for (const k of KEEP) o[k] = S[k]; localStorage.setItem('prskvm', JSON.stringify(o)); } catch (e) { }
  }, 300);
}

// いまのゲームの入力を perGame にしまう
function stashGame() {
  S.perGame = S.perGame || {};
  S.perGame[S.game] = clone(Object.fromEntries(GAME_KEYS.map(k => [k, S[k]])));
}
function switchGame(id) {
  if (id === S.game) return;
  stashGame();
  const g = gameOf(id), saved = (S.perGame || {})[id];
  S.game = g.id;
  const def = { diff: g.defDiff, level: g.level.def, plus: false, levelOn: g.level.show !== false, levelTxt: '', result: g.defResult,
    shibari: [], customShibari: [], detail: '', cDiff: '', cDiffColor: '#b65cff', cRes: '', cResTier: 1 };
  for (const k of GAME_KEYS) S[k] = saved && k in saved ? saved[k] : clone(def[k]);
}
const fmt = s => { s = Math.max(0, s); const m = Math.floor(s / 60); return `${m}:${(s % 60).toFixed(2).padStart(5, '0')}`; };

// ---- 時間割り ----
function timeline() {
  const intro = S.introOn ? +S.introSec || 3 : 0;
  const play = Math.max(0, S.end - S.start);
  const result = S.resultOn ? +S.resultSec || 4 : 0;
  const end = (S.subOn || S.likeOn) ? +S.endSec || 4 : 0;
  return { intro, play, result, end, total: intro + play + result + end };
}

// ---- ステップ移動 ----
let curStep = 1;
function go(n) {
  stopAll();
  curStep = n;
  for (let i = 1; i <= 5; i++) $('#step' + i).hidden = i !== n;
  $('#editArea').hidden = n < 3;
  $$('#steps li').forEach(li => {
    const k = +li.dataset.step;
    li.classList.toggle('on', k === n);
    li.classList.toggle('done', k < n);
  });
  if (n === 2) { sizeTrimView(); seek(S.start).then(drawTrimView); updateTrimUI(); }
  if (n >= 3) { sizeOut(); showPhase(curPhase); }
  if (n === 5) updateSummary();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go]');
  if (b) go(+b.dataset.go);
});
$('#back3').onclick = () => go(S.mode === 'clip' ? 1 : 2);

// ---- STEP1: 動画読み込み ----
$$('#modeSeg button').forEach(b => b.onclick = () => {
  S.mode = b.dataset.v;
  $$('#modeSeg button').forEach(x => x.classList.toggle('on', x === b));
});
const drop = $('#drop');
$('#file').onchange = e => e.target.files[0] && loadFile(e.target.files[0]);
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) loadFile(f); });

function loadFile(f) {
  if (!f.type.startsWith('video/') && !/\.(mp4|mov|webm|mkv|m4v)$/i.test(f.name)) {
    $('#fileInfo').textContent = '動画ファイルをえらんでください。'; return;
  }
  if (S.url) URL.revokeObjectURL(S.url);
  S.url = URL.createObjectURL(f);
  S.fileName = f.name.replace(/\.[^.]+$/, '');
  S.file = f;
  $('#fileInfo').textContent = '読み込み中…';
  vid.src = S.url; thumbVid.src = S.url;
  vid.onloadedmetadata = () => {
    S.duration = vid.duration;
    S.start = 0; S.end = vid.duration;
    $('#fileInfo').textContent = `${f.name}（${fmt(vid.duration)} / ${vid.videoWidth}×${vid.videoHeight}）`;
    makeThumbs();
    go(S.mode === 'clip' ? 3 : 2);
  };
  vid.onerror = () => { $('#fileInfo').textContent = 'この動画は読み込めませんでした（形式に対応していない可能性があります）。'; };
}

function seek(t) {
  return new Promise(res => {
    t = Math.max(0, Math.min(S.duration || 0, t));
    if (Math.abs(vid.currentTime - t) < 0.001 && vid.readyState >= 2) return res();
    const done = () => { vid.removeEventListener('seeked', done); res(); };
    vid.addEventListener('seeked', done);
    vid.currentTime = t;
  });
}

// ---- STEP2: 切り抜き ----
const track = $('#track');
function sizeTrimView() {
  const s = Math.min(1, 1280 / Math.max(vid.videoWidth, vid.videoHeight));
  trimView.width = Math.round(vid.videoWidth * s) || 1280;
  trimView.height = Math.round(vid.videoHeight * s) || 720;
  trimView.style.aspectRatio = `${trimView.width}/${trimView.height}`;
}
function drawTrimView() {
  if (vid.readyState >= 2) tctx.drawImage(vid, 0, 0, trimView.width, trimView.height);
  updateTrimUI();
}
function updateTrimUI() {
  const d = S.duration || 1;
  const ps = S.start / d * 100, pe = S.end / d * 100;
  $('#hL').style.left = ps + '%'; $('#hR').style.left = pe + '%';
  $('#sel').style.left = ps + '%'; $('#sel').style.width = (pe - ps) + '%';
  $('#shadeL').style.width = ps + '%'; $('#shadeR').style.width = (100 - pe) + '%';
  $('#head').style.left = (vid.currentTime / d * 100) + '%';
  $('#tInfo').textContent = `開始 ${fmt(S.start)} ／ 終了 ${fmt(S.end)} ／ 長さ ${fmt(S.end - S.start)}`;
}
async function makeThumbs() {
  const box = $('#thumbs'); box.innerHTML = '';
  const n = 12;
  const c = document.createElement('canvas'); c.width = 160; c.height = 90;
  const cx = c.getContext('2d');
  const cells = [];
  for (let i = 0; i < n; i++) { const d = document.createElement('div'); box.appendChild(d); cells.push(d); }
  await new Promise(r => thumbVid.readyState >= 1 ? r() : thumbVid.addEventListener('loadedmetadata', r, { once: true }));
  for (let i = 0; i < n; i++) {
    await new Promise(r => { thumbVid.addEventListener('seeked', r, { once: true }); thumbVid.currentTime = (i + 0.5) / n * thumbVid.duration; });
    cx.drawImage(thumbVid, 0, 0, 160, 90);
    cells[i].style.backgroundImage = `url(${c.toDataURL('image/jpeg', 0.6)})`;
  }
}
let drag = null;
track.addEventListener('pointerdown', e => {
  const h = e.target.closest('.handle');
  track.setPointerCapture(e.pointerId);
  drag = h ? h.dataset.h : 'head';
  pausTrim();
  moveDrag(e);
});
track.addEventListener('pointermove', e => drag && moveDrag(e));
track.addEventListener('pointerup', () => { drag = null; });
function moveDrag(e) {
  const r = track.getBoundingClientRect();
  const t = clamp((e.clientX - r.left) / r.width) * S.duration;
  const MIN = 0.5;
  if (drag === 's') { S.start = Math.max(0, Math.min(t, S.end - MIN)); seekShow(S.start); }
  else if (drag === 'e') { S.end = Math.min(S.duration, Math.max(t, S.start + MIN)); seekShow(S.end); }
  else seekShow(t);
  updateTrimUI();
}
// ドラッグ中はシークを間引く
let seeking = false, pendingSeek = null;
async function seekShow(t) {
  pendingSeek = t;
  if (seeking) return;
  seeking = true;
  while (pendingSeek !== null) { const x = pendingSeek; pendingSeek = null; await seek(x); drawTrimView(); }
  seeking = false;
}
let trimLoop = 0;
function pausTrim() { if (curStep === 2) vid.pause(); cancelAnimationFrame(trimLoop); $('#tPlay').textContent = '▶ 範囲を再生'; }
$('#tPlay').onclick = async () => {
  if (!vid.paused) return pausTrim();
  await ensureAudio();
  setGameVol(true);
  if (vid.currentTime < S.start || vid.currentTime >= S.end - 0.05) await seek(S.start);
  await vid.play();
  $('#tPlay').textContent = '❚❚ 一時停止';
  const tick = () => {
    if (vid.currentTime >= S.end) { pausTrim(); seek(S.start).then(drawTrimView); return; }
    drawTrimView();
    if (!vid.paused) trimLoop = requestAnimationFrame(tick);
  };
  tick();
};
$('#tSetS').onclick = () => { S.start = Math.min(vid.currentTime, S.end - 0.5); updateTrimUI(); };
$('#tSetE').onclick = () => { S.end = Math.max(vid.currentTime, S.start + 0.5); updateTrimUI(); };
$('#trimNone').onclick = () => { S.start = 0; S.end = S.duration; go(3); };
$('#trimDone').onclick = () => go(3);
document.addEventListener('keydown', e => {
  if (curStep !== 2 || e.target.matches('input,textarea,select')) return;
  if (e.key === ' ') { e.preventDefault(); $('#tPlay').click(); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault(); pausTrim();
    seekShow(vid.currentTime + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30));
  }
});

// ---- フォームの部品 ----
// 小さな要素作成ヘルパー
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el[k] = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) el.append(c.nodeType ? c : String(c));
  return el;
}
// 1つだけ選ぶボタン群
function chips(el, items, get, set, opt = {}) {
  el.innerHTML = '';
  for (const it of items) {
    const b = h('button', { type: 'button', textContent: it.name || it.label || it.id, title: it.id });
    if (opt.color) b.style.setProperty('--c', opt.color(it));
    if (opt.font) b.style.fontFamily = opt.font(it);
    b.classList.toggle('on', get() === it.id);
    b.onclick = () => { set(it.id); chips(el, items, get, set, opt); changed(); };
    el.appendChild(b);
  }
}

function renderShibari() {
  const el = $('#shibChips'); el.innerHTML = '';
  for (const name of [...gameOf(S.game).tags, ...S.customShibari]) {
    const b = h('button', { type: 'button', textContent: name });
    b.classList.toggle('on', S.shibari.includes(name));
    b.onclick = () => {
      S.shibari = S.shibari.includes(name) ? S.shibari.filter(x => x !== name) : [...S.shibari, name];
      renderShibari(); changed();
    };
    if (S.customShibari.includes(name)) {
      b.appendChild(h('span', { className: 'x', textContent: '×', title: '消す', onclick: ev => {
        ev.stopPropagation();
        S.customShibari = S.customShibari.filter(v => v !== name);
        S.shibari = S.shibari.filter(v => v !== name);
        renderShibari(); changed();
      } }));
    }
    el.appendChild(b);
  }
}
function addShibari() {
  const v = $('#shibAdd').value.trim();
  if (!v) return;
  if (!gameOf(S.game).tags.includes(v) && !S.customShibari.includes(v)) S.customShibari.push(v);
  if (!S.shibari.includes(v)) S.shibari.push(v);
  $('#shibAdd').value = '';
  renderShibari(); changed();
}
$('#shibAddBtn').onclick = addShibari;
$('#shibAdd').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addShibari(); } };

// ---- ゲームの選択 ----
function pickGame(id) {
  switchGame(id);
  S.recentGames = [id, ...S.recentGames.filter(x => x !== id)].slice(0, 6);
  initGameForm(); renderGamePicker(); changed();
}
function renderGamePicker() {
  const sel = $('#gameSel'); sel.innerHTML = '';
  for (const gr of GAME_GROUPS) {
    const list = allGames().filter(g => (g.group || 'free') === gr.id);
    if (!list.length) continue;
    const og = h('optgroup', { label: gr.name });
    for (const g of list) og.appendChild(h('option', { value: g.id, textContent: g.name }));
    sel.appendChild(og);
  }
  sel.value = S.game;
  sel.onchange = () => pickGame(sel.value);
  // 最近使ったゲーム（すぐ切り替えられるように）
  const rec = S.recentGames.filter(id => allGames().some(g => g.id === id));
  const box = $('#gameRecent'); box.innerHTML = '';
  box.hidden = rec.length < 2;
  for (const id of rec) {
    const b = h('button', { type: 'button', textContent: gameOf(id).name, className: id === S.game ? 'on' : '' });
    b.onclick = () => pickGame(id);
    box.appendChild(b);
  }
  const g = gameOf(S.game), mine = g.group === 'mine';
  $('#gameEdit').hidden = !!g.custom;
  $('#gameEdit').textContent = mine ? '✎ このゲームを編集' : '✎ これを元に自分用のゲームを作る';
  $('#gameDel').hidden = !mine;
}

// ---- 自分でゲームを登録する ----
const GED_KINDS = [
  { id: 'int', name: '整数', kind: 'int', step: 1 },
  { id: 'dec1', name: '小数（0.1きざみ）', kind: 'dec', step: 0.1 },
  { id: 'dec2', name: '小数（0.01きざみ）', kind: 'dec', step: 0.01 },
  { id: 'plus', name: '整数＋「+」', kind: 'plus', step: 1 },
  { id: 'text', name: '自由に入力', kind: 'text', step: 1 },
];
const TIER_NAMES = ['クリア系', 'フルコンボ系', 'パーフェクト系'];
const DIFF_PALETTE = ['#47d16c', '#3fa7ff', '#ffbe2e', '#ff4f6d', '#b65cff', '#ff8ad8', '#3a3a5a'];
let draft = null, draftId = null;
function openEditor(base, editId) {
  draftId = editId || null;
  if (base) {
    const L = base.level;
    // 表示の形（★をつける など）を「前・後ろにつける文字」に直す
    let pre = L.pre || '', suf = L.suf || '';
    if (L.fmt) { const smp = L.fmt(7), i = smp.indexOf('7'); pre = smp.slice(0, i); suf = smp.slice(i).replace(/^7(\.0+)?/, ''); }
    const kid = L.kind === 'dec' ? ((L.step || 1) < 0.1 ? 'dec2' : 'dec1') : L.kind;
    draft = {
      name: editId ? base.name : base.name + '（自分用）',
      diffs: base.diffs.map(d => ({ id: d.id, c: d.c, c2: d.c2 })),
      kind: kid, min: L.min ?? 1, max: L.max ?? 15, pre, suf,
      results: base.results.map(r => ({ text: r.big || r.label, tier: r.tier })),
      tagHead: base.tagHead || '縛り', tags: (base.tags || []).join('、'),
    };
  } else {
    draft = {
      name: '', diffs: [D('EASY', '#47d16c'), D('NORMAL', '#3fa7ff'), D('HARD', '#ffbe2e'), D('EXPERT', '#ff4f6d')],
      kind: 'int', min: 1, max: 15, pre: '', suf: '',
      results: [{ text: 'CLEAR!', tier: 0 }, { text: 'FULL COMBO!', tier: 1 }, { text: 'ALL PERFECT!', tier: 2 }],
      tagHead: '縛り', tags: '初見、片手、親指',
    };
  }
  $('#gedTitle').textContent = editId ? 'ゲームを編集' : 'ゲームを登録';
  $('#gedErr').hidden = true;
  renderEditor();
  $('#gameEditor').hidden = false;
  $('#gameEditor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('#gedName').focus();
}
function renderEditor() {
  const bindv = (id, key) => { const el = $('#' + id); el.value = draft[key]; el.oninput = () => { draft[key] = el.type === 'number' ? +el.value : el.value; }; };
  bindv('gedName', 'name'); bindv('gedMin', 'min'); bindv('gedMax', 'max'); bindv('gedPre', 'pre'); bindv('gedSuf', 'suf');
  bindv('gedTag', 'tagHead'); bindv('gedTags', 'tags');
  chips($('#gedKind'), GED_KINDS, () => draft.kind, v => { draft.kind = v; $('#gedNums').hidden = v === 'text'; }, {});
  $('#gedNums').hidden = draft.kind === 'text';
  const dbox = $('#gedDiffs'); dbox.innerHTML = '';
  draft.diffs.forEach((d, i) => {
    const name = h('input', { type: 'text', value: d.id, maxLength: 20, placeholder: '難易度の名前', oninput: e => { d.id = e.target.value; } });
    const col = h('input', { type: 'color', value: d.c, title: 'バッジの色', oninput: e => { d.c = e.target.value; delete d.c2; } });
    const up = h('button', { type: 'button', className: 'mini', textContent: '↑', title: '上へ', disabled: i === 0,
      onclick: () => { draft.diffs.splice(i - 1, 0, draft.diffs.splice(i, 1)[0]); renderEditor(); } });
    const del = h('button', { type: 'button', className: 'mini', textContent: '×', title: '消す',
      onclick: () => { draft.diffs.splice(i, 1); renderEditor(); } });
    dbox.appendChild(h('div', { className: 'gedrow' }, name, col, up, del));
  });
  const rbox = $('#gedRes'); rbox.innerHTML = '';
  draft.results.forEach((r, i) => {
    const txt = h('input', { type: 'text', value: r.text, maxLength: 30, placeholder: '結果の文字（例：FULL COMBO!）', oninput: e => { r.text = e.target.value; } });
    const sel = h('select', { title: '光り方', onchange: e => { r.tier = +e.target.value; } },
      TIER_NAMES.map((n, k) => h('option', { value: k, textContent: n })));
    sel.value = r.tier;
    const del = h('button', { type: 'button', className: 'mini', textContent: '×', title: '消す',
      onclick: () => { draft.results.splice(i, 1); renderEditor(); } });
    rbox.appendChild(h('div', { className: 'gedrow' }, txt, sel, del));
  });
}
$('#gedAddDiff').onclick = () => { draft.diffs.push(D('', DIFF_PALETTE[draft.diffs.length % DIFF_PALETTE.length])); renderEditor(); };
$('#gedAddRes').onclick = () => { draft.results.push({ text: '', tier: Math.min(2, draft.results.length) }); renderEditor(); };
$('#gedCancel').onclick = () => { $('#gameEditor').hidden = true; draft = null; };
$('#gedSave').onclick = () => {
  const err = m => { $('#gedErr').textContent = m; $('#gedErr').hidden = false; };
  const name = draft.name.trim();
  const diffs = draft.diffs.map(d => ({ ...d, id: d.id.trim() })).filter(d => d.id);
  const results = draft.results.map(r => ({ ...r, text: r.text.trim() })).filter(r => r.text);
  if (!name) return err('ゲーム名を入れてください。');
  if (!diffs.length) return err('難易度を1つ以上入れてください。');
  if (new Set(diffs.map(d => d.id)).size !== diffs.length) return err('同じ名前の難易度が2つあります。');
  if (!results.length) return err('結果を1つ以上入れてください。');
  const K = findBy(GED_KINDS, draft.kind);
  let lo = +draft.min, hi = +draft.max;
  if (isNaN(lo)) lo = 1; if (isNaN(hi)) hi = 15; if (hi < lo) [lo, hi] = [hi, lo];
  const id = draftId || 'my_' + uid();
  const g = {
    id, group: 'mine', name, diffs, defDiff: diffs[diffs.length - 1].id,
    level: { kind: K.kind, step: K.step, min: lo, max: hi, def: hi, name: 'レベル', pre: draft.pre, suf: draft.suf },
    results: results.map((r, i) => ({ id: 'r' + i, label: r.text.replace(/[!！]+$/, ''), big: r.text, tier: r.tier })),
    defResult: 'r' + (results.length - 1),
    tagHead: draft.tagHead.trim() || '縛り',
    tags: draft.tags.split(/[、,，]/).map(x => x.trim()).filter(Boolean),
    detail: '例：スコア 1,000,000',
  };
  const i = S.myGames.findIndex(x => x.id === id);
  if (i >= 0) S.myGames[i] = g; else S.myGames.push(g);
  MY_GAMES = S.myGames;
  $('#gameEditor').hidden = true; draft = null;
  if (S.game === id) { initGameForm(); renderGamePicker(); changed(); }
  else pickGame(id);
};
$('#gameNew').onclick = () => openEditor(null);
$('#gameEdit').onclick = () => { const g = gameOf(S.game); openEditor(g, g.group === 'mine' ? g.id : null); };
$('#gameDel').onclick = () => {
  const g = gameOf(S.game);
  if (g.group !== 'mine' || !confirm(`「${g.name}」を消しますか？（元に戻せません）`)) return;
  S.myGames = S.myGames.filter(x => x.id !== g.id); MY_GAMES = S.myGames;
  S.recentGames = S.recentGames.filter(x => x !== g.id);
  switchGame('prsk');
  delete S.perGame[g.id];
  initGameForm(); renderGamePicker(); changed();
};

// ゲームによって変わる部分（難易度・レベル・結果・縛り）
const TIER_COLORS = ['#6ed8ff', '#ffd36e', '#ff7ad9'];
function initGameForm() {
  const g = gameOf(S.game), L = g.level;
  $('#song').placeholder = g.song || '例：曲名';
  $('#diffChips').hidden = !!g.custom; $('#cDiffRow').hidden = !g.custom;
  if (!g.custom) {
    if (!g.diffs.some(d => d.id === S.diff)) S.diff = g.defDiff;
    chips($('#diffChips'), g.diffs, () => S.diff, v => S.diff = v, { color: d => d.c });
  }
  // 結果：その他のときはボタンで光り方を選び、文字は自分で入力
  $('#cRes').hidden = !g.custom;
  if (g.custom) chips($('#resChips'), g.results, () => 't' + S.cResTier, v => S.cResTier = +v.slice(1), { color: r => TIER_COLORS[r.tier] });
  else {
    if (!g.results.some(r => r.id === S.result)) S.result = g.defResult;
    chips($('#resChips'), g.results, () => S.result, v => S.result = v, { color: r => TIER_COLORS[r.tier] });
  }
  // レベル
  $('#levelName').textContent = L.name;
  const isNum = L.kind !== 'text';
  $('#levelNumRow').hidden = !isNum; $('#levelTxt').hidden = isNum;
  $('#plusWrap').hidden = L.kind !== 'plus';
  const lv = $('#level'), lvr = $('#levelR'), step = L.step || 1;
  for (const el of [lv, lvr]) { el.min = L.min; el.max = L.max; el.step = step; }
  if (isNum) {
    let v = parseFloat(S.level);
    if (isNaN(v) || v < L.min || v > L.max) v = L.def;
    S.level = v; lv.value = lvr.value = v;
  }
  lv.oninput = () => { const v = parseFloat(lv.value); if (v >= L.min && v <= L.max) { S.level = v; lvr.value = v; changed(); } };
  lvr.oninput = () => { S.level = +lvr.value; lv.value = S.level; changed(); };
  const lon = $('#levelOn'); lon.checked = S.levelOn !== false;
  lon.onchange = () => { S.levelOn = lon.checked; changed(); };
  const pl = $('#plus'); pl.checked = !!S.plus; pl.onchange = () => { S.plus = pl.checked; changed(); };
  const bind = (id, key) => { const el = $('#' + id); el.value = S[key] || ''; el.oninput = () => { S[key] = el.value; changed(); }; };
  bind('levelTxt', 'levelTxt'); bind('detail', 'detail'); bind('cDiff', 'cDiff'); bind('cRes', 'cRes');
  $('#cDiffColor').value = S.cDiffColor || '#b65cff';
  $('#cDiffColor').oninput = e => { S.cDiffColor = e.target.value; changed(); };
  $('#detail').placeholder = g.detail;
  $('#tagTitle').textContent = g.tagHead === '縛り' ? '縛り（あれば）' : `${g.tagHead}（あれば）`;
  $('#shibAdd').placeholder = g.tagHead === '縛り' ? 'ほかの縛りを追加' : `ほかの${g.tagHead}を追加`;
  renderShibari();
}

// 設定を画面に反映（プリセット読み込み後にも呼ぶ）
function initForm() {
  renderGamePicker();
  initGameForm();
  chips($('#themeChips'), THEMES, () => S.theme, v => { S.theme = v; $('#customColorRow').hidden = v !== 'custom'; },
    { color: t => t.id === 'custom' ? S.customColor : t.a });
  $('#customColorRow').hidden = S.theme !== 'custom';
  chips($('#qualChips'), QUALS, () => S.quality, v => { S.quality = v; sizeOut(); });
  chips($('#fpsChips'), FPSS, () => S.fps, v => S.fps = v);
  chips($('#expModeChips'), EXPORT_MODES, () => S.exportMode, v => S.exportMode = v);
  chips($('#aspectChips'), ASPECTS, () => S.aspect, v => { S.aspect = v; sizeOut(); });
  chips($('#zoomChips'), ZOOMS, () => S.zoom, v => S.zoom = v);
  chips($('#hudPosChips'), HUD_POS, () => S.hudPos, v => S.hudPos = v);
  chips($('#fontChips'), FONTS, () => S.font, v => { S.font = v; loadFont(v).then(renderAt); }, { font: f => f.css });
  chips($('#entChips'), ENTRANCES, () => S.ent, v => S.ent = v);
  chips($('#entResChips'), ENTRANCES, () => S.entResult, v => S.entResult = v);
  chips($('#easeChips'), EASINGS, () => S.ease, v => S.ease = v);
  chips($('#transChips'), TRANSITIONS, () => S.trans, v => S.trans = v);
  renderShibari();

  const bindText = (id, key) => { const el = $('#' + id); el.value = S[key]; el.oninput = () => { S[key] = el.value; changed(); }; };
  const bindCheck = id => { const el = $('#' + id); el.checked = S[id]; el.onchange = () => { S[id] = el.checked; changed(); }; };
  const bindNum = (id, lo, hi) => {
    const el = $('#' + id); el.value = S[id];
    el.oninput = () => { const v = parseFloat(el.value); if (!isNaN(v)) { S[id] = Math.max(lo, Math.min(hi, v)); changed(); } };
  };
  bindText('song', 'song'); bindText('subText', 'subText'); bindText('likeText', 'likeText');
  bindText('channel', 'channel');
  ['subOn', 'likeOn', 'introOn', 'introShowResult', 'hudOn', 'resultOn', 'sparkle'].forEach(bindCheck);
  bindNum('introSec', 1, 15); bindNum('resultSec', 1, 15); bindNum('endSec', 1, 15);

  const sp = $('#speed');
  sp.value = S.speed; $('#speedVal').textContent = `×${(+S.speed).toFixed(2)}`;
  sp.oninput = () => { S.speed = +sp.value; $('#speedVal').textContent = `×${S.speed.toFixed(2)}`; changed(); };
  const cc = $('#customColor');
  cc.value = S.customColor;
  cc.oninput = () => { S.customColor = cc.value; S.theme = 'custom'; initThemeChipsOnly(); changed(); };
  $$('[data-sz]').forEach(el => {
    const k = el.dataset.sz, lab = $(`[data-szv="${k}"]`);
    el.value = S.sz[k]; lab.textContent = S.sz[k] + '%';
    el.oninput = () => { S.sz[k] = +el.value; lab.textContent = el.value + '%'; changed(); };
  });
  renderLayers();
  initBgmForm();
}
function initThemeChipsOnly() {
  chips($('#themeChips'), THEMES, () => S.theme, v => { S.theme = v; $('#customColorRow').hidden = v !== 'custom'; },
    { color: t => t.id === 'custom' ? S.customColor : t.a });
}

// 仕上げ画面のタブ
$$('#subTabs button').forEach(b => b.onclick = () => {
  $$('#subTabs button').forEach(x => x.classList.toggle('on', x === b));
  $$('#step4 .pane').forEach(p => p.hidden = p.dataset.pane !== b.dataset.t);
  if (b.dataset.t === 'preset') renderPresets();
  if (b.dataset.t === 'bgm') drawWave();
});

// イージングの形を描く（動く点つき）
function drawEaseCurve(now) {
  requestAnimationFrame(drawEaseCurve);
  const pane = $('[data-pane="anim"]');
  if (curStep !== 4 || pane.hidden) return;
  const c = $('#easeCurve'), x = c.getContext('2d'), W = c.width, H = c.height;
  const fn = easeOf(S.ease).fn;
  const pad = 22, lo = -0.25, hi = 1.35;
  const X = p => pad + p * (W - pad * 2 - 30);
  const Y = v => H - pad - (v - lo) / (hi - lo) * (H - pad * 2);
  x.clearRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 1;
  [0, 1].forEach(v => { x.beginPath(); x.moveTo(pad, Y(v)); x.lineTo(W - pad, Y(v)); x.stroke(); });
  const acc = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#3dd6c8';
  x.strokeStyle = acc; x.lineWidth = 3; x.beginPath();
  for (let i = 0; i <= 80; i++) { const p = i / 80; i ? x.lineTo(X(p), Y(fn(p))) : x.moveTo(X(p), Y(fn(p))); }
  x.stroke();
  // 1.5秒で1回（速さの設定に合わせる）、少し止まってからくり返す
  const cyc = 1.5 / Math.max(0.25, S.speed), tt = (now / 1000) % (cyc + 0.6);
  const p = Math.min(1, tt / cyc), v = fn(p);
  x.fillStyle = '#fff'; x.beginPath(); x.arc(X(p), Y(v), 5, 0, Math.PI * 2); x.fill();
  // 右はしの四角は「実際の動き」
  x.fillStyle = '#ff6fa8'; x.fillRect(W - pad - 14, Y(v) - 7, 14, 14);
}
requestAnimationFrame(drawEaseCurve);

// ---- 追加（レイヤー） ----
function layerTitle(L) {
  return L.type === 'image' ? '画像' : (String(L.text || '').split('\n')[0] || '（まだ空です）');
}
function renderLayers() {
  const box = $('#layerList'); box.innerHTML = '';
  S.layers.forEach((L, i) => box.appendChild(layerCard(L, i)));
  if (!S.layers.length) box.appendChild(h('p', { className: 'note', textContent: 'まだ何もありません。下のボタンから追加できます。' }));
}
const openLayers = new Set();
function layerCard(L, i) {
  const upd = (k, v) => { L[k] = v; changed(); };
  const card = h('div', { className: 'lay' + (openLayers.has(L.id) ? '' : ' closed') + (L.hidden ? ' off' : '') });
  const ttl = h('span', { className: 'ttl', textContent: layerTitle(L) });
  const btn = (txt, title, fn) => h('button', { className: 'icon-btn', type: 'button', textContent: txt, title, onclick: fn });
  card.appendChild(h('div', { className: 'lay-head' },
    h('span', { className: 'kind', textContent: L.type === 'image' ? '画像' : '文字' }), ttl,
    btn(L.hidden ? '○' : '◉', L.hidden ? '表示する' : '隠す', () => { L.hidden = !L.hidden; renderLayers(); changed(); }),
    btn('↑', '奥へ', () => { if (i > 0) { [S.layers[i - 1], S.layers[i]] = [S.layers[i], S.layers[i - 1]]; renderLayers(); changed(); } }),
    btn('↓', '手前へ', () => { if (i < S.layers.length - 1) { [S.layers[i + 1], S.layers[i]] = [S.layers[i], S.layers[i + 1]]; renderLayers(); changed(); } }),
    btn('⧉', '複製', () => { const c = { ...clone(L), id: uid() }; S.layers.splice(i + 1, 0, c); openLayers.add(c.id); renderLayers(); changed(); }),
    btn('✕', '削除', () => { S.layers.splice(i, 1); renderLayers(); changed(); }),
    btn(openLayers.has(L.id) ? '▴' : '▾', '開く・閉じる', () => { openLayers.has(L.id) ? openLayers.delete(L.id) : openLayers.add(L.id); renderLayers(); }),
  ));

  const body = h('div', { className: 'lay-body' });
  if (L.type === 'image') {
    const img = h('img', { className: 'lay-thumb', src: L.src || '' });
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => {
      const f = e.target.files[0]; if (!f) return;
      L.src = await readImage(f); img.src = L.src; changed();
    } });
    body.appendChild(h('div', { className: 'full' }, img, h('label', { className: 'btn sm ghost', style: { marginTop: '6px' } }, '画像を変える', file)));
  } else {
    body.appendChild(h('label', { className: 'full' }, '文字（改行もできます）',
      h('textarea', { rows: 2, maxLength: 200, value: L.text || '', placeholder: '例：初見でAPできた！',
        oninput: e => { L.text = e.target.value; ttl.textContent = layerTitle(L); changed(); } })));
  }
  const sel = (items, val, onch) => {
    const s = h('select', { onchange: e => onch(e.target.value) });
    items.forEach(it => s.appendChild(h('option', { value: it.id, textContent: it.name, selected: it.id === val })));
    return s;
  };
  body.appendChild(h('label', {}, '出す場面', sel(LAYER_PHASES, L.phase, v => upd('phase', v))));
  body.appendChild(h('label', {}, '登場アニメ', sel([{ id: '', name: 'いつもの（アニメ設定と同じ）' }, ...ENTRANCES], L.anim || '', v => upd('anim', v))));

  const grid = h('div', { className: 'grid9' });
  POSITIONS.forEach(p => {
    const b = h('button', { type: 'button', title: p, className: L.pos === p ? 'on' : '' });
    b.onclick = () => { L.pos = p; [...grid.children].forEach(x => x.classList.toggle('on', x === b)); changed(); };
    grid.appendChild(b);
  });
  body.appendChild(h('label', {}, '位置', grid));

  const range = (label, k, min, max, step, unit) => {
    const val = h('b', { textContent: (L[k] ?? 0) + unit });
    return h('label', {}, label, ' ', val, h('input', { type: 'range', min, max, step, value: L[k] ?? 0,
      oninput: e => { L[k] = +e.target.value; val.textContent = e.target.value + unit; changed(); } }));
  };
  body.appendChild(L.type === 'image' ? range('大きさ（画面の幅に対して）', 'size', 3, 100, 1, '%') : range('大きさ', 'size', 16, 200, 2, 'px'));
  body.appendChild(range('横にずらす', 'dx', -50, 50, 0.5, '%'));
  body.appendChild(range('縦にずらす', 'dy', -50, 50, 0.5, '%'));
  if (L.type === 'image') body.appendChild(range('不透明度', 'opacity', 10, 100, 1, '%'));
  else {
    body.appendChild(h('label', {}, '色', h('input', { type: 'color', value: L.color || '#ffffff', oninput: e => upd('color', e.target.value) })));
    const st = h('div', { className: 'mini-chips' });
    const drawSt = () => {
      st.innerHTML = '';
      TEXT_STYLES.forEach(s => st.appendChild(h('button', { type: 'button', textContent: s.name, className: L.style === s.id ? 'on' : '',
        onclick: () => { L.style = s.id; drawSt(); changed(); } })));
    };
    drawSt();
    body.appendChild(h('label', { className: 'full' }, 'スタイル', st));
  }
  const num = (label, k) => h('label', {}, label, h('input', { type: 'number', min: 0, max: 600, step: 0.1, value: L[k] ?? 0,
    oninput: e => { const v = parseFloat(e.target.value); L[k] = isNaN(v) ? 0 : Math.max(0, v); changed(); } }));
  body.appendChild(num('何秒から出す', 'from'));
  body.appendChild(num('何秒まで（0 = 最後まで）', 'to'));
  body.appendChild(h('p', { className: 'note full', style: { margin: 0 }, textContent: '秒数は、えらんだ場面の始まりから数えます（「ずっと」のときは動画の最初から）。' }));
  card.appendChild(body);
  return card;
}
// 画像を読み込んで、大きすぎるものは縮める（保存できる大きさにするため）
function readImage(f) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const s = Math.min(1, 900 / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        res(c.toDataURL('image/png'));
      };
      im.onerror = rej; im.src = r.result;
    };
    r.onerror = rej; r.readAsDataURL(f);
  });
}
$('#addText').onclick = () => {
  const L = newTextLayer({ text: '' });
  S.layers.push(L); openLayers.add(L.id); renderLayers(); changed();
};
$('#addImage').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  const L = { id: uid(), type: 'image', src: await readImage(f), phase: 'all', pos: 'tr', dx: 0, dy: 0, size: 18,
    opacity: 100, from: 0, to: 0, anim: '', hidden: false };
  S.layers.push(L); openLayers.add(L.id); renderLayers(); changed();
  e.target.value = '';
};

// ---- BGM ----
// 曲は最初に全部読み込んで（AudioBuffer）、Web Audio で鳴らす。
// 好きな位置からすぐ・ずれずに鳴らせるので、場面の切り替えで止めたり続きから鳴らしたりしても音がとばない
let bgmBuf = null, bgmName = '', bgmNode = null, bgmNodeAt = 0, bgmNodeOff = 0, bgmTesting = false, bgmPeaks = null;
const BGM_SCENES = [
  { id: 'intro', name: 'タイトル' }, { id: 'play', name: 'プレイ中' },
  { id: 'result', name: '結果' }, { id: 'end', name: '最後' },
];
const BGM_MODES = [
  { id: 'resume', name: '止めて、次は続きから' },
  { id: 'through', name: '流しっぱなし（音だけ消す）' },
];
const bgmOn = p => !!(S.bgmScenes || {})[p];
const bgmDur = () => bgmBuf ? bgmBuf.duration : 0;

function initBgmForm() {
  // 流す場面（いくつでも選べる）
  const box = $('#bgmSceneChips'); box.innerHTML = '';
  BGM_SCENES.forEach(sc => box.appendChild(h('button', { type: 'button', textContent: sc.name, className: bgmOn(sc.id) ? 'on' : '',
    onclick: () => { S.bgmScenes[sc.id] = !bgmOn(sc.id); initBgmForm(); changed(); } })));
  chips($('#bgmModeChips'), BGM_MODES, () => S.bgmMode, v => { S.bgmMode = v; });
  const slider = (id, key, fmtv) => {
    const el = $('#' + id), lab = $('#' + id + 'Val');
    el.value = S[key]; lab.textContent = fmtv(S[key]);
    el.oninput = () => {
      S[key] = +el.value; lab.textContent = fmtv(S[key]);
      if (key === 'bgmVol' && bgmTesting) bgmGain.gain.value = S.bgmVol / 100;
      changed();
    };
  };
  slider('bgmVol', 'bgmVol', v => v + '%');
  slider('gameVol', 'gameVol', v => v + '%');
  slider('bgmFade', 'bgmFade', v => (+v).toFixed(1) + '秒');
  const lp = $('#bgmLoop'); lp.checked = S.bgmLoop;
  lp.onchange = () => { S.bgmLoop = lp.checked; changed(); };
  drawWave();
}

$('#bgmFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  e.target.value = '';
  stopAll();
  $('#bgmName').textContent = '読み込み中… ' + f.name;
  $('#bgmName').classList.add('on');
  let buf;
  try {
    await ensureAudio();
    buf = await actx.decodeAudioData(await f.arrayBuffer());
  } catch (err) {
    removeBgm();
    $('#bgmName').textContent = 'この音楽ファイルは読み込めませんでした（mp3 / wav / m4a などを使ってください）';
    return;
  }
  bgmBuf = buf; bgmName = f.name;
  if (S.bgmStart >= buf.duration) S.bgmStart = 0;
  // 波形用の山の高さ
  const ch = buf.getChannelData(0), n = 640, step = Math.max(1, Math.floor(ch.length / n));
  bgmPeaks = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let j = i * step, e2 = Math.min(ch.length, j + step); j < e2; j += 8) m = Math.max(m, Math.abs(ch[j]));
    bgmPeaks[i] = m;
  }
  $('#bgmName').textContent = `${f.name}（${fmt(buf.duration)}）`;
  $('#bgmTest').hidden = false; $('#bgmRemove').hidden = false; $('#bgmBody').hidden = false;
  drawWave();
  updateSummary();
};
function removeBgm() {
  stopAll();
  bgmBuf = null; bgmPeaks = null; bgmName = '';
  $('#bgmName').textContent = 'まだえらんでいません'; $('#bgmName').classList.remove('on');
  $('#bgmTest').hidden = true; $('#bgmRemove').hidden = true; $('#bgmBody').hidden = true;
  updateSummary();
}
$('#bgmRemove').onclick = () => removeBgm();

// 鳴らす・止める（Web Audio のノードは使い捨てなので、鳴らすたびに作る）
function bgmPlayAt(pos) {
  bgmStopNode();
  const n = actx.createBufferSource();
  n.buffer = bgmBuf;
  n.loop = !!S.bgmLoop;
  n.connect(bgmGain);
  n.start(0, Math.max(0, Math.min(pos, bgmBuf.duration - 0.001)));
  bgmNode = n; bgmNodeAt = actx.currentTime; bgmNodeOff = pos;
}
function bgmStopNode() {
  if (!bgmNode) return;
  try { bgmNode.stop(); } catch (e) { }
  bgmNode.disconnect(); bgmNode = null;
}
// いま鳴っている位置
function bgmNowPos() {
  if (!bgmNode) return null;
  let p = bgmNodeOff + (actx.currentTime - bgmNodeAt);
  const D = bgmDur();
  if (S.bgmLoop && D) p %= D;
  return p;
}

// BGM が流れる長さの合計（波形の上に「使うところ」を示すため）
function bgmUseLen() {
  const tl = timeline();
  return S.bgmMode === 'through' ? tl.total : PHASES.reduce((a, p) => a + (bgmOn(p) ? tl[p] : 0), 0);
}
function drawWave() {
  const c = $('#bgmWave'); if (!c || !bgmBuf) return;
  const x = c.getContext('2d'), W = c.width, H = c.height, D = bgmDur();
  x.clearRect(0, 0, W, H);
  const st = clamp((+S.bgmStart || 0) / D) * W;
  const use = bgmUseLen();
  // 使うところ（くり返しなら折り返して表示）
  x.fillStyle = 'rgba(61,214,200,.18)';
  let remain = use / D * W, from = st, guard = 0;
  while (remain > 0.5 && guard++ < 50) {
    const w = Math.min(remain, W - from);
    x.fillRect(from, 0, w, H);
    remain -= w; from = 0;
    if (!S.bgmLoop) break;
  }
  x.fillStyle = '#9aa2c4';
  const n = bgmPeaks.length;
  for (let i = 0; i < n; i++) {
    const hh = Math.max(1, bgmPeaks[i] * (H - 10));
    x.fillRect(i * W / n, (H - hh) / 2, Math.max(1, W / n - 0.5), hh);
  }
  // 開始位置
  x.fillStyle = '#ff6fa8'; x.fillRect(st - 1.5, 0, 3, H);
  x.beginPath(); x.moveTo(st - 7, 0); x.lineTo(st + 7, 0); x.lineTo(st, 9); x.closePath(); x.fill();
  // 鳴っている位置
  const now = bgmNowPos();
  if (now != null) { x.fillStyle = '#fff'; x.fillRect(now / D * W - 1, 0, 2, H); }
  $('#bgmStartTxt').textContent = `開始位置 ${fmt(S.bgmStart || 0)}`;
  const over = !S.bgmLoop && (+S.bgmStart || 0) + use > D;
  $('#bgmUseTxt').textContent = `使う長さ ${fmt(use)}` + (over ? '（曲が途中で終わります）' : '');
}
// 波形をクリック・ドラッグして開始位置を決める
let waveDrag = false;
const wave = $('#bgmWave');
const setStartFromX = e => {
  const r = wave.getBoundingClientRect();
  S.bgmStart = Math.round(clamp((e.clientX - r.left) / r.width) * bgmDur() * 10) / 10;
  if (bgmTesting) bgmPlayAt(S.bgmStart);
  drawWave(); changed();
};
wave.addEventListener('pointerdown', e => { if (!bgmBuf) return; waveDrag = true; wave.setPointerCapture(e.pointerId); setStartFromX(e); });
wave.addEventListener('pointermove', e => waveDrag && setStartFromX(e));
wave.addEventListener('pointerup', () => { waveDrag = false; });

// 試聴（開始位置から、設定の音量で）
function stopBgmTest() {
  if (!bgmTesting) return;
  bgmTesting = false; bgmStopNode(); $('#bgmTest').textContent = '▶ 試聴'; drawWave();
}
$('#bgmTest').onclick = async () => {
  if (bgmTesting) return stopBgmTest();
  stopAll();
  await ensureAudio();
  bgmGain.gain.cancelScheduledValues(actx.currentTime);
  bgmGain.gain.value = S.bgmVol / 100;
  bgmPlayAt(S.bgmStart || 0);
  bgmTesting = true; $('#bgmTest').textContent = '■ 止める';
  const tick = () => {
    if (!bgmTesting) return;
    drawWave();
    if (!S.bgmLoop && bgmNowPos() >= bgmDur()) return stopBgmTest();
    requestAnimationFrame(tick);
  };
  tick();
};

// 場面と時間から「BGM のどこを・どの音量で鳴らすか」を決める
function bgmState(phase, t, tl) {
  const order = PHASES.filter(p => tl[p] > 0);
  const i = order.indexOf(phase);
  let before = 0, gt = 0;
  for (let k = 0; k < i; k++) { gt += tl[order[k]]; if (bgmOn(order[k])) before += tl[order[k]]; }
  gt += t;
  const on = bgmOn(phase);
  let pos = (S.bgmMode === 'through' ? gt : before + (on ? t : 0)) + (+S.bgmStart || 0);
  let level = 0;
  if (on) {
    // 流す場面の出入りでフェード（となりも流す場面ならフェードしない）
    const fd = Math.max(0.01, +S.bgmFade || 0), dur = tl[phase];
    const prevOn = i > 0 && bgmOn(order[i - 1]);
    const nextOn = i < order.length - 1 && bgmOn(order[i + 1]);
    level = (S.bgmVol / 100) * Math.min(prevOn ? 1 : clamp(t / fd), nextOn ? 1 : clamp((dur - t) / fd));
  }
  let active = S.bgmMode === 'through' || on;
  const D = bgmDur();
  if (D) {
    if (S.bgmLoop) pos %= D;
    else if (pos >= D) { active = false; level = 0; }
  }
  return { pos, level, active };
}
// 毎フレーム呼ぶ：音量を合わせ、位置が0.2秒以上ずれたら鳴らし直す
function syncBgm(phase, t, tl) {
  if (!bgmBuf || !actx) return;
  const st = bgmState(phase, t, tl);
  bgmGain.gain.setTargetAtTime(st.level, actx.currentTime, 0.02);
  if (st.active) {
    const now = bgmNowPos();
    if (now == null || Math.abs(now - st.pos) > 0.2) bgmPlayAt(st.pos);
  } else bgmStopNode();
}
function stopBgm() {
  stopBgmTest();
  bgmStopNode();
  if (bgmGain) { bgmGain.gain.cancelScheduledValues(actx.currentTime); bgmGain.gain.value = 0; }
}

// ---- プリセット ----
const PRESET_KEY = 'prskvm_presets';
function loadPresets() { try { return JSON.parse(localStorage.getItem(PRESET_KEY) || '[]'); } catch (e) { return []; } }
function savePresets(list) {
  try { localStorage.setItem(PRESET_KEY, JSON.stringify(list)); return true; }
  catch (e) { alert('保存できませんでした（画像が大きすぎる可能性があります）。「ファイルに書き出す」なら保存できます。'); return false; }
}
function pickStyle() { return clone(Object.fromEntries(STYLE_KEYS.map(k => [k, S[k]]))); }
function applyStyle(data) {
  if (!data || typeof data !== 'object') return;
  for (const k of STYLE_KEYS) if (k in data) S[k] = clone(data[k]);
  S.sz = { ...DEFAULTS.sz, ...(S.sz || {}) };
  S.bgmScenes = { ...DEFAULTS.bgmScenes, ...(S.bgmScenes || {}) };
  if (!Array.isArray(S.layers)) S.layers = [];
  S.layers.forEach(L => L.id = L.id || uid());
  initForm(); sizeOut();
  loadFont(S.font).then(renderAt);
  changed();
}
function renderPresets() {
  const box = $('#presetList'); box.innerHTML = '';
  const list = loadPresets();
  if (!list.length) box.appendChild(h('p', { className: 'note', textContent: '保存したプリセットはまだありません。' }));
  list.forEach((p, i) => box.appendChild(h('div', { className: 'preset' },
    h('span', {}, p.name, ' ', h('small', { textContent: p.at ? new Date(p.at).toLocaleString('ja-JP') : '' })),
    h('button', { className: 'btn sm', type: 'button', textContent: '読み込む', onclick: () => applyStyle(p.data) }),
    h('button', { className: 'btn sm ghost', type: 'button', textContent: '上書き', onclick: () => { list[i] = { ...p, data: pickStyle(), at: Date.now() }; if (savePresets(list)) renderPresets(); } }),
    h('button', { className: 'icon-btn', type: 'button', textContent: '✕', title: '削除', onclick: () => { list.splice(i, 1); savePresets(list); renderPresets(); } }),
  )));
}
$('#presetSave').onclick = () => {
  const name = $('#presetName').value.trim() || `プリセット ${loadPresets().length + 1}`;
  const list = loadPresets();
  list.push({ name, data: pickStyle(), at: Date.now() });
  if (savePresets(list)) { $('#presetName').value = ''; renderPresets(); }
};
$('#presetExport').onclick = () => {
  const blob = new Blob([JSON.stringify({ app: 'prsk-video-maker', version: 1, data: pickStyle() }, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `prsk-preset-${new Date().toISOString().slice(0, 10)}.json` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
$('#presetImport').onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try { const j = JSON.parse(r.result); applyStyle(j.data || j); }
    catch (err) { alert('読み込めませんでした（プリセットのファイルではないようです）。'); }
  };
  r.readAsText(f); e.target.value = '';
};
$('#presetReset').onclick = () => { if (confirm('見た目・アニメ・追加した文字や画像を、はじめの設定にもどしますか？')) applyStyle(DEFAULTS); };

function changed() {
  savePrefs();
  if (curStep === 5) updateSummary();
  if (bgmBuf) drawWave();
  renderAt();
}

// ---- 出力サイズ ----
function outSize() {
  const w = vid.videoWidth || 1920, h = vid.videoHeight || 1080;
  // 出力の縦横比（元のまま / 横 / 縦）
  const ar = S.aspect === '16:9' ? 16 / 9 : S.aspect === '9:16' ? 9 / 16 : w / h;
  // 短い辺の長さ：元の画質なら元動画の短い辺、それ以外は指定の値
  let short = S.quality === 'source' ? Math.min(w, h) : +S.quality;
  let long = short * Math.max(ar, 1 / ar);
  if (long > 2560) { short *= 2560 / long; long = 2560; }
  const even = x => Math.max(2, Math.round(x / 2) * 2);
  return ar >= 1 ? { W: even(long), H: even(short) } : { W: even(short), H: even(long) };
}
// 出力と元動画の向きがちがうか（映像の入れ方の設定が効くか）
function aspectDiffers() {
  const { W, H } = outSize();
  const w = vid.videoWidth || 1920, h = vid.videoHeight || 1080;
  return Math.abs(W / H - w / h) > 0.02;
}
function sizeOut() {
  const { W, H } = outSize();
  if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
  out.style.aspectRatio = `${W}/${H}`;
  $('#zoomRow').hidden = !aspectDiffers();
}

// ---- プレビュー（場面と時間をえらんで1枚描く） ----
let curPhase = 'play', curT = 0;
$$('#phaseTabs button').forEach(b => b.onclick = () => { stopAll(); showPhase(b.dataset.p); });
function setTab(p) { $$('#phaseTabs button').forEach(b => b.classList.toggle('on', b.dataset.p === p)); }
// プレビュー用の場面の長さ（オフの場面も見本として見られるように）
function phaseDur(p) {
  const tl = timeline();
  return { intro: tl.intro || +S.introSec || 3, play: Math.max(0.1, tl.play), result: tl.result || +S.resultSec || 4, end: tl.end || +S.endSec || 4 }[p];
}
// アニメが終わったあたりの見本の時間
function sampleT(p) {
  const d = phaseDur(p);
  const base = { intro: 1.8, play: Math.min(3, d / 2), result: 2.4, end: 1.8 }[p];
  return clamp(p === 'play' ? base : base / Math.min(1, S.speed), 0, Math.max(0, d - 0.6));
}
function showPhase(p) {
  curPhase = p; setTab(p);
  curT = sampleT(p);
  $('#prevNote').textContent = (p === 'intro' && !S.introOn) ? 'タイトル画面はオフになっています（見本を表示中）'
    : (p === 'result' && !S.resultOn) ? '結果演出はオフになっています（見本を表示中）'
    : (p === 'end' && !(S.subOn || S.likeOn)) ? '最後の画面はオフになっています（見本を表示中）'
    : '設定を変えるとすぐ反映されます。下のバーで場面の中の時間を動かせます';
  renderAt();
}
function updateScrub() {
  const d = phaseDur(curPhase);
  $('#scrub').value = Math.round(curT / d * 1000);
  $('#scrubTxt').textContent = `${curT.toFixed(2)}s / ${d.toFixed(1)}s`;
}
function frameAt(p, t) { return p === 'intro' ? S.start : p === 'play' ? S.start + t : Math.max(S.start, S.end - 0.05); }
// 連続で呼ばれてもシークは1つずつ（間の分はとばす）
let rendering = false, renderAgain = false;
async function renderAt() {
  if (curStep < 3 || running || phaseAnim) return;
  if (rendering) { renderAgain = true; return; }
  rendering = true;
  do {
    renderAgain = false;
    const p = curPhase;
    curT = clamp(curT, 0, phaseDur(p));
    const at = frameAt(p, curT);
    if (Math.abs(vid.currentTime - at) > 0.01) await seek(at);
    if (running || phaseAnim) break;
    renderFrame(octx, out.width, out.height, p, curT, S, vid, timeline());
    updateScrub();
  } while (renderAgain);
  rendering = false;
}
$('#scrub').oninput = e => {
  stopPhaseAnim();
  curT = e.target.value / 1000 * phaseDur(curPhase);
  renderAt();
};

// この場面だけ動かして見る
let phaseAnim = null;
function stopPhaseAnim() {
  if (!phaseAnim) return;
  phaseAnim.stop = true; phaseAnim = null;
  if (curPhase === 'play') vid.pause();
  stopBgm();
  $('#phasePlay').textContent = '▶ この場面';
}
$('#phasePlay').onclick = async () => {
  if (phaseAnim) { stopPhaseAnim(); renderAt(); return; }
  if (running) return;
  const p = curPhase, d = phaseDur(p);
  if (curT >= d - 0.05) curT = 0;
  const tok = { stop: false }; phaseAnim = tok;
  $('#phasePlay').textContent = '■ 止める';
  await ensureAudio(); setGameVol(false);
  if (p === 'play') { await seek(S.start + curT); if (tok.stop) return; await vid.play(); }
  else await seek(frameAt(p, 0));
  let last = performance.now();
  const tick = now => {
    if (tok.stop) return;
    if (p === 'play') curT = vid.currentTime - S.start; else curT += (now - last) / 1000;
    last = now;
    const done = curT >= d;
    if (done) curT = d;
    renderFrame(octx, out.width, out.height, p, curT, S, vid, timeline());
    syncBgm(p, curT, timeline());
    updateScrub();
    if (done) { stopPhaseAnim(); return; }
    nextFrame(tick);
  };
  nextFrame(tick);
};

// ---- 音（再生と録音の両方に流す） ----
// ゲームの音 → gameGain、BGM → bgmGain。どちらもスピーカーと録音先の両方へ
let actx = null, audioDest = null, gameGain = null, bgmGain = null;
async function ensureAudio() {
  if (!actx) {
    actx = new AudioContext();
    audioDest = actx.createMediaStreamDestination();
    gameGain = actx.createGain();
    bgmGain = actx.createGain(); bgmGain.gain.value = 0;
    actx.createMediaElementSource(vid).connect(gameGain);
    for (const g of [gameGain, bgmGain]) { g.connect(actx.destination); g.connect(audioDest); }
  }
  if (actx.state !== 'running') await actx.resume();
}
// 切り抜き画面ではゲームの音をそのまま、仕上げのプレビューや書き出しでは設定の音量に
function setGameVol(full) { if (gameGain) gameGain.gain.value = full ? 1 : (S.gameVol ?? 100) / 100; }

// 次のフレームを呼ぶ。画面の描きかえ（rAF）とタイマーの早いほうで進める
// （ウィンドウが他のアプリに隠れて rAF が止まっても、書き出しが止まらないように）
function nextFrame(cb) {
  let done = false, a = 0, b = 0;
  const go = () => { if (done) return; done = true; cancelAnimationFrame(a); clearTimeout(b); cb(performance.now()); };
  a = requestAnimationFrame(go); b = setTimeout(go, 1000 / 60);
}

// ---- 通し再生（プレビューと書き出しで共通） ----
let running = null;
function stopAll() {
  if (running) running.stop();
  stopPhaseAnim();
  pausTrim();
  stopBgm();
}

// onReady：準備（シーク）が終わって最初の1枚を描いた直後に呼ぶ（ここで録画を始める）
async function runSequence(onFrame, onReady) {
  stopAll();
  await ensureAudio();
  const tl = timeline();
  const token = { stopped: false, stop() { this.stopped = true; } };
  running = token;
  vid.pause();
  setGameVol(false);
  await seek(S.start);
  const order = PHASES.filter(p => tl[p] > 0);
  let idx = 0, phase = order[0], offset = 0;
  renderFrame(octx, out.width, out.height, phase, 0, S, vid, tl);
  if (onReady) onReady();
  if (phase === 'play') await vid.play();
  let phaseStart = performance.now();
  return new Promise(resolve => {
    const finish = ok => { vid.pause(); stopBgm(); if (running === token) running = null; resolve(ok); };
    const next = now => {
      offset += tl[phase]; idx++;
      phase = order[idx]; phaseStart = now;
      if (phase === 'play') vid.play();
    };
    const tick = now => {
      if (token.stopped) return finish(false);
      let t;
      if (phase === 'play') {
        t = vid.currentTime - S.start;
        if (vid.currentTime >= S.end - 0.001 || vid.ended) { vid.pause(); next(now); if (!phase) return finish(true); t = 0; }
      } else {
        t = (now - phaseStart) / 1000;
        if (t >= tl[phase]) { next(now); if (!phase) return finish(true); t = 0; }
      }
      setTab(phase);
      renderFrame(octx, out.width, out.height, phase, Math.max(0, t), S, vid, tl);
      syncBgm(phase, Math.max(0, t), tl);
      onFrame && onFrame(offset + Math.max(0, t), tl.total);
      nextFrame(tick);
    };
    nextFrame(tick);
  });
}

$('#prevPlay').onclick = async () => {
  if (running) { stopAll(); return; }
  if (!timeline().play) return;
  $('#prevPlay').textContent = '■ 止める';
  await runSequence();
  $('#prevPlay').textContent = '▶ 通しで再生';
  showPhase(curPhase);
};

// ---- 書き出し ----
function pickMime() {
  const c = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4d0028,mp4a.40.2',
    'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4',
    'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return c.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}
function updateSummary() {
  const tl = timeline();
  const { W, H } = outSize();
  $('#sumInfo').textContent = `できあがり：${W}×${H} / ${S.fps}fps / 長さ ${fmt(tl.total)}（タイトル ${tl.intro}s・プレイ ${tl.play.toFixed(1)}s・結果 ${tl.result}s・最後 ${tl.end}s）`;
  $('#sumInfo').textContent += bgmBuf ? ` / BGM あり（${BGM_SCENES.filter(s => bgmOn(s.id)).map(s => s.name).join('・') || '流す場面なし'}）` : ' / BGM なし';
  const fast = S.exportMode !== 'realtime' && canFastExport(S.file);
  $('#expNote').textContent = fast
    ? '高速書き出し：動画を再生せずに作るので、ふつうは動画の長さより何倍も早く終わります（パソコンの性能によります）。'
    : (S.exportMode !== 'realtime' ? 'この動画（mp4 / mov 以外）やブラウザでは高速書き出しが使えないため、リアルタイム録画になります。' : '')
      + 'リアルタイム録画は動画の長さぶん時間がかかります（3分の動画なら約3分）。終わるまでこのタブを開いたままにしてください。';
  const m = pickMime();
  $('#fmtInfo').textContent = !m ? 'このブラウザは動画の書き出しに対応していません。Chrome か Edge で開いてください。'
    : m.startsWith('video/mp4') ? '' : 'このブラウザは mp4 で書き出せないため webm になります。mp4 にしたい場合は Chrome / Edge の最新版で開いてください。';
}
function safeName(s) { return s.replace(/[\\/:*?"<>|\n]/g, '').trim().slice(0, 60); }

let lastBlobUrl = null;
// リアルタイム録画（予備の書き出し方）。中止なら null
async function realtimeExport(setProg) {
  const mime = pickMime();
  if (!mime) throw new Error('このブラウザは動画の書き出しに対応していません');
  await ensureAudio();
  await loadFont(S.font);
  const stream = out.captureStream(S.fps);
  audioDest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
  const rec = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: Math.round(out.width * out.height * S.fps * 0.14), // 1080p30 で約8.7Mbps
    audioBitsPerSecond: 192000,
  });
  const chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const stopped = new Promise(r => rec.onstop = r);
  const ok = await runSequence((t, total) => setProg(t, total, 1), () => rec.start(1000));
  await new Promise(r => setTimeout(r, 200));
  rec.stop();
  await stopped;
  stream.getVideoTracks().forEach(t => t.stop());
  if (!ok) return null;
  return { blob: new Blob(chunks, { type: mime.split(';')[0] }), ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' };
}

$('#exportBtn').onclick = async () => {
  stopAll();
  sizeOut();
  $('#exportBtn').disabled = true; $('#cancelExp').hidden = false; $('#dlLink').hidden = true;
  $('#prog').hidden = false; $('#prevPlay').disabled = true; $('#phasePlay').disabled = true;
  const setProg = (t, total, speed, msg) => {
    const p = Math.min(100, t / total * 100);
    $('#progBar').style.width = p + '%';
    $('#progTxt').textContent = msg || `書き出し中… ${Math.floor(p)}%（${fmt(t)} / ${fmt(total)}）${speed > 1.05 ? `　×${speed.toFixed(1)}倍速` : ''}`;
  };
  let res = null, cancelled = false, note = '';
  const t0 = performance.now();
  try {
    if (S.exportMode !== 'realtime' && canFastExport(S.file)) {
      // 高速書き出し。中止できるように running に入れておく
      const token = { stopped: false };
      running = { stop() { token.stopped = true; } };
      try {
        const blob = await fastExport(S.file, setProg, token);
        if (blob) res = { blob, ext: 'mp4' }; else cancelled = true;
      } catch (err) {
        console.warn('高速書き出しに失敗したのでリアルタイムで書き出します', err);
        note = `（高速書き出しが使えなかったため、リアルタイムで書き出しました：${err.message || err}）`;
      } finally { running = null; }
    } else if (S.exportMode !== 'realtime') {
      note = '（この動画の形式では高速書き出しが使えないため、リアルタイムで書き出しました）';
    }
    if (!res && !cancelled) {
      res = await realtimeExport(setProg);
      if (!res) cancelled = true;
    }
  } catch (err) {
    $('#progTxt').textContent = '書き出しに失敗しました：' + (err.message || err);
  }
  $('#exportBtn').disabled = false; $('#cancelExp').hidden = true; $('#prevPlay').disabled = false; $('#phasePlay').disabled = false;
  if (cancelled) { $('#progTxt').textContent = '中止しました'; $('#progBar').style.width = '0'; showPhase(curPhase); return; }
  if (!res) { showPhase(curPhase); return; }
  if (lastBlobUrl) URL.revokeObjectURL(lastBlobUrl);
  lastBlobUrl = URL.createObjectURL(res.blob);
  const r = resOf(S);
  const name = safeName(`${S.song || S.fileName || 'video'}_${diffOf(S).id}${levelText(S)}_${r.label.replace(/\s/g, '')}`) + '.' + res.ext;
  const a = $('#dlLink');
  a.href = lastBlobUrl; a.download = name; a.hidden = false;
  a.textContent = `ダウンロード（${name}・${(res.blob.size / 1048576).toFixed(1)}MB）`;
  $('#progBar').style.width = '100%';
  $('#progTxt').textContent = `できました！（${((performance.now() - t0) / 1000).toFixed(1)}秒）${note}`;
  a.click();
  showPhase(curPhase);
};
$('#cancelExp').onclick = () => stopAll();

// ---- 起動 ----
initForm();
go(1);
loadFont(S.font).then(renderAt);
