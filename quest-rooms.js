"use strict";
/* v73 探索關卡資料：每關一份 QUEST_ROOMS[roomId]。目前只先遷移城門（pro-01），行為與數值同 v72。
   關卡對白與畫面只用城堡的說法；課本名詞只在打贏後的結算面板（result）出現。 */
const QUEST_ICON={
  self:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1.500 4 6 5.600 6 11.200A6 6 0 0 1 12 21a6 6 0 0 1-6-7.800c.4-2 1.700-3 2.200-4.800 1.300.7 1.900 1.700 2 3C11.800 9.200 12.600 5.800 12 2Z" fill="currentColor"/></svg>',
  far:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.500 6.500c4.500-.6 7.300 1 9.300 4 1.200-1.900 2.900-2.900 5-2.800 1.300.1 2.200.8 2.700 1.900l2.500.9-2.300 1.300c-.5 4.200-3.500 6.700-7.700 6.700H5.500l3.700-2.700C5.300 14.700 3 11.600 2.500 6.500Z" fill="currentColor"/></svg>',
  check:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  arrow:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h14m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  search:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M15 15l5 5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
  gear:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.4" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.2 2.2m8.4 8.4 2.2 2.2m0-12.8-2.2 2.2M7.8 16.2l-2.2 2.2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'};

const QG=470; /* 對齊 game.js 的 GROUND_Y，避免 quest-rooms.js 早於 game.js 載入時找不到全域常數 */
const QUEST_ROOMS={
  "pro-01":{
    id:"pro-01",
    name:"城門",
    barTitle:"城門守衛",
    cluePrefix:"城門・",
    art:"assets/hd72/",
    /* 場景幾何：前兩塊石板放機關，後兩塊是戰場浮台 */
    width:2330,gate:1160,startX:170,exit:90,keeper:285,bossX:1745,plinth:84,
    platforms:[{x1:590,x2:750,top:QG-115},{x1:980,x2:1140,top:QG-115},{x1:1230,x2:1400,top:QG-115},{x1:2090,x2:2260,top:QG-115}],
    candles:[2180,1320],braziers:[1455,2035],brazierY:176,
    /* 四樣沿路可查線索 */
    props:[
      {id:"clock",name:"自鳴鐘",fx:"clock",x:470,base:QG+4,h:196,say:"噹——噹——路斷了，它靠裡頭的發條還是準時報時。",note:"自鳴鐘：靠自己就會響"},
      {id:"mirror",name:"傳訊水鏡",fx:"mirror",x:670,base:QG-113,h:176,say:"平常會映出遠方港口的天氣，現在路斷了，只剩一片灰霧。",note:"傳訊水鏡：得問遠方才看得到"},
      {id:"lamp",name:"石油燈",fx:"lamp",x:865,base:QG+4,h:168,say:"火石和燈油都在燈裡，一擦就亮，不必等外面送什麼來。",note:"石油燈：靠自己就能亮",startTint:0x6d7490,litGlow:{color:0xffb24a,scale:4.6,yRatio:.74}},
      {id:"dovecote",name:"信鴿架",fx:"dovecote",x:1060,base:QG-113,h:150,say:"鴿子飛不出迷霧，帶不回別城的最新消息，只能空手飛回來。",note:"信鴿架：得靠遠方回信",plateOffset:42,lookDelay:1150,extra:{key:"dove",file:"dove",dx:-6,dy:8,h:35}}],
    /* 場景圖件：NPC、頭像、中央大件、底座、火盆 */
    scene:{
      keeper:{file:"keeper",h:172,face:"face-keeper",glowColor:0xffb24a},
      bossFace:"face-statue",
      center:{key:"gate",file:"gate",h:452,tint:0x9aa2d8,litTint:0xffe9c0,glowColor:0xffd98a,glowY:170,glowScale:9},
      plinth:{key:"plinth",file:"plinth",w:262,h:90},
      braziers:{key:"brazier",file:"brazier",h:200,
        colors:[[0xd8481c,0xffb24a,0xfff2c0],[0x2b57d8,0x7fc4ff,0xe6f6ff]],
        glowColors:[0xffb24a,0x7fc4ff],
        burstColors:[[0xfff0b8,0xffb24a,0xff7a2a],[0xd6efff,0x7fc4ff,0x4b86ff]]}},
    /* 對白與介面文字 */
    talk:{
      exit:"返回長廊",
      keeper:"老守門人",keeperUse:"和守門人說話",
      statue:"石像守衛",boss:"城門守衛",bossUse:"和石像守衛說話",bossFight:"迎戰城門守衛",
      hello:["停步，年輕人！斷線之夜過後，通往遠方驛站的信路全斷了。","奇怪的是，城門裡有些東西照常運轉，有些卻整個停擺了。","先沿路敲敲看那四樣東西，記住哪些還會動，再去城門前找石像守衛吧。"],
      left:n=>"還差 "+n+" 樣沒看呢，沿路往右走，高台上的東西也別漏掉！",
      done:"看明白了吧？鬧鐘不用問人就會響；明天會不會下雨，你得問遠方的人。去城門前找石像守衛吧！",
      hint:"別急！想想看：如果把城門關起來、斷掉跟外面的往來，這東西手邊還能照常工作嗎？",
      early:"城門前的四樣東西還沒查完吧？先摸清楚再來接受我的考驗。",
      ask:"想過城門？說得出哪些事得向遠方打聽，我才讓你試試我的拳頭！",
      rule:"把每件信物分到對應的火盆",
      pass:"好眼力！既然分得清裡外，就接下我這雙石拳吧！",
      roar:"石像動真格了！",
      lost:"不敵城門守衛…已通過的考驗會保留，這次守衛的體力變弱了，再來一次！",
      help:"老守門人會在途中拋進愛心幫你！",
      passCard:{title:"石像考驗已通過！",body:"<p>城門守衛正等著與你交手。關閉平靜模式並擊敗守衛，就能點亮城門並獲得裝備與獎勵！</p>",fight:"關閉平靜模式，立刻迎戰",leave:"先回長廊"},
      winTitle:"城門點亮！守衛已退讓",
      replayTitle:"再次擊敗城門守衛！",
      tipStart:t=>"往右走，靠近老守門人後"+t+"說話。",
      tipLeft:(n,t)=>"沿路還有 "+n+" 樣東西沒看：靠近後"+t+"，或揮武器敲一下。",
      tipCalm:"考驗已通過。關閉平靜模式就能迎戰守衛。",
      tipPass:"考驗已通過，到城門前迎戰守衛！",
      tipAsk:"四樣都看過了，到城門前找石像守衛。",
      goalFight:"目標：迎戰城門守衛",
      goalLook:(done,total)=>"目標：查看四樣東西（"+done+"/"+total+"）",
      goalAsk:"目標：接受石像守衛的考驗",
      goalWon:"城門點亮！",
      goalBattle:"目標：擊敗城門守衛"},
    /* 出題設定：頁的陣列（過一頁自動翻下一頁；答錯只重做那一頁）。城門為一頁 sort（grid 版面） */
    quiz:[{
      type:"sort",
      layout:"grid",
      rule:"把每件信物分到對應的火盆",
      perCat:[2,1],reduceAt:3,hintAt:2,
      submitLabel:"請守衛判定",
      brazierFeed:true,
      options:[
        {key:0,label:"自己就行",icon:"self",tone:"self",far:"0"},
        {key:1,label:"要問遠方",icon:"far",tone:"far",far:"1"}],
      items:[
        {id:"hourglass",name:"沙漏",ans:0,far:false,why:"沙子就在玻璃瓶裡，倒過來就能計時，哪需要去問遠方？"},
        {id:"abacus",name:"口袋算盤",ans:0,far:false,why:"算珠就在你指尖，自己撥一撥就算出來了，不必問遠方！"},
        {id:"notebook",name:"隨身筆記本",ans:0,far:false,why:"字早就寫在你自己的本子裡，關上城門照樣翻得開，不必問遠方！"},
        {id:"album",name:"紙本相簿",ans:0,far:false,why:"照片都貼在紙頁上了，關上門也能隨時翻看，哪需要問遠方？"},
        {id:"market",name:"他城今日菜價",ans:1,far:true,why:"城外市場的行情天天在變，關在屋裡光靠猜可算不出來，得問遠方！"},
        {id:"friend",name:"別城朋友剛說的話",ans:1,far:true,why:"朋友人在別城，沒人把話送過來，你手邊怎麼會知道他剛說了什麼？"},
        {id:"ship",name:"商船現在開到哪了",ans:1,far:true,why:"海上的船一直在動，沒從遠方回報位置，靠自己哪知道它到哪了？"},
        {id:"notice",name:"遠方王都的最新告示",ans:1,far:true,why:"那是王都剛貼出的新消息，信路沒通之前，城裡根本收不到，得問遠方！"}],
      wrongTitle:it=>"「"+it.name+"」放錯火盆了"}],
    /* 守衛數值與三招：每個成對數字是［第一階段, 半血後］，時間是毫秒 */
    boss:{
      tex:"enemy-gargoyle",height:230,fly:true,onPlinth:true,restY:326,restBob:9,
      idleTint:0x8d95ac,
      body:{w:112,h:184,oy:10},
      eye:{dx:-70,dy:-42,color:0xffb24a,scale:.9},
      /* 每個人都要打贏才過關，依職業調整血量與傷害，讓三職力氣差不多 */
      hp:{builder:2000,mechanic:1650,appraiser:800},
      soft:{mechanic:.9,appraiser:.65},
      weaken:.15,weakest:.55,left:1400,right:2040,
      gap:[850,550],roar:800,mercy:300,heart:40,
      moves:["dive","charge","slam"],
      guaranteedMove:"charge",
      moveParams:{
        dive:{wind:[900,800],lock:350,fall:150,half:78,dmg:16,open:[1300,1150],top:185},
        charge:{wind:[950,850],speed:[780,920],high:72,dmg:18,open:[2200,2000],run:200},
        slam:{wind:[900,800],near:85,dmg:14,open:[1400,1200],waveHigh:44,wave:[340,410]}}},
    /* 打贏後的結算對照表（課本名詞只在這裡揭曉） */
    result:{
      heading:"剛才學到的其實就是——本機與伺服器",
      rows:[
        {kind:"self",icon:"self",title:"自己就行＝本機",sub:"裝置自己就能處理",castle:"自鳴鐘、石油燈、沙漏、口袋算盤、隨身筆記本、紙本相簿",life:"手機鬧鐘、手電筒、離線計算機、已下載到手機裡的照片",mem:"就算拔掉網路線，裝置靠自己也能照常用。"},
        {kind:"far",icon:"far",title:"要問遠方＝伺服器",sub:"向遠方的電腦要資料",castle:"傳訊水鏡、信鴿架、他城菜價、別城朋友的話、商船位置、王都告示",life:"查今日天氣、傳即時訊息、看線上影片、看最新新聞與路況",mem:"資料住在遠方的電腦裡，必須連線才能拿到。"}]}
  }
};

function questRoomData(id){return id&&Object.hasOwn(QUEST_ROOMS,id)?QUEST_ROOMS[id]:null}
function questImg(roomOrId,file){
  if(file===undefined){file=roomOrId;roomOrId="pro-01"}
  if(typeof file==="string"&&file.includes("/"))return file;
  const r=typeof roomOrId==="string"?questRoomData(roomOrId):roomOrId;
  return (r?.art||"assets/hd72/")+file+".webp";
}
/* 關卡進場要 preload、離場要釋放的貼圖表 */
function questTexMap(roomOrId){
  const r=typeof roomOrId==="string"?questRoomData(roomOrId):roomOrId;
  if(!r)return {};
  const m={},put=(k,f)=>{if(f)m["quest-"+k]=questImg(r,f)};
  put("keeper",r.scene?.keeper?.file);
  for(const p of r.props||[]){put(p.id,p.file||p.id);if(p.extra)put(p.extra.key,p.extra.file)}
  if(r.scene?.center)put(r.scene.center.key,r.scene.center.file);
  if(r.scene?.plinth)put(r.scene.plinth.key,r.scene.plinth.file);
  if(r.scene?.braziers)put(r.scene.braziers.key,r.scene.braziers.file);
  if(r.boss?.file)put("boss",r.boss.file);
  return m;
}
