"use strict";
/* 旅誌密語 v1（45 字）；帶著城門解謎版地圖進度的是 v2（52 字，多 35 位元）；有大地圖進度的是 v3（60 字，契約第 11 節）；
   不只一區的細節要保住時用 v4（v3 再接 N 段區塊，每段 12 字，總長 60＋12N）。
   編號是存檔格式的一部分，只能在各表尾端增加，不能跟著資料檔或註冊表重排。 */
const PASS_ALPHABET="0123456789ABCDEFGHJKMNPQRSTVWXYZ",PASS_VERSION=1,PASS_ABILITY_OFFSET=4;
const PASS_JOBS=["builder","mechanic","appraiser"],PASS_FORMS=["wolf","mist","bat"];
const PASS_ROOMS=[
 ["pro-01",["clock","mirror","lamp","dovecote"],1],
 ["pro-02",["hall-desk","hall-tube","hall-counter","hall-box"],2],
 ["pro-03",["map-book","map-post","map-envelope","map-sign"],2],
 ["pro-04",["sort-green","sort-blue","sort-yellow","sort-red"],1],
 ["pro-05",["reply-letter","reply-quill","reply-slab","reply-rubbing"],1]
];
const PASS_SHARDS=["demo-bridge","demo-fence","demo-platform"];
const PASS_DROPS=[
 "o1","o2","o6","o7","o8","o9","o10","o11",
 "b-wind","b-iron","b-gold","b-spike","b-slip","b-star",
 "c-fire","c-gold","c-heart","c-thorn","c-book","c-moon","c-rage","c-phoenix",
 "a-frost","a-wind","a-blood","a-star","a-crown","a-compass",
 "w-builder-1","w-builder-2","w-builder-3","w-builder-4","w-builder-5","w-builder-6","w-builder-7",
 "w-mechanic-1","w-mechanic-2","w-mechanic-3","w-mechanic-4","w-mechanic-5","w-mechanic-6","w-mechanic-7",
 "w-appraiser-1","w-appraiser-2","w-appraiser-3","w-appraiser-4","w-appraiser-5","w-appraiser-6","w-appraiser-7"
];
const PASS_FIXED=["a-tower","o5","o3","c-lens","o4"];
const PASS_WEAR=[
 ["outfit",4,["o0","o1","o2","o3","o4","o5","o6","o7","o8","o9","o10","o11","o12"]],
 ["boots",3,["b0","b-moon","b-wind","b-iron","b-gold","b-spike","b-slip","b-star"]],
 ["charm",4,[null,"c-ask","c-fire","c-gold","c-lens","c-heart","c-thorn","c-book","c-moon","c-rage","c-phoenix","c-scout"]],
 ["aura",4,[null,"a-tower","a-frost","a-forge","a-wind","a-blood","a-star","a-crown","a-compass","a-atlas"]]
];
const PASS_WEAPONS=[
 ["w-builder-0","w-builder-1","w-builder-2","w-builder-3","w-builder-4","w-builder-5","w-builder-6","w-builder-7"],
 ["w-mechanic-0","w-mechanic-1","w-mechanic-2","w-mechanic-3","w-mechanic-4","w-mechanic-5","w-mechanic-6","w-mechanic-7"],
 ["w-appraiser-0","w-appraiser-1","w-appraiser-2","w-appraiser-3","w-appraiser-4","w-appraiser-5","w-appraiser-6","w-appraiser-7"]
];
/* v90 第 1 章的裝備：v1 的 209 位元已經用滿、改長度舊密語就讀不了，所以另接一段「裝備區塊」（用到才接，長度跟 v4 區塊一樣）：
   區號 15（保留，不會有第 15 區）＋擁有 24 位元（PASS_EXTRA 的順序）＋穿著 4×5 位元（部位順序同 PASS_WEAR；0＝沒穿這裡的，n＝第 n 件）＋壁龕 10 位元＋保底高位 1 位元（bit 58，+8）＋保留 1 位元（bit 59）。
   PASS_EXTRA 只能往後接 */
const PASS_EXTRA=["a-cairn","o13","b-cobble","c-nameplate","o14","a-gild","o15","b-colossus","c-core","c-tally","b-cloister","a-ossuary"];
const PASS_EXTRA_NO=15,PASS_EXTRA_SLOTS=24;
/* v97 升級強化與淬鍊：「成長區塊」，區號 0（區域從 1 起算，永遠用不到 0），排在裝備區塊前面。用到才接，沒用到的密語跟以前一模一樣。
   內容＝強化 4×2 位元（5／10／15／20 級；0 沒選、1＝a、2＝b）＋PASS_TEMPER 每件 2 位元（淬鍊 0～2）；切成 56 位元一段，尾端整段是 0 就不接。PASS_TEMPER 只能往後接 */
const PASS_TEMPER=["o1","o2","o3","o4","o5","o6","o7","o8","o9","o10","o11","b-moon","b-wind","b-iron","b-gold","b-spike","b-slip","b-star",
 "c-ask","c-fire","c-lens","c-heart","c-thorn","c-book","c-moon","c-rage","c-phoenix","a-tower","a-frost","a-forge","a-wind","a-blood","a-star","a-crown","a-compass","c-scout","o12","a-atlas",
 "w-builder-1","w-builder-2","w-builder-3","w-builder-4","w-builder-5","w-builder-6","w-builder-7",
 "w-mechanic-1","w-mechanic-2","w-mechanic-3","w-mechanic-4","w-mechanic-5","w-mechanic-6","w-mechanic-7",
 "w-appraiser-1","w-appraiser-2","w-appraiser-3","w-appraiser-4","w-appraiser-5","w-appraiser-6","w-appraiser-7",
 "a-cairn","o13","b-cobble","c-nameplate","o14","a-gild","o15","b-colossus","c-core","c-tally","b-cloister","a-ossuary"];
const PASS_GROW_NO=0,PASS_GROW_PICKS=[5,10,15,20];
const PASS_LIMIT=4095, PASS_DATA_BITS=209;
/* v2 多帶的地圖進度：已解開的機關（25 格，已用滿）、三把鑰匙、寶箱。一樣只能在尾端加 */
const PASS_FLAGS=["bridge","gate","tower1","tower2","tower2-fight","tower3","water1","water2","water2-fight","water3",
 "belfry1","belfry2","belfry2-fight","belfry3","reply","engine1","engine2-chain","engine2","engine2-fight","engine3-lock","engine3",
 "well-open","cut-water","cut-tower","cut-belfry"],PASS_FLAG_SLOTS=25;
