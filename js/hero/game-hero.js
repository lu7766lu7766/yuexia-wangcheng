/* 原 game.js 拆出，載入順序見 index.html，不可調換。
   本檔：戰鬥資料：觸控輸入狀態、武器與打擊範圍、主角每個動作的圖與站高。 */
"use strict";
/* ARPG 戰鬥（Phaser 3.60，1170×540，FIT；缺圖自動色塊 fallback） */
const resetTouchControls=[];
/* 手指還在不在，以觸控事件的 touches 為準：平板的多指手勢、通知列會把手指收走卻不送「放開」，
   搖桿或按鍵就一直以為還按著（使用者 2027-01-01：人物一直往同一邊走，推不動）。每次碰到或離開畫面都對一遍，不在的就放掉。 */
const lostTouchChecks=[];
for(const t of ["touchstart","touchend","touchcancel"])addEventListener(t,e=>{
  const fingers=[...(e.touches||[])],on=fingers.map(f=>f.target);for(const check of lostTouchChecks)check(on,fingers)},{capture:true,passive:true});
/* 轉方向後搖桿的圓心、按鍵的位置都換了：放掉重按 */
addEventListener("orientationchange",()=>resetBattleInput(false));
const REST_BUFFER_MS=150; /* 重擊喘息結束前多久內按下才接上 */
const BattleInput = { left: false, right: false, jump: false, attack: false, dash: false, magic: false, wolf: false, axisX: 0, axisY: 0, joyActive: false,
  jumpTap: false, attackTap: false, used: false, dashTap: false, magicTap: false }; /* 職技在按下時記住方向，同幀放開搖桿也不反向。 */
/* stick＝短演出用：拇指還按在搖桿上就留著，演完接著走，不用放開再按（鍵盤本來就是這樣） */
let keepStick=false;
function resetBattleInput(clearScene=true,stick=false){
 const held=stick&&BattleInput.joyActive?{left:BattleInput.left,right:BattleInput.right,axisX:BattleInput.axisX,axisY:BattleInput.axisY}:null;
 keepStick=!!held;for(const reset of resetTouchControls)reset();keepStick=false;
 if(clearScene&&battleScene){
  battleScene.holdSoundPlayed=false;battleScene.holdFace=0;
  battleScene.kbJumpTap=false;battleScene.jumpBufferUntil=0;
  battleScene.atkBufferUntil=0;battleScene.comboQueued=false; /* 暫停、失焦後不自動打出先前排隊的攻擊 */
  battleScene.clearClassActions();battleScene.clearQuake();
 }
 BattleInput.left=BattleInput.right=BattleInput.jump=BattleInput.attack=BattleInput.dash=BattleInput.magic=BattleInput.wolf=false;
 BattleInput.jumpTap=BattleInput.attackTap=BattleInput.dashTap=BattleInput.magicTap=false;
 if(held){Object.assign(BattleInput,held);return}
 BattleInput.axisX=0;BattleInput.axisY=0;BattleInput.joyActive=false;const b=$("joyBase");if(b)b.classList.remove("active")}
let phaserGame = null, battleScene = null, battleActive = false;
let bossArenaOn = false; /* 正式 Boss 戰場（boss.js）開著；與獎勵戰、長廊分開 */

function heroSheetKey() {
  return "hero-" + S.job + "-" + (S.gender === "男版" ? "m" : "f");
}
/* 近戰各段的 range 是刀弧最外緣，遠程法球仍從出手點向前飛行。 */
/* 暴擊最高 45%：裝備疊再多也不會每刀都暴擊；普攻第三下多 15%，重擊才是最該期待的一下。必暴擊的武器效果不受限。
    第三下的傷害要明顯高過前兩下（刺客的迴旋刃去、回各跳一次數字，一次也要高過前兩下），喘息才值得。 */
