const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");
const pipes = require("../puzzle-pipes.js");

const limits = {
  learn: { minimum: 2, random: 20 },
  hard: { minimum: 5, random: 3 },
  mixed: { minimum: 8, random: 1 },
};
const ids = [2, 3, 4, 5, 7, 8];

function play(state, ...sequence) {
  for (const action of sequence) {
    assert.ok(pipes.actions(state).includes(action), `第 ${state.room} 房無法操作 ${action}`);
    state = pipes.apply(state, action);
  }
  return state;
}

function key(state) {
  // 球停在哪只影響演出；有無一趟結果會影響歸位鈴是否可操作。
  return JSON.stringify([pipes.save(state), pipes.run(state) !== null]);
}

function explore(initial) {
  const entries = [];
  const byKey = new Map();
  let longestMs = 0;
  function visit(state) {
    const id = key(state);
    if (!byKey.has(id)) {
      byKey.set(id, entries.length);
      entries.push({ state, edges: [], from: [] });
    }
    return byKey.get(id);
  }
  visit(initial);
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index];
    const { state } = entry;
    const saved = pipes.save(state);
    const loaded = pipes.load(state.room, JSON.parse(JSON.stringify(saved)));
    const { lastRun, ...persistent } = state;
    assert.deepEqual(loaded, persistent);
    const before = key(state);
    for (const action of pipes.actions(state)) {
      const next = pipes.apply(state, action);
      assert.notEqual(next, state, `無效操作被列出：${action}`);
      if (action === "send" || action === "ring") {
        const { durationMs, path } = pipes.run(next);
        assert.ok(durationMs > 0 && durationMs <= 2500);
        longestMs = Math.max(longestMs, durationMs);
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1], b = path[i];
          assert.equal(Math.abs(a.x - b.x) + Math.abs(a.y - b.y), 1);
          assert.equal("nesw"[("nesw".indexOf(a.exit) + 2) % 4], b.enter);
        }
      }
      const id = visit(next);
      const cost = Number(!action.startsWith("walk:"));
      entry.edges.push({ id, cost });
      entries[id].from.push(index);
    }
    assert.equal(key(state), before);
  }
  return { entries, longestMs };
}

function walkClosure(entries, starts) {
  const visited = new Set(starts);
  for (const id of visited) {
    for (const edge of entries[id].edges) {
      if (edge.cost === 0) visited.add(edge.id);
    }
  }
  return visited;
}

function shortest(entries, goals, start = 0) {
  // 每一層先走遍所有零成本站位，再把一次機關操作的結果放到下一層。
  const visited = new Set();
  let layer = new Set([start]);
  for (let steps = 0; layer.size; steps++) {
    const next = new Set();
    for (const id of walkClosure(entries, layer)) {
      if (goals.has(id)) return steps;
      if (visited.has(id)) continue;
      visited.add(id);
      for (const edge of entries[id].edges) {
        if (edge.cost && !visited.has(edge.id)) next.add(edge.id);
      }
    }
    layer = next;
  }
  return Infinity;
}

function randomTrials(entries, goals, start = 0) {
  // 提示關閉。每次可自由走到目前連通的站位，再均勻抽一次能做的機關操作。
  const candidates = entries.map((entry, id) => [...walkClosure(entries, [id])]
    .flatMap(at => entries[at].edges.filter(edge => edge.cost)));
  let successes = 0;
  for (let trial = 1; trial <= 20; trial++) {
    let seed = Math.imul(0x9e3779b9, trial) >>> 0;
    let id = start;
    for (let press = 0; press < 80 && !goals.has(id); press++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const choices = candidates[id];
      id = choices[Math.floor(seed / 0x100000000 * choices.length)].id;
    }
    successes += Number(goals.has(id));
  }
  return successes;
}

for (const id of ids) {
  const hall = pipes.rooms[id];
  test(`${id} ${hall.name}：步數、亂按、窮舉復原與存檔`, t => {
    const { entries, longestMs } = explore(pipes.start(id));
    const goals = new Set(entries.keys());
    for (const index of goals) {
      if (!pipes.solved(entries[index].state)) goals.delete(index);
    }
    assert.ok(goals.size > 0);
    const steps = shortest(entries, goals);
    const random = randomTrials(entries, goals);
    t.diagnostic(`最短 ${steps} 步，亂按 ${random}/20，可達狀態 ${entries.length}，最長單趟 ${longestMs} ms`);
    assert.ok(steps >= limits[hall.tier].minimum);
    assert.ok(random <= limits[hall.tier].random);

    const canSolve = new Set(goals);
    for (const index of canSolve) {
      for (const previous of entries[index].from) canSolve.add(previous);
    }
    assert.equal(canSolve.size, entries.length, "從任一可達狀態都必須能解開");
    if (id === 8) {
      const carrying = key(pipes.start(8, { hasPipe: true }));
      const start = entries.findIndex(entry => key(entry.state) === carrying);
      assert.ok(start >= 0);
      const carryingSteps = shortest(entries, goals, start);
      const carryingRandom = randomTrials(entries, goals, start);
      t.diagnostic(`已帶管節入房：最短 ${carryingSteps} 步，亂按 ${carryingRandom}/20`);
      assert.ok(carryingSteps >= limits[hall.tier].minimum);
      assert.ok(carryingRandom <= limits[hall.tier].random);
    }
  });
}

