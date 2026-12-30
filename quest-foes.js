"use strict";
/* v73 探索關卡守衛招式庫：每招都有統一的三階段（wind 起手預告 → act 發動 → open 破綻），
   各關守衛只要在 quest-rooms.js 用 moves 陣列指定招式名稱，並於 moveParams 填入數值。 */
const QUEST_MOVES={
  /* 俯衝：升空跟著人，最後 lock 毫秒鎖定落點，砸落後進入破綻 */
  dive:{
    wind(ctx,a,time,dt){
      const D=ctx.cfg,b=ctx.boss,h=ctx.hero,r=ctx.room,w=ctx.v(D.wind);
      const lock=a.t>=w-D.lock,l=1-Math.exp(-dt/120);
      if(!lock)a.x=Phaser.Math.Clamp(h.x,r.gate+80,r.width-80);
      b.x+=(a.x-b.x)*l;b.y+=(D.top-b.y)*l;
      b.setFlipX(a.x>b.x+6||(b.flipX&&a.x>b.x-6)).setAngle((b.flipX?1:-1)*-14).setScale(ctx.k*.97,ctx.k*1.03).setTint(lock?0xff8a8a:0xffd0c0);
      const p=a.t/w,g=ctx.fx;
      g.fillStyle(0xff2d45,.07+.11*p).fillRect(a.x-D.half,b.y+60,D.half*2,GROUND_Y-b.y-56);
      g.fillStyle(0xff2d45,.26+.3*p).fillEllipse(a.x,GROUND_Y+3,D.half*2,26);
      g.lineStyle(lock?5:3,lock?0xffffff:0xffb0ba,.6+.4*p).strokeEllipse(a.x,GROUND_Y+3,D.half*2*(1.6-.6*p),26*(1.6-.6*p));
      ctx.say("離開紅圈");
      if(a.t>=w){a.stage="act";a.t=0;a.x0=b.x;a.y0=b.y;ctx.hideWarn();playSfx("dash")}
    },
    act(ctx,a,time){
      const D=ctx.cfg,s=ctx.scene,b=ctx.boss,h=ctx.hero;
      const p=Math.min(1,a.t/D.fall),q=p*p;
      b.setPosition(a.x0+(a.x-a.x0)*q,a.y0+(ctx.floorY-a.y0)*q).setAngle((b.flipX?1:-1)*24);ctx.ghost(time,30);
      if(p<1)return;
      s.fxDust(b.x,GROUND_Y+2,2.1,1);s.fxRing(b.x,GROUND_Y-12,0xffb48a,2);s.fxShake(200,.008);playSfx("land",{hard:true});
      s.fxBurst(b.x,GROUND_Y-10,{n:18,dir:-Math.PI/2,spread:2.6,speed:[90,380],grav:760,colors:[0x9aa0b4,0x6b7186,0xffb48a],blend:"NORMAL",ttl:[300,700],scale:1.3});
      if(Math.abs(h.x-a.x)<D.half)ctx.hurt(D.dmg,b.x);
      if(ctx.isCurrent(a)){ctx.squash();ctx.open("dive")}
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/190);
      b.y+=(ctx.floorY+6-b.y)*Math.min(1,dt/60);b.setAngle(3*p).setScale(ctx.k*1.02,ctx.k*(.955+.012*p));
    }
  },
  /* 衝撞：整條紅光帶，跳過去或站上浮台；撞牆後暈眩（最大破綻） */
  charge:{
    pickDir(ctx,b,h){
      let dir=Math.sign(h.x-b.x)||-1;
      if(Math.abs(ctx.wall(dir)-b.x)<ctx.cfg.run)dir=-dir; /* 沒有衝刺距離就往另一側衝 */
      return dir;
    },
    wind(ctx,a,time,dt){
      const C=ctx.cfg,b=ctx.boss,w=ctx.v(C.wind),p=a.t/w,g=ctx.fx,end=ctx.wall(a.dir)+a.dir*90;
      b.y+=(ctx.floorY+5-b.y)*(1-Math.exp(-dt/80));b.setAngle(a.dir*(-6+Math.sin(time/30)*1.4*p)).setScale(ctx.k*(1-.05*p),ctx.k*(1-.05*p)).setTint(0xffa08a);
      if(b.y<ctx.floorY-30)a.t=Math.min(a.t,w*.4);
      g.fillStyle(0xff2d45,.2+.24*Math.abs(Math.sin(time/90))).fillRect(Math.min(b.x,end),GROUND_Y-C.high,Math.abs(end-b.x),C.high+6);
      g.fillStyle(0xffd0d6,.9);
      for(let x=b.x+a.dir*100;(end-20*a.dir-x)*a.dir>0;x+=a.dir*84)g.fillTriangle(x-a.dir*12,GROUND_Y-52,x-a.dir*12,GROUND_Y-20,x+a.dir*14,GROUND_Y-36);
      ctx.say("跳起或上平台");
      if(a.t>=w){a.stage="act";a.t=0;ctx.hideWarn();playSfx("dash")}
    },
    act(ctx,a,time,dt){
      const C=ctx.cfg,s=ctx.scene,b=ctx.boss,h=ctx.hero,wall=ctx.wall(a.dir);
      b.x+=a.dir*ctx.v(C.speed)*dt/1000;b.y=ctx.floorY+4;b.setAngle(a.dir*13).setScale(ctx.k*1.05,ctx.k*.96);ctx.ghost(time,42);
      if(time-(a.dust||0)>50){a.dust=time;s.fxDust(b.x-a.dir*70,GROUND_Y+2,1.2,.6)}
      if(!a.hit&&Math.abs(h.x-b.x)<74&&h.body.bottom>GROUND_Y-C.high){a.hit=true;ctx.hurt(C.dmg,b.x-a.dir*40)}
      if(!ctx.isCurrent(a)||(b.x-wall)*a.dir<0)return;
      b.x=wall;b.clearTint();s.fxShake(260,.009);s.fxDust(wall+a.dir*70,GROUND_Y,1.9,.9);playSfx("land",{hard:true});
      s.fxBurst(wall+a.dir*80,GROUND_Y-90,{n:18,dir:a.dir>0?Math.PI:0,spread:2,speed:[80,330],grav:600,colors:[0x9aa0b4,0x6b7186,0xd8dcea],blend:"NORMAL",ttl:[320,760],scale:1.3});
      ctx.open("charge");
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/70);
      b.y+=(ctx.floorY+6-b.y)*Math.min(1,dt/60);b.setAngle(5*p).setScale(ctx.k*1.02,ctx.k*(.955+.012*p));
      ctx.say("✶ 撞暈了！快攻擊 ✶","#ffe27a");
    }
  },
  /* 重擊震波：砸地，兩道貼地岩浪往左右跑 */
  slam:{
    wind(ctx,a,time,dt){
      const M=ctx.cfg,b=ctx.boss,h=ctx.hero,w=ctx.v(M.wind),p=Math.min(1,a.t/w),g=ctx.fx;
      b.y+=(ctx.floorY-b.y)*(1-Math.exp(-dt/80));b.setFlipX(h.x>b.x).setAngle((b.flipX?-1:1)*9*p).setScale(ctx.k*(1-.05*p),ctx.k*(1+.07*p)).setTint(0xffd98a);
      const x=b.x,y=b.y-ctx.room.boss.height/2-4;
      [[0xb4541f,.35,1],[0xffb24a,.65,.66],[0xfff2c4,.95,.34]].forEach(([c,al,k])=>g.fillStyle(c,al).fillCircle(x,y,(10+22*p+Math.sin(time/40)*2)*k));
      g.fillStyle(0xff2d45,.18+.25*p).fillRect(b.x-M.near,GROUND_Y-6,M.near*2,12);
      g.fillStyle(0xffd0d6,.4+.5*p);for(const d of [-1,1])for(let i=1;i<=3;i++){const ax=b.x+d*(M.near+i*46);g.fillTriangle(ax-d*8,GROUND_Y-26,ax-d*8,GROUND_Y-6,ax+d*10,GROUND_Y-16)}
      ctx.say("跳過震波");
      if(a.t<w)return;
      a.stage="act";a.t=0;
      QUEST_MOVES.slam.act(ctx,a);
    },
    act(ctx,a){
      const M=ctx.cfg,s=ctx.scene,b=ctx.boss,h=ctx.hero;
      b.setTint(0xffffff);s.fxDust(b.x,GROUND_Y+2,2.2,1);s.fxRing(b.x,GROUND_Y-14,0xffd98a,2.2);s.fxShake(260,.009);playSfx("land",{hard:true});
      if(Math.abs(h.x-b.x)<M.near&&h.body.bottom>GROUND_Y-72)ctx.hurt(M.dmg,b.x);
      if(!ctx.isCurrent(a))return;
      for(const d of [-1,1])ctx.spawnWave({move:"slam",x:b.x+d*M.near*.7,d,v:ctx.v(M.wave)});
      ctx.squash();ctx.open("slam");
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/190);
      b.y+=(ctx.floorY+6-b.y)*Math.min(1,dt/60);b.setAngle(3*p).setScale(ctx.k*1.02,ctx.k*(.955+.012*p));
    },
    stepWave(ctx,w,time,dt){
      const M=ctx.cfg,s=ctx.scene,h=ctx.hero,r=ctx.room,g=ctx.fx;
      w.x+=w.d*w.v*dt/1000;
      if(time-(w.dust||0)>70){w.dust=time;s.fxDust(w.x-w.d*16,GROUND_Y+2,.9,.5)}
      [[0,44,17],[-20,32,14],[-38,20,12]].forEach(([o,high,half],i)=>{const x=w.x+w.d*o,up=high*(.88+.12*Math.sin(time/36+i));
        g.fillStyle(0x4a3322,1).fillTriangle(x-half,GROUND_Y+4,x+half,GROUND_Y+4,x+w.d*7,GROUND_Y-up);
        g.fillStyle(0xffb24a,.9).fillTriangle(x-half*.45,GROUND_Y+4,x+half*.45,GROUND_Y+4,x+w.d*5,GROUND_Y-up*.72)});
      if(!w.hit&&Math.abs(h.x-w.x)<36&&h.body.bottom>GROUND_Y-M.waveHigh){w.hit=true;ctx.hurt(M.dmg,w.x-w.d*30)}
      return w.x>r.gate-40&&w.x<r.width+40;
    }
  }
};

