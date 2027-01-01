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
      dangerColumn(g,a.x-D.half,b.y+60,D.half*2,GROUND_Y-b.y-56,p);
      dangerSpot(g,a.x,GROUND_Y+3,D.half,26,p,lock);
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
      const C=ctx.cfg,b=ctx.boss,w=ctx.v(C.wind),p=a.t/w,g=ctx.fx,end=ctx.wall(a.dir)+a.dir*90,from=b.x-a.dir*74; /* 判定往身後也有 74 */
      b.y+=(ctx.floorY+5-b.y)*(1-Math.exp(-dt/80));b.setAngle(a.dir*(-6+Math.sin(time/30)*1.4*p)).setScale(ctx.k*(1-.05*p),ctx.k*(1-.05*p)).setTint(0xffa08a);
      if(b.y<ctx.floorY-30)a.t=Math.min(a.t,w*.4);
      dangerBand(g,Math.min(from,end),GROUND_Y-C.high,Math.abs(end-from),C.high+4,.35+.65*p);
      dangerArrows(g,b.x+a.dir*100,end-20*a.dir,a.dir,GROUND_Y-46);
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
      dangerSpot(g,b.x,GROUND_Y+3,M.near,22,p);
      for(const d of [-1,1])dangerArrows(g,b.x+d*(M.near+46),b.x+d*(M.near+185),d,GROUND_Y-20,{gap:46,size:11,k:.5+.5*p});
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
      dangerBand(g,Math.min(b.x,end),GROUND_Y-C.high,Math.abs(end-b.x),C.high+4,.35+.65*p);
      dangerArrows(g,b.x+a.dir*90,end-20*a.dir,a.dir,GROUND_Y-30,{gap:110,size:10});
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
        dangerColumn(g,x-C.half,b.y+30,C.half*2,GROUND_Y-b.y-26,p);
        dangerSpot(g,x,GROUND_Y+3,C.half,24,p);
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
      dangerColumn(g,a.x-C.half,b.y+50,C.half*2,GROUND_Y-b.y-46,p);
      /* 落地後滑行紅帶與箭頭 */
      dangerBand(g,Math.min(a.x,endX)-66,GROUND_Y-C.slideHigh,Math.abs(endX-a.x)+132,C.slideHigh+4,.35+.65*p);
      dangerSpot(g,a.x,GROUND_Y+3,C.half,26,p,lock);
      dangerArrows(g,a.x+a.slideDir*55,endX-16*a.slideDir,a.slideDir,GROUND_Y-40,{gap:58,size:11});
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
        dangerColumn(g,x-C.half,GROUND_Y-240,C.half*2,244,.3+.7*p);
        dangerSpot(g,x,GROUND_Y+3,C.half,22,p);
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
      dangerBand(g,Math.min(b.x,endX)-28,GROUND_Y-C.high,Math.abs(endX-b.x)+56,C.high+4,.35+.65*p);
      dangerArrows(g,b.x+a.dir*80,endX-30*a.dir,a.dir,GROUND_Y-30,{gap:105,size:10});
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
        w.x+=w.d*Math.min(w.v*dt/1000,Math.abs(w.endX-w.x)); /* 不衝過頭：打得到的範圍就是紅帶 */
        if(!w.hitOut&&Math.abs(h.x-w.x)<28&&h.body.bottom>GROUND_Y-w.high){w.hitOut=true;ctx.hurt(w.dmg,w.x-w.d*20)}
        if((w.x-w.endX)*w.d>=0){w.x=w.endX;w.phase="pause";w.pauseT=0;playCue("foe-warn",1.15)}
      }else if(w.phase==="pause"){
        w.pauseT+=dt;
        if(w.pauseT>=w.pauseMs){w.phase="back";w.d=-w.d;playCue("foe-paper",1.1)}
      }else{
        w.x+=w.d*Math.min(w.v*dt/1000,Math.abs(w.x0-w.x));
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
      const C=ctx.cfg,b=ctx.boss,w=ctx.v(C.wind),p=a.t/w,g=ctx.fx,end=ctx.wall(a.dir)+a.dir*90,from=b.x-a.dir*74; /* 判定往身後也有 74 */
      b.y+=(ctx.floorY+5-b.y)*(1-Math.exp(-dt/80));b.setAngle(a.dir*(-6+Math.sin(time/30)*1.4*p)).setScale(ctx.k*(1-.05*p)).setTint(0xc8a8ff);
      if(b.y<ctx.floorY-30)a.t=Math.min(a.t,w*.4);
      dangerBand(g,Math.min(from,end),GROUND_Y-C.high,Math.abs(end-from),C.high+4,.35+.65*p);
      dangerArrows(g,b.x+a.dir*100,end-20*a.dir,a.dir,GROUND_Y-46);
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