const CRIT_CAP=.45,critRate=(rate,heavy)=>Math.max(0,Math.min(CRIT_CAP,rate+(heavy?.15:0)));
const WEAPONS={
 /* v42 近戰：判定＝武器端掃掠膠囊＋出手就看得見的氣壓區（橢圓，由武器端向前擴到 front）＋武器柄。
    lunge＝[前踏 px, 起, 止 ms]，依進度累積位移；ring＝{front 前緣離角色中心 px, r 半徑, ry 縱向半徑, cy 離地高度（null 跟著武器端）}。
    總觸及（起手點算）＝前踏＋front。v74 戰士改成「看得到鎚頭的地方才打得到」：鎚頭外緣再多一點落地塵土，
    不再像以前打到鎚頭外一倍遠；前兩下的擊退跟著變小，怪才會留在下一鎚打得到的地方，第三下照樣打飛。
    戰士的 gust 由出手格的鎚頭位置落至地面，再沿地面推出。at 是舊圖的起始時刻，trail 控制拖影記錄時刻。 */
 builder:{cd:360,tail:50,formRange:170,formKnock:240,stages:[
  {dur:290,startup:85,span:105,cancel:225,dmg:1.4,knock:90,lunge:[0,0,0],sweep:1,ring:{front:136,r:54,ry:24,cy:70},gust:{at:132},stop:40,kick:[5,1,95]},
  {dur:310,startup:95,span:100,cancel:240,dmg:1.55,knock:110,lunge:[0,0,0],sweep:-1,ring:{front:112,r:56,ry:24,cy:45},gust:{at:138,trail:92},stop:55,kick:[1,7,120]},
  {dur:430,startup:105,span:130,rest:400,dmg:2.9,knock:450,lunge:[0,0,0],sweep:1,ring:{front:138,r:66,ry:28,cy:85},gust:{at:120,trail:96},stop:80,kick:[6,-9,170]}]},
 mechanic:{cd:220,tail:0,formRange:132,formKnock:125,stages:[
  {dur:240,startup:66,span:64,cancel:130,dmg:.95,knock:120,lunge:[0,0,0],ring:{front:118,r:26,ry:30,cy:68},stop:0,kick:[1.5,0,50]},
  {dur:250,startup:68,span:67,cancel:135,dmg:1,knock:140,lunge:[0,0,0],ring:{front:130,r:28,ry:30,cy:68},stop:0,kick:[1.5,0,50]},
  {dur:480,startup:90,span:320,rest:240,boomerang:true,dmg:2.3,knock:210,outKnock:60,release:90,arrive:225,turn:260,catch:410,reach:252}]},
 /* 第三下是重擊：rest＝收招後要喘口氣的時間，期間可走跳、防禦、衝刺、施法，只是不能再出普攻 */
 /* v95 法師單打太弱（同一隻厚血怪要戰士兩倍的時間）：直擊加重 1.4 倍，波及旁邊的打 splash 折，打一群跟以前差不多 */
 appraiser:{cd:400,formCd:520,splash:.5,tail:0,formRange:190,formKnock:160,stages:[
  {dur:460,startup:155,span:360,cancel:310,range:400,dmg:1.7,lunge:0,knock:250,proj:true,stop:55,kick:[4,1,80],blast:110,
   shape:{kind:"orb",start:58,lift:40,rx:22,ry:22}},
  {dur:500,startup:175,span:370,cancel:340,range:410,dmg:1.9,lunge:0,knock:290,proj:true,stop:65,kick:[5,2,95],blast:120,
   shape:{kind:"orb2",start:56,lift:40,rx:26,ry:26}},
  {dur:680,startup:255,span:388,rest:440,range:440,dmg:3.6,lunge:0,knock:430,proj:true,stop:110,kick:[10,-5,170],blast:170,
   shape:{kind:"orb3",start:62,lift:40,rx:34,ry:34}}]}};
const MELEE_FX_TINTS={
  slash:[0xc9e3ed,.35],impact:[0xbe9b72,.38],
  dust:[0x927860,.49],dustCore:[0xd0ac80,.36],grit:[0xddbd94,.58]
};
/* air＝二段跳的速度：全跳加二段最高約 250px，260px 高的平台仍要靠蝠 */
const HUMAN_JUMP={velocity:810,air:590,riseGravity:2000,fallGravity:2350,apexGravity:1700};
const WORLD_GRAVITY=1200;
const ORB_TURN=1.15; /* 普攻法球追蹤時的最大斜率（約 49 度） */
const JUMP_TAP_MUL=.74; /* 手感優化：輕點跳躍速度倍率（高度約 .55×，介於 jumpCut 小跳與全跳之間） */
/* 出手瞬間晶石高度的水平路徑（沒有杖尖資料的舊圖維持原本高度）。普攻法球會追蹤目標，實際高度由 steerOrb 逐段算。 */
function weaponAttackShape(hit,time){
  const {kind,start,lift,rx,ry}=hit.profile;
  const progress=Math.max(0,Math.min(1,(time-hit.hitStart)/(hit.hitEnd-hit.hitStart)));
  const end=hit.range-rx;
  const travel=start+(end-start)*progress;
  const x=hit.originX+hit.face*travel;
  return {kind,progress,rx,ry,face:hit.face,
    x:hit.stopX===undefined?x:hit.face>0?Math.min(x,hit.stopX-rx):Math.max(x,hit.stopX+rx),
    y:hit.originY-(hit.tipLift??lift)};
}
/* 怪挨打的範圍。分裂出來的小墨水怪太矮，橫掃的斬擊會從頭上過去：挨打的高度至少算 70 px，畫面大小不變 */
const LOW_FOE_HURT=70;
function hurtBox(target){
  const {left,top,right,bottom}=target.body;
  return {left,top:target.more?.small?Math.min(top,bottom-LOW_FOE_HURT):top,right,bottom};
}
/* 低位判定：與主球同 x、同半徑，固定在打得到地面敵人與燭台的高度（沒有杖尖資料時兩者重合）。 */
function weaponAttackLowShape(hit,shape){return {...shape,y:hit.originY-hit.profile.lift}}
/* 在目標的相對座標把橢圓縮放成單位圓。線段碰矩形、端點或角點相距一半徑都算接觸。 */
function weaponAttackTouches(from,to,bounds,previous,fromFraction,toFraction){
  const {left,top,right,bottom}=bounds,{rx,ry}=to;
  const width=(right-left)/rx,height=(bottom-top)/ry;
  const dx=left-previous.left,dy=top-previous.top;
  const x1=(from.x-left+dx*(1-fromFraction))/rx,y1=(from.y-top+dy*(1-fromFraction))/ry;
  const x2=(to.x-left+dx*(1-toFraction))/rx,y2=(to.y-top+dy*(1-toFraction))/ry;
  const limit=1+1e-9;
  if(Math.max(x1,x2)<-limit||Math.min(x1,x2)>width+limit||
     Math.max(y1,y2)<-limit||Math.min(y1,y2)>height+limit)return false;
  const pointTouches=(x,y)=>Math.max(-x,x-width,0)**2+Math.max(-y,y-height,0)**2<=limit;
  if(pointTouches(x1,y1)||pointTouches(x2,y2))return true;
  const vx=x2-x1,vy=y2-y1,lengthSq=vx*vx+vy*vy;
  if(!lengthSq)return false;
  if(Phaser.Geom.Intersects.LineToRectangle(new Phaser.Geom.Line(x1,y1,x2,y2),
    new Phaser.Geom.Rectangle(0,0,width,height)))return true;
  return [[0,0],[width,0],[0,height],[width,height]].some(([x,y])=>{
    const t=Phaser.Math.Clamp(((x-x1)*vx+(y-y1)*vy)/lengthSq,0,1);
    return (x-x1-t*vx)**2+(y-y1-t*vy)**2<=limit;
  });
}
const HERO_ANIM_FRAMES={builder:{walk:6,attack:5,hurt:4},mechanic:{walk:6,attack:6,hurt:6},appraiser:{walk:6,attack:6,hurt:4}};
/* 髮頂、頭身、骨盆與靴底以素材像素離線量測。每列為估算站高、各幀 [對齊軸 X, 靴底 Y]；走路與近戰攻擊（戰士、盜賊）的對齊軸 v42 起是骨盆 X，其餘仍是支撐腳 X，
   走路圖的離地幀以頭身高度補償靴底落差，支撐幀仍貼地。
   跳躍使用各格與待機的頭身比例估算站高，屈膝或斜身仍保留姿勢的高度差。
   最後一項（若有）是獨立繪製的收勢站姿高度。武器、髮尾與光效不計入身高或落點。 */