/* 旋轉的四邊形紙張：w、h 半寬高；回傳四角座標給摺線用 */
function questSheet(g,x,y,w,h,ang,fill,line,alpha=1){
  const c=Math.cos(ang),n=Math.sin(ang),at=(u,v)=>({x:x+u*c-v*n,y:y+u*n+v*c});
  const pts=[at(-w,-h),at(w,-h),at(w,h),at(-w,h)];
  g.fillStyle(fill,alpha).fillPoints(pts,true);
  if(line!==undefined)g.lineStyle(2,line,alpha).strokePoints(pts,true,true);
  return at;
}
/* 信封：摺線＋紅蠟封 */
function questEnvelope(g,x,y,w,h,ang,alpha=1){
  const at=questSheet(g,x,y,w,h,ang,0xfff4d6,0x4a3322,alpha),a=at(-w,-h),m=at(0,h*.18),b=at(w,-h);
  g.lineStyle(2,0x8a6a44,alpha*.9).lineBetween(a.x,a.y,m.x,m.y).lineBetween(m.x,m.y,b.x,b.y);
  g.fillStyle(0x7d1526,alpha).fillCircle(m.x,m.y,h*.42);g.fillStyle(0xd63a50,alpha).fillCircle(m.x-1,m.y-1,h*.28);
}
/* 墨柱：由地面往上噴的墨泉——邊緣參差、墨絲往上竄、頂端向兩側炸開並甩出墨滴 */
function questInkPillar(g,x,half,hh,time){
  const base=GROUND_Y+4,top=GROUND_Y-hh,T=time/1000,noise=(q,k)=>Math.sin(q*17-T*26+k)*.5+Math.sin(q*41-T*39+k*2.3)*.32+Math.sin(q*7+k)*.3;
  const shape=q=>.62+.5*Math.pow(1-q,5)+.5*Math.pow(q,7); /* 底座寬、腰身窄、頂端張開 */
  const body=(k,color,alpha,amp)=>{const L=[],R=[];
    for(let i=0;i<=16;i++){const q=i/16,y=base-(base-top)*q,w=half*k*shape(q);L.push({x:x-w+noise(q,x*.01)*amp,y});R.unshift({x:x+w+noise(q,x*.01+4)*amp,y})}
    /* 頂端尖刺狀水花 */
    const w=half*k*shape(1);for(let i=1;i<8;i++){const u=i/8*2-1,sp=i%2?26+14*Math.sin(T*31+i*2):-4;L.push({x:x+u*w*1.18,y:top-sp*(1-.35*Math.abs(u))})}
    g.fillStyle(color,alpha).fillPoints(L.concat(R),true)};
  body(1,0x0c0a1c,.96,7);body(.74,0x221a4a,.95,8);
  for(let i=0;i<7;i++){const u=(i-3)/3.6,off=(T*2.6+i*.37)%1,q0=off*.8,q1=Math.min(1,q0+.2+.06*(i%3)),px=q=>x+u*half*shape(q)*.72+noise(q,i)*4;
    g.lineStyle(i%2?5:3,[0x8f74f5,0xcdbcff,0x6b4bd6][i%3],.8);
    for(let k=0;k<4;k++){const a=q0+(q1-q0)*k/4,b=q0+(q1-q0)*(k+1)/4;g.lineBetween(px(a),base-(base-top)*a,px(b),base-(base-top)*b)}}
  for(let i=0;i<10;i++){const t=(T*2.2+i*.31)%1,dir=i%2?1:-1,vx=dir*(18+i*5.5)*t*1.6,y=top-4-70*t+120*t*t,k=(6.5-(i%4))*(1-.55*t);
    g.fillStyle(0x0c0a1c,.95).fillCircle(x+dir*half*.5+vx,y,k);g.fillStyle(0x9d84f2,.85).fillCircle(x+dir*half*.5+vx-k*.25,y-k*.3,k*.34)}
  g.fillStyle(0x0c0a1c,.92).fillEllipse(x,base+1,half*3,20);g.fillStyle(0x3a2b78,.8).fillEllipse(x,base,half*2.2,11);
  for(const d of [-1,1])for(let i=0;i<3;i++)g.fillStyle(0x0c0a1c,.95).fillTriangle(x+d*half*(.7+i*.28),base+2,x+d*half*(1+i*.28),base+2,x+d*half*(1.02+i*.34),base-26+i*7+4*Math.sin(T*30+i));
}
/* 墨浪：往前捲的浪頭（d 為前進方向），浪面有金色「大」字筆觸 */
function questInkWave(g,x,d,high,time){
  const b=Math.sin(time/70)*3,at=(u,v)=>({x:x+u*d,y:GROUND_Y+4-v*(high+4)/60}),poly=(c,a,p)=>g.fillStyle(c,a).fillPoints(p.map(([u,v])=>at(u,v)),true);
  poly(0x0f0c22,.97,[[-66,0],[-52,14],[-38,32],[-20,49+b],[4,60],[24,58],[38,49],[45,37],[37,41],[29,40],[27,30],[33,17],[46,6],[54,0]]);
  poly(0x33266e,.9,[[-48,3],[-34,22],[-16,41+b],[4,52],[20,51],[29,46],[20,38],[19,26],[26,12],[34,3]]);
  g.lineStyle(3,0x9d84f2,.9);[[-38,32],[-20,49+b],[4,60],[24,58],[38,49],[45,37]].reduce((p,q)=>{const m=at(...p),n=at(...q);g.lineBetween(m.x,m.y,n.x,n.y);return q});
  for(const [u,v,k] of [[46,34,4.5],[52,26+b,3],[40,55,3.5],[30,66+b,2.5],[-30,48,3]]){const m=at(u,v);g.fillStyle(0x1b1638,.95).fillCircle(m.x,m.y,k)}
  const gx=x-8*d,gy=GROUND_Y-high*.42;
  g.lineStyle(5,0xf3d27a,1).lineBetween(gx-15,gy-5,gx+15,gy-5).lineBetween(gx,gy-18,gx-2,gy-3).lineBetween(gx-2,gy-3,gx-14,gy+15).lineBetween(gx,gy-3,gx+14,gy+15);
}