const PASS_KEYS=["drop","moon","bell"],PASS_CHESTS=["court-chest","tower-chest","tower-sky","water-chest","belfry-chest","belfry-sky","engine-chest"];
const PASS_SHORT={drop:"water",moon:"tower",bell:"belfry"},PASS_WORLD_BITS=PASS_FLAG_SLOTS+PASS_KEYS.length+PASS_CHESTS.length;
/* ---- v3 ＝ v1 的 209 位元（版號改 3）＋大地圖 85 位元：先填滿 v1 留空的兩段（共 10），其餘 75 接在後面 ---- */
const PASS_SPARE=[[198,4],[203,6]],PASS_EXT_BITS=85,PASS_V3_BITS=PASS_DATA_BITS+75;
/* 每張表能放幾格；放不下就是測試失敗，不可以默默截掉 */
const PASS_SLOTS={milestones:6,rests:15,echoes:6,hub:9,zones:15,flags:28,keys:4,chests:8,rooms:16};
/* v4 每段區塊＝區號 4＋機關 28＋鑰匙 4＋寶箱 8＋房間 16＝60 位元（12 字），欄位寬度就是 PASS_SLOTS */
const PASS_BLOCK_BITS=4+PASS_SLOTS.flags+PASS_SLOTS.keys+PASS_SLOTS.chests+PASS_SLOTS.rooms;
const PASS_DETAIL=[["solved","flags"],["keys","keys"],["chests","chests"],["seen","rooms"]]; /* [存檔欄位, 表]，順序就是位元順序 */
const PASS_MILESTONES=["pro:50","pro:80","pro:100","ch1:50","ch1:80","ch1:100"],
 PASS_MILESTONE_GEAR={"c-scout":"pro:50",o12:"pro:80","a-atlas":"pro:100","c-tally":"ch1:50","b-cloister":"ch1:80","a-ossuary":"ch1:100"};
const PASS_RESTS=[["pro-01","court-rest","court-rest"],["trunk","rest","rest-hall"],["trunk","trunk-upper","trunk-rest"],["ch1","ch1-rest","ch1-rest-spring"]]; /* [區, 房, 歇腳點]；編號從 1，0＝沒有 */
const PASS_ECHOES=["echo-court","echo-trunk","echo-ch1"];
/* 沒有機關的共用區：走過哪幾房，一間一位元 */
const PASS_HUB_BEFORE_ABILITY=7;
const PASS_HUB=[["trunk","trunk-hall"],["trunk","trunk-east"],["trunk","trunk-upper"],["trunk","trunk-west"],["trunk","rest"],["trunk","trial-field"],["cloud-pier","cloud-pier"]];
/* 主幹沒有自己的細節區塊：壁龕寶箱記在裝備區塊尾端（10 格），其後接 1 位元保底高位（bit 58）與 1 位元保留（bit 59） */
const PASS_TRUNK_CHESTS=["trunk-bat","trunk-wolf"],PASS_TRUNK_SLOTS=10,PASS_DRY_HI_AT=4+PASS_EXTRA_SLOTS+PASS_WEAR.length*5+PASS_TRUNK_SLOTS;
const PASS_CITY_ROOMS=["bridge","court","square","belfry1","belfry2","belfry3","tower1","tower2","tower3","water1","water2","water3","engine1","engine2","engine3","court-rest"];
const PASS_CITY_MAIN=PASS_CITY_ROOMS.slice(0,15); /* 通關一定走過的（歇腳間不算） */
/* 有機關的區：密語只帶得走其中一區的細節（區號＝這張表第幾個，從 1）。main＝通關一定走過的房間 */
const PASS_HALL_ROOMS=["hall-1","hall-2","hall-3","hall-4","hall-5","hall-6","hall-7","hall-8","hall-9","hall-10","hall-r1","hall-r2","hall-r3","hall-r4"];
const PASS_MAP_ROOMS=["map-1","map-2","map-3","map-4","map-5","map-6","map-7","map-8","map-9","map-10","map-r1","map-r2","map-r3","map-r4"];
const PASS_SORT_ROOMS=["sort-1","sort-2","sort-3","sort-4","sort-5","sort-6","sort-7","sort-8","sort-9","sort-10","sort-r1","sort-r2","sort-r3","sort-r4"];
const PASS_REPLY_ROOMS=["reply-1","reply-2","reply-3","reply-4","reply-5","reply-6","reply-7","reply-8","reply-9","reply-10","reply-r1","reply-r2","reply-r3","reply-r4"];
const passRooms=(prefix,n)=>Array.from({length:n},(_,i)=>prefix+"-"+(i+1));
const PASS_CH1_ROOMS=["ch1-lift","ch1-fork","ch1-rest","ch1-ante","ch1-boss"];
const PASS_ZONES=[{id:"pro-01",name:"城門",stage:"pro-01",flags:PASS_FLAGS,keys:PASS_KEYS,chests:PASS_CHESTS,short:PASS_SHORT,rooms:PASS_CITY_ROOMS,main:PASS_CITY_MAIN},
 {id:"pro-02",name:"信使大廳",stage:"pro-02",flags:["hall-2","hall-3","hall-4","hall-5","hall-ambush","hall-pipe","hall-7","hall-8","hall-short","hall-wall","hall-bird","hall-r3"],keys:[],chests:["hall-post-chest","hall-lift-chest","hall-mist-chest","hall-r1-chest","hall-r2-chest","hall-r3-chest","hall-r4-chest","hall-4-chest"],short:{},
  /* 舊的短密語沒帶細節時，只推得出當時就有的那幾樣（v94 的裂牆與新寶箱不算拿過） */
  implied:{solved:["hall-2","hall-3","hall-4","hall-5","hall-ambush","hall-pipe","hall-7","hall-8","hall-short"],chests:["hall-post-chest","hall-lift-chest","hall-mist-chest"]},flagShort:{"hall-short":"trunk"},rooms:PASS_HALL_ROOMS,main:PASS_HALL_ROOMS.slice(0,9)},
 {id:"pro-03",name:"地圖室",stage:"pro-03",flags:["map-2","map-3","map-4","map-5","map-ambush","map-7","map-8","trunk","map-web","map-wall"],keys:[],chests:["map-c1","map-c2","map-c3","map-r1-chest","map-r2-chest","map-r3-chest","map-r4-chest","map-4-chest"],short:{},flagShort:{"trunk":"trunk"},
  implied:{solved:["map-2","map-3","map-4","map-5","map-ambush","map-7","map-8","trunk"],chests:["map-c1","map-c2","map-c3"]},rooms:PASS_MAP_ROOMS,main:PASS_MAP_ROOMS.slice(0,9)},
 {id:"pro-04",name:"分揀室",stage:"pro-04",flags:["sort-2","sort-3","sort-4","sort-5","sort-ambush","sort-7","sort-8","sort-short","sort-wall"],keys:[],chests:["sort-vent-chest","sort-r1-chest","sort-r2-chest","sort-r3-chest","sort-r4-chest","sort-4-chest"],short:{},
  implied:{solved:["sort-2","sort-3","sort-4","sort-5","sort-ambush","sort-7","sort-8","sort-short"],chests:["sort-vent-chest"]},flagShort:{"sort-short":"trunk"},rooms:PASS_SORT_ROOMS,main:PASS_SORT_ROOMS.slice(0,9)},
 {id:"pro-05",name:"回信室",stage:"pro-05",flags:["reply-2","reply-3","reply-4","reply-5","reply-ambush","reply-7","reply-8","reply-short","reply-wall","reply-hatch"],keys:[],chests:["reply-c1","reply-c2","reply-c3","reply-r1-chest","reply-r2-chest","reply-r3-chest","reply-r4-chest","reply-4-chest"],short:{},
  implied:{solved:["reply-2","reply-3","reply-4","reply-5","reply-ambush","reply-7","reply-8","reply-short"],chests:["reply-c1","reply-c2","reply-c3"]},flagShort:{"reply-short":"trunk"},rooms:PASS_REPLY_ROOMS,main:PASS_REPLY_ROOMS.slice(0,9)},
 /* v90 第 1 章。這幾區沒有「點亮」紀錄（stage 不會出現在 lit），有進度就一律帶細節 */
 {id:"ch1",name:"石骨迴廊",stage:"ch1",flags:["nameless"],keys:[],chests:[],short:{},rooms:PASS_CH1_ROOMS,main:PASS_CH1_ROOMS},
 {id:"ch1-stack",name:"疊石庭",stage:"ch1-stack",flags:["stack-2","stack-3","stack-4","stack-5","stack-6","stack-7","stack-8","stack-guard","stack-title"],keys:[],chests:["stack-secret","stack-r1-chest","stack-r2-chest","stack-4-chest","stack-7-chest"],implied:{chests:["stack-secret"]},short:{},flagShort:{"stack-guard":"trunk"},rooms:[...passRooms("stack",10),"stack-r1","stack-r2"],main:passRooms("stack",9)},
 {id:"ch1-frames",name:"懸門畫廊",stage:"ch1-frames",flags:["frames-2","frames-3","frames-4","frames-5","frames-ambush","frames-7","frames-8","frames-guard","trunk","frames-blank"],keys:[],chests:["frames-c1","frames-r1-chest","frames-r2-chest","frames-4-chest","frames-7-chest","frames-blank-chest"],implied:{chests:["frames-c1"]},short:{},flagShort:{"frames-8":"trunk"},rooms:[...passRooms("frames",10),"frames-r1","frames-r2"],main:passRooms("frames",9)},
 {id:"ch1-giant",name:"石巨人之廳",stage:"ch1-giant",flags:["giant-2","giant-3","giant-4","giant-5","giant-ambush","giant-7","giant-8","giant-guard"],keys:[],chests:["giant-chest","giant-r1-chest","giant-r2-chest","giant-4-chest","giant-7-chest"],implied:{chests:["giant-chest"]},short:{},flagShort:{"giant-8":"trunk"},rooms:[...passRooms("giant",10),"giant-r1","giant-r2"],main:passRooms("giant",9)}];
