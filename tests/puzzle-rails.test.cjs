/* 地圖室純邏輯測試：2、3、4、5、7、8 房（依 size-fix.md 採 60 秒真實時間與單畫面盤面上限）
   執行：node tests/puzzle-rails.test.cjs */
"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Rails = require("../puzzle-rails.js");

const FORBID_WEB_TERMS = /瀏覽器|伺服器|請求|回應|網址|網域|DNS|狀態碼|HTML|標籤|HTTP|\bIP\b|\bURL\b/i;
const FORBID_STATUS_CODES = /\b(?:404|500|301|200)\b/;

/* 固定種子 PRNG（Mulberry32） */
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

/* 狀態規範化鍵（排除統計欄位 fakeHits，只含決定邏輯與可達性的必要值） */
function stateKey(s) {
  const saved = Rails.save(s);
  if (saved.r === 8) delete saved.fh;
  return JSON.stringify(saved);
}

/* 廣度優先搜尋求最短解（只算有效機關操作，走路不計入） */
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
      if (!visited.has(k)) {
        visited.add(k);
        queue.push({ state: next, steps: cur.steps + 1, path: [...cur.path, act] });
      }
    }
  }
  return null;
}

/* 枚舉所有從起始狀態可到達的狀態 */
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
      if (!map.has(k)) {
        map.set(k, next);
        queue.push(next);
      }
    }
  }
  return map;
}

/* 反向 BFS 驗證每個走得到的狀態都能到達解答（沒有卡死） */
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
      if (!canSolve.has(prev)) {
        canSolve.add(prev);
        queue.push(prev);
      }
    }
  }

  const deadEnds = [];
  for (const [k, s] of reachable.entries()) {
    if (!canSolve.has(k)) deadEnds.push({ key: k, state: s });
  }
  return { total: reachable.size, deadEnds };
}

/* 真實時間 60 秒亂按模擬（走動 240px/s、換層 +1s、機關動作 0.35s、退回 ≥0.8s、發車＝動畫時間） */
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

test("基本規則：無網頁名詞、單畫面盤面上限、轉盤 ≤4 向、機關含 x 與樓層、三組號碼不重複", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "puzzle-rails.js"), "utf8");
  assert.doesNotMatch(src, FORBID_WEB_TERMS, "puzzle-rails.js 不可含網頁名詞");
  const stringLiterals = src.match(/(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)/g) || [];
  for (const lit of stringLiterals) {
    assert.doesNotMatch(lit, FORBID_STATUS_CODES, `字串常值不可含狀態碼數字: ${lit}`);
  }

  for (const room of Rails.ROOM_IDS) {
    const def = Rails.ROOM_DEFS[room];
    assert.ok(def.roomWidth <= Rails.ROOM_WIDTH_MAX, `房 ${room} 寬度 ${def.roomWidth} > 1700`);
    assert.equal(def.roomHeight, Rails.ROOM_HEIGHT, `房 ${room} 高度必須為 540`);
    assert.ok(def.turntableDirs <= 4, `房 ${room} 轉盤 ${def.turntableDirs} 向 > 4`);
    assert.ok(def.destinationCount <= def.maxDestinations, `房 ${room} 目的地 ${def.destinationCount} > ${def.maxDestinations}`);
    const operable = def.mechanisms.filter(m => !["lever", "bell"].includes(m.type));
    assert.equal(operable.length, def.operableCount, `房 ${room} operableCount 欄位不一致`);
    assert.ok(operable.length <= def.maxOperable, `房 ${room} 可操作機關 ${operable.length} > ${def.maxOperable}`);
    for (const m of def.mechanisms) {
      assert.equal(typeof m.x, "number", `房 ${room} 機關 ${m.id} 缺 x 座標`);
      assert.ok(m.x >= 0 && m.x <= def.roomWidth, `房 ${room} 機關 ${m.id} x 越界`);
      assert.ok(Number.isInteger(m.floor) && m.floor >= 0, `房 ${room} 機關 ${m.id} 缺樓層`);
    }
  }

  assert.equal(Rails.NUMBER_SETS.length, 3);
  for (const ns of Rails.NUMBER_SETS) {
    const vals = Object.values(ns.cities);
    assert.equal(new Set(vals).size, vals.length, `${ns.label} 城市號碼重複`);
    assert.ok(!vals.includes(ns.newWhiteTower), `${ns.label} 新白塔城號與他城衝突`);
  }
});

