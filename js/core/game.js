/* 原 game.js 依原順序拆成 game.js 與 game-*.js（分工見 docs/程式地圖.md）；index.html 的載入順序不可調換。
   本檔：版號、職業與房間常數、能力與裝備接存檔、存檔狀態與班級分檔、主畫面與選角。 */
"use strict";
const GAME_VERSION="98.3";
for(const el of document.querySelectorAll("[data-version]"))el.textContent="v"+GAME_VERSION; /* 主選單角落、遊戲選單標題旁 */
/* 《雲城協奏曲》DOM 課程層（選角/地圖/房間/命運骰/EXP/Boss/學生模式/CSV）＋ Phaser ARPG 戰鬥 */
const SVG_JOB={
builder:`<svg viewBox="0 0 120 130"><path d="M60 8 L92 22 V58 C92 88 78 108 60 122 C42 108 28 88 28 58 V22 Z" fill="#24306e" stroke="#f3d27a" stroke-width="4"/><path d="M60 18 V112 M36 34 H84" stroke="#c9a227" stroke-width="3"/><circle cx="60" cy="46" r="15" fill="#e8c39a"/><path d="M45 44 a15 15 0 0 1 30 0 l0-8 a15 12 0 0 0-30 0z" fill="#3a2a1a"/><path d="M86 96 L108 40 l7 3 L96 104z" fill="#cfd8ff"/><path d="M82 100 l14 8" stroke="#c9a227" stroke-width="6"/></svg>`,
mechanic:`<svg viewBox="0 0 120 130"><g fill="#c9a227"><circle cx="60" cy="34" r="24"/><g><rect x="55" y="2" width="10" height="14"/><rect x="55" y="52" width="10" height="14"/><rect x="28" y="29" width="14" height="10"/><rect x="78" y="29" width="14" height="10"/><rect x="36" y="10" width="10" height="14" transform="rotate(-45 41 17)"/><rect x="74" y="10" width="10" height="14" transform="rotate(45 79 17)"/></g></g><circle cx="60" cy="34" r="13" fill="#10163c"/><circle cx="60" cy="34" r="8" fill="#7ab8ff"/><path d="M28 122 V78 C28 64 42 58 60 58 C78 58 92 64 92 78 V122 Z" fill="#1f4d7a" stroke="#f3d27a" stroke-width="3"/><path d="M38 84 h44 M38 98 h44" stroke="#7ab8ff" stroke-width="4"/></svg>`,
appraiser:`<svg viewBox="0 0 120 130"><path d="M14 58 C34 26 86 26 106 58 C86 90 34 90 14 58Z" fill="#2a1450" stroke="#f3d27a" stroke-width="4"/><circle cx="60" cy="58" r="21" fill="#7ab8ff"/><circle cx="60" cy="58" r="10" fill="#0a0d2b"/><circle cx="66" cy="51" r="4" fill="#fff"/><path d="M60 92 V124 M44 108 h32" stroke="#c9a227" stroke-width="6"/><path d="M30 104 l-12 18 M90 104 l12 18" stroke="#5b2a86" stroke-width="7"/></svg>`};
const SVG_ROOM={
"pro-01":`<svg viewBox="0 0 60 60"><path d="M14 56 V22 a16 16 0 0 1 32 0 V56" fill="#24306e" stroke="#f3d27a" stroke-width="3"/><path d="M30 8 V56" stroke="#c9a227" stroke-width="2"/><circle cx="24" cy="34" r="3" fill="#f3d27a"/><circle cx="36" cy="34" r="3" fill="#f3d27a"/></svg>`,
"pro-02":`<svg viewBox="0 0 60 60"><rect x="7" y="15" width="46" height="32" rx="3" fill="#e9e2cf" stroke="#c9a227" stroke-width="3"/><path d="M8 17 L30 34 L52 17" fill="none" stroke="#7a1f3d" stroke-width="3"/><circle cx="30" cy="40" r="5" fill="#c0273d"/></svg>`,
"pro-03":`<svg viewBox="0 0 60 60"><path d="M8 12 l14-5 16 5 14-5 v41 l-14 5-16-5-14 5z" fill="#d8cfb2" stroke="#c9a227" stroke-width="3"/><path d="M22 7v41M38 12v41" stroke="#8a7a4a" stroke-width="2"/><path d="M14 34 c8-10 14 4 22-6" fill="none" stroke="#c0273d" stroke-width="3" stroke-dasharray="4 3"/><circle cx="40" cy="24" r="4" fill="#c0273d"/></svg>`,
"pro-04":`<svg viewBox="0 0 60 60"><rect x="10" y="8" width="40" height="44" rx="4" fill="#24306e" stroke="#f3d27a" stroke-width="3"/><path d="M10 22h40M10 36h40" stroke="#c9a227" stroke-width="2"/><circle cx="30" cy="15" r="4" fill="#e5484d"/><circle cx="30" cy="29" r="4" fill="#f3d27a"/><circle cx="30" cy="44" r="4" fill="#5ec98a"/></svg>`,
"pro-05":`<svg viewBox="0 0 60 60"><path d="M14 6 h26 l8 10 v38 H14z" fill="#e9e2cf" stroke="#c9a227" stroke-width="3"/><path d="M18 22 l6-5 6 5 M18 34 l6-5 6 5" fill="none" stroke="#1f4d7a" stroke-width="3"/><path d="M36 44 h8 M36 50 h8" stroke="#7a1f3d" stroke-width="3"/></svg>`,
locked:`<svg viewBox="0 0 60 60"><rect x="14" y="26" width="32" height="26" rx="4" fill="#2a2f4a" stroke="#8a93b8" stroke-width="3"/><path d="M21 26v-6a9 9 0 0 1 18 0v6" fill="none" stroke="#8a93b8" stroke-width="4"/><circle cx="30" cy="38" r="4" fill="#f3d27a"/></svg>`,
castle:`<svg viewBox="0 0 60 60"><path d="M10 54V26h8V14h6v8h12v-8h6v12h8v28z" fill="#1a2050" stroke="#f3d27a" stroke-width="3"/><path d="M25 54v-12a5 5 0 0 1 10 0v12" fill="#05060f"/><rect x="16" y="32" width="5" height="8" fill="#f3d27a"/><rect x="40" y="32" width="5" height="8" fill="#f3d27a"/></svg>`};
const SVG_BOSS=`<svg viewBox="0 0 200 190"><path d="M100 12 C58 12 42 48 46 84 L34 178 H166 L154 84 C158 48 142 12 100 12Z" fill="#1c1440" stroke="#c9a227" stroke-width="4"/><path d="M100 30 C74 30 62 54 64 80 C66 104 82 118 100 118 C118 118 134 104 136 80 C138 54 126 30 100 30Z" fill="#0a0718"/><circle cx="84" cy="76" r="6" fill="#ffdf6b"/><circle cx="116" cy="76" r="6" fill="#ffdf6b"/><path d="M84 98 q16 10 32 0" stroke="#8a93b8" stroke-width="3" fill="none"/><path d="M52 128 L148 160 L140 184 L46 152Z" fill="#5b3a1a" stroke="#c9a227" stroke-width="3"/><rect x="78" y="132" width="46" height="30" rx="3" transform="rotate(14 101 147)" fill="#e9e2cf" stroke="#7a1f3d" stroke-width="3"/><path d="M82 136 L102 152 L122 140" fill="none" stroke="#7a1f3d" stroke-width="3"/><path d="M40 70 l-22 44 M160 70 l22 44" stroke="#2a1c5e" stroke-width="14" stroke-linecap="round"/></svg>`;
const JOBS={
 builder:{name:"攻城師",pick:"重擊・血最厚・新手推薦",role:"重擊・結構流",desc:"攻擊最重、大鎚一次掃到整排敵人，出手稍慢、要靠近打；血厚耐打。職技鐵壁（按住持續格擋、無冷卻），魔法地裂（砸地震起敵人）；新手友善。",weapon:"標記戰錘",hp:160,atk:24,speed:3,crit:.05,color:"#3b5bdb",cape:"#7a1f3d"},
 mechanic:{name:"架構師",pick:"快速連斬・爆擊高",role:"快攻爆擊・機關流",desc:"雙扳手快斬，攻速最快、暴擊最高（暴擊 2.2 倍），要貼身打。職技爆衝（無冷卻），魔法瞬殺；熟練後最強。",weapon:"機關雙扳手",hp:110,atk:15,speed:4,crit:.2,critMul:2.2,color:"#1f8a70",cape:"#1f4d7a"},
 appraiser:{name:"鑑定師",pick:"遠距離魔法・要保持距離",role:"遠程・秘術流",desc:"射程最遠，法球會追蹤前方的敵人，打中就炸開、波及旁邊；單下很痛、施法慢，血薄要保持距離。職技聚氣（按住持續回魔、無冷卻），魔法星落。",weapon:"鑑定之眼杖",hp:85,atk:12,speed:3.5,crit:.1,color:"#7b3fd4",cape:"#2a1450"}};
