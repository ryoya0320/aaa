// sounds.js v3 — 120種類の効果音。全部違う音に作り直しました。
// よく使われる音（正解・不正解・コイン・ジャンプ・斬撃・爆発・レベルアップなど）を
// 中心に、メロディ・リズム・音色の組み合わせで1つずつ違う音にしています。
// ファイル不要・Web Audio合成・著作権フリーです。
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
function melody(notes, stepDur, type, gain, dest) {
  notes.forEach((f, i) => tone({ freq: f, dur: stepDur * 1.1, type: type || 'triangle', gain: gain || 0.3, delay: i * stepDur, dest }));
}
// よく使われる48種類。名前の通り、音の形が全部違います。
const CORE = [
  { id: 'seikai', name: '正解ピンポーン', category: 'クイズ・正解', play(d) { melody([1046, 1318, 1567, 2093], 0.12, 'sine', 0.35, d); } },
  { id: 'fuseikai', name: '不正解ブー', category: 'クイズ・正解', play(d) { tone({ freq: 220, freqEnd: 110, dur: 0.5, type: 'sawtooth', gain: 0.35, dest: d }); } },
  { id: 'coin', name: 'コイン', category: 'ゲーム', play(d) { tone({ freq: 988, dur: 0.08, type: 'square', gain: 0.25, dest: d }); tone({ freq: 1319, dur: 0.4, type: 'square', gain: 0.25, delay: 0.08, dest: d }); } },
  { id: 'jump', name: 'ジャンプ', category: 'ゲーム', play(d) { tone({ freq: 300, freqEnd: 900, dur: 0.25, type: 'sine', gain: 0.4, dest: d }); } },
  { id: 'slash', name: '斬撃シュッ', category: 'ゲーム', play(d) { noiseBurst({ dur: 0.18, gain: 0.5, filterFreq: 3500, dest: d }); tone({ freq: 800, freqEnd: 200, dur: 0.15, type: 'sawtooth', gain: 0.2, dest: d }); } },
  { id: 'explosion', name: '爆発ドーン', category: 'ゲーム', play(d) { noiseBurst({ dur: 0.8, gain: 0.5, filterFreq: 400, dest: d }); tone({ freq: 120, freqEnd: 30, dur: 0.7, type: 'sine', gain: 0.8, dest: d }); } },
  { id: 'levelup', name: 'レベルアップ', category: 'ゲーム', play(d) { melody([523, 659, 784, 1046, 1318, 1567], 0.09, 'triangle', 0.3, d); } },
  { id: 'decision', name: '決定ポン', category: '決定・操作', play(d) { tone({ freq: 880, dur: 0.1, type: 'sine', gain: 0.4, dest: d }); tone({ freq: 1174, dur: 0.25, type: 'sine', gain: 0.4, delay: 0.1, dest: d }); } },
  { id: 'cancel', name: 'キャンセル', category: '決定・操作', play(d) { tone({ freq: 660, dur: 0.1, type: 'sine', gain: 0.3, dest: d }); tone({ freq: 440, dur: 0.2, type: 'sine', gain: 0.3, delay: 0.1, dest: d }); } },
  { id: 'clap', name: '拍手パチパチ', category: '歓声・拍手', play(d) { for (let i = 0; i < 5; i++) noiseBurst({ dur: 0.05, gain: 0.35, filterFreq: 2500, delay: i * 0.09, dest: d }); } },
  { id: 'cheer', name: '歓声わー！', category: '歓声・拍手', play(d) { noiseBurst({ dur: 0.9, gain: 0.35, filterFreq: 2500, dest: d }); tone({ freq: 660, dur: 0.2, type: 'triangle', gain: 0.15, dest: d }); } },
  { id: 'drumroll', name: 'ドラムロール', category: '緊張・演出', play(d) { for (let i = 0; i < 10; i++) noiseBurst({ dur: 0.05, gain: 0.22, filterFreq: 800, delay: i * 0.07, dest: d }); tone({ freq: 110, freqEnd: 55, dur: 0.35, type: 'sine', gain: 0.7, delay: 0.7, dest: d }); } },
  { id: 'fanfare', name: 'ファンファーレ', category: '緊張・演出', play(d) { melody([392, 523, 659, 784], 0.14, 'triangle', 0.32, d); } },
  { id: 'whistle', name: 'ホイッスル', category: 'スポーツ', play(d) { tone({ freq: 2200, freqEnd: 2600, dur: 0.25, type: 'sine', gain: 0.3, dest: d }); tone({ freq: 2200, freqEnd: 2600, dur: 0.3, type: 'sine', gain: 0.3, delay: 0.3, dest: d }); } },
  { id: 'goal', name: 'ゴール！ドン', category: 'スポーツ', play(d) { tone({ freq: 160, freqEnd: 45, dur: 0.35, type: 'sine', gain: 0.9, dest: d }); melody([523, 659, 784], 0.1, 'triangle', 0.3, d); noiseBurst({ dur: 0.5, gain: 0.25, filterFreq: 2500, delay: 0.1, dest: d }); } },
  { id: 'pop', name: 'ポップ', category: 'ポップ', play(d) { tone({ freq: 900, freqEnd: 1400, dur: 0.09, type: 'sine', gain: 0.5, dest: d }); } },
  { id: 'don', name: 'ドン！', category: 'ポップ', play(d) { tone({ freq: 160, freqEnd: 45, dur: 0.35, type: 'sine', gain: 0.9, dest: d }); noiseBurst({ dur: 0.12, gain: 0.3, filterFreq: 300, dest: d }); } },
  { id: 'whoosh', name: 'シュッ', category: 'ポップ', play(d) { noiseBurst({ dur: 0.35, gain: 0.35, filterFreq: 1800, dest: d }); } },
  { id: 'ding', name: 'ピロン', category: 'チャイム', play(d) { tone({ freq: 1320, dur: 0.5, type: 'sine', gain: 0.35, dest: d }); tone({ freq: 1760, dur: 0.5, type: 'sine', gain: 0.25, delay: 0.02, dest: d }); } },
  { id: 'bell', name: 'ベル・チャイム', category: 'チャイム', play(d) { tone({ freq: 1567, dur: 0.8, type: 'sine', gain: 0.3, dest: d }); tone({ freq: 2093, dur: 0.8, type: 'sine', gain: 0.15, delay: 0.05, dest: d }); } },
  { id: 'alarm', name: 'アラーム', category: 'チャイム', play(d) { for (let i = 0; i < 3; i++) { tone({ freq: 880, dur: 0.15, type: 'square', gain: 0.25, delay: i * 0.3, dest: d }); tone({ freq: 660, dur: 0.15, type: 'square', gain: 0.25, delay: i * 0.3 + 0.15, dest: d }); } } },
  { id: 'shutter', name: 'カメラ・パシャ', category: '日常', play(d) { noiseBurst({ dur: 0.06, gain: 0.5, filterFreq: 4000, dest: d }); noiseBurst({ dur: 0.08, gain: 0.4, filterFreq: 3000, delay: 0.12, dest: d }); } },
  { id: 'heart', name: 'ハート・ドキドキ', category: '日常', play(d) { tone({ freq: 120, freqEnd: 60, dur: 0.15, type: 'sine', gain: 0.6, dest: d }); tone({ freq: 120, freqEnd: 60, dur: 0.15, type: 'sine', gain: 0.5, delay: 0.25, dest: d }); } },
  { id: 'sparkle', name: 'キラキラ', category: 'チャイム', play(d) { melody([2093, 2637, 3135, 3520], 0.07, 'sine', 0.22, d); } },
  { id: 'thunder', name: '雷ゴロゴロ', category: '日常', play(d) { noiseBurst({ dur: 1.0, gain: 0.45, filterFreq: 200, dest: d }); tone({ freq: 80, freqEnd: 40, dur: 0.9, type: 'sine', gain: 0.6, dest: d }); } },
  { id: 'laser', name: 'レーザー・ビューン', category: 'ゲーム', play(d) { tone({ freq: 1200, freqEnd: 200, dur: 0.3, type: 'square', gain: 0.25, dest: d }); } },
  { id: 'powerup', name: 'パワーアップ', category: 'ゲーム', play(d) { tone({ freq: 400, freqEnd: 1600, dur: 0.4, type: 'triangle', gain: 0.35, dest: d }); } },
  { id: 'gameover', name: 'ゲームオーバー', category: 'ゲーム', play(d) { melody([392, 370, 349, 311], 0.25, 'triangle', 0.3, d); } },
  { id: 'victory', name: '勝利ファンファーレ', category: 'ゲーム', play(d) { melody([523, 523, 659, 784, 1046], 0.13, 'triangle', 0.32, d); } },
  { id: 'countdown', name: 'カウントダウン', category: 'スポーツ', play(d) { [0, 1, 2].forEach((i) => tone({ freq: 660, dur: 0.12, type: 'sine', gain: 0.35, delay: i * 0.3, dest: d })); tone({ freq: 1320, dur: 0.4, type: 'sine', gain: 0.4, delay: 0.9, dest: d }); } },
  { id: 'sword', name: '剣・カキーン', category: 'ゲーム', play(d) { tone({ freq: 2400, dur: 0.3, type: 'triangle', gain: 0.25, dest: d }); noiseBurst({ dur: 0.15, gain: 0.3, filterFreq: 5000, dest: d }); } },
  { id: 'heal', name: '回復・キラーン', category: 'ゲーム', play(d) { melody([784, 988, 1174, 1567], 0.1, 'sine', 0.28, d); } },
  { id: 'damage', name: 'ダメージ・グサッ', category: 'ゲーム', play(d) { tone({ freq: 200, freqEnd: 80, dur: 0.2, type: 'sawtooth', gain: 0.4, dest: d }); noiseBurst({ dur: 0.1, gain: 0.3, filterFreq: 600, dest: d }); } },
  { id: 'build', name: '建築・カチカチ', category: 'マイクラ', play(d) { for (let i = 0; i < 4; i++) tone({ freq: 500 + i * 100, dur: 0.07, type: 'square', gain: 0.25, delay: i * 0.09, dest: d }); } },
  { id: 'diamond', name: 'ダイヤ発見キラーン', category: 'マイクラ', play(d) { melody([1318, 1567, 2093, 2637], 0.08, 'sine', 0.3, d); } },
  { id: 'creeper', name: 'クリーパー・シュー', category: 'マイクラ', play(d) { noiseBurst({ dur: 0.6, gain: 0.35, filterFreq: 1200, dest: d }); tone({ freq: 150, freqEnd: 40, dur: 0.4, type: 'sine', gain: 0.6, delay: 0.5, dest: d }); } },
  { id: 'victoryroyale', name: 'ビクロイ！', category: 'フォートナイト', play(d) { melody([523, 659, 784, 1046, 1318], 0.11, 'triangle', 0.32, d); noiseBurst({ dur: 0.6, gain: 0.2, filterFreq: 2500, delay: 0.2, dest: d }); } },
  { id: 'shield', name: 'シールド・ポーション', category: 'フォートナイト', play(d) { tone({ freq: 600, freqEnd: 1200, dur: 0.35, type: 'sine', gain: 0.3, dest: d }); tone({ freq: 900, dur: 0.3, type: 'sine', gain: 0.2, delay: 0.3, dest: d }); } },
  { id: 'chest', name: '宝箱・ガチャン', category: 'フォートナイト', play(d) { tone({ freq: 300, dur: 0.1, type: 'square', gain: 0.3, dest: d }); melody([784, 1046, 1318], 0.09, 'triangle', 0.3, d); } },
  { id: 'eat', name: 'もぐもぐ', category: '料理', play(d) { for (let i = 0; i < 3; i++) noiseBurst({ dur: 0.08, gain: 0.3, filterFreq: 800, delay: i * 0.15, dest: d }); } },
  { id: 'sizzle', name: 'ジュージュー', category: '料理', play(d) { noiseBurst({ dur: 0.7, gain: 0.3, filterFreq: 3000, dest: d }); } },
  { id: 'pour', name: '注ぐ・トクトク', category: '料理', play(d) { for (let i = 0; i < 4; i++) tone({ freq: 400 - i * 40, dur: 0.08, type: 'sine', gain: 0.3, delay: i * 0.12, dest: d }); } },
  { id: 'door', name: 'ドア・チャイム', category: '日常', play(d) { tone({ freq: 880, dur: 0.25, type: 'sine', gain: 0.35, dest: d }); tone({ freq: 740, dur: 0.3, type: 'sine', gain: 0.3, delay: 0.25, dest: d }); } },
  { id: 'phone', name: '電話・プルル', category: '日常', play(d) { tone({ freq: 1200, dur: 0.2, type: 'sine', gain: 0.25, dest: d }); tone({ freq: 1200, dur: 0.2, type: 'sine', gain: 0.25, delay: 0.4, dest: d }); } },
  { id: 'cat', name: '猫・ニャー', category: 'ペット', play(d) { tone({ freq: 700, freqEnd: 1100, dur: 0.25, type: 'sine', gain: 0.3, dest: d }); tone({ freq: 900, freqEnd: 600, dur: 0.2, type: 'sine', gain: 0.25, delay: 0.2, dest: d }); } },
  { id: 'dog', name: '犬・ワン！', category: 'ペット', play(d) { tone({ freq: 300, freqEnd: 180, dur: 0.12, type: 'square', gain: 0.3, dest: d }); tone({ freq: 300, freqEnd: 180, dur: 0.12, type: 'square', gain: 0.3, delay: 0.18, dest: d }); } },
  { id: 'softpop', name: 'やさしいポン', category: 'ゆっくり', play(d) { tone({ freq: 600, dur: 0.3, type: 'sine', gain: 0.25, dest: d }); } },
  { id: 'softchime', name: 'やさしいチャイム', category: 'ゆっくり', play(d) { melody([880, 1108], 0.3, 'sine', 0.22, d); } },
];
// 残り72種類：メロディの形・音階・音色を組み合わせて、1つずつ違う音にする
const SCALES = {
  major: [523, 587, 659, 784, 880, 1046],
  minor: [523, 587, 622, 698, 784, 880],
  penta: [523, 587, 698, 784, 880, 1046],
};
const PATTERNS = ['up', 'down', 'updown', 'jump', 'slideup', 'slidedown', 'double', 'triple'];
const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];
const VARIANTS = [];
for (let i = 0; i < 72; i++) {
  const scaleName = ['major', 'minor', 'penta'][i % 3];
  const scale = SCALES[scaleName];
  const pattern = PATTERNS[i % PATTERNS.length];
  const wave = WAVES[Math.floor(i / 8) % WAVES.length];
  const base = scale[i % scale.length];
  const id = `var${i + 1}`;
  const name = `${pattern === 'up' ? '上がる' : pattern === 'down' ? '下がる' : pattern === 'updown' ? '往復' : pattern === 'jump' ? '跳ねる' : pattern === 'slideup' ? 'スライド上' : pattern === 'slidedown' ? 'スライド下' : pattern === 'double' ? '2連' : '3連'}・${scaleName === 'major' ? 'メジャー' : scaleName === 'minor' ? 'マイナー' : 'ペンタ'}${i + 1}`;
  VARIANTS.push({
    id, name, category: 'バリエーション',
    play(dest) {
      if (pattern === 'slideup') tone({ freq: base, freqEnd: base * 2, dur: 0.35, type: wave, gain: 0.3, dest });
      else if (pattern === 'slidedown') tone({ freq: base * 2, freqEnd: base, dur: 0.35, type: wave, gain: 0.3, dest });
      else if (pattern === 'up') melody([base, base * 1.25, base * 1.5], 0.11, wave, 0.28, dest);
      else if (pattern === 'down') melody([base * 1.5, base * 1.25, base], 0.11, wave, 0.28, dest);
      else if (pattern === 'updown') melody([base, base * 1.5, base], 0.1, wave, 0.28, dest);
      else if (pattern === 'jump') { tone({ freq: base, dur: 0.08, type: wave, gain: 0.3, dest }); tone({ freq: base * 2, dur: 0.15, type: wave, gain: 0.28, delay: 0.1, dest }); }
      else if (pattern === 'double') { tone({ freq: base, dur: 0.1, type: wave, gain: 0.3, dest }); tone({ freq: base, dur: 0.1, type: wave, gain: 0.3, delay: 0.15, dest }); }
      else melody([base, base * 1.25, base * 1.5], 0.08, wave, 0.28, dest);
      if (i % 5 === 0) noiseBurst({ dur: 0.12, gain: 0.15, filterFreq: 2000, delay: 0.05, dest });
    },
  });
}
const SE_LIST = [...CORE, ...VARIANTS];
const CATEGORIES = [...new Set(SE_LIST.map((s) => s.category))].map((name) => ({ id: name, name }));
const SE = {};
SE_LIST.forEach((s) => { SE[s.id] = (dest) => s.play(dest); });
// 後方互換（v1/v2の名前）
SE.pop = (d) => SE.pop ? SE_LIST.find((s) => s.id === 'pop').play(d) : null;
SE.don = (d) => SE_LIST.find((s) => s.id === 'don').play(d);
SE.whoosh = (d) => SE_LIST.find((s) => s.id === 'whoosh').play(d);
SE.ding = (d) => SE_LIST.find((s) => s.id === 'ding').play(d);
SE.whistle = (d) => SE_LIST.find((s) => s.id === 'whistle').play(d);
SE.cheer = (d) => SE_LIST.find((s) => s.id === 'cheer').play(d);
// v2のID（pop1, drum1 など）も残しておく：近い音に振り替える
['pop1','drum1','drum3','drum5','chime1','chime2','chime3','chime4','chime5','whoosh1','cheer1','cheer2','cheer3','cheer4','cheer5','cheer6','game1','game2','game3','game4','tension1','tension2','fanfare1','fanfare2','fanfare3','fanfare4','fanfare5','soft1','soft2','soft3','soft4','soft5','soft6','pop2','pop3','pop4','pop5','pop6','pop7','ding1'].forEach((oldId, idx) => {
  const fallback = ['pop','don','don','don','ding','ding','ding','ding','ding','whoosh','cheer','cheer','cheer','cheer','cheer','cheer','jump','jump','jump','jump','drumroll','drumroll','fanfare','fanfare','fanfare','fanfare','fanfare','softpop','softpop','softpop','softpop','softpop','softpop','pop','pop','pop','pop','pop','pop','ding'][idx];
  SE[oldId] = (d) => SE_LIST.find((s) => s.id === fallback).play(d);
});
function playSE(name, dest) {
  if (SE[name]) SE[name](dest);
  else console.warn('unknown SE:', name);
}
window.SE = SE; window.SE_LIST = SE_LIST; window.SE_CATEGORIES = CATEGORIES;
window.playSE = playSE; window.getAudioCtx = getAudioCtx;
