/* 地圖室純邏輯測試：2、3、4、5、7、8 房
   涵蓋：軌道圖「畫得出來」檢查、60 秒真實時間亂按率、步數區間、無卡死、存讀檔、三組題組、SVG 盤面圖輸出。
   執行：node tests/puzzle-rails.test.cjs */
"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Rails = require("../puzzle-rails.js");

const FORBID_WEB_TERMS = /瀏覽器|伺服器|請求|回應|網址|網域|DNS|狀態碼|HTML|標籤|HTTP|\bIP\b|\bURL\b/i;
const FORBID_STATUS_CODES = /\b(?:404|500|301|200)\b/;
const SVG_DIR = "/private/tmp/claude-501/-Users-lu7766-Documents-work-Jac-yuexia-wangcheng/1df01d45-ef4b-497d-a331-77f3a6343657/scratchpad/hallmap/rails-svg";

function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function segCross(a, b, c, d) {
  const ccw = (p1, p2, p3) => (p3.y - p1.y) * (p2.x - p1.x) - (p2.y - p1.y) * (p3.x - p1.x);
  const d1 = ccw(a, b, c), d2 = ccw(a, b, d), d3 = ccw(c, d, a), d4 = ccw(c, d, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function stateKey(s) {
  const saved = Rails.save(s);
  if (saved.r === 8) delete saved.fh;
  return JSON.stringify(saved);
}

function bfsShortest(room, setIndex) {
  const start = Rails.start(room, { setIndex });
  if (Rails.solved(start)) return { steps: 0, path: [] };
  const visited = new Set([stateKey(start)]);
  const queue = [{ state: start, steps: 0, path: [] }];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const act of Rails.actions(cur.state)) {
      const next = Rails.apply(cur.state, act);
      if (Rails.solved(next)) return { steps: cur.steps + 1, path: [...cur.path, act] };
      const k = stateKey(next);
      if (!visited.has(k)) { visited.add(k); queue.push({ state: next, steps: cur.steps + 1, path: [...cur.path, act] }); }
    }
  }
  return null;
}

function enumerateReachable(room, setIndex) {
  const start = Rails.start(room, { setIndex });
  const map = new Map([[stateKey(start), start]]);
  const queue = [start];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const act of Rails.actions(cur)) {
      const next = Rails.apply(cur, act);
      const k = stateKey(next);
      if (!map.has(k)) { map.set(k, next); queue.push(next); }
    }
  }
  return map;
}

function findDeadEnds(room, setIndex) {
  const reachable = enumerateReachable(room, setIndex);
  const reverseAdj = new Map();
  const solvedKeys = new Set();
  for (const [k, s] of reachable.entries()) {
    if (Rails.solved(s)) solvedKeys.add(k);
    for (const act of Rails.actions(s)) {
      const nk = stateKey(Rails.apply(s, act));
      if (!reverseAdj.has(nk)) reverseAdj.set(nk, []);
      reverseAdj.get(nk).push(k);
    }
  }
  const canSolve = new Set(solvedKeys);
  const queue = [...solvedKeys];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const prev of reverseAdj.get(cur) || []) {
      if (!canSolve.has(prev)) { canSolve.add(prev); queue.push(prev); }
    }
  }
  const deadEnds = [];
  for (const [k, s] of reachable.entries()) {
    if (!canSolve.has(k)) deadEnds.push({ key: k, state: s });
  }
  return { total: reachable.size, deadEnds };
}

function randomRealTime60s(room, setIndex, seed, trials) {
  const rng = makeRng(seed);
  const startPos = Rails.ROOM_DEFS[room].startPos;
  let wins = 0;
  for (let t = 0; t < trials; t++) {
    let s = Rails.start(room, { setIndex });
    let elapsed = 0;
    let pos = { x: startPos.x, floor: startPos.floor };
    while (elapsed < 60) {
      if (Rails.solved(s)) { wins++; break; }
      const acts = Rails.actions(s);
      if (!acts.length) break;
      const pick = acts[Math.floor(rng() * acts.length)];
      const cost = Rails.actionCostSec(s, pick, pos);
      if (elapsed + cost.totalSec > 60) break;
      elapsed += cost.totalSec;
      pos = cost.nextPos;
      s = Rails.apply(s, pick);
      if (Rails.solved(s)) { wins++; break; }
    }
  }
  return { wins, trials, rate: wins / trials };
}

