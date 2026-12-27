/* 回信室純邏輯測試：2、3、4、5、7、8 房
   執行：~/.nvm/versions/node/v24.12.0/bin/node --test tests/puzzle-gates.test.cjs */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const Gates = require("../puzzle-gates.js");

const FORBID_WEB_TERMS = /瀏覽器|伺服器|請求|回應|網址|網域|DNS|狀態碼|HTML|標籤|HTTP|\bIP\b|\bURL\b/i;
const SVG_DIR = "/private/tmp/claude-501/-Users-lu7766-Documents-work-Jac-yuexia-wangcheng/1df01d45-ef4b-497d-a331-77f3a6343657/scratchpad/sortreply/gate-svg";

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

function stateKey(s) {
  const sv = Gates.save(s);
  sv.ws = 0;
  return JSON.stringify(sv);
}

function bfsRoom(roomId) {
  const init = Gates.start(roomId);
  const entries = new Map([[stateKey(init), init]]);
  const edges = new Map();
  const rev = new Map();
  const queue = [{ s: init, k: stateKey(init), steps: 0, path: [] }];
  let shortest = null;
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    if (!shortest && Gates.solved(cur.s)) {
      shortest = { steps: cur.steps, path: cur.path };
    }
    const acts = Gates.actions(cur.s);
    const list = [];
    for (const act of acts) {
      const next = Gates.apply(cur.s, act);
      const nk = stateKey(next);
      list.push({ act, nk });
      if (!rev.has(nk)) rev.set(nk, []);
      rev.get(nk).push(cur.k);
      if (!entries.has(nk)) {
        entries.set(nk, next);
        queue.push({ s: next, k: nk, steps: cur.steps + 1, path: cur.path.concat(act) });
      }
    }
    edges.set(cur.k, list);
  }
  return { entries, edges, rev, shortest };
}

function randomTrials60s(roomId, seed, trials) {
  const rng = makeRng(seed);
  const init = Gates.start(roomId);
  const cache = new Map();
  const get = s => {
    const sk = stateKey(s);
    if (!cache.has(sk)) {
      cache.set(sk, {
        solved: Gates.solved(s),
        list: Gates.actions(s).map(a => ({ a, cost: Gates.actionCostSec(s, a).totalSec, next: Gates.apply(s, a) }))
      });
    }
    return cache.get(sk);
  };
  let wins = 0;
  for (let i = 0; i < trials; i++) {
    let s = init;
    let elapsed = 0;
    while (elapsed < 60) {
      const entry = get(s);
      if (entry.solved) { wins += 1; break; }
      if (!entry.list.length) break;
      const pick = entry.list[Math.floor(rng() * entry.list.length)];
      if (elapsed + pick.cost > 60) break;
      elapsed += pick.cost;
      s = pick.next;
    }
  }
  return { wins, trials, rate: wins / trials };
}

function play(state, ...seq) {
  let s = state;
  for (const act of seq) {
    assert.ok(Gates.actions(s).includes(act), `房 ${s.room} 目前無法執行 ${act}（可選：${Gates.actions(s).join(", ")}）`);
    s = Gates.apply(s, act);
  }
  return s;
}

