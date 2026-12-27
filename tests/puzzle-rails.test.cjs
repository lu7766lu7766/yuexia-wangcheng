/* 地圖室純邏輯測試：2、3、4、5、7、8 房
   執行：node tests/puzzle-rails.test.cjs */
"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Rails = require("../puzzle-rails.js");

const FORBID_WEB_TERMS = /瀏覽器|伺服器|請求|回應|網址|網域|DNS|狀態碼|\b(?:404|500|301|200)\b|HTML|標籤|HTTP|\bIP\b|\bURL\b/i;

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

/* 廣度優先搜尋求最短解（只算有效機關操作，走路不計入；目前 action 皆為機關操作） */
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

/* 從所有可達狀態反向 BFS，驗證每個狀態都能回到解答（沒有卡死） */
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

/* 亂按測試：固定種子、20 次、每次 80 次有效操作、提示關閉 */
function randomClickRate(room, setIndex, seed, trials = 20, maxOps = 80) {
  const rng = makeRng(seed);
  let wins = 0;
  for (let t = 0; t < trials; t++) {
    let s = Rails.start(room, { setIndex });
    for (let op = 0; op < maxOps; op++) {
      if (Rails.solved(s)) { wins++; break; }
      const acts = Rails.actions(s);
      if (!acts.length) break;
      const pick = acts[Math.floor(rng() * acts.length)];
      s = Rails.apply(s, pick);
      if (Rails.solved(s)) { wins++; break; }
    }
  }
  return { wins, trials, rate: wins / trials };
}

test("基本規則：無網頁名詞、瀏覽器與 Node 皆可載入、三組固定題組號碼彼此不重複", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "puzzle-rails.js"), "utf8");
  assert.doesNotMatch(src, FORBID_WEB_TERMS, "puzzle-rails.js 不可含網頁名詞");
  assert.equal(Rails.NUMBER_SETS.length, 3);
  for (const ns of Rails.NUMBER_SETS) {
    const vals = Object.values(ns.cities);
    assert.equal(new Set(vals).size, vals.length, `${ns.label} 城市號碼重複`);
    assert.ok(!vals.includes(ns.newWhiteTower), `${ns.label} 新白塔城號與他城衝突`);
  }
});

