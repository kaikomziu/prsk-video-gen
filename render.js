// 動画1フレームぶんの描画（映像＋オーバーレイ）をまとめたファイル
'use strict';

const FONT = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif';

const DIFFS = [
  { id: 'EASY',   c: '#47d16c' },
  { id: 'NORMAL', c: '#3fa7ff' },
  { id: 'HARD',   c: '#ffbe2e' },
  { id: 'EXPERT', c: '#ff4f6d' },
  { id: 'MASTER', c: '#b65cff' },
  { id: 'APPEND', c: '#ff8ad8', c2: '#b88cff' },
];
const RESULTS = [
  { id: 'CLEAR', label: 'CLEAR',       big: 'CLEAR!' },
  { id: 'FC',    label: 'FULL COMBO',  big: 'FULL COMBO!' },
  { id: 'AP',    label: 'ALL PERFECT', big: 'ALL PERFECT!' },
];
const THEMES = [
  { id: 'teal',   name: 'ミント',   a: '#3dd6c8', b: '#7af0e4' },
  { id: 'pink',   name: 'ピンク',   a: '#ff6fa8', b: '#ffb3d1' },
  { id: 'purple', name: 'パープル', a: '#9d7bff', b: '#d0c0ff' },
  { id: 'orange', name: 'オレンジ', a: '#ff9a3d', b: '#ffd29a' },
  { id: 'mono',   name: 'モノクロ', a: '#ffffff', b: '#cfd3e6' },
];

const diffOf = id => DIFFS.find(d => d.id === id) || DIFFS[4];
const resOf = id => RESULTS.find(r => r.id === id) || RESULTS[0];
const themeOf = id => THEMES.find(t => t.id === id) || THEMES[0];

// ---- 小さな計算ヘルパー ----
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const easeOut = x => 1 - Math.pow(1 - clamp(x), 3);
const easeBack = x => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
// 決まった並びの乱数（毎フレーム同じ位置にキラキラを出すため）
function rand(i) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

function font(px, w = 900) { return `${w} ${Math.round(px)}px ${FONT}`; }

// 幅に収まるまで文字を小さくする
function fitFont(ctx, text, maxW, px, w = 900) {
  ctx.font = font(px, w);
  const m = ctx.measureText(text).width;
  if (m > maxW) { px = px * maxW / m; ctx.font = font(px, w); }
  return px;
}

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

// ---- 映像を描く ----
// 映像の入れ方（fit=全体 / mid=少し拡大 / fill=画面いっぱい）。renderFrame で毎回セットする
let curZoom = 'fit';

