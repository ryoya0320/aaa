// 3Dサッカーゲーム - レインボーFC vs ディノFC（完全オリジナル・5人制）
// Three.js (r152, グローバル THREE) + HTML/CSS/JSのみ。実在のクラブ・選手とは関係ありません。
'use strict';

const $ = (id) => document.getElementById(id);
const FIELD_X = 30;   // ゴールラインまでの半分の長さ (x)
const FIELD_Z = 20;   // タッチラインまでの半分の幅 (z)
const GOAL_HALF = 5;  // ゴール口の半幅 (z = -5 〜 5)
const GOAL_HEIGHT = 2.6;

if (typeof THREE === 'undefined') {
  $('status').textContent = 'Three.jsの読み込みに失敗しました。通信環境を確認して再読み込みしてください。';
  throw new Error('THREE not loaded');
}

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
  const f = audioCtx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filterFreq || 2000;
  const g = audioCtx.createGain(); g.gain.value = vol || 0.3;
  src.connect(f); f.connect(g); g.connect(audioCtx.destination);
  src.start();
}
const sfx = {
  kick() { tone(180, 0.12, 'sine', 0.5, 60); noiseBurst(0.06, 0.2, 900); },
  pass() { tone(500, 0.08, 'sine', 0.25, 700); },
  whistle(long) { tone(2300, long ? 0.7 : 0.25, 'square', 0.12); if (long) tone(2300, 0.5, 'square', 0.12); },
  goal() { noiseBurst(0.9, 0.4, 2500); [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.3), i * 110)); },
};

// ---------- Three.js 基本 ----------
const holder = $('canvas-holder');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1220);
scene.fog = new THREE.Fog(0x0b1220, 70, 140);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 300);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(holder.clientWidth, holder.clientHeight);
holder.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x2a5a2a, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 0.9);
sun.position.set(20, 40, 10);
scene.add(sun);

// ---------- ピッチ ----------
function addPlane(w, d, color, x, y, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ color }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
  scene.add(m); return m;
}
// 芝のストライプ
for (let i = 0; i < 10; i++) {
  addPlane(6, FIELD_Z * 2, i % 2 ? 0x2a8f3c : 0x31a047, -FIELD_X + 3 + i * 6, 0, 0);
}
// 外側の地面
addPlane(140, 100, 0x1d6b2f, 0, -0.05, 0);
// 白線
const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
function addLine(w, d, x, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), lineMat);
  m.position.set(x, 0.03, z); scene.add(m); return m;
}
addLine(FIELD_X * 2, 0.3, 0, -FIELD_Z); addLine(FIELD_X * 2, 0.3, 0, FIELD_Z);
addLine(0.3, FIELD_Z * 2, -FIELD_X, 0); addLine(0.3, FIELD_Z * 2, FIELD_X, 0);
addLine(0.3, FIELD_Z * 2, 0, 0); // ハーフウェイライン
// センターサークル
const circle = new THREE.Mesh(new THREE.RingGeometry(4.9, 5.2, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
circle.rotation.x = -Math.PI / 2; circle.position.y = 0.03; scene.add(circle);
// ペナルティエリア（線で四角を描く）
function penaltyBox(sign) {
  const x0 = sign * FIELD_X, x1 = sign * (FIELD_X - 9);
  addLine(9, 0.3, sign * (FIELD_X - 4.5), -7); addLine(9, 0.3, sign * (FIELD_X - 4.5), 7);
  addLine(0.3, 14, x1, 0);
  addLine(5, 0.3, sign * (FIELD_X - 2.5), -3.5); addLine(5, 0.3, sign * (FIELD_X - 2.5), 3.5);
  addLine(0.3, 7, sign * (FIELD_X - 5), 0);
}
penaltyBox(1); penaltyBox(-1);

// ---------- ゴール ----------
function makeGoal(sign) {
  const g = new THREE.Group();
  const postMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const netMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, side: THREE.DoubleSide });
  [-GOAL_HALF, GOAL_HALF].forEach((z) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, GOAL_HEIGHT, 8), postMat);
    post.position.set(0, GOAL_HEIGHT / 2, z); g.add(post);
  });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, GOAL_HALF * 2, 8), postMat);
  bar.rotation.x = Math.PI / 2; bar.position.set(0, GOAL_HEIGHT, 0); g.add(bar);
  // ネット（後ろ・左右・上）
  const back = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF * 2, GOAL_HEIGHT), netMat);
  back.position.set(sign * 2.5, GOAL_HEIGHT / 2, 0); back.rotation.y = Math.PI / 2; g.add(back);
  [-GOAL_HALF, GOAL_HALF].forEach((z) => {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(2.5, GOAL_HEIGHT), netMat);
    side.position.set(sign * 1.25, GOAL_HEIGHT / 2, z); side.rotation.y = 0; g.add(side);
  });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(2.5, GOAL_HALF * 2), netMat);
  top.rotation.x = -Math.PI / 2; top.position.set(sign * 1.25, GOAL_HEIGHT, 0); g.add(top);
  g.position.x = sign * FIELD_X;
  scene.add(g);
}
makeGoal(1); makeGoal(-1);