test("基本規則：無網頁名詞、單畫面盤面上限、轉盤 ≤4 向、三組號碼不重複", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "puzzle-rails.js"), "utf8");
  assert.doesNotMatch(src.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ""), FORBID_WEB_TERMS, "puzzle-rails.js 不可含網頁名詞");
  const stringLiterals = src.match(/(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)/g) || [];
  for (const lit of stringLiterals) {
    assert.doesNotMatch(lit, FORBID_STATUS_CODES, `字串常值不可含狀態碼數字: ${lit}`);
  }
  assert.ok(!src.includes("R5_FREIGHT_TABLE") && !src.includes("R8_ROUTES"), "不可殘留對照表 R5_FREIGHT_TABLE / R8_ROUTES");

  for (const room of Rails.ROOM_IDS) {
    const def = Rails.ROOM_DEFS[room];
    assert.ok(def.roomWidth <= Rails.ROOM_WIDTH_MAX);
    assert.equal(def.roomHeight, Rails.ROOM_HEIGHT);
    assert.ok(def.turntableDirs <= 4);
    assert.ok(def.destinationCount <= def.maxDestinations);
    const operable = def.mechanisms.filter(m => !["lever", "bell"].includes(m.type));
    assert.equal(operable.length, def.operableCount);
    assert.ok(operable.length <= def.maxOperable);
  }
  assert.equal(Rails.NUMBER_SETS.length, 3);
  for (const ns of Rails.NUMBER_SETS) {
    const vals = Object.values(ns.cities);
    assert.equal(new Set(vals).size, vals.length);
    assert.ok(!vals.includes(ns.newWhiteTower));
  }
});

