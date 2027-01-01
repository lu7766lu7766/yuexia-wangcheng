/* 懸門畫廊純邏輯測試：2、3、4、5、7、8 房。
   執行：node --test tests/puzzle-frames.test.cjs
   盤面圖預設寫到系統暫存；要看圖時用 FRAMES_SVG_DIR 指定資料夾。 */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const Frames = require("../js/puzzles/puzzle-frames.js");

const IDS = ["2", "3", "4", "5", "7", "8"];
const LIMITS = {
  learn: { min: 2, max: 4, random: 1, destinations: 4, mechanisms: 3, carry: 4 },
  hard: { min: 5, max: 10, random: 0.15, destinations: 6, mechanisms: 5, carry: 5 },
  mixed: { min: 8, max: 16, random: 0.05, destinations: 8, mechanisms: 7, carry: 7 },
};
/* 鑰匙改成口袋物（不佔手，全三關一致）之後的兩項放寬：
   第 7 房少了「先放下手上的東西才能拿鑰匙」的步數，最短 7 步（混合房原下限 8）。
   第 4 房撿到的鑰匙不會再被隨手丟下，「完全不敲歸位鈴」的亂按會從 15% 升到約 51%；含歸位鈴的亂按仍是 0.1%。
   第 4 房的正式門檻就是「含歸位鈴」的亂按（random）；bare（不敲鈴）只是參考值，用來防止它再往上漲。 */
const OVERRIDE = { 4: { bare: 0.55 }, 7: { min: 7 } };
const TRIALS = 2000;
const SVG_DIR = process.env.FRAMES_SVG_DIR || path.join(os.tmpdir(), "frames-svg");

const name = a => `${a.type}:${a.id}`;
const parse = token => {
  const [type, ...rest] = token.split(":");
  return { type, id: rest.join(":") };
};
const isReset = a => a.type === "use" && a.id.startsWith("reset");
const stateKey = s => JSON.stringify([s.island, s.hold, Object.keys(s.at).sort().map(k => k + s.at[k]),
  Object.keys(s.on).sort(), Object.keys(s.seen.hung).sort()]);

function play(state, ...tokens) {
  for (const token of tokens) {
    const chosen = parse(token);
    const list = Frames.actions(state).map(name);
    assert.ok(list.includes(token), `第 ${state.room} 房不能做 ${token}，可做：${list.join(" ")}`);
    state = Frames.apply(state, chosen);
  }
  return state;
}

const can = (state, token) => Frames.actions(state).map(name).includes(token);

/* 窮舉可達狀態；allow 回傳 false 的動作當作不存在。 */
function explore(initial, allow) {
  const entries = [{ state: initial, edges: [] }];
  const seen = new Map([[stateKey(initial), 0]]);
  for (let i = 0; i < entries.length; i++) {
    const { state } = entries[i];
    for (const chosen of Frames.actions(state)) {
      const next = Frames.apply(state, chosen);
      if (allow && !allow(chosen, state, next)) continue;
      const key = stateKey(next);
      if (!seen.has(key)) {
        seen.set(key, entries.length);
        entries.push({ state: next, edges: [] });
      }
      entries[i].edges.push({ chosen, to: seen.get(key) });
    }
  }
  return entries;
}

const cache = new Map();
const full = id => {
  if (!cache.has(id)) cache.set(id, explore(Frames.start(id)));
  return cache.get(id);
};

/* 抱起不算步數的最短解（0-1 廣度優先）。 */
function shortest(entries) {
  const distance = entries.map(() => Infinity);
  const from = [];
  const queue = [0];
  distance[0] = 0;
  while (queue.length) {
    const i = queue.shift();
    for (const { chosen, to } of entries[i].edges) {
      const cost = Frames.stepCost(chosen);
      if (distance[i] + cost >= distance[to]) continue;
      distance[to] = distance[i] + cost;
      from[to] = [i, chosen];
      if (cost) queue.push(to); else queue.unshift(to);
    }
  }
  let best = -1;
  entries.forEach(({ state }, i) => {
    if (Frames.solved(state) && (best < 0 || distance[i] < distance[best])) best = i;
  });
  if (best < 0) return null;
  const solution = [];
  for (let i = best; i; i = from[i][0]) solution.unshift(from[i][1]);
  return { steps: distance[best], solution };
}

