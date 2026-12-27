"use strict";

/* 石巨人之廳（第 1 章關 3）純邏輯模組：無 Phaser、無 DOM、無套件、無建置。
   瀏覽器端掛於 globalThis.PuzzleGiant；Node 測試可直接 require('./puzzle-giant.js')。
   涵蓋第 2、3、4、5、7、8 房；統一沿用共用狀態格式：
   { v: 1, room, island, hold, at, on, seen }
   - 所有物件（部件、動力石、刻紋石、素石）皆採「物件＋凹槽」。
   - 凹槽具 accepts(itemId, state) 與 open(state)；任何部件都能裝進任何部位槽，
     裝錯不會清掉其他部件，拉喚醒桿會坐回去並標出錯處。
   - 部位裝對才露出對應的動力槽。
   - 遊戲內文字不含任何網頁名詞，只用石骨與工地語彙。 */
(function (root) {
  "use strict";

  const VERSION = 1;
  const ROOM_HEIGHT = 540;
  const GROUND_Y = 470;
  const MAX_JUMP_DY = 115;
  const MAX_ROOM_WIDTH = 1700;
  const MIN_TARGET_DIST = 110;
  const MAX_TRIP_MS = 2500;
  const WALK_SPEED = 240;     // 空手 240 px/s
  const CARRY_SPEED = 200;    // 抱物 200 px/s
  const PICK_SEC = 0.35;
  const PUT_SEC = 0.35;
  const DROP_SEC = 0.35;
  const USE_SEC = 0.35;
  const DOOR_SEC = 0.8;
  const FLOOR_CHANGE_SEC = 1.0;

  const ROOM_IDS = Object.freeze(["2", "3", "4", "5", "7", "8"]);

  const LIMITS = Object.freeze({
    learn: Object.freeze({ minSteps: 2, maxSteps: 4, maxRandom: 1.0, maxDest: 4, maxMech: 3, maxItems: 4 }),
    hard:  Object.freeze({ minSteps: 5, maxSteps: 10, maxRandom: 0.15, maxDest: 6, maxMech: 5, maxItems: 5 }),
    mixed: Object.freeze({ minSteps: 8, maxSteps: 16, maxRandom: 0.05, maxDest: 8, maxMech: 7, maxItems: 7 }),
  });

  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const clone = v => JSON.parse(JSON.stringify(v));

  function normRoom(roomId) {
    if (roomId === null || roomId === undefined) return null;
    const s = String(roomId).replace(/^(?:giant|ch1-3|room|r)-?/i, "");
    return ROOM_IDS.includes(s) ? s : null;
  }

  /* ── 共用輔助判斷 ── */
  function occupant(state, slotId) {
    for (const [itemId, loc] of Object.entries(state.at)) {
      if (loc === slotId) return itemId;
    }
    return null;
  }

  function bodySlotIds(room, giantKey) {
    return Object.keys(room.slots).filter(id => {
      const sl = room.slots[id];
      return sl.kind === "body" && (!giantKey || sl.giant === giantKey);
    });
  }

  function powerSlotIds(room) {
    return Object.keys(room.slots).filter(id => room.slots[id].kind === "power");
  }

  function allSlotsMatch(room, state, slotIds) {
    return slotIds.every(id => {
      const itemId = occupant(state, id);
      if (!itemId) return false;
      const sl = room.slots[id];
      return sl.want === itemId || (Array.isArray(sl.wantItems) && sl.wantItems.includes(itemId)) ||
        (typeof sl.matches === "function" && sl.matches(room.items[itemId], state));
    });
  }

  function powerSlotResult(room, state, slotId) {
    const sl = room.slots[slotId];
    const itemId = occupant(state, slotId);
    if (!itemId) {
      return sl.required ? { ok: false, reason: "missing_required" } : { ok: true, empty: true };
    }
    const item = room.items[itemId];
    if (item.shape !== sl.shape) return { ok: false, reason: "wrong_shape" };
    if (item.stamp !== sl.wantStamp) return { ok: false, reason: "wrong_mark" };
    return { ok: true };
  }

  function allPowerValid(room, state) {
    return powerSlotIds(room).every(id => powerSlotResult(room, state, id).ok);
  }

  function checkPowerOrder(room, state) {
    const retained = [];
    let firstError = null;
    for (const id of powerSlotIds(room)) {
      const r = powerSlotResult(room, state, id);
      if (!r.ok) {
        if (!firstError) firstError = { slot: id, reason: r.reason };
      } else if (!r.empty) {
        retained.push(id);
      }
    }
    return { ok: !firstError, retained, firstError };
  }

  function checkBodySlots(room, state, giantKey) {
    const ids = bodySlotIds(room, giantKey);
    const wobble = [];
    for (const id of ids) {
      const occ = occupant(state, id);
      if (!occ || occ !== room.slots[id].want) wobble.push(id);
    }
    return { ok: wobble.length === 0, wobble };
  }

  /* ── 第 4 房：報路鳥沿有座標的航線飛行 ── */
  function traceBird(room, state) {
    const startPerch = room.bird.start;
    const waypoints = room.bird.nodes;
    const path = [{ x: startPerch.x, y: startPerch.y, label: "起飛", event: "takeoff" }];
    const lit = {};
    let blocked = false;
    let firstIssue = null;
    for (const wp of waypoints) {
      const sl = room.slots[wp.slot];
      const occ = occupant(state, wp.slot);
      const item = occ ? room.items[occ] : null;
      if (!item || !item.carved) {
        path.push({ x: wp.x, y: wp.y, slot: wp.slot, label: item ? "無刻紋飛過" : "空位飛過", event: "fly_over" });
        if (!firstIssue) firstIssue = { slot: wp.slot, reason: item ? "blank_stone" : "empty" };
        blocked = true;
      } else if (blocked) {
        path.push({ x: wp.x, y: wp.y, slot: wp.slot, label: "前段未亮飛過", event: "fly_over" });
      } else if (item.glyph === sl.wantGlyph) {
        path.push({ x: wp.x, y: wp.y, slot: wp.slot, label: "停駐點亮", event: "stop" });
        lit[wp.slot] = true;
      } else {
        path.push({ x: wp.x, y: wp.y, slot: wp.slot, label: "紋樣不合停晃", event: "stop_wrong" });
        if (!firstIssue) firstIssue = { slot: wp.slot, reason: "wrong_glyph" };
        blocked = true;
      }
    }
    const reachedEast = !blocked && waypoints.every(wp => lit[wp.slot]);
    if (reachedEast) {
      path.push({ x: room.bird.end.x, y: room.bird.end.y, label: "抵達對岸", event: "arrive" });
    }
    const durationMs = Math.min(2000, Math.max(850, path.length * 320));
    return {
      kind: "bird_flight",
      status: reachedEast ? "lit_all" : "stopped",
      durationMs,
      path,
      lit,
      firstError: firstIssue,
    };
  }

  /* ── 房間定義（第 2、3、4、5、7、8 房） ── */
  const ROOMS = {
    "2": {
      id: "2",
      name: "頭身腳",
      tier: "learn",
      summary: "裝好頭、身、腳三塊部件，拉下喚醒桿讓石巨人站起來扛你過深谷。",
      width: 1120,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "east",
      exitPoint: { x: 980, y: 470, label: "對岸出口" },
      islands: {
        floor: { id: "floor", label: "西岸台", x1: 40, x2: 780, y: 470, level: 0, home: { x: 220, y: 470 } },
        east:  { id: "east",  label: "東岸台", x1: 860, x2: 1080, y: 470, level: 0, home: null },
      },
      edges: [
        { from: "floor", to: "east", kind: "bridge", dy: 0, open: s => !!s.seen.awake && checkBodySlots(ROOMS["2"], s).ok },
        { from: "east", to: "floor", kind: "bridge", dy: 0, open: s => !!s.seen.awake && checkBodySlots(ROOMS["2"], s).ok },
      ],
      items: {
        foot: { id: "foot", kind: "body", label: "腳石", motif: "足紋", home: "floor" },
        body: { id: "body", kind: "body", label: "身石", motif: "核心", home: "floor" },
        head: { id: "head", kind: "body", label: "頭石", motif: "冠眼", home: "floor" },
      },
      slots: {
        slot_foot: { id: "slot_foot", kind: "body", label: "腳槽", motif: "足紋", want: "foot", island: "floor", x: 360, y: 355, open: () => true, accepts: (it) => ROOMS["2"].items[it]?.kind === "body" },
        slot_body: { id: "slot_body", kind: "body", label: "身槽", motif: "核心", want: "body", island: "floor", x: 480, y: 355, open: () => true, accepts: (it) => ROOMS["2"].items[it]?.kind === "body" },
        slot_head: { id: "slot_head", kind: "body", label: "頭槽", motif: "冠眼", want: "head", island: "floor", x: 600, y: 355, open: () => true, accepts: (it) => ROOMS["2"].items[it]?.kind === "body" },
      },
      mechs: {
        wake:  { id: "wake",  type: "lever", label: "喚醒桿", island: "floor", x: 480, y: 470, controls: "slot_body" },
        reset: { id: "reset", type: "bell",  label: "歸位鈴", island: "floor", x: 720, y: 470, isReset: true },
      },
      routes: [
        { from: [220, 470], to: [480, 355], label: "搬運" },
        { from: [600, 355], to: [980, 470], label: "巨人過谷" },
      ],
      solvedCheck: (s) => s.island === "east" && !!s.seen.awake && checkBodySlots(ROOMS["2"], s).ok,
      destinationsCount: 4,
      mechanismsCount: 1,
      itemsCount: 3,
      hints: {
        start: "部件外框一樣大，看浮雕：足紋、核心、冠眼。",
        done: "石巨人起身搭橋，順利越過深谷。",
      },
    },

    "3": {
      id: "3",
      name: "動力爐",
      tier: "learn",
      summary: "裝對身石露出兩個動力槽：金框圓槽必填刻度石，方槽收名字石（選填）。",
      width: 1100,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "exit",
      exitPoint: { x: 940, y: 470, label: "石門出口" },
      islands: {
        floor: { id: "floor", label: "爐前廳", x1: 40, x2: 1060, y: 470, level: 0, home: { x: 660, y: 470 } },
        exit:  { id: "exit",  label: "門外",   x1: 940, x2: 1060, y: 470, level: 0, home: null, isExit: true },
      },
      edges: [
        { from: "floor", to: "exit", kind: "door", dy: 0, open: s => !!s.seen.awake && s.at.body === "slot_body" && allPowerValid(ROOMS["3"], s) },
      ],
      items: {
        body:      { id: "body",      kind: "body",  label: "身石",   motif: "核心", home: "floor" },
        gauge:     { id: "gauge",     kind: "power", label: "刻度石", motif: "滿刻", shape: "round", stamp: "tick3", home: "floor" },
        gauge_alt: { id: "gauge_alt", kind: "power", label: "雙刻石", motif: "滿刻", shape: "round", stamp: "tick3", home: "floor" },
        name:      { id: "name",      kind: "power", label: "名字石", motif: "完好", shape: "square", stamp: "seal", home: "floor" },
      },
      slots: {
        slot_body:       { id: "slot_body",       kind: "body",  label: "身槽",     motif: "核心", want: "body", island: "floor", x: 380, y: 355, open: () => true, accepts: (it) => ROOMS["3"].items[it]?.kind === "body" },
        slot_gold_round: { id: "slot_gold_round", kind: "power", label: "金框圓槽", motif: "滿刻", shape: "round", wantStamp: "tick3", required: true, island: "floor", x: 520, y: 355, parentSlot: "slot_body", parentWant: "body", open: s => s.at.body === "slot_body", accepts: (it) => ROOMS["3"].items[it]?.kind === "power" },
        slot_square:     { id: "slot_square",     kind: "power", label: "方槽",     motif: "完好", shape: "square", wantStamp: "seal", required: false, island: "floor", x: 660, y: 355, parentSlot: "slot_body", parentWant: "body", open: s => s.at.body === "slot_body", accepts: (it) => ROOMS["3"].items[it]?.kind === "power" },
      },
      mechs: {
        wake:  { id: "wake",  type: "lever", label: "喚醒桿", island: "floor", x: 520, y: 470, controls: "slot_gold_round" },
        reset: { id: "reset", type: "bell",  label: "歸位鈴", island: "floor", x: 220, y: 470, isReset: true },
      },
      routes: [
        { from: [660, 470], to: [520, 355], label: "填槽" },
        { from: [660, 470], to: [940, 470], label: "開門離開" },
      ],
      solvedCheck: (s) => s.island === "exit" && !!s.seen.awake && s.at.body === "slot_body" && allPowerValid(ROOMS["3"], s),
      destinationsCount: 4,
      mechanismsCount: 1,
      itemsCount: 4,
      hints: {
        start: "先放好身石露出動力槽；金框的圓槽一定要裝刻度石。",
        done: "動力爐點亮，石門開啟。",
      },
    },

    "4": {
      id: "4",
      name: "報路鳥",
      tier: "hard",
      summary: "報路鳥只停在有刻紋的石塊上；挑出三塊刻紋石逐層點亮暗台，抵達對岸出口。",
      width: 1180,
      height: ROOM_HEIGHT,
      startIsland: "west",
      exitIsland: "exit",
      exitPoint: { x: 1060, y: 240, label: "高台出口" },
      bird: {
        start: { x: 140, y: 265 },
        end: { x: 1060, y: 175 },
        nodes: [
          { slot: "slot_1", x: 560, y: 405 },
          { slot: "slot_2", x: 680, y: 290 },
          { slot: "slot_3", x: 820, y: 175 },
        ],
      },
      islands: {
        west:   { id: "west",   label: "下層起台", x1: 40,  x2: 640,  y: 470, level: 0, home: { x: 420, y: 470 } },
        step_1: { id: "step_1", label: "暗台一",   x1: 580, x2: 760,  y: 355, level: 1, home: null, darkSlot: "slot_1" },
        step_2: { id: "step_2", label: "暗台二",   x1: 740, x2: 920,  y: 240, level: 2, home: null, darkSlot: "slot_2" },
        east:   { id: "east",   label: "對岸台",   x1: 960, x2: 1140, y: 240, level: 2, home: null, darkSlot: "slot_3" },
        exit:   { id: "exit",   label: "門外",     x1: 1060, x2: 1140, y: 240, level: 2, home: null, isExit: true },
      },
      edges: [
        { from: "west",   to: "step_1", kind: "jump", dy: -115, open: s => !!s.seen.birdLit?.slot_1 },
        { from: "step_1", to: "west",   kind: "jump", dy: 115,  open: () => true },
        { from: "step_1", to: "step_2", kind: "jump", dy: -115, open: s => !!s.seen.birdLit?.slot_2 },
        { from: "step_2", to: "step_1", kind: "jump", dy: 115,  open: () => true },
        { from: "step_2", to: "east",   kind: "jump", dy: 0,    open: s => !!s.seen.birdLit?.slot_3 },
        { from: "east",   to: "step_2", kind: "jump", dy: 0,    open: () => true },
        { from: "east",   to: "exit",   kind: "door", dy: 0,    open: s => !!(s.seen.birdLit?.slot_1 && s.seen.birdLit?.slot_2 && s.seen.birdLit?.slot_3) },
      ],
      items: {
        glyph_1: { id: "glyph_1", kind: "glyph", label: "足紋石", motif: "足紋", carved: true, glyph: "foot", home: "west" },
        glyph_2: { id: "glyph_2", kind: "glyph", label: "核紋石", motif: "核心", carved: true, glyph: "core", home: "west" },
        glyph_3: { id: "glyph_3", kind: "glyph", label: "冠紋石", motif: "冠眼", carved: true, glyph: "crown", home: "west" },
        blank_1: { id: "blank_1", kind: "glyph", label: "素石甲", motif: "無紋", carved: false, glyph: null, home: "west" },
        blank_2: { id: "blank_2", kind: "glyph", label: "素石乙", motif: "無紋", carved: false, glyph: null, home: "west" },
      },
      slots: {
        slot_1: { id: "slot_1", kind: "glyph", label: "足紋位", motif: "足紋", wantGlyph: "foot",  island: "west",   x: 560, y: 470, open: () => true, accepts: (it) => ROOMS["4"].items[it]?.kind === "glyph" },
        slot_2: { id: "slot_2", kind: "glyph", label: "核紋位", motif: "核心", wantGlyph: "core",  island: "step_1", x: 680, y: 355, open: s => !!s.seen.birdLit?.slot_1, accepts: (it) => ROOMS["4"].items[it]?.kind === "glyph" },
        slot_3: { id: "slot_3", kind: "glyph", label: "冠紋位", motif: "冠眼", wantGlyph: "crown", island: "step_2", x: 820, y: 240, open: s => !!s.seen.birdLit?.slot_2, accepts: (it) => ROOMS["4"].items[it]?.kind === "glyph" },
      },
      mechs: {
        bird_bell: { id: "bird_bell", type: "bell", label: "喚鳥鈴", island: "west", x: 140, y: 470, controls: "bird_perch" },
        reset:     { id: "reset",     type: "bell", label: "歸位鈴", island: "west", x: 280, y: 470, isReset: true },
      },
      routes: [
        { from: [140, 265], to: [560, 405], label: "鳥飛" },
        { from: [560, 405], to: [680, 290], label: "點亮" },
        { from: [680, 290], to: [820, 175], label: "點亮" },
        { from: [820, 175], to: [1060, 175], label: "抵達" },
      ],
      solvedCheck: (s) => s.island === "exit" &&
        s.at.glyph_1 === "slot_1" && s.at.glyph_2 === "slot_2" && s.at.glyph_3 === "slot_3" &&
        !!(s.seen.birdLit?.slot_1 && s.seen.birdLit?.slot_2 && s.seen.birdLit?.slot_3),
      destinationsCount: 4,
      mechanismsCount: 1,
      itemsCount: 5,
      hints: {
        start: "素石沒有刻紋，報路鳥會直接飛過；先補足紋位，再敲喚鳥鈴。",
        done: "三處刻紋全亮，報路鳥引出高台之路。",
      },
    },

    "5": {
      id: "5",
      name: "退件",
      tier: "hard",
      summary: "五顆石頭三個金框槽，拉桿驗證會保留對的、亮起第一個錯的位置。",
      width: 1100,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "exit",
      exitPoint: { x: 960, y: 470, label: "石門出口" },
      islands: {
        floor: { id: "floor", label: "試爐廳", x1: 40, x2: 1060, y: 470, level: 0, home: { x: 700, y: 470 } },
        exit:  { id: "exit",  label: "門外",   x1: 960, x2: 1060, y: 470, level: 0, home: null, isExit: true },
      },
      edges: [
        { from: "floor", to: "exit", kind: "door", dy: 0, open: s => !!s.seen.awake && allPowerValid(ROOMS["5"], s) },
      ],
      items: {
        g_tick:   { id: "g_tick",   kind: "power", label: "三刻石", motif: "滿刻", shape: "round",  stamp: "tick3", home: "floor" },
        n_seal:   { id: "n_seal",   kind: "power", label: "完名石", motif: "完好", shape: "square", stamp: "seal",  home: "floor" },
        g_twin:   { id: "g_twin",   kind: "power", label: "雙環石", motif: "雙環", shape: "round",  stamp: "twin",  home: "floor" },
        g_over:   { id: "g_over",   kind: "power", label: "超刻石", motif: "過滿", shape: "round",  stamp: "over",  home: "floor" },
        n_chip:   { id: "n_chip",   kind: "power", label: "缺角石", motif: "缺角", shape: "square", stamp: "chip",  home: "floor" },
      },
      slots: {
        slot_1: { id: "slot_1", kind: "power", label: "金圓一", motif: "滿刻", shape: "round",  wantStamp: "tick3", required: true, island: "floor", x: 380, y: 355, open: () => true, accepts: (it) => ROOMS["5"].items[it]?.kind === "power" },
        slot_2: { id: "slot_2", kind: "power", label: "金方二", motif: "完好", shape: "square", wantStamp: "seal",  required: true, island: "floor", x: 540, y: 355, open: () => true, accepts: (it) => ROOMS["5"].items[it]?.kind === "power" },
        slot_3: { id: "slot_3", kind: "power", label: "金圓三", motif: "雙環", shape: "round",  wantStamp: "twin",  required: true, island: "floor", x: 700, y: 355, open: () => true, accepts: (it) => ROOMS["5"].items[it]?.kind === "power" },
      },
      mechs: {
        wake:  { id: "wake",  type: "lever", label: "喚醒桿", island: "floor", x: 540, y: 470, controls: "slot_2" },
        reset: { id: "reset", type: "bell",  label: "歸位鈴", island: "floor", x: 220, y: 470, isReset: true },
      },
      routes: [
        { from: [700, 470], to: [540, 355], label: "填爐" },
        { from: [700, 470], to: [960, 470], label: "開門離開" },
      ],
      solvedCheck: (s) => s.island === "exit" && !!s.seen.awake && allPowerValid(ROOMS["5"], s),
      destinationsCount: 4,
      mechanismsCount: 1,
      itemsCount: 5,
      hints: {
        start: "圓槽收刻度石、方槽收名字石，過滿與缺角會被退件。",
        done: "三槽全對，石巨人亮起並開門。",
      },
    },

    "7": {
      id: "7",
      name: "兩個巨人",
      tier: "mixed",
      summary: "部件共用：先組下方巨人壓下永久門閂，再拆件組上方巨人扛你上出口。",
      width: 1320,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "exit",
      exitPoint: { x: 1190, y: 240, label: "上層出口" },
      islands: {
        floor: { id: "floor", label: "工地底層", x1: 40,  x2: 1280, y: 470, level: 0, home: { x: 660, y: 470 } },
        upper: { id: "upper", label: "上層門台", x1: 860, x2: 1260, y: 240, level: 2, home: null },
        exit:  { id: "exit",  label: "門外",     x1: 1190, x2: 1260, y: 240, level: 2, home: null, isExit: true },
      },
      edges: [
        { from: "upper", to: "floor", kind: "jump", dy: 230, open: () => true },
        { from: "upper", to: "exit",  kind: "door", dy: 0,   open: s => !!s.on.latch_down },
      ],
      items: {
        foot: { id: "foot", kind: "body", label: "腳石",   motif: "足紋", home: "floor" },
        body: { id: "body", kind: "body", label: "身石",   motif: "核心", home: "floor" },
        head: { id: "head", kind: "body", label: "頭石",   motif: "冠眼", home: "floor" },
        bag:  { id: "bag",  kind: "body", label: "工具袋", motif: "側鉤", home: "floor" },
      },
      slots: {
        low_foot: { id: "low_foot", kind: "body", giant: "low", label: "下腳槽", motif: "足紋", want: "foot", island: "floor", x: 275, y: 355, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        low_body: { id: "low_body", kind: "body", giant: "low", label: "下身槽", motif: "核心", want: "body", island: "floor", x: 390, y: 355, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        low_head: { id: "low_head", kind: "body", giant: "low", label: "下頭槽", motif: "冠眼", want: "head", island: "floor", x: 505, y: 355, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        up_foot:  { id: "up_foot",  kind: "body", giant: "up",  label: "上腳槽", motif: "足紋", want: "foot", island: "floor", x: 815, y: 355, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        up_body:  { id: "up_body",  kind: "body", giant: "up",  label: "上身槽", motif: "核心", want: "body", island: "floor", x: 930, y: 355, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        up_head:  { id: "up_head",  kind: "body", giant: "up",  label: "上頭槽", motif: "冠眼", want: "head", island: "floor", x: 1045, y: 355, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
      },
      mechs: {
        wake_low: { id: "wake_low", type: "lever", label: "下喚醒桿", island: "floor", x: 390, y: 470, controls: "low_body", giant: "low" },
        wake_up:  { id: "wake_up",  type: "lever", label: "上喚醒桿", island: "floor", x: 930, y: 470, controls: "up_body",  giant: "up" },
        reset:    { id: "reset",    type: "bell",  label: "歸位鈴",   island: "floor", x: 530, y: 470, isReset: true },
      },
      latchPoint: { x: 135, y: 425, label: "門閂" },
      routes: [
        { from: [660, 470], to: [390, 355], label: "組下" },
        { from: [660, 470], to: [930, 355], label: "移上" },
        { from: [930, 355], to: [1190, 240], label: "扛上出口" },
      ],
      solvedCheck: (s) => s.island === "exit" && !!s.on.latch_down,
      destinationsCount: 7,
      mechanismsCount: 2,
      itemsCount: 4,
      hints: {
        start: "先組下方巨人壓下門閂（永久扣住），再拆件組上方巨人上去。",
        done: "門閂扣住，乘上方巨人直達出口。",
      },
    },

    "8": {
      id: "8",
      name: "起身",
      tier: "mixed",
      summary: "組對頭、身、腳露出三個金框動力槽，全部填對喚醒巨人化身通道。",
      width: 1280,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "exit",
      exitPoint: { x: 1140, y: 240, label: "高廊出口" },
      islands: {
        floor: { id: "floor", label: "廳底",   x1: 40,   x2: 960,  y: 470, level: 0, home: { x: 720, y: 470 } },
        mid:   { id: "mid",   label: "工架",   x1: 260,  x2: 820,  y: 355, level: 1, home: null },
        east:  { id: "east",  label: "對岸廊", x1: 1000, x2: 1240, y: 240, level: 2, home: null },
        exit:  { id: "exit",  label: "門外",   x1: 1140, x2: 1240, y: 240, level: 2, home: null, isExit: true },
      },
      edges: [
        { from: "floor", to: "mid",  kind: "jump",   dy: -115, open: () => true },
        { from: "mid",   to: "floor", kind: "jump",  dy: 115,  open: () => true },
        { from: "mid",   to: "east", kind: "bridge", dy: -115, open: s => !!s.seen.awake && checkBodySlots(ROOMS["8"], s).ok && allPowerValid(ROOMS["8"], s) },
        { from: "east",  to: "mid",  kind: "bridge", dy: 115,  open: s => !!s.seen.awake && checkBodySlots(ROOMS["8"], s).ok && allPowerValid(ROOMS["8"], s) },
        { from: "east",  to: "exit", kind: "door",   dy: 0,    open: s => !!s.seen.awake && checkBodySlots(ROOMS["8"], s).ok && allPowerValid(ROOMS["8"], s) },
      ],
      items: {
        foot:      { id: "foot",      kind: "body",  label: "腳石",   motif: "足紋", home: "floor" },
        body:      { id: "body",      kind: "body",  label: "身石",   motif: "核心", home: "floor" },
        head:      { id: "head",      kind: "body",  label: "頭石",   motif: "冠眼", home: "floor" },
        g_foot:    { id: "g_foot",    kind: "power", label: "足刻石", motif: "滿刻", shape: "round",  stamp: "tick3", home: "floor" },
        n_body:    { id: "n_body",    kind: "power", label: "完名石", motif: "完好", shape: "square", stamp: "seal",  home: "floor" },
        g_head:    { id: "g_head",    kind: "power", label: "雙環石", motif: "雙環", shape: "round",  stamp: "twin",  home: "floor" },
        bad_stone: { id: "bad_stone", kind: "power", label: "缺角石", motif: "缺角", shape: "square", stamp: "chip",  home: "floor" },
      },
      slots: {
        slot_foot: { id: "slot_foot", kind: "body", label: "腳槽", motif: "足紋", want: "foot", island: "floor", x: 360, y: 355, open: () => true, accepts: (it) => ROOMS["8"].items[it]?.kind === "body" },
        slot_body: { id: "slot_body", kind: "body", label: "身槽", motif: "核心", want: "body", island: "floor", x: 540, y: 355, open: () => true, accepts: (it) => ROOMS["8"].items[it]?.kind === "body" },
        slot_head: { id: "slot_head", kind: "body", label: "頭槽", motif: "冠眼", want: "head", island: "floor", x: 720, y: 355, open: () => true, accepts: (it) => ROOMS["8"].items[it]?.kind === "body" },
        pwr_foot:  { id: "pwr_foot",  kind: "power", label: "金圓足", motif: "滿刻", shape: "round",  wantStamp: "tick3", required: true, island: "mid", x: 360, y: 240, parentSlot: "slot_foot", parentWant: "foot", open: s => s.at.foot === "slot_foot", accepts: (it) => ROOMS["8"].items[it]?.kind === "power" },
        pwr_body:  { id: "pwr_body",  kind: "power", label: "金方身", motif: "完好", shape: "square", wantStamp: "seal",  required: true, island: "mid", x: 540, y: 240, parentSlot: "slot_body", parentWant: "body", open: s => s.at.body === "slot_body", accepts: (it) => ROOMS["8"].items[it]?.kind === "power" },
        pwr_head:  { id: "pwr_head",  kind: "power", label: "金圓頭", motif: "雙環", shape: "round",  wantStamp: "twin",  required: true, island: "mid", x: 720, y: 240, parentSlot: "slot_head", parentWant: "head", open: s => s.at.head === "slot_head", accepts: (it) => ROOMS["8"].items[it]?.kind === "power" },
      },
      mechs: {
        wake:  { id: "wake",  type: "lever", label: "喚醒桿", island: "floor", x: 540, y: 470, controls: "slot_body" },
        reset: { id: "reset", type: "bell",  label: "歸位鈴", island: "floor", x: 360, y: 470, isReset: true },
      },
      routes: [
        { from: [720, 470], to: [540, 355], label: "組身" },
        { from: [540, 355], to: [540, 240], label: "填爐" },
        { from: [720, 240], to: [1140, 240], label: "化身通道" },
      ],
      solvedCheck: (s) => s.island === "exit" && !!s.seen.awake && checkBodySlots(ROOMS["8"], s).ok && allPowerValid(ROOMS["8"], s),
      destinationsCount: 7,
      mechanismsCount: 1,
      itemsCount: 7,
      hints: {
        start: "部件裝對才會露出對應的金框動力槽；缺角石會被退件。",
        done: "巨人起身化為高廊通道，出口開啟。",
      },
    },
  };

  /* ── 狀態建立、判斷、重設 ── */
  function start(roomId) {
    const id = normRoom(roomId);
    if (!id) return null;
    const room = ROOMS[id];
    const at = {};
    for (const [itemId, item] of Object.entries(room.items)) {
      at[itemId] = "home:" + item.home;
    }
    const seen = {};
    if (room.bird) seen.birdLit = {};
    return {
      v: VERSION,
      room: id,
      island: room.startIsland,
      hold: null,
      at,
      on: {},
      seen,
    };
  }

  function solved(state) {
    const room = state && ROOMS[state.room];
    return !!room && room.solvedCheck(state);
  }

  function isDirty(room, state) {
    if (state.island !== room.startIsland || state.hold !== null) return true;
    for (const [itemId, item] of Object.entries(room.items)) {
      if (state.at[itemId] !== "home:" + item.home) return true;
    }
    if (state.seen.awake || state.seen.awakeLow || state.seen.awakeUp) return true;
    if (state.seen.wobble?.length || state.seen.firstError) return true;
    if (state.seen.birdLit && Object.keys(state.seen.birdLit).length > 0) return true;
    return false;
  }

  function actions(state) {
    const room = state && ROOMS[state.room];
    if (!room || solved(state)) return [];
    const list = [];
    const isl = room.islands[state.island];

    // 1. 抱起（手上空的才可抱）
    if (state.hold === null) {
      for (const itemId of Object.keys(room.items)) {
        const loc = state.at[itemId];
        if (loc === "home:" + state.island) {
          list.push({ type: "pick", id: itemId });
        } else if (room.slots[loc] && room.slots[loc].island === state.island && room.slots[loc].open(state)) {
          list.push({ type: "pick", id: itemId });
        }
      }
    } else {
      // 2. 放進凹槽（開放、空位、相容、同島）
      for (const [slotId, sl] of Object.entries(room.slots)) {
        if (sl.island !== state.island) continue;
        if (!sl.open(state)) continue;
        if (occupant(state, slotId) !== null) continue;
        if (sl.accepts(state.hold, state)) {
          list.push({ type: "put", id: slotId });
        }
      }
      // 3. 暫放平地（所在島需有石堆／平地）
      if (isl.home && state.at[state.hold] === "held") {
        list.push({ type: "drop", id: state.island });
      }
    }

    // 4. 拉桿／敲鈴
    for (const [mechId, mech] of Object.entries(room.mechs)) {
      if (mech.island !== state.island) continue;
      if (mech.isReset) {
        if (isDirty(room, state)) list.push({ type: "use", id: mechId });
      } else {
        list.push({ type: "use", id: mechId });
      }
    }

    // 5. 移動／穿門
    for (const edge of room.edges) {
      if (edge.from === state.island && edge.open(state)) {
        list.push({ type: "go", id: edge.to });
      }
    }
    return list;
  }

  function actionMatch(list, action) {
    return !!action && list.some(a => a.type === action.type && a.id === action.id);
  }

  /* ── 座標查詢（計算走路時間與 SVG 對位） ── */
  function location(state, action) {
    const room = ROOMS[state.room];
    const isl = room.islands[state.island];
    if (!action) return { x: isl.home ? isl.home.x : Math.round((isl.x1 + isl.x2) / 2), y: isl.y, level: isl.level, island: isl.id };
    if (action.type === "pick") {
      const loc = state.at[action.id];
      if (loc.startsWith("home:")) {
        const home = room.islands[loc.slice(5)].home;
        return { x: home.x, y: home.y, level: room.islands[loc.slice(5)].level, island: state.island };
      }
      const sl = room.slots[loc];
      return { x: sl.x, y: sl.y, level: isl.level, island: state.island };
    }
    if (action.type === "put") {
      const sl = room.slots[action.id];
      return { x: sl.x, y: sl.y, level: isl.level, island: state.island };
    }
    if (action.type === "drop") {
      const home = room.islands[action.id].home;
      return { x: home.x, y: home.y, level: room.islands[action.id].level, island: action.id };
    }
    if (action.type === "use") {
      const mech = room.mechs[action.id];
      return { x: mech.x, y: mech.y, level: isl.level, island: state.island };
    }
    if (action.type === "go") {
      const target = room.islands[action.id];
      const tx = target.isExit ? room.exitPoint.x : Math.round((target.x1 + target.x2) / 2);
      return { x: tx, y: target.y, level: target.level, island: target.id };
    }
    return { x: isl.x1, y: isl.y, level: isl.level, island: isl.id };
  }

  function stepCost(state, action) {
    if (!action) return 0;
    if (action.type === "pick") return 0;
    if (action.type === "go") {
      const room = ROOMS[state.room];
      const edge = room.edges.find(e => e.from === state.island && e.to === action.id);
      return edge && edge.kind === "door" ? 1 : 0;
    }
    return 1; // put, drop, use
  }

  function actionCostSec(state, action, fromX) {
    const room = ROOMS[state.room];
    const fromIsl = room.islands[state.island];
    const dest = location(state, action);
    const speed = state.hold ? CARRY_SPEED : WALK_SPEED;
    const baseX = typeof fromX === "number" ? fromX : (fromIsl.home ? fromIsl.home.x : Math.round((fromIsl.x1 + fromIsl.x2) / 2));
    const walkSec = Math.abs(dest.x - baseX) / speed;
    if (action.type === "pick") return walkSec + PICK_SEC;
    if (action.type === "put") return walkSec + PUT_SEC;
    if (action.type === "drop") return walkSec + DROP_SEC;
    if (action.type === "use") {
      const mech = room.mechs[action.id];
      if (mech.isReset) return walkSec + DOOR_SEC;
      return walkSec + USE_SEC;
    }
    if (action.type === "go") {
      const edge = room.edges.find(e => e.from === state.island && e.to === action.id);
      const floorSec = fromIsl.level !== dest.level ? FLOOR_CHANGE_SEC : 0;
      if (edge && edge.kind === "door") return walkSec + DOOR_SEC + floorSec;
      return walkSec + floorSec;
    }
    return 0;
  }

  /* ── 狀態轉移（絕不修改傳入的 state） ── */
  function clearClosedPowerSlots(room, nextAt) {
    const fakeState = { at: nextAt };
    for (const [slotId, sl] of Object.entries(room.slots)) {
      if (sl.kind === "power" && sl.parentSlot && nextAt[sl.parentWant] !== sl.parentSlot) {
        for (const [itemId, loc] of Object.entries(nextAt)) {
          if (loc === slotId) {
            nextAt[itemId] = "home:" + room.items[itemId].home;
          }
        }
      }
    }
    return fakeState;
  }

  function apply(state, action) {
    if (!actionMatch(actions(state), action)) return state;
    const room = ROOMS[state.room];
    const next = {
      v: VERSION,
      room: state.room,
      island: state.island,
      hold: state.hold,
      at: { ...state.at },
      on: { ...state.on },
      seen: clone(state.seen),
    };

    if (action.type === "pick") {
      const fromLoc = next.at[action.id];
      next.hold = action.id;
      next.at[action.id] = "held";
      // 拆下已裝好的部位或動力石會解除起身狀態；永久門閂 on 保留
      if (room.slots[fromLoc]) {
        delete next.seen.awake;
        delete next.seen.wobble;
        delete next.seen.firstError;
        delete next.seen.lastStatus;
        if (room.slots[fromLoc].giant === "low") delete next.seen.awakeLow;
        if (room.slots[fromLoc].giant === "up") delete next.seen.awakeUp;
        clearClosedPowerSlots(room, next.at);
      }
      if (room.bird && room.slots[fromLoc]) {
        // 拆掉刻紋石後，後續暗台熄滅，並收回熄滅槽位上的石頭以避免滯留暗槽
        const nextLit = { ...(next.seen.birdLit || {}) };
        let cascade = false;
        for (const wp of room.bird.nodes) {
          if (wp.slot === fromLoc) cascade = true;
          if (cascade) {
            delete nextLit[wp.slot];
            if (wp.slot !== fromLoc) {
              for (const [iid, loc] of Object.entries(next.at)) {
                if (loc === wp.slot) next.at[iid] = "home:" + room.items[iid].home;
              }
            }
          }
        }
        next.seen.birdLit = nextLit;
        delete next.seen.lastStatus;
        delete next.seen.firstError;
      }
      return next;
    }

    if (action.type === "put") {
      next.at[next.hold] = action.id;
      next.hold = null;
      delete next.seen.wobble;
      delete next.seen.firstError;
      // 放入任何物件改變巨人狀態後，須重新拉喚醒桿確認
      delete next.seen.awake;
      if (room.slots[action.id]?.giant === "low") delete next.seen.awakeLow;
      if (room.slots[action.id]?.giant === "up") delete next.seen.awakeUp;
      return next;
    }

    if (action.type === "drop") {
      next.at[next.hold] = "home:" + action.id;
      next.hold = null;
      return next;
    }

    if (action.type === "go") {
      next.island = action.id;
      return next;
    }

    if (action.type === "use") {
      const mech = room.mechs[action.id];
      if (mech.isReset) {
        const fresh = start(state.room);
        fresh.on = { ...state.on }; // 永久扣住的門閂保留！
        fresh.lastRun = {
          kind: "reset",
          status: "reset",
          durationMs: 800,
          path: [{ x: mech.x, y: mech.y, label: "歸位", event: "reset" }],
        };
        return fresh;
      }

      // 第 4 房：喚鳥鈴
      if (action.id === "bird_bell") {
        const flight = traceBird(room, next);
        next.seen.birdLit = flight.lit;
        next.seen.lastStatus = flight.status;
        next.seen.firstError = flight.firstError;
        next.lastRun = flight;
        return next;
      }

      // 第 7 房：兩個巨人
      if (state.room === "7") {
        const giantKey = mech.giant;
        const bodyRes = checkBodySlots(room, next, giantKey);
        if (!bodyRes.ok) {
          next.seen.wobble = bodyRes.wobble;
          next.seen.lastStatus = "sit_back";
          delete next.seen[giantKey === "low" ? "awakeLow" : "awakeUp"];
          next.lastRun = {
            kind: "giant_wake",
            giant: giantKey,
            status: "sit_back",
            wobble: bodyRes.wobble,
            durationMs: 1100,
            path: bodyRes.wobble.map(id => ({ x: room.slots[id].x, y: room.slots[id].y, label: "晃動坐回", event: "wobble" })),
          };
          return next;
        }
        delete next.seen.wobble;
        if (giantKey === "low") {
          next.on.latch_down = true;
          next.seen.awakeLow = true;
          next.seen.lastStatus = "press_latch";
          next.lastRun = {
            kind: "giant_wake",
            giant: "low",
            status: "press_latch",
            durationMs: 1200,
            path: [
              { x: 390, y: 355, label: "下巨人起身", event: "stand" },
              { x: room.latchPoint.x, y: room.latchPoint.y, label: "門閂永久扣住", event: "latch" },
            ],
          };
        } else {
          next.seen.awakeUp = true;
          next.seen.lastStatus = "lift_upper";
          next.island = "upper";
          next.lastRun = {
            kind: "giant_wake",
            giant: "up",
            status: "lift_upper",
            durationMs: 1200,
            path: [
              { x: 930, y: 355, label: "上巨人起身", event: "stand" },
              { x: 1020, y: 240, label: "扛上門台", event: "lift" },
            ],
          };
        }
        return next;
      }

      // 第 2、3、5、8 房：共用「先驗部位，再驗動力槽」
      const bIds = bodySlotIds(room);
      if (bIds.length > 0) {
        const bodyRes = checkBodySlots(room, next);
        if (!bodyRes.ok) {
          next.seen.wobble = bodyRes.wobble;
          next.seen.lastStatus = "sit_back";
          delete next.seen.awake;
          delete next.seen.firstError;
          next.lastRun = {
            kind: "giant_wake",
            status: "sit_back",
            wobble: bodyRes.wobble,
            durationMs: 1100,
            path: bodyRes.wobble.map(id => ({ x: room.slots[id].x, y: room.slots[id].y, label: "晃動坐回", event: "wobble" })),
          };
          return next;
        }
      }
      delete next.seen.wobble;

      const pIds = powerSlotIds(room);
      if (pIds.length > 0) {
        const pRes = checkPowerOrder(room, next);
        if (!pRes.ok) {
          next.seen.firstError = pRes.firstError;
          next.seen.retained = pRes.retained;
          next.seen.lastStatus = "power_fail";
          delete next.seen.awake;
          const errSl = room.slots[pRes.firstError.slot];
          next.lastRun = {
            kind: "power_check",
            status: "power_fail",
            retained: pRes.retained,
            firstError: pRes.firstError,
            durationMs: 900,
            path: [{ x: errSl.x, y: errSl.y, label: "首個錯處亮起", event: "error", reason: pRes.firstError.reason }],
          };
          return next;
        }
        next.seen.retained = pRes.retained;
      }

      delete next.seen.firstError;
      next.seen.awake = true;
      next.seen.lastStatus = "stand_bridge";
      next.lastRun = {
        kind: "giant_wake",
        status: "stand_bridge",
        durationMs: 1200,
        path: [
          { x: mech.x, y: 355, label: "巨人起身", event: "stand" },
          { x: room.exitPoint.x, y: room.exitPoint.y, label: "通道開啟", event: "open" },
        ],
      };
      return next;
    }

    return state;
  }

  function run(state) {
    return state?.lastRun || null;
  }

  /* ── 存讀檔（只存必要值；壞資料回起始） ── */
  function save(state) {
    if (!state || !ROOMS[state.room]) return null;
    const seen = {};
    if (state.seen?.awake) seen.awake = true;
    if (state.seen?.awakeLow) seen.awakeLow = true;
    if (state.seen?.awakeUp) seen.awakeUp = true;
    if (state.seen?.birdLit && Object.keys(state.seen.birdLit).length > 0) seen.birdLit = { ...state.seen.birdLit };
    return {
      v: VERSION,
      room: state.room,
      island: state.island,
      hold: state.hold,
      at: { ...state.at },
      on: { ...state.on },
      ...(Object.keys(seen).length > 0 ? { seen } : {}),
    };
  }

  function load(roomId, record) {
    const id = normRoom(roomId);
    if (!id) return null;
    const initial = start(id);
    const room = ROOMS[id];
    if (!isObj(record) || record.v !== VERSION || normRoom(record.room) !== id) return initial;
    if (typeof record.island !== "string" || !Object.hasOwn(room.islands, record.island)) return initial;
    if (!isObj(record.at) || !isObj(record.on)) return initial;
    const itemKeys = Object.keys(room.items);
    if (Object.keys(record.at).length !== itemKeys.length) return initial;

    // 驗證持物與物件位置唯一性
    if (record.hold !== null && (typeof record.hold !== "string" || !Object.hasOwn(room.items, record.hold))) return initial;
    const usedSlots = new Set();
    let heldCount = 0;
    const at = {};
    for (const itemId of itemKeys) {
      const loc = record.at[itemId];
      if (typeof loc !== "string") return initial;
      if (loc === "held") {
        heldCount++;
        if (record.hold !== itemId) return initial;
      } else if (loc.startsWith("home:")) {
        const homeIsl = loc.slice(5);
        if (!Object.hasOwn(room.islands, homeIsl) || !room.islands[homeIsl].home) return initial;
      } else if (Object.hasOwn(room.slots, loc)) {
        if (usedSlots.has(loc)) return initial;
        usedSlots.add(loc);
      } else {
        return initial;
      }
      at[itemId] = loc;
    }
    if ((record.hold === null && heldCount !== 0) || (record.hold !== null && heldCount !== 1)) return initial;

    // 驗證永久開關
    const on = {};
    const validOn = id === "7" ? ["latch_down"] : [];
    for (const [k, v] of Object.entries(record.on)) {
      if (!validOn.includes(k) || v !== true) return initial;
      on[k] = true;
    }

    // 驗證 seen
    const seen = room.bird ? { birdLit: {} } : {};
    if (record.seen !== undefined) {
      if (!isObj(record.seen)) return initial;
      if (record.seen.awake === true) seen.awake = true;
      if (record.seen.awakeLow === true) seen.awakeLow = true;
      if (record.seen.awakeUp === true) seen.awakeUp = true;
      if (record.seen.birdLit !== undefined) {
        if (!room.bird || !isObj(record.seen.birdLit)) return initial;
        for (const [sk, sv] of Object.entries(record.seen.birdLit)) {
          if (!Object.hasOwn(room.slots, sk) || sv !== true) return initial;
          seen.birdLit[sk] = true;
        }
      }
    }

    // 驗證槽位開放與接受條件
    const probe = { v: VERSION, room: id, island: record.island, hold: record.hold, at, on, seen };
    for (const itemId of itemKeys) {
      const loc = at[itemId];
      if (Object.hasOwn(room.slots, loc)) {
        const sl = room.slots[loc];
        if (!sl.open(probe) || !sl.accepts(itemId, probe)) return initial;
      }
    }

    // 驗證解開與島嶼一致
    if (id === "4") {
      if (seen.birdLit.slot_1 && at.glyph_1 !== "slot_1") return initial;
      if (seen.birdLit.slot_2 && (!seen.birdLit.slot_1 || at.glyph_2 !== "slot_2")) return initial;
      if (seen.birdLit.slot_3 && (!seen.birdLit.slot_2 || at.glyph_3 !== "slot_3")) return initial;
      if (record.island === "step_1" && !seen.birdLit.slot_1) return initial;
      if (record.island === "step_2" && !seen.birdLit.slot_2) return initial;
      if ((record.island === "east" || record.island === "exit") && !seen.birdLit.slot_3) return initial;
    }
    if (id === "7" && record.island === "exit" && !on.latch_down) return initial;
    if (id === "2" && seen.awake && !checkBodySlots(room, probe).ok) return initial;
    if (id === "2" && record.island === "east" && !seen.awake) return initial;
    if ((id === "3" || id === "5" || id === "8") && seen.awake) {
      if (bodySlotIds(room).length > 0 && !checkBodySlots(room, probe).ok) return initial;
      if (powerSlotIds(room).length > 0 && !allPowerValid(room, probe)) return initial;
    }
    if ((id === "3" || id === "5" || id === "8") && record.island === "exit" && !seen.awake) return initial;
    if (id === "8" && record.island === "east" && !seen.awake) return initial;
    return probe;
  }

  /* ── 代表性解開狀態（供 SVG 並排圖與檢查使用） ── */
  function solveState(roomId) {
    const id = normRoom(roomId);
    const s = start(id);
    if (!s) return null;
    if (id === "2") {
      s.at = { foot: "slot_foot", body: "slot_body", head: "slot_head" };
      s.seen = { awake: true, lastStatus: "stand_bridge" };
      s.island = "east";
    } else if (id === "3") {
      s.at = { body: "slot_body", gauge: "slot_gold_round", gauge_alt: "home:floor", name: "slot_square" };
      s.seen = { awake: true, lastStatus: "stand_bridge" };
      s.island = "exit";
    } else if (id === "4") {
      s.at = { glyph_1: "slot_1", glyph_2: "slot_2", glyph_3: "slot_3", blank_1: "home:west", blank_2: "home:west" };
      s.seen = { birdLit: { slot_1: true, slot_2: true, slot_3: true }, lastStatus: "lit_all" };
      s.island = "exit";
    } else if (id === "5") {
      s.at = { g_tick: "slot_1", n_seal: "slot_2", g_twin: "slot_3", g_over: "home:floor", n_chip: "home:floor" };
      s.seen = { awake: true, lastStatus: "stand_bridge" };
      s.island = "exit";
    } else if (id === "7") {
      s.at = { foot: "up_foot", body: "up_body", head: "up_head", bag: "home:floor" };
      s.on = { latch_down: true };
      s.seen = { awakeUp: true, lastStatus: "lift_upper" };
      s.island = "exit";
    } else if (id === "8") {
      s.at = { foot: "slot_foot", body: "slot_body", head: "slot_head", g_foot: "pwr_foot", n_body: "pwr_body", g_head: "pwr_head", bad_stone: "home:floor" };
      s.seen = { awake: true, lastStatus: "stand_bridge" };
      s.island = "exit";
    }
    return s;
  }

  /* ── 文字摘要（無網頁名詞） ── */
  function describe(state) {
    const room = state && ROOMS[state.room];
    if (!room) return "";
    if (solved(state)) return `${room.name}：已過關。${room.hints.done}`;
    if (state.seen.wobble?.length) return `部件位置不對，巨人坐回去了，搖晃處：${state.seen.wobble.map(id => room.slots[id].label).join("、")}。`;
    if (state.seen.firstError) return `第一個錯處：${room.slots[state.seen.firstError.slot].label}（${state.seen.firstError.reason}）。`;
    return `${room.name}：${room.hints.start}`;
  }

  /* ── SVG 盤面圖產生器（同一檔上下兩幅：進房時、解開時） ── */
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function itemShapeSvg(item, cx, cy) {
    if (item.kind === "power") {
      const fill = item.stamp === "over" || item.stamp === "chip" ? "#b45309" : "#2563eb";
      if (item.shape === "round") {
        return `<circle cx="${cx}" cy="${cy}" r="18" fill="${fill}" stroke="#1e293b" stroke-width="2"/>` +
          `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="10" fill="#fff">${esc(item.motif)}</text>`;
      }
      const pts = item.stamp === "chip"
        ? `${cx - 17},${cy - 17} ${cx + 8},${cy - 17} ${cx + 17},${cy - 8} ${cx + 17},${cy + 17} ${cx - 17},${cy + 17}`
        : `${cx - 17},${cy - 17} ${cx + 17},${cy - 17} ${cx + 17},${cy + 17} ${cx - 17},${cy + 17}`;
      return `<polygon points="${pts}" fill="${fill}" stroke="#1e293b" stroke-width="2"/>` +
        `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="10" fill="#fff">${esc(item.motif)}</text>`;
    }
    if (item.kind === "glyph") {
      const fill = item.carved ? "#0f766e" : "#94a3b8";
      return `<rect x="${cx - 22}" y="${cy - 16}" width="44" height="32" rx="6" fill="${fill}" stroke="#1e293b" stroke-width="2"/>` +
        `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="10" fill="#fff">${esc(item.motif)}</text>`;
    }
    // body part
    return `<rect x="${cx - 24}" y="${cy - 16}" width="48" height="32" rx="5" fill="#7c6f64" stroke="#1e293b" stroke-width="2"/>` +
      `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="10" fill="#fef3c7">${esc(item.motif)}</text>`;
  }

  function renderPanel(room, state, title, offsetY) {
    const W = room.width;
    const parts = [];
    parts.push(`<g transform="translate(0,${offsetY})">`);
    parts.push(`<rect x="0" y="0" width="${W}" height="${ROOM_HEIGHT}" fill="#f5f1e8" stroke="#cbd5e1" stroke-width="2"/>`);
    parts.push(`<text x="20" y="28" font-size="16" font-weight="700" fill="#1e293b">${esc(room.id)}. ${esc(room.name)} — ${esc(title)}</text>`);
    parts.push(`<text x="20" y="48" font-size="12" fill="#475569">${esc(room.summary)}</text>`);

    // 地面與平台（標籤白字嵌於平台左側，避免與把手文字及控制線重疊）
    for (const isl of Object.values(room.islands)) {
      if (isl.isExit) continue;
      const lit = !isl.darkSlot || !!state.seen.birdLit?.[isl.darkSlot];
      const fill = lit ? "#475569" : "#cbd5e1";
      const txtCol = lit ? "#f8fafc" : "#334155";
      const dash = lit ? "" : ` stroke-dasharray="6,4"`;
      parts.push(`<rect x="${isl.x1}" y="${isl.y}" width="${isl.x2 - isl.x1}" height="20" rx="4" fill="${fill}" stroke="#1e293b" stroke-width="2"${dash}/>`);
      if (isl.darkSlot) {
        parts.push(`<text x="${Math.round((isl.x1 + isl.x2) / 2)}" y="${isl.y + 35}" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">${esc(isl.label)} y=${isl.y}${lit ? "" : "（暗）"}</text>`);
      } else {
        parts.push(`<text x="${isl.x1 + 10}" y="${isl.y + 14}" text-anchor="start" font-size="11" font-weight="600" fill="${txtCol}">${esc(isl.label)} y=${isl.y}${lit ? "" : "（暗）"}</text>`);
      }
    }

    // 連接與橋／跳躍路線箭頭
    for (const edge of room.edges) {
      if (edge.kind === "door") continue;
      const a = room.islands[edge.from];
      const b = room.islands[edge.to];
      if (a.y > b.y || (a.y === b.y && a.x1 < b.x1)) {
        const ax = Math.round((a.x1 + a.x2) / 2);
        const bx = Math.round((b.x1 + b.x2) / 2);
        const open = edge.open(state);
        const color = open ? "#16a34a" : "#94a3b8";
        parts.push(`<line x1="${ax}" y1="${a.y - 6}" x2="${bx}" y2="${b.y - 6}" stroke="${color}" stroke-width="2.5" stroke-dasharray="${open ? "none" : "6,5"}" marker-end="url(#arr-${open ? "g" : "n"})"/>`);
      }
    }

    // 第 4 房：報路鳥航線
    if (room.bird) {
      const startP = room.bird.start;
      parts.push(`<circle cx="${startP.x}" cy="${startP.y}" r="14" fill="#f59e0b" stroke="#78350f" stroke-width="2"/>`);
      parts.push(`<text x="${startP.x}" y="${startP.y + 4}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">鳥</text>`);
      let prev = startP;
      for (const wp of room.bird.nodes) {
        const lit = !!state.seen.birdLit?.[wp.slot];
        const col = lit ? "#0d9488" : "#94a3b8";
        parts.push(`<line x1="${prev.x}" y1="${prev.y}" x2="${wp.x}" y2="${wp.y}" stroke="${col}" stroke-width="2.5" stroke-dasharray="${lit ? "none" : "7,5"}" marker-end="url(#arr-${lit ? "g" : "n"})"/>`);
        parts.push(`<circle cx="${wp.x}" cy="${wp.y}" r="7" fill="${lit ? "#14b8a6" : "#e2e8f0"}" stroke="${col}" stroke-width="2"/>`);
        prev = wp;
      }
      parts.push(`<line x1="${prev.x}" y1="${prev.y}" x2="${room.bird.end.x}" y2="${room.bird.end.y}" stroke="${state.seen.birdLit?.slot_3 ? "#16a34a" : "#94a3b8"}" stroke-width="2.5" stroke-dasharray="${state.seen.birdLit?.slot_3 ? "none" : "7,5"}" marker-end="url(#arr-${state.seen.birdLit?.slot_3 ? "g" : "n"})"/>`);
    }

    // 第 7 房：門閂
    if (room.latchPoint) {
      const lp = room.latchPoint;
      const latched = !!state.on.latch_down;
      parts.push(`<rect x="${lp.x - 28}" y="${lp.y - (latched ? 2 : 28)}" width="56" height="44" rx="5" fill="${latched ? "#16a34a" : "#f97316"}" stroke="#1e293b" stroke-width="2"/>`);
      parts.push(`<text x="${lp.x}" y="${lp.y + (latched ? 24 : -2)}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${latched ? "已扣住" : "門閂"}</text>`);
      parts.push(`<line x1="${lp.x}" y1="${lp.y - 30}" x2="${lp.x}" y2="120" stroke="${latched ? "#16a34a" : "#94a3b8"}" stroke-width="2" stroke-dasharray="5,4"/>`);
    }

    // 把手控制線（把手在受控物正下方）
    for (const mech of Object.values(room.mechs)) {
      if (mech.controls && room.slots[mech.controls]) {
        const target = room.slots[mech.controls];
        parts.push(`<line x1="${mech.x}" y1="${mech.y - 20}" x2="${target.x}" y2="${target.y + 24}" stroke="#b45309" stroke-width="2" stroke-dasharray="4,3"/>`);
      } else if (mech.controls === "bird_perch" && room.bird) {
        parts.push(`<line x1="${mech.x}" y1="${mech.y - 20}" x2="${room.bird.start.x}" y2="${room.bird.start.y + 16}" stroke="#b45309" stroke-width="2" stroke-dasharray="4,3"/>`);
      }
    }

    // 凹槽
    for (const [slotId, sl] of Object.entries(room.slots)) {
      const open = sl.open(state);
      const occ = occupant(state, slotId);
      const stroke = sl.required ? "#d97706" : open ? "#334155" : "#94a3b8";
      const sw = sl.required ? 3.5 : 2;
      const dash = open ? "" : ` stroke-dasharray="5,4"`;
      const fill = open ? "#ffffff" : "#e2e8f0";
      if (sl.shape === "round") {
        parts.push(`<circle cx="${sl.x}" cy="${sl.y}" r="26" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`);
      } else {
        parts.push(`<rect x="${sl.x - 32}" y="${sl.y - 22}" width="64" height="44" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`);
      }
      if (occ) {
        parts.push(itemShapeSvg(room.items[occ], sl.x, sl.y));
      } else {
        parts.push(`<text x="${sl.x}" y="${sl.y + 4}" text-anchor="middle" font-size="10" fill="${open ? "#475569" : "#94a3b8"}">${esc(open ? sl.motif : "未開")}</text>`);
      }
      parts.push(`<text x="${sl.x}" y="${sl.y - 30}" text-anchor="middle" font-size="11" font-weight="600" fill="#1e293b">${esc(sl.label)}${sl.required ? "★" : ""}</text>`);
    }

    // 石堆 home（依物件數量動態放寬至 4 欄，避免 7 顆溢出）
    for (const isl of Object.values(room.islands)) {
      if (!isl.home) continue;
      const pile = Object.keys(room.items).filter(id => state.at[id] === "home:" + isl.id);
      const cols = pile.length > 6 ? 4 : 3;
      const rows = Math.max(1, Math.ceil(pile.length / cols));
      const bw = cols === 4 ? 148 : 116;
      const bh = 16 + rows * 20;
      const bx = isl.home.x - bw / 2;
      const by = isl.home.y - bh - 20;
      parts.push(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="8" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.5" stroke-dasharray="4,3"/>`);
      parts.push(`<text x="${isl.home.x}" y="${by - 5}" text-anchor="middle" font-size="10" font-weight="600" fill="#854d0e">石堆 (${pile.length})</text>`);
      pile.forEach((itemId, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const ix = bx + (col + 0.5) * (bw / cols);
        const iy = by + 18 + row * 20;
        parts.push(`<text x="${ix}" y="${iy + 3}" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">${esc(room.items[itemId].label.slice(0, 2))}</text>`);
      });
    }

    // 機關（把手／鈴，標籤置於平台下方避免重疊）
    for (const mech of Object.values(room.mechs)) {
      const col = mech.isReset ? "#64748b" : "#b45309";
      parts.push(`<circle cx="${mech.x}" cy="${mech.y - 14}" r="14" fill="${col}" stroke="#1e293b" stroke-width="2"/>`);
      parts.push(`<text x="${mech.x}" y="${mech.y - 10}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">${mech.type === "bell" ? "鈴" : "桿"}</text>`);
      parts.push(`<text x="${mech.x}" y="${mech.y + 34}" text-anchor="middle" font-size="11" font-weight="600" fill="#1e293b">${esc(mech.label)}</text>`);
    }

    // 出口門
    const ex = room.exitPoint;
    const isExitOpen = solved(state) || room.edges.some(e => e.to === room.exitIsland && e.open(state));
    parts.push(`<rect x="${ex.x - 26}" y="${ex.y - 68}" width="52" height="68" rx="18" fill="${isExitOpen ? "#16a34a" : "#7f1d1d"}" stroke="#1e293b" stroke-width="2.5"/>`);
    parts.push(`<text x="${ex.x}" y="${ex.y - 30}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${isExitOpen ? "開" : "鎖"}</text>`);
    parts.push(`<text x="${ex.x}" y="${ex.y - 76}" text-anchor="middle" font-size="11" fill="#1e293b">${esc(ex.label)}</text>`);

    // 玩家起點／目前位置（避開石堆框與出口門字樣）
    const pIsl = room.islands[state.island];
    const px = pIsl.isExit ? ex.x - 42 : pIsl.home ? pIsl.home.x + 62 : Math.round((pIsl.x1 + pIsl.x2) / 2);
    const py = pIsl.y - 10;
    parts.push(`<circle cx="${px}" cy="${py}" r="10" fill="#dc2626" stroke="#fff" stroke-width="2"/>`);
    parts.push(`<text x="${px}" y="${py + 4}" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">人</text>`);

    // 圖例
    parts.push(`<text x="${W - 20}" y="28" text-anchor="end" font-size="11" fill="#475569">★金框必填｜目的 ${room.destinationsCount}｜機關 ${room.mechanismsCount}｜物 ${room.itemsCount}</text>`);
    parts.push(`</g>`);
    return parts.join("\n");
  }

  function toSvg(roomId, state) {
    const id = normRoom(roomId);
    if (!id) return null;
    const room = ROOMS[id];
    const defs = `<defs>
  <marker id="arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 0 L 10 5 L 0 10 z" fill="#16a34a"/>
  </marker>
  <marker id="arr-n" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 0 L 10 5 L 0 10 z" fill="#94a3b8"/>
  </marker>
</defs>`;
    if (state) {
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${room.width}" height="${ROOM_HEIGHT}" viewBox="0 0 ${room.width} ${ROOM_HEIGHT}">\n${defs}\n${renderPanel(room, state, "目前狀態", 0)}\n</svg>\n`;
    }
    const init = start(id);
    const done = solveState(id);
    const totalH = ROOM_HEIGHT * 2 + 20;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${room.width}" height="${totalH}" viewBox="0 0 ${room.width} ${totalH}">\n${defs}\n${renderPanel(room, init, "進房時", 0)}\n${renderPanel(room, done, "解開時", ROOM_HEIGHT + 20)}\n</svg>\n`;
  }

  const api = {
    VERSION,
    ROOM_IDS,
    LIMITS,
    ROOMS,
    rooms: ROOMS,
    start,
    actions,
    apply,
    run,
    solved,
    save,
    load,
    location,
    stepCost,
    actionCostSec,
    solveState,
    describe,
    toSvg,
    traceBird,
    occupant,
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PuzzleGiant = api;
})(typeof globalThis === "object" ? globalThis : this);
