// sounds.js v2 — 120種類以上の効果音ライブラリ（Web Audio合成・ファイル不要）
// 12カテゴリ × 10バリエーション = 120種類。音程・長さ・音色を変えて区別しています。
// eFootballだけでなく、料理・旅行・日常・ゲーム・ペットなど何の動画にも使えます。
let _audioCtx = null;
function getAudioCtx() {
  if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (_audioCtx.state === 'suspended') _audioCtx.resume();
  return _audioCtx;
}
function seVolume() {
  const el = document.getElementById('seVolume');
  return el ? parseFloat(el.value) : 0.8;
}
function tone({ freq = 440, freqEnd = null, dur = 0.15, type = 'sine', gain = 0.5, delay = 0, dest = null }) {
  const ctx = getAudioCtx();
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain * seVolume(), t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(dest || ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}
function noiseBurst({ dur = 0.3, gain = 0.4, delay = 0, filterFreq = 1200, dest = null }) {
  const ctx = getAudioCtx();
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filterFreq;
  const g = ctx.createGain(); g.gain.value = gain * seVolume();
  src.connect(f); f.connect(g); g.connect(dest || ctx.destination);
  src.start(t0);
}
// カテゴリごとの鳴らし方。v は 0〜9 のバリエーション番号で音程・長さを変えます。
const CATEGORIES = [
  { id: 'pop', name: 'ポップ', play(v, dest) {
    const f = 700 + v * 90;
    tone({ freq: f, freqEnd: f * 1.6, dur: 0.08 + v * 0.008, type: 'sine', gain: 0.5, dest });
    if (v >= 5) tone({ freq: f * 2, dur: 0.06, type: 'triangle', gain: 0.2, delay: 0.03, dest });
  }},
  { id: 'drum', name: 'ドン・ドラム', play(v, dest) {
    const f = 180 - v * 8;
    tone({ freq: f, freqEnd: 42, dur: 0.3 + v * 0.02, type: 'sine', gain: 0.9, dest });
    noiseBurst({ dur: 0.1 + v * 0.01, gain: 0.25, filterFreq: 300, dest });
    if (v >= 7) tone({ freq: 90, freqEnd: 40, dur: 0.4, type: 'sine', gain: 0.6, delay: 0.05, dest });
  }},
  { id: 'chime', name: 'キラキラ・チャイム', play(v, dest) {
    const base = 1046 + v * 60;
    tone({ freq: base, dur: 0.5, type: 'sine', gain: 0.3, dest });
    tone({ freq: base * 1.25, dur: 0.5, type: 'sine', gain: 0.22, delay: 0.05, dest });
    tone({ freq: base * 1.5, dur: 0.4, type: 'sine', gain: 0.15, delay: 0.1, dest });
  }},
  { id: 'whoosh', name: 'シュッ・風', play(v, dest) {
    noiseBurst({ dur: 0.25 + v * 0.04, gain: 0.3 + v * 0.01, filterFreq: 900 + v * 220, dest });
  }},
  { id: 'cheer', name: '歓声・拍手', play(v, dest) {
    noiseBurst({ dur: 0.6 + v * 0.08, gain: 0.3, filterFreq: 2200 + v * 100, dest });
    tone({ freq: 620 + v * 20, dur: 0.15, type: 'triangle', gain: 0.12, dest });
    if (v >= 4) noiseBurst({ dur: 0.3, gain: 0.2, filterFreq: 3000, delay: 0.2, dest });
  }},
  { id: 'whistle', name: 'ホイッスル・笛', play(v, dest) {
    const f = 2000 + v * 80;
    tone({ freq: f, freqEnd: f + 350, dur: 0.22, type: 'sine', gain: 0.28, dest });
    tone({ freq: f, freqEnd: f + 350, dur: 0.28, type: 'sine', gain: 0.28, delay: 0.28, dest });
  }},
  { id: 'game', name: 'ピコピコ・ゲーム', play(v, dest) {
    const notes = [523, 587, 659, 784, 880, 1046, 1174, 1318, 1396, 1567];
    const f = notes[v % notes.length];
    tone({ freq: f, dur: 0.09, type: 'square', gain: 0.22, dest });
    tone({ freq: f * 1.5, dur: 0.12, type: 'square', gain: 0.18, delay: 0.09, dest });
    if (v >= 6) tone({ freq: f * 2, dur: 0.15, type: 'square', gain: 0.15, delay: 0.18, dest });
  }},
  { id: 'tension', name: 'ドラムロール・緊張', play(v, dest) {
    for (let i = 0; i < 6 + v; i++) noiseBurst({ dur: 0.05, gain: 0.22, filterFreq: 800, delay: i * 0.07, dest });
    tone({ freq: 110, freqEnd: 55, dur: 0.35, type: 'sine', gain: 0.7, delay: (6 + v) * 0.07, dest });
  }},
  { id: 'fanfare', name: 'ファンファーレ', play(v, dest) {
    const base = 392 + v * 12;
    [1, 1.25, 1.5, 2].forEach((m, i) => tone({ freq: base * m, dur: 0.35, type: 'triangle', gain: 0.3, delay: i * 0.12, dest }));
  }},
  { id: 'soft', name: 'ゆっくり・やさしい', play(v, dest) {
    const f = 440 + v * 25;
    tone({ freq: f, dur: 0.6, type: 'sine', gain: 0.25, dest });
    tone({ freq: f * 1.5, dur: 0.6, type: 'sine', gain: 0.15, delay: 0.15, dest });
  }},
  { id: 'impact', name: '衝撃・爆発', play(v, dest) {
    tone({ freq: 220 - v * 10, freqEnd: 30, dur: 0.5, type: 'sawtooth', gain: 0.5, dest });
    noiseBurst({ dur: 0.4 + v * 0.02, gain: 0.4, filterFreq: 500, dest });
  }},
  { id: 'daily', name: '日常・生活', play(v, dest) {
    // ドアのチャイム・電子音・呼び鈴などの近似音
    const f = 880 + v * 40;
    tone({ freq: f, dur: 0.25, type: 'sine', gain: 0.35, dest });
    tone({ freq: f * 0.85, dur: 0.3, type: 'sine', gain: 0.3, delay: 0.25, dest });
  }},
];
// 120種類を生成する
const SE_LIST = [];
CATEGORIES.forEach((cat) => {
  for (let v = 0; v < 10; v++) {
    SE_LIST.push({ id: `${cat.id}${v + 1}`, name: `${cat.name}${v + 1}`, category: cat.name, play: (dest) => cat.play(v, dest) });
  }
});
// 後方互換：v1の名前でも呼べる
const SE = {};
SE_LIST.forEach((s) => { SE[s.id] = (dest) => s.play(dest); });
SE.pop = (dest) => SE.pop1(dest);
SE.don = (dest) => SE.drum1(dest);
SE.whoosh = (dest) => SE.whoosh1(dest);
SE.ding = (dest) => SE.chime1(dest);
SE.whistle = (dest) => SE.whistle1(dest);
SE.cheer = (dest) => SE.cheer1(dest);

function playSE(name, dest) {
  if (SE[name]) SE[name](dest);
  else if (SE_LIST.find((s) => s.id === name)) SE_LIST.find((s) => s.id === name).play(dest);
  else console.warn('unknown SE:', name);
}
window.SE = SE; window.SE_LIST = SE_LIST; window.SE_CATEGORIES = CATEGORIES;
window.playSE = playSE; window.getAudioCtx = getAudioCtx;
