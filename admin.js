// Eternity 管理画面 — 管理者専用。
// 管理者は r3815027@gmail.com のみ。それ以外はデータを見せない。
// 部屋の閲覧・削除に加えて、config（メンテナンス・質問・BAN）を管理する。
const ADMIN_EMAIL = 'r3815027@gmail.com';
const $ = id => document.getElementById(id);
const firebaseConfig = {apiKey:"AIzaSyCfqydG9N6dbmB9mz32TJCeTmrqdr1nb-8",authDomain:"futari-infinity.firebaseapp.com",projectId:"futari-infinity",storageBucket:"futari-infinity.firebasestorage.app",messagingSenderId:"1043800474616",appId:"1:1043800474616:web:e9d37610254433acba4c0d"};
let db = null, auth = null, currentRoom = null;
let roomsData = [];
let maint = {maintenance:false, message:''};
let qDoc = null; // config/questions {list, todayOverride}。null = まだ保存されていない
let bans = {uids:[], rooms:[], uidUntil:{}};
let appFeatures = {games:true, calls:true};

function showToast(msg){const t=$('toast');if(!t)return;t.textContent=msg;t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),3000)}
function esc(s){return String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function todayStr(){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); } // ローカル日付（アプリ側と合わせる）
function fmtRel(ts){
  if(!ts || typeof ts !== 'number')return '—';
  const diff = Date.now() - ts;
  if(diff < 60*1000)return 'たった今';
  if(diff < 60*60*1000)return Math.floor(diff/60000) + '分前';
  if(diff < 24*60*60*1000)return Math.floor(diff/3600000) + '時間前';
  return Math.floor(diff/86400000) + '日前';
}
function accessBadge(ts){
  if(!ts || typeof ts !== 'number')return '';
  const diff = Date.now() - ts;
  if(diff < 5*60*1000)return ' 🟢 アクティブ';
  if(diff < 24*60*60*1000)return ' 🟡 最近';
  return '';
}
function fmtTime(ts){
  if(!ts)return '—';
  const d = typeof ts === 'number' ? new Date(ts) : (ts.toDate ? ts.toDate() : new Date(ts));
  return isNaN(d) ? '—' : d.toLocaleString('ja-JP');
}

try{
  if(window.firebase && firebase.apps.length===0)firebase.initializeApp(firebaseConfig);
  if(window.firebase && firebase.apps.length>0){ db = firebase.firestore(); }
  if(window.firebase && firebase.auth)auth = firebase.auth();
}catch(e){ console.warn('Firebase init failed', e); }

function isAdmin(user){ return !!user && user.email === ADMIN_EMAIL; }

if(auth){
  auth.onAuthStateChanged(user=>{
    const st = $('adminStatus'), lo = $('adminLogout'), area = $('adminArea');
    if(!user){
      st.textContent = 'ログインしていません';
      lo.classList.add('hidden'); area.classList.add('hidden');
      return;
    }
    if(!isAdmin(user)){
      st.textContent = '管理者ではありません（' + user.email + '）';
      lo.classList.remove('hidden'); area.classList.add('hidden');
      return;
    }
    st.textContent = '管理者としてログイン中：' + user.email;
    lo.classList.remove('hidden'); area.classList.remove('hidden');
    loadRooms();
    loadConfig();
  });
}

$('adminGoogle').onclick = async ()=>{
  if(!auth){ showToast('ログイン機能が読み込めていません'); return; }
  const provider = new firebase.auth.GoogleAuthProvider();
  try{ await auth.signInWithPopup(provider); }
  catch(e){
    if(e && e.code === 'auth/popup-blocked'){
      try{ await auth.signInWithRedirect(provider); return; }catch(e2){ showToast('ログインできませんでした'); return; }
    }
    if(e && e.code === 'auth/operation-not-enabled')showToast('Googleログインがまだ有効になっていません');
    else showToast('ログインできませんでした');
  }
};
$('adminLogout').onclick = async ()=>{ if(auth)await auth.signOut(); };

async function loadRooms(){
  const list = $('roomList'), msg = $('adminMsg');
  list.innerHTML = '<p class="muted">読み込み中…</p>';
  if(!db){ list.innerHTML = '<p class="muted">読み込めませんでした（エラーコード：firestore-unavailable）。Firebaseの読み込みかネットを確認してね。</p>'; msg.textContent = 'エラー：firestore-unavailable'; return; }
  if(!auth || !auth.currentUser || !isAdmin(auth.currentUser)){ list.innerHTML = '<p class="muted">管理者としてログインすると部屋が表示されます。</p>'; return; }
  try{
    const snap = await db.collection('couples').get();
    $('roomCount').textContent = snap.size;
    if(snap.empty){ list.innerHTML = '<p class="muted">部屋はまだありません</p>'; msg.textContent=''; roomsData=[]; renderBanRooms(); renderUsers(); return; }
    const rows = [];
    snap.forEach(doc=>{
      const d = doc.data() || {};
      const msgCount = Array.isArray(d.messages) ? d.messages.length : 0;
      const updated = d.updatedAt ? fmtTime(d.updatedAt) : '—';
      rows.push({code: doc.id, msgCount, updated, data: d});
    });
    rows.sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));
    roomsData = rows;
    renderStats();
    renderAnnounce();
    renderNotifCheck();
    renderBanRooms();
    renderUsers();
    renderRoomList();
    msg.textContent = '';
    const _dbs = $('dbStatus'); if(_dbs)_dbs.textContent = '接続OK（' + new Date().toLocaleTimeString('ja-JP') + '）';
    renderDashboardExtras();
  }catch(e){
    console.warn('loadRooms failed', e);
    const code = (e && e.code) ? e.code : 'unknown';
    list.innerHTML = '<p class="muted">読み込めませんでした（エラーコード：' + esc(code) + '）。Firestoreの権限かネットを確認して、「一覧を更新する」を押してね。</p>';
    msg.textContent = 'エラー：' + code;
  }
}

function roomMatches(r, q){
  if(!q)return true;
  const ql = q.toLowerCase();
  if(String(r.code).toLowerCase().includes(ql))return true;
  const members = (r.data && r.data.members && typeof r.data.members === 'object') ? r.data.members : {};
  return Object.values(members).some(m=>((m && m.name) || '').toLowerCase().includes(ql) || ((m && m.email) || '').toLowerCase().includes(ql));
}
function renderRoomList(){
  const list = $('roomList'); if(!list)return;
  const q = ($('roomSearch') ? $('roomSearch').value.trim() : '');
  const rows = roomsData.filter(r=>roomMatches(r, q));
  if(!rows.length){ list.innerHTML = '<p class="muted">' + (q ? '条件に合う部屋がありません' : '部屋はまだありません') + '</p>'; return; }
  list.innerHTML = rows.map(r=>{
    const members = (r.data && r.data.members && typeof r.data.members === 'object') ? r.data.members : {};
    const mVals = Object.values(members);
    let mNames = mVals.map(m=>(m && m.name) || '').filter(Boolean).join('＆');
    if(!mNames){
      const legacy = [(r.data && r.data.myName) || '', (r.data && r.data.partnerName) || ''].filter(Boolean).join('＆');
      mNames = legacy || mVals.map(m=>(m && m.email) || '').filter(Boolean).join('＆') || '（名前なし）';
    }
    const lastSeen = Math.max(0, ...mVals.map(m=>(m && typeof m.lastSeen === 'number') ? m.lastSeen : 0));
    const pushN = (r.data && r.data.pushSubs && typeof r.data.pushSubs === 'object') ? Object.keys(r.data.pushSubs).length : 0;
    return '<div class="item">🏠 <b>' + esc(mNames) + '　' + esc(r.code.toUpperCase()) + '</b>' + accessBadge(lastSeen) +
      '<br><span class="muted">メッセージ ' + r.msgCount + '件 ／ 通知登録 ' + pushN + '件 ／ 更新：' + esc(r.updated) + ' ／ 最終アクセス：' + esc(fmtRel(lastSeen)) + '</span><br>' +
      '<button class="small" data-room="' + esc(r.code) + '">内容を見る</button>' +
      '<button class="small danger" data-room-del="' + esc(r.code) + '">削除</button></div>';
  }).join('');
  list.querySelectorAll('[data-room]').forEach(b=>b.onclick=()=>openRoom(b.dataset.room));
  list.querySelectorAll('[data-room-del]').forEach(b=>b.onclick=()=>deleteRoomCompletely(b.dataset.roomDel));
}
function renderStats(){
  const users = collectUsers();
  if($('userCount'))$('userCount').textContent = users.length;
  let totalMsg = 0, pushTotal = 0, activeRooms = 0;
  roomsData.forEach(r=>{
    totalMsg += r.msgCount || 0;
    if(r.data && r.data.pushSubs && typeof r.data.pushSubs === 'object')pushTotal += Object.keys(r.data.pushSubs).length;
    const members = (r.data && r.data.members && typeof r.data.members === 'object') ? r.data.members : {};
    const lastSeen = Math.max(0, ...Object.values(members).map(m=>(m && typeof m.lastSeen === 'number') ? m.lastSeen : 0));
    if(lastSeen && Date.now() - lastSeen < 24*60*60*1000)activeRooms++;
  });
  if($('totalMsgCount'))$('totalMsgCount').textContent = totalMsg;
  if($('pushCount'))$('pushCount').textContent = pushTotal;
  if($('activeRoomCount'))$('activeRoomCount').textContent = activeRooms;
}
const _rs = $('roomSearch'); if(_rs)_rs.addEventListener('input', renderRoomList);
const _us = $('userSearch'); if(_us)_us.addEventListener('input', renderUsers);

