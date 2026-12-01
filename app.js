// ふたりの場所 — browser-only couple app. All data in localStorage.
const KEY='couple-app-v1';
const $=id=>document.getElementById(id);
const todayStr=()=>new Date().toISOString().slice(0,10);
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function makeCode(){const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<6;i++)s+=c[Math.floor(Math.random()*c.length)];return s}
function load(){try{return JSON.parse(localStorage.getItem(KEY))||null}catch(e){return null}}
function save(){localStorage.setItem(KEY,JSON.stringify(S));renderAll();scheduleSync()}
function saveLocal(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
function saveAsync(){const run=()=>{saveLocal();scheduleSync()};if(window.requestIdleCallback){try{requestIdleCallback(run,{timeout:500});return}catch(e){}}setTimeout(run,0)}
let S=load()||{myName:'',partnerName:'',anniv:'',myBirth:'',partnerBirth:'',code:makeCode(),linked:false,linkedCode:'',roomId:'',uid:'',love:20,moodMe:'',moodPartner:'',word:'',view:'あなた',messages:[],events:[],diary:[],album:[],todos:[],bucket:[],answers:[],letters:[],annis:[],qIndex:0,futariTime:'21:00',notif:{msg:true,daily:true,anni:true},pet:{xp:0,pebbles:0,decor:[]},wallet:{coins:0,goal:1000,goalName:'デート基金',earnedToday:0,earnedDate:''},moodLog:[],notifLog:[],unreadChat:0,lastDailyNotified:'',lastAnniNotified:'',qDate:''};
// Migration for data saved by earlier versions
if(!S.futariTime)S.futariTime='21:00';
if(!S.notif)S.notif={msg:true,daily:true,anni:true};
if(!S.pet)S.pet={xp:0,pebbles:0,decor:[]};
if(!S.moodLog)S.moodLog=[];
if(!S.notifLog)S.notifLog=[];
if(typeof S.unreadChat!=='number')S.unreadChat=0;
if(!S.lastDailyNotified)S.lastDailyNotified='';
if(!S.lastAnniNotified)S.lastAnniNotified='';
if(!S.qDate)S.qDate='';
if(!S.code)S.code=makeCode();
if(!S._sectionTs)S._sectionTs={};
// 旧方式（相手のコードを入れる）からの移行：入れた相手コードを共有ルームIDにする
if(!S.roomId&&S.linked&&S.linkedCode)S.roomId=String(S.linkedCode).trim().toLowerCase();
if(typeof S.uid!=='string')S.uid='';
if(!S.pushSubs||typeof S.pushSubs!=='object')S.pushSubs={};
function ensureWallet(){if(!S.wallet||typeof S.wallet!=='object')S.wallet={coins:0,goal:1000,goalName:'デート基金',earnedToday:0,earnedDate:''};if(typeof S.wallet.coins!=='number')S.wallet.coins=0;if(typeof S.wallet.goal!=='number'||!S.wallet.goal)S.wallet.goal=1000;if(!S.wallet.goalName)S.wallet.goalName='デート基金';if(typeof S.wallet.earnedToday!=='number')S.wallet.earnedToday=0;if(typeof S.wallet.earnedDate!=='string')S.wallet.earnedDate='';}
ensureWallet();

// ---------- Firebase Firestore リアルタイム同期 ----------
// 公開用のクライアント設定です（パスワードや秘密情報ではありません）。
const firebaseConfig={apiKey:"AIzaSyCfqydG9N6dbmB9mz32TJCeTmrqdr1nb-8",authDomain:"futari-infinity.firebaseapp.com",projectId:"futari-infinity",storageBucket:"futari-infinity.firebasestorage.app",messagingSenderId:"1043800474616",appId:"1:1043800474616:web:e9d37610254433acba4c0d"};
// プッシュ通知（標準Web Push）のVAPID公開鍵。送信はCloudflare Workerが行う。
const VAPID_PUBLIC_KEY = 'BFGIWbjGRxoX3x2YW-Hdvy6rgBHcwZmWr1Qc--fFjkbexO6cdHND97EMShgJ3NuWL0ijfKZGbbEhwiWbZI7Wo9k';
// 通知送信WorkerのURL（デプロイ後に差し替える）。プレースホルダの間は送信をスキップする。
const PUSH_WORKER_URL = 'https://eternity-push.eternity-73a2e8d5.workers.dev';
let db=null, firebaseReady=false, auth=null;
try{
  if(window.firebase&&firebase.apps.length===0)firebase.initializeApp(firebaseConfig);
  if(window.firebase&&firebase.apps.length>0){db=firebase.firestore();firebaseReady=true;}
}catch(e){console.warn('Firebase init failed (local-only mode)',e);db=null;firebaseReady=false;}
// ログイン（Firebase Auth）。未ログインでもローカルでは今まで通り使える。
try{ if(window.firebase&&firebase.auth)auth=firebase.auth(); }catch(e){auth=null}
let inviteJoined=false;
function authErrorToast(err){
  const c=(err&&err.code)||'';
  if(c==='auth/operation-not-enabled'||c==='auth/admin-restricted-operation')showToast('このログイン方法はまだ有効になっていません。管理者に連絡してね');
  else if(c==='auth/email-already-in-use')showToast('このメールアドレスは登録済みです。ログインしてください');
  else if(c==='auth/weak-password')showToast('パスワードは6文字以上にしてください');
  else if(c==='auth/invalid-email')showToast('メールアドレスの形が正しくありません');
  else if(c==='auth/user-not-found'||c==='auth/wrong-password'||c==='auth/invalid-credential')showToast('メールアドレスかパスワードが違います');
  else if(c==='auth/popup-blocked'||c==='auth/cancelled-popup-request')showToast('ポップアップがブロックされました。もう一度試してね');
  else if(c==='auth/popup-closed-by-user')showToast('ログインをキャンセルしました');
  else showToast('ログインできませんでした。ネットを確認してね');
}
function updateAuthUI(){
  const st=$('authStatus'), lo=$('authLogout');
  const u=auth&&auth.currentUser;
  if(st)st.textContent=u?('ログイン中：'+u.email):'ログインしていません';
  if(lo)lo.classList.toggle('hidden',!u);
}
if(auth){
  auth.onAuthStateChanged(user=>{
    S.uid=user?user.uid:'';
    saveLocal();updateAuthUI();
    if(user){ if(S.linked&&S.roomId)startSync(); maybeRegisterPush(); }
    else setSyncStatus('ログインすると同期できます');
    updatePushUI();
  });
}
// ---------- プッシュ通知（標準Web Push） ----------
// アプリを閉じていても届くプッシュのクライアント側。購読情報（pushSubs）を部屋に同期し、
// チャット送信時にCloudflare Workerへ相手の購読情報を渡して送ってもらう。
let swRegPromise=null, pushSubSaved=false, pushBusy=false;
function pushSupported(){
  return ('serviceWorker' in navigator)&&('PushManager' in window)&&('Notification' in window);
}
function urlBase64ToUint8Array(base64String){
  const padding='='.repeat((4-base64String.length%4)%4);
  const base64=(base64String+padding).replace(/-/g,'+').replace(/_/g,'/');
  const rawData=atob(base64);
  const outputArray=new Uint8Array(rawData.length);
  for(let i=0;i<rawData.length;i++)outputArray[i]=rawData.charCodeAt(i);
  return outputArray;
}
function registerSW(){
  if(!swRegPromise){
    // GitHub Pagesのサブパス（/aaa/）でも正しく効くよう、相対パスで登録する
    swRegPromise=navigator.serviceWorker.register('./sw.js',{scope:'./'});
  }
  return swRegPromise;
}
function updatePushUI(){
  const el=$('pushStatus');if(!el)return;
  let text;
  if(!pushSupported())text='プッシュ通知：このブラウザは対応していません（iPhoneはホーム画面に追加してから開いてね）';
  else if(Notification.permission==='denied')text='プッシュ通知：許可されていません（ブラウザの設定で通知を許可してね）';
  else if(pushSubSaved)text='プッシュ通知：有効';
  else text='プッシュ通知：未設定';
  el.textContent=text;
}
async function registerPushSubscription(){
  // 許可済み前提でPush購読を作り、自分のuidの分だけ pushSubs に保存して同期する
  if(pushBusy)return false;
  if(!pushSupported()){updatePushUI();return false}
  if(!auth||!auth.currentUser||!S.uid)return false;
  if(!S.linked||!getRoomId())return false;
  if(Notification.permission!=='granted'){updatePushUI();return false}
  pushBusy=true;
  try{
    const reg=await registerSW();
    let sub=await reg.pushManager.getSubscription();
    if(!sub){
      sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(VAPID_PUBLIC_KEY)});
    }
    if(!sub)return false;
    const subJson=sub.toJSON?sub.toJSON():JSON.parse(JSON.stringify(sub));
    if(!S.pushSubs||typeof S.pushSubs!=='object')S.pushSubs={};
    if(JSON.stringify(S.pushSubs[S.uid])!==JSON.stringify(subJson)){S.pushSubs[S.uid]=subJson;save();}
    pushSubSaved=true;updatePushUI();
    return true;
  }catch(e){console.warn('push subscription failed',e);updatePushUI();return false}
  finally{pushBusy=false}
}
function maybeRegisterPush(){
  // ログイン＋連携済みで、すでに通知が許可されていれば自動で購読を登録する
  if(!pushSupported()){updatePushUI();return}
  if(!auth||!auth.currentUser||!S.linked||!getRoomId())return;
  if(Notification.permission==='granted')registerPushSubscription();
  updatePushUI();
}
function partnerPushSubscription(){
  if(!S.pushSubs||typeof S.pushSubs!=='object')return null;
  for(const uidKey in S.pushSubs){
    if(uidKey!==S.uid&&S.pushSubs[uidKey])return S.pushSubs[uidKey];
  }
  return null;
}
async function sendChatPush(text){
  // チャット送信後に相手へプッシュを送る（失敗しても送信自体には影響しない）
  try{
    if(!PUSH_WORKER_URL||PUSH_WORKER_URL.indexOf('REPLACE_WITH')>=0)return;
    if(!auth||!auth.currentUser)return;
    const sub=partnerPushSubscription();
    if(!sub)return;
    const senderName=S.myName||'あなた';
    const idToken=await auth.currentUser.getIdToken();
    await fetch(PUSH_WORKER_URL+'/notify',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+idToken},
      body:JSON.stringify({subscription:sub,title:'Eternity',body:senderName+': '+text})
    });
  }catch(e){console.warn('push notify failed',e)}
}
// 同期するセクション。アルバム（写真）は1MBの制限を超えるため同期しない（端末内のみ）。
const SECTIONS={
  profile:['myName','partnerName','anniv','myBirth','partnerBirth','pushSubs'], // code/linkedCode/roomIdは同期しない（端末ごとのローカル情報）。pushSubsは {uid: Push購読情報} で、相手の端末へプッシュを送るのに使う
  home:['moodMe','moodPartner','word','moodLog'],
  chat:['messages'],
  calendar:['events'],
  diary:['diary'],
  todos:['todos','bucket'],
  questions:['answers','qIndex','futariTime'],
  letters:['letters'],
  annis:['annis'],
  pet:['pet'],
  settings:['qDate'],
  money:['wallet'],
};
const LOCAL_ONLY=['album','notif','notifLog','unreadChat','lastDailyNotified','lastAnniNotified','view','_sectionTs','code','linkedCode','roomId','uid'];
let syncUnsub=null, syncTimer=null, lastPushed=null, applyingRemote=false, syncStarted=false;
function sectionSnapshot(){
  const out={};
  for(const sec in SECTIONS){out[sec]={};SECTIONS[sec].forEach(f=>{out[sec][f]=S[f]===undefined?null:S[f]})}
  return out;
}
function buildSyncPayload(){
  const p={_sectionTs:{...S._sectionTs},updatedAt:Date.now()};
  for(const sec in SECTIONS)SECTIONS[sec].forEach(f=>{p[f]=S[f]===undefined?null:S[f]});
  return p;
}
function getRoomId(){
  // 共有ルームは1つだけ。つくる側が作った6文字コード（S.roomId）がそのまま部屋の名前。
  // 参加する側も同じroomIdを入れるので、必ず同じ部屋になる。
  return String(S.roomId||'').trim().toLowerCase();
}
function setSyncStatus(text){
  const a=$('syncStatus'),b=$('syncStatusCard');
  if(a)a.textContent='同期：'+text;
  if(b)b.textContent='同期：'+text;
}
function markChangedSections(){
  const snap=sectionSnapshot();const now=Date.now();
  for(const sec in snap){
    if(!lastPushed||JSON.stringify(lastPushed[sec])!==JSON.stringify(snap[sec]))S._sectionTs[sec]=now;
  }
  return snap;
}
function scheduleSync(){
  // 初回マージが終わるまでは自動送信しない（連携直後の競合を防ぐ）
  if(!firebaseReady||!db||!S.linked||!syncStarted)return;
  if(!auth||!auth.currentUser)return; // ログインしていないと同期しない
  clearTimeout(syncTimer);
  syncTimer=setTimeout(()=>{pushToFirestore().catch(e=>{console.warn('sync push failed',e);setSyncStatus('同期エラー（また試します）')})},800);
}
async function pushToFirestore(){
  if(!firebaseReady||!db||!S.linked||applyingRemote)return;
  if(!auth||!auth.currentUser)return; // ログイン必須
  const room=getRoomId();if(!room)return;
  setSyncStatus('同期中…');
  const snap=markChangedSections();
  await db.collection('couples').doc(room).set(buildSyncPayload(),{merge:true});
  lastPushed=snap;saveLocal();
  setSyncStatus('同期済み ✓');
}
function applyRemoteSection(sec,data){
  SECTIONS[sec].forEach(f=>{
    if(data[f]===undefined)return;
    if(f==='pushSubs'&&data[f]&&typeof data[f]==='object'){
      // pushSubsは {uid: Push購読情報} の共有オブジェクト。相手の分を取り込みつつ、自分の分は自分の端末の値を正とする
      const mine=(S.uid&&S.pushSubs)?S.pushSubs[S.uid]:undefined;
      S.pushSubs={...data[f]};
      if(mine)S.pushSubs[S.uid]=mine;
    }else S[f]=data[f];
  });
}
function startSync(){
  if(!firebaseReady||!db){setSyncStatus('オフライン（この端末だけに保存）');return}
  if(!auth||!auth.currentUser){setSyncStatus('ログインすると同期できます');return}
  if(!S.linked){setSyncStatus('オフライン（この端末だけに保存）');return}
  const room=getRoomId();if(!room){setSyncStatus('オフライン（この端末だけに保存）');return}
  stopSync();
  setSyncStatus('同期中…');
  const ref=db.collection('couples').doc(room);
  ref.get().then(async snap=>{
    if(!snap.exists){
      // 初回：この端末のデータを部屋に作る
      const s=sectionSnapshot();const now=Date.now();
      for(const sec in s)S._sectionTs[sec]=now;
      await ref.set(buildSyncPayload(),{merge:true});
      lastPushed=s;saveLocal();setSyncStatus('同期済み ✓');
    }else{
      const data=snap.data()||{};const remoteTs=data._sectionTs||{};let applied=false;
      const oldMsgIds=new Set((S.messages||[]).map(m=>m.id));
      for(const sec in SECTIONS){
        if((remoteTs[sec]||0)>(S._sectionTs[sec]||0)){applyRemoteSection(sec,data);S._sectionTs[sec]=remoteTs[sec];applied=true}
      }
      if(applied){
        // 相手からの新しいメッセージがあれば通知する
        const newPartner=(S.messages||[]).filter(m=>m.who==='partner'&&!oldMsgIds.has(m.id));
        saveLocal();renderAll();
        if(newPartner.length)onPartnerMessage(newPartner[newPartner.length-1].text);
        showToast('相手のデータを読み込みました');
      }
      // マージ後の状態を送る（自分が新しいセクションも含めて送るため、lastPushedをリセットして全セクションを送る）
      lastPushed=null;
      await pushToFirestore().catch(()=>{});
      setSyncStatus('同期済み ✓');
    }
    syncStarted=true;
    syncUnsub=ref.onSnapshot(docSnap=>{
      if(!docSnap.exists||applyingRemote)return;
      const data=docSnap.data()||{};const remoteTs=data._sectionTs||{};let applied=false;
      const oldMsgIds=new Set((S.messages||[]).map(m=>m.id));
      applyingRemote=true;
      try{
        for(const sec in SECTIONS){
          if((remoteTs[sec]||0)>(S._sectionTs[sec]||0)){applyRemoteSection(sec,data);S._sectionTs[sec]=remoteTs[sec];applied=true}
        }
        if(applied){
          lastPushed=sectionSnapshot();
          const newPartner=(S.messages||[]).filter(m=>m.who==='partner'&&!oldMsgIds.has(m.id));
          saveLocal();renderAll();
          if(newPartner.length)onPartnerMessage(newPartner[newPartner.length-1].text);
          else showToast('相手のデータが届きました');
          setSyncStatus('同期済み ✓');
        }
      }finally{applyingRemote=false}
    },err=>{console.warn('sync listener error',err);setSyncStatus('同期エラー（また試します）')});
  }).catch(e=>{console.warn('sync start failed',e);setSyncStatus('同期エラー（また試します）')});
}
function stopSync(){
  if(syncUnsub){try{syncUnsub()}catch(e){}syncUnsub=null}
  syncStarted=false;setSyncStatus('オフライン（この端末だけに保存）');
}
window.addEventListener('online',()=>{if(S.linked)startSync()});
window.addEventListener('offline',()=>setSyncStatus('オフライン（この端末だけに保存）'));
// ---------- 招待リンク / 参加 ----------
// つくる側：招待リンクを作る（6文字コードを1回だけ作る）
function createInvite(){
  const code=makeCode();
  S.roomId=code.toLowerCase();S.linked=true;
  save();startSync();maybeRegisterPush();
  showToast('招待リンクを作ったよ。パートナーに送ってね');
}
// 参加する側：コードを1回だけ入れる
function joinRoom(code){
  const c=String(code||'').trim().toUpperCase();
  if(c.length!==6){$('linkMsg').textContent='6文字のコードを入れてね';return false}
  S.roomId=c.toLowerCase();S.linked=true;
  save();startSync();maybeRegisterPush();
  $('linkMsg').textContent='連携しました💕 同期を始めます…';
  return true;
}
// 招待リンク（?invite=CODE）で開いたら、入力なしで自動参加する
function applyInviteFromUrl(){
  try{
    const code=new URLSearchParams(location.search).get('invite');
    if(!code)return;
    const c=String(code).trim().toUpperCase();
    if(c.length!==6)return;
    if(S.roomId===c.toLowerCase()&&S.linked)return;
    S.roomId=c.toLowerCase();S.linked=true;saveLocal();inviteJoined=true;
  }catch(e){}
}
const QUESTIONS=['初めて会ったとき、相手の第一印象は？','相手の好きなところを3つ教えて','ふたりで行きたい場所はどこ？','理想の休日の過ごし方は？','相手に直してほしいことはある？','一番の思い出は？','相手の料理で一番好きなのは？','10年後、ふたりはどうなっていたい？','相手のどんなところにキュンとした？','最近、相手にありがとうと思ったことは？','ふたりのルールを作るなら何？','相手の誕生日にしたいことは？','一緒にやってみたい趣味は？','相手の寝顔を見たことはある？','けんかしたとき、どう仲直りしたい？','相手の笑顔が一番好きな瞬間は？','ふたりで挑戦したいことは？','相手のことを一番に思い出すものは？','デートで一番楽しかったのは？','相手にサプライズするなら何？','ふたりの記念日にしたいことは？','相手の意外な一面は？','一緒に住むならどんな家がいい？','相手の手料理、点数をつけるなら？','ふたりで見たい映画は？','相手の声で好きな言葉は？','最近のふたりのニュースは？','相手と過ごす一番幸せな時間は？','ふたりの将来の夢は？','相手に今伝えたいことは？','初めてのデート、覚えてる？','相手のどんなところを尊敬してる？'];
const IDEAS={ '☕ カフェ':['おしゃれなカフェでケーキを食べる','カフェで読書デート','カフェ巡りスタンプラリー'], '🎬 映画':['話題の映画を観る','おうち映画館（ポップコーン付き）','昔の名作を観る'], '🌿 おでかけ':['公園でピクニック','水族館に行く','夜景を見に行く'], '🏠 おうちデート':['一緒に料理を作る','ボードゲームをする','お互いの好きな曲をかけ合う'], '✈️ 旅行':['日帰り温泉','海に行く','紅葉を見に行く'], '🎨 体験':['陶芸体験','写真を撮りに行く','パン作り体験'] };
const STAMPS=['❤️','😍','🥰','😘','🎉','👍','😂','💐'];
function daysBetween(a,b){return Math.floor((new Date(b)-new Date(a))/86400000)}
function nextOccur(dateStr){if(!dateStr)return null;const now=new Date();const d=new Date(dateStr);let n=new Date(now.getFullYear(),d.getMonth(),d.getDate());if(n<new Date(now.toDateString()))n.setFullYear(n.getFullYear()+1);return n}
function esc(s){return String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
// navigation
document.querySelectorAll('.bottomnav button').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.bottomnav button').forEach(x=>x.classList.remove('active'));b.classList.add('active');document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));$('page-'+b.dataset.page).classList.add('active');if(b.dataset.page==='chat'){S.unreadChat=0;saveLocal();renderBadge()}window.scrollTo(0,0)}));
// home
function renderHome(){
  $('coupleNames').textContent=(S.myName||'あなた')+' 💕 '+(S.partnerName||'パートナー');
  $('daysTogether').textContent=S.anniv?daysBetween(S.anniv,todayStr())+1+'日目':'—日目';
  const annis=[...S.annis.map(a=>({name:a.name,date:a.date})),...(S.anniv?[{name:'付き合った日',date:S.anniv}]:[])];
  let best=null;annis.forEach(a=>{const n=nextOccur(a.date);if(n&&(!best||n<best.d))best={d:n,name:a.name}});
  $('nextAnni').textContent=best?best.name+'まで あと'+Math.ceil((best.d-new Date())/86400000)+'日':'—';
  const b1=nextOccur(S.myBirth),b2=nextOccur(S.partnerBirth);const nb=[b1,b2].filter(Boolean).sort((a,b)=>a-b)[0];
  $('nextBirth').textContent=nb?'あと'+Math.ceil((nb-new Date())/86400000)+'日':'—';
  $('moodSaved').textContent=S.moodMe?('あなた：'+S.moodMe+' ／ パートナー：'+S.moodPartner):'';
  $('wordSaved').textContent=S.word?('「'+S.word+'」'):'';
  $('linkStatusTop').textContent=S.linked?('💕 '+(S.partnerName||'パートナー')+'と連携中（コード：'+(S.roomId||'').toUpperCase()+'）'):'まだ連携していません';
  const evs=S.events.filter(e=>e.date===todayStr());
  $('todayEvents').innerHTML=evs.length?evs.map(e=>'<div class="item">📌 '+esc(e.title)+'（'+esc(e.kind)+'）</div>').join(''):'予定はありません';
  const rc=$('roomCode');if(rc)rc.textContent=(S.roomId||'------').toUpperCase();
  const il=$('inviteLink');if(il)il.textContent=S.roomId?('https://ryoya0320.github.io/aaa/?invite='+S.roomId.toUpperCase()):'';
  const ib=$('inviteBox');if(ib)ib.classList.toggle('hidden',!S.roomId);
}
// 設定タブのプロフィール編集カード
function renderProfileSettings(){
  if($('pfMyName'))$('pfMyName').value=S.myName||'';
  if($('pfPartnerName'))$('pfPartnerName').value=S.partnerName||'';
  if($('pfAnniv'))$('pfAnniv').value=S.anniv||'';
  if($('pfMyBirth'))$('pfMyBirth').value=S.myBirth||'';
  if($('pfPartnerBirth'))$('pfPartnerBirth').value=S.partnerBirth||'';
  if($('pfWord'))$('pfWord').value=S.word||'';
}
$('saveMood').onclick=()=>{S.moodMe=$('moodMe').value;S.moodPartner=$('moodPartner').value;S.moodLog.push({date:todayStr(),who:'あなた',mood:S.moodMe},{date:todayStr(),who:'パートナー',mood:S.moodPartner});addPetXp(2,1);save()};
$('saveWord').onclick=()=>{S.word=$('dailyWord').value.trim();save()};
$('viewToggle').onclick=()=>{S.view=S.view==='あなた'?'パートナー':'あなた';$('viewToggle').textContent=S.view+'表示';save()};
// chat
function renderChat(){
  const box=$('chatBox');let last='';
  box.innerHTML=S.messages.map(m=>{const d=m.date||todayStr();const head=d!==last?(last=d,'<div class="center muted">'+d+'</div>'):'';
    return head+'<div class="msg '+(m.who==='me'?'me':'partner')+'">'+esc(m.text)+'<div class="meta">'+(m.who==='me'?'あなた':'パートナー')+'・既読 <button onclick="delMsg(\''+m.id+'\')">削除</button></div></div>'}).join('');
  box.scrollTop=box.scrollHeight;
}
window.delMsg=id=>{S.messages=S.messages.filter(m=>m.id!==id);save()};
$('sendChat').onclick=()=>{const t=$('chatInput').value.trim();if(!t)return;const who=S.view==='あなた'?'me':'partner';S.messages.push({id:uid(),who,text:t,date:todayStr()});$('chatInput').value='';renderChat();saveAsync();if(who==='me')sendChatPush(t);if(who==='partner')onPartnerMessage(t)};
function onPartnerMessage(t){if(S.notif&&S.notif.msg){showNotif('パートナーからのメッセージ',t);if(!$('page-chat').classList.contains('active')){S.unreadChat=(S.unreadChat||0)+1;saveLocal();renderBadge()}}}
$('chatInput').addEventListener('keydown',e=>{if(e.key==='Enter')$('sendChat').click()});
$('stamps').innerHTML=STAMPS.map(s=>'<button onclick="sendStamp(\''+s+'\')">'+s+'</button>').join('');
window.sendStamp=s=>{const who=S.view==='あなた'?'me':'partner';S.messages.push({id:uid(),who,text:s,date:todayStr()});renderChat();saveAsync();addPetXp(1,0);if(who==='me')sendChatPush(s);if(who==='partner')onPartnerMessage(s)};
// calendar
let calMonth=new Date();calMonth.setDate(1);
function renderCal(){
  const y=calMonth.getFullYear(),m=calMonth.getMonth();
  $('calTitle').textContent=y+'年'+(m+1)+'月';
  const first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate();
  let h=['日','月','火','水','木','金','土'].map(d=>'<div><b>'+d+'</b></div>').join('');
  for(let i=0;i<first;i++)h+='<div></div>';
  for(let d=1;d<=days;d++){const ds=y+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');const has=S.events.some(e=>e.date===ds);h+='<div class="'+(has?'has ':'')+(ds===todayStr()?'today':'')+'">'+d+'</div>'}
  $('calGrid').innerHTML=h;
  $('eventList').innerHTML=S.events.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(e=>'<div class="item">📅 '+e.date+' '+esc(e.title)+'（'+esc(e.kind)+'） <button class="small danger" onclick="delEvent(\''+e.id+'\')">削除</button></div>').join('')||'<p class="muted">予定はまだありません</p>';
}
window.delEvent=id=>{S.events=S.events.filter(e=>e.id!==id);save()};
$('prevMonth').onclick=()=>{calMonth.setMonth(calMonth.getMonth()-1);renderCal()};
$('nextMonth').onclick=()=>{calMonth.setMonth(calMonth.getMonth()+1);renderCal()};
$('addEvent').onclick=()=>{const d=$('evDate').value,t=$('evTitle').value.trim();if(!d||!t){alert('日付とタイトルを入れてね');return}S.events.push({id:uid(),date:d,title:t,kind:$('evKind').value});$('evTitle').value='';save()};
// diary
function renderDiary(){
  const q=($('diarySearch').value||'').toLowerCase();
  $('diaryList').innerHTML=S.diary.filter(d=>!q||d.title.toLowerCase().includes(q)||d.body.toLowerCase().includes(q)).slice().reverse().map(d=>'<div class="item"><b>'+esc(d.title)+'</b> <span class="muted">'+d.date+' '+esc(d.mood)+'</span><div>'+esc(d.body)+'</div><button class="small secondary" onclick="editDiary(\''+d.id+'\')">編集</button> <button class="small danger" onclick="delDiary(\''+d.id+'\')">削除</button></div>').join('')||'<p class="muted">日記はまだありません</p>';
}
window.delDiary=id=>{S.diary=S.diary.filter(d=>d.id!==id);save()};
window.editDiary=id=>{const d=S.diary.find(x=>x.id===id);if(!d)return;const t=prompt('タイトル',d.title);if(t!==null)d.title=t;const b=prompt('本文',d.body);if(b!==null)d.body=b;save()};
$('saveDiary').onclick=()=>{const t=$('diaryTitle').value.trim(),b=$('diaryBody').value.trim();if(!t&&!b){alert('タイトルか本文を書いてね');return}S.diary.push({id:uid(),date:$('diaryDate').value||todayStr(),title:t||'無題',mood:$('diaryMood').value,body:b});$('diaryTitle').value='';$('diaryBody').value='';addPetXp(3,2);save()};
$('diarySearch').addEventListener('input',renderDiary);
// album
function renderAlbum(){
  $('albumGrid').innerHTML=S.album.slice().reverse().map(p=>'<div><img src="'+p.data+'"><div>'+esc(p.comment||'')+' <span class="muted">'+p.date+'</span></div><button class="small danger" onclick="delPhoto(\''+p.id+'\')">削除</button></div>').join('')||'<p class="muted">写真はまだありません</p>';
}
window.delPhoto=id=>{S.album=S.album.filter(p=>p.id!==id);save()};
$('addPhoto').onclick=()=>{const f=$('photoInput').files[0];if(!f){alert('写真を選んでね');return}const r=new FileReader();r.onload=()=>{try{S.album.push({id:uid(),data:r.result,comment:$('photoComment').value,date:todayStr()});$('photoComment').value='';$('photoInput').value='';save()}catch(e){alert('容量がいっぱいです。写真を減らしてね')}};r.readAsDataURL(f)};
// todo
function renderTodos(){
  $('todoList').innerHTML=S.todos.map(t=>'<div class="item"><input type="checkbox" style="width:auto" '+(t.done?'checked':'')+' onchange="toggleTodo(\''+t.id+'\')"> <span style="'+(t.done?'text-decoration:line-through;opacity:.6':'')+'">'+esc(t.text)+'</span> <span class="pill">'+esc(t.who)+'</span> <button class="small danger" onclick="delTodo(\''+t.id+'\')">削除</button></div>').join('')||'<p class="muted">TODOはありません</p>';
  $('bucketList').innerHTML=S.bucket.map(b=>'<div class="item"><input type="checkbox" style="width:auto" '+(b.done?'checked':'')+' onchange="toggleBucket(\''+b.id+'\')"> <span style="'+(b.done?'text-decoration:line-through;opacity:.6':'')+'">'+esc(b.text)+'</span>'+(b.done?' <span class="pill">達成🎉</span>':'')+' <button class="small danger" onclick="delBucket(\''+b.id+'\')">削除</button></div>').join('')||'<p class="muted">やりたいことはまだありません</p>';
}
window.toggleTodo=id=>{const t=S.todos.find(x=>x.id===id);if(t)t.done=!t.done;save()};
window.delTodo=id=>{S.todos=S.todos.filter(x=>x.id!==id);save()};
window.toggleBucket=id=>{const b=S.bucket.find(x=>x.id===id);if(b){b.done=!b.done;if(b.done){S.diary.push({id:uid(),date:todayStr(),title:'やりたいことが叶った！',mood:'😊 楽しかった',body:'「'+b.text+'」が叶いました🎉'})}}save()};
window.delBucket=id=>{S.bucket=S.bucket.filter(x=>x.id!==id);save()};
$('addTodo').onclick=()=>{const t=$('todoText').value.trim();if(!t)return;S.todos.push({id:uid(),text:t,who:$('todoWho').value,done:false});$('todoText').value='';save()};
$('addBucket').onclick=()=>{const t=$('bucketText').value.trim();if(!t)return;S.bucket.push({id:uid(),text:t,done:false});$('bucketText').value='';save()};
// questions
function isQUnlocked(){const now=new Date();const [h,m]=(S.futariTime||'21:00').split(':').map(Number);const unlock=new Date(now);unlock.setHours(h,m,0,0);return now>=unlock}
function renderQ(){
  const unlocked=isQUnlocked();
  const lockEl=$('qLock');
  if(lockEl)lockEl.textContent=unlocked?'':'ふたりタイム（'+(S.futariTime||'21:00')+'）になったら、今日の質問が開くよ。';
  if($('qText'))$('qText').textContent=unlocked?('Q. '+QUESTIONS[S.qIndex%QUESTIONS.length]):'Q. ？？？（ふたりタイムまでお楽しみに）';
  if($('qAnswer'))$('qAnswer').disabled=!unlocked;
  if($('saveQ'))$('saveQ').disabled=!unlocked;
  if($('nextQ'))$('nextQ').disabled=!unlocked;
  $('qHistory').innerHTML=S.answers.slice().reverse().map(a=>'<div class="item"><b>'+esc(a.q)+'</b><div>あなた：'+esc(a.a)+'</div><div class="muted">'+a.date+'</div></div>').join('')||'<p class="muted">回答はまだありません</p>';
}
$('nextQ').onclick=()=>{S.qIndex=(S.qIndex+1)%QUESTIONS.length;save()};
$('saveQ').onclick=()=>{if(!isQUnlocked())return;const a=$('qAnswer').value.trim();if(!a)return;S.answers.push({q:QUESTIONS[S.qIndex%QUESTIONS.length],a,date:todayStr()});$('qAnswer').value='';addPetXp(5,5);showToast('回答したよ！ もちたまが成長したよ');save()};
// letters
function renderLetters(){
  const now=todayStr();
  $('letterList').innerHTML=S.letters.slice().reverse().map(l=>{const locked=l.date>now;return '<div class="item"><b>💌 手紙</b> 開封日：'+l.date+(locked?' 🔒 開封日まで読めません（あと'+daysBetween(now,l.date)+'日）':'')+'<div>'+(locked?'（中身は開封日まで見えません）':esc(l.body))+'</div><button class="small danger" onclick="delLetter(\''+l.id+'\')">削除</button></div>'}).join('')||'<p class="muted">手紙はまだありません</p>';
}
window.delLetter=id=>{S.letters=S.letters.filter(x=>x.id!==id);save()};
$('saveLetter').onclick=()=>{const b=$('letterBody').value.trim(),d=$('letterDate').value;if(!b||!d){alert('手紙と開封日を入れてね');return}S.letters.push({id:uid(),body:b,date:d});$('letterBody').value='';save()};
// anniversaries
function renderAnnis(){
  $('anniList').innerHTML=S.annis.map(a=>{const n=nextOccur(a.date);return '<div class="item">🎉 '+esc(a.name)+'（'+a.date+'） '+(n?'次の記念日まで あと'+Math.ceil((n-new Date())/86400000)+'日':'')+' <button class="small danger" onclick="delAnni(\''+a.id+'\')">削除</button></div>'}).join('')||'<p class="muted">記念日はまだありません</p>';
}
window.delAnni=id=>{S.annis=S.annis.filter(x=>x.id!==id);save()};
$('addAnni').onclick=()=>{const n=$('anniName').value.trim(),d=$('anniDate').value;if(!n||!d){alert('名前と日付を入れてね');return}S.annis.push({id:uid(),name:n,date:d});$('anniName').value='';save()};
// ideas
let ideaCat=Object.keys(IDEAS)[0];
function renderIdeas(){
  $('ideaCats').innerHTML=Object.keys(IDEAS).map(c=>'<button class="small '+(c===ideaCat?'':'secondary')+'" onclick="pickCat(\''+c+'\')">'+c+'</button>').join('');
  $('ideaList').innerHTML=IDEAS[ideaCat].map(t=>'<div class="item">'+esc(t)+' <button class="small" onclick="ideaToTodo(\''+esc(t)+'\')">TODOへ</button> <button class="small secondary" onclick="ideaToCal(\''+esc(t)+'\')">カレンダーへ</button></div>').join('');
}
window.pickCat=c=>{ideaCat=c;renderIdeas()};
window.ideaToTodo=t=>{S.todos.push({id:uid(),text:t,who:'ふたり',done:false});save();alert('TODOに追加しました')};
window.ideaToCal=t=>{S.events.push({id:uid(),date:todayStr(),title:t,kind:'デート'});save();alert('今日の予定に追加しました')};
// profile / link（設定タブ）
// プロフィール編集（設定タブのカード）
$('saveProfileSettings').onclick=()=>{S.myName=$('pfMyName').value.trim();S.partnerName=$('pfPartnerName').value.trim();S.anniv=$('pfAnniv').value;S.myBirth=$('pfMyBirth').value;S.partnerBirth=$('pfPartnerBirth').value;S.word=$('pfWord').value.trim();save();$('pfMsg').textContent='プロフィールを保存しました';showToast('プロフィールを保存しました')};
// 招待リンク（つくる側）
$('createInvite').onclick=()=>{createInvite()};
// 招待リンクをコピー
$('copyInvite').onclick=()=>{const link='https://ryoya0320.github.io/aaa/?invite='+(S.roomId||'').toUpperCase();if(!S.roomId){showToast('まず「招待リンクを作る」を押してね');return}if(navigator.clipboard)navigator.clipboard.writeText(link).then(()=>showToast('招待リンクをコピーしたよ'));else showToast(link)};
// 参加する側：コードを1回入れるだけ
$('joinRoom').onclick=()=>{joinRoom($('joinCode').value)};
$('joinCode').addEventListener('keydown',e=>{if(e.key==='Enter')$('joinRoom').click()});
$('unlink').onclick=()=>{stopSync();S.linked=false;S.linkedCode='';S.roomId='';save();$('linkMsg').textContent='連携を解除しました。同期も止めました'};
// ---------- アカウント（ログイン） ----------
$('authSignup').onclick=async()=>{if(!auth){showToast('ログイン機能が読み込めていません。ネットを確認してね');return}const em=$('authEmail').value.trim(),pw=$('authPass').value;if(!em||!pw){showToast('メールアドレスとパスワードを入れてね');return}try{await auth.createUserWithEmailAndPassword(em,pw);showToast('登録しました。ログインしました')}catch(e){authErrorToast(e)}};
$('authLogin').onclick=async()=>{if(!auth){showToast('ログイン機能が読み込めていません。ネットを確認してね');return}const em=$('authEmail').value.trim(),pw=$('authPass').value;if(!em||!pw){showToast('メールアドレスとパスワードを入れてね');return}try{await auth.signInWithEmailAndPassword(em,pw);showToast('ログインしました')}catch(e){authErrorToast(e)}};
$('authGoogle').onclick=async()=>{if(!auth||!window.firebase||!firebase.auth.GoogleAuthProvider){showToast('ログイン機能が読み込めていません。ネットを確認してね');return}const provider=new firebase.auth.GoogleAuthProvider();try{await auth.signInWithPopup(provider);showToast('Googleでログインしました')}catch(e){if(e&&e.code==='auth/popup-blocked'){try{await auth.signInWithRedirect(provider);return}catch(e2){authErrorToast(e2);return}}authErrorToast(e)}};
$('authLogout').onclick=async()=>{if(!auth)return;try{await auth.signOut();stopSync();showToast('ログアウトしました')}catch(e){showToast('ログアウトできませんでした')}};
// export/import
$('exportData').onclick=()=>{const t=JSON.stringify(S);if(navigator.clipboard)navigator.clipboard.writeText(t).then(()=>$('ioMsg').textContent='共有データをコピーしました。相手に送ってね');else $('ioMsg').textContent=t};
$('downloadData').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(S)],{type:'application/json'}));a.download='couple-data.json';a.click()};
$('importData').onclick=()=>{try{const d=JSON.parse($('importText').value.trim());if(!d||typeof d!=='object')throw 0;S=d;ensureWallet();if(!S.pushSubs||typeof S.pushSubs!=='object')S.pushSubs={};if(!S.code)S.code=makeCode();if(!S.roomId&&S.linked&&S.linkedCode)S.roomId=String(S.linkedCode).trim().toLowerCase();save();$('ioMsg').textContent='読み込みました💕 ふたりのデータがそろいました'}catch(e){$('ioMsg').textContent='読み込めませんでした。コピーしたテキストが正しいか確認してね'}};
// sample / reset
$('sampleData').onclick=()=>{S.myName='あなた';S.partnerName='パートナー';S.anniv='2025-11-30';S.roomId=S.roomId||makeCode().toLowerCase();S.myBirth='2000-04-01';S.partnerBirth='2000-05-02';S.linked=true;S.love=42;S.wallet={coins:150,goal:1000,goalName:'デート基金',earnedToday:0,earnedDate:todayStr()};S.word='今日もありがとう、大好きだよ';S.messages=[{id:uid(),who:'partner',text:'おはよう☀️ 今日はデート楽しみだね',date:todayStr()},{id:uid(),who:'me',text:'おはよう！楽しみ💕',date:todayStr()}];S.events=[{id:uid(),date:todayStr(),title:'カフェデート',kind:'デート'}];S.diary=[{id:uid(),date:todayStr(),title:'はじめてのカフェ',mood:'😊 楽しかった',body:'ふたりでケーキを食べた。とても幸せだった。'}];S.todos=[{id:uid(),text:'牛乳を買う',who:'あなた',done:false}];S.bucket=[{id:uid(),text:'海に行きたい',done:false}];S.annis=[{id:uid(),name:'付き合った日',date:'2025-11-30'}];save();alert('サンプルを入れました')};
$('resetData').onclick=()=>{if(confirm('本当にすべてのデータを消しますか？')){localStorage.removeItem(KEY);location.reload()}};

