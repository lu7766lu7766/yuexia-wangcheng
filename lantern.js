"use strict";
/* v94 提燈少女：五區第一間、鐘樓門前各出現一次，附近沒有怪時提著燈浮現、自己開口，說完走幾步、燈光淡去。
   她只是背景裡的一個人影：不算怪、不擋路、不動存檔點；換房就收掉。說過的記在 S.told（"girl:pro-01"…"girl:boss"）。
   台詞在 story.js。圖還沒到時用程式畫一盞浮在半空的燈當替身。 */
const Lantern={
  /* 房間 → 哪一段（各區的第一間）；鐘樓是主幹上層迴廊 Boss 大門前 */
  ROOMS:{bridge:"pro-01","hall-1":"pro-02","map-1":"pro-03","sort-1":"pro-04","reply-1":"pro-05"},
  CLOCK:{room:"trunk-upper",x:1210,near:430},
  CLEAR:500, /* 這麼近以內還有活著的怪就先不出現（怪追人的距離是 340） */
  HEIGHT:180,
  SPACE:95, /* 和旁邊的人、東西至少隔這麼開 */
  off:false, /* 測試開關（和 FOES.off 同性質）：只考走路、解謎的測試開它，她就不出現、不開口 */
  actorNow:null,room:null,id:null,phase:"",wait:0,
  faceSrc:"",faceImg:null,

  /* 這一房輪到她講哪一段；不該出現回 "" */
  due(room){
    const id=this.ROOMS[room.key]||(room.key===this.CLOCK.room?"boss":"");
    if(!id||Story.seen("girl:"+id))return "";
    if(id==="boss")return ROOMS.every(r=>S.lit.includes(r.id))&&S.boss>0?id:"";
    return S.lit.includes(id)?"":id; /* 舊存檔、密語讀進來已經打贏的區不補播 */
  },
  calm(room){
    const s=room.s,h=s.hero,b=h?.body;
    if(!b||s.dead||room.locked||room.ambushOn||s.practicing||room.busy)return false;
    if(!b.blocked.down||s.autoForm||s.form!=="人")return false;
    if(overlayOpen()||QuestUi.open||room.passage?.riding||room.passage?.sailing)return false;
    if(room.key===this.CLOCK.room&&Math.abs(h.x-this.CLOCK.x)>this.CLOCK.near)return false;
    return !s.mobs.getChildren().some(m=>m.body?.enable&&!m.getData("dead")&&Math.abs(m.x-h.x)<this.CLEAR);
  },
  /* 每幀由 ZoneRoom.update 叫。講話時讓主角不會被打（她不影響戰鬥，也不可以害人挨打） */
  step(room,dt){
    if(this.off)return;
    if(this.room!==room){
      this.clear();
      this.room=room;this.id=this.due(room);this.phase=this.id?"wait":"";this.wait=0;
      if(this.id)this.load(room.s);
    }
    const s=room.s;
    if(this.phase==="talk"){this.keepAway(room);s.invulnUntil=Math.max(s.invulnUntil||0,s.time.now+250);this.actorNow?.face(s.hero.x-this.actorNow.x);return}
    if(this.phase!=="wait")return;
    if(Story.seen("girl:"+this.id)){this.phase="";return}
    if(!this.calm(room)){this.wait=0;return}
    this.wait+=dt;
    if(this.wait<700||!this.ready)return; /* 剛進房等房名、提示先出來；圖還在抓也等一下 */
    this.speak(room);
  },
  speak(room){
    const s=room.s,id=this.id,spot=this.spot(room);
    if(!spot)return; /* 找不到站得住的地方：等主角走開一點 */
    this.phase="talk";this.said=false;this.lane=spot;
    const a=this.actorNow=this.actor(s,spot.x,spot.y);
    a.face(s.hero.x-spot.x);a.appear(s.fxReduced?250:600);playCue("prop-spark",.6);
    room.later(s.fxReduced?250:650,()=>{
      if(this.actorNow!==a)return;
      this.keepAway(room);this.said=true;
      Story.mark("girl:"+id);
      room.say("提燈少女",this.faceURL(s),STORY.lantern[id],()=>this.leave(a));
      QuestUi.skippable();
    });
  },
  /* 站在主角面朝的那一側約 130 步，不掉進缺口、不穿牆、不疊在人或東西上；太擠就換另一側、站遠一點 */
  spot(room){
    const s=room.s,h=s.hero,feet=h.body.bottom,view=s.cameras.main.worldView;
    let lo=Math.max(40,view.x+60),hi=Math.min(s.worldW-40,view.right-60);
    if(feet<GROUND_Y-6){
      const l=(s.ledges||[]).find(p=>h.x>=p.x1-10&&h.x<=p.x2+10&&Math.abs(p.top-feet)<6);
      if(!l)return null;
      lo=Math.max(lo,l.x1+24);hi=Math.min(hi,l.x2-24);
    }else{const [a,b]=room.groundSpan(h.x);lo=Math.max(lo,a+30);hi=Math.min(hi,b-30)}
    /* 同一層的人、道具、門牌，離越遠越好；留得出 SPACE 就用第一個 */
    const taken=[...(room.things||[]).filter(t=>Number.isFinite(t.x)&&Math.abs((t.base??GROUND_Y)-feet)<90).map(t=>t.x),
      ...(room.plates||[]).filter(p=>Math.abs(p.y0-(feet-150))<130).map(p=>p.x)];
    let best=null,room0=-1;
    for(const far of [130,190,250,320])for(const side of [s.face||1,-(s.face||1)]){
      const x=Phaser.Math.Clamp(h.x+side*far,lo,hi);
      if(Math.abs(x-h.x)<80)continue;
      const free=Math.min(this.SPACE,...taken.map(o=>Math.abs(o-x)));
      if(free>room0){best={x,y:feet,lo,hi};room0=free}
      if(free>=this.SPACE)return best;
    }
    return best;
  },
  /* 現身到開口前那半秒主角還能走：走到她身上時她往旁邊讓開，不疊在一起 */
  keepAway(room){
    const a=this.actorNow,l=this.lane,h=room.s.hero;
    if(!a||this.said||!l||Math.abs(a.x-h.x)>=100)return;
    const side=Math.sign(a.x-h.x)||1,at=d=>Phaser.Math.Clamp(h.x+d*100,l.lo,l.hi);
    a.moveTo(Math.abs(at(side)-h.x)>=80?at(side):at(-side));a.face(h.x-a.x);
  },
  /* 說完：往前走幾步，燈光淡去 */
  leave(a){
    if(this.actorNow!==a)return;
    this.phase="";
    const s=a.scene,away=Math.sign(a.x-s.hero.x)||1;
    a.walkAway(away,()=>{if(this.actorNow===a)this.actorNow=null});
  },
  clear(){
    this.actorNow?.destroy();this.actorNow=null;this.room=null;this.id=null;this.phase="";
  },

  /* ---------- 圖：第一次要用才抓，缺圖就用替身 ---------- */
  ready:true,
  load(s){
    this.faceURL(s);
    if(s.textures.exists("lantern-girl"))return void(this.ready=true);
    const src=storyArt("lantern-girl");
    if(!src)return void(this.ready=true);
    this.ready=false;
    const done=()=>{this.ready=true};
    Promise.race([s.loadSceneImage?.("lantern-girl",src)??Promise.resolve(false),new Promise(r=>setTimeout(r,2500))]).then(done,done);
  },
  /* 對話框頭像：有圖用圖，缺圖用畫出來的燈 */
  faceURL(s){
    const src=storyArt("lantern-girl-face");
    if(src&&!this.faceImg){
      const im=this.faceImg=new Image();
      im.onload=()=>{this.faceSrc=src};
      im.onerror=()=>{this.faceSrc=""};
      im.src=src;
    }
    if(this.faceSrc)return this.faceSrc;
    const c=document.createElement("canvas");c.width=c.height=200;
    const g=c.getContext("2d");
    g.drawImage(s.textures.get(this.standTexture(s)).getSourceImage(),0,0,120,150,20,0,160,200);
    return c.toDataURL();
  },
  /* 替身：一盞銅框提燈，玻璃裡一團暖火 */
  standTexture(s){
    const key="lantern-stand";
    if(!s.textures.exists(key))s.textures.addCanvas(key,fbCanvas(1,120,150,c=>{
      const halo=c.createRadialGradient(60,86,6,60,86,60);
      halo.addColorStop(0,"rgba(255,208,128,.75)");halo.addColorStop(.45,"rgba(255,170,80,.28)");halo.addColorStop(1,"rgba(255,150,60,0)");
      c.fillStyle=halo;c.fillRect(0,26,120,120);
      c.lineCap="round";c.lineJoin="round";
      c.strokeStyle="#c9a45a";c.lineWidth=4;c.beginPath();c.arc(60,34,13,0,Math.PI*2);c.stroke(); /* 提環 */
      c.beginPath();c.moveTo(60,47);c.lineTo(60,56);c.stroke();
      const brass=c.createLinearGradient(34,56,88,130);brass.addColorStop(0,"#e8c678");brass.addColorStop(.5,"#8a6328");brass.addColorStop(1,"#3a270f");
      c.fillStyle=brass;c.beginPath();c.moveTo(60,50);c.lineTo(90,68);c.lineTo(30,68);c.closePath();c.fill(); /* 蓋 */
      const glass=c.createRadialGradient(60,94,3,60,94,34);
      glass.addColorStop(0,"#fffbe6");glass.addColorStop(.35,"#ffd576");glass.addColorStop(1,"#a8561f");
      c.fillStyle=glass;c.beginPath();c.moveTo(36,68);c.lineTo(84,68);c.lineTo(78,116);c.lineTo(42,116);c.closePath();c.fill();
      c.fillStyle="#fffdf2";c.beginPath();c.moveTo(60,78);c.quadraticCurveTo(72,96,60,108);c.quadraticCurveTo(48,96,60,78);c.fill(); /* 火 */
      c.strokeStyle="#4a3212";c.lineWidth=4;
      for(const [a,b] of [[36,42],[84,78],[60,60]]){c.beginPath();c.moveTo(a,68);c.lineTo(b,116);c.stroke()}
      c.fillStyle=brass;c.fillRect(38,116,44,9);c.fillRect(48,125,24,6); /* 底座 */
    }));
    return key;
  },

  /* ---------- 場上的她 ---------- */
  glowTexture(s){
    const key="lantern-glow";
    if(!s.textures.exists(key))s.textures.addCanvas(key,fbCanvas(1,128,128,c=>{
      const g=c.createRadialGradient(64,64,4,64,64,64);
      g.addColorStop(0,"rgba(255,214,140,.85)");g.addColorStop(.4,"rgba(255,170,80,.3)");g.addColorStop(1,"rgba(255,150,60,0)");
      c.fillStyle=g;c.fillRect(0,0,128,128);
    }));
    return key;
  },
  actor(s,x,y){
    const art=s.textures.exists("lantern-girl"),calm=s.fxReduced;
    const glow=s.add.image(art?-29:0,art?-79:-132,this.glowTexture(s)).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(art?130:190,art?130:190).setAlpha(.7);
    const body=art?s.add.image(0,2,"lantern-girl").setOrigin(.5,1):s.add.image(0,-132,this.standTexture(s)).setDisplaySize(72,90);
    if(art)body.setScale(this.HEIGHT/body.height);
    const root=s.add.container(x,y,[glow,body]).setDepth(8.5).setAlpha(0);
    const tweens=[];
    if(!art&&!calm)tweens.push(s.tweens.add({targets:[body,glow],y:"-=9",duration:1100,yoyo:true,repeat:-1,ease:"Sine.InOut"}));
    let gone=false;
    const actor={
      scene:s,root,art,
      get x(){return root.x},
      moveTo(nx){root.x=nx},
      /* dx：要看向哪一側。圖本身臉朝左 */
      face(dx){if(art){body.setFlipX(dx>0);glow.x=dx>0?34:-34}},
      appear(ms){root.y=y+(calm?0:8);s.tweens.add({targets:root,alpha:1,y,duration:ms,ease:"Sine.Out"})},
      flicker(){tweens.push(s.tweens.add({targets:glow,alpha:.2,delay:700,duration:110,yoyo:true,repeat:3}))},
      walkAway(dir,done){
        actor.face(dir);
        if(!calm)s.tweens.add({targets:body,y:body.y-5,duration:170,yoyo:true,repeat:3});
        s.tweens.add({targets:root,x:root.x+dir*84,duration:calm?500:1350,ease:"Sine.InOut"});
        s.tweens.add({targets:root,alpha:0,delay:calm?0:650,duration:calm?500:800,onComplete:()=>{actor.destroy();done?.()}});
      },
      vanish(calmNow){
        if(!calmNow)s.fxRing(root.x,root.y-110,0xffd98a,1.1);
        s.tweens.add({targets:root,alpha:0,duration:calmNow?400:220,onComplete:()=>actor.destroy()});
      },
      destroy(){
        if(gone)return;gone=true;
        for(const t of tweens)if(t.parent)t.remove(); /* 換房時場景可能已經先把補間收掉了 */
        if(root.scene){s.tweens.killTweensOf([root,body,glow]);root.destroy()}
      }
    };
    return actor;
  }
};
