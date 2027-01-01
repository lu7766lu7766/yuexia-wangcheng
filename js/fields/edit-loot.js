/* 地圖編輯器新增的寶箱和道具在遊戲裡的樣子與效果。寶箱外觀、按法、音效沿用跑圖房寶箱（zone-city-run.js 的 runCachePart）。
   裡面能放什麼、換職業拿哪一件寫在 edit-loot-rules.js；這裡只管給東西和畫面。 */
"use strict";

/* 打開自己設內容的寶箱：一樣一樣給。裝備照打怪掉寶的路子入帳（重複的折成碎片） */
function editLootGive(s,loot,x,base){
  let row=0;
  const say=(text,color)=>s.floatText(x,base-90-34*row++,text,color,24,false,"rgba(10,12,28,.88)");
  if(loot.heal)s.heal(Math.round(s.maxhp*.3),false);
  if(loot.scraps){S.loot.scraps=Math.min(PASS_LIMIT,S.loot.scraps+loot.scraps);say("鍛造碎片 +"+loot.scraps,"#ffe694")}
  if(loot.moon){grantMoonShards(loot.moon,"寶箱",false);say("月光碎片 +"+loot.moon,"#f3d27a")}
  const g=EditLoot.pickGear(loot.gear,GEAR,S.job,S.loot.own);
  if(g)s.spawnDrop(gainLoot(S.loot,g),x,base-60);
  save(true);s.drawHud();
}

/* {type:"edit-item",id,x,base,item:"heal"|"moon"|"scraps",n} 放在地上、碰到就撿。
   補血每次進房都在（跟怪一起重來）；兩種碎片一生只撿一次，用代號記在寶箱紀錄裡 */
function editItemPart(room,d){
  const s=room.s,x=d.x,base=d.base??GROUND_Y,held=()=>s.time.now<(s.pickupOffUntil||0); /* 地圖編輯器擺東西時不撿 */
  if(d.item==="heal"){ /* 跟打燭台掉的愛心同一套，只是不會掉下去 */
    /* 用程式畫的那顆愛心（game-art.js）：assets/hd12/heart.webp 裁錯了，遊戲裡看起來是一小截法杖 */
    if(!s.textures.exists("edit-heart"))s.textures.addCanvas("edit-heart",fbCanvas(1,48,48,FB.heart));
    const glow=s.add.ellipse(x,base-26,52,52,0xff6a72,.22).setDepth(8.9),h=s.heartsGroup.create(x,base-26,"edit-heart").setDepth(9);
    s.hdFit(h,34);h.once("destroy",()=>glow.destroy());h.body.setSize(30,30);h.body.setAllowGravity(false);h.setVelocity(0,0);
    s.tweens.add({targets:h,scaleX:h.scaleX*1.14,scaleY:h.scaleY*1.14,duration:520,yoyo:true,repeat:-1});
    return {heart:h,update(){if(h.body)h.body.enable=!held()}};
  }
  const got=()=>zoneWorld(room.zoneId).chests.includes(d.id);
  if(got())return {taken:true};
  const moon=d.item==="moon",name=moon?"月光碎片":"鍛造碎片",tint=moon?0xf3d27a:0xffb45a,y=base-40;
  const glow=s.add.ellipse(x,y,56,56,tint,.24).setDepth(6.3);
  const art=s.add.container(x,y).setDepth(6.5);
  if(!moon&&s.textures.exists("edit-shard")){
    for(const [dx,dy,angle,w] of [[-9,6,-34,34],[11,8,28,28],[1,-9,-76,32]])
      art.add(s.add.image(dx,dy,"edit-shard").setDisplaySize(w,w/2).setAngle(angle).setTint(tint));
  }else art.add(s.add.text(0,0,moon?"☾":"◆",{fontFamily:FLOAT_FONT,fontSize:"44px",color:moon?"#f3d27a":"#ffc36a",stroke:"#170c20",strokeThickness:4}).setOrigin(.5));
  const label=s.add.text(x,base-86,d.n>1?name+" ×"+d.n:name,{fontFamily:FLOAT_FONT,fontSize:"17px",color:moon?"#f3d27a":"#ffd9a0",stroke:"#170c20",strokeThickness:4}).setOrigin(.5).setDepth(6.6);
  if(!s.fxReduced)s.tweens.add({targets:art,y:y-6,duration:900,yoyo:true,repeat:-1,ease:"Sine.InOut"});
  let taken=false;
  return {
    get taken(){return taken},
    update(){
      if(taken||held()||s.dead||QuestUi.open||!runTouch(s,x-22,x+22,base-70,base))return;
      taken=true;
      zoneWorld(room.zoneId).chests.push(d.id);
      s.tweens.killTweensOf(art);for(const o of [glow,art,label])o.destroy();
      playCue("loot-get");s.fxBurst(x,y,{n:12,speed:[60,220],grav:160,colors:[0xffffff,tint]});
      if(moon)grantMoonShards(d.n,"路上撿到");
      else{S.loot.scraps=Math.min(PASS_LIMIT,S.loot.scraps+d.n);s.floatText(x,base-100,name+" +"+d.n,"#ffe694",24,false,"rgba(10,12,28,.88)")}
      save(true);s.drawHud();
    }
  };
}

if(typeof Castle!=="undefined"){
  Castle.registerPart("edit-chest",runCachePart);
  Castle.registerPart("edit-item",editItemPart);
  RUN_FILES["edit-item"]=[["edit-shard","assets/hd59/fx-shard.webp"]]; /* 另取名字：換房收圖時不會把法術的那一張收掉 */
  RUN_FILES["edit-chest"]=[["z-chest-shut","assets/hd83/chest-shut.webp"],["z-chest-open","assets/hd83/chest-open.webp"]];
}
