"use strict";
/* v94 第 1 章跑圖房（zone-ch1-run.js）的場景零件：每間自己的光色、記得住的瞬間、刻圖石板、倒影與踏步落石。
   正式場景圖由 zone-ch1-run.js 的 ART 登記。貼圖未載入時以程式繪圖備援，尺寸與支點見各函式。 */
(()=>{
  if(typeof Castle==="undefined")return;

  const has=(s,k)=>s.textures.exists(k);
  const paused=room=>QuestUi.open||room.phase==="scene";

  /* {type:"c1-sign",x,text,floor} 走到附近才浮出來的路標；floor＝站哪個高度看得到（石台上的路標要用） */
  function signPart(room,d){
    const s=room.s,floor=d.floor??GROUND_Y;
    const t=s.add.text(d.x,d.y??floor-150,d.text,{fontFamily:FLOAT_FONT,fontSize:"22px",color:"#e8ecff",stroke:"#120a1c",strokeThickness:5}).setOrigin(.5).setDepth(9.35).setAlpha(0);
    const half=t.width/2;t.x=Math.max(half+6,d.x);
    return {update:(time,dt)=>{
      const want=Math.abs(s.hero.x-d.x)<190&&Math.abs(s.hero.body.bottom-floor)<90?1:0;
      t.alpha+=(want-t.alpha)*Math.min(1,dt/120);
    }};
  }

  /* {type:"c1-tablet",x,y,title,rows:[[刻的字,浮出的樣子,樣式]]} 石板掛在牆上，走過就看得到，不用按 */
  const SHOW={h1:{fontSize:"25px",fontStyle:"bold"},h2:{fontSize:"21px",fontStyle:"bold"},h3:{fontSize:"17px",fontStyle:"bold"},
    p:{fontSize:"17px"},a:{fontSize:"18px",color:"#2742b8"},bad:{fontSize:"17px",color:"#9a2a2a"},img:{fontSize:"17px",color:"#3b4a6a"}};
  function tabletPart(room,d){
    const s=room.s,codeW=d.codeW??200,showW=d.showW??188,w=codeW+showW+34,y=d.y??GROUND_Y-320,left=Math.round(d.x-w/2);
    const rows=d.rows.map(([code,show,kind])=>({code,show,kind,h:Math.max(34,Math.max(code.split("\n").length,show.split("\n").length)*22+12)}));
    const h=rows.reduce((n,r)=>n+r.h+4,40);
    const g=s.add.graphics().setDepth(2.64);
    g.fillStyle(0x05040c,.5).fillRoundedRect(left+5,y+6,w,h,12);
    g.fillStyle(0x23253f,.97).fillRoundedRect(left,y,w,h,12);
    g.lineStyle(3,0x9aa0c8,.85).strokeRoundedRect(left,y,w,h,12);
    g.lineStyle(1.5,0xc9a227,.8).strokeRoundedRect(left+6,y+6,w-12,h-12,8);
    const text=(x,ty,value,style)=>s.add.text(x,ty,value,{fontFamily:FLOAT_FONT,fontSize:"16px",color:"#ffe2a0",lineSpacing:3,...style}).setDepth(2.66);
    text(d.x,y+21,d.title,{fontSize:"18px",color:"#e8ecff"}).setOrigin(.5);
    let ty=y+36;
    for(const r of rows){
      const code=text(left+14,ty+r.h/2,r.code,{}).setOrigin(0,.5);
      if(code.width>codeW)code.setScale(codeW/code.width);
      g.fillStyle(0xf1ead6,1).fillRoundedRect(left+w-showW-12,ty,showW,r.h,6);
      const show=text(left+w-showW-2,ty+r.h/2,r.show,{color:"#1d1a2c",...SHOW[r.kind]}).setOrigin(0,.5);
      if(show.width>showW-18)show.setScale((showW-18)/show.width);
      if(r.kind==="a")g.lineStyle(2,0x2742b8,1).lineBetween(show.x,show.y+12,show.x+show.displayWidth,show.y+12);
      ty+=r.h+4;
    }
    return {};
  }

  /* {type:"c1-mood",color,alpha} 整間房背景蓋一層光色（不蓋地面、石台與角色） */
  function moodPart(room,d){
    const s=room.s;
    s.add.rectangle(room.data.width/2,GROUND_Y/2,room.data.width+900,GROUND_Y,d.color,d.alpha).setDepth(1.5);
    return {};
  }

  /* {type:"c1-collapse",at,reset,ids,say} 主角衝過橋頭（x<at）時，身後的石板一節一節塌下去 */
  function collapsePart(room,d){
    const s=room.s;let fired=false,queue=[],wait=0;
    return {get fired(){return fired},
      update(time,dt){
        if(paused(room)||s.dead)return;
        if(fired&&s.hero.x>d.reset)fired=false;
        if(!fired&&s.hero.x<d.at&&s.hero.x>d.at-320&&s.hero.body.bottom<=GROUND_Y+2){
          fired=true;queue=[...d.ids];wait=0;s.fxShake(900,.006);room.say0(d.say);
        }
        if(!queue.length||(wait-=dt)>0)return;
        wait=170;
        const id=queue.shift(),slab=room.things.find(t=>t.id===id);
        if(!slab)return;
        /* 崩落石台只認「有人站著」：借它抖一下，之後照平常掉下去、長回來 */
        const keep=room.rider;room.rider=slab;slab.step(0);room.rider=keep;
        s.fxDust((slab.ledge.x1+slab.ledge.x2)/2,GROUND_Y+10,1.6,.9);
      }};
  }

  /* 一根肋骨（左邊那根；右邊左右翻轉）。正式圖 c1-rib：顯示 160×420，支點＝右上角往內 (148,8) 的脊椎接點，
     往左下彎到地面。side＝-1 左、1 右 */
  function ribArt(s,g,x,side){
    if(has(s,"c1-rib")){
      s.add.image(x+side*34,44,"c1-rib").setOrigin(side<0?148/160:12/160,8/420).setDisplaySize(160,420).setFlipX(side>0).setDepth(1.7);
      return;
    }
    const V=Phaser.Math.Vector2;
    const curve=new Phaser.Curves.QuadraticBezier(new V(x+side*34,44),new V(x+side*270,120),new V(x+side*(side<0?120:165),GROUND_Y-(side<0?70:20)));
    const pts=curve.getPoints(22);
    for(const [wide,color,alpha] of [[30,0x1a1008,.6],[20,0xd8c49a,.62],[5,0xfff2d2,.55]])for(let i=1;i<pts.length;i++){
      const k=1-i/pts.length*.86; /* 從脊椎那頭往尖端收細 */
      g.lineStyle(Math.max(1,wide*k),color,alpha).lineBetween(pts[i-1].x,pts[i-1].y,pts[i].x,pts[i].y);
    }
  }
  /* 天花板的脊椎。正式圖 c1-spine：可左右接續的一節，顯示 76×40，支點左上角 */
  function spineArt(s,g,W){
    if(has(s,"c1-spine")){s.add.tileSprite(-300,14,W+600,40,"c1-spine").setOrigin(0).setTileScale(.5).setDepth(1.71);return}
    g.fillStyle(0x1a1008,.45).fillRect(-300,26,W+600,16);
    for(let x=40;x<W;x+=38){g.fillStyle(0xd8c49a,.42).fillEllipse(x,34,30,18);g.fillTriangle(x-5,30,x+5,30,x,14)}
  }

  /* {type:"c1-ribs",ribs:[x],flames:[[x,y,腳底要多高]],say} 巨獸肋骨；爬得夠高，那一層的骨火就亮 */
  function ribsPart(room,d){
    const s=room.s,g=s.add.graphics().setDepth(1.7);
    for(const x of d.ribs)for(const side of [-1,1])ribArt(s,g,x,side);
    spineArt(s,g,room.data.width);
    const soft=(x,y,tint,scale,alpha,depth)=>s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setScale(scale).setAlpha(alpha).setDepth(depth);
    const flames=d.flames.map(([x,y,need])=>{
      /* 骨火用柔光：沒點亮是一點冷光，點亮變暖色火團 */
      const ember=soft(x,y,0x8a92c0,.45,.45,2.3);
      const glow=soft(x,y-4,0xff8a2a,2.2,.55,2.32).setVisible(false);
      const fire=soft(x,y-6,0xffd36a,.8,.95,2.33).setVisible(false);
      return {x,y,need,ember,glow,fire,lit:false};
    });
    let all=false;
    return {get lit(){return flames.filter(f=>f.lit).length},
      update(){
        for(const f of flames){
          if(f.lit){if(!s.fxReduced){const k=1+Math.sin(s.time.now/90+f.x)*.14;f.fire.setScale(.8/k,1.15*k);f.glow.setAlpha(.45+Math.sin(s.time.now/150+f.x)*.1)}continue}
          if(s.hero.x<f.x-430||s.hero.body.bottom>f.need+4||s.dead)continue;
          f.lit=true;f.ember.setVisible(false);f.glow.setVisible(true);f.fire.setVisible(true);s.fxSpark(f.x,f.y-6,1,0xffb04a,.8);playSfx("ui-click",{rate:.7});
        }
        if(!all&&flames.every(f=>f.lit)){all=true;s.fxShake(260,.003);room.say0(d.say)}
      }};
  }

  /* 天花板的紅幔上緣。正式圖 c1-valance：可左右接續，顯示 230×56，支點左上角 */
  function valanceArt(s,g,W){
    if(has(s,"c1-valance")){s.add.tileSprite(-300,0,W+600,56,"c1-valance").setOrigin(0).setTileScale(.5).setDepth(1.71);return}
    g.fillStyle(0x3a0710,.92).fillRect(-300,0,W+600,34);
    for(let x=-300;x<W+300;x+=46)g.fillStyle(0x3a0710,.92).fillTriangle(x,33,x+46,33,x+23,54);
  }
  /* 一道束起來的垂幔。正式圖 c1-curtain：顯示 130×436，支點上緣正中 (65,0)，掛在 y=34；左右對稱、可翻轉 */
  function curtainArt(s,g,x){
    if(has(s,"c1-curtain")){s.add.image(x,34,"c1-curtain").setOrigin(.5,0).setDisplaySize(130,GROUND_Y-34).setDepth(1.72);return}
    const shape=(top,waist,low)=>[{x:x-top,y:34},{x:x+top,y:34},{x:x+waist,y:258},{x:x+low,y:GROUND_Y},{x:x-low,y:GROUND_Y},{x:x-waist,y:258}];
    g.fillStyle(0x2e050d,.96).fillPoints(shape(62,22,56),true);
    g.fillStyle(0x561020,.95).fillPoints(shape(44,15,40),true);
    g.fillStyle(0x6e1a28,.9).fillPoints(shape(20,6,20),true);
    for(const k of [-42,-22,0,22,42])g.lineStyle(3,0x1c0208,.75).lineBetween(x+k,34,x+k*.34,258).lineBetween(x+k*.34,258,x+k*.9,GROUND_Y);
    g.fillStyle(0xc9a227,.95).fillRoundedRect(x-25,252,50,10,4).fillCircle(x+22,270,6).fillTriangle(x+16,272,x+28,272,x+22,296);
  }

  /* {type:"c1-gallery",frames:[x],wake,say} 紅幔與空畫框；走到中段，燈一盞盞亮起，照出框裡只剩褪色的人影 */
  function galleryPart(room,d){
    const s=room.s,g=s.add.graphics().setDepth(1.7),W=room.data.width;
    valanceArt(s,g,W);
    for(let x=180;x<W;x+=520)curtainArt(s,g,x);
    const frames=d.frames.map(x=>{
      const y=206;
      const dark=s.add.rectangle(x,y,92,110,0x07050c,.96).setDepth(1.8);
      const im=has(s,"f-frame-empty")?s.add.image(x,y,"f-frame-empty").setDisplaySize(118,136).setDepth(1.82).setTint(0x8a7a68):
        s.add.rectangle(x,y,104,122).setStrokeStyle(8,0x8a6a22).setDepth(1.82);
      const light=s.add.image(x,y-20,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd9a0).setScale(2.4,3).setAlpha(.3).setDepth(1.9).setVisible(false);
      const lamp=s.add.image(x,y-82,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x6a5220).setScale(.6,.35).setDepth(1.92);
      /* 框裡只剩一塊舊畫布：畫中人的手繪圖壓暗，像褪掉的顏色印子 */
      const canvas=s.add.rectangle(x,y,90,108,0x4a3c2c,1).setDepth(1.83).setVisible(false);
      const ghost=has(s,"c1-portrait")?s.add.image(x,y,"c1-portrait").setCrop(126,70,92,108).setOrigin((126+46)/344,(70+54)/256).setTint(0xb29a76).setAlpha(.46).setDepth(1.84).setVisible(false):null;
      return {x,dark,im,light,lamp,canvas,ghost};
    });
    let woke=false,next=0,wait=0;
    return {get woke(){return woke},
      update(time,dt){
        if(paused(room))return;
        if(!woke&&!s.dead&&s.hero.x>d.wake){woke=true;s.fxShake(200,.002);room.say0(d.say)}
        if(!woke||next>=frames.length||(wait-=dt)>0)return;
        wait=150;const f=frames[next++];
        f.light.setVisible(true);f.canvas.setVisible(true);f.ghost?.setVisible(true);f.lamp.setTint(0xffe2a0);f.im.clearTint?.();playSfx("ui-click",{rate:.9+next*.06});
      }};
  }

  /* {type:"c1-mirror",frames:[x],spikes:[id]} 倒影展廳的鏡面地板：倒影裡的地刺早半拍伸出來 */
  const LEAD=.5;
  function mirrorPart(room,d){
    const s=room.s,W=room.data.width,F=GROUND_Y;
    s.add.rectangle(W/2,F+38,W+900,72,0x6aa8ff,.17).setDepth(8.6);
    s.add.rectangle(W/2,F+2,W+900,3,0xcfe4ff,.75).setDepth(8.62);
    const art=has(s,"f-frame-empty");
    for(const x of d.frames){ /* 牆上的鏡子與它在地板上的倒影 */
      s.add.rectangle(x,206,82,108,0x18356e,.95).setDepth(1.8);
      s.add.triangle(x-12,200,0,92,30,0,48,0,0xdbeaff,.2).setDepth(1.81);
      s.add.triangle(x+22,226,0,56,18,0,26,0,0xdbeaff,.14).setDepth(1.81);
      if(art){
        s.add.image(x,206,"f-frame-empty").setDisplaySize(116,140).setTint(0xbcd4ff).setDepth(1.82);
        s.add.image(x,F+40,"f-frame-empty").setDisplaySize(116,74).setFlipY(true).setTint(0x8ab4ff).setAlpha(.3).setDepth(8.61);
      }else s.add.rectangle(x,206,90,118).setStrokeStyle(7,0xaab8d8).setDepth(1.82);
    }
    const list=d.spikes.map(id=>{
      const t=room.data.things.find(o=>o.id===id),off=t.off??RUN_SPIKE.off,cycle=off+(t.on??RUN_SPIKE.on),w=t.x2-t.x1;
      /* 和 run-spikes 同一張圖、同一套裁法，倒過來壓淡染藍（負的縱向縮放＝以石座那條線鏡射） */
      const k=Math.max(w/304,.34),cut=w/k,cx=(304-cut)/2;
      const teeth=runPiece(s,"spikes",t.x1,F+5,[cx,0,cut,82],[cx,82],k)?.setTint(0x6aa8ff).setAlpha(.55).setDepth(8.7).setVisible(false);
      teeth?.setScale(k,-k);
      return {x1:t.x1,x2:t.x2,off,cycle,clock:(t.phase??0)*cycle,out:null,teeth,line:s.add.rectangle(t.x1,F+5,w,3,0x8ab4ff,.35).setOrigin(0,.5).setDepth(8.69)};
    });
    const draw=o=>{
      o.line.setFillStyle(o.out?0xe5654f:0x8ab4ff,o.out?.9:.35);
      o.teeth?.setVisible(o.out);
    };
    const ghost=s.add.image(0,0,s.hero.texture.key,s.hero.frame.name).setDepth(8.65).setAlpha(.26).setTint(0x9ac4ff).setFlipY(true);
    return {spikes:list,
      update(time,dt){
        for(const o of list){
          if(!QuestUi.open)o.clock+=dt/1000;
          const out=(o.clock+LEAD)%o.cycle>=o.off;
          if(out!==o.out){o.out=out;draw(o)}
        }
        const h=s.hero;
        ghost.setTexture(h.texture.key,h.frame.name).setOrigin(h.originX,1-h.originY).setScale(h.scaleX,h.scaleY*.8)
          .setFlipX(h.flipX).setPosition(h.x,F+(F-h.y)*.8).setVisible(h.visible&&h.body.bottom<=F+4);
      }};
  }

  /* {type:"c1-stomp",x,from,to,period} 背後的石巨人每踏一步就震落石頭；地上的黑影先出現，看得到才會被砸 */
  const STOMP={warn:1.2,gravity:2400,top:-30,damage:.08};
  function stompPart(room,d){
    const s=room.s,F=GROUND_Y;
    const body=has(s,"c1g-giant-stand")?s.add.image(d.x,F+14,"c1g-giant-stand").setOrigin(.5,1).setTint(0x6c6e76).setAlpha(.92).setDepth(1.7):null;
    if(body)body.setScale(660/body.height);
    const pts=list=>list.map(([x,y])=>({x,y}));
    const rock=()=>{
      const g=s.add.graphics().setDepth(9.2).setVisible(false);
      const edge=pts([[-31,-4],[-24,-19],[-9,-21],[-1,-30],[17,-24],[20,-13],[33,-6],[27,9],[31,15],[13,25],[-4,20],[-18,24],[-23,10]]);
      g.fillStyle(0x5a4636,1).fillPoints(edge,true);
      g.fillStyle(0x8c7258,1).fillPoints(pts([[-24,-19],[-9,-21],[-1,-30],[17,-24],[20,-13],[4,-6],[-12,-2],[-31,-4]]),true);
      g.fillStyle(0xb89a78,1).fillPoints(pts([[-9,-21],[-1,-30],[17,-24],[2,-17]]),true);
      g.fillStyle(0x3a2a1e,1).fillPoints(pts([[4,-6],[33,-6],[27,9],[31,15],[13,25],[-4,20],[8,8]]),true);
      g.lineStyle(2,0x1c120a,.9).lineBetween(-12,-2,-2,10).lineBetween(-2,10,-9,18).lineBetween(4,-6,8,8);
      g.lineStyle(3,0x140c06,1).strokePoints(edge,true);
      const shadow=s.add.ellipse(0,F+2,20,8,0x000000,.55).setDepth(6.9).setVisible(false);
      return {g,shadow,y:0,v:0,live:false};
    };
    const rocks=[0,1,2].map(rock);
    const warn=s.add.graphics().setDepth(6.91); /* 落點與上方那一柱，和守衛招式同一套預告（danger.js） */
    let clock=d.period-1,stage="rest";
    const hide=()=>{warn.clear();for(const r of rocks){r.live=false;r.g.setVisible(false);r.shadow.setVisible(false)}};
    const hurt=()=>{
      const now=s.time.now,h=s.hero;
      if(s.dead||s.ended||now<s.invulnUntil||s.wolfSafe?.())return;
      const lose=Math.min(Math.max(1,Math.round(s.maxhp*STOMP.damage)),s.hp-1);
      if(lose>0){s.hp-=lose;s.floatText(h.x,h.y-90,"-"+lose,"#ff8a8a",26)}
      s.invulnUntil=now+900;playSfx("hurt");s.drawHud();
    };
    return {rocks,get stage(){return stage},
      update(time,dt){
        if(paused(room))return;
        const x=s.hero.x,near=!s.dead&&x>d.from-160&&x<d.to+160,sec=Math.min(dt,50)/1000;
        clock+=sec;
        if(stage==="rest"){
          if(clock<d.period||!near)return;
          clock=0;stage="warn";
          /* 一顆瞄著主角，另外兩顆落在兩旁：往空的地方走就閃得掉 */
          [0,-210,210].forEach((off,i)=>{
            const r=rocks[i],at=Phaser.Math.Clamp(x+off,d.from,d.to);
            r.shadow.setPosition(at,F+2).setScale(1).setVisible(true);r.g.setPosition(at,STOMP.top);
          });
          s.fxShake(220,.002);playSfx("land-hard",{rate:.55});
          if(body)s.tweens.add({targets:body,y:F-46,duration:STOMP.warn*900,ease:"Sine.out"});
        }else if(stage==="warn"){
          const k=Math.min(1,clock/STOMP.warn);
          warn.clear();
          for(const r of rocks){r.shadow.setScale(1+k*3.4,1+k*1.4);dangerColumn(warn,r.g.x-26,150,52,F-150,k*.3);dangerSpot(warn,r.g.x,F+3,46,20,k)}
          if(clock<STOMP.warn)return;
          stage="fall";
          for(const r of rocks){r.live=true;r.y=STOMP.top;r.v=160;r.g.setVisible(true).setAngle(0)}
          if(body){s.tweens.killTweensOf(body);s.tweens.add({targets:body,y:F+14,duration:130,ease:"Quad.in"})}
          s.fxShake(420,.008);if(typeof zoneSfx==="function")zoneSfx("giant-stand",.7);
          if(body)for(const dx of [-150,150])s.fxDust(d.x+dx,F+4,2.2,.8);
        }else{
          let live=false;
          warn.clear();
          for(const r of rocks){
            if(!r.live)continue;
            r.v+=STOMP.gravity*sec;r.y+=r.v*sec;r.g.setPosition(r.g.x,r.y);r.g.angle+=sec*260;
            if(runTouch(s,r.g.x-28,r.g.x+28,r.y-26,r.y+20))hurt();
            if(r.y<F-14){dangerSpot(warn,r.g.x,F+3,46,20,1);live=true;continue}
            r.live=false;r.g.setVisible(false);r.shadow.setVisible(false);
            s.fxDust(r.g.x,F+2,1.4,.85);s.fxBurst(r.g.x,F-8,{n:8,speed:[40,170],grav:900,colors:[0x8a7460,0x5a4634,0xc2a888],blend:"NORMAL",ttl:[300,620],scale:1.2});
            if(Math.abs(s.hero.x-r.g.x)<640)playSfx("hit",{light:true});
          }
          if(!live){stage="rest";clock=0;hide()}
        }
      }};
  }

  /* 一座停工的工架。正式圖 c1-scaffold：顯示 240×430，支點底邊正中 (120,430) 踩在地面；可左右翻轉 */
  function scaffoldArt(s,g,x){
    const F=GROUND_Y;
    if(has(s,"c1-scaffold")){s.add.image(x,F,"c1-scaffold").setOrigin(.5,1).setDisplaySize(240,430).setDepth(1.71);return}
    for(const dx of [-92,92]){g.fillStyle(0x2a1a0c,.92).fillRect(x+dx-9,40,18,F-40);g.fillStyle(0x8a6436,.75).fillRect(x+dx-5,40,5,F-40)}
    for(const y of [70,210,350]){
      g.fillStyle(0x2a1a0c,.95).fillRect(x-118,y,236,16);g.fillStyle(0xb08850,.7).fillRect(x-118,y,236,4);
      g.lineStyle(5,0x2a1a0c,.85).lineBetween(x-90,y+14,x+90,y+138);
    }
  }
  /* {type:"c1-works",frames:[x]} 停工的工架、掛燈與碎石堆 */
  function worksPart(room,d){
    const s=room.s,F=GROUND_Y,g=s.add.graphics().setDepth(1.7);
    for(const x of d.frames){
      scaffoldArt(s,g,x);
      /* 掛在左柱上的手繪壁燈（原圖 163×244，掛勾在左上 (8,30)，燈火約在 (118,170)）加一圈柔光 */
      const k=.46,ax=x-86,ay=92,lx=ax+110*k,ly=ay+140*k;
      s.add.image(lx,ly,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffa648).setScale(3.4).setAlpha(.42).setDepth(1.72);
      if(has(s,"c1-lantern"))s.add.image(ax,ay,"c1-lantern").setOrigin(8/163,30/244).setScale(k).setTint(0xe8dccc).setDepth(1.74);
      if(has(s,"c1g-rubble"))s.add.image(x+130,F+5,"c1g-rubble").setOrigin(.5,1).setDisplaySize(150,40).setDepth(2.6).setTint(0xb8a890);
    }
    return {};
  }

  /* {type:"c1-theme",set,x} 這一區的主題陳設：只是佈景，擺在人和石台後面，看得出這裡在講什麼 */
  const carve=(s,x,y,text,size,color="#ffe2a0")=>s.add.text(x,y,text,{fontFamily:"ui-monospace,Menlo,Consolas,monospace",fontSize:size+"px",color,stroke:"#0b0816",strokeThickness:4,align:"center"}).setOrigin(.5).setDepth(2.46);
  const prop=(s,key,x,bottom,h,tint=0xaab0c8)=>{
    if(!has(s,key))return null;
    const im=s.add.image(x,bottom,key).setOrigin(.5,1).setDepth(2.42).setTint(tint);return im.setScale(h/im.height);
  };
  const rope=(s,x,bottom)=>{const g=s.add.graphics().setDepth(2.41);
    for(let y=0;y<bottom;y+=14){g.lineStyle(3,0x4b4a5c,1).strokeEllipse(x,y+7,y%28?5:9,15)}return g};
  const THEME={
    /* 疊石庭：大中小三塊刻字碑，字跟碑一起變小 */
    steles(s,x){
      for(const [dx,h,tag,size] of [[-88,206,"<h1>",28],[32,164,"<h2>",22],[124,124,"<h3>",17]]){
        const im=prop(s,"c1-stele",x+dx,GROUND_Y+3,h);if(im)carve(s,x+dx,GROUND_Y-h*.58,tag,size)}
    },
    /* 疊石庭：大木框裡裝著一格一格的石頭 */
    nest(s,x){
      const im=prop(s,"c1s-frame-wide",x,GROUND_Y+3,170);if(!im)return;
      im.setDisplaySize(330,176);carve(s,x,GROUND_Y-162,"<ul>",17);
      for(const dx of [-78,0,78]){prop(s,"c1s-stone-small",x+dx,GROUND_Y-30,62);carve(s,x+dx,GROUND_Y-62,"<li>",15)}
    },
    /* 懸門畫廊：成排的畫框，有的掛著畫，有的空著，底下都釘一張描述牌 */
    frames(s,x,d){
      for(const [i,key] of (d.pics||["f-frame-empty","f-pic-bridge","f-frame-empty"]).entries()){
        const cx=x+(i-1)*178,h=i===1?132:104,y=d.y??250;
        if(!prop(s,key,cx,y+h/2,h))continue;
        const card=prop(s,"f-card-blank",cx,y+h/2+50,38);
        if(card){card.setDisplaySize(146,38);carve(s,cx,y+h/2+31,i===1?'alt="石橋"':'alt=""',18,"#2a2030").setStroke("#efe4c8",2)}
      }
    },
    /* 石巨人之廳：還沒裝上去的頭、身、腳吊在鍊子上 */
    parts(s,x){
      for(const [dx,key,bottom,tag] of [[-150,"c1g-part-head",206,"<header>"],[0,"c1g-part-body",262,"<main>"],[150,"c1g-part-foot",318,"<footer>"]]){
        const im=prop(s,key,x+dx,bottom,92,0xb8b2ac);if(!im)continue;
        rope(s,x+dx-34,bottom-90);rope(s,x+dx+34,bottom-90);carve(s,x+dx,bottom+16,tag,17)}
    }
  };
  function themePart(room,d){THEME[d.set](room.s,d.x,d);return {}}

  for(const [type,part] of [["c1-theme",themePart],["c1-sign",signPart],["c1-tablet",tabletPart],["c1-mood",moodPart],["c1-collapse",collapsePart],
    ["c1-ribs",ribsPart],["c1-gallery",galleryPart],["c1-mirror",mirrorPart],["c1-stomp",stompPart],["c1-works",worksPart]])
    Castle.registerPart(type,part);
})();
