// サッカーゲーム - レインボーFC vs ディノFC（完全オリジナル・5人制）
// Canvas 2D / HTML+JSのみ。実在のクラブ・選手・大会とは関係ありません。
'use strict';

const W = 960, H = 600;
const GOAL_TOP = 210, GOAL_BOTTOM = 390; // ゴール口（Y範囲）
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

// ---------- 音（Web Audio合成・ファイル不要） ----------
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function tone(freq, dur, type, vol, freqEnd) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
  g.gain.setValueAtTime(vol || 0.3, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(audioCtx.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
function noiseBurst(dur, vol, filterFreq) {
  if (!audioCtx) return;
  const len = Math.floor(audioCtx.sampleRate * dur);
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource(); src.buffer = buf;
  const f = audioCtx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filterFreq || 1200;
  const g = audioCtx.createGain(); g.gain.value = vol || 0.3;
  src.connect(f); f.connect(g); g.connect(audioCtx.destination);
  src.start();
}
function sfxKick() { tone(160, 0.15, 'sine', 0.5, 50); noiseBurst(0.08, 0.2, 500); }
function sfxPass() { tone(700, 0.07, 'sine', 0.25, 900); }
function sfxWhistle(long) {
  tone(2200, long ? 0.7 : 0.25, 'square', 0.15);
  if (long) setTimeout(() => tone(2200, 0.7, 'square', 0.15), 250);
}
function sfxGoal() {
  noiseBurst(0.9, 0.3, 2500);
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.3), i * 120));
}

// ---------- 状態 ----------
const DIFF = {
  easy:   { cpuSpeed: 0.85, shootSpread: 90, stealTime: 0.9,  passRate: 0.25 },
  normal: { cpuSpeed: 1.0,  shootSpread: 55, stealTime: 0.6,  passRate: 0.4 },
  hard:   { cpuSpeed: 1.15, shootSpread: 30, stealTime: 0.4,  passRate: 0.55 },
};
const state = {
  playing: false, paused: false, celebrating: 0, halftimePause: 0,
  scoreBlue: 0, scoreRed: 0,
  matchSeconds: 120, timeLeft: 120, halfDone: false,
  difficulty: 'normal',
  active: null, // 青チームの操作選手
  charge: 0, charging: false,
  stealTimer: 0, aiTimer: 0,
  messageTimer: 0,
};
const ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, r: 9, owner: null, lastTeam: 'blue' };
let players = [];

function makePlayers() {
  const mk = (team, num, x, y, role) => ({ team, num, x, y, homeX: x, homeY: y, role, fx: team === 'blue' ? 1 : -1, fy: 0, speed: 2.8, aiCooldown: 0 });
  players = [
    mk('blue', 1, 55, 300, 'GK'), mk('blue', 2, 260, 190, 'DF'), mk('blue', 3, 260, 410, 'DF'),
    mk('blue', 4, 450, 300, 'MF'), mk('blue', 5, 640, 300, 'FW'),
    mk('red', 1, 905, 300, 'GK'), mk('red', 2, 700, 190, 'DF'), mk('red', 3, 700, 410, 'DF'),
    mk('red', 4, 510, 300, 'MF'), mk('red', 5, 320, 300, 'FW'),
  ];
  state.active = players.find((p) => p.team === 'blue' && p.num === 5);
}
function resetPositions(kickoffTeam) {
  makePlayers();
  ball.x = W / 2; ball.y = H / 2; ball.vx = 0; ball.vy = 0;
  const fw = players.find((p) => p.team === kickoffTeam && p.num === 5);
  ball.owner = fw; ball.lastTeam = kickoffTeam;
  state.active = kickoffTeam === 'blue' ? fw : players.find((p) => p.team === 'blue' && p.num === 5);
  state.stealTimer = 0; state.charge = 0; state.charging = false;
}
function showMessage(text, seconds) {
  const el = $('message');
  el.textContent = text; el.style.display = 'block';
  state.messageTimer = seconds || 2;
}
function hideMessage() { $('message').style.display = 'none'; }

