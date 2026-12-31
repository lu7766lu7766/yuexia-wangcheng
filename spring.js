"use strict";
/* v95 歇腳間變成普通房間：跳進地板的缺口就到，踩著左邊的石台跳回去，不換場景、不搭籠子。
   這裡只有「月光泉」這個零件；血魔補滿、存檔、開選單的演出沿用 world.js 的 RestRoom（沒開大地圖的長廊模式還在用它）。
   載入順序：zones.js 之前（房間資料要用 springRoom）。 */
const SPRING_ART={"rest-bg-room":"assets/hd95/rest-room.webp","rest-bg-font":"assets/hd80/rest-font.webp"}; /* 名字帶 -bg-：離開歇腳間就會收掉 */
const SPRING_STEPS=[{x1:175,x2:355,top:360},{x1:60,x2:235,top:250},{x1:170,x2:350,top:140}]; /* 跟骸骨前廳同一套三階，頂口在 x285 */
/* 大地圖上的歇腳間；沒開大地圖時是空的（照舊走 enterRest） */
const isSpringRoom=key=>castleOn()&&!!ZONES.rooms[key]?.spring;
const springArt=key=>isSpringRoom(key)?Object.entries(SPRING_ART):[];
/* 人在月光泉的房間裡：換職業、配樂都看這個 */
const atSpring=(room=battleScene?.quest)=>room?.id==="rest"||!!room?.data?.spring&&isSpringRoom(room.key);
/* 從哪個房間的歇腳口進來的，就是哪一間歇腳間 */
function springRoomOf(back){
  if(back?.room&&isSpringRoom(back.room))return back.room;
  return Object.keys(ZONES.rooms).find(k=>ZONES.rooms[k].spring&&ZONES.rooms[k].restBack?.zone===back?.zone)||"rest";
}
/* 房間資料：各區只要寫 springRoom({restBack:…}) */
const springRoom=o=>({name:"歇腳間",width:1170,ledge:"stone",bg:"rest-bg-room",bgBase:4,gaps:[],platforms:[],hints:[],bgm:"explore",
  steps:SPRING_STEPS.map(p=>({...p})),spring:true,things:[{type:"spring",id:"spring",x:585}],
  goal:"目標：在月光泉歇一會",intro:()=>"在月光泉前"+useHint()+"休息。踩著左邊的石台可以跳回去。",...o});

/* 人在泉前時老師把這一區關了：頂口那一頭進不去，照樣跳到頂口就改送回主幹（跟關區後讀檔同一個落腳處），不可以關在裡面 */
function springOut(room){
  const s=room.s,b=s.hero?.body;
  if(room.leaving||!b||b.bottom>PASSAGE.seam||b.velocity.y>0&&!b.blocked.up||Castle.isOpen(room.zoneId))return;
  const up=Castle.openings(room.key).find(o=>o.dir==="up");
  if(!up||Math.abs(b.center.x-up.x)>(up.w||PASSAGE.width)/2)return;
  room.leaving=true;
  const t=Castle.fallback();
  s.time.delayedCall(0,()=>Zones.enter(t.room,t.entry,{hp:s.hp,mana:s.mana}));
}
function springPart(room,d){
  const s=room.s,x=d.x,B=d.base,add=Phaser.BlendModes.ADD;
  const glow=(px,py,c,k,z)=>s.add.image(px,py,"dress-glow").setBlendMode(add).setTint(c).setScale(k).setDepth(z);
  s.add.ellipse(x,B+5,250,18,0x000000,.45).setDepth(3);
  if(s.textures.exists("rest-bg-font")){const im=s.add.image(x,B+8,"rest-bg-font").setOrigin(.5,1).setDepth(6.6);im.setScale(REST_FONT_H/im.height)}
  else{const g=s.add.graphics().setDepth(6.6);g.fillStyle(0x3b4060,1).fillRect(x-90,B-60,180,64).fillStyle(0x8fd0ff,1).fillEllipse(x,B-60,160,26)}
  /* 演出和選單借用 RestRoom 的做法，只換掉「記在哪一間」 */
  const t=Object.create(RestRoom.prototype);
  Object.assign(t,{s,flow:0,r:130,data:room.data,
    halo:glow(x,B-REST_FONT_H*.62,0x9fd0ff,5,6.5),beam:glow(x,B-230,0xbfe0ff,1,6.3).setScale(3.4,9),
    name:room.plate(x,B-REST_FONT_H-24,"月光泉"),
    mark:()=>s.hp<s.maxhp||s.mana<(s.maxMana||100)?"new":"seen",
    use:()=>t.drink(),
    drunk(){
      Castle.world().rest={zone:room.zoneId,room:room.key,id:Castle.roomDef(room.key).restId};
      SaveLamp.spring(); /* 喝過的泉水＝最近的存檔點 */
    },
    update:(time,dt)=>{t.shimmer(time,dt);springOut(room)}});
  t.name.setData("y0",t.name.y);
  Object.defineProperty(t,"busy",{get:()=>room.busy,set:v=>{room.busy=v}}); /* 喝水時整間房都停住 */
  return t;
}