test("畫得出來檢查：每站入軌為 1、道岔兩出口不同終點、一個道岔只管一節點、交叉 ≤1、間距與平台、run 路徑相連", () => {
  for (const room of Rails.ROOM_IDS) {
    const g = Rails.ROOM_GRAPHS[room];
    const def = Rails.ROOM_DEFS[room];
    const nodes = Object.values(g.nodes);
    const emap = Object.fromEntries(g.edges.map(e => [e.id, e]));

    /* 所有節點在範圍內 */
    for (const n of nodes) {
      assert.ok(n.x >= 0 && n.x <= g.width, `房 ${room} 節點 ${n.id} x 越界`);
      assert.ok(n.y >= Rails.TRACK_Y_MIN && n.y <= Rails.TRACK_Y_MAX, `房 ${room} 節點 ${n.id} y=${n.y} 不在 [120,470]`);
    }

    /* 每站入軌數 === 1 */
    const stations = nodes.filter(n => n.kind === "station");
    for (const st of stations) {
      const inEdges = g.edges.filter(e => e.to === st.id || (e.bi && e.from === st.id));
      assert.equal(inEdges.length, 1, `房 ${room} 站 ${st.id} 入軌數 ${inEdges.length} ≠ 1`);
    }

    /* 站與站相距 ≥ 150px */
    for (let i = 0; i < stations.length; i++) {
      for (let j = i + 1; j < stations.length; j++) {
        const d = dist(stations[i], stations[j]);
        assert.ok(d >= Rails.MIN_STATION_DIST, `房 ${room} 站 ${stations[i].id}–${stations[j].id} 距離 ${d.toFixed(1)} < 150`);
      }
    }

    /* 道岔與轉盤：每個道岔兩出口不同終點，且一個 mech 只綁一個節點 */
    const mechToNode = new Map();
    for (const n of nodes) {
      if (n.kind === "switch" || n.kind === "turntable") {
        assert.ok(!mechToNode.has(n.mech), `房 ${room} 機關 ${n.mech} 不可重複控制多個節點`);
        mechToNode.set(n.mech, n.id);
        const targets = n.out.map(eid => {
          const e = emap[eid];
          assert.ok(e, `房 ${room} 節點 ${n.id} 出口 ${eid} 不存在`);
          return e.from === n.id ? e.to : e.from;
        });
        assert.equal(new Set(targets).size, targets.length, `房 ${room} 節點 ${n.id} 出口重複指向同一處`);
        if (n.kind === "switch") assert.equal(n.out.length, 2, `房 ${room} 道岔 ${n.id} 須有兩個出口`);
      }
    }

    /* 可按目標之間（不同節點）相距 ≥ 110px，且每個機關站位位於對應樓層平台上 */
    const clickables = def.mechanisms.filter(m => m.type !== "bell" && m.id !== "recall");
    for (let i = 0; i < clickables.length; i++) {
      for (let j = i + 1; j < clickables.length; j++) {
        const na = g.nodes[clickables[i].node], nb = g.nodes[clickables[j].node];
        if (na.id === nb.id) continue;
        const d = dist(na, nb);
        assert.ok(d >= Rails.MIN_MECH_DIST, `房 ${room} 機關 ${clickables[i].id}–${clickables[j].id} 距離 ${d.toFixed(1)} < 110`);
      }
    }
    for (const m of def.mechanisms) {
      assert.ok(g.platforms.some(p => p.floor === m.floor && m.x >= p.x1 && m.x <= p.x2), `房 ${room} 機關 ${m.id}(x=${m.x},F${m.floor}) 不在任何對應樓層平台上`);
    }

    /* 交叉數 ≤ 1 */
    let crossings = 0;
    for (let i = 0; i < g.edges.length; i++) {
      for (let j = i + 1; j < g.edges.length; j++) {
        const e1 = g.edges[i], e2 = g.edges[j];
        if (new Set([e1.from, e1.to, e2.from, e2.to]).size < 4) continue;
        if (segCross(g.nodes[e1.from], g.nodes[e1.to], g.nodes[e2.from], g.nodes[e2.to])) crossings++;
      }
    }
    assert.ok(crossings <= 1, `房 ${room} 軌段交叉數 ${crossings} > 1`);

    /* litSegments 與所有可達狀態的 run() 路徑每一步必須是相連軌段 */
    const reachable = enumerateReachable(room, 0);
    for (const s of reachable.values()) {
      const lit = Rails.litSegments(s);
      assert.ok(Array.isArray(lit.segments) && lit.nodes.length >= 1, `房 ${room} litSegments 缺資料`);
      for (const eid of lit.segments) assert.ok(emap[eid], `房 ${room} litSegments 含不存在的軌段 ${eid}`);
      const r = Rails.run(s);
      for (let i = 1; i < r.path.length; i++) {
        const prevId = r.path[i - 1].node, curId = r.path[i].node, eid = r.path[i].edge;
        const e = emap[eid];
        assert.ok(e, `房 ${room} run() 缺軌段 ${eid}`);
        assert.ok((e.from === prevId && e.to === curId) || (e.bi && e.to === prevId && e.from === curId), `房 ${room} run() 步驟 ${prevId}->${curId} 不符合軌段 ${eid}`);
      }
    }
  }
});

test("1. BFS 最短步數（含上限）與 60 秒真實時間亂按率（2000 次判定，20 次紀錄）", () => {
  console.log("\n=== 軌道圖版：BFS 最短步數與 60 秒真實時間亂按率表 ===");
  for (const room of Rails.ROOM_IDS) {
    const def = Rails.ROOM_DEFS[room];
    for (const setIndex of [0, 1, 2]) {
      const sol = bfsShortest(room, setIndex);
      assert.ok(sol, `第 ${room} 房 題組 ${setIndex} 找不到解`);
      assert.ok(sol.steps >= def.minSteps, `第 ${room} 房 題組 ${setIndex} 最短步數 ${sol.steps} < 下限 ${def.minSteps}`);
      assert.ok(sol.steps <= def.maxSteps, `第 ${room} 房 題組 ${setIndex} 最短步數 ${sol.steps} > 上限 ${def.maxSteps}`);
      const r20 = randomRealTime60s(room, setIndex, 20261227 + room * 100 + setIndex, 20);
      const r2000 = randomRealTime60s(room, setIndex, 99900 + room * 100 + setIndex, 2000);
      assert.ok(r2000.rate <= def.maxRandomRate, `第 ${room} 房 題組 ${setIndex} 2000 次亂按率 ${(r2000.rate * 100).toFixed(2)}% > ${(def.maxRandomRate * 100).toFixed(0)}%`);
      if (setIndex === 0) {
        console.log(
          `房 ${room} ${def.name} (${def.stage}) | 站 ${def.destinationCount}/${def.maxDestinations} | 機關 ${def.operableCount}/${def.maxOperable} | 轉盤 ${def.turntableDirs}向 | 最短 ${sol.steps} 步 [${def.minSteps}–${def.maxSteps}] | 20次 ${(r20.rate * 100).toFixed(0)}% (${r20.wins}/20) | 2000次 ${(r2000.rate * 100).toFixed(2)}% (${r2000.wins}/2000) | 門檻 ≤${(def.maxRandomRate * 100).toFixed(0)}%`
        );
      }
    }
  }
});