test("1. BFS 最短步數（含上限）與 60 秒真實時間亂按率（2000 次判定，20 次紀錄）", () => {
  console.log("\n=== 精簡盤面：BFS 最短步數與 60 秒真實時間亂按率表 ===");
  for (const room of Rails.ROOM_IDS) {
    const def = Rails.ROOM_DEFS[room];
    for (const setIndex of [0, 1, 2]) {
      const sol = bfsShortest(room, setIndex);
      assert.ok(sol, `第 ${room} 房 題組 ${setIndex} 找不到解`);
      assert.ok(sol.steps >= def.minSteps, `第 ${room} 房 題組 ${setIndex} 最短步數 ${sol.steps} < 下限 ${def.minSteps}`);
      assert.ok(sol.steps <= def.maxSteps, `第 ${room} 房 題組 ${setIndex} 最短步數 ${sol.steps} > 上限 ${def.maxSteps}`);
      const r20 = randomRealTime60s(room, setIndex, 20261227 + room * 100 + setIndex, 20);
      const r2000 = randomRealTime60s(room, setIndex, 99900 + room * 100 + setIndex, 2000);
      assert.ok(
        r2000.rate <= def.maxRandomRate,
        `第 ${room} 房 題組 ${setIndex} 2000 次亂按率 ${(r2000.rate * 100).toFixed(2)}% > 門檻 ${(def.maxRandomRate * 100).toFixed(0)}%`
      );
      if (setIndex === 0) {
        console.log(
          `房 ${room} ${def.name} (${def.stage}) | 目的地 ${def.destinationCount}/${def.maxDestinations} | 機關 ${def.operableCount}/${def.maxOperable} | 轉盤 ${def.turntableDirs}向 | 最短 ${sol.steps} 步 [${def.minSteps}–${def.maxSteps}] | 20次 ${(r20.rate * 100).toFixed(0)}% (${r20.wins}/20) | 2000次 ${(r2000.rate * 100).toFixed(2)}% (${r2000.wins}/2000) | 門檻 ≤${(def.maxRandomRate * 100).toFixed(0)}%`
        );
      }
    }
  }
});

test("2. 三組題組各自無卡死：所有走得到的狀態都能到達解答，且單趟動畫 ≤2.5 秒", () => {
  for (const room of Rails.ROOM_IDS) {
    for (const setIndex of [0, 1, 2]) {
      const res = findDeadEnds(room, setIndex);
      assert.equal(res.deadEnds.length, 0, `第 ${room} 房 題組 ${setIndex} 有 ${res.deadEnds.length} 個卡死狀態`);
      const reachable = enumerateReachable(room, setIndex);
      for (const s of reachable.values()) {
        const r = Rails.run(s);
        assert.ok(r.durationMs <= Rails.MAX_TRIP_MS, `第 ${room} 房路徑動畫 ${r.durationMs}ms > 2500ms`);
        assert.ok(Array.isArray(r.path), "run().path 必須是陣列");
      }
    }
  }
});

test("3. apply 不改傳入物件（不可變性）且無效操作安全退回", () => {
  for (const room of Rails.ROOM_IDS) {
    const s = Rails.start(room, { setIndex: 1 });
    const snap = JSON.stringify(s);
    for (const act of Rails.actions(s)) {
      const next = Rails.apply(s, act);
      assert.equal(JSON.stringify(s), snap, `房 ${room} 操作 ${act} 改動了原狀態`);
      assert.notEqual(next, s);
    }
    const unchanged = Rails.apply(s, "illegal:action");
    assert.equal(JSON.stringify(unchanged), snap);
  }
});

