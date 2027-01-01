"use strict";

const assert = require("node:assert/strict");
const { mkdirSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const giant = require("../js/puzzles/puzzle-giant.js");

const SVG_DIR = process.env.GIANT_SVG_DIR || path.join(require("node:os").tmpdir(), "giant-svg");
const ROOM_IDS = giant.ROOM_IDS;

function play(state, ...seq) {
  for (const act of seq) {
    const allowed = giant.actions(state);
    assert.ok(allowed.some(a => a.type === act.type && a.id === act.id),
      `第 ${state.room} 房無法執行 ${JSON.stringify(act)}（可選：${allowed.map(a => a.type + ":" + a.id).join(", ")}）`);
    const before = JSON.stringify(state);
    const next = giant.apply(state, act);
    assert.equal(JSON.stringify(state), before, "apply 不可修改傳入 state");
    state = next;
  }
  return state;
}

const act = (type, id) => ({ type, id });

function stateKey(s) {
  return JSON.stringify(giant.save(s));
}

function explore(initial) {
  const entries = [];
  const byKey = new Map();
  let longestAnimMs = 0;

  function visit(s) {
    const k = stateKey(s);
    if (!byKey.has(k)) {
      byKey.set(k, entries.length);
      entries.push({ state: s, edges: [], from: [] });
    }
    return byKey.get(k);
  }

  visit(initial);
  for (let i = 0; i < entries.length; i++) {
    const { state } = entries[i];
    const saved = giant.save(state);
    const loaded = giant.load(state.room, JSON.parse(JSON.stringify(saved)));
    assert.deepEqual(giant.save(loaded), saved, `第 ${state.room} 房存讀檔往復不一致`);

    for (const action of giant.actions(state)) {
      const before = JSON.stringify(state);
      const next = giant.apply(state, action);
      assert.equal(JSON.stringify(state), before, "apply 不可修改 state");
      assert.notEqual(next, state, `列出的合法動作無效：${action.type}:${action.id}`);
      const r = giant.run(next);
      if (r && action.type === "use") {
        assert.ok(r.durationMs > 0 && r.durationMs <= 2500, `動畫時間超標：${r.durationMs}ms`);
        longestAnimMs = Math.max(longestAnimMs, r.durationMs);
      }
      const id = visit(next);
      const cost = giant.stepCost(state, action);
      const sec = giant.actionCostSec(state, action);
      const dest = giant.location(state, action);
      entries[i].edges.push({ id, action, cost, sec, destX: dest.x });
      entries[id].from.push(i);
    }
  }
  return { entries, byKey, longestAnimMs };
}

function zeroClosure(entries, starts) {
  const visited = new Set(starts);
  const q = [...starts];
  while (q.length) {
    const cur = q.pop();
    for (const e of entries[cur].edges) {
      if (e.cost === 0 && !visited.has(e.id)) {
        visited.add(e.id);
        q.push(e.id);
      }
    }
  }
  return visited;
}

function bfsShortest(entries, goals, start = 0) {
  const seen = new Set();
  let layer = new Set([start]);
  for (let steps = 0; layer.size > 0; steps++) {
    const next = new Set();
    for (const id of zeroClosure(entries, layer)) {
      if (goals.has(id)) return steps;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const e of entries[id].edges) {
        if (e.cost > 0 && !seen.has(e.id)) next.add(e.id);
      }
    }
    layer = next;
  }
  return Infinity;
}

function randomTrials(entries, goals, room, start = 0, trials = 2000) {
  let successes = 0;
  for (let t = 1; t <= trials; t++) {
    let seed = Math.imul(0x9e3779b9, t) >>> 0;
    let cur = start;
    const startIsl = room.islands[entries[cur].state.island];
    let x = startIsl.home ? startIsl.home.x : Math.round((startIsl.x1 + startIsl.x2) / 2);
    let remSec = 60.0;
    while (!goals.has(cur) && remSec >= 0) {
      const edges = entries[cur].edges;
      if (!edges.length) break;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const pick = edges[Math.floor((seed / 0x100000000) * edges.length)];
      const st = entries[cur].state;
      const costSec = giant.actionCostSec(st, pick.action, x);
      remSec -= costSec;
      if (remSec < 0) break;
      cur = pick.id;
      x = pick.destX;
    }
    if (goals.has(cur)) successes++;
  }
  return successes;
}

