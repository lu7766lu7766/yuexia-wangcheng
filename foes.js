"use strict";
/* v81 怪物的真動作圖：每隻怪一張圖集，一格一個姿勢（預備、出手、收招、受傷、暈倒…），不再拿同一張圖平移旋轉。
   圖集由 tools/foe-pack.py 產生；w、h＝一格大小，foot＝腳底線，stature＝站姿高（不同姿勢用同一個比例，身體大小才會一致）。
   s＝小怪用的小張圖集，格子順序相同。圖都朝左，往右時水平翻轉。缺圖時整隻怪退回原本的單張圖。 */
const FOE_ART={
  gargoyle:{file:"foe-gargoyle.webp",w:828,h:592,cols:4,foot:587,stature:500,names:["idle","flyup","flymid","flydown","dive","run1","run2","raise","slam","swipe","stun","hurt","perch"],s:{file:"foe-gargoyle-s.webp",w:376,h:269,foot:265,stature:224}},
  imp:{file:"foe-imp.webp",w:744,h:577,cols:4,foot:573,stature:500,names:["flyup","flymid","flydown","wind","throw","cast","crouch","pounce","stun","hurt"],s:{file:"foe-imp-s.webp",w:338,h:263,foot:259,stature:224}},
  grimoire:{file:"foe-grimoire.webp",w:892,h:487,cols:4,foot:483,stature:500,names:["open","half","cast","bite","shut","fling","stun","hurt"],s:{file:"foe-grimoire-s.webp",w:402,h:222,foot:218,stature:224}},
  skeleton:{file:"foe-skeleton.webp",w:754,h:553,cols:4,foot:548,stature:500,names:["idle","walk1","walk2","raise","slash","thrust","ready","command","windup","toss","stun","hurt"],s:{file:"foe-skeleton-s.webp",w:342,h:251,foot:247,stature:224}},
  ink:{file:"foe-ink.webp",w:850,h:669,cols:4,foot:661,stature:500,names:["drift","raise","strike","sweep0","sweep","cast","stun","hurt"]}
};
const FOE_DIR="assets/hd81/";
/* 小怪：[姿勢順序, 每秒幾格, 重複]。出手那一格要對上扣血時間（石像鬼 210 毫秒，其餘 320 毫秒） */
const FOE_MOBS={
  sk:{art:"skeleton",walk:[["walk1","idle","walk2","idle"],7,-1],attack:[["raise","raise","raise","slash","slash","ready"],10,0],hurt:[["hurt","hurt"],8,0],die:[["hurt","stun"],7,0],
    wind:[["raise"],1,-1],go:[["slash"],1,-1],rest:[["slash","ready"],4,0]},
  gargoyle:{art:"gargoyle",walk:[["flyup","flymid","flydown","flymid"],8,-1],attack:[["raise","raise","swipe","swipe","flymid"],10,0],hurt:[["hurt","hurt"],8,0],die:[["hurt","stun"],7,0],
    wind:[["flyup","flymid"],22,-1],go:[["dive"],1,-1],rest:[["slam","stun"],3,0]},
  imp:{art:"imp",walk:[["flyup","flymid","flydown","flymid"],10,-1],attack:[["crouch","crouch","crouch","pounce","pounce","flymid"],10,0],hurt:[["hurt","hurt"],8,0],die:[["hurt","stun"],7,0],
    wind:[["crouch"],1,-1],go:[["pounce"],1,-1],rest:[["stun"],1,-1]},
  grimoire:{art:"grimoire",walk:[["open","half","open","cast"],6,-1],attack:[["shut","shut","shut","bite","bite","open"],10,0],hurt:[["hurt","hurt"],8,0],die:[["hurt","stun"],7,0],
    wind:[["cast"],1,-1],go:[["fling"],1,-1],rest:[["fling","half"],3,0]}
};
/* 守衛每招每段的姿勢。字串＝固定一格；[格…, 毫秒]＝循環；{seq:[[格,毫秒]…]}＝依序，最後一格停住。
   late＝預備的後段（快出手了）；其餘鍵對應招式裡的 stage 或 sub。 */
