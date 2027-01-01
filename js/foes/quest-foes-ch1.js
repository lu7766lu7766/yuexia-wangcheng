/* 第 1 章三位守衛（石匠、畫框、無頭）的招式與數值（加進 quest-foes.js 的 QUEST_MOVES）。 */
"use strict";
/* 第 1 章守衛。房間可直接將 ch1GuardBoss("mason" / "frame" / "headless") 放進 boss 欄。 */
const CH1_GUARD_MOVES={
  mason:{
    masonHead:{wind:[1150,1050],lock:370,flight:510,bounce:760,air:122,half:65,high:72,dmg:16,open:[1420,1270],text:"看石匠的頭會落在哪裡"},
    masonCollapse:{wind:[1120,1020],active:440,near:161,reach:236,high:82,dmg:20,open:[1650,1470],text:"石匠要倒下了，退開！",ground:true}
  },
  frame:{
    frameGrab:{wind:[980,910],active:350,near:34,reach:273,high:135,dmg:15,open:[1350,1170],text:"畫裡的手要伸出來了",then:"frameSpin"},
    frameSpin:{wind:[1060,960],active:530,near:233,reach:233,high:77,dmg:18,open:[1510,1320],text:"畫框要轉過來了，跳過！",spin:true,then:"frameGrab"}
  },
  headless:{
    lampSwing:{wind:[1040,925],active:400,near:55,reach:260,high:111,dmg:17,open:[1400,1250],text:"燈要揮過來了，退開！",then:"giantStomp"},
    giantStomp:{wind:[1340,1200],active:420,near:98,reach:98,high:64,dmg:20,open:[1670,1480],text:"牠要踏地了，跳過震波！",ground:true,wave:500,then:"giantStomp"}
  }
};

function ch1GuardBoss(kind,extra={}){
  if(!Object.hasOwn(CH1_GUARD_MOVES,kind))throw new RangeError("未知的第 1 章守衛："+kind);
  const {moveParams:overrides,...boss}=extra,base=CH1_GUARD_MOVES[kind],moves=Object.keys(base);
  const moveParams=Object.fromEntries(moves.map(name=>[name,{...base[name],...overrides?.[name]}]));
  return {
    pose:"guard-"+kind,tex:"enemy-gargoyle",height:{mason:231,frame:218,headless:244}[kind],
    body:{w:128,h:184,oy:9},fly:false,onPlinth:false,
    /* 接在序章第五關（2800）後面，三職業比例也相同 */
    hp:{mason:{builder:2800,mechanic:2310,appraiser:1120},frame:{builder:2900,mechanic:2390,appraiser:1160},headless:{builder:3000,mechanic:2475,appraiser:1200}}[kind],soft:{mechanic:.86,appraiser:.72},
    left:106,right:1064,weaken:.13,weakest:.58,gap:[820,630],roar:680,mercy:280,heart:35,
    moves,moveParams,settleMs:kind==="mason"?2400:0,
    ...boss
  };
}
/* 半血以後會接第二下：同一次出手只接一次，預告短一點，破綻留到接完才給 */
const CH1_CHAIN_WIND=780;
function ch1Chain(ctx,a){
  const to=ctx.cfg.then;
  if(!to||a.chained||!ctx.v([0,1]))return false;
  Object.assign(a,{chained:true,name:to,stage:"wind",t:0,left:undefined,right:undefined,impact:false,quick:CH1_CHAIN_WIND});
  ctx.boss.setAngle(0);playCue("foe-warn");
  return true;
}
function ch1GuardContact(ctx,left,right,high){
  const h=ctx.scene.heroHurtBox();
  return h.right>left&&h.left<right&&h.bottom>GROUND_Y-high&&h.top<GROUND_Y+4;
}

