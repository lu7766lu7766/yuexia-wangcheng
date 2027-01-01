/* Boss 戰的題庫（BOSS_BANK）：三階段的題目、選項與說明。 */
"use strict";
const LessonBossBank = ({  }) => {

  /* ===== Boss 題庫與判定（黑板與實戰共用） ===== */
  const BOSS_BANK = {
    // 第一階段所有題幹共用的前提：有快取時部分步驟可以省略，先講清楚。
    /* 每一段答題前先看的重點（戰場與黑板共用）：用過的概念濃縮成兩三句，例子不和題目重複。 */
    briefs: [
      ["打開網頁就像寄信：DNS 是查門牌，請求是寄信，HTML 是對方的回信。",
        "・排順序時問自己：少了哪一步，下一步就做不了？例：不知道門牌，信就寄不出去。"],
      ["・看網址：先略過 https://，下一條斜線前「最右兩節」是這裡網址的主人。例：https://news.park.test/a → park.test。",
        "・看狀態碼：404 是找不到，先核對網址；500 是伺服器處理時出錯。收得到數字，代表有連到對方。"],
      ["・標題和段落成對書寫是好習慣：<h2>社團</h2>、<p>歡迎</p>，結尾多一條斜線 /。",
        "・這題請寫出標題和段落的結束標籤。有內外兩層時，先關裡面的。"]
    ],
    premise: "假設第一次開這個網站（沒快取），簡化流程：",
    order: {
      steps: ["輸入網址", "查 DNS", "送出請求", "伺服器處理", "回傳 HTML", "畫出畫面"],
      // 某一步被放得太早時，說明它缺了哪個前因。
      needs: {
        "輸入網址": "要先有網址，瀏覽器才知道你想看哪一頁。",
        "查 DNS": "要先有網址裡的網域名稱，DNS 才有東西可以查。",
        "送出請求": "還沒查到伺服器的 IP 位址，網頁請求不知道要送去哪裡。",
        "伺服器處理": "伺服器還沒收到請求，沒有事情可以處理。",
        "回傳 HTML": "伺服器還沒處理完，沒有 HTML 可以回傳。",
        "畫出畫面": "瀏覽器還沒收到 HTML，沒有東西可以畫。"
      },
      hints: {
        where: "先想你坐在電腦前的第一個動作是什麼？",
        how: "口訣：先有目標與地址，再發出請求、等待處理、收到檔案，最後才畫出來。",
        example: "點餐例子：看菜單→查電話→打電話→廚房煮→送餐→吃飯。"
      },
      // 回傳第一個放錯的格子；全部正確回 -1。
      firstWrong(picked) {
        for (let i = 0; i < picked.length; i++) if (picked[i] !== this.steps[i]) return i;
        return -1;
      },
      reason(picked, index) {
        const wrong = picked[index];
        return `第 ${index + 1} 格「${wrong}」太早了：${this.needs[wrong]}`;
      }
    },
    followupHints: {
      where: "先找出題目說的是旅程中的哪一步。",
      how: "每一步都要等前一步的結果：沒拿到結果，下一步就不能開始。",
      example: "順序：輸入網址→查 DNS→送出請求→伺服器處理→回傳 HTML→畫出畫面。"
    },
    // 第一階段情境追問（單選）。同一概念的不同情境，答錯就換一題。card 是戰場卡片上的 2–10 字。
    followups: [
      {
        id: "p1-dns-fail",
        text: "DNS 查不到這個網域時，下列哪一步還不能開始？",
        options: [
          { card: "送出請求", text: "向伺服器送出網頁請求", ok: true, why: "沒有 IP 位址，請求不知道要送給誰。" },
          { card: "檢查拼字", text: "檢查網域有沒有打錯字", why: "檢查拼字現在就能做，不必等 DNS。" },
          { card: "重新輸入", text: "重新輸入一次完整網址", why: "輸入網址在查 DNS 之前，隨時可以重打。" }
        ]
      },
      {
        id: "p1-server-busy",
        text: "請求已經送到，伺服器還沒開始回傳。瀏覽器這時拿不到什麼？",
        options: [
          { card: "網頁內容", text: "伺服器要回傳的網頁內容", ok: true, why: "要等伺服器處理完，才會回傳 HTML。" },
          { card: "剛打網址", text: "自己剛剛輸入的那串網址", why: "網址是第一步就有的。" },
          { card: "查到位址", text: "先前查到的伺服器的位址", why: "能把請求送到，代表 IP 早就查到了。" }
        ]
      },
      {
        id: "p1-got-html",
        text: "瀏覽器剛收到伺服器回傳的 HTML，這趟旅程接下來要做什麼？",
        options: [
          { card: "畫出畫面", text: "照著內容把畫面畫出來", ok: true, why: "收到檔案之後，瀏覽器才能畫出畫面。" },
          { card: "重查網域", text: "回頭重查一次同個網域", why: "IP 在送出請求前就查好了。" },
          { card: "再打網址", text: "請使用者再打一次網址", why: "網址只要在一開始輸入。" }
        ]
      },
      {
        id: "p1-offline",
        text: "手機完全沒有網路，打開這個網站時，旅程最先卡在哪一步？",
        options: [
          { card: "查詢位址", text: "查詢網域的伺服器位址", ok: true, why: "沒網路就問不到 DNS 這本通訊錄，拿不到 IP。" },
          { card: "畫出畫面", text: "瀏覽器把畫面畫出來了", why: "畫面在最後一步，前面早就卡住了。" },
          { card: "處理請求", text: "伺服器處理收到的請求", why: "請求送不出去，輪不到伺服器處理。" }
        ]
      },
      {
        id: "p1-before-work",
        text: "伺服器開始「處理」之前，一定要先發生哪件事？",
        options: [
          { card: "收到請求", text: "伺服器先收到瀏覽器請求", ok: true, why: "先收到請求，伺服器才知道要做什麼。" },
          { card: "畫出畫面", text: "瀏覽器先把網頁畫面畫好", why: "畫面要等回傳之後才畫得出來。" },
          { card: "回傳內容", text: "網頁內容先回傳給瀏覽器", why: "回傳是處理完之後的事。" }
        ]
      },
      {
        id: "p1-draw-first",
        text: "小明說：「瀏覽器先把網頁畫好，再向伺服器要 HTML。」哪裡錯了？",
        options: [
          { card: "先拿內容", text: "要先拿到內容才畫得出來", ok: true, why: "HTML 是畫面的內容，沒拿到就畫不出來。" },
          { card: "免伺服器", text: "畫網頁完全用不到伺服器", why: "第一次看網頁，內容要向伺服器拿。" },
          { card: "先畫再查", text: "應該畫好之後才去查網域", why: "查 DNS 是送出請求之前的事。" }
        ]
      }
    ],
    // 第二階段故障診斷：每題先選答案、再選原因，兩樣一起送出才判定。任一樣錯就換一個變體。
    // 同一變體裡，正解的答案與原因不會同時是最長、最短或中間長度：只挑長度猜不會過關。
    diagnosis: {
      questions: [
        {
          key: "domain",
          title: "看網域",
          hints: {
            where: "先略過 https://，再找下一條斜線；斜線前面那段是網域。",
            how: "在本題這些網址裡，看網域最右邊兩節和官網比對（.edu.tw、.com.tw 要看三節）。",
            example: "例如 https://news.park.test/a：斜線前是 news.park.test，主網域是 park.test。"
          },
          variants: [
            {
              id: "p2-dom-prefix",
              text: "雲城學校的官方主網域是 sky.example。有人傳來 https://sky.example.gift.test/login，它真正連到哪裡？",
              answers: [
                { card: "陌生網站", text: "gift.test 底下的網站", ok: true, why: "略過 https://，斜線前最右兩節是 gift.test。" },
                { card: "學校網站", text: "學校 sky.example 底下的網站", why: "sky.example 只是放在左邊的名字，右邊還接著 .gift.test。" },
                { card: "登入網頁", text: "login 這個頁面的網站", why: "login 在斜線後面，只是網頁的路徑，不是網域。" }
              ],
              reasons: [
                { card: "看最右邊", text: "主網域是 gift.test", ok: true, why: "略過 https:// 後，下一條斜線前面最右邊兩節 gift.test 才是主網域。" },
                { card: "看最左邊", text: "開頭寫 sky.example，就是學校的", why: "左邊的名字誰都可以自己取，不能當證明。" },
                { card: "看斜線後", text: "斜線後的 login 才決定是哪一站", why: "斜線後面是路徑，只是那個網站裡的某一頁。" }
              ]
            },
            {
              id: "p2-dom-path",
              text: "雲城學校的官方主網域是 sky.example。https://gift.test/sky.example/pay 屬於哪個主網域？",
              answers: [
                { card: "陌生網域", text: "gift.test", ok: true, why: "略過 https:// 後，下一條斜線前面只有 gift.test。" },
                { card: "學校網域", text: "學校的 sky.example", why: "sky.example 出現在斜線後面，只是路徑的一段。" },
                { card: "付款網頁", text: "網址最後面那一段 pay", why: "pay 是路徑的最後一段，不是網域。" }
              ],
              reasons: [
                { card: "只是路徑", text: "sky.example 在斜線後面，只是路徑的一段", ok: true, why: "網域只看 https:// 後、下一條斜線前面那一段。" },
                { card: "有校名字", text: "網址裡看得到校名，那就是學校的網站", why: "斜線後面想寫什麼都可以，不代表是誰的網站。" },
                { card: "有加密鎖", text: "開頭是 https，一定是學校官方網站", why: "https 只代表傳輸有加密，詐騙網站也能用。" }
              ]
            },
            {
              id: "p2-dom-sub",
              text: "雲城學校的官方主網域是 sky.example。https://pay.sky.example/fee 的主網域和學校官網相同嗎？",
              answers: [
                { card: "網域相同", text: "相同，主網域一樣是 sky.example", ok: true, why: "略過 https://，斜線前最右兩節就是 sky.example。" },
                { card: "網域陌生", text: "不同，是 pay.sky 網域", why: "這個網址從右往左看是 sky.example，不是左邊的 pay.sky。" },
                { card: "只看路徑", text: "不同，是 fee 網站", why: "fee 在斜線後面，只是路徑。" }
              ],
              reasons: [
                { card: "右邊沒變", text: "pay 只是左邊多一節，最右兩節沒變", ok: true, why: "左邊多出來的是子網域，主網域仍是 sky.example。" },
                { card: "開頭不同", text: "網址的開頭不是 sky，所以一定是別人假冒的網站", why: "要從右邊看主網域，左邊可以有不同的子網域。" },
                { card: "收費可疑", text: "網址有 fee 要收錢就是詐騙", why: "路徑叫什麼名字和網域無關。" }
              ]
            },
            {
              id: "p2-dom-dash",
              text: "雲城學校的官方主網域是 sky.example。https://sky-example.login.test/ 的主網域和官網相同嗎？",
              answers: [
                { card: "網域不同", text: "不同，是 login.test", ok: true, why: "略過 https://，斜線前最右兩節是 login.test。" },
                { card: "網域相同", text: "相同，就是 sky.example", why: "sky-example 中間是 - 連字號，和 sky.example 不一樣。" },
                { card: "無法判斷", text: "兩個名字實在太像了，根本沒辦法判斷", why: "比對主網域就能判斷。" }
              ],
              reasons: [
                { card: "右邊兩節", text: "最右兩節是 login.test，不是官網", ok: true, why: "sky-example 只是 login.test 左邊的一節，名字誰都可以取。" },
                { card: "名字很像", text: "名字看起來跟學校官網很像，那一定就是官方的網站", why: "詐騙網站常故意取很像的名字。" },
                { card: "符號相同", text: "網址裡的 - 和 . 意思相同", why: "只有 . 會把網域分節，- 只是名字的一部分。" }
              ]
            }
          ]
        },
        {
          key: "status",
          title: "看狀態碼",
          hints: {
            where: "先看狀態碼的第一個數字。",
            how: "4 開頭先核對網址或權限（404 找不到、403 沒權限），5 開頭請站方檢查（500 內部錯誤）。",
            example: "例如打錯路徑會看到 404；伺服器的程式出錯可能看到 500。"
          },
          variants: [
            {
              id: "p2-code-typo",
              text: "這次直接向網站要資料，沒有用快取。社團頁 /club 打成 /clbu，畫面顯示 404。是哪裡出問題？",
              answers: [
                { card: "找不到頁", text: "伺服器上找不到這個路徑的東西", ok: true, why: "伺服器上沒有 /clbu 這一頁。" },
                { card: "程式當掉", text: "伺服器裡的程式壞掉了", why: "程式出錯通常回 5 開頭，例如 500。" },
                { card: "沒有網路", text: "電腦沒有連上網路", why: "這次沒用快取：沒網路時請求送不到網站，網站不會回 404。" }
              ],
              reasons: [
                { card: "找不到", text: "404 就是找不到資源", ok: true, why: "收到 404，代表這次請求有送到伺服器，只是它找不到那個路徑。" },
                { card: "當機了", text: "404 代表伺服器自己的程式出錯當掉了", why: "伺服器自己出錯是 5 開頭。" },
                { card: "查不到", text: "404 代表 DNS 查不到網域", why: "DNS 查不到網域時，請求送不到伺服器，也就收不到它回的 404。" }
              ]
            },
            {
              id: "p2-code-500",
              text: "按下「送出報名」後，畫面顯示 500。是哪裡出問題？",
              answers: [
                { card: "站方出錯", text: "伺服器處理時出錯了", ok: true, why: "500 是伺服器端的錯誤。" },
                { card: "網址打錯", text: "我把網址的拼字打錯了，找不到那一頁", why: "找不到網頁是 404，500 不是拼字問題。" },
                { card: "沒有網路", text: "手機沒有連上網路", why: "這個 500 是伺服器回的，代表請求有送到。" }
              ],
              reasons: [
                { card: "處理出錯", text: "500 表示伺服器收到請求，處理時自己出了錯", ok: true, why: "5 開頭是伺服器那邊的問題，要請站方檢查。" },
                { card: "是找不到", text: "500 表示伺服器上找不到這一頁", why: "找不到是 404。" },
                { card: "瀏覽器壞", text: "500 表示是瀏覽器自己壞掉了", why: "狀態碼是伺服器回給瀏覽器的，不是瀏覽器壞掉。" }
              ]
            },
            {
              id: "p2-code-first",
              text: "首頁昨天還正常，今天網址一字沒改卻出現 500。現在最合理的做法？",
              answers: [
                { card: "回報站方", text: "告訴站方，稍後再試", ok: true, why: "問題在伺服器那邊，使用者改不了；可以回報後稍後再試。" },
                { card: "改改網址", text: "把網址的拼字改一改，一直重試到好", why: "網址沒有改過，亂改拼字沒有用。" },
                { card: "重查位址", text: "改用別的 DNS 再查一次網域", why: "能收到 500，代表這次已經連上伺服器了。" }
              ],
              reasons: [
                { card: "伺服器端", text: "5 開頭是伺服器那邊出錯", ok: true, why: "500 表示伺服器處理時出了狀況。" },
                { card: "網址不在", text: "500 表示這個網址根本不存在，要重新打一次", why: "找不到路徑才是 404。" },
                { card: "沒送出去", text: "代表請求根本沒送到", why: "有收到伺服器回應，代表請求有送到。" }
              ]
            },
            {
              id: "p2-code-old",
              text: "這次直接向網站要資料，沒有用快取。點舊公告連結出現 404，首頁卻打得開。最可能是什麼狀況？",
              answers: [
                { card: "頁面移走", text: "那一頁可能已經被移走或刪掉了", ok: true, why: "舊的路徑上找不到東西，頁面可能搬家了。" },
                { card: "全站故障", text: "整個學校網站都壞了", why: "首頁打得開，代表網站還在運作。" },
                { card: "網路中斷", text: "自己的網路斷掉了", why: "網路斷了的話，連首頁都要不到。" }
              ],
              reasons: [
                { card: "路徑沒有", text: "這個路徑找不到資源", ok: true, why: "伺服器還在，只是這個路徑上沒有那一頁。" },
                { card: "內部出錯", text: "404 表示伺服器裡面的程式出錯", why: "程式出錯通常是 500。" },
                { card: "沒有權限", text: "404 表示你沒有權限查看", why: "權限不足通常是 403；單憑 404 不能判斷權限。" }
              ]
            }
          ]
        }
      ],
      // 兩題都答對後的情境題（單選），concept 決定提示內容。三個選項字數相同。
      followups: [
        {
          id: "p2-s-sms", concept: "domain",
          text: "簡訊說「包裹卡住了」，要你開 https://post.example.parcel.test/pay 刷卡。郵局的官方主網域是 post.example，該怎麼做？",
          options: [
            { card: "不要點", text: "不點它，自己打官網去查", ok: true, why: "真正的主網域是 parcel.test，不是郵局。" },
            { card: "放心填", text: "裡面有郵局名，放心填寫", why: "post.example 只是左邊的名字，主網域是 parcel.test。" },
            { card: "直接刷", text: "開頭有加密，直接刷就好", why: "https 只代表傳輸加密，不代表對方是郵局。" }
          ]
        },
        {
          id: "p2-s-zoo", concept: "domain",
          text: "動物園的官方主網域是 zoo.test。哪個網址的主網域和官網一致？",
          options: [
            { card: "地圖頁", text: "https://map.zoo.test/today", ok: true, why: "略過 https://，斜線前最右兩節是 zoo.test。" },
            { card: "售票頁", text: "https://zoo.test.go.test/a", why: "最右兩節是 go.test，zoo.test 只是左邊的名字。" },
            { card: "優惠頁", text: "https://go.test/zoo.test/a", why: "zoo.test 在斜線後面，只是路徑。" }
          ]
        },
        {
          id: "p2-s-prize", concept: "domain",
          text: "朋友傳來抽獎網址 https://lucky.draws.sky.example.coupon.test/sky。這個網頁的主網域是哪一個？",
          options: [
            { card: "甲網域", text: "coupon.test", ok: true, why: "略過 https://，斜線前最右兩節是 coupon.test。" },
            { card: "乙網域", text: "sky.example", why: "sky.example 後面還接著 .coupon.test，只是左邊的名字。" },
            { card: "丙網域", text: "lucky.draws", why: "lucky.draws 在最左邊，是子網域的名稱。" }
          ]
        },
        {
          id: "p2-s-offline", concept: "status",
          text: "這次直接向網站要資料，沒有用快取。同學說：「出現 404，一定是網路斷了。」哪裡說錯？",
          options: [
            { card: "有連到站", text: "能收到 404，表示請求有到", ok: true, why: "網站回了「找不到」，代表這次請求有送到。" },
            { card: "改成五百", text: "應該說成 500，站方出錯了", why: "畫面是 404，不是 500；兩個意思不一樣。" },
            { card: "沒有說錯", text: "沒有說錯，404 就是斷網了", why: "404 是伺服器回答「找不到」，不是斷網。" }
          ]
        },
        {
          id: "p2-s-ticket", concept: "status",
          text: "很多人同時搶票，網頁回了 500。哪一句正確？",
          options: [
            { card: "站方出錯", text: "站方收到了，但處理時出錯", ok: true, why: "5 開頭是伺服器端的問題。" },
            { card: "我打錯字", text: "是我把網址打錯，找不到頁", why: "打錯路徑通常看到 404。" },
            { card: "沒有收到", text: "伺服器根本完全沒收到請求", why: "它回了 500，代表有收到。" }
          ]
        },
        {
          id: "p2-s-map", concept: "status",
          text: "這次直接向網站要資料，沒有用快取。老師給 https://sky.example/map，小華打開卻是 404。最該先做什麼？",
          options: [
            { card: "核對網址", text: "對照老師的網址看有沒有錯", ok: true, why: "404 先核對網址和路徑。" },
            { card: "重裝瀏覽", text: "把瀏覽器刪掉再重新裝一次", why: "瀏覽器有收到伺服器的回覆，表示它正常。" },
            { card: "修伺服器", text: "請學校把伺服器程式修一修", why: "程式出錯通常是 500；404 要先核對網址。" }
          ]
        }
      ],
      // 黑板快速作答用的基礎題；提示與戰場共用上面兩組。
      board: {
        lead: "緊急故障診斷：答對 2 題擊破 Boss 護盾（−30 HP）！",
        questions: [
          {
            id: "q1",
            text: "第 1 題：略過 https:// 後看 https://school.example.org.prize.example/login，它的主網域是哪一個？",
            options: [
              { label: "school.example.org", why: "那是放在左邊的名字！看下一條斜線前面，從右往左和官方的一段一段比對。" },
              { label: "prize.example", ok: true, why: "識破假網址成功！主網域是 prize.example。" },
              { label: "login", why: "login 在斜線後面，是路徑，不是網域。" }
            ]
          },
          {
            id: "q2",
            text: "第 2 題：這次直接向網站要資料（沒用快取）。打開 /noce 出現 404，打開首頁卻出現 500，哪一句判斷正確？",
            options: [
              { label: "兩個都是網站壞了，乖乖等站方修好就行", why: "404 通常先檢查路徑有沒有打錯，500 才是伺服器處理時出錯。" },
              { label: "404 先查路徑拼字，500 請站方檢查", ok: true, why: "完全正確！4 開頭先核對網址或權限，5 開頭請站方檢查。" },
              { label: "兩個都要重查 DNS", why: "收到伺服器回的狀態碼，代表這次已經連到伺服器了！" }
            ]
          }
        ]
      }
    },
    // 第三階段 HTML 封印：四塊正解＋兩塊陷阱磚。公告板用瀏覽器本身的解析結果即時預覽。
    html: {
      // 黑板與戰場共用的題目要求。
      goal: "只要一個大標題「雲城公告」（上）、一個段落「恢復連線」（下），結束標籤都要寫。",
      bricks: ["<h1>雲城公告", "</h1>", "<p>恢復連線", "</p>", "<h1>", "<p>"],
      answer: ["<h1>雲城公告", "</h1>", "<p>恢復連線", "</p>"],
      hints: {
        where: "先看要求：大標題「雲城公告」在上面，段落「恢復連線」在下面。",
        how: "這題請成對寫標題和段落：<標籤> 開始，</標籤>（有斜線）結束。",
        example: "例如 <h2>社團</h2> 是一對，<p>歡迎</p> 是另一對。"
      },
      firstWrong(picked) {
        for (let i = 0; i < picked.length; i++) if (picked[i] !== this.answer[i]) return i;
        return -1;
      },
      reason(picked, index) {
        const wrong = picked[index], head = `第 ${index + 1} 塊「${wrong}」放錯了：`;
        const open = wrong === "<h1>" || wrong === "<p>";
        if (index === 0) {
          if (wrong.startsWith("</")) return head + "還沒開始任何標籤，沒有東西可以結束。";
          if (open) return head + "這塊只有開始標籤、沒有文字，要放寫著「雲城公告」的那塊。";
          return head + "大標題要放在最上面，段落排在它下面。";
        }
        if (index === 1) {
          if (wrong === "<h1>") return head + "少了斜線 /，這是「再開一個大標題」，不是結束。";
          if (wrong === "</p>") return head + "</p> 是段落的結尾，大標題要用 </h1> 結束。";
          return head + "大標題還沒用 </h1> 結束，段落會被包進大標題，字跟著變大。";
        }
        if (index === 2) {
          if (wrong === "</p>") return head + "段落要先用 <p> 開始，才能結束。";
          if (wrong === "<h1>") return head + "大標題只要一個，接下來該寫段落了。";
          return head + "這塊沒有文字，段落要寫出「恢復連線」。";
        }
        if (wrong === "<p>") return head + "少了斜線 /，瀏覽器以為又開了一個新段落（預覽多出一個空框）。";
        return head + "段落要用 </p> 結束。";
      },
      // 組好後的「這段錯的 HTML 怎麼修」（單選），code 是壞掉的原始碼，fixed 是修好後的樣子。三個選項字數相同。
      fixHints: {
        where: "找找看哪一個標籤開了卻沒有結束。",
        how: "結束標籤要和開始標籤同名，而且多一條斜線 /。",
        example: "這次練習要寫出配對的結束標籤，例如 <b>注意</b>。"
      },
      followups: [
        {
          id: "p3-fix-h1",
          text: "公告整塊都變成超大字了。怎麼修？",
          code: "<h1>天氣預報<p>今天有雨</p>",
          fixed: "<h1>天氣預報</h1><p>今天有雨</p>",
          options: [
            { card: "標題後補", text: "在「天氣預報」後面加 </h1>", ok: true, why: "大標題在這裡結束，後面的段落回到一般大小。" },
            { card: "整段後補", text: "在整段內容最後面加上 </h1>", why: "這樣段落還是包在大標題裡，字一樣超大。" },
            { card: "刪段落尾", text: "把最後面那個 </p> 整個刪掉", why: "段落的結尾沒有問題，壞的是大標題沒結束。" }
          ]
        },
        {
          id: "p3-fix-bold",
          text: "只想讓「停課」變粗，結果下一行也變粗了。怎麼修？",
          code: "<p>明天<b>停課</p><p>請留在家</p>",
          fixed: "<p>明天<b>停課</b></p><p>請留在家</p>",
          options: [
            { card: "粗體收尾", text: "在「停課」的後面加上 </b>", ok: true, why: "<b> 要用 </b> 結束，粗體才會停下來。" },
            { card: "斜線放後", text: "在「停課」的後面加上 <b/>", why: "斜線要放在 b 前面；寫成 <b/> 會被當成又開一次粗體。" },
            { card: "刪掉段落", text: "把後面第二個 <p> 刪掉就好", why: "段落沒有問題，是粗體沒有結束。" }
          ]
        },
        {
          id: "p3-fix-slash",
          text: "「社團招生」要保留為大標題，但下面的段落也變成大字了。怎麼修？",
          code: "<h2>社團招生<h2><p>歡迎加入</p>",
          fixed: "<h2>社團招生</h2><p>歡迎加入</p>",
          options: [
            { card: "改第二個", text: "把第二個 <h2> 改成 </h2>", ok: true, why: "結束標籤要有斜線 /。" },
            { card: "兩個都改", text: "把兩個 <h2> 都改成 </h2>", why: "開頭的 <h2> 不能有斜線，不然大標題根本沒開始，招生就不是大標題了。" },
            { card: "改第一個", text: "把第一個 <h2> 改成 </h2>", why: "開頭要是開始標籤；改掉它，大標題就沒有開始。" }
          ]
        },
        {
          id: "p3-fix-p",
          text: "公告板最下面多出一個空白段落。怎麼修？",
          code: "<h1>午餐菜單</h1><p>今天吃麵<p>",
          fixed: "<h1>午餐菜單</h1><p>今天吃麵</p>",
          options: [
            { card: "改成收尾", text: "把最後的 <p> 改成 </p>", ok: true, why: "少了斜線，瀏覽器以為又開了一個新段落。" },
            { card: "改前面的", text: "把前面的 <p> 改成 </p>", why: "前面那個是段落的開始，改掉它段落就沒開始了。" },
            { card: "換成標題", text: "把最後的 <p> 改成 <h1>", why: "換成 <h1> 還是開始標籤，只會多出空白的大標題。" }
          ]
        }
      ],
      // 黑板快速作答用的三個選項；正解就是戰場組磚的答案。
      board: {
        lead: "HTML 修復封印：選出正確的修復標籤，讓空白公告板重新亮起（−40 HP）！",
        options: [
          { id: "bad1", label: "<h1>雲城公告<h1><p>恢復連線<p>", why: "結尾標籤都少了斜線 /，瀏覽器不知道哪裡結束！" },
          { id: "ok", label: "<h1>雲城公告</h1><p>恢復連線</p>", why: "封印成功！成對標籤讓公告板重新亮起，迷途信使 −40 HP！" },
          { id: "bad2", label: "雲城公告：恢復連線（沒有任何標籤）", why: "沒有尖括號標籤，瀏覽器無法分辨哪裡是大標題！" }
        ],
        isAnswer(label) { return label === BOSS_BANK.html.answer.join(""); }
      }
    },
    // 封印完成時告訴學生學到的三件事。
    lessons: [
      "打開網頁有順序：查 DNS 拿到 IP，送出請求，伺服器處理後回傳 HTML，瀏覽器才畫得出畫面。",
      "看網址先略過 https://，認下一條斜線前的主網域；404 是找不到，500 是伺服器出錯。",
      "本課練習的 HTML 標籤要寫成一對，結束標籤多一條斜線 /。"
    ],
    // 存檔的「已見題」只認這些 id。
    get ids() {
      return [this.followups, ...this.diagnosis.questions.map(q => q.variants), this.diagnosis.followups, this.html.followups]
        .flat().map(q => q.id);
    }
  };

  return { BOSS_BANK };
};