const FLAP=["flyup","flymid","flydown","flymid",120],FLAP_FAST=["flyup","flymid","flydown","flymid",70];
const FOE_ACTS={
  gargoyle:{perch:"perch",rest:FLAP,roar:"raise",hurt:"hurt",down:"stun",leap:"flyup",land:"slam",
    dive:{wind:FLAP_FAST,late:"flyup",act:"dive",open:{seq:[["slam",480],["stun",0]]}},
    charge:{wind:"run2",act:["run1","run2",105],open:{seq:[["hurt",260],["stun",0]]}},
    slam:{wind:"raise",act:"slam",open:{seq:[["slam",620],["stun",0]]}},
    strike:{wind:["run1","run2",150],raise:"raise",hit:"swipe",open:{seq:[["swipe",280],["idle",0]]}}},
  imp:{perch:"crouch",rest:FLAP_FAST,roar:"cast",hurt:"hurt",down:"stun",
    letters:{wind:"wind",act:["throw","wind",360],open:{seq:[["throw",300],["crouch",0]]}},
    letterRain:{wind:FLAP_FAST,late:"cast",act:"cast",open:{seq:[["crouch",300],["stun",0]]}},
    pounce:{wind:FLAP_FAST,late:"crouch",act:"pounce",open:"stun"},
    strike:{wind:["flydown","flymid",110],raise:"crouch",hit:"pounce",open:{seq:[["pounce",220],["crouch",0]]}}},
  grimoire:{perch:"half",rest:["open","half",260],roar:"cast",hurt:"hurt",down:"stun",
    inkPillars:{wind:"half",late:"cast",act:"cast",open:{seq:[["half",300],["stun",0]]}},
    pageBoomerang:{wind:"shut",late:"half",act:{seq:[["fling",560],["open",420],["half",420],["open",420],["half",420],["open",0]]},open:"half"},
    pageRush:{wind:"shut",act:["bite","shut",150],open:{seq:[["hurt",260],["stun",0]]}},
    strike:{wind:["open","half",110],raise:"shut",hit:"bite",open:"half"}},
  skeleton:{perch:"idle",rest:["walk1","idle","walk2","idle",150],still:"idle",roar:"command",hurt:"hurt",down:"stun",
    stampDrop:{wind:"command",act:"command",open:{seq:[["toss",260],["ready",0]]}},
    boneThrow:{wind:"windup",act:{seq:[["toss",300],["windup",250],["toss",0]]},open:{seq:[["toss",260],["ready",0]]}},
    swordDash:{wind:"ready",run:"thrust",raise:"raise",slash:"slash",open:{seq:[["slash",420],["stun",0]]}},
    strike:{wind:["walk1","idle","walk2","idle",90],raise:"raise",hit:"slash",open:{seq:[["slash",260],["ready",0]]}}},
  ink:{perch:"drift",rest:"drift",roar:"cast",hurt:"hurt",down:"stun",
    quillRain:{wind:"raise",act:["raise","strike",350],open:{seq:[["strike",280],["drift",0]]}},
    inkWave:{wind:"raise",late:"sweep0",act:"sweep",open:{seq:[["sweep",420],["drift",0]]}},
    rogueRune:{wind:"cast",act:"cast",open:{seq:[["hurt",280],["stun",0]]}},
    strike:{wind:"drift",raise:"raise",hit:"strike",open:{seq:[["strike",280],["sweep0",0]]}}}
};
function foePose(spec,t){
  if(!spec||typeof spec==="string")return spec||null;
  if(Array.isArray(spec)){const ms=spec.at(-1);return spec[Math.floor(t/ms)%(spec.length-1)]}
  for(const [name,ms] of spec.seq){if(!ms||t<ms)return name;t-=ms}
  return spec.seq.at(-1)[0]
}
function foeFrame(kind,name){return FOE_ART[kind]?.names.indexOf(name)??-1}