function deadStates(entries, allow = () => true) {
  const back = entries.map(() => []);
  entries.forEach(({ edges }, i) => {
    for (const { chosen, to } of edges) if (allow(chosen)) back[to].push(i);
  });
  const good = new Set();
  entries.forEach(({ state }, i) => { if (Frames.solved(state)) good.add(i); });
  for (const i of good) for (const previous of back[i]) good.add(previous);
  return entries.length - good.size;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 60 秒真實時間亂按：走路、換層、穿門、操作都扣時間。 */
function randomRate(id, allow) {
  const random = rng(20261227 + Number(id));
  let wins = 0;
  for (let trial = 0; trial < TRIALS; trial++) {
    let state = Frames.start(id);
    let pos = Frames.spawn(state);
    let seconds = 0;
    while (!Frames.solved(state)) {
      const list = Frames.actions(state).filter(allow);
      if (!list.length) break;
      const chosen = list[Math.floor(random() * list.length)];
      const cost = Frames.actionCostSec(state, chosen, pos);
      seconds += cost.sec;
      if (seconds > 60) break;
      pos = cost.pos;
      state = Frames.apply(state, chosen);
    }
    wins += Number(Frames.solved(state));
  }
  return wins / TRIALS;
}

test("描述 ≤12 字、彼此不同；沒有網頁名詞", () => {
  const source = require('../tools/code-files.cjs').readWithParts("js/puzzles/puzzle-frames.js")
    .replace(/http:\/\/www\.w3\.org\/2000\/svg/g, "");
  assert.doesNotMatch(source, /瀏覽器|伺服器|請求|回應|網址|網域|連結|超連結|替代文字|狀態碼|HTTP|\bURL\b/);
  for (const id of IDS) {
    const room = Frames.rooms[id];
    const pictures = Object.values(room.items).filter(i => i.desc);
    const holders = room.slots.flatMap(s => [s.desc, s.paintingDesc]).filter(Boolean);
    for (const desc of [...pictures.map(i => i.desc), ...holders]) {
      assert.ok([...desc].length <= 12, `第 ${id} 房描述過長：${desc}`);
    }
    assert.equal(new Set(pictures.map(i => i.desc)).size, pictures.length, `第 ${id} 房兩件東西描述一樣`);
    const shapes = Object.values(room.items).filter(i => i.kind === "picture").map(i => i.shows);
    assert.equal(new Set(shapes).size, shapes.length, `第 ${id} 房兩幅畫長得一樣`);
  }
});

for (const id of IDS) {
  const room = Frames.rooms[id];
  const limit = { ...LIMITS[room.tier], ...OVERRIDE[id] };

  test(`${id} ${room.name}：步數、亂按、不卡死`, t => {
    const entries = full(id);
    const best = shortest(entries);
    assert.ok(best, "找不到解");
    const all = randomRate(id, () => true);
    const bare = randomRate(id, a => !isReset(a));

    // 沿最短解走一遍：抱著東西的每一趟走路 ≤2.5 秒。
    let state = Frames.start(id);
    let pos = Frames.spawn(state);
    let longest = 0;
    for (const chosen of best.solution) {
      const result = Frames.run(state, chosen, pos);
      if (state.hold) {
        const walking = result.segments.filter(s => s.kind === "walk" || s.kind === "jump")
          .reduce((sum, s) => sum + s.sec, 0);
        longest = Math.max(longest, walking);
      }
      pos = result.pos;
      state = Frames.apply(state, chosen);
    }
    assert.ok(Frames.solved(state));
    assert.deepEqual(Frames.actions(state), []);

    t.diagnostic(`最短 ${best.steps} 步｜亂按 ${(all * 100).toFixed(1)}%（不敲歸位鈴 ${(bare * 100).toFixed(1)}%）` +
      `｜狀態 ${entries.length}｜抱物最長一趟 ${longest.toFixed(2)} 秒`);
    t.diagnostic("解法 " + best.solution.map(name).join(" → "));
    assert.ok(best.steps >= limit.min && best.steps <= limit.max, `步數 ${best.steps}`);
    assert.ok(all <= limit.random, `亂按 ${all}`);
    assert.ok(bare <= (limit.bare ?? limit.random), `不敲歸位鈴亂按 ${bare}`);
    assert.ok(longest <= 2.5, `抱物走路 ${longest} 秒`);
    assert.equal(deadStates(entries), 0, "有卡死狀態");
    assert.equal(deadStates(entries, a => !isReset(a)), 0, "不靠歸位鈴會卡死");
  });

  test(`${id} ${room.name}：盤面上限與可按目標間距`, () => {
    const doorLocks = room.slots.filter(s => s.opens);
    const destinations = room.slots.length - doorLocks.length + room.portals.length;
    const mechanisms = room.slots.filter(s => s.kind === "frame" || s.kind === "card").length;
    assert.ok(room.width <= 1700 && room.height === 540);
    assert.ok(destinations <= limit.destinations, `目的地 ${destinations}`);
    assert.ok(mechanisms <= limit.mechanisms, `機關 ${mechanisms}`);
    const carry = Object.values(room.items).filter(i => !i.fixed).length;
    assert.ok(carry <= limit.carry, `可搬 ${carry}`);

    for (const { state } of full(id)) {
      // 同一座島上同時存在的目標：凹槽、門、鈴、地上的東西。
      const targets = [...room.slots, ...room.portals, ...room.bells]
        .filter(s => s.island === state.island).map(s => ({ x: s.x, y: s.y, id: s.id }));
      for (const [item, place] of Object.entries(state.at)) {
        const spot = room.places[place]?.[item];
        if (spot && spot.island === state.island) targets.push({ x: spot.x, y: spot.y, id: item });
      }
      for (let i = 0; i < targets.length; i++) {
        for (let j = i + 1; j < targets.length; j++) {
          const a = targets[i], b = targets[j];
          if (a.x === b.x && a.y === b.y) continue;      // 鎖就裝在門上
          assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 110, `第 ${id} 房 ${a.id} 與 ${b.id} 太近`);
        }
      }
      // 手上有東西時一定放得下去（地上或凹槽），不會被迫一直抱著。
      if (state.hold && !Frames.solved(state)) {
        assert.ok(Frames.actions(state).some(a => a.type === "drop" || a.type === "put"),
          `第 ${id} 房 ${state.hold} 在 ${state.island} 放不下`);
      }
      // 落點與門都要站在某塊平台上。
      for (const place of Object.values(state.at)) {
        for (const spot of Object.values(room.places[place] || {})) {
          assert.ok(room.platforms.some(p => p.island === spot.island && p.y === spot.y &&
            spot.x >= p.x0 && spot.x <= p.x1), `第 ${id} 房落點 ${place} 懸空`);
        }
      }
    }
  });

  test(`${id} ${room.name}：存讀檔往返與壞資料、動畫路徑`, () => {
    const initial = Frames.start(id);
    for (const { state, edges } of full(id)) {
      const record = JSON.parse(JSON.stringify(Frames.save(state)));
      assert.deepEqual(Frames.load(id, record), state);
      assert.deepEqual(Frames.load(id, JSON.stringify(record)), state);
      const before = stateKey(state);
      const pos = Frames.spawn(state);
      for (const { chosen } of edges) {
        const result = Frames.run(state, chosen, pos);
        for (let i = 0; i < result.segments.length; i++) {
          const segment = result.segments[i];
          assert.ok(Number.isFinite(segment.sec) && segment.sec >= 0);
          if (i) assert.deepEqual(segment.from, result.segments[i - 1].to);
          if (segment.kind === "walk") assert.equal(segment.from.y, segment.to.y);
          if (segment.kind === "jump") assert.ok(Math.abs(segment.from.y - segment.to.y) <= 115);
        }
      }
      assert.equal(stateKey(state), before, "apply／run 不可改到傳入的狀態");
    }
    const good = Frames.save(initial);
    const item = Object.keys(good.at)[0];
    const bad = [
      undefined, null, 7, "x", "{", [], {},
      { ...good, v: 0 }, { ...good, room: "99" }, { ...good, island: "__proto__" },
      { ...good, hold: "nothing" }, { ...good, hold: item },
      { ...good, at: { ...good.at, [item]: "home:Z" } },
      { ...good, at: { ...good.at, extra: "home:A" } },
      { ...good, at: {} }, { ...good, on: { gate: true } }, { ...good, seen: {} },
      { ...good, seen: { hung: { nothing: true } } },
    ];
    const exit = Object.keys(room.islands).find(key => room.islands[key].exit);
    if (exit) bad.push({ ...good, island: exit });
    for (const record of bad) assert.deepEqual(Frames.load(id, record), initial, JSON.stringify(record));
    assert.equal(Frames.load("99", good), null);
    assert.equal(Frames.apply(initial, { type: "go", id: "nowhere" }), initial);
    assert.equal(Frames.run(initial, { type: "go", id: "nowhere" }), null);
  });
}