/* v59 女鑑定師的跑步圖人物畫得較小（同一張臉只有站姿的 91%），站高填 273 才會和站姿一樣大；v60 跳躍圖已在素材裡換算好 */
/* v60 鑑定師跳躍圖（assets/hd60，5×2 格）：0 蹲、1-2 躍起、3-4 頂點、5-6 下落、7-8 俯身、9 蹲落；成對的兩格是頭髮與衣襬飄動。
   空中格以腰（256,300）為軸、離腳底 lift px，換姿勢時身體不會上下跳；蹲與落地以腳底為軸。
   tilt 是各姿勢的傾角（度，正＝往前倒），隨跳躍過程連續變化。 */
const HERO_AIR_POSE=[300,[256,480, 256,300, 256,300, 256,300, 256,300, 256,300, 256,300, 256,300, 256,300, 256,480]];
const HERO_JUMP_ART={cell:512,crouch:0,land:9,leap:[1,2],apex:[3,4],fall:[5,6],dive:[7,8],
  lift:[0,80,80,85,85,82,82,80,80,0],flap:90,push:45,release:50,
  tilt:{"appraiser-m":{leap:-7,apex:1,fall:5,dive:-5},"appraiser-f":{leap:-21,apex:-5,fall:5,dive:-14}}};
const HERO_POSES={
  "builder-m":{
    guard:[300,[210,480]],
    idle:[300,[135,307]],
    walk:[428,[262,451, 246,432, 262,446, 232,432, 252,432, 232,439]],
    jump:[[360,318,315,315,325,360],[260,494, 243,458, 256,426, 265,378, 273,432, 260,494]],
    attack2:[386,[340,489, 302,490, 282,490, 300,490, 360,489, 300,490, 285,489, 322,489, 307,489, 330,490, 325,490, 339,489],438],
    attack:[412,[231,432, 256,432, 256,432, 248,432, 277,432]],
    hurt:[421,[273,432, 256,432, 248,432, 227,432]],
  },
  "builder-f":{
    guard:[300,[210,480]],
    idle:[300,[142,324]],
    walk:[432,[265,436, 255,432, 260,436, 270,432, 255,383, 250,444]],
    jump:[[400,334,346,340,328,337],[256,494, 239,458, 243,426, 252,401, 269,447, 265,494]],
    attack2:[386,[372,489, 290,489, 292,490, 345,490, 366,489, 320,490, 275,482, 322,490, 335,489, 344,489, 360,490, 327,489],431],
    attack:[415,[227,432, 248,432, 244,432, 215,432, 219,432]],
    hurt:[421,[240,431, 248,432, 240,432, 252,432]],
  },
  "mechanic-m":{
    idle:[300,[99,315]],
    walk:[429,[255,432, 258,433, 260,405, 262,432, 260,433, 250,415]],
    jump:[[300,300,300,300,300,300],[256,480, 256,480, 256,480, 256,480, 256,480, 256,480]],
    attack2:[409,[320,490, 320,489, 290,490, 331,489, 322,490, 295,489, 295,490, 300,490, 330,490, 310,489, 240,489, 339,489],472],
    attack:[414,[244,434, 244,433, 231,433, 248,434, 240,434, 244,434]],
    hurt:[[224,224,224,290,300,300],[256,480, 256,480, 256,480, 256,480, 256,480, 256,480]],
  },
  "mechanic-f":{
    idle:[300,[114,322]],
    walk:[416,[265,427, 262,435, 268,423, 262,439, 268,445, 270,417]],
    jump:[[300,276,276,276,276,300],[256,480, 256,480, 256,480, 256,480, 256,480, 256,480]],
    attack2:[400,[330,490, 325,489, 305,490, 315,490, 340,490, 305,489, 300,465, 340,490, 335,490, 300,490, 295,489, 335,489],463],
    attack:[415,[203,434, 215,426, 215,433, 215,435, 219,434, 236,433]],
    hurt:[[284,284,284,284,300,300],[256,480, 256,480, 256,480, 256,480, 256,480, 256,480]],
  },
  "appraiser-m":{
    charge:[300,[210,480]],
    idle:[300,[107,303]],
    walk:[518,[345,553, 380,577, 345,563, 400,576, 340,561, 395,575]],
    jump:HERO_AIR_POSE,
    attack2:[399,[336,490, 299,490, 315,489, 272,490, 293,489, 320,430, 272,464, 299,490, 277,490, 304,490, 309,490, 277,490],466],
    attack:[501,[400,553, 380,558, 373,555, 327,553, 300,554, 387,557]],
    hurt:[[300,324,318,345],[256,480, 256,480, 256,480, 256,480]],
  },
  "appraiser-f":{
    charge:[300,[210,480]],
    idle:[300,[115,302]],
    walk:[519,[335,553, 375,567, 335,554, 385,572, 360,570, 385,563]],
    jump:HERO_AIR_POSE,
    attack2:[403,[304,490, 299,489, 267,489, 299,440, 309,490, 283,489, 272,451, 336,489, 299,490, 299,489, 272,489, 293,490]],
    attack:[489,[420,563, 380,560, 353,566, 347,566, 320,568, 387,559]],
    hurt:[300,[256,480, 256,480, 256,480, 256,480]],
  },
};
/* 空中攻擊圖每格資料：骨盆 X、虛擬腳底 Y、站高、紙娃娃武器軸與打擊端。
   架構師空手格沒有武器軸，最後一對座標改記擲出時的握點。 */
