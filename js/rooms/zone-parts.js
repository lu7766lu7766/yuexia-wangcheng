/* 房間機關零件表（ZONE_PARTS）：能力石座、門、守門人、木桶、橋、拉桿、寶箱、柵門、升降台…。加新零件＝在這張表（或自己的檔）多登記一項。 */
"use strict";

/* ===== 機關元件：build(房間, 資料) 回傳 {r 按上的範圍, use 按上, box＋act 可以敲, mark 頭上符號, update, solved, reset, demo}
   資料的 base＝這樣東西站在哪一層（預設地面）；按上與敲都要在同一層 ===== */
/* 圖沒載到也要看得見：有碰撞、要操作的東西用金邊木塊頂著，不能變成看不到的牆 */
function zoneStandIn(s,w,h){
  w=Math.round(w);h=Math.round(h);const key="z-cv-miss-"+w+"x"+h;
  if(!s.textures.exists(key)){
    const tex=s.textures.createCanvas(key,w,h),c=tex.getContext();
    c.fillStyle="#6b4a2c";c.fillRect(0,0,w,h);c.fillStyle="#8a6338";c.fillRect(0,0,w,Math.max(3,h*.12));
    c.strokeStyle="#2a1a0c";c.lineWidth=3;c.beginPath();c.moveTo(4,4);c.lineTo(w-4,h-4);c.moveTo(w-4,4);c.lineTo(4,h-4);c.stroke();
    c.strokeStyle="#ffdf8a";c.lineWidth=3;c.strokeRect(1.5,1.5,w-3,h-3);tex.refresh();
  }
  return key;
}
const zoneImg=(s,key,x,base,h,depth,w=h*.6)=>{const has=s.textures.exists(key),im=s.add.image(x,base,has?key:zoneStandIn(s,w,h)).setOrigin(.5,1).setDepth(depth);if(has)im.setScale(h/im.height);return im};
const ZONE_PARTS={
  spring:(room,d)=>springPart(room,d), /* v95 月光泉（spring.js） */
  /* v92 能力石座：ready 成立才升起，按上或攻擊拿取。已經有能力的人只看到暗掉的紋樣和一句場景提示 */
  pedestal(room,d){
    const s=room.s,x=d.x,B=d.base,info=ABILITY_INFO[d.key];
    const rune=s.add.graphics({x,y:B+2}).setDepth(3.1);
    rune.lineStyle(3,0x6c7398,.55).strokeEllipse(0,0,86,14).lineStyle(2,0x6c7398,.4).strokeEllipse(0,0,56,9);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;rune.fillStyle(0x8a93b8,.5).fillCircle(Math.cos(a)*35,Math.sin(a)*5.5,2.4)}
    const group=s.add.container(x,B).setDepth(6.2);
    const art=(name,w,h,y,draw)=>{ /* 進容器的圖：抓到圖就放進同一個位置換掉 */
      const key="ab92-"+name,place=k=>{const im=s.add.image(0,y,k).setOrigin(.5,1);im.setScale(Math.min(w/im.width,h/im.height));return im};
      if(s.textures.exists(key)){const im=place(key);group.add(im);return}
      const g=s.add.graphics();draw(g);group.add(g);
      s.loadSceneImage?.(key,ABILITY_ART+name+".webp").then(ok=>{if(!ok||room._disposed||s.quest!==room||!group.active)return;const at=group.getIndex(g),im=place(key);group.addAt(im,at);g.destroy()});
    };
    art("pedestal",76,56,6,g=>{
      g.fillStyle(0x3b4060,1).fillRect(-30,-30,60,36).fillStyle(0x565d86,1).fillRect(-36,-40,72,12).fillRect(-34,0,68,6);
      g.lineStyle(2,0xc9a227,.9).strokeRect(-36,-40,72,12).lineStyle(2,0x8a93b8,.7).strokeCircle(0,-13,9);
    });
    const item=s.add.container(0,-64);group.add(item);
    const itemArt=()=>{
      const key="ab92-"+info.item,place=()=>abilityItemArt(s,d.key,48);
      if(s.textures.exists(key)){item.add(place());return}
      item.add(abilityIcon(s,d.key));
      s.loadSceneImage?.(key,ABILITY_ART+info.item+".webp").then(ok=>{if(!ok||room._disposed||s.quest!==room||!item.active)return;item.removeAll(true);item.add(place())});
    };
    itemArt();
    const halo=s.add.image(x,B-64,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd76a).setScale(2.2).setAlpha(0).setDepth(6.15);
    const plate=room.plate(x,B-112,info.name+"的石座");
    let up=0,told=false,show=null,skip=null,unbind=null;
    const owned=()=>abilityHeld(d.key);
    const ready=()=>!d.ready||!!d.ready(room);
    const raised=()=>!owned()&&up>=1;
    const t={r:44,key:d.key,glowAt:[x,B-64],
      mark:()=>raised()?"new":"seen",
      use:null,
      update:(time,dt)=>{
        const want=!owned()&&ready();
        if(want&&up===0){playCue("prop-stamp",.7);s.fxDust(x,B+2,1.4,.7);room.say0(d.riseText||"地上的石座升起來了！")}
        up=want?Math.min(1,up+dt/500):0;
        group.setVisible(up>0&&!show);group.y=B+(1-up)*52;group.setAlpha(Math.min(1,up*1.4));
        plate.setVisible(up>=1&&!show);halo.setVisible(up>=1&&!show).setAlpha(.45+Math.sin(time/300)*.15);
        item.y=-66+Math.sin(time/380)*4;
        t.use=raised()&&!show?take:null;
        rune.setVisible(owned()||up<1);rune.setAlpha(owned()?.55:.9);
        if(!told&&owned()&&ready()&&!room.locked&&Math.abs(s.hero.x-x)<60&&Math.abs(s.hero.body.bottom-B)<14){
          told=true;const route=room.route&&!room.route.done&&room.route.def.key===d.key;
          if(route)room.say0(d.hint||"石座的紋樣暗著。"+ABILITY_KIND[room.route.def.kind].how(d.key));
        }
      },
      dispose:()=>unbind?.()
    };
    const finish=()=>{
      if(!show)return;const {phase,parts}=show;show=null;unbind?.();unbind=null;
      for(const o of parts){s.tweens.killTweensOf(o);o.destroy()}
      room.phase=phase==="puzzle"&&!room.puzzleOpen?"explore":phase;
      resetBattleInput();resetSceneKeys();room.say0(abilityTeach(d.key)+(d.teachMore||""));
    };
    const take=()=>{
      if(show||owned()||!ready()||room.phase==="scene")return;
      const fresh=abilityGive(d.key,"pedestal");
      t.use=null;if(!fresh)return;
      told=true; /* 剛拿到的人聽按鍵教學，不要接著被場景提示蓋掉 */
      if(ABILITY_INFO[d.key].form!=="人")s.loadFormArt?.(d.key); /* 先抓變身圖，教完馬上能用 */
      if(typeof updateSkillUI==="function")updateSkillUI();
      const phase=room.phase;room.phase="scene";room.halt();
      playCue("loot-get");room.impact(90);s.fxPillar(x,1.6);s.fxRing(x,B-64,0xffe694,1.8);
      let big;
      if(s.textures.exists("ab92-"+info.item))big=abilityItemArt(s,d.key,60).setPosition(x,B-66);
      else big=abilityIcon(s,d.key).setPosition(x,B-66).setScale(1.4);
      big.setDepth(13);
      const label=s.add.text(x,B-190,"取得「"+info.name+"」",{fontFamily:FLOAT_FONT,fontSize:"30px",fontStyle:"bold",color:"#ffe694",stroke:"#120a1c",strokeThickness:7}).setOrigin(.5).setDepth(13);
      s.tweens.add({targets:big,y:B-150,duration:800,ease:"Sine.Out"});
      show={phase,parts:[big,label]};
      /* 可跳過：按任何鍵或點畫面（拿取的那一下不算） */
      const skipNow=e=>{if(e.repeat)return;if(performance.now()-began<220)return;e.preventDefault();e.stopImmediatePropagation();finish()},began=performance.now();
      addEventListener("keydown",skipNow,true);addEventListener("pointerdown",skipNow,true);
      unbind=()=>{removeEventListener("keydown",skipNow,true);removeEventListener("pointerdown",skipNow,true)};
      room.later(1400,finish);
    };
    t.finish=finish;
    return t;
  },
  /* 門：按上進出。還沒開的路、還沒解開的門、還沒打開的捷徑都顯示鎖頭 */
  door(room,d){
    if(d.when&&!d.when())return {}; /* 這扇門要過了某個進度才出現 */
    /* v84 改成走過邊緣換房的門不畫門框（路口的指路牌由 buildOpenWalls 畫） */
    if(typeof Castle!=="undefined"&&Castle.isEdgeReplacedDoor(room.key,d.id))return {};
    const s=room.s,B=d.base,known=d.to===null||d.to==="rest"||Object.hasOwn(ZONES.rooms,d.to);
    const spring=d.to==="rest"||!!ZONES.rooms[d.to]?.restBack; /* 通往月光泉的門 */
    const toZone=d.to&&d.to!=="rest"&&typeof Castle!=="undefined"?Castle.zoneOf(d.to):null;
    const gateWhy=()=>toZone?Castle.gateStatus(toZone).reason:"";
    const why=()=>!known?"這條路還沒開，晚一點再來。":gateWhy()||(d.need&&!room.opened(d.need)?d.needMsg||"機關還沒解開，過不去。":d.ready&&!d.ready(room)?d.readyMsg||d.needMsg||"機關還沒解開，過不去。":d.short&&!zoneWorld(room.zoneId).short.includes(d.short)?"這扇門要從另一邊打開。":room.routeBlock(d)); /* v92 最後才看能力動作做了沒 */
    softShadow(s,d.x,B+5,132,16,.6);
    const tall=d.tex&&d.h||190,im=zoneImg(s,d.tex||"door",d.x,B+8,tall,3.4); /* tex／h：分區自己的拱門 */
    if(spring){im.setTint(0xb9dcff); /* 跟長廊的歇腳間同一個藍色，門後再透一點月光，遠遠就認得出來 */
      s.add.image(d.x,B-96,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x6fb8ff).setScale(3.4,5.4).setAlpha(.62).setDepth(3.6)}
    if(!known){im.setTint(0x5a6284);for(const [y,a] of [[B-128,7],[B-68,-6]])zonePlank(s,d.x,y,a)} /* 木條封住 */
    if(d.icon)room.emblem(d.x,B-236,d.icon,known);
    /* 高處的門上方是提示框：名牌改寫在平台下面 */
    const plate=room.plate(d.x,B<320?B+34:B-tall-14,d.label+(known?"":"（還沒開）"));
    /* 機關沒解開，或石門還擋在前面：門牌先收起來，不然會浮在牆上 */
    const blocked=()=>!!d.need&&!room.opened(d.need)||room.things.some(o=>o.type==="stone"&&!o.open&&Math.abs(o.x-d.x)<150);
    return {r:66,update:()=>plate.setVisible(!blocked()),
      mark:()=>why()?"shut":d.to&&ZONES.rooms[d.to]&&!zoneWorld(toZone||room.zoneId).seen.includes(d.to)?"new":"seen",
      use:()=>{
        const no=why();if(no){room.say0(no);return}
        if(d.to===null){leaveQuest({hp:s.hp,mana:s.mana});return}
        if(d.to==="rest"){enterRest(undefined,{zone:room.key,at:d.id});return}
        if(ZONES.rooms[d.to]?.restBack){enterRest(undefined,ZONES.rooms[d.to].restBack);return}
        room.go(d.to,d.at);
      }};
  },
  /* 守門人：隨時可以主動問提示 */
  keeper(room,d){
    const s=room.s,im=zoneImg(s,"z-keeper",d.x,d.base+5,160,8.4);
    s.add.ellipse(d.x,d.base+6,74,12,0x000000,.42).setDepth(3);
    room.plate(d.x,d.base-178,"老守門人");
    let talked=false,egg=false;
    return {r:66,im,
      mark:()=>!talked&&room.puzzleOpen?"new":"seen",
      use:()=>{
        if(!egg&&s.form==="狼"){egg=true;room.say("老守門人","assets/hd72/face-keeper.webp",[STORY.eggs.wolf]);return} /* v94 彩蛋：變狼找守門人 */
        talked=true;room.askKeeper()},
      update:()=>im.setFlipX(s.hero.x>d.x)};
  },
  /* 石槽上的木桶：敲或按上，沿虛線飛去砸拉桿；1.5 秒後補一個 */
  barrel(room,d){
    const s=room.s,to=room.data.things.find(t=>t.id===d.target);
    const B=d.base,from={x:d.x+4,y:B-60},end={x:to.x-12,y:B-72},H=292; /* H＝弧線比兩端高出多少 */
    const at=p=>({x:Phaser.Math.Linear(from.x,end.x,p),y:Phaser.Math.Linear(from.y,end.y,p)-4*H*p*(1-p)});
    s.add.ellipse(d.x,B+5,120,12,0x000000,.4).setDepth(3);
    zoneImg(s,"z-chute",d.x,B+5,60,6.4,110);
    const im=zoneImg(s,"z-barrel",d.x-6,B-28,66,6.6,56); /* 底部坐進石槽的凹口 */
    const line=s.add.graphics().setDepth(5.8);
    const t={r:66,box:{left:d.x-44,right:d.x+44,top:B-106,bottom:B-4},y:B-60,glowAt:[d.x-6,B-60],flying:false,
      mark:()=>room.puzzleOpen&&!t.flying?"new":"seen", /* 木桶飛出去、還沒補上時按了沒用 */
      use:()=>room.trigger(t),
      act:()=>{
        if(t.flying)return;t.flying=true;im.setVisible(false);
        room.tried(to.flag);playSfx("hit",{light:true});playSfx("dash");s.fxDust(d.x,B-30,.9,.5);
        fly(1,900,()=>{s.fxBurst(end.x,end.y,{n:16,speed:[70,260],grav:620,colors:[0x8a5a2c,0xc98a45,0x4a2f18],blend:"NORMAL",ttl:[320,720],scale:1.3});
          playSfx("hit",{crash:true});s.fxShake(160,.005);room.things.find(o=>o.id===d.target)?.act?.("barrel")});
        room.later(1500,()=>{t.flying=false;im.setVisible(true).setAlpha(0);s.tweens.add({targets:im,alpha:1,duration:220});s.fxRing(im.x,im.y-30,0xffe2a0,.8)});
      },
      demo:()=>{if(!t.flying)fly(.5,1300)},
      update:()=>{ /* 虛線弧：讓人一眼看出木桶會飛去哪裡 */
        line.clear();if(!room.puzzleOpen)return;
        const off=(s.time.now/900)%1/22;
        for(let i=1;i<22;i++){const p=at(i/22+off);if(i<21)line.fillStyle(0x120a1c,.55).fillCircle(p.x,p.y,5).fillStyle(0xffe694,.8).fillCircle(p.x,p.y,3)}
      }};
    function fly(alpha,ms,done){
      const ball=zoneImg(s,"z-barrel",from.x,from.y,60,11).setOrigin(.5,.5).setAlpha(alpha);
      s.tweens.addCounter({from:0,to:1,duration:ms,onUpdate:tw=>{const k=tw.getValue(),p=at(k);ball.setPosition(p.x,p.y).setAngle(k*660)},onComplete:()=>{ball.destroy();done?.()}});
    }
    return t;
  },
  /* 吊橋：吊在缺口上方，拉桿一拉放下來才有地面；放下前缺口中間有強風，飛過去、衝過去都會被吹回來 */
  bridge(room,d){
    const s=room.s,up=GROUND_Y-262,w=d.to-d.from+44,cx=(d.from+d.to)/2,top=up-86;
    const wheel=s.add.graphics().setDepth(6.2); /* 銅滑輪蓋住鐵鍊的起點 */
    for(const x of [d.from-16,d.to+16]){
      stonePillar(s,x,top,22).setDepth(3.3);stoneSlab(s,x-22,top-14,44,14).setDepth(3.4);
      wheel.fillStyle(0x3a2a10,1).fillCircle(x,top+10,13).fillStyle(0xc9a227,1).fillCircle(x,top+10,10).fillStyle(0x6a4416,1).fillCircle(x,top+10,4);
      wheel.lineStyle(2,0xffe9a8,.8).beginPath().arc(x,top+10,8,Math.PI,Math.PI*1.5).strokePath();
    }
    const chains=[d.from-16,d.to+16].map(x=>s.textures.exists("z-bridge-chain")?s.add.tileSprite(x,top+10,12,10,"z-bridge-chain").setOrigin(.5,0).setDepth(6.1).setTileScale(.42,.42):null);
    const deck=s.add.image(cx,up,s.textures.exists("z-bridge")?"z-bridge":"__WHITE").setOrigin(.5,.2).setDisplaySize(w,44).setDepth(6);
    const place=y=>{deck.y=y;for(const c of chains)c?.setSize(12,Math.max(4,y-top-10))};
    const t={down:false,
      solved:(flag,now)=>{
        if(flag!==d.flag)return;
        const land=()=>{if(t.down)return;t.down=true;place(GROUND_Y);room.addFloor(d.from,d.to)};
        if(now){land();return}
        playCue("door");
        s.tweens.addCounter({from:up,to:GROUND_Y,duration:950,ease:"Quad.In",onUpdate:tw=>place(tw.getValue()),onComplete:()=>{
          land();playSfx("hit",{crash:true});s.fxShake(240,.007);for(let x=d.from;x<=d.to;x+=75)s.fxDust(x,GROUND_Y+2,1.2,.7)}});
      }};
    place(up);
    room.walls.push({x:cx,half:4,solid:false,gap:true,on:()=>!t.down});
    return t;
  },
  /* 拉桿：唯一可以用遠程打中的機關 */
  lever(room,d){
    const s=room.s;
    const B=d.base;softShadow(s,d.x,B+3,100,16,.7);zonePlinth(s,d.x,B+2,72,32,5.9);
    const im=zoneImg(s,"z-lever-off",d.x,B-22,88,6.3);
    const t={r:56,remote:true,box:{left:d.x-30,right:d.x+30,top:B-112,bottom:B-4},y:B-64,glowAt:[d.x,B-66],
      mark:()=>room.done(d.flag)?"seen":"new",
      use:()=>room.trigger(t),
      act:()=>{if(room.done(d.flag))return;playCue("gear-equip",.7);s.fxSpark(d.x,B-84,1.3,0xffe27a);room.solve(d.flag)},
      solved:flag=>{if(flag===d.flag&&s.textures.exists("z-lever-on"))im.setTexture("z-lever-on").setScale(88/im.height)}};
    return t;
  },
  /* 石門：從地面封到天花板，衝刺、狼衝、擊退、遠程都過不去；旗標完成才打開 */
  stone(room,d){
    const s=room.s,im=s.textures.exists("z-door-stone")?s.add.image(d.x,GROUND_Y+6,"z-door-stone").setOrigin(.5,1).setDisplaySize(104,GROUND_Y+12).setDepth(6.5)
      :s.add.rectangle(d.x,GROUND_Y+6,88,GROUND_Y+12,0x3b4060).setOrigin(.5,1).setDepth(6.5);
    const t={open:false,solved:(flag,now)=>{
      if(flag!==d.flag)return;
      if(now){t.open=true;im.setVisible(false);return}
      playCue("door");s.fxShake(420,.004);
      s.tweens.add({targets:im,y:-12,duration:900,ease:"Quad.InOut",onComplete:()=>{t.open=true;im.setVisible(false);s.fxDust(d.x,GROUND_Y+2,1.6,.7)}});
    }};
    room.walls.push({x:d.x,half:44,solid:true,art:im,on:()=>!(t.open&&room.done(d.flag))});
    return t;
  },
  /* 通用開關（閥門、鏡子、鐘…先用程式畫）：敲或按上換下一個狀態 */
  switch(room,d){
    const s=room.s,y=d.y??d.base-60,g=s.add.graphics().setDepth(6.4);
    if(d.label)room.plate(d.x,y-58,d.label);
    const draw=()=>{g.clear();g.fillStyle(0x2a3052,1).fillRect(d.x-6,y,12,d.base-y);g.fillStyle(0x6f7aa8,1).fillCircle(d.x,y,26);
      const a=t.state*Math.PI*2/(d.states||2)-Math.PI/2;g.lineStyle(7,0xffd76a,1).lineBetween(d.x,y,d.x+Math.cos(a)*26,y+Math.sin(a)*26)};
    const t={r:66,y,state:0,count:0,box:{left:d.x-30,right:d.x+30,top:y-30,bottom:y+30},glowAt:[d.x,y],
      mark:()=>"seen",use:()=>room.trigger(t),
      act:()=>{t.state=(t.state+1)%(d.states||2);t.count++;draw();playSfx("hit",{light:true});s.fxSpark(d.x,y,.9,0xffe27a);d.onChange?.(room,t.state)},
      dirty:()=>t.state!==0,
      reset:()=>{t.state=0;draw();d.onChange?.(room,0)}};
    draw();return t;
  },
  /* 寶箱：只能按上。tex＝這一區自己的寶箱圖（主幹用 t-，不另外載城門的） */
  chest(room,d){
    const s=room.s,SHUT=(d.tex||"z-")+"chest-shut",OPEN=(d.tex||"z-")+"chest-open",open=()=>zoneWorld(room.zoneId).chests.includes(d.id),base=d.base;
    const im=zoneImg(s,open()?OPEN:SHUT,d.x,base+4,66,6.4,72);
    return {r:56,
      mark:()=>open()?"seen":room.routeBlock(d)?"shut":"new",
      use:()=>{
        if(open()){room.say0("寶箱已經空了。");return}
        const no=room.routeBlock(d);if(no){room.say0(no);return} /* v92 壁龕裡的寶箱：先做出能力動作 */
        zoneWorld(room.zoneId).chests.push(d.id);if(s.textures.exists(OPEN))im.setTexture(OPEN).setScale(66/im.height);
        playCue("loot-get");if(typeof zoneSfx==="function")zoneSfx("chest-open");s.fxRing(d.x,base-40,0xffd98a,1.6);s.fxPillar(d.x,.8);
        s.heal(Math.round(s.maxhp*.3),false);grantMoonShards(1,"寶箱",false);save(true);
        s.floatText(d.x,base-90,"月光碎片 +1","#ffe694",24,false,"rgba(10,12,28,.88)");s.drawHud();
      }};
  },
  /* 舊電報機：線路斷了，按了沒反應 */
  telegraph(room,d){
    const s=room.s;
    const B=d.base;softShadow(s,d.x,B+4,124,18,.7);
    for(const x of [d.x-30,d.x+30])stonePillarStub(s,x,B-36,40).setDepth(5.9);
    stoneSlab(s,d.x-48,B-48,96,14).setDepth(6);
    zoneImg(s,"z-telegraph",d.x,B-44,58,6.2,80);
    room.plate(d.x,B-128,"舊電報機");
    let tried=false,next=0;
    /* 打贏石像以後線路接通：叮叮響到去收回信為止 */
    const ringing=()=>S.lit.includes(ZONES.stage)&&!room.done("reply");
    return {r:60,mark:()=>ringing()?"new":tried?"seen":"new",
      use:()=>{tried=true;
        if(S.lit.includes(ZONES.stage)){
          if(!room.done("reply")){zoneWorld(room.zoneId).solved.push("reply");save(true)}
          playCue("prop-bell",1.5);s.fxRing(d.x,B-70,0xffe694,1.2);
          room.say("舊電報機",ZONE_ART+"telegraph.webp",["（叮、叮叮！）線路接通了。","回信上寫著：「外哨恢復聯絡。謝謝你，把路接回來了。」"]);return;
        }
        playSfx("hit",{light:true});room.say("舊電報機",ZONE_ART+"telegraph.webp",["（喀、喀……）按下去一點反應也沒有。","線路斷了。要把話傳到遠方，得先把路接回去。"])},
      update:time=>{if(!ringing()||QuestUi.open||time<next)return;next=time+2600;playCue("prop-bell",1.9);s.fxRing(d.x,B-70,0xffe694,.9);
        s.floatText(d.x,B-150,"叮叮！","#ffe694",22,false,"rgba(10,12,28,.88)")}};
  },
  /* 城門與三道鎖：拿到哪把鑰匙，哪一道鎖就亮；三把到齊播一次開門 */
  gate(room,d){
    const s=room.s,B=d.base,im=zoneImg(s,"z-gate",d.x,B+6,392,3);
    softShadow(s,d.x,B+5,330,22,.55);
    const opened=()=>room.done("gate")||room.q.pass||S.lit.includes(ZONES.stage); /* 舊存檔：答對待戰或已經點亮的，城門是開的 */
    const locks=ZONE_KEYS.map(([k],i)=>zoneImg(s,"z-lock-"+k,d.x+(i-1)*66,B-162,78,3.2)); /* 掛在人頭頂上，站在門前不擋鎖 */
    const show=()=>{const keys=zoneWorld(room.zoneId).keys,o=opened();
      locks.forEach((l,i)=>{const k=ZONE_KEYS[i][0],tex="z-lock-"+k+(keys.includes(k)?"-open":"");if(s.textures.exists(tex))l.setTexture(tex).setScale(78/l.height);l.setVisible(!o&&s.textures.exists(tex))});
      im.setTint(o?0xffe9c0:0x9aa2d8)};
    show();room.plate(d.x,B-274,"城門");
    /* v92 門上的獸印：要先做完指定的能力動作才亮（用不到的時候收起來） */
    const seal=d.needRoute?s.add.graphics({x:d.x,y:B-236}).setDepth(3.25):null;
    let sealState="";
    const drawSeal=()=>{
      if(!seal)return;const id=room.needOf(d),lit=!!id&&room.routeDone(id),state=id?lit?"lit":"dim":"";
      if(state===sealState)return;
      const fresh=sealState==="dim"&&state==="lit";sealState=state;seal.clear();if(!state)return;
      seal.fillStyle(0x0d1230,.94).fillCircle(0,0,27);seal.lineStyle(3.5,lit?0xffe694:0x6c7398,1).strokeCircle(0,0,27);
      seal.fillStyle(lit?0xffe694:0x565d86,1).fillEllipse(0,7,22,17);for(const [x,y] of [[-14,-6],[-5,-14],[5,-14],[14,-6]])seal.fillCircle(x,y,5);
      if(fresh){playCue("quiz-ok",1.3);s.fxRing(d.x,B-236,0xffe694,1.5)}
    };
    drawSeal();
    return {r:100,opened,update:drawSeal,
      mark:()=>opened()&&ZONES.rooms[room.words(d.to)]&&!room.routeBlock(d)?"new":"shut",
      use:()=>{
        if(opened()){const to=room.words(d.to),no=room.routeBlock(d);if(no){playCue("door-locked");room.say0(no)}else if(ZONES.rooms[to])room.go(to,d.at);else room.say0("城門後面的守衛廳還沒開。");return}
        const have=zoneWorld(room.zoneId).keys,miss=ZONE_KEYS.filter(([k])=>!have.includes(k)).map(([,n])=>n);
        playCue("door-locked");room.say0(miss.length?"城門上有三道鎖，還差「"+miss.join("」「")+"」的鑰匙。":"三道鎖都解開了！");
      },
      keys:show,
      open:()=>{ /* 鏡頭先帶到城門，三道鎖依序亮起、碎掉，城門打開 */
        if(opened())return;room.phase="scene";room.halt();
        const cam=s.cameras.main;cam.stopFollow();cam.pan(d.x,270,450,"Sine.easeInOut");
        locks.forEach((l,i)=>room.later(500+i*420,()=>{playCue("shield-break",1+i*.12);s.fxRing(l.x,l.y-38,0xffe694,1.3);s.tweens.add({targets:l,alpha:0,y:l.y+60,angle:14,delay:260,duration:420})}));
        room.later(2100,()=>{playCue("stage-clear");s.fxShake(420,.006);s.fxPillar(d.x,2);room.solve("gate");show()});
        room.later(2900,()=>{cam.pan(s.hero.x,270,350,"Sine.easeInOut",true);room.later(360,()=>{cam.startFollow(s.hero,false,.08,.08);room.phase="explore";room.tip();
          resetBattleInput();resetSceneKeys()})}); /* 演出中一直按著的方向鍵、按上作廢：放開再按才算，免得一解鎖就走進旁邊的門 */
      },
      solved:flag=>{if(flag==="gate")show()}};
  },
  /* 會載人的平台：只上下移動（之後浮箱也用）。高度寫在 ledge.top，衝刺、狼、落地判定讀同一份。
     home＝平常停在哪一頭（"low" 預設／"high"）；start(秒) 開到另一頭，倒數完自己回家（秒＝null 不倒數；省略用 d.secs，預設 12）。
     meet＋pause＝經過這個高度時停幾秒（兩台交會換乘用）；t.left 是剩下的秒數。cycle＝兩頭來回，pause 是到頭停幾秒（預設 1） */
  lift(room,d){
    const s=room.s,home=d.home==="high"?d.high:d.low,away=home===d.low?d.high:d.low,ledge={x1:d.x1,x2:d.x2,top:home,lift:true},w=d.x2-d.x1;
    let im;
    if(s.textures.exists("z-lift"))im=s.add.image(d.x1+w/2,home,"z-lift").setOrigin(.5,.06).setDisplaySize(w,32).setDepth(6.2);
    else{im=s.add.graphics().setDepth(6.2);
      im.fillStyle(0x0b0e24,1).fillRect(0,0,w,18);im.fillStyle(0x6c7398,1).fillRect(2,0,w-4,12);im.fillStyle(0xeaf3ff,1).fillRect(2,0,w-4,3);im.fillStyle(0xc9a227,1).fillRect(10,11,w-20,3);
      im.setPosition(d.x1,home)}
    /* 兩條吊鏈：一看就知道這塊會上下動 */
    const chains=s.textures.exists("z-bridge-chain")?[d.x1+12,d.x2-12].map(x=>s.add.tileSprite(x,-10,10,home+10,"z-bridge-chain").setOrigin(.5,0).setDepth(2.6).setTileScale(.35,.35).setAlpha(.85)):[];
    s.ledges.push(ledge);
    const t={ledge,target:home,wait:0,left:null,total:null,locked:null,expired:0,high:d.high,low:d.low,
      solved:(flag,now)=>{if(now&&flag===room.data.solve&&d.answer!==undefined){t.lock(d.answer);ledge.top=d.answer}
        if(flag===d.lockFlag){t.lock(d.high);if(now)ledge.top=d.high}}, /* lockFlag＝中途扣住平台的旗標 */
      go:top=>{if(t.locked===null){t.target=top;t.left=null}},
      start:(secs=d.secs===undefined?12:d.secs)=>{if(t.locked===null){if(ledge.top===home)t.wait=d.delay||0;t.target=away;t.left=t.total=secs}}, /* delay＝敲完先停一下，讓人走上去 */
      reset:()=>{if(t.locked===null){t.target=home;t.left=null;t.wait=0}},
      dirty:()=>t.locked===null&&!d.cycle&&(t.target!==home||t.wait>0),
      /* 鎖住：不再倒數。call＝站到正下方，平台會下來接人再送回去 */
      lock:top=>{t.locked=top;t.target=top;t.left=null;t.wait=0},
      step:dt=>{
        if(t.locked!==null&&d.call){const h=s.hero,b=h.body;
          if(room.rider===t)t.target=t.locked;
          else t.target=Math.abs(b.bottom-GROUND_Y)<4&&h.x>d.x1&&h.x<d.x2?d.low:t.locked}
        if(t.left!==null&&(!d.hold||ledge.top===t.target)&&(t.left-=dt)<=0){t.left=null;t.target=home;t.expired++} /* hold＝到頂才開始倒數 */
        if(t.wait>0){t.wait-=dt;return}
        const from=ledge.top,gap=t.target-from,max=(d.speed||90)*dt;
        let top=Math.abs(gap)<=max?t.target:from+Math.sign(gap)*max;
        if(d.pause&&d.meet!==undefined&&from!==d.meet&&(from-d.meet)*(top-d.meet)<=0){top=d.meet;t.wait=d.pause}
        ledge.top=top;
        if(d.cycle&&top===t.target){t.wait=d.pause??1;t.target=top===d.high?d.low:d.high}
      },
      update:()=>{im.y=ledge.top;for(const c of chains)c.setSize(10,Math.max(4,ledge.top+10))}};
    room.lifts.push(t);
    return t;
  }
};
