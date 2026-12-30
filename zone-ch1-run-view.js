"use strict";
/* v94 第 1 章跑圖房（zone-ch1-run.js）的場景零件：每間自己的光色、記得住的瞬間、刻圖石板、倒影與踏步落石。
   都用程式畫或沿用第 1 章現有的圖，沒有新素材。 */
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
    const s=room.s,codeW=200,showW=188,w=codeW+showW+34,y=d.y??GROUND_Y-320,left=Math.round(d.x-w/2);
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

  /* {type:"c1-ribs",ribs:[x],flames:[[x,y,腳底要多高]],say} 巨獸肋骨；爬得夠高，那一層的骨火就亮 */
  function ribsPart(room,d){
    const s=room.s,g=s.add.graphics().setDepth(1.7),V=Phaser.Math.Vector2;
    for(const x of d.ribs)for(const side of [-1,1]){
      const curve=new Phaser.Curves.QuadraticBezier(new V(x+side*34,44),new V(x+side*270,120),new V(x+side*(side<0?120:165),GROUND_Y-(side<0?70:20)));
      const pts=curve.getPoints(22);
      for(const [wide,color,alpha] of [[30,0x1a1008,.6],[20,0xd8c49a,.62],[5,0xfff2d2,.55]])for(let i=1;i<pts.length;i++){
        const k=1-i/pts.length*.86; /* 從脊椎那頭往尖端收細 */
        g.lineStyle(Math.max(1,wide*k),color,alpha).lineBetween(pts[i-1].x,pts[i-1].y,pts[i].x,pts[i].y);
      }
    }
    g.fillStyle(0x1a1008,.45).fillRect(-300,26,room.data.width+600,16); /* 脊椎 */
    for(let x=40;x<room.data.width;x+=38){g.fillStyle(0xd8c49a,.42).fillEllipse(x,34,30,18);g.fillTriangle(x-5,30,x+5,30,x,14)}
    const flames=d.flames.map(([x,y,need])=>{
      const stem=s.add.rectangle(x,y+14,10,18,0xd9c8a0,.9).setDepth(2.3);
      const glow=s.add.ellipse(x,y-4,58,70,0xff8a2a,.3).setBlendMode(Phaser.BlendModes.ADD).setDepth(2.32).setVisible(false);
      const fire=s.add.ellipse(x,y-4,16,30,0xffd36a,.95).setBlendMode(Phaser.BlendModes.ADD).setDepth(2.33).setVisible(false);
      return {x,y,need,stem,glow,fire,lit:false};
    });
    let all=false;
    return {get lit(){return flames.filter(f=>f.lit).length},
      update(){
        for(const f of flames){
          if(f.lit){if(!s.fxReduced){const k=1+Math.sin(s.time.now/90+f.x)*.12;f.fire.setScale(1/k,k);f.glow.setAlpha(.24+Math.sin(s.time.now/150+f.x)*.06)}continue}
          if(s.hero.x<f.x-430||s.hero.body.bottom>f.need+4||s.dead)continue;
          f.lit=true;f.glow.setVisible(true);f.fire.setVisible(true);s.fxSpark(f.x,f.y-6,1,0xffb04a,.8);playSfx("ui-click",{rate:.7});
        }
        if(!all&&flames.every(f=>f.lit)){all=true;s.fxShake(260,.003);room.say0(d.say)}
      }};
  }

  /* {type:"c1-gallery",frames:[x],wake,say} 紅幔與空畫框；走到中段，燈一盞盞亮起，照出每一框都是空的 */
  function galleryPart(room,d){
    const s=room.s,g=s.add.graphics().setDepth(1.7),W=room.data.width;
    g.fillStyle(0x3a0710,.92).fillRect(-300,0,W+600,34);
    for(let x=-300;x<W+300;x+=46)g.fillStyle(0x3a0710,.92).fillTriangle(x,33,x+46,33,x+23,54);
    for(let x=180;x<W;x+=520){ /* 垂幔：上寬、束帶處收腰、下擺散開 */
      const shape=(top,waist,low)=>[{x:x-top,y:34},{x:x+top,y:34},{x:x+waist,y:258},{x:x+low,y:GROUND_Y},{x:x-low,y:GROUND_Y},{x:x-waist,y:258}];
      g.fillStyle(0x2e050d,.96).fillPoints(shape(62,22,56),true);
      g.fillStyle(0x561020,.95).fillPoints(shape(44,15,40),true);
      g.fillStyle(0x6e1a28,.9).fillPoints(shape(20,6,20),true);
      for(const k of [-42,-22,0,22,42])g.lineStyle(3,0x1c0208,.75).lineBetween(x+k,34,x+k*.34,258).lineBetween(x+k*.34,258,x+k*.9,GROUND_Y);
      g.fillStyle(0xc9a227,.95).fillRoundedRect(x-25,252,50,10,4).fillCircle(x+22,270,6).fillTriangle(x+16,272,x+28,272,x+22,296);
    }
    const frames=d.frames.map(x=>{
      const y=206;
      const dark=s.add.rectangle(x,y,92,110,0x07050c,.96).setDepth(1.8);
      const im=has(s,"f-frame-empty")?s.add.image(x,y,"f-frame-empty").setDisplaySize(118,136).setDepth(1.82).setTint(0x8a7a68):
        s.add.rectangle(x,y,104,122).setStrokeStyle(8,0x8a6a22).setDepth(1.82);
      const light=s.add.triangle(x,y-14,0,150,74,0,148,150,0xffd9a0,.16).setBlendMode(Phaser.BlendModes.ADD).setDepth(1.9).setVisible(false);
      const lamp=s.add.ellipse(x,y-84,26,12,0x6a5220,1).setDepth(1.92);
      /* 框裡只剩一個人形的破洞 */
      const hole=s.add.graphics().setDepth(1.84).setVisible(false);
      hole.fillStyle(0x000000,.92).fillCircle(x,y-20,15).fillRoundedRect(x-21,y-4,42,50,14);
      hole.lineStyle(2,0xd8c8b0,.7).strokeCircle(x,y-20,15).strokeRoundedRect(x-21,y-4,42,50,14);
      return {x,dark,im,light,lamp,hole};
    });
    let woke=false,next=0,wait=0;
    return {get woke(){return woke},
      update(time,dt){
        if(paused(room))return;
        if(!woke&&!s.dead&&s.hero.x>d.wake){woke=true;s.fxShake(200,.002);room.say0(d.say)}
        if(!woke||next>=frames.length||(wait-=dt)>0)return;
        wait=150;const f=frames[next++];
        f.light.setVisible(true);f.hole.setVisible(true);f.lamp.setFillStyle(0xffe2a0,1);f.im.clearTint?.();playSfx("ui-click",{rate:.9+next*.06});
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
      const t=room.data.things.find(o=>o.id===id),off=t.off??RUN_SPIKE.off,cycle=off+(t.on??RUN_SPIKE.on);
      return {x1:t.x1,x2:t.x2,off,cycle,clock:(t.phase??0)*cycle,out:null,g:s.add.graphics().setDepth(8.7)};
    });
    const draw=o=>{
      o.g.clear();
      const n=Math.max(2,Math.floor((o.x2-o.x1)/18)),gap=(o.x2-o.x1)/n;
      o.g.fillStyle(o.out?0xe5654f:0x8ab4ff,o.out?.9:.35).fillRect(o.x1,F+4,o.x2-o.x1,3);
      if(!o.out)return;
      for(let i=0;i<n;i++){const x=o.x1+gap*(i+.5);o.g.fillStyle(0xdbeaff,.85).fillTriangle(x-8,F+7,x+8,F+7,x,F+36)}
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
      const ring=s.add.ellipse(0,F+2,86,18).setStrokeStyle(3,0xe5654f,.95).setDepth(6.91).setVisible(false);
      return {g,shadow,ring,y:0,v:0,live:false};
    };
    const rocks=[0,1,2].map(rock);
    let clock=d.period-1,stage="rest";
    const hide=()=>{for(const r of rocks){r.live=false;r.g.setVisible(false);r.shadow.setVisible(false);r.ring.setVisible(false)}};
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
            r.shadow.setPosition(at,F+2).setScale(1).setVisible(true);r.ring.setPosition(at,F+2).setVisible(true);r.g.setPosition(at,STOMP.top);
          });
          s.fxShake(220,.002);playSfx("land-hard",{rate:.55});
          if(body)s.tweens.add({targets:body,y:F-46,duration:STOMP.warn*900,ease:"Sine.out"});
        }else if(stage==="warn"){
          const k=Math.min(1,clock/STOMP.warn);
          for(const r of rocks){r.shadow.setScale(1+k*3.4,1+k*1.4);r.ring.setAlpha(.45+Math.abs(Math.sin(time/80))*.55)}
          if(clock<STOMP.warn)return;
          stage="fall";
          for(const r of rocks){r.live=true;r.y=STOMP.top;r.v=160;r.g.setVisible(true).setAngle(0)}
          if(body){s.tweens.killTweensOf(body);s.tweens.add({targets:body,y:F+14,duration:130,ease:"Quad.in"})}
          s.fxShake(420,.008);if(typeof zoneSfx==="function")zoneSfx("giant-stand",.7);
          if(body)for(const dx of [-150,150])s.fxDust(d.x+dx,F+4,2.2,.8);
        }else{
          let live=false;
          for(const r of rocks){
            if(!r.live)continue;
            r.v+=STOMP.gravity*sec;r.y+=r.v*sec;r.g.setPosition(r.g.x,r.y);r.g.angle+=sec*260;
            if(runTouch(s,r.g.x-28,r.g.x+28,r.y-26,r.y+20))hurt();
            if(r.y<F-14){live=true;continue}
            r.live=false;r.g.setVisible(false);r.shadow.setVisible(false);r.ring.setVisible(false);
            s.fxDust(r.g.x,F+2,1.4,.85);s.fxBurst(r.g.x,F-8,{n:8,speed:[40,170],grav:900,colors:[0x8a7460,0x5a4634,0xc2a888],blend:"NORMAL",ttl:[300,620],scale:1.2});
            if(Math.abs(s.hero.x-r.g.x)<640)playSfx("hit",{light:true});
          }
          if(!live){stage="rest";clock=0;hide()}
        }
      }};
  }

  /* {type:"c1-works",frames:[x]} 停工的工架、吊索、工燈與碎石堆 */
  function worksPart(room,d){
    const s=room.s,F=GROUND_Y,g=s.add.graphics().setDepth(1.7);
    for(const x of d.frames){
      for(const dx of [-92,92]){g.fillStyle(0x2a1a0c,.92).fillRect(x+dx-9,40,18,F-40);g.fillStyle(0x8a6436,.75).fillRect(x+dx-5,40,5,F-40)}
      for(const y of [70,210,350]){
        g.fillStyle(0x2a1a0c,.95).fillRect(x-118,y,236,16);g.fillStyle(0xb08850,.7).fillRect(x-118,y,236,4);
        g.lineStyle(5,0x2a1a0c,.85).lineBetween(x-90,y+14,x+90,y+138);
      }
      s.add.ellipse(x,108,150,120,0xffb45a,.16).setBlendMode(Phaser.BlendModes.ADD).setDepth(1.72);
      g.lineStyle(2,0x1c120a,1).lineBetween(x,86,x,104);g.fillStyle(0xffd98a,1).fillCircle(x,112,8);
      if(has(s,"c1g-rubble"))s.add.image(x+130,F+5,"c1g-rubble").setOrigin(.5,1).setDisplaySize(150,40).setDepth(2.6).setTint(0xb8a890);
    }
    return {};
  }

  for(const [type,part] of [["c1-sign",signPart],["c1-tablet",tabletPart],["c1-mood",moodPart],["c1-collapse",collapsePart],
    ["c1-ribs",ribsPart],["c1-gallery",galleryPart],["c1-mirror",mirrorPart],["c1-stomp",stompPart],["c1-works",worksPart]])
    Castle.registerPart(type,part);
})();