const HERO_AIR_CELL=256;
const HERO_AIR_ATTACK={
  "builder-m":[[256,429,315,[167,189,160],[141,200]], [256,429,315,[468,172,-29],[495,157]], [273,445,325,[368,337,2],[397,338]], [256,429,315,[153,211,151],[130,226]]],
  "builder-f":[[243,438,346,[128,108,158],[128,108]], [252,444,340,[395,121,-33],[403,116]], [269,472,328,[396,325,30],[404,329]], [243,438,346,[87,154,142],[87,154]]],
  "mechanic-m":[[186,468,300,[161,296,0], [209,296]], [202,467,300,[362,284,-14,.55,.9,1], [409,272]], [199,473,300,[327,372,35,.65,.95,0], [366,400]], [211,446,300,[321,242,-44,.9,1,0], [356,209]], [211,454,300,null,[340,249]], [237,467,300,[194,217,-38,.7,.95,0], [232,187]]],
  "mechanic-f":[[190,448,300,[140,300,8], [188,307]], [197,456,300,[338,295,-13,.55,.9,1], [385,284]], [205,465,300,[330,380,33,.65,.95,0], [370,406]], [216,436,300,[318,213,-29,.9,1,0], [360,190]], [227,447,300,null,[331,246]], [248,482,300,[191,274,-62,.7,.95,0], [214,232]]],
  "appraiser-m":[[256,468,300,[357,125,-85],[358,110]], [256,468,300,[415,213,-29],[428,206]], [256,468,300,[379,141,-71],[384,127]], [304,470,300,[364,337,18],[378,342]]],
  "appraiser-f":[[256,455,300,[300,106,-101],[297,91]], [256,455,300,[373,185,-42],[384,175]], [256,455,300,[319,114,-90],[319,99]], [270,468,300,[368,411,42],[379,421]]]
};
const HERO_GAIT={
  "builder-m":{frames:[0,1,2,5],step:24},
  "builder-f":{frames:[0,1,2,5],step:24},
  "mechanic-m":{frames:[2,1,5,4],step:31},
  "mechanic-f":{frames:[0,1,2,3,4,5],step:23},
  "appraiser-m":{frames:[0,1,2,5,3,4],step:23},
  "appraiser-f":{frames:[0,3,4,1,5,2],step:23}
};
/* 形態保持原等比尺寸，依各幀的腳掌、蝠腹與霧底定位。蝠翼留少量高低變化。 */
const FORM_POSES={
  wolf:[512,[320,490, 320,490, 320,490, 320,490, 320,490, 320,490]], /* v53 低姿態六格：頭背同高，只有腿在動 */
  bat:[512,[335,455, 343,393, 321,435, 322,447, 345,398, 320,451, 329,450, 328,415]],
  mist:[512,[256,381, 255,360, 260,360, 254,445, 256,412, 256,409, 244,354, 256,368]],
};
/* v51 揮鎚殘影：從角色動作圖切下的同一顆鎚頭。tipX＝動作資料的武器端落在圖上哪一點（男版取尖端、女版取鎚頭中心）；
   inset＝拖影帶往肩膀內縮多少畫面像素，讓整顆鎚頭都在帶子裡。 */
