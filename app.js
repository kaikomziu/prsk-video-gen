// 画面の操作・切り抜き・プレビュー・書き出し
'use strict';

const $ = s => document.querySelector(s);
const vid = $('#vid');
const thumbVid = $('#thumbVid');
const out = $('#out');
const octx = out.getContext('2d');
const trimView = $('#trimView');
const tctx = trimView.getContext('2d');

const SHIBARI_PRESETS = ['片手', '親指', '初見', '低速', '高速', 'ミラー', '逆手', '目隠し'];
const EXTRA_POS = [
  { id: 'result', name: '結果画面' },
  { id: 'play', name: 'プレイ中ずっと下に' },
  { id: 'intro', name: 'タイトル画面' },
];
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

// ---- 状態 ----
const S = {
  mode: 'full', url: null, fileName: '', duration: 0, start: 0, end: 0,
  song: '', diff: 'MASTER', level: 30, result: 'AP', shibari: [], customShibari: [],
  subOn: true, subText: 'チャンネル登録お願いします！',
  likeOn: true, likeText: '高評価もよろしくね！', channel: '',
  extra: '', extraPos: 'result',
  introOn: true, introShowResult: false, hudOn: true, resultOn: true,
  introSec: 3, resultSec: 4, endSec: 4, theme: 'teal',
  quality: 'source', fps: 30, aspect: 'source', zoom: 'fit',
};
// 次回も残しておく設定
const KEEP = ['subOn', 'subText', 'likeOn', 'likeText', 'channel', 'extraPos', 'introOn', 'introShowResult',
  'hudOn', 'resultOn', 'introSec', 'resultSec', 'endSec', 'theme', 'quality', 'fps', 'customShibari', 'diff', 'aspect', 'zoom'];
try {
  const saved = JSON.parse(localStorage.getItem('prskvm') || '{}');
  for (const k of KEEP) if (k in saved) S[k] = saved[k];
} catch (e) { /* 読めなくても初期値で動く */ }
function savePrefs() {
  try { const o = {}; for (const k of KEEP) o[k] = S[k]; localStorage.setItem('prskvm', JSON.stringify(o)); } catch (e) { }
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
  document.querySelectorAll('#steps li').forEach(li => {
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
document.querySelectorAll('#modeSeg button').forEach(b => b.onclick = () => {
  S.mode = b.dataset.v;
  document.querySelectorAll('#modeSeg button').forEach(x => x.classList.toggle('on', x === b));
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
  if (drag === 's') { S.start = Math.min(t, S.end - MIN); S.start = Math.max(0, S.start); seekShow(S.start); }
  else if (drag === 'e') { S.end = Math.max(t, S.start + MIN); S.end = Math.min(S.duration, S.end); seekShow(S.end); }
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
function pausTrim() { vid.pause(); cancelAnimationFrame(trimLoop); $('#tPlay').textContent = '▶ 範囲を再生'; }
$('#tPlay').onclick = async () => {
  if (!vid.paused) return pausTrim();
  await ensureAudio();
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
  if (curStep !== 2 || e.target.matches('input,textarea')) return;
  if (e.key === ' ') { e.preventDefault(); $('#tPlay').click(); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault(); pausTrim();
    seekShow(vid.currentTime + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30));
  }
});

// ---- STEP3/4/5: フォーム ----
function chips(el, items, get, set, colorOf) {
  el.innerHTML = '';
  for (const it of items) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = it.name || it.label || it.id;
    if (colorOf) b.style.setProperty('--c', colorOf(it));
    b.classList.toggle('on', get() === it.id);
    b.onclick = () => { set(it.id); chips(el, items, get, set, colorOf); changed(); };
    el.appendChild(b);
  }
}
function renderShibari() {
  const el = $('#shibChips'); el.innerHTML = '';
  const all = [...SHIBARI_PRESETS, ...S.customShibari];
  for (const name of all) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = name;
    b.classList.toggle('on', S.shibari.includes(name));
    b.onclick = () => {
      S.shibari = S.shibari.includes(name) ? S.shibari.filter(x => x !== name) : [...S.shibari, name];
      renderShibari(); changed();
    };
    if (S.customShibari.includes(name)) {
      const x = document.createElement('span'); x.className = 'x'; x.textContent = '×'; x.title = '消す';
      x.onclick = ev => {
        ev.stopPropagation();
        S.customShibari = S.customShibari.filter(v => v !== name);
        S.shibari = S.shibari.filter(v => v !== name);
        renderShibari(); changed();
      };
      b.appendChild(x);
    }
    el.appendChild(b);
  }
}
function addShibari() {
  const v = $('#shibAdd').value.trim();
  if (!v) return;
  if (!SHIBARI_PRESETS.includes(v) && !S.customShibari.includes(v)) S.customShibari.push(v);
  if (!S.shibari.includes(v)) S.shibari.push(v);
  $('#shibAdd').value = '';
  renderShibari(); changed();
}
$('#shibAddBtn').onclick = addShibari;
$('#shibAdd').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addShibari(); } };

