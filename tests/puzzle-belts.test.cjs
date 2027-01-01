"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const Belts = require("../js/puzzles/puzzle-belts.js");

const ids = [2, 3, 4, 5, 7, 8];
const limits = { learn: [2, 4, 1, 4, 3], hard: [5, 10, 0.15, 6, 5], mixed: [8, 16, 0.05, 8, 7] };
const keyOf = state => JSON.stringify(Belts.save(state));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function play(state, ...actions) {
  for (const action of actions) {
    assert.ok(Belts.actions(state).includes(action), `${state.room} 房無法 ${action}`);
    state = Belts.apply(state, action);
  }
  return state;
}

function stopped(state, status, at) {
  assert.equal(Belts.solved(state), false);
  assert.equal(Belts.run(state).stop.status, status);
  assert.equal(Belts.run(state).stop.rejectedAt ?? Belts.run(state).stop.at, at);
}

function graphFrom(id) {
  const start = Belts.start(id);
  const entrance = keyOf(start);
  const graph = new Map([[entrance, { state: start, edges: [], predecessors: [] }]]);
  for (const [key, entry] of graph) {
    const { state, edges } = entry;
    const { lastRun, ...snapshot } = state;
    assert.deepEqual(Belts.load(id, JSON.parse(key)), snapshot, `第 ${id} 房可達狀態往返 ${key}`);
    assert.equal(Belts.run(Belts.load(id, JSON.parse(key))), null);
    for (const action of Belts.actions(state)) {
      const next = Belts.apply(state, action);
      const nextKey = keyOf(next);
      assert.equal(keyOf(state), key, "apply 不應改動原本的機關、位置或封蠟");
      assert.ok(next.delivered >= state.delivered, "走錯口也保留已收件");
      if (!graph.has(nextKey)) graph.set(nextKey, { state: next, edges: [], predecessors: [] });
      edges.push({ key: nextKey, cost: action.startsWith("walk:") || key === nextKey ? 0 : 1 });
      graph.get(nextKey).predecessors.push(key);
      checkAnimation(Belts.rooms[id], Belts.run(next));
    }
  }
  return { entrance, graph };
}

// 分層廣度優先，每一層先走完免費換位，下一層才消耗一次有效操作。
function shortestSteps(entrance, graph) {
  const seen = new Set();
  let layer = [entrance];
  for (let steps = 0; layer.length; steps++) {
    const upcoming = [];
    for (const key of layer) {
      if (seen.has(key)) continue;
      seen.add(key);
      const { state, edges } = graph.get(key);
      if (Belts.solved(state)) return steps;
      for (const edge of edges) (edge.cost === 0 ? layer : upcoming).push(edge.key);
    }
    layer = upcoming;
  }
  return Infinity;
}

function checkAnimation(room, run) {
  if (!run) return;
  assert.ok(run.durationMs >= 0 && run.durationMs <= 2500, "一趟行程至多 2.5 秒");
  let lastTime = 0;
  for (const trip of run.trips) {
    assert.equal(trip.path[0].node, trip.from);
    let previous = null;
    for (const frame of trip.path) {
      const node = room.nodes[frame.node];
      assert.equal(frame.x, node.x);
      assert.equal(frame.y, node.y);
      assert.ok(frame.atMs >= lastTime && frame.atMs <= run.durationMs);
      if (previous && previous.node !== frame.node) {
        assert.ok(room.edges.some(e => (e.from === previous.node && e.to === frame.node) ||
          ((e.shared || frame.bounce) && e.to === previous.node && e.from === frame.node)),
        `動畫飛離帶路 ${previous.node} → ${frame.node}`);
      }
      previous = frame;
      lastTime = frame.atMs;
    }
    assert.notEqual(trip.stop.status, "loop");
    assert.notEqual(trip.stop.status, "no-belt");
  }
  assert.equal(lastTime, run.durationMs);
}

function random60Seconds(id) {
  let seed = 20261227 + id;
  function random() {
    let value = seed += 0x6d2b79f5;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }
  let wins = 0;
  for (let trial = 0; trial < 2000; trial++) {
    let state = Belts.start(id);
    let spot = Belts.rooms[id].startPos;
    let elapsed = 0;
    while (!Belts.solved(state)) {
      const options = Belts.actions(state);
      const action = options[Math.floor(random() * options.length)];
      const cost = Belts.actionCostSec(state, action, spot);
      elapsed += cost.totalSec;
      if (elapsed > 60) break;
      state = Belts.apply(state, action);
      spot = cost.nextPos;
    }
    if (Belts.solved(state)) wins++;
  }
  return wins;
}

