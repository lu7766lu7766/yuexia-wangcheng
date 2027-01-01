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
      slot_gold_round: '<label>人數\n<input type="number" required>',
      slot_square: '<label>日徽\n<input type="text">',
      slot_1: '<label>左爐\n<input type="number" required>',
      slot_2: '<label>右爐\n<input type="number" required>',
      slot_3: '<label>徽記\n<input type="text" required>',
      pwr_foot: '<label>左爐\n<input type="number" required>',
      pwr_body: '<label>徽記\n<input type="text" required>',
      pwr_head: '<label>右爐\n<input type="number" required>',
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
    decoBorder: '<svg viewBox="0 0 80 48" width="80" height="48" aria-hidden="true"><rect width="80" height="48" rx="4" fill="#231c2e"/><rect x="6" y="8" width="68" height="32" rx="3" fill="none" stroke="#d9b465" stroke-width="2.5" stroke-dasharray="6 3"/><path d="M12 24h56M20 14l4 10-4 10M60 14l-4 10 4 10" fill="none" stroke="#fde68a" stroke-width="2"/></svg>',
  };

  function svgDataUri(name) {
    const raw = INLINE_SVG[name] || INLINE_SVG.empty;
    const withNs = raw.includes("xmlns=") ? raw : raw.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(withNs)}`;
  }

  function realImg(svgKey, alt, cls = "") {
    return `<img${cls ? ` class="${esc(cls)}"` : ""} src="${svgDataUri(svgKey)}" alt="${esc(alt)}" width="80" height="48">`;
  }

  const DOC_CSS = [
    "*{box-sizing:border-box}",
    "body{margin:0;padding:8px 11px;background:#f5f2e8;color:#1e2430;font:13.5px/1.42 'PingFang TC','Noto Sans TC',sans-serif}",
    "h1{margin:2px 0 5px;font-size:20px;line-height:1.22;border-left:4px solid #35548d;padding-left:8px}",
    "h2{margin:3px 0 3px 8px;font-size:15.5px;line-height:1.22;color:#27406b}",
    "h3{margin:2px 0 3px 20px;font-size:13.5px;line-height:1.22;color:#475569}",
    "header,main,footer,section{display:block;padding:4px 7px;margin:3px 0;border:1px solid #94a3b8;border-radius:5px;background:#fff}",
    "p{margin:5px 0;padding:4px 7px;background:#fff;border:1px solid #d6d0c4;border-radius:4px}",
    "ol,ul{margin:4px 0 5px;padding-left:24px}",
    "li{margin:2px 0}",
    "img{display:block;flex:0 0 auto;border-radius:4px}",
    "a{color:#1d4ed8;text-decoration:underline;font-weight:700}",
    ".off{color:#64748b;text-decoration:none;background:#e2e8f0;padding:1px 6px;border-radius:3px}",
    ".hl{outline:2px solid #d97706;outline-offset:1px;background:#fef3c7!important}",
    ".err{outline:2px solid #dc2626;outline-offset:1px;background:#fee2e2!important;color:#991b1b}",
    ".note{font-size:12px;color:#475569;margin:4px 0 0;padding:3px 6px;background:#ece7da;border-color:#c8c0ad}",
    ".row{display:flex;gap:10px;align-items:center;margin:5px 0;padding:5px 6px;background:#fff;border:1px solid #d6d0c4;border-radius:5px}",
    ".say{flex:1;padding:5px 7px;border-radius:6px;background:#1e293b;color:#f8fafc;font-size:12.5px}",
    ".say.ok{border:2px solid #22c55e}.say.bad{border:2px solid #ef4444}",
    ".box{padding:5px 7px;margin:3px 0;border:1px solid #94a3b8;border-radius:5px;background:#fff}",
    ".badge{display:inline-block;font-size:10.5px;font-weight:700;padding:1px 4px;border-radius:3px;background:#e2e8f0;color:#1e293b;margin-right:3px}",
    ".ok-tag{background:#dcfce7;color:#166534}.bad-tag{background:#fee2e2;color:#991b1b}",
    "form{display:flex;flex-direction:column;gap:5px;padding:6px 8px;background:#fff;border:1px solid #cbd5e1;border-radius:6px}",
    "label{font-weight:700;font-size:12.5px;display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap}",
    "input{width:96px;padding:2px 5px;border:1px solid #94a3b8;border-radius:4px;font-size:13px;background:#f8fafc;color:#0f172a}",
    "input.req{border:2px solid #d97706}",
    "button{align-self:flex-start;padding:3px 11px;border-radius:4px;border:1px solid #334155;background:#1e293b;color:#fff;font-size:12.5px;font-weight:700}",
    "button.hl{color:#1e2430;border-color:#d97706}",
    ".g8-lands{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-bottom:4px}",
    ".g8-lands>header,.g8-lands>main,.g8-lands>footer{margin:0;padding:3px 4px;font-size:11.5px;line-height:1.25;text-align:center}",
    ".g8-lands .badge{display:block;margin:0 0 1px;font-size:10px}",
    ".g8-form{padding:5px 7px;gap:4px}",
    ".g8-fields{display:grid;grid-template-columns:1fr 1fr;gap:4px 8px;align-items:center}",
    ".g8-fields label{font-size:11.5px;gap:3px;flex-wrap:nowrap;white-space:nowrap}",
    ".g8-fields input{width:54px;padding:2px 4px;font-size:12px}",
    ".g8-fields .badge{font-size:9.5px;padding:0 3px;margin:0}",
    ".g8-foot{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:2px}",
    ".g8-note{margin:0;padding:2px 5px;font-size:11px;line-height:1.25}",
    "nav{display:flex;gap:6px;margin-bottom:6px;padding:4px 6px;background:#e2e8f0;border-radius:4px}",
    "nav a{padding:2px 8px;border-radius:3px;font-size:12px;font-weight:700;text-decoration:none}",
    "nav a.on{background:#1d4ed8;color:#fff}nav a.dim{background:#cbd5e1;color:#475569}",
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

  function detectDiff(prev, cur) {
    if (!prev) return null;
    const pa = prev.at || {}, ca = cur.at || {};
    const moved = [];
    for (const k of Object.keys({ ...pa, ...ca })) {
      if (pa[k] !== ca[k]) moved.push({ item: k, from: pa[k] || "", to: ca[k] || "" });
    }
    const placed = moved.find(m => m.to && !String(m.to).startsWith("home:") && m.to !== "held" && m.to !== "pocket");
    if (placed) return { kind: "put", ...placed };
    const removed = moved.find(m => m.from && !String(m.from).startsWith("home:") && m.from !== "held" && m.from !== "pocket");
    if (removed) return { kind: "remove", ...removed };
    const pocket = moved.find(m => m.to === "pocket");
    if (pocket) return { kind: "pocket", ...pocket };
    const held = moved.find(m => m.to === "held");
    if (held) return { kind: "pick", ...held };
    const dropped = moved.find(m => String(m.to).startsWith("home:"));
    if (dropped) return { kind: "drop", ...dropped };
    for (const k of Object.keys(cur.on || {})) {
      if (!prev.on?.[k] && cur.on[k]) return { kind: "on", key: k };
    }
    const pl = prev.seen?.birdLit || {}, cl = cur.seen?.birdLit || {};
    for (const k of Object.keys(cl)) {
      if (!pl[k] && cl[k]) return { kind: "lit", slot: k };
    }
    return null;
  }

  const DIFF_ITEM_LABEL = {
    frames: {
      crow: "鴉島門牌", deer: "鹿島門牌", moon: "月島門牌", chip: "缺角門牌",
      fall: "瀑布畫", broken: "斷橋畫", rail: "扶手橋畫",
      bridgePic: "石橋畫", lampPic: "吊燈畫", doorPic: "門畫", ladder: "石階畫",
      litLamp: "亮吊燈牌", darkLamp: "熄吊燈牌", fire: "火盆牌", ladderWords: "石階牌",
      key: "鑰匙",
    },
    giant: {
      bag: "工具袋",
      gauge: "動力石", gauge_alt: "動力石",
      g_1: "1號動力石", g_2: "2號動力石", g_3: "3號動力石", g_4: "4號動力石", g_5: "5號動力石",
      name: "日徽", n_ok: "日徽", n_chip: "缺角日徽",
    },
  };
  const DIFF_SLOT_LABEL = {
    frames: {
      door1: "門一", door2: "門二", door3: "門三", door4: "門四",
      gate: "閘門鎖",
      frame: "畫框", wallL: "下欄", stairs: "中區", wallU: "上欄",
      bridgeFrame: "橋框", lampFrame: "燈框",
      card1: "吊燈說明", card2: "火盆說明", lock4: "門鎖",
    },
    giant: {
      slot_gold_round: "人數欄", slot_square: "日徽欄",
      slot_1: "左爐", slot_2: "右爐", slot_3: "徽記欄",
      pwr_foot: "左爐", pwr_body: "徽記欄", pwr_head: "右爐",
    },
  };

  function diffItemLabel(zone, roomId, itemId) {
    const z = normZone(zone);
    return DIFF_ITEM_LABEL[z]?.[itemId] || itemTag(zone, roomId, itemId).replace(/\n/g, "") || itemId;
  }

  function diffSlotLabel(zone, roomId, slotId) {
    const z = normZone(zone);
    return DIFF_SLOT_LABEL[z]?.[slotId] || slotTag(zone, roomId, slotId).split("\n")[0] || slotId;
  }

  function diffHighlight(zone, roomId, prev, cur, fallback) {
    const d = detectDiff(prev, cur);
    if (!d) return fallback;
    if (d.kind === "put") {
      return { line: fallback.line || 1, part: d.to, reason: clip(`放入${diffSlotLabel(zone, roomId, d.to)}`) };
    }
    if (d.kind === "remove") {
      return { line: fallback.line || 1, part: d.from, reason: clip(`移開${diffItemLabel(zone, roomId, d.item)}`) };
    }
    if (d.kind === "pocket") return { line: fallback.line || 1, part: d.item, reason: "收到鑰匙" };
    if (d.kind === "pick") {
      return { line: fallback.line || 1, part: d.item, reason: clip(`抱起${diffItemLabel(zone, roomId, d.item)}`) };
    }
    if (d.kind === "drop") {
      return { line: fallback.line || 1, part: d.item, reason: clip(`放下${diffItemLabel(zone, roomId, d.item)}`) };
    }
    if (d.kind === "on") return { line: fallback.line || 1, part: d.key, reason: "機關扣住了" };
    if (d.kind === "lit") return { line: fallback.line || 1, part: d.slot, reason: "點亮地標" };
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
    const diff = detectDiff(prev, st);
    const hitSlot = diff?.kind === "put" ? diff.to : diff?.kind === "remove" ? diff.from : "";
    const remTag = (diff?.kind === "remove" && diff.item) ? (itemTag("stack", r, diff.item) || slotTag("stack", r, hitSlot)) : "";
    let file = "stack.html", title = "疊石庭", sourceLines = [], body = "", wallBlocks = [], error = false, solved = false, demoNotice = "", frameHeight = 205;
    let hl = { line: 1, part: "", reason: "等待擺放" };
    let usedDiff = false;

    if (r === "2") {
      file = "curfew.html"; title = "宵禁公告";
      const h1 = occupant(at, "base-slot"), h2 = occupant(at, "mid-slot"), h3 = occupant(at, "top-slot");
      const rem2 = diff?.kind === "remove" ? hitSlot : "";
      solved = !!(h1 && h2 && h3);
      sourceLines = [
        h1 ? "<h1>石骨城宵禁</h1>" : rem2 === "base-slot" ? "<!-- 已移開 <h1> -->" : "<!-- 待放 <h1> -->",
        h2 ? "<h2>城門時辰</h2>" : rem2 === "mid-slot" ? "<!-- 已移開 <h2> -->" : "<!-- 待放 <h2> -->",
        h3 ? "<h3>遲到罰搬磚</h3>" : rem2 === "top-slot" ? "<!-- 已移開 <h3> -->" : "<!-- 待放 <h3> -->",
      ];
      const activeSlot = hitSlot || (solved ? "top-slot" : "");
      const clsOf = slot => activeSlot === slot ? ' class="hl"' : "";
      body = (h1 ? `<h1${clsOf("base-slot")}>石骨城宵禁</h1>` : rem2 === "base-slot" ? '<p class="note hl">（已移開 &lt;h1&gt;）</p>' : '<p class="note">（還沒立主標 h1）</p>') +
        (h2 ? `<h2${clsOf("mid-slot")}>城門時辰</h2>` : rem2 === "mid-slot" ? '<p class="note hl">（已移開 &lt;h2&gt;）</p>' : "") +
        (h3 ? `<h3${clsOf("top-slot")}>遲到罰搬磚</h3>` : rem2 === "top-slot" ? '<p class="note hl">（已移開 &lt;h3&gt;）</p>' : "") +
        '<p class="note">先立主標，次標才有地方掛（建議一頁一個 h1）。</p>';
      wallBlocks = [
        { kind: "h1", text: h1 ? "石骨城宵禁" : "待放 h1", dim: !h1 },
        { kind: "h2", text: h2 ? "城門時辰" : "待放 h2", dim: !h2 },
        { kind: "h3", text: h3 ? "遲到罰搬磚" : "待放 h3", dim: !h3 },
      ];
      const slotLine = { "base-slot": 1, "mid-slot": 2, "top-slot": 3 };
      if (hitSlot && slotLine[hitSlot]) {
        hl = { line: slotLine[hitSlot], part: hitSlot, reason: diff.kind === "put" ? `放入 ${slotTag("stack", r, hitSlot)}` : `移開 ${remTag}` };
        usedDiff = true;
      } else {
        hl = h3 ? { line: 3, part: "top-slot", reason: "三級標題就位" }
          : h2 ? { line: 2, part: "mid-slot", reason: "次標 h2 掛上" }
            : h1 ? { line: 1, part: "base-slot", reason: "主標 h1 立起" }
              : { line: 1, part: "base-slot", reason: "先放主標 h1" };
      }
    } else if (r === "3") {
      file = "lost-found.html"; title = "食堂失物招領";
      const w = occupant(at, "whole"), sl = occupant(at, "split-left"), sr = occupant(at, "split-right");
      const rem3 = diff?.kind === "remove" ? hitSlot : "";
      solved = !!(on.latch);
      if (w) {
        error = true;
        sourceLines = ["<p>", "  掉了一隻鐵鞋", "  誰偷吃滷蛋", "</p>"];
        body = '<p class="err">掉了一隻鐵鞋 誰偷吃滷蛋</p><p class="note">原始碼裡換了行，網頁通常不會跟著換行；只用一個 p 兩件事擠在同一段。</p>';
        wallBlocks = [{ kind: "p", text: "掉鐵鞋 偷吃滷蛋（同段）", err: true }];
        hl = { line: 1, part: "whole", reason: "單 p 兩事擠同段" };
      } else if (sl && sr) {
        const activeSplit = hitSlot === "split-left" || hitSlot === "split-right" ? hitSlot : "split-right";
        sourceLines = ["<p>掉了一隻鐵鞋</p>", "<p>誰偷吃滷蛋</p>"];
        body = `<p${activeSplit === "split-left" ? ' class="hl"' : ""}>掉了一隻鐵鞋</p><p${activeSplit === "split-right" ? ' class="hl"' : ""}>誰偷吃滷蛋</p><p class="note">要變成兩個段落，就用兩個 p。</p>`;
        wallBlocks = [{ kind: "p", text: "掉了一隻鐵鞋" }, { kind: "p", text: "誰偷吃滷蛋" }];
        hl = { line: activeSplit === "split-left" ? 1 : 2, part: activeSplit, reason: "拆兩 p 變兩段" };
        usedDiff = !!hitSlot;
      } else if (sl || sr) {
        sourceLines = [
          sl ? "<p>掉了一隻鐵鞋</p>" : rem3 === "split-left" ? "<!-- 已移開左 <p> -->" : "<!-- 待放左 p -->",
          sr ? "<p>誰偷吃滷蛋</p>" : rem3 === "split-right" ? "<!-- 已移開右 <p> -->" : "<!-- 待放右 p -->",
        ];
        body = (sl ? `<p${!rem3 && hitSlot === "split-left" ? ' class="hl"' : ""}>掉了一隻鐵鞋</p>` : rem3 === "split-left" ? '<p class="note hl">（已移開左段 &lt;p&gt;）</p>' : '<p class="note">（左段待框）</p>') +
          (sr ? `<p${!rem3 && hitSlot === "split-right" ? ' class="hl"' : ""}>誰偷吃滷蛋</p>` : rem3 === "split-right" ? '<p class="note hl">（已移開右段 &lt;p&gt;）</p>' : '<p class="note">（右段待框）</p>');
        wallBlocks = [{ kind: "p", text: sl ? "掉了一隻鐵鞋" : "左段待框", dim: !sl }, { kind: "p", text: sr ? "誰偷吃滷蛋" : "右段待框", dim: !sr }];
        if (rem3 === "split-left") hl = { line: 1, part: "split-left", reason: `移開 ${remTag}` };
        else if (rem3 === "split-right") hl = { line: 2, part: "split-right", reason: `移開 ${remTag}` };
        else hl = { line: hitSlot === "split-right" ? 2 : hitSlot === "split-left" ? 1 : (sl ? 1 : 2), part: sl ? "split-left" : "split-right", reason: "再補另一段 p" };
        usedDiff = !!hitSlot;
      } else if (rem3) {
        sourceLines = ["<!-- 已移開 <p> -->", "掉了一隻鐵鞋", "誰偷吃滷蛋"];
        body = '<div class="raw hl">掉了一隻鐵鞋 誰偷吃滷蛋</div><p class="note">已移開 &lt;p&gt;；原始碼換行，網頁通常不會跟著換行。</p>';
        wallBlocks = [{ kind: "raw", text: "未分段（擠在一起）", dim: true }];
        hl = { line: 1, part: rem3, reason: `移開 ${remTag}` };
        usedDiff = true;
      } else {
        sourceLines = ["掉了一隻鐵鞋", "誰偷吃滷蛋"];
        body = '<div class="raw">掉了一隻鐵鞋 誰偷吃滷蛋</div><p class="note">原始碼換行，網頁通常不會跟著換行；要用兩個 p 分兩段。</p>';
        wallBlocks = [{ kind: "raw", text: "未分段（擠在一起）", dim: true }];
        hl = { line: 1, part: "", reason: "尚未用 p 分段" };
      }
    } else if (r === "4") {
      file = "soup.html"; title = "石匠煮湯";
      const olAll = ["stair-1", "stair-2", "stair-3"];
      const ulAll = ["bridge-1", "bridge-2", "bridge-3"];
      const olSlots = olAll.filter(s => occupant(at, s));
      const ulSlots = ulAll.filter(s => occupant(at, s));
      const olItems = olSlots.map(s => occupant(at, s));
      const ulItems = ulSlots.map(s => occupant(at, s));
      const rem4 = diff?.kind === "remove" ? hitSlot : "";
      const remOl = rem4.startsWith("stair-");
      const remUl = rem4.startsWith("bridge-");
      frameHeight = (remOl || remUl) ? 285 : 260;
      solved = !!(on.latch && ulItems.length === 3);
      const compact = !rem4 && ((olItems.length || 1) + (ulItems.length || 1) + 4 > 8);
      let olLineMap = {}, ulLineMap = {}, olTagLine = 1, ulTagLine = 4;
      if (compact) {
        sourceLines = [
          `<ol>${olItems.map(i => `<li>${SOUP_TEXT[i]}</li>`).join("")}</ol>`,
          `<ul>${ulItems.map(i => `<li>${SOUP_TEXT[i]}</li>`).join("")}</ul>`,
        ];
        olTagLine = 1; ulTagLine = 2;
        olSlots.forEach(s => { olLineMap[s] = 1; });
        ulSlots.forEach(s => { ulLineMap[s] = 2; });
      } else {
        sourceLines = ["<ol>"];
        if (olSlots.length || remOl) {
          for (const s of olAll) {
            const occ = occupant(at, s);
            if (occ) { olLineMap[s] = sourceLines.length + 1; sourceLines.push(`  <li>${SOUP_TEXT[occ]}</li>`); }
            else if (rem4 === s) { olLineMap[s] = sourceLines.length + 1; sourceLines.push("  <!-- 已移開 <li> -->"); }
          }
        } else sourceLines.push("  <!-- 空架 -->");
        sourceLines.push("</ol>");
        ulTagLine = sourceLines.length + 1;
        sourceLines.push("<ul>");
        if (ulSlots.length || remUl) {
          for (const s of ulAll) {
            const occ = occupant(at, s);
            if (occ) { ulLineMap[s] = sourceLines.length + 1; sourceLines.push(`  <li>${SOUP_TEXT[occ]}</li>`); }
            else if (rem4 === s) { ulLineMap[s] = sourceLines.length + 1; sourceLines.push("  <!-- 已移開 <li> -->"); }
          }
        } else sourceLines.push("  <!-- 空架 -->");
        sourceLines.push("</ul>");
      }
      const olHtml = olSlots.length
        ? `<ol>${olSlots.map((s, idx) => `<li${!rem4 && hitSlot === s ? ' class="hl"' : ""}>${SOUP_TEXT[olItems[idx]]}</li>`).join("")}</ol>` +
          (remOl ? '<p class="note hl">（&lt;ol&gt; 已移開一項 &lt;li&gt;）</p>' : "")
        : remOl ? '<p class="note hl">（ol 空著・已移開 &lt;li&gt;）</p>' : '<p class="note">（ol 空著）</p>';
      const ulHtml = ulSlots.length
        ? `<ul>${ulSlots.map((s, idx) => `<li${!rem4 && hitSlot === s ? ' class="hl"' : ""}>${SOUP_TEXT[ulItems[idx]]}</li>`).join("")}</ul>` +
          (remUl ? '<p class="note hl">（&lt;ul&gt; 已移開一項 &lt;li&gt;）</p>' : "")
        : remUl ? '<p class="note hl">（ul 空著・已移開 &lt;li&gt;）</p>' : '<p class="note">（ul 空著）</p>';
      body = `<div class="box"><span class="badge">&lt;ol&gt; 有先後的步驟</span>${olHtml}</div>` +
        `<div class="box"><span class="badge">&lt;ul&gt; 不表示先後</span>${ulHtml}</div>` +
        '<p class="note">換到 ul 仍有排列順序，但不再表示「這是有先後的步驟」。</p>';
      wallBlocks = [
        { kind: "ol", text: olItems.length ? olItems.map((i, idx) => `${idx + 1}.${SOUP_TEXT[i]}`).join(" ") : "ol 空架", dim: !olItems.length },
        { kind: "ul", text: ulItems.length ? ulItems.map(i => `•${SOUP_TEXT[i]}`).join(" ") : "ul 空架", dim: !ulItems.length },
      ];
      if (remOl) {
        hl = { line: olLineMap[rem4] || olTagLine, part: rem4, reason: `移開 ${remTag}` };
        usedDiff = true;
      } else if (remUl) {
        hl = { line: ulLineMap[rem4] || ulTagLine, part: rem4, reason: `移開 ${remTag}` };
        usedDiff = true;
      } else if (hitSlot && olLineMap[hitSlot]) {
        hl = { line: olLineMap[hitSlot], part: hitSlot, reason: `ol 第${olSlots.indexOf(hitSlot) + 1}項` };
        usedDiff = true;
      } else if (hitSlot && ulLineMap[hitSlot]) {
        hl = { line: ulLineMap[hitSlot], part: hitSlot, reason: "ul 不再表先後" };
        usedDiff = true;
      } else if (diff?.kind === "on" && diff.key === "latch") {
        hl = { line: olTagLine, part: "latch", reason: "拉桿扣住開閘" };
        usedDiff = true;
      } else {
        hl = ulItems.length
          ? { line: ulTagLine, part: ulSlots[0] || "bridge-1", reason: "ul 不再表先後" }
          : olItems.length
            ? { line: olLineMap[olSlots[0]] || 2, part: olSlots[0], reason: "ol 照槽序編號" }
            : { line: 1, part: "stair-1", reason: "把石頭放上架" };
      }
    } else if (r === "5") {
      file = "shifts.html"; title = "兩班值夜表";
      const h1 = occupant(at, "base-slot"), ml = occupant(at, "mid-left"), mr = occupant(at, "mid-right");
      const tl = occupant(at, "top-left"), tr = occupant(at, "top-right");
      solved = !!(on.latch && tr);
      const rem5 = diff?.kind === "remove" ? hitSlot : "";
      const leftLabel = ml === "left" ? "白班" : ml === "right" ? "夜班" : "";
      const rightLabel = mr === "left" ? "白班" : mr === "right" ? "夜班" : "";
      const lineMap = {};
      sourceLines = [];
      lineMap["base-slot"] = 1;
      sourceLines.push(h1 ? "<h1>值夜表</h1>" : rem5 === "base-slot" ? "<!-- 已移開 <h1> -->" : "<!-- 待放 <h1> -->");
      lineMap["mid-left"] = sourceLines.length + 1;
      sourceLines.push(ml ? `<h2>${leftLabel}</h2>` : rem5 === "mid-left" ? "<!-- 已移開左 <h2> -->" : "<!-- 待放左 <h2> -->");
      if (tl) { lineMap["top-left"] = sourceLines.length + 1; sourceLines.push("  <h3>點燈</h3>"); }
      else if (rem5 === "top-left") { lineMap["top-left"] = sourceLines.length + 1; sourceLines.push("  <!-- 已移開 <h3> -->"); }
      lineMap["mid-right"] = sourceLines.length + 1;
      sourceLines.push(mr ? `<h2>${rightLabel}</h2>` : rem5 === "mid-right" ? "<!-- 已移開右 <h2> -->" : "<!-- 待放右 <h2> -->");
      if (tr) { lineMap["top-right"] = sourceLines.length + 1; sourceLines.push("  <h3>趕蝙蝠</h3>"); }
      else if (rem5 === "top-right") { lineMap["top-right"] = sourceLines.length + 1; sourceLines.push("  <!-- 已移開 <h3> -->"); }
      const activeSlot5 = hitSlot && lineMap[hitSlot] ? hitSlot : (tr ? "top-right" : tl ? "top-left" : "");
      const c = slot => activeSlot5 === slot ? ' class="hl"' : "";
      body = (h1 ? `<h1${c("base-slot")}>值夜表</h1>` : rem5 === "base-slot" ? '<p class="note hl">（已移開 &lt;h1&gt;）</p>' : '<p class="note">（先立 h1）</p>') +
        (ml ? `<h2${c("mid-left")}>${leftLabel}</h2>` : rem5 === "mid-left" ? '<p class="note hl">（左班已移開 &lt;h2&gt;）</p>' : "") +
        (tl ? `<h3${c("top-left")}>點燈</h3>` : rem5 === "top-left" ? '<p class="note hl">（左班已移開 &lt;h3&gt;）</p>' : "") +
        (mr ? `<h2${c("mid-right")}>${rightLabel}</h2>` : rem5 === "mid-right" ? '<p class="note hl">（右班已移開 &lt;h2&gt;）</p>' : "") +
        (tr ? `<h3${c("top-right")}>趕蝙蝠</h3>` : rem5 === "top-right" ? '<p class="note hl">（右班已移開 &lt;h3&gt;）</p>' : "") +
        '<p class="note">同一顆 h3 放在哪座塔，就掛在哪一班底下。</p>';
      wallBlocks = [
        { kind: "h1", text: h1 ? "值夜表" : "待放 h1", dim: !h1 },
        { kind: "h2", text: ml ? `${leftLabel}${tl ? " › 點燈" : ""}` : "左班空", dim: !ml },
        { kind: "h2", text: mr ? `${rightLabel}${tr ? " › 趕蝙蝠" : ""}` : "右班空", dim: !mr },
      ];
      if (hitSlot && lineMap[hitSlot]) {
        const verb = diff.kind === "remove" ? "移開" : "更新";
        hl = { line: lineMap[hitSlot], part: hitSlot, reason: diff.kind === "remove" ? `移開 ${remTag}` : hitSlot === "top-right" ? "h3 移到右班" : hitSlot === "top-left" ? "h3 掛在左班" : `${verb} ${slotTag("stack", r, hitSlot)}` };
        usedDiff = true;
      } else {
        hl = tr ? { line: lineMap["top-right"] || sourceLines.length, part: "top-right", reason: "h3 移到右班" }
          : tl ? { line: lineMap["top-left"] || 3, part: "top-left", reason: "h3 掛在左班" }
            : { line: 1, part: "base-slot", reason: "先分成兩班" };
      }
    } else if (r === "7") {
      file = "cleanup.html"; title = "大掃除分工";
      const s1 = occupant(at, "stair-1"), s2 = occupant(at, "stair-2"), s3 = occupant(at, "stair-3");
      const m = occupant(at, "mount"), b1 = occupant(at, "bridge-1"), b2 = occupant(at, "bridge-2");
      const gotKey = !!seen.key;
      const thirdItemReason = gotKey ? "拆橋補回第三項" : "放入第三項 <li>";
      solved = !!(gotKey && s3 && !m);
      const rem7 = diff?.kind === "remove" ? hitSlot : "";
      frameHeight = rem7 ? 235 : 205;
      const subPairs = [["bridge-1", b1], ["bridge-2", b2]].filter(([, v]) => v);
      const subItems = subPairs.map(([, i]) => i === "three" ? "掃把" : "水桶");
      const lineMap = {};
      sourceLines = ["<ol>"];
      lineMap["stair-1"] = sourceLines.length + 1;
      sourceLines.push(s1 ? "  <li>搬桌</li>" : rem7 === "stair-1" ? "  <!-- 已移開 <li> -->" : "  <!-- 第一項空 -->");
      lineMap["stair-2"] = sourceLines.length + 1;
      sourceLines.push(s2 ? (m ? "  <li>清溝<ul>" : "  <li>清溝</li>") : rem7 === "stair-2" ? "  <!-- 已移開 <li> -->" : "  <!-- 第二項空 -->");
      if (m) {
        lineMap["mount"] = sourceLines.length + 1;
        let pushedSub = false;
        for (const [slKey, val] of [["bridge-1", b1], ["bridge-2", b2]]) {
          if (val) {
            lineMap[slKey] = sourceLines.length + 1;
            sourceLines.push(`    <li>${val === "three" ? "掃把" : "水桶"}</li>`);
            pushedSub = true;
          } else if (rem7 === slKey) {
            lineMap[slKey] = sourceLines.length + 1;
            sourceLines.push("    <!-- 已移開 <li> -->");
            pushedSub = true;
          }
        }
        if (!pushedSub) {
          lineMap["bridge-1"] = sourceLines.length + 1;
          lineMap["bridge-2"] = sourceLines.length + 1;
          sourceLines.push("    <!-- 子清單空 -->");
        }
        sourceLines.push("  </ul></li>");
      } else if (rem7 === "mount") {
        lineMap["mount"] = sourceLines.length + 1;
        sourceLines.push("    <!-- 已拆下子清單 <ul> -->");
      }
      if (s3) { lineMap["stair-3"] = sourceLines.length + 1; sourceLines.push("  <li>鎖門</li>"); }
      else if (rem7 === "stair-3") { lineMap["stair-3"] = sourceLines.length + 1; sourceLines.push("  <!-- 已移開第三項 <li> -->"); }
      sourceLines.push("</ol>");
      const activeSlot7 = hitSlot || (m ? (subPairs[0]?.[0] || "mount") : s3 ? "stair-3" : "");
      const subRemoved = m && (rem7 === "bridge-1" || rem7 === "bridge-2");
      const inner = m
        ? (subPairs.length
          ? `<ul>${subPairs.map(([sl, i]) => `<li${!rem7 && activeSlot7 === sl ? ' class="hl"' : ""}>${i === "three" ? "掃把" : "水桶"}</li>`).join("")}</ul>`
          : `<p class="note${!rem7 && activeSlot7 === "mount" ? " hl" : ""}">（子清單 &lt;ul&gt; 目前空著）</p>`)
        : "";
      const hasAnyLi = !!(s1 || s2 || s3);
      const remNote7 = hasAnyLi && rem7 === "stair-1" ? '<p class="note hl">（已移開第一項 &lt;li&gt;）</p>'
        : hasAnyLi && rem7 === "stair-2" ? '<p class="note hl">（已移開第二項 &lt;li&gt;）</p>'
          : hasAnyLi && rem7 === "stair-3" ? '<p class="note hl">（已移開第三項 &lt;li&gt;）</p>'
            : rem7 === "mount" && !m ? '<p class="note hl">（已拆下子清單 &lt;ul&gt;）</p>'
              : subRemoved ? '<p class="note hl">（子清單已移開 &lt;li&gt;）</p>' : "";
      body = (hasAnyLi
        ? `<ol>` +
          (s1 ? `<li${!rem7 && activeSlot7 === "stair-1" ? ' class="hl"' : ""}>搬桌</li>` : "") +
          (s2 ? `<li${!rem7 && activeSlot7 === "stair-2" ? ' class="hl"' : ""}>清溝${inner}</li>` : "") +
          (s3 ? `<li${!rem7 && activeSlot7 === "stair-3" ? ' class="hl"' : ""}>鎖門</li>` : "") +
          `</ol>`
        : `<p class="note${rem7 ? " hl" : ""}">（&lt;ol&gt; 清單空著${rem7 ? `・已移開 ${esc(remTag)}` : ""}）</p>`) +
        remNote7 +
        '<p class="note">本章的 li 放在 ol 或 ul 裡；子清單 ul 裝在第二個 li 裡面。</p>';
      wallBlocks = [
        { kind: "ol", text: [s1 && "1.搬桌", s2 && "2.清溝", s3 && "3.鎖門"].filter(Boolean).join(" ") || "清單空著", dim: !s1 && !s2 && !s3 },
        { kind: "ul", text: m ? `子清單：${subItems.join("、") || "空"}` : "無子清單", dim: !m },
      ];
      if (hitSlot && lineMap[hitSlot]) {
        hl = { line: lineMap[hitSlot], part: hitSlot, reason: diff.kind === "remove" ? `移開 ${remTag}` : hitSlot === "mount" ? "子清單在 li 內" : hitSlot === "stair-3" ? thirdItemReason : `更新 ${slotTag("stack", r, hitSlot)}` };
        usedDiff = true;
      } else {
        hl = m
          ? { line: lineMap["mount"] || 4, part: "mount", reason: "子清單在 li 內" }
          : s3
            ? { line: lineMap["stair-3"], part: "stair-3", reason: thirdItemReason }
            : { line: 1, part: "stair-1", reason: "排好主清單" };
      }
    } else if (r === "8") {
      file = "guide.html"; title = "石骨城導覽";
      const wh = occupant(at, "whole");
      const sl = occupant(at, "split-left"), sr = occupant(at, "split-right");
      const h1 = occupant(at, "base-slot"), h2 = occupant(at, "mid-slot"), h3 = occupant(at, "top-slot");
      const m = occupant(at, "bridge-mount"), core = occupant(at, "bridge-core");
      solved = !!(sl && sr && h3 && core);
      const rem8 = diff?.kind === "remove" ? hitSlot : "";
      frameHeight = rem8 ? 245 : 230;
      const lineMap = {};
      sourceLines = [];
      if (wh) {
        lineMap.whole = sourceLines.length + 1;
        sourceLines.push("<!-- 全框壓住石座 -->");
      } else if (rem8 === "whole") {
        lineMap.whole = sourceLines.length + 1;
        sourceLines.push("<!-- 已拆下全框 <p> -->");
      } else {
        if (sl) { lineMap["split-left"] = sourceLines.length + 1; sourceLines.push("<p>城門簡介</p>"); }
        else if (rem8 === "split-left") { lineMap["split-left"] = sourceLines.length + 1; sourceLines.push("<!-- 已移開 <p> -->"); }
        if (sr) { lineMap["split-right"] = sourceLines.length + 1; sourceLines.push("<p>參觀須知</p>"); }
        else if (rem8 === "split-right") { lineMap["split-right"] = sourceLines.length + 1; sourceLines.push("<!-- 已移開 <p> -->"); }
        if (!sl && !sr && rem8 !== "split-left" && rem8 !== "split-right") {
          sourceLines.push("<!-- 待放兩段 <p> -->");
        }
      }
      if (h1) { lineMap["base-slot"] = sourceLines.length + 1; sourceLines.push("<h1>石骨城導覽</h1>"); }
      else if (rem8 === "base-slot") { lineMap["base-slot"] = sourceLines.length + 1; sourceLines.push("<!-- 已移開 <h1> -->"); }
      if (h2) { lineMap["mid-slot"] = sourceLines.length + 1; sourceLines.push("<h2>高塔區</h2>"); }
      else if (rem8 === "mid-slot") { lineMap["mid-slot"] = sourceLines.length + 1; sourceLines.push("<!-- 已移開 <h2> -->"); }
      if (h3) { lineMap["top-slot"] = sourceLines.length + 1; sourceLines.push("<h3>觀景台</h3>"); }
      else if (rem8 === "top-slot") { lineMap["top-slot"] = sourceLines.length + 1; sourceLines.push("<!-- 已移開 <h3> -->"); }
      if (m) {
        lineMap["bridge-mount"] = sourceLines.length + 1;
        lineMap["bridge-core"] = sourceLines.length + 1;
        sourceLines.push(`<ul>${core ? "<li>觀景橋芯</li>" : rem8 === "bridge-core" ? "<!-- 已移開 <li> -->" : "<!-- 待放一項 -->"}</ul>`);
      } else if (rem8 === "bridge-mount") {
        lineMap["bridge-mount"] = sourceLines.length + 1;
        sourceLines.push("<!-- 已移開 <ul> -->");
      }
      if (!sourceLines.length) sourceLines = ["<!-- 拆開整框露出石座 -->"];
      const fallbackSlot8 = core ? "bridge-core"
        : m ? "bridge-mount"
          : h3 ? "top-slot"
            : h2 ? "mid-slot"
              : h1 ? "base-slot"
                : (sl && sr) ? "split-right"
                  : sl ? "split-left"
                    : sr ? "split-right"
                      : "";
      const activeSlot8 = hitSlot && lineMap[hitSlot] ? hitSlot : fallbackSlot8;
      const c = slot => activeSlot8 === slot ? ' class="hl"' : "";
      const pPart8 = wh
        ? `<p class="err${activeSlot8 === "whole" ? " hl" : ""}">全框壓住石座，還沒分成兩段 p。</p>`
        : rem8 === "whole"
          ? '<p class="note hl">（已拆下全框 &lt;p&gt;，可分成兩段 &lt;p&gt;）</p>'
          : (sl ? `<p${c("split-left")}>城門簡介</p>` : rem8 === "split-left" ? '<p class="note hl">（已移開 &lt;p&gt;）</p>' : "") +
            (sr ? `<p${c("split-right")}>參觀須知</p>` : rem8 === "split-right" ? '<p class="note hl">（已移開 &lt;p&gt;）</p>' : "") +
            (!sl && !sr && rem8 !== "split-left" && rem8 !== "split-right" ? '<p class="note">（全框已拆，待分成兩段 &lt;p&gt;）</p>' : "");
      body = pPart8 +
        (h1 ? `<h1${c("base-slot")}>石骨城導覽</h1>` : rem8 === "base-slot" ? '<p class="note hl">（已移開 &lt;h1&gt;）</p>' : "") +
        (h2 ? `<h2${c("mid-slot")}>高塔區</h2>` : rem8 === "mid-slot" ? '<p class="note hl">（已移開 &lt;h2&gt;）</p>' : "") +
        (h3 ? `<h3${c("top-slot")}>觀景台</h3>` : rem8 === "top-slot" ? '<p class="note hl">（已移開 &lt;h3&gt;）</p>' : "") +
        (m ? (core ? `<ul><li${c("bridge-core")}>觀景橋芯</li></ul>` : `<p class="note${(activeSlot8 === "bridge-core" || activeSlot8 === "bridge-mount") ? " hl" : ""}">${rem8 === "bridge-core" ? "（&lt;ul&gt; 已移開 &lt;li&gt;）" : "（&lt;ul&gt; 目前空著，待放一項 &lt;li&gt;）"}</p>`) : rem8 === "bridge-mount" ? '<p class="note hl">（已移開 &lt;ul&gt;）</p>' : "") +
        '<p class="note">本房橋芯只有一顆，ul 裡只列一項景點。</p>';
      wallBlocks = [
        { kind: "p", text: sl && sr ? "兩段簡介已分" : wh ? "全框壓住石座" : sl ? "左段已放・補右段 p" : sr ? "右段已放・補左段 p" : "待放兩段 p", dim: !(sl && sr), err: !!wh },
        { kind: "h1", text: [h1 && "h1", h2 && "h2", h3 && "h3"].filter(Boolean).join(" › ") || "標題待疊", dim: !h1 },
        { kind: "ul", text: core ? "• 觀景橋芯（1項）" : "景點待放", dim: !core },
      ];
      if (hitSlot && lineMap[hitSlot]) {
        hl = { line: lineMap[hitSlot], part: hitSlot, reason: diff.kind === "remove" ? `移開 ${remTag}` : hitSlot === "bridge-core" ? "景點 li 就位" : `更新 ${slotTag("stack", r, hitSlot)}` };
        usedDiff = true;
      } else {
        hl = core ? { line: lineMap["bridge-core"] || sourceLines.length, part: "bridge-core", reason: "景點 li 就位" }
          : m ? { line: lineMap["bridge-mount"] || sourceLines.length, part: "bridge-mount", reason: "已掛<ul>，補<li>" }
            : h3 ? { line: lineMap["top-slot"] || 1, part: "top-slot", reason: "三級標題就位" }
              : h2 ? { line: lineMap["mid-slot"] || 1, part: "mid-slot", reason: "已有<h2>，補<h3>" }
                : h1 ? { line: lineMap["base-slot"] || 1, part: "base-slot", reason: "已有<h1>，補<h2>" }
                  : sl && sr ? { line: lineMap["split-right"] || 2, part: "split-right", reason: "雙 p 露出石座" }
                    : sl ? { line: lineMap["split-left"] || 1, part: "split-left", reason: "左段已放，補右段 p" }
                      : sr ? { line: lineMap["split-right"] || 1, part: "split-right", reason: "右段已放，補左段 p" }
                        : !wh ? { line: 1, part: "split-left", reason: "全框已拆，放入兩段 p" }
                          : { line: 1, part: "whole", reason: "先拆全框成雙 p" };
      }
    }

    const finalHl = (!usedDiff && !error && !solved) ? diffHighlight("stack", r, prev, st, hl) : hl;
    if (finalHl.line === 0) finalHl.line = hl.line;
    return {
      zone: "stack", roomId: r, key: `stack-${r}`, file, title, solved, error,
      sourceLines: sourceLines.slice(0, 8),
      html: wrapHtml(title, body),
      wallBlocks,
      highlight: { ...finalHl, reason: clip(finalHl.reason || hl.reason) },
      demoNotice,
      frameHeight,
    };
  }

  function renderFrames(r, st, prev) {
    const at = st.at, on = st.on;
    const diff = detectDiff(prev, st);
    const hitSlot = diff?.kind === "put" ? diff.to : diff?.kind === "remove" ? diff.from : "";
    let file = "gallery.html", title = "懸門畫廊", sourceLines = [], body = "", wallBlocks = [], error = false, solved = false, demoNotice = "", speech = null, frameHeight = 205;
    let hl = { line: 1, part: "", reason: "等待操作" };
    let usedDiff = false;

    if (r === "2") {
      file = "links.html"; title = "傳送目錄";
      const d1 = occupant(at, "door1"), d2 = occupant(at, "door2");
      solved = !!(d1 && d2);
      const linkLine = (occ, num) => occ
        ? `<a href="${PLAQUE_INFO[occ].href}">${PLAQUE_INFO[occ].label}</a>`
        : `<a>門 ${num}（未掛 href）</a>`;
      sourceLines = [linkLine(d1, 1), linkLine(d2, 2)];
      const row = (occ, num, slot) => occ
        ? `<p${hitSlot === slot ? ' class="hl"' : ""}><a href="#${esc(occ)}">${PLAQUE_INFO[occ].label}</a> <span class="badge ok-tag">可連</span></p>`
        : `<p${hitSlot === slot ? ' class="hl"' : ""}><span class="off">門 ${num}（沒掛 href，哪裡也去不了）</span></p>`;
      body = row(d1, 1, "door1") + row(d2, 2, "door2") + '<p class="note">href 是要去的位置，標籤夾住的才是給人看的字。中文檔名也合法。</p>';
      wallBlocks = [
        { kind: "a", text: d1 ? `${PLAQUE_INFO[d1].label} (${PLAQUE_INFO[d1].href})` : "門 1 沒掛牌", dim: !d1 },
        { kind: "a", text: d2 ? `${PLAQUE_INFO[d2].label} (${PLAQUE_INFO[d2].href})` : "門 2 沒掛牌", dim: !d2 },
      ];
      if (hitSlot === "door1" || hitSlot === "door2") {
        hl = { line: hitSlot === "door1" ? 1 : 2, part: hitSlot, reason: diff.kind === "put" ? "門牌連結已啟用" : "門牌取下已失效" };
        usedDiff = true;
      } else {
        hl = d2 ? { line: 2, part: "door2", reason: "鹿島連結可用" }
          : d1 ? { line: 1, part: "door1", reason: "鴉島連結可用" }
            : { line: 1, part: "door1", reason: "掛門牌啟用連結" };
      }
    } else if (r === "3") {
      file = "cliff-guide.html"; title = "斷崖圖鑑";
      const pic = occupant(at, "frame");
      solved = pic === "rail";
      if (!pic) {
        sourceLines = ['<img src="" alt="兩邊有扶手的石橋">'];
        body = `<div class="row">${realImg("empty", "兩邊有扶手的石橋")}<div><b>待放圖</b><br><small>alt="兩邊有扶手的石橋"</small></div></div>` +
          '<p class="note">img 是單標籤，沒有結尾標籤。圖還沒放進框時，先顯示「待放圖」。</p>';
        wallBlocks = [{ kind: "img", text: "待放圖（扶手石橋）", dim: true }];
        hl = { line: 1, part: "frame", reason: "空框待放圖片" };
      } else {
        const src = PIC_SRC[pic], good = pic === "rail";
        const label = pic === "fall" ? "瀑布" : pic === "broken" ? "斷橋" : "扶手橋";
        error = !good;
        sourceLines = [`<img src="${src}" alt="兩邊有扶手的石橋">`];
        body = `<div class="row ${good ? "hl" : "err"}">${realImg(PIC_SVG[pic], "兩邊有扶手的石橋")}<div><b>${label}</b><br><small>${src}</small></div></div>` +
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
      const row = (label, occ, slot) => occ
        ? `<p${hitSlot === slot ? ' class="hl"' : ""}><span class="badge ok-tag">可連</span> <a href="#${esc(occ)}">${label} → ${PLAQUE_INFO[occ].label}</a></p>`
        : `<p${hitSlot === slot ? ' class="hl"' : ""}><span class="badge">待命</span> <span class="off">${label}（無牌，已失效）</span></p>`;
      body = row("門一", d1, "door1") + row("門二", d2, "door2") + row("門三", d3, "door3") +
        '<p class="note">牌召回後，原本那座門的連結立刻變灰失效。</p>';
      wallBlocks = [
        { kind: "a", text: d1 ? `門一→${PLAQUE_INFO[d1].label}` : "門一 待命", dim: !d1 },
        { kind: "a", text: d2 ? `門二→${PLAQUE_INFO[d2].label}` : "門二 待命", dim: !d2 },
        { kind: "a", text: d3 ? `門三→${PLAQUE_INFO[d3].label}` : "門三 待命", dim: !d3 },
      ];
      const doorLine = { door1: 1, door2: 2, door3: 3 };
      if (hitSlot && doorLine[hitSlot]) {
        hl = { line: doorLine[hitSlot], part: hitSlot, reason: diff.kind === "put" ? `門${doorLine[hitSlot]}連結啟用` : `門${doorLine[hitSlot]}牌已撤下` };
        usedDiff = true;
      } else {
        hl = d3 ? { line: 3, part: "door3", reason: "門三連結啟用" }
          : d2 ? { line: 2, part: "door2", reason: "門二連結啟用" }
            : d1 ? { line: 1, part: "door1", reason: "門一連結啟用" }
              : { line: 1, part: "door1", reason: "掛牌啟用換乘" };
      }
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
      body = `<div class="row${hitSlot === "card1" ? " hl" : ""}">${realImg("lamp", t1)}<div class="say ${ok1 ? "ok" : "bad"}"><b>守衛聽到的話：</b><br>${t1 ? esc(t1) : "（沒寫說明）"} ${ok1 ? "✓" : "✕"}</div></div>` +
        `<div class="row${hitSlot === "card2" ? " hl" : ""}">${realImg("brazier", t2)}<div class="say ${ok2 ? "ok" : "bad"}"><b>守衛聽到的話：</b><br>${t2 ? esc(t2) : "（沒寫說明）"} ${ok2 ? "✓" : "✕"}</div></div>` +
        '<p class="note">alt 給看不見圖的人聽，破圖時也可能顯示；純裝飾圖寫 alt=""。</p>';
      wallBlocks = [
        { kind: "voice", text: `吊燈：${t1 || "空"}`, ok: ok1, err: !!(c1 && !ok1) },
        { kind: "voice", text: `火盆：${t2 || "空"}`, ok: ok2, err: !!(c2 && !ok2) },
      ];
      if (!error && (hitSlot === "card1" || hitSlot === "card2")) {
        hl = {
          line: hitSlot === "card1" ? 1 : 2,
          part: hitSlot,
          reason: diff.kind === "remove"
            ? clip(`移開${diffItemLabel("frames", r, diff.item)}`)
            : hitSlot === "card1" ? "吊燈 alt 已更新" : "火盆 alt 已更新",
        };
        usedDiff = true;
      } else {
        hl = solved ? { line: 2, part: "card2", reason: "兩幅 alt 全對" }
          : (c1 && !ok1) ? { line: 1, part: "card1", reason: "吊燈 alt 不符" }
            : (c2 && !ok2) ? { line: 2, part: "card2", reason: "火盆 alt 不符" }
              : ok1 ? { line: 2, part: "card2", reason: "換火盆的 alt" }
                : { line: 1, part: "card1", reason: "吊燈 alt 不符" };
      }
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
      file = "two-floor.html"; title = "雙層密室圖"; frameHeight = 235;
      const wl = occupant(at, "wallL"), stp = occupant(at, "stairs"), wu = occupant(at, "wallU");
      solved = !!on.gate;
      sourceLines = [
        `<section>上欄：${wu ? `<img src="${PIC_SRC[wu]}" alt="密門">` : "<!-- 空 -->"}</section>`,
        `<section>中區：${stp ? `<img src="${PIC_SRC[stp]}" alt="石階">` : "<!-- 空 -->"}</section>`,
        `<section>下欄：${wl ? `<img src="${PIC_SRC[wl]}" alt="拱門">` : "<!-- 空 -->"}</section>`,
      ];
      const cell = (slot, lbl, occ, alt) => `<section class="row${hitSlot === slot ? " hl" : ""}">${occ ? realImg(PIC_SVG[occ], alt) : realImg("empty", "待放圖")}<div><b>${lbl}</b><br><small>${occ ? PIC_SRC[occ] : "待放圖"}</small></div></section>`;
      body = cell("wallU", "上層密門", wu, "密門") + cell("stairs", "中區石階", stp, "石階") + cell("wallL", "下層拱門", wl, "拱門");
      wallBlocks = [
        { kind: "img", text: `上欄：${wu ? PIC_SRC[wu] : "空"}`, dim: !wu },
        { kind: "img", text: `中區：${stp ? PIC_SRC[stp] : "空"}`, dim: !stp },
        { kind: "img", text: `下欄：${wl ? PIC_SRC[wl] : "空"}`, dim: !wl },
      ];
      const secLine = { wallU: 1, stairs: 2, wallL: 3 };
      if (hitSlot && secLine[hitSlot]) {
        const lbl = diffItemLabel("frames", r, diff.item);
        const reason = diff.kind === "remove"
          ? `移開${lbl}`
          : hitSlot === "wallU"
            ? (wu === "doorPic" ? "門畫搬至上欄" : `上欄放入${lbl}`)
            : hitSlot === "stairs"
              ? (stp === "ladder" ? "梯畫補進中區" : `中區放入${lbl}`)
              : (wl === "doorPic" ? "下欄放入門畫" : `下欄放入${lbl}`);
        hl = { line: secLine[hitSlot], part: hitSlot, reason: clip(reason) };
        usedDiff = true;
      } else {
        hl = wu === "doorPic" ? { line: 1, part: "wallU", reason: "門畫搬至上欄" }
          : stp === "ladder" ? { line: 2, part: "stairs", reason: "梯畫補進中區" }
            : { line: 3, part: "wallL", reason: "下欄放門畫" };
      }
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
      const unlocked4 = (!!prev && !prev.on?.door4 && !!on.door4) || (diff?.kind === "put" && diff.to === "lock4");
      const activeSlot = unlocked4 ? "door4" : (hitSlot || (diff?.kind === "on" && diff.key === "door4" ? "door4" : ""));
      const dBadge = (num, occ, active, slot) => {
        const cls = activeSlot === slot ? " hl" : "";
        return active
          ? `<a tabindex="-1" class="badge ok-tag${cls}" href="#${esc(occ)}">門${num} 可連</a>`
          : `<span class="badge${cls}">${num === 4 ? "門4 上鎖" : `門${num} 失效`}</span>`;
      };
      body = `<p>${dBadge(1, d1, !!d1, "door1")} ${dBadge(2, d2, !!d2, "door2")} ${dBadge(3, d3, !!d3, "door3")} ${dBadge(4, d4, d4Open, "door4")}</p>` +
        `<div class="grid2"><div class="box${hitSlot === "bridgeFrame" ? " hl" : ""}">${bf ? realImg(PIC_SVG[bf], "跨過缺口的石橋") : realImg("empty", "跨過缺口的石橋")}<small>${bf ? PIC_SRC[bf] : "缺口待放圖"}</small></div>` +
        `<div class="box${hitSlot === "lampFrame" ? " hl" : ""}">${lf ? realImg(PIC_SVG[lf], "照亮暗處的燈") : realImg("empty", "照亮暗處的燈")}<small>${lf ? PIC_SRC[lf] : "暗處待放圖"}</small></div></div>` +
        '<p class="note">月牌固定在第四門，開鎖才啟用；召回的牌原門立刻失效。</p>';
      wallBlocks = [
        { kind: "a", text: [d1 && "門1", d2 && "門2", d3 && "門3", d4Open && "門4"].filter(Boolean).join(" ") || "四門待命", dim: !d1 && !d2 && !d3 && !d4Open },
        { kind: "img", text: `橋:${bf === "bridgePic" ? "有" : bf ? "錯圖" : "空"} 燈:${lf === "lampPic" ? "亮" : lf ? "錯圖" : "暗"}`, dim: bf !== "bridgePic" && lf !== "lampPic" },
      ];
      const map8 = { door1: 1, door2: 2, door3: 3, door4: 4, bridgeFrame: 5, lampFrame: 6 };
      if (unlocked4) {
        hl = { line: 4, part: "door4", reason: "第四門開鎖啟用" };
        usedDiff = true;
      } else if (hitSlot && map8[hitSlot]) {
        const lineNum = map8[hitSlot];
        const lbl = diffItemLabel("frames", r, diff.item);
        const reason = lineNum <= 4
          ? (diff.kind === "put" ? `門${lineNum}連結啟用` : `門${lineNum}牌已撤下`)
          : diff.kind === "remove"
            ? `移開${lbl}`
            : hitSlot === "bridgeFrame"
              ? (bf === "bridgePic" ? "石橋圖接通對岸" : `橋框放錯${lbl}`)
              : (lf === "lampPic" ? "吊燈圖照亮鑰匙" : `燈框放錯${lbl}`);
        hl = { line: lineNum, part: hitSlot, reason: clip(reason) };
        usedDiff = true;
      } else if (diff?.kind === "on" && diff.key === "door4") {
        hl = { line: 4, part: "door4", reason: "第四門開鎖啟用" };
        usedDiff = true;
      } else {
        hl = d4Open ? { line: 4, part: "door4", reason: "第四門開鎖啟用" }
          : lf === "lampPic" ? { line: 6, part: "lampFrame", reason: "吊燈圖照亮鑰匙" }
            : bf === "bridgePic" ? { line: 5, part: "bridgeFrame", reason: "石橋圖接通對岸" }
              : { line: 1, part: "door1", reason: "牌在哪門才可連" };
      }
    }

    const finalHl = (!usedDiff && !error && !solved) ? diffHighlight("frames", r, prev, st, hl) : hl;
    if (finalHl.line === 0) finalHl.line = hl.line;
    return {
      zone: "frames", roomId: r, key: `frames-${r}`, file, title, solved, error,
      sourceLines: sourceLines.slice(0, 8),
      html: wrapHtml(title, body),
      wallBlocks,
      highlight: { ...finalHl, reason: clip(finalHl.reason || hl.reason) },
      demoNotice,
      speech,
      frameHeight,
    };
  }

  const BODY_TAG = { head: "<header>", body: "<main>", foot: "<footer>", bag: "" };
  const BODY_CLOSE = { head: "</header>", body: "</main>", foot: "</footer>" };
  const BODY_TEXT = { head: "石城公所", body: "入廳辦理事項", foot: "頁尾：工務所", bag: "（工具袋・非標籤）" };
  const GIANT_VAL = {
    gauge: "3", gauge_alt: "3", name: "日徽",
    g_1: "1", g_2: "2", g_3: "3", g_4: "4", g_5: "5",
    n_ok: "日徽", n_chip: "日徽(缺)",
  };
  const GIANT_ERR_TEXT = {
    too_high: "合計超過 6（公所規定）",
    too_low: "合計不足 5（公所規定）",
    chipped: "日徽須完整（公所規定）",
    wrong_shape: "型別與槽位不符",
    missing_required: "必填欄不可空",
    wrong_emblem: "徽記不合（公所規定）",
    wrong_mark: "刻痕不合",
  };
  const GIANT_ERR_SHORT = {
    too_high: "合計超6公所規定",
    too_low: "合計不足公所規定",
    chipped: "公所規定徽記缺角",
    wrong_shape: "型別與槽位不符",
    missing_required: "必填欄不可空",
    wrong_emblem: "公所規定徽記不合",
    wrong_mark: "刻痕與槽位不符",
  };
  const isNumItem = id => ["gauge", "gauge_alt", "g_1", "g_2", "g_3", "g_4", "g_5"].includes(id);

  function resolveGiantErrReason(at, errSlot, errReason) {
    if (errReason === "too_low" && errSlot && !occupant(at, errSlot)) return "missing_required";
    return errReason;
  }

  function renderGiantInput(id, label, expectedType, required, occ, activeErrId, hitId, compact = false) {
    const raw = occ ? (GIANT_VAL[occ] || occ) : "";
    const badType = expectedType === "number" && occ && !isNumItem(occ);
    const badText = expectedType === "text" && occ && isNumItem(occ);
    const mismatch = badType || badText;
    const isErr = activeErrId === id;
    const isHl = !isErr && hitId === id;
    const cls = [required ? "req" : "", isErr ? "err" : isHl ? "hl" : ""].filter(Boolean).join(" ");
    const domVal = badType ? "" : raw;
    const extraBadge = isErr && badType
      ? `<span class="badge bad-tag">${compact ? `「${esc(raw)}」非數字` : `放入「${esc(raw)}」非數字`}</span>`
      : isErr && badText
        ? `<span class="badge bad-tag">${compact ? `「${esc(raw)}」非徽記` : `放入數字「${esc(raw)}」非徽記`}</span>`
        : !isErr && mismatch
          ? `<span class="badge">${compact ? `放「${esc(raw)}」` : `目前放入「${esc(raw)}」`}</span>`
          : required
            ? `<span class="badge">${compact ? "必填" : "required"}</span>`
            : '<span class="badge">選填</span>';
    return `<label for="${esc(id)}">${esc(label)} <input tabindex="-1" id="${esc(id)}" type="${expectedType}"${required ? " required" : ""}${cls ? ` class="${cls}"` : ""} readonly value="${esc(domVal)}"> ${extraBadge}</label>`;
  }

  function renderGiant(r, st, prev) {
    const at = st.at, on = st.on, seen = st.seen;
    const diff = detectDiff(prev, st);
    const hitSlot = diff?.kind === "put" ? diff.to : diff?.kind === "remove" ? diff.from : "";
    let file = "hall.html", title = "石巨人之廳", sourceLines = [], body = "", wallBlocks = [], error = false, solved = false, demoNotice = "", tabs = null, frameHeight = 205;
    let hl = { line: 1, part: "", reason: "等待組裝" };
    let usedDiff = false;

    if (r === "2") {
      file = "index.html"; title = "公所首頁";
      const top = occupant(at, "slot_head"), mid = occupant(at, "slot_body"), bot = occupant(at, "slot_foot");
      const orderOk = top === "head" && mid === "body" && bot === "foot";
      const isWrongAt = (slot, occ) => !!occ && ((slot === "slot_head" && occ !== "head") || (slot === "slot_body" && occ !== "body") || (slot === "slot_foot" && occ !== "foot"));
      const firstWrongSlot = seen.wobble?.[0]
        || (hitSlot && isWrongAt(hitSlot, occupant(at, hitSlot)) ? hitSlot : "")
        || [["slot_head", top], ["slot_body", mid], ["slot_foot", bot]].find(([sl, oc]) => isWrongAt(sl, oc))?.[0]
        || "";
      error = !!(seen.wobble?.length) || !!firstWrongSlot;
      solved = !!(seen.awake && orderOk);
      const line = occ => occ ? `${BODY_TAG[occ]}${BODY_TEXT[occ]}${BODY_CLOSE[occ]}` : "<!-- 空槽 -->";
      sourceLines = [line(top), line(mid), line(bot)];
      const el = (occ, pos, slot) => {
        if (!occ) return `<div class="box${hitSlot === slot ? " hl" : ""}" style="color:#94a3b8">（${pos === "top" ? "上槽" : pos === "mid" ? "中槽" : "下槽"}空）</div>`;
        const wrong = isWrongAt(slot, occ);
        const tagName = occ === "head" ? "header" : occ === "body" ? "main" : "footer";
        const cls = wrong ? "err" : hitSlot === slot ? "hl" : "";
        return `<${tagName}${cls ? ` class="${cls}"` : ""}><span class="badge">${esc(BODY_TAG[occ])}</span> ${BODY_TEXT[occ]}</${tagName}>`;
      };
      body = el(top, "top", "slot_head") + el(mid, "mid", "slot_body") + el(bot, "bot", "slot_foot") +
        '<p class="note">沒有另外設定樣式時，寫在前面的先出現，標籤名不會自動排位置。</p>';
      wallBlocks = [
        { kind: "sec", text: top ? `上：${BODY_TAG[top]}` : "上槽空", err: isWrongAt("slot_head", top), dim: !top },
        { kind: "sec", text: mid ? `中：${BODY_TAG[mid]}` : "中槽空", err: isWrongAt("slot_body", mid), dim: !mid },
        { kind: "sec", text: bot ? `下：${BODY_TAG[bot]}` : "下槽空", err: isWrongAt("slot_foot", bot), dim: !bot },
      ];
      const map2 = { slot_head: 1, slot_body: 2, slot_foot: 3 };
      if (!error && hitSlot && map2[hitSlot]) {
        const reason = diff.kind === "remove"
          ? `移開 ${itemTag("giant", r, diff.item) || slotTag("giant", r, hitSlot)}`
          : `放入 ${slotTag("giant", r, hitSlot)}`;
        hl = { line: map2[hitSlot], part: hitSlot, reason };
        usedDiff = true;
      } else {
        hl = solved ? { line: 1, part: "slot_head", reason: "語意順序正確" }
          : error ? { line: map2[firstWrongSlot] || 1, part: firstWrongSlot || "slot_head", reason: "照錯的順序顯示" }
            : { line: 1, part: "slot_head", reason: "放對頭身腳順序" };
      }
    } else if (r === "3") {
      file = "visitor.html"; title = "訪客登記";
      const core = occupant(at, "slot_body"), num = occupant(at, "slot_gold_round"), sq = occupant(at, "slot_square");
      const numVal = num ? (GIANT_VAL[num] || num) : "";
      const sqVal = sq ? (GIANT_VAL[sq] || sq) : "";
      const errSlot = seen.firstError?.slot;
      const dispReason = resolveGiantErrReason(at, errSlot, seen.firstError?.reason);
      const numMismatch = !!(num && !isNumItem(num));
      const sqMismatch = !!(sq && isNumItem(sq));
      const activeErrSlot = errSlot || (numMismatch ? "slot_gold_round" : sqMismatch ? "slot_square" : "");
      const activeErrId = activeErrSlot === "slot_gold_round" ? "qty" : activeErrSlot === "slot_square" ? "seal" : "";
      error = !!activeErrSlot;
      solved = !!(seen.awake && core === "body" && num && isNumItem(num));
      frameHeight = errSlot ? 248 : 205;
      if (errSlot && dispReason === "missing_required") {
        demoNotice = "示範提示：請填寫這一格";
      } else if (errSlot && dispReason) {
        demoNotice = `第一個錯處：${GIANT_ERR_TEXT[dispReason] || "有錯處"}`;
      }
      sourceLines = [
        "<form>",
        `  <label for="qty">人數</label>`,
        `  <input id="qty" type="number" value="${numVal}" required>${numMismatch ? " <!-- 非數字 -->" : ""}`,
        `  <label for="seal">日徽</label>`,
        `  <input id="seal" type="text" value="${sqVal}">`,
        `  <button type="submit">送出</button>`,
        "</form>",
      ];
      if (!error && (hitSlot === "slot_gold_round" || hitSlot === "slot_square")) {
        const isRem = diff.kind === "remove";
        hl = { line: hitSlot === "slot_gold_round" ? 3 : 5, part: hitSlot, reason: isRem ? clip(`移開${diffItemLabel("giant", r, diff.item)}`) : (hitSlot === "slot_gold_round" ? `填入人數 ${numVal || "空"}` : `填入日徽 ${sqVal || "空"}`) };
        usedDiff = true;
      } else {
        hl = errSlot === "slot_gold_round"
          ? { line: 3, part: "slot_gold_round", reason: clip(GIANT_ERR_SHORT[dispReason] || "型別與槽位不符") }
          : errSlot === "slot_square"
            ? { line: 5, part: "slot_square", reason: clip(GIANT_ERR_SHORT[dispReason] || "型別與槽位不符") }
            : numMismatch ? { line: 3, part: "slot_gold_round", reason: "型別與槽位不符" }
              : sqMismatch ? { line: 5, part: "slot_square", reason: "型別與槽位不符" }
                : solved ? { line: 6, part: "wake", reason: "登記送出成功" }
                  : { line: 3, part: "slot_gold_round", reason: "人數必填，日徽可空" };
      }
      const btnHl3 = !error && hl.part === "wake";
      const activeHitId = (!error && !btnHl3) ? (hitSlot === "slot_gold_round" ? "qty" : hitSlot === "slot_square" ? "seal" : "") : "";
      body = `<form>` +
        renderGiantInput("qty", "人數", "number", true, num, activeErrId, activeHitId) +
        renderGiantInput("seal", "日徽", "text", false, sq, activeErrId, activeHitId) +
        `<button tabindex="-1" type="button"${btnHl3 ? ' class="hl"' : ""}>送出</button></form>` +
        (errSlot ? `<p class="err">第一個錯處：${esc(GIANT_ERR_TEXT[dispReason] || "型別與槽位不符")}</p>` : "") +
        '<p class="note">required 只擋沒填；型別由 type 管，number 也收得下負數。</p>';
      wallBlocks = [
        { kind: "inp", text: `人數:${numVal || "未填"} (必填)`, err: activeErrSlot === "slot_gold_round" },
        { kind: "inp", text: `日徽:${sqVal || "略"} (選填)`, err: activeErrSlot === "slot_square", dim: !sq },
      ];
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
        const tag = !occ ? "div" : occ === "glyph_1" ? "footer" : occ === "glyph_2" ? "main" : occ === "glyph_3" ? "header" : "div";
        const cls = isLit ? "lit" : isBlank ? "err" : hitSlot === id ? "hl" : "skip";
        const txt = !occ ? "空" : occ === "glyph_1" ? "足紋" : occ === "glyph_2" ? "核心" : occ === "glyph_3" ? "冠頂" : "素石";
        return `<${tag} class="${cls}">${expect}：${txt} ${isLit ? "〔地標已亮〕" : isBlank ? "〔鳥飛過・無地標〕" : "〔待拉繩〕"}</${tag}>`;
      };
      body = row("slot_1", s1, "足→footer") + row("slot_2", s2, "核→main") + row("slot_3", s3, "冠→header") +
        '<p class="note">地標讓讀螢幕直接跳區；沒標籤仍可靠標題等找，只是比較慢。</p>';
      wallBlocks = [
        { kind: "sec", text: `footer ${lit.slot_1 ? "已亮" : s1?.startsWith("blank") ? "飛過" : "暗"}`, dim: !lit.slot_1, err: !!s1?.startsWith("blank") },
        { kind: "sec", text: `main ${lit.slot_2 ? "已亮" : s2?.startsWith("blank") ? "飛過" : "暗"}`, dim: !lit.slot_2, err: !!s2?.startsWith("blank") },
        { kind: "sec", text: `header ${lit.slot_3 ? "已亮" : s3?.startsWith("blank") ? "飛過" : "暗"}`, dim: !lit.slot_3, err: !!s3?.startsWith("blank") },
      ];
      const map4 = { slot_1: 1, slot_2: 2, slot_3: 3 };
      if (!error && hitSlot && map4[hitSlot]) {
        const verb = diff.kind === "remove" ? "移開" : "放入";
        hl = { line: map4[hitSlot], part: hitSlot, reason: `${verb} ${itemTag("giant", r, diff.item) || slotTag("giant", r, hitSlot)}` };
        usedDiff = true;
      } else {
        hl = seen.firstError?.reason === "blank_stone"
          ? { line: map4[seen.firstError.slot] || 1, part: seen.firstError.slot, reason: "div 無地標飛過" }
          : litCount ? { line: litCount, part: `slot_${litCount}`, reason: `拉繩亮起 ${litCount} 區` }
            : { line: 1, part: "slot_1", reason: "拉繩才逐一亮起" };
      }
    } else if (r === "5") {
      file = "pass.html"; title = "夜間通行證";
      const s1 = occupant(at, "slot_1"), s2 = occupant(at, "slot_2"), s3 = occupant(at, "slot_3");
      const errSlot = seen.firstError?.slot;
      const dispReason = resolveGiantErrReason(at, errSlot, seen.firstError?.reason);
      const activeErrId = errSlot === "slot_1" ? "l" : errSlot === "slot_2" ? "r" : errSlot === "slot_3" ? "e" : "";
      error = !!errSlot;
      solved = !!seen.awake;
      frameHeight = errSlot ? 255 : 210;
      sourceLines = [
        "<form>",
        `  <label for="l">左爐</label><input id="l" type="number" value="${GIANT_VAL[s1] || ""}" required>`,
        `  <label for="r">右爐</label><input id="r" type="number" value="${GIANT_VAL[s2] || ""}" required>`,
        `  <label for="e">徽記</label><input id="e" type="text" value="${GIANT_VAL[s3] || ""}" required>`,
        "  <button>送出</button>",
        "</form>",
      ];
      const errMsg = seen.firstError ? (GIANT_ERR_TEXT[dispReason] || "有錯處") : "";
      const map5 = { slot_1: 2, slot_2: 3, slot_3: 4 };
      if (!error && hitSlot && map5[hitSlot]) {
        hl = { line: map5[hitSlot], part: hitSlot, reason: diff.kind === "put" ? `填入 ${GIANT_VAL[diff.item] || "物件"}` : clip(`移開${diffItemLabel("giant", r, diff.item)}`) };
        usedDiff = true;
      } else {
        hl = errSlot ? { line: map5[errSlot] || 2, part: errSlot, reason: clip(GIANT_ERR_SHORT[dispReason] || "公所規定先改錯") }
          : solved ? { line: 5, part: "wake", reason: "通行證已核准" }
            : { line: 2, part: "slot_1", reason: "兩爐合計要 5～6" };
      }
      const btnHl5 = !error && hl.part === "wake";
      const activeHitId = (!errSlot && !btnHl5) ? (hitSlot === "slot_1" ? "l" : hitSlot === "slot_2" ? "r" : hitSlot === "slot_3" ? "e" : "") : "";
      body = `<form>` +
        renderGiantInput("l", "左爐", "number", true, s1, activeErrId, activeHitId) +
        renderGiantInput("r", "右爐", "number", true, s2, activeErrId, activeHitId) +
        renderGiantInput("e", "徽記", "text", true, s3, activeErrId, activeHitId) +
        `<button tabindex="-1" type="button"${btnHl5 ? ' class="hl"' : ""}>送出</button></form>` +
        (errMsg ? `<p class="err">第一個錯處：${esc(errMsg)}</p>` : "") +
        '<p class="note">合計 5～6 與完整日徽皆為<b>公所規定</b>，不是 HTML 內建功能。</p>';
      wallBlocks = [
        { kind: "inp", text: `左:${GIANT_VAL[s1] || "空"} 右:${GIANT_VAL[s2] || "空"}`, err: errSlot === "slot_1" || errSlot === "slot_2" },
        { kind: "inp", text: `徽記:${GIANT_VAL[s3] || "空"} (公所規定)`, err: errSlot === "slot_3" },
      ];
      if (errSlot === "slot_1" || errSlot === "slot_2" || errSlot === "slot_3") {
        demoNotice = dispReason === "missing_required" ? "示範提示：請填寫這一格" : `第一個錯處：${errMsg}`;
      }
    } else if (r === "7") {
      file = "two-giants.html"; title = "閘門頁／升空頁";
      const lowAll = occupant(at, "low_foot") === "foot" && occupant(at, "low_body") === "body" && occupant(at, "low_head") === "head";
      const upAll = occupant(at, "up_foot") === "foot" && occupant(at, "up_body") === "body" && occupant(at, "up_head") === "head";
      const latched = !!on.latch_down;
      const bodySlot = /^(low|up)_(foot|body|head)$/;
      const bagIn = bodySlot.test(at.bag);
      const wrongSlot = Object.entries(at).find(([item, slot]) => {
        const expected = bodySlot.exec(slot)?.[2];
        return expected && expected !== item;
      })?.[1];
      solved = !!(latched && upAll && seen.awakeUp);
      error = !!(seen.wobble?.length || wrongSlot);
      const affectedSlot = hitSlot || wrongSlot || seen.wobble?.[0];
      if (affectedSlot) {
        const item = hitSlot ? diff.item : occupant(at, affectedSlot);
        const reason = diff?.kind === "remove" ? `移開 ${diffItemLabel("giant", r, item)}`
          : item === "bag" ? "工具袋非標籤"
            : !item ? "部件尚未就位"
              : `${bodySlot.exec(affectedSlot)?.[2] === item ? "放入" : "錯放"} ${BODY_TAG[item]}`;
        hl = { line: affectedSlot.startsWith("up_") ? 3 : 2, part: affectedSlot, reason };
        usedDiff = true;
      } else if (at.bag === "held" && diff?.item === "bag") {
        hl = { line: 1, part: "bag", reason: "工具袋非標籤" };
        usedDiff = true;
      } else {
        hl = solved ? { line: 3, part: "up_head", reason: "右頁升空完成" }
          : upAll ? { line: 3, part: "up_head", reason: "部件搬至右頁" }
            : latched ? { line: 2, part: "low_head", reason: "左頁蓋門閂已鎖" }
              : { line: 1, part: "", reason: "共用 nav 導覽列" };
      }
      const activeTab = hl.line === 3 ? "lift" : "gate";
      tabs = [
        { id: "gate", label: "閘門頁", active: activeTab === "gate", stamp: latched ? "門閂已鎖" : "", dim: latched && upAll },
        { id: "lift", label: "升空頁", active: activeTab === "lift", stamp: solved ? "已升空" : "", dim: !upAll },
      ];
      sourceLines = [
        '<nav><a href="gate.html">閘門頁</a> <a href="lift.html">升空頁</a></nav>',
        `<section id="gate">${latched ? "門閂已鎖" : lowAll ? "下尊就緒" : "下尊待組"}</section>`,
        `<section id="lift">${upAll ? "上尊就緒" : "上尊待組"}</section>`,
      ];
      body = `<nav${hl.line === 1 ? ' class="hl"' : ""}><a tabindex="-1" href="#gate" class="${activeTab === "gate" ? "on" : "dim"}">閘門頁</a><a tabindex="-1" href="#lift" class="${activeTab === "lift" ? "on" : "dim"}">升空頁</a></nav>` +
        `<div class="grid2">` +
        `<section id="gate" class="${hl.line === 2 ? "hl" : latched && activeTab === "lift" ? "gray" : ""}"><b>閘門頁</b><br>${latched ? '<span class="stamp">門閂已鎖</span>' : lowAll ? "三塊就位" : "待組裝"}</section>` +
        `<section id="lift" class="${hl.line === 3 ? "hl" : "gray"}"><b>升空頁</b><br>${solved ? '<span class="stamp">已升空</span>' : upAll ? "三塊就位" : "待搬部件"}</section></div>` +
        (bagIn ? '<p class="err">工具袋不是 HTML 標籤，裝上去會晃動。</p>' : '<p class="note">&lt;nav&gt; 刻在兩頁共用的導覽列；工具袋不刻字，只是干擾件。</p>');
      wallBlocks = [
        { kind: "nav", text: "<nav> 閘門頁｜升空頁" },
        { kind: "sec", text: `左：${latched ? "門閂已鎖" : lowAll ? "就緒" : "待組"}`, dim: latched && upAll },
        { kind: "sec", text: `右：${solved ? "已升空" : upAll ? "就緒" : "待組"}`, dim: !upAll },
      ];
    } else if (r === "8") {
      file = "activate.html"; title = "巨人啟用單";
      const h = occupant(at, "slot_head"), b = occupant(at, "slot_body"), f = occupant(at, "slot_foot");
      const pf = occupant(at, "pwr_foot"), pb = occupant(at, "pwr_body"), ph = occupant(at, "pwr_head");
      const errSlot = seen.firstError?.slot;
      const dispReason = resolveGiantErrReason(at, errSlot, seen.firstError?.reason);
      const activeErrId = errSlot === "pwr_foot" ? "l" : errSlot === "pwr_body" ? "e" : errSlot === "pwr_head" ? "r" : "";
      error = !!errSlot || !!(seen.wobble?.length);
      solved = !!seen.awake;
      frameHeight = errSlot ? 245 : 206;
      const structLine = [
        h ? `${BODY_TAG[h]}${BODY_TEXT[h]}${BODY_CLOSE[h]}` : "",
        b ? `${BODY_TAG[b]}${BODY_TEXT[b]}${BODY_CLOSE[b]}` : "",
        f ? `${BODY_TAG[f]}${BODY_TEXT[f]}${BODY_CLOSE[f]}` : "",
      ].filter(Boolean).join("") || "<!-- 缺骨架 -->";
      sourceLines = [
        structLine,
        "<form>",
        `  <label for="l">左爐</label><input id="l" type="number" value="${GIANT_VAL[pf] || ""}" required>`,
        `  <label for="e">徽記</label><input id="e" type="text" value="${GIANT_VAL[pb] || ""}" required>`,
        `  <label for="r">右爐</label><input id="r" type="number" value="${GIANT_VAL[ph] || ""}" required>`,
        "  <button>核准起身</button>",
        "</form>",
      ];
      const errMsg = seen.firstError ? (GIANT_ERR_TEXT[dispReason] || "有錯處") : "";
      const map8 = { slot_head: 1, slot_body: 1, slot_foot: 1, pwr_foot: 3, pwr_body: 4, pwr_head: 5 };
      if (!error && hitSlot && map8[hitSlot]) {
        hl = { line: map8[hitSlot], part: hitSlot, reason: map8[hitSlot] === 1 ? "骨架已更新" : diff.kind === "put" ? `填入 ${GIANT_VAL[diff.item] || "物件"}` : clip(`移開${diffItemLabel("giant", r, diff.item)}`) };
        usedDiff = true;
      } else {
        hl = solved ? { line: 6, part: "wake", reason: "核准起身通過" }
          : errSlot ? { line: map8[errSlot] || 3, part: errSlot, reason: clip(GIANT_ERR_SHORT[dispReason] || "先改第一個錯處") }
            : seen.wobble?.length ? { line: 1, part: seen.wobble[0], reason: "骨架順序有誤" }
              : (pf && ph && pb) ? { line: 6, part: "wake", reason: "拉按鈕送出表單" }
                : { line: 1, part: "slot_head", reason: "組骨架填三必填" };
      }
      const btnHl8 = !error && hl.part === "wake";
      const activeHitId = (!errSlot && !btnHl8) ? (hitSlot === "pwr_foot" ? "l" : hitSlot === "pwr_body" ? "e" : hitSlot === "pwr_head" ? "r" : "") : "";
      const secEl = (occ, slot) => {
        if (!occ) return "";
        const tn = occ === "head" ? "header" : occ === "body" ? "main" : "footer";
        return `<${tn}${!btnHl8 && hitSlot === slot ? ' class="hl"' : ""}><span class="badge ok-tag">${esc(BODY_TAG[occ])}</span>${BODY_TEXT[occ]}</${tn}>`;
      };
      body = `<div class="g8-lands">${secEl(h, "slot_head")}${secEl(b, "slot_body")}${secEl(f, "slot_foot")}${(!h && !b && !f) ? '<div class="box">先組三塊骨架</div>' : ""}</div>` +
        `<form class="g8-form"><div class="g8-fields">` +
        renderGiantInput("l", "左爐", "number", true, pf, activeErrId, activeHitId, true) +
        renderGiantInput("e", "徽記", "text", true, pb, activeErrId, activeHitId, true) +
        renderGiantInput("r", "右爐", "number", true, ph, activeErrId, activeHitId, true) +
        `</div><div class="g8-foot"><button tabindex="-1" type="button"${btnHl8 ? ' class="hl"' : ""}>${solved ? "核准起身 ✓" : "核准起身"}</button>` +
        `<p class="note g8-note">合計 5～6 與完整日徽是<b>公所規定</b>。</p></div></form>` +
        (errMsg ? `<p class="err">第一個錯處：${esc(errMsg)}</p>` : "");
      wallBlocks = [
        { kind: "sec", text: `骨架：${[h, b, f].filter(Boolean).length}/3`, dim: !h || !b || !f },
        { kind: "inp", text: `爐:${GIANT_VAL[pf] || "空"}+${GIANT_VAL[ph] || "空"} 徽:${GIANT_VAL[pb] || "空"}`, err: !!errSlot },
      ];
      if (errSlot) demoNotice = dispReason === "missing_required" ? "示範提示：請填寫這一格" : `第一個錯處：${errMsg}`;
    }

    const finalHl = (!usedDiff && !error && !solved) ? diffHighlight("giant", r, prev, st, hl) : hl;
    if (finalHl.line === 0) finalHl.line = hl.line;
    return {
      zone: "giant", roomId: r, key: `giant-${r}`, file, title, solved, error,
      sourceLines: sourceLines.slice(0, 8),
      html: wrapHtml(title, body),
      wallBlocks,
      highlight: { ...finalHl, reason: clip(finalHl.reason || hl.reason) },
      demoNotice,
      tabs,
      frameHeight,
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
    esc, itemTag, carryTag, slotTag, npcIntro, render, renderBrokenLink, demoHtml, svgDataUri, realImg,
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
