"use strict";
/* v94 存檔燈與「倒下回存檔點」。存檔點＝月光泉（喝一次）或走到過的存檔燈，記在大地圖存檔 castle.savepoint；
   點亮過的燈記在 castle.lamps。沒有 savepoint 的舊存檔照原本的規則走（最近的歇腳間，沒有就本房入口）。

   燈位全在下面這張表：房間代號 → x（站在地面上）。插新房、搬燈都只改這裡。
   地圖編輯器搬過的燈記在那間房的 savelamp:{x,y}（map-edits.js 套上去），比這張表優先；別的檔一律用 saveLampX、saveLampBase 問。
   有機關要解的房間（右上角有「重置」的那種）不放燈：地上已經站滿桿子和轉盤，燈夾在中間像沒用的擺設（使用者 2027-01-01）。
   那幾間改成一走進去就自動記住，倒下照樣從表上的 x 站起來。
   位置要避開機關、門、缺口、地洞、升降籠和怪的出生點（tests/savelamp-v94.test.cjs 會掃）。 */
const SAVE_LAMPS={
  /* 城門：前廳、伏擊房旁、守衛房前一間，另加中央前庭 */
  bridge:400,court:385,water1:1010,engine3:205,
  rampart:1110,catacomb:980,rooftops:460,clockhall:1225,
  /* 城牆外壁：中層右段，往上層去的路上（高度在 SAVE_LAMP_BASE） */
  outerwall:2200,
  "sort-field":2130,"reply-field":250,"stack-field":420, /* v97 探索場地；燈在高處的房間在房間資料寫 lampBase */
  /* 信使大廳、地圖室、分揀室、回信室：前廳、伏擊房前一間、守衛房前一間 */
  "hall-1":1420,"hall-r1":2340,"hall-r3":1290,"hall-5":150,"hall-8":1830,mailtower:300,stardome:200,
  "map-1":455,"map-5":140,"map-8":1920,
  "map-r1":1950,"map-r2":1720,"map-r3":1380,"map-r4":2100,
  "sort-1":1420,"sort-5":1600,"sort-8":1580,
  "reply-1":505,"reply-5":505,"reply-8":1215,
  /* 分揀室跑圖房（v94） */
  "sort-r1":2460,"sort-r2":1060,"sort-r3":1565,"sort-r4":1730,
  "reply-r1":735,"reply-r2":1600,"reply-r3":1080,"reply-r4":1700,
  /* 主幹與第 1 章 */
  "trunk-hall":1290,"ch1-fork":650,"ch1-ante":1075,
  "stack-1":1400,"stack-7":125,"stack-8":125,
  "frames-1":660,"frames-5":90,"frames-8":280,
  "giant-1":630,"giant-5":200,"giant-8":140,
  /* 第 1 章跑圖房：高潮之前一盞 */
  "stack-r1":2660,"stack-r2":1850,"frames-r1":1150,"frames-r2":1620,"giant-r1":540,"giant-r2":1250
};
/* 放在高層石台上的燈：房間代號 → 燈座的高度（石台的 top；探索場地的上層可以是負的）。沒列在這裡的都站在地面 */
const SAVE_LAMP_BASE={outerwall:120};
const saveLampX=room=>ZONES.rooms[room]?.savelamp?.x??SAVE_LAMPS[room];
const saveLampBase=room=>ZONES.rooms[room]?.savelamp?.y??SAVE_LAMP_BASE[room]??ZONES.rooms[room]?.lampBase??GROUND_Y;
/* reach＝左右多近算走到；above／below＝腳底離燈座多高多低以內（在別層跳過去不算） */
const SAVE_LAMP={reach:46,stand:40,above:130,below:30,h:124,fall:1100,fallCalm:500,fallOld:1600,fallOldCalm:900,skipAfter:250};