const PASS_LENGTHS=[PASS_DATA_BITS,PASS_DATA_BITS+PASS_WORLD_BITS,PASS_V3_BITS].map(n=>(n+16)/5); /* [v1, v2, v3] 的字數；v4＝v3 字數＋12×區塊數 */
const PASS_GROW_MAX=Math.ceil((PASS_GROW_PICKS.length+PASS_TEMPER.length)*2/(PASS_BLOCK_BITS-4)); /* 成長區塊最多幾段 */
/* 字數對應舊版 1～4 或新版 5～8 的版型；不是合法長度回 0。 */
function passVersionOf(length){
 const fixed=PASS_LENGTHS.indexOf(length);if(fixed>=0)return PASS_VERSION+fixed;
 const blocks=(length-PASS_LENGTHS[2])/(PASS_BLOCK_BITS/5);
 return Number.isInteger(blocks)&&blocks>0&&blocks<PASS_SLOTS.zones+PASS_GROW_MAX?4:0
}
/* v3 沒帶到細節的區，讀回來推得的狀態：通關＝機關解完、寶箱拿過、主線走過；沒通關＝什麼都沒有 */
const passImplied=(z,lit)=>lit?{solved:z.implied?.solved||z.flags,keys:z.keys,chests:z.implied?.chests||z.chests,seen:z.main}:{solved:[],keys:[],chests:[],seen:[]};
function passDiffers(z,w,lit){
 const base=passImplied(z,lit);
 return PASS_DETAIL.some(([key,table])=>z[table].some(id=>!!w[key]?.includes(id)!==base[key].includes(id)))
}
const passInvalid=()=>{throw Error("密語內的冒險進度互相矛盾。")};
const passNewer=()=>{throw Error("這組密語是新版遊戲產生的，請重新整理更新後再讀一次。")};
function passBits(n,w){return n.toString(2).padStart(w,"0")}
function passCrc(bits){
 let crc=0xffff;
 for(const b of bits){const feedback=(crc>>>15)^Number(b);crc=(crc<<1)&0xffff;if(feedback)crc^=0x1021}
 return crc
}
function passGroup(code){return code.match(/.{1,5}/g).join("-")}
function passText(bits){
 return bits.match(/.{5}/g).map(word=>PASS_ALPHABET[parseInt(word,2)]).join("")
}
function passCanWear(id,c){
 if(id===null)return true;
 const g=gearById(id);
 if(!g)return false;
 if(g.base)return true;
 if(g.room)return c.equipment.some(it=>it.room===g.room)&&c.lit.includes(g.room);
 if(id==="b-moon")return abilityOwned("airJump",c);
 if(id==="a-forge")return c.boss<=0;
 if(PASS_MILESTONE_GEAR[id])return !!c.castle?.rewards?.includes(PASS_MILESTONE_GEAR[id]); /* 地圖探索獎勵：只認領過的紀錄，試穿不算 */
 return c.loot.own.includes(id)
}
/* 短密語（v1／v2）讀回來時，大地圖推得出來的「走過的房間」：通關＝主線全走過；沒通關照解過的機關推 */
function passDerivedSeen(lit,solved){
 return lit?PASS_CITY_MAIN:solved?.includes("bridge")?["bridge","court",...solved.filter(f=>/\d$/.test(f))]:[]
}
/* 有短密語帶不走的大地圖紀錄才用 60 字；大地圖沒開、又沒領過獎勵時照舊 */
function passNeedsV3(c,city){
 const cw=c.castle;
 if(!cw)return false;
 if(cw.rewards?.length||cw.echoes?.length)return true;
 if(typeof CASTLE==="undefined"||!CASTLE.on)return false;
 if(cw.rest)return true;
 const known=passDerivedSeen(c.lit.includes("pro-01"),city?.solved);
 return Object.entries(cw.zones||{}).some(([id,z])=>(z.seen||[]).some(r=>id!=="pro-01"||!known.includes(r)))
}
/* v3 的 85 位元；blocks＝v4 才接上的區塊（用不到就是空字串）；lost＝帶不走的東西（匯出畫面用白話列出） */
function passCastleBits(c,city){
 const cw=c.castle||{},lost=[];
 const save=id=>{
  if(cw.zones?.[id])return cw.zones[id];
  if(id==="pro-01"&&(!c.castle||city)){
   const lit=c.lit.includes("pro-01"),solved=[...(city?.solved||[])],keys=[...(city?.keys||[])],chests=[...(city?.chests||[])];
   const seen=[...new Set([...(city?.seen||[]),...passDerivedSeen(lit,solved)])];
   return lit||solved.length||keys.length||chests.length||seen.length?{solved,keys,chests,seen}:null;
  }
  const z=PASS_ZONES.find(x=>x.id===id);
  return z&&c.lit.includes(z.stage)?passImplied(z,true):null;
 };
 const busy=z=>{const w=save(z.id);return !!w&&["solved","keys","chests","seen"].some(k=>w[k]?.length)};
 const withData=PASS_ZONES.filter(busy);
 /* v3 本身帶一區的細節：挑第一個「推不出來」的區；其餘推不出來的各接一段區塊（依區號由小到大）。
    只看進度本身、不看人站在哪，同一份進度只有一種密語 */
 const differ=withData.filter(z=>passDiffers(z,save(z.id),c.lit.includes(z.stage))),pick=differ[0]||withData[0];
 const detail=(z,w)=>PASS_DETAIL.map(([key,table])=>Array.from({length:PASS_SLOTS[table]},(_,i)=>i<(z?.[table].length||0)&&w[key]?.includes(z[table][i])?"1":"0").join("")).join("");
 const blocks=differ.slice(1).map(z=>passBits(PASS_ZONES.indexOf(z)+1,4)+detail(z,save(z.id))).join("");
 const listed=new Set([...PASS_HUB.map(([z])=>z),...PASS_ZONES.map(z=>z.id)]);
 /* v94 城門跑圖房放不進固定 16 格的房間表：走過的紀錄和新寶箱帶不走 */
 if(cw.zones?.["pro-01"]?.seen?.some(id=>!PASS_CITY_ROOMS.includes(id))||cw.zones?.["pro-01"]?.chests?.some(id=>!PASS_CHESTS.includes(id)))lost.push("城門跑圖房走過的紀錄和新寶箱");
 /* v97 其他區的探索場地也一樣放不進去（城門那一塊算在上面那一句裡） */
 if(typeof FIELD_BLOCKS!=="undefined"&&FIELD_BLOCKS.some(F=>{const id=Castle.zoneOf(F.room),w=cw.zones?.[id];return id!=="pro-01"&&!!w&&(w.seen?.includes(F.room)||F.chests.some(c=>w.chests?.includes(c)))}))lost.push("探索場地走過的紀錄和寶箱");
 for(const [id,w] of Object.entries(cw.zones||{}))if(!listed.has(id)&&w.seen?.length)lost.push("「"+(typeof Castle!=="undefined"&&Castle.zone(id)?.name||id)+"」走過的房間");
 let bits="";
 const put=(n,w=1)=>{bits+=passBits(Number(n),w)};
 const mask=(list,slots,on)=>{for(let i=0;i<slots;i++)put(i<list.length&&!!on(list[i]))};
 mask(PASS_MILESTONES,PASS_SLOTS.milestones,m=>cw.rewards?.includes(m));
 put(1+PASS_RESTS.findIndex(([z,r,id])=>cw.rest&&cw.rest.zone===z&&cw.rest.room===r&&cw.rest.id===id),4);
 mask(PASS_ECHOES,PASS_ECHOES.length,e=>cw.echoes?.includes(e));
 for(const key of PASS_FORMS)put(abilityOwned(key,c));
 const seen=([z,r])=>cw.zones?.[z]?.seen?.includes(r);
 mask(PASS_HUB,PASS_HUB_BEFORE_ABILITY,seen);
 put(abilityOwned("airJump",c));
 mask(PASS_HUB.slice(PASS_HUB_BEFORE_ABILITY),PASS_SLOTS.hub-PASS_HUB_BEFORE_ABILITY-1,seen);
 const w=pick&&save(pick.id);
 put(pick?PASS_ZONES.indexOf(pick)+1:0,4);
 bits+=detail(pick,w||{});
 return {bits,blocks,lost}
}
/* v3／v4 解回大地圖進度。只收匯出時寫得出來的樣子：認不得的編號、表尾之後的位元＝新版遊戲多出來的東西，
   整組不讀、請玩家更新（默默略過會把那一區的進度蓋掉） */