const ROOMS=window.PROLOGUE.rooms;
const ROOM_IDS=new Set(ROOMS.map(room=>room.id));
function validLit(ids){return [...new Set(ids.filter(id=>ROOM_IDS.has(id)))]}
/* 下一站：還沒點亮、而且老師已經開放的第一間 */
function nextRoom(){return ROOMS.find(room=>!S.lit.includes(room.id)&&roomUnlock(room.id).open)}

/* ===== 變身遺物：在城裡取得對應的道具，老師也能補發。 =====
   一鍵狼：點一下衝 0.45 秒（不耗魔），按住就越衝越快、每秒耗 drain 魔力，放開或魔力用完才變回。
   v61 蝠與霧是開關式：點一下變身、上下左右自由飛（放開就停在空中），一直耗魔；再點一次或魔力用完才變回人形。
   蝠最高 300（再高會被上方按鈕遮住）；霧比蝠慢，最高只飄到 240（低於 260 的高台），所以高台與斷橋仍要靠蝠。人回復8/s、手動狼回復15/s。 */
const RELICS={
 wolf:{form:"狼",name:"疾行獸印",tiers:[
  {entry:0,regen:15,drain:15,speedMul:2.0,ramDmg:12,ramKnock:180,ramCd:700,desc:"按住狂奔，全速時不會受傷，撞到怪 12 傷害。每秒耗魔 15"},
  {entry:0,regen:15,drain:12,speedMul:2.2,ramDmg:18,ramKnock:260,ramCd:550,desc:"跑得更快，撞到怪 18 傷害。每秒耗魔 12"},
  {entry:0,regen:18,drain:9,speedMul:2.45,ramDmg:26,ramKnock:360,ramCd:420,desc:"跑得最快，撞到怪 26 傷害。每秒耗魔 9"}]},
 mist:{form:"霧",name:"透明薄紗",tiers:[
  {entry:15,drain:15,speedMul:.72,riseSpeed:170,cap:240,takenMul:.5,desc:"鑽過窄縫、慢慢飄起，受傷減半。變身 15 魔，每秒再耗 15"},
  {entry:12,drain:11,speedMul:.78,riseSpeed:185,cap:240,takenMul:.42,desc:"飄得快一點，受傷少 58%。變身 12 魔，每秒再耗 11"},
  {entry:10,drain:8,speedMul:.84,riseSpeed:200,cap:240,takenMul:.35,desc:"飄得最快，受傷少 65%。變身 10 魔，每秒再耗 8"}]},
 bat:{form:"蝙蝠",name:"天空羽翼",tiers:[
  {entry:10,riseDrain:20,glideDrain:8,cap:300,riseSpeed:300,speedMul:1.25,desc:"自由飛行，比走路快四分之一。變身 10 魔，往上飛每秒 20、平飛 8"},
  {entry:10,riseDrain:16,glideDrain:6.5,cap:300,riseSpeed:330,speedMul:1.32,desc:"飛得更快更省。變身 10 魔，往上飛每秒 16、平飛 6.5"},
  {entry:8,riseDrain:13,glideDrain:5,cap:300,riseSpeed:360,speedMul:1.4,desc:"飛得最快最省。變身 8 魔，往上飛每秒 13、平飛 5"}]}};
