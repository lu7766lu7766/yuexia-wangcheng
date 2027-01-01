/* 地圖編輯器的右側面板。只由本機伺服器插進首頁（server.cjs），正式網站不載入。
   要排在所有遊戲程式前面：先把存檔換成獨立的空間、先接到鍵盤，遊戲載完才畫面板。 */
(function(){
"use strict";
const BOOT=window.MAPEDIT_BOOT;
if(!BOOT)return;
const WIDTH=320,STEP=10,HSTEP=20,HMIN=60,HMAX=440,AHEAD=70,GROUND=470;

/* ===== 一、遊戲的存檔整個換成記憶體裡的假空間：平常的存檔一個字都不會動 ===== */
const realStore=window.localStorage;
function memoryStorage(){
  const m=new Map();
  const api={getItem:k=>m.has(String(k))?m.get(String(k)):null,setItem:(k,v)=>{m.set(String(k),String(v))},removeItem:k=>{m.delete(String(k))},
    clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}};
  return new Proxy(api,{
    ownKeys:()=>[...m.keys()],
    getOwnPropertyDescriptor:(t,p)=>m.has(p)?{value:m.get(p),writable:true,enumerable:true,configurable:true}:undefined
  });
}
for(const name of ["localStorage","sessionStorage"]){
  const store=memoryStorage();
  Object.defineProperty(window,name,{configurable:true,get:()=>store});
}
/* 只有編輯器自己的喜好（上次那間、職業、開關）記在這台電腦 */
const PREFS="mapedit-prefs";
const prefs=Object.assign({room:"",job:"builder",solved:true,mobs:false,powers:false,open:true,drag:false,things:false},
  (()=>{try{return JSON.parse(realStore.getItem(PREFS)||"{}")}catch(e){return {}}})());
/* 還沒存檔的修改也留一份在這台電腦：關錯視窗、當機、檔案在別處改過時接得回來。每個資料夾各一份（代號照完整路徑算，同名的不會搞混） */
const DRAFT="mapedit-draft:"+(BOOT.id||BOOT.folder||"");
const KEPT=DRAFT+":kept"; /* 讀不懂、接不回來的草稿：另外留著，之後的修改蓋不到它 */
const remember=()=>{try{realStore.setItem(PREFS,JSON.stringify(prefs))}catch(e){}};

/* 按鈕和輸入框要蓋過遊戲的鐵牌樣式（ui-v95.css 寫在 @layer ui95 裡）：比它早宣告的層，!important 才贏 */
const early=document.createElement("style");
early.textContent=`@layer mapedit, ui95;
@layer mapedit{
 #mapedit #me-list button{border:0!important;border-image:none!important;border-radius:0!important;background:none!important;filter:none!important;box-shadow:none!important;color:#e9e2cf!important;text-shadow:0 1px 2px #000!important;transform:none!important}
 #mapedit #me-list button:hover,#mapedit #me-list button:focus-visible{background:rgba(214,170,92,.24)!important;color:#fff6da!important}
 #mapedit #me-list button.here{background:linear-gradient(90deg,rgba(214,170,92,.55),rgba(214,170,92,.08))!important;color:#fff6da!important}
 #mapedit input{border:1.5px solid #6d5a2a!important;border-image:none!important;border-radius:3px!important;background:#080b18!important;color:#f5ecd2!important;box-shadow:none!important}
}`;
document.head.append(early);
/* 本機不要離線快取（伺服器本來就不給 sw.js） */
if(navigator.serviceWorker)navigator.serviceWorker.register=()=>new Promise(()=>{});

/* ===== 二、鍵盤：在面板裡打字或搬牆時，按鍵不可以傳進遊戲 ===== */
let panel=null;
for(const type of ["keydown","keyup","keypress"])addEventListener(type,e=>{
  if(panel&&panel.contains(e.target)){
    e.stopImmediatePropagation();
    if(type==="keydown")panelKey(e);
  }else if(panel&&(e.metaKey||e.ctrlKey)&&e.code==="KeyZ"){
    e.preventDefault();e.stopImmediatePropagation();
    if(type==="keydown")(e.shiftKey?redo:undo)();
  }
},true);
/* 點遊戲畫面＝回去走路（畫布會吃掉預設行為，焦點不會自己跑掉） */
addEventListener("pointerdown",e=>{const a=document.activeElement;if(panel&&!panel.contains(e.target)&&panel.contains(a))a.blur()},true);

/* ===== 三、狀態 ===== */
let tool=null,things=null,builtSig="",rebuildTimer=0; /* 搬石台・缺口（drag.js）、怪・寶箱・陷阱（things.js）；畫面上這間是照什麼蓋的 */
let ride=null; /* 主角腳下的石台被搬走了：重進房間後把人放到石台的新位置 {room,x,y} */
let ready=false,busy=false,selected=null,rev=BOOT.rev,saved="",shownKey="",marks=[],markScene=null,issues=[],castleErrors=null,query="",listDirty=true;
const past=[],future=[];
const $$=sel=>panel.querySelector(sel);
const text=()=>MapEdits.serialize(MAP_EDITS);
const dirty=()=>ready&&text()!==saved;
const curKey=()=>battleScene?.quest?.key||"";
const curRoom=()=>ZONES.rooms[curKey()];
const roomName=k=>ZONES.rooms[k]?.name||k;
const wallsOf=k=>(MAP_EDITS[k]?.edits||[]).filter(e=>e.kind==="wall");
const selWall=()=>selected&&selected.room===curKey()?wallsOf(selected.room).find(e=>e.id===selected.id):null;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(test,ms=60000){
  const end=Date.now()+ms;
  while(!test()){if(Date.now()>end)throw Error("等太久了");await sleep(80)}
}
function say(msg,bad){const el=$$("#me-status");el.textContent=msg;el.classList.toggle("bad",!!bad)}
function keepDraft(){
  try{if(dirty())realStore.setItem(DRAFT,JSON.stringify({saved,data:text()}));else realStore.removeItem(DRAFT)}catch(e){}
}
/* 草稿讀得懂嗎：讀得懂回 {d}，不行回 {why}（白話原因） */
function readDraft(raw){
  try{
    const d=JSON.parse(raw);
    if(typeof d?.data!=="string")return {why:"草稿沒有存完整"};
    const errs=MapEdits.validate(JSON.parse(d.data));
    return errs.length?{why:errs.slice(0,3).join("；")}:{d};
  }catch(e){return {why:"檔案壞掉了，整個讀不出來"}}
}
const keptDrafts=()=>{try{const list=JSON.parse(realStore.getItem(KEPT)||"[]");return Array.isArray(list)?list:[]}catch(e){return []}};
function setKept(list){try{if(list.length)realStore.setItem(KEPT,JSON.stringify(list));else realStore.removeItem(KEPT);return true}catch(e){return false}}
/* 開機時：有上次沒存的修改就問要不要接回來；讀不懂的不丟，留著並講清楚 */
function takeDraft(){
  let raw=null,d=null;
  try{raw=realStore.getItem(DRAFT)}catch(e){}
  if(raw){
    d=readDraft(raw).d||null;
    if(!d&&setKept([...keptDrafts(),raw]))try{realStore.removeItem(DRAFT)}catch(e){}
  }else{
    /* 以前留下來的草稿，現在讀得懂了（例如程式修好了）就再問一次 */
    const list=keptDrafts(),i=list.findLastIndex(r=>readDraft(r).d);
    if(i>=0){d=readDraft(list[i]).d;list.splice(i,1);setKept(list)}
  }
  showKept();
  if(!d)return false;
  /* 存檔後來在別處改過：列出接回來會被換掉的房間 */
  let lost="";
  if(d.saved!==saved)try{const was=JSON.parse(d.saved),now=JSON.parse(saved);
    lost=[...new Set([...Object.keys(was),...Object.keys(now)])].filter(k=>JSON.stringify(was[k])!==JSON.stringify(now[k])).map(roomName).join("、")}catch(e){}
  const back=d.data!==saved&&confirm("上次有修改還沒存檔。\n要接回上次沒存的修改嗎？\n"+
    (d.saved!==saved?"（存檔後來在別的地方改過，接回來會換成你上次的版本"+(lost?"，別處對這幾間的修改會被蓋掉："+lost:"")+"。）\n":"")+"\n按「取消」就不要那些修改了。");
  if(!back){keepDraft();return false}
  past.push(JSON.stringify(MAP_EDITS));replaceData(d.data);commit();
  return true;
}
/* 面板上的提醒：有草稿接不回來。一直掛著，直到使用者自己丟掉 */
function showKept(){
  const list=keptDrafts();
  $$("#me-kept").hidden=!list.length;
  if(list.length)put($$("#me-kept-why"),"有 "+list.length+" 份上次沒存的修改接不回來："+
    "<ol>"+list.map(raw=>"<li>"+esc(readDraft(raw).why||"下次打開時會再問你")+"</li>").join("")+"</ol>"+
    "草稿還留在這台電腦上，沒有刪掉；需要找回來，請把這段話截圖給幫你的人。");
}
function dropKept(){
  const n=keptDrafts().length;
  if(!confirm("接不回來的 "+n+" 份草稿要全部丟掉嗎？丟掉就拿不回來了。"))return;
  setKept([]);showKept();say("草稿丟掉了。");
}

/* ===== 四、修改、復原、重做 ===== */
function replaceData(json){
  for(const k of Object.keys(MAP_EDITS))delete MAP_EDITS[k];
  Object.assign(MAP_EDITS,JSON.parse(json));
}
function change(key,fn){
  const before=JSON.stringify(MAP_EDITS);
  const entry=MAP_EDITS[key]||(MAP_EDITS[key]={base:"",edits:[]});
  fn(entry.edits);
  entry.base=MapEdits.fingerprint(ZONES.rooms[key]); /* 動過＝看過現在這間的樣子了 */
  if(!entry.edits.length)delete MAP_EDITS[key];
  if(JSON.stringify(MAP_EDITS)===before)return;
  past.push(before);if(past.length>200)past.shift();future.length=0;
  commit();
}
/* 主角站在哪一座石台上（重進房間還沒做完時，看的是「等一下要放到哪」） */
const stepsOf=room=>[...(room?.steps||[]),...(room?.platforms||[])];
function standing(){
  const key=curKey(),h=battleScene?.hero;
  if(!h?.body)return null;
  const at=ride?.room===key?ride:h.body.blocked.down?{x:h.x,y:h.body.bottom}:null;
  const p=at&&stepsOf(curRoom()).find(p=>Math.abs(p.top-at.y)<6&&at.x>p.x1-8&&at.x<p.x2+8);
  return p?{key,x:at.x,p}:null;
}
function follow(on){
  if(!on)return;
  const list=stepsOf(curRoom());
  if(list.some(q=>q.x1===on.p.x1&&q.x2===on.p.x2&&q.top===on.p.top))return; /* 腳下那座沒變 */
  const q=list.find(q=>MapEdits.originOf(q)===MapEdits.originOf(on.p));
  if(!q){ride=null;return} /* 刪掉了：人自己掉下去 */
  const x=q.x2-q.x1===on.p.x2-on.p.x1?on.x+q.x1-on.p.x1:on.x; /* 整座搬＝跟著走；拉寬窄＝站原地 */
  ride={room:on.key,x:Math.round(Math.max(q.x1+20,Math.min(q.x2-20,x))),y:q.top};
}
function commit(){
  const on=standing();
  MapEdits.apply(ZONES.rooms);
  follow(on);
  if(selected&&!wallsOf(selected.room).some(e=>e.id===selected.id))selected=null;
  castleErrors=null; /* 石台、缺口會影響全城檢查（落點安不安全） */
  refreshWalls();keepDraft();listDirty=true;check();render();
  say(dirty()?"改好了，還沒存檔。":"跟存檔一樣。");
  if(tool&&sig(curKey())!==builtSig)rebuild();
}
/* 石台、缺口、怪、東西的樣子：跟蓋房間時的不一樣，就要重進（牆原地重砌就好） */
const sig=key=>(tool?.sig(key)||"")+(things?.sig(key)||"");
/* 石台、缺口、怪、東西變了要重進這一間，畫面、碰撞、怪的站位才是真的。連按幾下方向鍵只重進一次 */
function rebuild(){
  clearTimeout(rebuildTimer);panel.dataset.pending="1";
  const go=()=>{
    if(busy){rebuildTimer=setTimeout(go,100);return}
    delete panel.dataset.pending;
    if(sig(curKey())!==builtSig)reenter(true);else ride=null;
  };
  rebuildTimer=setTimeout(go,250);
}
function travel(from,to){
  if(!ready||!from.length)return;
  const was=JSON.stringify(MAP_EDITS),old=JSON.parse(was);
  to.push(was);replaceData(from.pop());commit();
  const other=[...new Set([...Object.keys(old),...Object.keys(MAP_EDITS)])].filter(k=>k!==curKey()&&JSON.stringify(old[k])!==JSON.stringify(MAP_EDITS[k]));
  if(other.length)say("剛才改的是別間：「"+other.map(roomName).join("、")+"」。"+(dirty()?"還沒存檔。":""));
}
function undo(){travel(past,future)}
function redo(){travel(future,past)}

/* 目前這一間的牆照資料重砌（不用重進房就看得到） */
function refreshWalls(){
  const s=battleScene,q=s?.quest;
  if(!q?.walls||!ZONES.rooms[q.key])return;
  for(let i=q.things.length-1;i>=0;i--){const t=q.things[i];if(t.type==="edit-wall"){t.editArt?.destroy();q.things.splice(i,1)}}
  for(let i=q.walls.length-1;i>=0;i--)if(q.walls[i].edit)q.walls.splice(i,1);
  const list=(ZONES.rooms[q.key].things||[]).filter(t=>t.type==="edit-wall");
  if(!list.length)return;
  if(!s.textures.exists(EDGE_WALL.key)){
    s.loadSceneImage(EDGE_WALL.key,EDGE_WALL.path).then(ok=>{if(ok&&s.quest===q&&!q._disposed)refreshWalls();drawMarks()});
    return;
  }
  for(const raw of list){
    const d={base:GROUND_Y,...raw};
    q.things.push(Object.assign(MapEdits.wallPart(q,d),{id:d.id,type:d.type,x:d.x,base:d.base,def:d}));
  }
  settleHero();
}
/* 牆砌到主角身上：把主角放到最近一個站得下的地方，不可以一路擠出房間、擠進盡頭石牆或缺口 */
function settleHero(){
  const h=battleScene?.hero,q=battleScene?.quest,d=ZONES.rooms[q?.key];
  if(!h?.body||!d||!q.walls)return;
  const away=MapEdits.WALL.half+23,width=d.width||1170,edge=EdgeWall.sides(q.key);
  const lo=edge.some(e=>!e.right)?70:30,hi=width-(edge.some(e=>e.right)?70:30);
  const hits=q.walls.filter(w=>w.edit&&w.on()),stuck=x=>hits.some(w=>Math.abs(w.x-x)<away-1);
  if(!stuck(h.x)&&h.x>=0&&h.x<=width)return;
  const spots=[lo,hi,...hits.flatMap(w=>[w.x-away,w.x+away])].filter(x=>x>=lo&&x<=hi&&!stuck(x)&&!q.overGap(x));
  if(spots.length)q.place(spots.reduce((a,b)=>Math.abs(b-h.x)<Math.abs(a-h.x)?b:a),Math.min(GROUND,h.body.bottom));
}

/* ===== 五、補牆 ===== */
const clampX=(x,w)=>Math.round(Math.max(30,Math.min(w-30,x))/STEP)*STEP;
function addWall(){
  const s=battleScene,key=curKey(),room=curRoom();
  if(!ready||busy||!room||room.arena||!s.hero)return;
  const face=s.face||1,width=room.width||1170;
  let x=clampX(s.hero.x+face*AHEAD,width),n=1;
  if(Math.abs(x-s.hero.x)<50)x=clampX(s.hero.x-face*AHEAD,width); /* 面前沒空位（貼著邊）就放背後 */
  const used=new Set((room.things||[]).map(t=>t.id));
  while(used.has("edit-wall-"+n))n++;
  const id="edit-wall-"+n;
  clearTools();selected={room:key,id};
  change(key,edits=>edits.push({op:"add",kind:"wall",id,to:{x,top:0,art:"stone"}}));
  render();$$("#me-nudge").focus({preventScroll:true});
}
function editWall(fn){
  const wall=selWall();if(!wall||busy)return;
  change(selected.room,edits=>{const e=edits.find(o=>o.kind==="wall"&&o.id===wall.id);e.to={...e.to};fn(e.to,ZONES.rooms[selected.room].width||1170)});
}
const move=dx=>editWall((to,w)=>{to.x=clampX(to.x+dx,w)});
const setFull=full=>editWall(to=>{to.top=full?0:GROUND-200});
const grow=dh=>editWall(to=>{const max=HMAX+(curRoom()?.rise||0),h=to.top?GROUND-to.top:max;to.top=GROUND-Math.max(HMIN,Math.min(max,h+dh))});
function removeWall(){
  const wall=selWall();if(!wall||busy)return;
  change(selected.room,edits=>edits.splice(edits.findIndex(o=>o.kind==="wall"&&o.id===wall.id),1));
}

/* ===== 五之二、回到原樣 ===== */
/* 拿掉一項（沒套上的也拿得掉）。房號找不到的（房間改名了）沒有指紋可算，直接從清單拿掉 */
function revertItem(key,index){
  if(!ready||busy||!MAP_EDITS[key]?.edits[index])return;
  if(ZONES.rooms[key]){change(key,edits=>edits.splice(index,1));return}
  const before=JSON.stringify(MAP_EDITS);
  MAP_EDITS[key].edits.splice(index,1);
  if(!MAP_EDITS[key].edits.length)delete MAP_EDITS[key];
  past.push(before);future.length=0;commit();
}
function revertRoom(){
  const key=curKey(),n=MAP_EDITS[key]?.edits.length;
  if(!ready||busy||!n)return;
  if(!confirm("「"+roomName(key)+"」的 "+n+" 項修改全部拿掉，回到原本的樣子嗎？\n（拿掉後按「復原」可以拿回來；按「存檔」才會寫進檔案。）"))return;
  clearTools();selected=null;
  change(key,edits=>{edits.length=0});
}

/* ===== 六、進房間（試走） ===== */
/* 解開＝全城機關都解完、捷徑都開；沒解開＝全新進度 */
function applyProgress(){
  S.castle.zones={};S.quest={};S.lit=[];
  if(!prefs.solved)return;
  const flags=new Set(["gate"]),shorts=new Set(["trunk"]); /* gate＝城門已經開過，不然每次進前庭都重播開門、鏡頭被帶走 */
  for(const zone of Object.values(Castle.zones))for(const r of Object.keys(zone.rooms||{})){
    for(const o of Castle.openings(r)){if(o.need)flags.add(o.need);if(o.short)shorts.add(o.short);if(o.needShort)shorts.add(o.needShort)}
    const d=ZONES.rooms[r];if(!d)continue;
    if(d.solve)flags.add(d.solve);if(d.ambush)flags.add(d.ambush.flag);
    for(const t of d.things||[]){if(t.flag)flags.add(t.flag);if(typeof t.need==="string")flags.add(t.need)}
  }
  for(const zid of Object.keys(Castle.zones)){const w=zoneWorld(zid);w.solved=[...flags];w.short=[...shorts];w.keys=["drop","moon","bell"]}
}
function applyPowers(){
  S.relics={wolf:prefs.powers,mist:prefs.powers,bat:prefs.powers,airJump:prefs.powers};
  refreshAbilityUI();syncGear();
}
async function enter(key,keep,rebuilt){
  if(!ready||busy||!ZONES.rooms[key])return;
  const carried=rebuilt&&ride?.room===key?ride:null;
  if(!rebuilt)ride=null;
  busy=true;render();
  try{
    const old=battleScene.quest,same=old?.key===key;
    if(same)tool?.leaving();else selected=null;
    if(typeof QuestUi!=="undefined"&&QuestUi.open)QuestUi.close();
    applyProgress();FOES.off=!prefs.mobs;applyPowers();
    const built=sig(key);
    Zones.enter(key,"",keep);
    await waitFor(()=>battleScene?.quest&&battleScene.quest!==old&&battleScene.quest.key===key&&battleScene.hero?.body&&!enteringExplore);
    if(carried){battleScene.quest.place(carried.x,carried.y);battleScene.hero.setVelocity(0,0);if(ride===carried)ride=null}
    prefs.room=key;remember();settleHero();
    builtSig=built;shownKey=key;tool?.entered(same);things?.entered(same);
    say(rebuilt?(dirty()?"改好了，還沒存檔。":"跟存檔一樣。"):"進到「"+roomName(key)+"」了。");
  }catch(e){say("進不去這間："+e.message,true)}
  busy=false;listDirty=true;check();render();
  if(tool&&curKey()===key&&sig(key)!==builtSig)rebuild(); /* 進房途中又改了 */
}
/* 人站回原來附近；腳下變成缺口或石台搬走了，遊戲自己的安全落點會把人挪到站得住的地方 */
const reenter=rebuilt=>{
  const h=battleScene?.hero,key=curKey();if(!h||!key)return;
  const to=rebuilt===true&&ride?.room===key?ride:{x:h.x,y:h.body.bottom};
  enter(key,{startX:Math.round(Math.max(30,Math.min((curRoom()?.width||1170)-30,to.x))),startY:Math.round(Math.min(GROUND,to.y)),walked:true},rebuilt===true);
};

/* ===== 七、檢查與畫面標記 ===== */
function check(){
  if(!ready)return;
  if(!castleErrors)castleErrors=MapCheck.castle(Castle.check());
  const all=[...MapCheck.data(MAP_EDITS,{validate:d=>MapEdits.validate(d),report:MapEdits.report,known:k=>!!ZONES.rooms[k]}),...castleErrors];
  for(const key of Object.keys(MAP_EDITS)){
    const room=ZONES.rooms[key];if(!room)continue;
    const now=MapCheck.context(key);
    all.push(...MapCheck.room(now));
    if(MAP_EDITS[key].edits.some(e=>e.kind!=="wall"))all.push(...MapCheck.changed(now,MapCheck.context(key,MapEdits.original(room))));
  }
  const here=curKey(),rank=i=>(i.room===here?0:2)+(i.level==="red"?0:1);
  issues=all.sort((a,b)=>rank(a)-rank(b));
  drawMarks();
}
function clearMarks(){for(const o of marks)if(o.scene)o.destroy();marks=[];markScene=null}
function drawMarks(){
  clearMarks();
  const s=battleScene,key=curKey();
  if(!ready||!s?.sys?.isActive()||!key)return;
  markScene=s;
  const g=s.add.graphics().setDepth(40);marks.push(g);
  const sel=selWall(),sky=0-(curRoom()?.rise||0); /* 往上長的房間：整面牆砌到這裡 */
  if(sel){ /* 選到的牆：金框 */
    const top=Math.max(4+sky,sel.to.top||sky);
    g.lineStyle(3,0xffd76a,1).strokeRect(sel.to.x-MapEdits.WALL.half,top,MapEdits.WALL.half*2,GROUND+4-top);
  }
  const stack=new Map();
  issues.forEach((it,i)=>{
    if(it.room!==key||!Number.isFinite(it.x))return;
    const red=it.level==="red",color=red?0xff4040:0xffc83a,top=Math.max(4+sky,it.top??sky),half=MapEdits.WALL.half+4;
    const b=it.box||{x1:it.x-half,x2:it.x+half,top,bottom:GROUND+4}; /* box＝石台、缺口那一塊；牆是一整條 */
    g.fillStyle(color,.2).fillRect(b.x1,b.top,b.x2-b.x1,b.bottom-b.top);
    g.lineStyle(2,color,.95).strokeRect(b.x1,b.top,b.x2-b.x1,b.bottom-b.top);
    const n=stack.get(it.x)||0;stack.set(it.x,n+1);
    const tag=s.add.text(it.x,it.box?Math.min(524-n*24,b.bottom+14+n*24):Math.max(120,top)+14+n*24,String(i+1),{fontFamily:FLOAT_FONT,fontSize:"16px",fontStyle:"bold",color:"#fff",
      backgroundColor:red?"#b3232f":"#8a6208",padding:{x:7,y:2}}).setOrigin(.5).setDepth(41);
    marks.push(tag);
  });
}

/* ===== 八、存檔與回報 ===== */
async function get(url){
  const res=await fetch(url,{cache:"no-store"}),out=await res.json().catch(()=>({}));
  if(!res.ok||!out.ok)throw Error(out.error||"伺服器沒有回應");
  return out;
}
async function post(url,body){
  const res=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json","X-Map-Token":BOOT.token},body:JSON.stringify(body)});
  const out=await res.json().catch(()=>({}));
  if(!res.ok||!out.ok)throw Error(out.error||"伺服器沒有回應");
  return out;
}
let saving=false;
async function save(checked){
  if(!ready||saving)return;
  const reds=checked===true?0:issues.filter(i=>i.level==="red").length;
  if(reds&&!confirm("還有 "+reds+" 個紅色問題，這樣上線會壞掉。\n要先存起來嗎？（先不要請人上線）"))return;
  saving=true;say("存檔中…");
  const sent=text();
  try{
    rev=(await post("/api/save",{base:rev,data:MAP_EDITS})).rev;saved=sent;keepDraft();
    say(reds?"存好了。還有紅色問題，先不要上線。":"存好了。",!!reds);
  }catch(e){say("沒有存成功："+(e instanceof TypeError?"連不到編輯器，黑色視窗還開著嗎？":e.message)+"（修改還留著，重新整理後可以接回來）",true)}
  saving=false;render();
}
/* ----- 送出這次修改：檢查 → 列出改了哪些房 → 按確認 → 存檔 → 請伺服器收進固定的分支 ----- */
let answer=null;
/* 開一個看得懂的小視窗；回傳按了哪一邊。yes 空的＝只有一顆「好」 */
function ask(title,html,yes,no){
  answer?.(false);
  $$("#me-box-title").textContent=title;$$("#me-box-body").innerHTML=html;
  $$("#me-yes").textContent=yes||"";$$("#me-yes").hidden=!yes;$$("#me-no").textContent=no||"好";
  $$("#me-dialog").hidden=false;
  return new Promise(done=>{answer=ok=>{answer=null;$$("#me-dialog").hidden=true;done(ok)};setTimeout(()=>$$("#me-no").focus(),0)});
}
const describe=(e,key)=>window.MapThings?.describe(e,key)??window.MapDrag.describeEdit(e);
const clearTools=()=>{tool?.clear();things?.clear()};
/* 跟上次送出的比：哪幾間房不一樣 */
function changedRooms(before){
  const one=(data,k)=>data[k]?JSON.stringify(data[k].edits):"";
  return [...new Set([...Object.keys(before),...Object.keys(MAP_EDITS)])].filter(k=>one(before,k)!==one(MAP_EDITS,k)).sort();
}
async function send(){
  if(!ready||busy||saving||answer)return;
  check();render();
  const reds=issues.filter(i=>i.level==="red");
  if(reds.length){
    say("還有紅色問題，修好才能送出。",true);
    await ask("還不能送出",'<p class="bad">有 '+reds.length+' 個紅色問題，上線會壞掉。修好再送：</p><ul>'+
      reds.map(i=>"<li>"+(i.room?esc("【"+roomName(i.room)+"】"):"")+esc(i.text)+"</li>").join("")+"</ul>","","回去修");
    return;
  }
  let before;
  try{before=(await get("/api/submitted")).data}catch(e){say("現在不能送出："+e.message,true);return}
  const rooms=changedRooms(before);
  if(!rooms.length){say("沒有新的修改要送出。");return}
  const yellows=issues.filter(i=>i.level==="yellow"&&rooms.includes(i.room)).length;
  const list=rooms.map(k=>{
    const edits=MAP_EDITS[k]?.edits||[];
    return "<b>"+esc(roomName(k))+"</b><ul>"+(edits.length?edits.map(e=>"<li>"+esc(describe(e,k))+"</li>").join(""):"<li>回到原本的樣子（拿掉之前送出的修改）</li>")+"</ul>";
  }).join("");
  const ok=await ask("要送出這些修改嗎？","<p>改了 "+rooms.length+" 間房：</p>"+list+(yellows?'<p class="warn">另外有 '+yellows+" 個黃色提醒，不擋上線，可以先看一下「檢查」。</p>":"")+
    "<p>送出後還不會馬上上線：跟 Claude 說一聲，測試通過才會上線。</p>","確認送出","先不要");
  if(!ok){say("還沒送出。");return}
  if(dirty())await save(true);
  if(dirty())return; /* 沒存成功，原因已經寫在下面了 */
  try{
    say("送出中…");
    await post("/api/submit",{base:rev});
    say("已送出，跟 Claude 說一聲就會測試並上線。");
    await ask("送出了","<p>已送出，跟 Claude 說一聲就會測試並上線。</p>","","好");
  }catch(e){say("沒有送出："+(e instanceof TypeError?"連不到編輯器，黑色視窗還開著嗎？":e.message),true)}
}
async function report(){
  const input=$$("#me-problem"),line=input.value.trim(),h=battleScene?.hero,room=curKey();
  if(!ready||!h||!room)return;
  if(!line){say("先寫一句哪裡怪。",true);input.focus();return}
  try{
    const x=Math.round(h.x),y=Math.round(h.body.bottom);
    await post("/api/report",{room,x,y,text:line});
    input.value="";input.blur();say("記下了："+roomName(room)+" x="+x+" y="+y+"。");
  }catch(e){say("沒有記成功："+e.message,true)}
}

/* ===== 九、面板 ===== */
const CSS=`
#mapedit{position:fixed;top:0;right:0;bottom:0;width:${WIDTH}px;z-index:60;box-sizing:border-box;display:flex;flex-direction:column;gap:5px;padding:6px 8px;overflow-y:auto;
 color:#efe6cc;font-size:14px;line-height:1.4;border-left:2px solid #8a6d2c;box-shadow:-8px 0 18px #000a;
 background:linear-gradient(180deg,rgba(22,27,46,.93),rgba(9,11,22,.97)),url("assets/hd13/ui-stone.webp") center/300px #12162a}
#mapedit *{box-sizing:border-box}
#mapedit>*{flex:none}
#mapedit [hidden]{display:none!important}
#mapedit h2{margin:0;font-size:18px;letter-spacing:3px}
#mapedit h3{margin:0 0 3px;font-size:13px;letter-spacing:2px;color:#f3d27a;font-family:"Noto Serif TC","PMingLiU",serif;border-bottom:1px solid #c9a22755}
#mapedit section{padding:3px 6px;border:1.5px solid #3a4266;border-radius:4px;background:rgba(5,8,22,.55)}
#mapedit button{min-height:32px!important;margin:2px 1px!important;padding:2px 6px!important;font-size:14px!important;letter-spacing:0!important}
#mapedit button.me-wide{display:block;width:calc(100% - 6px);min-height:36px!important;margin:2px 3px!important;font-size:16px!important}
#mapedit .me-row{display:flex;align-items:center;flex-wrap:wrap;gap:3px 6px}
#mapedit .me-row>button{flex:1 1 0;min-width:0!important}
#mapedit input{width:100%;min-height:30px;margin:0;padding:3px 8px;font-size:14px;user-select:text}
#mapedit input:focus,#me-nudge:focus{outline:2px solid #ffe3a0;outline-offset:1px}
#me-list{max-height:clamp(84px,15dvh,240px);overflow-y:auto;margin-top:3px;border:1px solid #2c3354;background:#070a17}
#me-list b{display:block;position:sticky;top:0;padding:1px 8px;font-size:12px;letter-spacing:2px;color:#f3d27a;background:#141a30}
#mapedit #me-list button{display:block;width:100%;min-height:27px!important;margin:0!important;padding:2px 10px!important;text-align:left;cursor:pointer}
#mapedit #me-list button.here{font-weight:700}
#me-list small{color:#8f9ac4;margin-left:6px}
#me-list i{font-style:normal;color:#ffd76a;margin-left:6px}
#me-walls{max-height:70px;overflow-y:auto}
#me-kept-why ol{margin:3px 0;padding-left:20px}
#me-kept-why{max-height:clamp(96px,22dvh,260px);overflow-y:auto}
#me-changes{max-height:clamp(64px,13dvh,200px);overflow-y:auto}
#me-changes .me-row{flex-wrap:nowrap;border-bottom:1px solid #ffffff12;font-size:12px}
#me-changes .me-row>span{flex:1;min-width:0}
#mapedit #me-changes button,#mapedit #me-issues button{flex:none;min-height:24px!important;margin:1px!important;padding:0 8px!important;font-size:12px!important}
#me-changes em{font-style:normal;color:#ffb8ae}
#me-issues li span{flex:1;min-width:0}
#mapedit #me-walls button{width:calc(100% - 4px);min-height:28px!important;text-align:left}
#me-nudge{margin:2px 0;padding:2px 8px;text-align:center;border:1px dashed #6d5a2a;border-radius:3px;cursor:pointer;color:#b9b6c4}
#me-nudge:focus{color:#fff3cf;background:rgba(214,170,92,.2);border-style:solid}
#me-issues{margin:0;padding:0;list-style:none;max-height:clamp(96px,22dvh,300px);overflow-y:auto}
#me-issues li{display:flex;gap:6px;padding:3px 0;border-bottom:1px solid #ffffff12;cursor:pointer}
#me-issues li em{flex:none;min-width:22px;height:20px;font-style:normal;text-align:center;border-radius:3px;background:#8a6208;color:#fff;font-size:12px;line-height:20px}
#me-issues li.red em{background:#b3232f}
#me-issues li.red span{color:#ffb8ae}
#me-status{min-height:20px;color:#bfe3a8}
#me-dialog{position:fixed;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;background:rgba(2,3,10,.72)}
#me-box{width:min(560px,calc(100vw - 32px));max-height:calc(100dvh - 40px);display:flex;flex-direction:column;gap:8px;padding:14px 16px;border:2px solid #8a6d2c;border-radius:8px;background:#121730;box-shadow:0 12px 40px #000c}
#mapedit #me-box h3{font-size:18px;letter-spacing:2px}
#me-box-body{overflow-y:auto;min-height:0;font-size:15px;line-height:1.6}
#me-box-body b{display:block;margin-top:6px;color:#f3d27a}
#me-box-body ul{margin:2px 0;padding-left:20px}
#me-box-body p{margin:6px 0}
#me-box-body .warn{color:#ffd76a}
#me-box-body .bad{color:#ffb8ae}
#mapedit #me-box button{min-height:40px!important;font-size:16px!important}
#me-where{line-height:1.3}
#me-status.bad{color:#ffb8ae}
#mapedit small.mut{color:#8f9ac4}
#mapedit-open{position:fixed;right:0;top:45%;z-index:60;writing-mode:vertical-rl;margin:0!important;padding:12px 6px!important}
body.mapedit-closed #mapedit,body:not(.mapedit-closed) #mapedit-open{display:none}
body:not(.mapedit-closed) #scr-game{right:${WIDTH}px!important;width:auto!important;
 --stage-h:min(100dvh,calc((100vw - ${WIDTH}px) / 2.06));background:#0a0c1c url("assets/hd13/ui-stone.webp") center/340px}
body:not(.mapedit-closed) #scr-game #phaser-wrap{top:calc((100dvh - var(--stage-h)) * .4)!important;bottom:auto!important;height:var(--stage-h)!important}
`;
const HTML=`
<div class="me-row"><h2 style="flex:1">地圖編輯器</h2><button id="me-close" style="flex:0 0 92px">收起</button></div>
<small class="mut" id="me-where"></small>
<section><h3>選房間</h3><input id="me-search" placeholder="找房間：打中文名或房號" autocomplete="off"><div id="me-list"></div></section>
<section><h3 id="me-title">這一間</h3>
 <button id="me-add" class="primary me-wide">在這裡補牆</button>
 <div id="me-note"><small class="mut"></small></div>
 <div id="me-walls"></div>
 <div id="me-edit" hidden>
  <div id="me-nudge" tabindex="0"></div>
  <div class="me-row"><button id="me-left">◀ 左移</button><button id="me-right">右移 ▶</button><button id="me-delete">刪掉</button></div>
  <div class="me-row"><button id="me-full">整面牆</button><button id="me-part">到某高度</button></div>
  <div class="me-row" id="me-hrow"><button id="me-lower">－ 矮一點</button><button id="me-higher">＋ 高一點</button></div>
 </div>
 <div id="me-terrain"></div>
 <div id="me-things"></div>
 <div id="me-changed" hidden><small class="mut" id="me-changed-title"></small><div id="me-changes"></div><button id="me-reset" class="me-wide">這間回到原樣</button></div>
</section>
<section id="me-kept" hidden><h3>接不回來的草稿</h3><div id="me-kept-why"></div><button id="me-drop-kept" class="me-wide">丟掉這些草稿</button></section>
<div class="me-row"><button id="me-undo">復原</button><button id="me-redo">重做</button><button id="me-save" class="primary">存檔</button></div>
<button id="me-send" class="primary me-wide">送出這次修改</button>
<div id="me-status">遊戲載入中…</div>
<section><h3>檢查</h3><ul id="me-issues"></ul></section>
<section><h3>試走</h3>
 <div class="me-row" id="me-jobs"></div>
 <div class="me-row"><button id="me-solved"></button><button id="me-mobs"></button></div>
 <div class="me-row"><button id="me-powers"></button><button id="me-again">重進這間</button></div>
</section>
<section><h3>這裡有問題</h3><input id="me-problem" maxlength="300" placeholder="一句話寫哪裡怪，例：這裡可以穿牆" autocomplete="off">
 <button id="me-report" class="me-wide">記下這個位置</button></section>
<div id="me-dialog" hidden><div id="me-box" role="dialog" aria-modal="true" aria-labelledby="me-box-title"><h3 id="me-box-title"></h3><div id="me-box-body"></div>
 <div class="me-row"><button id="me-no"></button><button id="me-yes" class="primary"></button></div></div></div>
`;
const esc=v=>String(v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
/* 內容沒變就不重畫：按下去的那一刻按鈕會拿到焦點、觸發 render，整段換掉的話那一下就按空了 */
const put=(el,html)=>{if(el._html!==html){el._html=html;el.innerHTML=html}};

function renderList(){
  if(!ready)return;
  const q=query.trim().toLowerCase(),here=curKey();
  let html="";
  for(const z of Object.values(Castle.zones)){
    const rows=Object.keys(z.rooms).filter(k=>ZONES.rooms[k]&&(!q||(z.name+" "+roomName(k)+" "+k).toLowerCase().includes(q)));
    if(!rows.length)continue;
    html+="<b>"+esc(z.name)+"</b>"+rows.map(k=>'<button data-room="'+esc(k)+'" class="'+(k===here?"here":"")+'">'+esc(roomName(k))+"<small>"+esc(k)+
      (ZONES.rooms[k].arena?"・守衛房":"")+"</small>"+(MAP_EDITS[k]?"<i>✎ 改過</i>":"")+"</button>").join("");
  }
  const list=$$("#me-list");
  put(list,html||"<b>找不到</b>");
  const at=list.querySelector("button.here"); /* 清單停在自己這一間 */
  if(at&&!q)list.scrollTop=at.offsetTop-list.offsetTop-46;
  listDirty=false;
}
function render(){
  if(!panel)return;
  const key=curKey(),room=ready?curRoom():null,wall=ready?selWall():null,off=!ready||busy;
  for(const b of panel.querySelectorAll("button:not(#me-close)"))b.disabled=off;
  if(!ready)return;
  if(listDirty)renderList();
  $$("#me-title").textContent=room?"這一間："+room.name+"（"+key+"）":"這一間";
  $$("#me-add").disabled=off||!room||!!room.arena;
  const edits=MAP_EDITS[key]?.edits||[],unfit=new Map(MapEdits.report.filter(r=>r.room===key&&r.kind==="skipped").map(r=>[r.index,r.reason]));
  const note=room?.arena?"守衛房不能補牆。":wallsOf(key).length?"":"牆會砌在主角面前。";
  $$("#me-note small").textContent=note;$$("#me-note").hidden=!note;
  put($$("#me-walls"),wallsOf(key).map(e=>'<button data-wall="'+esc(e.id)+'" aria-pressed="'+(wall?.id===e.id)+'">牆　x='+e.to.x+"　"+(e.to.top?"高 "+(GROUND-e.to.top):"整面")+"</button>").join(""));
  for(const b of $$("#me-walls").children)b.disabled=off;
  $$("#me-changed").hidden=!edits.length;
  $$("#me-changed-title").textContent="這間改了 "+edits.length+" 項";
  put($$("#me-changes"),edits.map((e,i)=>'<div class="me-row"><span>'+esc(describe(e,key))+(unfit.has(i)?"<em>（沒套上："+esc(unfit.get(i))+"）</em>":"")+
    '</span><button data-revert="'+i+'">還原</button></div>').join(""));
  for(const b of $$("#me-changes").querySelectorAll("button"))b.disabled=off;
  $$("#me-edit").hidden=!wall;
  if(wall){
    $$("#me-nudge").textContent=document.activeElement===$$("#me-nudge")?"← → 搬牆中・按 Esc 回去走路":"點這裡，用 ← → 搬牆";
    $$("#me-full").setAttribute("aria-pressed",!wall.to.top);$$("#me-part").setAttribute("aria-pressed",!!wall.to.top);
    $$("#me-hrow").hidden=!wall.to.top;
  }
  tool?.render();things?.render();
  $$("#me-undo").disabled=off||!past.length;$$("#me-redo").disabled=off||!future.length;
  $$("#me-save").textContent=dirty()?"存檔 ●":"存檔";
  const reds=issues.filter(i=>i.level==="red").length;
  put($$("#me-issues"),issues.length?issues.map((it,i)=>'<li class="'+it.level+'" data-i="'+i+'"><em>'+(i+1)+"</em><span>"+(it.level==="red"?"紅：":"黃：")+
    (it.room&&it.room!==key?"【"+esc(roomName(it.room))+"】":"")+esc(it.text)+"</span>"+
    (it.index>=0?'<button data-clear="'+i+'">清掉這項</button>':it.code==="room"?'<button data-clear="'+i+'">清掉</button>':"")+"</li>").join(""):"<li><span>沒有問題。</span></li>");
  for(const b of $$("#me-issues").querySelectorAll("button"))b.disabled=off;
  $$("#me-issues").dataset.red=reds;
  $$("#me-jobs").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.job===prefs.job));
  const toggle=(id,on,yes,no)=>{const b=$$(id);b.textContent=on?yes:no;b.setAttribute("aria-pressed",on)};
  toggle("#me-solved",prefs.solved,"機關：已解開","機關：沒解開");
  toggle("#me-mobs",prefs.mobs,"怪：有","怪：不出");
  toggle("#me-powers",prefs.powers,"能力：全開","能力：沒有");
}
function panelKey(e){
  const id=e.target.id;
  if(answer){if(e.code==="Escape"){e.preventDefault();answer(false)}return}
  if(id==="me-tnudge"||id==="me-onudge"){
    if((e.metaKey||e.ctrlKey)&&e.code==="KeyZ"){e.preventDefault();(e.shiftKey?redo:undo)()}
    else (id==="me-onudge"?things:tool)?.nudgeKey(e);
    return;
  }
  if(id==="me-nudge"){
    if(e.code==="ArrowLeft"){e.preventDefault();move(-STEP)}
    else if(e.code==="ArrowRight"){e.preventDefault();move(STEP)}
    else if(e.code==="Delete"||e.code==="Backspace"){e.preventDefault();removeWall()}
    else if(e.code==="Escape"||e.code==="Enter"){e.preventDefault();e.target.blur()}
    else if((e.metaKey||e.ctrlKey)&&e.code==="KeyZ"){e.preventDefault();(e.shiftKey?redo:undo)()}
    return;
  }
  if(e.isComposing||e.keyCode===229)return; /* 中文輸入法選字時的 Enter 不算送出 */
  if(e.code==="Escape"){e.preventDefault();e.target.blur();return}
  if(e.code!=="Enter")return;
  if(id==="me-search"){const want=query.trim().toLowerCase(),buttons=[...panel.querySelectorAll("#me-list button")];
    const first=buttons.find(b=>b.dataset.room===want)||buttons[0]; /* 房號打得一模一樣的優先 */
    if(first){e.target.blur();enter(first.dataset.room)}}
  else if(id==="me-problem")report();
}
function selectWall(id){clearTools();selected={room:curKey(),id};drawMarks();render();$$("#me-nudge").focus({preventScroll:true})}
function build(){
  const style=document.createElement("style");style.textContent=CSS;document.head.append(style);
  panel=document.createElement("aside");panel.id="mapedit";panel.innerHTML=HTML;
  const tab=document.createElement("button");tab.id="mapedit-open";tab.textContent="打開編輯器";
  document.body.append(panel,tab);
  document.body.classList.toggle("mapedit-closed",!prefs.open);
  const api={ready:()=>ready,busy:()=>busy,open:()=>prefs.open,prefs,remember,key:curKey,room:curRoom,change,say,render:()=>render(),
    deselectWall:()=>{if(selected){selected=null;drawMarks()}},selectWall,offThings:()=>things?.clear(),offTerrain:()=>tool?.clear()};
  tool=window.MapDrag?.(api);
  tool?.mount($$("#me-terrain"));
  things=window.MapThings?.(api,tool.stage);
  things?.mount($$("#me-things"));
  const toggleOpen=open=>{if(!open)tool?.release();prefs.open=open;remember();document.body.classList.toggle("mapedit-closed",!open);dispatchEvent(new Event("resize"))};
  tab.addEventListener("click",()=>{tab.blur();toggleOpen(true)});
  $$("#me-where").textContent=(BOOT.branch?"分支 "+BOOT.branch:"資料夾 "+BOOT.folder)+"・不會動到平常的存檔";
  $$("#me-where").title="資料夾 "+BOOT.folder;
  $$("#me-jobs").innerHTML=Object.keys(JOBS).map(k=>'<button data-job="'+k+'">'+esc(JOBS[k].name)+"</button>").join("");
  const actions={"me-close":()=>toggleOpen(false),"me-add":addWall,"me-left":()=>move(-STEP),"me-right":()=>move(STEP),"me-full":()=>setFull(true),
    "me-part":()=>{if(!selWall()?.to.top)setFull(false)},"me-lower":()=>grow(-HSTEP),"me-higher":()=>grow(HSTEP),"me-delete":removeWall,
    "me-undo":undo,"me-redo":redo,"me-save":()=>save(),"me-send":send,"me-yes":()=>answer?.(true),"me-no":()=>answer?.(false),"me-again":reenter,"me-report":report,"me-reset":revertRoom,"me-drop-kept":dropKept,
    "me-solved":()=>{prefs.solved=!prefs.solved;remember();reenter()},"me-mobs":()=>{prefs.mobs=!prefs.mobs;remember();reenter()},
    "me-powers":()=>{prefs.powers=!prefs.powers;remember();applyPowers();render()},"me-nudge":()=>{}};
  panel.addEventListener("click",e=>{
    const b=e.target.closest("button"),li=e.target.closest("li[data-i]");
    if(b){
      b.blur(); /* 焦點不留在按鈕上，不然按空白鍵會再按一次 */
      if(b.dataset.room)enter(b.dataset.room);
      else if(b.dataset.wall)selectWall(b.dataset.wall);
      else if(b.dataset.revert)revertItem(curKey(),+b.dataset.revert);
      else if(b.dataset.clear){const it=issues[+b.dataset.clear];
        if(it.index>=0)revertItem(it.room,it.index);
        else for(let n=MAP_EDITS[it.room]?.edits.length;n>0;n--)revertItem(it.room,0)}
      else if(b.dataset.job){prefs.job=b.dataset.job;remember();S.job=prefs.job;applySkillIcons(S.job);refreshChar();reenter()}
      else if(!tool?.click(b.id)&&!things?.click(b))actions[b.id]?.();
    }else if(li){
      const it=issues[+li.dataset.i];
      const pick=()=>{if(it.id){clearTools();selected={room:it.room,id:it.id};if(curRoom()?.rise)tool?.pick({x:it.x,top:GROUND});drawMarks();render()}
        /* 正在搬石台、這間又沒改過怪和東西＝問題是石台造成的：留在搬石台，只把畫面帶過去 */
        else if((it.mob||it.thing)&&!(prefs.drag&&!MAP_EDITS[it.room]?.edits.some(e=>e.kind==="mob"||e.kind==="thing")))things?.pick(it);else tool?.pick(it)};
      if(it.room&&it.room!==curKey())enter(it.room).then(pick);else pick();
    }
  });
  $$("#me-search").addEventListener("input",e=>{query=e.target.value;renderList()});
  panel.addEventListener("focusin",()=>{if(ready){resetBattleInput();resetSceneKeys()}render()});
  panel.addEventListener("focusout",()=>setTimeout(render,0));
  addEventListener("beforeunload",e=>{if(dirty()){e.preventDefault();e.returnValue=""}});
  render();
}

