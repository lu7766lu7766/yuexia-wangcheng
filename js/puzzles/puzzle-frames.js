"use strict";
/* 懸門畫廊（第 1 章關 2）：門牌、畫框、描述牌的純邏輯與盤面圖。無 Phaser、無 DOM、無套件。
   網頁端掛全域 PuzzleFrames；Node 測試直接 require。

   狀態：{ v:1, room, island, hold, at:{物件:凹槽或 "home:島" 或 "pocket"}, on:{永久扣住}, seen:{hung:{掛過的牌:true}} }
   鑰匙是口袋物：撿起來收進 at="pocket"，不佔手，手上抱著東西也能撿、能開鎖（全三關一致的決定）。
   放在地上只記「哪座島（哪一側）」，每件東西在那裡有自己固定的落點（spots）。
   動作：{ type:"pick"|"put"|"drop"|"use"|"go", id }。抱起不算步數，走路不列成動作。
   能走到哪裡一律由平台座標算：同一座島、相鄰、高差 ≤115px 才走得過去（抱著東西也一樣）。 */
const PuzzleFrames = (() => {
  const VERSION = 1;
  const HEIGHT = 540;
  const FLOOR = 470;
  const SHELF = 355;          // 單跳 115px 上得去
  const JUMP = 115;
  const STEP_GAP = 20;        // 平台水平縫 ≤20px 才算相連
  const RUN_SPEED = 240;
  const CARRY_SPEED = 200;
  const ACT_SEC = 0.35;
  const DOOR_SEC = 0.8;
  const LEVEL_SEC = 1;

  const ACCEPTS = { door: "plaque", frame: "picture", card: "card", lock: "key" };

  /* ───────── 資料寫法 ───────── */
  const plat = (id, island, x0, x1, y = FLOOR, extra = {}) =>
    ({ id, island, x0, x1, y, level: y < 400 ? 1 : 0, ...extra });
  const slot = (id, kind, island, x, extra = {}) => ({ id, kind, island, x, y: FLOOR, ...extra });
  const plaque = (name, mark, to, start, extra = {}) =>
    ({ kind: "plaque", name, mark, to, start, ...extra });
  const picture = (name, shows, desc, start) => ({ kind: "picture", name, shows, desc, start });
  const card = (name, desc, start) => ({ kind: "card", name, desc, start });
  const keyItem = (start, extra = {}) => ({ kind: "key", name: "鑰匙", start, ...extra });
  const resetBell = (island, x, y = FLOOR) => ({ id: "reset" + island, kind: "reset", island, x, y });
  const recallBell = (island, x, y = SHELF) => ({ id: "recall" + island, kind: "recall", island, x, y });
  const high = x => [x, SHELF];

  const holds = (state, slotId, test) => {
    const found = Object.keys(state.at).find(id => state.at[id] === slotId);
    return found !== undefined && (!test || test(found));
  };

  function room(def) {
    const data = {
      height: HEIGHT, portals: [], bells: [], walls: [], spots: {}, zones: {}, ...def,
    };
    data.slotById = Object.fromEntries(data.slots.map(s => [s.id, s]));
    // 落點區：預設和島同名；被缺口或牆隔開的另一側另取名字，用 zones 指回所屬的島。
    data.places = {};
    for (const [zone, list] of Object.entries(data.spots)) {
      for (const [item, value] of Object.entries(list)) {
        const [x, y] = [].concat(value, FLOOR);
        data.places["home:" + zone] ||= {};
        data.places["home:" + zone][item] = { island: data.zones[zone] || zone, x, y };
      }
    }
    return data;
  }

  const rooms = {
    "2": room({
      name: "掛門牌", tier: "learn", width: 960,
      islands: {
        A: { name: "月島", mark: "月", x0: 30, x1: 340, arrive: 120 },
        B: { name: "鴉島", mark: "鴉", x0: 390, x1: 690, arrive: 430 },
        C: { name: "鹿島", mark: "鹿", x0: 740, x1: 930, arrive: 780, exit: true },
      },
      platforms: [plat("a", "A", 30, 340), plat("b", "B", 390, 690), plat("c", "C", 740, 930)],
      slots: [slot("door1", "door", "A", 300), slot("door2", "door", "B", 650)],
      items: {
        crow: plaque("鴉牌", "鴉", "B", "home:A"),
        deer: plaque("鹿牌", "鹿", "C", "home:B"),
      },
      spots: { A: { crow: 190 }, B: { deer: 540 } },
      bells: [resetBell("A", 80), resetBell("B", 430)],
      goal: s => s.island === "C" && holds(s, "door2", id => id === "deer"),
    }),

    "3": room({
      name: "空畫框", tier: "learn", width: 1150,
      islands: {
        A: { name: "畫廊", mark: "月", x0: 30, x1: 1020, arrive: 130 },
        X: { name: "出口", mark: "出", x0: 1050, x1: 1140, arrive: 1075, exit: true },
      },
      platforms: [
        plat("west", "A", 30, 620),
        plat("bridge", "A", 620, 760, FLOOR, { when: s => holds(s, "frame", id => id === "rail") }),
        plat("east", "A", 760, 1020),
        plat("x", "X", 1050, 1140),
      ],
      slots: [slot("frame", "frame", "A", 560, { desc: "兩邊有扶手的石橋" })],
      portals: [{ id: "exit", island: "A", x: 970, y: FLOOR, to: "X" }],
      items: {
        fall: picture("瀑布畫", "waterfall", "轟轟落下的瀑布", "home:A"),
        broken: picture("斷橋畫", "broken", "中間斷掉的石橋", "home:A"),
        rail: picture("扶手橋畫", "bridge", "扶手完整的石橋", "home:A"),
      },
      spots: { A: { fall: 200, broken: 320, rail: 440 } },
      bells: [resetBell("A", 80)],
      goal: s => s.island === "X" && holds(s, "frame", id => id === "rail"),
    }),

    "4": room({
      name: "少一張牌", tier: "hard", width: 1530,
      islands: {
        A: { name: "月島", mark: "月", x0: 30, x1: 390, arrive: 90 },
        B: { name: "鴉島", mark: "鴉", x0: 440, x1: 1000, arrive: 700 },
        C: { name: "鹿島", mark: "鹿", x0: 1050, x1: 1510, arrive: 1160 },
      },
      platforms: [
        plat("a", "A", 30, 390), plat("b", "B", 440, 1000), plat("c", "C", 1050, 1510),
        plat("bs", "B", 510, 570, SHELF), plat("br", "B", 750, 810, SHELF),
        plat("cs", "C", 1140, 1200, SHELF), plat("cr", "C", 1370, 1430, SHELF),
      ],
      slots: [
        slot("door1", "door", "A", 320),
        slot("door2", "door", "B", 940), // 門牌掛在路口：掛對了，旁邊的鎖鏈就升起來
        slot("door3", "door", "C", 1100),
        slot("gate", "lock", "B", 600),
      ],
      items: {
        crow: plaque("鴉牌", "鴉", "B", "home:A"),
        deer: plaque("鹿牌", "鹿", "C", "home:B"),
        key: keyItem("home:C"),
      },
      spots: {
        A: { crow: 180 },
        B: { key: 480, crow: 720, deer: 830 },
        C: { key: 1220, crow: 1340, deer: 1460 },
      },
      bells: [
        resetBell("A", 60), resetBell("B", 540, SHELF), recallBell("B", 780),
        resetBell("C", 1160, SHELF), recallBell("C", 1400),
      ],
      goal: s => !!s.on.gate,
    }),

    "5": room({
      name: "描述對不上", tier: "hard", width: 1220,
      islands: {
        A: { name: "守衛長廊", mark: "月", x0: 30, x1: 1090, arrive: 110 },
        X: { name: "出口", mark: "出", x0: 1110, x1: 1200, arrive: 1135, exit: true },
      },
      platforms: [
        plat("left", "A", 30, 690), plat("right", "A", 690, 1090), plat("x", "X", 1110, 1200),
        plat("rs", "A", 730, 1030, SHELF),
      ],
      walls: [{ island: "A", x: 690, name: "盲眼守衛", open: s => holds(s, "card1", id => id === "litLamp") }],
      slots: [
        slot("card1", "card", "A", 610, { painting: "lamp", paintingDesc: "亮著的銅吊燈" }),
        slot("card2", "card", "A", 830, { painting: "brazier", paintingDesc: "燒旺的火盆" }),
      ],
      portals: [{
        id: "exit", island: "A", x: 1050, y: FLOOR, to: "X",
        when: s => holds(s, "card1", id => id === "litLamp") && holds(s, "card2", id => id === "fire"),
      }],
      items: {
        fire: card("火盆牌", "燒旺的火盆", "card1"),
        litLamp: card("亮燈牌", "亮著的銅吊燈", "home:A"),
        darkLamp: card("熄燈牌", "熄掉的銅吊燈", "home:A"),
        ladderWords: card("石階牌", "往上爬的石階", "card2"),
      },
      zones: { Ar: "A" },
      spots: {
        A: { litLamp: 170, darkLamp: 280, ladderWords: 390, fire: 500 },
        Ar: { ladderWords: 720, fire: 940, litLamp: high(760), darkLamp: high(1000) },
      },
      bells: [resetBell("A", 60)],
      goal: s => s.island === "X" &&
        holds(s, "card1", id => id === "litLamp") && holds(s, "card2", id => id === "fire"),
    }),

    "7": room({
      name: "畫中門", tier: "mixed", width: 1700,
      islands: {
        A: { name: "兩面牆", mark: "月", x0: 30, x1: 900, arrive: 360 },
        B: { name: "對岸", mark: "鴉", x0: 1000, x1: 1390, arrive: 1040 },
        C: { name: "高處彼端", mark: "鹿", x0: 1430, x1: 1700, arrive: 1520 },
      },
      platforms: [
        plat("floor", "A", 30, 900),
        plat("step", "A", 600, 660, 385, { level: 0, when: s => holds(s, "stairs", id => id === "ladder") }),
        plat("ledge", "A", 660, 800, 300),
        plat("b", "B", 1000, 1390), plat("bs", "B", 1040, 1200, SHELF),
        plat("c", "C", 1430, 1700), plat("cs", "C", 1460, 1660, SHELF),
      ],
      slots: [
        slot("wallL", "frame", "A", 420, { desc: "牆上一扇拱門", doorTo: "B" }),
        slot("stairs", "frame", "A", 720, { desc: "通到高台的石階" }),
        slot("wallU", "frame", "A", 720, { desc: "牆上一扇拱門", doorTo: "C", y: 300 }),
        slot("gate", "lock", "C", 1670),
      ],
      portals: [
        { id: "backB", island: "B", x: 1360, y: FLOOR, to: "A" },
        { id: "backC", island: "C", x: 1450, y: FLOOR, to: "A" },
      ],
      items: {
        doorPic: picture("拱門畫", "door", "開著的石拱門", "home:A"),
        fall: picture("瀑布畫", "waterfall", "轟轟落下的瀑布", "home:A"),
        ladder: picture("石階畫", "ladder", "靠牆的高石階", "home:B"),
        key: keyItem("home:B"),
      },
      spots: {
        A: { doorPic: 170, fall: 300, key: 560, ladder: 850 },
        B: { fall: 1015, ladder: 1135, key: 1250 },
        C: { key: 1560, fall: high(1500) },
      },
      bells: [resetBell("A", 60), resetBell("B", 1080, SHELF), resetBell("C", 1620, SHELF)],
      goal: s => !!s.on.gate,
    }),

    "8": room({
      name: "迴廊總圖", tier: "mixed", width: 1700,
      islands: {
        A: { name: "月島", mark: "月", x0: 20, x1: 300, arrive: 100 },
        B: { name: "鴉島", mark: "鴉", x0: 340, x1: 1170, arrive: 700 },
        C: { name: "鹿島", mark: "鹿", x0: 1210, x1: 1690, arrive: 1290 },
        X: { name: "月島出口台", mark: "月", x0: 40, x1: 232, arrive: 125, exit: true },
      },
      platforms: [
        plat("a", "A", 20, 300),
        plat("x", "X", 40, 232, 230), /* 再高，手機上頭上的符號會出框 */
        plat("b", "B", 340, 920),
        plat("bs", "B", 440, 830, SHELF),
        plat("bridge", "B", 920, 990, FLOOR, { when: s => holds(s, "bridgeFrame", id => id === "bridgePic") }),
        plat("be", "B", 990, 1170),
        plat("c", "C", 1210, 1690),
        plat("cs", "C", 1280, 1690, SHELF),
      ],
      slots: [
        slot("door1", "door", "A", 270),
        slot("door2", "door", "B", 1130),
        slot("door3", "door", "C", 1240),
        slot("door4", "door", "B", 400, { locked: true }),
        slot("lock4", "lock", "B", 400, { opens: "door4" }),
        slot("bridgeFrame", "frame", "B", 870, { desc: "跨過缺口的石橋" }),
        slot("lampFrame", "frame", "C", 1350, { desc: "照亮暗處的燈" }),
      ],
      items: {
        crow: plaque("鴉牌", "鴉", "B", "home:A"),
        deer: plaque("鹿牌", "鹿", "C", "home:Be"),
        moon: plaque("月牌", "月", "X", "door4", { fixed: true }),
        bridgePic: picture("石橋畫", "bridge", "窄窄的石橋", "home:B"),
        lampPic: picture("吊燈畫", "lamp", "亮著的銅吊燈", "home:B"),
        key: keyItem("home:C", { visible: s => holds(s, "lampFrame", id => id === "lampPic") }),
      },
      zones: { Be: "B" },
      spots: {
        A: { crow: 160 },
        B: { bridgePic: 520, lampPic: 640, deer: 750, crow: high(580), key: high(800) },
        Be: { deer: 1010 },
        C: { key: 1460, crow: 1570, deer: 1680, lampPic: high(1425), bridgePic: high(1655) },
      },
      bells: [
        resetBell("A", 40), resetBell("B", 460, SHELF), recallBell("B", 690),
        resetBell("C", 1315, SHELF), recallBell("C", 1545),
      ],
      goal: s => s.island === "X" && !!s.on.door4,
    }),
  };

  /* ───────── 狀態 ───────── */
  const roomOf = state => (state && Object.hasOwn(rooms, state.room) ? rooms[state.room] : null);
  const own = (table, key) => typeof key === "string" && Object.hasOwn(table, key);

  function start(id) {
    const key = String(id);
    if (!own(rooms, key)) return null;
    const data = rooms[key];
    const at = {};
    for (const [item, spec] of Object.entries(data.items)) at[item] = spec.start;
    return {
      v: VERSION, room: key, island: Object.keys(data.islands)[0], hold: null,
      at, on: {}, seen: { hung: {} },
    };
  }

  function solved(state) {
    const data = roomOf(state);
    return !!data && data.goal(state);
  }

  const itemAt = (state, place) => Object.keys(state.at).find(id => state.at[id] === place);
  const placeInfo = (data, item, place) => data.slotById[place] || data.places[place]?.[item];

  /* ───────── 平台圖 ───────── */
  function activePlatforms(data, state, island) {
    return data.platforms.filter(p => p.island === island && (!p.when || p.when(state)));
  }

  function linked(data, state, a, b) {
    if (Math.abs(a.y - b.y) > JUMP) return false;
    const gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
    if (gap > STEP_GAP) return false;
    const [left, right] = a.x0 <= b.x0 ? [a, b] : [b, a];
    return !data.walls.some(wall => wall.island === a.island && !wall.open(state) &&
      left.x0 < wall.x && right.x1 > wall.x && left.x1 <= wall.x && right.x0 >= wall.x);
  }

  /* 從本島落腳處沿平台走得到的所有平台，附上一步父節點供動畫走路。 */
  function walkable(data, state, island = state.island, from) {
    const list = activePlatforms(data, state, island);
    const arrive = data.islands[island].arrive;
    const first = from && list.includes(from) ? from : list.find(p => arrive >= p.x0 && arrive <= p.x1);
    const parent = new Map([[first, null]]);
    for (const current of parent.keys()) {
      for (const next of list) {
        if (!parent.has(next) && linked(data, state, current, next)) parent.set(next, current);
      }
    }
    return parent;
  }

  const stands = (platform, spot) =>
    spot.x >= platform.x0 && spot.x <= platform.x1 && platform.y === spot.y;

  function reaches(reach, spot) {
    for (const platform of reach.keys()) if (stands(platform, spot)) return true;
    return false;
  }

  /* ───────── 動作 ───────── */
  const action = (type, id) => ({ type, id });

  const POCKET = "pocket";
  const isKey = (data, item) => data.items[item].kind === "key";

  function pickable(data, state, item, reach) {
    const spec = data.items[item];
    const info = placeInfo(data, item, state.at[item]);
    if (!info || info.island !== state.island || !reaches(reach, info)) return false;
    if (spec.fixed || (spec.visible && !spec.visible(state))) return false;
    if (info.locked && !state.on[info.id]) return false;
    if (info.kind === "lock") return false;          // 插進鎖裡的鑰匙就扣住了
    return true;
  }

  function doorTarget(data, state, id) {
    const fixed = data.portals.find(p => p.id === id);
    if (fixed) return { x: fixed.x, y: fixed.y, island: fixed.island, to: fixed.to, open: !fixed.when || fixed.when(state) };
    const hole = data.slotById[id];
    if (!hole || (hole.kind !== "door" && !hole.doorTo)) return null;
    const item = itemAt(state, id);
    if (!item) return null;
    const spec = data.items[item];
    if (hole.kind === "door") {
      return { x: hole.x, y: hole.y, island: hole.island, to: spec.to, chipped: !!spec.chipped, open: !hole.locked || !!state.on[id] };
    }
    return spec.shows === "door" ? { x: hole.x, y: hole.y, island: hole.island, to: hole.doorTo, open: true } : null;
  }

  /* 收回鈴只找「這一輪掛過、現在留在別座島」的牌。 */
  function recallable(data, state) {
    return Object.keys(data.items).filter(item => {
      if (!state.seen.hung[item] || state.hold === item) return false;
      const info = placeInfo(data, item, state.at[item]);
      return !!info && info.island !== state.island;
    });
  }

  /* 手上的東西可以放到本島哪幾側的地上。 */
  function dropPlaces(data, state, reach) {
    return Object.keys(data.places).filter(place => {
      const spot = data.places[place][state.hold];
      return spot && spot.island === state.island && reaches(reach, spot);
    });
  }

  function moved(data, state) {
    const initial = start(state.room);
    return state.island !== initial.island || state.hold !== null ||
      Object.keys(data.items).some(item => state.at[item] !== initial.at[item] &&
        !(data.slotById[state.at[item]]?.kind === "lock"));
  }

  function actions(state) {
    const data = roomOf(state);
    if (!data || solved(state)) return [];
    const reach = walkable(data, state);
    const result = [];
    for (const item of Object.keys(data.items)) {
      // 鑰匙進口袋，手上有東西也撿得起來；其他東西要空手。
      if ((state.hold === null || isKey(data, item)) && own(state.at, item) && pickable(data, state, item, reach)) {
        result.push(action("pick", item));
      }
    }
    for (const item of Object.keys(data.items)) {
      if (!isKey(data, item) || state.at[item] !== POCKET) continue;
      for (const hole of data.slots) {
        if (hole.kind !== "lock" || hole.island !== state.island || !reaches(reach, hole)) continue;
        if (itemAt(state, hole.id) || state.on[hole.opens || hole.id]) continue;
        result.push(action("put", hole.id));
      }
    }
    if (state.hold !== null) {
      const kind = data.items[state.hold].kind;
      for (const hole of data.slots) {
        if (hole.island !== state.island || ACCEPTS[hole.kind] !== kind || !reaches(reach, hole)) continue;
        if (itemAt(state, hole.id) || (hole.locked && !state.on[hole.id]) || (hole.opens && state.on[hole.opens])) continue;
        result.push(action("put", hole.id));
      }
      for (const place of dropPlaces(data, state, reach)) result.push(action("drop", place));
    }
    for (const id of [...data.slots.map(s => s.id), ...data.portals.map(p => p.id)]) {
      const door = doorTarget(data, state, id);
      if (door && door.open && door.island === state.island && reaches(reach, door)) result.push(action("go", id));
    }
    for (const bell of data.bells) {
      if (bell.island !== state.island || !reaches(reach, bell)) continue;
      if (bell.kind === "reset" ? moved(data, state) : recallable(data, state).length > 0) {
        result.push(action("use", bell.id));
      }
    }
    return result;
  }

  const pocketKey = (data, state) => Object.keys(data.items).find(item => isKey(data, item) && state.at[item] === POCKET);

  const same = (a, b) => !!a && !!b && a.type === b.type && a.id === b.id;

  function apply(state, chosen) {
    if (!actions(state).some(item => same(item, chosen))) return state;
    const data = rooms[state.room];
    const next = {
      ...state, at: { ...state.at }, on: { ...state.on }, seen: { hung: { ...state.seen.hung } },
    };
    const { type, id } = chosen;
    if (type === "pick") {
      if (isKey(data, id)) next.at[id] = POCKET;
      else {
        next.hold = id;
        delete next.at[id];
      }
    } else if (type === "drop") {
      next.at[state.hold] = id;
      next.hold = null;
    } else if (type === "put") {
      const hole = data.slotById[id];
      if (hole.kind === "lock") {
        next.at[pocketKey(data, state)] = id;
        next.on[hole.opens || hole.id] = true;
      } else {
        next.at[state.hold] = id;
        next.hold = null;
        if (hole.kind === "door") next.seen.hung[state.hold] = true;
      }
    } else if (type === "go") {
      const door = doorTarget(data, state, id);
      if (!door.chipped) next.island = door.to;       // 缺角牌：原地彈回
    } else if (data.bells.find(b => b.id === id).kind === "recall") {
      const items = recallable(data, state);
      for (const item of items) next.at[item] = "home:" + state.island;
    } else {
      // 歸位：人與物回起點，永久扣住的機關與插在鎖裡的鑰匙保留。
      const initial = start(state.room);
      next.island = initial.island;
      next.hold = null;
      next.at = { ...initial.at };
      for (const [item, place] of Object.entries(state.at)) {
        if (data.slotById[place]?.kind === "lock") next.at[item] = place;
      }
      next.seen = { hung: {} };
    }
    return next;
  }

  /* ───────── 走路、時間與動畫 ───────── */
  function spawn(state) {
    const data = roomOf(state);
    const x = data.islands[state.island].arrive;
    const platform = data.platforms.find(p => p.island === state.island && x >= p.x0 && x <= p.x1);
    return { x, y: platform.y };
  }

  function targetOf(data, state, chosen) {
    const { type, id } = chosen;
    if (type === "pick") return placeInfo(data, id, state.at[id]);
    if (type === "drop") return data.places[id][state.hold];
    if (type === "put") return data.slotById[id];
    if (type === "go") return doorTarget(data, state, id);
    return data.bells.find(b => b.id === id);
  }

  /* 逐段路徑：walk 水平走、jump 換平台、act 操作、door 穿門。回傳總秒數與結束位置。 */
  function run(state, chosen, pos) {
    if (!actions(state).some(item => same(item, chosen))) return null;
    const data = rooms[state.room];
    const target = targetOf(data, state, chosen);
    const from = pos || spawn(state);
    const speed = state.hold === null ? RUN_SPEED : CARRY_SPEED;
    const standing = activePlatforms(data, state, state.island).find(p => stands(p, from));
    const reach = walkable(data, state, state.island, standing);
    const goal = [...reach.keys()].find(p => stands(p, target));
    const chain = [];
    for (let p = goal; p; p = reach.get(p)) chain.unshift(p);

    const segments = [];
    let at = { x: from.x, y: from.y };
    const move = (kind, to, sec) => {
      segments.push({ kind, from: at, to, sec });
      at = to;
    };
    const walkTo = x => {
      if (x !== at.x) move("walk", { x, y: at.y }, Math.abs(x - at.x) / speed);
    };
    for (let i = 1; i < chain.length; i++) {
      const low = Math.max(chain[i - 1].x0, chain[i].x0);
      const high = Math.min(chain[i - 1].x1, chain[i].x1);
      const edge = low <= high ? Math.min(high, Math.max(low, at.x)) : (at.x < chain[i].x0 ? chain[i - 1].x1 : chain[i - 1].x0);
      walkTo(edge);
      const landing = Math.min(chain[i].x1, Math.max(chain[i].x0, edge));
      move("jump", { x: landing, y: chain[i].y },
        Math.abs(landing - edge) / speed + (chain[i].level === chain[i - 1].level ? 0 : LEVEL_SEC));
    }
    walkTo(target.x);

    const here = { x: target.x, y: target.y };
    let outcome = chosen.type;
    if (chosen.type === "go") {
      if (target.chipped) {
        outcome = "bounce";
        move("door", here, DOOR_SEC);
      } else {
        const next = { ...state, island: target.to };
        move("door", spawn(next), DOOR_SEC);
      }
    } else {
      move("act", here, ACT_SEC);
    }
    return { outcome, segments, sec: segments.reduce((sum, s) => sum + s.sec, 0), pos: at };
  }

  function actionCostSec(state, chosen, pos) {
    const result = run(state, chosen, pos);
    return result && { sec: result.sec, pos: result.pos };
  }

  const stepCost = chosen => (chosen.type === "pick" ? 0 : 1);

  /* ───────── 存讀檔 ───────── */
  function save(state) {
    const { room: id, island, hold, at, on, seen } = state;
    return { v: VERSION, room: id, island, hold, at: { ...at }, on: { ...on }, seen: { hung: { ...seen.hung } } };
  }

  const plain = value => !!value && typeof value === "object" && !Array.isArray(value);

  function load(id, record) {
    const initial = start(id);
    if (!initial) return null;
    let raw = record;
    if (typeof raw === "string") {
      try { raw = JSON.parse(raw); } catch { return initial; }
    }
    const data = rooms[initial.room];
    if (!plain(raw) || raw.v !== VERSION || raw.room !== initial.room || !own(data.islands, raw.island) ||
        !(raw.hold === null || own(data.items, raw.hold) && data.items[raw.hold].kind !== "key") ||
        !plain(raw.at) || !plain(raw.on) || !plain(raw.seen) || !plain(raw.seen.hung)) {
      return initial;
    }
    const used = new Set();
    for (const [item, spec] of Object.entries(data.items)) {
      const place = own(raw.at, item) ? raw.at[item] : undefined;
      if (item === raw.hold) {
        if (place !== undefined) return initial;
        continue;
      }
      if (typeof place !== "string") return initial;
      if (spec.kind === "key" && place === POCKET) continue;
      if (own(data.places, place) && own(data.places[place], item)) continue;
      if (used.has(place) || !own(data.slotById, place) || ACCEPTS[data.slotById[place].kind] !== spec.kind) return initial;
      used.add(place);
    }
    if (Object.keys(raw.at).some(item => !own(data.items, item))) return initial;
    // 扣住的機關必須剛好對應插著鑰匙的鎖。
    const latched = data.slots.filter(s => s.kind === "lock" && used.has(s.id)).map(s => s.opens || s.id);
    const onKeys = Object.keys(raw.on);
    if (onKeys.length !== latched.length || latched.some(k => !own(raw.on, k) || raw.on[k] !== true)) return initial;
    if (Object.entries(raw.seen.hung).some(([item, value]) =>
      value !== true || !own(data.items, item) || data.items[item].kind !== "plaque")) return initial;
    // 沒開鎖時，鎖在門裡的牌不可能不在原位。
    for (const [item, spec] of Object.entries(data.items)) {
      const home = data.slotById[spec.start];
      if ((spec.fixed || (home?.locked && !raw.on[home.id])) && (raw.at[item] !== spec.start || raw.seen.hung[item])) return initial;
    }
    if (data.islands[raw.island].exit && !data.goal({ ...raw })) return initial;
    return save(raw);
  }

  /* ───────── 盤面圖 ───────── */
  const INK = "#e8e2d0";
  const COLORS = { "月": "#b9d2ff", "鴉": "#c9a6ff", "鹿": "#ffcf8a", "出": "#8ff0b0" };

  const esc = text => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const text = (x, y, value, size = 14, fill = INK, anchor = "middle") =>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${esc(value)}</text>`;
  const rect = (x, y, w, h, fill, extra = "") =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
  const line = (x0, y0, x1, y1, stroke, width = 3, extra = "") =>
    `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;
  const circle = (x, y, r, fill, extra = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;

  function art(shows, x, y) {
    const open = `<g transform="translate(${x} ${y})" fill="none" stroke="#f4ecd8" stroke-width="2.5">`;
    const shapes = {
      bridge: '<path d="M-24 10H24M-24 -6H24M-20 -6V10M-7 -6V10M7 -6V10M20 -6V10"/>',
      broken: '<path d="M-24 10H-6L-2 16M24 10H7L3 3M-24 -6H-8M8 -6H24M-20 -6V10M20 -6V10"/>',
      waterfall: '<path d="M-14 -18V14M-4 -18V10M6 -18V14M15 -18V9M-22 18Q-11 10 0 18T22 18" stroke="#7fd4ff"/>',
      ladder: '<path d="M-10 -20V20M10 -20V20M-10 -11H10M-10 0H10M-10 11H10"/>',
      door: '<path d="M-14 20V-6A14 14 0 0 1 14 -6V20M-20 20H20"/>',
      lamp: '<path d="M0 -20V-8M-13 4A13 12 0 0 1 13 4Z" /><circle cx="0" cy="9" r="5" fill="#ffe27a" stroke="none"/><path d="M-18 14L-12 10M18 14L12 10M0 17V22" stroke="#ffe27a"/>',
      brazier: '<path d="M-18 4H18L11 14H-11ZM-6 14L-12 22M6 14L12 22"/><path d="M-9 2Q-12 -10 -2 -18Q-2 -8 4 -10Q14 -4 8 2Z" stroke="#ff9a4d"/>',
    };
    return open + shapes[shows] + "</g>";
  }

  function emblem(mark, x, y, r = 13) {
    return circle(x, y, r, COLORS[mark], 'stroke="#2b2438" stroke-width="2"') + text(x, y + 5, mark, 14, "#1d1830");
  }

  function drawItem(data, state, item, x, y) {
    const spec = data.items[item];
    if (spec.kind === "plaque") {
      return rect(x - 19, y - 19, 38, 38, "#6b5637", 'rx="6"') + emblem(spec.mark, x, y) +
        (spec.chipped ? `<path d="M${x + 7} ${y - 19}H${x + 19}V${y - 7}Z" fill="#141022"/>` : "");
    }
    if (spec.kind === "picture") {
      return rect(x - 30, y - 26, 60, 52, "#3d5c6e", 'stroke="#d9b465" stroke-width="3"') + art(spec.shows, x, y);
    }
    if (spec.kind === "card") {
      return rect(x - 46, y - 15, 92, 30, "#efe3c2", 'rx="4"') + text(x, y + 5, spec.desc, 13, "#2b2438");
    }
    const hidden = spec.visible && !spec.visible(state);
    return `<g opacity="${hidden ? 0.28 : 1}">` + circle(x - 11, y, 9, "none", 'stroke="#ffe27a" stroke-width="4"') +
      line(x - 2, y, x + 20, y, "#ffe27a", 4) + line(x + 13, y, x + 13, y + 9, "#ffe27a", 4) + "</g>";
  }

  function panel(data, state, heading, route) {
    const out = [];
    out.push(rect(0, 0, data.width, HEIGHT, "#141022"));
    out.push(text(12, 26, `第 ${state.room} 房 ${data.name}｜${heading}`, 20, "#ffe9a8", "start"));
    if (route) {
      const perLine = Math.max(1, Math.floor((data.width - 40) / 190));
      route.forEach((step, i) => {
        out.push(text(16 + (i % perLine) * 190, 52 + Math.floor(i / perLine) * 20, `${i + 1} ${step}`, 14, "#a9f0c4", "start"));
      });
    }
    for (const [id, island] of Object.entries(data.islands)) {
      const top = id === "X" && state.room === "8" ? 230 : FLOOR;
      const color = COLORS[island.mark];
      if (!(id === "X" && state.room !== "8")) {
        const middle = (island.x0 + island.x1) / 2;
        const labelY = top === FLOOR ? 525 : 262;
        out.push(emblem(island.mark, middle - island.name.length * 8 - 14, labelY - 5, 11));
        out.push(text(middle + 8, labelY, island.name, 15, color));
      }
      if (island.exit) {
        const flag = island.x1 - 16;
        out.push(line(flag, top, flag, top - 62, "#8ff0b0"));
        out.push(`<path d="M${flag} ${top - 62}l-26 9 26 9z" fill="#8ff0b0"/>`);
        out.push(text(flag - 14, top - 70, "終點", 14, "#8ff0b0"));
      }
    }
    const order = Object.keys(data.islands).filter(id => !(id === "X" && state.room === "8"))
      .map(id => data.islands[id]);
    for (let i = 1; i < order.length; i++) {
      // 島與島之間的防飛鎖牆。
      const x = (order[i - 1].x1 + order[i].x0) / 2;
      out.push(line(x, 130, x, 535, "#5a5170", 8));
      for (let y = 150; y < 530; y += 60) out.push(circle(x, y, 5, "#9b8fc0"));
    }
    if (state.room === "8") {
      out.push(rect(32, 110, 276, 96, "none", 'stroke="#9b8fc0" stroke-width="3" stroke-dasharray="10 6"'));
      out.push(text(170, 130, "四面鎖牆：只能穿門進來", 13, "#9b8fc0"));
    }
    for (const p of data.platforms) {
      const on = !p.when || p.when(state);
      const made = p.when ? (on ? "#d9b465" : "none") : p.y < FLOOR ? "#6f648c" : "#8a7d6a";
      const dash = p.when && !on ? 'stroke="#d9b465" stroke-dasharray="6 5"' : "";
      const thick = p.y === FLOOR ? 22 : 10;
      if (p.id !== "step") out.push(rect(p.x0, p.y, p.x1 - p.x0, thick, made, dash));
      if (p.id === "bridge" && on) {
        out.push(line(p.x0, p.y - 22, p.x1, p.y - 22, "#d9b465", 4));
        out.push(line(p.x0 + 4, p.y - 22, p.x0 + 4, p.y, "#d9b465", 4) + line(p.x1 - 4, p.y - 22, p.x1 - 4, p.y, "#d9b465", 4));
      }
      if (p.id === "step") {
        const half = (p.x1 - p.x0) / 2;
        out.push(rect(p.x0, (p.y + FLOOR) / 2, half, (FLOOR - p.y) / 2, made, dash));
        out.push(rect(p.x0 + half, p.y, half, FLOOR - p.y, made, dash));
      }
    }
    for (const wall of data.walls) {
      const open = wall.open(state);
      const x = open ? wall.x - 40 : wall.x;
      out.push(`<g opacity="${open ? 0.55 : 1}">` + rect(x - 24, 390, 48, 80, "#7d7596", 'rx="14"') +
        circle(x, 376, 20, "#7d7596") + line(x - 14, 374, x + 14, 374, "#1d1830", 5) + "</g>");
      out.push(text(x, 342, open ? "守衛讓路了" : wall.name + "擋路", 14, open ? "#8ff0b0" : "#ff9d9d"));
    }
    for (const hole of data.slots) {
      const item = itemAt(state, hole.id);
      const x = hole.x;
      const y = hole.y;
      if (hole.kind === "door") {
        const spec = item && data.items[item];
        const locked = hole.locked && !state.on[hole.id];
        const glow = spec && !locked ? COLORS[spec.mark] : "#6c6486";
        out.push(`<path d="M${x - 34} ${y}V${y - 62}A34 34 0 0 1 ${x + 34} ${y - 62}V${y}" fill="#221b38" stroke="${glow}" stroke-width="7"/>`);
        if (spec) out.push(drawItem(data, state, item, x, y - 92));
        else out.push(rect(x - 19, y - 111, 38, 38, "none", 'stroke="#6c6486" stroke-dasharray="4 4"'));
        out.push(text(x, y - 40, locked ? "上鎖" : spec ? "通往" : "死門", 14, locked ? "#ff9d9d" : INK));
        if (spec && !locked) {
          const to = data.islands[spec.to];
          out.push(text(x, y - 20, to.exit && spec.to === "X" ? "出口台" : to.name, 14, COLORS[spec.mark]));
          // 門裡看得見對面的縮影。
          out.push(rect(x - 20, y - 16, 40, 8, COLORS[spec.mark], 'opacity="0.6"'));
        }
      } else if (hole.kind === "frame") {
        const frameY = y - 116;
        out.push(rect(x - 40, frameY - 34, 80, 68, "#1f2b3a", 'stroke="#d9b465" stroke-width="4"'));
        if (item) out.push(art(data.items[item].shows, x, frameY));
        else out.push(text(x, frameY + 5, "空框", 14, "#8d86a6"));
        out.push(rect(x - 52, frameY + 40, 104, 22, "#efe3c2", 'rx="3"'));
        out.push(text(x, frameY + 56, hole.desc, 12, "#2b2438"));
        if (hole.doorTo && item && data.items[item].shows === "door") {
          out.push(text(x, frameY - 42, "通往" + data.islands[hole.doorTo].name, 14, "#8ff0b0"));
        }
      } else if (hole.kind === "card") {
        out.push(rect(x - 44, 190, 88, 74, "#1f2b3a", 'stroke="#d9b465" stroke-width="4"'));
        out.push(art(hole.painting, x, 227));
        out.push(rect(x - 50, 278, 100, 34, "none", 'stroke="#efe3c2" stroke-dasharray="5 4"'));
        if (item) out.push(drawItem(data, state, item, x, 295));
        out.push(line(x, 312, x, y - 4, "#efe3c2", 1.5, 'stroke-dasharray="3 5"'));
        out.push(text(x, 180, "牌子插在畫下", 12, "#b9b0d0"));
      } else if (!hole.opens) {
        const open = !!state.on[hole.id];
        out.push(rect(x - 30, y - 92, 60, 92, open ? "#31584a" : "#4a3b52", 'stroke="#ffe27a" stroke-width="4"'));
        out.push(circle(x, y - 46, 9, "#1d1830") + rect(x - 3, y - 46, 6, 20, "#1d1830"));
        out.push(text(x, y - 100, open ? "出口開了" : "出口上鎖", 14, "#ffe27a"));
      } else if (!state.on[hole.opens]) {
        out.push(circle(x, y - 66, 9, "#ffe27a") + rect(x - 3, y - 66, 6, 18, "#ffe27a"));
      }
    }
    for (const portal of data.portals) {
      const open = !portal.when || portal.when(state);
      const { x, y } = portal;
      const to = data.islands[portal.to];
      out.push(`<path d="M${x - 28} ${y}V${y - 58}A28 28 0 0 1 ${x + 28} ${y - 58}V${y}" fill="#221b38" stroke="${open ? "#8ff0b0" : "#6c6486"}" stroke-width="6"/>`);
      out.push(text(x, y - 52, portal.id === "exit" ? "出口" : "固定牌", 13));
      out.push(text(x, y - 32, portal.id === "exit" ? (open ? "可通行" : "未開") : "回" + to.name, 13, COLORS[to.mark]));
    }
    for (const bell of data.bells) {
      const color = bell.kind === "reset" ? "#d7d2e6" : "#ffb45c";
      const { x, y } = bell;
      out.push(`<path d="M${x - 13} ${y - 6}Q${x - 11} ${y - 34} ${x} ${y - 34}Q${x + 11} ${y - 34} ${x + 13} ${y - 6}Z" fill="${color}"/>`);
      out.push(circle(x, y - 4, 4, color));
      out.push(text(x, y - 40, bell.kind === "reset" ? "歸位鈴" : "收回鈴", 12, color));
    }
    for (const [item, place] of Object.entries(state.at)) {
      const spot = data.places[place]?.[item];
      if (!spot) continue;
      out.push(drawItem(data, state, item, spot.x, spot.y - 28));
      if (data.items[item].kind !== "card") {
        out.push(text(spot.x, spot.y + 17, data.items[item].name, 12, spot.y === FLOOR ? "#141022" : INK));
      }
    }
    // 玩家：圓頭人形，抱著東西時舉在頭上。挑落腳處附近不壓到任何目標的位置。
    const here = data.islands[state.island];
    const me = standingX(data, state);
    const top = data.platforms.find(p => p.island === state.island && here.arrive >= p.x0 && here.arrive <= p.x1).y;
    out.push(`<g stroke="#7dff9b" stroke-width="4" fill="none">` + circle(me, top - 48, 9, "#7dff9b") +
      `<path d="M${me} ${top - 40}V${top - 18}M${me} ${top - 18}l-8 18M${me} ${top - 18}l8 18M${me - 12} ${top - 30}H${me + 12}"/></g>`);
    out.push(text(me, top - 62, state.hold ? "抱著" + data.items[state.hold].name : "玩家", 12, "#7dff9b"));
    return out.join("");
  }

  function standingX(data, state) {
    const island = data.islands[state.island];
    const busy = [...data.slots, ...data.portals, ...data.bells]
      .filter(spot => spot.island === state.island && spot.y === FLOOR).map(spot => spot.x);
    for (const [item, place] of Object.entries(state.at)) {
      const spot = data.places[place]?.[item];
      if (spot && spot.island === state.island && spot.y === FLOOR) busy.push(spot.x);
    }
    for (let offset = 0; offset < 400; offset += 5) {
      for (const x of [island.arrive + offset, island.arrive - offset]) {
        if (x >= island.x0 + 20 && x <= island.x1 - 20 && busy.every(other => Math.abs(other - x) >= 55)) return x;
      }
    }
    return island.arrive;
  }

  const PLACE_WORDS = {
    door1: "門一", door2: "門二", door3: "門三", door4: "第四座門", lock4: "門鎖", gate: "出口鎖",
    frame: "畫框", bridgeFrame: "缺口畫框", lampFrame: "暗處畫框", card1: "第一幅下", card2: "第二幅下",
    wallL: "下牆框", wallU: "上牆框", stairs: "石階框", exit: "出口門", backB: "回程門", backC: "回程門",
  };
  const STEP_WORDS = { pick: "抱起", put: "放上", go: "穿過" };

  function stepWord(data, state, { type, id }) {
    if (type === "use") return data.bells.find(b => b.id === id).kind === "reset" ? "敲歸位鈴" : "敲收回鈴";
    if (type === "drop") return "放地上";
    if (type === "pick" && isKey(data, id)) return "撿起鑰匙";
    return STEP_WORDS[type] + (type === "pick" ? data.items[id].name : PLACE_WORDS[id]);
  }

  /* 穿門路線：島 →（第幾步、哪座門）→ 島。 */
  function hopStrip(data, state, hops) {
    let x = state.room === "8" ? 350 : 16;
    const y = 114;
    const out = [text(x, y + 5, "穿門路線", 14, "#ffe9a8", "start")];
    x += 84;
    const node = id => {
      const island = data.islands[id];
      out.push(emblem(island.mark, x, y, 11));
      out.push(text(x + 16, y + 5, island.name, 13, COLORS[island.mark], "start"));
      x += 22 + island.name.length * 13;
    };
    node(hops[0].from);
    for (const hop of hops) {
      out.push(line(x, y, x + 76, y, "#8ff0b0", 2) + `<path d="M${x + 84} ${y}l-11 -6v12z" fill="#8ff0b0"/>`);
      out.push(text(x + 40, y - 8, `${hop.step} ${PLACE_WORDS[hop.door]}`, 12, "#8ff0b0"));
      x += 102;
      node(hop.to);
    }
    return out.join("");
  }

  /* 只給 state 畫一格；再給一串解法動作就上下並排：進房時、解開時（附步驟與穿門路線）。 */
  function toSvg(state, solution) {
    const data = roomOf(state);
    let body = panel(data, state, "進房時");
    let height = HEIGHT;
    if (solution) {
      let done = state;
      const words = [];
      const hops = [];
      for (const chosen of solution) {
        words.push(stepWord(data, done, chosen));
        const next = apply(done, chosen);
        if (chosen.type === "go") hops.push({ step: words.length, door: chosen.id, from: done.island, to: next.island });
        done = next;
      }
      height = HEIGHT * 2 + 12;
      body += `<g transform="translate(0 ${HEIGHT + 12})">${panel(data, done, "解開時", words)}` +
        (hops.length ? hopStrip(data, done, hops) : "") + "</g>";
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${data.width}" height="${height}" viewBox="0 0 ${data.width} ${height}" font-family="'PingFang TC','Noto Sans TC',sans-serif">` +
      rect(0, 0, data.width, height, "#000") + body + "</svg>";
  }

  return {
    VERSION, rooms, start, actions, apply, run, solved, save, load,
    actionCostSec, stepCost, toSvg, walkable, doorTarget, spawn,
  };
})();

if (typeof module === "object" && module.exports) module.exports = PuzzleFrames;
