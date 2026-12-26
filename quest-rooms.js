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
  },

  /* ===== pro-02 信使大廳：去信與回信（order → pick 兩頁；偷信鬼） ===== */
  "pro-02":{
    id:"pro-02",
    name:"信使大廳",
    barTitle:"偷信鬼",
    cluePrefix:"信使大廳・",
    art:"assets/hd73/",
    width:2330,gate:1160,startX:170,exit:90,keeper:285,bossX:1745,plinth:0,
    platforms:[{x1:590,x2:750,top:QG-115},{x1:980,x2:1140,top:QG-115},{x1:1230,x2:1400,top:QG-115},{x1:2090,x2:2260,top:QG-115}],
    candles:[2180,1320],braziers:[],brazierY:176,
    props:[
      {id:"hall-desk",name:"寫信台",fx:"hall-desk",x:470,base:QG+4,h:186,say:"信紙上寫著：『請給我今天的公告。』先開口說要什麼，對方才知道該找什麼。",note:"寫信台：先開口要"},
      {id:"hall-tube",name:"送信筒",fx:"hall-tube",x:670,base:QG-113,h:172,say:"咻——信從我們這頭出發，飛往遠方的公告塔。",note:"送信筒：信從我們這裡出發"},
      {id:"hall-counter",name:"遠方櫃台",fx:"hall-counter",x:865,base:QG+4,h:176,say:"叮！信一到，鈴就響了。櫃台的人這才翻找卷宗，把公告裝進信封。",note:"遠方櫃台：收到信才開始找"},
      {id:"hall-box",name:"回信匣",fx:"hall-box",x:1060,base:QG-113,h:158,say:"匣裡躺著一封新到的信：『這是你要的公告。』要的東西跟著回信一起回來了。",note:"回信匣：東西跟著回信回來"}],
    scene:{
      keeper:{file:"hall-npc",h:172,face:"hall-face",glowColor:0x7fc4ff},
      bossFace:"hall-foe-face",
      center:{key:"hall-gate",file:"hall-gate",h:430,tint:0x889ad8,litTint:0xd8ebff,glowColor:0x8fcbff,glowY:170,glowScale:9},
      plinth:null,braziers:null},
    talk:{
      exit:"返回長廊",
      keeper:"信使長",keeperUse:"和信使長說話",
      statue:"偷信鬼",boss:"偷信鬼",bossUse:"和偷信鬼說話",bossFight:"迎戰偷信鬼",
      hello:["你來得正好！公告信全亂了套，信使們拿著空信封到處亂跑。","有人沒寫信就等回音，有人信寄丟了還在怪對方不理他。","沿路看看這四樣東西，弄懂一封信是怎麼走的，再去找偷信鬼討回信袋！"],
      left:n=>"還差 "+n+" 樣沒看呢，沿路往右走，高台上的東西也別漏掉！",
      done:"就像在飯館點菜：你先開口說要什麼，廚房做好，才端回來給你。沒人開口，廚房可不會自己上菜。",
      hint:"別急！照著一趟信的順序想：先寫下要什麼，寄出去，對方收到才找，最後把東西帶回來。",
      early:"大廳裡的四樣東西還沒看完吧？先摸清楚信怎麼走，再來討信袋！",
      ask:"想要信袋？先說清楚信是怎麼走的！",
      rule:"依先後順序點選四張卡片",
      pass:"哼，算你懂！有本事就追上我！",
      roar:"偷信鬼抓狂了！",
      lost:"不敵偷信鬼…已通過的考驗會保留，這次偷信鬼的體力變弱了，再來一次！",
      help:"信使長會在途中拋進愛心幫你！",
      passCard:{title:"偷信鬼的考驗已通過！",body:"<p>偷信鬼正等著與你交手。關閉平靜模式並擊敗牠，就能點亮信使大廳並獲得裝備與獎勵！</p>",fight:"關閉平靜模式，立刻迎戰",leave:"先回長廊"},
      winTitle:"信使大廳點亮！信袋拿回來了",
      replayTitle:"再次擊敗偷信鬼！",
      tipStart:t=>"往右走，靠近信使長後"+t+"說話。",
      tipLeft:(n,t)=>"沿路還有 "+n+" 樣東西沒看：靠近後"+t+"，或揮武器敲一下。",
      tipCalm:"考驗已通過。關閉平靜模式就能迎戰偷信鬼。",
      tipPass:"考驗已通過，到大廳右邊迎戰偷信鬼！",
      tipAsk:"四樣都看過了，到大廳右邊找偷信鬼。",
      goalFight:"目標：迎戰偷信鬼",
      goalLook:(done,total)=>"目標：查看四樣東西（"+done+"/"+total+"）",
      goalAsk:"目標：接受偷信鬼的考驗",
      goalWon:"信使大廳點亮！",
      goalBattle:"目標：擊敗偷信鬼"},
    quiz:[
      {
        type:"order",
        rule:"依先後順序點選四張卡片",
        reduceAt:3,hintAt:2,
        submitLabel:"交給偷信鬼看",
        groups:[
          {id:"chart",steps:["寫下「我想借航海圖」","信鴿飛往藏書塔","館員在架上找到海圖","信鴿帶著海圖飛回來"],
            whyByPos:["還沒開口，對方怎麼知道你要什麼？","信還沒送到，那邊怎麼會開始找？","東西還沒找到，拿什麼回來？"]},
          {id:"bread",steps:["寫下「我要兩條麵包」","小弟跑去麵包坊","師傅把麵包烤好裝籃","小弟提著麵包回來"],
            whyByPos:["還沒開口，對方怎麼知道你要什麼？","信還沒送到，那邊怎麼會開始找？","東西還沒找到，拿什麼回來？"]},
          {id:"ferry",steps:["寫下「明天幾點開船？」","信差騎馬趕去碼頭","船長查好開船時刻","信差帶著答案回來"],
            whyByPos:["還沒開口，對方怎麼知道你要什麼？","信還沒送到，那邊怎麼會開始找？","東西還沒找到，拿什麼回來？"]},
          {id:"med",steps:["寫下「請給我退燒藥方」","學徒跑去醫官家","醫官寫好藥方","學徒拿著藥方回來"],
            whyByPos:["還沒開口，對方怎麼知道你要什麼？","信還沒送到，那邊怎麼會開始找？","東西還沒找到，拿什麼回來？"]}]
      },
      {
        type:"pick",
        rule:"卡在哪裡？",
        count:2,reducedCount:1,reduceAt:3,hintAt:2,
        submitLabel:"交給偷信鬼看",
        items:[
          {id:"s1",group:"send",prompt:"信寫好了，送信筒卻卡住，信還躺在筒子裡。",options:["信沒寄出去","寄到了，對方沒回音","回信順利送到"],ans:0,why:"信還躺在送信筒裡，根本還沒從我們這頭寄出去！"},
          {id:"s2",group:"send",prompt:"信鴿還沒起飛，籠門就被風關上了。",options:["信沒寄出去","寄到了，對方沒回音","回信順利送到"],ans:0,why:"信鴿連飛都沒飛出去，對方根本還沒收到信！"},
          {id:"w1",group:"wait",prompt:"信送到了塔裡，可是守塔人睡著了，等了一整天都沒有消息。",options:["信沒寄出去","寄到了，對方沒回音","回信順利送到"],ans:1,why:"信已經送到了，是對方睡著沒有回信回來！"},
          {id:"w2",group:"wait",prompt:"櫃台的鈴響了，卻沒有人起身去找卷宗，也沒有信回來。",options:["信沒寄出去","寄到了，對方沒回音","回信順利送到"],ans:1,why:"鈴響代表信已送到櫃台，只是對方沒有開始找也沒有回信！"},
          {id:"o1",group:"ok",prompt:"信差喘著氣跑回來，把答案交到你手上。",options:["信沒寄出去","寄到了，對方沒回音","回信順利送到"],ans:2,why:"答案已經跟著信差回到你手上，這一趟順利送到了！"},
          {id:"o2",group:"ok",prompt:"回信匣亮了，裡面正是你要的公告。",options:["信沒寄出去","寄到了，對方沒回音","回信順利送到"],ans:2,why:"回信已經躺進回信匣，要的東西順利送到了！"}]
      }],
    boss:{
      tex:"enemy-letter-imp",height:200,fly:true,onPlinth:false,restY:340,restBob:8,
      body:{w:104,h:168,oy:6},
      eye:{dx:-34,dy:-30,color:0xffb24a,scale:.85},
      hp:{builder:2200,mechanic:1815,appraiser:880},
      soft:{mechanic:.82,appraiser:.65},
      weaken:.15,weakest:.55,left:1400,right:2040,
      gap:[850,550],roar:800,mercy:300,heart:40,
      moves:["letters","letterRain","pounce"],
      guaranteedMove:"pounce",
      moveParams:{
        letters:{wind:[850,750],count:3,interval:[820,720],speed:440,high:44,dmg:15,open:[1250,1100]},
        letterRain:{wind:[900,850],count:4,half:60,spacing:265,fall:220,top:145,dmg:16,open:[1200,1100]},
        pounce:{wind:[900,800],lock:350,fall:150,half:72,slideDist:180,slideMs:260,slideHigh:68,dmg:18,open:[2000,1850],top:185}}},
    result:{
      heading:"剛才學到的其實就是——請求與回應",
      rows:[
        {kind:"self",icon:"self",title:"去信＝請求（Request）",sub:"先開口說要什麼",castle:"寫信台、送信筒",life:"瀏覽器／用戶端開口要：按下搜尋、點開影片、重新整理",mem:"沒人開口，對方不會自己送資料過來。"},
        {kind:"far",icon:"far",title:"回信＝回應（Response）",sub:"收到才找並送回",castle:"遠方櫃台、回信匣",life:"伺服器送回：搜尋結果、影片內容、最新公告",mem:"網頁打不開時，先想想：是沒寄出去，還是對方沒回？"}],
      html:`<p class="q-url-note">口訣：<b>瀏覽器問，伺服器答。</b></p>`}
  },

  /* ===== pro-03 地圖室：名字、門牌與地址（動態 fill → 動態 pick；發瘋的地圖冊） ===== */
  "pro-03":{
    id:"pro-03",
    name:"地圖室",
    barTitle:"發瘋的地圖冊",
    cluePrefix:"地圖室・",
    art:"assets/hd73/",
    width:2330,gate:1160,startX:170,exit:90,keeper:285,bossX:1745,plinth:0,
    platforms:[{x1:590,x2:750,top:QG-115},{x1:980,x2:1140,top:QG-115},{x1:1230,x2:1400,top:QG-115},{x1:2090,x2:2260,top:QG-115}],
    candles:[2180,1320],braziers:[],brazierY:176,
    props:[
      {id:"map-book",name:"城名名冊",fx:"map-book",x:470,base:QG+4,h:186,say:"翻到『白塔城』那一行，旁邊寫著門牌：17 號。名字好記，門牌才找得到路。",note:"名冊：用名字查出門牌號碼"},
      {id:"map-post",name:"驛馬路標",fx:"map-post",x:670,base:QG-113,h:174,say:"路標上全是號碼，一個城名也沒有。沒查名冊的信，馬兒一步也不走。",note:"驛馬路標：只認門牌號碼"},
      {id:"map-envelope",name:"地址信封樣本",fx:"map-envelope",x:865,base:QG+4,h:172,say:"先寫哪座城，再寫哪個房間，最後寫要找什麼。順序對了，信才送得到。",note:"地址寫法：城 → 房間 → 要找什麼"},
      {id:"map-sign",name:"冒牌招牌",fx:"map-sign",x:1060,base:QG-113,h:162,say:"招牌寫著『白塔城．分館．黑鴉鎮』。前面寫得再像，最後那個名字才是真正的主人：黑鴉鎮！",note:"冒牌招牌：看最後面的名字"}],
    scene:{
      keeper:{file:"map-npc",h:172,face:"map-face",glowColor:0xc8b6ff},
      bossFace:"map-foe-face",
      center:{key:"map-gate",file:"map-gate",h:430,tint:0x8e92c8,litTint:0xffe9c0,glowColor:0xc8b6ff,glowY:170,glowScale:9},
      plinth:null,braziers:null},
    talk:{
      exit:"返回長廊",
      keeper:"老製圖師",keeperUse:"和老製圖師說話",
      statue:"發瘋的地圖冊",boss:"發瘋的地圖冊",bossUse:"和地圖冊說話",bossFight:"馴服發瘋的地圖冊",
      hello:["信封上只寫了『白塔城』三個字，信使在路口轉了三圈，還是不知道往哪走。","驛馬只認門牌號碼，不認城的名字。","看看我這四樣寶貝，學會怎麼查、怎麼寫，再去馴服那本發瘋的地圖冊！"],
      left:n=>"還差 "+n+" 樣沒看呢，沿路往右走，高台上的東西也別漏掉！",
      done:"就像打電話：你記得的是同學的名字，通訊錄幫你換成號碼，電話才撥得出去。",
      hint:"別急！名冊上先對清楚名字別看岔成相似的城；辨認招牌時，前面寫得再像，最後那個名字才是真正的主人。",
      early:"地圖室的四樣寶貝還沒看完吧？先學會查名冊再來找我！",
      ask:"想讓我聽話？先證明你找得到路！",
      rule:"查名冊寫信封",
      pass:"地址對了……那就看你走不走得過去！",
      roar:"地圖冊瘋狂翻頁了！",
      lost:"不敵發瘋的地圖冊…已通過的考驗會保留，這次地圖冊的體力變弱了，再來一次！",
      help:"老製圖師會在途中拋進愛心幫你！",
      passCard:{title:"地圖冊考驗已通過！",body:"<p>發瘋的地圖冊正等著與你交手。關閉平靜模式並擊敗牠，就能點亮地圖室並獲得裝備與獎勵！</p>",fight:"關閉平靜模式，立刻迎戰",leave:"先回長廊"},
      winTitle:"地圖室點亮！地圖冊乖乖聽話了",
      replayTitle:"再次馴服發瘋的地圖冊！",
      tipStart:t=>"往右走，靠近老製圖師後"+t+"說話。",
      tipLeft:(n,t)=>"沿路還有 "+n+" 樣東西沒看：靠近後"+t+"，或揮武器敲一下。",
      tipCalm:"考驗已通過。關閉平靜模式就能迎戰地圖冊。",
      tipPass:"考驗已通過，到地圖室右邊迎戰地圖冊！",
      tipAsk:"四樣都看過了，到地圖室右邊找發瘋的地圖冊。",
      goalFight:"目標：馴服發瘋的地圖冊",
      goalLook:(done,total)=>"目標：查看四樣東西（"+done+"/"+total+"）",
      goalAsk:"目標：接受地圖冊的考驗",
      goalWon:"地圖室點亮！",
      goalBattle:"目標：擊敗發瘋的地圖冊"},
    quiz:[
      {
        type:"fill",layout:"all",previewMode:"live",
        rule:"查名冊寫信封",
        reduceAt:3,hintAt:2,
        submitLabel:"交給地圖冊看",
        items(){
          const pairs=[["白塔城","白樺城"],["黑鴉鎮","黑岩鎮"],["金獅港","金沙港"],["銀月村","銀星村"]];
          const rooms=["藏書閣","廚房","馬廄","鐘樓","藥房"];
          const things=["航海圖","麵包食譜","馬鞍","敲鐘時刻表","藥草圖鑑"];
          const pair=bossShuffle(pairs)[0],other=bossShuffle(pairs.filter(p=>p!==pair))[0];
          const targetFirst=Math.random()<.5,target=targetFirst?pair[0]:pair[1],twin=targetFirst?pair[1]:pair[0];
          const nums=bossShuffle([11,14,17,23,29,31,37,42,48,53]).slice(0,4);
          const roster=bossShuffle([[target,nums[0]],[twin,nums[1]],[other[0],nums[2]],[other[1],nums[3]]]);
          const numOpts=bossShuffle([nums[0],nums[1],nums[2]]).map(n=>n+" 號");
          const rmPick=bossShuffle(rooms).slice(0,3),thPick=bossShuffle(things).slice(0,3);
          const targetRoom=rmPick[0],targetThing=thPick[0];
          const rmOpts=bossShuffle(rmPick),thOpts=bossShuffle(thPick);
          const twinNo=nums[1],ansNo=nums[0];
          const cityByNo=new Map(roster.map(([c,n])=>[n+" 號",c]));
          return [{
            id:"map-"+target+"-"+ansNo,
            left:()=>`<p class="q-fill-q"><b>委託：</b>把信送到<b>${htmlText(target)}</b>的<b>${htmlText(targetRoom)}</b>，找<b>${htmlText(targetThing)}</b>。</p><div class="q-roster">${roster.map(([c,n])=>`<span>${htmlText(c)}：<b>${n} 號</b></span>`).join("")}</div>`,
            rows:[
              {id:"no",label:"幫驛馬查門牌",options:numOpts,ans:numOpts.indexOf(ansNo+" 號"),
                why:"名冊上「"+target+"」旁邊寫的是 "+ansNo+" 號，別寄到別座城去了（"+twin+" 是 "+twinNo+" 號）！"},
              {id:"rm",label:"房間",options:rmOpts,ans:rmOpts.indexOf(targetRoom),
                why:"委託說的是"+targetRoom+"，別把信送進別的房間了！"},
              {id:"it",label:"要找什麼",options:thOpts,ans:thOpts.indexOf(targetThing),
                why:"委託要找的是"+targetThing+"，別拿錯東西了！"}],
            preview(picks,it){
              const no=picks[0]===null?"？":it.rows[0].options[picks[0]];
              const city=picks[0]===null?"？":(cityByNo.get(no)||"？");
              const rm=picks[1]===null?"？":it.rows[1].options[picks[1]];
              const th=picks[2]===null?"？":it.rows[2].options[picks[2]];
              return `送往 ${no}（${city}）｜房間：${rm}｜要找：${th}`;
            }
          }];
        }
      },
      {
        type:"pick",
        rule:"辨真偽招牌：哪個名字才是真正的主人？",
        count:2,reducedCount:1,reduceAt:3,hintAt:2,
        submitLabel:"交給地圖冊看",
        items(){
          const famous=["白塔城","金獅港","銀月村"],obscure=["黑鴉鎮","黑岩鎮","白樺城","金沙港","銀星村"];
          const mids=["分館","驛站","公告處","總鋪"];
          const build=(id,group,famousLast)=>{
            const f=bossShuffle(famous)[0],o=bossShuffle(obscure)[0],m=bossShuffle(mids)[0];
            const A=famousLast?o:f,B=famousLast?f:o;
            const opts=bossShuffle([A,m,B]);
            return {id,group,prompt:`這塊招牌「${A}．${m}．${B}」真正的主人是誰？`,options:opts,ans:opts.indexOf(B),
              why:"前面的名字誰都能寫，最後那個「"+B+"」才是真正的主人！"};
          };
          return [build("sg1","fake",false),build("sg2","real",true)];
        }
      }],
    boss:{
      tex:"enemy-grimoire",height:220,fly:true,onPlinth:false,idleFloat:35,restY:329,restBob:6,
      body:{w:122,h:180,oy:4},
      eye:{dx:-22,dy:-18,color:0xc8b6ff,scale:.9},
      hp:{builder:2400,mechanic:1980,appraiser:960},
      soft:{mechanic:.9,appraiser:.65},
      weaken:.15,weakest:.55,left:1400,right:2040,
      gap:[850,550],roar:800,mercy:300,heart:40,
      moves:["inkPillars","pageBoomerang","pageRush"],
      guaranteedMove:"pageRush",
      moveParams:{
        inkPillars:{wind:[900,850],half:50,spacing:280,rounds:[1,2],roundGap:750,burstMs:260,dmg:16,open:[1200,1100]},
        pageBoomerang:{wind:[800,750],dist:560,speed:500,pauseMs:250,high:42,dmg:16,open:[1250,1100]},
        pageRush:{wind:[950,850],speed:[780,920],high:72,dmg:18,open:[2100,1900],run:200}}},
    result:{
      heading:"剛才學到的其實就是——DNS 與網址",
      rows:[
        {kind:"self",icon:"self",title:"名冊＝DNS",sub:"名字換成號碼",castle:"城名名冊、驛馬路標",life:"用網域名稱查出 IP 位址，就像通訊錄把同學名字換成電話號碼",mem:"網址是地址，DNS 是通訊錄。"},
        {kind:"far",icon:"far",title:"地址三段＝網址結構",sub:"城 → 房間 → 要找什麼",castle:"地址信封樣本、冒牌招牌",life:"網域（哪座城）、路徑（哪個房間）、查詢參數（要找什麼）",mem:"看主人，要看第一個單斜線 / 之前、網域的最右邊。"}],
      html:`<p class="q-url">
        <span class="u-proto">https://</span><span class="u-host">library.example.org</span><span class="u-path">/books</span><span class="u-query">?q=map</span>
      </p>
      <p class="q-url-note"><b>https://</b> 是約好的溝通方式（協定）；<code>school.example.org.fake.example/login</code> 真正的主人是 <b>fake.example</b>。</p>`}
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