/* 掉下來的頭用原始出手圖分離出的頭骨，從手邊沿拋物線飛到紅圈。 */
QUEST_MOVES.masonHead={
  wind(ctx,a){
    const D=ctx.cfg,b=ctx.boss,h=ctx.hero,total=ctx.v(D.wind);
    const p=Math.min(1,a.t/total);
    if(a.t<total-D.lock||a.landing===undefined)a.landing=Phaser.Math.Clamp(h.x,92,ctx.room.width-92);
    a.dir=Math.sign(a.landing-b.x)||a.dir;b.setFlipX(a.dir>0).setTint(0xffd4a8);
    dangerSpot(ctx.fx,a.landing,GROUND_Y+1,D.half,22,p,a.t>=total-D.lock);
    ctx.say(D.text);
    if(a.t<total)return;
    a.stage="act";a.t=0;a.from=b.x+a.dir*85;a.y0=b.y+11;
    b.clearTint();ctx.hideWarn();playCue("foe-blade",.8);
  },
  act(ctx,a){
    const D=ctx.cfg,s=ctx.scene,p=Math.min(1,a.t/(a.bounced?D.bounce:D.flight));
    const x=Phaser.Math.Linear(a.from,a.landing,p),y=Phaser.Math.Linear(a.y0,GROUND_Y-22,p)-D.air*4*p*(1-p);
    dangerSpot(ctx.fx,a.landing,GROUND_Y+1,D.half,22,a.bounced?p:1);
    if(s.textures.exists("guard-mason-head"))ctx.moveImage("guard-mason-head",x,y,53,a.dir<0,p*a.dir*6.5);
    else ctx.front.fillStyle(0xb49e81,1).fillCircle(x,y,22);
    if(p<1)return;
    s.fxDust(x,GROUND_Y+2,1.65,.75);s.fxShake(150,.004);playSfx("land",{hard:true});
    if(ch1GuardContact(ctx,x-D.half,x+D.half,D.high))ctx.hurt(D.dmg,x);
    if(!ctx.isCurrent(a))return;
    if(!a.bounced&&ctx.v([0,1])){ /* 半血以後：頭落地會再彈向主角一次 */
      const to=Phaser.Math.Clamp(ctx.hero.x,x-300,x+300);
      Object.assign(a,{bounced:true,t:0,from:x,y0:GROUND_Y-22,landing:Phaser.Math.Clamp(to,92,ctx.room.width-92)});
      a.dir=Math.sign(a.landing-x)||a.dir;playCue("foe-warn");return;
    }
    ctx.open("masonHead");
  },
  open(ctx){ctx.boss.clearTint()}
};

