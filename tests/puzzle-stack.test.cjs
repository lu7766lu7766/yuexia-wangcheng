const assert = require("node:assert/strict");
const { readFileSync, mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const puzzle = require("../js/puzzles/puzzle-stack.js");

const limits = {
  learn: { steps: [2, 4], rate: 1, destinations: 4, mechanisms: 3, items: 4 },
  hard: { steps: [5, 10], rate: 0.15, destinations: 6, mechanisms: 5, items: 5 },
  mixed: { steps: [8, 16], rate: 0.05, destinations: 8, mechanisms: 7, items: 7 },
};
const ids = [2, 3, 4, 5, 7, 8];
const walk = ({ type, id }) => type === "go" && id !== "exit";
const stepCost = action => Number(!walk(action) && action.type !== "pick");
const key = state => JSON.stringify(puzzle.save(state));

function discover(id) {
  const states = [];
  const byKey = new Map();

  function visit(state) {
    const code = key(state);
    if (!byKey.has(code)) {
      byKey.set(code, states.length);
      states.push({ state, edges: [], incoming: [] });
    }
    return byKey.get(code);
  }

  visit(puzzle.start(id));
  for (let index = 0; index < states.length; index++) {
    const entry = states[index];
    const { state } = entry;
    const before = key(state);
    const room = puzzle.rooms[id];
    for (const action of puzzle.actions(state)) {
      const next = puzzle.apply(state, action);
      assert.notEqual(next, state);
      const { durationSec, segments } = puzzle.run(next);
      assert.ok(durationSec > 0 && durationSec <= 2.5,
        `${id} ${state.island} ${action.type}:${action.id} 花了 ${durationSec} 秒`);
      assert.deepEqual(segments[0].from, puzzle.position(state));
      for (const segment of segments) {
        for (const point of [segment.from, segment.to]) {
          assert.ok(point.x >= 0 && point.x <= room.width && point.y >= 120 && point.y <= 470);
        }
      }
      if (action.type !== "go" && action.id !== "reset") {
        const site = room.sites[state.island];
        const stand = puzzle.location(state, action);
        assert.ok(stand.x >= site.left && stand.x <= site.right);
        if (action.type === "put") {
          const slot = room.slots[action.id];
          const y = typeof slot.y === "function" ? slot.y(state) : slot.y;
          assert.ok(Math.hypot(stand.x - slot.x, stand.y - y) <= 115);
        }
      }
      const last = segments.at(-1).to;
      if (action.id !== "exit") assert.deepEqual(last, puzzle.position(next));
      if (walk(action)) {
        if (state.hold && Object.hasOwn(room.homes, state.island)) assert.ok(durationSec <= 2);
        assert.ok(Math.abs(last.y - segments[0].from.y) <= 115);
        assert.equal(durationSec, Math.abs(last.x - segments[0].from.x) / (state.hold ? 200 : 240) +
          Number(last.level !== segments[0].from.level));
      }
      const to = visit(next);
      entry.edges.push({ to, action, sec: durationSec });
      states[to].incoming.push(index);
    }
    assert.equal(key(state), before);
    assert.deepEqual(puzzle.load(id, JSON.parse(before)), state, `存檔失敗 ${before}`);
  }
  return states;
}

function shortest(states, goals, allow = () => true) {
  const seen = new Set();
  const parents = new Map();
  let layer = new Set([0]);
  for (let steps = 0; layer.size; steps++) {
    const next = new Set();
    for (const index of layer) {
      if (seen.has(index)) continue;
      seen.add(index);
      if (goals.has(index)) {
        const actions = [];
        let cursor = index;
        while (parents.has(cursor)) {
          const edge = parents.get(cursor);
          actions.unshift(edge.action);
          cursor = edge.from;
        }
        return { steps, actions };
      }
      for (const edge of states[index].edges) {
        if (!allow(states[index].state, edge.action) || seen.has(edge.to)) continue;
        if (stepCost(edge.action) === 0) {
          if (!layer.has(edge.to)) parents.set(edge.to, { from: index, action: edge.action });
          layer.add(edge.to);
        } else if (!layer.has(edge.to) && !next.has(edge.to)) {
          parents.set(edge.to, { from: index, action: edge.action });
          next.add(edge.to);
        }
      }
    }
    layer = next;
  }
  return { steps: Infinity };
}

function timedActions(states, start) {
  // 快進到每個走得到的互動，保留沿平台移動的最短實際耗時。
  const pending = new Map([[start, 0]]);
  const visited = new Set();
  const actions = new Map();
  while (pending.size) {
    const [index, time] = [...pending].reduce((best, entry) => entry[1] < best[1] ? entry : best);
    pending.delete(index);
    visited.add(index);
    for (const edge of states[index].edges) {
      const sec = time + edge.sec;
      if (!walk(edge.action)) {
        const id = edge.action.type + ":" + edge.action.id + ":" + edge.to;
        if (sec < (actions.get(id)?.sec ?? Infinity)) actions.set(id, { to: edge.to, sec });
      } else if (!visited.has(edge.to) && sec < (pending.get(edge.to) ?? Infinity)) pending.set(edge.to, sec);
    }
  }
  return [...actions.values()];
}

function randomTrials(states, goals) {
  const choicesByState = new Map();
  let successes = 0;
  for (let trial = 1; trial <= 2000; trial++) {
    let seed = Math.imul(0x9e3779b9, trial) >>> 0;
    let index = 0;
    let sec = 60;
    while (!goals.has(index)) {
      if (!choicesByState.has(index)) choicesByState.set(index, timedActions(states, index));
      const choices = choicesByState.get(index);
      assert.ok(choices.length > 0);
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const choice = choices[Math.floor(seed / 0x100000000 * choices.length)];
      sec -= choice.sec;
      if (sec < 0) break;
      index = choice.to;
    }
    if (goals.has(index)) successes++;
  }
  return successes;
}

function play(state, instructions) {
  return instructions.reduce((state, entry) => {
    const [type, id] = entry.split(":");
    const action = { type, id };
    assert.ok(puzzle.actions(state).some(move => move.type === type && move.id === id),
      `${state.room} 房 ${state.island} 無法 ${entry}，盤面 ${key(state)}`);
    return puzzle.apply(state, action);
  }, state);
}

function unavailable(state, type, id) {
  assert.equal(puzzle.apply(state, { type, id }), state);
  assert.equal(puzzle.actionCostSec(state, { type, id }), 0);
  assert.ok(!puzzle.solved(state));
}

const choices = (type, ...ids) => ids.map(id => [type, id]);
const necessary = {
  2: [...choices("put", "base-slot", "mid-slot", "top-slot"), ["go", "exit"]],
  3: [...choices("put", "split-left", "split-right"), ["use", "latch"], ["go", "exit"]],
  4: [...choices("put", "stair-1", "stair-2", "stair-3", "bridge-1", "bridge-2", "bridge-3"),
    ["use", "latch"], ["go", "exit"]],
  5: [...choices("put", "base-slot", "mid-left", "mid-right", "top-left", "top-right"),
    ["use", "latch"], ["go", "exit"]],
  7: [...choices("put", "stair-1", "stair-2", "stair-3", "mount", "bridge-1", "bridge-2"),
    ["use", "key"], ["go", "exit"]],
  8: [...choices("put", "split-left", "split-right", "base-slot", "mid-slot", "top-slot", "bridge-mount", "bridge-core"),
    ["pick", "wide"], ["go", "exit"]],
};

function strictCross(a, b, c, d) {
  const orient = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return orient(a, b, c) * orient(a, b, d) < 0 && orient(c, d, a) * orient(c, d, b) < 0;
}

function checkBoard(id, states, route) {
  const room = puzzle.rooms[id];
  const limit = limits[room.tier];
  assert.ok(room.width <= 1700);
  assert.equal(room.height, 540);
  assert.equal(room.floor, 470);
  assert.ok(Object.keys(room.slots).length <= limit.destinations);
  assert.ok(Object.keys(room.items).length <= limit.items);
  const frames = new Set(Object.entries(room.slots).filter(([, slot]) => slot.frame)
    .flatMap(([, slot]) => Object.keys(room.items).filter(item => slot.accepts(item))));
  assert.ok(Object.keys(room.controls).length + frames.size <= limit.mechanisms);

  const pads = [...Object.values(room.slots), ...Object.values(room.controls), room.sites[room.door]];
  for (const [index, a] of pads.entries()) {
    for (const b of pads.slice(index + 1)) {
      if (Math.abs(a.x - b.x) >= 110) continue;
      for (const { state } of states) {
        const y = pad => typeof pad.y === "function" ? pad.y(state) : pad.y;
        if (y(a) === null || y(b) === null) continue;
        assert.ok(Math.hypot(a.x - b.x, y(a) - y(b)) >= 110, `${a.name} 和 ${b.name} 太近`);
      }
    }
  }

  // 不把折返的同一段算成兩條路，也不把共用端點算成相交。
  const paths = new Map();
  for (const state of route) {
    const lastRun = puzzle.run(state);
    if (!walk(lastRun.action)) continue;
    const { from, to } = lastRun.segments[0];
    const pair = [from, to].map(({ x, y }) => x + "," + y).sort().join("/");
    paths.set(pair, [from, to]);
  }
  const legs = [...paths.values()];
  const crossings = legs.reduce((total, [a, b], index) =>
    total + legs.slice(index + 1).filter(([c, d]) => strictCross(a, b, c, d)).length, 0);
  assert.ok(crossings <= 1, `${id} 房交叉 ${crossings} 次`);
}

for (const id of ids) {
  test(`${id} ${puzzle.rooms[id].name}：最短步數、必要操作、亂按、盤面與存檔`, t => {
    const states = discover(id);
    const goals = new Set(states.flatMap(({ state }, index) => puzzle.solved(state) ? [index] : []));
    assert.ok(goals.size > 0);
    const best = shortest(states, goals);
    const successes = randomTrials(states, goals);
    const { steps, rate } = limits[puzzle.rooms[id].tier];
    t.diagnostic(`最短 ${best.steps} 步，亂按 ${successes}/2000，可達 ${states.length} 狀態`);
    assert.ok(best.steps >= steps[0] && best.steps <= steps[1]);
    assert.ok(successes / 2000 <= rate);

    const recoverable = new Set(goals);
    for (const index of recoverable) {
      for (const previous of states[index].incoming) recoverable.add(previous);
    }
    assert.equal(recoverable.size, states.length);
    for (const [type, target] of necessary[id]) {
      const missing = shortest(states, goals, (_, action) => action.type !== type || action.id !== target);
      assert.equal(missing.steps, Infinity, `漏做 ${type}:${target} 仍然出得去`);
    }

    if (id === 4) {
      const bridgeOrders = new Set();
      for (const { state } of states) {
        const order = [1, 2, 3].map(index =>
          Object.keys(state.at).find(item => state.at[item] === "bridge-" + index));
        if (order.every(Boolean)) bridgeOrders.add(order.join(","));
      }
      assert.equal(bridgeOrders.size, 6);
    }
    if (id === 7) {
      const carry = (state, action, item, slot) => action.type === "pick" &&
        action.id === item && state.at[item] === slot;
      assert.equal(shortest(states, goals, (state, action) => !carry(state, action, "rack", "mount")).steps, Infinity);
      assert.equal(shortest(states, goals, (state, action) =>
        !["bridge-1", "bridge-2"].some(slot => carry(state, action, "three", slot))).steps, Infinity);
    }

    const initial = puzzle.start(id);
    const route = [];
    const finished = best.actions.reduce((state, action) => {
      const next = puzzle.apply(state, action);
      assert.notEqual(next, state);
      assert.equal(puzzle.run(next).durationSec, puzzle.actionCostSec(state, action));
      route.push(next);
      return next;
    }, initial);
    assert.ok(puzzle.solved(finished));
    assert.deepEqual(puzzle.actions(finished), []);
    if (id === 7) {
      const withKey = route.find(state => state.seen?.key === true);
      assert.deepEqual(play(withKey, ["use:reset"]), initial);
    }
    checkBoard(id, states, route);

    for (const record of [
      null, {}, { ...initial, v: 99 }, { ...initial, island: "高台捷徑" },
      { ...initial, hold: Object.keys(initial.at)[0] }, { ...initial, at: [] },
      { ...initial, on: { invented: true } }, { ...initial, on: { exit: true } },
      { ...initial, on: { exit: false } }, { ...initial, seen: { invented: true } },
    ]) assert.deepEqual(puzzle.load(id, record), initial);

    const first = Object.keys(initial.at)[0];
    assert.deepEqual(puzzle.load(id, { ...initial, at: { ...initial.at, [first]: "無此凹槽" } }), initial);

    const svg = puzzle.toSvg(initial, finished, route);
    assert.match(svg, /進房時.*解開時/s);
    assert.match(svg, /<path class="arrow"/);
    const directory = process.env.STACK_SVG_DIR;
    if (directory) {
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, `room-${id}.svg`), svg);
    }
  });
}