/* 換了資料夾、或 map-edits.js 被還原：上次送出過的房間在這裡是空的，直接送出會把它們變回原樣。開啟時先提醒，可以載回 */
async function offerSubmitted(){
  let before;
  try{before=(await get("/api/submitted?quiet")).data}catch(e){return}
  const lost=Object.keys(before).filter(k=>before[k]?.edits?.length&&!MAP_EDITS[k]);
  if(!lost.length)return;
  const ok=await ask("上次送出的修改不在這裡","<p>下面 "+lost.length+" 間房上次送出過修改，現在這份地圖裡沒有（可能換了資料夾，或檔案被還原了）。"+
    "<span class=\"warn\">直接送出的話，這幾間會變回原本的樣子。</span></p><ul>"+lost.map(k=>"<li>"+esc(roomName(k))+"（"+before[k].edits.length+" 項）</li>").join("")+"</ul>",
    "載回上次的修改","先不要");
  if(!ok){say("沒有載回。送出時這幾間會變回原本的樣子。");return}
  past.push(JSON.stringify(MAP_EDITS));future.length=0;
  for(const k of lost)if(!MAP_EDITS[k])MAP_EDITS[k]=before[k];
  commit();say("載回來了。看過沒問題就按「存檔」。");
}

/* ===== 十、開機：跳過主選單，直接站進上次那間 ===== */
async function start(){
  build();
  try{
    await waitFor(()=>typeof preloadState!=="undefined"&&preloadState.done,180000);
    Castle.gateStatus=()=>({open:true,reason:""}); /* 編輯器裡每一區都開 */
    TRIAL.on=false;AIR_JUMP.trial=false;
    Intro.due=()=>false;
    if(typeof Lore!=="undefined")Lore.show=()=>{}; /* 知識卡不要擋住畫面 */
    FOES.off=!prefs.mobs;
    await showSelect();S.tutorialDone=true;S.cls="112";
    pickJob(JOBS[prefs.job]?prefs.job:"builder");startGame();
    await waitFor(()=>battleScene?.quest?.key&&battleScene.hero?.body&&!enteringExplore);
    ready=true;saved=text();
    await enter(ZONES.rooms[prefs.room]?prefs.room:"court");
    if(takeDraft())say("接回上次沒存的修改了。看過沒問題就按「存檔」。");
    else say(MapEdits.report.length?"有項目要再看一次，請看「檢查」。":"走到有問題的地方，按「在這裡補牆」。");
    setInterval(tick,250);
    offerSubmitted();
  }catch(e){console.error(e);say("遊戲沒有開成功："+e.message+"。請重新整理。",true)}
}
/* 走到別間、換場景時面板跟著換；「不出怪」時把新出現的怪收掉 */
function tick(){
  if(!ready||busy)return;
  const s=battleScene;if(!s?.sys?.isActive())return;
  if(!prefs.mobs&&s.mobs)for(const m of s.mobs.getChildren())if(!m.getData("dead"))m.setData("dead",true);
  const key=curKey();
  if(key&&key!==shownKey){shownKey=key;prefs.room=key;remember();selected=null;builtSig=sig(key);tool?.entered(false);things?.entered(false);listDirty=true;check();render()}
  else if(marks.length&&!marks[0].scene)drawMarks();
}
/* 這支排在最前面，所以這個 load 會比遊戲的先跑：不讓它去讀試算表（編輯器不連外面） */
addEventListener("load",()=>{Gates.refresh=()=>Promise.resolve();Gates.closed=()=>"";start()},{once:true});
})();
