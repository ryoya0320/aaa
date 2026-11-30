// ふたりの場所 — browser-only couple app. All data in localStorage.
const KEY='couple-app-v1';
const $=id=>document.getElementById(id);
const todayStr=()=>new Date().toISOString().slice(0,10);
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function makeCode(){const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<6;i++)s+=c[Math.floor(Math.random()*c.length)];return s}
function load(){try{return JSON.parse(localStorage.getItem(KEY))||null}catch(e){return null}}
function save(){localStorage.setItem(KEY,JSON.stringify(S));renderAll()}
let S=load()||{myName:'',partnerName:'',anniv:'',myBirth:'',partnerBirth:'',code:makeCode(),linked:false,linkedCode:'',love:20,moodMe:'',moodPartner:'',word:'',view:'あなた',messages:[],events:[],diary:[],album:[],todos:[],bucket:[],answers:[],letters:[],annis:[],qIndex:0};
if(!S.code)S.code=makeCode();
const QUESTIONS=['初めて会ったとき、相手の第一印象は？','相手の好きなところを3つ教えて','ふたりで行きたい場所はどこ？','理想の休日の過ごし方は？','相手に直してほしいことはある？','一番の思い出は？','相手の料理で一番好きなのは？','10年後、ふたりはどうなっていたい？','相手のどんなところにキュンとした？','最近、相手にありがとうと思ったことは？','ふたりのルールを作るなら何？','相手の誕生日にしたいことは？','一緒にやってみたい趣味は？','相手の寝顔を見たことはある？','けんかしたとき、どう仲直りしたい？','相手の笑顔が一番好きな瞬間は？','ふたりで挑戦したいことは？','相手のことを一番に思い出すものは？','デートで一番楽しかったのは？','相手にサプライズするなら何？','ふたりの記念日にしたいことは？','相手の意外な一面は？','一緒に住むならどんな家がいい？','相手の手料理、点数をつけるなら？','ふたりで見たい映画は？','相手の声で好きな言葉は？','最近のふたりのニュースは？','相手と過ごす一番幸せな時間は？','ふたりの将来の夢は？','相手に今伝えたいことは？','初めてのデート、覚えてる？','相手のどんなところを尊敬してる？'];
const IDEAS={ '☕ カフェ':['おしゃれなカフェでケーキを食べる','カフェで読書デート','カフェ巡りスタンプラリー'], '🎬 映画':['話題の映画を観る','おうち映画館（ポップコーン付き）','昔の名作を観る'], '🌿 おでかけ':['公園でピクニック','水族館に行く','夜景を見に行く'], '🏠 おうちデート':['一緒に料理を作る','ボードゲームをする','お互いの好きな曲をかけ合う'], '✈️ 旅行':['日帰り温泉','海に行く','紅葉を見に行く'], '🎨 体験':['陶芸体験','写真を撮りに行く','パン作り体験'] };
const STAMPS=['❤️','😍','🥰','😘','🎉','👍','😂','💐'];
function daysBetween(a,b){return Math.floor((new Date(b)-new Date(a))/86400000)}
function nextOccur(dateStr){if(!dateStr)return null;const now=new Date();const d=new Date(dateStr);let n=new Date(now.getFullYear(),d.getMonth(),d.getDate());if(n<new Date(now.toDateString()))n.setFullYear(n.getFullYear()+1);return n}
function esc(s){return String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
// navigation
document.querySelectorAll('.bottomnav button').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.bottomnav button').forEach(x=>x.classList.remove('active'));b.classList.add('active');document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));$('page-'+b.dataset.page).classList.add('active');window.scrollTo(0,0)}));
// home
function renderHome(){
  $('coupleNames').textContent=(S.myName||'あなた')+' 💕 '+(S.partnerName||'パートナー');
  $('daysTogether').textContent=S.anniv?daysBetween(S.anniv,todayStr())+1+'日目':'—日目';
  const annis=[...S.annis.map(a=>({name:a.name,date:a.date})),...(S.anniv?[{name:'付き合った日',date:S.anniv}]:[])];
  let best=null;annis.forEach(a=>{const n=nextOccur(a.date);if(n&&(!best||n<best.d))best={d:n,name:a.name}});
  $('nextAnni').textContent=best?best.name+'まで あと'+Math.ceil((best.d-new Date())/86400000)+'日':'—';
  const b1=nextOccur(S.myBirth),b2=nextOccur(S.partnerBirth);const nb=[b1,b2].filter(Boolean).sort((a,b)=>a-b)[0];
  $('nextBirth').textContent=nb?'あと'+Math.ceil((nb-new Date())/86400000)+'日':'—';
  $('loveBar').style.width=Math.min(100,S.love)+'%';$('loveCount').textContent=S.love;
  $('moodSaved').textContent=S.moodMe?('あなた：'+S.moodMe+' ／ パートナー：'+S.moodPartner):'';
  $('wordSaved').textContent=S.word?('「'+S.word+'」'):'';
  $('linkStatusTop').textContent=S.linked?('💕 '+(S.partnerName||'パートナー')+'と連携中（コード：'+S.code+'）'):'まだ連携していません';
  const evs=S.events.filter(e=>e.date===todayStr());
  $('todayEvents').innerHTML=evs.length?evs.map(e=>'<div class="item">📌 '+esc(e.title)+'（'+esc(e.kind)+'）</div>').join(''):'予定はありません';
  $('myCode').textContent=S.code;
  $('myName').value=S.myName;$('partnerName').value=S.partnerName;$('annivDate').value=S.anniv;$('myBirth').value=S.myBirth;$('partnerBirth').value=S.partnerBirth;
}
$('sendHeart').onclick=()=>{S.love=Math.min(100,S.love+1);save()};
$('sendHeartPartner').onclick=()=>{S.love=Math.min(100,S.love+1);save();alert('パートナーからハートが届きました💗')};
$('saveMood').onclick=()=>{S.moodMe=$('moodMe').value;S.moodPartner=$('moodPartner').value;save()};
$('saveWord').onclick=()=>{S.word=$('dailyWord').value.trim();save()};
$('viewToggle').onclick=()=>{S.view=S.view==='あなた'?'パートナー':'あなた';$('viewToggle').textContent=S.view+'表示';save()};
// chat
function renderChat(){
  const box=$('chatBox');let last='';
  box.innerHTML=S.messages.map(m=>{const d=m.date||todayStr();const head=d!==last?(last=d,'<div class="center muted">'+d+'</div>'):'';
    return head+'<div class="msg '+(m.who==='me'?'me':'partner')+'">'+esc(m.text)+'<div style="font-size:11px;opacity:.8">'+(m.who==='me'?'あなた':'パートナー')+'・既読 <button class="small" style="background:none;color:inherit;padding:0" onclick="delMsg(\''+m.id+'\')">削除</button></div></div>'}).join('');
  box.scrollTop=box.scrollHeight;
}
window.delMsg=id=>{S.messages=S.messages.filter(m=>m.id!==id);save()};
$('sendChat').onclick=()=>{const t=$('chatInput').value.trim();if(!t)return;S.messages.push({id:uid(),who:S.view==='あなた'?'me':'partner',text:t,date:todayStr()});$('chatInput').value='';save()};
$('chatInput').addEventListener('keydown',e=>{if(e.key==='Enter')$('sendChat').click()});
$('stamps').innerHTML=STAMPS.map(s=>'<button onclick="sendStamp(\''+s+'\')">'+s+'</button>').join('');
window.sendStamp=s=>{S.messages.push({id:uid(),who:S.view==='あなた'?'me':'partner',text:s,date:todayStr()});save()};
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
$('saveDiary').onclick=()=>{const t=$('diaryTitle').value.trim(),b=$('diaryBody').value.trim();if(!t&&!b){alert('タイトルか本文を書いてね');return}S.diary.push({id:uid(),date:$('diaryDate').value||todayStr(),title:t||'無題',mood:$('diaryMood').value,body:b});$('diaryTitle').value='';$('diaryBody').value='';save()};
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
function renderQ(){
  $('qText').textContent='Q. '+QUESTIONS[S.qIndex%QUESTIONS.length];
  $('qHistory').innerHTML=S.answers.slice().reverse().map(a=>'<div class="item"><b>'+esc(a.q)+'</b><div>あなた：'+esc(a.a)+'</div><div class="muted">'+a.date+'</div></div>').join('')||'<p class="muted">回答はまだありません</p>';
}
$('nextQ').onclick=()=>{S.qIndex=(S.qIndex+1)%QUESTIONS.length;save()};
$('saveQ').onclick=()=>{const a=$('qAnswer').value.trim();if(!a)return;S.answers.push({q:QUESTIONS[S.qIndex%QUESTIONS.length],a,date:todayStr()});$('qAnswer').value='';save()};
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
// profile / link
$('saveProfile').onclick=()=>{S.myName=$('myName').value.trim();S.partnerName=$('partnerName').value.trim();S.anniv=$('annivDate').value;S.myBirth=$('myBirth').value;S.partnerBirth=$('partnerBirth').value;save();alert('プロフィールを保存しました')};
$('copyCode').onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(S.code).then(()=>alert('コードをコピーしました：'+S.code))};
$('linkCode').onclick=()=>{const c=$('partnerCode').value.trim().toUpperCase();if(c.length!==6){$('linkMsg').textContent='6文字のコードを入れてね';return}if(c===S.code){$('linkMsg').textContent='それは自分のコードです。相手のコードを入れてね';return}S.linked=true;S.linkedCode=c;$('linkMsg').textContent='連携しました💕 コード '+c+' とつながりました（この端末内での連携です）';save()};
$('unlink').onclick=()=>{S.linked=false;S.linkedCode='';save();$('linkMsg').textContent='連携を解除しました'};
// export/import
$('exportData').onclick=()=>{const t=JSON.stringify(S);if(navigator.clipboard)navigator.clipboard.writeText(t).then(()=>$('ioMsg').textContent='共有データをコピーしました。相手に送ってね');else $('ioMsg').textContent=t};
$('downloadData').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(S)],{type:'application/json'}));a.download='couple-data.json';a.click()};
$('importData').onclick=()=>{try{const d=JSON.parse($('importText').value.trim());if(!d||typeof d!=='object')throw 0;S=d;if(!S.code)S.code=makeCode();save();$('ioMsg').textContent='読み込みました💕 ふたりのデータがそろいました'}catch(e){$('ioMsg').textContent='読み込めませんでした。コピーしたテキストが正しいか確認してね'}};
// sample / reset
$('sampleData').onclick=()=>{S.myName='あなた';S.partnerName='パートナー';S.anniv='2025-11-30';S.myBirth='2000-04-01';S.partnerBirth='2000-05-02';S.linked=true;S.love=42;S.word='今日もありがとう、大好きだよ';S.messages=[{id:uid(),who:'partner',text:'おはよう☀️ 今日はデート楽しみだね',date:todayStr()},{id:uid(),who:'me',text:'おはよう！楽しみ💕',date:todayStr()}];S.events=[{id:uid(),date:todayStr(),title:'カフェデート',kind:'デート'}];S.diary=[{id:uid(),date:todayStr(),title:'はじめてのカフェ',mood:'😊 楽しかった',body:'ふたりでケーキを食べた。とても幸せだった。'}];S.todos=[{id:uid(),text:'牛乳を買う',who:'あなた',done:false}];S.bucket=[{id:uid(),text:'海に行きたい',done:false}];S.annis=[{id:uid(),name:'付き合った日',date:'2025-11-30'}];save();alert('サンプルを入れました')};
$('resetData').onclick=()=>{if(confirm('本当にすべてのデータを消しますか？')){localStorage.removeItem(KEY);location.reload()}};
function renderAll(){renderHome();renderChat();renderCal();renderDiary();renderAlbum();renderTodos();renderQ();renderLetters();renderAnnis();renderIdeas()}
$('diaryDate').value=todayStr();$('evDate').value=todayStr();
renderAll();
