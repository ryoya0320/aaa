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
async function analyzeAudio(step = 0.5) {
  const buf = await state.file.arrayBuffer();
  const ctx = getAudioCtx();
  const audioBuf = await ctx.decodeAudioData(buf.slice(0));
  const ch = audioBuf.getChannelData(0);
  const sr = audioBuf.sampleRate;
  const n = Math.floor(state.duration / step);
  const out = [];
  for (let i = 0; i < n; i++) {
    const start = Math.floor(i * step * sr), end = Math.min(ch.length, Math.floor((i + 1) * step * sr));
    let sum = 0, cnt = 0;
    for (let j = start; j < end; j += 4) { sum += ch[j] * ch[j]; cnt++; }
    out.push(cnt ? Math.sqrt(sum / cnt) : 0);
  }
  return out;
}
function seekTo(t) {
  return new Promise((res) => {
    const h = () => { video.removeEventListener('seeked', h); res(); };
    video.addEventListener('seeked', h);
    video.currentTime = Math.min(t, Math.max(0, state.duration - 0.05));
    setTimeout(res, 800);
  });
}
async function analyzeMotion(step = 0.5) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 36;
  const x = c.getContext('2d', { willReadFrequently: true });
  const n = Math.floor(state.duration / step);
  const out = []; let prev = null;
  video.pause();
  for (let i = 0; i < n; i++) {
    await seekTo(i * step);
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
  }
  return out;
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
$('analyzeBtn').addEventListener('click', async () => {
  if (!state.file) return;
  $('analyzeBtn').disabled = true;
  $('analyzeStatus').textContent = '分析中… 音量と動きを調べています（長い動画は少し時間がかかります）。';
  $('analyzeProgress').style.display = 'block'; $('analyzeProgress').value = 5;
  try {
    const step = 0.5;
    const audioRaw = await analyzeAudio(step);
    $('analyzeProgress').value = 50;
    const motionRaw = await analyzeMotion(step);
    const n = Math.min(audioRaw.length, motionRaw.length);
    state.times = Array.from({ length: n }, (_, i) => i * step);
    state.audio = normalize(audioRaw.slice(0, n));
    state.motion = normalize(motionRaw.slice(0, n));
    state.score = state.audio.map((a, i) => a * 0.6 + state.motion[i] * 0.4);
    state.score = state.score.map((v, i) => {
      const l = state.score[i - 1] ?? v, r = state.score[i + 1] ?? v;
      return (l + v * 2 + r) / 4;
    });
    state.peaks = findPeaks(state.score, step, 3, 40);
    drawChart();
    $('analyzeStatus').textContent = `分析完了！ 盛り上がりの山を ${state.peaks.length} 個見つけました。次は「自動編集プランを作る」を押してください。`;
    $('autoEditBtn').disabled = false;
  } catch (err) {
    console.error(err);
    $('analyzeStatus').textContent = '分析に失敗しました: ' + err.message + '（音声のない動画や対応していない形式の可能性があります）';
  } finally {
    $('analyzeProgress').style.display = 'none';
    $('analyzeBtn').disabled = false;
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
// ジャンル別テロップ（eFootball以外にも対応）
const GENRE_TEMPLATES = {
  general: [
    { top: '🔥 最大の盛り上がり！', bottom: 'ここを見逃すな！', se: 'drum1' },
    { top: 'この瞬間がすごい！', bottom: 'もう一度見たくなる', se: 'cheer1' },
    { top: 'まさかの展開！', bottom: '最後まで見てね', se: 'pop1' },
    { top: '決まった！', bottom: 'ナイス！', se: 'drum3' },
    { top: 'ここがポイント', bottom: '注目して見て！', se: 'chime1' },
    { top: 'お見事！', bottom: '拍手したくなる', se: 'cheer3' },
  ],
  game: [
    { top: 'これぞ勝ち越し弾！', bottom: '3分後の劇的ゴール', se: 'drum1' },
    { top: '同点にされた…', bottom: 'ここから反撃！', se: 'tension1' },
    { top: '決まった！ GOAL！', bottom: 'ナイスプレー！', se: 'fanfare1' },
    { top: '神セーブ！', bottom: '守りきった！', se: 'cheer2' },
    { top: 'このドリブルを見て！', bottom: '抜け出した！', se: 'game1' },
    { top: '逆転劇のはじまり', bottom: '最後まで見てね', se: 'drum5' },
  ],
  cooking: [
    { top: 'じゅわ〜っと焼けた！', bottom: '音までおいしい', se: 'pop3' },
    { top: '切った瞬間が最高！', bottom: '断面を見て！', se: 'chime2' },
    { top: '完成！', bottom: 'いただきます！', se: 'fanfare2' },
    { top: '隠し味はこれ！', bottom: '真似したくなる', se: 'chime1' },
    { top: 'とろ〜り', bottom: 'たまらない', se: 'soft1' },
    { top: '盛り付けのポイント', bottom: 'ここがコツ', se: 'pop5' },
  ],
  travel: [
    { top: '絶景が広がった！', bottom: 'ここはどこでしょう？', se: 'chime3' },
    { top: 'この景色、すごくない？', bottom: '行ってみたくなる', se: 'cheer4' },
    { top: '到着！', bottom: 'ついに来た！', se: 'fanfare3' },
    { top: '地元の味を発見', bottom: 'おいしそう！', se: 'pop2' },
    { top: '夕日がきれい', bottom: 'しばらく見とれた', se: 'soft2' },
    { top: '次の場所へ', bottom: 'まだまだ続くよ', se: 'whoosh1' },
  ],
  daily: [
    { top: '今日のハイライト', bottom: 'こんなことがあったよ', se: 'pop4' },
    { top: 'ちょっとした幸せ', bottom: 'ほっこりする', se: 'soft3' },
    { top: 'まさかのハプニング', bottom: '笑っちゃった', se: 'game2' },
    { top: 'お気に入りの瞬間', bottom: '何回も見ちゃう', se: 'chime4' },
    { top: '今日もおつかれさま', bottom: '明日もがんばろう', se: 'soft4' },
    { top: '気づいたこと', bottom: 'ためになるよ', se: 'chime1' },
  ],
  pet: [
    { top: 'かわいすぎる！', bottom: '見てこの顔！', se: 'cheer5' },
    { top: 'おもちゃに夢中', bottom: '遊び方が天才', se: 'game3' },
    { top: 'お昼寝タイム', bottom: '癒される〜', se: 'soft5' },
    { top: 'いたずら発見！', bottom: '怒れない…', se: 'pop6' },
    { top: 'おやつの時間', bottom: '待てができるかな？', se: 'chime5' },
    { top: '今日のベストショット', bottom: '保存したくなる', se: 'fanfare4' },
  ],
  kids: [
    { top: 'ディノの大冒険！', bottom: 'どうなるかな？', se: 'game4' },
    { top: 'やったー！', bottom: 'みんなで大喜び', se: 'cheer6' },
    { top: '困ったな…', bottom: 'どうする？', se: 'tension2' },
    { top: 'お友だちが来たよ', bottom: 'やさしいね', se: 'soft6' },
    { top: 'ハッピーエンド！', bottom: 'よかったね', se: 'fanfare5' },
    { top: '次はどうなる？', bottom: 'お楽しみに！', se: 'pop7' },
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
  chosen.sort((a, b) => a.start - b.start);
  state.clips = chosen.map((c, idx) => {
    const tpl = templates[idx % templates.length];
    const top = mode === 'highlight' && idx === 0 ? '0秒で結論！ ' + tpl.top : tpl.top;
    const bottom = fmt === 'long' ? `チャプター${idx + 1}・${tpl.bottom}` : tpl.bottom;
    return { ...c, rank: byScore.findIndex((p) => p.t === c.peakTime) + 1, top, bottom, se: tpl.se, chapter: idx + 1 };
  });
  renderClips();
  buildNarration();
  applyFormat();
  $('playBtn').disabled = false; $('stopBtn').disabled = false; $('exportBtn').disabled = false;
  const modeName = mode === 'yukkuri' ? 'ゆっくり実況' : 'ハイライト';
  const fmtName = fmt === 'long' ? '長編' : '短編';
  $('playStatus').textContent = `${modeName}・${fmtName}で ${state.clips.length} クリップ / 合計 ${total.toFixed(1)}秒のプランを作りました。プレビューで確認してください。`;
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
  const mode = $('editMode').value;
  const lines = state.clips.map((c, i) => {
    if (mode === 'yukkuri') {
      if (i === 0) return `ゆっくりしていってね。最初に見てほしいのは、${Math.round(c.peakTime)}秒あたりの場面なんだ。ここが今回の一番の見どころだよ。`;
      if (i === state.clips.length - 1) return `最後は${Math.round(c.peakTime)}秒の場面だよ。ここまで見てくれてありがとう。チャンネル登録もよろしくね。`;
      return `次は${Math.round(c.peakTime)}秒あたりの場面だよ。ここもゆっくり見ていこう。`;
    }
    if (i === 0) return `最初から見どころです。${Math.round(c.peakTime)}秒あたり、一番の盛り上がりが来ます。`;
    if (i === state.clips.length - 1) return `最後は${Math.round(c.peakTime)}秒の場面。ここも見逃せません。チャンネル登録もよろしくね。`;
    return `次は${Math.round(c.peakTime)}秒あたり。ここもすごい場面です。`;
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
function currentTelopStyle() {
  return TELOP_STYLES.find((s) => s.id === $('telopStyle').value) || TELOP_STYLES[0];
}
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
  const fontScale = W / 720;
  pctx.textAlign = 'center';
  const topH = Math.round(110 * fontScale * (style.big ? 1.15 : 1));
  const topY = Math.round(40 * fontScale);
  pctx.fillStyle = style.topBg;
  pctx.fillRect(0, topY, W, topH);
  pctx.fillStyle = style.topText;
  pctx.font = `bold ${Math.round(52 * fontScale * (style.big ? 1.12 : 1))}px sans-serif`;
  if (style.thick) { pctx.lineWidth = 6; pctx.strokeStyle = '#000'; pctx.strokeText(clip.top, W / 2, topY + topH * 0.68); }
  wrapText(pctx, clip.top, W / 2, topY + topH * 0.68, W - 40, 58 * fontScale);
  // 下テロップ
  const bottomY = H - Math.round(100 * fontScale);
  pctx.font = `bold ${Math.round(44 * fontScale)}px sans-serif`;
  pctx.lineWidth = 8; pctx.strokeStyle = '#000';
  pctx.strokeText(clip.bottom, W / 2, bottomY);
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
  if (clip && video.currentTime >= clip.end) playClip(state.clipIndex + 1);
  else state.raf = requestAnimationFrame(tick);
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
