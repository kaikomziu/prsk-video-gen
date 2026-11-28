// 高速書き出し：動画を再生せずに1コマずつ取り出して描き、WebCodecs で mp4 にする
// （リアルタイム録画より数倍速い。mp4 / mov のみ対応、それ以外や失敗したときはリアルタイム録画にもどす）
'use strict';

const FAST_LIBS = [
  'https://cdn.jsdelivr.net/npm/mp4box@0.5.2/dist/mp4box.all.min.js',
  'https://cdn.jsdelivr.net/npm/mp4-muxer@5.1.3/build/mp4-muxer.min.js',
];
let fastLibsPromise = null;
function loadFastLibs() {
  if (!fastLibsPromise) {
    fastLibsPromise = Promise.all(FAST_LIBS.map(src => new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('ライブラリを読み込めませんでした'));
      document.head.appendChild(s);
    }))).catch(e => { fastLibsPromise = null; throw e; });
  }
  return fastLibsPromise;
}

// 少しだけ手を離して画面を動かす。setTimeout はウィンドウが裏にあると1秒まで遅らされるので、
// 遅らされない MessageChannel を使う
const yieldChan = new MessageChannel();
const yieldQ = [];
yieldChan.port1.onmessage = () => { const f = yieldQ.shift(); if (f) f(); };
const yieldNow = () => new Promise(r => { yieldQ.push(r); yieldChan.port2.postMessage(0); });

// エンコーダーの待ち行列が減るまで待つ（dequeue イベントで知らせてもらう）
function waitEncoder(enc, max) {
  if (enc.encodeQueueSize <= max) return Promise.resolve();
  if (!('ondequeue' in enc)) return (async () => { while (enc.encodeQueueSize > max) await yieldNow(); })();
  return new Promise(r => {
    const h = () => { if (enc.encodeQueueSize <= max) { enc.removeEventListener('dequeue', h); r(); } };
    enc.addEventListener('dequeue', h);
  });
}

// このブラウザ・このファイルで高速書き出しが使えるか
function canFastExport(file) {
  return !!(window.VideoEncoder && window.VideoDecoder && window.AudioEncoder && window.VideoFrame && window.AudioData && file &&
    (/\.(mp4|m4v|mov)$/i.test(file.name) || /video\/(mp4|quicktime)/.test(file.type)));
}

// ---- 元動画を読む（mp4box で分解） ----
async function demuxVideo(file) {
  const ab = await file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const mp4 = MP4Box.createFile();
    let track = null;
    const samples = [];
    mp4.onError = e => reject(new Error('動画を分解できませんでした: ' + e));
    mp4.onReady = info => {
      track = info.videoTracks[0];
      if (!track) return reject(new Error('映像が見つかりませんでした'));
      mp4.setExtractionOptions(track.id, null, { nbSamples: Infinity });
      mp4.start();
    };
    mp4.onSamples = (id, user, list) => { for (const s of list) samples.push(s); };
    ab.fileStart = 0;
    mp4.appendBuffer(ab);
    mp4.flush();
    if (!track) return reject(new Error('この動画は高速書き出しに対応していません'));
    const trak = mp4.getTrackById(track.id);
    // デコーダーに渡す設定（avcC など）
    let description;
    for (const entry of trak.mdia.minf.stbl.stsd.entries) {
      const box = entry.avcC || entry.hvcC || entry.vpcC || entry.av1C;
      if (box) {
        const stream = new DataStream(undefined, 0, DataStream.BIG_ENDIAN);
        box.write(stream);
        description = new Uint8Array(stream.buffer, 8);
        break;
      }
    }
    // 編集リストのずれ（video 要素の時間に合わせるため）
    let offset = 0;
    try {
      const el = trak.edts && trak.edts.elst && trak.edts.elst.entries.find(e => e.media_time >= 0);
      if (el) offset = el.media_time / track.timescale;
    } catch (e) { }
    // 回転（スマホの縦動画など）
    let rotation = 0;
    if (track.matrix) {
      const a = track.matrix[0] / 65536, b = track.matrix[1] / 65536;
      rotation = (Math.round(Math.atan2(b, a) * 180 / Math.PI / 90) * 90 + 360) % 360;
    }
    resolve({ track, samples, description, offset, rotation });
  });
}