function wrong(state, stop) {
  assert.equal(pipes.solved(state), false);
  assert.deepEqual(pipes.run(state).stop, stop);
}

const drop = (x, y, side) => ({ status: "drop", port: { x, y, side } });
const arrived = at => ({ status: "arrived", at });

test("直管間：兩個轉輪各能造成不同斷口，綠球到站才解開", () => {
  const initial = pipes.start(2);
  wrong(play(initial, "send"), drop(1, 0, "e"));
  wrong(play(initial, "turn:A", "send"), drop(2, 1, "w"));
  const done = play(initial, "turn:A", "turn:B", "send");
  assert.equal(pipes.solved(done), true);
  assert.deepEqual(pipes.run(done).stop, arrived("C"));
  assert.equal(pipes.run(done).ball, "green");
});

test("鈴室：櫃台先收綠球，兩種斷口都可以重搖鈴", () => {
  const initial = pipes.start(3);
  assert.equal(pipes.apply(initial, "ring"), initial);
  const delivered = play(initial, "send");
  wrong(delivered, arrived("C"));
  wrong(play(delivered, "ring"), drop(2, 2, "w"));
  wrong(play(delivered, "turn:A", "turn:A", "ring"), drop(1, 2, "s"));
  const done = play(delivered, "ring", "turn:A", "ring");
  assert.equal(pipes.solved(done), true);
  assert.deepEqual(pipes.run(done).stop, arrived("I"));
  assert.equal(pipes.run(done).ball, "gold");
});

function turn(state, id, count) {
  return play(state, ...Array(count).fill("turn:" + id));
}

function sendGreen(state, ids) {
  for (const id of ids) {
    const tile = pipes.rooms[state.room].tiles[id];
    const clockwise = { es: 3, nw: 1, sw: 2 };
    state = turn(state, id, clockwise[tile.ports]);
  }
  return play(state, "send");
}

test("借道：先送到櫃台，再換向走共用管", () => {
  const initial = pipes.start(4);
  wrong(play(initial, "send"), drop(1, 0, "s"));
  const delivered = sendGreen(initial, ["A", "B", "D", "E"]);
  wrong(delivered, arrived("C"));
  wrong(play(delivered, "ring"), drop(4, 5, "n"));
  let retuned = delivered;
  for (const id of ["A", "B", "D", "E"]) retuned = turn(retuned, id, 2);
  const done = play(retuned, "ring");
  assert.equal(pipes.solved(done), true);
  assert.deepEqual(pipes.run(done).stop, arrived("I"));
});

test("暗管：三窗照實際走過的次序亮，牆內斷口只回報最後一窗", () => {
  const initial = pipes.start(5);
  wrong(play(initial, "send"), drop(1, 0, "s"));
  const first = play(turn(initial, "A", 3), "send");
  wrong(first, { status: "drop", lastWindow: "W1" });
  assert.deepEqual(pipes.run(first).windows, ["W1"]);
  const second = play(turn(first, "B", 1), "send");
  wrong(second, { status: "drop", lastWindow: "W2" });
  assert.deepEqual(pipes.run(second).windows, ["W1", "W2"]);
  const third = play(turn(second, "D", 2), "send");
  wrong(third, { status: "drop", lastWindow: "W3" });
  assert.deepEqual(pipes.run(third).windows, ["W1", "W2", "W3"]);
  const delivered = play(turn(third, "E", 3), "send");
  assert.deepEqual(pipes.run(delivered).stop, arrived("C"));
  assert.deepEqual(pipes.run(delivered).path.filter(frame => frame.window).map(frame => frame.window),
    ["W1", "W2", "W3"]);
  const data = pipes.rooms[5];
  for (const [mark, name] of [["W1", "B"], ["W2", "D"], ["W3", "E"]]) {
    assert.equal(data.tiles[mark].window, data.tiles[name].mark);
    assert.ok(data.tiles[name].handle);
  }
  assert.ok(pipes.solved(play(delivered, "turn:F", "ring")));
});

