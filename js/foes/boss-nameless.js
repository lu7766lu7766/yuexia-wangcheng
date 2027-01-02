"use strict";
/* 第 1 章章末 Boss「無名骸骨」：姿勢圖表、招式與演出。Boss 戰的共用流程在 boss.js。 */

const NAMELESS_DIR="assets/hd90/chars/";
const NAMELESS_POSES={
  /* 頭骨比例、頭骨中心（原 1024 方圖）；每張圖共用腳底線 y=930。 */
  idle:[1,567,282],"walk-1":[.89,578,321],"walk-2":[.89,578,321],
  "windup-swipe":[.86,642,342],swipe:[.85,546,337],
  "windup-slam":[.89,550,353],slam:[.88,634,579],
  gather:[.88,654,497],tall:[.87,576,101],"tall-slam":[.86,651,520],
  "door-in":[.91,693,513],"door-out":[.89,589,498],stunned:[.92,567,475],
  "name-found":[.96,600,282],fall:[.87,225,815]
};
const NAMELESS_LINES=[
  "是誰……把我留在這裡？",
  "我記得每一塊石頭，卻記不得該怎麼介紹自己。",
  "那塊名牌……你能把它掛回去嗎？"
];
const NAMELESS_LETTER=STORY.letter[1];
const NAMELESS_LESSON="DOCTYPE 先宣告文件類型。html 包住文件，lang 寫在 html 上，title 放在 head 裡，body 放讀者會看到的內容。";
const NAMELESS_DEMO=(label,code,body)=>({label,code,html:typeof Ch1Board!=="undefined"?Ch1Board.demoHtml(label,body):body});
const NAMELESS_ESC=s=>typeof Ch1Board!=="undefined"&&Ch1Board.esc?Ch1Board.esc(s):String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const NAMELESS_IMG=(k,alt)=>typeof Ch1Board!=="undefined"&&Ch1Board.realImg?Ch1Board.realImg(k,alt):"";
const NAMELESS_QUESTIONS=[
  [
    ["【疊石庭】想把「拔栓、推門、進城」寫成有先後的步驟，該用哪一組？",["<ol> 包 <li>","<ul> 包 <li>","三個 <p>"],"有先後順序的步驟用 <ol> 包 <li>；<ul> 不再表示先後。",0,
      c=>c===1?NAMELESS_DEMO("你選的 <ul> 實際結果","<ul><li>拔栓</li><li>推門</li><li>進城</li></ul>","<ul><li>拔栓</li><li>推門</li><li>進城</li></ul><p class=\"note err\">變成圓點，不再表示有先後的步驟。</p>")
        :NAMELESS_DEMO("你選的三個 <p> 實際結果","<p>拔栓</p><p>推門</p><p>進城</p>","<p>拔栓</p><p>推門</p><p>進城</p><p class=\"note err\">變成三個段落，沒有編號順序。</p>")],
    ["【疊石庭】<p>掉鐵鞋\n偷吃滷蛋</p> 擠成一段，該怎麼分兩段？",["拆成兩個 <p>","多按 Enter 換行","換成 <h3>"],"原始碼換行網頁通常不跟著換行；要分兩段就用兩個 <p>。",0,
      c=>c===1?NAMELESS_DEMO("你選的多按 Enter","<p>掉鐵鞋\n\n\n偷吃滷蛋</p>","<p class=\"err\">掉鐵鞋 偷吃滷蛋</p><p class=\"note\">原始碼換行，網頁通常仍擠在同一段。</p>")
        :NAMELESS_DEMO("你選的換成 <h3>","<h3>掉鐵鞋\n偷吃滷蛋</h3>","<h3 class=\"err\">掉鐵鞋 偷吃滷蛋</h3><p class=\"note\">變三級標題，仍然擠在同一行且層級錯誤。</p>")]
  ],[
    ["【懸門畫廊】想連到 crow.html 並顯示「鴉島」，哪個寫法正確？",["<a href=\"鴉島\">crow.html</a>","<img src=\"crow.html\">","<a href=\"crow.html\">鴉島</a>"],"href 要放目標檔名 crow.html，標籤夾住的才是顯示字「鴉島」。",2,
      c=>c===0?NAMELESS_DEMO("你選的 href 寫反了","<a href=\"鴉島\">crow.html</a>","<p class=\"err\">模擬點擊：伺服器說找不到「鴉島」（404）</p><p>畫面字印成 <a href=\"#bad\">crow.html</a>。</p>")
        :NAMELESS_DEMO("你選的 <img src=\"crow.html\">","<img src=\"crow.html\">","<div class=\"row err\">"+NAMELESS_IMG("brokenImg","")+"<div>不是超連結，把網頁當圖片會破圖。</div></div>")],
    ["【懸門畫廊】純裝飾的邊框圖 <img src=\"border.png\" alt=\"…\">，alt 該怎麼寫？",["alt=\"\"","alt=\"border.png\"","alt=\"圖一\""],"純裝飾的圖寫 alt=\"\"，讀螢幕就會安靜跳過。",0,
      c=>c===1?NAMELESS_DEMO("你選的 alt=\"border.png\"","<img src=\"border.png\" alt=\"border.png\">","<div class=\"row\">"+NAMELESS_IMG("decoBorder","border.png")+"<div class=\"say bad\">讀螢幕唸出檔名：border.png ✕（干擾重點）</div></div>")
        :NAMELESS_DEMO("你選的 alt=\"圖一\"","<img src=\"border.png\" alt=\"圖一\">","<div class=\"row\">"+NAMELESS_IMG("decoBorder","圖一")+"<div class=\"say bad\">讀螢幕唸出無意義編號：圖一 ✕</div></div>")]
  ],[
    ["【石巨人之廳】沒有另外設定樣式時，<footer>頁尾</footer><header>頁首</header> 會怎麼排？",["自動把 header 放最上","照寫的順序由上到下出現","整頁變白"],"標籤名不會自動排位置；無額外樣式時寫在前面的先出現。",1,
      (c,it)=>NAMELESS_DEMO("照寫的順序出現","<footer>頁尾</footer>\n<header>頁首</header>","<footer class=\"err\">頁尾（寫在最前面）</footer><header>頁首（寫在後面）</header><p class=\"note err\">你猜「"+NAMELESS_ESC(it.options[c])+"」，實際照原始碼順序排。</p>")],
    ["【石巨人之廳】<input id=\"qty\" name=\"qty\" type=\"number\" required> 裡面的 required 管什麼？",["自動擋掉負數","只擋「沒填」","自動把兩格加起來"],"required 只擋沒填；型別交給 type，number 也收得下負數。",1,
      (c,it)=>NAMELESS_DEMO("required 只擋空白","<input id=\"qty\" name=\"qty\" type=\"number\" required>","<form><label for=\"qty\">數量 <input id=\"qty\" name=\"qty\" type=\"number\" required class=\"req err\" readonly value=\"\"></label></form><p class=\"note err\">你猜「"+NAMELESS_ESC(it.options[c])+"」；required 只擋空白（-3 也收得下），加總也不是它的功能。</p>")]
  ]
];
function namelessGiantIntro(){
  const html='<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><style>body{margin:0;padding:8px 10px;background:#f5f2e8;color:#1e2430;font:12.5px/1.4 sans-serif}.b{padding:3px 6px;margin:2px 0;border:1px solid #94a3b8;border-radius:4px;background:#fff}.r{border:2px solid #d97706;padding:1px 5px;border-radius:3px}</style></head><body><div class="b"><b>&lt;header&gt;</b> 頁首　<b>&lt;main&gt;</b> 主要內容　<b>&lt;footer&gt;</b> 頁尾（照寫順序排）</div><div class="b"><b>&lt;form&gt;</b> 數量 <span class="r">type="number" required</span>（只擋沒填，收負數）</div></body></html>';
  const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  return `<p>還沒去過石巨人之廳？先看這段短示例再答：</p><iframe title="石巨人短示例" sandbox="" referrerpolicy="no-referrer" srcdoc="${esc(html)}"></iframe>`;
}
const NAMELESS_MOVES={
  swipe:{wind:1100,act:330,rest:1520,high:105,dmg:16,text:"橫掃，退開或跳過！"},
  slam:{wind:1250,act:400,rest:1480,high:60,dmg:19,text:"砸地，離開紅線或跳起！"},
  "tall-slam":{wind:1460,act:440,rest:1220,high:71,dmg:23,text:"重砸，跳過腳邊的震波！"},
  doors:{act:820,rest:780,high:77,dmg:21,text:"往亮起的門掛上名牌"}
};
const NAMELESS_HP=[44,34,24];
const NAMELESS_SOUND=["slab-grow","stone-pick","stone-put-lg","stone-put-md","stone-put-sm","portal-in","portal-bounce","giant-stand","name-tag-set"];
const NAMELESS_PROPS=[
  ["nameless-tag","assets/hd90/trunk/name-tag.webp"],
  ["nameless-hook","assets/hd90/trunk/tag-hook.webp"],
  ["nameless-giant","assets/hd90/giant/giant-stand.webp"],
  ...[["lg","big"],["md","mid"],["sm","small"]].map(([size,file])=>["nameless-stone-"+size,"assets/hd90/stack/stone-"+file+".webp"])
];
const namelessArtKey=name=>"nameless-"+name;
const namelessArtFile=name=>NAMELESS_DIR+"boss-nameless-"+name+".webp";

