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
  /* 各房盤面資料：puzzle-giant-rooms.js */
  const { ROOMS } = (typeof module === "object" && module.exports ? require("./puzzle-giant-rooms.js") : root.PuzzleGiantRooms)({ ROOM_HEIGHT, checkBodySlots, allPowerValid });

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
  /* 示意圖：puzzle-giant-draw.js */
  const { toSvg } = (typeof module === "object" && module.exports ? require("./puzzle-giant-draw.js") : root.PuzzleGiantDraw)({ pressureReading, ROOM_HEIGHT, occupant, solved, normRoom, ROOMS, start, solveState });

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
