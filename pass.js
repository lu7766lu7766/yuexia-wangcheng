"use strict";
/* 旅誌密語 v1（45 字）；帶著城門解謎版地圖進度的是 v2（52 字，多 35 位元）；有大地圖進度的是 v3（60 字，契約第 11 節）；
   還要另外保住別區寶箱紀錄時才用 v4（80 字＝v3 再接各區寶箱）。
   編號是存檔格式的一部分，只能在各表尾端增加，不能跟著資料檔或註冊表重排。 */
const PASS_ALPHABET="0123456789ABCDEFGHJKMNPQRSTVWXYZ",PASS_VERSION=1;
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
/* v4 多接的一段：PASS_ZONES 前 12 區 × 8 格寶箱＝96 位元（第幾區就是第幾段），補 4 個 0 湊整字。區只能往尾端加，超過 12 區要開新版本 */
const PASS_CHEST_ZONES=12,PASS_V4_BITS=PASS_V3_BITS+PASS_CHEST_ZONES*PASS_SLOTS.chests+4;
const PASS_MILESTONES=["pro:50","pro:80","pro:100"],PASS_MILESTONE_GEAR={"c-scout":"pro:50",o12:"pro:80","a-atlas":"pro:100"};
const PASS_RESTS=[["pro-01","court","court-rest"],["trunk","rest","rest-hall"],["trunk","trunk-upper","trunk-rest"]]; /* [區, 房, 歇腳點]；編號從 1，0＝沒有 */
const PASS_ECHOES=["echo-court","echo-trunk"];
/* 沒有機關的共用區：走過哪幾房，一間一位元 */
const PASS_HUB=[["trunk","trunk-hall"],["trunk","trunk-east"],["trunk","trunk-upper"],["trunk","trunk-west"],["trunk","rest"],["trunk","trial-field"],["cloud-pier","cloud-pier"]];
const PASS_CITY_ROOMS=["bridge","court","square","belfry1","belfry2","belfry3","tower1","tower2","tower3","water1","water2","water3","engine1","engine2","engine3"];
/* 有機關的區：密語只帶得走其中一區的細節（區號＝這張表第幾個，從 1）。main＝通關一定走過的房間 */
const PASS_HALL_ROOMS=["hall-1","hall-2","hall-3","hall-4","hall-5","hall-6","hall-7","hall-8","hall-9","hall-10"];
const PASS_SORT_ROOMS=["sort-1","sort-2","sort-3","sort-4","sort-5","sort-6","sort-7","sort-8","sort-9","sort-10"];
const PASS_ZONES=[{id:"pro-01",name:"城門",stage:"pro-01",flags:PASS_FLAGS,keys:PASS_KEYS,chests:PASS_CHESTS,short:PASS_SHORT,rooms:PASS_CITY_ROOMS,main:PASS_CITY_ROOMS},
 {id:"pro-02",name:"信使大廳",stage:"pro-02",flags:["hall-2","hall-3","hall-4","hall-5","hall-ambush","hall-pipe","hall-7","hall-8","hall-short"],keys:[],chests:["hall-post-chest","hall-lift-chest","hall-mist-chest"],short:{},flagShort:{"hall-short":"trunk"},rooms:PASS_HALL_ROOMS,main:PASS_HALL_ROOMS.slice(0,9)},
 {id:"pro-04",name:"分揀室",stage:"pro-04",flags:["sort-2","sort-3","sort-4","sort-5","sort-ambush","sort-7","sort-8","sort-short"],keys:[],chests:["sort-vent-chest"],short:{},flagShort:{"sort-short":"trunk"},rooms:PASS_SORT_ROOMS,main:PASS_SORT_ROOMS.slice(0,9)}];
