/* 右上角小地圖、人在房間裡的哪裡（大地圖也用）、房間裡的霧牆（castle-map.js 的一部分）。 */
"use strict";
const CastleMapMini = ({ model, MINI, MW, MH, links, goalSpot, fit }) => {

  /* 人在這間房的哪裡：左右 0～1、高低 0（貼頂）～1（踩在地上）。人不在這間就是 null */
  function heroAt(key){
    const s=battleScene,h=s?.hero;if(s?.quest?.key!==key||!h?.body)return null;
    const L=s.worldL||0,top=-(s.quest.data?.rise||0);
    return {x:Phaser.Math.Clamp((h.x-L)/(s.worldW-L),0,1),y:Phaser.Math.Clamp((h.body.bottom-top)/(GROUND_Y-top),0,1)};
  }

  /* ---------- 右上小地圖 ---------- */
  let miniAt=null;
  /* 人的位置每一格跟著走。房間比小地圖寬時，人走到邊上地圖就跟著捲 */
  function miniHere(room){
    const g=room.mapG,at=heroAt(room.key),r=model.last?.rooms[room.key];if(!g?.active||!room.miniPaint||!r)return;
    const w=zoneWorld(room.zoneId);
    if(r.trod&&Castle.trodStep(w,room.key,at,room.s.worldW-(room.s.worldL||0),room.trodRun||={})){r.trod=Castle.trodOf(w,room.key);if(!room.miniTween)room.miniPaint(room.miniC)}
    const dot=room.mapHere||=room.s.add.graphics().setScrollFactor(0).setDepth(49.05);
    const c=room.miniC,L=MINI.x+16,R=MINI.x+MINI.w-16,cx=MINI.x+MINI.w/2,cy=MINI.y+2+MINI.h/2;
    if(!at||!g.visible){dot.setVisible(false);return}
    const x=r.g.x*MW+5+at.x*(r.g.w*MW-10),y=r.g.y*MH+6+at.y*(r.g.h*MH-12);
    let px=cx+x-c.x*MW;
    if(!room.miniTween&&(px<L||px>R)){const go=px<L?px-L:px-R;if(Math.abs(go)>1.5||!dot.drawn){room.miniPaint({x:c.x+go/MW,y:c.y});px-=go}}
    const py=cy+y-room.miniC.y*MH;
    if(!dot.drawn){dot.drawn=true;dot.fillStyle(0x0a0d22,1).fillCircle(0,0,6).fillStyle(0xffffff,1).fillCircle(0,0,4.6).fillStyle(0xe0485a,1).fillCircle(0,0,3)}
    dot.setVisible(true).setAlpha(g.alpha).setScale(g.scaleX).setPosition(g.x+px*g.scaleX,g.y+py*g.scaleY);
  }

  function drawMini(room){
    const s=room.s,g=room.mapG,m=model();
    if(m.rooms[room.key])m.cur=room.key; /* 剛換房時存檔位置還是上一間，以人真的在的房間為準 */
    const target=m.rooms[m.cur]?.g||{x:0,y:0,w:1,h:1},to={x:target.x+target.w/2,y:target.y+target.h/2};
    const paint=c=>{
      if(!g.active)return;
      room.miniC=c;g.clear();
      g.fillStyle(0x070a1c,.78).fillRoundedRect(MINI.x,MINI.y,MINI.w,MINI.h+30,9);g.lineStyle(1.5,typeof UI94!=="undefined"?UI94.zoneHex():0xc9a227,.85).strokeRoundedRect(MINI.x,MINI.y,MINI.w,MINI.h+30,9);
      const L=MINI.x+4,T=MINI.y+4,R=MINI.x+MINI.w-4,B=MINI.y+MINI.h,cx=(L+R)/2,cy=(T+B)/2;
      const px=x=>cx+(x-c.x)*MW,py=y=>cy+(y-c.y)*MH;
      const fill=(x,y,w,h,color,a=1)=>{const x1=Math.max(L,x),y1=Math.max(T,y),x2=Math.min(R,x+w),y2=Math.min(B,y+h);if(x2>x1&&y2>y1)g.fillStyle(color,a).fillRect(x1,y1,x2-x1,y2-y1)};
      const box=r=>({x:px(r.g.x)+2,y:py(r.g.y)+2,w:r.g.w*MW-4,h:r.g.h*MH-4});
      for(const r of Object.values(m.rooms)){
        if(!r.visited&&r.open)continue;
        const b=box(r),here=r.key===m.cur;
        if(!r.open&&!r.visited){fill(b.x-1,b.y-1,b.w+2,b.h+2,0x8ea4d8,.34);continue}
        const rim=here?0xffe9a8:0xb9962f,floor=here?0xf3c64a:Phaser.Display.Color.HexStringToColor(m.zones.find(z=>z.id===r.zone).color).color,t=r.trod;
        if(!t){fill(b.x,b.y,b.w,b.h,rim);fill(b.x+1.5,b.y+1.5,b.w-3,b.h-3,floor);continue}
        /* 沒走到的角落只留暗暗的輪廓，走過的格子才亮 */
        fill(b.x,b.y,b.w,b.h,0x3a4268);fill(b.x+1,b.y+1,b.w-2,b.h-2,0x10142c);
        const w=b.w/t.c,h=b.h/t.r;
        for(let y=0;y<t.r;y++)for(let x=0;x<t.c;x++)if(t.m>>(y*t.c+x)&1){
          const x1=b.x+x*w,y1=b.y+y*h,l=x?0:1.5,u=y?0:1.5;
          fill(x1,y1,w,h,rim);fill(x1+l,y1+u,w-l-(x<t.c-1?0:1.5),h-u-(y<t.r-1?0:1.5),floor);
        }
      }
      const list=links(m),flag=(x,y)=>g.fillStyle(0xff6a4a,1).fillTriangle(x-2.6,y-3.6,x+3.8,y-1.4,x-2.6,y+.8).fillRect(x-3.2,y-3.6,1.2,7.4);
      const stateHex={open:0xf0cf7e,locked:0xf08c42,shortcut:0x66c9e0,form:0xc28cff,closed:0x8c98b8};
      for(const l of list){
        if(l.dark)continue;
        const k=l.seam,sc=stateHex[l.state]||0xffe694;
        if(!k){
          /* 非相鄰開口（船、升降籠、遠距捷徑）：只在出發房邊上畫一個小記號，讓玩家知道這裡有路 */
          if(!l.a.visited)continue;
          const b=box(l.a),d=l.dir||(l.passKind==="boat"?"right":"down");
          if(d==="left")fill(b.x-3,b.y+b.h/2-2.5,3,5,sc);
          else if(d==="right")fill(b.x+b.w,b.y+b.h/2-2.5,3,5,sc);
          else if(d==="up")fill(b.x+b.w/2-3.5,b.y-3,7,3,sc);
          else fill(b.x+b.w/2-3.5,b.y+b.h,7,3,sc);
          continue;
        }
        const v=k.axis==="v",X=v?px(k.at):py(k.at),M=v?py(k.mid):px(k.mid),color=Phaser.Display.Color.HexStringToColor(m.zones.find(z=>z.id===l.a.zone).color).color;
        const put=(u,w,n,h,col)=>v?fill(u,n,w,h,col):fill(n,u,h,w,col);
        if(l.both){
          const open=l.state==="open";
          put(X-3.5,7,M-3.5,7,open&&(l.a.key===m.cur||l.b.key===m.cur)?0xf3c64a:open?color:sc);
          if(!v&&(l.passKind==="hole"||l.passKind==="ride"||l.passKind==="flight"))put(X-1.5,3,M-4.5,9,open?0xfff3b0:sc);
        }else{
          const edge=X-k.dir*2;
          put(k.dir>0?edge-2:edge-1,3,M-3.5,7,l.state==="open"?color:sc);
          for(const n of [M-4.5,M+3])put(k.dir>0?edge:edge-6,6,n,1.5,sc);
        }
      }
      for(const r of Object.values(m.rooms)){
        if(!r.visited)continue;
        const b=box(r),dots=[];
        if(r.key===m.goal&&r.key!==m.cur)dots.push("goal");
        if(r.guard&&!r.beaten)dots.push("guard");
        if(r.rest)dots.push("rest");
        if(r.chest)dots.push("chest");
        dots.slice(0,Math.max(1,Math.floor(b.w/11))).forEach((d,i,all)=>{
          const x=b.x+b.w/2+(i-(all.length-1)/2)*11,y=b.y+b.h/2;
          if(x<L+4||x>R-4||y<T+4||y>B-4)return;
          g.fillStyle(0x0a0d22,1).fillCircle(x,y,4.6);
          if(d==="goal")flag(x,y);
          else if(d==="chest")g.fillStyle(0xffd45a,1).fillRect(x-3,y-2.2,6,4.6);
          else g.fillStyle({guard:0xe0485a,rest:0x8fd8ff}[d],1).fillCircle(x,y,3.2);
        });
      }
      const spot=goalSpot(m,list);
      if(spot){const x=px(spot.x),y=py(spot.y);if(x>L+5&&x<R-5&&y>T+5&&y<B-5){g.fillStyle(0x0a0d22,1).fillCircle(x,y,5);flag(x,y)}}
    };
    const from=miniAt||to;miniAt=to;room.miniPaint=paint;model.last=m;
    if(room.miniTween?.parent)room.miniTween.remove();room.miniTween=null; /* 播完的動畫沒有 parent，再 remove 會丟錯 */
    if((from.x!==to.x||from.y!==to.y)&&!s.fxReduced&&Math.hypot(to.x-from.x,to.y-from.y)<6){
      paint(from);
      room.miniTween=s.tweens.addCounter({from:0,to:1,duration:260,ease:"Sine.easeOut",onUpdate:tw=>{const k=tw.getValue();paint({x:from.x+(to.x-from.x)*k,y:from.y+(to.y-from.y)*k})},onComplete:()=>{paint(to);room.miniTween=null}});
    }else paint(to);
    room.mapT.setText(room.mapTitle).setPosition(MINI.x+MINI.w/2-(room.mapDx||0),MINI.y+MINI.h+6);
    miniHere(room);
  }

  /* ---------- 房間裡：霧牆 ---------- */
  function mistBlob(s){
    const key="z-cm-fogblob";
    if(!s.textures.exists(key)){
      const c=document.createElement("canvas");c.width=c.height=256;
      const x=c.getContext("2d"),src=s.textures.get("z-cm-fog").getSourceImage();
      for(const [dx,dy] of [[-40,-10],[20,0],[80,8]])x.drawImage(src,dx,dy,200,256);
      x.globalCompositeOperation="destination-in";
      const g=x.createRadialGradient(128,128,10,128,128,128);g.addColorStop(0,"rgba(0,0,0,1)");g.addColorStop(.6,"rgba(0,0,0,.85)");g.addColorStop(1,"rgba(0,0,0,0)");
      x.fillStyle=g;x.fillRect(0,0,256,256);
      s.textures.addCanvas(key,c);
    }
    return key;
  }

  /* 流動的霧：左右開口是一整面往上飄的霧牆；上下缺口只在開口那一小塊翻騰 */
  function fogSprite(s,fog){
    if(!s.textures.exists("z-cm-fog"))return s.add.rectangle(fog.x,fog.vertical?fog.y-fog.h/2:fog.band?(fog.band[0]+fog.band[1])/2:fog.h/2,fog.w,fog.h,0x8ea4d8,.38).setDepth(7.6);
    const calm=s.fxReduced;
    if(!fog.vertical){
      const w=200,side=fog.dir==="right"?1:-1,edge=fog.x+side*18; /* 畫面邊緣 */
      /* 有 band 的霧只蓋那一段高度（和擋人的範圍一致）；沒有的照舊從頂蓋到地面下 */
      const band=fog.band,top=band?band[0]:0,h=band?band[1]-band[0]:GROUND_Y+24;
      const tileY=band?top+h/2:h/2-12,fillH=band?h:h-12,fillY=top+fillH/2;
      const box=s.add.container(edge-side*w/2,0).setDepth(9.3);
      /* 底下一層由邊緣往內淡出的濃霧：亮背景前也看得出這裡過不去 */
      const base=s.add.graphics(),solid=side>0?[0,.92,0,.92]:[.92,0,.92,0];
      const soft=band&&top>0?Math.min(90,h/2):0; /* 只蓋一段高度的霧：上緣慢慢散開，不要像一塊切齊的板子 */
      if(soft)for(let i=0;i<18;i++)base.fillGradientStyle(0x9fb0de,0x9fb0de,0x9fb0de,0x9fb0de,...solid.map(v=>v*(i+.5)/18)).fillRect(-w/2,top+soft*i/18,w,soft/18);
      base.fillGradientStyle(0x9fb0de,0x9fb0de,0x9fb0de,0x9fb0de,...solid).fillRect(-w/2,top+soft,w,fillH-soft);box.add(base);
      [[0,1,1,3400],[-side*22,1.45,.85,5600]].forEach(([dx,k,alpha,ms])=>{
        const t=s.add.tileSprite(dx,tileY,w,h,"z-cm-fog").setTileScale(w/160*k,w/160*k).setAlpha(alpha).setTint(0xdbe5ff);
        t.tilePositionX=(160-w/(w/160*k))/2;if(soft)t.setAlpha(0,0,alpha*.9,alpha*.9);box.add(t);
        if(!calm){s.tweens.add({targets:t,tilePositionY:{from:270,to:0},duration:ms,repeat:-1});
          s.tweens.add({targets:t,x:dx+(dx?-12:10),duration:ms*.7,yoyo:true,repeat:-1,ease:"Sine.easeInOut"})}
      });
      /* 右邊鏡頭比房間多看一截（留給小地圖）：那一段一起蓋滿，霧牆才不會像一塊板子、後面又露出背景 */
      const pad=side>0?s.padR||0:0;
      if(pad){
        box.add(s.add.rectangle(w/2+pad/2,fillY,pad,fillH,0x9fb0de,.92));
        const t=s.add.tileSprite(w/2+pad/2,tileY,pad,h,"z-cm-fog").setTileScale(w/160,w/160).setAlpha(.85).setTint(0xdbe5ff);box.add(t);
        if(!calm)s.tweens.add({targets:t,tilePositionY:{from:270,to:0},duration:4200,repeat:-1});
      }
      const blob=mistBlob(s);
      /* 矮的一段霧：三團縮小、排在那一段裡面，上下飄的幅度也收小 */
      const fit=size=>band?Math.min(size,h*.6):size,low=band?top+h-fit(190)*.575:GROUND_Y-40,high=band?top+fit(170)*.575+8:70,mid=band?top+h/2:GROUND_Y-230,lift=band?8:26;
      [[14,low,fit(190),2900],[-6,mid,fit(150),3700],[24,high,fit(170),4300]].forEach(([dx,y,size,ms],i)=>{
        const im=s.add.image(side*dx,y,blob).setDisplaySize(size,size*1.15).setAlpha(.8).setTint(0xe4ecff).setFlipX(i===1);box.add(im);
        if(!calm)s.tweens.add({targets:im,x:side*(dx-34),y:y-lift,angle:i%2?10:-10,duration:ms,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
      });
      return box;
    }
    const key=mistBlob(s),box=s.add.container(fog.x,fog.y-fog.h*.46).setDepth(9.3);
    [[-.18,.1,1.5,2600],[.2,-.14,1.3,3300],[0,.22,1.7,4100]].forEach(([dx,dy,k,ms],i)=>{
      const im=s.add.image(dx*fog.w,dy*fog.h,key).setDisplaySize(fog.w*k,fog.h*k).setAlpha(.85).setTint(0xcbd8ff).setFlipX(i===1);
      box.add(im);
      if(!calm)s.tweens.add({targets:im,x:-dx*fog.w,y:dy*fog.h-12,angle:i%2?9:-9,duration:ms,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
    });
    return box;
  }

  /* 開關霧牆：剛剛還在、現在開放了，就當場翻散 */
  function setFog(room,fog,on){
    const s=room.s,sp=fog.sprite;
    if(fog.was===true&&!on&&sp?.active){
      const x=sp.x,y=fog.vertical?fog.y-fog.h/2:fog.band?(fog.band[0]+fog.band[1])/2:GROUND_Y-110;
      sp.setVisible(true);playCue("prop-spark",.7);
      for(const dy of fog.vertical?[0]:fog.band?[-fog.h/3,0,fog.h/3]:[-190,-80,40])s.fxBurst(x,y+dy,{n:12,speed:[50,190],grav:-40,colors:[0xffffff,0xcfdcff,0x8ea4d8],ttl:[500,1100],scale:1.6,shrink:.3});
      s.tweens.add({targets:sp,alpha:0,scaleX:2.1,scaleY:fog.vertical?2.1:1.06,duration:s.fxReduced?250:1100,ease:"Sine.easeOut",onComplete:()=>sp.setVisible(false)});
    }else if(on){sp?.setVisible?.(true);sp?.setAlpha?.(1)}
    else if(fog.was!==true)sp?.setVisible?.(false);
    if(fog.was!==undefined&&fog.was!==on&&room.mapG)room.drawMap();
    fog.was=on;
  }

  return { drawMini, miniHere, heroAt, fogSprite, setFog };
};