function startMatch() {
  ensureAudio();
  state.matchSeconds = parseInt($('matchLength').value, 10);
  state.difficulty = $('difficulty').value;
  state.scoreBlue = 0; state.scoreRed = 0;
  state.timeLeft = state.matchSeconds; state.halfDone = false;
  state.playing = true; state.paused = false; state.celebrating = 0; state.halftimePause = 0;
  $('startOverlay').style.display = 'none';
  $('pauseBtn').textContent = '⏸ 一時停止';
  resetPositions('blue');
  updateScoreboard();
  sfxWhistle(false);
  showMessage('キックオフ！', 1.2);
}
function updateScoreboard() {
  $('score').textContent = state.scoreBlue + ' - ' + state.scoreRed;
  const t = Math.max(0, Math.ceil(state.timeLeft));
  $('timer').textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  const possTeam = ball.owner ? ball.owner.team : ball.lastTeam;
  $('possText').textContent = 'ボール：' + (possTeam === 'blue' ? 'レインボーFC' : 'ディノFC');
  $('possDot').style.background = possTeam === 'blue' ? '#38bdf8' : '#ef4444';
  $('powerBar').style.width = Math.round(state.charge) + '%';
}

// ---------- 入力 ----------
const keys = {};
const joy = { x: 0, y: 0 };
let touchSprint = false;
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  if (e.repeat) return;
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ' || e.code === 'Space') startCharge();
  if (e.key.toLowerCase() === 'x') doPass();
});
window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
  if (e.key === ' ' || e.code === 'Space') releaseShoot();
});
function inputVector() {
  let x = 0, y = 0;
  if (keys['a'] || keys['arrowleft']) x -= 1;
  if (keys['d'] || keys['arrowright']) x += 1;
  if (keys['w'] || keys['arrowup']) y -= 1;
  if (keys['s'] || keys['arrowdown']) y += 1;
  x += joy.x; y += joy.y;
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  return { x, y };
}
function isSprinting() { return !!(keys['shift'] || touchSprint); }

function startCharge() {
  if (!state.playing || state.paused) return;
  if (ball.owner === state.active) { state.charging = true; state.charge = 0; }
}
function releaseShoot() {
  if (!state.charging) return;
  state.charging = false;
  if (ball.owner === state.active) doShoot(state.charge);
  state.charge = 0; updateScoreboard();
}
function doShoot(power) {
  const p = state.active;
  if (!p || ball.owner !== p) return;
  const goalX = W - 10, goalY = H / 2;
  const iv = inputVector();
  const aimY = goalY + iv.y * 130; // 上下キーでコースを変える
  const dx = goalX - p.x, dy = aimY - p.y;
  const len = Math.hypot(dx, dy) || 1;
  const spd = 7 + (power / 100) * 9;
  ball.owner = null;
  ball.vx = (dx / len) * spd; ball.vy = (dy / len) * spd;
  ball.lastTeam = 'blue';
  p.fx = dx / len; p.fy = dy / len;
  sfxKick();
}
function doPass() {
  const p = state.active;
  if (!state.playing || state.paused || !p || ball.owner !== p) return;
  const mates = players.filter((q) => q.team === 'blue' && q !== p && q.role !== 'GK');
  if (!mates.length) return;
  // 向いている方向に一番近い味方を選ぶ
  let best = null, bestScore = -Infinity;
  for (const m of mates) {
    const dx = m.x - p.x, dy = m.y - p.y;
    const dist = Math.hypot(dx, dy) || 1;
    const dot = (dx * p.fx + dy * p.fy) / dist; // 1=正面
    const score = dot * 2 - dist / 600;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  if (!best) return;
  const dx = best.x - p.x, dy = best.y - p.y;
  const dist = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / dist) * 8; ball.vy = (dy / dist) * 8;
  ball.lastTeam = 'blue';
  state.active = best; // レシーバーに切り替える
  sfxPass();
}

