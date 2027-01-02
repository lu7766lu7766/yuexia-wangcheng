/* 原 game.js 拆出，載入順序見 index.html，不可調換。
   本檔：BattleScene 本體：開場建場景、主角操作與每格更新。其他方法在 game-scene-*.js。 */
"use strict";
const BattleScene = typeof Phaser === "undefined" ? null : class BattleScene extends Phaser.Scene {
  constructor() { super("Explore"); }
  init(data) {
    if(typeof CastleRun!=="undefined"){CastleRun.loadGen++;CastleRun.prefetchGen++;CastleRun.prefetched.clear();} this.quest=null;
    this.cfg = (data && data.stats) ? data : this.registry.get("battleData");
    this.missing = [];
    this.passageRT = null;
    /* v84 要回長廊的地方（開遊戲、讀檔、打完關卡、離開戰場）一律改進主幹或學生原本所在的房間；要在載圖前換好 */
    if(castleOn()&&this.cfg.mode==="explore")this.cfg=Castle.home(this.cfg);
    if(this.cfg.mode==="quest"&&this.cfg.zone&&castleOn())activeQuestId=this.cfg.questId;
  }
  create() {
    battleScene = this;
    /* 戰場素材還在載就離場：那次重開會被載入中的場景忽略，這裡改建長廊 */
    if(this.cfg.mode==="boss"&&!bossArenaOn){
      if(castleOn()){this.scene.restart(sceneData("explore"));return} /* 主幹的貼圖要重新走一次載入 */
      this.cfg=sceneData("explore");
    }
    /* 場景物件會重用：每次建立都重設模式專屬的東西 */
    this.mode=this.cfg.mode||"explore";
    const arena=this.mode==="boss",field=this.openField,qroom=this.mode==="quest"?questRoomData(this.cfg.questId):null;
    const zroom=this.mode==="quest"&&this.cfg.zone?ZONES.rooms[this.cfg.zone]:null;
    this.worldL=0;this.worldW=arena?BOSS_ARENA.width:zroom?zroom.width:qroom?qroom.width:WORLD_W;
    this.bossFight=null;this.quest=null;this.stale=false;this._bannerName="";this.arrivalRoom=this.arrivalDoor=null;
    this.tweens.getDelta=()=>simDelta;
    const st = this.cfg.stats, sheet = this.cfg.sheet;
    this.setArm();
    const poses=HERO_POSES[sheet.slice(5)]||{};
    this.heroPoses={[sheet]:poses.idle};
    /* 先驗新圖：新圖齊全的舊版 sheet 不建，省下整張畫布與 GL 貼圖 */
    const fresh=actions=>actions.every(a=>this.hasNewMotion(a));
    const strikes=["atk1","atk2","atk3",...(this.cfg.jobKey==="builder"?["quake"]:[])];
    const unused={walk:fresh(["run"]),attack:fresh(["atk1","atk2","atk3"]),attack2:fresh(strikes)};
    Object.entries(HERO_ANIM_FRAMES[this.cfg.jobKey]||HERO_ANIM_FRAMES.builder).forEach(([action,frames])=>{
      if(unused[action]){this.dropTexture(sheet+"-"+action+"-strip");return}
      const key=action==="walk"
        ?this.makeWalkSheet(sheet+"-walk-strip",sheet+"-walk-sheet",frames,poses.walk[1],poses.walk[0])
        :this.makeStripSheet(sheet+"-"+action+"-strip",sheet+"-"+action+"-sheet",frames);
      if(!key)return;
      this.dropTexture(sheet+"-"+action+"-strip");
      if(action!=="walk")this.heroPoses[key]=poses[action];
      const anim=sheet+"-"+action+"-anim";
      if(!this.anims.exists(anim))this.anims.create({key:anim,frames:this.anims.generateFrameNumbers(key,{start:0,end:frames-1}),
        frameRate:action==="walk"?10:action==="attack"?12:10,repeat:action==="walk"?-1:0});
    });
    const hasIdleImage=this.textures.exists(sheet)&&this.textures.get(sheet).frameTotal===1;
    this.ensureSheet(sheet, 23, 96, FB.hero(st.color, st.cape));
    if(!hasIdleImage){
      this.heroPoses[sheet]=[85,[48,90]];
      for(const [action,start,end,rate,repeat] of [["idle",0,3,6,-1],["walk",4,11,12,-1],
        ["jump",12,14,8,0],["attack",15,20,18,0],["hurt",21,22,10,0]]){
        const key=sheet+"-"+action;
        if(!this.anims.exists(key))this.anims.create({key,frames:this.anims.generateFrameNumbers(sheet,{start,end}),frameRate:rate,repeat});
      }
    }
    /* 骷髏圖缺檔時照舊借用石像鬼，不退成方塊 */
    if(!this.textures.exists("skeleton")&&this.textures.exists("enemy-gargoyle"))
      this.textures.addImage("skeleton",this.textures.get("enemy-gargoyle").getSourceImage());
    this.ensureSheet("candle", 2, 128, FB.candle);
    this.ensureSheet("heart", 1, 48, FB.heart); /* 補血的愛心一律用程式畫的（舊圖檔裁錯，看起來是一截法杖） */
    /* v21 怪物/Boss/變身真多幀（程序化 motion sheet）。小怪只建這一場會出場的；之後換房才出現的在 mobArt 現建 */
    this.mobSheets={};
    if(typeof FOE_ART!=="undefined")this.readyFoes(sceneFoes(this.cfg));
    /* Boss 戰場的真姿勢：四張齊全才登記；離場把貼圖與動畫一起放掉。 */
    const keys=typeof BOSS_ART!=="undefined"?BOSS_ART.names.map(n=>"boss-"+n+"-v50"):[];
    const bossV50=arena&&keys.length>0&&keys.every(k=>this.textures.exists(k)&&this.textures.get(k).frameTotal===5);
    const dropBossOld=()=>{for(const a of ["idle","attack","hurt","die"]){if(this.anims.exists("boss-"+a))this.anims.remove("boss-"+a);this.dropTexture("boss-"+a+"-motion")}this.dropTexture("boss-messenger")};
    if(!bossV50)keys.forEach(k=>this.dropTexture(k));
    if(arena){
      if(bossV50){keys.forEach((k,i)=>this.motionAnim(k,k,[5,8,8,7][i],i?0:-1));dropBossOld();}
      this.events.once("shutdown",()=>{keys.forEach(k=>{if(this.anims.exists(k))this.anims.remove(k);this.dropTexture(k)});
        if(!bossV50)dropBossOld();
        for(const k of ["boss-shield-rune","boss-seal-altar","boss-seal-gem","boss-ledge-stone"])this.dropTexture(k)});
    }
    this.bossSheets={};
    if((arena&&!bossV50)||this.mode==="battle"){
      this.ensureSheet("boss-messenger", 16, 128, FB.boss);
      [["idle","boss",5,-1],["attack","attack",10,0],["hurt","hurt",9,0],["die","die",6,0]].forEach(([act,md,rate,rep])=>{
        const mk=this.makeMotionSheet("boss-messenger","boss-"+act+"-motion",6,md,260);
        this.bossSheets[act]=mk;this.motionAnim("boss-"+act,mk,rate,rep)});
      if(this.bossSheets.idle!=="boss-messenger")this.dropTexture("boss-messenger");
    }
    /* 跳躍 6 幀依物理狀態選取，攻擊 12 幀分三段。 */
    this.heroJumpSheet=this.makeStripSheet(sheet+"-jump-strip",sheet+"-jump-sheet",poses.jump===HERO_AIR_POSE?HERO_JUMP_ART.cell:6,"assets/"+HERO_JUMP_DIR(sheet)+"/"+sheet+"-jump.webp");
    this.jumpTilts=this.heroJumpSheet&&poses.jump===HERO_AIR_POSE?HERO_JUMP_ART.tilt[sheet.slice(5)]:null;
    this.heroCharge=this.textures.exists(sheet+"-charge")?sheet+"-charge":null;
    if(this.heroCharge)this.heroPoses[this.heroCharge]=poses.charge;
    this.heroGuard=this.textures.exists(sheet+"-guard")?sheet+"-guard":null;
    if(this.heroGuard)this.heroPoses[this.heroGuard]=poses.guard;
    this.heroAttack2Sheet=unused.attack2?null:this.makeStripSheet(sheet+"-attack2-strip",sheet+"-attack2-sheet",12);
    if(this.heroJumpSheet)this.dropTexture(sheet+"-jump-strip");
    if(unused.attack2||this.heroAttack2Sheet)this.dropTexture(sheet+"-attack2-strip");
    if(this.heroJumpSheet)this.heroPoses[this.heroJumpSheet]=poses.jump;
    if(this.heroAttack2Sheet)this.heroPoses[this.heroAttack2Sheet]=poses.attack2;
    this.buildMotion();
    this.airAttackArt=this.airAttackLoad=null;
    this.buildAirAttack();
    this.formAnims={};
    for(const form of Object.keys(FORM_ASSETS)){
      if(this.textures.exists("raw-form-"+form)||this.textures.exists("form-"+form+"-sheet"))this.buildFormArt(form);
    }
    this.fxInit();
    for(let i=0;i<2;i++)this.fxGhosts.push({active:false,
      spr:this.add.sprite(0,0,sheet).setActive(false).setVisible(false)});
    // 首擊前逐批補足常用的命中粒子，未用到的槽不參與更新或繪製。
    this.time.addEvent({delay:50,repeat:5,callback:()=>{
      for(let i=0;i<3&&this.fxParts.length<18;i++){
        this.fxParts.push({active:false,spr:this.add.sprite(0,0,"fx-particle",0).setActive(false).setVisible(false)});
      }
    }});
    this.anim("candle-flicker", "candle", 0, 1, 6);

    this.events.once("shutdown",()=>{if(typeof CastleRun!=="undefined"){CastleRun.loadGen++;CastleRun.prefetchGen++;CastleRun.prefetched.clear();}if(this.passageRT?.scene)this.passageRT.destroy();this.passageRT=null});
    /* 三層真視差：遠景月窗0.2 / 中景牆柱0.5 / 前景柱影1.2（bg2 乾淨無UI） */
    /* raw 原圖拼完就移除，重進場景時看拼好的 seamless；城堡房間自有背景，改用空白隱藏佔位省畫布記憶體 */
    if(this.cfg.mode==="quest"){
      this.bgFar = this.add.tileSprite(585, 270, 1290, 540, "__WHITE").setScrollFactor(0).setDepth(0).setVisible(false);
      this.bgMid = this.add.tileSprite(585, 270, 1290, 540, "__WHITE").setScrollFactor(0).setDepth(1).setVisible(false);
    }else{
      const hasBg=raw=>this.textures.exists(raw+"-seamless")||this.textures.exists(raw);
      const bgKey=(raw,far)=>hasBg(raw)?this.makeSeamless(raw,raw+"-seamless"):(this.ensureBg(far?"bg-far":"bg-mid",far),far?"bg-far":"bg-mid");
      this.bgFar = this.add.tileSprite(585, 270, 1290, 540, bgKey("raw-bg-far",true)).setScrollFactor(0).setDepth(0); /* v14 加寬鋪滿右緣 */
      this.bgMid = this.add.tileSprite(585, 270, 1290, 540, bgKey("raw-bg-mid",false)).setScrollFactor(0).setDepth(1);
    }
    [this.bgFar, this.bgMid].forEach(bg=>{bg.tileScaleX=.95;bg.tileScaleY=.95});
    /* 有缺口的地面切成幾段：長廊的斷橋、城門分區房間的缺口 */
    const gaps=zroom?zroom.gaps||[]:field?[]:[{from:DEMO.bridgeGap[0],to:DEMO.bridgeGap[1]}];
    const spans=zroom?Passage.spans(this.cfg.zone,gaps,this.worldW) /* v93 通路缺口另外鋪蓋子 */
      :[0,...gaps.flatMap(g=>[g.from,g.to]),this.worldW].reduce((all,x,i,a)=>i%2?[...all,[a[i-1],x]]:all,[]);
    /* 手機右側的按鍵蓋住約 240px：分區房間讓鏡頭能多往右帶，走到門口、鑰匙台時露在按鍵外面；padL 同理讓開左下搖桿 */
    this.padL=zroom&&zroom.padL&&!isDesktop()?zroom.padL:0;
    this.padR=zroom?.padR??(zroom&&!zroom.arena&&!zroom.safe&&!isDesktop()?250:0);
    this.floorTiles=[];this.buildFloor(zroom?Passage.floorArt(this.cfg.zone,gaps,this.worldW):spans);
    if(this.cfg.mode==="quest"){
      this.bgFore = this.add.tileSprite(585, 270, 1290, 540, "__WHITE").setScrollFactor(0).setDepth(20).setAlpha(0.34).setVisible(false);
    }else{
      const hasBg=raw=>this.textures.exists(raw+"-seamless")||this.textures.exists(raw);
      this.bgFore = this.add.tileSprite(585, 270, 1290, 540, hasBg("raw-bg-fore")?this.makeSeamless("raw-bg-fore","raw-bg-fore-seamless"):"bg-mid").setScrollFactor(0).setDepth(20).setAlpha(0.34); this.bgFore.tilePositionX=210; /* v14 柱影不貼右緣成黑邊 */
    }
    this.bgFore.tileScaleX=0.95; this.bgFore.tileScaleY=0.95; /* fore 原圖1280x720 -> 540高 */

    this.rise=zroom?.rise||0; /* 探索場地往上長的高度（zone-field.js） */
    this.physics.world.setBounds(0, -this.rise, this.worldW, 540+this.rise);
    /* v23 地面分段：斷橋缺口無地面（掉下去送回橋頭，不扣血） */
    this.grounds=spans.map(([x1,x2])=>{
      const g=this.add.zone((x1+x2)/2,GROUND_Y+35,x2-x1,70);
      this.physics.add.existing(g,true);
      g.body.setSize(x2-x1,70);g.body.reset((x1+x2)/2,GROUND_Y+35);return g});
    this.ground = this.grounds[0];
    if(arena)this.buildBossZone();else if(field)this.buildQuestZone(zroom?{platforms:zroom.platforms.map(p=>({...p})),ledge:zroom.ledge}:qroom);else{this.buildDemoZone();this.buildBalconies()}

    /* 主角 */
    this.levelSceneInit();this.moreFoeInit?.();this.gear=gearMods();this.maxhp=heroMaxHp(this.gear);this.hp=Number.isFinite(this.cfg.hp)?Phaser.Math.Clamp(this.cfg.hp,1,this.maxhp):this.maxhp; /* v80 進出歇腳間帶著原本的血魔 */ this.kills = 0; this.hearts = 0;
    this.form = "人"; this.formUntil = 0; this.face = 1; /* v23 無到期時間，只耗魔 */
    this.mana=Number.isFinite(this.cfg.mana)?Phaser.Math.Clamp(this.cfg.mana,0,100):100;this.transformCdUntil=0;this.transformCdUntilByForm={"狼":0,"蝙蝠":0,"霧":0}; /* v25 獨立冷卻，transformCdUntil僅相容舊QA */this.lastTransformAt=0;this.batRising=false;this.autoForm=null;this.wolfCam=0;this.wolfRun=null;this.fenceShake=null;this.formGlow=null;
    this.comboStage=-1;this.comboQueued=false;this.attacks=[];this.atkSeq=0;
    this.atkBufferUntil=0;this.jumpBufferUntil=0; /* 重進場景不沿用舊輸入 */
    this.attackSample=null;this.heroPath=[];
    this.jumpPhase=null;this.landUntil=0;this.prevAttackInput=false;this.resetAirJump();
    this.lastAtk = 0; this.lastMobDownAt=-Infinity; this.invulnUntil = 0; this.lockUntil = 0;
    this.dash=null;this.kbDashTap=false;
    this.holdSoundPlayed=false;this.holdFace=0;
    this.queuedDash=0;this.dashHintUntil=0;
    this.actionLift=0;this.comboRestUntil=0;this.comboRestFrom=0;this.sweatAt=0;this.effortSeq=-1;this.lunge=null;this.boomerang=null;this.trail=null;this.meleeContact=null;this.cast=null;this.quake=null;this.quakeAir=new Map();this.magicReadyAt=0;this.kbMagicTap=false;
    this.gait={x:null,distance:0,lean:0,movedAt:-Infinity};
    const beforeHero=new Set(this.children.list);
    this.actionFx=this.add.graphics().setDepth(11);this.effortFx=this.add.graphics().setDepth(11); /* 職技會移動 actionFx 的原點，普攻蓄力與喘息條另用一層 */
    this.chargeFlames=this.chargeFx=this.chargeGlow=this.chargeColumn=this.starShow=this.blinkFx=this.chargeText=this.chargeBounds=null;this.blinkStrike=false;
    if(this.cfg.jobKey==="appraiser"){
      const light="arcane-light";
      if(!this.textures.exists(light))this.textures.addCanvas(light,fbCanvas(1,128,128,ctx=>{
        const glow=ctx.createRadialGradient(64,64,0,64,64,64);
        glow.addColorStop(0,"rgba(255,224,193,0.9)");
        glow.addColorStop(.24,"rgba(218,169,255,0.64)");
        glow.addColorStop(.61,"rgba(143,72,255,0.21)");
        glow.addColorStop(1,"rgba(143,72,255,0)");
        ctx.fillStyle=glow;ctx.fillRect(0,0,128,128);
      }));
      const add=Phaser.BlendModes.ADD;
      this.chargeFx=this.add.graphics().setDepth(9).setBlendMode(add);
      this.chargeGlow=this.add.image(0,0,light).setDepth(8).setBlendMode(add).setVisible(false);
      this.chargeColumn=this.add.image(0,0,light).setDepth(8).setBlendMode(add).setVisible(false);
      /* 火舌貼圖：S 形水滴，邊緣柔、尖端細，白底靠 tint 上色 */
      const flame="arcane-flame";
      if(!this.textures.exists(flame))this.textures.addCanvas(flame,fbCanvas(1,64,160,ctx=>{
        for(let i=0;i<=90;i++){
          const u=i/90,r=25*Math.min(1,.45+u*2.6)*(1-u)**.85+.6;
          const cx=32+6*Math.sin(u*4.4)*u,cy=132-u*130;
          const soft=ctx.createRadialGradient(cx,cy,0,cx,cy,r);
          soft.addColorStop(0,"rgba(255,255,255,.17)");soft.addColorStop(.55,"rgba(255,255,255,.10)");soft.addColorStop(1,"rgba(255,255,255,0)");
          ctx.fillStyle=soft;ctx.fillRect(cx-r,cy-r,r*2,r*2);
        }
      }));
      this.chargeFlames=Array.from({length:38},(_,i)=>this.add.image(0,0,flame).setOrigin(.5,.94)
        .setDepth(i<33?9:11).setBlendMode(add).setVisible(false)
        .setTint(i<16?(i%3?0x9440ff:0x7038f0):i<28?0xc07aff:i<33?0xffcf8a:0xb98cff));
      this.chargeText=this.add.text(0,0,"",{fontFamily:FLOAT_FONT,fontSize:"20px",fontStyle:"bold",
        color:"#e7cfff",stroke:"#14081e",strokeThickness:5,shadow:FLOAT_SHADOW})
        .setOrigin(.5).setDepth(60).setVisible(false);
    }
    this.showDashHint("");
    const clearInput=()=>{resetBattleInput();resetSceneKeys();this.clearHitstop()};
    this.events.once("shutdown",()=>{this.clearHitstop();this.clearQuake();this.clearStarShow();this.clearBlinkFx()});
    this.events.on("pause",clearInput);
    this.events.once("shutdown",()=>{
      this.events.off("pause",clearInput);
      resetBattleInput(false);resetSceneKeys();
    });
    BattleInput.dashTap=BattleInput.magicTap=false;
    this.dead = false; this.ended = false; this.bossDown = false; this.timeLeft = 180;
    $("leaveBattle").classList.toggle("hidden",this.mode!=="battle");
    if(!arena&&typeof BossUi!=="undefined")BossUi.hide(); /* boss.js 沒載到時長廊照常 */
    this.tutorial=!S.tutorialDone&&(this.mode==="explore"||this.cfg.zone==="cloud-pier"); /* v84 第一堂課在雲渡口上 */
    this.tutStep=0;this.lessonNudged=false;
    this.knowledgeBuffUntil=0;this.knowledgeBuffTopic="";
    this.knowledgeAura=this.add.ellipse(this.cfg.startX||120,GROUND_Y-52,102,130,0xf3d27a,.22)
      .setStrokeStyle(3.5,0xffdf6b,.82).setDepth(9).setVisible(false);
    /* 物理錨點與畫面分開，換幀、呼吸、傾斜或壓縮不會改碰撞尺寸。 */
    this.hero=this.physics.add.image(this.cfg.startX||120,this.cfg.startY??GROUND_Y,"__WHITE").setVisible(false)
      .setOrigin(.5,1).setCollideWorldBounds(true);
    this.heroVisual=this.add.sprite(this.hero.x,this.hero.y,sheet,0).setDepth(10);
    this.heroVisualFrame=null;
    this.buildDress();
    this.passageSkip=this.children.list.filter(o=>!beforeHero.has(o)); /* v93 主角和身上的特效：換房截圖不拍 */
    this.heroAttackLean=null;
    this.heroLean=0;this.landSquashUntil=0;this.downed=null;this.fallFx=null;document.body.classList.remove("hero-fallen");this.floorSpot=null;this.dropTexture("down-arm"); /* 倒下中換場景：圖跟著場景收掉，拼出來的武器貼圖在這裡收 */
    this.atkPoseUntil=0;this.hurtUntil=0;
    this.setHeroBody(FORM_BODY["人"]);
    this.hero.setVelocity(0,0);
    this.restoreHeroIdle();
    this.heroShadow=this.add.ellipse(this.hero.x,GROUND_Y+6,54,12,0x000000,0.45).setDepth(3);
    this.syncHeroVisual();
    this.events.on("prerender",this.syncHeroVisual,this);
    this.events.once("shutdown",()=>{this.events.off("prerender",this.syncHeroVisual,this);this.clearBoomerang();this.trail=this.slashFx=this.slashRise=this.slashLast=this.weaponEdges=null});
    /* v31 地面/高台只從上方承接：走出斷橋邊緣直接掉下，
       不被地面側面碰撞推擠卡在洞邊彈跳；保留 collider 參照供同場景切房替換 */
    this.groundCollider=this.physics.add.collider(this.hero, this.grounds, null,
      ()=>this.hero.body.velocity.y>=-20&&this.hero.body.bottom<=GROUND_Y+14, this);
    /* 飛行時只有真的從上面落下才站住，貼著陽台邊緣平飛不會被側面卡住 */
    this.platformFromAbove=top=>{const b=this.hero.body;
      return b.velocity.y>=-20&&(this.flying?b.prev.y+b.height<=top+1:b.bottom<=top+14)};
    this.platformColliders=[];
    for(const zone of field?this.arenaPlatforms:[this.platformZone,...this.balconyZones]){
      const top=zone.body.top;
      this.platformColliders.push(this.physics.add.collider(this.hero, zone, null,
        ()=>this.platformFromAbove(top), this));
    }
    /* v23 鐵柵欄：霧穿過，其餘形態擋住（蝠可以從上面飛過） */
    this.physics.add.collider(this.hero, this.fenceZone, null,
      ()=>this.form!=="霧", this);
    const world=this.physics.world;
    world.on("worldstep",this.stepHeroMotion,this);
    world.on("worldstep",this.stepQuakeAir,this);
    this.events.once("shutdown",()=>{
      world.off("worldstep",this.stepHeroMotion,this);
      world.off("worldstep",this.stepQuakeAir,this);
    });

    /* 石像鬼等怪物（巡邏／追擊／攻擊 AI） */
    this.mobs = this.physics.add.group();
    if(this.tutorial)this.spawnMobs([[field?PIER_PRACTICE_X:620,"skeleton"]],true);
    else if(!field)this.spawnCorridorMobs();
    this.mobGroundCollider=this.physics.add.collider(this.mobs, this.grounds);this.physics.add.collider(this.mobs,this.fenceZone);

    /* 燭台（打破掉愛心） */
    this.candles = [];
    (field?[]:[320,900,1450,1950,2450,3040,3880]).forEach(cx=>this.addCandle(cx));
    this.heartsGroup = this.physics.add.group();
    this.heartGroundCollider=this.physics.add.collider(this.heartsGroup, this.grounds);
    this.physics.add.overlap(this.hero, this.heartsGroup, (hero, heart) => {
      const heal=Math.round((heart.getData("heal")||(heroLv()>=15?28:20))*(1+this.gear.heart));
      heart.destroy(); this.hearts++;
      this.hp = Math.min(this.maxhp, this.hp + heal);
      playSfx("heal");
      this.fxHeartFlash(hero.x,hero.y-34);
      this.floatText(hero.x, hero.y - 70, "+"+heal, "#ff9db0", 26, true);
      this.drawHud();
    });

    /* Boss：迷途信使（長廊盡頭，擲咒卷攻擊） */
    this.boss = this.physics.add.sprite(this.mode==="battle"?2950:3150, 318, this.bossSheets.idle||(bossV50?"boss-idle-v50":sheet), 0).setDepth(9);
    this.hdFit(this.boss,248);
    this.bossShadow=this.add.ellipse(this.boss.x,GROUND_Y+6,86,14,0x000000,.45).setDepth(3);
    this.boss.body.setAllowGravity(false);
    {const bs=this.boss.scaleX;this.boss.body.setSize(76/bs,150/bs);
     this.boss.body.setOffset((this.boss.frame.width-76/bs)/2,this.boss.frame.height-150/bs);}
    this.boss.setData({ hp: 120, dead: false });
    if(this.bossSheets.idle)this.boss.play("boss-idle"); /* 長廊裡的信使不出場，不載牠的圖 */
    this.boss.anims.timeScale=1;
    if(!field)this.tweens.add({ targets: this.boss, y: 330, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    this.letters = this.physics.add.group();
    this.letterHit = letter => { /* 碰不碰得到看受擊箱（hurtbox.js 的 stepHurt），不看 hero.body */
      const hero=this.hero;
      // 物理步早於場景 update，與近戰一樣先讀當幀的職技。
      this.readDashInput();
      /* 貼地赤焰燒到身體中線才算打中：輕點小跳的躲避窗約 0.4 秒。 */
      if(letter.urgent&&Math.abs(hero.body.center.x-letter.x)>BOSS_RULE.lowCore)return;
      const dmg=letter.eliteBolt?letter.dmg:this.guardDmg(letter.isBossLetter?BOSS_RULE.letterDamage:10),x=letter.x,before=this.hp;
      this.destroyLetter(letter); this.hurtHero(dmg, x);
      if(letter.isBossLetter)this.bossFight?.resolveLetter(letter,this.hp<before);
    };
    world.on("worldstep",this.stepHurt,this);
    this.events.once("shutdown",()=>world.off("worldstep",this.stepHurt,this));
    this.time.addEvent({ delay: 2400, loop: true, callback: () => this.bossThrow() });

    /* 房間門（探索核心）：走到門口，角色頭上出現符號時按上方向／上推搖桿進門 */
    this.doorSprites=(field?[]:DOORS).map(d=>this.hallDoor(d));
    this.eliteRingTexture();
    this.syncDoors();
    this.nearDoor=null;
    this.buildHeroMark();
    this.updateDoorPrompt();
    this.events.once("shutdown",()=>{$("skipPractice").hidden=true;$("scr-game").classList.remove("lesson");this.heroMark=null;this.unflashLesson();this.board=null;this.boardFade=null;this.sayParts=null;this.hallToken=null;this.hallReady=false;this.hallChest=null;this.hallFx=null;this.saying=null;this.sayQueue=null});
    /* 鏡頭 */
    this.cameras.main.setBounds(-this.padL, -this.rise, this.worldW+this.padL+this.padR, 540+this.rise);
    /* 手感優化：鏡頭跟隨：lerp 每幀依 delta 換算（60Hz 等效 0.08），90/120/144Hz 與掉幀時手感一致；
       roundPixels=false：整數吸附會在減速段讓背景一格一格跳、與人物亞像素位移互相抖動 */
    this.cameras.main.startFollow(this.hero, false, 0.08, 0.08);
    this.cameras.main.setDeadzone(72, 160);
    /* 一個畫面就放得下的房間：主角沒走進右側按鍵區以前鏡頭不動，整間和目標一次看得到 */
    if(this.padR&&this.worldW<=1170){this.cameras.main.setFollowOffset(290,0);this.cameras.main.setDeadzone(0,160)}
    if(typeof FieldRoom!=="undefined")FieldRoom.view(this);

    /* 輸入：方向鍵/WASD＋空白跳＋Z/J 攻擊（觸控走 BattleInput） */
    this.input.keyboard.disableGlobalCapture();
    /* v40 按鍵由全域 KeyInput 處理（可在設定重新綁定）；場景只保留旗標與讀取 */
    this.kbReady=true;
    /* 載入期間開了設定／說明、或切去地圖／主選單：場景完成建立後仍要維持暫停 */
    this.events.once("create",()=>{if(!canResumeExplore()&&phaserGame)phaserGame.scene.pause("Explore")});
    /* 手感優化：跳躍 Tap 旗標：鍵盤按下→放開若發生在同一幀內（isDown 會讀到 false），update 仍能消耗此旗標起跳 */
    this.kbJumpTap=false;this._cdPct=null;this._cdCooling=null;this._cdLabel=null;this._cdChain=null;this._hudTxt={};

    /* HUD */
    this.hudG = this.add.graphics().setScrollFactor(0).setDepth(50);
    this.hudT = this.add.text(216, 18, "", { fontSize: "20px", fontStyle: "bold",
      color: "#ffffff", stroke: "#000000", strokeThickness: 4 }).setScrollFactor(0).setDepth(51);
    this.drawHud();

    /* 3 分鐘計時（同步 DOM） */
    this.time.addEvent({ delay: 1000, loop: true, callback: () => {
      const bc=$("battleCountdown");if(this.mode!=="battle"){if(bc&&bc.textContent)bc.textContent="";return}
      if (this.ended || this.dead) return;
      this.timeLeft--;
      if(bc)bc.textContent = "戰鬥 " + String(Math.floor(Math.max(0, this.timeLeft) / 60)).padStart(2, "0") +
        ":" + String(Math.max(0, this.timeLeft) % 60).padStart(2, "0");
      if (this.timeLeft <= 0) this.finish("時間到，戰鬥結束");
    }});
    const missN=this.missing.filter(k=>!k.startsWith("fx-")&&!k.startsWith("hero42-")&&!/^door-.*-on$/.test(k)&&k!==sheet+"-charge").length;
    const missNote = missN ?
      "（" + missN + " 個素材尚未到位，已用色塊替代，不影響遊玩）" : "";
    if(!field)setMsg( st.name + " HP " + st.hp + " 攻擊 " + st.atk + " 暴擊 " +
      Math.round(st.crit * 100) + "%。"+(isDesktop()?kbSummary():"左手搖桿移動・右手職技、魔法、跳躍和攻擊・頭上出現「！」就往上推搖桿")+"；打破燭台掉愛心。" + missNote,
      !missN);
    this.syncFoes();
    this.hallNews();
    if(this.cfg.entryMessage)setMsg(this.cfg.entryMessage,true);
    if(this.cfg.safe)this.invulnUntil=this.time.now+2500; /* 從歇腳間深處的門出來，先站穩 */
    if(arena)this.bossFight=new BossFight(this);
    if(typeof CastleRun!=="undefined"&&(arena||!field||!zroom||zroom.arena))CastleRun.mobRoom=""; /* 去過歇腳間、守衛廳、關卡，也算離開 */
    if(!arena&&field)this.quest=this.cfg.questId==="rest"?new RestRoom(this):zroom?zroom.arena?(zroom.make?zroom.make(this):new SquareRoom(this)):new ZoneRoom(this,this.cfg.carry?{carry:this.cfg.carry,opening:this.cfg.opening,edge:true}:undefined):new QuestRoom(this,this.cfg.questId);
    if(this.cfg.buffTopic)this.activateKnowledgeBuff(this.cfg.buffTopic);
    if(this.mode==="explore"||castleOn()&&this.quest?.zoneId)loadWhenIdle(this);
    this.time.delayedCall(1600,()=>this.warmAirAttack()); /* 場面可操作後再補跳攻圖 */
    this.time.delayedCall(1200,()=>HeroDown.warm(this)); /* v94 倒地圖背景載入，沒載到就照舊轉倒 */
    this.time.delayedCall(300,()=>AudioSfx.prepare(S.job)); /* 場面出來就補齊音效：第一下揮擊、跳躍、命中都要是正式的聲音 */
    this.events.once("shutdown", () => { if (battleScene === this) battleScene = null; });
    this.game.events.once("postrender",()=>{
      if(!gameLost()){
        setBooting(false);bootDone();
        if((this.mode==="explore"||castleOn()&&typeof ZoneRoom!=="undefined"&&this.quest instanceof ZoneRoom)&&pendingJournalRoom){
          const id=pendingJournalRoom;pendingJournalRoom=null;
          /* 重新整理就續玩時分區程式還沒載到，slots.js 擋不掉分區的關：這裡再擋一次，不然之後走到任何分區房間又被拉回那一關 */
          if(castleOn()&&Castle.zoneByStage(id)){}else if(id==="rest")enterRest();else if(typeof startQuest==="function")startQuest(id);else roomFailed(id); /* 關卡沒載入完整（startQuest 在 quest.js，可能整支沒到）要跳「重新載入」，不能默默留在長廊 */
        }
      } /* 第一次有效畫出才算進場成功 */
    });
  }
  /* 正式戰場與探索關卡：沒有長廊的斷橋、柵欄與怪 */
  get openField(){return this.mode==="boss"||this.mode==="quest"}
  /* 封印戰答題、探索關卡對話與出題時、手上抱著東西時，職技、魔法、變身一律不收 */
  get handsOff(){return !!(this.bossFight?.locked||this.quest?.locked||this.carrying)}
  get carrying(){return typeof Carry!=="undefined"&&!!Carry.holding()}
  get flying(){return this.form==="蝙蝠"||this.form==="霧"}
  get practicing(){return this.tutorial&&!FOES.off}
  weapon(){return Talents.weapon(this.arm?.weapon||this.cfg.stats.weapon||WEAPONS.builder)}
  /* 目前拿的武器：g＝裝備資料、tune＝效果與數值、weapon＝調整後的三段普攻 */
  setArm(){
    const g=gearById(wornId("weapon",this.cfg.jobKey))||gearById("w-"+this.cfg.jobKey+"-0"),tune=Temper.tune(g.id);
    this.arm={g,tune,fx:tune?.fx||"",weapon:tuneWeapon(WEAPONS[this.cfg.jobKey],tune)};
  }
  /* v64 穿脫裝備立即生效：血量照原本的比例換算，不會因此倒下或回滿 */
  prepareWeapon(id){return this.loadSceneImage(weaponTexture(id,this.cfg.sheet),weaponFile(id,this.cfg.sheet))}
  applyGear(){
    const rate=this.maxhp?this.hp/this.maxhp:1,old=this.arm.g.id+(this.arm.tune?.temper||0);
    this.setArm();
    if(this.arm.g.id+(this.arm.tune?.temper||0)!==old){ /* 換武器：手上的招式先收掉，動作節奏換成新武器的 */
      this.clearClassActions();this.clearAttacks();this.clearQuake();this.empower=null;
      this.atkPoseUntil=0;this.comboStage=-1;this.comboQueued=false;this.atkBufferUntil=0;
      this.buildMotion();this.heroVisualFrame=null;this.restoreHeroIdle();
    }
    this.gear=gearMods();this.lvMul=levelMul(heroLv());this.maxhp=heroMaxHp(this.gear);
    if(!this.dead)this.hp=Math.max(1,Math.round(this.maxhp*rate));
    this.dressHero();this.syncHeroVisual();
    const id=this.arm.g.id,key=weaponTexture(id,this.cfg.sheet);
    if(!this.textures.exists(key))this.prepareWeapon(id).then(ok=>{
      if(ok&&battleScene===this&&this.arm.g.id===id&&this.hero?.active){this.dressHero();this.syncHeroVisual()}
    });
    this.drawHud();this.updateCooldownUI(); /* 魔法鍵上的耗魔跟著換 */
  }
  spellCost(){return Math.round((this.arm.tune?.magicCost||MAGIC[this.cfg.jobKey].cost)*this.gear.cost*Talents.cost())}
  spellCd(){return this.arm.tune?.magicCd||MAGIC[this.cfg.jobKey].cd}
  endHold(){
    const d=this.dash;
    if(!d?.hold)return;
    this.dash=null;this.actionLean=0;
    this.hero.setVelocityX(0);
    this.actionFx?.clear();
    this.clearChargeFx();
    this.gait.x=this.hero.body.center.x;this.gait.lean=0;
    this.restoreHeroIdle();
  }
  clearChargeFx(){
    this.chargeFx?.clear();this.chargeText?.setVisible(false);
    this.chargeFlames?.forEach(flame=>flame.setVisible(false));
    this.chargeGlow?.setVisible(false);this.chargeColumn?.setVisible(false);
  }
  finish(reason) {
    if (this.ended) return;
    this.ended = true;
    this.clearClassActions();this.clearAttacks();this.clearElites();
    endBattle({ reason, kills: this.kills, hearts: this.hearts, bossDown: this.bossDown });
  }
  update(time, delta) {
    if (!this.hero || this.ended) return;
    const dt=Math.min(delta||16,50);
    /* 落地偵測：空中→著地 → 落地幀+塵土（平台/地面皆以 body.bottom 為準） */
    const floorNow=this.hero.body.blocked.down||this.hero.body.touching.down;
    if(!this.fxWasFloor&&floorNow){
      const hard=this.hero.body.bottom-this.fallPeakY>220&&this.fxPrevVy>640;
      this.landUntil=time+150;this.jumpPhase="land";
      const inBridgeGap=!this.openField&&this.hero.x>DEMO.bridgeGap[0]+4&&this.hero.x<DEMO.bridgeGap[1]-4;
      if(!this.dead&&this.form!=="霧"&&!inBridgeGap&&time>=(this.suppressLandUntil||0)&&this.fxPrevVy>185)
        playSfx("land",{hard});
      if(hard||this.fxPrevVy>270){
        const by=this.hero.body.bottom;
        this.fxDust(this.hero.x,by+3,hard?1.7:1.3,hard?.9:.7);
        this.fxBurst(this.hero.x,by-4,{n:hard?12:7,dir:-Math.PI/2,spread:2.5,
          speed:[40,170],grav:330,colors:[0xaeb8dd,0x8a93b8],blend:"NORMAL",ttl:[300,620]});
        if(hard)this.fxShake(110,.0035);this.landSquashUntil=time+110;
        if(time<(this.jumpBufferUntil||0))this.coyoteUntil=time+110;
      }
    }
    if(floorNow){this.fallPeakY=this.hero.body.bottom;
      if(!this.dead)this.floorSpot={x:this.hero.x,y:this.hero.body.bottom};
      if(this.airJumped&&this.hero.body.velocity.y>=0){this.airJumped=false;this.airPoseUntil=0;this.airSpinAt=-1e9}}
    if(floorNow&&time>this.landUntil&&this.jumpPhase==="land")this.jumpPhase=null;
    this.fxWasFloor=floorNow;this.fxPrevVy=this.hero.body.velocity.y;
    const cam = this.cameras.main;
    const l=1-Math.pow(1-.08,dt/16.667),k=this.wolfCamera(dt); /* k＝狼急速時鏡頭跟緊的程度，平常是 0 */
    cam.lerp.set(k?1-Math.pow(1-(.08+.5*k),dt/16.667):l,l);
    cam.followOffset.x+=(-(110+(this.fxReduced?0:130*k))*this.face-cam.followOffset.x)*(1-Math.exp(-dt/(280-200*k))); /* 手感優化：跟隨 lerp 與幀率無關（60Hz=0.08） */
    this.bgFar.tilePositionX = cam.scrollX * 0.2;
    if(this.bgMid)this.bgMid.tilePositionX = cam.scrollX * 0.5;
    if(this.bgFore)this.bgFore.tilePositionX = cam.scrollX * 1.2;
    if(this.heroShadow){this.heroShadow.x=this.hero.x;
      const hgt=Math.max(0,GROUND_Y-this.hero.body.bottom);
      this.heroShadow.setScale(Math.max(.4,1-hgt/420));
      this.heroShadow.setAlpha(Math.max(.15,.45-hgt/900))}
    if (this.dead) { this.fxUpdate(time,delta); /* 倒下後特效照樣散開，不能卡在原地疊成一團白 */ if (typeof Passage !== "undefined") Passage.clearHits(this.quest); HeroDown.step(this,time); return; } /* 起身可能當場換房，一定放最後 */
    this.stepHall(delta);
    if(this.demoSigns)this.demoSigns.forEach(t=>{const vx=t.x-cam.scrollX;t.setVisible(vx>t.width/2+6&&vx<1164-t.width/2)}); /* v28 示範牌半截字隱藏 */
    this.updateDoorPrompt();
    /* v23 無變身到期：只耗魔（見下方魔力結算） */

    const st = this.cfg.stats;
    const rooted=!!this.quest?.rooted,axis=rooted?0:this.moveAxis(); /* 在月光泉補血時站定 */
    const left = axis<-.05, right = axis>.05;
    const jump = !rooted&&(KeyInput.isDown("jump") || BattleInput.jump);
    const jumpTapped=!rooted&&(this.kbJumpTap||BattleInput.jumpTap); /* 手感優化：同幀內按下又放開的短按也算一次起跳 */
    this.kbJumpTap=false;BattleInput.jumpTap=false;
    /* 攻擊改邊緣觸發：連段要一下一下按，取消窗排隊才有意義（鍵盤 Z/J 本來就是 keydown） */
    const attackTap=BattleInput.attackTap;
    const atkPressed=attackTap||(BattleInput.attack&&!this.prevAttackInput);
    const attackFace=attackTap===-1||attackTap===1?attackTap:this.attackDirection();
    this.prevAttackInput=BattleInput.attack;BattleInput.attackTap=BattleInput.used=false;
    const jumpEdge=jumpTapped||(jump&&!this.prevJump);
    this.updateHold(time,jumpEdge||atkPressed);
    this.readMagicInput();
    this.actionFx.clear().setAlpha(1);this.effortFx.clear();this.actionLean=0;
    const wasFrozen=!!this.quakeFreeze; /* 按下時仍在停格：這一幀剛好走完停格也要算 */
    this.updateMagicPose(time);
    this.updateStarShow(time);
    this.updateBlinkFx();
    this.updateQuake(time);
    if((wasFrozen||this.quakeFreeze)&&this.cast){ /* 停格中的按鍵排隊：收招後接上 */
      if(atkPressed){this.atkBufferUntil=this.cast.end+160;this.bufferedAttackFace=attackFace;}
      if(jumpEdge)this.jumpBufferUntil=this.cast.end+130;
    }
    this.readDashInput(jumpEdge||atkPressed);
    const classAction=this.dash||this.cast;
    if(this.dash)this.tutAdvance(3);
    if(classAction){this.gait.x=this.hero.body.center.x;this.gait.lean=0}
    if(!classAction&&(left||right))this.tutAdvance(0);
    if(!classAction&&(jump||jumpTapped)&&floorNow)this.tutAdvance(1);

    const fst=formStats(this.form);
    const buffActive=time<(this.knowledgeBuffUntil||0);
    let speed = st.speed * 80 * (fst?fst.speedMul:this.gear.speed) * (buffActive?1.10:1);
    if(this.knowledgeAura){
      this.knowledgeAura.setVisible(buffActive&&!this.dead);
      if(buffActive){
        this.knowledgeAura.setPosition(this.hero.x,this.hero.y-52);
        const pulse=1+Math.sin(time/160)*.07;
        this.knowledgeAura.setScale(pulse,pulse).setAlpha(.28+Math.sin(time/180)*.08);
      }
    }
    const onFloor=this.heroOnFloor();
    if(!classAction&&time>=this.atkPoseUntil&&Math.abs(axis)>.1)this.face=Math.sign(axis);
    if(atkPressed)this.attack(attackFace);
    if(!this.autoForm&&!classAction&&!this.lunge?.active){
      const groundedAtk=onFloor&&this.form==="人"&&time<this.atkPoseUntil;
      if(groundedAtk){
        this.hero.setVelocityX(0);
      }else{
        const targetVx=axis*speed, curVx=this.hero.body.velocity.x;
        const turning=axis!==0&&Math.sign(axis)!==Math.sign(curVx)&&Math.abs(curVx)>40;
        const rate=turning?(onFloor?7800:2600):axis!==0?(onFloor?3400:2100):(onFloor?2600:1300);
        const accel=rate*dt/1000;
        const step=Math.max(-accel,Math.min(accel,targetVx-curVx));
        this.hero.setVelocityX(curVx+step);
      }
    }

    /* 連段排隊與冷卻提示共用同一取消窗。 */
    if(this.comboQueued&&this.comboCanContinue(time)){
      this.startComboStage(this.comboStage+1,this.bufferedAttackFace);
    }else if(this.atkBufferUntil&&!this.cast&&time<this.atkBufferUntil&&time-this.lastAtk>=this.weapon().cd&&
             (this.form!=="人"||time>=this.comboRestUntil)){
      this.atkBufferUntil=0;this.attack(this.bufferedAttackFace);
    }
    if(this.form==="人"&&time<this.atkPoseUntil)this.updateHeroAttackFrame(time);
    this.drawEffort(time);
    this.updateAttacks(time);
    this.updateBoomerang(time);this.drawTrail(time);this.drawSlashes(time);this.gearUpdate(time);
    if(this.comboStage>=0&&time>this.comboGraceUntil&&time>this.comboStageEnd){
      this.comboStage=-1;this.comboQueued=false;}
    if(!this.autoForm)this.wolfRamCheck(time);
    this.collectShards();

    if(onFloor&&!classAction)this.coyoteUntil=time+110;
    const jumpPressed = !classAction&&((jump && !this.prevJump)||jumpTapped);
    if(jumpPressed)this.jumpBufferUntil=time+130;
    this.prevJump=jump;
    if(!classAction&&time>this.lockUntil)this.heroLean=Phaser.Math.DegToRad(
      Phaser.Math.Clamp(this.hero.body.velocity.x/90,-4,4)*(onFloor?1:.5));

    /* ===== 形態移動 ===== */
    this.batRising=false;
    if(this.autoForm&&!this.passageWait){ /* 換房等圖時狼衝凍住，不前進也不結束 */
      const af=this.autoForm,fromX=this.hero.x;
      this.face=af.face;
      if(af.form==="狼"){
        af.done=this.stepWolfDash(af,time,speed,delta);this.face=af.face;
      }
      if(this.autoForm===af){this.hero.setVelocity(0,0);this.syncHeroBody()} /* 撞 Boss 受傷已變回人形時，保留擊退 */
      if(af.form==="狼"&&this.autoForm===af&&!this.wolfStumble(af,fromX))this.wolfRamCheck(time,fromX);
      if(this.autoForm!==af);/* 撞到怪受傷，已經變回人形 */
      else if(af.done){
        if(af.ranRush)this.invulnUntil=Math.max(this.invulnUntil,time+WOLF_RUN.grace); /* 急速剛停下，留一點時間站穩，不會一變回人就挨打 */
        this.revertForm("auto");
      }
      else this.playFormAnim();
    }
    if (this.flying) {
      this.flyStep(time,dt,fst);
    } else if (!this.autoForm) {
      this.hero.body.setAllowGravity(true);
      const canJump=!this.cast&&(onFloor||time<(this.coyoteUntil||0));
      const human=this.form==="人";
      if(canJump&&time<(this.jumpBufferUntil||0)){
        this.jumpBufferUntil=0;this.coyoteUntil=0;
        playSfx("jump",{form:this.form});
        this.jumpPhase="air";this.jumpCut=!jump;
        this.hero.setVelocityY(-(human?this.quest?.data?.jumpV||HUMAN_JUMP.velocity:580)*(jump?1:JUMP_TAP_MUL)); /* jumpV：機關房自己定跳多高（台階尺寸照它排） */
        if(human){this.warmAirAttack();this.jumpStretchUntil=time+70;
          if(onFloor){this.takeoffAt=time;this.takeoffY=this.hero.y}}
        this.fxDust(this.hero.x,this.hero.body.bottom+3,1,.55);
      }else if(human&&jumpPressed&&!canJump&&!this.airJumped&&!this.cast&&!this.carrying&&!this.quest?.data?.noAirJump&&airJumpUnlocked()&&time>=this.hurtUntil&&!this.landingSoon()){
        this.airJump(time,jump); /* v60 二段跳：空中再按一次，落地才會恢復 */
      }
      if(!jump&&!onFloor&&this.hero.body.velocity.y<-(human?280:220)&&!this.jumpCut){
        this.jumpCut=true;this.hero.setVelocityY(this.hero.body.velocity.y*JUMP_TAP_MUL);
      }
      const vy=this.hero.body.velocity.y;
      if(human){
        const gravity=!onFloor&&jump&&!this.jumpCut&&Math.abs(vy)<90?HUMAN_JUMP.apexGravity
          :vy>0?HUMAN_JUMP.fallGravity:HUMAN_JUMP.riseGravity;
        this.hero.body.setGravityY(gravity-WORLD_GRAVITY);
      }else this.hero.body.setGravityY(vy>0?520:0);
    }

    if(!this.skillUiAt||time-this.skillUiAt>150){this.skillUiAt=time;updateSkillUI()}
    if(this.dash)this.updateDashPose();
    else if(this.carrying&&Carry.pose(this,floorNow)){} /* 抱著東西：跳躍用站姿，走路四格 */
    else if(!this.cast&&time>=this.atkPoseUntil&&time>this.hurtUntil){
      const walking=Math.abs(this.hero.body.velocity.x)>12;
      if(this.form!=="人")this.playFormAnim();
      else if(this.jumpPhase==="land"&&time<this.landUntil-(walking?80:0)&&(!walking||this.jumpTilts))this.setJumpFrame(5); /* 鑑定師跑著落地也先蹲一下再起步 */
      else if(!onFloor||this.hero.body.velocity.y<0)this.setJumpFrame(V23Logic.jumpFrame(this.hero.body.velocity.y,null));
      else this.updateGait(dt,floorNow,speed);
    }
    if(!floorNow||this.form!=="人"||time<this.atkPoseUntil||time<this.hurtUntil){
      this.gait.x=this.hero.body.center.x;
      this.gait.lean=0;
    }
    if(typeof SfxWorld!=="undefined")SfxWorld.wolf(this);

    /* v31 世界左右邊界夾制：往左走到底停住，不出界/不被相機甩掉（邊緣換房交由 quest.checkEdge 先接手） */
    if(this.quest?.checkEdge?.(time,dt,axis))return;
    if(this.hero.x<this.worldL+36||this.hero.x>this.worldW-36){
      this.hero.setPosition(Phaser.Math.Clamp(this.hero.x,this.worldL+36,this.worldW-36),this.hero.y);
      if((this.hero.x<=36&&this.hero.body.velocity.x<0)||
         (this.hero.x>=this.worldW-36&&this.hero.body.velocity.x>0))this.hero.setVelocityX(0);
      this.syncHeroBody();}
    /* 斷橋掉坑救援：送回橋頭不扣血（v31 提早觸發、靴底貼地落點、不再空中掉落） */
    if(!this.openField&&this.hero.body.center.x>DEMO.bridgeGap[0]+4&&this.hero.body.center.x<DEMO.bridgeGap[1]-4&&
       this.hero.body.bottom>GROUND_Y+30){
      if(this.autoForm)this.revertForm("auto");
      this.clearClassActions();this.jumpBufferUntil=0;this.coyoteUntil=0;
      this.jumpPhase=null;this.landUntil=0;
      this.fxWasFloor=true;this.fxPrevVy=0;this.fallPeakY=GROUND_Y;this.suppressLandUntil=time+320;
      this.hero.setPosition(DEMO.bridgeCheckpoint,GROUND_Y);
      this.hero.setVelocity(0,0);this.syncHeroBody();
      this.restoreHeroIdle();
      this.fxPillar(DEMO.bridgeCheckpoint,.9);
      setMsg("掉下斷橋了，讀檔回橋頭，不扣血。用狼衝，或變蝠後"+(isDesktop()?"按住 "+KeyInput.first("right"):"推搖桿往右")+"飛過去。");
    }
    /* 防掉地板下（斷橋缺口與飛行形態除外） */
    if(this.hero.body&&!this.flying&&
       !(!this.openField&&this.hero.x>DEMO.bridgeGap[0]&&this.hero.x<DEMO.bridgeGap[1])&&!this.quest?.overGap?.(this.hero.x)&&
       this.hero.body.bottom>GROUND_Y+6&&this.hero.body.velocity.y>=0&&
       this.hero.body.bottom<GROUND_Y+75){
      this.hero.y-=this.hero.body.bottom-GROUND_Y; this.hero.setVelocityY(0);
      this.syncHeroBody();}
    /* 怪物 AI */
    if(this.eliteDrawn){this.eliteG?.clear();this.eliteDrawn=false}
    this.mobs.getChildren().forEach(m => {
      if (m.getData("dead") || !m.body || !m.body.enable) return;
      if (m.getData("fly")&&!this.quakeAir.has(m)) m.setVelocityY(m.elite?this.eliteFloat(m):Math.sin(this.time.now/420+m.getData("phase"))*36);
      if(m.elite)this.lookElite(m);
      const stone=typeof STONE_FOES!=="undefined"?STONE_FOES[m.getData("kind")]:null;
      m.setAngle(stone||m.more?0:Math.sin(this.time.now/460+m.getData("phase"))*2.2+(m.lean||0));
      {const sh=m.getData("shadow");if(sh){sh.x=m.x;sh.setAlpha(m.getData("fly")?.25:.42)}}
      {const hb=m.getData("hpBg"),hf=m.getData("hpFill"),wt=m.getData("warnTxt");
        const hpLeft=(m.getData("hpUntil")||0)-time;
        const showHp=hpLeft>0&&m.getData("hp")>0;
        const hpAlpha=showHp?(hpLeft<500?Math.max(0,hpLeft/500):1):0;
        const barY=m.y-(m.getData("barDY")??(m.getData("fly")?64:74));
        if(hb){hb.setVisible(showHp).setAlpha(hpAlpha*.94).setPosition(m.x,barY)}
        if(hf){const pct=Math.max(0,Math.min(1,m.getData("hp")/(m.getData("maxhp")||40)));
          hf.setVisible(showHp).setAlpha(hpAlpha).setPosition(m.x-22,barY).setDisplaySize(Math.max(1,44*pct),4)}
        const showWarn=foeWarns(m)&&(m.elite.act?m.elite.act.stage==="wind":time<(m.getData("telegraphUntil")||0)); /* 驚嘆號也只給菁英 */
        if(wt){wt.setVisible(showWarn).setPosition(m.x,barY-(m.elite?44:20))}
        this.weakIcon(m,showHp,hpAlpha,barY)}
      if(this.time.now<m.getData("appearUntil")){m.setVelocityX(0);return}
      const slow=time<(m.getData("slowUntil")||0)?.6:1; /* 寒霜重錘：動作慢四成，身上結一層淡藍 */
      if(slow<1){m.setData("iced",true);if(!m.isTinted)m.setTint(0x9fdcff)}
      else if(m.getData("iced")){m.setData("iced",false);if(m.tintTopLeft===0x9fdcff)m.clearTint()}
      if(m.getData("gold")){Treasure.stepImp(this,m,dt);return} /* v94 金色信鬼：只逃不打（treasure.js） */
      if(stone){this.stepStoneFoe(m,time,dt,slow,stone);return}
      if(m.more){this.stepMoreFoe(m,time,dt,slow);return}
      if(m.elite&&this.stepElite(m,time,dt,slow))return;
      if (time < m.getData("lockUntil")) return;
      if(m.getData("kind")==="grimoire"&&this.stepCaster(m,time,slow))return; /* v94 遠距魔書（encounters.js） */
      const dx = this.hero.x - m.x, adx = Math.abs(dx);
      const T=this.mobTune?.(m),ready=time-m.getData("lastAtk")>(T?T.gap:900)*this.foeGap()/slow; /* v94 房裡小怪的兇度（encounters.js）；v97 難度與區域（difficulty.js） */
      if (m.getData("practice") && adx < 150) {
        m.setVelocityX(dx>0?-34:34); m.setFlipX(dx<0); m.play(m.getData("pre")+"-walk", true);
      } else if (adx < (T&&ready?T.strike:78) && this.heroInReach(m,7)) {
        m.setVelocityX(0); m.setFlipX(dx > 0);
        if (ready && (m.getData("practice")||this.canWarn(m,time))) {
          if(T)m.setVelocityX((Math.sign(dx)||1)*T.lunge*slow);
          /* gargoyle 保留 210ms 攻擊判定以維持架構師 240ms 爆衝無敵窗（tests/dash.cjs）；其餘小怪使用 320ms 預警 */
          const atkDelay=m.getData("pre")==="gargoyle"?210:320;
          const swing=m.swing=(m.swing||0)+1; /* 被打斷就換號，這一下不算（flinch.js） */
          m.setData("lastAtk", time);
          m.setData("telegraphUntil", time + atkDelay);
          if(foeWarns(m))m.setTint(0xff8088);
          m.play(m.getData("pre")+"-attack", true);
          m.setData("lockUntil", time + atkDelay + 140);
          this.time.delayedCall(atkDelay, () => {
            if(m.swing!==swing)return;
            if (m.active&&!m.getData("dead")) m.clearTint();
            if (m.body?.enable && Math.abs(this.hero.x - m.x) < (T?T.hit:88) && this.heroInReach(m,15)){
              /* Phaser 計時器早於場景 update。命中這一幀已收到的職技要先判，仍受冷卻與攻擊鎖限制。 */
              this.readDashInput();
              this.hurtHero(this.foeDmg(m.elite?.dmg||(T?T.dmg:8)), m.x);
            }
          });
        }
      } else if (adx < (T?T.chase:340)) {
        const dir = Math.sign(dx) || 1;
        m.setVelocityX(dir * (T?T.speed:98) * slow); m.setFlipX(dir > 0); m.play(m.getData("pre")+"-walk", true);
      } else {
        let dir = m.getData("dir");
        if (m.x < m.getData("home") - 140) dir = 1;
        if (m.x > m.getData("home") + 140) dir = -1;
        m.setData("dir", dir);
        m.setVelocityX(dir * 55 * slow); m.setFlipX(dir > 0); m.play(m.getData("pre")+"-walk", true);
      }
    });
    this.stepFoeShots?.(time,dt);
    if (this.boss && !this.boss.getData("dead") && !this.bossFight && !this.quest)
      this.boss.setFlipX(this.hero.x > this.boss.x);
    if(this.bossFight){
      if(this.bossFight.phase==="break"&&this.bossFight.attack?.type==="rest")this.boss.setFlipX(this.hero.x>this.boss.x);
      this.bossFight.update(time,dt);
    }
    this.quest?.update(time,dt);
    if(!classAction&&onFloor&&(left||right)&&time-this.fxLastDust>(this.form==="狼"?130:230)){
      this.fxLastDust=time;
      this.fxDust(this.hero.x-this.face*20,this.hero.body.bottom+3,this.form==="狼"?1.15:.8,.42);
    }
    /* v23 魔力結算：人+8/s、狼+15/s、蝠上升/平飛分開扣、霧持續扣；耗盡變回人形 */
    const charge=this.dash?.hold==="charge"&&this.holdActive(time)?this.dash.skill.rate:0;
    const af=this.autoForm,wolfDrain=af?.form==="狼"&&af.hold&&!af.bounce&&time>=af.until?-fst.drain:0; /* 狼衝起步不耗魔，按住續衝才耗 */
    const manaRate=af?wolfDrain:V23Logic.manaRate(this.form,fst,this.batRising)+(this.form==="人"?this.gear.regen:0)+charge;
    const manaBefore=this.mana;
    this.mana=Math.max(0,Math.min(100,this.mana+manaRate*Math.min(delta||16,250)/1000));
    Talents.update(this);
    if(charge)this.updateChargeText(this.dash,time,this.mana-manaBefore);
    if(this.mana<=0&&this.flying)this.revertForm("mana");
    this.updateCooldownUI();
    this.updatePersistentHud();
    this.fxUpdate(time,delta);
  }
  /* 進場時擺好怪物與守衛：只有獎勵戰與封印戰看得到守衛 */
  syncFoes(){
    if(!this.mobs||!this.boss||!this.letters)return;
    this.mobs.getChildren().forEach(m=>{
      m.setVisible(!FOES.off);m.getData("shadow").setVisible(!FOES.off);
      m.body.enable=!FOES.off&&!m.getData("dead");
      if(m.elite)this.lookElite(m,FOES.off);
    });
    if(this.quest){if(!QuestUi.open)this.quest.tip();this.updatePersistentHud();updateSkillUI();return}
    const on=this.mode==="battle"||this.mode==="boss";
    this.boss.setVisible(on);this.boss.body.enable=on&&!this.boss.getData("dead");this.bossShadow.setVisible(on);
    this.tutMsg();this.updatePersistentHud();updateSkillUI();
  }
  updatePersistentHud(){
    const roomEl=$("hudRoom"),goalEl=$("hudGoal");if(!roomEl)return;
    const near=this.nearDoor,cache=this._hudTxt||(this._hudTxt={});
    /* 手感優化：textContent 同值也會重建文字節點；改為變動才寫 */
    const put=(key,el,txt)=>{if(el&&cache[key]!==txt){cache[key]=txt;el.textContent=txt}};
    const showRoom=name=>{
      if(!name||this._bannerName===name)return;
      this._bannerName=name;showRoomBanner(name);
    };
    syncExploreDim();
    if(this.mode==="boss"){put("room",roomEl,"迷途信使 封印戰");put("goal",goalEl,this.bossFight?.stage>=0?"目標：完成第"+BOSS_STAGE.num[this.bossFight.stage]+"階段":"目標：封印完成");put("clues",$("hudClues"),"線索 "+S.clues.length);const rb=$("roomBanner");if(rb)rb.hidden=true;return}
    if(this.mode==="quest"){put("room",roomEl,this.quest?.roomName||"");put("goal",goalEl,this.quest?.goal()||"");put("clues",$("hudClues"),this.quest?.clueText?.()??"線索 "+S.clues.length);showRoom(this.quest?.roomName||"");return}
    const locName=this.mode==="battle"?"戰鬥獎勵":"信使長廊";
    put("room",roomEl,near?(near.id==="boss"?"Boss：迷途信使":near.id==="rest"?"歇腳間":near.id==="chest"?"尾端寶箱":ROOMS.find(r=>r.id===near.id).name):locName);
    showRoom(locName);
    const buffLeft=Math.max(0,Math.ceil(((this.knowledgeBuffUntil||0)-this.time.now)/1000));
    put("goal",goalEl,(this.mode==="battle"?(this.bossDown?"守衛已擊退":"守衛 HP "+this.boss.getData("hp")):this.practicing?"目標：練習戰鬥（可略過）":
      this.hero&&this.hero.x>DEMO.x?"目標：示範區 斷橋→柵欄→高台":
      "目標：點亮 "+S.lit.length+"/5 房"+(S.lit.length>=5?"，挑戰 Boss":""))+(buffLeft>0?" · ✦知識之力 "+buffLeft+"s":""));
    put("clues",$("hudClues"),"線索 "+S.clues.length);
  }
};