function initForm() {
  chips($('#diffChips'), DIFFS, () => S.diff, v => S.diff = v, d => d.c);
  chips($('#resChips'), RESULTS, () => S.result, v => S.result = v,
    r => r.id === 'AP' ? '#ff7ad9' : r.id === 'FC' ? '#ffd36e' : '#6ed8ff');
  chips($('#extraPosChips'), EXTRA_POS, () => S.extraPos, v => S.extraPos = v);
  chips($('#themeChips'), THEMES, () => S.theme, v => S.theme = v, t => t.a);
  chips($('#qualChips'), QUALS, () => S.quality, v => { S.quality = v; sizeOut(); });
  chips($('#fpsChips'), FPSS, () => S.fps, v => S.fps = v);
  chips($('#aspectChips'), ASPECTS, () => S.aspect, v => { S.aspect = v; sizeOut(); });
  chips($('#zoomChips'), ZOOMS, () => S.zoom, v => S.zoom = v);
  renderShibari();

  const bindText = (id, key) => { const el = $('#' + id); el.value = S[key]; el.oninput = () => { S[key] = el.value; changed(); }; };
  const bindCheck = id => { const el = $('#' + id); el.checked = S[id]; el.onchange = () => { S[id] = el.checked; changed(); }; };
  const bindNum = (id, lo, hi) => {
    const el = $('#' + id); el.value = S[id];
    el.oninput = () => { const v = parseFloat(el.value); if (!isNaN(v)) { S[id] = Math.max(lo, Math.min(hi, v)); changed(); } };
  };
  bindText('song', 'song'); bindText('subText', 'subText'); bindText('likeText', 'likeText');
  bindText('channel', 'channel'); bindText('extra', 'extra');
  ['subOn', 'likeOn', 'introOn', 'introShowResult', 'hudOn', 'resultOn'].forEach(bindCheck);
  bindNum('introSec', 1, 10); bindNum('resultSec', 1, 10); bindNum('endSec', 1, 10);
  const lv = $('#level'), lvr = $('#levelR');
  lv.value = lvr.value = S.level;
  lv.oninput = () => { const v = parseInt(lv.value); if (v >= 1 && v <= 40) { S.level = v; lvr.value = v; changed(); } };
  lvr.oninput = () => { S.level = +lvr.value; lv.value = S.level; changed(); };
}

let changeTimer = 0;
function changed() {
  savePrefs();
  if (curStep === 5) updateSummary();
  if (!running) { clearTimeout(changeTimer); changeTimer = setTimeout(() => showPhase(curPhase, true), 30); }
}

// ---- プレビュー ----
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

let curPhase = 'play';
document.querySelectorAll('#phaseTabs button').forEach(b => b.onclick = () => { stopAll(); showPhase(b.dataset.p); });
function setTab(p) { document.querySelectorAll('#phaseTabs button').forEach(b => b.classList.toggle('on', b.dataset.p === p)); }

// 場面ごとの「見本の瞬間」を1枚描く
let phaseFrameAt = null;
async function showPhase(p, quick) {
  curPhase = p; setTab(p);
  const tl = timeline();
  const at = p === 'intro' ? S.start
    : p === 'play' ? S.start + Math.min(3, tl.play / 2)
    : Math.max(S.start, S.end - 0.05);
  if (!quick || phaseFrameAt !== at) { await seek(at); phaseFrameAt = at; }
  if (running) return;
  const sample = { intro: Math.min(1.6, tl.intro ? tl.intro - 0.5 : 1.6), play: 2, result: 2.4, end: 1.6 }[p];
  const tlx = { ...tl, intro: tl.intro || 3, end: tl.end || 4 };
  renderFrame(octx, out.width, out.height, p, sample, S, vid, tlx);
  $('#prevNote').textContent = (p === 'intro' && !S.introOn) ? 'タイトル画面はオフになっています（見本を表示中）'
    : (p === 'result' && !S.resultOn) ? '結果演出はオフになっています（見本を表示中）'
    : (p === 'end' && !(S.subOn || S.likeOn)) ? '最後の画面はオフになっています（見本を表示中）'
    : '設定を変えるとすぐプレビューに反映されます';
}

