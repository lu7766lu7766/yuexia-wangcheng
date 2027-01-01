/* 分揀室骨頭總管、回信室墨影的招式（加進 quest-foes.js 的 QUEST_MOVES）。 */
"use strict";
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
      dangerColumn(g,a.x-D.half,sy,D.half*2,GROUND_Y-sy+4,p);
      sceneSeal(ctx.scene,ctx.front,a.x,sy,D.half,.6+.35*p);
      g.fillStyle(0x05030a,.2+.35*p).fillEllipse(a.x,GROUND_Y+4,D.half*(1.1+.8*p),10+10*p); /* 落點影子越壓越大 */
      dangerSpot(g,a.x,GROUND_Y+3,D.half,26,p,locked);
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
      dangerBeam(g,x0,D.highY-16,len,32,.3+.7*p);
      dangerBand(g,x0,GROUND_Y-D.lowH,len,D.lowH+4,.25+.5*p);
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
      /* 衝過來這段不傷人（停下來的橫掃才會），所以不畫紅帶，只畫一條淡金色的路線 */
      dangerFade(g,x1,GROUND_Y-26,x2-x1,28,0xffe2a0,0xffe2a0,0,.14+.26*p);g.fillStyle(0xfff0c8,.3+.5*p).fillRect(x1,GROUND_Y,x2-x1,2);
      dangerArrows(g,b.x+dir*48,a.stopX-dir*20,dir,GROUND_Y-28,{gap:64,size:10});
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
        const rx=a.dir>0?b.x-24:b.x-C.reach; /* 往身後多 24：貼在背後也掃得到 */
        dangerBand(g,rx,GROUND_Y-C.high,C.reach+24,C.high+4,.35+.65*p);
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
        dangerColumn(g,w.x-w.half,120,w.half*2,GROUND_Y-118,p);
        dangerSpot(g,w.x,GROUND_Y+3,w.half,20,p);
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
      const from=b.x-dir*4;dangerBand(g,Math.min(from,end),GROUND_Y-D.high,Math.abs(end-from),D.high+4,.35+.65*p);
      dangerArrows(g,b.x+dir*80,end-20*dir,dir,GROUND_Y-40,{gap:90,size:12});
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
      for(const [x,wide] of [[r.gate,L-r.gate],[R,r.width-R]]){
        dangerField(g,x,60,wide,GROUND_Y-56,p); /* 浮台也在紅光裡 */
      }
      safeLight(g,a.safeX,60,D.safeHalf,GROUND_Y-56);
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
      const c=p<.25?0xffe3e8:0xff4c65;
      for(const [x,wide] of [[r.gate,L-r.gate],[R,r.width-R]])dangerFade(g,x,60,wide,GROUND_Y-54,c,c,.2*k,.85*k);
      safeLight(g,a.safeX,60,D.safeHalf,GROUND_Y-56,k);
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
