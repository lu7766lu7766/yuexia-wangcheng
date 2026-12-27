"use strict";

/* 信使大廳。盤面座標從左上 (0, 0) 開始，管口用 n/e/s/w 表示。
   機關操作和站位移動由 apply 接收。run 讀取最近一趟的動畫資料，
   每格 160 ms，短路徑在終點停留到滿 1 秒。動畫資料不進存檔。 */
const PuzzlePipes = (() => {
  const directions = "nesw";
  const offsets = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const cellMs = 160;
  const fixed = ports => ({ ports });
  const wheel = (ports, position, px, extra) => ({ ports, position, px, turns: true, ...extra });
  const source = (port, position, px) => ({ port, position, px, source: true });
  const sink = port => ({ port });
  const windowPipe = (ports, mark) => ({ ports, hidden: true, window: mark });
  const trip = (from, to, action) => ({ from, to, action, ball: action === "send" ? "green" : "gold" });

  function room(name, tier, width, rows, pieces, trips, layout, extra = {}) {
    const tiles = {};
    const view = layout.map(row => row.split(" ").map(cell => cell.split(",").map(Number)));
    const board = rows.map((row, y) => row.split(" ").map((id, x) => {
      if (id === ".") return null;
      const piece = Object.hasOwn(pieces, id) ? pieces[id] : fixed(id);
      const [displayX, displayY] = view[y][x];
      const tile = { id, x, y, displayX, displayY, ...piece };
      if (Object.hasOwn(pieces, id)) tiles[id] = tile;
      return tile;
    }));
    return {
      name, tier, width, height: 540, board, tiles, trips,
      wheelDiameter: 64,
      wheels: Object.keys(pieces).filter(id => pieces[id].turns),
      positions: { floor: { enter: 80, y: 460, level: 0, reset: 100 } },
      ...extra,
    };
  }

  const rooms = {
    2: room("直管間", "learn", 960, [
      ". G A",
      ". . B C",
    ], {
      G: source("e", "floor", 220), A: wheel("es", "floor", 420),
      B: wheel("nw", "floor", 620), C: sink("w"),
    }, [trip("G", "C", "send")], [
      ". 220,125 420,125",
      ". . 620,285 815,285",
    ]),
    3: room("鈴室", "learn", 960, [
      "G ew C",
      ". I .",
      ". A L",
    ], {
      G: source("e", "floor", 220), C: sink("w"), I: sink("s"),
      A: wheel("nw", "floor", 500), L: source("w", "floor", 740),
    }, [trip("G", "C", "send"), trip("L", "I", "ring")], [
      "220,105 450,105 740,105",
      ". 500,200 .",
      ". 500,294 740,294",
    ]),
    4: room("借道", "hard", 1120, [
      ". G",
      "I A sw",
      ". ne B sw",
      ". . ne D C",
      ". . . L",
    ], {
      G: source("s", "floor", 220), I: sink("e"), C: sink("w"), L: source("n", "floor", 830),
      A: wheel("sw", "floor", 350, { stops: ["sw", "ne"] }),
      B: wheel("sw", "floor", 530, { stops: ["sw", "ne"] }),
      D: wheel("ne", "floor", 710, { stops: ["ne", "sw"] }),
    }, [trip("G", "C", "send"), trip("L", "I", "ring")], [
      ". 220,90",
      "145,160 350,160 530,105",
      ". 350,245 530,210 710,155",
      ". . 530,315 710,240 830,240",
      ". . . 830,330",
    ]),
    5: room("暗管", "hard", 1100, [
      ". G",
      ". A W1",
      ". . B W2",
      ". . . D W3",
      ". . . . E C",
      ". . . . . .",
      "I ew L",
    ], {
      G: source("s", "floor", 230), C: sink("w"), I: sink("e"), L: source("w", "floor", 950),
      A: wheel("sw", "floor", 350), W1: windowPipe("sw", "W1"),
      B: wheel("nw", "floor", 470, { hidden: true, mark: "W1" }), W2: windowPipe("sw", "W2"),
      D: wheel("sw", "floor", 590, { hidden: true, mark: "W2" }), W3: windowPipe("sw", "W3"),
      E: wheel("nw", "floor", 710, { hidden: true, mark: "W3" }),
    }, [trip("G", "C", "send"), trip("L", "I", "ring")], [
      ". 230,90",
      ". 350,155 470,125",
      ". . 470,195 590,165",
      ". . . 590,235 710,205",
      ". . . . 710,275 950,255",
      ". . . . . .",
      "145,330 530,330 950,330",
    ]),
    7: room("水車升降台", "mixed", 1500, [
      ". G",
      ". A sw",
      ". . B sw",
      ". . . D sw L F sw",
      ". . . . E W J I",
      ". . . . . C",
    ], {
      G: source("s", "floor", 140), C: sink("n"), I: sink("n"), L: source("s", "upper", 1040),
      A: wheel("sw", "floor", 290, { stops: ["sw", "ne"] }), B: wheel("nw", "floor", 440),
      D: wheel("sw", "floor", 590), E: wheel("es", "floor", 740),
      W: { lanes: ["sw", "ne"], waterwheel: true },
      J: wheel("sw", "upper", 1200), F: wheel("ne", "upper", 1350),
    }, [trip("G", "C", "send"), trip("L", "I", "ring")], [
      ". 140,90",
      ". 290,150 440,115",
      ". . 440,185 590,150",
      ". . . 590,220 740,185 1040,125 1350,180 1450,180",
      ". . . . 740,255 905,255 1200,255 1450,295",
      ". . . . . 1040,325",
    ], {
      positions: {
        floor: { enter: 80, y: 460, level: 0, reset: 920 },
        upper: { enter: 920, y: 345, level: 1, lift: 920 },
      },
      passages: { floor: { upper: 920 }, upper: { floor: 920 } },
      initialLift: "floor",
    }),
    8: room("總收發間", "mixed", 1500, [
      ". G",
      ". M",
      "I A sw",
      ". ne B sw",
      ". . ns D Q CA",
      ". . ne R K LA",
      ". . . LB CB",
    ], {
      G: source("s", "floor", 220), M: { ports: "ns", missing: true, mark: "羽紋", px: 330 }, I: sink("e"),
      A: wheel("sw", "floor", 450, { stops: ["sw", "ne"] }),
      B: wheel("sw", "floor", 650, { stops: ["sw", "ne"] }),
      D: wheel("nw", "floor", 850),
      Q: { lanes: ["we"], openLanes: ["ws"] },
      K: { lanes: ["ew"], gate: "ns" },
      CA: sink("w"), CB: sink("n"),
      LA: source("w", "floor", 1050), LB: source("n", "annex", 1400),
      R: { ports: "ew", openLanes: ["sw"] },
    }, [
      trip("G", "CA", "send"), trip("LA", "I", "ring"),
      trip("G", "CB", "send"), trip("LB", "I", "ring"),
    ], [
      ". 220,90",
      ". 330,130",
      "145,180 450,180 650,115",
      ". 450,270 650,195 850,135",
      ". . 650,255 850,195 955,195 1050,195",
      ". . 650,315 780,255 955,255 1050,255",
      ". . . 1370,330 1440,330",
    ], {
      positions: {
        floor: { enter: 80, y: 460, level: 0, reset: 100 },
        nest: { enter: 40, y: 460, level: 0, recover: 160 },
        annex: { enter: 1190, y: 460, level: 0, reset: 1260 },
      },
      passages: { floor: { annex: 1190, nest: 65 }, nest: { floor: 40 }, annex: { floor: 1190 } },
      missing: { tile: "M", position: "floor" },
    }),
  };

  function start(id, flags = {}) {
    if (!Object.hasOwn(rooms, id)) return null;
    const data = rooms[id];
    return {
      room: Number(id), position: "floor", turns: data.wheels.map(() => 0), step: 0,
      ...(data.initialLift && { lift: data.initialLift }),
      ...(data.missing && { hasPipe: flags?.hasPipe === true, installed: false }),
    };
  }

  function solved(state) {
    const data = rooms[state?.room];
    return !!data && state.step === data.trips.length;
  }

  function gateOpen(state) {
    return state.room === 8 && state.step >= 2;
  }

  function actions(state) {
    const data = rooms[state?.room];
    if (!data || solved(state)) return [];
    const { position } = state;
    const result = data.wheels.filter(id => data.tiles[id].position === position).map(id => "turn:" + id);
    const next = data.trips[state.step];
    if (data.tiles[next.from].position === position) {
      result.push(next.action);
    }
    if (data.positions[position].reset !== undefined &&
        (state.lastRun || (data.initialLift && state.lift !== position))) {
      result.push("reset");
    }
    if (data.initialLift) {
      if (position === "floor" && state.step === 1) result.push("send");
      if (state.lift === "upper") result.push(position === "floor" ? "walk:upper" : "walk:floor");
      if (position === "upper" && state.lift !== position) result.push("call");
    }
    if (data.missing) {
      if (position === "floor") {
        if (!state.hasPipe) result.push("walk:nest");
        if (state.hasPipe && !state.installed && position === data.missing.position) result.push("install");
        if (gateOpen(state)) result.push("walk:annex");
      } else {
        result.push("walk:floor");
        if (position === "nest" && !state.hasPipe) result.push("recover");
      }
    }
    return result;
  }

  function sendingLeg(data, state, action) {
    const current = data.trips[state.step];
    // 樓下可再寄一球驅動水車，櫃台已收件時繼續等搖鈴。
    return current.action === action ? current : data.trips[0];
  }

  /* 走位座標用畫面像素，與動畫用的管格座標分開。 */
  function location(state, action) {
    const data = rooms[state.room];
    const { position } = state;
    const spot = data.positions[position];
    let x;
    if (action.startsWith("walk:")) {
      x = data.passages[position][action.slice(5)];
    } else if (action.startsWith("turn:")) {
      x = data.tiles[action.slice(5)].px;
    } else if (action === "send" || action === "ring") {
      x = data.tiles[sendingLeg(data, state, action).from].px;
    } else if (action === "install") {
      x = data.tiles[data.missing.tile].px;
    } else {
      x = spot[action === "call" ? "lift" : action];
    }
    return { x, y: spot.y, level: spot.level };
  }

  function rotated(ports, turns) {
    return [...ports].map(port => directions[(directions.indexOf(port) + turns) % 4]).join("");
  }

  /* 用同一格的入管口判斷重複，交叉管可以由另一條管再走一次。 */
  function trace(data, state, leg) {
    const origin = data.tiles[leg.from];
    const path = [{ x: origin.x, y: origin.y, enter: null, exit: origin.port }];
    const windows = [];
    const seen = new Set();
    const effects = [];
    const open = gateOpen(state);
    let tile = origin;
    let exit = origin.port;

    function finish(status, detail) {
      return {
        ball: leg.ball, from: leg.from, to: leg.to, path, windows, effects,
        durationMs: Math.max(1000, path.length * cellMs),
        stop: { status, ...detail },
        ...(state.lift && { lift: effects.at(-1)?.lift ?? state.lift }),
      };
    }

    while (true) {
      const [dx, dy] = offsets[directions.indexOf(exit)];
      const x = tile.x + dx;
      const y = tile.y + dy;
      const enter = directions[(directions.indexOf(exit) + 2) % 4];
      const next = data.board[y]?.[x];
      function drop() {
        if (tile.hidden) return finish("drop", { lastWindow: windows.at(-1) ?? null });
        return finish("drop", { port: { x: tile.x, y: tile.y, side: exit } });
      }
      if (!next || (next.missing && !state.installed)) return drop();

      if (next.port) {
        if (next.source || next.port !== enter) return drop();
        path.push({ x, y, enter, exit: null });
        return finish(next.id === leg.to ? "arrived" : "wrong-end", { at: next.id });
      }

      const lanes = open && next.gate ? [...next.lanes, next.gate]
        : open && next.openLanes ? next.openLanes : next.lanes;
      const angle = next.turns ? state.turns[data.wheels.indexOf(next.id)] : 0;
      const ports = lanes ? lanes.find(pair => pair.includes(enter))
        : next.stops ? next.stops[angle] : rotated(next.ports, angle);
      if (!ports?.includes(enter)) return drop();

      const key = x + "," + y + "," + enter;
      if (seen.has(key)) return finish("loop", { at: { x, y, side: enter } });
      seen.add(key);

      exit = ports.replace(enter, "");
      tile = next;
      const frame = { x, y, enter, exit };
      if (tile.hidden) frame.hidden = true;
      if (tile.window) {
        frame.window = tile.window;
        windows.push(tile.window);
      }
      if (tile.waterwheel) {
        effects.push({ at: path.length, lift: leg.ball === "green" ? "upper" : "floor" });
      }
      path.push(frame);
    }
  }

  function apply(state, action) {
    if (!actions(state).includes(action)) return state;
    const data = rooms[state.room];
    if (action.startsWith("walk:")) return { ...state, position: action.slice(5) };
    if (action.startsWith("turn:")) {
      const id = action.slice(5);
      const index = data.wheels.indexOf(id);
      const turns = state.turns.slice();
      turns[index] = (turns[index] + 1) % (data.tiles[id].stops?.length ?? 4);
      return { ...state, turns };
    }
    if (action === "recover") return { ...state, hasPipe: true };
    if (action === "install") return { ...state, installed: true };
    if (action === "call") return { ...state, lift: state.position };
    if (action === "reset") {
      const { lastRun, ...rest } = state;
      if (data.initialLift) return { ...rest, lift: state.position };
      return rest;
    }

    const leg = sendingLeg(data, state, action);
    const lastRun = trace(data, state, leg);
    const step = state.step + Number(action === data.trips[state.step].action && lastRun.stop.status === "arrived");
    const result = { ...state, step, lastRun };
    if (lastRun.lift) result.lift = lastRun.lift;
    return result;
  }

  function run(state) {
    const last = state?.lastRun;
    if (!last) return null;
    return state.lift && state.lift !== last.lift ? { ...last, lift: state.lift } : last;
  }

  function save(state) {
    const { room, position, turns, step, lift, installed, hasPipe } = state;
    return {
      v: 2, room, position, turns: turns.slice(), step,
      ...(lift !== undefined && { lift }),
      ...(installed !== undefined && { installed, hasPipe }),
    };
  }

  function load(id, record, flags) {
    const initial = start(id, flags);
    if (!initial) return null;
    const data = rooms[id];
    if (record?.v !== 2 || record.room !== initial.room ||
        !Object.hasOwn(data.positions, record.position) ||
        !Number.isInteger(record.step) || record.step < 0 || record.step > data.trips.length ||
        !Array.isArray(record.turns) || record.turns.length !== initial.turns.length ||
        !Array.from(record.turns).every((turn, index) => Number.isInteger(turn) && turn >= 0 &&
          turn < (data.tiles[data.wheels[index]].stops?.length ?? 4))) {
      return initial;
    }
    const { position, step } = record;
    const state = { ...initial, position, step, turns: record.turns.slice() };
    if (data.initialLift) {
      if (!["floor", "upper"].includes(record.lift) ||
          (step === 0 && (record.lift !== "floor" || position !== "floor")) ||
          (step === 2 && (record.lift !== "floor" || position !== "upper"))) return initial;
      state.lift = record.lift;
    }
    if (data.missing) {
      if (typeof record.installed !== "boolean" || typeof record.hasPipe !== "boolean" ||
          (record.installed && (!record.hasPipe || position === "nest")) ||
          (step > 0 && !record.installed) || (position === "annex" && step < 2) ||
          (step === 4 && position !== "annex")) return initial;
      state.hasPipe = initial.hasPipe || record.hasPipe;
      state.installed = record.installed;
    }
    if (solved(state) && trace(data, state, data.trips[step - 1]).stop.status !== "arrived") {
      return initial;
    }
    return state;
  }

  return { rooms, start, actions, apply, run, solved, save, load, trace, location };
})();

if (typeof module === "object" && module.exports) module.exports = PuzzlePipes;
