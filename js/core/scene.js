"use strict";
/* v82 關卡背景與長廊場景：各關自己的背景與平台、長廊三態門、每點亮一間多一項變化、尾端寶箱、天降大印。 */
const HD82="assets/hd82/";
/* 門的主題色：點亮後門口灑出的光 */
const HALL_DOOR={"pro-01":["gate",0xffc46a],"pro-02":["hall",0xffd98a],"pro-03":["map",0x7fe0c0],"pro-04":["sort",0xc8a0ff],"pro-05":["reply",0x8fc4ff],rest:["rest",0x9fd0ff]};
const HALL_SAY_WAIT=2600; /* 等進場房名淡掉再講 */
const HALL_DOOR_H=236;
/* 長廊主線：第一次帶著新點亮的房間回來時各講一句 */
const HALL_STORY=["鐘又擺動了。停下的那一拍，像有人在屏住呼吸。",
  "信又送得出去了。空白回信上，沒寫寄件人。",
  "地圖亮了。回信的來處，就在長廊盡頭。",
  "封蠟裡藏著舊徽記：和師父帽上的一樣。",
  "鐘樓的門開了。腳步聲卻停了。去盡頭吧。"];
const HALL_CHEST={x:3312,sign:3446,need:3,scraps:8,full:16};

/* 跟著場景載的只有上課的石碑和每扇門現在的樣子（進場就是新門，不會換門）；點亮後的門、裝飾、寶箱晚一步抓（hallLate） */
function hallLoad(load){
  load("sign-stone",HD82+"sign-stone.webp");
  for(const [id,[name]] of Object.entries(HALL_DOOR))for(const key of ["door-"+name,...S.lit.includes(id)?["door-"+name+"-on"]:[]])load(key,HD82+key+".webp")
}
const HALL_LATE=[...Object.values(HALL_DOOR).flatMap(([name])=>name==="rest"?["door-rest"]:["door-"+name,"door-"+name+"-on"]),
  ...["bell","tube","gear","letter","floor-line"].map(k=>"deco-"+k),"chest-shut","chest-open","fence-iron"];
/* 寶箱圖沒抓到（離線又還沒下載）時的程式畫版本：照樣看得到、打得開 */
function hallChestTexture(scene,open){
  const key="chest-fb-"+(open?"open":"shut");
  if(!scene.textures.exists(key))scene.textures.addCanvas(key,fbCanvas(1,116,113,ctx=>{
    const box=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
    if(open){box(8,16,100,34,"#241209");box(12,20,92,26,"#5a3416");box(14,48,88,12,"#ffd98a")}
    else{box(8,30,100,32,"#241209");box(12,34,92,26,"#7a4a22")}
    box(6,58,104,52,"#241209");box(10,62,96,44,"#6a3d1a");
    ctx.strokeStyle="#d9b14a";ctx.lineWidth=4;ctx.strokeRect(9,60,98,47);
    for(const x of [28,82])box(x,60,7,47,"#d9b14a");
    if(!open)box(8,58,100,5,"#d9b14a");
    box(49,64,18,20,"#f0d79a");box(55,70,6,9,"#241209")}));
  return key;
}
/* 寶箱裡會給哪一件：還沒有的稀有衣靴、光靈、光環；都有了回 null */
function hallChestPool(){return GEAR.filter(g=>g.rare===2&&g.slot!=="weapon"&&g.drop&&!S.loot.own.includes(g.id))}
const hallChestOpenable=()=>validLit(S.lit).length>=HALL_CHEST.need;
/* 門鎖住時掛在門上的交叉鐵鏈與銅鎖（程式畫，兩倍尺寸） */
function hallLockTexture(scene){
  if(!scene.textures.exists("door-lock"))scene.textures.addCanvas("door-lock",fbCanvas(1,222,472,ctx=>{
    const link=(x,y,a,flat)=>{ctx.save();ctx.translate(x,y);ctx.rotate(a);
      for(const [w,c] of [[7,"#100a06"],[4,"#8d7140"],[1.4,"#f0d79a"]]){ctx.lineWidth=w;ctx.strokeStyle=c;ctx.beginPath();ctx.ellipse(0,w<2?-1:0,12,flat?2.5:7,0,0,Math.PI*2);ctx.stroke()}
      ctx.restore()};
    for(const [x0,y0,x1,y1] of [[6,168,216,332],[216,168,6,332]]){
      const a=Math.atan2(y1-y0,x1-x0),len=Math.hypot(x1-x0,y1-y0);
      for(let i=0,n=Math.round(len/17);i<=n;i++){const u=i/n;link(x0+(x1-x0)*u,y0+(y1-y0)*u+Math.sin(u*Math.PI)*8,a,i%2)}
    }
    ctx.lineCap="round";
    for(const [w,c] of [[17,"#100a06"],[11,"#a88a4c"],[3,"#f6e2a8"]]){ctx.lineWidth=w;ctx.strokeStyle=c;ctx.beginPath();ctx.moveTo(89,256);ctx.lineTo(89,236);ctx.arc(111,236,22,Math.PI,0);ctx.lineTo(133,256);ctx.stroke()}
    const body=ctx.createLinearGradient(75,250,147,316);body.addColorStop(0,"#f7df9a");body.addColorStop(.45,"#b98f3e");body.addColorStop(1,"#4a3310");
    ctx.fillStyle=body;ctx.strokeStyle="#140c04";ctx.lineWidth=4;
    ctx.beginPath();ctx.moveTo(84,250);ctx.lineTo(138,250);ctx.quadraticCurveTo(148,250,148,262);ctx.lineTo(146,296);ctx.quadraticCurveTo(132,318,111,324);ctx.quadraticCurveTo(90,318,76,296);ctx.lineTo(74,262);ctx.quadraticCurveTo(74,250,84,250);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle="#1a0f04";ctx.beginPath();ctx.arc(111,278,8,0,Math.PI*2);ctx.fill();ctx.fillRect(107,280,8,22);
  }));
  return "door-lock";
}
/* 柔邊暗墊：主線字幕後面只壓暗背景，不畫框 */
function softPad(scene,x,y,w,h,alpha){
  return softShadow(scene,x,y,w,h,alpha).setDepth(51.5).setScrollFactor(0);
}
const serif=(size,color,stroke=6)=>({fontFamily:FLOAT_FONT,fontSize:size+"px",fontStyle:"bold",color,stroke:"#140c1e",strokeThickness:stroke,padding:{top:3,bottom:3},align:"center"});

