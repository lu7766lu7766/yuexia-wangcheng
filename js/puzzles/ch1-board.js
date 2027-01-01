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
  /* 疊石庭石板：ch1-board-stack.js */
  const { renderStack } = (typeof module === "object" && module.exports ? require("./ch1-board-stack.js") : root.Ch1BoardStack)({ detectDiff, itemTag, slotTag, occupant, SOUP_TEXT, esc, diffHighlight, wrapHtml, clip });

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
  /* 石巨人石板：ch1-board-giant.js */
  const { renderGiant } = (typeof module === "object" && module.exports ? require("./ch1-board-giant.js") : root.Ch1BoardGiant)({ occupant, esc, detectDiff, itemTag, slotTag, clip, diffItemLabel, diffHighlight, wrapHtml });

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