test("第 2、3 房誤路：榫槽順序、全框堵路及單側框缺路", () => {
  const wrongStone = play(puzzle.start(2), ["pick:small", "go:base"]);
  unavailable(wrongStone, "put", "base-slot");
  unavailable(wrongStone, "go", "big-top");
  const largeOnly = play(puzzle.start(2), ["pick:big", "go:base", "put:base-slot", "go:big-top"]);
  unavailable(largeOnly, "go", "mid-top");

  const whole = play(puzzle.start(3), ["pick:wide", "go:apron", "put:whole"]);
  unavailable(whole, "go", "left-ledge");
  unavailable(whole, "go", "exit");
  const oneSide = play(whole, ["pick:wide", "put:split-left", "go:left-ledge"]);
  unavailable(oneSide, "go", "right-ledge");
});

test("第 4 房誤路：錯序上不了階，先做平橋也被閘門擋", () => {
  const init = puzzle.start(4);
  const tooHigh = play(init, ["pick:two", "go:rack", "put:stair-1"]);
  unavailable(tooHigh, "go", "stair-1");
  const bridge = play(init, [
    "pick:three", "go:rack", "go:bank", "put:bridge-1", "go:rack", "go:pile",
    "pick:one", "go:rack", "go:bank", "go:bridge-1", "put:bridge-2",
    "go:bank", "go:rack", "go:pile", "pick:two", "go:rack", "go:bank", "go:bridge-1",
    "go:bridge-2", "put:bridge-3", "go:bridge-3",
  ]);
  unavailable(bridge, "go", "door");
  const latch = play(init, [
    "pick:one", "go:rack", "put:stair-1", "go:pile", "pick:two", "go:rack", "put:stair-2",
    "go:pile", "pick:three", "go:rack", "put:stair-3", "go:stair-1", "go:stair-2",
    "go:stair-3", "go:latch", "use:latch",
  ]);
  const reset = play(latch, ["use:reset"]);
  assert.deepEqual(reset, { ...init, on: { latch: true } });
});