// ---------- ボール ----------
const ball = new THREE.Mesh(
  new THREE.SphereGeometry(0.45, 20, 16),
  new THREE.MeshLambertMaterial({ color: 0xffffff })
);
ball.position.set(0, 0.45, 0);
scene.add(ball);
const ballState = { vx: 0, vy: 0, vz: 0, owner: null };

// ---------- 選手 ----------
function numberSprite(num) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  x.font = 'bold 84px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 10; x.strokeStyle = '#000'; x.strokeText(String(num), 64, 68);
  x.fillStyle = '#fff'; x.fillText(String(num), 64, 68);
  const tex = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sp.scale.set(1.5, 1.5, 1); return sp;
}
function makePlayer(team, num, isGK) {
  const color = team === 'blue' ? 0x2563eb : 0xdc2626;
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.0, 12), new THREE.MeshLambertMaterial({ color }));
  body.position.y = 0.8; group.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshLambertMaterial({ color: 0xf1c27d }));
  head.position.y = 1.55; group.add(head);
  const numSprite = numberSprite(num); numSprite.position.y = 2.35; group.add(numSprite);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.6, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; group.add(shadow);
  scene.add(group);
  return { team, num, isGK, group, pos: new THREE.Vector3(), home: new THREE.Vector3(), face: 1, speed: 9 };
}
const FORM_BLUE = [
  { num: 1, x: -27, z: 0, gk: true }, { num: 2, x: -16, z: -8 }, { num: 3, x: -16, z: 8 },
  { num: 4, x: -6, z: -6 }, { num: 5, x: -6, z: 6 },
];
const players = [];
FORM_BLUE.forEach((f) => { const p = makePlayer('blue', f.num, f.gk); p.home.set(f.x, 0, f.z); players.push(p); });
FORM_BLUE.forEach((f) => { const p = makePlayer('red', f.num, f.gk); p.home.set(-f.x, 0, -f.z); players.push(p); });
const blue = players.filter((p) => p.team === 'blue');
const red = players.filter((p) => p.team === 'red');

// 操作中の選手を示す黄色いリング
const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.1, 32), new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide }));
ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; scene.add(ring);

// ---------- 状態 ----------
const DIFF = {
  easy: { cpuSpeed: 7.0, cpuShootDist: 12, stealCd: 1.4, cpuErr: 2.2 },
  normal: { cpuSpeed: 8.5, cpuShootDist: 16, stealCd: 0.9, cpuErr: 1.2 },
  hard: { cpuSpeed: 10.0, cpuShootDist: 19, stealCd: 0.6, cpuErr: 0.5 },
};
const state = {
  mode: 'idle', // idle | play | paused | celebrate | over
  scoreB: 0, scoreR: 0,
  timeLeft: 120, matchLength: 120,
  active: blue[4], stealCd: 0, celebrateT: 0,
  charging: false, charge: 0, joy: { x: 0, z: 0 }, sprint: false,
  camTarget: new THREE.Vector3(0, 0, 0),
};
let lastTs = 0;

