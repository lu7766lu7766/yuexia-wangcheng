"use strict";
/* 回信室純邏輯模組（開門堆疊、石頭高度、平台可達圖、橋/閘/踏板/移台、追逐時間資料）：
   無 Phaser、無 DOM、無套件、無建置。
   網頁端載入時掛於 globalThis.PuzzleGates；Node 測試可直接 require('./puzzle-gates.js')。
   六房（2、3、4、5、7、8）統一採用有座標的平台與機關圖：
   - 房寬 ≤1700、高 540、地面 y=470、機關層 y ∈ [120, 470]
   - 石頭高度由目前開著的門堆疊決定；可達性一律由平台圖以單跳高差 ≤115px 即時計算
   - 一個把手只管一處，且位於受控物正下方；單趟動畫 ≤2.5 秒
   - 出口驗完整開關紀錄（必要的門都開過，且照反順序關完），初始全關不算通過 */
(function (root) {
  "use strict";

  const VERSION = 2;
  const ROOM_WIDTH_MAX = 1700;
  const ROOM_HEIGHT = 540;
  const GROUND_Y = 470;
  const MECH_Y_MIN = 120;
  const MECH_Y_MAX = 470;
  const MAX_JUMP_HEIGHT = 115;
  const MIN_HANDLE_DIST = 110;
  const MAX_TRIP_MS = 2500;
  const WALK_SPEED_PX = 240;     // 基準跑速（攻城師一般跑速）
  const ACTION_SEC = 0.35;       // 撥把手動作時間
  const FLOOR_CHANGE_SEC = 1.0;  // 換層另加 1.0 秒
  const SHAKE_MS = 400;          // 關錯第一次晃動演出
  const DOOR_ANIM_MS = 800;      // 石頭升降 / 浮起時間（設計稿：1 秒內到定高）
  const BRIDGE_ANIM_MS = 900;
  const GATE_ANIM_MS = 800;
  const PLAT_ANIM_MS = 900;
  const ROOM_IDS = Object.freeze([2, 3, 4, 5, 7, 8]);

  /* 三職業一般跑速（對照 game.js: speed * 80） */
  const CLASS_RUN_SPEEDS = Object.freeze({
    builder: 240,    // 攻城師：speed 3 * 80
    appraiser: 280,  // 鑑定師：speed 3.5 * 80
    mechanic: 320    // 架構師：speed 4 * 80
  });

  const TIER_LIMITS = Object.freeze({
    learn: Object.freeze({ label: "學", minSteps: 2, maxSteps: 4, maxRandomRate: 1.0, maxDestinations: 4, maxControls: 3 }),
    hard:  Object.freeze({ label: "難", minSteps: 5, maxSteps: 10, maxRandomRate: 0.15, maxDestinations: 6, maxControls: 5 }),
    mixed: Object.freeze({ label: "混", minSteps: 8, maxSteps: 16, maxRandomRate: 0.05, maxDestinations: 8, maxControls: 7 })
  });

  const DOOR_META = Object.freeze({
    moon:     Object.freeze({ label: "月門", emblem: "月", color: "#93c5fd" }),
    star:     Object.freeze({ label: "星門", emblem: "星", color: "#fde047" }),
    crescent: Object.freeze({ label: "新月門", emblem: "新月", color: "#a5b4fc" }),
    full:     Object.freeze({ label: "滿月門", emblem: "滿月", color: "#fcd34d" }),
    d1:       Object.freeze({ label: "新月門", emblem: "新月", color: "#a5b4fc" }),
    d2:       Object.freeze({ label: "星門", emblem: "星", color: "#fde047" }),
    d3:       Object.freeze({ label: "滿月門", emblem: "滿月", color: "#fcd34d" })
  });

  const deepClone = v => JSON.parse(JSON.stringify(v));
  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

  function normRoom(room) {
    const n = typeof room === "number" ? room : Number(String(room).replace(/^(?:gate|reply|r)-?/i, ""));
    return ROOM_IDS.includes(n) ? n : null;
  }
  /* 各房盤面資料：puzzle-gates-rooms.js */
  const { ROOMS } = (typeof module === "object" && module.exports ? require("./puzzle-gates-rooms.js") : root.PuzzleGatesRooms)({ GROUND_Y, GATE_ANIM_MS, BRIDGE_ANIM_MS, PLAT_ANIM_MS, CLASS_RUN_SPEEDS });

  /* --------------------------------------------------------------------------
     平台圖可達性計算（只看目前石頭高度、橋、閘門、移台與單跳高差 ≤115px）
     -------------------------------------------------------------------------- */
  function platePowered(room, state, plateId) {
    const p = room.plates[plateId];
    return !!p && state.openStack.includes(p.poweredByDoor);
  }

  function stoneStates(state) {
    const room = ROOMS[state.room];
    const out = {};
    for (const [doorId, door] of Object.entries(room.doors)) {
      const open = state.openStack.includes(doorId);
      for (const s of door.stones) {
        out[s.id] = {
          id: s.id,
          door: doorId,
          open,
          x: s.x,
          w: s.w,
          topY: open ? s.openY : s.closedY,
          bottomY: open ? s.openBottom : s.closedBottom,
          role: s.role,
          blocks: (open && !!s.blocksWhenOpen) || (!open && !!s.blocksWhenClosed),
          pressesPlate: open && s.pressesPlate ? s.pressesPlate : null
        };
      }
    }
    return out;
  }

  function edgePassable(room, state, edge) {
    if (edge.requiresOpen && !edge.requiresOpen.every(d => state.openStack.includes(d))) return false;
    if (edge.requiresClosed && !edge.requiresClosed.every(d => !state.openStack.includes(d))) return false;
    if (edge.requiresBridge && !state.bridges[edge.requiresBridge]) return false;
    if (edge.requiresGate && !state.gates[edge.requiresGate]) return false;
    if (edge.requiresPlatform && state.plats[edge.requiresPlatform.id] !== edge.requiresPlatform.pos) return false;
    return true;
  }

  function edgeHeightOk(room, edge, forward) {
    if (edge.kind === "platform") return true;
    const a = room.zones[forward ? edge.from : edge.to];
    const b = room.zones[forward ? edge.to : edge.from];
    const rise = a.y - b.y; // 正數代表往上跳
    return rise <= MAX_JUMP_HEIGHT;
  }

  /* 由目前站位計算所有可走／單跳到達的區段及最短步行路徑（供動畫與真實秒數計算） */
  function reachableZones(state) {
    const room = ROOMS[state.room];
    const dist = new Map([[state.zone, { cost: 0, walkPx: 0, floorChanges: 0, path: [state.zone] }]]);
    const queue = [state.zone];
    while (queue.length) {
      queue.sort((a, b) => dist.get(a).cost - dist.get(b).cost);
      const cur = queue.shift();
      const curInfo = dist.get(cur);
      const curZ = room.zones[cur];
      for (const e of room.edges) {
        if (!edgePassable(room, state, e)) continue;
        const moves = [];
        if (e.from === cur && edgeHeightOk(room, e, true)) moves.push(e.to);
        if (e.bidir && e.to === cur && edgeHeightOk(room, e, false)) moves.push(e.from);
        for (const nxt of moves) {
          const nxtZ = room.zones[nxt];
          const dx = Math.abs(nxtZ.x - curZ.x);
          const fc = nxtZ.floor !== curZ.floor ? 1 : 0;
          const stepCost = dx / WALK_SPEED_PX + fc * FLOOR_CHANGE_SEC;
          const prev = dist.get(nxt);
          if (!prev || curInfo.cost + stepCost < prev.cost - 1e-9) {
            dist.set(nxt, {
              cost: curInfo.cost + stepCost,
              walkPx: curInfo.walkPx + dx,
              floorChanges: curInfo.floorChanges + fc,
              path: curInfo.path.concat(nxt)
            });
            if (!queue.includes(nxt)) queue.push(nxt);
          }
        }
      }
    }
    return dist;
  }

  /* --------------------------------------------------------------------------
     API: start / solved / actions / apply / run / save / load / actionCostSec
     -------------------------------------------------------------------------- */
  function start(id) {
    const roomId = normRoom(id);
    if (!roomId) return null;
    const room = ROOMS[roomId];
    return {
      v: VERSION,
      room: roomId,
      zone: room.startZone,
      openStack: room.initialOpenStack.slice(),
      opened: room.initialOpened.slice(),
      closed: room.initialClosed.slice(),
      nestedPairs: [],
      bridges: deepClone(room.initialBridges),
      gates: deepClone(room.initialGates),
      plats: deepClone(room.initialPlats),
      wrongCloses: 0,
      wrongStreak: 0,
      highlightDoor: null,
      lastRun: null
    };
  }

  function hasNesting(state, outer, inner) {
    return state.nestedPairs.some(p => p[0] === outer && p[1] === inner);
  }

  function recordValidity(room, state) {
    const allOpened = room.requiredDoors.every(d => state.opened.includes(d));
    const allClosed = room.requiredDoors.every(d => state.closed.includes(d));
    const nestingOk = room.requiredNesting.every(([a, b]) => hasNesting(state, a, b));
    const stackEmpty = state.openStack.length === 0;
    const bridgesOk = Object.entries(room.bridges).every(([id, b]) => !b.permanent || !!state.bridges[id]);
    const gatesOk = Object.keys(room.gates).every(id => !!state.gates[id]);
    return allOpened && allClosed && nestingOk && stackEmpty && bridgesOk && gatesOk;
  }

  function solved(state) {
    const room = ROOMS[state?.room];
    if (!room) return false;
    if (!recordValidity(room, state)) return false;
    const reach = reachableZones(state);
    return reach.has(room.exitZone);
  }

  /* 目前還封著的上層區段（解開以後全部放行） */
  function sealedAreas(state) {
    const room = ROOMS[state?.room];
    if (!room?.seals || solved(state)) return [];
    const reach = reachableZones(state);
    return room.seals.filter(s => !reach.has(s.zone));
  }

  function handleByAction(room, action) {
    return room.handles.find(h => h.action === action) || null;
  }

  function actions(state) {
    const room = ROOMS[state?.room];
    if (!room || solved(state)) return [];
    const reach = reachableZones(state);
    const out = [];
    for (const h of room.handles) {
      if (!reach.has(h.zone)) continue;
      if (h.kind === "open") {
        if (!state.openStack.includes(h.target)) out.push(h.action);
      } else if (h.kind === "close") {
        /* 門有開才能去拉關門把手；若順序錯會晃動並提示最上層那道 */
        if (state.openStack.includes(h.target)) out.push(h.action);
      } else if (h.kind === "bridge") {
        const br = room.bridges[h.target];
        if (br.permanent && state.bridges[h.target]) continue;
        if (br.requiresPlate && !platePowered(room, state, br.requiresPlate)) continue;
        out.push(h.action);
      } else if (h.kind === "gate") {
        out.push(h.action);
      } else if (h.kind === "platform") {
        out.push(h.action);
      }
    }
    return out;
  }

  function buildRoutePoints(room, zonePath) {
    return zonePath.map(zid => {
      const z = room.zones[zid];
      return { zone: zid, x: z.x, y: z.y, floor: z.floor };
    });
  }

  function apply(state, action) {
    const room = ROOMS[state?.room];
    if (!room || !actions(state).includes(action)) return state;
    const reach = reachableZones(state);
    const h = handleByAction(room, action);
    const walkInfo = reach.get(h.zone);
    const next = deepClone(state);
    next.zone = h.zone;

    let anim = { kind: h.kind, target: h.target, outcome: "ok", durationMs: DOOR_ANIM_MS };
    if (h.kind === "open") {
      const d = h.target;
      const directOuter = next.openStack[next.openStack.length - 1];
      if (directOuter) {
        const isReq = room.requiredNesting.some(([a, b]) => a === directOuter && b === d);
        if (isReq && !hasNesting(next, directOuter, d)) {
          next.nestedPairs.push([directOuter, d]);
          next.nestedPairs.sort((p, q) =>
            (room.requiredDoors.indexOf(p[0]) - room.requiredDoors.indexOf(q[0])) ||
            (room.requiredDoors.indexOf(p[1]) - room.requiredDoors.indexOf(q[1])));
        }
      }
      next.openStack.push(d);
      if (!next.opened.includes(d)) {
        next.opened.push(d);
        next.opened.sort((a, b) => room.requiredDoors.indexOf(a) - room.requiredDoors.indexOf(b));
      }
      next.wrongStreak = 0;
      next.highlightDoor = null;
      anim = {
        kind: "open", target: d, outcome: "opened",
        durationMs: DOOR_ANIM_MS,
        stones: room.doors[d].stones.map(s => ({ id: s.id, fromY: s.closedY, toY: s.openY }))
      };
    } else if (h.kind === "close") {
      const d = h.target;
      const top = next.openStack[next.openStack.length - 1];
      if (top !== d) {
        next.wrongCloses += 1;
        next.wrongStreak = Math.min(2, next.wrongStreak + 1);
        next.highlightDoor = top;
        anim = {
          kind: "close", target: d,
          outcome: next.wrongStreak === 1 ? "wrong-shake" : "wrong-highlight",
          highlightDoor: top,
          durationMs: SHAKE_MS
        };
      } else {
        next.openStack.pop();
        if (!next.closed.includes(d)) {
          next.closed.push(d);
          next.closed.sort((a, b) => room.requiredDoors.indexOf(a) - room.requiredDoors.indexOf(b));
        }
        next.wrongStreak = 0;
        next.highlightDoor = null;
        anim = {
          kind: "close", target: d, outcome: "closed",
          durationMs: DOOR_ANIM_MS,
          stones: room.doors[d].stones.map(s => ({ id: s.id, fromY: s.openY, toY: s.closedY }))
        };
      }
    } else if (h.kind === "bridge") {
      const br = room.bridges[h.target];
      next.bridges[h.target] = br.permanent ? true : !next.bridges[h.target];
      next.wrongStreak = 0;
      next.highlightDoor = null;
      anim = {
        kind: "bridge", target: h.target,
        outcome: next.bridges[h.target] ? (br.permanent ? "latched" : "lowered") : "raised",
        durationMs: br.animMs
      };
    } else if (h.kind === "gate") {
      const g = room.gates[h.target];
      next.gates[h.target] = !next.gates[h.target];
      next.wrongStreak = 0;
      next.highlightDoor = null;
      anim = {
        kind: "gate", target: h.target,
        outcome: next.gates[h.target] ? "opened" : "closed",
        durationMs: g.animMs
      };
    } else if (h.kind === "platform") {
      const p = room.movingPlatforms[h.target];
      next.plats[h.target] = next.plats[h.target] === "a" ? "b" : "a";
      next.wrongStreak = 0;
      next.highlightDoor = null;
      anim = {
        kind: "platform", target: h.target,
        outcome: next.plats[h.target],
        from: next.plats[h.target] === "b" ? p.posA : p.posB,
        to: next.plats[h.target] === "b" ? p.posB : p.posA,
        durationMs: p.animMs
      };
    }

    const postReach = reachableZones(next);
    const exitPath = postReach.has(room.exitZone) && recordValidity(room, next) ? postReach.get(room.exitZone).path : [];
    next.lastRun = {
      action,
      walkPath: buildRoutePoints(room, walkInfo.path),
      exitPath: buildRoutePoints(room, exitPath),
      walkPx: walkInfo.walkPx,
      floorChanges: walkInfo.floorChanges,
      anim,
      durationMs: Math.min(MAX_TRIP_MS, anim.durationMs),
      pauseShadow: !!(room.chase?.pauseDuringCloseAnim && h.kind === "close" && anim.outcome === "closed")
    };
    if (exitPath.length) next.zone = room.exitZone;
    return next;
  }

  function run(state) {
    return state?.lastRun || null;
  }

  function actionCostSec(prevState, action, opts) {
    const room = ROOMS[prevState?.room];
    if (!room) return { totalSec: 0, walkSec: 0, floorSec: 0, actSec: 0, animSec: 0, nextZone: prevState?.zone };
    const h = handleByAction(room, action);
    if (!h) return { totalSec: 0, walkSec: 0, floorSec: 0, actSec: 0, animSec: 0, nextZone: prevState.zone };
    const speed = (opts && opts.speedPx) || WALK_SPEED_PX;
    const reach = reachableZones(prevState);
    const info = reach.get(h.zone);
    if (!info) return { totalSec: Infinity, walkSec: Infinity, floorSec: 0, actSec: 0, animSec: 0, nextZone: prevState.zone };
    const walkSec = info.walkPx / speed;
    const floorSec = info.floorChanges * FLOOR_CHANGE_SEC;
    const after = apply(prevState, action);
    const animSec = (after.lastRun?.durationMs || 0) / 1000;
    const exitWalkSec = after.lastRun?.exitPath?.length ? (reachableZones({ ...after, zone: h.zone }).get(room.exitZone)?.walkPx || 0) / speed : 0;
    return {
      totalSec: walkSec + floorSec + ACTION_SEC + animSec + exitWalkSec,
      walkSec: walkSec + exitWalkSec,
      floorSec,
      actSec: ACTION_SEC,
      animSec,
      nextZone: after.zone,
      pauseShadow: !!after.lastRun?.pauseShadow
    };
  }

  function save(state) {
    const room = ROOMS[state?.room];
    if (!room) return null;
    const out = {
      v: VERSION,
      r: state.room,
      z: state.zone,
      os: state.openStack.slice(),
      op: state.opened.slice(),
      cl: state.closed.slice(),
      np: state.nestedPairs.map(p => p.slice()),
      br: deepClone(state.bridges),
      gt: deepClone(state.gates),
      pl: deepClone(state.plats),
      ws: state.wrongStreak
    };
    return out;
  }

  function validDoorList(room, list) {
    return Array.isArray(list) && list.every(d => Object.hasOwn(room.doors, d)) && new Set(list).size === list.length;
  }

  function load(id, record) {
    const initial = start(id);
    if (!initial) return null;
    const room = ROOMS[initial.room];
    if (!isObj(record) || record.v !== VERSION || record.r !== initial.room) return initial;
    if (!Object.hasOwn(room.zones, record.z)) return initial;
    if (!validDoorList(room, record.os) || !validDoorList(room, record.op) || !validDoorList(room, record.cl)) return initial;
    if (!record.os.every(d => record.op.includes(d))) return initial;
    if (!record.cl.every(d => record.op.includes(d))) return initial;
    if (!Array.isArray(record.np) || !record.np.every(p => Array.isArray(p) && p.length === 2 &&
        Object.hasOwn(room.doors, p[0]) && Object.hasOwn(room.doors, p[1]) && p[0] !== p[1])) return initial;
    if (!isObj(record.br) || !isObj(record.gt) || !isObj(record.pl)) return initial;
    if (!Object.keys(room.bridges).every(k => typeof record.br[k] === "boolean")) return initial;
    if (!Object.keys(room.gates).every(k => typeof record.gt[k] === "boolean")) return initial;
    if (!Object.keys(room.movingPlatforms).every(k => record.pl[k] === "a" || record.pl[k] === "b")) return initial;
    if (!isInt(record.ws, 0, 2)) return initial;
    /* 驗證出口通過紀錄不可偽造 */
    const state = {
      ...initial,
      zone: record.z,
      openStack: record.os.slice(),
      opened: record.op.slice(),
      closed: record.cl.slice(),
      nestedPairs: record.np.map(p => p.slice()),
      bridges: Object.fromEntries(Object.keys(room.bridges).map(k => [k, record.br[k]])),
      gates: Object.fromEntries(Object.keys(room.gates).map(k => [k, record.gt[k]])),
      plats: Object.fromEntries(Object.keys(room.movingPlatforms).map(k => [k, record.pl[k]])),
      wrongStreak: record.ws,
      highlightDoor: record.ws >= 2 && record.os.length ? record.os[record.os.length - 1] : null
    };
    /* 若已經標示過關條件，但必備巢狀沒滿足，視為損壞資料 */
    if (record.z === room.exitZone && record.os.length === 0 && !recordValidity(room, state)) return initial;
    return state;
  }

  /* --------------------------------------------------------------------------
     第 8 房追逐餘裕計算（三職業一般跑速，支援固定基準速 0.7×240 與依職業比例 0.7×跑速）
     -------------------------------------------------------------------------- */
  function evaluateChase(actionList, job, opts) {
    const room = ROOMS[8];
    const chase = room.chase;
    const heroSpeed = CLASS_RUN_SPEEDS[job];
    if (!heroSpeed) throw new Error("未知職業：" + job);
    const scaled = !!(opts && opts.scaledShadow);
    const shadowSpeed = Math.round((scaled ? heroSpeed : chase.baseHeroSpeed) * chase.speedMul);
    const delay = (opts && opts.startDelaySec !== undefined) ? opts.startDelaySec : chase.startDelaySec;
    const extraDelaySec = (opts && opts.extraDelaySec) || 0;

    let state = start(8);
    let heroX = room.zones[state.zone].x;
    let shadowX = chase.shadowStartX;
    let elapsed = 0;
    let minGapPx = Infinity;
    const trace = [];

    function advance(sec, nextHeroX, pauseShadow, label) {
      elapsed += sec;
      const t0 = elapsed - sec;
      const t1 = elapsed;
      const chaseSec = pauseShadow ? 0 : Math.max(0, t1 - Math.max(t0, delay));
      shadowX += chaseSec * shadowSpeed;
      heroX = nextHeroX;
      const gap = heroX - shadowX;
      /* 墨影開始追逐後才計算最小間距（起跑等待期間不會抓人） */
      if (t1 > delay && gap < minGapPx) minGapPx = gap;
      trace.push({ label, t: Number(elapsed.toFixed(2)), heroX: Math.round(heroX), shadowX: Math.round(shadowX), gapPx: Math.round(gap), paused: pauseShadow });
    }

    if (extraDelaySec > 0) advance(extraDelaySec, heroX, false, "繞錯路延誤");

    for (const action of actionList) {
      const h = handleByAction(room, action);
      const reach = reachableZones(state);
      const info = reach.get(h.zone);
      if (!info) return { ok: false, reason: `無法到達 ${action}`, job, heroSpeed, shadowSpeed, minMarginSec: -Infinity, trace };
      const walkSec = info.walkPx / heroSpeed;
      const floorSec = info.floorChanges * FLOOR_CHANGE_SEC;
      if (walkSec + floorSec > 0) advance(walkSec + floorSec, room.zones[h.zone].x, false, `走到 ${h.label}`);
      const after = apply(state, action);
      const animSec = (after.lastRun?.durationMs || 0) / 1000;
      advance(ACTION_SEC, room.zones[h.zone].x, false, `按 ${h.label}`);
      advance(animSec, room.zones[h.zone].x, !!after.lastRun?.pauseShadow, `${h.label}演出`);
      if (after.lastRun?.exitPath?.length) {
        const endZ = room.zones[room.exitZone];
        const exitPx = Math.abs(endZ.x - room.zones[h.zone].x);
        advance(exitPx / heroSpeed, endZ.x, false, "衝出出口");
      }
      state = after;
    }

    if (!Number.isFinite(minGapPx)) minGapPx = heroX - shadowX;
    return {
      ok: minGapPx > 0 && solved(state),
      job, heroSpeed, shadowSpeed,
      totalSec: Number(elapsed.toFixed(2)),
      minGapPx: Math.round(minGapPx),
      minMarginSec: Number((minGapPx / shadowSpeed).toFixed(2)),
      endGapPx: Math.round(heroX - shadowX),
      trace
    };
  }

  /* --------------------------------------------------------------------------
     SVG 雙狀態盤面圖（上：進房時；下：關鍵中段）
     -------------------------------------------------------------------------- */
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function renderPanel(room, state, offsetY, title) {
    const out = [];
    const tx = y => y + offsetY;
    const stones = stoneStates(state);
    const reach = reachableZones(state);
    const avail = new Set(actions(state));
    out.push(`<g transform="translate(0,${offsetY})">`);
    out.push(`<rect x="0" y="0" width="${room.width}" height="${room.height}" fill="#141826" stroke="#2c3654" stroke-width="2"/>`);
    out.push(`<rect x="0" y="${MECH_Y_MIN}" width="${room.width}" height="${MECH_Y_MAX - MECH_Y_MIN}" fill="#1a2033" opacity="0.55"/>`);

    /* 標題列與橫樑燈（依開門先後亮） */
    const stackTxt = state.openStack.length ? state.openStack.map(d => room.doors[d].emblem).join(" → ") : "無";
    out.push(`<text x="20" y="30" fill="#ffe7a0" font-size="18" font-weight="bold">第 ${room.id} 房：${esc(room.name)}（${esc(TIER_LIMITS[room.tier].label)}）｜${esc(title)}</text>`);
    out.push(`<text x="20" y="54" fill="#a8bad8" font-size="12">${esc(room.summary)}　目前開著：${esc(stackTxt)}　站位：${esc(room.zones[state.zone].label)}</text>`);

    /* 橫樑燈列 */
    const lampStartX = room.width - Math.max(1, room.requiredDoors.length) * 58 - 20;
    out.push(`<rect x="${lampStartX - 12}" y="12" width="${room.requiredDoors.length * 58 + 20}" height="32" rx="6" fill="#232c45" stroke="#4c5c82"/>`);
    for (let i = 0; i < room.requiredDoors.length; i++) {
      const lx = lampStartX + i * 58;
      const openDoor = state.openStack[i];
      const fill = openDoor ? room.doors[openDoor].color : "#334155";
      const lbl = openDoor ? room.doors[openDoor].emblem : String(i + 1);
      out.push(`<circle cx="${lx + 16}" cy="28" r="11" fill="${fill}" stroke="#e2e8f0" stroke-width="1.5"/>`);
      out.push(`<text x="${lx + 16}" y="32" fill="#0f172a" font-size="9" font-weight="bold" text-anchor="middle">${esc(lbl)}</text>`);
    }

    /* 平台 */
    for (const p of room.platforms) {
      const fill = p.kind === "wall" ? "#475569" : (p.kind === "ledge" ? "#3b4766" : "#2f3954");
      const h = p.kind === "wall" ? 180 : 12;
      out.push(`<rect x="${p.x1}" y="${p.y}" width="${p.x2 - p.x1}" height="${h}" rx="3" fill="${fill}" stroke="#64748b" stroke-width="1.5"/>`);
    }

    /* 橋 */
    for (const [bid, br] of Object.entries(room.bridges)) {
      const down = !!state.bridges[bid];
      if (down) {
        out.push(`<rect x="${br.x1}" y="${br.y - 4}" width="${br.x2 - br.x1}" height="10" rx="2" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.5"/>`);
      } else {
        out.push(`<line x1="${br.x1}" y1="${br.y}" x2="${br.x2}" y2="${br.y}" stroke="#f59e0b" stroke-width="3" stroke-dasharray="8 6" opacity="0.65"/>`);
      }
      out.push(`<text x="${(br.x1 + br.x2) / 2}" y="${br.y - 12}" fill="#fde68a" font-size="10" text-anchor="middle">${esc(br.label)}${down ? "（已放）" : "（收起）"}</text>`);
    }

    /* 踏板 */
    for (const [pid, pl] of Object.entries(room.plates)) {
      const on = platePowered(room, state, pid);
      out.push(`<rect x="${pl.x - 32}" y="${pl.y - 6}" width="64" height="10" rx="3" fill="${on ? "#4ade80" : "#64748b"}" stroke="#f8fafc" stroke-width="1.2"/>`);
      out.push(`<text x="${pl.x}" y="${pl.y - 12}" fill="${on ? "#86efac" : "#cbd5e1"}" font-size="10" text-anchor="middle">${esc(pl.label)}${on ? "●" : "○"}</text>`);
    }

    /* 閘門 */
    for (const [gid, g] of Object.entries(room.gates)) {
      const open = !!state.gates[gid];
      const top = open ? g.y - 60 : g.y;
      const gh = open ? 60 : g.h;
      out.push(`<rect x="${g.x - 7}" y="${top}" width="14" height="${gh}" rx="2" fill="${open ? "#34d399" : "#f87171"}" opacity="${open ? "0.45" : "0.9"}" stroke="#f8fafc" stroke-width="1"/>`);
      out.push(`<text x="${g.x}" y="${g.y - 10}" fill="#fecaca" font-size="10" text-anchor="middle">${esc(g.label)}${open ? "（開）" : "（關）"}</text>`);
    }

    /* 移台 */
    for (const [pid, mp] of Object.entries(room.movingPlatforms)) {
      const pos = state.plats[pid] === "b" ? mp.posB : mp.posA;
      const lblY = pos.y <= 300 ? pos.y + 20 : pos.y - 14;
      out.push(`<line x1="${mp.posA.x}" y1="${mp.posA.y}" x2="${mp.posB.x}" y2="${mp.posB.y}" stroke="#c084fc" stroke-width="2" stroke-dasharray="4 4" opacity="0.6"/>`);
      out.push(`<rect x="${pos.x - mp.w / 2}" y="${pos.y - 8}" width="${mp.w}" height="12" rx="3" fill="#a855f7" stroke="#f3e8ff" stroke-width="1.5"/>`);
      out.push(`<text x="${pos.x}" y="${lblY}" fill="#e9d5ff" font-size="10" text-anchor="middle">${esc(mp.label)}(${state.plats[pid].toUpperCase()})</text>`);
    }

    /* 石頭 */
    for (const st of Object.values(stones)) {
      const door = room.doors[st.door];
      const h = Math.max(8, st.bottomY - st.topY);
      const y = st.bottomY === st.topY ? st.topY - 8 : st.topY;
      out.push(`<rect x="${st.x - st.w / 2}" y="${y}" width="${st.w}" height="${h}" rx="4" fill="${door.color}" opacity="${st.open ? "0.85" : "0.35"}" stroke="#f8fafc" stroke-width="1.5"/>`);
      out.push(`<text x="${st.x}" y="${y + Math.min(h / 2 + 4, 18)}" fill="#0f172a" font-size="10" font-weight="bold" text-anchor="middle">${esc(door.emblem)}</text>`);
    }

    /* 路線箭頭（定義 marker 於此群組外） */
    for (const e of room.edges) {
      const a = room.zones[e.from], b = room.zones[e.to];
      const ok = edgePassable(room, state, e);
      out.push(`<line x1="${a.x}" y1="${a.y - 26}" x2="${b.x}" y2="${b.y - 26}" stroke="${ok ? "#38bdf8" : "#64748b"}" stroke-width="2.5"${ok ? "" : ' stroke-dasharray="5 5"'} marker-end="url(#${ok ? "arrOn" : "arrOff"})" opacity="${ok ? "0.9" : "0.45"}"/>`);
    }

    /* 把手與其正上方的受控錨點牌 */
    for (const h of room.handles) {
      const canUse = avail.has(h.action);
      const fill = h.kind === "open" ? "#2563eb" : h.kind === "close" ? "#dc2626" : h.kind === "bridge" ? "#d97706" : h.kind === "gate" ? "#059669" : "#7c3aed";
      const doorInfo = room.doors[h.target];
      const plaqueLbl = doorInfo ? doorInfo.emblem : (h.kind === "bridge" ? "橋" : h.kind === "gate" ? "閘" : "台");
      const plaqueColor = doorInfo ? doorInfo.color : fill;
      const isOpen = doorInfo ? state.openStack.includes(h.target) : false;
      out.push(`<line x1="${h.anchorX}" y1="${h.anchorY + 14}" x2="${h.x}" y2="${h.y - 16}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.55"/>`);
      /* 受控物錨點徽牌（在把手正上方） */
      out.push(`<rect x="${h.anchorX - 18}" y="${h.anchorY - 14}" width="36" height="28" rx="6" fill="#1e293b" stroke="${plaqueColor}" stroke-width="${isOpen ? "2.5" : "1.5"}" opacity="${doorInfo && !isOpen ? "0.65" : "1"}"/>`);
      if (h.kind === "close") {
        out.push(`<line x1="${h.anchorX - 14}" y1="${h.anchorY + 10}" x2="${h.anchorX + 14}" y2="${h.anchorY - 10}" stroke="#f87171" stroke-width="1.5" opacity="0.8"/>`);
      }
      out.push(`<text x="${h.anchorX}" y="${h.anchorY + 4}" fill="${plaqueColor}" font-size="10" font-weight="bold" text-anchor="middle">${esc(plaqueLbl)}</text>`);
      /* 把手按鈕 */
      out.push(`<rect x="${h.x - 28}" y="${h.y - 16}" width="56" height="22" rx="5" fill="${fill}" stroke="${canUse ? "#fde047" : "#475569"}" stroke-width="${canUse ? "2.5" : "1.2"}" opacity="${canUse ? "1" : "0.55"}"/>`);
      out.push(`<text x="${h.x}" y="${h.y - 1}" fill="#ffffff" font-size="10" font-weight="bold" text-anchor="middle">${esc(h.label)}</text>`);
      if (h.kind === "close") {
        out.push(`<line x1="${h.x - 25}" y1="${h.y + 4}" x2="${h.x - 15}" y2="${h.y - 14}" stroke="#fef2f2" stroke-width="1.5" opacity="0.75"/>`);
      }
    }

    /* 起點、出口與玩家站位（玩家標記置於把手上方，避免遮字） */
    for (const z of Object.values(room.zones)) {
      if (z.isStart) {
        const sy = room.chase ? z.y + 28 : z.y + 18;
        out.push(`<circle cx="${z.x}" cy="${sy}" r="6" fill="#38bdf8"/>`);
        out.push(`<text x="${z.x}" y="${sy + 18}" fill="#bae6fd" font-size="10" text-anchor="middle">起點</text>`);
      } else if (z.isExit) {
        const ok = solved(state);
        out.push(`<rect x="${z.x - 24}" y="${z.y - 54}" width="48" height="54" rx="8" fill="${ok ? "#10b981" : "#334155"}" stroke="${ok ? "#d1fae5" : "#94a3b8"}" stroke-width="2"/>`);
        out.push(`<text x="${z.x}" y="${z.y - 24}" fill="#ffffff" font-size="11" font-weight="bold" text-anchor="middle">出口</text>`);
      }
      if (z.id === state.zone) {
        out.push(`<circle cx="${z.x}" cy="${z.y - 72}" r="8" fill="#fde047" stroke="#0f172a" stroke-width="2"/>`);
        out.push(`<text x="${z.x}" y="${z.y - 84}" fill="#fde047" font-size="9" font-weight="bold" text-anchor="middle">玩家</text>`);
      } else if (reach.has(z.id)) {
        out.push(`<circle cx="${z.x}" cy="${z.y - 26}" r="3" fill="#7dd3fc" opacity="0.8"/>`);
      }
    }

    /* 第 8 房追逐起點與安全點標示 */
    if (room.chase) {
      out.push(`<circle cx="${room.chase.shadowStartX}" cy="446" r="14" fill="#581c87" stroke="#e9d5ff" stroke-width="2"/>`);
      out.push(`<text x="${room.chase.shadowStartX + 4}" y="422" fill="#e9d5ff" font-size="10">墨影</text>`);
      for (const sp of room.chase.safePoints) {
        out.push(`<rect x="${sp.x - 16}" y="476" width="32" height="14" rx="3" fill="#0f766e" stroke="#99f6e4" stroke-width="1"/>`);
        out.push(`<text x="${sp.x}" y="486" fill="#ccfbf1" font-size="8" text-anchor="middle">安全</text>`);
      }
    }

    void tx;
    out.push(`</g>`);
    return out.join("\n");
  }

  function toSvg(state, midState) {
    const room = ROOMS[state?.room];
    if (!room) throw new Error("無法輸出 SVG：無效狀態");
    const panels = midState ? [
      { s: state, title: "進房時" },
      { s: midState, title: "關鍵中段" }
    ] : [{ s: state, title: "目前狀態" }];
    const gap = 16;
    const totalH = panels.length * room.height + (panels.length - 1) * gap;
    const lines = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${room.width}" height="${totalH}" viewBox="0 0 ${room.width} ${totalH}" font-family="sans-serif">`,
      `<defs>`,
      `<marker id="arrOn" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="#38bdf8"/></marker>`,
      `<marker id="arrOff" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="#64748b"/></marker>`,
      `</defs>`
    ];
    panels.forEach((p, idx) => {
      lines.push(renderPanel(room, p.s, idx * (room.height + gap), p.title));
    });
    lines.push(`</svg>`);
    return lines.join("\n");
  }

  const PuzzleGates = {
    VERSION, ROOM_WIDTH_MAX, ROOM_HEIGHT, GROUND_Y, MECH_Y_MIN, MECH_Y_MAX,
    MAX_JUMP_HEIGHT, MIN_HANDLE_DIST, MAX_TRIP_MS, WALK_SPEED_PX,
    ACTION_SEC, FLOOR_CHANGE_SEC, CLASS_RUN_SPEEDS, TIER_LIMITS, DOOR_META,
    ROOM_IDS, ROOMS,
    start, actions, apply, run, solved, save, load, actionCostSec,
    reachableZones, sealedAreas, stoneStates, platePowered, evaluateChase, toSvg
  };

  if (typeof module === "object" && module && module.exports) module.exports = PuzzleGates;
  root.PuzzleGates = PuzzleGates;
})(typeof globalThis !== "undefined" ? globalThis : this);
