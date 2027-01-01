"use strict";
/* v97 小怪有弱點（T-67）。規格：docs/設計稿_v97_成長有感與難度.md 的 D。
   三類，每一類每個職業不靠裝備都打得出來；打中＝傷害 ×1.3（只乘一次）、傷害字旁出現「弱點」、多一聲短重音。
   打不中不扣傷害。守衛與 Boss 沒有弱點（牠們不走 damageMob）。新增怪要加進這張表，tests/weakness-v97.cjs 會掃。 */
const WEAK_MUL=1.3;
const WEAK_TYPES={
 hard:{name:"硬殼",tip:"這種怪有硬殼：普攻第三下，或跳起來往下打，特別有效。",
  kinds:["skeleton","archer","hound","gargoyle","boneguard","rollbug","rubble","clockwork","spider"]},
 fly:{name:"會飛",tip:"會飛的怪：跳起來打特別有效，落雷也行。",
  kinds:["imp","raven","snakehead"]},
 ink:{name:"紙墨幽魂",tip:"紙墨、水和幽魂怕魔法：用你的職業魔法打特別有效。",
  kinds:["grimoire","inkslime","quill","portrait","ghost","mimic","merman"]}};
const WEAK_KIND=Object.fromEntries(Object.entries(WEAK_TYPES).flatMap(([cat,t])=>t.kinds.map(k=>[k,cat])));
const weakCategory=kind=>WEAK_KIND[kind]||null;
/* 這一下算不算打中弱點。a＝{basic 人形普攻, stage 連擊第幾下, air 離地, falling 往下掉, spell 職業魔法,
   lightning 落雷, pierce 貫穿光彈, fireAll 爆裂杖, fireThird 第三下帶火} */
function weakMatch(cat,a){
 if(cat==="hard")return !!(a.basic&&(a.stage===2||a.air&&a.falling));
 if(cat==="fly")return !!(a.lightning||a.basic&&(a.air||a.pierce));
 if(cat==="ink")return !!(a.spell||a.basic&&(a.fireAll||a.fireThird&&a.stage===2));
 return false;
}
/* 讓弱點更容易打出來的裝備：說明多一句 */
const WEAK_GEAR={
 "w-builder-1":"落雷對會飛的怪特別有效","w-mechanic-6":"落雷對會飛的怪特別有效","w-appraiser-4":"光彈對會飛的怪特別有效","b-spike":"跳起來打，對會飛的怪特別有效",
 "c-fire":"第三下帶火，對紙墨幽魂特別有效","a-star":"第三下帶星火，對紙墨幽魂特別有效","w-appraiser-2":"爆炸帶火，對紙墨幽魂特別有效",
 "w-builder-3":"重擊打得遠，對硬殼怪特別順手","w-builder-4":"重擊出得快，對硬殼怪特別順手","w-mechanic-1":"重擊丟得遠，對硬殼怪特別順手",
 "o4":"重擊更常出，對硬殼怪有利","b-star":"重擊更常出，對硬殼怪有利","a-wind":"重擊更常出，對硬殼怪有利","o13":"重擊更常出，對硬殼怪有利",
 "b-colossus":"重擊更常出，對硬殼怪有利","b-cloister":"重擊更常出，對硬殼怪有利"};
if(typeof GEAR!=="undefined")for(const g of GEAR)if(WEAK_GEAR[g.id])g.good+="；"+WEAK_GEAR[g.id];