test("2. 三組題組各自無卡死，且單趟動畫 ≤2.5 秒", () => {
  for (const room of Rails.ROOM_IDS) {
    for (const setIndex of [0, 1, 2]) {
      assert.equal(findDeadEnds(room, setIndex).deadEnds.length, 0, `房 ${room} 題組 ${setIndex} 有卡死狀態`);
      for (const s of enumerateReachable(room, setIndex).values()) {
        assert.ok(Rails.run(s).durationMs <= Rails.MAX_TRIP_MS);
      }
    }
  }
});

test("3. apply 不可變性、存讀檔不重抽與壞資料安全退回", () => {
  for (const room of Rails.ROOM_IDS) {
    const s = Rails.start(room, { setIndex: 1 });
    const snap = JSON.stringify(s);
    for (const act of Rails.actions(s)) assert.notEqual(Rails.apply(s, act), s);
    assert.equal(JSON.stringify(s), snap);
    for (const setIndex of [0, 1, 2]) {
      const mid = Rails.apply(Rails.start(room, { setIndex }), Rails.actions(Rails.start(room, { setIndex }))[0]);
      const saved = Rails.save(mid);
      const loaded = Rails.load(saved);
      assert.equal(loaded.setIndex, setIndex);
      assert.deepEqual(Rails.save(loaded), saved);
      assert.deepEqual(Rails.save(Rails.load(JSON.stringify(saved))), saved);
    }
  }
  for (const bad of [null, undefined, 42, "bad", "{}", [], { v: 99, r: 2, n: 0 }, { v: 2, r: 2, n: 7 }, { v: 2, r: 2, n: 0, c: "sA", s1: 0, s2: 0, d: 1 }]) {
    const rec = Rails.load(bad, 3);
    assert.ok(Rails.ROOM_IDS.includes(rec.room));
    assert.equal(Rails.solved(rec), false);
  }
});