/* 教師測試開關；關卡開放仍讀 TRIAL.on。 */
const AIR_JUMP={name:"月影之靴",trial:true};
const TRIAL={on:true};
const gearTrial=()=>TRIAL.on&&Teacher.is(); /* v78 學生版的裝備一律打到才有；測試期間「全部可換」只留在教師版 */
{const saved=Teacher.savedTrial();if(saved!==null)TRIAL.on=AIR_JUMP.trial=saved} /* 教師專區切換過就照這台裝置記的 */
/* ===== v65 紙娃娃裝備：清單與純邏輯在 gear.js，這裡接上存檔。每班一份 S.loot＝{own 打到的, wear 各部位穿的, scraps 鍛造碎片, …} ===== */
function gearOwned(g){
 if(!g)return false;
 if(gearTrial())return true;
 if(g.id==="b-moon")return airJumpEarned();
 return !!g.base||(g.room?(S.equipment||[]).some(it=>it.room===g.room):!!g.owned?.())||S.loot.own.includes(g.id)
}
/* 這個部位現在穿的：沒穿、沒取得就回到一開始的那件（光靈與光環可以空著） */
function wornId(slot,job=S.job){
 const w=S.loot.wear,g=gearById(slot==="weapon"?w.weapon[job]:w[slot]);
 if(g&&g.slot===slot&&(!g.job||g.job===job)&&gearOwned(g))return g.id;
 return slot==="weapon"?"w-"+job+"-0":slot==="outfit"?"o0":slot==="boots"?"b0":null}
function wornGear(){return GEAR_SLOTS.map(([slot])=>gearById(wornId(slot))).filter(Boolean)}
function gearWorn(id){const g=gearById(id);return !!g&&wornId(g.slot)===id}
/* 載入、換班、還原、Boss 復原後：沒取得的裝備不留在身上，免得之後過關時自己穿上 */
function pruneGear(){
 if(gearTrial())return;const w=S.loot.wear;
 for(const [slot] of GEAR_SLOTS)if(slot!=="weapon"&&w[slot]&&!gearOwned(gearById(w[slot])))w[slot]=freshLoot().wear[slot];
 for(const job of Object.keys(w.weapon))if(!gearOwned(gearById(w.weapon[job])))delete w.weapon[job]}
function syncGear(){pruneGear();if(battleScene?.hero?.active)battleScene.applyGear()}
function gearSets(list=wornGear()){const ids=new Set(list.map(g=>g.id));return GEAR_SETS.filter(t=>t.need.every(id=>ids.has(id)))}
function gearMods(list=wornGear()){
 const m={...GEAR_BASE};
 const sets=gearSets(list);
 for(const {mod} of [...list.map(g=>({mod:Temper.mod(g)})),...sets])for(const [k,v] of Object.entries(mod))m[k]=GEAR_ADD.has(k)?m[k]+v:m[k]*v;
 return Temper.finish(m,list,sets)}
const ABILITY_VERSION=1;
const ABILITY_KEYS=[...Object.keys(RELICS),"airJump"];
const ABILITY_SEARCH="在城裡找得到。";
/* v94 還沒拿到時給一個想去看看的地方（對應該區的能力牆，見 docs/共識_v92_能力道具.md） */
const ABILITY_LURE={wolf:"城門前庭有道矮拱，人彎著腰也鑽不過。",mist:"信使大廳有截破管，縫比手掌還窄。",
 bat:"分揀室有個平台，怎麼跳都碰不到。",airJump:"地圖室的礦坑有座高台，總是差那麼一步。"};
const abilityName=key=>key==="airJump"?AIR_JUMP.name:RELICS[key]?.name;
const emptyAbilities=()=>({wolf:false,mist:false,bat:false,airJump:false});
function abilityOwned(key,c=S){return ABILITY_KEYS.includes(key)&&c?.relics?.[key]===true}
function abilityAvailable(key,c=S){
 return abilityOwned(key,c)||Teacher.is()&&ABILITY_KEYS.includes(key)&&(key==="airJump"?AIR_JUMP.trial:TRIAL.on)
}
function relicUnlocked(key){return Object.hasOwn(RELICS,key)&&abilityAvailable(key)}
function airJumpEarned(){return abilityOwned("airJump")}
function airJumpUnlocked(){return abilityAvailable("airJump")}

/* 舊紀錄中的守衛、後段房與回程捷徑都代表已越過能力障礙。 */
const LEGACY_ABILITIES={
 wolf:{lit:1,stage:"pro-01",city:["engine1","engine2","engine3","square"],branch:"giant"},
 mist:{lit:2,stage:"pro-02",area:"hall",branch:"frames"},
 bat:{lit:3,stage:"pro-04",area:"sort",branch:"stack"},
 airJump:{lit:4,stage:"pro-05",area:"reply"}
};
function migrateAbilities(c,legacy=c){
 const relics=emptyAbilities();
 for(const key of ABILITY_KEYS)relics[key]=c.relics?.[key]===true;
 const upgrade=!(c.abilityVersion>=ABILITY_VERSION);
 if(upgrade){
  const castle=legacy.castle,quest=legacy.quest||{},lit=validLit(Array.isArray(legacy.lit)?legacy.lit:[]);
  const has=(list,values)=>Array.isArray(list)&&values.some(value=>list.includes(value));
  const visited=(id,rooms,{solved=rooms,shortcut=false,guard}={})=>
   rooms.includes(castle?.room)&&(!castle.zone||castle.zone===id)||
   [castle?.zones?.[id],quest[id]?.world].some(w=>
    rooms.includes(w?.here)||has(w?.seen,rooms)||has(w?.solved,solved)||
    shortcut&&has(w?.short,["trunk"])||guard&&w?.puzzle?.[guard]?.pass===true);
  const tail=area=>[area+"-7",area+"-8",area+"-9"];
  for(const [key,{lit:count,stage,city,area,branch}] of Object.entries(LEGACY_ABILITIES)){
   const override=legacy.relicOverride?.[key];
   if(Number.isFinite(legacy.boss)&&legacy.boss<=0||override===true){relics[key]=true;continue}
   if(override===false){relics[key]=false;continue} /* 放回過的要回石座領 */
   const guard=branch&&branch+"-guard";
   relics[key] ||= lit.length>=count||lit.includes(stage)||quest[stage]?.pass===true||
    stage==="pro-01"&&quest.pass===true||
    !!city&&visited(stage,city,{solved:[...city,"engine2-chain","engine2-fight","engine3-lock"]})||
    !!area&&visited(stage,tail(area),{shortcut:true,solved:[...tail(area),area+"-short"]})||
    !!branch&&(quest["ch1-"+branch]?.pass===true||visited("ch1-"+branch,tail(branch),{shortcut:true,solved:[...tail(branch),guard],guard}))||
    key==="airJump"&&Array.isArray(legacy.loot?.own)&&legacy.loot.own.includes("b-moon");
  }
 }
 c.abilityVersion=upgrade?ABILITY_VERSION:c.abilityVersion;
 if(!isRecord(c.relics)||Object.keys(c.relics).length!==ABILITY_KEYS.length||
   ABILITY_KEYS.some(key=>c.relics[key]!==relics[key]))c.relics=relics;
 delete c.relicOverride;
 return upgrade
}