// 映像を置く四角形
function videoRect(W, H, v) {
  const vw = v.videoWidth || 16, vh = v.videoHeight || 9;
  const fit = Math.min(W / vw, H / vh), cov = Math.max(W / vw, H / vh);
  const s = curZoom === 'fill' ? cov : curZoom === 'mid' ? fit + (cov - fit) * 0.45 : fit;
  const w = vw * s, h = vh * s;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

// ぼかした映像で画面全体を埋める（小さく描いてから引きのばすので軽い）
const blurCanvas = document.createElement('canvas');
const bctx = blurCanvas.getContext('2d');
function drawBlurCover(ctx, W, H, v, strength) {
  const k = Math.max(4, Math.min(24, strength / 2)); // 縮小率（強いほど小さく）
  const bw = Math.max(16, Math.round(W / k)), bh = Math.max(16, Math.round(H / k));
  if (blurCanvas.width !== bw || blurCanvas.height !== bh) { blurCanvas.width = bw; blurCanvas.height = bh; }
  const cov = Math.max(bw / v.videoWidth, bh / v.videoHeight) * 1.1;
  const w = v.videoWidth * cov, h = v.videoHeight * cov;
  bctx.filter = 'blur(2px)';
  bctx.drawImage(v, (bw - w) / 2, (bh - h) / 2, w, h);
  bctx.filter = 'none';
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(blurCanvas, 0, 0, W, H);
  ctx.restore();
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

// 長い曲名は2行に分けて描く（縦画面向け）。使った高さを返す
function drawTitle(ctx, text, cx, cy, maxW, px, u) {
  let lines = [text];
  ctx.font = font(px, 900);
  if (ctx.measureText(text).width > maxW * 1.45 && text.length >= 6) {
    // 真ん中に近い区切り（空白・記号）で分ける。無ければ文字数の半分
    const mid = text.length / 2;
    let cut = -1, best = 1e9;
    for (let i = 1; i < text.length - 1; i++) {
      if (!/[\s・\-~〜／/(（]/.test(text[i]) || Math.abs(i - mid) >= best) continue;
      best = Math.abs(i - mid);
      cut = /[\s(（]/.test(text[i]) ? i : i + 1; // 「・」などは1行目の終わりに残す
    }
    if (cut < 0 || best > text.length / 4) cut = Math.ceil(mid);
    lines = [text.slice(0, cut).trim(), text.slice(cut).trim()];
  }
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

// 難易度のバッジ（例：MASTER 32）
function drawDiffBadge(ctx, cx, cy, S, u, scale = 1, align = 'center') {
  const d = diffOf(S.diff);
  const h = 58 * u * scale;
  ctx.font = font(34 * u * scale, 900);
  const nameW = ctx.measureText(d.id).width;
  ctx.font = font(40 * u * scale, 900);
  const lvW = ctx.measureText(String(S.level)).width;
  const pad = 22 * u * scale, gap = 18 * u * scale;
  const w = pad + nameW + gap + lvW + pad * 1.1;
  const x = align === 'center' ? cx - w / 2 : cx;
  const y = cy - h / 2;
  let fill = d.c;
  if (d.c2) { const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, d.c); g.addColorStop(1, d.c2); fill = g; }
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 16 * u; ctx.shadowOffsetY = 4 * u;
  rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = fill; ctx.fill();
  ctx.restore();
  // レベル数字の白い丸
  const lx = x + pad + nameW + gap * 0.6;
  rr(ctx, lx, y + 6 * u * scale, lvW + gap * 1.1, h - 12 * u * scale, (h - 12 * u * scale) / 2);
  ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill();
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = '#fff'; ctx.font = font(34 * u * scale, 900);
  ctx.fillText(d.id, x + pad, cy + 1 * u);
  ctx.fillStyle = d.c; ctx.font = font(40 * u * scale, 900);
  ctx.fillText(String(S.level), lx + gap * 0.55, cy + 2 * u);
  return w;
}

// 縛りのタグを横に並べる
function drawTags(ctx, tags, x, y, u, align = 'left', size = 26, maxW = 1e9) {
  if (!tags.length) return 0;
  ctx.font = font(size * u, 800);
  const pad = 16 * u, gap = 10 * u, h = size * u * 1.7;
  const ws = tags.map(t => ctx.measureText(t).width + pad * 2);
  let total = ws.reduce((a, b) => a + b, 0) + gap * (tags.length - 1);
  let sc = total > maxW ? maxW / total : 1;
  let cx = align === 'center' ? x - total * sc / 2 : x;
  ctx.save();
  ctx.translate(cx, y); ctx.scale(sc, sc);
  let px = 0;
  tags.forEach((t, i) => {
    const head = t === '縛り' && i === 0; // 先頭の「縛り」ラベルだけ白地で目立たせる
    rr(ctx, px, 0, ws[i], h, h / 2);
    ctx.fillStyle = head ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.14)'; ctx.fill();
    ctx.lineWidth = 2 * u; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
    ctx.fillStyle = head ? '#1a1d33' : '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(t, px + pad, h / 2 + 1 * u);
    px += ws[i] + gap;
  });
  ctx.restore();
  return h;
}

// 結果の文字（CLEAR / FULL COMBO / ALL PERFECT）
function resultFill(ctx, id, x, w, time) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  if (id === 'AP') {
    const cols = ['#ff7ad9', '#ffd36e', '#7dffb2', '#6ed8ff', '#b88cff', '#ff7ad9'];
    const off = (time * 0.35) % 1;
    for (let i = 0; i < cols.length; i++) g.addColorStop(((i / (cols.length - 1)) + off) % 1, cols[i]);
  } else if (id === 'FC') {
    g.addColorStop(0, '#ff8fc8'); g.addColorStop(0.5, '#ffe27a'); g.addColorStop(1, '#ff9f6e');
  } else {
    g.addColorStop(0, '#9ff5ff'); g.addColorStop(1, '#ffffff');
  }
  return g;
}

function drawResultText(ctx, S, cx, cy, u, maxW, size, time, appear = 1) {
  const r = resOf(S.result);
  const px = fitFont(ctx, r.big, maxW, size * u, 900);
  const w = ctx.measureText(r.big).width;
  const sc = 0.4 + 0.6 * easeBack(appear);
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(sc, sc);
  ctx.globalAlpha *= clamp(appear * 3);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = px * 0.16; ctx.strokeStyle = 'rgba(20,12,40,.85)';
  ctx.strokeText(r.big, 0, 0);
  ctx.lineWidth = px * 0.06; ctx.strokeStyle = '#fff';
  ctx.strokeText(r.big, 0, 0);
  ctx.fillStyle = resultFill(ctx, r.id, -w / 2, w, time);
  ctx.fillText(r.big, 0, 0);
  ctx.restore();
}

// キラキラ（結果画面用）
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

// 複数行テキスト（中央ぞろえ）
function drawLines(ctx, text, cx, y, u, size, maxW, color = '#fff', w = 800) {
  const lines = String(text).split('\n').map(s => s.trim()).filter(Boolean).slice(0, 4);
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

// ===== 各場面 =====

function drawIntro(ctx, W, H, u, S, v, t, dur) {
  const th = themeOf(S.theme);
  const out = clamp((t - (dur - 0.45)) / 0.45); // 最後に映像へフェード
  drawVideo(ctx, W, H, v, 0, 0);
  ctx.save();
  ctx.globalAlpha = 1 - out;
  drawVideo(ctx, W, H, v, 18 * u, 0.6);
  // 斜めの帯
  const a = easeOut(t / 0.5);
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.rotate(-0.06);
  ctx.globalAlpha *= 0.9;
  const bandH = 300 * u;
  const g = ctx.createLinearGradient(-W, 0, W, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, th.a + '55'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-W * a, -bandH / 2, W * 2 * a, bandH);
  ctx.fillStyle = th.a;
  ctx.fillRect(-W * a, -bandH / 2 - 6 * u, W * 2 * a, 6 * u);
  ctx.fillRect(-W * a, bandH / 2, W * 2 * a, 6 * u);
  ctx.restore();

  const cx = W / 2, cy = H / 2;
  const a2 = easeOut((t - 0.15) / 0.5);
  ctx.globalAlpha = (1 - out) * a2;
  const song = S.song || '曲名';
  const sy = cy - 40 * u + (1 - a2) * 30 * u;
  const th2 = drawTitle(ctx, song, cx, sy, W * 0.86, 110 * u, u);
  const extraH = Math.max(0, th2 - 130 * u) / 2; // 2行になったぶん下へずらす

  const a3 = easeOut((t - 0.35) / 0.5);
  ctx.globalAlpha = (1 - out) * a3;
  drawDiffBadge(ctx, cx, cy + 80 * u + extraH, S, u, 1.1);
  let y = cy + 150 * u + extraH;
  if (S.shibari.length) { drawTags(ctx, ['縛り', ...S.shibari], cx, y, u, 'center', 28, W * 0.9); y += 70 * u; }
  if (S.introShowResult) {
    drawResultText(ctx, S, cx, cy - 190 * u - extraH, u, W * 0.7, 80, t, clamp((t - 0.5) / 0.6));
  }
  if (S.extraPos === 'intro' && S.extra) {
    ctx.globalAlpha = (1 - out) * easeOut((t - 0.55) / 0.5);
    drawLines(ctx, S.extra, cx, H - 110 * u, u, 38, W * 0.9);
  }
  ctx.restore();
}

function drawHud(ctx, W, H, u, S, t, v) {
  if (W < H) u *= 1.25; // 縦画面はスマホで見るので少し大きめ
  const th = themeOf(S.theme);
  const a = easeOut(t / 0.6);
  // 縦画面で映像の上下にすき間があるときは、パネルとテロップをそのすき間に置く
  const r = v && v.videoWidth ? videoRect(W, H, v) : { x: 0, y: 0, w: W, h: H };
  const ph = 110 * u, tagH = S.shibari.length ? 50 * u : 0;
  const gapTop = r.y > ph + tagH + 50 * u;
  const gapBottom = H - (r.y + r.h) > 110 * u;
  ctx.save();
  ctx.globalAlpha = a;
  const x = 36 * u - (1 - a) * 60 * u;
  const y = gapTop ? r.y - ph - tagH - 30 * u : 30 * u;
  const song = S.song || '曲名';
  ctx.font = font(36 * u, 900);
  const sw = Math.min(ctx.measureText(song).width, W * (W < H ? 0.8 : 0.45));
  // 曲名パネル
  ctx.font = font(26 * u, 900);
  const bw = Math.max(sw, 260 * u) + 48 * u;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 18 * u;
  rr(ctx, x, y, bw, ph, 18 * u); ctx.fillStyle = 'rgba(10,12,26,.72)'; ctx.fill();
  ctx.restore();
  ctx.fillStyle = th.a; rr(ctx, x, y, 8 * u, ph, [18 * u, 0, 0, 18 * u]); ctx.fill();
  fitFont(ctx, song, bw - 48 * u, 36 * u, 900);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(song, x + 26 * u, y + 34 * u);
  drawDiffBadge(ctx, x + 24 * u, y + 78 * u, S, u, 0.6, 'left');
  if (S.shibari.length) drawTags(ctx, S.shibari, x, y + ph + 12 * u, u, 'left', 20, W * (W < H ? 0.85 : 0.5));
  ctx.restore();
}

// プレイ中に出す追加テキスト（テロップ）
function drawTelop(ctx, W, H, u, S, t, v) {
  if (S.extraPos !== 'play' || !S.extra) return;
  const r = v && v.videoWidth ? videoRect(W, H, v) : { x: 0, y: 0, w: W, h: H };
  ctx.save();
  ctx.globalAlpha = easeOut((t - 0.4) / 0.6);
  const line = S.extra.replace(/\n+/g, '　');
  const px = fitFont(ctx, line, W * 0.84, 34 * u, 800);
  const w = ctx.measureText(line).width + 48 * u, h = px * 1.8;
  const below = H - (r.y + r.h) > h + 60 * u; // 映像の下にすき間があればそこへ
  const ty = below ? r.y + r.h + 40 * u : H - h - 28 * u;
  rr(ctx, W / 2 - w / 2, ty, w, h, h / 2);
  ctx.fillStyle = 'rgba(10,12,26,.7)'; ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(line, W / 2, ty + h / 2 + 1 * u);
  ctx.restore();
}

function drawResult(ctx, W, H, u, S, v, t) {
  if (W < H) u *= 1.15; // 縦画面は余白が多いので少し大きく
  const th = themeOf(S.theme);
  const a = easeOut(t / 0.45);
  drawVideo(ctx, W, H, v, 0, 0);
  ctx.save();
  ctx.globalAlpha = a;
  drawVideo(ctx, W, H, v, 16 * u, 0.62);
  ctx.restore();
  // 光の輪
  const cx = W / 2, cy = H / 2 - 60 * u;
  ctx.save();
  const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 560 * u);
  const col = S.result === 'AP' ? '#ffffff' : S.result === 'FC' ? '#ffd36e' : th.a;
  rg.addColorStop(0, col + '55'); rg.addColorStop(1, col + '00');
  ctx.globalAlpha = a; ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  if (S.result !== 'CLEAR') drawSparkles(ctx, W, H, u, t, S.result === 'AP' ? 46 : 28, S.result === 'AP' ? '#ffe6fb' : '#ffe27a');

  drawResultText(ctx, S, cx, cy, u, W * 0.9, 150, t, clamp((t - 0.15) / 0.55));

  const a2 = easeOut((t - 0.6) / 0.5);
  ctx.save();
  ctx.globalAlpha = a2;
  const song = S.song || '曲名';
  const py = cy + 130 * u + (1 - a2) * 20 * u;
  fitFont(ctx, song, W * 0.8, 52 * u, 900);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(song, cx, py);
  drawDiffBadge(ctx, cx, py + 72 * u, S, u, 0.85);
  let y = py + 120 * u;
  if (S.shibari.length) { drawTags(ctx, ['縛り', ...S.shibari], cx, y, u, 'center', 26, W * 0.9); y += 66 * u; }
  ctx.restore();
  if (S.extraPos === 'result' && S.extra) {
    ctx.save();
    ctx.globalAlpha = easeOut((t - 1.0) / 0.5);
    drawLines(ctx, S.extra, cx, Math.min(y + 30 * u, H - 90 * u), u, 38, W * 0.88, th.b);
    ctx.restore();
  }
}

function drawEnd(ctx, W, H, u, S, v, t, dur) {
  const th = themeOf(S.theme);
  drawVideo(ctx, W, H, v, 22 * u, 0.78);
  const cx = W / 2, cy = H / 2;
  // 背景の流れる線
  ctx.save();
  ctx.globalAlpha = 0.18; ctx.strokeStyle = th.a; ctx.lineWidth = 3 * u;
  for (let i = 0; i < 9; i++) {
    const yy = ((i * 140 * u + t * 80 * u) % (H + 200 * u)) - 100 * u;
    ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy - 200 * u); ctx.stroke();
  }
  ctx.restore();

  const fadeOut = clamp((t - (dur - 0.5)) / 0.5);
  ctx.save();
  ctx.globalAlpha = 1 - fadeOut;
  let y = cy - 120 * u;
  if (S.channel) {
    const a0 = easeOut(t / 0.5);
    ctx.save(); ctx.globalAlpha *= a0;
    fitFont(ctx, S.channel, W * 0.8, 40 * u, 800);
    ctx.fillStyle = th.b; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(S.channel, cx, y - 105 * u);
    ctx.restore();
  }
  if (S.subOn) {
    const a1 = clamp((t - 0.1) / 0.5);
    const bob = Math.sin(t * 3) * 6 * u;
    ctx.save();
    ctx.translate(cx, y + bob); ctx.scale(0.5 + 0.5 * easeBack(a1), 0.5 + 0.5 * easeBack(a1));
    ctx.globalAlpha *= clamp(a1 * 3);
    drawLines(ctx, S.subText || 'チャンネル登録お願いします！', 0, 0, u, 76, W * 0.9, '#fff', 900);
    ctx.restore();
    // 登録ボタン（押される動き）
    const a2 = easeOut((t - 0.5) / 0.4);
    const press = (t % 1.6 > 1.2 && t % 1.6 < 1.35) ? 0.93 : 1;
    const bw = 360 * u, bh = 92 * u, by = y + 120 * u;
    ctx.save();
    ctx.globalAlpha *= a2;
    ctx.translate(cx, by + bh / 2); ctx.scale(press, press);
    ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 20 * u;
    rr(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2); ctx.fillStyle = '#ff3b4e'; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = font(40 * u, 900); ctx.fillText('チャンネル登録', 0, 2 * u);
    ctx.restore();
    y = by + bh + 40 * u;
  } else {
    y = cy - 20 * u;
  }
  if (S.likeOn) {
    const a3 = easeOut((t - 0.8) / 0.5);
    ctx.save(); ctx.globalAlpha *= a3;
    drawLines(ctx, S.likeText || '高評価もよろしくね！', cx, y + 30 * u + (1 - a3) * 20 * u, u, 48, W * 0.85, th.b, 900);
    ctx.restore();
  }
  ctx.restore();
  if (fadeOut > 0) { ctx.fillStyle = `rgba(0,0,0,${fadeOut})`; ctx.fillRect(0, 0, W, H); }
}

// 場面と時間を受け取って1枚描く
function renderFrame(ctx, W, H, phase, t, S, v, tl) {
  // 文字の大きさの基準。縦画面は幅1080を基準にする
  const u = H > W ? W / 1080 : Math.min(W / 1920, H / 1080);
  curZoom = S.zoom || 'fit';
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1; ctx.filter = 'none';
  if (phase === 'intro') drawIntro(ctx, W, H, u, S, v, t, tl.intro);
  else if (phase === 'play') {
    drawVideo(ctx, W, H, v);
    // タイトルが無いときは最初に黒からフェードイン
    if (!tl.intro && t < 0.4) { ctx.fillStyle = `rgba(0,0,0,${1 - t / 0.4})`; ctx.fillRect(0, 0, W, H); }
    if (S.hudOn) drawHud(ctx, W, H, u, S, t, v);
    drawTelop(ctx, W, H, u, S, t, v);
  }
  else if (phase === 'result') drawResult(ctx, W, H, u, S, v, t);
  else if (phase === 'end') drawEnd(ctx, W, H, u, S, v, t, tl.end);
  ctx.restore();
}