function crosses(a, b, c, d) {
  const area = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return area(a, b, c) * area(a, b, d) < 0 && area(c, d, a) * area(c, d, b) < 0;
}

for (const id of ids) {
  test(`${id} 房最短步數、亂按 2000 次、可解狀態與動畫、存檔往返`, t => {
    const { entrance, graph } = graphFrom(id);
    const [min, max, chance] = limits[Belts.rooms[id].tier];
    const shortest = shortestSteps(entrance, graph);
    const wins = random60Seconds(id);
    t.diagnostic(`最短 ${shortest} 步，亂按 ${wins}/2000（${(wins / 20).toFixed(2)}%），${graph.size} 個可達狀態`);
    assert.ok(shortest >= min && shortest <= max);
    assert.ok(wins / 2000 <= chance);

    const solvedKeys = [...graph].filter(([, entry]) => Belts.solved(entry.state)).map(([key]) => key);
    const canSolve = new Set(solvedKeys);
    for (const key of canSolve) {
      for (const previous of graph.get(key).predecessors) canSolve.add(previous);
    }
    assert.equal(canSolve.size, graph.size, "每個可達狀態都有路可解");
  });
}

test("盤面機關、目的地、樓層、按鈕間距、交叉與單機關單帶路", () => {
  assert.deepEqual(Object.keys(Belts.rooms).map(Number), ids);
  for (const room of Object.values(Belts.rooms)) {
    const [, , , maxDestinations, maxControls] = limits[room.tier];
    assert.equal(room.height, 540);
    assert.ok(room.width <= 1700);
    assert.equal(room.platforms[0].y, 470);
    const nodes = Object.values(room.nodes);
    const controls = Object.values(room.controls);
    assert.ok(nodes.filter(node => ["station", "hatch", "catch"].includes(node.kind)).length <= maxDestinations);
    // 各停靠點的放行桿屬於同一種操作，仍逐支檢查站位與間距。
    assert.ok(controls.filter(control => control.type !== "release").length + 1 <= maxControls);
    for (const node of nodes) {
      assert.ok(node.x >= 0 && node.x <= room.width && node.y >= 120 && node.y <= 470);
      if (node.kind === "fork") {
        assert.ok(node.exits.length >= 2 && node.exits.length <= 4);
        assert.equal(new Set(node.exits).size, node.exits.length);
      }
    }
    for (const [i, control] of controls.entries()) {
      const platform = room.platforms.find(p => p.floor === control.floor);
      assert.ok(control.x >= platform.x1 && control.x <= platform.x2);
      assert.equal(control.x, room.nodes[control.node].x);
      assert.ok(control.y > room.nodes[control.node].y);
      for (const other of controls.slice(i + 1)) {
        assert.ok(distance(control, other) >= 110, `${room.name} ${control.action} 和 ${other.action} 太近`);
      }
      if (control.type === "fork") {
        const branches = room.edges.filter(edge => edge.action === control.action);
        assert.equal(branches.length, room.nodes[control.node].exits.length);
        assert.ok(branches.every(edge => edge.from === control.node));
      }
    }
    if (room.parts) {
      assert.ok(room.platforms[0].y - room.platforms[1].y <= 115);
      assert.ok(room.parts.stair >= room.platforms[1].x1 && room.parts.stair <= room.platforms[1].x2);
    }
    let intersections = 0;
    for (const [i, { from, to }] of room.edges.entries()) {
      assert.ok(Object.hasOwn(room.nodes, from) && Object.hasOwn(room.nodes, to));
      assert.ok(distance(room.nodes[from], room.nodes[to]) > 0, "輸送帶需要真實帶段");
      for (const other of room.edges.slice(i + 1)) {
        if (crosses(room.nodes[from], room.nodes[to], room.nodes[other.from], room.nodes[other.to])) intersections++;
      }
    }
    assert.ok(intersections <= 1, `${room.name} 有 ${intersections} 處交叉`);
  }
});

