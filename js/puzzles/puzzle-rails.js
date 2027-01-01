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
  /* 各房軌道資料：puzzle-rails-rooms.js */
  const { NUMBER_SETS, CITY_META, ROOM_GRAPHS, ROOM_DEFS, R4_ORDERS, R8_ORDERS, R4_CITY_ORDER, ROOM_NAMES_2 } = (typeof module === "object" && module.exports ? require("./puzzle-rails-rooms.js") : root.PuzzleRailsRooms)({  });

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
  /* 示意圖：puzzle-rails-draw.js */
  const { toSvg, formatBoard } = (typeof module === "object" && module.exports ? require("./puzzle-rails-draw.js") : root.PuzzleRailsDraw)({ ROOM_GRAPHS, ROOM_DEFS, getSet, litSegments, TRACK_Y_MIN, TRACK_Y_MAX });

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