const SCENE_V82={
  /* ---------- 關卡背景 ---------- */
  sceneRoom(room){
    const key="quest-bg-"+room.bg;
    if(!room.bg||!this.textures.exists(key))return;
    this.bgFar?.setVisible(false);this.bgMid?.setVisible(false);this.bgFore?.setVisible(false);
    /* 左右鏡像接起來、慢速視差；用一般圖片而不是 TileSprite，免得另外生一張大畫布 */
    const h=540,w=Math.round(h*this.textures.get(key).get().width/this.textures.get(key).get().height);
    this.roomBg=[];
    for(let x=-40,i=0;x<1170+(this.worldW-1170)*.3+80;x+=w,i++)
      this.roomBg.push(this.add.image(x,0,key).setOrigin(0).setDisplaySize(w,h).setFlipX(!!(i%2)).setScrollFactor(.3,0).setDepth(1));
    /* 守衛和背景同一色系時（回信室），在牠身後打一層暖光把輪廓襯出來 */
    if(room.backlight!==undefined)this.add.image(room.bossX,GROUND_Y-105,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(room.backlight).setAlpha(.3).setDisplaySize(560,430).setDepth(4.6);
    /* 腳邊一層薄霧，讓角色從背景裡浮出來 */
    for(let i=0,n=Math.ceil(this.worldW/520);i<=n;i++){
      const m=this.add.image(i*520,GROUND_Y-30-(i%2)*26,"dress-glow").setTint(0x93a6d8).setAlpha(.16).setDisplaySize(720,150).setDepth(2.5);
      if(!this.fxReduced)this.tweens.add({targets:m,x:m.x+(i%2?-130:130),duration:9000+i%3*1700,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
  },
  roomLedge(room,p){
    const key="quest-ledge-"+room.ledge;
    if(!room.ledge||!this.textures.exists(key))return false;
    if(p.tile){ /* 很長的石台：照原圖大小一段一段接，不把一張圖拉長（會糊、托座會變大） */
      const n=Math.max(1,Math.round((p.x2-p.x1)/250)),w=(p.x2-p.x1)/n;
      for(let i=0;i<n;i++)this.roomLedge(room,{x1:p.x1+i*w+(i?6:0),x2:p.x1+(i+1)*w-(i<n-1?6:0),top:p.top});
      return true;
    }
    const w=p.x2-p.x1+14,src=this.textures.get(key).get(),im=this.add.image((p.x1+p.x2)/2,p.top-2,key).setOrigin(.5,0).setDisplaySize(w,Math.round(w*src.height/src.width*1.45)).setDepth(6);
    if(room.ledgeTint!==undefined)im.setTint(room.ledgeTint);
    return true;
  },
  /* ---------- 長廊的門 ---------- */
  hallDoor(d){
    const rest=d.id==="rest",boss=d.id==="boss",base=GROUND_Y+8;
    const art=boss?"door-boss":"door-"+HALL_DOOR[d.id][0],key=this.textures.exists(art)?art:"door"; /* 主題門抓不到就用舊門 */
    let dm=this.textures.exists(key)?this.add.image(d.x,base,key).setOrigin(.5,1).setDepth(7):null;
    if(!dm){dm=this.add.rectangle(d.x,base,110,HALL_DOOR_H,0x0a0718).setStrokeStyle(5,0xc9a227).setOrigin(.5,1).setDepth(7)}
    const label=this.add.text(d.x,204,rest?"歇腳間":boss?"迷途信使":ROOMS.find(r=>r.id===d.id).name,serif(27,"#eef2ff")).setOrigin(.5).setDepth(8.2);
    const sub=this.add.text(d.x,221,"",{...serif(19,"#b9c3e6",5),wordWrap:{width:250,useAdvancedWrap:true}}).setOrigin(.5,0).setDepth(8.2).setAlpha(0);
    return {...d,label,sub,glow:null,halo:null,lock:null,dm,sig:"",state:""};
  },
  /* 門牌狀態同步：只在狀態改變時更新貼圖、字色、副標、光（不重建場景、不每幀重設） */
  syncDoors(){
    const next=nextRoom();
    for(const d of this.doorSprites||[]){
      const rest=d.id==="rest",boss=d.id==="boss",u=rest?{open:true}:roomUnlock(d.id);
      const lit=!rest&&(boss?hasSeal():S.lit.includes(d.id)&&u.open),state=!u.open?"locked":lit?"lit":"open";
      const recommended=!rest&&!boss&&ROOMS.find(r=>r.id===d.id)===next,glowing=recommended||(boss&&u.open);
      const sig=[state,recommended,u.reason].join("|");
      if(sig===d.sig)continue;d.sig=sig;d.state=state;d.glowing=glowing;
      const art=boss?(u.open?"door-lit":"door-boss"):"door-"+HALL_DOOR[d.id][0]+(state==="lit"?"-on":"");
      if(d.dm?.setTexture){
        const plain=art.replace(/-on$/,""),tex=[art,plain].find(k=>this.textures.exists(k))||(state==="lit"?"door-lit":"door"); /* 點亮的門圖沒抓到：先用同一扇門的平常樣子，門口的光照樣亮 */
        if(this.textures.exists(tex)&&d.dm.texture.key!==tex)d.dm.setTexture(tex);
        d.dm.setDisplaySize(Math.round(HALL_DOOR_H*d.dm.width/d.dm.height),HALL_DOOR_H);
        if(state==="locked")d.dm.setTint(0x5c5a74);else if(boss)d.dm.setTint(0xd8b0ff);else d.dm.clearTint();
      }
      if(state==="locked"&&!d.lock)d.lock=this.add.image(d.x,GROUND_Y+8,hallLockTexture(this)).setOrigin(.5,1).setScale(.5).setDepth(7.2);
      else if(state!=="locked"&&d.lock){d.lock.destroy();d.lock=null}
      const gold=recommended||state==="lit"||glowing;
      d.label.setColor(state==="locked"?"#9aa0bd":gold?"#f6d98a":rest?"#cfe8ff":"#eef2ff");
      d.sub.setText(state==="locked"?u.reason.replace("，","\n"):recommended?"★ 推薦下一站・"+roomKind(d.id):rest?"補滿・存檔・轉職":state==="lit"?(boss?"✓ 封印完成":"✓ 已點亮"):boss?"全班封印戰":roomKind(d.id))
        .setColor(gold&&state!=="locked"?"#ffe8a8":"#c6cff0");
      const color=boss?0xb070ff:HALL_DOOR[d.id][1],add=Phaser.BlendModes.ADD;
      /* 點亮的門：背後一圈主題色柔光，地上一灘光 */
      if((state==="lit"||rest)&&!d.halo)d.halo=[
        this.add.image(d.x,GROUND_Y-112,"dress-glow").setBlendMode(add).setTint(color).setAlpha(rest?.2:.46).setDisplaySize(250,330).setDepth(6.8),
        this.add.image(d.x,GROUND_Y+12,"dress-glow").setBlendMode(add).setTint(color).setAlpha(rest?.3:.55).setDisplaySize(190,38).setDepth(6.9)];
      if(state!=="lit"&&!rest&&d.halo){d.halo.forEach(o=>o.destroy());d.halo=null} /* 老師臨時關掉關卡時，光也收起來 */
      if(!glowing&&d.glow){this.tweens.killTweensOf(d.glow);d.glow.destroy();d.glow=null}
      if(glowing&&!d.glow){
        d.glow=this.add.sprite(d.x,GROUND_Y+8,"fx-door-glow",0).setOrigin(.5,1)
          .setDisplaySize(108,210).setDepth(7.1).setAlpha(.18).setBlendMode(add);
        d.glow.play("fx-door-glow-play");
        this.tweens.add({targets:d.glow,alpha:.09,duration:1100,yoyo:true,repeat:-1,ease:"Sine.InOut"});}
    }
    this.hallDecor();
  },
  /* 晚一步的長廊圖：新手走出第一步才抓，其他人進場就抓；抓不到沿用舊門，下次進長廊再試 */
  async hallLate(){
    const token=this.hallToken={};
    const forms=Object.keys(FORM_ASSETS).filter(f=>relicUnlocked(f)&&!this.formAnims[f]); /* 新手練習時沒先載的變身圖 */
    await Promise.all([...HALL_LATE.map(k=>this.loadSceneImage(k,HD82+k+".webp")),...forms.map(f=>this.loadFormArt(f))]);
    if(this.hallToken!==token)return; /* 已經離開長廊 */
    for(const d of this.doorSprites)d.sig="";
    this.syncDoors();
    this.buildHallChest();
    this.hallReady=true;
  },
  /* 每幀：門牌只在畫面裡顯示；走近才淡入副標 */
  stepHall(dt){
    if(!this.hallToken&&this.mode==="explore"&&(!this.practicing||this.tutStep>0))this.hallLate();
    const cam=this.cameras.main;
    for(const d of this.doorSprites){
      const vx=d.x-cam.scrollX,vis=vx>-130&&vx<1300,labelVis=this.mode!=="battle"&&vx>60&&vx<1110;
      d.label.setVisible(labelVis);d.sub.setVisible(labelVis);
      const near=Math.abs(d.x-this.hero.x)<150&&!this.hallChest?.busy?1:0; /* 開寶箱時讓出畫面 */
      d.sub.setAlpha(Phaser.Math.Clamp(d.sub.alpha+(near?dt:-dt)/220,0,1));
      for(const o of [d.dm,d.glow,d.lock,...d.halo||[]])o?.setVisible(vis);
    }
    this.stepLesson();
  },
  /* ---------- 點亮後的長廊變化（只加不減，重複呼叫不會重蓋） ---------- */
  hallDecor(){
    if(this.mode!=="explore")return;
    this.hallFx||={};
    const lit=id=>S.lit.includes(id),calm=this.fxReduced,add=Phaser.BlendModes.ADD,has=k=>this.textures.exists(k);
    const hang=(x,y,key,h,depth)=>{const im=this.add.image(x,y,key).setOrigin(.5,0).setDepth(depth);im.setScale(h/im.height);return im};
    if(lit("pro-01")&&!this.hallFx.bells&&has("deco-bell"))this.hallFx.bells=[560,1010,1475,1960,2450,2925].map((x,i)=>{
      const b=hang(x,-4,"deco-bell",112-(i%2)*18,1.6).setAngle(calm?0:-8);
      if(!calm)this.tweens.add({targets:b,angle:8,duration:1500+(i%3)*190,delay:i*230,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      return b});
    if(lit("pro-02")&&!this.hallFx.tubes&&has("deco-tube")){
      const g=this.add.graphics().setDepth(1.5).setAlpha(.72),y=128,x0=600,x1=3040;
      for(const [w,c,dy] of [[11,0x140c08,0],[7,0x7a5a2c,0],[2,0xe8c988,-2]])g.lineStyle(w,c,.95).lineBetween(x0,y+dy,x1,y+dy);
      for(let x=x0;x<=x1;x+=244)g.fillStyle(0x140c08,1).fillRect(x-6,y-9,12,18).fillStyle(0xb08a48,1).fillRect(x-4,y-7,8,14);
      const list=[g];
      for(const x of [950,1450,1950,2450]){
        list.push(this.add.image(x,y+34,"dress-glow").setBlendMode(add).setTint(0xffc97a).setAlpha(.28).setDisplaySize(130,130).setDepth(1.55),
          hang(x,y-12,"deco-tube",96,1.7));
      }
      if(!this.textures.exists("hall-env"))this.textures.addCanvas("hall-env",fbCanvas(1,60,40,ctx=>{
        ctx.fillStyle="#f3e2b8";ctx.fillRect(2,2,56,36);ctx.strokeStyle="#5a3c14";ctx.lineWidth=3;ctx.strokeRect(2,2,56,36);
        ctx.beginPath();ctx.moveTo(2,3);ctx.lineTo(30,24);ctx.lineTo(58,3);ctx.stroke();
        ctx.fillStyle="#a12c34";ctx.beginPath();ctx.arc(30,24,6,0,Math.PI*2);ctx.fill()}));
      const env=this.add.image(x0,y,"hall-env").setScale(.5).setDepth(1.65),trail=this.add.image(x0,y,"dress-glow").setBlendMode(add).setTint(0xffe2a0).setAlpha(.5).setDisplaySize(90,30).setDepth(1.6);
      this.tweens.add({targets:env,x:x1,duration:7000,repeat:-1,repeatDelay:2500,onUpdate:()=>trail.setPosition(env.x-22,env.y)});
      this.hallFx.tubes=[...list,env,trail];
    }
    if(lit("pro-03")&&has("deco-floor-line")){
      /* 地面金紋：從地圖室門口一路亮到下一扇還沒點亮的門 */
      const from=DOORS.find(d=>d.id==="pro-03").x,to=DOORS.find(d=>d.id===(nextRoom()?.id||"boss")),end=to&&to.x>from?to.x:DOORS.find(d=>d.id==="boss").x;
      if(this.hallFx.lineEnd!==end){
        this.hallFx.lineEnd=end;this.hallFx.line?.forEach(o=>{this.tweens.killTweensOf(o);o.destroy()});
        this.hallFx.line=[];
        for(let x=from,i=0;x<end;x+=230,i++){
          const w=Math.min(235,end-x),im=this.add.image(x,GROUND_Y+17,"deco-floor-line").setOrigin(0,.5).setScale(.5).setCrop(0,0,w*2,35).setDepth(3.4).setAlpha(calm?.9:0);
          if(!calm)this.tweens.add({targets:im,alpha:.95,delay:i*260,duration:420,onComplete:()=>this.tweens.add({targets:im,alpha:.6,duration:1300,yoyo:true,repeat:-1,ease:"Sine.InOut"})});
          this.hallFx.line.push(im);
        }
      }
    }
    if(lit("pro-04")&&!this.hallFx.gears&&has("deco-gear"))this.hallFx.gears=[880,1880,2830].flatMap(x=>[[0,152,108,1],[84,196,70,-1],[-70,205,54,-1]].map(([dx,y,size,dir])=>{
      const im=this.add.image(x+dx,y,"deco-gear").setDisplaySize(size,size).setTint(0xb9aa96).setDepth(1.4);
      if(!calm)this.tweens.add({targets:im,angle:360*dir,duration:size*150,repeat:-1});
      return im}));
    if(lit("pro-05")&&!this.hallFx.letters&&has("deco-letter"))this.hallFx.letters=Array.from({length:14},(_,i)=>{
      const x=520+i*206,y=96+(i*67)%120,im=this.add.image(x,y,"deco-letter").setDepth(6.3).setAlpha(.88).setAngle((i*37)%30-15);
      im.setScale((30+(i*13)%16)/im.height);
      if(!calm)this.tweens.add({targets:im,y:y-16-(i%3)*6,angle:-im.angle,duration:2400+(i%4)*430,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      return im});
  },
  /* ---------- 字幕：主線與變身提示，一次一句排隊 ---------- */
  clearSay(){
    this.sayQueue=[];this.saying=null;
    for(const o of this.sayParts||[]){this.tweens.killTweensOf(o);o.destroy()}
    this.sayParts=null;
  },
  hallSay(text,hold=4200){
    this.sayQueue||=[];this.sayQueue.push([text,hold]);
    if(this.saying)return;
    const next=()=>{
      const item=this.sayQueue.shift();this.saying=item?item[0]:null;
      if(!item)return;
      const t=this.add.text(585,128,item[0].replace(/([。：])(?=.)/,"$1\n"),{...serif(27,"#fdf0c8"),lineSpacing:6}).setOrigin(.5).setScrollFactor(0).setDepth(52).setAlpha(0);
      const pad=softPad(this,585,128,t.width*1.7,t.height*2.1,0);this.sayParts=[t,pad];
      this.tweens.add({targets:pad,alpha:.82,duration:600});
      this.tweens.add({targets:t,alpha:1,duration:600,onComplete:()=>this.tweens.add({targets:[t,pad],alpha:0,delay:item[1],duration:600,onComplete:()=>{t.destroy();pad.destroy();if(this.sayParts?.[0]===t)this.sayParts=null;next()}})});
    };
    next();
  },
  /* 進長廊時：剛點亮新房間講一句主線；剛拿到的變身教一次（鍵跟著閃）。講過的記在 S.told */
  hallNews(){
    const trunk=this.mode==="quest"&&castleOn()&&Castle.zoneOf(this.cfg.zone)==="trunk";
    if(this.mode!=="explore"&&!trunk||this.practicing)return;
    const told=S.told||=[],before=told.length,n=told.filter(k=>k.startsWith("story")).length;
    /* 大地圖上沒有長廊盡頭：封印戰的門在主幹的上層迴廊 */
    const story=trunk?HALL_STORY[n]?.replace("就在長廊盡頭","就在上層迴廊").replace("去盡頭吧","去上層迴廊吧"):HALL_STORY[n];
    if(validLit(S.lit).length>n&&story){told.push("story"+n);this.time.delayedCall(HALL_SAY_WAIT,()=>this.hallSay(story))}
    for(const key of Object.keys(RELICS)){
      if(!abilityOwned(key)||told.includes(key))continue;
      const form=RELICS[key].form,how=isDesktop()?"按 "+KeyInput.first(key)+" ":"按「"+form[0]+"」鍵";
      const line=(key==="wolf"?"拿到狼形："+how+"向前衝刺":key==="mist"?"拿到霧形："+how+"，飄過鐵柵":"拿到蝠形："+how+"，飛上高處")+(trunk?"\n月光試煉場可以先練":"");
      told.push(key);
      this.time.delayedCall(HALL_SAY_WAIT,()=>{this.hallSay(line,3400);flashKey("t-"+key)});
    }
    if(told.length>before)save();
  },
  /* ---------- 尾端寶箱 ---------- */
  /* 主幹上層迴廊也用同一個寶箱：x、石碑位置由房間給 */
  buildHallChest(x=HALL_CHEST.x,signX=HALL_CHEST.sign){
    const trunk=this.mode==="quest"&&castleOn()&&Castle.zoneOf(this.cfg.zone)==="trunk";
    if(this.mode!=="explore"&&!trunk||this.hallChest)return;
    const C={x,sign:signX},base=GROUND_Y+6,has=k=>this.textures.exists(k),tx=k=>has(k)?k:"t-"+k,art=tx(S.hallChest?"chest-open":"chest-shut");
    softShadow(this,C.x,GROUND_Y+4,130,18,.7);
    const box=this.add.image(C.x,base,has(art)?art:hallChestTexture(this,S.hallChest)).setOrigin(.5,1).setDisplaySize(116,113).setDepth(6.6);
    const glow=this.add.image(C.x,GROUND_Y-44,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd98a).setDisplaySize(170,150).setAlpha(S.hallChest?.08:.3).setDepth(6.5);
    if(!S.hallChest&&!this.fxReduced)this.tweens.add({targets:glow,alpha:.14,duration:1200,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    /* 石碑：字寫在石面裡 */
    const sign=this.add.image(C.sign,base+2,has(tx("sign-stone"))?tx("sign-stone"):"__WHITE").setOrigin(.5,1).setDepth(6.4);
    sign.setDisplaySize(153,190);
    softShadow(this,C.sign,GROUND_Y+5,160,16,.6);
    const text=this.add.text(C.sign+4,base+2-190*.52,"",{fontFamily:FLOAT_FONT,fontSize:"19px",fontStyle:"bold",color:"#3b2410",align:"center",lineSpacing:5,padding:{top:2,bottom:2}}).setOrigin(.5).setDepth(6.45);
    const open=hallChestOpenable()||S.hallChest;
    const fence=[];
    if(has(tx("fence-iron")))for(let i=-1.5;i<=1.5;i++){
      const im=this.add.image(C.x+i*31,GROUND_Y+8,tx("fence-iron")).setOrigin(.5,1).setDepth(6.8);
      im.setScale(132/im.height);fence.push(im);
    }
    this.hallChest={x:C.x,box,glow,text,fence,raised:false,busy:false};
    this.chestSign();
    if(!open)return;
    /* 可以開了：鐵柵升起（第一次看到時慢慢升，之後直接是升起的） */
    const chest=this.hallChest;
    const raise=()=>{if(this.hallChest!==chest)return; /* 還沒升就走出房間了：寶箱已經清掉，不擋的話這個計時器每一格都丟錯 */
      chest.raised=true;
      for(const im of fence)this.tweens.addCounter({from:0,to:1,duration:1100,ease:"Cubic.easeInOut",onUpdate:tw=>{
        const p=tw.getValue();im.y=GROUND_Y+8-150*p;im.setAlpha(1-p)},onComplete:()=>im.setVisible(false)});
      if(fence.length){playCue("prop-stamp",.6);this.fxDust?.(C.x,GROUND_Y,1.4)}};
    if(S.hallChest){this.hallChest.raised=true;fence.forEach(im=>im.setVisible(false))}
    else this.time.delayedCall(900,raise);
  },
  chestSign(){
    this.hallChest?.text.setText(S.hallChest?"寶箱\n已經打開":(castleOn()?"迴廊寶箱":"尾端寶箱")+(hallChestOpenable()?"\n"+(isDesktop()?"按上打開":"往上推開"):"\n點亮三間\n鐵柵即升"));
  },
  /* 寶箱的互動點：打開過就沒有了 */
  chestSpot(){
    const x=this.hallChest?.x;
    return this.hallChest&&!S.hallChest&&Math.abs(this.hero.x-x)<=90?{id:"chest",x}:null;
  },
  openHallChest(){
    const c=this.hallChest;
    if(!c||c.busy||S.hallChest)return;
    if(!hallChestOpenable()){this.floatText(c.x,GROUND_Y-170,"點亮任三間，鐵柵才會升起","#ffe6a8",21);playCue("foe-roar",1.6);return}
    c.busy=true;
    /* 先存檔再演出：中途關掉也不會重複領或少拿 */
    const pool=hallChestPool(),g=pool.length?pool[Math.floor(Math.random()*pool.length)]:null,scraps=g?HALL_CHEST.scraps:HALL_CHEST.full;
    if(g)gainLoot(S.loot,g);
    S.loot.scraps+=scraps;S.hallChest=true;save();flushAuto();
    this.showChestPrize(g,scraps);
  },
  showChestPrize(g,scraps){
    const c=this.hallChest,x=c.x,add=Phaser.BlendModes.ADD,calm=this.fxReduced;
    this.invulnUntil=Math.max(this.invulnUntil||0,this.time.now+4200);
    this.hero.body.reset(x-96,this.hero.y);this.face=1;this.clearSay();
    this.tweens.killTweensOf(c.glow);
    this.tweens.add({targets:c.box,scaleY:c.box.scaleY*.86,duration:140,yoyo:true});
    this.time.delayedCall(280,()=>{
      const lid=["chest-open","t-chest-open"].find(k=>this.textures.exists(k));
      c.box.setTexture(lid||hallChestTexture(this,true)).setDisplaySize(116,113);
      this.chestSign();playCue("level-up");this.fxPillar?.(x,1.4);this.fxRing(x,GROUND_Y-50,0xffe2a0,1.6);
      this.fxBurst(x,GROUND_Y-60,{n:calm?10:28,dir:-Math.PI/2,spread:2,speed:[90,340],grav:160,colors:[0xffffff,0xffe2a0,0xffc65a],ttl:[500,1100],scale:1.3});
      c.glow.setAlpha(.8).setDisplaySize(260,240);this.tweens.add({targets:c.glow,alpha:.08,delay:1400,duration:900});
      const color=g?GEAR_RARE[g.rare].color:"#ffe694",y=GROUND_Y-168,made=[];
      const halo=this.add.image(x,GROUND_Y-60,"dress-glow").setBlendMode(add).setTint(g?GEAR_RARE[g.rare].hex:0xffd98a).setDisplaySize(150,150).setDepth(12.1);
      const icon=g&&this.textures.exists("i-"+g.id)?this.add.image(x,GROUND_Y-60,"i-"+g.id).setDepth(12.2):this.add.text(x,GROUND_Y-60,"✦",serif(54,color)).setOrigin(.5).setDepth(12.2);
      if(g&&icon.width>64)icon.setDisplaySize(72,72);
      made.push(halo,icon);
      this.tweens.add({targets:[halo,icon],y,duration:700,ease:"Back.Out"});
      const name=this.add.text(x,y-76,g?g.name:"鍛造碎片",serif(30,color)).setOrigin(.5).setDepth(12.3).setAlpha(0);
      const sub=this.add.text(x,y-44,(g?GEAR_RARE[g.rare].name+"・":"")+"鍛造碎片 +"+scraps,serif(18,"#fdf0c8",5)).setOrigin(.5).setDepth(12.3).setAlpha(0);
      made.push(name,sub);
      this.hallChest.prize={name:name.text,sub:sub.text};
      this.tweens.add({targets:[name,sub],alpha:1,delay:420,duration:300});
      /* 停一下讓人看清楚，再飛進主角身上收下 */
      this.time.delayedCall(2600,()=>{
        this.tweens.add({targets:[name,sub],alpha:0,duration:260});
        this.tweens.add({targets:[halo,icon],x:()=>this.hero.x,y:()=>this.hero.body.center.y,scale:0,duration:420,ease:"Cubic.easeIn",onComplete:()=>{
          made.forEach(o=>o.destroy());playCue("loot-get");this.fxHeartFlash(this.hero.x,this.hero.y-50);this.hallChest.busy=false;
          setMsg(g?"收下「"+g.name+"」和 "+scraps+" 片鍛造碎片，到裝備頁換上。":"收下 "+scraps+" 片鍛造碎片。",true);
        }});
      });
    });
  }
};
/* 變身鍵閃一下（教新能力時指給玩家看） */
function flashKey(cls,ms=6000){
  for(const el of document.querySelectorAll("."+cls+",#"+cls)){
    clearTimeout(el.flashTimer);el.classList.add("hint-flash");el.flashTimer=setTimeout(()=>el.classList.remove("hint-flash"),ms)}
}
if(BattleScene)Object.assign(BattleScene.prototype,SCENE_V82);

/* ---------- 天降大印：銅印圖取代程式畫的印章（只換樣子，判定與預警時間在 quest-foes.js） ---------- */
function sceneSeal(scene,layer,x,bottomY,half,alpha){
  if(!scene.textures.exists("quest-stamp-press")){ /* 圖沒抓到：用程式畫的銅印，一定看得到東西掉下來 */
    const g=layer,y=bottomY;
    g.fillStyle(0x2a1a0a,alpha).fillEllipse(x,y-126,50,40).fillRect(x-15,y-116,30,46);
    g.fillStyle(0xb07a34,alpha).fillEllipse(x,y-128,42,32).fillRect(x-11,y-116,22,46);
    g.fillStyle(0x3a2410,alpha).fillPoints([{x:x-30,y:y-66},{x:x+30,y:y-66},{x:x+half,y:y-40},{x:x+half,y},{x:x-half,y},{x:x-half,y:y-40}],true);
    g.fillStyle(0x9a6a2c,alpha).fillRect(x-half+5,y-36,half*2-10,28);
    g.lineStyle(3,0xf0d79a,alpha).strokeRect(x-half+2,y-40,half*2-4,38);
    g.fillStyle(0xff3f58,alpha).fillRect(x-half+4,y-6,half*2-8,6);
    return;
  }
  let im=layer.seal;
  if(!im||!im.scene){
    im=layer.seal=scene.add.image(0,0,"quest-stamp-press").setOrigin(.5,.97).setDepth(10.7);
    const clear=layer.clear.bind(layer);layer.clear=()=>{im.setVisible(false);return clear()}; /* 跟著這層畫面一起清掉 */
  }
  const w=half*2.16;
  im.setPosition(x,bottomY).setDisplaySize(w,w*im.height/im.width).setAlpha(alpha).setVisible(true);
}