function resetPositions(kickoffTeam) {
  players.forEach((p) => { p.pos.copy(p.home); p.group.position.copy(p.home); });
  ball.position.set(0, 0.45, 0);
  ballState.vx = 0; ballState.vy = 0; ballState.vz = 0;
  const kicker = (kickoffTeam === 'red' ? red : blue).find((p) => p.num === 5);
  ballState.owner = kicker;
  ball.position.set(kicker.pos.x + 0.9, 0.45, kicker.pos.z);
  state.active = blue[4];
  state.stealCd = 0; state.charging = false; state.charge = 0;
  updatePossession();
}
function showMessage(text, ms) {
  const el = $('message');
  el.textContent = text; el.style.display = 'block';
  if (ms) setTimeout(() => { if (el.textContent === text) el.style.display = 'none'; }, ms);
}
function hideMessage() { $('message').style.display = 'none'; }
function updateHUD() {
  $('score').textContent = state.scoreB + ' - ' + state.scoreR;
  const t = Math.max(0, Math.ceil(state.timeLeft));
  $('timer').textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  $('power-fill').style.width = Math.round(state.charge * 100) + '%';
}
function updatePossession() {
  const o = ballState.owner;
  $('possession').textContent = 'ボール：' + (o ? (o.team === 'blue' ? 'レインボーFC' : 'ディノFC') : 'フリー');
}
function fmtScore() { return 'レインボーFC ' + state.scoreB + ' - ' + state.scoreR + ' ディノFC'; }

// ---------- 入力 ----------
const keys = {};
window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'Space') startCharge();
  if (e.code === 'KeyX') doPass();
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'Space') releaseShoot();
});
function inputVector() {
  let x = 0, z = 0;
  if (keys['KeyW'] || keys['ArrowUp']) x += 1;
  if (keys['KeyS'] || keys['ArrowDown']) x -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) z += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) z -= 1;
  x += state.joy.x; z += state.joy.z;
  const len = Math.hypot(x, z);
  if (len > 1) { x /= len; z /= len; }
  return { x, z };
}
function isSprinting() { return keys['ShiftLeft'] || keys['ShiftRight'] || state.sprint; }

// タッチ：ジョイスティック
const joyEl = $('joystick'), stickEl = $('stick');
let joyId = null;
function joyMove(t) {
  const r = joyEl.getBoundingClientRect();
  let dx = (t.clientX - (r.left + r.width / 2)) / (r.width / 2);
  let dy = (t.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  stickEl.style.left = (37 + dx * 36) + 'px';
  stickEl.style.top = (37 + dy * 36) + 'px';
  state.joy.x = -dy; state.joy.z = dx; // 画面上 = 敵ゴール方向(+x)、画面右 = +z
}
joyEl.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; joyId = t.identifier; joyMove(t); }, { passive: false });
joyEl.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === joyId) joyMove(t); }, { passive: false });
function joyEnd(e) { for (const t of e.changedTouches) if (t.identifier === joyId) { joyId = null; state.joy.x = 0; state.joy.z = 0; stickEl.style.left = '37px'; stickEl.style.top = '37px'; } }
joyEl.addEventListener('touchend', joyEnd); joyEl.addEventListener('touchcancel', joyEnd);
// タッチ：ボタン
$('passBtn').addEventListener('touchstart', (e) => { e.preventDefault(); doPass(); }, { passive: false });
$('shootBtn').addEventListener('touchstart', (e) => { e.preventDefault(); startCharge(); }, { passive: false });
$('shootBtn').addEventListener('touchend', (e) => { e.preventDefault(); releaseShoot(); }, { passive: false });
$('sprintBtn').addEventListener('touchstart', (e) => { e.preventDefault(); state.sprint = true; }, { passive: false });
$('sprintBtn').addEventListener('touchend', (e) => { e.preventDefault(); state.sprint = false; }, { passive: false });