// ---------- Pet: もちたま (original) ----------
const SHOP_ITEMS=[
 {id:'flower',name:'お花',cost:5,coins:50,icon:'🌸'},
 {id:'star',name:'星',cost:8,coins:80,icon:'⭐'},
 {id:'heart',name:'ハート',cost:10,coins:100,icon:'💗'},
 {id:'tree',name:'木',cost:15,coins:150,icon:'🌱'},
 {id:'rainbow',name:'にじ',cost:20,coins:200,icon:'🌈'},
];
function petStage(xp){if(xp>=60)return'キラキラ';if(xp>=30)return'にっこり';if(xp>=10)return'もち';return'たまご'}
function addPetXp(xp,pebbles){S.pet.xp+=xp;S.pet.pebbles+=pebbles}
function renderPet(){
  const st=$('petStage');if(!st)return;
  st.textContent=petStage(S.pet.xp);
  $('petXp').textContent=S.pet.xp;$('petPebbles').textContent=S.pet.pebbles;
  const sp=$('petSparkles');if(sp)sp.style.display=S.pet.xp>=60?'':'none';
  const mouth=$('petMouth');if(mouth)mouth.setAttribute('d',S.pet.xp>=30?'M50 64 Q60 74 70 64':'M52 66 Q60 73 68 66');
  const room=$('roomDecor');
  room.innerHTML=S.pet.decor.map(id=>{const it=SHOP_ITEMS.find(x=>x.id===id);return it?'<span title="'+it.name+'">'+it.icon+'</span>':''}).join('')||'<span class="muted">まだ何もないよ。小石でかざろう。</span>';
  $('petShop').innerHTML=SHOP_ITEMS.map(it=>{const owned=S.pet.decor.includes(it.id);return '<button class="'+(owned?'secondary':'')+'" onclick="buyDecor(\''+it.id+'\')">'+it.icon+' '+it.name+'（小石'+it.cost+' / コイン'+it.coins+'）'+(owned?'・もちもの':'')+'</button>'}).join('');
}
window.buyDecor=id=>{const it=SHOP_ITEMS.find(x=>x.id===id);if(!it)return;if(S.pet.decor.includes(id)){S.pet.decor=S.pet.decor.filter(x=>x!==id);save();return}ensureWallet();if((S.wallet.coins||0)>=it.coins){S.wallet.coins-=it.coins}else if(S.pet.pebbles>=it.cost){S.pet.pebbles-=it.cost}else{alert('小石もコインも足りないよ。ミニゲームでコインをためたり、質問に答えたり、日記を書くとたまるよ');return}S.pet.decor.push(id);save();showToast(it.name+'をかざったよ')};
// ---------- Emotion tracker (this month) ----------
function renderMoodChart(){
  const el=$('moodChart');if(!el)return;
  const now=new Date();const ym=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
  const labels=['最高','いい感じ','ふつう','ちょっと疲れた','イライラ'];
  const counts={};labels.forEach(l=>counts[l]=0);
  (S.moodLog||[]).filter(m=>(m.date||'').slice(0,7)===ym).forEach(m=>{const key=labels.find(l=>(m.mood||'').includes(l));if(key)counts[key]++});
  const max=Math.max(1,...Object.values(counts));
  el.innerHTML=labels.map(l=>'<div class="mood-bar"><span class="lbl">'+l+'</span><div class="bar"><div style="width:'+Math.round(counts[l]/max*100)+'%"></div></div><span class="cnt">'+counts[l]+'</span></div>').join('');
}
// ---------- おさいふ（ふたり共有のコイン・仮想マネー） ----------
// コインはアプリ内だけの仮想マネーです。ほんとうのお金ではありません。
const DAILY_COIN_CAP=200;
function walletDailyReset(){ensureWallet();const t=todayStr();if(S.wallet.earnedDate!==t){S.wallet.earnedDate=t;S.wallet.earnedToday=0;saveLocal()}}
function capRemaining(){walletDailyReset();return Math.max(0,DAILY_COIN_CAP-(S.wallet.earnedToday||0))}
function awardCoins(amount){ // ゲームでもらう分（1日の上限つき）。実際に増えた分を返す
  walletDailyReset();
  const got=Math.max(0,Math.min(Math.max(0,Math.round(amount)),capRemaining()));
  if(got>0){S.wallet.coins+=got;S.wallet.earnedToday+=got;}
  return got;
}
function claimCoins(amount,btn,resultEl){
  const got=awardCoins(amount);save();
  if(resultEl)resultEl.textContent=got>0?('🪙 '+got+'コインを受け取ったよ！'):('今日の上限（200コイン）に達したよ。明日また遊んでね');
  if(btn)btn.classList.add('hidden');
  showToast(got>0?got+'コインを受け取ったよ！':'今日はもうコインがもらえないよ');
}
function renderWallet(){
  walletDailyReset();const w=S.wallet;
  if($('walletCoins'))$('walletCoins').textContent=w.coins+' コイン';
  if($('walletToday'))$('walletToday').textContent=w.earnedToday;
  if($('capRemain'))$('capRemain').textContent=capRemaining();
  const goal=Math.max(1,w.goal||1000);
  if($('goalBar'))$('goalBar').style.width=Math.min(100,Math.round(w.coins/goal*100))+'%';
  if($('goalNameText'))$('goalNameText').textContent=w.goalName||'デート基金';
  if($('goalRemain'))$('goalRemain').textContent=Math.max(0,goal-w.coins);
  if($('goalNameInput')&&document.activeElement!==$('goalNameInput'))$('goalNameInput').value=w.goalName||'';
  if($('goalAmountInput')&&document.activeElement!==$('goalAmountInput'))$('goalAmountInput').value=goal;
}
$('saveGoal').onclick=()=>{ensureWallet();const n=$('goalNameInput').value.trim();const g=parseInt($('goalAmountInput').value,10);if(n)S.wallet.goalName=n;if(g&&g>0)S.wallet.goal=Math.min(100000,g);save();$('goalMsg').textContent='目標を保存したよ';showToast('貯金の目標を保存したよ')};