/* 正式圖亮／暗各一張（tools/savelamp-art.py 合成），跟房間的圖一起載；沒載到就用程式畫的那盞頂著 */
const SAVE_LAMP_ART={on:"assets/hd94/props/savelamp-on.webp",off:"assets/hd94/props/savelamp-off.webp"};
const saveLampArt=room=>SAVE_LAMPS[room]===undefined?[]:Object.entries(SAVE_LAMP_ART).map(([k,u])=>["save-lamp-"+k,u]);
/* 程式畫的替身：燈座、鐵柱、燈籠與月牙頂飾，亮不亮只換玻璃和光 */
class SaveLampPost{
  constructor(room,x){
    const s=this.s=room.s;this.room=room;this.x=x;this.base=saveLampBase(room.key);this.lastX=s.hero.x;
    this.inside=s.cfg?.at==="rest"; /* 剛從歇腳間回來就落在燈旁：不算走到燈，免得把剛喝過泉水的存檔點蓋掉 */
    this.lit=!!Castle.world().lamps?.includes(room.key);
    const add=Phaser.BlendModes.ADD,y=this.base,top=y-SAVE_LAMP.h;
    this.pool=s.add.image(x,y+2,"dress-glow").setBlendMode(add).setTint(0x9fd8ff).setDepth(3.2).setDisplaySize(150,30);
    this.halo=s.add.image(x,y-92,"dress-glow").setBlendMode(add).setTint(0xaee0ff).setDepth(5.55);
    const g=s.add.graphics().setDepth(5.6);
    g.fillStyle(0x000000,.4).fillEllipse(x,y+3,58,9);
    if(s.textures.exists("save-lamp-on")&&s.textures.exists("save-lamp-off")){
      this.post=s.add.image(x,y+4,"save-lamp-off").setOrigin(.5,1).setScale(.5).setDepth(5.61);
      this.art=g;this.draw();this.shine(0);return;
    }
    g.fillStyle(0x3a4064,1).fillRoundedRect(x-21,y-10,42,13,3);
    g.fillStyle(0x4d547e,1).fillRoundedRect(x-15,y-19,30,10,3);
    g.fillStyle(0x222742,1).fillRect(x-4,y-72,8,54);
    g.fillStyle(0x59618e,1).fillRect(x-4,y-72,2,54);
    g.fillStyle(0x2d3353,1).fillRoundedRect(x-9,y-48,18,6,2).fillRoundedRect(x-16,y-77,32,7,2);
    g.fillStyle(0x222742,1).fillTriangle(x-21,y-106,x+21,y-106,x,top+8);
    g.fillStyle(0x59618e,1).fillRect(x-21,y-108,42,3);
    /* 頂上的月牙：外弧接內弧的實心彎月，往後仰一點（只畫描邊會像字母） */
    const moon=[],point=(r,dx,deg)=>{const a=Phaser.Math.DegToRad(deg),px=dx+r*Math.cos(a),py=r*Math.sin(a),t=-.6;
      moon.push({x:x+px*Math.cos(t)-py*Math.sin(t),y:top+1+px*Math.sin(t)+py*Math.cos(t)})};
    for(let d=40;d<=320;d+=20)point(8,0,d);
    for(let d=290;d>=70;d-=20)point(6.4,3.4,d);
    g.fillStyle(0xf0dc9c,1).fillPoints(moon,true);
    this.glass=s.add.graphics().setDepth(5.62);
    this.art=g;this.draw();this.shine(0);
  }
  draw(){
    if(this.post){this.post.setTexture(this.lit?"save-lamp-on":"save-lamp-off");return}
    const g=this.glass,x=this.x,y=this.base,lit=this.lit;
    const pane=[{x:x-16,y:y-104},{x:x+16,y:y-104},{x:x+11,y:y-77},{x:x-11,y:y-77}];
    g.clear().fillStyle(lit?0xd6f1ff:0x2a3152,lit?1:.95).fillPoints(pane,true);
    if(lit)g.fillStyle(0xffffff,.95).fillEllipse(x,y-90,13,18);
    else g.fillStyle(0x8fa8d8,.28).fillEllipse(x-5,y-94,5,11);
    g.lineStyle(2,lit?0x6fa8d8:0x59618e,1).strokePoints(pane,true,true).lineBetween(x,y-104,x,y-77);
  }
  shine(time){
    const wave=this.s.fxReduced?0:Math.sin(time/340),k=this.lit?1:0;
    this.halo.setAlpha(k?.62+.1*wave:.26+.08*wave).setScale(k?3.1+.15*wave:1.7);
    this.pool.setAlpha(k?.55:0);
  }
  update(time){
    const s=this.s,h=s.hero,from=this.lastX,x=h.x;this.lastX=x;
    this.shine(time);
    if(this.lit&&!s.fxReduced&&Math.random()<.02)s.fxBurst(this.x,this.base-92,{n:1,dir:-Math.PI/2,spread:.7,speed:[14,40],grav:-20,colors:[0xffffff,0xbfe0ff],ttl:[800,1400],scale:.7,shrink:.4,alpha:.7});
    if(s.dead)return;
    const bottom=h.body.bottom,R=SAVE_LAMP.reach;
    /* 狼衝一步跨很遠：看這一步掃過的範圍 */
    const near=Math.min(from,x)<=this.x+R&&Math.max(from,x)>=this.x-R&&bottom>this.base-SAVE_LAMP.above&&bottom<this.base+SAVE_LAMP.below;
    if(near&&!this.inside){Talents.refill();this.touch()} /* 先恢復「不倒」再存檔，存下來的才是恢復後的 */
    this.inside=near;
  }
  touch(){
    const s=this.s,room=this.room,cw=Castle.world(),first=!this.lit,sp=cw.savepoint;
    const moved=sp?.kind!=="lamp"||sp.room!==room.key;
    if(!first&&!moved)return;
    cw.savepoint={kind:"lamp",zone:room.zoneId,room:room.key};
    if(!first){save();flushAuto();return}
    this.lit=true;(cw.lamps||=[]).push(room.key);this.draw();
    playCue("save-chime");
    s.fxRing(this.x,this.base-90,0xbfe0ff,1.6);
    s.fxBurst(this.x,this.base-90,{n:s.fxReduced?6:16,dir:-Math.PI/2,spread:2.6,speed:[60,200],grav:-40,colors:[0xffffff,0xbfe0ff,0x7fc4ff],ttl:[500,1000],scale:1.1,shrink:.4});
    save(true);journalSaved("已存檔");
  }
}