/* ===== pro-02 偷信鬼 & pro-03 地圖冊 招式 ===== */
Object.assign(QUEST_MOVES,{
  /* 連環飛信：站定朝前貼地丟三封信（高 44、速 440），間隔 820ms（半血 720ms） */
  letters:{
    wind(ctx,a,time,dt){
      const C=ctx.cfg,b=ctx.boss,r=ctx.room,w=ctx.v(C.wind),p=Math.min(1,a.t/w),g=ctx.fx;
      b.y+=(ctx.floorY-b.y)*(1-Math.exp(-dt/90));
      b.setFlipX(a.dir>0).setAngle(a.dir*(-5+Math.sin(time/35)*2*p)).setTint(0xffc09a);
      const end=a.dir>0?r.width-40:r.gate+40;
      g.fillStyle(0xff2d45,.18+.22*Math.abs(Math.sin(time/95))).fillRect(Math.min(b.x,end),GROUND_Y-C.high,Math.abs(end-b.x),C.high+4);
      g.fillStyle(0xffd0d6,.85);
      for(let x=b.x+a.dir*90;(end-20*a.dir-x)*a.dir>0;x+=a.dir*110)g.fillTriangle(x-a.dir*10,GROUND_Y-32,x-a.dir*10,GROUND_Y-12,x+a.dir*14,GROUND_Y-22);
      ctx.say("連跳避開");
      if(a.t>=w){a.stage="act";a.t=0;a.sent=0;a.nextAt=0;ctx.hideWarn()}
    },
    act(ctx,a,time,dt){
      const C=ctx.cfg,b=ctx.boss,gap=ctx.v(C.interval);
      b.y+=(ctx.floorY-b.y)*(1-Math.exp(-dt/90));
      b.setFlipX(a.dir>0).setAngle(a.dir*6).clearTint();
      ctx.say("跳過");
      if(a.sent<C.count&&a.t>=a.nextAt){
        a.sent++;a.nextAt+=gap;playCue("foe-paper");
        ctx.spawnWave({move:"letters",x:b.x+a.dir*44,d:a.dir,v:C.speed,high:C.high,dmg:C.dmg});
      }
      if(a.sent>=C.count&&a.t>=(C.count-1)*gap+260)ctx.open("letters");
    },
    open(ctx,_a,time,dt){
      const b=ctx.boss,p=Math.sin(time/180);
      b.y+=(ctx.floorY+4-b.y)*Math.min(1,dt/60);b.setAngle(3*p).setScale(ctx.k*1.02,ctx.k*(.96+.01*p));
    },
    stepWave(ctx,w,_time,dt){
      const h=ctx.hero,r=ctx.room,g=ctx.front;
      w.x+=w.d*w.v*dt/1000;
      const y=GROUND_Y-w.high/2-2;
      /* 白色信封＋紅蠟封 */
      for(let i=3;i;i--)g.fillStyle(0xffe2b0,.34-.08*i).fillTriangle(w.x-w.d*(14+i*20),y,w.x-w.d*8,y-12+i*2,w.x-w.d*8,y+12-i*2);
      questEnvelope(g,w.x,y,23,14,w.d*(.12+Math.sin(_time/60)*.12));
      if(!w.hit&&Math.abs(h.x-w.x)<28&&h.body.bottom>GROUND_Y-w.high){w.hit=true;ctx.hurt(w.dmg,w.x-w.d*20)}
      return w.x>r.gate-40&&w.x<r.width+40;
    }
  },
  /* 信雨：飛高，地上亮 4 個落點（半寬 ≤65、相鄰空隙 ≥140），砸落後喘息 1.2 秒 */
  letterRain:{
    wind(ctx,a,time,dt){
      const C=ctx.cfg,b=ctx.boss,h=ctx.hero,r=ctx.room,w=ctx.v(C.wind),p=Math.min(1,a.t/w),g=ctx.fx;
      if(!a.spots){
        const step=C.spacing,n=C.count,lo=r.gate+110,hi=r.width-110;
        /* 四柱等距不擠在一起；選一種排法讓某一柱最靠近主角（站著不動必中） */
        const starts=Array.from({length:n},(_,k)=>Phaser.Math.Clamp(h.x-k*step,lo,hi-(n-1)*step)),miss=(x0,k)=>Math.abs(x0+k*step-h.x);
        const k=starts.reduce((bi,x0,i)=>miss(x0,i)<miss(starts[bi],bi)?i:bi,0);
        a.spots=Array.from({length:n},(_,i)=>Math.round(starts[k]+i*step));
      }
      b.y+=(C.top-b.y)*(1-Math.exp(-dt/130));b.setAngle(Math.sin(time/120)*4).setTint(0xffc8a8);
      for(const x of a.spots){
        g.fillStyle(0xff2d45,.08+.12*p).fillRect(x-C.half,b.y+30,C.half*2,GROUND_Y-b.y-26);
        g.fillStyle(0xff2d45,.28+.28*p).fillEllipse(x,GROUND_Y+3,C.half*2,24);
        g.lineStyle(3,p>.75?0xffffff:0xffb0ba,.65+.35*p).strokeEllipse(x,GROUND_Y+3,C.half*2*(1.45-.45*p),24*(1.45-.45*p));
      }
      ctx.say("移到空隙");
      if(a.t>=w){a.stage="act";a.t=0;ctx.hideWarn();playCue("foe-paper",0.9)}
    },
    act(ctx,a,_time){
      const C=ctx.cfg,s=ctx.scene,h=ctx.hero,g=ctx.front,p=Math.min(1,a.t/C.fall),q=p*p;
      const topY=C.top+40;
      for(const x of a.spots){
        const y=topY+(GROUND_Y-24-topY)*q;
        /* 褐色捆繩信包 */
        for(const o of [-24,0,24])g.fillStyle(0xffe2b0,.22).fillTriangle(x+o-7,y-24,x+o+7,y-24,x+o,y-70-70*p);
        questEnvelope(g,x-15,y-13,25,15,-.42);questEnvelope(g,x+17,y-11,25,15,.36);questEnvelope(g,x-12,y+10,27,16,.16);questEnvelope(g,x+13,y+9,27,16,-.12);
        g.lineStyle(5,0x5e3a1c,1).lineBetween(x-38,y+1,x+38,y-1).lineBetween(x-2,y-28,x+2,y+26);g.lineStyle(2,0xc79458,1).lineBetween(x-38,y,x+38,y-2).lineBetween(x-3,y-28,x+1,y+26);
      }
      if(p<1)return;
      for(const x of a.spots){
        s.fxDust(x,GROUND_Y+2,1.5,.8);s.fxRing(x,GROUND_Y-10,0xffb48a,1.3);
        if(!a.hit&&Math.abs(h.x-x)<C.half&&h.body.bottom>topY){a.hit=true;ctx.hurt(C.dmg,x)}
      }
      s.fxShake(210,.008);playSfx("land",{hard:true});
      if(ctx.isCurrent(a)){ctx.squash();ctx.open("letterRain")}
    },
    open(ctx,_a,time,dt){
      const b=ctx.boss,p=Math.sin(time/180);
      b.y+=(ctx.floorY+4-b.y)*Math.min(1,dt/70);b.setAngle(3*p).setScale(ctx.k*1.02,ctx.k*(.96+.01*p));
    }
  },
  /* 撲搶：同俯衝但紅光預告標出滑行箭頭，落地往前滑一段，滑完累倒（最大破綻） */
  pounce:{
    wind(ctx,a,time,dt){
      const C=ctx.cfg,b=ctx.boss,h=ctx.hero,r=ctx.room,w=ctx.v(C.wind);
      const lock=a.t>=w-C.lock,l=1-Math.exp(-dt/120);
      if(!lock){
        a.x=Phaser.Math.Clamp(h.x,r.gate+110,r.width-110);
        a.slideDir=(r.width-a.x>a.x-r.gate)?1:-1;
      }
      b.x+=(a.x-b.x)*l;b.y+=(C.top-b.y)*l;
      b.setFlipX(a.slideDir>0).setAngle(a.slideDir*-12).setTint(lock?0xff8a8a:0xffd0c0);
      const p=a.t/w,g=ctx.fx,endX=Phaser.Math.Clamp(a.x+a.slideDir*C.slideDist,r.gate+80,r.width-80);
      /* 落點 */
      g.fillStyle(0xff2d45,.08+.1*p).fillRect(a.x-C.half,b.y+50,C.half*2,GROUND_Y-b.y-46);
      g.fillStyle(0xff2d45,.28+.3*p).fillEllipse(a.x,GROUND_Y+3,C.half*2,26);
      /* 落地後滑行紅帶與箭頭 */
      g.fillStyle(0xff2d45,.2+.2*Math.abs(Math.sin(time/90))).fillRect(Math.min(a.x,endX),GROUND_Y-C.slideHigh,Math.abs(endX-a.x),C.slideHigh+4);
      g.fillStyle(0xffd0d6,.9);
      for(let x=a.x+a.slideDir*55;(endX-16*a.slideDir-x)*a.slideDir>0;x+=a.slideDir*58)g.fillTriangle(x-a.slideDir*10,GROUND_Y-44,x-a.slideDir*10,GROUND_Y-16,x+a.slideDir*12,GROUND_Y-30);
      ctx.say("閃開落點");
      if(a.t>=w){a.stage="act";a.sub="fall";a.t=0;a.x0=b.x;a.y0=b.y;a.endX=endX;ctx.hideWarn();playSfx("dash")}
    },
    act(ctx,a,time){
      const C=ctx.cfg,s=ctx.scene,b=ctx.boss,h=ctx.hero;
      if(a.sub==="fall"){
        const p=Math.min(1,a.t/C.fall),q=p*p;
        b.setPosition(a.x0+(a.x-a.x0)*q,a.y0+(ctx.floorY-a.y0)*q).setAngle(a.slideDir*22);ctx.ghost(time,32);
        if(p<1)return;
        s.fxDust(b.x,GROUND_Y+2,1.9,1);s.fxRing(b.x,GROUND_Y-12,0xffb48a,1.8);playSfx("land",{hard:true});
        if(!a.hit&&Math.abs(h.x-a.x)<C.half&&h.body.bottom>a.y0){a.hit=true;ctx.hurt(C.dmg,b.x)}
        if(ctx.isCurrent(a)){a.sub="slide";a.t=0;a.sx0=b.x}
      }else{
        const p=Math.min(1,a.t/C.slideMs),q=1-(1-p)*(1-p);
        b.setPosition(a.sx0+(a.endX-a.sx0)*q,ctx.floorY+6).setAngle(a.slideDir*16);ctx.ghost(time,42);
        if(time-(a.dust||0)>55){a.dust=time;s.fxDust(b.x-a.slideDir*40,GROUND_Y+2,1.1,.5)}
        if(!a.hit&&Math.abs(h.x-b.x)<66&&h.body.bottom>GROUND_Y-C.slideHigh){a.hit=true;ctx.hurt(C.dmg,b.x-a.slideDir*30)}
        if(p<1)return;
        b.clearTint();s.fxDust(b.x,GROUND_Y,1.6,.8);
        if(ctx.isCurrent(a)){ctx.squash();ctx.open("pounce")}
      }
    },
    open(ctx,_a,time,dt){
      const b=ctx.boss,p=Math.sin(time/70);
      b.y+=(ctx.floorY+6-b.y)*Math.min(1,dt/60);b.setAngle(6*p).setScale(ctx.k*1.03,ctx.k*(.93+.015*p));
      ctx.say("✶ 累倒了！快攻擊 ✶","#ffe27a");
    }
  },
  /* 墨柱：3 道落點（寬 ≤110、中心距 ≥230），半血後連噴兩輪（間隔 750ms） */
  inkPillars:{
    wind(ctx,a,time,dt){
      const C=ctx.cfg,b=ctx.boss,h=ctx.hero,r=ctx.room,w=ctx.v(C.wind),p=Math.min(1,a.t/w),g=ctx.fx;
      if(!a.round){a.round=1;a.rounds=ctx.v(C.rounds)}
      if(!a.spots){
        const mid=Phaser.Math.Clamp(h.x,r.gate+120,r.width-120);
        const step=C.spacing;
        a.spots=[mid-step,mid,mid+step].filter(x=>x>r.gate+60&&x<r.width-60);
        if(a.spots.length<3&&mid-step<=r.gate+60)a.spots=[mid,mid+step,mid+step*2];
        if(a.spots.length<3&&mid+step>=r.width-60)a.spots=[mid-step*2,mid-step,mid];
      }
      b.y+=(ctx.floorY-30-b.y)*(1-Math.exp(-dt/90));b.setAngle(Math.sin(time/80)*4).setTint(0xb094ff);
      for(const x of a.spots){
        g.fillStyle(0xff2d45,.2+.26*p).fillRect(x-C.half,GROUND_Y-240,C.half*2,244);
        g.lineStyle(3,p>.75?0xffffff:0xffb0ba,.65+.35*p).strokeRect(x-C.half,GROUND_Y-240,C.half*2,244);
        g.fillStyle(0xff2d45,.34+.3*p).fillEllipse(x,GROUND_Y+3,C.half*2,22);
      }
      ctx.say("移到空隙");
      if(a.t>=w){a.stage="act";a.sub="burst";a.t=0;a.hit=false;ctx.hideWarn();playCue("foe-ink")}
    },
    act(ctx,a,_time){
      const C=ctx.cfg,s=ctx.scene,h=ctx.hero,g=ctx.front;
      if(a.sub==="burst"){
        const p=Math.min(1,a.t/C.burstMs);
        for(const x of a.spots){
          const hh=250*(p<.3?p/.3:1);
          questInkPillar(g,x,C.half*.94,hh,_time);
          if(!a.hit&&Math.abs(h.x-x)<C.half&&h.body.bottom>GROUND_Y-hh){a.hit=true;ctx.hurt(C.dmg,x)}
        }
        if(a.t<C.burstMs)return;
        s.fxShake(200,.008);
        if(a.round<a.rounds){a.sub="gap";a.t=0}
        else if(ctx.isCurrent(a)){ctx.squash();ctx.open("inkPillars")}
      }else{
        if(a.t>=C.roundGap){a.round++;a.spots=null;a.stage="wind";a.sub="";a.t=0}
      }
    },
    open(ctx,_a,time,dt){
      const b=ctx.boss,p=Math.sin(time/180);
      b.y+=(ctx.floorY+6-b.y)*Math.min(1,dt/60);b.setAngle(3*p).setScale(ctx.k*1.02,ctx.k*(.96+.01*p));
    }
  },
  /* 迴旋書頁：貼地飛出 ≥520px，折返前閃白停頓 0.25s 再飛回，去回各只傷一次 */
  pageBoomerang:{
    pickDir(ctx,b,h){
      const r=ctx.room,d=Math.sign(h.x-b.x)||-1;
      const ahead=d>0?r.width-40-b.x:b.x-(r.gate+40);
      const other=d>0?b.x-(r.gate+40):r.width-40-b.x;
      return ahead>=520||ahead>=other?d:-d;
    },
    wind(ctx,a,time,dt){
      const C=ctx.cfg,b=ctx.boss,r=ctx.room,w=ctx.v(C.wind),p=Math.min(1,a.t/w),g=ctx.fx;
      b.y+=(ctx.floorY-18-b.y)*(1-Math.exp(-dt/90));b.setFlipX(a.dir>0).setAngle(a.dir*-8).setTint(0xd8c8ff);
      const endX=Phaser.Math.Clamp(b.x+a.dir*C.dist,r.gate+40,r.width-40);
      g.fillStyle(0xff2d45,.18+.2*Math.abs(Math.sin(time/95))).fillRect(Math.min(b.x,endX),GROUND_Y-C.high,Math.abs(endX-b.x),C.high+4);
      g.fillStyle(0xffd0d6,.9);
      for(let x=b.x+a.dir*80;(endX-30*a.dir-x)*a.dir>0;x+=a.dir*105)g.fillTriangle(x-a.dir*10,GROUND_Y-30,x-a.dir*10,GROUND_Y-10,x+a.dir*12,GROUND_Y-20);
      g.lineStyle(3,0xffffff,.6+.4*p).strokeCircle(endX,GROUND_Y-22,16);
      ctx.say("跳兩次");
      if(a.t>=w){a.stage="act";a.t=0;a.endX=endX;ctx.hideWarn();playCue("foe-paper");
        ctx.spawnWave({move:"pageBoomerang",x0:b.x,x:b.x+a.dir*24,endX,d:a.dir,v:C.speed,pauseMs:C.pauseMs,high:C.high,dmg:C.dmg,phase:"out",pauseT:0,hitOut:false,hitBack:false})}
    },
    act(ctx,a,_time,dt){
      const b=ctx.boss;b.y+=(ctx.floorY+2-b.y)*Math.min(1,dt/80);b.clearTint();
      if(!ctx.scene.quest?.waves.some(w=>w.move==="pageBoomerang")&&a.t>120)ctx.open("pageBoomerang");
    },
    open(ctx,_a,time,dt){
      const b=ctx.boss,p=Math.sin(time/180);
      b.y+=(ctx.floorY+6-b.y)*Math.min(1,dt/60);b.setAngle(3*p).setScale(ctx.k*1.02,ctx.k*(.96+.01*p));
    },
    stepWave(ctx,w,time,dt){
      const h=ctx.hero,g=ctx.front;
      if(w.phase==="out"){
        w.x+=w.d*w.v*dt/1000;
        if(!w.hitOut&&Math.abs(h.x-w.x)<28&&h.body.bottom>GROUND_Y-w.high){w.hitOut=true;ctx.hurt(w.dmg,w.x-w.d*20)}
        if((w.x-w.endX)*w.d>=0){w.x=w.endX;w.phase="pause";w.pauseT=0;playCue("foe-warn",1.15)}
      }else if(w.phase==="pause"){
        w.pauseT+=dt;
        if(w.pauseT>=w.pauseMs){w.phase="back";w.d=-w.d;playCue("foe-paper",1.1)}
      }else{
        w.x+=w.d*w.v*dt/1000;
        if(!w.hitBack&&Math.abs(h.x-w.x)<28&&h.body.bottom>GROUND_Y-w.high){w.hitBack=true;ctx.hurt(w.dmg,w.x-w.d*20)}
        if((w.x-w.x0)*w.d>=0)return false;
      }
      const y=GROUND_Y-w.high/2-2,flash=w.phase==="pause";
      /* 翻飛羊皮紙書頁（折返前閃白） */
      const ang=flash?0:time/70*w.d;
      if(!flash)for(let i=3;i;i--)questSheet(g,w.x-w.d*i*17,y,21-i*2,12-i,ang-w.d*i*.5,0xb79bff,undefined,.4-.1*i);
      else g.fillStyle(0xffffff,.35).fillCircle(w.x,y,32);
      const at=questSheet(g,w.x,y,23,14,ang,flash?0xffffff:0xf3e4c2,flash?0xffdf6b:0x3d2410);
      g.lineStyle(2,flash?0xffdf6b:0x5a4488,.9);for(const v of [-6,0,6]){const a=at(-15,v),b=at(v===6?6:15,v);g.lineBetween(a.x,a.y,b.x,b.y)}
      return true;
    }
  },
  /* 翻頁吸墨衝：同衝撞橫掃，撞牆書頁散開掉在地上（最大破綻） */
  pageRush:{
    pickDir:QUEST_MOVES.charge.pickDir,
    wind(ctx,a,time,dt){
      const C=ctx.cfg,b=ctx.boss,w=ctx.v(C.wind),p=a.t/w,g=ctx.fx,end=ctx.wall(a.dir)+a.dir*90;
      b.y+=(ctx.floorY+5-b.y)*(1-Math.exp(-dt/80));b.setAngle(a.dir*(-6+Math.sin(time/30)*1.4*p)).setScale(ctx.k*(1-.05*p)).setTint(0xc8a8ff);
      if(b.y<ctx.floorY-30)a.t=Math.min(a.t,w*.4);
      g.fillStyle(0xff2d45,.2+.24*Math.abs(Math.sin(time/90))).fillRect(Math.min(b.x,end),GROUND_Y-C.high,Math.abs(end-b.x),C.high+6);
      g.fillStyle(0xffd0d6,.9);
      for(let x=b.x+a.dir*100;(end-20*a.dir-x)*a.dir>0;x+=a.dir*84)g.fillTriangle(x-a.dir*12,GROUND_Y-52,x-a.dir*12,GROUND_Y-20,x+a.dir*14,GROUND_Y-36);
      ctx.say("跳起或上平台");
      if(a.t>=w){a.stage="act";a.t=0;ctx.hideWarn();playCue("foe-paper",0.85)}
    },
    act(ctx,a,time,dt){
      const C=ctx.cfg,s=ctx.scene,b=ctx.boss,h=ctx.hero,wall=ctx.wall(a.dir);
      b.x+=a.dir*ctx.v(C.speed)*dt/1000;b.y=ctx.floorY+4;b.setAngle(a.dir*13).setScale(ctx.k*1.05,ctx.k*.96);ctx.ghost(time,42);
      if(time-(a.dust||0)>50){a.dust=time;s.fxDust(b.x-a.dir*70,GROUND_Y+2,1.2,.6)}
      if(!a.hit&&Math.abs(h.x-b.x)<74&&h.body.bottom>GROUND_Y-C.high){a.hit=true;ctx.hurt(C.dmg,b.x-a.dir*40)}
      if(!ctx.isCurrent(a)||(b.x-wall)*a.dir<0)return;
      b.x=wall;b.clearTint();s.fxShake(260,.009);s.fxDust(wall+a.dir*70,GROUND_Y,1.9,.9);playSfx("land",{hard:true});
      s.fxBurst(wall+a.dir*50,GROUND_Y-90,{n:20,dir:a.dir>0?Math.PI:0,spread:2.2,speed:[90,340],grav:520,colors:[0xf3e4c2,0xffffff,0x6b4bd6],blend:"NORMAL",ttl:[360,820],scale:1.25});
      ctx.open("pageRush");
    },
    open(ctx,_a,time,dt){
      const b=ctx.boss,p=Math.sin(time/70);
      b.y+=(ctx.floorY+6-b.y)*Math.min(1,dt/60);b.setAngle(5*p).setScale(ctx.k*1.02,ctx.k*(.955+.012*p));
      ctx.say("✶ 書頁散了！快攻擊 ✶","#ffe27a");
    }
  }
});

