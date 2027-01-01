/* 地圖室各房的軌道圖、機關位置與名冊數字。規則在 puzzle-rails.js。 */
"use strict";
const PuzzleRailsRooms = ({  }) => {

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

  return { NUMBER_SETS, CITY_META, ROOM_GRAPHS, ROOM_DEFS, R4_ORDERS, R8_ORDERS, R4_CITY_ORDER, ROOM_NAMES_2 };
};
if (typeof module === "object" && module.exports) module.exports = PuzzleRailsRooms;
else globalThis.PuzzleRailsRooms = PuzzleRailsRooms;