/* ===== 首次載入瘦身：小怪動作圖只抓這一間／這一場會出場的種類 ===== */
function roomFoes(key){
  const r=typeof ZONES!=="undefined"?ZONES.rooms[key]:null;
  return [...new Set([...key==="cloud-pier"?["skeleton"]:[], /* 雲渡口第一堂課的陪練 */
    ...r?.foes||[], /* 機關自己叫怪的房間（spawnMobs 寫在機關裡）要在房間資料宣告 foes:[種類] */
    ...[...r?.mobs||[],...r?.ambush?.mobs||[],...(r?.things||[]).flatMap(t=>t.mobs||[])].map(m=>m[1])])];
}
function sceneFoes(cfg){
  if(cfg.mode==="quest")return cfg.zone?roomFoes(cfg.zone):[];
  return cfg.mode==="boss"?[]:Object.keys(FOE_ART).filter(k=>FOE_ART[k].s); /* 舊長廊、獎勵戰：四種都會出現 */
}
/* 動作圖集載不到時的舊單張圖 */
const FOE_BACKUP={skeleton:["skeleton","assets/hd50/enemy-skeleton.webp"],grimoire:["enemy-grimoire","assets/hd12/enemy-grimoire.webp"],gargoyle:["enemy-gargoyle","assets/hd12/enemy-gargoyle.webp"],imp:["enemy-letter-imp","assets/hd12/enemy-letter-imp.webp"]};

/* ===== 接上 BattleScene ===== */
const FOE_SCENE={
  /* 小怪用小張圖集（foe-<怪>-s），守衛戰才載入大張 */
  loadFoes(load){
    const guard=this.cfg.mode==="quest"?questRoomData(this.cfg.questId)?.boss?.pose:null;
    if(guard&&FOE_ART[guard])load("foe-"+guard,FOE_DIR+FOE_ART[guard].file);
    for(const kind of sceneFoes(this.cfg))load("foe-"+kind+"-s",FOE_DIR+FOE_ART[kind].s.file);
  },
  foeSheet(kind,small){
    const A=FOE_ART[kind],c=small?A?.s:A,key="foe-"+kind+(small?"-s":"");
    if(!c||!this.textures.exists(key))return null;
    const tex=this.textures.get(key),img=tex.getSourceImage();
    if(img.width<c.w*A.cols)return null; /* 載入失敗的替代圖 */
    if(!tex.has("p0"))A.names.forEach((n,i)=>tex.add("p"+i,0,(i%A.cols)*c.w,Math.floor(i/A.cols)*c.h,c.w,c.h));
    return tex
  },
  /* 小怪動畫。成功回傳 true，之後不必再做程式擺動的假動作 */
  makeFoeMob(pre){
    const M=FOE_MOBS[pre],A=FOE_ART[M?.art],tex=A&&this.foeSheet(M.art,true);if(!tex)return false;
    for(const act of ["walk","attack","hurt","die","wind","go","rest"]){
      const [names,rate,repeat]=M[act],id=pre+"-"+act;
      if(this.anims.exists(id))this.anims.remove(id);
      this.anims.create({key:id,frames:names.map(n=>({key:tex.key,frame:"p"+A.names.indexOf(n)})),frameRate:rate,repeat});
    }
    return true
  },
  /* 站姿高 mh 的小怪：位置仍以身體中心為準，腳底線與原本相同 */
  fitFoeMob(m,pre,mh){
    const c=FOE_ART[FOE_MOBS[pre]?.art]?.s;
    if(!c||m.texture.key!=="foe-"+FOE_MOBS[pre].art+"-s")return 0;
    const s=mh/c.stature,foot=c.foot;
    m.setScale(s).setOrigin(.5,(foot-c.stature/2)/m.frame.realHeight);
    m.body.setSize(46/s,80/s,false).setOffset((m.frame.realWidth-46/s)/2,foot-80/s);
    return s
  },
  foeAct(m,act){const id=m.getData("pre")+"-"+act;if(FOE_MOBS[m.getData("pre")]&&this.anims.exists(id)&&m.texture.key.startsWith("foe-")){m.play(id,true);return true}return false}
};
if(typeof BattleScene!=="undefined"&&BattleScene)Object.assign(BattleScene.prototype,FOE_SCENE);

