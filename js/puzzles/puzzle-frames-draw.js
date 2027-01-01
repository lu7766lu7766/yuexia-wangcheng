/* 懸門畫廊盤面的示意圖（SVG）。規則在 puzzle-frames.js。 */
"use strict";
const PuzzleFramesDraw = ({ HEIGHT, FLOOR, itemAt, isKey, roomOf, apply }) => {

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

  return { toSvg };
};
if (typeof module === "object" && module.exports) module.exports = PuzzleFramesDraw;
else globalThis.PuzzleFramesDraw = PuzzleFramesDraw;
