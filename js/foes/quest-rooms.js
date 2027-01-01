"use strict";
/* v73 探索關卡資料：每關一份 QUEST_ROOMS[roomId]。
   關卡對白與畫面只用城堡與手機生活的說法；課本名詞只在打贏後的結算（result）與線索頁出現。
   result：core＝三天後還該記得的一句話，life／cards＝兩個生活例子或四色卡；heading／rows／html＝收進線索頁的對照表。
   review＝別關守衛考驗前拿來回想的生活題（第一個選項是正解，出題時洗牌）。 */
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
    bg:"gate",ledge:"stone",
    /* 場景幾何：前兩塊石板放機關，後兩塊是戰場浮台 */
    width:2330,gate:1160,startX:170,exit:90,keeper:285,bossX:1745,plinth:84,
    platforms:[{x1:590,x2:750,top:QG-115},{x1:980,x2:1140,top:QG-115},{x1:1230,x2:1400,top:QG-115},{x1:2090,x2:2260,top:QG-115}],
    candles:[2180,1320],braziers:[1455,2035],brazierY:176,
    /* 四樣沿路可查線索 */
    props:[
      {id:"clock",name:"自鳴鐘",fx:"clock",x:470,base:QG+4,h:196,say:"噹——噹——信路斷了，它靠裡頭的發條照樣準時響，就像手機裡的鬧鐘。",note:"自鳴鐘：靠自己就會響"},
      {id:"mirror",name:"傳訊水鏡",fx:"mirror",x:670,base:QG-113,h:176,say:"平常能映出遠方港口的天氣，就像用手機查天氣。路一斷，只剩一片灰霧。",note:"傳訊水鏡：得問遠方才看得到"},
      {id:"lamp",name:"石油燈",fx:"lamp",x:865,base:QG+4,h:168,say:"火石和燈油都裝在燈裡，一擦就亮，跟手機的手電筒一樣，不必等外面送東西來。",note:"石油燈：靠自己就能亮",startTint:0x6d7490,litGlow:{color:0xffb24a,scale:4.6,yRatio:.74}},
      {id:"dovecote",name:"信鴿架",fx:"dovecote",x:1060,base:QG-113,h:150,say:"鴿子飛不出迷霧，帶不回別城剛發生的事，就像傳出去的訊息一直沒有回音。",note:"信鴿架：得靠遠方回信",plateOffset:42,lookDelay:1150,extra:{key:"dove",file:"dove",dx:-6,dy:8,h:35}}],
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
      keeper:"老守門人",
      statue:"石像守衛",boss:"城門守衛",
      hello:["停步，年輕人！昨晚信路斷了。","奇怪的是，鐘還在響，水鏡卻什麼都看不見。","幫我查查原因：看看路上那四樣東西，哪些還會動？"],
      left:n=>"還差 "+n+" 樣沒看呢，沿路往右走，高台上的東西也別漏掉！",
      done:"想知道遠方港口現在有沒有下雨，就得等那邊傳回消息。石像守衛會問你：手機沒網路時，哪些事還做得到？",
      hint:"想一想：把手機的網路關掉，這件事要靠別的地方傳東西過來嗎？不用的話就做得到。",
      early:"城門前的四樣東西還沒查完吧？先摸清楚再來接受我的考驗。",
      ask:"想過城門？先答我：手機完全沒有網路，哪些事還做得到？",
      rule:"現在手機完全沒有網路，下面哪些事還做得到？",
      pass:"好眼力！既然分得清裡外，就接下我這雙石拳吧！",
      roar:"石像動真格了！",
      lost:"不敵城門守衛…已通過的考驗會保留，這次守衛的體力變弱了，再來一次！",
      help:"老守門人會在途中拋進愛心幫你！",
      winTitle:"城門點亮！守衛已退讓",
      replayTitle:"再次擊敗城門守衛！",
      tipStart:t=>"往右走，靠近老守門人，看到「！」就"+t+"。",
      tipLeft:(n,t)=>"沿路還有 "+n+" 樣東西沒看：看到「！」就"+t+"，或揮武器敲一下。",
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
      rule:"現在手機完全沒有網路，下面哪些事還做得到？",
      perCat:[2,1],reduceAt:3,hintAt:2,
      submitLabel:"請守衛判定",
      brazierFeed:true,
      options:[
        {key:0,label:"還做得到",icon:"self",tone:"self",far:"0"},
        {key:1,label:"做不到",icon:"far",tone:"far",far:"1"}],
      items:[
        {id:"alarm",name:"設定明早的鬧鐘",img:"assets/hd82/phone-alarm.svg",ans:0,far:false,why:"鬧鐘的時間手機自己會算，沒有網路照樣準時響。"},
        {id:"torch",name:"打開手電筒",img:"assets/hd82/phone-torch.svg",ans:0,far:false,why:"手電筒就是手機背後那顆燈，打開就亮，不用網路。"},
        {id:"camera",name:"拍一張照片",img:"assets/hd82/phone-camera.svg",ans:0,far:false,why:"拍照用的是手機的鏡頭，照片直接存在手機裡。"},
        {id:"calc",name:"用計算機算 35＋18",img:"assets/hd82/phone-calc.svg",ans:0,far:false,why:"計算機的算法就在手機裡，35＋18 它自己算得出來。"},
        {id:"photos",name:"看存在手機裡的照片",img:"assets/hd82/phone-photos.svg",ans:0,far:false,why:"照片已經存在手機裡，打開就看得到。"},
        {id:"saved",name:"播放已經下載的影片",img:"assets/hd82/phone-saved.svg",ans:0,far:false,why:"影片早就下載到手機裡了，沒有網路也能播。"},
        {id:"stopwatch",name:"用碼表計時",img:"assets/hd82/phone-stopwatch.svg",ans:0,far:false,why:"碼表是手機自己在數時間，不用問別的地方。"},
        {id:"message",name:"收到同學剛傳來的訊息",img:"assets/hd82/phone-message.svg",ans:1,far:true,why:"訊息在同學那邊，要靠網路傳過來；沒有網路就等不到。"},
        {id:"live",name:"看正在直播的球賽",img:"assets/hd82/phone-live.svg",ans:1,far:true,why:"直播是球場那邊邊拍邊傳，沒有網路就收不到畫面。"},
        {id:"bus",name:"查公車還有多久到站",img:"assets/hd82/phone-bus.svg",ans:1,far:true,why:"公車現在開到哪，要靠網路向外面問才知道。"},
        {id:"notice",name:"查今天最新的停課公告",img:"assets/hd82/phone-notice.svg",ans:1,far:true,why:"今天有沒有停課是剛公布的消息，沒有網路看不到最新的。"},
        {id:"send",name:"把照片傳給遠方的朋友",img:"assets/hd82/phone-send.svg",ans:1,far:true,why:"照片要經過網路，才能送到朋友那裡。"},
        {id:"stream",name:"播放還沒下載的線上影片",img:"assets/hd82/phone-stream.svg",ans:1,far:true,why:"影片還沒下載，檔案還在別的地方，要有網路才看得到。"},
        {id:"rain",name:"查現在會不會下雨",img:"assets/hd82/phone-rain.svg",ans:1,far:true,why:"現在的天氣要看外面剛傳來的資料，沒有網路查不到。"}],
      wrongTitle:it=>"「"+it.name+"」放錯火盆了"}],
    /* 守衛數值與三招：每個成對數字是［第一階段, 半血後］，時間是毫秒 */
    boss:{
      pose:"gargoyle",tex:"enemy-gargoyle",height:230,fly:true,onPlinth:true,restY:326,restBob:9,
      idleTint:0x8d95ac,
      body:{w:112,h:184,oy:10},
      eye:{dx:-70,dy:-42,color:0xffb24a,scale:.9},
      /* 每個人都要打贏才過關，依職業調整血量與傷害，讓三職力氣差不多 */
      hp:{builder:2000,mechanic:1650,appraiser:800},
      soft:{mechanic:.8,appraiser:.72},
      weaken:.15,weakest:.55,left:1400,right:2040,
      gap:[850,550],roar:800,mercy:300,heart:40,
      moves:["dive","charge","strike","slam"],
      guaranteedMove:"charge",
      moveParams:{
        strike:{wind:[620,540],again:[460,400],walk:[330,390],near:260,chase:1100,stop:120,step:46,reach:200,high:74,hits:[2,3],dmg:13,open:[1050,950],text:"石爪逼近！",pitch:.72,colors:[0xffe2a0,0xffb26a,0x9aa0b4]},
        dive:{wind:[900,800],lock:350,fall:150,half:78,dmg:16,open:[1300,1150],top:185},
        charge:{wind:[950,850],speed:[780,920],high:72,dmg:18,open:[2200,2000],run:200},
        slam:{wind:[900,800],near:85,dmg:14,open:[1400,1200],waveHigh:44,wave:[340,410]}}},
    /* 打贏後的結算與線索頁對照表（課本名詞只在這裡揭曉） */
    result:{
      core:"手機裡已經有的，可以自己處理；要拿最新資料，就得連線。",
      life:[{t:"看已經下載的影片",d:"影片在手機裡，沒網路也能看"},{t:"看直播",d:"現場的畫面要連網才收得到"}],
      heading:"剛才學到的其實就是——本機與伺服器",
      rows:[
        {kind:"self",icon:"self",title:"自己就行＝本機",sub:"裝置自己就能處理",castle:"自鳴鐘、石油燈、鬧鐘、手電筒、拍照、計算機、存好的照片與影片",life:"手機鬧鐘、手電筒、離線計算機、已下載到手機裡的照片",mem:"就算拔掉網路線，裝置靠自己也能照常用。"},
        {kind:"far",icon:"far",title:"要問遠方＝伺服器",sub:"向遠方的電腦要資料",castle:"傳訊水鏡、信鴿架、同學的訊息、球賽直播、公車到站、停課公告",life:"查今日天氣、傳即時訊息、看線上影片、看最新新聞與路況",mem:"資料住在遠方的電腦裡，必須連線才能拿到。"}]},
    review:[
      {q:"手機沒有網路時，哪一件還做得到？",options:["看昨天存在手機裡的照片","看現在正在比的球賽直播"],why:"直播要從現場傳過來，沒網路收不到；存好的照片就在手機裡。"},
      {q:"想知道公車現在開到哪了，手機得怎麼做？",options:["連網向外面問","翻手機裡存好的舊資料"],why:"公車一直在動，現在的位置只能連網向外面問。"}]
  },

  /* ===== pro-02 信使大廳：去信與回信（order → pick 兩頁；偷信鬼） ===== */
  "pro-02":{
    id:"pro-02",
    name:"信使大廳",
    barTitle:"偷信鬼",
    cluePrefix:"信使大廳・",
    art:"assets/hd73/",
    bg:"hall",ledge:"brass",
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
      keeper:"櫃台長",
      statue:"偷信鬼",boss:"偷信鬼",
      hello:["公告塔沒有回信。","有人說信沒送出去，也有人說櫃台出了事。","沿著信路查一遍：看看那四樣東西，再去找偷信鬼討回信袋！"],
      left:n=>"還差 "+n+" 樣沒看呢，沿路往右走，高台上的東西也別漏掉！",
      done:"先寫清楚要什麼，送到櫃台，櫃台處理好，才會有回信。",
      hint:"別急！照著一趟信的順序想：先寫下要什麼，寄出去，對方收到才找，最後把東西帶回來。",
      early:"大廳裡的四樣東西還沒看完吧？先摸清楚信怎麼走，再來討信袋！",
      ask:"想要信袋？先說清楚信是怎麼走的！",
      rule:"依先後順序點選四張卡片",
      pass:"看來你弄懂了。那就追上我試試！",
      roar:"偷信鬼抓狂了！",
      lost:"不敵偷信鬼…已通過的考驗會保留，這次偷信鬼的體力變弱了，再來一次！",
      help:"櫃台長會在途中拋進愛心幫你！",
      winTitle:"信使大廳點亮！信袋拿回來了",
      replayTitle:"再次擊敗偷信鬼！",
      tipStart:t=>"往右走，靠近櫃台長，看到「！」就"+t+"。",
      tipLeft:(n,t)=>"沿路還有 "+n+" 樣東西沒看：看到「！」就"+t+"，或揮武器敲一下。",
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
          {id:"bread",steps:["寫下麵包訂單","信差送到麵包坊","師傅依訂單裝好兩條麵包","信差帶回麵包"],
            whyByPos:["還沒開口，對方怎麼知道你要什麼？","信還沒送到，那邊怎麼會開始找？","東西還沒找到，拿什麼回來？"]},
          {id:"ferry",steps:["寫下「明天幾點開船？」","信差騎馬趕去碼頭","船長查好開船時刻","信差帶著答案回來"],
            whyByPos:["還沒開口，對方怎麼知道你要什麼？","信還沒送到，那邊怎麼會開始找？","東西還沒找到，拿什麼回來？"]},
          {id:"loan",steps:["寫下借閱書單","學徒送到藏書閣","館員照書單找出那本書","學徒抱著書回來"],
            whyByPos:["還沒開口，對方怎麼知道你要什麼？","信還沒送到，那邊怎麼會開始找？","東西還沒找到，拿什麼回來？"]}]
      },
      {
        type:"pick",
        rule:"這趟送信進行到哪一步？",
        count:2,reducedCount:1,reduceAt:3,hintAt:2,
        submitLabel:"交給偷信鬼看",
        items:[
          {id:"s1",group:"send",prompt:"信寫好了，送信筒卻卡住，信還躺在筒子裡。",options:["尚未寄出","已送達，還沒收到回信","已收到回信"],ans:0,why:"信還躺在送信筒裡，這一趟還沒寄出去。"},
          {id:"s2",group:"send",prompt:"你把想借的書名寫好放在桌上，卻忘了交給信使。",options:["尚未寄出","已送達，還沒收到回信","已收到回信"],ans:0,why:"書單還在桌上，根本還沒寄出去。"},
          {id:"w1",group:"wait",prompt:"信送到了塔裡，可是守塔人睡著了，等了一整天都沒有消息。",options:["尚未寄出","已送達，還沒收到回信","已收到回信"],ans:1,why:"信已經送到塔裡，只是守塔人睡著了，回信還沒回來。"},
          {id:"w2",group:"wait",prompt:"櫃台的鈴響了，卻沒有人起身去找卷宗，也沒有信回來。",options:["尚未寄出","已送達，還沒收到回信","已收到回信"],ans:1,why:"鈴響代表信已送到櫃台，只是回信還沒出發。"},
          {id:"o1",group:"ok",prompt:"信差喘著氣跑回來，把答案交到你手上。",options:["尚未寄出","已送達，還沒收到回信","已收到回信"],ans:2,why:"答案已經交到你手上，就是收到回信了。"},
          {id:"o2",group:"ok",prompt:"回信匣亮了，裡面正是你要的公告。",options:["尚未寄出","已送達，還沒收到回信","已收到回信"],ans:2,why:"回信匣裡就是你要的公告，回信已經到了。"}]
      }],
    boss:{
      pose:"imp",tex:"enemy-letter-imp",height:200,fly:true,onPlinth:false,restY:340,restBob:8,
      body:{w:104,h:168,oy:6},
      eye:{dx:-38,dy:-9,color:0xffb24a,scale:.42},
      hp:{builder:2200,mechanic:1815,appraiser:880},
      soft:{builder:.82,mechanic:.7,appraiser:.64},
      weaken:.15,weakest:.55,left:1400,right:2040,
      gap:[850,550],roar:800,mercy:300,heart:40,
      moves:["letters","letterRain","strike","pounce"],
      guaranteedMove:"pounce",
      moveParams:{
        strike:{wind:[580,520],again:[420,380],walk:[400,470],near:220,chase:1000,stop:110,step:64,reach:180,high:70,hits:[2,3],dmg:12,open:[1000,900],text:"偷襲！牠撲過來了",pitch:1.15,colors:[0xfff0c0,0xff9a5a,0xd8643a]},
        letters:{wind:[850,750],count:3,interval:[820,720],speed:440,high:44,dmg:14,open:[1250,1100]},
        letterRain:{wind:[900,850],count:4,half:60,spacing:265,fall:220,top:145,dmg:15,open:[1200,1100]},
        pounce:{wind:[900,800],lock:350,fall:150,half:72,slideDist:180,slideMs:260,slideHigh:68,dmg:17,open:[2000,1850],top:185}}},
    result:{
      core:"瀏覽器先提出請求，伺服器收到後再回應。",
      life:[{t:"搜尋球員名字",d:"瀏覽器送出名字，網站回傳搜尋結果"},{t:"查公車到站",d:"瀏覽器送出站名，網站回傳到站時間"}],
      heading:"剛才學到的其實就是——請求與回應",
      rows:[
        {kind:"self",icon:"self",title:"去信＝請求（Request）",sub:"先開口說要什麼",castle:"寫信台、送信筒",life:"瀏覽器／用戶端開口要：按下搜尋、點開影片、重新整理",mem:"沒人開口，對方不會自己送資料過來。"},
        {kind:"far",icon:"far",title:"回信＝回應（Response）",sub:"收到才找並送回",castle:"遠方櫃台、回信匣",life:"伺服器送回：搜尋結果、影片內容、最新公告",mem:"這次開啟網頁時，瀏覽器先提出請求，伺服器再回應。"}],
      html:`<p class="q-url-note">口訣：<b>瀏覽器問，伺服器答。</b></p>`},
    review:[
      {q:"在手機上搜尋球員名字，是誰先開口？",options:["手機先送出要找的東西","網站猜到你想找什麼，自己送來"],why:"沒有人先送出要找什麼，網站不會自己把結果送來。"},
      {q:"點一支影片，畫面一直轉圈圈。哪個說法比較對？",options:["要看的東西送出去了，影片還沒傳回來","影片早就在手機裡，只是不想播"],why:"手機要先送出想看什麼，對方傳回來才播得出來；轉圈圈是還在等。"}]
  },

  /* ===== pro-03 地圖室：名字、門牌與地址（動態 fill → 動態 pick；發瘋的地圖冊） ===== */
  "pro-03":{
    id:"pro-03",
    name:"地圖室",
    barTitle:"失序的地圖冊",
    cluePrefix:"地圖室・",
    art:"assets/hd73/",
    bg:"map",ledge:"wood",
    width:2330,gate:1160,startX:170,exit:90,keeper:285,bossX:1745,plinth:0,
    platforms:[{x1:590,x2:750,top:QG-115},{x1:980,x2:1140,top:QG-115},{x1:1230,x2:1400,top:QG-115},{x1:2090,x2:2260,top:QG-115}],
    candles:[2180,1320],braziers:[],brazierY:176,
    props:[
      {id:"map-book",glyphs:[{t:"白塔城",u:.27,v:.29,s:9,c:"#3a2412"},{t:"17 號",u:.6,v:.3,s:12,c:"#8c1d2c"}],name:"城名名冊",fx:"map-book",x:470,base:QG+4,h:186,say:"翻到『白塔城』那一行：17 號。這是昨天的名冊，出發前記得核對今天的新名冊。",note:"名冊：用名字查出門牌號碼，要看最新的"},
      {id:"map-post",glyphs:[{t:"17",u:.25,v:.81,s:13,c:"#ffe27a"},{t:"23",u:.71,v:.775,s:13,c:"#ffe27a"},{t:"31",u:.3,v:.665,s:13,c:"#ffe27a"},{t:"42",u:.72,v:.62,s:13,c:"#ffe27a"}],name:"驛馬路標",fx:"map-post",x:670,base:QG-113,h:174,say:"路標上全是號碼，一個城名也沒有。沒查名冊的信，馬兒一步也不走。",note:"驛馬路標：只認門牌號碼"},
      {id:"map-envelope",name:"地址信封樣本",fx:"map-envelope",x:865,base:QG+4,h:172,say:"先寫哪座城，再寫哪個房間，最後寫要找什麼。順序對了，信才送得到。",note:"地址寫法：城 → 房間 → 要找什麼"},
      {id:"map-sign",glyphs:[{t:"白塔城",u:.5,v:.61,s:12,c:"#7a6a48"},{t:"王都",u:.5,v:.52,s:12,c:"#7a6a48"},{t:"黑鴉鎮",u:.5,v:.42,s:14,c:"#a3142a"}],name:"冒牌招牌",fx:"map-sign",x:1060,base:QG-113,h:162,say:"名冊上寫著『白塔城．王都』。這塊招牌卻寫『白塔城．王都．黑鴉鎮』！從右往左對，整個名字都要對得上。",note:"冒牌招牌：從右往左，對完整的名字"}],
    scene:{
      keeper:{file:"map-npc",h:172,face:"map-face",glowColor:0xc8b6ff},
      bossFace:"map-foe-face",
      center:{key:"map-gate",file:"map-gate",h:430,tint:0x8e92c8,litTint:0xffe9c0,glowColor:0xc8b6ff,glowY:170,glowScale:9},
      plinth:null,braziers:null},
    talk:{
      exit:"返回長廊",
      keeper:"老製圖師",
      statue:"失序的地圖冊",boss:"失序的地圖冊",
      hello:["信封上只寫了『白塔城』三個字，信使在路口轉了三圈，還是不知道往哪走。","驛馬只認門牌號碼，不認城的名字。","看看我這四份線索，學會怎麼查、怎麼寫，再去馴服那本失序的地圖冊！"],
      left:n=>"還差 "+n+" 樣沒看呢，沿路往右走，高台上的東西也別漏掉！",
      done:"就像打電話：你記得的是同學的名字，通訊錄幫你換成號碼，電話才撥得出去。",
      hint:"名冊上先把名字看清楚，別和相似的城搞混；認招牌時從右往左逐段和名冊對，整個名字都要對得上。",
      early:"地圖室的四份線索還沒看完吧？先學會查名冊再來找我！",
      ask:"想讓我聽話？先證明你找得到路！",
      rule:"查名冊寫信封",
      pass:"地址對了……那就看你走不走得過去！",
      roar:"地圖冊失控翻頁了！",
      lost:"不敵失序的地圖冊…已通過的考驗會保留，這次地圖冊的體力變弱了，再來一次！",
      help:"老製圖師會在途中拋進愛心幫你！",
      winTitle:"地圖室點亮！航線恢復了",
      replayTitle:"再次馴服失序的地圖冊！",
      tipStart:t=>"往右走，靠近老製圖師，看到「！」就"+t+"。",
      tipLeft:(n,t)=>"沿路還有 "+n+" 樣東西沒看：看到「！」就"+t+"，或揮武器敲一下。",
      tipPass:"考驗已通過，到地圖室右邊迎戰地圖冊！",
      tipAsk:"四樣都看過了，到地圖室右邊找失序的地圖冊。",
      goalFight:"目標：馴服失序的地圖冊",
      goalLook:(done,total)=>"目標：查看四樣東西（"+done+"/"+total+"）",
      goalAsk:"目標：接受地圖冊的考驗",
      goalWon:"地圖室點亮！",
      goalBattle:"目標：擊敗失序的地圖冊"},
    quiz:[
      {
        type:"fill",layout:"all",previewMode:"live",
        rule:"查名冊寫信封",
        reduceAt:3,hintAt:2,
        submitLabel:"交給地圖冊看",
        items(){
          const pairs=[["白塔城","白樺城"],["黑鴉鎮","黑岩鎮"],["金獅港","金沙港"],["銀月村","銀星村"]];
          /* 房間和要找的東西成對出，不會出現「到馬廄找航海圖」 */
          const places=[["藏書閣","航海圖"],["廚房","麵包食譜"],["馬廄","馬鞍"],["鐘樓","敲鐘時刻表"],["藥房","藥草圖鑑"]];
          const pair=bossShuffle(pairs)[0],other=bossShuffle(pairs.filter(p=>p!==pair))[0];
          const targetFirst=Math.random()<.5,target=targetFirst?pair[0]:pair[1],twin=targetFirst?pair[1]:pair[0];
          const nums=bossShuffle([11,14,17,23,29,31,37,42,48,53]).slice(0,4);
          const roster=bossShuffle([[target,nums[0]],[twin,nums[1]],[other[0],nums[2]],[other[1],nums[3]]]);
          const numOpts=bossShuffle([nums[0],nums[1],nums[2]]).map(n=>n+" 號");
          const three=bossShuffle(places).slice(0,3),[targetRoom,targetThing]=three[0];
          const rmOpts=bossShuffle(three.map(p=>p[0])),thOpts=bossShuffle(three.map(p=>p[1]));
          const twinNo=nums[1],ansNo=nums[0];
          const cityByNo=new Map(roster.map(([c,n])=>[n+" 號",c]));
          return [{
            id:"map-"+target+"-"+ansNo,
            left:()=>`<p class="q-fill-q"><b>委託：</b>把信送到<b>${htmlText(target)}</b>的<b>${htmlText(targetRoom)}</b>，找<b>${htmlText(targetThing)}</b>。</p><div class="q-roster"><i>今天的名冊</i>${roster.map(([c,n])=>`<span>${htmlText(c)}：<b>${n} 號</b></span>`).join("")}</div>`,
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
        rule:"認招牌：從右往左，正式城名都要對上。左邊可以多一個分館名。",
        count:2,reducedCount:1,reduceAt:3,hintAt:2,
        submitLabel:"交給地圖冊看",
        items(){
          return [["白塔城","王都","黑鴉鎮","白塔堡"],["金獅港","南境","黑岩鎮","金獅灣"],["銀月村","北嶺","灰狼寨","銀月莊"]].map(([city,region,crook,twin])=>{
            const branch=bossShuffle(["分館","驛站","公告處"])[0];
            return {id:"sg-"+city,group:city,shuffle:true,ans:0,
              prompt:`名冊認定的正式城名是『${city}．${region}』。下面哪一塊招牌真的屬於它？`,
              options:[`${branch}．${city}．${region}`,`${city}．${region}．${crook}`,`${branch}．${twin}．${region}`],
              why:`從最右邊開始，逐段對照名冊。『${region}』和『${city}』兩段都對，才是我們要找的地方。`};
          });
        }
      }],
    boss:{
      pose:"grimoire",tex:"enemy-grimoire",height:220,fly:true,onPlinth:false,idleFloat:35,restY:329,restBob:6,
      body:{w:122,h:180,oy:4},
      eye:{dx:-22,dy:-18,color:0xc8b6ff,scale:.9},
      hp:{builder:2400,mechanic:1980,appraiser:960},
      soft:{mechanic:.8,appraiser:.65},
      weaken:.15,weakest:.55,left:1400,right:2040,
      gap:[850,550],roar:800,mercy:300,heart:40,
      moves:["inkPillars","pageBoomerang","strike","pageRush"],
      guaranteedMove:"pageRush",
      moveParams:{
        strike:{wind:[640,560],again:[480,420],walk:[340,400],near:260,chase:1100,stop:120,step:50,reach:190,high:74,hits:[2,3],dmg:13,open:[1050,950],text:"書頁大口！要咬人了",pitch:.85,colors:[0xe2fbff,0x8f74f5,0x6b4bd6]},
        inkPillars:{wind:[900,850],half:50,spacing:280,rounds:[1,2],roundGap:750,burstMs:260,dmg:16,open:[1200,1100]},
        pageBoomerang:{wind:[800,750],dist:560,speed:500,pauseMs:250,high:42,dmg:16,open:[1250,1100]},
        pageRush:{wind:[950,850],speed:[780,920],high:72,dmg:18,open:[2100,1900],run:200}}},
    result:{
      core:"DNS 把網域名稱換成 IP 位址；辨認網站，要把網域從右往左逐段和官方的對。",
      life:[{t:"開學校網站",d:"DNS 用校網名稱查 IP 位址"},{t:"認校務系統連結",d:"從右往左比對官方網域每一段"}],
      heading:"剛才學到的其實就是——DNS 與網址",
      rows:[
        {kind:"self",icon:"self",title:"名冊＝DNS",sub:"名字換成號碼",castle:"城名名冊、驛馬路標",life:"用網域名稱查出 IP 位址，就像通訊錄把同學名字換成電話號碼",mem:"網址是地址，DNS 是通訊錄。"},
        {kind:"far",icon:"far",title:"地址三段＝網址結構",sub:"城 → 房間 → 要找什麼",castle:"地址信封樣本、冒牌招牌",life:"網域（哪座城）、路徑（哪個房間）、查詢參數（要找什麼）",mem:"先找出 https:// 後、下一個 / 前的網站名稱，再和已知的官方網域完整比對。"}],
      html:`<p class="q-url">
        <span class="u-proto">https://</span><span class="u-host">library.example.org</span><span class="u-path">/books</span><span class="u-query">?q=map</span>
      </p>
      <p class="q-url-note"><b>https://</b> 是約好的溝通方式（協定）；<code>school.example.org.fake.example/login</code> 真正的主人是 <b>fake.example</b>。</p>`},
    review:[
      {q:"輸入學校網站的名字，手機怎麼知道要連到哪裡？",options:["用名字查出對方的位置號碼","把名字直接當成路線走過去"],why:"名字是給人記的；手機要先用名字查出位置號碼，才找得到。"},
      {q:"收到一個「中獎」連結，先做哪一件事？",options:["從右往左，整個網站名字都和官方的對一次","開頭看起來像官方的就點進去"],why:"開頭誰都能寫得很像；要從右往左把整個名字對完。"}]
  }
};

/* v73 分揀室（pro-04）——四色印章 */
QUEST_ROOMS["pro-04"]={
  id:"pro-04",
  name:"分揀室",
  barTitle:"骨頭總管",
  cluePrefix:"分揀室・",
  art:"assets/hd73/",
  bg:"sort",ledge:"iron",
  width:2330,gate:1160,startX:170,exit:90,keeper:285,bossX:1745,plinth:0,
  platforms:[{x1:590,x2:750,top:QG-115},{x1:980,x2:1140,top:QG-115},{x1:1230,x2:1400,top:QG-115},{x1:2090,x2:2260,top:QG-115}],
  candles:[2180,1320],braziers:[],brazierY:176,
  props:[
    {id:"sort-green",file:"assets/hd82/sort-green.webp",name:"綠印台",fx:"stamp-green",x:470,base:QG+4,h:176,fallbackTint:0x5ec98a,glowColor:0x5ec98a,startTint:0xa9abc4,litGlow:{color:0x5ec98a,scale:3.4,yRatio:.7},say:"「你要的公告找到了，隨信附上。」蓋綠印，一切順利。",note:"綠印（收到了）：東西找到了、隨信附上，一切順利。"},
    {id:"sort-blue",file:"assets/hd82/sort-blue.webp",name:"藍印台",fx:"stamp-blue",x:670,base:QG-113,h:172,fallbackTint:0x7fc4ff,glowColor:0x7fc4ff,startTint:0xa9abc4,litGlow:{color:0x7fc4ff,scale:3.4,yRatio:.7},say:"「我們搬家了，新地址寫在背面。」蓋藍印，照新地址再送一次。",note:"藍印（改送）：對方搬家或換新門牌，要照新地址再送一次。"},
    {id:"sort-yellow",file:"assets/hd82/sort-yellow.webp",name:"黃印台",fx:"stamp-yellow",x:865,base:QG+4,h:176,fallbackTint:0xf3d27a,glowColor:0xf3d27a,startTint:0xa9abc4,litGlow:{color:0xf3d27a,scale:3.4,yRatio:.7},say:"黃印代表目的地找不到，或你目前沒有通行資格。先核對地址和通行證。",note:"黃印（查地址或資格）：查無此房、寫錯地址或少附通行證，先檢查我方寫的信。"},
    {id:"sort-red",file:"assets/hd82/sort-red.webp",name:"紅印台",fx:"stamp-red",x:1060,base:QG-113,h:172,fallbackTint:0xf27485,glowColor:0xf27485,startTint:0xa9abc4,litGlow:{color:0xf27485,scale:3.4,yRatio:.7},say:"「信收到了，可是我們的機器壞了。」蓋紅印，是對方那邊出狀況，不是你寫錯。",note:"紅印（等修復）：信已收到，但對方機器或設備出狀況，等修好再試。"}],
  scene:{
    keeper:{file:"sort-npc",h:176,face:"sort-face",glowColor:0xd9b14a},
    bossFace:"sort-foe-face",
    center:{key:"sort-gate",file:"sort-gate",h:420,tint:0x9c8cb8,litTint:0xffe4b8,glowColor:0xffd98a,glowY:170,glowScale:8.8}},
  talk:{
    exit:"返回長廊",
    keeper:"分揀長",
    statue:"骨頭總管",boss:"骨頭總管",
    hello:["回信堆成山啦！每一封都蓋了印章，可是新來的分信員看不懂顏色。","看懂印章，就知道下一步該做什麼：收下、改地址、重寫，還是等一等。","沿路有四個印泥台，看完再去找骨頭總管，它把印章全搶走了！"],
    left:n=>"還差 "+n+" 座印泥台沒看呢，往右走，高台上的也別漏掉！",
    done:"就像去圖書館借書：書號寫錯，是你要改；借書機壞了，就得等館員修。記得喔，收到回信才看得到印章；連回信都沒有，就什麼章也看不到。",
    hint:"口訣：東西附上了→綠印；搬到新地方→藍印；查無此房、寫錯地址或少帶證件→黃印；信收到了但對方設備故障→紅印。隨時可點「看線索」對照！",
    early:"四座印泥台還沒看完吧？先認得四種顏色再來！",
    ask:"印章歸我管！想拿回去？先說說這些信該蓋什麼！",
    rule:"逐封選出適合的印章",
    pass:"蓋得還真準……那就換我來蓋你！",
    roar:"總管舉起大印了！",
    lost:"不敵骨頭總管…已通過的考驗會保留，這次守衛的體力變弱了，再來一次！",
    help:"分揀長會在途中拋進愛心幫你！",
    winTitle:"分揀室點亮！總管已退讓",
    replayTitle:"再次擊敗骨頭總管！",
    tipStart:t=>"往右走，靠近分揀長，看到「！」就"+t+"。",
    tipLeft:(n,t)=>"沿路還有 "+n+" 座印泥台沒看：看到「！」就"+t+"，或揮武器敲一下。",
    tipPass:"考驗已通過，往前迎戰骨頭總管！",
    tipAsk:"四座印泥台都看過了，往前找骨頭總管。",
    goalFight:"目標：迎戰骨頭總管",
    goalLook:(done,total)=>"目標：查看四座印泥台（"+done+"/"+total+"）",
    goalAsk:"目標：接受骨頭總管的考驗",
    goalWon:"分揀室點亮！",
    goalBattle:"目標：擊敗骨頭總管"},
  quiz:[{
    type:"sort",layout:"step",noItemImg:true,
    rule:"讀讀這封回信，選出該蓋哪一色印章（不懂可點「看線索」）",
    count:4,reducedCount:2,minCategories:3,reduceAt:3,hintAt:1,
    submitLabel:"請總管判定",
    options:[
      {key:0,label:"收到了",sub:"綠印・順利拿到",icon:"check",tone:"green"},
      {key:1,label:"改送",sub:"藍印・搬家換址",icon:"arrow",tone:"blue"},
      {key:2,label:"查地址或資格",sub:"黃印・寫錯／少證",icon:"search",tone:"yellow"},
      {key:3,label:"等修復",sub:"紅印・對方故障",icon:"gear",tone:"red"}],
    items:[
      {id:"g1",name:"回信說：你要的菜單在這裡，已放進信封，請查收。",ans:0,why:"信裡寫了「已放進信封，請查收」，東西順利拿到了，要蓋綠印。"},
      {id:"g2",name:"回信說：公告抄好了，跟著這封信一起交給你。",ans:0,why:"信裡寫了「一起交給你」，代表一切順利、東西隨信附上，要蓋綠印。"},
      {id:"g3",name:"回信說：地窖的鑰匙找到了，已經附在信封裡。",ans:0,why:"信裡寫了「找到了，已經附在信封裡」，東西拿到了，要蓋綠印。"},
      {id:"b1",name:"回信說：麵包坊搬到南街了，以後請改送南街。",ans:1,why:"信裡寫了「搬到南街」「改送」，代表對方搬家了、要照新地址再送，蓋藍印。"},
      {id:"b2",name:"回信說：這間房換了新門牌，新號碼寫在背面。",ans:1,why:"信裡寫了「換了新門牌」，代表換了位置、要照新地址再送，蓋藍印。"},
      {id:"b3",name:"回信說：信箱移到鐘樓旁了，請照新位置再送一次。",ans:1,why:"信裡寫了「移到鐘樓旁」「再送一次」，代表搬家轉送，蓋藍印。"},
      {id:"y1",name:"回信說：查無此房，請核對你是不是寫錯字。",ans:2,why:"信裡寫了「查無此房」「寫錯字」，要先檢查自己寄出的信，蓋黃印。"},
      {id:"y2",name:"回信說：這間房要通行證，可是你的信裡沒有附。",ans:2,why:"信裡寫了「沒有附」通行證，是我方少帶證件，要先檢查自己，蓋黃印。"},
      {id:"y3",name:"回信說：你要找的北塔三樓不存在，北塔只有兩樓。",ans:2,why:"你寫的目的地根本不存在，要先核對地址，蓋黃印。"},
      {id:"r1",name:"回信說：信收到了，可是我們的印刷機卡住，印不出來。",ans:3,why:"信裡寫了「印刷機卡住」，是對方的機器壞了，不是你寫錯，蓋紅印。"},
      {id:"r2",name:"回信說：信收到了，但處理時館裡的機器跟墨水櫃倒了，正在收拾沒辦法給。",ans:3,why:"信裡寫了「機器跟墨水櫃倒了」，是對方那邊出狀況，蓋紅印。"},
      {id:"r3",name:"回信說：信收到了，但我們的查帳機器燒壞了，正在搶修，暫時查不出來。",ans:3,why:"信裡寫了「查帳機器燒壞了」「正在搶修」，是對方內部壞掉，蓋紅印。"}],
    wrongTitle:()=>"這封信蓋錯印章了"}],
  boss:{
    pose:"skeleton",tex:"skeleton",height:230,fly:false,onPlinth:false,
    body:{w:102,h:198,oy:6},
    hp:{builder:2600,mechanic:2145,appraiser:1040},
    soft:{mechanic:.8,appraiser:.72},
    weaken:.15,weakest:.55,left:1340,right:2120,
    gap:[900,600],roar:800,mercy:300,heart:40,
    moves:["stampDrop","boneThrow","strike","swordDash"],
    guaranteedMove:"swordDash",
    moveParams:{
      strike:{wind:[600,520],again:[430,380],walk:[260,320],near:300,chase:1200,stop:130,step:54,reach:215,high:74,hits:[2,3],dmg:14,open:[1050,950],text:"提劍逼近！",pitch:.9,colors:[0xffffff,0xd8dcea,0xffd98a]},
      stampDrop:{wind:[1100,1000],lock:400,fall:150,hold:600,reGap:750,count:[1,2],half:72,dmg:16,open:[1300,1150]},
      boneThrow:{wind:[900,820],highY:QG-190,lowH:44,gap:550,speed:[430,490],dmg:14,open:[1200,1050]},
      swordDash:{wind:[900,820],stopDist:160,speed:[740,840],raise:550,reach:210,high:68,dmg:19,open:[2200,2000]}}},
  result:{
    core:"網站的回應有狀態碼，告訴你這次處理的結果。",
    cards:[
      {kind:"green",icon:"check",title:"200 成功",sub:"網頁順利打開"},
      {kind:"blue",icon:"arrow",title:"301 永久轉址",sub:"自動轉到新網址"},
      {kind:"yellow",icon:"search",title:"404 找不到頁面",sub:"先核對網址"},
      {kind:"red",icon:"gear",title:"500 伺服器內部錯誤",sub:"網站那邊出問題"}],
    heading:"剛才學到的其實就是——HTTP 狀態碼",
    rows:[
      {kind:"green",icon:"check",title:"綠印＝2 開頭（200 成功）",sub:"一切順利",castle:"菜單、公告、地窖鑰匙隨信附上",life:"網頁順利打開、搜尋成功出現結果",mem:"2 開頭：成功！"},
      {kind:"blue",icon:"arrow",title:"藍印＝301 永久轉址",sub:"改送新地址",castle:"麵包坊搬南街、換新門牌",life:"網站搬到新網址，自動轉過去",mem:"這關的 301 表示永久搬家。"},
      {kind:"yellow",icon:"search",title:"黃印＝4 開頭（403／404）",sub:"核對地址和通行資格",castle:"查無此房、沒附通行證、寫錯地名",life:"403 不允許存取、404 找不到",mem:"4 開頭：先核對地址和通行證。"},
      {kind:"red",icon:"gear",title:"紅印＝5 開頭（500 伺服器內部錯誤）",sub:"對方那邊出狀況",castle:"印刷機卡住、墨水櫃倒、帳本燒壞",life:"網站當機或搶修中，稍後再試",mem:"5 開頭：對方的事！"}],
    html:'<p>完全沒有回信就看不到號碼，多半是斷線或對方整個停擺。</p><p><b>記住這關的號碼：</b>200 成功，301 永久搬家，403 拒絕存取，404 找不到，500 網站內部出錯。</p>'},
  review:[
    {q:"點開連結，畫面說「找不到這個頁面」。先做什麼比較好？",options:["看看連結有沒有打錯或過期","一直重開手機，頁面就會出現"],why:"找不到代表那個地方沒有東西，先核對自己點的連結。"},
    {q:"畫面寫「我們這邊出了問題，請稍後再試」。是誰的狀況？",options:["網站那邊","我打錯字了"],why:"對方說是他們那邊出問題，等修好再試就行。"}]
};

/* v73 回信室（pro-05）——成對的符文（真實狀態機推算石板結果，絕非寫死圖片） */
function questRenderRuneSlab(tokens,expect){
  let big=0,para=0,extraClose=0,nestedInBig=0,mismatched=0,titleBig=0,loose=0;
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
    if(tok.role==="title"){if(big>0)titleBig++}
    else if(big>0||para===0)loose++; /* 說明要待在【段】裡，不能跟標題一樣大 */
    const cls=["q-slab-txt"];
    if(big>0)cls.push("is-big");
    if(para>0)cls.push("is-para");
    parts.push(`<span class="${cls.join(" ")}">${htmlText(tok.v)}</span>`);
  }
  const cracked=big>0;
  const ok=!cracked&&para===0&&!extraClose&&!nestedInBig&&!mismatched&&!loose&&(expect?.titleMustBig?titleBig>0:true);
  let note="";
  if(cracked)note='<p class="q-slab-note">少了收尾的【／大】，後面的字一路變大，把石板撐裂了！</p>';
  else if(para>0)note='<p class="q-slab-note">少了收尾的【／段】，說明還沒收好。</p>';
  else if(expect?.titleMustBig&&titleBig===0)note='<p class="q-slab-note">標題沒被【大】包起來，沒有變大！</p>';
  else if(loose)note='<p class="q-slab-note">說明沒有好好包在【段】裡！</p>';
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
  bg:"reply",ledge:"stone",ledgeTint:0xa9bdf0,backlight:0xffc890,
  width:2330,gate:1160,startX:170,exit:90,keeper:285,bossX:1745,plinth:0,
  platforms:[{x1:590,x2:750,top:QG-115},{x1:980,x2:1140,top:QG-115},{x1:1230,x2:1400,top:QG-115},{x1:2090,x2:2260,top:QG-115}],
  candles:[2180,1320],braziers:[],brazierY:176,
  props:[
    {id:"reply-letter",glyphs:[{t:"【大】",u:.5,v:.73,s:12,c:"#a3142a"},{t:"今晚",u:.5,v:.65,s:12,c:"#3a2412"},{t:"開城門",u:.5,v:.57,s:12,c:"#3a2412"},{t:"【／大】",u:.49,v:.48,s:10,c:"#a3142a"}],file:"reply-letter",name:"符文信",fx:"rune-letter",x:470,base:QG+4,h:174,fallbackTint:0xf3d27a,glowColor:0xffe08a,say:"信上寫著：【大】今晚開城門【／大】。沒有畫，只有字和符文。",note:"符文信：送來的是文字加符文"},
    {id:"reply-quill",file:"reply-quill",name:"會畫畫的羽毛筆",fx:"rune-quill",x:670,base:QG-113,h:170,fallbackTint:0xbfd8ff,glowColor:0xbfd8ff,say:"這支羽毛筆會照著符文排版。有人抹掉了幾個收尾符文，標題和內文混在一起了。",note:"羽毛筆：照著符文畫出來"},
    {id:"reply-slab",glyphs:[{t:"【大】",u:.5,v:.79,s:13,c:"#ffb0ba"},{t:"公",u:.5,v:.62,s:30,c:"#d6efff"},{t:"告",u:.5,v:.33,s:54,c:"#ffffff"}],file:"reply-slab",name:"撐爆的石板",fx:"rune-slab",x:865,base:QG+4,h:174,fallbackTint:0xff9ca8,glowColor:0xff9ca8,say:"這塊石板少了收尾的【／大】，後面的字全跟著變大，把石板撐裂了！",note:"破石板：少了收尾就停不下來"},
    {id:"reply-rubbing",glyphs:[{t:"【大】",u:.25,v:.57,s:11,c:"#a3142a"},{t:"【／大】",u:.25,v:.46,s:9,c:"#a3142a"},{t:"【段】",u:.74,v:.55,s:11,c:"#1d4f91"},{t:"【／段】",u:.74,v:.44,s:9,c:"#1d4f91"}],file:"reply-rubbing",name:"兩種符文的拓本",fx:"rune-rubbing",x:1060,base:QG-113,h:168,fallbackTint:0x9bf0b8,glowColor:0x9bf0b8,say:"【大】用來寫標題，【段】用來寫說明，收尾都要多一條斜線。",note:"拓本：收尾的符文多一條斜線"}],
  scene:{
    keeper:{file:"reply-npc",h:174,face:"reply-face",glowColor:0xf3d27a},
    bossFace:"reply-foe-face",
    center:{key:"reply-gate",file:"reply-gate",h:424,tint:0x8e92b8,litTint:0xffeac2,glowColor:0xffd98a,glowY:170,glowScale:8.8}},
  talk:{
    exit:"返回長廊",
    keeper:"抄寫師",
    statue:"墨影",boss:"墨影",
    hello:["回信終於送到了！可是信上沒有圖畫，只有字和奇怪的符文。","會畫畫的羽毛筆看得懂符文，可是最近寫到一半就失控，把公告石板都撐爆了。","看看這四樣東西，找出哪裡少了一筆，再去制伏墨影！"],
    left:n=>"還差 "+n+" 樣東西沒看呢，沿路往右走，高台上的也別漏掉！",
    done:"就像寫作文用引號：開了上引號，就要記得收下引號，不然沒人知道那句話說到哪裡。",
    hint:"記得三件事：標題用【大】，說明用【段】；開了哪一個，收尾就要多一條斜線把它關起來！",
    early:"四樣東西還沒看完吧？先弄懂符文怎麼配對再來！",
    ask:"我把標題和內文混在一起了。你能恢復原來的公告嗎？",
    rule:"補好公告石板的符文（一次一格，送出後才畫石板）",
    pass:"成對了……我不甘心！",
    roar:"墨影的筆尖湧出黑墨！",
    lost:"不敵墨影…已通過的考驗會保留，這次守衛的體力變弱了，再來一次！",
    help:"抄寫師會在途中拋進愛心幫你！",
    winTitle:"回信室點亮！墨影已退散",
    replayTitle:"再次擊敗墨影！",
    tipStart:t=>"往右走，靠近抄寫師，看到「！」就"+t+"。",
    tipLeft:(n,t)=>"沿路還有 "+n+" 樣東西沒看：看到「！」就"+t+"，或揮武器敲一下。",
    tipPass:"考驗已通過，往前迎戰墨影！",
    tipAsk:"四樣都看過了，往前找墨影。",
    goalFight:"目標：迎戰墨影",
    goalLook:(done,total)=>"目標：查看四樣東西（"+done+"/"+total+"）",
    goalAsk:"目標：接受墨影的考驗",
    goalWon:"回信室點亮！",
    goalBattle:"目標：擊敗墨影"},
  quiz:[{
    type:"fill",layout:"step",previewMode:"submit",shuffleRows:true,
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
    file:"reply-foe",pose:"ink",tex:"enemy-grimoire",height:230,fly:false,onPlinth:false,
    body:{w:110,h:192,oy:8},
    hp:{builder:2800,mechanic:2310,appraiser:1120},
    soft:{mechanic:.8,appraiser:.65},
    weaken:.15,weakest:.55,left:1340,right:2120,
    gap:[920,640],roar:800,mercy:300,heart:40,
    moves:["quillRain","inkWave","strike","rogueRune"],
    guaranteedMove:"rogueRune",
    moveParams:{
      strike:{wind:[620,540],again:[450,390],walk:[330,390],near:260,chase:1100,stop:135,step:50,reach:225,high:74,hits:[2,3],dmg:14,open:[1050,950],text:"滑過來了！小心筆槍",pitch:1.05,tints:[0xffffff,0xe8d0ff,0xff9ad8],colors:[0xe6f6ff,0x7fc4ff,0x3a58c8]},
      quillRain:{wind:[750,700],count:3,stagger:350,warn:750,hold:420,half:44,dmg:17,open:[1200,1050]},
      inkWave:{wind:[900,820],high:56,speed:300,count:[1,2],reGap:850,dmg:18,open:[1250,1100]},
      rogueRune:{wind:[2000,1700],safeHalf:120,burst:220,dmg:23,open:[2200,2000]}}},
  result:{
    core:"HTML 標記文字的結構，瀏覽器照著它呈現頁面。",
    life:[{t:"公告標題",d:"用標題的記號前後包起來"},{t:"公告內文",d:"用段落的記號前後包起來"}],
    heading:"剛才學到的其實就是——HTML 標籤",
    rows:[
      {kind:"self",icon:"check",title:"【大】…【／大】＝<h1>…</h1> 大標題",sub:"標題開頭與收尾",castle:"公告最上面要寫得又大又醒目的那一行",life:"網頁的主標題（<h1>…</h1>），結尾有斜線 </h1>",mem:"這關用【大】和【／大】圈出標題。"},
      {kind:"far",icon:"arrow",title:"【段】…【／段】＝<p>…</p> 段落",sub:"說明文字成對包起來",castle:"標題下面的說明句，結尾寫【／段】",life:"網頁裡的段落文字（<p>…</p>），可以用 </p> 收尾",mem:"這關用【段】和【／段】圈出說明。"}],
    html:'<p>&lt;h1&gt; 標記主標題，&lt;p&gt; 標記段落。瀏覽器依結構與樣式呈現內容，成對書寫是好習慣。</p><p>會畫畫的羽毛筆＝<b>瀏覽器</b>；符文信＝伺服器送回的 <b>HTML</b>。</p>'},
  review:[
    {q:"寫公告時，怎麼讓機器知道哪一行是標題？",options:["用標題的記號把那一行前後包起來","把那一行放在最上面就好"],why:"機器看的是記號，不是位置；要前後包起來才算標題。"},
    {q:"這關的【大】符文忘了收尾，石板會怎樣？",options:["後面的說明也會變成大字","石板會自己在標題後換回一般字"],why:"本關石板依【／大】結束大字；少了它，後面的說明也會變大。"}]
};

function questRoomData(id){if(id==="rest")return typeof REST_ROOM==="undefined"?null:REST_ROOM;return id&&Object.hasOwn(QUEST_ROOMS,id)?QUEST_ROOMS[id]:null}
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
  if(r.id==="rest")return REST_TEX;
  const m={},put=(k,f)=>{if(f)m["quest-"+k]=questImg(r,f)};
  put("keeper",r.scene?.keeper?.file);
  for(const p of r.props||[]){put(p.id,p.file||p.id);if(p.extra)put(p.extra.key,p.extra.file)}
  if(r.scene?.center)put(r.scene.center.key,r.scene.center.file);
  if(r.scene?.plinth)put(r.scene.plinth.key,r.scene.plinth.file);
  if(r.scene?.braziers)put(r.scene.braziers.key,r.scene.braziers.file);
  if(r.boss?.file)put("boss",r.boss.file);
  if(r.bg)put("bg-"+r.bg,"assets/hd82/bg-"+r.bg+".webp");
  if(r.ledge)put("ledge-"+r.ledge,"assets/hd82/ledge-"+r.ledge+".webp");
  if(r.boss?.moves?.includes("stampDrop"))put("stamp-press","assets/hd82/stamp-press.webp");
  return m;
}