/* 少做任一必要步驟就出不去：禁掉一種動作後整個搜尋找不到解。 */
const NECESSARY = {
  2: ["put:door1", "go:door1", "pick:deer", "put:door2", "go:door2"],
  3: ["pick:rail", "put:frame", "go:exit"],
  4: ["put:door1", "go:door1", "pick:deer", "put:door2", "go:door2", "use:recall",
    "put:door3", "pick:key", "go:door3", "put:gate"],
  5: ["pick:litLamp", "put:card1", "pick:fire", "put:card2", "go:exit"],
  7: ["put:wallL", "go:wallL", "pick:ladder", "go:backB", "put:stairs", "put:wallU",
    "go:wallU", "pick:key", "put:gate"],
  8: ["put:door1", "go:door1", "pick:bridgePic", "put:bridgeFrame", "pick:deer", "put:door2",
    "go:door2", "pick:lampPic", "put:lampFrame", "use:recall", "put:door3", "go:door3",
    "pick:key", "put:lock4", "go:door4"],
};

for (const id of IDS) {
  test(`${id}：少任一必要步驟就出不去`, () => {
    for (const banned of NECESSARY[id]) {
      const entries = explore(Frames.start(id), a => !name(a).startsWith(banned));
      assert.equal(shortest(entries), null, `第 ${id} 房不做 ${banned} 仍可過關`);
    }
  });
}

