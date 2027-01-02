"use strict";
/* v94 倒下：先用受傷姿勢往後仰 → 身體著地的那一刻換成躺平的圖（塵土、落地聲同一刻），手上那把武器平放在手邊。
   倒地圖沒載到就照舊整張轉倒（game.js 的 die()）。
   收尾不必各條復活路徑自己寫：syncHeroVisual 每格先看 dead，活過來的第一格就收掉。 */
/* recoil／calm＝往後仰幾毫秒（減少動態時較短）；lean＝仰幾度；hold＝躺下後至少停多久才起來；
   giveUp＝這麼久還沒著地（掉進缺口）就放回剛才站的地方；shift＝身體中心往後挪多少；sink＝貼地時壓進地面幾像素 */
const HERO_DOWN={recoil:200,calm:120,lean:16,hold:300,giveUp:900,shift:30,sink:1,armY:9,tint:0xd6cab9,
  armX:{builder:6,mechanic:10,appraiser:-38}}; /* 武器靠手的那一端離身體中心幾像素（正＝往腳的方向） */
/* 受傷圖拿哪一格當「往後仰」：腳還踩著地、頭往後的那格 */
const HERO_DOWN_FRAME={builder:0,mechanic:0,appraiser:1};
/* 鎚子與法杖的武器圖層只有頭，柄畫在人身上；躺下後人身上沒有柄，要另外畫。len＝柄尾到武器中心（畫面像素） */
const HERO_DOWN_SHAFT={builder:{len:70,w:7},appraiser:{len:104,w:4.5}};
/* 倒下時整個畫面幾乎全暗，只留人和手邊的武器在一小圈光裡；「被什麼打倒了」是一行素色的字（treasure.js 的 #treasureFall，樣式在 css/fall.css，認 body.hero-fallen）。
   dim＝暗到幾成；depth＝暗幕連畫面上的目標字、小地圖（49）一起蓋住；voice＝同一個人聲，三個職業高低不同 */
const HERO_FALL={dim:.97,calm:.94,light:.34,fade:480,out:260,depth:52,voice:{builder:.92,mechanic:1.05,appraiser:1}};
const heroDownKey=sheet=>sheet+"-down"; /* 開頭跟站立圖一樣，換角色時 releaseOtherHeroes 會一起放掉 */
const heroDownFile=sheet=>"assets/hd94/"+sheet+"-down.webp";

const HeroFall={
  start(s){
    this.end(s,true);
    const F=HERO_FALL,h=s.hero,add=(o,at)=>o.setDepth(F.depth+at).setAlpha(0);
    const veil=add(s.add.rectangle(585,270,1500,760,0x04050d).setScrollFactor(0).setName("fall-veil"),0);
    const glow=add(s.add.image(h.x,h.y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xc9cfe2).setDisplaySize(380,130),.1); /* 照在身上的一小片光：素色、很淡 */
    s.fallFx={veil,glow};
    for(const o of [s.heroShadow,s.heroVisual])if(o){o.setData("fallDepth",o.depth);o.setDepth(F.depth+(o===s.heroVisual?1:.9))}
    s.tweens.add({targets:veil,alpha:s.fxReduced?F.calm:F.dim,duration:F.fade,ease:"Sine.Out"});
    s.tweens.add({targets:glow,alpha:F.light,delay:160,duration:F.fade});
    document.body.classList.add("hero-fallen");
  },
  /* 月光跟著身體 */
  place(s,x,y){s.fallFx?.glow.setPosition(x,y-14)},
  end(s,now){
    document.body.classList.remove("hero-fallen");
    const f=s.fallFx;if(!f)return;s.fallFx=null;
    for(const o of [s.heroShadow,s.heroVisual])if(o?.active)o.setDepth(o.getData("fallDepth"));
    const all=Object.values(f);s.tweens.killTweensOf(all);
    if(now)for(const o of all)o.destroy();
    else s.tweens.add({targets:all,alpha:0,duration:HERO_FALL.out,onComplete:()=>all.forEach(o=>o.destroy())});
  }
};