function abilityStatus(key){
 return abilityOwned(key)?"已取得":abilityAvailable(key)?"教師試用":"還沒拿到"
}
function refreshAbilityUI(){
 updateSkillUI();renderKeyHints();renderRelicPanel();showMainEquipRefresh();refreshChar();
}
function reconcileAbilities(notifyRoom=true){
 const key=FORM_RELIC[battleScene?.form];
 if(key&&!abilityAvailable(key)){
  battleScene.revertForm("teacher");
  if(notifyRoom)battleScene.quest?.onAbilityReturned?.(key);
 }
 syncGear();refreshAbilityUI();
}
function grantAbility(key,source){
 if(!ABILITY_KEYS.includes(key)||abilityOwned(key))return false;
 S.relics[key]=true;
 /* 房間負責自己的石座演出與操作教學。 */
 save(true);refreshAbilityUI();
 if(RELICS[key])flashHotkeyHint("transform",[key]);
 return true
}
function returnAbility(key){
 if(!abilityOwned(key))return false;
 const form=RELICS[key]?.form;
 if(form&&battleScene?.form===form)battleScene.revertForm("teacher");
 S.relics[key]=false;
 battleScene?.quest?.onAbilityReturned?.(key);
 if(key==="airJump"&&S.loot.wear.boots==="b-moon")S.loot.wear.boots="b0";
 syncGear();save(true);refreshAbilityUI();
 return true
}
/* 只給自動測試用：長廊先不放怪，量動作時才不會被打斷。遊戲裡沒有開關，也不進存檔。 */
const FOES={off:false};
const FORM_RELIC={"狼":"wolf","霧":"mist","蝙蝠":"bat"};
/* 蝙蝠大小照真實比例：人高 150 px 當 170 公分，側飛的大型果蝠身長連翼約 75 公分，畫面上約 66 px（圖中約佔 display 的 .87）。 */
const FORM_BODY={"人":{w:42,h:74,display:150},"狼":{w:64,h:44,display:152,contentBottom:490},
 "蝙蝠":{w:40,h:32,display:76,contentBottom:455},"霧":{w:40,h:56,display:205,contentBottom:445}};
const WOLF_REACH={up:122,down:64}; /* 狼衝撞的上下範圍：飛行小怪飄到最高點時身體中心比狼高約 118；往下收窄，陽台上的狼不會隔著石板撞到地面小怪 */
/* 一鍵狼衝：由 base（原本的衝速）越衝越快，ramp 秒後到 base×top 的急速。
   rush＝助跑多少 px 算「衝起來了」（急速）：拖出殘影、無敵、撞得開怪；之前碰到怪會受傷並中斷。
   長廊的怪每 500 px 一隻、Boss 場從起點到牠身前 580 px，門檻要比這兩個實際跑得到的距離短（長廊起點到第一隻約 720）。速度之後仍會一路升到 top 倍。bounce＝超過 base 的幾倍撞到實物會彈回；skid＝放開後煞車的時間常數（秒）。grace＝急速停下變回人形後再無敵幾毫秒。 */
const WOLF_RUN={top:10,ramp:.92,rush:560,bounce:3,skid:.045,tap:280,bounceMs:340,bounceDist:170,bounceHop:52,grace:350};
/* 急速狼影：每隔 gap px 一隻，alpha／tint 由近到遠 */
const WOLF_ECHO={gap:118,alpha:[.92,.78,.63,.47,.32],tint:[0xdcebff,0xb8d4ff,0x96bcff,0x7aa6ff,0x6492ff]};
const AUTO_FORM_MS={"狼":450};
const AUTO_FORM_CD={"狼":1200};
const FLY_LOW_MANA=25; /* 飛行中魔力低於這個數就提醒先找地方落腳 */
const UPGRADE_COST=3; /* 每升一階消耗3月光碎片 */
/* v23 純邏輯（QA 可抽出單測，勿依賴 DOM/Phaser） */
const V23Logic={
 /* 跳躍圖：1 離地、2 上升、3 頂點、4 下落、5 落地。 */
 jumpFrame(vy,phase){
  if(phase==="land")return 5;
  if(vy<-535)return 1;
  if(vy<-175)return 2;
  if(vy<=175)return 3;
  return 4},
 /* 攻擊12幀=三連段×4幀；每段自己的前搖／判定窗／傷害倍率寫在 WEAPONS[job].stages。
    取消窗 cancelAt 起（連段內起手下限=武器冷卻62%，連段外/第三段後完整武器冷卻保留）、
    grace=段落結束後仍可接續的寬限 */
 comboTiming(weapon,stage){
  const st=weapon.stages[Math.min(Math.max(0,stage),weapon.stages.length-1)];
  return{dur:st.dur,frameStart:stage*4,hitStart:st.startup,hitEnd:st.startup+st.span,
   cancelAt:st.cancel??Math.max(st.startup+50,Math.round(st.dur*.62),Math.round(weapon.cd*.62)),
   grace:350,dmgMul:st.dmg}},
 /* 魔力變化率（/s，正=回復）：人8（鑑定師聚氣另加）、狼15（依階）、蝠上升/平飛分開、霧持續耗 */
 manaRate(form,stats,rising){
  if(form==="人")return 8;
  if(form==="狼")return stats&&stats.regen!=null?stats.regen:15;
  if(form==="蝙蝠")return -(rising?stats.riseDrain:stats.glideDrain);
  if(form==="霧")return -stats.drain;
  return 0},
 /* 技能鍵四態：locked鎖定 / cooldown冷卻 / nomana缺魔 / available可用（active=目前形態，可同鍵切回） */
 skillState(o){
  if(o.active)return "available";
  if(!o.unlocked)return "locked";
  if(o.cdLeft>0)return "cooldown";
  if(o.mana<o.entry)return "nomana";
  return "available"}
};
/* 存檔裡真正升到的等級；測試期間切換的等級另外記，不動到存檔 */
function relicLevel(key){const t=gearTrial()&&isRecord(S.trialLevels)?S.trialLevels[key]:0;return [1,2,3].includes(t)?t:savedRelicLevel(key)}
function savedRelicLevel(key){const lv=S.relicLevels&&S.relicLevels[key];return Math.min(3,Math.max(1,lv||1))}
/* v78 月兔靈：變身的入場與持續耗魔一起打折，畫面與扣魔讀同一份 */
function relicStats(key){
 const st=RELICS[key].tiers[relicLevel(key)-1],k=battleScene?.gear?.form??1;if(k===1)return st;
 const o={...st};for(const f of ["entry","drain","riseDrain","glideDrain"])if(o[f])o[f]=f==="entry"?Math.round(o[f]*k):o[f]*k;return o}
