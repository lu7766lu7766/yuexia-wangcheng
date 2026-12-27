"use strict";

/* 石巨人之廳（第 1 章關 3）純邏輯模組：無 Phaser、無 DOM、無套件、無建置。
   瀏覽器端掛於 globalThis.PuzzleGiant；Node 測試可直接 require('./puzzle-giant.js')。
   涵蓋第 2、3、4、5、7、8 房；統一沿用共用狀態格式：
   { v: 1, room, island, hold, at, on, seen }
   - 所有物件（部件、動力石、刻紋石、素石）皆採「物件＋凹槽」。
   - 凹槽具 accepts(itemId, state) 與 open(state)；任何部件都能裝進任何部位槽，
     裝錯不會清掉其他部件，拉喚醒桿會坐回去並標出錯處。
   - 部位裝對才露出對應的動力槽。
   - 第 5、8 房採「共用壓力針＋胸口半截徽記」：兩圓槽相加落入綠區才過（無算式文字），
     單選最大顆（5）一定太超過而退回。
   - 第 4 房每座已亮平台皆有鳥鈴繩；放素石時鳥會飛過去窺見更遠處資訊（不點亮平台）。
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

  function checkBodySlots(room, state, giantKey) {
    const ids = bodySlotIds(room, giantKey);
    const wobble = [];
    for (const id of ids) {
      const occ = occupant(state, id);
      if (!occ || occ !== room.slots[id].want) wobble.push(id);
    }
    return { ok: wobble.length === 0, wobble };
  }

  /* 單槽動力檢查（第 3 房等非壓力針房） */
  function simplePowerSlotResult(room, state, slotId) {
    const sl = room.slots[slotId];
    const itemId = occupant(state, slotId);
    if (!itemId) {
      return sl.required ? { ok: false, reason: "missing_required" } : { ok: true, empty: true };
    }
    const item = room.items[itemId];
    if (item.shape !== sl.shape) return { ok: false, reason: "wrong_shape" };
    if (sl.wantStamp && item.stamp !== sl.wantStamp) return { ok: false, reason: "wrong_mark" };
    return { ok: true };
  }

  /* 共用壓力針＋胸口半截徽記檢查（第 5、8 房） */
  function pressureReading(room, state) {
    if (!room.gauge) return null;
    let sum = 0;
    let filled = 0;
    let wrongShape = null;
    for (const sid of room.gauge.slots) {
      const iid = occupant(state, sid);
      if (!iid) continue;
      const item = room.items[iid];
      if (item.shape !== "round") {
        if (!wrongShape) wrongShape = sid;
        continue;
      }
      filled++;
      sum += item.value || 0;
    }
    const { min, max } = room.gauge;
    return { sum, filled, min, max, wrongShape, inGreen: !wrongShape && filled === room.gauge.slots.length && sum >= min && sum <= max };
  }

  function checkPowerRoom(room, state) {
    const retained = [];
    let firstError = null;
    let gaugeInfo = null;

    if (room.gauge) {
      gaugeInfo = pressureReading(room, state);
      const sqId = room.gauge.emblemSlot;
      const sqSl = room.slots[sqId];
      const sqItemId = occupant(state, sqId);
      const sqItem = sqItemId ? room.items[sqItemId] : null;
      const sqOk = !!sqItem && sqItem.shape === "square" && !sqItem.chipped && sqItem.emblem === sqSl.wantEmblem;

      if (gaugeInfo.wrongShape) {
        firstError = { slot: gaugeInfo.wrongShape, reason: "wrong_shape" };
      } else if (gaugeInfo.sum > gaugeInfo.max) {
        firstError = { slot: room.gauge.slots[0], reason: "too_high", needle: gaugeInfo.sum };
      } else if (gaugeInfo.filled < room.gauge.slots.length) {
        firstError = {
          slot: room.gauge.slots.find(id => !occupant(state, id)) || room.gauge.slots[0],
          reason: gaugeInfo.filled === 0 ? "missing_required" : "too_low",
          needle: gaugeInfo.sum,
        };
      } else if (gaugeInfo.sum < gaugeInfo.min) {
        firstError = { slot: room.gauge.slots[0], reason: "too_low", needle: gaugeInfo.sum };
      } else {
        retained.push(...room.gauge.slots);
      }

      if (sqOk) {
        retained.push(sqId);
      } else if (!firstError) {
        if (!sqItem) firstError = { slot: sqId, reason: "missing_required" };
        else if (sqItem.shape !== "square") firstError = { slot: sqId, reason: "wrong_shape" };
        else if (sqItem.chipped) firstError = { slot: sqId, reason: "chipped" };
        else firstError = { slot: sqId, reason: "wrong_emblem" };
      }
      return { ok: !firstError, retained, firstError, gauge: gaugeInfo };
    }

    for (const id of powerSlotIds(room)) {
      const r = simplePowerSlotResult(room, state, id);
      if (!r.ok) {
        if (!firstError) firstError = { slot: id, reason: r.reason };
      } else if (!r.empty) {
        retained.push(id);
      }
    }
    return { ok: !firstError, retained, firstError, gauge: null };
  }

  function allPowerValid(room, state) {
    return checkPowerRoom(room, state).ok;
  }

  /* ── 第 4 房：報路鳥（從所在已亮平台起飛，素石會飛過去窺見遠處資訊） ── */
  function traceBird(room, state, fromIsland) {
    const waypoints = room.bird.nodes;
    const startIdx = Math.max(0, waypoints.findIndex(wp => wp.island === fromIsland));
    const startPos = room.bird.perches[fromIsland] || room.bird.start;
    const path = [{ x: startPos.x, y: startPos.y, label: "拉繩起飛", event: "takeoff" }];
    // 保留起飛樓層之前已點亮的暗台（前段必須本來就是亮的才站得上此層）
    const lit = {};
    for (let i = 0; i < startIdx; i++) {
      if (state.seen.birdLit?.[waypoints[i].slot]) lit[waypoints[i].slot] = true;
    }
    const scouted = [];
    let blocked = false;
    let firstIssue = null;

    for (let i = startIdx; i < waypoints.length; i++) {
      const wp = waypoints[i];
      const sl = room.slots[wp.slot];
      const occ = occupant(state, wp.slot);
      const item = occ ? room.items[occ] : null;

      if (!item) {
        path.push({ x: wp.x, y: wp.y, slot: wp.slot, label: "空位飛過", event: "fly_over" });
        if (!firstIssue) firstIssue = { slot: wp.slot, reason: "empty" };
        blocked = true;
        break;
      }
      if (!item.carved) {
        // 素石不點亮平台，但鳥會飛過去並停到更遠一處窺探資訊
        const nextTarget = waypoints[i + 1]
          ? { label: room.slots[waypoints[i + 1].slot].peekInfo, x: waypoints[i + 1].x, y: waypoints[i + 1].y }
          : { label: "對岸出口門", x: room.bird.end.x, y: room.bird.end.y };
        path.push({ x: wp.x, y: wp.y, slot: wp.slot, label: "飛過素石", event: "fly_over_blank" });
        path.push({ x: nextTarget.x, y: nextTarget.y, slot: wp.slot, label: `窺見：${nextTarget.label}`, event: "scout", peek: nextTarget.label });
        scouted.push({ fromSlot: wp.slot, peek: nextTarget.label });
        if (!firstIssue) firstIssue = { slot: wp.slot, reason: "blank_stone", peek: nextTarget.label };
        blocked = true;
        break;
      }
      if (blocked) break;
      if (item.glyph === sl.wantGlyph) {
        path.push({ x: wp.x, y: wp.y, slot: wp.slot, label: "停駐點亮", event: "stop" });
        lit[wp.slot] = true;
      } else {
        path.push({ x: wp.x, y: wp.y, slot: wp.slot, label: "紋樣不合停晃", event: "stop_wrong" });
        if (!firstIssue) firstIssue = { slot: wp.slot, reason: "wrong_glyph" };
        blocked = true;
        break;
      }
    }

    const reachedEast = !blocked && waypoints.every(wp => lit[wp.slot]);
    if (reachedEast) {
      path.push({ x: room.bird.end.x, y: room.bird.end.y, label: "抵達對岸", event: "arrive" });
    }
    const durationMs = Math.min(2000, Math.max(850, path.length * 320));
    return {
      kind: "bird_flight",
      fromIsland: fromIsland || room.startIsland,
      status: reachedEast ? "lit_all" : (scouted.length ? "scouted" : "stopped"),
      durationMs,
      path,
      lit,
      scouted,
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
      width: 1650,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "east",
      exitPoint: { x: 1480, y: 470, label: "對岸出口" },
      islands: {
        floor: { id: "floor", label: "西岸台", x1: 40, x2: 1190, y: 470, level: 0, home: { x: 590, y: 470 } },
        east:  { id: "east",  label: "東岸台", x1: 1360, x2: 1610, y: 470, level: 0, home: null },
      },
      edges: [
        { from: "floor", to: "east", kind: "bridge", dy: 0, open: s => !!s.seen.awake && checkBodySlots(ROOMS["2"], s).ok },
        { from: "east", to: "floor", kind: "bridge", dy: 0, open: s => !!s.seen.awake && checkBodySlots(ROOMS["2"], s).ok },
      ],
      items: {
        foot: { id: "foot", kind: "body", label: "腳石", motif: "foot", home: "floor", x: 400 },
        body: { id: "body", kind: "body", label: "身石", motif: "core", home: "floor", x: 495 },
        head: { id: "head", kind: "body", label: "頭石", motif: "crown", home: "floor", x: 590 },
      },
      slots: {
        slot_foot: { id: "slot_foot", kind: "body", label: "下槽", silhouette: "foot",  want: "foot", island: "floor", x: 715, y: 470, open: () => true, accepts: (it) => ROOMS["2"].items[it]?.kind === "body" },
        slot_body: { id: "slot_body", kind: "body", label: "中槽", silhouette: "core",  want: "body", island: "floor", x: 840, y: 470, open: () => true, accepts: (it) => ROOMS["2"].items[it]?.kind === "body" },
        slot_head: { id: "slot_head", kind: "body", label: "上槽", silhouette: "crown", want: "head", island: "floor", x: 970, y: 470, open: () => true, accepts: (it) => ROOMS["2"].items[it]?.kind === "body" },
      },
      mechs: {
        wake:  { id: "wake",  type: "lever", label: "喚醒桿", island: "floor", x: 1100, y: 470 },
        reset: { id: "reset", type: "bell",  label: "歸位鈴", island: "floor", x: 270, y: 470, isReset: true },
      },
      routes: [
        { from: [590, 470], to: [970, 470], label: "搬運" },
        { from: [1100, 470], to: [1480, 470], label: "巨人過谷" },
      ],
      solvedCheck: (s) => s.island === "east" && !!s.seen.awake && checkBodySlots(ROOMS["2"], s).ok,
      destinationsCount: 4,
      mechanismsCount: 1,
      itemsCount: 3,
      hints: {
        start: "部件外框一樣大，看浮雕與巨人伸手的位置。",
        done: "石巨人起身搭橋，順利越過深谷。",
      },
    },

    "3": {
      id: "3",
      name: "動力爐",
      tier: "learn",
      summary: "裝對身石露出兩個動力槽：金框圓槽必填，方槽選填。",
      width: 1400,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "exit",
      exitPoint: { x: 1330, y: 470, label: "石門出口" },
      islands: {
        floor: { id: "floor", label: "爐前廳", x1: 40, x2: 1360, y: 470, level: 0, home: { x: 550, y: 470 } },
        exit:  { id: "exit",  label: "門外",   x1: 1290, x2: 1360, y: 470, level: 0, home: null, isExit: true },
      },
      edges: [
        { from: "floor", to: "exit", kind: "door", dy: 0, open: s => !!s.seen.awake && s.at.body === "slot_body" && allPowerValid(ROOMS["3"], s) },
      ],
      items: {
        body:      { id: "body",      kind: "body",  label: "身石",   motif: "core", home: "floor", x: 370 },
        gauge:     { id: "gauge",     kind: "power", label: "三刻石", shape: "round",  value: 3, stamp: "tick3", home: "floor", x: 550 },
        gauge_alt: { id: "gauge_alt", kind: "power", label: "三刻石", shape: "round",  value: 3, stamp: "tick3", home: "floor", x: 465 },
        name:      { id: "name",      kind: "power", label: "日徽石", shape: "square", emblem: "sun", stamp: "seal", home: "floor", x: 640 },
      },
      slots: {
        slot_body:       { id: "slot_body",       kind: "body",  label: "中槽", silhouette: "core", want: "body", island: "floor", x: 740, y: 470, open: () => true, accepts: (it) => ROOMS["3"].items[it]?.kind === "body" },
        slot_gold_round: { id: "slot_gold_round", kind: "power", label: "圓槽", shape: "round",  wantStamp: "tick3", required: true,  island: "floor", x: 870, y: 470, parentSlot: "slot_body", parentWant: "body", open: s => s.at.body === "slot_body", accepts: (it) => ROOMS["3"].items[it]?.kind === "power" },
        slot_square:     { id: "slot_square",     kind: "power", label: "方槽", shape: "square", wantStamp: "seal",  required: false, island: "floor", x: 980, y: 470, parentSlot: "slot_body", parentWant: "body", open: s => s.at.body === "slot_body", accepts: (it) => ROOMS["3"].items[it]?.kind === "power" },
      },
      mechs: {
        wake:  { id: "wake",  type: "lever", label: "喚醒桿", island: "floor", x: 1130, y: 470 },
        reset: { id: "reset", type: "bell",  label: "歸位鈴", island: "floor", x: 270, y: 470, isReset: true },
      },
      routes: [
        { from: [550, 470], to: [870, 470], label: "填槽" },
        { from: [1130, 470], to: [1330, 470], label: "開門離開" },
      ],
      solvedCheck: (s) => s.island === "exit" && !!s.seen.awake && s.at.body === "slot_body" && allPowerValid(ROOMS["3"], s),
      destinationsCount: 4,
      mechanismsCount: 1,
      itemsCount: 4,
      hints: {
        start: "先放好中槽露出動力槽；金框的一定要裝。",
        done: "動力爐點亮，石門開啟。",
      },
    },

    "4": {
      id: "4",
      name: "報路鳥",
      tier: "hard",
      summary: "每座已亮平台都有鳥鈴繩；鳥只停刻紋石，飛過素石時會帶回遠處線索。",
      width: 1600,
      height: ROOM_HEIGHT,
      startIsland: "west",
      exitIsland: "exit",
      exitPoint: { x: 1560, y: 240, label: "高台出口" },
      bird: {
        start: { x: 336, y: 358 },
        end: { x: 1470, y: 190 },
        perches: {
          west:   { x: 336, y: 358 },
          step_1: { x: 1046, y: 243 },
          step_2: { x: 1216, y: 128 },
        },
        nodes: [
          { slot: "slot_1", island: "west",   x: 880, y: 368 },
          { slot: "slot_2", island: "step_1", x: 960, y: 253 },
          { slot: "slot_3", island: "step_2", x: 1120, y: 138 },
        ],
      },
      islands: {
        west:   { id: "west",   label: "下層起台", x1: 40,   x2: 1100, y: 470, level: 0, home: { x: 620, y: 470 } },
        step_1: { id: "step_1", label: "暗台一",   x1: 900,  x2: 1100, y: 355, level: 1, home: null, darkSlot: "slot_1" },
        step_2: { id: "step_2", label: "暗台二",   x1: 1050, x2: 1310, y: 240, level: 2, home: null, darkSlot: "slot_2" },
        east:   { id: "east",   label: "對岸台",   x1: 1310, x2: 1600, y: 240, level: 2, home: null, darkSlot: "slot_3" },
        exit:   { id: "exit",   label: "門外",     x1: 1500, x2: 1600, y: 240, level: 2, home: null, isExit: true },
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
        glyph_1: { id: "glyph_1", kind: "glyph", label: "足紋石", motif: "foot",  carved: true,  glyph: "foot",  home: "west", x: 620 },
        glyph_2: { id: "glyph_2", kind: "glyph", label: "核紋石", motif: "core",  carved: true,  glyph: "core",  home: "west", x: 695 },
        glyph_3: { id: "glyph_3", kind: "glyph", label: "冠紋石", motif: "crown", carved: true,  glyph: "crown", home: "west", x: 770 },
        blank_1: { id: "blank_1", kind: "glyph", label: "素石甲", motif: "blank", carved: false, glyph: null,    home: "west", x: 470 },
        blank_2: { id: "blank_2", kind: "glyph", label: "素石乙", motif: "blank", carved: false, glyph: null,    home: "west", x: 545 },
      },
      slots: {
        slot_1: { id: "slot_1", kind: "glyph", label: "石座一", silhouette: "foot",  wantGlyph: "foot",  peekInfo: "暗台一（中紋）", island: "west",   x: 880, y: 470, open: () => true, accepts: (it) => ROOMS["4"].items[it]?.kind === "glyph" },
        slot_2: { id: "slot_2", kind: "glyph", label: "石座二", silhouette: "core",  wantGlyph: "core",  peekInfo: "暗台二（上紋）", island: "step_1", x: 960, y: 355, open: s => !!s.seen.birdLit?.slot_1, accepts: (it) => ROOMS["4"].items[it]?.kind === "glyph" },
        slot_3: { id: "slot_3", kind: "glyph", label: "石座三", silhouette: "crown", wantGlyph: "crown", peekInfo: "對岸高台出口",   island: "step_2", x: 1120, y: 240, open: s => !!s.seen.birdLit?.slot_2, accepts: (it) => ROOMS["4"].items[it]?.kind === "glyph" },
      },
      mechs: {
        bell_w: { id: "bell_w", type: "bell", label: "鳥鈴繩", island: "west",   x: 370, y: 470, isBirdBell: true, controls: "bird_perch" },
        bell_1: { id: "bell_1", type: "bell", label: "鳥鈴繩", island: "step_1", x: 1070, y: 355, isBirdBell: true, controls: "bird_perch_1" },
        bell_2: { id: "bell_2", type: "bell", label: "鳥鈴繩", island: "step_2", x: 1240, y: 240, isBirdBell: true, controls: "bird_perch_2" },
        reset:  { id: "reset",  type: "bell", label: "歸位鈴", island: "west",   x: 260, y: 470, isReset: true },
      },
      routes: [
        { from: [336, 358], to: [880, 368], label: "起飛" },
        { from: [880, 368], to: [960, 253], label: "點亮" },
        { from: [960, 253], to: [1120, 138], label: "點亮" },
        { from: [1120, 138], to: [1470, 190], label: "抵達" },
      ],
      solvedCheck: (s) => s.island === "exit" &&
        s.at.glyph_1 === "slot_1" && s.at.glyph_2 === "slot_2" && s.at.glyph_3 === "slot_3" &&
        !!(s.seen.birdLit?.slot_1 && s.seen.birdLit?.slot_2 && s.seen.birdLit?.slot_3),
      destinationsCount: 4,
      mechanismsCount: 3,
      itemsCount: 5,
      hints: {
        start: "放上石塊後就在本層拉鈴繩；素石不點亮，但會飛去窺見下一處。",
        done: "三處刻紋全亮，報路鳥引出高台之路。",
      },
    },

    "5": {
      id: "5",
      name: "退件",
      tier: "hard",
      summary: "兩圓槽共推一根壓力針落入綠區，方槽對上胸口半截徽記。",
      width: 1480,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "exit",
      exitPoint: { x: 1420, y: 470, label: "石門出口" },
      gauge: {
        slots: ["slot_1", "slot_2"],
        emblemSlot: "slot_3",
        min: 5,
        max: 6,
        scaleMax: 8,
        cx: 1230,
        cy: 240,
        emblem: "sun",
      },
      islands: {
        floor: { id: "floor", label: "試爐廳", x1: 40, x2: 1440, y: 470, level: 0, home: { x: 690, y: 470 } },
        exit:  { id: "exit",  label: "門外",   x1: 1380, x2: 1440, y: 470, level: 0, home: null, isExit: true },
      },
      edges: [
        { from: "floor", to: "exit", kind: "door", dy: 0, open: s => !!s.seen.awake && allPowerValid(ROOMS["5"], s) },
      ],
      items: {
        g_2:    { id: "g_2",    kind: "power", label: "二刻石", shape: "round",  value: 2, home: "floor", x: 510 },
        g_3:    { id: "g_3",    kind: "power", label: "三刻石", shape: "round",  value: 3, home: "floor", x: 600 },
        g_5:    { id: "g_5",    kind: "power", label: "五刻石", shape: "round",  value: 5, home: "floor", x: 420 },
        n_ok:   { id: "n_ok",   kind: "power", label: "日徽石", shape: "square", emblem: "sun", chipped: false, home: "floor", x: 780 },
        n_chip: { id: "n_chip", kind: "power", label: "缺角石", shape: "square", emblem: "sun", chipped: true,  home: "floor", x: 690 },
      },
      slots: {
        slot_1: { id: "slot_1", kind: "power", label: "左圓槽", shape: "round",  required: true, island: "floor", x: 880, y: 470, open: () => true, accepts: (it) => ROOMS["5"].items[it]?.kind === "power" },
        slot_2: { id: "slot_2", kind: "power", label: "右圓槽", shape: "round",  required: true, island: "floor", x: 995, y: 470, open: () => true, accepts: (it) => ROOMS["5"].items[it]?.kind === "power" },
        slot_3: { id: "slot_3", kind: "power", label: "方槽",   shape: "square", required: true, wantEmblem: "sun", island: "floor", x: 1110, y: 470, open: () => true, accepts: (it) => ROOMS["5"].items[it]?.kind === "power" },
      },
      mechs: {
        wake:  { id: "wake",  type: "lever", label: "喚醒桿", island: "floor", x: 1230, y: 470 },
        reset: { id: "reset", type: "bell",  label: "歸位鈴", island: "floor", x: 270, y: 470, isReset: true },
      },
      routes: [
        { from: [690, 470], to: [995, 470], label: "填爐" },
        { from: [1230, 470], to: [1420, 470], label: "開門離開" },
      ],
      solvedCheck: (s) => s.island === "exit" && !!s.seen.awake && allPowerValid(ROOMS["5"], s),
      destinationsCount: 4,
      mechanismsCount: 1,
      itemsCount: 5,
      hints: {
        start: "看刻痕與指針綠區，也要核對胸口半截徽記；拉桿看哪裡退件。",
        done: "壓力針落綠區、徽記相合，石門開啟。",
      },
    },

    "7": {
      id: "7",
      name: "兩個巨人",
      tier: "mixed",
      summary: "部件共用：先組下方巨人壓下永久門閂，再拆件組上方巨人扛你上出口。",
      width: 1700,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "exit",
      exitPoint: { x: 1660, y: 240, label: "上層出口" },
      islands: {
        floor: { id: "floor", label: "工地底層", x1: 40,   x2: 1540, y: 470, level: 0, home: { x: 815, y: 470 } },
        upper: { id: "upper", label: "上層門台", x1: 1540, x2: 1700, y: 240, level: 2, home: null },
        exit:  { id: "exit",  label: "門外",     x1: 1640, x2: 1700, y: 240, level: 2, home: null, isExit: true },
      },
      edges: [
        { from: "upper", to: "floor", kind: "jump", dy: 230, open: () => true },
        { from: "upper", to: "exit",  kind: "door", dy: 0,   open: s => !!s.on.latch_down },
      ],
      items: {
        foot: { id: "foot", kind: "body", label: "腳石",   motif: "foot",  home: "floor", x: 730 },
        body: { id: "body", kind: "body", label: "身石",   motif: "core",  home: "floor", x: 815 },
        head: { id: "head", kind: "body", label: "頭石",   motif: "crown", home: "floor", x: 900 },
        bag:  { id: "bag",  kind: "body", label: "工具袋", motif: "hook",  home: "floor", x: 200 },
      },
      slots: {
        low_foot: { id: "low_foot", kind: "body", giant: "low", label: "下槽", silhouette: "foot",  want: "foot", island: "floor", x: 405, y: 470, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        low_body: { id: "low_body", kind: "body", giant: "low", label: "中槽", silhouette: "core",  want: "body", island: "floor", x: 520, y: 470, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        low_head: { id: "low_head", kind: "body", giant: "low", label: "上槽", silhouette: "crown", want: "head", island: "floor", x: 635, y: 470, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        up_foot:  { id: "up_foot",  kind: "body", giant: "up",  label: "下槽", silhouette: "foot",  want: "foot", island: "floor", x: 1000, y: 470, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        up_body:  { id: "up_body",  kind: "body", giant: "up",  label: "中槽", silhouette: "core",  want: "body", island: "floor", x: 1110, y: 470, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        up_head:  { id: "up_head",  kind: "body", giant: "up",  label: "上槽", silhouette: "crown", want: "head", island: "floor", x: 1220, y: 470, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
      },
      mechs: {
        wake_low: { id: "wake_low", type: "lever", label: "下喚醒桿", island: "floor", x: 295, y: 470, giant: "low" },
        wake_up:  { id: "wake_up",  type: "lever", label: "上喚醒桿", island: "floor", x: 1330, y: 470,  giant: "up" },
        reset:    { id: "reset",    type: "bell",  label: "歸位鈴",   island: "floor", x: 1440, y: 470, isReset: true },
      },
      latchPoint: { x: 176, y: 250, label: "門閂" },
      routes: [
        { from: [815, 470], to: [520, 470], label: "組下" },
        { from: [815, 470], to: [1110, 470], label: "移上" },
        { from: [1330, 470], to: [1590, 240], label: "扛上出口" },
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
      summary: "組對三部位露出動力槽；兩圓共推壓力針入綠區、方槽對半截徽記。",
      width: 1700,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "exit",
      exitPoint: { x: 1648, y: 240, label: "高廊出口" },
      gauge: {
        slots: ["pwr_foot", "pwr_head"],
        emblemSlot: "pwr_body",
        min: 5,
        max: 6,
        scaleMax: 8,
        cx: 1100,
        cy: 170,
        emblem: "sun",
      },
      islands: {
        floor: { id: "floor", label: "廳底",   x1: 40,   x2: 1420, y: 470, level: 0, home: { x: 445, y: 470 } },
        mid:   { id: "mid",   label: "工架",   x1: 915,  x2: 1290, y: 355, level: 1, home: null },
        east:  { id: "east",  label: "對岸廊", x1: 1420, x2: 1700, y: 240, level: 2, home: null },
        exit:  { id: "exit",  label: "門外",   x1: 1640, x2: 1700, y: 240, level: 2, home: null, isExit: true },
      },
      edges: [
        { from: "floor", to: "mid",  kind: "jump",   dy: -115, open: () => true },
        { from: "mid",   to: "floor", kind: "jump",  dy: 115,  open: () => true },
        { from: "mid",   to: "east", kind: "bridge", dy: -115, open: s => !!s.seen.awake && checkBodySlots(ROOMS["8"], s).ok && allPowerValid(ROOMS["8"], s) },
        { from: "east",  to: "mid",  kind: "bridge", dy: 115,  open: s => !!s.seen.awake && checkBodySlots(ROOMS["8"], s).ok && allPowerValid(ROOMS["8"], s) },
        { from: "east",  to: "exit", kind: "door",   dy: 0,    open: s => !!s.seen.awake && checkBodySlots(ROOMS["8"], s).ok && allPowerValid(ROOMS["8"], s) },
      ],
      items: {
        foot: { id: "foot", kind: "body",  label: "腳石",   motif: "foot",  home: "floor", x: 360 },
        body: { id: "body", kind: "body",  label: "身石",   motif: "core",  home: "floor", x: 445 },
        head: { id: "head", kind: "body",  label: "頭石",   motif: "crown", home: "floor", x: 530 },
        g_1:  { id: "g_1",  kind: "power", label: "一刻石", shape: "round",  value: 1, home: "floor", x: 985 },
        g_3:  { id: "g_3",  kind: "power", label: "三刻石", shape: "round",  value: 3, home: "floor", x: 1070 },
        g_4:  { id: "g_4",  kind: "power", label: "四刻石", shape: "round",  value: 4, home: "floor", x: 1155 },
        n_ok: { id: "n_ok", kind: "power", label: "日徽石", shape: "square", emblem: "sun", chipped: false, home: "floor", x: 1240 },
      },
      slots: {
        slot_foot: { id: "slot_foot", kind: "body", label: "下槽", silhouette: "foot",  want: "foot", island: "floor", x: 610, y: 470, open: () => true, accepts: (it) => ROOMS["8"].items[it]?.kind === "body" },
        slot_body: { id: "slot_body", kind: "body", label: "中槽", silhouette: "core",  want: "body", island: "floor", x: 720, y: 470, open: () => true, accepts: (it) => ROOMS["8"].items[it]?.kind === "body" },
        slot_head: { id: "slot_head", kind: "body", label: "上槽", silhouette: "crown", want: "head", island: "floor", x: 835, y: 470, open: () => true, accepts: (it) => ROOMS["8"].items[it]?.kind === "body" },
        pwr_foot:  { id: "pwr_foot",  kind: "power", label: "圓槽甲", shape: "round",  required: true, island: "mid", x: 980, y: 355, parentSlot: "slot_foot", parentWant: "foot", open: s => s.at.foot === "slot_foot", accepts: (it) => ROOMS["8"].items[it]?.kind === "power" },
        pwr_body:  { id: "pwr_body",  kind: "power", label: "方槽",   shape: "square", required: true, wantEmblem: "sun", island: "mid", x: 1100, y: 355, parentSlot: "slot_body", parentWant: "body", open: s => s.at.body === "slot_body", accepts: (it) => ROOMS["8"].items[it]?.kind === "power" },
        pwr_head:  { id: "pwr_head",  kind: "power", label: "圓槽乙", shape: "round",  required: true, island: "mid", x: 1220, y: 355, parentSlot: "slot_head", parentWant: "head", open: s => s.at.head === "slot_head", accepts: (it) => ROOMS["8"].items[it]?.kind === "power" },
      },
      mechs: {
        wake:  { id: "wake",  type: "lever", label: "喚醒桿", island: "floor", x: 1340, y: 470 },
        reset: { id: "reset", type: "bell",  label: "歸位鈴", island: "floor", x: 260, y: 470, isReset: true },
      },
      routes: [
        { from: [530, 470], to: [720, 470], label: "組身" },
        { from: [720, 470], to: [1100, 355], label: "填爐" },
        { from: [1340, 470], to: [1450, 240], label: "化身通道" },
      ],
      solvedCheck: (s) => s.island === "exit" && !!s.seen.awake && checkBodySlots(ROOMS["8"], s).ok && allPowerValid(ROOMS["8"], s),
      destinationsCount: 7,
      mechanismsCount: 1,
      itemsCount: 7,
      hints: {
        start: "裝對部位露出金框槽；兩圓共推壓力針進綠區，方槽對半截徽記。",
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
    return { v: VERSION, room: id, island: room.startIsland, hold: null, at, on: {}, seen };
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
    if (state.seen.needle !== undefined) return true;
    return false;
  }

  function actions(state) {
    const room = state && ROOMS[state.room];
    if (!room || solved(state)) return [];
    const list = [];
    const isl = room.islands[state.island];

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
      for (const [slotId, sl] of Object.entries(room.slots)) {
        if (sl.island !== state.island || !sl.open(state)) continue;
        if (occupant(state, slotId) !== null) continue;
        if (sl.accepts(state.hold, state)) list.push({ type: "put", id: slotId });
      }
      if (isl.home && state.at[state.hold] === "held") {
        list.push({ type: "drop", id: state.island });
      }
    }

    for (const [mechId, mech] of Object.entries(room.mechs)) {
      if (mech.island !== state.island) continue;
      if (mech.isReset) {
        if (isDirty(room, state)) list.push({ type: "use", id: mechId });
      } else {
        list.push({ type: "use", id: mechId });
      }
    }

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

  function location(state, action) {
    const room = ROOMS[state.room];
    const isl = room.islands[state.island];
    if (!action) return { x: isl.home ? isl.home.x : Math.round((isl.x1 + isl.x2) / 2), y: isl.y, level: isl.level, island: isl.id };
    if (action.type === "pick") {
      const loc = state.at[action.id];
      if (loc.startsWith("home:")) {
        const home = room.islands[loc.slice(5)].home;
        return { x: room.items[action.id].x ?? home.x, y: home.y, level: room.islands[loc.slice(5)].level, island: state.island };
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
      return { x: room.items[state.hold]?.x ?? home.x, y: home.y, level: room.islands[action.id].level, island: action.id };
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
    if (!action || action.type === "pick") return 0;
    if (action.type === "go") {
      const room = ROOMS[state.room];
      const edge = room.edges.find(e => e.from === state.island && e.to === action.id);
      return edge && edge.kind === "door" ? 1 : 0;
    }
    return 1;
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
    if (action.type === "use") return walkSec + (room.mechs[action.id].isReset ? DOOR_SEC : USE_SEC);
    if (action.type === "go") {
      const edge = room.edges.find(e => e.from === state.island && e.to === action.id);
      const floorSec = fromIsl.level !== dest.level ? FLOOR_CHANGE_SEC : 0;
      return walkSec + floorSec + (edge && edge.kind === "door" ? DOOR_SEC : 0);
    }
    return 0;
  }

  function clearClosedPowerSlots(room, nextAt) {
    for (const [slotId, sl] of Object.entries(room.slots)) {
      if (sl.kind === "power" && sl.parentSlot && nextAt[sl.parentWant] !== sl.parentSlot) {
        for (const [itemId, loc] of Object.entries(nextAt)) {
          if (loc === slotId) nextAt[itemId] = "home:" + room.items[itemId].home;
        }
      }
    }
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
      if (room.slots[fromLoc]) {
        delete next.seen.awake;
        delete next.seen.wobble;
        delete next.seen.firstError;
        delete next.seen.lastStatus;
        delete next.seen.needle;
        if (room.slots[fromLoc].giant === "low") delete next.seen.awakeLow;
        if (room.slots[fromLoc].giant === "up") delete next.seen.awakeUp;
        clearClosedPowerSlots(room, next.at);
      }
      if (room.bird && room.slots[fromLoc]) {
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
        delete next.seen.scouted;
      }
      return next;
    }

    if (action.type === "put") {
      next.at[next.hold] = action.id;
      next.hold = null;
      delete next.seen.wobble;
      delete next.seen.firstError;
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
        fresh.on = { ...state.on };
        fresh.lastRun = {
          kind: "reset", status: "reset", durationMs: 800,
          path: [{ x: mech.x, y: mech.y, label: "歸位", event: "reset" }],
        };
        return fresh;
      }

      if (mech.isBirdBell) {
        const flight = traceBird(room, next, mech.island);
        next.seen.birdLit = flight.lit;
        next.seen.lastStatus = flight.status;
        next.seen.firstError = flight.firstError;
        next.seen.scouted = flight.scouted;
        next.lastRun = flight;
        return next;
      }

      if (state.room === "7") {
        const giantKey = mech.giant;
        const bodyRes = checkBodySlots(room, next, giantKey);
        if (!bodyRes.ok) {
          next.seen.wobble = bodyRes.wobble;
          next.seen.lastStatus = "sit_back";
          delete next.seen[giantKey === "low" ? "awakeLow" : "awakeUp"];
          next.lastRun = {
            kind: "giant_wake", giant: giantKey, status: "sit_back", wobble: bodyRes.wobble, durationMs: 1100,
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
            kind: "giant_wake", giant: "low", status: "press_latch", durationMs: 1200,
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
            kind: "giant_wake", giant: "up", status: "lift_upper", durationMs: 1200,
            path: [
              { x: 930, y: 355, label: "上巨人起身", event: "stand" },
              { x: 1020, y: 240, label: "扛上門台", event: "lift" },
            ],
          };
        }
        return next;
      }

      const bIds = bodySlotIds(room);
      if (bIds.length > 0) {
        const bodyRes = checkBodySlots(room, next);
        if (!bodyRes.ok) {
          next.seen.wobble = bodyRes.wobble;
          next.seen.lastStatus = "sit_back";
          delete next.seen.awake;
          delete next.seen.firstError;
          next.lastRun = {
            kind: "giant_wake", status: "sit_back", wobble: bodyRes.wobble, durationMs: 1100,
            path: bodyRes.wobble.map(id => ({ x: room.slots[id].x, y: room.slots[id].y, label: "晃動坐回", event: "wobble" })),
          };
          return next;
        }
      }
      delete next.seen.wobble;

      const pIds = powerSlotIds(room);
      if (pIds.length > 0) {
        const pRes = checkPowerRoom(room, next);
        if (pRes.gauge) next.seen.needle = pRes.gauge.sum;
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
            needle: pRes.gauge ? pRes.gauge.sum : undefined,
            durationMs: 950,
            path: pRes.gauge && (pRes.firstError.reason === "too_low" || pRes.firstError.reason === "too_high")
              ? [
                  { x: room.gauge.cx, y: room.gauge.cy, label: "壓力針移動", event: "needle", value: pRes.gauge.sum },
                  { x: room.gauge.cx, y: room.gauge.cy, label: pRes.firstError.reason === "too_high" ? "洩汽退回" : "壓力不夠", event: "error", reason: pRes.firstError.reason },
                ]
              : [{ x: errSl.x, y: errSl.y, label: "首個錯處亮起", event: "error", reason: pRes.firstError.reason }],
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
        needle: room.gauge ? pressureReading(room, next).sum : undefined,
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

    const on = {};
    const validOn = id === "7" ? ["latch_down"] : [];
    for (const [k, v] of Object.entries(record.on)) {
      if (!validOn.includes(k) || v !== true) return initial;
      on[k] = true;
    }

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

    const probe = { v: VERSION, room: id, island: record.island, hold: record.hold, at, on, seen };
    for (const itemId of itemKeys) {
      const loc = at[itemId];
      if (Object.hasOwn(room.slots, loc)) {
        const sl = room.slots[loc];
        if (!sl.open(probe) || !sl.accepts(itemId, probe)) return initial;
      }
    }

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
      s.at = { g_2: "slot_1", g_3: "slot_2", g_5: "home:floor", n_ok: "slot_3", n_chip: "home:floor" };
      s.seen = { awake: true, needle: 5, lastStatus: "stand_bridge" };
      s.island = "exit";
    } else if (id === "7") {
      s.at = { foot: "up_foot", body: "up_body", head: "up_head", bag: "home:floor" };
      s.on = { latch_down: true };
      s.seen = { awakeUp: true, lastStatus: "lift_upper" };
      s.island = "exit";
    } else if (id === "8") {
      s.at = { foot: "slot_foot", body: "slot_body", head: "slot_head", g_1: "pwr_foot", g_4: "pwr_head", g_3: "home:floor", n_ok: "pwr_body" };
      s.seen = { awake: true, needle: 5, lastStatus: "stand_bridge" };
      s.island = "exit";
    }
    return s;
  }

  function describe(state) {
    const room = state && ROOMS[state.room];
    if (!room) return "";
    if (solved(state)) return `${room.name}：已過關。${room.hints.done}`;
    if (state.seen.wobble?.length) return `部件位置不對，巨人坐回去了，搖晃處：${state.seen.wobble.map(id => room.slots[id].label).join("、")}。`;
    if (state.seen.firstError) {
      const r = state.seen.firstError.reason;
      const msg = r === "too_low" ? "太少" : r === "too_high" ? "太多" : r === "chipped" ? "缺角" : r;
      return `退件：${room.slots[state.seen.firstError.slot].label}（${msg}）。`;
    }
    return `${room.name}：${room.hints.start}`;
  }

  /* ── SVG 視覺圖示（只畫玩家看得到的形狀、刻痕、半截徽記、針與綠區，不洩漏空槽答案文字） ── */
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function glyphIcon(kind, cx, cy, col) {
    if (kind === "foot") {
      return `<path d="M${cx - 10},${cy + 8} h20 v-5 h-6 v-11 h-8 v11 h-6 z" fill="none" stroke="${col}" stroke-width="2"/>`;
    }
    if (kind === "core") {
      return `<polygon points="${cx},${cy - 10} ${cx + 10},${cy} ${cx},${cy + 10} ${cx - 10},${cy}" fill="none" stroke="${col}" stroke-width="2"/>`;
    }
    if (kind === "crown") {
      return `<path d="M${cx - 11},${cy + 7} L${cx - 11},${cy - 6} L${cx - 4},${cy} L${cx},${cy - 9} L${cx + 4},${cy} L${cx + 11},${cy - 6} L${cx + 11},${cy + 7} Z" fill="none" stroke="${col}" stroke-width="2"/>`;
    }
    if (kind === "hook") {
      return `<path d="M${cx - 6},${cy - 8} h12 v10 a6,6 0 0 1 -12,0" fill="none" stroke="${col}" stroke-width="2"/>`;
    }
    return "";
  }

  function halfEmblemSvg(cx, cy) {
    // 胸口露出的半截日紋徽記（左半圓＋三道短芒），讓玩家對照方槽要放的完整徽記
    return `<g>` +
      `<path d="M${cx},${cy - 10} A10,10 0 0 0 ${cx},${cy + 10} Z" fill="#f59e0b" stroke="#78350f" stroke-width="1.5"/>` +
      `<line x1="${cx - 13}" y1="${cy}" x2="${cx - 17}" y2="${cy}" stroke="#78350f" stroke-width="2"/>` +
      `<line x1="${cx - 9}" y1="${cy - 9}" x2="${cx - 13}" y2="${cy - 13}" stroke="#78350f" stroke-width="2"/>` +
      `<line x1="${cx - 9}" y1="${cy + 9}" x2="${cx - 13}" y2="${cy + 13}" stroke="#78350f" stroke-width="2"/>` +
      `</g>`;
  }

  function notchesSvg(count, cx, cy, col) {
    // 圓形刻度石上的刻痕（實體點／短線，不寫數字算式）
    const out = [];
    const r = 10;
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / count;
      const x1 = cx + Math.cos(ang) * (r - 2);
      const y1 = cy + Math.sin(ang) * (r - 2);
      out.push(`<circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="2.6" fill="${col}"/>`);
    }
    return out.join("");
  }

  function itemShapeSvg(item, cx, cy) {
    if (item.kind === "power") {
      if (item.shape === "round") {
        const fill = item.value === 5 ? "#1e40af" : "#2563eb";
        return `<circle cx="${cx}" cy="${cy}" r="18" fill="${fill}" stroke="#0f172a" stroke-width="2"/>` +
          notchesSvg(item.value || 3, cx, cy, "#fef08a");
      }
      const pts = item.chipped
        ? `${cx - 16},${cy - 16} ${cx + 6},${cy - 16} ${cx + 16},${cy - 6} ${cx + 16},${cy + 16} ${cx - 16},${cy + 16}`
        : `${cx - 16},${cy - 16} ${cx + 16},${cy - 16} ${cx + 16},${cy + 16} ${cx - 16},${cy + 16}`;
      const fill = item.chipped ? "#b45309" : "#d97706";
      return `<polygon points="${pts}" fill="${fill}" stroke="#0f172a" stroke-width="2"/>` +
        `<circle cx="${cx}" cy="${cy}" r="7" fill="#fef08a" stroke="#78350f" stroke-width="1.5"/>` +
        (item.chipped ? `<line x1="${cx + 6}" y1="${cy - 16}" x2="${cx + 16}" y2="${cy - 6}" stroke="#fef3c7" stroke-width="2.5"/>` : "");
    }
    if (item.kind === "glyph") {
      const fill = item.carved ? "#0f766e" : "#94a3b8";
      return `<rect x="${cx - 22}" y="${cy - 16}" width="44" height="32" rx="6" fill="${fill}" stroke="#1e293b" stroke-width="2"/>` +
        (item.carved ? glyphIcon(item.glyph, cx, cy, "#ecfeff") : "");
    }
    return `<rect x="${cx - 24}" y="${cy - 16}" width="48" height="32" rx="5" fill="#78716c" stroke="#1e293b" stroke-width="2"/>` +
      glyphIcon(item.motif, cx, cy, "#fef3c7");
  }

  function gaugeDialSvg(room, state) {
    const g = room.gauge;
    const pr = pressureReading(room, state);
    const { cx, cy, min, max, scaleMax } = g;
    const R = 48;
    const angFor = v => Math.PI - (Math.max(0, Math.min(scaleMax, v)) / scaleMax) * Math.PI;
    const pt = (v, rad) => {
      const a = angFor(v);
      return [cx + Math.cos(a) * rad, cy - Math.sin(a) * rad];
    };
    const [gx1, gy1] = pt(min, R);
    const [gx2, gy2] = pt(max, R);
    const [rx1, ry1] = pt(max, R);
    const [rx2, ry2] = pt(scaleMax, R);
    const [nx, ny] = pt(pr.sum, R - 8);
    const parts = [];
    // 管線從兩顆圓槽連到壓力表
    for (const sid of g.slots) {
      const sl = room.slots[sid];
      parts.push(`<line x1="${sl.x}" y1="${sl.y - 26}" x2="${cx}" y2="${cy}" stroke="#475569" stroke-width="3" stroke-dasharray="4,2"/>`);
    }
    // 錶盤半圓
    parts.push(`<path d="M${cx - R},${cy} A${R},${R} 0 0 1 ${cx + R},${cy} Z" fill="#fff" stroke="#1e293b" stroke-width="2.5"/>`);
    // 綠區弧
    parts.push(`<path d="M${gx1.toFixed(1)},${gy1.toFixed(1)} A${R},${R} 0 0 1 ${gx2.toFixed(1)},${gy2.toFixed(1)}" fill="none" stroke="#16a34a" stroke-width="8"/>`);
    // 過量紅區弧
    parts.push(`<path d="M${rx1.toFixed(1)},${ry1.toFixed(1)} A${R},${R} 0 0 1 ${rx2.toFixed(1)},${ry2.toFixed(1)}" fill="none" stroke="#dc2626" stroke-width="6"/>`);
    // 刻度（不寫算式，只畫刻痕）
    for (let i = 0; i <= scaleMax; i++) {
      const [x1, y1] = pt(i, R - 5);
      const [x2, y2] = pt(i, R + 1);
      parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#334155" stroke-width="1.5"/>`);
    }
    // 指針
    const needleCol = pr.inGreen ? "#16a34a" : pr.sum > max ? "#dc2626" : "#0f172a";
    parts.push(`<line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="${needleCol}" stroke-width="3.5" stroke-linecap="round"/>`);
    parts.push(`<circle cx="${cx}" cy="${cy}" r="5" fill="#1e293b"/>`);
    // 胸口半截徽記（畫在方槽右下方，不寫文字提示）
    const emSl = room.slots[g.emblemSlot];
    parts.push(halfEmblemSvg(emSl.x + 54, emSl.y));
    parts.push(`<text x="${emSl.x + 54}" y="${emSl.y + 24}" text-anchor="middle" font-size="9" fill="#78350f">半截徽</text>`);
    return parts.join("\n");
  }

  function renderPanel(room, state, title, offsetY) {
    const W = room.width;
    const parts = [];
    parts.push(`<g transform="translate(0,${offsetY})">`);
    parts.push(`<rect x="0" y="0" width="${W}" height="${ROOM_HEIGHT}" fill="#f5f1e8" stroke="#cbd5e1" stroke-width="2"/>`);
    parts.push(`<text x="20" y="28" font-size="16" font-weight="700" fill="#1e293b">${esc(room.id)}. ${esc(room.name)} — ${esc(title)}</text>`);
    parts.push(`<text x="20" y="48" font-size="12" fill="#475569">${esc(room.summary)}</text>`);

    for (const isl of Object.values(room.islands)) {
      if (isl.isExit) continue;
      const lit = !isl.darkSlot || !!state.seen.birdLit?.[isl.darkSlot];
      const fill = lit ? "#475569" : "#cbd5e1";
      const txtCol = lit ? "#f8fafc" : "#334155";
      const dash = lit ? "" : ` stroke-dasharray="6,4"`;
      parts.push(`<rect x="${isl.x1}" y="${isl.y}" width="${isl.x2 - isl.x1}" height="20" rx="4" fill="${fill}" stroke="#1e293b" stroke-width="2"${dash}/>`);
      if (isl.darkSlot) {
        parts.push(`<text x="${Math.round((isl.x1 + isl.x2) / 2)}" y="${isl.y + 36}" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">${esc(isl.label)} y=${isl.y}${lit ? "" : "（暗）"}</text>`);
      } else {
        parts.push(`<text x="${isl.x1 + 10}" y="${isl.y + 14}" text-anchor="start" font-size="11" font-weight="600" fill="${txtCol}">${esc(isl.label)} y=${isl.y}</text>`);
      }
    }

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

    if (room.latchPoint) {
      const lp = room.latchPoint;
      const latched = !!state.on.latch_down;
      parts.push(`<rect x="${lp.x - 28}" y="${lp.y - (latched ? 2 : 28)}" width="56" height="44" rx="5" fill="${latched ? "#16a34a" : "#f97316"}" stroke="#1e293b" stroke-width="2"/>`);
      parts.push(`<text x="${lp.x}" y="${lp.y + (latched ? 24 : -2)}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${latched ? "已扣住" : "門閂"}</text>`);
      parts.push(`<line x1="${lp.x}" y1="${lp.y - 30}" x2="${lp.x}" y2="120" stroke="${latched ? "#16a34a" : "#94a3b8"}" stroke-width="2" stroke-dasharray="5,4"/>`);
    }

    // 把手控制線（鈴繩垂直向上連到鳥棲點；喚醒桿垂直向上連到受控物）
    for (const mech of Object.values(room.mechs)) {
      if (mech.controls && room.slots[mech.controls]) {
        const target = room.slots[mech.controls];
        parts.push(`<line x1="${mech.x}" y1="${mech.y - 20}" x2="${target.x}" y2="${target.y + 24}" stroke="#b45309" stroke-width="2" stroke-dasharray="4,3"/>`);
      } else if (mech.isBirdBell && room.bird) {
        const perch = room.bird.perches[mech.island] || room.bird.start;
        parts.push(`<line x1="${mech.x}" y1="${mech.y - 20}" x2="${perch.x}" y2="${perch.y + 10}" stroke="#b45309" stroke-width="2" stroke-dasharray="4,3"/>`);
      }
    }

    // 壓力表＋管線（第 5、8 房）
    if (room.gauge) {
      parts.push(gaugeDialSvg(room, state));
    }

    // 凹槽（空槽不寫「想要什麼」的文字提示，只畫輪廓／金框）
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
      } else if (open && sl.silhouette) {
        // 僅畫凹槽本身的陰刻輪廓，不標註答案文字
        parts.push(glyphIcon(sl.silhouette, sl.x, sl.y, "#cbd5e1"));
      }
      // 圓槽接管線時將標籤置於下方，避免被管線壓字
      const lblY = (room.gauge && sl.shape === "round") ? sl.y + 40 : sl.y - 30;
      parts.push(`<text x="${sl.x}" y="${lblY}" text-anchor="middle" font-size="11" font-weight="600" fill="#1e293b">${esc(sl.label)}${sl.required ? "★" : ""}</text>`);
    }

    // 石堆（單排緊湊實體石頭小圖示，高度僅 44px 不遮擋上方凹槽）
    for (const isl of Object.values(room.islands)) {
      if (!isl.home) continue;
      const pile = Object.keys(room.items).filter(id => state.at[id] === "home:" + isl.id);
      const cols = Math.max(1, pile.length);
      const cellW = pile.length > 5 ? 36 : 42;
      const bw = Math.max(96, cols * cellW + 12);
      const bh = 42;
      const trayCx = room.id === "4" ? isl.home.x - 18 : room.id === "8" ? 720 : isl.home.x;
      const bx = Math.max(isl.x1 + 8, Math.min(room.width - bw - 8, trayCx - bw / 2));
      const by = isl.home.y - bh - 24;
      parts.push(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="8" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.5" stroke-dasharray="4,3"/>`);
      parts.push(`<text x="${bx + 6}" y="${by - 4}" text-anchor="start" font-size="10" font-weight="600" fill="#854d0e">石堆 (${pile.length})</text>`);
      pile.forEach((itemId, idx) => {
        const ix = bx + 6 + (idx + 0.5) * cellW;
        const iy = by + bh / 2;
        parts.push(`<g transform="translate(${ix},${iy}) scale(0.66) translate(${-ix},${-iy})">${itemShapeSvg(room.items[itemId], ix, iy)}</g>`);
      });
    }

    // 機關（把手／鈴繩）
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

    // 玩家起點／目前位置
    const pIsl = room.islands[state.island];
    const px = pIsl.isExit ? ex.x - 42 : room.id === "4" && pIsl.id === "west" ? 110 : pIsl.home ? Math.min(room.width - 120, pIsl.home.x + 128) : Math.round((pIsl.x1 + pIsl.x2) / 2);
    const py = pIsl.y - 10;
    parts.push(`<circle cx="${px}" cy="${py}" r="10" fill="#dc2626" stroke="#fff" stroke-width="2"/>`);
    parts.push(`<text x="${px}" y="${py + 4}" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">人</text>`);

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
    pressureReading,
    occupant,
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PuzzleGiant = api;
})(typeof globalThis === "object" ? globalThis : this);
