"use strict";
/* v94 第 1 章兩個「課堂重點」做成玩得到的機關（房間接在 zone-ch1-run.js 後面）：
   疊石庭・肋骨長階起點：公告石碑少了結尾，後面的字全變成標題那麼大，把路堵死；把對的那塊石頭敲回凹槽才縮回去。
   懸門畫廊・倒影展廳右端：兩扇長得一樣的門，一扇把眼前整面換掉，另一扇在旁邊多開一扇，寶箱靠這個差別拿。
   圖全部沿用第 1 章現有的石頭、拱門、鑰匙與寶箱；標籤只刻在機關物件上。 */
(()=>{
  if(typeof Castle==="undefined"||typeof ZONES==="undefined"||!ZONES.rooms["stack-r2"]||!ZONES.rooms["frames-r2"])return;
  const F=GROUND_Y,MONO="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
  const has=(s,k)=>s.textures.exists(k);
  /* 刻在石頭或門牌上的字 */
  const carve=(s,x,y,text,opt={})=>s.add.text(x,y,text,{fontFamily:opt.mono?MONO:FLOAT_FONT,fontSize:(opt.size||16)+"px",fontStyle:"bold",
    color:opt.color||"#ffe8a3",stroke:opt.stroke||"#120a1c",strokeThickness:opt.thick??3,align:"center",lineSpacing:2,
    backgroundColor:opt.bg,padding:opt.bg?{left:7,right:7,top:4,bottom:3}:{left:0,right:0,top:2,bottom:2}}).setOrigin(.5).setDepth(opt.depth??6.3).setResolution(2);
  const hitBox=(x,w,h)=>({left:x-w/2,right:x+w/2,top:F-h,bottom:F-4});

  /* ================= 一、少了結尾的公告石碑 ================= */
  const TITLE_END="</h1>";
  /* 後面被「變大」的三句話：原本只是一般的小字 */
  const LINES=["亥時關門","請走側門","不點明火"];
  const WRONG={
    "<h1>":"這塊和石碑開頭一模一樣，少了那一槓，收不住。敲石碑打下來。",
    "</p>":"這塊有一槓，可是字母跟石碑開頭對不上。敲石碑打下來。"
  };

  /* {type:"c1-title",x,flag,wall:[左,右]} 石碑、凹槽、後面那三根大石柱與牆 */
  function titlePart(room,d){
    const s=room.s,x=d.x,[w0,w1]=d.wall,mid=(w0+w1)/2,cw=(w1-w0)/LINES.length;
    const done=()=>room.done(d.flag);
    /* 石碑本體 */
    const art=has(s,"c1-stele"),hy=art?F-70:F-44; /* 凹槽中心 */
    if(art){
      s.add.ellipse(x,F+2,196,14,0x000000,.4).setDepth(5.3);
      s.add.image(x,F+3,"c1-stele").setOrigin(.5,1).setDisplaySize(190,243).setDepth(5.4);
      carve(s,x,F-179,"<h1>",{mono:true,size:19});
      carve(s,x,F-133,"城門公告",{size:25,color:"#fff4d6",thick:5});
    }else{
      const g=s.add.graphics().setDepth(5.4);
      g.fillStyle(0x05040c,.45).fillRoundedRect(x-70,F-188,150,188,{tl:44,tr:44,bl:4,br:4});
      g.fillStyle(0x5a5f86,1).fillRoundedRect(x-75,F-192,150,192,{tl:44,tr:44,bl:4,br:4});
      g.lineStyle(3,0xb9c0ea,.8).strokeRoundedRect(x-75,F-192,150,192,{tl:44,tr:44,bl:4,br:4});
      g.fillStyle(0x23253f,.95).fillRoundedRect(x-64,F-176,128,104,8);
      carve(s,x,F-153,"<h1>",{mono:true,size:19});
      carve(s,x,F-108,"城門公告",{size:27,color:"#fff4d6",thick:5});
    }
    const hole=s.add.graphics().setDepth(5.5);
    const socketText=carve(s,x,hy,"",{mono:true,size:19,depth:6.3});
    const drawHole=full=>{
      hole.clear();
      if(art){if(full)hole.fillStyle(0x6a6458,1).fillRect(x-46,hy-20,92,40).lineStyle(2,0xffd76a,1).strokeRect(x-46,hy-20,92,40);return}
      hole.fillStyle(0x0b0c18,.9).fillRoundedRect(x-46,F-64,92,40,6);
      hole.lineStyle(2,full?0xffd76a:0x8a90b8,1);
      if(full){hole.strokeRoundedRect(x-46,F-64,92,40,6);return}
      for(let px=x-46;px<x+40;px+=16){hole.lineBetween(px,F-64,px+9,F-64);hole.lineBetween(px,F-24,px+9,F-24)}
      hole.lineBetween(x-46,F-64,x-46,F-24).lineBetween(x+46,F-64,x+46,F-24);
    };
    drawHole(false);

    /* 被變大的三根石柱：一根一句話。石頭疊到天花板，大字擠在下面三分之二（上緣有提示列、目標文字與小地圖） */
    const rows=LINES[0].length,sh=F/rows,stoneKey=has(s,"c1-pillar")?"c1-pillar":"c1s-stone-mid";
    const group=s.add.container(0,0).setDepth(5.7);
    const pillars=LINES.map((line,i)=>{
      const cx=w0+cw*(i+.5);
      const list=Array.from({length:rows},(_,j)=>has(s,stoneKey)?s.add.image(cx,sh*(j+.5),stoneKey).setDisplaySize(cw+4,sh+4):
        s.add.rectangle(cx,sh*(j+.5),cw,sh,0x565c84).setStrokeStyle(3,0x1d1830));
      group.add(list);
      return list;
    });
    [...LINES].forEach((line,i)=>[...line].forEach((ch,j)=>{
      const word=carve(s,w0+cw*(i+.5),160+j*82,ch,{size:58,color:"#fff0c4",thick:8,depth:0});
      group.add(word);pillars[i].push(word);
    }));
    /* 縮回去以後的樣子：三行一般大小的小字牌，靠在牆上、不擋路 */
    const plaques=LINES.map((line,i)=>carve(s,mid,F-226+i*36,line,{size:17,color:"#2b2438",stroke:"#efe3c2",thick:0,bg:"#efe3c2",depth:2.62}).setVisible(false));
    const note=carve(s,mid,F-262,"</h1>",{mono:true,size:14,depth:2.62}).setVisible(false);

    let socket=null,open=false,pending=[],busy=false;
    const flat=()=>{
      open=true;busy=false;group.setVisible(false);
      for(const p of plaques)p.setVisible(true).setScale(1).setAlpha(1);
      note.setVisible(true);drawHole(true);socketText.setText(TITLE_END);
    };
    const shake=()=>{
      if(open)return;
      s.tweens.killTweensOf(group);group.x=0;
      s.tweens.add({targets:group,x:5,duration:40,yoyo:true,repeat:3,onComplete:()=>group.x=0});
    };
    room.walls.push({x:mid,half:(w1-w0)/2,solid:true,shake,art:{o:group,top:0,bottom:F},on:()=>!open,
      msg:()=>s.hero.x<mid?"字全變得好大，把路塞死了。石碑好像沒寫完。":"大石塊堵住這一頭。石碑在另一邊：從倒塔那邊的缺口繞回去。"});

    /* 對的那塊進了凹槽：石柱一根接一根縮回小字牌 */
    const shrink=()=>{
      if(s.fxReduced){flat();return}
      busy=true;
      pillars.forEach((list,i)=>room.later(260+i*430,()=>{
        const to=F-226+i*36;
        list.forEach((o,k)=>s.tweens.add({targets:o,x:mid,y:to,scaleX:o.scaleX*.22,scaleY:o.scaleY*.18,alpha:0,duration:380,delay:(rows-1-k%rows)*40,ease:"Quad.in"}));
        room.later(470,()=>{
          plaques[i].setVisible(true).setScale(1.5).setAlpha(0);
          s.tweens.add({targets:plaques[i],scale:1,alpha:1,duration:220,ease:"Back.out"});
          zoneSfx("stone-put-sm");s.fxShake(150,.004);
          s.fxDust(w0+cw*(i+.3),F,1.4,.85);s.fxDust(w0+cw*(i+.8),F,1.2,.7);
          if(i===LINES.length-1)room.later(260,()=>{flat();room.say0("字都縮回原本的大小，路通了。")});
        });
      }));
    };
    const settle=block=>{
      socket=block;block.home(false);drawHole(true);socketText.setText(block.text);
      zoneSfx("stone-put-lg");s.fxShake(160,.004);s.fxDust(x,hy+18,1.1,.8);
      if(block.text===TITLE_END){
        socket=null;room.solve(d.flag); /* 先記下來：中途離開也算解開 */
        note.setVisible(false);room.impact(170);s.fxRing(x,hy,0xffd76a,1.8);zoneSfx("slab-grow");
        room.say0("收住了！後面的字開始縮回原本的大小。");
        shrink();
      }else{
        busy=false;shake();playCue("quiz-wrong",.7);room.say0(WRONG[block.text]);
      }
    };
    const fly=block=>{
      busy=true;block.fly(x,hy,()=>settle(block));
    };
    const eject=()=>{
      const block=socket;socket=null;busy=true;
      drawHole(false);socketText.setText("");
      zoneSfx("stone-pick");
      block.back(x,hy,()=>busy=false);
    };
    const part={r:56,y:F-90,glowAt:[x,F-110],box:hitBox(x,130,180),
      get socket(){return socket?.text??null},get open(){return open},
      mark:()=>done()?"seen":socket?"new":"seen",
      use:()=>room.trigger(part),
      /* 同一下揮擊可能碰到兩樣：下一格只挑離主角最近的那一樣 */
      offer(item){if(!busy&&!done())pending.push(item)},
      act(){part.offer(part)},
      solved(flag,entry){if(flag!==d.flag)return;part.box=null;part.r=-1;if(entry)flat()},
      update(){
        if(!pending.length)return;
        const near=pending.sort((a,b)=>Math.abs(a.x-s.hero.x)-Math.abs(b.x-s.hero.x))[0];
        pending=[];
        if(busy||done())return;
        if(near===part){
          if(socket)eject();else{shake();room.say0("凹槽空著：地上掉了幾塊石頭，哪一塊收得住上面那一行？")}
        }else if(socket){
          near.wobble();room.say0("凹槽被佔住了：先敲石碑，把那一塊打下來。");
        }else fly(near);
      }};
    return part;
  }

  /* {type:"c1-title-block",x,text} 掉在地上的石塊，敲（或按上）就飛向石碑的凹槽 */
  function titleBlockPart(room,d){
    const s=room.s,x=d.x,y=F-27;
    const c=s.add.container(x,y).setDepth(6.2);
    const stone=has(s,"c1s-stone-core")?s.add.image(0,0,"c1s-stone-core").setDisplaySize(96,54):
      s.add.rectangle(0,0,94,52,0x7a7fa8).setStrokeStyle(3,0x1d1830);
    c.add([stone,carve(s,0,0,d.text,{mono:true,size:19,depth:0,thick:5})]);
    const shadow=s.add.ellipse(x,F+2,84,12,0x000000,.35).setDepth(5.5);
    const ctl=()=>room.thing("title");
    let out=false;
    const part={r:52,y,glowAt:[x,y-16],box:hitBox(x,80,62),text:d.text,
      get out(){return out},
      mark:()=>ctl()?.socket?"shut":"new",
      use:()=>room.trigger(part),
      act(){if(!out)ctl()?.offer(part)},
      /* 飛進凹槽：home(false) 之後原地那塊就不在了 */
      fly(tx,ty,then){
        out=true;shadow.setVisible(false);s.fxDust(x,F,.8,.7);zoneSfx("stone-pick");
        s.tweens.add({targets:c,x:tx,duration:s.fxReduced?1:300,ease:"Sine.inOut"});
        s.tweens.add({targets:c,y:ty-60,duration:s.fxReduced?1:150,ease:"Quad.out",yoyo:false,onComplete:()=>
          s.tweens.add({targets:c,y:ty,duration:s.fxReduced?1:150,ease:"Quad.in",onComplete:then})});
      },
      home(show){out=!show;c.setVisible(show);shadow.setVisible(show);part.box=show?hitBox(x,80,62):null;part.r=show?52:-1},
      /* 從凹槽打下來，彈回原位 */
      back(fx,fy,then){
        part.home(true);out=true;shadow.setVisible(false);c.setPosition(fx,fy);
        s.tweens.add({targets:c,x,y,duration:s.fxReduced?1:320,ease:"Bounce.out",onComplete:()=>{out=false;shadow.setVisible(true);s.fxDust(x,F,.9,.7);then()}});
      },
      wobble(){s.tweens.killTweensOf(c);c.setPosition(x,y);s.tweens.add({targets:c,x:x+6,duration:40,yoyo:true,repeat:3,onComplete:()=>c.x=x});zoneSfx("stone-put-sm")},
      solved(flag){
        if(flag!=="stack-title")return;
        part.box=null;part.r=-1;
        if(d.text===TITLE_END){c.setVisible(false);shadow.setVisible(false);return}
        c.setPosition(x,y).setVisible(true).setAlpha(.55);shadow.setVisible(true);
      }};
    return part;
  }

  /* ================= 二、兩扇一樣的門 ================= */
  const BLANK="frames-blank",CHEST="frames-blank-chest",PAGE={x1:2530,x2:3400};
  const CODE_SAME="<a href=\"key.html\">\n  鑰匙房</a>",CODE_NEW="<a href=\"key.html\"\n   target=\"_blank\">\n  鑰匙房</a>";

  /* {type:"c1-blank"} 記「現在看的是哪一頁、旁邊有沒有多開一扇」；頁面沒有存檔，重進房就回到原來那一頁 */
  function blankPart(room){
    const s=room.s;
    let page="here",extra=false;
    /* 整面換掉的那一頁：蓋住兩扇門和寶箱 */
    const sheet=s.add.container(0,0).setDepth(7.9).setVisible(false);
    const g=s.add.graphics(),w=PAGE.x2-PAGE.x1,wall=has(s,"c1-key-wall");
    if(wall)sheet.add(s.add.image(PAGE.x1,40,"c1-key-wall").setOrigin(0).setDisplaySize(w,F-40));
    else{
      g.fillStyle(0x0f3a3c,1).fillRect(PAGE.x1,40,w,F-40);
      g.lineStyle(2,0x8fd6c8,.35);for(let x=PAGE.x1+60;x<PAGE.x2;x+=90)g.lineBetween(x,52,x,F-12);
    }
    g.lineStyle(6,0xd9b465,1).strokeRect(PAGE.x1+3,43,w-6,F-46);
    sheet.add([g,carve(s,PAGE.x1+w/2,175,"鑰匙房",{size:34,color:"#fff4d6",thick:6,depth:0})]);
    const flash=()=>{if(!s.fxReduced)s.cameras.main.flash(220,190,220,255)};
    /* 旁邊多開的那一扇 */
    const side=FramesView.arch(s,3290,F,168,"door");side.visible(false);
    const sideName=carve(s,3290,F-190,"鑰匙房（新開的）",{size:15,depth:6.3}).setVisible(false);
    const show=on=>{
      extra=on;side.set(on?"鑰":null);side.visible(on);sideName.setVisible(on);
    };
    const part={get page(){return page},get extra(){return extra},
      swap(){
        page="new";sheet.setVisible(true);flash();zoneSfx("portal-in");
        room.say0("整面換成了鑰匙房。剛才的兩扇門和寶箱呢？");
      },
      restore(why){
        if(page==="here")return;
        page="here";sheet.setVisible(false);flash();zoneSfx("portal-in",.8);
        room.say0(why||"回到剛才那一頁。鑰匙沒有跟過來。");
      },
      openSide(){
        if(extra){room.say0("旁邊那一扇已經開著了。");return}
        show(true);zoneSfx("painting-alive");s.fxRing(3290,F-90,0xffc27a,2);s.fxDust(3290,F,1.4,.8);
        room.say0("旁邊多開了一扇。原本的門和寶箱都還在。");
      },
      solved(flag,entry){if(flag===BLANK&&entry)show(true)},
      update(){
        if(page==="new"&&(s.hero.x<PAGE.x1-90||s.dead))part.restore("走遠了，眼前又是原來那一頁。");
      }};
    return part;
  }
  const blankCtl=room=>room.thing("blank");

  /* {type:"c1-blank-door",x,open:"swap"|"side"} 兩扇長得一樣，只有門牌不同 */
  function blankDoorPart(room,d){
    const s=room.s,x=d.x,door=FramesView.arch(s,x,F,168,"door");
    door.set("鑰");
    carve(s,x,F-236,d.open==="side"?CODE_NEW:CODE_SAME,{mono:true,size:14,bg:"#efe3c2",color:"#2b2438",thick:0,depth:5.8});
    const box=hitBox(x,84,160),off=()=>blankCtl(room)?.page==="new";
    const part={y:F-90,glowAt:[x,F-120],
      get r(){return off()?-1:56},
      get box(){return off()?null:box},
      mark:()=>room.done(BLANK)?"seen":"new",
      use:()=>room.trigger(part),
      act(){const c=blankCtl(room);if(!c||off())return;if(d.open==="side")c.openSide();else c.swap()}
    };
    return part;
  }
  /* {type:"c1-blank-key",x,on:"new"|"side"} 掛著的鑰匙：換頁那一頁的帶不回去；旁邊那一扇的拿得到 */
  function blankKeyPart(room,d){
    const s=room.s,x=d.x,y=F-78,side=d.on==="side";
    const im=s.add.image(x,y,FramesView.keyArt(s)).setDepth(side?6.3:8.1);
    im.setScale(62/im.width);
    const glow=s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd27a).setScale(1.3).setDepth(side?6.2:8);
    let flying=false;
    const live=()=>{
      const c=blankCtl(room);
      return !!c&&!room.done(BLANK)&&(side?c.extra&&c.page==="here":c.page==="new");
    };
    const box=hitBox(x,60,120);
    const part={y,glowAt:[x,y-10],
      get r(){return live()&&!flying?52:-1},
      get box(){return live()&&!flying?box:null},
      mark:()=>"new",
      use:()=>room.trigger(part),
      act(){
        if(!live()||flying)return;
        if(!side){
          zoneSfx("frame-wrong");s.tweens.add({targets:im,angle:{from:-18,to:18},duration:90,yoyo:true,repeat:1,onComplete:()=>im.setAngle(0)});
          room.say0("拿了也開不到：寶箱在剛才那一頁，那一頁現在不在眼前。");return;
        }
        flying=true;playCue("loot-get",.6);
        const chest=room.thing(CHEST);
        const land=()=>{im.setVisible(false);glow.setVisible(false);room.solve(BLANK);room.impact(120);s.fxRing(chest.x,F-40,0xffd98a,1.7);zoneSfx("gate-open");
          room.say0("兩邊都還開著，鑰匙才交得到寶箱上。")};
        if(s.fxReduced)land();
        else s.tweens.add({targets:[im,glow],x:chest.x,y:F-40,duration:520,ease:"Quad.inOut",onComplete:land});
      },
      update(){
        const on=live()||flying&&!room.done(BLANK);
        im.setVisible(on);glow.setVisible(on&&!s.fxReduced);
        if(on&&!flying&&!s.fxReduced)glow.setAlpha(.6+Math.sin(s.time.now/180)*.2);
      }};
    return part;
  }
  /* {type:"c1-blank-back",x} 換頁之後才有的「回上一頁」拉環 */
  function blankBackPart(room,d){
    const s=room.s,x=d.x,art=has(s,"c1-pull"),g=art?s.add.image(x,F-66,"c1-pull").setOrigin(.5,1).setDisplaySize(40,128).setDepth(8.1):s.add.graphics().setDepth(8.1);
    if(!art){g.fillStyle(0xd9b465,1).fillRoundedRect(x-4,F-96,8,96,3);g.lineStyle(6,0xd9b465,1).strokeCircle(x,F-110,15)}
    const name=carve(s,x,art?F-206:F-146,"← 回上一頁",{size:17,depth:8.15,bg:art?"#241c12":undefined});
    const off=()=>blankCtl(room)?.page!=="new",box=hitBox(x,60,130);
    const part={y:F-90,glowAt:[x,F-120],
      get r(){return off()?-1:52},
      get box(){return off()?null:box},
      mark:()=>"new",
      use:()=>room.trigger(part),
      act(){blankCtl(room)?.restore()},
      update(){g.setVisible(!off());name.setVisible(!off())}
    };
    return part;
  }
  /* 寶箱本身沿用共用的；鑰匙沒交到之前扣著 */
  function blankChestPart(room,d){
    const s=room.s,chest=ZONE_PARTS.chest(room,d),open=()=>zoneWorld(room.zoneId).chests.includes(d.id);
    const lock=s.add.graphics().setDepth(6.6);
    lock.lineStyle(5,0xd9b465,1).beginPath();lock.arc(d.x,F-34,10,Math.PI,0);lock.strokePath();
    lock.fillStyle(0xd9b465,1).fillRoundedRect(d.x-15,F-34,30,24,4);lock.fillStyle(0x1d1830,1).fillCircle(d.x,F-24,4).fillRect(d.x-2,F-24,4,9);
    const free=()=>open()||room.done(BLANK),away=()=>blankCtl(room)?.page==="new";
    return {
      get r(){return away()?-1:chest.r},
      mark:()=>free()?chest.mark():"shut",
      use:()=>{if(away())return;if(!free()){room.say0("箱子扣著，缺一把鑰匙。鑰匙在「鑰匙房」那一頁。");return}chest.use()},
      update(){lock.setVisible(!free())}
    };
  }

  for(const [type,part] of [["c1-title",titlePart],["c1-title-block",titleBlockPart],["c1-blank",blankPart],["c1-blank-door",blankDoorPart],
    ["c1-blank-key",blankKeyPart],["c1-blank-back",blankBackPart],["c1-blank-chest",blankChestPart]])
    Castle.registerPart(type,part);

  /* ================= 放進房間 ================= */
  const block=(id,x,text)=>({type:"c1-title-block",id,x,text});
  /* 擺的順序：對的放中間，一路亂敲過去或敲回來，先進凹槽的都是另外兩塊 */
  ZONES.rooms["stack-r2"].things.push({type:"c1-title",id:"title",x:650,flag:"stack-title",wall:[740,962]},
    block("tb-p",300,"</p>"),block("tb-end",410,TITLE_END),block("tb-open",520,"<h1>"));

  const r2=ZONES.rooms["frames-r2"],zone=Castle.zone("ch1-frames");
  r2.width=zone.rooms["frames-r2"].width=3420;
  zone.chests.push(CHEST); /* 存檔與密語照這個順序記：只能往後接 */
  zone.rooms["frames-r2"].chests.push(CHEST);
  r2.things.push({type:"c1-blank",id:"blank"},
    {type:"c1-blank-chest",id:CHEST,x:2650},
    {type:"c1-blank-door",id:"door-same",x:2870,open:"swap"},
    {type:"c1-blank-door",id:"door-new",x:3090,open:"side"},
    {type:"c1-blank-key",id:"key-page",x:3080,on:"new"},
    {type:"c1-blank-key",id:"key-side",x:3290,on:"side"},
    {type:"c1-blank-back",id:"back",x:2640});
})();
