"use strict";
/* v72 城門探索關卡（其他房間日後照這個樣板做）：守門人給線索 → 沿路看四樣東西 → 石像守衛出題 → 必須對戰 → 打贏才點亮與領獎。
   場景由 game.js 的 BattleScene（mode "quest"）建立，這裡管流程、對白、出題與守衛的招式。
   關卡裡只用城堡的說法；課本名詞只在打贏後的結算面板出現。 */
const QUEST={room:"pro-01",width:2330,gate:1160,startX:170,exit:90,keeper:285,statue:1745,plinth:84,
  /* 站立的石板：前兩塊放機關，後兩塊是戰場的浮台 */
  platforms:[{x1:590,x2:750,top:GROUND_Y-115},{x1:980,x2:1140,top:GROUND_Y-115},{x1:1230,x2:1400,top:GROUND_Y-115},{x1:2090,x2:2260,top:GROUND_Y-115}],
  candles:[2180,1320],braziers:[1455,2035],brazierY:176};
const QUEST_PROPS=[
  {id:"clock",name:"自鳴鐘",x:470,base:GROUND_Y+4,h:196,say:"噹——噹——路斷了，它靠裡頭的發條還是準時報時。",note:"自鳴鐘：靠自己就會響"},
  {id:"mirror",name:"傳訊水鏡",x:670,base:GROUND_Y-113,h:176,say:"平常會映出遠方港口的天氣，現在路斷了，只剩一片灰霧。",note:"傳訊水鏡：得問遠方才看得到"},
  {id:"lamp",name:"石油燈",x:865,base:GROUND_Y+4,h:168,say:"火石和燈油都在燈裡，一擦就亮，不必等外面送什麼來。",note:"石油燈：靠自己就能亮"},
  {id:"dovecote",name:"信鴿架",x:1060,base:GROUND_Y-113,h:150,say:"鴿子飛不出迷霧，帶不回別城的最新消息，只能空手飛回來。",note:"信鴿架：得靠遠方回信"}];
const QUEST_ITEMS=[
  {id:"hourglass",name:"沙漏",far:false,why:"沙子就在玻璃瓶裡，倒過來就能計時，哪需要去問遠方？"},
  {id:"abacus",name:"口袋算盤",far:false,why:"算珠就在你指尖，自己撥一撥就算出來了，不必問遠方！"},
  {id:"notebook",name:"隨身筆記本",far:false,why:"字早就寫在你自己的本子裡，關上城門照樣翻得開，不必問遠方！"},
  {id:"album",name:"紙本相簿",far:false,why:"照片都貼在紙頁上了，關上門也能隨時翻看，哪需要問遠方？"},
  {id:"market",name:"他城今日菜價",far:true,why:"城外市場的行情天天在變，關在屋裡光靠猜可算不出來，得問遠方！"},
  {id:"friend",name:"別城朋友剛說的話",far:true,why:"朋友人在別城，沒人把話送過來，你手邊怎麼會知道他剛說了什麼？"},
  {id:"ship",name:"商船現在開到哪了",far:true,why:"海上的船一直在動，沒從遠方回報位置，靠自己哪知道它到哪了？"},
  {id:"notice",name:"遠方王都的最新告示",far:true,why:"那是王都剛貼出的新消息，信路沒通之前，城裡根本收不到，得問遠方！"}];
const QUEST_TALK={
  keeper:"老守門人",statue:"石像守衛",
  hello:["停步，年輕人！斷線之夜過後，通往遠方驛站的信路全斷了。","奇怪的是，城門裡有些東西照常運轉，有些卻整個停擺了。","先沿路敲敲看那四樣東西，記住哪些還會動，再去城門前找石像守衛吧。"],
  left:n=>"還差 "+n+" 樣沒看呢，沿路往右走，高台上的東西也別漏掉！",
  done:"看明白了吧？鬧鐘不用問人就會響；明天會不會下雨，你得問遠方的人。去城門前找石像守衛吧！",
  hint:"別急！想想看：如果把城門關起來、斷掉跟外面的往來，這東西手邊還能照常工作嗎？",
  early:"城門前的四樣東西還沒查完吧？先摸清楚再來接受我的考驗。",
  ask:"想過城門？說得出哪些事得向遠方打聽，我才讓你試試我的拳頭！",
  rule:"把每件信物分到對應的火盆",
  pass:"好眼力！既然分得清裡外，就接下我這雙石拳吧！",
  lost:"不敵城門守衛…已通過的考驗會保留，這次守衛的體力變弱了，再來一次！",
  help:"老守門人會在途中拋進愛心幫你！"};
/* 守衛的三招。每個數字是［第一階段, 半血後］；時間是毫秒。躲法都只要走開或跳一次。 */
/* 每個人都要打贏才過關，所以守衛的血量依職業的輸出調整、對血少的職業下手輕一點，讓三職花的力氣差不多 */
const QUEST_BOSS={hp:{builder:2000,mechanic:1650,appraiser:800},soft:{mechanic:.9,appraiser:.65},weaken:.15,weakest:.55,height:230,left:1400,right:2040,
  gap:[850,550],roar:800,mercy:300,heart:40,
  dive:{wind:[900,800],lock:350,fall:150,half:78,dmg:16,open:[1300,1150],top:185},
  charge:{wind:[950,850],speed:[780,920],high:72,dmg:18,open:[2200,2000],run:200},
  slam:{wind:[900,800],near:85,dmg:14,open:[1400,1200],waveHigh:44,wave:[340,410]}};
const QUEST_ART="assets/hd72/";
const questImg=id=>QUEST_ART+id+".webp";

function questLeft(){return QUEST_PROPS.filter(p=>!S.quest.found.includes(p.id)).length}
/* 出題：兩類各 n 件（平常 2 件，連錯三次起 1 件），盡量不和上一題重複 */
function dealQuest(fails=0,last=[]){
  const n=fails>=3?1:2,pick=far=>bossShuffle(QUEST_ITEMS.filter(i=>i.far===far)).sort((a,b)=>last.includes(a.id)-last.includes(b.id)).slice(0,n);
  return bossShuffle([...pick(false),...pick(true)]);
}
function questBossHp(lose){return Math.round((QUEST_BOSS.hp[S.job]||QUEST_BOSS.hp.builder)*Math.max(QUEST_BOSS.weakest,1-QUEST_BOSS.weaken*lose))}
/* 場景、樣式或引擎少一樣（舊快取、沒網路）就退回原本的教材頁 */
function canStartQuest(){return !!phaserGame&&!!BattleScene&&typeof QuestRoom!=="undefined"&&!!$("questUi")&&
  getComputedStyle(document.documentElement).getPropertyValue("--quest-css").trim()==="72"}
function startQuest(){
  if(!canStartQuest()){openLesson(QUEST.room);return}
  if(battleScene?.mode==="explore"&&battleScene.hero?.active)S.posX=Math.round(battleScene.hero.x);
  Gates.enter(QUEST.room);save();resetBattleInput();
  battleActive=true;bossArenaOn=false;currentRoom=null;
  $("battleResult").textContent="";$("courseMsg").textContent="";setMsg("");
  showScreen("scr-game");$("topbar").classList.add("hidden");setBg("battle");playSfx("door");
  phaserGame.scene.start("Explore",sceneData("quest"));
  requestAnimationFrame(()=>refreshScale());
}
function leaveQuest(extra={}){
  QuestUi.close();resetBattleInput();
  phaserGame.scene.start("Explore",{...sceneData("explore"),...extra});
}