const HAMMER_ASSETS={
  "hero-builder-m":{file:"assets/hd51/hammer-m.webp",tipX:124,inset:12},
  "hero-builder-f":{file:"assets/hd51/hammer-f.webp",tipX:77,inset:0}
};
const FORM_ANIMS={wolf:"wolf-run",bat:"bat-fly",mist:"mist-drift"};
const HERO_JUMP_LIFT=[0,3,7,9,5,0];

/* ===== v42 動作資料表 HERO_MOTION[art][action] =====
   每個 action 各有 old（hd20 走路／hd23 攻擊舊圖的實測資料）與 new（assets/hd42 新圖，null＝尚未提供）。
   兩者同格式，載入時各 action 獨立選用：new 檔缺、載入失敗或資料與圖不成對就退回 old。
   欄位：n 格數；stature 站高（素材 px）；pivot [骨盆X,虛擬地面Y,…]；tip [[x,y,度]|null,…] 武器打擊端；
   hand [[x,y],…] 主手握點；grounded 有無腳著地；ms 每格毫秒（run 改用 stride，位移驅動）；events。
   old 另有 strip（舊圖條）與 map（本 action 第 i 格取條上第 map[i] 格）；new 另有 file。 */
const OLD_TIPS={
  "builder-m":[[200,260],[435,188],[505,262],[437,329],[279,101],null,[469,419],[435,312],[220,371],[400,126],[441,95],[401,76]],
  "builder-f":[[269,148],[479,319],[501,225],[444,326],[254,70],null,[475,431],[435,362],[276,238],[444,133],[447,76],[226,76]],
  "mechanic-m":[[431,198],[479,206],[501,200],[250,275],[379,45],[470,383],[465,416],[450,400],[476,337],[431,289],[460,170],[220,81]],
  "mechanic-f":[[288,94],[260,230],[440,232],[231,276],[425,64],[251,239],[402,431],[370,219],[215,300],[195,224],[516,211],[264,76]]};
/* 盜賊第三段放手點（舊圖第 10 格主手握處）；回程與接住都追這個點 */
const OLD_HAND={"mechanic-m":[379,170],"mechanic-f":[422,220]};
const OLD_STAGES={
  builder:{atk1:{map:[0,1,2,3],ms:[65,20,85,120]},atk2:{map:[4,6,7],ms:[95,100,115]},
    atk3:{map:[8,9,10,11],ms:[100,24,96,180]},
    quake:{map:[8,4,4,4,6,6,7,7],ms:[90,120,110,80,130,120,110,90],events:{impact:4},grounded:[1,0,0,0,1,1,1,1]}},
  mechanic:{atk1:{map:[0,1,2,3],ms:[25,20,85,110]},atk2:{map:[4,5,6,7],ms:[25,20,90,115]},
    atk3:{map:[8,10,11],ms:[90,320,70],events:{release:1,catch:2}}}};
/* ===== v42 新圖動作資料（以 new.json 為基礎；v43 戰士男女 atk1/2/3.ms 隨武器節奏縮短，更新素材時須保留同步時序） =====
   格式：HERO_NEW_MOTION[角色][action]={n,stature,pivot,grounded,tip,hand,ms|stride,events}；沒有的角色或 action 走舊圖。 */