test("基本規範：瀏覽器載入、無網頁名詞、盤面上限、把手對齊與間距、單跳 ≤115px、交叉 ≤1", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "puzzle-gates.js"), "utf8");
  assert.doesNotMatch(src.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, "").replace(/url\(#/g, ""), FORBID_WEB_TERMS);
  const ctx = vm.createContext({});
  vm.runInContext(src, ctx);
  assert.equal(vm.runInContext("PuzzleGates.start(2).room", ctx), 2);

  for (const id of Gates.ROOM_IDS) {
    const r = Gates.ROOMS[id];
    const lim = Gates.TIER_LIMITS[r.tier];
    assert.ok(r.width <= Gates.ROOM_WIDTH_MAX, `房 ${id} 寬度超標`);
    assert.equal(r.height, Gates.ROOM_HEIGHT, `房 ${id} 高度非 540`);
    assert.equal(r.groundY, Gates.GROUND_Y, `房 ${id} 地面非 470`);
    assert.ok(r.destinationCount <= lim.maxDestinations, `房 ${id} 目的地超標`);
    assert.ok(r.operableCount <= lim.maxControls, `房 ${id} 可操作機關數 ${r.operableCount} > ${lim.maxControls}`);

    /* 把手彼此距離 ≥110px、位於機關層 y ∈ [120,470]、位於受控物正下方 */
    for (let i = 0; i < r.handles.length; i++) {
      const a = r.handles[i];
      assert.ok(a.y >= Gates.MECH_Y_MIN && a.y <= Gates.MECH_Y_MAX, `房 ${id} 把手 ${a.id} y=${a.y} 越界`);
      assert.ok(Math.abs(a.x - a.anchorX) <= 40, `房 ${id} 把手 ${a.id} 未在受控物正下方`);
      assert.ok(a.y >= a.anchorY, `房 ${id} 把手 ${a.id} 未在受控物下方`);
      for (let j = i + 1; j < r.handles.length; j++) {
        const b = r.handles[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        assert.ok(d >= Gates.MIN_HANDLE_DIST, `房 ${id} 把手 ${a.id}–${b.id} 間距 ${d.toFixed(1)} < 110`);
      }
    }

    /* 單跳高差 ≤115px */
    for (const e of r.edges) {
      if (e.kind === "jump") {
        const a = r.zones[e.from], b = r.zones[e.to];
        assert.ok(a.y - b.y <= Gates.MAX_JUMP_HEIGHT, `房 ${id} 跳躍 ${e.from}->${e.to} 高差 ${a.y - b.y} > 115`);
      }
    }

    /* 路線交叉 ≤1 */
    let crossings = 0;
    for (let i = 0; i < r.edges.length; i++) {
      for (let j = i + 1; j < r.edges.length; j++) {
        const e1 = r.edges[i], e2 = r.edges[j];
        if (new Set([e1.from, e1.to, e2.from, e2.to]).size < 4) continue;
        if (segCross(r.zones[e1.from], r.zones[e1.to], r.zones[e2.from], r.zones[e2.to])) crossings++;
      }
    }
    assert.ok(crossings <= 1, `房 ${id} 路線交叉數 ${crossings} > 1`);
  }
});

test("1–4. 六房 BFS 最短步數、亂按 60 秒 2000 次、無卡死、存讀檔往返、動畫 ≤2.5s", t => {
  const rows = [];
  for (const id of Gates.ROOM_IDS) {
    const r = Gates.ROOMS[id];
    const lim = Gates.TIER_LIMITS[r.tier];
    const { entries, rev, shortest } = bfsRoom(id);
    assert.ok(shortest, `房 ${id} 找不到解`);

    /* 所有可達狀態皆能到達解答（無軟鎖 / 死路） */
    const solvedKeys = new Set();
    for (const [k, s] of entries.entries()) {
      if (Gates.solved(s)) solvedKeys.add(k);
    }
    assert.ok(solvedKeys.size > 0);
    const canSolve = new Set(solvedKeys);
    const q = [...solvedKeys];
    for (let i = 0; i < q.length; i++) {
      for (const prev of rev.get(q[i]) || []) {
        if (!canSolve.has(prev)) { canSolve.add(prev); q.push(prev); }
      }
    }
    assert.equal(canSolve.size, entries.size, `房 ${id} 有 ${entries.size - canSolve.size} 個無法到達終點的狀態`);

    /* 存讀檔往返、不可變性、單趟動畫 ≤2.5s */
    for (const s of entries.values()) {
      const snap = JSON.stringify(s);
      for (const act of Gates.actions(s)) {
        const next = Gates.apply(s, act);
        assert.notEqual(next, s);
        const info = Gates.run(next);
        assert.ok(info.durationMs > 0 && info.durationMs <= Gates.MAX_TRIP_MS, `房 ${id} ${act} 動畫 ${info.durationMs}ms 超時`);
      }
      assert.equal(JSON.stringify(s), snap, `房 ${id} apply 改動到傳入物件`);
      const saved = Gates.save(s);
      const loaded = Gates.load(id, JSON.parse(JSON.stringify(saved)));
      assert.deepEqual(Gates.save(loaded), saved, `房 ${id} 存讀檔往返不一致`);
    }

    const r2000 = randomTrials60s(id, 20261227 + id * 131, 2000);
    rows.push(`房 ${id} ${r.name}(${lim.label}) | 可達 ${entries.size} | 最短 ${shortest.steps} 步 [${lim.minSteps}-${lim.maxSteps}] | 亂按 ${(r2000.rate * 100).toFixed(2)}% (${r2000.wins}/2000, 上限 ≤${(lim.maxRandomRate * 100).toFixed(0)}%) | 解：${shortest.path.join(" → ")}`);
    t.diagnostic(rows.at(-1));

    assert.ok(shortest.steps >= lim.minSteps && shortest.steps <= lim.maxSteps,
      `房 ${id} 最短步數 ${shortest.steps} 不在 [${lim.minSteps}, ${lim.maxSteps}]`);
    assert.ok(r2000.rate <= lim.maxRandomRate,
      `房 ${id} 亂按率 ${(r2000.rate * 100).toFixed(2)}% > ${(lim.maxRandomRate * 100).toFixed(0)}%`);
  }
});

test("5. 壞資料回起始；初始全關不算過關；第 3 房進房時月門已開；每房至少兩條看似可行的錯誤路線", t => {
  for (const id of Gates.ROOM_IDS) {
    const init = Gates.start(id);
    assert.equal(Gates.solved(init), false, `房 ${id} 初始不可算過關`);
    const valid = Gates.save(init);
    for (const bad of [null, undefined, [], "bad", {}, { ...valid, v: 1 }, { ...valid, r: 99 },
      { ...valid, z: "nope" }, { ...valid, os: ["ghost"] }, { ...valid, ws: 9 }, { ...valid, z: Gates.ROOMS[id].exitZone, os: [] }]) {
      const rec = Gates.load(id, bad);
      assert.deepEqual(Gates.save(rec), valid, `房 ${id} 壞資料未退回起始`);
    }
  }

  /* 第 3 房起始時月門已開著 */
  const s3 = Gates.start(3);
  assert.deepEqual(s3.openStack, ["moon"]);
  assert.ok(s3.opened.includes("moon"));

  /* 房 2 錯誤路線：1) 開月門不關；2) 開月門後又站在左側再驗證不可跳到出口 */
  const r2a = play(Gates.start(2), "open:moon");
  assert.equal(Gates.solved(r2a), false);
  assert.equal(Gates.reachableZones(r2a).has("exit"), false);
  const r2b = play(Gates.start(2), "open:moon", "close:moon");
  assert.equal(Gates.solved(r2b), true);
  assert.equal(Gates.solved(Gates.load(2, { ...Gates.save(Gates.start(2)), z: "exit" })), false);

  /* 房 3 錯誤路線：1) 不關門想開閘（碰不到）；2) 關門但沒升閘門 */
  assert.ok(!Gates.actions(s3).includes("gate:g1"));
  const r3b = play(s3, "close:moon");
  assert.equal(Gates.solved(r3b), false);
  assert.equal(r3b.zone, "upper");

  /* 房 4 錯誤路線：1) 沒關星先關月（晃動＋提示亮星門）；2) 橋放了但沒關門 */
  const r4mid = play(Gates.start(4), "open:moon", "open:star", "plat:p1", "bridge:b1");
  assert.equal(Gates.solved(r4mid), false);
  const r4wrong1 = play(r4mid, "close:moon");
  assert.equal(r4wrong1.wrongCloses, 1);
  assert.deepEqual(r4wrong1.openStack, ["moon", "star"]);
  assert.equal(Gates.run(r4wrong1).anim.outcome, "wrong-shake");
  const r4wrong2 = play(r4wrong1, "close:moon");
  assert.equal(Gates.run(r4wrong2).anim.outcome, "wrong-highlight");
  assert.equal(r4wrong2.highlightDoor, "star");
  assert.equal(Gates.solved(r4wrong2), false);

  /* 房 5 兩扇月門（電梯＋折返取捨）：
     1) 起點兩個開門把都碰得到；最佳解操作 x 不可單調遞增
     2) 錯誤順序一：先開滿月再開新月（堆疊為 [full, crescent]），放橋到左台關滿月會晃動拒絕，可下樓關新月後復原
     3) 錯誤順序二：開新月→滿月後提早下樓直接關新月，會晃動拒絕並亮滿月提示，可搭電梯回去關滿月再復原 */
  const r5StartActs = Gates.actions(Gates.start(5));
  assert.ok(r5StartActs.includes("open:crescent") && r5StartActs.includes("open:full"), "房 5 兩個開門把一開始都須碰得到");
  const r5Best = bfsRoom(5).shortest.path;
  const r5Xs = r5Best.map(act => Gates.ROOMS[5].handles.find(h => h.action === act).x);
  const r5Mono = r5Xs.every((x, i) => i === 0 || x >= r5Xs[i - 1]);
  assert.equal(r5Mono, false, `房 5 最佳解 x 座標不可單調遞增：${r5Xs.join(" → ")}`);
  t.diagnostic(`房 5 最佳解 x 座標（非單調）：${r5Xs.join(" → ")}`);

  const r5FullFirst = play(Gates.start(5), "open:full", "plat:p1");
  assert.ok(!Gates.actions(r5FullFirst).includes("bridge:b1"), "先開滿月未開新月，新月高石 c2 未升起，碰不到吊橋栓");
  const r5FullThenCres = play(r5FullFirst, "open:crescent", "bridge:b1");
  assert.deepEqual(r5FullThenCres.openStack, ["full", "crescent"]);
  const r5WrongA = play(r5FullThenCres, "close:full");
  assert.equal(r5WrongA.wrongCloses, 1);
  assert.equal(Gates.solved(r5WrongA), false);
  const r5RecA = play(r5WrongA, "close:crescent", "close:full", "open:crescent", "open:full", "close:full", "close:crescent", "gate:g1");
  assert.equal(Gates.solved(r5RecA), true, "房 5 錯誤順序一須可復原過關");

  const r5WrongB = play(Gates.start(5), "open:crescent", "open:full", "plat:p1", "bridge:b1", "close:crescent");
  assert.equal(r5WrongB.wrongCloses, 1);
  assert.deepEqual(r5WrongB.openStack, ["crescent", "full"]);
  assert.equal(Gates.solved(r5WrongB), false);
  const r5RecB = play(r5WrongB, "close:full", "close:crescent", "gate:g1");
  assert.equal(Gates.solved(r5RecB), true, "房 5 錯誤順序二須可復原過關");

  /* 房 7 雙層交錯：1) 先開月門想直接扣橋（星石仍擋下層）；2) 永久扣橋後未關門不能出去；3) 順序錯關星門只計次不倒退 */
  const r7moonFirst = play(Gates.start(7), "open:moon");
  assert.ok(!Gates.actions(r7moonFirst).includes("bridge:b1"));
  assert.equal(Gates.reachableZones(r7moonFirst).has("platLow"), false);
  const r7latched = play(Gates.start(7), "open:star", "open:moon", "plat:p1", "bridge:b1");
  assert.equal(r7latched.bridges.b1, true);
  assert.ok(!Gates.actions(r7latched).includes("bridge:b1"), "永久橋扣住後不可再撥");
  assert.equal(Gates.solved(r7latched), false);
  const r7wrong = play(r7latched, "close:star");
  assert.equal(r7wrong.wrongCloses, 1);
  assert.deepEqual(r7wrong.openStack, ["star", "moon"]);
  assert.equal(Gates.solved(r7wrong), false);

  /* 房 8 錯誤路線：1) 順序錯開門（d1 → d3 → d2）即使反順序關完也不開出口；2) 三門全開後直接關 d1 順序錯 */
  const r8wrongOrder = play(Gates.start(8), "open:d1", "open:d3", "open:d2", "plat:p1", "close:d2", "close:d3", "close:d1", "plat:p2");
  assert.equal(Gates.solved(r8wrongOrder), false, "錯誤開門順序不可開出口");
  const r8all = play(Gates.start(8), "open:d1", "open:d2", "open:d3", "plat:p1");
  const r8wrong = play(r8all, "close:d1");
  assert.equal(r8wrong.wrongCloses, 1);
  assert.deepEqual(r8wrong.openStack, ["d1", "d2", "d3"]);
  assert.equal(Gates.solved(r8wrong), false);
});

test("6. 第 8 房追逐時間資料：三職業一般跑速餘裕秒數", t => {
  const { shortest } = bfsRoom(8);
  assert.ok(shortest);
  const chase = Gates.ROOMS[8].chase;
  assert.equal(chase.canDisableAtStart, true);
  assert.equal(chase.maxCatchesAutoDisable, 3);
  assert.equal(chase.pauseDuringCloseAnim, true);
  assert.equal(chase.keepClosedDoorsOnCatch, true);
  assert.equal(chase.speedMul, 0.7);
  for (const job of ["builder", "appraiser", "mechanic"]) {
    const fixed = Gates.evaluateChase(shortest.path, job, { scaledShadow: false });
    const scaled = Gates.evaluateChase(shortest.path, job, { scaledShadow: true });
    const fixedDetour = Gates.evaluateChase(shortest.path, job, { scaledShadow: false, extraDelaySec: 3 });
    const scaledDetour = Gates.evaluateChase(shortest.path, job, { scaledShadow: true, extraDelaySec: 3 });
    t.diagnostic(`房 8 追逐 ${job}(跑速${fixed.heroSpeed}) | 固定墨影${fixed.shadowSpeed}: 最佳 ${fixed.minMarginSec}s / 繞3s ${fixedDetour.minMarginSec}s | 比例墨影${scaled.shadowSpeed}: 最佳 ${scaled.minMarginSec}s / 繞3s ${scaledDetour.minMarginSec}s`);
    assert.ok(fixed.ok && fixed.minMarginSec >= 2, `${job} 固定墨影最佳解餘裕 ${fixed.minMarginSec}s < 2s`);
    assert.ok(scaled.ok && scaled.minMarginSec >= 2, `${job} 比例墨影最佳解餘裕 ${scaled.minMarginSec}s < 2s`);
    assert.ok(fixedDetour.ok && fixedDetour.minMarginSec >= 0, `${job} 固定墨影繞 3s 失敗：${fixedDetour.minMarginSec}s`);
    assert.ok(scaledDetour.ok && scaledDetour.minMarginSec >= 0, `${job} 比例墨影繞 3s 失敗：${scaledDetour.minMarginSec}s`);
  }
});

test("7. 輸出六房雙狀態 SVG 盤面圖", () => {
  fs.mkdirSync(SVG_DIR, { recursive: true });
  const mids = {
    2: ["open:moon"],
    3: ["close:moon"],
    4: ["open:moon", "open:star", "plat:p1", "bridge:b1"],
    5: ["open:crescent", "open:full", "plat:p1", "bridge:b1"],
    7: ["open:moon", "open:star", "plat:p1", "bridge:b1"],
    8: ["open:d1", "open:d2", "open:d3", "plat:p1"]
  };
  for (const id of Gates.ROOM_IDS) {
    const init = Gates.start(id);
    const mid = play(init, ...mids[id]);
    const svg = Gates.toSvg(init, mid);
    assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>"));
    fs.writeFileSync(path.join(SVG_DIR, `room-${id}.svg`), svg, "utf8");
  }
});