async function openRoom(code){
  currentRoom = code;
  $('detailCode').textContent = code.toUpperCase();
  $('roomSummary').innerHTML = '<p class="muted">読み込み中…</p>';
  $('roomData').textContent = '';
  $('roomDetailCard').classList.remove('hidden');
  try{
    const snap = await db.collection('couples').doc(code).get();
    if(!snap.exists){ $('roomSummary').innerHTML = '<p class="muted">この部屋はもうありません</p>'; return; }
    const d = snap.data() || {};
    const msgCount = Array.isArray(d.messages) ? d.messages.length : 0;
    const todoCount = Array.isArray(d.todos) ? d.todos.length : 0;
    const diaryCount = Array.isArray(d.diary) ? d.diary.length : 0;
    const members = (d.members && typeof d.members === 'object') ? d.members : {};
    const memberList = Object.keys(members).map(k=>{
      const m = members[k] || {};
      return '<div class="item">👤 ' + esc(m.name || '（名前なし）') + '　' + esc(m.email || '（メール不明）') + accessBadge(m.lastSeen) + '（最終アクセス：' + esc(fmtRel(m.lastSeen)) + '）' + tempBanButtonsHtml(k, m.name) + '</div>';
    });
    const names = memberList.length ? memberList.join('') : '（メンバー情報なし）';
    const pushN = (d.pushSubs && typeof d.pushSubs === 'object') ? Object.keys(d.pushSubs).length : 0;
    let mediaCount = '—';
    try{ const ms = await db.collection('couples').doc(code).collection('media').get(); mediaCount = ms.size; }catch(me){ mediaCount = '取得失敗（' + ((me && me.code) || 'unknown') + '）'; }
    $('roomSummary').innerHTML =
      '<p>' + names + '</p>' +
      '<p>メッセージ ' + msgCount + '件 ／ TODO ' + todoCount + '件 ／ 日記 ' + diaryCount + '件 ／ 写真・動画 ' + mediaCount + '件 ／ 通知登録 ' + pushN + '件</p>' +
      '<p class="muted">最終更新：' + esc(fmtTime(d.updatedAt)) + '</p>';
    wireTempBanButtons($('roomSummary'));
    // メッセージ一覧（新しい順ではなく、時系列で最新200件）
    const msgs = Array.isArray(d.messages) ? d.messages : [];
    const nameOf = uidKey=>{ const mm = members[uidKey] || {}; return mm.name || '（名前なし）'; };
    const msgBody = m=>{
      if(m.type === 'call')return '📞 ' + (m.callKind === 'video' ? 'ビデオ通話' : '通話') + '（' + esc(m.outcome || '') + (m.durationSec ? ' ' + Math.floor(m.durationSec / 60) + ':' + String(m.durationSec % 60).padStart(2, '0') : '') + '）';
      if(m.type === 'photo')return '📷 写真';
      if(m.type === 'video')return '🎬 動画';
      if(m.type === 'audio')return '🎤 音声メッセージ' + (m.duration ? '（' + m.duration + '秒）' : '');
      return esc(m.text || '');
    };
    const mv = $('roomMessages');
    if(mv){
      mv.innerHTML = msgs.length ? msgs.slice(-200).map(m=>'<div class="msg-line"><span class="muted">' + esc(m.ts ? fmtTime(m.ts) : (m.date || '')) + '</span> <b>' + esc(nameOf(m.from)) + '</b>：' + msgBody(m) + (m.replyTo ? ' <span class="muted">（返信）</span>' : '') + '</div>').join('') : '<p class="muted">メッセージはまだありません</p>';
      mv.scrollTop = mv.scrollHeight;
    }
    // 読み取り専用で全文表示（写真は同期されないので含まれません）
    $('roomData').textContent = JSON.stringify(d, null, 2);
    renderRoomManage(code, d);
  }catch(e){
    console.warn('openRoom failed', e);
    $('roomSummary').innerHTML = '<p class="muted">読み込めませんでした（エラーコード：' + esc((e && e.code) || 'unknown') + '）。Firestoreの権限かネットを確認してね。</p>';
  }
}

$('closeDetail').onclick = ()=>{ currentRoom = null; $('roomDetailCard').classList.add('hidden'); };
$('reloadRooms').onclick = ()=>loadRooms();
async function deleteRoomCompletely(code){
  if(!code)return;
  if(!confirm('部屋「' + String(code).toUpperCase() + '」を削除しますか？\nメッセージや日記など、この部屋のデータがすべて消えます。元に戻せません。'))return;
  if(!confirm('本当に削除しますか？（確認2回目）\n対象：' + String(code).toUpperCase()))return;
  try{
    const roomRef = db.collection('couples').doc(code);
    // 写真・動画（media と chunks）を消す
    const mediaSnap = await roomRef.collection('media').get();
    for(const md of mediaSnap.docs){
      const chunkSnap = await md.ref.collection('chunks').get();
      const batch = db.batch();
      chunkSnap.forEach(cd=>batch.delete(cd.ref));
      batch.delete(md.ref);
      await batch.commit();
    }
    // 通話（calls と候補サブコレクション）を消す
    const callSnap = await roomRef.collection('calls').get();
    for(const cd of callSnap.docs){
      for(const sub of ['callerCandidates','calleeCandidates']){
        const candSnap = await cd.ref.collection(sub).get();
        const batch = db.batch();
        candSnap.forEach(x=>batch.delete(x.ref));
        await batch.commit();
      }
      await cd.ref.delete();
    }
    await roomRef.delete();
    showToast('部屋を削除しました');
    logAdmin('action', '部屋を削除', String(code).toUpperCase());
    if(currentRoom === code){ $('roomDetailCard').classList.add('hidden'); currentRoom = null; }
    loadRooms();
  }catch(e){
    console.warn('delete room failed', e);
    showToast('削除できませんでした（' + ((e && e.code) || 'エラー') + '）。権限かネットを確認してね');
  }
}
$('deleteRoom').onclick = ()=>{ if(currentRoom)deleteRoomCompletely(currentRoom); };

// --- 部屋コードの変更 ---
// 部屋ドキュメントとサブコレクション（media/calls）を新しいコードへコピーしてから、古い方を消す。
async function copySub(fromDoc, toDoc, sub, nested){
  const snap = await fromDoc.collection(sub).get();
  for(const d of snap.docs){
    await toDoc.collection(sub).doc(d.id).set(d.data());
    for(const n of (nested || [])){
      const ns = await d.ref.collection(n).get();
      for(const nd of ns.docs)await toDoc.collection(sub).doc(d.id).collection(n).doc(nd.id).set(nd.data());
    }
  }
}
async function deleteSub(docRef, sub, nested){
  const snap = await docRef.collection(sub).get();
  for(const d of snap.docs){
    for(const n of (nested || [])){
      const ns = await d.ref.collection(n).get();
      const batch = db.batch();
      ns.forEach(nd=>batch.delete(nd.ref));
      if(!ns.empty)await batch.commit();
    }
    await d.ref.delete();
  }
}
$('changeRoomCode').onclick = async ()=>{
  const msgEl = $('changeCodeMsg');
  const setMsg = t=>{ if(msgEl)msgEl.textContent = t; };
  if(!currentRoom){ setMsg('まず部屋を選んでね'); return; }
  const raw = ($('newRoomCode').value || '').trim().toLowerCase();
  if(!/^[a-z0-9]{4,12}$/.test(raw)){ setMsg('コードは半角英数字4〜12文字で入力してね'); return; }
  const oldCode = currentRoom;
  if(raw === oldCode){ setMsg('今のコードと同じです'); return; }
  if(!confirm('部屋コードを「' + oldCode.toUpperCase() + '」から「' + raw.toUpperCase() + '」に変更しますか？\nデータはそのまま引き継がれますが、ふたりとも新しいコードで参加し直す必要があります。'))return;
  const btn = $('changeRoomCode'); btn.disabled = true; setMsg('変更中…（データ量によっては少し時間がかかります）');
  try{
    const oldRef = db.collection('couples').doc(oldCode);
    const newRef = db.collection('couples').doc(raw);
    const oldSnap = await oldRef.get();
    if(!oldSnap.exists){ setMsg('元の部屋が見つかりませんでした'); btn.disabled = false; return; }
    const newSnap = await newRef.get();
    if(newSnap.exists){ setMsg('そのコードは既に使われています。別のコードにしてね'); btn.disabled = false; return; }
    await newRef.set(oldSnap.data());
    await copySub(oldRef, newRef, 'media', ['chunks']);
    await copySub(oldRef, newRef, 'calls', ['callerCandidates', 'calleeCandidates']);
    const check = await newRef.get();
    if(!check.exists)throw new Error('copy-verify-failed');
    await deleteSub(oldRef, 'media', ['chunks']);
    await deleteSub(oldRef, 'calls', ['callerCandidates', 'calleeCandidates']);
    await oldRef.delete();
    // BANリストに古いコードがあれば新しいコードへ付け替える
    const bi = bans.rooms.map(x=>String(x).toLowerCase()).indexOf(oldCode);
    if(bi >= 0){ bans.rooms[bi] = raw; try{ await db.collection('config').doc('bans').set({uids: bans.uids, rooms: bans.rooms}); }catch(be){ console.warn('bans update failed', be); } }
    setMsg('コードを「' + raw.toUpperCase() + '」に変更しました。ふたりに新しいコードを伝えて、参加し直してもらってね。');
    showToast('部屋コードを変更しました');
    $('newRoomCode').value = '';
    await loadRooms();
    openRoom(raw);
  }catch(e){
    console.warn('change code failed', e);
    setMsg('変更できませんでした（' + ((e && e.code) || 'エラー') + '）。途中で止まった場合、データが両方のコードに残っていることがあります。部屋一覧で確認してね。');
  }
  btn.disabled = false;
};

// ---------- config 管理（メンテナンス・質問・BAN） ----------
// config/questions {list, todayOverride} / config/app {maintenance, message} / config/bans {uids, rooms}
// 書き込みは管理者のみ（Firestoreルール側で制限）。権限エラーは各カードに表示する。
const BUILTIN_QUESTIONS = ['初めて会ったとき、相手の第一印象は？','相手の好きなところを3つ教えて','ふたりで行きたい場所はどこ？','理想の休日の過ごし方は？','相手に直してほしいことはある？','一番の思い出は？','相手の料理で一番好きなのは？','10年後、ふたりはどうなっていたい？','相手のどんなところにキュンとした？','最近、相手にありがとうと思ったことは？','ふたりのルールを作るなら何？','相手の誕生日にしたいことは？','一緒にやってみたい趣味は？','相手の寝顔を見たことはある？','けんかしたとき、どう仲直りしたい？','相手の笑顔が一番好きな瞬間は？','ふたりで挑戦したいことは？','相手のことを一番に思い出すものは？','デートで一番楽しかったのは？','相手にサプライズするなら何？','ふたりの記念日にしたいことは？','相手の意外な一面は？','一緒に住むならどんな家がいい？','相手の手料理、点数をつけるなら？','ふたりで見たい映画は？','相手の声で好きな言葉は？','最近のふたりのニュースは？','相手と過ごす一番幸せな時間は？','ふたりの将来の夢は？','相手に今伝えたいことは？','初めてのデート、覚えてる？','相手のどんなところを尊敬してる？','相手と初めて手を繋いだとき、どんな気持ちだった？','ふたりで一番笑った出来事は？','相手の好きな食べ物、全部言える？','雨の日デート、どこに行きたい？','相手に似合うと思う色は？','ふたりで作りたい料理は？','相手の口癖、真似できる？','理想の朝ごはんはどんな感じ？','相手と行くなら、海と山どっち？','ふたりのテーマソングを決めるなら何？','相手の優しさに感動した瞬間は？','いつかふたりで飼いたいペットは？','相手の写真で一番好きなのはどれ？','ふたりで行きたい海外旅行先は？','相手に内緒で準備したいプレゼントは？','寝る前に相手に言いたい一言は？','ふたりで挑戦したいスポーツは？','相手の笑い声、どんな感じ？','思い出の場所にまた行くならどこ？','相手と一緒に見たい景色は？','ふたりの記念日プレゼント、理想は？','相手の好きな季節は？','一緒にカラオケで歌いたい曲は？','相手に甘えたいときはどんなとき？','ふたりで作るなら、どんなお弁当？','相手の頑張ってるところ、知ってる？','100年後も一緒にいたい理由は？','ふたりで見たい星空はどこで？','相手の手、どんな感触？','最近ふたりでハマってることは？','相手にありがとうを100回言うなら、最初は何？','ふたりの「いつもの場所」はどこ？'];

function permErrText(e){
  return '保存できませんでした。Firestoreの権限（configの書き込みは管理者のみ）かネットを確認してね' + (e && e.code ? '（' + e.code + '）' : '');
}