// デコードしたコマを表示順に1つずつ取り出す
class FrameSource {
  constructor(info, startTime, endTime) {
    const { track, samples, description, offset } = info;
    this.offset = offset;
    this.queue = []; this.waiters = []; this.error = null; this.flushed = false;
    const ts = s => s.cts / s.timescale - offset;
    // 開始時間の前の、いちばん近いキーフレームから始める
    let first = 0;
    for (let i = 0; i < samples.length; i++) if (samples[i].is_sync && ts(samples[i]) <= startTime + 1e-3) first = i;
    let last = samples.length - 1;
    for (let i = first; i < samples.length; i++) if (samples[i].dts / samples[i].timescale - offset > endTime + 1) { last = i; break; }
    this.samples = samples; this.i = first; this.last = last;
    this.decoder = new VideoDecoder({
      output: f => { this.queue.push(f); this.wake(); },
      error: e => { this.error = e; this.wake(); },
    });
    this.config = { codec: track.codec, codedWidth: track.video.width, codedHeight: track.video.height, description };
    this.decoder.configure(this.config);
  }
  wake() { const w = this.waiters; this.waiters = []; w.forEach(f => f()); }
  feed() {
    while (this.i <= this.last && this.decoder.decodeQueueSize < 6 && this.queue.length < 12) {
      const s = this.samples[this.i++];
      this.decoder.decode(new EncodedVideoChunk({
        type: s.is_sync ? 'key' : 'delta',
        timestamp: Math.round(1e6 * (s.cts / s.timescale - this.offset)),
        duration: Math.round(1e6 * s.duration / s.timescale),
        data: s.data,
      }));
    }
    if (this.i > this.last && !this.flushing) {
      this.flushing = true;
      this.decoder.flush().then(() => { this.flushed = true; this.wake(); }, e => { this.error = e; this.wake(); });
    }
  }
  async next() {
    for (;;) {
      if (this.error) throw this.error;
      if (this.queue.length) { const f = this.queue.shift(); this.feed(); return f; }
      if (this.flushed) return null;
      this.feed();
      if (this.queue.length) continue;
      await new Promise(r => this.waiters.push(r));
    }
  }
  close() {
    this.queue.forEach(f => f.close()); this.queue = [];
    try { this.decoder.close(); } catch (e) { }
  }
}

// ---- 音：ゲームの音と BGM を、最初から最後まで一気に作る ----
async function renderMixAudio(file, tl, order, locate) {
  const sr = 48000, len = Math.max(1, Math.ceil(tl.total * sr));
  const oc = new OfflineAudioContext(2, len, sr);
  // ゲームの音（音声が無い動画なら飛ばす）
  if (tl.play > 0) {
    try {
      const gameBuf = await oc.decodeAudioData(await file.arrayBuffer());
      const src = oc.createBufferSource(), g = oc.createGain();
      src.buffer = gameBuf; g.gain.value = (S.gameVol ?? 100) / 100;
      src.connect(g).connect(oc.destination);
      src.start(tl.intro, S.start, tl.play);
    } catch (e) { /* 音声なし */ }
  }
  // BGM：場面ごとに鳴らす位置を決め、音量の変化は 10ms ごとのカーブで
  if (bgmBuf) {
    const g = oc.createGain(); g.connect(oc.destination);
    const step = 0.01, n = Math.max(2, Math.ceil(tl.total / step) + 1), curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const { phase, t } = locate(Math.min(i * step, tl.total - 1e-4)); curve[i] = bgmState(phase, t, tl).level; }
    g.gain.setValueCurveAtTime(curve, 0, tl.total);
    let acc = 0;
    for (const p of order) {
      const st = bgmState(p, 0, tl);
      if (st.active && st.pos < bgmBuf.duration) {
        const s = oc.createBufferSource();
        s.buffer = bgmBuf; s.loop = !!S.bgmLoop;
        s.connect(g); s.start(acc, st.pos); s.stop(acc + tl[p]);
      }
      acc += tl[p];
    }
  }
  return oc.startRendering();
}

async function pickVideoCodec(W, H, fps, bitrate) {
  for (const codec of ['avc1.640033', 'avc1.64002A', 'avc1.640028', 'avc1.4D0033', 'avc1.42E033', 'avc1.42E01F']) {
    const cfg = { codec, width: W, height: H, bitrate, framerate: fps, avc: { format: 'avc' }, latencyMode: 'quality' };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch (e) { }
  }
  throw new Error('このブラウザでは H.264 で書き出せません');
}
async function pickAudioCodec() {
  for (const [codec, mux] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
    const cfg = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 };
    try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return { cfg, mux }; } catch (e) { }
  }
  throw new Error('このブラウザでは音を書き出せません');
}