// ---------- ミニゲーム ----------
// 1. もちタップ（15秒）：1タップ＝1コイン
let tap={active:false,score:0,left:15,iv:null};
$('tapStart').onclick=()=>{if(tap.active)return;tap.active=true;tap.score=0;tap.left=15;$('tapScore').textContent='0';$('tapTime').textContent='15';$('tapResult').textContent='';$('tapClaim').classList.add('hidden');$('tapBtn').disabled=false;$('tapStart').disabled=true;
  tap.iv=setInterval(()=>{tap.left--;if(tap.left<=0){endTap()}else $('tapTime').textContent=tap.left},1000)};
function endTap(){clearInterval(tap.iv);tap.active=false;$('tapBtn').disabled=true;$('tapStart').disabled=false;$('tapTime').textContent='0';$('tapResult').textContent='結果：'+tap.score+'タップ！ '+tap.score+'コインがもらえるよ';$('tapClaim').classList.remove('hidden');$('tapClaim').dataset.coins=tap.score}
$('tapBtn').onclick=()=>{if(!tap.active)return;tap.score++;$('tapScore').textContent=tap.score};
$('tapClaim').onclick=e=>{claimCoins(parseInt(e.target.dataset.coins||'0',10),$('tapClaim'),$('tapResult'))};

// 2. もちキャッチ（30秒）：もち＝+3、石＝-5
const CATCH_W=300,CATCH_H=320;
let catchG={active:false,score:0,left:30,items:[],basketX:150,iv:null,raf:0,lastSpawn:0,lastTs:0};
const catchCanvas=$('catchCanvas'),cctx=catchCanvas.getContext('2d');
function spawnCatchItem(){const kind=Math.random()<0.25?'stone':'mochi';catchG.items.push({x:20+Math.random()*(CATCH_W-40),y:-16,vy:0.10+Math.random()*0.06,kind,pink:Math.random()<0.5,r:15})}
function drawCatch(){
  cctx.clearRect(0,0,CATCH_W,CATCH_H);
  for(const it of catchG.items){
    if(it.kind==='mochi'){
      cctx.beginPath();cctx.arc(it.x,it.y,it.r,0,Math.PI*2);cctx.fillStyle=it.pink?'#ffb7d1':'#fff8e7';cctx.fill();cctx.strokeStyle='#f2c9a0';cctx.lineWidth=2;cctx.stroke();
      cctx.fillStyle='#4a2c35';cctx.beginPath();cctx.arc(it.x-5,it.y-2,2.4,0,Math.PI*2);cctx.arc(it.x+5,it.y-2,2.4,0,Math.PI*2);cctx.fill();
      cctx.strokeStyle='#4a2c35';cctx.lineWidth=1.6;cctx.beginPath();cctx.arc(it.x,it.y+3,4,0.15*Math.PI,0.85*Math.PI);cctx.stroke();
    }else{
      cctx.beginPath();cctx.arc(it.x,it.y,it.r,0,Math.PI*2);cctx.fillStyle='#9aa0a6';cctx.fill();cctx.strokeStyle='#6b7178';cctx.lineWidth=2;cctx.stroke();
      cctx.strokeStyle='#6b7178';cctx.lineWidth=1.6;cctx.beginPath();cctx.moveTo(it.x-7,it.y-4);cctx.lineTo(it.x+2,it.y+2);cctx.lineTo(it.x+7,it.y-5);cctx.stroke();
    }
  }
  // basket
  cctx.fillStyle='#ff8fab';
  if(cctx.roundRect){cctx.beginPath();cctx.roundRect(catchG.basketX-45,CATCH_H-30,90,22,8);cctx.fill()}
  else cctx.fillRect(catchG.basketX-45,CATCH_H-30,90,22);
  cctx.fillStyle='#ff5d8f';cctx.fillRect(catchG.basketX-45,CATCH_H-30,90,6);
}
function catchLoop(ts){
  if(!catchG.active)return;
  const dt=ts-(catchG.lastTs||ts);catchG.lastTs=ts;
  if(ts-catchG.lastSpawn>650){catchG.lastSpawn=ts;spawnCatchItem()}
  for(const it of catchG.items)it.y+=it.vy*dt;
  catchG.items=catchG.items.filter(it=>{
    if(it.y>=CATCH_H-46&&Math.abs(it.x-catchG.basketX)<48){
      catchG.score+=it.kind==='mochi'?3:-5;
      $('catchScore').textContent=catchG.score;
      return false;
    }
    return it.y<CATCH_H+24;
  });
  drawCatch();
  catchG.raf=requestAnimationFrame(catchLoop);
}
function catchMove(clientX){const r=catchCanvas.getBoundingClientRect();catchG.basketX=Math.max(45,Math.min(CATCH_W-45,(clientX-r.left)*(CATCH_W/r.width)))}
catchCanvas.addEventListener('pointermove',e=>{if(catchG.active)catchMove(e.clientX)});
catchCanvas.addEventListener('pointerdown',e=>{if(catchG.active)catchMove(e.clientX)});
window.addEventListener('keydown',e=>{if(!catchG.active)return;if(e.key==='ArrowLeft')catchG.basketX=Math.max(45,catchG.basketX-22);if(e.key==='ArrowRight')catchG.basketX=Math.min(CATCH_W-45,catchG.basketX+22)});
$('catchStart').onclick=()=>{if(catchG.active)return;catchG.active=true;catchG.score=0;catchG.left=30;catchG.items=[];catchG.basketX=150;catchG.lastSpawn=0;catchG.lastTs=0;$('catchScore').textContent='0';$('catchTime').textContent='30';$('catchResult').textContent='';$('catchClaim').classList.add('hidden');$('catchStart').disabled=true;drawCatch();
  catchG.raf=requestAnimationFrame(catchLoop);
  catchG.iv=setInterval(()=>{catchG.left--;if(catchG.left<=0){endCatch()}else $('catchTime').textContent=catchG.left},1000)};
