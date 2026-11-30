// app.js v2 — AI動画編集ソフト本体（ブラウザ完結・外部API不要）
// v2: 効果音120種、テロップ120種、長編モード、ゆっくり実況/ハイライト切替、短編インパクト演出
// 仕組み: 音量(RMS) + 画面の動き(フレーム差分) → 盛り上がり度 → ピークを自動カット
const $ = (id) => document.getElementById(id);
const state = {
  file: null, url: null, duration: 0,
  times: [], audio: [], motion: [], score: [],
  peaks: [], clips: [],
  playing: false, clipIndex: 0, raf: null, clipStartedAt: 0,
  mediaSource: null, exportRecorder: null, exportChunks: [],
  cancelled: false, analyser: null,
};
const video = $('sourceVideo');
const previewCanvas = $('previewCanvas');
const pctx = previewCanvas.getContext('2d');

// ---------- テロップ120種類 ----------
const TELOP_PALETTES = [
  { name: '赤×白', topBg: '#dc2626', topText: '#ffffff', bottomText: '#facc15' },
  { name: '黄×赤', topBg: '#facc15', topText: '#dc2626', bottomText: '#ffffff' },
  { name: '青×白', topBg: '#2563eb', topText: '#ffffff', bottomText: '#fde68a' },
  { name: '緑×白', topBg: '#16a34a', topText: '#ffffff', bottomText: '#fef08a' },
  { name: '紫×黄', topBg: '#7c3aed', topText: '#fde68a', bottomText: '#ffffff' },
  { name: 'ピンク×白', topBg: '#db2777', topText: '#ffffff', bottomText: '#fef9c3' },
  { name: '黒×黄', topBg: '#111827', topText: '#facc15', bottomText: '#ffffff' },
  { name: '白×黒', topBg: '#f9fafb', topText: '#111827', bottomText: '#facc15' },
  { name: 'オレンジ×白', topBg: '#ea580c', topText: '#ffffff', bottomText: '#fef08a' },
  { name: '水色×紺', topBg: '#06b6d4', topText: '#082f49', bottomText: '#ffffff' },
  { name: '金×黒', topBg: '#ca8a04', topText: '#111827', bottomText: '#fde68a' },
  { name: '赤×黄・太字', topBg: '#b91c1c', topText: '#fde047', bottomText: '#ffffff' },
];
const TELOP_STYLES = [];
for (let i = 0; i < 120; i++) {
  const p = TELOP_PALETTES[i % TELOP_PALETTES.length];
  const size = ['大', '特大', '中', '大・太枠', '特大・太枠', '中・太枠', '大', '特大', '中', '大'][Math.floor(i / 12) % 10];
  TELOP_STYLES.push({ id: 'style' + (i + 1), name: `スタイル${i + 1}（${p.name}・${size}）`, topBg: p.topBg, topText: p.topText, bottomText: p.bottomText, big: size.includes('特大'), thick: size.includes('太枠') });
}
function fillTelopStyles() {
  const sel = $('telopStyle'); sel.innerHTML = '';
  TELOP_STYLES.forEach((s, i) => {
    const o = document.createElement('option'); o.value = s.id; o.textContent = s.name;
    if (i === 0) o.selected = true;
    sel.appendChild(o);
  });
}
fillTelopStyles();
$('randomTelopBtn').addEventListener('click', () => {
  const i = Math.floor(Math.random() * TELOP_STYLES.length);
  $('telopStyle').value = TELOP_STYLES[i].id;
  $('playStatus').textContent = `テロップを「${TELOP_STYLES[i].name}」に変えました。プレビューで確認してください。`;
});

// ---------- 効果音ライブラリ（120種）の表示 ----------
function renderSeLibrary() {
  const filter = $('seFilter').value;
  const lib = $('seLibrary'); lib.innerHTML = '';
  const list = (window.SE_LIST || []).filter((s) => !filter || s.category === filter);
  list.forEach((s) => {
    const b = document.createElement('button');
    b.textContent = s.name; b.dataset.se = s.id; b.title = s.category;
    b.addEventListener('click', () => playSE(s.id));
    lib.appendChild(b);
  });
  $('seCount').textContent = `${list.length}種類を表示中（全${(window.SE_LIST || []).length}種類）`;
}
(function fillSeFilter() {
  const sel = $('seFilter');
  (window.SE_CATEGORIES || []).forEach((c) => {
    const o = document.createElement('option'); o.value = c.name; o.textContent = c.name; sel.appendChild(o);
  });
  sel.addEventListener('change', renderSeLibrary);
})();
renderSeLibrary();
$('randomSeBtn').addEventListener('click', () => {
  if (!state.clips.length) { alert('先に自動編集プランを作ってください'); return; }
  state.clips.forEach((c) => { c.se = (window.SE_LIST || [])[Math.floor(Math.random() * (window.SE_LIST || []).length)].id; });
  renderClips();
  $('playStatus').textContent = '各クリップの効果音をランダムに変えました。';
});

