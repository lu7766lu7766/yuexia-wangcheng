"use strict";
/* 地圖室純邏輯模組（礦車、道岔、轉盤）：無 Phaser、無 DOM、無套件、無建置。
   網頁端載入時掛於 globalThis.PuzzleRails；Node 測試可直接 require('./puzzle-rails.js')。
   涵蓋設計稿第 3 節的 2、3、4、5、7、8 房。
   所有盤面均設計為單畫面可完整呈現（寬 ≤1700、高 540、轉盤最多 4 向 90 度）。 */
(function (root) {
  "use strict";

  const VERSION = 1;
  const MS_PER_CELL = 150;
  const MAX_TRIP_MS = 2500;
  const ROOM_WIDTH_MAX = 1700;
  const ROOM_HEIGHT = 540;
  const WALK_SPEED_PX = 240;     // 跑速 240 px/秒
  const ACTION_SEC = 0.35;       // 轉盤／道岔／鎖栓動作 0.35 秒
  const FLOOR_CHANGE_SEC = 1.0;  // 換層另加 1 秒
  const MIN_RECALL_SEC = 0.8;    // 退回至少 0.8 秒
  const ROOM_IDS = [2, 3, 4, 5, 7, 8];

  /* 三組固定站牌號碼題組：抽一組並存進狀態，讀檔不重抽。
     每組內所有城名號碼彼此不重複；newWhiteTower（第 5 房新漆號碼）也不與他城衝突。 */
  const NUMBER_SETS = Object.freeze([
    Object.freeze({
      id: 0,
      label: "甲組",
      cities: Object.freeze({
        "白塔城": 17,
        "白樺城": 23,
        "黑鴉鎮": 31,
        "金獅港": 42,
        "銀月村": 53,
        "白塔堡": 73,
        "金獅灣": 79
      }),
      oldWhiteTower: 17,
      newWhiteTower: 29,
      subCodes: Object.freeze({ "藏書閣": 1, "鐘樓": 2 })
    }),
    Object.freeze({
      id: 1,
      label: "乙組",
      cities: Object.freeze({
        "白塔城": 23,
        "白樺城": 11,
        "黑鴉鎮": 37,
        "金獅港": 53,
        "銀月村": 14,
        "白塔堡": 71,
        "金獅灣": 81
      }),
      oldWhiteTower: 23,
      newWhiteTower: 48,
      subCodes: Object.freeze({ "藏書閣": 2, "鐘樓": 1 })
    }),
    Object.freeze({
      id: 2,
      label: "丙組",
      cities: Object.freeze({
        "白塔城": 31,
        "白樺城": 42,
        "黑鴉鎮": 14,
        "金獅港": 61,
        "銀月村": 29,
        "白塔堡": 74,
        "金獅灣": 82
      }),
      oldWhiteTower: 31,
      newWhiteTower: 57,
      subCodes: Object.freeze({ "藏書閣": 3, "鐘樓": 4 })
    })
  ]);

  /* 城市徽章與軌道顏色（第 8 房冒牌站三線索一致性驗證基準） */
  const CITY_META = Object.freeze({
    "白塔城": Object.freeze({ region: "王都", fullName: "白塔城．王都", badge: "tower", badgeLabel: "白塔徽", trackColor: "ivory", trackLabel: "象牙白軌" }),
    "金獅港": Object.freeze({ region: "南境", fullName: "金獅港．南境", badge: "lion", badgeLabel: "金獅徽", trackColor: "amber", trackLabel: "琥珀金軌" }),
    "銀月村": Object.freeze({ region: "北嶺", fullName: "銀月村．北嶺", badge: "moon", badgeLabel: "銀月徽", trackColor: "silver", trackLabel: "銀藍軌" }),
    "黑鴉鎮": Object.freeze({ region: "灰谷", fullName: "黑鴉鎮．灰谷", badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌" })
  });

  const ROOM_NAMES_2 = Object.freeze(["藏書閣", "鐘樓"]);

  const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const deepClone = v => JSON.parse(JSON.stringify(v));

  function normRoom(room) {
    const n = typeof room === "number" ? room : Number(String(room).replace(/^(?:map|rail|r)-?/i, ""));
    return ROOM_IDS.includes(n) ? n : null;
  }

  function pickSetIndex(opts) {
    if (opts && isInt(opts.setIndex, 0, NUMBER_SETS.length - 1)) return opts.setIndex;
    if (opts && typeof opts.rng === "function") return Math.floor(opts.rng() * NUMBER_SETS.length) % NUMBER_SETS.length;
    return Math.floor(Math.random() * NUMBER_SETS.length) % NUMBER_SETS.length;
  }

  function getSet(setIndex) {
    return NUMBER_SETS[isInt(setIndex, 0, NUMBER_SETS.length - 1) ? setIndex : 0];
  }

  function subSign(cityNo, subCode) {
    return `${cityNo}-${subCode}`;
  }

  /* 招牌由右往左逐段核對完整正式城名（左邊可多一個分館／驛站／公告處等前綴） */
  function checkSign(signParts, officialCity, officialRegion) {
    if (!Array.isArray(signParts) || signParts.length < 2) return false;
    const rightRegion = signParts[signParts.length - 1];
    const rightCity = signParts[signParts.length - 2];
    return rightRegion === officialRegion && rightCity === officialCity;
  }

  /* 驗證單一站點的三項線索（徽章、軌道顏色、完整招牌）是否一致指向對 targetCity 的真假 */
  function verifyStationClues(station, targetCity) {
    const meta = CITY_META[targetCity];
    if (!meta || !station) return { badgeOk: false, trackColorOk: false, signOk: false, consistent: false, matchesTarget: false };
    const badgeOk = station.badge === meta.badge;
    const trackColorOk = station.trackColor === meta.trackColor;
    const signOk = checkSign(station.signParts, targetCity, meta.region);
    const consistent = badgeOk === trackColorOk && trackColorOk === signOk;
    const matchesTarget = consistent && badgeOk && !station.fake;
    return { badgeOk, trackColorOk, signOk, consistent, matchesTarget };
  }

  /* 通用路徑追蹤器：遇到相同 (格, 方向) 第二次立即停下並標記 loop，絕不無限迴圈 */
  function traceCells(steps, startDir) {
    const visited = new Set();
    const path = [];
    let loop = false;
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const dir = s.dir || startDir || "E";
      const key = `${s.x},${s.y}:${dir}`;
      if (visited.has(key)) {
        path.push({ x: s.x, y: s.y, cell: s.cell || `${s.x},${s.y}`, dir, loop: true });
        loop = true;
        break;
      }
      visited.add(key);
      path.push({ x: s.x, y: s.y, cell: s.cell || `${s.x},${s.y}`, dir });
    }
    const durationMs = path.length * MS_PER_CELL;
    return { path, loop, durationMs };
  }

  /* --------------------------------------------------------------------------
     各房委託與站點資料
     -------------------------------------------------------------------------- */
  const R2_ORDERS = Object.freeze({ city: "白塔城" });
  const R3_ORDERS = Object.freeze({ city: "金獅港" });
  /* 第 4 房：3 城 × 2 房 = 6 個可見目的地；依序完成 2 趟委託（無懲罰、不倒退） */
  const R4_CITY_ORDER = Object.freeze(["金獅港", "黑鴉鎮", "白塔城"]);
  const R4_ORDERS = Object.freeze([
    Object.freeze({ city: "白塔城", room: "鐘樓" }),
    Object.freeze({ city: "金獅港", room: "藏書閣" })
  ]);
  /* 第 5 房：觀光短程站 + 5 個貨運站 = 6 個可見目的地；先搭觀光短程看新號才亮貨運燈 */
  const R5_ORDERS = Object.freeze({ city: "白塔城" });
  const R5_FREIGHT_TABLE = Object.freeze([
    Object.freeze({ tt: 0, swTrack: 0, key: "舊白塔", label: "廢棄舊站" }),
    Object.freeze({ tt: 0, swTrack: 1, key: "白樺城", label: "白樺城" }),
    Object.freeze({ tt: 1, swTrack: 0, key: "黑鴉鎮", label: "黑鴉鎮" }),
    Object.freeze({ tt: 1, swTrack: 1, key: "黑鴉鎮", label: "黑鴉鎮" }),
    Object.freeze({ tt: 2, swTrack: 0, key: "舊白塔", label: "廢棄舊站" }),
    Object.freeze({ tt: 2, swTrack: 1, key: "白塔城", label: "白塔城（新）" }),
    Object.freeze({ tt: 3, swTrack: 0, key: "金獅港", label: "金獅港" }),
    Object.freeze({ tt: 3, swTrack: 1, key: "白樺城", label: "白樺城" })
  ]);

  /* 第 8 房：8 個具名目的地（1 環形空軌 + 3 真站 + 4 冒牌站：含 2 同尾不同城、2 換最後一段） */
  const R8_ORDERS = Object.freeze([
    Object.freeze({ city: "白塔城", region: "王都" }),
    Object.freeze({ city: "金獅港", region: "南境" }),
    Object.freeze({ city: "銀月村", region: "北嶺" })
  ]);
  const R8_STATION_LIST = Object.freeze({
    "fake-same-1": Object.freeze({ id: "fake-same-1", city: "白塔堡", fake: true, fakeKind: "same-tail", signParts: Object.freeze(["分館", "白塔堡", "王都"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "分館．白塔堡．王都" }),
    "fake-tail-1": Object.freeze({ id: "fake-tail-1", city: "黑鴉鎮", fake: true, fakeKind: "wrong-owner", signParts: Object.freeze(["白塔城", "王都", "黑鴉鎮"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "白塔城．王都．黑鴉鎮" }),
    "true-white": Object.freeze({ id: "true-white", city: "白塔城", fake: false, fakeKind: null, signParts: Object.freeze(["分館", "白塔城", "王都"]), badge: "tower", badgeLabel: "白塔徽", trackColor: "ivory", trackLabel: "象牙白軌", label: "分館．白塔城．王都" }),
    "true-lion": Object.freeze({ id: "true-lion", city: "金獅港", fake: false, fakeKind: null, signParts: Object.freeze(["驛站", "金獅港", "南境"]), badge: "lion", badgeLabel: "金獅徽", trackColor: "amber", trackLabel: "琥珀金軌", label: "驛站．金獅港．南境" }),
    "fake-same-2": Object.freeze({ id: "fake-same-2", city: "金獅灣", fake: true, fakeKind: "same-tail", signParts: Object.freeze(["分館", "金獅灣", "南境"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "分館．金獅灣．南境" }),
    "fake-tail-2": Object.freeze({ id: "fake-tail-2", city: "黑鴉鎮", fake: true, fakeKind: "wrong-owner", signParts: Object.freeze(["銀月村", "北嶺", "黑鴉鎮"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "銀月村．北嶺．黑鴉鎮" }),
    "true-moon": Object.freeze({ id: "true-moon", city: "銀月村", fake: false, fakeKind: null, signParts: Object.freeze(["公告處", "銀月村", "北嶺"]), badge: "moon", badgeLabel: "銀月徽", trackColor: "silver", trackLabel: "銀藍軌", label: "公告處．銀月村．北嶺" })
  });
  const R8_ROUTES = Object.freeze({
    1: Object.freeze({ "00": "fake-same-1", "01": "fake-tail-1", "10": "fake-tail-1", "11": "true-white" }),
    2: Object.freeze({ "00": "fake-same-2", "01": "true-lion", "10": "fake-tail-2", "11": "fake-same-2" }),
    3: Object.freeze({ "00": "fake-tail-2", "01": "fake-same-1", "10": "true-moon", "11": "fake-tail-2" })
  });

  /* --------------------------------------------------------------------------
     房間規格（每個機關含 x 座標與 floor 樓層，供真實時間亂按模擬與畫面擺放）
     -------------------------------------------------------------------------- */
  const ROOM_DEFS = Object.freeze({
    2: Object.freeze({
      id: 2, name: "名冊閣", stage: "學",
      summary: "三個純號碼站牌與兩個道岔；查名冊把貨送到白塔城。",
      minSteps: 2, maxSteps: 4, maxRandomRate: 1,
      roomWidth: 1300, roomHeight: 540,
      destinationCount: 3, maxDestinations: 4,
      operableCount: 2, maxOperable: 3,
      turntableDirs: 0,
      mechanisms: Object.freeze([
        { id: "launch", action: "launch", type: "lever", x: 220, floor: 0, reach: ["main"] },
        { id: "recall", action: "recall", type: "bell", x: 220, floor: 0, reach: ["sA", "sB", "sC"] },
        { id: "s1", action: "flip:s1", type: "switch", x: 560, floor: 0, reach: ["main"] },
        { id: "s2", action: "flip:s2", type: "switch", x: 880, floor: 0, reach: ["main"] }
      ]),
      startPos: { x: 220, floor: 0 },
      goal: { type: "deliver", city: R2_ORDERS.city, station: "sB" }
    }),
    3: Object.freeze({
      id: 3, name: "轉盤間", stage: "學",
      summary: "一座四向轉盤（每次 90 度）接四個號碼站，對準金獅港發車。",
      minSteps: 2, maxSteps: 4, maxRandomRate: 1,
      roomWidth: 1300, roomHeight: 540,
      destinationCount: 4, maxDestinations: 4,
      operableCount: 1, maxOperable: 3,
      turntableDirs: 4,
      mechanisms: Object.freeze([
        { id: "launch", action: "launch", type: "lever", x: 260, floor: 0, reach: ["main"] },
        { id: "recall", action: "recall", type: "bell", x: 260, floor: 0, reach: ["sN", "sE", "sS", "sW"] },
        { id: "tt", action: "turn:tt", type: "turntable", x: 650, floor: 0, reach: ["main"] }
      ]),
      startPos: { x: 260, floor: 0 },
      goal: { type: "deliver", city: R3_ORDERS.city, station: "sS" }
    }),
    4: Object.freeze({
      id: 4, name: "兩段路", stage: "難",
      summary: "先轉盤選城開進中轉站，再切道岔選房（第二段走錯停在同城另一間房），依序完成兩張委託。",
      minSteps: 5, maxSteps: 10, maxRandomRate: 0.15,
      roomWidth: 1560, roomHeight: 540,
      destinationCount: 6, maxDestinations: 6, // 3 城 × 2 房 = 6
      operableCount: 2, maxOperable: 5,
      turntableDirs: 4, // 0=金獅港, 1=黑鴉鎮, 2=白塔城, 3=環形空軌(loop)
      mechanisms: Object.freeze([
        { id: "launch1", action: "launch1", type: "lever", x: 220, floor: 0, reach: ["start"] },
        { id: "ttCity", action: "turn:ttCity", type: "turntable", x: 560, floor: 0, reach: ["start"] },
        { id: "launch2", action: "launch2", type: "lever", x: 1020, floor: 0, reach: ["hub"] },
        { id: "swR1", action: "flip:swR1", type: "switch", x: 1240, floor: 1, reach: ["hub"] },
        { id: "recall", action: "recall", type: "bell", x: 1020, floor: 0, reach: ["hub", "room", "loop"] }
      ]),
      startPos: { x: 220, floor: 0 },
      goal: { type: "deliver_orders", orders: R4_ORDERS }
    }),
    5: Object.freeze({
      id: 5, name: "換號", stage: "難",
      summary: "名冊舊頁仍顯示舊號；必須先搭觀光短程看到新漆號碼並更新名冊，貨運線才會亮燈可發車。",
      minSteps: 5, maxSteps: 10, maxRandomRate: 0.15,
      roomWidth: 1560, roomHeight: 540,
      destinationCount: 6, maxDestinations: 6, // 1 觀光站 + 5 貨運站
      operableCount: 3, maxOperable: 5,
      turntableDirs: 4,
      mechanisms: Object.freeze([
        { id: "launch", action: "launch", type: "lever", x: 220, floor: 0, reach: ["main"] },
        { id: "recall", action: "recall", type: "bell", x: 220, floor: 0, reach: ["obs", "station"] },
        { id: "swMode", action: "flip:swMode", type: "switch", x: 500, floor: 0, reach: ["main"] },
        { id: "tt", action: "turn:tt", type: "turntable", x: 840, floor: 0, reach: ["main"] },
        { id: "swTrack", action: "flip:swTrack", type: "switch", x: 1180, floor: 1, reach: ["main"] }
      ]),
      startPos: { x: 220, floor: 0 },
      goal: { type: "update_and_deliver", city: R5_ORDERS.city, deliveries: 2 }
    }),
    7: Object.freeze({
      id: 7, name: "自己上車", stage: "混",
      summary: "西岸設轉盤與道岔坐車越過深谷；到東岸開鎖台拉開回程鎖，再開車回西岸。",
      minSteps: 8, maxSteps: 16, maxRandomRate: 0.05,
      roomWidth: 1640, roomHeight: 540,
      destinationCount: 7, maxDestinations: 8, // west, westDead, westLoop, east, eastDead, eastLoop, eastLatch
      operableCount: 5, maxOperable: 7,
      turntableDirs: 4,
      mechanisms: Object.freeze([
        { id: "launchW", action: "launchW", type: "lever", x: 180, floor: 0, reach: ["west"] },
        { id: "ttW", action: "turn:ttW", type: "turntable", x: 380, floor: 0, reach: ["west"] },
        { id: "swW", action: "flip:swW", type: "switch", x: 600, floor: 1, reach: ["west"] },
        { id: "swE", action: "flip:swE", type: "switch", x: 1040, floor: 1, reach: ["east"] },
        { id: "ttE", action: "turn:ttE", type: "turntable", x: 1260, floor: 0, reach: ["east"] },
        { id: "launchE", action: "launchE", type: "lever", x: 1460, floor: 0, reach: ["east"] },
        { id: "latchE", action: "pull:latchE", type: "latch", x: 1260, floor: 1, reach: ["eastLatch"] },
        { id: "returnDockE", action: "returnDockE", type: "bell", x: 1260, floor: 1, reach: ["eastLatch"] },
        { id: "recall", action: "recall", type: "bell", x: 180, floor: 0, reach: ["westDead", "westLoop", "eastDead", "eastLoop"] }
      ]),
      startPos: { x: 180, floor: 0 },
      goal: { type: "cross_unlock_return" }
    }),
    8: Object.freeze({
      id: 8, name: "補橋總站", stage: "混",
      summary: "四向轉盤加兩段道岔，辨識徽章、軌色與完整招牌避開冒牌站，連送三趟石料補好三段斷橋。",
      minSteps: 8, maxSteps: 16, maxRandomRate: 0.05,
      roomWidth: 1620, roomHeight: 540,
      destinationCount: 8, maxDestinations: 8, // 1 環形空軌 + 3 真站 + 4 冒牌站
      operableCount: 3, maxOperable: 7,
      turntableDirs: 4,
      mechanisms: Object.freeze([
        { id: "launch", action: "launch", type: "lever", x: 200, floor: 0, reach: ["main"] },
        { id: "recall", action: "recall", type: "bell", x: 200, floor: 0, reach: ["station", "fake", "loop"] },
        { id: "tt", action: "turn:tt", type: "turntable", x: 520, floor: 0, reach: ["main"] },
        { id: "sw1", action: "flip:sw1", type: "switch", x: 840, floor: 0, reach: ["main"] },
        { id: "sw2", action: "flip:sw2", type: "switch", x: 1160, floor: 1, reach: ["main"] }
      ]),
      startPos: { x: 200, floor: 0 },
      goal: { type: "repair_bridge", needed: 3, orders: R8_ORDERS }
    })
  });

  function getMechByAction(room, action) {
    const def = ROOM_DEFS[normRoom(room)];
    if (!def) return null;
    return def.mechanisms.find(m => m.action === action) || null;
  }

  /* 計算單一動作的真實秒數（給亂按模擬與 UI 預估共用） */
  function actionCostSec(prevState, action, heroPos) {
    const def = ROOM_DEFS[prevState.room];
    const m = getMechByAction(prevState.room, action);
    const cur = heroPos || def.startPos;
    let targetX = cur.x;
    let targetFloor = cur.floor;
    if (m) {
      targetX = m.x;
      targetFloor = m.floor;
      /* 第 7 房東岸退回鈴就在東岸月台旁 */
      if (prevState.room === 7 && action === "recall" && (prevState.player === "eastDead" || prevState.player === "eastLoop")) {
        targetX = 1460;
        targetFloor = 0;
      }
    }
    const walkSec = Math.abs(targetX - cur.x) / WALK_SPEED_PX + (targetFloor !== cur.floor ? FLOOR_CHANGE_SEC : 0);
    let actSec = ACTION_SEC;
    if (action === "recall" || action === "returnDockE") {
      actSec = MIN_RECALL_SEC;
    } else if (action === "launch" || action === "launch1" || action === "launch2" || action === "launchW" || action === "launchE") {
      const res = run(prevState);
      actSec = Math.max(MIN_RECALL_SEC, res.durationMs / 1000);
    }
    return {
      totalSec: walkSec + actSec,
      walkSec,
      actSec,
      nextPos: { x: targetX, floor: targetFloor }
    };
  }

  /* --------------------------------------------------------------------------
     start(room, opts)
     -------------------------------------------------------------------------- */
  function start(room, opts) {
    const id = normRoom(room);
    if (!id) throw new Error("不支援的房間編號：" + room);
    const setIndex = pickSetIndex(opts);
    const base = {
      v: VERSION,
      room: id,
      setIndex,
      lastEvent: null,
      events: [],
      loopCount: 0
    };
    if (id === 2) {
      return Object.assign(base, { player: "main", cart: "start", s1: 0, s2: 0, delivered: false });
    }
    if (id === 3) {
      return Object.assign(base, { player: "main", cart: "start", tt: 0, delivered: false });
    }
    if (id === 4) {
      return Object.assign(base, { player: "start", cart: "start", ttCity: 0, swR1: 0, atCity: null, atRoom: null, orderIdx: 0 });
    }
    if (id === 5) {
      return Object.assign(base, { player: "main", cart: "start", swMode: 0, tt: 0, swTrack: 0, seenNewNo: false, freightLit: false, step: 0 });
    }
    if (id === 7) {
      return Object.assign(base, {
        player: "west", cart: "west",
        ttW: 0, swW: 0, ttE: 0, swE: 1,
        eastUnlocked: false, returned: false
      });
    }
    return Object.assign(base, { player: "main", cart: "start", tt: 0, sw1: 0, sw2: 0, bridge: 0, fakeHits: 0 });
  }

  /* --------------------------------------------------------------------------
     名冊顯示（特別反映第 5 房「沒看過新號碼時仍顯示舊號」）
     -------------------------------------------------------------------------- */
  function rosterView(state) {
    const ns = getSet(state.setIndex);
    const entries = {};
    for (const [city, no] of Object.entries(ns.cities)) {
      entries[city] = { no, stale: false, stain: false, crossedOut: false };
    }
    if (state.room === 5) {
      if (state.seenNewNo) {
        entries["白塔城"] = {
          no: ns.newWhiteTower,
          oldNo: ns.oldWhiteTower,
          stale: false,
          stain: false,
          crossedOut: true,
          note: `舊號 ${ns.oldWhiteTower} 已劃掉，更新為新漆 ${ns.newWhiteTower} 號`
        };
      } else {
        entries["白塔城"] = {
          no: ns.oldWhiteTower,
          stale: true,
          stain: true,
          crossedOut: false,
          note: `舊頁污漬，仍顯示 ${ns.oldWhiteTower} 號`
        };
      }
    }
    return { setIndex: ns.id, label: ns.label, entries, subCodes: deepClone(ns.subCodes) };
  }

  /* --------------------------------------------------------------------------
     第 7 房專用：標出目前連通的軌道段，供畫面畫亮線
     -------------------------------------------------------------------------- */
  function litSegments(state) {
    if (!state || state.room !== 7) return { segments: [], complete: false, reason: "非第 7 房" };
    const segs = [];
    /* 西岸 */
    segs.push("west->ttW");
    if (state.ttW === 0) segs.push("ttW->westDeadN");
    else if (state.ttW === 2) segs.push("ttW->westLoop");
    else if (state.ttW === 3) segs.push("ttW->westDeadW");
    else if (state.ttW === 1) {
      segs.push("ttW->swW");
      if (state.swW === 1) {
        segs.push("swW->chasm", "chasm->swE");
      } else {
        segs.push("swW->westDead");
      }
    }
    /* 東岸 */
    segs.push("east->ttE");
    if (state.ttE === 0) segs.push("ttE->eastDeadN");
    else if (state.ttE === 2) segs.push("ttE->eastLoop");
    else if (state.ttE === 1) {
      segs.push("ttE->swE");
      if (state.swE === 0) segs.push("swE->eastLatch");
      else segs.push("swE->eastDead");
    } else if (state.ttE === 3) {
      segs.push("ttE->swE");
      if (state.swE === 1 && state.eastUnlocked) {
        segs.push("swE->chasmReturn", "chasmReturn->swW");
      } else {
        segs.push("swE->returnGateLocked");
      }
    }
    const westConnected = state.ttW === 1 && state.swW === 1;
    const eastToLatch = state.ttE === 1 && state.swE === 0;
    const eastReturnOpen = state.ttE === 3 && state.swE === 1 && state.eastUnlocked;
    const complete = state.player === "west" ? westConnected : (eastToLatch || eastReturnOpen);
    const reason = state.player === "west"
      ? (westConnected ? "西岸過谷主軌已連通" : "西岸過谷主軌未接通")
      : (eastReturnOpen ? "東岸回程鎖已開，返回西岸軌道已連通" : (eastToLatch ? "東岸前往回程鎖台已連通" : (state.ttE === 3 && state.swE === 1 ? "回程鎖未開，亮線停在閘門" : "東岸軌道尚未接通目標")));
    return { segments: segs, westConnected, eastToLatch, eastReturnOpen, complete, reason };
  }

  /* --------------------------------------------------------------------------
     run(state)：模擬目前盤面下發車的完整逐格路徑（供動畫與邏輯共用）
     -------------------------------------------------------------------------- */
  function run(state) {
    const ns = getSet(state.setIndex);
    const id = state.room;

    if (id === 2) {
      if (state.cart !== "start") {
        return { outcome: "parked", stop: state.cart, path: [], loop: false, durationMs: 0, events: [], message: "車還停在站裡，先搖回車鈴退回。" };
      }
      if (state.s1 === 0) {
        const traced = traceCells([
          { x: 1, y: 2, dir: "E", cell: "start" }, { x: 2, y: 2, dir: "E", cell: "s1" },
          { x: 3, y: 1, dir: "N", cell: "spurA" }, { x: 4, y: 1, dir: "E", cell: "trackA" }, { x: 5, y: 1, dir: "E", cell: "sA" }
        ]);
        return Object.assign(traced, {
          outcome: "wrong", stop: "sA", stationNo: String(ns.cities["白樺城"]), stationCity: "白樺城",
          events: ["wrong_station"], message: `停在 ${ns.cities["白樺城"]} 號（白樺城），這是相似名，不是白塔城。`
        });
      }
      if (state.s2 === 0) {
        const traced = traceCells([
          { x: 1, y: 2, dir: "E", cell: "start" }, { x: 2, y: 2, dir: "E", cell: "s1" },
          { x: 3, y: 3, dir: "S", cell: "spurMid" }, { x: 4, y: 3, dir: "E", cell: "s2" }, { x: 5, y: 2, dir: "E", cell: "sC" }
        ]);
        return Object.assign(traced, {
          outcome: "wrong", stop: "sC", stationNo: String(ns.cities["黑鴉鎮"]), stationCity: "黑鴉鎮",
          events: ["wrong_station"], message: `停在 ${ns.cities["黑鴉鎮"]} 號（黑鴉鎮），委託要送去白塔城。`
        });
      }
      const traced = traceCells([
        { x: 1, y: 2, dir: "E", cell: "start" }, { x: 2, y: 2, dir: "E", cell: "s1" },
        { x: 3, y: 3, dir: "S", cell: "spurMid" }, { x: 4, y: 3, dir: "E", cell: "s2" },
        { x: 5, y: 4, dir: "S", cell: "spurB" }, { x: 6, y: 4, dir: "E", cell: "sB" }
      ]);
      return Object.assign(traced, {
        outcome: "ok", stop: "sB", stationNo: String(ns.cities["白塔城"]), stationCity: "白塔城",
        events: ["delivered"], message: `送達 ${ns.cities["白塔城"]} 號（白塔城）！`
      });
    }

    if (id === 3) {
      if (state.cart !== "start") {
        return { outcome: "parked", stop: state.cart, path: [], loop: false, durationMs: 0, events: [], message: "車還停在站裡，先搖回車鈴退回。" };
      }
      const dirs = [
        { stop: "sN", city: "白塔城", cells: [{ x: 3, y: 2, dir: "N" }, { x: 3, y: 1, dir: "N" }, { x: 3, y: 0, dir: "N", cell: "sN" }] },
        { stop: "sE", city: "銀月村", cells: [{ x: 4, y: 3, dir: "E" }, { x: 5, y: 3, dir: "E" }, { x: 6, y: 3, dir: "E", cell: "sE" }] },
        { stop: "sS", city: "金獅港", cells: [{ x: 3, y: 4, dir: "S" }, { x: 3, y: 5, dir: "S" }, { x: 3, y: 6, dir: "S", cell: "sS" }] },
        { stop: "sW", city: "黑鴉鎮", cells: [{ x: 2, y: 3, dir: "W" }, { x: 1, y: 3, dir: "W" }, { x: 0, y: 3, dir: "W", cell: "sW" }] }
      ];
      const pick = dirs[state.tt % 4];
      const traced = traceCells([{ x: 2, y: 4, dir: "E", cell: "start" }, { x: 3, y: 3, dir: "N", cell: "tt" }, ...pick.cells]);
      const ok = pick.city === R3_ORDERS.city;
      return Object.assign(traced, {
        outcome: ok ? "ok" : "wrong", stop: pick.stop, stationNo: String(ns.cities[pick.city]), stationCity: pick.city,
        events: [ok ? "delivered" : "wrong_station"],
        message: ok ? `送達 ${ns.cities[pick.city]} 號（${pick.city}）！` : `停在 ${ns.cities[pick.city]} 號（${pick.city}），委託要送去金獅港。`
      });
    }

    if (id === 4) {
      const order = R4_ORDERS[Math.min(state.orderIdx, R4_ORDERS.length - 1)];
      if (state.cart === "start") {
        if (state.ttCity === 3) {
          const traced = traceCells([
            { x: 1, y: 3, dir: "E", cell: "start" }, { x: 2, y: 3, dir: "E", cell: "ttCity" },
            { x: 2, y: 4, dir: "S", cell: "cLoop1" }, { x: 3, y: 4, dir: "E", cell: "cLoop2" },
            { x: 3, y: 3, dir: "N", cell: "cLoop3" }, { x: 2, y: 3, dir: "W", cell: "ttCity" },
            { x: 2, y: 4, dir: "S", cell: "cLoop1" }
          ]);
          return Object.assign(traced, {
            outcome: "loop", stop: "loop", events: ["loop"],
            message: "轉盤轉到環形空軌，礦車繞了一圈自動停下，搖回車鈴退回。"
          });
        }
        const city = R4_CITY_ORDER[state.ttCity % 3];
        const traced = traceCells([
          { x: 1, y: 3, dir: "E", cell: "start" }, { x: 2, y: 3, dir: "E", cell: "ttCity" },
          { x: 3, y: 3, dir: "E", cell: "bridge" }, { x: 4, y: 3, dir: "E", cell: "hub" }
        ]);
        return Object.assign(traced, {
          outcome: city === order.city ? "step" : "wrong_city_hub",
          stop: "hub", city, stationNo: String(ns.cities[city]),
          events: [city === order.city ? "city_ok" : "city_wrong"],
          message: city === order.city ? `抵達 ${ns.cities[city]} 號（${city}）中轉站，接著選房間。` : `抵達 ${ns.cities[city]} 號（${city}）中轉站，不是委託要的城。`
        });
      }
      if (state.cart === "hub") {
        const city = state.atCity || R4_CITY_ORDER[state.ttCity % 3];
        const roomName = ROOM_NAMES_2[state.swR1 ? 1 : 0];
        const cityNo = ns.cities[city];
        const code = ns.subCodes[roomName];
        const traced = traceCells([
          { x: 4, y: 3, dir: "E", cell: "hub" }, { x: 5, y: 3, dir: "E", cell: "swR1" },
          { x: 6, y: state.swR1 ? 4 : 2, dir: state.swR1 ? "S" : "N", cell: "spurRoom" },
          { x: 7, y: state.swR1 ? 4 : 2, dir: "E", cell: "room" }
        ]);
        const cityOk = city === order.city;
        const roomOk = roomName === order.room;
        if (cityOk && roomOk) {
          return Object.assign(traced, {
            outcome: "ok", stop: "room", city, room: roomName, stationNo: subSign(cityNo, code),
            events: ["order_delivered"], message: `送達 ${subSign(cityNo, code)}（${city}．${roomName}）！`
          });
        }
        return Object.assign(traced, {
          outcome: cityOk ? "wrong_room_same_city" : "wrong",
          stop: "room", city, room: roomName, stationNo: subSign(cityNo, code),
          events: [cityOk ? "wrong_room_same_city" : "wrong_station"],
          message: cityOk
            ? `城對了，停在同一座城（${city}）的另一間房：${roomName}（${subSign(cityNo, code)}）。`
            : `停在 ${city} 的 ${roomName}（${subSign(cityNo, code)}），不是目標。`
        });
      }
      return { outcome: "parked", stop: state.cart, path: [], loop: false, durationMs: 0, events: [], message: "車停在站裡，先搖回車鈴退回。" };
    }

    if (id === 5) {
      if (state.cart !== "start") {
        return { outcome: "parked", stop: state.cart, path: [], loop: false, durationMs: 0, events: [], message: "車還停在站裡，先搖回車鈴退回。" };
      }
      if (state.swMode === 0) {
        const traced = traceCells([
          { x: 1, y: 3, dir: "E", cell: "start" }, { x: 2, y: 3, dir: "E", cell: "swMode" },
          { x: 2, y: 2, dir: "N", cell: "scenicCurve" }, { x: 3, y: 1, dir: "E", cell: "new_sign" },
          { x: 4, y: 1, dir: "E", cell: "obs" }
        ]);
        return Object.assign(traced, {
          outcome: "observed", stop: "obs", seenNewNo: ns.newWhiteTower, stationNo: String(ns.newWhiteTower),
          freightLit: true, events: ["roster_updated"],
          message: `短程搭車途中看到新漆站牌：白塔城改為 ${ns.newWhiteTower} 號！名冊已更新，貨運燈亮起。`
        });
      }
      if (!state.seenNewNo) {
        return {
          outcome: "need_roster", stop: "start", path: [], loop: false, durationMs: 0,
          freightLit: false, events: ["freight_locked"],
          message: "貨運線還沒亮燈！先切回觀光短程搭車看新漆號碼，更新名冊後才能發車。"
        };
      }
      const entry = R5_FREIGHT_TABLE.find(e => e.tt === state.tt % 4 && e.swTrack === (state.swTrack ? 1 : 0));
      const stationNo = entry.key === "舊白塔" ? ns.oldWhiteTower : entry.key === "白塔城" ? ns.newWhiteTower : ns.cities[entry.key];
      const traced = traceCells([
        { x: 1, y: 3, dir: "E", cell: "start" }, { x: 2, y: 3, dir: "E", cell: "swMode" },
        { x: 3, y: 3, dir: "E", cell: "freightEntry" }, { x: 4, y: 3, dir: "E", cell: "tt" },
        { x: 5, y: 2 + (state.tt % 4), dir: "E", cell: "swTrack" },
        { x: 6, y: 2 + (state.tt % 4), dir: "E", cell: "station" }
      ]);
      const targetCity = state.step === 0 ? "白塔城" : "金獅港";
      if (entry.key === targetCity) {
        return Object.assign(traced, {
          outcome: "ok", stop: "station", stationCity: entry.label, stationNo: String(stationNo),
          freightLit: true, events: ["delivered"], message: `送達 ${stationNo} 號（${entry.label}）！`
        });
      }
      return Object.assign(traced, {
        outcome: "wrong", stop: "station", stationCity: entry.label, stationNo: String(stationNo),
        freightLit: true, events: [entry.key === "舊白塔" ? "old_number_station" : "wrong_station"],
        message: entry.key === "舊白塔"
          ? `停在廢棄舊站 ${stationNo} 號！白塔城已改為新號 ${ns.newWhiteTower} 號。`
          : `停在 ${stationNo} 號（${entry.label}），這一趟要送去 ${targetCity}。`
      });
    }

    if (id === 7) {
      const lit = litSegments(state);
      if (state.player === "west") {
        if (state.ttW === 2) {
          const traced = traceCells([
            { x: 1, y: 3, dir: "E", cell: "west" }, { x: 2, y: 3, dir: "E", cell: "ttW" },
            { x: 2, y: 4, dir: "S", cell: "wLoop1" }, { x: 3, y: 4, dir: "E", cell: "wLoop2" },
            { x: 3, y: 3, dir: "N", cell: "wLoop3" }, { x: 2, y: 3, dir: "W", cell: "ttW" },
            { x: 2, y: 4, dir: "S", cell: "wLoop1" }
          ]);
          return Object.assign(traced, {
            outcome: "loop", stop: "westLoop", playerTo: "westLoop", litSegments: lit.segments,
            events: ["loop"], message: "西岸轉盤接進環形迴轉軌，礦車繞圈後自動停下。"
          });
        }
        if (state.ttW === 1 && state.swW === 1) {
          const traced = traceCells([
            { x: 1, y: 3, dir: "E", cell: "west" }, { x: 2, y: 3, dir: "E", cell: "ttW" },
            { x: 3, y: 3, dir: "E", cell: "swW" }, { x: 4, y: 3, dir: "E", cell: "chasm" },
            { x: 5, y: 3, dir: "E", cell: "swE" }, { x: 6, y: 3, dir: "E", cell: "ttE" },
            { x: 7, y: 3, dir: "E", cell: "east" }
          ]);
          return Object.assign(traced, {
            outcome: "crossed", stop: "east", playerTo: "east", litSegments: lit.segments,
            events: ["crossed_to_east"], message: "坐車越過深谷，抵達東岸並自動下車！"
          });
        }
        const traced = traceCells([
          { x: 1, y: 3, dir: "E", cell: "west" }, { x: 2, y: 3, dir: "E", cell: "ttW" },
          { x: 2, y: 1, dir: "N", cell: "westDead" }
        ]);
        return Object.assign(traced, {
          outcome: "blocked", stop: "westDead", playerTo: "westDead", litSegments: lit.segments,
          events: ["dead_end"], message: "西岸軌道沒接通深谷，礦車停在短軌，搖回車鈴退回。"
        });
      }
      if (state.player === "east") {
        if (state.ttE === 2) {
          const traced = traceCells([
            { x: 7, y: 3, dir: "W", cell: "east" }, { x: 6, y: 3, dir: "W", cell: "ttE" },
            { x: 6, y: 4, dir: "S", cell: "eLoop1" }, { x: 5, y: 4, dir: "W", cell: "eLoop2" },
            { x: 5, y: 3, dir: "N", cell: "eLoop3" }, { x: 6, y: 3, dir: "E", cell: "ttE" },
            { x: 6, y: 4, dir: "S", cell: "eLoop1" }
          ]);
          return Object.assign(traced, {
            outcome: "loop", stop: "eastLoop", playerTo: "eastLoop", litSegments: lit.segments,
            events: ["loop"], message: "東岸轉盤接進環形迴轉軌，礦車繞圈後自動停下。"
          });
        }
        if (state.ttE === 1 && state.swE === 0) {
          const traced = traceCells([
            { x: 7, y: 3, dir: "W", cell: "east" }, { x: 6, y: 3, dir: "W", cell: "ttE" },
            { x: 6, y: 4, dir: "S", cell: "eLatchSpur" }, { x: 6, y: 5, dir: "S", cell: "eastLatch" }
          ]);
          return Object.assign(traced, {
            outcome: "reach_latch", stop: "eastLatch", playerTo: "eastLatch", litSegments: lit.segments,
            events: ["arrived_latch"], message: "抵達東岸回程鎖台，拉下鎖栓即可開啟回程。"
          });
        }
        if (state.ttE === 3 && state.swE === 1 && state.eastUnlocked) {
          const traced = traceCells([
            { x: 7, y: 3, dir: "W", cell: "east" }, { x: 6, y: 3, dir: "W", cell: "ttE" },
            { x: 5, y: 3, dir: "W", cell: "swE" }, { x: 4, y: 3, dir: "W", cell: "chasm" },
            { x: 3, y: 3, dir: "W", cell: "swW" }, { x: 2, y: 3, dir: "W", cell: "ttW" },
            { x: 1, y: 3, dir: "W", cell: "west" }
          ]);
          return Object.assign(traced, {
            outcome: "returned", stop: "west", playerTo: "west", litSegments: lit.segments,
            events: ["returned_west"], message: "成功從東岸開車返回西岸，雙向通車！"
          });
        }
        const traced = traceCells([
          { x: 7, y: 3, dir: "W", cell: "east" }, { x: 6, y: 3, dir: "W", cell: "ttE" },
          { x: 6, y: 1, dir: "N", cell: "eastDead" }
        ]);
        return Object.assign(traced, {
          outcome: "blocked", stop: "eastDead", playerTo: "eastDead", litSegments: lit.segments,
          events: ["dead_end"],
          message: state.ttE === 3 && state.swE === 1 && !state.eastUnlocked
            ? "回程鎖還沒打開！先去東岸回程鎖台開鎖。"
            : "東岸軌道沒對準，礦車停在短軌，搖回車鈴退回。"
        });
      }
      return { outcome: "parked", stop: state.player, path: [], loop: false, durationMs: 0, litSegments: lit.segments, events: [], message: "先操作回程鎖台或退回月台。" };
    }

    /* id === 8 */
    if (state.cart !== "start") {
      return { outcome: "parked", stop: state.cart, path: [], loop: false, durationMs: 0, events: [], message: "車還停在站裡，先搖回車鈴退回。" };
    }
    if (state.tt === 0) {
      const traced = traceCells([
        { x: 1, y: 3, dir: "E", cell: "start" }, { x: 2, y: 3, dir: "E", cell: "tt" },
        { x: 2, y: 1, dir: "N", cell: "loopN" }, { x: 3, y: 1, dir: "E", cell: "loopE" },
        { x: 3, y: 2, dir: "S", cell: "loopS" }, { x: 2, y: 2, dir: "W", cell: "loopW" },
        { x: 2, y: 3, dir: "S", cell: "tt" }, { x: 2, y: 1, dir: "N", cell: "loopN" }
      ]);
      return Object.assign(traced, {
        outcome: "loop", stop: "loop", events: ["loop"],
        message: "轉盤接上環形空軌，石料車繞圈後自動停下。"
      });
    }
    const order = R8_ORDERS[Math.min(state.bridge, R8_ORDERS.length - 1)];
    const swKey = `${state.sw1 ? 1 : 0}${state.sw2 ? 1 : 0}`;
    const stationId = R8_ROUTES[state.tt][swKey];
    const station = R8_STATION_LIST[stationId];
    const clues = verifyStationClues(station, order.city);
    const cityNo = ns.cities[station.city] || ns.cities[order.city];
    const traced = traceCells([
      { x: 1, y: 3, dir: "E", cell: "start" }, { x: 2, y: 3, dir: "E", cell: "tt" },
      { x: 3, y: 1 + state.tt, dir: "E", cell: "sw1" }, { x: 4, y: 1 + state.tt, dir: "E", cell: "sw2" },
      { x: 5, y: 1 + state.tt, dir: "E", cell: station.id }
    ]);
    if (station.fake) {
      return Object.assign(traced, {
        outcome: "fake", stop: station.id, station, stationNo: `${cityNo}-${swKey}`, clues,
        events: ["fake"], message: `冒牌站「${station.label}」！跳出小怪，打完可搖回車鈴退回。`
      });
    }
    if (clues.matchesTarget) {
      return Object.assign(traced, {
        outcome: "ok", stop: station.id, station, stationNo: `${cityNo}-${swKey}`, clues,
        events: ["bridge_segment"], message: `石料送達真站「${station.label}」，斷橋補上一段！`
      });
    }
    return Object.assign(traced, {
      outcome: "wrong", stop: station.id, station, stationNo: `${cityNo}-${swKey}`, clues,
      events: ["wrong_station"], message: `停在「${station.label}」，這不是這一趟要補橋的目標站。`
    });
  }

  /* --------------------------------------------------------------------------
     actions(state)：依目前玩家站位與機關可用性，列出有效操作
     -------------------------------------------------------------------------- */
  function actions(state) {
    const id = state.room;
    if (solved(state)) return [];

    if (id === 2) {
      if (state.cart !== "start") return ["recall"];
      return ["flip:s1", "flip:s2", "launch"];
    }
    if (id === 3) {
      if (state.cart !== "start") return ["recall"];
      return ["turn:tt", "launch"];
    }
    if (id === 4) {
      if (state.player === "start") return ["turn:ttCity", "launch1"];
      if (state.player === "hub") return ["flip:swR1", "launch2", "recall"];
      return ["recall"];
    }
    if (id === 5) {
      if (state.cart !== "start") return ["recall"];
      const list = ["flip:swMode", "turn:tt", "flip:swTrack"];
      if (state.swMode === 0 || state.seenNewNo) list.push("launch");
      return list;
    }
    if (id === 7) {
      if (state.player === "west") return ["turn:ttW", "flip:swW", "launchW"];
      if (state.player === "east") return ["turn:ttE", "flip:swE", "launchE"];
      if (state.player === "eastLatch") return ["pull:latchE", "returnDockE"];
      return ["recall"];
    }
    /* id === 8 */
    if (state.cart !== "start") return ["recall"];
    return ["turn:tt", "flip:sw1", "flip:sw2", "launch"];
  }

  /* --------------------------------------------------------------------------
     apply(state, action)：純函式，絕不修改傳入的 state
     -------------------------------------------------------------------------- */
  function apply(state, action) {
    const next = deepClone(state);
    const allowed = actions(state);
    if (!allowed.includes(action)) return next;

    const id = next.room;
    const setEvt = (evts, last) => {
      next.events = Array.isArray(evts) ? evts.slice() : [evts];
      next.lastEvent = last !== undefined ? last : (next.events[0] || null);
    };

    if (id === 2) {
      if (action === "flip:s1") { next.s1 = next.s1 ? 0 : 1; setEvt(["toggle_s1"]); }
      else if (action === "flip:s2") { next.s2 = next.s2 ? 0 : 1; setEvt(["toggle_s2"]); }
      else if (action === "recall") { next.cart = "start"; setEvt(["recall"]); }
      else if (action === "launch") {
        const res = run(state);
        next.cart = res.stop;
        if (res.outcome === "ok") next.delivered = true;
        setEvt(res.events);
      }
      return next;
    }

    if (id === 3) {
      if (action === "turn:tt") { next.tt = (next.tt + 1) % 4; setEvt(["turn_tt"]); }
      else if (action === "recall") { next.cart = "start"; setEvt(["recall"]); }
      else if (action === "launch") {
        const res = run(state);
        next.cart = res.stop;
        if (res.outcome === "ok") next.delivered = true;
        setEvt(res.events);
      }
      return next;
    }

    if (id === 4) {
      if (action === "turn:ttCity") { next.ttCity = (next.ttCity + 1) % 4; setEvt(["turn_city"]); }
      else if (action === "flip:swR1") { next.swR1 = next.swR1 ? 0 : 1; setEvt(["toggle_swR1"]); }
      else if (action === "launch1") {
        const res = run(state);
        if (res.outcome === "loop") {
          next.cart = "loop"; next.player = "loop"; next.loopCount += 1; setEvt(["loop"]);
        } else {
          next.cart = "hub"; next.player = "hub"; next.atCity = res.city; next.atRoom = null; setEvt(res.events);
        }
      } else if (action === "launch2") {
        const res = run(state);
        if (res.outcome === "ok") {
          next.orderIdx = Math.min(R4_ORDERS.length, next.orderIdx + 1);
          next.cart = "start"; next.player = "start"; next.atCity = null; next.atRoom = null;
          setEvt(res.events, "order_delivered");
        } else {
          next.cart = "room"; next.player = "room"; next.atRoom = res.room; setEvt(res.events);
        }
      } else if (action === "recall") {
        if (next.player === "room") {
          next.cart = "hub"; next.player = "hub"; next.atRoom = null; setEvt(["recall_to_hub"]);
        } else {
          next.cart = "start"; next.player = "start"; next.atCity = null; next.atRoom = null; setEvt(["recall_to_start"]);
        }
      }
      return next;
    }

    if (id === 5) {
      if (action === "flip:swMode") { next.swMode = next.swMode ? 0 : 1; setEvt(["toggle_mode"]); }
      else if (action === "turn:tt") { next.tt = (next.tt + 1) % 4; setEvt(["turn_tt"]); }
      else if (action === "flip:swTrack") { next.swTrack = next.swTrack ? 0 : 1; setEvt(["toggle_track"]); }
      else if (action === "recall") { next.cart = "start"; setEvt(["recall"]); }
      else if (action === "launch") {
        const res = run(state);
        next.cart = res.stop;
        if (res.outcome === "observed") {
          next.seenNewNo = true; next.freightLit = true; setEvt(res.events, "roster_updated");
        } else if (res.outcome === "ok") {
          next.step = Math.min(2, next.step + 1);
          if (next.step < 2) next.cart = "start";
          setEvt(res.events, "delivered");
        } else {
          setEvt(res.events);
        }
      }
      return next;
    }

    if (id === 7) {
      if (action === "turn:ttW") { next.ttW = (next.ttW + 1) % 4; setEvt(["turn_ttW"]); }
      else if (action === "flip:swW") { next.swW = next.swW ? 0 : 1; setEvt(["toggle_swW"]); }
      else if (action === "launchW") {
        const res = run(state);
        if (res.outcome === "loop") next.loopCount += 1;
        next.player = res.playerTo || next.player; next.cart = next.player; setEvt(res.events);
      } else if (action === "turn:ttE") { next.ttE = (next.ttE + 1) % 4; setEvt(["turn_ttE"]); }
      else if (action === "flip:swE") { next.swE = next.swE ? 0 : 1; setEvt(["toggle_swE"]); }
      else if (action === "launchE") {
        const res = run(state);
        if (res.outcome === "loop") next.loopCount += 1;
        next.player = res.playerTo || next.player; next.cart = next.player;
        if (res.outcome === "returned") next.returned = true;
        setEvt(res.events);
      } else if (action === "pull:latchE") {
        next.eastUnlocked = true; setEvt(["east_unlocked"]);
      } else if (action === "returnDockE") {
        next.player = "east"; next.cart = "east"; setEvt(["return_dock_east"]);
      } else if (action === "recall") {
        if (next.player === "westDead" || next.player === "westLoop") {
          next.player = "west"; next.cart = "west"; setEvt(["recall_west"]);
        } else {
          next.player = "east"; next.cart = "east"; setEvt(["recall_east"]);
        }
      }
      return next;
    }

    /* id === 8 */
    if (action === "turn:tt") { next.tt = (next.tt + 1) % 4; setEvt(["turn_tt"]); }
    else if (action === "flip:sw1") { next.sw1 = next.sw1 ? 0 : 1; setEvt(["toggle_sw1"]); }
    else if (action === "flip:sw2") { next.sw2 = next.sw2 ? 0 : 1; setEvt(["toggle_sw2"]); }
    else if (action === "recall") { next.cart = "start"; setEvt(["recall"]); }
    else if (action === "launch") {
      const res = run(state);
      if (res.outcome === "loop") {
        next.cart = "loop"; next.loopCount += 1; setEvt(["loop"]);
      } else if (res.outcome === "fake") {
        next.cart = "fake"; next.fakeHits += 1; setEvt(["fake"]);
      } else if (res.outcome === "ok") {
        next.bridge = Math.min(3, next.bridge + 1); next.cart = "start"; setEvt(["bridge_segment"]);
      } else {
        next.cart = "station"; setEvt(["wrong_station"]);
      }
    }
    return next;
  }

  /* --------------------------------------------------------------------------
     solved(state)
     -------------------------------------------------------------------------- */
  function solved(state) {
    if (!state || !normRoom(state.room)) return false;
    switch (state.room) {
      case 2: return state.delivered === true;
      case 3: return state.delivered === true;
      case 4: return state.orderIdx >= R4_ORDERS.length;
      case 5: return state.seenNewNo === true && state.step >= 2;
      case 7: return state.eastUnlocked === true && state.returned === true && state.player === "west";
      case 8: return state.bridge >= 3;
      default: return false;
    }
  }

  /* --------------------------------------------------------------------------
     save(state) / load(data, fallbackRoom)：精簡只存必要值；壞資料回起始狀態；讀檔不重抽
     -------------------------------------------------------------------------- */
  function save(state) {
    const id = normRoom(state && state.room);
    if (!id) throw new Error("無法儲存：無效的房間狀態");
    const out = { v: VERSION, r: id, n: getSet(state.setIndex).id };
    if (id === 2) {
      out.c = state.cart; out.s1 = state.s1 ? 1 : 0; out.s2 = state.s2 ? 1 : 0; out.d = state.delivered ? 1 : 0;
    } else if (id === 3) {
      out.c = state.cart; out.t = state.tt % 4; out.d = state.delivered ? 1 : 0;
    } else if (id === 4) {
      out.p = state.player; out.c = state.cart; out.tc = state.ttCity % 4;
      out.a = state.swR1 ? 1 : 0; out.ac = state.atCity || ""; out.ar = state.atRoom || ""; out.oi = state.orderIdx | 0;
    } else if (id === 5) {
      out.c = state.cart; out.m = state.swMode ? 1 : 0; out.t = state.tt % 4;
      out.k = state.swTrack ? 1 : 0; out.sn = state.seenNewNo ? 1 : 0; out.st = state.step | 0;
    } else if (id === 7) {
      out.p = state.player; out.tw = state.ttW % 4; out.sw = state.swW ? 1 : 0;
      out.te = state.ttE % 4; out.se = state.swE ? 1 : 0;
      out.u = state.eastUnlocked ? 1 : 0; out.rt = state.returned ? 1 : 0;
    } else if (id === 8) {
      out.c = state.cart; out.t = state.tt % 4; out.a = state.sw1 ? 1 : 0;
      out.b = state.sw2 ? 1 : 0; out.br = state.bridge | 0; out.fh = state.fakeHits | 0;
    }
    return out;
  }

  function load(raw, fallbackRoom) {
    const fb = normRoom(fallbackRoom) || 2;
    let d = raw;
    if (typeof raw === "string") {
      try { d = JSON.parse(raw); } catch (e) { return start(fb, { setIndex: 0 }); }
    }
    if (!isObj(d)) return start(fb, { setIndex: 0 });
    const id = normRoom(d.r !== undefined ? d.r : d.room);
    if (!id) return start(fb, { setIndex: 0 });
    if (d.v !== undefined && d.v !== VERSION) return start(id, { setIndex: 0 });
    const setIdx = d.n !== undefined ? d.n : d.setIndex;
    if (!isInt(setIdx, 0, NUMBER_SETS.length - 1)) return start(id, { setIndex: 0 });

    const s = start(id, { setIndex: setIdx });
    if (id === 2) {
      if (!["start", "sA", "sB", "sC"].includes(d.c) || !isInt(d.s1, 0, 1) || !isInt(d.s2, 0, 1) || !isInt(d.d, 0, 1)) return s;
      s.cart = d.c; s.s1 = d.s1; s.s2 = d.s2; s.delivered = d.d === 1;
      if (s.delivered && s.cart !== "sB") return start(id, { setIndex: setIdx });
      return s;
    }
    if (id === 3) {
      if (!["start", "sN", "sE", "sS", "sW"].includes(d.c) || !isInt(d.t, 0, 3) || !isInt(d.d, 0, 1)) return s;
      s.cart = d.c; s.tt = d.t; s.delivered = d.d === 1;
      if (s.delivered && s.cart !== "sS") return start(id, { setIndex: setIdx });
      return s;
    }
    if (id === 4) {
      if (!["start", "hub", "room", "loop"].includes(d.p) || d.c !== d.p || !isInt(d.tc, 0, 3) || !isInt(d.a, 0, 1) || !isInt(d.oi, 0, R4_ORDERS.length)) return s;
      if ((d.p === "hub" || d.p === "room") && !R4_CITY_ORDER.includes(d.ac)) return s;
      if (d.p === "room" && !ROOM_NAMES_2.includes(d.ar)) return s;
      s.player = d.p; s.cart = d.c; s.ttCity = d.tc; s.swR1 = d.a;
      s.atCity = (d.p === "hub" || d.p === "room") ? d.ac : null;
      s.atRoom = d.p === "room" ? d.ar : null;
      s.orderIdx = d.oi;
      return s;
    }
    if (id === 5) {
      if (!["start", "obs", "station"].includes(d.c) || !isInt(d.m, 0, 1) || !isInt(d.t, 0, 3) || !isInt(d.k, 0, 1) || !isInt(d.sn, 0, 1) || !isInt(d.st, 0, 2)) return s;
      s.cart = d.c; s.swMode = d.m; s.tt = d.t; s.swTrack = d.k; s.seenNewNo = d.sn === 1; s.freightLit = s.seenNewNo; s.step = d.st;
      return s;
    }
    if (id === 7) {
      const zones = ["west", "westDead", "westLoop", "east", "eastDead", "eastLoop", "eastLatch"];
      if (!zones.includes(d.p) || !isInt(d.tw, 0, 3) || !isInt(d.sw, 0, 1) || !isInt(d.te, 0, 3) || !isInt(d.se, 0, 1) || !isInt(d.u, 0, 1) || !isInt(d.rt, 0, 1)) return s;
      if (d.rt === 1 && (d.u !== 1 || d.p !== "west")) return s;
      s.player = d.p; s.cart = d.p; s.ttW = d.tw; s.swW = d.sw; s.ttE = d.te; s.swE = d.se;
      s.eastUnlocked = d.u === 1; s.returned = d.rt === 1;
      return s;
    }
    /* id === 8 */
    if (!["start", "station", "fake", "loop"].includes(d.c) || !isInt(d.t, 0, 3) || !isInt(d.a, 0, 1) || !isInt(d.b, 0, 1) || !isInt(d.br, 0, 3) || !isInt(d.fh, 0, 999)) return s;
    s.cart = d.c; s.tt = d.t; s.sw1 = d.a; s.sw2 = d.b; s.bridge = d.br; s.fakeHits = d.fh;
    return s;
  }

  /* --------------------------------------------------------------------------
     文字盤面圖（供除錯、測試與回報使用）
     -------------------------------------------------------------------------- */
  function formatBoard(state) {
    const ns = getSet(state.setIndex);
    if (state.room === 2) {
      return [
        `[2 名冊閣 | ${ns.label} | 目標:白塔城(${ns.cities["白塔城"]}) | 車:${state.cart}]`,
        `  起點/拉桿/鈴 ──[s1=${state.s1}]──┬─(0)─> 站A:${ns.cities["白樺城"]}`,
        `                             └─(1)─[s2=${state.s2}]──┬─(0)─> 站C:${ns.cities["黑鴉鎮"]}`,
        `                                                   └─(1)─> 站B:${ns.cities["白塔城"]}★`
      ].join("\n");
    }
    if (state.room === 3) {
      return [
        `[3 轉盤間 | ${ns.label} | 目標:金獅港(${ns.cities["金獅港"]}) | tt=${state.tt} | 車:${state.cart}]`,
        `              站N:${ns.cities["白塔城"]}`,
        `                 │`,
        `  站W:${ns.cities["黑鴉鎮"]} ──[轉盤]── 站E:${ns.cities["銀月村"]}`,
        `                 │`,
        `              站S:${ns.cities["金獅港"]}★`
      ].join("\n");
    }
    if (state.room === 4) {
      const ord = R4_ORDERS[Math.min(state.orderIdx, R4_ORDERS.length - 1)];
      return [
        `[4 兩段路 | ${ns.label} | 委託:${ord.city}．${ord.room} (${state.orderIdx}/2) | 人:${state.player}]`,
        `  發車站 ──[ttCity=${state.ttCity}: 0金獅/1黑鴉/2白塔/3空圈]── 中轉站(${state.atCity || "—"})`,
        `                                                          └──[swR1=${state.swR1}]──> 0:藏書閣 / 1:鐘樓`
      ].join("\n");
    }
    if (state.room === 5) {
      const wNo = state.seenNewNo ? `${ns.newWhiteTower}(新)` : `${ns.oldWhiteTower}(舊頁)`;
      return [
        `[5 換號 | ${ns.label} | 名冊白塔城:${wNo} | 貨運燈:${state.seenNewNo ? "亮" : "暗"} | 進度:${state.step}/2]`,
        `  起點 ──[swMode=${state.swMode}]──┬─(0)─[新漆站牌:${ns.newWhiteTower}]──> 觀光短程站(obs)`,
        `                            └─(1)─[tt=${state.tt}, swTrack=${state.swTrack}]──> 5貨運站(舊/樺/鴉/白塔新/獅)`
      ].join("\n");
    }
    if (state.room === 7) {
      const lit = litSegments(state);
      return [
        `[7 自己上車 | 人:${state.player} | 鎖:${state.eastUnlocked ? "開" : "關"} | 亮線:${lit.reason}]`,
        `  [西岸] ttW=${state.ttW} swW=${state.swW} ═══深谷═══ swE=${state.swE} ttE=${state.ttE} [東岸]`,
        `    └─(ttW=2) 環形迴轉軌          └─(ttE=1,swE=0) 回程鎖台(樓上)`
      ].join("\n");
    }
    const ord = R8_ORDERS[Math.min(state.bridge, R8_ORDERS.length - 1)];
    return [
      `[8 補橋總站 | ${ns.label} | 斷橋:${state.bridge}/3 | 目標:${ord.city}．${ord.region} | 車:${state.cart}]`,
      `  起點 ──[tt=${state.tt}]──┬─(0) 環形空軌(loop)`,
      `                      ├─(1) 王都線 ─[sw1=${state.sw1}, sw2=${state.sw2}]─> 白塔真/白塔堡(同尾)/換尾`,
      `                      ├─(2) 南境線 ─[sw1=${state.sw1}, sw2=${state.sw2}]─> 金獅真/金獅灣(同尾)/換尾`,
      `                      └─(3) 北嶺線 ─[sw1=${state.sw1}, sw2=${state.sw2}]─> 銀月真/白塔堡/換尾`
    ].join("\n");
  }

  const PuzzleRails = {
    VERSION,
    MS_PER_CELL,
    MAX_TRIP_MS,
    ROOM_WIDTH_MAX,
    ROOM_HEIGHT,
    WALK_SPEED_PX,
    ACTION_SEC,
    FLOOR_CHANGE_SEC,
    MIN_RECALL_SEC,
    ROOM_IDS,
    NUMBER_SETS,
    CITY_META,
    ROOM_DEFS,
    R4_CITY_ORDER,
    R4_ORDERS,
    R5_FREIGHT_TABLE,
    R8_ORDERS,
    R8_STATION_LIST,
    R8_ROUTES,
    ROOM_NAMES_2,
    start,
    actions,
    apply,
    run,
    solved,
    save,
    load,
    rosterView,
    litSegments,
    actionCostSec,
    checkSign,
    verifyStationClues,
    traceCells,
    formatBoard
  };

  if (typeof module === "object" && module && module.exports) module.exports = PuzzleRails;
  root.PuzzleRails = PuzzleRails;
})(typeof globalThis !== "undefined" ? globalThis : this);