function passCastleRead(ext,c,more="",abilities=false){
 let i=0;
 const get=(w=1)=>{const n=parseInt(ext.slice(i,i+w),2);i+=w;return n};
 const mask=(list,slots)=>{const out=[];for(let n=0;n<slots;n++)if(get()){if(n>=list.length)passNewer();out.push(list[n])}return out};
 const pickOne=list=>{const no=get(4);if(no>list.length)passNewer();return no?list[no-1]:null};
 const rewards=mask(PASS_MILESTONES,PASS_SLOTS.milestones),spot=pickOne(PASS_RESTS),zones={};
 const echoes=mask(PASS_ECHOES,abilities?PASS_ECHOES.length:PASS_SLOTS.echoes);
 if(abilities)for(const key of PASS_FORMS)c.relics[key]=!!get();
 const zone=id=>zones[id]||(zones[id]={here:"",safe:"",solved:[],keys:[],chests:[],short:[],seen:[],log:{}});
 for(const [z,r] of mask(PASS_HUB,abilities?PASS_HUB_BEFORE_ABILITY:PASS_SLOTS.hub))zone(z).seen.push(r);
 if(abilities){
  c.relics.airJump=!!get();
  for(const [z,r] of mask(PASS_HUB.slice(PASS_HUB_BEFORE_ABILITY),PASS_SLOTS.hub-PASS_HUB_BEFORE_ABILITY-1))zone(z).seen.push(r);
 }
 const pick=pickOne(PASS_ZONES),pickNo=PASS_ZONES.indexOf(pick)+1,details=new Map();
 if(pick){const d={};for(const [key,table] of PASS_DETAIL)d[key]=mask(pick[table],PASS_SLOTS[table]);details.set(pick,d)}
 /* 區塊：區號要接在前一段後面（不重複、由小到大）、表裡認得、跟推得的不一樣 */
 for(let p=0,prev=pickNo;p<more.length;p+=PASS_BLOCK_BITS){
  const no=parseInt(more.slice(p,p+4),2),z=PASS_ZONES[no-1],d={};
  if(!pick||no<=prev)passInvalid();
  if(!z)passNewer();
  prev=no;
  let q=p+4;
  for(const [key,table] of PASS_DETAIL){
   const slots=PASS_SLOTS[table],on=[...more.slice(q,q+slots)];q+=slots;
   if(on.some((bit,n)=>bit==="1"&&n>=z[table].length))passNewer();
   d[key]=z[table].filter((id,n)=>on[n]==="1")
  }
  if(!passDiffers(z,d,c.lit.includes(z.stage)))passInvalid();
  details.set(z,d)
 }
 for(const z of PASS_ZONES){
  const lit=c.lit.includes(z.stage),d=details.get(z);
  if(d)Object.assign(zone(z.id),d,{short:d.keys.map(k=>z.short[k]).filter(Boolean),here:z.id==="pro-01"&&!lit&&d.solved.includes("bridge")?"court":""});
  /* 通關但沒帶細節：照推得的狀態補齊（寶箱當作拿過，才不會重領） */
  else if(lit){const base=passImplied(z,true);Object.assign(zone(z.id),{solved:[...base.solved],keys:[...base.keys],chests:[...base.chests],short:Object.values(z.short),seen:[...base.seen]})} /* v94：後來才加的旗標和寶箱（implied 沒列）不算拿過 */
  /* 捷徑旗標由解開的機關推回（沒有鑰匙的區） */
  for(const [flag,short] of Object.entries(z.flagShort||{}))if(zones[z.id]?.solved.includes(flag)&&!zones[z.id].short.includes(short))zones[z.id].short.push(short);
 }
 /* 大廳的地板裂口不佔位元：下過第 1 章就是看過了，不重演 */
 if(zones.ch1?.seen.length)zone("trunk").solved.push("ch1-crack");
 return {v:1,zone:"trunk",room:"trunk-hall",entry:"",rest:spot?{zone:spot[0],room:spot[1],id:spot[2]}:null,echoes,rewards,zones}
}
function passGrowth(hero,loot){
 let payload=PASS_GROW_PICKS.map(at=>passBits(hero.picks?.[at]==="a"?1:hero.picks?.[at]==="b"?2:0,2)).join("")+PASS_TEMPER.map(id=>passBits(loot.temper?.[id]||0,2)).join("");
 const size=PASS_BLOCK_BITS-4,chunks=[];
 payload=payload.padEnd(Math.ceil(payload.length/size)*size,"0");
 for(let p=0;p<payload.length;p+=size)chunks.push(payload.slice(p,p+size));
 while(chunks.length&&!chunks.at(-1).includes("1"))chunks.pop();
 return chunks.map(chunk=>passBits(PASS_GROW_NO,4)+chunk).join("")
}
/* 從尾端把成長區塊拿下來；rest＝剩下的區域區塊 */
function passGrowthRead(more){
 let rest=more,payload="";
 while(rest.length>=PASS_BLOCK_BITS&&parseInt(rest.slice(-PASS_BLOCK_BITS,4-PASS_BLOCK_BITS),2)===PASS_GROW_NO){
  payload=rest.slice(4-PASS_BLOCK_BITS)+payload;rest=rest.slice(0,-PASS_BLOCK_BITS)
 }
 const picks={},temper={};
 if(payload){
  if(!payload.slice(-(PASS_BLOCK_BITS-4)).includes("1"))passInvalid();
  for(let i=0;i*2<payload.length;i++){
   const n=parseInt(payload.slice(i*2,i*2+2),2);
   if(!n)continue;
   const at=PASS_GROW_PICKS[i],id=PASS_TEMPER[i-PASS_GROW_PICKS.length];
   if(n>2)passInvalid(); /* 3 從來寫不出來 */
   if(!at&&!id)passNewer();
   if(at)picks[at]=n===1?"a":"b";else temper[id]=n
  }
 }
 return {rest,picks,temper}
}
function encodePass(state){
 /* 自動存檔可能是舊版寫的：缺的欄位先照讀檔的規則補齊；相依欄位寫成解得回來的樣子 */
 const raw=state.classes?.[state.cls]||state,b=blankClass();
 const c={...b,...raw,abilityVersion:raw.abilityVersion,loot:validLoot(raw.loot),hero:validHero({...raw.hero}),quest:validQuest(raw.quest),study:validStudy(raw.study),
  relicLevels:{...b.relicLevels,...raw.relicLevels}};
 c.lit=validLit(c.lit);
 migrateAbilities(c,{...raw,castle:raw.castle||state.castle});
 const done=c.lit.length===PASS_ROOMS.length,stages=!done?[]:c.boss<=0?[0,1,2]:validBossStages(c.bossStages);
 c.boss=100-stages.reduce((n,k)=>n+BOSS_PHASE_DMG[k],0); /* 密語只記三個階段，裝備能不能穿也照這個算 */
 const loot=c.loot,report=[];
 const count=(n,label)=>{if(n>PASS_LIMIT)report.push(label+"最多保留 "+PASS_LIMIT+" 片");return Math.min(PASS_LIMIT,Math.max(0,Math.floor(n)||0))};
 let bits="";
 const put=(n,w=1)=>{bits+=passBits(Number(n),w)};
 const w=c.castle?.zones?.["pro-01"]||c.quest["pro-01"]?.world,mapped=!!(w&&(w.solved.length||w.keys.length||w.chests.length));
 const dryMax=typeof LOOT!=="undefined"?LOOT.pity:12,dryVal=Math.min(dryMax,Math.max(0,Math.floor(loot.dry)||0)),dryHi=dryVal>>3;
 const extraOwn=PASS_EXTRA.map(id=>loot.own.includes(id)),extraWear=PASS_WEAR.map(([slot])=>{const id=loot.wear[slot];return PASS_EXTRA.includes(id)&&passCanWear(id,c)?PASS_EXTRA.indexOf(id)+1:0});
 const niches=Array.from({length:PASS_TRUNK_SLOTS},(_,i)=>c.castle?.zones?.trunk?.chests?.includes(PASS_TRUNK_CHESTS[i])?"1":"0").join("");
 const gear=extraOwn.some(Boolean)||extraWear.some(Boolean)||niches.includes("1")||dryHi?passBits(PASS_EXTRA_NO,4)+Array.from({length:PASS_EXTRA_SLOTS},(_,i)=>extraOwn[i]?"1":"0").join("")+extraWear.map(n=>passBits(n,5)).join("")+niches+String(dryHi)+"0":"";
 const grow=passGrowth(c.hero,loot);
 const full=c.castle?passCastleBits(c,w):null,v3=passNeedsV3(c,w)||!!full?.blocks||!!gear||!!grow,map=v3?full||passCastleBits(c,w):null;
 if(map?.lost.length)report.push("帶不走："+map.lost.join("、"));
 put(PASS_ABILITY_OFFSET+(map?.blocks||gear||grow?4:v3?3:mapped?2:1),4);put(Math.max(0,PASS_JOBS.indexOf(state.job)),2);put(state.gender==="男版");
 put(!!state.tutorialDone);put(!!c.jobPass);
 for(const [id] of PASS_ROOMS)put(c.lit.includes(id));
 for(let i=0;i<3;i++)put(stages.includes(i));
 put(done&&!!c.bossShardGranted);
 for(const [id] of PASS_ROOMS)put(c.lit.includes(id)&&c.equipment.some(it=>it.room===id));
 let xp=c.hero.xp;
 for(let lv=1;lv<c.hero.lv;lv++)xp+=heroNeed(lv);
 put(xp,12);
 for(const [id,props] of PASS_ROOMS){
  const q=c.quest[id]||{};
  put(!!q.talk);
  for(const prop of props)put(!!q.found?.includes(prop));
  put(!!q.pass);put(Math.min(3,q.lose||0),2)
 }
 for(const key of PASS_FORMS)put((c.relicLevels[key]||1)-1,2);
 put(count(c.moonShards,"月光碎片"),12);
 for(const id of PASS_SHARDS)put(c.shardsCollected.includes(id));
 for(const id of PASS_DROPS)put(loot.own.includes(id));
 for(let i=0;i<PASS_JOBS.length;i++){
  const id=loot.wear.weapon[PASS_JOBS[i]];
  put(passCanWear(id,c)?Math.max(0,PASS_WEAPONS[i].indexOf(id)):0,3)
 }
 for(const [slot,width,ids] of PASS_WEAR){
  const id=loot.wear[slot];put(passCanWear(id,c)?Math.max(0,ids.indexOf(id)):0,width)
 }
 put(count(loot.scraps,"鍛造碎片"),12);put(dryVal&7,3);
 for(const [id,,pages] of PASS_ROOMS)for(let i=0;i<pages;i++){
  const first=c.study[id]?.first[i];
  put(typeof first==="boolean");put(first===true)
 }
 if(v3)bits+=map.bits.slice(0,4);else for(const key of ABILITY_KEYS)put(abilityOwned(key,c));
 put(!!c.hallChest);
 if(v3)bits+=map.bits.slice(4);else put(0,6);
 if(!v3&&mapped){
  for(let i=0;i<PASS_FLAG_SLOTS;i++)put(w.solved.includes(PASS_FLAGS[i]));
  for(const k of PASS_KEYS)put(w.keys.includes(k));
  for(const id of PASS_CHESTS)put(w.chests.includes(id));
 }
 if(map)bits+=map.blocks+grow+gear;
 return {code:passGroup(passText(bits+passBits(passCrc(bits),16))),report}
}
function decodePass(input){
 const code=String(input).toUpperCase().replace(/[\s-]+/g,"").replace(/O/g,"0").replace(/[IL]/g,"1");
 const expected=passVersionOf(code.length);
 if(!expected||[...code].some(c=>!PASS_ALPHABET.includes(c)))throw Error("密語的字數不對，或混進了認不得的字。請對照原本的密語，一組一組檢查（一組 5 個字）。");
 const bits=[...code].map(c=>passBits(PASS_ALPHABET.indexOf(c),5)).join(""),size=bits.length-16;
 let i=0;
 const get=(w=1)=>{const n=parseInt(bits.slice(i,i+w),2);i+=w;return n};
 const version=get(4),abilities=version===expected+PASS_ABILITY_OFFSET;
 if(version!==expected&&!abilities)throw Error("這個版本的密語無法讀取。");
 if(passCrc(bits.slice(0,size))!==parseInt(bits.slice(size),2))throw Error("密語檢查未通過，請核對抄寫的字。");
 const invalid=passInvalid;
 const job=PASS_JOBS[get(2)],gender=get()?"男版":"女版",tutorialDone=!!get(),c=blankClass();
 if(!job)invalid();
 /* 裝備區塊固定在最後一段；先取出來，穿戴檢查要知道擁有哪些 */
 const more=bits.slice(PASS_V3_BITS,size),tail=expected===4?more.slice(-PASS_BLOCK_BITS):"";
 const gear=tail&&parseInt(tail.slice(0,4),2)===PASS_EXTRA_NO?tail:"";
 const growth=passGrowthRead(gear?more.slice(0,-PASS_BLOCK_BITS):more);
 const v3=expected>=3,ext=v3?PASS_SPARE.map(([at,w])=>bits.slice(at,at+w)).join("")+bits.slice(PASS_DATA_BITS,PASS_V3_BITS):"";
 if(v3)c.castle={rewards:PASS_MILESTONES.filter((m,n)=>ext[n]==="1")}; /* 穿戴檢查要先知道領過哪幾件 */
 c.jobPass=!!get();
 for(const [id] of PASS_ROOMS)if(get())c.lit.push(id);
 for(let n=0;n<3;n++)if(get())c.bossStages.push(n);
 c.bossShardGranted=!!get();
 if((c.bossStages.length||c.bossShardGranted)&&c.lit.length!==5)invalid();
 c.boss=100-c.bossStages.reduce((n,k)=>n+BOSS_PHASE_DMG[k],0);
 for(let n=0;n<PASS_ROOMS.length;n++)if(get()){
  const [id]=PASS_ROOMS[n],g=gearById(PASS_FIXED[n]);
  if(!c.lit.includes(id))invalid();
  c.equipment.push({slot:g.slot,name:g.name,room:id})
 }
 const xp=get(12);
 if(xp>3040)invalid();
 addHeroXp(c.hero,xp,HERO_LEVEL.max);
 for(const [id,props] of PASS_ROOMS){
  const talk=!!get(),found=props.filter(()=>get()),pass=!!get(),lose=get(2);
  if(talk||found.length||pass||lose)c.quest[id]={talk,found,pass,lose,answered:0};
  const r=QUEST_ROOMS[id];
  for(const p of r.props)if(found.includes(p.id))c.clues.push((r.cluePrefix||r.name+"・")+p.note)
 }
 for(const key of PASS_FORMS){const lv=get(2)+1;if(lv>3)invalid();c.relicLevels[key]=lv}
 c.moonShards=get(12);c.shardsCollected=PASS_SHARDS.filter(()=>get());
 c.loot.own=PASS_DROPS.filter(()=>get());
 const dryMax=typeof LOOT!=="undefined"?LOOT.pity:12,trunkTail=4+PASS_EXTRA_SLOTS+PASS_WEAR.length*5,dryHi=gear?Number(gear[PASS_DRY_HI_AT]==="1"):0;
 const extraOwn=[...gear.slice(4,4+PASS_EXTRA_SLOTS)],extraWear=PASS_WEAR.map((_,i)=>parseInt(gear.slice(4+PASS_EXTRA_SLOTS+i*5,9+PASS_EXTRA_SLOTS+i*5)||"0",2));
 if(gear){
  if(extraOwn.some((bit,n)=>bit==="1"&&n>=PASS_EXTRA.length)||extraWear.some(n=>n>PASS_EXTRA.length)||gear.slice(trunkTail+PASS_TRUNK_CHESTS.length,PASS_DRY_HI_AT).includes("1")||gear.slice(PASS_DRY_HI_AT+1).includes("1"))passNewer();
  if(!extraOwn.includes("1")&&!extraWear.some(Boolean)&&!gear.slice(trunkTail,PASS_DRY_HI_AT).includes("1")&&!dryHi)invalid();
  c.loot.own.push(...PASS_EXTRA.filter((_,n)=>extraOwn[n]==="1"));
 }
 for(let n=0;n<PASS_JOBS.length;n++){
  const id=PASS_WEAPONS[n][get(3)];
  if(!passCanWear(id,c))invalid();c.loot.wear.weapon[PASS_JOBS[n]]=id
 }
 for(const [k,[slot,width,ids]] of PASS_WEAR.entries()){
  const no=get(width);let id=ids[no];
  if(extraWear[k]){id=PASS_EXTRA[extraWear[k]-1];if(no||gearById(id)?.slot!==slot)invalid()}
  /* 靴子要讀完持有位元才能驗證。舊密語保留原來的穿戴檢查。 */
  if(id!=="b-moon"&&!passCanWear(id,c))invalid();c.loot.wear[slot]=id
 }
 c.loot.scraps=get(12);c.loot.dry=get(3)+(dryHi<<3);if(c.loot.dry>dryMax)invalid();
 for(const [id,,pages] of PASS_ROOMS)for(let n=0;n<pages;n++){
  const answered=get(),ok=!!get();if(!answered&&ok)invalid();c.study[id].first[n]=answered?ok:null;
 }
 if(v3)i+=4;else if(abilities){for(const key of ABILITY_KEYS)c.relics[key]=!!get()}else if(get(4))invalid();
 c.hallChest=!!get();
 if(v3)i+=6;else if(get(6))invalid();
 if(v3){
  c.castle=passCastleRead(ext,c,growth.rest,abilities);
  const niches=PASS_TRUNK_CHESTS.filter((id,n)=>gear[4+PASS_EXTRA_SLOTS+PASS_WEAR.length*5+n]==="1");
  if(niches.length)(c.castle.zones.trunk||(c.castle.zones.trunk={here:"",safe:"",solved:[],keys:[],chests:[],short:[],seen:[],log:{}})).chests=niches;
  if(typeof Chapter1!=="undefined"&&c.castle.zones.ch1?.solved.includes(Chapter1.WIN))c.clues.push(Chapter1.CLUE);
  const city=c.castle.zones["pro-01"];
  if(city){const q=c.quest["pro-01"]||(c.quest["pro-01"]={talk:false,found:[],pass:false,lose:0,answered:0});q.world=validWorld(city,"pro-01")}
 }else if(expected>PASS_VERSION){
  const solved=[];
  for(let i=0;i<PASS_FLAG_SLOTS;i++)if(get()){if(!PASS_FLAGS[i])invalid();solved.push(PASS_FLAGS[i])}
  const keys=PASS_KEYS.filter(()=>get()),chests=PASS_CHESTS.filter(()=>get());
  const q=c.quest["pro-01"]||(c.quest["pro-01"]={talk:false,found:[],pass:false,lose:0,answered:0});
  /* 捷徑跟著鑰匙開；小地圖亮過解過機關的房間；過了吊橋的回前庭，不必重走（待戰的照舊直接站廣場） */
  q.world=validWorld({here:!q.pass&&solved.includes("bridge")?"court":"",solved,keys,chests,short:keys.map(k=>PASS_SHORT[k]),seen:solved.includes("bridge")?["bridge","court",...solved.filter(f=>/\d$/.test(f))]:[]});
 }
 /* 舊密語：通關的城門算走過主線房間（不送寶箱、不送沒走過的區） */
 if(!v3&&c.lit.includes("pro-01")){
  const city=c.quest["pro-01"]?.world;
  c.castle={v:1,zone:"trunk",room:"trunk-hall",entry:"",rest:null,echoes:[],rewards:[],zones:{"pro-01":{
   here:city?.here||"",safe:"",solved:[...(city?.solved||[])],keys:[...(city?.keys||[])],chests:[...(city?.chests||[])],short:[...(city?.short||[])],seen:[...PASS_CITY_MAIN],log:{}}}}
 }
 if(c.loot.wear.boots==="b-moon"&&(abilities?!passCanWear("b-moon",c):c.lit.length<4))invalid();
 if(!abilities){delete c.abilityVersion;migrateAbilities(c)}
 if(Object.keys(growth.picks).length)c.hero.picks=growth.picks;
 if(Object.keys(growth.temper).length)c.loot.temper=growth.temper;
 const limits=[];
 if(c.moonShards===PASS_LIMIT)limits.push("月光碎片");
 if(c.loot.scraps===PASS_LIMIT)limits.push("鍛造碎片");
 return {job,gender,tutorialDone,c,limits,legacyAbilities:!abilities,gear:c.loot.own.length+c.equipment.length+Number(abilityOwned("airJump",c))+Number(c.boss<=0)+(c.castle?.rewards.length||0)}
}

