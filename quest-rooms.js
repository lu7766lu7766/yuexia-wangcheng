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

/* v73 分揀室（pro-04）——四色印章 */
QUEST_ROOMS["pro-04"]={
  id:"pro-04",
  name:"分揀室",
  barTitle:"骨頭總管",
  cluePrefix:"分揀室・",
  art:"assets/hd73/",
  width:2330,gate:1160,startX:170,exit:90,keeper:285,bossX:1745,plinth:0,
  platforms:[{x1:590,x2:750,top:QG-115},{x1:980,x2:1140,top:QG-115},{x1:1230,x2:1400,top:QG-115},{x1:2090,x2:2260,top:QG-115}],
  candles:[2180,1320],braziers:[],brazierY:176,
  props:[
    {id:"sort-green",file:"sort-green",name:"綠印台",fx:"stamp-green",x:470,base:QG+4,h:176,fallbackTint:0x5ec98a,glowColor:0x5ec98a,say:"「你要的公告找到了，隨信附上。」蓋綠印，一切順利。",note:"綠印：順利拿到"},
    {id:"sort-blue",file:"sort-blue",name:"藍印台",fx:"stamp-blue",x:670,base:QG-113,h:172,fallbackTint:0x7fc4ff,glowColor:0x7fc4ff,say:"「我們搬家了，新地址寫在背面。」蓋藍印，照新地址再送一次。",note:"藍印：搬家了，改送新地址"},
    {id:"sort-yellow",file:"sort-yellow",name:"黃印台",fx:"stamp-yellow",x:865,base:QG+4,h:176,fallbackTint:0xf3d27a,glowColor:0xf3d27a,say:"「查無此房」「你沒有通行證」——蓋黃印，先檢查自己寫的信。",note:"黃印：先檢查自己這邊"},
    {id:"sort-red",file:"sort-red",name:"紅印台",fx:"stamp-red",x:1060,base:QG-113,h:172,fallbackTint:0xf27485,glowColor:0xf27485,say:"「信收到了，可是我們的機器壞了。」蓋紅印，是對方那邊出狀況，不是你寫錯。",note:"紅印：對方那邊出狀況"}],
  scene:{
    keeper:{file:"sort-npc",h:176,face:"sort-face",glowColor:0xd9b14a},
    bossFace:"sort-foe-face",
    center:{key:"sort-gate",file:"sort-gate",h:420,tint:0x9c8cb8,litTint:0xffe4b8,glowColor:0xffd98a,glowY:170,glowScale:8.8}},
  talk:{
    exit:"返回長廊",
    keeper:"分揀長",keeperUse:"和分揀長說話",
    statue:"骨頭總管",boss:"骨頭總管",bossUse:"和骨頭總管說話",bossFight:"迎戰骨頭總管",
    hello:["回信堆成山啦！每一封都蓋了印章，可是新來的信使看不懂顏色。","看懂印章，就知道下一步該做什麼：收下、改地址、重寫，還是等一等。","沿路有四個印泥台，看完再去找骨頭總管，它把印章全搶走了！"],
    left:n=>"還差 "+n+" 座印泥台沒看呢，往右走，高台上的也別漏掉！",
    done:"就像去圖書館借書：書號寫錯，是你要改；借書機壞了，就得等館員修。記得喔，收到回信才看得到印章；連回信都沒有，就什麼章也看不到。",
    hint:"先找信裡的線索字：東西附上了嗎？搬去新地方了嗎？是你寫錯少了東西，還是對方機器壞了？",
    early:"四座印泥台還沒看完吧？先認得四種顏色再來！",
    ask:"印章歸我管！想拿回去？先說說這些信該蓋什麼！",
    rule:"逐封蓋上正確的印章（可切換 ①～④ 回頭改）",
    pass:"蓋得還真準……那就換我來蓋你！",
    roar:"總管舉起大印了！",
    lost:"不敵骨頭總管…已通過的考驗會保留，這次守衛的體力變弱了，再來一次！",
    help:"分揀長會在途中拋進愛心幫你！",
    passCard:{title:"分揀考驗已通過！",body:"<p>骨頭總管正等著與你交手。關閉平靜模式並擊敗總管，就能點亮分揀室並獲得裝備與獎勵！</p>",fight:"關閉平靜模式，立刻迎戰",leave:"先回長廊"},
    winTitle:"分揀室點亮！總管已退讓",
    replayTitle:"再次擊敗骨頭總管！",
    tipStart:t=>"往右走，靠近分揀長後"+t+"說話。",
    tipLeft:(n,t)=>"沿路還有 "+n+" 座印泥台沒看：靠近後"+t+"，或揮武器敲一下。",
    tipCalm:"考驗已通過。關閉平靜模式就能迎戰骨頭總管。",
    tipPass:"考驗已通過，往前迎戰骨頭總管！",
    tipAsk:"四座印泥台都看過了，往前找骨頭總管。",
    goalFight:"目標：迎戰骨頭總管",
    goalLook:(done,total)=>"目標：查看四座印泥台（"+done+"/"+total+"）",
    goalAsk:"目標：接受骨頭總管的考驗",
    goalWon:"分揀室點亮！",
    goalBattle:"目標：擊敗骨頭總管"},
  quiz:[{
    type:"sort",layout:"step",noItemImg:true,
    rule:"替四封信蓋上正確的印章（點 ①～④ 可回頭改）",
    count:4,reducedCount:2,minCategories:3,reduceAt:3,hintAt:2,
    submitLabel:"請總管判定",
    options:[
      {key:0,label:"綠印",icon:"check",tone:"green"},
      {key:1,label:"藍印",icon:"arrow",tone:"blue"},
      {key:2,label:"黃印",icon:"search",tone:"yellow"},
      {key:3,label:"紅印",icon:"gear",tone:"red"}],
    items:[
      {id:"g1",name:"你要的菜單在這裡，請查收。",ans:0,why:"信裡寫了「在這裡，請查收」，東西已經順利送到了，要蓋綠印。"},
      {id:"g2",name:"公告抄好了，跟著這封信一起給你。",ans:0,why:"信裡寫了「一起給你」，代表一切順利、東西隨信附上，要蓋綠印。"},
      {id:"g3",name:"地窖的鑰匙找到了，附在信封裡。",ans:0,why:"信裡寫了「找到了，附在信封裡」，東西拿到了，要蓋綠印。"},
      {id:"b1",name:"麵包坊搬到南街了，請改送南街。",ans:1,why:"信裡寫了「搬到南街」「改送」，代表搬家了、要照新地址再送，蓋藍印。"},
      {id:"b2",name:"這間房換了新門牌，新號碼寫在背面。",ans:1,why:"信裡寫了「換了新門牌」，代表換了位置、要照新地址再送，蓋藍印。"},
      {id:"b3",name:"信箱移到鐘樓旁，請照新位置再送一次。",ans:1,why:"信裡寫了「移到鐘樓旁」「再送一次」，代表搬家轉送，要蓋藍印。"},
      {id:"y1",name:"查無此房，請看看是不是寫錯字。",ans:2,why:"信裡寫了「查無此房」「寫錯字」，要先檢查自己寫的信，蓋黃印。"},
      {id:"y2",name:"這裡要通行證，你的信裡沒有附。",ans:2,why:"信裡寫了「沒有附」通行證，是我這邊少帶東西，要先檢查自己，蓋黃印。"},
      {id:"y3",name:"你寫的是「藏書格」，我們這裡沒有這個地方。",ans:2,why:"信裡指出「你寫的是……我們這裡沒有」，是我寫錯地方了，要蓋黃印。"},
      {id:"r1",name:"信收到了，但印刷機卡住，做不出來。",ans:3,why:"信裡寫了「印刷機卡住」，是對方的機器壞了，不是你寫錯，蓋紅印。"},
      {id:"r2",name:"我們處理到一半，墨水櫃倒了，這次沒辦法給你。",ans:3,why:"信裡寫了「墨水櫃倒了」，是對方那邊出狀況，蓋紅印。"},
      {id:"r3",name:"信收到了，但總管的帳本燒壞了，暫時查不出來，我們正在搶修。",ans:3,why:"信裡寫了「帳本燒壞了」「正在搶修」，是對方內部壞掉，蓋紅印。"}],
    wrongTitle:()=>"這封信蓋錯印章了"}],
  boss:{
    tex:"skeleton",height:230,fly:false,onPlinth:false,
    body:{w:102,h:198,oy:6},
    hp:{builder:2600,mechanic:2145,appraiser:1040},
    soft:{mechanic:.9,appraiser:.65},
    weaken:.15,weakest:.55,left:1340,right:2120,
    gap:[900,600],roar:800,mercy:300,heart:40,
    moves:["stampDrop","boneThrow","swordDash"],
    guaranteedMove:"swordDash",
    moveParams:{
      stampDrop:{wind:[1100,1000],lock:400,fall:150,hold:600,reGap:750,count:[1,2],half:72,dmg:16,open:[1300,1150]},
      boneThrow:{wind:[900,820],highY:QG-145,lowH:44,gap:550,speed:[430,490],dmg:14,open:[1200,1050]},
      swordDash:{wind:[900,820],stopDist:160,speed:[740,840],raise:550,reach:210,high:68,dmg:19,open:[2200,2000]}}},
  result:{
    heading:"剛才學到的其實就是——HTTP 狀態碼",
    rows:[
      {kind:"green",icon:"check",title:"綠印＝2 開頭（200 成功）",sub:"一切順利",castle:"菜單、公告、地窖鑰匙隨信附上",life:"網頁順利打開、搜尋成功出現結果",mem:"2 開頭：成功！"},
      {kind:"blue",icon:"arrow",title:"藍印＝3 開頭（301 搬家轉址）",sub:"改送新地址",castle:"麵包坊搬南街、換新門牌",life:"網站搬到新網址，自動轉過去",mem:"3 開頭：搬家了！"},
      {kind:"yellow",icon:"search",title:"黃印＝4 開頭（403／404）",sub:"先檢查自己這邊",castle:"查無此房、沒附通行證、寫錯地名",life:"403 沒權限、404 找不到頁面",mem:"4 開頭：先檢查自己！"},
      {kind:"red",icon:"gear",title:"紅印＝5 開頭（500 伺服器出錯）",sub:"對方那邊出狀況",castle:"印刷機卡住、墨水櫃倒、帳本燒壞",life:"網站當機或搶修中，稍後再試",mem:"5 開頭：對方的事！"}],
    html:'<p>完全沒有回信就看不到號碼，多半是斷線或對方整個停擺。</p><p><b>口訣：</b>2 成功，3 搬家，4 先檢查自己，5 是對方（網站）的事。</p>'}
};