async function loadConfig(){
  try{
    const [appSnap, qSnap, banSnap] = await Promise.all([
      db.collection('config').doc('app').get(),
      db.collection('config').doc('questions').get(),
      db.collection('config').doc('bans').get(),
    ]);
    const ad = appSnap.exists ? (appSnap.data() || {}) : {};
    maint = {maintenance: !!ad.maintenance, message: ad.message || ''};
    appFeatures = {games: !(ad.features && ad.features.games === false), calls: !(ad.features && ad.features.calls === false)};
    renderMaint();
    renderFeatures();
    if(qSnap.exists){
      const qd = qSnap.data() || {};
      qDoc = {list: Array.isArray(qd.list) ? qd.list.filter(x=>typeof x==='string' && x.trim()) : [], todayOverride: (qd.todayOverride && typeof qd.todayOverride==='object') ? qd.todayOverride : null};
    }else qDoc = null;
    renderQuestions();
    const bd = banSnap.exists ? (banSnap.data() || {}) : {};
    bans = {uids: Array.isArray(bd.uids) ? bd.uids : [], rooms: Array.isArray(bd.rooms) ? bd.rooms : [], uidUntil: (bd.uidUntil && typeof bd.uidUntil === 'object' && !Array.isArray(bd.uidUntil)) ? bd.uidUntil : {}};
    renderBans();
  }catch(e){
    console.warn('loadConfig failed', e);
    const t = '読み込めませんでした。Firestoreの権限かネットを確認してね' + (e && e.code ? '（' + e.code + '）' : '');
    $('maintState').textContent = t;
    $('qOverrideState').textContent = t;
    $('banMsg').textContent = t;
  }
}

// --- メンテナンス ---
function renderMaint(){
  $('maintState').textContent = maint.maintenance ? '🛠️ メンテナンス中' : '通常運転';
  $('maintToggle').checked = !!maint.maintenance;
  if(document.activeElement !== $('maintMsg'))$('maintMsg').value = maint.message || '';
}
$('maintSave').onclick = async ()=>{
  const next = {maintenance: $('maintToggle').checked, message: $('maintMsg').value.trim()};
  try{
    await db.collection('config').doc('app').set(next, {merge:true});
    maint = next; renderMaint();
    $('maintSaveMsg').textContent = '保存しました';
    showToast(next.maintenance ? 'メンテナンス中にしました' : 'メンテナンスを終了しました');
  }catch(e){ console.warn('maint save failed', e); $('maintSaveMsg').textContent = permErrText(e); }
};

// --- 質問の管理 ---
function renderQuestions(){
  const listEl = $('qAdminList'), seedBtn = $('qSeedBtn'), ovEl = $('qOverrideState'), clearBtn = $('qClearOverride');
  if(!qDoc){
    ovEl.textContent = '質問リストはまだ保存されていません。アプリは内蔵の質問（' + BUILTIN_QUESTIONS.length + '問）を使っています。';
    seedBtn.classList.remove('hidden'); clearBtn.classList.add('hidden');
    listEl.innerHTML = '<p class="muted">「初期リストを保存する」で、内蔵の質問リストを保存して編集できるようにできます。</p>';
    return;
  }
  seedBtn.classList.add('hidden');
  const ov = qDoc.todayOverride;
  if(ov && ov.date === todayStr() && ov.question){
    ovEl.textContent = '今日の質問（指定中）：「' + ov.question + '」';
    clearBtn.classList.remove('hidden');
  }else{
    ovEl.textContent = '今日の指定はありません（日付で自動的に選ばれます）';
    clearBtn.classList.add('hidden');
  }
  listEl.innerHTML = qDoc.list.map((q,i)=>
    '<div class="item">' + (i+1) + '. ' + esc(q) + '<br>' +
    '<button class="small" data-qact="today" data-qidx="' + i + '">今日の質問に設定</button>' +
    '<button class="small danger" data-qact="del" data-qidx="' + i + '">削除</button></div>'
  ).join('') || '<p class="muted">質問がありません。追加してね。</p>';
  listEl.querySelectorAll('[data-qact]').forEach(b=>b.onclick=()=>questionAction(b.dataset.qact, parseInt(b.dataset.qidx,10)));
}
async function saveQuestions(msg){
  try{
    await db.collection('config').doc('questions').set({list: qDoc.list, todayOverride: qDoc.todayOverride || null});
    renderQuestions();
    $('qAdminMsg').textContent = msg || '保存しました';
  }catch(e){ console.warn('questions save failed', e); $('qAdminMsg').textContent = permErrText(e); }
}
async function questionAction(act, idx){
  if(!qDoc || !qDoc.list[idx])return;
  if(act === 'del'){
    if(!confirm('質問「' + qDoc.list[idx] + '」を削除しますか？'))return;
    qDoc.list.splice(idx, 1);
    await saveQuestions('質問を削除しました');
  }else if(act === 'today'){
    qDoc.todayOverride = {date: todayStr(), question: qDoc.list[idx]};
    await saveQuestions('今日の質問に設定しました');
    showToast('今日の質問を設定しました');
  }
}
$('qAddBtn').onclick = async ()=>{
  const v = $('qAddInput').value.trim();
  if(!v){ $('qAdminMsg').textContent = '質問を入力してね'; return; }
  if(!qDoc)qDoc = {list: [], todayOverride: null};
  qDoc.list.push(v);
  $('qAddInput').value = '';
  await saveQuestions('質問を追加しました');
};
$('qSeedBtn').onclick = async ()=>{
  qDoc = {list: [...BUILTIN_QUESTIONS], todayOverride: null};
  await saveQuestions('初期リストを保存しました（' + BUILTIN_QUESTIONS.length + '問）');
};
$('qClearOverride').onclick = async ()=>{
  if(!qDoc)return;
  qDoc.todayOverride = null;
  await saveQuestions('今日の指定を解除しました');
};

// --- BAN管理 ---
function renderBans(){
  const el = $('banList');
  const uids = bans.uids.map(u=>'<div class="item">👤 ' + esc(u) + ' <button class="small secondary" data-unban-uid="' + esc(u) + '">解除</button></div>').join('');
  const rooms = bans.rooms.map(r=>'<div class="item">🏠 部屋 ' + esc(String(r).toUpperCase()) + ' <button class="small secondary" data-unban-room="' + esc(r) + '">解除</button></div>').join('');
  el.innerHTML = (uids + rooms) || '<p class="muted">BAN中のユーザー・部屋はありません</p>';
  el.querySelectorAll('[data-unban-uid]').forEach(b=>b.onclick=()=>toggleBanUid(b.dataset.unbanUid));
  el.querySelectorAll('[data-unban-room]').forEach(b=>b.onclick=()=>toggleBanRoom(b.dataset.unbanRoom));
  renderBanRooms();
  renderUsers();
}
function renderBanRooms(){
  const el = $('banRoomList');
  if(!el)return;
  if(!roomsData.length){ el.innerHTML = '<p class="muted">部屋はまだありません</p>'; return; }
  el.innerHTML = roomsData.map(r=>{
    const roomBanned = bans.rooms.map(x=>String(x).toLowerCase()).includes(String(r.code).toLowerCase());
    const members = (r.data && r.data.members && typeof r.data.members === 'object') ? r.data.members : {};
    const mKeys = Object.keys(members);
    const mHtml = mKeys.length ? mKeys.map(uidKey=>{
      const m = members[uidKey] || {};
      const banned = bans.uids.includes(uidKey);
      return '<div class="item">👤 ' + esc(m.name || '（名前なし）') + '　' + esc(m.email || '（メール不明）') +
        '<br><span class="muted">uid: ' + esc(uidKey) + ' ／ 最終アクセス：' + esc(fmtTime(m.lastSeen)) + '</span>' +
        (banned ? ' <span class="pill">BAN中</span>' : '') +
        '<br><button class="small secondary" data-reset-email="' + esc(m.email || '') + '" data-reset-name="' + esc(m.name || '') + '">リセットメールを送る</button>' +
        '<button class="small ' + (banned ? 'secondary' : 'danger') + '" data-ban-uid="' + esc(uidKey) + '">' + (banned ? 'BANを解除する' : 'このユーザーをBANする') + '</button>' +
        tempBanButtonsHtml(uidKey, m.name) + '</div>';
    }).join('') : '<p class="muted">メンバー情報なし（旧バージョンで作られた部屋です）</p>';
    return '<div class="item">🏠 <b>' + esc(String(r.code).toUpperCase()) + '</b>' +
      (roomBanned ? ' <span class="pill">部屋BAN中</span>' : '') +
      '<br><button class="small ' + (roomBanned ? 'secondary' : 'danger') + '" data-ban-room="' + esc(r.code) + '">' + (roomBanned ? '部屋のBANを解除する' : 'この部屋をBANする') + '</button>' +
      mHtml + '</div>';
  }).join('');
  el.querySelectorAll('[data-ban-uid]').forEach(b=>b.onclick=()=>toggleBanUid(b.dataset.banUid));
  el.querySelectorAll('[data-ban-room]').forEach(b=>b.onclick=()=>toggleBanRoom(b.dataset.banRoom));
  el.querySelectorAll('[data-reset-email]').forEach(b=>b.onclick=()=>sendResetMail(b.dataset.resetEmail, b.dataset.resetName));
  wireTempBanButtons(el);
}
async function saveBans(msg){
  try{
    await db.collection('config').doc('bans').set({uids: bans.uids, rooms: bans.rooms, uidUntil: bans.uidUntil || {}});
    renderBans();
    $('banMsg').textContent = msg || '保存しました';
  }catch(e){ console.warn('bans save failed', e); $('banMsg').textContent = permErrText(e); }
}
function tempBanRemain(uid){ const until = (bans.uidUntil || {})[uid] || 0; const ms = until - Date.now(); return ms > 0 ? ms : 0; }
function fmtRemain(ms){ const min = Math.ceil(ms / 60000); if(min < 60)return 'あと' + min + '分'; const hh = Math.floor(min / 60); if(hh < 24)return 'あと' + hh + '時間' + (min % 60 ? ' ' + (min % 60) + '分' : ''); return 'あと' + Math.floor(hh / 24) + '日'; }
async function tempBanUid(uid, name, hours){
  if(!uid)return;
  const label = name ? '「' + name + '」さん' : 'このユーザー';
  if(!confirm(label + ' を ' + hours + '時間の一時BANにしますか？\n期限が来ると自動で使えるようになります。'))return;
  if(!bans.uidUntil)bans.uidUntil = {};
  bans.uidUntil[uid] = Date.now() + hours * 3600 * 1000;
  await saveBans('一時BANにしました（' + hours + '時間）');
  showToast('一時BANにしました');
  renderUsers();
}
async function liftTempBan(uid){
  if(!bans.uidUntil)return;
  delete bans.uidUntil[uid];
  await saveBans('一時BANを解除しました');
  showToast('一時BANを解除しました');
  renderUsers();
}
function tempBanButtonsHtml(uid, name){
  const remain = tempBanRemain(uid);
  if(remain > 0)return ' <span class="pill">一時BAN中（' + esc(fmtRemain(remain)) + '）</span><br><button class="small secondary" data-temp-lift="' + esc(uid) + '">一時BANを解除する</button>';
  return '<br><button class="small secondary" data-temp-ban="' + esc(uid) + '" data-temp-name="' + esc(name || '') + '" data-temp-hours="1">一時BAN 1時間</button>' +
    '<button class="small secondary" data-temp-ban="' + esc(uid) + '" data-temp-name="' + esc(name || '') + '" data-temp-hours="24">一時BAN 24時間</button>';
}
function wireTempBanButtons(root){
  if(!root)return;
  root.querySelectorAll('[data-temp-ban]').forEach(b=>b.onclick=()=>tempBanUid(b.dataset.tempBan, b.dataset.tempName || '', parseInt(b.dataset.tempHours || '24', 10)));
  root.querySelectorAll('[data-temp-lift]').forEach(b=>b.onclick=()=>liftTempBan(b.dataset.tempLift));
}
async function toggleBanUid(uidKey){
  const i = bans.uids.indexOf(uidKey);
  if(i >= 0){ bans.uids.splice(i, 1); await saveBans('ユーザーのBANを解除しました'); showToast('BANを解除しました'); }
  else{
    if(!confirm('このユーザー（' + uidKey + '）をBANしますか？\nアプリを使えなくなります。'))return;
    bans.uids.push(uidKey); await saveBans('ユーザーをBANしました'); showToast('BANしました');
  }
}
async function toggleBanRoom(code){
  const c = String(code).toLowerCase();
  const i = bans.rooms.map(x=>String(x).toLowerCase()).indexOf(c);
  if(i >= 0){ bans.rooms.splice(i, 1); await saveBans('部屋のBANを解除しました'); showToast('部屋のBANを解除しました'); }
  else{
    if(!confirm('部屋「' + c.toUpperCase() + '」をBANしますか？\nこの部屋のふたりはアプリを使えなくなります。'))return;
    bans.rooms.push(c); await saveBans('部屋をBANしました'); showToast('部屋をBANしました');
  }
}