test("4. 存讀檔往返一致；讀檔不重抽題組；壞資料與舊版資料安全退回", () => {
  for (const room of Rails.ROOM_IDS) {
    for (const setIndex of [0, 1, 2]) {
      const s = Rails.start(room, { setIndex });
      const mid = Rails.apply(s, Rails.actions(s)[0]);
      const saved = Rails.save(mid);
      const loaded = Rails.load(saved);
      assert.equal(loaded.room, room);
      assert.equal(loaded.setIndex, setIndex, "讀檔不可重抽題組");
      assert.deepEqual(Rails.save(loaded), saved);
      assert.deepEqual(Rails.save(Rails.load(JSON.stringify(saved))), saved);
    }
  }
  const badSamples = [
    null, undefined, 42, "not-json", "{}", [],
    { v: 99, r: 2, n: 0 },
    { v: 1, r: 999, n: 0 },
    { v: 1, r: 2, n: 7 },
    { v: 1, r: 2, n: 0, c: "sA", s1: 0, s2: 0, d: 1 },
    { v: 1, r: 4, n: 0, p: "hub", c: "start", tc: 0, a: 0, ac: "白塔城", ar: "", oi: 0 },
    { v: 1, r: 7, n: 0, p: "east", tw: 0, sw: 0, te: 0, se: 0, u: 0, rt: 1 },
    { v: 1, r: 8, n: 0, c: "start", t: 0, a: 0, b: 0, br: 9, fh: 0 }
  ];
  for (const bad of badSamples) {
    const recovered = Rails.load(bad, 3);
    assert.ok(Rails.ROOM_IDS.includes(recovered.room));
    assert.equal(Rails.solved(recovered), false);
    assert.ok(Array.isArray(Rails.actions(recovered)));
  }
  const legacy = { r: 2, n: 2, c: "sA", s1: 0, s2: 1, d: 0 };
  const loadedLegacy = Rails.load(legacy);
  assert.equal(loadedLegacy.room, 2);
  assert.equal(loadedLegacy.setIndex, 2);
  assert.equal(loadedLegacy.cart, "sA");
});

test("5. 循環路線必停下並回報，不可無限迴圈（含第 4、7、8 房真實循環）", () => {
  const loopRes = Rails.traceCells([
    { x: 0, y: 0, dir: "E" }, { x: 1, y: 0, dir: "E" },
    { x: 1, y: 1, dir: "S" }, { x: 0, y: 1, dir: "W" },
    { x: 0, y: 0, dir: "E" }, { x: 1, y: 0, dir: "E" }
  ]);
  assert.equal(loopRes.loop, true);
  assert.ok(loopRes.durationMs <= Rails.MAX_TRIP_MS);

  /* 第 4 房 ttCity=3 環形空軌 */
  let s4 = Rails.start(4, { setIndex: 0 });
  s4 = Rails.apply(Rails.apply(Rails.apply(s4, "turn:ttCity"), "turn:ttCity"), "turn:ttCity");
  assert.equal(Rails.run(s4).outcome, "loop");
  assert.equal(Rails.apply(s4, "launch1").cart, "loop");

  /* 第 7 房 ttW=2 環形迴轉軌 */
  let s7 = Rails.apply(Rails.apply(Rails.start(7, { setIndex: 0 }), "turn:ttW"), "turn:ttW");
  assert.equal(Rails.run(s7).outcome, "loop");
  assert.equal(Rails.apply(s7, "launchW").loopCount, 1);

  /* 第 8 房 tt=0 環形空軌 */
  const s8 = Rails.start(8, { setIndex: 0 });
  assert.equal(Rails.run(s8).outcome, "loop");
  assert.equal(Rails.apply(s8, "launch").cart, "loop");
});