const PASS_LENGTHS=[PASS_DATA_BITS,PASS_DATA_BITS+PASS_WORLD_BITS,PASS_V3_BITS,PASS_V4_BITS].map(n=>(n+16)/5); /* [v1, v2, v3, v4] 的字數 */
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
 if(id==="b-moon")return c.lit.length>=4;
 if(id==="a-forge")return c.boss<=0;
 if(PASS_MILESTONE_GEAR[id])return !!c.castle?.rewards?.includes(PASS_MILESTONE_GEAR[id]); /* 地圖探索獎勵：只認領過的紀錄，試穿不算 */
 return c.loot.own.includes(id)
}
/* 短密語（v1／v2）讀回來時，大地圖推得出來的「走過的房間」：通關＝主線全走過；沒通關照解過的機關推 */
function passDerivedSeen(lit,solved){
 return lit?PASS_CITY_ROOMS:solved?.includes("bridge")?["bridge","court",...solved.filter(f=>/\d$/.test(f))]:[]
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
/* v3 的 85 位元；chests＝v4 才接上的各區寶箱（用不到就是空字串）；lost＝帶不走的東西（匯出畫面用白話列出） */
function passCastleBits(c,city){
 const cw=c.castle||{},lost=[];
 const save=id=>cw.zones?.[id]||(id==="pro-01"?city:null);
 const busy=z=>{const w=save(z.id);return !!w&&["solved","keys","chests","seen"].some(k=>w[k]?.length)};
 const withData=PASS_ZONES.filter(busy);
 const pick=withData.find(z=>z.id===cw.zone)||withData.find(z=>!c.lit.includes(z.stage))||withData[0];
 for(const z of withData){
  if(z!==pick&&!c.lit.includes(z.stage)&&["solved","keys","seen"].some(k=>save(z.id)[k]?.length))lost.push("「"+z.name+"」的機關和走過的房間");
 }
 /* 沒帶到細節的區，只靠 v3 讀回來是：通關＝寶箱都拿過，沒通關＝一個都沒拿。跟實際不一樣（會重領或少拿）才接上各區寶箱 */
 const implied=z=>c.lit.includes(z.stage)?z.chests:[];
 const taken=z=>withData.includes(z)?z.chests.filter(id=>save(z.id).chests?.includes(id)):implied(z);
 let chests="";
 if(withData.some(z=>z!==pick&&taken(z).length!==implied(z).length))
  chests=Array.from({length:PASS_CHEST_ZONES},(_,n)=>{
   const z=PASS_ZONES[n],got=z?taken(z):[];
   return Array.from({length:PASS_SLOTS.chests},(_,i)=>got.includes(z?.chests[i])?"1":"0").join("")
  }).join("")+"0000";
 const listed=new Set([...PASS_HUB.map(([z])=>z),...PASS_ZONES.map(z=>z.id)]);
 for(const [id,w] of Object.entries(cw.zones||{}))if(!listed.has(id)&&w.seen?.length)lost.push("「"+(typeof Castle!=="undefined"&&Castle.zone(id)?.name||id)+"」走過的房間");
 let bits="";
 const put=(n,w=1)=>{bits+=passBits(Number(n),w)};
 const mask=(list,slots,on)=>{for(let i=0;i<slots;i++)put(i<list.length&&!!on(list[i]))};
 mask(PASS_MILESTONES,PASS_SLOTS.milestones,m=>cw.rewards?.includes(m));
 put(1+PASS_RESTS.findIndex(([z,r,id])=>cw.rest&&cw.rest.zone===z&&cw.rest.room===r&&cw.rest.id===id),4);
 mask(PASS_ECHOES,PASS_SLOTS.echoes,e=>cw.echoes?.includes(e));
 mask(PASS_HUB,PASS_SLOTS.hub,([z,r])=>cw.zones?.[z]?.seen?.includes(r));
 const w=pick&&save(pick.id);
 put(pick?PASS_ZONES.indexOf(pick)+1:0,4);
 for(const [key,slots,table] of [["solved",PASS_SLOTS.flags,"flags"],["keys",PASS_SLOTS.keys,"keys"],["chests",PASS_SLOTS.chests,"chests"],["seen",PASS_SLOTS.rooms,"rooms"]])
  mask(pick?pick[table]:[],slots,id=>w[key]?.includes(id));
 return {bits,chests,lost}
}
/* v3／v4 解回大地圖進度。認不得的編號一律當沒有 */
function passCastleRead(ext,c,more=""){
 let i=0;
 const get=(w=1)=>{const n=parseInt(ext.slice(i,i+w),2);i+=w;return n};
 const mask=(list,slots)=>{const out=[];for(let n=0;n<slots;n++)if(get()&&list[n]!==undefined)out.push(list[n]);return out};
 const rewards=mask(PASS_MILESTONES,PASS_SLOTS.milestones),spot=PASS_RESTS[get(4)-1],echoes=mask(PASS_ECHOES,PASS_SLOTS.echoes),zones={};
 const zone=id=>zones[id]||(zones[id]={here:"",safe:"",solved:[],keys:[],chests:[],short:[],seen:[],log:{}});
 for(const [z,r] of mask(PASS_HUB,PASS_SLOTS.hub))zone(z).seen.push(r);
 const pick=PASS_ZONES[get(4)-1];
 const solved=mask(pick?pick.flags:[],PASS_SLOTS.flags),keys=mask(pick?pick.keys:[],PASS_SLOTS.keys),chests=mask(pick?pick.chests:[],PASS_SLOTS.chests),seen=mask(pick?pick.rooms:[],PASS_SLOTS.rooms);
 for(const [n,z] of PASS_ZONES.entries()){
  const lit=c.lit.includes(z.stage),own=more?z.chests.filter((id,i)=>more[n*PASS_SLOTS.chests+i]==="1"):null; /* v4 帶來的寶箱紀錄 */
  if(z===pick)Object.assign(zone(z.id),{solved,keys,chests,seen,short:keys.map(k=>z.short[k]),here:!lit&&solved.includes("bridge")?"court":""});
  /* 通關但細節帶不走：主線解完、走過；寶箱當作拿過，才不會重領 */
  else if(lit)Object.assign(zone(z.id),{solved:[...z.flags],keys:[...z.keys],chests:own||[...z.chests],short:Object.values(z.short),seen:[...z.main]});
  else if(own?.length)zone(z.id).chests=own;
  /* 捷徑旗標由解開的機關推回（沒有鑰匙的區） */
  for(const [flag,short] of Object.entries(z.flagShort||{}))if(zones[z.id]?.solved.includes(flag))zones[z.id].short.push(short);
 }
 return {v:1,zone:"trunk",room:"trunk-hall",entry:"",rest:spot?{zone:spot[0],room:spot[1],id:spot[2]}:null,echoes,rewards,zones}
}
function encodePass(state){
 /* 自動存檔可能是舊版寫的：缺的欄位先照讀檔的規則補齊；相依欄位寫成解得回來的樣子 */
 const raw=state.classes?.[state.cls]||state,b=blankClass();
 const c={...b,...raw,loot:validLoot(raw.loot),hero:validHero({...raw.hero}),quest:validQuest(raw.quest),study:validStudy(raw.study),
  relicLevels:{...b.relicLevels,...raw.relicLevels}};
 c.lit=validLit(c.lit);
 const done=c.lit.length===PASS_ROOMS.length,stages=!done?[]:c.boss<=0?[0,1,2]:validBossStages(c.bossStages);
 c.boss=100-stages.reduce((n,k)=>n+BOSS_PHASE_DMG[k],0); /* 密語只記三個階段，裝備能不能穿也照這個算 */
 const loot=c.loot,report=[];
 const count=(n,label)=>{if(n>PASS_LIMIT)report.push(label+"最多保留 "+PASS_LIMIT+" 片");return Math.min(PASS_LIMIT,Math.max(0,Math.floor(n)||0))};
 let bits="";
 const put=(n,w=1)=>{bits+=passBits(Number(n),w)};
 const w=c.castle?.zones?.["pro-01"]||c.quest["pro-01"]?.world,mapped=!!(w&&(w.solved.length||w.keys.length||w.chests.length));
 const full=c.castle?passCastleBits(c,w):null,v3=passNeedsV3(c,w)||!!full?.chests,map=v3?full||passCastleBits(c,w):null;
 if(map?.lost.length)report.push("帶不走："+map.lost.join("、"));
 put(map?.chests?4:v3?3:mapped?PASS_VERSION+1:PASS_VERSION,4);put(Math.max(0,PASS_JOBS.indexOf(state.job)),2);put(state.gender==="男版");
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
 put(count(loot.scraps,"鍛造碎片"),12);put(Math.min(6,loot.dry),3);
 for(const [id,,pages] of PASS_ROOMS)for(let i=0;i<pages;i++){
  const first=c.study[id]?.first[i];
  put(typeof first==="boolean");put(first===true)
 }
 if(v3)bits+=map.bits.slice(0,4);else put(0,4);
 put(!!c.hallChest);
 if(v3)bits+=map.bits.slice(4);else put(0,6);
 if(!v3&&mapped){
  for(let i=0;i<PASS_FLAG_SLOTS;i++)put(w.solved.includes(PASS_FLAGS[i]));
  for(const k of PASS_KEYS)put(w.keys.includes(k));
  for(const id of PASS_CHESTS)put(w.chests.includes(id));
 }
 if(map)bits+=map.chests;
 return {code:passGroup(passText(bits+passBits(passCrc(bits),16))),report}
}
function decodePass(input){
 const code=String(input).toUpperCase().replace(/[\s-]+/g,"").replace(/O/g,"0").replace(/[IL]/g,"1");
 if(!PASS_LENGTHS.includes(code.length)||[...code].some(c=>!PASS_ALPHABET.includes(c)))throw Error("密語應有 45 字（帶著城門解謎進度的是 52 字，有大地圖進度的是 60 字，好幾區寶箱的是 80 字），請檢查字元與組數。");
 const bits=[...code].map(c=>passBits(PASS_ALPHABET.indexOf(c),5)).join(""),size=bits.length-16;
 let i=0;
 const get=(w=1)=>{const n=parseInt(bits.slice(i,i+w),2);i+=w;return n};
 const version=get(4);
 if(version!==PASS_VERSION+PASS_LENGTHS.indexOf(code.length))throw Error("這個版本的密語無法讀取。");
 if(passCrc(bits.slice(0,size))!==parseInt(bits.slice(size),2))throw Error("密語檢查未通過，請核對抄寫的字。");
 const invalid=()=>{throw Error("密語內的冒險進度互相矛盾。")};
 const job=PASS_JOBS[get(2)],gender=get()?"男版":"女版",tutorialDone=!!get(),c=blankClass();
 if(!job)invalid();
 const v3=version>=3,ext=v3?PASS_SPARE.map(([at,w])=>bits.slice(at,at+w)).join("")+bits.slice(PASS_DATA_BITS,PASS_V3_BITS):"";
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
 for(const key of PASS_FORMS){const lv=get(2)+1;if(lv>3)invalid();c.relicLevels[key]=lv;
  c.relics[key]=c.lit.length>=RELICS[key].rooms||c.boss<=0} /* 已經解鎖過的不要在恢復時又跳一次 */
 c.moonShards=get(12);c.shardsCollected=PASS_SHARDS.filter(()=>get());
 c.loot.own=PASS_DROPS.filter(()=>get());
 for(let n=0;n<PASS_JOBS.length;n++){
  const id=PASS_WEAPONS[n][get(3)];
  if(!passCanWear(id,c))invalid();c.loot.wear.weapon[PASS_JOBS[n]]=id
 }
 for(const [slot,width,ids] of PASS_WEAR){
  const id=ids[get(width)];if(!passCanWear(id,c))invalid();c.loot.wear[slot]=id
 }
 c.loot.scraps=get(12);c.loot.dry=get(3);if(c.loot.dry>6)invalid();
 for(const [id,,pages] of PASS_ROOMS)for(let n=0;n<pages;n++){
  const answered=get(),ok=!!get();if(!answered&&ok)invalid();c.study[id].first[n]=answered?ok:null;
 }
 if(v3)i+=4;else if(get(4))invalid();
 c.hallChest=!!get();
 if(v3)i+=6;else if(get(6))invalid();
 if(v3){
  c.castle=passCastleRead(ext,c,version===4?bits.slice(PASS_V3_BITS,size):"");
  const city=c.castle.zones["pro-01"];
  if(city){const q=c.quest["pro-01"]||(c.quest["pro-01"]={talk:false,found:[],pass:false,lose:0,answered:0});q.world=validWorld(city,"pro-01")}
 }else if(version>PASS_VERSION){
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
   here:city?.here||"",safe:"",solved:[...(city?.solved||[])],keys:[...(city?.keys||[])],chests:[...(city?.chests||[])],short:[...(city?.short||[])],seen:[...PASS_CITY_ROOMS],log:{}}}}
 }
 const limits=[];
 if(c.moonShards===PASS_LIMIT)limits.push("月光碎片");
 if(c.loot.scraps===PASS_LIMIT)limits.push("鍛造碎片");
 return {job,gender,tutorialDone,c,limits,gear:c.loot.own.length+c.equipment.length+Number(c.lit.length>=4)+Number(c.boss<=0)+(c.castle?.rewards.length||0)}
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
 const {job,gender,tutorialDone,c}=passPending,cls=passTargetClass();
 closeSlots(false);closeMenu(false);
 if(typeof CastleRun!=="undefined")CastleRun.reset();
 adoptState({...blankState(),job,gender,cls,tutorialDone,classes:{[cls]:c},started:true,posX:300,fromPass:true,transformMode:S.transformMode});
 save(true);enterExplore(true);return true
}
function showPass(){
 const state=hasLive()?(syncClass(),S):readAuto()?.data;
 if(!state)return;
 const {code,report}=encodePass(state);
 $("passCode").textContent=code;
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
 const url=new URL(location.href);url.search="";url.hash="code="+code;return url.href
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
