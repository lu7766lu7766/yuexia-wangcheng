"use strict";

/* 分揀室。帶路、站位和盤面圖共用像素座標。存檔只寫停穩後的狀態。 */
const PuzzleBelts = (() => {
  const HEIGHT = 540;
  const GROUND = 470;
  const MAX_TRIP_MS = 2500;
  const seals = {
    green: { name: "綠", color: "#6ce0a4", symbol: "✓" },
    blue: { name: "藍", color: "#80c9ff", symbol: "➜" },
    yellow: { name: "黃", color: "#f6cd70", symbol: "⌕" },
    red: { name: "紅", color: "#ff9292", symbol: "⚙" },
  };
  const shapes = { round: "●", triangle: "▲", square: "■" };
  const point = (x, y, kind = "bend", detail) => ({ x, y, kind, ...detail });
  const station = (x, y, name, seal, release) => point(x, y, "station", { name, seal, release });
  const fork = (x, y, first, second, initial = 0) => point(x, y, "fork", { exits: [first, second], initial });

  function board(name, tier, width, queue, nodes, options = {}) {
    const platforms = [{ floor: "floor", x1: 0, x2: width, y: GROUND }];
    const controls = {};
    const edges = [];
    const settings = {};
    const control = (action, type, node, x, floor = "floor") => {
      const platform = platforms.find(p => p.floor === floor);
      controls[action] = { action, type, node, x, y: platform.y - 26, floor };
    };
    const edge = (from, to, detail) => edges.push({ from, to, ...detail });
    if (options.parts) {
      const { x, stair } = options.parts;
      platforms.push({ floor: "upper", x1: stair - 24, x2: x + 68, y: 355 });
      nodes.hatch = point(x, 310, "hatch", { name: "隔牆口" });
      control("sendParts", "parts", "hatch", x, "upper");
      settings.machine = false;
    }
    for (const [id, node] of Object.entries(nodes)) {
      if (node.exits) {
        const action = `flip:${id}`;
        settings[action] = node.initial;
        node.exits.forEach((to, index) => edge(id, to, { action, index }));
        control(action, "fork", id, node.x);
      }
      if (node.next) edge(id, node.next, node.track);
      if (node.release !== undefined) control(`release:${id}`, "release", id, node.release);
    }
    if (options.shared) {
      const { west, east, x } = options.shared;
      settings.reverse = true;
      edge(west, east, { shared: true });
      // 馬達位於帶面正下方，方向桿和帶口各有自己的站位。
      nodes.motor = point(x, nodes[west].y, "motor");
      control("reverse", "direction", "motor", x);
    }
    if (options.gap) {
      settings.spare = false;
      settings.drive = false;
      edge("gap", "trayPit", { drop: true });
      control("pushSpare", "spare", "gap", nodes.gap.x);
      control("turnDrive", "drive", "drive", nodes.drive.x);
    }
    if (options.pieces) control("fit", "pieces", "notch", nodes.notch.x);
    if (options.outlet) {
      settings.outlet = false;
      control("repairOutlet", "outlet", "outlet", nodes.outlet.x);
    }
    return {
      name, tier, width, height: HEIGHT, queue, nodes, edges, controls, platforms, settings,
      startPos: { x: 46, y: GROUND, floor: "floor" }, goal: "collect", ...options,
    };
  }

  // 上帶送出，下帶回收。改址台的回程可直接進收件口，或由西側回到分流前。
  function sortingBoard(name, tier, queue, options) {
    const { blueToYellow, parts } = options;
    const wide = !!parts;
    const width = wide ? 1700 : 1360;
    // 要按上的站位都在 [250, 房寬-250]；出信機那一房左邊多一台機器，整排往右挪。
    const x = !wide ? { feed: 262, a: 380, blue: 500, b: 660, notch: 780, yellow: 910, join: 1060, collect: 1200 } :
      options.outlet ? { outlet: 262, feed: 380, a: 500, blue: 620, b: 750, notch: 860, yellow: 990,
        c: 1120, red: 1230, join: 1400, collect: 1560 } :
      { feed: 262, a: 380, blue: 500, b: 640, notch: 760, yellow: 900, c: 1040, red: 1180, join: 1380, collect: 1560 };
    const nodes = {
      feed: point(x.feed, 151, "feed", { name: "出信口", release: x.feed, next: "A" }),
      A: fork(x.a, 151, "B", "blue"),
      B: options.threeWay ? point(x.b, 151, "fork", { exits: ["red", "exitTop", "notch"], initial: 0 }) :
        fork(x.b, 151, wide ? "C" : "exitTop", "notch"),
      blue: { ...station(x.blue, 236, "改址台", "blue", x.blue), next: "blueDown" },
      blueDown: point(x.blue, 290, "bend", { next: blueToYellow ? "backWest" : "yellowDown" }),
      notch: point(x.notch, 205, "notch", { next: "yellow" }),
      yellow: { ...station(x.yellow, 250, "寫信桌", "yellow", x.yellow), next: "yellowDown" },
      yellowDown: point(x.yellow, 290, "bend", { next: wide ? "redDown" : "returnFork" }),
      exitTop: point(x.join, 151, "bend", { next: "collect" }),
      exitLow: point(x.join, 290, "bend", { next: "collect" }),
      collect: station(x.collect, 229, "收件口", "green"),
    };
    if (wide) {
      if (!options.threeWay) nodes.C = fork(x.c, 151, "exitTop", "red");
      nodes.red = { ...station(x.red, 236, "待修架", "red", x.red), next: "redDown" };
      nodes.redDown = point(x.red, 290, "bend", { next: "exitLow" });
    } else {
      nodes.returnFork = fork(x.join, 290, "inspectEast", "collect");
      nodes.inspectEast = point(x.join, 346, "bend", { next: "inspectWest" });
      nodes.inspectWest = point(x.feed, 346, "bend", { next: "feed" });
      delete nodes.exitLow;
    }
    if (blueToYellow) {
      nodes.outlet = point(x.outlet, 151, "outlet", { name: "出信機" });
      nodes.backWest = point(x.feed, 290, "bend", { next: "feed" });
    }
    if (options.trayReturn) {
      nodes.collect.next = "trayEast";
      nodes.collect.track = { tray: true };
      nodes.trayEast = point(x.collect, 325, "bend", { next: "trayWest", track: { tray: true } });
      nodes.trayWest = point(x.feed, 325, "bend", { next: "feed", track: { tray: true } });
    }
    return board(name, tier, width, queue, nodes, options);
  }

  const rooms = {
    2: board("兩色帶", "learn", 1170, ["blue", "green"], {
      feed: point(290, 153, "feed", { name: "出信口", release: 290, next: "A" }),
      A: fork(545, 153, "collect", "blue", 1),
      blue: { ...station(745, 234, "改址台", "blue", 745), next: "blueDown" },
      blueDown: point(745, 312, "bend", { next: "backWest" }),
      backWest: point(290, 312, "bend", { next: "feed" }),
      collect: station(920, 153, "收件口", "green"),
    }),
    3: board("斷帶間", "learn", 1170, ["green"], {
      feed: point(290, 164, "feed", { name: "出信口", release: 290, next: "gap" }),
      gap: point(500, 164, "gap", { next: "drive", track: { requires: "spare" } }),
      drive: point(710, 164, "drive", { next: "collect", track: { requires: "drive" } }),
      collect: { ...station(920, 244, "收件口", "green"), next: "backEast", track: { tray: true } },
      backEast: point(790, 309, "bend", { next: "backWest", track: { tray: true } }),
      backWest: point(290, 309, "bend", { next: "feed", track: { tray: true } }),
      trayPit: point(430, 267, "catch", { name: "托盤落點" }),
    }, { gap: true, trayReturn: true }),
    4: sortingBoard("退件桌", "hard", ["yellow", "blue", "green"], {
      pieces: ["round", "triangle", "square"], missing: "triangle", autoFeed: true,
    }),
    5: sortingBoard("停擺的機器", "hard", ["red", "green", "yellow", "blue"], {
      pieces: ["round", "square", "triangle"], missing: "square", parts: { x: 1440, stair: 1330, pile: 1308 },
      autoFeed: true, threeWay: true, trayReturn: true,
    }),
    /* 要按上的站位都在 [250, 房寬-250]：手機左下搖桿、右下技能鈕壓不到 */
    7: board("共用帶", "mixed", 1700, ["blue", "green", "yellow", "red"], {
      feed: point(262, 152, "feed", { name: "出信口", release: 262, next: "A" }),
      A: fork(374, 152, "bend", "mouth", 1),
      mouth: point(486, 152, "mouth", { name: "帶口", release: 486, next: "bend", track: { incoming: "blue" } }),
      blue: station(710, 152, "改址台", "blue", 710),
      bend: point(486, 221, "bend", { next: "B" }),
      B: fork(822, 221, "C", "notch"),
      notch: point(934, 246, "notch", { next: "yellow" }),
      yellow: { ...station(1046, 275, "寫信桌", "yellow", 1046), next: "yellowDown" },
      C: fork(1158, 199, "exitTop", "red"),
      red: { ...station(1270, 253, "待修架", "red", 1270), next: "redDown" },
      yellowDown: point(1046, 337, "bend", { next: "redDown" }),
      redDown: point(1270, 337, "bend", { next: "exitLow" }),
      exitLow: point(1450, 337, "bend", { next: "collect" }),
      exitTop: point(1450, 199, "bend", { next: "collect" }),
      collect: station(1565, 242, "收件口", "green"),
    }, {
      shared: { west: "mouth", east: "blue", x: 598, approach: ["A", "feed"] },
      pieces: ["square", "round", "triangle"], missing: "round", parts: { x: 1440, stair: 1350, pile: 1390 },
    }),
    8: sortingBoard("總分揀台", "mixed", ["blue", "yellow", "red", "green"], {
      pieces: ["triangle", "square", "round"], missing: "triangle", parts: { x: 1440, stair: 1330, pile: 1340 },
      blueToYellow: true, outlet: true, autoFeed: true,
    }),
  };

  function start(id) {
    if (!Object.hasOwn(rooms, id)) return null;
    const room = rooms[id];
    return {
      room: Number(id), position: "floor", settings: { ...room.settings }, delivered: 0,
      letter: room.gap || room.outlet ? null : { at: "feed", seal: room.queue[0] },
      ...(room.pieces && { piece: null }),
    };
  }

  function solved(state) {
    const room = rooms[state?.room];
    return !!room && state.delivered === room.queue.length;
  }

  function actions(state) {
    const room = rooms[state?.room];
    if (!room || solved(state)) return [];
    const result = [];
    for (const control of Object.values(room.controls)) {
      if (control.floor !== state.position) continue;
      const { action, type, node } = control;
      if (type === "release") {
        if (state.letter?.at === node || (!state.letter && room.gap && node === "feed")) result.push(action);
      } else if (type === "pieces") {
        if (state.letter?.at === "yellow" && state.letter.seal === "yellow") {
          result.push(...room.pieces.filter(piece => piece !== state.piece).map(piece => `fit:${piece}`));
        }
      } else if ((type === "parts" && state.settings.machine) || (type === "spare" && state.settings.spare) ||
        (type === "outlet" && state.settings.outlet)) {
        continue;
      } else {
        result.push(action);
      }
    }
    if (room.parts) result.push(state.position === "floor" ? "walk:upper" : "walk:floor");
    return result;
  }

  function nextEdge(room, state, at, incoming) {
    for (const edge of room.edges) {
      if (edge.shared) {
        if (edge.from === at && incoming !== edge.to) {
          return { to: edge.to, blocked: state.settings.reverse };
        }
        if (edge.to === at) return { to: edge.from, blocked: !state.settings.reverse };
      } else if (!edge.drop && edge.from === at && (!edge.action || state.settings[edge.action] === edge.index) &&
        (!edge.incoming || edge.incoming === incoming)) {
        return { to: edge.to, blocked: edge.requires && !state.settings[edge.requires] };
      }
    }
    return null;
  }

  function trace(room, state, cargo) {
    let { at, seal } = cargo;
    const from = at;
    let incoming = null;
    const path = [];
    const seen = new Set();
    const frame = (node, mark, effect) => ({ node, x: room.nodes[node].x, y: room.nodes[node].y, seal: mark, ...effect });
    function finish(status, extra = {}) {
      return { from, cargo: cargo.seal ? "letter" : "tray", path, stop: { status, at, seal, ...extra } };
    }
    function bounce(status) {
      const rejectedAt = at;
      // 退件沿剛走過的路彈回放行處。封蠟及先前收件進度都保留。
      path.push(...path.slice(0, -1).reverse().map(p => ({ ...p, bounce: true })));
      at = from;
      if (at === room.shared?.west) {
        // 帶口只是暫停點。送錯色時退過擋板，回到上一座出信口。
        for (const retreat of room.shared.approach) path.push(frame(retreat, seal, { bounce: true }));
        at = room.shared.approach.at(-1);
      }
      return finish(status, { rejectedAt });
    }
    if (from === "red" && seal === "red") {
      if (!state.settings.machine) {
        path.push(frame(at, seal));
        return finish("repair-needed");
      }
      path.push(frame(at, seal));
      seal = "green";
    }
    path.push(frame(at, seal, seal !== cargo.seal ? { stamped: true } : {}));
    if (from === "yellow" && seal === "yellow") return finish("piece-needed");
    while (true) {
      const key = `${incoming}:${at}`;
      // 以進帶方向區分共用帶兩頭，避免路徑資料有誤時無限繞行。
      if (seen.has(key)) return bounce("loop");
      seen.add(key);
      const edge = nextEdge(room, state, at, incoming);
      if (!edge) return bounce("no-belt");
      if (edge.blocked && at === "mouth") return finish("direction", { blockedBy: edge.to });
      if (edge.blocked && at === "blue") return finish("direction", { blockedBy: edge.to });
      if (edge.blocked && at === "gap") {
        const drop = room.edges.find(segment => segment.from === at && segment.drop);
        path.push(frame(drop.to, null, { falling: true }));
        at = from;
        return finish("drop-tray", { rejectedAt: "trayPit" });
      }
      if (edge.blocked) return bounce("drive-direction");
      incoming = at;
      at = edge.to;
      const node = room.nodes[at];
      path.push(frame(at, seal));
      if (node.kind !== "station") continue;
      if (node.seal !== seal) return bounce("wrong-seal");
      if (seal === "green") {
        if (room.trayReturn) {
          // 信進收件口，空托盤沿下帶回出信口。
          let tray = at;
          const returnNodes = new Set([at]);
          while (tray !== "feed") {
            const returnEdge = nextEdge(room, state, tray, null);
            if (!returnEdge || returnNodes.has(returnEdge.to)) break;
            tray = returnEdge.to;
            returnNodes.add(tray);
            path.push(frame(tray, null, { emptyTray: true }));
          }
        }
        return finish("collected");
      }
      if (seal === "blue") {
        seal = room.blueToYellow ? "yellow" : "green";
        path.push(frame(at, seal, { stamped: true }));
      }
      return finish(seal === "red" && !state.settings.machine ? "repair-needed" : "waiting");
    }
  }

  function animate(trips) {
    const durationFor = (previous, frame) => frame.stamped ? 230 : previous ?
      Math.hypot(frame.x - previous.x, frame.y - previous.y) / (frame.bounce ? 1.9 : 1.25) : 0;
    const durations = trips.map(({ path }) => path.map((frame, index) => durationFor(path[index - 1], frame)));
    const total = durations.flat().reduce((sum, ms) => sum + ms, 0);
    const ratio = total > MAX_TRIP_MS ? MAX_TRIP_MS / total : 1;
    let elapsed = 0;
    const legs = trips.map((trip, leg) => ({ ...trip, path: trip.path.map((frame, index) => {
      elapsed += durations[leg][index] * ratio;
      return { ...frame, atMs: Math.round(elapsed) };
    }) }));
    return { trips: legs, durationMs: Math.min(MAX_TRIP_MS, Math.round(elapsed)), stop: legs.at(-1).stop };
  }

  function release(room, state) {
    const trips = [];
    do {
      const trip = trace(room, state, state.letter ?? { at: "feed", seal: null });
      trips.push(trip);
      const { at, seal, status } = trip.stop;
      if (status !== "collected") {
        if (state.letter) state.letter = { at, seal };
        break;
      }
      state.delivered++;
      if (state.piece !== undefined) state.piece = null;
      state.letter = solved(state) ? null : { at: "feed", seal: room.queue[state.delivered] };
      // 收件口放下上一封後，連動出信口送出下一封。退件就停在口邊待人工放行。
    } while (room.autoFeed && state.letter);
    state.lastRun = animate(trips);
  }

  function apply(state, action) {
    if (!actions(state).includes(action)) return state;
    const room = rooms[state.room];
    const next = { ...state, settings: { ...state.settings } };
    delete next.lastRun;
    if (action.startsWith("walk:")) next.position = action.slice(5);
    else if (action.startsWith("flip:")) {
      const forkNode = room.nodes[room.controls[action].node];
      next.settings[action] = (next.settings[action] + 1) % forkNode.exits.length;
    }
    else if (action.startsWith("release:")) release(room, next);
    else if (action === "reverse") next.settings.reverse = !next.settings.reverse;
    else if (action.startsWith("fit:")) {
      next.piece = action.slice(4);
      if (next.piece === room.missing) {
        next.letter = { at: "yellow", seal: "green" };
        const { x, y } = room.nodes.yellow;
        next.lastRun = animate([{ from: "yellow", cargo: "letter", path: [
          { node: "yellow", x, y, seal: "yellow" }, { node: "yellow", x, y, seal: "green", stamped: true },
        ], stop: { status: "waiting", ...next.letter } }]);
      }
    } else if (action === "sendParts") next.settings.machine = true;
    else if (action === "pushSpare") next.settings.spare = true;
    else if (action === "turnDrive") next.settings.drive = !next.settings.drive;
    else if (action === "repairOutlet") next.settings.outlet = true;
    if (!next.letter && !solved(next) && (next.settings.outlet || (next.settings.spare && next.settings.drive))) {
      next.letter = { at: "feed", seal: room.queue[0] };
    }
    return next;
  }

  function run(state) {
    return state?.lastRun ?? null;
  }

  function actionCostSec(state, action, heroPos) {
    const room = rooms[state.room];
    const current = heroPos ?? room.startPos;
    const control = room.controls[action.startsWith("fit:") ? "fit" : action];
    const floor = action.startsWith("walk:") ? action.slice(5) : control?.floor ?? current.floor;
    const x = control?.x ?? (floor !== current.floor ? room.parts.stair : current.x);
    const y = room.platforms.find(platform => platform.floor === floor).y;
    const walkSec = Math.abs(x - current.x) / 240 + (floor === current.floor ? 0 : 1);
    const runsAnimation = action.startsWith("release:") || action.startsWith("fit:");
    const animationSec = runsAnimation ? (run(apply(state, action))?.durationMs ?? 0) / 1000 : 0;
    const actSec = control ? 0.35 : 0;
    return { totalSec: walkSec + actSec + animationSec, walkSec, actSec, animationSec, nextPos: { x, y, floor } };
  }

  function save(state) {
    const { room, position, settings, delivered, letter, piece } = state;
    return { v: 1, room, position, settings: { ...settings }, delivered,
      letter: letter && { ...letter }, ...(piece !== undefined && { piece }) };
  }

  function load(id, record) {
    const initial = start(id);
    if (!initial || !record || record.v !== 1 || record.room !== initial.room) return initial;
    const room = rooms[id];
    const { position, settings, delivered, letter, piece } = record;
    if (!room.platforms.some(platform => platform.floor === position) ||
      !settings || Array.isArray(settings) || !Number.isInteger(delivered) || delivered < 0 || delivered > room.queue.length) return initial;
    for (const [key, value] of Object.entries(initial.settings)) {
      if (!Object.hasOwn(settings, key)) return initial;
      if (typeof value === "boolean") {
        if (typeof settings[key] !== "boolean") return initial;
      } else {
        const forkNode = room.nodes[room.controls[key].node];
        if (!Number.isInteger(settings[key]) || settings[key] < 0 || settings[key] >= forkNode.exits.length) return initial;
      }
    }
    if (room.gap && ((!settings.spare && (letter !== null || delivered)) ||
      (settings.spare && settings.drive && letter === null && !delivered))) return initial;
    if (delivered === room.queue.length && (position !== "floor" || (room.gap && !settings.drive))) return initial;
    if (room.outlet && !settings.outlet && (letter !== null || delivered)) return initial;
    if (delivered === room.queue.length || (room.outlet && !settings.outlet) || (room.gap && letter === null)) {
      if (letter !== null || (!delivered && room.gap && settings.spare && settings.drive)) return initial;
    } else if (!validLetter(room, settings, delivered, letter)) return initial;
    if (room.parts && room.queue.slice(0, delivered).includes("red") && !settings.machine) return initial;
    if (room.pieces && ((piece !== null && (!room.pieces.includes(piece) || letter?.at !== "yellow")) ||
      (letter?.at === "yellow" && (letter.seal === "green") !== (piece === room.missing)))) return initial;
    return { ...initial, position, settings: Object.fromEntries(Object.keys(initial.settings).map(key => [key, settings[key]])),
      delivered, letter: letter && { at: letter.at, seal: letter.seal }, ...(room.pieces && { piece }) };
  }

  function validLetter(room, settings, delivered, letter) {
    if (!letter || typeof letter !== "object") return false;
    const original = room.queue[delivered];
    const { at, seal } = letter;
    if (at === "feed" || (at === "mouth" && room.shared)) return seal === original;
    if (at === "blue" && original === "blue") return seal === (room.blueToYellow ? "yellow" : "green");
    if (at === "yellow" && (original === "yellow" || (original === "blue" && room.blueToYellow))) {
      return seal === "yellow" || seal === "green";
    }
    return at === "red" && original === "red" && (seal === "red" || (seal === "green" && settings.machine));
  }

  function toSvg(state) {
    const room = rooms[state?.room];
    if (!room) return "";
    const { width, nodes } = room;
    const escape = value => String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch]);
    const draw = [];
    const line = (x, y, toX, toY, color, stroke = 2, extra = "") =>
      `<line x1="${x}" y1="${y}" x2="${toX}" y2="${toY}" stroke="${color}" stroke-width="${stroke}" ${extra}/>`;
    const rect = (x, y, w, h, color, stroke = "none", radius = 5) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${color}" stroke="${stroke}"/>`;
    const label = (x, y, value, color = "#f6ebd9", size = 17, anchor = "middle") =>
      `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${anchor}">${escape(value)}</text>`;
    const dot = (x, y, radius, color, outline = "none") =>
      `<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}" stroke="${outline}"/>`;
    const arrow = (a, b, color, size = 10) => {
      const x = a.x * 0.4 + b.x * 0.6;
      const y = a.y * 0.4 + b.y * 0.6;
      const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      return `<path d="M ${-size},${-size / 1.65} L ${size},0 L ${-size},${size / 1.65} Z" fill="${color}" transform="translate(${x} ${y}) rotate(${angle})"/>`;
    };
    const pill = (x, y, text, color = "#f6ebd9", size = 16) => {
      const w = Array.from(text).length * size + 20;
      draw.push(rect(x - w / 2, y - size, w, size + 7, "#26212e"), label(x, y, text, color, size));
    };

    draw.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}" role="img" aria-labelledby="title">`,
      `<title id="title">${escape(room.name)}輸送帶盤面</title>`,
      '<g font-family="PingFang TC, Noto Sans CJK TC, sans-serif" font-weight="600">',
      rect(0, 0, width, HEIGHT, "#191622", "none", 0), rect(0, 0, width, 96, "#27202f", "none", 0),
      label(34, 42, `${state.room}　${room.name}`, "#fff3dd", 26, "start"),
      label(34, 75, "出信順序", "#cfc1d0", 16, "start"));
    room.queue.forEach((seal, index) => {
      const x = 144 + index * 72;
      const mark = seals[seal];
      draw.push(rect(x - 27, 53, 60, 30, "#191622", index === state.delivered ? mark.color : "#63526d"),
        label(x + 3, 75, `${index < state.delivered ? "✓" : mark.symbol} ${mark.name}`, mark.color, 16));
    });
    draw.push(label(width - 32, 42, "每封換成綠印後進收件口", "#f2d6a3", 19, "end"),
      label(width - 32, 75, `${state.delivered} ／ ${room.queue.length} 封已收件`, "#b7a7bf", 16, "end"));

    for (const platform of room.platforms) {
      const { x1, x2, y, floor } = platform;
      draw.push(rect(x1, y, x2 - x1, floor === "floor" ? 70 : 15, "#322735", "none", 0),
        line(x1, y, x2, y, "#b19782", 2));
    }
    if (room.parts) {
      const { stair, x } = room.parts;
      draw.push(line(stair, GROUND, stair, 355, "#988499", 2, 'stroke-dasharray="5 5"'),
        rect(x - 20, 298, 40, 49, "#302735", "#af96af"),
        dot(x, 310, 6, state.settings.machine ? seals.green.color : seals.red.color));
      if (!state.settings.machine) draw.push(rect(stair - 50, 442, 36, 24, "#473544", "#b99c83"),
        label(stair - 32, 460, "⚙", "#f6cd70", 16));
      pill(stair, 417, "單跳上樓", "#dbcbdf", 14);
      pill(stair, 518, "零件箱", "#dbcbdf", 15);
    }

    for (const edge of room.edges) {
      const { from, to, action, index, requires, shared, drop, tray } = edge;
      const a = nodes[from];
      const b = nodes[to];
      const reverse = (shared && state.settings.reverse) || (requires === "drive" && !state.settings.drive);
      const disconnected = (requires === "spare" && !state.settings.spare) || (drop && state.settings.spare);
      const active = !action || state.settings[action] === index;
      const color = disconnected ? "#5d4a60" : drop ? seals.red.color : shared ? "#8dd2f0" : tray ? "#a9a0b4" : active ? "#e5bb80" : "#a790aa";
      if (!drop || !disconnected) {
        draw.push(line(a.x, a.y, b.x, b.y, "#100d16", drop ? 5 : 15),
          line(a.x, a.y, b.x, b.y, color, drop ? 2 : 8, disconnected || drop ? 'stroke-dasharray="7 8"' : ""));
        if (!disconnected) draw.push(arrow(reverse ? b : a, reverse ? a : b, "#191622", shared ? 15 : 9));
      }
    }

    for (const node of Object.values(nodes)) {
      const { x, y, kind, name, seal } = node;
      if (kind === "station" || kind === "feed" || kind === "outlet") {
        const mark = seals[seal];
        const color = mark?.color ?? "#e8bd8b";
        const disabled = kind === "outlet" && !state.settings.outlet;
        draw.push(rect(x - 19, y - 15, 38, 30, disabled ? "#6b3f4c" : "#2c2433", color),
          label(x, y + 6, mark?.symbol ?? (kind === "feed" ? "↓" : "⚙"), color, 19));
        if ((seal === "blue" && room.shared && state.letter?.at === "blue" && !state.settings.reverse) ||
          (seal === "red" && !state.settings.machine)) draw.push(dot(x - 15, y - 13, 5, seals.red.color, "#191622"));
        if (seal === "red" && state.settings.machine) draw.push(dot(x - 15, y - 13, 5, seals.green.color, "#191622"));
        pill(x, y - 26, name, color);
      } else if (kind === "fork") {
        draw.push(dot(x, y, 9, "#292231", "#f4cd91"), dot(x, y, 3, "#f4cd91"));
      } else if (kind === "mouth") {
        const blocked = state.letter?.at === "mouth" && state.settings.reverse;
        draw.push(dot(x, y, 9, blocked ? seals.red.color : "#2c2433", "#8dd2f0"));
        pill(x, y - 25, name, "#b3daf1");
      } else if (kind === "drive") {
        draw.push(dot(x, y, 13, "#282131", "#e5bb80"), label(x, y + 7, state.settings.drive ? "→" : "←", "#e5bb80", 20));
      } else if (kind === "gap") {
        draw.push(dot(x, y, 8, state.settings.spare ? seals.green.color : seals.red.color));
        pill(x, y - 25, state.settings.spare ? "備用帶已接上" : "斷帶", state.settings.spare ? seals.green.color : seals.red.color);
        if (!state.settings.spare) {
          draw.push(rect(x - 147, y + 46, 70, 12, "#a9a0b4", "#2c2433", 2));
          pill(x - 112, y + 78, "備用帶", "#dbcbdf", 14);
        }
      } else if (kind === "catch" && !state.settings.spare) {
        pill(x, y + 25, name, seals.red.color, 15);
      }
      if (kind === "notch") {
        const title = `缺角 ${shapes[room.missing]}`;
        pill(x, y + 43, title, seals.yellow.color, 15);
      }
    }
    if (room.trayReturn) pill(room.gap ? 520 : 605, room.gap ? 339 : 407, "空托盤回帶", "#dbcbdf", 15);

    const controlLabel = { direction: "切共用帶", drive: "切轉向", spare: "推備用帶", pieces: "選附件",
      parts: "送件到隔牆", outlet: "修出信機" };
    for (const { action, node: id, type, x, y, floor } of Object.values(room.controls)) {
      const node = nodes[id];
      const active = type !== "release" || state.letter?.at === id || (room.gap && !state.letter && !solved(state));
      const color = active ? "#f3c68e" : "#9d8ca7";
      const tetherX = type === "release" && node.x !== x ? node.x : x;
      if (floor === "floor") draw.push(line(tetherX, node.y + 16, x, y - 16, "#80708c", 1, 'stroke-dasharray="3 6"'));
      draw.push(rect(x - 12, y - 11, 24, 23, "#201b28", color),
        line(x - 5, y + 6, x + 5, y - 5, color), dot(x + 5, y - 5, 3, color));
      if (type === "pieces") {
        const labelPieces = room.pieces.map(piece => `${piece === state.piece ? "[" : ""}${shapes[piece]}${piece === state.piece ? "]" : ""}`).join("  ");
        draw.push(label(x, y - 20, labelPieces, seals.yellow.color, 16));
      }
      const text = type === "release" ? (id === "feed" && room.gap && !state.letter && !solved(state) ? "放空托盤" : "放行") :
        type === "fork" ? (action === "flip:returnFork" ? "回程擋板" : node.exits.length === 3 ? `三向擋板 ${id}` : `擋板 ${id}`) : controlLabel[type];
      if (floor === "upper") draw.push(label(x - 12, 368, text, color, 13));
      else draw.push(label(x, 497, text, color, 15));
    }

    if (state.letter || (room.gap && !solved(state))) {
      const { at, seal } = state.letter ?? { at: "feed", seal: null };
      const { x, y } = nodes[at];
      const mark = seals[seal];
      if (seal === "yellow" && room.missing) {
        const corner = { round: "M 0 0 H 23 Q 23 11 34 11 V 26 H 0 Z",
          triangle: "M 0 0 H 22 L 34 12 V 26 H 0 Z", square: "M 0 0 H 23 V 11 H 34 V 26 H 0 Z" };
        draw.push(`<path d="${corner[room.missing]}" transform="translate(${x + 25} ${y - 14})" fill="#f0dabe" stroke="#191622"/>`);
      } else draw.push(rect(x + 25, y - 14, 34, 26, mark ? "#f0dabe" : "#696173", "#191622"));
      if (mark) draw.push(line(x + 28, y - 11, x + 42, y + 1, "#4b3644", 1),
        line(seal === "yellow" ? x + 46 : x + 56, y - 11, x + 42, y + 1, "#4b3644", 1),
        dot(x + 45, y + 1, 5, mark.color, "#694452"));
    }
    draw.push("</g></svg>");
    return draw.join("\n");
  }

  return { rooms, seals, start, actions, apply, run, solved, save, load, actionCostSec, toSvg, MAX_TRIP_MS };
})();

if (typeof module === "object" && module.exports) module.exports = PuzzleBelts;
if (typeof globalThis !== "undefined") globalThis.PuzzleBelts = PuzzleBelts;