test("水車：升平台後可等，樓下寄件與歸位可達，樓上可召回", () => {
  const initial = pipes.start(7);
  assert.equal(pipes.apply(initial, "walk:upper"), initial);
  assert.equal(pipes.apply(initial, "turn:J"), initial);
  wrong(play(initial, "send"), drop(1, 0, "s"));
  const delivered = sendGreen(initial, ["A", "B", "D", "E"]);
  wrong(delivered, arrived("C"));
  assert.deepEqual(pipes.run(delivered).effects, [{ at: 8, lift: "upper" }]);
  assert.equal(delivered.lift, "upper");

  const recalledBelow = play(delivered, "call", "reset");
  assert.equal(recalledBelow.lift, "floor");
  assert.equal(recalledBelow.position, "floor");
  assert.equal(recalledBelow.step, 1);
  // 歸位後，樓下仍能再送綠球讓水車抬升。
  assert.equal(sendGreen(recalledBelow, ["A", "B", "D", "E"]).lift, "upper");

  const upstairs = play(delivered, "walk:upper", "ring");
  wrong(upstairs, drop(5, 4, "e"));
  assert.equal(upstairs.lift, "floor");
  assert.equal(pipes.apply(upstairs, "walk:floor"), upstairs);
  const recalledAbove = play(upstairs, "call");
  assert.equal(recalledAbove.lift, "upper");
  assert.equal(play(recalledAbove, "walk:floor").position, "floor");
  const retuned = turn(turn(turn(recalledAbove, "J", 3), "F", 1), "H", 1);
  assert.ok(pipes.solved(play(retuned, "ring")));
});

test("總收發間：前房找回的羽紋管節裝入固定缺槽，甲金球先開管閘", () => {
  const initial = pipes.start(8);
  assert.equal(pipes.apply(initial, "install"), initial);
  wrong(play(initial, "send"), drop(1, 0, "s"));
  assert.equal(pipes.rooms[8].tiles[pipes.rooms[8].missing.tile].mark, "羽紋");
  const installed = play(initial, "walk:nest", "recover", "walk:floor", "install");
  assert.equal(pipes.apply(installed, "install"), installed);
  wrong(play(installed, "send"), drop(1, 1, "s"));
  const greenA = sendGreen(installed, ["A", "B", "D"]);
  wrong(greenA, arrived("CA"));
  assert.equal(pipes.apply(greenA, "walk:annex"), greenA);
  let returnA = greenA;
  for (const id of ["A", "B", "D"]) returnA = turn(returnA, id, 2);
  const opened = play(returnA, "ring");
  wrong(opened, arrived("I"));
  assert.ok(pipes.actions(opened).includes("walk:annex"));
  assert.equal(pipes.apply(play(opened, "walk:annex"), "ring").step, 2);
  const reset = play(opened, "reset");
  assert.equal(reset.installed, true);
  assert.equal(pipes.load(8, pipes.save(reset)).installed, true);
  const greenB = sendGreen(reset, ["A", "B", "D"]);
  wrong(greenB, arrived("CB"));
  assert.ok(pipes.run(greenB).path.some(frame => frame.x === 4 && frame.y === 5));
  let returnB = greenB;
  for (const id of ["A", "B", "D"]) returnB = turn(returnB, id, 2);
  assert.ok(pipes.solved(play(returnB, "walk:annex", "ring")));
  assert.equal(play(pipes.start(8, { hasPipe: true }), "install").installed, true);
});

test("損壞資料及舊版資料回到該房入口，保留外部提供的前房旗標", () => {
  for (const id of ids) {
    const initial = pipes.start(id);
    const valid = pipes.save(initial);
    const sparse = new Array(valid.turns.length);
    for (const record of [undefined, null, [], {}, { ...valid, v: 0 },
      { ...valid, room: String(id) }, { ...valid, step: 99 }, { ...valid, position: "__proto__" },
      { ...valid, turns: [7, ...valid.turns.slice(1)] }, { ...valid, turns: sparse }]) {
      assert.deepEqual(pipes.load(id, record), initial);
    }
  }
  assert.deepEqual(pipes.load(7, { ...pipes.save(pipes.start(7)), position: "upper" }), pipes.start(7));
  assert.deepEqual(pipes.load(8, { ...pipes.save(pipes.start(8)), step: 2 }), pipes.start(8));
  assert.deepEqual(pipes.load(8, { ...pipes.save(pipes.start(8)), installed: true }), pipes.start(8));
  assert.deepEqual(pipes.load(8, { v: 0 }, { hasPipe: true }), pipes.start(8, { hasPipe: true }));
});

test("循環遇到同一格同一管口即停；同一份腳本可直接在瀏覽器載入", () => {
  const tile = (x, y, ports) => ({ x, y, ports });
  const G = { x: 0, y: 0, port: "e" };
  const join = { x: 1, y: 0, lanes: ["ws", "es"] };
  const data = { tiles: { G }, board: [[G, join, tile(2, 0, "sw")],
    [null, tile(1, 1, "ne"), tile(2, 1, "nw")]] };
  const loop = pipes.trace(data, pipes.start(2), { from: "G", to: "I", ball: "green" });
  assert.deepEqual(loop.stop, { status: "loop", at: { x: 1, y: 1, side: "n" } });
  assert.equal(loop.path.length, 6);
  assert.ok(loop.durationMs <= 2500);

  const code = readFileSync(require.resolve("../puzzle-pipes.js"), "utf8");
  const context = vm.createContext({});
  vm.runInContext(code, context);
  assert.equal(vm.runInContext("PuzzlePipes.start(2).room", context), 2);
});