/* 這一間有盤面要解＝不畫燈（解開以後也不畫，免得忽然多一盞） */
const saveLampQuiet=room=>!!room.data?.solve&&!room.data.noReset;
/* 不畫燈的存檔點：進門就算走到 */
class SaveLampDoor{
  constructor(room,x){
    const cw=Castle.world(),sp=cw.savepoint,first=!cw.lamps?.includes(room.key);
    this.x=x;this.lit=true;this.quiet=true;Talents.refill();
    if(!first&&sp?.kind==="lamp"&&sp.room===room.key)return;
    cw.savepoint={kind:"lamp",zone:room.zoneId,room:room.key};
    if(first)(cw.lamps||=[]).push(room.key);
    save(true);if(first)journalSaved("已存檔");else flushAuto();
  }
  update(){}
}

const SaveLamp={
  pending:false, /* 正在倒下回存檔點：到了新房間要站穩、出光 */
  attach(room){
    const x=saveLampX(room.key);
    this.arrived(room.s);
    if(x===undefined||typeof Castle==="undefined")return null;
    return saveLampQuiet(room)?new SaveLampDoor(room,x):new SaveLampPost(room,x);
  },
  arrived(s){
    if(!this.pending)return;this.pending=false;
    s.invulnUntil=s.time.now+2000;s.fxPillar(s.hero.x,.9);playCue("hero-revive");
    setMsg("回到存檔點，血和魔力補滿了。",true);
  },
  /* 月光泉喝過：存檔點跟著歇腳紀錄走 */
  spring(){
    const cw=Castle.world(),r=cw.rest;
    if(r?.room)cw.savepoint={kind:"spring",zone:r.zone,room:r.room};
  },
  /* 現在可以回去的存檔點；沒有、或那一區被老師關了＝null（照舊規則） */
  spot(){
    if(typeof CASTLE==="undefined"||!CASTLE.on||typeof Castle==="undefined")return null;
    const sp=Castle.world().savepoint;
    if(!sp||Castle.resolveTarget(sp.zone,sp.room).fallback)return null;
    return sp.kind==="spring"||SAVE_LAMPS[sp.room]!==undefined?sp:null;
  },
  /* 倒下演出：時間到就起來，按任何鍵或點畫面可以跳過 */
  fall(s,quick,done){
    const C=SAVE_LAMP,ms=quick?(s.fxReduced?C.fallCalm:C.fall):(s.fxReduced?C.fallOldCalm:C.fallOld);
    const armed=performance.now()+C.skipAfter;let over=false;
    const off=()=>{over=true;removeEventListener("keydown",skip,true);removeEventListener("pointerdown",skip,true);s.events.off("shutdown",off)};
    const go=()=>{if(over)return;off();done()};
    const skip=e=>{if(!e.repeat&&performance.now()>=armed&&!s.scene.isPaused())go()};
    addEventListener("keydown",skip,true);addEventListener("pointerdown",skip,true);
    s.events.once("shutdown",off);
    s.time.delayedCall(ms,go);
  },
  /* 回存檔點：血魔補滿、怪重生；解開的謎題、鑰匙、寶箱、裝備、經驗、考驗通過都在存檔裡，不動 */
  respawn(s,sp){
    const hp=s.maxhp,mana=s.maxMana||100,arena=!!s.bossFight;
    s.quest?.lost?.(true); /* 敗北次數、手上的東西、機關歸位照算，只是不跳選單 */
    s.dead=false;s.hp=hp;s.mana=mana;
    CastleRun.mobRespawn.clear();Castle.resetPhoenix();
    resetBattleInput();
    if(arena){bossArenaOn=false;BossUi.hide()}
    this.pending=true;
    if(sp.kind==="spring"){
      enterRest(REST_ROOM.font-110,sp.zone===CASTLE.trunkZone?{zone:CASTLE.trunkStart,at:"restDoor"}:ZONES.rooms[sp.room]?.restBack||{zone:sp.room,at:"rest"});
      return;
    }
    const zone=Castle.zone(sp.zone);
    journalLocation(zone?.stageId||sp.zone);
    Zones.enter(sp.room,"",{hp,mana,startX:saveLampX(sp.room)+SAVE_LAMP.stand,startY:saveLampBase(sp.room)}); /* 站在燈旁，不把燈整個擋住 */
  },
  /* 第 1 章 Boss：倒下時正在打第幾段（那一段的題已經答對），回來直接接著打 */
  fell(room,stage){if(stage>0)Castle.world().fallen={room,stage}},
  resume(room){const f=Castle.world().fallen;return f?.room===room?f.stage:0},
  cleared(room){const cw=Castle.world();if(cw.fallen?.room===room)delete cw.fallen}
};