// ---------- CPU AI ----------
function cpuThink(p, dt) {
  const d = DIFF[state.difficulty];
  const goalX = p.team === 'red' ? 10 : W - 10; // 赤は左、青は右を攻める
  const distGoal = Math.hypot(goalX - p.x, H / 2 - p.y);
  if (ball.owner === p) {
    // ボールを持っている：ゴールへ向かう。近ければシュート、寄せられればパス
    const nearestFoe = nearestPlayer(p.x, p.y, p.team === 'red' ? 'blue' : 'red');
    const foeDist = nearestFoe ? Math.hypot(nearestFoe.x - p.x, nearestFoe.y - p.y) : 999;
    if (distGoal < 270 && p.aiCooldown <= 0) {
      const aimY = H / 2 + (Math.random() - 0.5) * d.shootSpread;
      const dx = goalX - p.x, dy = aimY - p.y;
      const len = Math.hypot(dx, dy) || 1;
      const spd = 8 + Math.random() * 3;
      ball.owner = null; ball.vx = (dx / len) * spd; ball.vy = (dy / len) * spd;
      ball.lastTeam = p.team; p.aiCooldown = 1.2; sfxKick();
      return { x: 0, y: 0 };
    }
    if (foeDist < 45 && Math.random() < d.passRate && p.aiCooldown <= 0) {
      const mates = players.filter((q) => q.team === p.team && q !== p && q.role !== 'GK');
      const m = mates[Math.floor(Math.random() * mates.length)];
      if (m) {
        const dx = m.x - p.x, dy = m.y - p.y, len = Math.hypot(dx, dy) || 1;
        ball.owner = null; ball.vx = (dx / len) * 7.5; ball.vy = (dy / len) * 7.5;
        ball.lastTeam = p.team; p.aiCooldown = 1; sfxPass();
        return { x: 0, y: 0 };
      }
    }
    // ドリブル：ゴール方向へ。相手を避けて少し上下にずれる
    const dx = goalX - p.x, dy = (H / 2 - p.y) * 0.4 + (Math.sin(Date.now() / 500 + p.num) * 0.4);
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len };
  }
  if (!ball.owner || ball.owner.team !== p.team) {
    // 守備：ボールに一番近い選手が追う、それ以外はフォーメーションへ戻る
    const chaser = nearestPlayer(ball.x, ball.y, p.team);
    if (chaser === p) {
      const dx = ball.x - p.x, dy = ball.y - p.y, len = Math.hypot(dx, dy) || 1;
      return { x: dx / len, y: dy / len };
    }
    return moveToHome(p);
  }
  // 攻撃サポート：スペースへ動く
  const tx = p.homeX + (ball.x - W / 2) * 0.25;
  const ty = p.homeY + (ball.y - H / 2) * 0.2;
  const dx = tx - p.x, dy = ty - p.y, len = Math.hypot(dx, dy);
  if (len < 8) return { x: 0, y: 0 };
  return { x: dx / len, y: dy / len };
}
function moveToHome(p) {
  const dx = p.homeX - p.x, dy = p.homeY - p.y, len = Math.hypot(dx, dy);
  if (len < 6) return { x: 0, y: 0 };
  return { x: dx / len, y: dy / len };
}
function nearestPlayer(x, y, team) {
  let best = null, bestD = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}