test("兩色帶：藍送進綠口被退；綠留舊擋板又退回改址台", () => {
  const start = Belts.start(2);
  stopped(play(start, "flip:A", "release:feed"), "wrong-seal", "collect");
  const stamped = play(start, "release:feed");
  assert.deepEqual(stamped.letter, { at: "blue", seal: "green" });
  assert.ok(Belts.run(stamped).trips[0].path.some(frame => frame.stamped && frame.seal === "green"));
  const rejected = play(stamped, "release:blue");
  stopped(rejected, "wrong-seal", "blue");
  assert.deepEqual(rejected.letter, stamped.letter);
  const collected = play(rejected, "flip:A", "release:blue");
  assert.equal(collected.delivered, 1);
  const secondReject = play(collected, "flip:A", "release:feed");
  assert.equal(secondReject.delivered, 1);
  assert.ok(Belts.solved(play(secondReject, "flip:A", "release:feed")));
});

test("斷帶間：先掉空托盤；只補帶仍在反轉處退回，信不會提早出來", () => {
  const start = Belts.start(3);
  const drop = play(start, "release:feed");
  stopped(drop, "drop-tray", "trayPit");
  assert.equal(drop.letter, null);
  assert.equal(Belts.run(drop).trips[0].cargo, "tray");
  assert.ok(Belts.run(drop).trips[0].path.every(frame => frame.seal === null));
  const spare = play(drop, "pushSpare", "release:feed");
  stopped(spare, "drive-direction", "drive");
  assert.equal(spare.letter, null);
  const fixed = play(spare, "turnDrive", "release:feed");
  assert.ok(Belts.solved(fixed));
  assert.deepEqual(Belts.run(fixed).trips[0].path.filter(frame => frame.emptyTray).map(frame => frame.node),
    ["backEast", "backWest", "feed"]);
});

test("退件桌：黃信錯送收件口或改址台都退；補錯的缺角可直接換", () => {
  const start = Belts.start(4);
  stopped(play(start, "release:feed"), "wrong-seal", "collect");
  stopped(play(start, "flip:A", "release:feed"), "wrong-seal", "blue");
  const wrong = play(start, "flip:B", "release:feed", "fit:round", "release:yellow");
  stopped(wrong, "piece-needed", "yellow");
  assert.equal(wrong.letter.seal, "yellow");
  assert.ok(!Belts.actions(wrong).includes("fit:round"));
  const correct = play(wrong, "fit:triangle");
  assert.equal(correct.letter.seal, "green");
  assert.equal(Belts.run(correct).trips[0].path[1].stamped, true);
  const loopBack = play(correct, "release:yellow");
  stopped(loopBack, "wrong-seal", "yellow");
  assert.deepEqual(loopBack.letter, correct.letter);
});

test("停擺的機器：紅信送錯口或先放都無效；隔牆口修理只看零件", () => {
  const start = Belts.start(5);
  stopped(play(start, "flip:B", "release:feed"), "wrong-seal", "collect");
  stopped(play(start, "flip:B", "flip:B", "release:feed"), "wrong-seal", "yellow");
  const parked = play(start, "release:feed", "release:red", "release:red");
  stopped(parked, "repair-needed", "red");
  assert.deepEqual(parked.letter, { at: "red", seal: "red" });
  assert.equal(Belts.apply(start, "sendParts"), start);
  const upper = play(start, "walk:upper");
  assert.deepEqual(Belts.actions(upper), ["sendParts", "walk:floor"]);
  const repaired = play(upper, "sendParts", "walk:floor");
  assert.equal(repaired.delivered, 0);
  assert.deepEqual(repaired.letter, start.letter);
  const posted = play(repaired, "release:feed", "release:red");
  assert.equal(posted.delivered, 1);
  assert.equal(Belts.run(posted).trips[0].path[1].stamped, true);
});

test("共用帶：兩邊逆向各停在自己的帶口，換向可續走", () => {
  const start = Belts.start(7);
  assert.equal(Object.values(Belts.rooms[7].controls).filter(control => control.type === "fork").length, 3);
  stopped(play(start, "flip:A", "release:feed"), "wrong-seal", "collect");
  const stuck = play(start, "release:feed");
  stopped(stuck, "direction", "mouth");
  assert.deepEqual(stuck.letter, { at: "mouth", seal: "blue" });
  const wrongReturn = play(stuck, "reverse", "release:mouth", "release:blue");
  stopped(wrongReturn, "direction", "blue");
  assert.deepEqual(wrongReturn.letter, { at: "blue", seal: "green" });
  const returned = play(wrongReturn, "reverse", "release:blue");
  assert.equal(returned.delivered, 1);
  assert.deepEqual(Belts.run(returned).trips[0].path.slice(0, 3).map(frame => frame.node), ["blue", "mouth", "bend"]);
  const greenAtMouth = play(returned, "release:feed");
  stopped(greenAtMouth, "direction", "mouth");
  const greenBackToFeed = play(greenAtMouth, "reverse", "release:mouth");
  stopped(greenBackToFeed, "wrong-seal", "blue");
  assert.deepEqual(greenBackToFeed.letter, { at: "feed", seal: "green" });
  assert.equal(play(greenBackToFeed, "flip:A", "release:feed").delivered, 2);
});

