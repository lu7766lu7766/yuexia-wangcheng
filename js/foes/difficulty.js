"use strict";
/* v97 三種難度（T-67）＋越後面的怪越兇。規格：docs/設計稿_v97_成長有感與難度.md 的 A、B。
   倍率只乘在「怪打人」那一側（foeDmg／guardDmg 由各招式自己呼叫），陷阱、掉洞走 hurtHero，不受影響。
   不靠加血拉長：哪一種難度、哪一區，怪的血都不會比中間難度多。守衛與 Boss 只有打人的傷害跟著難度變。
   難度記在班級存檔（classState(班).difficulty），舊存檔沒有這一欄＝中間。進下一間房才生效（房間建立時取快照）。 */
const DIFFICULTY={
 easy:{name:"簡單",note:"怪打人比較輕、比較好打倒，出手也慢一點，菁英晚一點才發怒。",dmg:.7,hp:.8,warn:1,gap:1.25},
 normal:{name:"中間",note:"原本的難度。",dmg:1,hp:1,warn:2,gap:1},
 hard:{name:"困難",note:"怪打人更痛、出手更快，菁英更早發怒，血量不變。",dmg:1.35,hp:1,warn:3,gap:.85}};
/* 越後面越兇，只管小怪與菁英：城門、主幹、信使大廳 ×1；地圖室、分揀室、回信室 ×1.15；第 1 章 ×1.3。守衛各自調過，不乘 */
const ZONE_TIERS=[{dmg:1,gap:1},{dmg:1.15,gap:.94},{dmg:1.3,gap:.88}];
const ZONE_TIER={"pro-03":1,"pro-04":1,"pro-05":1,ch1:2,"ch1-stack":2,"ch1-frames":2,"ch1-giant":2};
const EASY_ASK={deaths:3,text:"覺得太難，可以到設定的「難度」改成簡單。"};

const difficultyId=v=>Object.hasOwn(DIFFICULTY,v)?v:"normal";
/* 一間房用的整組倍率：dmg＝小怪與菁英打人、guard＝守衛與 Boss 打人、hp＝小怪血量、warn＝同時預警最多幾隻、gap＝小怪出手間隔 */
function roomTune(id,zone){
 const d=DIFFICULTY[difficultyId(id)],z=ZONE_TIERS[ZONE_TIER[zone]||0];
 return {id:difficultyId(id),dmg:d.dmg*z.dmg,guard:d.dmg,hp:d.hp,warn:d.warn,gap:d.gap*z.gap};
}

const Difficulty={
 /* 測試與平衡機器人用：true＝整套不套用（當成 v96） */
 off:false,
 deaths:{},asked:false,
 get(){return difficultyId(typeof S!=="undefined"?S.classes?.[S.cls]?.difficulty:null)},
 set(id){
  if(typeof battleScene!=="undefined")battleScene?.diffRoom?.(); /* 先把目前這間房定下來，才會是「下一間房」生效 */
  classState(S.cls).difficulty=difficultyId(id);save();this.render();
 },
 /* 設定頁那一列 */
 render(){
  if(typeof document==="undefined")return;
  const box=document.getElementById("setDiff");if(!box)return;
  const now=this.get(),title=document.getElementById("scr-title"),tab=document.getElementById("setTabDiff");
  for(const b of box.querySelectorAll("[data-diff]"))b.setAttribute("aria-pressed",String(b.dataset.diff===now));
  document.getElementById("diffNote").textContent=DIFFICULTY[now].note;
  /* 主選單還沒有「這一局」可以存：分頁收起來，進了遊戲才出現 */
  tab.hidden=!title.classList.contains("hidden");
  const card=box.closest(".settings-card");
  if(tab.hidden&&card.dataset.tab==="difficulty")UI94.setTab("control");
 },
 /* 同一間房被打倒第 3 次：回到存檔點、站起來以後提示一次 */
 fell(s){
  if(typeof Playtime!=="undefined")Playtime.count("downs");
  const key=s.cfg.zone||s.cfg.mode,n=this.deaths[key]=(this.deaths[key]||0)+1;
  if(n<EASY_ASK.deaths||this.asked||this.get()==="easy")return;
  this.asked=true;
  const wait=()=>{const b=battleScene;if(!b)return;if(b.dead){setTimeout(wait,300);return}setTimeout(()=>{if(battleScene&&!battleScene.ended)setMsg(EASY_ASK.text,true)},1800)};
  setTimeout(wait,300);
 }
};

if(typeof BattleScene!=="undefined"&&BattleScene){
 Object.assign(BattleScene.prototype,{
  /* 這間房的倍率。換房會換一份 cfg，所以拿 cfg 當房間的身分證 */
  diffRoom(){
   if(this.diffFor!==this.cfg||!this.diffSnap){
    this.diffFor=this.cfg;
    this.diffSnap=Difficulty.off?roomTune("normal",null):roomTune(Difficulty.get(),typeof Castle!=="undefined"?Castle.zoneOf(this.cfg.zone):null);
   }
   return this.diffSnap;
  },
  foeDmg(n){return Math.max(1,Math.round(n*this.diffRoom().dmg))},
  guardDmg(n){return Math.max(1,Math.round(n*this.diffRoom().guard))},
  foeGap(){return this.diffRoom().gap},
  warnMost(){return this.diffRoom().warn},
  /* 打完一招以後的冷卻。rest＝前面那段收招破綻（不縮短，才看得出什麼時候能打），整個出手間隔照倍率變 */
  foeCool(rest,cool){return Math.max(0,(rest+cool)*this.foeGap()-rest)},
  /* 小怪與菁英生出來的血量（陪練的骷髏不算） */
  diffHp(m){
   const k=this.diffRoom().hp;if(k===1||m.getData("practice"))return;
   const hp=Math.max(1,Math.round(m.getData("maxhp")*k));m.setData({hp,maxhp:hp});
  }
 });
 const P=BattleScene.prototype,die=P.die,openSettingsBefore=openSettings;
 P.die=function(...a){const was=this.dead,out=die.apply(this,a);if(!was&&this.dead)Difficulty.fell(this);return out};
 openSettings=function(...a){const out=openSettingsBefore.apply(this,a);Difficulty.render();return out};
 document.getElementById("setDiff")?.addEventListener("click",e=>{const b=e.target.closest("[data-diff]");if(b)Difficulty.set(b.dataset.diff)});
}