/* ===== 對話框、試煉盤、結算：蓋在遊戲畫面下半部，開著時角色不動 ===== */
const QUEST_ICON={
  self:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1.500 4 6 5.600 6 11.200A6 6 0 0 1 12 21a6 6 0 0 1-6-7.800c.4-2 1.700-3 2.200-4.800 1.300.7 1.900 1.700 2 3C11.800 9.200 12.600 5.800 12 2Z" fill="currentColor"/></svg>',
  far:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.500 6.500c4.500-.6 7.300 1 9.300 4 1.200-1.900 2.900-2.900 5-2.800 1.300.1 2.200.8 2.700 1.900l2.500.9-2.300 1.300c-.5 4.200-3.500 6.700-7.700 6.700H5.500l3.700-2.700C5.300 14.700 3 11.600 2.500 6.500Z" fill="currentColor"/></svg>'};
const QuestUi={
  mode:"",lock:0,state:null,
  get open(){return !!this.mode},
  root(){return $("questUi")},
  show(mode,html){
    const root=this.root();
    if(!this.mode){resetBattleInput();resetSceneKeys()}
    this.mode=mode;this.lock=performance.now()+260; /* 打開的那一下按鍵不可以順便翻頁 */
    root.className="quest-ui q-"+mode;root.innerHTML=html;root.hidden=false;
    $("scr-game").classList.add("quest-talk")},
  close(){
    const root=this.root();if(!root||!this.mode)return;
    this.mode="";this.state=null;root.hidden=true;root.innerHTML="";
    $("scr-game").classList.remove("quest-talk")},
  /* who＝keeper、statue，或四樣東西其中一樣 */
  say(who,lines,done){
    const prop=QUEST_PROPS.find(p=>p.id===who);
    this.show("say",`<div class="q-box" role="dialog" aria-label="對話"><img class="q-face" src="${questImg(prop?who:"face-"+who)}" alt="" onerror="this.remove()"><div class="q-line"><b>${prop?prop.name:QUEST_TALK[who]}</b><p id="questLine" role="status"></p></div><button type="button" class="q-next">繼續</button></div>`);
    this.state={lines:[].concat(lines),i:0,done};
    this.root().firstChild.addEventListener("click",()=>this.next());
    this.line()},
  line(){const s=this.state;$("questLine").textContent=s.lines[s.i]},
  next(){
    if(this.mode!=="say"||performance.now()<this.lock)return;
    const s=this.state;
    if(++s.i<s.lines.length){this.lock=performance.now()+140;this.line();return}
    this.close();s.done?.()},
  /* 試煉盤：每件信物兩顆大鈕，全部選好才能送出 */
  quiz(items,{pick,submit,leave}){
    this.show("quiz",`<div class="q-box" role="dialog" aria-label="守衛的考驗"><p class="q-rule">${QUEST_TALK.rule}</p>
     <ul class="q-items">${items.map((it,i)=>`<li data-i="${i}"><img src="${questImg("item-"+it.id)}" alt=""><b>${it.name}</b>
      <button type="button" data-far="0" aria-pressed="false">${QUEST_ICON.self}自己就行</button><button type="button" data-far="1" aria-pressed="false">${QUEST_ICON.far}要問遠方</button></li>`).join("")}</ul>
     <ul class="q-notes" hidden>${QUEST_PROPS.map(p=>`<li>${p.note}</li>`).join("")}</ul>
     <div class="q-foot"><button type="button" class="q-back">先離開</button><button type="button" class="q-note" aria-pressed="false">看線索</button><button type="button" class="q-submit primary" disabled>請守衛判定</button></div></div>`);
    this.state={items,picks:Array(items.length).fill(null),at:0,pick,submit,leave};
    const box=this.root().firstChild;
    box.addEventListener("click",e=>{
      const b=e.target.closest("button");if(!b||performance.now()<this.lock)return;b.blur();
      if(b.dataset.far)this.choose(+b.closest("li").dataset.i,b.dataset.far==="1");
      else if(b.classList.contains("q-note"))this.notes();
      else if(b.classList.contains("q-submit"))this.submit();
      else{this.close();leave()}});
    this.mark()},
  mark(){
    const s=this.state,root=this.root();
    root.querySelectorAll(".q-items li").forEach((li,i)=>{
      li.classList.toggle("is-at",i===s.at&&isDesktop());
      li.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(s.picks[i]===(b.dataset.far==="1"))))});
    root.querySelector(".q-submit").disabled=s.picks.includes(null)},
  choose(i,far){
    const s=this.state,next=s.picks.findIndex((p,k)=>p===null&&k!==i);
    s.picks[i]=far;s.at=next<0?i:next;this.mark();s.pick(s.picks)},
  notes(){
    const root=this.root(),b=root.querySelector(".q-note"),on=b.getAttribute("aria-pressed")!=="true";
    b.setAttribute("aria-pressed",String(on));b.textContent=on?"回到考驗":"看線索";
    root.querySelector(".q-items").hidden=on;root.querySelector(".q-notes").hidden=!on},
  submit(){const s=this.state;if(s.picks.includes(null))return;s.submit(s.picks)},
  /* 標題＋內容＋按鈕：答錯說明、平靜模式、倒下、結算共用。第一顆按鈕可以用 Enter 按。 */
  card(title,body,buttons,kind=""){
    this.show("card",`<div class="q-box ${kind}" role="dialog" aria-label="${title}"><h2>${title}</h2>${body}<div class="q-foot"></div></div>`);
    const foot=this.root().querySelector(".q-foot");
    buttons.forEach(([label,run],i)=>{
      const b=document.createElement("button");b.type="button";b.textContent=label;if(!i)b.className="primary";
      b.addEventListener("click",()=>{if(performance.now()<this.lock)return;b.blur();this.close();run?.()});foot.append(b)})},
  key(e){
    if(!this.open||overlayOpen()||$("scr-game").classList.contains("hidden")||e.ctrlKey||e.metaKey||e.altKey)return;
    const acts=KeyInput.actionsFor(e.code),ok=/^(Enter|NumpadEnter|Space)$/.test(e.code),is=(a,...codes)=>acts.includes(a)||codes.includes(e.code);
    const eat=()=>{e.preventDefault();e.stopImmediatePropagation()};
    if(e.code==="Escape"){if(this.mode==="quiz"&&!e.repeat){eat();const s=this.state;this.close();s.leave()}return}
    if(e.code==="Tab")return;
    if(this.mode==="say"){if(ok||is("attack")||is("door")||is("jump")){eat();if(!e.repeat)this.next()}return}
    if(this.mode==="card"){if(ok&&document.activeElement?.closest?.("#questUi")==null){eat();if(!e.repeat)this.root().querySelector(".primary").click()}return}
    /* 正在看線索：不可以動到後面的答案，按確定就回考驗 */
    if(!this.root().querySelector(".q-notes").hidden){if(ok||is("left","ArrowLeft")||is("right","ArrowRight")||/^Arrow/.test(e.code)){eat();if(ok&&!e.repeat)this.notes()}return}
    const s=this.state,n=s.items.length;
    if(is("left","ArrowLeft")||is("right","ArrowRight")){eat();if(!e.repeat)this.choose(s.at,!is("left","ArrowLeft"))}
    else if(e.code==="ArrowUp"||e.code==="ArrowDown"||e.code==="KeyW"||is("down")){eat();s.at=(s.at+(e.code==="ArrowUp"||e.code==="KeyW"?n-1:1))%n;this.mark()}
    else if(ok){eat();if(!e.repeat&&performance.now()>=this.lock)this.submit()}},
  bar(hp,max){
    const el=$("questBar");if(!el)return;
    el.hidden=hp===null;if(hp===null)return;
    el.setAttribute("aria-valuenow",String(Math.ceil(hp/max*100)));el.querySelector("i").style.width=Math.max(0,hp/max*100)+"%"}
};
addEventListener("keydown",e=>QuestUi.key(e),true);