/* v73 回信室（pro-05）——成對的符文（真實狀態機推算石板結果，絕非寫死圖片） */
function questRenderRuneSlab(tokens,expect){
  let big=0,para=0,extraClose=0,nestedInBig=0,mismatched=0,titleBig=0;
  const parts=[];
  for(const tok of tokens){
    if(tok.t==="br"){parts.push("<br>");continue}
    if(tok.t==="rune"){
      const v=tok.v;
      if(v==="【大】"){big++;continue}
      if(v==="【／大】"){if(big>0)big--;else{extraClose++;mismatched++}continue}
      if(v==="【段】"){if(big>0)nestedInBig++;para++;continue}
      if(v==="【／段】"){if(para>0)para--;else{extraClose++;mismatched++}continue}
      continue;
    }
    if(tok.role==="title"&&big>0)titleBig++;
    const cls=["q-slab-txt"];
    if(big>0)cls.push("is-big");
    if(para>0)cls.push("is-para");
    parts.push(`<span class="${cls.join(" ")}">${htmlText(tok.v)}</span>`);
  }
  const cracked=big>0;
  const ok=!cracked&&para===0&&!extraClose&&!nestedInBig&&!mismatched&&(expect?.titleMustBig?titleBig>0:true);
  let note="";
  if(cracked)note='<p class="q-slab-note">少了收尾的【／大】，後面的字一路變大，把石板撐裂了！</p>';
  else if(para>0)note='<p class="q-slab-note">少了收尾的【／段】，說明還沒收好。</p>';
  else if(expect?.titleMustBig&&titleBig===0)note='<p class="q-slab-note">標題沒被【大】包起來，沒有變大！</p>';
  else if(nestedInBig||extraClose||mismatched)note='<p class="q-slab-note">符文沒有成對收好，畫出來的排版亂掉了。</p>';
  else if(ok)note='<p class="q-slab-note is-ok">標題夠大、說明剛剛好，符文都有成對收好！</p>';
  return {html:`<div class="q-slab${cracked?" is-cracked":""}">${parts.join("")}</div>${note}`,cracked,big,para,ok};
}
function questRuneLeft(it,picks){
  const slot=i=>{
    const v=picks[i]===null?circledNum(i):it.rows[i].options[picks[i]];
    return `<span data-fill-row="${i}">${htmlText(v)}</span>`;
  };
  const lines=[[],[]];let line=0;
  for(const tok of it.tokens){
    if(tok.t==="br"){line++;continue}
    if(tok.t==="slot")lines[line].push(slot(tok.i));
    else lines[line].push(htmlText(tok.v));
  }
  return lines.map(l=>`<p class="q-rune-line">${l.join("")}</p>`).join("");
}
function questRunePreview(picks,it){
  const resolved=it.tokens.map(tok=>tok.t==="slot"?{t:"rune",v:it.rows[tok.i].options[picks[tok.i]]}:tok);
  return questRenderRuneSlab(resolved,{titleMustBig:true});
}