function formStats(form){const k=FORM_RELIC[form];return k?relicStats(k):null}
function grantMoonShards(n,why,announce=true){
 if(!n)return;S.moonShards=(S.moonShards||0)+n;save();renderRelicPanel();
 if(announce)setMsg("取得月光碎片 ×"+n+"（"+why+"），目前 "+S.moonShards+" 枚；3 枚可升一階遺物。")}
function isRecord(value){return value!==null&&typeof value==="object"&&!Array.isArray(value)}
let S;
try{moveOldSave()}catch(e){console.warn("搬移舊存檔",e)}
try{S=JSON.parse(sessionStorage.getItem(LIVE_STORE)||"null")}catch(e){}
/* v21 進度分班：classes[班級] 各一份 lit/exp/log/clues/boss/used/座號/裝備/Boss結算；
   S 上的同名字段是目前班級的參照（同一物件），舊存檔自動搬入其 cls 班。 */
function validBossStages(ids){return [...new Set((Array.isArray(ids)?ids:[]).map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=2))].sort((a,b)=>a-b)}
function validBossSeen(ids){const known=window.LessonEngine?.BOSS_BANK?.ids;
 return [...new Set((Array.isArray(ids)?ids:[]).map(String).filter(id=>known?known.includes(id):!!id))]}
/* v84 通用地圖進度整理：有註冊表時依註冊表驗證、去掉 64 筆上限與寫死三把鑰匙；
   讀存檔比 castle.js／zones.js 早，尚未註冊時保留合法字串。 */
function validWorld(w,zoneId){
 if(typeof Castle!=="undefined"&&(Castle.zone(zoneId)||!zoneId)){
  const z=Castle.zone(zoneId||"pro-01");
  if(z){
   const zs=Castle.validZoneSave(w,z.id);
   return {here:zs.here,safe:zs.safe,solved:zs.solved,keys:zs.keys,chests:zs.chests,short:zs.short,seen:zs.seen,log:zs.log,...(zs.puzzle&&{puzzle:zs.puzzle}),...(zs.trod&&{trod:zs.trod})};
  }
 }
 w=isRecord(w)?w:{};
 const ok=v=>typeof v==="string"&&/^[\w-]{1,24}$/.test(v),id=v=>ok(v)?v:"",
  list=(v,known)=>[...new Set((Array.isArray(v)?v:[]).filter(x=>ok(x)&&(!known||known.includes(x))))],
  count=v=>Number.isInteger(v)&&v>0?Math.min(v,99999):0,log={};
 for(const [k,v] of Object.entries(isRecord(w.log)?w.log:{}))if(ok(k)&&isRecord(v))
  log[k]={tries:count(v.tries),hints:count(v.hints),...(typeof v.first==="boolean"?{first:v.first}:{})};
 return {here:id(w.here),safe:id(w.safe),solved:list(w.solved),keys:list(w.keys,zoneId&&zoneId!=="pro-01"?null:["drop","moon","bell"]),
  chests:list(w.chests),short:list(w.short),seen:list(w.seen),log,...(isRecord(w.trod)&&{trod:w.trod})};
}
function blankClass(){return{skipped:[],lit:[],exp:{},log:[],clues:[],boss:100,bossStages:[],used:[],seatMin:1,seatMax:40,equipment:[],bossSubmit:null,abilityVersion:ABILITY_VERSION,relics:emptyAbilities(),relicLevels:{wolf:1,mist:1,bat:1},moonShards:0,shardsCollected:[],bossShardGranted:false,bossSeen:[],jobPass:false,loot:freshLoot(),hero:validHero(),quest:validQuest(),study:validStudy(),hallChest:false,told:[]}}
/* v82 學習紀錄（只存在這台裝置，給「冒險證明」看）：每關每頁第一次作答對不對、答錯幾次、敗北幾次；重打不覆蓋第一次。
   tries／hints＝按下確認的次數、看到提示的次數（累計）；只有從第一次作答就記起的才有這兩欄，舊紀錄沒有＝未知，不可當 0。
   review＝在那一關問的複習題答對沒有。課堂 EXP、戰鬥等級都不看這份。 */