test("4、8：不能直達，也不會困在孤島", () => {
  // 第 4 房：不准踏上鴉島，就永遠到不了鹿島、拿不到鹿牌和鑰匙。
  const four = explore(Frames.start("4"), (a, before, after) => after.island !== "B");
  assert.ok(four.every(({ state }) => state.island === "A" && state.hold !== "deer" && state.hold !== "key"));
  // 鹿牌沒掛過之前，任何收回鈴都召不到它。
  for (const { state, edges } of full("4")) {
    for (const { chosen, to } of edges) {
      if (chosen.type !== "use" || isReset(chosen)) continue;
      if (!state.seen.hung.deer) assert.equal(full("4")[to].state.at.deer, state.at.deer);
    }
  }

  // 第 8 房：同樣一定先經過鴉島；開鎖前月牌不動、出口台上不去。
  const eight = explore(Frames.start("8"), (a, before, after) => after.island !== "B");
  assert.ok(eight.every(({ state }) => state.island === "A" && state.hold !== "key"));
  for (const { state } of full("8")) {
    assert.equal(state.at.moon, "door4");
    if (!state.on.door4) assert.notEqual(state.island, "X");
  }
  const locked = explore(Frames.start("8"), a => name(a) !== "put:lock4");
  assert.ok(locked.every(({ state }) => state.island !== "X"));

  // 不靠歸位鈴：任何可達狀態都走得出目前這座島（或已經過關）。
  for (const id of ["4", "8"]) {
    for (const { state } of full(id)) {
      if (Frames.solved(state)) continue;
      const stay = explore(state, (a, before) => !isReset(a) && before.island === state.island);
      assert.ok(stay.some(entry => entry.state.island !== state.island || Frames.solved(entry.state)),
        `第 ${id} 房困在 ${state.island}：${stateKey(state)}`);
    }
  }
});

test("7：照設計稿原樣（沒有鑰匙與鎖）只有 6 步，達不到混合房下限", () => {
  const room = Frames.rooms["7"];
  const items = { ...room.items };
  delete items.key;
  const original = {
    ...room,
    items,
    slots: room.slots.filter(s => s.id !== "gate"),
    slotById: { ...room.slotById },
    goal: s => s.island === "C",
  };
  delete original.slotById.gate;
  Frames.rooms["7原"] = original;
  try {
    const best = shortest(explore(Frames.start("7原")));
    assert.equal(best.steps, 6);
    assert.deepEqual(best.solution.filter(a => Frames.stepCost(a) && a.type !== "drop").map(name),
      ["put:wallL", "go:wallL", "go:backB", "put:stairs", "put:wallU", "go:wallU"]);
  } finally {
    delete Frames.rooms["7原"];
  }
});