function gkMove(p) {
  // GKはゴールラインに張り付き、ボールの高さに合わせる。ボールが近いと前に出る
  const lineX = p.team === 'blue' ? 42 : W - 42;
  const ballDist = Math.hypot(ball.x - p.x, ball.y - p.y);
  const targetX = ballDist < 200 ? lineX + (p.team === 'blue' ? 35 : -35) : lineX;
  const targetY = Math.max(GOAL_TOP + 10, Math.min(GOAL_BOTTOM - 10, ball.y));
  const dx = targetX - p.x, dy = targetY - p.y, len = Math.hypot(dx, dy);
  if (len < 4) return { x: 0, y: 0 };
  return { x: dx / len, y: dy / len };
}
function movePlayer(p, dir, dt, isActive) {
  const d = DIFF[state.difficulty];
  let spd = p.speed;
  if (p.team === 'red') spd *= d.cpuSpeed;
  if (ball.owner === p) spd *= 0.88; // ボールを持つと少し遅い
  if (isActive && isSprinting()) spd *= 1.55;
  else if (!isActive && p.team === 'red' && ball.owner && ball.owner.team !== 'red') spd *= 1.05;
  p.x += dir.x * spd * dt; p.y += dir.y * spd * dt;
  if (dir.x !== 0 || dir.y !== 0) {
    const len = Math.hypot(dir.x, dir.y) || 1;
    p.fx = dir.x / len; p.fy = dir.y / len;
  }
  // フィールド内に収める（GKは少しだけ前に出られる）
  p.x = Math.max(24, Math.min(W - 24, p.x));
  p.y = Math.max(24, Math.min(H - 24, p.y));
}

// ---------- 更新 ----------
function update(dt) {
  // タイマー
  state.timeLeft -= dt / 60;
  if (!state.halfDone && state.timeLeft <= state.matchSeconds / 2) {
    state.halfDone = true; state.halftimePause = 2.2;
    sfxWhistle(false); showMessage('前半終了！\n（後半へ）', 2.2);
  }
  if (state.timeLeft <= 0) { fullTime(); return; }
  if (state.halftimePause > 0) { state.halftimePause -= dt / 60; if (state.halftimePause <= 0) hideMessage(); return; }

  // チャージ
  if (state.charging) { state.charge = Math.min(100, state.charge + dt * 2.2); }

  // 操作選手の切り替え（守備時：ボールに一番近い青のフィールド選手）
  if (!ball.owner || ball.owner.team !== 'blue') {
    const near = nearestPlayer(ball.x, ball.y, 'blue');
    if (near && state.active !== near) state.active = near;
  }

  // 選手の移動
  const iv = inputVector();
  for (const p of players) {
    p.aiCooldown = Math.max(0, p.aiCooldown - dt / 60);
    let dir;
    if (p.role === 'GK') dir = gkMove(p);
    else if (p.team === 'blue' && p === state.active) dir = iv;
    else if (p.team === 'blue') dir = moveToHome(p); // 青の味方はフォーメーション＋サポート
    else dir = cpuThink(p, dt);
    // 青の味方も攻撃時はボール方向へ少し寄せる
    if (p.team === 'blue' && p !== state.active && ball.owner && ball.owner.team === 'blue') {
      const s = cpuThinkSupport(p);
      dir = { x: (dir.x + s.x) / 2, y: (dir.y + s.y) / 2 };
    }
    movePlayer(p, dir, dt, p === state.active);
  }

  // ボール
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.fx * 16; ball.y = o.y + o.fy * 16;
    ball.vx = 0; ball.vy = 0;
    // タックル：相手が持ち主に密着すると奪える
    const foeTeam = o.team === 'blue' ? 'red' : 'blue';
    const foe = nearestPlayer(o.x, o.y, foeTeam);
    if (foe && Math.hypot(foe.x - o.x, foe.y - o.y) < 24) {
      state.stealTimer += dt / 60;
      const need = o.team === 'blue' ? DIFF[state.difficulty].stealTime : 0.55;
      if (state.stealTimer >= need) {
        ball.owner = foe; ball.lastTeam = foe.team; state.stealTimer = 0;
        if (foe.team === 'blue') state.active = foe;
        sfxKick();
      }
    } else state.stealTimer = 0;
  } else {
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    ball.vx *= 0.985; ball.vy *= 0.985;
    if (Math.hypot(ball.vx, ball.vy) < 0.15) { ball.vx = 0; ball.vy = 0; }
    // 壁で跳ね返る（ゴール口を除く）
    if (ball.y - ball.r < 0) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }
    if (ball.y + ball.r > H) { ball.y = H - ball.r; ball.vy = -Math.abs(ball.vy); }
    if (ball.x - ball.r < 0 && !(ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM)) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
    if (ball.x + ball.r > W && !(ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM)) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); }
    // 拾う
    const spd = Math.hypot(ball.vx, ball.vy);
    if (spd < 9) {
      let best = null, bestD = 24;
      for (const p of players) {
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best) { ball.owner = best; ball.lastTeam = best.team; if (best.team === 'blue') state.active = best; }
    }
  }

  // ゴール判定
  if (ball.x < -ball.r && ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) onGoal('red');
  if (ball.x > W + ball.r && ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) onGoal('blue');

  updateScoreboard();
}
function cpuThinkSupport(p) {
  const tx = p.homeX + (ball.x - W / 2) * 0.3;
  const ty = p.homeY + (ball.y - H / 2) * 0.25;
  const dx = tx - p.x, dy = ty - p.y, len = Math.hypot(dx, dy);
  if (len < 8) return { x: 0, y: 0 };
  return { x: dx / len, y: dy / len };
}
function onGoal(team) {
  if (team === 'blue') state.scoreBlue++; else state.scoreRed++;
  state.celebrating = 2.2;
  state.playing = true;
  sfxGoal(); sfxWhistle(true);
  showMessage(team === 'blue' ? '⚽ ゴール！\nレインボーFC！' : '⚽ ゴール！\nディノFC…', 2.2);
  updateScoreboard();
  // 失点したチームのキックオフで再開（celebration後にreset）
  state._nextKickoff = team === 'blue' ? 'red' : 'blue';
}
function fullTime() {
  state.playing = false; state.timeLeft = 0;
  sfxWhistle(true);
  const result = state.scoreBlue > state.scoreRed ? 'レインボーFCの勝利！🎉'
    : state.scoreBlue < state.scoreRed ? 'ディノFCの勝利…'
    : '引き分け！';
  showMessage('試合終了！\n' + state.scoreBlue + ' - ' + state.scoreRed + '\n' + result, 999);
  $('startOverlay').style.display = 'flex';
  $('startOverlay').querySelector('p').innerHTML = '<b>試合終了！</b><br>' + state.scoreBlue + ' - ' + state.scoreRed + '　' + result + '<br>もう一度遊ぶときは「キックオフ！」を押してね。';
  $('startBtn').textContent = '▶ もう一度キックオフ！';
  updateScoreboard();
}

