"use strict";
/* 地圖室純邏輯模組（礦車、道岔、轉盤）：無 Phaser、無 DOM、無套件、無建置。
   網頁端載入時掛於 globalThis.PuzzleRails；Node 測試可直接 require('./puzzle-rails.js')。
   涵蓋設計稿第 3 節的 2、3、4、5、7、8 房。 */
(function (root) {
  "use strict";

  const VERSION = 1;
  const MS_PER_CELL = 150;
  const MAX_TRIP_MS = 2500;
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
        "金沙港": 61,
        "白塔堡": 73,
        "金獅灣": 79,
        "銀月莊": 83,
        "銀星村": 89,
        "黑岩鎮": 97
      }),
      oldWhiteTower: 17,
      newWhiteTower: 29,
      subCodes: Object.freeze({ "藏書閣": 1, "廚房": 2, "馬廄": 3, "鐘樓": 4, "藥房": 5 })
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
        "金沙港": 67,
        "白塔堡": 71,
        "金獅灣": 81,
        "銀月莊": 86,
        "銀星村": 92,
        "黑岩鎮": 98
      }),
      oldWhiteTower: 23,
      newWhiteTower: 48,
      subCodes: Object.freeze({ "藏書閣": 2, "廚房": 3, "馬廄": 4, "鐘樓": 1, "藥房": 5 })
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
        "金沙港": 19,
        "白塔堡": 74,
        "金獅灣": 82,
        "銀月莊": 88,
        "銀星村": 95,
        "黑岩鎮": 99
      }),
      oldWhiteTower: 31,
      newWhiteTower: 57,
      subCodes: Object.freeze({ "藏書閣": 3, "廚房": 1, "馬廄": 2, "鐘樓": 4, "藥房": 5 })
    })
  ]);

  /* 城市徽章與軌道顏色（第 8 房冒牌站三線索一致性驗證基準） */
  const CITY_META = Object.freeze({
    "白塔城": Object.freeze({ region: "王都", fullName: "白塔城．王都", badge: "tower", badgeLabel: "白塔徽", trackColor: "ivory", trackLabel: "象牙白軌" }),
    "金獅港": Object.freeze({ region: "南境", fullName: "金獅港．南境", badge: "lion", badgeLabel: "金獅徽", trackColor: "amber", trackLabel: "琥珀金軌" }),
    "銀月村": Object.freeze({ region: "北嶺", fullName: "銀月村．北嶺", badge: "moon", badgeLabel: "銀月徽", trackColor: "silver", trackLabel: "銀藍軌" }),
    "黑鴉鎮": Object.freeze({ region: "灰谷", fullName: "黑鴉鎮．灰谷", badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌" })
  });

  const ROOM_NAMES_4 = Object.freeze(["藏書閣", "廚房", "馬廄", "鐘樓"]);
  const ROOM_NAMES_5 = Object.freeze(["藏書閣", "廚房", "馬廄", "鐘樓", "藥房"]);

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
     各房定義（盤面座標、機關位置、站位可達性、目標）
     -------------------------------------------------------------------------- */
  const R2_ORDERS = Object.freeze({ city: "白塔城" });
  const R3_ORDERS = Object.freeze({ city: "金獅港" });
  const R4_ORDERS = Object.freeze([
    Object.freeze({ city: "白塔城", room: "鐘樓" }),
    Object.freeze({ city: "銀月村", room: "藏書閣" })
  ]);
  const R5_ORDERS = Object.freeze({ city: "白塔城" });
  const R8_ORDERS = Object.freeze([
    Object.freeze({ city: "白塔城", region: "王都" }),
    Object.freeze({ city: "金獅港", region: "南境" }),
    Object.freeze({ city: "銀月村", region: "北嶺" })
  ]);

  /* 第 4 房：6 座城（含相似名干擾：白樺城、金沙港），每城 4 間房 */
  const R4_CITY_ORDER = Object.freeze(["金獅港", "黑鴉鎮", "白樺城", "白塔城", "銀月村", "金沙港"]);

  /* 第 5 房：6 向轉盤 × 2 支線 = 12 個貨運站（含廢棄舊站與相似名干擾） */
  const R5_FREIGHT_CITIES = Object.freeze([
    "舊白塔", "白樺城",
    "黑鴉鎮", "金沙港",
    "白塔堡", "白塔城",
    "銀月村", "銀星村",
    "銀月莊", "金獅港",
    "金獅灣", "黑岩鎮"
  ]);
  const R5_FREIGHT_LABELS = Object.freeze([
    "廢棄舊站", "白樺城",
    "黑鴉鎮", "金沙港",
    "白塔堡", "白塔城（新）",
    "銀月村", "銀星村",
    "銀月莊", "金獅港",
    "金獅灣", "黑岩鎮"
  ]);

  /* 第 8 房：每翼 4 站；真目標城只出現在所屬翼，其餘翼只有假站與他城干擾站 */
  const R8_STATIONS = Object.freeze({
    /* Wing 1: 王都翼（目標 白塔城．王都 在 sw1=1, sw2=1） */
    1: Object.freeze({
      "00": Object.freeze({ id: "w1-00", city: "白塔堡", fake: true, fakeKind: "same-tail", signParts: Object.freeze(["分館", "白塔堡", "王都"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "分館．白塔堡．王都" }),
      "01": Object.freeze({ id: "w1-01", city: "黑鴉鎮", fake: true, fakeKind: "wrong-owner", signParts: Object.freeze(["白塔城", "王都", "黑鴉鎮"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "白塔城．王都．黑鴉鎮" }),
      "10": Object.freeze({ id: "w1-10", city: "黑鴉鎮", fake: false, fakeKind: null, signParts: Object.freeze(["黑鴉鎮", "灰谷"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "黑鴉鎮．灰谷" }),
      "11": Object.freeze({ id: "w1-11", city: "白塔城", fake: false, fakeKind: null, signParts: Object.freeze(["分館", "白塔城", "王都"]), badge: "tower", badgeLabel: "白塔徽", trackColor: "ivory", trackLabel: "象牙白軌", label: "分館．白塔城．王都" })
    }),
    /* Wing 2: 南境翼（目標 金獅港．南境 在 sw1=0, sw2=1） */
    2: Object.freeze({
      "00": Object.freeze({ id: "w2-00", city: "金獅灣", fake: true, fakeKind: "same-tail", signParts: Object.freeze(["分館", "金獅灣", "南境"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "分館．金獅灣．南境" }),
      "01": Object.freeze({ id: "w2-01", city: "金獅港", fake: false, fakeKind: null, signParts: Object.freeze(["驛站", "金獅港", "南境"]), badge: "lion", badgeLabel: "金獅徽", trackColor: "amber", trackLabel: "琥珀金軌", label: "驛站．金獅港．南境" }),
      "10": Object.freeze({ id: "w2-10", city: "黑鴉鎮", fake: true, fakeKind: "wrong-owner", signParts: Object.freeze(["金獅港", "南境", "黑鴉鎮"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "金獅港．南境．黑鴉鎮" }),
      "11": Object.freeze({ id: "w2-11", city: "黑鴉鎮", fake: false, fakeKind: null, signParts: Object.freeze(["驛站", "黑鴉鎮", "灰谷"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "驛站．黑鴉鎮．灰谷" })
    }),
    /* Wing 3: 北嶺翼（目標 銀月村．北嶺 在 sw1=1, sw2=0） */
    3: Object.freeze({
      "00": Object.freeze({ id: "w3-00", city: "黑鴉鎮", fake: true, fakeKind: "wrong-owner", signParts: Object.freeze(["銀月村", "北嶺", "黑鴉鎮"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "銀月村．北嶺．黑鴉鎮" }),
      "01": Object.freeze({ id: "w3-01", city: "銀月莊", fake: true, fakeKind: "same-tail", signParts: Object.freeze(["公告處", "銀月莊", "北嶺"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "公告處．銀月莊．北嶺" }),
      "10": Object.freeze({ id: "w3-10", city: "銀月村", fake: false, fakeKind: null, signParts: Object.freeze(["公告處", "銀月村", "北嶺"]), badge: "moon", badgeLabel: "銀月徽", trackColor: "silver", trackLabel: "銀藍軌", label: "公告處．銀月村．北嶺" }),
      "11": Object.freeze({ id: "w3-11", city: "銀星村", fake: true, fakeKind: "same-tail", signParts: Object.freeze(["分館", "銀星村", "北嶺"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "分館．銀星村．北嶺" })
    }),
    /* Wing 4: 灰谷冒牌翼（全是假站，混入同尾與偷換尾端） */
    4: Object.freeze({
      "00": Object.freeze({ id: "w4-00", city: "白塔堡", fake: true, fakeKind: "same-tail", signParts: Object.freeze(["驛站", "白塔堡", "王都"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "驛站．白塔堡．王都" }),
      "01": Object.freeze({ id: "w4-01", city: "金獅灣", fake: true, fakeKind: "same-tail", signParts: Object.freeze(["公告處", "金獅灣", "南境"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "公告處．金獅灣．南境" }),
      "10": Object.freeze({ id: "w4-10", city: "黑鴉鎮", fake: true, fakeKind: "wrong-owner", signParts: Object.freeze(["白塔城", "王都", "黑鴉鎮"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "白塔城．王都．黑鴉鎮" }),
      "11": Object.freeze({ id: "w4-11", city: "黑鴉鎮", fake: true, fakeKind: "wrong-owner", signParts: Object.freeze(["銀月村", "北嶺", "黑鴉鎮"]), badge: "crow", badgeLabel: "黑鴉徽", trackColor: "slate", trackLabel: "鉛灰軌", label: "銀月村．北嶺．黑鴉鎮" })
    })
  });

  const ROOM_DEFS = Object.freeze({
    2: Object.freeze({
      id: 2,
      name: "名冊閣",
      stage: "學",
      summary: "三個純號碼站牌與兩個道岔；查名冊把貨送到白塔城。",
      minSteps: 2,
      maxRandomRate: 1,
      board: { width: 7, height: 5 },
      mechanisms: [
        { id: "s1", type: "switch", x: 2, y: 2, reach: ["main"] },
        { id: "s2", type: "switch", x: 4, y: 3, reach: ["main"] },
        { id: "launch", type: "lever", x: 1, y: 2, reach: ["main"] },
        { id: "recall", type: "bell", x: 1, y: 2, reach: ["main", "sA", "sB", "sC"] }
      ],
      playerZones: ["main"],
      goal: { type: "deliver", city: R2_ORDERS.city, station: "sB" }
    }),
    3: Object.freeze({
      id: 3,
      name: "轉盤間",
      stage: "學",
      summary: "一座四向轉盤接四個號碼站；按轉盤 90 度對準金獅港。",
      minSteps: 2,
      maxRandomRate: 1,
      board: { width: 7, height: 7 },
      mechanisms: [
        { id: "tt", type: "turntable", x: 3, y: 3, reach: ["main"] },
        { id: "launch", type: "lever", x: 2, y: 4, reach: ["main"] },
        { id: "recall", type: "bell", x: 2, y: 4, reach: ["main", "sN", "sE", "sS", "sW"] }
      ],
      playerZones: ["main"],
      goal: { type: "deliver", city: R3_ORDERS.city, station: "sS" }
    }),
    4: Object.freeze({
      id: 4,
      name: "兩段路",
      stage: "難",
      summary: "先轉盤選城進中轉站，再用兩個道岔選房間；依序完成兩張委託。",
      minSteps: 5,
      maxRandomRate: 0.15,
      board: { width: 9, height: 7 },
      mechanisms: [
        { id: "ttCity", type: "turntable", x: 2, y: 3, reach: ["start"] },
        { id: "launch1", type: "lever", x: 1, y: 3, reach: ["start"] },
        { id: "swR1", type: "switch", x: 5, y: 3, reach: ["hub"] },
        { id: "swR2", type: "switch", x: 6, y: 4, reach: ["hub"] },
        { id: "launch2", type: "lever", x: 4, y: 3, reach: ["hub"] },
        { id: "recall", type: "bell", x: 4, y: 3, reach: ["hub", "room"] }
      ],
      playerZones: ["start", "hub", "room"],
      goal: { type: "deliver_orders", orders: R4_ORDERS }
    }),
    5: Object.freeze({
      id: 5,
      name: "換號",
      stage: "難",
      summary: "名冊舊頁是舊號碼；先切觀光短程搭車看新漆號碼更新名冊，再切貨運線送到新號與金獅港。",
      minSteps: 5,
      maxRandomRate: 0.15,
      board: { width: 9, height: 7 },
      mechanisms: [
        { id: "swMode", type: "switch", x: 2, y: 3, reach: ["main"] },
        { id: "tt", type: "turntable", x: 4, y: 3, reach: ["main"] },
        { id: "swTrack", type: "switch", x: 6, y: 3, reach: ["main"] },
        { id: "launch", type: "lever", x: 1, y: 3, reach: ["main"] },
        { id: "recall", type: "bell", x: 1, y: 3, reach: ["main", "obs", "station"] }
      ],
      playerZones: ["main"],
      goal: { type: "update_and_deliver", city: R5_ORDERS.city, deliveries: 2 }
    }),
    7: Object.freeze({
      id: 7,
      name: "自己上車",
      stage: "混",
      summary: "西岸設轉盤與兩道岔搭車越過深谷；到東岸開鎖站解開回程鎖，再開車回西岸。",
      minSteps: 8,
      maxRandomRate: 0.05,
      board: { width: 12, height: 7 },
      mechanisms: [
        { id: "ttW", type: "turntable", x: 2, y: 3, reach: ["west"] },
        { id: "swW1", type: "switch", x: 3, y: 3, reach: ["west"] },
        { id: "swW2", type: "switch", x: 4, y: 3, reach: ["west"] },
        { id: "launchW", type: "lever", x: 1, y: 3, reach: ["west"] },
        { id: "recall", type: "bell", x: 1, y: 3, reach: ["westDead", "westLoop", "eastDead", "eastLoop"] },
        { id: "ttE", type: "turntable", x: 9, y: 3, reach: ["east"] },
        { id: "swE1", type: "switch", x: 8, y: 3, reach: ["east"] },
        { id: "swE2", type: "switch", x: 7, y: 3, reach: ["east"] },
        { id: "launchE", type: "lever", x: 10, y: 3, reach: ["east"] },
        { id: "latchE", type: "latch", x: 9, y: 5, reach: ["eastLatch"] },
        { id: "returnDockE", type: "bell", x: 9, y: 5, reach: ["eastLatch"] }
      ],
      playerZones: ["west", "westDead", "westLoop", "east", "eastDead", "eastLoop", "eastLatch"],
      goal: { type: "cross_unlock_return" }
    }),
    8: Object.freeze({
      id: 8,
      name: "補橋總站",
      stage: "混",
      summary: "六向轉盤加兩段道岔，核對徽章、軌色與完整招牌避開冒牌站，連送三趟石料補好斷橋。",
      minSteps: 8,
      maxRandomRate: 0.05,
      board: { width: 10, height: 7 },
      mechanisms: [
        { id: "tt", type: "turntable", x: 2, y: 3, reach: ["main"] },
        { id: "sw1", type: "switch", x: 4, y: 3, reach: ["main"] },
        { id: "sw2", type: "switch", x: 6, y: 3, reach: ["main"] },
        { id: "launch", type: "lever", x: 1, y: 3, reach: ["main"] },
        { id: "recall", type: "bell", x: 1, y: 3, reach: ["main", "station", "fake", "loop", "dead"] }
      ],
      playerZones: ["main"],
      goal: { type: "repair_bridge", needed: 3, orders: R8_ORDERS }
    })
  });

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
      return Object.assign(base, {
        player: "main",
        cart: "start",
        s1: 0,
        s2: 0,
        delivered: false
      });
    }
    if (id === 3) {
      return Object.assign(base, {
        player: "main",
        cart: "start",
        tt: 0,
        delivered: false
      });
    }
    if (id === 4) {
      return Object.assign(base, {
        player: "start",
        cart: "start",
        ttCity: 0,
        swR1: 0,
        swR2: 0,
        atCity: null,
        atRoom: null,
        orderIdx: 0
      });
    }
    if (id === 5) {
      return Object.assign(base, {
        player: "main",
        cart: "start",
        swMode: 0,      // 0=觀光短程(看新漆號), 1=正式貨運
        tt: 0,          // 0..5
        swTrack: 0,     // 0=支線甲, 1=支線乙
        seenNewNo: false,
        step: 0         // 0=待送白塔城(新號), 1=待送金獅港, 2=完成
      });
    }
    if (id === 7) {
      return Object.assign(base, {
        player: "west", // west | westDead | westLoop | east | eastDead | eastLoop | eastLatch
        cart: "west",
        ttW: 0,         // 0=N斷軌, 1=E過谷主軌, 2=S環形迴轉軌(loop), 3=W檢修台
        swW1: 0,        // 0=斷口, 1=接通
        swW2: 0,        // 0=斷口, 1=接通
        ttE: 0,         // 0=N死路, 1=E開鎖站, 2=S環形迴轉軌(loop), 3=W回程橋
        swE1: 0,        // 0=往開鎖站, 1=往回程橋
        swE2: 0,        // 0=支軌甲, 1=主軌乙
        eastUnlocked: false,
        returned: false
      });
    }
    /* id === 8 */
    return Object.assign(base, {
      player: "main",
      cart: "start",
      tt: 0,            // 0=環形空軌(loop), 1=王都翼, 2=南境翼, 3=北嶺翼, 4=灰谷冒牌翼, 5=荒廢斷軌
      sw1: 0,
      sw2: 0,
      bridge: 0,        // 0..3
      fakeHits: 0
    });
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
     run(state)：模擬目前盤面下發車的完整逐格路徑（供之後動畫與邏輯判定共用）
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
          { x: 1, y: 2, dir: "E", cell: "start" },
          { x: 2, y: 2, dir: "E", cell: "s1" },
          { x: 3, y: 1, dir: "N", cell: "spurA" },
          { x: 4, y: 1, dir: "E", cell: "trackA" },
          { x: 5, y: 1, dir: "E", cell: "sA" }
        ]);
        return Object.assign(traced, {
          outcome: "wrong",
          stop: "sA",
          stationNo: String(ns.cities["白樺城"]),
          stationCity: "白樺城",
          events: ["wrong_station"],
          message: `停在 ${ns.cities["白樺城"]} 號（白樺城），這是相似名，不是白塔城。`
        });
      }
      if (state.s2 === 0) {
        const traced = traceCells([
          { x: 1, y: 2, dir: "E", cell: "start" },
          { x: 2, y: 2, dir: "E", cell: "s1" },
          { x: 3, y: 3, dir: "S", cell: "spurMid" },
          { x: 4, y: 3, dir: "E", cell: "s2" },
          { x: 5, y: 2, dir: "E", cell: "sC" }
        ]);
        return Object.assign(traced, {
          outcome: "wrong",
          stop: "sC",
          stationNo: String(ns.cities["黑鴉鎮"]),
          stationCity: "黑鴉鎮",
          events: ["wrong_station"],
          message: `停在 ${ns.cities["黑鴉鎮"]} 號（黑鴉鎮），委託要送去白塔城。`
        });
      }
      const traced = traceCells([
        { x: 1, y: 2, dir: "E", cell: "start" },
        { x: 2, y: 2, dir: "E", cell: "s1" },
        { x: 3, y: 3, dir: "S", cell: "spurMid" },
        { x: 4, y: 3, dir: "E", cell: "s2" },
        { x: 5, y: 4, dir: "S", cell: "spurB" },
        { x: 6, y: 4, dir: "E", cell: "sB" }
      ]);
      return Object.assign(traced, {
        outcome: "ok",
        stop: "sB",
        stationNo: String(ns.cities["白塔城"]),
        stationCity: "白塔城",
        events: ["delivered"],
        message: `送達 ${ns.cities["白塔城"]} 號（白塔城）！`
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
      const traced = traceCells([
        { x: 2, y: 4, dir: "E", cell: "start" },
        { x: 3, y: 3, dir: "N", cell: "tt" },
        ...pick.cells
      ]);
      const ok = pick.city === R3_ORDERS.city;
      return Object.assign(traced, {
        outcome: ok ? "ok" : "wrong",
        stop: pick.stop,
        stationNo: String(ns.cities[pick.city]),
        stationCity: pick.city,
        events: [ok ? "delivered" : "wrong_station"],
        message: ok ? `送達 ${ns.cities[pick.city]} 號（${pick.city}）！` : `停在 ${ns.cities[pick.city]} 號（${pick.city}），委託要送去金獅港。`
      });
    }

    if (id === 4) {
      const order = R4_ORDERS[Math.min(state.orderIdx, R4_ORDERS.length - 1)];
      if (state.cart === "start") {
        const city = R4_CITY_ORDER[state.ttCity % R4_CITY_ORDER.length];
        const traced = traceCells([
          { x: 1, y: 3, dir: "E", cell: "start" },
          { x: 2, y: 3, dir: "E", cell: "ttCity" },
          { x: 3, y: 3, dir: "E", cell: "bridgeCity" },
          { x: 4, y: 3, dir: "E", cell: "hub" }
        ]);
        return Object.assign(traced, {
          outcome: city === order.city ? "step" : "wrong_city_hub",
          stop: "hub",
          city,
          stationNo: String(ns.cities[city]),
          events: [city === order.city ? "city_ok" : "city_wrong"],
          message: city === order.city ? `抵達 ${ns.cities[city]} 號（${city}）中轉站，接著選房間。` : `抵達 ${ns.cities[city]} 號（${city}）中轉站，不是委託要的城。`
        });
      }
      if (state.cart === "hub") {
        const city = state.atCity || R4_CITY_ORDER[state.ttCity % R4_CITY_ORDER.length];
        const roomIdx = (state.swR1 ? 2 : 0) + (state.swR2 ? 1 : 0);
        const roomName = ROOM_NAMES_4[roomIdx];
        const cityNo = ns.cities[city];
        const code = ns.subCodes[roomName];
        const traced = traceCells([
          { x: 4, y: 3, dir: "E", cell: "hub" },
          { x: 5, y: 3, dir: "E", cell: "swR1" },
          { x: 6, y: 3 + (state.swR1 ? 1 : -1), dir: state.swR1 ? "S" : "N", cell: "swR2" },
          { x: 7, y: 2 + roomIdx, dir: "E", cell: "spurRoom" },
          { x: 8, y: 2 + roomIdx, dir: "E", cell: "room" }
        ]);
        const cityOk = city === order.city;
        const roomOk = roomName === order.room;
        if (cityOk && roomOk) {
          return Object.assign(traced, {
            outcome: "ok",
            stop: "room",
            city,
            room: roomName,
            stationNo: subSign(cityNo, code),
            events: ["order_delivered"],
            message: `送達 ${subSign(cityNo, code)}（${city}．${roomName}）！`
          });
        }
        return Object.assign(traced, {
          outcome: cityOk ? "wrong_room_same_city" : "wrong",
          stop: "room",
          city,
          room: roomName,
          stationNo: subSign(cityNo, code),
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
        /* 安全短程搭車：途中經過 new_sign，看到新漆號碼即更新名冊 */
        const traced = traceCells([
          { x: 1, y: 3, dir: "E", cell: "start" },
          { x: 2, y: 3, dir: "E", cell: "swMode" },
          { x: 2, y: 2, dir: "N", cell: "scenicCurve" },
          { x: 3, y: 1, dir: "E", cell: "new_sign" },
          { x: 4, y: 1, dir: "E", cell: "obs" }
        ]);
        return Object.assign(traced, {
          outcome: "observed",
          stop: "obs",
          seenNewNo: ns.newWhiteTower,
          stationNo: String(ns.newWhiteTower),
          events: ["roster_updated"],
          message: `短程搭車途中看到新漆站牌：白塔城改為 ${ns.newWhiteTower} 號！名冊已更新。`
        });
      }
      const idx = (state.tt % 6) * 2 + (state.swTrack ? 1 : 0);
      const key = R5_FREIGHT_CITIES[idx];
      const label = R5_FREIGHT_LABELS[idx];
      const stationNo = key === "舊白塔" ? ns.oldWhiteTower : key === "白塔城" ? ns.newWhiteTower : ns.cities[key];
      const traced = traceCells([
        { x: 1, y: 3, dir: "E", cell: "start" },
        { x: 2, y: 3, dir: "E", cell: "swMode" },
        { x: 3, y: 3, dir: "E", cell: "freightEntry" },
        { x: 4, y: 3, dir: "E", cell: "tt" },
        { x: 5, y: Math.min(6, Math.max(0, 1 + state.tt)), dir: "E", cell: "wing" },
        { x: 6, y: Math.min(6, Math.max(0, 1 + state.tt)), dir: "E", cell: "swTrack" },
        { x: 7, y: Math.min(6, Math.max(0, 1 + state.tt + (state.swTrack ? 0 : -1))), dir: "E", cell: "station" }
      ]);
      const targetCity = state.step === 0 ? "白塔城" : "金獅港";
      if (key === targetCity) {
        return Object.assign(traced, {
          outcome: "ok",
          stop: "station",
          stationCity: label,
          stationNo: String(stationNo),
          events: ["delivered"],
          message: `送達 ${stationNo} 號（${label}）！`
        });
      }
      if (key === "舊白塔") {
        return Object.assign(traced, {
          outcome: "wrong",
          stop: "station",
          stationCity: label,
          stationNo: String(stationNo),
          events: ["old_number_station"],
          message: `停在廢棄舊站 ${stationNo} 號！這是舊名冊的號碼，白塔城已經換新號了。`
        });
      }
      return Object.assign(traced, {
        outcome: "wrong",
        stop: "station",
        stationCity: label,
        stationNo: String(stationNo),
        events: ["wrong_station"],
        message: `停在 ${stationNo} 號（${label}），這一趟要送去 ${targetCity}。`
      });
    }

    if (id === 7) {
      if (state.player === "west") {
        if (state.ttW === 2) {
          const traced = traceCells([
            { x: 1, y: 3, dir: "E", cell: "west" },
            { x: 2, y: 3, dir: "E", cell: "ttW" },
            { x: 2, y: 4, dir: "S", cell: "wLoop1" },
            { x: 3, y: 4, dir: "E", cell: "wLoop2" },
            { x: 3, y: 3, dir: "N", cell: "wLoop3" },
            { x: 2, y: 3, dir: "W", cell: "ttW" },
            { x: 2, y: 4, dir: "S", cell: "wLoop1" }
          ]);
          return Object.assign(traced, {
            outcome: "loop",
            stop: "westLoop",
            playerTo: "westLoop",
            events: ["loop"],
            message: "西岸轉盤接進環形迴轉軌，礦車繞圈後自動停下。"
          });
        }
        if (state.ttW === 1 && state.swW1 === 1 && state.swW2 === 1) {
          const traced = traceCells([
            { x: 1, y: 3, dir: "E", cell: "west" },
            { x: 2, y: 3, dir: "E", cell: "ttW" },
            { x: 3, y: 3, dir: "E", cell: "swW1" },
            { x: 4, y: 3, dir: "E", cell: "swW2" },
            { x: 5, y: 3, dir: "E", cell: "chasmW" },
            { x: 6, y: 3, dir: "E", cell: "chasmE" },
            { x: 7, y: 3, dir: "E", cell: "swE2" },
            { x: 8, y: 3, dir: "E", cell: "swE1" },
            { x: 9, y: 3, dir: "E", cell: "ttE" },
            { x: 10, y: 3, dir: "E", cell: "east" }
          ]);
          return Object.assign(traced, {
            outcome: "crossed",
            stop: "east",
            playerTo: "east",
            events: ["crossed_to_east"],
            message: "坐車越過深谷，抵達東岸並自動下車！"
          });
        }
        const traced = traceCells([
          { x: 1, y: 3, dir: "E", cell: "west" },
          { x: 2, y: 3, dir: "E", cell: "ttW" },
          { x: 2, y: state.ttW === 0 ? 1 : 2, dir: state.ttW === 0 ? "N" : "W", cell: "westDead" }
        ]);
        return Object.assign(traced, {
          outcome: "blocked",
          stop: "westDead",
          playerTo: "westDead",
          events: ["dead_end"],
          message: "西岸軌道沒接通深谷，礦車停在西岸短軌，搖回車鈴退回。"
        });
      }
      if (state.player === "east") {
        if (state.ttE === 2) {
          const traced = traceCells([
            { x: 10, y: 3, dir: "W", cell: "east" },
            { x: 9, y: 3, dir: "W", cell: "ttE" },
            { x: 9, y: 4, dir: "S", cell: "eLoop1" },
            { x: 8, y: 4, dir: "W", cell: "eLoop2" },
            { x: 8, y: 3, dir: "N", cell: "eLoop3" },
            { x: 9, y: 3, dir: "E", cell: "ttE" },
            { x: 9, y: 4, dir: "S", cell: "eLoop1" }
          ]);
          return Object.assign(traced, {
            outcome: "loop",
            stop: "eastLoop",
            playerTo: "eastLoop",
            events: ["loop"],
            message: "東岸轉盤接進環形迴轉軌，礦車繞圈後自動停下。"
          });
        }
        if (state.ttE === 1 && state.swE1 === 0 && state.swE2 === 1) {
          const traced = traceCells([
            { x: 10, y: 3, dir: "W", cell: "east" },
            { x: 9, y: 3, dir: "W", cell: "ttE" },
            { x: 9, y: 4, dir: "S", cell: "eLatchSpur" },
            { x: 9, y: 5, dir: "S", cell: "eastLatch" }
          ]);
          return Object.assign(traced, {
            outcome: "reach_latch",
            stop: "eastLatch",
            playerTo: "eastLatch",
            events: ["arrived_latch"],
            message: "抵達東岸回程鎖台，拉下鎖栓即可開啟回程。"
          });
        }
        if (state.ttE === 3 && state.swE1 === 1 && state.swE2 === 0 && state.eastUnlocked) {
          const traced = traceCells([
            { x: 10, y: 3, dir: "W", cell: "east" },
            { x: 9, y: 3, dir: "W", cell: "ttE" },
            { x: 8, y: 3, dir: "W", cell: "swE1" },
            { x: 7, y: 3, dir: "W", cell: "swE2" },
            { x: 6, y: 3, dir: "W", cell: "chasmE" },
            { x: 5, y: 3, dir: "W", cell: "chasmW" },
            { x: 4, y: 3, dir: "W", cell: "swW2" },
            { x: 3, y: 3, dir: "W", cell: "swW1" },
            { x: 2, y: 3, dir: "W", cell: "ttW" },
            { x: 1, y: 3, dir: "W", cell: "west" }
          ]);
          return Object.assign(traced, {
            outcome: "returned",
            stop: "west",
            playerTo: "west",
            events: ["returned_west"],
            message: "成功從東岸開車返回西岸，雙向通車！"
          });
        }
        const traced = traceCells([
          { x: 10, y: 3, dir: "W", cell: "east" },
          { x: 9, y: 3, dir: "W", cell: "ttE" },
          { x: 9, y: 1, dir: "N", cell: "eastDead" }
        ]);
        return Object.assign(traced, {
          outcome: "blocked",
          stop: "eastDead",
          playerTo: "eastDead",
          events: ["dead_end"],
          message: state.ttE === 3 && state.swE1 === 1 && state.swE2 === 0 && !state.eastUnlocked
            ? "回程鎖還沒打開！先去東岸回程鎖台開鎖。"
            : "東岸軌道沒對準，礦車停在東岸短軌，搖回車鈴退回。"
        });
      }
      return { outcome: "parked", stop: state.player, path: [], loop: false, durationMs: 0, events: [], message: "先操作回程鎖台或搖鈴退回月台。" };
    }

    /* id === 8 */
    if (state.cart !== "start") {
      return { outcome: "parked", stop: state.cart, path: [], loop: false, durationMs: 0, events: [], message: "車還停在站裡，先搖回車鈴退回。" };
    }
    if (state.tt === 0) {
      const traced = traceCells([
        { x: 1, y: 3, dir: "E", cell: "start" },
        { x: 2, y: 3, dir: "E", cell: "tt" },
        { x: 2, y: 1, dir: "N", cell: "loopN" },
        { x: 3, y: 1, dir: "E", cell: "loopE" },
        { x: 3, y: 2, dir: "S", cell: "loopS" },
        { x: 2, y: 2, dir: "W", cell: "loopW" },
        { x: 2, y: 3, dir: "S", cell: "tt" },
        { x: 2, y: 1, dir: "N", cell: "loopN" }
      ]);
      return Object.assign(traced, {
        outcome: "loop",
        stop: "loop",
        events: ["loop"],
        message: "轉盤接上環形空軌，石料車繞圈後自動停下。"
      });
    }
    if (state.tt === 5) {
      const traced = traceCells([
        { x: 1, y: 3, dir: "E", cell: "start" },
        { x: 2, y: 3, dir: "E", cell: "tt" },
        { x: 2, y: 5, dir: "S", cell: "dead" }
      ]);
      return Object.assign(traced, {
        outcome: "blocked",
        stop: "dead",
        events: ["dead_end"],
        message: "這條是荒廢斷軌，搖回車鈴退回發車台。"
      });
    }
    const order = R8_ORDERS[Math.min(state.bridge, R8_ORDERS.length - 1)];
    const swKey = `${state.sw1 ? 1 : 0}${state.sw2 ? 1 : 0}`;
    const station = R8_STATIONS[state.tt][swKey];
    const clues = verifyStationClues(station, order.city);
    const cityNo = ns.cities[station.city] || ns.cities[order.city];
    const traced = traceCells([
      { x: 1, y: 3, dir: "E", cell: "start" },
      { x: 2, y: 3, dir: "E", cell: "tt" },
      { x: 3, y: Math.min(6, 1 + state.tt), dir: "E", cell: "wing" },
      { x: 4, y: Math.min(6, 1 + state.tt), dir: "E", cell: "sw1" },
      { x: 5, y: Math.min(6, 1 + state.tt), dir: "E", cell: "mid" },
      { x: 6, y: Math.min(6, 1 + state.tt), dir: "E", cell: "sw2" },
      { x: 7, y: Math.min(6, 1 + state.tt), dir: "E", cell: station.id }
    ]);
    if (station.fake) {
      return Object.assign(traced, {
        outcome: "fake",
        stop: station.id,
        station,
        stationNo: `${cityNo}-${swKey}`,
        clues,
        events: ["fake"],
        message: `冒牌站「${station.label}」！跳出小怪，打完可搖回車鈴退回。`
      });
    }
    if (clues.matchesTarget) {
      return Object.assign(traced, {
        outcome: "ok",
        stop: station.id,
        station,
        stationNo: `${cityNo}-${swKey}`,
        clues,
        events: ["bridge_segment"],
        message: `石料送達真站「${station.label}」，斷橋補上一段！`
      });
    }
    return Object.assign(traced, {
      outcome: "wrong",
      stop: station.id,
      station,
      stationNo: `${cityNo}-${swKey}`,
      clues,
      events: ["wrong_station"],
      message: `停在「${station.label}」，這不是這一趟要補橋的目標站。`
    });
  }

  /* --------------------------------------------------------------------------
     actions(state)：依目前玩家站位與狀態，列出打得到／有效的操作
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
      if (state.player === "hub") return ["flip:swR1", "flip:swR2", "launch2", "recall"];
      return ["recall"];
    }
    if (id === 5) {
      if (state.cart !== "start") return ["recall"];
      return ["flip:swMode", "turn:tt", "flip:swTrack", "launch"];
    }
    if (id === 7) {
      if (state.player === "west") return ["turn:ttW", "flip:swW1", "flip:swW2", "launchW"];
      if (state.player === "east") return ["turn:ttE", "flip:swE1", "flip:swE2", "launchE"];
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
      const cityCount = R4_CITY_ORDER.length;
      if (action === "turn:ttCity") { next.ttCity = (next.ttCity + 1) % cityCount; setEvt(["turn_city"]); }
      else if (action === "flip:swR1") { next.swR1 = next.swR1 ? 0 : 1; setEvt(["toggle_swR1"]); }
      else if (action === "flip:swR2") { next.swR2 = next.swR2 ? 0 : 1; setEvt(["toggle_swR2"]); }
      else if (action === "launch1") {
        const res = run(state);
        next.cart = "hub";
        next.player = "hub";
        next.atCity = res.city;
        next.atRoom = null;
        setEvt(res.events);
      } else if (action === "launch2") {
        const res = run(state);
        if (res.outcome === "ok") {
          next.orderIdx = Math.min(R4_ORDERS.length, next.orderIdx + 1);
          next.cart = "start";
          next.player = "start";
          next.atCity = null;
          next.atRoom = null;
          setEvt(res.events, "order_delivered");
        } else {
          next.cart = "room";
          next.player = "room";
          next.atRoom = res.room;
          setEvt(res.events);
        }
      } else if (action === "recall") {
        if (next.player === "room") {
          next.cart = "hub";
          next.player = "hub";
          next.atRoom = null;
          setEvt(["recall_to_hub"]);
        } else {
          next.cart = "start";
          next.player = "start";
          next.atCity = null;
          next.atRoom = null;
          setEvt(["recall_to_start"]);
        }
      }
      return next;
    }

    if (id === 5) {
      if (action === "flip:swMode") { next.swMode = next.swMode ? 0 : 1; setEvt(["toggle_mode"]); }
      else if (action === "turn:tt") { next.tt = (next.tt + 1) % 6; setEvt(["turn_tt"]); }
      else if (action === "flip:swTrack") { next.swTrack = next.swTrack ? 0 : 1; setEvt(["toggle_track"]); }
      else if (action === "recall") { next.cart = "start"; setEvt(["recall"]); }
      else if (action === "launch") {
        const res = run(state);
        next.cart = res.stop;
        if (res.outcome === "observed") {
          next.seenNewNo = true;
          setEvt(res.events, "roster_updated");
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
      else if (action === "flip:swW1") { next.swW1 = next.swW1 ? 0 : 1; setEvt(["toggle_swW1"]); }
      else if (action === "flip:swW2") { next.swW2 = next.swW2 ? 0 : 1; setEvt(["toggle_swW2"]); }
      else if (action === "launchW") {
        const res = run(state);
        if (res.outcome === "loop") next.loopCount += 1;
        next.player = res.playerTo || next.player;
        next.cart = next.player;
        setEvt(res.events);
      } else if (action === "turn:ttE") { next.ttE = (next.ttE + 1) % 4; setEvt(["turn_ttE"]); }
      else if (action === "flip:swE1") { next.swE1 = next.swE1 ? 0 : 1; setEvt(["toggle_swE1"]); }
      else if (action === "flip:swE2") { next.swE2 = next.swE2 ? 0 : 1; setEvt(["toggle_swE2"]); }
      else if (action === "launchE") {
        const res = run(state);
        if (res.outcome === "loop") next.loopCount += 1;
        next.player = res.playerTo || next.player;
        next.cart = next.player;
        if (res.outcome === "returned") next.returned = true;
        setEvt(res.events);
      } else if (action === "pull:latchE") {
        next.eastUnlocked = true;
        setEvt(["east_unlocked"]);
      } else if (action === "returnDockE") {
        next.player = "east";
        next.cart = "east";
        setEvt(["return_dock_east"]);
      } else if (action === "recall") {
        if (next.player === "westDead" || next.player === "westLoop") {
          next.player = "west";
          next.cart = "west";
          setEvt(["recall_west"]);
        } else {
          next.player = "east";
          next.cart = "east";
          setEvt(["recall_east"]);
        }
      }
      return next;
    }

    /* id === 8 */
    if (action === "turn:tt") { next.tt = (next.tt + 1) % 6; setEvt(["turn_tt"]); }
    else if (action === "flip:sw1") { next.sw1 = next.sw1 ? 0 : 1; setEvt(["toggle_sw1"]); }
    else if (action === "flip:sw2") { next.sw2 = next.sw2 ? 0 : 1; setEvt(["toggle_sw2"]); }
    else if (action === "recall") { next.cart = "start"; setEvt(["recall"]); }
    else if (action === "launch") {
      const res = run(state);
      if (res.outcome === "loop") {
        next.cart = "loop";
        next.loopCount += 1;
        setEvt(["loop"]);
      } else if (res.outcome === "blocked") {
        next.cart = "dead";
        setEvt(["dead_end"]);
      } else if (res.outcome === "fake") {
        next.cart = "fake";
        next.fakeHits += 1;
        setEvt(["fake"]);
      } else if (res.outcome === "ok") {
        next.bridge = Math.min(3, next.bridge + 1);
        next.cart = "start";
        setEvt(["bridge_segment"]);
      } else {
        next.cart = "station";
        setEvt(["wrong_station"]);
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
      out.p = state.player; out.c = state.cart; out.tc = state.ttCity % R4_CITY_ORDER.length;
      out.a = state.swR1 ? 1 : 0; out.b = state.swR2 ? 1 : 0;
      out.ac = state.atCity || ""; out.ar = state.atRoom || ""; out.oi = state.orderIdx | 0;
    } else if (id === 5) {
      out.c = state.cart; out.m = state.swMode ? 1 : 0; out.t = state.tt % 6;
      out.k = state.swTrack ? 1 : 0; out.sn = state.seenNewNo ? 1 : 0; out.st = state.step | 0;
    } else if (id === 7) {
      out.p = state.player; out.tw = state.ttW % 4; out.w1 = state.swW1 ? 1 : 0; out.w2 = state.swW2 ? 1 : 0;
      out.te = state.ttE % 4; out.e1 = state.swE1 ? 1 : 0; out.e2 = state.swE2 ? 1 : 0;
      out.u = state.eastUnlocked ? 1 : 0; out.rt = state.returned ? 1 : 0;
    } else if (id === 8) {
      out.c = state.cart; out.t = state.tt % 6; out.a = state.sw1 ? 1 : 0;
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
      if (!["start", "hub", "room"].includes(d.p) || d.c !== d.p || !isInt(d.tc, 0, R4_CITY_ORDER.length - 1) || !isInt(d.a, 0, 1) || !isInt(d.b, 0, 1) || !isInt(d.oi, 0, R4_ORDERS.length)) return s;
      if (d.p !== "start" && !R4_CITY_ORDER.includes(d.ac)) return s;
      if (d.p === "room" && !ROOM_NAMES_4.includes(d.ar)) return s;
      s.player = d.p; s.cart = d.c; s.ttCity = d.tc; s.swR1 = d.a; s.swR2 = d.b;
      s.atCity = d.p === "start" ? null : d.ac;
      s.atRoom = d.p === "room" ? d.ar : null;
      s.orderIdx = d.oi;
      return s;
    }
    if (id === 5) {
      if (!["start", "obs", "station"].includes(d.c) || !isInt(d.m, 0, 1) || !isInt(d.t, 0, 5) || !isInt(d.k, 0, 1) || !isInt(d.sn, 0, 1) || !isInt(d.st, 0, 2)) return s;
      s.cart = d.c; s.swMode = d.m; s.tt = d.t; s.swTrack = d.k; s.seenNewNo = d.sn === 1; s.step = d.st;
      return s;
    }
    if (id === 7) {
      const zones = ["west", "westDead", "westLoop", "east", "eastDead", "eastLoop", "eastLatch"];
      if (!zones.includes(d.p) || !isInt(d.tw, 0, 3) || !isInt(d.w1, 0, 1) || !isInt(d.w2, 0, 1) || !isInt(d.te, 0, 3) || !isInt(d.e1, 0, 1) || !isInt(d.e2, 0, 1) || !isInt(d.u, 0, 1) || !isInt(d.rt, 0, 1)) return s;
      if (d.rt === 1 && (d.u !== 1 || d.p !== "west")) return s;
      s.player = d.p; s.cart = d.p; s.ttW = d.tw; s.swW1 = d.w1; s.swW2 = d.w2;
      s.ttE = d.te; s.swE1 = d.e1; s.swE2 = d.e2;
      s.eastUnlocked = d.u === 1; s.returned = d.rt === 1;
      return s;
    }
    /* id === 8 */
    if (!["start", "station", "fake", "loop", "dead"].includes(d.c) || !isInt(d.t, 0, 5) || !isInt(d.a, 0, 1) || !isInt(d.b, 0, 1) || !isInt(d.br, 0, 3) || !isInt(d.fh, 0, 999)) return s;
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
        `  發車站/拉桿1 ──[ttCity=${state.ttCity}:${R4_CITY_ORDER[state.ttCity]}]── 中轉站(${state.atCity || "—"})`,
        `                                        └──[swR1=${state.swR1}, swR2=${state.swR2}]──> ${ROOM_NAMES_4.map((r, i) => `${i}:${r}`).join(" / ")}`
      ].join("\n");
    }
    if (state.room === 5) {
      const wNo = state.seenNewNo ? `${ns.newWhiteTower}(新)` : `${ns.oldWhiteTower}(舊頁)`;
      return [
        `[5 換號 | ${ns.label} | 名冊白塔城:${wNo} | 進度:${state.step}/2 | 車:${state.cart}]`,
        `  起點 ──[swMode=${state.swMode}]──┬─(0)─[新漆站牌:${ns.newWhiteTower}]──> 觀光短程站(obs)`,
        `                            └─(1)─[tt=${state.tt}, swTrack=${state.swTrack}]──> 貨運12站`
      ].join("\n");
    }
    if (state.room === 7) {
      return [
        `[7 自己上車 | 人:${state.player} | 鎖:${state.eastUnlocked ? "開" : "關"} | 返西:${state.returned ? "完成" : "否"}]`,
        `  [西岸] ttW=${state.ttW} swW1=${state.swW1} swW2=${state.swW2} ═══深谷═══ swE2=${state.swE2} swE1=${state.swE1} ttE=${state.ttE} [東岸]`,
        `    └─(ttW=2) 環形迴轉軌                       └─(ttE=1,swE1=0,swE2=1) 回程鎖台`
      ].join("\n");
    }
    const ord = R8_ORDERS[Math.min(state.bridge, R8_ORDERS.length - 1)];
    return [
      `[8 補橋總站 | ${ns.label} | 斷橋:${state.bridge}/3 | 目標:${ord.city}．${ord.region} | 車:${state.cart}]`,
      `  起點 ──[tt=${state.tt}]──┬─(0) 環形空軌(loop)`,
      `                      ├─(1) 王都翼 ─[sw1=${state.sw1}, sw2=${state.sw2}]─> 真站/假站`,
      `                      ├─(2) 南境翼 ─[sw1=${state.sw1}, sw2=${state.sw2}]─> 真站/假站`,
      `                      ├─(3) 北嶺翼 ─[sw1=${state.sw1}, sw2=${state.sw2}]─> 真站/假站`,
      `                      ├─(4) 灰谷冒牌翼 ─[sw1=${state.sw1}, sw2=${state.sw2}]─> 全冒牌`,
      `                      └─(5) 荒廢斷軌(dead)`
    ].join("\n");
  }

  const PuzzleRails = {
    VERSION,
    MS_PER_CELL,
    MAX_TRIP_MS,
    ROOM_IDS,
    NUMBER_SETS,
    CITY_META,
    ROOM_DEFS,
    R4_CITY_ORDER,
    R4_ORDERS,
    R5_FREIGHT_CITIES,
    R5_FREIGHT_LABELS,
    R8_ORDERS,
    R8_STATIONS,
    ROOM_NAMES_4,
    ROOM_NAMES_5,
    start,
    actions,
    apply,
    run,
    solved,
    save,
    load,
    rosterView,
    checkSign,
    verifyStationClues,
    traceCells,
    formatBoard
  };

  if (typeof module === "object" && module && module.exports) module.exports = PuzzleRails;
  root.PuzzleRails = PuzzleRails;
})(typeof globalThis !== "undefined" ? globalThis : this);
