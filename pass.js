"use strict";
/* 旅誌密語 v1（45 字）；帶著城門解謎版地圖進度的是 v2（52 字，多 35 位元）。編號是存檔格式的一部分，只能在各表尾端增加，不能跟著資料檔重排。 */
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
 ["outfit",4,["o0","o1","o2","o3","o4","o5","o6","o7","o8","o9","o10","o11"]],
 ["boots",3,["b0","b-moon","b-wind","b-iron","b-gold","b-spike","b-slip","b-star"]],
 ["charm",4,[null,"c-ask","c-fire","c-gold","c-lens","c-heart","c-thorn","c-book","c-moon","c-rage","c-phoenix"]],
 ["aura",4,[null,"a-tower","a-frost","a-forge","a-wind","a-blood","a-star","a-crown","a-compass"]]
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
const PASS_LENGTHS=[PASS_DATA_BITS,PASS_DATA_BITS+PASS_WORLD_BITS].map(n=>(n+16)/5); /* [v1, v2] 的字數 */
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
 return c.loot.own.includes(id)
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
 put(mapped?PASS_VERSION+1:PASS_VERSION,4);put(Math.max(0,PASS_JOBS.indexOf(state.job)),2);put(state.gender==="男版");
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
 put(0,4);put(!!c.hallChest);put(0,6);
 if(mapped){
  for(let i=0;i<PASS_FLAG_SLOTS;i++)put(w.solved.includes(PASS_FLAGS[i]));
  for(const k of PASS_KEYS)put(w.keys.includes(k));
  for(const id of PASS_CHESTS)put(w.chests.includes(id));
 }
 return {code:passGroup(passText(bits+passBits(passCrc(bits),16))),report}
}
function decodePass(input){
 const code=String(input).toUpperCase().replace(/[\s-]+/g,"").replace(/O/g,"0").replace(/[IL]/g,"1");
 if(!PASS_LENGTHS.includes(code.length)||[...code].some(c=>!PASS_ALPHABET.includes(c)))throw Error("密語應有 45 字（帶著城門解謎進度的是 52 字），請檢查字元與組數。");
 const bits=[...code].map(c=>passBits(PASS_ALPHABET.indexOf(c),5)).join(""),size=bits.length-16;
 let i=0;
 const get=(w=1)=>{const n=parseInt(bits.slice(i,i+w),2);i+=w;return n};
 const version=get(4);
 if(version!==PASS_VERSION+PASS_LENGTHS.indexOf(code.length))throw Error("這個版本的密語無法讀取。");
 if(passCrc(bits.slice(0,size))!==parseInt(bits.slice(size),2))throw Error("密語檢查未通過，請核對抄寫的字。");
 const invalid=()=>{throw Error("密語內的冒險進度互相矛盾。")};
 const job=PASS_JOBS[get(2)],gender=get()?"男版":"女版",tutorialDone=!!get(),c=blankClass();
 if(!job)invalid();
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
 if(get(4))invalid();
 c.hallChest=!!get();
 if(get(6))invalid();
 if(version>PASS_VERSION){
  const solved=[];
  for(let i=0;i<PASS_FLAG_SLOTS;i++)if(get()){if(!PASS_FLAGS[i])invalid();solved.push(PASS_FLAGS[i])}
  const keys=PASS_KEYS.filter(()=>get()),chests=PASS_CHESTS.filter(()=>get());
  const q=c.quest["pro-01"]||(c.quest["pro-01"]={talk:false,found:[],pass:false,lose:0,answered:0});
  /* 捷徑跟著鑰匙開；小地圖亮過解過機關的房間；過了吊橋的回前庭，不必重走（待戰的照舊直接站廣場） */
  q.world=validWorld({here:!q.pass&&solved.includes("bridge")?"court":"",solved,keys,chests,short:keys.map(k=>PASS_SHORT[k]),seen:solved.includes("bridge")?["bridge","court",...solved.filter(f=>/\d$/.test(f))]:[]});
 }
 const limits=[];
 if(c.moonShards===PASS_LIMIT)limits.push("月光碎片");
 if(c.loot.scraps===PASS_LIMIT)limits.push("鍛造碎片");
 return {job,gender,tutorialDone,c,limits,gear:c.loot.own.length+c.equipment.length+Number(c.lit.length>=4)+Number(c.boss<=0)}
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
