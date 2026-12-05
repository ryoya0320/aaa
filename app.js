// ふたりの場所 — browser-only couple app. All data in localStorage.
const KEY='couple-app-v1';
const APP_VERSION='2026-12-05-fix13'; // アプリの版（状態チェックに表示。更新したら version.json も同じ版に書き換えること）
const $=id=>document.getElementById(id);
const todayStr=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}; // 端末のローカル日付（JSTの朝に前日扱いにならないようUTCではなくローカルで取る）
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function makeCode(){const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<6;i++)s+=c[Math.floor(Math.random()*c.length)];return s}
function load(){try{return JSON.parse(localStorage.getItem(KEY))||null}catch(e){return null}}
function save(){localStorage.setItem(KEY,JSON.stringify(S));renderAll();scheduleSync()}
function saveLocal(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
function saveAsync(){const run=()=>{saveLocal();scheduleSync()};if(window.requestIdleCallback){try{requestIdleCallback(run,{timeout:500});return}catch(e){}}setTimeout(run,0)}
let S=load()||{myName:'',partnerName:'',anniv:'',myBirth:'',partnerBirth:'',code:makeCode(),linked:false,linkedCode:'',roomId:'',uid:'',love:20,moodMe:'',moodPartner:'',moodByUid:{},word:'',messages:[],events:[],diary:[],album:[],albumPhotos:[],albumDeletedIds:[],clientErrors:[],todos:[],bucket:[],answers:[],letters:[],annis:[],qIndex:0,futariTime:'21:00',notif:{msg:true,daily:true,anni:true},pet:{xp:0,pebbles:0,decor:[]},wallet:{coins:0,goal:1000,goalName:'デート基金',earnedToday:0,earnedDate:''},bestScores:{tap:0,catch:0,quiz:0,memory:0},soundOn:true,moodLog:[],notifLog:[],unreadChat:0,lastDailyNotified:'',lastAnniNotified:'',qDate:''};
// Migration for data saved by earlier versions
if(!S.futariTime)S.futariTime='21:00';
if(!S.notif)S.notif={msg:true,daily:true,anni:true};
if(!S.pet)S.pet={xp:0,pebbles:0,decor:[]};
if(!S.moodLog)S.moodLog=[];
if(!S.moodByUid||typeof S.moodByUid!=='object'||Array.isArray(S.moodByUid))S.moodByUid={};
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
if(!S.members||typeof S.members!=='object')S.members={};
function ensureWallet(){if(!S.wallet||typeof S.wallet!=='object')S.wallet={coins:0,goal:1000,goalName:'デート基金',earnedToday:0,earnedDate:''};if(typeof S.wallet.coins!=='number')S.wallet.coins=0;if(typeof S.wallet.goal!=='number'||!S.wallet.goal)S.wallet.goal=1000;if(!S.wallet.goalName)S.wallet.goalName='デート基金';if(typeof S.wallet.earnedToday!=='number')S.wallet.earnedToday=0;if(typeof S.wallet.earnedDate!=='string')S.wallet.earnedDate='';}
ensureWallet();
function ensureBest(){if(!S.bestScores||typeof S.bestScores!=='object')S.bestScores={tap:0,catch:0,quiz:0,memory:0};['tap','catch','quiz','memory'].forEach(k=>{if(typeof S.bestScores[k]!=='number')S.bestScores[k]=0})}
ensureBest();
if(typeof S.soundOn!=='boolean')S.soundOn=true;
// 状態の型を整える（古い保存データ・読み込んだデータ・相手のデータで形が崩れていても落ちないように）
function normalizeState(){
  const arr=v=>Array.isArray(v)?v:[];
  const obj=v=>(v&&typeof v==='object'&&!Array.isArray(v))?v:{};
  const str=v=>typeof v==='string'?v:'';
  S.messages=arr(S.messages).filter(m=>m&&typeof m==='object');
  S.events=arr(S.events);S.diary=arr(S.diary);S.album=arr(S.album);S.todos=arr(S.todos);S.bucket=arr(S.bucket);
  S.answers=arr(S.answers);S.letters=arr(S.letters);S.annis=arr(S.annis);S.moodLog=arr(S.moodLog);S.notifLog=arr(S.notifLog);
  S.deletedMsgIds=arr(S.deletedMsgIds).filter(x=>typeof x==='string');
  S.albumPhotos=arr(S.albumPhotos).filter(p=>p&&typeof p==='object'&&p.mediaId);
  S.albumDeletedIds=arr(S.albumDeletedIds).filter(x=>typeof x==='string');
  S.clientErrors=arr(S.clientErrors).filter(x=>x&&typeof x==='object').slice(-30);
  S.pet=obj(S.pet);if(typeof S.pet.xp!=='number')S.pet.xp=0;if(typeof S.pet.pebbles!=='number')S.pet.pebbles=0;S.pet.decor=arr(S.pet.decor);
  S.notif=obj(S.notif);S.pushSubs=obj(S.pushSubs);S.members=obj(S.members);S._sectionTs=obj(S._sectionTs);S.lastRead=obj(S.lastRead);
  for(const k in S.members){const m=S.members[k];if(!m||typeof m!=='object'||Array.isArray(m)){delete S.members[k];continue}const rec={email:typeof m.email==='string'?m.email:'',name:typeof m.name==='string'?m.name:'',birth:typeof m.birth==='string'?m.birth:'',avatar:typeof m.avatar==='string'?m.avatar:'',lastSeen:typeof m.lastSeen==='number'?m.lastSeen:0};if(m.adminProfile&&typeof m.adminProfile==='object'&&!Array.isArray(m.adminProfile))rec.adminProfile={name:typeof m.adminProfile.name==='string'?m.adminProfile.name:'',birth:typeof m.adminProfile.birth==='string'?m.adminProfile.birth:'',avatar:typeof m.adminProfile.avatar==='string'?m.adminProfile.avatar:'',at:typeof m.adminProfile.at==='number'?m.adminProfile.at:0};if(Array.isArray(m.loginLog))rec.loginLog=m.loginLog.filter(x=>x&&typeof x==='object').slice(-20).map(x=>({at:typeof x.at==='number'?x.at:0,ua:typeof x.ua==='string'?x.ua.slice(0,120):''}));S.members[k]=rec}
  S.moodByUid=obj(S.moodByUid);
  for(const k in S.moodByUid){const e=S.moodByUid[k];if(!e||typeof e!=='object'||Array.isArray(e)){delete S.moodByUid[k];continue}S.moodByUid[k]={mood:typeof e.mood==='string'?e.mood:'',date:typeof e.date==='string'?e.date:''}}
  seedMoodMigration();
  for(const k in S.lastRead){if(typeof S.lastRead[k]!=='string')delete S.lastRead[k]}
  ['myName','partnerName','anniv','myBirth','partnerBirth','word','moodMe','moodPartner','code','linkedCode','roomId','uid','qDate','lastDailyNotified','lastAnniNotified'].forEach(k=>{S[k]=str(S[k])});
  delete S.view; // 旧表示切替の残りを消す（送信者はfromのuidだけで判定）
  if(typeof S.qIndex!=='number')S.qIndex=0;
  if(typeof S.unreadChat!=='number')S.unreadChat=0;
  if(typeof S.linked!=='boolean')S.linked=!!S.linked;
  ensureWallet();ensureBest();
}
normalizeState();

// ---------- ふたりの識別（uidごとに別人として扱う） ----------
// 名前・誕生日・気分・回答は「自分の分だけ」を自分の端末で書き、相手の分は相手の記録（members / moodByUid / answers.from）から読む。
// 以前は myName/partnerName などを共有フィールドで同期していたため、2台で互いの「自分」を上書きし合い、ふたりとして認識できなかった。
function myUid(){return S.uid||''}
function partnerUid(){
  const me=myUid();
  const pick=o=>{if(!o||typeof o!=='object')return '';for(const k in o){if(k&&k!==me)return k}return ''};
  // members の中から「自分のメールアドレスとは違う人」で、最終アクセスが一番新しい人を相手とする。
  // 同じ人が複数のuidで残っている（ログイン方法を変えた等）と、古い記録（名前が空など）を掴んでしまうため。
  const myEmail=(auth&&auth.currentUser&&auth.currentUser.email)||'';
  ensureMembers();
  let best='',bestSeen=-1;
  for(const k in S.members){
    if(!k||k===me)continue;
    const m=S.members[k];if(!m||typeof m!=='object')continue;
    if(myEmail&&m.email&&m.email===myEmail)continue;
    const seen=typeof m.lastSeen==='number'?m.lastSeen:0;
    if(seen>bestSeen){bestSeen=seen;best=k}
  }
  if(best)return best;
  return pick(S.pushSubs)||pick(S.lastRead)||'';
}
// 同じメールアドレスで複数のuid記録が残っていたら、一番新しいものだけ残す（部屋の掃除）
function pruneMembers(){
  ensureMembers();
  const byEmail={};
  for(const k in S.members){
    const m=S.members[k];if(!m||typeof m!=='object')continue;
    const em=m.email||'';if(!em)continue;
    const seen=typeof m.lastSeen==='number'?m.lastSeen:0;
    if(!byEmail[em]||seen>byEmail[em].seen)byEmail[em]={uid:k,seen};
  }
  let changed=false;
  for(const k in S.members){
    const m=S.members[k];if(!m||typeof m!=='object')continue;
    const em=m.email||'';if(!em)continue;
    if(byEmail[em]&&byEmail[em].uid!==k){delete S.members[k];changed=true}
  }
  return changed;
}
function myDisplayName(){const m=myUid();return S.myName||(m&&S.members&&S.members[m]&&S.members[m].name)||'あなた'}
function partnerDisplayName(){const p=partnerUid();return (p&&S.members&&S.members[p]&&S.members[p].name)||S.partnerName||'パートナー'}
function partnerBirth(){const p=partnerUid();return (p&&S.members&&S.members[p]&&S.members[p].birth)||S.partnerBirth||''}
function myMoodToday(){const me=myUid();const e=(me&&S.moodByUid)?S.moodByUid[me]:null;if(e&&e.date===todayStr())return e.mood||'';return S.moodMe||''}
function partnerMoodToday(){const p=partnerUid();if(!p||!S.moodByUid)return '';const e=S.moodByUid[p];return (e&&e.date===todayStr())?(e.mood||''):''}
function seedMoodMigration(){
  // 旧形式（moodMe）から新形式（moodByUid）への移行：自分の分がまだ無ければ今日の分として引き継ぐ
  if(!S.uid||!S.moodMe)return;
  if(!S.moodByUid||typeof S.moodByUid!=='object'||Array.isArray(S.moodByUid))S.moodByUid={};
  if(!S.moodByUid[S.uid])S.moodByUid[S.uid]={mood:S.moodMe,date:todayStr()};
}

// ---------- Firebase Firestore リアルタイム同期 ----------
// 公開用のクライアント設定です（パスワードや秘密情報ではありません）。
const firebaseConfig={apiKey:"AIzaSyCfqydG9N6dbmB9mz32TJCeTmrqdr1nb-8",authDomain:"futari-infinity.firebaseapp.com",projectId:"futari-infinity",storageBucket:"futari-infinity.firebasestorage.app",messagingSenderId:"1043800474616",appId:"1:1043800474616:web:e9d37610254433acba4c0d"};
// プッシュ通知（標準Web Push）のVAPID公開鍵。送信はCloudflare Workerが行う。
const VAPID_PUBLIC_KEY = 'BFGIWbjGRxoX3x2YW-Hdvy6rgBHcwZmWr1Qc--fFjkbexO6cdHND97EMShgJ3NuWL0ijfKZGbbEhwiWbZI7Wo9k';
// 通知送信WorkerのURL（デプロイ後に差し替える）。プレースホルダの間は送信をスキップする。
const PUSH_WORKER_URL = 'https://eternity-push.eternity-73a2e8d5.workers.dev';
let db=null, firebaseReady=false, auth=null;
// 認証まわりの状態。authReady が立つまで同期を始めない（ログイン復元前の permission-denied を防ぐ）。
let authReady=false;
let permRecoveryTried=false, permRecovering=false; // permission-denied からの回復（トークン強制更新）を試したか
let listenerDead=false; // 同期リスナーがエラーで死んでいるか（再試行時に張り直す）
let syncStatusText='オフライン（この端末だけに保存）';
let lastSyncOkAt=0; try{lastSyncOkAt=+localStorage.getItem('eternity-lastsync')||0}catch(e){} // 最後に同期が成功した時刻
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
function providerIds(u){return (u&&Array.isArray(u.providerData))?u.providerData.map(p=>p&&p.providerId).filter(Boolean):[]}
function hasPasswordProvider(u){return providerIds(u).includes('password')}
function providerLabel(u){
  const labels=providerIds(u).map(id=>id==='password'?'メールアドレスとパスワード':id==='google.com'?'Google':id);
  return labels.length?labels.join('・'):'—';
}
function fmtAuthDate(v){
  if(!v)return '—';
  const d=new Date(v);
  return isNaN(d)?'—':d.toLocaleString('ja-JP');
}
function updateAuthUI(){
  const st=$('authStatus');
  const u=auth&&auth.currentUser;
  if(st)st.textContent=u?('ログイン中：'+u.email):'ログインしていません';
  const out=$('authOut'), inn=$('authIn');
  if(out)out.classList.toggle('hidden',!!u);
  if(inn)inn.classList.toggle('hidden',!u);
  if(!u)return;
  const set=(id,t)=>{const el=$(id);if(el)el.textContent=t};
  set('acctEmail',u.email||'—');
  set('acctProvider',providerLabel(u));
  set('acctCreated',fmtAuthDate(u.metadata&&u.metadata.creationTime));
  set('acctLastLogin',fmtAuthDate(u.metadata&&u.metadata.lastSignInTime));
  set('acctUid',u.uid||'—');
  const pwUser=hasPasswordProvider(u);
  const pwBlock=$('pwChangeBlock'), emBlock=$('emailChangeBlock'), gNote=$('googleAcctNote'), resetBtn=$('resetMailBtn');
  if(pwBlock)pwBlock.classList.toggle('hidden',!pwUser);
  if(emBlock)emBlock.classList.toggle('hidden',!pwUser);
  if(resetBtn)resetBtn.classList.toggle('hidden',!pwUser);
  if(gNote)gNote.classList.toggle('hidden',pwUser);
}
if(auth){
  auth.onAuthStateChanged(user=>{
    authReady=true; // 最初の認証確定。ここから同期を始めてよい
    permRecoveryTried=false; // ログイン状態が変わったら権限回復をリセットする
    S.uid=user?user.uid:'';
    if(user){restoreAccountProfile();touchMember();try{const mr=S.members[S.uid];if(mr){if(!Array.isArray(mr.loginLog))mr.loginLog=[];const lastL=mr.loginLog[mr.loginLog.length-1];if(!lastL||Date.now()-lastL.at>5*60000){mr.loginLog.push({at:Date.now(),ua:String(navigator.userAgent||'').slice(0,120)});mr.loginLog=mr.loginLog.slice(-20)}}}catch(e){} if(S.linked)save();else saveLocal()}
    saveLocal();updateAuthUI();
    if(!user){try{const le=localStorage.getItem('eternity-last-email');const ei=$('authEmail');if(ei&&!ei.value&&le)ei.value=le}catch(e){}}
    startConfigListeners(); // ログイン状態でconfigの読み直し（権限エラーからの回復）
    applyAccessState();
    if(user){ if(S.linked&&S.roomId)startSync(); maybeRegisterPush(); ensurePushRegistration(true); startCallListener(); }
    else { setSyncStatus('同期するにはログインしてね'); stopCallListener(); }
    updatePushUI();renderDiag();refreshMyPushState(true);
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
function isIosDevice(){return /iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
function isStandaloneApp(){return !!((window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true)}
function updateIosHint(){const el=$('iosPushHint');if(el)el.classList.toggle('hidden',!(isIosDevice()&&!isStandaloneApp()))}
function updatePushUI(){
  updateIosHint();
  renderPushBanner();
  const el=$('pushStatus');if(!el)return;
  let text;
  if(!pushSupported())text='プッシュ通知：このブラウザは対応していません（iPhoneはホーム画面に追加してから開いてね）';
  else if(Notification.permission==='denied')text='プッシュ通知：許可されていません（ブラウザの設定で通知を許可してね）';
  else if(pushSubSaved)text='プッシュ通知：有効';
  else text='プッシュ通知：未設定';
  el.textContent=text;
}
// ---------- 通知を有効にする案内（バナー＋通知カードの案内行） ----------
// 「アプリを開いたときだけメッセージが来る」状態を防ぐため、通知が未設定ならホームで案内する。
const PUSH_BANNER_DISMISS_KEY='eternity-pushbanner-dismiss';
function pushBannerDismissed(){
  try{const t=+localStorage.getItem(PUSH_BANNER_DISMISS_KEY)||0;return Date.now()-t<3*86400000}catch(e){return false}
}
function pushGuideState(){
  // 'ok'（有効）/ 'ask'（許可を聞ける）/ 'denied'（許可されていない）/ 'homescreen'（iOSでホーム画面から開いていない）/ 'unsupported' / null（案内不要）
  if(!auth||!auth.currentUser||!S.linked||!getRoomId())return null; // ログイン＋連携がそろうまでは出さない
  if(isIosDevice()&&!isStandaloneApp())return 'homescreen';
  if(!pushSupported())return 'unsupported';
  if(Notification.permission==='denied')return 'denied';
  if(Notification.permission==='granted')return pushSubSaved?'ok':'ask'; // 許可済みで購読がなければ登録を促す（通常は自己修復で自動登録される）
  return 'ask';
}
function renderPushBanner(){
  const banner=$('pushBanner'),guide=$('pushGuide');
  if(!banner&&!guide)return;
  const st=pushGuideState();
  const texts={
    ask:'🔔 通知を有効にすると、メッセージが届いたときにすぐ知らせられるよ。アプリを閉じていても届くようになるよ。',
    denied:'🔔 通知が許可されていないよ。iPhoneの「設定」→「通知」→「Eternity」で通知を許可してね。許可したらこのアプリを開き直してね。',
    homescreen:'🔔 通知はホーム画面のアイコンから開いたときだけ届くよ。Safariの共有ボタンから「ホーム画面に追加」して、そのアイコンから開いてね。',
    unsupported:'🔔 この開き方では通知が使えないよ。ホーム画面に追加して、そのアイコンから開いてね。'
  };
  const show=st&&st!=='ok';
  if(guide){guide.textContent=show?texts[st]:'';guide.classList.toggle('hidden',!show)}
  if(banner){
    const showBanner=show&&!pushBannerDismissed();
    banner.classList.toggle('hidden',!showBanner);
    if(showBanner){
      const t=$('pushBannerText');if(t)t.textContent=texts[st];
      const b=$('pushBannerEnable');if(b)b.classList.toggle('hidden',st!=='ask');
    }
  }
}
async function enablePush(){
  if(!pushSupported()){showToast('このブラウザはプッシュ通知に対応していません。iPhoneはホーム画面に追加してから開いてね');updatePushUI();return}
  if(!auth||!auth.currentUser){showToast('プッシュ通知にはログインが必要だよ');return}
  if(!S.linked||!getRoomId()){showToast('まず招待リンクかコードで連携してね');return}
  try{
    const p=await Notification.requestPermission();
    if(p!=='granted'){showToast('通知が許可されなかったよ');updatePushUI();refreshMyPushState(true);return}
    const ok=await registerPushSubscription();
    showToast(ok?'プッシュ通知を有効にしたよ':'プッシュ通知を設定できませんでした。ネットを確認してね');
  }catch(e){showToast('プッシュ通知を設定できませんでした');updatePushUI()}
  refreshMyPushState(true);
}
// ---------- 状態チェック（診断） ----------
// 同期や通知が届かないとき、何が足りないか一目で分かるようにする。
let myPushState='確認中…';
let lastPushResult=null; try{lastPushResult=JSON.parse(localStorage.getItem('eternity-lastpush'))}catch(e){}
function fmtHHMM(ts){const d=new Date(ts);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
function writeDiagRows(){
  const u=auth&&auth.currentUser;
  const set=(id,t)=>{const el=$(id);if(el)el.textContent=t};
  set('diagLogin',u?(u.email||'ログイン中'):'していません');
  set('diagLink',(S.linked&&getRoomId())?('連携済み（コード '+getRoomId().toUpperCase()+'）'):'していません');
  set('diagCouple',partnerUid()?('認識済み（相手：'+partnerDisplayName()+'）'):'相手の記録なし（相手がログインすると認識されます）');
  set('diagSync',syncStatusText+'（最終成功 '+(lastSyncOkAt?fmtHHMM(lastSyncOkAt):'まだありません')+'）');
  set('diagPushMe',myPushState);
  set('diagPushPartner',partnerPushSubscription()?'登録あり':'まだ登録なし');
  set('diagPushResult',lastPushResult?((lastPushResult.ok?'成功':'失敗：'+lastPushResult.detail)+'（'+fmtHHMM(lastPushResult.at)+'）'):'まだ送信していません');
  set('diagVersion',APP_VERSION);
  set('appVersionText',APP_VERSION);
  updateIosHint();
}
let lastPushStateRefreshAt=0;
async function refreshMyPushState(force){
  const now=Date.now();
  if(!force&&now-lastPushStateRefreshAt<3000)return;
  lastPushStateRefreshAt=now;
  if(!pushSupported()){myPushState='使えません';writeDiagRows();updatePushUI();return}
  if(Notification.permission==='denied'){myPushState='許可されていません';writeDiagRows();updatePushUI();return}
  if(Notification.permission!=='granted'){myPushState='未設定';writeDiagRows();updatePushUI();return}
  try{
    const reg=await registerSW();
    const sub=await reg.pushManager.getSubscription();
    myPushState=sub?'有効':'未設定';
    pushSubSaved=!!sub&&!!(S.uid&&S.pushSubs&&S.pushSubs[S.uid]);
  }catch(e){myPushState='未設定'}
  writeDiagRows();updatePushUI();
}
function renderDiag(){writeDiagRows();refreshMyPushState(false)}
function recordPushResult(ok,detail){
  lastPushResult={ok:!!ok,detail:String(detail||''),at:Date.now()};
  try{localStorage.setItem('eternity-lastpush',JSON.stringify(lastPushResult))}catch(e){}
  renderDiag();
}
async function postPush(subscription,title,body){
  // Workerへプッシュ送信を依頼し、結果（HTTPステータス等）を記録して返す
  if(!auth||!auth.currentUser)return {ok:false,detail:'ログインしていません'};
  const doFetch=async tok=>{
    const res=await fetch(PUSH_WORKER_URL+'/notify',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+tok},
      body:JSON.stringify({subscription,title,body})
    });
    let text='';try{text=await res.text()}catch(e){}
    return {status:res.status,ok:res.ok,text};
  };
  let idToken=await auth.currentUser.getIdToken();
  let r=await doFetch(idToken);
  if(r.status===401){
    // トークンが古くてWorkerに弾かれた可能性 → 強制更新して1回だけ再送する
    try{idToken=await auth.currentUser.getIdToken(true);r=await doFetch(idToken)}catch(e){}
  }
  const detail=r.ok?('HTTP '+r.status):('HTTP '+r.status+(r.text?'：'+r.text.slice(0,80):''));
  recordPushResult(r.ok,detail);
  return {ok:r.ok,status:r.status,detail,text:r.text};
}
let lastEnsurePushAt=0;
async function ensurePushRegistration(force){
  // 同期が成功するたび／ログイン・連携直後に、自分の購読が部屋（pushSubs）に最新で入っているか確かめる。
  // 許可済みなのに購読がない／古い場合は、操作なしで自動で登録し直す（自己修復）。
  try{
    if(!pushSupported()||!auth||!auth.currentUser||!S.uid)return;
    if(!S.linked||!getRoomId())return;
    if(Notification.permission!=='granted')return;
    const now=Date.now();
    if(!force&&now-lastEnsurePushAt<15000)return;
    lastEnsurePushAt=now;
    const reg=await registerSW();
    // 自己修復（1回だけ）：古い購読は、前のURLで作られたものだと Apple が受理しても端末に表示されないことがある。
    // 今のURLで購読を作り直すため、既存の購読を破棄して取り直す。
    if(!localStorage.getItem('eternity_push_repaired_fix3')){
      localStorage.setItem('eternity_push_repaired_fix3','1');
      const oldSub=await reg.pushManager.getSubscription();
      if(oldSub){
        try{await oldSub.unsubscribe()}catch(e){}
        if(S.pushSubs&&typeof S.pushSubs==='object'){
          for(const k in S.pushSubs){if(S.pushSubs[k]&&S.pushSubs[k].endpoint===oldSub.endpoint)delete S.pushSubs[k]}
        }
        await registerPushSubscription();
        return;
      }
    }
    const sub=await reg.pushManager.getSubscription();
    if(!sub){await registerPushSubscription();return}
    const subJson=sub.toJSON?sub.toJSON():JSON.parse(JSON.stringify(sub));
    if(JSON.stringify(S.pushSubs&&S.pushSubs[S.uid])!==JSON.stringify(subJson))await registerPushSubscription();
    else{pushSubSaved=true;updatePushUI()}
  }catch(e){console.warn('ensure push registration failed',e)}
}
async function sendTestPush(){
  // 自分のスマホ宛てにテスト通知を送り、送信経路（登録→Worker→端末）を1台で確かめる
  const out=$('pushTestResult');const set=t=>{if(out)out.textContent=t};
  if(!pushSupported()){set('この端末・開き方ではプッシュ通知が使えません。iPhoneはホーム画面のアイコンから開いてね');updatePushUI();return}
  if(!auth||!auth.currentUser){set('テストにはログインが必要です。先にログインしてね');return}
  if(!S.linked||!getRoomId()){set('テストには連携が必要です。先に招待リンクで連携してね');return}
  set('送信中…');
  try{
    if(Notification.permission!=='granted'){
      const p=await Notification.requestPermission();
      if(p!=='granted'){set('通知が許可されていません。設定で通知を許可してね');updatePushUI();refreshMyPushState(true);return}
    }
    await registerPushSubscription();
    const reg=await registerSW();
    const sub=await reg.pushManager.getSubscription();
    if(!sub){set('通知の登録ができませんでした。ネットを確認してね');return}
    const subJson=sub.toJSON?sub.toJSON():JSON.parse(JSON.stringify(sub));
    const r=await postPush(subJson,'Eternity テスト','通知テストだよ');
    if(r.ok)set('送信しました（'+r.detail+'）。通知が届くか確認してね。届かないときは、ホーム画面のアイコンから開いているか確認してね');
    else set('送信に失敗しました（'+r.detail+'）');
  }catch(e){console.warn('test push failed',e);set('送信に失敗しました（ネットワークエラー）');recordPushResult(false,'ネットワークエラー')}
  updatePushUI();refreshMyPushState(true);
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
    let subChanged=false;
    if(JSON.stringify(S.pushSubs[S.uid])!==JSON.stringify(subJson)){S.pushSubs[S.uid]=subJson;subChanged=true}
    // 同じ端末（同じendpoint）の古いuidの購読が残っていたら消す（自分宛て・二重送信の防止）
    for(const k in S.pushSubs){
      if(k!==S.uid&&S.pushSubs[k]&&S.pushSubs[k].endpoint&&subJson.endpoint&&S.pushSubs[k].endpoint===subJson.endpoint){delete S.pushSubs[k];subChanged=true}
    }
    if(subChanged)save();
    pushSubSaved=true;updatePushUI();refreshMyPushState(true);
    return true;
  }catch(e){console.warn('push subscription failed',e);updatePushUI();refreshMyPushState(true);return false}
  finally{pushBusy=false}
}
function maybeRegisterPush(){
  // ログイン＋連携済みで、すでに通知が許可されていれば自動で購読を登録する
  if(!pushSupported()){updatePushUI();return}
  if(!auth||!auth.currentUser||!S.linked||!getRoomId())return;
  if(Notification.permission==='granted')registerPushSubscription();
  updatePushUI();
}
async function repairPushSubscription(){
  // 購読を破棄して今のURLで作り直す（手動ボタン用）
  if(!pushSupported())return false;
  try{
    const reg=await registerSW();
    const oldSub=await reg.pushManager.getSubscription();
    if(oldSub){
      try{await oldSub.unsubscribe()}catch(e){}
      if(S.pushSubs&&typeof S.pushSubs==='object'){
        for(const k in S.pushSubs){if(S.pushSubs[k]&&S.pushSubs[k].endpoint===oldSub.endpoint)delete S.pushSubs[k]}
      }
    }
    pushSubSaved=false;
    const ok=await registerPushSubscription();
    if(ok){localStorage.setItem('eternity_push_repaired_fix3','1')}
    return ok;
  }catch(e){console.warn('repair push failed',e);return false}
}
function partnerPushSubscription(){
  if(!S.pushSubs||typeof S.pushSubs!=='object')return null;
  const p=partnerUid();
  if(p&&S.pushSubs[p])return S.pushSubs[p];
  for(const uidKey in S.pushSubs){
    if(uidKey!==S.uid&&S.pushSubs[uidKey])return S.pushSubs[uidKey];
  }
  return null;
}
let partnerPushWarned=false;
async function sendChatPush(text){
  // チャット送信後に相手へプッシュを送る（失敗しても送信自体には影響しない。結果は状態チェックに記録する）
  try{
    if(!PUSH_WORKER_URL||PUSH_WORKER_URL.indexOf('REPLACE_WITH')>=0)return;
    if(!auth||!auth.currentUser){recordPushResult(false,'ログインしていません');return}
    const sub=partnerPushSubscription();
    if(!sub){
      recordPushResult(false,'相手の通知が未登録');
      if(!partnerPushWarned){partnerPushWarned=true;showToast('相手の通知がまだ有効になっていないかも')}
      return;
    }
    const senderName=myDisplayName();
    await postPush(sub,'Eternity',senderName+': '+text);
  }catch(e){console.warn('push notify failed',e);recordPushResult(false,'ネットワークエラー')}
}
// ---------- 管理設定（config）：毎日の質問・メンテナンス・BAN ----------
// Firestoreの config コレクションを管理画面（admin.html）から操作する。
// config/questions {list, todayOverride} / config/app {maintenance, message} / config/bans {uids, rooms}
const OWNER_EMAIL='r3815027@gmail.com';
let appConfig={maintenance:false,message:'',features:{games:true,calls:true}};
function applyFeatureFlags(){
  const f=appConfig.features||{games:true,calls:true};
  const gb=document.querySelector('.bottomnav [data-page="games"]');
  if(gb){gb.style.display=f.games===false?'none':'';if(f.games===false&&gb.classList.contains('active')){const hb=document.querySelector('.bottomnav [data-page="home"]');if(hb)hb.click()}}
}
let banConfig={uids:[],rooms:[],uidUntil:{}};
let configUnsubs=[];
let configRetryTimer=null;
let remoteQ=null; // 管理画面で保存された質問リスト {list, todayOverride}
const QCACHE_KEY='eternity-qcache-v1';
try{const _qc=JSON.parse(localStorage.getItem(QCACHE_KEY));if(_qc&&typeof _qc==='object')remoteQ=_qc}catch(e){}
function saveQCache(){try{localStorage.setItem(QCACHE_KEY,JSON.stringify(remoteQ))}catch(e){}}
function activeQuestions(){return (remoteQ&&Array.isArray(remoteQ.list)&&remoteQ.list.length)?remoteQ.list:QUESTIONS}
function dateHash(str){let h=0;for(let i=0;i<str.length;i++){h=(h*31+str.charCodeAt(i))>>>0}return h}
function overrideActive(){return !!(remoteQ&&remoteQ.todayOverride&&remoteQ.todayOverride.date===todayStr()&&remoteQ.todayOverride.question)}
function questionCycleLength(){return activeQuestions().length+(overrideActive()?1:0)}
function currentQuestion(){
  // 今日の質問は日付で決まる（2台とも同じ・毎日変わる）。管理画面で「今日の質問」が指定されていればそれを優先する。
  // S.qIndex は「別の質問にする」で進めた分（同期される）。
  const list=activeQuestions();
  if(overrideActive()){
    const len=questionCycleLength();
    const idx=(((S.qIndex||0)%len)+len)%len;
    return idx===0?remoteQ.todayOverride.question:list[idx-1];
  }
  return list[(dateHash(todayStr())%list.length+(S.qIndex||0))%list.length];
}
function isOwner(){return !!(auth&&auth.currentUser&&auth.currentUser.email===OWNER_EMAIL)}
function isBanned(){
  if(isOwner())return false; // 管理者はBANされない
  const uid=S.uid||(auth&&auth.currentUser?auth.currentUser.uid:'');
  if(uid&&banConfig.uids.includes(uid))return true;
  if(uid&&banConfig.uidUntil&&typeof banConfig.uidUntil[uid]==='number'&&banConfig.uidUntil[uid]>Date.now())return true; // 一時BAN（期限内のみ）
  const room=getRoomId();
  if(room&&banConfig.rooms.map(r=>String(r).toLowerCase()).includes(room))return true;
  return false;
}
let fsLockY=null;
function setFsScrollLock(on){
  const b=document.body;if(!b)return;
  if(on){if(fsLockY===null){fsLockY=window.scrollY||document.documentElement.scrollTop||0;b.style.top=(-fsLockY)+'px';b.classList.add('scroll-locked')}}
  else if(fsLockY!==null){b.classList.remove('scroll-locked');b.style.top='';const y=fsLockY;fsLockY=null;window.scrollTo(0,y)}
}
function applyAccessState(){
  const maint=!!appConfig.maintenance&&!isOwner();
  const banned=isBanned();
  const mv=$('maintenanceView'),bv=$('banView');
  if(mv){mv.classList.toggle('hidden',!maint);const mm=$('maintenanceMsg');if(mm)mm.textContent=appConfig.message||'メンテナンス中です。少し待ってね'}
  if(bv)bv.classList.toggle('hidden',!banned);
  setFsScrollLock(maint||banned);
  if(banned){stopSync();stopCallListener();endCallLocal('ended',true);setSyncStatus('利用停止中')}
  else if(maint){stopSync();stopCallListener();endCallLocal('ended',true);setSyncStatus('メンテナンス中')}
  else if(S.linked&&auth&&auth.currentUser&&!syncStarted){startSync()}
}
function stopConfigListeners(){configUnsubs.forEach(u=>{try{u()}catch(e){}});configUnsubs=[]}
function startConfigListeners(){
  if(!firebaseReady||!db)return;
  stopConfigListeners();
  const onErr=e=>{console.warn('config listener',e);if((e&&e.code)==='permission-denied'&&auth&&auth.currentUser)recoverFromPermissionDenied();if(configRetryTimer)return;configRetryTimer=setTimeout(()=>{configRetryTimer=null;startConfigListeners()},10000)};
  configUnsubs.push(db.collection('config').doc('app').onSnapshot(snap=>{
    const d=snap.exists?snap.data():{};
    appConfig={maintenance:!!(d&&d.maintenance),message:(d&&d.message)||'',features:{games:!((d&&d.features)&&d.features.games===false),calls:!((d&&d.features)&&d.features.calls===false)}};
    applyAccessState();
    applyFeatureFlags();
  },onErr));
  configUnsubs.push(db.collection('config').doc('bans').onSnapshot(snap=>{
    const d=snap.exists?snap.data():{};
    banConfig={uids:Array.isArray(d&&d.uids)?d.uids.filter(x=>typeof x==='string'):[],rooms:Array.isArray(d&&d.rooms)?d.rooms.filter(x=>typeof x==='string').map(x=>x.toLowerCase()):[],uidUntil:(d&&d.uidUntil&&typeof d.uidUntil==='object'&&!Array.isArray(d.uidUntil))?d.uidUntil:{}};
    applyAccessState();
  },onErr));
  configUnsubs.push(db.collection('config').doc('questions').onSnapshot(snap=>{
    if(snap.exists){
      const d=snap.data()||{};
      remoteQ={list:Array.isArray(d.list)?d.list.filter(x=>typeof x==='string'&&x.trim()):[],todayOverride:(d.todayOverride&&typeof d.todayOverride==='object')?d.todayOverride:null};
      saveQCache();renderQ();renderHomeQ();
    }
  },onErr));
}
// members：管理画面がユーザーを特定できるよう、自分の記録を残す
function ensureMembers(){if(!S.members||typeof S.members!=='object'||Array.isArray(S.members))S.members={}}
// エラーログ収集（管理画面の部屋詳細で確認できるよう、部屋に同期する）
function recordClientError(msg){
  try{
    const m=String(msg||'error').slice(0,200);if(!m)return;
    if(!Array.isArray(S.clientErrors))S.clientErrors=[];
    const last=S.clientErrors[S.clientErrors.length-1];
    if(last&&last.msg===m)return;
    S.clientErrors.push({at:Date.now(),msg:m});
    S.clientErrors=S.clientErrors.slice(-30);
    saveLocal();scheduleSync();
  }catch(e){}
}
window.addEventListener('error',e=>{recordClientError((e&&e.message)||'error')});
window.addEventListener('unhandledrejection',e=>{const r=e&&e.reason;recordClientError('rejection: '+((r&&r.message)||r||'unknown'))});

// アカウントごとのプロフィール自動保存（uid単位で端末に保存し、ログアウト→再ログインでも復元する）
function loadAcctVault(){try{return JSON.parse(localStorage.getItem('eternity-acct-v1')||'{}')}catch(e){return{}}}
function saveAccountProfile(){
  if(!S.uid)return;
  try{
    const v=loadAcctVault();
    const rec={email:(auth&&auth.currentUser&&auth.currentUser.email)||'',name:S.myName||'',birth:S.myBirth||'',avatar:S.myAvatar||'',word:S.word||'',savedAt:Date.now()};
    if(JSON.stringify(v[S.uid])!==JSON.stringify(rec)){v[S.uid]=rec;localStorage.setItem('eternity-acct-v1',JSON.stringify(v))}
    if(rec.email)localStorage.setItem('eternity-last-email',rec.email);
  }catch(e){}
}
function restoreAccountProfile(){
  if(!S.uid)return false;
  let changed=false;
  const rec=loadAcctVault()[S.uid];
  const m=(S.members&&S.members[S.uid])||null;
  // 管理者が設定したプロフィール（adminProfile）が自分の保存より新しければ、そちらを優先して取り込む
  const ap=(m&&m.adminProfile&&typeof m.adminProfile==='object')?m.adminProfile:null;
  if(ap&&typeof ap.at==='number'&&ap.at>((rec&&rec.savedAt)||0)){
    if(ap.name&&ap.name!==S.myName){S.myName=ap.name;changed=true}
    if(ap.birth&&ap.birth!==S.myBirth){S.myBirth=ap.birth;changed=true}
    if(ap.avatar&&ap.avatar!==S.myAvatar){S.myAvatar=ap.avatar;changed=true}
    saveAccountProfile();
  }
  const fill=(key,recVal,memVal)=>{if(!S[key]&&(recVal||memVal)){S[key]=recVal||memVal;changed=true}};
  fill('myName',rec&&rec.name,m&&m.name);
  fill('myBirth',rec&&rec.birth,m&&m.birth);
  fill('myAvatar',rec&&rec.avatar,m&&m.avatar);
  fill('word',rec&&rec.word,'');
  return changed;
}
function touchMember(){
  ensureMembers();
  if(!auth||!auth.currentUser||!S.uid)return;
  // 自分の名前・誕生日は自分のメンバー記録に書く（相手の端末はここから読む）。管理者設定とログイン履歴は消さないよう引き継ぐ
  const prevMem=S.members[S.uid]||{};
  const myRec={email:auth.currentUser.email||'',name:S.myName||'',birth:S.myBirth||'',avatar:S.myAvatar||'',lastSeen:Date.now()};
  if(prevMem.adminProfile)myRec.adminProfile=prevMem.adminProfile;
  if(Array.isArray(prevMem.loginLog))myRec.loginLog=prevMem.loginLog;
  S.members[S.uid]=myRec;
  pruneMembers();
  seedMoodMigration();
  saveAccountProfile();
}
function mergeMembers(remote){
  if(!remote||typeof remote!=='object'||Array.isArray(remote))return false;
  ensureMembers();let changed=false;
  for(const k in remote){
    const r=remote[k];if(!r||typeof r!=='object'||Array.isArray(r))continue;
    const l=S.members[k];
    const rSeen=typeof r.lastSeen==='number'?r.lastSeen:0;
    const lSeen=(l&&typeof l.lastSeen==='number')?l.lastSeen:0;
    if(!l||rSeen>lSeen){const rec={email:typeof r.email==='string'?r.email:'',name:typeof r.name==='string'?r.name:'',birth:typeof r.birth==='string'?r.birth:'',avatar:typeof r.avatar==='string'?r.avatar:'',lastSeen:rSeen};if(r.adminProfile&&typeof r.adminProfile==='object'&&!Array.isArray(r.adminProfile))rec.adminProfile={name:typeof r.adminProfile.name==='string'?r.adminProfile.name:'',birth:typeof r.adminProfile.birth==='string'?r.adminProfile.birth:'',avatar:typeof r.adminProfile.avatar==='string'?r.adminProfile.avatar:'',at:typeof r.adminProfile.at==='number'?r.adminProfile.at:0};else if(l&&l.adminProfile)rec.adminProfile=l.adminProfile;const logs=new Map();((l&&l.loginLog)||[]).forEach(x=>{if(x&&typeof x.at==='number')logs.set(x.at,x)});(Array.isArray(r.loginLog)?r.loginLog:[]).forEach(x=>{if(x&&typeof x.at==='number')logs.set(x.at,{at:x.at,ua:typeof x.ua==='string'?x.ua.slice(0,120):''})});if(logs.size)rec.loginLog=[...logs.values()].sort((a,b)=>a.at-b.at).slice(-20);S.members[k]=rec;changed=true}
  }
  if(pruneMembers())changed=true;
  restoreAccountProfile(); // 自分のメンバー記録が届いたら、空のプロフィール（名前・誕生日・アバター）を復元する
  return changed;
}
function mergeMoodByUid(remote){
  // 気分は uid ごとにマージする（新しい日付の方が勝ち。同日ならどちらでもよい）
  if(!remote||typeof remote!=='object'||Array.isArray(remote))return;
  if(!S.moodByUid||typeof S.moodByUid!=='object'||Array.isArray(S.moodByUid))S.moodByUid={};
  for(const k in remote){
    const r=remote[k];if(!r||typeof r!=='object'||Array.isArray(r))continue;
    const rMood=typeof r.mood==='string'?r.mood:'',rDate=typeof r.date==='string'?r.date:'';
    const l=S.moodByUid[k];
    if(!l||rDate>=(typeof l.date==='string'?l.date:''))S.moodByUid[k]={mood:rMood,date:rDate};
  }
}
// 同期するセクション。アルバム（写真）は1MBの制限を超えるため同期しない（端末内のみ）。
const SECTIONS={
  profile:['anniv','pushSubs','members'], // 名前・誕生日は同期しない（自分の分は自分の端末に持ち、相手の分は members[相手uid] から読む。共有フィールドで同期すると2台で互いの「自分」を上書きしてしまう）。pushSubsは {uid: Push購読情報}、membersは {uid:{email,name,birth,lastSeen}}
  home:['moodByUid','word','moodLog'], // 気分は uid ごと（moodByUid）。旧 moodMe/moodPartner は同期しない（自分の気分のローカル表示用に残す）
  chat:['messages','lastRead','deletedMsgIds'],
  calendar:['events'],
  diary:['diary'],
  album:['albumPhotos','albumDeletedIds'], // ふたりの共有アルバム。写真データ本体は media サブコレクションに置き、ここには軽い索引だけを同期する
  todos:['todos','bucket'],
  questions:['answers','qIndex','futariTime'],
  letters:['letters'],
  annis:['annis'],
  pet:['pet'],
  settings:['qDate','clientErrors'],
  money:['wallet','bestScores'],
};
const LOCAL_ONLY=['album','notif','notifLog','unreadChat','lastDailyNotified','lastAnniNotified','view','_sectionTs','code','linkedCode','roomId','uid','soundOn','myName','partnerName','myBirth','partnerBirth','moodMe','moodPartner'];
let syncUnsub=null, syncTimer=null, lastPushed=null, applyingRemote=false, syncStarted=false;
function sectionSnapshot(){
  const out={};
  for(const sec in SECTIONS){out[sec]={};SECTIONS[sec].forEach(f=>{out[sec][f]=S[f]===undefined?null:S[f]})}
  return out;
}
// Firestoreは undefined を含むデータを丸ごと拒否する（入れ子の深い所でも）。
// 送信前に再帰的に undefined→null へ置き換え、部屋が読み込めなくなる事故を防ぐ。
function sanitizeForFirestore(v){
  if(v===undefined)return null;
  if(v===null||typeof v==='string'||typeof v==='boolean')return v;
  if(typeof v==='number')return Number.isFinite(v)?v:null;
  if(Array.isArray(v))return v.map(sanitizeForFirestore);
  if(typeof v==='object'){const o={};for(const k in v){o[k]=sanitizeForFirestore(v[k])}return o}
  return null;
}
function syncErrorText(e){
  if(!auth||!auth.currentUser)return '同期するにはログインしてね';
  const c=(e&&e.code)||'';
  if(c==='permission-denied')return permRecoveryTried?'同期エラー：permission-denied（ログインし直してみてね）':'同期エラー：permission-denied';
  return '同期エラー'+(c?'：'+c:'（また試します）');
}
let syncRetryTimer=null;
function scheduleSyncRetry(){
  if(syncRetryTimer)return;
  // リスナーが死んでいたら張り直す（pushだけでは相手の更新が届かないため）
  syncRetryTimer=setTimeout(()=>{syncRetryTimer=null;if(S.linked&&auth&&auth.currentUser&&!isBanned()){if(listenerDead||!syncStarted)startSync();else pushToFirestore().catch(()=>{})}},8000);
}
function handleSyncError(e){
  const code=(e&&e.code)||'';
  if(code==='permission-denied'&&auth&&auth.currentUser){recoverFromPermissionDenied();return}
  setSyncStatus(syncErrorText(e));scheduleSyncRetry();
}
async function recoverFromPermissionDenied(){
  // permission-denied は「Firestoreが持つトークンが古い／未伝播」ことが多い。
  // トークンを強制更新して少し待ってから、リスナーごと張り直す（1回だけ。だめならログインし直しを案内）。
  if(permRecovering)return;
  if(!auth||!auth.currentUser){setSyncStatus('同期するにはログインしてね');return}
  if(permRecoveryTried){setSyncStatus('同期エラー：permission-denied（ログインし直してみてね）');scheduleSyncRetry();return}
  permRecoveryTried=true;permRecovering=true;
  setSyncStatus('同期エラー：permission-denied（直しています…）');
  try{await auth.currentUser.getIdToken(true)}catch(e){console.warn('token refresh failed',e)}
  await new Promise(r=>setTimeout(r,1000));
  permRecovering=false;
  startConfigListeners();
  if(S.linked&&auth&&auth.currentUser&&!isBanned())startSync();
  else scheduleSyncRetry();
}
function markSyncOk(){
  lastSyncOkAt=Date.now();
  try{localStorage.setItem('eternity-lastsync',String(lastSyncOkAt))}catch(e){}
  permRecoveryTried=false;
  setSyncStatus('同期済み ✓');
  ensurePushRegistration(); // 同期が通るたびに、自分の通知登録が部屋に入っているか確かめる
}
function buildSyncPayload(){
  const p={_sectionTs:{...S._sectionTs},updatedAt:Date.now()};
  for(const sec in SECTIONS)SECTIONS[sec].forEach(f=>{p[f]=S[f]===undefined?null:S[f]});
  return sanitizeForFirestore(p);
}
function getRoomId(){
  // 共有ルームは1つだけ。つくる側が作った6文字コード（S.roomId）がそのまま部屋の名前。
  // 参加する側も同じroomIdを入れるので、必ず同じ部屋になる。
  return String(S.roomId||'').trim().toLowerCase();
}
function setSyncStatus(text){
  syncStatusText=text;
  const a=$('syncStatus'),b=$('syncStatusCard');
  if(a)a.textContent='同期：'+text;
  if(b)b.textContent='同期：'+text;
  renderDiag();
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
  syncTimer=setTimeout(()=>{pushToFirestore().catch(e=>{console.warn('sync push failed',e);handleSyncError(e)})},800);
}
async function pushToFirestore(){
  if(!firebaseReady||!db||!S.linked||applyingRemote)return;
  if(!auth||!auth.currentUser)return; // ログイン必須
  if(isBanned())return; // BAN中は同期しない
  if(appConfig.maintenance&&!isOwner())return; // メンテナンス中は同期しない（管理者は除く）
  const room=getRoomId();if(!room)return;
  setSyncStatus('同期中…');
  const snap=markChangedSections();
  try{
    await db.collection('couples').doc(room).set(buildSyncPayload(),{merge:true});
  }catch(e){
    console.warn('sync push failed',e);
    handleSyncError(e);
    throw e;
  }
  lastPushed=snap;saveLocal();
  markSyncOk();
}
const SECTION_TYPES={messages:'array',events:'array',diary:'array',todos:'array',bucket:'array',answers:'array',letters:'array',annis:'array',moodLog:'array',albumPhotos:'array',albumDeletedIds:'array',clientErrors:'array',moodByUid:'object',pet:'object',wallet:'object',bestScores:'object',pushSubs:'object',members:'object',lastRead:'object'};
function mergeLastRead(remote){
  if(!remote||typeof remote!=='object'||Array.isArray(remote))return;
  if(!S.lastRead||typeof S.lastRead!=='object')S.lastRead={};
  const idx=id=>{const i=(S.messages||[]).findIndex(m=>m.id===id);return i<0?-1:i};
  for(const k in remote){
    const v=remote[k];if(typeof v!=='string')continue;
    if(!(k in S.lastRead)||idx(v)>=idx(S.lastRead[k]))S.lastRead[k]=v;
  }
}
// メッセージは時刻ゲートで丸ごと差し替えると、2台の時計のズレや同時送信で相手の分が消えたり届かなかったりする。
// そのため id 単位で合体（ユニオン）し、削除は deletedMsgIds（tombstone）で伝える。
function mergeDeletedMsgIds(remote){
  if(!Array.isArray(remote))return;
  if(!Array.isArray(S.deletedMsgIds))S.deletedMsgIds=[];
  const set=new Set(S.deletedMsgIds);
  remote.forEach(id=>{if(typeof id==='string')set.add(id)});
  S.deletedMsgIds=[...set].slice(-300);
}
function mergeMessages(remote){
  if(!Array.isArray(remote))return {changed:false,localOnly:false};
  const deleted=new Set(S.deletedMsgIds||[]);
  const before=JSON.stringify((S.messages||[]).map(m=>[m.id,m.reactions||{}]));
  const byId=new Map();
  (S.messages||[]).forEach(m=>{if(m&&m.id&&!deleted.has(m.id))byId.set(m.id,m)});
  remote.forEach(m=>{
    if(!m||!m.id||deleted.has(m.id))return;
    const cur=byId.get(m.id);
    if(!cur){byId.set(m.id,m);return}
    // リアクションは両側を合体（新しい上書きを優先）
    const rr={...(cur.reactions||{}),...(m.reactions||{})};
    if(JSON.stringify(rr)!==JSON.stringify(cur.reactions||{}))byId.set(m.id,{...cur,reactions:rr});
  });
  const merged=[...byId.values()].sort((a,b)=>((a.ts||0)-(b.ts||0))||String(a.id).localeCompare(String(b.id)));
  const remoteIds=new Set(remote.map(m=>m&&m.id));
  const localOnly=merged.some(m=>!remoteIds.has(m.id));
  const after=JSON.stringify(merged.map(m=>[m.id,m.reactions||{}]));
  if(before!==after){S.messages=merged;return {changed:true,localOnly}}
  return {changed:false,localOnly};
}
// アルバムもメッセージと同じく id 単位で合体し、削除は tombstone（albumDeletedIds）で伝える。
// セクション時刻で丸ごと差し替えると、同時に追加した相手の写真が消えてしまうため。
function mergeAlbumDeletedIds(remote){
  if(!Array.isArray(remote))return;
  if(!Array.isArray(S.albumDeletedIds))S.albumDeletedIds=[];
  const set=new Set(S.albumDeletedIds);
  remote.forEach(id=>{if(typeof id==='string')set.add(id)});
  S.albumDeletedIds=[...set].slice(-300);
}
function mergeAlbumPhotos(remote){
  if(!Array.isArray(remote))return {changed:false,localOnly:false};
  const deleted=new Set(S.albumDeletedIds||[]);
  const before=JSON.stringify((S.albumPhotos||[]).map(p=>p.id));
  const byId=new Map();
  (S.albumPhotos||[]).forEach(p=>{if(p&&p.id&&p.mediaId&&!deleted.has(p.id))byId.set(p.id,p)});
  remote.forEach(p=>{if(p&&p.id&&p.mediaId&&!deleted.has(p.id)&&!byId.has(p.id))byId.set(p.id,p)});
  const merged=[...byId.values()].sort((a,b)=>((a.ts||0)-(b.ts||0))||String(a.id).localeCompare(String(b.id)));
  const remoteIds=new Set(remote.map(p=>p&&p.id));
  const localOnly=merged.some(p=>!remoteIds.has(p.id));
  if(JSON.stringify(merged.map(p=>p.id))!==before){S.albumPhotos=merged;return {changed:true,localOnly}}
  return {changed:false,localOnly};
}
function applyRemoteSection(sec,data){
  SECTIONS[sec].forEach(f=>{
    if(data[f]===undefined)return;
    const v=data[f];
    if(f==='members'){mergeMembers(v);return}
    if(f==='moodByUid'){mergeMoodByUid(v);return}
    if(f==='lastRead'){mergeLastRead(v);return}
    if(f==='pushSubs'){
      // pushSubsは {uid: Push購読情報} の共有オブジェクト。相手の分を取り込みつつ、自分の分は自分の端末の値を正とする
      if(v&&typeof v==='object'&&!Array.isArray(v)){
        const mine=(S.uid&&S.pushSubs)?S.pushSubs[S.uid]:undefined;
        S.pushSubs={...v};
        if(mine)S.pushSubs[S.uid]=mine;
      }
      return;
    }
    // 壊れた相手データで画面が落ちないよう、型が合わない値は取り込まない
    const t=SECTION_TYPES[f];
    if(t==='array'&&!Array.isArray(v))return;
    if(t==='object'&&(typeof v!=='object'||v===null||Array.isArray(v)))return;
    S[f]=v;
  });
}
function startSync(){
  if(!firebaseReady||!db){setSyncStatus('オフライン（この端末だけに保存）');return}
  if(auth&&!authReady){setSyncStatus('ログイン状態を確認中…');return} // 認証が確定する前に始めると permission-denied になる
  if(!auth||!auth.currentUser){setSyncStatus('同期するにはログインしてね');return}
  if(!S.linked){setSyncStatus('オフライン（この端末だけに保存）');return}
  const room=getRoomId();if(!room){setSyncStatus('オフライン（この端末だけに保存）');return}
  if(isBanned()){setSyncStatus('利用停止中');return}
  if(appConfig.maintenance&&!isOwner()){setSyncStatus('メンテナンス中');return}
  stopSync();
  setSyncStatus('同期中…');
  const ref=db.collection('couples').doc(room);
  const attachListener=()=>{
    syncStarted=true;listenerDead=false;
    syncUnsub=ref.onSnapshot(docSnap=>{
      if(applyingRemote)return;
      if(!docSnap.exists)return;
      const data=docSnap.data()||{};
      handleTypingData(data.typing); // 入力中表示はセクション同期とは別に軽く扱う
      const remoteTs=data._sectionTs||{};let applied=false;
      if(data.members)mergeMembers(data.members);
      const oldMsgIds=new Set((S.messages||[]).map(m=>m.id));
      let chatHealNeeded=false;
      applyingRemote=true;
      try{
        for(const sec in SECTIONS){
          if(sec==='chat'){
            mergeDeletedMsgIds(data.deletedMsgIds);
            const mm=mergeMessages(data.messages);
            if(data.lastRead)mergeLastRead(data.lastRead);
            if(mm.changed)applied=true;
            if(mm.localOnly)chatHealNeeded=true;
            S._sectionTs[sec]=Math.max(S._sectionTs[sec]||0,remoteTs[sec]||0);
            continue;
          }
          if(sec==='album'){
            mergeAlbumDeletedIds(data.albumDeletedIds);
            const am=mergeAlbumPhotos(data.albumPhotos);
            if(am.changed)applied=true;
            if(am.localOnly)chatHealNeeded=true;
            S._sectionTs[sec]=Math.max(S._sectionTs[sec]||0,remoteTs[sec]||0);
            continue;
          }
          if((remoteTs[sec]||0)>(S._sectionTs[sec]||0)){applyRemoteSection(sec,data);S._sectionTs[sec]=remoteTs[sec];applied=true}
        }
        if(applied){
          normalizeState();
          lastPushed=chatHealNeeded?null:sectionSnapshot();
          if(chatHealNeeded)setTimeout(()=>scheduleSync(),1200);
          const newPartner=(S.messages||[]).filter(m=>!oldMsgIds.has(m.id)&&!isMineMsg(m)&&m.type!=='call');
          saveLocal();renderAll();
          if(newPartner.length)onPartnerMessage(msgPreview(newPartner[newPartner.length-1]));
          else showToast('相手のデータが届きました');
          maybeMarkRead();
        }
        if(applied||syncStatusText!=='同期済み ✓')markSyncOk();
      }finally{applyingRemote=false}
    },err=>{console.warn('sync listener error',err);listenerDead=true;handleSyncError(err)});
  };
  ref.get().then(async snap=>{
    if(!snap.exists){
      // 初回：この端末のデータを部屋に作る
      const s2=sectionSnapshot();const now=Date.now();
      for(const sec in s2)S._sectionTs[sec]=now;
      await ref.set(buildSyncPayload(),{merge:true});
      lastPushed=s2;saveLocal();markSyncOk();
    }else{
      const data=snap.data()||{};const remoteTs=data._sectionTs||{};let applied=false;
      handleTypingData(data.typing);
      if(data.members)mergeMembers(data.members); // membersは時刻に関わらず常にマージする（相手の記録を消さないため）
      const oldMsgIds=new Set((S.messages||[]).map(m=>m.id));
      let chatHealNeeded=false;
      for(const sec in SECTIONS){
        if(sec==='chat'){
          mergeDeletedMsgIds(data.deletedMsgIds);
          const mm=mergeMessages(data.messages);
          if(data.lastRead)mergeLastRead(data.lastRead);
          if(mm.changed)applied=true;
          S._sectionTs[sec]=Math.max(S._sectionTs[sec]||0,remoteTs[sec]||0);
          continue;
        }
        if(sec==='album'){
          mergeAlbumDeletedIds(data.albumDeletedIds);
          const am=mergeAlbumPhotos(data.albumPhotos);
          if(am.changed)applied=true;
          if(am.localOnly)chatHealNeeded=true;
          S._sectionTs[sec]=Math.max(S._sectionTs[sec]||0,remoteTs[sec]||0);
          continue;
        }
        if((remoteTs[sec]||0)>(S._sectionTs[sec]||0)){applyRemoteSection(sec,data);S._sectionTs[sec]=remoteTs[sec];applied=true}
      }
      if(applied){
        normalizeState();
        // 相手からの新しいメッセージがあれば通知する（通話のシステムメッセージは除く）
        const newPartner=(S.messages||[]).filter(m=>!oldMsgIds.has(m.id)&&!isMineMsg(m)&&m.type!=='call');
        saveLocal();renderAll();
        if(newPartner.length)onPartnerMessage(msgPreview(newPartner[newPartner.length-1]));
        showToast('相手のデータを読み込みました');
      }
      // マージ後の状態を送る（自分が新しいセクションも含めて送るため、lastPushedをリセットして全セクションを送る）
      // 成功・失敗の表示は pushToFirestore 側（markSyncOk / handleSyncError）で行う
      lastPushed=null;
      await pushToFirestore().catch(()=>{});
    }
    attachListener();
  }).catch(e=>{
    console.warn('sync start failed',e);
    if((e&&e.code)==='permission-denied'&&auth&&auth.currentUser){handleSyncError(e);return} // 回復処理が張り直す
    // 最初の読み込みに失敗してもリスナーは張る（あとで届く可能性がある）。エラーコードを表示して再試行する。
    setSyncStatus(syncErrorText(e));
    attachListener();
    scheduleSyncRetry();
  });
}
function stopSync(){
  if(syncUnsub){try{syncUnsub()}catch(e){}syncUnsub=null}
  syncStarted=false;setSyncStatus('オフライン（この端末だけに保存）');
}
window.addEventListener('online',()=>{startConfigListeners();if(S.linked)startSync()});
window.addEventListener('offline',()=>setSyncStatus('オフライン（この端末だけに保存）'));
// ---------- 招待リンク / 参加 ----------
// つくる側：招待リンクを作る（6文字コードを1回だけ作る）
function createInvite(){
  const code=makeCode();
  S.roomId=code.toLowerCase();S.linked=true;
  touchMember();save();startSync();maybeRegisterPush();ensurePushRegistration(true);startCallListener();applyAccessState();
  showToast('招待リンクを作ったよ。パートナーに送ってね');
}
// 参加する側：コードを1回だけ入れる
function joinRoom(code){
  const c=String(code||'').trim().toUpperCase();
  if(c.length!==6){$('linkMsg').textContent='6文字のコードを入れてね';return false}
  S.roomId=c.toLowerCase();S.linked=true;
  touchMember();save();startSync();maybeRegisterPush();ensurePushRegistration(true);startCallListener();applyAccessState();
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
const QUESTIONS=['初めて会ったとき、相手の第一印象は？','相手の好きなところを3つ教えて','ふたりで行きたい場所はどこ？','理想の休日の過ごし方は？','相手に直してほしいことはある？','一番の思い出は？','相手の料理で一番好きなのは？','10年後、ふたりはどうなっていたい？','相手のどんなところにキュンとした？','最近、相手にありがとうと思ったことは？','ふたりのルールを作るなら何？','相手の誕生日にしたいことは？','一緒にやってみたい趣味は？','相手の寝顔を見たことはある？','けんかしたとき、どう仲直りしたい？','相手の笑顔が一番好きな瞬間は？','ふたりで挑戦したいことは？','相手のことを一番に思い出すものは？','デートで一番楽しかったのは？','相手にサプライズするなら何？','ふたりの記念日にしたいことは？','相手の意外な一面は？','一緒に住むならどんな家がいい？','相手の手料理、点数をつけるなら？','ふたりで見たい映画は？','相手の声で好きな言葉は？','最近のふたりのニュースは？','相手と過ごす一番幸せな時間は？','ふたりの将来の夢は？','相手に今伝えたいことは？','初めてのデート、覚えてる？','相手のどんなところを尊敬してる？','相手と初めて手を繋いだとき、どんな気持ちだった？','ふたりで一番笑った出来事は？','相手の好きな食べ物、全部言える？','雨の日デート、どこに行きたい？','相手に似合うと思う色は？','ふたりで作りたい料理は？','相手の口癖、真似できる？','理想の朝ごはんはどんな感じ？','相手と行くなら、海と山どっち？','ふたりのテーマソングを決めるなら何？','相手の優しさに感動した瞬間は？','いつかふたりで飼いたいペットは？','相手の写真で一番好きなのはどれ？','ふたりで行きたい海外旅行先は？','相手に内緒で準備したいプレゼントは？','寝る前に相手に言いたい一言は？','ふたりで挑戦したいスポーツは？','相手の笑い声、どんな感じ？','思い出の場所にまた行くならどこ？','相手と一緒に見たい景色は？','ふたりの記念日プレゼント、理想は？','相手の好きな季節は？','一緒にカラオケで歌いたい曲は？','相手に甘えたいときはどんなとき？','ふたりで作るなら、どんなお弁当？','相手の頑張ってるところ、知ってる？','100年後も一緒にいたい理由は？','ふたりで見たい星空はどこで？','相手の手、どんな感触？','最近ふたりでハマってることは？','相手にありがとうを100回言うなら、最初は何？','ふたりの「いつもの場所」はどこ？'];
const IDEAS={ '☕ カフェ':['おしゃれなカフェでケーキを食べる','カフェで読書デート','カフェ巡りスタンプラリー'], '🎬 映画':['話題の映画を観る','おうち映画館（ポップコーン付き）','昔の名作を観る'], '🌿 おでかけ':['公園でピクニック','水族館に行く','夜景を見に行く'], '🏠 おうちデート':['一緒に料理を作る','ボードゲームをする','お互いの好きな曲をかけ合う'], '✈️ 旅行':['日帰り温泉','海に行く','紅葉を見に行く'], '🎨 体験':['陶芸体験','写真を撮りに行く','パン作り体験'] };
function daysBetween(a,b){return Math.floor((new Date(b)-new Date(a))/86400000)}
function nextOccur(dateStr){if(!dateStr)return null;const now=new Date();const d=new Date(dateStr);let n=new Date(now.getFullYear(),d.getMonth(),d.getDate());if(n<new Date(now.toDateString()))n.setFullYear(n.getFullYear()+1);return n}
function esc(s){return String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
// navigation（5タブ：ホーム／チャット／きろく／ゲーム／もっと）
function switchPage(name){
  document.querySelectorAll('.bottomnav button').forEach(x=>x.classList.toggle('active',x.dataset.page===name));
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  const pg=$('page-'+name);if(pg)pg.classList.add('active');
  document.body.classList.toggle('chat-open',name==='chat'); // チャットは全画面DM表示（ヘッダーとタブバーを隠す）
  if(name==='chat'){S.unreadChat=0;saveLocal();renderBadge();forceScrollChat=true;renderChat();maybeMarkRead()}
  window.scrollTo(0,0);
}
document.querySelectorAll('.bottomnav button').forEach(b=>b.addEventListener('click',()=>switchPage(b.dataset.page)));
const _gear=$('gearBtn');if(_gear)_gear.onclick=()=>switchPage('more');
// きろくタブ：メニューでセクションを切り替える
function switchRec(name){
  document.querySelectorAll('.rec-menu-btn').forEach(b=>b.classList.toggle('active',b.dataset.rec===name));
  document.querySelectorAll('.rec-sec').forEach(s=>s.classList.toggle('active',s.id==='rec-'+name));
}
document.querySelectorAll('.rec-menu-btn').forEach(b=>b.addEventListener('click',()=>switchRec(b.dataset.rec)));
// ゲームタブ：ゲームカードで遊ぶゲームを切り替える
function showGame(name){
  document.querySelectorAll('.game-card').forEach(c=>c.classList.toggle('active',c.dataset.game===name));
  document.querySelectorAll('.game-area').forEach(a=>a.classList.toggle('active',a.id==='game-'+name));
}
document.querySelectorAll('.game-card').forEach(c=>c.addEventListener('click',()=>showGame(c.dataset.game)));
if($('homeWalletCard'))$('homeWalletCard').addEventListener('click',()=>switchPage('games'));
if($('petToShop'))$('petToShop').onclick=()=>switchPage('games');
if($('homeQGo'))$('homeQGo').onclick=()=>switchPage('more');
// home
function renderHome(){updatePartnerVisuals();
  $('coupleNames').innerHTML='<span class="mini-avatar">'+avatarSvg(myAvatarId())+'</span>'+esc(myDisplayName())+' 💕 '+'<span class="mini-avatar">'+avatarSvg(partnerAvatarId())+'</span>'+esc(partnerDisplayName());
  $('daysTogether').textContent=S.anniv?daysBetween(S.anniv,todayStr())+1+'日目':'—日目';
  const annis=[...S.annis.map(a=>({name:a.name,date:a.date})),...(S.anniv?[{name:'付き合った日',date:S.anniv}]:[])];
  let best=null;annis.forEach(a=>{const n=nextOccur(a.date);if(n&&(!best||n<best.d))best={d:n,name:a.name}});
  $('nextAnni').textContent=best?best.name+'まで あと'+Math.ceil((best.d-new Date())/86400000)+'日':'—';
  const b1=nextOccur(S.myBirth),b2=nextOccur(partnerBirth());const nb=[b1,b2].filter(Boolean).sort((a,b)=>a-b)[0];
  $('nextBirth').textContent=nb?'あと'+Math.ceil((nb-new Date())/86400000)+'日':'—';
  const _mm=myMoodToday(),_pm=partnerMoodToday();
  $('moodSaved').textContent=(_mm||_pm)?('あなた：'+(_mm||'まだ')+' ／ '+partnerDisplayName()+'：'+(_pm||'まだ')):'';
  $('wordSaved').textContent=S.word?('「'+S.word+'」'):'';
  $('linkStatusTop').textContent=!S.linked?'まだ連携していません':(partnerUid()?('💕 '+partnerDisplayName()+'とふたりで連携中（コード：'+(S.roomId||'').toUpperCase()+'）'):'相手の参加を待っています（相手がログインするとふたりとして認識されます）');
  const evs=S.events.filter(e=>e.date===todayStr());
  $('todayEvents').innerHTML=evs.length?evs.map(e=>'<div class="item">📌 '+esc(e.title)+'（'+esc(e.kind)+'）</div>').join(''):'予定はありません';
  const rc=$('roomCode');if(rc)rc.textContent=(S.roomId||'------').toUpperCase();
  const il=$('inviteLink');if(il)il.textContent=S.roomId?('https://eternityapp.us.ci/?invite='+S.roomId.toUpperCase()):'';
  const ib=$('inviteBox');if(ib)ib.classList.toggle('hidden',!S.roomId);
  // ホームのおさいふサマリー
  ensureWallet();
  if($('homeWalletCoins'))$('homeWalletCoins').textContent=S.wallet.coins+' コイン';
  const hgoal=Math.max(1,S.wallet.goal||1000);
  if($('homeGoalBar'))$('homeGoalBar').style.width=Math.min(100,Math.round(S.wallet.coins/hgoal*100))+'%';
  if($('homeGoalText'))$('homeGoalText').textContent=(S.wallet.goalName||'デート基金')+'まで あと '+Math.max(0,hgoal-S.wallet.coins)+' コイン';
  renderHomeQ();
}
// ---------- ふたりの質問：回答は uid ごとに別人として扱う ----------
function isMineAnswer(a){if(!a||typeof a!=='object')return false;if(a.from)return a.from===myUid();return true} // from の無い旧回答は自分のものとして扱う
function todayAnswers(){const q=currentQuestion(),d=todayStr();return (S.answers||[]).filter(a=>a&&typeof a==='object'&&a.date===d&&a.q===q)}
function myTodayAnswer(){const l=todayAnswers().filter(isMineAnswer);return l.length?l[l.length-1]:null}
function partnerTodayAnswer(){const l=todayAnswers().filter(a=>!isMineAnswer(a));return l.length?l[l.length-1]:null}
function renderTodayAnswerState(el){
  if(!el)return;
  if(!isQUnlocked()){el.innerHTML='';return}
  const mine=myTodayAnswer(),theirs=partnerTodayAnswer(),pn=partnerDisplayName();
  const lines=[];
  if(mine)lines.push('あなた：'+mine.a);
  if(theirs&&mine)lines.push(pn+'：'+theirs.a);
  else if(theirs&&!mine)lines.push(pn+'は回答済み（あなたが答えると見られるよ）');
  else if(partnerUid())lines.push(pn+'はまだ答えていないよ');
  else if(S.linked)lines.push('相手がログインすると、相手の回答が見られるよ');
  el.innerHTML=lines.map(esc).join('<br>');
}
// ホームの「今日のふたりタイム質問」（開いていればその場で答えられる）
function renderHomeQ(){
  const unlocked=isQUnlocked();
  if($('homeQLock'))$('homeQLock').textContent=unlocked?'':('ふたりタイム（'+(S.futariTime||'21:00')+'）になったら、今日の質問が開くよ。');
  if($('homeQText'))$('homeQText').textContent=unlocked?('Q. '+currentQuestion()):'Q. ？？？（ふたりタイムまでお楽しみに）';
  if($('homeQAnswer'))$('homeQAnswer').disabled=!unlocked;
  if($('homeQSave'))$('homeQSave').disabled=!unlocked;
  if($('homeQGo'))$('homeQGo').classList.toggle('hidden',unlocked);
  renderTodayAnswerState($('homeQPartnerState'));
}
$('homeQSave').onclick=()=>{if(!isQUnlocked())return;const a=$('homeQAnswer').value.trim();if(!a)return;S.answers.push({q:currentQuestion(),a,date:todayStr(),from:myUid(),name:myDisplayName()});$('homeQAnswer').value='';addPetXp(5,5);showToast('回答したよ！ もちたまが成長したよ');save()};
// 設定タブのプロフィール編集カード（自分の名前・誕生日だけ編集する。相手の分は相手の設定から表示する）
function renderProfileSettings(){renderAvatarPicker();
  if($('pfMyName'))$('pfMyName').value=S.myName||'';
  if($('pfAnniv'))$('pfAnniv').value=S.anniv||'';
  if($('pfMyBirth'))$('pfMyBirth').value=S.myBirth||'';
  if($('pfWord'))$('pfWord').value=S.word||'';
  const pi=$('pfPartnerInfo');
  if(pi)pi.textContent=partnerUid()?('相手の名前：'+partnerDisplayName()+'（相手が設定）'+(partnerBirth()?'／相手の誕生日：'+partnerBirth():'')):'相手がログインして名前を設定すると表示されます';
}
// 気分チェックイン（自分の気分だけ保存する。相手の気分は表示だけ）
function renderMood(){
  const sel=$('moodMe');
  if(sel){const m=myMoodToday();if(m&&[...sel.options].some(o=>o.value===m))sel.value=m}
  const lb=$('moodPartnerLabel');if(lb)lb.textContent=partnerDisplayName()+'の気分';
  const tx=$('moodPartnerText');
  if(tx)tx.textContent=partnerUid()?(partnerMoodToday()||'まだ記録なし'):(S.linked?'相手がログインすると相手の気分が表示されます':'連携すると相手の気分が表示されます');
}
$('saveMood').onclick=()=>{const mood=$('moodMe').value;S.moodMe=mood;if(myUid()){if(!S.moodByUid||typeof S.moodByUid!=='object'||Array.isArray(S.moodByUid))S.moodByUid={};S.moodByUid[myUid()]={mood,date:todayStr()}}S.moodLog.push({date:todayStr(),uid:myUid(),name:myDisplayName(),mood});addPetXp(2,1);save()};
$('saveWord').onclick=()=>{S.word=$('dailyWord').value.trim();save()};
// chat（Instagram DM風：吹き出し・既読・入力中・リアクション・返信・写真/動画/ボイス）
function myChatId(){return S.uid||'me-local'}
function isMineMsg(m){if(!m||typeof m!=='object')return false;if(m.from)return m.from===myChatId();return m.who==='me'}
function callText(m){
  const kind=m.callKind==='video'?'ビデオ通話':'通話';
  const icon=m.callKind==='video'?'📹':'📞';
  if(m.outcome==='completed')return icon+' '+kind+' '+fmtDur(m.durationSec||0);
  if(m.outcome==='missed')return isMineMsg(m)?'📞 応答がありませんでした':'📞 不在着信';
  if(m.outcome==='declined')return '📞 通話をキャンセルしました';
  return icon+' '+kind;
}
function msgPreview(m){if(!m)return'';if(m.type==='photo')return'写真を送りました';if(m.type==='video')return'動画を送りました';if(m.type==='audio')return'ボイスメッセージを送りました';if(m.type==='call')return callText(m);return m.text||''}
function msgTs(m){if(m&&typeof m.ts==='number')return m.ts;const d=new Date((m&&m.date)||todayStr());return isNaN(d)?0:d.getTime()}
function fmtClock(ts){const d=new Date(ts);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
function dateLabel(ds){if(ds===todayStr())return'今日';const yd=new Date(Date.now()-86400000);const y=yd.getFullYear()+'-'+String(yd.getMonth()+1).padStart(2,'0')+'-'+String(yd.getDate()).padStart(2,'0');if(ds===y)return'昨日';const d=new Date(ds);return isNaN(d)?ds:(d.getMonth()+1)+'月'+d.getDate()+'日'}
function isEmojiOnly(t){return !!t&&t.length<=8&&/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+$/u.test(t)}
let forceScrollChat=true, chatSig='';
let replyDraft=null, menuMsgId=null;

// --- 既読 ---
function partnerReadIndex(){
  const lr=S.lastRead||{};let best=-1;
  for(const k in lr){if(k===myChatId())continue;const i=(S.messages||[]).findIndex(m=>m.id===lr[k]);if(i>best)best=i}
  return best;
}
function maybeMarkRead(){
  const pg=$('page-chat');
  if(!pg||!pg.classList.contains('active'))return;
  if(document.visibilityState&&document.visibilityState!=='visible')return;
  const msgs=S.messages||[];if(!msgs.length)return;
  const last=msgs[msgs.length-1];
  if(!S.lastRead||typeof S.lastRead!=='object')S.lastRead={};
  if(S.lastRead[myChatId()]!==last.id){S.lastRead[myChatId()]=last.id;saveAsync()}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')maybeMarkRead()});

// --- 入力中表示 ---
let typingState={}, lastTypingWrite=0;
function handleTypingData(t){
  typingState=(t&&typeof t==='object'&&!Array.isArray(t))?t:{};
  updateTypingUI();
}
function partnerTyping(){
  const now=Date.now();
  for(const k in typingState){if(k!==myChatId()&&typeof typingState[k]==='number'&&now-typingState[k]<4000)return true}
  return false;
}
function updateTypingUI(){
  const typing=partnerTyping();
  const r=$('typingRow');if(r)r.classList.toggle('hidden',!typing);
  const ps=$('chatPeerState');if(ps)ps.textContent=typing?'入力中…':(S.word||'Eternity');
  if(typing){const box=$('chatBox');if(box&&box.scrollHeight-box.scrollTop-box.clientHeight<200)box.scrollTop=box.scrollHeight}
}
setInterval(updateTypingUI,1500);
function writeTyping(active){
  if(!firebaseReady||!db||!S.linked||!auth||!auth.currentUser||isBanned())return;
  if(appConfig.maintenance&&!isOwner())return;
  const room=getRoomId();if(!room)return;
  const now=Date.now();
  if(active&&now-lastTypingWrite<2000)return;
  lastTypingWrite=active?now:0; // クリア直後の入力はすぐ書き込めるよう、デバウンスをリセットする
  db.collection('couples').doc(room).set({typing:{[myChatId()]:active?now:0}},{merge:true}).catch(()=>{});
}

// --- メディア（写真・動画）：Firestoreのサブコレクションにチャンク保存 ---
const mediaCache=new Map(), mediaLoading=new Set(), pendingUploads=new Map();
const MEDIA_CHUNK=700000, VIDEO_MAX=10*1024*1024;
function mediaRef(id){const room=getRoomId();return (room&&db)?db.collection('couples').doc(room).collection('media').doc(id):null}
function blobToBase64(blob){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>{const s=String(r.result||'');res(s.slice(s.indexOf(',')+1))};r.onerror=rej;r.readAsDataURL(blob)})}
async function compressPhoto(file){
  const url=URL.createObjectURL(file);
  try{
    const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=url});
    let w=img.naturalWidth,h=img.naturalHeight;
    const scale=Math.min(1,1280/Math.max(w,h));
    w=Math.max(1,Math.round(w*scale));h=Math.max(1,Math.round(h*scale));
    const cv=document.createElement('canvas');cv.width=w;cv.height=h;
    cv.getContext('2d').drawImage(img,0,0,w,h);
    let q=0.8,blob=null;
    for(let t=0;t<3;t++){blob=await new Promise(r=>cv.toBlob(r,'image/jpeg',q));if(blob&&blob.size<900000)break;q-=0.2}
    return {b64:await blobToBase64(blob),w,h};
  }finally{URL.revokeObjectURL(url)}
}
async function loadMedia(id){
  if(mediaCache.has(id))return mediaCache.get(id);
  if(mediaLoading.has(id))return null;
  mediaLoading.add(id);
  try{
    try{const c=localStorage.getItem('eternity-media-'+id);if(c){const o=JSON.parse(c);if(o&&o.url){mediaCache.set(id,o);return o}}}catch(e){}
    const ref=mediaRef(id);if(!ref)throw new Error('no room');
    const metaSnap=await ref.get();
    if(!metaSnap.exists)throw new Error('not found');
    const meta=metaSnap.data()||{};
    const n=typeof meta.chunks==='number'?meta.chunks:0;
    let b64='';
    for(let i=0;i<n;i++){
      const cs=await ref.collection('chunks').doc(String(i).padStart(4,'0')).get();
      if(!cs.exists)throw new Error('chunk missing');
      b64+=(cs.data()||{}).data||'';
    }
    let out;
    if(meta.type==='video'||meta.type==='audio'){
      const bin=atob(b64);const bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
      out={type:meta.type,url:URL.createObjectURL(new Blob([bytes],{type:meta.mime||(meta.type==='audio'?'audio/mp4':'video/mp4')})),duration:typeof meta.duration==='number'?meta.duration:0};
    }else{
      out={type:'photo',url:'data:image/jpeg;base64,'+b64,w:meta.w||0,h:meta.h||0};
      try{localStorage.setItem('eternity-media-'+id,JSON.stringify(out))}catch(e){}
    }
    mediaCache.set(id,out);
    return out;
  }finally{mediaLoading.delete(id)}
}
async function deleteMedia(id){
  try{
    const ref=mediaRef(id);if(!ref)return;
    const cs=await ref.collection('chunks').get();
    const batch=db.batch();cs.forEach(d=>batch.delete(d.ref));batch.delete(ref);
    await batch.commit();
    try{localStorage.removeItem('eternity-media-'+id)}catch(e){}
  }catch(e){console.warn('media delete failed',e)}
}
async function uploadMediaChunks(mediaId,meta,b64,localId){
  const chunks=[];for(let i=0;i<b64.length;i+=MEDIA_CHUNK)chunks.push(b64.slice(i,i+MEDIA_CHUNK));
  const ref=mediaRef(mediaId);
  await ref.set(sanitizeForFirestore(Object.assign({},meta,{chunks:chunks.length})));
  for(let i=0;i<chunks.length;i++){
    await ref.collection('chunks').doc(String(i).padStart(4,'0')).set({data:chunks[i]});
    const p=pendingUploads.get(localId);if(p){p.progress=Math.round((i+1)/chunks.length*100);renderChat()}
  }
}
function finishMediaMessage(m,pushText){
  if(replyDraft){m.replyTo={id:replyDraft.id,text:replyDraft.text};clearReply()}
  S.messages.push(m);
  forceScrollChat=true;renderChat();saveAsync();writeTyping(false);
  sendChatPush(pushText);
  maybeMarkRead();
}
async function handleChatFile(file){
  if(!file)return;
  if(!S.linked||!getRoomId()||!auth||!auth.currentUser){showToast('写真・動画の送信にはログインと連携が必要です');return}
  const isVideo=(file.type||'').startsWith('video/');
  const isPhoto=(file.type||'').startsWith('image/');
  if(!isVideo&&!isPhoto){showToast('写真か動画を選んでね');return}
  if(isVideo&&file.size>VIDEO_MAX){showToast('動画は10MBまでだよ。短い動画を選んでね');return}
  const localId='up'+uid();
  pendingUploads.set(localId,{type:isVideo?'video':'photo',progress:0,error:false,file});
  forceScrollChat=true;renderChat();
  try{
    let b64,w=0,h=0,mime=file.type||'video/mp4';
    if(isPhoto){const r=await compressPhoto(file);b64=r.b64;w=r.w;h=r.h;mime='image/jpeg'}
    else b64=await blobToBase64(file);
    const mediaId=uid();
    await uploadMediaChunks(mediaId,{type:isVideo?'video':'photo',createdBy:myChatId(),createdAt:Date.now(),w,h,mime,size:file.size},b64,localId);
    if(isVideo){const bin=atob(b64);const bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);mediaCache.set(mediaId,{type:'video',url:URL.createObjectURL(new Blob([bytes],{type:mime}))})}
    else{const out={type:'photo',url:'data:image/jpeg;base64,'+b64,w,h};mediaCache.set(mediaId,out);try{localStorage.setItem('eternity-media-'+mediaId,JSON.stringify(out))}catch(e){}}
    pendingUploads.delete(localId);
    finishMediaMessage({id:uid(),from:myChatId(),who:'me',type:isVideo?'video':'photo',mediaId,text:'',date:todayStr(),ts:Date.now()},isVideo?'動画を送りました':'写真を送りました');
  }catch(e){
    console.warn('media upload failed',e);
    const p=pendingUploads.get(localId);if(p){p.error=true;renderChat()}
    showToast('送信できませんでした（'+((e&&e.code)||'エラー')+'）');
  }
}
async function uploadVoice(blob,duration){
  const localId='up'+uid();
  pendingUploads.set(localId,{type:'audio',progress:0,error:false,voice:{blob,duration}});
  forceScrollChat=true;renderChat();
  try{
    const b64=await blobToBase64(blob);
    const mediaId=uid();
    const mime=blob.type||'audio/mp4';
    await uploadMediaChunks(mediaId,{type:'audio',createdBy:myChatId(),createdAt:Date.now(),mime,duration,size:blob.size},b64,localId);
    mediaCache.set(mediaId,{type:'audio',url:URL.createObjectURL(blob),duration});
    pendingUploads.delete(localId);
    finishMediaMessage({id:uid(),from:myChatId(),who:'me',type:'audio',mediaId,duration,text:'',date:todayStr(),ts:Date.now()},'ボイスメッセージを送りました');
  }catch(e){
    console.warn('voice upload failed',e);
    const p=pendingUploads.get(localId);if(p){p.error=true;renderChat()}
    showToast('送信できませんでした（'+((e&&e.code)||'エラー')+'）');
  }
}
// --- ボイスメッセージ録音（最大60秒） ---
let mediaRecorder=null,recChunks=[],recStream=null,recStartAt=0,recTimer=null,recSend=false;
function fmtDur(s){s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function updateRecUI(){
  const el=$('recTime');if(el)el.textContent=fmtDur((Date.now()-recStartAt)/1000);
  if(Date.now()-recStartAt>=60000)stopRecording(true);
}
async function startRecording(){
  if(mediaRecorder&&mediaRecorder.state==='recording')return;
  if(!S.linked||!getRoomId()||!auth||!auth.currentUser){showToast('ボイスメッセージの送信にはログインと連携が必要です');return}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||typeof MediaRecorder==='undefined'){showToast('この端末ではボイスメッセージが使えません');return}
  try{recStream=await navigator.mediaDevices.getUserMedia({audio:true})}
  catch(e){showToast('マイクの許可が必要です。設定でマイクを許可してね');return}
  recChunks=[];recSend=false;
  const mime=(MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported('audio/mp4'))?'audio/mp4':((MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported('audio/webm'))?'audio/webm':'');
  try{mediaRecorder=new MediaRecorder(recStream,mime?{mimeType:mime}:undefined)}
  catch(e){showToast('この端末ではボイスメッセージが使えません');recStream.getTracks().forEach(t=>t.stop());recStream=null;return}
  mediaRecorder.ondataavailable=e=>{if(e.data&&e.data.size)recChunks.push(e.data)};
  mediaRecorder.onstop=()=>{
    clearInterval(recTimer);recTimer=null;
    if(recStream){recStream.getTracks().forEach(t=>t.stop());recStream=null}
    const bar=$('recordBar');if(bar)bar.classList.add('hidden');
    const ib=$('chatInputBar');if(ib)ib.classList.remove('hidden');
    if(recSend&&recChunks.length){
      const blob=new Blob(recChunks,{type:(mediaRecorder&&mediaRecorder.mimeType)||'audio/mp4'});
      uploadVoice(blob,Math.max(1,Math.round((Date.now()-recStartAt)/1000)));
    }
    mediaRecorder=null;
  };
  mediaRecorder.start();
  recStartAt=Date.now();
  const bar=$('recordBar');if(bar)bar.classList.remove('hidden');
  const ib=$('chatInputBar');if(ib)ib.classList.add('hidden');
  updateRecUI();
  recTimer=setInterval(updateRecUI,250);
}
function stopRecording(send){
  recSend=!!send;
  if(mediaRecorder&&mediaRecorder.state!=='inactive')mediaRecorder.stop();
}

// --- 描画 ---
const MOCHI_SVG='<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#ffd6e7"/><ellipse cx="50" cy="58" rx="32" ry="28" fill="#ffb7d1"/><ellipse cx="39" cy="56" rx="3.2" ry="4.5" fill="#3a2c36"/><ellipse cx="61" cy="56" rx="3.2" ry="4.5" fill="#3a2c36"/><path d="M45 63 Q50 68 55 63" fill="none" stroke="#3a2c36" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="31" cy="63" rx="5" ry="2.6" fill="#ff8fb5" opacity=".8"/><ellipse cx="69" cy="63" rx="5" ry="2.6" fill="#ff8fb5" opacity=".8"/><path d="M64 26 L76 19 L75 31 Z" fill="#ff5c8c"/><path d="M64 26 L55 18 L56 30 Z" fill="#ff5c8c"/><circle cx="64" cy="26" r="3.4" fill="#e5487c"/></svg>';

// アバター（選んだアイコンが members 経由で相手にも同期される）
function mochiAvatar(body,bg,acc){
  let a='';
  if(acc==='sprout')a='<path d="M50 30 C46 20 36 18 30 20 C34 28 42 32 50 30 Z" fill="#7bc47f"/><path d="M50 30 C54 20 64 18 70 20 C66 28 58 32 50 30 Z" fill="#95d199"/><path d="M50 32 C50 26 50 22 50 18" stroke="#5da864" stroke-width="2.4" fill="none"/>';
  else if(acc==='ribbon')a='<path d="M64 26 L76 19 L75 31 Z" fill="#ff5c8c"/><path d="M64 26 L55 18 L56 30 Z" fill="#ff5c8c"/><circle cx="64" cy="26" r="3.4" fill="#e5487c"/>';
  else if(acc==='star')a='<path d="M50 12 L53 20 L61 20 L55 25 L57 33 L50 28 L43 33 L45 25 L39 20 L47 20 Z" fill="#ffcf4d" stroke="#eda93c" stroke-width="1.6"/>';
  else if(acc==='flower')a='<g fill="#ff8fb5"><circle cx="66" cy="22" r="5"/><circle cx="75" cy="27" r="5"/><circle cx="72" cy="36" r="5"/><circle cx="63" cy="36" r="5"/><circle cx="60" cy="27" r="5"/></g><circle cx="67" cy="29" r="3.6" fill="#ffd94d"/>';
  return '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="'+bg+'"/><ellipse cx="50" cy="58" rx="32" ry="28" fill="'+body+'"/><ellipse cx="39" cy="56" rx="3.2" ry="4.5" fill="#3a2c36"/><ellipse cx="61" cy="56" rx="3.2" ry="4.5" fill="#3a2c36"/><path d="M45 63 Q50 68 55 63" fill="none" stroke="#3a2c36" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="31" cy="63" rx="5" ry="2.6" fill="#ff8fb5" opacity=".7"/><ellipse cx="69" cy="63" rx="5" ry="2.6" fill="#ff8fb5" opacity=".7"/>'+a+'</svg>';
}
function animalAvatar(kind,bg){
  const face='<ellipse cx="39" cy="56" rx="3.2" ry="4.5" fill="#3a2c36"/><ellipse cx="61" cy="56" rx="3.2" ry="4.5" fill="#3a2c36"/><ellipse cx="31" cy="63" rx="5" ry="2.6" fill="#ff8fb5" opacity=".7"/><ellipse cx="69" cy="63" rx="5" ry="2.6" fill="#ff8fb5" opacity=".7"/>';
  if(kind==='cat')return '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="'+bg+'"/><path d="M28 38 L24 16 L46 26 Z" fill="#ffb7d1"/><path d="M72 38 L76 16 L54 26 Z" fill="#ffb7d1"/><ellipse cx="50" cy="58" rx="32" ry="28" fill="#ffd6e7"/>'+face+'<path d="M46 62 Q50 65 54 62" fill="none" stroke="#3a2c36" stroke-width="2.2" stroke-linecap="round"/><path d="M14 52 H28 M16 62 L29 60 M86 52 H72 M84 62 L71 60" stroke="#3a2c36" stroke-width="1.8" stroke-linecap="round"/></svg>';
  if(kind==='bear')return '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="'+bg+'"/><circle cx="28" cy="30" r="10" fill="#c98d64"/><circle cx="72" cy="30" r="10" fill="#c98d64"/><circle cx="28" cy="30" r="5" fill="#e8b98f"/><circle cx="72" cy="30" r="5" fill="#e8b98f"/><ellipse cx="50" cy="58" rx="32" ry="28" fill="#dcab7e"/>'+face+'<ellipse cx="50" cy="62" rx="7" ry="5" fill="#f7e3cb"/><path d="M47 61 Q50 63 53 61 M50 63 V66 M46 68 Q50 70 54 68" fill="none" stroke="#3a2c36" stroke-width="2" stroke-linecap="round"/></svg>';
  if(kind==='rabbit')return '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="'+bg+'"/><ellipse cx="36" cy="18" rx="7" ry="16" fill="#ffffff"/><ellipse cx="64" cy="18" rx="7" ry="16" fill="#ffffff"/><ellipse cx="36" cy="20" rx="3.4" ry="10" fill="#ffb7d1"/><ellipse cx="64" cy="20" rx="3.4" ry="10" fill="#ffb7d1"/><ellipse cx="50" cy="58" rx="32" ry="28" fill="#ffffff"/>'+face+'<path d="M47 61 Q50 63 53 61" fill="none" stroke="#3a2c36" stroke-width="2.2" stroke-linecap="round"/><path d="M50 64 V67" stroke="#3a2c36" stroke-width="2" stroke-linecap="round"/></svg>';
  return '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="'+bg+'"/><path d="M44 26 Q50 14 56 26 Q50 22 44 26 Z" fill="#ffb340"/><ellipse cx="50" cy="58" rx="32" ry="28" fill="#ffe066"/>'+face+'<path d="M43 61 L57 61 L50 69 Z" fill="#ff9f2e"/></svg>';
}
const AVATARS=[
  {id:'white',name:'しろもち',svg:()=>mochiAvatar('#fff8e7','#ffeef5','sprout')},
  {id:'pink',name:'ピンクもち',svg:()=>mochiAvatar('#ffb7d1','#ffd6e7','ribbon')},
  {id:'blue',name:'そらもち',svg:()=>mochiAvatar('#bfe0ff','#dcefff','star')},
  {id:'mint',name:'ミントもち',svg:()=>mochiAvatar('#c2f2dd','#e2fbf0','sprout')},
  {id:'yellow',name:'レモンもち',svg:()=>mochiAvatar('#ffe89e','#fff6d8','flower')},
  {id:'purple',name:'ゆめもち',svg:()=>mochiAvatar('#ddc8ff','#f0e8ff','star')},
  {id:'cat',name:'ねこ',svg:()=>animalAvatar('cat','#ffe3ef')},
  {id:'bear',name:'くま',svg:()=>animalAvatar('bear','#f7e8d5')},
  {id:'rabbit',name:'うさぎ',svg:()=>animalAvatar('rabbit','#e8f4ff')},
  {id:'chick',name:'ひよこ',svg:()=>animalAvatar('chick','#fff3cf')}
];
function avatarSvg(id){const a=AVATARS.find(x=>x.id===id);return a?a.svg():AVATARS[0].svg()}
function myAvatarId(){return AVATARS.some(x=>x.id===S.myAvatar)?S.myAvatar:'white'}
function partnerAvatarId(){const p=partnerUid();const v=p&&S.members&&S.members[p]&&S.members[p].avatar;return AVATARS.some(x=>x.id===v)?v:'pink'}
function updatePartnerVisuals(){
  const svg=avatarSvg(partnerAvatarId());
  const ca=$('chatAvatar');if(ca)ca.innerHTML=svg;
  const tr=document.querySelector('#typingRow .msg-avatar');if(tr)tr.innerHTML=svg;
  document.querySelectorAll('.call-avatar').forEach(el=>{el.innerHTML=svg});
}
function renderAvatarPicker(){
  const g=$('avatarGrid');if(!g)return;
  g.innerHTML=AVATARS.map(a=>'<button type="button" class="avatar-pick'+(a.id===myAvatarId()?' selected':'')+'" data-avatar="'+a.id+'"><span class="avatar-pick-img">'+a.svg()+'</span><span class="avatar-pick-name">'+a.name+'</span></button>').join('');
  g.querySelectorAll('[data-avatar]').forEach(b=>b.onclick=()=>{S.myAvatar=b.dataset.avatar;touchMember();save();renderAvatarPicker();renderHome();showToast('アバターを変更したよ')});
}
const PLAY_SVG='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5 L18.5 12 L8 18.5 Z" fill="#fff"/></svg>';
const PAUSE_SVG='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="5.5" width="3.4" height="13" rx="1.2" fill="#fff"/><rect x="13.6" y="5.5" width="3.4" height="13" rx="1.2" fill="#fff"/></svg>';
function chatSignature(){
  const msgs=S.messages||[];
  return msgs.length+'|'+(msgs.length?msgs[msgs.length-1].id:'')+'|'+msgs.map(m=>m.reactions?Object.values(m.reactions).join(''):'').join(',')+'|'+partnerReadIndex()+'|'+pendingUploads.size+'|'+[...pendingUploads.values()].map(p=>p.progress+(p.error?'e':'')).join(',');
}
function reactionBadgeHtml(m){
  if(!m.reactions||typeof m.reactions!=='object')return'';
  const emojis=[];
  for(const k in m.reactions){const e=m.reactions[k];if(typeof e==='string'&&e&&!emojis.includes(e))emojis.push(e)}
  return emojis.length?'<span class="reaction-badge">'+emojis.map(esc).join('')+'</span>':'';
}
function waveBars(seed){
  let h=0;const s=String(seed||'x');for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;
  let out='';for(let i=0;i<26;i++){h=(h*1103515245+12345)>>>0;out+='<span style="height:'+(5+(h%15))+'px"></span>'}
  return out;
}
function audioPlayerHtml(m){
  return '<div class="audio-player media-box" data-media="'+esc(m.mediaId||'')+'" data-mtype="audio">'
    +'<button class="audio-play" data-audio-play="'+esc(m.id)+'" aria-label="再生">'+PLAY_SVG+'</button>'
    +'<div class="audio-wave">'+waveBars(m.id||m.mediaId)+'</div>'
    +'<span class="audio-dur">'+fmtDur(m.duration||0)+'</span></div>';
}
function bubbleHtml(m,groupFirst,groupLast){
  const mine=isMineMsg(m);
  const side=mine?'me':'partner';
  const gcls=groupFirst&&groupLast?'g-single':groupFirst?'g-first':groupLast?'g-last':'g-mid';
  const badge=reactionBadgeHtml(m);
  let h='<div class="msg-row '+side+(groupFirst?' group-first':'')+(badge?' has-reaction':'')+'">';
  if(!mine)h+='<span class="msg-avatar">'+(groupLast?avatarSvg(partnerAvatarId()):'')+'</span>';
  h+='<div class="bubble-wrap">';
  if(m.replyTo&&m.replyTo.text){
    h+='<div class="reply-quote '+side+'"><div class="reply-label-line">返信しました</div><div class="quoted-bubble">'+esc(m.replyTo.text)+'</div></div>';
  }
  const isMedia=m.type==='photo'||m.type==='video';
  const isAudio=m.type==='audio';
  h+='<div class="bubble '+side+' '+gcls+(isMedia?' media-bubble':'')+((!isMedia&&!isAudio&&isEmojiOnly(m.text||''))?' emoji-bubble':'')+'" data-mid="'+esc(m.id)+'">';
  if(isMedia){
    h+='<div class="media-box" data-media="'+esc(m.mediaId||'')+'" data-mtype="'+m.type+'"><div class="media-loading">'+(m.type==='video'?'🎬 動画を読み込み中…':'🖼️ 写真を読み込み中…')+'</div></div>';
    if(m.text)h+='<div class="bubble-text media-caption">'+esc(m.text)+'</div>';
  }else if(isAudio){
    h+=audioPlayerHtml(m);
  }else if(isEmojiOnly(m.text||'')){
    h+='<div class="emoji-big">'+esc(m.text)+'</div>';
  }else{
    h+='<div class="bubble-text">'+esc(m.text||'')+'</div>';
  }
  h+=badge+'</div></div></div>';
  return h;
}
function renderChat(){
  const box=$('chatBox');if(!box)return;
  renderChatHead();
  const sig=chatSignature();
  if(sig===chatSig&&box.children.length){updateTypingUI();return}
  chatSig=sig;
  const nearBottom=box.scrollHeight-box.scrollTop-box.clientHeight<180;
  const msgs=S.messages||[];
  const readIdx=partnerReadIndex();
  let lastReadShown=-1;
  msgs.forEach((m,i)=>{if(isMineMsg(m)&&i<=readIdx)lastReadShown=i});
  let h='',lastDate='';
  msgs.forEach((m,i)=>{
    const d=m.date||todayStr();
    if(d!==lastDate){lastDate=d;h+='<div class="date-sep">'+esc(dateLabel(d))+'</div>'}
    if(m.type==='call'){h+='<div class="call-sep">'+esc(callText(m))+'　'+fmtClock(msgTs(m))+'</div>';return}
    const prev=msgs[i-1],next=msgs[i+1];
    const groupFirst=!prev||prev.type==='call'||isMineMsg(prev)!==isMineMsg(m)||(prev.date||todayStr())!==d||(msgTs(m)-msgTs(prev))>5*60000;
    const groupLast=!next||next.type==='call'||isMineMsg(next)!==isMineMsg(m)||(next.date||todayStr())!==d||(msgTs(next)-msgTs(m))>5*60000;
    h+=bubbleHtml(m,groupFirst,groupLast);
    if(groupLast){
      h+='<div class="msg-meta '+(isMineMsg(m)?'me':'partner')+'">'+fmtClock(msgTs(m))+(i===lastReadShown?'　既読':'')+'</div>';
    }
  });
  pendingUploads.forEach((p,localId)=>{
    const label=p.type==='video'?'🎬 動画':p.type==='audio'?'🎤 ボイスメッセージ':'🖼️ 写真';
    h+='<div class="msg-row me group-first"><div class="bubble-wrap"><div class="bubble me pending">'+(p.error?'<div class="bubble-text">送信できませんでした</div><div class="pending-actions"><button data-retry="'+esc(localId)+'">再送</button><button data-drop="'+esc(localId)+'">削除</button></div>':'<div class="bubble-text">'+label+'を送信中… '+p.progress+'%</div><div class="progress"><div style="width:'+p.progress+'%"></div></div>')+'</div></div></div>';
  });
  box.innerHTML=h||'<p class="dm-empty">まだメッセージはありません。最初のメッセージを送ってみよう</p>';
  observeMedia();
  syncAudioUI();
  if(forceScrollChat||nearBottom){box.scrollTop=box.scrollHeight;forceScrollChat=false}
  updateTypingUI();
}
function renderChatHead(){
  const pn=$('chatPeerName');
  if(pn)pn.textContent=partnerDisplayName();
  updatePartnerVisuals();
  updateTypingUI();
}
let mediaObserver=null;
function observeMedia(){
  const box=$('chatBox');if(!box)return;
  if(typeof IntersectionObserver==='undefined'){box.querySelectorAll('.media-box[data-media]').forEach(el=>{if(!el.dataset.done)fillMedia(el)});return}
  if(!mediaObserver){
    mediaObserver=new IntersectionObserver(entries=>{
      entries.forEach(en=>{if(en.isIntersecting){mediaObserver.unobserve(en.target);fillMedia(en.target)}});
    },{root:box,rootMargin:'200px'});
  }
  box.querySelectorAll('.media-box[data-media]').forEach(el=>{if(!el.dataset.done)mediaObserver.observe(el)});
}
async function fillMedia(el){
  const id=el.dataset.media;if(!id)return;
  el.dataset.done='1';
  const isAudio=el.dataset.mtype==='audio';
  try{
    const o=await loadMedia(id);
    if(!o)throw new Error('load failed');
    if(o.type==='audio'){
      audioUrlCache.set(id,o.url);
      el.dataset.url=o.url;
      const d=el.querySelector('.audio-dur');if(d&&o.duration)d.textContent=fmtDur(o.duration);
      syncAudioUI();
    }else if(o.type==='video'){
      el.innerHTML='<video class="chat-video" controls playsinline preload="metadata" src="'+o.url+'"></video>';
      const v=el.querySelector('video');
      if(v)v.addEventListener('loadeddata',()=>{try{const cv=document.createElement('canvas');cv.width=v.videoWidth||320;cv.height=v.videoHeight||240;cv.getContext('2d').drawImage(v,0,0,cv.width,cv.height);v.poster=cv.toDataURL('image/jpeg',0.7)}catch(e){}},{once:true});
    }else{
      el.innerHTML='<img class="chat-img" src="'+o.url+'" alt="写真">';
    }
  }catch(e){
    el.dataset.done='';
    if(isAudio){
      const d=el.querySelector('.audio-dur');if(d)d.textContent='再試行';
    }else{
      el.innerHTML='<div class="media-error">読み込めませんでした<br><button data-media-retry="'+esc(id)+'">再試行</button></div>';
    }
  }
}
// --- ボイスメッセージ再生 ---
let playingAudio=null; // {id, audio}
const audioUrlCache=new Map();
async function toggleAudioPlay(mid){
  const m=(S.messages||[]).find(x=>x.id===mid);if(!m||!m.mediaId)return;
  if(playingAudio&&playingAudio.id===mid){
    if(playingAudio.audio.paused){try{await playingAudio.audio.play()}catch(e){}}else playingAudio.audio.pause();
    syncAudioUI();return;
  }
  if(playingAudio){try{playingAudio.audio.pause()}catch(e){}playingAudio=null}
  let url=audioUrlCache.get(m.mediaId);
  if(!url){
    try{const o=await loadMedia(m.mediaId);if(!o||!o.url)throw new Error('load failed');url=o.url;audioUrlCache.set(m.mediaId,url)}
    catch(e){showToast('ボイスメッセージを読み込めませんでした');return}
  }
  const audio=new Audio(url);
  playingAudio={id:mid,audio};
  audio.addEventListener('timeupdate',syncAudioUI);
  audio.addEventListener('ended',()=>{playingAudio=null;syncAudioUI()});
  audio.addEventListener('pause',syncAudioUI);
  audio.addEventListener('play',syncAudioUI);
  try{await audio.play()}catch(e){showToast('再生できませんでした');playingAudio=null}
  syncAudioUI();
}
function syncAudioUI(){
  document.querySelectorAll('[data-audio-play]').forEach(btn=>{
    const id=btn.dataset.audioPlay;
    const active=playingAudio&&playingAudio.id===id;
    btn.innerHTML=active&&!playingAudio.audio.paused?PAUSE_SVG:PLAY_SVG;
    const player=btn.closest('.audio-player');if(!player)return;
    const bars=player.querySelectorAll('.audio-wave span');
    let frac=0;
    if(active&&playingAudio.audio.duration)frac=playingAudio.audio.currentTime/playingAudio.audio.duration;
    const n=Math.round(frac*bars.length);
    bars.forEach((b,i)=>b.classList.toggle('played',i<n));
    const dur=player.querySelector('.audio-dur');
    if(dur){const m=(S.messages||[]).find(x=>x.id===id);dur.textContent=active?fmtDur(playingAudio.audio.currentTime):fmtDur(m?m.duration||0:0)}
  });
}

// --- 送信・入力 ---
function chatText(){const i=$('chatInput');return i?String(i.value||''):''}
function autoGrowInput(){const i=$('chatInput');if(!i)return;i.style.height='auto';i.style.height=Math.min(120,i.scrollHeight)+'px'}
function updateSendBtn(){
  // 文字が入ったら右側のアイコンを「送信」に切り替える（Instagram DM風）
  const has=chatText().trim().length>0;
  const acts=$('inputActions');if(acts)acts.classList.toggle('hidden',has);
  const b=$('sendChat');if(b)b.classList.toggle('hidden',!has);
}
function clearReply(){replyDraft=null;const r=$('replyBar');if(r)r.classList.add('hidden')}
function setReply(m){replyDraft={id:m.id,text:msgPreview(m).slice(0,60)};const r=$('replyBar');if(r){$('replySnippet').textContent=replyDraft.text;r.classList.remove('hidden')}const i=$('chatInput');if(i)i.focus()}
function sendTextMessage(){
  const input=$('chatInput');const t=chatText().trim();if(!t)return;
  const m={id:uid(),from:myChatId(),who:'me',type:'text',text:t,date:todayStr(),ts:Date.now()};
  if(replyDraft){m.replyTo={id:replyDraft.id,text:replyDraft.text};clearReply()}
  S.messages.push(m);
  input.value='';autoGrowInput();updateSendBtn();
  forceScrollChat=true;renderChat();saveAsync();writeTyping(false);
  sendChatPush(t);
  maybeMarkRead();
}
$('sendChat').onclick=sendTextMessage;
$('chatInput').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();sendTextMessage()}
});
$('chatInput').addEventListener('input',()=>{autoGrowInput();updateSendBtn();writeTyping(true)});
$('chatInput').addEventListener('blur',()=>setTimeout(()=>writeTyping(false),300));
function openFilePicker(kind){
  if(!S.linked||!getRoomId()||!auth||!auth.currentUser){showToast('写真・動画の送信にはログインと連携が必要です');return}
  const f=$('chatFile');if(!f)return;
  if(kind==='camera'){f.accept='image/*,video/*';f.setAttribute('capture','environment')}
  else if(kind==='image'){f.accept='image/*';f.removeAttribute('capture')}
  else{f.accept='image/*,video/*';f.removeAttribute('capture')}
  f.click();
}
$('cameraBtn').onclick=()=>openFilePicker('camera');
$('imageBtn').onclick=()=>openFilePicker('image');
$('attachBtn').onclick=()=>openFilePicker('file');
$('chatFile').addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];e.target.value='';handleChatFile(f)});
$('replyCancel').onclick=clearReply;
$('chatBack').onclick=()=>switchPage('home');
$('callBtn').onclick=()=>startCall('audio');
$('videoBtn').onclick=()=>startCall('video');
$('micBtn').onclick=startRecording;
$('recCancel').onclick=()=>stopRecording(false);
$('recSend').onclick=()=>stopRecording(true);
// キーボード表示でチャット画面の高さを合わせる（iOS対策）
if(window.visualViewport){
  const applyChatH=()=>{document.documentElement.style.setProperty('--chat-h',window.visualViewport.height+'px');document.documentElement.style.setProperty('--chat-top',window.visualViewport.offsetTop+'px');if(document.body.classList.contains('chat-open')){const box=$('chatBox');if(box)box.scrollTop=box.scrollHeight}};
  window.visualViewport.addEventListener('resize',applyChatH);
  window.visualViewport.addEventListener('scroll',applyChatH);
  applyChatH();
}
function onPartnerMessage(t){if(S.notif&&S.notif.msg){showNotif('パートナーからのメッセージ',t,{skipLocal:pushActive()});if(!$('page-chat').classList.contains('active')){S.unreadChat=(S.unreadChat||0)+1;saveLocal();renderBadge()}}}

