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
  preload() {
    const sheet = this.cfg.sheet;
    this.load.off("loaderror").off("progress").off("filecomplete").off("load").off("fileprogress"); /* 重進場景時 loader 沿用，不重複註冊 */
    this.releaseOtherHeroes(); /* 先釋放前一位角色，再載入新角色 */
    this.load.on("progress", v => {
      setMsg("載入戰鬥素材中… " + Math.round(v * 100) + "%");
    });
    const loadImg = (key, path) => { if (!this.textures.exists(key)) this.load.image(key, path); };
    /* 舊版動作圖：sheet 已經建好就不必重載原條 */
    const loadStrip=(action,dir)=>{
      if(!this.textures.exists(sheet+"-"+action+"-sheet"))loadImg(sheet+"-"+action+"-strip",HeroPack.file("assets/"+dir+"/"+sheet+"-"+action+".webp"));
    };
    /* 某個 action 的新圖用不了時，補上它退回時要用的舊圖 */
    const loadOld=action=>{
      if(action==="run"){loadStrip("walk","hd20");return}
      if(action!=="quake")loadStrip("attack","hd20");
      loadStrip("attack2","hd23"); /* 舊 12 幀只在新圖用不了時才載 */
    };
    /* 新圖要載完才能驗證；404 走 loaderror、HTTP 200 損毀 WebP 走 onProcessError（不觸發 loaderror/filecomplete），
       兩者都在 fileProcessComplete 結束載入之前補排舊圖，讓同一輪 loader 完成退回。 */
    const pending=new Map();
    const settle=key=>{
      const action=pending.get(key);
      if(!action)return;
      pending.delete(key);
      if(!this.hasNewMotion(action))loadOld(action);
    };
    this.load.on("loaderror", f => { this.missing.push(f.key); settle(f.key); });
    this.load.on("filecomplete", settle);
    this.load.on("load", file => {
      if(!pending.has(file.key))return;
      const prev=file.onProcessError;
      file.onProcessError=function(){
        settle(this.key);
        prev.call(this);
      };
    });
    /* quest 自帶背景，僅長廊／獎勵戰／Boss 載入石牆 */
    if(this.cfg.mode!=="quest")["raw-bg-far","raw-bg-mid","raw-bg-fore"].forEach(k=>{
      if(!this.textures.exists(k+"-seamless"))loadImg(k,"assets/hd12/corridor-"+k.slice(7)+".webp");
    });
    else{
      for(const k of ["raw-bg-far-seamless","raw-bg-mid-seamless","raw-bg-fore-seamless","bg-far","bg-mid","boss-messenger"])this.dropTexture(k);
      for(const a of ["idle","attack","hurt","die"]){if(this.anims.exists("boss-"+a))this.anims.remove("boss-"+a);this.dropTexture("boss-"+a+"-motion")}
      for(const k of this.textures.getTextureKeys())if(/^(door-(lit|boss|lock|gate|hall|map|sort|reply|rest)(-on)?|sign-stone|deco-.*|chest-(shut|open)|fence-iron)$/.test(k))this.dropTexture(k);
    }
    if(!S.tutorialDone&&!this.textures.exists(LESSON_STONE))loadImg(LESSON_STONE,LESSON_STONE_URL);
    loadImg("raw-floor", "assets/hd13/floor-hd.webp");
    if(this.cfg.jobKey==="builder")for(const [k,w,h] of [["rock",256,320],["chunk",128,128],["dust",384,256]]) /* v75 大地之鎚：手繪岩柱、碎石、塵土（缺檔時退回程式畫的碎石） */
      if(!this.textures.exists("fx-quake-"+k))this.load.spritesheet("fx-quake-"+k,"assets/hd75/fx-quake-"+k+".webp",{frameWidth:w,frameHeight:h});
    if(this.cfg.jobKey==="appraiser"){
      for(const k of ["orb","shard"])if(!this.textures.exists("fx-"+k))loadImg("fx-"+k,"assets/hd59/fx-"+k+".webp");
      for(const [k,w,h] of STAR_ART)if(!this.textures.exists("fx-star-"+k))this.load.spritesheet("fx-star-"+k,STAR_DIR(k)+"fx-star-"+k+".webp",{frameWidth:w,frameHeight:h}); /* v76 星落：星陣、巨星、爆光（缺檔時改用柔光圖） */
      if(!this.textures.exists("fx-magic-hit"))this.load.spritesheet("fx-magic-hit","assets/hd59/fx-magic-hit.webp",{frameWidth:384,frameHeight:384});
    }
    if(!this.textures.exists("fx-hit-hd"))this.load.spritesheet("fx-hit-hd","assets/hd14/fx-hit-hd.webp",{frameWidth:384,frameHeight:384});
    loadImg("door", "assets/hd94/props/door.webp");
    if(this.cfg.mode==="explore"||(this.cfg.mode==="battle"&&!castleOn())){
      loadImg("door-lit", "assets/hd27/door-lit.webp");
      loadImg("door-boss", "assets/hd27/door-boss.webp");
      hallLoad(loadImg);
    }
    /* v42 待機圖換了尺寸，路徑一定要跟著換：舊版 service worker 對同一路徑會一直給舊圖（版號參數無效） */
    loadImg(sheet, HERO_STAND_DIR(sheet) + sheet + "-idle.webp");
    loadStrip("hurt",HERO_HURT_DIR(sheet)); /* v20 同人多幀 */
    /* v23 hd23：跳躍6幀/攻擊12幀/變身8幀（缺圖走 fallback，不覆蓋 hd23） */
    loadStrip("jump",HERO_JUMP_DIR(sheet));
    if(CHARGE_ASSETS[sheet])loadImg(sheet+"-charge",CHARGE_ASSETS[sheet]);
    if(GUARD_ASSETS[sheet])loadImg(sheet+"-guard",GUARD_ASSETS[sheet]);
    if(HAMMER_ASSETS[sheet])loadImg("fx-hammer-"+sheet.slice(-1),HAMMER_ASSETS[sheet].file); /* v51 揮鎚殘影用的鎚頭（缺檔只少殘影） */
    const weapon=wornId("weapon",this.cfg.jobKey);
    loadImg(weaponTexture(weapon,sheet),weaponFile(weapon,sheet));
    /* v42 新動作圖：只載選定角色、且 HERO_MOTION 已填 new 資料的 action（格狀 512×512） */
    for(const [action,entry] of Object.entries(HERO_MOTION[sheet.slice(5)]||{})){
      const key="hero42-"+sheet.slice(5)+"-"+action;
      if(entry.new&&!this.textures.exists(key)){
        pending.set(key,action);
        const src=motionFile(sheet.slice(5),action);
        if(HeroPack.of(src))this.load.image(key,HeroPack.file(src));else this.load.spritesheet(key,src,{frameWidth:512,frameHeight:512});
      }else if((entry.new||entry.old)&&!this.hasNewMotion(action))loadOld(action); /* 這一職沒有的動作（架構師、鑑定師的地裂）不必載舊圖 */
    }
    for(const [form,path] of Object.entries(FORM_ASSETS)){
      if(!this.textures.exists("form-"+form+"-sheet")&&S.tutorialDone&&relicUnlocked(form)){ /* 練習課不教變身：新手的變身圖等走出第一步再抓（hallLate） */
        loadImg("raw-form-"+form,HeroPack.file(path));
        this.load.on("loaderror",file=>{
          if(file.key==="raw-form-"+form)loadImg(form,"assets/hd12/"+form+".webp")
        });
      }
    }
    if(typeof FOE_ART!=="undefined"){
      this.loadFoes(loadImg);
      this.load.on("loaderror",file=>{
        const kind=file.key.match(/^foe-(\w+?)(-s)?$/)?.[1],backup=FOE_BACKUP[kind];
        if(backup)loadImg(...backup)
      });
    }
    if(typeof Zones!=="undefined")Zones.releaseOthers(this,this.cfg.zone);
    if(this.cfg.mode==="quest")for(const [k,f] of this.cfg.zone?Zones.textures(this.cfg.zone):Object.entries(questTexMap(this.cfg.questId)))loadImg(k,f);
    if(this.cfg.mode==="boss"){
      for(const n of BOSS_ART.names){
        const key="boss-"+n+"-v50";
        if(!this.textures.exists(key))this.load.spritesheet(key,"assets/hd50/boss-messenger-"+n+".webp",{frameWidth:BOSS_ART.cell,frameHeight:BOSS_ART.cell});
      }
      for(const k of ["scroll","flame"])loadImg("fx-boss-"+k,"assets/hd62/fx-boss-"+k+".webp");
      if(typeof BOSS_HD82_ART!=="undefined"&&BOSS_HD82_ART.ready){
        for(const [k,f] of [["boss-shield-rune",BOSS_HD82_ART.shield],["boss-seal-altar",BOSS_HD82_ART.altar],["boss-seal-gem",BOSS_HD82_ART.gem],["boss-ledge-stone",BOSS_HD82_ART.ledge]])
          if(f&&!this.textures.exists(k))this.load.image(k,f);
      }
    }
    if((this.cfg.mode==="boss"||this.cfg.mode==="battle")&&!["idle","attack","hurt","die"].every(a=>this.textures.exists("boss-"+a+"-motion")))loadImg("boss-messenger","assets/hd12/boss-messenger.webp");
    loadImg("heart","assets/hd12/heart.webp");
    if(!this.textures.exists("candle"))loadImg("raw-candle","assets/hd94/props/candle-strip.webp"); /* v94 舊燭台去背壞掉、在亮背景上是一塊橘色方塊 */
    /* v12: FX 改平滑 canvas 程序化（fxInit fallback），撤低解析像素 FX 圖 */
    this.guardLoad();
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
    this.ensureSheet("heart", 1, 48, FB.heart);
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
    this.floorTiles=[];this.buildFloor(spans);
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
  }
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
  }
  /* 正式戰場與探索關卡：沒有長廊的斷橋、柵欄與怪 */
  get openField(){return this.mode==="boss"||this.mode==="quest"}
  /* 封印戰答題、探索關卡對話與出題時、手上抱著東西時，職技、魔法、變身一律不收 */
  get handsOff(){return !!(this.bossFight?.locked||this.quest?.locked||this.carrying)}
  get carrying(){return typeof Carry!=="undefined"&&!!Carry.holding()}
  addCandle(cx){
    const cd=this.add.sprite(cx,GROUND_Y-30,"candle",0).setDepth(8);
    this.hdFit(cd,62);cd.play("candle-flicker");cd.setData("on",true);this.candles.push(cd)}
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
  }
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
      }}}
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
  }
  readyFoes(kinds){for(const kind of kinds)this.mobArt(kind==="skeleton"?"sk":kind)}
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
  }
  spawnMobs(mobDefs,practice=false){
    const MOB_KINDS={skeleton:{sheet:"skeleton",pre:"sk",hp:40,fly:false},
      grimoire:{sheet:"enemy-grimoire",pre:"grimoire",hp:34,fly:true},
      gargoyle:{sheet:"enemy-gargoyle",pre:"gargoyle",hp:58,fly:true},
      imp:{sheet:"enemy-letter-imp",pre:"imp",hp:30,fly:true}};
    mobDefs.forEach(([mx,kind,elite,opt], idx) => { /* opt：新怪的高度等（foes-more.js） */
      const stone=typeof STONE_FOES!=="undefined"&&STONE_FOES[kind]||typeof MORE_FOES!=="undefined"&&MORE_FOES[kind]||null;
      const kd=stone?{sheet:kind,pre:kind,hp:stone.hp,fly:!!stone.fly}:MOB_KINDS[kind];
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
      const maxhp=practice?25:stone?Math.round(kd.hp*(typeof MORE_FOES!=="undefined"&&MORE_FOES[kind]?(1+encounterHp(this.cfg.zone))/2:1)):Math.round(kd.hp*encounterHp(this.cfg.zone)); /* v94 血依區遞增（encounters.js） */
      m.setData({ hp: maxhp, maxhp, practice, kind, spawnIdx: idx, home: mx, dir: idx % 2 ? 1 : -1, lastAtk: 0,
        dead: false, lockUntil: 0, pre: kd.pre, fly: kd.fly, baseY: m.y, phase: idx*1.7,
        hpBg, hpFill, hpUntil: 0, warnTxt, telegraphUntil: 0 });
      if(elite)this.makeElite(m,kind);
      this.initMoreFoe?.(m,opt);this.diffHp(m); /* v97 簡單難度小怪血少一點 */
      m.setVisible(!FOES.off);msh.setVisible(!FOES.off);
      m.body.enable=!FOES.off;
      m.play(kd.pre+"-walk");
    });
  }
  activateKnowledgeBuff(topic){
    if(!this.hero||this.ended)return;
    this.knowledgeBuffTopic=topic||"";
    this.knowledgeBuffUntil=this.time.now+20000;
    if(this.knowledgeAura)this.knowledgeAura.setVisible(true);
    this.floatText(this.hero.x,this.hero.y-192,"知識之力！攻擊提升","#ffe694",19,false,"rgba(10,12,28,.86)");
    this.fxRing(this.hero.x,this.hero.y-50,0xf3d27a,1.35);
    playCue("level-up");
    this.updatePersistentHud();
  }
  /* v84 同場景換房走回／走出雲渡口時，擺上或收掉陪練 */
  startPractice(){this.tutorial=true;this.tutStep=0;this.lessonNudged=false;this.spawnMobs([[PIER_PRACTICE_X,"skeleton"]],true);this.tutMsg()}
  stopPractice(){this.tutorial=false;this.clearLesson();$("skipPractice").hidden=true;$("scr-game").classList.remove("lesson")}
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
  }
  get flying(){return this.form==="蝙蝠"||this.form==="霧"}
  get practicing(){return this.tutorial&&!FOES.off}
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
  }
  tutAdvance(step){
    if(!this.practicing||this.tutStep!==step)return;
    if(++this.tutStep>=LESSONS.length)this.finishPractice();else this.tutMsg();
  }
  doorInRange(){
    if(this.quest)return this.quest.near();
    if(this.mode!=="explore"||this.dead||this.ended)return null;
    const distance=door=>Math.abs(door.x-this.hero.x);
    if(this.nearDoor&&this.nearDoor.id!=="chest"&&distance(this.nearDoor)<=115)return this.nearDoor;
    return this.doorSprites.find(d=>distance(d)<=90)||this.chestSpot();
  }
  updateDoorPrompt(){
    if(!this.heroMark)return;
    this.nearDoor=this.doorInRange();
    /* 剛進房時站在身邊的那扇門：離開過它以前，攻擊鍵不觸發，免得一進來揮武器就被送回去（按上照常） */
    if(this.arrivalRoom!==(this.quest||this)){this.arrivalRoom=this.quest||this;this.arrivalDoor=this.nearDoor}
    else if(this.arrivalDoor&&!this.sameUseTarget(this.arrivalDoor,this.nearDoor))this.arrivalDoor=null;
    const kind=this.markKind();
    if(kind===this.heroMark.kind)return;
    if(kind&&!this.heroMark.kind)this.heroMark.since=this.time.now; /* 剛出現時彈一下 */
    this.heroMark.kind=kind;
    if(kind)this.heroMark.im.setFrame(["new","seen","shut"].indexOf(kind));
  }
  /* 頭上符號的樣子：new＝還沒看過／該去的（金底驚嘆號）、seen＝看過了但還能再觸發（暗底）、shut＝還不能進（鎖頭）。
     飛行中按「上」是往上飛，不會觸發，所以不顯示。 */
  markKind(){
    const d=this.nearDoor;
    if(!d||this.dead||this.flying||this.cast||this.dash?.hold)return null;
    if(this.quest)return this.quest.markKind?.(d)??(this.quest.fresh(d)?"new":"seen");
    if(d.id==="chest")return hallChestOpenable()?"new":"shut";
    if(d.id!=="rest"&&!roomUnlock(d.id).open)return "shut";
    if(d.id==="rest")return this.hp<this.maxhp?"new":"seen"; /* 受傷了才用醒目的 */
    return (d.id==="boss"?hasSeal():S.lit.includes(d.id))?"seen":"new";
  }
  buildHeroMark(){
    const key="act-mark",W=120,H=150;
    if(!this.textures.exists(key))this.textures.addSpriteSheet(key,fbCanvas(3,W,H,(x,i)=>{
      const isNew=i===0,shut=i===2,rim=isNew?"#fff3c4":shut?"#8a90ad":"#d9b14a";
      x.lineJoin="round";x.lineCap="round";
      const g=x.createLinearGradient(0,44,0,136);
      if(isNew){g.addColorStop(0,"#ffe38a");g.addColorStop(1,"#d8941f")}
      else{g.addColorStop(0,shut?"#3a4060":"#2b3270");g.addColorStop(1,shut?"#1d2138":"#121642")}
      /* 圓牌＋朝下的小尖角（指著角色） */
      x.beginPath();x.arc(60,88,42,Math.PI*.62,Math.PI*2.38);x.lineTo(60,146);x.closePath();
      x.lineWidth=13;x.strokeStyle="rgba(12,8,24,.85)";x.stroke();x.fillStyle=g;x.fill();
      x.lineWidth=5;x.strokeStyle=rim;x.stroke();
      if(shut){
        x.strokeStyle="#d5daf0";x.lineWidth=7;x.beginPath();x.arc(60,80,12,Math.PI,0);x.lineTo(72,90);x.moveTo(48,80);x.lineTo(48,90);x.stroke();
        x.fillStyle="#d5daf0";x.fillRect(40,88,40,26);return}
      x.fillStyle=isNew?"#3a1d08":"#f3d27a";
      x.beginPath();x.moveTo(50,60);x.quadraticCurveTo(60,53,70,60);x.lineTo(64.5,95);x.quadraticCurveTo(60,99,55.5,95);x.closePath();x.fill();
      x.beginPath();x.arc(60,110,7.5,0,7);x.fill();
      /* 上方的小箭頭：按「上」 */
      x.beginPath();x.moveTo(42,30);x.lineTo(60,13);x.lineTo(78,30);
      x.lineWidth=17;x.strokeStyle="rgba(12,8,24,.85)";x.stroke();x.lineWidth=8;x.strokeStyle=isNew?"#ffe38a":"#d9b14a";x.stroke();
    }),{frameWidth:W,frameHeight:H});
    this.heroMark={kind:null,since:0,im:this.add.image(0,0,key,0).setOrigin(.5,1).setDepth(12.5).setVisible(false)};
  }
  placeHeroMark(time){
    const m=this.heroMark;if(!m)return;
    m.im.setVisible(!!m.kind);if(!m.kind)return;
    const pop=this.fxReduced?1:Phaser.Math.Easing.Back.Out(Phaser.Math.Clamp((time-m.since)/180,.2,1)),bob=this.fxReduced?0:Math.sin(time/230)*3;
    m.im.setScale(pop*(m.kind==="new"?.36:.31)).setPosition(this.hero.x,this.hero.body.bottom-(this.form==="狼"?92:this.carrying?188:156)+bob);
    /* 盤面房的高台：符號會頂到血條、提示那一排時改掛在頭的旁邊（朝畫面中間那側） */
    const cam=this.cameras.main;
    if(this.quest?.data?.smallMap&&m.im.y-m.im.displayHeight-cam.scrollY<60)
      m.im.setPosition(this.hero.x+(this.hero.x-cam.scrollX<585?64:-64),this.hero.body.bottom-92+bob);
  }
  tryEnterDoor(target){
    if(this.ended||this.dead||this.cast||!canResumeExplore()||this.scene.isPaused()||this.mode!=="explore"&&!this.quest)return; /* 大絕放完才能進門 */
    if(this.dash?.hold)return; /* 格擋、聚氣中不觸發，跟頭上符號一致 */
    if(this.quest){const p=this.flying?null:target||this.quest.near();if(p){this.quest.use(p);return true}return}
    const door=target||this.doorInRange();
    if(!door){setMsg("附近沒有門，沿長廊走到房間門口即可進入。");return}
    if(this.flying){setMsg("變回人形才能進門");return}
    if(door.id==="chest"){this.openHallChest();return true}
    if(door.id==="rest"){enterRest();return true}
    const u=roomUnlock(door.id);
    if(!u.open){lockedMsg(door.id);return true}
    S.posX=Math.round(this.hero.x);save();
    if(door.id==="boss"){playSfx("door");showBoss()}else openRoom(door.id);
    return true;
  }
  attackUseReady(now){
    const q=this.quest;
    return this.form==="人"&&!this.flying&&!this.practicing&&!this.dash&&!this.cast&&!this.queuedDash&&
      now>=this.hurtUntil&&now>=this.atkPoseUntil&&now>=this.comboRestUntil&&
      !this.comboCanContinue(now)&&(!this.atkSeq||now-this.lastAtk>=800)&&now-this.lastMobDownAt>=1200&&
      !this.boomerang&&!this.attacks.some(a=>a.projectile)&&
      this.mode!=="battle"&&this.mode!=="boss"&&!q?.locked&&!q?.fighting&&!q?.ambushOn&&!q?.things?.some(t=>t.chasing?.());
  }
  sameUseTarget(a,b){
    /* 舊守衛房與長廊的寶箱每次查詢會建立新物件，座標和編號仍固定。 */
    return a===b||!!a&&!!b&&!this.quest?.things&&a.id===b.id&&a.x===b.x&&a.base===b.base;
  }
  /* 面前有要用武器敲的東西（閥門、木箱、鐘…）：它比頭上符號指的那樣更近、或那樣東西在背後，攻擊就去敲它。這間解完就不再讓 */
  facingStrikeable(target){
    const q=this.quest,h=this.hero,dx=target.x-h.x,reach=dx*this.face<-20?ZONE_REACH:Math.abs(dx);
    return !!q?.puzzleOpen&&!!q.things?.some(t=>t.box&&(t.x-h.x)*this.face>-20&&Math.abs(t.x-h.x)<=reach&&q.onLevel(t)&&!q.blocked(h.x,t.x));
  }
  attackUseTarget(){
    const mark=this.heroMark,b=this.hero.body;
    if(!mark?.im.visible||!["new","seen"].includes(mark.kind)||
      !(b.blocked.down||b.touching.down)||!this.attackUseReady(this.time.now))return null;
    const target=this.doorInRange();
    if(!target||!this.sameUseTarget(target,this.nearDoor)||target.box||target.upOnly||target.def?.upOnly||target.attackHold?.()||
      target===this.arrivalDoor||this.arrivalDoor&&this.sameUseTarget(target,this.arrivalDoor)||this.facingStrikeable(target)||
      !["new","seen"].includes(this.markKind()))return null;
    const view=this.cameras.main.worldView;
    const visible=o=>o.active&&o.visible&&o.body?.enable&&!o.getData("dead")&&
      Phaser.Geom.Intersects.RectangleToRectangle(view,o.getBounds());
    return this.mobs.getChildren().some(visible)||this.letters.getChildren().some(visible)?null:target;
  }
  /* 「上」和攻擊都在按下的當下處理：換房會整個重開場景，不能放在 update 裡做。同一幀只認先按的那一個。 */
  pressUp(){
    if(!BattleInput.used&&this.tryEnterDoor())BattleInput.used=true;
  }
  keyAttack(){if(!this.useByAttack())this.attack()}
  /* 回傳 true＝這一下攻擊已經用掉了（觸發互動，或同一幀剛按過上） */
  useByAttack(){
    if(BattleInput.used)return true;
    const target=this.attackUseTarget();if(!target)return false;
    if(this.carrying){
      if(Carry.canPutFromAttack(this)&&(!target.putHeld||target.putHeld()===false))Carry.nag();
    }else if(!this.tryEnterDoor(target))return false;
    BattleInput.used=true;this.atkBufferUntil=0;this.comboQueued=false;
    return true;
  }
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
  moveAxis(){
    const keys=(KeyInput.isDown("right")?1:0)-(KeyInput.isDown("left")?1:0);
    const axis=keys||BattleInput.axisX;
    return typeof EdgeBrake==="undefined"?axis:EdgeBrake.filter(this,axis);
  }
  attackDirection(){
    const axis=this.moveAxis();
    return Math.abs(axis)>.1?Math.sign(axis):this.face;
  }
  comboCanContinue(now){
    return this.form==="人"&&this.comboStage>=0&&this.comboStage<2&&
      now>=this.comboCancelAt&&now<=this.comboGraceUntil&&
      (now<this.comboStageEnd||now-this.lastAtk>=this.weapon().cd);
  }
  dashDirection(forSkill=false){
    if(!this.kbReady||this.dead||this.ended||!canResumeExplore()||this.scene.isPaused())return false;
    if(!forSkill&&(this.cast||(this.dash&&!this.dash.hold)))return false;
    const axis=this.moveAxis();
    return Math.abs(axis)>.05?Math.sign(axis):this.face;
  }
  skillHeld(){return KeyInput.isDown("skill")||BattleInput.dash}
  releaseHoldInput(cancelled){
    if(this.skillHeld())return;
    this.holdFace=0;this.holdSoundPlayed=false;
    if(cancelled)this.queuedDash=0;
    if(cancelled||this.time.now>=this.dash?.minUntil)this.endHold();
  }
  readDashInput(priority=false){
    const tap=this.kbDashTap||BattleInput.dashTap,skill=CLASS_SKILLS[this.cfg.jobKey];
    const held=skill.hold&&this.skillHeld();
    this.kbDashTap=BattleInput.dashTap=false;
    if(this.dashHintUntil&&this.time.now>=this.dashHintUntil)this.showDashHint("");
    if(tap&&held&&!this.dash?.hold)this.holdFace=tap;
    if(!held)this.releaseHoldInput(false);
    if(skill.hold&&(priority||this.kbJumpTap||BattleInput.jumpTap||BattleInput.attackTap||
       this.kbMagicTap||BattleInput.magicTap))return;
    if(tap||held||this.queuedDash)this.startDash(tap,held);
  }
  showDashHint(text,action="dash"){
    if(text&&this.time.now<this.dashHintUntil)return;
    this.dashHintUntil=text?this.time.now+450:0;
    const el=$("dashHint");
    if(el&&el.textContent!==text){el.dataset.action=action;el.textContent=text}
  }
  startDash(tap,held=false){
    if(this.handsOff){this.queuedDash=0;return}
    const now=this.time.now,b=this.hero.body,skill=CLASS_SKILLS[this.cfg.jobKey];
    if(this.cast||this.form!=="人"||this.autoForm||this.dead||this.ended||
       this.scene.isPaused()||!canResumeExplore()||now<this.hurtUntil||
       !(b.blocked.down||b.touching.down)||b.velocity.y!==0){
      this.queuedDash=0;return;
    }
    if(this.dash){
      if(!skill.hold&&tap)this.queuedDash=tap;
      return;
    }
    if(now<this.atkPoseUntil){
      if(!tap||held)return;
      if(this.atkPoseUntil-now>DASH.buffer){this.showDashHint("還不能用職技，等收招");return}
      this.queuedDash=tap;this.comboQueued=false;this.atkBufferUntil=0;
      this.showDashHint("");
      return;
    }
    if(held&&(this.comboQueued||now<this.atkBufferUntil)){
      if(!tap)return;
      this.comboQueued=false;this.atkBufferUntil=0; /* 喘息中先按了攻擊又改按職技：以後按的為準 */
    }
    const face=tap||this.queuedDash||(held&&(this.holdFace||this.dashDirection(true)));
    this.queuedDash=0;
    if(!face)return;
    this.showDashHint("");
    this.face=face;
    this.dash={step:0,phase:-1,startedAt:now,skill,distance:this.limitDash(face*skill.distance)};
    this.holdFace=0;
    if(skill.hold){
      /* 按住型職技：放開才結束，格擋期間以 hurtHero 直接擋下傷害。 */
      this.dash.hold=skill.hold;this.dash.minUntil=now+skill.minHold;this.dash.phase=0;
    }else this.invulnUntil=Math.max(this.invulnUntil,now+DASH.invulnerable);
    this.comboQueued=false;this.comboStage=-1;this.atkBufferUntil=0;
    this.jumpPhase=null;this.jumpBufferUntil=0;this.coyoteUntil=0;this.landSquashUntil=0;
    this.resetHeroLean();
    this.hero.setVelocityX(0);
    if(!skill.hold)playSfx("dash");else if(!this.holdSoundPlayed)skill.hold==="charge"?playSfx("magicStart"):playCue("gear-equip",.85);
    if(held)this.holdSoundPlayed=true;
  }
  limitDash(distance){
    const b=this.hero.body, x=b.center.x,dir=Math.sign(distance);
    if(!dir)return 0;
    let stop=dir>0?this.worldW-36:this.worldL+36;
    if(this.openField)return this.quest?.dashLimit?.(x,dir,distance)??dir*Math.max(0,Math.min(Math.abs(distance),(stop-x)*dir));
    const [left,right]=DEMO.bridgeGap;
    // 停在支撐面內，保留重力與正常步行掉落。
    if(dir>0&&x<BRIDGE_MID)stop=Math.min(stop,left-8);
    if(dir<0&&x>BRIDGE_MID)stop=Math.max(stop,right+8);
    const ledge=this.ledges.find(p=>Math.abs(b.bottom-p.top)<2&&x>=p.x1-20&&x<=p.x2+20);
    if(ledge)stop=dir>0?Math.min(stop,ledge.x2-8):Math.max(stop,ledge.x1+8);
    const fence=this.fenceZone.body;
    if(b.bottom>fence.top){
      if(dir>0&&x<fence.center.x)stop=Math.min(stop,fence.left-b.halfWidth);
      if(dir<0&&x>fence.center.x)stop=Math.max(stop,fence.right+b.halfWidth);
    }
    return dir*Math.max(0,Math.min(Math.abs(distance),(stop-x)*dir));
  }
  showBridgeBarrier(){
    const wall=this.bridgeBarrier;
    if(wall.visible)return;
    wall.setVisible(true).setAlpha(1);
    setMsg(this.form==="霧"?"霧穿不過斷橋，請用狼或蝠":"人形跳不過，請用狼或蝠");
    const hide=()=>wall.setVisible(false);
    if(this.fxReduced)this.time.delayedCall(750,hide);
    else this.tweens.add({targets:wall,alpha:0,delay:300,duration:450,onComplete:hide});
  }
  stepHeroMotion(){
    this.fallPeakY=Math.min(this.fallPeakY,this.hero.body.bottom);
    const b=this.hero.body;
    if(this.flying){ /* 每個物理子步都守住上下界，掉幀時也不會衝過頭 */
      const top=GROUND_Y-formStats(this.form).cap-(this.rise||0);
      if(b.bottom>GROUND_Y&&!this.flySink){b.position.y=GROUND_Y-b.height;b.updateCenter();if(b.velocity.y>0)b.setVelocityY(0)}
      else if(b.velocity.y<0&&b.bottom<top){
        if(b.prev.y+b.height>=top){b.position.y=top-b.height;b.updateCenter()}
        b.setVelocityY(0);
      }
    }
    /* 原有全跳就能越過缺口。只擋向右穿越中線的非通行形態，保留重力與回程。 */
    if(b.prev.x+b.halfWidth<=BRIDGE_MID&&b.center.x>BRIDGE_MID&&this.form!=="狼"&&this.form!=="蝙蝠"){
      b.position.x=BRIDGE_MID-b.halfWidth;b.updateCenter();b.setVelocityX(0);
      this.showBridgeBarrier();
    }
    const lg=this.lunge;
    if(lg){
      if(this.dash||this.cast||this.dead||this.form!=="人")this.endLunge();
      else{
        lg.step++;
        if(lg.step>lg.delay){
          if(lg.distance===null)lg.distance=this.limitDash(lg.face*lg.px);
          const k=lg.step-lg.delay,f=t=>1-(1-t)**2;
          this.hero.setVelocityX(lg.distance*(f(Math.min(1,k/lg.total))-f((k-1)/lg.total))*240);
          lg.active=true;
          if(k>=lg.total)this.lunge=null;
        }
      }
    }
    if(this.attacks.length)this.heroPath.push(b.center.x,b.center.y); /* 兩次更新之間的實際路徑：長幀時照這條路取樣，不用直線估 */
    const d=this.dash;
    if(!d)return;
    if(d.hold){d.step++;this.hero.setVelocityX(0);return}
    const [start,,brake,end]=d.skill.phases;
    if(++d.step>=end){this.dash=null;this.hero.setVelocityX(0);return}
    this.hero.setVelocityX(dashSpeed(d.distance,d.step,start,brake));
  }
  stepQuakeAir(dt){
    // 以 Arcade 實際步進計時，hitstop 暫停物理時不消耗拋物線的時間。
    if(!this.quakeAir.size)return;
    for(const [target,left] of this.quakeAir){
      if(!target.active||!target.body||target.getData("dead")){
        this.quakeAir.delete(target);
      }else if(left<=dt+1e-7||!target.body.enable){
        target.setVelocityY(0);
        target.body.setAllowGravity(false).setGravityY(0);
        this.quakeAir.delete(target);
      }else{
        this.quakeAir.set(target,left-dt);
      }
    }
  }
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