test("1. BFS 最短解步數：全部 6 房 × 3 組題組皆符合設計稿門檻", () => {
  console.log("\n=== BFS 最短步數與亂按率總表 ===");
  for (const room of Rails.ROOM_IDS) {
    const def = Rails.ROOM_DEFS[room];
    for (const setIndex of [0, 1, 2]) {
      const sol = bfsShortest(room, setIndex);
      assert.ok(sol, `第 ${room} 房 題組 ${setIndex} 找不到解`);
      assert.ok(sol.steps >= def.minSteps, `第 ${room} 房 題組 ${setIndex} 最短步數 ${sol.steps} < 門檻 ${def.minSteps}`);
      const rnd = randomClickRate(room, setIndex, 20261227 + room * 100 + setIndex, 20, 80);
      assert.ok(
        rnd.rate <= def.maxRandomRate,
        `第 ${room} 房 題組 ${setIndex} 亂按率 ${(rnd.rate * 100).toFixed(1)}% (${rnd.wins}/${rnd.trials}) > 門檻 ${(def.maxRandomRate * 100).toFixed(1)}%`
      );
      if (setIndex === 0) {
        console.log(`房 ${room} ${def.name} (${def.stage})：最短 ${sol.steps} 步 (門檻≥${def.minSteps}) | 亂按 ${(rnd.rate * 100).toFixed(1)}% (${rnd.wins}/${rnd.trials}) | 解法: ${sol.path.join(" -> ")}`);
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
      const acts = Rails.actions(s);
      const mid = Rails.apply(s, acts[0]);
      const saved = Rails.save(mid);
      const loaded = Rails.load(saved);
      assert.equal(loaded.room, room);
      assert.equal(loaded.setIndex, setIndex, "讀檔不可重抽題組");
      assert.deepEqual(Rails.save(loaded), saved);
      const loadedFromJson = Rails.load(JSON.stringify(saved));
      assert.deepEqual(Rails.save(loadedFromJson), saved);
    }
  }
  /* 壞資料與舊格式 */
  const badSamples = [
    null, undefined, 42, "not-json", "{}", [],
    { v: 99, r: 2, n: 0 },
    { v: 1, r: 999, n: 0 },
    { v: 1, r: 2, n: 7 },
    { v: 1, r: 2, n: 0, c: "sA", s1: 0, s2: 0, d: 1 }, // 矛盾狀態：送到錯站卻標完成
    { v: 1, r: 4, n: 0, p: "hub", c: "start", tc: 0, a: 0, b: 0, ac: "白塔城", ar: "", oi: 0 },
    { v: 1, r: 7, n: 0, p: "east", tw: 0, sw: 0, te: 0, se: 0, u: 0, rt: 1 },
    { v: 1, r: 8, n: 0, c: "start", t: 0, a: 0, b: 0, br: 9, fh: 0 }
  ];
  for (const bad of badSamples) {
    const recovered = Rails.load(bad, 3);
    assert.ok(Rails.ROOM_IDS.includes(recovered.room));
    assert.equal(Rails.solved(recovered), false);
    assert.ok(Array.isArray(Rails.actions(recovered)));
  }
  /* 缺版本欄的舊資料（其餘欄位合法）仍可安全讀入 */
  const legacy = { r: 2, n: 2, c: "sA", s1: 0, s2: 1, d: 0 };
  const loadedLegacy = Rails.load(legacy);
  assert.equal(loadedLegacy.room, 2);
  assert.equal(loadedLegacy.setIndex, 2);
  assert.equal(loadedLegacy.cart, "sA");
  assert.equal(loadedLegacy.s2, 1);
});

test("5. 循環路線必停下並回報，不可無限迴圈", () => {
  /* 直接測 traceCells 保護機制 */
  const loopRes = Rails.traceCells([
    { x: 0, y: 0, dir: "E" },
    { x: 1, y: 0, dir: "E" },
    { x: 1, y: 1, dir: "S" },
    { x: 0, y: 1, dir: "W" },
    { x: 0, y: 0, dir: "E" },
    { x: 1, y: 0, dir: "E" }
  ]);
  assert.equal(loopRes.loop, true);
  assert.ok(loopRes.durationMs <= Rails.MAX_TRIP_MS);

  /* 第 7 房真實環形迴轉軌 */
  let s7 = Rails.start(7, { setIndex: 0 });
  s7 = Rails.apply(Rails.apply(s7, "turn:ttW"), "turn:ttW"); // ttW = 2 (loop)
  const r7 = Rails.run(s7);
  assert.equal(r7.outcome, "loop");
  assert.equal(r7.loop, true);
  assert.ok(r7.durationMs <= Rails.MAX_TRIP_MS);
  const s7After = Rails.apply(s7, "launchW");
  assert.equal(s7After.loopCount, 1);
  assert.equal(Rails.solved(s7After), false);

  /* 第 8 房真實環形空軌 (tt=0) */
  const s8 = Rails.start(8, { setIndex: 0 });
  const r8 = Rails.run(s8);
  assert.equal(r8.outcome, "loop");
  assert.equal(r8.loop, true);
  assert.ok(r8.durationMs <= Rails.MAX_TRIP_MS);
  const s8After = Rails.apply(s8, "launch");
  assert.equal(s8After.cart, "loop");
  assert.ok(Rails.actions(s8After).includes("recall"));
});

test("6. 錯誤路線測試：每房至少兩條看似可行的錯路都不會開門，並確認車停在哪", () => {
  /* 房 2：錯路 1 直走白樺城(sA)、錯路 2 切 s1 不切 s2 停黑鴉鎮(sC) */
  {
    const s = Rails.start(2, { setIndex: 0 });
    const w1 = Rails.run(s);
    assert.equal(w1.stop, "sA");
    assert.equal(w1.outcome, "wrong");
    assert.equal(Rails.solved(Rails.apply(s, "launch")), false);

    const s2 = Rails.apply(s, "flip:s1");
    const w2 = Rails.run(s2);
    assert.equal(w2.stop, "sC");
    assert.equal(w2.outcome, "wrong");
    assert.equal(Rails.solved(Rails.apply(s2, "launch")), false);
  }
  /* 房 3：錯路 1 北站白塔城(sN)、錯路 2 東站銀月村(sE)、錯路 3 西站黑鴉鎮(sW) */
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
  /* 房 4：錯路 1 選錯城(金獅港)、錯路 2 選對城(白塔城)但第二段選錯房 → 必須停在白塔城另一間房 */
  {
    let s = Rails.start(4, { setIndex: 0 });
    const rWrongCity = Rails.run(s);
    assert.equal(rWrongCity.city, "金獅港");
    assert.equal(rWrongCity.outcome, "wrong_city_hub");
    assert.equal(Rails.solved(Rails.apply(s, "launch1")), false);

    /* 轉 3 次選到白塔城 */
    s = Rails.apply(Rails.apply(Rails.apply(s, "turn:ttCity"), "turn:ttCity"), "turn:ttCity");
    s = Rails.apply(s, "launch1");
    assert.equal(s.player, "hub");
    assert.equal(s.atCity, "白塔城");
    /* 第二段走錯 (swR1=0, swR2=0 -> 藏書閣，委託要鐘樓) */
    const sameCityWrong = Rails.run(s);
    assert.equal(sameCityWrong.outcome, "wrong_room_same_city");
    assert.equal(sameCityWrong.city, "白塔城");
    assert.equal(sameCityWrong.room, "藏書閣");
    const afterWrongRoom = Rails.apply(s, "launch2");
    assert.equal(afterWrongRoom.player, "room");
    assert.equal(afterWrongRoom.atCity, "白塔城");
    assert.equal(afterWrongRoom.atRoom, "藏書閣");
    assert.equal(Rails.solved(afterWrongRoom), false);
    assert.deepEqual(Rails.actions(afterWrongRoom), ["recall"]);
  }
  /* 房 5：錯路 1 沒看新號直接送舊站、錯路 2 送到白樺城 */
  {
    let s = Rails.start(5, { setIndex: 0 });
    assert.equal(Rails.rosterView(s).entries["白塔城"].no, 17);
    assert.equal(Rails.rosterView(s).entries["白塔城"].stale, true);

    s = Rails.apply(s, "flip:swMode"); // 切貨運線 (tt=0, swTrack=0 -> 舊白塔 17)
    const oldRes = Rails.run(s);
    assert.equal(oldRes.outcome, "wrong");
    assert.equal(oldRes.stationNo, "17");
    assert.equal(Rails.solved(Rails.apply(s, "launch")), false);

    const twin = Rails.apply(s, "flip:swTrack"); // 白樺城
    const twinRes = Rails.run(twin);
    assert.equal(twinRes.outcome, "wrong");
    assert.equal(twinRes.stationCity, "白樺城");
    assert.equal(Rails.solved(Rails.apply(twin, "launch")), false);
  }
  /* 房 7：錯路 1 西岸未接通深谷、錯路 2 到東岸沒開鎖就想開回西岸 */
  {
    const s = Rails.start(7, { setIndex: 0 });
    const b1 = Rails.run(s);
    assert.equal(b1.outcome, "blocked");
    assert.equal(b1.stop, "westDead");
    assert.equal(Rails.solved(Rails.apply(s, "launchW")), false);

    let onEast = Rails.apply(Rails.apply(Rails.apply(Rails.apply(s, "turn:ttW"), "flip:swW1"), "flip:swW2"), "launchW");
    assert.equal(onEast.player, "east");
    assert.ok(!Rails.actions(onEast).includes("turn:ttW"), "在東岸不可操作西岸機關");
    assert.ok(Rails.actions(onEast).includes("turn:ttE"), "在東岸可操作東岸機關");

    onEast = Rails.apply(Rails.apply(onEast, "turn:ttE"), "turn:ttE"); // ttE=2 loop
    onEast = Rails.apply(onEast, "turn:ttE"); // ttE=3 return
    onEast = Rails.apply(onEast, "flip:swE1"); // swE1=1, swE2=0 return
    const locked = Rails.run(onEast);
    assert.equal(locked.outcome, "blocked");
    assert.equal(locked.stop, "eastDead");
    assert.equal(Rails.solved(Rails.apply(onEast, "launchE")), false);
  }
  /* 房 8：錯路 1 冒牌站(同尾不同城)、錯路 2 冒牌站(尾端被偷換)、錯路 3 別家真站 */
  {
    let s = Rails.apply(Rails.start(8, { setIndex: 0 }), "turn:tt"); // tt=1 王都翼 (target 白塔城．王都)
    const f1 = Rails.run(s); // sw1=0, sw2=0 -> 分館．白塔堡．王都 (同尾不同城)
    assert.equal(f1.outcome, "fake");
    assert.equal(f1.station.fakeKind, "same-tail");
    const afterF1 = Rails.apply(s, "launch");
    assert.equal(afterF1.lastEvent, "fake");
    assert.equal(afterF1.bridge, 0);
    assert.equal(Rails.solved(afterF1), false);
    assert.deepEqual(Rails.actions(afterF1), ["recall"]);

    const f2State = Rails.apply(s, "flip:sw2"); // sw1=0, sw2=1 -> 白塔城．王都．黑鴉鎮
    const f2 = Rails.run(f2State);
    assert.equal(f2.outcome, "fake");
    assert.equal(f2.station.fakeKind, "wrong-owner");
    assert.equal(Rails.apply(f2State, "launch").bridge, 0);

    const wrongCity = Rails.apply(s, "flip:sw1"); // sw1=1, sw2=0 -> 銀月村．北嶺
    const wc = Rails.run(wrongCity);
    assert.equal(wc.outcome, "wrong");
    assert.equal(Rails.apply(wrongCity, "launch").bridge, 0);
  }
});

test("7. 專屬機制檢查：第 5 房名冊更新前後、第 7 房往返對岸、第 8 房三線索一致性與斷橋三段", () => {
  /* 第 5 房：沒看過新號前顯示舊號，搭安全短程後立即更新 */
  let s5 = Rails.start(5, { setIndex: 1 });
  assert.equal(Rails.rosterView(s5).entries["白塔城"].no, 23);
  assert.equal(Rails.rosterView(s5).entries["白塔城"].stale, true);
  assert.equal(Rails.rosterView(s5).entries["白塔城"].stain, true);
  s5 = Rails.apply(s5, "launch"); // swMode=0 安全短程
  assert.equal(s5.seenNewNo, true);
  assert.equal(s5.lastEvent, "roster_updated");
  assert.equal(Rails.rosterView(s5).entries["白塔城"].no, 48);
  assert.equal(Rails.rosterView(s5).entries["白塔城"].stale, false);
  assert.equal(Rails.rosterView(s5).entries["白塔城"].crossedOut, true);
  assert.equal(s5.cart, "obs");
  s5 = Rails.apply(s5, "recall");
  assert.equal(s5.cart, "start");

  /* 第 8 房：全部 16 個站點的三線索一致性驗證，且必須含同尾不同城 */
  let hasSameTail = false;
  for (const [wing, stations] of Object.entries(Rails.R8_STATIONS)) {
    const order = Rails.R8_ORDERS[Number(wing) - 1] || Rails.R8_ORDERS[0];
    for (const st of Object.values(stations)) {
      const check = Rails.verifyStationClues(st, order.city);
      assert.equal(check.consistent, true, `站點 ${st.id} 三線索不一致: ${JSON.stringify(check)}`);
      if (st.fake) {
        assert.equal(check.badgeOk, false);
        assert.equal(check.trackColorOk, false);
        assert.equal(check.signOk, false);
      }
      if (st.fakeKind === "same-tail") hasSameTail = true;
    }
  }
  assert.equal(hasSameTail, true);

  /* 第 8 房：每送對一趟斷橋補一段（0 -> 1 -> 2 -> 3） */
  let s8 = Rails.start(8, { setIndex: 0 });
  s8 = Rails.apply(Rails.apply(Rails.apply(s8, "turn:tt"), "flip:sw1"), "flip:sw2");
  s8 = Rails.apply(s8, "launch");
  assert.equal(s8.bridge, 1);
  assert.equal(Rails.solved(s8), false);
  s8 = Rails.apply(Rails.apply(s8, "turn:tt"), "flip:sw1");
  s8 = Rails.apply(s8, "launch");
  assert.equal(s8.bridge, 2);
  assert.equal(Rails.solved(s8), false);
  s8 = Rails.apply(Rails.apply(Rails.apply(s8, "turn:tt"), "flip:sw1"), "flip:sw2");
  s8 = Rails.apply(s8, "launch");
  assert.equal(s8.bridge, 3);
  assert.equal(Rails.solved(s8), true);
});