// --- リアクション・返信・削除（長押しメニュー／ダブルタップ） ---
function setReaction(id,emoji){
  const m=(S.messages||[]).find(x=>x.id===id);if(!m)return;
  if(!m.reactions||typeof m.reactions!=='object'||Array.isArray(m.reactions))m.reactions={};
  if(m.reactions[myChatId()]===emoji)delete m.reactions[myChatId()];else m.reactions[myChatId()]=emoji;
  chatSig='';renderChat();saveAsync();
}
function toggleHeart(id){setReaction(id,'❤️')}
function openMsgMenu(id){
  const m=(S.messages||[]).find(x=>x.id===id);if(!m)return;
  menuMsgId=id;
  const menu=$('msgMenu');if(!menu)return;
  $('msgMenuDelete').classList.toggle('hidden',!isMineMsg(m));
  const mine=isMineMsg(m);
  const myReact=(m.reactions&&typeof m.reactions==='object')?m.reactions[myChatId()]:'';
  menu.querySelectorAll('#reactionBar button').forEach(b=>b.classList.toggle('active',b.dataset.react===myReact));
  menu.classList.remove('hidden');
  // 吹き出しの近くにリアクションバーと操作メニューを浮かせる（Instagram DM風）
  let bubble=null;document.querySelectorAll('.bubble[data-mid]').forEach(b=>{if(b.dataset.mid===id)bubble=b});
  const bar=$('reactionBar'),acts=menu.querySelector('.msg-actions');
  if(bubble){bubble.classList.add('menu-target')}
  const vw=window.innerWidth,vh=window.innerHeight;
  const r=bubble?bubble.getBoundingClientRect():{left:vw/2-100,right:vw/2+100,top:vh/2-40,bottom:vh/2+40};
  const barW=bar.offsetWidth||300,barH=bar.offsetHeight||54;
  let bx=mine?r.right-barW:r.left;
  bx=Math.max(8,Math.min(bx,vw-barW-8));
  let by=r.top-barH-10;
  if(by<8)by=r.bottom+10;
  bar.style.left=bx+'px';bar.style.top=by+'px';
  const actW=acts.offsetWidth||190,actH=acts.offsetHeight||100;
  let ax=mine?r.right-actW:r.left;
  ax=Math.max(8,Math.min(ax,vw-actW-8));
  let ay=r.bottom+10;
  if(ay+actH>vh-8)ay=Math.max(8,r.top-actH-10);
  acts.style.left=ax+'px';acts.style.top=ay+'px';
}
function closeMsgMenu(){
  menuMsgId=null;
  const menu=$('msgMenu');if(menu)menu.classList.add('hidden');
  document.querySelectorAll('.bubble.menu-target').forEach(b=>b.classList.remove('menu-target'));
}
$('msgMenu').addEventListener('click',e=>{if(e.target.id==='msgMenu')closeMsgMenu()});
$('msgMenuReply').onclick=()=>{const m=(S.messages||[]).find(x=>x.id===menuMsgId);closeMsgMenu();if(m)setReply(m)};
$('msgMenuDelete').onclick=()=>{const id=menuMsgId;closeMsgMenu();if(id)delMsg(id)};
document.querySelectorAll('#reactionBar button').forEach(b=>{b.onclick=()=>{const id=menuMsgId;closeMsgMenu();if(id)setReaction(id,b.dataset.react)}});
window.delMsg=id=>{
  const m=(S.messages||[]).find(x=>x.id===id);
  if(playingAudio&&playingAudio.id===id){try{playingAudio.audio.pause()}catch(e){}playingAudio=null}
  if(!Array.isArray(S.deletedMsgIds))S.deletedMsgIds=[];
  if(!S.deletedMsgIds.includes(id)){S.deletedMsgIds.push(id);if(S.deletedMsgIds.length>300)S.deletedMsgIds=S.deletedMsgIds.slice(-300)}
  S.messages=(S.messages||[]).filter(x=>x.id!==id);
  chatSig='';renderChat();save();
  if(m&&m.mediaId)deleteMedia(m.mediaId);
};
(function bindChatGestures(){
  const box=$('chatBox');if(!box)return;
  let pressTimer=null,pressX=0,pressY=0,lastTap={id:null,t:0},lastDoubleTapAt=0,imgClickTimer=null,menuOpenedAt=0;
  box.addEventListener('contextmenu',e=>e.preventDefault());
  box.addEventListener('pointerdown',e=>{
    const b=e.target.closest('.bubble[data-mid]');if(!b)return;
    pressX=e.clientX;pressY=e.clientY;
    clearTimeout(pressTimer);
    pressTimer=setTimeout(()=>{menuOpenedAt=Date.now();openMsgMenu(b.dataset.mid)},520);
  });
  box.addEventListener('pointermove',e=>{
    if(Math.abs(e.clientX-pressX)>12||Math.abs(e.clientY-pressY)>12)clearTimeout(pressTimer);
  });
  box.addEventListener('pointerup',e=>{
    clearTimeout(pressTimer);
    const b=e.target.closest('.bubble[data-mid]');if(!b)return;
    const now=Date.now();
    if(lastTap.id===b.dataset.mid&&now-lastTap.t<320){toggleHeart(b.dataset.mid);lastTap={id:null,t:0};lastDoubleTapAt=now;clearTimeout(imgClickTimer)}
    else lastTap={id:b.dataset.mid,t:now};
  });
  box.addEventListener('pointercancel',()=>clearTimeout(pressTimer));
  box.addEventListener('dblclick',e=>{
    const b=e.target.closest('.bubble[data-mid]');if(b)toggleHeart(b.dataset.mid);
  });
  box.addEventListener('click',e=>{
    const ap=e.target.closest('[data-audio-play]');
    if(ap){if(Date.now()-menuOpenedAt<400)return;toggleAudioPlay(ap.dataset.audioPlay);return}
    const img=e.target.closest('.chat-img');
    if(img){
      if(Date.now()-menuOpenedAt<400)return; // 長押しメニューを開いた直後は拡大しない
      if(Date.now()-lastDoubleTapAt<350)return; // ダブルタップ（❤️）のときは拡大しない
      const src=img.src;
      clearTimeout(imgClickTimer);
      imgClickTimer=setTimeout(()=>{$('mediaViewerImg').src=src;$('mediaViewer').classList.remove('hidden')},260);
      return;
    }
    const rt=e.target.closest('[data-media-retry]');
    if(rt){const el=rt.closest('.media-box');if(el)fillMedia(el);return}
    const retry=e.target.closest('[data-retry]');
    if(retry){const p=pendingUploads.get(retry.dataset.retry);if(p){pendingUploads.delete(retry.dataset.retry);if(p.voice)uploadVoice(p.voice.blob,p.voice.duration);else handleChatFile(p.file)}return}
    const drop=e.target.closest('[data-drop]');
    if(drop){pendingUploads.delete(drop.dataset.drop);chatSig='';renderChat();return}
  });
})();
$('mediaViewerClose').onclick=()=>{$('mediaViewer').classList.add('hidden');$('mediaViewerImg').src=''};
$('mediaViewer').addEventListener('click',e=>{if(e.target.id==='mediaViewer')$('mediaViewerClose').click()});