function endCatch(){clearInterval(catchG.iv);cancelAnimationFrame(catchG.raf);catchG.active=false;$('catchStart').disabled=false;$('catchTime').textContent='0';const coins=Math.max(0,catchG.score);$('catchResult').textContent='結果：スコア '+catchG.score+'！ '+coins+'コインがもらえるよ';$('catchClaim').classList.remove('hidden');$('catchClaim').dataset.coins=coins}
$('catchClaim').onclick=e=>{claimCoins(parseInt(e.target.dataset.coins||'0',10),$('catchClaim'),$('catchResult'))};
drawCatch();

// 3. ふたりクイズ（10問）：1問正解＝10コイン
const MONEY_QUIZ=[
 {q:'「永遠」を英語でいうと？',c:['Forever','Eternity','Always','Infinity'],a:1},
 {q:'バレンタインデーは何月何日？',c:['1月14日','2月14日','3月14日','12月25日'],a:1},
 {q:'1年は何日？',c:['364日','365日','366日','360日'],a:1},
 {q:'もちたまの好物は？',c:['おもち','ラーメン','ケーキ','サラダ'],a:0},
 {q:'ふたりタイムのいつもの時間は？',c:['20:00','21:00','22:00','19:00'],a:1},
 {q:'虹は何色ある？',c:['5色','6色','7色','8色'],a:2},
 {q:'1週間は何日？',c:['5日','6日','7日','8日'],a:2},
 {q:'ハートの形は左右対称？',c:['はい','いいえ','たまに','わからない'],a:0},
 {q:'このカップルアプリの名前は？',c:['ふたり∞','Eternity','もちたま','Forever'],a:1},
 {q:'ふたりで過ごすと増えるものは？',c:['思い出','宿題','洗濯物','請求書'],a:0},
];
let quiz={active:false,idx:0,correct:0,answered:false};
function showQuizQ(){
  const q=MONEY_QUIZ[quiz.idx];
  $('quizQ').textContent='第'+(quiz.idx+1)+'問：'+q.q;
  $('quizChoices').innerHTML=q.c.map((ch,i)=>'<button class="quiz-choice" onclick="answerQuiz('+i+')">'+ch+'</button>').join('');
  $('quizFeedback').textContent='';quiz.answered=false;
}
window.answerQuiz=i=>{
  if(!quiz.active||quiz.answered)return;quiz.answered=true;
  const q=MONEY_QUIZ[quiz.idx];
  const btns=document.querySelectorAll('#quizChoices .quiz-choice');
  btns.forEach((b,j)=>{b.disabled=true;if(j===q.a)b.classList.add('correct');else if(j===i)b.classList.add('wrong')});
  if(i===q.a){quiz.correct++;$('quizFeedback').textContent='正解！ +10コイン'}else{$('quizFeedback').textContent='ざんねん。正解は「'+q.c[q.a]+'」だよ'}
  setTimeout(()=>{
    quiz.idx++;
    if(quiz.idx>=MONEY_QUIZ.length){endQuiz()}else showQuizQ();
  },900);
};
function endQuiz(){quiz.active=false;$('quizStart').disabled=false;const coins=quiz.correct*10;$('quizQ').textContent='おつかれさま！';$('quizChoices').innerHTML='';$('quizFeedback').textContent='';$('quizResult').textContent='結果：'+quiz.correct+'/10問正解！ '+coins+'コインがもらえるよ';$('quizClaim').classList.remove('hidden');$('quizClaim').dataset.coins=coins}
$('quizStart').onclick=()=>{if(quiz.active)return;quiz.active=true;quiz.idx=0;quiz.correct=0;$('quizResult').textContent='';$('quizClaim').classList.add('hidden');$('quizStart').disabled=true;showQuizQ()};
$('quizClaim').onclick=e=>{claimCoins(parseInt(e.target.dataset.coins||'0',10),$('quizClaim'),$('quizResult'))};

