/* BattleScene 的一部分：示範區、陽台、Boss 區的建置與小怪生成、第一堂課的提示。 */
"use strict";
const MOB_KINDS={skeleton:{sheet:"skeleton",pre:"sk",hp:40,fly:false},
  grimoire:{sheet:"enemy-grimoire",pre:"grimoire",hp:34,fly:true},
  gargoyle:{sheet:"enemy-gargoyle",pre:"gargoyle",hp:58,fly:true},
  imp:{sheet:"enemy-letter-imp",pre:"imp",hp:30,fly:true}};
/* 生成與本機圖鑑共用相同的怪種設定、區域血量。 */
function mobDefinition(kind){
  const stone=typeof STONE_FOES!=="undefined"&&STONE_FOES[kind];
  const more=typeof MORE_FOES!=="undefined"&&MORE_FOES[kind],special=stone||more;
  return special?{sheet:kind,pre:kind,hp:special.hp,fly:!!special.fly,special,more:!!more}:MOB_KINDS[kind];
}
function mobBaseHp(def,room){
  if(def.special&&!def.more)return def.hp;
  const scale=encounterHp(room);
  return Math.round(def.hp*(def.more?(1+scale)/2:scale));
}
if(BattleScene)Object.assign(BattleScene.prototype,{
  /* v23 示範區物件：斷橋/鐵柵欄/高台/月光碎片/提示牌；v50 換城堡石作，碰撞與流程不變 */
  buildDemoZone(){
    const g=this.add.graphics().setDepth(6.2);
    const [gx1,gx2]=DEMO.bridgeGap,gap=gx2-gx1;
    /* 斷橋：深坑兩壁是石塊，橋面是斷裂的石板，端柱垂著斷掉的鐵鏈 */
    stonePit(this,gx1,gx2);
    for(const [end,dir] of [[gx1,1],[gx2,-1]]){ /* dir：往缺口的方向 */
      const post=end-dir*66;
      stonePillarStub(this,post,GROUND_Y-48,40);
      for(let i=0;i<=9;i++){ /* 垂下的鐵鏈：從柱頂掛到斷口 */
        const u=i/9,x=post+dir*u*74,y=GROUND_Y-44+u*34+Math.sin(u*Math.PI)*9+(u>.85?(u-.85)*60:0);
        g.lineStyle(2,0x120c06,1);g.strokeEllipse(x,y,i%2?9:6,i%2?5:8);
        g.lineStyle(1.2,0xc39a52,1);g.strokeEllipse(x,y-.5,i%2?9:6,i%2?5:8);
      }
    }
    /* 鐵柵欄：石基座與石楣之間的鐵條，月光從左側打亮，橫桿是銅飾帶 */
    const fx=DEMO.fenceX,fh=DEMO.fenceH;
    this.fenceArt=stoneImage(this,stoneArt(this,"stone-fence",52,fh+22,({ctx,cut,fill,fade})=>{
      const base=fh+22;
      for(let i=-2;i<=2;i++){const x=26+i*9;
        fill(fade(x-3,0,x+3,0,["#252b46","#8894bc","#343b5c","#0a0c18"]),x-3,22,6,base-22);}
      for(const y of [base-44,58]){cut(572,274,218,34,4,y,44,9);fill("rgba(255,214,140,.14)",4,y,44,9);fill("#1a1208",4,y+9,44,1.5)}
      for(const [y,h] of [[22,14],[base-13,13]]){
        cut(640,45,130,40,2,y,48,h);fill("rgba(150,170,235,.2)",2,y,48,h);
        fill("#eaf3ff",2,y,48,2);fill("rgba(0,0,0,.55)",2,y+h-2,48,2);
      }
      for(let i=-2;i<=2;i++){const x=26+i*9;
        ctx.fillStyle=fade(x-5,0,x+5,0,["#fff0b4","#d5ab3c","#6e5110"]);
        ctx.beginPath();ctx.moveTo(x-5,22);ctx.lineTo(x,4);ctx.lineTo(x+5,22);ctx.closePath();ctx.fill();}
    }),fx-26,GROUND_Y-fh-22);
    softShadow(this,fx,GROUND_Y+3,80,16,.7);
    this.fenceZone=this.add.zone(fx,GROUND_Y-fh/2,36,fh);
    this.physics.add.existing(this.fenceZone,true);
    this.fenceZone.body.setSize(36,fh);this.fenceZone.body.reset(fx,GROUND_Y-fh/2);
    /* 高台：石台+兩根石柱 */
    const pf=DEMO.platform;
    for(const cx of [pf.x1+31,pf.x2-31])stonePillar(this,cx,pf.top+26,26);
    stoneArch(this,pf.x1+44,pf.top+33,pf.x2-pf.x1-88,54);
    stoneSlab(this,pf.x1,pf.top,pf.x2-pf.x1,26);
    this.platformZone=this.add.zone((pf.x1+pf.x2)/2,pf.top+13,pf.x2-pf.x1,26);
    this.physics.add.existing(this.platformZone,true);
    this.platformZone.body.setSize(pf.x2-pf.x1,26);
    this.platformZone.body.reset((pf.x1+pf.x2)/2,pf.top+13);
    /* 提示牌 */
    const sign=(x,y,txt)=>this.add.text(x,y,txt,{...serif(21,"#fff0c4"),wordWrap:{width:300,useAdvancedWrap:true}}).setOrigin(.5).setDepth(8);
    this.demoSigns=[];const sign2=(x,y,txt)=>{const t=sign(x,y,txt);this.demoSigns.push(t);return t};
    g.lineStyle(2,0xf3d27a,.55);
    for(let y=280;y<GROUND_Y;y+=16)g.lineBetween(BRIDGE_MID,y,BRIDGE_MID,y+8);
    /* 接觸時才點亮中線。共用同一面光牆，不讓物理子步重複建立特效。 */
    this.bridgeBarrier=this.add.graphics().setPosition(BRIDGE_MID,0).setDepth(9).setVisible(false);
    for(const [width,alpha] of [[42,.12],[24,.2],[12,.55],[4,1]]){
      this.bridgeBarrier.fillStyle(width===4?0xfff4d6:0x7cdaff,alpha);
      this.bridgeBarrier.fillRect(-width/2,276,width,GROUND_Y-276);
    }
    this.bridgeBarrier.lineStyle(3,0xffdf84,1);
    for(let y=302;y<GROUND_Y;y+=66){
      this.bridgeBarrier.strokePoints([{x:0,y:y-15},{x:10,y},{x:0,y:y+15},{x:-10,y}],true);
    }
    this.bridgeSign=sign2(BRIDGE_MID,240,bridgeSignText());
    sign2(fx,GROUND_Y-fh-42,"鐵柵 · 霧穿");
    sign2(pf.x1-38,pf.top+58,"高台 · 蝠飛");
    /* 月光碎片拾取（分班記錄，拾過不再生） */
    this.shardPickups=[
      {id:"demo-bridge",x:3860,y:GROUND_Y-48},
      {id:"demo-fence",x:4065,y:GROUND_Y-48},
      {id:"demo-platform",x:(pf.x1+pf.x2)/2,y:pf.top-44}].map(d=>{
      const taken=(S.shardsCollected||[]).includes(d.id);
      const glow=this.add.ellipse(d.x,d.y,64,64,0xf3d27a,.22).setDepth(7);
      const t=this.add.text(d.x,d.y,"☾",{fontSize:"44px",color:"#f3d27a",
        stroke:"#7a5a08",strokeThickness:3}).setOrigin(.5).setDepth(8);
      const lab=this.add.text(d.x,d.y+38,"月光碎片",{fontSize:"15px",color:"#fff4d6",
        stroke:"#000",strokeThickness:3}).setOrigin(.5).setDepth(8);
      if(taken){glow.setVisible(false);t.setVisible(false);lab.setVisible(false)}
      else this.tweens.add({targets:[t,glow],y:"-=8",duration:900,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      return{...d,taken,glow,t,lab}});
  },
  /* 長廊石陽台：石柱撐起，台上一座裝飾銅燭架（打不掉、不掉心，燭台獎勵仍只在地面）。 */
  buildBalconies(){
    this.ledges=[DEMO.platform,...BALCONIES];
    this.balconyZones=BALCONIES.map((p,i)=>{
      const w=p.x2-p.x1,cx=(p.x1+p.x2)/2;
      for(const x of [p.x1+18,p.x2-18])stonePillar(this,x,p.top+20,20);
      stoneArch(this,p.x1+28,p.top+27,w-56,38);
      stoneRail(this,p.x1,p.top,w);
      stoneSlab(this,p.x1,p.top,w,20);
      stoneCandelabra(this,i%2?p.x2-22:p.x1+22,p.top);
      const zone=this.add.zone(cx,p.top+10,w,20);
      this.physics.add.existing(zone,true);
      return zone;
    });
  },
  addCandle(cx){
    const cd=this.add.sprite(cx,GROUND_Y-30,"candle",0).setDepth(8);
    this.hdFit(cd,62);cd.play("candle-flicker");cd.setData("on",true);this.candles.push(cd)},
  /* 正式戰場地：一屏寬、左右各一座浮台。長廊專屬物件全部清空。 */
  buildBossZone(){
    this.shardPickups=null;this.demoSigns=[];this.bridgeBarrier=null;this.bridgeSign=null;
    this.platformZone=null;this.nearDoor=null;
    this.fenceZone=this.add.zone(DEMO.fenceX,GROUND_Y-DEMO.fenceH/2,36,DEMO.fenceH); /* 在場外，只供既有位移判定讀取 */
    this.physics.add.existing(this.fenceZone,true);
    this.ledges=BOSS_ARENA.platforms;this.balconyZones=[];
    const useLedge=this.textures.exists("boss-ledge-stone");
    this.arenaPlatforms=BOSS_ARENA.platforms.map(p=>{
      const w=p.x2-p.x1,cx=(p.x1+p.x2)/2;
      softShadow(this,cx,p.top+34,w*1.06,20,.5);
      if(useLedge){
        const img=this.add.image(cx,p.top-2,"boss-ledge-stone").setOrigin(.5,0).setDepth(5.8);
        const sc=w/img.width;
        img.setScale(sc).setTint(0xb8b6ca);
      }else{
        for(const x of [p.x1+26,p.x2-26])stoneCorbel(this,x,p.top+28);
        stoneSlab(this,p.x1,p.top,w,22);
      }
      const zone=this.add.zone(cx,p.top+11,w,22);
      this.physics.add.existing(zone,true);
      return zone;
    });
  },
  collectShards(){
    if(!this.shardPickups)return;
    for(const d of this.shardPickups){
      if(d.taken)continue;
      if(d.id==="demo-platform"&&this.hero.body.bottom>DEMO.platform.top+2)continue; /* 高台上的碎片要真的上去才拿得到，在下面跳或飄都不算 */
      if(Math.abs(this.hero.x-d.x)<48&&Math.abs(this.hero.body.center.y-d.y)<64){
        d.taken=true;d.glow.setVisible(false);d.t.setVisible(false);d.lab.setVisible(false);
        if(!S.shardsCollected)S.shardsCollected=[];
        if(!S.shardsCollected.includes(d.id))S.shardsCollected.push(d.id);
        this.fxHeartFlash(d.x,d.y);playCue("loot-get");
        grantMoonShards(1,"示範區拾取");save(true);
      }}},
  /* 頻繁進出門不能一直重抽菁英：長廊兩隻菁英至少隔一分鐘 */
  spawnCorridorMobs(){
    const defs=this.mode==="battle"
      ?[[520,"skeleton"],[1100,"grimoire"],[1700,"gargoyle"],[2300,"imp"],[2650,"skeleton"]]
      :[[950,"skeleton"],[1450,"grimoire"],[1950,"imp"],[2450,"gargoyle"],[2800,"skeleton"]];
    /* v66 菁英怪：長廊最多一隻、機率隨等級提高；獎勵戰固定一隻，12 級起兩隻 */
    const lv=heroLv(),count=lv<ELITE_FROM?0:this.mode==="battle"?(lv>=12?2:1):performance.now()>=eliteAgainAt&&Math.random()<eliteChance(lv)*2?1:0;
    if(count&&this.mode==="explore")eliteAgainAt=performance.now()+LOOT.respawn;
    for(const def of Phaser.Utils.Array.Shuffle(defs.slice(1)).slice(0,count))def[2]=true;
    this.spawnMobs(defs);
  },
  readyFoes(kinds){for(const kind of kinds)this.mobArt(kind==="skeleton"?"sk":kind)},
  /* 小怪的動作圖：有真圖集就用；沒抓到才拿舊單張圖（或程式畫的替代圖）湊四個動作，之後圖到了再換回真的 */
  mobArt(pre){
    const [sh,mode,maxH]={sk:["skeleton","walk",224],grimoire:["enemy-grimoire","fly",196],gargoyle:["enemy-gargoyle","fly",224],imp:["enemy-letter-imp","fly",168]}[pre]||[pre,"walk",160];
    const have=this.mobSheets[pre],real=typeof FOE_ART!=="undefined"&&!!this.foeSheet(FOE_MOBS[pre]?.art,true);
    if(have&&this.textures.exists(have.walk)&&(!real||have.walk.startsWith("foe-")))return have;
    if(real&&this.makeFoeMob(pre)){const k="foe-"+FOE_MOBS[pre].art+"-s";return this.mobSheets[pre]={walk:k,attack:k,hurt:k,die:k}}
    this.ensureSheet(sh, sh==="skeleton"?15:20, 96, FB.skeleton);
    const sheets=this.mobSheets[pre]={};
    /* 站在地上的骷髏以腳底為軸擺動，不像飛行怪上下浮。 */
    const foot=sh==="skeleton"&&!this.usesGargoyleArt(sh);
    [["walk",mode,8,-1],["attack","attack",12,0],["hurt","hurt",10,0],["die","die",7,0]].forEach(([act,md,rate,rep])=>{
      const mk=this.makeMotionSheet(sh,sh+"-"+act+"-motion",6,foot?"foot-"+act:md,maxH);
      sheets[act]=mk;this.motionAnim(pre+"-"+act,mk,rate,rep)});
    return sheets
  },
  spawnMobs(mobDefs,practice=false){
    mobDefs.forEach(([mx,kind,elite,opt], idx) => { /* opt：新怪的高度等（foes-more.js） */
      const kd=mobDefinition(kind),stone=kd?.special;
      if(!kd)return;
      const mh=stone?.height??{skeleton:128,"enemy-grimoire":112,"enemy-gargoyle":124,"enemy-letter-imp":96}[kd.sheet];
      const tall=mh*(elite?ELITE_RULE.size:1);
      const lift=stone?tall/2+8:kd.fly?118:elite?64*ELITE_RULE.size:64;
      const m=this.mobs.create(mx,(kd.fly&&!stone&&opt?.top!==undefined?opt.top:GROUND_Y)-lift,this.mobArt(kd.pre).walk||kd.sheet,0).setDepth(9); /* 飛行小怪可以指定在高層盤旋 */
      m.setCollideWorldBounds(true);
      if(!(typeof FOE_ART!=="undefined"&&this.fitFoeMob(m,kd.pre,tall))){
        const ms=this.hdFit(m,tall);
        const [w,h]=stone?.body||[46,80];
        m.body.setSize(w/ms,h/ms);m.body.setOffset((m.frame.width-w/ms)/2,m.frame.height-h/ms);
      }
      const msh=this.add.ellipse(mx,GROUND_Y+6,52,11,0x000000,.42).setDepth(3); m.setData("shadow",msh);
      const hpBg=this.add.rectangle(mx,m.y-76,46,6,0x070a14,.94).setStrokeStyle(1.5,0xf3d27a,.82).setDepth(14).setVisible(false);
      const hpFill=this.add.rectangle(mx-22,m.y-76,44,4,0xe5484d,1).setOrigin(0,.5).setDepth(15).setVisible(false);
      const warnTxt=this.add.text(mx,m.y-96,"!",{fontSize:"28px",fontStyle:"bold",color:"#ffdf6b",stroke:"#b81d2c",strokeThickness:4})
        .setOrigin(.5).setDepth(16).setVisible(false);
      if(kd.fly){m.body.setAllowGravity(false);m.body.checkCollision.down=false;}
      const maxhp=practice?25:mobBaseHp(kd,this.cfg.zone);
      m.setData({ hp: maxhp, maxhp, practice, kind, spawnIdx: idx, home: mx, dir: idx % 2 ? 1 : -1, lastAtk: 0,
        dead: false, lockUntil: 0, pre: kd.pre, fly: kd.fly, baseY: m.y, phase: idx*1.7,
        hpBg, hpFill, hpUntil: 0, warnTxt, telegraphUntil: 0 });
      if(elite)this.makeElite(m,kind);
      this.initMoreFoe?.(m,opt);if(opt?.top!==undefined)FoeLedge.stand(this,m,opt);this.diffHp(m); /* v97 簡單難度小怪血少一點 */
      m.setVisible(!FOES.off);msh.setVisible(!FOES.off);
      m.body.enable=!FOES.off;
      m.play(kd.pre+"-walk");
    });
  },
  activateKnowledgeBuff(topic){
    if(!this.hero||this.ended)return;
    this.knowledgeBuffTopic=topic||"";
    this.knowledgeBuffUntil=this.time.now+20000;
    if(this.knowledgeAura)this.knowledgeAura.setVisible(true);
    this.floatText(this.hero.x,this.hero.y-192,"知識之力！攻擊提升","#ffe694",19,false,"rgba(10,12,28,.86)");
    this.fxRing(this.hero.x,this.hero.y-50,0xf3d27a,1.35);
    playCue("level-up");
    this.updatePersistentHud();
  },
  /* v84 同場景換房走回／走出雲渡口時，擺上或收掉陪練 */
  startPractice(){this.tutorial=true;this.tutStep=0;this.lessonNudged=false;this.spawnMobs([[PIER_PRACTICE_X,"skeleton"]],true);this.tutMsg()},
  stopPractice(){this.tutorial=false;this.clearLesson();$("skipPractice").hidden=true;$("scr-game").classList.remove("lesson")},
  finishPractice(skipped=false){
    if(!this.tutorial)return;
    this.tutorial=false;S.tutorialDone=true;save();
    for(const mob of this.mobs.getChildren().slice()){
      if(!mob.getData("practice"))continue;
      if(!skipped&&!mob.getData("dead")&&mob.visible)this.fxDissolve(mob.x,mob.y-12,false); /* 陪練的骷髏功成身退 */
      mob.getData("shadow").destroy();mob.getData("hpBg")?.destroy();mob.getData("hpFill")?.destroy();mob.getData("warnTxt")?.destroy();mob.destroy();
    }
    this.clearLesson();
    if(!this.quest)this.spawnCorridorMobs();
    if(this.hero)this.invulnUntil=Math.max(this.invulnUntil||0,this.time.now+1500);
    if(!skipped){this.floatText(this.hero.x,this.hero.y-150,"練習完成！","#f3d27a",34);this.fxPillar(this.hero.x,1);playCue("level-up")}
    this.tutMsg();updateSkillUI();
    if(typeof scheduleHotkeyFade==="function")scheduleHotkeyFade(3000);
    setMsg((skipped?"已略過練習！":"練習完成！")+(!this.quest?"沿長廊往右，靠近房門即可進入。":
      Castle.gateStatus("pro-01").open?"往右走過吊橋就是城門。":"到右邊的船上"+useHint()+"，搭船去主幹。"),true);
  },
  tutMsg(){
    const el=$("tutorialMsg"); if(!el)return;
    $("skipPractice").hidden=!this.practicing;
    $("scr-game").classList.toggle("lesson",this.practicing);
    if(this.mode==="boss"){showTip(el,"");return}
    if(this.mode==="quest"&&!this.practicing){this.clearLesson();this.quest?.tip();return}
    if(this.mode==="battle"){
      showTip(el,"獎勵戰 · 擊退守衛可得碎片，隨時按「結算」返回。");return}
    if(!this.practicing){this.clearLesson();
      /* 依當下目標給提示：五房都點亮後不再叫人去找房間 */
      const goal=hasSeal()?"封印完成！可回房複習，或逛逛示範區。":
        roomUnlock("boss").open?"五房全亮！走到 Boss 門口挑戰封印。":
        "沿長廊往右走，看到「！」就"+useHint()+"進房間。";
      showTip(el,goal,true);return}
    this.lessonStep();
  },
  tutAdvance(step){
    if(!this.practicing||this.tutStep!==step)return;
    if(++this.tutStep>=LESSONS.length)this.finishPractice();else this.tutMsg();
  },
});
