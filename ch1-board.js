"use strict";
/* 第 1 章（v94）刻字對照、NPC 一句話與 18 房盤面轉真實 HTML（純邏輯，零 Phaser、零 DOM）。
   網頁端掛於 globalThis.Ch1Board；Node 測試可直接 require('./ch1-board.js')。
   所有說法與覆寫以 docs/共識_v94_刻標籤.md 為準。 */
(function (root) {
  "use strict";

  const esc = s => String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  const clip = (s, max = 12) => {
    const chars = Array.from(String(s || ""));
    return chars.length <= max ? chars.join("") : chars.slice(0, max).join("");
  };

  /* ── 1. 物件與槽位刻字（共識 §1） ── */
  const ITEM_TAGS = {
    stack: {
      "2": { big: "<h1>", medium: "<h2>", small: "<h3>" },
      "3": { wide: "<p>", half: "<p>" },
      "4": { one: "<li>", two: "<li>", three: "<li>" },
      "5": { big: "<h1>", left: "<h2>", right: "<h2>", small: "<h3>" },
      "7": { one: "<li>", two: "<li>", three: "<li>", rack: "<ul>", dot: "<li>" },
      "8": { wide: "<p>", half: "<p>", big: "<h1>", medium: "<h2>", small: "<h3>", rack: "<ul>", dot: "<li>" },
    },
    frames: {
      "2": { crow: 'href=\n"crow.html"', deer: 'href=\n"deer.html"' },
      "3": { fall: 'src="waterfall.png"', broken: 'src="broken.png"', rail: 'src="bridge.png"' },
      "4": { crow: 'href=\n"crow.html"', deer: 'href=\n"deer.html"', key: "" },
      "5": {
        litLamp: 'alt="亮著的銅吊燈"',
        darkLamp: 'alt="熄掉的銅吊燈"',
        fire: 'alt="燒旺的火盆"',
        ladderWords: 'alt="往上爬的石階"',
      },
      "6": { chip: 'href=\n"cro.html"' },
      "7": { doorPic: 'src="door.png"', fall: 'src="waterfall.png"', ladder: 'src="ladder.png"', key: "" },
      "8": {
        crow: 'href=\n"crow.html"',
        deer: 'href=\n"deer.html"',
        moon: 'href=\n"moon.html"',
        bridgePic: 'src="bridge.png"',
        lampPic: 'src="lamp.png"',
        key: "",
      },
    },
    giant: {
      "2": { foot: "<footer>", body: "<main>", head: "<header>" },
      "3": { body: "<main>", gauge: "3", gauge_alt: "3", name: "日徽" },
      "4": { glyph_1: "<footer>", glyph_2: "<main>", glyph_3: "<header>", blank_1: "<div>", blank_2: "<div>" },
      "5": { g_2: "2", g_3: "3", g_5: "5", n_ok: "日徽", n_chip: "日徽(缺)" },
      /* 工具袋是干擾件：不刻字、不改名（共識 §1） */
      "7": { foot: "<footer>", body: "<main>", head: "<header>", bag: "" },
      "8": { foot: "<footer>", body: "<main>", head: "<header>", g_1: "1", g_3: "3", g_4: "4", n_ok: "日徽" },
    },
  };

  const CARRY_TAGS = {
    stack: {
      "2": { big: "<h1>", medium: "<h2>", small: "<h3>" },
      "3": { wide: "<p>", half: "<p>" },
      "4": { one: "<li> 燒水", two: "<li> 下骨", three: "<li> 熄火" },
      "5": { big: "<h1>", left: "<h2> 白班", right: "<h2> 夜班", small: "<h3>" },
      "7": { one: "<li>", two: "<li>", three: "<li>", rack: "<ul>", dot: "<li>" },
      "8": { wide: "<p>", half: "<p>", big: "<h1>", medium: "<h2>", small: "<h3>", rack: "<ul>", dot: "<li>" },
    },
    frames: {
      "2": { crow: 'href="crow.html"', deer: 'href="deer.html"' },
      "3": { fall: 'src="waterfall.png"', broken: 'src="broken.png"', rail: 'src="bridge.png"' },
      "4": { crow: 'href="crow.html"', deer: 'href="deer.html"', key: "" },
      "5": {
        litLamp: 'alt="亮著的銅吊燈"',
        darkLamp: 'alt="熄掉的銅吊燈"',
        fire: 'alt="燒旺的火盆"',
        ladderWords: 'alt="往上爬的石階"',
      },
      "6": { chip: 'href="cro.html"' },
      "7": { doorPic: 'src="door.png"', fall: 'src="waterfall.png"', ladder: 'src="ladder.png"', key: "" },
      "8": {
        crow: 'href="crow.html"',
        deer: 'href="deer.html"',
        moon: 'href="moon.html"',
        bridgePic: 'src="bridge.png"',
        lampPic: 'src="lamp.png"',
        key: "",
      },
    },
    giant: {
      "2": { foot: "<footer>", body: "<main>", head: "<header>" },
      "3": { body: "<main>", gauge: "value=3", gauge_alt: "value=3", name: "日徽" },
      "4": { glyph_1: "<footer>", glyph_2: "<main>", glyph_3: "<header>", blank_1: "<div>", blank_2: "<div>" },
      "5": { g_2: "value=2", g_3: "value=3", g_5: "value=5", n_ok: "日徽", n_chip: "日徽(缺)" },
      "7": { foot: "<footer>", body: "<main>", head: "<header>", bag: "" },
      "8": { foot: "<footer>", body: "<main>", head: "<header>", g_1: "value=1", g_3: "value=3", g_4: "value=4", n_ok: "日徽" },
    },
  };

  const SLOT_TAGS = {
    stack: {
      "base-slot": "<h1>", "mid-slot": "<h2>", "top-slot": "<h3>",
      "mid-left": "<h2>", "mid-right": "<h2>", "top-left": "<h3>", "top-right": "<h3>",
      whole: "<p>", "split-left": "<p>", "split-right": "<p>",
      "stair-1": "<ol>", "stair-2": "<ol>", "stair-3": "<ol>",
      "bridge-1": "<ul>", "bridge-2": "<ul>", "bridge-3": "<ul>",
      mount: "<ul>", "bridge-mount": "<ul>", "bridge-core": "<li>",
    },
    frames: {
      door1: "<a>", door2: "<a>", door3: "<a>", door4: "<a>",
      frame: "<img>", wallL: "<img>", stairs: "<img>", wallU: "<img>",
      bridgeFrame: "<img>", lampFrame: "<img>",
      card1: 'alt="…"', card2: 'alt="…"',
    },
    giant: {
      slot_foot: "<footer>", slot_body: "<main>", slot_head: "<header>",
      low_foot: "<footer>", low_body: "<main>", low_head: "<header>",
      up_foot: "<footer>", up_body: "<main>", up_head: "<header>",
      slot_gold_round: '<label>人數</label>\n<input type="number" required>',
      slot_square: '<label>日徽</label>\n<input type="text">',
      slot_1: '<label>左爐</label>\n<input type="number" required>',
      slot_2: '<label>右爐</label>\n<input type="number" required>',
      slot_3: '<label>徽記</label>\n<input type="text" required>',
      pwr_foot: '<label>左爐</label>\n<input type="number" required>',
      pwr_body: '<label>徽記</label>\n<input type="text" required>',
      pwr_head: '<label>右爐</label>\n<input type="number" required>',
    },
  };

  /* 報路鳥房的 slot_1..3 與退件房撞名，單獨查 */
  const GIANT4_SLOT_TAGS = {
    slot_1: "<footer>",
    slot_2: "<main>",
    slot_3: "<header>",
  };

  function normZone(zone) {
    return String(zone || "").replace(/^ch1-/, "");
  }
  function normRoom(roomId) {
    return String(roomId || "").replace(/^(?:stack|frames|giant)-/, "");
  }

  function itemTag(zone, roomId, itemId) {
    return ITEM_TAGS[normZone(zone)]?.[normRoom(roomId)]?.[itemId] ?? "";
  }
  function carryTag(zone, roomId, itemId) {
    return CARRY_TAGS[normZone(zone)]?.[normRoom(roomId)]?.[itemId] ?? "";
  }
  function slotTag(zone, roomId, slotId) {
    const z = normZone(zone), r = normRoom(roomId);
    if (z === "giant" && r === "4") return GIANT4_SLOT_TAGS[slotId] ?? "";
    return SLOT_TAGS[z]?.[slotId] ?? "";
  }

  /* ── 2. NPC 第一次遇到時每個標籤只說一句（嚴守共識 §2 八條說法） ── */
  const NPC_INTROS = {
    stack: {
      "2": "先立主標 <h1>，次標 <h2>、<h3> 才有地方掛；建議一頁一個 h1。",
      "3": "原始碼換行網頁通常不跟著換；要分兩段就用兩個 <p>。",
      "4": "有先後步驟放 <ol>；換到 <ul> 仍有順序，但不再表示先後。",
      "5": "小標 <h3> 跟著中標 <h2> 走，放左邊或右邊決定屬於哪一班。",
      "7": "子清單 <ul> 放在第二個 <li> 裡面；拆下架子子清單就消失。",
      "8": "先用兩個 <p> 分段，再立三級標題，最後接上一項 <li> 景點。",
    },
    frames: {
      "2": "門楣是 <a>，門牌 href 寫要去的檔名，中間夾住給人看的字。",
      "3": "<img> 沒有結尾標籤，src 指圖片位置，載不到時可顯示 alt。",
      "4": "牌掛在哪座門，哪條連結才可用；召回後原門立刻失效。",
      "5": "alt 是給看不見圖的人聽的說明；純裝飾的圖寫 alt=\"\"。",
      "6": "缺角牌寫 cro.html 找不到檔案；模擬伺服器回 404。",
      "7": "門畫搬到上層框，<img> 的位置與通往處也跟著換過去。",
      "8": "月牌固定在第四門，開鎖才啟用；每條連結都要對到正確檔名。",
    },
    giant: {
      "2": "沒有另外設定樣式時，寫在前面的先出現，標籤名不會自動排位。",
      "3": "required 只擋沒填，型別交給 type；number 也收得下負數。",
      "4": "header、main、footer 讓讀螢幕直接跳地標，省得慢慢找。",
      "5": "一次只指第一個錯處；合計 5～6 和完整日徽是公所規定。",
      "7": "兩頁共用頂部 <nav> 導覽列；工具袋只是干擾件，不是標籤。",
      "8": "外層包 <form>，按鈕是 <button>；合計 5～6 是公所規定。",
    },
  };

  function npcIntro(zone, roomId) {
    return NPC_INTROS[normZone(zone)]?.[normRoom(roomId)] || "";
  }

  /* ── 3. 共用 srcdoc HTML 樣板（離線、零外連、零 script、內嵌 inline SVG） ── */
  const INLINE_SVG = {
    waterfall: '<svg viewBox="0 0 80 48" width="80" height="48" aria-hidden="true"><rect width="80" height="48" rx="4" fill="#1e3a5f"/><path d="M18 0v48M32 0v48M46 0v48M60 0v48" stroke="#7dd3fc" stroke-width="5"/><path d="M6 42q14-8 28 0t28 0 14-4" fill="none" stroke="#e0f2fe" stroke-width="4"/></svg>',
    broken: '<svg viewBox="0 0 80 48" width="80" height="48" aria-hidden="true"><rect width="80" height="48" rx="4" fill="#2c2438"/><path d="M2 28h28l6 10M78 28H50l-6 10" stroke="#d6d3d1" stroke-width="7" fill="none"/><path d="M4 16h24M52 16h24" stroke="#d9b465" stroke-width="3"/><line x1="36" y1="12" x2="44" y2="24" stroke="#f87171" stroke-width="3"/></svg>',
    bridge: '<svg viewBox="0 0 80 48" width="80" height="48" aria-hidden="true"><rect width="80" height="48" rx="4" fill="#1f3447"/><path d="M4 32h72" stroke="#e7e5e4" stroke-width="8"/><path d="M6 16h68" stroke="#eab308" stroke-width="3"/><path d="M12 16v14M28 16v14M44 16v14M60 16v14M70 16v14" stroke="#eab308" stroke-width="3"/></svg>',
    lamp: '<svg viewBox="0 0 80 48" width="80" height="48" aria-hidden="true"><rect width="80" height="48" rx="4" fill="#272038"/><line x1="40" y1="0" x2="40" y2="12" stroke="#eab308" stroke-width="3"/><path d="M22 26a18 14 0 0 1 36 0z" fill="#b45309"/><circle cx="40" cy="30" r="7" fill="#fef08a"/><path d="M40 40v5M26 36l-6 4M54 36l6 4" stroke="#fde047" stroke-width="2.5"/></svg>',
    brazier: '<svg viewBox="0 0 80 48" width="80" height="48" aria-hidden="true"><rect width="80" height="48" rx="4" fill="#272038"/><path d="M20 30h40l-8 10H28z" fill="#64748b"/><path d="M28 40l-4 6M52 40l4 6" stroke="#64748b" stroke-width="3"/><path d="M30 28q-4-14 10-22 2 10 8 8 10 4 2 14z" fill="#fb923c"/><path d="M36 28q-2-8 4-12 5 5 2 12z" fill="#fef08a"/></svg>',
    door: '<svg viewBox="0 0 80 48" width="80" height="48" aria-hidden="true"><rect width="80" height="48" rx="4" fill="#272038"/><path d="M24 44V20a16 16 0 0 1 32 0v24z" fill="#fde68a" stroke="#e7e5e4" stroke-width="3"/><line x1="14" y1="44" x2="66" y2="44" stroke="#e7e5e4" stroke-width="3"/></svg>',
    ladder: '<svg viewBox="0 0 80 48" width="80" height="48" aria-hidden="true"><rect width="80" height="48" rx="4" fill="#272038"/><line x1="28" y1="4" x2="22" y2="44" stroke="#f59e0b" stroke-width="4"/><line x1="52" y1="4" x2="58" y2="44" stroke="#f59e0b" stroke-width="4"/><path d="M26 12h28M25 22h30M23 32h34" stroke="#fbbf24" stroke-width="3"/></svg>',
    empty: '<svg viewBox="0 0 80 48" width="80" height="48" aria-hidden="true"><rect x="2" y="2" width="76" height="44" rx="4" fill="#e5e7eb" stroke="#9ca3af" stroke-dasharray="4 3" stroke-width="2"/><text x="40" y="29" text-anchor="middle" font-size="13" fill="#4b5563">待放圖</text></svg>',
    brokenImg: '<svg viewBox="0 0 80 48" width="80" height="48" aria-hidden="true"><rect x="2" y="2" width="76" height="44" rx="4" fill="#fef2f2" stroke="#ef4444" stroke-width="2"/><line x1="28" y1="14" x2="52" y2="34" stroke="#dc2626" stroke-width="3"/><line x1="52" y1="14" x2="28" y2="34" stroke="#dc2626" stroke-width="3"/></svg>',
  };

  const DOC_CSS = [
    "*{box-sizing:border-box}",
    "body{margin:0;padding:12px 14px;background:#f5f2e8;color:#1e2430;font:14px/1.55 'PingFang TC','Noto Sans TC',sans-serif}",
    "h1{margin:2px 0 6px;font-size:21px;line-height:1.25;border-left:4px solid #35548d;padding-left:8px}",
    "h2{margin:4px 0 4px 8px;font-size:16px;line-height:1.25;color:#27406b}",
    "h3{margin:2px 0 4px 20px;font-size:14px;line-height:1.25;color:#475569}",
    "p{margin:6px 0;padding:4px 7px;background:#fff;border:1px solid #d6d0c4;border-radius:4px}",
    "ol,ul{margin:4px 0 6px;padding-left:24px}",
    "li{margin:2px 0}",
    "a{color:#1d4ed8;text-decoration:underline;font-weight:700}",
    ".off{color:#64748b;text-decoration:none;background:#e2e8f0;padding:1px 6px;border-radius:3px}",
    ".hl{outline:2px solid #d97706;outline-offset:1px;background:#fef3c7!important}",
    ".err{outline:2px solid #dc2626;outline-offset:1px;background:#fee2e2!important;color:#991b1b}",
    ".note{font-size:12px;color:#475569;margin-top:6px;background:#ece7da;border-color:#c8c0ad}",
    ".row{display:flex;gap:10px;align-items:center;margin:6px 0;padding:6px;background:#fff;border:1px solid #d6d0c4;border-radius:5px}",
    ".say{flex:1;padding:6px 8px;border-radius:6px;background:#1e293b;color:#f8fafc;font-size:13px}",
    ".say.ok{border:2px solid #22c55e}.say.bad{border:2px solid #ef4444}",
    ".box{padding:6px 8px;margin:4px 0;border:1px solid #94a3b8;border-radius:5px;background:#fff}",
    ".badge{display:inline-block;font-size:11px;font-weight:700;padding:1px 5px;border-radius:3px;background:#e2e8f0;color:#1e293b;margin-right:4px}",
    ".ok-tag{background:#dcfce7;color:#166534}.bad-tag{background:#fee2e2;color:#991b1b}",
    "form{display:flex;flex-direction:column;gap:6px;padding:8px;background:#fff;border:1px solid #cbd5e1;border-radius:6px}",
    "label{font-weight:700;font-size:13px;display:inline-flex;align-items:center;gap:6px}",
    "input{width:110px;padding:3px 6px;border:1px solid #94a3b8;border-radius:4px;font-size:14px;background:#f8fafc;color:#0f172a}",
    "input.req{border:2px solid #d97706}",
    "button{align-self:flex-start;padding:4px 12px;border-radius:4px;border:1px solid #334155;background:#1e293b;color:#fff;font-size:13px;font-weight:700}",
    "nav{display:flex;gap:6px;margin-bottom:8px;padding:4px 6px;background:#e2e8f0;border-radius:4px}",
    "nav span{padding:2px 8px;border-radius:3px;font-size:12px;font-weight:700}",
    "nav .on{background:#1d4ed8;color:#fff}nav .dim{background:#cbd5e1;color:#475569}",
    ".stamp{display:inline-block;border:2px solid #15803d;color:#15803d;padding:1px 6px;border-radius:4px;font-weight:700;font-size:12px;transform:rotate(-2deg)}",
    ".grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}",
    ".gray{opacity:.58;filter:grayscale(.6)}",
    ".skip{border:1px dashed #64748b;padding:4px 6px;font-size:12px;color:#334155;background:#f8fafc}",
    ".lit{border-color:#15803d;background:#dcfce7;color:#14532d;font-weight:700}",
    ".raw{white-space:normal;background:#fff;border:1px dashed #94a3b8;padding:6px 8px}",
  ].join("");

  function wrapHtml(title, body) {
    return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${DOC_CSS}</style></head><body>${body}</body></html>`;
  }

  function occupant(at, slotId) {
    for (const [k, v] of Object.entries(at || {})) if (v === slotId) return k;
    return null;
  }

  function safeState(state) {
    return {
      at: state?.at || {},
      on: state?.on || {},
      seen: state?.seen || {},
    };
  }

  function diffHighlight(zone, roomId, prev, cur, fallback) {
    if (!prev) return fallback;
    const pa = prev.at || {}, ca = cur.at || {};
    for (const k of Object.keys(ca)) {
      if (pa[k] !== ca[k]) {
        const tag = itemTag(zone, roomId, k) || k;
        if (ca[k]?.startsWith?.("home:")) return { line: 0, part: k, reason: clip(`放下${tag.replace(/\n/g, "")}`) };
        if (ca[k] === "held") return { line: 0, part: k, reason: clip(`抱起${tag.replace(/\n/g, "")}`) };
        if (ca[k] === "pocket") return { line: 0, part: k, reason: "收到鑰匙" };
        return { line: 0, part: ca[k], reason: clip(`放入${slotTag(zone, roomId, ca[k]).split("\n")[0] || ca[k]}`) };
      }
    }
    for (const k of Object.keys(cur.on || {})) {
      if (!prev.on?.[k] && cur.on[k]) return { line: 0, part: k, reason: "機關扣住了" };
    }
    return fallback;
  }

  /* ── 4. 各房盤面轉網頁 ── */
  const SOUP_TEXT = { one: "燒水", two: "下骨", three: "熄火" };
  const PIC_SRC = {
    fall: "waterfall.png",
    broken: "broken.png",
    rail: "bridge.png",
    bridgePic: "bridge.png",
    lampPic: "lamp.png",
    doorPic: "door.png",
    ladder: "ladder.png",
  };
  const PIC_SVG = {
    fall: "waterfall",
    broken: "broken",
    rail: "bridge",
    bridgePic: "bridge",
    lampPic: "lamp",
    doorPic: "door",
    ladder: "ladder",
  };
  const CARD_ALT = {
    litLamp: "亮著的銅吊燈",
    darkLamp: "熄掉的銅吊燈",
    fire: "燒旺的火盆",
    ladderWords: "往上爬的石階",
  };
  const PLAQUE_INFO = {
    crow: { href: "crow.html", label: "鴉島" },
    deer: { href: "deer.html", label: "鹿島" },
    moon: { href: "moon.html", label: "月島出口台" },
  };

  function renderStack(r, st, prev) {
    const at = st.at, on = st.on, seen = st.seen;
    let file = "stack.html", title = "疊石庭", sourceLines = [], body = "", wallBlocks = [], error = false, solved = false, demoNotice = "";
    let hl = { line: 1, part: "", reason: "等待擺放" };

    if (r === "2") {
      file = "curfew.html"; title = "宵禁公告";
      const h1 = occupant(at, "base-slot"), h2 = occupant(at, "mid-slot"), h3 = occupant(at, "top-slot");
      solved = !!(h1 && h2 && h3);
      sourceLines = [
        h1 ? "<h1>石骨城宵禁</h1>" : "<!-- 待放 <h1> -->",
        h2 ? "<h2>城門時辰</h2>" : "<!-- 待放 <h2> -->",
        h3 ? "<h3>遲到罰搬磚</h3>" : "<!-- 待放 <h3> -->",
      ];
      body = (h1 ? "<h1>石骨城宵禁</h1>" : '<p class="note">（還沒立主標 h1）</p>') +
        (h2 ? "<h2>城門時辰</h2>" : "") +
        (h3 ? "<h3>遲到罰搬磚</h3>" : "") +
        '<p class="note">先立主標，次標才有地方掛（建議一頁一個 h1）。</p>';
      wallBlocks = [
        { kind: "h1", text: h1 ? "石骨城宵禁" : "待放 h1", dim: !h1 },
        { kind: "h2", text: h2 ? "城門時辰" : "待放 h2", dim: !h2 },
        { kind: "h3", text: h3 ? "遲到罰搬磚" : "待放 h3", dim: !h3 },
      ];
      hl = h3 ? { line: 3, part: "top-slot", reason: "三級標題就位" }
        : h2 ? { line: 2, part: "mid-slot", reason: "次標 h2 掛上" }
          : h1 ? { line: 1, part: "base-slot", reason: "主標 h1 立起" }
            : { line: 1, part: "base-slot", reason: "先放主標 h1" };
    } else if (r === "3") {
      file = "lost-found.html"; title = "食堂失物招領";
      const w = occupant(at, "whole"), sl = occupant(at, "split-left"), sr = occupant(at, "split-right");
      solved = !!(on.latch);
      if (w) {
        error = true;
        sourceLines = ["<p>", "  掉了一隻鐵鞋", "  誰偷吃滷蛋", "</p>"];
        body = '<p class="err">掉了一隻鐵鞋 誰偷吃滷蛋</p><p class="note">原始碼裡換了行，網頁通常不會跟著換行；只用一個 p 兩件事擠在同一段。</p>';
        wallBlocks = [{ kind: "p", text: "掉鐵鞋 偷吃滷蛋（同段）", err: true }];
        hl = { line: 1, part: "whole", reason: "單 p 兩事擠同段" };
      } else if (sl && sr) {
        sourceLines = ["<p>掉了一隻鐵鞋</p>", "<p>誰偷吃滷蛋</p>"];
        body = '<p class="hl">掉了一隻鐵鞋</p><p class="hl">誰偷吃滷蛋</p><p class="note">要變成兩個段落，就用兩個 p。</p>';
        wallBlocks = [{ kind: "p", text: "掉了一隻鐵鞋" }, { kind: "p", text: "誰偷吃滷蛋" }];
        hl = { line: 2, part: "split-right", reason: "拆兩 p 變兩段" };
      } else if (sl || sr) {
        sourceLines = [sl ? "<p>掉了一隻鐵鞋</p>" : "<!-- 待放左 p -->", sr ? "<p>誰偷吃滷蛋</p>" : "<!-- 待放右 p -->"];
        body = (sl ? '<p class="hl">掉了一隻鐵鞋</p>' : '<p class="note">（左段待框）</p>') +
          (sr ? '<p class="hl">誰偷吃滷蛋</p>' : '<p class="note">（右段待框）</p>');
        wallBlocks = [{ kind: "p", text: sl ? "掉了一隻鐵鞋" : "左段待框", dim: !sl }, { kind: "p", text: sr ? "誰偷吃滷蛋" : "右段待框", dim: !sr }];
        hl = { line: sl ? 1 : 2, part: sl ? "split-left" : "split-right", reason: "再補另一段 p" };
      } else {
        sourceLines = ["掉了一隻鐵鞋", "誰偷吃滷蛋"];
        body = '<div class="raw">掉了一隻鐵鞋 誰偷吃滷蛋</div><p class="note">原始碼換行，網頁通常不會跟著換行；要用兩個 p 分兩段。</p>';
        wallBlocks = [{ kind: "raw", text: "未分段（擠在一起）", dim: true }];
        hl = { line: 1, part: "", reason: "尚未用 p 分段" };
      }
    } else if (r === "4") {
      file = "soup.html"; title = "石匠煮湯";
      const olItems = ["stair-1", "stair-2", "stair-3"].map(s => occupant(at, s)).filter(Boolean);
      const ulItems = ["bridge-1", "bridge-2", "bridge-3"].map(s => occupant(at, s)).filter(Boolean);
      solved = !!(on.latch && ulItems.length === 3);
      sourceLines = [
        "<ol>",
        ...(olItems.length ? olItems.map(i => `  <li>${SOUP_TEXT[i]}</li>`) : ["  <!-- 空架 -->"]),
        "</ol>",
        "<ul>",
        ...(ulItems.length ? ulItems.map(i => `  <li>${SOUP_TEXT[i]}</li>`) : ["  <!-- 空架 -->"]),
        "</ul>",
      ];
      // 最多 8 行：若兩架都有滿，壓縮同架項目避免超限
      if (sourceLines.length > 8) {
        sourceLines = [
          `<ol>${olItems.map(i => `<li>${SOUP_TEXT[i]}</li>`).join("")}</ol>`,
          `<ul>${ulItems.map(i => `<li>${SOUP_TEXT[i]}</li>`).join("")}</ul>`,
        ];
      }
      const olHtml = olItems.length
        ? `<ol class="${olItems.length === 3 ? "hl" : ""}">${olItems.map(i => `<li>${SOUP_TEXT[i]}</li>`).join("")}</ol>`
        : '<p class="note">（ol 空著）</p>';
      const ulHtml = ulItems.length
        ? `<ul class="${ulItems.length === 3 ? "hl" : ""}">${ulItems.map(i => `<li>${SOUP_TEXT[i]}</li>`).join("")}</ul>`
        : '<p class="note">（ul 空著）</p>';
      body = `<div class="box"><span class="badge">&lt;ol&gt; 有先後的步驟</span>${olHtml}</div>` +
        `<div class="box"><span class="badge">&lt;ul&gt; 不表示先後</span>${ulHtml}</div>` +
        '<p class="note">換到 ul 仍有排列順序，但不再表示「這是有先後的步驟」。</p>';
      wallBlocks = [
        { kind: "ol", text: olItems.length ? olItems.map((i, idx) => `${idx + 1}.${SOUP_TEXT[i]}`).join(" ") : "ol 空架", dim: !olItems.length },
        { kind: "ul", text: ulItems.length ? ulItems.map(i => `•${SOUP_TEXT[i]}`).join(" ") : "ul 空架", dim: !ulItems.length },
      ];
      hl = ulItems.length
        ? { line: sourceLines.findIndex(l => l.includes("<ul")) + 1, part: "bridge-1", reason: "ul 不再表先後" }
        : olItems.length
          ? { line: 2, part: "stair-1", reason: "ol 照槽序編號" }
          : { line: 1, part: "stair-1", reason: "把石頭放上架" };
    } else if (r === "5") {
      file = "shifts.html"; title = "兩班值夜表";
      const h1 = occupant(at, "base-slot"), ml = occupant(at, "mid-left"), mr = occupant(at, "mid-right");
      const tl = occupant(at, "top-left"), tr = occupant(at, "top-right");
      solved = !!(on.latch && tr);
      const leftLabel = ml === "left" ? "白班" : ml === "right" ? "夜班" : "";
      const rightLabel = mr === "left" ? "白班" : mr === "right" ? "夜班" : "";
      sourceLines = [
        h1 ? "<h1>值夜表</h1>" : "<!-- 待放 <h1> -->",
        ml ? `<h2>${leftLabel}</h2>` : "<!-- 待放左 <h2> -->",
        ...(tl ? ["  <h3>點燈</h3>"] : []),
        mr ? `<h2>${rightLabel}</h2>` : "<!-- 待放右 <h2> -->",
        ...(tr ? ["  <h3>趕蝙蝠</h3>"] : []),
      ];
      body = (h1 ? "<h1>值夜表</h1>" : '<p class="note">（先立 h1）</p>') +
        (ml ? `<h2>${leftLabel}</h2>` : "") +
        (tl ? '<h3 class="hl">點燈</h3>' : "") +
        (mr ? `<h2>${rightLabel}</h2>` : "") +
        (tr ? '<h3 class="hl">趕蝙蝠</h3>' : "") +
        '<p class="note">同一顆 h3 放在哪座塔，就掛在哪一班底下。</p>';
      wallBlocks = [
        { kind: "h1", text: h1 ? "值夜表" : "待放 h1", dim: !h1 },
        { kind: "h2", text: ml ? `${leftLabel}${tl ? " › 點燈" : ""}` : "左班空", dim: !ml },
        { kind: "h2", text: mr ? `${rightLabel}${tr ? " › 趕蝙蝠" : ""}` : "右班空", dim: !mr },
      ];
      hl = tr ? { line: sourceLines.length, part: "top-right", reason: "h3 移到右班" }
        : tl ? { line: 3, part: "top-left", reason: "h3 掛在左班" }
          : { line: 1, part: "base-slot", reason: "建立兩班層級" };
    } else if (r === "7") {
      file = "cleanup.html"; title = "大掃除分工";
      const s1 = occupant(at, "stair-1"), s2 = occupant(at, "stair-2"), s3 = occupant(at, "stair-3");
      const m = occupant(at, "mount"), b1 = occupant(at, "bridge-1"), b2 = occupant(at, "bridge-2");
      const gotKey = !!seen.key;
      solved = !!(gotKey && s3 && !m);
      const subItems = [b1, b2].filter(Boolean).map(i => i === "three" ? "掃把" : "水桶");
      sourceLines = [
        "<ol>",
        s1 ? "  <li>搬桌</li>" : "  <!-- 第一項空 -->",
        s2 ? (m ? "  <li>清溝<ul>" : "  <li>清溝</li>") : "  <!-- 第二項空 -->",
        ...(m ? [`    ${subItems.length ? subItems.map(t => `<li>${t}</li>`).join("") : "<!-- 子清單空 -->"}`, "  </ul></li>"] : []),
        s3 ? "  <li>鎖門</li>" : "",
        "</ol>",
      ].filter(Boolean);
      const inner = m
        ? `<ul>${subItems.length ? subItems.map(t => `<li class="hl">${t}</li>`).join("") : "<li>（子清單待放）</li>"}</ul>`
        : "";
      body = `<ol>` +
        (s1 ? "<li>搬桌</li>" : "") +
        (s2 ? `<li>清溝${inner}</li>` : "") +
        (s3 ? '<li class="hl">鎖門</li>' : "") +
        `</ol>` +
        '<p class="note">本章的 li 放在 ol 或 ul 裡；子清單 ul 裝在第二個 li 裡面。</p>';
      wallBlocks = [
        { kind: "ol", text: [s1 && "1.搬桌", s2 && "2.清溝", s3 && "3.鎖門"].filter(Boolean).join(" ") || "清單空著", dim: !s1 && !s2 && !s3 },
        { kind: "ul", text: m ? `子清單：${subItems.join("、") || "空"}` : "無子清單", dim: !m },
      ];
      hl = m
        ? { line: 4, part: "mount", reason: "子清單在 li 內" }
        : s3
          ? { line: sourceLines.findIndex(l => l.includes("鎖門")) + 1, part: "stair-3", reason: "拆橋補回第三項" }
          : { line: 1, part: "stair-1", reason: "排好主清單" };
    } else if (r === "8") {
      file = "guide.html"; title = "石骨城導覽";
      const sl = occupant(at, "split-left"), sr = occupant(at, "split-right");
      const h1 = occupant(at, "base-slot"), h2 = occupant(at, "mid-slot"), h3 = occupant(at, "top-slot");
      const m = occupant(at, "bridge-mount"), core = occupant(at, "bridge-core");
      solved = !!(sl && sr && h3 && core);
      sourceLines = [
        sl ? "<p>城門簡介</p>" : "<!-- 全框壓住石座 -->",
        sr ? "<p>參觀須知</p>" : "",
        h1 ? "<h1>石骨城導覽</h1>" : "",
        h2 ? "<h2>高塔區</h2>" : "",
        h3 ? "<h3>觀景台</h3>" : "",
        m ? `<ul>${core ? "<li>觀景橋芯</li>" : "<!-- 待放一項 -->"}</ul>` : "",
      ].filter(Boolean);
      if (!sourceLines.length) sourceLines = ["<!-- 拆開整框露出石座 -->"];
      body = (sl ? "<p>城門簡介</p>" : "") +
        (sr ? "<p>參觀須知</p>" : "") +
        (!sl && !sr ? '<p class="err">全框壓住石座，還沒分成兩段 p。</p>' : "") +
        (h1 ? "<h1>石骨城導覽</h1>" : "") +
        (h2 ? "<h2>高塔區</h2>" : "") +
        (h3 ? "<h3>觀景台</h3>" : "") +
        (m ? `<ul>${core ? '<li class="hl">觀景橋芯</li>' : "<li>（待放景點）</li>"}</ul>` : "") +
        '<p class="note">本房橋芯只有一顆，ul 裡只列一項景點。</p>';
      wallBlocks = [
        { kind: "p", text: sl && sr ? "兩段簡介已分" : "拆開 p 露石座", dim: !(sl && sr), err: !(sl && sr) },
        { kind: "h1", text: [h1 && "h1", h2 && "h2", h3 && "h3"].filter(Boolean).join(" › ") || "標題待疊", dim: !h1 },
        { kind: "ul", text: core ? "• 觀景橋芯（1項）" : "景點待放", dim: !core },
      ];
      hl = core ? { line: sourceLines.length, part: "bridge-core", reason: "景點 li 就位" }
        : h3 ? { line: sourceLines.findIndex(l => l.includes("<h3")) + 1, part: "top-slot", reason: "三級標題就位" }
          : sl && sr ? { line: 2, part: "split-right", reason: "雙 p 露出石座" }
            : { line: 1, part: "whole", reason: "先拆全框成雙 p" };
    }

    const finalHl = diffHighlight("stack", r, prev, st, hl);
    if (finalHl.line === 0) finalHl.line = hl.line;
    return {
      zone: "stack", roomId: r, key: `stack-${r}`, file, title, solved, error,
      sourceLines: sourceLines.slice(0, 8),
      html: wrapHtml(title, body),
      wallBlocks,
      highlight: { ...finalHl, reason: clip(finalHl.reason || hl.reason) },
      demoNotice,
    };
  }

  function renderFrames(r, st, prev) {
    const at = st.at, on = st.on;
    let file = "gallery.html", title = "懸門畫廊", sourceLines = [], body = "", wallBlocks = [], error = false, solved = false, demoNotice = "", speech = null;
    let hl = { line: 1, part: "", reason: "等待操作" };

    if (r === "2") {
      file = "links.html"; title = "傳送目錄";
      const d1 = occupant(at, "door1"), d2 = occupant(at, "door2");
      solved = !!(d1 && d2);
      const linkLine = (occ, num) => occ
        ? `<a href="${PLAQUE_INFO[occ].href}">${PLAQUE_INFO[occ].label}</a>`
        : `<a>門 ${num}（未掛 href）</a>`;
      sourceLines = [linkLine(d1, 1), linkLine(d2, 2)];
      const row = (occ, num) => occ
        ? `<p><a class="hl" href="#${esc(occ)}">${PLAQUE_INFO[occ].label}</a> <span class="badge ok-tag">可連</span></p>`
        : `<p><span class="off">門 ${num}（死門：沒掛 href）</span></p>`;
      body = row(d1, 1) + row(d2, 2) + '<p class="note">href 是要去的位置，標籤夾住的才是給人看的字。中文檔名也合法。</p>';
      wallBlocks = [
        { kind: "a", text: d1 ? `${PLAQUE_INFO[d1].label} (${PLAQUE_INFO[d1].href})` : "門 1 死門", dim: !d1 },
        { kind: "a", text: d2 ? `${PLAQUE_INFO[d2].label} (${PLAQUE_INFO[d2].href})` : "門 2 死門", dim: !d2 },
      ];
      hl = d2 ? { line: 2, part: "door2", reason: "鹿島連結可用" }
        : d1 ? { line: 1, part: "door1", reason: "鴉島連結可用" }
          : { line: 1, part: "door1", reason: "掛門牌啟用連結" };
    } else if (r === "3") {
      file = "cliff-guide.html"; title = "斷崖圖鑑";
      const pic = occupant(at, "frame");
      solved = pic === "rail";
      if (!pic) {
        sourceLines = ['<img src="" alt="兩邊有扶手的石橋">'];
        body = `<div class="row">${INLINE_SVG.empty}<div><b>待放圖</b><br><small>alt="兩邊有扶手的石橋"</small></div></div>` +
          '<p class="note">img 是單標籤，沒有結尾標籤。圖還沒放進框時，先顯示「待放圖」。</p>';
        wallBlocks = [{ kind: "img", text: "待放圖（扶手石橋）", dim: true }];
        hl = { line: 1, part: "frame", reason: "空框待放圖片" };
      } else {
        const src = PIC_SRC[pic], good = pic === "rail";
        const label = pic === "fall" ? "瀑布" : pic === "broken" ? "斷橋" : "扶手橋";
        error = !good;
        sourceLines = [`<img src="${src}" alt="兩邊有扶手的石橋">`];
        body = `<div class="row ${good ? "hl" : "err"}">${INLINE_SVG[PIC_SVG[pic]]}<div><b>${label}</b><br><small>${src}</small></div></div>` +
          `<p class="note">${good ? "圖片與描述相符，扶手石橋搭起來了。" : "放進來的圖跟「兩邊有扶手的石橋」對不上。"}</p>`;
        wallBlocks = [{ kind: "img", text: `${label} (${src})`, err: !good }];
        hl = { line: 1, part: "frame", reason: good ? "扶手橋圖對了" : `${label}與描述不符` };
      }
    } else if (r === "4") {
      file = "transfer.html"; title = "多島換乘表";
      const d1 = occupant(at, "door1"), d2 = occupant(at, "door2"), d3 = occupant(at, "door3");
      solved = !!on.gate;
      const lineOf = (label, occ) => occ
        ? `<a href="${PLAQUE_INFO[occ].href}">${label}→${PLAQUE_INFO[occ].label}</a>`
        : `<a>${label}（待命）</a>`;
      sourceLines = [lineOf("門一", d1), lineOf("門二", d2), lineOf("門三", d3)];
      const row = (label, occ) => occ
        ? `<p><span class="badge ok-tag">可連</span> <a href="#${esc(occ)}">${label} → ${PLAQUE_INFO[occ].label}</a></p>`
        : `<p><span class="badge">待命</span> <span class="off">${label}（無牌，已失效）</span></p>`;
      body = row("門一", d1) + row("門二", d2) + row("門三", d3) +
        '<p class="note">牌召回後，原本那座門的連結立刻變灰失效。</p>';
      wallBlocks = [
        { kind: "a", text: d1 ? `門一→${PLAQUE_INFO[d1].label}` : "門一 待命", dim: !d1 },
        { kind: "a", text: d2 ? `門二→${PLAQUE_INFO[d2].label}` : "門二 待命", dim: !d2 },
        { kind: "a", text: d3 ? `門三→${PLAQUE_INFO[d3].label}` : "門三 待命", dim: !d3 },
      ];
      hl = d3 ? { line: 3, part: "door3", reason: "門三連結啟用" }
        : d2 ? { line: 2, part: "door2", reason: "門二連結啟用" }
          : d1 ? { line: 1, part: "door1", reason: "門一連結啟用" }
            : { line: 1, part: "door1", reason: "掛牌啟用換乘" };
    } else if (r === "5") {
      file = "voice-guide.html"; title = "語音圖鑑";
      const c1 = occupant(at, "card1"), c2 = occupant(at, "card2");
      const ok1 = c1 === "litLamp", ok2 = c2 === "fire";
      solved = ok1 && ok2;
      error = !!(c1 && !ok1) || !!(c2 && !ok2);
      const t1 = c1 ? CARD_ALT[c1] : "", t2 = c2 ? CARD_ALT[c2] : "";
      sourceLines = [
        `<img src="lamp.png" alt="${t1}">`,
        `<img src="brazier.png" alt="${t2}">`,
      ];
      speech = [
        { target: "亮的銅吊燈", heard: t1 || "（未填 alt）", ok: ok1 },
        { target: "旺的火盆", heard: t2 || "（未填 alt）", ok: ok2 },
      ];
      body = `<div class="row">${INLINE_SVG.lamp}<div class="say ${ok1 ? "ok" : "bad"}"><b>守衛聽到的話：</b><br>${t1 ? esc(t1) : "（沒寫說明）"} ${ok1 ? "✓" : "✕"}</div></div>` +
        `<div class="row">${INLINE_SVG.brazier}<div class="say ${ok2 ? "ok" : "bad"}"><b>守衛聽到的話：</b><br>${t2 ? esc(t2) : "（沒寫說明）"} ${ok2 ? "✓" : "✕"}</div></div>` +
        '<p class="note">alt 給看不見圖的人聽，破圖時也可能顯示；純裝飾圖寫 alt=""。</p>';
      wallBlocks = [
        { kind: "voice", text: `吊燈：${t1 || "空"}`, ok: ok1, err: !!(c1 && !ok1) },
        { kind: "voice", text: `火盆：${t2 || "空"}`, ok: ok2, err: !!(c2 && !ok2) },
      ];
      hl = solved ? { line: 2, part: "card2", reason: "兩幅 alt 全對" }
        : ok1 ? { line: 2, part: "card2", reason: "換火盆的 alt" }
          : { line: 1, part: "card1", reason: "吊燈 alt 不符" };
    } else if (r === "6") {
      /* 第 6 房缺角門牌示範：不用 href="???"，固定用 cro.html + 模擬伺服器找不到 */
      file = "cro.html"; title = "缺角牌（模擬 404）";
      error = true;
      sourceLines = ['<a href="cro.html">鴉島</a>'];
      body = '<p class="err"><b>模擬：伺服器說找不到（404）</b><br>檔名寫成 <code>cro.html</code>（缺了字），這個檔案不存在。</p>' +
        '<p class="note">正確檔名是 <code>crow.html</code>；404 是伺服器回的，中文檔名也合法。</p>';
      wallBlocks = [{ kind: "a", text: "cro.html 找不到(404)", err: true }];
      hl = { line: 1, part: "chip", reason: "模擬伺服器找不到" };
      demoNotice = "模擬：伺服器說找不到（404）";
    } else if (r === "7") {
      file = "two-floor.html"; title = "雙層密室圖";
      const wl = occupant(at, "wallL"), stp = occupant(at, "stairs"), wu = occupant(at, "wallU");
      solved = !!on.gate;
      sourceLines = [
        `<section>上欄：${wu ? `<img src="${PIC_SRC[wu]}" alt="密門">` : "<!-- 空 -->"}</section>`,
        `<section>中區：${stp ? `<img src="${PIC_SRC[stp]}" alt="石階">` : "<!-- 空 -->"}</section>`,
        `<section>下欄：${wl ? `<img src="${PIC_SRC[wl]}" alt="拱門">` : "<!-- 空 -->"}</section>`,
      ];
      const cell = (lbl, occ) => `<div class="row">${occ ? INLINE_SVG[PIC_SVG[occ]] : INLINE_SVG.empty}<div><b>${lbl}</b><br><small>${occ ? PIC_SRC[occ] : "待放圖"}</small></div></div>`;
      body = cell("上層密門", wu) + cell("中區石階", stp) + cell("下層拱門", wl);
      wallBlocks = [
        { kind: "img", text: `上欄：${wu ? PIC_SRC[wu] : "空"}`, dim: !wu },
        { kind: "img", text: `中區：${stp ? PIC_SRC[stp] : "空"}`, dim: !stp },
        { kind: "img", text: `下欄：${wl ? PIC_SRC[wl] : "空"}`, dim: !wl },
      ];
      hl = wu === "doorPic" ? { line: 1, part: "wallU", reason: "門畫搬至上欄" }
        : stp === "ladder" ? { line: 2, part: "stairs", reason: "梯畫補進中區" }
          : { line: 3, part: "wallL", reason: "下欄放門畫" };
    } else if (r === "8") {
      file = "manual.html"; title = "畫廊手冊";
      const d1 = occupant(at, "door1"), d2 = occupant(at, "door2"), d3 = occupant(at, "door3"), d4 = occupant(at, "door4");
      const bf = occupant(at, "bridgeFrame"), lf = occupant(at, "lampFrame");
      const d4Open = !!(d4 && on.door4);
      solved = !!on.door4;
      const aLine = (num, occ, active) => active
        ? `<a href="${PLAQUE_INFO[occ].href}">門${num}:${PLAQUE_INFO[occ].label}</a>`
        : `<a>門${num}:${occ ? "上鎖" : "失效"}</a>`;
      sourceLines = [
        aLine(1, d1, !!d1),
        aLine(2, d2, !!d2),
        aLine(3, d3, !!d3),
        aLine(4, d4, d4Open),
        `<img src="${bf ? PIC_SRC[bf] : ""}" alt="跨過缺口的石橋">`,
        `<img src="${lf ? PIC_SRC[lf] : ""}" alt="照亮暗處的燈">`,
      ];
      const dBadge = (num, occ, active) => active
        ? `<span class="badge ok-tag">門${num} 可連</span>`
        : `<span class="badge">${num === 4 ? "門4 上鎖" : `門${num} 失效`}</span>`;
      body = `<p>${dBadge(1, d1, !!d1)} ${dBadge(2, d2, !!d2)} ${dBadge(3, d3, !!d3)} ${dBadge(4, d4, d4Open)}</p>` +
        `<div class="grid2"><div class="box">${bf ? INLINE_SVG[PIC_SVG[bf]] : INLINE_SVG.empty}<br><small>${bf ? PIC_SRC[bf] : "缺口待放圖"}</small></div>` +
        `<div class="box">${lf ? INLINE_SVG[PIC_SVG[lf]] : INLINE_SVG.empty}<br><small>${lf ? PIC_SRC[lf] : "暗處待放圖"}</small></div></div>` +
        '<p class="note">月牌固定在第四門，開鎖才啟用；召回的牌原門立刻失效。</p>';
      wallBlocks = [
        { kind: "a", text: [d1 && "門1", d2 && "門2", d3 && "門3", d4Open && "門4"].filter(Boolean).join(" ") || "四門待命", dim: !d1 && !d2 && !d3 && !d4Open },
        { kind: "img", text: `橋:${bf ? "有" : "空"} 燈:${lf ? "亮" : "暗"}`, dim: !bf && !lf },
      ];
      hl = d4Open ? { line: 4, part: "door4", reason: "第四門開鎖啟用" }
        : lf === "lampPic" ? { line: 6, part: "lampFrame", reason: "吊燈圖照亮鑰匙" }
          : bf === "bridgePic" ? { line: 5, part: "bridgeFrame", reason: "石橋圖接通對岸" }
            : { line: 1, part: "door1", reason: "牌在哪門才可連" };
    }

    const finalHl = diffHighlight("frames", r, prev, st, hl);
    if (finalHl.line === 0) finalHl.line = hl.line;
    return {
      zone: "frames", roomId: r, key: `frames-${r}`, file, title, solved, error,
      sourceLines: sourceLines.slice(0, 8),
      html: wrapHtml(title, body),
      wallBlocks,
      highlight: { ...finalHl, reason: clip(finalHl.reason || hl.reason) },
      demoNotice,
      speech,
    };
  }

  const BODY_TAG = { head: "<header>", body: "<main>", foot: "<footer>", bag: "" };
  const BODY_CLOSE = { head: "</header>", body: "</main>", foot: "</footer>" };
  const BODY_TEXT = { head: "石城公所", body: "入廳辦理事項", foot: "頁尾：工務所", bag: "（工具袋・非標籤）" };

  function renderGiant(r, st, prev) {
    const at = st.at, on = st.on, seen = st.seen;
    let file = "hall.html", title = "石巨人之廳", sourceLines = [], body = "", wallBlocks = [], error = false, solved = false, demoNotice = "", tabs = null;
    let hl = { line: 1, part: "", reason: "等待組裝" };

    if (r === "2") {
      file = "index.html"; title = "公所首頁";
      const top = occupant(at, "slot_head"), mid = occupant(at, "slot_body"), bot = occupant(at, "slot_foot");
      const orderOk = top === "head" && mid === "body" && bot === "foot";
      error = !!(seen.wobble?.length) || (!!(top || mid || bot) && !orderOk && ((top && top !== "head") || (mid && mid !== "body") || (bot && bot !== "foot")));
      solved = !!(seen.awake && orderOk);
      const line = occ => occ ? `${BODY_TAG[occ]}${BODY_TEXT[occ]}${BODY_CLOSE[occ]}` : "<!-- 空槽 -->";
      sourceLines = [line(top), line(mid), line(bot)];
      const box = (occ, pos) => occ
        ? `<div class="box ${((pos === "top" && occ !== "head") || (pos === "mid" && occ !== "body") || (pos === "bot" && occ !== "foot")) ? "err" : "hl"}"><span class="badge">${esc(BODY_TAG[occ])}</span> ${BODY_TEXT[occ]}</div>`
        : `<div class="box" style="color:#94a3b8">（${pos === "top" ? "上槽" : pos === "mid" ? "中槽" : "下槽"}空）</div>`;
      body = box(top, "top") + box(mid, "mid") + box(bot, "bot") +
        '<p class="note">沒有另外設定樣式時，寫在前面的先出現，標籤名不會自動排位置。</p>';
      wallBlocks = [
        { kind: "sec", text: top ? `上：${BODY_TAG[top]}` : "上槽空", err: !!(top && top !== "head"), dim: !top },
        { kind: "sec", text: mid ? `中：${BODY_TAG[mid]}` : "中槽空", err: !!(mid && mid !== "body"), dim: !mid },
        { kind: "sec", text: bot ? `下：${BODY_TAG[bot]}` : "下槽空", err: !!(bot && bot !== "foot"), dim: !bot },
      ];
      hl = solved ? { line: 1, part: "slot_head", reason: "語意順序正確" }
        : error ? { line: 1, part: seen.wobble?.[0] || "slot_head", reason: "照錯的順序顯示" }
          : { line: 1, part: "slot_head", reason: "放對頭身腳順序" };
    } else if (r === "3") {
      file = "visitor.html"; title = "訪客登記";
      const core = occupant(at, "slot_body"), num = occupant(at, "slot_gold_round"), sq = occupant(at, "slot_square");
      const errSlot = seen.firstError?.slot;
      const errReason = seen.firstError?.reason;
      error = !!errSlot;
      solved = !!(seen.awake && core === "body" && num);
      if (errSlot === "slot_gold_round" && errReason === "missing_required") {
        demoNotice = "示範提示：請填寫這一格";
      }
      sourceLines = [
        "<form>",
        `  <label for="qty">人數</label>`,
        `  <input id="qty" type="number" value="${num ? "3" : ""}" required>`,
        `  <label for="seal">日徽</label>`,
        `  <input id="seal" type="text" value="${sq ? "日徽" : ""}">`,
        `  <button type="submit">送出</button>`,
        "</form>",
      ];
      const numCls = errSlot === "slot_gold_round" ? "req err" : num ? "req hl" : "req";
      const sqCls = errSlot === "slot_square" ? "err" : sq ? "hl" : "";
      body = `<form>` +
        `<label for="qty">人數 <input id="qty" class="${numCls}" type="number" readonly value="${num ? "3" : ""}"> <span class="badge">required</span></label>` +
        `<label for="seal">日徽 <input id="seal" class="${sqCls}" type="text" readonly value="${sq ? "日徽" : ""}"> <span class="badge">選填</span></label>` +
        `<button type="button">送出</button></form>` +
        '<p class="note">required 只擋沒填；型別由 type 管，number 也收得下負數。</p>';
      wallBlocks = [
        { kind: "inp", text: `人數:${num ? "3" : "未填"} (必填)`, err: errSlot === "slot_gold_round" },
        { kind: "inp", text: `日徽:${sq ? "已填" : "略"} (選填)`, dim: !sq },
      ];
      hl = errSlot === "slot_gold_round"
        ? { line: 3, part: "slot_gold_round", reason: "必填欄不可空" }
        : solved ? { line: 6, part: "wake", reason: "登記送出成功" }
          : { line: 3, part: "slot_gold_round", reason: "數字必填日徽選" };
    } else if (r === "4") {
      file = "landmarks.html"; title = "公所地標";
      const s1 = occupant(at, "slot_1"), s2 = occupant(at, "slot_2"), s3 = occupant(at, "slot_3");
      const lit = seen.birdLit || {};
      const litCount = ["slot_1", "slot_2", "slot_3"].filter(id => lit[id]).length;
      solved = litCount === 3;
      error = !!(seen.firstError && seen.firstError.reason !== "empty");
      const tagOf = occ => !occ ? "<!-- 空 -->"
        : occ === "glyph_1" ? "<footer>足紋</footer>"
          : occ === "glyph_2" ? "<main>核心</main>"
            : occ === "glyph_3" ? "<header>冠頂</header>"
              : "<div>素石</div>";
      sourceLines = [tagOf(s1), tagOf(s2), tagOf(s3)];
      const row = (id, occ, expect) => {
        const isLit = !!lit[id];
        const isBlank = occ && occ.startsWith("blank_");
        return `<div class="skip ${isLit ? "lit" : isBlank ? "err" : ""}">${expect}：${occ ? esc(tagOf(occ)) : "空"} ${isLit ? "〔地標已亮〕" : isBlank ? "〔鳥飛過・無地標〕" : "〔待拉繩〕"}</div>`;
      };
      body = row("slot_1", s1, "足→footer") + row("slot_2", s2, "核→main") + row("slot_3", s3, "冠→header") +
        '<p class="note">地標讓讀螢幕直接跳區；沒標籤仍可靠標題等找，只是比較慢。</p>';
      wallBlocks = [
        { kind: "sec", text: `footer ${lit.slot_1 ? "已亮" : s1?.startsWith("blank") ? "飛過" : "暗"}`, dim: !lit.slot_1, err: !!s1?.startsWith("blank") },
        { kind: "sec", text: `main ${lit.slot_2 ? "已亮" : s2?.startsWith("blank") ? "飛過" : "暗"}`, dim: !lit.slot_2, err: !!s2?.startsWith("blank") },
        { kind: "sec", text: `header ${lit.slot_3 ? "已亮" : s3?.startsWith("blank") ? "飛過" : "暗"}`, dim: !lit.slot_3, err: !!s3?.startsWith("blank") },
      ];
      hl = seen.firstError?.reason === "blank_stone"
        ? { line: Number(seen.firstError.slot.at(-1)) || 1, part: seen.firstError.slot, reason: "div 無地標飛過" }
        : litCount ? { line: litCount, part: `slot_${litCount}`, reason: `拉繩亮起 ${litCount} 區` }
          : { line: 1, part: "slot_1", reason: "拉繩才逐一亮起" };
    } else if (r === "5") {
      file = "pass.html"; title = "夜間通行證";
      const s1 = occupant(at, "slot_1"), s2 = occupant(at, "slot_2"), s3 = occupant(at, "slot_3");
      const val = id => id === "g_2" ? "2" : id === "g_3" ? "3" : id === "g_5" ? "5" : id === "n_ok" ? "日徽" : id === "n_chip" ? "日徽(缺)" : "";
      const errSlot = seen.firstError?.slot;
      error = !!errSlot;
      solved = !!seen.awake;
      sourceLines = [
        "<form>",
        `  <label for="l">左爐</label><input id="l" type="number" value="${val(s1)}" required>`,
        `  <label for="r">右爐</label><input id="r" type="number" value="${val(s2)}" required>`,
        `  <label for="e">徽記</label><input id="e" type="text" value="${val(s3)}" required>`,
        "  <button>送出</button>",
        "</form>",
      ];
      const cls = id => errSlot === id ? "req err" : occupant(at, id) ? "req hl" : "req";
      const errMsg = seen.firstError
        ? ({ too_high: "合計超過 6（公所規定）", too_low: "合計不足 5（公所規定）", chipped: "日徽須完整（公所規定）", wrong_shape: "形狀與欄位型別不符", missing_required: "必填欄不可空", wrong_emblem: "徽記不合（公所規定）" }[seen.firstError.reason] || "有錯處")
        : "";
      body = `<form>` +
        `<label>左爐 <input class="${cls("slot_1")}" readonly value="${esc(val(s1))}"></label>` +
        `<label>右爐 <input class="${cls("slot_2")}" readonly value="${esc(val(s2))}"></label>` +
        `<label>徽記 <input class="${cls("slot_3")}" readonly value="${esc(val(s3))}"></label>` +
        `<button type="button">送出</button></form>` +
        (errMsg ? `<p class="err">第一個錯處：${esc(errMsg)}</p>` : "") +
        '<p class="note">合計 5～6 與完整日徽皆為<b>公所規定</b>，不是 HTML 內建功能。</p>';
      wallBlocks = [
        { kind: "inp", text: `左:${val(s1) || "空"} 右:${val(s2) || "空"}`, err: errSlot === "slot_1" || errSlot === "slot_2" },
        { kind: "inp", text: `徽記:${val(s3) || "空"} (公所規定)`, err: errSlot === "slot_3" },
      ];
      if (errSlot) demoNotice = `第一個錯處：${errMsg}`;
      hl = errSlot === "slot_3" ? { line: 4, part: "slot_3", reason: "公所規定徽記錯" }
        : errSlot ? { line: errSlot === "slot_2" ? 3 : 2, part: errSlot, reason: "先改第一個錯處" }
          : solved ? { line: 5, part: "wake", reason: "通行證已核准" }
            : { line: 2, part: "slot_1", reason: "合計5～6公所規定" };
    } else if (r === "7") {
      file = "two-giants.html"; title = "閘門頁／升空頁";
      const lowAll = occupant(at, "low_foot") === "foot" && occupant(at, "low_body") === "body" && occupant(at, "low_head") === "head";
      const upAll = occupant(at, "up_foot") === "foot" && occupant(at, "up_body") === "body" && occupant(at, "up_head") === "head";
      const latched = !!on.latch_down;
      const bagIn = Object.entries(at).find(([k, v]) => k === "bag" && !String(v).startsWith("home:"));
      solved = !!(latched && upAll && seen.awakeUp);
      error = !!(seen.wobble?.length) || !!bagIn;
      const activeTab = upAll || seen.awakeUp ? "lift" : "gate";
      tabs = [
        { id: "gate", label: "閘門頁", active: activeTab === "gate", stamp: latched ? "門閂已鎖" : "", dim: latched && upAll },
        { id: "lift", label: "升空頁", active: activeTab === "lift", stamp: solved ? "已升空" : "", dim: !upAll },
      ];
      sourceLines = [
        '<nav><a href="gate.html">閘門頁</a> <a href="lift.html">升空頁</a></nav>',
        `<section class="gate">${latched ? "門閂已鎖" : lowAll ? "下尊就緒" : "下尊待組"}</section>`,
        `<section class="lift">${upAll ? "上尊就緒" : "上尊待組"}</section>`,
      ];
      body = `<nav><span class="${activeTab === "gate" ? "on" : "dim"}">閘門頁</span><span class="${activeTab === "lift" ? "on" : "dim"}">升空頁</span></nav>` +
        `<div class="grid2">` +
        `<div class="box ${latched && activeTab === "lift" ? "gray" : activeTab === "gate" ? "hl" : ""}"><b>閘門頁</b><br>${latched ? '<span class="stamp">門閂已鎖</span>' : lowAll ? "三塊就位" : "待組裝"}</div>` +
        `<div class="box ${upAll ? "hl" : "gray"}"><b>升空頁</b><br>${solved ? '<span class="stamp">已升空</span>' : upAll ? "三塊就位" : "待搬部件"}</div></div>` +
        (bagIn ? '<p class="err">工具袋不是 HTML 標籤，裝上去會晃動。</p>' : '<p class="note">&lt;nav&gt; 刻在兩頁共用的導覽列；工具袋不刻字，只是干擾件。</p>');
      wallBlocks = [
        { kind: "nav", text: "<nav> 閘門頁｜升空頁" },
        { kind: "sec", text: `左：${latched ? "門閂已鎖" : lowAll ? "就緒" : "待組"}`, dim: latched && upAll },
        { kind: "sec", text: `右：${solved ? "已升空" : upAll ? "就緒" : "待組"}`, dim: !upAll },
      ];
      hl = bagIn ? { line: 2, part: "bag", reason: "工具袋非標籤" }
        : solved ? { line: 3, part: "up_head", reason: "右頁升空完成" }
          : upAll ? { line: 3, part: "up_head", reason: "部件搬至右頁" }
            : latched ? { line: 2, part: "low_head", reason: "左頁蓋門閂已鎖" }
              : { line: 1, part: "", reason: "共用 nav 導覽列" };
    } else if (r === "8") {
      file = "activate.html"; title = "巨人啟用單";
      const h = occupant(at, "slot_head"), b = occupant(at, "slot_body"), f = occupant(at, "slot_foot");
      const pf = occupant(at, "pwr_foot"), pb = occupant(at, "pwr_body"), ph = occupant(at, "pwr_head");
      const val = id => id === "g_1" ? "1" : id === "g_3" ? "3" : id === "g_4" ? "4" : id === "n_ok" ? "日徽" : "";
      const errSlot = seen.firstError?.slot;
      error = !!errSlot || !!(seen.wobble?.length);
      solved = !!seen.awake;
      sourceLines = [
        `${h ? "<header>" : "<!-- 缺 head -->"}${b ? "<main>" : ""}${f ? "<footer>" : ""}`,
        "<form>",
        `  <input type="number" value="${val(pf)}" required>`,
        `  <input type="text" value="${val(pb)}" required>`,
        `  <input type="number" value="${val(ph)}" required>`,
        "  <button>核准起身</button>",
        "</form>",
      ];
      const errMsg = seen.firstError
        ? ({ too_high: "合計超過 6（公所規定）", too_low: "合計不足 5（公所規定）", wrong_shape: "形狀與型別不符", missing_required: "必填欄不可空" }[seen.firstError.reason] || "有錯處")
        : "";
      body = `<div class="box">${h === "head" ? '<span class="badge ok-tag">&lt;header&gt;</span>' : ""} ${b === "body" ? '<span class="badge ok-tag">&lt;main&gt;</span>' : ""} ${f === "foot" ? '<span class="badge ok-tag">&lt;footer&gt;</span>' : ""} ${(!h && !b && !f) ? "（先組三塊骨架）" : ""}</div>` +
        `<form>` +
        `<label>左爐 <input class="${errSlot === "pwr_foot" ? "req err" : pf ? "req hl" : "req"}" readonly value="${esc(val(pf))}"></label>` +
        `<label>徽記 <input class="${errSlot === "pwr_body" ? "req err" : pb ? "req hl" : "req"}" readonly value="${esc(val(pb))}"></label>` +
        `<label>右爐 <input class="${errSlot === "pwr_head" ? "req err" : ph ? "req hl" : "req"}" readonly value="${esc(val(ph))}"></label>` +
        `<button type="button">${solved ? "核准起身 ✓" : "核准起身"}</button></form>` +
        (errMsg ? `<p class="err">第一個錯處：${esc(errMsg)}</p>` : "") +
        '<p class="note">合計 5～6 與完整日徽是<b>公所規定</b>。</p>';
      wallBlocks = [
        { kind: "sec", text: `骨架：${[h, b, f].filter(Boolean).length}/3`, dim: !h || !b || !f },
        { kind: "inp", text: `爐:${val(pf) || "空"}+${val(ph) || "空"} 徽:${val(pb) || "空"}`, err: !!errSlot },
      ];
      if (errSlot) demoNotice = `第一個錯處：${errMsg}`;
      hl = solved ? { line: 6, part: "wake", reason: "核准起身通過" }
        : errSlot ? { line: 3, part: errSlot, reason: "公所規定先改錯" }
          : (pf && ph && pb) ? { line: 6, part: "wake", reason: "拉按鈕送出表單" }
            : { line: 1, part: "slot_head", reason: "組骨架填三必填" };
    }

    const finalHl = diffHighlight("giant", r, prev, st, hl);
    if (finalHl.line === 0) finalHl.line = hl.line;
    return {
      zone: "giant", roomId: r, key: `giant-${r}`, file, title, solved, error,
      sourceLines: sourceLines.slice(0, 8),
      html: wrapHtml(title, body),
      wallBlocks,
      highlight: { ...finalHl, reason: clip(finalHl.reason || hl.reason) },
      demoNotice,
      tabs,
    };
  }

  function render(zone, roomId, state, prevState = null) {
    const z = normZone(zone), r = normRoom(roomId);
    const st = safeState(state);
    const prev = prevState ? safeState(prevState) : null;
    if (z === "stack") return renderStack(r, st, prev);
    if (z === "frames") return renderFrames(r, st, prev);
    if (z === "giant") return renderGiant(r, st, prev);
    throw new Error(`Ch1Board: 未知關卡 ${zone}-${roomId}`);
  }

  function renderBrokenLink() {
    return renderFrames("6", safeState(null), null);
  }

  /* 供守衛與 Boss 答錯時快速產生真實 HTML 示範片段 */
  function demoHtml(title, body) {
    return wrapHtml(title, body);
  }

  const api = {
    itemTag, carryTag, slotTag, npcIntro, render, renderBrokenLink, demoHtml,
    INLINE_SVG, ITEM_TAGS, SLOT_TAGS, NPC_INTROS,
    ROOM_LIST: {
      stack: ["2", "3", "4", "5", "7", "8"],
      frames: ["2", "3", "4", "5", "7", "8"],
      giant: ["2", "3", "4", "5", "7", "8"],
    },
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Ch1Board = api;
})(typeof globalThis === "object" ? globalThis : this);