test("總分揀台：先修出信口，藍、黃、綠同封依序換印，四封四色", () => {
  const start = Belts.start(8);
  assert.equal(start.letter, null);
  assert.deepEqual(new Set(Belts.rooms[8].queue), new Set(["blue", "yellow", "green", "red"]));
  assert.equal(Belts.apply(start, "release:feed"), start);
  const repaired = play(start, "repairOutlet");
  stopped(play(repaired, "release:feed"), "wrong-seal", "collect");
  const redirected = play(repaired, "flip:A", "release:feed");
  assert.equal(redirected.letter.seal, "yellow");
  stopped(play(redirected, "release:blue"), "wrong-seal", "blue");
  const needsPiece = play(redirected, "flip:A", "flip:B", "release:blue");
  assert.equal(needsPiece.delivered, 0);
  assert.deepEqual(needsPiece.letter, { at: "yellow", seal: "yellow" });
  const green = play(needsPiece, "fit:triangle");
  assert.deepEqual(green.letter, { at: "yellow", seal: "green" });
  assert.equal(play(green, "release:yellow").delivered, 1);
});

test("換層、操作、走路和動畫同時納入耗時", () => {
  const state = Belts.start(5);
  const floor = Belts.rooms[5].startPos;
  const jump = Belts.actionCostSec(state, "walk:upper", floor);
  assert.equal(jump.totalSec, (Belts.rooms[5].parts.stair - floor.x) / 240 + 1);
  assert.equal(jump.nextPos.floor, "upper");
  const cost = Belts.actionCostSec(state, "release:feed", floor);
  assert.equal(cost.actSec, 0.35);
  assert.equal(cost.walkSec, (Belts.rooms[5].nodes.feed.x - floor.x) / 240);
  assert.equal(cost.animationSec, Belts.run(play(state, "release:feed")).durationMs / 1000);
  assert.equal(cost.totalSec, cost.actSec + cost.walkSec + cost.animationSec);
});

test("壞存檔回房間起始；腳本可直接在無套件環境載入", () => {
  for (const id of ids) {
    const initial = Belts.start(id);
    const records = [undefined, null, "{", [], {}, { ...Belts.save(initial), v: 0 },
      { ...Belts.save(initial), room: String(id) }, { ...Belts.save(initial), position: "__proto__" },
      { ...Belts.save(initial), delivered: 99 }, { ...Belts.save(initial), settings: [] },
      { ...Belts.save(initial), letter: { at: "collect", seal: "green" } }];
    for (const record of records) assert.deepEqual(Belts.load(id, record), initial);
  }
  assert.deepEqual(Belts.load(8, { ...Belts.save(Belts.start(8)), delivered: 1 }), Belts.start(8));
  const raw = Belts.save(Belts.start(7));
  raw.settings.reverse = 1;
  assert.deepEqual(Belts.load(7, raw), Belts.start(7));
  const src = readFileSync(require.resolve("../js/puzzles/puzzle-belts.js"), "utf8");
  const context = vm.createContext({});
  vm.runInContext(src, context);
  assert.equal(vm.runInContext("globalThis.PuzzleBelts.start(8).room", context), 8);
});

test("每間房可輸出含帶路、平台、放行桿與四色圖記的 SVG", () => {
  const output = process.env.BELT_SVG_DIR;
  if (output) mkdirSync(output, { recursive: true });
  for (const id of ids) {
    const svg = Belts.toSvg(Belts.start(id));
    assert.match(svg, /^<svg[\s\S]*<\/svg>$/);
    assert.match(svg, /收件口/);
    assert.match(svg, /放行|放空托盤/);
    assert.match(svg, /transform="translate\(/);
    assert.match(svg, new RegExp(`viewBox="0 0 ${Belts.rooms[id].width} 540"`));
    assert.doesNotMatch(svg, /undefined|NaN/);
    if (output) writeFileSync(join(output, `room-${id}.svg`), svg);
  }
});
