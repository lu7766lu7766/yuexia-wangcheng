/* 回信室各房的盤面資料（門、石頭、橋、閘、移台）。規則在 puzzle-gates.js。 */
"use strict";
const PuzzleGatesRooms = ({ GROUND_Y, GATE_ANIM_MS, BRIDGE_ANIM_MS, PLAT_ANIM_MS, CLASS_RUN_SPEEDS }) => {

  /* --------------------------------------------------------------------------
     六房資料定義（2, 3, 4, 5, 7, 8）
     所有站位、石頭、踏板、橋、閘門、移台與把手都有真實像素座標
     -------------------------------------------------------------------------- */
  const ROOMS = Object.freeze({
    /* 第 2 房：一開一關（學）
       踩著長高的月紋石上高台，越過石牆到右側凹室關門，石頭縮回露出出口 */
    2: Object.freeze({
      id: 2, name: "一開一關", tier: "learn",
      width: 1170, height: 540, groundY: GROUND_Y,
      summary: "開月門讓月紋石長高，踩上高台越牆，從右側關掉露出出口。",
      destinationCount: 2, operableCount: 2,
      requiredDoors: Object.freeze(["moon"]),
      requiredNesting: Object.freeze([]),
      initialOpenStack: Object.freeze([]),
      initialOpened: Object.freeze([]),
      initialClosed: Object.freeze([]),
      initialBridges: Object.freeze({}),
      initialGates: Object.freeze({}),
      initialPlats: Object.freeze({}),
      startZone: "left", exitZone: "exit",
      platforms: Object.freeze([
        { id: "gL", x1: 40, x2: 580, y: 470, floor: 0, kind: "ground" },
        { id: "wall", x1: 500, x2: 680, y: 290, floor: 2, kind: "wall" },
        { id: "gR", x1: 680, x2: 1130, y: 470, floor: 0, kind: "ground" }
      ]),
      zones: Object.freeze({
        left:   { id: "left",   x: 260, y: 470, floor: 0, label: "開門側", isStart: true },
        step1:  { id: "step1",  x: 360, y: 380, floor: 1, label: "月石一" },
        step2:  { id: "step2",  x: 450, y: 290, floor: 2, label: "月石二" },
        ledge:  { id: "ledge",  x: 590, y: 290, floor: 2, label: "石牆頂" },
        alcove: { id: "alcove", x: 780, y: 470, floor: 0, label: "關門凹室" },
        exit:   { id: "exit",   x: 1020, y: 470, floor: 0, label: "出口", isExit: true }
      }),
      edges: Object.freeze([
        { from: "left",   to: "step1",  kind: "jump", requiresOpen: ["moon"], bidir: true },
        { from: "step1",  to: "step2",  kind: "jump", requiresOpen: ["moon"], bidir: true },
        { from: "step2",  to: "ledge",  kind: "walk", requiresOpen: ["moon"], bidir: true },
        { from: "ledge",  to: "alcove", kind: "drop" },
        { from: "alcove", to: "exit",   kind: "walk", requiresClosed: ["moon"], bidir: true }
      ]),
      doors: Object.freeze({
        moon: {
          id: "moon", kind: "moon", label: "月門", emblem: "月", color: "#93c5fd",
          frameX: 260, frameY: 200,
          stones: [
            { id: "m1", x: 360, w: 66, closedY: 470, closedBottom: 470, openY: 380, openBottom: 470, role: "step" },
            { id: "m2", x: 450, w: 66, closedY: 470, closedBottom: 470, openY: 290, openBottom: 470, role: "step" },
            { id: "m3", x: 895, w: 58, closedY: 470, closedBottom: 470, openY: 270, openBottom: 470, role: "blocker", blocksWhenOpen: true }
          ],
          beamGroup: "both"
        }
      }),
      plates: Object.freeze({}),
      bridges: Object.freeze({}),
      gates: Object.freeze({}),
      movingPlatforms: Object.freeze({}),
      handles: Object.freeze([
        { id: "h_open_moon",  action: "open:moon",  kind: "open",  target: "moon", zone: "left",   x: 260, y: 430, floor: 0, anchorX: 260, anchorY: 200, label: "開月門" },
        { id: "h_close_moon", action: "close:moon", kind: "close", target: "moon", zone: "alcove", x: 780, y: 430, floor: 0, anchorX: 780, anchorY: 200, label: "關月門" }
      ])
    }),

    /* 第 3 房：忘了關（學）
       進房時月門已經開著；踩著撐滿的月紋石到上層關門，石頭縮回後下樓拉起閘門 */
    3: Object.freeze({
      id: 3, name: "忘了關", tier: "learn",
      width: 1170, height: 540, groundY: GROUND_Y,
      summary: "前人沒關月門讓石頭撐滿，上台關門縮石，再拉起右側閘門。",
      destinationCount: 2, operableCount: 3,
      requiredDoors: Object.freeze(["moon"]),
      requiredNesting: Object.freeze([]),
      initialOpenStack: Object.freeze(["moon"]),
      initialOpened: Object.freeze(["moon"]),
      initialClosed: Object.freeze([]),
      initialBridges: Object.freeze({}),
      initialGates: Object.freeze({ g1: false }),
      initialPlats: Object.freeze({}),
      startZone: "left", exitZone: "exit",
      platforms: Object.freeze([
        { id: "gMain", x1: 40, x2: 1130, y: 470, floor: 0, kind: "ground" },
        { id: "upper", x1: 520, x2: 720, y: 290, floor: 2, kind: "ledge" }
      ]),
      zones: Object.freeze({
        left:     { id: "left",     x: 190, y: 470, floor: 0, label: "入口（月門開）", isStart: true },
        step1:    { id: "step1",    x: 330, y: 380, floor: 1, label: "月石一" },
        step2:    { id: "step2",    x: 440, y: 290, floor: 2, label: "月石二" },
        upper:    { id: "upper",    x: 610, y: 290, floor: 2, label: "關門高台" },
        mid:      { id: "mid",      x: 610, y: 470, floor: 0, label: "中庭" },
        gateZone: { id: "gateZone", x: 830, y: 470, floor: 0, label: "閘門前" },
        exit:     { id: "exit",     x: 1060, y: 470, floor: 0, label: "出口", isExit: true }
      }),
      edges: Object.freeze([
        { from: "left",     to: "step1",    kind: "jump", requiresOpen: ["moon"], bidir: true },
        { from: "step1",    to: "step2",    kind: "jump", requiresOpen: ["moon"], bidir: true },
        { from: "step2",    to: "upper",    kind: "walk", requiresOpen: ["moon"], bidir: true },
        { from: "upper",    to: "mid",      kind: "drop" },
        { from: "left",     to: "mid",      kind: "walk", requiresClosed: ["moon"], bidir: true },
        { from: "mid",      to: "gateZone", kind: "walk", requiresClosed: ["moon"], bidir: true },
        { from: "gateZone", to: "exit",     kind: "walk", requiresGate: "g1", bidir: true }
      ]),
      doors: Object.freeze({
        moon: {
          id: "moon", kind: "moon", label: "月門", emblem: "月", color: "#93c5fd",
          frameX: 190, frameY: 200,
          stones: [
            { id: "m1", x: 330, w: 66, closedY: 470, closedBottom: 470, openY: 380, openBottom: 470, role: "step" },
            { id: "m2", x: 440, w: 66, closedY: 470, closedBottom: 470, openY: 290, openBottom: 470, role: "step" },
            { id: "m3", x: 720, w: 58, closedY: 470, closedBottom: 470, openY: 270, openBottom: 470, role: "blocker", blocksWhenOpen: true }
          ],
          beamGroup: "both"
        }
      }),
      plates: Object.freeze({}),
      bridges: Object.freeze({}),
      gates: Object.freeze({
        g1: { id: "g1", x: 925, y: 270, h: 200, label: "出口閘門", animMs: GATE_ANIM_MS }
      }),
      movingPlatforms: Object.freeze({}),
      handles: Object.freeze([
        { id: "h_open_moon",  action: "open:moon",  kind: "open",  target: "moon", zone: "left",     x: 190, y: 430, floor: 0, anchorX: 190, anchorY: 200, label: "開月門" },
        { id: "h_close_moon", action: "close:moon", kind: "close", target: "moon", zone: "upper",    x: 610, y: 255, floor: 2, anchorX: 610, anchorY: 145, label: "關月門" },
        { id: "h_gate_g1",    action: "gate:g1",    kind: "gate",  target: "g1",   zone: "gateZone", x: 830, y: 430, floor: 0, anchorX: 830, anchorY: 270, label: "升閘門" }
      ])
    }),

    /* 第 4 房：門中門（難）
       月門裡再開星門，切移台並放下吊橋到對側；出來要先關星再關月，最後開閘離開 */
    4: Object.freeze({
      id: 4, name: "門中門", tier: "hard",
      width: 1580, height: 540, groundY: GROUND_Y,
      summary: "開月門登高再開星門，切移台放橋到對側，先關星再關月，最後開閘離開。",
      destinationCount: 4, operableCount: 5,
      requiredDoors: Object.freeze(["moon", "star"]),
      requiredNesting: Object.freeze([["moon", "star"]]),
      initialOpenStack: Object.freeze([]),
      initialOpened: Object.freeze([]),
      initialClosed: Object.freeze([]),
      initialBridges: Object.freeze({ b1: false }),
      initialGates: Object.freeze({ g1: false }),
      initialPlats: Object.freeze({ p1: "a" }),
      startZone: "west", exitZone: "exit",
      platforms: Object.freeze([
        { id: "gMain", x1: 40, x2: 1540, y: 470, floor: 0, kind: "ground" },
        { id: "upW",   x1: 390, x2: 850, y: 290, floor: 2, kind: "ledge" },
        { id: "upE",   x1: 980, x2: 1210, y: 290, floor: 2, kind: "ledge" }
      ]),
      zones: Object.freeze({
        west:      { id: "west",      x: 150, y: 470, floor: 0, label: "入口區", isStart: true },
        mStep1:    { id: "mStep1",    x: 265, y: 380, floor: 1, label: "月石一" },
        mStep2:    { id: "mStep2",    x: 350, y: 290, floor: 2, label: "月石二" },
        upW:       { id: "upW",       x: 460, y: 290, floor: 2, label: "星門台" },
        platW:     { id: "platW",     x: 615, y: 290, floor: 2, label: "移台端" },
        bridgeCtl: { id: "bridgeCtl", x: 780, y: 290, floor: 2, label: "橋栓台" },
        upE:       { id: "upE",       x: 1050, y: 290, floor: 2, label: "關星台" },
        eastLow:   { id: "eastLow",   x: 1200, y: 470, floor: 0, label: "關月凹室" },
        gateLow:   { id: "gateLow",   x: 1360, y: 470, floor: 0, label: "閘門台" },
        exit:      { id: "exit",      x: 1490, y: 470, floor: 0, label: "出口", isExit: true }
      }),
      edges: Object.freeze([
        { from: "west",      to: "mStep1",    kind: "jump", requiresOpen: ["moon"], bidir: true },
        { from: "mStep1",    to: "mStep2",    kind: "jump", requiresOpen: ["moon"], bidir: true },
        { from: "mStep2",    to: "upW",       kind: "walk", requiresOpen: ["moon"], bidir: true },
        { from: "upW",       to: "platW",     kind: "walk", requiresOpen: ["star"], bidir: true },
        { from: "platW",     to: "bridgeCtl", kind: "walk", requiresPlatform: { id: "p1", pos: "b" }, bidir: true },
        { from: "bridgeCtl", to: "upE",       kind: "walk", requiresBridge: "b1", bidir: true },
        { from: "upE",       to: "eastLow",   kind: "drop" },
        /* 側邊退路：提早落下可從下層走回西側重爬，不會卡死 */
        { from: "west",      to: "eastLow",   kind: "walk", bidir: true },
        { from: "eastLow",   to: "gateLow",   kind: "walk", requiresClosed: ["moon", "star"], bidir: true },
        { from: "gateLow",   to: "exit",      kind: "walk", requiresGate: "g1", bidir: true }
      ]),
      doors: Object.freeze({
        moon: {
          id: "moon", kind: "moon", label: "月門", emblem: "月", color: "#93c5fd",
          frameX: 150, frameY: 200,
          stones: [
            { id: "m1", x: 265, w: 62, closedY: 470, closedBottom: 470, openY: 380, openBottom: 470, role: "step" },
            { id: "m2", x: 350, w: 62, closedY: 470, closedBottom: 470, openY: 290, openBottom: 470, role: "step" },
            { id: "m3", x: 1280, w: 54, closedY: 470, closedBottom: 470, openY: 270, openBottom: 470, role: "blocker", blocksWhenOpen: true }
          ],
          beamGroup: "both"
        },
        star: {
          id: "star", kind: "star", label: "星門", emblem: "星", color: "#fde047",
          frameX: 460, frameY: 145,
          stones: [
            { id: "s1", x: 540, w: 62, closedY: 470, closedBottom: 470, openY: 290, openBottom: 340, role: "floatStep" },
            { id: "s2", x: 1280, w: 54, closedY: 390, closedBottom: 440, openY: 250, openBottom: 300, role: "float", blocksWhenClosed: true }
          ],
          beamGroup: "both"
        }
      }),
      plates: Object.freeze({}),
      bridges: Object.freeze({
        b1: { id: "b1", x1: 850, x2: 980, y: 290, label: "吊橋", permanent: false, animMs: BRIDGE_ANIM_MS }
      }),
      gates: Object.freeze({
        g1: { id: "g1", x: 1435, y: 270, h: 200, label: "出口閘門", animMs: GATE_ANIM_MS }
      }),
      movingPlatforms: Object.freeze({
        p1: { id: "p1", w: 72, label: "移台", posA: { x: 695, y: 360, floor: 1 }, posB: { x: 695, y: 290, floor: 2 }, animMs: PLAT_ANIM_MS }
      }),
      handles: Object.freeze([
        { id: "h_open_moon",  action: "open:moon",  kind: "open",     target: "moon", zone: "west",      x: 150,  y: 430, floor: 0, anchorX: 150,  anchorY: 200, label: "開月門" },
        { id: "h_open_star",  action: "open:star",  kind: "open",     target: "star", zone: "upW",       x: 460,  y: 255, floor: 2, anchorX: 460,  anchorY: 145, label: "開星門" },
        { id: "h_plat_p1",    action: "plat:p1",    kind: "platform", target: "p1",   zone: "platW",     x: 615,  y: 255, floor: 2, anchorX: 615,  anchorY: 165, label: "移台" },
        { id: "h_bridge_b1",  action: "bridge:b1",  kind: "bridge",   target: "b1",   zone: "bridgeCtl", x: 780,  y: 255, floor: 2, anchorX: 780,  anchorY: 165, label: "放吊橋" },
        { id: "h_close_star", action: "close:star", kind: "close",    target: "star", zone: "upE",       x: 1050, y: 255, floor: 2, anchorX: 1050, anchorY: 145, label: "關星門" },
        { id: "h_close_moon", action: "close:moon", kind: "close",    target: "moon", zone: "eastLow",   x: 1200, y: 430, floor: 0, anchorX: 1200, anchorY: 200, label: "關月門" },
        { id: "h_gate_g1",    action: "gate:g1",    kind: "gate",     target: "g1",   zone: "gateLow",   x: 1360, y: 430, floor: 0, anchorX: 1360, anchorY: 270, label: "開閘門" }
      ])
    }),

    /* 第 5 房：兩扇月門（難）
       雙升降月石電梯＋先後順序取捨：兩個開門把一開始都碰得到，站上去跟著升起上高台。
       需先開新月再滿月、切移台過橋放吊橋，再「往左折返」關滿月，最後下樓向右關新月開閘。 */
    5: Object.freeze({
      id: 5, name: "兩扇月門", tier: "hard",
      width: 1580, height: 540, groundY: GROUND_Y,
      summary: "踩新月／滿月石當電梯升上高台，到右側放橋後往左折返關滿月，再下樓關新月開閘。",
      destinationCount: 4, operableCount: 5,
      requiredDoors: Object.freeze(["crescent", "full"]),
      requiredNesting: Object.freeze([["crescent", "full"]]),
      initialOpenStack: Object.freeze([]),
      initialOpened: Object.freeze([]),
      initialClosed: Object.freeze([]),
      initialBridges: Object.freeze({ b1: false }),
      initialGates: Object.freeze({ g1: false }),
      initialPlats: Object.freeze({ p1: "a" }),
      startZone: "start", exitZone: "exit",
      platforms: Object.freeze([
        { id: "gMain",  x1: 40,   x2: 1540, y: 470, floor: 0, kind: "ground" },
        { id: "cLedge", x1: 160,  x2: 260,  y: 290, floor: 2, kind: "ledge" },
        { id: "westUp", x1: 340,  x2: 470,  y: 290, floor: 2, kind: "ledge" },
        { id: "midUp",  x1: 590,  x2: 880,  y: 290, floor: 2, kind: "ledge" },
        { id: "eastUp", x1: 990,  x2: 1120, y: 290, floor: 2, kind: "ledge" }
      ]),
      zones: Object.freeze({
        start:    { id: "start",    x: 420,  y: 470, floor: 0, label: "中央起點", isStart: true },
        cBase:    { id: "cBase",    x: 210,  y: 470, floor: 0, label: "新月梯底" },
        cLedge:   { id: "cLedge",   x: 210,  y: 290, floor: 2, label: "新月梯頂" },
        westUp:   { id: "westUp",   x: 400,  y: 290, floor: 2, label: "關滿月台" },
        fBase:    { id: "fBase",    x: 630,  y: 470, floor: 0, label: "滿月梯底" },
        midUp:    { id: "midUp",    x: 840,  y: 290, floor: 2, label: "中移台端" },
        eastUp:   { id: "eastUp",   x: 1040, y: 290, floor: 2, label: "右橋栓台" },
        eastLow:  { id: "eastLow",  x: 1190, y: 470, floor: 0, label: "關新月室" },
        gateLow:  { id: "gateLow",  x: 1380, y: 470, floor: 0, label: "閘門台" },
        exit:     { id: "exit",     x: 1500, y: 470, floor: 0, label: "出口", isExit: true }
      }),
      edges: Object.freeze([
        /* 起點左右都能走：兩道開門把一開始都碰得到 */
        { from: "start",   to: "cBase",   kind: "walk", bidir: true },
        { from: "start",   to: "fBase",   kind: "walk", bidir: true },
        { from: "fBase",   to: "eastLow", kind: "walk", bidir: true },
        /* 站在石頭上跟著升起當電梯用（180px 垂直升降，不可單跳硬上） */
        { from: "cBase",   to: "cLedge",  kind: "platform", requiresOpen: ["crescent"], bidir: true },
        { from: "fBase",   to: "midUp",   kind: "platform", requiresOpen: ["full"], bidir: true },
        /* 新月高石 c2 與移台 p1 連接中台 → 右橋栓台（兩道都開著才能放橋！） */
        { from: "midUp",   to: "eastUp",  kind: "walk", requiresOpen: ["crescent", "full"], requiresPlatform: { id: "p1", pos: "b" }, bidir: true },
        /* 吊橋 b1 連接中台 ↔ 左關滿月台（放橋後必須「往左折返」關滿月） */
        { from: "midUp",   to: "westUp",  kind: "walk", requiresBridge: "b1", bidir: true },
        /* 兩側高台都可安全落下地面，絕不卡死 */
        { from: "cLedge",  to: "cBase",   kind: "drop" },
        { from: "westUp",  to: "start",   kind: "drop" },
        { from: "eastUp",  to: "eastLow", kind: "drop" },
        /* 出口前被新月石 c3 與滿月石 f2 擋住，必須雙門全關 */
        { from: "eastLow", to: "gateLow", kind: "walk", requiresClosed: ["crescent", "full"], bidir: true },
        { from: "gateLow", to: "exit",    kind: "walk", requiresGate: "g1", bidir: true }
      ]),
      doors: Object.freeze({
        crescent: {
          id: "crescent", kind: "crescent", label: "新月門", emblem: "新月", color: "#a5b4fc",
          frameX: 210, frameY: 200,
          stones: [
            { id: "c1", x: 210, w: 68, closedY: 470, closedBottom: 470, openY: 290, openBottom: 470, role: "elevator" },
            { id: "c2", x: 935, w: 72, closedY: 470, closedBottom: 470, openY: 290, openBottom: 470, role: "step" },
            { id: "c3", x: 1290, w: 48, closedY: 470, closedBottom: 470, openY: 270, openBottom: 470, role: "blocker", blocksWhenOpen: true }
          ],
          beamGroup: "both"
        },
        full: {
          id: "full", kind: "full", label: "滿月門", emblem: "滿月", color: "#fcd34d",
          frameX: 630, frameY: 200,
          stones: [
            { id: "f1", x: 630, w: 68, closedY: 470, closedBottom: 470, openY: 290, openBottom: 470, role: "elevator" },
            { id: "f2", x: 1290, w: 48, closedY: 470, closedBottom: 470, openY: 210, openBottom: 270, role: "blocker", blocksWhenOpen: true }
          ],
          beamGroup: "both"
        }
      }),
      plates: Object.freeze({}),
      bridges: Object.freeze({
        b1: { id: "b1", x1: 470, x2: 590, y: 290, label: "吊橋", permanent: false, animMs: BRIDGE_ANIM_MS }
      }),
      gates: Object.freeze({
        g1: { id: "g1", x: 1445, y: 270, h: 200, label: "出口閘門", animMs: GATE_ANIM_MS }
      }),
      movingPlatforms: Object.freeze({
        p1: { id: "p1", w: 66, label: "移台", posA: { x: 885, y: 360, floor: 1 }, posB: { x: 885, y: 290, floor: 2 }, animMs: PLAT_ANIM_MS }
      }),
      handles: Object.freeze([
        { id: "h_open_crescent",  action: "open:crescent",  kind: "open",     target: "crescent", zone: "cBase",   x: 210,  y: 430, floor: 0, anchorX: 210,  anchorY: 200, label: "開新月" },
        { id: "h_close_full",     action: "close:full",     kind: "close",    target: "full",     zone: "westUp",  x: 400,  y: 255, floor: 2, anchorX: 400,  anchorY: 145, label: "關滿月" },
        { id: "h_open_full",      action: "open:full",      kind: "open",     target: "full",     zone: "fBase",   x: 630,  y: 430, floor: 0, anchorX: 630,  anchorY: 200, label: "開滿月" },
        { id: "h_plat_p1",        action: "plat:p1",        kind: "platform", target: "p1",       zone: "midUp",   x: 840,  y: 255, floor: 2, anchorX: 840,  anchorY: 145, label: "移台" },
        { id: "h_bridge_b1",      action: "bridge:b1",      kind: "bridge",   target: "b1",       zone: "eastUp",  x: 1040, y: 255, floor: 2, anchorX: 1040, anchorY: 145, label: "放吊橋" },
        { id: "h_close_crescent", action: "close:crescent", kind: "close",    target: "crescent", zone: "eastLow", x: 1190, y: 430, floor: 0, anchorX: 1190, anchorY: 200, label: "關新月" },
        { id: "h_gate_g1",        action: "gate:g1",        kind: "gate",     target: "g1",       zone: "gateLow", x: 1380, y: 430, floor: 0, anchorX: 1380, anchorY: 270, label: "開閘門" }
      ])
    }),

    /* 第 7 房：雙層交錯（混）
       星石浮起清出下層並提供上層踏石；月石長高壓住上方踏板以解開橋扣（永久）。
       兩扇門都能先開，但先開月門無法進上層扣橋，反而要先關或補開星門；
       扣橋後仍必須關月、關星並將移台切回出口側，才走得出去。 */
    7: Object.freeze({
      id: 7, name: "雙層交錯", tier: "mixed",
      width: 1660, height: 540, groundY: GROUND_Y,
      summary: "星石浮起清下層、月石長高壓上方踏板；橋扣住後仍要關門縮石並對位閘門才出得去。",
      destinationCount: 5, operableCount: 5,
      requiredDoors: Object.freeze(["star", "moon"]),
      requiredNesting: Object.freeze([["moon", "star"]]),
      initialOpenStack: Object.freeze([]),
      initialOpened: Object.freeze([]),
      initialClosed: Object.freeze([]),
      initialBridges: Object.freeze({ b1: false }),
      initialGates: Object.freeze({ g1: false }),
      initialPlats: Object.freeze({ p1: "a" }),
      startZone: "west", exitZone: "exit",
      platforms: Object.freeze([
        { id: "gMain",  x1: 40, x2: 1620, y: 470, floor: 0, kind: "ground" },
        { id: "upMid",  x1: 560, x2: 960, y: 290, floor: 2, kind: "ledge" },
        { id: "upEast", x1: 1120, x2: 1340, y: 290, floor: 2, kind: "ledge" }
      ]),
      /* v92 上層封印：zone 接得到（跟把手能不能按同一份 reachableZones）才散開，二段跳、霧、蝠都不能提前站上去。
         pad＝移台升上去落腳的那一小段；mid＝過去扣石橋、要開著星門；east＝過橋以後 */
      seals: Object.freeze([
        { id: "pad",  x1: 560,  x2: 633,  y: 290, zone: "platHigh" },
        { id: "mid",  x1: 633,  x2: 960,  y: 290, zone: "bridgeCtl" },
        { id: "east", x1: 1120, x2: 1340, y: 290, zone: "upEast" }
      ]),
      zones: Object.freeze({
        west:      { id: "west",      x: 130, y: 470, floor: 0, label: "西入口", isStart: true },
        moonOpen:  { id: "moonOpen",  x: 265, y: 470, floor: 0, label: "月門開處" },
        underStar: { id: "underStar", x: 460, y: 470, floor: 0, label: "星石下層" },
        platLow:   { id: "platLow",   x: 590, y: 470, floor: 0, label: "移台底" },
        platHigh:  { id: "platHigh",  x: 590, y: 290, floor: 2, label: "移台頂" },
        bridgeCtl: { id: "bridgeCtl", x: 870, y: 290, floor: 2, label: "橋扣台" },
        upEast:    { id: "upEast",    x: 1180, y: 290, floor: 2, label: "關星台" },
        eastMid:   { id: "eastMid",   x: 1200, y: 470, floor: 0, label: "關月室" },
        gateLow:   { id: "gateLow",   x: 1410, y: 470, floor: 0, label: "出口閘" },
        exit:      { id: "exit",      x: 1560, y: 470, floor: 0, label: "出口", isExit: true }
      }),
      edges: Object.freeze([
        { from: "west",      to: "moonOpen",  kind: "walk", bidir: true },
        /* 星石閉合時擋在下層；星石浮起後才能走過下層！ */
        { from: "moonOpen",  to: "underStar", kind: "walk", requiresOpen: ["star"], bidir: true },
        { from: "underStar", to: "platLow",   kind: "walk", bidir: true },
        /* 移台 p1 在 b（高）時可搭乘升降往返上下層 */
        { from: "platLow",   to: "platHigh",  kind: "platform", requiresPlatform: { id: "p1", pos: "b" }, bidir: true },
        { from: "platHigh",  to: "bridgeCtl", kind: "walk", requiresOpen: ["star"], bidir: true },
        { from: "bridgeCtl", to: "upEast",    kind: "walk", requiresBridge: "b1", bidir: true },
        { from: "upEast",    to: "eastMid",   kind: "drop" },
        /* 下層單向退路：落下後可往左走回操作開門或移台，避免軟鎖；向右仍須星石浮起清出下層 */
        { from: "eastMid",   to: "platLow",   kind: "walk" },
        { from: "platLow",   to: "eastMid",   kind: "walk", requiresPlatform: { id: "p1", pos: "a" } },
        { from: "eastMid",   to: "moonOpen",  kind: "walk" },
        /* 雙門皆關且移台切回 a（低）對位，才通往出口閘 */
        { from: "eastMid",   to: "gateLow",   kind: "walk", requiresClosed: ["star", "moon"], requiresPlatform: { id: "p1", pos: "a" }, bidir: true },
        { from: "gateLow",   to: "exit",      kind: "walk", requiresGate: "g1", bidir: true }
      ]),
      doors: Object.freeze({
        star: {
          id: "star", kind: "star", label: "星門", emblem: "星", color: "#fde047",
          frameX: 130, frameY: 200,
          stones: [
            { id: "s1", x: 365, w: 68, closedY: 400, closedBottom: 470, openY: 270, openBottom: 325, role: "clearLower", blocksWhenClosed: true },
            { id: "s2", x: 720, w: 72, closedY: 470, closedBottom: 470, openY: 290, openBottom: 340, role: "floatStep" },
            { id: "s3", x: 1315, w: 52, closedY: 470, closedBottom: 470, openY: 280, openBottom: 330, role: "blocker", blocksWhenOpen: true }
          ],
          beamGroup: "both"
        },
        moon: {
          id: "moon", kind: "moon", label: "月門", emblem: "月", color: "#93c5fd",
          frameX: 265, frameY: 200,
          stones: [
            { id: "m1", x: 790, w: 60, closedY: 470, closedBottom: 470, openY: 195, openBottom: 470, role: "pressPlate", pressesPlate: "plateA" },
            { id: "m2", x: 1315, w: 52, closedY: 470, closedBottom: 470, openY: 280, openBottom: 470, role: "blocker", blocksWhenOpen: true }
          ],
          beamGroup: "both"
        }
      }),
      plates: Object.freeze({
        plateA: { id: "plateA", x: 790, y: 185, label: "橋扣踏板", poweredByDoor: "moon" }
      }),
      bridges: Object.freeze({
        b1: { id: "b1", x1: 960, x2: 1120, y: 290, label: "石橋（永久）", permanent: true, requiresPlate: "plateA", animMs: BRIDGE_ANIM_MS }
      }),
      gates: Object.freeze({
        g1: { id: "g1", x: 1490, y: 270, h: 200, label: "出口閘門", animMs: GATE_ANIM_MS }
      }),
      movingPlatforms: Object.freeze({
        p1: { id: "p1", w: 86, label: "升降移台", posA: { x: 590, y: 470, floor: 0 }, posB: { x: 590, y: 290, floor: 2 }, animMs: PLAT_ANIM_MS }
      }),
      handles: Object.freeze([
        { id: "h_open_star",  action: "open:star",  kind: "open",     target: "star", zone: "west",      x: 130, y: 430, floor: 0, anchorX: 130, anchorY: 200, label: "開星門" },
        { id: "h_open_moon",  action: "open:moon",  kind: "open",     target: "moon", zone: "moonOpen",  x: 265, y: 430, floor: 0, anchorX: 265, anchorY: 200, label: "開月門" },
        { id: "h_plat_p1",    action: "plat:p1",    kind: "platform", target: "p1",   zone: "platLow",   x: 590, y: 430, floor: 0, anchorX: 590, anchorY: 290, label: "移台" },
        { id: "h_bridge_b1",  action: "bridge:b1",  kind: "bridge",   target: "b1",   zone: "bridgeCtl", x: 870, y: 255, floor: 2, anchorX: 870, anchorY: 165, label: "扣石橋" },
        { id: "h_close_star", action: "close:star", kind: "close",    target: "star", zone: "upEast",    x: 1180, y: 255, floor: 2, anchorX: 1180, anchorY: 145, label: "關星門" },
        { id: "h_close_moon", action: "close:moon", kind: "close",    target: "moon", zone: "eastMid",   x: 1200, y: 430, floor: 0, anchorX: 1200, anchorY: 200, label: "關月門" },
        { id: "h_gate_g1",    action: "gate:g1",    kind: "gate",     target: "g1",   zone: "gateLow",   x: 1410, y: 430, floor: 0, anchorX: 1410, anchorY: 270, label: "開閘門" }
      ])
    }),

    /* 第 8 房：失控長廊（混）
       三道門由左到右依序開（新月 → 星 → 滿月），過兩段移台，繼續往右邊走邊照反順序關（滿月 → 星 → 新月）。
       追逐預設可關；開著時墨影從左側追來，關門演出期間暫停，被追上退回最近安全點並保留已關好的門。 */
    8: Object.freeze({
      id: 8, name: "失控長廊", tier: "mixed",
      width: 1680, height: 540, groundY: GROUND_Y,
      summary: "邊跑邊依序開三門、過兩移台，右側照反順序關完；追逐可關，關門時墨影暫停。",
      destinationCount: 5, operableCount: 5,
      requiredDoors: Object.freeze(["d1", "d2", "d3"]),
      requiredNesting: Object.freeze([["d1", "d2"], ["d2", "d3"]]),
      initialOpenStack: Object.freeze([]),
      initialOpened: Object.freeze([]),
      initialClosed: Object.freeze([]),
      initialBridges: Object.freeze({}),
      initialGates: Object.freeze({}),
      initialPlats: Object.freeze({ p1: "a", p2: "a" }),
      startZone: "s0", exitZone: "exit",
      platforms: Object.freeze([
        { id: "seg0", x1: 30,   x2: 290,  y: 470, floor: 0, kind: "ground" },
        { id: "seg1", x1: 420,  x2: 960,  y: 470, floor: 0, kind: "ground" },
        { id: "seg2", x1: 1090, x2: 1650, y: 470, floor: 0, kind: "ground" }
      ]),
      zones: Object.freeze({
        s0:   { id: "s0",   x: 110,  y: 470, floor: 0, label: "起點", isStart: true },
        z1:   { id: "z1",   x: 205,  y: 470, floor: 0, label: "新月開" },
        z2:   { id: "z2",   x: 495,  y: 470, floor: 0, label: "星門開" },
        z3:   { id: "z3",   x: 665,  y: 470, floor: 0, label: "滿月開" },
        z4:   { id: "z4",   x: 865,  y: 470, floor: 0, label: "關滿月" },
        z5:   { id: "z5",   x: 1185, y: 470, floor: 0, label: "關星門" },
        z6:   { id: "z6",   x: 1385, y: 470, floor: 0, label: "關新月" },
        exit: { id: "exit", x: 1585, y: 470, floor: 0, label: "出口", isExit: true }
      }),
      edges: Object.freeze([
        { from: "s0", to: "z1", kind: "walk", bidir: true },
        { from: "z1", to: "z2", kind: "walk", bidir: true },
        { from: "z2", to: "z3", kind: "walk", bidir: true },
        /* 移台一：開門廳 ↔ 關門廳（可往返修正順序） */
        { from: "z3", to: "z4", kind: "walk", requiresPlatform: { id: "p1", pos: "b" }, bidir: true },
        { from: "z4", to: "z5", kind: "walk", bidir: true },
        { from: "z5", to: "z6", kind: "walk", bidir: true },
        /* 移台二：關門廳 ↔ 出口（需所有門已關完） */
        { from: "z6", to: "exit", kind: "walk", requiresClosed: ["d1", "d2", "d3"], requiresPlatform: { id: "p2", pos: "b" }, bidir: true }
      ]),
      doors: Object.freeze({
        d1: {
          id: "d1", kind: "crescent", label: "新月門", emblem: "新月", color: "#a5b4fc",
          frameX: 205, frameY: 200,
          stones: [
            { id: "d1a", x: 280, w: 40, closedY: 280, closedBottom: 470, openY: 470, openBottom: 470, role: "gate", blocksWhenClosed: true },
            { id: "d1b", x: 1495, w: 44, closedY: 470, closedBottom: 470, openY: 270, openBottom: 470, role: "blocker", blocksWhenOpen: true }
          ],
          beamGroup: "left"
        },
        d2: {
          id: "d2", kind: "star", label: "星門", emblem: "星", color: "#fde047",
          frameX: 495, frameY: 200,
          stones: [
            { id: "d2a", x: 525, w: 40, closedY: 400, closedBottom: 470, openY: 270, openBottom: 325, role: "clearLower", blocksWhenClosed: true },
            { id: "d2b", x: 1235, w: 40, closedY: 470, closedBottom: 470, openY: 270, openBottom: 325, role: "blocker", blocksWhenOpen: true }
          ],
          beamGroup: "left"
        },
        d3: {
          id: "d3", kind: "full", label: "滿月門", emblem: "滿月", color: "#fcd34d",
          frameX: 665, frameY: 200,
          stones: [
            { id: "d3a", x: 760, w: 40, closedY: 280, closedBottom: 470, openY: 470, openBottom: 470, role: "gate", blocksWhenClosed: true },
            { id: "d3b", x: 945, w: 40, closedY: 470, closedBottom: 470, openY: 270, openBottom: 470, role: "blocker", blocksWhenOpen: true }
          ],
          beamGroup: "right"
        }
      }),
      plates: Object.freeze({}),
      bridges: Object.freeze({}),
      gates: Object.freeze({}),
      movingPlatforms: Object.freeze({
        p1: { id: "p1", w: 110, label: "移台一", posA: { x: 355, y: 340, floor: 1 }, posB: { x: 355, y: 470, floor: 0 }, animMs: PLAT_ANIM_MS },
        p2: { id: "p2", w: 110, label: "移台二", posA: { x: 1025, y: 340, floor: 1 }, posB: { x: 1025, y: 470, floor: 0 }, animMs: PLAT_ANIM_MS }
      }),
      handles: Object.freeze([
        { id: "h_open_d1",  action: "open:d1",  kind: "open",     target: "d1", zone: "z1", x: 205,  y: 430, floor: 0, anchorX: 205,  anchorY: 200, label: "開新月" },
        { id: "h_open_d2",  action: "open:d2",  kind: "open",     target: "d2", zone: "z2", x: 425,  y: 430, floor: 0, anchorX: 425,  anchorY: 200, label: "開星門" },
        { id: "h_open_d3",  action: "open:d3",  kind: "open",     target: "d3", zone: "z3", x: 615,  y: 430, floor: 0, anchorX: 615,  anchorY: 200, label: "開滿月" },
        { id: "h_plat_p1",  action: "plat:p1",  kind: "platform", target: "p1", zone: "z3", x: 755,  y: 430, floor: 0, anchorX: 755,  anchorY: 340, label: "移台一" },
        { id: "h_close_d3", action: "close:d3", kind: "close",    target: "d3", zone: "z4", x: 920,  y: 430, floor: 0, anchorX: 920,  anchorY: 200, label: "關滿月" },
        { id: "h_close_d2", action: "close:d2", kind: "close",    target: "d2", zone: "z5", x: 1120, y: 430, floor: 0, anchorX: 1120, anchorY: 200, label: "關星門" },
        { id: "h_close_d1", action: "close:d1", kind: "close",    target: "d1", zone: "z6", x: 1315, y: 430, floor: 0, anchorX: 1315, anchorY: 200, label: "關新月" },
        { id: "h_plat_p2",  action: "plat:p2",  kind: "platform", target: "p2", zone: "z6", x: 1465, y: 430, floor: 0, anchorX: 1465, anchorY: 340, label: "移台二" }
      ]),
      chase: Object.freeze({
        canDisableAtStart: true,
        defaultEnabled: false,
        speedMul: 0.7,
        baseHeroSpeed: CLASS_RUN_SPEEDS.builder,
        maxCatchesAutoDisable: 3,
        pauseDuringCloseAnim: true,
        keepClosedDoorsOnCatch: true,
        shadowStartX: 20,
        startDelaySec: 9.6,
        classRunSpeeds: CLASS_RUN_SPEEDS,
        safePoints: Object.freeze([
          { id: "safe0", zone: "s0", x: 110,  y: 470, requiresClosed: [] },
          { id: "safe1", zone: "z4", x: 865,  y: 470, requiresClosed: ["d3"] },
          { id: "safe2", zone: "z5", x: 1185, y: 470, requiresClosed: ["d3", "d2"] }
        ])
      })
    })
  });

  return { ROOMS };
};
if (typeof module === "object" && module.exports) module.exports = PuzzleGatesRooms;
else globalThis.PuzzleGatesRooms = PuzzleGatesRooms;