// 本体。onProg(進んだ秒, 全体の秒, 速さ倍率)。token.stopped で中止
async function fastExport(file, onProg, token) {
  await loadFastLibs();
  const tl = timeline();
  const order = PHASES.filter(p => tl[p] > 0);
  const locate = T => {
    let acc = 0;
    for (const p of order) { if (T < acc + tl[p] || p === order[order.length - 1]) return { phase: p, t: Math.max(0, T - acc) }; acc += tl[p]; }
    return { phase: order[0], t: 0 };
  };
  const fps = +S.fps || 30;
  const W = out.width, H = out.height;
  const vcfg = await pickVideoCodec(W, H, fps, Math.round(W * H * fps * 0.14));
  const acfg = await pickAudioCodec();
  await loadFont(S.font);

  const muxer = new Mp4Muxer.Muxer({
    target: new Mp4Muxer.ArrayBufferTarget(),
    video: { codec: 'avc', width: W, height: H, frameRate: fps },
    audio: { codec: acfg.mux, numberOfChannels: 2, sampleRate: 48000 },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });
  let encErr = null;

  // 音を先に作る（速い）
  onProg(0, tl.total, 0, '音を作っています…');
  const mix = await renderMixAudio(file, tl, order, locate);
  if (token.stopped) return null;
  const ae = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: e => encErr = e });
  ae.configure(acfg.cfg);
  const L = mix.getChannelData(0), R = mix.getChannelData(1), CH = 4800;
  for (let off = 0; off < mix.length; off += CH) {
    const n = Math.min(CH, mix.length - off), data = new Float32Array(n * 2);
    data.set(L.subarray(off, off + n), 0); data.set(R.subarray(off, off + n), n);
    const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(off / 48000 * 1e6), data });
    ae.encode(ad); ad.close();
  }
  await ae.flush(); ae.close();
  if (encErr) throw encErr;

  // 映像
  onProg(0, tl.total, 0, '動画を読み込んでいます…');
  const info = await demuxVideo(file);
  if (token.stopped) return null;
  const decCheck = await VideoDecoder.isConfigSupported({ codec: info.track.codec, codedWidth: info.track.video.width, codedHeight: info.track.video.height, description: info.description });
  if (!decCheck.supported) throw new Error('この動画の形式（' + info.track.codec + '）は高速書き出しで読めません');

  // 取り出したコマを描いておく canvas（render.js からは video 要素と同じように見える）
  const src = document.createElement('canvas');
  const sctx = src.getContext('2d');
  const rot = info.rotation;
  const drawSrc = f => {
    const fw = f.displayWidth, fh = f.displayHeight;
    const rw = rot % 180 ? fh : fw, rh = rot % 180 ? fw : fh;
    if (src.width !== rw || src.height !== rh) { src.width = rw; src.height = rh; }
    src.videoWidth = rw; src.videoHeight = rh;
    sctx.save();
    sctx.translate(rw / 2, rh / 2); sctx.rotate(rot * Math.PI / 180);
    sctx.drawImage(f, -fw / 2, -fh / 2, fw, fh);
    sctx.restore();
  };

  const ve = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => encErr = e });
  ve.configure(vcfg);
  const fsrc = new FrameSource(info, S.start, S.end);
  let cur = null, nxt = null;
  try {
    // 開始位置のコマまで進める
    nxt = await fsrc.next();
    while (nxt && nxt.timestamp / 1e6 <= S.start + 1e-3) { if (cur) cur.close(); cur = nxt; nxt = await fsrc.next(); }
    if (!cur) { cur = nxt; nxt = await fsrc.next(); }
    if (!cur) throw new Error('映像のコマを取り出せませんでした');
    drawSrc(cur);

    const N = Math.max(1, Math.round(tl.total * fps));
    const t0 = performance.now();
    for (let k = 0; k < N; k++) {
      if (token.stopped) return null;
      if (encErr) throw encErr;
      const T = k / fps;
      const { phase, t } = locate(T);
      if (phase === 'play') {
        const target = S.start + t;
        let changed = false;
        while (nxt && nxt.timestamp / 1e6 <= target + 1e-4) { cur.close(); cur = nxt; nxt = await fsrc.next(); changed = true; }
        if (changed) drawSrc(cur);
      }
      renderFrame(octx, W, H, phase, t, S, src, tl);
      const vf = new VideoFrame(out, { timestamp: Math.round(T * 1e6), duration: Math.round(1e6 / fps) });
      ve.encode(vf, { keyFrame: k % (fps * 2) === 0 });
      vf.close();
      // エンコードが追いつくまで待つ（メモリを使いすぎないように）
      await waitEncoder(ve, 6);
      if (k % 10 === 0) {
        const el = (performance.now() - t0) / 1000;
        onProg(T, tl.total, el > 0 ? T / el : 0);
        await yieldNow(); // 画面を固まらせない
      }
    }
    await ve.flush();
    if (encErr) throw encErr;
  } finally {
    if (cur) cur.close(); if (nxt) nxt.close();
    fsrc.close();
    try { ve.close(); } catch (e) { }
  }
  muxer.finalize();
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}