// ---------- 1. 動画読み込み ----------
function loadFile(file) {
  if (!file || !file.type.startsWith('video/')) { alert('動画ファイルを選んでください'); return; }
  state.file = file;
  if (state.url) URL.revokeObjectURL(state.url);
  state.url = URL.createObjectURL(file);
  video.src = state.url; video.style.display = 'block';
  video.onloadedmetadata = () => {
    state.duration = video.duration;
    $('videoInfo').textContent = `${file.name} / ${state.duration.toFixed(1)}秒 / ${video.videoWidth}×${video.videoHeight}`;
    $('analyzeBtn').disabled = false;
    $('analyzeStatus').textContent = '分析の準備ができました。「AI分析スタート」を押してください。';
  };
}
$('videoInput').addEventListener('change', (e) => loadFile(e.target.files[0]));
const dz = $('dropZone');
dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
dz.addEventListener('dragleave', () => dz.classList.remove('over'));
dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); loadFile(e.dataTransfer.files[0]); });
$('origVolume').addEventListener('input', (e) => { $('origVolumeVal').textContent = e.target.value; video.volume = parseFloat(e.target.value); });
$('seVolume').addEventListener('input', (e) => { $('seVolumeVal').textContent = e.target.value; });
video.volume = 0.25;

// 形式切替：短編=縦型、長編=横型
function applyFormat() {
  const fmt = $('format').value;
  if (fmt === 'long') { previewCanvas.width = 1280; previewCanvas.height = 720; }
  else { previewCanvas.width = 720; previewCanvas.height = 1280; }
  drawFrame();
}
$('format').addEventListener('change', applyFormat);