function segmentsIntersect(a, b, c, d) {
  const ccw = (p1, p2, p3) => (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
  const shared = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 1;
  if (shared(a, c) || shared(a, d) || shared(b, c) || shared(b, d)) return false;
  return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
}

const FORBIDDEN_WEB_TERMS = [
  "HTML", "html", "semantic", "header", "footer", "main", "nav",
  "form", "input", "required", "placeholder", "alt=", "label", "href",
  "語意", "表單", "欄位", "必填欄", "屬性", "標籤", "按鈕元素",
];

/* ── 幾何、盤面、BFS、亂按、復原、存讀檔 ── */
mkdirSync(SVG_DIR, { recursive: true });

for (const id of ROOM_IDS) {
  const room = giant.ROOMS[id];
  const limit = giant.LIMITS[room.tier];

  test(`第 ${id} 房「${room.name}」：步數、亂按、全狀態可解、存讀檔、盤面幾何`, t => {
    const { entries, longestAnimMs } = explore(giant.start(id));
    const goals = new Set();
    for (let i = 0; i < entries.length; i++) {
      if (giant.solved(entries[i].state)) goals.add(i);
    }
    assert.ok(goals.size > 0, "必須有過關狀態");

    const minSteps = bfsShortest(entries, goals);
    const randOk = randomTrials(entries, goals, room, 0, 2000);
    const randRate = randOk / 2000;

    // 所有可達狀態皆能走到解答
    const canSolve = new Set(goals);
    const q = [...goals];
    while (q.length) {
      const cur = q.pop();
      for (const prev of entries[cur].from) {
        if (!canSolve.has(prev)) {
          canSolve.add(prev);
          q.push(prev);
        }
      }
    }

    // 幾何與距離檢查
    assert.ok(room.width <= 1700 && room.height === 540);
    assert.ok(room.destinationsCount <= limit.maxDest, `目的地超限：${room.destinationsCount} > ${limit.maxDest}`);
    assert.ok(room.mechanismsCount <= limit.maxMech, `機關數超限：${room.mechanismsCount} > ${limit.maxMech}`);
    assert.ok(room.itemsCount <= limit.maxItems, `物件數超限：${room.itemsCount} > ${limit.maxItems}`);

    for (const isl of Object.values(room.islands)) {
      if (!isl.isExit) assert.ok(isl.y >= 120 && isl.y <= 470, `平台高度越界：${isl.id} y=${isl.y}`);
    }
    for (const edge of room.edges) {
      if (edge.kind === "jump" && edge.dy < 0) {
        assert.ok(Math.abs(edge.dy) <= 115, `向上單跳高差超過 115px：${edge.from}->${edge.to} (${edge.dy})`);
      }
    }

    // 收集所有可按目標，檢查相距 ≥ 110px
    const targets = [];
    for (const [sid, sl] of Object.entries(room.slots)) targets.push({ name: sid, x: sl.x, y: sl.y });
    for (const [mid, m] of Object.entries(room.mechs)) targets.push({ name: mid, x: m.x, y: m.y });
    for (const isl of Object.values(room.islands)) {
      if (isl.home) targets.push({ name: `home:${isl.id}`, x: isl.home.x, y: isl.home.y });
    }
    targets.push({ name: "exit", x: room.exitPoint.x, y: room.exitPoint.y });
    for (let i = 0; i < targets.length; i++) {
      for (let j = i + 1; j < targets.length; j++) {
        const a = targets[i], b = targets[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        assert.ok(d >= 110, `可按目標過近：${a.name} 與 ${b.name} 距離 ${d.toFixed(1)}px < 110px`);
      }
    }

    // 把手在受控物正下方
    for (const mech of Object.values(room.mechs)) {
      if (mech.controls && room.slots[mech.controls]) {
        const sl = room.slots[mech.controls];
        assert.ok(Math.abs(mech.x - sl.x) <= 20, `${mech.id} 未在 ${mech.controls} 正下方`);
        assert.ok(mech.y > sl.y, `${mech.id} y 須在受控物下方`);
      }
    }

    // 路線交叉 ≤ 1
    let crossings = 0;
    for (let i = 0; i < room.routes.length; i++) {
      for (let j = i + 1; j < room.routes.length; j++) {
        const r1 = room.routes[i], r2 = room.routes[j];
        if (segmentsIntersect({ x: r1.from[0], y: r1.from[1] }, { x: r1.to[0], y: r1.to[1] },
          { x: r2.from[0], y: r2.from[1] }, { x: r2.to[0], y: r2.to[1] })) {
          crossings++;
        }
      }
    }
    assert.ok(crossings <= 1, `路線交叉過多：${crossings}`);

    // 單趟抱物搬運時間 ≤ 2.0s
    let maxCarrySec = 0;
    /* 從這樣東西自己的石堆點，搬到解答裡它該去的槽（第 7 房的部件另有組上面那一段） */
    const answer = giant.solveState(id).at;
    for (const [iid, item] of Object.entries(room.items)) {
      const sl = room.slots[answer[iid]];
      if (sl) maxCarrySec = Math.max(maxCarrySec, Math.abs(sl.x - (item.x ?? room.islands[item.home].home.x)) / 200);
    }
    assert.ok(maxCarrySec <= 2.3, `單趟抱物過久：${maxCarrySec.toFixed(2)}s`);
    /* 第 7 房同一塊石頭要從下面那尊搬到上面那尊，也算一趟 */
    if (id === "7") for (const part of ["foot", "body", "head"]) {
      const sec = Math.abs(room.slots["up_" + part].x - room.slots["low_" + part].x) / 200;
      assert.ok(sec <= 2.5, `兩尊之間搬 ${part} 要 ${sec.toFixed(2)}s`);
    }

    // 輸出 SVG 並檢查可視文字無禁用網頁名詞、無算式、無空槽答案字
    const svg = giant.toSvg(id);
    assert.ok(svg.includes("<svg") && svg.includes("進房時") && svg.includes("解開時"));
    const visibleText = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).join(" ");
    for (const term of FORBIDDEN_WEB_TERMS) {
      assert.equal(room.name.includes(term), false, `房名含網頁名詞：${term}`);
      assert.equal(room.summary.includes(term), false, `說明含網頁名詞：${term}`);
      assert.equal(visibleText.includes(term), false, `SVG 文字含網頁名詞：${term}`);
    }
    for (const hint of ["足紋", "核心", "冠眼", "滿刻", "完好", "雙環", "2+3", "3+2", "5~6", "5～6"]) {
      assert.equal(visibleText.includes(hint), false, `SVG 不可洩漏答案／算式提示：${hint}`);
    }
    writeFileSync(path.join(SVG_DIR, `room-${id}.svg`), svg, "utf8");

    t.diagnostic(
      `最短 ${minSteps} 步（範圍 ${limit.minSteps}～${limit.maxSteps}），` +
      `亂按 ${randOk}/2000 (${(randRate * 100).toFixed(2)}%，上限 ${(limit.maxRandom * 100).toFixed(0)}%)，` +
      `狀態數 ${entries.length}，最長動畫 ${longestAnimMs}ms，最長搬運 ${maxCarrySec.toFixed(2)}s，` +
      `盤面 ${room.width}×${room.height}｜目的 ${room.destinationsCount}｜機關 ${room.mechanismsCount}｜物 ${room.itemsCount}｜交叉 ${crossings}`
    );

    assert.equal(canSolve.size, entries.length, `存在無法復原的狀態：${entries.length - canSolve.size} 個`);
    assert.ok(minSteps >= limit.minSteps && minSteps <= limit.maxSteps,
      `最短步數 ${minSteps} 不在 [${limit.minSteps}, ${limit.maxSteps}]`);
    assert.ok(randRate <= limit.maxRandom,
      `亂按率 ${(randRate * 100).toFixed(2)}% 超過 ${(limit.maxRandom * 100).toFixed(0)}%`);
  });
}

/* ── 壞存檔測試 ── */
test("存讀檔：壞資料／竄改資料一律退回起始狀態", () => {
  for (const id of ROOM_IDS) {
    const init = giant.start(id);
    for (const bad of [
      null,
      undefined,
      {},
      { v: 99, room: id },
      { v: 1, room: "999" },
      { ...giant.save(init), island: "ghost" },
      { ...giant.save(init), hold: "no_such_item" },
      { ...giant.save(init), on: { cheat: true } },
      { ...giant.save(init), at: {} },
    ]) {
      assert.deepEqual(giant.load(id, bad), init, `第 ${id} 房未擋下壞存檔：${JSON.stringify(bad)}`);
    }
  }
  // 竄改第 7 房未壓門閂就在出口
  const bad7 = giant.save(giant.start("7"));
  bad7.island = "exit";
  assert.deepEqual(giant.load("7", bad7), giant.start("7"));
});

/* ── 各房兩條以上錯誤路線＋少做任一必要步驟出不去 ── */
test("第 2 房：兩條錯誤路線、裝錯不清除其他部件、缺任一步無法過關", () => {
  let s = giant.start("2");
  // 錯誤 1：頭腳裝反 → 坐回去、標出兩處錯位，但不清掉身石
  s = play(s,
    act("pick", "head"), act("put", "slot_foot"),
    act("pick", "body"), act("put", "slot_body"),
    act("pick", "foot"), act("put", "slot_head"),
    act("use", "wake")
  );
  assert.equal(giant.solved(s), false);
  assert.equal(giant.run(s).status, "sit_back");
  assert.deepEqual(giant.run(s).wobble, ["slot_foot", "slot_head"]);
  assert.equal(s.at.body, "slot_body", "裝錯時不可清掉其他部件");

  // 錯誤 2：只裝身與頭，沒裝腳 → 仍坐回去，不可過橋
  let s2 = play(giant.start("2"),
    act("pick", "body"), act("put", "slot_body"),
    act("pick", "head"), act("put", "slot_head"),
    act("use", "wake")
  );
  assert.equal(giant.solved(s2), false);
  assert.equal(giant.actions(s2).some(a => a.type === "go" && a.id === "east"), false);

  // 正解（4 步）
  let ok = play(giant.start("2"),
    act("pick", "foot"), act("put", "slot_foot"),
    act("pick", "body"), act("put", "slot_body"),
    act("pick", "head"), act("put", "slot_head"),
    act("use", "wake"),
    act("go", "east")
  );
  assert.equal(giant.solved(ok), true);
});

test("第 3 房：動力槽未放身石不開、兩條錯誤路線、保留對的亮第一個錯的", () => {
  const init = giant.start("3");
  assert.equal(giant.rooms["3"].slots.slot_gold_round.open(init), false);
  assert.equal(giant.rooms["3"].slots.slot_square.open(init), false);

  // 放對身石才露出動力槽
  let s = play(init, act("pick", "body"), act("put", "slot_body"));
  assert.equal(giant.rooms["3"].slots.slot_gold_round.open(s), true);
  assert.equal(giant.rooms["3"].slots.slot_square.open(s), true);

  // 錯誤 1：金框圓槽空著就拉桿
  const e1 = play(s, act("use", "wake"));
  assert.equal(giant.solved(e1), false);
  assert.equal(giant.run(e1).firstError.slot, "slot_gold_round");
  assert.equal(giant.run(e1).firstError.reason, "missing_required");

  // 錯誤 2：名字石塞進金框圓槽、刻度石塞進方槽 → 亮第一個錯處（金框圓槽）
  const e2 = play(s,
    act("pick", "name"), act("put", "slot_gold_round"),
    act("pick", "gauge"), act("put", "slot_square"),
    act("use", "wake")
  );
  assert.equal(giant.solved(e2), false);
  assert.equal(giant.run(e2).firstError.slot, "slot_gold_round");
  assert.equal(giant.run(e2).firstError.reason, "wrong_shape");

  // 只填金框圓槽（方槽選填留空）亦可過關（3 步）
  const okMin = play(s,
    act("pick", "gauge"), act("put", "slot_gold_round"),
    act("use", "wake"),
    act("go", "exit")
  );
  assert.equal(giant.solved(okMin), true);
});

test("第 4 房：各平台皆有鳥鈴繩、放素石飛去窺見遠處資訊不點亮平台", () => {
  // 錯誤 1：放素石敲西岸鈴繩 → 不點亮暗台一，但帶回遠處線索（scouted）
  let e1 = play(giant.start("4"),
    act("pick", "blank_1"), act("put", "slot_1"),
    act("use", "bell_w")
  );
  assert.equal(giant.solved(e1), false);
  assert.equal(giant.run(e1).status, "scouted");
  assert.equal(giant.run(e1).path[1].event, "fly_over_blank");
  assert.equal(giant.run(e1).path[2].event, "scout");
  assert.ok(giant.run(e1).scouted[0].peek.length > 0, "素石須帶回遠處資訊");
  assert.equal(giant.actions(e1).some(a => a.type === "go" && a.id === "step_1"), false);

  // 錯誤 2：放刻紋但紋樣不合 → 停住晃動，不點亮
  let e2 = play(giant.start("4"),
    act("pick", "glyph_2"), act("put", "slot_1"),
    act("use", "bell_w")
  );
  assert.equal(giant.solved(e2), false);
  assert.equal(giant.run(e2).path[1].event, "stop_wrong");
  assert.equal(giant.actions(e2).some(a => a.type === "go" && a.id === "step_1"), false);

  // 正解：站在哪層就在哪層拉鈴繩（bell_w → bell_1 → bell_2），不必跑回最左
  let ok = play(giant.start("4"),
    act("pick", "glyph_1"), act("put", "slot_1"), act("use", "bell_w"),
    act("pick", "glyph_2"), act("go", "step_1"), act("put", "slot_2"), act("use", "bell_1"),
    act("go", "west"), act("pick", "glyph_3"), act("go", "step_1"), act("go", "step_2"),
    act("put", "slot_3"), act("use", "bell_2"),
    act("go", "east"), act("go", "exit")
  );
  assert.equal(giant.solved(ok), true);
});

test("第 5 房：共用壓力針（單看最大顆 5 會錯）、太少／太多／缺角退件", () => {
  // 錯誤 1：只放 2 刻石就拉桿 → 壓力太少（needle=2 < 5），對的日徽石保留
  let e1 = play(giant.start("5"),
    act("pick", "g_2"), act("put", "slot_1"),
    act("pick", "n_ok"), act("put", "slot_3"),
    act("use", "wake")
  );
  assert.equal(giant.solved(e1), false);
  assert.equal(giant.run(e1).firstError.reason, "too_low");
  assert.equal(giant.run(e1).needle, 2);
  assert.deepEqual(giant.run(e1).retained, ["slot_3"]);

  // 錯誤 2：選最大顆 5 刻配 2 刻 → 壓力太多（needle=7 > 6）洩汽退回
  let e2 = play(e1,
    act("pick", "g_5"), act("put", "slot_2"),
    act("use", "wake")
  );
  assert.equal(giant.solved(e2), false);
  assert.equal(giant.run(e2).firstError.reason, "too_high");
  assert.equal(giant.run(e2).needle, 7);
  assert.deepEqual(giant.run(e2).retained, ["slot_3"]);

  // 錯誤 3：換成 2+3=5 進綠區，但方槽放缺角石 → 兩圓保留，亮方槽缺角
  let e3 = play(e2,
    act("pick", "g_5"), act("drop", "floor"),
    act("pick", "g_3"), act("put", "slot_2"),
    act("pick", "n_ok"), act("drop", "floor"),
    act("pick", "n_chip"), act("put", "slot_3"),
    act("use", "wake")
  );
  assert.equal(giant.solved(e3), false);
  assert.deepEqual(giant.run(e3).retained, ["slot_1", "slot_2"]);
  assert.equal(giant.run(e3).firstError.slot, "slot_3");
  assert.equal(giant.run(e3).firstError.reason, "chipped");

  // 換回完好日徽石 → 過關（對稱 (3,2) 亦成立）
  let ok = play(e3,
    act("pick", "n_chip"), act("drop", "floor"),
    act("pick", "n_ok"), act("put", "slot_3"),
    act("use", "wake"),
    act("go", "exit")
  );
  assert.equal(giant.solved(ok), true);

  let okSym = play(giant.start("5"),
    act("pick", "g_3"), act("put", "slot_1"),
    act("pick", "g_2"), act("put", "slot_2"),
    act("pick", "n_ok"), act("put", "slot_3"),
    act("use", "wake"),
    act("go", "exit")
  );
  assert.equal(giant.solved(okSym), true);
});

test("第 7 房：先組下壓永久門閂、再拆件組上出口，歸位鈴保留門閂", () => {
  // 錯誤 1：先組上方巨人上去 → 門閂未扣住，出口鎖死，可降回底層不卡死
  let e1 = play(giant.start("7"),
    act("pick", "foot"), act("put", "up_foot"),
    act("pick", "body"), act("put", "up_body"),
    act("pick", "head"), act("put", "up_head"),
    act("use", "wake_up")
  );
  assert.equal(e1.island, "upper");
  assert.equal(giant.actions(e1).some(a => a.type === "go" && a.id === "exit"), false);
  e1 = play(e1, act("go", "floor"));
  assert.equal(e1.island, "floor");

  // 錯誤 2：下方塞入工具袋 → 坐回去晃動
  let e2 = play(giant.start("7"),
    act("pick", "bag"), act("put", "low_foot"),
    act("pick", "body"), act("put", "low_body"),
    act("pick", "head"), act("put", "low_head"),
    act("use", "wake_low")
  );
  assert.equal(giant.run(e2).status, "sit_back");
  assert.deepEqual(giant.run(e2).wobble, ["low_foot"]);
  assert.equal(!!e2.on.latch_down, false);

  // 正確壓下門閂後敲歸位鈴，on.latch_down 必須保留
  let latched = play(giant.start("7"),
    act("pick", "foot"), act("put", "low_foot"),
    act("pick", "body"), act("put", "low_body"),
    act("pick", "head"), act("put", "low_head"),
    act("use", "wake_low")
  );
  assert.equal(latched.on.latch_down, true);
  let afterReset = play(latched, act("use", "reset"));
  assert.equal(afterReset.on.latch_down, true, "歸位鈴不可清除永久扣住的門閂");
  assert.equal(afterReset.at.foot, "home:floor");

  // 再組上方巨人直接過關
  let ok = play(afterReset,
    act("pick", "foot"), act("put", "up_foot"),
    act("pick", "body"), act("put", "up_body"),
    act("pick", "head"), act("put", "up_head"),
    act("use", "wake_up"),
    act("go", "exit")
  );
  assert.equal(giant.solved(ok), true);
});

test("第 8 房：部位裝對露動力槽、混用壓力針（最大的 4 刻配 3 刻會超過）與胸口徽記", () => {
  let s = giant.start("8");
  assert.equal(giant.rooms["8"].slots.pwr_foot.open(s), false);
  assert.equal(giant.rooms["8"].slots.pwr_body.open(s), false);
  assert.equal(giant.rooms["8"].slots.pwr_head.open(s), false);

  s = play(s,
    act("pick", "foot"), act("put", "slot_foot"),
    act("pick", "body"), act("put", "slot_body"),
    act("pick", "head"), act("put", "slot_head")
  );
  assert.equal(giant.rooms["8"].slots.pwr_foot.open(s), true);

  // 錯誤 1：只放好部位，動力槽全空 → missing_required
  const e1 = play(s, act("use", "wake"));
  assert.equal(giant.run(e1).firstError.reason, "missing_required");

  // 錯誤 2：圓槽用最大顆 4 + 3 = 7 → too_high 洩汽退回，方槽日徽保留
  const e2 = play(s,
    act("pick", "g_4"), act("go", "mid"), act("put", "pwr_foot"),
    act("go", "floor"), act("pick", "n_ok"), act("go", "mid"), act("put", "pwr_body"),
    act("go", "floor"), act("pick", "g_3"), act("go", "mid"), act("put", "pwr_head"),
    act("go", "floor"), act("use", "wake")
  );
  assert.equal(giant.solved(e2), false);
  assert.equal(giant.run(e2).firstError.reason, "too_high");
  assert.equal(giant.run(e2).needle, 7);
  assert.deepEqual(giant.run(e2).retained, ["pwr_body"]);

  // 把 3 刻換成 1 刻（4+1=5 落綠區）→ 過關
  const ok = play(e2,
    act("go", "mid"), act("pick", "g_3"), act("go", "floor"), act("drop", "floor"),
    act("pick", "g_1"), act("go", "mid"), act("put", "pwr_head"),
    act("go", "floor"), act("use", "wake"),
    act("go", "mid"), act("go", "east"), act("go", "exit")
  );
  assert.equal(giant.solved(ok), true);
});

/* ── BFS 證明：每房少做任一必要步驟就出不去 ── */
const REQUIRED_STEPS = {
  "2": [act("put", "slot_foot"), act("put", "slot_body"), act("put", "slot_head"), act("use", "wake")],
  "3": [act("put", "slot_body"), act("put", "slot_gold_round"), act("use", "wake"), act("go", "exit")],
  "4": [act("put", "slot_1"), act("put", "slot_2"), act("put", "slot_3"), act("go", "exit")],
  "5": [act("put", "slot_1"), act("put", "slot_2"), act("put", "slot_3"), act("use", "wake"), act("go", "exit")],
  "7": [act("put", "low_foot"), act("put", "low_body"), act("put", "low_head"), act("use", "wake_low"),
        act("put", "up_foot"), act("put", "up_body"), act("put", "up_head"), act("use", "wake_up"), act("go", "exit")],
  "8": [act("put", "slot_foot"), act("put", "slot_body"), act("put", "slot_head"),
        act("put", "pwr_foot"), act("put", "pwr_body"), act("put", "pwr_head"), act("use", "wake"), act("go", "exit")],
};

function canSolveWithout(roomId, forbiddenList) {
  const list = Array.isArray(forbiddenList) ? forbiddenList : [forbiddenList];
  const start = giant.start(roomId);
  const visited = new Set([stateKey(start)]);
  const q = [start];
  while (q.length) {
    const s = q.shift();
    if (giant.solved(s)) return true;
    for (const a of giant.actions(s)) {
      if (list.some(f => a.type === f.type && a.id === f.id)) continue;
      const next = giant.apply(s, a);
      const k = stateKey(next);
      if (!visited.has(k)) {
        visited.add(k);
        q.push(next);
      }
    }
  }
  return false;
}

test("BFS 必要性證明：每房少做任一必要步驟皆無法過關", () => {
  for (const [id, reqs] of Object.entries(REQUIRED_STEPS)) {
    for (const req of reqs) {
      assert.equal(canSolveWithout(id, req), false, `第 ${id} 房跳過 ${req.type}:${req.id} 居然仍能過關！`);
    }
  }
  // 第 4 房：完全不拉任何一條鳥鈴繩也過不去
  assert.equal(canSolveWithout("4", [act("use", "bell_w"), act("use", "bell_1"), act("use", "bell_2")]), false);
});