// ---------- 描画 ----------
function drawField() {
  // 芝のストライプ
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#16a34a' : '#15803d';
    ctx.fillRect(i * (W / 12), 0, W / 12, H);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.beginPath(); ctx.moveTo(W / 2, 14); ctx.lineTo(W / 2, H - 14); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 70, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(W / 2, H / 2, 5, 0, Math.PI * 2); ctx.fill();
  // ペナルティエリア
  ctx.strokeRect(14, 170, 120, 260); ctx.strokeRect(W - 134, 170, 120, 260);
  ctx.strokeRect(14, 240, 50, 120); ctx.strokeRect(W - 64, 240, 50, 120);
  // ゴール
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, GOAL_TOP, 14, GOAL_BOTTOM - GOAL_TOP);
  ctx.fillRect(W - 14, GOAL_TOP, 14, GOAL_BOTTOM - GOAL_TOP);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(0, GOAL_TOP, 6, GOAL_BOTTOM - GOAL_TOP);
  ctx.fillRect(W - 6, GOAL_TOP, 6, GOAL_BOTTOM - GOAL_TOP);
}
function draw() {
  ctx.clearRect(0, 0, W, H);
  drawField();
  // 選手
  for (const p of players) {
    const isActive = p === state.active && state.playing;
    if (isActive) {
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(p.x, p.y, 24, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = p.team === 'blue' ? '#2563eb' : '#dc2626';
    ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 1);
    if (p.role === 'GK') {
      ctx.fillStyle = '#facc15'; ctx.font = 'bold 10px sans-serif';
      ctx.fillText('GK', p.x, p.y - 26);
    }
  }
  // ボール
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(ball.x + 3, ball.y + 4, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#111827'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.beginPath(); ctx.arc(ball.x - 2, ball.y - 2, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x + 3, ball.y + 3, 2, 0, Math.PI * 2); ctx.fill();
  // シュート方向の目安（ボールを持っているとき）
  if (ball.owner === state.active && state.playing) {
    ctx.strokeStyle = 'rgba(250,204,21,0.9)'; ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(ball.x + state.active.fx * 60, ball.y + state.active.fy * 60); ctx.stroke();
    ctx.setLineDash([]);
  }
}

// ---------- メインループ ----------
let lastTs = 0;
function loop(ts) {
  const dt = Math.min(2.5, (ts - lastTs) / 16.67 || 1);
  lastTs = ts;
  if (state.messageTimer > 0) {
    state.messageTimer -= dt / 60;
    if (state.messageTimer <= 0 && state.celebrating <= 0 && state.halftimePause <= 0) hideMessage();
  }
  if (state.playing && !state.paused) {
    if (state.celebrating > 0) {
      state.celebrating -= dt / 60;
      if (state.celebrating <= 0) { hideMessage(); resetPositions(state._nextKickoff || 'blue'); }
    } else {
      update(dt);
    }
  }
  draw();
  requestAnimationFrame(loop);
}

// ---------- タッチ操作 ----------
function setupTouch() {
  const joyEl = $('joystick'), knob = $('joyKnob');
  const setJoy = (e) => {
    const r = joyEl.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.touches[0].clientX - cx) / (r.width / 2);
    let dy = (e.touches[0].clientY - cy) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    joy.x = dx; joy.y = dy;
    knob.style.left = (37 + dx * 34) + 'px'; knob.style.top = (37 + dy * 34) + 'px';
  };
  joyEl.addEventListener('touchstart', (e) => { e.preventDefault(); ensureAudio(); setJoy(e); }, { passive: false });
  joyEl.addEventListener('touchmove', (e) => { e.preventDefault(); setJoy(e); }, { passive: false });
  const endJoy = () => { joy.x = 0; joy.y = 0; knob.style.left = '37px'; knob.style.top = '37px'; };
  joyEl.addEventListener('touchend', endJoy);
  joyEl.addEventListener('touchcancel', endJoy);
  $('btnPass').addEventListener('touchstart', (e) => { e.preventDefault(); ensureAudio(); doPass(); }, { passive: false });
  $('btnShoot').addEventListener('touchstart', (e) => { e.preventDefault(); ensureAudio(); startCharge(); }, { passive: false });
  $('btnShoot').addEventListener('touchend', (e) => { e.preventDefault(); releaseShoot(); }, { passive: false });
  $('btnSprint').addEventListener('touchstart', (e) => { e.preventDefault(); touchSprint = true; }, { passive: false });
  $('btnSprint').addEventListener('touchend', () => { touchSprint = false; });
}

// ---------- ボタン ----------
$('startBtn').addEventListener('click', startMatch);
$('restartBtn').addEventListener('click', () => { startMatch(); });
$('pauseBtn').addEventListener('click', () => {
  if (!state.playing) return;
  state.paused = !state.paused;
  $('pauseBtn').textContent = state.paused ? '▶ 再開する' : '⏸ 一時停止';
  if (state.paused) showMessage('一時停止中', 999); else hideMessage();
});
$('matchLength').addEventListener('change', () => { state.matchSeconds = parseInt($('matchLength').value, 10); });
$('difficulty').addEventListener('change', () => { state.difficulty = $('difficulty').value; });

// ---------- 初期化 ----------
makePlayers();
resetPositions('blue');
updateScoreboard();
setupTouch();
requestAnimationFrame(loop);