test("6. 錯誤路線測試：每房至少兩條看似可行的錯路都不會開門，並確認車停在哪", () => {
  /* 房 2 */
  {
    const s = Rails.start(2, { setIndex: 0 });
    assert.equal(Rails.run(s).stop, "sA");
    assert.equal(Rails.solved(Rails.apply(s, "launch")), false);
    const s2 = Rails.apply(s, "flip:s1");
    assert.equal(Rails.run(s2).stop, "sC");
    assert.equal(Rails.solved(Rails.apply(s2, "launch")), false);
  }
  /* 房 3 */
  {
    const s = Rails.start(3, { setIndex: 0 });
    assert.equal(Rails.run(s).stop, "sN");
    assert.equal(Rails.solved(Rails.apply(s, "launch")), false);
    const sE = Rails.apply(s, "turn:tt");
    assert.equal(Rails.run(sE).stop, "sE");
    assert.equal(Rails.solved(Rails.apply(sE, "launch")), false);
    const sW = Rails.apply(Rails.apply(sE, "turn:tt"), "turn:tt");
    assert.equal(Rails.run(sW).stop, "sW");
    assert.equal(Rails.solved(Rails.apply(sW, "launch")), false);
  }
  /* 房 4：錯城、對城錯房（必須停在白塔城另一間房） */
  {
    let s = Rails.start(4, { setIndex: 0 });
    assert.equal(Rails.run(s).city, "金獅港");
    assert.equal(Rails.run(s).outcome, "wrong_city_hub");
    assert.equal(Rails.solved(Rails.apply(s, "launch1")), false);

    s = Rails.apply(Rails.apply(s, "turn:ttCity"), "turn:ttCity"); // ttCity=2 白塔城
    s = Rails.apply(s, "launch1");
    assert.equal(s.atCity, "白塔城");
    const sameCityWrong = Rails.run(s); // swR1=0 -> 藏書閣（目標鐘樓）
    assert.equal(sameCityWrong.outcome, "wrong_room_same_city");
    assert.equal(sameCityWrong.city, "白塔城");
    assert.equal(sameCityWrong.room, "藏書閣");
    const parked = Rails.apply(s, "launch2");
    assert.equal(parked.atCity, "白塔城");
    assert.equal(parked.atRoom, "藏書閣");
    assert.equal(Rails.solved(parked), false);
    assert.deepEqual(Rails.actions(parked), ["recall"]);
  }
  /* 房 5：未看新號前貨運燈未亮不可發車；看過後送舊站與白樺城皆不過 */
  {
    let s = Rails.start(5, { setIndex: 0 });
    assert.equal(Rails.rosterView(s).entries["白塔城"].no, 17);
    assert.equal(Rails.rosterView(s).entries["白塔城"].stale, true);
    assert.equal(s.freightLit, false);

    const lockedFreight = Rails.apply(s, "flip:swMode");
    assert.ok(!Rails.actions(lockedFreight).includes("launch"), "未看新漆號前貨運線不可發車");
    assert.equal(Rails.run(lockedFreight).outcome, "need_roster");

    /* 先搭觀光短程看新號 */
    s = Rails.apply(s, "launch");
    assert.equal(s.seenNewNo, true);
    assert.equal(s.freightLit, true);
    assert.equal(Rails.rosterView(s).entries["白塔城"].no, 29);
    s = Rails.apply(s, "recall");
    s = Rails.apply(s, "flip:swMode"); // 貨運線亮燈

    const oldRes = Rails.run(s); // tt=0, swTrack=0 -> 廢棄舊站 17
    assert.equal(oldRes.outcome, "wrong");
    assert.equal(oldRes.stationNo, "17");
    assert.equal(Rails.solved(Rails.apply(s, "launch")), false);

    const twin = Rails.apply(s, "flip:swTrack"); // tt=0, swTrack=1 -> 白樺城
    assert.equal(Rails.run(twin).stationCity, "白樺城");
    assert.equal(Rails.solved(Rails.apply(twin, "launch")), false);
  }
  /* 房 7：西岸未接通、東岸未開鎖想返程 */
  {
    const s = Rails.start(7, { setIndex: 0 });
    assert.equal(Rails.run(s).stop, "westDead");
    assert.equal(Rails.solved(Rails.apply(s, "launchW")), false);

    let onEast = Rails.apply(Rails.apply(Rails.apply(s, "turn:ttW"), "flip:swW"), "launchW");
    assert.equal(onEast.player, "east");
    assert.ok(!Rails.actions(onEast).includes("turn:ttW"), "東岸不可操作西岸機關");
    onEast = Rails.apply(Rails.apply(Rails.apply(onEast, "turn:ttE"), "turn:ttE"), "turn:ttE"); // ttE=3, swE=1
    assert.equal(Rails.run(onEast).outcome, "blocked");
    assert.equal(Rails.run(onEast).stop, "eastDead");
    assert.equal(Rails.solved(Rails.apply(onEast, "launchE")), false);
  }
  /* 房 8：冒牌站(同尾不同城)、冒牌站(只換最後一段)、環形空軌 */
  {
    let s = Rails.apply(Rails.start(8, { setIndex: 0 }), "turn:tt"); // tt=1 王都線
    const f1 = Rails.run(s); // 00 -> fake-same-1 (白塔堡．王都)
    assert.equal(f1.outcome, "fake");
    assert.equal(f1.station.fakeKind, "same-tail");
    const afterF1 = Rails.apply(s, "launch");
    assert.equal(afterF1.lastEvent, "fake");
    assert.equal(afterF1.bridge, 0);
    assert.deepEqual(Rails.actions(afterF1), ["recall"]);

    const f2State = Rails.apply(s, "flip:sw2"); // 01 -> fake-tail-1 (白塔城．王都．黑鴉鎮)
    const f2 = Rails.run(f2State);
    assert.equal(f2.outcome, "fake");
    assert.equal(f2.station.fakeKind, "wrong-owner");
    assert.equal(Rails.apply(f2State, "launch").bridge, 0);
  }
});

