// Eternity 管理画面 — 管理者専用（読み取り専用・削除のみ）。
// 管理者は r3815027@gmail.com のみ。それ以外はデータを見せない。
const ADMIN_EMAIL = 'r3815027@gmail.com';
const $ = id => document.getElementById(id);
const firebaseConfig = {apiKey:"AIzaSyCfqydG9N6dbmB9mz32TJCeTmrqdr1nb-8",authDomain:"futari-infinity.firebaseapp.com",projectId:"futari-infinity",storageBucket:"futari-infinity.firebasestorage.app",messagingSenderId:"1043800474616",appId:"1:1043800474616:web:e9d37610254433acba4c0d"};
let db = null, auth = null, currentRoom = null;

function showToast(msg){const t=$('toast');if(!t)return;t.textContent=msg;t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),3000)}
function esc(s){return String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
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
  try{
    const snap = await db.collection('couples').get();
    $('roomCount').textContent = snap.size;
    if(snap.empty){ list.innerHTML = '<p class="muted">部屋はまだありません</p>'; msg.textContent=''; return; }
    const rows = [];
    snap.forEach(doc=>{
      const d = doc.data() || {};
      const msgCount = Array.isArray(d.messages) ? d.messages.length : 0;
      const updated = d.updatedAt ? fmtTime(d.updatedAt) : '—';
      rows.push({code: doc.id, msgCount, updated, data: d});
    });
    rows.sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));
    list.innerHTML = rows.map(r=>
      '<div class="item">🏠 <b>' + esc(r.code.toUpperCase()) + '</b>　メッセージ ' + r.msgCount + '件　<span class="muted">更新：' + esc(r.updated) + '</span><br>' +
      '<button class="small" data-room="' + esc(r.code) + '">内容を見る</button></div>'
    ).join('');
    list.querySelectorAll('[data-room]').forEach(b=>b.onclick=()=>openRoom(b.dataset.room));
    msg.textContent = '';
  }catch(e){
    console.warn('loadRooms failed', e);
    list.innerHTML = '<p class="muted">読み込めませんでした。Firestoreの権限かネットを確認してね。</p>';
    msg.textContent = 'エラー：' + (e && e.code ? e.code : '読み込みに失敗しました');
  }
}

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
    const names = [d.myName, d.partnerName].filter(Boolean).join(' 💕 ') || '—';
    $('roomSummary').innerHTML =
      '<p>名前：' + esc(names) + '</p>' +
      '<p>メッセージ ' + msgCount + '件 ／ TODO ' + todoCount + '件 ／ 日記 ' + diaryCount + '件</p>' +
      '<p class="muted">最終更新：' + esc(fmtTime(d.updatedAt)) + '</p>';
    // 読み取り専用で全文表示（写真は同期されないので含まれません）
    $('roomData').textContent = JSON.stringify(d, null, 2);
  }catch(e){
    console.warn('openRoom failed', e);
    $('roomSummary').innerHTML = '<p class="muted">読み込めませんでした。Firestoreの権限かネットを確認してね。</p>';
  }
}

$('closeDetail').onclick = ()=>{ currentRoom = null; $('roomDetailCard').classList.add('hidden'); };
$('reloadRooms').onclick = ()=>loadRooms();
$('deleteRoom').onclick = async ()=>{
  if(!currentRoom)return;
  if(!confirm('部屋「' + currentRoom.toUpperCase() + '」を削除しますか？\nメッセージや日記など、この部屋のデータがすべて消えます。元に戻せません。'))return;
  try{
    await db.collection('couples').doc(currentRoom).delete();
    showToast('部屋を削除しました');
    $('roomDetailCard').classList.add('hidden');
    currentRoom = null;
    loadRooms();
  }catch(e){
    console.warn('delete failed', e);
    showToast('削除できませんでした。権限かネットを確認してね');
  }
};
