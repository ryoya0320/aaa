// sounds.js — Web Audio で合成する効果音ライブラリ（ファイル不要・著作権フリー）
// すべての音は Oscillator / Noise を使ってその場で作ります。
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
// 個別の効果音。dest を渡すと書き出し用の AudioContext 宛にも送れます。
const SE = {
  pop(dest) { tone({ freq: 900, freqEnd: 1400, dur: 0.09, type: 'sine', gain: 0.5, dest }); },
  don(dest) { tone({ freq: 160, freqEnd: 45, dur: 0.35, type: 'sine', gain: 0.9, dest }); noiseBurst({ dur: 0.12, gain: 0.3, filterFreq: 300, dest }); },
  whoosh(dest) { noiseBurst({ dur: 0.35, gain: 0.35, filterFreq: 1800, dest }); },
  ding(dest) { tone({ freq: 1320, dur: 0.5, type: 'sine', gain: 0.35, dest }); tone({ freq: 1760, dur: 0.5, type: 'sine', gain: 0.25, delay: 0.02, dest }); },
  whistle(dest) { tone({ freq: 2200, freqEnd: 2600, dur: 0.25, type: 'sine', gain: 0.3, dest }); tone({ freq: 2200, freqEnd: 2600, dur: 0.3, type: 'sine', gain: 0.3, delay: 0.3, dest }); },
  cheer(dest) { noiseBurst({ dur: 0.9, gain: 0.35, filterFreq: 2500, dest }); tone({ freq: 660, dur: 0.2, type: 'triangle', gain: 0.15, dest }); },
};
function playSE(name, dest) {
  if (SE[name]) SE[name](dest);
  else console.warn('unknown SE:', name);
}
window.SE = SE; window.playSE = playSE; window.getAudioCtx = getAudioCtx;
