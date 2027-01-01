/* BattleScene 的一部分（原本寫在 game-scene.js 的 class 裡）。要在 game-scene.js 之後、game-events.js 之前載入。
   本檔：素材：載圖、變身圖、動作圖拼接與清理、地板。 */
"use strict";
if(BattleScene)Object.assign(BattleScene.prototype,{
  async loadSceneImage(key,path,guard){
    const textures=this.textures;
    if(textures.exists(key))return true;
    const im=await loadTransientImage(path);
    if(!im||!textures.game?.isBooted||(guard&&!guard()))return false;
    if(!textures.exists(key))textures.addImage(key,im);
    return textures.exists(key)
  },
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
  },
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
  },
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
  },
  /* 移除一張貼圖。先讓 Phaser 釋放 GL 貼圖；沒有其他貼圖共用同一張 canvas 才把畫布歸零
     （iOS 回收 canvas 很慢）。<img> 可能共用，不碰 src。 */
  dropTexture(key){
    if(!this.textures.exists(key))return;
    const images=this.textures.get(key).source.map(s=>s.image);
    this.textures.remove(key);
    const shared=img=>this.textures.getTextureKeys().some(k=>this.textures.get(k).source.some(s=>s.image===img));
    for(const img of images)if(img instanceof HTMLCanvasElement&&!shared(img))img.width=img.height=0;
  },
  dropFoeTexture(key){
    for(const anim of Object.values(this.anims.anims?.entries||{}))
      if(anim.frames.some(f=>f.textureKey===key))this.anims.remove(anim.key);
    if(this.mobSheets)for(const [pre,sh] of Object.entries(this.mobSheets))if(sh?.walk===key)delete this.mobSheets[pre];
    this.dropTexture(key);
  },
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
  },
  /* 這個 action 有沒有可用的新圖：preload 決定要不要補舊圖、create 決定要不要建舊圖 sheet，用同一個判斷 */
  hasNewMotion(action){
    const art=this.cfg.sheet.slice(5),d=HERO_MOTION[art]?.[action]?.new;
    return !!d&&this.validNewMotion("hero42-"+art+"-"+action,d,action);
  },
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
  },
  ensureBg(key, far) {
    if (this.textures.exists(key)) return;
    const raw = "raw-" + key;
    if (this.textures.exists(raw)) {
      const img = this.textures.get(raw).getSourceImage();
      if (img && img.width > 0) { this.textures.addImage(key, img); return; }
    }
    this.textures.addCanvas(key, fbBg(far));
  },
  makeSeamless(raw,out){ /* v28 鏡像拼接消除背景黑縫 */
    if(this.textures.exists(out))return out; if(!this.textures.exists(raw))return raw;
    const img=this.textures.get(raw).getSourceImage(); if(!img||!img.width)return raw;
    const c=document.createElement("canvas");c.width=img.width*2;c.height=img.height;
    const x=c.getContext("2d");x.drawImage(img,0,0);x.save();x.translate(img.width*2,0);x.scale(-1,1);x.drawImage(img,0,0);x.restore();
    this.dropTexture(raw);this.textures.addCanvas(out,c);return out},
  anim(key, sheet, start, end, rate, repeat) {
    if (this.anims.exists(key)) return;
    this.anims.create({ key, frames: [{ key: sheet }], frameRate: rate,
      repeat: repeat === undefined ? -1 : repeat }); /* v12 HD 單圖，動態靠程序化 bob/lean */
  },
  /* v21 程序化多幀，共用同源同參數貼圖 */
  usesGargoyleArt(key){
    return this.textures.exists(key)&&this.textures.exists("enemy-gargoyle")
      &&this.textures.get(key).getSourceImage()===this.textures.get("enemy-gargoyle").getSourceImage();
  },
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
    return outKey},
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
    return sheetKey},
  /* 舊圖壞格離線修圖：清掉指定格內的矩形（多餘的第二把扳手、投擲期間仍握在手上的扳手）。 */
  eraseCells(img,frames,cells){
    /* 傳進來已經是畫布（cleanAttackSheet 的產出）就原地改，不再多開一張十幾 MB 的複本 */
    const copy=!(img instanceof HTMLCanvasElement),canvas=copy?document.createElement("canvas"):img;
    if(copy){canvas.width=img.width;canvas.height=img.height}
    const ctx=canvas.getContext("2d"),width=Math.floor(img.width/frames);
    if(copy)ctx.drawImage(img,0,0);
    for(const [frame,x,y,w,h] of cells)ctx.clearRect(frame*width+x,y,w,h);
    return canvas;
  },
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
  },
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
  },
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
  },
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
  },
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
  },
  warmAirAttack(){
    if(this.airAttackArt||this.airAttackLoad)return;
    const poses=this.heroPoses,sheet=this.cfg.sheet;
    this.airAttackLoad=loadTransientImage("assets/hd-air/"+sheet+"-attack.webp").then(img=>{
      if(this.heroPoses!==poses||battleScene!==this)return;
      this.airAttackLoad=null;
      if(img)this.buildAirAttack(img);
    });
  },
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
  },
  /* 武器的節奏直接改每格毫秒：圖、判定、拖影、聲音都讀同一份，不會對不上 */
  paceMotion(action,m){
    const k=this.arm.tune?.pace?.[Number(action.slice(3))-1]||1;
    if(m.ms)m.starts=undefined;
    if(m.ms&&action.startsWith("atk")&&k!==1)m.ms=m.ms.map(v=>v*k);
    return m;
  },
  /* 斬切扳第三下：第一下的揮擊接第二下的回斬，兩段原有動作連成一招 */
  cleaveMotion(){
    const {atk1:a,atk2:b}=this.motion,lead=this.arm.weapon.stages[2].lead;
    if(!a?.isNew||!b?.isNew)return;
    let cut=0;for(let t=0;cut<a.n&&t<lead;cut++)t+=a.ms[cut];
    const ms=a.ms.slice(0,cut);ms[cut-1]-=ms.reduce((n,v)=>n+v,0)-lead;
    const join=(k,w=1)=>[...a[k].slice(0,cut*w),...b[k]],list=[...Array.from({length:cut},(_,i)=>[a,i]),...Array.from({length:b.n},(_,i)=>[b,i])];
    this.motion.atk3={key:a.key,sheets:list.map(([m])=>m.key),isNew:true,frame:i=>list[i][0].frame(list[i][1]),n:list.length,stature:300,
      statures:list.map(([m,i])=>m.statures?.[i]??m.stature),pivot:join("pivot",2),grounded:join("grounded"),tip:join("tip"),hand:a.hand&&b.hand&&join("hand"),ms:[...ms,...b.ms],events:{},order:list.map(([m,i])=>m.frame(i)),slash:a.slash&&[a.slash,b.slash]};
  },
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
  },
  motionAnim(key,sheet,rate,repeat){
    if(!this.anims.exists(key)&&this.textures.exists(sheet)){
      const n=this.textures.get(sheet).frameTotal-1;
      this.anims.create({key,frames:this.anims.generateFrameNumbers(sheet,{start:0,end:Math.max(0,n-1)}),frameRate:rate,repeat:repeat===undefined?-1:repeat})}},
});