/* 近身攻擊把預告的紅帶和容易被打到的高度共用。落地震波以整步的掃掠判定。 */
/* 無頭石衛揮燈：沿著燈走過的弧線拖一道暖光，燈走到哪光到哪 */
function ch1LampArc(ctx,a,p){
  const b=ctx.boss,d=a.dir,g=ctx.front;
  const P0={x:b.x-d*100,y:GROUND_Y-180},C={x:b.x+d*6,y:GROUND_Y-292},P1={x:b.x+d*100,y:GROUND_Y-112};
  const at=t=>({x:(1-t)*(1-t)*P0.x+2*(1-t)*t*C.x+t*t*P1.x,y:(1-t)*(1-t)*P0.y+2*(1-t)*t*C.y+t*t*P1.y});
  const head=Math.min(1,p*2.4),tail=Math.max(0,p*2.4-.75),fade=p<.45?1:Math.max(0,(1-p)/.55);
  for(let i=0;i<=18;i++){
    const k=i/18,q=at(tail+(head-tail)*k);
    g.fillStyle(0xff8a2e,.15*fade*k).fillCircle(q.x,q.y,6+20*k);
    g.fillStyle(0xffbe55,.32*fade*k).fillCircle(q.x,q.y,3+10*k);
  }
  const q=at(head);
  g.fillStyle(0xffd27a,.34*fade).fillCircle(q.x,q.y,30);g.fillStyle(0xffefc4,.5*fade).fillCircle(q.x,q.y,11);
  for(let i=0;i<7;i++){const e=at(tail+(head-tail)*((i*.37)%1));g.fillStyle(0xffd88a,.8*fade).fillCircle(e.x+((i*53)%23-11),e.y+((i*31)%19-9)+p*16,2.5)}
}
/* 缺角畫框伸手抓：手掃過的地方揚起一路灰塵和碎屑 */
function ch1ClawSweep(ctx,a,p){
  const b=ctx.boss,d=a.dir,D=ctx.cfg,g=ctx.front,fade=Math.max(0,1-p*p),reach=D.reach*.74;
  /* 很多大小不一的小塵團疊成一片，越靠手尖越濃、往上散開 */
  const rnd=n=>{const v=Math.sin(n*127.1)*43758.5453;return v-Math.floor(v)};
  for(let i=0;i<70;i++){
    const k=rnd(i),spread=14+26*k+30*p,x=b.x+d*(50+(reach-50)*k)+(rnd(i+.3)-.5)*26,y=GROUND_Y-112+k*48+(rnd(i+.6)-.5)*spread-p*26*rnd(i+.9);
    g.fillStyle([0xd8c8a8,0xb3a084,0x93826a][i%3],.26*fade*(.35+.65*k)).fillCircle(x,y,3+rnd(i+.2)*9+p*5);
  }
  for(let i=0;i<9;i++){
    const k=((i*.31)%1)*.6+.4,x=b.x+d*(52+(reach-52)*k)+d*p*(14+i*3),y=GROUND_Y-112+k*52-p*(30-(i%3)*18)+((i*17)%13-6);
    g.fillStyle(i%2?0xe6d6b4:0x9c8a70,.95*fade).fillRect(x,y,4+i%3,3+i%2);
  }
}
const CH1_GUARD_STRIKE={
  open(ctx){ctx.boss.clearTint()},
  wind(ctx,a){
    const D=ctx.cfg,b=ctx.boss,h=ctx.hero,total=a.quick||ctx.v(D.wind),p=Math.min(1,a.t/total);
    if(p<(a.quick?.45:.58)||a.left===undefined){
      a.dir=Math.sign(h.x-b.x)||a.dir;b.setFlipX(a.dir>0);
      const x0=b.x-a.dir*D.near,x1=b.x+a.dir*D.reach;
      a.left=Math.min(x0,x1);a.right=Math.max(x0,x1);
    }
    b.setTint(p>.64?0xffb09b:0xffdac1);
    dangerBand(ctx.fx,a.left,GROUND_Y-D.high,a.right-a.left,D.high+3,p);
    if(D.wave)for(const dir of [-1,1]){
      const x=b.x+dir*D.reach;
      dangerArrows(ctx.fx,x+dir*30,dir>0?ctx.room.width-40:ctx.room.gate+40,dir,GROUND_Y-20,{k:.35+.65*p});
    }
    ctx.say(D.text);
    if(a.t<total)return;
    a.stage="act";a.t=0;b.clearTint();ctx.hideWarn();
    CH1_GUARD_STRIKE.act(ctx,a);
  },
  act(ctx,a){
    const D=ctx.cfg,s=ctx.scene,b=ctx.boss,p=Math.min(1,a.t/D.active);
    const at=D.ground?b.x:b.x+a.dir*D.reach*.67;
    if(!a.impact){
      a.impact=true;s.fxShake(D.ground?220:110,D.ground?.007:.003);
      if(D.ground){playSfx("land",{hard:true});s.fxDust(at,GROUND_Y+2,2,.85)}
      else playCue("foe-blade",D.spin?1.02:.86);
      if(ch1GuardContact(ctx,a.left,a.right,D.high))ctx.hurt(D.dmg,b.x);
      if(!ctx.isCurrent(a))return;
      if(D.wave)for(const dir of [-1,1])ctx.spawnWave({move:a.name,dir,x:b.x+dir*(D.reach-13),hit:false});
    }
    if(D.spin){
      b.setAngle(Math.sin(p*Math.PI)*a.dir*13);
      ctx.front.lineStyle(5,0xffd69a,.62*(1-p)).strokeEllipse(b.x,GROUND_Y-55,D.reach*1.85,66);
    }else if(a.name==="lampSwing")ch1LampArc(ctx,a,p);
    else if(a.name==="frameGrab")ch1ClawSweep(ctx,a,p);
    if(p>=1&&ctx.isCurrent(a)&&!ch1Chain(ctx,a))ctx.open(a.name);
  },
  stepWave(ctx,w,_time,dt){
    const D=ctx.cfg,old=w.x;
    w.x+=w.dir*D.wave*dt/1000;
    const min=Math.min(old,w.x)-22,max=Math.max(old,w.x)+22;
    if(!w.hit&&ch1GuardContact(ctx,min,max,49)){w.hit=true;ctx.hurt(D.dmg,w.x-w.dir*32)}
    /* 石刺一路往外頂：最前面最高，後面跟著縮回去 */
    for(let i=2;i>=0;i--)dangerThorns(ctx.fx,w.x-w.dir*i*38-24,GROUND_Y+3,48,56-i*20,1-i*.3);
    return w.x>ctx.room.gate-40&&w.x<ctx.room.width+40;
  }
};
for(const name of ["masonCollapse","frameGrab","frameSpin","lampSwing","giantStomp"])QUEST_MOVES[name]=CH1_GUARD_STRIKE;
