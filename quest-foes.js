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
      ctx.say("俯衝！快閃開");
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
      ctx.say("衝撞！跳起來或上平台");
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
      ctx.say("重擊震波！跳過去");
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
