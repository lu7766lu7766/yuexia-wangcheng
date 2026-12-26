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
      const sy=GROUND_Y-250+p*70;
      g.fillStyle(0xff2d45,.08+.12*p).fillRect(a.x-D.half,sy+20,D.half*2,GROUND_Y-sy-16);
      g.fillStyle(0x4a2038,.28+.3*p).fillRect(a.x-D.half,sy-26,D.half*2,44);
      g.fillStyle(0x8c5a2b,.32+.28*p).fillRect(a.x-22,sy-54,44,30);
      g.fillStyle(0xff2d45,.28+.32*p).fillEllipse(a.x,GROUND_Y+3,D.half*2,26);
      g.lineStyle(locked?5:3,locked?0xffffff:0xffb0ba,.65+.35*p).strokeEllipse(a.x,GROUND_Y+3,D.half*2*(1.5-.5*p),26*(1.5-.5*p));
      ctx.say(a.n?"再蓋一印！快閃開":"天降大印！快走開");
      if(a.t>=w){a.stage="act";a.t=0;a.hit=false;a.slammed=false;ctx.hideWarn();playSfx("dash")}
    },
    act(ctx,a){
      const D=ctx.cfg,s=ctx.scene,h=ctx.hero,g=ctx.fx;
      if(a.sub==="wait"){
        a.x=Phaser.Math.Clamp(h.x,ctx.room.gate+80,ctx.room.width-80);
        if(a.t>=D.reGap){a.stage="wind";a.sub="";a.t=0}
        return;
      }
      const dropP=Math.min(1,a.t/D.fall),sy=dropP<1?(GROUND_Y-210+dropP*dropP*210):GROUND_Y;
      /* 繪製實體巨大印章 */
      g.fillStyle(0x521c2c,1).fillRect(a.x-D.half,sy-56,D.half*2,56);
      g.lineStyle(3,0xd9b14a,1).strokeRect(a.x-D.half,sy-56,D.half*2,56);
      g.fillStyle(0x7d3a24,1).fillRect(a.x-24,sy-96,48,42);
      g.fillStyle(0xd9b14a,1).fillCircle(a.x,sy-102,16);
      g.fillStyle(0xff4c65,.85).fillRect(a.x-D.half+6,sy-8,D.half*2-12,8);
      if(dropP>=1&&!a.slammed){
        a.slammed=true;
        s.fxDust(a.x,GROUND_Y+2,2.1,1);s.fxRing(a.x,GROUND_Y-10,0xff6b81,2.2);s.fxShake(210,.008);playSfx("land",{hard:true});
        s.fxBurst(a.x,GROUND_Y-8,{n:14,dir:-Math.PI/2,spread:2.5,speed:[80,320],grav:700,colors:[0xd9b14a,0x7d3a24,0xff6b81],blend:"NORMAL",ttl:[260,600],scale:1.2});
        if(!a.hit&&Math.abs(h.x-a.x)<D.half&&h.body.bottom>GROUND_Y-96){a.hit=true;ctx.hurt(D.dmg,a.x)}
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
  /* 飛骨：先丟浮台高（GROUND_Y-145，站地不會中），隔 550ms 再丟貼地高（44，跳過） */
  boneThrow:{
    wind(ctx,a,time,dt){
      const D=ctx.cfg,b=ctx.boss,h=ctx.hero,w=ctx.v(D.wind),p=Math.min(1,a.t/w),g=ctx.fx;
      const dir=a.dir,end=dir>0?ctx.room.width-30:ctx.room.gate+30,x0=Math.min(b.x,end),len=Math.abs(end-b.x);
      b.y+=(ctx.floorY-b.y)*Math.min(1,dt/80);b.setFlipX(dir>0).setAngle(-dir*8*p).setTint(0xffe0b2);
      g.fillStyle(0xff2d45,.16+.18*p).fillRect(x0,D.highY-16,len,32);
      g.fillStyle(0xff2d45,.2+.22*p).fillRect(x0,GROUND_Y-D.lowH,len,D.lowH+4);
      g.lineStyle(2,0xffd0d6,.6+.3*p).strokeRect(x0,D.highY-16,len,32);
      ctx.say("飛骨！先站地再跳");
      if(a.t>=w){a.stage="act";a.t=0;a.sent=0;ctx.hideWarn();playSfx("dash");
        ctx.spawnWave({move:"boneThrow",x:b.x+dir*30,y:D.highY,d:dir,v:ctx.v(D.speed),rot:0,kind:"high"});a.sent=1}
    },
    act(ctx,a){
      const D=ctx.cfg,b=ctx.boss;
      if(a.sent<2&&a.t>=D.gap){
        a.sent=2;playSfx("dash");
        ctx.spawnWave({move:"boneThrow",x:b.x+a.dir*30,y:GROUND_Y-D.lowH/2,d:a.dir,v:ctx.v(D.speed),rot:0,kind:"low"});
      }
      if(a.sent>=2&&a.t>=D.gap+260&&ctx.isCurrent(a))ctx.open("boneThrow");
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/180);
      b.y+=(ctx.floorY+5-b.y)*Math.min(1,dt/60);b.setAngle(2*p).setScale(ctx.k*1.01,ctx.k*(.97+.01*p));
    },
    stepWave(ctx,w,time,dt){
      const D=ctx.cfg,h=ctx.hero,r=ctx.room,g=ctx.fx;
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
      const hitX=Math.abs(h.x-w.x)<32;
      const hitY=w.kind==="high"?(h.body.top<w.y+18&&h.body.bottom>w.y-18):(h.body.bottom>GROUND_Y-D.lowH);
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
      a.stopX=Phaser.Math.Clamp(h.x-dir*C.stopDist,r.gate+80,r.width-80);
      b.y+=(ctx.floorY-b.y)*Math.min(1,dt/80);b.setFlipX(dir>0).setAngle(-dir*8*p).setTint(0xffa8a0);
      const x1=Math.min(b.x,a.stopX),x2=Math.max(b.x,a.stopX);
      g.fillStyle(0xff2d45,.16+.18*Math.abs(Math.sin(time/90))).fillRect(x1,GROUND_Y-44,x2-x1,48);
      g.fillStyle(0xffd0d6,.9);
      for(let x=b.x+dir*48;(a.stopX-x)*dir>20;x+=dir*64)g.fillTriangle(x-dir*10,GROUND_Y-34,x-dir*10,GROUND_Y-10,x+dir*12,GROUND_Y-22);
      ctx.say("拖劍突進！拉開距離");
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
        ctx.say("橫掃！跳起或退開");
        if(a.t>=C.raise){
          a.sub="slash";a.t=0;a.hit=false;ctx.hideWarn();playSfx("swing");s.fxShake(180,.007);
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
      ctx.say("筆槍雨！別停在原地");
      if(a.t>=w){a.stage="act";a.t=0;a.sent=0;ctx.hideWarn()}
    },
    act(ctx,a){
      const D=ctx.cfg,h=ctx.hero,r=ctx.room;
      while(a.sent<D.count&&a.t>=a.sent*D.stagger){
        a.sent++;playSfx("reveal");
        ctx.spawnWave({move:"quillRain",x:Phaser.Math.Clamp(h.x,r.gate+60,r.width-60),t:0,warn:D.warn,hold:D.hold,half:D.half,hit:false,slammed:false});
      }
      if(a.sent>=D.count&&a.t>=(D.count-1)*D.stagger+D.warn+160&&ctx.isCurrent(a))ctx.open("quillRain");
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/180);
      b.y+=(ctx.floorY+5-b.y)*Math.min(1,dt/60);b.setAngle(2.5*p).setScale(ctx.k*1.02,ctx.k*(.96+.01*p));
    },
    stepWave(ctx,w,time,dt){
      const D=ctx.cfg,s=ctx.scene,h=ctx.hero,g=ctx.fx;
      w.t+=dt;
      if(w.t<w.warn){
        const p=w.t/w.warn;
        g.fillStyle(0xff2d45,.1+.18*p).fillRect(w.x-w.half,120,w.half*2,GROUND_Y-118);
        g.fillStyle(0xff2d45,.28+.32*p).fillEllipse(w.x,GROUND_Y+3,w.half*2,20);
        g.lineStyle(3,p>.75?0xffffff:0xffb0ba,.65+.35*p).strokeEllipse(w.x,GROUND_Y+3,w.half*2*(1.4-.4*p),20*(1.4-.4*p));
        /* 高處蓄勢羽毛筆尖 */
        const qy=80+p*40;
        g.fillStyle(0x1f2240,.75).fillTriangle(w.x-8,qy,w.x+8,qy,w.x,qy+32);
        return true;
      }
      const p=Math.min(1,(w.t-w.warn)/110),tipY=150+p*(GROUND_Y-150);
      /* 繪製筆槍：金色筆尖＋墨黑筆身＋羽尾 */
      g.fillStyle(0x1d1c33,1).fillRect(w.x-7,tipY-135,14,108);
      g.fillStyle(0xf3d27a,1).fillTriangle(w.x-10,tipY-28,w.x+10,tipY-28,w.x,tipY+4);
      g.fillStyle(0xe8ecff,.95).fillTriangle(w.x,tipY-138,w.x-22,tipY-188,w.x+4,tipY-172);
      g.fillStyle(0xc8d2f0,.85).fillTriangle(w.x,tipY-138,w.x+20,tipY-182,w.x-2,tipY-168);
      if(p>=1&&!w.slammed){
        w.slammed=true;
        s.fxDust(w.x,GROUND_Y+2,1.2,.6);s.fxRing(w.x,GROUND_Y-8,0x8ea6ff,1.2);playSfx("land");
        if(!w.hit&&Math.abs(h.x-w.x)<w.half&&h.body.bottom>GROUND_Y-110){w.hit=true;ctx.hurt(D.dmg,w.x)}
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
      ctx.say("大字墨浪！跳起或上平台");
      if(a.t>=w){
        a.stage="act";a.t=0;a.sent=1;ctx.hideWarn();playSfx("dash");
        ctx.spawnWave({move:"inkWave",x:b.x+dir*40,d:dir,v:D.speed,hit:false});
      }
    },
    act(ctx,a){
      const D=ctx.cfg,b=ctx.boss,total=ctx.v(D.count);
      if(a.sent<total&&a.t>=a.sent*D.reGap){
        a.sent++;playSfx("dash");
        ctx.spawnWave({move:"inkWave",x:b.x+a.dir*40,d:a.dir,v:D.speed,hit:false});
      }
      if(a.sent>=total&&a.t>=(total-1)*D.reGap+260&&ctx.isCurrent(a))ctx.open("inkWave");
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/180);
      b.y+=(ctx.floorY+5-b.y)*Math.min(1,dt/60);b.setAngle(2.5*p).setScale(ctx.k*1.01,ctx.k*(.96+.01*p));
    },
    stepWave(ctx,w,time,dt){
      const D=ctx.cfg,s=ctx.scene,h=ctx.hero,r=ctx.room,g=ctx.fx;
      w.x+=w.d*w.v*dt/1000;
      if(time-(w.dust||0)>85){w.dust=time;s.fxSmoke(w.x-w.d*30,GROUND_Y-14,.7)}
      const bob=Math.sin(time/55)*5;
      /* 畫厚重墨浪＋金色大字筆觸 */
      g.fillStyle(0x16142a,.96).fillRoundedRect(w.x-42,GROUND_Y-D.high-bob*.4,84,D.high+6,14);
      g.fillStyle(0x3a2e68,.75).fillRoundedRect(w.x-34,GROUND_Y-D.high+8,68,D.high-10,10);
      g.lineStyle(4,0xf3d27a,.95).lineBetween(w.x-18,GROUND_Y-D.high*.62,w.x+18,GROUND_Y-D.high*.62);
      g.lineStyle(4,0xf3d27a,.95).lineBetween(w.x,GROUND_Y-D.high*.84,w.x-16,GROUND_Y-10);
      g.lineStyle(4,0xf3d27a,.95).lineBetween(w.x,GROUND_Y-D.high*.62,w.x+18,GROUND_Y-10);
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
      ctx.say("失控符文！快進光圈");
      if(a.t>=w){a.stage="act";a.t=0;ctx.hideWarn();QUEST_MOVES.rogueRune.act(ctx,a)}
    },
    act(ctx,a){
      const D=ctx.cfg,s=ctx.scene,h=ctx.hero,r=ctx.room,g=ctx.fx;
      const L=a.safeX-D.safeHalf,R=a.safeX+D.safeHalf;
      g.fillStyle(0xff4c65,.62).fillRect(r.gate,160,L-r.gate,GROUND_Y-154);
      g.fillStyle(0xff4c65,.62).fillRect(R,160,r.width-R,GROUND_Y-154);
      s.fxShake(300,.011);s.fxRing(a.safeX,GROUND_Y-30,0x72f0b0,2.4);playSfx("boom");
      if(Math.abs(h.x-a.safeX)>D.safeHalf)ctx.hurt(D.dmg,a.safeX);
      if(ctx.isCurrent(a))ctx.open("rogueRune");
    },
    open(ctx,a,time,dt){
      const b=ctx.boss,p=Math.sin(time/75);
      b.y+=(ctx.floorY+10-b.y)*Math.min(1,dt/60);b.setAngle(6*p).setScale(ctx.k*1.03,ctx.k*(.92+.015*p));
      ctx.say("✶ 力竭了！快攻擊 ✶","#ffe27a");
    }
  }
});
