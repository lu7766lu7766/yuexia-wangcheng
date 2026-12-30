"use strict";
/* 第 1 章「石巨人之廳」守衛房（giant-9）的題目與結算資料。要比 game.js 早載入：存檔檢查認得這一關。
   守衛是無頭石衛：招式與數值在 quest-foes.js 的 ch1GuardBoss("headless")（要先載入）。 */
(function(){
  if(typeof QUEST_ROOMS==="undefined")return;
  const base=QUEST_ROOMS["pro-01"];
  const gDemo=(label,code,body)=>({label,code,html:typeof Ch1Board!=="undefined"?Ch1Board.demoHtml(label,body):body});
  const gEsc=s=>typeof Ch1Board!=="undefined"&&Ch1Board.esc?Ch1Board.esc(s):String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const guessNote=(c,it)=>`<p class="note err">你猜的是「${gEsc(it.options[c])}」，跟實際結果不同。</p>`;
  const qItem=(id,group,kind,prompt,options,why,demo)=>({id,group,kind,prompt,options,ans:0,why,shuffle:true,demo});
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
      ask:"我沒有頭，也要守著這裡。石像上的標籤和表單，你放對了嗎？",
      rule:"看清楚每一個 HTML 語意地標與表單規則",
      pass:"你分得清楚。那就贏過我的手腳！",
      roar:"無頭石衛掄起石臂！",
      lost:"被無頭石衛打退了…考驗已經通過，牠這次沒那麼硬了，再來一次！",
      help:"牠動作一慢，就有愛心掉出來。",
      hint:"沒有另外設定樣式時照寫的順序出現；required 只擋沒填，型別交給 type。",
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
      {type:"pick",keepCorrect:true,rule:"語意地標（header / main / footer / nav）：選出正確答案",count:2,reducedCount:1,reduceAt:3,hintAt:2,
        submitLabel:"交給無頭石衛看",
        items:[
          qItem("ord1","order","code","沒有另外設定樣式時，<footer>工務所</footer><header>入城指南</header><main>走正門</main> 會怎麼顯示？",
            ["照寫的順序由上到下出現","自動把 <header> 搬到最上面","整頁變白無法顯示"],
            "沒有另外設定樣式時，寫在前面的先出現；標籤名字不會自動排位置。",
            (c,it)=>gDemo("原碼實際順序（無額外樣式）","<footer>工務所</footer>\n<header>入城指南</header>\n<main>走正門</main>","<footer class=\"err\">工務所（寫在最前面）</footer><header>入城指南</header><main>走正門</main>"+guessNote(c,it)+"<p class=\"note\">標籤名不會自動搬家，畫面不會變白。</p>")),
          qItem("ord2","order","view","網頁畫面最上面是「頁尾」，下面才是「頁首」與「主要內容」（無額外樣式），代表原碼怎麼寫？",
            ["<footer> 寫在 <header> 前面","一定用了錯誤的 <nav>","必須刪掉 <main>"],
            "無額外樣式時，瀏覽器只照原始碼先後順序排版。",
            c=>c===1?gDemo("你猜的錯誤 <nav>","<nav><a>頁首</a></nav>\n<header>頁首</header>","<nav><a href=\"#top\" class=\"on\">頁首</a></nav><header>頁首</header><p class=\"note err\">nav 只是導覽列，不會把 footer 推到 header 上面。</p>")
              :gDemo("你猜的刪掉 <main>","<header>頁首</header>\n<footer>頁尾</footer>","<header>頁首</header><footer>頁尾</footer><p class=\"note err\">刪掉 main 後，只要 header 寫在前面仍在上面。</p>")),
          qItem("lm1","landmark","code","加上 <header>、<main>、<footer> 後，對使用讀螢幕的人有什麼幫助？",
            ["可以直接跳到這些地標區，不必慢慢找","沒有這些標籤網頁就完全唸不出來","會自動幫文章翻譯"],
            "沒有這些標籤還是能靠標題等方式找，只是比較慢；地標讓人直接跳區。",
            (c,it)=>gDemo("地標跳轉實際效果","<header>…</header><main>…</main><footer>…</footer>","<header class=\"lit\">header 地標 ✓</header><main class=\"lit\">main 地標 ✓</main><footer class=\"lit\">footer 地標 ✓</footer>"+guessNote(c,it)+"<p class=\"note\">沒有地標仍唸得出來（只是較慢），也不會翻譯。</p>")),
          qItem("lm2","landmark","bug","報路鳥飛過素石 <div>，只停在刻有 footer、main、header 的石頭上。這比喻什麼？",
            ["<div> 不是地標，讀螢幕沒辦法直接跳過去","<div> 裡面的字完全不會顯示","網頁不能有超過一個 <div>"],
            "<div> 的文字仍讀得到，只是不能當作語意地標直接跳轉。",
            (c,it)=>gDemo("div vs 語意地標實際結果","<div>素石</div><footer>足紋</footer>","<div class=\"skip err\">素石（無地標・飛過，但字讀得到）</div><footer class=\"lit\">足紋（地標・可跳）</footer>"+guessNote(c,it)+"<p class=\"note\">div 文字仍會顯示，一頁也能有多個 div。</p>")),
          qItem("nv1","nav","view","閘門頁與升空頁頂部共用的頁籤列，該用哪個標籤包起來？",
            ["<nav>","<footer>","<input>"],
            "<nav> 標示導覽連結區，工具袋只是干擾件，不是標籤。",
            c=>c===1?gDemo("你選的 <footer> 實際結果","<footer><a href=\"gate.html\">閘門頁</a> <a href=\"lift.html\">升空頁</a></footer>","<footer class=\"err\"><a href=\"#gate\">閘門頁</a> <a href=\"#lift\">升空頁</a></footer><p class=\"note\">這是頁尾地標，不是共用導覽列。</p>")
              :gDemo("你選的 <input> 實際結果","<input value=\"閘門頁 升空頁\">","<input class=\"err\" readonly value=\"閘門頁 升空頁\"><p class=\"note\">變成輸入框，不是頁籤導覽列。</p>")),
          qItem("nv2","nav","code","看到 <nav><a href=\"gate.html\">閘門頁</a><a href=\"lift.html\">升空頁</a></nav>，代表什麼？",
            ["兩頁共用的導覽連結區","必須填寫數字的表單欄位","頁尾版權聲明"],
            "<nav> 用來包住導覽連結，方便人切換頁面。",
            (c,it)=>gDemo("<nav> 實際結果","<nav><a href=\"gate.html\">閘門頁</a> <a href=\"lift.html\">升空頁</a></nav>","<nav><a href=\"#gate\">閘門頁</a> <a href=\"#lift\">升空頁</a></nav>"+guessNote(c,it)+"<p class=\"note\">這是導覽連結區，不是輸入欄或頁尾聲明。</p>"))]},
      {type:"pick",keepCorrect:true,rule:"表單欄位（form / label / input / required / button）：選出正確答案",count:1,reducedCount:1,reduceAt:3,hintAt:2,
        submitLabel:"交給無頭石衛看",
        items:[
          qItem("tp1","type","bug","<form><label for=\"qty\">數量</label><input id=\"qty\" name=\"qty\" type=\"text\" required><button>送出</button></form> 填「阿明」竟能送出，怎麼修？",
            ["把 type=\"text\" 改成 type=\"number\"","刪掉 required","把 <label> 移進 <button>"],
            "required 只擋「沒填」；型別由 type 管（且 number 也收得下負數）。",
            c=>c===1?gDemo("你選的刪掉 required","<input id=\"qty\" name=\"qty\" type=\"text\">","<form><label for=\"qty\">數量 <input id=\"qty\" name=\"qty\" type=\"text\" readonly value=\"阿明\" class=\"err\"></label></form><p class=\"note\">刪掉 required 後連空白都放行，仍擋不住文字。</p>")
              :gDemo("你選的把 <label> 移進 <button>","<button><label for=\"qty\">數量</label></button>","<form><input id=\"qty\" name=\"qty\" type=\"text\" required readonly value=\"阿明\" class=\"err\"><button type=\"button\"><label for=\"qty\">數量</label></button></form><p class=\"note\">這沒改變 type=\"text\"，文字「阿明」仍能填入。</p>")),
          qItem("tp2","type","code","<input id=\"qty\" name=\"qty\" type=\"number\" required> 裡面輸入 -3，就型別來說呢？",
            ["收得下負數（required 只擋沒填）","一定會報錯，因為 number 不能負","必須改成 type=\"text\""],
            "required 只檢查有沒有填，type=\"number\" 本身也收得下負數。",
            (c,it)=>gDemo("type=\"number\" 實際結果","<input id=\"qty\" name=\"qty\" type=\"number\" required>","<form><label for=\"qty\">數量 <input id=\"qty\" name=\"qty\" type=\"number\" required readonly value=\"-3\" class=\"req hl\"></label></form>"+guessNote(c,it)+"<p class=\"note\">type=\"number\" 本身收得下負數，不會因此報錯。</p>")),
          qItem("rq1","required","view","訪客登記表裡「人數」必填、「日徽」選填，原碼應該怎麼分？",
            ["只在「人數」的 input 加上 required","兩個 input 都要刪掉 type","把選填寫成 <footer>"],
            "required 只加在一定要填的那一格，沒填時才能擋下。",
            c=>c===1?gDemo("你選的刪掉 type","<input id=\"qty\"><input id=\"seal\">","<form><label for=\"qty\">人數 <input id=\"qty\" class=\"err\" readonly value=\"\"></label><label for=\"seal\">日徽 <input id=\"seal\" readonly value=\"\"></label></form><p class=\"note\">沒有 required 也沒 type，兩格都擋不住空白或文字。</p>")
              :gDemo("你選的寫成 <footer>","<footer>日徽</footer>","<form><label for=\"qty\">人數 <input id=\"qty\" type=\"number\" class=\"req\" readonly value=\"\"></label></form><footer class=\"err\">日徽</footer><p class=\"note\">選填欄位仍需 input，不該改成頁尾 footer。</p>")),
          qItem("rq2","required","code","「兩圓槽合計 5～6、日徽必須完整」這兩條規定，屬於哪一種？",
            ["公所規定，不是 HTML 內建功能","required 的內建功能","<header> 的自動檢查"],
            "遊戲自訂的規則是「公所規定」，不可以說成 HTML 的功能。",
            (c,it)=>gDemo("HTML vs 公所規定","required 只擋空白","<p class=\"note\">合計 5～6 與完整日徽皆為<b>公所規定</b>。</p>"+guessNote(c,it)+"<p class=\"note\">required 只檢查空白，header 也不會檢查表單規則。</p>")),
          qItem("lb1","label","bug","想把 <label> 的文字跟對應的 <input> 綁在一起，正確做法是？",
            ["用 for 對到 input 的 id（或把欄位包在 label 裡面）","把 label 改成 footer","兩者只要顏色一樣就行"],
            "label 用 for 對應到 input 的 id，或直接把 input 包進 label 裡。",
            c=>c===1?gDemo("你選的把 label 改成 footer","<footer>數量</footer><input id=\"qty\" type=\"number\">","<footer class=\"err\">數量</footer><input id=\"qty\" type=\"number\" readonly value=\"3\"><p class=\"note\">footer 與 input 沒有綁定關係。</p>")
              :gDemo("你選的只靠顏色一樣","<span style=\"color:red\">數量</span><input style=\"border-color:red\">","<p class=\"err\"><span style=\"color:#b91c1c;font-weight:700\">數量</span> <input style=\"border-color:#dc2626\" readonly value=\"3\"></p><p class=\"note\">只靠顏色一樣，讀螢幕與點擊文字都無法對應欄位。</p>")),
          qItem("lb2","label","view","示範「送出」表單時，應該用什麼標籤把 label、input 和 button 包在一起？",
            ["<form>","<ul>","<img>"],
            "示範送出功能時才外層包 <form>。",
            c=>c===1?gDemo("你選的用 <ul> 包","<ul><li>數量</li><li><input></li><li><button>送出</button></li></ul>","<ul class=\"err\"><li>數量</li><li><input readonly value=\"3\"></li><li><button type=\"button\">送出</button></li></ul><p class=\"note\">ul 只是圓點清單，不是表單。</p>")
              :gDemo("你選的用 <img> 包","<img src=\"form.png\" alt=\"表單\">","<div class=\"row err\">"+(typeof Ch1Board!=="undefined"&&Ch1Board.realImg?Ch1Board.realImg("brokenImg","表單"):"")+"<div>img 不能包住 label、input 與 button。</div></div>"))]}],
    boss:ch1GuardBoss("headless"),
    result:{
      core:"語意標籤（header / main / footer / nav）與表單（form / label / input / required / button）各有分工。",
      life:[{t:"讀螢幕逛網站",d:"地標讓讀螢幕直接跳區；沒標籤仍可靠標題找但較慢"},{t:"報名表單",d:"required 只擋沒填，型別交給 type（number 也收得下負數）"}],
      heading:"剛才學到的其實就是——語意與表單",
      rows:[
        {kind:"self",icon:"self",title:"地標＝<header> <main> <footer> <nav>",sub:"無額外樣式時照寫的順序出現",castle:"頭身腳部件與兩頁共用的頁籤列",life:"標籤名字不會自動排位置；讀螢幕可直接跳地標",mem:"位置看 CSS 與原始碼順序，不靠標籤名自動搬家。"},
        {kind:"far",icon:"far",title:"表單＝<form> <label> <input> <button>",sub:"required 只擋沒填",castle:"動力槽、欄位名與喚醒桿",life:"label 用 for 對 id（或包住欄位）；合計 5～6 與完整日徽是公所規定",mem:"分清楚 HTML 功能和公所規定。"}],
      html:`<p class="q-url-note">口訣：<b>語意幫跳區，required 只擋空，規則分清楚。</b></p>`}
  };
})();