// ---------- シュート・パス ----------
function startCharge() {
  if (state.mode !== 'play') return;
  if (ballState.owner && ballState.owner.team === 'blue') { state.charging = true; state.charge = 0; }
}
function releaseShoot() {
  if (!state.charging) return;
  state.charging = false;
  const owner = ballState.owner;
  if (!owner || owner.team !== 'blue') { state.charge = 0; return; }
  shoot(owner, 1, state.charge);
  state.charge = 0;
}
function shoot(player, dirSign, power) {
  // dirSign: +1 = 右ゴール(+x, 青の攻撃方向)、-1 = 左ゴール
  const iv = inputVector();
  const aimZ = iv.z * 3.5 + (Math.random() - 0.5) * 1.5;
  const speed = 15 + power * 17;
  ballState.owner = null;
  ballState.vx = dirSign * speed;
  ballState.vz = aimZ * (0.5 + power);
  ballState.vy = 2 + power * 4;
  ball.position.y = 0.6;
  sfx.kick(); updatePossession();
}
function doPass() {
  if (state.mode !== 'play') return;
  const owner = ballState.owner;
  if (!owner || owner.team !== 'blue') return;
  const mates = blue.filter((p) => p !== owner);
  const iv = inputVector();
  let best = null, bestScore = -1e9;
  mates.forEach((m) => {
    const dx = m.pos.x - owner.pos.x, dz = m.pos.z - owner.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    const align = (dx * iv.x + dz * iv.z) / dist; // 入力方向との一致度
    const forward = (dx * 1) / dist; // 攻撃方向(+x)への近さ
    const score = align * 2 + forward * 1.5 - dist * 0.05;
    if (score > bestScore) { bestScore = score; best = m; }
  });
  if (!best) return;
  const dx = best.pos.x - ball.position.x, dz = best.pos.z - ball.position.z;
  const dist = Math.hypot(dx, dz) || 1;
  ballState.owner = null;
  ballState.vx = (dx / dist) * 19; ballState.vz = (dz / dist) * 19; ballState.vy = 0;
  sfx.pass(); updatePossession();
  state.passTarget = best; state.passTimer = 0.6;
}

// ---------- 移動ヘルパー ----------
function movePlayer(p, tx, tz, speed, dt) {
  const dx = tx - p.pos.x, dz = tz - p.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.1) return;
  const step = Math.min(dist, speed * dt);
  p.pos.x += (dx / dist) * step; p.pos.z += (dz / dist) * step;
  p.face = dx !== 0 ? Math.sign(dx) : p.face;
  p.pos.x = Math.max(-FIELD_X - 2, Math.min(FIELD_X + 2, p.pos.x));
  p.pos.z = Math.max(-FIELD_Z - 1, Math.min(FIELD_Z + 1, p.pos.z));
}
function nearestTo(team, x, z, excludeGK) {
  let best = null, bd = 1e9;
  team.forEach((p) => {
    if (excludeGK && p.isGK) return;
    const d = Math.hypot(p.pos.x - x, p.pos.z - z);
    if (d < bd) { bd = d; best = p; }
  });
  return best;
}