/* ===== v73 分揀室（pro-04）骨頭總管 & 回信室（pro-05）墨影招式 ===== */
Object.assign(QUEST_MOVES,{
  /* 天降大印：影子跟隨主角，鎖定後停 0.4s、下砸 0.15s，留地 0.6s；半血連蓋兩次 */
  stampDrop:{
    wind(ctx,a,time,dt){
      const D=ctx.cfg,b=ctx.boss,h=ctx.hero,r=ctx.room,w=ctx.v(D.wind);
      if(a.n===undefined)a.n=0;
      const locked=a.t>=w-D.lock;
      if(!locked)a.x=Phaser.Math.Clamp(h.x,r.gate+80,r.width-80);
      const p=Math.min(1,a.t/w),g=ctx.fx;
      b.y+=(ctx.floorY-b.y)*Math.min(1,dt/90);
      b.setFlipX(h.x>b.x).setAngle(Math.sin(time/60)*2).setScale(ctx.k*(1-.03*p),ctx.k*(1+.05*p)).setTint(locked?0xff8a96:0xffd0c0);
      /* 上空半透明印章輪廓＋紅色地面落點 */
      const sy=GROUND_Y-230+p*20;
      g.fillStyle(0xff2d45,.08+.12*p).fillRect(a.x-D.half,sy,D.half*2,GROUND_Y-sy+4);
      sceneSeal(ctx.scene,ctx.front,a.x,sy,D.half,.6+.35*p);
      g.fillStyle(0x05030a,.2+.35*p).fillEllipse(a.x,GROUND_Y+4,D.half*(1.1+.8*p),10+10*p); /* 落點影子越壓越大 */
      g.fillStyle(0xff2d45,.28+.32*p).fillEllipse(a.x,GROUND_Y+3,D.half*2,26);
      g.lineStyle(locked?5:3,locked?0xffffff:0xffb0ba,.65+.35*p).strokeEllipse(a.x,GROUND_Y+3,D.half*2*(1.5-.5*p),26*(1.5-.5*p));
      ctx.say("快走開");
      if(a.t>=w){a.stage="act";a.t=0;a.hit=false;a.slammed=false;ctx.hideWarn();playSfx("dash")}
    },
    act(ctx,a){
      const D=ctx.cfg,s=ctx.scene,h=ctx.hero,g=ctx.front;
      if(a.sub==="wait"){
        a.x=Phaser.Math.Clamp(h.x,ctx.room.gate+80,ctx.room.width-80);
        if(a.t>=D.reGap){a.stage="wind";a.sub="";a.t=0}
        return;
      }
      const dropP=Math.min(1,a.t/D.fall),sy=dropP<1?(GROUND_Y-210+dropP*dropP*210):GROUND_Y;
      sceneSeal(s,g,a.x,sy,D.half,1);
      if(dropP>=1&&!a.slammed){
        a.slammed=true;
        s.fxDust(a.x,GROUND_Y+2,2.1,1);for(const d of [-1,1])s.fxDust(a.x+d*D.half,GROUND_Y+2,1.4,.7);s.fxRing(a.x,GROUND_Y-10,0xff6b81,2.2);s.fxShake(210,.008);playCue("prop-stamp",0.72);playSfx("land",{hard:true});
        s.fxBurst(a.x,GROUND_Y-8,{n:14,dir:-Math.PI/2,spread:2.5,speed:[80,320],grav:700,colors:[0xd9b14a,0x7d3a24,0xff6b81],blend:"NORMAL",ttl:[260,600],scale:1.2});
        if(!a.hit&&Math.abs(h.x-a.x)<D.half&&h.body.bottom>GROUND_Y-230){a.hit=true;ctx.hurt(D.dmg,a.x)}
      }
      if(!ctx.isCurrent(a))return;
      if(a.t<D.fall+D.hold)return;
      const total=ctx.v(D.count);
      if(a.n+1<total){a.n++;a.sub="wait";a.t=0;a.x=h.x}
      else ctx.open("stampDrop");
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/180);
      b.y+=(ctx.floorY+5-b.y)*Math.min(1,dt/60);b.setAngle(2.5*p).setScale(ctx.k*1.02,ctx.k*(.96+.01*p));
    }
  },
  /* 飛骨：先丟浮台高（GROUND_Y-190，高過站著的頭頂；站地不會中），隔 550ms 再丟貼地高（44，跳過） */
  boneThrow:{
    wind(ctx,a,time,dt){
      const D=ctx.cfg,b=ctx.boss,h=ctx.hero,w=ctx.v(D.wind),p=Math.min(1,a.t/w),g=ctx.fx;
      const dir=a.dir,end=dir>0?ctx.room.width-30:ctx.room.gate+30,x0=Math.min(b.x,end),len=Math.abs(end-b.x);
      b.y+=(ctx.floorY-b.y)*Math.min(1,dt/80);b.setFlipX(dir>0).setAngle(-dir*8*p).setTint(0xffe0b2);
      g.fillStyle(0xff2d45,.16+.18*p).fillRect(x0,D.highY-16,len,32);
      g.fillStyle(0xff2d45,.2+.22*p).fillRect(x0,GROUND_Y-D.lowH,len,D.lowH+4);
      g.lineStyle(2,0xffd0d6,.6+.3*p).strokeRect(x0,D.highY-16,len,32);
      ctx.say("先站著、再跳");
      if(a.t>=w){a.stage="act";a.t=0;a.sent=0;ctx.hideWarn();playCue("foe-blade",1.2);
        ctx.spawnWave({move:"boneThrow",x:b.x+dir*30,y:D.highY,d:dir,v:ctx.v(D.speed),rot:0,kind:"high"});a.sent=1}
    },
    act(ctx,a){
      const D=ctx.cfg,b=ctx.boss;
      if(a.sent<2&&a.t>=D.gap){
        a.sent=2;playCue("foe-blade",1.1);
        ctx.spawnWave({move:"boneThrow",x:b.x+a.dir*30,y:GROUND_Y-D.lowH/2,d:a.dir,v:ctx.v(D.speed),rot:0,kind:"low"});
      }
      if(a.sent>=2&&a.t>=D.gap+260&&ctx.isCurrent(a))ctx.open("boneThrow");
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/180);
      b.y+=(ctx.floorY+5-b.y)*Math.min(1,dt/60);b.setAngle(2*p).setScale(ctx.k*1.01,ctx.k*(.97+.01*p));
    },
    stepWave(ctx,w,time,dt){
      const D=ctx.cfg,h=ctx.hero,r=ctx.room,g=ctx.front;
      w.x+=w.d*w.v*dt/1000;w.rot+=w.d*dt*.016;
      const c=Math.cos(w.rot),sn=Math.sin(w.rot),L=26;
      const x1=w.x-c*L,y1=w.y-sn*L,x2=w.x+c*L,y2=w.y+sn*L;
      /* 畫骨頭：粗骨幹＋兩端雙球關節 */
      g.lineStyle(11,0x2e2230,1).lineBetween(x1,y1,x2,y2);
      g.lineStyle(7,0xf0ead8,1).lineBetween(x1,y1,x2,y2);
      for(const [bx,by] of [[x1,y1],[x2,y2]]){
        const ox=-sn*5,oy=c*5;
        g.fillStyle(0x2e2230,1).fillCircle(bx+ox,by+oy,7).fillCircle(bx-ox,by-oy,7);
        g.fillStyle(0xf5f0e1,1).fillCircle(bx+ox,by+oy,5).fillCircle(bx-ox,by-oy,5);
      }
      const hitX=Math.abs(h.x-w.x)<32,box=ctx.scene.heroHurtBox();
      const hitY=w.kind==="high"?(box.top<w.y+18&&box.bottom>w.y-18):(box.bottom>GROUND_Y-D.lowH);
      if(!w.hit&&hitX&&hitY){w.hit=true;ctx.hurt(D.dmg,w.x-w.d*24)}
      return w.x>r.gate-60&&w.x<r.width+60;
    }
  },
  /* 拖劍突進：衝到主角前方約 160 煞停，舉劍亮紅弧 0.55s 後橫掃（高 68），掃完卡地 2.0s */
  swordDash:{
    pickDir(ctx,b,h){
      let dir=Math.sign(h.x-b.x)||-1;
      if(Math.abs(ctx.wall(dir)-b.x)<120)dir=-dir;
      return dir;
    },
    wind(ctx,a,time,dt){
      const C=ctx.cfg,b=ctx.boss,h=ctx.hero,r=ctx.room,w=ctx.v(C.wind),p=a.t/w,g=ctx.fx;
      const dir=Math.sign(h.x-b.x)||a.dir;a.dir=dir;
      /* 已經貼身就不往後滑，原地舉劍 */
      a.stopX=Math.abs(h.x-b.x)<=C.stopDist?b.x:Phaser.Math.Clamp(h.x-dir*C.stopDist,r.gate+80,r.width-80);
      b.y+=(ctx.floorY-b.y)*Math.min(1,dt/80);b.setFlipX(dir>0).setAngle(-dir*8*p).setTint(0xffa8a0);
      const x1=Math.min(b.x,a.stopX),x2=Math.max(b.x,a.stopX);
      g.fillStyle(0xff2d45,.16+.18*Math.abs(Math.sin(time/90))).fillRect(x1,GROUND_Y-44,x2-x1,48);
      g.fillStyle(0xffd0d6,.9);
      for(let x=b.x+dir*48;(a.stopX-x)*dir>20;x+=dir*64)g.fillTriangle(x-dir*10,GROUND_Y-34,x-dir*10,GROUND_Y-10,x+dir*12,GROUND_Y-22);
      ctx.say("準備跳");
      if(a.t>=w){a.stage="act";a.sub="run";a.t=0;ctx.hideWarn();playSfx("dash")}
    },
    act(ctx,a,time,dt){
      const C=ctx.cfg,s=ctx.scene,b=ctx.boss,h=ctx.hero,g=ctx.fx;
      if(a.sub==="run"){
        const d=a.stopX-b.x,step=ctx.v(C.speed)*dt/1000;
        b.y=ctx.floorY+2;b.setAngle(a.dir*11).setFlipX(a.dir>0);ctx.ghost(time,42);
        if(time-(a.dust||0)>55){a.dust=time;s.fxDust(b.x-a.dir*44,GROUND_Y+2,1.1,.55)}
        if(Math.abs(d)<=step){b.x=a.stopX;a.sub="raise";a.t=0;s.fxDust(b.x+a.dir*36,GROUND_Y+2,1.5,.8);playSfx("land")}
        else b.x+=Math.sign(d)*step;
        return;
      }
      if(a.sub==="raise"){
        const p=Math.min(1,a.t/C.raise);
        b.setAngle(-a.dir*14*p).setTint(0xff7886);
        const rx=a.dir>0?b.x:b.x-C.reach;
        g.fillStyle(0xff2d45,.2+.3*p).fillRect(rx,GROUND_Y-C.high,C.reach,C.high+4);
        g.lineStyle(3,0xffd0d6,.6+.4*p).strokeRect(rx,GROUND_Y-C.high,C.reach,C.high+4);
        ctx.say("跳起或退開");
        if(a.t>=C.raise){
          a.sub="slash";a.t=0;a.hit=false;ctx.hideWarn();playCue("foe-blade",0.9);s.fxShake(180,.007);
          const rel=(h.x-b.x)*a.dir;
          if(!a.hit&&rel>-24&&rel<=C.reach&&h.body.bottom>GROUND_Y-C.high){a.hit=true;ctx.hurt(C.dmg,b.x)}
        }
        return;
      }
      /* slash 殘影 */
      const p=Math.min(1,a.t/180),rx=a.dir>0?b.x:b.x-C.reach;
      g.fillStyle(0xffdf8a,(1-p)*.8).fillRect(rx,GROUND_Y-C.high,C.reach,C.high*.65);
      g.fillStyle(0xffffff,(1-p)*.9).fillRect(rx,GROUND_Y-C.high*.55,C.reach,14);
      if(a.t>=180&&ctx.isCurrent(a)){
        s.fxDust(b.x+a.dir*80,GROUND_Y+2,1.6,.8);playSfx("land",{hard:true});
        ctx.open("swordDash");
      }
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/90);
      b.y+=(ctx.floorY+8-b.y)*Math.min(1,dt/60);b.setAngle(a.dir*8+2*p).setScale(ctx.k*1.02,ctx.k*(.94+.01*p));
      ctx.say("✶ 劍卡住了！快攻擊 ✶","#ffe27a");
    }
  },
  /* 筆槍雨：三支筆槍依序追蹤主角當下位置（每 0.35s 亮一支，亮 0.75s 後插下） */
  quillRain:{
    wind(ctx,a,time,dt){
      const D=ctx.cfg,b=ctx.boss,h=ctx.hero,w=ctx.v(D.wind);
      b.y+=(ctx.floorY-b.y)*Math.min(1,dt/90);b.setFlipX(h.x>b.x).setTint(0xc2d8ff);
      ctx.say("一直走");
      if(a.t>=w){a.stage="act";a.t=0;a.sent=0;ctx.hideWarn()}
    },
    act(ctx,a){
      const D=ctx.cfg,h=ctx.hero,r=ctx.room;
      while(a.sent<D.count&&a.t>=a.sent*D.stagger){
        a.sent++;playCue("foe-warn",1.2);
        ctx.spawnWave({move:"quillRain",x:Phaser.Math.Clamp(h.x,r.gate+60,r.width-60),t:0,warn:D.warn,hold:D.hold,half:D.half,hit:false,slammed:false});
      }
      if(a.sent>=D.count&&a.t>=(D.count-1)*D.stagger+D.warn+160&&ctx.isCurrent(a))ctx.open("quillRain");
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/180);
      b.y+=(ctx.floorY+5-b.y)*Math.min(1,dt/60);b.setAngle(2.5*p).setScale(ctx.k*1.02,ctx.k*(.96+.01*p));
    },
    stepWave(ctx,w,time,dt){
      const D=ctx.cfg,s=ctx.scene,h=ctx.hero,g=ctx.fx,q=ctx.front;
      w.t+=dt;
      if(w.t<w.warn){
        const p=w.t/w.warn;
        g.fillStyle(0xff2d45,.1+.18*p).fillRect(w.x-w.half,120,w.half*2,GROUND_Y-118);
        g.fillStyle(0xff2d45,.28+.32*p).fillEllipse(w.x,GROUND_Y+3,w.half*2,20);
        g.lineStyle(3,p>.75?0xffffff:0xffb0ba,.65+.35*p).strokeEllipse(w.x,GROUND_Y+3,w.half*2*(1.4-.4*p),20*(1.4-.4*p));
        /* 高處蓄勢羽毛筆尖 */
        const qy=80+p*40;
        q.fillStyle(0x1f2240,.75).fillTriangle(w.x-8,qy,w.x+8,qy,w.x,qy+32);
        return true;
      }
      const p=Math.min(1,(w.t-w.warn)/110),tipY=150+p*(GROUND_Y-150);
      /* 繪製筆槍：金色筆尖＋墨黑筆身＋羽尾 */
      q.fillStyle(0x1d1c33,1).fillRect(w.x-7,tipY-135,14,108);
      q.fillStyle(0xf3d27a,1).fillTriangle(w.x-10,tipY-28,w.x+10,tipY-28,w.x,tipY+4);
      q.fillStyle(0xe8ecff,.95).fillTriangle(w.x,tipY-138,w.x-22,tipY-188,w.x+4,tipY-172);
      q.fillStyle(0xc8d2f0,.85).fillTriangle(w.x,tipY-138,w.x+20,tipY-182,w.x-2,tipY-168);
      if(p>=1&&!w.slammed){
        w.slammed=true;
        s.fxDust(w.x,GROUND_Y+2,1.2,.6);s.fxRing(w.x,GROUND_Y-8,0x8ea6ff,1.2);playCue("foe-blade",1.3);
        if(!w.hit&&Math.abs(h.x-w.x)<w.half&&h.body.bottom>150){w.hit=true;ctx.hurt(D.dmg,w.x)}
      }
      return w.t<w.warn+110+w.hold;
    }
  },
  /* 大字墨浪：朝主角單向推出較寬字形墨浪（高 56、速 300），半血連推兩道，間隔 850ms */
  inkWave:{
    wind(ctx,a,time,dt){
      const D=ctx.cfg,b=ctx.boss,h=ctx.hero,w=ctx.v(D.wind),p=Math.min(1,a.t/w),g=ctx.fx;
      const dir=a.dir,end=dir>0?ctx.room.width-30:ctx.room.gate+30;
      b.y+=(ctx.floorY-b.y)*Math.min(1,dt/80);b.setFlipX(dir>0).setAngle(dir*6*p).setTint(0xc8b4ff);
      g.fillStyle(0xff2d45,.18+.22*p).fillRect(Math.min(b.x,end),GROUND_Y-D.high,Math.abs(end-b.x),D.high+4);
      g.fillStyle(0xffd0d6,.75);
      for(let x=b.x+dir*80;(end-20*dir-x)*dir>0;x+=dir*90)g.fillTriangle(x-dir*10,GROUND_Y-44,x-dir*10,GROUND_Y-16,x+dir*14,GROUND_Y-30);
      ctx.say("跳起或上平台");
      if(a.t>=w){
        a.stage="act";a.t=0;a.sent=1;ctx.hideWarn();playCue("foe-ink");
        ctx.spawnWave({move:"inkWave",x:b.x+dir*40,d:dir,v:D.speed,hit:false});
      }
    },
    act(ctx,a){
      const D=ctx.cfg,b=ctx.boss,total=ctx.v(D.count);
      if(a.sent<total&&a.t>=a.sent*D.reGap){
        a.sent++;playCue("foe-ink",1.1);
        ctx.spawnWave({move:"inkWave",x:b.x+a.dir*40,d:a.dir,v:D.speed,hit:false});
      }
      if(a.sent>=total&&a.t>=(total-1)*D.reGap+260&&ctx.isCurrent(a))ctx.open("inkWave");
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/180);
      b.y+=(ctx.floorY+5-b.y)*Math.min(1,dt/60);b.setAngle(2.5*p).setScale(ctx.k*1.01,ctx.k*(.96+.01*p));
    },
    stepWave(ctx,w,time,dt){
      const D=ctx.cfg,s=ctx.scene,h=ctx.hero,r=ctx.room,g=ctx.front;
      w.x+=w.d*w.v*dt/1000;
      if(time-(w.dust||0)>85){w.dust=time;s.fxSmoke(w.x-w.d*30,GROUND_Y-14,.7)}
      questInkWave(g,w.x,w.d,D.high,time);
      if(!w.hit&&Math.abs(h.x-w.x)<44&&h.body.bottom>GROUND_Y-D.high){w.hit=true;ctx.hurt(D.dmg,w.x-w.d*32)}
      return w.x>r.gate-70&&w.x<r.width+70;
    }
  },
  /* 失控符文：全場紅（含浮台），只有寬 240 的【　】光圈安全；炸完力竭 2.2s */
  rogueRune:{
    wind(ctx,a,time,dt){
      const D=ctx.cfg,b=ctx.boss,h=ctx.hero,r=ctx.room,w=ctx.v(D.wind),p=Math.min(1,a.t/w),g=ctx.fx;
      if(a.safeX===undefined){
        const side=h.x<(r.gate+r.width)/2?1:-1;
        const dist=Phaser.Math.Between(165,245);
        a.safeX=Phaser.Math.Clamp(h.x+side*dist,r.gate+D.safeHalf+20,r.width-D.safeHalf-20);
      }
      b.y+=(ctx.floorY-b.y)*Math.min(1,dt/90);b.setAngle(Math.sin(time/45)*3*p).setTint(0xff9ad6);
      const L=a.safeX-D.safeHalf,R=a.safeX+D.safeHalf;
      /* 全場地面與上方浮台皆鋪滿危險紅光，只挖空安全光圈 */
      g.fillStyle(0xff2442,.18+.22*p).fillRect(r.gate,160,L-r.gate,GROUND_Y-154);
      g.fillStyle(0xff2442,.18+.22*p).fillRect(R,160,r.width-R,GROUND_Y-154);
      /* 光圈：安全綠金＋左右【 】框 */
      g.fillStyle(0x52e09c,.16+.16*Math.abs(Math.sin(time/110))).fillRect(L,160,D.safeHalf*2,GROUND_Y-156);
      g.lineStyle(5,0xfff2a6,.85).lineBetween(L,GROUND_Y-220,L,GROUND_Y+4).lineBetween(L,GROUND_Y-220,L+26,GROUND_Y-220).lineBetween(L,GROUND_Y+4,L+26,GROUND_Y+4);
      g.lineStyle(5,0xfff2a6,.85).lineBetween(R,GROUND_Y-220,R,GROUND_Y+4).lineBetween(R,GROUND_Y-220,R-26,GROUND_Y-220).lineBetween(R,GROUND_Y+4,R-26,GROUND_Y+4);
      /* 指向安全光圈的箭頭 */
      if(Math.abs(h.x-a.safeX)>D.safeHalf-10){
        const ad=Math.sign(a.safeX-h.x),ax=h.x+ad*64+Math.sin(time/90)*6*ad,ay=h.y-88;
        g.fillStyle(0xfff2a6,.95).fillTriangle(ax-ad*14,ay-14,ax-ad*14,ay+14,ax+ad*16,ay);
      }
      ctx.say("快進光圈");
      if(a.t>=w){a.stage="act";a.t=0;ctx.hideWarn();QUEST_MOVES.rogueRune.act(ctx,a)}
    },
    act(ctx,a){
      const D=ctx.cfg,s=ctx.scene,h=ctx.hero,r=ctx.room,g=ctx.fx;
      const L=a.safeX-D.safeHalf,R=a.safeX+D.safeHalf;
      const p=Math.min(1,a.t/D.burst),k=1-p; /* 爆發只傷一次，紅光炸開後淡出 */
      g.fillStyle(p<.25?0xffe3e8:0xff4c65,.72*k).fillRect(r.gate,160,L-r.gate,GROUND_Y-154);
      g.fillStyle(p<.25?0xffe3e8:0xff4c65,.72*k).fillRect(R,160,r.width-R,GROUND_Y-154);
      g.lineStyle(6,0xfff2a6,k).strokeRect(L,160,D.safeHalf*2,GROUND_Y-156);
      if(!a.burst){
        a.burst=true;s.fxShake(300,.011);s.fxRing(a.safeX,GROUND_Y-30,0x72f0b0,2.4);playSfx("boom");
        if(Math.abs(h.x-a.safeX)>D.safeHalf)ctx.hurt(D.dmg,a.safeX);
      }
      if(p>=1&&ctx.isCurrent(a))ctx.open("rogueRune");
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/75);
      b.y+=(ctx.floorY+10-b.y)*Math.min(1,dt/60);b.setAngle(6*p).setScale(ctx.k*1.03,ctx.k*(.92+.015*p));
      ctx.say("✶ 力竭了！快攻擊 ✶","#ffe27a");
    }
  }
});