QUEST_ROOMS["pro-05"]={
  id:"pro-05",
  name:"回信室",
  barTitle:"墨影",
  cluePrefix:"回信室・",
  art:"assets/hd73/",
  width:2330,gate:1160,startX:170,exit:90,keeper:285,bossX:1745,plinth:0,
  platforms:[{x1:590,x2:750,top:QG-115},{x1:980,x2:1140,top:QG-115},{x1:1230,x2:1400,top:QG-115},{x1:2090,x2:2260,top:QG-115}],
  candles:[2180,1320],braziers:[],brazierY:176,
  props:[
    {id:"reply-letter",file:"reply-letter",name:"符文信",fx:"rune-letter",x:470,base:QG+4,h:174,fallbackTint:0xf3d27a,glowColor:0xffe08a,say:"信上寫著：【大】今晚開城門【／大】。沒有畫，只有字和符文。",note:"符文信：送來的是文字加符文"},
    {id:"reply-quill",file:"reply-quill",name:"會畫畫的羽毛筆",fx:"rune-quill",x:670,base:QG-113,h:170,fallbackTint:0xbfd8ff,glowColor:0xbfd8ff,say:"讀到【大】，羽毛筆就開始寫大字；讀到【／大】，它就收起大筆，改回平常大小。",note:"羽毛筆：照著符文畫出來"},
    {id:"reply-slab",file:"reply-slab",name:"撐爆的石板",fx:"rune-slab",x:865,base:QG+4,h:174,fallbackTint:0xff9ca8,glowColor:0xff9ca8,say:"這塊石板少了收尾的【／大】，後面的字全跟著變大，把石板撐裂了！",note:"破石板：少了收尾就停不下來"},
    {id:"reply-rubbing",file:"reply-rubbing",name:"兩種符文的拓本",fx:"rune-rubbing",x:1060,base:QG-113,h:168,fallbackTint:0x9bf0b8,glowColor:0x9bf0b8,say:"【大】用來寫標題，【段】用來寫說明，收尾都要多一條斜線。",note:"拓本：收尾的符文多一條斜線"}],
  scene:{
    keeper:{file:"reply-npc",h:174,face:"reply-face",glowColor:0xf3d27a},
    bossFace:"reply-foe-face",
    center:{key:"reply-gate",file:"reply-gate",h:424,tint:0x8e92b8,litTint:0xffeac2,glowColor:0xffd98a,glowY:170,glowScale:8.8}},
  talk:{
    exit:"返回長廊",
    keeper:"抄寫師",keeperUse:"和抄寫師說話",
    statue:"墨影",boss:"墨影",bossUse:"和墨影說話",bossFight:"迎戰墨影",
    hello:["回信終於送到了！可是信上沒有圖畫，只有字和奇怪的符文。","會畫畫的羽毛筆看得懂符文，可是最近寫到一半就失控，把公告石板都撐爆了。","看看這四樣東西，找出哪裡少了一筆，再去制伏墨影！"],
    left:n=>"還差 "+n+" 樣東西沒看呢，沿路往右走，高台上的也別漏掉！",
    done:"就像寫作文用引號：開了「，就要記得收」。不然沒人知道那句話說到哪裡。",
    hint:"記得三件事：標題用【大】，說明用【段】；開了哪一個，收尾就要多一條斜線把它關起來！",
    early:"四樣東西還沒看完吧？先弄懂符文怎麼配對再來！",
    ask:"公告是我的塗鴉牆！你連符文都不會配對吧？",
    rule:"補好公告石板的符文（一次一格，送出後才畫石板）",
    pass:"成對了……我不甘心！",
    roar:"墨影的筆尖湧出黑墨！",
    lost:"不敵墨影…已通過的考驗會保留，這次守衛的體力變弱了，再來一次！",
    help:"抄寫師會在途中拋進愛心幫你！",
    passCard:{title:"符文考驗已通過！",body:"<p>墨影正等著與你交手。關閉平靜模式並擊敗墨影，就能點亮回信室並獲得裝備與獎勵！</p>",fight:"關閉平靜模式，立刻迎戰",leave:"先回長廊"},
    winTitle:"回信室點亮！墨影已退散",
    replayTitle:"再次擊敗墨影！",
    tipStart:t=>"往右走，靠近抄寫師後"+t+"說話。",
    tipLeft:(n,t)=>"沿路還有 "+n+" 樣東西沒看：靠近後"+t+"，或揮武器敲一下。",
    tipCalm:"考驗已通過。關閉平靜模式就能迎戰墨影。",
    tipPass:"考驗已通過，往前迎戰墨影！",
    tipAsk:"四樣都看過了，往前找墨影。",
    goalFight:"目標：迎戰墨影",
    goalLook:(done,total)=>"目標：查看四樣東西（"+done+"/"+total+"）",
    goalAsk:"目標：接受墨影的考驗",
    goalWon:"回信室點亮！",
    goalBattle:"目標：擊敗墨影"},
  quiz:[{
    type:"fill",layout:"step",previewMode:"submit",
    rule:"補好公告石板的三個符文（點空格 ①②③ 切換）",
    reduceAt:3,hintAt:2,
    submitLabel:"請墨影判定",
    items:[
      {id:"gate",left:questRuneLeft,preview:questRunePreview,
        tokens:[{t:"slot",i:0},{t:"text",v:"今晚開城門",role:"title"},{t:"slot",i:1},{t:"br"},{t:"rune",v:"【段】"},{t:"text",v:"請大家準時到場。"},{t:"slot",i:2}],
        rows:[
          {id:"r1",label:"① 標題開頭",options:["【大】","【段】","【／大】"],ans:0,
            why:(_p,v)=>v==="【段】"?"這句是標題，要用【大】才會寫大字，用【段】會變成平常說明。":"標題開頭不可以多一條斜線，直接用【大】才能開始寫大字。"},
          {id:"r2",label:"② 標題收尾",options:["【大】","【／大】","【／段】"],ans:1,
            why:(_p,v)=>v==="【大】"?"收尾忘了那條斜線，羽毛筆以為又要重新開始寫大字，停不下來！":"開頭是【大】，收尾也要是【／大】，不能拿【／段】來配。"},
          {id:"r3",label:"③ 段落收尾",options:["【段】","【／段】","【／大】"],ans:1,
            why:(_p,v)=>v==="【段】"?"收尾要多一條斜線，應該填【／段】。":"前面開的是【段】，收尾也要是【／段】，不能拿【／大】來配。"}]},
      {id:"market",left:questRuneLeft,preview:questRunePreview,
        tokens:[{t:"rune",v:"【大】"},{t:"text",v:"週日城東市集",role:"title"},{t:"slot",i:0},{t:"br"},{t:"slot",i:1},{t:"text",v:"點心與布匹都會擺出來。"},{t:"slot",i:2}],
        rows:[
          {id:"r1",label:"① 標題收尾",options:["【大】","【／大】","【／段】"],ans:1,
            why:(_p,v)=>v==="【大】"?"收尾忘了那條斜線，羽毛筆以為又要重新開始寫大字，停不下來！":"開頭是【大】，收尾也要是【／大】，不能拿【／段】來配。"},
          {id:"r2",label:"② 說明開頭",options:["【大】","【段】","【／段】"],ans:1,
            why:(_p,v)=>v==="【大】"?"這句是說明，用【段】就好，用【大】會跟標題一樣大。":"說明開頭不能多斜線，要用【段】開始這一段。"},
          {id:"r3",label:"③ 段落收尾",options:["【段】","【／段】","【／大】"],ans:1,
            why:(_p,v)=>v==="【段】"?"收尾要多一條斜線，應該填【／段】。":"前面開的是【段】，收尾也要是【／段】，不能拿【／大】來配。"}]},
      {id:"cat",left:questRuneLeft,preview:questRunePreview,
        tokens:[{t:"slot",i:0},{t:"text",v:"走失橘貓「小毛」",role:"title"},{t:"slot",i:1},{t:"br"},{t:"rune",v:"【段】"},{t:"text",v:"看見牠請送到警衛亭。"},{t:"slot",i:2}],
        rows:[
          {id:"r1",label:"① 標題開頭",options:["【大】","【段】","【／大】"],ans:0,
            why:(_p,v)=>v==="【段】"?"這句是標題，要用【大】才會寫大字，用【段】會變成平常說明。":"標題開頭不用斜線，直接用【大】才能開始寫大字。"},
          {id:"r2",label:"② 標題收尾",options:["【大】","【／大】","【／段】"],ans:1,
            why:(_p,v)=>v==="【大】"?"收尾忘了那條斜線，羽毛筆以為又要重新開始寫大字，停不下來！":"開頭是【大】，收尾也要是【／大】，不能拿【／段】來配。"},
          {id:"r3",label:"③ 段落收尾",options:["【段】","【／段】","【／大】"],ans:1,
            why:(_p,v)=>v==="【段】"?"收尾要多一條斜線，應該填【／段】。":"前面開的是【段】，收尾也要是【／段】，不能拿【／大】來配。"}]},
      {id:"bridge",left:questRuneLeft,preview:questRunePreview,
        tokens:[{t:"rune",v:"【大】"},{t:"text",v:"北門石橋整修中",role:"title"},{t:"slot",i:0},{t:"br"},{t:"slot",i:1},{t:"text",v:"這週請改走南門木橋。"},{t:"slot",i:2}],
        rows:[
          {id:"r1",label:"① 標題收尾",options:["【大】","【／大】","【／段】"],ans:1,
            why:(_p,v)=>v==="【大】"?"收尾忘了那條斜線，羽毛筆以為又要重新開始寫大字，停不下來！":"開頭是【大】，收尾也要是【／大】，不能拿【／段】來配。"},
          {id:"r2",label:"② 說明開頭",options:["【大】","【段】","【／段】"],ans:1,
            why:(_p,v)=>v==="【大】"?"這句是說明，用【段】就好，用【大】會跟標題一樣大。":"說明開頭不能多斜線，要用【段】開始這一段。"},
          {id:"r3",label:"③ 段落收尾",options:["【段】","【／段】","【／大】"],ans:1,
            why:(_p,v)=>v==="【段】"?"收尾要多一條斜線，應該填【／段】。":"前面開的是【段】，收尾也要是【／段】，不能拿【／大】來配。"}]}]}],
  boss:{
    file:"reply-foe",tex:"enemy-grimoire",height:230,fly:false,onPlinth:false,
    body:{w:110,h:192,oy:8},
    hp:{builder:2800,mechanic:2310,appraiser:1120},
    soft:{mechanic:.9,appraiser:.65},
    weaken:.15,weakest:.55,left:1340,right:2120,
    gap:[920,640],roar:800,mercy:300,heart:40,
    moves:["quillRain","inkWave","rogueRune"],
    guaranteedMove:"rogueRune",
    moveParams:{
      quillRain:{wind:[750,700],count:3,stagger:350,warn:750,hold:420,half:44,dmg:15,open:[1200,1050]},
      inkWave:{wind:[900,820],high:56,speed:300,count:[1,2],reGap:850,dmg:16,open:[1250,1100]},
      rogueRune:{wind:[2000,1700],safeHalf:120,dmg:20,open:[2200,2000]}}},
  result:{
    heading:"剛才學到的其實就是——HTML 標籤",
    rows:[
      {kind:"self",icon:"check",title:"【大】…【／大】＝<h1>…</h1> 大標題",sub:"標題開頭與收尾",castle:"公告最上面要寫得又大又醒目的那一行",life:"網頁的主標題（<h1>…</h1>），結尾要多斜線 </h1>",mem:"開了 <h1>，一定要收 </h1>。"},
      {kind:"far",icon:"arrow",title:"【段】…【／段】＝<p>…</p> 段落",sub:"說明文字成對包起來",castle:"標題下面的說明句，結尾寫【／段】",life:"網頁裡的段落文字（<p>…</p>），結尾要寫 </p>",mem:"符文成對，少了斜線就停不下來。"}],
    html:'<p>會畫畫的羽毛筆＝<b>瀏覽器</b>；符文信＝伺服器送回的 <b>HTML</b>。</p><p><b>口訣：</b>伺服器回的是文字，瀏覽器把它畫出來。</p>'}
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
