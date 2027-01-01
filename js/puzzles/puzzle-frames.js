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
  /* 示意圖：puzzle-frames-draw.js */
  const { toSvg } = (typeof module === "object" && module.exports ? require("./puzzle-frames-draw.js") : globalThis.PuzzleFramesDraw)({ HEIGHT, FLOOR, itemAt, isKey, roomOf, apply });

  return {
    VERSION, rooms, start, actions, apply, run, solved, save, load,
    actionCostSec, stepCost, toSvg, walkable, doorTarget, spawn,
  };
})();

if (typeof module === "object" && module.exports) module.exports = PuzzleFrames;