// ---- 音（再生と録音の両方に流す） ----
let actx = null, audioDest = null;
async function ensureAudio() {
  if (!actx) {
    actx = new AudioContext();
    const src = actx.createMediaElementSource(vid);
    audioDest = actx.createMediaStreamDestination();
    src.connect(actx.destination);
    src.connect(audioDest);
  }
  if (actx.state !== 'running') await actx.resume();
}

// ---- 通し再生（プレビューと書き出しで共通） ----
let running = null;
function stopAll() {
  if (running) running.stop();
  pausTrim();
}

async function runSequence(onFrame) {
  stopAll();
  await ensureAudio();
  const tl = timeline();
  const token = { stopped: false, stop() { this.stopped = true; } };
  running = token;
  vid.pause();
  await seek(S.start);
  const order = ['intro', 'play', 'result', 'end'].filter(p => tl[p] > 0);
  let idx = 0, phase = order[0], phaseStart = performance.now(), offset = 0;
  if (phase === 'play') await vid.play();
  return new Promise(resolve => {
    const finish = ok => { vid.pause(); if (running === token) running = null; resolve(ok); };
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
        if (t >= tl[phase]) { next(now); if (!phase) return finish(true); t = phase === 'play' ? 0 : 0; }
      }
      setTab(phase);
      renderFrame(octx, out.width, out.height, phase, Math.max(0, t), S, vid, tl);
      onFrame && onFrame(offset + Math.max(0, t), tl.total);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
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
  const m = pickMime();
  $('#fmtInfo').textContent = !m ? 'このブラウザは動画の書き出しに対応していません。Chrome か Edge で開いてください。'
    : m.startsWith('video/mp4') ? '' : 'このブラウザは mp4 で書き出せないため webm になります。mp4 にしたい場合は Chrome / Edge の最新版で開いてください。';
}
function safeName(s) { return s.replace(/[\\/:*?"<>|\n]/g, '').trim().slice(0, 60); }

let lastBlobUrl = null;
$('#exportBtn').onclick = async () => {
  const mime = pickMime();
  if (!mime) { updateSummary(); return; }
  sizeOut();
  await ensureAudio();
  const stream = out.captureStream(S.fps);
  audioDest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
  const px = out.width * out.height;
  const rec = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: Math.round(px * S.fps * 0.14), // 1080p30 で約8.7Mbps
    audioBitsPerSecond: 192000,
  });
  const chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const stopped = new Promise(r => rec.onstop = r);

  $('#exportBtn').disabled = true; $('#cancelExp').hidden = false; $('#dlLink').hidden = true;
  $('#prog').hidden = false; $('#prevPlay').disabled = true;
  const setProg = (t, total) => {
    const p = Math.min(100, t / total * 100);
    $('#progBar').style.width = p + '%';
    $('#progTxt').textContent = `書き出し中… ${Math.floor(p)}%（${fmt(t)} / ${fmt(total)}）`;
  };
  // 最初の1枚を描いてから録画を始める
  rec.start(1000);
  const ok = await runSequence(setProg);
  await new Promise(r => setTimeout(r, 200));
  rec.stop();
  await stopped;
  stream.getVideoTracks().forEach(t => t.stop());

  $('#exportBtn').disabled = false; $('#cancelExp').hidden = true; $('#prevPlay').disabled = false;
  if (!ok) { $('#progTxt').textContent = '中止しました'; $('#progBar').style.width = '0'; showPhase(curPhase); return; }
  const blob = new Blob(chunks, { type: mime.split(';')[0] });
  if (lastBlobUrl) URL.revokeObjectURL(lastBlobUrl);
  lastBlobUrl = URL.createObjectURL(blob);
  const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
  const r = resOf(S.result);
  const name = safeName(`${S.song || S.fileName || 'prsk'}_${S.diff}${S.level}_${r.label.replace(' ', '')}`) + '.' + ext;
  const a = $('#dlLink');
  a.href = lastBlobUrl; a.download = name; a.hidden = false;
  a.textContent = `ダウンロード（${name}・${(blob.size / 1048576).toFixed(1)}MB）`;
  $('#progTxt').textContent = 'できました！';
  a.click();
  showPhase(curPhase);
};
$('#cancelExp').onclick = () => stopAll();

// ---- 起動 ----
initForm();
go(1);
document.fonts && document.fonts.load(`900 40px ${FONT}`).then(() => curStep >= 3 && showPhase(curPhase, true));