// --- ユーザー管理 ---
// 全ての部屋のメンバー記録（members）を uid でまとめて、ユーザー一覧にする。
// パスワードはハッシュ化されているため、管理者でも見ることはできない。再設定メールを送るのが唯一の方法。
function collectUsers(){
  const map = new Map();
  const msgCounts = {};
  roomsData.forEach(r=>{
    const msgs = Array.isArray(r.data && r.data.messages) ? r.data.messages : [];
    msgs.forEach(m=>{ if(m && m.from)msgCounts[m.from] = (msgCounts[m.from] || 0) + 1; });
  });
  roomsData.forEach(r=>{
    const members = (r.data && r.data.members && typeof r.data.members === 'object') ? r.data.members : {};
    Object.keys(members).forEach(uidKey=>{
      const m = members[uidKey] || {};
      const seen = typeof m.lastSeen === 'number' ? m.lastSeen : 0;
      const cur = map.get(uidKey);
      if(!cur){
        map.set(uidKey, {uid: uidKey, name: m.name || '', email: m.email || '', birth: m.birth || '', avatar: m.avatar || '', rooms: [r.code], lastSeen: seen, msgCount: msgCounts[uidKey] || 0});
      }else{
        if(!cur.rooms.includes(r.code))cur.rooms.push(r.code);
        if(seen > cur.lastSeen){ cur.lastSeen = seen; if(m.name)cur.name = m.name; if(m.email)cur.email = m.email; if(m.birth)cur.birth = m.birth; if(m.avatar)cur.avatar = m.avatar; }
      }
    });
  });
  return [...map.values()].sort((a,b)=>b.lastSeen - a.lastSeen);
}
function renderUsers(){
  const el = $('userList');
  if(!el)return;
  const q = ($('userSearch') ? $('userSearch').value.trim().toLowerCase() : '');
  const users = collectUsers().filter(u=>!q || (u.name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q) || u.rooms.some(c=>String(c).toLowerCase().includes(q)));
  if(!users.length){ el.innerHTML = '<p class="muted">' + (q ? '条件に合うユーザーがいません' : 'ユーザー情報はまだありません（部屋のメンバー記録が届くと表示されます）') + '</p>'; return; }
  el.innerHTML = users.map(u=>{
    const banned = bans.uids.includes(u.uid);
    return '<div class="item">👤 <b>' + esc(u.name || '（名前なし）') + '</b>　' + esc(u.email || '（メール不明）') + accessBadge(u.lastSeen) +
      (banned ? ' <span class="pill">BAN中</span>' : '') +
      '<br><span class="muted">uid: ' + esc(u.uid) + '</span>' +
      '<br><span class="muted">部屋：' + u.rooms.map(c=>esc(String(c).toUpperCase())).join('、') + ' ／ 最終アクセス：' + esc(fmtTime(u.lastSeen)) + '（' + esc(fmtRel(u.lastSeen)) + '）</span>' +
      '<br><span class="muted">誕生日：' + esc(u.birth || '—') + ' ／ 送信メッセージ：' + (u.msgCount || 0) + '件</span>' +
      '<br><button class="small secondary" data-user-edit="' + esc(u.uid) + '" data-user-room="' + esc(u.rooms[0] || '') + '" data-user-name="' + esc(u.name || '') + '">情報を編集</button>' +
      '<button class="small secondary" data-user-log="' + esc(u.uid) + '" data-user-name="' + esc(u.name || '') + '">ログイン履歴</button>' +
      '<button class="small secondary" data-user-reset="' + esc(u.email || '') + '" data-user-name="' + esc(u.name || '') + '">リセットメールを送る</button>' +
      '<button class="small ' + (banned ? 'secondary' : 'danger') + '" data-user-ban="' + esc(u.uid) + '">' + (banned ? 'BANを解除する' : 'このユーザーをBANする') + '</button>' +
      '<button class="small danger" data-user-del="' + esc(u.uid) + '" data-user-name="' + esc(u.name || '') + '">記録を削除</button>' +
      tempBanButtonsHtml(u.uid, u.name) + '</div>';
  }).join('');
  el.querySelectorAll('[data-user-edit]').forEach(b=>b.onclick=()=>editUserProfile(b.dataset.userEdit, b.dataset.userRoom, b.dataset.userName));
  el.querySelectorAll('[data-user-log]').forEach(b=>b.onclick=()=>showLoginLog(b.dataset.userLog, b.dataset.userName));
  el.querySelectorAll('[data-user-reset]').forEach(b=>b.onclick=()=>sendResetMail(b.dataset.userReset, b.dataset.userName));
  el.querySelectorAll('[data-user-ban]').forEach(b=>b.onclick=()=>toggleBanUid(b.dataset.userBan));
  el.querySelectorAll('[data-user-del]').forEach(b=>b.onclick=()=>deleteUserRecord(b.dataset.userDel, b.dataset.userName));
  wireTempBanButtons(el);
}
async function deleteUserRecord(uid, name){
  if(!uid)return;
  const label = name ? '「' + name + '」さん' : 'このユーザー';
  if(!confirm(label + ' の記録を、すべての部屋から削除しますか？\n（メンバー記録・通知登録・既読が消え、一覧からも消えます。ログイン用のアカウント自体は残ります）'))return;
  if(!confirm('本当に削除しますか？（確認2回目）'))return;
  const del = firebase.firestore.FieldValue.delete();
  let done = 0, failed = 0;
  for(const r of roomsData){
    const d = r.data || {};
    const has = (d.members && d.members[uid]) || (d.pushSubs && d.pushSubs[uid]) || (d.lastRead && d.lastRead[uid]);
    if(!has)continue;
    try{
      await db.collection('couples').doc(r.code).update({ ['members.' + uid]: del, ['pushSubs.' + uid]: del, ['lastRead.' + uid]: del });
      done++;
    }catch(e){ console.warn('delete user record failed', r.code, e); failed++; }
  }
  if(bans.uids.includes(uid)){ bans.uids = bans.uids.filter(x=>x !== uid); saveBans(); }
  showToast(failed ? ('一部の部屋で削除できませんでした（成功 ' + done + ' 部屋）') : 'ユーザーの記録を削除しました');
  if(!failed)logAdmin('action', 'ユーザーの記録を削除', name || uid);
  loadRooms();
}
async function sendResetMail(email, name){
  const msgEl = $('userMsg');
  const set = t=>{ if(msgEl)msgEl.textContent = t; };
  if(!auth){ showToast('ログイン機能が読み込めていません'); return; }
  if(!email){ showToast('このユーザーはメールアドレスが記録されていません'); set('メールアドレスが記録されていないユーザーには送れません。'); return; }
  if(!confirm((name ? '「' + name + '」さん（' + email + '）' : email) + ' にパスワード再設定メールを送りますか？'))return;
  try{
    await auth.sendPasswordResetEmail(email);
    set(email + ' にパスワード再設定メールを送りました');
    showToast('再設定メールを送りました');
  }catch(e){
    console.warn('reset mail failed', e);
    const c = (e && e.code) || '';
    if(c === 'auth/user-not-found')set('そのメールアドレスのアカウントが見つかりませんでした（Googleログインのユーザーの可能性があります）');
    else if(c === 'auth/invalid-email')set('メールアドレスの形が正しくありません');
    else if(c === 'auth/too-many-requests')set('試行が多すぎます。少し待ってから試してね');
    else set('メールを送れませんでした。ネットを確認してね' + (c ? '（' + c + '）' : ''));
  }
}

// ---------- お知らせ一斉送信 ----------
const PUSH_WORKER_URL = 'https://eternity-push.eternity-73a2e8d5.workers.dev';
function collectPushSubs(){
  const byEndpoint = {};
  roomsData.forEach(r=>{
    const subs = (r.data && r.data.pushSubs && typeof r.data.pushSubs === 'object') ? r.data.pushSubs : {};
    Object.values(subs).forEach(s=>{
      if(s && s.endpoint && s.keys && s.keys.p256dh && s.keys.auth)byEndpoint[s.endpoint] = s;
    });
  });
  return Object.values(byEndpoint);
}
function renderAnnounce(){
  const el = $('announceCount'); if(!el)return;
  el.textContent = collectPushSubs().length;
}
async function sendBroadcast(){
  const title = ($('announceTitle').value || '').trim() || '📢 Eternityからのお知らせ';
  const body = ($('announceBody').value || '').trim();
  const msg = $('announceMsg'), btn = $('announceSend');
  if(!body){ msg.textContent = '本文を入力してね'; return; }
  const subs = collectPushSubs();
  if(!subs.length){ msg.textContent = '送信先がありません（通知を登録している端末がありません）'; return; }
  if(!confirm('全員（' + subs.length + '件の端末）にこのお知らせを送りますか？\n\nタイトル：' + title + '\n本文：' + body))return;
  if(!confirm('本当に送信しますか？（確認2回目）\n送信は取り消せません。'))return;
  btn.disabled = true;
  let ok = 0, ng = 0;
  try{
    let token = await auth.currentUser.getIdToken();
    for(let i = 0; i < subs.length; i++){
      msg.textContent = '送信中… ' + (i + 1) + ' / ' + subs.length;
      const doFetch = tok => fetch(PUSH_WORKER_URL + '/notify', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok},
        body: JSON.stringify({subscription: subs[i], title, body})
      });
      try{
        let res = await doFetch(token);
        if(res.status === 401){ token = await auth.currentUser.getIdToken(true); res = await doFetch(token); }
        if(res.ok)ok++; else ng++;
      }catch(e){ ng++; }
    }
    msg.textContent = '送信完了：成功 ' + ok + ' 件／失敗 ' + ng + ' 件';
    showToast('お知らせを送信しました（成功 ' + ok + ' 件）');
    logAdmin('broadcast', 'お知らせ送信', title + '｜' + body.slice(0, 60) + '（成功' + ok + '件／失敗' + ng + '件）');
  }catch(e){
    console.warn('broadcast failed', e);
    msg.textContent = '送信できませんでした。ログイン状態とネットを確認してね';
  }
  btn.disabled = false;
}
const _ab = $('announceSend'); if(_ab)_ab.onclick = sendBroadcast;