// ---------- Notifications (local, browser-only) ----------
function showToast(msg){const t=$('toast');if(!t)return;t.textContent=msg;t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),3000)}
function renderBadge(){const b=$('chatBadge');if(!b)return;const n=S.unreadChat||0;b.textContent=n;b.classList.toggle('hidden',n<=0)}
function renderNotifCenter(){
  const el=$('notifCenter');if(!el)return;
  el.innerHTML=(S.notifLog||[]).slice().reverse().slice(0,20).map(n=>'<div class="item"><b>'+esc(n.title)+'</b><div>'+esc(n.body)+'</div><div class="muted">'+esc(n.time||'')+'</div></div>').join('')||'<p class="muted">通知はまだありません</p>';
  const st=$('notifState');if(st)st.textContent=('Notification' in window)?('通知の許可：'+Notification.permission):'このブラウザは通知に対応していません';
  if($('notifMsg'))$('notifMsg').checked=!!(S.notif&&S.notif.msg);
  if($('notifDaily'))$('notifDaily').checked=!!(S.notif&&S.notif.daily);
  if($('notifAnni'))$('notifAnni').checked=!!(S.notif&&S.notif.anni);
  if($('futariTime'))$('futariTime').value=S.futariTime||'21:00';
  updatePushUI();
}
function pushNotifLog(title,body){
  S.notifLog=S.notifLog||[];S.notifLog.push({title,body,time:new Date().toLocaleString('ja-JP')});
  if(S.notifLog.length>20)S.notifLog=S.notifLog.slice(-20);
}
function showNotif(title,body){
  pushNotifLog(title,body);saveLocal();renderNotifCenter();showToast(title+'：'+body);
  if(('Notification' in window)&&Notification.permission==='granted'){
    try{new Notification(title,{body,icon:'icon-192.png'})}catch(e){}
  }
}
function checkReminders(){
  const now=new Date();const hh=String(now.getHours()).padStart(2,'0'),mm=String(now.getMinutes()).padStart(2,'0');
  const today=todayStr();
  // Daily question at futari time
  if(S.notif&&S.notif.daily&&(S.futariTime||'21:00')===hh+':'+mm&&S.lastDailyNotified!==today){
    S.lastDailyNotified=today;saveLocal();
    showNotif('ふたりタイム','今日の質問が届いたよ。ふたりで答えてみよう');
  }
  // Anniversary / birthday: once a day
  if(S.notif&&S.notif.anni&&S.lastAnniNotified!==today){
    S.lastAnniNotified=today;
    const targets=[];
    if(S.anniv)targets.push({name:'付き合った日',date:S.anniv});
    (S.annis||[]).forEach(a=>targets.push(a));
    if(S.myBirth)targets.push({name:'あなたの誕生日',date:S.myBirth});
    if(S.partnerBirth)targets.push({name:'パートナーの誕生日',date:S.partnerBirth});
    targets.forEach(t=>{const n=nextOccur(t.date);if(!n)return;const diff=Math.ceil((n-new Date())/86400000);
      if(diff===0)showNotif('今日は'+t.name,'今日は'+t.name+'だよ。お祝いしよう');
      else if(diff===1)showNotif('明日は'+t.name,'明日は'+t.name+'だよ。準備はいい？')});
    saveLocal();
  }
}
function renderAll(){renderHome();renderChat();renderCal();renderDiary();renderAlbum();renderTodos();renderQ();renderLetters();renderAnnis();renderIdeas();renderPet();renderWallet();renderMoodChart();renderNotifCenter();renderBadge();renderProfileSettings();updateAuthUI()}
$('diaryDate').value=todayStr();$('evDate').value=todayStr();
if($('notifPerm'))$('notifPerm').onclick=()=>{if(!('Notification' in window)){alert('このブラウザは通知に対応していません');return}Notification.requestPermission().then(p=>{renderNotifCenter();if(p==='granted'){showToast('通知をオンにしたよ');maybeRegisterPush()}else showToast('通知が許可されなかったよ')})};
if($('pushEnable'))$('pushEnable').onclick=async()=>{
  if(!pushSupported()){showToast('このブラウザはプッシュ通知に対応していません。iPhoneはホーム画面に追加してから開いてね');updatePushUI();return}
  if(!auth||!auth.currentUser){showToast('プッシュ通知にはログインが必要だよ');return}
  if(!S.linked||!getRoomId()){showToast('まず招待リンクかコードで連携してね');return}
  try{
    const p=await Notification.requestPermission();
    if(p!=='granted'){showToast('通知が許可されなかったよ');updatePushUI();return}
    const ok=await registerPushSubscription();
    showToast(ok?'プッシュ通知を有効にしたよ':'プッシュ通知を設定できませんでした。ネットを確認してね');
  }catch(e){showToast('プッシュ通知を設定できませんでした');updatePushUI()}
};
if($('notifMsg'))$('notifMsg').onchange=e=>{S.notif.msg=e.target.checked;saveLocal()};
if($('notifDaily'))$('notifDaily').onchange=e=>{S.notif.daily=e.target.checked;saveLocal()};
if($('notifAnni'))$('notifAnni').onchange=e=>{S.notif.anni=e.target.checked;saveLocal()};
if($('futariTime'))$('futariTime').onchange=e=>{S.futariTime=e.target.value||'21:00';saveLocal();renderQ();showToast('ふたりタイムを'+S.futariTime+'にしたよ')};
if($('syncNow'))$('syncNow').onclick=()=>{if(!S.linked){showToast('まず招待リンクかコードで連携してね');return}if(!auth||!auth.currentUser){showToast('同期するにはログインしてね');return}if(!firebaseReady){showToast('Firebaseに接続できません。この端末だけで使えます');return}pushToFirestore().then(()=>{showToast('同期しました ✓');startSync()}).catch(()=>showToast('同期できませんでした。ネットを確認してね'))};
applyInviteFromUrl();
checkReminders();setInterval(checkReminders,60000);
renderAll();
updatePushUI();
maybeRegisterPush();
if(inviteJoined)showToast('連携しました💕');
if(S.linked)startSync();else setSyncStatus('オフライン（この端末だけに保存）');