/* ===== 接上戰鬥場景 ===== */
/* 血條旁的小圖示（程式畫，跟血條一起出現與消失）：鎚＝硬殼、翅膀＝會飛、火＝紙墨幽魂 */
const WEAK_ICON={
 hard(x){
  x.save();x.translate(20,20);x.rotate(Math.PI/4);x.fillStyle="#d89a5c";x.fillRect(-2.5,-6,5,22); /* 長柄才看得出是鎚子 */
  x.fillStyle="#e8ecf8";x.fillRect(-10,-14,20,10);x.fillStyle="#9aa6c8";x.fillRect(-10,-7,20,3);x.restore();
 },
 fly(x){
  x.fillStyle="#eaf4ff";x.beginPath();x.moveTo(8,28);x.bezierCurveTo(8,12,22,8,34,9);x.bezierCurveTo(31,14,29,15,26,16);x.bezierCurveTo(30,17,31,18,32,19);
  x.bezierCurveTo(27,22,24,22,21,22);x.bezierCurveTo(24,23,25,24,26,26);x.bezierCurveTo(19,28,13,28,8,28);x.fill();
  x.strokeStyle="#7fa8e8";x.lineWidth=2;x.beginPath();x.moveTo(11,26);x.quadraticCurveTo(17,17,28,12);x.stroke();
 },
 ink(x){
  x.fillStyle="#ffb13c";x.beginPath();x.moveTo(20,6);x.bezierCurveTo(25,13,31,16,30,25);x.bezierCurveTo(29,31,25,34,20,34);x.bezierCurveTo(14,34,10,31,10,24);
  x.bezierCurveTo(10,19,13,17,15,14);x.bezierCurveTo(16,18,18,19,19,19);x.bezierCurveTo(18,14,18,10,20,6);x.fill();
  x.fillStyle="#fff0a8";x.beginPath();x.moveTo(20,19);x.bezierCurveTo(23,23,25,25,24,29);x.bezierCurveTo(23,32,17,32,16,29);x.bezierCurveTo(15,25,18,23,20,19);x.fill();
 }
};
if(typeof BattleScene!=="undefined"&&BattleScene){
 Object.assign(BattleScene.prototype,{
  /* 打中弱點回傳類別，沒中回傳 null。練習用的骷髏與金色信鬼沒有弱點 */
  weakFoeHit(m,hit,impact){
   const cat=weakCategory(m.getData("kind"));if(!cat||m.getData("practice")||m.getData("gold"))return null;
   const a={lightning:impact==="proc"&&!!this.lightning};
   if(hit&&impact!=="proc"){
    a.spell=!!hit.spell;
    if(!hit.spell&&!hit.ultimate&&this.form==="人"){
     const b=this.hero.body,up=!(b.blocked.down||b.touching.down),air=hit.offFloor??up; /* 看出手當下：地上射出光彈再起跳不算跳擊 */
     Object.assign(a,{basic:true,stage:hit.stage,air,falling:air&&(!up||b.velocity.y>0), /* 空中出手、落地那一刻打中也算往下打 */
      pierce:this.arm.g.id==="w-appraiser-4",fireAll:this.arm.g.id==="w-appraiser-2",
      fireThird:wornId("charm")==="c-fire"||wornId("aura")==="a-star"});
    }
   }
   return weakMatch(cat,a)?cat:null;
  },
  /* 大絕打任何一類都吃同一份加成，不然普攻一直打弱點就會追過大絕（最高守則：大絕要勝過同時間的普攻）。
     不跳「弱點」兩字：弱點的玩法還是要靠第三下、跳擊、職業魔法自己找出來 */
  weakUlt(m,hit,impact){return !!(hit&&impact!=="proc"&&(hit.ultimate||hit.spell)&&weakCategory(m.getData("kind"))&&!m.getData("practice")&&!m.getData("gold"))},
  /* 打中的當下：回傳傷害字前面要加的字（同一隻短時間內只跳一次）、一聲重音、第一次見到這一類出一行說明 */
  weakShow(m,cat){
   const now=this.time.now;
   if(now-(m.getData("weakAt")??-1e9)<120)return "";
   m.setData("weakAt",now);playSfx("weak");
   const key="weak:"+cat;
   if(!S.told?.includes(key)){(S.told||=[]).push(key);save();setMsg(WEAK_TYPES[cat].tip,true)}
   return "弱點 ";
  },
  weakTexture(cat){
   const key="weak-"+cat;
   if(!this.textures.exists(key))this.textures.addCanvas(key,fbCanvas(1,40,40,x=>{
    x.fillStyle="rgba(9,12,32,.92)";x.beginPath();x.arc(20,20,19,0,Math.PI*2);x.fill();
    x.strokeStyle="rgba(243,210,122,.9)";x.lineWidth=2;x.beginPath();x.arc(20,20,18,0,Math.PI*2);x.stroke();
    WEAK_ICON[cat](x);
   }));
   return key;
  },
  /* 每幀跟著血條走 */
  weakIcon(m,show,alpha,y){
   let icon=m.weakMark;
   if(!icon){
    const cat=show&&!m.getData("practice")&&!m.getData("gold")&&weakCategory(m.getData("kind"));if(!cat)return;
    icon=m.weakMark=this.add.image(m.x,y,this.weakTexture(cat)).setDepth(15.2).setScale(.5);
    m.once("destroy",()=>icon.destroy());
   }
   const hidden=m.more?.pit||m.getData("untouchable")&&m.alpha<.5; /* 水裡的魚人：血條收著，圖示也收著 */
   icon.setVisible(show&&!hidden).setAlpha(alpha).setPosition(m.x-34,y)
    .setScale(.5*Math.min(1.45,Math.max(1,820/(this.game.canvas.clientWidth||1170)))); /* 手機畫面縮得小，圖示放大到看得出是什麼 */
  }
 });
 const P=BattleScene.prototype,armEffect=P.armEffect,died=P.moreFoeDied;
 /* 只有落雷武器打出來的附加傷害算「落雷」（毒、隕星、反彈不算） */
 P.armEffect=function(hit,landed,arm){
  const was=this.lightning;this.lightning=arm.fx==="bolt";
  try{return armEffect.apply(this,arguments)}finally{this.lightning=was}
 };
 P.moreFoeDied=function(m){died?.call(this,m);m.weakMark?.setVisible(false)};
 /* 出手當下人是不是離地，記在這一段的每個判定上（含迴旋丟出的去、回） */
 const swing=P.startComboStage;
 P.startComboStage=function(){
  const air=!this.heroOnFloor(),old=new Set(this.attacks),thrown=this.boomerang;
  const out=swing.apply(this,arguments);
  for(const a of this.attacks)if(!old.has(a))a.offFloor=air;
  const b=this.boomerang;if(b&&b!==thrown)b.out.offFloor=b.back.offFloor=air;
  return out;
 };
}