test("7. 專屬機制：第 7 房連通亮線標記、第 8 房三線索一致性與斷橋三段", () => {
  /* 第 7 房亮線資料隨開關變化 */
  let s7 = Rails.start(7, { setIndex: 0 });
  assert.equal(Rails.litSegments(s7).westConnected, false);
  s7 = Rails.apply(Rails.apply(s7, "turn:ttW"), "flip:swW");
  const litCross = Rails.litSegments(s7);
  assert.equal(litCross.westConnected, true);
  assert.ok(litCross.segments.includes("swW->chasm"));
  s7 = Rails.apply(s7, "launchW");
  assert.equal(s7.player, "east");
  s7 = Rails.apply(Rails.apply(s7, "turn:ttE"), "flip:swE"); // ttE=1, swE=0 -> 開鎖台亮線
  assert.equal(Rails.litSegments(s7).eastToLatch, true);
  s7 = Rails.apply(s7, "launchE");
  s7 = Rails.apply(s7, "pull:latchE");
  s7 = Rails.apply(s7, "returnDockE");
  s7 = Rails.apply(Rails.apply(Rails.apply(s7, "turn:ttE"), "turn:ttE"), "flip:swE"); // ttE=3, swE=1, unlocked
  assert.equal(Rails.litSegments(s7).eastReturnOpen, true);
  assert.ok(Rails.litSegments(s7).segments.includes("swE->chasmReturn"));
  s7 = Rails.apply(s7, "launchE");
  assert.equal(Rails.solved(s7), true);

  /* 第 8 房：全部站點三線索一致，至少含同尾不同城與只換最後一段 */
  const usedIds = new Set();
  let sameTailCount = 0;
  let wrongOwnerCount = 0;
  for (const [wing, map] of Object.entries(Rails.R8_ROUTES)) {
    const order = Rails.R8_ORDERS[Number(wing) - 1];
    for (const stId of Object.values(map)) {
      usedIds.add(stId);
      const st = Rails.R8_STATION_LIST[stId];
      const check = Rails.verifyStationClues(st, order.city);
      assert.equal(check.consistent, true, `站點 ${st.id} 在翼 ${wing} 三線索不一致`);
      if (st.fake) {
        assert.equal(check.badgeOk, false);
        assert.equal(check.trackColorOk, false);
        assert.equal(check.signOk, false);
      }
    }
  }
  for (const id of usedIds) {
    const st = Rails.R8_STATION_LIST[id];
    if (st.fakeKind === "same-tail") sameTailCount++;
    if (st.fakeKind === "wrong-owner") wrongOwnerCount++;
  }
  assert.ok(sameTailCount >= 1, "必須保留同尾不同城冒牌站");
  assert.ok(wrongOwnerCount >= 1, "必須保留只換最後一段冒牌站");
  assert.ok(sameTailCount + wrongOwnerCount >= 2, "至少保留兩個冒牌站");

  /* 第 8 房斷橋補三段 0 -> 1 -> 2 -> 3 */
  let s8 = Rails.start(8, { setIndex: 0 });
  s8 = Rails.apply(Rails.apply(Rails.apply(Rails.apply(s8, "turn:tt"), "flip:sw1"), "flip:sw2"), "launch");
  assert.equal(s8.bridge, 1);
  s8 = Rails.apply(Rails.apply(Rails.apply(s8, "turn:tt"), "flip:sw1"), "launch");
  assert.equal(s8.bridge, 2);
  s8 = Rails.apply(Rails.apply(Rails.apply(Rails.apply(s8, "turn:tt"), "flip:sw1"), "flip:sw2"), "launch");
  assert.equal(s8.bridge, 3);
  assert.equal(Rails.solved(s8), true);
});