const HeroDown={
  /* 圖回來時已經換了角色就不要加進去，不然舊角色的貼圖會一直留著 */
  warm(s){const sheet=s.cfg.sheet;return s.loadSceneImage(heroDownKey(sheet),heroDownFile(sheet),()=>s.cfg.sheet===sheet)},
  ready(s){return s.textures.exists(heroDownKey(s.cfg.sheet))},
  start(s){
    const h=s.hero,v=s.heroVisual,recoil=s.fxReduced?HERO_DOWN.calm:HERO_DOWN.recoil;
    s.tweens.killTweensOf(v);v.setAlpha(1); /* 受傷的閃爍不能帶到地上 */
    h.body.setGravityY(0); /* 跳到一半倒下：恢復一般重力，直直落下 */
    h.setVelocity(0,Math.max(0,h.body.velocity.y));
    s.knowledgeAura?.setVisible(false);
    s.downed={at:s.time.now,recoil,face:s.face,lying:false,lyAt:0,then:null,arm:null,dx:0,half:0,frozen:false};
    const hurt=s.cfg.sheet+"-hurt-sheet";
    const frame=HERO_DOWN_FRAME[s.cfg.jobKey]??0;
    if(s.textures.exists(hurt)&&s.textures.get(hurt).has(frame))s.setHeroFrame(hurt,frame);
    s.heroAttackLean=s.tweens.add({targets:s,heroLean:Phaser.Math.DegToRad(-s.face*HERO_DOWN.lean),duration:recoil,ease:"Quad.easeIn"});
  },
  /* 倒下期間每格呼叫 */
  step(s,time){
    const d=s.downed;if(!d)return;
    if(d.lying){if(d.then&&time-d.lyAt>=HERO_DOWN.hold){const f=d.then;d.then=null;f()}return}
    const h=s.hero,b=h.body,age=time-d.at;
    if(age<d.recoil)return;
    if(b.velocity.y>=0&&s.heroOnFloor())return this.land(s);
    if(age<HERO_DOWN.giveUp&&b.bottom<=GROUND_Y+60)return;
    /* 下面沒有地板（缺口、掉坑）：躺回最後站穩的地方 */
    const spot=s.floorSpot||{x:h.x,y:GROUND_Y};
    b.setAllowGravity(false);d.frozen=true;h.setVelocity(0,0);h.setPosition(spot.x,spot.y);s.syncHeroBody();
    this.land(s);
  },
  /* 起身前要先躺好：時間到或按鍵跳過時，人還在半空就等落地再說 */
  whenLying(s,done){
    const d=s.downed;
    if(!d||d.lying&&s.time.now-d.lyAt>=HERO_DOWN.hold)done();
    else d.then=done;
  },
  land(s){
    const d=s.downed,h=s.hero,v=s.heroVisual,art=s.cfg.sheet.slice(5);
    d.lying=true;d.lyAt=s.time.now;
    h.setVelocity(0,0);
    s.resetHeroLean();
    s.tweens.killTweensOf(v);
    v.anims.stop();v.setTexture(heroDownKey(s.cfg.sheet)).setAlpha(1).setOrigin(.5,1).setTint(HERO_DOWN.tint); /* 躺平的身體矮，暖灰要淡一點才看得清 */
    s.heroVisualFrame=null;
    d.scale=FORM_BODY["人"].display/(HERO_POSES[art]?.idle?.[0]||300); /* 跟站立圖同一個比例 */
    d.half=v.width*d.scale/2;
    d.dx=this.fit(s,h.x,h.body.bottom,d.half,d.face)-h.x;
    d.arm=this.layArm(s,d.face);
    this.place(s);
    const x=h.x+d.dx,y=h.body.bottom;
    for(const side of [-1,1])s.fxDust(x+side*d.half*.55,y+2,1.25,.75);
    s.fxBurst(x,y-4,{n:s.fxReduced?5:10,dir:-Math.PI/2,spread:2.6,speed:[30,140],grav:330,colors:[0xaeb8dd,0x8a93b8],blend:"NORMAL",ttl:[300,600]});
    playSfx("land",{hard:true});
    s.fxShake(90,.0028);
  },
  /* 身體中心放哪裡：往後挪一點（往後倒），但不穿牆、不懸在高台或缺口外 */
  fit(s,x,floor,half,face){
    let lo=s.worldL||0,hi=s.worldW||Infinity,left=Infinity,right=-Infinity;
    for(const b of s.physics.world.staticBodies.entries){
      if(!b.enable)continue;
      if(Math.abs(b.top-floor)<=4){if(b.left<=x+1&&b.right>=x-1){left=Math.min(left,b.left);right=Math.max(right,b.right)}}
      else if(b.top<floor-12&&b.bottom>floor-12){if(b.right<=x)lo=Math.max(lo,b.right);else if(b.left>=x)hi=Math.min(hi,b.left)}
    }
    if(right>left){lo=Math.max(lo,left-8);hi=Math.min(hi,right+8)}
    return hi-lo<half*2?(lo+hi)/2:Phaser.Math.Clamp(x-face*HERO_DOWN.shift,lo+half,hi-half);
  },
  /* 手上那把武器：大小跟手持時一樣；鎚子、法杖補上柄，整支平放（柄尾與武器頭都碰地） */
  layArm(s,face){
    const key=s.weaponKey;if(!key||!s.textures.exists(key))return null;
    const k=2,job=s.cfg.jobKey,shaft=HERO_DOWN_SHAFT[job],len=shaft?.len||0;
    const size=192*WEAPON_SCALE*(s.arm.tune?.size||1),head=s.textures.get(key).getSourceImage();
    const c=document.createElement("canvas");c.width=c.height=Math.ceil((len+size)*k*1.25);
    const x=c.getContext("2d"),mid=c.height/2,start=(c.width-(len+size)*k)/2;
    const cx=shaft?start+len*k+size*k*.06:c.width/2; /* 武器中心；柄尾在 start */
    const box=this.opaque(head);
    const drop=shaft?(box.bottom-.5)*size*k-shaft.w*k*.9:0; /* 頭的下緣比柄尾低多少 */
    x.imageSmoothingQuality="high";
    x.translate(start,mid);x.rotate(-Math.atan2(Math.max(0,drop),len*k||1));x.translate(-start,-mid);
    if(shaft)this.drawShaft(x,job,start,mid,cx-start,shaft.w*k,k);
    x.drawImage(head,cx-size*k/2,mid-size*k/2,size*k,size*k);
    const out=this.crop(c);c.width=c.height=0;
    if(!out)return null;
    s.dropTexture("down-arm");s.textures.addCanvas("down-arm",out);
    return s.add.image(0,0,"down-arm").setScale(1/k).setOrigin(face>0?0:1,1).setFlipX(face<0).setDepth((s.fallFx?HERO_FALL.depth+1:10)+.1);
  },
  drawShaft(x,job,from,y,len,w,k){
    const builder=job==="builder",end=from+len;
    const bar=(a,b,width,color)=>{x.lineCap="round";x.strokeStyle=color;x.lineWidth=width;x.beginPath();x.moveTo(a,y);x.lineTo(b,y);x.stroke()};
    const band=(at,long,thick)=>{x.fillStyle="#1d130c";x.fillRect(at-k*.6,y-thick/2-k*.6,long+k*1.2,thick+k*1.2);
      x.fillStyle="#9c7a3c";x.fillRect(at,y-thick/2,long,thick);x.fillStyle="#d9bd77";x.fillRect(at,y-thick*.28,long,thick*.2)};
    bar(from+w,end,w+1.6*k,"#130d0e");
    bar(from+w,end,w,builder?"#4a2a20":"#2e3347");
    bar(from+w,end-w,w*.24,builder?"#7d5034":"#7d87a4");
    if(builder){ /* 皮革纏柄＋柄尾的金屬鈕 */
      x.strokeStyle="#241310";x.lineWidth=k*.8;
      for(let at=from+w*2;at<from+len*.45;at+=w*.7){x.beginPath();x.moveTo(at,y-w/2);x.lineTo(at+w*.35,y+w/2);x.stroke()}
      band(from+w*.2,w*1.1,w*1.35);band(from+len*.48,w*.5,w*1.2);
    }else{ /* 法杖：靠法球那段包金，尾端是尖錐 */
      band(end-len*.3,len*.3-w,w*1.25);band(from+len*.62,w*1.4,w*1.5);
      x.fillStyle="#9c7a3c";x.beginPath();x.moveTo(from,y);x.lineTo(from+w*3.6,y-w*.75);x.lineTo(from+w*3.6,y+w*.75);x.closePath();x.fill();
      band(from+w*3.4,w*.9,w*1.6);
    }
  },
  /* 圖裡看得見的範圍（0～1） */
  opaque(img){
    const c=document.createElement("canvas");c.width=img.width;c.height=img.height;
    const x=c.getContext("2d",{willReadFrequently:true});x.drawImage(img,0,0);
    const b=this.bounds(x,c.width,c.height),r=b?{bottom:b[3]/c.height}:{bottom:.5};
    c.width=c.height=0;return r;
  },
  bounds(x,w,h){
    const p=x.getImageData(0,0,w,h).data;let x0=w,y0=h,x1=0,y1=0;
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(p[(j*w+i)*4+3]>60){if(i<x0)x0=i;if(i>=x1)x1=i+1;if(j<y0)y0=j;if(j>=y1)y1=j+1}
    return x1>x0?[x0,y0,x1,y1]:null;
  },
  crop(c){
    const b=this.bounds(c.getContext("2d",{willReadFrequently:true}),c.width,c.height);if(!b)return null;
    const out=document.createElement("canvas");out.width=b[2]-b[0];out.height=b[3]-b[1];
    out.getContext("2d").drawImage(c,b[0],b[1],out.width,out.height,0,0,out.width,out.height);
    return out;
  },
  /* 躺著的每一格：人、武器、影子跟著腳下的地板走；疊在身上的東西收起來 */
  place(s){
    const d=s.downed,h=s.hero,v=s.heroVisual,floor=h.body.bottom,x=h.x+d.dx;
    v.setScale(d.scale).setRotation(0).setFlipX(d.face<0).setPosition(x,floor+HERO_DOWN.sink);
    s.heroWeapon?.setVisible(false);s.hideWeaponEdges?.();s.dress?.orb.setVisible(false);s.dress?.core.setVisible(false);s.heroSpirit?.setVisible(false);
    if(d.arm){
      d.arm.setPosition(x+d.face*(HERO_DOWN.armX[s.cfg.jobKey]||0),floor+HERO_DOWN.armY); /* 掉在手邊、身前的地面上：比人低一些才不會整把蓋住身體 */
      if(v.isTinted)d.arm.setTint(v.tintTopLeft);else d.arm.clearTint();
    }
    HatLayer.sync(s);BootLayer.sync(s);HaloLayer.sync(s); /* 躺平也戴著（這條路不經過 syncDress） */
    HeroFall.place(s,x,floor);
    s.heroShadow?.setPosition(x,floor+2).setScale(d.half/30,.9).setAlpha(.42);
  },
  clear(s){
    const d=s.downed;if(!d)return;s.downed=null;
    d.arm?.destroy();s.dropTexture("down-arm");
    if(d.frozen)s.hero.body.setAllowGravity(true);
    s.heroShadow?.setPosition(s.hero.x,GROUND_Y+6).setScale(1).setAlpha(.45);
    s.resetHeroLean();s.heroVisualFrame=null;
    const v=s.heroVisual;v.clearTint().setAlpha(1);
    if(v.texture.key===heroDownKey(s.cfg.sheet)){v.setTexture(s.cfg.sheet,"__BASE");s.restoreHeroIdle()}
  }
};