// ---------- 通知チェック（端末ごとの登録確認＋テスト送信） ----------
let notifRows = [];
function collectNotifRows(){
  const seen = new Set(), rows = [];
  roomsData.forEach(r=>{
    const members = (r.data && r.data.members && typeof r.data.members === 'object') ? r.data.members : {};
    const subs = (r.data && r.data.pushSubs && typeof r.data.pushSubs === 'object') ? r.data.pushSubs : {};
    Object.keys(subs).forEach(uid=>{
      const s = subs[uid];
      if(!s || !s.endpoint || !s.keys || seen.has(s.endpoint))return;
      seen.add(s.endpoint);
      const m = members[uid] || {};
      let host = ''; try{ host = new URL(s.endpoint).host; }catch(e){}
      rows.push({room: r.code, uid, name: m.name || '', email: m.email || '', host, sub: s});
    });
  });
  return rows;
}
function renderNotifCheck(){
  const list = $('notifList'), sum = $('notifSummary');
  if(!list || !sum)return;
  notifRows = collectNotifRows();
  sum.innerHTML = '登録端末：<b>' + notifRows.length + '</b> 件';
  if(!notifRows.length){ list.innerHTML = '<p class="muted">通知を登録している端末はありません</p>'; return; }
  list.innerHTML = notifRows.map((r, i)=>'<div class="item"><b>' + esc(r.name || '（名前なし）') + '</b> <span class="muted">' + esc(r.email || '') + '</span><br><span class="muted">部屋：' + esc(String(r.room).toUpperCase()) + '／送信先：' + esc(r.host) + '</span> <button class="small" data-notif-test="' + i + '">テスト送信</button> <span class="muted" id="notifRes' + i + '"></span></div>').join('');
  list.querySelectorAll('[data-notif-test]').forEach(b=>b.onclick = ()=>sendNotifTest(parseInt(b.dataset.notifTest, 10), b));
}
async function sendNotifTest(i, btn){
  const row = notifRows[i]; if(!row)return;
  const resEl = $('notifRes' + i);
  btn.disabled = true; if(resEl)resEl.textContent = '送信中…';
  try{
    let token = await auth.currentUser.getIdToken();
    const doFetch = tok => fetch(PUSH_WORKER_URL + '/notify', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok},
      body: JSON.stringify({subscription: row.sub, title: '🔔 通知テスト', body: '管理画面からのテスト通知です。届いていればOKです'})
    });
    let res = await doFetch(token);
    if(res.status === 401){ token = await auth.currentUser.getIdToken(true); res = await doFetch(token); }
    if(resEl)resEl.textContent = res.ok ? '✅ 送信成功（HTTP ' + res.status + '）' : '❌ 失敗（HTTP ' + res.status + '）';
  }catch(e){
    if(resEl)resEl.textContent = '❌ 失敗（通信エラー）';
  }
  btn.disabled = false;
}

