/* BattleScene 的一部分：進場前要載哪些圖與音效（preload）。 */
"use strict";
if(BattleScene)Object.assign(BattleScene.prototype,{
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
    loadImg("raw-floor", "assets/hd98/floor/floor-stone.webp");loadImg(FLOOR_EDGE.key,FLOOR_EDGE.url);loadImg("heart",HEART_ITEM.url);
    if(this.cfg.jobKey==="builder")for(const [k,w,h] of [["rock",256,320],["chunk",128,128],["dust",384,256]]) /* v75 大地之鎚：手繪岩柱、碎石、塵土（缺檔時退回程式畫的碎石） */
      if(!this.textures.exists("fx-quake-"+k))this.load.spritesheet("fx-quake-"+k,"assets/hd75/fx-quake-"+k+".webp",{frameWidth:w,frameHeight:h});
    if(this.cfg.jobKey==="appraiser"){
      for(const k of ["orb","shard"])if(!this.textures.exists("fx-"+k))loadImg("fx-"+k,"assets/hd59/fx-"+k+".webp");
      for(const [k,w,h] of STAR_ART)if(!this.textures.exists("fx-star-"+k))this.load.spritesheet("fx-star-"+k,STAR_DIR(k)+"fx-star-"+k+".webp",{frameWidth:w,frameHeight:h}); /* v76 星落：星陣、巨星、爆光（缺檔時改用柔光圖） */
      if(!this.textures.exists("fx-magic-hit"))this.load.spritesheet("fx-magic-hit","assets/hd59/fx-magic-hit.webp",{frameWidth:384,frameHeight:384});
    }
    if(!this.textures.exists("fx-hit-hd"))this.load.spritesheet("fx-hit-hd","assets/hd97/fx/fx-hit-hd.webp",{frameWidth:384,frameHeight:384});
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
    if(!this.textures.exists("candle"))loadImg("raw-candle","assets/hd94/props/candle-strip.webp"); /* v94 舊燭台去背壞掉、在亮背景上是一塊橘色方塊 */
    /* v12: FX 改平滑 canvas 程序化（fxInit fallback），撤低解析像素 FX 圖 */
    this.guardLoad();
  },
});
