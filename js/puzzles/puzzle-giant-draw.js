/* 石巨人之廳盤面的示意圖（SVG）：部件、壓力針、面板。規則在 puzzle-giant.js。 */
"use strict";
const PuzzleGiantDraw = ({ pressureReading, ROOM_HEIGHT, occupant, solved, normRoom, ROOMS, start, solveState }) => {

  /* ── SVG 視覺圖示（只畫玩家看得到的形狀、刻痕、半截徽記、針與綠區，不洩漏空槽答案文字） ── */
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function glyphIcon(kind, cx, cy, col) {
    if (kind === "foot") {
      return `<path d="M${cx - 10},${cy + 8} h20 v-5 h-6 v-11 h-8 v11 h-6 z" fill="none" stroke="${col}" stroke-width="2"/>`;
    }
    if (kind === "core") {
      return `<polygon points="${cx},${cy - 10} ${cx + 10},${cy} ${cx},${cy + 10} ${cx - 10},${cy}" fill="none" stroke="${col}" stroke-width="2"/>`;
    }
    if (kind === "crown") {
      return `<path d="M${cx - 11},${cy + 7} L${cx - 11},${cy - 6} L${cx - 4},${cy} L${cx},${cy - 9} L${cx + 4},${cy} L${cx + 11},${cy - 6} L${cx + 11},${cy + 7} Z" fill="none" stroke="${col}" stroke-width="2"/>`;
    }
    if (kind === "hook") {
      return `<path d="M${cx - 6},${cy - 8} h12 v10 a6,6 0 0 1 -12,0" fill="none" stroke="${col}" stroke-width="2"/>`;
    }
    return "";
  }

  function halfEmblemSvg(cx, cy) {
    // 胸口露出的半截日紋徽記（左半圓＋三道短芒），讓玩家對照方槽要放的完整徽記
    return `<g>` +
      `<path d="M${cx},${cy - 10} A10,10 0 0 0 ${cx},${cy + 10} Z" fill="#f59e0b" stroke="#78350f" stroke-width="1.5"/>` +
      `<line x1="${cx - 13}" y1="${cy}" x2="${cx - 17}" y2="${cy}" stroke="#78350f" stroke-width="2"/>` +
      `<line x1="${cx - 9}" y1="${cy - 9}" x2="${cx - 13}" y2="${cy - 13}" stroke="#78350f" stroke-width="2"/>` +
      `<line x1="${cx - 9}" y1="${cy + 9}" x2="${cx - 13}" y2="${cy + 13}" stroke="#78350f" stroke-width="2"/>` +
      `</g>`;
  }

  function notchesSvg(count, cx, cy, col) {
    // 圓形刻度石上的刻痕（實體點／短線，不寫數字算式）
    const out = [];
    const r = 10;
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / count;
      const x1 = cx + Math.cos(ang) * (r - 2);
      const y1 = cy + Math.sin(ang) * (r - 2);
      out.push(`<circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="2.6" fill="${col}"/>`);
    }
    return out.join("");
  }

  function itemShapeSvg(item, cx, cy) {
    if (item.kind === "power") {
      if (item.shape === "round") {
        const fill = item.value === 5 ? "#1e40af" : "#2563eb";
        return `<circle cx="${cx}" cy="${cy}" r="18" fill="${fill}" stroke="#0f172a" stroke-width="2"/>` +
          notchesSvg(item.value || 3, cx, cy, "#fef08a");
      }
      const pts = item.chipped
        ? `${cx - 16},${cy - 16} ${cx + 6},${cy - 16} ${cx + 16},${cy - 6} ${cx + 16},${cy + 16} ${cx - 16},${cy + 16}`
        : `${cx - 16},${cy - 16} ${cx + 16},${cy - 16} ${cx + 16},${cy + 16} ${cx - 16},${cy + 16}`;
      const fill = item.chipped ? "#b45309" : "#d97706";
      return `<polygon points="${pts}" fill="${fill}" stroke="#0f172a" stroke-width="2"/>` +
        `<circle cx="${cx}" cy="${cy}" r="7" fill="#fef08a" stroke="#78350f" stroke-width="1.5"/>` +
        (item.chipped ? `<line x1="${cx + 6}" y1="${cy - 16}" x2="${cx + 16}" y2="${cy - 6}" stroke="#fef3c7" stroke-width="2.5"/>` : "");
    }
    if (item.kind === "glyph") {
      const fill = item.carved ? "#0f766e" : "#94a3b8";
      return `<rect x="${cx - 22}" y="${cy - 16}" width="44" height="32" rx="6" fill="${fill}" stroke="#1e293b" stroke-width="2"/>` +
        (item.carved ? glyphIcon(item.glyph, cx, cy, "#ecfeff") : "");
    }
    return `<rect x="${cx - 24}" y="${cy - 16}" width="48" height="32" rx="5" fill="#78716c" stroke="#1e293b" stroke-width="2"/>` +
      glyphIcon(item.motif, cx, cy, "#fef3c7");
  }

  function gaugeDialSvg(room, state) {
    const g = room.gauge;
    const pr = pressureReading(room, state);
    const { cx, cy, min, max, scaleMax } = g;
    const R = 48;
    const angFor = v => Math.PI - (Math.max(0, Math.min(scaleMax, v)) / scaleMax) * Math.PI;
    const pt = (v, rad) => {
      const a = angFor(v);
      return [cx + Math.cos(a) * rad, cy - Math.sin(a) * rad];
    };
    const [gx1, gy1] = pt(min, R);
    const [gx2, gy2] = pt(max, R);
    const [rx1, ry1] = pt(max, R);
    const [rx2, ry2] = pt(scaleMax, R);
    const [nx, ny] = pt(pr.sum, R - 8);
    const parts = [];
    // 管線從兩顆圓槽連到壓力表
    for (const sid of g.slots) {
      const sl = room.slots[sid];
      parts.push(`<line x1="${sl.x}" y1="${sl.y - 26}" x2="${cx}" y2="${cy}" stroke="#475569" stroke-width="3" stroke-dasharray="4,2"/>`);
    }
    // 錶盤半圓
    parts.push(`<path d="M${cx - R},${cy} A${R},${R} 0 0 1 ${cx + R},${cy} Z" fill="#fff" stroke="#1e293b" stroke-width="2.5"/>`);
    // 綠區弧
    parts.push(`<path d="M${gx1.toFixed(1)},${gy1.toFixed(1)} A${R},${R} 0 0 1 ${gx2.toFixed(1)},${gy2.toFixed(1)}" fill="none" stroke="#16a34a" stroke-width="8"/>`);
    // 過量紅區弧
    parts.push(`<path d="M${rx1.toFixed(1)},${ry1.toFixed(1)} A${R},${R} 0 0 1 ${rx2.toFixed(1)},${ry2.toFixed(1)}" fill="none" stroke="#dc2626" stroke-width="6"/>`);
    // 刻度（不寫算式，只畫刻痕）
    for (let i = 0; i <= scaleMax; i++) {
      const [x1, y1] = pt(i, R - 5);
      const [x2, y2] = pt(i, R + 1);
      parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#334155" stroke-width="1.5"/>`);
    }
    // 指針
    const needleCol = pr.inGreen ? "#16a34a" : pr.sum > max ? "#dc2626" : "#0f172a";
    parts.push(`<line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="${needleCol}" stroke-width="3.5" stroke-linecap="round"/>`);
    parts.push(`<circle cx="${cx}" cy="${cy}" r="5" fill="#1e293b"/>`);
    // 胸口半截徽記（畫在方槽右下方，不寫文字提示）
    const emSl = room.slots[g.emblemSlot];
    parts.push(halfEmblemSvg(emSl.x + 54, emSl.y));
    parts.push(`<text x="${emSl.x + 54}" y="${emSl.y + 24}" text-anchor="middle" font-size="9" fill="#78350f">半截徽</text>`);
    return parts.join("\n");
  }

  function renderPanel(room, state, title, offsetY) {
    const W = room.width;
    const parts = [];
    parts.push(`<g transform="translate(0,${offsetY})">`);
    parts.push(`<rect x="0" y="0" width="${W}" height="${ROOM_HEIGHT}" fill="#f5f1e8" stroke="#cbd5e1" stroke-width="2"/>`);
    parts.push(`<text x="20" y="28" font-size="16" font-weight="700" fill="#1e293b">${esc(room.id)}. ${esc(room.name)} — ${esc(title)}</text>`);
    parts.push(`<text x="20" y="48" font-size="12" fill="#475569">${esc(room.summary)}</text>`);

    for (const isl of Object.values(room.islands)) {
      if (isl.isExit) continue;
      const lit = !isl.darkSlot || !!state.seen.birdLit?.[isl.darkSlot];
      const fill = lit ? "#475569" : "#cbd5e1";
      const txtCol = lit ? "#f8fafc" : "#334155";
      const dash = lit ? "" : ` stroke-dasharray="6,4"`;
      parts.push(`<rect x="${isl.x1}" y="${isl.y}" width="${isl.x2 - isl.x1}" height="20" rx="4" fill="${fill}" stroke="#1e293b" stroke-width="2"${dash}/>`);
      if (isl.darkSlot) {
        parts.push(`<text x="${Math.round((isl.x1 + isl.x2) / 2)}" y="${isl.y + 36}" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">${esc(isl.label)} y=${isl.y}${lit ? "" : "（暗）"}</text>`);
      } else {
        parts.push(`<text x="${isl.x1 + 10}" y="${isl.y + 14}" text-anchor="start" font-size="11" font-weight="600" fill="${txtCol}">${esc(isl.label)} y=${isl.y}</text>`);
      }
    }

    for (const edge of room.edges) {
      if (edge.kind === "door") continue;
      const a = room.islands[edge.from];
      const b = room.islands[edge.to];
      if (a.y > b.y || (a.y === b.y && a.x1 < b.x1)) {
        const ax = Math.round((a.x1 + a.x2) / 2);
        const bx = Math.round((b.x1 + b.x2) / 2);
        const open = edge.open(state);
        const color = open ? "#16a34a" : "#94a3b8";
        parts.push(`<line x1="${ax}" y1="${a.y - 6}" x2="${bx}" y2="${b.y - 6}" stroke="${color}" stroke-width="2.5" stroke-dasharray="${open ? "none" : "6,5"}" marker-end="url(#arr-${open ? "g" : "n"})"/>`);
      }
    }

    if (room.bird) {
      const startP = room.bird.start;
      parts.push(`<circle cx="${startP.x}" cy="${startP.y}" r="14" fill="#f59e0b" stroke="#78350f" stroke-width="2"/>`);
      parts.push(`<text x="${startP.x}" y="${startP.y + 4}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">鳥</text>`);
      let prev = startP;
      for (const wp of room.bird.nodes) {
        const lit = !!state.seen.birdLit?.[wp.slot];
        const col = lit ? "#0d9488" : "#94a3b8";
        parts.push(`<line x1="${prev.x}" y1="${prev.y}" x2="${wp.x}" y2="${wp.y}" stroke="${col}" stroke-width="2.5" stroke-dasharray="${lit ? "none" : "7,5"}" marker-end="url(#arr-${lit ? "g" : "n"})"/>`);
        parts.push(`<circle cx="${wp.x}" cy="${wp.y}" r="7" fill="${lit ? "#14b8a6" : "#e2e8f0"}" stroke="${col}" stroke-width="2"/>`);
        prev = wp;
      }
      parts.push(`<line x1="${prev.x}" y1="${prev.y}" x2="${room.bird.end.x}" y2="${room.bird.end.y}" stroke="${state.seen.birdLit?.slot_3 ? "#16a34a" : "#94a3b8"}" stroke-width="2.5" stroke-dasharray="${state.seen.birdLit?.slot_3 ? "none" : "7,5"}" marker-end="url(#arr-${state.seen.birdLit?.slot_3 ? "g" : "n"})"/>`);
    }

    if (room.latchPoint) {
      const lp = room.latchPoint;
      const latched = !!state.on.latch_down;
      parts.push(`<rect x="${lp.x - 28}" y="${lp.y - (latched ? 2 : 28)}" width="56" height="44" rx="5" fill="${latched ? "#16a34a" : "#f97316"}" stroke="#1e293b" stroke-width="2"/>`);
      parts.push(`<text x="${lp.x}" y="${lp.y + (latched ? 24 : -2)}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${latched ? "已扣住" : "門閂"}</text>`);
      parts.push(`<line x1="${lp.x}" y1="${lp.y - 30}" x2="${lp.x}" y2="120" stroke="${latched ? "#16a34a" : "#94a3b8"}" stroke-width="2" stroke-dasharray="5,4"/>`);
    }

    // 把手控制線（鈴繩垂直向上連到鳥棲點；喚醒桿垂直向上連到受控物）
    for (const mech of Object.values(room.mechs)) {
      if (mech.controls && room.slots[mech.controls]) {
        const target = room.slots[mech.controls];
        parts.push(`<line x1="${mech.x}" y1="${mech.y - 20}" x2="${target.x}" y2="${target.y + 24}" stroke="#b45309" stroke-width="2" stroke-dasharray="4,3"/>`);
      } else if (mech.isBirdBell && room.bird) {
        const perch = room.bird.perches[mech.island] || room.bird.start;
        parts.push(`<line x1="${mech.x}" y1="${mech.y - 20}" x2="${perch.x}" y2="${perch.y + 10}" stroke="#b45309" stroke-width="2" stroke-dasharray="4,3"/>`);
      }
    }

    // 壓力表＋管線（第 5、8 房）
    if (room.gauge) {
      parts.push(gaugeDialSvg(room, state));
    }

    // 凹槽（空槽不寫「想要什麼」的文字提示，只畫輪廓／金框）
    for (const [slotId, sl] of Object.entries(room.slots)) {
      const open = sl.open(state);
      const occ = occupant(state, slotId);
      const stroke = sl.required ? "#d97706" : open ? "#334155" : "#94a3b8";
      const sw = sl.required ? 3.5 : 2;
      const dash = open ? "" : ` stroke-dasharray="5,4"`;
      const fill = open ? "#ffffff" : "#e2e8f0";
      if (sl.shape === "round") {
        parts.push(`<circle cx="${sl.x}" cy="${sl.y}" r="26" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`);
      } else {
        parts.push(`<rect x="${sl.x - 32}" y="${sl.y - 22}" width="64" height="44" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`);
      }
      if (occ) {
        parts.push(itemShapeSvg(room.items[occ], sl.x, sl.y));
      } else if (open && sl.silhouette) {
        // 僅畫凹槽本身的陰刻輪廓，不標註答案文字
        parts.push(glyphIcon(sl.silhouette, sl.x, sl.y, "#cbd5e1"));
      }
      // 圓槽接管線時將標籤置於下方，避免被管線壓字
      const lblY = (room.gauge && sl.shape === "round") ? sl.y + 40 : sl.y - 30;
      parts.push(`<text x="${sl.x}" y="${lblY}" text-anchor="middle" font-size="11" font-weight="600" fill="#1e293b">${esc(sl.label)}${sl.required ? "★" : ""}</text>`);
    }

    // 石堆（單排緊湊實體石頭小圖示，高度僅 44px 不遮擋上方凹槽）
    for (const isl of Object.values(room.islands)) {
      if (!isl.home) continue;
      const pile = Object.keys(room.items).filter(id => state.at[id] === "home:" + isl.id);
      const cols = Math.max(1, pile.length);
      const cellW = pile.length > 5 ? 36 : 42;
      const bw = Math.max(96, cols * cellW + 12);
      const bh = 42;
      const trayCx = room.id === "4" ? isl.home.x - 18 : room.id === "8" ? 720 : isl.home.x;
      const bx = Math.max(isl.x1 + 8, Math.min(room.width - bw - 8, trayCx - bw / 2));
      const by = isl.home.y - bh - 24;
      parts.push(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="8" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.5" stroke-dasharray="4,3"/>`);
      parts.push(`<text x="${bx + 6}" y="${by - 4}" text-anchor="start" font-size="10" font-weight="600" fill="#854d0e">石堆 (${pile.length})</text>`);
      pile.forEach((itemId, idx) => {
        const ix = bx + 6 + (idx + 0.5) * cellW;
        const iy = by + bh / 2;
        parts.push(`<g transform="translate(${ix},${iy}) scale(0.66) translate(${-ix},${-iy})">${itemShapeSvg(room.items[itemId], ix, iy)}</g>`);
      });
    }

    // 機關（把手／鈴繩）
    for (const mech of Object.values(room.mechs)) {
      const col = mech.isReset ? "#64748b" : "#b45309";
      parts.push(`<circle cx="${mech.x}" cy="${mech.y - 14}" r="14" fill="${col}" stroke="#1e293b" stroke-width="2"/>`);
      parts.push(`<text x="${mech.x}" y="${mech.y - 10}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">${mech.type === "bell" ? "鈴" : "桿"}</text>`);
      parts.push(`<text x="${mech.x}" y="${mech.y + 34}" text-anchor="middle" font-size="11" font-weight="600" fill="#1e293b">${esc(mech.label)}</text>`);
    }

    // 出口門
    const ex = room.exitPoint;
    const isExitOpen = solved(state) || room.edges.some(e => e.to === room.exitIsland && e.open(state));
    parts.push(`<rect x="${ex.x - 26}" y="${ex.y - 68}" width="52" height="68" rx="18" fill="${isExitOpen ? "#16a34a" : "#7f1d1d"}" stroke="#1e293b" stroke-width="2.5"/>`);
    parts.push(`<text x="${ex.x}" y="${ex.y - 30}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${isExitOpen ? "開" : "鎖"}</text>`);
    parts.push(`<text x="${ex.x}" y="${ex.y - 76}" text-anchor="middle" font-size="11" fill="#1e293b">${esc(ex.label)}</text>`);

    // 玩家起點／目前位置
    const pIsl = room.islands[state.island];
    const px = pIsl.isExit ? ex.x - 42 : room.id === "4" && pIsl.id === "west" ? 110 : pIsl.home ? Math.min(room.width - 120, pIsl.home.x + 128) : Math.round((pIsl.x1 + pIsl.x2) / 2);
    const py = pIsl.y - 10;
    parts.push(`<circle cx="${px}" cy="${py}" r="10" fill="#dc2626" stroke="#fff" stroke-width="2"/>`);
    parts.push(`<text x="${px}" y="${py + 4}" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">人</text>`);

    parts.push(`<text x="${W - 20}" y="28" text-anchor="end" font-size="11" fill="#475569">★金框必填｜目的 ${room.destinationsCount}｜機關 ${room.mechanismsCount}｜物 ${room.itemsCount}</text>`);
    parts.push(`</g>`);
    return parts.join("\n");
  }

  function toSvg(roomId, state) {
    const id = normRoom(roomId);
    if (!id) return null;
    const room = ROOMS[id];
    const defs = `<defs>
  <marker id="arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 0 L 10 5 L 0 10 z" fill="#16a34a"/>
  </marker>
  <marker id="arr-n" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 0 L 10 5 L 0 10 z" fill="#94a3b8"/>
  </marker>
</defs>`;
    if (state) {
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${room.width}" height="${ROOM_HEIGHT}" viewBox="0 0 ${room.width} ${ROOM_HEIGHT}">\n${defs}\n${renderPanel(room, state, "目前狀態", 0)}\n</svg>\n`;
    }
    const init = start(id);
    const done = solveState(id);
    const totalH = ROOM_HEIGHT * 2 + 20;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${room.width}" height="${totalH}" viewBox="0 0 ${room.width} ${totalH}">\n${defs}\n${renderPanel(room, init, "進房時", 0)}\n${renderPanel(room, done, "解開時", ROOM_HEIGHT + 20)}\n</svg>\n`;
  }

  return { toSvg };
};
if (typeof module === "object" && module.exports) module.exports = PuzzleGiantDraw;
else globalThis.PuzzleGiantDraw = PuzzleGiantDraw;
