/* 原 game.js 拆出，載入順序見 index.html，不可調換。
   本檔：BattleScene：戰鬥與探索場景本體。 */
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
  async loadSceneImage(key,path,guard){
    const textures=this.textures;
    if(textures.exists(key))return true;
    const im=await loadTransientImage(path);
    if(!im||!textures.game?.isBooted||(guard&&!guard()))return false;
    if(!textures.exists(key))textures.addImage(key,im);
    return textures.exists(key)
  }
  buildFormArt(form){
    const [rate,mode,fallbackRate]={wolf:[17,"walk",12],bat:[14,"fly",12],mist:[8,"mist",6]}[form];
    const base=FORM_ANIMS[form], strip=this.makeStripSheet("raw-form-"+form,"form-"+form+"-sheet",FORM_POSES[form][1].length/2,FORM_ASSETS[form]);
    if(strip){
      this.dropTexture("raw-form-"+form);this.formAnims[form]=base+"23";this.heroPoses[strip]=FORM_POSES[form];
      this.motionAnim(base+"23",strip,rate,-1);return
    }
    this.ensureSheet(form,{wolf:6,bat:4,mist:2}[form],96,FB[form]);
    const image=this.textures.get(form).frameTotal===1;
    const fallback=image?this.makeMotionSheet(form,form+"-motion",6,mode,512):form;
    const frame=this.textures.get(fallback).get(0),spec=FORM_BODY[RELICS[form].form];
    this.heroPoses[fallback]=[frame.height,[frame.width/2,image?Math.min(frame.height,spec.contentBottom):frame.height*.9]];
    this.formAnims[form]=base;this.motionAnim(base,fallback,fallbackRate,-1)
  }
  loadFormArt(form){
    if(this.formAnims[form])return Promise.resolve(true);
    const anims=this.formAnims;
    return this.loadSceneImage("raw-form-"+form,HeroPack.file(FORM_ASSETS[form])).then(ok=>{
      if(ok)return true;
      // 原圖未載到時沿用已繪好的備援圖。
      return this.loadSceneImage("asset-form-"+form,"assets/hd12/"+form+".webp").then(hasPhoto=>{
        const tex=this.textures,d=hasPhoto&&tex.get("asset-form-"+form).getSourceImage();
        if(d){this.dropTexture(form);tex.addImage(form,d)}
        return true
      });
    }).then(()=>{
      if(this.formAnims!==anims||!this.sys.isActive())return false;
      if(!anims[form])this.buildFormArt(form);
      return true
    })
  }
  /* v56 載入看門狗：Phaser 對沒有回應的圖片會永遠等下去。連續 LOAD_STALL 秒完全沒有進展，
     就把卡住的那幾張放棄重抓；重抓 LOAD_RETRY 次仍不行就當成缺圖，走既有的替代圖，至少進得了遊戲。 */
  guardLoad(){
    const load=this.load,tries=new Map();let idle=0;
    const alive=()=>{idle=0};
    load.on("progress",alive).on("fileprogress",alive).on("filecomplete",alive);
    const timer=setInterval(()=>{
      if(!load.isLoading())return;
      bootIdle=0; /* 載入期間由這裡負責，不用整個重建 */
      if(document.hidden||++idle<LOAD_STALL)return;
      idle=0;
      for(const file of [...load.inflight.entries,...load.queue.entries]){
        const n=tries.get(file.key)||0,waiting=load.inflight.contains(file);
        tries.set(file.key,n+1);
        file.resetXHR();file.xhrLoader?.abort?.();
        if(file.data instanceof HTMLImageElement){file.data.onload=file.data.onerror=null;Phaser.Loader.File.revokeObjectURL(file.data)}
        if(n<LOAD_RETRY){
          load.inflight.delete(file);load.queue.delete(file);
          load[file.type](file.key,file.url.split("?")[0]+"?retry="+(n+1),file.config);
        }else if(waiting)load.nextFile(file,false);
        else file.onProcessError();
      }
    },1000);
    const stop=()=>{clearInterval(timer);load.off("complete",stop);this.events.off("shutdown",stop).off("destroy",stop)};
    load.once("complete",stop);this.events.once("shutdown",stop);this.events.once("destroy",stop);
  }
  /* 移除一張貼圖。先讓 Phaser 釋放 GL 貼圖；沒有其他貼圖共用同一張 canvas 才把畫布歸零
     （iOS 回收 canvas 很慢）。<img> 可能共用，不碰 src。 */
  dropTexture(key){
    if(!this.textures.exists(key))return;
    const images=this.textures.get(key).source.map(s=>s.image);
    this.textures.remove(key);
    const shared=img=>this.textures.getTextureKeys().some(k=>this.textures.get(k).source.some(s=>s.image===img));
    for(const img of images)if(img instanceof HTMLCanvasElement&&!shared(img))img.width=img.height=0;
  }
  dropFoeTexture(key){
    for(const anim of Object.values(this.anims.anims?.entries||{}))
      if(anim.frames.some(f=>f.textureKey===key))this.anims.remove(anim.key);
    if(this.mobSheets)for(const [pre,sh] of Object.entries(this.mobSheets))if(sh?.walk===key)delete this.mobSheets[pre];
    this.dropTexture(key);
  }
  /* 換角色時釋放其他角色的所有貼圖與引用它們的動畫（本場景剛啟動，舊場景已 shutdown，沒有 sprite 還在引用） */
  releaseOtherHeroes(){
    const sheet=this.cfg.sheet,own="hero42-"+sheet.slice(5)+"-";
    const stale=new Set(this.textures.getTextureKeys().filter(k=>
      /^hero(42)?-/.test(k)&&k!==sheet&&!k.startsWith(sheet+"-")&&!k.startsWith(own)));
    for(const k of this.textures.getTextureKeys())if(k.startsWith("w-")&&!k.startsWith("w-"+this.cfg.jobKey+"-"))stale.add(k);
    /* 法杖換色的法球、晶石、爆光也是鑑定師專用 */
    if(this.cfg.jobKey!=="appraiser")for(const k of this.textures.getTextureKeys())if(/^fx-(orb|shard|magic-hit)-w-/.test(k))stale.add(k);
    if(this.cfg.jobKey!=="builder")for(const k of this.textures.getTextureKeys())if(k.startsWith("fx-quake-"))stale.add(k);
    if(this.cfg.jobKey!=="appraiser")for(const k of this.textures.getTextureKeys())if(k.startsWith("fx-star-"))stale.add(k);
    if(!stale.size)return;
    /* anims.entries 是一般物件，不是 Map */
    for(const anim of Object.values(this.anims.anims?.entries||{}))
      if(anim.frames.some(f=>stale.has(f.textureKey)))this.anims.remove(anim.key);
    stale.forEach(k=>this.dropTexture(k));
  }
  /* 這個 action 有沒有可用的新圖：preload 決定要不要補舊圖、create 決定要不要建舊圖 sheet，用同一個判斷 */
  hasNewMotion(action){
    const art=this.cfg.sheet.slice(5),d=HERO_MOTION[art]?.[action]?.new;
    return !!d&&this.validNewMotion("hero42-"+art+"-"+action,d,action);
  }
  /* 原圖存在→依實際尺寸切幀；缺失→色塊 fallback。expect=預期幀寬（grid 偵測用） */
  ensureSheet(key, frames, expect, painter) {
    if (this.textures.exists(key)) return;
    const raw = "raw-" + key;
    if (this.textures.exists(raw)) {
      const img = this.textures.get(raw).getSourceImage();
      if (img && img.width >= frames) {
        let fw = Math.floor(img.width / frames), fh = img.height;
        if (fh > expect * 1.6) { fw = expect; fh = expect; } /* grid 排版 */
        this.textures.addSpriteSheet(key, img, { frameWidth: fw, frameHeight: fh });
        this.textures.remove(raw); /* 切好幀就不用原圖了，留著會多佔一份顯示記憶體 */
        return;
      }
    }
    this.textures.addSpriteSheet(key, fbCanvas(frames, expect, expect, painter),
      { frameWidth: expect, frameHeight: expect });
  }
  ensureBg(key, far) {
    if (this.textures.exists(key)) return;
    const raw = "raw-" + key;
    if (this.textures.exists(raw)) {
      const img = this.textures.get(raw).getSourceImage();
      if (img && img.width > 0) { this.textures.addImage(key, img); return; }
    }
    this.textures.addCanvas(key, fbBg(far));
  }
  makeSeamless(raw,out){ /* v28 鏡像拼接消除背景黑縫 */
    if(this.textures.exists(out))return out; if(!this.textures.exists(raw))return raw;
    const img=this.textures.get(raw).getSourceImage(); if(!img||!img.width)return raw;
    const c=document.createElement("canvas");c.width=img.width*2;c.height=img.height;
    const x=c.getContext("2d");x.drawImage(img,0,0);x.save();x.translate(img.width*2,0);x.scale(-1,1);x.drawImage(img,0,0);x.restore();
    this.dropTexture(raw);this.textures.addCanvas(out,c);return out}
  anim(key, sheet, start, end, rate, repeat) {
    if (this.anims.exists(key)) return;
    this.anims.create({ key, frames: [{ key: sheet }], frameRate: rate,
      repeat: repeat === undefined ? -1 : repeat }); /* v12 HD 單圖，動態靠程序化 bob/lean */
  }
  /* v21 程序化多幀，共用同源同參數貼圖 */
  usesGargoyleArt(key){
    return this.textures.exists(key)&&this.textures.exists("enemy-gargoyle")
      &&this.textures.get(key).getSourceImage()===this.textures.get("enemy-gargoyle").getSourceImage();
  }
  makeMotionSheet(srcKey,outKey,frames,mode,maxH){
    if(this.textures.exists(outKey))return outKey;
    if(!this.textures.exists(srcKey))return srcKey;
    const tex=this.textures.get(srcKey),img=tex.getSourceImage();
    if(!img||!img.width||!img.height)return srcKey;
    const f0=tex.has(0)?tex.get(0):tex.get();
    const sx0=f0?f0.cutX:0,sy0=f0?f0.cutY:0,sw=(f0&&f0.cutWidth)||img.width,sh=(f0&&f0.cutHeight)||img.height;
    const cap=maxH>0?maxH:(srcKey==="boss-messenger"?260:/^(wolf|bat|mist)$/.test(srcKey)?512:224);
    const sc=cap>0&&sh>cap?cap/sh:1;
    const fw=Math.max(1,Math.round(sw*sc)),fh=Math.max(1,Math.round(sh*sc));
    const cache=this.textures._motionCache||(this.textures._motionCache={});
    const srcId=img.tagName==="IMG"&&(srcKey==="enemy-gargoyle"||srcKey==="skeleton"&&this.usesGargoyleArt(srcKey))?"hd12:enemy-gargoyle":srcKey;
    /* 腳底軸動作左右要留白（各動作格寬一致，碰撞框才不會換格時移位） */
    const foot=mode.startsWith("foot-"),pad=foot?Math.round(fw*.25):0,cw=fw+pad*2;
    const sig=`${srcId}:${sx0},${sy0},${sw}x${sh}|${frames}|${mode}|${fw}x${fh}`;
    if(cache[sig]&&this.textures.exists(cache[sig]))return cache[sig];
    const c=document.createElement("canvas");
    c.width=cw*frames;c.height=fh;const x=c.getContext("2d");
    x.imageSmoothingEnabled=true;x.imageSmoothingQuality="high";
    for(let i=0;i<frames;i++){const t=i/Math.max(1,frames-1),ph=i/frames*Math.PI*2;
      let dx=0,dy=0,sx=1,sy=1,rot=0,alpha=1;
      if(mode==="walk"){dy=-Math.abs(Math.sin(ph))*fh*.035;rot=Math.sin(ph)*.045;sx=1+Math.sin(ph*2)*.02;sy=1-Math.sin(ph*2)*.02}
      else if(mode==="fly"){dy=Math.sin(ph)*fh*.06;rot=Math.sin(ph)*.08;sx=1+Math.sin(ph)*.07;sy=1-Math.sin(ph)*.05}
      else if(mode==="boss"){dy=Math.sin(ph)*fh*.025;rot=Math.sin(ph)*.025;sx=1+Math.sin(ph)*.025;sy=1+Math.cos(ph)*.02}
      else if(mode==="attack"){dx=Math.sin(t*Math.PI)*fw*.10;rot=-.12+Math.sin(t*Math.PI)*.28;sx=1+Math.sin(t*Math.PI)*.05}
      else if(mode==="hurt"){dx=-Math.sin(t*Math.PI)*fw*.06;rot=-Math.sin(t*Math.PI)*.14;alpha=1-Math.sin(t*Math.PI)*.25}
      else if(mode==="die"){dy=t*fh*.16;rot=t*.5;alpha=1-t*.75}
      else if(mode==="mist"){dx=Math.sin(ph)*fw*.04;dy=Math.cos(ph)*fh*.035;sx=1+Math.sin(ph)*.10;sy=1+Math.cos(ph)*.07;alpha=.72+Math.sin(ph)*.2}
      else if(mode==="foot-walk"){rot=Math.sin(ph)*.06;sy=1-Math.abs(Math.sin(ph))*.035;dx=Math.sin(ph)*fw*.02}
      else if(mode==="foot-attack"){ /* 面向左：先後仰舉劍，再向左壓上劈出，收回 */
        const back=t<.4?Math.sin(t/.4*Math.PI/2):0,hit=t<.4?0:Math.sin((t-.4)/.6*Math.PI);
        rot=back*.14-hit*.2;dx=back*fw*.05-hit*fw*.14;sy=1-hit*.04}
      else if(mode==="foot-hurt"){rot=Math.sin(t*Math.PI)*.16;dx=Math.sin(t*Math.PI)*fw*.05;alpha=1-Math.sin(t*Math.PI)*.25}
      else if(mode==="foot-die"){rot=t*.7;sy=1-t*.45;alpha=1-t*.75}
      x.save();x.beginPath();x.rect(i*cw,0,cw,fh);x.clip();
      x.globalAlpha=alpha;x.translate(i*cw+cw/2+dx,(foot?fh:fh/2)+dy);x.rotate(rot);x.scale(sx,sy);
      x.drawImage(img,sx0,sy0,sw,sh,-fw/2,foot?-fh:-fh/2,fw,fh);x.restore()}
    this.textures.addSpriteSheet(outKey,c,{frameWidth:cw,frameHeight:fh});
    cache[sig]=outKey;
    return outKey}
  /* v23 strip 切幀：幀寬=圖寬/幀數動態讀，圖高=幀高；缺圖回傳 null 走 fallback */
  /* src＝原圖路徑：有裁好的版本（hero-pack.js）就照它切 */
  makeStripSheet(rawKey,sheetKey,frames,src){
    if(this.textures.exists(sheetKey))return sheetKey;
    if(!this.textures.exists(rawKey))return null;
    let img=this.textures.get(rawKey).getSourceImage();
    const pack=HeroPack.of(src);
    if(pack){
      if(HeroPack.cut(this.textures.addImage(sheetKey,img),pack))return sheetKey;
      this.dropTexture(sheetKey);return null;
    }
    if(!img||img.width<frames||frames===HERO_JUMP_ART.cell&&img.width<frames*5)return null;
    if(/^hero-(mechanic-[mf]|builder-f)-attack2-strip$/.test(rawKey))img=this.cleanAttackSheet(img,rawKey);
    if(OLD_ERASE[rawKey])img=this.eraseCells(img,frames,OLD_ERASE[rawKey]);
    /* frames 是格數（單列）；給 HERO_JUMP_ART.cell 則是方格邊長（多列） */
    this.textures.addSpriteSheet(sheetKey,img,frames===HERO_JUMP_ART.cell?{frameWidth:frames,frameHeight:frames}:
      {frameWidth:Math.floor(img.width/frames),frameHeight:img.height});
    return sheetKey}
  /* 舊圖壞格離線修圖：清掉指定格內的矩形（多餘的第二把扳手、投擲期間仍握在手上的扳手）。 */
  eraseCells(img,frames,cells){
    /* 傳進來已經是畫布（cleanAttackSheet 的產出）就原地改，不再多開一張十幾 MB 的複本 */
    const copy=!(img instanceof HTMLCanvasElement),canvas=copy?document.createElement("canvas"):img;
    if(copy){canvas.width=img.width;canvas.height=img.height}
    const ctx=canvas.getContext("2d"),width=Math.floor(img.width/frames);
    if(copy)ctx.drawImage(img,0,0);
    for(const [frame,x,y,w,h] of cells)ctx.clearRect(frame*width+x,y,w,h);
    return canvas;
  }
  /* 走路圖：每格平移到骨盆在格子正中央（外加左右留白），換格時人物不橫跳；站高與腳底線不變。 */
  makeWalkSheet(rawKey,sheetKey,frames,pivots,stature){
    if(this.textures.exists(sheetKey)){
      /* 快取命中（重進戰鬥）也要登記跑步對齊資料：heroPoses 每次 create 都是新物件 */
      const W=this.textures.get(sheetKey).getSourceImage().width/frames;
      this.heroPoses[sheetKey]=[stature,pivots.map((v,i)=>i%2?v:W/2)];
      return sheetKey;
    }
    if(!this.textures.exists(rawKey))return null;
    const img=this.textures.get(rawKey).getSourceImage();
    if(!img||img.width<frames)return null;
    const fw=Math.floor(img.width/frames),pad=Math.round(fw*.1),W=fw+2*pad,H=img.height;
    const canvas=document.createElement("canvas");
    canvas.width=W*frames;canvas.height=H;
    const ctx=canvas.getContext("2d");
    for(let i=0;i<frames;i++){
      ctx.save();ctx.beginPath();ctx.rect(i*W,0,W,H);ctx.clip();
      ctx.drawImage(img,i*fw,0,fw,H,i*W+W/2-pivots[2*i],0,fw,H);
      ctx.restore();
    }
    this.textures.addSpriteSheet(sheetKey,canvas,{frameWidth:W,frameHeight:H});
    this.heroPoses[sheetKey]=[stature,pivots.map((v,i)=>i%2?v:W/2)];
    return sheetKey;
  }
  cleanAttackSheet(img,key){
    // 圖集內的光色只在原特效區去除，實際掃擊與落點統一由 Graphics 繪製。
    const canvas=document.createElement("canvas");
    canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext("2d",{willReadFrequently:true}),width=Math.floor(img.width/12);
    ctx.drawImage(img,0,0);
    if(key==="hero-builder-f-attack2-strip"){
      const x=width*6+Math.round(width*.62),y=Math.round(img.height*.65);
      const part=ctx.getImageData(x,y,Math.round(width*.21),img.height-y),px=part.data;
      for(let i=0;i<px.length;i+=4){
        const r=px[i],g=px[i+1],b=px[i+2];
        const bottom=y+Math.floor(i/(4*part.width))>img.height*.908;
        if((r>100&&g>r+2&&g>b)||(bottom&&r>153&&g>153&&b>146&&r-b<20))px[i+3]=0;
      }
      ctx.putImageData(part,x,y);
      return canvas;
    }
    const scan=key.includes("-m-")?[1,2,5,6,7,8,9,10]:[2,5,6,9,10];
    for(const frame of scan){
      const x=frame*width,part=ctx.getImageData(x,0,width,img.height),px=part.data;
      for(let i=0;i<px.length;i+=4){
        const r=px[i],g=px[i+1],b=px[i+2];
        if(g<184||b<173||g-r<10||b-r<8||g-b>24)continue;
        px[i+3]=0;
        // 一併移除亮弧周圍受 WebP 混色的半透明光邊。
        const col=i/4%width,row=Math.floor(i/(4*width));
        for(let dy=Math.max(-2,-row);dy<=Math.min(2,img.height-1-row);dy++){
          for(let dx=Math.max(-2,-col);dx<=Math.min(2,width-1-col);dx++){
            const j=i+4*(dy*width+dx);
            if(px[j+3]<224&&px[j+1]>=110&&px[j+2]>=105&&px[j+1]-px[j]>5&&px[j+2]-px[j]>4)px[j+3]=0;
          }
        }
      }
      ctx.putImageData(part,x,0);
    }
    return canvas;
  }
  /* v42 每個 action 各自選新圖或舊圖：新圖須檔案載入成功且圖與資料成對（寬高為 512 的倍數、格數夠），
     並依 action 逐項驗證資料（stride／ms／pivot／grounded／tip／hand 長度與數值、事件索引須存在且在範圍內），壞資料只讓該 action 退回舊圖。 */
  validNewMotion(key,d,action){
    try{
      if(!this.textures.exists(key)||!d||typeof d!=="object")return false;
      const n=d.n,num=v=>typeof v==="number"&&Number.isFinite(v),idx=v=>Number.isInteger(v)&&v>=0&&v<n;
      if(!Number.isInteger(n)||n<=0||!(d.stature>0))return false;
      const tex=this.textures.get(key),img=tex.getSourceImage(),pack=HeroPack.of(motionFile(key.split("-").slice(1,3).join("-"),action));
      if(pack?pack.f.length<n||!HeroPack.cut(tex,pack):!img||img.width%512||img.height%512||(img.width/512)*(img.height/512)<n)return false;
      if(!Array.isArray(d.pivot)||d.pivot.length!==2*n||!d.pivot.every(num))return false;
      if(!Array.isArray(d.grounded)||d.grounded.length!==n)return false;
      if(d.statures&&(!Array.isArray(d.statures)||d.statures.length!==n||!d.statures.every(v=>v>0)))return false;
      const point=p=>p===null||Array.isArray(p)&&p.length>=2&&num(p[0])&&num(p[1]);
      if(action==="run")return num(d.stride)&&d.stride>0;
      /* 攻擊與地裂：每格毫秒、武器端座標逐格一筆（沒有就 null） */
      if(!Array.isArray(d.ms)||d.ms.length!==n||!d.ms.every(v=>num(v)&&v>0))return false;
      if(!Array.isArray(d.tip)||d.tip.length!==n||!d.tip.every(point))return false;
      if(d.hand&&(!Array.isArray(d.hand)||d.hand.length!==n||!d.hand.every(point)))return false;
      const ev=d.events||{};
      for(const name of Object.keys(ev))if(!idx(ev[name]))return false;
      if(action==="quake")return idx(ev.impact);
      const stage=WEAPONS[this.cfg.jobKey].stages[Number(action.slice(3))-1];
      if(stage?.boomerang)return idx(ev.release)&&idx(ev.catch)&&ev.release<ev.catch&&!!d.hand&&d.hand.some(p=>p);
      if(stage?.proj)return !!d.tip[this.motionFrameAt(d,stage.startup)];
      return true;
    }catch(e){return false}
  }
  buildMotion(){
    const art=this.cfg.sheet.slice(5),table=HERO_MOTION[art]||{},sheet=this.cfg.sheet;
    this.motion={};
    for(const action of ["run","atk1","atk2","atk3","quake"]){
      const entry=table[action];
      if(!entry)continue;
      const key="hero42-"+art+"-"+action;
      if(entry.new&&this.validNewMotion(key,entry.new,action)){
        this.motion[action]=this.paceMotion(action,{...entry.new,key,isNew:true,frame:i=>entry.new.order?entry.new.order[i]:i});
        this.heroPoses[key]=[entry.new.statures||entry.new.stature,entry.new.pivot];
      }else if(entry.old){
        const strip=entry.old.strip==="walk"?sheet+"-walk-sheet":this.heroAttack2Sheet;
        if(strip&&this.textures.exists(strip))this.motion[action]=this.paceMotion(action,{...entry.old,key:strip,isNew:false,frame:i=>entry.old.map[i]});
      }
    }
    if(this.arm.tune?.fx==="cleave")this.cleaveMotion();
  }
  buildAirAttack(img){
    const sheet=this.cfg.sheet,art=sheet.slice(5),key=sheet+"-air-attack",poses=HERO_AIR_ATTACK[art];
    if(!poses)return;
    const k=HERO_AIR_CELL/512;
    if(!this.textures.exists(key)&&img){
      if(img.width%512||img.height%512||img.width*img.height/512**2!==poses.length)return;
      /* 保留原圖作來源，場景只常駐用於顯示的尺寸，並以相同比例縮放姿勢與武器點。 */
      const atlas=document.createElement("canvas");
      atlas.width=img.width*k;atlas.height=img.height*k;
      const ctx=atlas.getContext("2d");
      if(!ctx)return;
      ctx.imageSmoothingQuality="high";
      ctx.drawImage(img,0,0,atlas.width,atlas.height);
      this.textures.addSpriteSheet(key,atlas,{frameWidth:HERO_AIR_CELL,frameHeight:HERO_AIR_CELL});
    }
    if(!this.textures.exists(key)||poses.some((_,i)=>!this.textures.get(key).has(i)))return;
    const frames=poses.map(([x,y,stature,grip,[tx,ty]])=>[
      x*k,y*k,stature*k,grip&&[grip[0]*k,grip[1]*k,...grip.slice(2)],[tx*k,ty*k]
    ]);
    this.airAttackArt={key,frames};
    this.heroPoses[key]=[frames.map(f=>f[2]),frames.flatMap(f=>[f[0],f[1]])];
    if(this.weaponMap){
      this.weaponMap.set(key,frames.map(f=>f[3]));
      if(WEAPON_FRONT[art]===true)this.weaponFront.add(key);
    }
  }
  warmAirAttack(){
    if(this.airAttackArt||this.airAttackLoad)return;
    const poses=this.heroPoses,sheet=this.cfg.sheet;
    this.airAttackLoad=loadTransientImage("assets/hd-air/"+sheet+"-attack.webp").then(img=>{
      if(this.heroPoses!==poses||battleScene!==this)return;
      this.airAttackLoad=null;
      if(img)this.buildAirAttack(img);
    });
  }
  /* 空中出招只換姿勢與握點。武器原有的出手、命中窗、回收時刻與收招長度照用。 */
  airComboMotion(stage,st,tm,ground){
    if(this.heroOnFloor())return ground;
    this.warmAirAttack(); /* 才踏出高台就攻擊，也能先排下載 */
    const art=this.airAttackArt;
    if(!art)return ground;
    const {key,frames}=art,job=this.cfg.jobKey;
    const a=tm.hitStart,z=tm.hitEnd,mid=(a+z)/2;
    const groundEvent=(name,fallback)=>ground?.events?.[name]==null
      ?fallback:this.motionStarts(ground)[ground.events[name]];
    let sequence,events={},settle=z;
    if(job==="builder"){
      const at=Math.max(a+1,groundEvent("impact",st.gust.at));
      sequence=stage===1?[[0,3],[a*.55,2],[at,1]]:[[0,3],[a*.55,0],[a,1],[at,2]];
      events={swing:1,impact:sequence.length-1};
    }else if(st.boomerang){
      const release=groundEvent("release",st.release),catchAt=groundEvent("catch",st.catch);
      settle=(catchAt+tm.dur)/2;
      sequence=[[0,0],[release*.5,3],[release,4],[catchAt,1],[settle,5]];
      events={release:2,catch:3};
    }else if(st.hits){
      const up=st.hits[1][0];
      sequence=[[0,0],[a,1],[a+st.hits[0][1]*.65,2],[up,3],[z,5]];
    }else if(job==="mechanic"){
      sequence=stage===1?[[0,2],[a*.6,1],[a,3],[z,5]]:[[0,0],[a,1],[mid,2],[z,5]];
    }else{
      sequence=[[0,0],[a,1],[Math.min(z,a+95),2],[Math.min(tm.dur,a+170),3]];
      settle=sequence.at(-1)[0]; /* 法球離手後可以直接收杖落地。 */
    }
    const order=sequence.map(([,i])=>i),poses=order.map(i=>frames[i]);
    return {key,isNew:true,isAir:true,n:order.length,order,frame:i=>order[i],settle,events,
      pivot:poses.flatMap(f=>[f[0],f[1]]),statures:poses.map(f=>f[2]),
      tip:poses.map(f=>f[3]?f[4]:null),hand:poses.map(f=>f[3]?.slice(0,2)||f[4]),
      ms:sequence.map(([at],i)=>(sequence[i+1]?.[0]??tm.dur)-at)};
  }
  /* 武器的節奏直接改每格毫秒：圖、判定、拖影、聲音都讀同一份，不會對不上 */
  paceMotion(action,m){
    const k=this.arm.tune?.pace?.[Number(action.slice(3))-1]||1;
    if(m.ms)m.starts=undefined;
    if(m.ms&&action.startsWith("atk")&&k!==1)m.ms=m.ms.map(v=>v*k);
    return m;
  }
  /* 斬切扳第三下：第一下的揮擊接第二下的回斬，兩段原有動作連成一招 */
  cleaveMotion(){
    const {atk1:a,atk2:b}=this.motion,lead=this.arm.weapon.stages[2].lead;
    if(!a?.isNew||!b?.isNew)return;
    let cut=0;for(let t=0;cut<a.n&&t<lead;cut++)t+=a.ms[cut];
    const ms=a.ms.slice(0,cut);ms[cut-1]-=ms.reduce((n,v)=>n+v,0)-lead;
    const join=(k,w=1)=>[...a[k].slice(0,cut*w),...b[k]],list=[...Array.from({length:cut},(_,i)=>[a,i]),...Array.from({length:b.n},(_,i)=>[b,i])];
    this.motion.atk3={key:a.key,sheets:list.map(([m])=>m.key),isNew:true,frame:i=>list[i][0].frame(list[i][1]),n:list.length,stature:300,
      statures:list.map(([m,i])=>m.statures?.[i]??m.stature),pivot:join("pivot",2),grounded:join("grounded"),tip:join("tip"),hand:a.hand&&b.hand&&join("hand"),ms:[...ms,...b.ms],events:{},order:list.map(([m,i])=>m.frame(i)),slash:a.slash&&[a.slash,b.slash]};
  }
  /* 地面 tileset：頂邊對齊 GROUND_Y，角色腳底站進場景；缺口處斷開。同場景換房寬度和缺口都會變，要整排重鋪 */
  buildFloor(spans){
    for(const t of this.floorTiles||[])t.destroy();
    this.floorTiles=[];
    if(!this.textures.exists("raw-floor"))return;
    for(const [from,to] of spans){
      const x1=from===0?from-this.padL:from,x2=to===this.worldW?to+this.padR:to;
      const ft=this.add.tileSprite((x1+x2)/2,GROUND_Y+35,x2-x1,70,"raw-floor").setDepth(2);
      ft.tileScaleX=0.21;ft.tileScaleY=0.21;this.floorTiles.push(ft);
    }
  }
  motionAnim(key,sheet,rate,repeat){
    if(!this.anims.exists(key)&&this.textures.exists(sheet)){
      const n=this.textures.get(sheet).frameTotal-1;
      this.anims.create({key,frames:this.anims.generateFrameNumbers(sheet,{start:0,end:Math.max(0,n-1)}),frameRate:rate,repeat:repeat===undefined?-1:repeat})}}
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
  /* 光暈線、金色亮芯、內外兩道交錯星紋。aspect 1 是天幕，較扁是地面。 */
  astralSeal(g,x,y,r,aspect,phase,alpha,marks=12){
    const point=(a,k)=>({x:x+Math.cos(a)*r*k,y:y+Math.sin(a)*r*aspect*k});
    for(const [width,color,opacity] of [[5,STAR_VIOLET,.26],[1,STAR_GOLD,.84]]){
      g.lineStyle(width,color,alpha*opacity)
        .strokeEllipse(x,y,r*2,r*2*aspect).strokeEllipse(x,y,r*1.67,r*1.67*aspect);
      for(const [k,spin] of [[.78,phase],[.52,-phase+Math.PI/6]]){
        for(let side=0;side<2;side++){
          const a=spin+side*Math.PI;
          g.strokePoints([point(a,k),point(a+2*Math.PI/3,k),point(a+4*Math.PI/3,k)],true,true);
        }
      }
    }
    g.lineStyle(1,STAR_CORE,alpha*.76).beginPath();
    for(let i=0;i<marks;i++){
      const a=i*2*Math.PI/marks-phase*.5,p=point(a,.87),q=point(a+.035,.965),z=point(a+.09,.9);
      g.moveTo(p.x,p.y).lineTo(q.x,q.y).lineTo(z.x,z.y);
    }
    g.strokePath();
  }
  astralFlare(g,x,y,w,h,color,alpha,down=h){
    const a=w*.13,b=Math.min(h,down)*.13;
    g.fillStyle(color,alpha).fillPoints([
      {x,y:y-h},{x:x+a,y:y-b},{x:x+w,y},{x:x+a,y:y+b},
      {x,y:y+down},{x:x-a,y:y+b},{x:x-w,y},{x:x-a,y:y-b}
    ],true);
  }
  /* 按住型職技的維持與結束：放開、跳躍、離地或受傷才解除。 */
  holdActive(time=this.time.now){
    const d=this.dash;
    return !!d?.hold&&(this.skillHeld()||time<d.minUntil);
  }
  updateHold(time,jumpEdge){
    const d=this.dash;
    if(!d?.hold)return;
    const b=this.hero.body;
    const grounded=b.blocked.down||b.touching.down;
    if(jumpEdge||!grounded||!this.holdActive(time))this.endHold();
  }
  updateHoldPose(d){
    const now=this.time.now,g=this.actionFx,b=this.hero.body,face=this.face;
    g.setPosition(b.center.x,b.bottom);
    if(d.hold==="guard"){
      this.actionLean=0;
      if(this.heroGuard)this.setHeroFrame(this.heroGuard,"__BASE");
      else this.restoreHeroIdle();
      const color=0xffcb55,flicker=d.guardAt!==undefined&&now-d.guardAt<130;
      if(!this.heroGuard){
        /* 盾牌圖沒載到：手繪一面盾，玩家仍看得出正在防禦 */
        const shield=k=>[[0,-46],[22,-39],[19,-18],[0,-5],[-19,-18],[-22,-39]].map(([x,y])=>({x:face*36+x*k,y:-50+y*k}));
        g.fillStyle(0x24345e,.95).fillPoints(shield(1.35),true);
        g.lineStyle(3,color,.95).strokePoints(shield(1.35),true);
      }
      g.lineStyle(2,color,flicker?.85:.42).strokeEllipse(0,-3,78,16);
      if(flicker&&this.heroGuard){
        const p=1-(now-d.guardAt)/130,sx=face*34,sy=-95;
        g.fillStyle(0xffc96c,.17*p).fillCircle(sx,sy,22+8*(1-p));
        g.fillStyle(0xffe0a0,.24*p).fillCircle(sx,sy,13+6*(1-p));
        g.lineStyle(2,0xffefd0,.55*p).strokeCircle(sx,sy,11+19*(1-p));
      }
      return;
    }
    this.updateChargePose(d,b,now);
  }
  chargeContentBounds(frame){
    if(this.chargeBounds?.frame===frame)return this.chargeBounds;
    const {cutX,cutY,cutWidth:w,cutHeight:h}=frame;
    const canvas=document.createElement("canvas");
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    ctx.drawImage(frame.source.image,cutX,cutY,w,h,0,0,w,h);
    const pixels=ctx.getImageData(0,0,w,h).data;
    canvas.width=canvas.height=0;
    let left=w,right=-1,top=h;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(pixels[4*(y*w+x)+3]<96)continue;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);
    }
    return this.chargeBounds={frame,x:right<0?w/2:(left+right)/2,y:right<0?0:top};
  }
  updateChargePose(d,b,now){
    if(this.heroCharge)this.setHeroFrame(this.heroCharge,"__BASE");
    else if(this.heroAttack2Sheet)this.setHeroFrame(this.heroAttack2Sheet,11);
    else this.restoreHeroIdle();

    this.syncHeroVisual();
    const v=this.heroVisual,bounds=this.chargeContentBounds(v.frame);
    const center=v.x+(bounds.x-v.displayOriginX)*v.scaleX*(v.flipX?-1:1);
    const height=(v.displayOriginY-bounds.y)*v.scaleY;
    d.textX=center;d.textY=b.bottom-height-20;
    const g=this.chargeFx,front=this.actionFx,age=now-d.startedAt,reduced=this.fxReduced;
    /* 減少動態效果：不閃、不抖、沒有電弧，但氣焰仍緩慢上升，不會看成一張靜態圖 */
    const t=age/1000*(reduced?.3:1), rise=reduced?1:Phaser.Math.Clamp(age/120,0,1);
    g.clear().setPosition(center,b.bottom+2).setAlpha(.32+.68*rise);
    front.setPosition(center,b.bottom+2).setAlpha(rise);
    /* 紫金「爆氣」：火舌一道接一道從腳底往上竄，長短與左右每格都在變，看起來一直在閃。
       整體亮度只以 1.9 Hz 起伏，低於 WCAG 每秒 3 次強閃門檻；快速的部分是火舌形狀，不是整片明暗。 */
    const fl=this.chargeFlicker(t,reduced),pulse=fl.glow,top=(height+46)*fl.spike*rise;
    this.chargeGlow.setPosition(center,b.bottom+2).setDisplaySize(196+34*fl.peak,64+10*fl.peak).setAlpha(rise*pulse*.8).setVisible(true);
    this.chargeColumn.setPosition(center,b.bottom-height*.45).setDisplaySize(170+30*fl.peak,height*1.5)
      .setAlpha(rise*.42*pulse).setVisible(true);
    this.placeChargeFlames(center,b.bottom+4,top,pulse*rise,t);
    this.astralSeal(g,0,0,76,.28,t*1.3,Math.min(1,pulse*1.08),18);
    /* 地面氣浪：一圈接一圈往外推 */
    for(let i=0;i<2;i++){
      const p=(t*.95+i/2)%1,r=58+52*p;
      g.lineStyle(2.5*(1-p)+.5,i?0xe3cbff:0xffe3a3,.6*Math.sin(Math.PI*p)*rise).strokeEllipse(0,0,r*2,r*.56);
    }
    if(!reduced){
      /* 氣電弧：紫白／淡金折線，每 400 ms 換位置（2.5 Hz < 3 Hz 光敏門檻），在時槽內自然淡入淡出 */
      const arcHz=2.5,phaseArc=t*arcHz,slot=Math.floor(phaseArc),slotEnv=Math.sin(Math.PI*(phaseArc-slot));
      for(let k=0;k<4;k++){
        const seed=slot*5+k*17,r1=this.chargeRand(seed),r2=this.chargeRand(seed+1),r3=this.chargeRand(seed+2);
        if(r3<.18)continue; /* 偶爾少一道，節奏不呆板 */
        const dir=r1<.5?-1:1;
        let x=dir*(30+r2*34),y=-(6+this.chargeRand(seed+3)*height*.42);
        const pts=[{x,y}],segs=4+Math.floor(this.chargeRand(seed+4)*3);
        for(let i=0;i<segs;i++){
          x+=(this.chargeRand(seed+10+i)-.45)*dir*16;y-=9+this.chargeRand(seed+20+i)*15;
          pts.push({x,y});
        }
        const gold=k%2===1,env=slotEnv*pulse*rise;
        front.lineStyle(3.2,gold?0xffc65a:0xb98cff,.26*env).strokePoints(pts,false);
        front.lineStyle(1.6,gold?0xfff0c4:0xf3eaff,.68*env).strokePoints(pts,false);
      }
    }
    for(let i=0;i<17;i++){
      const p=(t*(1.05+i%3*.28)+i/17)%1;
      const dir=i%2===0?1:-1,x=dir*(44+24*Math.sin(i*2+p*2)),y=-p*(i<5?70:height+40)-5;
      if(i<5){
        const size=3+i%3;
        g.fillStyle(0xa491b7,.88*(1-p)).fillTriangle(x-size,y+2,x+size,y+1,x+dir*p*5,y-size);
      }else if(i<11){
        /* 光絲：拉長的上衝線條，讓向上的速度看得見 */
        g.lineStyle(2,i%3?0xe3caff:0xffe3a3,.8*Math.sin(Math.PI*p)*rise).lineBetween(x,y,x*.97,y-16-i%4*5);
      }else{
        this.astralFlare(g,x,y,2+i%3,4+i%4,i%3?0xe3caff:STAR_GOLD,.82*(1-p)*rise);
      }
    }
    if(!reduced&&age<260){
      const p=age/260,r=24+108*p;
      g.lineStyle(2,0xe3cbff,.68*(1-p)).strokeEllipse(0,0,r*2,r*.56);
    }
  }
  /* 聚氣明暗：1.9 Hz（任意 1 秒視窗最多 2 個亮峰，低於 WCAG 每秒 3 次強閃門檻）。 */
  chargeFlicker(t,reduced){
    if(reduced)return {glow:.8,spike:1,peak:0};
    const s=.5+.5*Math.sin(t*2*Math.PI*1.9);
    return {glow:.62+.38*s,spike:.92+.14*s,peak:s**3};
  }
  /* 決定性偽亂數（同一個時槽同一組形狀，換槽就換形狀；不用 Math.random，離開重進不留狀態） */
  chargeRand(n){
    let x=(n*2654435761)>>>0;
    x=((x^(x>>>15))*2246822519)>>>0;x=((x^(x>>>13))*3266489917)>>>0;
    return ((x^(x>>>16))>>>0)/4294967296;
  }
  /* 氣焰：重用同一批火舌貼圖。每道有自己的速度與編號，從腳底生起、拉長、往中間收攏、在頭頂散掉後換一道新的。
     前 16 道是外圈深紫，中 12 道亮紫，再來 5 道淡金貼身，最後 5 道在人像前面蓋過衣襬。 */
  placeChargeFlames(x,y,height,power,t){
    const reduced=this.fxReduced;
    this.chargeFlames.forEach((flame,i)=>{
      const layer=i<16?0:i<28?1:i<33?2:3;
      const run=t*([1.5,1.9,2.2,1.4][layer]+i%4*.17)+this.chargeRand(i+900),p=run%1,id=Math.floor(run)*41+i;
      const r=n=>this.chargeRand(id*7+n),jitter=reduced?.5:this.chargeRand(Math.floor(t*20)*29+i);
      const dir=i%2?1:-1,spread=[30+38*r(1),4+46*r(1),4+36*r(1),8+38*r(1)][layer];
      const edge=spread/64,grow=Math.sin(Math.PI*Math.min(1,p*.92+.08));
      const sway=reduced?0:4*Math.sin(t*12+i*1.7)*p;
      const tall=height*[.98,.96,.8,.34][layer]*(1.12-.42*edge)*(.8+.4*r(2));
      flame.setPosition(x+dir*spread*(1-.62*p*p)+sway,y-p*height*[.34,.36,.36,.42][layer]*(1.15-.5*edge))
        .setDisplaySize([66,54,38,22][layer]*(.8+.4*r(3))*(1-.4*p),tall*(.35+.65*grow)*(.86+.28*jitter))
        .setRotation(dir*(.13*edge-.2*p*edge)+(reduced?0:.05*Math.sin(t*9+i)))
        .setFlipX(r(4)<.5).setAlpha(power*[.72,.46,.46,.36][layer]*Math.min(1,p*8)*Math.min(1,(1-p)*2.2)).setVisible(true);
    });
  }
  updateChargeText(d,time,gain){
    d.manaGain=(d.manaGain||0)+gain;
    const text=this.chargeText;
    if(time>=(d.nextTextAt??d.startedAt+800)){
      const amount=Math.round(d.manaGain);
      d.nextTextAt=(d.nextTextAt??d.startedAt+800)+800;d.textAt=time;d.manaGain=0;
      text.setText("+"+amount+" MP").setVisible(amount>0);
    }
    if(text.visible){
      const progress=Math.min(1,(time-d.textAt)/730);
      text.setPosition(d.textX,d.textY-(this.fxReduced?0:progress*23)).setAlpha(1-progress);
    }
  }
  updateDashPose(){
    const d=this.dash;
    if(d.hold){this.updateHoldPose(d);return}
    const [start,peak,brake]=d.skill.phases;
    const phase=d.step<start?0:d.step<peak?1:d.step<brake?2:3;
    const motion=Math.sin(Math.PI*Math.min(1,Math.max(0,(d.step-start)/(brake-start))));
    this.actionLean=this.face*motion*.23;
    const phaseChanged=phase!==d.phase;
    if(phaseChanged){
      d.phase=phase;
      const run=this.motion?.run;
      if(run)this.setHeroFrame(run.key,run.frame(Math.floor(phase*(run.n-1)/3)));
      else if(this.heroJumpSheet)this.setJumpFrame([0,2,4,5][phase]);
      else this.restoreHeroIdle();
    }
    if(!this.fxReduced&&((phase===1&&motion>.42&&!d.burstShown)||(phase===2&&phaseChanged))){
      if(phase===1)d.burstShown=true;
      this.syncHeroVisual();
      this.fxGhost(.28,120);
    }
    const g=this.actionFx, b=this.hero.body;
    const color=0x61eadd;
    g.setPosition(b.center.x,b.bottom);
    if(motion>.06){
      const dir=Math.sign(d.distance)||this.face;
      g.lineStyle(3,color,.35+motion*.45).strokeEllipse(-dir*12,-4,74*motion+14,16);
      if(!this.fxReduced)for(let i=0;i<4;i++){
        const y=-14-i*12, x=-dir*(10+i*4);
        g.lineBetween(x,y,x-dir*(24+i*10)*motion,y+4*dir);
      }
    }
  }
  clearClassActions(){
    this.clearBoomerang();this.endLunge();this.actionLift=0;
    if(this.dash||this.cast){
      this.hero?.setVelocityX(0);
      this.dash=this.cast=null;
      this.actionLean=0;
      this.restoreHeroIdle();
    }
    this.queuedDash=0;
    this.kbDashTap=this.kbMagicTap=BattleInput.dashTap=BattleInput.magicTap=false;
    this.actionFx?.clear();
    this.clearChargeFx();this.clearStarShow();this.clearBlinkFx();
    if(this.attacks?.some(hit=>hit.magic)){
      this.attacks=this.attacks.filter(hit=>{
        if(hit.magic)hit.fx?.destroy();
        return !hit.magic;
      });
      if(!this.attacks.length)this.attackSample=null;
    }
    this.showDashHint("");
  }
  syncHeroBody(){
    const b=this.hero.body;
    if(!b)return;
    b.updateFromGameObject();
    b.prev.copy(b.position);
    /* 手動定位已寫入 Game Object，避免 Arcade postUpdate 再套用這次位移。 */
    b.prevFrame.copy(b.position);
  }
  setHeroBody(spec){
    const h=this.hero;
    h.body.setSize(spec.w,spec.h,false);
    h.body.setOffset(h.displayOriginX-spec.w/2,h.displayOriginY-spec.h);
    this.syncHeroBody();
  }
  heroOnFloor(){
    const b=this.hero.body,x=this.hero.x;
    return b.blocked.down||b.touching.down||
      (b.bottom>=GROUND_Y-3&&b.velocity.y>=-40&&
       !(!this.openField&&x>DEMO.bridgeGap[0]&&x<DEMO.bridgeGap[1])&&!this.quest?.overGap?.(x));
  }
  /* Phaser 已完成物理更新與動畫換幀，再將目前幀的支撐軸與腳底投影到世界座標。 */
  /* 這一刻的身體傾斜。角色圖到這一幀最後才套用，武器端與握點要用同一個值，不能讀圖上一幀的旋轉。 */
  heroTilt(){
    const b=this.hero.body,grounded=b.blocked.down||b.touching.down;
    if(this.airTilt!==null&&this.airTilt!==undefined&&!grounded&&!this.dead&&this.form==="人"&&this.heroVisual.texture.key===this.heroJumpSheet)return this.airTilt;
    return this.form==="人"&&grounded&&!this.dead?(this.actionLean||this.gait.lean||0):this.heroLean;
  }
  syncHeroVisual(){
    if(this.fallFx&&!this.dead)HeroFall.end(this);
    if(this.downed){
      if(!this.dead)HeroDown.clear(this); /* v94 任何一條復活路徑，活過來的第一格就收掉倒地圖與地上的武器 */
      else if(this.downed.lying){HeroDown.place(this);this.placeHeroMark(this.time.now);return}
    }
    const h=this.hero, v=this.heroVisual, frame=v.frame;
    if(frame!==this.heroVisualFrame){
      this.heroVisualFrame=frame;
      const pose=this.heroPoses[v.texture.key], number=Number(frame.name)||0;
      const i=pose&&2*number<pose[1].length?2*number:0;
      const x=pose?pose[1][i]:frame.realWidth/2;
      const y=pose?pose[1][i+1]:frame.realHeight;
      const stature=pose?(Array.isArray(pose[0])?pose[0][i/2]:i===pose[1].length-2&&pose[2]||pose[0]):frame.realHeight;
      this.heroVisualScale=FORM_BODY[this.form].display/stature;
      this.heroVisualShift=frame.realWidth/2-x;
      this.heroVisualLift=v.texture.key===this.heroJumpSheet?(this.jumpTilts?HERO_JUMP_ART.lift:HERO_JUMP_LIFT)[number]:0;
      v.setOrigin(.5,y/frame.realHeight);
    }
    const time=this.time.now, human=this.form==="人";
    const grounded=h.body.blocked.down||h.body.touching.down;
    /* 職技用跳躍圖的靜止格，整段共用比例；跳躍時才套用各格頭身校正。 */
    const base=this.dash&&v.texture.key===this.heroJumpSheet
      ?FORM_BODY[this.form].display/(this.heroPoses[this.heroJumpSheet][0][3]||this.heroPoses[this.heroJumpSheet][0]):this.heroVisualScale;
    const stillImage=human&&v.texture.key===this.cfg.sheet&&v.frame.name==="__BASE";
    const moving=Math.abs(h.body.velocity.x)>24,airAttack=v.texture.key===this.airAttackArt?.key;
    const charge=this.dash?.hold==="charge";
    const age=charge?time-this.dash.startedAt:0;
    const breathe=charge?(this.fxReduced?0:Math.sin(age/95)*.014*Math.min(1,age/120)):
      stillImage&&!this.dead?(moving?Math.sin(time/78)*.01:Math.sin(time/520)*.006):0;
    const squash=human&&!this.dead&&!airAttack?Math.max(0,(this.landSquashUntil-time)/110)*.025:0;
    const stretch=human&&!this.dead&&!airAttack&&!this.fxReduced?Math.max(0,(this.jumpStretchUntil-time)/70)*.05:0;
    v.setScale(base*(1+squash*.5-stretch*.55),base*(1+breathe-squash+stretch));
    const face=human&&time<this.atkPoseUntil?this.atkPoseFace:this.face;
    v.setFlipX(face<0);
    /* 貼地的素材幀已有傾斜姿勢。空中傾斜時以支撐點為旋轉中心。 */
    const tilt=this.heroTilt();
    v.setRotation(tilt);
    const shift=face*this.heroVisualShift*v.scaleX;
    v.setPosition(h.x+shift*Math.cos(tilt),h.y-(this.dash?0:this.heroVisualLift)-this.actionLift+shift*Math.sin(tilt)+this.takeoffLag(time));
    this.applyAirSpin(time);
    this.syncDress(time);
    this.placeHeroMark(time);
  }
  /* ===== v65 紙娃娃：武器是獨立的一層，跟著每一格的握點；衣服換色；靴子、光靈各有光；光環只有數值，腳下不畫圈（v68） ===== */
  buildDress(){
    const sheet=this.cfg.sheet,art=sheet.slice(5),A=WEAPON_ANCHORS[art]||{};
    this.weaponMap=new Map([[sheet,A.idle],[sheet+"-hurt-sheet",A.hurt],[this.heroJumpSheet,A.jump],[this.airAttackArt?.key,this.airAttackArt?.frames.map(f=>f[3])],[this.heroCharge,A.charge],[this.heroGuard,A.guard],
      ...["run","atk1","atk2","atk3","quake"].map(k=>["hero42-"+art+"-"+k,A[k]])].filter(([k,v])=>k&&v));
    const front=WEAPON_FRONT[art]||[],keys={guard:this.heroGuard,run:"hero42-"+art+"-run"};
    this.weaponFront=front===true?new Set(this.weaponMap.keys()):new Set(front.map(k=>keys[k]));
    this.heroWeapon=this.add.image(0,0,"__WHITE").setVisible(false).setDepth(9.9);
    this.buildWeaponEdges();
    if(!this.textures.exists("dress-glow"))this.textures.addCanvas("dress-glow",fbCanvas(1,64,64,x=>{
      const g=x.createRadialGradient(32,32,0,32,32,32);
      g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(.18,"rgba(255,255,255,.85)");g.addColorStop(.42,"rgba(255,255,255,.28)");g.addColorStop(1,"rgba(255,255,255,0)");
      x.fillStyle=g;x.fillRect(0,0,64,64)}));
    const add=Phaser.BlendModes.ADD,glow=(key,depth)=>this.add.image(0,0,key).setDepth(depth).setBlendMode(add).setVisible(false);
    this.gearSceneInit();
    this.dress={orb:glow("dress-glow",9.6),core:glow("dress-glow",9.7),step:0};
    HatLayer.build(this);BootLayer.build(this);SpiritLayer.build(this);HaloLayer.build(this);
    this.dressHero();
  }
  /* 手拿的扳手中間要露出手套：把握把那一小段挖掉，丟出去時仍用完整的圖 */
  gripTexture(key,wide=false){
    if(this.cfg.jobKey!=="mechanic"||!this.textures.exists(key))return key;
    const grip=key+(wide?"-grip2":"-grip"); /* 縮短時洞要寬一點，手套才露得出來 */
    if(!this.textures.exists(grip)){
      const c=document.createElement("canvas");c.width=c.height=192;const x=c.getContext("2d");
      x.drawImage(this.textures.get(key).getSourceImage(),0,0);x.clearRect(wide?76:83,0,wide?40:26,192);
      this.textures.addCanvas(grip,c);
    }
    return grip;
  }
  /* 換裝：武器圖、衣服顏色、光的顏色 */
  dressHero(){
    if(!this.heroWeapon)return;
    const job=this.cfg.jobKey,key=weaponTexture(this.arm.g.id,this.cfg.sheet),base=weaponTexture("w-"+job+"-0",this.cfg.sheet);
    const use=this.textures.exists(key)?key:this.weaponKey&&this.textures.exists(this.weaponKey)?this.weaponKey:base;
    this.weaponKey=this.textures.exists(use)?use:null;
    if(this.weaponKey)this.heroWeapon.setTexture(this.gripTexture(this.weaponKey));
    const dye=gearById(wornId("outfit"))?.dye,pipes=this.renderer?.pipelines,band=CLOTH_HUE[job];
    if(pipes?.add){
      if(!pipes.has("HeroCloth")){try{pipes.add("HeroCloth",new HeroClothPipeline(this.game))}catch(e){console.warn("換色著色器無法使用",e)}}
      const p=pipes.has("HeroCloth")&&pipes.get("HeroCloth");
      if(p)p.cloth=dye?[...band,dye[0],1,dye[1],dye[2]]:null;
    }
    this.syncCloth();
    const tone=slot=>gearById(wornId(slot))?.tone;
    this.dress.boots=tone("boots");this.dress.charm=tone("charm");
    this.toneMagic();
    if(this.dress.charm)this.dress.orb.setTint(this.dress.charm);
    HatLayer.dress(this);BootLayer.dress(this);SpiritLayer.dress(this);
  }
  /* 換色只用在人形：狼、蝙蝠、霧維持自己的顏色 */
  syncCloth(){
    const pipes=this.renderer?.pipelines,p=pipes?.has?.("HeroCloth")&&pipes.get("HeroCloth");
    if(p&&p.cloth&&this.form==="人")this.heroVisual.setPipeline("HeroCloth");
    else if(pipes)this.heroVisual.resetPipeline();
  }
  syncDress(time){
    const w=this.heroWeapon,v=this.heroVisual,d=this.dress;
    if(!w||!d)return;
    const human=this.form==="人",a=human&&this.weaponKey&&this.weaponMap.get(v.texture.key)?.[Number(v.frame.name)||0];
    w.setVisible(!!a&&v.visible);
    if(a){
      const f=v.flipX?-1:1,dx=(a[0]-v.displayOriginX)*v.scaleX*f,dy=(a[1]-v.displayOriginY)*v.scaleY,c=Math.cos(v.rotation),s=Math.sin(v.rotation);
      w.setPosition(v.x+dx*c-dy*s,v.y+dx*s+dy*c).setFlipX(f<0)
        .setRotation(v.rotation+f*Phaser.Math.DegToRad(a[2])).setAlpha(v.alpha).setDepth(this.weaponFront.has(v.texture.key)?10.1:9.9);
      if(v.isTinted)w.setTint(v.tintTopLeft);else w.clearTint();
      this.turnWeapon(w,a,v,time);
    }else{this.weaponTurn=null;this.hideWeaponEdges()}
    HatLayer.sync(this);BootLayer.sync(this);HaloLayer.sync(this);
    const h=this.hero,show=human&&!this.dead,still=this.fxReduced;
    d.orb.setVisible(show&&!!d.charm);d.core.setVisible(show&&!!d.charm);
    if(show&&d.charm){
      const goal=h.x-this.face*46,gone=d.ox===undefined||Math.abs(goal-d.ox)>220; /* 慢半拍跟在身後 */
      d.ox=gone?goal:d.ox+(goal-d.ox)*.14;d.oy=gone?h.y-136:d.oy+(h.y-136-d.oy)*.2;
      const y=d.oy+(still?0:7*Math.sin(time/380)),k=still?1:1+.1*Math.sin(time/170);
      d.orb.setPosition(d.ox,y).setScale(.92*k);d.core.setPosition(d.ox,y).setScale(.3*k);
      SpiritLayer.sync(this,true,d.ox,y);
    }else SpiritLayer.sync(this,false);
  }
  /* 靴子：跑動時腳邊留下一點光 */
  bootsTrail(time){
    const d=this.dress,b=this.hero.body;
    if(!d?.boots||this.form!=="人"||this.fxReduced||Math.abs(b.velocity.x)<60||time-d.step<46)return;
    d.step=time;
    this.fxParticle({x:this.hero.x-this.face*Phaser.Math.Between(4,26),y:b.bottom-Phaser.Math.Between(2,20),vx:-this.face*46,vy:-14,grav:-30,ttl:430,
      frame:3,tint:d.boots,scale:1.5,alpha:.85,shrink:1.6,depth:9.5});
  }
  playHeroPose(key,rate=1){
    const v=this.heroVisual;
    if(!this.anims.exists(key))return false;
    if(v.anims.currentAnim?.key!==key||!v.anims.isPlaying)v.play(key);
    v.anims.timeScale=rate;
    return true;
  }
  playHeroAnim(action,rate){
    const key=this.cfg.sheet+"-"+action;
    return this.playHeroPose(key+"-anim",rate)||this.playHeroPose(key,rate);
  }
  setHeroFrame(key,frame){
    const v=this.heroVisual;
    if(v.texture.key!==key||String(v.frame.name)!==String(frame)||v.anims.isPlaying)v.stop().setTexture(key,frame);
    v.anims.timeScale=1;
  }
  setMotionFrame(motion,i){this.setHeroFrame(motion.sheets?motion.sheets[i]:motion.key,motion.frame(i))}
  resetHeroLean(){
    if(this.heroAttackLean)this.heroAttackLean.stop();
    this.heroAttackLean=null;
    this.heroLean=0;
  }
  restoreHeroIdle(){
    if(!this.heroVisual?.active||this.form!=="人"||this.dead)return;
    if(this.time.now<this.atkPoseUntil)return;
    /* 鑑定師重擊後拄著法杖喘氣，移動或做其他動作就中斷 */
    const heavy=this.motion?.atk3,pant=heavy?.events?.pant;
    if(pant!=null&&this.time.now<this.comboRestUntil){
      /* v57 喘息是同一段動作的後半：慢慢撐住杖、喘一口、再站直，剛好接回第一下的起手 */
      this.setHeroFrame(heavy.key,heavy.frame(Math.max(pant,this.motionFrameAt(heavy,this.time.now-this.comboRestFrom))));return}
    /* 盜賊連擊的空檔停在收招的備戰姿勢，腳不動；真的停手了才併腳站直，連打時不會一站一蹲 */
    const ready=this.comboStage>=0&&this.motion?.["atk"+(this.comboStage+1)];
    if((ready?.order||ready?.hold)&&this.hero.body.blocked.down&&!this.cast&&!this.dash){this.setMotionFrame(ready,ready.n-1);return}
    if(!this.playHeroAnim("idle"))this.setHeroFrame(this.cfg.sheet,"__BASE");
  }
  applyFormVisual(form){
    const h=this.hero,v=this.heroVisual;
    this.resetHeroLean();
    this.tweens.killTweensOf(v);
    v.stop().clearTint().setAlpha(form==="霧"?.8:1);
    if(this.formGlow&&v.postFX)v.postFX.remove(this.formGlow);
    this.formGlow=null;
    this.syncCloth();
    if(form==="人")this.restoreHeroIdle();
    else{
      this.playFormAnim();
      if(form==="蝙蝠"){
        v.setTint(0xe2d4ff);
        if(v.postFX)this.formGlow=v.postFX.addGlow(0xb18cff,.85,0,false,.16,12);
      }
    }
    this.setHeroBody(FORM_BODY[form]);
    h.body.setAllowGravity(form!=="蝙蝠"&&form!=="霧");
    h.body.setGravityY(0);
    this.syncHeroVisual();
  }
  playFormAnim(){
    const af=this.autoForm;
    if(af?.bounce){this.setHeroFrame(this.heroVisual.texture.key,3);return} /* 收腳的那一格 */
    this.playHeroPose(this.formAnims[FORM_RELIC[this.form]],af?.form==="狼"&&af.top?1+af.v/af.top:1); /* 越快腿動得越快 */
  }
  /* 無 hd23 跳躍素材時沿用基礎動畫或待機圖。 */
  setJumpFrame(n){
    if(this.jumpTilts)n=this.jumpArtFrame(n);
    else if(this.time.now<this.airPoseUntil&&n&&n<5)n=this.cfg.jobKey==="mechanic"?2:0; /* 二段跳：架構師縮身翻一圈，攻城師先屈膝再蹬 */
    if(this.heroJumpSheet)this.setHeroFrame(this.heroJumpSheet,n);
    else if(!this.playHeroAnim("jump"))this.restoreHeroIdle();
  }
  /* v60 鑑定師的跳躍：先蹲再躍起、頂點收腿、下落、俯身伸腳、蹲落。同一姿勢的兩格輪流出，頭髮與衣襬會飄。 */
  jumpArtFrame(n){
    const A=HERO_JUMP_ART,now=this.time.now;
    if(n===0||n===5){this.airTilt=null;return n?A.land:A.crouch}
    if(now-this.takeoffAt<A.push&&n<3){this.airTilt=0;this.airTiltAt=now;return A.crouch}
    const pose=now<this.airPoseUntil?"apex":n<3?"leap":n===3?"apex":this.hero.body.velocity.y>540?"dive":"fall";
    const goal=this.face*Phaser.Math.DegToRad(this.jumpTilts[pose]);
    const dt=Math.min(50,now-(this.airTiltAt||now));this.airTiltAt=now;
    this.airTilt=this.airTilt==null?goal:this.airTilt+(goal-this.airTilt)*(1-Math.exp(-dt/55));
    return A[pose][this.fxReduced?0:Math.floor(now/A.flap)%2];
  }
  /* 起跳時身體已經在上升，畫面上的腳先留在地上蹬一下再追上去：不拖慢操作，但看得出是「跳」出去的。 */
  takeoffLag(time){
    const A=HERO_JUMP_ART,age=time-this.takeoffAt;
    if(!this.jumpTilts||this.form!=="人"||this.dead||age<0||age>=A.push+A.release||this.heroVisual.texture.key!==this.heroJumpSheet)return 0;
    return Math.max(0,this.takeoffY-this.hero.y)*Math.min(1,1-(age-A.push)/A.release);
  }
  /* 架構師二段跳：以身體中心翻一圈 */
  applyAirSpin(time){
    const age=time-this.airSpinAt,v=this.heroVisual;
    if(!(age>=0&&age<320)||this.fxReduced||this.form!=="人"||this.dead||v.texture.key!==this.heroJumpSheet)return;
    const p=age/320,a=this.airSpinFace*Math.PI*2*(1-(1-p)**2),c=Math.cos(a),s=Math.sin(a);
    const cx=this.hero.x,cy=this.hero.y-66,dx=v.x-cx,dy=v.y-cy;
    v.setPosition(cx+dx*c-dy*s,cy+dx*s+dy*c).setRotation(v.rotation+a);
  }
  resetAirJump(){this.airJumped=false;this.airPoseUntil=0;this.airSpinAt=this.takeoffAt=-1e9;this.takeoffY=0;this.airTilt=null}
  /* 快落地時按跳，留給落地後的那一跳，不浪費二段跳 */
  landingSoon(){
    const b=this.hero.body,x=this.hero.x;
    if(b.velocity.y<=0)return false;
    let floor=!this.openField&&this.overBridgeGap(x)||this.quest?.overGap?.(x)?Infinity:GROUND_Y;
    for(const p of this.ledges||[])if(b.bottom<=p.top+2&&x>=p.x1-20&&x<=p.x2+20)floor=Math.min(floor,p.top);
    return floor-b.bottom<b.velocity.y*.09;
  }
  airJump(time,held){
    const h=this.hero,job=this.cfg.jobKey,y=h.body.bottom+2;
    this.airJumped=true;this.jumpBufferUntil=0;this.coyoteUntil=0;
    this.jumpPhase="air";this.jumpCut=!held;
    h.setVelocityY(-HUMAN_JUMP.air*(held?1:JUMP_TAP_MUL));
    this.fallPeakY=Math.min(this.fallPeakY,h.body.bottom);
    this.jumpStretchUntil=time+90;this.takeoffAt=-1e9;
    this.airPoseUntil=time+(job==="mechanic"?320:job==="builder"?75:70);
    if(job==="mechanic"){this.airSpinAt=time;this.airSpinFace=this.face}
    playSfx("jump",{form:this.form,air:true});
    this.airStep(h.x,y,job);
    this.quest?.onAirJump?.();
  }
  /* 二段跳腳下的踏點：三職各自的顏色，鑑定師是魔法陣 */
  airStep(x,y,job){
    const color=job==="builder"?0xffd070:job==="mechanic"?0x61eadd:0xb98cff,light=job==="builder"?0xfff0c4:job==="mechanic"?0xd6fffa:0xf0e2ff;
    const g=this.add.graphics().setDepth(8).setBlendMode(Phaser.BlendModes.ADD).setPosition(x,y).setName("air-step");
    g.fillStyle(color,.28).fillEllipse(0,0,92,22);
    g.lineStyle(3,color,.95).strokeEllipse(0,0,92,22).lineStyle(1.5,light,.95).strokeEllipse(0,0,78,18);
    if(job==="appraiser"){
      /* 兩個交疊的三角形，壓扁成地上的六芒星 */
      for(const o of [0,Math.PI/3]){
        const p=[0,1,2].map(i=>{const a=o+i*Math.PI*2/3;return [Math.cos(a)*37,Math.sin(a)*8.6]});
        g.lineStyle(1.8,light,.9);p.forEach((q,i)=>{const r=p[(i+1)%3];g.lineBetween(q[0],q[1],r[0],r[1])});
      }
    }
    g.setScale(.45);
    this.tweens.add({targets:g,scale:this.fxReduced?1:1.35,duration:150,ease:"Cubic.easeOut"});
    this.tweens.add({targets:g,alpha:0,delay:120,duration:230,onComplete:()=>g.destroy()});
    if(job==="builder")this.fxDust(x,y+4,1.25,.6);
    this.fxBurst(x,y,{n:job==="mechanic"?8:12,dir:Math.PI/2,spread:2.4,speed:[50,190],grav:120,
      colors:[color,light],ttl:[240,480],shrink:.8});
    if(!this.fxReduced)this.fxGhost(.3,170);
  }
  updateCooldownUI(){
    const skill=CLASS_SKILLS[this.cfg.jobKey], spell=MAGIC[this.cfg.jobKey], now=this.time.now;
    applySkillIcons(this.cfg.jobKey);
    this.updateActionButton("tDash",skill.name,0,1,0,skill.hold?"按住":"");
    this.updateActionButton("tMagic",spell.name,this.magicReadyAt-now,this.spellCd(),this.spellCost());
    const el=$("tAtk");if(!el)return;
    const w=this.weapon(),cd=this.form==="人"?w.cd:(w.formCd||w.cd);
    const chaining=this.comboCanContinue(now);
    const rest=this.form==="人"&&now<this.comboRestUntil?this.comboRestUntil-now:0;
    const left=chaining?0:rest||Math.max(0,cd-(now-this.lastAtk));
    const pct=left?Math.round(left/(rest?this.comboRestUntil-this.comboRestFrom:cd)*100):0;
    /* 手感優化：只在值變動時寫 DOM（修前每幀 setAttribute/style 約 140 次/秒的無效樣式重算） */
    if(this._cdPct!==pct){this._cdPct=pct;el.style.setProperty("--cd-pct",pct+"%")}
    const cooling=left>0;if(this._cdCooling!==cooling){this._cdCooling=cooling;el.classList.toggle("cooling",cooling)}
    const lab=chaining?"攻擊，可接下一段":cooling?`攻擊冷卻中 ${Math.ceil(left/100)/10} 秒`:"攻擊";
    if(this._cdChain!==chaining){this._cdChain=chaining;el.classList.toggle("combo-ready",chaining)}
    if(this._cdLabel!==lab){this._cdLabel=lab;el.setAttribute("aria-label",lab)}
  }
  updateActionButton(id,name,remaining,cd,cost=0,badge=""){
    const button=$(id), pct=Math.max(0,Math.ceil(remaining/cd*100));
    const low=cost>this.mana;
    const status=pct?"冷卻 "+Math.ceil(remaining/100)/10+" 秒":low?"魔力不足":"可用";
    const label=name+"，"+status+(cost?"，消耗 "+cost+" MP":badge?"，"+badge+"使用":"");
    if(button.getAttribute("aria-label")!==label)button.setAttribute("aria-label",label);
    const cache=this.actionButtonState??={};
    const state=name+"/"+pct+"/"+low+"/"+cost+"/"+badge;
    if(cache[id]===state)return;
    cache[id]=state;
    button.style.setProperty("--cd-pct",pct+"%");
    button.classList.toggle("cooling",pct>0);
    button.classList.toggle("state-nomana",low);
    button.querySelector(".skill-label b").textContent=name;
    const stateText=button.querySelector(".skill-state");
    if(stateText)stateText.textContent=cost?String(cost):""; /* 觸控鍵只留很小的 MP 數字；不足與否看 state-nomana 與 aria-label（badge 仍寫進 aria-label） */
  }
  hdFit(obj,h){const s=h/obj.frame.height;obj.setScale(s);obj.setData("baseScale",s);return s}
  drawHud() {
    if (this.hudG) this.hudG.setVisible(false);
    if (this.hudT) this.hudT.setVisible(false);
    return; /* DOM HUD（index.html 哥德血條）獨占，canvas HUD 退役避免重疊 */
    const g = this.hudG; if (!g) return;
    g.clear();
    g.fillStyle(0x000000, .65); g.fillRect(10, 10, 560, 42);
    g.lineStyle(2, 0xc9a227); g.strokeRect(10, 10, 560, 42);
    g.fillStyle(0x3a0a12); g.fillRect(18, 24, 190, 15);
    g.fillStyle(0xc0273d); g.fillRect(18, 24, 190 * Math.max(0, this.hp) / this.maxhp, 15);
    this.hudT.setText("HP " + Math.max(0, this.hp) + "/" + this.maxhp +
      "  擊殺 " + this.kills + "  愛心 " + this.hearts + "  形態 " + this.form);
  }
  floatText(x, y, txt, color, size, heartIcon, bg) {
    if (heartIcon) {
      const im = this.add.image(x - 34, y - 12, "heart", 0).setDepth(60).setDisplaySize(26, 26);
      this.tweens.add({ targets: im, y: y - 70, alpha: 0, duration: 900, onComplete: () => im.destroy() });
    }
    const crit=String(txt).includes("暴擊")||(size||0)>=34;
    this.floatSeq=(this.floatSeq||0)+1; /* v15 跳字錯開：左右交替+高度階梯，連擊不疊字 */
    const jx=bg?x:x+(this.floatSeq%2?14:-14)+Phaser.Math.Between(-4,4);
    if(!bg)y-=(this.floatSeq%3)*10;
    const style={ fontFamily: FLOAT_FONT, fontSize: (size || 24) + "px", fontStyle: "bold",
      color: color || "#ffe27a", stroke: "#14081e", strokeThickness: crit?7:5,
      shadow:FLOAT_SHADOW };
    if(bg)style.strokeThickness=7; /* bg＝提示句：不抖、不出畫面；不墊黑框，靠描邊讀 */
    const t = this.add.text(jx, y, txt, style)
      .setDepth(60).setOrigin(.5).setScale(.5).setAngle(bg?0:Phaser.Math.Between(-4,4));
    if(bg&&this.cameras?.main){
      const cam=this.cameras.main,half=t.width/2+16;
      t.setX(Phaser.Math.Clamp(t.x,cam.scrollX+half,cam.scrollX+cam.width-half));
    }
    /* 彈跳：先放大過衝再回穩，同時上飄淡出；暴擊更大更久 */
    this.tweens.add({targets:t,scaleX:crit?1.22:1.12,scaleY:crit?1.22:1.12,
      duration:120,ease:"Back.Out",onComplete:()=>{
        if(t.active)this.tweens.add({targets:t,scaleX:1,scaleY:1,duration:110,ease:"Quad.Out"})}});
    this.tweens.add({ targets: t, y: y-(crit?76:58), alpha: 0,
      duration: crit?1150:900, delay:crit?180:60, ease:"Quad.Out",
      onComplete: () => t.destroy() });
    return t;
  }
  /* ---------- FX 實作 ---------- */
  fxInit(){
    this.fxParts=[];this.fxGhosts=[];this.wolfEcho=null;this.fxFreezeUntil=0;this.fxShakeUntil=0;
    this.fxLastAmbient=0;this.fxLastTrail=0;this.fxLastGhost=0;this.fxLastDust=0;
    this.fxWasFloor=true;this.fxPrevVy=0;this.fallPeakY=GROUND_Y;this.jumpStretchUntil=0;
    const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const readMotion=()=>{this.fxReduced=!!reduced?.matches};
    readMotion();
    reduced?.addEventListener?.("change",readMotion);
    this.events.once("shutdown",()=>reduced?.removeEventListener?.("change",readMotion));
    FX_DEFS.forEach(d=>{
      if(!this.textures.exists(d.key)){ /* fallback 色塊 strip */
        const col=d.key.includes("smoke")||d.key.includes("dust")?"#8a93b8":"#f3d27a";
        this.textures.addSpriteSheet(d.key,fbCanvas(d.frames,d.fw,d.fh,(x,i,w,h)=>{
          /* v24 fallback 用柔和放射光暈+星點，禁止 C 字圓弧雜訊（門中央殘影根源） */
          const k=.55+.45*Math.sin(i/Math.max(1,d.frames-1)*Math.PI);
          const g=x.createRadialGradient(w/2,h/2,2,w/2,h/2,Math.min(w,h)*.48);
          g.addColorStop(0,"rgba(255,244,214,"+(.85*k)+")");
          g.addColorStop(.35,col+"aa");g.addColorStop(1,"rgba(0,0,0,0)");
          x.fillStyle=g;x.fillRect(0,0,w,h);
          x.fillStyle="rgba(255,244,214,"+(.9*k)+")";
          [[.5,.5],[.34,.4],[.66,.38],[.42,.64],[.6,.62]].forEach(([px,py])=>{
            x.beginPath();x.arc(w*px,h*py,Math.max(1.5,w/42),0,7);x.fill()});}),
          {frameWidth:d.fw,frameHeight:d.fh});
      }
      if(d.rate>0&&!this.anims.exists(d.key+"-play"))this.anims.create({key:d.key+"-play",
        frames:this.anims.generateFrameNumbers(d.key,{start:0,end:d.frames-1}),frameRate:d.rate,
        repeat:d.key==="fx-door-glow"?-1:0});
    });
    if(this.textures.exists("fx-magic-hit")&&!this.anims.exists("fx-magic-hit-play"))
      this.anims.create({key:"fx-magic-hit-play",frames:this.anims.generateFrameNumbers("fx-magic-hit",{start:0,end:3}),frameRate:21,repeat:0});
    if(this.textures.exists("fx-hit-hd")&&!this.anims.exists("fx-hit-hd-play"))
      this.anims.create({key:"fx-hit-hd-play",frames:this.anims.generateFrameNumbers("fx-hit-hd",{start:0,end:5}),frameRate:22,repeat:0});
  }
  fxJob(){return FX_JOB[this.cfg.jobKey]||FX_JOB.builder}
  fxOneShot(key,x,y,opts){
    opts=opts||{};
    const sp=this.add.sprite(x,y,key,0).setDepth(opts.depth||12);
    if(opts.blend!=="NORMAL")sp.setBlendMode(Phaser.BlendModes.ADD);
    if(opts.flip)sp.setFlipX(true);
    if(opts.display)sp.setDisplaySize(opts.display,opts.display);else if(opts.scale)sp.setScale(opts.scale);
    if(opts.alpha!==undefined)sp.setAlpha(opts.alpha);
    if(opts.tint)sp.setTint(opts.tint);
    if(opts.originY!==undefined)sp.setOrigin(.5,opts.originY);
    if(opts.angle)sp.setAngle(opts.angle);
    sp.play(key+"-play");
    sp.once("animationcomplete",()=>sp.destroy());
    this.time.delayedCall(opts.life||900,()=>sp.active&&sp.destroy());
    return sp;
  }
  fxParticle(o){
    const idx=FxUtil.pickSlot(this.fxParts,FX_MAX_PARTICLES);
    let p;
    if(idx===-1){p={spr:this.add.sprite(o.x,o.y,o.tex||"fx-particle",o.frame||0)};this.fxParts.push(p)}
    else p=this.fxParts[idx];
    Object.assign(p,{active:true,born:this.time.now,x:o.x,y:o.y,vx:o.vx||0,vy:o.vy||0,
      grav:o.grav||0,drag:o.drag||0,life:0,ttl:o.ttl||600,spin:o.spin||0,angle:o.angle||0,
      scale:o.scale||1,shrink:o.shrink||0,alpha0:o.alpha===undefined?1:o.alpha,fade:o.fade!==false});
    const sp=p.spr;
    sp.setTexture(o.tex||"fx-particle",o.frame||0).setPosition(o.x,o.y)
      .setDepth(o.depth||13).setVisible(true).setActive(true)
      .setBlendMode(o.blend==="NORMAL"?Phaser.BlendModes.NORMAL:Phaser.BlendModes.ADD)
      .setScale(p.scale).setAlpha(p.alpha0).setAngle(p.angle);
    if(o.tint)sp.setTint(o.tint);else sp.clearTint();
    return p;
  }
  fxBurst(x,y,o){
    o=o||{};let n=o.n||10;if(this.fxReduced)n=Math.ceil(n/2);
    const colors=o.colors||this.fxJob().parts,frames=o.frames||[0,1,2,3,7];
    const dir=o.dir===undefined?-Math.PI/2:o.dir,spread=o.spread===undefined?Math.PI*2:o.spread;
    const sp=o.speed||[60,260];
    for(let i=0;i<n;i++){
      const a=dir+(Math.random()-.5)*spread,v=Phaser.Math.Between(sp[0],sp[1]);
      this.fxParticle({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,grav:o.grav||420,
        drag:o.drag||1.2,ttl:Phaser.Math.Between(o.ttl?o.ttl[0]:320,o.ttl?o.ttl[1]:680),
        frame:frames[Math.floor(Math.random()*frames.length)],tex:o.tex,
        tint:colors[Math.floor(Math.random()*colors.length)],
        scale:(o.scale||1)*Phaser.Math.FloatBetween(.7,1.5),
        alpha:o.alpha,blend:o.blend,spin:Phaser.Math.FloatBetween(-.5,.5),
        shrink:o.shrink===undefined?.9:o.shrink,depth:o.depth});
    }
  }
  /* 狼影：依走過的距離等距留下銀藍色狼影，越舊越淡 */
  /* 急速狼影：世界座標的殘影在 10 倍速下一閃就出畫面，所以改成跟在狼身後的一串分身，
     由近到遠變淡變藍、腳步各差一格；剛到急速時從狼身上拉開，停下後留在原地淡出。 */
  wolfEchoes(delta){
    const af=this.autoForm,v=this.heroVisual;
    const on=af?.form==="狼"&&af.rush&&!af.bounce&&!this.fxReduced&&!this.dead;
    if(!on&&!this.wolfEcho?.live)return;
    const E=WOLF_ECHO,pool=(this.wolfEcho??={live:false,open:0,path:[],spr:[]});
    if(!on){
      let left=false;
      pool.open=0;pool.path.length=0;
      for(const g of pool.spr){g.alpha*=Math.exp(-delta/70);if(g.alpha<.03)g.setVisible(false);else left=true}
      pool.live=left;return;
    }
    this.syncHeroVisual();
    pool.live=true;pool.open=Math.min(1,pool.open+delta/160);
    pool.path.unshift([v.x,v.y]);pool.path.length=Math.min(pool.path.length,40);
    const first=pool.path.at(-1),n=this.textures.get(v.texture.key).frameTotal-1,now=Number(v.frame.name)||0;
    for(let k=0;k<E.alpha.length;k++){
      const d=E.gap*(k+1)*pool.open,g=pool.spr[k]??=this.add.sprite(0,0,v.texture.key,0);
      if(Math.abs(v.x-first[0])<d){g.setVisible(false);continue} /* 還沒跑過的地方不放分身 */
      let y=v.y;
      for(let i=1;i<pool.path.length;i++){const [px,py]=pool.path[i];if(Math.abs(v.x-px)>=d){y=py;break}}
      g.setTexture(v.texture.key,n>1?((now-(k+1))%n+n)%n:v.frame.name).setVisible(true).setDepth(9-k*.01)
        .setPosition(v.x-af.face*d,y).setOrigin(v.originX,v.originY).setFlipX(v.flipX).setScale(v.scaleX,v.scaleY)
        .setRotation(v.rotation).setAlpha(E.alpha[k]).setTint(E.tint[k]);
    }
  }
  wolfTrail(af,fromX,fromY,gap=84,ttl=480){
    if(this.fxReduced)return;
    const now=this.time.now,dt=Math.min(250,now-(af.trailAt??now));af.trailAt=now;
    const dx=this.hero.x-fromX,len=Math.abs(dx);
    let at=gap-(af.trail||0);
    for(let n=0;at<=len&&n<8;at+=gap,n++){
      const k=at/len;
      this.fxGhost(.78,ttl,{x:fromX+dx*k,y:fromY+(this.hero.y-fromY)*k},0x6f9dff,(1-k)*dt); /* 卡頓時一次補多道，較早經過的也較淡 */
    }
    af.trail=((af.trail||0)+len)%gap;
  }
  fxGhost(alpha,ttl,pos,tint,age=0){
    if(!this.heroVisual)return;
    this.syncHeroVisual();
    const v=this.heroVisual;
    const idx=FxUtil.pickSlot(this.fxGhosts,FX_MAX_GHOSTS);
    let g;
    if(idx===-1){g={spr:this.add.sprite(0,0,v.texture.key,0)};this.fxGhosts.push(g)}
    else g=this.fxGhosts[idx];
    Object.assign(g,{active:true,born:this.time.now-age,ttl:ttl||280,alpha0:alpha||.42});
    g.spr.setTexture(v.texture.key,v.frame.name)
      .setPosition(v.x+(pos?pos.x-this.hero.x:0),v.y+(pos?pos.y-this.hero.y:0)).setDepth(9).setVisible(true).setActive(true)
      .setOrigin(v.originX,v.originY).setFlipX(v.flipX).setScale(v.scaleX,v.scaleY)
      .setRotation(v.rotation).setAlpha(g.alpha0)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(tint??this.fxJob().ghost);
    const w=this.heroWeapon,on=!!w?.visible;
    if(on){
      g.arm??=this.add.image(0,0,w.texture.key).setBlendMode(Phaser.BlendModes.ADD);
      g.arm.setTexture(w.texture.key).setPosition(w.x+(pos?pos.x-this.hero.x:0),w.y+(pos?pos.y-this.hero.y:0)).setDepth(9)
        .setFlipX(w.flipX).setScale(w.scaleX,w.scaleY).setRotation(w.rotation).setAlpha(g.alpha0).setTint(tint??this.fxJob().ghost);
    }
    g.arm?.setVisible(on); /* v15 殘影不用tintFill死色塊，multiply保留細節 */
  }
  fxAttack(hit,shape){
    if(shape.kind==="star")return; /* 星星與爆光由 starShow 統一演出 */
    /* v59 紫晶法球：旋轉的光體＋朝飛行方向的晶石＋彗尾；段數越高晶石越多。 */
    const {kind,x,rx,ry,face}=shape,y=shape.y,reduced=this.fxReduced;
    const g=hit.fx??=this.add.graphics().setDepth(12);
    const shards=kind==="orb3"?3:kind==="orb2"?2:1;
    const skin=this.magicSkin||"",glow=this.tone(0,0x7a35e0),pale=this.tone(1,0xd9b0ff);
    if(!hit.orb&&this.textures.exists("fx-orb")&&this.textures.exists("fx-shard")){
      hit.orb=[this.add.image(x,y,"fx-orb"+skin).setDepth(12.1).setBlendMode(Phaser.BlendModes.ADD),
        ...Array.from({length:shards},()=>this.add.image(x,y,"fx-shard"+skin).setDepth(12.2))];
      g.once("destroy",()=>hit.orb.forEach(o=>o.destroy()));
    }
    g.clear().setPosition(x,y);
    if(hit.target?.body?.enable){ /* 被追蹤的目標身上轉著一圈細光弧，看得出法球鎖定誰 */
      const c=hit.target.body.center,r=Math.min(58,Math.max(hit.target.body.width,hit.target.body.height)*.62),spin=reduced?0:this.time.now*.006;
      g.lineStyle(2,pale,.6);
      for(let i=0;i<3;i++)g.beginPath().arc(c.x-x,c.y-y,r,spin+i*2.094,spin+i*2.094+1.1).strokePath();
    }
    const path=hit.orbPath??=[];
    path.unshift({x,y});if(path.length>7)path.length=7;
    if(!reduced)for(let i=path.length-1;i>0;i--){
      const a=path[i],b=path[i-1],k=1-i/path.length,w=ry*.85*k;
      const len=Math.hypot(b.x-a.x,b.y-a.y)||1,nx=-(b.y-a.y)/len,ny=(b.x-a.x)/len,w0=ry*.85*Math.max(0,k-1/path.length);
      for(const [wide,color,alpha] of [[1,glow,.34],[.45,pale,.55]])
        g.fillStyle(color,alpha*k).fillPoints([{x:a.x-x+nx*w0*wide,y:a.y-y+ny*w0*wide},{x:b.x-x+nx*w*wide,y:b.y-y+ny*w*wide},
          {x:b.x-x-nx*w*wide,y:b.y-y-ny*w*wide},{x:a.x-x-nx*w0*wide,y:a.y-y-ny*w0*wide}],true);
    }
    if(!hit.orb){ /* 圖沒載到時的手繪版 */
      g.fillStyle(0x8443db,.8).fillEllipse(0,0,rx*1.7,ry*1.7);g.lineStyle(2,0xf4e2ff,.8).strokeEllipse(0,0,rx*1.9,ry*1.9);
      g.fillStyle(0xf3dfff,.95).fillPoints([{x:-rx*.6,y:0},{x:0,y:-ry*.35},{x:rx*.7,y:0},{x:0,y:ry*.35}],true);
      return;
    }
    const age=this.time.now-hit.hitStart,prev=path[1],tilt=prev?Math.atan2(y-prev.y,Math.abs(x-prev.x)||1)*face:0;
    const [body,...gems]=hit.orb;
    body.setPosition(x,y).setDisplaySize(rx*5,ry*5).setRotation(reduced?0:face*age*.014);
    gems.forEach((gem,i)=>{
      const a=reduced?i*2.1:age*.017+i*Math.PI*2/shards,far=shards>1?ry*.42:0;
      gem.setPosition(x-face*(shards>1?Math.cos(a)*rx*.18:0),y+Math.sin(a)*far).setFlipX(face<0).setRotation(tilt)
        .setDisplaySize(rx*(shards>1?1.25:1.7),ry*(shards>1?.52:.82)).setAlpha(.95);
    });
    if(!reduced&&this.time.now-(hit.dustAt||0)>28){
      hit.dustAt=this.time.now;
      this.fxBurst(x-face*rx*.6,y,{n:shards,dir:face>0?Math.PI:0,spread:1.4,speed:[20,90],grav:60,colors:[pale,this.tone(0,0x9a5cff),0xffe9c2],ttl:[180,360],scale:.8});
    }
  }
  /* v62 追蹤：前方射程內、轉得過去的最近一個敵人或咒卷；背後、牆後、射程外的與赤焰（要跳起來打）不追。 */
  orbTarget(hit,x,y,rx){
    const {face}=hit,ORB_TURN=this.orbTurn();let best=null,near=Infinity;
    for(const m of this.foes()){
      if(!m?.body?.enable||m.urgent||hit.hitSet.has(m)||m.getData("dead"))continue;
      const {left,right}=m.body,edge=face>0?left:right,far=face>0?right:left,gap=(edge-x)*face-rx;
      if((far-x)*face<0||(edge-hit.originX)*face>hit.range||gap>=near)continue;
      if(hit.stopX!==undefined&&(edge-hit.stopX)*face>=0)continue;
      /* 飛到牠後緣（或射程盡頭、牆邊）之前追得上才鎖定；中途才換目標要先轉向，少給一點餘裕 */
      const reach=Math.max(0,Math.min((far-x)*face,hit.range-rx-(x-hit.originX)*face,hit.stopX===undefined?Infinity:(hit.stopX-x)*face-rx));
      if(Math.abs(this.orbAimY(y,m.body)-y)>reach*ORB_TURN+(hit.target===undefined||hit.target===m?rx:0))continue;
      near=gap;best=m;
    }
    return best;
  }
  /* 法球從杖尖朝目標走直線（目標移動就跟著修正）；沒有目標就維持高度水平飛。判定與畫面用同一條路。 */
  orbTurn(){return this.arm.tune?.turn??ORB_TURN}
  steerOrb(hit,shape){
    const fly=hit.fly??={x:shape.x,y:shape.y,slope:null},dx=Math.abs(shape.x-fly.x),ORB_TURN=this.orbTurn();
    if(ORB_TURN<1&&hit.tipLift!==undefined){ /* 不太會轉彎的杖：先從杖尖降到胸口高度，再直直飛出去 */
      const left=hit.profile.start+110-Math.abs(fly.x-hit.originX),low=hit.originY-hit.profile.lift;
      if(left>0){fly.y+=Phaser.Math.Clamp((low-fly.y)*Math.min(1,dx/left),-dx,dx);fly.x=shape.x;fly.slope=0;hit.target=null;return {...shape,y:fly.y}}
    }
    const target=hit.target=this.orbTarget(hit,fly.x,fly.y,shape.rx);
    let want=0,aim=null;
    if(target){
      const b=target.body,gap=((hit.face>0?b.left:b.right)-fly.x)*hit.face-shape.rx,run=Math.max(gap,1);
      aim=this.orbAimY(fly.y,b);want=Phaser.Math.Clamp((aim-fly.y)/run,-ORB_TURN,ORB_TURN);
    }
    /* 出手就對準；途中換方向則在 40 px 內轉過去 */
    fly.slope=fly.slope===null?want:fly.slope+(want-fly.slope)*Math.min(1,dx/40);
    let dy=fly.slope*dx;
    if(aim!==null&&dy*(aim-fly.y)>=0&&Math.abs(dy)>Math.abs(aim-fly.y))dy=aim-fly.y; /* 到了目標高度就不再往上／往下 */
    fly.x=shape.x;fly.y+=dy;
    return {...shape,y:fly.y};
  }
  orbAimY(y,{top,bottom}){const h=bottom-top;return Phaser.Math.Clamp(y,top+h*.12,bottom-h*.2)}
  /* 法球撞上目標：停下、在接觸點爆開，光、震動、停格與聲音同一刻發生。 */
  fxMagicHit(x,y,face,stage,from,wide=1){
    const size=([140,162,232][stage]||140)*wide,reduced=this.fxReduced;
    if(from&&!reduced){ /* 最後一小段路補成光痕，近身或掉幀時也看得到法球飛過去 */
      const g=this.add.graphics().setDepth(12),dx=x-from.x,dy=y-from.y,len=Math.hypot(dx,dy)||1,w=[9,11,16][stage];
      for(const [k,c,a] of [[1,this.tone(0,0x8a45f0),.6],[.45,this.tone(1,0xf0dcff),.95]])
        g.fillStyle(c,a).fillPoints([{x:from.x,y:from.y},{x:x-dy/len*w*k,y:y+dx/len*w*k},{x:x+dy/len*w*k,y:y-dx/len*w*k}],true);
      this.tweens.add({targets:g,alpha:0,duration:130,onComplete:()=>g.destroy()});
    }
    if(this.textures.exists("fx-magic-hit")){
      const sp=this.fxOneShot("fx-magic-hit"+(this.magicSkin||""),x,y,{display:size,depth:14,life:420,alpha:reduced?.6:stage===2?.84:1,flip:face<0});
      if(!reduced){const k=sp.scaleX;sp.setScale(k*.72);this.tweens.add({targets:sp,scaleX:k*1.12,scaleY:k*1.12,duration:210,ease:"Cubic.Out"})}
    }else this.fxSpark(x,y,size/118,0xc79bff,.9);
    if(reduced)return;
    /* 衝擊波與往後噴的晶屑 */
    const ring=this.add.graphics().setDepth(13).setPosition(x,y).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.addCounter({from:0,to:1,duration:[210,230,330][stage],onUpdate:tw=>{
      const p=tw.getValue(),e=1-(1-p)**3,r=size*(.12+.34*e),q=(1-p)**1.5;
      ring.clear().lineStyle(2+[12,14,22][stage]*q,this.tone(0,0x8f4dff),.6*q).strokeEllipse(0,0,r*1.8,r*1.9);
      ring.lineStyle(1+[4,5,8][stage]*q,this.tone(1,0xe6ccff),.8*q).strokeEllipse(0,0,r*1.8,r*1.9);
    },onComplete:()=>ring.destroy()});
    this.fxBurst(x,y,{n:[12,15,26][stage],dir:face>0?0:Math.PI,spread:2.3,speed:[130,[380,420,560][stage]],grav:520,
      colors:[0xffffff,this.tone(1,0xd9b0ff),this.tone(0,0x9a5cff),0xffe2a0],ttl:[260,560],scale:1.25,shrink:1});
  }
  fxSpark(x,y,scale,tint,alpha){ /* 接觸後的命中星爆 */
    if(this.textures.exists("fx-hit-hd")){
      this.fxOneShot("fx-hit-hd",x,y,{display:Math.round(118*(scale||1)),depth:14,life:300,alpha:alpha===undefined?.55:Math.max(alpha,.5),tint:tint||0xffd76a});
      } /* v28 星爆不疊純白核心 */
    else this.fxOneShot("fx-hit-spark",x,y,{scale:scale||1,life:420})}
  fxRing(x,y,tint,scale){this.fxOneShot("fx-impact-ring",x,y,
    {tint:tint||0xf3d27a,scale:scale||1,life:460})}
  fxDust(x,y,scale,alpha){this.fxOneShot("fx-dust",x,y,
    {blend:"NORMAL",scale:scale||1.25,alpha:alpha===undefined?.8:alpha,originY:.82,depth:8,life:640})}
  fxSmoke(x,y,scale){this.fxOneShot("fx-smoke",x,y,
    {blend:"NORMAL",scale:scale||1.15,alpha:.92,depth:11,life:720})}
  fxPillar(x,scale){this.fxOneShot("fx-light-pillar",x,GROUND_Y+4,
    {scale:scale||1,originY:1,depth:11,life:820})}
  fxHeartFlash(x,y){
    this.fxOneShot("fx-heart-flash",x,y,{life:420,scale:.7,alpha:.4});
    this.fxBurst(x,y,{n:10,dir:-Math.PI/2,spread:2.2,speed:[40,150],grav:-150,
      colors:[0xff9db0,0xe5484d,0xf3d27a],ttl:[420,780],shrink:.6});
  }
  /* 怪物倒下：一縷幽藍魂火往上飄散，不蓋任何字。 */
  fxSoul(x,y){
    if(this.fxReduced)return;
    this.fxBurst(x,y,{n:10,dir:-Math.PI/2,spread:.9,speed:[40,120],grav:-120,colors:[0x9fe0ff,0xd9f3ff,0xb79bff],ttl:[520,980],scale:1.15});
    this.fxRing(x,y,0x9fd8ff,.8);
  }
  fxDissolve(x,y,boss){
    this.fxBurst(x,y,{n:boss?34:18,speed:[50,boss?340:240],grav:520,
      colors:[0xe8e4d8,0xfff4d6,0xf3d27a,0x8a93b8],frames:[5,2,1,0],ttl:[420,900]});
    this.fxBurst(x,y-14,{n:boss?18:9,dir:-Math.PI/2,spread:1.8,speed:[36,130],grav:-190,
      colors:[0xc9a0ff,0xf3d27a],ttl:[560,1050],shrink:.55});
    this.fxRing(x,y,boss?0xc9a0ff:0xf3d27a,boss?1.9:1.05);
  }
  clearHitstop(){
    clearTimeout(this.fxFreezeTimer);this.fxFreezeTimer=null;
    this.fxFreezeUntil=0;
    if(!this.fxFrozen)return;
    this.fxFrozen=false;
    if(this.quakeFreeze)return; /* 地裂停格由自己的流程恢復。 */
    this.physics?.world?.resume();
    this.anims?.resumeAll();
  }
  fxHitstop(ms){
    if(this.fxReduced)ms=Math.round(ms*.4);
    this.fxFreezeUntil=Math.max(this.fxFreezeUntil,performance.now()+ms);
    if(this.fxFrozen)return;
    this.fxFrozen=true;
    this.physics.world.pause();
    this.anims.pauseAll();
    const release=()=>{
      const left=this.fxFreezeUntil-performance.now();
      if(left>4)this.fxFreezeTimer=setTimeout(release,left);
      else this.clearHitstop();
    };
    this.fxFreezeTimer=setTimeout(release,ms);
  }
  fxShake(dur,intensity){
    if(this.fxReduced)return;
    const now=this.time.now;if(now<this.fxShakeUntil)return;
    this.fxShakeUntil=now+110;
    this.cameras.main.shake(dur,intensity);
  }
  fxAmbient(time){
    if(time-this.fxLastAmbient<150)return;
    this.fxLastAmbient=time;
    const cam=this.cameras.main;
    const lit=this.candles.filter(c=>c.active&&c.getData("on")&&!c.getData("prop")&&
      c.x>cam.scrollX-40&&c.x<cam.scrollX+1000);
    if(lit.length&&Math.random()<.85){
      const c=lit[Math.floor(Math.random()*lit.length)];
      this.fxParticle({x:c.x+Phaser.Math.Between(-7,7),y:c.y-30,
        vx:Phaser.Math.Between(-14,14),vy:Phaser.Math.Between(-56,-28),grav:-14,
        drag:.4,ttl:Phaser.Math.Between(950,1650),tex:"fx-ember",
        frame:Phaser.Math.Between(0,3),scale:Phaser.Math.FloatBetween(.75,1.35),
        alpha:.92,shrink:.35,depth:8});
    }else{ /* 月光浮塵 */
      this.fxParticle({x:cam.scrollX+Phaser.Math.Between(30,930),
        y:Phaser.Math.Between(60,420),vx:Phaser.Math.Between(-9,9),
        vy:Phaser.Math.Between(5,17),grav:0,ttl:Phaser.Math.Between(1600,2600),
        frame:0,tint:0xaeb8dd,scale:.55,alpha:.32,shrink:.12,depth:4});
    }
    if(this.nearDoor&&this.nearDoor.glow&&Math.random()<.6)
      this.fxParticle({x:this.nearDoor.x+Phaser.Math.Between(-42,42),
        y:GROUND_Y-Phaser.Math.Between(10,190),vx:0,vy:-34,grav:-24,ttl:760,
        frame:3,tint:0xf3d27a,scale:.9,depth:9});
  }
  fxUpdate(time,delta){
    const dt=Math.min(delta||16,50);
    this.fxParts.forEach(p=>{if(!p.active)return;
      if(!FxUtil.step(p,dt)){p.active=false;p.spr.setVisible(false);return}
      p.spr.setPosition(p.x,p.y).setAngle(p.angle).setScale(p.scale)
        .setAlpha(p.fade?p.alpha0*Math.max(0,1-p.life/p.ttl):p.alpha0);});
    this.fxGhosts.forEach(g=>{if(!g.active)return;
      const k=(time-g.born)/g.ttl;
      if(k>=1){g.active=false;g.spr.setVisible(false);g.arm?.setVisible(false);return}
      g.arm?.setAlpha(g.alpha0*(1-k));
      g.spr.setAlpha(g.alpha0*(1-k))
        .setScale(g.spr.scaleX*1.003,g.spr.scaleY*1.003);});
    /* 手動狼形跑起來時，殘影和一鍵狼衝相同 */
    if(this.form==="狼"&&!this.autoForm&&Math.abs(this.hero.body.velocity.x)>260){
      const run=this.wolfRun;
      if(run&&time-run.trailAt<250)this.wolfTrail(run,run.x,run.y);
      else this.wolfRun={trailAt:time};
      this.wolfRun.x=this.hero.x;this.wolfRun.y=this.hero.y;this.wolfRun.trailAt=time;
    }else this.wolfRun=null;
    this.wolfEchoes(delta);
    this.bootsTrail(time);
    this.fxAmbient(time);
    /* 信使飛彈的尾焰：咒卷紫、赤焰紅 */
    if(time-this.fxLastTrail>52){
      this.fxLastTrail=time;
      if(this.letters)this.letters.getChildren().forEach(L=>{
        if(L.active)this.fxParticle({x:L.x-Math.sign(L.body?.velocity.x||0)*14,y:L.y+Phaser.Math.Between(-8,8),
          vx:Phaser.Math.Between(-24,24),vy:Phaser.Math.Between(-46,-8),grav:-70,ttl:360,frame:1,
          tint:L.urgent?0xff5a3c:0xa45cff,scale:1.25,alpha:.75,shrink:.4,depth:10.5});});
      if(this.form==="蝙蝠"||this.form==="霧")
        this.fxParticle({x:this.hero.x-this.face*18,y:this.hero.y+Phaser.Math.Between(-16,20),
          vx:-this.face*30,vy:12,grav:-24,ttl:520,frame:1,
          tint:this.form==="霧"?0xaeb8dd:0x6a3fd4,scale:1.1,alpha:.55,shrink:.8});
      if(this.form==="狼"&&Math.abs(this.hero.body.velocity.x)>260){
        if(this.hero.body.blocked.down)this.fxDust(this.hero.x-this.face*26,this.hero.body.bottom+2,1.05,.55);
      }
    }
  }
  /* v23 變身：同鍵開關、他鍵直接切換、無到期只耗魔；遺物未解鎖/冷卻/缺魔擋下並提示 */
  transform(f) {
    if (this.handsOff) return;
    if (this.ended || this.dead || (this.dash&&!this.dash.hold) || this.cast || !this.hero) return;
    const now = this.time.now;
    if(this.autoForm&&this.form===f)return; /* v25 衝刺中的狼連點忽略；他形態可連招接續 */
    const chained=!!(this.autoForm&&this.form!==f);
    if (this.form === f) {
      if(now-this.lastTransformAt<(this.flying?200:450))return; /* 防 pointerdown+click/鍵盤重複誤觸 */
      if(this.flying||S.transformMode==="manual")this.revertForm("toggle");
      return; }
    const key=FORM_RELIC[f]; if(!key)return;
    if(!relicUnlocked(key)){
      setMsg("還沒拿到「"+RELICS[key].name+"」。"+ABILITY_SEARCH,true);return}
    if (this.quest?.data?.noForm && !this.quest.done(this.quest.data.solve)) return this.quest.say0?.("這裡變身會把石頭撞亂，用走的就好。");
    if(!this.formAnims[key]){
      const token=this.transformArtToken={};
      setMsg("正在準備"+RELICS[key].name+"…");
      this.loadFormArt(key).then(ok=>{
        if(ok&&this.transformArtToken===token&&battleScene===this&&canResumeExplore())this.transform(f);
      });
      return
    }
    this.transformArtToken=null;
    const cdUntil=(this.transformCdUntilByForm||{})[f]||0;
    if(now<cdUntil){
      setMsg(f+"冷卻中，還要 "+Math.ceil((cdUntil-now)/1000)+" 秒（其他形態可連招）。");
      updateSkillUI();return}
    if(S.transformMode==="manual"&&now-this.lastTransformAt<180)return; /* 防連點誤觸；連招不受限 */
    const st=relicStats(key);
    if(this.mana<st.entry){
      setMsg("魔力不足：變身"+f+"需要 "+st.entry+" 魔力（目前 "+Math.floor(this.mana)+"）。");
      updateSkillUI();return}
    if(chained){const prev=this.autoForm.form;this.transformCdUntilByForm[prev]=now+(AUTO_FORM_CD[prev]||1200);this.autoForm=null}
    this.mana-=st.entry;this.lastTransformAt=now;playSfx("transform",{form:f});
    this.fxSmoke(this.hero.x,this.hero.body.center.y,f==="狼"?.9:1.2);
    /* v27 狼衝刺起點：銀藍+淡金、無白光、alpha收斂 */
    this.fxBurst(this.hero.x,this.hero.body.center.y,f==="狼"
      ?{n:14,speed:[40,190],grav:90,ttl:[280,560],alpha:.55,scale:.85,colors:[0xaeb8dd,0xd8e6ff,0xf3d27a]}
      :{n:16,speed:[50,230],grav:120,ttl:[340,720]});
    this.fxGhost(f==="狼"?.32:.5);
    this.atkPoseToken=(this.atkPoseToken||0)+1;
    this.atkPoseUntil=0;this.hurtUntil=0;this.landSquashUntil=0;
    this.comboStage=-1;this.comboQueued=false;this.atkBufferUntil=0;this.clearClassActions();this.clearAttacks();this.jumpPhase=null;
    this.form=f;this.formUntil=0;this.flyLowTold=this.flyCapTold=false;
    const auto=f==="狼"&&S.transformMode!=="manual"; /* 蝠與霧一律是開關式 */
    this.autoForm=auto?{form:f,start:now,until:now+AUTO_FORM_MS[f],face:this.face,startX:this.hero.x,startY:this.hero.y,hold:true}:null;
    this.applyFormVisual(f);
    /* 狼的身體比人寬：貼著柵欄變身會卡進柵欄，先退回自己那一側，才不會被推到對面 */
    if(f==="狼"){
      const x=this.fenceClamp(this.hero.x,this.hero.x,this.hero.y);
      if(x!==this.hero.x){this.hero.setPosition(x,this.hero.y);this.syncHeroBody()}
    }
    else if(f==="蝙蝠")this.leaveFence(); /* 在柵欄裡由霧變蝠：先移到柵欄外 */
    if(this.autoForm){this.autoForm.startX=this.hero.x;this.autoForm.startY=this.hero.y} /* v27 衝刺起點以貼地後位置為準 */
    if(f==="狼")this.hero.setVelocityX(this.face*Math.max(Math.abs(this.hero.body.velocity.x),
      this.cfg.stats.speed*80*st.speedMul*.85)); /* 狼高速衝起步 */
    else this.hero.setVelocityY(this.hero.body.bottom<=GROUND_Y-st.cap-(this.rise||0)+2?0:f==="蝙蝠"?-430:-310); /* 變身先離地一點，再由玩家控制 */
    const right=isDesktop()?"按住 "+KeyInput.first("right"):"推搖桿往右";
    if(f==="狼")setMsg((auto?"一鍵變身：狼（":"手動變身：狼（")+RELICS[key].name+" Lv"+relicLevel(key)+"）"+
      (auto?"按住越衝越快，出現狼影就無敵。":"高速衝撞，魔力回復中；同鍵再按變回人形。"),true);
    else if(f==="蝙蝠"&&this.hero.x>=DEMO.x&&this.hero.x<DEMO.bridgeGap[1])setMsg("蝠："+right+"飛過斷橋，到對岸再點一次變回人形。",true);
    else setMsg(f+(f==="蝙蝠"?"：上下左右飛":"：上下左右飄，可穿過鐵柵欄")+"，再點一次變回人形。",true);
    updateSkillUI();this.drawHud();
  }
  /* 不是霧的形態不能留在柵欄裡：推到最近一側 */
  leaveFence(){
    const fx=DEMO.fenceX;
    if(this.openField||Math.abs(this.hero.x-fx)>=44||this.hero.body.bottom<=GROUND_Y-DEMO.fenceH)return;
    this.hero.setPosition(fx+(this.hero.x<fx?-1:1)*46,this.hero.y);this.syncHeroBody();
  }
  /* v61 蝠與霧：上下左右直接控速，放開就停在空中輕輕浮動；不低於地面，斷橋上方也不會沉下去。 */
  flyStep(time,dt,stats){
    const b=this.hero.body,rooted=!!this.quest?.rooted,stick=rooted?0:BattleInput.axisY,mag=Math.abs(stick); /* 講話、演出時停在原地 */
    b.setAllowGravity(false);b.setGravityY(0);
    const up=KeyInput.isDown("jump")||BattleInput.jump||(KeyInput.down.has("ArrowUp")&&KeyInput.actionsFor("ArrowUp").includes("door"));
    const keys=rooted?0:(KeyInput.isDown("down")?1:0)-(up?1:0);
    /* 搖桿幾乎橫推時不帶上下，免得平飛一直飄高飄低 */
    const y=keys||(mag>.22&&mag>.3*Math.abs(BattleInput.axisX)?Math.sign(stick)*Math.min(1,(mag-.1)/.6):0);
    const top=GROUND_Y-stats.cap-(this.rise||0),vy=b.velocity.y,acc=1900*dt/1000;
    const target=y?y*stats.riseSpeed:Math.sin(time/260)*14;
    let v=vy+Phaser.Math.Clamp(target-vy,-acc,acc);
    if(b.bottom<=top+2&&y<0&&this.form==="霧"&&this.hero.x>DEMO.fenceX&&!this.flyCapTold){this.flyCapTold=true;setMsg("霧飄不到高台，要用蝠飛上去。",true)}
    if(b.bottom<top)v=Math.max(v,Math.min(160,(top-b.bottom)*6)); /* 超過上限就緩緩降回來 */
    else if(v<0)v=Math.max(v,(top-b.bottom)*1000/dt);
    const hole=!!this.quest?.passage?.holes.some(h=>h.lid&&!h.lid.body?.enable&&this.hero.x>h.x0&&this.hero.x<h.x1&&h.y>=GROUND_Y-1);
    if(b.bottom>=GROUND_Y&&!hole){
      if(b.bottom>GROUND_Y){this.hero.y-=b.bottom-GROUND_Y;this.syncHeroBody()}
      v=Math.min(v,0);
    }else if(v>0&&!(hole&&y>0))v=Math.min(v,(GROUND_Y-b.bottom)*1000/dt);
    this.flySink=hole&&y>0; /* 開著的地板缺口上按著下：蝠與霧掉得下去（stepHeroMotion 的地板夾限一起放行） */
    this.hero.setVelocityY(v);
    this.batRising=this.form==="蝙蝠"&&y<0;
    if(this.form==="霧"&&b.bottom<GROUND_Y-8&&!b.blocked.down)this.airJumped=true; /* 飄過霧就要落地才能再二段跳（中途換成狼也一樣），否則不用蝠也上得了高台 */
    if(this.mana<FLY_LOW_MANA&&!this.flyLowTold){this.flyLowTold=true;setMsg("魔力快用完了，用完會變回人形掉下去。",true)}
  }
  /* 狼在柵欄高度內：從哪一側來就停在哪一側（fromX＝這一步之前的位置） */
  fenceClamp(fromX,x,bottom){
    const fence=this.fenceZone.body;
    if(this.openField)return this.quest?.clampX?.(fromX,x)??x;
    if(bottom<=fence.top)return x;
    const side=fromX<fence.center.x?-1:1,edge=fence.center.x+side*(fence.halfWidth+FORM_BODY["狼"].w/2);
    return side<0?Math.min(x,edge):Math.max(x,edge);
  }
  wolfHeld(){return KeyInput.isDown("wolf")||BattleInput.wolf}
  overBridgeGap(x){return !this.openField&&x>DEMO.bridgeGap[0]-8&&x<DEMO.bridgeGap[1]+8}
  /* 一鍵狼衝：點一下是 0.45 秒、約 280px 的短衝，不耗魔。按住則越衝越快，0.92 秒後到 10 倍，0.45 秒後開始耗魔。
     助跑滿 560px 進入急速（af.rush）：無敵、撞得開怪，直到煞車停下；在那之前碰到怪會受傷、狼衝中斷（wolfStumble）。
     反推先煞車再掉頭；放開或魔力用完會煞車滑一小段；人在斷橋上方時先衝到對岸才結束，不會半路掉下去。
     高速撞到柵欄、場地盡頭或 Boss 會彈回來，仍按著就重新起跑；低速碰到就直接停下。 */
  stepWolfDash(af,time,base,delta=16){
    /* 暫停、切分頁或長卡頓回來時，中間那段時間不算進衝刺，只走正常的一幀，否則會瞬移 */
    const wait=time-(af.last??af.start),lost=wait>Math.max(250,delta*1.5)?wait-delta:0;
    if(lost){
      af.start+=lost;af.until+=lost;af.last=(af.last??af.start-lost)+lost;
      if(af.tap)af.tap.at+=lost;
      if(af.bounce)af.bounce.at+=lost;
    }
    const R=WOLF_RUN,last=af.last??af.start,dt=Math.max(0,time-last)/1000,over=time>=af.until;
    af.last=time;af.top=base*R.top;af.v??=base;af.run??=0;af.ran??=0;af.gone??=0;
    if(af.hold&&!this.wolfHeld())af.hold=false;
    if(af.bounce)return this.stepWolfBounce(af,time);
    const axis=this.moveAxis(),running=af.hold&&this.mana>0,back=Math.abs(axis)>.3&&Math.sign(axis)!==af.face;
    const glide=()=>{const k=Math.exp(-dt/R.skid),d=af.v*R.skid*(1-k);af.v*=k;return d};
    const gap=over&&this.overBridgeGap(this.hero.x),v0=af.v;
    let step;
    if(running&&back&&af.v>base*1.5){step=glide();af.run=af.ran=0}
    else if(running&&this.wolfRampReadyAt&&time<this.wolfRampReadyAt){
      step=base*dt;af.run=0;af.ran=0;af.v=base; /* v84 換房後狼降回一般跑速，0.3 秒後才重新累積 */
    }
    else if(running){
      if(!af.rush)af.ranRush=false; /* 重新起跑 */
      if(back){af.face=Math.sign(axis);af.run=af.ran=0}
      const dist=t=>base*(t+(R.top-1)*(t<R.ramp?t**3/(3*R.ramp**2):t-R.ramp*2/3));
      step=dist(af.run+dt)-dist(af.run);
      af.run+=dt;af.ran+=step;af.v=base*(1+(R.top-1)*Math.min(1,af.run/R.ramp)**2);
    }else if(last<af.until&&(af.tap||af.gone<R.tap)){
      af.tap??={at:last,gone:af.gone};
      const q=Phaser.Math.Clamp((time-af.tap.at)/(af.until-af.tap.at),0,1);
      step=af.tap.gone+(R.tap-af.tap.gone)*(1-(1-q)**2)-af.gone;af.v=0;
    }else{
      af.run=af.ran=0;step=glide();
    }
    if(gap&&!running){step=Math.max(step,base*dt);af.v=Math.max(af.v,base)}
    af.gone+=step;
    const from=this.hero.x,want=from+af.face*step;
    let y=this.hero.y;
    const fence=this.fenceZone.body,fenced=this.fenceClamp(from,want,y);
    let x=Phaser.Math.Clamp(fenced,this.worldL+36,this.worldW-36);
    const boss=(af.rush||af.ran>=R.rush||Math.max(v0,af.v)>=base*R.bounce)&&this.wolfBossStop(from,x,y);
    if(boss)x=boss;
    /* 用擋住後實際跑到的距離判定，低幀才不會在牆前多算；急速一直保持到煞車停下 */
    if(af.ran-(step-Math.abs(x-from))>=R.rush){if(!af.rush)this.wolfRushFx(af);af.rush=af.ranRush=true}
    else if(running&&af.v<=base*1.5)af.rush=false;
    if(x!==want&&step>0)af.v=v0+(af.v-v0)*Phaser.Math.Clamp(Math.abs(x-from)/step,0,1); /* 碰到那一刻的速度，低幀也不高估 */
    const fast=af.v>=base*R.bounce||running&&af.rush;
    if(over){ /* 起步維持高度；之後離開平台就會落下，斷橋上方照樣踏得過去 */
      let floor=GROUND_Y;
      for(const p of this.ledges)if(y<=p.top+2&&x>=p.x1-20&&x<=p.x2+20)floor=Math.min(floor,p.top);
      if(!this.openField&&y<=fence.top+2&&Math.abs(x-fence.center.x)<fence.halfWidth+FORM_BODY["狼"].w/2)floor=Math.min(floor,fence.top);
      if(y<floor){af.vy=Math.min(900,(af.vy||0)+1720*dt);y=Math.min(floor,y+af.vy*dt)}
      if(y>=floor)af.vy=0;
    }
    this.hero.setPosition(x,y);
    af.atExit=false;
    if(over&&running&&!this.fxReduced&&time-(af.fxAt||0)>75){
      af.fxAt=time;
      if(y>=GROUND_Y-2)this.fxDust(x-af.face*30,y+3,1.05,.5);
    }
    if(x!==want){
      if(fenced!==want&&(over||af.hold)&&!af.told){af.told=true;setMsg("鐵柵欄擋住了狼：用霧穿過去，或用蝠飛越。")}
      if(boss&&!af.rush&&this.wolfHurt(this.boss.x))return false;
      if(!boss&&fenced===want&&this.quest?.dashExit?.(af.face)){af.atExit=true;return false} /* 開著的出口：不反彈、不降速，這一格就換房 */
      if(fast){this.startWolfBounce(af,time);return false}
      af.run=af.ran=0;af.v=base; /* 頂著牆不會累積速度 */
      return over;
    }
    if(!over||running||af.v>base*1.2||this.overBridgeGap(x))return false;
    if(af.hold)setMsg("魔力用完，狼衝結束。人形每秒回復 8 魔力。");
    return true;
  }
  /* 還沒到急速就碰到怪：受傷、狼衝中斷。只看前方，背後的怪不算；斷橋上方不中斷，免得半路掉下去。 */
  wolfStumble(af,fromX){
    if(af.rush||af.bounce||af.done&&af.ranRush||this.time.now<this.invulnUntil||this.overBridgeGap(this.hero.x))return false;
    const h=this.hero,dir=af.face,b=h.body;let near=null,stop=Infinity;
    for(const m of this.foes()){
      if(!m?.body?.enable||m.isBossLetter||m.getData("dead")||m.getData("practice"))continue;
      if(b.top>=m.body.bottom||b.bottom<=m.body.top||(m.x-fromX)*dir<=0)continue;
      const gap=(m.x-fromX)*dir-(b.halfWidth+m.body.halfWidth);
      if((h.x-fromX)*dir>=gap&&gap<stop){stop=gap;near=m}
    }
    if(!near)return false;
    const x=h.x;
    h.setPosition(fromX+dir*Math.max(0,stop),h.y);this.syncHeroBody();
    if(this.wolfHurt(near.x))return true;
    h.setPosition(x,h.y);this.syncHeroBody();return false;
  }
  wolfHurt(fromX){
    const hp=this.hp;this.hurtHero(this.foeDmg(8),fromX);
    if(this.hp===hp)return false;
    if(!this.dead)setMsg("還沒衝到急速就撞到怪，會受傷、狼衝也會中斷。先拉開距離助跑，出現狼影就無敵！");
    return true;
  }
  wolfRushFx(af){ /* 到急速的那一刻：音爆圈＋塵土，提示「現在無敵、撞得開怪」 */
    const x=this.hero.x-af.face*20,y=this.hero.y;
    playSfx("boom");
    if(this.fxReduced)return;
    this.fxRing(x,y-30,0xbfd6ff,1.5);this.fxDust(x-af.face*30,y+3,1.5,.7);
  }
  /* 高速衝向 Boss：這一步會碰到就停在牠身前（0＝沒碰到）。小怪會被撞開，不擋路。 */
  wolfBossStop(from,to,bottom){
    const b=this.boss;
    if(!b?.body?.enable||b.getData("dead")||Math.abs(b.body.center.y-(bottom-FORM_BODY["狼"].h/2))>=110)return 0;
    const dir=Math.sign(to-from),edge=b.x-dir*70;
    return dir&&(edge-from)*dir>0&&(to-edge)*dir>=0?edge:0;
  }
  startWolfBounce(af,time){
    const R=WOLF_RUN,x=this.hero.x,y=this.hero.y,power=Phaser.Math.Clamp(af.v/af.top,0,1);
    let to=Phaser.Math.Clamp(x-af.face*R.bounceDist*(.6+.4*power),this.worldL+36,this.worldW-36);
    if(this.overBridgeGap(to))to=x>DEMO.bridgeGap[1]?DEMO.bridgeGap[1]+30:DEMO.bridgeGap[0]-30; /* 不彈進斷橋 */
    af.bounce={at:time,x,y,to,power,safe:!!af.rush};af.run=af.ran=0;af.v=0;af.vy=0;
    const hitX=x+af.face*34,hitY=y-46;
    this.fxSpark(hitX,hitY,.7+power*.3,0xdfe8ff,.6);
    this.fxRing(hitX,hitY,0xaeb8dd,1+power*.7);
    this.fxBurst(hitX,hitY,{n:12+Math.round(power*10),dir:af.face>0?Math.PI:0,spread:1.7,speed:[120,420],grav:520,colors:[0xaeb8dd,0xf3d27a,0xdfe8ff]});
    this.fxDust(x,y+3,1.4,.7);
    if(this.fenceArt?.active&&Math.abs(hitX-DEMO.fenceX)<40&&!this.fxReduced&&!this.fenceShake?.isPlaying()) /* 柵欄被撞得晃一下 */
      this.fenceShake=this.tweens.add({targets:this.fenceArt,x:DEMO.fenceX-26+af.face*5,duration:45,yoyo:true,repeat:2});
    this.fxHitstop(60);this.fxShake(200,.005+power*.007);
    playSfx("hit",{crit:true,crash:true});
  }
  stepWolfBounce(af,time){
    af.rush=false;
    const b=af.bounce,q=Phaser.Math.Clamp((time-b.at)/WOLF_RUN.bounceMs,0,1);
    this.hero.setPosition(b.x+(b.to-b.x)*(1-(1-q)**2),b.y-WOLF_RUN.bounceHop*(.6+.4*b.power)*Math.sin(q*Math.PI));
    this.heroLean=-af.face*.42*Math.sin(q*Math.PI); /* 仰頭往後彈 */
    if(q<1)return false;
    af.bounce=null;this.heroLean=0;
    if(this.hero.y>=GROUND_Y-2)this.fxDust(this.hero.x,this.hero.y+3,1,.5);
    return !(af.hold&&this.mana>0);
  }
  /* 急速時鏡頭跟緊（0→1），狼才不會衝出畫面；停下後慢慢放回平常的跟隨 */
  wolfCamera(dt){
    const af=this.autoForm,want=af?.form==="狼"&&af.top?Phaser.Math.Clamp((af.v/af.top-.1)/.5,0,1):0,k=this.wolfCam||0;
    this.wolfCam=want||k>.01?k+(want-k)*(1-Math.exp(-dt/(want>k?60:220))):0;
    return this.wolfCam;
  }
  /* v23 變回人形：煙霧粒子；魔力耗盡冷卻3秒、手動切回0.8秒、死亡/老師收回不冷卻 */
  revertForm(reason) {
    if(this.form==="人"||!this.hero)return;
    const now=this.time.now;
    const autoDone=reason==="auto"?this.autoForm:null;const prevForm=this.form;const formFeet=this.hero.y;
    this.autoForm=null;
    this.fxSmoke(this.hero.x,this.hero.body.center.y,1.05);
    this.fxBurst(this.hero.x,this.hero.body.center.y,{n:14,speed:[45,200],grav:110,ttl:[320,680]});
    this.fxGhost(.45);playSfx("transform",{revert:true,form:prevForm});
    this.form="人";this.formUntil=0;this.batRising=false;
    this.comboStage=-1;this.comboQueued=false;this.atkBufferUntil=0;this.clearAttacks();this.jumpPhase=null;
    this.applyFormVisual("人");
    this.leaveFence(); /* 霧在柵欄內變回：推到最近一側，不卡牆 */
    this.jumpBufferUntil=0; /* 飛行中按住的「上」不能變成一次跳躍 */
    const cdForm=autoDone?autoDone.form:prevForm;
    if(cdForm&&cdForm!=="人")this.transformCdUntilByForm[cdForm]=now+(reason==="auto"?(AUTO_FORM_CD[cdForm]||1200):reason==="mana"?3000:reason==="death"||reason==="teacher"?0:800);
    this.transformCdUntil=this.transformCdUntilByForm[cdForm]||0;
    if(autoDone&&autoDone.form==="狼"){ /* v26 狼收尾：空中接 falling，地面貼地且殘影提前淡出 */
      const airborne=formFeet<GROUND_Y-8&&!this.hero.body.blocked.down&&!this.hero.body.touching.down;
      if(airborne){this.jumpPhase="air";this.jumpCut=true;
        this.hero.setVelocityY(Math.max(this.hero.body.velocity.y,190));
        this.setJumpFrame(4); /* falling 幀 */
        [0,40,80].forEach((d,i)=>this.time.delayedCall(d,()=>{if(this.hero&&!this.ended)
          this.fxGhost(.26-i*.07,160,{x:this.hero.x-autoDone.face*i*14,y:this.hero.y-i*7})}));}
      else{this.jumpPhase="land";this.landUntil=now+280; /* v27 著地幀 hold 至 idle 切換，靴底貼地 */this.hero.setVelocityY(0);this.setJumpFrame(5);
        [0,40,80].forEach((d,i)=>this.time.delayedCall(d,()=>{if(this.hero&&!this.ended){
          this.fxGhost(.28-i*.08,170)}}));
        this.fxDust(this.hero.x-autoDone.face*30,this.hero.y+3,1,.38);}}
    this.lastTransformAt=now;
    if(autoDone&&this.practicing)this.tutMsg();
    if(reason==="mana")setMsg("魔力耗盡，變回人形（變身冷卻 3 秒，人形回復 8/s）。");
    else if(reason==="toggle"){if(this.practicing)this.tutMsg();else setMsg("變回人形。",true)}
    /* v24 auto 結束不跳「變回人形」提示，避免誤觸感 */
    updateSkillUI();this.drawHud();
  }
  hurtFlash(obj,ms,restoreTint,magic){ /* v15 受擊暖金：multiply tint(藍通道70%)保留細節+暖金glow提亮，不用fill死白 */
    if(!obj||!obj.active)return;
    obj.setTint(magic?this.tone(1,0xcf9dff):0xffd9a3); /* 法術染紫晶光 */
    let glow=null;
    try{if(obj.postFX)glow=obj.postFX.addGlow(magic?this.tone(0,0xa85cff):0xffb84d,magic?2.4:.55,0,false,.12,10)}catch(e){}
    this.time.delayedCall(ms||120,()=>{ if(!obj.active)return;
      if(restoreTint)restoreTint();
      else if(!obj.getData||!obj.getData("dead"))obj.clearTint();
      try{if(glow&&obj.postFX)obj.postFX.remove(glow)}catch(e){} });
  }
  /* v23 攻擊：人形12幀三連段（取消窗接續、判定窗hitSet每擊一次、連段外武器冷卻保留）；
     變身形態攻擊保留武器冷卻，狼撲擊/蝠霧放射，判定窗同樣hitSet。 */
  attack(direction=this.attackDirection()) {
    if(this.carrying){this.atkBufferUntil=0;this.comboQueued=false;if(!this.quest?.locked)Carry.nag();return}
    if(this.dash?.hold&&!this.ended&&!this.dead){
      this.face=direction;
      this.endHold();
    }
    if(this.cast&&this.quakeFreeze&&!this.ended&&!this.dead){this.atkBufferUntil=this.cast.end+160;this.bufferedAttackFace=direction;return} /* 地裂停格中按攻擊：收招後接上（鍵盤直接進這裡） */
    if(this.quest?.locked||this.bossFight?.phase==="heavy")return;
    if(this.bossFight?.answering&&!this.ended)return;
    if (this.ended || this.dead || this.dash || this.cast || this.time.now<this.hurtUntil || !this.hero) return;
    const now=this.time.now,w=this.weapon();
    // 防呆：正常更新會先消耗收招後的職技，若其他入口提前呼叫 attack，也別讓新攻擊搶走這一幀。
    if(this.queuedDash&&now>=this.atkPoseUntil)return;
    this.bufferedAttackFace=direction;
    if (this.form !== "人") {
      if (now - this.lastAtk < (w.formCd || w.cd)) { this.atkBufferUntil = now + 160; return; }
      this.face=direction;
      this.lastAtk = now; this.tutAdvance(2); playSfx("attack",{job:this.cfg.jobKey,form:this.form});
      this.atkSeq++;
      this.attacks.push({stage:0,seq:this.atkSeq,hitSet:new Set(),originX:this.hero.x,
        originY:this.hero.body.center.y,face:this.face,
        range:w.formRange+(this.form==="狼"?34:0),knock:w.formKnock,
        dmgMul:this.form==="狼"?1.1:this.form==="蝙蝠"?.85:.75,
        hitStart:now+70,hitEnd:now+230});
      if (this.form === "狼") {
        this.hero.setVelocityX(this.face * Math.max(620,this.cfg.stats.speed*80*relicStats("wolf").speedMul));
        this.fxGhost(.45);this.fxDust(this.hero.x-this.face*24,this.hero.body.bottom+2,1.2,.65);
        this.fxBurst(this.hero.x+this.face*34,this.hero.body.center.y,{n:8,
          dir:this.face>0?0:Math.PI,spread:1.1,speed:[90,260],grav:260,colors:[0xaeb8dd,0xf3d27a]});
      } else {
        this.fxBurst(this.hero.x+this.face*30,this.hero.body.center.y,{n:9,
          dir:this.face>0?0:Math.PI,spread:1.5,speed:[70,220],grav:40});
        if(this.form==="蝙蝠")this.hero.setVelocityX(this.face*360);
      }
      this.updateCooldownUI();return;
    }
    if(this.comboCanContinue(now)){this.startComboStage(this.comboStage+1,direction);return}
    if(this.comboStage>=0&&now<this.comboStageEnd){
      if(this.comboStage<2)this.comboQueued=true; /* 重擊揮出中多按的不記：否則一秒後會自己多打一發 */
      return;
    }
    if(now<this.comboRestUntil){ /* 重擊後喘息：只有快喘完時（手指剛按下）才接上，早按的不算 */
      if(this.comboRestUntil-now<=REST_BUFFER_MS)this.atkBufferUntil=this.comboRestUntil+80;
      return}
    if(now-this.lastAtk<w.cd){
      this.atkBufferUntil=this.lastAtk+w.cd+180;
      if(this.comboStage>=0&&this.comboStage<2&&now<this.comboGraceUntil)this.comboQueued=true;
      return;
    }
    this.startComboStage(0,direction);
  }
  startComboStage(stage,direction=this.face){
    const now=this.time.now,w=this.weapon(),st=w.stages[stage],tm=V23Logic.comboTiming(w,stage);
    const motion=this.comboMotion=this.airComboMotion(stage,st,tm,this.motion?.["atk"+(stage+1)]);
    this.queuedDash=0;
    this.comboStage=stage;this.comboQueued=false;this.atkBufferUntil=0;
    this.comboStageStart=now;this.comboStageEnd=now+tm.dur;
    this.comboCancelAt=now+tm.cancelAt;this.comboGraceUntil=this.comboStageEnd+tm.grace;
    this.comboRestUntil=st.rest&&!(this.empower?.kind==="phantom"&&now<this.empower.until)?this.comboStageEnd+st.rest*this.gear.rest:0;this.comboRestFrom=now;
    this.lastAtk=now;this.tutAdvance(2);playSfx("attack",{job:this.cfg.jobKey,stage});
    this.atkSeq++;
    /* 取消接下一段前，先把前一段補掃到命中窗尾端或現在（長幀不漏判），再讓它結束，兩段不重疊 */
    if(this.attacks.some(h=>h.melee))this.updateAttacks(this.time.now);
    /* 前一段剩下的近戰判定與軌跡立刻結束 */
    this.attacks=this.attacks.filter(h=>{if(!h.melee)return true;
      const fx=h.fx; /* 這一幀才畫出來的補畫還沒上過畫面：留到至少顯示一次再清 */
      if(fx&&h.fxAt===now)this.time.delayedCall(34,()=>fx.destroy());else fx?.destroy();
      return false});
    this.face=direction;
    if(st.boomerang){this.startBoomerang(st,motion,now);if(motion?.slash)this.startRise(now)}
    else if(st.hits){ /* 斬切扳第三段：一口氣兩下 */
      this.heroPath.length=0;const seq=this.atkSeq;
      for(const [at,span] of st.hits)this.attacks.push(this.makeMeleeHit(stage,st,{...tm,hitStart:at,hitEnd:at+span},motion,now));
      this.time.delayedCall(st.lead,()=>{if(this.atkSeq===seq&&this.comboStage===2)playSfx("attack",{job:this.cfg.jobKey,stage:1})});
    }else if(st.ring)this.heroPath.length=0,this.attacks.push(this.makeMeleeHit(stage,st,tm,motion,now));
    else this.attacks.push({stage,seq:this.atkSeq,hitSet:new Set(),originX:this.hero.body.center.x,
      originY:this.hero.body.center.y,face:this.face,range:st.range,dmgMul:tm.dmgMul,knock:st.knock,
      profile:st.shape,projectile:st.proj,motion,job:this.cfg.jobKey,launchFoot:this.hero.y,
      startedAt:now,hitStart:now+tm.hitStart,hitEnd:now+tm.hitEnd});
    if(this.arm.fx==="double"){const a=this.attacks.at(-1);this.attacks.push({...a,hitSet:new Set(),hitStart:a.hitStart+90,hitEnd:a.hitEnd+90})}
    this.atkPoseFace=this.face;this.comboStrikeShown=false;
    this.atkPoseToken=(this.atkPoseToken||0)+1;
    if(motion)this.setMotionFrame(motion,0);
    else if(this.heroAttack2Sheet)this.setHeroFrame(this.heroAttack2Sheet,tm.frameStart);
    else if(!this.playHeroAnim("attack",Math.max(.75,430/st.dur)))this.restoreHeroIdle();
    this.atkPoseUntil=this.comboStageEnd;
    const body=this.hero.body;
    if(body.blocked.down||body.touching.down){
      this.hero.setVelocityX(0);
    }
    this.lockUntil=this.comboStageEnd+w.tail;
    /* 前踏：依攻擊進度累積位移（在 stepHeroMotion 逐物理步套用），不再設一次速度被加減速吃掉 */
    this.endLunge();
    this.lunge=st.lunge&&st.lunge[0]&&this.hero.body&&(this.hero.body.blocked.down||this.hero.body.touching.down)
      ?{face:this.face,px:st.lunge[0],delay:Math.round(st.lunge[1]*.24),total:Math.max(1,Math.round((st.lunge[2]-st.lunge[1])*.24)),step:0,distance:null}:null;
    this.resetHeroLean();this.gait.lean=0; /* 跑步接攻擊：第一幀就不帶步態傾斜 */
    if(!motion?.isAir)this.heroAttackLean=this.tweens.add({targets:this,heroLean:Phaser.Math.DegToRad(this.face*(stage===1?-8:7+stage*2)),
      duration:Math.min(150,tm.dur*.35),yoyo:true,ease:"Quad.Out"});
    Talents.swing(this);
    this.updateCooldownUI();
  }
  updateHeroAttackFrame(time){
    if(this.comboStage<0)return;
    const stage=this.comboStage,w=this.weapon(),st=w.stages[stage];
    const motion=this.comboMotion,elapsed=time-this.comboStageStart;
    if(motion?.isAir&&elapsed>=motion.settle&&this.heroOnFloor()&&this.heroJumpSheet){
      const landEnd=Math.max(this.landUntil||0,this.comboStageStart+motion.settle+85);
      if(time<landEnd)this.setJumpFrame(5);
      else if(!this.playHeroAnim("idle"))this.setHeroFrame(this.cfg.sheet,"__BASE");
      return;
    }
    if(motion){
      this.setMotionFrame(motion,this.motionFrameAt(motion,elapsed));
      return;
    }
    if(!this.heroAttack2Sheet)return;
    const strikeAt=this.comboStageStart+st.startup;
    const swingAt=(this.comboStageStart+strikeAt)/2,contactAt=strikeAt;
    const recoverAt=Math.max(strikeAt+90,(strikeAt+this.comboCancelAt)/2);
    let frame=0;
    if(time>=recoverAt&&this.comboStrikeShown)frame=3;
    else if(time>=contactAt){frame=2;this.comboStrikeShown=true}
    else if(time>=swingAt)frame=1;
    this.setHeroFrame(this.heroAttack2Sheet,stage*4+frame);
  }
  /* 普攻的「使勁」：鑑定師蓄力時杖尖聚光、推出時後腳揚塵、重擊後冒汗喘氣；三職重擊後腳下有喘息條，走完才能再打 */
  drawEffort(time){
    if(this.form!=="人"||this.dead||this.cast)return;
    const g=this.effortFx,b=this.hero.body,stage=this.comboStage,w=this.weapon(),reduced=this.fxReduced;
    const motion=this.comboMotion,st=w.stages[stage];
    if(st?.proj&&motion&&time<this.atkPoseUntil){
      const dt=time-this.comboStageStart,face=this.atkPoseFace,q=dt/st.startup;
      if(q<1){
        const tip=this.motionTip(motion,this.motionFrameAt(motion,dt),this.hero.x,this.hero.y,face);
        if(tip){
          const size=[1,1.2,1.7][stage],r=30*size;
          g.fillStyle(0xb981ff,.22+.3*q).fillCircle(tip.x,tip.y,(5+9*q)*size);
          g.fillStyle(0xf4e2ff,.5+.5*q).fillCircle(tip.x,tip.y,(2+4*q)*size);
          if(!reduced){
            /* 光絲由四周往杖尖收：每條起點錯開，越靠近越亮 */
            for(let i=0,n=7+stage*3;i<n;i++){
              const k=(q*1.6+i*.37)%1,a=i*2.4+.5,far=(1-k)*r+6,c=Math.cos(a),sn=Math.sin(a),len=6+10*size*(1-k);
              g.lineStyle(k<.5?1.5:2.5,i%3?0xd9b3ff:0xfff1db,.25+.65*k)
                .lineBetween(tip.x+c*far,tip.y+sn*far,tip.x+c*(far+len),tip.y+sn*(far+len));
            }
          }
        }
      }else if(this.effortSeq!==this.atkSeq){
        this.effortSeq=this.atkSeq;
        if(b.blocked.down||b.touching.down)this.fxDust(this.hero.x-face*24,b.bottom+2,[.8,1,1.4][stage],.6);
        if(stage===2)this.fxShake(110,.004);
      }
    }
    if(time<this.comboStageEnd||time>=this.comboRestUntil)return;
    const total=this.comboRestUntil-this.comboStageEnd,left=this.comboRestUntil-time,x=this.hero.x-21,y=b.bottom+7;
    g.fillStyle(0x05060f,.72).fillRect(x-1,y-1,44,6);
    g.fillStyle(left<90?0xfff4d6:0xf3d27a,.95).fillRect(x,y,42*(1-left/total),4);
    if(!reduced&&this.cfg.jobKey==="appraiser"&&time-(this.sweatAt||0)>190){
      this.sweatAt=time;
      this.fxBurst(this.hero.x+this.face*50,b.bottom-116,{n:2,dir:-Math.PI/2,spread:2.4,speed:[50,110],grav:460,
        colors:[0xbfe6ff,0xe6f6ff],ttl:[300,460],scale:.55,blend:"NORMAL"});
    }
  }
  attackBarrier(x,y,face,ry){
    if(this.openField){const edge=face>0?this.worldW:this.worldL;return this.quest?.wallStop?.(x,face,edge,y-ry,y+ry)??edge}
    let stop=(x<=BRIDGE_MID?face>0:face<0)?BRIDGE_MID:undefined;
    const fence=this.fenceZone.body;
    if(y+ry>=fence.top&&y-ry<=fence.bottom&&(fence.center.x-x)*face>0){
      const edge=face>0?fence.left:fence.right;
      if(stop===undefined||(edge-x)*face<(stop-x)*face)stop=edge;
    }
    return stop;
  }
  readMagicInput(){
    const face=this.kbMagicTap||BattleInput.magicTap;
    this.kbMagicTap=BattleInput.magicTap=false;
    if(face)this.startMagic(face);
  }
  startMagic(face){
    if(this.handsOff)return;
    const now=this.time.now, b=this.hero.body;
    if(this.cast||(this.dash&&!this.dash.hold)||this.dead||this.ended||this.form!=="人"||
       now<this.hurtUntil||now<this.atkPoseUntil||
       !(b.blocked.down||b.touching.down)||b.velocity.y!==0)return;
    const spell=MAGIC[this.cfg.jobKey];
    if(now<this.magicReadyAt){this.showDashHint(spell.name+"冷卻中","magic");return}
    const cost=this.spellCost();
    if(this.mana<cost){this.showDashHint("魔力不足，"+spell.name+"需要 "+cost+" MP","magic");return}
    if(this.dash)this.endHold(); /* 按住鐵壁／聚氣時可直接接魔法 */
    this.mana-=cost;
    this.magicReadyAt=now+this.spellCd();
    /* 地裂的統一動作時鐘：鎚頭觸地（release）後整個動作凍結 freeze ms（姿勢、判定、裂痕都不前進），之後才收招 */
    const freeze=spell.freeze&&!this.fxReduced?spell.freeze:0;
    let startup=spell.startup,recover=spell.recover;
    const qm=this.cfg.jobKey==="builder"&&this.motion?.quake;
    if(qm&&qm.events?.impact!=null){ /* 落地格與收招長度以動作資料為準（不含凍結） */
      const starts=this.motionStarts(qm);
      startup=starts[qm.events.impact];recover=qm.total-startup;
    }
    this.cast={spell,face,start:now,release:now+startup,freezeEnd:now+startup+freeze,
      end:now+startup+freeze+recover,t:0,startup,recover,freezeMs:freeze};
    if(this.cfg.jobKey==="appraiser")this.openStarShow(this.cast,b);
    if(this.cfg.jobKey==="mechanic")this.openBlinkFx(this.cast);
    this.quakeClockAt=now;
    this.face=face;
    this.comboQueued=false;this.comboStage=-1;this.queuedDash=0;this.atkBufferUntil=0;
    this.jumpBufferUntil=0;this.coyoteUntil=0;this.jumpPhase=null;
    this.resetHeroLean();this.hero.setVelocityX(0);
    this.showDashHint("");
    playSfx("magicStart");
  }
  /* 星星落在哪裡：前方最近的敵人（含 Boss）；前面沒人就落在固定距離 */
  starAim(face,b){
    const [near,far]=STARFALL.reach;let best=Infinity,foe=null;
    for(const m of this.foes()){
      if(!m?.body?.enable||m.getData("dead")||m.isBossLetter||m.eliteBolt)continue;
      const d=(m.body.center.x-b.center.x)*face;
      if(d>-20&&d<far+110&&Math.abs(m.body.bottom-b.bottom)<190&&d<best){best=d;foe=m}
    }
    return {foe,d:foe?Phaser.Math.Clamp(best,near,far):STARFALL.near,floor:foe?this.starFloor(foe.body.center.x,foe.body.bottom-10):null}; /* 敵人在高台上，星星就落在那一層 */
  }
  /* 星星落地的高度：站在高台上往外放，超出高台的星會落到下面的地板 */
  starFloor(x,foot){
    let floor=GROUND_Y;
    for(const p of this.ledges||[])if(foot<=p.top+2&&x>=p.x1-10&&x<=p.x2+10)floor=Math.min(floor,p.top);
    return floor;
  }
  prepareStars(cast,b){
    const {bolt,main}=STARFALL,{d:aim,floor}=this.starAim(cast.face,b);
    const star=(c,i,distance,at)=>{
      const x=b.center.x+cast.face*distance,hitStart=cast.release+at;
      const hit={magic:true,face:cast.face,originX:b.center.x,originY:floor??this.starFloor(x,b.bottom),startedAt:cast.start,
        stage:c===main?2:0,launched:true,barrier:true,starWave:i,big:c===main,hitSet:new Set(),spell:true,dmgMul:c.dmg,knock:c.knock,range:distance+c.rx,
        profile:{kind:"star",start:distance,lift:c.lift,rx:c.rx,ry:c.ry},hitStart,hitEnd:hitStart+170};
      this.setAttackBarrier(hit);
      return hit;
    };
    return [...[-46,40,-16,18].map((off,i)=>star(bolt,i,Math.max(70,aim+off),bolt.at+i*bolt.gap)),star(main,bolt.n,aim,main.at)];
  }
  launchMagic(cast){
    const b=this.hero.body,job=this.cfg.jobKey,face=cast.face;
    if(job==="builder"){
      this.launchQuake(face,b);
    }else if(job==="mechanic"){
      this.shadowBlink(face);
    }else{
      cast.stars=this.prepareStars(cast,b); /* 放出的當下再瞄一次，敵人在起手時走開也打得到 */
      this.attacks.push(...cast.stars);
      if(this.starShow)this.starShow.stars=cast.stars;
    }
    this.tutAdvance(2);
    playSfx("magic",{job});
  }
  /* 地裂起跳：蓄力下沉→躍起→最高點停頓→急速下砸（視覺抬升，物理身體不離地） */
  quakeLift(t,total=400){
    const own=this.motion?.quake;
    if(own?.isNew&&!own.lift)return 0;
    const r=total/400,k=(own?.isNew?own.lift:[[0,0],[90,-6],[200,44],[320,52],[372,28],[400,0]]).map(([a,b])=>[a*r,b]);
    for(let i=1;i<k.length;i++)if(t<=k[i][0])return Phaser.Math.Linear(k[i-1][1],k[i][1],(t-k[i-1][0])/(k[i][0]-k[i-1][0]));
    return 0;
  }
  /* v51 大地之鎚的揮擊弧：觸地那一刻，把空中後拉到砸落走過的鎚頭路徑一次補上（含躍起高度），之後淡出。 */
  quakeSwing(face,b){
    const m=this.motion?.quake,ev=m?.events;
    if(!m?.isNew||ev.swing===undefined)return;
    const starts=this.motionStarts(m),land=starts[ev.impact],now=this.time.now;
    this.clearTrail();
    const tr=this.trail=this.makeTrail();
    tr.quake=true;tr.stage=2;tr.atkSeq=this.atkSeq;
    const stopX=this.attackBarrier(b.center.x,b.bottom-70,face,60); /* 弧線與鎚頭殘影不畫過柵欄與橋中線 */
    const oy=b.bottom-120; /* 起跳到落地共用一個圓心，弧線才不會折一下 */
    for(let i=ev.swing;i<=ev.impact;i++){
      if(i===ev.impact-1)continue; /* 下撲那一格鎚子貼著身體，算進去弧線會凹一塊 */
      const at=i===ev.swing?starts[i+1]-1:starts[i],lift=this.quakeLift(at,land);
      const p=this.motionTip(m,i,b.center.x,b.bottom-lift,face,0),off=this.headOffset(m,i,face);
      if(p)tr.pts.unshift({x:p.x,y:p.y,t:now-(land-at)*.6,ox:b.center.x,oy,stopX,face,sweep:1,floor:b.bottom,hx:off[0],hy:off[1]});
    }
  }
  quakeSurface(x,y){
    const ledge=this.ledges.find(p=>Math.abs(y-p.top)<2&&x>=p.x1-20&&x<=p.x2+20);
    if(ledge)return [ledge.x1,ledge.x2];
    if(this.openField)return Math.abs(y-GROUND_Y)<2?this.quest?.groundSpan?.(x)??[this.worldL,this.worldW]:[x,x];
    const [bridgeLeft,bridgeRight]=DEMO.bridgeGap;
    if(Math.abs(y-GROUND_Y)>=2||x>bridgeLeft&&x<bridgeRight)return [x,x];
    const fence=this.fenceZone.body;
    if(x<fence.left)return [x<=bridgeLeft?0:bridgeRight, x<=bridgeLeft?bridgeLeft:fence.left];
    if(x<fence.right)return [x,x];
    return [fence.right,WORLD_W];
  }
  launchQuake(face,b){
    this.clearQuake();
    const x=b.center.x,y=b.bottom;
    const [left,right]=this.quakeSurface(x,y);
    const clamp=px=>Math.max(left,Math.min(right,px));
    const rear=clamp(x-face*80),front=clamp(x+face*(this.arm.tune?.quake||300));
    const qm=this.motion?.quake,qt=qm&&this.motionTip(qm,qm.events?.impact??0,x,y,face,0);
    const reachDx=qt?Phaser.Math.Clamp((qt.x-x)*face,30,140):this.cfg.sheet.endsWith("-m")?68:57;
    const impact=clamp(x+face*reachDx);
    const edges=[Math.min(rear,front),Math.max(rear,front)];
    const depth=y<GROUND_Y-2?25:40; /* 站在石台上，裂紋不往下穿出太多 */
    const bound=px=>Phaser.Math.Clamp(px,...edges);
    const offset=(dx,dy)=>({x:bound(impact+dx),y:Math.min(depth,dy)});
    const pit=[[-53,12],[-39,4],[-25,5],[-17,1],[5,4],[16,0],[23,6],[43,6],[52,13],
      [39,18],[30,25],[13,24],[2,31],[-14,25],[-30,28],[-42,20]].map(([dx,dy])=>offset(dx,dy));
    const slabs=[
      [-46,12,18,-1],[-33,21,23,-1],[-17,28,21,1],[7,28,24,-1],[27,24,18,1],[40,15,21,1],[18,10,19,1]
    ].map(([dx,y,w,dir])=>({x:bound(impact+dx),y:Math.min(depth-2,y),w,dir,start:0}));
    const paths=[];
    for(const end of [front,rear]){
      const length=Math.abs(end-impact),dir=Math.sign(end-impact);
      if(length<1)continue;
      const n=Math.ceil(length/24),branchEvery=Math.max(2,Math.round(n/4));
      const main=[{x:impact,y:12,w:17}];
      for(let i=1;i<=n;i++){
        const t=i/n,px=Phaser.Math.Linear(impact,end,t);
        const py=11+(i%2?1:-1)*Phaser.Math.Between(3,8)+t*6;
        const w=Phaser.Math.Linear(15,2.5,t);
        main.push({x:px,y:py,w});
        if(i%branchEvery===1&&i<n){
          const bx=bound(px+dir*Phaser.Math.Between(14,32)),y2=Phaser.Math.Between(depth-9,depth-2);
          paths.push({start:t*.7,points:[
            {x:px,y:py,w:Phaser.Math.Between(6,10)},
            {x:bound(Phaser.Math.Linear(px,bx,.55)-dir*5),y:Math.min(y2-3,py+8),w:5.5},
            {x:Phaser.Math.Linear(px,bx,.70),y:y2-3,w:3},
            {x:bx,y:y2,w:1.5}
          ]});
        }
        if(i%3===0&&i<n)slabs.push({x:px,y:py+4,w:Phaser.Math.Between(11,19),dir,start:t*.83});
      }
      paths.unshift({start:0,points:main});
    }
    const shards=Array.from({length:18},(_,i)=>({
      x:Phaser.Math.Between(-26,26),vx:Phaser.Math.Between(-154,154),vy:Phaser.Math.Between(128,265),
      size:Phaser.Math.Between(3,9),spin:Phaser.Math.FloatBetween(-8,9),
      color:[0x756960,0x9f9287,0x514a47,0xb3a49a][i%4]
    }));
    const dust=Array.from({length:12},(_,i)=>({
      dir:i%2?1:-1,pace:Phaser.Math.Between(60,190),width:Phaser.Math.Between(16,28),
      y:Phaser.Math.Between(2,16),delay:Phaser.Math.Between(0,90)
    }));
    this.quake={fx:this.add.graphics().setDepth(7).setPosition(0,y),debris:this.add.graphics().setDepth(9).setPosition(impact,y),
      paths,pit,slabs,shards,dust,start:null,edges,depth,art:this.quakeRocks(impact,front,face,edges,y)};
    const hit={hitSet:new Set(),face,originX:x,dmgMul:7,knock:125,stage:0,quake:true,spell:true};
    /* 傷害與震動等凍結結束、裂痕開始延伸時才結算 */
    this.quake.pending={hit,touches:target=>{
      const body=target.body;
      const min=body?.left??target.x,max=body?.right??target.x;
      const height=target===this.boss?130:95;
      return edges[0]<edges[1]&&max>edges[0]&&min<edges[1]&&
        (body?.top??target.y-36)<=y&&(body?.bottom??target.y)>=y-height;
    }};
    /* 觸地停格由場景時鐘管理；停格結束才結算傷害並讓裂縫開始延伸 */
    this.quakeSwing(face,b);
    const frozen=this.beginQuakeFreeze(60);
    if(!frozen)this.quake.start=this.time.now;
  }
  /* v75 岩脈：鎚頭落點往前一根接一根頂出岩柱（越遠越晚、中段最高），碎石拋起後落地，塵土貼地往兩邊捲。
     岩柱用裁切「從地面長出來」，不是放大淡入；全部限制在裂縫範圍內，不越過柵欄與橋緣。 */
  quakeRocks(impact,front,face,edges,y){
    if(!["rock","chunk","dust"].every(k=>this.textures.exists("fx-quake-"+k)))return null;
    const art={all:[],rocks:[],chunks:[],puffs:[],edges,y,face},span=Math.abs(front-impact);
    const n=Math.max(1,Math.round(span/44));
    for(let i=0;i<n;i++){
      const t=n>1?i/(n-1):0,x=impact+face*(26+(span-54)*t+(i%2?4:-4)),h=(86+46*Math.sin(Math.PI*(.16+.7*t)))*(i%2?.74:1);
      this.addQuakeRock(art,x,h,Math.abs(x-impact)*.5,[1,2,3,0][i%4],i%2?8.5:8.4);
    }
    if(!art.rocks.length)this.addQuakeRock(art,Phaser.Math.Clamp(impact,edges[0]+22,edges[1]-22),72,0,1,8.4); /* 貼著橋緣或高台邊：至少頂出一根 */
    const count=this.fxReduced?0:16;
    for(let i=0;i<count;i++){
      const far=i%3?0:Phaser.Math.FloatBetween(.2,.85),x=impact+face*span*far;
      const img=this.add.image(x,y,"fx-quake-chunk",i%8).setDepth(i%4?10.4:8.8).setVisible(false);
      art.all.push(img);
      art.chunks.push({img,x,delay:far*span*.5,vx:Phaser.Math.Between(-150,190)*face,vy:Phaser.Math.Between(190,400),spin:Phaser.Math.FloatBetween(-7,7),scale:Phaser.Math.FloatBetween(.09,.24)});
    }
    for(const [dir,delay,w] of this.fxReduced?[[face,0,130]]:[[1,0,150],[-1,0,140],[face,70,190],[face,150,170]]){
      const back=delay?impact+face*span*(delay/170)*.7:impact,pad=Math.min(20,(edges[1]-edges[0])/2),x=Phaser.Math.Clamp(back,edges[0]+pad,edges[1]-pad);
      const img=this.add.image(x,y+5,"fx-quake-dust",art.puffs.length%4).setOrigin(.5,1).setDepth(delay?8.3:10.3).setFlipX(dir<0).setVisible(false);
      art.all.push(img);art.puffs.push({img,x,dir,delay,w});
    }
    return art;
  }
  addQuakeRock(art,x,h,delay,frame,depth){
    const half=h*.29; /* 圖格四周有留白，岩石本體約占七成寬 */
    if(x-half<art.edges[0]||x+half>art.edges[1])return;
    const img=this.add.image(x,art.y+4,"fx-quake-rock",frame).setOrigin(.5,0).setDepth(depth).setFlipX(art.face<0).setVisible(false);
    art.all.push(img);art.rocks.push({img,h,delay});
  }
  /* 被震到的地面敵人腳下同一刻頂出一根，看得出是被地面撞飛的 */
  quakeUnder(hit){
    const art=this.quake?.art;
    if(!art)return;
    for(const target of [...hit.hitSet].slice(0,6)){
      const x=target.body?target.body.center.x:target.x;
      for(const r of art.rocks)if(Math.abs(r.img.x-x)<34)r.delay=0;
      if(!art.rocks.some(r=>Math.abs(r.img.x-x)<34))this.addQuakeRock(art,x,72,0,1,8.5);
    }
  }
  drawQuakeRocks(q,age){
    const a=q.art,reduced=this.fxReduced;
    for(const r of a.rocks){
      const t=age-r.delay,out=reduced?760:720+r.delay*.6;
      if(t<0&&!reduced)continue;
      let k=reduced?1:t<80?1.1*Math.sin(t/80*Math.PI/2):t<150?1.1-.1*(t-80)/70:1;
      if(t>out)k=Math.max(0,1-((t-out)/320)**2);
      const s=r.h/320,shown=Math.min(1,k);
      r.img.setVisible(k>.02).setScale(s,s*Math.max(1,k)).setCrop(0,0,256,320*shown).setY(a.y+4-r.h*k);
      if(reduced)r.img.setAlpha(t>out?k:1);
    }
    for(const c of a.chunks){
      const t=(age-c.delay)/1000;
      if(t<0)continue;
      const land=c.vy/460,k=Math.min(t,land),fade=Math.max(0,1-Math.max(0,t-land)/.35),x=Phaser.Math.Clamp(c.x+c.vx*k,...a.edges);
      c.img.setVisible(fade>0).setPosition(x,a.y+1-c.vy*k+460*k*k).setRotation(c.spin*k).setScale(c.scale).setAlpha(fade);
    }
    for(const p of a.puffs){
      const t=(age-p.delay)/620;
      p.img.setVisible(t>=0&&t<1);
      if(t<0||t>=1)continue;
      const w=p.w*(.55+.6*Math.sqrt(t));
      p.img.setPosition(Phaser.Math.Clamp(p.x+p.dir*46*Math.sqrt(t),...a.edges),a.y+6).setScale(w/384).setAlpha((p.delay?.85:.62)*Math.min(1,(1-t)*1.7));
    }
  }
  updateQuake(time){
    const q=this.quake;
    if(!q)return;
    if(q.start==null)return; /* 凍結中：傷害與裂痕都還沒開始 */
    const age=Math.max(0,time-q.start);
    if(q.pending){
      const {hit,touches}=q.pending;
      q.pending=null;
      this.hitAttackTargets(hit,touches);
      this.quakeUnder(hit);
      this.fxShake(260,.011);
    }
    const progress=this.fxReduced?1:Math.min(1,age/180);
    if(age>=1500){this.clearQuake();return}
    if(q.art)this.drawQuakeRocks(q,age);
    q.fx.setAlpha(1-Math.max(0,age-1200)/300);
    if(!q.groundDone){
      this.drawQuakeGround(q,progress);
      q.groundDone=progress===1;
    }
    const air=q.debris;
    if(this.fxReduced||age>680){
      if(q.debrisDrawn)air.clear();
      q.debrisDrawn=false;
      return;
    }
    air.clear();
    q.debrisDrawn=true;
    if(q.art)return;
    for(const s of q.dust){
      if(age<s.delay)continue;
      const t=(age-s.delay)/680,x=s.dir*(10+s.pace*t),w=s.width*(.6+t);
      const y=4-Math.sin(Math.PI*t)*s.y;
      air.fillStyle(t<.36?0x9c8e82:0x70645d,.19*(1-t)**2).fillPoints([
        {x:x-w,y:y+2},{x:x-w*.66,y:y-4},{x:x-w*.14,y:y-7},{x:x+w*.48,y:y-5},
        {x:x+w,y:y},{x:x+w*.43,y:y+4},{x:x-w*.53,y:y+5}
      ],true);
    }
    const t=age/1000;
    for(const s of q.shards){
      const y=6-s.vy*t+485*t*t,x=s.x+s.vx*t;
      if(y>9)continue;
      const a=s.spin*t,w=s.size;
      const c=Math.cos(a),d=Math.sin(a);
      const corners=[[-.58,.48],[-.42,-.31],[.21,-.62],[.61,-.24],[.49,.44]];
      const points=corners.map(([px,py])=>({x:x+w*(c*px-d*py),y:y+w*(d*px+c*py)}));
      air.fillStyle(s.color,.96).fillPoints(points,true);
      air.lineStyle(1,0xc0b2a6,.74).strokePoints(points.slice(1,3),false);
    }
  }
  drawQuakeGround(q,progress){
    const g=q.fx,lerp=Phaser.Math.Linear;
    g.clear();
    const vertex=(x,y)=>({x:Phaser.Math.Clamp(x,...q.edges),y:Phaser.Math.Clamp(y,0,q.depth)});
    for(const {start,points} of q.paths){
      const length=(points.length-1)*Math.max(0,(progress-start)/(1-start));
      for(let i=0;i<Math.ceil(length);i++){
        const p=points[i],next=points[i+1],t=Math.min(1,length-i);
        const x=lerp(p.x,next.x,t),y=lerp(p.y,next.y,t),w=lerp(p.w,next.w,t);
        const a=vertex(p.x,p.y-p.w*.48),b=vertex(x,y-w*.48);
        const c=vertex(x,y+w*.52),d=vertex(p.x,p.y+p.w*.52);
        g.fillStyle(0x0a0608,q.art?.86:1).fillPoints([a,b,c,d],true);
        if(q.art){if(start===0)g.lineStyle(1.2,0xb8642c,.5*(1-i/points.length)).lineBetween(p.x,p.y,x,y);continue} /* 手繪岩柱蓋在上面，裂縫只留暗溝和一點餘光 */
        g.lineStyle(start===0?2.2:1.5,0xb3a696,.81).lineBetween(a.x,a.y,b.x,b.y);
        g.lineStyle(start===0?1.6:1.1,0xc37643,.66).lineBetween(p.x,Math.min(q.depth,p.y+p.w*.26),x,Math.min(q.depth,y+w*.26));
      }
    }
    g.fillStyle(0x080608,q.art?.9:1).fillPoints(q.pit,true);
    if(q.art)return;
    g.lineStyle(2,0x8d8075,.82).strokePoints(q.pit.slice(0,9),false);
    g.lineStyle(1.6,0xb85d33,.65).strokePoints(q.pit.slice(9,15),false);
    for(const s of q.slabs){
      if(progress<s.start)continue;
      const lift=this.fxReduced?6:3+6*Math.min(1,(progress-s.start)*2+.25);
      const a=vertex(s.x-s.w*.52,s.y-lift*s.dir),b=vertex(s.x+s.w*.39,s.y-lift*(1-s.dir)*.65);
      const c=vertex(s.x+s.w*.54,s.y+3),d=vertex(s.x-s.w*.31,s.y+5);
      const e=vertex(d.x,d.y+5),f=vertex(c.x,c.y+5);
      g.fillStyle(0x352d2c).fillPoints([d,c,f,e],true);
      g.fillStyle(0x857b71).fillPoints([a,b,c,d],true);
      g.lineStyle(1.4,0xc2b7a7,.88).lineBetween(a.x,a.y,b.x,b.y);
    }
  }
  clearQuake(){
    if(this.quakeFreeze){this.quakeFreeze=null;if(!this.fxFrozen){this.physics?.world?.resume();this.anims?.resumeAll()}}
    this.quake?.fx.destroy();this.quake?.debris.destroy();this.quake?.art?.all.forEach(o=>o.destroy());
    this.quake=null;
  }
  /* 瞬殺：瞬間穿過前方一整段，路徑上每個敵人都吃一次高傷害斬擊，落地後短暫無敵。 */
  shadowBlink(face){
    const x0=this.hero.x,y0=this.hero.body.center.y,now=this.time.now;
    const dist=this.limitDash(face*BLINK_DISTANCE);
    const lo=Math.min(x0,x0+dist)-28,hi=Math.max(x0,x0+dist)+28;
    const hit={hitSet:new Set(),face,originX:x0,dmgMul:4.9,knock:300,stage:2,spell:true,ultimate:true,blink:true};
    this.hitAttackTargets(hit,target=>{
      const cx=target.body?target.body.center.x:target.x;
      const cy=target.body?target.body.center.y:target.y-24;
      return cx>=lo&&cx<=hi&&Math.abs(cy-y0)<(target===this.boss?150:115);
    });
    const struck=[...hit.hitSet].sort((a,b)=>(a.body?0:1)-(b.body?0:1)); /* 名額先給敵人，燭台排後面 */
    for(const target of struck){
      this.fxSlashMark(target.x,blinkChest(target),face,target);
    }
    this.fxBlinkCut(x0,x0+dist,this.hero.body.bottom-70,!struck.some(t=>t.body||t.isBossLetter));
    this.hero.setPosition(x0+dist,this.hero.y);
    this.hero.setVelocityX(0);
    this.syncHeroBody();
    this.invulnUntil=Math.max(this.invulnUntil,now+320);
    if(this.arm.fx==="phantom")this.empowerUp("phantom");
    this.updateBlinkFx(); /* 第一道斬弧與傷害、停格、命中聲同一幀畫出來 */
  }
  /* 起手：只壓暗背景與怪（主角在上層，保持亮）。 */
  openBlinkFx(cast){
    this.clearBlinkFx();
    const q=this.blinkFx={cast,start:this.time.now,at:null,marks:[],trace:null,mid:[],dim:null,g:null,glow:null};
    if(!this.fxReduced)q.dim=this.add.rectangle(585,270,1400,700,0x07030c).setScrollFactor(0).setDepth(9.5).setAlpha(0).setName("blink-dim");
    return q;
  }
  /* 命中那一刻開始計時；沒有經過起手（直接呼叫）也補得起來 */
  blinkStage(){
    const now=this.time.now;
    let q=this.blinkFx;
    if(!q||q.at!==null&&q.at!==now)q=this.openBlinkFx(null);
    if(q.at===null){
      q.at=now;
      q.glow=this.add.graphics().setDepth(13.9).setBlendMode(Phaser.BlendModes.ADD).setName("blink-glow");
      q.g=this.add.graphics().setDepth(14).setName("blink-cut");
    }
    return q;
  }
  clearBlinkFx(){
    const q=this.blinkFx;
    if(!q)return;
    this.blinkFx=null;
    q.dim?.destroy();q.g?.destroy();q.glow?.destroy();
  }
  fxSlashMark(x,y,face,target){
    const q=this.blinkStage();
    if(q.marks.length>=BLINK_FX.maxMarks)return;
    q.marks.push({x,y,face,target:target||null,seed:q.marks.length,
      size:target&&target===this.boss?1.35:target&&!target.body&&!target.isBossLetter?.7:1}); /* 守衛大一號、燭台小一號 */
  }
  fxBlinkCut(from,to,y,missed){
    const q=this.blinkStage(),span=to-from,face=Math.sign(span)||this.face,still=Math.abs(span)<8; /* 貼牆放不出距離：不畫光痕，月牙改斬在身前 */
    if(!still)q.trace={x0:from-face*26,y0:y+9,x1:to+face*46,y1:y-9};
    if(!missed)return;
    const at=k=>from+(still?face*(30+90*k):span*k);
    q.mid=[{x:at(.4),y:y+2,face,at:0,ang:-28,len:176,w:14,bend:.17},{x:at(.7),y:y-6,face,at:60,ang:42,len:210,w:18,bend:-.17}];
  }
  /* 月牙：沿弦放樣，內外兩條弧在兩端收尖、中段最厚。u0～u1 是目前畫出來的那一段（揮出、收掉用）。 */
  blinkCrescent(g,cx,cy,face,ang,len,bend,width,color,alpha,u0=0,u1=1,shift=0){
    if(alpha<=.01||width<=.2||u1-u0<.04)return;
    const c=Math.cos(ang),sn=Math.sin(ang),dir=Math.sign(bend)||1,outer=[],inner=[],n=14;
    const at=(along,off)=>({x:cx+face*(along*c-off*sn),y:cy+along*sn+off*c});
    for(let i=0;i<=n;i++){
      const k=i/n,u=u0+(u1-u0)*k,taper=Math.pow(Math.max(0,Math.sin(Math.PI*k)),1.15),
        spine=bend*len*(Math.sin(Math.PI*u)-.62)+dir*width*shift*taper,along=(u-.5)*len;
      outer.push(at(along,spine+dir*width*.5*taper));
      if(i>0&&i<n)inner.push(at(along,spine-dir*width*.5*taper));
    }
    g.fillStyle(color,alpha).fillPoints(outer.concat(inner.reverse()),true);
  }
  /* 一道斬弧：深紅外緣、金橘中層、近白光芯；t＝出現後經過的時間，gone＝開始收掉後的進度 */
  blinkArc(q,x,y,face,ang,len,bend,width,t,gone){
    if(t<0||gone>=1)return;
    const grow=Math.min(1,.7+t/30*.3),tail=gone*.9,
      pop=1+Math.max(0,1-t/45)*.3,w=width*pop*(1-gone*.62),a=1-gone*gone;
    this.blinkCrescent(q.glow,x,y,face,ang,len*1.04,bend,w*2.1,0x9a1022,.34*a,tail,grow,.02);
    this.blinkCrescent(q.g,x,y,face,ang,len,bend,w,0x8c0c1e,.95*a,tail,grow);
    this.blinkCrescent(q.g,x,y,face,ang,len*.94,bend,w*.6,0xff8a24,a,tail,grow,.16);
    this.blinkCrescent(q.g,x,y,face,ang,len*.86,bend,w*.25,0xfff0da,a,tail,grow,.62);
  }
  /* 橫貫光痕：兩端收尖的細線，亮頭由起點掃到終點，尾端隨後收掉 */
  blinkTrace(q,t){
    const l=q.trace;
    if(!l||t>=170)return;
    const head=Math.min(1,.55+t/32*.45),tail=Phaser.Math.Clamp((t-45)/125,0,1),fade=1-Phaser.Math.Clamp((t-100)/70,0,1);
    const line=(g,half,color,alpha)=>{
      const dx=l.x1-l.x0,dy=l.y1-l.y0,d=Math.hypot(dx,dy)||1,nx=-dy/d,ny=dx/d,up=[],down=[];
      for(let i=0;i<=10;i++){
        const k=i/10,u=tail+(head-tail)*k,w=half*Math.pow(Math.max(0,Math.sin(Math.PI*k)),.7),x=l.x0+dx*u,y=l.y0+dy*u;
        up.push({x:x+nx*w,y:y+ny*w});
        if(i>0&&i<10)down.push({x:x-nx*w,y:y-ny*w});
      }
      g.fillStyle(color,alpha*fade).fillPoints(up.concat(down.reverse()),true);
    };
    if(head-tail<.04||fade<=.01)return;
    line(q.glow,7.5,0xb0182a,.5);
    line(q.g,3.2,0xff9a34,.9);
    line(q.g,1.6,0xfff6e8,1);
  }
  /* 收勢：斬弧碎成血紅與金色的細火星，往下飄落 */
  blinkEmbers(q,m,t){
    const age=t-BLINK_FX.shatter;
    if(age<0)return;
    const sec=age/1000,fade=1-Phaser.Math.Clamp((age-70)/(BLINK_FX.end-BLINK_FX.shatter-70),0,1);
    for(let i=0;i<BLINK_FX.embers;i++){
      const r=(i*.618+m.seed*.31)%1,r2=(i*.377+m.seed*.73)%1,
        vx=(r-.5)*360,vy=-120+r2*150,x=m.x+(r-.5)*150*m.size+vx*sec,y=m.y+(r2-.6)*96*m.size+vy*sec+330*sec*sec,
        size=(1.5+(i%3)*.55)*(1-sec*.9);
      if(size<=.2)continue;
      const fall=vy+660*sec,v=Math.hypot(vx,fall)||1,ux=vx/v,uy=fall/v,tail=size*(5+v/50); /* 順著飛行方向拉成細火星，不是紙屑 */
      q.g.fillStyle(i%2?0xffb648:0xd8203a,fade).fillPoints([
        {x:x+ux*size*2,y:y+uy*size*2},{x:x-uy*size,y:y+ux*size},{x:x-ux*tail,y:y-uy*tail},{x:x+uy*size,y:y-ux*size}
      ],true);
    }
  }
  updateBlinkFx(){
    const q=this.blinkFx;
    if(!q)return;
    const now=this.time.now,F=BLINK_FX,reduced=this.fxReduced;
    if(q.at===null){
      if(this.cast!==q.cast){this.clearBlinkFx();return} /* 起手被打斷 */
      q.dim?.setAlpha(F.dim*Math.min(1,(now-q.start)/F.dimIn));
      return;
    }
    const t=now-q.at;
    if(t>=(reduced?F.reducedEnd:F.end)){this.clearBlinkFx();return}
    if(q.dim){
      q.dim.setAlpha(F.dim*(1-Phaser.Math.Clamp((t-F.dimHold)/F.dimOut,0,1)));
      if(t>=F.dimHold+F.dimOut){q.dim.destroy();q.dim=null}
    }
    q.g.clear();q.glow.clear();
    this.blinkTrace(q,t);
    const arcs=reduced?F.reducedArcs:F.arcs,/* 小弧一道接一道收掉，最後的大弧才不會被前面的蓋成一團 */
    gone=(at,big)=>Phaser.Math.Clamp((t-at-F.hold*(big?1.5:1))/F.close,0,1);
    for(const m of q.mid)this.blinkArc(q,m.x,m.y,m.face,m.ang*Math.PI/180,m.len,m.bend,m.w,t-m.at,gone(m.at,true));
    const wide=q.marks.length>2?.85:1; /* 一次斬到三隻以上：最後的大弧各短一點，不連成一片 */
    for(const m of q.marks){
      const tg=m.target;
      if(tg){ /* 跟著被打退的敵人走；倒下消失或突然跳走就留在原位播完 */
        const x=tg.x,y=blinkChest(tg);
        if(tg.active&&Math.hypot(x-m.x,y-m.y)<120){m.x=x;m.y=y}else m.target=null;
      }
      const flip=m.seed%2?-1:1; /* 相鄰兩隻上下翻面，不會長得一模一樣 */
      arcs.forEach(([at,deg,len,w,bend,dx,dy],i)=>{
        const big=i===arcs.length-1,vary=!big&&i>0,
          ang=flip*(deg+(vary?((m.seed+i)%3-1)*9:0))*Math.PI/180,when=at+(vary?(m.seed*7)%12:0),long=len*(big?wide:1);
        this.blinkArc(q,m.x+m.face*dx*m.size,m.y+(big?1:flip)*dy*m.size,m.face,ang,long*m.size,flip*bend,w*m.size,t-when,gone(when,big));
        if(big&&!reduced&&t>=when&&t<when+70)this.blinkFlash(q,m.x,m.y-4,m.size,1-(t-when)/70);
      });
      if(!reduced)this.blinkEmbers(q,m,t);
    }
    if(!reduced&&!q.marks.length)q.mid.forEach((m,i)=>this.blinkEmbers(q,{x:m.x,y:m.y,seed:i,size:1},t));
  }
  /* 最後一道斬下時的短白閃：長短交錯的尖芒，不是圓 */
  blinkFlash(q,x,y,size,k){
    const star=(long,short,color,alpha)=>q.glow.fillStyle(color,alpha).fillPoints(Array.from({length:12},(_,i)=>{
      const a=i*Math.PI/6-.3,r=(i%2?short:i%4?long*.55:long)*size*(.7+.3*k);
      return {x:x+Math.cos(a)*r,y:y+Math.sin(a)*r*.8};
    }),true);
    star(132,22,0xffb45a,.6*k);
    star(84,22,0xfff2e4,.95*k);
  }
  /* 扳手上的寒光與收勢餘光用的小刃形 */
  blinkBlade(g,x0,y0,x1,y1,bend,width){
    const p=(x,y)=>({x,y});
    const x=(x0+x1)/2,y=(y0+y1)/2-bend;
    for(const [w,color,alpha] of [[width,0x8c0c1e,.75],[width*.58,0xff8a24,.95],[width*.19,0xfff0da,1]]){
      g.fillStyle(color,alpha).fillPoints([
        p(x0,y0),p(x,y-w),p(x1,y1),p(x,y+w*.44)
      ],true);
    }
  }
  blinkGlint(g,x,y,size,alpha=1){
    const star=(r,thin,color,a)=>g.fillStyle(color,a*alpha).fillPoints([
      {x,y:y-r*.62},{x:x+thin,y:y-thin},{x:x+r,y},{x:x+thin,y:y+thin},
      {x,y:y+r*.62},{x:x-thin,y:y+thin},{x:x-r,y},{x:x-thin,y:y-thin}
    ],true);
    star(size,size*.16,0xffb45a,.7);
    star(size*.7,size*.09,0xf2f4ff,1);
  }
  drawBlinkPose(cast,phase,progress,recovery){
    const {face,art}=cast,b=this.hero.body,g=this.actionFx.setPosition(0,0);
    const tip=art&&this.motionTip(art.motion,art.frame,b.center.x,b.bottom,face,0);
    const {x,y}=tip||{x:b.center.x-face*21,y:b.center.y-25};
    if(phase<2){ /* 起手：扳手尖端一點寒光 */
      const k=Phaser.Math.Clamp(progress,0,1);
      this.blinkBlade(g,x-face*19,y+13,x+face*16,y-12,4,2+2*k);
      this.blinkGlint(g,x,y,9+19*k);
    }else if(phase===3&&recovery<.9){ /* 收勢：扳手留一記餘光 */
      g.setAlpha(Phaser.Math.Clamp((.9-recovery)*3,0,1));
      this.blinkBlade(g,x-face*30,y+10,x+face*14,y-5,2,4);
      this.blinkGlint(g,x,y,17,.8);
    }
  }
  /* 地裂的統一場景時鐘：動作時間 cast.t 只在「沒凍結」時前進。長幀會被切成 觸地前 → 觸地 → 停格 → 停格後 逐段結算，
     落地姿勢、物理暫停、傷害與裂縫起點都由這一個時鐘決定，不會同一幀扣血了、物理卻才剛進停格。 */
  advanceQuakeClock(time){
    const last=this.quakeClockAt;
    this.quakeClockAt=time;
    let delta=last===undefined?0:Math.max(0,time-last);
    const cast=this.cast&&this.cast.t!==undefined?this.cast:null;
    for(let guard=0;guard<6;guard++){
      if(this.quakeFreeze){
        const use=Math.min(delta,this.quakeFreeze.left);
        this.quakeFreeze.left-=use;delta-=use;
        if(this.quakeFreeze.left>1e-6)break;
        this.endQuakeFreeze(time-delta);
        continue;
      }
      if(!cast||cast.landed){if(cast)cast.t+=delta;break}
      const use=Math.min(delta,cast.startup-cast.t);
      cast.t+=use;delta-=use;
      if(cast.t<cast.startup-1e-6)break;
      cast.t=cast.startup;cast.landed=cast.released=true;
      this.launchMagic(cast);
      if(!this.quakeFreeze&&this.quake&&this.quake.start==null)this.quake.start=time-delta;
    }
  }
  beginQuakeFreeze(ms){
    if(this.fxReduced||!(ms>0))return false;
    this.quakeFreeze={left:ms};
    this.physics?.world?.pause();this.anims?.pauseAll();
    return true;
  }
  endQuakeFreeze(startAt){
    this.quakeFreeze=null;
    if(!this.fxFrozen){this.physics?.world?.resume();this.anims?.resumeAll()}
    if(this.quake&&this.quake.start==null)this.quake.start=startAt;
  }
  updateMagicPose(time){
    const builder=this.cfg.jobKey==="builder";
    if(builder)this.advanceQuakeClock(time);
    const cast=this.cast;
    this.actionLift=0;
    if(!cast)return;
    if(builder&&cast.t!==undefined){
      if(cast.t>=cast.startup+cast.recover-1e-6&&!this.quakeFreeze){this.cast=null;this.actionLean=0;return}
      const quakeMotion=this.motion?.quake;
      this.actionLean=0;
      this.actionLift=cast.t<cast.startup?this.quakeLift(cast.t,cast.startup):0;
      if(quakeMotion){this.setHeroFrame(quakeMotion.key,quakeMotion.frame(this.motionFrameAt(quakeMotion,cast.t)));return}
      const phase=cast.t<cast.startup*.52?0:cast.t<cast.startup?1:2;
      if(this.heroAttack2Sheet)this.setHeroFrame(this.heroAttack2Sheet,cast.spell.pose+phase);
      else if(!this.playHeroAnim("attack"))this.restoreHeroIdle();
      return;
    }
    const landed=time>=cast.release&&!cast.released;
    if(landed){
      cast.released=true;
      this.launchMagic(cast);
    }
    if(time>=cast.end&&!(landed&&builder)){this.cast=null;this.actionLean=0;return}
    const caster=!!this.starShow&&this.starShow.cast===cast;
    const progress=(time-cast.start)/cast.spell.startup;
    const recovery=(time-cast.release)/cast.spell.recover;
    const blink=this.cfg.jobKey==="mechanic";
    let phase=landed?2:progress<.52?0:progress<1?1:recovery<(builder?.72:blink?.25:.42)?2:3;
    if(caster&&time>=cast.release){ /* 法杖一路高舉，巨星墜下時才往下揮：看得出是她把星星拉下來的 */
      const t=time-cast.release,{at,fall}=STARFALL.main;
      phase=t<at-fall*.55?1:t<at+170?2:3;
    }
    this.actionLean=builder||blink?0:this.face*(phase===0?-.08:phase===1?-.13:phase===2?.16:.04);
    const art=cast.art=this.magicMotionPose(phase,recovery);
    if(art)this.setMotionFrame(art.motion,art.frame);
    else if(this.heroAttack2Sheet)this.setHeroFrame(this.heroAttack2Sheet,cast.spell.pose+phase);
    else if(phase<2&&this.heroJumpSheet)this.setJumpFrame(0);
    else if(!this.playHeroAnim("attack"))this.restoreHeroIdle();
    if(blink)this.drawBlinkPose(cast,phase,progress,recovery);
  }
  /* 步伐選格：先乘再除並加極小 epsilon，22～30 格每格等距，不因浮點誤差在邊界上少一格或重複一格 */
  runFrameAt(run,distance){return Math.max(0,Math.min(run.n-1,Math.floor(distance*run.n/run.stride+1e-9)))}
  updateGait(dt,floor,speed){
    const gait=this.gait,b=this.hero.body,x=b.center.x;
    const dx=gait.x===null?0:x-gait.x;
    gait.x=x;
    const vx=b.velocity.x, gap=Math.abs(dx);
    const walking=floor&&gap>.02&&gap<speed*.3&&Math.abs(vx)>6;
    const run=this.motion?.run;
    const ratio=Math.min(1,Math.abs(vx)/speed);
    const tilt=walking?vx/speed*.055:0;
    gait.lean+=(tilt-gait.lean)*Math.min(1,dt/65);
    if(!walking){
      // 物理可能未執行子步。停下時讓最後一個支撐姿勢短暫定住。
      const settling=this.time.now-gait.movedAt<48&&run&&this.heroVisual.texture.key===run.key;
      if(!settling)this.restoreHeroIdle();
      return;
    }
    gait.movedAt=this.time.now;
    if(!run){
      if(!this.playHeroAnim("walk",Math.max(.45,ratio*1.6)))this.restoreHeroIdle();
      return;
    }
    /* 步伐由位移驅動：一輪的世界位移＝stride，格數 n 以資料為準 */
    gait.distance=(gait.distance+gap)%run.stride;
    const i=this.runFrameAt(run,gait.distance);
    this.setHeroFrame(run.key,run.frame(i));
    if(typeof SfxWorld!=="undefined")SfxWorld.run(this,run,i,ratio);
  }
  setAttackBarrier(hit){
    if(hit.barrierChecked||!(hit.projectile||hit.barrier))return;
    hit.barrierChecked=true;
    const {lift,ry}=hit.profile,extra=(hit.tipLift??lift)-lift;
    hit.stopX=this.attackBarrier(hit.originX,hit.originY-lift-extra/2,hit.face,ry+Math.abs(extra)/2);
    if(hit.stopX!==undefined){
      const span=(hit.stopX-hit.originX)*hit.face;
      if(span<2*hit.profile.rx)hit.profile={...hit.profile,rx:Math.max(1,span/2)};
    }
  }
  magicMotionPose(phase,recovery){
    const caster=this.cfg.jobKey==="appraiser";
    const motion=this.motion?.[caster?"atk3":"atk2"];
    if(!motion?.isNew)return null;
    if(!caster&&motion.slash){ /* 匕首圖一下只有三格：蓄勢→橫掃到正前→收勢，最後收成接刀的低姿勢 */
      const end=this.motion?.atk3;
      if(phase===3&&recovery>=.78&&end?.isNew&&!end.sheets)return {motion:end,frame:end.n-1};
      return {motion,frame:Math.min(phase<2?0:phase-1,motion.n-1)}; /* 橫掃那一格跟命中同一刻出現 */
    }
    const release=motion.events?.release??2;
    const frames=caster?[0,release-1,release,motion.n-1]:[0,1,3,recovery<.78?0:motion.n-1];
    return {motion,frame:frames[phase]};
  }
  /* ===== v76 星落演出：天色壓暗 → 天頂展開星陣 → 四顆小星 → 巨星砸地。
     全部由場景時鐘推算，中斷（死亡、變身、進門）時 clearStarShow 一次收乾淨。 ===== */
  starImage(key,depth,frame=0){
    const real=this.textures.exists("fx-star-"+key),img=this.add.image(0,0,real?"fx-star-"+key:"arcane-light",real?frame:undefined);
    img.starArt=real;
    return img.setDepth(depth).setBlendMode(real&&key!=="sigil"?Phaser.BlendModes.NORMAL:Phaser.BlendModes.ADD).setVisible(false); /* 水晶要看得出實體，只有星陣與光暈用疊加 */
  }
  openStarShow(cast,b){
    this.clearStarShow();
    const {d:aim}=this.starAim(cast.face,b),{main}=STARFALL,cam=this.cameras.main;
    let x=b.center.x+cast.face*aim;
    const stop=this.attackBarrier(b.center.x,b.bottom-main.lift,cast.face,main.ry);
    if(stop!==undefined)x=stop-cast.face*Math.max((stop-x)*cast.face,235); /* 靠近柵欄、橋中線：星陣往法師這側挪，不展開到另一邊 */
    const q=this.starShow={cast,stars:null,spread:stop===undefined?.35:0,sparkAt:0,x,y:Math.max(cam.worldView.y+74,b.bottom-STARFALL.sky),foot:b.bottom,all:[],falls:[],booms:[],flash:0};
    const keep=o=>(q.all.push(o),o);
    /* 只壓暗背景與地板；角色和敵人在上層，仍看得清楚 */
    q.dim=keep(this.add.rectangle(585,270,1400,700,0x0b0322).setScrollFactor(0).setDepth(2.6).setAlpha(0));
    q.white=keep(this.add.rectangle(585,270,1400,700,0xe6d2ff).setScrollFactor(0).setDepth(2.7).setAlpha(0));
    q.halo=keep(this.add.image(q.x,q.y,"arcane-light").setDepth(2.8).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0));
    /* 星陣壓扁成從下方仰望的角度，裡面的圖自轉 */
    q.disc=this.starImage("sigil",3);q.disc.setVisible(true);
    q.inner=this.starImage("sigil",3);q.inner.setVisible(true);
    q.sky=keep(this.add.container(q.x,q.y,[q.disc,q.inner]).setDepth(3.2).setAlpha(0));
    q.ground=keep(this.add.image(0,0,"arcane-light").setDepth(4).setBlendMode(Phaser.BlendModes.ADD).setVisible(false));
    q.staff=keep(this.add.graphics().setDepth(11).setBlendMode(Phaser.BlendModes.ADD));
  }
  clearStarShow(){
    const q=this.starShow;
    if(!q)return;
    this.starShow=null;
    q.all.forEach(o=>o.destroy());
  }
  staffTip(cast){
    this.syncHeroVisual();
    const v=this.heroVisual,art=this.cast===cast?cast.art:null,own=art&&v.texture.key===art.motion.key;
    const tip=own?art.motion.tip[art.frame]:v.texture.key===this.heroAttack2Sheet?STAR_CRYSTALS[this.cfg.sheet.slice(-1)][Math.min(1,Number(v.frame.name)||0)]:null;
    if(!tip)return {x:v.x+cast.face*30,y:v.y-60};
    const dx=(tip[0]-v.displayOriginX)*v.scaleX*cast.face,dy=(tip[1]-v.displayOriginY)*v.scaleY,c=Math.cos(v.rotation),s=Math.sin(v.rotation);
    return {x:v.x+dx*c-dy*s,y:v.y+dx*s+dy*c};
  }
  updateStarShow(time){
    const q=this.starShow;
    if(!q)return;
    const {cast}=q,{main,bolt,fade}=STARFALL,reduced=this.fxReduced,t=time-cast.release,rise=Phaser.Math.Clamp((time-cast.start)/cast.startup,0,1);
    const after=t-main.at,out=Phaser.Math.Clamp((after-120)/420,0,1);
    if(after>fade){this.clearStarShow();return}
    q.dim.setAlpha((reduced?.3:.62)*Math.min(1,rise*1.6)*(1-out));
    q.white.setAlpha(reduced||after<0?0:Math.max(0,.3*(1-after/80)));
    /* 星陣：先由小展開再緩緩轉動，巨星穿過之後散去 */
    const open=1-(1-rise)**3,gone=Phaser.Math.Clamp((t-main.at+main.fall*.5)/260,0,1),spin=reduced?0:(time-cast.start)/1000;
    const r=(reduced?1:.25+.75*open)*(1+gone*q.spread),tick=time-q.sparkAt>=15; /* 星屑按時間噴，120 Hz 螢幕不會多一倍 */
    if(tick)q.sparkAt=time;q.tick=tick;
    q.sky.setScale(r,r*.36).setAlpha(open*(1-gone));
    q.disc.setDisplaySize(470,470).setRotation(spin*.9);
    q.inner.setDisplaySize(265,265).setRotation(-spin*1.7).setAlpha(.8);
    const pulse=reduced?1:1+.08*Math.sin(time/45);
    q.halo.setDisplaySize(640*r*pulse,300*r*pulse).setAlpha(.8*open*(1-gone));
    /* 杖尖的光柱把星陣撐開；放出之後只留杖尖的亮點 */
    const g=q.staff.clear();
    if(this.cast===cast&&t<main.at+60){
      const p=this.staffTip(cast),beam=Phaser.Math.Clamp((rise-.45)/.4,0,1)*(1-Phaser.Math.Clamp((t-60)/240,0,1)),w=5+7*rise;
      if(beam>0)for(const [k,c,a] of [[1,STAR_VIOLET,.3],[.5,STAR_GOLD,.45],[.18,0xffffff,.9]])
        g.fillStyle(c,a*beam).fillPoints([{x:p.x-w*k*.5,y:p.y},{x:p.x+w*k*.5,y:p.y},{x:q.x+w*k*3,y:q.y},{x:q.x-w*k*3,y:q.y}],true);
      g.fillStyle(STAR_VIOLET,.32).fillCircle(p.x,p.y,9+9*rise);
      this.astralFlare(g,p.x,p.y,12+14*rise,18+22*rise,STAR_CORE,.95);
      if(!reduced&&tick&&rise<1&&Math.random()<.6){ /* 星屑往杖尖收攏 */
        const a=Math.random()*Math.PI*2,d=70+Math.random()*50;
        this.fxParticle({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d,vx:-Math.cos(a)*d*3,vy:-Math.sin(a)*d*3,ttl:300,frame:1,tint:Math.random()<.4?STAR_GOLD:0xc79bff,scale:1.1,depth:12});
      }
    }
    if(q.stars)for(const hit of q.stars)this.drawStarFall(q,hit,time);
    for(const m of q.booms)this.drawStarBoom(m,time);
  }
  drawStarFall(q,hit,time){
    const c=hit.big?STARFALL.main:STARFALL.bolt,p=(time-hit.hitStart+c.fall)/c.fall,reduced=this.fxReduced;
    if(p<0||hit.boomed){hit.comet?.setVisible(false);if(hit.boomed&&hit.big)q.ground.setVisible(false);return}
    const shape=weaponAttackShape(hit,hit.hitStart),foot=hit.originY;
    if(!hit.comet){
      q.all.push(hit.comet=this.starImage("comet",hit.big?12.2:11.8,hit.big?0:1).setOrigin(.5,.88));
      if(hit.big)playSfx("stardive");
    }
    const k=reduced?1:Math.min(1,p)**(hit.big?1.9:1.4),sx=q.x+(hit.big?-hit.face*96:(hit.starWave-1.5)*74),sy=q.y-(hit.big?120:0);
    const x=sx+(shape.x-sx)*k,y=sy+(foot-6-sy)*k,h=hit.big?520*(.66+.34*k):180,w=hit.comet.starArt?h*.5:h*.34;
    hit.comet.setVisible(true).setPosition(x,y).setDisplaySize(w,h).setRotation(Math.atan2(foot-6-sy,shape.x-sx)-Math.PI/2).setAlpha(reduced?.8:Math.min(1,p*4));
    if(hit.big){ /* 落點先亮起來 */
      q.ground.setVisible(true).setPosition(shape.x,foot).setDisplaySize(shape.rx*(1.2+1.4*k),46+44*k).setAlpha(.25+.75*k);
      if(!reduced&&q.tick)for(let i=0;i<2;i++)this.fxParticle({x:x+Phaser.Math.Between(-34,34),y:y-Phaser.Math.Between(20,150),vx:Phaser.Math.Between(-60,60),vy:-Phaser.Math.Between(40,160),
        ttl:420,frame:i,tint:i?STAR_GOLD:0xc79bff,scale:1.5,shrink:1,depth:12});
    }
  }
  /* 星星觸地的那一刻：爆光、聲音、震動、停格 */
  starLand(hit){
    const q=this.starShow,shape=weaponAttackShape(hit,hit.hitStart),foot=hit.originY,now=this.time.now,reduced=this.fxReduced;
    playSfx("starfall",{big:hit.big});
    if(hit.big){
      this.fxShakeUntil=0;this.fxShake(420,.014);this.fxHitstop(120);
      if(this.bossFight)this.bossFight.lastShieldHit=-Infinity; /* 小星剛敲過護盾，巨星這一下仍要算數 */
    }
    if(!q)return;
    hit.comet?.setVisible(false);
    const room=hit.stopX===undefined?Infinity:Math.abs(hit.stopX-shape.x)*1.75; /* 靠近柵欄、橋中線時爆光跟著縮，不畫到另一邊 */
    const w=Math.min(hit.big?560:190,room),make=(key,depth,frame)=>{const i=this.starImage(key,depth,frame);q.all.push(i);return i};
    /* 爆光在敵人之上、主角之下：炸得再大也看得到法師 */
    const boom={at:now,x:shape.x,foot,w,big:hit.big,rx:Math.min(shape.rx,room/2),
      a:make("burst",hit.big?9.6:9.4,0).setOrigin(.5,.93),b:hit.big?make("burst",9.5,1).setOrigin(.5,.93).setFlipX(true):null,
      core:make("none",9.7),pillar:hit.big?make("none",9.3).setOrigin(.5,1):null,ring:this.add.graphics().setDepth(8.6).setBlendMode(Phaser.BlendModes.ADD).setPosition(shape.x,foot)};
    q.all.push(boom.ring);q.booms.push(boom);
    this.drawStarBoom(boom,now); /* 扣血的這一幀就看得到爆光，不晚一幀 */
    if(reduced)return;
    if(hit.big){
      this.fxBurst(shape.x,foot-12,{n:34,spread:2.7,speed:[180,640],grav:760,colors:[0xffffff,0xffe2a0,0xd9b0ff,0x9a5cff],ttl:[420,900],scale:1.7,shrink:1});
      this.fxBurst(shape.x,foot-30,{n:16,spread:3,speed:[30,150],grav:-70,colors:[0xffe2a0,0xc79bff],ttl:[700,1300],scale:1.1,shrink:.6});
    }else this.fxBurst(shape.x,foot-10,{n:7,spread:2.4,speed:[90,300],grav:620,colors:[0xffffff,0xffe2a0,0xc79bff],ttl:[220,460],scale:1.1,shrink:1});
  }
  drawStarBoom(m,time){
    const life=m.big?620:280,p=(time-m.at)/life,reduced=this.fxReduced;
    if(p>=1){[m.a,m.b,m.core,m.pillar].forEach(i=>i?.setVisible(false));m.ring.clear();return}
    const grow=reduced?1:1-(1-Math.min(1,p*2.4))**3,fade=p<.22?1:(1-(p-.22)/.78)**1.4,ratio=m.a.starArt?.75:.62;
    const w=m.w*(.5+.55*grow);
    m.a.setVisible(true).setPosition(m.x,m.foot+4).setDisplaySize(w,w*ratio*(m.big?1:.95)).setAlpha(fade*(reduced?.65:1));
    m.b?.setVisible(p>.06).setPosition(m.x,m.foot+4).setDisplaySize(w*1.06,w*ratio*(.7+.5*grow)).setAlpha(fade*.6);
    m.core.setVisible(true).setPosition(m.x,m.foot-m.w*.09).setDisplaySize(m.w*.8*(1-p*.6),m.w*.62*(1-p*.6)).setAlpha((1-p)**1.6);
    if(m.pillar)m.pillar.setVisible(true).setPosition(m.x,m.foot+70).setDisplaySize(170*(1-p*.75),760).setAlpha(.9*(1-p)**1.8);
    /* 貼地的衝擊波：兩圈粗光往外推，越遠越細 */
    const g=m.ring.clear();
    for(const [lag,color,width] of [[0,STAR_GOLD,m.big?16:7],[.14,STAR_VIOLET,m.big?22:9]]){
      const u=reduced?.8:Math.max(0,p*1.5-lag),r=m.rx*(1-(1-Math.min(1,u))**2.4),a=Math.max(0,1-u)**1.3;
      if(r>4&&a>0)g.lineStyle(width*a+1,color,.75*a).strokeEllipse(0,0,r*2,r*.36);
    }
  }
  clearAttacks(){
    this.comboRestUntil=0;this.effortFx?.clear(); /* 受擊、變身、進答題都不帶著喘息 */
    this.attacks.forEach(hit=>hit.fx?.destroy());
    this.attacks.length=0;
    this.clearStarShow();this.clearChargeFx();this.clearBlinkFx();this.clearSlashes();
    this.attackSample=null;this.heroPath.length=0;
    this.meteors?.forEach(t=>this.dropMeteor(t));if(this.meteors)this.meteors.length=0;
    this.clearBoomerang();this.endLunge();
    if(this.trail){this.trail.pts.length=0;this.trail.g.clear();this.trail.heads?.forEach(h=>h.setVisible(false))} /* 死亡後 update 不再重畫，當場清掉 */
  }
  /* ===== v42 近戰：武器端座標、掃掠判定與可見外緣（氣壓環／風壓鞭）、拖影 ===== */
  motionStarts(motion){
    if(!motion.starts){
      let t=0;
      motion.starts=motion.ms.map(ms=>{const s=t;t+=ms;return s});
      motion.total=t;
    }
    return motion.starts;
  }
  motionFrameAt(motion,dt){
    const starts=this.motionStarts(motion);
    let i=0;
    while(i+1<starts.length&&dt+1e-4>=starts[i+1])i++; /* 容許浮點誤差（scene 時間是小數） */
    return i;
  }
  /* 第 i 格的武器端世界座標。與角色圖共用縮放、翻面、旋轉與原點：骨盆在 (x,foot)，素材 y 以虛擬地面線 footY 為 0。 */
  motionTip(motion,i,x,foot,face,tilt=this.heroTilt(),field="tip",squash=0){
    const t=motion[field]?.[i];
    if(!t)return null;
    const k=FORM_BODY["人"].display/(motion.statures?.[i]??motion.stature);
    const lx=face*(t[0]-motion.pivot[2*i])*k*(1+squash*.5);
    const ly=(t[1]-motion.pivot[2*i+1])*k*(1-squash),c=Math.cos(tilt),s=Math.sin(tilt);
    return {x:x+lx*c-ly*s,y:foot+lx*s+ly*c};
  }
  makeMeleeHit(stage,st,tm,motion,now){
    const b=this.hero.body,face=this.face,job=this.cfg.jobKey;
    const hit={melee:true,stage,seq:this.atkSeq,hitSet:new Set(),originX:b.center.x,originY:b.center.y,face,dmgMul:tm.dmgMul,knock:st.knock,
      job,impact:job==="builder"?"hammer":"wrench",ring:st.ring,motion,startedAt:now,hitStart:now+tm.hitStart,hitEnd:now+tm.hitEnd,
      sweep:st.sweep,range:st.ring.front+st.lunge[0],tipR:job==="builder"?17:10,trailFrom:now+tm.hitStart};
    if(job==="mechanic"&&motion?.slash){
      const n=this.attacks.filter(h=>h.melee&&h.seq===this.atkSeq).length;
      hit.slash=Array.isArray(motion.slash)?motion.slash[Math.min(n,1)]:motion.slash;
    }
    const t=motion&&this.motionTip(motion,this.motionFrameAt(motion,tm.hitStart),0,0,1,0);
    hit.contactFwd=t?t.x:70;
    hit.contactDy=t?t.y:-84; /* 相對地面線，往上為負：氣壓環從武器端高度長出來，再收斂到固定高度 */
    hit.stopX=this.attackBarrier(hit.originX,b.bottom-70,face,60);
    if(st.gust){
      /* 新圖以落點格為起點。回退到舊圖時，仍在出手窗內找前方的鎚頭。 */
      const tipAt=k=>motion&&this.motionTip(motion,k,0,0,1,0),g=st.gust;
      const impact=motion?.events?.impact;
      const starts=motion&&this.motionStarts(motion);
      let at=starts?.[impact]??g.at,i=motion?this.motionFrameAt(motion,at):0;
      if(motion&&impact===undefined){
        const cand=[];
        for(let k=i;k<motion.n&&(k===i||starts[k]<tm.hitEnd-60);k++)if(tipAt(k))cand.push(k);
        const far=Math.max(...cand.map(k=>tipAt(k).x));
        i=cand.find(k=>tipAt(k).x>=far*.8)??i;
        at=Math.max(at,starts[i]);
      }
      if(g.trail)hit.trailPose=g.trail; /* 弧線起點取蓄力尾端的鎚頭；光痕仍等命中窗開始才出現 */
      const e=tipAt(i)||{x:78,y:-84};
      hit.gust={at,fwd:e.x,dy:e.y,rough:Array.from({length:9},()=>Phaser.Math.FloatBetween(.65,1.25))};
    }
    return hit;
  }
  /* 時刻 tau 的近戰形狀：武器端、前一個取樣的武器端、武器柄起點與可見氣壓區（橢圓）。 */
  meleeShape(hit,tau,x,foot,prevTip){
    const m=hit.motion,dt=tau-hit.startedAt,face=hit.face;
    const tip=(m&&this.motionTip(m,this.motionFrameAt(m,dt),x,foot,face))||{x:x+face*70,y:foot-84};
    let ring=null,shape0=null;
    const gust=hit.gust,r=hit.ring,from=gust?hit.startedAt+gust.at:hit.hitStart,p=(tau-from)/(hit.hitEnd-from);
    if(gust){
      if(p>=-1e-6&&tau<=hit.hitEnd+1e-6)shape0=this.gustShape(hit,Phaser.Math.Clamp(p,0,1),x,foot);
    }else if(p>=0&&p<=1){
      const e=1-(1-Math.min(1,p/.65))**2;
      const rx=Phaser.Math.Linear(16,r.r,e);
      const frontEnd=Math.max(r.front,hit.contactFwd+r.r*.9);
      /* 前緣不得落在武器端後面：風痕根部永遠接在武器端，往前延伸到判定外緣 */
      const front=Math.max(Phaser.Math.Linear(hit.contactFwd+16,frontEnd,e),face*(tip.x-x)+10);
      let cx=x+face*(front-rx);
      if(hit.stopX!==undefined)cx=face>0?Math.min(cx,hit.stopX-rx):Math.max(cx,hit.stopX+rx);
      ring={cx,cy:r.cy==null?tip.y:foot+Phaser.Math.Linear(hit.contactDy,-r.cy,e),rx,ry:Phaser.Math.Linear(Math.min(10,r.ry),r.ry,e),p};
    }
    const clipX=px=>hit.stopX===undefined?px:face>0?Math.min(px,hit.stopX):Math.max(px,hit.stopX);
    tip.x=clipX(tip.x);
    const shape={tau,tip,prev:prevTip||tip,chest:{x,y:foot-70},ring:shape0?.ring||ring};
    shape.wind=shape0?shape0.wind:hit.slash?this.thiefWind(hit,shape):this.windGeometry(hit,shape);
    return shape;
  }
  /* 鎚頭接觸點下方的短塵爆，把塵土貼著地面向前推出。所有可見碎屑與塵團共用命中幾何。 */
  gustShape(hit,p,x,foot){
    const g=hit.gust,r=hit.ring,face=hit.face;
    if(g.world)({x,foot}=g.world);
    const e=1-(1-Math.min(1,p/.55))**2;
    const root=g.root||g,full=Math.max(r.front-g.fwd,18);
    const travel=Math.max(Phaser.Math.Linear(Math.min(24,full),full,e),Math.min(full,root.fwd-g.fwd+hit.tipR+1));
    const end=g.fwd+travel,front=x+face*end;
    const start=Math.min(root.fwd,end-8),headY=foot+root.dy;
    const edge=hit.stopX===undefined?front:face>0?Math.min(front,hit.stopX):Math.max(front,hit.stopX);
    const floorY=foot-2,cy=floorY-13,depth=(hit.stage===2?40:33)*(r.wide||1);
    const span=end-start,tick=Phaser.Math.Linear(10,depth,e);
    const point=(dx,y)=>({x:face>0?Math.min(x+dx,edge):Math.max(x-dx,edge),y:Math.min(y,foot+2)});
    const polys=[];
    const add=(kind,pts)=>{
      const xs=pts.map(v=>v.x),ys=pts.map(v=>v.y);
      const x0=Math.min(...xs),x1=Math.max(...xs);
      if(x1-x0>.5)polys.push({kind,pts,x0,x1,y0:Math.min(...ys),y1:Math.max(...ys)});
    };

    /* 從鎚頭包到落點，寬度集中在起點附近，沒有向空中延伸的長條。 */
    add("impact",this.smoothLoop([
      point(start-4,headY),point(start-10,Phaser.Math.Linear(headY,cy,.45)),point(start-5,floorY),
      point(start+Math.min(span,17),floorY),point(start+Math.min(span,24),cy-3),
      point(start+12,Phaser.Math.Linear(headY,cy,.52)),point(start+4,headY)
    ],2).map(q=>point(face*(q.x-x),q.y)));
    /* 鋸齒不規則的塵浪與內側較小的塵團，底部都貼著地面。 */
    const cloud=(from,to,scale,kind)=>{
      const top=[],bottom=[];
      for(let i=0;i<g.rough.length;i++){
        const u=i/(g.rough.length-1),f=Phaser.Math.Linear(from,to,u),dx=start+span*f;
        const height=Math.min(54,(11+tick*Math.sin(Math.PI*u)**.8)*g.rough[i])*scale;
        top.push(point(dx,floorY-height));
        bottom.unshift(point(dx,floorY-Math.sin(Math.PI*u)*3));
      }
      const outline=this.smoothLoop(top.concat(bottom),2);
      add(kind,outline.map(q=>point(face*(q.x-x),Math.max(floorY-54,q.y))));
    };
    cloud(0,1,1,"dust");
    cloud(.06,.92,.58,"dustCore");
    for(const [i,t] of [.18,.34,.49,.6,.74,.89].entries()){
      const dx=start+span*t,radius=2+g.rough[i]*2.5;
      const y=floorY-Phaser.Math.Linear(6,tick,t)*(.5+.4*g.rough[i]);
      add("grit",[point(dx-radius,y),point(dx,y-radius),point(dx+radius,y-1),point(dx+1,y+radius)]);
    }
    const rx=Math.min(r.r,span/2);
    return {ring:{cx:edge-face*rx,cy,rx,ry:tick,p},wind:{polys,front:edge}};
  }
  /* 封閉 Catmull-Rom：把控制點細分成圓滑輪廓 */
  smoothLoop(c,k){
    const n=c.length,out=[];
    for(let i=0;i<n;i++)for(let j=0;j<k;j++){
      const t=j/k,[a,b,d,e]=[c[(i+n-1)%n],c[i],c[(i+1)%n],c[(i+2)%n]];
      const h=(p0,p1,p2,p3)=>.5*(2*p1+(p2-p0)*t+(2*p0-5*p1+4*p2-p3)*t*t+(3*p1-p0-3*p2+p3)*t*t*t);
      out.push({x:h(a.x,b.x,d.x,e.x),y:h(a.y,b.y,d.y,e.y)});
    }
    return out;
  }
  /* 矩形到線段（含掉幀補掃）與到橢圓的接觸；contact 回傳矩形上最靠近形狀的點，供命中特效定位。 */
  meleeTouches(shape,rect,r,contact){
    const along=(a,b,radius)=>{
      const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/6));
      for(let i=0;i<=n;i++){
        const x=Phaser.Math.Linear(a.x,b.x,i/n),y=Phaser.Math.Linear(a.y,b.y,i/n);
        const px=Phaser.Math.Clamp(x,rect.left,rect.right),py=Phaser.Math.Clamp(y,rect.top,rect.bottom);
        if((px-x)**2+(py-y)**2<=radius*radius){contact.x=px;contact.y=py;return true}
      }
      return false;
    };
    if(along(shape.prev,shape.tip,r))return true;
    if(along(shape.chest,shape.tip,12))return true;
    if(shape.wind)for(const poly of shape.wind.polys){
      if(poly.x0!==undefined&&(poly.x1<rect.left||poly.x0>rect.right||poly.y1<rect.top||poly.y0>rect.bottom))continue;
      if(this.polyHitsRect(poly.pts,rect)){
        contact.x=Phaser.Math.Clamp(shape.wind.front,rect.left,rect.right);contact.y=Phaser.Math.Clamp(shape.ring.cy,rect.top,rect.bottom);
        return true;
      }
    }
    return false;
  }
  updateMelee(hit,time,hero,bodies,previous){
    const clip=Phaser.Math.Clamp,lerp=Phaser.Math.Linear,half=this.hero.body.halfHeight;
    const t0=Math.max(previous?.time??hit.startedAt,hit.startedAt),span=time-t0;
    const from=previous?.hero||{x:hit.originX,y:hit.originY};
    const path=this.heroPath,steps=path.length>>1;
    const at=tau=>{
      const f=span>0?clip((tau-t0)/span,0,1):1;
      if(steps<2)return {x:lerp(from.x,hero.x,f),foot:lerp(from.y,hero.y,f)+half};
      const k=Math.min(steps-1,Math.floor(f*steps)),r=f*steps-k; /* 第 k 步到第 k+1 步之間；最後一步以現在位置收尾 */
      const ax=k?path[2*k-2]:from.x,ay=k?path[2*k-1]:from.y,end=k===steps-1;
      return {x:lerp(ax,end?hero.x:path[2*k],r),foot:lerp(ay,end?hero.y:path[2*k+1],r)+half};
    };
    /* 軌跡：揮動期間每個更新取樣一次當下顯示格的武器端 */
    const trailTo=this.sweepUntil(hit);
    if(time>=hit.trailFrom&&time<=trailTo&&hit.job&&!hit.slash){
      const m=hit.motion,now=at(time),dt=time-hit.startedAt;
      if(m&&hit.job==="builder"&&!hit.trailSeeded){
        /* 首個畫面可能已跳到砸落格，先補記出手時的錘頭，弧線才會從過頭起點開始。 */
        const start=at(hit.trailFrom),frame=this.motionFrameAt(m,hit.trailPose??hit.trailFrom-hit.startedAt);
        const swing=m.isNew?m.events?.swing:undefined;
        if(swing!==undefined&&swing<frame)for(let k=swing;k<frame;k++){ /* v51 從背後的蓄力格補起，整道掄鎚弧一次出現 */
          const p=this.motionTip(m,k,start.x,start.foot,hit.face);
          if(p)this.trailAdd(hit,p,hit.trailFrom-(frame-k)*24,this.headOffset(m,k,hit.face));
        }
        const first=this.motionTip(m,frame,start.x,start.foot,hit.face);
        if(first)this.trailAdd(hit,first,hit.trailFrom,this.headOffset(m,frame,hit.face));
        hit.trailSeeded=true;
      }else if(m?.order&&!hit.trailSeeded){
        /* 重排過的動作（舊圖、空中）：命中窗一開就把前幾格走過的路補上，整道弧一次看得到（還在身後的不取，見 trailAdd） */
        hit.trailSeeded=true;
        const frame=this.motionFrameAt(m,dt);
        for(let k=Math.max(0,frame-2);k<frame;k++){
          const p=this.motionTip(m,k,now.x,now.foot,hit.face),t=time-(frame-k)*12,head=this.trail?.atkSeq===this.atkSeq&&this.trail.pts[0];
          if(p&&!(head&&head.t>=t))this.trailAdd(hit,p,t); /* 二連斬的第二下：不插到前一下的殘影後面 */
        }
      }
      const tip=(m&&this.motionTip(m,this.motionFrameAt(m,dt),now.x,now.foot,hit.face))||null;
      if(tip)this.trailAdd(hit,tip,time,this.headOffset(m,this.motionFrameAt(m,dt),hit.face));
    }
    if(hit.gust&&!hit.gust.world&&time>=hit.startedAt+hit.gust.at){
      const g=hit.gust,t=hit.motion&&this.motionTip(hit.motion,this.motionFrameAt(hit.motion,g.at),0,0,hit.face); /* 空中揮擊時身體會傾斜：根部取當下畫面上的鎚頭 */
      g.world=at(hit.startedAt+g.at);
      if(t)g.root={fwd:hit.face*t.x,dy:t.y};
    }
    const a=Math.max(t0,hit.hitStart),b=Math.min(time,hit.hitEnd);
    const shapes=[];
    if(time>=hit.hitStart&&b>=a&&(!previous||previous.time<=hit.hitEnd)){
      const taus=new Set([a,b]);
      const n=Math.max(1,Math.ceil((b-a)/8));
      for(let i=1;i<n;i++)taus.add(a+(b-a)*i/n);
      if(hit.motion)for(const s of this.motionStarts(hit.motion)){const tau=hit.startedAt+s;if(tau>a&&tau<b)taus.add(tau)}
      let prev=null;
      for(const tau of [...taus].sort((x,y)=>x-y)){
        const p=at(tau);
        if(!prev){
          /* 有完整蓄力格的揮擊：窗口前一刻鎚子還在背後，不能拿來當掃掠起點，否則會打到身後 */
          const own=hit.motion?.events?.swing!==undefined?Math.max(hit.hitStart,tau-1):tau-1,q=at(own);
          prev=this.meleeShape(hit,own,q.x,q.foot).tip;
        }
        const shape=this.meleeShape(hit,tau,p.x,p.foot,prev);
        prev=shape.tip;
        shapes.push(shape);
      }
    }
    if(shapes.length){
      const contact={};
      this.hitAttackTargets(hit,target=>{
        const rect=bodies.get(target);
        if(!rect)return false;
        const past=previous?.bodies.get(target)||rect;
        if(hit.stopX!==undefined){
          const edge=hit.face>0?"left":"right";
          if((rect[edge]-hit.stopX)*hit.face>=0&&(past[edge]-hit.stopX)*hit.face>=0)return false;
        }
        for(const shape of shapes){
          const f=span>0?clip((shape.tau-t0)/span,0,1):1;
          const box={left:lerp(past.left,rect.left,f),right:lerp(past.right,rect.right,f),
            top:lerp(past.top,rect.top,f),bottom:lerp(past.bottom,rect.bottom,f)};
          if(this.meleeTouches(shape,box,hit.tipR,contact)){this.meleeContact={x:contact.x,y:contact.y,tip:shape.tip};return true}
        }
        return false;
      });
      this.meleeEdge=shapes.at(-1);
    }
    /* 可見外緣＝判定外緣。長幀跨過出手窗尾端時，若畫面上還沒出現過完全展開的風痕，補畫一張完全展開的
       （判定已掃到那裡）；淡度至少一半，看得見。 */
    const late=time>hit.hitEnd,show=!late||!(hit.drawnP>=.65);
    if(time>=hit.hitStart&&show){
      const open=hit.gust?hit.startedAt+hit.gust.at:hit.hitStart;
      const tau=late?open+(hit.hitEnd-open)*.65:time,p=at(tau);
      const shape=(!late&&shapes.at(-1))||this.meleeShape(hit,tau,p.x,p.foot);
      if(late&&shape.ring){shape.catchup=true;shape.ring.p=Math.max(.5,hit.drawnP||0)} /* 不比上一張亮，淡出不回頭 */
      if(shape.ring)hit.drawnP=late?1:shape.ring.p;
      this.drawMeleeEdge(hit,shape);
      if(shape.wind?.polys.length)hit.fxAt=time;
    }
    if(!show)hit.fx?.destroy();
    return show||time<trailTo&&!!hit.job; /* 上撩的收勢比出手窗晚結束：判定已關閉，只留著記錄拖影 */
  }
  /* v42 修正：不畫任何封閉圓圈。戰士＝「鎚風」（從鎚頭沿揮擊方向推出的暖灰風痕與塵團），盜賊＝「甩動殘影」（兩條細銀灰線）。
     最前端一律夾在判定外緣（ring 前緣）上；根部接在該時刻的武器端座標。 */
  windGeometry(hit,shape){
    const r=shape.ring;
    if(!r)return null;
    const face=hit.face,R=shape.tip,front=r.cx+face*r.rx;
    const clamp=pts=>pts.map(p=>({x:face>0?Math.min(p.x,front):Math.max(p.x,front),y:p.y}));
    let dx=front-R.x,dy=r.cy-R.y,dist=Math.hypot(dx,dy);
    if(dist<4||dx*face<0){dx=face;dy=0;dist=Math.max(4,Math.abs(front-R.x))}
    return {polys:this.slashPolys(hit,shape,R,{x:R.x+dx,y:R.y+dy},dist,clamp),front};
  }
  /* v44 刺客第 1、2 段：貼身近戰「揮擊殘影」。沿扳手實際揮動方向，從扳手端畫一道短而柔的青藍弧形（兩端收尖的月牙），
     內側再一條更細的銀白弧線；弧線繞著肩膀向外微彎，末端剛好停在判定外緣（front）。不再畫兩道從手上射向遠方的斜長線／錐形。 */
  slashPolys(hit,shape,R,F,dist,clamp){
    const face=hit.face,C=shape.chest,rawLen=Math.max(4,dist);
    const dir={x:(F.x-R.x)/rawLen,y:(F.y-R.y)/rawLen};
    const isOld=!hit.motion?.isNew;
    /* v44 舊圖退回：一律將月牙弦長收斂至 54 px，使彎曲中心線總弧長嚴格 ≤ 58 px（新圖維持緊接扳手尖端 R） */
    const len=isOld?Math.min(rawLen,54):rawLen;
    const R0=isOld&&rawLen>len?{x:F.x-dir.x*len,y:F.y-dir.y*len}:R;
    let nx=-dir.y,ny=dir.x;
    const mx=(R0.x+F.x)/2-C.x,my=(R0.y+F.y)/2-C.y;
    if(nx*mx+ny*my<0){nx=-nx;ny=-ny} /* 弧線朝遠離肩膀的一側微彎 */
    const arc=(bulge,half,from)=>{
      const Q={x:(R0.x+F.x)/2+nx*bulge,y:(R0.y+F.y)/2+ny*bulge},A={x:Phaser.Math.Linear(R0.x,F.x,from),y:Phaser.Math.Linear(R0.y,F.y,from)};
      const P0={x:A.x+nx*bulge*from*.6,y:A.y+ny*bulge*from*.6},pts=[],steps=8,L=[],Rr=[];
      for(let i=0;i<=steps;i++){
        const u=i/steps,v=1-u;
        const x=v*v*P0.x+2*v*u*Q.x+u*u*F.x,y=v*v*P0.y+2*v*u*Q.y+u*u*F.y;
        const tx=2*v*(Q.x-P0.x)+2*u*(F.x-Q.x),ty=2*v*(Q.y-P0.y)+2*u*(F.y-Q.y),tl=Math.hypot(tx,ty)||1;
        const w=half*Math.sin(Math.PI*(.18+.82*u))*Math.min(1,len/60+.35);
        L.push({x:x-ty/tl*w,y:y+tx/tl*w});Rr.push({x:x+ty/tl*w,y:y-tx/tl*w});
      }
      return clamp([...L,...Rr.reverse()]);
    };
    return [{kind:"slash",pts:arc(Math.min(9,len*.14),hit.stage===1?6.5:5.5,0)}];
  }
  drawMeleeEdge(hit,shape){
    const g=hit.fx??=this.add.graphics().setDepth(hit.slash?9.2:11); /* 斬擊弧在人和匕首後面，不蓋住臉 */
    g.clear();
    const r=shape.ring,wind=shape.wind;
    if(!r||!wind)return;
    const fade=Math.max(.26,1-r.p)**1.08*(shape.catchup?.8:1);
    if(hit.slash){
      this.thiefPaint(g,wind.polys,fade);hit.edgeFront=wind.front;
      this.slashLast={full:wind.full,fade,at:this.time.now,seq:hit.seq,x:shape.chest.x,face:hit.face};
      return;
    }
    for(const poly of wind.polys){
      const [color,alpha]=MELEE_FX_TINTS[poly.kind];
      g.fillStyle(color,alpha*fade).fillPoints(poly.pts,true);
    }
    hit.edgeFront=wind.front;
  }
  /* 多邊形與矩形是否相交：頂點在矩形內、矩形角在多邊形內，或任一邊穿過矩形 */
  polyHitsRect(pts,rect){
    for(const p of pts)if(p.x>=rect.left&&p.x<=rect.right&&p.y>=rect.top&&p.y<=rect.bottom)return true;
    const inside=(x,y)=>{let c=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){
      if((pts[i].y>y)!==(pts[j].y>y)&&x<(pts[j].x-pts[i].x)*(y-pts[i].y)/(pts[j].y-pts[i].y)+pts[i].x)c=!c}return c};
    if(inside(rect.left,rect.top)||inside(rect.right,rect.top)||inside(rect.left,rect.bottom)||inside(rect.right,rect.bottom))return true;
    const ln=this._pl??=new Phaser.Geom.Line(),rc=this._pr??=new Phaser.Geom.Rectangle();
    rc.setTo(rect.left,rect.top,rect.right-rect.left,rect.bottom-rect.top);
    for(let i=0,j=pts.length-1;i<pts.length;j=i++){
      ln.setTo(pts[j].x,pts[j].y,pts[i].x,pts[i].y);
      if(Phaser.Geom.Intersects.LineToRectangle(ln,rc))return true;
    }
    return false;
  }
  /* ---- 拖影：沿武器端逐格實際座標內插的鈍頭條帶，畫在角色後方 ---- */
  /* 拖影記錄到什麼時候：戰士新圖記到揮擊的最後一格（上撩會一路掄到背後），收招的小幅回彈不記。 */
  sweepUntil(hit){
    const end=hit.motion?.isNew?hit.motion.events?.end:undefined;
    return end===undefined?hit.hitEnd+25:hit.startedAt+this.motionStarts(hit.motion)[end]+20;
  }
  /* 鎚頭中心相對武器端的位移：沿鎚柄往握點方向退 inset（男版武器端是尖端） */
  headOffset(motion,i,face){
    const inset=HAMMER_ASSETS[this.cfg.sheet]?.inset,t=inset&&motion?.tip?.[i],h=motion?.hand?.[i];
    if(!t||!h)return [0,0];
    const dx=h[0]-t[0],dy=h[1]-t[1],d=Math.hypot(dx,dy)||1;
    return [face*dx/d*inset,dy/d*inset];
  }
  trailAdd(hit,tip,time,off=[0,0]){
    const tr=this.trail??=this.makeTrail();
    const b=this.hero.body,fwd=hit.face*(tip.x-b.center.x);
    /* v49 新段／新攻擊重置軌跡；武器端還在臉部或後方時不取樣，避免拖影橫切角色臉部 */
    if(tr.atkSeq!==this.atkSeq||tr.stage!==hit.stage||tr.kind!==hit.job){
      tr.pts.length=0;tr.atkSeq=this.atkSeq;tr.quake=false;tr.stage=hit.stage;tr.kind=hit.job;
    }
    /* 僅對架構師過濾臉部後方取樣；戰士保留完整揮鎚軌跡以確保拖影前緣緊貼鎚頭（≤8px） */
    if(hit.job!=="builder"&&fwd<26)return;
    const last=tr.pts[0];
    if(last&&Math.hypot(last.x-tip.x,last.y-tip.y)<.5)return;
    /* 以各職業實際肩膀高度當圓心補弧，避免弧線向上穿過臉部 */
    const shoulderY=b.bottom-(hit.job==="builder"?95:108);
    tr.pts.unshift({x:tip.x,y:tip.y,t:time,ox:b.center.x,oy:shoulderY,stopX:hit.stopX,face:hit.face,
      sweep:hit.sweep,floor:b.bottom,hx:off[0],hy:off[1]});
  }
  makeTrail(){return {g:this.add.graphics().setDepth(9),pts:[],kind:"builder"}}
  drawTrail(time){
    const tr=this.trail;
    if(!tr)return;
    const builder=tr.kind==="builder",life=tr.quake?300:builder?165:105,W=builder?(tr.quake?48:42):20;
    const live=tr.quake?!this.dead&&!this.ended:tr.atkSeq===this.atkSeq&&time<this.atkPoseUntil;
    tr.pts=live?tr.pts.filter(p=>time-p.t<life):[];
    const g=tr.g;
    g.clear();
    tr.heads?.forEach(h=>h.setVisible(false));
    if(tr.pts.length<2)return;
    const pts=this.smoothTrail(tr.pts),n=pts.length;
    if(n<2)return;
    const u=pts.map(p=>Math.min(1,(time-p.t)/life)),nm=pts.map((_,i)=>{
      const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1;
      return {x:-dy/l,y:dx/l};
    });
    /* 鎚頭端最寬、往後漸細漸淡；沒有任何東西畫到鎚頭前面 */
    const arc=[0];
    for(let i=1;i<n;i++)arc.push(arc[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y));
    /* 粗細同時看時間與弧長：短時間掃過長弧時，尾端仍會收尖，不會像被切斷 */
    const width=builder?i=>W*(1-u[i])**.8*(1-arc[i]/(arc[n-1]||1))**.5
      :i=>W*(1-u[i])**1.2*(1-arc[i]/(arc[n-1]||1))**.7;
    if(builder)for(const p of pts){p.x+=p.hx;p.y+=p.hy} /* 帶子中心對到鎚頭正中 */
    const floorY=y=>pts[0].floor===undefined?y:Math.min(y,pts[0].floor+3);
    const clipX=(p,x)=>p.stopX===undefined?x:p.face>0?Math.min(x,p.stopX):Math.max(x,p.stopX); /* 不畫過柵欄與橋中線 */
    const band=(off,wid,color,alpha,tail)=>{
      for(let i=0;i<n-1;i++){
        const f0=Math.max(0,1-(u[i]+u[i+1])/2/tail);
        if(f0<=0)break;
        const at=(k,side)=>{const o=off*width(k)+side*wid(k);return {x:clipX(pts[k],pts[k].x+nm[k].x*o),y:floorY(pts[k].y+nm[k].y*o)}};
        g.fillStyle(color,alpha*f0**1.2).fillPoints([at(i,1),at(i+1,1),at(i+1,-1),at(i,-1)],true);
      }
    };
    if(builder){
      /* v51 重鎚：整顆鎚頭寬的掄動殘影。兩側柔、中間實，沒有任何細亮邊（細亮邊看起來像刀光）；再疊上同一把鎚的鎚頭 */
      const own=this.arm.g.tone,mix=k=>{const c=Phaser.Display.Color.Interpolate.ColorWithColor(...own.map(v=>Phaser.Display.Color.IntegerToColor(v)),3,k);return Phaser.Display.Color.GetColor(c.r,c.g,c.b)};
      const hue=own?[0,1,2,3].map(mix):[0x6e4a2c,0x9c6a36,0xc8924a,0xe8c07a];
      band(0,i=>width(i)*.58,hue[0],.26,1);
      band(0,i=>width(i)*.44,hue[1],.30,1);
      band(0,i=>width(i)*.29,hue[2],.34,1);
      band(0,i=>width(i)*.15,hue[3],.36,1);
      this.drawHammerHeads(tr,pts,u,arc);
    }else{
      /* v49 扳手：短而利落的冷銀金屬殘影 */
      band(0,i=>width(i)*.46,this.tone(0,0x94a8b4),.36,1);
      band(0,i=>width(i)*.19,this.tone(1,0xe0ecf2),.62,.85);
    }
  }
  /* v51 沿弧線留下幾顆漸淡的鎚頭（減少動態效果時不畫），一眼看得出是鐵鎚掄過去，不是刀光。 */
  drawHammerHeads(tr,pts,u,arc){
    const spec=HAMMER_ASSETS[this.cfg.sheet],own=!!this.arm.g.tone&&this.weaponKey,key=own||"fx-hammer-"+this.cfg.sheet.slice(-1); /* 換了鎚子，殘影也是同一把 */
    if(!spec||this.fxReduced||!this.textures.exists(key))return;
    const total=arc.at(-1),k=FORM_BODY["人"].display/300;
    if(total<90)return;
    if(tr.headKey!==key){tr.heads?.forEach(h=>h.destroy());tr.heads=null;tr.headKey=key}
    tr.heads??=Array.from({length:4},()=>this.add.image(0,0,key).setDepth(9).setOrigin(own?.5:spec.tipX/128,.5).setScale(own?WEAPON_SCALE*(this.arm.tune.size||1):k).setVisible(false));
    tr.heads.forEach((img,i)=>{img.scaleY=img.scaleX*(.62+i*.12)}); /* 掄過去時鎚頭由窄轉正，跟手上那把同一個轉法 */
    tr.heads.forEach((img,i)=>{
      const want=total*(.17+i*.19),j=arc.findIndex(a=>a>=want);
      if(j<0)return;
      const p=pts[j],dx=p.x-p.ox,dy=p.y-p.oy,d=Math.hypot(dx,dy)||1;
      const inset=own?0:spec.inset,x=p.x+dx/d*inset,y=p.y+dy/d*inset; /* 鎚頭中心在帶子上，尖端朝外 */
      if(p.stopX!==undefined&&(p.stopX-x)*p.face<20)return; /* 連鎚頭半寬都不越過柵欄與橋中線 */
      img.setPosition(x,y).setRotation(Math.atan2(dy,dx)).setAlpha((.8-i*.14)*Math.max(0,1-u[j])).setVisible(true);
    });
  }
  /* 把逐格的武器端座標補成平滑弧線：以肩膀為圓心內插角度與半徑（單調三次），每 ≤7 px 一點。第 0 點就是現在的武器端。 */
  smoothTrail(raw){
    const key=[raw[0]];
    for(let i=1;i<raw.length;i++){
      const a=key.at(-1),b=raw[i];
      if(Math.hypot(a.x-a.ox-(b.x-b.ox),a.y-a.oy-(b.y-b.oy))>=5)key.push(b);
    }
    if(key.length<2)return key;
    const K=key.map(p=>({stopX:p.stopX,face:p.face,floor:p.floor,hx:p.hx||0,hy:p.hy||0,t:p.t,ox:p.ox,oy:p.oy,r:Math.hypot(p.x-p.ox,p.y-p.oy),a:Math.atan2(p.y-p.oy,p.x-p.ox)}));
    for(let i=1;i<K.length;i++){
      let delta=Phaser.Math.Angle.Wrap(K[i].a-K[i-1].a);
      /* 由新到舊回看：過頂揮擊（sweep 1）與由下上撩（sweep -1）各有固定方向。兩格相距過半圈時，
         最短角會繞錯邊（穿過身體或腳下），改走真正揮過的那一側；小幅回彈不受影響。 */
      const s=key[i].sweep,want=s?-s*key[i].face:0;
      if(want&&delta*want<0&&Math.abs(delta)>1.7)delta+=want*Math.PI*2;
      K[i].a=K[i-1].a+delta;
    }
    const slope=f=>{
      const m=K.map((_,i)=>i<K.length-1?f(K[i+1])-f(K[i]):0);
      return K.map((_,i)=>i===0?m[0]:i===K.length-1?m[i-1]:m[i-1]*m[i]<=0?0:2*m[i-1]*m[i]/(m[i-1]+m[i]));
    };
    const sa=slope(p=>p.a),sr=slope(p=>p.r),out=[];
    for(let i=0;i<K.length-1;i++){
      const p=K[i],q=K[i+1],arc=Math.abs(q.a-p.a)*(p.r+q.r)/2+Math.abs(q.r-p.r),n=Math.max(1,Math.ceil(arc/3));
      const herm=(v0,v1,m0,m1,t)=>v0+(v1-v0)*t*t*(3-2*t)+m0*t*(1-t)**2-m1*t*t*(1-t);
      for(let j=i?1:0;j<=n;j++){
        const t=j/n,a=herm(p.a,q.a,sa[i],sa[i+1],t),r=herm(p.r,q.r,sr[i],sr[i+1],t),L=Phaser.Math.Linear;
        out.push({x:L(p.ox,q.ox,t)+Math.cos(a)*r,y:L(p.oy,q.oy,t)+Math.sin(a)*r,t:L(p.t,q.t,t),stopX:p.stopX,face:p.face,floor:p.floor,
          ox:L(p.ox,q.ox,t),oy:L(p.oy,q.oy,t),hx:L(p.hx,q.hx,t),hy:L(p.hy,q.hy,t)});
      }
    }
    return out;
  }
  clearTrail(){
    this.trail?.g.destroy();
    this.trail?.heads?.forEach(h=>h.destroy());
    this.trail=null;
  }
  /* ---- 命中特效：鈍擊（氣壓環、撞擊斑、碎屑）與金屬火花，停格與方向性震動 ---- */
  fxMeleeHit(kind,x,y,face,stage){
    if(kind==="hammer"){
      /* 朝打擊方向的不規則塵爆扇形（約 120°）＋鈍圓白斑，沒有完整圓環 */
      const g=this.add.graphics().setDepth(14).setPosition(x,y);
      const base=face>0?0:Math.PI,jit=Array.from({length:9},()=>.7+Math.random()*.5);
      this.tweens.addCounter({from:0,to:1,duration:170,onUpdate:tw=>{
        const p=tw.getValue(),e=1-(1-p)**2,R=Phaser.Math.Linear(16,64+stage*10,e);
        const fan=k=>[{x:0,y:0},...jit.map((j,i)=>{const a=base+(i/8-.5)*Math.PI*2/3;return {x:Math.cos(a)*R*j*k,y:Math.sin(a)*R*j*k*.8}})];
        g.clear();
        g.fillStyle(0x8a8074,.42*(1-p)).fillPoints(fan(1),true);
        g.fillStyle(0xc8b99b,.35*(1-p)).fillPoints(fan(.62),true);
        if(p<.32){
          const q=1-p/.32;
          g.fillStyle(0xffd27a,.42*q).fillCircle(0,0,26*(1+.35*(1-q)));
          g.fillStyle(0xfff4d6,.82*q).fillCircle(0,0,12*q+4);
        }
      },onComplete:()=>g.destroy()});
      if(!this.fxReduced){
        this.fxBurst(x,y,{n:8,dir:face>0?-.5:Math.PI+.5,spread:2,speed:[90,300],grav:520,colors:[0xffb84d,0xfff0c8],ttl:[260,520],shrink:.8});
        this.fxBurst(x,y,{n:5,dir:-Math.PI/2,spread:2.4,speed:[60,200],grav:620,colors:[0x4a4642,0x78726b],blend:"NORMAL",ttl:[300,600],scale:1.2});
      }
    }else{
      if(!this.fxReduced)this.fxBurst(x,y,{n:6,dir:face>0?-.3:Math.PI+.3,spread:1.6,speed:[150,380],grav:420,colors:[0xffe3a3,0xff8c2e],ttl:[90,150],shrink:1});
      const g=this.add.graphics().setDepth(14).setPosition(x,y);
      g.fillStyle(0xfff6e0,.9).fillCircle(0,0,16);
      this.tweens.add({targets:g,alpha:0,duration:30,onComplete:()=>g.destroy()});
    }
  }
  /* 命中的手感：只在打到敵人時停格與震動（揮空不停格）；減少動態效果時全部省略。 */
  meleeFeel(impact,stage,killed,crit){
    if(this.fxReduced)return;
    const w=this.weapon().stages[stage];
    const stop=impact==="throw"?0:impact==="throwBack"?35:(w?.stop||0);
    const magic=this.magicBlast?killed?35:crit?25:0:0;
    if(stop||killed&&impact!=="throw")this.fxHitstop(Math.max(stop,killed?60:0)+magic);
    const k=impact==='throw'||impact==='throwBack'?null:w?.kick,now=this.time.now;
    if(k&&now>=this.fxShakeUntil){
      this.fxShakeUntil=now+110;
      this.cameras.main.shake(k[2]||60,new Phaser.Math.Vector2(Math.abs(k[0])/1170,Math.abs(k[1])/540));
    }
  }
  /* ===== v42 盜賊第三段：真的丟出去的扳手（獨立物件）去程→折返→回手接住 ===== */
  foes(){
    const weak=this.quest?.weakTarget;
    return [...this.mobs.getChildren().filter(m=>!m.getData("untouchable")),this.boss,...weak?.body.enable?[weak]:[],...(this.bossFight?this.bossFight.letters():this.eliteBolts())];
  }
  attackBodies(){
    const bodies=new Map();
    for(const target of this.foes()){
      if(!target?.body?.enable||target.getData("dead"))continue;
      bodies.set(target,hurtBox(target));
    }
    for(const cd of this.candles){
      if(!cd.active||!cd.getData("on"))continue;
      const halfWidth=cd.displayWidth*.24,halfHeight=cd.displayHeight*.5;
      bodies.set(cd,{left:cd.x-halfWidth,right:cd.x+halfWidth,top:cd.y-halfHeight,bottom:cd.y+halfHeight});
    }
    this.quest?.hitBoxes?.(bodies);
    return bodies;
  }
  startBoomerang(st,motion,now){
    this.clearBoomerang();
    const b=this.hero.body,face=this.face;
    /* 時間點以動作資料的 release／catch 事件為準（舊圖資料剛好是 90／410）；去程 42%、折返停留 11%、回程 47% */
    const starts=motion?this.motionStarts(motion):null,ev=motion?.events;
    const release=ev?.release!=null?starts[ev.release]:st.release,catchAt=ev?.catch!=null?starts[ev.catch]:st.catch;
    const span=catchAt-release,tm={release,catch:catchAt,arrive:release+span*.422,turn:release+span*.531};
    this.boomerang={face,startedAt:now,motion,st:{...st,...tm},shared:new Map(),
      out:{seq:this.atkSeq,hitSet:new Set(),stage:2,dmgMul:st.dmg,knock:st.outKnock,impact:"throw",part:0,face},
      back:{hitSet:new Set(),stage:2,dmgMul:st.dmg,knock:st.knock,impact:"throwBack",part:1,face},
      released:false,pos:null,target:null,spin:0,lastHeroX:b.center.x,
      sample:{time:now,hero:{x:b.center.x,foot:b.bottom},bodies:this.attackBodies()}};
    this.boomerang.out.shared=this.boomerang.back.shared=this.boomerang.shared;
    this.boomerang.out.originX=this.boomerang.back.originX=b.center.x;
  }
  /* 結束前踏：前踏進行中被中斷（暫停、受傷、變身…）要同時清掉水平速度，否則恢復後會再滑一段 */
  endLunge(){
    if(this.lunge?.active&&this.hero?.body)this.hero.setVelocityX(0);
    this.lunge=null;
  }
  clearBoomerang(){
    const bm=this.boomerang;
    if(!bm)return;
    bm.fx?.destroy();bm.img?.destroy();bm.twin?.destroy();
    this.boomerang=null;
  }
  boomHand(bm,dt,hero){
    const m=bm.motion;
    const hand=m&&m.hand?this.motionTip(m,this.motionFrameAt(m,dt),hero.x,hero.foot,bm.face,undefined,"hand"):null;
    return hand||{x:hero.x+bm.face*34,y:hero.foot-88};
  }
  /* 扳手在時刻 tau 的位置：去程固定世界座標、折返停留、回程追「當時」的手；全程不越過柵欄／橋中線 */
  boomPos(bm,tau,heroAt){
    const st=bm.st,dt=tau-bm.startedAt,R=34,face=bm.face;
    const clampX=x=>bm.stop===undefined?x:face>0?Math.min(x,bm.stop-R):Math.max(x,bm.stop+R);
    let x,y;
    if(dt<=st.arrive){
      const p=Math.max(0,(dt-st.release)/(st.arrive-st.release)),e=1-(1-p)**2;
      x=Phaser.Math.Linear(bm.start.x,bm.target.x,e);y=Phaser.Math.Linear(bm.start.y,bm.target.y,e);
    }else if(dt<=st.turn){x=bm.target.x;y=bm.target.y}
    else{
      const hand=this.boomHand(bm,dt,heroAt(tau)),p=Math.min(1,(dt-st.turn)/(st.catch-st.turn)),e=p*p;
      x=Phaser.Math.Linear(bm.target.x,hand.x,e);y=Phaser.Math.Linear(bm.target.y,hand.y,e);
    }
    return {x:clampX(x),y};
  }
  /* 雙飛齒輪扳的第二把：走上方的弧線，出手與接住時和第一把會合 */
  boomArc(bm,tau){const {release,catch:end}=bm.st;return 74*Math.sin(Math.PI*Phaser.Math.Clamp((tau-bm.startedAt-release)/(end-release),0,1))}
  updateBoomerang(time){
    const bm=this.boomerang;
    if(!bm)return;
    const st=bm.st,b=this.hero.body,R=34,lerp=Phaser.Math.Linear;
    if(this.dead||this.ended||this.form!=="人"||Math.abs(b.center.x-bm.lastHeroX)>260){this.clearBoomerang();return}
    bm.lastHeroX=b.center.x;
    const prev=bm.sample,hero={x:b.center.x,foot:b.bottom},bodies=this.attackBodies();
    const t0=prev.time,tEnd=Math.min(time,bm.startedAt+st.catch);
    const span=time-t0;
    const heroAt=tau=>{const f=span>0?Phaser.Math.Clamp((tau-t0)/span,0,1):1;return {x:lerp(prev.hero.x,hero.x,f),foot:lerp(prev.hero.foot,hero.foot,f)}};
    const tRel=bm.startedAt+st.release;
    if(!bm.released&&tEnd>=tRel){
      /* 從實際握點出手；起點、目標都限制在柵欄／橋中線同側；飛行高度從握點降到身體高度 */
      bm.released=true;
      const h=heroAt(tRel),hand=this.boomHand(bm,st.release,h),flightY=h.foot-60;
      bm.stop=this.attackBarrier(h.x,flightY,bm.face,40)??(bm.face>0?WORLD_W:0); /* 沒有柵欄時以世界邊界為限，扳手不飛出畫面 */
      let tx=h.x+bm.face*(st.reach-R);
      if(bm.stop!==undefined)tx=bm.face>0?Math.min(tx,bm.stop-R):Math.max(tx,bm.stop+R);
      let sx=hand.x;
      if(bm.stop!==undefined)sx=bm.face>0?Math.min(sx,bm.stop-R):Math.max(sx,bm.stop+R);
      if((tx-sx)*bm.face<0)tx=sx;
      bm.start={x:sx,y:hand.y};bm.target={x:tx,y:flightY};
      /* 判定從身體前方掃到手上：手伸得再遠，貼身的怪也打得到（不隨圖的大小變）。跟起點、目標一樣不可以越過牆 */
      const nx=h.x+bm.face*Math.min(R,Math.abs(sx-h.x));
      bm.near={x:bm.face>0?Math.min(nx,bm.stop-R):Math.max(nx,bm.stop+R),y:flightY};
    }
    if(bm.released){
      /* 依去程、折返、回程與接住分段補掃：每 8ms 取一點，並含各階段邊界 */
      const taus=new Set(),from=Math.max(t0,tRel);
      for(const k of [0,st.arrive,st.turn,st.catch].map(v=>bm.startedAt+(v===0?st.release:v)))if(k>=from&&k<=tEnd)taus.add(k);
      taus.add(from);taus.add(tEnd);
      const n=Math.max(1,Math.ceil((tEnd-from)/8));
      for(let i=1;i<n;i++)taus.add(from+(tEnd-from)*i/n);
      const list=[...taus].sort((a,c)=>a-c),pts=list.map(tau=>({tau,pos:this.boomPos(bm,tau,heroAt)}));
      for(const part of [bm.out,bm.back]){
        const seg=pts.filter(q=>part===bm.back?q.tau-bm.startedAt>st.turn:q.tau-bm.startedAt<=st.turn);
        if(!seg.length)continue;
        if(part===bm.out&&bm.near){seg.unshift({tau:seg[0].tau,pos:bm.near});bm.near=null}
        this.hitAttackTargets(part,target=>[0,...(this.arm.fx==="twin"?[1]:[])].some(lane=>{
          const rect=bodies.get(target);
          if(!rect)return false;
          const past=prev.bodies.get(target)||rect;
          for(let i=0;i<seg.length;i++){
            const f=span>0?Phaser.Math.Clamp((seg[i].tau-t0)/span,0,1):1;
            const box={left:lerp(past.left,rect.left,f),right:lerp(past.right,rect.right,f),top:lerp(past.top,rect.top,f),bottom:lerp(past.bottom,rect.bottom,f)};
            const at=q=>lane?{x:q.pos.x,y:q.pos.y-this.boomArc(bm,q.tau)}:q.pos;
            const a=at(seg[i?i-1:0]),c=at(seg[i]),m=Math.max(1,Math.ceil(Math.hypot(c.x-a.x,c.y-a.y)/10));
            for(let k=0;k<=m;k++){
              const x=lerp(a.x,c.x,k/m),y=lerp(a.y,c.y,k/m);
              const px=Phaser.Math.Clamp(x,box.left,box.right),py=Phaser.Math.Clamp(y,box.top,box.bottom);
              if((px-x)**2+(py-y)**2<=R*R){this.meleeContact={x:px,y:py};return true}
            }
          }
          return false;
        }));
      }
      bm.pos=pts.at(-1).pos;
      bm.spin=(tEnd-tRel)*Math.PI*2*3/1000; /* 1080°/s */
    }
    bm.sample={time,hero,bodies};
    if(time>=bm.startedAt+st.catch){
      const hand=this.boomHand(bm,st.catch,hero);
      if(!this.fxReduced)this.fxBurst(hand.x,hand.y,{n:4,dir:-Math.PI/2,spread:2.4,speed:[60,160],grav:300,colors:[0xffe3a3,0xdce4e8],ttl:[100,160],shrink:1});
      this.clearBoomerang();
      return;
    }
    if(bm.released)this.drawBoomerang(bm,time);
  }
  drawBoomerang(bm,time){
    const g=bm.fx??=this.add.graphics().setDepth(12);
    g.clear();
    const {x,y}=bm.pos,a=bm.spin,c=Math.cos(a),s=Math.sin(a);
    const real=!!this.weaponKey;
    const half=real?31:30;
    const lanes=this.arm.fx==="twin"?[[y,a],[y-this.boomArc(bm,Math.min(time,bm.startedAt+bm.st.catch)),-a]]:[[y,a]];
    if(this.arm.fx==="chain"){ /* 鎖鏈：手到扳手之間一節一節的鍊環 */
      const h=this.boomHand(bm,time-bm.startedAt,bm.sample.hero),d=Math.hypot(x-h.x,y-h.y),n=Math.floor(d/13),r=Math.atan2(y-h.y,x-h.x);
      for(let i=1;i<n;i++){const t=i/n,px=h.x+(x-h.x)*t,py=h.y+(y-h.y)*t+Math.sin(Math.PI*t)*10,w=i%2?6:2.4;
        g.lineStyle(2.4,i%2?this.tone(1):this.tone(0),1).strokePoints(Array.from({length:9},(_,k)=>{const q=k*Math.PI/4,u=Math.cos(q)*7,v=Math.sin(q)*w*.6;return {x:px+u*Math.cos(r)-v*Math.sin(r),y:py+u*Math.sin(r)+v*Math.cos(r)}}),false)}
    }
    if(!this.fxReduced)for(const [y,a] of lanes){
      /* 兩道短弧殘影，跟著兩端開口、各約 60°，由濃到淡 */
      for(const end of [0,Math.PI]){
        for(let k=0;k<6;k++){
          const a0=a+end-k*Math.PI/18,a1=a+end-(k+1)*Math.PI/18;
          g.lineStyle(3,this.tone(1,0xb8c2c8),.35*(1-k/6)).lineBetween(x+Math.cos(a0)*half,y+Math.sin(a0)*half,x+Math.cos(a1)*half,y+Math.sin(a1)*half);
        }
      }
    }
    if(real){
      const sp=bm.img??=this.add.image(x,y,this.weaponKey).setDepth(12.5).setScale(WEAPON_SCALE);
      this.tumbleWeapon(sp,a).setPosition(x,y).setRotation(a);
      if(lanes[1])(bm.twin??=this.add.image(x,y,this.weaponKey).setDepth(12.4).setScale(WEAPON_SCALE)).setPosition(x,lanes[1][0]).setRotation(lanes[1][1]),this.tumbleWeapon(bm.twin,lanes[1][1]);
      return;
    }
    const P=pts=>pts.map(([px,py])=>({x:x+px*c-py*s,y:y+px*s+py*c}));
    g.fillStyle(0x9aa4aa,1).fillPoints(P([[-26,-4],[10,-4],[10,4],[-26,4]]),true);
    g.fillStyle(0xdce4e8,1).fillPoints(P([[8,-10],[26,-10],[26,-4],[17,-4],[17,4],[26,4],[26,10],[8,10]]),true);
    g.lineStyle(1.5,0x3a4046,.9).strokePoints(P([[8,-10],[26,-10],[26,-4],[17,-4],[17,4],[26,4],[26,10],[8,10]]),true);
  }
  updateAttacks(time){
    if(!this.attacks.length)return;
    const previous=this.attackSample,bodies=new Map();
    const hero={x:this.hero.body.center.x,y:this.hero.body.center.y,
      foot:this.hero.y-this.actionLift,tilt:this.heroTilt()};
    for(const target of this.foes()){
      if(!target?.body?.enable||target.getData("dead"))continue;
      bodies.set(target,hurtBox(target));
    }
    for(const cd of this.candles){
      if(!cd.active||!cd.getData("on"))continue;
      const halfWidth=cd.displayWidth*.24,halfHeight=cd.displayHeight*.5;
      bodies.set(cd,{left:cd.x-halfWidth,right:cd.x+halfWidth,top:cd.y-halfHeight,bottom:cd.y+halfHeight});
    }
    this.quest?.hitBoxes?.(bodies);
    this.attacks=this.attacks.filter(hit=>{
      if(hit.melee)return this.updateMelee(hit,time,hero,bodies,previous);
      if(time<hit.hitStart){
        return true;
      }
      if(hit.profile&&(!previous||previous.time<hit.hitEnd)){
        /* 掉幀時補掃上一幀到本幀的路徑，起訖都裁在出手窗內。 */
        const sampleStart=previous?.time??hit.startedAt;
        const fromTime=Math.max(hit.hitStart,sampleStart),toTime=Math.min(time,hit.hitEnd);
        const span=time-sampleStart;
        const fromFraction=span>0?(fromTime-sampleStart)/span:1;
        const toFraction=span>0?(toTime-sampleStart)/span:1;
        if(!hit.launched){
          /* 前搖期間仍可走跳，主特效以武器實際出手時的位置發出。 */
          const start=previous?.hero||{x:hit.originX,y:hit.originY,foot:hit.launchFoot,tilt:0};
          const lerp=Phaser.Math.Linear;
          hit.originX=lerp(start.x,hero.x,fromFraction);
          hit.originY=lerp(start.y,hero.y,fromFraction);
          if(hit.projectile&&hit.motion){
            const frame=this.motionFrameAt(hit.motion,hit.hitStart-hit.startedAt);
            const foot=lerp(start.foot,hero.foot,fromFraction),tilt=lerp(start.tilt,hero.tilt,fromFraction);
            const squash=hit.motion.isAir?0:Math.max(0,(this.landSquashUntil-hit.hitStart)/110)*.025;
            const tip=this.motionTip(hit.motion,frame,hit.originX,foot,hit.face,tilt,"tip",squash);
            if(tip){
              hit.baseStart=hit.profile.start;
              hit.baseLift=hit.profile.lift;
              hit.profile={...hit.profile,start:(tip.x-hit.originX)*hit.face};
              hit.tipLift=hit.originY-tip.y;
            }
            /* 障礙物仍從角色一側查起，杖尖即使伸過牆面，法球也會貼著近側截止。 */
          }
          hit.launched=true;
          if(hit.projectile){
            playSfx("cast",{stage:hit.stage});
            const at=weaponAttackShape(hit,hit.hitStart);
            if(this.textures.exists("fx-magic-hit"))this.fxOneShot("fx-magic-hit"+(this.magicSkin||""),at.x,at.y,{display:[52,60,88][hit.stage],depth:12.4,life:110,alpha:.75});
          }
        }
        this.setAttackBarrier(hit);
        if(hit.profile.kind==="star"&&!hit.boomed){hit.boomed=true;this.starLand(hit)} /* 光、聲、震動、停格都在結算傷害的同一幀 */
        const steer=hit.projectile?shape=>this.steerOrb(hit,shape):shape=>shape;
        /* 本幀要檢查的高位路徑 [起, 訖, 起比例, 訖比例]；同幀到牆時在 clip 切開，避免把「飛到牆邊再停住」誤拉成整幀等速。 */
        const {start,rx}=hit.profile,travel=hit.range-rx-start;
        const clip=hit.stopX!==undefined&&travel>0
          ?hit.hitStart+(hit.hitEnd-hit.hitStart)*(((hit.stopX-hit.originX)*hit.face-rx-start)/travel):NaN;
        const clipFraction=span>0?(clip-sampleStart)/span:1;
        /* 卡頓時一幀會飛很遠：切成每段最多 24 px 逐段追蹤，才不會跨過近處的目標。 */
        const cuts=[[fromTime,fromFraction]],leg=(t,f)=>{
          const [t0,f0]=cuts.at(-1),n=hit.projectile?Math.max(1,Math.ceil(Math.abs(weaponAttackShape(hit,t).x-weaponAttackShape(hit,t0).x)/24)):1;
          for(let i=1;i<=n;i++)cuts.push([t0+(t-t0)*i/n,f0+(f-f0)*i/n]);
        };
        if(clip>fromTime&&clip<toTime)leg(clip,clipFraction);
        leg(toTime,toFraction);
        const path=cuts.map(([t,f])=>[steer(weaponAttackShape(hit,t)),f]),to=path.at(-1)[0];
        const sweeps=path.slice(1).map(([b,fb],i)=>[path[i][0],b,path[i][1],fb]);
        let close=null;
        if(!hit.closeChecked&&hit.baseStart!==undefined){
          hit.closeChecked=true; /* 杖尖到角色之間的貼身補掃，只做一次 */
          const {rx}=hit.profile,clamp=x=>hit.stopX===undefined?x:hit.face>0?Math.min(x,hit.stopX-rx):Math.max(x,hit.stopX+rx);
          close=weaponAttackShape(hit,hit.hitStart);
          sweeps.push([{...close,x:clamp(hit.originX+hit.face*hit.baseStart)},close,fromFraction,fromFraction]);
        }
        /* 低位補掃：飛行中只用來點燭台；敵人與飛彈只在貼身那一段補掃，不會被看不見的低線隔空打到。 */
        const lows=hit.tipLift===undefined?[]:sweeps.map(([a,b,fa,fb])=>
          [weaponAttackLowShape(hit,a),weaponAttackLowShape(hit,b),fa,fb]),nearLows=close?lows.slice(-1):[];
        if(time<=hit.hitEnd)this.fxAttack(hit,to);
        const reaches=target=>{
          const bounds=bodies.get(target);
          if(!bounds)return false;
          const past=previous?.bodies.get(target)||bounds;
          if(hit.stopX!==undefined){
            // A body touching the near face can be hit. A body entirely behind it cannot.
            const edge=hit.face>0?"left":"right";
            if((bounds[edge]-hit.stopX)*hit.face>=0&&(past[edge]-hit.stopX)*hit.face>=0)return false;
          }
          const touching=([a,b,fa,fb])=>weaponAttackTouches(a,b,bounds,past,fa,fb);
          if(sweeps.some(touching))return true;
          return (target.body?nearLows:lows).some(touching);
        };
        if(hit.projectile){if(this.detonateOrb(hit,to,reaches,bodies))return false}
        else this.hitAttackTargets(hit,reaches);
      }else if(!hit.profile&&time<=hit.hitEnd){
        /* 變身攻擊沿用原本撲擊／放射範圍。 */
        this.hitAttackTargets(hit,target=>{
          const candle=!target.body,dx=target.x-hit.originX;
          const range=candle?Math.max(84,hit.range*.58):hit.range;
          const dy=Math.abs((candle?target.y:target.body.center.y)-hit.originY);
          return (Math.abs(dx)<42||(Math.abs(dx)<range&&Math.sign(dx)===hit.face))&&
            (target===this.boss?dy<140:dy<=(candle?110:98));
        });
      }
      if(time<=hit.hitEnd)return true;
      if(hit.projectile&&hit.fx&&!this.fxReduced) /* 飛到射程盡頭：散成光屑 */
        this.fxBurst(hit.fly.x,hit.fly.y,{n:7,dir:hit.face>0?0:Math.PI,spread:2.6,speed:[20,110],grav:20,colors:[this.tone(1,0xd9b0ff),this.tone(0,0x9a5cff),0xffe9c2],ttl:[180,380]});
      hit.fx?.destroy();
      return false;
    });
    this.attackSample=this.attacks.length?{time,hero,bodies}:null;
    this.heroPath.length=0;
  }
  /* v59 法球打到第一個敵人就炸開，波及範圍內的其他敵人；燭台與信使的信件擋不住它。回傳是否已引爆。 */
  detonateOrb(hit,shape,reaches,bodies){
    const {face}=hit,edge=face>0?"left":"right";
    let first=null;
    for(const m of this.foes()){
      const box=bodies.get(m);
      if(!box||m.isBossLetter||!m.body.enable||!reaches(m))continue;
      if(!first||(box[edge]-first.box[edge])*face<0)first={m,box};
    }
    if(!first){this.hitAttackTargets(hit,reaches);return false}
    if(this.arm.fx==="pierce")return this.pierceOrb(hit,reaches,bodies);
    const {box}=first,w=box.right-box.left,radius=this.weapon().stages[hit.stage].blast;
    /* 爆點在目標靠近法師的那一側、身體裡面一點；貼身時不跑到法師背後 */
    let x=box[edge]+face*Math.min(30,w*.45);
    if((x-hit.originX)*face<10)x=hit.originX+face*10;
    if(hit.stopX!==undefined)x=face>0?Math.min(x,hit.stopX-2):Math.max(x,hit.stopX+2);
    const y=this.orbAimY(shape.y,box),from=hit.orbPath?.[1]||{x:hit.originX+face*hit.profile.start,y:shape.y};
    const inBlast=target=>{
      const b=bodies.get(target);if(!b||target.isBossLetter)return false;
      if(hit.stopX!==undefined&&(b[edge]-hit.stopX)*face>=0)return false;
      const dx=Math.max(b.left-x,0,x-b.right),dy=Math.max(b.top-y,0,y-b.bottom),ahead=((b.left+b.right)/2-x)*face>-w/2;
      return radius>0&&ahead&&Math.hypot(dx,dy*1.25)<=radius;
    };
    this.fxMagicHit(x,y,face,hit.stage,(x-from.x)*face>0?from:null,this.weapon().stages[hit.stage].wide);
    if(hit.stage===2&&first.m!==this.boss&&!first.m.getData("fly"))this.fxDust(x,box.bottom+2,1.6,.6); /* 塵土揚在怪物腳下 */
    this.magicBlast=hit;hit.direct=first.m;
    try{this.hitAttackTargets(hit,t=>t===first.m||inBlast(t)||(t.isBossLetter||!t.body)&&reaches(t))}
    finally{this.magicBlast=null}
    hit.fx?.destroy();
    return true;
  }
  /* 貫星雷棱杖：不爆炸，由近到遠一隻一隻貫穿，每多穿一隻更痛 */
  pierceOrb(hit,reaches,bodies){
    const {face}=hit,base=hit.baseMul??=hit.dmgMul*.8,edge=face>0?"left":"right";
    const line=this.foes().filter(m=>bodies.has(m)&&!m.isBossLetter&&m.body.enable&&!hit.hitSet.has(m)&&reaches(m)).sort((a,b)=>(bodies.get(a)[edge]-bodies.get(b)[edge])*face);
    this.magicBlast=hit;
    try{for(const m of line){
      const b=bodies.get(m);hit.dmgMul=base*(1+.1*(this.arm.tune?.k||1)*(hit.pierced||0));hit.pierced=(hit.pierced||0)+1;
      this.fxMagicHit((b.left+b.right)/2,this.orbAimY(hit.fly.y,b),face,hit.stage===2?1:0,null);
      this.hitAttackTargets(hit,t=>t===m);
    }}finally{this.magicBlast=null}
    this.hitAttackTargets(hit,t=>(t.isBossLetter||!t.body)&&reaches(t));
    return false;
  }
  hitAttackTargets(hit,touches){
    const st=this.cfg.stats,G=this.gear,arm=this.armStrike(hit),landed=[],critOf=t=>!!arm.boost||Math.random()<critRate(st.crit+G.crit+arm.crit+(arm.fx==="frost"&&this.chilled(t)?.15*(this.arm.tune?.k||1):0),hit.stage===2&&!hit.spell),
      critMul=(st.critMul||2)+G.critMul,low=this.hp<this.maxhp*.4,up=!this.hero.body.blocked.down&&!this.hero.body.touching.down,
      power=(G.atk+Talents.atk(this,hit))*this.lvMul*(hit.spell?G.magic*Talents.ultMul(this):1)*(hit.spell?1:1+(low?G.rage:0)+(up?G.air:0)); /* 低血與跳擊相加，不連乘；魔法不吃（攻城師、架構師的大絕在 Talents.ultMul 另外補低血那份） */
    this.breaking=!!hit.spell||hit.stage===2; /* 重擊與魔法打得斷菁英怪的招式 */
    this.blinkStrike=!!hit.blink; /* 瞬殺的斬弧自己演，不疊通用星爆與光環 */
    this.gearShield=Math.max(G.shield,hit.spell?G.capMagic??G.magic:1); /* 取較大的一個，不連乘：Boss 護盾不會兩下就破 */
    for(const target of this.foes()){
      if(!target?.body?.enable||hit.hitSet.has(target)||!touches(target))continue;
      hit.hitSet.add(target);
      if(target.eliteBolt){this.breakEliteBolt(target);continue}
      if(target.isBossLetter){this.bossFight.breakLetter(target);continue}
      if(this.quest?.receiveHit&&(target===this.boss||target===this.quest.weakTarget)){
        this.quest.receiveHit(hit,target,hit.face,hit.impact);continue;
      }
      let crit,dmg;
      if(hit.shared){
        /* 回力鏢去程與回程共用同一次暴擊／傷害骰：去程拿一半、回程拿其餘。 */
        let roll=hit.shared.get(target);
        if(!roll){
          const c=critOf(target);
          roll={crit:c,total:Math.max(2,Math.round(st.atk*power*arm.mul*hit.dmgMul*(c?critMul:1)*(.8+Math.random()*.5)))};
          hit.shared.set(target,roll);
        }
        crit=roll.crit;
        const first=Math.max(1,Math.floor(roll.total/2));
        dmg=hit.part===0?first:Math.max(1,roll.total-first);
      }else{
        crit=critOf(target);
        dmg=Math.max(1,Math.round(st.atk*power*arm.mul*hit.dmgMul*(hit.direct&&target!==hit.direct?this.weapon().splash||1:1)*(crit?critMul:1)*(.8+Math.random()*.5)));
      }
      if(this.time.now<(this.knowledgeBuffUntil||0))dmg=Math.max(1,Math.round(dmg*1.25));
      const kd=hit.quake?(Math.sign(target.x-hit.originX)||hit.face):hit.face;
      const impact=hit.impact||(hit.quake?"quake":null);
      this.meleeStage=hit.stage;landed.push(target);
      if(target===this.boss)this.damageBoss(dmg,kd,crit,impact);
      else this.damageMob(target,dmg,kd,crit,hit.stage,hit.knock,impact,hit);
      if(hit.quake&&target!==this.boss&&target.body.enable){
        target.setVelocityY(-310);
        if(!target.body.allowGravity||this.quakeAir.has(target)){
          target.body.setGravityY(550).setAllowGravity(true);
          this.quakeAir.set(target,.350);
        }
      }
    }
    this.gearShield=1;this.hitCap=null;this.breaking=false;this.blinkStrike=false;
    if(landed.length&&arm.fx)this.armEffect(hit,landed,arm);
    this.quest?.strike?.(hit,touches);
    this.candles.forEach(cd=>{
      if(!cd.active||!cd.getData("on")||hit.hitSet.has(cd)||!touches(cd))return;
      hit.hitSet.add(cd);
      if(cd.getData("prop")){this.fxSpark(cd.x,cd.y-60,1);playSfx("hit",{light:true});this.quest?.look(cd.getData("prop"));return} /* 探索關卡：敲一下就會動 */
      cd.setData("on",false);
      playSfx("hit",{light:true});
      const meleeImpact=hit.impact==="hammer"||hit.impact==="wrench"||hit.impact==="throw"||hit.impact==="throwBack";
      if(meleeImpact)this.fxMeleeHit(hit.impact==="hammer"?"hammer":"wrench",cd.x,cd.y-24,hit.face,hit.stage||0);
      else if(!hit.quake)this.fxSpark(cd.x,cd.y-24,1.05);
      if(!meleeImpact&&!hit.quake)this.fxBurst(cd.x,cd.y-22,{n:12,speed:[50,240],grav:340,tex:"fx-ember",
        frames:[0,1,2,3],colors:[0xffd76a,0xc9a227,0x69d98a],ttl:[300,300],alpha:.65,shrink:.5});
      this.fxBurst(cd.x,cd.y-10,{n:7,speed:[40,150],grav:420,frames:[2,5],
        colors:[0xffd76a,0x69d98a,0x2e8a5a],ttl:[300,300],alpha:.6});
      this.tweens.add({targets:cd,alpha:0,y:cd.y+14,duration:300,
        onComplete:()=>cd.destroy()});
      const heart=this.heartsGroup.create(cd.x,cd.y-46,"heart",0).setDepth(9);
      this.hdFit(heart,38);this.fxHeartFlash(cd.x,cd.y-52);
      heart.body.setSize(30,30);
      heart.setVelocity(Phaser.Math.Between(-40,40),-190);heart.setBounce(.45);
      this.tweens.add({targets:heart,scaleX:heart.scaleX*1.18,scaleY:heart.scaleY*1.18,
        duration:320,yoyo:true,repeat:-1});
    });
  }
  /* 命中聲跟著打人的東西走：狼爪、鐵鎚、扳手、法術 */
  hitSource(impact){
    if(this.form!=="人")return this.form==="霧"?"magic":"claw";
    if(impact==="hammer"||impact==="quake")return "hammer";
    if(impact)return "wrench";
    return {builder:"hammer",mechanic:"wrench",appraiser:"magic"}[this.cfg.jobKey];
  }
  damageMob(m,dmg,face,crit,stage,knock=190,impact,hit){
    if(!m.body?.enable||m.getData("dead")||m.getData("untouchable"))return;
    const foe=(this.stoneFoeHit?.(m,face,hit)??1)*(this.moreFoeHit?.(m,face,hit)??1),blocked=foe<1,weak=blocked?null:this.weakFoeHit(m,hit,impact),mul=weak||!blocked&&this.weakUlt(m,hit,impact)?foe*WEAK_MUL:foe; /* v97 弱點（weakness.js） */
    if(mul!==1)dmg=Math.max(1,Math.round(dmg*mul));
    m.setData("hp",m.getData("hp")-dmg);
    m.setData("hpUntil",this.time.now+3000);
    const killed=m.getData("hp")<=0;
    const melee=impact==="hammer"||impact==="wrench"||impact==="throw"||impact==="throwBack";
    if(melee){
      const c=this.meleeContact;
      this.fxMeleeHit(impact==="hammer"?"hammer":"wrench",c?c.x:m.x-face*20,c?c.y:m.body.center.y,face,this.meleeStage||0);
    }else if(this.magicBlast){
      if(crit)this.fxRing(m.x,m.body.center.y,0xffd98a,1.3); /* 爆光由 fxMagicHit 畫在接觸點 */
    }else if(!impact&&!this.blinkStrike){
      const builderHit=this.cfg.jobKey==="builder",spell=this.hitSource(impact)==="magic";
      this.fxSpark(m.x-face*20,m.y-38,(crit?1.2:1)*(builderHit?1.12:1),builderHit?0xffc93c:spell?0xc79bff:undefined,builderHit?.55:undefined);
      this.fxBurst(m.x,m.y-24,{n:crit?14:8,dir:face>0?-.35:Math.PI+.35,
        spread:1.5,speed:[80,crit?330:250],grav:420,ttl:[300,300],alpha:.62,
        colors:builderHit?[0xffd76a,0xc9a227,0x69d98a,0x2e8a5a]:undefined});
      if(crit)this.fxRing(m.x,m.y-14,0xffb84d,1.15);
    }
    if(blocked){
      this.fxSpark(m.x-face*22,m.body.center.y,.8,0xffdf9c,.5);
      this.fxHitstop(FxUtil.hitstopMs(false,false,false));
      playSfx("hit",{guard:true,light:true});
    }else if(impact==="proc");
    else if(melee||this.magicBlast)this.meleeFeel(impact,this.meleeStage||0,killed,crit);
    else if(impact!=="quake"){
      this.fxHitstop(FxUtil.hitstopMs(crit,killed,false));
      this.fxShake(killed?150:100,killed?.0034:crit?.003:.0022);
    }
    const word=weak?this.weakShow(m,weak):"";
    this.floatText(m.x,m.y-96,(crit?"暴擊 ":"")+word+dmg+(crit?"!":""),
      crit?"#ffb84d":word?"#ffc46b":impact==="proc"?"#bfe8ff":"#ffe27a",crit?36:impact==="proc"?19:24);
    if(!blocked){
      if(impact==="proc"){if(killed)playSfx("hit",{light:true})}
      else{
        this.hurtFlash(m,this.magicBlast?170:120,null,this.hitSource(impact)==="magic");
        playSfx("hit",{crit,killed,src:this.hitSource(impact),stage:this.meleeStage||0});
      }
    }
    if(typeof SfxWorld!=="undefined"&&(killed||!blocked&&impact!=="proc"))SfxWorld.foe(m.getData("kind"),killed,this.time.now); /* 打到誰聽得出來：接在命中聲後面 */
    if(killed){
      m.setData("dead",true);this.kills++;this.lastMobDownAt=this.time.now;m.recoil?.stop();
      if(typeof CASTLE!=="undefined"&&CASTLE.on&&typeof Castle!=="undefined"&&this.quest?.key&&m.getData("spawnIdx")!==undefined)Castle.markMobKilled(this.quest.key,m.getData("spawnIdx"));
      m.setVelocityX(0);if(m.body)m.body.enable=false;
      m.clearTint();this.fxDissolve(m.x,m.y-12,false);this.fxSoul(m.x,m.y-20);
      m.getData("hpBg")?.destroy();m.getData("hpFill")?.destroy();m.getData("warnTxt")?.destroy();
      m.setData({hpBg:null,hpFill:null,warnTxt:null});
      m.play(m.getData("pre")+"-die",true);
      const stone=typeof STONE_FOES!=="undefined"&&STONE_FOES[m.getData("kind")]||m.more;
      this.moreFoeDied?.(m);
      this.tweens.add({targets:m,alpha:0,...(stone?{}:{angle:face*24,y:m.y+10}),duration:700,ease:"Quad.In"});
      this.time.delayedCall(750,()=>{if(m.active){m.getData("shadow").destroy();m.destroy()}});
      if(m.elite){this.endEliteAct(m);this.dropEliteLook(m)}
      if(!m.getData("practice")&&!m.getData("noReward")){
        this.killReward(m);
        this.dropLoot(m.x,m.y,{kind:m.getData("kind"),elite:!!m.elite}); /* 菁英怪依 LOOT.elite 機率掉寶 */
        if(this.mode==="explore"&&!m.elite&&!m.getData("noRespawn"))this.respawns.push({kind:m.getData("kind"),home:m.getData("home"),opt:m.getData("opt"),at:this.time.now+LOOT.respawn});
      }
      this.drawHud();
    }else if(blocked){return}
    else if(m.elite&&impact!=="proc"&&!this.breaking&&stage!==2&&(m.elite.armor||m.elite.act&&m.elite.act.stage!=="rest")){
      this.fxSpark(m.x-face*24,m.body.center.y,.7,0xffe2a0,.5); /* 撐住了：照樣扣血，但打不退、打不斷 */
    }else if(impact!=="proc"&&!this.foeFlinch(m,face,hit)){
      this.fxSpark(m.x-face*24,m.body.center.y,.6,0xffe2a0,.45); /* v95 連續被打斷幾次後會硬撐一招：照樣扣血，但打不退（flinch.js） */
    }else if(impact!=="proc"){
      if(m.elite)this.breakElite(m);
      const orb=this.cfg.jobKey==="appraiser"&&!hit?.spell&&this.mobTune?.(m),kb=orb?orb.orbKnock:1; /* v94 房裡小怪不會被法球一路推著走 */
      m.play(m.getData("pre")+"-hurt",true);if(m.more)m.more.shown=null;
      m.setData("lockUntil",this.time.now+(m.flinch?.now===this.time.now?FLINCH.stun:orb?orb.orbStun:200));
      if(this.magicBlast&&!this.fxReduced){ /* 被炸得往後仰，再站回來 */
        m.recoil?.stop();m.lean=face*[9,11,18][stage]; /* 角度每幀由敵人更新處重設，後仰量另外記 */
        m.recoil=this.tweens.add({targets:m,lean:0,duration:[210,230,320][stage],ease:"Back.Out"});
      }
      m.setPosition(m.x+face*(this.cfg.jobKey==="builder"||this.magicBlast?16:8*kb),m.y);m.body.setDragX(950);m.setVelocityX(face*knock*kb); /* v31 不用body.reset免漂移 */
      this.time.delayedCall(230,()=>{if(m.active&&m.body)m.body.setDragX(0)});
    }
  }
  damageBoss(dmg,face,crit,impact){
    if(this.bossFight){this.bossFight.hitShield(dmg,face,crit,impact);return}
    if(this.quest?.receiveHit){this.quest.receiveHit(null,this.boss,face,impact);return}
    if(!this.boss?.body.enable||this.boss.getData("dead"))return;
    if(this.quest&&(!this.quest.fighting||this.quest.shield)){if(impact!=="proc")this.fxSpark(this.boss.x-face*40,this.boss.body.center.y,.8,0xffe2a0,.6);return} /* 咆哮時打不動 */
    this.boss.setData("hp",this.boss.getData("hp")-dmg);
    const killed=this.boss.getData("hp")<=0;
    const melee=impact==="hammer"||impact==="wrench"||impact==="throw"||impact==="throwBack";
    if(melee){
      const c=this.meleeContact;
      this.fxMeleeHit(impact==="hammer"?"hammer":"wrench",c?c.x:this.boss.x-face*30,c?c.y:this.boss.body.center.y,face,this.meleeStage||0);
    }else if(this.magicBlast){
      this.fxRing(this.boss.x,this.boss.y-8,crit?0xffd98a:0xc9a0ff,crit?1.6:1.25);
    }else if(!impact&&!this.blinkStrike){
      this.fxSpark(this.boss.x-face*34,this.boss.y-34,crit?1.7:1.3);
      this.fxBurst(this.boss.x,this.boss.y-8,{n:crit?22:13,
        dir:face>0?-.3:Math.PI+.3,spread:1.8,speed:[100,420],grav:430,
        colors:[0xf3d27a,0xfff4d6,0xc9a0ff,0xe5484d]});
      this.fxRing(this.boss.x,this.boss.y-8,crit?0xffb84d:0xc9a0ff,crit?1.6:1.25);
    }
    if(impact==="proc");
    else if(melee||this.magicBlast)this.meleeFeel(impact,this.meleeStage||0,killed,crit);
    else if(impact!=="quake"){
      this.fxHitstop(FxUtil.hitstopMs(crit,killed,true));
      this.fxShake(killed?260:120,killed?.004:.003);
    }
    this.floatText(this.boss.x,this.boss.y-110,(crit?"暴擊 ":"")+dmg+(crit?"!":""),
      crit?"#ffb84d":"#ffe27a",crit?38:impact==="proc"?20:26);
    if(impact!=="proc"||killed){
      this.hurtFlash(this.boss,120,null,this.hitSource(impact)==="magic");playSfx("hit",{crit,killed,src:this.hitSource(impact),stage:this.meleeStage||0});
      if(typeof SfxWorld!=="undefined")SfxWorld.foe(this.quest?this.quest.data?.boss?.pose:"messenger",killed,this.time.now,true)}
    if(this.quest){this.quest.struck();if(killed)this.quest.won();return}
    if(killed){
      this.boss.setData("dead",true);this.boss.body.enable=false;this.bossDown=true;this.kills++;
      this.boss.clearTint();this.fxDissolve(this.boss.x,this.boss.y,true);
      this.fxPillar(this.boss.x,1.7);this.boss.play("boss-die",true);
      this.tweens.killTweensOf(this.boss);
      setMsg("迷途信使被擊退了！（正式封印還是要靠全班問答喔）");
      this.time.delayedCall(1100,()=>this.boss.active&&this.boss.setAlpha(.35));
      this.dropLoot(this.boss.x,this.boss.y,{kind:"boss"}); /* 獎勵戰守衛必掉稀有以上 */
      this.earnXp(HERO_LEVEL.guard,this.boss.x,this.boss.y-150);
      this.drawHud();
    }else if(impact!=="proc"){
      if(impact!=="quake"&&impact!=="throw"){
        this.boss.setPosition(this.boss.x+face*7,this.boss.y); /* v31 不用body.reset免漂移 */
        this.boss.body.setDragX(800);this.boss.setVelocityX(face*105);
        this.time.delayedCall(260,()=>{if(this.boss.active){this.boss.setVelocityX(0);this.boss.body.setDragX(0)}});
      }
      this.boss.play("boss-hurt",true);
      this.time.delayedCall(320,()=>{
        if(this.boss.active&&!this.boss.getData("dead"))this.boss.play("boss-idle",true)});
    }
  }
  /* v23 狼高速衝撞：速度夠快撞到怪造成衝撞傷害（依階），每怪有冷卻不連刷 */
  wolfRamCheck(time,fromX=this.hero.x){
    if(this.form!=="狼"||(this.autoForm&&!this.autoForm.rush)||(!this.autoForm&&Math.abs(this.hero.body.velocity.x)<320))return;
    this.meleeStage=0;
    // 一鍵位移由軌跡指定，物理速度為零。檢查這一幀實際走過的整段。
    const st=relicStats("wolf"),face=this.autoForm?.face||Math.sign(this.hero.body.velocity.x)||this.face;
    const ramDmg=time<(this.knowledgeBuffUntil||0)?Math.max(1,Math.round(st.ramDmg*1.25)):st.ramDmg;
    const distance=x=>Math.max(Math.min(fromX,this.hero.x)-x,x-Math.max(fromX,this.hero.x),0);
    const reach=m=>{const up=this.hero.body.center.y-m.body.center.y;return up<WOLF_REACH.up&&up>-WOLF_REACH.down};
    this.mobs.getChildren().forEach(m=>{
      if(!m.body.enable||time<(m.getData("ramUntil")||0))return;
      if(distance(m.x)<62&&reach(m)){
        m.setData("ramUntil",time+st.ramCd);
        this.fxBurst(m.x,m.body.center.y,{n:10,dir:face>0?0:Math.PI,spread:1.4,
          speed:[90,300],grav:300,colors:[0xaeb8dd,0xf3d27a]});
        this.damageMob(m,ramDmg,face,false,2);
        if(m.active&&m.body&&!m.getData("dead"))m.setVelocityX(face*st.ramKnock);
      }});
    if(this.boss?.body.enable&&
       time>=(this.boss.getData("ramUntil")||0)&&
       distance(this.boss.x)<78&&
       Math.abs(this.boss.body.center.y-this.hero.body.center.y)<110){
      this.boss.setData("ramUntil",time+st.ramCd);
      this.damageBoss(ramDmg,face,false);
    }
  }
  /* 急速狼衝無敵：小怪、咒卷、赤焰、Boss 突進都傷不到；急速撞到實物彈回的途中也算 */
  wolfSafe(){const af=this.autoForm;return af?.form==="狼"&&!!(af.rush||af.bounce?.safe)}
  hurtHero(dmg, fromX) {
    const now = this.time.now;
    if(this.ended||this.dead)return;
    if(this.wolfSafe()){
      if(!(now-this.wolfSafeAt<140)){this.wolfSafeAt=now;this.fxSpark(this.hero.x+this.face*34,this.hero.body.center.y,.8,0xbfd6ff,.5)}
      return;
    }
    if(this.quest&&!(this.quest.vulnerable??this.quest.fighting))return;
    if(this.bossFight&&this.bossFight.phase!=="break")return; /* 答題與演出期間零傷害 */
    if(this.dash?.hold==="guard"&&this.holdActive(now)){
      /* 按住格擋期間擋下所有傷害，沒有時間限制。 */
      if(this.dash.guardAt===undefined||now-this.dash.guardAt>140){
        playSfx("hit",{light:true,guard:true});
        this.fxSpark(this.hero.x+this.face*30,this.hero.body.center.y-8,.85,0xffd76a,.5);
        if(this.arm.fx==="counter")this.empowerUp("counter");
        Talents.blocked(this);
      }
      this.dash.guardAt=now;
      return;
    }
    if(now<this.invulnUntil){
      if(this.arm.fx==="phantom"&&this.dash&&!this.dash.hold)this.empowerUp("phantom"); /* 爆衝閃過攻擊 */
      return;
    }
    if(this.gear.dodge&&Math.random()<this.gear.dodge){
      this.invulnUntil=now+700;this.gearText("呱！","#ffe27a",160);this.fxDust(this.hero.x,this.hero.body.bottom+2,1.2,.7);playSfx("dash");return}
    if(this.gear.thorn){this.thornBack();if(this.ended||this.quest?.phase==="won"||this.bossFight?.locked)return} /* 反傷剛好打贏或破盾：算玩家贏，這一下不再扣血 */
    dmg=Math.max(1,Math.round(dmg*this.gear.taken*Talents.ward(this)*(this.arm.fx==="meteor"&&this.dash?.hold==="charge"?.7:1)));
    if(this.cast&&this.form==="人"&&this.hp>dmg){ /* v60 施放大絕中挨打照樣扣血，但招式不中斷、人不被打退 */
      this.invulnUntil=now+900;this.hp-=dmg;playSfx("hurt");
      this.fxSpark(this.hero.x,this.hero.body.center.y,.9);
      this.floatText(this.hero.x,this.hero.y-100,"-"+dmg,"#ff8a8a",26);
      this.hurtFlash(this.heroVisual,130,()=>{if(!this.dead&&this.form==="人")this.heroVisual.clearTint()});
      this.drawHud();
      return;
    }
    this.clearClassActions();
    this.invulnUntil = now + 900;
    if(this.form==="霧")dmg=Math.max(1,Math.round(dmg*relicStats("mist").takenMul)); /* 霧減傷依階，非無敵 */
    this.comboStage=-1;this.comboQueued=false;this.atkBufferUntil=0;this.clearAttacks();this.jumpPhase=null;
    this.jumpBufferUntil=0; /* 受擊後不自動補跳先前排隊的跳躍 */
    this.hp -= dmg; playSfx("hurt");
    /* 助跑中的狼衝挨打就中斷；彈回途中或在斷橋上方則繼續（急速無敵，走不到這裡） */
    const af=this.autoForm;
    if(af?.form==="狼"&&!af.bounce&&!this.overBridgeGap(this.hero.x))this.revertForm("hurt");
    this.fxRing(this.hero.x,this.hero.y-10,0xe5484d,1.1);
    this.fxSpark(this.hero.x,this.hero.y-18,1.05);
    this.fxBurst(this.hero.x,this.hero.y-14,{n:12,speed:[80,300],grav:420,
      colors:[0xe5484d,0xff9db0,0xfff4d6]});
    this.fxHitstop(55);this.fxShake(150,.006);
    this.floatText(this.hero.x, this.hero.y - 100, "-" + dmg, "#ff8a8a", 26); /* v15 跳字上移24 */
    this.hero.setVelocityX((this.hero.x < fromX ? -1 : 1) * 230);
    this.hero.setVelocityY(-240);
    if(this.form==="人"){
      this.atkPoseUntil=0;
      this.resetHeroLean();
      if(!this.playHeroAnim("hurt",1.15))this.restoreHeroIdle();
      this.hurtUntil=now+360;this.lockUntil=now+360;
      const token=(this.atkPoseToken=(this.atkPoseToken||0)+1);
      this.time.delayedCall(360,()=>{if(token===this.atkPoseToken)this.restoreHeroIdle()});
    }
    /* 受擊已取消攻擊姿勢還原排程 */
    const v=this.heroVisual;
    this.hurtFlash(v,130,()=>{
      if(this.dead)return;
      if(this.form==="蝙蝠")v.setTint(0xe2d4ff);
      else v.clearTint();
    });
    this.tweens.add({ targets:v, alpha:.35, duration:90, yoyo:true, repeat:4,
      onComplete:()=>v.active&&v.setAlpha(this.form==="霧"?.8:1) });
    this.drawHud();
    if (this.hp <= 0) this.die();
  }
  die() {
    if(this.quest?.phase==="won"){this.hp=Math.max(1,this.hp);return} /* 已經打贏就不會再倒下 */
    if(Talents.endure(this)||this.phoenix())return;
    if(typeof Carry!=="undefined")Carry.cancel(); /* 倒下：手上的東西回到原位 */
    HeroDown.clear(this);
    resetBattleInput();resetSceneKeys();this.clearAttacks();this.clearElites();this.clearMoreFoes?.();
    if(this.form!=="人")this.revertForm("death"); /* v23 死亡回人形 */
    this.dead = true; this.hp = 0; this.drawHud();
    this.wolfEcho?.spr.forEach(g=>g.setVisible(false));this.wolfEcho=null; /* 倒下後畫面不再更新，狼影不能定格 */
    this.updateDoorPrompt();$("skipPractice").hidden=true;
    this.fxSmoke(this.hero.x,this.hero.y+6,1.3);this.fxDissolve(this.hero.x,this.hero.y-10,false);
    this.fxShake(260,.008);
    playCue("hero-down");
    playSfx(SfxWorld.fallKey(),{rate:HERO_FALL.voice[this.cfg.jobKey]||1});
    const spot=this.mode!=="battle"&&typeof SaveLamp!=="undefined"?SaveLamp.spot():null; /* v94 有存檔點就回存檔點 */
    this.quest?.onDown();if(this.quest||this.bossFight||this.mode==="battle")musicSting("lose");
    if(!this.quest)setMsg(spot?"倒下了…回到存檔點。":this.bossFight?"倒下了…原地復活，已完成的進度保留。":"倒下了…讀檔重打，答錯不扣分，戰鬥也不扣分。",!!this.bossFight||!!spot);
    this.bossFight?.onHeroDown();
    this.hero.setVelocityX(0);
    this.heroVisual.clearTint().setTint(0xb8a88f); /* v15 倒下暖灰保留細節 */
    this.resetHeroLean();
    /* v94 有倒地圖：往後仰、著地換躺平；沒載到就照舊整張轉倒 */
    const lie=HeroDown.ready(this);
    HeroFall.start(this);
    if(lie)HeroDown.start(this);
    else{
      HeroDown.warm(this);
      this.tweens.add({targets:this,heroLean:Phaser.Math.DegToRad(this.face*82),duration:650});
      if(!this.bossFight&&!this.quest)this.tweens.add({targets:this.hero,y:GROUND_Y-26,duration:650});
    }
    const rise=()=>LoopGuard.must(() => {
      this.riseNow=null;Talents.refill();
      if(spot)SaveLamp.respawn(this,spot);
      else if(this.mode==="battle")this.finish("倒下讀檔重打");
      else if(this.bossFight){this.dead=false;this.hp=this.maxhp;this.heroVisual.clearTint();this.resetHeroLean();this.restoreHeroIdle();
        this.hero.setVelocity(0,0);this.syncHeroBody();this.invulnUntil=this.time.now+2000;this.drawHud();
        this.fxPillar(this.hero.x,.9);playCue("hero-revive");this.bossFight.onHeroRevive();}
      else if(this.quest){this.dead=false;this.hp=this.maxhp;this.heroVisual.clearTint();this.resetHeroLean();this.restoreHeroIdle();
        if(typeof Castle!=="undefined")Castle.resetPhoenix(this.quest.zoneId||this.quest.id);
        this.hero.setVelocity(0,0);this.syncHeroBody();this.drawHud();playCue("hero-revive");this.quest.lost();}
      else{this.dead=false;this.hp=this.maxhp;this.heroVisual.clearTint();this.resetHeroLean();this.restoreHeroIdle();
        this.hero.setPosition(120,GROUND_Y-60);this.hero.setVelocity(0,0);this.syncHeroBody();this.suppressLandUntil=this.time.now+500;this.drawHud();
        this.fxPillar(this.hero.x,.9);playCue("hero-revive");this.tutMsg();
        setMsg("在城門口讀檔重生，不扣分，繼續探索。",true);}
    });
    this.riseNow=rise; /* 倒下太久沒起來時的保險（loop-guard.js） */
    const up=lie?()=>HeroDown.whenLying(this,rise):rise; /* 半空倒下先落地躺好才起來 */
    if(this.mode==="battle"||typeof SaveLamp==="undefined")this.time.delayedCall(1600,up);
    else SaveLamp.fall(this,!!spot,up);
  }
  /* 所有信件（獎勵戰與 Boss 戰）都由這裡銷毀：旋轉用的循環 Tween 要一起收掉。 */
  destroyLetter(letter){this.tweens.killTweensOf(letter);letter.destroy()}
  /* v62 信使的飛彈：咒卷（裹紫焰的羊皮卷）與赤焰（貼地滑行的火）。缺圖時用手繪版。圖一律朝左。 */
  makeBolt(x,y,urgent,face){
    const key=urgent?"fx-boss-flame":"fx-boss-scroll";
    if(!this.textures.exists(key))boltFallback(this,key,urgent);
    const bolt=this.add.image(x,y,key).setDepth(11).setFlipX(face>0);
    const h=urgent?52:46,ox=urgent?.27:.3; /* 錨點在卷軸／火頭上，尾焰拖在後面不算判定 */
    bolt.setDisplaySize(h*bolt.width/bolt.height,h).setOrigin(face>0?1-ox:ox,urgent?.62:.5);
    return bolt;
  }
  /* 碰撞框以畫面像素指定，中心對準飛彈座標（與圖的大小、裁切無關）。 */
  boltBody(bolt,w,h){
    const kx=bolt.scaleX,ky=bolt.scaleY;
    bolt.body.setSize(w/kx,h/ky,false).setOffset(bolt.displayOriginX-w/kx/2,bolt.displayOriginY-h/ky/2);
  }
  bossThrow() {
    if (this.mode!=="battle" || this.ended || this.dead || !this.boss || this.boss.getData("dead")) return;
    if (Math.abs(this.boss.x - this.hero.x) > 560) return;
    this.boss.play("boss-attack", true);
    const side=this.hero.x>this.boss.x?1:-1;
    this.fxBurst(this.boss.x+side*36,this.boss.y,{n:10,dir:side>0?0:Math.PI,spread:2.4,
      speed:[30,120],grav:-60,colors:[0xe5484d,0xf3d27a,0xc9a0ff],ttl:[300,560],shrink:.6});
    this.fxRing(this.boss.x+side*36,this.boss.y,0x7a1f3d,.8);
    this.time.delayedCall(360, () => {
      if (this.ended || this.dead || !this.boss?.body.enable) return;
      this.boss.play("boss-idle", true);
      const face=this.hero.x>this.boss.x?1:-1,letter=this.makeBolt(this.boss.x+face*40,this.boss.y,false,face);
      this.physics.add.existing(letter);
      this.letters.add(letter); /* 群組 add 會把速度、重力設回預設，一定要先入群組再設定 */
      letter.body.setAllowGravity(false);
      this.boltBody(letter,30,24);
      const ang = Math.atan2(this.hero.y - letter.y, this.hero.x - letter.x);
      letter.body.setVelocity(Math.cos(ang) * 270, Math.sin(ang) * 270);
      const right=Math.cos(ang)>0; /* 貼得很近時方向可能相反，圖跟著實際飛的方向 */
      if(right!==face>0)letter.setFlipX(right).setOrigin(1-letter.originX,.5),this.boltBody(letter,30,24);
      letter.setRotation(right?ang:ang-Math.PI);
      this.time.delayedCall(2600, () => letter.active && this.destroyLetter(letter));
    });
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