test("第 5 房誤路：只疊左塔上不了右塔，先疊右塔也過不了閘", () => {
  const base = play(puzzle.start(5), [
    "pick:big", "go:base", "put:base-slot", "go:pile", "pick:right", "go:base", "go:left-base",
    "put:mid-left", "go:base", "go:pile", "pick:left", "go:base", "go:left-base", "go:right-base",
    "put:mid-right", "go:left-base", "go:base", "go:pile", "pick:small", "go:base", "go:left-base",
  ]);
  const rightFirst = play(base, ["go:right-base", "go:right-mid", "put:top-right", "go:right-top"]);
  unavailable(rightFirst, "go", "door");
  const left = play(base, ["go:left-mid", "put:top-left", "go:left-top", "go:latch", "use:latch"]);
  const rightWithoutSmall = play(left, ["go:left-top", "go:left-mid", "go:left-base", "go:right-base", "go:right-mid"]);
  unavailable(rightWithoutSmall, "go", "right-top");
  const locked = play(left, ["use:reset"]);
  assert.deepEqual(locked, { ...puzzle.start(5), on: { latch: true } });
});

test("第 7 房誤路：先補頂階掛不上橋，橋沒拆乾淨也裝不回頂階", () => {
  const mid = play(puzzle.start(7), [
    "pick:one", "go:rack", "put:stair-1", "go:pile", "pick:two", "go:rack", "put:stair-2", "go:pile",
  ]);
  const top = play(mid, [
    "pick:three", "go:rack", "put:stair-3", "go:pile", "pick:rack", "go:rack", "go:stair-1", "go:stair-2",
  ]);
  unavailable(top, "put", "mount");
  unavailable(play(top, ["go:stair-3"]), "go", "door");
  const mounted = play(mid, ["pick:rack", "go:rack", "go:stair-1", "go:stair-2", "put:mount"]);
  const bridge = play(mounted, [
    "go:stair-1", "go:rack", "go:pile", "pick:dot", "go:rack", "go:stair-1", "go:stair-2", "put:bridge-1",
  ]);
  unavailable(bridge, "pick", "rack");
  const carryingTop = play(bridge, ["go:stair-1", "go:rack", "go:pile", "pick:three", "go:rack"]);
  unavailable(carryingTop, "put", "stair-3");
});