class NamelessBoss{
  static textures(){return [...Object.keys(NAMELESS_POSES).map(n=>[namelessArtKey(n),namelessArtFile(n)]),...NAMELESS_PROPS]}
  static get letterLine(){return zoneWorld("ch1").solved.includes("nameless")?NAMELESS_LETTER:""}
  constructor(s,def){
    this.s=s;this.data=def;this.options=def.nameless;
    this.key=s.cfg.zone;this.zoneId=Castle.zoneOf(this.key)||"ch1";this.id=this.zoneId;
    this.roomName=def.name;this.width=s.worldW;this.center=this.width/2;
    this.doors=[258,this.width-258];this.stackX=this.center-123;
    this.exit=def.things.find(p=>p.type==="door"&&p.to)||null;
    this.winFlag=this.options.winFlag||"nameless";
    this.boss=s.boss;this.phase="explore";this.stage=0;this.hp=0;this.failed=[];
    this.ground=GROUND_Y+2;this.moveCount=0;this.doorSide=0;this.clock=0;
    this.boss.anims.stop();this.boss.setPosition(this.center,this.ground).setDepth(7).setAlpha(1).setVisible(true);
    this.boss.body.setAllowGravity(false).setImmovable(true);
    this.boss.body.moves=false;
    this.boss.body.enable=false;this.boss.setData("dead",true);
    this.weakTarget=s.physics.add.image(this.center,GROUND_Y-42,"__WHITE").setVisible(false);
    this.weakTarget.body.setAllowGravity(false).setImmovable(true);
    this.weakTarget.body.moves=false;
    this.weakTarget.body.enable=false;
    this.fx=s.add.graphics().setDepth(8.7);
    this.stonesArt=s.add.graphics().setDepth(8.4);
    this.ornament=s.add.graphics().setDepth(9.1);
    this.sign=s.add.text(this.center,104,"",{fontFamily:FLOAT_FONT,fontSize:"24px",fontStyle:"bold",color:"#fff0c5",
      stroke:"#20152d",strokeThickness:5,padding:{top:3,bottom:2}}).setOrigin(.5).setDepth(12).setVisible(false);
    this.tag=this.makeTag();
    this.guardGiant=s.textures.exists("nameless-giant")?
      zoneImg(s,"nameless-giant",0,GROUND_Y+3,196,10.1).setVisible(false):null;
    this.stonePlatform=s.add.zone(this.stackX,GROUND_Y+10,98,20);
    s.physics.add.existing(this.stonePlatform,true);
    this.stonePlatform.body.enable=false;
    s.physics.add.collider(s.hero,this.stonePlatform,null,()=>s.platformFromAbove(this.stonePlatform.body.top),s);
    this.stones=[];this.stack=[];this.held=null;
    this.buildRoom();
    this.setPose(this.cleared?"name-found":"idle");
    const cam=s.cameras.main;
    cam.stopFollow().removeBounds().setZoom(.94).centerOn(this.center,270);
    this.roomLight=typeof RoomLight!=="undefined"?RoomLight.attach(this):null; /* 光影（js/ui/room-light.js） */
    /* 鏡頭拉遠後看得到房間外面一點點：地板往兩側和下方多鋪，不露縫 */
    const pads=[s.padL,s.padR];s.padL=s.padR=60;s.buildFloor([[0,s.worldW]]);[s.padL,s.padR]=pads;
    for(const t of s.floorTiles)t.setSize(t.width,100).setY(GROUND_Y+50);
    cam.fadeIn(180,7,8,18);
    this.quizRoom={id:this.key,name:this.roomName,talk:{statue:"無名骸骨"},props:[],
      scene:{bossFace:namelessArtFile("idle")}};
    this.enterSave();
    Carry.load(s);
    AudioSfx.prepare(S.job,NAMELESS_SOUND);
    Music.allow();
    QuestUi.bar(null,1);
    this.tip();
    s.events.once("shutdown",()=>{
      this.releaseStone(false);
      cam.setZoom(1);
      QuestUi.close();QuestUi.bar(null,1);
      $("scr-game").classList.remove("quest-fight");
      for(const [key] of NamelessBoss.textures())s.dropTexture(key);
    });
  }
  get world(){return zoneWorld(this.zoneId)}
  get cleared(){return this.world.solved.includes(this.winFlag)}
  get fighting(){return this.phase==="fight"}
  get vulnerable(){return this.fighting&&!QuestUi.open}
  get locked(){return QuestUi.open||["quiz","down","lost","finale"].includes(this.phase)}
  get stackTop(){return GROUND_Y-this.stack.reduce((h,stone)=>h+stone.h,0)}
  enterSave(){
    const w=this.world;
    w.here=this.key;w.safe=this.s.cfg.at||this.data.entry||"";
    if(!w.seen.includes(this.key))w.seen.push(this.key);
    if(castleOn()){const c=Castle.world();c.zone=this.zoneId;c.room=this.key;c.entry=w.safe}
    save(true);
  }
  buildRoom(){
    const s=this.s,bg=this.data.bg;
    if(bg&&s.textures.exists(bg)){
      for(const layer of [s.bgFar,s.bgMid,s.bgFore])layer?.setVisible(false);
      this.bgPic=s.add.image(this.center,270,bg).setDisplaySize(this.width/.94,540/.94).setDepth(1.2);
    }
    s.add.image(this.center,245,"dress-glow").setScale(8,6).setTint(0xaf9a89).setAlpha(.34).setDepth(2.6);
    this.doors.forEach(x=>{
      const key="c1-boss-door";
      if(s.textures.exists(key))s.add.image(x,GROUND_Y+3,key).setOrigin(.5,1).setDisplaySize(138,218).setDepth(4);
      else{
        const g=s.add.graphics().setDepth(4);
        g.fillStyle(0x604d45,.85).fillRoundedRect(x-68,GROUND_Y-218,136,220,{tl:63,tr:63,bl:3,br:3});
        g.fillStyle(0x151522,1).fillRoundedRect(x-54,GROUND_Y-204,108,207,{tl:53,tr:53,bl:3,br:3});
        g.lineStyle(2,0xc6a67a,.65).strokeRoundedRect(x-65,GROUND_Y-215,130,216,{tl:60,tr:60,bl:3,br:3});
      }
    });
    this.hooks=this.doors.map(x=>s.textures.exists("nameless-hook")?
      s.add.image(x,GROUND_Y-126,"nameless-hook").setDisplaySize(20,30).setDepth(9).setVisible(false):null);
    if(this.exit&&Math.abs(this.exit.x-this.doors[0])>78&&Math.abs(this.exit.x-this.doors[1])>78)
      s.add.image(this.exit.x,GROUND_Y+4,"door").setOrigin(.5,1).setDisplaySize(91,150).setDepth(3.5).setAlpha(.72);
  }
  makeTag(){
    const s=this.s,key="nameless-tag";
    if(s.textures.exists(key))return s.add.image(0,0,key).setDisplaySize(36,24).setDepth(11).setVisible(false);
    const g=s.add.graphics().setDepth(11).setVisible(false);
    g.fillStyle(0x392c24,1).fillRoundedRect(-17,-8,34,20,4)
      .fillStyle(0xe2cda2,1).fillRoundedRect(-15,-8,30,17,4);
    g.lineStyle(2,0xd7a55e,1).strokeCircle(0,-10,4);
    g.lineStyle(1.5,0x675345,1).lineBetween(-5,5,6,-5).lineBetween(-3,1,-1,-4).lineBetween(1,0,6,0);
    return g;
  }
  setPose(name,dir=this.dir||1){
    const [ratio]=NAMELESS_POSES[name],texture=namelessArtKey(name);
    const b=this.boss;
    this.pose=name;this.dir=dir;
    /* 512 方圖保留共同腳底線，依頭骨比例調整；換姿勢不移動世界座標。 */
    const key=this.s.textures.exists(texture)?texture:namelessArtKey("idle");
    if(this.s.textures.exists(key))b.setTexture(key).setOrigin(.5,930/1024).setScale(1.01*ratio);
    b.setFlipX(dir<0);
    this.s.bossShadow.setPosition(b.x,GROUND_Y+6).setScale(2.2,1.2).setVisible(b.visible);
  }
  point(x,y){return {x:this.boss.x+(x-512)*this.boss.scaleX*this.dir/2,y:this.boss.y+(y-930)*this.boss.scaleY/2}}
  weakPoint(){
    const a=this.act;
    if(!this.fighting||!a)return null;
    if(this.stage===1&&["wind","act","rest"].includes(a.stage)&&NAMELESS_MOVES[a.kind]){
      if(a.kind==="swipe"){
        return a.stage==="wind"?this.point(415,341):
          a.stage==="act"?this.point(821,425):this.point(627,614);
      }
      return a.stage==="wind"?this.point(440,276):a.stage==="act"?this.point(650,826):this.point(580,760);
    }
    if(this.stage===2&&a.kind!=="gather"){
      const [,x,y]=NAMELESS_POSES[this.pose];
      return this.point(x,y);
    }
    if(this.stage===3&&a.stage==="open")return this.point(563,685);
    return null;
  }
  syncTargets(){
    const weak=this.weakPoint(),b=this.boss;
    b.body.enable=!!weak;b.setData("dead",!weak);
    if(weak){
      const w=this.stage===1?96:84,h=this.stage===1?110:83;
      b.body.setSize(w/b.scaleX,h/b.scaleY,false);
      b.body.setOffset(b.displayOriginX+(weak.x-b.x-w/2)/b.scaleX,b.displayOriginY+(weak.y-b.y-h/2)/b.scaleY);
      b.body.updateFromGameObject();
    }
    const legs=this.weakTarget;
    legs.body.enable=!!weak&&this.stage===2;
    if(legs.body.enable){
      const p=this.point(this.pose==="tall-slam"?570:500,this.pose==="tall-slam"?798:712);
      legs.setPosition(p.x,p.y);legs.body.setSize(154,136,true);legs.body.updateFromGameObject();
    }
  }
  near(){
    if(this.locked||this.s.dead||this.s.hero.body.bottom<GROUND_Y-205)return null;
    const h=this.s.hero,x=h.x,y=h.body.bottom;
    if(this.phase==="explore"||this.phase==="won"){
      if(this.exit&&Math.abs(x-this.exit.x)<75&&y>GROUND_Y-92)return {id:"exit"};
      if(this.phase==="explore"&&!this.cleared&&Math.abs(x-this.center)<145)return {id:"challenge"};
      return null;
    }
    if(this.stage===3&&this.act?.stage==="wind"){
      const i=this.doors.findIndex(d=>Math.abs(d-x)<63);
      if(i!==-1&&y>GROUND_Y-78)return {id:"hook",i};
    }
    if(this.stage!==2||!this.stones.length)return null;
    if(this.held){
      const slot=this.stoneSlot();
      return {id:"drop",slot,focus:slot?{...slot,w:this.held.w,top:slot.y}:null};
    }
    const stone=this.stones.filter(o=>!o.falling&&!o.landing&&(!o.stacked||o===this.stack.at(-1))&&Math.abs(o.y-y)<88&&Math.abs(o.x-x)<67)
      .sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))[0];
    return stone?{id:"pick",stone,focus:{x:stone.x,y:stone.y,w:stone.w,top:stone.y-stone.h}}:null;
  }
  get available(){return this.cleared||(this.options.available?.()??true)}
  markKind(p){return (p.id==="hook"&&p.i!==this.act?.to||p.id==="challenge"&&!this.available)?"shut":p.id==="exit"?"seen":"new"}
  use(p){
    if(p.id==="exit"){this.leave();return}
    if(p.id==="challenge"){
      if(!this.available){setMsg("老師還沒開放這場考驗。",true);return}
      this.restart(typeof SaveLamp!=="undefined"?SaveLamp.resume(this.key):0);return;
    }
    if(p.id==="hook"){this.hang(p.i);return}
    if(p.id==="pick"){this.pickStone(p.stone);return}
    if(p.id==="drop")this.releaseStone(true,p.slot);
  }
  leave(){
    this.releaseStone(false);
    if(this.exit)Zones.enter(this.exit.to,this.exit.at,{hp:this.s.hp,mana:this.s.mana});
    else leaveQuest();
  }
  goal(){
    if(this.cleared||this.phase==="won")return "目標：無名骸骨找回了名字";
    if(this.phase==="explore")return "目標：走近無名骸骨";
    return ["","目標：擊退無名骸骨","目標：讓高大的骸骨停下來","目標：把名牌送回門上的掛鉤"][this.stage];
  }
  tip(){showTip($("tutorialMsg"),this.goal(),true)}
  /* 倒下後從倒下的那一階段重來，答過的題不再問；從頭挑戰才從第一題開始 */
  restart(stage=0){
    const s=this.s;
    this.fx.clear();this.sign.setVisible(false);
    this.resetStones();this.stage=stage||1;this.moveCount=0;this.doorSide=0;this.failed=[];
    this.giantReady=!!this.options.hasGiant?.();
    Gates.entered?.add(S.cls+"/ch1-boss");
    s.hp=s.maxhp;s.mana=100;s.invulnUntil=0;s.hurtUntil=0;s.drawHud();
    s.hero.body.reset(this.center-250,GROUND_Y);
    s.syncHeroBody();
    this.boss.setPosition(this.center,this.ground).setVisible(true);
    this.setPose("idle");
    if(stage)this.startStage();else this.ask();
  }
  ask(){
    this.phase="quiz";this.act=null;this.syncTargets();this.fx.clear();this.sign.setVisible(false);
    const items=NAMELESS_QUESTIONS[this.stage-1].map(([prompt,options,why,ans=0,demo],i)=>({id:"nameless-"+this.stage+"-"+i,prompt,options,why,ans,demo,shuffle:true}));
    const quiz={type:"pick",count:1,rule:NAMELESS_LINES[this.stage-1],submitLabel:"回答"};
    if(this.stage===3&&!this.options.hasGiant?.())quiz.introHtml=namelessGiantIntro();
    const q={...quiz,items};
    this.s.clearAttacks();
    this.s.hero.setVelocityX(0);
    QuestUi.quiz(QUEST_QUIZ.pick.deal(q,0,this.failed),{quiz:q,room:this.quizRoom,pageIndex:this.stage-1,pageTotal:3,
      submit:(_state,res)=>{
        if(res.ok){QuestUi.close();playCue("quiz-ok");this.startStage();return}
        this.failed=[QuestUi.quizDeal[0].id];
        playCue("quiz-wrong");
        QuestUi.card(res.title,res.body,[["再試一題",()=>this.ask()],["先離開",()=>this.cancelQuiz()]]);
      },leave:()=>this.cancelQuiz()});
  }
  cancelQuiz(){
    this.phase="explore";this.stage=0;this.act=null;
    this.resetStones();this.fx.clear();this.sign.setVisible(false);this.tag.setVisible(false);
    this.boss.setPosition(this.center,this.ground);this.setPose("idle");
    this.syncTargets();QuestUi.bar(null,1);$("scr-game").classList.remove("quest-fight");this.tip();
  }
  startStage(){
    this.hp=NAMELESS_HP[this.stage-1];this.phase="fight";this.moveCount=0;
    this.s.mana=Math.max(50,this.s.mana);this.s.drawHud();
    $("scr-game").classList.add("quest-fight");
    $("roomBanner").hidden=true;
    QuestUi.bar(this.hp,this.hp,"無名骸骨　"+["一","二","三"][this.stage-1]+" / 三");
    if(this.stage===2){
      this.boss.setPosition(this.center,this.ground);this.setPose("gather");
      this.act={kind:"gather",stage:"act",age:0};zoneSfx("slab-grow");
    }else if(this.stage===3){
      this.resetStones();this.startMove("doors");
    }else this.rest(520);
    this.tip();
  }
  rest(duration=430){this.act={kind:"rest",stage:"wait",age:0,duration};this.sign.setVisible(false)}
  startMove(kind){
    const h=this.s.hero,b=this.boss,dir=Math.sign(h.x-b.x)||1;
    const a=this.act={kind,stage:"wind",age:0,dir,hit:false};
    if(kind==="doors"){
      a.from=this.doorSide;a.to=1-a.from;this.doorSide=a.to;
      a.wind=Math.max(3000,1000+1000*(this.doors[1]-this.doors[0])/(80*Math.min(...Object.values(JOBS).map(job=>job.speed))));
      a.dir=a.to>a.from?1:-1;
      b.setPosition(this.doors[a.from],this.ground);
      this.setPose("door-in",a.dir);zoneSfx("portal-in");
    }else{
      a.wind=NAMELESS_MOVES[kind].wind*(this.stage===1&&this.hp<=NAMELESS_HP[0]/2?.8:1); /* 第一階段半血後出手變快 */
      const x=b.x;
      if(kind==="swipe"){a.left=Math.min(x-dir*35,x+dir*282);a.right=Math.max(x-dir*35,x+dir*282)}
      else if(kind==="slam"){a.left=x-185;a.right=x+185}
      else{a.left=105;a.right=this.width-105}
      this.setPose(kind==="tall-slam"?"tall":"windup-"+kind,dir);playCue("foe-warn");
    }
    this.syncTargets();
  }
  announce(text,y=112,x=this.center){this.sign.setText(text).setPosition(x,y).setVisible(true)}
  drawWind(a,d){
    const g=this.fx,p=Math.min(1,a.age/a.wind);
    if(a.kind==="doors"){
      const from=this.doors[a.from],to=this.doors[a.to],n=Math.ceil((a.wind-a.age)/1000);
      this.announce(d.text+"　"+Math.max(1,n),119);
      dangerBand(g,Math.min(from,to)-55,GROUND_Y-d.high,Math.abs(to-from)+110,d.high+2,.35+.65*p); /* 紅帶＝整段都會撞到，高度就是要跳過的高度 */
      g.fillStyle(0xffd58c,.16+.13*p).fillCircle(to,GROUND_Y-126,37);
      g.lineStyle(3,0xffe3a0,.9).strokeCircle(to,GROUND_Y-126,26);
      return;
    }
    this.announce(d.text,133,this.stage===2?this.width*.27:this.center);
    const w=a.right-a.left;
    dangerBand(g,a.left,GROUND_Y-(d.high||34),w,(d.high||34)+2,.35+.65*p);
  }
  drawWeak(){
    const p=this.weakPoint();
    if(!p)return;
    const shake=this.act?.stage==="wind"&&this.stage===1&&!this.s.fxReduced;
    const w=(this.stage===2?35:26)+(shake?2*Math.sin(this.clock/29):0);
    const c=this.stage===2?0xf2dbb0:0xffdc87;
    this.fx.fillStyle(c,.13).fillCircle(p.x,p.y,w);
    this.fx.lineStyle(2,c,.92).strokeCircle(p.x,p.y,w);
    if(shake)for(const dir of [-1,1]){
      const x=p.x+dir*(w+8);
      this.fx.lineStyle(2,c,.7).lineBetween(x,p.y-10,x+dir*6,p.y-4).lineBetween(x+dir*6,p.y-4,x,p.y+3);
    }
  }
  hitHero(dmg,x,heavy=false){
    const s=this.s;
    s.readDashInput();
    /* 無敵、鐵壁先照原規則處理，石巨人只擋實際迫在眉睫的重招。 */
    const guard=s.dash?.hold==="guard"&&s.holdActive(s.time.now);
    if(heavy&&this.giantReady&&!guard&&!s.wolfSafe()&&s.time.now>=s.invulnUntil){
      this.giantReady=false;this.giantGuardUntil=this.clock+570;
      this.giantGuardX=Phaser.Math.Clamp(s.hero.x+(Math.sign(x-s.hero.x)||1)*42,128,this.width-128);
      zoneSfx("giant-stand");s.fxRing(this.giantGuardX,GROUND_Y-55,0xc7d2a2,1.35);
      this.announce("石巨人替你擋下了重砸！",131);
      return;
    }
    s.hurtHero(s.guardDmg(dmg),x);
  }
  touchBand(left,right,high){
    const h=this.s.heroHurtBox();
    return h.right>left&&h.left<right&&h.bottom>GROUND_Y-high&&h.top<GROUND_Y+4;
  }
  impact(a,d){
    const s=this.s;
    a.stage="act";a.age=0;
    this.sign.setVisible(false);
    this.setPose(a.kind==="doors"?"door-out":a.kind,a.dir);
    this.syncTargets();
    if(a.kind==="doors"){zoneSfx("portal-bounce");return}
    const x=this.boss.x;
    const pitch=a.kind==="tall-slam"?.83:1;
    playCue(a.kind==="swipe"?"foe-blade":"boss-heavy",pitch);
    s.fxShake(180,.004);
    if(a.kind==="swipe")s.fxDust(x+a.dir*140,GROUND_Y+2,.95,.5);
    else s.fxDust(x+a.dir*75,GROUND_Y+2,1.85,.7);
    if(this.touchBand(a.left,a.right,d.high))this.hitHero(d.dmg,x,a.kind!=="swipe");
  }
  update(_time,dt){
    this.roomLight?.update(_time,dt);
    if(!this.s.physics.world.isPaused&&!QuestUi.open)this.clock+=dt;
    this.drawProps(this.clock);
    if(!this.fighting||this.s.physics.world.isPaused||QuestUi.open)return;
    const a=this.act;
    if(!a)return;
    a.age+=dt;
    this.fx.clear();
    if(a.kind==="gather"){
      if(a.age>=920){
        this.setPose("tall");this.dropStones();this.rest(1000);
      }
    }else if(a.kind==="rest"){
      if(this.stage===1){
        const h=this.s.hero,b=this.boss,dx=h.x-b.x,dir=Math.sign(dx)||1;
        if(Math.abs(dx)>181){
          b.x=Phaser.Math.Clamp(b.x+dir*Math.min(Math.abs(dx)-181,124*dt/1000),182,this.width-182);
          this.setPose(Math.floor(a.age/156)%2?"walk-2":"walk-1",dir);
        }else this.setPose("idle",dir);
        if(a.age>=a.duration&&(Math.abs(h.x-b.x)<=195||a.age>=2200))
          this.startMove(this.moveCount++%2?"slam":"swipe");
      }else if(a.age>=a.duration){
        this.startMove(this.stage===2?"tall-slam":"doors");
      }
    }else this.stepMove(a);
    this.syncTargets();this.drawWeak();
    this.s.bossShadow.x=this.boss.x;
  }
  stepMove(a){
    const d=NAMELESS_MOVES[a.kind];
    if(a.stage==="wind"){
      this.drawWind(a,d);
      if(a.age>=a.wind)this.impact(a,d);
      return;
    }
    if(a.stage==="act"){
      if(a.kind==="doors"){
        const from=this.boss.x,goal=this.doors[a.to],p=Math.min(1,a.age/d.act);
        this.boss.x=Phaser.Math.Linear(this.doors[a.from],goal,p);
        if(!a.hit&&this.touchBand(Math.min(from,this.boss.x)-55,Math.max(from,this.boss.x)+55,d.high)){
          a.hit=true;this.hitHero(d.dmg,this.boss.x,false);
          if(!this.fighting)return;
        }
      }else if(a.age<d.act){
        const k=1-a.age/d.act;
        this.fx.fillStyle(0xffbe8b,.36*k).fillRect(a.left,GROUND_Y-11,a.right-a.left,11);
      }
      if(!this.fighting||a.age<d.act)return;
      a.stage="rest";a.age=0;
      this.setPose(a.kind==="doors"?"door-in":a.kind==="tall-slam"?"tall":a.kind==="slam"?"stunned":"gather",a.dir);
      return;
    }
    if(a.stage==="open"){
      if(a.age>=3000){this.tagReturn={x:this.doors[a.to],at:this.clock};zoneSfx("portal-bounce");this.rest(420)}
      return;
    }
    if(a.age>=d.rest){if(this.stage===2)this.setPose("tall");this.rest()}
  }
  hang(i){
    const a=this.act;
    if(a?.kind!=="doors"||a.stage!=="wind"||i!==a.to)return;
    a.stage="open";a.age=0;
    this.boss.x=this.doors[i]-a.dir*107;
    this.setPose("stunned",a.dir);this.syncTargets();
    this.fx.clear();zoneSfx("name-tag-set");
    this.announce("「拾骨……是我的名字。」",123);
  }
  /* 只在實際命中指定部位時扣階段血。同一招一次結算，大絕用固定傷害。 */
  receiveHit(hit,target,face,impact){
    if(!this.fighting||!target.body.enable||impact==="proc"||hit?.namelessLanded)return;
    const weak=target===this.boss;
    if(weak&&!this.weakPoint())return;
    if(hit)hit.namelessLanded=true;
    const great=hit?.ultimate||hit?.quake||hit?.starWave!==undefined;
    const dmg=weak?(this.stage===2?(great?6:4):great?5:3):(great?2:1);
    this.hp=Math.max(0,this.hp-dmg);this.boss.setData("hp",this.hp);
    const s=this.s,p=weak?this.weakPoint():target.body.center;
    s.fxSpark(p.x-face*12,p.y,weak?1.35:.75,weak?0xffe0a0:0xc4b5a2);
    s.fxHitstop(weak?56:34);
    playSfx("hit",{src:s.hitSource(impact),stage:hit?.stage||0,killed:false});
    s.floatText(p.x,p.y-33,"−"+dmg,weak?"#ffe1a0":"#dbcabb",weak?25:19);
    QuestUi.bar(this.hp,NAMELESS_HP[this.stage-1]);
    if(this.hp)return;
    if(this.stage===3){this.win();return}
    this.stage++;
    this.failed=[];this.sign.setVisible(false);
    this.ask();
  }
  dropStones(){
    this.stones=[
      {id:"large",size:"lg",x:this.center-222,w:102,h:58},
      {id:"medium",size:"md",x:this.center-8,w:84,h:49},
      {id:"small",size:"sm",x:this.center+167,w:67,h:38}
    ];
    for(const [i,item] of this.stones.entries()){
      item.y=GROUND_Y;
      item.falling=this.clock+500+i*105;
      const key="nameless-stone-"+item.size;
      item.sprite=this.s.add.image(item.x,118,this.s.textures.exists(key)?key:zoneStandIn(this.s,item.w,item.h))
        .setOrigin(.5,1).setDisplaySize(item.w,item.h).setDepth(8.4);
      item.onReturn=()=>{
        if(this.held!==item)return;
        this.held=null;
        if(item.wasStacked){item.stacked=true;this.stack.push(item);this.syncStack()}
      };
    }
    this.announce("疊高一點，就搆得到牠的頭。",132,this.width*.27);
  }
  stoneSlot(){
    const item=this.held,top=this.stackTop,h=this.s.hero;
    if(this.stack.length!==this.stones.indexOf(item)||Math.abs(h.x-this.stackX)>87||Math.abs(h.body.bottom-top)>164)return null;
    return {id:"nameless-"+item.id,x:this.stackX,y:top,base:top};
  }
  pickStone(item){
    if(this.held||this.s.time.now<this.s.atkPoseUntil||!Carry.pick(this,item))return;
    item.wasStacked=item.stacked;
    if(item.stacked){this.stack.pop();item.stacked=false;this.syncStack()}
    this.held=item;
    this.s.clearAttacks();this.s.queuedDash=0;
  }
  releaseStone(play,slot=null){
    const item=this.held;
    if(!item)return;
    if(!play){Carry.cancel();return}
    const s=this.s,aim=slot||{x:Phaser.Math.Clamp(s.hero.x+s.face*56,146,this.width-146),y:GROUND_Y};
    if(!Carry.drop(this,aim,()=>this.syncStack()))return;
    this.held=null;item.wasStacked=false;
    item.x=aim.x;item.y=aim.y;
    if(slot){
      item.stacked=true;this.stack.push(item);
    }
  }
  syncStack(){
    const p=this.stonePlatform,settled=this.stack.filter(stone=>!stone.landing);
    p.y=GROUND_Y-settled.reduce((h,stone)=>h+stone.h,0)+10;
    p.body.updateFromGameObject();p.body.enable=settled.length>0;
  }
  resetStones(){
    this.releaseStone(false);
    for(const item of this.stones){item.landing?.remove();item.sprite.destroy()}
    this.stones=[];this.stack=[];this.syncStack();this.stonesArt.clear();
  }
  drawStone(g,x,y,w,h){
    const pts=[{x:x-w*.5,y},{x:x-w*.42,y:y-h*.69},{x:x-w*.23,y:y-h},
      {x:x+w*.32,y:y-h*.91},{x:x+w*.48,y:y-h*.5},{x:x+w*.44,y}];
    g.fillStyle(0x625953,1).fillPoints(pts,true);
    g.lineStyle(2,0xaa9881,1).strokePoints(pts,true);
    g.lineStyle(2,0x8e7f70,.9).lineBetween(x-w*.38,y-h*.59,x+w*.33,y-h*.7);
  }
  drawProps(time){
    const g=this.stonesArt.clear(),h=this.s.hero;
    for(const o of this.stones){
      if(!o.falling)continue;
      const progress=1-Phaser.Math.Clamp((o.falling-time)/500,0,1);
      o.sprite.y=Phaser.Math.Linear(118,o.y,progress*progress);
      if(progress===1){o.falling=0;zoneSfx("stone-put-"+o.size);this.s.fxDust(o.x,o.y+4,.75,.48)}
    }
    const slot=this.held&&this.stoneSlot();
    if(slot)g.lineStyle(3,0xffe7ae,.9).lineBetween(slot.x-38,slot.y-5,slot.x+38,slot.y-5);
    const a=this.act,tag=this.tag,orn=this.ornament.clear();
    const hooks=this.phase==="fight"&&this.stage===3;
    for(const hook of this.hooks)hook?.setVisible(hooks);
    if(hooks)for(const [i,x] of this.doors.entries()){
      const active=a?.to===i&&a.stage==="wind",y=GROUND_Y-126;
      const hook=this.hooks[i];
      if(hook)hook.setAlpha(active?1:.72);
      else{
        orn.lineStyle(3,active?0xffffc6:0xba9d76,active?1:.72).strokeCircle(x,y,9);
        orn.lineBetween(x,y+8,x,y+20).lineBetween(x,y+20,x+7,y+20);
      }
    }
    const named=this.phase==="finale"||this.phase==="won"||this.phase==="explore"&&this.cleared;
    tag.setVisible(hooks||named);
    if(named){
      const chest=this.point(543,412);tag.setPosition(chest.x,chest.y);
    }else if(hooks&&a?.stage==="open")tag.setPosition(this.doors[a.to],GROUND_Y-106);
    else if(hooks){
      const x=h.x-this.s.face*32,y=h.body.bottom-105,ret=this.tagReturn;
      if(ret&&time-ret.at<360){
        const p=Math.max(0,(time-ret.at)/360);
        tag.setPosition(Phaser.Math.Linear(ret.x,x,p),Phaser.Math.Linear(GROUND_Y-106,y,p)-65*Math.sin(Math.PI*p));
      }else{this.tagReturn=null;tag.setPosition(x,y-2)}
    }
    const blocking=time<this.giantGuardUntil;
    this.guardGiant?.setVisible(blocking);
    if(blocking){
      const x=this.giantGuardX,y=GROUND_Y+2;
      if(this.guardGiant)this.guardGiant.setX(x).setAlpha(Math.min(1,(this.giantGuardUntil-time)/180));
      else{
        this.drawStone(orn,x,y,93,143);
        orn.lineStyle(3,0xdbd8ae,.8).lineBetween(x-40,y-120,x+38,y-119);
      }
    }
  }
  onDown(){
    this.phase="down";this.act=null;this.syncTargets();this.fx.clear();
    this.sign.setVisible(false);this.resetStones();this.tag.setVisible(false);
  }
  lost(quiet){
    this.phase="lost";
    QuestUi.bar(null,1);
    if(quiet){SaveLamp.fell(this.key,this.stage);save(true);return} /* 回存檔點：記下打到第幾段 */
    QuestUi.card("倒下了", "<p>歇一下，就能從這一段接著打，答過的題不用再答。</p>",
      [["重新挑戰",()=>{QuestUi.close();this.restart(this.stage)}],["回前廳",()=>this.leave()]]);
  }
  win(){
    this.phase="finale";this.act=null;this.syncTargets();this.fx.clear();
    this.sign.setVisible(false);this.resetStones();
    this.setPose("fall");QuestUi.bar(null,1);
    const s=this.s;
    if(typeof SfxWorld!=="undefined")SfxWorld.foe("nameless",true,s.time.now,1,true);
    s.hero.setVelocityX(0);s.clearAttacks();
    const w=this.world;
    if(typeof SaveLamp!=="undefined")SaveLamp.cleared(this.key);
    const first=!w.solved.includes(this.winFlag); /* v97 第一次打贏：結算前提燈少女的光回來一下 */
    if(first&&typeof StoryBeats!=="undefined")StoryBeats.prepareEpilogue(s);
    if(first){
      w.solved.push(this.winFlag);
      S.clues.push("無名骸骨・"+NAMELESS_LESSON);
      this.options.onWin?.({room:this,letterLine:NAMELESS_LETTER});
      save(true);renderClues();
    }
    s.time.delayedCall(700,()=>{
      this.boss.x=Phaser.Math.Clamp(this.boss.x,310,this.width-310);
      this.setPose("name-found");
      zoneSfx("name-tag-set",.81);
      const done=()=>this.result();
      QuestUi.say("statue","原來我一直少了開頭。",
        typeof StoryBeats!=="undefined"?()=>StoryBeats.epilogue(s,first,done):done,this.quizRoom);
    });
  }
  result(){
    this.phase="won";
    $("scr-game").classList.remove("quest-fight");
    const got=this.rewardLines?`<ul class="q-got">${this.rewardLines.map(t=>`<li>${htmlText(t)}</li>`).join("")}</ul>`:"";
    QuestUi.card("拾骨找回了名字",`${got}<p>${htmlText(NAMELESS_LESSON)}</p>`,
      [[this.exit?"回前廳":"離開",()=>this.leave()]],"is-result");
  }
}