/* 第 1 章守衛。房間可直接將 ch1GuardBoss("mason" / "frame" / "headless") 放進 boss 欄。 */
const CH1_GUARD_MOVES={
  mason:{
    masonHead:{wind:[1150,1050],lock:370,flight:510,air:122,half:65,high:72,dmg:16,open:[1420,1270],text:"看石匠的頭會落在哪裡"},
    masonCollapse:{wind:[1120,1020],active:440,near:161,reach:236,high:82,dmg:20,open:[1650,1470],text:"石匠要倒下了，退開！",ground:true}
  },
  frame:{
    frameGrab:{wind:[980,910],active:350,near:34,reach:273,high:135,dmg:15,open:[1350,1170],text:"畫裡的手要伸出來了"},
    frameSpin:{wind:[1060,960],active:530,near:233,reach:233,high:77,dmg:18,open:[1510,1320],text:"畫框要轉過來了，跳過！",spin:true}
  },
  headless:{
    lampSwing:{wind:[1040,925],active:400,near:55,reach:260,high:111,dmg:17,open:[1400,1250],text:"燈要揮過來了，退開！"},
    giantStomp:{wind:[1340,1200],active:420,near:98,reach:98,high:64,dmg:20,open:[1670,1480],text:"牠要踏地了，跳過震波！",ground:true,wave:500}
  }
};