// ---------- 2. AI分析：音量 + 動き ----------
// 長い動画の原因：v2までは 0.5秒ごとに全フレームをシークし、音声全体を
// decodeAudioData でメモリに展開していたため、10分超の動画で iPhone の
// メモリ不足になり、タブが再読み込みされて最初の画面に戻っていた。
// v2.1：動画の長さで間引き幅を変え、サンプル数を最大300に制限する。
// 音声は短い動画だけ decode し、長い動画はシーク＋Analyser で少しずつ測る。
function analysisStep() {
  const d = state.duration;
  if (d <= 300) return 0.5;
  if (d <= 900) return 1;
  if (d <= 1800) return 2;
  return 5; // 30分超は5秒間隔
}
async function analyzeAudio(step = 0.5) {
  const buf = await state.file.arrayBuffer();
  const ctx = getAudioCtx();
  const audioBuf = await ctx.decodeAudioData(buf.slice(0));
  const ch = audioBuf.getChannelData(0);
  const sr = audioBuf.sampleRate;
  const n = Math.floor(state.duration / step);
  const out = [];
  for (let i = 0; i < n; i++) {
    if (state.cancelled) throw new Error('cancelled');
    const start = Math.floor(i * step * sr), end = Math.min(ch.length, Math.floor((i + 1) * step * sr));
    let sum = 0, cnt = 0;
    // 長い動画はさらに間引いて計算量を減らす
    const stride = state.duration > 900 ? 16 : 4;
    for (let j = start; j < end; j += stride) { sum += ch[j] * ch[j]; cnt++; }
    out.push(cnt ? Math.sqrt(sum / cnt) : 0);
    if (i % 50 === 0) await new Promise((r) => setTimeout(r, 0)); // 画面を固まらせない
  }
  return out;
}
// 30分動画でも全体をカバーするためのサンプル数。20分超は180に減らして時間を短縮する
function maxAnalysisSamples() { return state.duration > 1200 ? 180 : 240; }
// 長い動画用：シークして少しだけ再生し、Analyser で音量を測る（メモリを食わない）
async function analyzeAudioBySeeking(step) {
  const ctx = getAudioCtx();
  if (!state.analyser) {
    if (!state.mediaSource) state.mediaSource = ctx.createMediaElementSource(video);
    const an = ctx.createAnalyser(); an.fftSize = 2048;
    const g = ctx.createGain(); g.gain.value = 0;
    state.mediaSource.connect(an); an.connect(g); g.connect(ctx.destination);
    state.analyser = an;
  }
  const n = Math.min(maxAnalysisSamples(), Math.floor(state.duration / step));
  // 動きの分析と同じ間隔で測る（30分動画で音声だけ前半しか測らない不具合を修正）
  const realStep = state.duration / Math.max(1, n);
  const out = [];
  const data = new Float32Array(state.analyser.fftSize);
  video.muted = true;
  for (let i = 0; i < n; i++) {
    if (state.cancelled) throw new Error('cancelled');
    await seekTo(i * realStep);
    try { await video.play(); } catch {}
    await new Promise((r) => setTimeout(r, 220));
    state.analyser.getFloatTimeDomainData(data);
    let sum = 0; for (let j = 0; j < data.length; j++) sum += data[j] * data[j];
    out.push(Math.sqrt(sum / data.length));
    video.pause();
    $('analyzeProgress').value = (i / n) * 45;
    if (i % 10 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  video.pause();
  return out;
}
function seekTo(t) {
  return new Promise((res) => {
    const h = () => { video.removeEventListener('seeked', h); res(); };
    video.addEventListener('seeked', h);
    video.currentTime = Math.min(t, Math.max(0, state.duration - 0.05));
    setTimeout(res, 500); // 長い動画では待ち時間を短くする
  });
}
async function analyzeMotion(step = 0.5) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 36;
  const x = c.getContext('2d', { willReadFrequently: true });
  // フレーム数も最大180〜240に制限する（30分動画でも180回シークで済む）
  const n = Math.min(maxAnalysisSamples(), Math.floor(state.duration / step));
  const realStep = state.duration / Math.max(1, n);
  const out = []; let prev = null;
  video.pause();
  for (let i = 0; i < n; i++) {
    if (state.cancelled) throw new Error('cancelled');
    await seekTo(i * realStep);
    x.drawImage(video, 0, 0, 64, 36);
    const d = x.getImageData(0, 0, 64, 36).data;
    if (!prev) { out.push(0); }
    else {
      let diff = 0;
      for (let j = 0; j < d.length; j += 16) diff += Math.abs(d[j] - prev[j]);
      out.push(diff / (d.length / 16) / 255);
    }
    prev = d;
    $('analyzeProgress').value = 50 + (i / n) * 50;
    if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  return { values: out, step: realStep };
}
function normalize(arr) {
  const max = Math.max(...arr, 0.0001);
  return arr.map((v) => Math.min(1, v / max));
}
function findPeaks(score, step = 0.5, minDistSec = 3, topN = 40) {
  const cands = [];
  for (let i = 1; i < score.length - 1; i++) {
    if (score[i] >= score[i - 1] && score[i] >= score[i + 1] && score[i] > 0.25) {
      cands.push({ t: i * step, s: score[i], i });
    }
  }
  cands.sort((a, b) => b.s - a.s);
  const picked = [];
  for (const c of cands) {
    if (picked.every((p) => Math.abs(p.t - c.t) >= minDistSec)) picked.push(c);
    if (picked.length >= topN) break;
  }
  return picked.sort((a, b) => a.t - b.t);
}
const cancelBtn = $('cancelAnalyzeBtn');
if (cancelBtn) cancelBtn.addEventListener('click', () => { state.cancelled = true; $('analyzeStatus').textContent = '中断しています…'; });
$('analyzeBtn').addEventListener('click', async () => {
  if (!state.file) return;
  state.cancelled = false;
  $('analyzeBtn').disabled = true;
  if (cancelBtn) cancelBtn.style.display = 'inline-block';
  const mins = Math.round(state.duration / 60);
  $('analyzeStatus').textContent = state.duration > 600
    ? `分析中… ${mins}分の長い動画なので、間引きして少しずつ調べています。終わるまでこの画面を開いたままにしてください。`
    : '分析中… 音量と動きを調べています（長い動画は少し時間がかかります）。';
  $('analyzeProgress').style.display = 'block'; $('analyzeProgress').value = 5;
  try {
    let step = analysisStep();
    if (Math.floor(state.duration / step) > maxAnalysisSamples()) step = state.duration / maxAnalysisSamples();
    // 音声：長い動画は decode せずシーク方式に。短い動画で decode が失敗してもシーク方式に切り替える
    let audioRaw = null, audioNote = '';
    const useSeeking = state.duration > 600 || (state.file && state.file.size > 150 * 1024 * 1024);
    try {
      audioRaw = useSeeking ? await analyzeAudioBySeeking(step) : await analyzeAudio(step);
    } catch (e) {
      if (e.message === 'cancelled') throw e;
      console.warn('audio decode failed, falling back to seeking', e);
      try { audioRaw = await analyzeAudioBySeeking(step); audioNote = '（音声はシーク方式で代用）'; }
      catch (e2) {
        if (e2.message === 'cancelled') throw e2;
        console.warn('seeking audio failed, motion only', e2);
        audioRaw = null; audioNote = '（音声が読めなかったため、動きだけで分析）';
      }
    }
    $('analyzeProgress').value = 50;
    const motionRes = await analyzeMotion(step);
    const motionRaw = motionRes.values;
    const motionStep = motionRes.step;
    const effStep = motionStep || step;
    const n = Math.min(audioRaw ? audioRaw.length : Infinity, motionRaw.length);
    state.times = Array.from({ length: n }, (_, i) => i * effStep);
    state.audio = audioRaw ? normalize(audioRaw.slice(0, n)) : new Array(n).fill(0);
    state.motion = normalize(motionRaw.slice(0, n));
    state.score = state.audio.map((a, i) => audioRaw ? a * 0.6 + state.motion[i] * 0.4 : state.motion[i]);
    state.score = state.score.map((v, i) => {
      const l = state.score[i - 1] ?? v, r = state.score[i + 1] ?? v;
      return (l + v * 2 + r) / 4;
    });
    state.peaks = findPeaks(state.score, effStep, Math.max(3, effStep * 2), 40);
    drawChart();
    // 万が一タブが再読み込みされても、最後の分析結果を残しておく
    try { localStorage.setItem('ai-editor-last', JSON.stringify({ name: state.file.name, duration: state.duration, peaks: state.peaks })); } catch {}
    $('analyzeStatus').textContent = `分析完了！ 盛り上がりの山を ${state.peaks.length} 個見つけました${audioNote}。次は「自動編集プランを作る」を押してください。`;
    $('autoEditBtn').disabled = false;
  } catch (err) {
    console.error(err);
    if (err.message === 'cancelled') $('analyzeStatus').textContent = '分析を中断しました。もう一度「AI分析スタート」を押せば最初からやり直せます。';
    else $('analyzeStatus').textContent = '分析に失敗しました: ' + err.message + '（音声のない動画や対応していない形式の可能性があります。動画を短く切ってから試すのもおすすめです）';
  } finally {
    $('analyzeProgress').style.display = 'none';
    if (cancelBtn) cancelBtn.style.display = 'none';
    $('analyzeBtn').disabled = false;
    try { video.pause(); } catch {}
  }
});
function drawChart() {
  const c = $('scoreChart'), x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height);
  x.fillStyle = '#111827'; x.fillRect(0, 0, c.width, c.height);
  if (!state.score.length) { x.fillStyle = '#9ca3af'; x.font = '16px sans-serif'; x.fillText('分析するとここにグラフが出ます', 20, 80); return; }
  x.strokeStyle = '#f59e0b'; x.lineWidth = 2; x.beginPath();
  state.score.forEach((s, i) => {
    const px = (i / state.score.length) * c.width, py = c.height - 10 - s * (c.height - 30);
    i === 0 ? x.moveTo(px, py) : x.lineTo(px, py);
  });
  x.stroke();
  state.peaks.forEach((p) => {
    const px = (p.t / state.duration) * c.width, py = c.height - 10 - p.s * (c.height - 30);
    x.fillStyle = '#ef4444'; x.beginPath(); x.arc(px, py, 6, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fff'; x.font = 'bold 12px sans-serif'; x.fillText(Math.round(p.t) + '秒', px - 12, py - 10);
  });
}

// ---------- 3. 自動編集プラン ----------
// ジャンル別テロップ（ゲームは eFootball / フォートナイト / マイクラを想定）
const GENRE_TEMPLATES = {
  general: [
    { top: '🔥 最大の盛り上がり！', bottom: 'ここを見逃すな！', se: 'don' },
    { top: 'この瞬間がすごい！', bottom: 'もう一度見たくなる', se: 'cheer' },
    { top: 'まさかの展開！', bottom: '最後まで見てね', se: 'pop' },
    { top: '決まった！', bottom: 'ナイス！', se: 'seikai' },
    { top: 'ここがポイント', bottom: '注目して見て！', se: 'ding' },
    { top: 'お見事！', bottom: '拍手したくなる', se: 'clap' },
  ],
  game: [
    { top: '決まった！', bottom: 'ナイスプレー！', se: 'levelup' },
    { top: 'まさかの展開！', bottom: 'ここから反撃！', se: 'drumroll' },
    { top: 'すごいプレー！', bottom: 'もう一度見て！', se: 'fanfare' },
    { top: '守りきった！', bottom: 'ナイス守備！', se: 'cheer' },
    { top: 'この動きを見て！', bottom: '抜け出した！', se: 'jump' },
    { top: '逆転劇のはじまり', bottom: '最後まで見てね', se: 'victory' },
  ],
  efootball: [
    { top: 'これぞ勝ち越し弾！', bottom: '3分後の劇的ゴール', se: 'goal' },
    { top: '同点にされた…', bottom: 'ここから反撃！', se: 'drumroll' },
    { top: '決まった！ GOAL！', bottom: 'ナイスプレー！', se: 'fanfare' },
    { top: '神セーブ！', bottom: '守りきった！', se: 'cheer' },
    { top: 'このドリブルを見て！', bottom: '抜け出した！', se: 'slash' },
    { top: '逆転劇のはじまり', bottom: '最後まで見てね', se: 'whistle' },
  ],
  fortnite: [
    { top: 'ビクロイ！', bottom: '最後の1人になった！', se: 'victoryroyale' },
    { top: '建築バトル！', bottom: '壁を張って守れ！', se: 'build' },
    { top: '宝箱発見！', bottom: '何が出るかな？', se: 'chest' },
    { top: 'シールド回復！', bottom: '体力を戻した！', se: 'shield' },
    { top: 'ヘッドショット！', bottom: '決まった！', se: 'slash' },
    { top: 'ストームが来る！', bottom: '急いで逃げて！', se: 'countdown' },
  ],
  minecraft: [
    { top: '建築完成！', bottom: 'すごいお家ができた！', se: 'build' },
    { top: 'ダイヤ発見！', bottom: 'キラキラ光ってる！', se: 'diamond' },
    { top: 'クリーパー！', bottom: '逃げて！', se: 'creeper' },
    { top: '夜が来た…', bottom: 'モンスターに注意！', se: 'thunder' },
    { top: 'レッドストーン発動！', bottom: '仕掛けが動いた！', se: 'powerup' },
    { top: 'エンダードラゴン！', bottom: '最後の戦い！', se: 'explosion' },
  ],
  cooking: [
    { top: 'じゅわ〜っと焼けた！', bottom: '音までおいしい', se: 'sizzle' },
    { top: '切った瞬間が最高！', bottom: '断面を見て！', se: 'ding' },
    { top: '完成！', bottom: 'いただきます！', se: 'fanfare' },
    { top: '隠し味はこれ！', bottom: '真似したくなる', se: 'seikai' },
    { top: 'とろ〜り', bottom: 'たまらない', se: 'softpop' },
    { top: '盛り付けのポイント', bottom: 'ここがコツ', se: 'eat' },
  ],
  travel: [
    { top: '絶景が広がった！', bottom: 'ここはどこでしょう？', se: 'sparkle' },
    { top: 'この景色、すごくない？', bottom: '行ってみたくなる', se: 'cheer' },
    { top: '到着！', bottom: 'ついに来た！', se: 'fanfare' },
    { top: '地元の味を発見', bottom: 'おいしそう！', se: 'eat' },
    { top: '夕日がきれい', bottom: 'しばらく見とれた', se: 'softchime' },
    { top: '次の場所へ', bottom: 'まだまだ続くよ', se: 'whoosh' },
  ],
  daily: [
    { top: '今日のハイライト', bottom: 'こんなことがあったよ', se: 'pop' },
    { top: 'ちょっとした幸せ', bottom: 'ほっこりする', se: 'softpop' },
    { top: 'まさかのハプニング', bottom: '笑っちゃった', se: 'jump' },
    { top: 'お気に入りの瞬間', bottom: '何回も見ちゃう', se: 'ding' },
    { top: '今日もおつかれさま', bottom: '明日もがんばろう', se: 'softchime' },
    { top: '気づいたこと', bottom: 'ためになるよ', se: 'decision' },
  ],
  pet: [
    { top: 'かわいすぎる！', bottom: '見てこの顔！', se: 'cat' },
    { top: 'おもちゃに夢中', bottom: '遊び方が天才', se: 'jump' },
    { top: 'お昼寝タイム', bottom: '癒される〜', se: 'softpop' },
    { top: 'いたずら発見！', bottom: '怒れない…', se: 'dog' },
    { top: 'おやつの時間', bottom: '待てができるかな？', se: 'ding' },
    { top: '今日のベストショット', bottom: '保存したくなる', se: 'shutter' },
  ],
  kids: [
    { top: 'ディノの大冒険！', bottom: 'どうなるかな？', se: 'jump' },
    { top: 'やったー！', bottom: 'みんなで大喜び', se: 'cheer' },
    { top: '困ったな…', bottom: 'どうする？', se: 'drumroll' },
    { top: 'お友だちが来たよ', bottom: 'やさしいね', se: 'softpop' },
    { top: 'ハッピーエンド！', bottom: 'よかったね', se: 'fanfare' },
    { top: '次はどうなる？', bottom: 'お楽しみに！', se: 'coin' },
  ],
};
$('autoEditBtn').addEventListener('click', () => {
  if (!state.peaks.length) { alert('先にAI分析をしてください'); return; }
  const mode = $('editMode').value; // highlight | yukkuri
  const fmt = $('format').value; // short | long
  const target = parseInt($('targetLength').value, 10);
  let clipLen = parseInt($('clipLength').value, 10);
  // ゆっくり実況はクリップを長めに、ハイライトは短めに寄せる
  if (mode === 'yukkuri') clipLen = Math.max(clipLen, 8);
  if (mode === 'highlight' && fmt === 'short') clipLen = Math.min(clipLen, 6);
  if (fmt === 'long') clipLen = Math.max(clipLen, 10);
  const genre = $('genre').value;
  const templates = GENRE_TEMPLATES[genre] || GENRE_TEMPLATES.general;
  const byScore = [...state.peaks].sort((a, b) => b.s - a.s);
  const chosen = [];
  let total = 0;
  for (const p of byScore) {
    if (total + clipLen > target) continue;
    const start = Math.max(0, p.t - clipLen / 3);
    const end = Math.min(state.duration, start + clipLen);
    if (chosen.some((c) => !(end <= c.start || start >= c.end))) continue;
    chosen.push({ start, end, peakTime: p.t, score: p.s });
    total += (end - start);
    if (total >= target) break;
  }
  // 目標秒数に足りないときは、クリップを長くして埋める（短編は最大12秒、長編は最大20秒）
  const maxClipLen = fmt === 'long' ? 20 : (mode === 'yukkuri' ? 15 : 12);
  let totalLen = chosen.reduce((s, c) => s + (c.end - c.start), 0);
  if (totalLen < target * 0.9) {
    chosen.sort((a, b) => a.start - b.start);
    for (const c of chosen) {
      if (totalLen >= target) break;
      const room = Math.min(maxClipLen - (c.end - c.start), target - totalLen);
      if (room <= 0) continue;
      // 前後に広げる（隣のクリップや動画の端とぶつからない範囲で）
      const prevEnd = chosen.filter((x) => x.end <= c.start).reduce((m, x) => Math.max(m, x.end), 0);
      const nextStart = chosen.filter((x) => x.start >= c.end).reduce((m, x) => Math.min(m, x.start), state.duration);
      const expandBack = Math.min(room / 2, c.start - prevEnd);
      const expandFwd = Math.min(room - expandBack, nextStart - c.end);
      c.start -= expandBack; c.end += expandFwd;
      totalLen += expandBack + expandFwd;
    }
  }
  // それでも足りないときは、盛り上がり度の高い順にクリップを追加する
  if (totalLen < target * 0.9 && state.score.length) {
    const step = state.score.length ? state.duration / state.score.length : 0.5;
    const candidates = state.score
      .map((s, i) => ({ t: i * step, s }))
      .sort((a, b) => b.s - a.s);
    for (const cand of candidates) {
      if (totalLen >= target) break;
      const start = Math.max(0, cand.t - clipLen / 3);
      const end = Math.min(state.duration, start + clipLen);
      if (chosen.some((c) => !(end <= c.start + 0.5 || start >= c.end - 0.5))) continue;
      chosen.push({ start, end, peakTime: cand.t, score: cand.s });
      totalLen += (end - start);
    }
  }
  total = totalLen;
  chosen.sort((a, b) => a.start - b.start);
  state.clips = chosen.map((c, idx) => {
    const tpl = templates[idx % templates.length];
    const top = mode === 'highlight' && idx === 0 ? '結論から！ ' + tpl.top : tpl.top;
    const bottom = fmt === 'long' ? `チャプター${idx + 1}・${tpl.bottom}` : tpl.bottom;
    return { ...c, rank: byScore.findIndex((p) => p.t === c.peakTime) + 1, top, bottom, se: tpl.se, chapter: idx + 1 };
  });
  renderClips();
  buildNarration();
  applyFormat();
  // プランを作ったら最初のクリップの場面をプレビューに表示する（黒い画面のままにしない）
  if (state.clips.length) {
    video.currentTime = state.clips[0].start;
    video.addEventListener('seeked', function once() { video.removeEventListener('seeked', once); drawFrame(); });
    setTimeout(drawFrame, 300);
  }
  $('playBtn').disabled = false; $('stopBtn').disabled = false; $('exportBtn').disabled = false;
  const modeName = mode === 'yukkuri' ? 'ゆっくり実況' : 'ハイライト';
  const fmtName = fmt === 'long' ? '長編' : '短編';
  const shortNote = total < target * 0.9 ? `（目標${target}秒に届かず ${total.toFixed(1)}秒です。盛り上がりが少ない動画ではこれ以上伸ばせません）` : '';
  $('playStatus').textContent = `${modeName}・${fmtName}で ${state.clips.length} クリップ / 合計 ${total.toFixed(1)}秒のプランを作りました${shortNote}。プレビューで確認してください。`;
});
function renderClips() {
  const ol = $('clipList'); ol.innerHTML = '';
  state.clips.forEach((c, i) => {
    const li = document.createElement('li');
    li.textContent = `#${i + 1} ${c.start.toFixed(1)}秒〜${c.end.toFixed(1)}秒（ピーク ${c.peakTime.toFixed(1)}秒・盛り上がり ${Math.round(c.score * 100)}）`;
    ol.appendChild(li);
  });
  const ul = $('telopList'); ul.innerHTML = '';
  state.clips.forEach((c, i) => {
    const li = document.createElement('li');
    li.textContent = `#${i + 1} 上「${c.top}」 / 下「${c.bottom}」 / 効果音：${c.se}`;
    li.title = 'クリックで編集';
    li.addEventListener('click', () => {
      const top = prompt('上のテロップ', c.top); if (top !== null) c.top = top;
      const bottom = prompt('下のテロップ', c.bottom); if (bottom !== null) c.bottom = bottom;
      renderClips();
    });
    ul.appendChild(li);
  });
}
function buildNarration() {
  // ナレーション台本には秒数や「何秒あたり」を入れない。動画の内容だけを自然に話す。
  // （クリップ一覧の「32.3秒〜38.3秒」は編集用の目安で、台本には出しません）
  const mode = $('editMode').value;
  const clean = (t) => (t || '').replace(/結論から！\s*/g, '').replace(/チャプター\d+・/g, '').replace(/\d+秒/g, '').replace(/あたり/g, '').trim();
  const lines = state.clips.map((c, i) => {
    const top = clean(c.top), bottom = clean(c.bottom);
    if (mode === 'yukkuri') {
      if (i === 0) return `ゆっくりしていってね。まずは見どころから。${top}。${bottom}`;
      if (i === state.clips.length - 1) return `最後はこちら。${top}。ここまで見てくれてありがとう。チャンネル登録もよろしくね。`;
      return `次はこちら。${top}。ゆっくり見ていこう。`;
    }
    if (i === 0) return `最初から見どころです。${top}。${bottom}`;
    if (i === state.clips.length - 1) return `最後も見逃せません。${top}。チャンネル登録もよろしくね。`;
    return `次も見逃せません。${top}。`;
  });
  $('narrationScript').value = lines.join('\n');
}
function speak(text) {
  if (!$('narrationOn').checked || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    if ($('editMode').value === 'yukkuri') { u.rate = 0.85; u.pitch = 1.25; }
    else { u.rate = 1.25; u.pitch = 1.0; }
    const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.startsWith('ja'));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch (e) { console.warn('TTS failed', e); }
}

// ---------- 4. プレビュー（インパクト演出付き） ----------
// テロップは選択式ではなく、カスタム欄で決めた色・フォント・サイズが優先される。
// プリセットは出発点として、カスタム欄へ色を読み込むだけ。
function currentTelopStyle() {
  const base = TELOP_STYLES.find((s) => s.id === $('telopStyle').value) || TELOP_STYLES[0];
  const val = (id, fallback) => { const el = $(id); return el ? el.value : fallback; };
  return {
    ...base,
    topBg: val('telopTopBg', base.topBg),
    topText: val('telopTopText', base.topText),
    bottomText: val('telopBottomText', base.bottomText),
    outline: val('telopOutline', '#000000'),
    font: val('telopFont', 'sans-serif'),
    sizeScale: (parseFloat(val('telopSize', '100')) || 100) / 100,
    bold: $('telopBold') ? $('telopBold').checked : true,
    shadow: $('telopShadow') ? $('telopShadow').checked : true,
  };
}
function telopFont(sizePx, style) {
  const weight = style.bold ? 'bold' : 'normal';
  return `${weight} ${sizePx}px ${style.font || 'sans-serif'}`;
}
// プリセットの色をカスタム欄に反映する
const applyPresetBtn = $('applyPresetBtn');
if (applyPresetBtn) applyPresetBtn.addEventListener('click', () => {
  const base = TELOP_STYLES.find((s) => s.id === $('telopStyle').value) || TELOP_STYLES[0];
  if ($('telopTopBg')) $('telopTopBg').value = base.topBg;
  if ($('telopTopText')) $('telopTopText').value = base.topText;
  if ($('telopBottomText')) $('telopBottomText').value = base.bottomText;
  $('playStatus').textContent = `「${base.name}」の色をカスタム欄に反映しました。ここから色やフォントを自由に変えられます。`;
  drawFrame();
});
// カスタム欄を変えたらすぐプレビューに反映する
['telopTopBg', 'telopTopText', 'telopBottomText', 'telopOutline', 'telopFont', 'telopSize', 'telopBold', 'telopShadow'].forEach((id) => {
  const el = $(id);
  if (el) el.addEventListener('input', () => {
    if (id === 'telopSize' && $('telopSizeVal')) $('telopSizeVal').textContent = el.value + '%';
    drawFrame();
  });
});
function drawFrame() {
  const W = previewCanvas.width, H = previewCanvas.height;
  const fmt = $('format').value;
  const mode = $('editMode').value;
  const impact = $('impactOn').checked && fmt === 'short' && mode === 'highlight';
  pctx.save();
  pctx.fillStyle = '#000'; pctx.fillRect(0, 0, W, H);
  // インパクト演出：ズーム・揺れ・彩度アップ
  const elapsed = state.playing ? (performance.now() - state.clipStartedAt) / 1000 : 99;
  let scale = 1, dx = 0, dy = 0;
  if (impact && elapsed < 0.6) {
    scale = 1.18 - elapsed * 0.3;
    dx = (Math.random() - 0.5) * 14 * (1 - elapsed / 0.6);
    dy = (Math.random() - 0.5) * 14 * (1 - elapsed / 0.6);
    pctx.filter = 'saturate(1.4) contrast(1.12)';
  } else if (mode === 'yukkuri') {
    scale = 1.02; pctx.filter = 'saturate(1.05)';
  } else {
    pctx.filter = 'saturate(1.15)';
  }
  if (video.readyState >= 2 && video.videoWidth) {
    if (fmt === 'long') {
      // 横型：16:9に合わせて描画
      const srcW = video.videoWidth, srcH = video.videoHeight;
      const scaleH = H / srcH, scaleW = W / srcW, s = Math.max(scaleH, scaleW) * scale;
      const dw = srcW * s, dh = srcH * s;
      pctx.drawImage(video, (W - dw) / 2 + dx, (H - dh) / 2 + dy, dw, dh);
    } else {
      const srcH = video.videoHeight, srcW = srcH * 9 / 16;
      const sx = (video.videoWidth - srcW) / 2;
      const dw = W * scale, dh = H * scale;
      pctx.drawImage(video, sx, 0, srcW, srcH, (W - dw) / 2 + dx, (H - dh) / 2 + dy, dw, dh);
    }
  }
  pctx.filter = 'none';
  pctx.restore();
  const clip = state.clips[state.clipIndex];
  if (!clip) return;
  const style = currentTelopStyle();
  const fontScale = (W / 720) * (style.sizeScale || 1);
  pctx.textAlign = 'center';
  const topH = Math.round(110 * fontScale * (style.big ? 1.15 : 1));
  const topY = Math.round(40 * fontScale);
  pctx.fillStyle = style.topBg;
  pctx.fillRect(0, topY, W, topH);
  pctx.fillStyle = style.topText;
  pctx.font = telopFont(Math.round(52 * fontScale * (style.big ? 1.12 : 1)), style);
  if (style.shadow) { pctx.lineWidth = 6; pctx.strokeStyle = style.outline || '#000'; pctx.strokeText(clip.top, W / 2, topY + topH * 0.68); }
  wrapText(pctx, clip.top, W / 2, topY + topH * 0.68, W - 40, 58 * fontScale);
  // 下テロップ
  const bottomY = H - Math.round(100 * fontScale);
  pctx.font = telopFont(Math.round(44 * fontScale), style);
  if (style.shadow) { pctx.lineWidth = 8; pctx.strokeStyle = style.outline || '#000'; pctx.strokeText(clip.bottom, W / 2, bottomY); }
  pctx.fillStyle = style.bottomText; pctx.fillText(clip.bottom, W / 2, bottomY);
  // インパクト演出：フラッシュ・枠・中央の大文字
  if (impact && elapsed < 0.4) {
    pctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - elapsed / 0.4)})`;
    pctx.fillRect(0, 0, W, H);
    pctx.strokeStyle = elapsed < 0.2 ? '#ef4444' : '#facc15';
    pctx.lineWidth = 18;
    pctx.strokeRect(9, 9, W - 18, H - 18);
    if (elapsed < 0.35) {
      pctx.font = `bold ${Math.round(120 * fontScale)}px sans-serif`;
      pctx.lineWidth = 12; pctx.strokeStyle = '#000';
      const word = state.clipIndex === 0 ? '見て！' : 'ドン！';
      pctx.strokeText(word, W / 2, H / 2);
      pctx.fillStyle = '#facc15'; pctx.fillText(word, W / 2, H / 2);
    }
  } else if (impact) {
    // クリップ中は細い赤枠で引き締める
    pctx.strokeStyle = 'rgba(239,68,68,0.9)'; pctx.lineWidth = 6;
    pctx.strokeRect(3, 3, W - 6, H - 6);
  }
  // 進捗バー
  const total = state.clips.reduce((s, c) => s + (c.end - c.start), 0);
  const done = state.clips.slice(0, state.clipIndex).reduce((s, c) => s + (c.end - c.start), 0) + Math.max(0, video.currentTime - clip.start);
  pctx.fillStyle = '#ef4444'; pctx.fillRect(0, H - 12, (done / Math.max(1, total)) * W, 12);
}
function wrapText(ctx, text, x, y, maxW, lh) {
  if (ctx.measureText(text).width <= maxW) { ctx.fillText(text, x, y); return; }
  const mid = Math.ceil(text.length / 2);
  ctx.fillText(text.slice(0, mid), x, y - lh / 2);
  ctx.fillText(text.slice(mid), x, y + lh / 2);
}
function playClip(i) {
  if (i >= state.clips.length) { stopPlayback('プレビューが終わりました。'); return; }
  state.clipIndex = i;
  state.clipStartedAt = performance.now();
  const clip = state.clips[i];
  playSE(clip.se);
  const lines = $('narrationScript').value.split('\n').filter(Boolean);
  if (lines[i]) speak(lines[i]);
  video.currentTime = clip.start;
  if (state.exporting) { video.muted = true; video.volume = 0; }
  else { video.volume = parseFloat($('origVolume').value); video.muted = false; }
  video.play().catch((e) => console.warn(e));
  $('playStatus').textContent = `再生中：クリップ ${i + 1}/${state.clips.length}（${clip.start.toFixed(1)}〜${clip.end.toFixed(1)}秒）`;
}
function tick() {
  if (!state.playing) return;
  drawFrame();
  const clip = state.clips[state.clipIndex];
  // 再生が止まっていたら再開する（iPhoneでシーク後に止まることがあるため）
  if (clip && video.paused && !video.seeking && state.playing) {
    video.play().catch(() => {});
  }
  if (clip && video.currentTime >= clip.end) playClip(state.clipIndex + 1);
  // クリップを切り替えた後もループを続ける（ここが抜けていてプレビューが止まっていました）
  state.raf = requestAnimationFrame(tick);
}
$('playBtn').addEventListener('click', () => {
  if (!state.clips.length) return;
  state.playing = true;
  playClip(0);
  state.raf = requestAnimationFrame(tick);
});
function stopPlayback(msg) {
  state.playing = false;
  if (state.raf) cancelAnimationFrame(state.raf);
  video.pause();
  try { speechSynthesis.cancel(); } catch {}
  if (msg) $('playStatus').textContent = msg;
}
$('stopBtn').addEventListener('click', () => stopPlayback('停止しました。'));

// ---------- 5. 書き出し（WebM） ----------
$('exportBtn').addEventListener('click', async () => {
  if (!state.clips.length) return;
  if (!window.MediaRecorder) { alert('このブラウザは書き出しに対応していません（Chrome / Edge を使ってください）'); return; }
  $('exportBtn').disabled = true;
  $('playStatus').textContent = '書き出し中… プレビューと同じ流れで録画します。終わるまでこのタブを開いたままにしてください。';
  try {
    const canvasStream = previewCanvas.captureStream(30);
    const ctx = getAudioCtx();
    const dest = ctx.createMediaStreamDestination();
    if (!state.mediaSource) {
      state.mediaSource = ctx.createMediaElementSource(video);
      const g = ctx.createGain(); g.gain.value = parseFloat($('origVolume').value);
      state.mediaSource.connect(g); g.connect(dest); g.connect(ctx.destination);
      state._exportGain = g;
    } else if (state._exportGain) state._exportGain.gain.value = parseFloat($('origVolume').value);
    else {
      // 長い動画の分析で mediaSource を先に作っていた場合：書き出し用にもつなぎ直す
      const g = ctx.createGain(); g.gain.value = parseFloat($('origVolume').value);
      state.mediaSource.connect(g); g.connect(dest); g.connect(ctx.destination);
      state._exportGain = g;
    }
    video.muted = true;
    const origPlaySE = window.playSE;
    window.playSE = (name) => origPlaySE(name, dest);
    const combined = new MediaStream([...canvasStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(combined, { mimeType: 'video/webm', videoBitsPerSecond: 5_000_000 });
    state.exportChunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) state.exportChunks.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });
    rec.start(200);
    state.exporting = true;
    state.playing = true; playClip(0); state.raf = requestAnimationFrame(tick);
    const watch = setInterval(() => {
      if (!state.playing) { clearInterval(watch); if (rec.state !== 'inactive') rec.stop(); }
    }, 300);
    await done;
    state.exporting = false;
    window.playSE = origPlaySE;
    const blob = new Blob(state.exportChunks, { type: 'video/webm' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = $('format').value === 'long' ? 'ai-long-1280x720.webm' : 'ai-short-720x1280.webm';
    a.click();
    $('playStatus').textContent = `書き出し完了！ ${a.download} をダウンロードしました（${(blob.size / 1024 / 1024).toFixed(1)}MB）。`;
  } catch (err) {
    console.error(err);
    $('playStatus').textContent = '書き出しに失敗しました: ' + err.message;
  } finally {
    $('exportBtn').disabled = false;
  }
});