const HERO_NEW_MOTION=/*NEW_JSON_BEGIN*/{"builder-m":{"run":{"n":26,"stature":300,"stride":228,"pivot":[256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480],"grounded":[0,0,1,1,1,1,1,1,1,1,1,0,0,0,1,1,1,1,1,1,1,1,1,0,0,0]},"atk1":{"n":7,"stature":300,"ms":[45,40,33,33,50,45,44],"pivot":[256,480,256,480,256,480,256,480,256,480,256,480,256,480],"grounded":[1,1,1,1,1,1,1],"tip":[[110,224,0],[79,260,0],[395,191,0],[480,333,0],[396,422,0],[382,349,0],[318,212,0]],"hand":[[223,190],[180,190],[314,249],[365,332],[276,369],[325,333],[205,234]],"events":{"impact":3,"swing":1,"end":4},"file":"assets/hd65/hero-builder-m-atk1.webp"},"atk2":{"n":7,"stature":300,"ms":[45,50,33,33,33,33,80],"pivot":[256,480,256,480,256,480,256,480,256,480,256,480,256,480],"grounded":[1,1,1,1,1,1,1],"tip":[[83,346,0],[75,346,0],[393,452,0],[409,271,0],[395,191,0],[368,147,0],[89,237,0]],"hand":[[221,334],[212,334],[262,383],[310,316],[314,249],[276,170],[200,190]],"events":{"impact":3,"swing":1,"end":6},"file":"assets/hd65/hero-builder-m-atk2.webp"},"atk3":{"n":8,"stature":300,"ms":[45,60,33,33,70,60,65,65],"pivot":[256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480],"grounded":[1,1,1,1,1,1,1,1],"tip":[[89,237,0],[56,281,0],[388,147,0],[427,429,0],[470,447,0],[443,444,0],[382,349,0],[318,212,0]],"hand":[[200,190],[176,213],[295,170],[329,381],[348,428],[324,395],[325,333],[205,234]],"events":{"impact":4,"swing":1,"end":4},"file":"assets/hd65/hero-builder-m-atk3.webp"},"quake":{"n":9,"stature":300,"statures":[300,300,315,315,315,325,300,300,300],"ms":[110,80,120,80,30,35,160,140,150],"pivot":[256,480,256,480,256,426,256,426,256,426,273,432,256,480,256,480,256,480],"grounded":[1,1,0,0,0,0,1,1,1],"tip":[[78,346,0],[56,281,0],[141,200,0],[130,226,0],[495,157,0],[397,338,0],[470,447,0],[443,444,0],[382,349,0]],"hand":[[215,334],[176,213],[274,141],[252,148],[399,209],[298,335],[348,428],[324,395],[325,333]],"events":{"impact":6,"swing":3,"end":6},"file":"assets/hd98/hero/hero-builder-m-quake.webp","lift":[[0.0,0],[167.0,0],[215.4,62],[272.5,96],[320.9,104],[360.4,92],[400.0,0]]}},"builder-f":{"run":{"n":24,"stature":272,"stride":192,"pivot":[256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480],"grounded":[0,1,1,1,1,1,1,1,1,0,0,0,1,1,1,1,1,1,1,1,1,0,0,0]},"quake":{"n":9,"stature":300,"statures":[300,300,346,346,340,328,300,300,300],"ms":[110,80,120,80,30,35,160,140,150],"pivot":[256,480,256,480,243,426,243,426,252,401,269,447,256,480,256,480,256,480],"grounded":[1,1,0,0,0,0,1,1,1],"tip":[[134,336,0],[103,199,0],[128,108,0],[87,154,0],[403,116,0],[404,329,0],[443,439,0],[452,426,0],[406,341,0]],"hand":[[182,322],[161,187],[190,100],[145,130],[336,159],[335,290],[348,434],[337,401],[337,319]],"events":{"impact":6,"swing":3,"end":6},"file":"assets/hd98/hero/hero-builder-f-quake.webp","lift":[[0.0,0],[167.0,0],[215.4,62],[272.5,96],[320.9,104],[360.4,92],[400.0,0]]},"atk1":{"n":7,"stature":300,"ms":[45,40,33,33,50,45,44],"pivot":[256,480,256,480,256,480,256,480,256,480,256,480,256,480],"grounded":[1,1,1,1,1,1,1],"tip":[[145,199,0],[103,199,0],[380,212,0],[430,338,0],[408,402,0],[406,341,0],[191,201,0]],"hand":[[205,187],[161,187],[318,249],[354,331],[336,373],[337,319],[304,243]],"events":{"impact":3,"swing":1,"end":4},"file":"assets/hd65/hero-builder-f-atk1.webp"},"atk2":{"n":7,"stature":300,"ms":[45,50,33,33,33,33,80],"pivot":[256,480,256,480,256,480,256,480,256,480,256,480,256,480],"grounded":[1,1,1,1,1,1,1],"tip":[[139,336,0],[131,336,0],[389,425,0],[392,285,0],[380,212,0],[301,160,0],[123,199,0]],"hand":[[189,322],[179,322],[310,376],[325,308],[318,249],[272,192],[182,187]],"events":{"impact":3,"swing":1,"end":6},"file":"assets/hd65/hero-builder-f-atk2.webp"},"atk3":{"n":8,"stature":300,"ms":[45,60,33,33,70,60,65,65],"pivot":[256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480],"grounded":[1,1,1,1,1,1,1,1],"tip":[[123,199,0],[103,199,0],[320,160,0],[428,438,0],[443,439,0],[452,426,0],[406,341,0],[191,201,0]],"hand":[[182,187],[161,187],[289,192],[340,395],[348,434],[337,401],[337,319],[304,243]],"events":{"impact":4,"swing":1,"end":4},"file":"assets/hd65/hero-builder-f-atk3.webp"}},"mechanic-m":{"run":{"n":30,"stature":279,"stride":234,"pivot":[256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480],"grounded":[0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,1,1,1,1,1,1,1,1,1,1,1]},"atk1":{"n":3,"stature":300,"ms":[60,40,140],"pivot":[210,480,210,480,210,480],"grounded":[1,1,1],"tip":[[156,191,0],[351,307,0],[341,455,0]],"hand":[[161,252],[296,332],[342,397]],"hold":true,"slash":"chop","file":"assets/hd94/hero/hero-mechanic-m-atk1.webp","statures":[294,285,296]},"atk2":{"n":3,"stature":300,"ms":[55,45,150],"pivot":[210,480,210,480,210,480],"grounded":[1,1,1],"tip":[[221,419,0],[330,356,0],[424,322,0]],"hand":[[266,394],[293,359],[369,347]],"hold":true,"slash":"sweep","file":"assets/hd94/hero/hero-mechanic-m-atk2.webp","statures":[294,285,278]},"atk3":{"n":4,"stature":300,"ms":[45,54,311,70],"pivot":[210,480,210,480,210,480,210,480],"grounded":[1,1,1,1],"tip":[[92,445,0],[356,190,0],null,[285,382,0]],"hand":[[123,396],[330,246],[364,245],[239,353]],"hold":true,"slash":"rise","file":"assets/hd94/hero/hero-mechanic-m-atk3.webp","events":{"release":2,"catch":3},"statures":[294,278,270,285]}},"mechanic-f":{"run":{"n":30,"stature":300,"stride":304,"pivot":[256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480],"grounded":[1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0],"file":"assets/hd65/hero-mechanic-f-run.webp"},"atk1":{"n":3,"stature":300,"ms":[60,40,140],"pivot":[210,480,210,480,210,480],"grounded":[1,1,1],"tip":[[151,251,0],[331,324,0],[318,480,0]],"hand":[[161,311],[275,348],[316,422]],"hold":true,"slash":"chop","file":"assets/hd94/hero/hero-mechanic-f-atk1.webp","statures":[236,236,234]},"atk2":{"n":3,"stature":300,"ms":[55,45,150],"pivot":[210,480,210,480,210,480],"grounded":[1,1,1],"tip":[[211,443,0],[311,369,0],[361,304,0]],"hand":[[256,417],[275,372],[306,329]],"hold":true,"slash":"sweep","file":"assets/hd94/hero/hero-mechanic-f-atk2.webp","statures":[255,249,252]},"atk3":{"n":4,"stature":300,"ms":[45,54,311,70],"pivot":[210,480,210,480,210,480,210,480],"grounded":[1,1,1,1],"tip":[[87,465,0],[345,226,0],null,[274,402,0]],"hand":[[118,416],[321,283],[336,263],[230,370]],"hold":true,"slash":"rise","file":"assets/hd94/hero/hero-mechanic-f-atk3.webp","events":{"release":2,"catch":3},"statures":[228,246,249,249]}},"appraiser-m":{"run":{"n":20,"stature":300,"stride":168,"pivot":[256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480],"grounded":[1,1,1,1,1,1,1,1,1,1,1,1,1,0,1,1,1,1,0,0],"file":"assets/hd65/hero-appraiser-m-run.webp"},"atk1":{"file":"assets/hd65/hero-appraiser-m-atk1.webp","n":10,"stature":300,"ms":[40,40,40,35,45,50,60,50,50,50],"pivot":[210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480],"grounded":[1,1,1,1,1,1,1,1,1,1],"tip":[[286,206,0],[277,207,0],[278,213,0],[375,233,0],[406,243,0],[391,221,0],[364,229,0],[334,235,0],[305,234,0],[294,215,0]],"hand":[[264,284],[261,286],[261,291],[306,285],[317,281],[310,274],[299,286],[284,297],[268,303],[266,291]],"events":{"release":4}},"atk2":{"file":"assets/hd65/hero-appraiser-m-atk2.webp","n":10,"stature":300,"ms":[45,45,45,40,45,55,65,55,55,50],"pivot":[210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480],"grounded":[1,1,1,1,1,1,1,1,1,1],"tip":[[351,229,0],[321,252,0],[315,259,0],[395,237,0],[408,244,0],[390,224,0],[351,221,0],[318,235,0],[300,228,0],[293,214,0]],"hand":[[292,292],[275,315],[270,322],[312,289],[318,280],[307,274],[294,286],[276,301],[267,300],[266,290]],"events":{"release":4}},"atk3":{"file":"assets/hd65/hero-appraiser-m-atk3.webp","n":20,"stature":300,"ms":[50,50,45,42,35,33,55,50,55,55,60,75,75,63,63,63,63,63,63,62],"pivot":[210.0,480,212.9,480,214.4,480,215.0,480,211.3,480,207.6,480,207.0,480,210.2,480,217.6,480,218.6,480,216.9,480,215.0,480,212.9,480,211.3,480,210.1,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480],"grounded":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],"tip":[[330,232,0],[318,195,0],[303,180,0],[295,175,0],[349,192,0],[407,232,0],[413,242,0],[404,238,0],[378,210,0],[356,215,0],[344,229,0],[320,254,0],[302,249,0],[296,248,0],[295,251,0],[295,249,0],[294,241,0],[293,238,0],[294,229,0],[289,211,0]],"hand":[[283,296],[287,275],[285,265],[285,261],[306,267],[325,284],[327,288],[317,282],[301,269],[295,276],[289,296],[274,317],[271,322],[271,324],[272,327],[272,325],[271,318],[270,314],[269,306],[265,288]],"events":{"release":6,"pant":13}}},"appraiser-f":{"run":{"n":32,"stature":273,"stride":185,"pivot":[256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480,256,480],"grounded":[1,1,1,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,1,1],"file":"assets/hd65/hero-appraiser-f-run.webp"},"atk1":{"file":"assets/hd65/hero-appraiser-f-atk1.webp","n":10,"stature":300,"ms":[40,40,40,35,45,50,60,50,50,50],"pivot":[210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480],"grounded":[1,1,1,1,1,1,1,1,1,1],"tip":[[270,190,0],[259,191,0],[260,194,0],[373,222,0],[399,243,0],[384,217,0],[361,216,0],[326,212,0],[290,203,0],[278,193,0]],"hand":[[270,266],[266,267],[265,270],[310,272],[320,269],[313,261],[305,273],[291,277],[274,276],[272,269]],"events":{"release":4}},"atk2":{"file":"assets/hd65/hero-appraiser-f-atk2.webp","n":10,"stature":300,"ms":[45,45,45,40,45,55,65,55,55,50],"pivot":[210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480],"grounded":[1,1,1,1,1,1,1,1,1,1],"tip":[[345,211,0],[309,222,0],[302,226,0],[387,230,0],[400,243,0],[383,219,0],[345,206,0],[306,208,0],[284,201,0],[277,193,0]],"hand":[[298,276],[282,291],[278,296],[316,275],[321,269],[311,261],[299,272],[281,278],[273,275],[272,268]],"events":{"release":4}},"atk3":{"file":"assets/hd65/hero-appraiser-f-atk3.webp","n":20,"stature":300,"ms":[50,50,45,42,35,33,55,50,55,55,60,75,75,63,63,63,63,63,63,62],"pivot":[210.0,480,212.9,480,214.4,480,215.0,480,211.3,480,207.6,480,207.0,480,210.2,480,217.6,480,218.6,480,216.9,480,215.0,480,212.9,480,211.3,480,210.1,480,210.0,480,210.0,480,210.0,480,210.0,480,210.0,480],"grounded":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],"tip":[[321,209,0],[306,181,0],[289,170,0],[280,167,0],[343,184,0],[399,231,0],[405,243,0],[397,238,0],[372,206,0],[353,203,0],[335,210,0],[309,223,0],[290,225,0],[283,232,0],[282,237,0],[282,234,0],[281,226,0],[280,222,0],[280,212,0],[273,194,0]],"hand":[[289,277],[288,259],[285,250],[283,247],[307,256],[326,272],[329,276],[320,270],[304,256],[299,263],[294,279],[282,293],[280,300],[281,305],[281,309],[281,307],[280,300],[279,296],[277,288],[272,270]],"events":{"release":6,"pant":13}}}}/*NEW_JSON_END*/;
const HERO_MOTION=(()=>{
  const out={};
  for(const art of Object.keys(HERO_POSES)){
    const poses=HERO_POSES[art],job=art.split("-")[0],tips=OLD_TIPS[art],m=out[art]={};
    const fresh=action=>HERO_NEW_MOTION[art]?.[action]||null;
    const flat=(pose,i)=>[pose[1][2*i],pose[1][2*i+1]];
    const gait=HERO_GAIT[art];
    m.run={new:fresh("run"),old:{strip:"walk",map:gait.frames,n:gait.frames.length,stature:poses.walk[0],
      pivot:gait.frames.flatMap(i=>flat(poses.walk,i)),grounded:gait.frames.map(()=>1),stride:gait.step*gait.frames.length}};
    for(const action of ["atk1","atk2","atk3","quake"]){
      const def=OLD_STAGES[job]?.[action];
      if(!def||!tips){m[action]={new:fresh(action),old:null};continue}
      const hand=OLD_HAND[art],isThrow=action==="atk3"&&job==="mechanic";
      m[action]={new:fresh(action),old:{strip:"attack2",map:def.map,n:def.map.length,ms:def.ms,events:def.events,
        stature:poses.attack2[0],statures:def.map.map(i=>i===11&&poses.attack2[2]||poses.attack2[0]),
        pivot:def.map.flatMap(i=>flat(poses.attack2,i)),grounded:def.grounded||def.map.map(()=>1),
        tip:def.map.map((i,k)=>isThrow&&k>=1&&k<def.map.length-1?null:tips[i]&&[...tips[i],0]),
        hand:isThrow?def.map.map(()=>hand):undefined}};
    }
  }
  return out;
})();
/* 舊圖壞格：離線修圖在載入時以區塊清除（x,y,w,h 皆為該格素材像素）。 */
const OLD_ERASE={
  "hero-mechanic-m-attack2-strip":[[10,418,128,222,104],[10,335,232,305,60],[8,130,318,30,34],[8,214,388,16,14],[8,468,262,50,56],[8,432,392,80,20]],
  "hero-mechanic-f-attack2-strip":[[10,448,138,84,92],[10,484,200,156,60],[10,415,254,225,40]]};