// ---------- 音声・ビデオ通話（WebRTC） ----------
// シグナリングは Firestore の couples/{code}/calls/{callId} を使う（offer/answer/ICE候補）。
// STUNだけではつながらない回線もあるため、公開TURN（OpenRelay）を予備として入れる。
const ICE_SERVERS=[
  {urls:'stun:stun.l.google.com:19302'},
  {urls:'stun:stun1.l.google.com:19302'},
  {urls:['turn:openrelay.metered.ca:80','turn:openrelay.metered.ca:443'],username:'openrelayproject',credential:'openrelayproject'}
];
let callCtx=null; // 通話中の状態 {id,role,type,pc,localStream,remoteStream,connectedAt,unsubs,pendingCandidates,facing,muted,camOff,finished,timerIv,ringTimeout,peerName}
let incomingCall=null; // 着信中 {id,data,timeout,unsub}
let callsUnsub=null;
const handledCallIds=new Set();
function callsRef(){const room=getRoomId();return (room&&db)?db.collection('couples').doc(room).collection('calls'):null}
function startCallListener(){
  stopCallListener();
  if(!firebaseReady||!db||!auth||!auth.currentUser||!S.linked||!getRoomId())return;
  if(isBanned()||(appConfig.maintenance&&!isOwner()))return;
  const ref=callsRef();if(!ref||typeof ref.onSnapshot!=='function')return;
  try{callsUnsub=ref.onSnapshot(snap=>{
    snap.forEach(doc=>{
      const d=doc.data()||{};
      if(d.from===myChatId())return;
      if(d.status!=='ringing')return;
      if(typeof d.createdAt!=='number'||Date.now()-d.createdAt>60000)return;
      if(handledCallIds.has(doc.id))return;
      handledCallIds.add(doc.id);
      if(callCtx||incomingCall){
        // 通話中は自動で断る（話し中）
        ref.doc(doc.id).update({status:'declined',reason:'busy',endedAt:Date.now()}).catch(()=>{});
        return;
      }
      showIncoming(doc.id,d);
    });
  },err=>console.warn('calls listener',err))}catch(e){console.warn('calls listener start failed',e)}
}
function stopCallListener(){if(callsUnsub){try{callsUnsub()}catch(e){}callsUnsub=null}hideIncoming()}
// --- 着信 ---
let ringIv=null,vibIv=null;
function startRingtone(){
  stopRingtone();
  const beep=()=>{tone(880,0.3,'sine',0.12);tone(660,0.3,'sine',0.12,null,0.35)};
  beep();ringIv=setInterval(beep,2000);
  if(navigator.vibrate){try{navigator.vibrate([400,200,400])}catch(e){}vibIv=setInterval(()=>{try{navigator.vibrate([400,200,400])}catch(e){}},2000)}
}
function stopRingtone(){if(ringIv)clearInterval(ringIv);ringIv=null;if(vibIv)clearInterval(vibIv);vibIv=null;if(navigator.vibrate){try{navigator.vibrate(0)}catch(e){}}}
function showIncoming(id,data){
  incomingCall={id,data,timeout:null,unsub:null};
  const nm=$('incomingName');if(nm)nm.textContent=data.fromName||partnerDisplayName();
  const kd=$('incomingKind');if(kd)kd.textContent=data.type==='video'?'ビデオ通話':'音声通話';
  const v=$('incomingCall');if(v)v.classList.remove('hidden');
  startRingtone();
  const ref=callsRef();
  if(ref){
    incomingCall.unsub=ref.doc(id).onSnapshot(snap=>{
      if(!incomingCall||incomingCall.id!==id)return;
      if(!snap.exists){hideIncoming();return}
      const d=snap.data()||{};
      if(d.status!=='ringing')hideIncoming(); // 発信側がキャンセル／不在着信にした
    },()=>{});
  }
  const remain=Math.max(1000,45000-(Date.now()-(data.createdAt||Date.now())));
  incomingCall.timeout=setTimeout(()=>{hideIncoming()},remain); // 発信側が不在着信にする
}
function hideIncoming(){
  if(incomingCall){
    if(incomingCall.timeout)clearTimeout(incomingCall.timeout);
    if(incomingCall.unsub){try{incomingCall.unsub()}catch(e){}}
    incomingCall=null;
  }
  const v=$('incomingCall');if(v)v.classList.add('hidden');
  stopRingtone();
}
function declineCallDoc(id){
  const ref=callsRef();
  if(ref)ref.doc(id).update({status:'declined',endedAt:Date.now()}).catch(()=>{});
  scheduleCallDocDelete(id);
}
function declineCall(){
  const inc=incomingCall;if(!inc)return;
  const id=inc.id;
  hideIncoming();
  declineCallDoc(id);
}
// --- 通話の共通処理 ---
async function getCallMedia(type){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('unsupported');
  return navigator.mediaDevices.getUserMedia({audio:true,video:type==='video'?{facingMode:'user'}:false});
}
function setCallStatus(t){const el=$('callStatus');if(el)el.textContent=t}
function startCallTimer(){
  if(!callCtx)return;
  if(callCtx.timerIv)clearInterval(callCtx.timerIv);
  const tick=()=>{if(callCtx&&callCtx.connectedAt)setCallStatus(fmtDur((Date.now()-callCtx.connectedAt)/1000))};
  tick();callCtx.timerIv=setInterval(tick,500);
}
function attachRemoteStream(ctx){
  if(ctx.type==='video'){
    const rv=$('remoteVideo');
    if(rv){rv.srcObject=ctx.remoteStream;rv.classList.remove('hidden');rv.play().catch(()=>{})}
    const st=$('callAudioStage');if(st)st.classList.add('hidden');
    const au=$('callRemoteAudio');if(au)au.srcObject=null;
  }else{
    const au=$('callRemoteAudio');
    if(au){au.srcObject=ctx.remoteStream;au.play().catch(()=>{})}
  }
}
function showCallScreen(ctx,status){
  const pn=$('callPeerName');if(pn)pn.textContent=ctx.peerName;
  setCallStatus(status);
  const isVideo=ctx.type==='video';
  const rv=$('remoteVideo');if(rv){rv.srcObject=null;rv.classList.add('hidden')}
  const st=$('callAudioStage');if(st)st.classList.remove('hidden');
  const lv=$('localVideo');
  if(lv){if(isVideo){lv.srcObject=ctx.localStream;lv.classList.remove('hidden')}else{lv.srcObject=null;lv.classList.add('hidden')}}
  const cw=$('callCamWrap');if(cw)cw.classList.toggle('hidden',!isVideo);
  const sw=$('callSwitchWrap');if(sw)sw.classList.toggle('hidden',!isVideo);
  const mb=$('callMute');if(mb)mb.classList.remove('off');
  const ml=$('callMuteLabel');if(ml)ml.textContent='ミュート';
  const cb=$('callCam');if(cb)cb.classList.remove('off');
  const cl=$('callCamLabel');if(cl)cl.textContent='カメラ';
  const v=$('callScreen');if(v)v.classList.remove('hidden');
}
function cleanupCallUI(){
  const v=$('callScreen');if(v)v.classList.add('hidden');
  const rv=$('remoteVideo');if(rv){rv.srcObject=null;rv.classList.add('hidden')}
  const lv=$('localVideo');if(lv){lv.srcObject=null;lv.classList.add('hidden')}
  const au=$('callRemoteAudio');if(au)au.srcObject=null;
  const st=$('callAudioStage');if(st)st.classList.remove('hidden');
}
function cleanupCallResources(ctx){
  if(ctx.ringTimeout)clearTimeout(ctx.ringTimeout);
  if(ctx.timerIv)clearInterval(ctx.timerIv);
  (ctx.unsubs||[]).forEach(u=>{try{u()}catch(e){}});
  if(ctx.localStream)ctx.localStream.getTracks().forEach(t=>{try{t.stop()}catch(e){}});
  if(ctx.pc){try{ctx.pc.close()}catch(e){}}
  cleanupCallUI();
}
function scheduleCallDocDelete(id){
  setTimeout(async()=>{
    try{
      const ref=callsRef();if(!ref)return;
      const docRef=ref.doc(id);
      for(const sub of ['callerCandidates','calleeCandidates']){
        const cs=await docRef.collection(sub).get();
        const batch=db.batch();cs.forEach(d=>batch.delete(d.ref));await batch.commit();
      }
      await docRef.delete();
    }catch(e){}
  },3000);
}
function writeCallSystemMessage(outcome,dur,type){
  const m={id:uid(),from:myChatId(),who:'me',type:'call',callKind:type,durationSec:dur||0,outcome,text:'',date:todayStr(),ts:Date.now()};
  S.messages.push(m);
  chatSig='';renderChat();saveAsync();
}
function endCallLocal(outcome,silent){
  hideIncoming();
  const ctx=callCtx;
  if(!ctx){cleanupCallUI();return}
  if(ctx.finished)return;
  ctx.finished=true;
  const dur=ctx.connectedAt?Math.max(0,Math.round((Date.now()-ctx.connectedAt)/1000)):0;
  const ref=callsRef();
  if(ref){
    if(!silent){
      const status=outcome==='missed'?'missed':(outcome==='declined'?'declined':'ended');
      ref.doc(ctx.id).update({status,endedAt:Date.now()}).catch(()=>{});
    }else if(ctx.connectedAt){
      ref.doc(ctx.id).update({status:'ended',endedAt:Date.now()}).catch(()=>{});
    }
  }
  if(ctx.role==='caller'&&!silent)writeCallSystemMessage(outcome,dur,ctx.type);
  cleanupCallResources(ctx);
  scheduleCallDocDelete(ctx.id);
  callCtx=null;
}
function hangupCall(){
  const ctx=callCtx;if(!ctx)return;
  endCallLocal(ctx.connectedAt?'completed':'declined');
}
function setupPeerConnection(ctx){
  const pc=new RTCPeerConnection({iceServers:ICE_SERVERS});
  ctx.pc=pc;
  ctx.localStream.getTracks().forEach(t=>pc.addTrack(t,ctx.localStream));
  pc.ontrack=e=>{
    const stream=(e.streams&&e.streams[0])?e.streams[0]:new MediaStream([e.track]);
    ctx.remoteStream=stream;attachRemoteStream(ctx);
  };
  pc.onicecandidate=e=>{
    if(!e.candidate)return;
    const ref=callsRef();if(!ref)return;
    const sub=ctx.role==='caller'?'callerCandidates':'calleeCandidates';
    ref.doc(ctx.id).collection(sub).add({candidate:JSON.stringify(e.candidate.toJSON?e.candidate.toJSON():e.candidate),createdAt:Date.now()}).catch(()=>{});
  };
  pc.oniceconnectionstatechange=()=>{
    if(ctx.finished)return;
    const st=pc.iceConnectionState;
    if(st==='connected'||st==='completed'){if(!ctx.connectedAt){ctx.connectedAt=Date.now();startCallTimer()}}
    else if(st==='disconnected'){setCallStatus('再接続中…')}
    else if(st==='failed'){showToast('つながりませんでした。Wi-Fiで試してみてね');endCallLocal(ctx.connectedAt?'completed':'missed')}
  };
  return pc;
}
function flushPendingCandidates(ctx){
  if(!ctx.pc||!ctx.pc.remoteDescription)return;
  const pending=ctx.pendingCandidates.splice(0,ctx.pendingCandidates.length);
  pending.forEach(cand=>{ctx.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(()=>{})});
}
function listenRemoteCandidates(ctx){
  const ref=callsRef();if(!ref)return;
  const sub=ctx.role==='caller'?'calleeCandidates':'callerCandidates';
  const unsub=ref.doc(ctx.id).collection(sub).onSnapshot(snap=>{
    snap.docChanges().forEach(ch=>{
      if(ch.type!=='added')return;
      const d=ch.doc.data()||{};
      if(!d.candidate)return;
      let cand;try{cand=JSON.parse(d.candidate)}catch(e){return}
      if(ctx.pc&&ctx.pc.remoteDescription){ctx.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(()=>{})}
      else ctx.pendingCandidates.push(cand);
    });
  },()=>{});
  ctx.unsubs.push(unsub);
}
// --- 発信 ---
async function startCall(type){
  if(callCtx||incomingCall){showToast('通話中だよ');return}
  if(!firebaseReady||!db){showToast('Firebaseに接続できません');return}
  if(!auth||!auth.currentUser){showToast('通話にはログインが必要だよ');return}
  if(!S.linked||!getRoomId()){showToast('通話には連携が必要だよ。まず招待リンクで連携してね');return}
  if(isBanned()){showToast('利用停止中だよ');return}
  if(appConfig.features&&appConfig.features.calls===false){showToast('通話は管理者によってオフになっています');return}
  if(typeof RTCPeerConnection==='undefined'){showToast('この端末では通話が使えません');return}
  let stream;
  try{stream=await getCallMedia(type)}
  catch(e){showToast('マイク／カメラが使えませんでした。Safariで開いて試してみてね');return}
  const ctx={id:uid(),role:'caller',type,pc:null,localStream:stream,remoteStream:null,connectedAt:0,unsubs:[],pendingCandidates:[],facing:'user',muted:false,camOff:false,finished:false,timerIv:null,ringTimeout:null,peerName:partnerDisplayName()};
  callCtx=ctx;
  try{
    setupPeerConnection(ctx);
    showCallScreen(ctx,'呼び出し中…');
    const offer=await ctx.pc.createOffer();
    await ctx.pc.setLocalDescription(offer);
    const ref=callsRef();
    await ref.doc(ctx.id).set(sanitizeForFirestore({from:myChatId(),fromName:myDisplayName(),type,status:'ringing',offer:JSON.stringify({type:offer.type,sdp:offer.sdp}),createdAt:Date.now()}));
    listenRemoteCandidates(ctx);
    const unsubDoc=ref.doc(ctx.id).onSnapshot(async snap=>{
      if(ctx.finished)return;
      if(!snap.exists){if(ctx.connectedAt){showToast('通話が終わりました');endCallLocal('completed')}return}
      const d=snap.data()||{};
      if(d.status==='active'&&d.answer&&ctx.pc&&!ctx.pc.remoteDescription){
        try{
          await ctx.pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(d.answer)));
          flushPendingCandidates(ctx);
          if(!ctx.connectedAt){ctx.connectedAt=typeof d.startedAt==='number'?d.startedAt:Date.now();startCallTimer()}
        }catch(e){console.warn('answer apply failed',e)}
      }else if(d.status==='declined'){
        showToast('相手は今出られません');endCallLocal('declined');
      }else if(d.status==='ended'){
        showToast('通話が終わりました');endCallLocal(ctx.connectedAt?'completed':'missed');
      }else if(d.status==='missed'){
        endCallLocal('missed');
      }
    },()=>{});
    ctx.unsubs.push(unsubDoc);
    ctx.ringTimeout=setTimeout(()=>{
      if(ctx.finished||ctx.connectedAt)return;
      showToast('相手が出ませんでした');
      endCallLocal('missed'); // status:'missed' を書き込み、不在着信のシステムメッセージを残す
    },45000);
    // アプリが閉じていても気づけるよう、プッシュでも知らせる
    const sub=partnerPushSubscription();
    if(sub)postPush(sub,'Eternity',myDisplayName()+(type==='video'?'からビデオ通話がかかってきています':'から電話がかかってきています')).catch(()=>{});
    else recordPushResult(false,'相手の通知が未登録');
  }catch(e){
    console.warn('start call failed',e);
    showToast('通話を始められませんでした');
    endCallLocal('missed',true);
  }
}
// --- 応答 ---
async function answerCall(){
  const inc=incomingCall;if(!inc)return;
  const id=inc.id,data=inc.data;
  hideIncoming();
  if(typeof RTCPeerConnection==='undefined'){showToast('この端末では通話が使えません');declineCallDoc(id);return}
  let stream;
  try{stream=await getCallMedia(data.type==='video'?'video':'audio')}
  catch(e){showToast('マイク／カメラが使えませんでした。Safariで開いて試してみてね');declineCallDoc(id);return}
  const ctx={id,role:'callee',type:data.type==='video'?'video':'audio',pc:null,localStream:stream,remoteStream:null,connectedAt:0,unsubs:[],pendingCandidates:[],facing:'user',muted:false,camOff:false,finished:false,timerIv:null,ringTimeout:null,peerName:data.fromName||partnerDisplayName()};
  callCtx=ctx;
  try{
    setupPeerConnection(ctx);
    showCallScreen(ctx,'接続中…');
    await ctx.pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(data.offer)));
    listenRemoteCandidates(ctx);
    flushPendingCandidates(ctx);
    const answer=await ctx.pc.createAnswer();
    await ctx.pc.setLocalDescription(answer);
    const ref=callsRef();
    const startedAt=Date.now();
    await ref.doc(id).update({answer:JSON.stringify({type:answer.type,sdp:answer.sdp}),status:'active',startedAt});
    ctx.connectedAt=startedAt;startCallTimer();
    const unsubDoc=ref.doc(id).onSnapshot(snap=>{
      if(ctx.finished)return;
      if(!snap.exists){showToast('通話が終わりました');endCallLocal('completed');return}
      const d=snap.data()||{};
      if(d.status==='ended'){showToast('通話が終わりました');endCallLocal('completed')}
      else if(d.status==='missed'||d.status==='declined'){endCallLocal(d.status)}
    },()=>{});
    ctx.unsubs.push(unsubDoc);
  }catch(e){
    console.warn('answer call failed',e);
    showToast('通話につながりませんでした');
    declineCallDoc(id);
    endCallLocal('missed',true);
  }
}
// --- 通話中の操作 ---
function toggleMute(){
  const ctx=callCtx;if(!ctx||!ctx.localStream)return;
  ctx.muted=!ctx.muted;
  ctx.localStream.getAudioTracks().forEach(t=>t.enabled=!ctx.muted);
  const b=$('callMute');if(b)b.classList.toggle('off',ctx.muted);
  const l=$('callMuteLabel');if(l)l.textContent=ctx.muted?'ミュート中':'ミュート';
}
function toggleCam(){
  const ctx=callCtx;if(!ctx||!ctx.localStream)return;
  ctx.camOff=!ctx.camOff;
  ctx.localStream.getVideoTracks().forEach(t=>t.enabled=!ctx.camOff);
  const b=$('callCam');if(b)b.classList.toggle('off',ctx.camOff);
  const l=$('callCamLabel');if(l)l.textContent=ctx.camOff?'カメラオフ':'カメラ';
}
async function switchCam(){
  const ctx=callCtx;if(!ctx||!ctx.pc||ctx.type!=='video')return;
  const next=ctx.facing==='user'?'environment':'user';
  try{
    const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:next}});
    const track=s.getVideoTracks()[0];
    const sender=ctx.pc.getSenders().find(sn=>sn.track&&sn.track.kind==='video');
    if(sender&&track)await sender.replaceTrack(track);
    const old=ctx.localStream.getVideoTracks()[0];
    if(old){ctx.localStream.removeTrack(old);old.stop()}
    if(track){track.enabled=!ctx.camOff;ctx.localStream.addTrack(track)}
    ctx.facing=next;
    const lv=$('localVideo');if(lv)lv.srcObject=ctx.localStream;
  }catch(e){showToast('カメラを切り替えられませんでした')}
}
if($('incomingAnswer'))$('incomingAnswer').onclick=answerCall;
if($('incomingDecline'))$('incomingDecline').onclick=declineCall;
if($('callHangup'))$('callHangup').onclick=hangupCall;
if($('callMute'))$('callMute').onclick=toggleMute;
if($('callCam'))$('callCam').onclick=toggleCam;
if($('callSwitch'))$('callSwitch').onclick=switchCam;
window.addEventListener('pagehide',()=>{
  if(callCtx&&!callCtx.finished){
    const ref=callsRef();
    if(ref)ref.doc(callCtx.id).update({status:'ended',endedAt:Date.now()}).catch(()=>{});
  }
});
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
  $('diaryList').innerHTML=S.diary.filter(d=>!q||d.title.toLowerCase().includes(q)||d.body.toLowerCase().includes(q)).slice().reverse().map(d=>{const author=d.name?(' '+esc(d.name)):(d.from&&d.from!==myUid()?(' '+esc(partnerDisplayName())):'');return '<div class="item"><b>'+esc(d.title)+'</b> <span class="muted">'+d.date+' '+esc(d.mood)+author+'</span><div>'+esc(d.body)+'</div><button class="small secondary" onclick="editDiary(\''+d.id+'\')">編集</button> <button class="small danger" onclick="delDiary(\''+d.id+'\')">削除</button></div>'}).join('')||'<p class="muted">日記はまだありません</p>';
}
window.delDiary=id=>{S.diary=S.diary.filter(d=>d.id!==id);save()};
window.editDiary=id=>{const d=S.diary.find(x=>x.id===id);if(!d)return;const t=prompt('タイトル',d.title);if(t!==null)d.title=t;const b=prompt('本文',d.body);if(b!==null)d.body=b;save()};
$('saveDiary').onclick=()=>{const t=$('diaryTitle').value.trim(),b=$('diaryBody').value.trim();if(!t&&!b){alert('タイトルか本文を書いてね');return}S.diary.push({id:uid(),date:$('diaryDate').value||todayStr(),title:t||'無題',mood:$('diaryMood').value,body:b,from:myUid(),name:myDisplayName()});$('diaryTitle').value='';$('diaryBody').value='';addPetXp(3,2);save()};
$('diarySearch').addEventListener('input',renderDiary);
// album（ふたりの共有アルバム＋この端末だけの旧アルバム）
let albumObserver=null;
function fillAlbumMedia(el){
  const id=el.dataset.albumMedia;if(!id||el.dataset.done)return;el.dataset.done='1';
  loadMedia(id).then(o=>{
    if(!o||!o.url){el.innerHTML='<div class="media-error">読み込めませんでした</div>';return}
    el.innerHTML='';
    const img=document.createElement('img');img.src=o.url;img.alt='';
    img.onclick=()=>{const v=$('mediaViewer'),vi=$('mediaViewerImg');if(v&&vi){vi.src=o.url;v.classList.remove('hidden')}};
    el.appendChild(img);
  }).catch(()=>{el.innerHTML='<div class="media-error">読み込めませんでした</div>'});
}
function hydrateAlbumMedia(box){
  if(!box)return;
  if(typeof IntersectionObserver==='undefined'){box.querySelectorAll('[data-album-media]').forEach(fillAlbumMedia);return}
  if(!albumObserver)albumObserver=new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting){fillAlbumMedia(e.target);albumObserver.unobserve(e.target)}})},{rootMargin:'200px'});
  box.querySelectorAll('[data-album-media]').forEach(el=>{if(!el.dataset.done)albumObserver.observe(el)});
}
function renderAlbum(){
  const grid=$('sharedAlbumGrid');
  if(grid){
    const list=(S.albumPhotos||[]).slice().sort((a,b)=>((b.ts||0)-(a.ts||0))||String(b.id).localeCompare(String(a.id)));
    grid.innerHTML=list.map(p=>'<div class="album-cell"><div data-album-media="'+esc(p.mediaId)+'"><div class="media-loading">🖼️ 読み込み中…</div></div><div>'+esc(p.comment||'')+' <span class="muted">'+esc(p.date||'')+'</span></div><button class="small danger" onclick="delSharedPhoto(\''+p.id+'\')">削除</button></div>').join('')||'<p class="muted">写真はまだありません。ふたりの思い出を追加してね</p>';
    hydrateAlbumMedia(grid);
  }
  const wrap=$('legacyAlbumWrap');
  if(wrap){
    if(S.album&&S.album.length){wrap.classList.remove('hidden');$('albumGrid').innerHTML=S.album.slice().reverse().map(p=>'<div><img src="'+p.data+'"><div>'+esc(p.comment||'')+' <span class="muted">'+p.date+'</span></div><button class="small danger" onclick="delPhoto(\''+p.id+'\')">削除</button></div>').join('')}
    else wrap.classList.add('hidden');
  }
}
window.delPhoto=id=>{S.album=S.album.filter(p=>p.id!==id);save()};
window.delSharedPhoto=id=>{
  const p=(S.albumPhotos||[]).find(x=>x.id===id);if(!p)return;
  if(!confirm('この写真をふたりのアルバムから削除しますか？'))return;
  if(!Array.isArray(S.albumDeletedIds))S.albumDeletedIds=[];
  if(!S.albumDeletedIds.includes(id))S.albumDeletedIds.push(id);
  S.albumPhotos=S.albumPhotos.filter(x=>x.id!==id);
  deleteMedia(p.mediaId);
  save();
};
$('addPhoto').onclick=async ()=>{
  const f=$('photoInput').files[0];if(!f){alert('写真を選んでね');return}
  if(!S.linked||!getRoomId()||!auth||!auth.currentUser){showToast('共有アルバムにはログインと連携が必要です');return}
  const btn=$('addPhoto');btn.disabled=true;const orig=btn.textContent;btn.textContent='アップロード中…';
  try{
    const cp=await compressPhoto(f);
    const mediaId=uid();
    await uploadMediaChunks(mediaId,{type:'photo',album:true,createdBy:myChatId(),createdAt:Date.now(),w:cp.w,h:cp.h,mime:'image/jpeg',size:f.size},cp.b64,'album-'+mediaId);
    const out={type:'photo',url:'data:image/jpeg;base64,'+cp.b64,w:cp.w,h:cp.h};mediaCache.set(mediaId,out);try{localStorage.setItem('eternity-media-'+mediaId,JSON.stringify(out))}catch(e){}
    S.albumPhotos.push({id:uid(),mediaId,comment:$('photoComment').value,date:todayStr(),ts:Date.now(),by:myChatId()});
    $('photoComment').value='';$('photoInput').value='';
    save();
    showToast('アルバムに追加しました');
  }catch(e){console.warn('album upload failed',e);showToast('追加できませんでした。ネットを確認してね')}
  btn.disabled=false;btn.textContent=orig;
};
// todo
function renderTodos(){
  $('todoList').innerHTML=S.todos.map(t=>'<div class="item"><input type="checkbox" style="width:auto" '+(t.done?'checked':'')+' onchange="toggleTodo(\''+t.id+'\')"> <span style="'+(t.done?'text-decoration:line-through;opacity:.6':'')+'">'+esc(t.text)+'</span> <span class="pill">'+esc(t.who)+'</span> <button class="small danger" onclick="delTodo(\''+t.id+'\')">削除</button></div>').join('')||'<p class="muted">TODOはありません</p>';
  $('bucketList').innerHTML=S.bucket.map(b=>'<div class="item"><input type="checkbox" style="width:auto" '+(b.done?'checked':'')+' onchange="toggleBucket(\''+b.id+'\')"> <span style="'+(b.done?'text-decoration:line-through;opacity:.6':'')+'">'+esc(b.text)+'</span>'+(b.done?' <span class="pill">達成🎉</span>':'')+' <button class="small danger" onclick="delBucket(\''+b.id+'\')">削除</button></div>').join('')||'<p class="muted">やりたいことはまだありません</p>';
}
window.toggleTodo=id=>{const t=S.todos.find(x=>x.id===id);if(t)t.done=!t.done;save()};
window.delTodo=id=>{S.todos=S.todos.filter(x=>x.id!==id);save()};
window.toggleBucket=id=>{const b=S.bucket.find(x=>x.id===id);if(b){b.done=!b.done;if(b.done){S.diary.push({id:uid(),date:todayStr(),title:'やりたいことが叶った！',mood:'😊 楽しかった',body:'「'+b.text+'」が叶いました🎉',from:myUid(),name:myDisplayName()})}}save()};
window.delBucket=id=>{S.bucket=S.bucket.filter(x=>x.id!==id);save()};
$('addTodo').onclick=()=>{const t=$('todoText').value.trim();if(!t)return;S.todos.push({id:uid(),text:t,who:$('todoWho').value,done:false});$('todoText').value='';save()};
$('addBucket').onclick=()=>{const t=$('bucketText').value.trim();if(!t)return;S.bucket.push({id:uid(),text:t,done:false});$('bucketText').value='';save()};
// questions
function isQUnlocked(){const now=new Date();const [h,m]=(S.futariTime||'21:00').split(':').map(Number);const unlock=new Date(now);unlock.setHours(h,m,0,0);return now>=unlock}
function renderQ(){
  const unlocked=isQUnlocked();
  const lockEl=$('qLock');
  if(lockEl)lockEl.textContent=unlocked?'':'ふたりタイム（'+(S.futariTime||'21:00')+'）になったら、今日の質問が開くよ。';
  if($('qText'))$('qText').textContent=unlocked?('Q. '+currentQuestion()):'Q. ？？？（ふたりタイムまでお楽しみに）';
  if($('qAnswer'))$('qAnswer').disabled=!unlocked;
  if($('saveQ'))$('saveQ').disabled=!unlocked;
  if($('nextQ'))$('nextQ').disabled=!unlocked;
  renderTodayAnswerState($('qPartnerState'));
  renderQHistory();
}
function renderQHistory(){
  // 日付＋質問ごとにまとめ、あなたと相手の回答を並べて表示する
  const groups={},order=[];
  (S.answers||[]).forEach(a=>{
    if(!a||typeof a!=='object')return;
    const key=(a.date||'')+'\n'+(a.q||'');
    if(!groups[key]){groups[key]={q:a.q||'',date:a.date||'',mine:null,theirs:null};order.push(key)}
    if(isMineAnswer(a))groups[key].mine=a;else groups[key].theirs=a;
  });
  const pn=partnerDisplayName();
  $('qHistory').innerHTML=order.slice().reverse().map(k=>{
    const g=groups[k];let h='<div class="item"><b>'+esc(g.q)+'</b>';
    if(g.mine)h+='<div>あなた：'+esc(g.mine.a)+'</div>';
    if(g.theirs){
      // 今日の質問は、自分が答えるまで相手の回答を伏せる（過去の日付はそのまま見せる）
      if(g.date===todayStr()&&g.q===currentQuestion()&&!g.mine)h+='<div>'+esc(g.theirs.name||pn)+'は回答済み（あなたが答えると見られるよ）</div>';
      else h+='<div>'+esc(g.theirs.name||pn)+'：'+esc(g.theirs.a)+'</div>';
    }
    h+='<div class="muted">'+esc(g.date)+'</div></div>';return h;
  }).join('')||'<p class="muted">回答はまだありません</p>';
}
$('nextQ').onclick=()=>{S.qIndex=((S.qIndex||0)+1)%questionCycleLength();save()};
$('saveQ').onclick=()=>{if(!isQUnlocked())return;const a=$('qAnswer').value.trim();if(!a)return;S.answers.push({q:currentQuestion(),a,date:todayStr(),from:myUid(),name:myDisplayName()});$('qAnswer').value='';addPetXp(5,5);showToast('回答したよ！ もちたまが成長したよ');save()};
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
$('saveProfileSettings').onclick=()=>{S.myName=$('pfMyName').value.trim();S.anniv=$('pfAnniv').value;S.myBirth=$('pfMyBirth').value;S.word=$('pfWord').value.trim();touchMember();save();$('pfMsg').textContent='プロフィールを保存しました';showToast('プロフィールを保存しました')};
// 招待リンク（つくる側）
$('createInvite').onclick=()=>{createInvite()};
// 招待リンクをコピー
$('copyInvite').onclick=()=>{const link='https://eternityapp.us.ci/?invite='+(S.roomId||'').toUpperCase();if(!S.roomId){showToast('まず「招待リンクを作る」を押してね');return}if(navigator.clipboard)navigator.clipboard.writeText(link).then(()=>showToast('招待リンクをコピーしたよ'));else showToast(link)};
// 参加する側：コードを1回入れるだけ
$('joinRoom').onclick=()=>{joinRoom($('joinCode').value)};
$('joinCode').addEventListener('keydown',e=>{if(e.key==='Enter')$('joinRoom').click()});
$('unlink').onclick=()=>{stopSync();stopCallListener();endCallLocal('ended',true);S.linked=false;S.linkedCode='';S.roomId='';save();applyAccessState();$('linkMsg').textContent='連携を解除しました。同期も止めました'};
// ---------- アカウント（ログイン） ----------
$('authSignup').onclick=async()=>{if(!auth){showToast('ログイン機能が読み込めていません。ネットを確認してね');return}const em=$('authEmail').value.trim(),pw=$('authPass').value;if(!em||!pw){showToast('メールアドレスとパスワードを入れてね');return}try{await auth.createUserWithEmailAndPassword(em,pw);showToast('登録しました。ログインしました')}catch(e){authErrorToast(e)}};
$('authLogin').onclick=async()=>{if(!auth){showToast('ログイン機能が読み込めていません。ネットを確認してね');return}const em=$('authEmail').value.trim(),pw=$('authPass').value;if(!em||!pw){showToast('メールアドレスとパスワードを入れてね');return}try{await auth.signInWithEmailAndPassword(em,pw);showToast('ログインしました')}catch(e){authErrorToast(e)}};
$('authGoogle').onclick=async()=>{if(!auth||!window.firebase||!firebase.auth.GoogleAuthProvider){showToast('ログイン機能が読み込めていません。ネットを確認してね');return}const provider=new firebase.auth.GoogleAuthProvider();try{await auth.signInWithPopup(provider);showToast('Googleでログインしました')}catch(e){if(e&&e.code==='auth/popup-blocked'){try{await auth.signInWithRedirect(provider);return}catch(e2){authErrorToast(e2);return}}authErrorToast(e)}};
$('authLogout').onclick=async()=>{if(!auth)return;try{await auth.signOut();stopSync();stopCallListener();endCallLocal('ended',true);showToast('ログアウトしました')}catch(e){showToast('ログアウトできませんでした')}};
// パスワード再設定メール。登録の有無が分からないよう、未登録のときも同じような文面にする。
async function sendResetEmail(email){
  if(!auth){showToast('ログイン機能が読み込めていません。ネットを確認してね');return false}
  try{await auth.sendPasswordResetEmail(email);return true}
  catch(e){
    const c=(e&&e.code)||'';
    if(c==='auth/invalid-email'){showToast('メールアドレスの形が正しくありません');return false}
    if(c==='auth/user-not-found')return true; // 登録があるかどうかを漏らさない
    if(c==='auth/too-many-requests'){showToast('試行が多すぎます。少し待ってから試してね');return false}
    showToast('メールを送れませんでした。ネットを確認して、もう一度試してね');return false;
  }
}
$('forgotPass').onclick=async()=>{
  let em=$('authEmail').value.trim();
  if(!em){em=(prompt('パスワード再設定メールを送るメールアドレスを入力してね')||'').trim();if(em)$('authEmail').value=em}
  if(!em){showToast('メールアドレスを入れてね');return}
  const ok=await sendResetEmail(em);
  if(ok)showToast('そのメールアドレスで登録があれば、再設定メールを送りました。メールを確認してね');
};
$('resetMailBtn').onclick=async()=>{
  const u=auth&&auth.currentUser;
  if(!u||!u.email){showToast('ログインしてね');return}
  const ok=await sendResetEmail(u.email);
  if(ok)showToast('パスワード再設定のメールを送りました。メールを確認してね');
};
function acctErrorText(e,kind){
  const c=(e&&e.code)||'';
  if(c==='auth/wrong-password'||c==='auth/invalid-credential')return '現在のパスワードが違います';
  if(c==='auth/weak-password')return '新しいパスワードは6文字以上にしてね';
  if(c==='auth/invalid-email')return 'メールアドレスの形が正しくありません';
  if(c==='auth/email-already-in-use')return 'そのメールアドレスはすでに使われています';
  if(c==='auth/requires-recent-login')return '安全のため、一度ログアウトしてログインし直してから試してね';
  if(c==='auth/too-many-requests')return '試行が多すぎます。少し待ってから試してね';
  if(c==='auth/network-request-failed')return 'ネットを確認して、もう一度試してね';
  return kind==='email'?'メールアドレスを変更できませんでした。ネットを確認してね':'パスワードを変更できませんでした。ネットを確認してね';
}
async function reauthWithPassword(u,currentPass){
  if(!window.firebase||!firebase.auth||!firebase.auth.EmailAuthProvider)throw {code:'auth/operation-not-enabled'};
  const cred=firebase.auth.EmailAuthProvider.credential(u.email,currentPass);
  await u.reauthenticateWithCredential(cred);
}
$('pwChangeBtn').onclick=async()=>{
  const u=auth&&auth.currentUser;
  const msg=$('pwChangeMsg');const set=t=>{if(msg)msg.textContent=t};
  if(!u){showToast('ログインしてね');return}
  if(!hasPasswordProvider(u)){set('GoogleでログインしているアカウントのパスワードはGoogle側で管理されています');return}
  const cur=$('pwCurrent').value,nw=$('pwNew').value,cf=$('pwNewConfirm').value;
  if(!cur){set('現在のパスワードを入れてね');return}
  if(nw.length<6){set('新しいパスワードは6文字以上にしてね');return}
  if(nw!==cf){set('新しいパスワードが確認用と合っていません');return}
  if(nw===cur){set('今のパスワードとは違うものにしてね');return}
  set('変更中…');
  try{
    await reauthWithPassword(u,cur);
    await u.updatePassword(nw);
    $('pwCurrent').value='';$('pwNew').value='';$('pwNewConfirm').value='';
    set('パスワードを変更しました');showToast('パスワードを変更しました');
  }catch(e){console.warn('password change failed',e);set(acctErrorText(e,'password'))}
};
$('emailChangeBtn').onclick=async()=>{
  const u=auth&&auth.currentUser;
  const msg=$('emailChangeMsg');const set=t=>{if(msg)msg.textContent=t};
  if(!u){showToast('ログインしてね');return}
  if(!hasPasswordProvider(u)){set('GoogleでログインしているアカウントのメールアドレスはGoogle側で管理されています');return}
  const ne=$('emailNew').value.trim(),cur=$('emailCurrentPass').value;
  if(!ne){set('新しいメールアドレスを入れてね');return}
  if(ne===u.email){set('今のメールアドレスと同じだよ');return}
  if(!cur){set('現在のパスワードを入れてね');return}
  set('確認中…');
  try{
    await reauthWithPassword(u,cur);
    if(typeof u.verifyBeforeUpdateEmail!=='function')throw {code:'auth/operation-not-enabled'};
    await u.verifyBeforeUpdateEmail(ne);
    $('emailNew').value='';$('emailCurrentPass').value='';
    set('新しいメールアドレスに確認メールを送りました。メールの中のリンクを開くと変更が完了します');
    showToast('確認メールを送りました。新しいメールアドレスを確認してね');
  }catch(e){console.warn('email change failed',e);set(acctErrorText(e,'email'))}
};
// export/import
$('exportData').onclick=()=>{const t=JSON.stringify(S);if(navigator.clipboard)navigator.clipboard.writeText(t).then(()=>$('ioMsg').textContent='共有データをコピーしました。相手に送ってね');else $('ioMsg').textContent=t};
$('downloadData').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(S)],{type:'application/json'}));a.download='couple-data.json';a.click()};
$('importData').onclick=()=>{try{const d=JSON.parse($('importText').value.trim());if(!d||typeof d!=='object')throw 0;S=d;ensureWallet();ensureBest();if(typeof S.soundOn!=='boolean')S.soundOn=true;if(!S.pushSubs||typeof S.pushSubs!=='object')S.pushSubs={};if(!S.members||typeof S.members!=='object')S.members={};if(!S.code)S.code=makeCode();if(!S.roomId&&S.linked&&S.linkedCode)S.roomId=String(S.linkedCode).trim().toLowerCase();normalizeState();save();$('ioMsg').textContent='読み込みました💕 ふたりのデータがそろいました'}catch(e){$('ioMsg').textContent='読み込めませんでした。コピーしたテキストが正しいか確認してね'}};
// sample / reset
$('sampleData').onclick=()=>{S.myName='あなた';S.partnerName='パートナー';S.anniv='2025-11-30';S.roomId=S.roomId||makeCode().toLowerCase();S.myBirth='2000-04-01';S.partnerBirth='2000-05-02';S.linked=true;S.love=42;S.wallet={coins:150,goal:1000,goalName:'デート基金',earnedToday:0,earnedDate:todayStr()};S.bestScores={tap:0,catch:0,quiz:0,memory:0};S.word='今日もありがとう、大好きだよ';S.messages=[{id:uid(),who:'partner',text:'おはよう☀️ 今日はデート楽しみだね',date:todayStr()},{id:uid(),who:'me',text:'おはよう！楽しみ💕',date:todayStr()}];S.events=[{id:uid(),date:todayStr(),title:'カフェデート',kind:'デート'}];S.diary=[{id:uid(),date:todayStr(),title:'はじめてのカフェ',mood:'😊 楽しかった',body:'ふたりでケーキを食べた。とても幸せだった。'}];S.todos=[{id:uid(),text:'牛乳を買う',who:'あなた',done:false}];S.bucket=[{id:uid(),text:'海に行きたい',done:false}];S.annis=[{id:uid(),name:'付き合った日',date:'2025-11-30'}];save();alert('サンプルを入れました')};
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
  // 次の成長までの進み具合
  const stages=[0,10,30,60];const xp=S.pet.xp;let pct=100,nextText='さいこうの姿だよ！';
  for(let i=0;i<stages.length-1;i++){if(xp<stages[i+1]){pct=Math.round((xp-stages[i])/(stages[i+1]-stages[i])*100);nextText='次の成長まで あと '+(stages[i+1]-xp)+' ポイント';break}}
  if($('petXpBar'))$('petXpBar').style.width=pct+'%';
  if($('petXpNext'))$('petXpNext').textContent=nextText;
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
  if(got>0){confetti();sfxFanfare()}
}
function confetti(){
  const layer=$('confettiLayer');if(!layer)return;
  const colors=['#ff5d8f','#ffb3c6','#ffd166','#8ce8a0','#7ec8f7','#c3a6f7'];
  for(let i=0;i<40;i++){
    const p=document.createElement('span');p.className='confetti-piece';
    p.style.left=(Math.random()*100)+'%';
    p.style.background=colors[i%colors.length];
    p.style.animationDelay=(Math.random()*0.35)+'s';
    layer.appendChild(p);
    setTimeout(()=>p.remove(),2200);
  }
}
function renderBestScores(){
  ensureBest();
  if($('bestTap'))$('bestTap').textContent='ベスト：'+S.bestScores.tap;
  if($('bestCatch'))$('bestCatch').textContent='ベスト：'+S.bestScores.catch;
  if($('bestQuiz'))$('bestQuiz').textContent='ベスト：'+S.bestScores.quiz+'コイン';
  if($('bestMemory'))$('bestMemory').textContent='ベスト：'+S.bestScores.memory+'コイン';
}
function updateBest(key,val){ensureBest();if(val>S.bestScores[key]){S.bestScores[key]=val;return true}return false}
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
  renderBestScores();
}
$('saveGoal').onclick=()=>{ensureWallet();const n=$('goalNameInput').value.trim();const g=parseInt($('goalAmountInput').value,10);if(n)S.wallet.goalName=n;if(g&&g>0)S.wallet.goal=Math.min(100000,g);save();$('goalMsg').textContent='目標を保存したよ';showToast('貯金の目標を保存したよ')};