/* ===== 場景 ===== */
const QUEST_SCENE={
  buildQuestZone(){
    this.shardPickups=null;this.demoSigns=[];this.bridgeBarrier=null;this.bridgeSign=null;this.platformZone=null;this.nearDoor=null;
    this.fenceZone=this.add.zone(DEMO.fenceX,GROUND_Y-DEMO.fenceH/2,36,DEMO.fenceH); /* 在場外，只供既有位移判定讀取 */
    this.physics.add.existing(this.fenceZone,true);
    this.ledges=QUEST.platforms;this.balconyZones=[];
    this.arenaPlatforms=QUEST.platforms.map(p=>{
      const w=p.x2-p.x1,cx=(p.x1+p.x2)/2;
      softShadow(this,cx,p.top+36,w*1.1,22,.55);
      for(const x of [p.x1+26,p.x2-26])stoneCorbel(this,x,p.top+28);
      stoneSlab(this,p.x1,p.top,w,22);
      const zone=this.add.zone(cx,p.top+11,w,22);
      this.physics.add.existing(zone,true);
      return zone;
    });
  }
};
class QuestRoom{
  constructor(scene){
    const s=this.s=scene,q=S.quest;
    this.phase="explore";this.fails=0;this.last=[];this.act=null;this.waves=[];this.second=false;this.fires=[0,0];this.busy=false;
    this.boss=s.boss;
    this.back=s.add.graphics().setDepth(4.4);this.fx=s.add.graphics().setDepth(8.6);this.top=s.add.graphics().setDepth(11.5);
    this.warn=s.add.text(0,0,"",{fontFamily:FLOAT_FONT,fontSize:"27px",fontStyle:"bold",color:"#fff2c4",stroke:"#7a0f1c",strokeThickness:5,padding:{top:3,bottom:2}}).setOrigin(.5).setDepth(13).setVisible(false);
    this.buildRoom();this.buildStatue();
    this.arrow=s.add.text(1112,250,"➤",{fontFamily:FLOAT_FONT,fontSize:"54px",color:"#ffdf6b",stroke:"#3d2410",strokeThickness:6}).setOrigin(.5).setScrollFactor(0).setDepth(40).setVisible(false);
    s.events.once("shutdown",()=>{QuestUi.close();QuestUi.bar(null);$("scr-game").classList.remove("quest-fight");
      for(const k of Object.keys(QUEST_TEX))s.dropTexture(k)});
    if(q.pass)this.wake();
    this.tip();
  }
  get fighting(){return this.phase==="fight"}
  get locked(){return QuestUi.open||this.busy||this.phase==="intro"||this.phase==="won"}
  later(ms,run){this.s.time.delayedCall(ms,()=>{if(this.s.quest===this)run()})}
  pic(key,x,base,h,depth){
    const s=this.s;if(!s.textures.exists(key))return null;
    const im=s.add.image(x,base,key).setOrigin(.5,1).setDepth(depth);s.hdFit(im,h);return im}
  glow(x,y,color,scale,depth){return this.s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(color).setScale(scale).setDepth(depth)}
  plate(x,y,text){return this.s.add.text(x,y,text,{fontFamily:FLOAT_FONT,fontSize:"19px",fontStyle:"bold",color:"#fff4d6",stroke:"#120a1c",strokeThickness:5,padding:{top:2,bottom:2}}).setOrigin(.5).setDepth(9.2)}
  buildRoom(){
    const s=this.s,q=S.quest;
    s.bgFore?.setAlpha(.16);
    /* 出口：回長廊的門 */
    if(s.textures.exists("door"))s.add.image(QUEST.exit,GROUND_Y+8,"door").setOrigin(.5,1).setDepth(6).setDisplaySize(Math.round(214*s.textures.get("door").get().width/s.textures.get("door").get().height),214);
    this.plate(QUEST.exit,GROUND_Y-222,"返回長廊");
    this.keeper=this.pic("quest-keeper",QUEST.keeper,GROUND_Y+5,172,8.4);
    s.add.ellipse(QUEST.keeper,GROUND_Y+6,78,12,0x000000,.42).setDepth(3);
    this.keeperGlow=this.glow(QUEST.keeper,GROUND_Y-46,0xffb24a,2.6,8.5).setAlpha(.5);
    this.plate(QUEST.keeper,GROUND_Y-192,QUEST_TALK.keeper);
    this.mark=s.add.text(QUEST.keeper,GROUND_Y-226,"！",{fontFamily:FLOAT_FONT,fontSize:"34px",fontStyle:"bold",color:"#ffdf6b",stroke:"#3d2410",strokeThickness:6}).setOrigin(.5).setDepth(9.2).setVisible(!q.talk);
    this.props=QUEST_PROPS.map(p=>{
      const im=this.pic("quest-"+p.id,p.x,p.base,p.h,7.4)||s.add.image(p.x,p.base,"dress-glow").setOrigin(.5,1).setDepth(7.4).setDisplaySize(90,p.h);
      const o={...p,im,glow:this.glow(p.x,p.base-p.h*.55,0xffe2a0,2.6,7.2),plate:this.plate(p.x,p.base-p.h-(p.id==="dovecote"?42:16),p.name),angle:0};
      s.add.ellipse(p.x,p.base+2,im.displayWidth*.8,10,0x000000,.4).setDepth(6.4);
      im.setData({on:!q.found.includes(p.id),prop:p.id});s.candles.push(im); /* 沿用燭台的命中判定：揮武器敲得到 */
      if(p.id==="lamp")im.setTint(0x6d7490); /* 還沒點亮 */
      if(p.id==="dovecote")this.dove=this.pic("quest-dove",p.x-6,p.base-p.h+8,35,7.5);
      if(q.found.includes(p.id))this.settle(o);
      return o});
    /* 城門廣場：大門、兩座吊火盆、石像底座 */
    this.gate=this.pic("quest-gate",QUEST.statue,GROUND_Y+6,452,4);this.gate?.setTint(0x9aa2d8);
    this.gateGlow=this.glow(QUEST.statue,GROUND_Y-170,0xffd98a,9,4.2).setAlpha(0);
    this.plinth=this.pic("quest-plinth",QUEST.statue,GROUND_Y+6,QUEST.plinth+6,6.6);
    if(!this.plinth){this.plinth=s.add.graphics().setDepth(6.6);this.plinth.fillStyle(0x3b4060,1).fillRect(QUEST.statue-110,GROUND_Y-QUEST.plinth,220,QUEST.plinth+4).fillStyle(0x6c7398,1).fillRect(QUEST.statue-122,GROUND_Y-QUEST.plinth,244,12)}
    else this.plinth.setDisplaySize(262,QUEST.plinth+12);
    this.bowls=QUEST.braziers.map((x,i)=>{
      const im=this.pic("quest-brazier",x,QUEST.brazierY+84,200,5.4);
      return {x,im,glow:this.glow(x,QUEST.brazierY,i?0x7fc4ff:0xffb24a,4,5.5).setAlpha(.12)}});
  }
  /* ---------- 石像 ---------- */
  buildStatue(){
    const s=this.s,b=this.boss,k=QUEST_BOSS.height/s.textures.get("enemy-gargoyle").get().height;
    b.anims.stop();b.setTexture("enemy-gargoyle").setOrigin(.5,.5);this.k=k;
    b.body.setSize(112/k,184/k,false).setOffset((b.frame.width-112/k)/2,(b.frame.height-184/k)/2+10/k);
    b.body.setAllowGravity(false);b.setData({hp:questBossHp(0),dead:false});
    this.eye=this.glow(0,0,0xffb24a,.9,9.3).setVisible(false);
    this.perch();
  }
  get floorY(){return GROUND_Y+4-QUEST_BOSS.height/2}
  perch(){
    const b=this.boss;this.s.tweens.killTweensOf(b);
    b.setPosition(QUEST.statue,this.floorY-QUEST.plinth).setScale(this.k).setAngle(0).setFlipX(false).setAlpha(1).setVisible(true).setDepth(7).setVelocity(0,0);
    b.body.enable=false;b.setTint(S.quest.pass?0xffffff:0x8d95ac);this.eye.setVisible(!!S.quest.pass);this.placeEye();
    this.s.bossShadow.setVisible(false);
  }
  wake(){this.boss.clearTint();this.eye.setVisible(true);this.placeEye()}
  placeEye(){
    const b=this.boss,f=b.flipX?1:-1,a=b.rotation,x=f*70*(b.scaleX/this.k),y=-42*(b.scaleY/this.k);
    this.eye.setPosition(b.x+x*Math.cos(a)-y*Math.sin(a),b.y+x*Math.sin(a)+y*Math.cos(a)).setDepth(b.depth+.3)}
  /* ---------- 互動 ---------- */
  points(){return [{id:"exit",x:QUEST.exit},{id:"keeper",x:QUEST.keeper},...this.props.map(p=>({id:p.id,x:p.x,base:p.base})),{id:"statue",x:QUEST.statue,wide:150}]}
  near(){
    const h=this.s.hero;
    if(this.phase!=="explore"||this.locked||this.s.dead||!h)return null;
    const gap=p=>Math.abs(p.x-h.x),ok=p=>gap(p)<=(p.wide||78)&&(!p.base||p.base>GROUND_Y||h.body.bottom<=p.base+14);
    return this.points().filter(ok).sort((a,b)=>gap(a)-gap(b))[0]||null}
  label(p){
    if(p.id==="exit")return "返回長廊";
    if(p.id==="keeper")return "和守門人說話";
    if(p.id==="statue")return S.quest.pass?"迎戰城門守衛":"和石像守衛說話";
    const o=this.props.find(x=>x.id===p.id);return (S.quest.found.includes(p.id)?"再看一次「":"檢查「")+o.name+"」"}
  use(p){
    const q=S.quest;
    if(p.id==="exit"){leaveQuest();return}
    if(p.id==="keeper"){
      if(!q.talk)QuestUi.say("keeper",QUEST_TALK.hello,()=>{q.talk=true;save();this.mark.setVisible(false);this.tip()});
      else QuestUi.say("keeper",questLeft()?QUEST_TALK.left(questLeft()):QUEST_TALK.done);
      return}
    if(p.id==="statue"){this.meetStatue();return}
    this.look(p.id)}
  /* 看一樣東西：走近按互動，或揮武器敲一下 */
  look(id){
    const s=this.s,q=S.quest,p=this.props.find(x=>x.id===id),first=!q.found.includes(id);
    if(!p||this.phase!=="explore"||this.locked)return;
    this.busy=true;p.im.setData("on",false);
    this.play(p);
    if(first){q.found.push(id);const note="城門・"+p.note;if(!S.clues.includes(note))S.clues.push(note);save();renderClues()}
    s.floatText(p.x,p.base<GROUND_Y?p.base+54:p.base-p.h-44,first?"線索 "+q.found.length+" / "+QUEST_PROPS.length:p.name,"#ffe694",24,false,"rgba(10,12,28,.88)");
    this.later(id==="dovecote"?1150:750,()=>{
      this.busy=false;this.settle(p);
      QuestUi.say(id,p.say,()=>{this.tip();if(first&&!questLeft())QuestUi.say("keeper",QUEST_TALK.done,()=>this.tip())})});
  }
  play(p){
    const s=this.s,y=p.base-p.h*.6;
    if(p.id==="clock"){
      s.tweens.add({targets:p.im,angle:{from:-3.2,to:3.2},duration:150,yoyo:true,repeat:2,ease:"Sine.InOut",onComplete:()=>p.im.setAngle(0)});
      for(const i of [0,1])this.later(i*380,()=>{playSfx("reveal");s.fxRing(p.x,p.base-p.h*.78,0xffdf6b,1.2);
        for(const d of [-1,1]){const t=s.add.text(p.x+d*26,p.base-p.h*.8,"♪",{fontSize:"30px",color:"#ffe27a",stroke:"#3d2410",strokeThickness:4}).setOrigin(.5).setDepth(12);
          s.tweens.add({targets:t,x:t.x+d*46,y:t.y-60,alpha:0,duration:900,ease:"Quad.Out",onComplete:()=>t.destroy()})}});
    }else if(p.id==="mirror"){
      playSfx("dash");s.fxRing(p.x,y,0x9fc4ff,1.1);
      this.later(180,()=>{for(const d of [-24,0,24])s.fxSmoke(p.x+d,y+10,.9)});
      const t=s.add.text(p.x,y-20,"？",{fontFamily:FLOAT_FONT,fontSize:"40px",fontStyle:"bold",color:"#dfe6f5",stroke:"#1c2440",strokeThickness:6}).setOrigin(.5).setDepth(12);
      s.tweens.add({targets:t,y:t.y-56,alpha:0,delay:260,duration:900,onComplete:()=>t.destroy()});
    }else if(p.id==="lamp"){
      playSfx("hit",{light:true});s.fxSpark(p.x,p.base-p.h*.74,1.2,0xffe27a);
      this.later(260,()=>{playSfx("heal");s.fxBurst(p.x,p.base-p.h*.74,{n:14,dir:-Math.PI/2,spread:2.2,speed:[30,150],grav:-60,colors:[0xffe27a,0xffb24a,0xffffff],ttl:[380,760]});p.im.clearTint();p.lit=true});
    }else{
      playSfx("jump",{air:true});
      const d=this.dove;if(!d)return;
      const x=d.x,y0=d.y,k=d.getData("baseScale");s.tweens.killTweensOf(d);d.setPosition(x,y0).setAlpha(1).setFlipX(false);
      /* 撲翅飛進霧裡，又空手折回來 */
      s.tweens.add({targets:d,scaleY:{from:k*.72,to:k*1.18},duration:75,yoyo:true,repeat:6,onComplete:()=>d.setScale(k)});
      s.tweens.add({targets:d,x:x+190,y:y0-62,angle:-12,alpha:.2,duration:480,ease:"Quad.Out",yoyo:true,hold:120,
        onYoyo:()=>{s.fxSmoke(d.x,d.y-14,.9);d.setFlipX(true)},onComplete:()=>{d.setPosition(x,y0).setAngle(0).setAlpha(1).setFlipX(false);s.fxDust(x,y0,.6,.4)}});
    }}
  /* 看過的樣子 */
  settle(p){p.plate.setText("✓ "+p.name).setColor("#ffdf6b");p.glow.setVisible(p.id==="lamp");if(p.id==="lamp"){p.im.clearTint();p.lit=true;p.glow.setTint(0xffb24a).setScale(4.6).setPosition(p.x,p.base-p.h*.74)}}
  tip(){
    const q=S.quest,n=questLeft(),talk=isDesktop()?"按 "+KeyInput.first("door"):"點按鈕";
    if(this.phase!=="explore")return;
    showTip($("tutorialMsg"),!q.talk&&n===QUEST_PROPS.length?"往右走，靠近老守門人後"+talk+"說話。":n?"沿路還有 "+n+" 樣東西沒看：靠近後"+talk+"，或揮武器敲一下。":
      q.pass?(S.calmMode?"考驗已通過。關閉平靜模式就能迎戰守衛。":"考驗已通過，到城門前迎戰守衛！"):"四樣都看過了，到城門前找石像守衛。",true)}
  goal(){
    if(this.phase==="explore")return S.quest.pass?"目標：迎戰城門守衛":questLeft()?"目標：查看四樣東西（"+S.quest.found.length+"/4）":"目標：接受石像守衛的考驗";
    return this.phase==="won"?"城門點亮！":"目標：擊敗城門守衛"}
  /* ---------- 出題 ---------- */
  meetStatue(){
    if(questLeft()){QuestUi.say("statue",QUEST_TALK.early,()=>this.tip());return}
    if(S.quest.pass){this.ready();return}
    this.look1745();this.wake();playSfx("reveal");
    QuestUi.say("statue",QUEST_TALK.ask,()=>this.ask())}
  /* 鏡頭對準石像與兩座火盆 */
  look1745(on=true){
    const s=this.s,cam=s.cameras.main;
    if(on){cam.stopFollow();cam.pan(QUEST.statue,270,420,"Sine.easeInOut")}
    else{cam.panEffect.reset();cam.startFollow(s.hero,false,.08,.08)}}
  ask(){
    this.deal=dealQuest(this.fails,this.last);this.last=this.deal.map(i=>i.id);this.fires=[0,0];
    QuestUi.quiz(this.deal,{pick:p=>this.feed(p),submit:p=>this.judge(p),leave:()=>{this.fires=[0,0];this.look1745(false);this.tip()}})}
  /* 每分好一件，那一側的火盆就竄高 */
  feed(picks){
    const now=[picks.filter(p=>p===false).length,picks.filter(p=>p===true).length];
    now.forEach((n,i)=>{if(n>this.fires[i]){const x=QUEST.braziers[i];playSfx("dash");this.s.fxBurst(x,QUEST.brazierY-10,{n:12,dir:-Math.PI/2,spread:1.4,speed:[60,240],grav:-80,colors:i?[0xd6efff,0x7fc4ff,0x4b86ff]:[0xfff0b8,0xffb24a,0xff7a2a],ttl:[300,620]})}});
    this.fires=now}
  judge(picks){
    const s=this.s,bad=this.deal.filter((it,i)=>it.far!==picks[i]);
    if(!bad.length){this.passed();return}
    this.fails++;this.fires=[0,0];playSfx("hurt");
    for(const x of QUEST.braziers)s.fxSmoke(x,QUEST.brazierY,1.2);
    const it=Phaser.Math.RND.pick(bad),hint=this.fails>=2;
    QuestUi.card("「"+it.name+"」放錯火盆了",`<div class="q-wrong"><img src="${questImg("item-"+it.id)}" alt=""><p>${it.why}</p></div>${hint?`<p class="q-hint"><b>${QUEST_TALK.keeper}</b>${QUEST_TALK.hint}</p>`:""}`,
      [["再試一次",()=>this.ask()],["先去看看那四樣東西",()=>{this.look1745(false);this.tip()}]])}
  passed(){
    const s=this.s,q=S.quest;
    q.pass=true;save();QuestUi.close();setMsg("");this.busy=true;playSfx("reveal");
    QUEST.braziers.forEach((x,i)=>{for(let n=0;n<7;n++){
      const o=this.glow(x,QUEST.brazierY,i?0x7fc4ff:0xffb24a,1.5,12);
      s.tweens.add({targets:o,x:this.boss.x,y:this.boss.y-20,scaleX:.5,scaleY:.5,delay:n*70,duration:430,ease:"Quad.In",onComplete:()=>{o.destroy();s.fxSpark(this.boss.x+Phaser.Math.Between(-40,40),this.boss.y+Phaser.Math.Between(-60,40),1,i?0x9fd4ff:0xffd98a)}})}});
    this.later(980,()=>{this.busy=false;this.fires=[0,0];this.wake();s.fxShake(220,.005);QuestUi.say("statue",QUEST_TALK.pass,()=>this.ready())})}
  /* 通過之後：平靜模式不能打，但不必再翻選單 */
  ready(){
    if(!S.calmMode){this.startFight();return}
    QuestUi.card("石像考驗已通過！","<p>城門守衛正等著與你交手。關閉平靜模式並擊敗守衛，就能點亮城門並獲得裝備與獎勵！</p>",
      [["關閉平靜模式，立刻迎戰",()=>{toggleCalm();this.startFight()}],["先回長廊",()=>leaveQuest()]])}
  /* ---------- 對戰 ---------- */
  startFight(){
    if(S.calmMode){this.ready();return} /* 倒下後才開平靜模式，也不可以直接開打 */
    const s=this.s,b=this.boss,h=s.hero,w=s.physics.world;
    this.phase="intro";const turn=this.turn=(this.turn||0)+1,off=()=>this.phase!=="intro"||turn!==this.turn; /* 快速停手又開戰：上一次的演出不算數 */
    this.second=false;this.waves=[];this.count=0;this.since=0;this.lastMove="";this.shield=false;this.act=null;
    this.maxhp=questBossHp(S.quest.lose);b.setData({hp:this.maxhp,dead:false,poison:null,slowUntil:0});
    s.mana=100;s.hp=s.maxhp;s.drawHud();setMsg("");$("scr-game").classList.add("quest-fight");QuestUi.bar(this.maxhp,this.maxhp);
    if(h.x<QUEST.gate+70)h.setPosition(QUEST.gate+90,h.y);
    s.syncHeroBody();
    s.worldL=QUEST.gate;w.setBounds(QUEST.gate,0,QUEST.width-QUEST.gate,540);
    const cam=s.cameras.main;cam.panEffect.reset();cam.setBounds(QUEST.gate,0,QUEST.width-QUEST.gate,540);cam.startFollow(h,false,.08,.08);
    this.candle(0);
    this.perch();this.wake();playSfx("land",{hard:true});s.fxShake(420,.006);
    /* 石殼碎裂 → 躍下底座 */
    const crack=n=>s.fxBurst(b.x,b.y,{n,speed:[80,360],grav:640,colors:[0x9aa0b4,0x6b7186,0xd8dcea],blend:"NORMAL",ttl:[420,900],scale:1.5});
    crack(16);
    this.later(420,()=>{if(off())return;crack(26);playSfx("hit",{killed:true});
      const dir=h.x<QUEST.statue?1:-1,x=QUEST.statue+dir*230;
      b.setFlipX(dir<0);b.setDepth(9);
      s.tweens.add({targets:b,x,duration:620,ease:"Sine.InOut"});
      s.tweens.add({targets:b,y:b.y-90,duration:280,ease:"Quad.Out",onComplete:()=>s.tweens.add({targets:b,y:this.floorY,duration:300,ease:"Quad.In",onComplete:()=>{
        this.squash();s.fxDust(b.x,GROUND_Y,2,1);s.fxShake(260,.008);playSfx("land",{hard:true})}})})});
    this.later(1500,()=>{if(off())return;this.phase="fight";b.body.enable=true;b.setData("poison",null);this.rest(450)})}
  candle(i){const x=QUEST.candles[i];if(!this.s.candles.some(c=>c.active&&c.x===x&&c.getData("on")))this.s.addCandle(x)}
  squash(){const b=this.boss;this.s.tweens.add({targets:b,scaleX:{from:this.k*1.1,to:this.k},scaleY:{from:this.k*.86,to:this.k},duration:220,ease:"Back.Out"})}
  v(pair){return pair[this.second?1:0]}
  rest(ms){this.act={name:"rest",t:0,len:ms??this.v(QUEST_BOSS.gap)};this.warn.setVisible(false);this.home=Phaser.Math.Clamp(this.boss.x,QUEST_BOSS.left+60,QUEST_BOSS.right-60)}
  /* 第一階段固定輪流；半血後隨機，但不連出同一招，而且每三招一定有一次衝撞（最大的破綻） */
  pick(){
    const all=["dive","charge","slam"];
    if(!this.second)return all[this.count++%3];
    return this.since>=2?"charge":Phaser.Math.RND.pick(all.filter(m=>m!==this.lastMove))}
  begin(){
    const name=this.pick(),h=this.s.hero,b=this.boss;
    this.lastMove=name;this.since=name==="charge"?0:this.since+1;
    let dir=Math.sign(h.x-b.x)||-1;
    if(name==="charge"&&Math.abs(this.wall(dir)-b.x)<QUEST_BOSS.charge.run)dir=-dir; /* 沒有衝刺距離就往另一側衝 */
    this.act={name,stage:"wind",t:0,dir,x:h.x};b.setFlipX(dir>0);playSfx("reveal")}
  wall(dir){return dir>0?QUEST_BOSS.right:QUEST_BOSS.left}
  /* 收招後露出破綻：停在地上給人打 */
  open(name){
    const a=this.act;a.stage="open";a.t=0;a.len=this.v(QUEST_BOSS[name].open)+(S.quest.lose>=3?QUEST_BOSS.mercy:0);this.warn.setVisible(false);this.boss.clearTint()}
  say(text,color="#fff2c4"){
    const b=this.boss;
    this.warn.setText(text).setColor(color).setPosition(Phaser.Math.Clamp(b.x,QUEST.gate+190,QUEST.width-190),Math.max(b.y-QUEST_BOSS.height/2-24,132)).setVisible(true)}
  hurt(dmg,x){const s=this.s;s.readDashInput();s.hurtHero(Math.round(dmg*(QUEST_BOSS.soft[S.job]||1)),x)}
  /* 傷害已經扣好、特效已經出來之後由 damageBoss 呼叫 */
  struck(){
    const hp=this.boss.getData("hp");QuestUi.bar(hp,this.maxhp);
    if(!this.second&&hp<=this.maxhp/2){
      this.second=true;this.shield=true;this.waves=[];this.fx.clear();
      this.act={name:"roar",t:0};this.say("石像動真格了！","#ffd0a0");
      const s=this.s,b=this.boss;s.fxShake(500,.007);s.fxRing(b.x,b.y,0xff9a4a,2.6);playSfx("land",{hard:true});
      this.candle(1);s.fxPillar(QUEST.candles[1],.8);
      if(S.quest.lose>=3)this.throwHeart()}}
  throwHeart(){
    const s=this.s,x=QUEST.gate+40,heart=s.heartsGroup.create(x,300,"heart",0).setDepth(12);
    s.hdFit(heart,56);heart.setData("heal",QUEST_BOSS.heart);heart.body.setSize(40/heart.scaleX,40/heart.scaleY);heart.setVelocity(260,-260);heart.body.setDragX(190);heart.setBounce(.4);
    s.floatText(x+170,250,QUEST_TALK.keeper+"：接住！","#ffd9e0",24,false,"rgba(10,12,28,.88)")}
  step(time,dt){
    const a=this.act,b=this.boss;if(!a)return;
    a.t+=dt;this.fx.clear();
    const slow=this.s.chilled(b)?1.12:1;if(slow>1&&a.name==="rest")a.t-=dt*(1-1/slow); /* 冰霜讓牠喘息久一點 */
    if(a.name==="rest"){
      const l=1-Math.exp(-dt/170);
      b.x+=(this.home-b.x)*l;b.y+=(326+Math.sin(time/300)*9-b.y)*l;
      b.setAngle(Math.sin(time/300)*2.2).setScale(this.k*(1+Math.sin(time/150)*.018),this.k).setFlipX(this.s.hero.x>b.x);
      if(a.t>=a.len)this.begin();
    }else if(a.name==="roar"){
      b.setAngle(Math.sin(time/28)*1.6).setScale(this.k*1.06).setTint(0xffb48a);
      if(a.t>=QUEST_BOSS.roar){this.shield=false;b.clearTint();this.rest()}
    }else if(a.stage==="open"){
      const stun=a.name==="charge",p=Math.sin(time/(stun?70:190));
      b.y+=(this.floorY+6-b.y)*Math.min(1,dt/60);b.setAngle((stun?5:3)*p).setScale(this.k*1.02,this.k*(.955+.012*p));
      if(stun)this.say("✶ 撞暈了！快攻擊 ✶","#ffe27a");
      if(a.t>=a.len)this.rest();
    }else this[a.name](a,time,dt);
    this.moveWaves(time,dt)}
  /* 俯衝：升空跟著人，最後 0.35 秒鎖定落點 */
  dive(a,time,dt){
    const D=QUEST_BOSS.dive,s=this.s,b=this.boss,h=s.hero,w=this.v(D.wind);
    if(a.stage==="wind"){
      const lock=a.t>=w-D.lock,l=1-Math.exp(-dt/120);
      if(!lock)a.x=Phaser.Math.Clamp(h.x,QUEST.gate+80,QUEST.width-80);
      b.x+=(a.x-b.x)*l;b.y+=(D.top-b.y)*l;b.setFlipX(a.x>b.x+6||(b.flipX&&a.x>b.x-6)).setAngle((b.flipX?1:-1)*-14).setScale(this.k*.97,this.k*1.03).setTint(lock?0xff8a8a:0xffd0c0);
      const p=a.t/w,g=this.fx;
      g.fillStyle(0xff2d45,.07+.11*p).fillRect(a.x-D.half,b.y+60,D.half*2,GROUND_Y-b.y-56);
      g.fillStyle(0xff2d45,.26+.3*p).fillEllipse(a.x,GROUND_Y+3,D.half*2,26);
      g.lineStyle(lock?5:3,lock?0xffffff:0xffb0ba,.6+.4*p).strokeEllipse(a.x,GROUND_Y+3,D.half*2*(1.6-.6*p),26*(1.6-.6*p));
      this.say("俯衝！快閃開");
      if(a.t>=w){a.stage="fall";a.t=0;a.x0=b.x;a.y0=b.y;this.warn.setVisible(false);playSfx("dash")}
    }else{
      const p=Math.min(1,a.t/D.fall),q=p*p;
      b.setPosition(a.x0+(a.x-a.x0)*q,a.y0+(this.floorY-a.y0)*q).setAngle((b.flipX?1:-1)*24);this.ghost(time,30);
      if(p<1)return;
      s.fxDust(b.x,GROUND_Y+2,2.1,1);s.fxRing(b.x,GROUND_Y-12,0xffb48a,2);s.fxShake(200,.008);playSfx("land",{hard:true});
      s.fxBurst(b.x,GROUND_Y-10,{n:18,dir:-Math.PI/2,spread:2.6,speed:[90,380],grav:760,colors:[0x9aa0b4,0x6b7186,0xffb48a],blend:"NORMAL",ttl:[300,700],scale:1.3});
      if(Math.abs(h.x-a.x)<D.half)this.hurt(D.dmg,b.x);
      if(this.act===a){this.squash();this.open("dive")}}}
  /* 衝撞：整條紅光帶，跳過去或站上浮台 */
  charge(a,time,dt){
    const C=QUEST_BOSS.charge,s=this.s,b=this.boss,h=s.hero,w=this.v(C.wind);
    if(a.stage==="wind"){
      const p=a.t/w,g=this.fx,end=this.wall(a.dir)+a.dir*90;
      b.y+=(this.floorY+5-b.y)*(1-Math.exp(-dt/80));b.setAngle(a.dir*(-6+Math.sin(time/30)*1.4*p)).setScale(this.k*(1-.05*p),this.k*(1-.05*p)).setTint(0xffa08a);
      if(b.y<this.floorY-30)a.t=Math.min(a.t,w*.4);
      g.fillStyle(0xff2d45,.2+.24*Math.abs(Math.sin(time/90))).fillRect(Math.min(b.x,end),GROUND_Y-C.high,Math.abs(end-b.x),C.high+6);
      g.fillStyle(0xffd0d6,.9);
      for(let x=b.x+a.dir*100;(end-20*a.dir-x)*a.dir>0;x+=a.dir*84)g.fillTriangle(x-a.dir*12,GROUND_Y-52,x-a.dir*12,GROUND_Y-20,x+a.dir*14,GROUND_Y-36);
      this.say("衝撞！跳起來或上平台");
      if(a.t>=w){a.stage="dash";a.t=0;this.warn.setVisible(false);playSfx("dash")}
    }else{
      const wall=this.wall(a.dir);
      b.x+=a.dir*this.v(C.speed)*dt/1000;b.y=this.floorY+4;b.setAngle(a.dir*13).setScale(this.k*1.05,this.k*.96);this.ghost(time,42);
      if(time-(a.dust||0)>50){a.dust=time;s.fxDust(b.x-a.dir*70,GROUND_Y+2,1.2,.6)}
      if(!a.hit&&Math.abs(h.x-b.x)<74&&h.body.bottom>GROUND_Y-C.high){a.hit=true;this.hurt(C.dmg,b.x-a.dir*40)}
      if(this.act!==a||(b.x-wall)*a.dir<0)return;
      b.x=wall;b.clearTint();s.fxShake(260,.009);s.fxDust(wall+a.dir*70,GROUND_Y,1.9,.9);playSfx("land",{hard:true});
      s.fxBurst(wall+a.dir*80,GROUND_Y-90,{n:18,dir:a.dir>0?Math.PI:0,spread:2,speed:[80,330],grav:600,colors:[0x9aa0b4,0x6b7186,0xd8dcea],blend:"NORMAL",ttl:[320,760],scale:1.3});
      this.open("charge")}}
  /* 重擊震波：砸地，兩道貼地岩浪往左右跑 */
  slam(a,time,dt){
    const M=QUEST_BOSS.slam,s=this.s,b=this.boss,h=s.hero,w=this.v(M.wind),p=Math.min(1,a.t/w),g=this.fx;
    b.y+=(this.floorY-b.y)*(1-Math.exp(-dt/80));b.setFlipX(h.x>b.x).setAngle((b.flipX?-1:1)*9*p).setScale(this.k*(1-.05*p),this.k*(1+.07*p)).setTint(0xffd98a);
    const x=b.x,y=b.y-QUEST_BOSS.height/2-4;
    [[0xb4541f,.35,1],[0xffb24a,.65,.66],[0xfff2c4,.95,.34]].forEach(([c,al,k])=>g.fillStyle(c,al).fillCircle(x,y,(10+22*p+Math.sin(time/40)*2)*k));
    g.fillStyle(0xff2d45,.18+.25*p).fillRect(b.x-M.near,GROUND_Y-6,M.near*2,12);
    g.fillStyle(0xffd0d6,.4+.5*p);for(const d of [-1,1])for(let i=1;i<=3;i++){const ax=b.x+d*(M.near+i*46);g.fillTriangle(ax-d*8,GROUND_Y-26,ax-d*8,GROUND_Y-6,ax+d*10,GROUND_Y-16)}
    this.say("重擊震波！跳過去");
    if(a.t<w)return;
    b.setTint(0xffffff);s.fxDust(b.x,GROUND_Y+2,2.2,1);s.fxRing(b.x,GROUND_Y-14,0xffd98a,2.2);s.fxShake(260,.009);playSfx("land",{hard:true});
    if(Math.abs(h.x-b.x)<M.near&&h.body.bottom>GROUND_Y-72)this.hurt(M.dmg,b.x);
    if(this.act!==a)return;
    for(const d of [-1,1])this.waves.push({x:b.x+d*M.near*.7,d,v:this.v(M.wave)});
    this.squash();this.open("slam")}
  moveWaves(time,dt){
    if(!this.waves.length)return;
    const M=QUEST_BOSS.slam,s=this.s,h=s.hero,g=this.fx;
    this.waves=this.waves.filter(w=>{
      w.x+=w.d*w.v*dt/1000;
      if(time-(w.dust||0)>70){w.dust=time;s.fxDust(w.x-w.d*16,GROUND_Y+2,.9,.5)}
      [[0,44,17],[-20,32,14],[-38,20,12]].forEach(([o,high,half],i)=>{const x=w.x+w.d*o,up=high*(.88+.12*Math.sin(time/36+i));
        g.fillStyle(0x4a3322,1).fillTriangle(x-half,GROUND_Y+4,x+half,GROUND_Y+4,x+w.d*7,GROUND_Y-up);
        g.fillStyle(0xffb24a,.9).fillTriangle(x-half*.45,GROUND_Y+4,x+half*.45,GROUND_Y+4,x+w.d*5,GROUND_Y-up*.72)});
      if(!w.hit&&Math.abs(h.x-w.x)<36&&h.body.bottom>GROUND_Y-M.waveHigh){w.hit=true;this.hurt(M.dmg,w.x-w.d*30)}
      return w.x>QUEST.gate-40&&w.x<QUEST.width+40})}
  ghost(time,gap){
    if(this.s.fxReduced||time-(this.ghostAt||0)<gap)return;this.ghostAt=time;
    const b=this.boss,o=this.s.add.image(b.x,b.y,"enemy-gargoyle").setScale(b.scaleX,b.scaleY).setFlipX(b.flipX).setAngle(b.angle).setDepth(8.4).setTint(0xff9a6a).setAlpha(.42);
    this.s.tweens.add({targets:o,alpha:0,duration:240,onComplete:()=>o.destroy()})}
  /* ---------- 勝負 ---------- */
  unlock(){
    const s=this.s,cam=s.cameras.main;
    s.worldL=0;s.physics.world.setBounds(0,0,QUEST.width,540);cam.setBounds(0,0,QUEST.width,540);
    this.waves=[];this.act=null;this.fx.clear();this.top.clear();this.warn.setVisible(false);QuestUi.bar(null);$("scr-game").classList.remove("quest-fight")}
  won(){
    const s=this.s,b=this.boss,x=b.x;
    this.phase="won";this.waves=[];this.act=null;this.fx.clear();this.warn.setVisible(false);
    b.setData("dead",true);b.body.enable=false;b.clearTint();this.eye.setVisible(false);
    S.quest={...S.quest,pass:false,lose:0};
    const first=!S.lit.includes(QUEST.room),room=ROOMS.find(r=>r.id===QUEST.room),got=awardRoom(room,HERO_LEVEL.guard),list=got.list;
    list.push("戰鬥經驗 +"+(HERO_LEVEL.guard+(first?HERO_LEVEL.room:0)));
    if(!first){const g=rollLoot(S.loot,{job:S.job,luck:s.gear.luck,kind:"boss",force:true,min:2,legend:.35});
      if(g){const drop=gainLoot(S.loot,g);s.spawnDrop(drop,x,b.y);list.unshift(drop.scraps?g.name+"（重複，鍛造碎片 +"+drop.scraps+"）":GEAR_RARE[g.rare].name+"裝備「"+g.name+"」")}}
    save();refreshChar();updateSkillUI();
    s.fxHitstop(120);s.fxDissolve(x,b.y,true);s.fxPillar(x,1.9);s.fxShake(420,.009);
    s.tweens.add({targets:b,angle:b.flipX?-16:16,y:this.floorY+34,scaleY:this.k*.82,duration:900,ease:"Quad.In"});
    for(const i of [0,1,2,3])this.later(180+i*200,()=>s.fxBurst(x+Phaser.Math.Between(-60,60),b.y+Phaser.Math.Between(-50,50),{n:14,speed:[70,330],grav:620,colors:[0x9aa0b4,0x6b7186,0xffd98a],blend:"NORMAL",ttl:[380,860],scale:1.4}));
    s.tweens.add({targets:b,alpha:0,delay:900,duration:500});
    this.later(1000,()=>{playSfx("reveal");this.gate?.setTint(0xffe9c0);s.tweens.add({targets:this.gateGlow,alpha:.75,duration:700});s.fxPillar(QUEST.statue,2.2)});
    this.later(1900,()=>{this.unlock();this.result(first,list,got)})}
  result(first,list,got){
    const table=[["self","自己就行＝本機","裝置自己就能處理","自鳴鐘、石油燈、沙漏、口袋算盤、隨身筆記本、紙本相簿","手機鬧鐘、手電筒、離線計算機、已下載到手機裡的照片","就算拔掉網路線，裝置靠自己也能照常用。"],
      ["far","要問遠方＝伺服器","向遠方的電腦要資料","傳訊水鏡、信鴿架、他城菜價、別城朋友的話、商船位置、王都告示","查今日天氣、傳即時訊息、看線上影片、看最新新聞與路況","資料住在遠方的電腦裡，必須連線才能拿到。"]];
    const home=()=>leaveQuest({entryMessage:got.short,buffTopic:first?ROOMS.find(r=>r.id===QUEST.room).topic:""});
    QuestUi.card(first?"城門點亮！守衛已退讓":"再次擊敗城門守衛！",`<ul class="q-got">${list.map(t=>`<li>${htmlText(t)}</li>`).join("")}</ul>
     <h3>剛才學到的其實就是——本機與伺服器</h3>
     <div class="q-map">${table.map(([k,t,sub,castle,life,mem])=>`<section class="is-${k}"><h4>${QUEST_ICON[k]}${t}</h4><p class="q-sub">${sub}</p><p><b>城堡裡</b>${castle}</p><p><b>生活中</b>${life}</p><p class="q-mem">${mem}</p></section>`).join("")}</div>`,
      [["回到長廊",home],["查看裝備",()=>{home();openTools("equip")}]],"is-result")}
  /* 主角倒下的那一刻：守衛收手 */
  onDown(){this.act=null;this.waves=[];this.fx.clear();this.warn.setVisible(false);this.boss.body.enable=false}
  lost(){
    S.quest.lose++;save();this.phase="lost";this.unlock();this.perch();
    QuestUi.card("倒下了…別灰心",`<p>${QUEST_TALK.lost}</p>${S.quest.lose>=3?`<p class="q-hint">${QUEST_TALK.help}</p>`:""}`,
      [["立刻再戰",()=>this.ready()],["先回長廊",()=>leaveQuest()]])}
  /* 選單切換平靜模式：打到一半就停手，考驗照樣算通過 */
  applyCalm(){
    if(S.calmMode&&(this.phase==="fight"||this.phase==="intro")){this.phase="explore";this.unlock();this.perch();setMsg("平靜模式開啟：守衛停手了，考驗已通過會保留。")}
    else if(!QuestUi.open)this.tip()}
  /* ---------- 每幀 ---------- */
  update(time,dt){
    const s=this.s,b=this.boss,calm=s.fxReduced;
    /* 守門人：呼吸、提燈火光、轉頭看人 */
    if(this.keeper){this.keeper.setFlipX(s.hero.x>QUEST.keeper);const k=this.keeper.getData("baseScale");this.keeper.setScale(k,k*(1+.008*Math.sin(time/520)))}
    this.keeperGlow.setAlpha(.42+.1*Math.sin(time/170));
    this.mark.setY(GROUND_Y-226+Math.sin(time/220)*5);
    for(const p of this.props){
      const seen=S.quest.found.includes(p.id);
      if(!seen)p.glow.setAlpha(.3+.18*Math.sin(time/320+p.x));
      else if(p.lit)p.glow.setAlpha(.62+.1*Math.sin(time/90)+.06*Math.sin(time/37));
    }
    /* 火盆：火舌高度＝分到這一側的件數 */
    this.back.clear();
    this.bowls.forEach((o,i)=>{
      o.level=(o.level||0)+((this.fires[i]||0)-(o.level||0))*Math.min(1,dt/140);
      const l=.35+o.level,cols=i?[0x2b57d8,0x7fc4ff,0xe6f6ff]:[0xd8481c,0xffb24a,0xfff2c0];
      o.glow.setAlpha(Math.min(.95,.2+.22*l)).setScale(3+1.5*l);
      cols.forEach((c,n)=>{const h=(26+26*l)*(1-n*.26),w=(15+5*l)*(1-n*.28);
        for(const [dx,k] of [[-14,.72],[14,.78],[0,1]]){const sway=calm?0:Math.sin(time/95+dx+n)*5,bx=o.x+dx,by=QUEST.brazierY+6;
          this.back.fillStyle(c,.72+.1*n).fillPoints([{x:bx-w*k,y:by},{x:bx-w*k*.72+sway*.3,y:by-h*k*.45},{x:bx+sway,y:by-h*k},{x:bx+w*k*.72+sway*.3,y:by-h*k*.45},{x:bx+w*k,y:by}],true)}})});
    this.arrow.setVisible(this.phase==="explore"&&!QuestUi.open&&!questLeft()&&s.cameras.main.scrollX<QUEST.statue-1100);
    if(this.arrow.visible)this.arrow.setX(1100+Math.sin(time/170)*10);
    if(this.phase==="intro"||this.phase==="fight"){ /* 光壁：打完才散去 */
      const g=this.top.clear(),x=QUEST.gate;
      for(const [w,a] of [[26,.12],[15,.2],[7,.5]])g.fillStyle(0xffdf9a,a*(.8+.2*Math.sin(time/200))).fillRect(x,0,w,GROUND_Y+4);
      s.bossShadow.setVisible(true).setPosition(b.x,GROUND_Y+6).setScale(1.7*Math.max(.5,1-(this.floorY-b.y)/420),1).setAlpha(.45);
    }else if(this.phase!=="won")s.bossShadow.setVisible(false);
    if(this.phase==="fight"&&!s.dead&&!s.physics.world.isPaused&&!QuestUi.open)this.step(time,dt);
    if(this.eye.visible){this.placeEye();this.eye.setAlpha(.7+.2*Math.sin(time/130))}
  }
}
/* 只給城門關卡用的圖，離場就釋放 */
const QUEST_TEX=Object.fromEntries([["keeper","keeper"],...QUEST_PROPS.map(p=>[p.id,p.id]),["dove","dove"],["gate","gate"],["plinth","plinth"],["brazier","brazier"]].map(([k,f])=>["quest-"+k,questImg(f)]));
if(BattleScene)Object.assign(BattleScene.prototype,QUEST_SCENE);