/* ===== 守衛近身連擊：走到面前，舉手預告，再揮下去；半血後多揮一下 ===== */
QUEST_MOVES.strike={
  wind(ctx,a,time,dt){
    const D=ctx.cfg,b=ctx.boss,h=ctx.hero,r=ctx.room;
    if(!a.sub){ /* 走近 */
      const dir=Math.sign(h.x-b.x)||a.dir,gap=Math.abs(h.x-b.x);a.dir=dir;
      b.y+=(ctx.floorY-b.y)*(1-Math.exp(-dt/90));b.setFlipX(dir>0).setAngle(0).setTint(D.tints?.[0]??0xffd0c0);
      if(gap>D.stop)b.x=Phaser.Math.Clamp(b.x+dir*Math.min(gap-D.stop,ctx.v(D.walk)*dt/1000),r.gate+80,r.width-80);
      ctx.say(D.text);
      if(a.t>=D.near&&(gap<=D.stop+30||a.t>=D.chase)&&Math.abs(b.y-ctx.floorY)<8){b.y=ctx.floorY;a.sub="raise";a.t=0;a.n=0}
      return;
    }
    QUEST_MOVES.strike.raise(ctx,a,time,ctx.v(D.wind));
  },
  zone(ctx,a,p,time){
    const D=ctx.cfg,b=ctx.boss,g=ctx.fx,x=a.dir>0?b.x-20:b.x+20-D.reach;
    g.fillStyle(0xff2d45,.16+.3*p).fillRect(x,GROUND_Y-D.high,D.reach,D.high+4);
    g.lineStyle(3,p>.7?0xffffff:0xffb0ba,.55+.45*p).strokeRect(x,GROUND_Y-D.high,D.reach,D.high+4);
  },
  raise(ctx,a,time,len){
    const D=ctx.cfg,b=ctx.boss,h=ctx.hero,p=Math.min(1,a.t/len);
    if(p<.55){a.dir=Math.sign(h.x-b.x)||a.dir;b.setFlipX(a.dir>0)}
    b.setAngle(0).setTint(p>.6?D.tints?.[2]??0xff8a8a:D.tints?.[1]??0xffc8a8);
    QUEST_MOVES.strike.zone(ctx,a,p,time);ctx.say("退開或跳過");
    if(a.t<len)return;
    const s=ctx.scene,rel=(h.x-b.x)*a.dir;
    a.stage="act";a.sub="hit";a.t=0;a.n++;a.x0=b.x;a.x1=Phaser.Math.Clamp(b.x+a.dir*D.step,ctx.room.gate+80,ctx.room.width-80);
    b.clearTint();ctx.hideWarn();playCue("foe-blade",D.pitch||.9);s.fxShake(120,.005);
    s.fxBurst(b.x+a.dir*D.reach*.6,GROUND_Y-40,{n:14,dir:a.dir>0?-.5:Math.PI+.5,spread:1.5,speed:[90,340],grav:460,colors:D.colors,ttl:[220,520],scale:1.1});
    if(rel>-30&&rel<D.reach-20&&h.body.bottom>GROUND_Y-D.high)ctx.hurt(D.dmg,b.x);
  },
  act(ctx,a,time){
    const D=ctx.cfg,b=ctx.boss,s=ctx.scene;
    if(a.sub==="raise"){QUEST_MOVES.strike.raise(ctx,a,time,ctx.v(D.again));return}
    const p=Math.min(1,a.t/110),q=1-(1-p)*(1-p);b.x=a.x0+(a.x1-a.x0)*q;b.setAngle(0);
    if(a.t<180){const g=ctx.front,k=1-a.t/180,x=b.x+a.dir*D.reach*.45; /* 揮過去的弧光，貼著手的方向 */
      for(const [w,al,c] of [[16,.25,D.colors[1]],[8,.55,D.colors[0]],[3,.95,0xffffff]]){g.lineStyle(w*k,c,al*k);g.beginPath();g.arc(x-a.dir*36,GROUND_Y-86,92,a.dir>0?-1.2:Math.PI-.9,a.dir>0?.9:Math.PI+1.2);g.strokePath()}}
    if(a.t<230||!ctx.isCurrent(a))return;
    if(a.n<ctx.v(D.hits)){a.sub="raise";a.t=0}else{s.fxDust(b.x+a.dir*60,GROUND_Y+2,1.2,.6);ctx.open("strike")}
  },
  open(ctx,a,time,dt){const b=ctx.boss;b.y+=(ctx.floorY+3-b.y)*Math.min(1,dt/60);b.setAngle(0).setScale(ctx.k,ctx.k*(.985+.012*Math.sin(time/170)))}
};
