"use strict";
/* v90 搬東西（第 1 章石頭、門牌、畫、部件共用）。
   按上抱起、再按上放下；抱著只能走和一般跳（不能打、施法、職技、變身、二段跳）。
   手上拿什麼不寫進存檔：房間記的是「上次放下的位置」，離房、倒下、掉落、重置、讀檔都回到合法位置。
   用法見 docs/契約_大地圖資料.md 第 13 節。 */
const Carry=(()=>{
  const DIR="assets/hd90/chars/hero-carry-";
  /* 各職業男女的雙手托物位置（遊戲內像素，面向右、相對腳底中點）；照抱姿圖量的 */
  const HANDS={"builder-m":[22,-103],"builder-f":[20,-103],"mechanic-m":[21,-105],"mechanic-f":[21,-106],"appraiser-m":[15,-106],"appraiser-f":[11,-108]};
  /* 抱姿圖比站立與攻擊的身形瘦一點：依角色調站高，抱起東西時人才不會縮小（HANDS 已是調過的位置） */
  const TALL={"builder-m":285,"builder-f":290,"mechanic-m":283,"mechanic-f":280},poseOf=s=>[TALL[art(s)]||300,[256,480,256,480,256,480,256,480,256,480]];
  const HELD=.6,LIFT_MS=180,STRIDE=92,DEPTH=10.2;
  const SHAKE={sm:[80,.0018],md:[100,.0028],lg:[130,.0045]};
  let held=null,hooked=null,nagAt=0,tagBadge=null;
  const falling=new Set(); /* 正在落地（180ms 動畫還沒跑完）的東西 */
  const calmScene=s=>!!s.fxReduced;
  const art=s=>String(s.cfg?.sheet||"").slice(5);
  const keyOf=s=>"c1-carry-"+art(s);
  const alive=h=>!!h&&!!h.item.sprite.scene&&h.scene===h.item.sprite.scene&&(h.scene.sys?.isActive?.()!==false||h.scene.sys?.isPaused?.()===true)&&!h.scene.dead;
  const holding=()=>alive(held)?held.item:null;

  /* 只抓目前角色那一套（換角色時丟掉別套） */
  async function load(s){
    const key=keyOf(s),a=art(s),sheet=s.cfg?.sheet;
    if(!HANDS[a])return false;
    const guard=()=>battleScene===s&&!!s.textures?.game?.isBooted&&s.cfg?.sheet===sheet&&!!s.quest&&!s.quest._disposed&&!!(s.quest.data?.carry||(s.quest.key&&typeof ZONES!=="undefined"&&ZONES.rooms[s.quest.key]?.carry));
    for(const k of s.textures.getTextureKeys())if(k.startsWith("c1-carry-")&&k!==key)s.textures.remove(k);
    if(!s.textures.exists(key)){
      const ok=await s.loadSceneImage?.(key,DIR+a+".webp",guard);
      if(!ok||!guard()||!s.textures.exists(key))return false;
    }
    const tex=s.textures.get(key);
    for(let i=0;i<5;i++)if(!tex.has(i))tex.add(i,0,i*512,0,512,512);
    return true;
  }
  const ready=s=>s.textures.exists(keyOf(s))&&s.textures.get(keyOf(s)).has(4);

  function effects(s,item,x,y,kind){
    const size=item.size||"md",w=item.sprite.displayWidth;
    if(kind==="pick")zoneSfx(item.sfxPick||"stone-pick");
    else zoneSfx(item.sfxPut||(size==="sm"?"stone-put-sm":size==="lg"?"stone-put-lg":"stone-put-md"));
    s.fxDust?.(x-w*.3,y+2,size==="lg"?1.5:1.1,.75);
    s.fxDust?.(x+w*.3,y+2,size==="lg"?1.5:1.1,.75);
    const [ms,amp]=SHAKE[size]||SHAKE.md;
    s.fxShake?.(ms,kind==="pick"?amp*.55:amp);
  }
  /* 抱著時東西該在的位置（圖的底邊中點） */
  function handSpot(s,item){
    const [hx,hy]=HANDS[art(s)]||[20,-100],face=s.face<0?-1:1,w=item.sprite.width*item.base.sx*(item.held||HELD);
    return {x:s.hero.x+face*(hx+Math.max(0,w/2-30)*.55),y:s.hero.body.bottom+hy+4};
  }
  function place(sprite,x,y,sx,sy,depth){sprite.setPosition(x,y).setScale(sx,sy).setDepth(depth)}

  function hook(s){
    if(hooked===s)return;
    hooked=s;
    const follow=()=>{
      focus(s);
      if(!held||held.scene!==s)return;
      if(!alive(held)){if(held.item.sprite.scene)cancel();else held=null;return}
      const item=held.item,p=handSpot(s,item),k=held.lift,sc=item.held||HELD,b=item.base;
      const t=k>=1?1:1-(1-k)*(1-k);
      place(item.sprite,held.from.x+(p.x-held.from.x)*t,held.from.y+(p.y-held.from.y)*t,b.sx*(1+(sc-1)*t),b.sy*(1+(sc-1)*t),DEPTH);
      item.sprite.setFlipX(false);
      if(item.tag){
        if(!tagBadge||!tagBadge.scene)tagBadge=s.add.text(0,0,"",{fontFamily:"ui-monospace,SFMono-Regular,Menlo,Consolas,monospace",fontSize:"12px",fontStyle:"bold",color:"#ffe8a3",backgroundColor:"#152036",stroke:"#090d18",strokeThickness:2,padding:{left:5,right:5,top:2,bottom:2}}).setOrigin(.5,1).setDepth(DEPTH+.4);
        tagBadge.setText(item.tag).setPosition(item.sprite.x,item.sprite.y-item.sprite.displayHeight-6).setVisible(true);
      }else tagBadge?.setVisible(false);
    };
    s.events.on("prerender",follow);
    s.events.once("shutdown",()=>{s.events.off("prerender",follow);held=null;hooked=null;ring=null;tagBadge?.destroy();tagBadge=null;
      for(const item of falling)item.landing=item.land=null;falling.clear()});
  }
  /* 按上會動到哪一樣：目標底下亮一圈、上面一個小三角 */
  let ring=null;
  function focus(s){
    const f=s.heroMark?.kind?s.nearDoor?.focus:null;
    const spot=typeof f==="function"?f():f;
    if(!spot){ring?.setVisible(false);return}
    if(!ring||!ring.scene)ring=s.add.graphics().setDepth(10.4);
    const bob=calmScene(s)?0:Math.sin(s.time.now/170)*3,w=spot.w||80;
    ring.setVisible(true).clear();
    ring.lineStyle(3,0xffe38a,.95).strokeRoundedRect(spot.x-w/2-4,spot.y-7,w+8,12,6);
    ring.fillStyle(0xffe38a,1).fillTriangle(spot.x-9,spot.top-18+bob,spot.x+9,spot.top-18+bob,spot.x,spot.top-6+bob);
  }

  /* item：{id, sprite（圖的原點在底邊中點）, size:"sm"|"md"|"lg", held?, sfxPick?, sfxPut?, onReturn?()} */
  function pick(room,item){
    const s=room?.s;
    /* 還在半空中的不能抱：會把落到一半的位置和大小當成原樣記下來 */
    if(!s||!item?.sprite?.scene||item.landing||holding()||s.dead||s.ended||s.cast||s.flying||(s.dash&&!s.dash.hold)||room.locked)return false;
    if(s.dash)s.endHold?.();
    if(s.form!=="人")s.revertForm(s.autoForm?"auto":"toggle");
    if(s.form!=="人")return false;
    s.clearClassActions?.();s.atkBufferUntil=0;s.comboQueued=false;s.queuedDash=0;
    const sp=item.sprite;
    s.tweens.killTweensOf(sp);
    item.base={x:sp.x,y:sp.y,sx:sp.scaleX,sy:sp.scaleY,depth:sp.depth,flip:sp.flipX};
    held={scene:s,room,item,from:{x:sp.x,y:sp.y},lift:0,dist:0,lastX:s.hero.x,pickedAt:s.time.now};
    hook(s);
    if(ready(s))s.heroPoses[keyOf(s)]=poseOf(s);else load(s).then(ok=>{if(ok&&s.heroPoses)s.heroPoses[keyOf(s)]=poseOf(s)});
    effects(s,item,sp.x,sp.y,"pick");
    const mine=held;
    s.tweens.addCounter({from:0,to:1,duration:LIFT_MS,onUpdate:tw=>{mine.lift=tw.getValue()},onComplete:()=>{mine.lift=1}});
    return true;
  }
  /* slot：{x, y（東西底邊落在哪）, depth?}；null＝放在腳前的地面。done(x,y) 在落地那一刻呼叫（塵土、聲音、微震同一刻）。 */
  function drop(room,slot,done){
    const item=holding(),s=held?.scene;
    if(!item||room?.s!==s||s.dead||room.locked)return false;
    const b=item.base,sp=item.sprite,face=s.face<0?-1:1;
    const to=slot?{x:slot.x,y:slot.y,depth:slot.depth??b.depth}:{x:s.hero.x+face*(sp.width*b.sx/2+22),y:s.hero.body.bottom,depth:b.depth};
    held=null;
    tagBadge?.setVisible(false);
    s.restoreHeroIdle();
    sp.setFlipX(b.flip).setDepth(Math.max(to.depth,6));
    const land=()=>{
      const tween=item.landing;if(!tween)return;
      item.landing=item.land=null;falling.delete(item);tween.remove();
      if(!sp.scene)return;
      place(sp,to.x,to.y,b.sx,b.sy,to.depth);effects(s,item,to.x,to.y,"put");done?.(to.x,to.y);
    };
    item.landing=s.tweens.add({targets:sp,x:to.x,y:to.y,scaleX:b.sx,scaleY:b.sy,duration:LIFT_MS,ease:"Quad.In",onComplete:land});
    item.land=land;falling.add(item);
    return true;
  }
  /* 落地立刻結算：東西到定位、塵土聲音和 done 照常。item 省略＝全部 */
  function settle(item){for(const it of item?[item]:[...falling])it.land?.()}
  /* 沒有經過玩家放下：放回抱起來的地方（重置、離房、倒下、掉落） */
  function cancel(){
    settle(); /* 剛放下還沒落地的先結算，免得復位或拆房之後又被動畫拉走 */
    const h=held;held=null;
    tagBadge?.setVisible(false);
    if(!h)return;
    const {item,scene:s}=h,sp=item.sprite,b=item.base;
    if(sp.scene){place(sp,b.x,b.y,b.sx,b.sy,b.depth);sp.setFlipX(b.flip)}
    if(s.hero?.active&&!s.dead)s.restoreHeroIdle();
    item.onReturn?.();
  }
  /* 主角姿勢：抱著時由這裡決定畫哪一格（game.js 的 update 呼叫） */
  function pose(s,onFloor){
    if(!held||held.scene!==s||!ready(s))return false;
    const key=keyOf(s),dx=Math.abs(s.hero.x-held.lastX);
    held.lastX=s.hero.x;
    const walking=onFloor&&Math.abs(s.hero.body.velocity.x)>12&&dx<60;
    if(walking)held.dist=(held.dist+dx)%STRIDE;else held.dist=0;
    s.heroPoses[key]||=poseOf(s);
    s.setHeroFrame(key,walking?1+Math.floor(held.dist/STRIDE*4):0);
    if(walking&&typeof SfxWorld!=="undefined")SfxWorld.carry(s,Math.floor(held.dist/STRIDE*4));
    return true;
  }
  /* 抱著還按攻擊、技能：提醒一下就好 */
  function nag(){
    const now=Date.now();
    if(now-nagAt<2500)return;nagAt=now;
    showTip($("tutorialMsg"),"手上抱著東西。走到可以放下的地方。",true);
  }
  const canPutFromAttack=s=>held?.scene===s&&s.time.now-held.pickedAt>=400;
  const busy=()=>!!holding()||falling.size>0;
  return {load,poseOf,pick,drop,settle,cancel,holding,pose,nag,canPutFromAttack,busy,HANDS,held:HELD};
})();
