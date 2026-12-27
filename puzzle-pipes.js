"use strict";

/* 信使大廳。盤面座標從左上 (0, 0) 開始，管口用 n/e/s/w 表示。
   機關操作和站位移動由 apply 接收。run 讀取最近一趟的動畫資料，
   每格最多 160 ms，包含終點停留。動畫資料不進存檔。 */
const PuzzlePipes = (() => {
  const directions = "nesw";
  const offsets = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const cellMs = 160;
  const fixed = ports => ({ ports });
  const wheel = (ports, position, extra) => ({ ports, position, turns: true, ...extra });
  const source = (port, position) => ({ port, position, source: true });
  const sink = port => ({ port });
  const windowPipe = (ports, mark) => ({ ports, hidden: true, window: mark });
  const trip = (from, to, action) => ({ from, to, action, ball: action === "send" ? "green" : "gold" });

  function room(name, tier, rows, pieces, trips, extra = {}) {
    const tiles = {};
    const board = rows.map((row, y) => row.split(" ").map((id, x) => {
      if (id === ".") return null;
      const piece = Object.hasOwn(pieces, id) ? pieces[id] : fixed(id);
      const tile = { id, x, y, ...piece };
      if (Object.hasOwn(pieces, id)) tiles[id] = tile;
      return tile;
    }));
    return {
      name, tier, board, tiles, trips,
      wheels: Object.keys(pieces).filter(id => pieces[id].turns),
      positions: { floor: { reset: [0, 0] } },
      ...extra,
    };
  }

  const rooms = {
    2: room("直管間", "learn", [
      ". G A",
      ". . B C",
    ], {
      G: source("e", "floor"), A: wheel("es", "floor"),
      B: wheel("nw", "floor"), C: sink("w"),
    }, [trip("G", "C", "send")]),
    3: room("鈴室", "learn", [
      "G ew C",
      ". I .",
      ". A L",
    ], {
      G: source("e", "floor"), C: sink("w"), I: sink("s"),
      A: wheel("nw", "floor"), L: source("w", "floor"),
    }, [trip("G", "C", "send"), trip("L", "I", "ring")]),
    4: room("借道", "hard", [
      ". G",
      "I A sw",
      ". ne B sw",
      ". . ne D sw",
      ". . . ne E C",
      ". . . . L",
    ], {
      G: source("s", "floor"), I: sink("e"), C: sink("w"), L: source("n", "floor"),
      A: wheel("es", "floor"), B: wheel("nw", "floor"),
      D: wheel("sw", "floor"), E: wheel("es", "floor"),
    }, [trip("G", "C", "send"), trip("L", "I", "ring")]),
    5: room("暗管", "hard", [
      ". G",
      ". A W1",
      ". . B W2",
      ". . . D W3",
      ". . . . E C",
      ". . . . . .",
      "I F L",
    ], {
      G: source("s", "floor"), C: sink("w"), I: sink("e"), L: source("w", "floor"),
      A: wheel("es", "floor"), W1: windowPipe("sw", "W1"),
      B: wheel("nw", "floor", { hidden: true, mark: "W1", handle: [0, 1] }), W2: windowPipe("sw", "W2"),
      D: wheel("sw", "floor", { hidden: true, mark: "W2", handle: [0, 2] }), W3: windowPipe("sw", "W3"),
      E: wheel("es", "floor", { hidden: true, mark: "W3", handle: [1, 2] }), F: wheel("ns", "floor"),
    }, [trip("G", "C", "send"), trip("L", "I", "ring")]),
    7: room("水車升降台", "mixed", [
      ". G",
      ". A sw",
      ". . B sw",
      ". . . D sw L F H",
      ". . . . E W J I",
      ". . . . . C",
    ], {
      G: source("s", "floor"), C: sink("n"), I: sink("n"), L: source("s", "upper"),
      A: wheel("es", "floor"), B: wheel("nw", "floor"),
      D: wheel("sw", "floor"), E: wheel("es", "floor"),
      W: { lanes: ["sw", "ne"], waterwheel: true },
      J: wheel("ne", "upper"), F: wheel("ne", "upper"), H: wheel("es", "upper"),
    }, [trip("G", "C", "send"), trip("L", "I", "ring")], {
      positions: {
        floor: { reset: [0, 0], lift: [4, 5] },
        upper: { lift: [5, 2] },
      },
      initialLift: "floor",
    }),
    8: room("總收發間", "mixed", [
      ". G",
      ". M",
      "I A sw",
      ". ne B sw",
      ". . ne D Q CA",
      ". . LA R K",
      ". . . LB CB",
    ], {
      G: source("s", "floor"), M: { ports: "ns", missing: true, mark: "羽紋" }, I: sink("e"),
      A: wheel("es", "floor"), B: wheel("nw", "floor"), D: wheel("es", "floor"),
      Q: { lanes: ["we"], openLanes: ["ws"] },
      K: { ports: "ns", gate: true },
      CA: sink("w"), CB: sink("n"),
      LA: source("e", "floor"), LB: source("n", "annex"),
      R: { ports: "wn", openLanes: ["sn"] },
    }, [
      trip("G", "CA", "send"), trip("LA", "I", "ring"),
      trip("G", "CB", "send"), trip("LB", "I", "ring"),
    ], {
      positions: { floor: { reset: [0, 0] }, nest: { recover: [0, 0] }, annex: { reset: [5, 5] } },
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
    if (data.positions[position].reset && (state.turns.some(turn => turn !== 0) || state.lastRun)) {
      result.push("reset");
    }
    if (data.initialLift) {
      if (position === "floor" && state.step === 1) result.push("send");
      if (state.lift === "upper") result.push(position === "floor" ? "walk:upper" : "walk:floor");
      if (state.lift !== position) result.push("call");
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
        durationMs: path.length * cellMs,
        stop: { status, ...detail },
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
      if (!next || (next.gate && !open) || (next.missing && !state.installed)) return drop();

      if (next.port) {
        if (next.source || next.port !== enter) return drop();
        path.push({ x, y, enter, exit: null });
        return finish(next.id === leg.to ? "arrived" : "wrong-end", { at: next.id });
      }

      const lanes = open && next.openLanes ? next.openLanes : next.lanes;
      const ports = lanes ? lanes.find(pair => pair.includes(enter))
        : rotated(next.ports, next.turns ? state.turns[data.wheels.indexOf(next.id)] : 0);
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
      const index = data.wheels.indexOf(action.slice(5));
      const turns = state.turns.slice();
      turns[index] = (turns[index] + 1) % 4;
      return { ...state, turns };
    }
    if (action === "recover") return { ...state, hasPipe: true };
    if (action === "install") return { ...state, installed: true };
    if (action === "call") return { ...state, lift: state.position };
    if (action === "reset") {
      const { lastRun, ...rest } = state;
      return { ...rest, turns: data.wheels.map(() => 0) };
    }

    const current = data.trips[state.step];
    // 樓下可以再寄一球驅動水車，櫃台已收件時繼續等搖鈴。
    const leg = action === current.action ? current : data.trips[0];
    const lastRun = trace(data, state, leg);
    const step = state.step + Number(leg === current && lastRun.stop.status === "arrived");
    const result = { ...state, step, lastRun };
    if (lastRun.effects.length) result.lift = lastRun.effects.at(-1).lift;
    return result;
  }

  const run = state => state?.lastRun ?? null;

  function save(state) {
    const { room, position, turns, step, lift, installed, hasPipe } = state;
    return {
      v: 1, room, position, turns: turns.slice(), step,
      ...(lift !== undefined && { lift }),
      ...(installed !== undefined && { installed, hasPipe }),
    };
  }

  function load(id, record, flags) {
    const initial = start(id, flags);
    if (!initial) return null;
    const data = rooms[id];
    if (record?.v !== 1 || record.room !== initial.room ||
        !Object.hasOwn(data.positions, record.position) ||
        !Number.isInteger(record.step) || record.step < 0 || record.step > data.trips.length ||
        !Array.isArray(record.turns) || record.turns.length !== initial.turns.length ||
        !Array.from(record.turns).every(turn => Number.isInteger(turn) && turn >= 0 && turn < 4)) {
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

  return { rooms, start, actions, apply, run, solved, save, load, trace };
})();

if (typeof module === "object" && module.exports) module.exports = PuzzlePipes;