function ch1GuardBoss(kind,extra={}){
  if(!Object.hasOwn(CH1_GUARD_MOVES,kind))throw new RangeError("未知的第 1 章守衛："+kind);
  const {moveParams:overrides,...boss}=extra,base=CH1_GUARD_MOVES[kind],moves=Object.keys(base);
  const moveParams=Object.fromEntries(moves.map(name=>[name,{...base[name],...overrides?.[name]}]));
  return {
    pose:"guard-"+kind,tex:"enemy-gargoyle",height:{mason:231,frame:218,headless:244}[kind],
    body:{w:128,h:184,oy:9},fly:false,onPlinth:false,
    hp:{builder:560,mechanic:470,appraiser:360},soft:{mechanic:.86,appraiser:.72},
    left:106,right:1064,weaken:.13,weakest:.58,gap:[820,630],roar:680,mercy:280,heart:35,
    moves,moveParams,settleMs:kind==="mason"?2400:0,
    ...boss
  };
}
function ch1GuardBand(ctx,left,right,high,p){
  const g=ctx.fx,w=right-left;
  g.fillStyle(0xdd4446,.15+.28*p).fillRect(left,GROUND_Y-high,w,high+3);
  g.lineStyle(2,0xffbabb,.55+.4*p).strokeRect(left,GROUND_Y-high,w,high+3);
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
    ctx.fx.fillStyle(0xff494d,.15+.37*p).fillEllipse(a.landing,GROUND_Y+1,D.half*2,22);
    ctx.fx.lineStyle(3,0xffc3a0,.73).strokeEllipse(a.landing,GROUND_Y+1,D.half*2,22);
    ctx.say(D.text);
    if(a.t<total)return;
    a.stage="act";a.t=0;a.from=b.x+a.dir*85;a.y0=b.y+11;
    b.clearTint();ctx.hideWarn();playCue("foe-blade",.8);
  },
  act(ctx,a){
    const D=ctx.cfg,s=ctx.scene,p=Math.min(1,a.t/D.flight);
    const x=Phaser.Math.Linear(a.from,a.landing,p),y=Phaser.Math.Linear(a.y0,GROUND_Y-22,p)-D.air*4*p*(1-p);
    ctx.fx.lineStyle(3,0xffc3a0,.82).strokeEllipse(a.landing,GROUND_Y+1,D.half*2,22);
    if(s.textures.exists("guard-mason-head"))ctx.moveImage("guard-mason-head",x,y,53,a.dir<0,p*a.dir*6.5);
    else ctx.front.fillStyle(0xb49e81,1).fillCircle(x,y,22);
    if(p<1)return;
    s.fxDust(x,GROUND_Y+2,1.65,.75);s.fxShake(150,.004);playSfx("land",{hard:true});
    if(ch1GuardContact(ctx,x-D.half,x+D.half,D.high))ctx.hurt(D.dmg,x);
    if(ctx.isCurrent(a))ctx.open("masonHead");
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
    const D=ctx.cfg,b=ctx.boss,h=ctx.hero,total=ctx.v(D.wind),p=Math.min(1,a.t/total);
    if(p<.58||a.left===undefined){
      a.dir=Math.sign(h.x-b.x)||a.dir;b.setFlipX(a.dir>0);
      const x0=b.x-a.dir*D.near,x1=b.x+a.dir*D.reach;
      a.left=Math.min(x0,x1);a.right=Math.max(x0,x1);
    }
    b.setTint(p>.64?0xffb09b:0xffdac1);
    ch1GuardBand(ctx,a.left,a.right,D.high,p);
    if(D.wave)for(const dir of [-1,1]){
      const x=b.x+dir*D.reach;
      ctx.fx.lineStyle(2,0xffbaa8,.56+.3*p).lineBetween(x,GROUND_Y-7,dir>0?ctx.room.width:ctx.room.gate,GROUND_Y-7);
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
    if(p>=1&&ctx.isCurrent(a))ctx.open(a.name);
  },
  stepWave(ctx,w,_time,dt){
    const D=ctx.cfg,old=w.x;
    w.x+=w.dir*D.wave*dt/1000;
    const min=Math.min(old,w.x)-22,max=Math.max(old,w.x)+22;
    if(!w.hit&&ch1GuardContact(ctx,min,max,49)){w.hit=true;ctx.hurt(D.dmg,w.x-w.dir*32)}
    ctx.fx.fillStyle(0xe7ad81,.92).fillTriangle(w.x-27,GROUND_Y+2,w.x+27,GROUND_Y+2,w.x,GROUND_Y-42);
    return w.x>ctx.room.gate-40&&w.x<ctx.room.width+40;
  }
};
for(const name of ["masonCollapse","frameGrab","frameSpin","lampSwing","giantStomp"])QUEST_MOVES[name]=CH1_GUARD_STRIKE;
