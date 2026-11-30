// app.js — AI動画編集ソフト本体（ブラウザ完結・外部API不要）
// 仕組み: 音量(RMS) + 画面の動き(フレーム差分) → 盛り上がり度 → ピークを自動カット
const $ = (id) => document.getElementById(id);
const state = {
  file: null, url: null, duration: 0,
  times: [], audio: [], motion: [], score: [],
  peaks: [], clips: [], // {start,end,peakTime,score,rank,top,bottom,se}
  playing: false, clipIndex: 0, raf: null,
  mediaSource: null, exportRecorder: null, exportChunks: [],
};

const video = $('sourceVideo');
const previewCanvas = $('previewCanvas');
const pctx = previewCanvas.getContext('2d');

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

// 設定表示
$('origVolume').addEventListener('input', (e) => { $('origVolumeVal').textContent = e.target.value; video.volume = parseFloat(e.target.value); });
$('seVolume').addEventListener('input', (e) => { $('seVolumeVal').textContent = e.target.value; });
video.volume = 0.25;

// ---------- 2. AI分析：音量 + 動き ----------
// 音量: decodeAudioData で 0.5秒ごとのRMSを計算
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
    for (let j = start; j < end; j += 4) { sum += ch[j] * ch[j]; cnt++; } // 間引きで高速化
    out.push(cnt ? Math.sqrt(sum / cnt) : 0);
  }
  return out;
}
function seekTo(t) {
  return new Promise((res) => {
    const h = () => { video.removeEventListener('seeked', h); res(); };
    video.addEventListener('seeked', h);
    video.currentTime = Math.min(t, Math.max(0, state.duration - 0.05));
    setTimeout(res, 800); // seekedが来ない場合の保険
  });
}
// 動き: 0.5秒ごとに小さいcanvasへ描画し、前フレームとの差分を計算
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
function findPeaks(score, step = 0.5, minDistSec = 3, topN = 12) {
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
    // 盛り上がり度 = 音 60% + 動き 40%、前後でなめらかにする
    state.score = state.audio.map((a, i) => a * 0.6 + state.motion[i] * 0.4);
    state.score = state.score.map((v, i) => {
      const l = state.score[i - 1] ?? v, r = state.score[i + 1] ?? v;
      return (l + v * 2 + r) / 4;
    });
    state.peaks = findPeaks(state.score, step);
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
  // スコア折れ線
  x.strokeStyle = '#f59e0b'; x.lineWidth = 2; x.beginPath();
  state.score.forEach((s, i) => {
    const px = (i / state.score.length) * c.width, py = c.height - 10 - s * (c.height - 30);
    i === 0 ? x.moveTo(px, py) : x.lineTo(px, py);
  });
  x.stroke();
  // ピークに赤丸
  state.peaks.forEach((p) => {
    const px = (p.t / state.duration) * c.width, py = c.height - 10 - p.s * (c.height - 30);
    x.fillStyle = '#ef4444'; x.beginPath(); x.arc(px, py, 6, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fff'; x.font = 'bold 12px sans-serif'; x.fillText(Math.round(p.t) + '秒', px - 12, py - 10);
  });
}

// ---------- 3. 自動編集プラン ----------
const TELOP_TEMPLATES = [
  { top: '🔥 最大の盛り上がり！', bottom: 'ここを見逃すな！', se: 'don' },
  { top: 'この瞬間がすごい！', bottom: 'もう一度見たくなる', se: 'cheer' },
  { top: 'まさかの展開！', bottom: '最後まで見てね', se: 'pop' },
  { top: '決まった！', bottom: 'ナイスプレー！', se: 'don' },
  { top: 'ここがポイント', bottom: '注目して見て！', se: 'ding' },
  { top: 'お見事！', bottom: '拍手したくなる', se: 'cheer' },
];
$('autoEditBtn').addEventListener('click', () => {
  if (!state.peaks.length) { alert('先にAI分析をしてください'); return; }
  const target = parseInt($('targetLength').value, 10);
  const clipLen = parseInt($('clipLength').value, 10);
  // スコア順に採用し、時間順に並べ直す
  const byScore = [...state.peaks].sort((a, b) => b.s - a.s);
  const chosen = [];
  let total = 0;
  for (const p of byScore) {
    if (total + clipLen > target) continue;
    const start = Math.max(0, p.t - clipLen / 3);
    const end = Math.min(state.duration, start + clipLen);
    if (chosen.some((c) => !(end <= c.start || start >= c.end))) continue; // 重なり回避
    chosen.push({ start, end, peakTime: p.t, score: p.s });
    total += (end - start);
    if (total >= target) break;
  }
  chosen.sort((a, b) => a.start - b.start);
  state.clips = chosen.map((c, idx) => {
    const tpl = TELOP_TEMPLATES[idx % TELOP_TEMPLATES.length];
    const rank = byScore.findIndex((p) => p.t === c.peakTime) + 1;
    return { ...c, rank, top: idx === 0 ? '0秒で結論！ ' + tpl.top : tpl.top, bottom: tpl.bottom, se: tpl.se };
  });
  renderClips();
  buildNarration();
  $('playBtn').disabled = false; $('stopBtn').disabled = false; $('exportBtn').disabled = false;
  $('playStatus').textContent = `${state.clips.length} クリップ / 合計 ${total.toFixed(1)}秒のプランを作りました。プレビューで確認してください。`;
});

function renderClips() {
  const ol = $('clipList'); ol.innerHTML = '';
  state.clips.forEach((c, i) => {
    const li = document.createElement('li');
    li.textContent = `#${i + 1} ${c.start.toFixed(1)}秒〜${c.end.toFixed(1)}秒（ピーク ${c.peakTime.toFixed(1)}秒・盛り上がり ${Math.round(c.score * 100)}・${i + 1}番目にすごい場面）`;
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
  const lines = state.clips.map((c, i) => {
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
    u.lang = 'ja-JP'; u.rate = 1.05; u.pitch = 1.1;
    const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.startsWith('ja'));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch (e) { console.warn('TTS failed', e); }
}

// ---------- 4. プレビュー（縦型描画 + テロップ） ----------
function drawFrame() {
  const W = 720, H = 1280;
  pctx.fillStyle = '#000'; pctx.fillRect(0, 0, W, H);
  if (video.readyState >= 2 && video.videoWidth) {
    // 9:16に中央クロップ
    const srcH = video.videoHeight, srcW = srcH * 9 / 16;
    const sx = (video.videoWidth - srcW) / 2;
    pctx.drawImage(video, sx, 0, srcW, srcH, 0, 0, W, H);
  }
  const clip = state.clips[state.clipIndex];
  if (!clip) return;
  const style = $('telopStyle').value;
  // 上テロップ
  pctx.textAlign = 'center';
  if (style === 'reference' || style === 'pop') {
    pctx.fillStyle = style === 'reference' ? '#dc2626' : '#facc15';
    pctx.fillRect(0, 40, W, 110);
    pctx.fillStyle = style === 'reference' ? '#fff' : '#dc2626';
    pctx.font = 'bold 52px sans-serif';
    wrapText(pctx, clip.top, W / 2, 115, W - 40, 58);
    // 下テロップ
    pctx.font = 'bold 44px sans-serif';
    pctx.lineWidth = 8; pctx.strokeStyle = '#000';
    pctx.strokeText(clip.bottom, W / 2, 1180);
    pctx.fillStyle = '#facc15'; pctx.fillText(clip.bottom, W / 2, 1180);
  } else {
    pctx.fillStyle = 'rgba(0,0,0,0.7)'; pctx.fillRect(0, 40, W, 100); pctx.fillRect(0, 1120, W, 100);
    pctx.fillStyle = '#fff'; pctx.font = 'bold 48px sans-serif';
    wrapText(pctx, clip.top, W / 2, 105, W - 40, 54);
    pctx.font = 'bold 40px sans-serif'; pctx.fillText(clip.bottom, W / 2, 1185);
  }
  // 進捗バー
  const total = state.clips.reduce((s, c) => s + (c.end - c.start), 0);
  const done = state.clips.slice(0, state.clipIndex).reduce((s, c) => s + (c.end - c.start), 0) + Math.max(0, video.currentTime - clip.start);
  pctx.fillStyle = '#ef4444'; pctx.fillRect(0, H - 12, (done / Math.max(1, total)) * W, 12);
}
function wrapText(ctx, text, x, y, maxW, lh) {
  // 簡易折り返し（長いテロップを2行まで）
  if (ctx.measureText(text).width <= maxW) { ctx.fillText(text, x, y); return; }
  const mid = Math.ceil(text.length / 2);
  ctx.fillText(text.slice(0, mid), x, y - lh / 2);
  ctx.fillText(text.slice(mid), x, y + lh / 2);
}
function playClip(i) {
  if (i >= state.clips.length) { stopPlayback('プレビューが終わりました。'); return; }
  state.clipIndex = i;
  const clip = state.clips[i];
  playSE(clip.se);
  const lines = $('narrationScript').value.split('\n').filter(Boolean);
  if (lines[i]) speak(lines[i]);
  video.currentTime = clip.start;
  if (state.exporting) { video.muted = true; video.volume = 0; } // 書き出し中は音をAudioContext経由だけにする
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

// 効果音ライブラリ
document.querySelectorAll('#seLibrary button').forEach((b) => {
  b.addEventListener('click', () => playSE(b.dataset.se));
});

// ---------- 5. 書き出し（WebM） ----------
$('exportBtn').addEventListener('click', async () => {
  if (!state.clips.length) return;
  if (!window.MediaRecorder) { alert('このブラウザは書き出しに対応していません（Chrome / Edge を使ってください）'); return; }
  $('exportBtn').disabled = true;
  $('playStatus').textContent = '書き出し中… プレビューと同じ流れで録画します。終わるまでこのタブを開いたままにしてください。';
  try {
    const canvasStream = previewCanvas.captureStream(30);
    // 音声: 元動画の音 + 効果音を1つのストリームにまとめる
    const ctx = getAudioCtx();
    const dest = ctx.createMediaStreamDestination();
    if (!state.mediaSource) {
      state.mediaSource = ctx.createMediaElementSource(video);
      const g = ctx.createGain(); g.gain.value = parseFloat($('origVolume').value);
      state.mediaSource.connect(g); g.connect(dest); g.connect(ctx.destination);
      state._exportGain = g;
    } else if (state._exportGain) state._exportGain.gain.value = parseFloat($('origVolume').value);
    video.muted = true; // 音はAudioContext経由で出すため、要素の音は消す
    // SEを書き出し用にも送る: playSEのdestを一時的に差し替える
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
    // 終了を監視する
    const watch = setInterval(() => {
      if (!state.playing) { clearInterval(watch); if (rec.state !== 'inactive') rec.stop(); }
    }, 300);
    await done;
    state.exporting = false;
    window.playSE = origPlaySE;
    const blob = new Blob(state.exportChunks, { type: 'video/webm' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ai-short-720x1280.webm';
    a.click();
    $('playStatus').textContent = `書き出し完了！ ${a.download} をダウンロードしました（${(blob.size / 1024 / 1024).toFixed(1)}MB）。`;
  } catch (err) {
    console.error(err);
    $('playStatus').textContent = '書き出しに失敗しました: ' + err.message;
  } finally {
    $('exportBtn').disabled = false;
  }
});