// ---------- AI ----------
function cpuThink(dt) {
  const d = DIFF[$('difficulty').value] || DIFF.normal;
  const owner = ballState.owner;
  red.forEach((p) => {
    if (p.isGK) return;
    if (owner && owner.team === 'red') {
      if (p === owner) {
        // ボールを持っている赤：ゴールへ運び、近ければシュート、寄せられればパス
        const goalDist = Math.hypot(p.pos.x - (-FIELD_X), p.pos.z - 0);
        const nearestBlue = nearestTo(blue, p.pos.x, p.pos.z, false);
        const pressDist = nearestBlue ? Math.hypot(nearestBlue.pos.x - p.pos.x, nearestBlue.pos.z - p.pos.z) : 99;
        if (goalDist < d.cpuShootDist) {
          shoot(p, -1, 0.5 + Math.random() * 0.5);
        } else if (pressDist < 2.5 && Math.random() < dt * 2) {
          // パス：前にいる味方へ
          const mates = red.filter((m) => m !== p && !m.isGK);
          const target = mates.sort((a, b) => (a.pos.x - p.pos.x) - (b.pos.x - p.pos.x))[0];
          if (target) {
            const dx = target.pos.x - ball.position.x, dz = target.pos.z - ball.position.z;
            const dist = Math.hypot(dx, dz) || 1;
            ballState.owner = null;
            ballState.vx = (dx / dist) * 18; ballState.vz = (dz / dist) * 18; ballState.vy = 0;
            sfx.pass(); updatePossession(); state.passTarget = target; state.passTimer = 0.6;
          }
        } else {
          movePlayer(p, -FIELD_X, p.pos.z * 0.3, d.cpuSpeed, dt);
        }
      } else {
        // サポート：ホーム位置をボール側へ寄せる
        movePlayer(p, p.home.x + (ball.position.x - p.home.x) * 0.25, p.home.z + (ball.position.z - p.home.z) * 0.25, d.cpuSpeed * 0.7, dt);
      }
    } else {
      // 守備：ボールに一番近い赤が追いかける
      const chaser = nearestTo(red, ball.position.x, ball.position.z, true);
      if (p === chaser) movePlayer(p, ball.position.x, ball.position.z, d.cpuSpeed, dt);
      else movePlayer(p, p.home.x + (ball.position.x - p.home.x) * 0.2, p.home.z, d.cpuSpeed * 0.6, dt);
    }
  });
  // 青の味方（操作中以外）：サポート位置へ
  blue.forEach((p) => {
    if (p === state.active || p.isGK) return;
    movePlayer(p, p.home.x + (ball.position.x - p.home.x) * 0.3, p.home.z + (ball.position.z - p.home.z) * 0.3, 7, dt);
  });
}
function goalkeeperAI(dt) {
  const d = DIFF[$('difficulty').value] || DIFF.normal;
  [['blue', -FIELD_X], ['red', FIELD_X]].forEach(([team, gx]) => {
    const gk = (team === 'blue' ? blue : red).find((p) => p.isGK);
    if (!gk) return;
    const nearBall = Math.hypot(ball.position.x - gx, ball.position.z - 0) < 12;
    if (nearBall && (!ballState.owner || ballState.owner.team !== team)) {
      // ボールが近いときは前に出る
      movePlayer(gk, ball.position.x * 0.85 + gx * 0.15, ball.position.z, 8, dt);
    } else {
      movePlayer(gk, gx + (team === 'blue' ? 1.5 : -1.5), ball.position.z * 0.5, 7, dt);
    }
  });
}

// ---------- ゴール・キックオフ ----------
function goalScored(byBlue) {
  if (byBlue) state.scoreB++; else state.scoreR++;
  state.lastScorer = byBlue ? 'blue' : 'red';
  state.mode = 'celebrate'; state.celebrateT = 2.5;
  ballState.owner = null;
  ballState.vx = 0; ballState.vz = 0; ballState.vy = 0;
  sfx.goal();
  showMessage((byBlue ? 'レインボーFC' : 'ディノFC') + ' ゴール！\n' + fmtScore());
  updateHUD();
}
function kickoff(team) {
  resetPositions(team);
  state.mode = 'play';
  showMessage('キックオフ！', 1200);
  sfx.whistle(false);
}
function endMatch() {
  state.mode = 'over';
  sfx.whistle(true);
  const result = state.scoreB > state.scoreR ? 'レインボーFCの勝ち！' : state.scoreB < state.scoreR ? 'ディノFCの勝ち…' : '引き分け！';
  showMessage('試合終了\n' + fmtScore() + '\n' + result);
}