test("2：只掛第一張牌停在鴉島；把牌拿下來門就死了", () => {
  const atCrow = play(Frames.start("2"), "pick:crow", "put:door1", "go:door1");
  assert.equal(atCrow.island, "B");
  assert.equal(can(atCrow, "go:door2"), false);
  assert.equal(Frames.solved(atCrow), false);
  const removed = play(Frames.start("2"), "pick:crow", "put:door1", "pick:crow");
  assert.equal(can(removed, "go:door1"), false);
  assert.equal(removed.island, "A");
});

test("3：瀑布畫、斷橋畫都走不到出口，可以拿下來重放", () => {
  for (const wrong of ["fall", "broken"]) {
    const hung = play(Frames.start("3"), `pick:${wrong}`, "put:frame");
    assert.equal(can(hung, "go:exit"), false);
    assert.equal(Frames.solved(hung), false);
    const fixed = play(hung, `pick:${wrong}`, "drop:home:A", "pick:rail", "put:frame", "go:exit");
    assert.equal(Frames.solved(fixed), true);
  }
});

test("4：不召回就停在鹿島；把鹿牌掛到鹿島的門只會回到鹿島", () => {
  const atDeer = play(Frames.start("4"),
    "pick:crow", "put:door1", "go:door1", "pick:deer", "put:door2", "go:door2");
  const holding = play(atDeer, "pick:key");
  assert.equal(can(holding, "go:door3"), false);
  assert.equal(holding.island, "C");
  const looped = play(atDeer, "use:recallC", "pick:deer", "put:door3", "go:door3");
  assert.equal(looped.island, "C");
  assert.equal(Frames.solved(looped), false);
  const home = play(atDeer, "use:recallC", "pick:crow", "put:door3", "pick:key", "go:door3");
  assert.equal(home.island, "B");
  assert.equal(Frames.solved(play(home, "put:gate")), true);
});

test("鑰匙是口袋物：抱著東西也撿得起來、開得了鎖，歸位鈴收回原處", () => {
  const atDeer = play(Frames.start("4"),
    "pick:crow", "put:door1", "go:door1", "pick:deer", "put:door2", "go:door2", "use:recallC", "pick:crow");
  const withKey = play(atDeer, "pick:key");
  assert.equal(withKey.hold, "crow");
  assert.equal(withKey.at.key, "pocket");
  assert.equal(can(withKey, "drop:home:C"), true);
  assert.deepEqual(Frames.load("4", Frames.save(withKey)), withKey);
  assert.equal(play(withKey, "use:resetC").at.key, "home:C");
  assert.equal(Frames.load("4", { ...Frames.save(withKey), hold: "key" }).at.key, "home:C");
  const home = play(withKey, "put:door3", "go:door3");
  assert.equal(Frames.solved(play(home, "put:gate")), true);
});

test("5：熄燈牌請不動守衛；第二幅配錯出口不開", () => {
  const dark = play(Frames.start("5"), "pick:fire", "drop:home:A", "pick:darkLamp", "put:card1");
  assert.equal(can(dark, "pick:ladderWords"), false);
  assert.equal(can(dark, "go:exit"), false);
  const half = play(Frames.start("5"), "pick:fire", "drop:home:A", "pick:litLamp", "put:card1",
    "pick:ladderWords", "drop:home:Ar", "pick:darkLamp", "put:card2");
  assert.equal(can(half, "go:exit"), false);
  assert.equal(Frames.solved(half), false);
  // 把第一張牌拿掉，守衛回到原位，右側又過不去。
  const blocked = play(half, "pick:litLamp");
  assert.equal(can(blocked, "pick:darkLamp"), false);
  assert.equal(can(blocked, "pick:ladderWords"), false);       // 木梯牌留在右側地上
});

