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
      const st = box.closest(".ls-stage");
      if (st) st.scrollTop = 0; else box.scrollIntoView?.({ block: "nearest" });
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
        const st = box.closest(".ls-stage");
        if (st) st.scrollTop = 0; else box.scrollIntoView?.({ block: "nearest" });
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

  /* --- pro-01 城門：誰在向遠方要東西 --- */
  function buildPro01(room) {
    const sortItems = [
      { id: "video", label: "看線上影片", icon: "🎬", target: "remote", why: "影片檔太大，平常住在遠方影音伺服器裡，需要上網抓下來播。" },
      { id: "weather", label: "查今天天氣", icon: "🌤️", target: "remote", why: "天氣每秒都在變，手機必須連網向氣象伺服器要最新資料。" },
      { id: "chat", label: "傳即時訊息", icon: "💬", target: "remote", why: "訊息要透過遠方伺服器轉交給朋友的裝置。" },
      { id: "calc", label: "離線計算機", icon: "🧮", target: "local", why: "加減乘除只要手機裡的處理器算就好，完全不必上網！" },
      { id: "torch", label: "手電筒", icon: "🔦", target: "local", why: "直接開關手機自己的閃光燈硬體，不用向遠方要任何資料。" },
      { id: "photo", label: "已下載照片", icon: "🖼️", target: "local", why: "已經存在手機相簿裡了，飛航模式也能隨時打開看。" }
    ];
    const pairs = [
      { id: "map", app: "地圖 App", icon: "🗺️", need: "即時路線", why: "地圖需要向遠方要「即時路線」與路況。" },
      { id: "media", app: "影音 App", icon: "📺", need: "影片檔案", why: "影音 App 要向遠方伺服器領取「影片檔案」串流。" },
      { id: "msg", app: "通訊 App", icon: "✉️", need: "新留言", why: "通訊 App 要向遠方伺服器詢問有沒有「新留言」。" }
    ];

    return {
      renderStep(step, container, ctx) {
        if (step === 0) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-story", room.story));
          const row = makeEl("div", "ls-compare-grid");
          const c1 = makeEl("button", "ls-choice-card");
          c1.type = "button";
          c1.innerHTML = `<div class="ls-big-ico">🧮</div><b>離線計算機</b><span>拔掉網路也能用</span>`;
          const c2 = makeEl("button", "ls-choice-card");
          c2.type = "button";
          c2.innerHTML = `<div class="ls-big-ico">🌤️</div><b>查今天天氣</b><span>得上網問遠方伺服器</span>`;
          row.append(c1, c2);
          wrap.appendChild(makeEl("p", "ls-q", "猜猜看：斷線之夜時，哪一個依然能打開使用？"));
          const fb = createFeedbackBox(room.progressiveHints, on => wrap.classList.toggle("ls-hint-glow", on));
          fb.info("點一張卡片試試看！");
          wrap.appendChild(fb.el);
          wrap.appendChild(row);
          c1.onclick = () => {
            c1.classList.add("is-correct");
            c2.classList.remove("is-correct");
            fb.ok("答對了！計算機靠自己運算就能用；查天氣與看影片才要向遠方伺服器要資料。");
            ctx.markReady(0);
          };
          c2.onclick = () => {
            c2.classList.add("is-wrong");
            setTimeout(() => c2.classList.remove("is-wrong"), 450);
            fb.wrong("天氣資料住在遠方伺服器，斷線就拿不到最新預報！試試看另一張。");
          };
          // 保留教師投影「揭曉」按鈕以相容課堂帶領與既有回歸測試
          wrap.appendChild(ctx.teacherRevealBlock());
          container.appendChild(wrap);
          return;
        }
        if (step === 1) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "點一張卡片，再點「本機自己算」或「向遠方要資料」分類！"));
          const fb = createFeedbackBox(room.progressiveHints, on => wrap.classList.toggle("ls-hint-glow", on));
          const placed = new Map();
          let selected = null;
          const pool = makeEl("div", "ls-chip-pool");
          const buckets = makeEl("div", "ls-bucket-grid");
          const bLocal = makeBucket("local", "📱 本機自己算", "沒網路也能用");
          const bRemote = makeBucket("remote", "🌐 向遠方要資料", "要連網問伺服器");
          function makeBucket(key, title, sub) {
            const b = makeEl("button", "ls-bucket");
            b.type = "button";
            b.dataset.bucket = key;
            b.appendChild(makeEl("b", "", title));
            b.appendChild(makeEl("span", "ls-bucket-sub", sub));
            const list = makeEl("div", "ls-bucket-items");
            b.appendChild(list);
            b.onclick = () => {
              if (!selected) {
                fb.info("先點上方一張卡片，再點這個籃子放入！");
                return;
              }
              const item = sortItems.find(x => x.id === selected);
              if (item.target === key) {
                placed.set(item.id, key);
                selected = null;
                render();
                fb.ok(`「${item.label}」分對了！${item.why}`);
                if (placed.size === sortItems.length) {
                  fb.ok("太棒了！6 張卡片全部歸類正確，可以去點亮城門火炬了。");
                  ctx.markReady(1);
                }
              } else {
                const wrongHint = key === "remote"
                  ? `「${item.label}」不需要連網！${item.why}`
                  : `「${item.label}」只靠手機拿不到最新內容！${item.why}`;
                fb.wrong(wrongHint);
              }
            };
            return { el: b, list };
          }
          function render() {
            pool.textContent = "";
            bLocal.list.textContent = "";
            bRemote.list.textContent = "";
            sortItems.forEach(item => {
              const p = placed.get(item.id);
              if (p) {
                const tag = makeEl("span", "ls-placed-chip", `${item.icon} ${item.label}`);
                (p === "local" ? bLocal.list : bRemote.list).appendChild(tag);
              } else {
                const btn = makeEl("button", "ls-card-btn" + (selected === item.id ? " is-selected" : ""), `${item.icon} ${item.label}`);
                btn.type = "button";
                btn.dataset.item = item.id;
                btn.onclick = () => { selected = item.id; render(); fb.info(`已選「${item.label}」，請點下方對應的籃子！`); };
                pool.appendChild(btn);
              }
            });
          }
          buckets.append(bLocal.el, bRemote.el);
          wrap.append(fb.el, pool, buckets);
          render();
          container.appendChild(wrap);
          return;
        }
        if (step === 2) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "點 App 卡片，再點它向遠方要的東西，點亮 3 支城門火炬！"));
          const torches = makeEl("div", "ls-torch-row");
          const torchEls = [0, 1, 2].map(i => {
            const t = makeEl("div", "ls-torch", "🔥");
            t.appendChild(makeEl("span", "", `火炬 ${i + 1}`));
            torches.appendChild(t);
            return t;
          });
          const fb = createFeedbackBox({
            where: "看 App 平常畫面上顯示的是路線、影片，還是朋友的文字？",
            how: "把 App 與它最主要從伺服器拿回來的「資料種類」連在一起。",
            example: "另一個例子：「天氣 App」向遠方要「氣溫與降雨機率」。"
          }, on => wrap.classList.toggle("ls-hint-glow", on));
          const done = new Set();
          let selApp = null;
          const grid = makeEl("div", "ls-match-grid");
          const leftCol = makeEl("div", "ls-match-col");
          const rightCol = makeEl("div", "ls-match-col");
          const shuffled = [pairs[2], pairs[0], pairs[1]];
          function render() {
            leftCol.textContent = "";
            rightCol.textContent = "";
            torchEls.forEach((t, i) => t.classList.toggle("is-lit", i < done.size));
            pairs.forEach(p => {
              const b = makeEl("button", "ls-card-btn" + (selApp === p.id ? " is-selected" : "") + (done.has(p.id) ? " is-done" : ""), `${p.icon} ${p.app}`);
              b.type = "button";
              b.dataset.app = p.id;
              b.disabled = done.has(p.id);
              b.onclick = () => { selApp = p.id; render(); fb.info(`已選「${p.app}」，請點右邊它要的東西！`); };
              leftCol.appendChild(b);
            });
            shuffled.forEach(n => {
              const b = makeEl("button", "ls-target-btn" + (done.has(n.id) ? " is-done" : ""), `📦 ${n.need}`);
              b.type = "button";
              b.dataset.need = n.id;
              b.disabled = done.has(n.id);
              b.onclick = () => {
                if (!selApp) { fb.info("先點左邊的 App，再點右邊的資料喔！"); return; }
                const picked = pairs.find(x => x.id === selApp);
                if (selApp === n.id) {
                  done.add(n.id);
                  selApp = null;
                  render();
                  fb.ok(`火炬亮起！${n.why}`);
                  if (done.size === pairs.length) {
                    fb.ok("三支城門火炬全數點亮！公告之旅正式出發。");
                    ctx.markReady(2);
                  }
                } else {
                  fb.wrong(`「${picked.app}」主要不是向遠方要「${n.need}」喔！想想打開 ${picked.app} 最想看到什麼？`);
                }
              };
              rightCol.appendChild(b);
            });
          }
          grid.append(leftCol, rightCol);
          wrap.append(fb.el, torches, grid);
          render();
          container.appendChild(wrap);
          return;
        }
        renderRewardStep(room, container, ctx, {
          hasTeacherTasks: true,
          extra: `<details class="ls-details" open><summary>課堂規則備忘（點擊收合）</summary><p>${esc(room.reveal)}</p><p><b>基本任務：</b>${esc(room.basic)}<br><b>挑戰任務：</b>${esc(room.challenge)}</p></details>`
        });
      }
    };
  }

  /* --- pro-02 信使大廳：用戶端與伺服器（不混入 DNS） --- */
  function buildPro02(room) {
    const cards = [
      { id: "req", label: "「請給我今天的公告」", dir: "to-server", why: "這是瀏覽器主動開口向伺服器要公告，屬於「請求」。" },
      { id: "res", label: "「這是公告內容」", dir: "to-client", why: "這是伺服器處理完畢後交回給瀏覽器的資料，屬於「回應」。" }
    ];
    const breaks = [
      { id: "b1", text: "學生按下按鈕，但網路線拔掉了，信封根本沒離開瀏覽器。", ans: "req", opts: [["req", "請求沒寄出"], ["srv", "伺服器沒回應"], ["ok", "回應順利送達"]], why: "斷線時瀏覽器連門都出不去，問題卡在「請求沒寄出」。" },
      { id: "b2", text: "信封順利送到伺服器，但伺服器當機睡著了，一直沒寄回信。", ans: "srv", opts: [["req", "請求沒寄出"], ["srv", "伺服器沒回應"], ["ok", "回應順利送達"]], why: "伺服器有收到但沒有送回答案，卡在「伺服器沒回應」。" },
      { id: "b3", text: "伺服器馬上裝好公告寄回瀏覽器，畫面亮起了今天的公告！", ans: "ok", opts: [["req", "請求沒寄出"], ["srv", "伺服器沒回應"], ["ok", "回應順利送達"]], why: "從請求到回應完整走通，這就是「回應順利送達」。" }
    ];
    return {
      renderStep(step, container, ctx) {
        if (step === 0) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-story", room.story));
          wrap.appendChild(makeEl("p", "ls-q", "外送點餐比喻：點「顧客送出訂單」與「外送員送來餐點」看看哪一步像請求、哪一步像回應！"));
          const row = makeEl("div", "ls-compare-grid");
          const a = makeEl("button", "ls-choice-card");
          a.type = "button";
          a.innerHTML = `<div class="ls-big-ico">📱</div><b>顧客按下點餐</b><span>主動開口要東西</span>`;
          const b = makeEl("button", "ls-choice-card");
          b.type = "button";
          b.innerHTML = `<div class="ls-big-ico">🍱</div><b>外送員送來便當</b><span>把結果交回來</span>`;
          const msg = makeEl("div", "ls-feedback", "兩張都點點看，記住誰問誰答！");
          let seen = 0;
          a.onclick = () => { a.classList.add("is-correct"); seen |= 1; msg.className = "ls-feedback is-ok"; msg.textContent = "✓ 「點餐」＝瀏覽器發出【請求 Request】！"; if (seen === 3) ctx.markReady(0); };
          b.onclick = () => { b.classList.add("is-correct"); seen |= 2; msg.className = "ls-feedback is-ok"; msg.textContent = "✓ 「送餐」＝伺服器送回【回應 Response】！"; if (seen === 3) ctx.markReady(0); };
          row.append(a, b);
          wrap.append(msg, row, ctx.teacherRevealBlock());
          container.appendChild(wrap);
          return;
        }
        if (step === 1) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "把兩封信放到正確方向的箭頭上，讓信封真的飛起來！"));
          const fb = createFeedbackBox(room.progressiveHints, on => wrap.classList.toggle("ls-hint-glow", on));
          const placed = {};
          let selected = null;
          const stage = makeEl("div", "ls-flow-stage");
          const clientBox = makeEl("div", "ls-node", "💻\n瀏覽器\n(用戶端)");
          const lanes = makeEl("div", "ls-lanes");
          const laneReq = makeLane("to-server", "請求 →");
          const laneRes = makeLane("to-client", "← 回應");
          const serverBox = makeEl("div", "ls-node", "🏰\n伺服器\n(公告室)");
          const env = makeEl("div", "ls-envelope hidden", "✉️");
          stage.append(clientBox, lanes, serverBox, env);
          lanes.append(laneReq.el, laneRes.el);

          function makeLane(dir, label) {
            const el = makeEl("button", "ls-lane");
            el.type = "button";
            el.dataset.dir = dir;
            el.appendChild(makeEl("span", "ls-lane-label", label));
            const slot = makeEl("span", "ls-lane-slot", "點此放入信封");
            el.appendChild(slot);
            el.onclick = () => {
              if (!selected) { fb.info("先點下方一封信，再點箭頭方向！"); return; }
              const c = cards.find(x => x.id === selected);
              if (c.dir === dir) {
                placed[c.id] = true;
                slot.textContent = "✓ " + c.label;
                el.classList.add("is-correct");
                selected = null;
                renderPool();
                playEnvelope(dir);
                fb.ok(c.why);
                if (placed.req && placed.res) {
                  fb.ok("雙向溝通打通！信使大廳的請求與回應都順利往返了。");
                  ctx.markReady(1);
                }
              } else {
                const msg = dir === "to-server"
                  ? "去程是瀏覽器「要東西」，但這句已經是公告答案了，應放回程！"
                  : "回程是伺服器「送回答案」，但這句還在開口討公告，應放去程！";
                fb.wrong(msg);
              }
            };
            return { el, slot };
          }
          function playEnvelope(dir) {
            env.classList.remove("hidden", "fly-right", "fly-left");
            void env.offsetWidth;
            env.classList.add(dir === "to-server" ? "fly-right" : "fly-left");
          }
          const pool = makeEl("div", "ls-chip-pool");
          function renderPool() {
            pool.textContent = "";
            cards.forEach(c => {
              if (placed[c.id]) return;
              const b = makeEl("button", "ls-card-btn" + (selected === c.id ? " is-selected" : ""), "✉️ " + c.label);
              b.type = "button";
              b.dataset.msg = c.id;
              b.onclick = () => { selected = c.id; renderPool(); fb.info(`已拿起${c.label}，請點上方正確方向的箭頭！`); };
              pool.appendChild(b);
            });
          }
          wrap.append(fb.el, stage, pool);
          renderPool();
          container.appendChild(wrap);
          return;
        }
        if (step === 2) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "斷點偵測：讀一讀 3 個狀況，判斷卡在哪一段！"));
          const fb = createFeedbackBox({
            where: "看最後是誰沒有把信寄出去，還是已經順利送回畫面？",
            how: "瀏覽器出不去＝請求沒寄出；伺服器沒動靜＝伺服器沒回應；看見公告＝順利送達。",
            example: "另一個例子：手機開了飛航模式按搜尋，連信都寄不出，所以是「請求沒寄出」。"
          }, on => wrap.classList.toggle("ls-hint-glow", on));
          const list = makeEl("div", "ls-quiz-list");
          const solved = new Set();
          breaks.forEach((bk, idx) => {
            const card = makeEl("div", "ls-quiz-card");
            card.dataset.break = bk.id;
            card.appendChild(makeEl("p", "ls-quiz-text", `狀況 ${idx + 1}：${bk.text}`));
            const row = makeEl("div", "ls-btn-row");
            bk.opts.forEach(([val, text]) => {
              const btn = makeEl("button", "ls-opt-btn", text);
              btn.type = "button";
              btn.dataset.val = val;
              btn.onclick = () => {
                if (solved.has(bk.id)) return;
                if (val === bk.ans) {
                  solved.add(bk.id);
                  btn.classList.add("is-correct");
                  card.classList.add("is-done");
                  row.querySelectorAll("button").forEach(x => { x.disabled = true; });
                  fb.ok(bk.why);
                  if (solved.size === breaks.length) {
                    fb.ok("三段斷點全數辨認完成！你已是信使大廳達人。");
                    ctx.markReady(2);
                  }
                } else {
                  btn.classList.add("is-wrong");
                  setTimeout(() => btn.classList.remove("is-wrong"), 400);
                  fb.wrong(`不是「${text}」喔！再讀一次關鍵句，判斷信封究竟停在哪裡。`);
                }
              };
              row.appendChild(btn);
            });
            card.appendChild(row);
            list.appendChild(card);
          });
          wrap.append(fb.el, list);
          container.appendChild(wrap);
          return;
        }
        renderRewardStep(room, container, ctx);
      }
    };
  }

  /* --- pro-03 地圖室：網址結構與 DNS --- */
  function buildPro03(room) {
    const urls = (window.PROLOGUE && window.PROLOGUE.urls) || [
      "https://school.example.org/news",
      "https://library.example.org/books/web.html",
      "https://school.example.org/search?q=castle"
    ];
    return {
      renderStep(step, container, ctx) {
        if (step === 0) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-story", room.story));
          wrap.appendChild(makeEl("p", "ls-q", "信封上只寫「school.example.org」找不到門！點擊模擬通訊錄查出它的 IP 位址。"));
          const dnsBox = makeEl("div", "ls-dns-box");
          const envLine = makeEl("div", "ls-dns-env", "✉️ 收件人：school.example.org（IP：尚未查到 ❓）");
          const btn = makeEl("button", "primary ls-dns-btn", "📖 查詢模擬 DNS 通訊錄");
          btn.type = "button";
          const table = makeEl("div", "ls-dns-result hidden");
          table.innerHTML = `<table class="ls-table"><thead><tr><th>網域名稱（好記名字）</th><th>IP 位址（門牌數字）</th></tr></thead><tbody><tr class="is-hit"><td>school.example.org</td><td><b>203.0.113.10</b></td></tr><tr><td>library.example.org</td><td>203.0.113.20</td></tr></tbody></table>`;
          const msg = makeEl("div", "ls-feedback", "信使不懂英文名字，得靠 DNS 通訊錄翻成門牌 IP！");
          btn.onclick = () => {
            envLine.textContent = "✉️ 收件人：school.example.org → IP：203.0.113.10 ✓";
            envLine.classList.add("is-correct");
            table.classList.remove("hidden");
            btn.disabled = true;
            btn.textContent = "✓ 已取得 IP 位址";
            msg.className = "ls-feedback is-ok";
            msg.textContent = "✓ 查到了！DNS 就像網路世界的通訊錄，把網域翻成 IP 位址 203.0.113.10。";
            ctx.markReady(0);
          };
          dnsBox.append(envLine, btn, table);
          wrap.append(msg, dnsBox, ctx.teacherRevealBlock());
          container.appendChild(wrap);
          return;
        }
        if (step === 1) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "網址解剖檯（免手打！）：先點標籤顏色筆，再點網址對應區塊。"));
          const fb = createFeedbackBox(room.progressiveHints, on => wrap.classList.toggle("ls-hint-glow", on));
          const roles = [
            { key: "protocol", label: "協定", cls: "tok-protocol" },
            { key: "host", label: "網域", cls: "tok-host" },
            { key: "path", label: "路徑", cls: "tok-path" },
            { key: "query", label: "查詢參數", cls: "tok-query" }
          ];
          let brush = "protocol";
          const brushBar = makeEl("div", "ls-brush-bar");
          const brushBtns = roles.map(r => {
            const b = makeEl("button", "ls-brush-btn " + r.cls, r.label);
            b.type = "button";
            b.dataset.brush = r.key;
            b.onclick = () => { brush = r.key; updateBrushes(); fb.info(`已拿起「${r.label}」畫筆，請點網址裡屬於「${r.label}」的區塊！`); };
            brushBar.appendChild(b);
            return b;
          });
          function updateBrushes() {
            brushBtns.forEach(b => b.classList.toggle("is-selected", b.dataset.brush === brush));
          }
          updateBrushes();

          const urlList = makeEl("div", "ls-url-bench");
          let totalParts = 0;
          let solvedParts = 0;
          urls.forEach((raw, ui) => {
            const parts = parseUrlParts(raw);
            totalParts += parts.length;
            const row = makeEl("div", "ls-url-card");
            row.appendChild(makeEl("span", "ls-url-idx", `網址 ${ui + 1}`));
            const line = makeEl("div", "ls-token-line");
            parts.forEach(part => {
              const btn = makeEl("button", "ls-token", part.text);
              btn.type = "button";
              btn.dataset.urlIdx = String(ui);
              btn.dataset.partKey = part.key;
              btn.onclick = () => {
                if (btn.classList.contains("is-colored")) return;
                if (brush === part.key) {
                  solvedParts++;
                  btn.classList.add("is-colored", "tok-" + part.key);
                  btn.title = part.label;
                  const roleName = roles.find(x => x.key === part.key).label;
                  fb.ok(`「${part.text}」就是【${roleName}】！`);
                  if (solvedParts === totalParts) {
                    fb.ok("3 個網址全部解剖完成！連 ?q=castle 查詢參數也抓到了。");
                    ctx.markReady(1);
                  }
                } else {
                  const chosen = roles.find(x => x.key === brush).label;
                  const whyMap = {
                    protocol: "協定在 :// 前面（像是 https://）。",
                    host: "網域在 :// 後面、第一個單斜線 / 之前。",
                    path: "路徑從網域後的 / 開始，到 ? 之前結束。",
                    query: "查詢參數是問號 ? 後面的額外條件。"
                  };
                  fb.wrong(`「${part.text}」不是【${chosen}】喔！提醒：${whyMap[brush]}`);
                }
              };
              line.appendChild(btn);
            });
            row.appendChild(line);
            urlList.appendChild(row);
          });
          wrap.append(fb.el, brushBar, urlList);
          container.appendChild(wrap);
          return;
        }
        if (step === 2) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "識破假網址！這個釣魚連結真正屬於哪一個網域？"));
          wrap.appendChild(makeEl("div", "ls-fake-url", "https://school.example.org.prize.example/login"));
          const fb = createFeedbackBox({
            where: "把視線移到第一個單斜線 / 的「左邊最後兩三段」。",
            how: "真正的主人網域在 / 的緊鄰左邊！前面加上 school.example.org 只是障眼法子網域。",
            example: "另一個例子：https://bank.example.org.fake.example/pay 的真正網域是 fake.example。"
          }, on => wrap.classList.toggle("ls-hint-glow", on));
          const opts = [
            { id: "fake-school", label: "school.example.org（真的學校網站）", ok: false, why: "這是詐騙者故意寫在前面的障眼法子網域！真正網域要看 / 左邊最後段。" },
            { id: "real-prize", label: "prize.example（陌生中獎網域）", ok: true, why: "識破成功！在第一個 / 之前的最後主網域是 prize.example，點下去就會連到陌生網站！" },
            { id: "login", label: "/login（路徑才是網域）", ok: false, why: "/login 在斜線後面，那是「路徑」不是網站主人喔！" }
          ];
          const row = makeEl("div", "ls-opt-stack");
          opts.forEach(o => {
            const b = makeEl("button", "ls-opt-btn", o.label);
            b.type = "button";
            b.dataset.fakeOpt = o.id;
            b.onclick = () => {
              if (o.ok) {
                b.classList.add("is-correct");
                row.querySelectorAll("button").forEach(x => { x.disabled = true; });
                fb.ok(o.why);
                ctx.markReady(2);
              } else {
                b.classList.add("is-wrong");
                setTimeout(() => b.classList.remove("is-wrong"), 400);
                fb.wrong(o.why);
              }
            };
            row.appendChild(b);
          });
          wrap.append(fb.el, row);
          container.appendChild(wrap);
          return;
        }
        renderRewardStep(room, container, ctx);
      }
    };
  }

  /* --- pro-04 分揀室：HTTP 狀態碼 --- */
  function buildPro04(room) {
    const letters = [
      { id: "l200", code: "2xx", ans: "200", text: "「公告找到了，完整內容馬上送到！」", why: "成功找到並回傳內容，蓋綠章 200（2xx 成功）。" },
      { id: "l301", code: "3xx", ans: "301", text: "「公告欄搬家了，請改走新走廊轉過去。」", why: "網頁永久搬家轉址，蓋藍章 301（3xx 轉址）。" },
      { id: "l403", code: "4xx", ans: "403", text: "「門存在，但你沒有通行證不准進入！」", why: "伺服器聽懂了但拒絕存取（權限不足），蓋黃章 403（4xx 請求端問題）。" },
      { id: "l404", code: "4xx", ans: "404", text: "「你寫的路徑 /noce 拼錯了，查無這份公告。」", why: "找不到你請求的路徑，先檢查自己打的網址，蓋黃章 404！" },
      { id: "l500", code: "5xx", ans: "500", text: "「伺服器收到信了，但內部程式出錯，回信說處理失敗！」", why: "伺服器有收到也能回信，但內部程式出錯了，蓋紅章 500（5xx）。有收到 500 代表伺服器還能回信；完全沒回信才是斷線或當機。" }
    ];
    const stamps = [
      { code: "200", cls: "st-2xx", label: "200 成功" },
      { code: "301", cls: "st-3xx", label: "301 轉址" },
      { code: "403", cls: "st-4xx", label: "403 沒權限" },
      { code: "404", cls: "st-4xx", label: "404 找不到" },
      { code: "500", cls: "st-5xx", label: "500 內部出錯" }
    ];

    return {
      renderStep(step, container, ctx) {
        if (step === 0) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-story", room.story));
          wrap.appendChild(makeEl("p", "ls-q", "先看郵戳口訣卡，點每一張顏色卡記住它的意思！"));
          const grid = makeEl("div", "ls-stamp-guide");
          const defs = [
            ["st-2xx", "2xx 綠", "成功拿到資料（例：200）"],
            ["st-3xx", "3xx 藍", "搬家轉址（例：301）"],
            ["st-4xx", "4xx 黃", "找不到或沒權限（先檢查請求：403/404）"],
            ["st-5xx", "5xx 紅", "伺服器收到但內部出錯（例：500）"]
          ];
          const guideMsg = makeEl("div", "ls-feedback", "請點完 4 張口訣卡（0 / 4），記住顏色意義後解鎖郵局分揀機！");
          let seen = 0;
          defs.forEach(([cls, head, body], i) => {
            const c = makeEl("button", "ls-guide-card " + cls);
            c.type = "button";
            c.appendChild(makeEl("b", "", head));
            c.appendChild(makeEl("span", "", body));
            c.onclick = () => {
              c.classList.add("is-correct");
              seen |= (1 << i);
              const count = ((seen & 1) ? 1 : 0) + ((seen & 2) ? 1 : 0) + ((seen & 4) ? 1 : 0) + ((seen & 8) ? 1 : 0);
              if (count === 4) {
                guideMsg.className = "ls-feedback is-ok";
                guideMsg.textContent = "✓ 4 張口訣卡都讀完了！注意：收到 500 代表伺服器還能回信，完全沒回信才是斷線或當機。";
                ctx.markReady(0);
              } else {
                guideMsg.textContent = `已點選 ${count} / 4 張口訣卡，繼續點完剩下的顏色卡！`;
              }
            };
            grid.appendChild(c);
          });
          wrap.append(guideMsg, grid, ctx.teacherRevealBlock());
          container.appendChild(wrap);
          return;
        }
        if (step === 1) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "信使郵局分揀機：先讀目前這封信，再蓋上正確郵戳！"));
          const fb = createFeedbackBox(room.progressiveHints, on => wrap.classList.toggle("ls-hint-glow", on));
          let idx = 0;
          const letterCard = makeEl("div", "ls-letter-card");
          const prog = makeEl("div", "ls-letter-prog");
          const body = makeEl("p", "ls-letter-text");
          const stampRow = makeEl("div", "ls-stamp-row");
          letterCard.append(prog, body);

          function renderLetter() {
            if (idx >= letters.length) {
              prog.textContent = "分揀完成 5 / 5";
              body.textContent = "🎉 全部 5 封狀況信都蓋好正確郵戳了！";
              stampRow.querySelectorAll("button").forEach(b => { b.disabled = true; });
              ctx.markReady(1);
              return;
            }
            const cur = letters[idx];
            prog.textContent = `信件 ${idx + 1} / ${letters.length}`;
            body.textContent = cur.text;
          }
          stamps.forEach(st => {
            const b = makeEl("button", "ls-stamp-btn " + st.cls, st.label);
            b.type = "button";
            b.dataset.stamp = st.code;
            b.onclick = () => {
              if (idx >= letters.length) return;
              const cur = letters[idx];
              if (st.code === cur.ans) {
                fb.ok(`蓋章 ${st.code} 正確！${cur.why}`);
                idx++;
                renderLetter();
              } else {
                const detail = st.code === "403" ? "403 是「有這個門但沒權限」。"
                  : st.code === "404" ? "404 是「網址或檔案找不到」。"
                  : st.code === "301" ? "301 是「已經搬家要轉去別處」。"
                  : st.code === "500" ? "500 是「伺服器收到請求，但內部程式出錯」。"
                  : "200 是「順利找到並成功送達」。";
                fb.wrong(`蓋 ${st.code} 不太對喔！${detail} 再讀一次信件內容。`);
              }
            };
            stampRow.appendChild(b);
          });
          wrap.append(fb.el, letterCard, stampRow);
          renderLetter();
          container.appendChild(wrap);
          return;
        }
        if (step === 2) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "離線模擬 Network 清單：點黃章 404 失敗請求（瀏覽器工具常標紅），選對修正路徑重送！"));
          const fb = createFeedbackBox({
            where: "看清單裡 404 那一列的路徑：/noce 少打了一個字母。",
            how: "404 通常是我們自己請求的路徑拼錯，改成正確拼字就會變綠 200！",
            example: "另一個例子：/hom 拼錯會 404，修正為 /home 重送就變綠 200。"
          }, on => wrap.classList.toggle("ls-hint-glow", on));
          const net = makeEl("div", "ls-net-table");
          net.innerHTML = `<div class="ls-net-head"><span>請求路徑</span><span>類型</span><span>狀態碼</span></div>
            <div class="ls-net-row is-ok"><span>/style.css</span><span>css</span><span class="badge-200">200</span></div>`;
          const badRow = makeEl("button", "ls-net-row is-err");
          badRow.type = "button";
          badRow.dataset.net = "bad";
          badRow.innerHTML = `<span>/noce</span><span>document</span><span class="badge-404">404</span>`;
          const fixBox = makeEl("div", "ls-fix-box hidden");
          fixBox.appendChild(makeEl("p", "", "找到問題了！路徑 /noce 找不到，要改成哪一個重送？"));
          const opts = [
            ["/noce", false, "還是原本拼錯的 /noce，重送一樣 404 喔！"],
            ["/notice", true, "修正為 /notice 重送成功！狀態碼從 404 變成綠字 200。"],
            ["/500", false, "/500 不是公告路徑，也不需要手動改數字！"]
          ];
          const optRow = makeEl("div", "ls-btn-row");
          opts.forEach(([path, ok, why]) => {
            const b = makeEl("button", "ls-opt-btn", "重送 " + path);
            b.type = "button";
            b.dataset.fixPath = path;
            b.onclick = () => {
              if (ok) {
                badRow.className = "ls-net-row is-ok";
                badRow.innerHTML = `<span>/notice</span><span>document</span><span class="badge-200">200</span>`;
                optRow.querySelectorAll("button").forEach(x => { x.disabled = true; });
                fb.ok(why);
                ctx.markReady(2);
              } else {
                fb.wrong(why);
              }
            };
            optRow.appendChild(b);
          });
          fixBox.appendChild(optRow);
          badRow.onclick = () => {
            fixBox.classList.remove("hidden");
            fb.info("已選取 404 失敗請求，請在下方選正確路徑重送！");
          };
          net.appendChild(badRow);
          wrap.append(fb.el, net, fixBox);
          container.appendChild(wrap);
          return;
        }
        renderRewardStep(room, container, ctx, {
          hasTeacherTasks: true,
          extra: `<details class="ls-details"><summary>電腦教室 F12 加分題（折疊延伸）</summary><p><b>基本：</b>${esc(room.basic)}<br><b>挑戰：</b>${esc(room.challenge)}</p></details>`
        });
      }
    };
  }

  /* --- pro-05 回信室：HTML 文字變畫面（安全白名單預覽沙盒） --- */
  function buildPro05(room) {
    return {
      renderStep(step, container, ctx) {
        if (step === 0) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-story", room.story));
          wrap.appendChild(makeEl("p", "ls-q", "點切換鈕，看看同一段 HTML「純文字」怎麼變成「瀏覽器畫面」！"));
          const toggleRow = makeEl("div", "ls-btn-row");
          const bRaw = makeEl("button", "ls-opt-btn is-selected", "純文字 HTML");
          const bRen = makeEl("button", "ls-opt-btn", "瀏覽器渲染畫面");
          bRaw.type = bRen.type = "button";
          const pair = makeEl("div", "ls-html-compare");
          pair.dataset.focus = "raw";
          const rawPane = makeEl("pre", "ls-code-pane", "<h1>雲城公告</h1>\n<p>信使驛站今天恢復連線！</p>\n<ul>\n  <li>記得檢查網址</li>\n  <li>看到 200 代表成功</li>\n</ul>");
          const renPane = makeEl("div", "ls-parchment-pane");
          renderSafeDom(rawPane.textContent, renPane);
          const msg = makeEl("div", "ls-feedback", "點「瀏覽器渲染畫面」，親眼看看純文字 HTML 怎麼畫成公告板！");
          bRaw.onclick = () => {
            bRaw.classList.add("is-selected"); bRen.classList.remove("is-selected");
            pair.dataset.focus = "raw";
            msg.className = "ls-feedback";
            msg.textContent = "目前對焦在「純文字 HTML」：尖括號只是給瀏覽器讀的指令。";
          };
          bRen.onclick = () => {
            bRen.classList.add("is-selected"); bRaw.classList.remove("is-selected");
            pair.dataset.focus = "render";
            msg.className = "ls-feedback is-ok";
            msg.textContent = "✓ 看到了！瀏覽器依照成對標籤，把 HTML 文字畫成大標題、段落與清單！";
            ctx.markReady(0);
          };
          pair.append(rawPane, renPane);
          toggleRow.append(bRaw, bRen);
          wrap.append(toggleRow, msg, pair, ctx.teacherRevealBlock());
          container.appendChild(wrap);
          return;
        }
        if (step === 1) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "標籤找碴：這行 HTML 哪裡寫錯了，讓整頁都變成大標題？"));
          const fb = createFeedbackBox(room.progressiveHints, on => wrap.classList.toggle("ls-hint-glow", on));
          const codeLine = makeEl("div", "ls-bug-line");
          const p1 = makeBugBtn("<h1>", false, "開頭的 <h1> 寫法正確！要檢查的是結尾那一個標籤。");
          const p2 = makeBugBtn("我的小站", false, "中間是純文字內容，問題不在文字，而在標籤符號喔！");
          const p3 = makeBugBtn("<h1>", true, "抓到蟲了！結尾漏了斜線 /，應該寫成 </h1> 才算把標題關起來！");
          p3.dataset.bug = "closing";
          function makeBugBtn(txt, isBug, why) {
            const b = makeEl("button", "ls-bug-tok", txt);
            b.type = "button";
            b.onclick = () => {
              if (isBug) {
                b.classList.add("is-correct");
                b.textContent = "</h1> ✓";
                p1.disabled = p2.disabled = p3.disabled = true;
                fb.ok(why);
                ctx.markReady(1);
              } else {
                b.classList.add("is-wrong");
                setTimeout(() => b.classList.remove("is-wrong"), 400);
                fb.wrong(why);
              }
            };
            return b;
          }
          codeLine.append(p1, p2, p3);
          wrap.append(fb.el, codeLine);
          container.appendChild(wrap);
          return;
        }
        if (step === 2) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "雲城回信工坊：點積木插入或直接修改，右側羊皮紙即時安全預覽！"));
          const fb = createFeedbackBox({
            where: "看下方打勾清單，還缺哪一個標籤還沒亮燈？",
            how: "至少要有一組 <h1>標題</h1> 和一組 <p>說明文字</p>，並填入自己的字。",
            example: "另一個例子：<h1>星光小隊</h1>\n<p>我覺得伺服器像郵局，因為會回信。</p>"
          }, on => wrap.classList.toggle("ls-hint-glow", on));

          const blocks = makeEl("div", "ls-block-bar");
          const area = makeEl("textarea", "ls-editor");
          area.id = ctx.isStudent ? "lessonCode" : "teacherLessonCode";
          area.rows = 5;
          area.setAttribute("aria-label", "回信 HTML 編輯器");
          area.value = "<h1></h1>\n<p>我覺得伺服器像＿＿，因為＿＿。</p>";

          const insertSpecs = [
            ["+ <h1>標題</h1>", "<h1>我的雲城暱稱</h1>"],
            ["+ <p>因為…</p>", "<p>我覺得伺服器像圖書館員，因為會找出我要的資料。</p>"],
            ["+ <ul><li>清單</li></ul>", "<ul>\n  <li>先查 DNS 找地址</li>\n  <li>收到 200 就成功</li>\n</ul>"],
            ["✨ 範例一鍵填入", "<h1>星河見習生</h1>\n<p>我覺得伺服器像郵局櫃檯，因為收到請求就會回信。</p>\n<ul>\n  <li>2xx 代表成功</li>\n  <li>4xx 先檢查自己</li>\n</ul>"]
          ];
          insertSpecs.forEach(([label, snippet]) => {
            const b = makeEl("button", "ls-block-btn", label);
            b.type = "button";
            b.onclick = () => {
              if (label.includes("範例")) area.value = snippet;
              else area.value = (area.value.trim() ? area.value.trim() + "\n" : "") + snippet;
              updatePreview();
            };
            blocks.appendChild(b);
          });

          const grid = makeEl("div", "ls-sandbox-grid");
          const left = makeEl("div", "ls-sandbox-left");
          const right = makeEl("div", "ls-parchment-pane ls-live-preview");
          right.setAttribute("aria-label", "羊皮紙安全預覽");
          const checks = makeEl("div", "ls-check-row");
          const cH1 = makeEl("span", "ls-chk", "☐ 有 <h1> 標題文字");
          const cP = makeEl("span", "ls-chk", "☐ 有 <p> 說明文字");
          const cSafe = makeEl("span", "ls-chk is-ok", "🛡️ 安全白名單過濾中");
          checks.append(cH1, cP, cSafe);

          function updatePreview() {
            const raw = String(area.value || "");
            const info = renderSafeDom(raw, right);
            const hasH1Pair = /<h1(?:\s[^>]*)?>[\s\S]*?<\/h1>/i.test(raw);
            const hasPPair = /<p(?:\s[^>]*)?>[\s\S]*?<\/p>/i.test(raw);
            const hasPlaceholder = /＿＿|__/.test(info.h1Text) || /＿＿|__/.test(info.pText);
            const hasRealH1 = info.hasH1 && hasH1Pair;
            const hasRealP = info.hasP && hasPPair && !hasPlaceholder;
            cH1.textContent = (hasRealH1 ? "☑" : "☐") + " 有成對 <h1>…</h1> 標題";
            cH1.classList.toggle("is-ok", hasRealH1);
            cP.textContent = (hasRealP ? "☑" : "☐") + " 有成對 <p>…</p> 說明（無＿＿）";
            cP.classList.toggle("is-ok", hasRealP);
            if (info.strippedDanger) {
              cSafe.textContent = "🛡️ 已攔截危險標籤或事件（零執行）";
              cSafe.className = "ls-chk is-warn";
              fb.info("已安全攔截 <script> / on* 等危險語法，右側不會執行任何惡意程式。");
            } else {
              cSafe.textContent = "🛡️ 安全白名單過濾中";
              cSafe.className = "ls-chk is-ok";
            }
            if (hasRealH1 && hasRealP) {
              fb.ok("太棒了！成對的標題與說明都寫好了，公告板已重新亮起！");
              ctx.markReady(2);
            } else {
              ctx.clearReady?.(2);
              if (!info.strippedDanger) {
                if (info.hasH1 && !hasH1Pair) fb.info("標題 <h1> 缺少結尾標籤 </h1> 喔！加上斜線 / 才算關起來。");
                else if (info.hasP && !hasPPair) fb.info("說明段落 <p> 缺少結尾標籤 </p> 喔！加上斜線 / 才算關起來。");
                else if (hasPlaceholder) fb.info("還有「＿＿」尚未換成自己寫的句子喔！");
                else fb.info("還缺成對的 <h1>…</h1> 標題或 <p>…</p> 自己寫的說明文字，補齊後才能前往通關領獎。");
              }
            }
          }
          area.oninput = updatePreview;

          const dlBtn = makeEl("button", "ls-opt-btn", "下載我的作品 .html");
          dlBtn.type = "button";
          dlBtn.onclick = () => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob(["\ufeff", area.value], { type: "text/html;charset=utf-8" }));
            a.download = "我的第一封回信.html";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 10000);
          };
          left.append(blocks, area, dlBtn);
          grid.append(left, right);
          wrap.append(fb.el, grid, checks);
          updatePreview();
          container.appendChild(wrap);
          return;
        }
        renderRewardStep(room, container, ctx, {
          extra: `<div class="ls-bulletin-lit">✨ 雲城公告板重新亮起！存檔點完成，可以挑戰「Boss：迷途信使」了！</div>`
        });
      }
    };
  }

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
      if (typeof ctx.canComplete === "function" && !ctx.canComplete()) {
        wrap.appendChild(makeEl("p", "ls-student-note", "尚有未完成的闖關步驟，請先完成前面三步再來領取獎勵！"));
      } else {
        const st = markStudentComplete(room.id, room.drop);
        wrap.appendChild(makeEl("p", "ls-student-note", `個人闖關紀錄已存本機（已完成 ${st.completed.length}/5 房，不影響班級存檔、EXP 或 Boss HP）。`));
      }
    } else {
      wrap.appendChild(makeEl("p", "ls-student-note", "教師帶領：按下方「確認全班演練完成 → 完成並點亮房間」即可點亮長廊並獲得 20 秒金色知識光環！"));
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
      onSwitchMode: null
    }, options || {});

    const isStudent = opts.mode === "student";
    const cfg = buildRoomConfig(room);
    const savedStudent = isStudent ? readStudentState() : null;
    let step = 0;
    if (isStudent && savedStudent.steps[room.id] >= 3) step = 3;
    const ready = new Set();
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

    function updateFooter() {
      stepBtns.forEach((b, i) => {
        b.classList.toggle("is-active", i === step);
        b.classList.toggle("is-done", i < step || (isStudent && savedStudent.completed.includes(room.id) && i <= 3));
      });
      prevBtn.disabled = step === 0;
      footerHint.textContent = "";
      if (step < 3) {
        nextBtn.textContent = `下一步：${STEP_LABELS[step + 1]} →`;
        nextBtn.disabled = isStudent && !ready.has(step);
        nextBtn.onclick = () => {
          if (isStudent && !ready.has(step)) return;
          go(step + 1);
        };
      } else if (isStudent) {
        nextBtn.textContent = "✓ 個人闖關已完成（再玩一次）";
        nextBtn.disabled = false;
        nextBtn.onclick = () => go(0);
      } else {
        nextBtn.textContent = opts.lit ? "✓ 完成・回長廊" : "完成並點亮房間";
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
      canComplete,
      markReady(s) {
        ready.add(s);
        if (isStudent) markStudentStep(room.id, s);
        updateFooter();
      },
      clearReady(s) {
        ready.delete(s);
        updateFooter();
      },
      teacherRevealBlock
    };

    function go(i) {
      step = Math.max(0, Math.min(3, i));
      if (isStudent && step === 3 && !canComplete()) {
        const miss = firstMissingBefore(3);
        step = miss >= 0 ? miss : 0;
        stage.textContent = "";
        cfg.renderStep(step, stage, ctx);
        updateFooter();
        footerHint.textContent = `先依序完成「${STEP_LABELS[step]}」小任務，才能領獎喔！`;
        return;
      }
      stage.textContent = "";
      cfg.renderStep(step, stage, ctx);
      updateFooter();
    }

    footer.append(prevBtn);
    if (!isStudent && typeof opts.onFinish === "function") {
      const quickBar = makeEl("div", "ls-teacher-quick");
      const confirmLbl = makeEl("span", "ls-teacher-confirm-lbl", "確認全班演練完成：");
      const quickDone = makeEl("button", "primary ls-quick-btn", opts.lit ? "✓ 完成・回長廊" : "完成並點亮房間");
      quickDone.type = "button";
      quickDone.onclick = () => opts.onFinish(false);
      const battleBtn = makeEl("button", "ls-opt-btn ls-quick-sub", "進戰鬥獎勵");
      battleBtn.type = "button";
      battleBtn.onclick = () => opts.onBattle && opts.onBattle();
      quickBar.append(confirmLbl, quickDone, battleBtn);
      footer.append(quickBar, nextBtn);
    } else {
      footer.append(footerHint, nextBtn);
    }
    root.appendChild(footer);

    container.appendChild(root);
    go(step);
    return { go, getStep: () => step };
  }

  /* ===== Boss 題庫與判定（黑板與實戰共用） ===== */
  const BOSS_BANK = {
    // 第一階段所有題幹共用的前提：有快取時部分步驟可以省略，先講清楚。
    premise: "假設第一次開這個網站（沒快取），簡化流程：",
    order: {
      steps: ["輸入網址", "查 DNS", "送出請求", "伺服器處理", "回傳 HTML", "畫出畫面"],
      // 某一步被放得太早時，說明它缺了哪個前因。
      needs: {
        "輸入網址": "要先有網址，瀏覽器才知道你想看哪一頁。",
        "查 DNS": "要先有網址裡的網域名稱，DNS 才有東西可以查。",
        "送出請求": "還沒查到伺服器的 IP 位址，請求不知道要送去哪裡。",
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
    // 第一階段情境追問（單選）。同一概念的不同情境，答錯就換一題。card 是戰場卡片上的 2–10 字。
    followups: [
      {
        id: "p1-dns-fail",
        text: "DNS 查不到這個網域時，下列哪一步還不能開始？",
        options: [
          { card: "送出請求", text: "向伺服器送出請求", ok: true, why: "沒有 IP 位址，請求不知道要送給誰。" },
          { card: "檢查拼字", text: "檢查網域有沒有打錯字", why: "檢查拼字現在就能做，不必等 DNS。" },
          { card: "重新輸入", text: "重新輸入一次網址", why: "輸入網址在查 DNS 之前，隨時可以重打。" }
        ]
      },
      {
        id: "p1-server-busy",
        text: "請求已經送到，伺服器還在處理中。瀏覽器這時還拿不到什麼？",
        options: [
          { card: "回傳的HTML", text: "伺服器回傳的 HTML", ok: true, why: "要等伺服器處理完，才會回傳 HTML。" },
          { card: "你打的網址", text: "自己輸入的網址", why: "網址是第一步就有的。" },
          { card: "查到的IP", text: "DNS 查到的 IP 位址", why: "能把請求送到，代表 IP 早就查到了。" }
        ]
      },
      {
        id: "p1-got-html",
        text: "瀏覽器剛收到伺服器回傳的 HTML，這趟旅程接下來要做什麼？",
        options: [
          { card: "畫出畫面", text: "照著 HTML 把畫面畫出來", ok: true, why: "收到檔案之後，瀏覽器才能畫出畫面。" },
          { card: "再查DNS", text: "回頭重查同一個網域的 IP", why: "IP 在送出請求前就查好了。" },
          { card: "再打網址", text: "請使用者再輸入一次網址", why: "網址只要在一開始輸入。" }
        ]
      },
      {
        id: "p1-offline",
        text: "手機完全沒有網路，打開這個網站時，旅程最先卡在哪一步？",
        options: [
          { card: "查DNS", text: "查 DNS 找 IP 位址", ok: true, why: "沒網路就問不到通訊錄，拿不到 IP。" },
          { card: "畫出畫面", text: "瀏覽器畫出畫面", why: "畫面在最後一步，前面早就卡住了。" },
          { card: "伺服器處理", text: "伺服器處理請求", why: "請求根本送不出去，輪不到伺服器。" }
        ]
      },
      {
        id: "p1-before-work",
        text: "伺服器開始「處理」之前，一定要先發生哪件事？",
        options: [
          { card: "收到請求", text: "伺服器收到瀏覽器的請求", ok: true, why: "先收到請求，伺服器才知道要做什麼。" },
          { card: "畫出畫面", text: "瀏覽器先畫出畫面", why: "畫面要等回傳之後才畫得出來。" },
          { card: "回傳HTML", text: "先把 HTML 回傳給瀏覽器", why: "回傳是處理完之後的事。" }
        ]
      },
      {
        id: "p1-draw-first",
        text: "小明說：「瀏覽器先把網頁畫好，再向伺服器要 HTML。」哪裡錯了？",
        options: [
          { card: "要先拿HTML", text: "要先拿到 HTML，才能畫出網頁", ok: true, why: "HTML 是畫面的內容，沒拿到就畫不出來。" },
          { card: "不用伺服器", text: "畫網頁完全不需要伺服器", why: "第一次看網頁，內容要向伺服器拿。" },
          { card: "先畫再查址", text: "應該畫好以後才查 DNS", why: "查 DNS 是送出請求之前的事。" }
        ]
      }
    ]
  };

  /* ===== Boss 三階段互動封印 ===== */
  function mountBoss(container, opts) {
    if (!container) return;
    const isPhaseDone = opts?.isPhaseDone || (() => false);
    const completePhase = opts?.completePhase || (() => {});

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
        const qs = [
          {
            id: "q1",
            text: "第 1 題：https://school.example.org.prize.example/login 真正連去哪裡？",
            opts: [["school.example.org", false, "那是障眼法子網域！看第一個 / 左邊最後段。"], ["prize.example", true, "識破假網址成功！真正主人是 prize.example。"], ["404", false, "這是網址網域判斷題，不是狀態碼喔！"]]
          },
          {
            id: "q2",
            text: "第 2 題：打開 /noce 跳出 404，打開首頁卻跳出 500，哪一句判斷正確？",
            opts: [["兩個都是網站壞了", false, "404 通常是自己打錯路徑找不到，500 是伺服器收到請求但內部程式出錯！"], ["404 先查路徑拼字，500 是伺服器故障", true, "完全正確！2成功、4先檢查請求、5伺服器內部出錯。"], ["兩個都要重查 DNS", false, "既然已收到狀態碼，代表已經連到伺服器了！"]]
          }
        ];
        const solved = new Set();
        const pWrap = makeEl("div", "ls-body");
        pWrap.appendChild(makeEl("p", "ls-q", "緊急故障診斷：答對 2 題擊破 Boss 護盾（−30 HP）！"));
        const fb = createFeedbackBox({
          where: "注意假網址 / 左邊最後段，以及狀態碼第一位數字。",
          how: "4 開頭先查自己請求；5 開頭才是伺服器內部出錯（仍還能回信）。",
          example: "另一個例子：打錯 /abct 跳 404 → 檢查拼字；伺服器收到請求但程式出錯跳 500 → 等站方修復。"
        });
        pWrap.appendChild(fb.el);
        qs.forEach(q => {
          const card = makeEl("div", "ls-quiz-card");
          card.appendChild(makeEl("p", "ls-quiz-text", q.text));
          const row = makeEl("div", "ls-btn-row");
          q.opts.forEach(([lbl, ok, why]) => {
            const b = makeEl("button", "ls-opt-btn", lbl);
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
        pWrap.appendChild(makeEl("p", "ls-q", "HTML 修復封印：選出正確的修復標籤，讓空白公告板重新亮起（−40 HP）！"));
        const preview = makeEl("div", "ls-parchment-pane ls-boss-board");
        preview.textContent = "（公告板目前空白… 等待正確 HTML 修復）";
        const fb = createFeedbackBox({
          where: "檢查 <h1> 和 <p> 的結尾標籤有沒有斜線 / 。",
          how: "只有成對的 <h1>…</h1> 與 <p>…</p> 才能正確劃分大標題與內文。",
          example: "另一個例子：<h2>你好</h2><p>歡迎來到雲城</p>"
        });
        const choices = [
          { id: "bad1", label: "<h1>雲城公告<h1><p>恢復連線<p>", ok: false, why: "結尾標籤都少了斜線 /，瀏覽器不知道哪裡結束！" },
          { id: "ok", label: "<h1>雲城公告</h1><p>公告板恢復連線！</p>", ok: true, why: "封印成功！成對標籤讓公告板重新亮起，迷途信使 −40 HP！" },
          { id: "bad2", label: "雲城公告：恢復連線（沒有任何標籤）", ok: false, why: "沒有尖括號標籤，瀏覽器無法分辨哪裡是大標題！" }
        ];
        const row = makeEl("div", "ls-opt-stack");
        choices.forEach(ch => {
          const b = makeEl("button", "ls-opt-btn ls-code-choice", ch.label);
          b.type = "button";
          b.dataset.bossHtml = ch.id;
          b.onclick = () => {
            if (isPhaseDone(2)) return;
            if (ch.ok) {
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