test("4. 專屬機制與錯誤路線：第 4 房同城錯房、第 5 房貨運燈、第 7 房亮線與循環、第 8 房冒牌站三線索", () => {
  /* 房 4：選白塔城(ttCity=2) 錯房(swW=0 藏書閣) */
  let s4 = Rails.apply(Rails.apply(Rails.start(4, { setIndex: 0 }), "turn:ttCity"), "turn:ttCity");
  s4 = Rails.apply(s4, "launch1");
  assert.equal(s4.atCity, "白塔城");
  const w4 = Rails.run(s4);
  assert.equal(w4.outcome, "wrong_room_same_city");
  assert.equal(w4.city, "白塔城");
  assert.equal(w4.room, "藏書閣");
  assert.deepEqual(Rails.actions(Rails.apply(s4, "launch2")), ["recall"]);

  /* 房 5：未看新號前貨運鎖住；看過後更新名冊且貨運亮燈 */
  let s5 = Rails.start(5, { setIndex: 0 }); // tt=1 貨運甲
  assert.equal(Rails.rosterView(s5).entries["白塔城"].no, 17);
  assert.equal(Rails.rosterView(s5).entries["白塔城"].stale, true);
  assert.ok(!Rails.actions(s5).includes("launch"));
  assert.equal(Rails.run(s5).outcome, "need_roster");
  s5 = Rails.apply(Rails.apply(s5, "turn:tt"), "turn:tt"); // tt=0 觀光
  s5 = Rails.apply(s5, "launch");
  assert.equal(s5.seenNewNo, true);
  assert.equal(s5.freightLit, true);
  assert.equal(Rails.rosterView(s5).entries["白塔城"].no, 29);
  s5 = Rails.apply(Rails.apply(s5, "recall"), "turn:tt"); // tt=1 貨運甲 swA=0 -> 舊白塔
  assert.equal(Rails.run(s5).outcome, "wrong");
  assert.equal(Rails.run(s5).stationNo, "17");

  /* 房 7：環形軌必停下回報；亮線隨開關改變；過谷開鎖返回 */
  const s7Loop = Rails.apply(Rails.apply(Rails.start(7, { setIndex: 0 }), "turn:ttW"), "turn:ttW");
  assert.equal(Rails.run(s7Loop).loop, true);
  assert.equal(Rails.apply(s7Loop, "launchW").loopCount, 1);
  let s7 = Rails.apply(Rails.apply(Rails.start(7, { setIndex: 0 }), "turn:ttW"), "flip:swW");
  assert.equal(Rails.litSegments(s7).westConnected, true);
  s7 = Rails.apply(s7, "launchW");
  assert.equal(s7.player, "east");
  s7 = Rails.apply(Rails.apply(s7, "turn:ttE"), "turn:ttE"); // ttE=1 -> swE
  s7 = Rails.apply(s7, "flip:swE"); // swE=0 -> latch
  assert.equal(Rails.litSegments(s7).eastToLatch, true);
  s7 = Rails.apply(s7, "launchE");
  s7 = Rails.apply(s7, "pull:latchE");
  s7 = Rails.apply(s7, "returnDockE");
  s7 = Rails.apply(s7, "flip:swE"); // swE=1 -> chasm return
  assert.equal(Rails.litSegments(s7).eastReturnOpen, true);
  s7 = Rails.apply(s7, "launchE");
  assert.equal(Rails.solved(s7), true);

  /* 房 8：冒牌站三線索一致（2 同尾不同城 + 2 換最後一段），錯路觸發 fake 事件且不補橋 */
  const g8 = Rails.ROOM_GRAPHS[8];
  const stns8 = Object.values(g8.nodes).filter(n => n.kind === "station");
  const fakeSame = stns8.filter(n => n.fakeKind === "same-tail");
  const fakeTail = stns8.filter(n => n.fakeKind === "wrong-owner");
  assert.equal(fakeSame.length, 2);
  assert.equal(fakeTail.length, 2);
  const targetsByBranch = { "fake-same-1": "白塔城", "true-white": "白塔城", "fake-tail-1": "白塔城", "fake-same-2": "金獅港", "true-lion": "金獅港", "fake-tail-2": "銀月村", "true-moon": "銀月村" };
  for (const st of stns8) {
    const check = Rails.verifyStationClues(st, targetsByBranch[st.id]);
    assert.equal(check.consistent, true, `房 8 站點 ${st.id} 三線索不一致`);
    if (st.fake) { assert.equal(check.badgeOk, false); assert.equal(check.trackColorOk, false); assert.equal(check.signOk, false); }
  }
  const s8Fake = Rails.apply(Rails.start(8, { setIndex: 0 }), "turn:tt"); // tt=0, swA1=0 -> fake-same-1
  assert.equal(Rails.run(s8Fake).outcome, "fake");
  assert.equal(Rails.apply(s8Fake, "launch").bridge, 0);
  assert.deepEqual(Rails.actions(Rails.apply(s8Fake, "launch")), ["recall"]);
});

test("5. 輸出六房 SVG 盤面圖到指定檢視資料夾", () => {
  fs.mkdirSync(SVG_DIR, { recursive: true });
  for (const room of Rails.ROOM_IDS) {
    const svg = Rails.toSvg(Rails.start(room, { setIndex: 0 }));
    assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>"));
    fs.writeFileSync(path.join(SVG_DIR, `room-${room}.svg`), svg, "utf8");
  }
});