test("第 8 房誤路：全框或單邊框都蓋住石座，空橋架過不了溝", () => {
  const initial = puzzle.start(8);
  const full = play(initial, ["pick:big", "go:apron", "go:base"]);
  unavailable(full, "put", "base-slot");
  const split = play(initial, ["go:apron", "pick:wide", "put:split-left", "go:pile", "pick:big", "go:apron", "go:base"]);
  unavailable(split, "put", "base-slot");
  const tower = play(split, [
    "go:apron", "go:pile", "drop:pile", "pick:half", "go:apron", "put:split-right", "go:pile",
    "pick:big", "go:apron", "go:base", "put:base-slot", "go:apron", "go:pile", "pick:medium", "go:apron",
    "go:base", "go:big-top", "put:mid-slot", "go:base", "go:apron", "go:pile", "pick:small", "go:apron", "go:base",
    "go:big-top", "go:mid-top", "put:top-slot", "go:small-top", "go:shelf", "pick:rack", "put:bridge-mount", "go:bridge-base",
  ]);
  unavailable(tower, "go", "bridge-end");
  unavailable(tower, "go", "exit");
});

test("支撐物承重、手上只抱一件，存檔不含動畫且瀏覽器全域可用", () => {
  const placed = play(puzzle.start(2), [
    "pick:big", "go:base", "put:base-slot", "go:pile", "pick:medium", "go:base",
  ]);
  unavailable(placed, "pick", "big");
  const occupied = play(placed, ["go:big-top", "put:mid-slot", "go:base"]);
  unavailable(occupied, "pick", "big");
  const bad = puzzle.save(occupied);
  delete bad.at.big;
  assert.deepEqual(puzzle.load(2, bad), puzzle.start(2));
  const orphan = puzzle.save(occupied);
  orphan.at.big = "home:pile";
  assert.deepEqual(puzzle.load(2, orphan), puzzle.start(2));
  const doorWithoutTower = { ...puzzle.start(2), island: "door" };
  assert.deepEqual(puzzle.load(2, doorWithoutTower), puzzle.start(2));
  const saved = puzzle.save(occupied);
  assert.equal(puzzle.run(puzzle.load(2, saved)), null);
  assert.deepEqual(puzzle.load(2, saved), occupied);
  saved.at.big = "home:pile";
  assert.equal(occupied.at.big, "base-slot");
  const context = vm.createContext({});
  vm.runInContext(readFileSync(join(__dirname, "../js/puzzles/puzzle-stack.js"), "utf8"), context);
  assert.equal(context.PuzzleStack.start(7).room, "7");
});

test("已經解開、盤面卻不見的存檔：補上的樣子真的是解開的，讀得回來，也走得到", () => {
  for (const id of Object.keys(PuzzleStack.rooms)) {
    const end = PuzzleStack.ending(id), key = s => JSON.stringify([Object.entries(s.at).sort(), Object.keys(s.on).sort(), !!s.seen]);
    assert.equal(PuzzleStack.rooms[id].unlocked(end), true, id);
    assert.equal(key(PuzzleStack.load(id, PuzzleStack.save(end))), key(end), id);
    const queue = [PuzzleStack.start(id)], seen = new Set([JSON.stringify(queue[0])]);
    let hit = false;
    for (let i = 0; i < queue.length && !hit; i++) {
      hit = !queue[i].hold && key(queue[i]) === key(end);
      for (const act of PuzzleStack.actions(queue[i])) {
        const next = PuzzleStack.apply(queue[i], act), k = JSON.stringify(next);
        if (!seen.has(k)) { seen.add(k); queue.push(next); }
      }
    }
    assert.ok(hit, id + "：玩家自己也擺得出這個樣子");
  }
});