// ---------- 部屋の詳細管理（記念日・予定・日記・アルバム・回答・エラー） ----------
const adminMediaCache = new Map();
let mngAlbumAction = null;
function roomDataOf(code){
  const r = roomsData.find(x=>x.code === code);
  return (r && r.data) || {};
}
async function adminSetRoomFields(code, fields, sections){
  const r = roomsData.find(x=>x.code === code);
  const cur = (r && r.data) || {};
  const ts = {...(cur._sectionTs || {})};
  const now = Date.now();
  (sections || []).forEach(s=>{ ts[s] = now; });
  await db.collection('couples').doc(code).set(adminSanitize({...fields, _sectionTs: ts, updatedAt: now}), {merge: true});
  if(r){ Object.assign(r.data, fields); r.data._sectionTs = ts; r.data.updatedAt = now; }
}
async function adminLoadPhoto(code, mediaId){
  const key = code + '/' + mediaId;
  if(adminMediaCache.has(key))return adminMediaCache.get(key);
  const ref = db.collection('couples').doc(code).collection('media').doc(mediaId);
  const ms = await ref.get();
  if(!ms.exists)throw new Error('not found');
  const meta = ms.data() || {};
  if(meta.type && meta.type !== 'photo')throw new Error('not photo');
  let b64 = '';
  const n = typeof meta.chunks === 'number' ? meta.chunks : 0;
  for(let i = 0; i < n; i++){
    const cs = await ref.collection('chunks').doc(String(i).padStart(4, '0')).get();
    if(!cs.exists)throw new Error('chunk missing');
    b64 += (cs.data() || {}).data || '';
  }
  const url = 'data:image/jpeg;base64,' + b64;
  adminMediaCache.set(key, url);
  return url;
}
async function adminUploadMedia(code, mediaId, meta, b64){
  const ref = db.collection('couples').doc(code).collection('media').doc(mediaId);
  const chunks = [];
  for(let i = 0; i < b64.length; i += 700000)chunks.push(b64.slice(i, i + 700000));
  await ref.set(adminSanitize({...meta, chunks: chunks.length}));
  for(let i = 0; i < chunks.length; i++)await ref.collection('chunks').doc(String(i).padStart(4, '0')).set({data: chunks[i]});
}
async function adminDeleteMedia(code, mediaId){
  try{
    const ref = db.collection('couples').doc(code).collection('media').doc(mediaId);
    const cs = await ref.collection('chunks').get();
    const batch = db.batch();
    cs.forEach(d=>batch.delete(d.ref));
    batch.delete(ref);
    await batch.commit();
    adminMediaCache.delete(code + '/' + mediaId);
  }catch(e){ console.warn('admin media delete failed', e); }
}
function adminCompressPhoto(file){
  return new Promise((resolve, reject)=>{
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = ()=>{
      try{
        let w = img.naturalWidth, h = img.naturalHeight;
        const scale = Math.min(1, 1280 / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale)); h = Math.max(1, Math.round(h * scale));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        let q = 0.8;
        const attempt = ()=>{
          cv.toBlob(async blob=>{
            if(!blob){ URL.revokeObjectURL(url); reject(new Error('encode failed')); return; }
            if(blob.size < 900000 || q <= 0.45){
              const b64 = await new Promise((res, rej)=>{ const rd = new FileReader(); rd.onload = ()=>{ const s = String(rd.result || ''); res(s.slice(s.indexOf(',') + 1)); }; rd.onerror = rej; rd.readAsDataURL(blob); });
              URL.revokeObjectURL(url);
              resolve({b64, w, h, size: blob.size});
            }else{ q -= 0.2; attempt(); }
          }, 'image/jpeg', q);
        };
        attempt();
      }catch(e){ URL.revokeObjectURL(url); reject(e); }
    };
    img.onerror = e=>{ URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}
function diaryListHtml(diary){
  return diary.length ? diary.map(x=>'<div class="item"><b>' + esc(x.title || '無題') + '</b> <span class="muted">' + esc(x.date || '') + ' ' + esc(x.mood || '') + (x.name ? ' ' + esc(x.name) : '') + '</span><div>' + esc(x.body || '') + '</div><button class="small secondary" data-mng="diary-edit" data-id="' + esc(x.id || '') + '">編集</button> <button class="small danger" data-mng="diary-del" data-id="' + esc(x.id || '') + '">削除</button></div>').join('') : '<p class="muted">日記はありません</p>';
}
function renderRoomManage(code, freshData){
  const box = $('roomManage');
  if(!box)return;
  const r = roomsData.find(x=>x.code === code);
  if(r && freshData)r.data = freshData;
  const d = roomDataOf(code);
  const members = (d.members && typeof d.members === 'object') ? d.members : {};
  const names = Object.values(members).map(m=>m.name).filter(Boolean);
  let days = '—';
  if(d.anniv){ const t = new Date(d.anniv + 'T00:00:00'); if(!isNaN(t))days = String(Math.floor((Date.now() - t.getTime()) / 86400000) + 1) + '日'; }
  const annis = Array.isArray(d.annis) ? d.annis : [];
  const events = (Array.isArray(d.events) ? d.events.slice() : []).sort((a, b)=>String(a.date).localeCompare(String(b.date)));
  const diary = (Array.isArray(d.diary) ? d.diary.slice() : []).sort((a, b)=>String(b.date).localeCompare(String(a.date)));
  const album = (Array.isArray(d.albumPhotos) ? d.albumPhotos.slice() : []).sort((a, b)=>((b.ts || 0) - (a.ts || 0)));
  const answers = (Array.isArray(d.answers) ? d.answers.slice() : []).reverse();
  const errors = (Array.isArray(d.clientErrors) ? d.clientErrors.slice() : []).reverse();
  let h = '';
  h += '<h3>💑 ふたりの情報</h3><p class="muted">' + names.map(esc).join(' 💕 ') + '（交際 ' + days + '）</p>';
  h += '<div class="row"><label>交際開始日 <input type="date" id="mngAnniv" value="' + esc(d.anniv || '') + '"></label><button class="small" data-mng="anniv">保存する</button></div>';
  h += '<h3>🎂 記念日</h3>' + (annis.length ? annis.map(a=>'<div class="item">' + esc(a.name || '') + ' <span class="muted">' + esc(a.date || '') + '</span> <button class="small danger" data-mng="anni-del" data-id="' + esc(a.id || '') + '">削除</button></div>').join('') : '<p class="muted">記念日はありません</p>');
  h += '<div class="row"><input id="mngAnniName" placeholder="記念日の名前"><input type="date" id="mngAnniDate"><button class="small" data-mng="anni-add">追加する</button></div>';
  h += '<h3>📅 予定（' + events.length + '件）</h3>' + (events.length ? events.map(ev=>'<div class="item"><span class="muted">' + esc(ev.date || '') + '</span> <span class="pill">' + esc(ev.kind || 'その他') + '</span> ' + esc(ev.title || '') + ' <button class="small secondary" data-mng="ev-edit" data-id="' + esc(ev.id || '') + '">編集</button> <button class="small danger" data-mng="ev-del" data-id="' + esc(ev.id || '') + '">削除</button></div>').join('') : '<p class="muted">予定はありません</p>');
  h += '<div class="row"><input type="date" id="mngEvDate"><input id="mngEvTitle" placeholder="予定のタイトル"><select id="mngEvKind"><option>デート</option><option>記念日</option><option>誕生日</option><option>その他</option></select><button class="small" data-mng="ev-add">追加する</button></div>';
  h += '<h3>📖 日記（' + diary.length + '件）</h3><div class="row"><input id="mngDiarySearch" placeholder="日記を検索（タイトル・本文）"></div><div id="mngDiaryList">' + diaryListHtml(diary) + '</div>';
  h += '<h3>📷 アルバム（' + album.length + '枚）</h3><div class="row"><button class="small" data-mng="album-add">写真を追加</button><button class="small danger" data-mng="album-clear">アルバムをすべて削除</button></div><input type="file" id="mngAlbumFile" accept="image/*" class="hidden"><div class="albumgrid">' + (album.length ? album.map(p=>'<div><div data-adm-album="' + esc(p.mediaId || '') + '" style="min-height:60px"><span class="muted">読み込み中…</span></div><div>' + esc(p.comment || '') + ' <span class="muted">' + esc(p.date || '') + '</span></div><button class="small secondary" data-mng="album-comment" data-id="' + esc(p.id || '') + '">コメント</button> <button class="small secondary" data-mng="album-replace" data-id="' + esc(p.id || '') + '">差し替え</button> <button class="small secondary" data-mng="album-up" data-id="' + esc(p.id || '') + '">↑</button> <button class="small secondary" data-mng="album-down" data-id="' + esc(p.id || '') + '">↓</button> <button class="small danger" data-mng="album-del" data-id="' + esc(p.id || '') + '">削除</button></div>').join('') : '<p class="muted">写真はありません</p>') + '</div>';
  h += '<h3>❓ 質問の回答履歴（最新50件）</h3>' + (answers.length ? answers.slice(0, 50).map(a=>'<div class="item"><span class="muted">' + esc(a.date || '') + '</span> <b>' + esc(a.name || '') + '</b><br>Q：' + esc(a.q || '') + '<br>A：' + esc(a.a || '') + '</div>').join('') : '<p class="muted">回答はまだありません</p>');
  h += '<h3>⚠️ エラーログ</h3>' + (errors.length ? errors.slice(0, 20).map(e=>'<div class="item"><span class="muted">' + esc(fmtTime(e.at)) + '</span> ' + esc(e.msg || '') + '</div>').join('') : '<p class="muted">エラーは記録されていません</p>');
  box.innerHTML = h;
  box.querySelectorAll('[data-adm-album]').forEach(el=>{
    adminLoadPhoto(code, el.dataset.admAlbum).then(url=>{ el.innerHTML = '<img src="' + url + '" style="width:100%;border-radius:12px">'; }).catch(()=>{ el.innerHTML = '<span class="muted">読み込めませんでした</span>'; });
  });
  const ds = $('mngDiarySearch');
  if(ds)ds.addEventListener('input', ()=>{
    const q = ds.value.trim().toLowerCase();
    const list = (Array.isArray(roomDataOf(code).diary) ? roomDataOf(code).diary.slice() : []).sort((a, b)=>String(b.date).localeCompare(String(a.date))).filter(x=>!q || String(x.title || '').toLowerCase().includes(q) || String(x.body || '').toLowerCase().includes(q));
    $('mngDiaryList').innerHTML = diaryListHtml(list);
    wireMngButtons(code);
  });
  const af = $('mngAlbumFile');
  if(af)af.onchange = ()=>{ const f = af.files[0]; af.value = ''; if(f)handleMngAlbumFile(code, f); };
  wireMngButtons(code);
}
async function handleMngAlbumFile(code, file){
  const act = mngAlbumAction; mngAlbumAction = null;
  if(!act)return;
  try{
    showToast('写真をアップロード中…');
    const cp = await adminCompressPhoto(file);
    if(act.type === 'add'){
      const mediaId = adminUid();
      await adminUploadMedia(code, mediaId, {type: 'photo', album: true, createdBy: 'admin', createdAt: Date.now(), w: cp.w, h: cp.h, mime: 'image/jpeg', size: cp.size}, cp.b64);
      const d = roomDataOf(code);
      const photos = (Array.isArray(d.albumPhotos) ? d.albumPhotos.slice() : []);
      photos.push({id: adminUid(), mediaId, comment: '', date: todayStr(), ts: Date.now(), by: 'admin'});
      await adminSetRoomFields(code, {albumPhotos: photos}, ['album']);
      logAdmin('action', 'アルバムに写真を追加', '部屋 ' + String(code).toUpperCase());
    }else if(act.type === 'replace'){
      const d = roomDataOf(code);
      const entry = (d.albumPhotos || []).find(p=>p.id === act.id);
      if(!entry)throw new Error('not found');
      await adminDeleteMedia(code, entry.mediaId);
      await adminUploadMedia(code, entry.mediaId, {type: 'photo', album: true, createdBy: 'admin', createdAt: Date.now(), w: cp.w, h: cp.h, mime: 'image/jpeg', size: cp.size}, cp.b64);
      logAdmin('action', 'アルバムの写真を差し替え', '部屋 ' + String(code).toUpperCase());
    }
    showToast('写真を保存しました');
  }catch(e){ console.warn('album file failed', e); showToast('保存できませんでした。ネットを確認してね'); }
  renderRoomManage(code);
}
async function albumReorder(code, id, dir){
  const d = roomDataOf(code);
  const photos = (Array.isArray(d.albumPhotos) ? d.albumPhotos.slice() : []);
  const sorted = photos.slice().sort((a, b)=>((b.ts || 0) - (a.ts || 0)));
  const idx = sorted.findIndex(p=>p.id === id);
  const j = idx + dir;
  if(idx < 0 || j < 0 || j >= sorted.length)return;
  const a = sorted[idx], b = sorted[j];
  const t = a.ts; a.ts = b.ts; b.ts = t;
  try{ await adminSetRoomFields(code, {albumPhotos: photos}, ['album']); }catch(e){ showToast('並び替えできませんでした'); }
  renderRoomManage(code);
}
function wireMngButtons(code){
  const box = $('roomManage');
  if(!box)return;
  box.querySelectorAll('[data-mng]').forEach(btn=>{
    if(btn._wired)return;
    btn._wired = true;
    btn.onclick = async ()=>{
      const act = btn.dataset.mng, id = btn.dataset.id || '';
      const d = roomDataOf(code);
      try{
        if(act === 'anniv'){
          const v = ($('mngAnniv').value || '').trim();
          await adminSetRoomFields(code, {anniv: v}, ['profile']);
          showToast('交際開始日を保存しました');
          logAdmin('action', '交際開始日を変更', '部屋 ' + String(code).toUpperCase() + ' → ' + v);
        }else if(act === 'anni-add'){
          const name = ($('mngAnniName').value || '').trim(), date = $('mngAnniDate').value;
          if(!name || !date){ showToast('名前と日付を入れてね'); return; }
          const annis = (Array.isArray(d.annis) ? d.annis.slice() : []);
          annis.push({id: adminUid(), name, date});
          await adminSetRoomFields(code, {annis}, ['annis']);
          showToast('記念日を追加しました');
        }else if(act === 'anni-del'){
          if(!confirm('この記念日を削除しますか？'))return;
          const annis = (Array.isArray(d.annis) ? d.annis : []).filter(a=>a.id !== id);
          await adminSetRoomFields(code, {annis}, ['annis']);
          showToast('記念日を削除しました');
        }else if(act === 'ev-add'){
          const date = $('mngEvDate').value, title = ($('mngEvTitle').value || '').trim(), kind = $('mngEvKind').value;
          if(!date || !title){ showToast('日付とタイトルを入れてね'); return; }
          const events = (Array.isArray(d.events) ? d.events.slice() : []);
          events.push({id: adminUid(), date, title, kind});
          await adminSetRoomFields(code, {events}, ['calendar']);
          showToast('予定を追加しました');
        }else if(act === 'ev-edit'){
          const ev = (d.events || []).find(x=>x.id === id); if(!ev)return;
          const date = prompt('日付（YYYY-MM-DD）', ev.date || ''); if(date === null)return;
          const title = prompt('タイトル', ev.title || ''); if(title === null)return;
          const kind = prompt('カテゴリー（デート／記念日／誕生日／その他）', ev.kind || 'その他'); if(kind === null)return;
          const events = (d.events || []).map(x=>x.id === id ? {...x, date: date.trim(), title: title.trim(), kind: kind.trim()} : x);
          await adminSetRoomFields(code, {events}, ['calendar']);
          showToast('予定を変更しました');
        }else if(act === 'ev-del'){
          if(!confirm('この予定を削除しますか？'))return;
          const events = (Array.isArray(d.events) ? d.events : []).filter(x=>x.id !== id);
          await adminSetRoomFields(code, {events}, ['calendar']);
          showToast('予定を削除しました');
        }else if(act === 'diary-edit'){
          const x = (d.diary || []).find(y=>y.id === id); if(!x)return;
          const title = prompt('タイトル', x.title || ''); if(title === null)return;
          const body = prompt('本文', x.body || ''); if(body === null)return;
          const diary = (d.diary || []).map(y=>y.id === id ? {...y, title: title, body: body} : y);
          await adminSetRoomFields(code, {diary}, ['diary']);
          showToast('日記を変更しました');
        }else if(act === 'diary-del'){
          if(!confirm('この日記を削除しますか？'))return;
          const diary = (Array.isArray(d.diary) ? d.diary : []).filter(y=>y.id !== id);
          await adminSetRoomFields(code, {diary}, ['diary']);
          showToast('日記を削除しました');
        }else if(act === 'album-add'){
          mngAlbumAction = {type: 'add'};
          $('mngAlbumFile').click();
          return;
        }else if(act === 'album-replace'){
          mngAlbumAction = {type: 'replace', id};
          $('mngAlbumFile').click();
          return;
        }else if(act === 'album-comment'){
          const p = (d.albumPhotos || []).find(x=>x.id === id); if(!p)return;
          const c = prompt('写真のコメント', p.comment || ''); if(c === null)return;
          const photos = (d.albumPhotos || []).map(x=>x.id === id ? {...x, comment: c} : x);
          await adminSetRoomFields(code, {albumPhotos: photos}, ['album']);
          showToast('コメントを変更しました');
        }else if(act === 'album-del'){
          const p = (d.albumPhotos || []).find(x=>x.id === id); if(!p)return;
          if(!confirm('この写真をアルバムから削除しますか？'))return;
          const tomb = (Array.isArray(d.albumDeletedIds) ? d.albumDeletedIds.slice() : []);
          if(!tomb.includes(id))tomb.push(id);
          const photos = (d.albumPhotos || []).filter(x=>x.id !== id);
          await adminSetRoomFields(code, {albumPhotos: photos, albumDeletedIds: tomb}, ['album']);
          await adminDeleteMedia(code, p.mediaId);
          showToast('写真を削除しました');
          logAdmin('action', 'アルバムの写真を削除', '部屋 ' + String(code).toUpperCase());
        }else if(act === 'album-clear'){
          const photos = Array.isArray(d.albumPhotos) ? d.albumPhotos : [];
          if(!photos.length){ showToast('写真はありません'); return; }
          if(!confirm('アルバムの写真をすべて（' + photos.length + '枚）削除しますか？'))return;
          if(!confirm('本当に削除しますか？（確認2回目）'))return;
          const tomb = (Array.isArray(d.albumDeletedIds) ? d.albumDeletedIds.slice() : []);
          photos.forEach(p=>{ if(!tomb.includes(p.id))tomb.push(p.id); });
          await adminSetRoomFields(code, {albumPhotos: [], albumDeletedIds: tomb}, ['album']);
          for(const p of photos)await adminDeleteMedia(code, p.mediaId);
          showToast('アルバムを空にしました');
          logAdmin('action', 'アルバムをすべて削除', '部屋 ' + String(code).toUpperCase());
        }else if(act === 'album-up'){
          albumReorder(code, id, -1); return;
        }else if(act === 'album-down'){
          albumReorder(code, id, 1); return;
        }
      }catch(e){ console.warn('room manage failed', e); showToast('保存できませんでした。権限かネットを確認してね'); }
      renderRoomManage(code);
    };
  });
}

// ---------- 管理者拡張（履歴・機能設定・部屋作成・ユーザー編集・バックアップ） ----------
function adminSanitize(v){
  if(v === undefined)return null;
  if(v === null || typeof v === 'string' || typeof v === 'boolean')return v;
  if(typeof v === 'number')return Number.isFinite(v) ? v : null;
  if(Array.isArray(v))return v.map(adminSanitize);
  if(typeof v === 'object'){ const o = {}; for(const k in v)o[k] = adminSanitize(v[k]); return o; }
  return null;
}
function adminUid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
async function logAdmin(type, action, detail){
  try{
    const ref = db.collection('config').doc('adminLog');
    const snap = await ref.get();
    const entries = snap.exists && Array.isArray(snap.data().entries) ? snap.data().entries : [];
    entries.push({at: Date.now(), type: type || 'action', action: String(action || ''), detail: String(detail || '').slice(0, 200)});
    await ref.set({entries: entries.slice(-100)});
  }catch(e){ console.warn('admin log failed', e); }
}
async function loadAdminLog(){
  const bh = $('broadcastHistory'), al = $('adminLogList');
  if(!bh || !al)return;
  try{
    const snap = await db.collection('config').doc('adminLog').get();
    const entries = snap.exists && Array.isArray(snap.data().entries) ? snap.data().entries : [];
    const broadcasts = entries.filter(e=>e.type === 'broadcast');
    bh.innerHTML = broadcasts.length ? broadcasts.slice().reverse().map(e=>'<div class="item"><span class="muted">' + esc(fmtTime(e.at)) + '</span> ' + esc(e.action) + ' <span class="muted">' + esc(e.detail || '') + '</span></div>').join('') : '<p class="muted">お知らせ履歴はまだありません</p>';
    al.innerHTML = entries.length ? entries.slice().reverse().map(e=>'<div class="item"><span class="muted">' + esc(fmtTime(e.at)) + '</span> ' + esc(e.action) + (e.detail ? ' <span class="muted">' + esc(e.detail) + '</span>' : '') + '</div>').join('') : '<p class="muted">操作履歴はまだありません</p>';
  }catch(e){ bh.innerHTML = '<p class="muted">読み込めませんでした</p>'; al.innerHTML = ''; }
}
function renderFeatures(){
  const g = $('featGames'), c = $('featCalls');
  if(g)g.checked = appFeatures.games !== false;
  if(c)c.checked = appFeatures.calls !== false;
}
const _fs = $('featSave'); if(_fs)_fs.onclick = async ()=>{
  const next = {games: $('featGames').checked, calls: $('featCalls').checked};
  try{
    await db.collection('config').doc('app').set({features: next}, {merge: true});
    appFeatures = next;
    $('featSaveMsg').textContent = '保存しました';
    showToast('機能設定を保存しました');
    logAdmin('action', '機能設定を変更', 'ゲーム:' + (next.games ? 'ON' : 'OFF') + '／通話:' + (next.calls ? 'ON' : 'OFF'));
  }catch(e){ $('featSaveMsg').textContent = permErrText(e); }
};
const _cr = $('configReset'); if(_cr)_cr.onclick = async ()=>{
  if(!confirm('アプリ設定を初期化しますか？\n（メンテナンス解除＋機能はすべてONに戻ります。質問・BAN・部屋のデータは消えません）'))return;
  if(!confirm('本当に初期化しますか？（確認2回目）'))return;
  try{
    await db.collection('config').doc('app').set({maintenance: false, message: '', features: {games: true, calls: true}});
    maint = {maintenance: false, message: ''}; appFeatures = {games: true, calls: true};
    renderMaint(); renderFeatures();
    $('configResetMsg').textContent = '初期化しました';
    showToast('アプリ設定を初期化しました');
    logAdmin('action', 'アプリ設定を初期化', '');
  }catch(e){ $('configResetMsg').textContent = permErrText(e); }
};
const _crb = $('createRoomBtn'); if(_crb)_crb.onclick = async ()=>{
  const raw = ($('createRoomCode').value || '').trim().toLowerCase();
  const msg = $('createRoomMsg');
  if(!/^[a-z0-9]{4,12}$/.test(raw)){ msg.textContent = '部屋コードは半角英数字4〜12文字で入れてね'; return; }
  try{
    const ref = db.collection('couples').doc(raw);
    const snap = await ref.get();
    if(snap.exists){ msg.textContent = 'その部屋コードは既に使われています'; return; }
    await ref.set({createdAt: Date.now(), createdBy: 'admin', messages: [], members: {}, pushSubs: {}, _sectionTs: {}});
    msg.textContent = '部屋「' + raw.toUpperCase() + '」を作成しました。ふたりにこのコードで参加してもらってね';
    showToast('部屋を作成しました');
    logAdmin('action', '部屋を新規作成', raw.toUpperCase());
    $('createRoomCode').value = '';
    loadRooms();
  }catch(e){ console.warn('create room failed', e); msg.textContent = '作成できませんでした。権限かネットを確認してね'; }
};
async function renderDashboardExtras(){
  const vs = $('appVersionAdmin');
  if(vs){ try{ const r = await fetch('version.json?cb=' + Date.now()); const j = await r.json(); vs.textContent = j.version || '—'; }catch(e){ vs.textContent = '取得失敗'; } }
  const si = $('storageInfo');
  if(si){
    si.textContent = '計算中…';
    try{
      let total = 0, count = 0;
      for(const r of roomsData){
        const ms = await db.collection('couples').doc(r.code).collection('media').get();
        ms.forEach(d=>{ const m = d.data() || {}; total += typeof m.size === 'number' ? m.size : 0; count++; });
      }
      si.textContent = count + 'ファイル／約' + (total / 1024 / 1024).toFixed(1) + 'MB';
    }catch(e){ si.textContent = '取得失敗'; }
  }
}
const ADMIN_AVATARS = ['white', 'pink', 'blue', 'mint', 'yellow', 'purple', 'cat', 'bear', 'rabbit', 'chick'];
async function editUserProfile(uidKey, roomCode, curName){
  const r = roomsData.find(x=>x.code === roomCode);
  if(!r){ showToast('部屋が見つかりません'); return; }
  const members = {...((r.data && r.data.members) || {})};
  const m = {...(members[uidKey] || {})};
  const name = prompt('名前（ニックネーム）', m.name || ''); if(name === null)return;
  const birth = prompt('誕生日（YYYY-MM-DD、空欄でもOK）', m.birth || ''); if(birth === null)return;
  const avatar = prompt('アバターID（' + ADMIN_AVATARS.join(' / ') + '）', m.avatar || 'white'); if(avatar === null)return;
  const av = ADMIN_AVATARS.includes(avatar.trim()) ? avatar.trim() : (m.avatar || 'white');
  members[uidKey] = {...m, name: name.trim(), birth: birth.trim(), avatar: av, adminProfile: {name: name.trim(), birth: birth.trim(), avatar: av, at: Date.now()}};
  try{
    await db.collection('couples').doc(roomCode).set({members: adminSanitize(members)}, {merge: true});
    if(r.data)r.data.members = members;
    showToast('ユーザー情報を変更しました（本人のアプリにも反映されます）');
    logAdmin('action', 'ユーザー情報を編集', (name.trim() || curName || uidKey) + '（部屋 ' + String(roomCode).toUpperCase() + '）');
    renderUsers();
  }catch(e){ console.warn('user edit failed', e); showToast('変更できませんでした。権限かネットを確認してね'); }
}
function showLoginLog(uidKey, name){
  let rec = null;
  roomsData.forEach(r=>{ const m = (r.data && r.data.members || {})[uidKey]; if(m && Array.isArray(m.loginLog) && m.loginLog.length)rec = m; });
  const el = $('userMsg'); if(!el)return;
  if(!rec){ el.textContent = 'ログイン履歴はまだ記録されていません（新しい版のアプリでログインすると記録されます）'; return; }
  el.innerHTML = '<b>' + esc(name || 'ユーザー') + ' のログイン履歴</b><br>' + rec.loginLog.slice().reverse().map(x=>esc(fmtTime(x.at)) + ' <span class="muted">' + esc(String(x.ua || '').slice(0, 60)) + '</span>').join('<br>');
}
function downloadJson(obj, name){
  const blob = new Blob([JSON.stringify(obj)], {type: 'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 5000);
}
const _ea = $('exportAll'); if(_ea)_ea.onclick = async ()=>{
  try{
    showToast('エクスポートを作成中…');
    const [appSnap, qSnap, banSnap] = await Promise.all([
      db.collection('config').doc('app').get(),
      db.collection('config').doc('questions').get(),
      db.collection('config').doc('bans').get(),
    ]);
    downloadJson({kind: 'eternity-all-backup', version: 1, exportedAt: new Date().toISOString(), rooms: roomsData.map(r=>({code: r.code, data: r.data})), config: {app: appSnap.exists ? appSnap.data() : null, questions: qSnap.exists ? qSnap.data() : null, bans: banSnap.exists ? banSnap.data() : null}}, 'eternity-all-backup.json');
    logAdmin('action', '全データをエクスポート', '');
  }catch(e){ console.warn('export all failed', e); showToast('エクスポートできませんでした'); }
};
async function exportRoomData(code){
  const r = roomsData.find(x=>x.code === code);
  if(!r)return;
  showToast('エクスポートを作成中…');
  const media = {};
  try{
    const ms = await db.collection('couples').doc(code).collection('media').get();
    for(const md of ms.docs){
      const chunks = {};
      const cs = await md.ref.collection('chunks').get();
      cs.forEach(c=>{ chunks[c.id] = (c.data() || {}).data; });
      media[md.id] = {meta: md.data(), chunks};
    }
  }catch(e){ console.warn('media export failed', e); }
  downloadJson({kind: 'eternity-room-backup', version: 1, code, data: r.data, media, exportedAt: new Date().toISOString()}, 'eternity-room-' + code + '.json');
  logAdmin('action', '部屋をエクスポート', String(code).toUpperCase());
}
async function importRoomData(file){
  try{
    const obj = JSON.parse(await file.text());
    if(!obj || obj.kind !== 'eternity-room-backup' || !obj.code || !obj.data)throw new Error('bad file');
    const code = String(obj.code).toLowerCase();
    if(!confirm('部屋「' + code.toUpperCase() + '」をバックアップの内容で上書き復元しますか？\n今のデータは置き換わります。'))return;
    if(!confirm('本当に復元しますか？（確認2回目）'))return;
    await db.collection('couples').doc(code).set(adminSanitize(obj.data));
    if(obj.media){
      for(const mid in obj.media){
        const mm = obj.media[mid];
        const ref = db.collection('couples').doc(code).collection('media').doc(mid);
        await ref.set(adminSanitize(mm.meta || {}));
        const chunks = mm.chunks || {};
        for(const cid in chunks)await ref.collection('chunks').doc(cid).set({data: chunks[cid]});
      }
    }
    showToast('復元しました');
    logAdmin('action', '部屋を復元', code.toUpperCase());
    await loadRooms();
    openRoom(code);
  }catch(e){ console.warn('import failed', e); showToast('復元できませんでした。ファイルを確認してね'); }
}
const _er = $('exportRoom'); if(_er)_er.onclick = ()=>{ if(currentRoom)exportRoomData(currentRoom); };
const _irb = $('importRoomBtn'); if(_irb)_irb.onclick = ()=>{ const f = $('importRoomFile'); if(f)f.click(); };
const _irf = $('importRoomFile'); if(_irf)_irf.onchange = ()=>{ const f = _irf.files[0]; _irf.value = ''; if(f)importRoomData(f); };

// ---------- サイドバー切り替え ----------
document.querySelectorAll('#adminNav [data-sec]').forEach(b=>{
  b.onclick = ()=>{
    document.querySelectorAll('#adminNav [data-sec]').forEach(x=>x.classList.toggle('active', x === b));
    document.querySelectorAll('.admin-sec').forEach(sec=>sec.classList.toggle('active', sec.id === 'sec-' + b.dataset.sec));
    if(b.dataset.sec === 'rooms')renderRoomList();
    if(b.dataset.sec === 'users'){ renderUsers(); }
    if(b.dataset.sec === 'dashboard')renderRecentUsers();
    if(b.dataset.sec === 'announce')renderAnnounce();
    if(b.dataset.sec === 'notif')renderNotifCheck();
    if(b.dataset.sec === 'history')loadAdminLog();
    window.scrollTo(0, 0);
  };
});

// ---------- ダッシュボード：最近アクセスしたユーザー ----------
function renderRecentUsers(){
  const el = $('recentUsers');
  if(!el)return;
  const users = collectUsers().slice(0, 5);
  if(!users.length){ el.innerHTML = '<p class="muted">ユーザー情報はまだありません</p>'; return; }
  el.innerHTML = users.map(u=>
    '<div class="item">👤 <b>' + esc(u.name || '（名前なし）') + '</b>　' + esc(u.email || '（メール不明）') + accessBadge(u.lastSeen) +
    '<br><span class="muted">部屋：' + u.rooms.map(c=>esc(String(c).toUpperCase())).join('、') + ' ／ 最終アクセス：' + esc(fmtRel(u.lastSeen)) + '（' + esc(fmtTime(u.lastSeen)) + '）</span></div>'
  ).join('');
}
const _origRenderUsers = renderUsers;
renderUsers = function(){ _origRenderUsers(); renderRecentUsers(); };

// ---------- ファイル編集（GitHub API） ----------
// トークンは sessionStorage にだけ保持する（タブを閉じると消える）。保存・追加・削除は GitHub Contents API 経由。
const GH_OWNER = 'ryoya0320', GH_REPO = 'aaa';
let ghCurrent = null; // {path, sha}
let ghDirty = false;
let ghFileCache = [];
function ghTokenVal(){ return (sessionStorage.getItem('gh_token') || '').trim(); }
function ghHeaders(){
  return {'Authorization': 'Bearer ' + ghTokenVal(), 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'};
}
function b64encodeUtf8(str){
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach(b=>{ bin += String.fromCharCode(b); });
  return btoa(bin);
}
function b64decodeUtf8(b64){
  const bin = atob(String(b64).replace(/\n/g, ''));
  const bytes = Uint8Array.from(bin, c=>c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function ghSetMsg(t){ const el = $('ghMsg'); if(el)el.textContent = t; }
function ghErrText(e){
  const m = (e && e.message) || '';
  if(m.includes('403'))return '権限が足りません（403）。トークンの設定で、対象リポジトリに「aaa」が選ばれているかと、Permissions → Contents が「Read and write」になっているかを確認してね。' + m;
  if(m.includes('401'))return 'トークンが無効です（401）。トークンを貼り直してね。';
  if(m.includes('404'))return '見つかりませんでした（404）。';
  return m;
}
async function ghApi(path, opts){
  const res = await fetch('https://api.github.com/repos/' + GH_OWNER + '/' + GH_REPO + path, Object.assign({headers: ghHeaders()}, opts || {}));
  if(!res.ok){
    let detail = '';
    try{ const j = await res.json(); detail = j && j.message ? j.message : ''; }catch(e){}
    throw new Error('GitHub API ' + res.status + (detail ? '：' + detail : ''));
  }
  return res.status === 204 ? null : res.json();
}
function ghRenderList(){
  const el = $('ghFileList');
  if(!el)return;
  if(!ghFileCache.length){ el.innerHTML = '<p class="muted">ファイルがありません</p>'; return; }
  el.innerHTML = ghFileCache.map(f=>
    '<button type="button" class="gh-file' + (ghCurrent && ghCurrent.path === f.path ? ' active' : '') + '" data-ghfile="' + esc(f.path) + '"><span>📄 ' + esc(f.name) + '</span><span class="gh-size">' + (Math.round((f.size || 0) / 102.4) / 10) + ' KB</span></button>'
  ).join('');
  el.querySelectorAll('[data-ghfile]').forEach(b=>b.onclick=()=>ghOpenFile(b.dataset.ghfile));
}
async function ghListFiles(){
  const files = await ghApi('/contents/');
  ghFileCache = (Array.isArray(files) ? files : []).filter(f=>f.type === 'file');
  ghRenderList();
}
$('ghConnect').onclick = async ()=>{
  const input = $('ghToken');
  const v = (input.value || '').trim();
  if(v)sessionStorage.setItem('gh_token', v);
  if(!ghTokenVal()){ ghSetMsg('トークンを入力してね'); return; }
  ghSetMsg('接続中…');
  try{
    await ghListFiles();
    ghSetMsg('接続しました。編集するファイルをタップしてね。');
  }catch(e){
    console.warn('gh connect failed', e);
    ghSetMsg('接続できませんでした。' + ghErrText(e));
  }
};
const GH_BINARY = /\.(png|jpe?g|gif|ico|webp)$/i;
function ghUpdateMeta(){
  const ed = $('fileEditor'), meta = $('ghMeta');
  if(!meta || !ed)return;
  const lines = ed.value ? ed.value.split('\n').length : 0;
  meta.textContent = ghCurrent ? (lines + '行 ／ ' + ed.value.length + '文字' + (ghDirty ? ' ／ 未保存の変更があります' : '')) : '';
  const cf = $('ghCurrentFile');
  if(cf && ghCurrent)cf.textContent = '編集中：' + ghCurrent.path + (ghDirty ? '（未保存）' : '');
}
async function ghOpenFile(path){
  if(ghDirty && ghCurrent && ghCurrent.path !== path){
    if(!confirm('未保存の変更があります。破棄して別のファイルを開きますか？'))return;
  }
  if(GH_BINARY.test(path)){
    ghSetMsg('読み込み中…');
    try{
      const data = await ghApi('/contents/' + encodeURIComponent(path));
      ghCurrent = {path, sha: data.sha};
    }catch(e){ ghSetMsg('ファイル情報を取得できませんでした。' + ghErrText(e)); return; }
    ghDirty = false;
    $('fileEditor').classList.add('hidden');
    $('ghSave').classList.add('hidden');
    $('ghReload').classList.add('hidden');
    $('ghToolbar').style.display = '';
    $('ghCurrentFile').textContent = path + ' は画像ファイルのため編集できません（削除はできます）';
    $('ghMeta').textContent = '';
    ghSetMsg('');
    ghRenderList();
    return;
  }
  ghSetMsg('読み込み中…');
  try{
    const data = await ghApi('/contents/' + encodeURIComponent(path));
    ghCurrent = {path, sha: data.sha};
    ghDirty = false;
    $('fileEditor').value = b64decodeUtf8(data.content || '');
    $('fileEditor').classList.remove('hidden');
    $('ghSave').classList.remove('hidden');
    $('ghReload').classList.remove('hidden');
    $('ghToolbar').style.display = '';
    ghSetMsg('');
    ghRenderList();
    ghUpdateMeta();
  }catch(e){
    console.warn('gh open failed', e);
    ghSetMsg('ファイルを開けませんでした。' + ghErrText(e));
  }
}
$('fileEditor').addEventListener('input', ()=>{ ghDirty = true; ghUpdateMeta(); });
$('ghReload').onclick = ()=>{ if(ghCurrent)ghOpenFile(ghCurrent.path); };
$('ghReloadTop').onclick = ()=>{ if(ghCurrent)ghOpenFile(ghCurrent.path); };
async function ghSaveFile(){
  if(!ghCurrent){ ghSetMsg('まずファイルを選んでね'); return; }
  if(!confirm('「' + ghCurrent.path + '」を保存しますか？\nGitHubに反映され、1分ほどでサイトに反映されます。'))return;
  ghSetMsg('保存中…');
  try{
    const res = await ghApi('/contents/' + encodeURIComponent(ghCurrent.path), {
      method: 'PUT',
      body: JSON.stringify({
        message: '管理画面から ' + ghCurrent.path + ' を編集',
        content: b64encodeUtf8($('fileEditor').value),
        sha: ghCurrent.sha
      })
    });
    if(res && res.content && res.content.sha)ghCurrent.sha = res.content.sha;
    ghDirty = false;
    ghUpdateMeta();
    ghSetMsg('保存しました。1分ほどでサイトに反映されます。');
    showToast('ファイルを保存しました');
    ghListFiles().catch(()=>{});
  }catch(e){
    console.warn('gh save failed', e);
    ghSetMsg('保存できませんでした。' + ghErrText(e));
  }
}
$('ghSave').onclick = ghSaveFile;
$('ghSaveTop').onclick = ghSaveFile;
$('ghCreate').onclick = async ()=>{
  if(!ghTokenVal()){ ghSetMsg('先にトークンで接続してね'); return; }
  const name = ($('ghNewName').value || '').trim();
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)){ ghSetMsg('ファイル名は半角英数字と . _ - だけ使えます（例：test.html）'); return; }
  if(ghFileCache.some(f=>f.path === name)){ ghSetMsg('その名前のファイルは既にあります'); return; }
  if(!confirm('ファイル「' + name + '」を追加しますか？'))return;
  ghSetMsg('追加中…');
  try{
    const res = await ghApi('/contents/' + encodeURIComponent(name), {
      method: 'PUT',
      body: JSON.stringify({message: '管理画面から ' + name + ' を追加', content: b64encodeUtf8('\n')})
    });
    $('ghNewName').value = '';
    await ghListFiles();
    ghSetMsg('ファイルを追加しました');
    showToast('ファイルを追加しました');
    if(res && !GH_BINARY.test(name))ghOpenFile(name);
  }catch(e){
    console.warn('gh create failed', e);
    ghSetMsg('追加できませんでした。' + ghErrText(e));
  }
};
$('ghDelete').onclick = async ()=>{
  if(!ghCurrent){ ghSetMsg('まずファイルを選んでね'); return; }
  const path = ghCurrent.path;
  if(!confirm('ファイル「' + path + '」を削除しますか？\nサイトから消えます。元に戻すにはGitHubの履歴から復元が必要です。'))return;
  if(!confirm('本当に削除しますか？（確認2回目）\n対象：' + path))return;
  ghSetMsg('削除中…');
  try{
    await ghApi('/contents/' + encodeURIComponent(path), {
      method: 'DELETE',
      body: JSON.stringify({message: '管理画面から ' + path + ' を削除', sha: ghCurrent.sha})
    });
    ghCurrent = null; ghDirty = false;
    $('fileEditor').classList.add('hidden');
    $('ghSave').classList.add('hidden');
    $('ghReload').classList.add('hidden');
    $('ghToolbar').style.display = 'none';
    $('ghCurrentFile').textContent = '';
    $('ghMeta').textContent = '';
    await ghListFiles();
    ghSetMsg('「' + path + '」を削除しました。1分ほどでサイトに反映されます。');
    showToast('ファイルを削除しました');
  }catch(e){
    console.warn('gh delete failed', e);
    ghSetMsg('削除できませんでした。' + ghErrText(e));
  }
};