// ---------- メインループ ----------
function tick(ts) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;

  if (state.mode === 'play') {
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) { state.timeLeft = 0; updateHUD(); endMatch(); }

    // --- 青（プレイヤー）の操作 ---
    const iv = inputVector();
    const active = state.active;
    if (active && !active.isGK) {
      const speed = (isSprinting() ? 13.5 : 9) * (ballState.owner === active ? 0.92 : 1);
      active.pos.x += iv.x * speed * dt;
      active.pos.z += iv.z * speed * dt;
      active.pos.x = Math.max(-FIELD_X - 1, Math.min(FIELD_X + 1, active.pos.x));
      active.pos.z = Math.max(-FIELD_Z, Math.min(FIELD_Z, active.pos.z));
      if (iv.x !== 0 || iv.z !== 0) active.face = iv.x >= 0 ? 1 : -1;
    }
    // シュートため
    if (state.charging) state.charge = Math.min(1, state.charge + dt * 1.3);

    // --- 守備時の自動切り替え ---
    if (!ballState.owner || ballState.owner.team !== 'blue') {
      const near = nearestTo(blue, ball.position.x, ball.position.z, Math.abs(ball.position.x + FIELD_X) > 8);
      if (near && near !== state.active) state.active = near;
    }

    cpuThink(dt);
    goalkeeperAI(dt);

    // --- ボール ---
    if (ballState.owner) {
      const o = ballState.owner;
      const fx = o.team === 'blue' ? 1 : -1;
      ball.position.x = o.pos.x + fx * 0.9;
      ball.position.z = o.pos.z;
      ball.position.y = 0.45;
      ballState.vx = 0; ballState.vz = 0; ballState.vy = 0;
    } else {
      ball.position.x += ballState.vx * dt;
      ball.position.z += ballState.vz * dt;
      ball.position.y += ballState.vy * dt;
      ballState.vy -= 18 * dt;
      const fr = Math.exp(-0.8 * dt);
      ballState.vx *= fr; ballState.vz *= fr;
      if (ball.position.y < 0.45) { ball.position.y = 0.45; ballState.vy = Math.abs(ballState.vy) > 2 ? -ballState.vy * 0.4 : 0; }
      // 壁で跳ね返る（ゴール口をのぞく）
      if (ball.position.z > FIELD_Z - 0.45) { ball.position.z = FIELD_Z - 0.45; ballState.vz = -Math.abs(ballState.vz) * 0.7; }
      if (ball.position.z < -FIELD_Z + 0.45) { ball.position.z = -FIELD_Z + 0.45; ballState.vz = Math.abs(ballState.vz) * 0.7; }
      if (ball.position.x > FIELD_X + 0.45) {
        if (Math.abs(ball.position.z) < GOAL_HALF && ball.position.y < GOAL_HEIGHT) goalScored(true);
        else { ball.position.x = FIELD_X + 0.45; ballState.vx = -Math.abs(ballState.vx) * 0.7; }
      }
      if (ball.position.x < -FIELD_X - 0.45) {
        if (Math.abs(ball.position.z) < GOAL_HALF && ball.position.y < GOAL_HEIGHT) goalScored(false);
        else { ball.position.x = -FIELD_X - 0.45; ballState.vx = Math.abs(ballState.vx) * 0.7; }
      }
    }

    // --- 保持・奪取 ---
    state.stealCd = Math.max(0, state.stealCd - dt);
    if (state.passTimer > 0) state.passTimer -= dt;
    if (!ballState.owner) {
      // フリーのボールに一番近い選手がキープする
      const all = [...blue, ...red];
      let best = null, bd = 1.1;
      all.forEach((p) => {
        const d = Math.hypot(p.pos.x - ball.position.x, p.pos.z - ball.position.z);
        if (d < bd) { bd = d; best = p; }
      });
      if (best && Math.abs(ballState.vx) + Math.abs(ballState.vz) < 20) {
        ballState.owner = best;
        if (best.team === 'blue') state.active = best;
        if (state.passTarget === best) state.passTarget = null;
        updatePossession();
      }
    } else {
      const owner = ballState.owner;
      const foes = owner.team === 'blue' ? red : blue;
      if (state.stealCd <= 0) {
        const tackler = nearestTo(foes, ball.position.x, ball.position.z, false);
        if (tackler && Math.hypot(tackler.pos.x - ball.position.x, tackler.pos.z - ball.position.z) < 1.1) {
          ballState.owner = tackler;
          if (tackler.team === 'blue') state.active = tackler;
          state.stealCd = (DIFF[$('difficulty').value] || DIFF.normal).stealCd;
          sfx.kick(); updatePossession();
        }
      }
    }
    updateHUD();
  } else if (state.mode === 'celebrate') {
    state.celebrateT -= dt;
    if (state.celebrateT <= 0) { hideMessage(); kickoff(state.lastScorer === 'blue' ? 'red' : 'blue'); }
  }

  // --- 描画の同期 ---
  players.forEach((p) => {
    p.group.position.set(p.pos.x, 0, p.pos.z);
    // 体の向き：ボール方向を向く
    const lookX = ball.position.x - p.pos.x, lookZ = ball.position.z - p.pos.z;
    if (Math.hypot(lookX, lookZ) > 0.5) p.group.rotation.y = Math.atan2(lookX, lookZ);
    // 走っているときは少し上下に揺れる
    p.group.position.y = Math.abs(Math.sin(ts * 0.02 + p.num)) * 0.05;
  });
  ring.position.set(state.active.pos.x, 0.05, state.active.pos.z);
  ball.rotation.x += ballState.vx * dt * 0.5;
  ball.rotation.z -= ballState.vz * dt * 0.5;

  // --- カメラ：操作選手とボールの間を追いかける ---
  const tx = (state.active.pos.x * 0.35 + ball.position.x * 0.65);
  const tz = (state.active.pos.z * 0.35 + ball.position.z * 0.65);
  state.camTarget.lerp(new THREE.Vector3(tx, 0, tz), 1 - Math.exp(-4 * dt));
  camera.position.lerp(new THREE.Vector3(state.camTarget.x - 19, 15, state.camTarget.z), 1 - Math.exp(-4 * dt));
  camera.lookAt(state.camTarget.x + 5, 0, state.camTarget.z);

  renderer.render(scene, camera);
}

