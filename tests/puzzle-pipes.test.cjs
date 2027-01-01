const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");
const pipes = require("../js/puzzles/puzzle-pipes.js");

const limits = {
  learn: { minimum: 2, maximum: 4, random: 1, destinations: 4, controls: 3 },
  hard: { minimum: 5, maximum: 10, random: 0.15, destinations: 6, controls: 5 },
  mixed: { minimum: 8, maximum: 16, random: 0.05, destinations: 8, controls: 7 },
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
  const pads = new Map();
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
      const { x, y, level } = pipes.location(state, action);
      assert.ok(Number.isFinite(x) && x >= 0 && x <= pipes.rooms[state.room].width);
      assert.ok(Number.isFinite(y) && y >= 0 && y <= pipes.rooms[state.room].height);
      assert.ok(Number.isInteger(level));
      let durationMs = 350;
      if (action === "send" || action === "ring") {
        const { path } = pipes.run(next);
        durationMs = pipes.run(next).durationMs;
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
      if (cost && state.position !== "nest") pads.set(`${action}:${x}:${y}`, { x, y });
      if (action === "reset" || action === "call") durationMs = 800;
      const landingX = cost ? x : pipes.rooms[state.room].passages[next.position][state.position];
      entry.edges.push({ id, cost, x, landingX, durationMs });
      entries[id].from.push(index);
    }
    assert.equal(key(state), before);
  }
  const controls = [...pads.values()];
  for (let i = 0; i < controls.length; i++) {
    for (const other of controls.slice(i + 1)) {
      const { x, y } = controls[i];
      assert.ok(Math.hypot(x - other.x, y - other.y) >= 110, "可操作站位至少相隔 110 px");
    }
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

function timedChoices(entries, positions, start) {
  const found = new Map([[start, null]]);
  const choices = [];
  const walkMs = distance => Math.abs(distance) * 1000 / 240;
  for (const [at, walk] of found) {
    for (const edge of entries[at].edges) {
      const firstX = walk?.firstX ?? edge.x;
      const withinMs = walk ? walk.extraMs + walkMs(walk.endX - edge.x) : 0;
      if (edge.cost) {
        choices.push({ id: edge.id, firstX, endX: edge.x, ms: withinMs + edge.durationMs });
      } else if (!found.has(edge.id)) {
        const target = positions[entries[edge.id].state.position];
        const from = positions[entries[at].state.position];
        const floorMs = target.level !== from.level ? 1000 : 0;
        found.set(edge.id, { firstX, endX: edge.landingX, extraMs: withinMs + floorMs });
      }
    }
  }
  return choices;
}

function randomTrials(entries, goals, hall, start = 0, salt = 0x9e3779b9) {
  // 均勻抽選走得到的機關。沿用上次停下的 x，走路、換層與操作都扣時間。
  const candidates = new Map();
  let successes = 0;
  let first20 = 0;
  for (let trial = 1; trial <= 2020; trial++) {
    let seed = Math.imul(salt, trial) >>> 0;
    let id = start;
    let x = hall.positions[entries[id].state.position].enter;
    let remainingMs = 60000;
    while (!goals.has(id)) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      if (!candidates.has(id)) candidates.set(id, timedChoices(entries, hall.positions, id));
      const choices = candidates.get(id);
      const pick = choices[Math.floor(seed / 0x100000000 * choices.length)];
      remainingMs -= Math.abs(x - pick.firstX) * 1000 / 240 + pick.ms;
      if (remainingMs < 0) break;
      id = pick.id;
      x = pick.endX;
    }
    if (trial <= 20) first20 += Number(goals.has(id));
    else successes += Number(goals.has(id));
  }
  return { first20, successes };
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
    const random = randomTrials(entries, goals, hall);
    /* 門檻用三組不同亂數種子都要過，不靠單一種子剛好壓線 */
    const others = [0x85ebca6b, 0xc2b2ae35].map(salt => randomTrials(entries, goals, hall, 0, salt).successes);
    const limit = limits[hall.tier];
    const destinations = new Set(hall.trips.map(leg => leg.to)).size;
    const controls = hall.wheels.length +
      new Set(hall.trips.filter(leg => leg.action === "ring").map(leg => leg.from)).size +
      Number(!!hall.missing);
    t.diagnostic(`最短 ${steps} 步，亂按 ${random.first20}/20、${random.successes}/2000（另兩組種子 ${others.join('、')}），可達狀態 ${entries.length}，最長單趟 ${longestMs} ms，盤面 ${hall.width}×${hall.height}、${destinations} 個目的地、${controls} 個機關`);
    assert.ok(steps >= limit.minimum && steps <= limit.maximum);
    for (const n of [random.successes, ...others]) assert.ok(n / 2000 <= limit.random, `亂按過關 ${n}/2000`);
    assert.ok(hall.width <= 1700 && hall.height === 540);
    assert.ok(destinations <= limit.destinations && controls <= limit.controls);
    assert.ok(hall.wheelDiameter >= 64);
    for (const [name, spot] of Object.entries(hall.positions)) {
      if (name === "nest") continue; // 鬼窩在夾層郵道那一房，不在這張畫面上
      for (const x of [spot.reset, spot.lift].filter(v => v !== undefined)) assert.ok(x >= 250 && x <= hall.width - 250, `${name} ${x}`);
    }
    for (const tile of Object.values(hall.tiles)) {
      if (tile.px !== undefined) assert.ok(tile.px >= 250 && tile.px <= hall.width - 250, `${tile.id} ${tile.px}`);
    }
    for (const tile of hall.board.flat().filter(Boolean)) {
      assert.ok(tile.displayX > 0 && tile.displayX < hall.width);
      assert.ok(tile.displayY >= 90 && tile.displayY <= 330);
      if (tile.px !== undefined) assert.ok(Math.abs(tile.displayX - tile.px) <= 40);
      if (tile.window) {
        const wheel = hall.wheels.map(key => hall.tiles[key]).find(item => item.mark === tile.window);
        assert.ok(wheel && Math.abs(tile.displayX - wheel.px) <= 40);
      }
    }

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
      const carryingRandom = randomTrials(entries, goals, hall, start);
      t.diagnostic(`已帶管節入房：最短 ${carryingSteps} 步，亂按 ${carryingRandom.first20}/20、${carryingRandom.successes}/2000`);
      assert.ok(carryingSteps >= limit.minimum && carryingSteps <= limit.maximum);
      assert.ok(carryingRandom.successes / 2000 <= limit.random);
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

function sendGreen(state, turns) {
  for (const [id, count] of Object.entries(turns)) state = turn(state, id, count);
  return play(state, "send");
}

test("借道：先送到櫃台，再換向走共用管", () => {
  const initial = pipes.start(4);
  wrong(play(initial, "send"), drop(1, 0, "s"));
  const delivered = sendGreen(initial, { A: 1, B: 1 });
  wrong(delivered, arrived("C"));
  wrong(play(delivered, "ring"), drop(3, 4, "n"));
  const done = play(delivered, "turn:A", "turn:B", "turn:D", "ring");
  assert.equal(pipes.solved(done), true);
  assert.deepEqual(pipes.run(done).stop, arrived("I"));
});

test("暗管：三窗照實際走過的次序亮，牆內斷口只回報最後一窗", () => {
  const initial = pipes.start(5);
  wrong(play(initial, "send"), drop(1, 0, "s"));
  const first = play(turn(initial, "A", 2), "send");
  wrong(first, { status: "drop", lastWindow: "W1" });
  assert.deepEqual(pipes.run(first).windows, ["W1"]);
  const second = play(turn(first, "B", 1), "send");
  wrong(second, { status: "drop", lastWindow: "W2" });
  assert.deepEqual(pipes.run(second).windows, ["W1", "W2"]);
  const third = play(turn(second, "D", 2), "send");
  wrong(third, { status: "drop", lastWindow: "W3" });
  assert.deepEqual(pipes.run(third).windows, ["W1", "W2", "W3"]);
  const delivered = play(turn(third, "E", 1), "send");
  assert.deepEqual(pipes.run(delivered).stop, arrived("C"));
  assert.deepEqual(pipes.run(delivered).path.filter(frame => frame.window).map(frame => frame.window),
    ["W1", "W2", "W3"]);
  const data = pipes.rooms[5];
  for (const [mark, name] of [["W1", "B"], ["W2", "D"], ["W3", "E"]]) {
    assert.equal(data.tiles[mark].window, data.tiles[name].mark);
    assert.equal(pipes.location(initial, "turn:" + name).level, 0);
    assert.deepEqual(data.wheels.filter(id => data.tiles[id].mark === mark), [name]);
  }
  assert.ok(pipes.solved(play(delivered, "ring")));
});

test("水車：升平台後可等，樓下寄件與歸位可達，樓上可召回", () => {
  const initial = pipes.start(7);
  assert.equal(pipes.apply(initial, "walk:upper"), initial);
  assert.equal(pipes.apply(initial, "turn:J"), initial);
  wrong(play(initial, "send"), drop(1, 0, "s"));
  const delivered = sendGreen(initial, { A: 1, B: 1, D: 2, E: 3 });
  wrong(delivered, arrived("C"));
  assert.deepEqual(pipes.run(delivered).effects, [{ at: 8, lift: "upper" }]);
  assert.equal(pipes.run(delivered).lift, "upper");
  assert.equal(delivered.lift, "upper");

  const recalledBelow = play(delivered, "reset");
  assert.equal(recalledBelow.lift, "floor");
  assert.equal(recalledBelow.position, "floor");
  assert.equal(recalledBelow.step, 1);
  // 歸位後，樓下仍能再送綠球讓水車抬升。
  assert.equal(play(recalledBelow, "send").lift, "upper");

  const upstairs = play(delivered, "walk:upper", "ring");
  wrong(upstairs, drop(6, 4, "s"));
  assert.equal(pipes.run(upstairs).lift, "floor");
  assert.equal(upstairs.lift, "floor");
  assert.equal(pipes.apply(upstairs, "walk:floor"), upstairs);
  const recalledAbove = play(upstairs, "call");
  assert.equal(recalledAbove.lift, "upper");
  assert.equal(pipes.run(recalledAbove).lift, "upper");
  assert.deepEqual(pipes.run(recalledAbove).stop, drop(6, 4, "s"));
  assert.equal(play(recalledAbove, "walk:floor").position, "floor");
  const retuned = turn(turn(recalledAbove, "J", 1), "F", 1);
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
  const greenA = sendGreen(installed, { A: 1, B: 1, D: 1 });
  wrong(greenA, arrived("CA"));
  assert.equal(pipes.apply(greenA, "walk:annex"), greenA);
  const opened = play(greenA, "turn:A", "turn:B", "ring");
  wrong(opened, arrived("I"));
  assert.ok(pipes.actions(opened).includes("walk:annex"));
  assert.equal(pipes.apply(play(opened, "walk:annex"), "ring").step, 2);
  const reset = play(opened, "reset");
  assert.equal(reset.installed, true);
  assert.deepEqual(reset.turns, opened.turns);
  assert.equal(pipes.load(8, pipes.save(reset)).installed, true);
  const greenB = sendGreen(reset, { A: 1, B: 1 });
  wrong(greenB, arrived("CB"));
  assert.ok(pipes.run(greenB).path.some(frame => frame.x === 4 && frame.y === 5));
  assert.ok(pipes.solved(play(greenB, "turn:A", "turn:B", "walk:annex", "ring")));
  assert.equal(play(pipes.start(8, { hasPipe: true }), "install").installed, true);
});

test("損壞資料及舊版資料回到該房入口，保留外部提供的前房旗標", () => {
  for (const id of ids) {
    const initial = pipes.start(id);
    const valid = pipes.save(initial);
    const sparse = new Array(valid.turns.length);
    for (const record of [undefined, null, [], {}, { ...valid, v: 0 }, { ...valid, v: 1 },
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

  const code = readFileSync(require.resolve("../js/puzzles/puzzle-pipes.js"), "utf8");
  const context = vm.createContext({});
  vm.runInContext(code, context);
  assert.equal(vm.runInContext("PuzzlePipes.start(2).room", context), 2);
});