// ---------- ミニゲーム（効果音つき・ベストスコアつき） ----------
// 効果音：Web Audioで作る小さな音（外部ファイルなし）。S.soundOnでオン/オフ（端末のみ）。
let audioCtx=null;
function ac(){if(!audioCtx){try{audioCtx=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(audioCtx&&audioCtx.state==='suspended')audioCtx.resume();return audioCtx}
function tone(freq,dur,type,vol,slideTo,delay){
  if(!S.soundOn)return;const c=ac();if(!c)return;
  const t0=c.currentTime+(delay||0);
  const o=c.createOscillator(),g=c.createGain();
  o.type=type||'sine';o.frequency.setValueAtTime(freq,t0);
  if(slideTo)o.frequency.exponentialRampToValueAtTime(slideTo,t0+dur);
  g.gain.setValueAtTime(vol||0.15,t0);g.gain.exponentialRampToValueAtTime(0.001,t0+dur);
  o.connect(g);g.connect(c.destination);o.start(t0);o.stop(t0+dur);
}
function sfxPop(combo){const base=480+Math.min(combo||0,24)*18;tone(base,0.08,'triangle',0.18,base*1.7)}
function sfxGolden(){tone(880,0.12,'sine',0.18);tone(1318,0.18,'sine',0.16,null,0.07)}
function sfxCatch(combo){tone(620+Math.min(combo||0,10)*30,0.07,'triangle',0.16,900)}
function sfxStone(){tone(170,0.16,'square',0.1,80)}
function sfxMiss(){tone(300,0.12,'sine',0.08,150)}
function sfxCorrect(){tone(660,0.1,'sine',0.16);tone(880,0.14,'sine',0.16,null,0.08)}
function sfxWrong(){tone(220,0.18,'sawtooth',0.08,150)}
function sfxFlip(){tone(420,0.05,'triangle',0.1,560)}
function sfxMatch(){tone(523,0.1,'sine',0.15);tone(659,0.1,'sine',0.15,null,0.07);tone(784,0.16,'sine',0.15,null,0.14)}
function sfxFanfare(){[523,659,784,1047].forEach((f,i)=>tone(f,0.16,'triangle',0.16,null,i*0.09))}
function updateSoundToggle(){const b=$('soundToggle');if(b)b.textContent=S.soundOn?'🔊 サウンド：オン':'🔇 サウンド：オフ'}
if($('soundToggle'))$('soundToggle').onclick=()=>{S.soundOn=!S.soundOn;saveLocal();updateSoundToggle();if(S.soundOn)sfxPop(0)};
updateSoundToggle();

// 1. もちタップ（15秒）：コンボ倍率＋金色のもち
let tap={active:false,score:0,left:15,iv:null,combo:0,lastTap:0,golden:false,goldenTo:null,goldenNext:null};
function tapMultiplier(){return tap.combo>=20?3:tap.combo>=8?2:1}
function floatNum(text,gold){
  const wrap=$('tapWrap');if(!wrap)return;
  const s=document.createElement('span');s.className='float-num'+(gold?' gold':'');s.textContent=text;
  s.style.left=(35+Math.random()*30)+'%';
  wrap.appendChild(s);setTimeout(()=>s.remove(),750);
}
function scheduleGolden(){
  if(!tap.active)return;
  tap.goldenNext=setTimeout(()=>{
    if(!tap.active)return;
    tap.golden=true;
    const btn=$('tapBtn');btn.classList.add('golden');btn.textContent='🌟';
    $('tapWrap').classList.add('shake');setTimeout(()=>$('tapWrap').classList.remove('shake'),260);
    tap.goldenTo=setTimeout(()=>{tap.golden=false;btn.classList.remove('golden');btn.textContent='🍡';scheduleGolden()},900);
  },2200+Math.random()*2200);
}
$('tapStart').onclick=()=>{if(tap.active)return;tap.active=true;tap.score=0;tap.left=15;tap.combo=0;tap.lastTap=0;tap.golden=false;$('tapScore').textContent='0';$('tapTime').textContent='15';$('tapCombo').textContent='×1';$('tapResult').textContent='';$('tapClaim').classList.add('hidden');$('tapBtn').disabled=false;$('tapStart').disabled=true;scheduleGolden();
  tap.iv=setInterval(()=>{tap.left-=0.25;if(tap.left<=0){endTap()}else $('tapTime').textContent=Math.ceil(tap.left)},250)};
function endTap(){clearInterval(tap.iv);clearTimeout(tap.goldenTo);clearTimeout(tap.goldenNext);tap.active=false;tap.golden=false;const btn=$('tapBtn');btn.classList.remove('golden');btn.textContent='🍡';btn.disabled=true;$('tapStart').disabled=false;$('tapTime').textContent='0';const isBest=updateBest('tap',tap.score);saveLocal();renderBestScores();$('tapResult').textContent='結果：'+tap.score+'点！'+(isBest?' ベスト更新🎉':'')+' '+tap.score+'コインがもらえるよ';$('tapClaim').classList.remove('hidden');$('tapClaim').dataset.coins=tap.score;sfxFanfare()}
$('tapBtn').onclick=()=>{if(!tap.active)return;const now=Date.now();tap.combo=(now-tap.lastTap<=450)?tap.combo+1:1;tap.lastTap=now;const btn=$('tapBtn');btn.classList.remove('pop');void btn.offsetWidth;btn.classList.add('pop');
  if(tap.golden){tap.score+=5;floatNum('+5',true);sfxGolden();clearTimeout(tap.goldenTo);tap.golden=false;btn.classList.remove('golden');btn.textContent='🍡';scheduleGolden()}
  else{const gain=tapMultiplier();tap.score+=gain;floatNum('+'+gain,false);sfxPop(tap.combo)}
  $('tapScore').textContent=tap.score;$('tapCombo').textContent='×'+tapMultiplier()};
$('tapClaim').onclick=e=>{claimCoins(parseInt(e.target.dataset.coins||'0',10),$('tapClaim'),$('tapResult'))};

// 2. もちキャッチ（30秒）：だんだん速くなる＋金色＋連続ボーナス
const CATCH_W=300,CATCH_H=320;
let catchG={active:false,score:0,left:30,elapsed:0,items:[],floats:[],basketX:150,iv:null,raf:0,lastSpawn:0,lastTs:0,combo:0,squash:0};
const catchCanvas=$('catchCanvas'),cctx=catchCanvas.getContext('2d');
function spawnCatchItem(){const r=Math.random();const kind=r<0.22?'stone':(r<0.32?'gold':'mochi');const speed=(0.10+Math.random()*0.06)*(1+catchG.elapsed*0.045);catchG.items.push({x:20+Math.random()*(CATCH_W-40),y:-16,vy:speed,kind,pink:Math.random()<0.5,r:15})}
function drawCatch(){
  cctx.clearRect(0,0,CATCH_W,CATCH_H);
  for(const it of catchG.items){
    if(it.kind==='mochi'||it.kind==='gold'){
      cctx.beginPath();cctx.arc(it.x,it.y,it.r,0,Math.PI*2);cctx.fillStyle=it.kind==='gold'?'#ffd166':(it.pink?'#ffb7d1':'#fff8e7');cctx.fill();cctx.strokeStyle=it.kind==='gold'?'#e8a317':'#f2c9a0';cctx.lineWidth=2;cctx.stroke();
      cctx.fillStyle='#4a2c35';cctx.beginPath();cctx.arc(it.x-5,it.y-2,2.4,0,Math.PI*2);cctx.arc(it.x+5,it.y-2,2.4,0,Math.PI*2);cctx.fill();
      cctx.strokeStyle='#4a2c35';cctx.lineWidth=1.6;cctx.beginPath();cctx.arc(it.x,it.y+3,4,0.15*Math.PI,0.85*Math.PI);cctx.stroke();
    }else{
      cctx.beginPath();cctx.arc(it.x,it.y,it.r,0,Math.PI*2);cctx.fillStyle='#9aa0a6';cctx.fill();cctx.strokeStyle='#6b7178';cctx.lineWidth=2;cctx.stroke();
      cctx.strokeStyle='#6b7178';cctx.lineWidth=1.6;cctx.beginPath();cctx.moveTo(it.x-7,it.y-4);cctx.lineTo(it.x+2,it.y+2);cctx.lineTo(it.x+7,it.y-5);cctx.stroke();
    }
  }
  // floating texts
  cctx.font='bold 15px sans-serif';cctx.textAlign='center';
  for(const f of catchG.floats){cctx.fillStyle=f.color;cctx.fillText(f.text,f.x,f.y)}
  // basket (squash on catch)
  const bh=22*(1-0.32*catchG.squash),by=CATCH_H-8-bh;
  cctx.fillStyle='#ff8fab';
  if(cctx.roundRect){cctx.beginPath();cctx.roundRect(catchG.basketX-45,by,90,bh,8);cctx.fill()}
  else cctx.fillRect(catchG.basketX-45,by,90,bh);
  cctx.fillStyle='#ff5d8f';cctx.fillRect(catchG.basketX-45,by,90,6);
}
function catchFloat(x,y,text,color){catchG.floats.push({x,y,text,color,life:1})}
function catchLoop(ts){
  if(!catchG.active)return;
  const dt=ts-(catchG.lastTs||ts);catchG.lastTs=ts;
  catchG.elapsed+=dt/1000;
  const spawnEvery=Math.max(380,650-catchG.elapsed*9);
  if(ts-catchG.lastSpawn>spawnEvery){catchG.lastSpawn=ts;spawnCatchItem()}
  for(const it of catchG.items)it.y+=it.vy*dt;
  catchG.items=catchG.items.filter(it=>{
    if(it.y>=CATCH_H-46&&Math.abs(it.x-catchG.basketX)<48){
      if(it.kind==='stone'){catchG.score-=5;catchG.combo=0;catchFloat(it.x,it.y,'-5','#6b7178');sfxStone()}
      else{
        catchG.combo++;catchG.squash=1;
        const pts=it.kind==='gold'?10:3;catchG.score+=pts;
        catchFloat(it.x,it.y,'+'+pts,it.kind==='gold'?'#e8a317':'#ff5d8f');
        if(it.kind==='gold')sfxGolden();else sfxCatch(catchG.combo);
        if(catchG.combo%5===0){catchG.score+=5;catchFloat(catchG.basketX,CATCH_H-60,'連続ボーナス +5','#ff5d8f')}
      }
      $('catchScore').textContent=catchG.score;$('catchCombo').textContent=catchG.combo;
      return false;
    }
    if(it.y>=CATCH_H+24){if(it.kind!=='stone'&&catchG.combo>0){catchG.combo=0;$('catchCombo').textContent='0';sfxMiss()}return false}
    return true;
  });
  catchG.floats=catchG.floats.filter(f=>{f.y-=dt*0.05;f.life-=dt/700;return f.life>0});
  catchG.squash*=0.86;
  drawCatch();
  catchG.raf=requestAnimationFrame(catchLoop);
}
function catchMove(clientX){const r=catchCanvas.getBoundingClientRect();catchG.basketX=Math.max(45,Math.min(CATCH_W-45,(clientX-r.left)*(CATCH_W/r.width)))}
catchCanvas.addEventListener('pointermove',e=>{if(catchG.active)catchMove(e.clientX)});
catchCanvas.addEventListener('pointerdown',e=>{if(catchG.active)catchMove(e.clientX)});
window.addEventListener('keydown',e=>{if(!catchG.active)return;if(e.key==='ArrowLeft')catchG.basketX=Math.max(45,catchG.basketX-22);if(e.key==='ArrowRight')catchG.basketX=Math.min(CATCH_W-45,catchG.basketX+22)});
$('catchStart').onclick=()=>{if(catchG.active)return;catchG.active=true;catchG.score=0;catchG.left=30;catchG.elapsed=0;catchG.combo=0;catchG.squash=0;catchG.items=[];catchG.floats=[];catchG.basketX=150;catchG.lastSpawn=0;catchG.lastTs=0;$('catchScore').textContent='0';$('catchTime').textContent='30';$('catchCombo').textContent='0';$('catchResult').textContent='';$('catchClaim').classList.add('hidden');$('catchStart').disabled=true;drawCatch();
  catchG.raf=requestAnimationFrame(catchLoop);
  catchG.iv=setInterval(()=>{catchG.left--;if(catchG.left<=0){endCatch()}else $('catchTime').textContent=catchG.left},1000)};
function endCatch(){clearInterval(catchG.iv);cancelAnimationFrame(catchG.raf);catchG.active=false;$('catchStart').disabled=false;$('catchTime').textContent='0';const coins=Math.max(0,catchG.score);const isBest=updateBest('catch',catchG.score);saveLocal();renderBestScores();$('catchResult').textContent='結果：スコア '+catchG.score+'！'+(isBest?' ベスト更新🎉':'')+' '+coins+'コインがもらえるよ';$('catchClaim').classList.remove('hidden');$('catchClaim').dataset.coins=coins;sfxFanfare()}
$('catchClaim').onclick=e=>{claimCoins(parseInt(e.target.dataset.coins||'0',10),$('catchClaim'),$('catchResult'))};
drawCatch();

// 3. ふたりクイズ（10問・1問10秒）：連続正解ボーナス＋ランク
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
let quiz={active:false,idx:0,correct:0,coins:0,streak:0,answered:false,timerIv:null,timeLeft:10};
function quizRank(correct){if(correct>=10)return'ふたり博士';if(correct>=8)return'ふたり名人';if(correct>=6)return'ふたり上級者';if(correct>=4)return'ふたり中級者';return'ふたり初心者'}
function stopQuizTimer(){if(quiz.timerIv){clearInterval(quiz.timerIv);quiz.timerIv=null}}
function showQuizQ(){
  const q=MONEY_QUIZ[quiz.idx];
  $('quizQ').textContent='第'+(quiz.idx+1)+'問：'+q.q;
  $('quizChoices').innerHTML=q.c.map((ch,i)=>'<button class="quiz-choice" onclick="answerQuiz('+i+')">'+ch+'</button>').join('');
  $('quizFeedback').textContent='';quiz.answered=false;
  quiz.timeLeft=10;$('quizTimerText').textContent='10';$('quizTimerBar').style.width='100%';
  stopQuizTimer();
  quiz.timerIv=setInterval(()=>{quiz.timeLeft-=0.1;if(quiz.timeLeft<=0){$('quizTimerText').textContent='0';$('quizTimerBar').style.width='0%';answerQuiz(-1)}else{$('quizTimerText').textContent=Math.ceil(quiz.timeLeft);$('quizTimerBar').style.width=(quiz.timeLeft*10)+'%'}},100);
}
window.answerQuiz=i=>{
  if(!quiz.active||quiz.answered)return;quiz.answered=true;stopQuizTimer();
  const q=MONEY_QUIZ[quiz.idx];
  const btns=document.querySelectorAll('#quizChoices .quiz-choice');
  btns.forEach((b,j)=>{b.disabled=true;if(j===q.a)b.classList.add('correct');else if(j===i)b.classList.add('wrong')});
  if(i===q.a){quiz.correct++;quiz.streak++;const bonus=quiz.streak>=3?5:0;quiz.coins+=10+bonus;$('quizFeedback').textContent='正解！ +'+(10+bonus)+'コイン'+(bonus?'（連続ボーナス！）':'');sfxCorrect()}
  else{quiz.streak=0;$('quizFeedback').textContent=(i<0?'時間切れ！':'ざんねん。')+'正解は「'+q.c[q.a]+'」だよ';sfxWrong()}
  $('quizStreak').textContent=quiz.streak;
  setTimeout(()=>{
    quiz.idx++;
    if(quiz.idx>=MONEY_QUIZ.length){endQuiz()}else showQuizQ();
  },900);
};
function endQuiz(){stopQuizTimer();quiz.active=false;$('quizStart').disabled=false;$('quizQ').textContent='おつかれさま！';$('quizChoices').innerHTML='';$('quizFeedback').textContent='';const isBest=updateBest('quiz',quiz.coins);saveLocal();renderBestScores();$('quizResult').textContent='結果：'+quiz.correct+'/10問正解！ ランクは「'+quizRank(quiz.correct)+'」'+(isBest?' ベスト更新🎉':'')+' '+quiz.coins+'コインがもらえるよ';$('quizClaim').classList.remove('hidden');$('quizClaim').dataset.coins=quiz.coins;sfxFanfare()}
$('quizStart').onclick=()=>{if(quiz.active)return;quiz.active=true;quiz.idx=0;quiz.correct=0;quiz.coins=0;quiz.streak=0;$('quizStreak').textContent='0';$('quizResult').textContent='';$('quizClaim').classList.add('hidden');$('quizStart').disabled=true;showQuizQ()};
$('quizClaim').onclick=e=>{claimCoins(parseInt(e.target.dataset.coins||'0',10),$('quizClaim'),$('quizResult'))};

// 4. もちメモリー（4×3・6ペア）：少ない手数ほどコインが多い
const MEM_FACES=['🍡','🌸','⭐','💗','🌈','🍰'];
let mem={active:false,moves:0,matched:0,flipped:[],lock:false,cards:[]};
function memCoins(){return Math.max(10,60-2*Math.max(0,mem.moves-12))}
function renderMemGrid(){
  $('memGrid').innerHTML=mem.cards.map((c,i)=>'<button class="mem-card'+(c.flipped?' flipped':'')+(c.matched?' matched':'')+'" onclick="flipMem('+i+')"><span class="mem-inner"><span class="mem-face mem-back">🍡</span><span class="mem-face mem-front">'+c.face+'</span></span></button>').join('');
  $('memMoves').textContent=mem.moves;$('memMatched').textContent=mem.matched;
}
function startMem(){
  const deck=[...MEM_FACES,...MEM_FACES].sort(()=>Math.random()-0.5);
  mem={active:true,moves:0,matched:0,flipped:[],lock:false,cards:deck.map(f=>({face:f,flipped:false,matched:false}))};
  $('memResult').textContent='';$('memClaim').classList.add('hidden');
  renderMemGrid();
}
window.flipMem=i=>{
  if(!mem.active||mem.lock)return;
  const c=mem.cards[i];if(!c||c.flipped||c.matched)return;
  c.flipped=true;mem.flipped.push(i);sfxFlip();renderMemGrid();
  if(mem.flipped.length<2)return;
  mem.moves++;$('memMoves').textContent=mem.moves;
  const [a,b]=mem.flipped;
  if(mem.cards[a].face===mem.cards[b].face){
    mem.cards[a].matched=mem.cards[b].matched=true;mem.matched++;mem.flipped=[];
    sfxMatch();renderMemGrid();
    if(mem.matched>=MEM_FACES.length)endMem();
  }else{
    mem.lock=true;
    setTimeout(()=>{mem.cards[a].flipped=mem.cards[b].flipped=false;mem.flipped=[];mem.lock=false;renderMemGrid()},800);
  }
};
function endMem(){mem.active=false;const coins=memCoins();const isBest=updateBest('memory',coins);saveLocal();renderBestScores();$('memResult').textContent='ぜんぶそろった！ '+mem.moves+'手でクリア！'+(isBest?' ベスト更新🎉':'')+' '+coins+'コインがもらえるよ';$('memClaim').classList.remove('hidden');$('memClaim').dataset.coins=coins;sfxFanfare()}
$('memStart').onclick=()=>{startMem()};
$('memClaim').onclick=e=>{claimCoins(parseInt(e.target.dataset.coins||'0',10),$('memClaim'),$('memResult'))};
startMem();mem.active=false;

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
function showNotif(title,body,opts){
  pushNotifLog(title,body);saveLocal();renderNotifCenter();
  const justUpdated=Date.now()-parseInt(localStorage.getItem('eternity_just_updated')||'0',10)<20000;
  if(justUpdated)return; // 更新した直後は通知もトーストも出さない（通知センターへの記録だけ残す）
  showToast(title+'：'+body);
  if(opts&&opts.skipLocal)return; // プッシュ通知が別に届く場合はローカル通知を出さない（二重通知の防止）
  if(('Notification' in window)&&Notification.permission==='granted'){
    try{new Notification(title,{body,icon:'icon-192.png'})}catch(e){}
  }
}
function pushActive(){return pushSubSaved===true||myPushState==='有効'}
let lastDateSeen=todayStr();
function checkReminders(){
  const now=new Date();const hh=String(now.getHours()).padStart(2,'0'),mm=String(now.getMinutes()).padStart(2,'0');
  const today=todayStr();
  if(today!==lastDateSeen){lastDateSeen=today;renderAll()} // 日付が変わったら今日の質問などを更新する
  // Daily question at futari time
  if(S.notif&&S.notif.daily&&(S.futariTime||'21:00')===hh+':'+mm&&S.lastDailyNotified!==today){
    S.lastDailyNotified=today;saveLocal();
    showNotif('ふたりタイム','今日の質問が届いたよ。ふたりで答えてみよう');
  }
  // ふたりタイムを過ぎたら、開きっぱなしでも質問がその場で開くよう描き直す
  const unlockedNow=isQUnlocked();
  if(unlockedNow!==checkReminders._qUnlocked){checkReminders._qUnlocked=unlockedNow;renderQ();renderHomeQ()}
  // Anniversary / birthday: once a day
  if(S.notif&&S.notif.anni&&S.lastAnniNotified!==today){
    S.lastAnniNotified=today;
    const targets=[];
    if(S.anniv)targets.push({name:'付き合った日',date:S.anniv});
    (S.annis||[]).forEach(a=>targets.push(a));
    if(S.myBirth)targets.push({name:'あなたの誕生日',date:S.myBirth});
    const _pb=partnerBirth();if(_pb)targets.push({name:partnerDisplayName()+'の誕生日',date:_pb});
    targets.forEach(t=>{const n=nextOccur(t.date);if(!n)return;const diff=Math.ceil((n-new Date())/86400000);
      if(diff===0)showNotif('今日は'+t.name,'今日は'+t.name+'だよ。お祝いしよう');
      else if(diff===1)showNotif('明日は'+t.name,'明日は'+t.name+'だよ。準備はいい？')});
    saveLocal();
  }
}
function renderAll(){renderHome();renderMood();renderChat();renderCal();renderDiary();renderAlbum();renderTodos();renderQ();renderLetters();renderAnnis();renderIdeas();renderPet();renderWallet();renderMoodChart();renderNotifCenter();renderBadge();renderProfileSettings();updateAuthUI();renderDiag()}
$('diaryDate').value=todayStr();$('evDate').value=todayStr();
if($('notifPerm'))$('notifPerm').onclick=()=>{if(!('Notification' in window)){alert('このブラウザは通知に対応していません');return}Notification.requestPermission().then(p=>{renderNotifCenter();if(p==='granted'){showToast('通知をオンにしたよ');maybeRegisterPush()}else showToast('通知が許可されなかったよ')})};
if($('pushEnable'))$('pushEnable').onclick=enablePush;
if($('pushBannerEnable'))$('pushBannerEnable').onclick=enablePush;
if($('pushBannerDismiss'))$('pushBannerDismiss').onclick=()=>{try{localStorage.setItem(PUSH_BANNER_DISMISS_KEY,String(Date.now()))}catch(e){}renderPushBanner()};
if($('notifMsg'))$('notifMsg').onchange=e=>{S.notif.msg=e.target.checked;saveLocal()};
if($('notifDaily'))$('notifDaily').onchange=e=>{S.notif.daily=e.target.checked;saveLocal()};
if($('notifAnni'))$('notifAnni').onchange=e=>{S.notif.anni=e.target.checked;saveLocal()};
if($('futariTime'))$('futariTime').onchange=e=>{S.futariTime=e.target.value||'21:00';saveLocal();renderQ();showToast('ふたりタイムを'+S.futariTime+'にしたよ')};
if($('syncNow'))$('syncNow').onclick=()=>{if(!S.linked){showToast('まず招待リンクかコードで連携してね');return}if(!auth||!auth.currentUser){showToast('同期するにはログインしてね');return}if(!firebaseReady){showToast('Firebaseに接続できません。この端末だけで使えます');return}pushToFirestore().then(()=>{showToast('同期しました ✓');startSync()}).catch(e=>showToast('同期できませんでした（'+((e&&e.code)||'エラー')+'）'))};
if($('syncRetryBtn'))$('syncRetryBtn').onclick=async()=>{
  if(!S.linked){showToast('まず招待リンクかコードで連携してね');return}
  if(!auth||!auth.currentUser){showToast('同期するにはログインしてね');setSyncStatus('同期するにはログインしてね');return}
  if(!firebaseReady){showToast('Firebaseに接続できません。この端末だけで使えます');return}
  permRecoveryTried=false;
  showToast('同期をやり直しています…');
  try{await auth.currentUser.getIdToken(true)}catch(e){console.warn('token refresh failed',e)}
  startConfigListeners();
  startSync();
};
if($('pushTest'))$('pushRepair').onclick=async()=>{
  const btn=$('pushRepair');btn.disabled=true;
  set('pushTestResult','通知を登録し直しています…');
  const ok=await repairPushSubscription();
  btn.disabled=false;
  if(ok){set('pushTestResult','登録し直しました。続けて「通知テスト」で届くか試してね')}
  else{set('pushTestResult','登録し直せませんでした。通知の許可とログインを確認してね')}
};
$('pushTest').onclick=sendTestPush;
applyInviteFromUrl();
if(!auth)startConfigListeners(); // authがある場合は onAuthStateChanged 側で開始する（ログイン確定前の permission-denied を避ける）
applyAccessState();
checkReminders();setInterval(checkReminders,60000);
renderAll();
updatePushUI();
refreshMyPushState(true);
if(inviteJoined)showToast('連携しました💕');
if(!S.linked)setSyncStatus('オフライン（この端末だけに保存）');
else if(auth&&!authReady)setSyncStatus('ログイン状態を確認中…'); // 認証が確定したら onAuthStateChanged が同期を始める
else if(auth&&auth.currentUser)startSync();
else setSyncStatus('同期するにはログインしてね');

// ---------- アプリの自動更新 ----------
// version.json を定期的に見に行き、版が違ったら自動で読み直す（アプリを閉じなくても更新される）
function updateBlockedNow(){
  try{
    if(typeof callCtx!=='undefined'&&(callCtx||incomingCall))return true; // 通話中・着信中
    const pg=$('page-chat');
    if(pg&&pg.classList.contains('active')){
      const inp=$('chatInput');
      if(inp&&document.activeElement===inp)return true; // DMの入力中（キーボード表示中）
      if(chatText().trim())return true; // 送る前の文章が残っている
    }
  }catch(e){}
  return false;
}
async function checkAppUpdate(){
  try{
    const res=await fetch('version.json?ts='+Date.now(),{cache:'no-store'});
    if(!res.ok)return;
    const j=await res.json();
    if(!j||!j.version||j.version===APP_VERSION)return;
    if(updateBlockedNow()){ try{ localStorage.setItem('eternity_pending_update',j.version); }catch(e){} return; } // DM入力中・通話中は邪魔しない
    // 繰り返し防止：同じ版への自動リロードは60秒あけて最大4回まで（公開の反映待ちで古い版に戻っても再挑戦できるように）
    let attempts={};
    try{ attempts=JSON.parse(localStorage.getItem('eternity_update_attempts')||'{}'); }catch(e){ attempts={}; }
    const att=attempts[j.version]||{n:0,t:0};
    if(att.n>=4)return;
    if(Date.now()-att.t<60000)return;
    attempts[j.version]={n:att.n+1,t:Date.now()};
    try{ localStorage.setItem('eternity_update_attempts',JSON.stringify(attempts)); }catch(e){}
    try{ localStorage.setItem('eternity_just_updated',String(Date.now())); }catch(e){}
    showToast('新しい版に更新します…');
    try{
      if('serviceWorker' in navigator){
        const regs=await navigator.serviceWorker.getRegistrations();
        for(const r of regs){ try{ await r.update(); }catch(e){} }
      }
    }catch(e){}
    setTimeout(()=>{
      const url=new URL(location.href);
      url.searchParams.set('u',String(Date.now()));
      location.replace(url.toString());
    },600);
  }catch(e){ /* オフライン時は何もしない */ }
}
setInterval(checkAppUpdate,5000); // 5秒おきに新しい版がないか確認する
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible'){ checkAppUpdate(); return; }
  // アプリが裏に回ったら、保留していた更新を適用する
  let pending=''; try{ pending=localStorage.getItem('eternity_pending_update')||''; }catch(e){}
  if(pending&&pending!==APP_VERSION){
    try{ localStorage.removeItem('eternity_pending_update'); localStorage.setItem('eternity_just_updated',String(Date.now())); }catch(e){}
    const url=new URL(location.href); url.searchParams.set('u',String(Date.now())); location.replace(url.toString());
  }
});
setTimeout(checkAppUpdate,3000);