// ---------- ボタン ----------
$('startBtn').addEventListener('click', () => {
  ensureAudio();
  if (state.mode === 'idle' || state.mode === 'over') {
    state.scoreB = 0; state.scoreR = 0;
    state.matchLength = parseInt($('matchLength').value, 10);
    state.timeLeft = state.matchLength;
    kickoff('blue');
    $('startBtn').textContent = '試合中…';
  } else if (state.mode === 'paused') {
    state.mode = 'play'; hideMessage(); $('startBtn').textContent = '試合中…';
  }
});
$('pauseBtn').addEventListener('click', () => {
  if (state.mode === 'play') { state.mode = 'paused'; showMessage('一時停止中'); $('startBtn').textContent = '再開する'; }
  else if (state.mode === 'paused') { state.mode = 'play'; hideMessage(); $('startBtn').textContent = '試合中…'; }
});
$('restartBtn').addEventListener('click', () => {
  ensureAudio();
  state.scoreB = 0; state.scoreR = 0;
  state.matchLength = parseInt($('matchLength').value, 10);
  state.timeLeft = state.matchLength;
  kickoff('blue');
  $('startBtn').textContent = '試合中…';
});

window.addEventListener('resize', () => {
  camera.aspect = holder.clientWidth / holder.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(holder.clientWidth, holder.clientHeight);
});

resetPositions('blue');
state.mode = 'idle';
showMessage('「試合スタート」を押してね！');
updateHUD();
requestAnimationFrame(tick);
