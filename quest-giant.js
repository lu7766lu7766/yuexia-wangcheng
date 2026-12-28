"use strict";
/* 第 1 章「石巨人之廳」守衛房（giant-9）的題目與結算資料。要比 game.js 早載入：存檔檢查認得這一關。
   守衛是無頭石衛：招式與數值在 quest-foes.js 的 ch1GuardBoss("headless")（要先載入）。 */
(function(){
  if(typeof QUEST_ROOMS==="undefined")return;
  const base=QUEST_ROOMS["pro-01"];
  const PARTS=["冠與眼","核心","足紋"];
  const piece=(id,prompt,ans,why)=>({id,prompt,options:PARTS,ans,why});
  QUEST_ROOMS["ch1-giant"]={
    id:"ch1-giant",
    name:"石巨人之廳",
    barTitle:"無頭石衛",
    cluePrefix:"石巨人之廳・",
    art:"assets/hd72/",
    bg:"gate",ledge:"stone",
    width:2330,gate:1160,startX:170,exit:90,keeper:285,bossX:1745,plinth:0,
    platforms:[],candles:[2180,1320],braziers:[],brazierY:176,props:[],
    scene:{keeper:base.scene.keeper,bossFace:"assets/hd90/chars/guard-headless-head.webp",center:null,plinth:null,braziers:null},
    talk:{...base.talk,
      exit:"回到起身廳",
      keeper:"工頭",
      statue:"無頭石衛",boss:"無頭石衛",
      early:"先看完這一廳的巨人再來。",
      ask:"我沒有頭，也要守著這裡。石像裡每一塊，你放對地方了嗎？",
      rule:"看清楚每件事是哪一塊石頭在做",
      pass:"你分得清楚。那就贏過我的手腳！",
      roar:"無頭石衛掄起石臂！",
      lost:"被無頭石衛打退了…考驗已經通過，牠這次沒那麼硬了，再來一次！",
      help:"牠動作一慢，就有愛心掉出來。",
      hint:"看清楚每件事是哪一塊石頭在做。",
      retry:"先回去想一想",
      winTitle:"石巨人之廳點亮！",
      replayTitle:"再次擊敗無頭石衛！",
      tipWon:"無頭石衛已經退下。往回走，回到起身廳。",
      tipPass:"考驗已通過，走向右邊的無頭石衛迎戰！",
      tipAsk:"走向右邊的無頭石衛，看牠要考什麼。",
      goalFight:"目標：迎戰無頭石衛",
      goalAsk:"目標：接受無頭石衛的考驗",
      goalWon:"石巨人之廳點亮！",
      goalBattle:"目標：擊敗無頭石衛"},
    quiz:[
      {type:"pick",rule:"這件事該由哪一塊石頭負責？",count:3,reducedCount:2,reduceAt:3,hintAt:2,
        submitLabel:"交給無頭石衛看",
        items:[
          piece("name","大門上要掛一塊牌子，讓人一眼看到「這裡是什麼地方」。掛哪一塊？",0,"頭是冠與眼：最上面、最先被看到的那一塊，負責說「這是什麼」。"),
          piece("main","整趟路最要緊的東西，要放在正中央。放哪一塊？",1,"身是核心：最重要的內容放中間，牠的力量也從這裡來。"),
          piece("end","走到最下面，想知道「誰蓋的、去哪找下一間」。看哪一塊？",2,"腳是足紋：收尾、指路的東西放在最下面。"),
          piece("core","一座巨人只能有一顆心。哪一塊只能有一塊？",1,"核心只有一塊，主要內容也只有一處。"),
          piece("top","要替整座巨人取個一看就懂的名字，寫在哪？",0,"名字寫在最上面，一眼就知道這是誰。"),
          piece("foot","看完想聯絡蓋它的人，該翻到哪一塊？",2,"聯絡方式放在最下面收尾的那一塊。")]},
      {type:"pick",rule:"這一格該不該讓它通過？",count:2,reducedCount:1,reduceAt:3,hintAt:2,
        submitLabel:"交給無頭石衛看",
        items:[
          {id:"gold",prompt:"金框的槽一直空著就拉桿，巨人應該怎麼辦？",options:["照樣站起來","不肯站，金框亮起來"],ans:1,why:"金框代表一定要裝：少了它，整座不能啟動。"},
          {id:"plain",prompt:"沒有金框的槽空著，其他都裝好了，拉桿會怎樣？",options:["可以站起來","一定不行"],ans:0,why:"沒有金框的可以不裝。"},
          {id:"first",prompt:"同時有兩個地方不對，牠先指哪一個？",options:["隨便挑一個","排在最前面的那一個"],ans:1,why:"從最前面那個錯處改起，改好再看下一個。"},
          {id:"keep",prompt:"拉桿失敗後，已經裝對的石頭會怎樣？",options:["留在原位","全部彈掉重來"],ans:0,why:"裝對的會保留，只要改錯的那一個。"}]}],
    boss:ch1GuardBoss("headless"),
    result:{
      core:"每一塊放在該放的地方、用對名字，別人（和機器）一看就懂它是什麼。",
      life:[{t:"課本",d:"標題在最上面，課文在中間，頁尾寫頁碼"},{t:"報名單",d:"有星號的格子一定要填，沒填送不出去"}],
      heading:"剛才學到的其實就是——語意與表單",
      rows:[
        {kind:"self",icon:"self",title:"放對位置＝語意",sub:"看位置和名字就知道用途",castle:"冠與眼、核心、足紋",life:"頁首 header、主要內容 main（一頁只有一個）、頁尾 footer",mem:"用對的部位裝對的東西，別人才看得懂。"},
        {kind:"far",icon:"far",title:"填槽＝表單",sub:"哪格必填、錯在哪",castle:"名字石、金框槽、亮起第一個錯處",life:"欄位標籤 label、必填欄位 required、送出時提示第一個有問題的欄位",mem:"必填的沒填就送不出去；先改第一個錯。"}],
      html:`<p class="q-url-note">口訣：<b>位置說明用途，名字說明內容。</b></p>`}
  };
})();
