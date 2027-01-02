"use strict";

/* 疊石庭的盤面座標以左上為原點。抱起的物件只記在 hold，
   放下後才寫回 at。run 讀最近一個動作的演出，存檔只留盤面。 */
const PuzzleStack = (() => {
  const JUMP = 115;
  const GAP = 130;
  const FLOOR = 470;
  /* 高處的出口與拉桿：離第二層踏面 130 px，遊戲裡這幾房頂多跳上 122 px，少一塊石頭就上不去。 */
  const HIGH = 120;
  const always = () => true;
  const point = (x, y, level, left, right, open = always) => ({ x, y, level, left, right, open });
  const socket = (name, island, x, y, items, open = always, frame = false) => ({
    name, island, x, y, accepts: item => items.includes(item), open, frame,
  });
  const item = (name, width, height, icon) => ({ name, width, height, icon });
  const big = item("大石", 176, 110, "大");
  const medium = item("中石", 87, 110, "中");
  const small = item("小石", 55, 110, "小");
  const numbered = {
    one: item("一紋石", 74, 110, "Ⅰ"),
    two: item("二紋石", 74, 125, "Ⅱ"),
    three: item("三紋石", 74, 80, "Ⅲ"),
  };
  const frameParts = {
    wide: item("折疊框", 88, 43, "▱"),
    half: item("短框", 76, 43, "▰"),
  };
  const rack = item("平橋架", 86, 42, "••");
  const has = (state, slot) => Object.values(state.at).includes(slot);
  const hasAll = (state, ...slots) => slots.every(slot => has(state, slot));
  const after = (...slots) => state => hasAll(state, ...slots);
  const clearRubble = after("split-left", "split-right");

  function makeRoom(name, tier, width, data) {
    const links = data.paths.flatMap(path => path.slice(1).map((id, index) => [path[index], id]));
    const neighbors = {};
    for (const [from, to] of links) {
      (neighbors[from] ??= []).push(to);
      (neighbors[to] ??= []).push(from);
    }
    return { name, tier, width, height: 540, floor: FLOOR, ...data, links, neighbors };
  }

  function tower(x, base, open = always) {
    return {
      "base-slot": socket("大石座", base, x, 470, ["big"], open),
      "mid-slot": socket("中石槽", "big-top", x, 360, ["medium"], after("base-slot")),
      "top-slot": socket("小石槽", "mid-top", x, 250, ["small"], after("mid-slot")),
    };
  }

  function towerSites(x) {
    return {
      "big-top": point(x, 360, 1, x - 88, x + 88, after("base-slot")),
      "mid-top": point(x, 250, 2, x - 43, x + 43, after("mid-slot")),
      "small-top": point(x, 140, 3, x - 27, x + 27, after("top-slot")),
    };
  }

  function rubble(island, x, y) {
    return {
      whole: socket("全框", island, x, y, ["wide"], state => !has(state, "split-left") && !has(state, "split-right"), true),
      "split-left": socket("左半框", island, x + 110, y, ["wide"], state => !has(state, "whole"), true),
      "split-right": socket("右半框", island, x + 220, y, ["half"], state => !has(state, "whole"), true),
    };
  }

  function stairSlots(island, x, stride = 180, topOpen = always) {
    const items = Object.keys(numbered);
    return {
      "stair-1": socket("首階槽", island, x, FLOOR, items),
      "stair-2": socket("中階槽", island, x + stride, FLOOR, items, after("stair-1")),
      "stair-3": socket("頂階槽", island, x + 2 * stride, FLOOR, items,
        state => has(state, "stair-2") && topOpen(state)),
    };
  }

  function stairSites(x, stride = 180) {
    return Object.fromEntries([1, 2, 3].map(index => {
      const id = "stair-" + index;
      const center = x + (index - 1) * stride;
      // 架子的外框每節抬高 90 px，踏面再加上該石自身的高度。
      const y = state => {
        const stone = Object.keys(numbered).find(key => state.at[key] === id);
        return stone ? FLOOR - (index - 1) * 90 - numbered[stone].height : null;
      };
      return [id, point(center, y, index, center - 49, center + 49, after(id))];
    }));
  }

  const rooms = {
    2: makeRoom("大中小", "learn", 820, {
      entry: "pile", door: "door",
      items: { big, medium, small },
      homes: { pile: { big: 100, medium: 240, small: 335 } },
      sites: {
        pile: point(220, FLOOR, 0, 48, 385),
        base: point(405, FLOOR, 0, 385, 490),
        ...towerSites(465),
        door: point(695, HIGH, 3, 610, 785),
      },
      slots: tower(465, "base"),
      controls: {},
      paths: [["pile", "base", "big-top", "mid-top", "small-top", "door"]],
      unlocked: after("top-slot"),
      notes: ["先插大石，再露出中石與小石的榫槽。", "三個踏面相差 110 px，從塔頂跳向出口。"],
    }),
    3: makeRoom("雙框分段", "learn", 1100, {
      entry: "pile", door: "door",
      items: frameParts,
      homes: { pile: { wide: 170, half: 280 } },
      sites: {
        door: point(94, 350, 0, 30, 115),
        pile: point(225, 350, 0, 115, 345),
        apron: point(520, 350, 0, 345, 646),
        "left-ledge": point(680, 385, 1, 643, 714, after("split-left")),
        "right-ledge": point(817, 420, 2, 783, 851, after("split-right")),
        cellar: point(960, FLOOR, 3, 890, 1060),
      },
      slots: rubble("apron", 400, 350),
      controls: { latch: { name: "地底門閂", island: "cellar", x: 960, y: FLOOR } },
      paths: [["door", "pile", "apron", "left-ledge", "right-ledge", "cellar"]],
      unlocked: state => state.on.latch === true,
      notes: ["全框伸進下坡，堵住通道。分開兩框，中間留縫。", "沿分框下到門閂，回到上層走左側出口。"],
    }),
    4: makeRoom("兩種架子", "hard", 1550, {
      entry: "pile", door: "door",
      items: numbered,
      homes: { pile: { one: 115, two: 225, three: 335 } },
      sites: {
        pile: point(260, FLOOR, 0, 55, 400),
        rack: point(660, FLOOR, 0, 400, 895),
        ...stairSites(480),
        latch: point(1045, 145, 4, 965, 1120),
        bank: point(930, FLOOR, 0, 895, 986),
        "bridge-1": point(1055, 437, 0, 1003, 1107, after("bridge-1")),
        "bridge-2": point(1170, 437, 0, 1118, 1222, after("bridge-2")),
        "bridge-3": point(1285, 437, 0, 1233, 1337, after("bridge-3")),
        door: point(1440, FLOOR, 0, 1372, 1515, state => state.on.latch === true),
      },
      slots: {
        ...stairSlots("rack", 480),
        "bridge-1": socket("圓點槽 •", "bank", 1055, FLOOR, Object.keys(numbered)),
        "bridge-2": socket("圓點槽 ••", "bridge-1", 1170, FLOOR, Object.keys(numbered), after("bridge-1")),
        "bridge-3": socket("圓點槽 •••", "bridge-2", 1285, FLOOR, Object.keys(numbered), after("bridge-2")),
      },
      controls: { latch: { name: "閘門拉桿", island: "latch", x: 1045, y: 145 } },
      paths: [["pile", "rack", "bank", "bridge-1", "bridge-2", "bridge-3", "door"],
        ["rack", "stair-1", "stair-2", "stair-3", "latch"]],
      unlocked: state => state.on.latch === true && hasAll(state, "bridge-1", "bridge-2", "bridge-3"),
      notes: ["先用三石排出可跳的階梯，拉開高台閘門。", "閘門扣住後，三塊石放入圓點槽，鋪成等高的平橋。"],
    }),
    5: makeRoom("雙塔", "hard", 1280, {
      entry: "pile", door: "door",
      items: { big: item("雙槽大石", 365, 110, "大"), left: medium, right: medium, small },
      homes: { pile: { big: 186, small: 403, left: 464, right: 548 } },
      sites: {
        pile: point(320, FLOOR, 0, 40, 580),
        base: point(660, FLOOR, 0, 530, 905),
        "left-base": point(650, 360, 1, 565, 750, after("base-slot")),
        "right-base": point(870, 360, 1, 750, 935, after("base-slot")),
        "left-mid": point(650, 250, 2, 607, 693, after("mid-left")),
        "right-mid": point(870, 250, 2, 827, 913, after("mid-right")),
        "left-top": point(650, 140, 3, 623, 677, after("top-left")),
        "right-top": point(870, 140, 3, 843, 897, after("top-right")),
        latch: point(495, HIGH, 3, 440, 545),
        door: point(1090, HIGH, 3, 1005, 1230, state => state.on.latch === true),
      },
      slots: {
        "base-slot": socket("雙槽石座", "base", 760, FLOOR, ["big"]),
        "mid-left": socket("左中石槽", "left-base", 650, 360, ["left", "right"], after("base-slot")),
        "mid-right": socket("右中石槽", "right-base", 870, 360, ["left", "right"], after("base-slot")),
        "top-left": socket("左小石槽", "left-mid", 650, 250, ["small"], after("mid-left")),
        "top-right": socket("右小石槽", "right-mid", 870, 250, ["small"], after("mid-right")),
      },
      controls: { latch: { name: "左塔拉桿", island: "latch", x: 495, y: HIGH } },
      paths: [["pile", "base", "left-base", "right-base", "right-mid", "right-top", "door"],
        ["left-base", "left-mid", "left-top", "latch"]],
      unlocked: state => state.on.latch === true && has(state, "top-right"),
      notes: ["大石共頂，中石各占一槽。全房只有一塊小石。", "先登左塔扣住拉桿，再把同一塊小石搬往右塔。"],
    }),
    7: makeRoom("架中架", "mixed", 1310, {
      entry: "pile", door: "door",
      items: { ...numbered, rack, dot: item("圓點石", 62, 36, "•") },
      homes: { pile: { rack: 92, dot: 180, one: 290, two: 400, three: 510 } },
      sites: {
        pile: point(304, FLOOR, 0, 22, 565),
        rack: point(704, FLOOR, 0, 565, 1025),
        ...stairSites(620, 155),
        "bridge-1": point(637, state => stairY(state, 2), 2, 583, 691, after("bridge-1")),
        "bridge-2": point(511, state => stairY(state, 2), 2, 457, 565, after("bridge-2")),
        key: point(340, 250, 2, 280, 400),
        door: point(1170, 135, 4, 1073, 1275, state => state.seen?.key === true),
      },
      slots: {
        ...stairSlots("rack", 620, 155, state => !has(state, "mount")),
        mount: socket("中階掛鉤", "stair-2", 775, state => stairY(state, 2), ["rack"],
          state => has(state, "stair-2") && !has(state, "stair-3"), true),
        "bridge-1": socket("近側圓點槽", "stair-2", 637, state => stairY(state, 2), ["three", "dot"], after("mount")),
        "bridge-2": socket("遠側圓點槽", "bridge-1", 511, state => stairY(state, 2), ["three", "dot"], after("bridge-1")),
      },
      controls: { key: { name: "側台取鑰匙", island: "key", x: 340, y: 250, temporary: true } },
      paths: [["pile", "rack", "stair-1", "stair-2", "stair-3", "door"],
        ["stair-2", "bridge-1", "bridge-2", "key"]],
      unlocked: state => state.seen?.key === true && has(state, "stair-3") && !has(state, "mount"),
      notes: ["中階掛平橋架，用頂階石和圓點石搭橋取得側台鑰匙。", "空出兩個圓點槽才拆得下架子，拆後補回頂階石。"],
    }),
    8: makeRoom("倒塔重建", "mixed", 1700, {
      entry: "pile", door: "door",
      items: { big, medium, small, ...frameParts, rack, dot: item("橋芯石", 72, 36, "•") },
      homes: { pile: { wide: 90, half: 160, big: 290, rack: 350, medium: 400, dot: 455, small: 470 },
        shelf: { rack: 1020, dot: 1135 } },
      initialAt: { wide: "whole", rack: "home:shelf", dot: "home:shelf" },
      sites: {
        pile: point(315, FLOOR, 0, 60, 530),
        apron: point(670, FLOOR, 0, 530, 815),
        base: point(850, FLOOR, 0, 815, 977),
        ...towerSites(900),
        shelf: point(1080, HIGH, 3, 990, 1220),
        "bridge-base": point(1280, HIGH, 3, 1220, 1340, after("bridge-mount")),
        "bridge-end": point(1425, HIGH, 3, 1350, 1500, after("bridge-core")),
        door: point(1595, HIGH, 3, 1535, 1665),
      },
      slots: {
        ...rubble("apron", 560, FLOOR),
        ...tower(900, "base", clearRubble),
        "bridge-mount": socket("平橋架座", "shelf", 1230, HIGH, ["rack"], always, true),
        "bridge-core": socket("橋芯槽", "bridge-base", 1385, HIGH, ["dot"], after("bridge-mount")),
      },
      controls: {},
      paths: [["pile", "apron", "base", "big-top", "mid-top", "small-top", "shelf", "bridge-base", "bridge-end", "door"]],
      unlocked: after("split-left", "split-right", "top-slot", "bridge-core"),
      notes: ["拆開全框，把兩半框在兩側，露出石座。", "從塔頂搬取平橋架與橋芯石，在高台架橋通往守衛門。"],
    }),
  };

  // 這些凹槽由上方承重。上層佔用時，不能抽掉下面的石或架。
  const supports = {
    2: { "base-slot": ["mid-slot"], "mid-slot": ["top-slot"] },
    4: { "stair-1": ["stair-2"], "stair-2": ["stair-3"], "bridge-1": ["bridge-2"], "bridge-2": ["bridge-3"] },
    5: { "base-slot": ["mid-left", "mid-right"], "mid-left": ["top-left"], "mid-right": ["top-right"] },
    7: { "stair-1": ["stair-2"], "stair-2": ["stair-3", "mount"], mount: ["bridge-1"], "bridge-1": ["bridge-2"] },
    8: { "base-slot": ["mid-slot"], "mid-slot": ["top-slot"],
      "split-left": ["base-slot"], "split-right": ["base-slot"], "bridge-mount": ["bridge-core"] },
  };

  function stairY(state, index) {
    return rooms[state.room].sites["stair-" + index].y(state);
  }

  function homeX(room, island, id) {
    const homes = room.homes[island];
    return homes?.[id] ?? room.sites[island].x;
  }

  function start(id) {
    if (!Object.hasOwn(rooms, id)) return null;
    const room = rooms[id];
    const at = {};
    for (const item of Object.keys(room.items)) {
      const island = Object.keys(room.homes).find(key => Object.hasOwn(room.homes[key], item));
      at[item] = room.initialAt?.[item] ?? "home:" + island;
    }
    return { v: 1, room: String(id), island: room.entry, hold: null, at, on: {} };
  }

  const solved = state => state?.on.exit === true;
  // 鑰匙跟其他可搬物一樣歸位，永久門閂才保留。
  const used = (state, id) => state.on[id] || state.seen?.[id];
  const heightAt = (point, state) => typeof point.y === "function" ? point.y(state) : point.y;
  const runs = new WeakMap();

  function position(state, island = state.island) {
    const sites = rooms[state.room]?.sites;
    if (!sites || !Object.hasOwn(sites, island)) return null;
    const site = sites[island];
    if (!site.open(state)) return null;
    return { x: site.x, y: heightAt(site, state), level: site.level };
  }

  function canGo(room, state, fromId, toId) {
    const from = room.sites[fromId];
    const to = room.sites[toId];
    if (!to.open(state)) return false;
    const gap = Math.max(0, from.left - to.right, to.left - from.right);
    return gap <= GAP && Math.abs(heightAt(from, state) - heightAt(to, state)) <= JUMP;
  }

  function pickable(room, state, id) {
    const location = state.at[id];
    const slot = room.slots[location];
    if (!slot) return location === "home:" + state.island;
    if (slot.island !== state.island) return false;
    return !(supports[state.room]?.[location] ?? []).some(above => has(state, above));
  }

  function resettable(room, state) {
    const initial = start(state.room);
    return state.hold !== null || state.island !== room.entry || state.seen !== undefined ||
      Object.keys(initial.at).some(id => state.at[id] !== initial.at[id]);
  }

  function actions(state) {
    const room = rooms[state?.room];
    if (!room || solved(state) || !position(state)) return [];
    const moves = [];
    const add = (type, id) => moves.push({ type, id });

    for (const id of room.neighbors[state.island]) {
      if (canGo(room, state, state.island, id)) add("go", id);
    }
    if (state.island === room.door && room.unlocked(state)) add("go", "exit");

    if (state.hold === null) {
      for (const id of Object.keys(room.items)) {
        if (pickable(room, state, id)) add("pick", id);
      }
      for (const [id, control] of Object.entries(room.controls)) {
        if (state.island === control.island && !used(state, id)) add("use", id);
      }
    } else {
      for (const [id, slot] of Object.entries(room.slots)) {
        if (slot.island === state.island && slot.open(state) &&
            !has(state, id) && slot.accepts(state.hold, state)) add("put", id);
      }
      if (Object.hasOwn(room.homes, state.island)) add("drop", state.island);
    }
    if (resettable(room, state)) add("use", "reset");
    return moves;
  }

  function location(state, action) {
    const room = rooms[state.room];
    const from = position(state);
    const site = room.sites[state.island];
    const standAt = x => ({ ...from, x: Math.max(site.left + 10, Math.min(site.right - 10, x)) });
    if (action.type === "go") {
      return action.id === "exit" ? { ...from, x: from.x + 37 } : position(state, action.id);
    }
    if (action.type === "use") {
      const target = room.controls[action.id];
      return target ? standAt(target.x) : from;
    }
    const id = action.type === "pick" ? action.id : state.hold;
    const slot = room.slots[action.type === "put" ? action.id : state.at[id]];
    return standAt(slot && action.type !== "drop" ? slot.x : homeX(room, state.island, id));
  }

  function animate(state, action, next) {
    const from = position(state);
    const target = location(state, action);
    const segments = [];
    const push = (kind, start, end, sec) => {
      if (sec > 0) segments.push({ kind, from: start, to: end, sec });
    };
    const walkSec = (a, b, hold) => Math.abs(a.x - b.x) / (hold ? 200 : 240);
    if (action.type === "go") {
      const change = from.level !== target.level;
      const arch = action.id !== "exit" && (change || from.y !== target.y ||
        !overlaps(rooms[state.room].sites[state.island], rooms[state.room].sites[action.id]));
      push(action.id === "exit" ? "door" : arch ? "jump" : "walk", from, target,
        walkSec(from, target, state.hold) + (change ? 1 : 0) + (action.id === "exit" ? 0.8 : 0));
    } else {
      push("walk", from, target, walkSec(from, target, state.hold));
      if (action.id === "reset") push("reset", target, position(next), 0.35);
      else {
        push(action.type, target, target, 0.35);
        const carry = action.type === "pick" ? action.id
          : action.type === "put" || action.type === "drop" ? null : state.hold;
        push("walk", target, from, walkSec(target, from, carry));
      }
    }
    return { action: { type: action.type, id: action.id }, segments,
      durationSec: segments.reduce((sum, segment) => sum + segment.sec, 0) };
  }

  function overlaps(a, b) {
    return a.left <= b.right && b.left <= a.right;
  }

  function actionCostSec(state, action) {
    // Apply 會檢查操作是否可達，無效輸入沒有演出也不改盤面。
    const next = apply(state, action);
    return next === state ? 0 : runs.get(next).durationSec;
  }

  function apply(state, action) {
    if (!action || !actions(state).some(move => move.type === action.type && move.id === action.id)) return state;
    let next;
    switch (action.type) {
      case "go":
        next = action.id === "exit" ? { ...state, on: { ...state.on, exit: true } } : { ...state, island: action.id };
        break;
      case "use": {
        const { id } = action;
        if (id === "reset") next = { ...start(state.room), on: { ...state.on } };
        else {
          const field = rooms[state.room].controls[id].temporary ? "seen" : "on";
          next = { ...state, [field]: { ...state[field], [id]: true } };
        }
        break;
      }
      case "pick": {
        const at = { ...state.at };
        delete at[action.id];
        next = { ...state, hold: action.id, at };
        break;
      }
      case "put":
      case "drop": {
        const at = action.type === "put" ? action.id : "home:" + state.island;
        next = { ...state, hold: null, at: { ...state.at, [state.hold]: at } };
        break;
      }
    }
    runs.set(next, animate(state, action, next));
    return next;
  }

  const run = state => runs.get(state) ?? null;

  function save(state) {
    const { room, island, hold, at, on, seen } = state;
    const placed = Object.keys(rooms[room].items).filter(id => Object.hasOwn(at, id));
    return { v: 1, room, island, hold,
      at: Object.fromEntries(placed.map(id => [id, at[id]])),
      on: Object.fromEntries(Object.keys(on).sort().map(id => [id, on[id]])),
      ...(seen && { seen: { ...seen } }),
    };
  }

  function load(id, record) {
    const initial = start(id);
    if (!initial) return null;
    const room = rooms[id];
    if (record?.v !== 1 || record.room !== initial.room ||
        !Object.hasOwn(room.sites, record.island) ||
        !record.at || typeof record.at !== "object" || Array.isArray(record.at) ||
        !record.on || typeof record.on !== "object" || Array.isArray(record.on) ||
        !Object.hasOwn(record, "hold") ||
        (record.hold !== null && !Object.hasOwn(room.items, record.hold)) ||
        Object.keys(record.at).length !== Object.keys(room.items).length - Number(record.hold !== null)) return initial;

    const at = {};
    const on = {};
    for (const flag of Object.keys(record.on).sort()) {
      if ((flag !== "exit" && (!Object.hasOwn(room.controls, flag) || room.controls[flag].temporary)) ||
          record.on[flag] !== true) return initial;
      on[flag] = true;
    }
    for (const item of Object.keys(room.items)) {
      if (item === record.hold) continue;
      if (!Object.hasOwn(record.at, item)) return initial;
      const target = record.at[item];
      if (typeof target !== "string" ||
          (!Object.hasOwn(room.slots, target) &&
            !(target.startsWith("home:") && Object.hasOwn(room.homes, target.slice(5))))) return initial;
      at[item] = target;
    }

    const state = { ...initial, island: record.island, hold: record.hold, at, on };
    if (Object.hasOwn(record, "seen")) {
      const seen = record.seen;
      if (!seen || typeof seen !== "object" || Array.isArray(seen) ||
          Object.keys(seen).length !== 1 || !room.controls.key?.temporary || seen.key !== true) return initial;
      state.seen = { key: true };
    }
    const occupied = new Set();
    for (const [item, target] of Object.entries(at)) {
      if (!Object.hasOwn(room.slots, target)) continue;
      const slot = room.slots[target];
      if (occupied.has(target) || !slot.open(state) || !slot.accepts(item, state)) return initial;
      occupied.add(target);
    }
    // 站位不能落在沒搭好的平台，也不能憑讀檔跳到斷路的另一端。
    const reachable = new Set([room.entry]);
    for (const from of reachable) {
      if (from === state.island) break;
      for (const to of room.neighbors[from]) {
        if (canGo(room, state, from, to)) reachable.add(to);
      }
    }
    if (!reachable.has(state.island) ||
        (solved(state) && (state.island !== room.door || !room.unlocked(state)))) return initial;
    return state;
  }

  function toSvg(initial, finished = null, route = []) {
    const room = rooms[initial.room];
    const width = Math.max(room.width, 960);
    const offset = (width - room.width) / 2;
    const panels = finished ? [initial, finished] : [initial];
    const height = 66 + 635 * panels.length;
    const text = (x, y, value, cls, align = "start") =>
      `<text x="${x}" y="${y}" class="${cls}" text-anchor="${align}">${value}</text>`;
    const rect = (x, y, w, h, cls, r = 0) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${cls}"/>`;
    const line = (a, b, cls) =>
      `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="${cls}"/>`;
    const arrow = (a, b) => {
      const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      return `<path class="arrow" d="M 4 0 L -7 5 L -7 -5 Z" transform="translate(${b.x} ${b.y}) rotate(${angle})"/>`;
    };
    const isStair = id => id.startsWith("stair-");
    const viewY = (site, state) => heightAt(site, state) ?? (finished && heightAt(site, finished)) ??
      (site.level === 1 ? 360 : site.level === 2 ? 255 : 210);

    function panel(state, index) {
      const items = [];
      const phase = index ? "解開時" : "進房時";
      items.push(`<g transform="translate(${offset} ${66 + index * 635})">`);
      items.push(rect(7, 0, room.width - 14, 622, "panel", 12));
      items.push(text(25, 34, phase, "panel-title"));
      items.push(text(room.width - 25, 33, room.notes[index], "note", "end"));
      items.push(`<g transform="translate(0 54)">`);
      for (const y of [140, 250, 360, 470]) {
        items.push(line({ x: 18, y }, { x: room.width - 27, y }, "grid"));
        items.push(text(21, y + 16, y + " px", "ruler"));
      }

      const visited = new Set();
      for (const next of route) {
        const frame = run(next);
        const segment = frame?.segments[0];
        if (frame?.action.type !== "go" || frame.action.id === "exit") continue;
        const a = segment.from;
        const b = segment.to;
        const key = [a.x + "," + a.y, b.x + "," + b.y].sort().join("/");
        if (visited.has(key)) continue;
        visited.add(key);
        const join = { x: a.x + (b.x - a.x) * 0.71, y: a.y + (b.y - a.y) * 0.71 - 15 };
        const liftFrom = { x: a.x, y: a.y - 15 };
        items.push(line(liftFrom, join, "route"), arrow(liftFrom, join));
        items.push(line(join, { x: b.x, y: b.y - 15 }, "route"));
      }

      for (const [id, site] of Object.entries(room.sites)) {
        const y = viewY(site, state);
        const active = site.open(state) || id === room.door;
        const style = active ? "platform" : "ghost";
        items.push(rect(site.left, y, site.right - site.left, active ? 13 : 8, style, 3));
        if (isStair(id)) {
          const strut = site.left + 8;
          items.push(line({ x: strut, y: y + 13 }, { x: strut, y: FLOOR - 9 }, "strut"));
          if (active) {
            const stone = room.items[Object.keys(state.at).find(item => state.at[item] === id)];
            items.push(rect(site.x - stone.width / 2, y + 9, stone.width, 26, "stone", 4));
            items.push(text(site.x, y - 25, stone.icon, "glyph", "middle"));
          }
        }
      }

      for (const [id, slot] of Object.entries(room.slots)) {
        const site = room.sites[slot.island];
        const y = typeof slot.y === "function" ? slot.y(state) ?? viewY(site, state) : slot.y;
        const occupant = Object.keys(state.at).find(item => state.at[item] === id);
        const lit = slot.open(state) && !occupant;
        if (id === "whole" && occupant) {
          const wallX = state.room === "3" ? 657 : 860;
          const wallY = state.room === "3" ? 311 : 360;
          items.push(rect(wallX, wallY, state.room === "3" ? 155 : 80, 110, "wall", 7));
          items.push(text(wallX + (state.room === "3" ? 77 : 40), wallY + 60, "碎石", "glyph", "middle"));
        }
        if (occupant && !isStair(id) && !id.startsWith("bridge-")) {
          const object = room.items[occupant];
          items.push(rect(slot.x - object.width / 2, y - object.height, object.width, object.height,
            slot.frame ? "stone frame" : "stone", 7));
          items.push(text(slot.x, y - object.height / 2 + 5, object.icon, "glyph", "middle"));
        }
        items.push(rect(slot.x - 20, y - 5, 40, 10, lit ? "socket lit" : "socket", 3));
        items.push(text(slot.x, y + (y >= 460 ? 30 : 22), slot.name, "target", "middle"));
        if (occupant && id.startsWith("bridge-")) {
          const stone = room.items[occupant];
          const occupiedSite = room.sites[id];
          const top = occupiedSite?.open(state) ? heightAt(occupiedSite, state) : y;
          items.push(text(slot.x, top - 24, stone.icon, "number", "middle"));
        }
      }

      for (const [id, target] of Object.entries(state.at)) {
        if (!target?.startsWith("home:")) continue;
        const island = target.slice(5);
        const home = room.sites[island];
        const x = homeX(room, island, id);
        const stone = room.items[id];
        const y = heightAt(home, state);
        const h = Math.min(46, stone.height);
        const w = Math.min(70, stone.width);
        items.push(rect(x - w / 2, y - h, w, h, "stone loose", 6));
        items.push(text(x, y - h / 2 + 6, stone.icon, "glyph", "middle"));
        items.push(text(x, y - h - 8, stone.name, "target", "middle"));
      }

      const entrance = room.sites[room.entry];
      const entranceY = heightAt(entrance, state);
      items.push(rect(entrance.x - 34, entranceY + 22, 68, 25, "entry", 12));
      items.push(text(entrance.x, entranceY + 40, "起點", "badge", "middle"));
      const door = room.sites[room.door];
      const doorY = heightAt(door, state);
      items.push(rect(door.x - 19, doorY - 64, 38, 64, room.unlocked(state) ? "open-door" : "door", 12));
      items.push(text(door.x, doorY - 74, room.unlocked(state) ? "出口已開" : "出口鎖住", "target", "middle"));

      for (const [id, control] of Object.entries(room.controls)) {
        const y = control.y;
        if (id === "key") {
          items.push(`<circle cx="${control.x - 5}" cy="${y - 26}" r="7" class="${used(state, id) ? "open-door" : "latch"}"/>`);
          items.push(line({ x: control.x, y: y - 21 }, { x: control.x + 15, y: y - 8 }, "lever"));
        } else {
          items.push(`<circle cx="${control.x}" cy="${y - 49}" r="11" class="${used(state, id) ? "open-door" : "latch"}"/>`);
          items.push(rect(control.x - 19, y - 16, 38, 16, used(state, id) ? "open-door" : "latch", 4));
          items.push(line({ x: control.x - 9, y: y - 17 }, { x: control.x + 11, y: y - 36 }, "lever"));
        }
        items.push(text(control.x, y - 68, control.name + (used(state, id) ? " ✓" : ""), "target", "middle"));
      }

      items.push("</g>");
      items.push(text(25, 604, "青箭頭沿解法路線　　金槽可放物件　　虛線平台待搭建　　各站可敲歸位鈴", "note"));
      items.push("</g>");
      return items.join("\n");
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="疊石庭第 ${initial.room} 房 ${room.name}">
  <style>
    text{font-family:"PingFang TC","Heiti TC","Microsoft JhengHei",sans-serif;font-weight:500;fill:#f4ecda}
    .title{font-size:29px;font-weight:700}.panel-title{font-size:22px;font-weight:700}.note{font-size:16px;fill:#c5cdc7}
    .target{font-size:15px}
    .ruler{font-size:12px;fill:#a9b8b0}.glyph,.number{font-size:18px;font-weight:700}.badge{font-size:14px}
    .panel{fill:#172323;stroke:#3b5350}.grid{stroke:#304340;stroke-dasharray:4 8}
    .platform{fill:#536d62;stroke:#9bb2a0;stroke-width:1.5}.ghost{fill:none;stroke:#75897e;stroke-dasharray:4 5}
    .arrow{fill:#79e0cd}.strut{stroke:#475c58;stroke-width:4}.route{stroke:#79e0cd;stroke-width:2;stroke-dasharray:4 4;opacity:.78}
    .stone{fill:#655b51;stroke:#cbb58f;stroke-width:2}.loose{fill:#514f46}.frame{fill:#485d59}.wall{fill:#53483e;stroke:#99704e;stroke-width:2}
    .socket{fill:#20302d;stroke:#828c7b;stroke-width:2}.lit{stroke:#f4cf79}.entry{fill:#315655}
    .door{fill:#413b34;stroke:#e1aa82;stroke-width:3}.open-door{fill:#2b6359;stroke:#86d7b6;stroke-width:3}
    .latch{fill:#3d3931;stroke:#e1aa82;stroke-width:2}.lever{stroke:#ebc194;stroke-width:4;stroke-linecap:round}
  </style>
  <rect width="${width}" height="${height}" fill="#101818"/>
  ${text(24, 43, "疊石庭　" + initial.room + "　" + room.name, "title")}
  ${panels.map(panel).join("\n")}
</svg>\n`;
  }

  /* 每一房解開時的樣子（手上沒東西）。存檔寫著「已經解開」、盤面卻不見或沒解時用它補，出口才不會鎖死 */
  const ENDS = {
    2: [{ big: "base-slot", medium: "mid-slot", small: "top-slot" }],
    3: [{ wide: "split-left", half: "split-right" }, ["latch"]],
    4: [{ three: "bridge-1", two: "bridge-2", one: "bridge-3" }, ["latch"]],
    5: [{ big: "base-slot", left: "mid-right", right: "mid-left", small: "top-right" }, ["latch"]],
    7: [{ one: "stair-1", two: "stair-2", three: "stair-3", dot: "home:pile", rack: "home:pile" }, [], ["key"]],
    8: [{ wide: "split-left", half: "split-right", big: "base-slot", medium: "mid-slot", small: "top-slot", rack: "bridge-mount", dot: "bridge-core" }],
  };
  function ending(id) {
    const initial = start(id), [at, on = [], seen = []] = ENDS[id] || [];
    if (!initial || !at) return initial;
    const flags = list => Object.fromEntries(list.map(k => [k, true]));
    return { ...initial, hold: null, at: { ...at }, on: flags(on), ...(seen.length && { seen: flags(seen) }) };
  }

  return { rooms, start, actions, apply, run, solved, ending, save, load, actionCostSec, position, location, toSvg };
})();

if (typeof module === "object" && module.exports) module.exports = PuzzleStack;
if (typeof globalThis !== "undefined") globalThis.PuzzleStack = PuzzleStack;