test("7：梯畫放錯牆沒有門；沒帶鑰匙到上牆那端打不開", () => {
  const atBank = play(Frames.start("7"), "pick:doorPic", "put:wallL", "go:wallL", "pick:ladder", "go:backB");
  const wrongWall = play(Frames.start("7"), "pick:fall", "put:stairs");
  assert.equal(can(wrongWall, "go:wallL"), false);
  assert.equal(can(wrongWall, "put:wallU"), false);
  const high = play(atBank, "put:stairs", "pick:doorPic", "put:wallU", "go:wallU");
  assert.equal(high.island, "C");
  assert.equal(Frames.solved(high), false);
  assert.equal(can(high, "put:gate"), false);
  assert.equal(high.hold, null);
  // 梯畫拿下來石階就消失，上牆又搆不到。
  const down = play(atBank, "put:stairs", "pick:ladder", "drop:home:A", "pick:doorPic");
  assert.equal(can(down, "put:wallU"), false);
});

test("8：燈畫放錯沒有橋；沒點燈看不到鑰匙；甲牌開鎖前拿不到", () => {
  const atCrow = play(Frames.start("8"), "pick:crow", "put:door1", "go:door1");
  assert.equal(can(atCrow, "pick:moon"), false);
  const noBridge = play(atCrow, "pick:lampPic", "put:bridgeFrame");
  assert.equal(can(noBridge, "pick:deer"), false);
  const atDeer = play(atCrow, "pick:bridgePic", "put:bridgeFrame", "pick:deer", "put:door2", "go:door2");
  assert.equal(atDeer.island, "C");
  assert.equal(can(atDeer, "pick:key"), false);
  const back = play(atDeer, "use:recallC", "pick:crow", "put:door3", "go:door3");
  assert.equal(back.island, "B");
  assert.equal(can(back, "go:door4"), false);
  assert.equal(Frames.solved(back), false);
});

test("歸位鈴只保留扣住的鎖；收回鈴不召回沒掛過的牌", () => {
  const opened = play(Frames.start("8"), "pick:crow", "put:door1", "go:door1", "pick:bridgePic",
    "put:bridgeFrame", "pick:deer", "put:door2", "pick:lampPic", "go:door2", "put:lampFrame",
    "use:recallC", "pick:crow", "put:door3", "pick:key", "go:door3", "put:lock4");
  const reset = play(opened, "use:resetB");
  assert.equal(reset.island, "A");
  assert.deepEqual(reset.on, { door4: true });
  assert.equal(reset.at.key, "lock4");
  assert.equal(reset.at.crow, "home:A");
  assert.deepEqual(reset.seen.hung, {});
  assert.deepEqual(Frames.load("8", Frames.save(reset)), reset);
  const atCrow = play(Frames.start("4"), "pick:crow", "put:door1", "go:door1", "use:recallB");
  assert.equal(atCrow.at.crow, "home:B");
  assert.equal(atCrow.at.deer, "home:B");
});

test("缺角牌：走進去原地彈回（本六房沒放，用假房驗機制）", () => {
  const room = Frames.rooms["2"];
  Frames.rooms["2缺"] = {
    ...room,
    items: { ...room.items, crow: { ...room.items.crow, chipped: true } },
  };
  try {
    const hung = play(Frames.start("2缺"), "pick:crow", "put:door1");
    const pos = Frames.spawn(hung);
    assert.equal(Frames.run(hung, parse("go:door1"), pos).outcome, "bounce");
    const bounced = play(hung, "go:door1");
    assert.equal(bounced.island, "A");
    assert.deepEqual(bounced.at, hung.at);
  } finally {
    delete Frames.rooms["2缺"];
  }
});

test("同一份腳本可直接在瀏覽器載入", () => {
  const context = vm.createContext({});
  vm.runInContext(require('../tools/code-files.cjs').readWithParts("js/puzzles/puzzle-frames.js"), context);
  assert.equal(vm.runInContext("PuzzleFrames.start(2).room", context), "2");
});

test("輸出六房盤面圖（進房時、解開時）", () => {
  fs.mkdirSync(SVG_DIR, { recursive: true });
  for (const id of IDS) {
    const svg = Frames.toSvg(Frames.start(id), shortest(full(id)).solution);
    assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>"));
    assert.doesNotMatch(svg, /undefined|NaN/);
    fs.writeFileSync(path.join(SVG_DIR, `room-${id}.svg`), svg, "utf8");
  }
});
