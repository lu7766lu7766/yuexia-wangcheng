/* 《雲城協奏曲》v48 獨立互動課程模組（lesson.js）
 * - 完全離線、零外部依賴、零外網 API
 * - 支援教師帶領（主遊戲）與學生獨立闖關（?mode=student&room=pro-XX，存於 yuexia-student-v1，絕不污染教師存檔）
 * - 4 步線性 Stepper：① 暖身體驗 → ② 概念建構 → ③ 動手闖關 → ④ 通關領獎
 * - 全流程點卡片→點目標（無強制拖曳），答錯不扣血、立即具體原因回饋、連錯 2 次自動浮出提示一
 * - HTML 預覽採嚴格白名單 DOM 解析（絕不執行 <script>、on* 事件或 javascript:）
 */
(function () {
  "use strict";

  const STUDENT_KEY = "yuexia-student-v1";
  const ALLOWED_TAGS = new Set(["h1", "h2", "h3", "p", "ul", "ol", "li", "b", "strong", "i", "em", "br"]);
  const STEP_LABELS = ["暖身體驗", "概念建構", "動手闖關", "通關領獎"];

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function makeEl(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  /* ===== 安全 HTML 白名單過濾（DOMParser 解析 + 只保留白名單元素與純文字） ===== */
  function appendCleanNode(src, dest, doc) {
    if (src.nodeType === 3) {
      dest.appendChild(doc.createTextNode(src.nodeValue || ""));
      return;
    }
    if (src.nodeType !== 1) return;
    const tag = src.tagName.toLowerCase();
    // 危險標籤連同內容整段丟棄，絕不讓 script / style / iframe 等文字混入執行
    if (["script", "style", "iframe", "object", "embed", "svg", "math", "link", "meta", "template", "noscript", "textarea", "title"].includes(tag)) {
      return;
    }
    if (ALLOWED_TAGS.has(tag)) {
      const clean = doc.createElement(tag);
      if (tag !== "br") {
        for (const ch of src.childNodes) appendCleanNode(ch, clean, doc);
      }
      dest.appendChild(clean);
    } else {
      // 非白名單容器（如 div/span/img）：丟棄標籤與所有屬性，僅保留安全子文字
      for (const ch of src.childNodes) appendCleanNode(ch, dest, doc);
    }
  }

  function sanitizeToFragment(raw, targetDoc) {
    const doc = targetDoc || document;
    const parser = new DOMParser();
    const parsed = parser.parseFromString("<!DOCTYPE html><body>" + String(raw || "") + "</body>", "text/html");
    const frag = doc.createDocumentFragment();
    for (const ch of parsed.body.childNodes) appendCleanNode(ch, frag, doc);
    return frag;
  }

  function sanitizeHtml(raw) {
    const wrap = document.createElement("div");
    wrap.appendChild(sanitizeToFragment(raw, document));
    return wrap.innerHTML;
  }

  function renderSafeDom(raw, container) {
    if (!container) return { hasH1: false, hasP: false, h1Text: "", pText: "", hasList: false, strippedDanger: false };
    const src = String(raw || "");
    const strippedDanger = /<\s*(script|iframe|object|embed|svg|math|style)\b|\bon[a-z]+\s*=|javascript\s*:/i.test(src);
    container.textContent = "";
    container.appendChild(sanitizeToFragment(src, document));
    const h1 = container.querySelector("h1");
    const p = container.querySelector("p");
    const h1Text = (h1?.textContent || "").trim();
    const pText = (p?.textContent || "").trim();
    const hasList = !!container.querySelector("ul li, ol li");
    return {
      hasH1: h1Text.length > 0,
      hasP: pText.length > 0,
      h1Text,
      pText,
      hasList,
      strippedDanger
    };
  }

  /* ===== 學生獨立進度（絕不讀寫 wangcheng / 班級 EXP / Boss HP） ===== */
  function readStudentState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STUDENT_KEY) || "null");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return {
          completed: Array.isArray(parsed.completed) ? parsed.completed : [],
          steps: parsed.steps && typeof parsed.steps === "object" ? parsed.steps : {},
          badges: Array.isArray(parsed.badges) ? parsed.badges : [],
          bossDone: Array.isArray(parsed.bossDone) ? parsed.bossDone : []
        };
      }
    } catch (_) {}
    return { completed: [], steps: {}, badges: [], bossDone: [] };
  }

  function saveStudentState(st) {
    try {
      localStorage.setItem(STUDENT_KEY, JSON.stringify(st));
    } catch (_) {}
  }

  function markStudentComplete(roomId, badge) {
    const st = readStudentState();
    if (!st.completed.includes(roomId)) st.completed.push(roomId);
    if (badge && !st.badges.includes(badge)) st.badges.push(badge);
    st.steps[roomId] = 3;
    saveStudentState(st);
    return st;
  }

  function markStudentStep(roomId, stepIdx) {
    const st = readStudentState();
    st.steps[roomId] = Math.max(st.steps[roomId] || 0, stepIdx);
    saveStudentState(st);
  }

  /* ===== 答題前的重點卡：先教一句規則＋一個（和題目不同的）例子，最多兩行，免按就看得到 ===== */
  const PRIMERS = {
    "pro-01": [
      ["有些工具自己就能算；有些要上網，請遠方的電腦（伺服器）把資料送過來。", "鬧鐘靠手機自己響；即時新聞要上網拿。"],
      ["斷網還能用＝「本機自己算」；斷網就沒有新內容＝「向遠方要資料」。", "離線筆記本 → 本機；線上翻譯 → 遠方。"],
      ["每個 App 向遠方要的東西不同：想想你打開它，最想看到什麼。", "天氣 App → 氣溫和降雨機率。"]
    ],
    "pro-02": [
      ["瀏覽器開口要東西，叫「請求」；伺服器把東西交回來，叫「回應」。", "「可以借橡皮擦嗎？」是請求；「給你！」是回應。"],
      ["去程（瀏覽器→伺服器）是要東西；回程（伺服器→瀏覽器）是送回來。", "「我要一杯紅茶」走去程；「紅茶好了」走回程。"],
      ["一趟有三種結果：信沒寄出去、寄到了但對方沒回、順利收到回信。", "開著飛航模式按搜尋 → 信沒寄出去。"]
    ],
    "pro-03": [
      ["電腦靠數字門牌（IP 位址）找對方；DNS 是通訊錄，把名字換成門牌。", "像在手機通訊錄用名字查電話。"],
      ["網址分四段：:// 前是協定；接著到第一條 / 前是網域；從 / 開始是路徑；? 後面是查詢參數。", "https:// ｜ park.example.net ｜ /map ｜ ?area=north"],
      ["這裡的網址，主人要看網域「最右邊兩節」；左邊的名字誰都可以自己取。", "https://bank.example.org.fake.example/pay → 主人是 fake.example"]
    ],
    "pro-04": [
      ["伺服器的每封回信都蓋著三位數的狀態碼，看第一個數字就知道結果。", "2 開頭就是順利成功。"],
      ["這關的 200 是成功，301 是永久轉址，403 拒絕存取，404 找不到，500 是伺服器內部錯誤。", "圖書館的書永久搬到二樓，請你改去二樓 → 301。"],
      ["清單的一列就是一次請求。404 多半是路徑打錯，改對再送一次就會變成 200。", "/hom 打錯 → 404；改成 /home → 200。"]
    ],
    "pro-05": [
      ["伺服器送回來的是文字，叫做 HTML；尖括號裡的標籤告訴瀏覽器要怎麼畫。", "<b>雲城</b> 會把「雲城」畫成粗體。"],
      ["這裡的標題和段落，成對書寫是好習慣：<標籤> 開始，</標籤> 結束。結束的那個多一條斜線 /。", "<b>雲城</b> 圈出要加粗的「雲城」。"],
      ["<h1> 標出大標題，<p> 標出一段說明。這次練習請把開頭和結尾都寫出來。", "<h1>星光小隊</h1> 就是一個大標題。"]
    ]
  };
  function primerCard(lines, example) {
    const card = makeEl("div", "ls-primer");
    card.setAttribute("role", "note");
    [].concat(lines).forEach((text, i) => {
      const p = makeEl("p", "");
      if (!i) p.appendChild(makeEl("b", "ls-primer-tag", "先看重點"));
      p.appendChild(document.createTextNode(text));
      card.appendChild(p);
    });
    if (example) {
      const p = makeEl("p", "ls-primer-ex");
      p.appendChild(makeEl("b", "ls-primer-tag", "例子"));
      p.appendChild(document.createTextNode(example));
      card.appendChild(p);
    }
    return card;
  }

  /* ===== 共用 UI：回饋條 ＋ 三層漸進提示盒 ===== */
  function createFeedbackBox(hints, onHintHighlight) {
    const box = makeEl("div", "ls-feedback-area");
    const msg = makeEl("div", "ls-feedback", "點選卡片，再點目標格子即可作答。答錯不扣血！");
    msg.setAttribute("role", "status");
    msg.setAttribute("aria-live", "polite");

    const hintWrap = makeEl("div", "ls-hints");
    const hintBar = makeEl("div", "ls-hint-bar");
    const hintOut = makeEl("div", "ls-hint-out hidden");
    hintOut.setAttribute("role", "note");

    let unlocked = 0; // 0=全鎖, 1=看哪裡, 2=怎麼想, 3=看一次
    let streakWrong = 0;
    const labels = ["提示一：看哪裡", "提示二：怎麼想", "提示三：看一次"];
    const texts = [
      hints?.where || "觀察畫面上的關鍵文字與箭頭方向。",
      hints?.how || "先排除明顯不符合條件的選項。",
      hints?.example || "先看一個類似例子再試一次。"
    ];
    const buttons = labels.map((label, idx) => {
      const b = makeEl("button", "ls-hint-btn", idx === 0 ? label : "🔒 " + label);
      b.type = "button";
      b.disabled = idx > 0;
      b.dataset.hintIdx = String(idx);
      b.onclick = () => {
        if (idx > unlocked) return;
        showHint(idx);
      };
      hintBar.appendChild(b);
      return b;
    });

    /* 答錯後讓整塊回饋與提示看得到：從頂端算起，只捲剛好需要的距離 */
    function reveal() {
      const st = box.closest(".ls-stage");
      if (!st) { box.scrollIntoView?.({ block: "nearest" }); return; }
      st.scrollTop = 0;
      const v = st.getBoundingClientRect(), r = box.getBoundingClientRect();
      if (r.bottom > v.bottom) st.scrollTop = Math.min(r.bottom - v.bottom + 6, Math.max(0, r.top - v.top));
    }

    function refreshButtons() {
      buttons.forEach((b, idx) => {
        const open = idx <= unlocked;
        b.disabled = !open;
        b.classList.toggle("is-open", open);
        b.textContent = (open ? "💡 " : "🔒 ") + labels[idx];
      });
    }

    function showHint(idx) {
      if (idx + 1 > unlocked && idx < 2) unlocked = idx + 1;
      else if (idx === 0 && unlocked < 1) unlocked = 1;
      refreshButtons();
      hintOut.classList.remove("hidden");
      hintOut.textContent = "";
      hintOut.appendChild(makeEl("b", "ls-hint-tag", labels[idx] + "："));
      hintOut.appendChild(document.createTextNode(texts[idx]));
      if (idx === 0 && typeof onHintHighlight === "function") onHintHighlight(true);
      reveal();
    }

    hintWrap.appendChild(hintBar);
    hintWrap.appendChild(hintOut);
    box.appendChild(msg);
    box.appendChild(hintWrap);

    // 預設可點提示一；答錯 1 次保持可點，連錯 2 次自動浮出提示一！
    refreshButtons();

    return {
      el: box,
      ok(text) {
        streakWrong = 0;
        msg.className = "ls-feedback is-ok";
        msg.textContent = "✓ " + text;
        if (typeof onHintHighlight === "function") onHintHighlight(false);
      },
      wrong(reason) {
        streakWrong++;
        msg.className = "ls-feedback is-wrong";
        msg.textContent = "↺ " + reason + "（不扣血，再試一次）";
        if (streakWrong >= 2) {
          showHint(0);
          msg.textContent += " — 已自動打開「提示一：看哪裡」幫你找線索！";
        }
        reveal();
      },
      info(text) {
        msg.className = "ls-feedback";
        msg.textContent = text;
      },
      getStreak() { return streakWrong; },
      showHint
    };
  }

  /* ===== 網址拆解輔助（pro-03 網址解剖檯） ===== */
  function parseUrlParts(raw) {
    const u = new URL(raw);
    const parts = [
      { key: "protocol", label: "協定", text: u.protocol + "//" },
      { key: "host", label: "網域", text: u.hostname },
      { key: "path", label: "路徑", text: u.pathname }
    ];
    if (u.search) parts.push({ key: "query", label: "查詢參數", text: u.search });
    return parts;
  }

  /* ===== 關卡內容建構器（回傳 4 個 step 的 renderer） ===== */
  function buildRoomConfig(room) {
    switch (room.id) {
      case "pro-01": return buildPro01(room);
      case "pro-02": return buildPro02(room);
      case "pro-03": return buildPro03(room);
      case "pro-04": return buildPro04(room);
      case "pro-05": return buildPro05(room);
      default: return buildPro01(room);
    }
  }
  /* 前三關的互動單元：lesson-rooms-a.js */
  const { buildPro01, buildPro02, buildPro03 } = LessonRoomsA({ makeEl, createFeedbackBox, renderRewardStep, esc, parseUrlParts });
  /* 後兩關的互動單元：lesson-rooms-b.js */
  const { buildPro04, buildPro05 } = LessonRoomsB({ makeEl, createFeedbackBox, renderRewardStep, esc, renderSafeDom });

  function renderRewardStep(room, container, ctx, opts) {
    const wrap = makeEl("div", "ls-body ls-reward");
    wrap.appendChild(makeEl("div", "ls-reward-badge", "🏆 " + room.drop));
    wrap.appendChild(makeEl("p", "ls-motto", "「" + room.motto + "」"));
    if (opts && opts.extra) {
      const ex = makeEl("div", "ls-reward-extra");
      ex.innerHTML = opts.extra;
      wrap.appendChild(ex);
    }
    if (!ctx.isStudent && !(opts && opts.hasTeacherTasks)) {
      const taskBox = makeEl("details", "ls-details ls-teacher-tasks");
      taskBox.open = true;
      taskBox.innerHTML = `<summary>教師課堂任務（基本／挑戰）</summary><p><b>基本任務：</b>${esc(room.basic)}<br><b>挑戰任務：</b>${esc(room.challenge)}</p>`;
      wrap.appendChild(taskBox);
    }
    if (ctx.isStudent) {
      if (ctx.inGame) {
        wrap.appendChild(makeEl("p", "ls-student-note", ctx.readOnly ? "教材只能複習；點亮房間要到關卡裡打贏守衛。" : ctx.lit ? "這間房已經點亮了，可以回"+(typeof hallName==="function"?hallName():"長廊")+"，或再挑戰一次獎勵戰。" : "三個步驟都完成了！點亮房間，"+(typeof hallName==="function"?hallName():"長廊")+"會亮起來，還有 20 秒的金色光環。"));
      } else if (typeof ctx.canComplete === "function" && !ctx.canComplete()) {
        wrap.appendChild(makeEl("p", "ls-student-note", "尚有未完成的闖關步驟，請先完成前面三步再來領取獎勵！"));
      } else {
        const st = markStudentComplete(room.id, room.drop);
        wrap.appendChild(makeEl("p", "ls-student-note", `個人闖關紀錄已存本機（已完成 ${st.completed.length}/5 房，不影響班級存檔、EXP 或 Boss HP）。`));
      }
    } else {
      wrap.appendChild(makeEl("p", "ls-student-note", "教師帶領：按下方「確認全班演練完成 → 完成並點亮房間」即可點亮房間並獲得 20 秒金色知識光環！"));
    }
    container.appendChild(wrap);
  }

  /* ===== 掛載房間互動課程（教師／學生共用） ===== */
  function mountRoom(container, room, options) {
    if (!container || !room) return null;
    const opts = Object.assign({
      mode: "teacher", // "teacher" | "student"
      lit: false,
      revealed: false,
      onFinish: null,
      onBattle: null,
      onSwitchMode: null,
      progress: null // 遊戲內闖關：呼叫端保管的已完成步驟（Set）
    }, options || {});

    const isStudent = opts.mode === "student";
    const cfg = buildRoomConfig(room);
    /* 遊戲裡的學生版：完成三步就點亮房間，進度跟著班級存檔；單頁教材（?mode=student）才用獨立紀錄 */
    const inGame = isStudent && typeof opts.onFinish === "function";
    const savedStudent = inGame ? { completed: opts.lit ? [room.id] : [], steps: {} } : isStudent ? readStudentState() : null;
    let step = 0;
    if (isStudent && savedStudent.steps[room.id] >= 3) step = 3;
    const ready = inGame && !opts.lit && opts.progress instanceof Set ? opts.progress : new Set();
    if (isStudent && savedStudent.completed.includes(room.id)) {
      ready.add(0); ready.add(1); ready.add(2); ready.add(3);
    }
    const canComplete = () => !isStudent || (ready.has(0) && ready.has(1) && ready.has(2));
    const firstMissingBefore = target => {
      for (let k = 0; k < target; k++) {
        if (!ready.has(k)) return k;
      }
      return -1;
    };

    if (inGame && !opts.lit) step = [0, 1, 2].find(k => !ready.has(k)) ?? 3;

    container.textContent = "";
    const root = makeEl("div", "ls-root" + (isStudent ? " ls-mode-student" : " ls-mode-teacher"));
    root.dataset.room = room.id;

    // 主線故事條
    const arc = makeEl("div", "ls-arc", "📜 " + (window.PROLOGUE?.storyline || ""));
    root.appendChild(arc);

    // 4 步線性 Stepper
    const stepper = makeEl("nav", "ls-stepper");
    stepper.setAttribute("aria-label", "互動關卡進度");
    const stepBtns = STEP_LABELS.map((label, i) => {
      const b = makeEl("button", "ls-step");
      b.type = "button";
      b.dataset.step = String(i);
      b.innerHTML = `<span class="ls-step-num">${i + 1}</span><span class="ls-step-lbl">${label}</span>`;
      b.onclick = () => {
        if (isStudent && i > step) {
          const miss = firstMissingBefore(i);
          if (miss >= 0) {
            footerHint.textContent = `先依序完成「${STEP_LABELS[miss]}」小任務，就能解鎖這一步喔！`;
            return;
          }
        }
        go(i);
      };
      stepper.appendChild(b);
      return b;
    });
    root.appendChild(stepper);

    const stage = makeEl("div", "ls-stage");
    root.appendChild(stage);

    const footer = makeEl("footer", "ls-footer");
    const prevBtn = makeEl("button", "ls-nav-btn", "← 上一步");
    prevBtn.type = "button";
    prevBtn.onclick = () => { if (step > 0) go(step - 1); };
    const footerHint = makeEl("span", "ls-footer-hint", "");
    const nextBtn = makeEl("button", "primary ls-nav-btn", "下一步 →");
    nextBtn.type = "button";
    const battleBtn = makeEl("button", "ls-nav-btn ls-battle-btn", opts.lit ? "獎勵戰" : "點亮並挑戰獎勵戰");
    battleBtn.type = "button";
    battleBtn.onclick = () => opts.onBattle?.();

    function updateFooter() {
      stepBtns.forEach((b, i) => {
        b.classList.toggle("is-active", i === step);
        b.classList.toggle("is-done", i < step || (isStudent && savedStudent.completed.includes(room.id) && i <= 3));
      });
      prevBtn.disabled = step === 0;
      footerHint.textContent = "";
      battleBtn.hidden = !inGame || step < 3 || !!opts.readOnly;
      if (step < 3) {
        nextBtn.textContent = `下一步：${STEP_LABELS[step + 1]} →`;
        nextBtn.disabled = isStudent && !ready.has(step);
        nextBtn.onclick = () => {
          if (isStudent && !ready.has(step)) return;
          go(step + 1);
        };
      } else if (isStudent && !inGame) {
        nextBtn.textContent = "✓ 個人闖關已完成（再玩一次）";
        nextBtn.disabled = false;
        nextBtn.onclick = () => go(0);
      } else {
        nextBtn.textContent = opts.readOnly ? "回"+(typeof hallName==="function"?hallName():"長廊") : opts.lit ? "✓ 完成・回"+(typeof hallName==="function"?hallName():"長廊") : "完成並點亮房間";
        nextBtn.disabled = false;
        nextBtn.onclick = () => { if (typeof opts.onFinish === "function") opts.onFinish(false); };
      }
    }

    function teacherRevealBlock() {
      const box = makeEl("div", "ls-reveal-box");
      if (isStudent) return box;
      const btn = makeEl("button", opts.revealed ? "hidden" : "ls-reveal-btn", "揭曉");
      btn.type = "button";
      btn.setAttribute("onclick", "revealAnswer(this)");
      const p = makeEl("p", (opts.revealed ? "" : "hidden ") + "reveal", room.reveal);
      box.append(btn, p);
      return box;
    }

    const ctx = {
      isStudent,
      inGame,
      lit: opts.lit,
      readOnly: !!opts.readOnly,
      canComplete,
      markReady(s) {
        ready.add(s);
        if (isStudent && !inGame) markStudentStep(room.id, s);
        updateFooter();
      },
      clearReady(s) {
        ready.delete(s);
        updateFooter();
      },
      teacherRevealBlock
    };

    /* 重點卡放在題目上面；故事只在第一步出現，後面把位置讓給題目 */
    function addPrimer() {
      arc.hidden = step > 0;
      const data = PRIMERS[room.id]?.[step], body = stage.querySelector(".ls-body");
      if (!data || !body) return;
      const card = primerCard(data[0], data[1]), story = body.querySelector(".ls-story");
      if (story) story.after(card); else body.prepend(card);
    }

    function go(i) {
      step = Math.max(0, Math.min(3, i));
      if (isStudent && step === 3 && !canComplete()) {
        const miss = firstMissingBefore(3);
        step = miss >= 0 ? miss : 0;
        stage.textContent = "";
        cfg.renderStep(step, stage, ctx);
        addPrimer();
        updateFooter();
        footerHint.textContent = `先依序完成「${STEP_LABELS[step]}」小任務，才能領獎喔！`;
        return;
      }
      stage.textContent = "";
      cfg.renderStep(step, stage, ctx);
      addPrimer();
      updateFooter();
    }

    footer.append(prevBtn);
    if (!isStudent && typeof opts.onFinish === "function") {
      const quickBar = makeEl("div", "ls-teacher-quick");
      const confirmLbl = makeEl("span", "ls-teacher-confirm-lbl", "確認全班演練完成：");
      const quickDone = makeEl("button", "primary ls-quick-btn", opts.lit ? "✓ 完成・回"+(typeof hallName==="function"?hallName():"長廊") : "完成並點亮房間");
      quickDone.type = "button";
      quickDone.onclick = () => opts.onFinish(false);
      const quickBattle = makeEl("button", "ls-opt-btn ls-quick-sub", "進戰鬥獎勵");
      quickBattle.type = "button";
      quickBattle.onclick = () => opts.onBattle && opts.onBattle();
      quickBar.append(confirmLbl, quickDone, quickBattle);
      footer.append(quickBar, nextBtn);
    } else {
      footer.append(footerHint, battleBtn, nextBtn);
    }
    root.appendChild(footer);

    container.appendChild(root);
    go(step);
    return { go, getStep: () => step };
  }
  /* Boss 題庫：lesson-boss-bank.js */
  const { BOSS_BANK } = LessonBossBank({  });

  /* ===== Boss 三階段互動封印 ===== */
  function mountBoss(container, opts) {
    if (!container) return;
    const isPhaseDone = opts?.isPhaseDone || (() => false);
    // 新舊檔混用（v49 快取）時，舊 game.js 只給 markPhaseDone＋onDamage。每次完成只走其中一條扣血路徑。
    const completePhase = opts?.completePhase || ((phaseId, why) => {
      opts?.markPhaseDone?.(phaseId);
      opts?.onDamage?.(phase(phaseId).dmg, why, phaseId);
    });

    container.textContent = "";
    const wrap = makeEl("div", "ls-boss-wrap");
    const tabs = makeEl("div", "ls-boss-tabs");
    const body = makeEl("div", "ls-boss-body");
    wrap.append(tabs, body);
    container.appendChild(wrap);

    const phases = [
      { id: 0, label: "① 六步排序 (−30)", dmg: 30 },
      { id: 1, label: "② 故障診斷 (−30)", dmg: 30 },
      { id: 2, label: "③ HTML 封印 (−40)", dmg: 40 }
    ];
    const phase = id => phases.find(p => p.id === id);
    let cur = 0;

    function hitOnce(phaseId, why) {
      if (isPhaseDone(phaseId)) return;
      completePhase(phaseId, why);
      renderTabs();
    }

    function renderTabs() {
      tabs.textContent = "";
      phases.forEach(p => {
        const done = isPhaseDone(p.id);
        const b = makeEl("button", "ls-boss-tab" + (cur === p.id ? " is-active" : "") + (done ? " is-done" : ""), (done ? "✓ " : "") + p.label);
        b.type = "button";
        b.dataset.bossPhase = String(p.id);
        b.onclick = () => { cur = p.id; render(); };
        tabs.appendChild(b);
      });
    }

    function render() {
      renderTabs();
      body.textContent = "";
      if (cur === 0) {
        const correctOrder = BOSS_BANK.order.steps;
        const shuffled = ["回傳 HTML", "查 DNS", "畫出畫面", "送出請求", "輸入網址", "伺服器處理"];
        const picked = [];
        const pWrap = makeEl("div", "ls-body");
        pWrap.appendChild(primerCard(BOSS_BANK.briefs[cur]));
        pWrap.appendChild(makeEl("p", "ls-q", BOSS_BANK.premise + "依序點選 6 個步驟，完成「從輸入網址到看到畫面」旅程（−30 HP）："));
        const seqOut = makeEl("div", "ls-seq-out");
        const pool = makeEl("div", "ls-chip-pool");
        const fb = createFeedbackBox(BOSS_BANK.order.hints);
        function refreshSeq() {
          seqOut.textContent = picked.length ? picked.map((t, i) => `${i + 1}. ${t}`).join(" → ") : "（請依序點選下方步驟）";
        }
        shuffled.forEach(stepTxt => {
          const b = makeEl("button", "ls-card-btn", stepTxt);
          b.type = "button";
          b.dataset.seq = stepTxt;
          b.onclick = () => {
            if (isPhaseDone(0)) return;
            if (BOSS_BANK.order.firstWrong([...picked, stepTxt]) < 0) {
              picked.push(stepTxt);
              b.disabled = true;
              b.classList.add("is-done");
              refreshSeq();
              fb.ok(`第 ${picked.length} 步「${stepTxt}」正確！`);
              if (picked.length === correctOrder.length) {
                hitOnce(0, "互動階段一：六步旅程排序完成");
                fb.ok("六步旅程封印成功！迷途信使 −30 HP。");
              }
            } else {
              fb.wrong(`下一步還不是「${stepTxt}」喔！想想「${picked.at(-1) || "開始"}」之後應該做什麼？`);
            }
          };
          pool.appendChild(b);
        });
        if (isPhaseDone(0)) {
          picked.push(...correctOrder);
          fb.ok("本階段已完成封印（−30 HP）。");
        }
        refreshSeq();
        pWrap.append(fb.el, seqOut, pool);
        body.appendChild(pWrap);
      } else if (cur === 1) {
        const bank = BOSS_BANK.diagnosis, qs = bank.board.questions;
        const solved = new Set();
        const pWrap = makeEl("div", "ls-body");
        pWrap.appendChild(primerCard(BOSS_BANK.briefs[cur]));
        pWrap.appendChild(makeEl("p", "ls-q", bank.board.lead));
        const [domain, status] = bank.questions.map(x => x.hints);
        const fb = createFeedbackBox({
          where: `${domain.where} ${status.where}`,
          how: `${domain.how} ${status.how}`,
          example: `${domain.example} ${status.example}`
        });
        pWrap.appendChild(fb.el);
        qs.forEach(q => {
          const card = makeEl("div", "ls-quiz-card");
          card.appendChild(makeEl("p", "ls-quiz-text", q.text));
          const row = makeEl("div", "ls-btn-row");
          q.options.forEach(({ label, ok, why }) => {
            const b = makeEl("button", "ls-opt-btn", label);
            b.type = "button";
            b.dataset.bossDiag = q.id + ":" + (ok ? "ok" : "no");
            b.onclick = () => {
              if (solved.has(q.id) || isPhaseDone(1)) return;
              if (ok) {
                solved.add(q.id);
                b.classList.add("is-correct");
                row.querySelectorAll("button").forEach(x => { x.disabled = true; });
                fb.ok(why);
                if (solved.size === qs.length) {
                  hitOnce(1, "互動階段二：緊急故障診斷完成");
                  fb.ok("故障診斷全部過關！迷途信使 −30 HP。");
                }
              } else {
                b.classList.add("is-wrong");
                setTimeout(() => b.classList.remove("is-wrong"), 400);
                fb.wrong(why);
              }
            };
            row.appendChild(b);
          });
          card.appendChild(row);
          pWrap.appendChild(card);
        });
        if (isPhaseDone(1)) fb.ok("本階段已完成封印（−30 HP）。");
        body.appendChild(pWrap);
      } else {
        const pWrap = makeEl("div", "ls-body");
        pWrap.appendChild(primerCard(BOSS_BANK.briefs[cur]));
        const html = BOSS_BANK.html;
        pWrap.appendChild(makeEl("p", "ls-q", html.board.lead));
        pWrap.appendChild(makeEl("p", "ls-quiz-text", "這次練習：" + html.goal));
        const preview = makeEl("div", "ls-parchment-pane ls-boss-board");
        preview.textContent = "（公告板目前空白… 等待正確 HTML 修復）";
        const fb = createFeedbackBox(html.hints);
        const choices = html.board.options;
        const row = makeEl("div", "ls-opt-stack");
        choices.forEach(ch => {
          const b = makeEl("button", "ls-opt-btn ls-code-choice", ch.label);
          b.type = "button";
          b.dataset.bossHtml = ch.id;
          b.onclick = () => {
            if (isPhaseDone(2)) return;
            if (html.board.isAnswer(ch.label)) {
              b.classList.add("is-correct");
              renderSafeDom(ch.label, preview);
              preview.classList.add("is-lit");
              row.querySelectorAll("button").forEach(x => { x.disabled = true; });
              hitOnce(2, "互動階段三：HTML 修復封印完成");
              fb.ok(ch.why);
            } else {
              b.classList.add("is-wrong");
              setTimeout(() => b.classList.remove("is-wrong"), 400);
              fb.wrong(ch.why);
            }
          };
          row.appendChild(b);
        });
        if (isPhaseDone(2)) {
          renderSafeDom(choices[1].label, preview);
          preview.classList.add("is-lit");
          fb.ok("公告板已重新亮起！本階段已完成封印（−40 HP）。");
        }
        pWrap.append(fb.el, preview, row);
        body.appendChild(pWrap);
      }
    }

    render();
  }

  window.LessonEngine = {
    STUDENT_KEY,
    ALLOWED_TAGS: Array.from(ALLOWED_TAGS),
    mountRoom,
    mountBoss,
    BOSS_BANK,
    sanitizeHtml,
    renderSafeDom,
    readStudentState,
    markStudentComplete,
    parseUrlParts
  };
})();
