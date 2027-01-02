/* 大地圖圖片（Castle 的方法）：每間房要哪些圖、換房前後載入與釋放、預抓鄰房。 */
"use strict";
if(typeof Castle!=="undefined")Object.assign(Castle,{
  /* ===== 貼圖查詢與預抓（A.8 跨區／不同背景安全載入） ===== */
  roomTextures(roomKey){
    const r=this.roomDef(roomKey),z=r?this.zone(r.zone):null;
    const list=[];
    if(r?.bg){
      const url=(z?.textures?.[r.bg])||(typeof ZONE_TEX!=="undefined"?ZONE_TEX[r.bg]:null);
      if(url)list.push([r.bg,url]);
    }
    if(r?.ledge)list.push(["quest-ledge-"+r.ledge,"assets/hd82/ledge-"+r.ledge+".webp"]);
    if(z?.textures){
      const sq=typeof ZONES!=="undefined"&&r.zone===ZONES.stage&&ZONES.rooms[roomKey]?.arena,skip=typeof ZONES!=="undefined"&&ZONES.rooms[roomKey]?.skipTex; /* skipTex：這間用不到的大圖 */
      for(const [k,u] of Object.entries(z.textures)){
        if(skip?.test(k)&&k!==r?.bg)continue;
        if(sq?SQUARE_Z_TEX.has(k)||k===r?.bg:!k.includes("-bg-")||k===r?.bg)list.push([k,u]);
      }
    }
    if(typeof runArtFiles==="function")list.push(...runArtFiles(roomKey)); /* v94 跑圖房的正式素材 */
    if(typeof CastleMap!=="undefined")list.push(...CastleMap.roomArt(roomKey)); /* v84 霧牆與回音門的圖 */
    if(typeof Passage!=="undefined")list.push(...Passage.roomArt(roomKey)); /* v93 缺口、跳台、拱框的圖 */
    if(typeof springArt==="function")list.push(...springArt(roomKey)); /* v95 月光泉 */
    if(typeof saveLampArt==="function")list.push(...saveLampArt(roomKey)); /* v94 存檔燈 */
    if(typeof roomLightArt==="function")list.push(...roomLightArt(roomKey)); /* 光影的遠近層與前景 */
    if(typeof roomFoes==="function")for(const kind of roomFoes(roomKey))list.push(["foe-"+kind+"-s",foeFile(kind,true)]); /* 這間會出場的小怪 */
    return list;
  },
  textureBytes(scene){
    let b=0;
    for(const k of scene.textures.getTextureKeys())for(const s of scene.textures.get(k).source)b+=s.width*s.height*4;
    return b;
  },
  /* 畫面上現在有東西在用的貼圖（含包在容器裡的） */
  usedTextures(scene){
    const used=new Set(),walk=list=>{for(const o of list){if(o.texture?.key)used.add(o.texture.key);if(Array.isArray(o.list))walk(o.list)}};
    walk(scene.children.list);
    return used;
  },
  pruneBeforeLoad(scene,fromKey,toKey){
    if(!scene?.textures)return;
    CastleRun.prefetchGen++;CastleRun.prefetched.clear();
    const keep=new Set([...this.roomTextures(fromKey),...this.roomTextures(toKey)].map(([k])=>k));
    const drop=[],used=this.usedTextures(scene); /* 畫面上還在用的（例如臨時跑出來的金色信鬼）一張都不能放，不然畫到一半會壞掉 */
    for(const k of scene.textures.getTextureKeys()){
      if(keep.has(k)||used.has(k))continue;
      if((k.includes("-bg-")&&!k.startsWith("f-bgmix-"))||/^foe-.*-s$/.test(k))drop.push(k);
    }
    /* 抱東西的動作圖（約 5 MiB）：下一間不搬東西、現在也沒抱著，就先讓出位置；換房取消時，下次抱起來會自己再載 */
    if(typeof ZONES==="undefined"||!ZONES.rooms[toKey]?.carry)for(const k of scene.textures.getTextureKeys())if(k.startsWith("c1-carry-")&&!used.has(k))drop.push(k);
    const put=k=>/^foe-.*-s$/.test(k)&&scene.dropFoeTexture?scene.dropFoeTexture(k):scene.dropTexture(k);
    drop.forEach(put);
    if(fromKey===toKey)return;
    /* 兩間的小怪圖會同時在：快到手機的上限時，舊房已經不在場上的先放掉；畫廊的牆面圖鋪完就不再用，下一間不需要的也一起（換房取消時由 reviveTextures 載回來） */
    const next=new Set(this.roomTextures(toKey).map(([k])=>k));
    const room=Math.max(CASTLE_TEX_ROOM,[...next].reduce((n,k)=>n+(scene.textures.exists(k)?0:texGuess(k)),0)); /* 空位照下一間實際要載多少來留 */
    for(const k of scene.textures.getTextureKeys().slice()){
      if(!/^(foe-.*-s|f-wall-.*|c1-key-wall)$/.test(k)||next.has(k)||used.has(k))continue;
      if(this.textureBytes(scene)<=CASTLE_TEX_CAP-room)break;
      put(k);
    }
  },
  /* 換房取消、人留在原地：剛才讓出去的圖載回來，小怪之後還會出場 */
  reviveTextures(scene,room){
    if(!room?.key||typeof roomFoes!=="function"||this.roomTextures(room.key).every(([k])=>scene.textures.exists(k)))return;
    this.trimTextures(scene,room.key,SPARE_TEX,CASTLE_TEX_CAP-CASTLE_TEX_ROOM);
    this.ensureRoomTextures(scene,room.key).then(ok=>{this.trimTextures(scene,room.key,SPARE_TEX);if(ok&&scene.quest===room&&!room._disposed)scene.readyFoes?.(roomFoes(room.key))});
  },
  /* 房間蓋好之後臨時還要多載圖（金色信鬼）：先讓出位置。這一間的牆面圖鋪完就不再用，下次進來會自己再載 */
  spareRoom(scene,roomKey){
    const cap=CASTLE_TEX_CAP-CASTLE_TEX_IMP;
    this.trimTextures(scene,roomKey,SPARE_TEX,cap);
    if(this.textureBytes(scene)>cap)this.trimTextures(scene,null,/^(f-wall-.*|c1-key-wall)$/,cap);
  },
  async ensureRoomTextures(scene,roomKey){
    const need=this.roomTextures(roomKey).filter(([k])=>!scene.textures.exists(k));
    if(!need.length)return true;
    let active=true;
    const gen=++CastleRun.loadGen,startRoom=scene.quest;
    const alive=()=>active&&gen===CastleRun.loadGen&&battleScene===scene&&!!scene.textures?.game?.isBooted&&(!startRoom||scene.quest===startRoom&&!startRoom._disposed);
    const load=async(k,u)=>alive()&&!!scene.loadSceneImage&&await scene.loadSceneImage(k,u,alive);
    const loadFoe=async(k,u)=>{
      if(await load(k,u))return true;
      if(!alive())return false;
      if(await load(k,u+"?retry=1"))return true;
      if(!alive())return false;
      await load(...FOE_BACKUP[k.slice(4,-2)]);return false};
    const within=(list,ms)=>{let t;return Promise.race([Promise.all(list),new Promise(res=>{t=setTimeout(()=>res([false]),ms)})]).finally(()=>clearTimeout(t))};
    const isFoe=([k])=>k.startsWith("foe-");
    try{
      const ok=await Promise.all([
        within(need.filter(e=>!isFoe(e)).map(e=>load(...e)),CASTLE.loadTimeoutMs),
        within(need.filter(isFoe).map(e=>loadFoe(...e)),CASTLE.foeTimeoutMs)]);
      return ok.flat().every(Boolean)}
    catch{return false}
    finally{active=false}
  },
  staleKey(k,toZone,keepZCv,keepBgMix,zoneKeys,withFoes){
    return zoneKeys.has(k)||k.startsWith("c1-carry-")||k.startsWith("rl-")&&k!=="rl-beam"&&k!=="rl-vignette"
      ||(k.startsWith("f-bgmix-")&&k!==keepBgMix)
      ||(k.startsWith("h-elbow-")&&toZone!=="pro-02")
      ||(k.startsWith("m-cv-")&&toZone!=="pro-03")
      ||(k.startsWith("r-cv-")&&toZone!=="pro-05")
      ||(k.startsWith("c1g-empty-")&&toZone!=="ch1-giant")
      ||((k.startsWith("f-card-")||k.startsWith("f-pic-")||k.startsWith("f-frame-"))&&toZone!=="ch1-frames")
      ||(k.startsWith("z-cv-")&&!keepZCv)
      ||(withFoes&&(k.startsWith("quest-ledge-")||k.startsWith("p93-")||k.startsWith("stone-pit-")||k.startsWith("stone-slab-")||/^(run-(art|g)|foe)-/.test(k))); /* 跑圖房的道具圖：下一間用不到就放掉 */
  },
  allZoneKeys(){
    const s=new Set();
    for(const z of Object.values(this.zones))for(const k of Object.keys(z.textures||{}))s.add(k);
    if(typeof ZONE_TEX!=="undefined")for(const k of Object.keys(ZONE_TEX))s.add(k);
    return s;
  },
  pruneTextures(scene,toKey,fromZoneId=null){
    if(!scene?.textures)return;
    CastleRun.loadGen++;CastleRun.prefetchGen++;CastleRun.prefetched.clear();
    const toZone=this.zoneOf(toKey),z=this.zone(toZone),zr=typeof ZONES!=="undefined"?ZONES.rooms[toKey]:null;
    const keep=new Set(this.roomTextures(toKey).map(([k])=>k));
    const sq=typeof ZONES!=="undefined"&&toZone===ZONES.stage&&zr?.arena;
    if(z?.textures&&!sq)for(const k of Object.keys(z.textures))if(!k.includes("-bg-"))keep.add(k);
    keep.add("z-cm-fog");keep.add("z-cm-fogblob");
    if(typeof ZONES!=="undefined"&&typeof ZONE_TEX!=="undefined"&&toZone===ZONES.stage){
      if(zr?.arena){for(const k of SQUARE_Z_TEX)keep.add(k)}
      else for(const k of Object.keys(ZONE_TEX))if(!k.startsWith("z-bg-"))keep.add(k);
      if(zr?.bg)keep.add(zr.bg);
    }
    if(typeof roomFoes==="function"&&!zr?.arena){
      const rs=[toKey];
      for(const op of this.openings(toKey))if(op.to&&this.zoneOf(op.to)===toZone)rs.push(op.to);
      for(const rk of rs)for(const kind of roomFoes(rk))keep.add("foe-"+kind+"-s");
    }
    if(zr?.arena){
      if(zr.nameless&&typeof NamelessBoss!=="undefined")for(const [k] of NamelessBoss.textures())keep.add(k);
      else{
        const qd=zr.questData?.()||(!zr.questData&&typeof squareData==="function"?squareData():null);
        if(qd&&typeof questTexMap==="function")for(const k of Object.keys(questTexMap(qd)))keep.add(k);
        const pose=qd?.boss?.pose;
        if(pose){keep.add("foe-"+pose);if(pose==="guard-mason"&&typeof MASON_HEAD_ART!=="undefined")keep.add(MASON_HEAD_ART[0])}
      }
    }
    const zk=this.allZoneKeys(),kz=fromZoneId===toZone&&(toZone==="pro-01"||toZone==="pro-04"||toZone==="cloud-pier");
    const km=typeof toKey==="string"&&toKey.startsWith("frames-")?"f-bgmix-"+toKey.slice(7):"";
    for(const k of scene.textures.getTextureKeys().slice()){
      if(keep.has(k)||!this.staleKey(k,toZone,kz,km,zk,true))continue;
      if(/^foe-.*-s$/.test(k)&&scene.dropFoeTexture)scene.dropFoeTexture(k);
      else scene.dropTexture(k);
    }
    /* 守衛廳要擺主角整套招式和大守衛，用不到能力道具圖和畫裡的對面：直接放掉 */
    if(zr?.arena)for(const k of scene.textures.getTextureKeys().slice())if(!keep.has(k)&&/^(ab92-|f-beyond-)/.test(k))scene.dropTexture(k);
    this.trimTextures(scene,toKey,/^(foe-.*-s|ab92-|f-beyond-|f-wall-|c1-key-wall)/); /* 新房還沒蓋，這些放掉很安全 */
  },
  /* 隔壁房的小怪、能力道具圖、畫裡的對面留著是為了走過去不必等；超過手機的貼圖預算就放掉這一間用不到的（走過去前會再載、再畫） */
  trimTextures(scene,roomKey,spare,cap=CASTLE_TEX_CAP){
    let bytes=this.textureBytes(scene);
    if(bytes<=cap)return;
    const own=new Set(roomKey?this.roomTextures(roomKey).map(([k])=>k):[]),used=this.usedTextures(scene); /* 臨時跑出來的金色信鬼不在房間清單裡 */
    for(const k of scene.textures.getTextureKeys().slice()){
      if(own.has(k)||used.has(k)||!spare.test(k))continue;
      if(/^foe-/.test(k)&&scene.dropFoeTexture)scene.dropFoeTexture(k);else scene.dropTexture(k);
      if((bytes=this.textureBytes(scene))<=cap)return;
    }
  },
  releaseZoneTextures(scene,fromZoneId,toZoneId){
    if(!scene?.textures||!fromZoneId||fromZoneId===toZoneId)return;
    CastleRun.loadGen++;
    const keep=new Set(Object.keys(this.zone(toZoneId)?.textures||{}));
    keep.add("z-cm-fog");keep.add("z-cm-fogblob");
    if(typeof ZONES!=="undefined"&&typeof ZONE_TEX!=="undefined"&&toZoneId===ZONES.stage)
      for(const k of Object.keys(ZONE_TEX))keep.add(k);
    const zk=this.allZoneKeys(),kz=toZoneId==="pro-01"||toZoneId==="pro-04"||toZoneId==="cloud-pier";
    for(const k of scene.textures.getTextureKeys().slice()){
      if(!keep.has(k)&&this.staleKey(k,toZoneId,kz,"",zk,false))scene.dropTexture(k);
    }
  },
  prefetchNeighbors(scene,roomKey,walkOnly){
    if(!scene?.textures||scene.mode!=="quest"||scene.cfg?.mode!=="quest")return;
    const origin=scene.quest;
    if(!origin||origin._disposed||(walkOnly&&origin.key!==roomKey))return;
    if(walkOnly&&typeof ZONES!=="undefined"&&ZONES.rooms[roomKey]?.arena)return;
    if(walkOnly)this.trimTextures(scene,roomKey,SPARE_TEX); /* 房間蓋好、畫完之後再量一次（只放隔壁的小怪圖與牆面圖） */
    const gen=CastleRun.prefetchGen,myZone=this.zoneOf(roomKey);
    const ops=[...this.openings(roomKey)];
    if(walkOnly)ops.sort((a,b)=>(a.dir==="left"?1:0)-(b.dir==="left"?1:0));
    let budget=walkOnly?this.textureBytes(scene):0;
    const CAP=CASTLE_TEX_CAP,LOAD_CAP=CASTLE_TEX_CAP+1048576;
    for(const op of ops){
      if(!op.to||op.arriveOnly||(walkOnly&&op.kind==="door"))continue;
      const def=this.roomDef(op.to);
      if(!def?.built||!this.isOpen(def.zone))continue;
      if(walkOnly&&def.zone!==myZone)continue;
      for(const [k,url] of this.roomTextures(op.to)){
        if(scene.textures.exists(k)||CastleRun.prefetched.has(k))continue;
        if(walkOnly){
          const est=texGuess(k);
          if(budget+est>CAP)continue;
          budget+=est;
        }
        CastleRun.prefetched.add(k);
        const im=new Image();im.decoding="async";
        im.onload=()=>{
          if(gen===CastleRun.prefetchGen)CastleRun.prefetched.delete(k);
          if(gen!==CastleRun.prefetchGen||!scene.textures?.game?.isBooted||scene.mode!=="quest"||scene.cfg?.mode!=="quest"||scene.quest!==origin||origin._disposed||(walkOnly&&origin.zoneId!==myZone))return;
          if(walkOnly&&this.textureBytes(scene)+im.naturalWidth*im.naturalHeight*4>LOAD_CAP)return;
          if(!scene.textures.exists(k))scene.textures.addImage(k,im);
        };
        im.onerror=()=>{if(gen===CastleRun.prefetchGen)CastleRun.prefetched.delete(k)};
        im.src=url;
      }
    }
  },
});