const STUDY_PAGES={"pro-01":1,"pro-02":2,"pro-03":2,"pro-04":1,"pro-05":1,"ch1-giant":2};
function validStudy(v){
 v=isRecord(v)?v:{};const n=x=>Number.isInteger(x)&&x>0?Math.min(x,99):0,out={review:{}},old=isRecord(v.review)?v.review:{};
 for(const [id,pages] of Object.entries(STUDY_PAGES)){
  const e=isRecord(v[id])?v[id]:{},first=Array.isArray(e.first)?e.first:[];
  out[id]={first:Array.from({length:pages},(_,i)=>typeof first[i]==="boolean"?first[i]:null),miss:n(e.miss),lose:n(e.lose)};
  if(n(e.tries)){out[id].tries=n(e.tries);out[id].hints=n(e.hints)}
  if(typeof old[id]==="boolean")out.review[id]=old[id]}
 return out}
/* v73 探索關卡進度：每關一份 {talk,found,pass,lose}；自動把 v72 平面格式轉進 pro-01，濾掉未知關卡與線索 */
function validQuestEntry(e,allowed,zoneId){
 e=isRecord(e)?e:{};
 const found=allowed
  ?[...new Set((Array.isArray(e.found)?e.found:[]).filter(id=>typeof id==="string"&&allowed.includes(id)))]
  :[...new Set((Array.isArray(e.found)?e.found:[]).filter(id=>typeof id==="string"))];
 const out={talk:e.talk===true,found,pass:e.pass===true,lose:Number.isInteger(e.lose)&&e.lose>0?Math.min(e.lose,99):0};
 if(Number.isInteger(e.answered)&&e.answered>0)out.answered=Math.min(2,e.answered);
 if(isRecord(e.world))out.world=validWorld(e.world,zoneId);
 return out;
}
function validQuest(q){
 if(!isRecord(q))return {};
 const isFlat=["talk","found","pass","lose"].some(k=>Object.hasOwn(q,k))&&!Object.values(q).some(isRecord);
 /* quest-rooms.js 還沒載到時不可把其他關的進度洗掉，原樣保留合法物件 */
 if(typeof QUEST_ROOMS==="undefined"){
  if(isFlat)return {"pro-01":validQuestEntry(q,null)};
  const out={};
  for(const [id,val] of Object.entries(q))if(isRecord(val))out[id]=validQuestEntry(val,null,id);
  return out;
 }
 const ids=Object.keys(QUEST_ROOMS),out={};
 const hasRoomKey=ids.some(id=>Object.hasOwn(q,id));
 if(hasRoomKey){
  for(const id of ids){
   if(!Object.hasOwn(q,id))continue;
   const allowed=(QUEST_ROOMS[id]?.props||[]).map(p=>p.id);
   out[id]=validQuestEntry(q[id],allowed,id);
  }
 }else if(["talk","found","pass","lose"].some(k=>Object.hasOwn(q,k))&&Object.hasOwn(QUEST_ROOMS,"pro-01")){
  const allowed=(QUEST_ROOMS["pro-01"]?.props||[]).map(p=>p.id);
  out["pro-01"]=validQuestEntry(q,allowed,"pro-01");
 }
 return out;
}
function localDay(){
 const now=new Date();
 return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
function beginLesson(c,day){
 c.lessonFrom=c.log.length;c.lessonDate=day;c.used.length=0;
}
function ensureLesson(c,day){
 const from=c.lessonFrom;
 if(Number.isSafeInteger(from)&&from>=0&&from<=c.log.length){
  // 早期有起點但沒有日期的存檔，從這堂最後一筆推算，保留同日重開的上限。
  if(!c.lessonDate)c.lessonDate=from<c.log.length?c.log.at(-1)[0]:day;
  if(c.lessonDate===day)return false;
 }
 // 舊版沒有起點，連今天的舊紀錄也只能視為歷史。不可用預設 0 混同第一堂。
 beginLesson(c,day);return true;
}
function classState(cls){cls=String(cls||"112");if(!isRecord(S.classes))S.classes={};
 if(!Object.hasOwn(S.classes,cls)||!isRecord(S.classes[cls]))
  Object.defineProperty(S.classes,cls,{value:blankClass(),enumerable:true,writable:true});
 const c=S.classes[cls],b=blankClass();
 migrateAbilities(c);
 for(const k of ["log","used","skipped","lit","bossStages","clues","equipment","shardsCollected","told"])
  if(!Array.isArray(c[k]))c[k]=b[k];
 c.bossStages=validBossStages(c.bossStages);
 c.bossSeen=validBossSeen(c.bossSeen);
 for(const k of ["exp","relicLevels"])if(!isRecord(c[k]))c[k]=b[k];
 for(const key of Object.keys(RELICS)){
  if(![1,2,3].includes(c.relicLevels[key]))c.relicLevels[key]=1;
 }
 c.seatMin??=b.seatMin;c.seatMax??=b.seatMax;
 if(!seatRangeValid(c.seatMin,c.seatMax)){c.seatMin=b.seatMin;c.seatMax=b.seatMax}
 if(!Number.isFinite(c.boss)||c.boss<0||c.boss>100)c.boss=b.boss;
 if(!isRecord(c.bossSubmit))c.bossSubmit=null;
 c.bossShardGranted=c.bossShardGranted===true;
 if(typeof c.moonShards==="string")c.moonShards=Number(c.moonShards);
 if(!Number.isFinite(c.moonShards)||c.moonShards<0)c.moonShards=0;
 if(typeof c.jobPass!=="boolean")c.jobPass=c.boss===0; /* v77 以前就打贏的人也有一次換職業的機會 */
 c.loot=checkedLoot(c.loot);c.hero=validHero(c.hero);c.quest=validQuest(c.quest);c.study=validStudy(c.study);c.hallChest=c.hallChest===true;
 if(isRecord(c.castle)&&typeof Castle!=="undefined"){
  c.castle=Castle.validCastleWorld(c.castle);
  for(const [zid,zv] of Object.entries(c.castle.zones)){
   const z=Castle.zone(zid),sid=z?.stageId||zid;
   if(z&&isRecord(c.quest[sid])){
    /* 兩份都在（例如退回舊快取分頁玩過再回新版）→ 取聯集後再共指同一份物件 */
    const merged=isRecord(c.quest[sid].world)&&c.quest[sid].world!==zv
     ?Castle.mergeZoneSave(zv,c.quest[sid].world,zid):zv;
    c.castle.zones[zid]=merged;c.quest[sid].world=merged;
   }
  }
  /* 若舊版只在 q.world 有進度、c.castle.zones 還沒這區，也併進來 */
  for(const [sid,q] of Object.entries(c.quest)){
   if(!isRecord(q)||!isRecord(q.world))continue;
   const zid=Castle.zoneByStage(sid)?.id||sid;
   if(!c.castle.zones[zid]){const zs=Castle.validZoneSave(q.world,zid);c.castle.zones[zid]=zs;q.world=zs}
  }
 }
 return c}
function applyClass(cls){const next=String(cls||S.cls||"112"),switched=S.cls!==next;S.cls=next;const c=classState(S.cls);
 if(switched&&typeof CastleRun!=="undefined")CastleRun.reset();
 // 只在載入班級時檢查明細。略過壞列時同步調整起點，避免把本堂紀錄移到歷史。
 const from=c.lessonFrom;
 if(c.log.some(row=>!Array.isArray(row)||row.length<6)){
  c.log=c.log.filter((row,i)=>{
   if(Array.isArray(row)&&row.length>=6)return true;
   if(Number.isSafeInteger(from)&&i<from)c.lessonFrom--;
   return false;
  });
 }
 if(c.equipment.some(it=>!isRecord(it)))c.equipment=c.equipment.filter(isRecord);
 ensureLesson(c,localDay());
 c.lit=validLit(c.lit);c.bossStages=validBossStages(c.bossStages);
 S.lit=c.lit;S.exp=c.exp;S.log=c.log;S.clues=c.clues;S.boss=c.boss;S.bossStages=c.bossStages;S.used=c.used;
 S.seatMin=c.seatMin;S.seatMax=c.seatMax;S.equipment=c.equipment;S.bossSubmit=c.bossSubmit;
 S.abilityVersion=c.abilityVersion;S.relics=c.relics;delete S.relicOverride;S.relicLevels=c.relicLevels;
 S.moonShards=c.moonShards;S.shardsCollected=c.shardsCollected;S.bossShardGranted=c.bossShardGranted;S.loot=c.loot;S.hero=c.hero;S.quest=c.quest;S.jobPass=c.jobPass;S.study=c.study;S.hallChest=c.hallChest;S.told=c.told;
 if(isRecord(c.castle))S.castle=c.castle;else delete S.castle;
 const sm=document.getElementById("seatMin"),sx=document.getElementById("seatMax"),ci=document.getElementById("cls");
 if(sm)sm.value=c.seatMin;if(sx)sx.value=c.seatMax;if(ci)ci.value=S.cls;
 pruneGear();
 return c}
function syncClass(){const c=classState(S.cls);
 c.lit=S.lit;c.exp=S.exp;c.log=S.log;c.clues=S.clues;c.boss=S.boss;c.bossStages=validBossStages(S.bossStages);S.bossStages=c.bossStages;c.used=S.used;
 c.seatMin=S.seatMin;c.seatMax=S.seatMax;
 S.seatMin=c.seatMin;S.seatMax=c.seatMax;c.equipment=S.equipment||[];c.bossSubmit=S.bossSubmit||null;
 c.relics=S.relics||c.relics;
 c.relicLevels=S.relicLevels||c.relicLevels;c.moonShards=S.moonShards||0;
 c.shardsCollected=S.shardsCollected||[];c.bossShardGranted=!!S.bossShardGranted;c.loot=S.loot=checkedLoot(S.loot);c.hero=S.hero=validHero(S.hero);c.quest=S.quest=validQuest(S.quest);c.jobPass=!!S.jobPass;c.study=S.study=validStudy(S.study);c.hallChest=!!S.hallChest;c.told=S.told||=[];
 if(isRecord(S.castle))c.castle=typeof Castle!=="undefined"?Castle.validCastleWorld(S.castle):S.castle;else delete c.castle}
/* 讀回來的進度（分頁暫存、紀錄格、舊版存檔）都從這裡檢查與補齊 */
function normalizeState(v){
S=isRecord(v)?v:blankState();
if(S.job==="engineer")S.job="mechanic"; /* 舊存檔相容：職業代號維持 mechanic */
if(typeof S.job!=="string"||!Object.hasOwn(JOBS,S.job))S.job="builder"; if(S.gender!=="男版"&&S.gender!=="女版")S.gender="女版";
if(!isRecord(S.classes)){const legacy=blankClass();
 legacy.lit=S.lit||[];legacy.exp=S.exp||{};legacy.log=S.log||[];legacy.clues=S.clues||[];
 legacy.bossSubmit=S.bossSubmit||null;legacy.bossShardGranted=!!S.bossShardGranted;
 legacy.boss=S.boss==null?100:S.boss;legacy.used=S.used||[];
 legacy.seatMin=S.seatMin||1;legacy.seatMax=S.seatMax||40;legacy.equipment=S.equipment||[];
 legacy.abilityVersion=S.abilityVersion;
 if(S.relics)legacy.relics=S.relics;if(S.relicOverride)legacy.relicOverride=S.relicOverride;
 if(isRecord(S.loot))legacy.loot=S.loot;else legacy.loot=freshLoot(S.gearOn);
 if(isRecord(S.castle))legacy.castle=S.castle;
 if(S.relicLevels)legacy.relicLevels=S.relicLevels;legacy.moonShards=S.moonShards||0;
 legacy.shardsCollected=S.shardsCollected||[];legacy.bossShardGranted=!!S.bossShardGranted;
 if(S.quest)legacy.quest=S.quest;
 legacy.jobPass=S.jobPass??legacy.boss===0;
 S.classes={[String(S.cls||"112")]:legacy}}
delete S.calmMode; /* v78 拿掉平靜模式，舊存檔開著的也恢復有怪 */
/* v64 的八件裝備搬進新的部位（每班各一份） */
let migrated=false;
 for(const [id,c] of Object.entries(S.classes)){
  if(!isRecord(c))continue;
  if(!isRecord(c.loot))c.loot=freshLoot(S.gearOn);
  /* 舊分頁有時只留下現行班級的位置副本。 */
  if(id===String(S.cls||"112")&&!isRecord(c.castle)&&isRecord(S.castle))c.castle=S.castle;
  if(migrateAbilities(c))migrated=true;
  classState(id);
 }
 delete S.gearOn;
S.transformMode=S.transformMode==="manual"?"manual":"auto"; /* v24 預設一鍵自動化，老師面板可切手動示範 */
return migrated
}
function seatRangeValid(min,max){return Number.isSafeInteger(min)&&Number.isSafeInteger(max)&&min>=1&&max>=min&&max-min<1000}
const migratedLiveAbilities=normalizeState(S);
function htmlText(value){return String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")}
let pickedJob=S.job,pickedGender=S.gender,currentRoom=null,timerInt=null;
const revealedRooms=new Map();
const $=id=>document.getElementById(id);
function setBg(n){document.body.dataset.bg=n}
/* 先記在這個分頁，再排一次自動存檔（slots.js） */
function save(immediate=false){if(deviceWiped)return;syncClass();if(S.started)S.run||=Date.now().toString(36)+Math.random().toString(36).slice(2,8);try{sessionStorage.setItem(LIVE_STORE,JSON.stringify(S))}catch(e){}if(immediate)flushAuto(true);else queueAuto()}
function statBar(cls,label,val,max,show){return `<div class="stat ${cls}"><span>${label}</span><div class="track"><div class="fill" style="width:${Math.min(100,Math.round(val/max*100))}%"></div></div><b>${show}</b></div>`}
function heroSheetOf(job,gender){return "hero-"+job+"-"+(gender==="男版"?"m":"f")}
function portrait(job){
 const art=job+"-"+(pickedGender==="男版"?"m":"f");
 return `<img class="portrait-art" data-art="${art}" src="${heroPortrait(art)}" decoding="sync" alt="">`;
}
function renderPreview(){const j=JOBS[pickedJob];
 $("heroPreview").innerHTML=`<span class="pv-hole">${portrait(pickedJob)}</span>`;
 $("previewName").textContent=j.name+"（"+pickedGender+"）";$("previewRoleText").textContent=j.role+"・"+j.weapon;
 $("previewWeapon").src="assets/hd14/weapon-"+pickedJob+".webp";
 $("btnMale").classList.toggle("sel-gender",pickedGender==="男版");
 $("btnFemale").classList.toggle("sel-gender",pickedGender==="女版")}
function renderJobs(){
 $("jobs").innerHTML=Object.entries(JOBS).map(([k,j])=>`
  <div class="card job ${k===pickedJob?'sel':''}" onclick="pickJob('${k}')" role="button" tabindex="0"
    aria-pressed="${k===pickedJob}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}">
   <div class="portrait"><div class="mini-hero">${portrait(k)}</div></div>
   <h2>${j.name}</h2><div class="pick">${j.pick}</div><p>${j.role}</p><p class="small">${j.desc}</p>
   <p class="weapon-line"><span class="weapon-icon"><img class="weapon-ico" src="assets/hd14/weapon-${k}.webp" alt=""></span><b>${j.weapon}</b></p>
   ${statBar("hp","HP",j.hp,160,j.hp)}${statBar("atk","攻擊",j.atk,24,j.atk)}${statBar("","暴擊",j.crit,.25,Math.round(j.crit*100)+"%")}
  </div>`).join("");
}
function pickJob(k){
 pickedJob=k;
 document.querySelectorAll("#jobs .job").forEach((el,i)=>{
  const selected=Object.keys(JOBS)[i]===k;
  el.classList.toggle("sel",selected);el.setAttribute("aria-pressed",String(selected));
 });
 renderPreview();
}
function pickGender(g){pickedGender=g;renderJobs();renderPreview()}
function refreshTitle(){const n=readSlots().filter(Boolean).length,back=$("btnContinue"),auto=readAuto();
 back.hidden=!hasLive()&&!auto;back.textContent=hasLive()?`回到剛才的冒險（${S.lit.length}/5 房）`:auto?`接著上次的冒險：${slotLine(auto)}`:"";
 const loc=$("resumeLocation"),source=hasLive()?S:auto?.data;
 loc.textContent=[journalLocationText(source),source?.fromPass?"由密語恢復":""].filter(Boolean).join("・");loc.hidden=!loc.textContent;
 $("btnLoad").disabled=false;$("loadNote").textContent=n||auto?`讀取紀錄（${n}/${SLOT_COUNT}${n?"":"・有自動存檔"}）`:"讀取紀錄";renderTeacher()}
const SCREENS=["scr-title","scr-select","scr-game","scr-main","scr-student"];
function showScreen(id){SCREENS.forEach(s=>$(s).classList.toggle("hidden",s!==id))}
function showTitle(){setBg("title");showScreen("scr-title");$("topbar").classList.add("hidden");refreshTitle()}
function setInGameFlag(on){try{on?sessionStorage.setItem("wangcheng-ingame","1"):sessionStorage.removeItem("wangcheng-ingame")}catch(e){}}
/* 自動續玩斷路器：記憶體不足時 iOS 會殺頁重載。進場還沒完成就被重載，或 60 秒內第 2 次自動續玩，
   就停在主選單讓使用者自己按「繼續」（這局還在分頁裡），避免重載死循環。 */
function setBooting(on){try{on?sessionStorage.setItem("wangcheng-booting","1"):sessionStorage.removeItem("wangcheng-booting")}catch(e){}}
function takeAutoResume(){
 try{
  if(sessionStorage.getItem("wangcheng-ingame")!=="1"||!hasLive())return false;
  const now=Date.now(),last=+sessionStorage.getItem("wangcheng-autoreload-at")||0;
  if(sessionStorage.getItem("wangcheng-booting")==="1"||now-last<60000){setInGameFlag(false);setBooting(false);return false}
  sessionStorage.setItem("wangcheng-autoreload-at",String(now));return true;
 }catch(e){return false}}
function backToTitle(){enterAgain=false;pendingJournalRoom=null;$("battleResult").textContent="";setInGameFlag(false);
 if(typeof CastleRun!=="undefined")CastleRun.reset();
 if(battleScene?.mode==="explore"&&battleScene.hero){S.posX=Math.round(battleScene.hero.x);journalLocation("hall")}
 save(true);leaveBossArena();pauseExplore();showTitle()}