let passPending=null;
function passReset(){
 passPending=null;
 $("passInput").value="";$("passStatus").textContent="";$("passSummary").textContent="";
 for(const id of ["passPreview","passExport","passQr"])$(id).hidden=true;
 $("passReveal").hidden=!hasLive()&&!readAuto()
}
function previewPass(){
 passPending=null;$("passPreview").hidden=true;
 try{
  const p=decodePass($("passInput").value);
  passPending=p;
  $("passSummary").textContent=JOBS[p.job].name+"（"+p.gender+"）・Lv "+p.c.hero.lv+"・點亮 "+p.c.lit.length+"／5 間・裝備 "+p.gear+" 件";
  $("passStatus").textContent=p.limits.length?p.limits.join("、")+"已達密語上限 "+PASS_LIMIT+" 片，超出的數量不在密語裡。":"";
  $("passClass").textContent="恢復至 "+passTargetClass()+" 班，由"+(typeof hallName==="function"?hallName():"長廊")+"出發。";
  $("passPreview").hidden=false;$("passConfirm").focus({preventScroll:false});
 }catch(e){$("passStatus").textContent=e.message}
}
function passTargetClass(){return $("cls").value.trim()||"112"}
function importPass(){
 if(!passPending||!askLose("用密語恢復"))return false;
 const {job,gender,tutorialDone,c,legacyAbilities}=passPending,cls=passTargetClass();
 const kept=S.classes?.[cls]?.difficulty;if(kept)c.difficulty=kept; /* v97 密語不帶難度：這台裝置原本選的照舊 */
 closeSlots(false);closeMenu(false);
 if(typeof CastleRun!=="undefined")CastleRun.reset();
 adoptState({...blankState(),job,gender,cls,tutorialDone,classes:{[cls]:c},started:true,posX:300,fromPass:true,transformMode:S.transformMode},legacyAbilities);
 save(true);enterExplore(true);return true
}
function showPass(){
 const state=hasLive()?(syncClass(),S):readAuto()?.data;
 if(!state)return;
 const {code,report}=encodePass(state);
 $("passCode").textContent=code;
 $("passCode").classList.toggle("long",code.replace(/-/g,"").length>PASS_LENGTHS[2]);
 $("passLimit").textContent=report.join("。");
 $("passExport").hidden=false;$("passCode").focus({preventScroll:true});$("passExport").scrollIntoView({block:"nearest"})
}
async function copyPass(){
 const text=$("passCode").textContent;
 try{await navigator.clipboard.writeText(text);$("passStatus").textContent="密語已複製。"}
 catch{
  const range=document.createRange(),sel=getSelection();range.selectNodeContents($("passCode"));sel.removeAllRanges();sel.addRange(range);
  $("passStatus").textContent="密語已選取，可長按或使用鍵盤複製。";$("passStatus").scrollIntoView({block:"nearest"})
 }
}
function passUrl(code){
 const url=new URL(location.href);url.search="";
 /* 長密語（v4）網址裡不放連字號，QR 才不會太密；讀取時本來就會忽略 */
 url.hash="code="+(code.replace(/-/g,"").length>PASS_LENGTHS[2]?code.replace(/-/g,""):code);return url.href
}
function showPassQr(){
 const canvas=$("passQr");
 canvas.hidden=!canvas.hidden;
 if(canvas.hidden)return;
 try{drawPassQr(canvas,passUrl($("passCode").textContent));canvas.scrollIntoView({block:"nearest"})}
 catch(e){canvas.hidden=true;$("passStatus").textContent=e.message}
}
function readPassHash(){
 if(!location.hash.startsWith("#code="))return;
 const raw=location.hash.slice(6);
 history.replaceState(history.state,"",location.pathname+location.search);
 if($("slotPanel").classList.contains("hidden"))openSlots("load");
 try{$("passInput").value=decodeURIComponent(raw)}catch{$("passInput").value=raw}
 previewPass()
}
window.addEventListener("load",readPassHash);
window.addEventListener("hashchange",readPassHash);
