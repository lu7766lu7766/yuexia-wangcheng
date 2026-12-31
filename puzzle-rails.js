"use strict";
/* 地圖室純邏輯模組（礦車、道岔、轉盤）：無 Phaser、無 DOM、無套件、無建置。
   網頁端載入時掛於 globalThis.PuzzleRails；Node 測試可直接 require('./puzzle-rails.js')。
   六房（2、3、4、5、7、8）統一採用有座標的軌道圖（ROOM_GRAPHS）：
   - 每個節點有 x, y（房寬 ≤1700、軌道 y ∈ [120, 470]）
   - 每段軌道連接兩個節點
   - 每個道岔／轉盤只管自己所在節點的一個岔口
   - run() 與 litSegments() 一律沿軌段圖行走，不使用對照表。 */
(function (root) {
  "use strict";

  const VERSION = 2;
  const MS_PER_CELL = 180;       // 單段動畫步長（所有路徑 ≤ 2500ms）
  const MAX_TRIP_MS = 2500;
  const ROOM_WIDTH_MAX = 1700;
  const ROOM_HEIGHT = 540;
  const TRACK_Y_MIN = 120;
  const TRACK_Y_MAX = 470;
  const MIN_STATION_DIST = 150;
  const MIN_MECH_DIST = 110;
  const WALK_SPEED_PX = 240;     // 跑速 240 px/秒
  const ACTION_SEC = 0.35;       // 道岔／轉盤／鎖栓動作 0.35 秒
  const FLOOR_CHANGE_SEC = 1.0;  // 換層另加 1.0 秒
  const MIN_RECALL_SEC = 0.8;    // 退回至少 0.8 秒
  const ROOM_IDS = [2, 3, 4, 5, 7, 8];

  /* 三組固定站牌號碼題組：抽一組並存進狀態，讀檔不重抽。 */
  const NUMBER_SETS = Object.freeze([
    Object.freeze({
      id: 0, label: "甲組",
      cities: Object.freeze({ "白塔城": 17, "白樺城": 23, "黑鴉鎮": 31, "金獅港": 42, "銀月村": 53, "白塔堡": 73, "金獅灣": 79 }),
      oldWhiteTower: 17, newWhiteTower: 29,
      subCodes: Object.freeze({ "藏書閣": 1, "鐘樓": 2 })
    }),
    Object.freeze({
      id: 1, label: "乙組",
      cities: Object.freeze({ "白塔城": 23, "白樺城": 11, "黑鴉鎮": 37, "金獅港": 53, "銀月村": 14, "白塔堡": 71, "金獅灣": 81 }),
      oldWhiteTower: 23, newWhiteTower: 48,
      subCodes: Object.freeze({ "藏書閣": 2, "鐘樓": 1 })
    }),
    Object.freeze({
      id: 2, label: "丙組",
      cities: Object.freeze({ "白塔城": 31, "白樺城": 42, "黑鴉鎮": 14, "金獅港": 61, "銀月村": 29, "白塔堡": 74, "金獅灣": 82 }),
      oldWhiteTower: 31, newWhiteTower: 57,
      subCodes: Object.freeze({ "藏書閣": 3, "鐘樓": 4 })
    })
  ]);

  /* 城市徽章與軌道顏色（第 8 房三線索一致性基準） */
  const CITY_META = Object.freeze({
    "白塔城": Object.freeze({ region: "王都", fullName: "白塔城．王都", badge: "tower", badgeLabel: "白塔徽", trackColor: "ivory", trackLabel: "象牙白軌" }),
    "金獅港": Object.freeze({ region: "南境", fullName: "金獅港．南境", badge: "lion", badgeLabel: "金獅徽", trackColor: "amber", trackLabel: "琥珀金軌" }),
    "銀月村": Object.freeze({ region: "北嶺", fullName: "銀月村．北嶺", badge: "moon", badgeLabel: "銀月徽", trackColor: "silver", trackLabel: "銀藍軌" }),
    "黑鴉鎮": Object.freeze({ region: "灰谷", fullName: "黑鴉鎮．灰谷", badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌" })
  });

  const R4_ORDERS = Object.freeze([
    Object.freeze({ city: "白塔城", room: "鐘樓" }),
    Object.freeze({ city: "金獅港", room: "藏書閣" })
  ]);
  const R8_ORDERS = Object.freeze([
    Object.freeze({ city: "白塔城", region: "王都" }),
    Object.freeze({ city: "金獅港", region: "南境" }),
    Object.freeze({ city: "銀月村", region: "北嶺" })
  ]);
  const R4_CITY_ORDER = Object.freeze(["金獅港", "黑鴉鎮", "白塔城"]);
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

  /* 招牌由右往左核對完整正式城名（左邊可多前綴如分館／驛站／公告處） */
  function checkSign(signParts, officialCity, officialRegion) {
    if (!Array.isArray(signParts) || signParts.length < 2) return false;
    return signParts[signParts.length - 1] === officialRegion && signParts[signParts.length - 2] === officialCity;
  }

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
    return { path, loop, durationMs: path.length * MS_PER_CELL };
  }

  /* --------------------------------------------------------------------------
     六房統一軌道圖（nodes / edges / platforms）
     所有節點 x ∈ [0, width]、y ∈ [120, 470]；每站僅一條入軌；0 處平面交叉
     -------------------------------------------------------------------------- */
  const ROOM_GRAPHS = Object.freeze({
    /* 第 2 房：名冊閣（3 站、2 道岔、0 交叉） */
    2: Object.freeze({
      width: 1360, height: 540,
      platforms: Object.freeze([
        { id: "p0", floor: 0, x1: 60, x2: 1280, y: 495 }
      ]),
      nodes: Object.freeze({
        start: { id: "start", x: 180, y: 295, kind: "dock", label: "發車台" },
        s1:    { id: "s1",    x: 490, y: 295, kind: "switch", mech: "s1", out: ["s1->sA", "s1->s2"], label: "道岔一" },
        s2:    { id: "s2",    x: 800, y: 375, kind: "switch", mech: "s2", out: ["s2->sC", "s2->sB"], label: "道岔二" },
        sA:    { id: "sA",    x: 1140, y: 125, kind: "station", city: "白樺城", label: "白樺城" },
        sC:    { id: "sC",    x: 1140, y: 295, kind: "station", city: "黑鴉鎮", label: "黑鴉鎮" },
        sB:    { id: "sB",    x: 1140, y: 465, kind: "station", city: "白塔城", label: "白塔城★" }
      }),
      edges: Object.freeze([
        { id: "start->s1", from: "start", to: "s1" },
        { id: "s1->sA",    from: "s1",    to: "sA" },
        { id: "s1->s2",    from: "s1",    to: "s2" },
        { id: "s2->sC",    from: "s2",    to: "sC" },
        { id: "s2->sB",    from: "s2",    to: "sB" }
      ])
    }),

    /* 第 3 房：轉盤間（4 站、1 座四向轉盤、0 交叉） */
    3: Object.freeze({
      width: 1360, height: 540,
      platforms: Object.freeze([
        { id: "p0", floor: 0, x1: 80, x2: 1280, y: 495 }
      ]),
      nodes: Object.freeze({
        start: { id: "start", x: 460, y: 430, kind: "dock", label: "發車台" },
        tt:    { id: "tt",    x: 680, y: 295, kind: "turntable", mech: "tt", out: ["tt->sN", "tt->sE", "tt->sS", "tt->sW"], label: "四向轉盤" },
        sN:    { id: "sN",    x: 680, y: 125, kind: "station", city: "白塔城", label: "白塔城" },
        sE:    { id: "sE",    x: 1080, y: 295, kind: "station", city: "銀月村", label: "銀月村" },
        sS:    { id: "sS",    x: 680, y: 465, kind: "station", city: "金獅港", label: "金獅港★" },
        sW:    { id: "sW",    x: 280, y: 295, kind: "station", city: "黑鴉鎮", label: "黑鴉鎮" }
      }),
      edges: Object.freeze([
        { id: "start->tt", from: "start", to: "tt" },
        { id: "tt->sN",    from: "tt",    to: "sN" },
        { id: "tt->sE",    from: "tt",    to: "sE" },
        { id: "tt->sS",    from: "tt",    to: "sS" },
        { id: "tt->sW",    from: "tt",    to: "sW" }
      ])
    }),

    /* 第 4 房：兩段路（3 城 × 2 房 = 6 站、1 轉盤＋3 個各管一城的道岔、0 交叉） */
    4: Object.freeze({
      width: 1620, height: 540,
      platforms: Object.freeze([
        { id: "p0", floor: 0, x1: 60, x2: 1560, y: 495 },
        { id: "pG", floor: 1, x1: 490, x2: 1020, y: 195 },
        { id: "pC", floor: 1, x1: 490, x2: 1020, y: 335 },
        { id: "pW", floor: 1, x1: 490, x2: 1020, y: 465 }
      ]),
      nodes: Object.freeze({
        start: { id: "start", x: 130, y: 295, kind: "dock", label: "發車站" },
        ttCity:{ id: "ttCity",x: 320, y: 295, kind: "turntable", mech: "ttCity", out: ["tt->hubG", "tt->hubC", "tt->hubW"], label: "選城轉盤" },
        hubG:  { id: "hubG",  x: 560, y: 155, kind: "hub", city: "金獅港", label: "金獅中轉" },
        hubC:  { id: "hubC",  x: 560, y: 295, kind: "hub", city: "黑鴉鎮", label: "黑鴉中轉" },
        hubW:  { id: "hubW",  x: 560, y: 435, kind: "hub", city: "白塔城", label: "白塔中轉" },
        swG:   { id: "swG",   x: 880, y: 155, kind: "switch", mech: "swG", out: ["swG->rG0", "swG->rG1"], label: "金獅道岔" },
        swC:   { id: "swC",   x: 880, y: 295, kind: "switch", mech: "swC", out: ["swC->rC0", "swC->rC1"], label: "黑鴉道岔" },
        swW:   { id: "swW",   x: 880, y: 435, kind: "switch", mech: "swW", out: ["swW->rW0", "swW->rW1"], label: "白塔道岔" },
        rG0:   { id: "rG0",   x: 1180, y: 120, kind: "station", city: "金獅港", room: "藏書閣", label: "金獅．藏書閣" },
        rG1:   { id: "rG1",   x: 1490, y: 145, kind: "station", city: "金獅港", room: "鐘樓",   label: "金獅．鐘樓" },
        rC0:   { id: "rC0",   x: 1180, y: 275, kind: "station", city: "黑鴉鎮", room: "藏書閣", label: "黑鴉．藏書閣" },
        rC1:   { id: "rC1",   x: 1490, y: 305, kind: "station", city: "黑鴉鎮", room: "鐘樓",   label: "黑鴉．鐘樓" },
        rW0:   { id: "rW0",   x: 1180, y: 430, kind: "station", city: "白塔城", room: "藏書閣", label: "白塔．藏書閣" },
        rW1:   { id: "rW1",   x: 1490, y: 465, kind: "station", city: "白塔城", room: "鐘樓",   label: "白塔．鐘樓" }
      }),
      edges: Object.freeze([
        { id: "start->tt", from: "start", to: "ttCity" },
        { id: "tt->hubG",  from: "ttCity", to: "hubG" },
        { id: "tt->hubC",  from: "ttCity", to: "hubC" },
        { id: "tt->hubW",  from: "ttCity", to: "hubW" },
        { id: "hubG->swG", from: "hubG", to: "swG" },
        { id: "hubC->swC", from: "hubC", to: "swC" },
        { id: "hubW->swW", from: "hubW", to: "swW" },
        { id: "swG->rG0",  from: "swG", to: "rG0" },
        { id: "swG->rG1",  from: "swG", to: "rG1" },
        { id: "swC->rC0",  from: "swC", to: "rC0" },
        { id: "swC->rC1",  from: "swC", to: "rC1" },
        { id: "swW->rW0",  from: "swW", to: "rW0" },
        { id: "swW->rW1",  from: "swW", to: "rW1" }
      ])
    }),

    /* 第 5 房：換號（1 轉盤 3 出口：觀光線＋兩條貨運支線，各一獨立道岔，5 站、0 交叉） */
    5: Object.freeze({
      width: 1620, height: 540,
      platforms: Object.freeze([
        { id: "p0", floor: 0, x1: 60, x2: 1560, y: 495 },
        { id: "pA", floor: 1, x1: 680, x2: 860, y: 318 },
        { id: "pB", floor: 1, x1: 680, x2: 860, y: 468 }
      ]),
      nodes: Object.freeze({
        start:    { id: "start",    x: 150, y: 295, kind: "dock", label: "發車台" },
        tt:       { id: "tt",       x: 410, y: 295, kind: "turntable", mech: "tt", out: ["tt->new_sign", "tt->swA", "tt->swB"], label: "三向轉盤" },
        new_sign: { id: "new_sign", x: 700, y: 140, kind: "waypoint", label: "新漆站牌" },
        obs:      { id: "obs",      x: 1020, y: 140, kind: "station", city: "觀光", isScenic: true, label: "觀光短程站" },
        swA:      { id: "swA",      x: 760, y: 280, kind: "switch", mech: "swA", out: ["swA->sOld", "swA->sNew"], label: "支線甲道岔" },
        swB:      { id: "swB",      x: 760, y: 430, kind: "switch", mech: "swB", out: ["swB->sTwin", "swB->sLion"], label: "支線乙道岔" },
        sOld:     { id: "sOld",     x: 1230, y: 285, kind: "station", city: "舊白塔", isOld: true, label: "廢棄舊站" },
        sNew:     { id: "sNew",     x: 1490, y: 140, kind: "station", city: "白塔城", isNew: true, label: "白塔城（新）★" },
        sTwin:    { id: "sTwin",    x: 1490, y: 365, kind: "station", city: "白樺城", label: "白樺城" },
        sLion:    { id: "sLion",    x: 1230, y: 465, kind: "station", city: "金獅港", label: "金獅港★" }
      }),
      edges: Object.freeze([
        { id: "start->tt",     from: "start", to: "tt" },
        { id: "tt->new_sign",  from: "tt", to: "new_sign", color: "scenic" },
        { id: "new_sign->obs", from: "new_sign", to: "obs", color: "scenic" },
        { id: "tt->swA",       from: "tt", to: "swA", requiresRoster: true },
        { id: "tt->swB",       from: "tt", to: "swB", requiresRoster: true },
        { id: "swA->sOld",     from: "swA", to: "sOld", requiresRoster: true },
        { id: "swA->sNew",     from: "swA", to: "sNew", requiresRoster: true },
        { id: "swB->sTwin",    from: "swB", to: "sTwin", requiresRoster: true },
        { id: "swB->sLion",    from: "swB", to: "sLion", requiresRoster: true }
      ])
    }),

    /* 第 7 房：自己上車（雙岸對稱軌道圖，過谷雙向橋＋鎖台＋兩處環形軌，0 交叉） */
    7: Object.freeze({
      width: 1640, height: 540,
      platforms: Object.freeze([
        { id: "pW", floor: 0, x1: 50, x2: 660, y: 495 },
        { id: "pE", floor: 0, x1: 980, x2: 1590, y: 495 },
        { id: "pSwW", floor: 1, x1: 460, x2: 620, y: 335 },
        { id: "pSwE", floor: 1, x1: 1020, x2: 1180, y: 335 },
        { id: "pLatch", floor: 1, x1: 950, x2: 1140, y: 425 }
      ]),
      nodes: Object.freeze({
        west:      { id: "west",      x: 120, y: 295, kind: "dock", label: "西岸月台" },
        ttW:       { id: "ttW",       x: 310, y: 295, kind: "turntable", mech: "ttW", out: ["ttW->westDead", "ttW->swW", "ttW->westLoop"], label: "西岸轉盤" },
        westDead:  { id: "westDead",  x: 310, y: 125, kind: "station", subtype: "dead", label: "西短軌" },
        westLoop:  { id: "westLoop",  x: 310, y: 465, kind: "station", subtype: "loop", isLoop: true, label: "西環形軌" },
        swW:       { id: "swW",       x: 540, y: 295, kind: "switch", mech: "swW", out: ["swW->westSpur", "swW->chasm"], label: "西岸道岔" },
        westSpur:  { id: "westSpur",  x: 640, y: 125, kind: "station", subtype: "dead", label: "西檢修台" },
        chasm:     { id: "chasm",     x: 820, y: 295, kind: "waypoint", label: "深谷吊橋" },
        swE:       { id: "swE",       x: 1100, y: 295, kind: "switch", mech: "swE", out: ["swE->eastLatch", "swE->chasm"], label: "東岸道岔" },
        eastLatch: { id: "eastLatch", x: 1040, y: 465, kind: "station", subtype: "latch", label: "回程鎖台" },
        ttE:       { id: "ttE",       x: 1330, y: 295, kind: "turntable", mech: "ttE", out: ["ttE->eastDead", "ttE->swE", "ttE->eastLoop"], label: "東岸轉盤" },
        eastDead:  { id: "eastDead",  x: 1330, y: 125, kind: "station", subtype: "dead", label: "東短軌" },
        eastLoop:  { id: "eastLoop",  x: 1330, y: 465, kind: "station", subtype: "loop", isLoop: true, label: "東環形軌" },
        east:      { id: "east",      x: 1520, y: 295, kind: "dock", label: "東岸月台" }
      }),
      edges: Object.freeze([
        { id: "west->ttW",       from: "west", to: "ttW", bi: true },
        { id: "ttW->westDead",   from: "ttW", to: "westDead" },
        { id: "ttW->westLoop",   from: "ttW", to: "westLoop", isLoop: true },
        { id: "ttW->swW",        from: "ttW", to: "swW", bi: true },
        { id: "swW->westSpur",   from: "swW", to: "westSpur" },
        { id: "swW->chasm",      from: "swW", to: "chasm", bi: true },
        { id: "swE->chasm",      from: "swE", to: "chasm", bi: true, returnLock: true },
        { id: "swE->eastLatch",  from: "swE", to: "eastLatch" },
        { id: "ttE->swE",        from: "ttE", to: "swE", bi: true },
        { id: "ttE->eastDead",   from: "ttE", to: "eastDead" },
        { id: "ttE->eastLoop",   from: "ttE", to: "eastLoop", isLoop: true },
        { id: "east->ttE",       from: "east", to: "ttE", bi: true }
      ])
    }),

    /* 第 8 房：補橋總站（1 轉盤 3 出口各接獨立道岔，7 站：真 3、冒牌 4，0 交叉） */
    8: Object.freeze({
      width: 1660, height: 540,
      platforms: Object.freeze([
        { id: "p0", floor: 0, x1: 60, x2: 1600, y: 495 },
        { id: "p1", floor: 1, x1: 860, x2: 1120, y: 235 }
      ]),
      nodes: Object.freeze({
        start:       { id: "start",       x: 130, y: 295, kind: "dock", label: "石料發車台" },
        tt:          { id: "tt",          x: 340, y: 295, kind: "turntable", mech: "tt", out: ["tt->swA1", "tt->swB1", "tt->swC1"], label: "三向轉盤" },
        swA1:        { id: "swA1",        x: 650, y: 155, kind: "switch", mech: "swA1", out: ["swA1->fake-same-1", "swA1->swA2"], label: "王都道岔一" },
        swA2:        { id: "swA2",        x: 960, y: 190, kind: "switch", mech: "swA2", out: ["swA2->true-white", "swA2->fake-tail-1"], label: "王都道岔二" },
        swB1:        { id: "swB1",        x: 650, y: 310, kind: "switch", mech: "swB1", out: ["swB1->fake-same-2", "swB1->true-lion"], label: "南境道岔" },
        swC1:        { id: "swC1",        x: 650, y: 445, kind: "switch", mech: "swC1", out: ["swC1->fake-tail-2", "swC1->true-moon"], label: "北嶺道岔" },
        "fake-same-1": { id: "fake-same-1", x: 1030, y: 120, kind: "station", city: "白塔堡", fake: true, fakeKind: "same-tail", signParts: Object.freeze(["分館", "白塔堡", "王都"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "分館．白塔堡．王都" },
        "true-white":  { id: "true-white",  x: 1320, y: 125, kind: "station", city: "白塔城", fake: false, fakeKind: null, signParts: Object.freeze(["分館", "白塔城", "王都"]), badge: "tower", badgeLabel: "白塔徽", trackColor: "ivory", trackLabel: "象牙白軌", label: "分館．白塔城．王都" },
        "fake-tail-1": { id: "fake-tail-1", x: 1550, y: 195, kind: "station", city: "黑鴉鎮", fake: true, fakeKind: "wrong-owner", signParts: Object.freeze(["白塔城", "王都", "黑鴉鎮"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "白塔城．王都．黑鴉鎮" },
        "fake-same-2": { id: "fake-same-2", x: 1130, y: 295, kind: "station", city: "金獅灣", fake: true, fakeKind: "same-tail", signParts: Object.freeze(["分館", "金獅灣", "南境"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "分館．金獅灣．南境" },
        "true-lion":   { id: "true-lion",   x: 1470, y: 340, kind: "station", city: "金獅港", fake: false, fakeKind: null, signParts: Object.freeze(["驛站", "金獅港", "南境"]), badge: "lion", badgeLabel: "金獅徽", trackColor: "amber", trackLabel: "琥珀金軌", label: "驛站．金獅港．南境" },
        "fake-tail-2": { id: "fake-tail-2", x: 1090, y: 465, kind: "station", city: "黑鴉鎮", fake: true, fakeKind: "wrong-owner", signParts: Object.freeze(["銀月村", "北嶺", "黑鴉鎮"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "銀月村．北嶺．黑鴉鎮" },
        "true-moon":   { id: "true-moon",   x: 1350, y: 465, kind: "station", city: "銀月村", fake: false, fakeKind: null, signParts: Object.freeze(["公告處", "銀月村", "北嶺"]), badge: "moon", badgeLabel: "銀月徽", trackColor: "silver", trackLabel: "銀藍軌", label: "公告處．銀月村．北嶺" }
      }),
      edges: Object.freeze([
        { id: "start->tt",           from: "start", to: "tt" },
        { id: "tt->swA1",            from: "tt", to: "swA1" },
        { id: "tt->swB1",            from: "tt", to: "swB1" },
        { id: "tt->swC1",            from: "tt", to: "swC1" },
        { id: "swA1->fake-same-1",   from: "swA1", to: "fake-same-1", trackColor: "slate" },
        { id: "swA1->swA2",          from: "swA1", to: "swA2" },
        { id: "swA2->true-white",    from: "swA2", to: "true-white", trackColor: "ivory" },
        { id: "swA2->fake-tail-1",   from: "swA2", to: "fake-tail-1", trackColor: "slate" },
        { id: "swB1->fake-same-2",   from: "swB1", to: "fake-same-2", trackColor: "slate" },
        { id: "swB1->true-lion",     from: "swB1", to: "true-lion", trackColor: "amber" },
        { id: "swC1->fake-tail-2",   from: "swC1", to: "fake-tail-2", trackColor: "slate" },
        { id: "swC1->true-moon",     from: "swC1", to: "true-moon", trackColor: "silver" }
      ])
    })
  });

  /* --------------------------------------------------------------------------
     房間規格（機關位置皆與軌道圖節點對齊，且彼此相距 ≥110px）
     -------------------------------------------------------------------------- */
  const ROOM_DEFS = Object.freeze({
    2: Object.freeze({
      id: 2, name: "名冊閣", stage: "學",
      summary: "三個純號碼站牌與兩個獨立道岔；查名冊把貨送到白塔城。",
      minSteps: 2, maxSteps: 4, maxRandomRate: 1,
      roomWidth: 1360, roomHeight: 540,
      destinationCount: 3, maxDestinations: 4,
      operableCount: 2, maxOperable: 3,
      turntableDirs: 0,
      mechanisms: Object.freeze([
        { id: "launch", action: "launch", type: "lever", x: 180, floor: 0, node: "start", reach: ["main"] },
        { id: "recall", action: "recall", type: "bell", x: 180, floor: 0, node: "start", reach: ["sA", "sB", "sC"] },
        { id: "s1", action: "flip:s1", type: "switch", x: 490, floor: 0, node: "s1", reach: ["main"] },
        { id: "s2", action: "flip:s2", type: "switch", x: 800, floor: 0, node: "s2", reach: ["main"] }
      ]),
      startPos: { x: 180, floor: 0 }
    }),
    3: Object.freeze({
      id: 3, name: "轉盤間", stage: "學",
      summary: "一座四向轉盤（每次 90 度）接四個號碼站，對準金獅港發車。",
      minSteps: 2, maxSteps: 4, maxRandomRate: 1,
      roomWidth: 1360, roomHeight: 540,
      destinationCount: 4, maxDestinations: 4,
      operableCount: 1, maxOperable: 3,
      turntableDirs: 4,
      mechanisms: Object.freeze([
        { id: "launch", action: "launch", type: "lever", x: 460, floor: 0, node: "start", reach: ["main"] },
        { id: "recall", action: "recall", type: "bell", x: 460, floor: 0, node: "start", reach: ["sN", "sE", "sS", "sW"] },
        { id: "tt", action: "turn:tt", type: "turntable", x: 680, floor: 0, node: "tt", reach: ["main"] }
      ]),
      startPos: { x: 460, floor: 0 }
    }),
    4: Object.freeze({
      id: 4, name: "兩段路", stage: "難",
      summary: "三向轉盤選城進中轉站，每座城各有一個道岔選房間；第二段走錯停在同城另一間房。",
      minSteps: 5, maxSteps: 10, maxRandomRate: 0.15,
      roomWidth: 1620, roomHeight: 540,
      destinationCount: 6, maxDestinations: 6,
      operableCount: 4, maxOperable: 5,
      turntableDirs: 3,
      mechanisms: Object.freeze([
        { id: "launch1", action: "launch1", type: "lever", x: 130, floor: 0, node: "start", reach: ["start"] },
        { id: "ttCity", action: "turn:ttCity", type: "turntable", x: 320, floor: 0, node: "ttCity", reach: ["start"] },
        { id: "launch2", action: "launch2", type: "lever", x: 560, floor: 1, node: "hubG", reach: ["hub"] },
        { id: "swG", action: "flip:swG", type: "switch", x: 880, floor: 1, node: "swG", reach: ["hub:金獅港"] },
        { id: "swC", action: "flip:swC", type: "switch", x: 880, floor: 1, node: "swC", reach: ["hub:黑鴉鎮"] },
        { id: "swW", action: "flip:swW", type: "switch", x: 880, floor: 1, node: "swW", reach: ["hub:白塔城"] },
        { id: "recall", action: "recall", type: "bell", x: 560, floor: 1, node: "hubG", reach: ["hub", "room"] }
      ]),
      startPos: { x: 130, floor: 0 }
    }),
    5: Object.freeze({
      id: 5, name: "換號", stage: "難",
      summary: "三向轉盤接觀光線與兩條貨運支線，各支線獨立道岔；先搭觀光短程看新漆號更新名冊，貨運線才亮燈。",
      minSteps: 5, maxSteps: 10, maxRandomRate: 0.15,
      roomWidth: 1620, roomHeight: 540,
      destinationCount: 5, maxDestinations: 6,
      operableCount: 3, maxOperable: 5,
      turntableDirs: 3,
      mechanisms: Object.freeze([
        { id: "launch", action: "launch", type: "lever", x: 150, floor: 0, node: "start", reach: ["main"] },
        { id: "recall", action: "recall", type: "bell", x: 150, floor: 0, node: "start", reach: ["obs", "station"] },
        { id: "tt", action: "turn:tt", type: "turntable", x: 410, floor: 0, node: "tt", reach: ["main"] },
        { id: "swA", action: "flip:swA", type: "switch", x: 760, floor: 1, node: "swA", reach: ["main"] },
        { id: "swB", action: "flip:swB", type: "switch", x: 760, floor: 1, node: "swB", reach: ["main"] }
      ]),
      startPos: { x: 150, floor: 0 }
    }),
    7: Object.freeze({
      id: 7, name: "自己上車", stage: "混",
      summary: "兩岸各一座轉盤與道岔，坐車過深谷到東岸鎖台開鎖，再開車回西岸。",
      minSteps: 8, maxSteps: 16, maxRandomRate: 0.05,
      roomWidth: 1640, roomHeight: 540,
      destinationCount: 7, maxDestinations: 8,
      operableCount: 5, maxOperable: 7,
      turntableDirs: 3,
      mechanisms: Object.freeze([
        { id: "launchW", action: "launchW", type: "lever", x: 120, floor: 0, node: "west", reach: ["west"] },
        { id: "ttW", action: "turn:ttW", type: "turntable", x: 310, floor: 0, node: "ttW", reach: ["west"] },
        { id: "swW", action: "flip:swW", type: "switch", x: 540, floor: 1, node: "swW", reach: ["west"] },
        { id: "swE", action: "flip:swE", type: "switch", x: 1100, floor: 1, node: "swE", reach: ["east"] },
        { id: "ttE", action: "turn:ttE", type: "turntable", x: 1330, floor: 0, node: "ttE", reach: ["east"] },
        { id: "launchE", action: "launchE", type: "lever", x: 1520, floor: 0, node: "east", reach: ["east"] },
        { id: "latchE", action: "pull:latchE", type: "latch", x: 1040, floor: 1, node: "eastLatch", reach: ["eastLatch"] },
        { id: "returnDockE", action: "returnDockE", type: "bell", x: 1040, floor: 1, node: "eastLatch", reach: ["eastLatch"] },
        { id: "recall", action: "recall", type: "bell", x: 120, floor: 0, node: "west", reach: ["westDead", "westLoop", "westSpur", "eastDead", "eastLoop"] }
      ]),
      startPos: { x: 120, floor: 0 }
    }),
    8: Object.freeze({
      id: 8, name: "補橋總站", stage: "混",
      summary: "三向轉盤接三條支線、各接獨立道岔，共 7 站（真 3、冒牌 4）；核對三線索依序送石料補橋。",
      minSteps: 8, maxSteps: 16, maxRandomRate: 0.05,
      roomWidth: 1660, roomHeight: 540,
      destinationCount: 7, maxDestinations: 8,
      operableCount: 5, maxOperable: 7,
      turntableDirs: 3,
      mechanisms: Object.freeze([
        { id: "launch", action: "launch", type: "lever", x: 130, floor: 0, node: "start", reach: ["main"] },
        { id: "recall", action: "recall", type: "bell", x: 130, floor: 0, node: "start", reach: ["station", "fake"] },
        { id: "tt", action: "turn:tt", type: "turntable", x: 340, floor: 0, node: "tt", reach: ["main"] },
        { id: "swA1", action: "flip:swA1", type: "switch", x: 650, floor: 0, node: "swA1", reach: ["main"] },
        { id: "swA2", action: "flip:swA2", type: "switch", x: 960, floor: 1, node: "swA2", reach: ["main"] },
        { id: "swB1", action: "flip:swB1", type: "switch", x: 650, floor: 0, node: "swB1", reach: ["main"] },
        { id: "swC1", action: "flip:swC1", type: "switch", x: 650, floor: 0, node: "swC1", reach: ["main"] }
      ]),
      startPos: { x: 130, floor: 0 }
    })
  });

  /* --------------------------------------------------------------------------
     通用軌道圖行走器（run 與 litSegments 的唯一真相來源）
     -------------------------------------------------------------------------- */
  function edgeMap(graph) {
    const m = {};
    for (const e of graph.edges) m[e.id] = e;
    return m;
  }

  function nextNodeOfEdge(edge, fromId) {
    if (edge.from === fromId) return edge.to;
    if (edge.bi && edge.to === fromId) return edge.from;
    return null;
  }

  function nodeDir(graph, node, state) {
    if (node.kind === "switch") {
      if (state.room === 4) {
        if (node.id === "swG") return state.swG ? 1 : 0;
        if (node.id === "swC") return state.swC ? 1 : 0;
        if (node.id === "swW") return state.swW ? 1 : 0;
      }
      if (state.room === 5) return node.id === "swA" ? (state.swA ? 1 : 0) : (state.swB ? 1 : 0);
      if (state.room === 8) return state[node.mech] ? 1 : 0;
      return state[node.mech] ? 1 : 0;
    }
    if (node.kind === "turntable") return state[node.mech] % node.out.length;
    return 0;
  }

  /* 從 startNodeId 沿目前開關設定行走，最多防禦性上限 20 步 */
  function walkGraph(state, startNodeId, opts) {
    const graph = ROOM_GRAPHS[state.room];
    const emap = edgeMap(graph);
    const stopKinds = (opts && opts.stopKinds) || ["station"];
    const dirSign = (opts && opts.reverse) ? -1 : 1;

    const visitedEdges = new Set();
    const edgesUsed = [];
    const nodesUsed = [startNodeId];
    let curId = startNodeId;
    let blockedReason = null;
    let hitLoop = false;

    for (let step = 0; step < 20; step++) {
      const cur = graph.nodes[curId];
      if (!cur) break;
      if (step > 0 && stopKinds.includes(cur.kind)) break;

      /* 決定下一條離開目前節點的軌段 */
      let chosenEdge = null;
      /* 第 7 房對側節點是「由分岔側逆向匯入主幹」：西→東進東側 swE/ttE、東→西進西側 swW/ttW */
      if (state.room === 7 && dirSign === 1 && curId === "swE") {
        chosenEdge = emap["ttE->swE"] || null;
      } else if (state.room === 7 && dirSign === 1 && curId === "ttE") {
        chosenEdge = emap["east->ttE"] || null;
      } else if (state.room === 7 && dirSign === -1 && curId === "swW") {
        chosenEdge = emap["ttW->swW"] || null;
      } else if (state.room === 7 && dirSign === -1 && curId === "ttW") {
        chosenEdge = emap["west->ttW"] || null;
      } else if (cur.kind === "switch" || cur.kind === "turntable") {
        const idx = nodeDir(graph, cur, state);
        const eid = cur.out[idx];
        chosenEdge = emap[eid] || null;
      } else {
        const candidates = graph.edges.filter(e => {
          const nxt = nextNodeOfEdge(e, curId);
          if (!nxt) return false;
          if (visitedEdges.has(e.id)) return false;
          if (dirSign === -1 && e.from === curId && !e.bi) return false;
          return true;
        });
        if (state.room === 7 && curId === "chasm") {
          chosenEdge = candidates.find(e => e.id === (dirSign === 1 ? "swE->chasm" : "swW->chasm")) || null;
        } else {
          chosenEdge = candidates[0] || null;
        }
      }

      if (!chosenEdge) break;

      /* 第 5 房貨運鎖（未看過新漆號碼不可進貨運支線） */
      if (chosenEdge.requiresRoster && !state.seenNewNo) {
        blockedReason = "need_roster";
        break;
      }
      /* 第 7 房回程鎖（東岸開鎖前，由東往西不可通過 swE->chasm） */
      if (chosenEdge.returnLock && dirSign === -1 && !state.eastUnlocked) {
        blockedReason = "return_locked";
        break;
      }

      const nextId = nextNodeOfEdge(chosenEdge, curId);
      if (!nextId) break;
      if (visitedEdges.has(chosenEdge.id)) {
        hitLoop = true;
        break;
      }

      visitedEdges.add(chosenEdge.id);
      edgesUsed.push(chosenEdge.id);
      nodesUsed.push(nextId);
      curId = nextId;

      const nextNode = graph.nodes[curId];
      if (nextNode && nextNode.isLoop) {
        hitLoop = true;
        break;
      }
    }

    const endNode = graph.nodes[curId];
    const path = nodesUsed.map((nid, i) => {
      const n = graph.nodes[nid];
      const prev = i > 0 ? graph.nodes[nodesUsed[i - 1]] : null;
      let dir = "E";
      if (prev) {
        const dx = n.x - prev.x, dy = n.y - prev.y;
        dir = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "E" : "W") : (dy >= 0 ? "S" : "N");
      }
      return { node: nid, cell: nid, x: n.x, y: n.y, dir, edge: i > 0 ? edgesUsed[i - 1] : null };
    });
    if (hitLoop && endNode && endNode.isLoop) {
      path[path.length - 1].loop = true;
    }

    return {
      nodes: nodesUsed,
      edges: edgesUsed,
      endNodeId: curId,
      endNode,
      blockedReason,
      loop: hitLoop,
      path,
      durationMs: blockedReason === "need_roster" ? 0 : path.length * MS_PER_CELL
    };
  }

  /* --------------------------------------------------------------------------
     六房共用 litSegments(state)：從發車點沿目前設定亮到終點
     -------------------------------------------------------------------------- */
  function litSegments(state) {
    if (!state || !ROOM_GRAPHS[state.room]) return { segments: [], nodes: [], endNode: null, complete: false, reason: "無效房間" };
    let startNode = "start";
    let stopKinds = ["station"];
    let reverse = false;

    if (state.room === 4) {
      if (state.player === "hub" && state.atCity) {
        startNode = state.atCity === "金獅港" ? "hubG" : state.atCity === "黑鴉鎮" ? "hubC" : "hubW";
      } else {
        startNode = "start";
        stopKinds = ["hub"];
      }
    } else if (state.room === 5) {
      startNode = "start";
    } else if (state.room === 7) {
      if (state.player === "east") { startNode = "east"; stopKinds = ["station", "dock"]; reverse = true; }
      else if (state.player === "eastLatch") { startNode = "eastLatch"; stopKinds = ["station", "dock"]; reverse = true; }
      else { startNode = "west"; stopKinds = ["station", "dock"]; reverse = false; }
    }

    const w = walkGraph(state, startNode, { stopKinds, reverse });
    const complete = w.blockedReason === null && !w.loop;
    const reason = w.blockedReason === "need_roster"
      ? "貨運支線未亮燈（先搭觀光短程看新漆號）"
      : w.blockedReason === "return_locked"
      ? "回程鎖未開（亮線停在東岸道岔前）"
      : w.loop
      ? `接通環形軌：${w.endNode.label}`
      : `亮至：${w.endNode ? w.endNode.label : startNode}`;

    return {
      segments: w.edges,
      nodes: w.nodes,
      endNode: w.endNodeId,
      blockedReason: w.blockedReason,
      loop: w.loop,
      complete,
      reason,
      /* 向下相容第 7 房專用布林 */
      westConnected: state.room === 7 && state.player === "west" && w.endNodeId === "east",
      eastToLatch: state.room === 7 && state.player === "east" && w.endNodeId === "eastLatch",
      eastReturnOpen: state.room === 7 && state.player === "east" && w.endNodeId === "west"
    };
  }

  /* --------------------------------------------------------------------------
     actionCostSec(prevState, action, heroPos)：真實秒數計算
     -------------------------------------------------------------------------- */
  function getMechByAction(room, action) {
    const def = ROOM_DEFS[normRoom(room)];
    return def ? (def.mechanisms.find(m => m.action === action) || null) : null;
  }

  function actionCostSec(prevState, action, heroPos) {
    const def = ROOM_DEFS[prevState.room];
    const m = getMechByAction(prevState.room, action);
    const cur = heroPos || def.startPos;
    let targetX = cur.x;
    let targetFloor = cur.floor;
    if (m) {
      targetX = m.x;
      targetFloor = m.floor;
      if (prevState.room === 7 && action === "recall" && (prevState.player === "eastDead" || prevState.player === "eastLoop")) {
        targetX = 1520;
        targetFloor = 0;
      }
    }
    const walkSec = Math.abs(targetX - cur.x) / WALK_SPEED_PX + (targetFloor !== cur.floor ? FLOOR_CHANGE_SEC : 0);
    let actSec = ACTION_SEC;
    if (action === "recall" || action === "returnDockE") {
      actSec = MIN_RECALL_SEC;
    } else if (["launch", "launch1", "launch2", "launchW", "launchE"].includes(action)) {
      actSec = Math.max(MIN_RECALL_SEC, run(prevState).durationMs / 1000);
    }
    return { totalSec: walkSec + actSec, walkSec, actSec, nextPos: { x: targetX, floor: targetFloor } };
  }

  /* --------------------------------------------------------------------------
     start(room, opts)
     -------------------------------------------------------------------------- */
  function start(room, opts) {
    const id = normRoom(room);
    if (!id) throw new Error("不支援的房間編號：" + room);
    const setIndex = pickSetIndex(opts);
    const base = { v: VERSION, room: id, setIndex, lastEvent: null, events: [], loopCount: 0 };
    if (id === 2) return Object.assign(base, { player: "main", cart: "start", s1: 0, s2: 0, delivered: false });
    if (id === 3) return Object.assign(base, { player: "main", cart: "start", tt: 0, delivered: false });
    if (id === 4) return Object.assign(base, { player: "start", cart: "start", ttCity: 0, swG: 1, swC: 0, swW: 0, atCity: null, atRoom: null, orderIdx: 0 });
    if (id === 5) return Object.assign(base, { player: "main", cart: "start", tt: 1, swA: 0, swB: 0, seenNewNo: false, freightLit: false, step: 0 });
    if (id === 7) return Object.assign(base, { player: "west", cart: "west", ttW: 0, swW: 0, ttE: 2, swE: 1, eastUnlocked: false, returned: false });
    return Object.assign(base, { player: "main", cart: "start", tt: 2, swA1: 0, swA2: 1, swB1: 0, swC1: 0, bridge: 0, fakeHits: 0 });
  }

  /* --------------------------------------------------------------------------
     rosterView(state)
     -------------------------------------------------------------------------- */
  function rosterView(state) {
    const ns = getSet(state.setIndex);
    const entries = {};
    for (const [city, no] of Object.entries(ns.cities)) {
      entries[city] = { no, stale: false, stain: false, crossedOut: false };
    }
    if (state.room === 5) {
      entries["白塔城"] = state.seenNewNo
        ? { no: ns.newWhiteTower, oldNo: ns.oldWhiteTower, stale: false, stain: false, crossedOut: true, note: `舊號 ${ns.oldWhiteTower} 已劃掉，更新為新漆 ${ns.newWhiteTower} 號` }
        : { no: ns.oldWhiteTower, stale: true, stain: true, crossedOut: false, note: `舊頁污漬，仍顯示 ${ns.oldWhiteTower} 號` };
    }
    return { setIndex: ns.id, label: ns.label, entries, subCodes: deepClone(ns.subCodes) };
  }

  /* --------------------------------------------------------------------------
     run(state)：一律沿 ROOM_GRAPHS 實際行走，不使用對照表
     -------------------------------------------------------------------------- */
  function run(state) {
    const ns = getSet(state.setIndex);
    const id = state.room;

    if (id === 2) {
      if (state.cart !== "start") return { outcome: "parked", stop: state.cart, path: [], segments: [], loop: false, durationMs: 0, events: [], message: "車還停在站裡，先扳桿子把車叫回來。" };
      const w = walkGraph(state, "start", { stopKinds: ["station"] });
      const ok = w.endNodeId === "sB";
      return {
        outcome: ok ? "ok" : "wrong", stop: w.endNodeId,
        stationNo: String(ns.cities[w.endNode.city]), stationCity: w.endNode.city,
        path: w.path, segments: w.edges, loop: w.loop, durationMs: w.durationMs,
        events: [ok ? "delivered" : "wrong_station"],
        message: ok ? `送達 ${ns.cities[w.endNode.city]} 號（白塔城）！` : `停在 ${ns.cities[w.endNode.city]} 號（${w.endNode.city}），委託要送去白塔城。`
      };
    }

    if (id === 3) {
      if (state.cart !== "start") return { outcome: "parked", stop: state.cart, path: [], segments: [], loop: false, durationMs: 0, events: [], message: "車還停在站裡，先扳桿子把車叫回來。" };
      const w = walkGraph(state, "start", { stopKinds: ["station"] });
      const ok = w.endNodeId === "sS";
      return {
        outcome: ok ? "ok" : "wrong", stop: w.endNodeId,
        stationNo: String(ns.cities[w.endNode.city]), stationCity: w.endNode.city,
        path: w.path, segments: w.edges, loop: w.loop, durationMs: w.durationMs,
        events: [ok ? "delivered" : "wrong_station"],
        message: ok ? `送達 ${ns.cities[w.endNode.city]} 號（金獅港）！` : `停在 ${ns.cities[w.endNode.city]} 號（${w.endNode.city}），委託要送去金獅港。`
      };
    }

    if (id === 4) {
      const order = R4_ORDERS[Math.min(state.orderIdx, R4_ORDERS.length - 1)];
      if (state.cart === "start") {
        const w = walkGraph(state, "start", { stopKinds: ["hub"] });
        const ok = w.endNode.city === order.city;
        return {
          outcome: ok ? "step" : "wrong_city_hub", stop: "hub", hubNode: w.endNodeId,
          city: w.endNode.city, stationNo: String(ns.cities[w.endNode.city]),
          path: w.path, segments: w.edges, loop: w.loop, durationMs: w.durationMs,
          events: [ok ? "city_ok" : "city_wrong"],
          message: ok ? `抵達 ${ns.cities[w.endNode.city]} 號（${w.endNode.city}）中轉站，再撥這座城的道岔。` : `抵達 ${w.endNode.city} 中轉站，不是委託要的城。`
        };
      }
      if (state.cart === "hub") {
        const hubId = state.atCity === "金獅港" ? "hubG" : state.atCity === "黑鴉鎮" ? "hubC" : "hubW";
        const w = walkGraph(state, hubId, { stopKinds: ["station"] });
        const cityOk = w.endNode.city === order.city;
        const roomOk = w.endNode.room === order.room;
        const code = subSign(ns.cities[w.endNode.city], ns.subCodes[w.endNode.room]);
        if (cityOk && roomOk) {
          return {
            outcome: "ok", stop: "room", stationId: w.endNodeId, city: w.endNode.city, room: w.endNode.room, stationNo: code,
            path: w.path, segments: w.edges, loop: w.loop, durationMs: w.durationMs,
            events: ["order_delivered"], message: `送達 ${code}（${w.endNode.city}．${w.endNode.room}）！`
          };
        }
        return {
          outcome: cityOk ? "wrong_room_same_city" : "wrong", stop: "room", stationId: w.endNodeId,
          city: w.endNode.city, room: w.endNode.room, stationNo: code,
          path: w.path, segments: w.edges, loop: w.loop, durationMs: w.durationMs,
          events: [cityOk ? "wrong_room_same_city" : "wrong_station"],
          message: cityOk ? `城對了，停在同一座城（${w.endNode.city}）的另一間房：${w.endNode.room}（${code}）。` : `停在 ${w.endNode.city} 的 ${w.endNode.room}（${code}）。`
        };
      }
      return { outcome: "parked", stop: state.cart, path: [], segments: [], loop: false, durationMs: 0, events: [], message: "車停在站裡，先扳桿子把車叫回來。" };
    }

    if (id === 5) {
      if (state.cart !== "start") return { outcome: "parked", stop: state.cart, path: [], segments: [], loop: false, durationMs: 0, events: [], message: "車還停在站裡，先扳桿子把車叫回來。" };
      const w = walkGraph(state, "start", { stopKinds: ["station"] });
      if (w.blockedReason === "need_roster") {
        return {
          outcome: "need_roster", stop: "start", path: [], segments: w.edges, loop: false, durationMs: 0,
          freightLit: false, events: ["freight_locked"],
          message: "貨運線還沒亮燈！先把轉盤對準觀光短程，搭車看新漆號碼更新名冊。"
        };
      }
      if (w.endNode.isScenic) {
        return {
          outcome: "observed", stop: "obs", seenNewNo: ns.newWhiteTower, stationNo: String(ns.newWhiteTower),
          freightLit: true, path: w.path, segments: w.edges, loop: false, durationMs: w.durationMs,
          events: ["roster_updated"],
          message: `短程搭車途中看到新漆站牌：白塔城改為 ${ns.newWhiteTower} 號！名冊已更新，貨運燈亮起。`
        };
      }
      const targetCity = state.step === 0 ? "白塔城" : "金獅港";
      const stationNo = w.endNode.isOld ? ns.oldWhiteTower : w.endNode.isNew ? ns.newWhiteTower : ns.cities[w.endNode.city];
      const ok = w.endNode.city === targetCity;
      return {
        outcome: ok ? "ok" : "wrong", stop: w.endNodeId,
        stationCity: w.endNode.label, stationNo: String(stationNo), freightLit: true,
        path: w.path, segments: w.edges, loop: false, durationMs: w.durationMs,
        events: [ok ? "delivered" : (w.endNode.isOld ? "old_number_station" : "wrong_station")],
        message: ok
          ? `送達 ${stationNo} 號（${w.endNode.label}）！`
          : (w.endNode.isOld ? `停在廢棄舊站 ${stationNo} 號！白塔城已改為新號 ${ns.newWhiteTower} 號。` : `停在 ${stationNo} 號（${w.endNode.label}），這一趟要送去 ${targetCity}。`)
      };
    }

    if (id === 7) {
      if (state.player === "west") {
        const w = walkGraph(state, "west", { stopKinds: ["station", "dock"], reverse: false });
        if (w.loop) {
          return {
            outcome: "loop", stop: "westLoop", playerTo: "westLoop", path: w.path, segments: w.edges,
            loop: true, durationMs: w.durationMs, events: ["loop"], message: "西岸轉盤接進環形軌，繞圈後自動停下。"
          };
        }
        if (w.endNodeId === "east") {
          return {
            outcome: "crossed", stop: "east", playerTo: "east", path: w.path, segments: w.edges,
            loop: false, durationMs: w.durationMs, events: ["crossed_to_east"], message: "坐車越過深谷，抵達東岸並自動下車！"
          };
        }
        return {
          outcome: "blocked", stop: w.endNodeId, playerTo: w.endNodeId, path: w.path, segments: w.edges,
          loop: false, durationMs: w.durationMs, events: ["dead_end"], message: `西岸軌道停在「${w.endNode.label}」，再扳發車桿叫車回來。`
        };
      }
      if (state.player === "east") {
        const w = walkGraph(state, "east", { stopKinds: ["station", "dock"], reverse: true });
        if (w.loop) {
          return {
            outcome: "loop", stop: "eastLoop", playerTo: "eastLoop", path: w.path, segments: w.edges,
            loop: true, durationMs: w.durationMs, events: ["loop"], message: "東岸轉盤接進環形軌，繞圈後自動停下。"
          };
        }
        if (w.endNodeId === "eastLatch") {
          return {
            outcome: "reach_latch", stop: "eastLatch", playerTo: "eastLatch", path: w.path, segments: w.edges,
            loop: false, durationMs: w.durationMs, events: ["arrived_latch"], message: "抵達東岸回程鎖台，拉下鎖栓即可開啟回程。"
          };
        }
        if (w.endNodeId === "west") {
          return {
            outcome: "returned", stop: "west", playerTo: "west", path: w.path, segments: w.edges,
            loop: false, durationMs: w.durationMs, events: ["returned_west"], message: "成功從東岸開車返回西岸，雙向通車！"
          };
        }
        return {
          outcome: "blocked", stop: w.blockedReason === "return_locked" ? "eastDead" : w.endNodeId,
          playerTo: w.blockedReason === "return_locked" ? "eastDead" : w.endNodeId,
          path: w.path, segments: w.edges, loop: false, durationMs: Math.max(MS_PER_CELL, w.durationMs),
          events: ["dead_end"],
          message: w.blockedReason === "return_locked" ? "回程鎖還沒打開！先去東岸回程鎖台開鎖。" : `東岸軌道停在「${w.endNode.label}」，再扳發車桿叫車回來。`
        };
      }
      return { outcome: "parked", stop: state.player, path: [], segments: [], loop: false, durationMs: 0, events: [], message: "先操作回程鎖台或退回月台。" };
    }

    /* id === 8 */
    if (state.cart !== "start") return { outcome: "parked", stop: state.cart, path: [], segments: [], loop: false, durationMs: 0, events: [], message: "車還停在站裡，先扳桿子把車叫回來。" };
    const order = R8_ORDERS[Math.min(state.bridge, R8_ORDERS.length - 1)];
    const w = walkGraph(state, "start", { stopKinds: ["station"] });
    const station = w.endNode;
    const clues = verifyStationClues(station, order.city);
    const cityNo = ns.cities[station.city] || ns.cities[order.city];
    if (station.fake) {
      return {
        outcome: "fake", stop: station.id, station, stationNo: String(cityNo), clues,
        path: w.path, segments: w.edges, loop: false, durationMs: w.durationMs,
        events: ["fake"], message: `冒牌站「${station.label}」！跳出小怪，打完再扳發車桿叫車回來。`
      };
    }
    if (clues.matchesTarget) {
      return {
        outcome: "ok", stop: station.id, station, stationNo: String(cityNo), clues,
        path: w.path, segments: w.edges, loop: false, durationMs: w.durationMs,
        events: ["bridge_segment"], message: `石料送達真站「${station.label}」，斷橋補上一段！`
      };
    }
    return {
      outcome: "wrong", stop: station.id, station, stationNo: String(cityNo), clues,
      path: w.path, segments: w.edges, loop: false, durationMs: w.durationMs,
      events: ["wrong_station"], message: `停在「${station.label}」，這不是這一趟要補橋的目標站。`
    };
  }

  /* --------------------------------------------------------------------------
     actions(state)
     -------------------------------------------------------------------------- */
  function actions(state) {
    if (solved(state)) return [];
    const id = state.room;
    if (id === 2) return state.cart !== "start" ? ["recall"] : ["flip:s1", "flip:s2", "launch"];
    if (id === 3) return state.cart !== "start" ? ["recall"] : ["turn:tt", "launch"];
    if (id === 4) {
      if (state.player === "start") return ["turn:ttCity", "launch1"];
      if (state.player === "hub") {
        const sw = state.atCity === "金獅港" ? "flip:swG" : state.atCity === "黑鴉鎮" ? "flip:swC" : "flip:swW";
        return [sw, "launch2", "recall"];
      }
      return ["recall"];
    }
    if (id === 5) {
      if (state.cart !== "start") return ["recall"];
      const list = ["turn:tt", "flip:swA", "flip:swB"];
      if (state.tt === 0 || state.seenNewNo) list.push("launch");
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
    return ["turn:tt", "flip:swA1", "flip:swA2", "flip:swB1", "flip:swC1", "launch"];
  }

  /* --------------------------------------------------------------------------
     apply(state, action)：純函式
     -------------------------------------------------------------------------- */
  function apply(state, action) {
    const next = deepClone(state);
    if (!actions(state).includes(action)) return next;
    const id = next.room;
    const setEvt = (evts, last) => {
      next.events = Array.isArray(evts) ? evts.slice() : [evts];
      next.lastEvent = last !== undefined ? last : (next.events[0] || null);
    };

    if (id === 2) {
      if (action === "flip:s1") { next.s1 = next.s1 ? 0 : 1; setEvt(["toggle_s1"]); }
      else if (action === "flip:s2") { next.s2 = next.s2 ? 0 : 1; setEvt(["toggle_s2"]); }
      else if (action === "recall") { next.cart = "start"; setEvt(["recall"]); }
      else if (action === "launch") { const r = run(state); next.cart = r.stop; if (r.outcome === "ok") next.delivered = true; setEvt(r.events); }
      return next;
    }
    if (id === 3) {
      if (action === "turn:tt") { next.tt = (next.tt + 1) % 4; setEvt(["turn_tt"]); }
      else if (action === "recall") { next.cart = "start"; setEvt(["recall"]); }
      else if (action === "launch") { const r = run(state); next.cart = r.stop; if (r.outcome === "ok") next.delivered = true; setEvt(r.events); }
      return next;
    }
    if (id === 4) {
      if (action === "turn:ttCity") { next.ttCity = (next.ttCity + 1) % 3; setEvt(["turn_city"]); }
      else if (action === "flip:swG") { next.swG = next.swG ? 0 : 1; setEvt(["toggle_swG"]); }
      else if (action === "flip:swC") { next.swC = next.swC ? 0 : 1; setEvt(["toggle_swC"]); }
      else if (action === "flip:swW") { next.swW = next.swW ? 0 : 1; setEvt(["toggle_swW"]); }
      else if (action === "launch1") { const r = run(state); next.cart = "hub"; next.player = "hub"; next.atCity = r.city; next.atRoom = null; setEvt(r.events); }
      else if (action === "launch2") {
        const r = run(state);
        if (r.outcome === "ok") { next.orderIdx = Math.min(R4_ORDERS.length, next.orderIdx + 1); next.cart = "start"; next.player = "start"; next.atCity = null; next.atRoom = null; setEvt(r.events, "order_delivered"); }
        else { next.cart = "room"; next.player = "room"; next.atRoom = r.room; setEvt(r.events); }
      } else if (action === "recall") {
        if (next.player === "room") { next.cart = "hub"; next.player = "hub"; next.atRoom = null; setEvt(["recall_to_hub"]); }
        else { next.cart = "start"; next.player = "start"; next.atCity = null; next.atRoom = null; setEvt(["recall_to_start"]); }
      }
      return next;
    }
    if (id === 5) {
      if (action === "turn:tt") { next.tt = (next.tt + 1) % 3; setEvt(["turn_tt"]); }
      else if (action === "flip:swA") { next.swA = next.swA ? 0 : 1; setEvt(["toggle_swA"]); }
      else if (action === "flip:swB") { next.swB = next.swB ? 0 : 1; setEvt(["toggle_swB"]); }
      else if (action === "recall") { next.cart = "start"; setEvt(["recall"]); }
      else if (action === "launch") {
        const r = run(state); next.cart = r.stop;
        if (r.outcome === "observed") { next.seenNewNo = true; next.freightLit = true; setEvt(r.events, "roster_updated"); }
        else if (r.outcome === "ok") { next.step = Math.min(2, next.step + 1); if (next.step < 2) next.cart = "start"; setEvt(r.events, "delivered"); }
        else setEvt(r.events);
      }
      return next;
    }
    if (id === 7) {
      if (action === "turn:ttW") { next.ttW = (next.ttW + 1) % 3; setEvt(["turn_ttW"]); }
      else if (action === "flip:swW") { next.swW = next.swW ? 0 : 1; setEvt(["toggle_swW"]); }
      else if (action === "launchW") { const r = run(state); if (r.outcome === "loop") next.loopCount += 1; next.player = r.playerTo; next.cart = next.player; setEvt(r.events); }
      else if (action === "turn:ttE") { next.ttE = (next.ttE + 1) % 3; setEvt(["turn_ttE"]); }
      else if (action === "flip:swE") { next.swE = next.swE ? 0 : 1; setEvt(["toggle_swE"]); }
      else if (action === "launchE") { const r = run(state); if (r.outcome === "loop") next.loopCount += 1; next.player = r.playerTo; next.cart = next.player; if (r.outcome === "returned") next.returned = true; setEvt(r.events); }
      else if (action === "pull:latchE") { next.eastUnlocked = true; setEvt(["east_unlocked"]); }
      else if (action === "returnDockE") { next.player = "east"; next.cart = "east"; setEvt(["return_dock_east"]); }
      else if (action === "recall") {
        if (["westDead", "westLoop", "westSpur"].includes(next.player)) { next.player = "west"; next.cart = "west"; setEvt(["recall_west"]); }
        else { next.player = "east"; next.cart = "east"; setEvt(["recall_east"]); }
      }
      return next;
    }
    /* id === 8 */
    if (action === "turn:tt") { next.tt = (next.tt + 1) % 3; setEvt(["turn_tt"]); }
    else if (action === "flip:swA1") { next.swA1 = next.swA1 ? 0 : 1; setEvt(["toggle_swA1"]); }
    else if (action === "flip:swA2") { next.swA2 = next.swA2 ? 0 : 1; setEvt(["toggle_swA2"]); }
    else if (action === "flip:swB1") { next.swB1 = next.swB1 ? 0 : 1; setEvt(["toggle_swB1"]); }
    else if (action === "flip:swC1") { next.swC1 = next.swC1 ? 0 : 1; setEvt(["toggle_swC1"]); }
    else if (action === "recall") { next.cart = "start"; setEvt(["recall"]); }
    else if (action === "launch") {
      const r = run(state);
      if (r.outcome === "fake") { next.cart = "fake"; next.fakeHits += 1; setEvt(["fake"]); }
      else if (r.outcome === "ok") { next.bridge = Math.min(3, next.bridge + 1); next.cart = "start"; setEvt(["bridge_segment"]); }
      else { next.cart = "station"; setEvt(["wrong_station"]); }
    }
    return next;
  }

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

  function save(state) {
    const id = normRoom(state && state.room);
    if (!id) throw new Error("無法儲存：無效的房間狀態");
    const out = { v: VERSION, r: id, n: getSet(state.setIndex).id };
    if (id === 2) { out.c = state.cart; out.s1 = state.s1 ? 1 : 0; out.s2 = state.s2 ? 1 : 0; out.d = state.delivered ? 1 : 0; }
    else if (id === 3) { out.c = state.cart; out.t = state.tt % 4; out.d = state.delivered ? 1 : 0; }
    else if (id === 4) { out.p = state.player; out.c = state.cart; out.tc = state.ttCity % 3; out.sg = state.swG ? 1 : 0; out.sc = state.swC ? 1 : 0; out.sw = state.swW ? 1 : 0; out.ac = state.atCity || ""; out.ar = state.atRoom || ""; out.oi = state.orderIdx | 0; }
    else if (id === 5) { out.c = state.cart; out.t = state.tt % 3; out.a = state.swA ? 1 : 0; out.b = state.swB ? 1 : 0; out.sn = state.seenNewNo ? 1 : 0; out.st = state.step | 0; }
    else if (id === 7) { out.p = state.player; out.tw = state.ttW % 3; out.sw = state.swW ? 1 : 0; out.te = state.ttE % 3; out.se = state.swE ? 1 : 0; out.u = state.eastUnlocked ? 1 : 0; out.rt = state.returned ? 1 : 0; }
    else if (id === 8) { out.c = state.cart; out.t = state.tt % 3; out.a1 = state.swA1 ? 1 : 0; out.a2 = state.swA2 ? 1 : 0; out.b1 = state.swB1 ? 1 : 0; out.c1 = state.swC1 ? 1 : 0; out.br = state.bridge | 0; out.fh = state.fakeHits | 0; }
    return out;
  }

  function load(raw, fallbackRoom) {
    const fb = normRoom(fallbackRoom) || 2;
    let d = raw;
    if (typeof raw === "string") { try { d = JSON.parse(raw); } catch (e) { return start(fb, { setIndex: 0 }); } }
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
      if (!["start", "hub", "room"].includes(d.p) || d.c !== d.p || !isInt(d.tc, 0, 2) || !isInt(d.sg, 0, 1) || !isInt(d.sc, 0, 1) || !isInt(d.sw, 0, 1) || !isInt(d.oi, 0, R4_ORDERS.length)) return s;
      if (d.p !== "start" && !R4_CITY_ORDER.includes(d.ac)) return s;
      if (d.p === "room" && !ROOM_NAMES_2.includes(d.ar)) return s;
      s.player = d.p; s.cart = d.c; s.ttCity = d.tc; s.swG = d.sg; s.swC = d.sc; s.swW = d.sw;
      s.atCity = d.p === "start" ? null : d.ac; s.atRoom = d.p === "room" ? d.ar : null; s.orderIdx = d.oi;
      return s;
    }
    if (id === 5) {
      if (!["start", "obs", "sOld", "sTwin", "sLion", "sNew"].includes(d.c) || !isInt(d.t, 0, 2) || !isInt(d.a, 0, 1) || !isInt(d.b, 0, 1) || !isInt(d.sn, 0, 1) || !isInt(d.st, 0, 2)) return s;
      s.cart = d.c; s.tt = d.t; s.swA = d.a; s.swB = d.b; s.seenNewNo = d.sn === 1; s.freightLit = s.seenNewNo; s.step = d.st;
      return s;
    }
    if (id === 7) {
      const zones = ["west", "westDead", "westLoop", "westSpur", "east", "eastDead", "eastLoop", "eastLatch"];
      if (!zones.includes(d.p) || !isInt(d.tw, 0, 2) || !isInt(d.sw, 0, 1) || !isInt(d.te, 0, 2) || !isInt(d.se, 0, 1) || !isInt(d.u, 0, 1) || !isInt(d.rt, 0, 1)) return s;
      if (d.rt === 1 && (d.u !== 1 || d.p !== "west")) return s;
      s.player = d.p; s.cart = d.p; s.ttW = d.tw; s.swW = d.sw; s.ttE = d.te; s.swE = d.se;
      s.eastUnlocked = d.u === 1; s.returned = d.rt === 1;
      return s;
    }
    if (!["start", "station", "fake"].includes(d.c) || !isInt(d.t, 0, 2) || !isInt(d.a1, 0, 1) || !isInt(d.a2, 0, 1) || !isInt(d.b1, 0, 1) || !isInt(d.c1, 0, 1) || !isInt(d.br, 0, 3) || !isInt(d.fh, 0, 999)) return s;
    s.cart = d.c; s.tt = d.t; s.swA1 = d.a1; s.swA2 = d.a2; s.swB1 = d.b1; s.swC1 = d.c1; s.bridge = d.br; s.fakeHits = d.fh;
    return s;
  }

  /* --------------------------------------------------------------------------
     SVG 輸出（供審查與除錯直接用眼睛看盤面圖）
     -------------------------------------------------------------------------- */
  function toSvg(state) {
    const g = ROOM_GRAPHS[state.room];
    const def = ROOM_DEFS[state.room];
    const ns = getSet(state.setIndex);
    const lit = litSegments(state);
    const litSet = new Set(lit.segments);
    const colorMap = { ivory: "#e8e3d0", amber: "#e8a84a", silver: "#7fb3e8", slate: "#7d8594", scenic: "#6be0a6" };

    const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const lines = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${g.width}" height="${g.height}" viewBox="0 0 ${g.width} ${g.height}" font-family="sans-serif">`,
      `<rect width="${g.width}" height="${g.height}" fill="#141826"/>`,
      `<rect x="0" y="${TRACK_Y_MIN}" width="${g.width}" height="${TRACK_Y_MAX - TRACK_Y_MIN}" fill="#1a2033" opacity="0.55"/>`,
      `<text x="20" y="34" fill="#ffe7a0" font-size="20" font-weight="bold">第 ${def.id} 房：${esc(def.name)}（${esc(def.stage)}）｜${esc(ns.label)}｜寬 ${g.width}×${g.height}｜亮線：${esc(lit.reason)}</text>`,
      `<text x="20" y="60" fill="#9fb0d0" font-size="13">${esc(def.summary)}</text>`
    ];

    /* 平台 */
    for (const p of g.platforms) {
      lines.push(`<rect x="${p.x1}" y="${p.y - 6}" width="${p.x2 - p.x1}" height="10" rx="4" fill="#3a4563" stroke="#64749c" stroke-width="1"/>`);
      lines.push(`<text x="${p.x1 + 8}" y="${p.y + 18}" fill="#8b9cc0" font-size="11">平台 F${p.floor} (y=${p.y})</text>`);
    }

    /* 軌道段（先畫底軌，再畫亮線） */
    for (const e of g.edges) {
      const a = g.nodes[e.from], b = g.nodes[e.to];
      const baseColor = e.trackColor ? colorMap[e.trackColor] : (e.color ? colorMap[e.color] : "#536285");
      const dash = e.overpass ? ' stroke-dasharray="10 6"' : (e.returnLock ? ' stroke-dasharray="6 4"' : "");
      lines.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${baseColor}" stroke-width="6" stroke-linecap="round"${dash} opacity="0.8"/>`);
      if (litSet.has(e.id)) {
        lines.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#ffe066" stroke-width="3.5" stroke-linecap="round"/>`);
      }
      if (e.isLoop) {
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        lines.push(`<circle cx="${mx + 22}" cy="${my}" r="18" fill="none" stroke="#a78bfa" stroke-width="3" stroke-dasharray="5 3"/>`);
      }
    }

    /* 節點 */
    for (const n of Object.values(g.nodes)) {
      if (n.kind === "station") {
        const fill = n.fake ? "#5a2230" : (n.isScenic ? "#1f5a44" : (n.subtype === "latch" ? "#5a4618" : "#223b5a"));
        const stroke = n.fake ? "#ff6b81" : (n.trackColor ? colorMap[n.trackColor] : "#7fc4ff");
        lines.push(`<rect x="${n.x - 56}" y="${n.y - 22}" width="112" height="44" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>`);
        lines.push(`<text x="${n.x}" y="${n.y - 3}" fill="#fff" font-size="12" text-anchor="middle" font-weight="bold">${esc(n.label)}</text>`);
        let sub = "";
        if (n.badgeLabel) sub = `${n.badgeLabel}｜${n.trackLabel}`;
        else if (n.city && ns.cities[n.city]) sub = `${ns.cities[n.city]} 號`;
        else if (n.isNew) sub = `新號 ${ns.newWhiteTower}`;
        else if (n.isOld) sub = `舊號 ${ns.oldWhiteTower}`;
        else if (n.isScenic) sub = `看新號 ${ns.newWhiteTower}`;
        if (sub) lines.push(`<text x="${n.x}" y="${n.y + 14}" fill="#d8e4ff" font-size="10" text-anchor="middle">${esc(sub)}</text>`);
      } else if (n.kind === "turntable") {
        lines.push(`<circle cx="${n.x}" cy="${n.y}" r="26" fill="#2c3554" stroke="#ffd166" stroke-width="3"/>`);
        lines.push(`<text x="${n.x}" y="${n.y + 4}" fill="#ffe7a0" font-size="11" text-anchor="middle" font-weight="bold">轉盤</text>`);
        lines.push(`<text x="${n.x}" y="${n.y + 40}" fill="#cbd5e1" font-size="11" text-anchor="middle">${esc(n.label)}</text>`);
      } else if (n.kind === "switch") {
        const mechObj = def.mechanisms.find(m => m.node === n.id);
        const fTag = mechObj ? ` (F${mechObj.floor})` : "";
        lines.push(`<polygon points="${n.x},${n.y - 18} ${n.x + 20},${n.y} ${n.x},${n.y + 18} ${n.x - 20},${n.y}" fill="#2b4560" stroke="#4cc9f0" stroke-width="2.5"/>`);
        lines.push(`<text x="${n.x}" y="${n.y + 4}" fill="#e0f7ff" font-size="10" text-anchor="middle">${esc(n.mech)}</text>`);
        lines.push(`<text x="${n.x}" y="${n.y - 24}" fill="#9fd8ff" font-size="10" text-anchor="middle">${esc(n.label + fTag)}</text>`);
      } else if (n.kind === "dock" || n.kind === "hub") {
        lines.push(`<rect x="${n.x - 36}" y="${n.y - 16}" width="72" height="32" rx="6" fill="#3a3358" stroke="#c8b6ff" stroke-width="2"/>`);
        lines.push(`<text x="${n.x}" y="${n.y + 4}" fill="#f3e8ff" font-size="11" text-anchor="middle">${esc(n.label)}</text>`);
      } else {
        lines.push(`<circle cx="${n.x}" cy="${n.y}" r="10" fill="#22c55e" stroke="#dcfce7" stroke-width="2"/>`);
        lines.push(`<text x="${n.x}" y="${n.y - 16}" fill="#bbf7d0" font-size="11" text-anchor="middle">${esc(n.label)}</text>`);
      }
    }

    /* 機關位置小標記 */
    for (const m of def.mechanisms) {
      if (["lever", "bell"].includes(m.type)) {
        const y = m.type === "lever" ? 86 : 104;
        lines.push(`<text x="${m.x}" y="${y}" fill="#fda4af" font-size="10" text-anchor="middle">${esc(m.type === "lever" ? "拉桿" : "回鈴")} F${m.floor}</text>`);
      }
    }

    lines.push(`</svg>`);
    return lines.join("\n");
  }

  function formatBoard(state) {
    const def = ROOM_DEFS[state.room];
    const lit = litSegments(state);
    const ns = getSet(state.setIndex);
    return `[${def.id} ${def.name} | ${ns.label} | ${def.destinationCount}站/${def.operableCount}機關 | 亮線:${lit.reason}]\n  節點路徑: ${lit.nodes.join(" -> ")}`;
  }

  const PuzzleRails = {
    VERSION, MS_PER_CELL, MAX_TRIP_MS, ROOM_WIDTH_MAX, ROOM_HEIGHT,
    TRACK_Y_MIN, TRACK_Y_MAX, MIN_STATION_DIST, MIN_MECH_DIST,
    WALK_SPEED_PX, ACTION_SEC, FLOOR_CHANGE_SEC, MIN_RECALL_SEC,
    ROOM_IDS, NUMBER_SETS, CITY_META, ROOM_GRAPHS, ROOM_DEFS,
    R4_CITY_ORDER, R4_ORDERS, R8_ORDERS, ROOM_NAMES_2,
    start, actions, apply, run, solved, save, load,
    rosterView, litSegments, actionCostSec, checkSign,
    verifyStationClues, traceCells, toSvg, formatBoard
  };

  if (typeof module === "object" && module && module.exports) module.exports = PuzzleRails;
  root.PuzzleRails = PuzzleRails;
})(typeof globalThis !== "undefined" ? globalThis : this);
