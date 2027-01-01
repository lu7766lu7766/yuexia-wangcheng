/* 地圖室盤面的示意圖（SVG）與文字版。規則在 puzzle-rails.js。 */
"use strict";
const PuzzleRailsDraw = ({ ROOM_GRAPHS, ROOM_DEFS, getSet, litSegments, TRACK_Y_MIN, TRACK_Y_MAX }) => {

  /* --------------------------------------------------------------------------
     SVG 輸出（供審查與除錯直接用眼睛看盤面圖）
     -------------------------------------------------------------------------- */
  function toSvg(state) {
    const g = ROOM_GRAPHS[state.room];
    const def = ROOM_DEFS[state.room];
    const ns = getSet(state.setIndex);
    const lit = litSegments(state);
    const litSet = new Set(lit.segments);
    const colorMap = { ivory: "#e8e3d0", amber: "#e8a84a", silver: "#7fb3e8", slate: "#7d8594", scenic: "#6be0a6" };

    const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const lines = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${g.width}" height="${g.height}" viewBox="0 0 ${g.width} ${g.height}" font-family="sans-serif">`,
      `<rect width="${g.width}" height="${g.height}" fill="#141826"/>`,
      `<rect x="0" y="${TRACK_Y_MIN}" width="${g.width}" height="${TRACK_Y_MAX - TRACK_Y_MIN}" fill="#1a2033" opacity="0.55"/>`,
      `<text x="20" y="34" fill="#ffe7a0" font-size="20" font-weight="bold">第 ${def.id} 房：${esc(def.name)}（${esc(def.stage)}）｜${esc(ns.label)}｜寬 ${g.width}×${g.height}｜亮線：${esc(lit.reason)}</text>`,
      `<text x="20" y="60" fill="#9fb0d0" font-size="13">${esc(def.summary)}</text>`
    ];

    /* 平台 */
    for (const p of g.platforms) {
      lines.push(`<rect x="${p.x1}" y="${p.y - 6}" width="${p.x2 - p.x1}" height="10" rx="4" fill="#3a4563" stroke="#64749c" stroke-width="1"/>`);
      lines.push(`<text x="${p.x1 + 8}" y="${p.y + 18}" fill="#8b9cc0" font-size="11">平台 F${p.floor} (y=${p.y})</text>`);
    }

    /* 軌道段（先畫底軌，再畫亮線） */
    for (const e of g.edges) {
      const a = g.nodes[e.from], b = g.nodes[e.to];
      const baseColor = e.trackColor ? colorMap[e.trackColor] : (e.color ? colorMap[e.color] : "#536285");
      const dash = e.overpass ? ' stroke-dasharray="10 6"' : (e.returnLock ? ' stroke-dasharray="6 4"' : "");
      lines.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${baseColor}" stroke-width="6" stroke-linecap="round"${dash} opacity="0.8"/>`);
      if (litSet.has(e.id)) {
        lines.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#ffe066" stroke-width="3.5" stroke-linecap="round"/>`);
      }
      if (e.isLoop) {
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        lines.push(`<circle cx="${mx + 22}" cy="${my}" r="18" fill="none" stroke="#a78bfa" stroke-width="3" stroke-dasharray="5 3"/>`);
      }
    }

    /* 節點 */
    for (const n of Object.values(g.nodes)) {
      if (n.kind === "station") {
        const fill = n.fake ? "#5a2230" : (n.isScenic ? "#1f5a44" : (n.subtype === "latch" ? "#5a4618" : "#223b5a"));
        const stroke = n.fake ? "#ff6b81" : (n.trackColor ? colorMap[n.trackColor] : "#7fc4ff");
        lines.push(`<rect x="${n.x - 56}" y="${n.y - 22}" width="112" height="44" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>`);
        lines.push(`<text x="${n.x}" y="${n.y - 3}" fill="#fff" font-size="12" text-anchor="middle" font-weight="bold">${esc(n.label)}</text>`);
        let sub = "";
        if (n.badgeLabel) sub = `${n.badgeLabel}｜${n.trackLabel}`;
        else if (n.city && ns.cities[n.city]) sub = `${ns.cities[n.city]} 號`;
        else if (n.isNew) sub = `新號 ${ns.newWhiteTower}`;
        else if (n.isOld) sub = `舊號 ${ns.oldWhiteTower}`;
        else if (n.isScenic) sub = `看新號 ${ns.newWhiteTower}`;
        if (sub) lines.push(`<text x="${n.x}" y="${n.y + 14}" fill="#d8e4ff" font-size="10" text-anchor="middle">${esc(sub)}</text>`);
      } else if (n.kind === "turntable") {
        lines.push(`<circle cx="${n.x}" cy="${n.y}" r="26" fill="#2c3554" stroke="#ffd166" stroke-width="3"/>`);
        lines.push(`<text x="${n.x}" y="${n.y + 4}" fill="#ffe7a0" font-size="11" text-anchor="middle" font-weight="bold">轉盤</text>`);
        lines.push(`<text x="${n.x}" y="${n.y + 40}" fill="#cbd5e1" font-size="11" text-anchor="middle">${esc(n.label)}</text>`);
      } else if (n.kind === "switch") {
        const mechObj = def.mechanisms.find(m => m.node === n.id);
        const fTag = mechObj ? ` (F${mechObj.floor})` : "";
        lines.push(`<polygon points="${n.x},${n.y - 18} ${n.x + 20},${n.y} ${n.x},${n.y + 18} ${n.x - 20},${n.y}" fill="#2b4560" stroke="#4cc9f0" stroke-width="2.5"/>`);
        lines.push(`<text x="${n.x}" y="${n.y + 4}" fill="#e0f7ff" font-size="10" text-anchor="middle">${esc(n.mech)}</text>`);
        lines.push(`<text x="${n.x}" y="${n.y - 24}" fill="#9fd8ff" font-size="10" text-anchor="middle">${esc(n.label + fTag)}</text>`);
      } else if (n.kind === "dock" || n.kind === "hub") {
        lines.push(`<rect x="${n.x - 36}" y="${n.y - 16}" width="72" height="32" rx="6" fill="#3a3358" stroke="#c8b6ff" stroke-width="2"/>`);
        lines.push(`<text x="${n.x}" y="${n.y + 4}" fill="#f3e8ff" font-size="11" text-anchor="middle">${esc(n.label)}</text>`);
      } else {
        lines.push(`<circle cx="${n.x}" cy="${n.y}" r="10" fill="#22c55e" stroke="#dcfce7" stroke-width="2"/>`);
        lines.push(`<text x="${n.x}" y="${n.y - 16}" fill="#bbf7d0" font-size="11" text-anchor="middle">${esc(n.label)}</text>`);
      }
    }

    /* 機關位置小標記 */
    for (const m of def.mechanisms) {
      if (["lever", "bell"].includes(m.type)) {
        const y = m.type === "lever" ? 86 : 104;
        lines.push(`<text x="${m.x}" y="${y}" fill="#fda4af" font-size="10" text-anchor="middle">${esc(m.type === "lever" ? "拉桿" : "回鈴")} F${m.floor}</text>`);
      }
    }

    lines.push(`</svg>`);
    return lines.join("\n");
  }

  function formatBoard(state) {
    const def = ROOM_DEFS[state.room];
    const lit = litSegments(state);
    const ns = getSet(state.setIndex);
    return `[${def.id} ${def.name} | ${ns.label} | ${def.destinationCount}站/${def.operableCount}機關 | 亮線:${lit.reason}]\n  節點路徑: ${lit.nodes.join(" -> ")}`;
  }

  return { toSvg, formatBoard };
};
if (typeof module === "object" && module.exports) module.exports = PuzzleRailsDraw;
else globalThis.PuzzleRailsDraw = PuzzleRailsDraw;
