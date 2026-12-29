"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const PuzzleStack = require("../puzzle-stack.js");
const PuzzleFrames = require("../puzzle-frames.js");
const PuzzleGiant = require("../puzzle-giant.js");
const Ch1Board = require("../ch1-board.js");

const ZONES = [
  ["stack", PuzzleStack, ["2", "3", "4", "5", "7", "8"]],
  ["frames", PuzzleFrames, ["2", "3", "4", "5", "7", "8"]],
  ["giant", PuzzleGiant, ["2", "3", "4", "5", "7", "8"]],
];

function findSolution(logic, roomId) {
  const start = logic.start(roomId);
  const key = s => JSON.stringify(logic.save(s));
  const seen = new Set([key(start)]);
  const queue = [{ state: start, path: [] }];
  while (queue.length && seen.size < 40000) {
    const cur = queue.shift();
    if (logic.solved(cur.state)) return cur.path;
    for (const act of logic.actions(cur.state)) {
      if (act.type === "use" && String(act.id).startsWith("reset")) continue;
      const next = logic.apply(cur.state, act);
      const k = key(next);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ state: next, path: [...cur.path, act] });
    }
  }
  throw new Error(`找不到解答：${roomId}`);
}

function checkInvariants(view, label) {
  assert.ok(Array.isArray(view.sourceLines) && view.sourceLines.length >= 1 && view.sourceLines.length <= 8,
    `${label} sourceLines 必須 1～8 行，實得 ${view.sourceLines?.length}`);
  assert.ok(view.highlight && typeof view.highlight.reason === "string", `${label} 缺 highlight.reason`);
  assert.ok(Array.from(view.highlight.reason).length <= 12,
    `${label} reason 超長（>12 字）：${view.highlight.reason}`);
  assert.ok(typeof view.html === "string" && view.html.includes("<!doctype html>"), `${label} html 結構不完整`);
  assert.doesNotMatch(view.html, /<script/i, `${label} 不可含 script`);
  assert.doesNotMatch(view.html, /https?:\/\//i, `${label} 不可外連`);
  assert.doesNotMatch(view.html, /href="\?\?\?"/i, `${label} 不可用 href="???"`);
  assert.doesNotMatch(view.html, /\baction=/i, `${label} 表單不可外送 action=`);
  assert.ok(Array.isArray(view.wallBlocks) && view.wallBlocks.length >= 1, `${label} 缺 wallBlocks`);
  for (const line of view.sourceLines) {
    assert.doesNotMatch(line, /href="\?\?\?"/i, `${label} 原始碼不可用 href="???"`);
  }
}

test("18 房沿真實通關路徑逐步驗證 Ch1Board.render 不變量", () => {
  for (const [zone, logic, rooms] of ZONES) {
    for (const r of rooms) {
      const sol = findSolution(logic, r);
      let state = logic.start(r);
      let prev = null;
      const initView = Ch1Board.render(zone, r, state, prev);
      checkInvariants(initView, `${zone}-${r} start`);
      assert.ok(Ch1Board.npcIntro(zone, r).length > 0, `${zone}-${r} 缺 NPC 一句話`);

      sol.forEach((act, idx) => {
        prev = state;
        state = logic.apply(state, act);
        const v = Ch1Board.render(zone, r, state, prev);
        checkInvariants(v, `${zone}-${r} step ${idx} ${act.type}:${act.id}`);
      });
      assert.equal(logic.solved(state), true, `${zone}-${r} 最終須已解開`);
      const finalView = Ch1Board.render(zone, r, state, prev);
      assert.equal(finalView.solved, true, `${zone}-${r} 石板須標示已解開`);
    }
  }
});

test("共識 v94 全部覆寫條件逐條驗證", () => {
  // 1. giant-7 工具袋不刻字，導覽列刻 <nav>
  assert.equal(Ch1Board.itemTag("giant", "7", "bag"), "");
  assert.equal(Ch1Board.carryTag("giant", "7", "bag"), "");
  const g7Init = Ch1Board.render("giant", "7", PuzzleGiant.start("7"));
  assert.match(g7Init.sourceLines[0], /<nav>/);
  assert.ok(Array.isArray(g7Init.tabs) && g7Init.tabs.length === 2);

  // 2. 缺角牌 cro.html + 模擬伺服器找不到，禁用 href="???"
  const chip = Ch1Board.renderBrokenLink();
  checkInvariants(chip, "frames-6 chip");
  assert.match(chip.sourceLines[0], /cro\.html/);
  assert.match(chip.html, /模擬：伺服器說找不到/);
  assert.equal(Ch1Board.itemTag("frames", "6", "chip"), 'href=\n"cro.html"');

  // 3. stack-4 每石固定文字；分在兩架與逆序放都照實顯示，且標明 ul 不再表示先後
  const s4Custom = {
    at: { one: "bridge-2", two: "stair-1", three: "bridge-1" },
    on: {},
    seen: {},
  };
  const s4View = Ch1Board.render("stack", "4", s4Custom);
  checkInvariants(s4View, "stack-4 split/reverse");
  assert.match(s4View.html, /<ol[^>]*><li>下骨<\/li><\/ol>/);
  assert.match(s4View.html, /<ul[^>]*><li>熄火<\/li><li>燒水<\/li><\/ul>/);
  assert.match(s4View.html, /不再表示「這是有先後的步驟」/);

  // 4. stack-8 只有一項景點（橋芯只有一顆）
  const s8Done = Ch1Board.render("stack", "8", {
    at: { wide: "split-left", half: "split-right", big: "base-slot", medium: "mid-slot", small: "top-slot", rack: "bridge-mount", dot: "bridge-core" },
    on: {},
    seen: {},
  });
  checkInvariants(s8Done, "stack-8 solved");
  assert.equal((s8Done.html.match(/<li[^>]*>觀景橋芯<\/li>/g) || []).length, 1);
  assert.equal((s8Done.html.match(/<li\b/g) || []).length, 1);

  // 5. frames-3 空框顯示「待放圖」，三張為瀑布／斷橋／扶手橋
  const f3Empty = Ch1Board.render("frames", "3", PuzzleFrames.start("3"));
  assert.match(f3Empty.html, /待放圖/);
  for (const [id, name, src] of [["fall", "瀑布", "waterfall.png"], ["broken", "斷橋", "broken.png"], ["rail", "扶手橋", "bridge.png"]]) {
    const v = Ch1Board.render("frames", "3", { at: { rail: "home:A", fall: "home:A", broken: "home:A", [id]: "frame" }, on: {}, seen: {} });
    checkInvariants(v, `frames-3 ${id}`);
    assert.ok(v.html.includes(name) && v.sourceLines[0].includes(src));
  }

  // 6. frames-5 左圖右守衛聽到的話；亮的銅吊燈、旺的火盆
  const f5 = Ch1Board.render("frames", "5", PuzzleFrames.start("5"));
  checkInvariants(f5, "frames-5");
  assert.match(f5.html, /守衛聽到的話/);
  assert.equal(f5.speech.length, 2);
  assert.equal(f5.speech[0].target, "亮的銅吊燈");
  assert.equal(f5.speech[1].target, "旺的火盆");

  // 7. frames-8 月牌固定在第四門，開鎖才啟用；召回牌原門同步失效
  const f8Locked = Ch1Board.render("frames", "8", {
    at: { moon: "door4", crow: "home:B", deer: "door2", bridgePic: "bridgeFrame", lampPic: "lampFrame", key: "pocket" },
    on: {},
    seen: {},
  });
  checkInvariants(f8Locked, "frames-8 locked");
  assert.match(f8Locked.html, /門1 失效/);
  assert.match(f8Locked.html, /門4 上鎖/);
  const f8Open = Ch1Board.render("frames", "8", {
    at: { moon: "door4", crow: "door3", deer: "home:C", bridgePic: "bridgeFrame", lampPic: "lampFrame", key: "lock4" },
    on: { door4: true },
    seen: {},
  });
  assert.match(f8Open.html, /門4 可連/);
  assert.match(f8Open.html, /門2 失效/);

  // 8. giant-3 數字必填、日徽選填；漏填必填指回該格並標明示範提示
  const g3Err = Ch1Board.render("giant", "3", {
    at: { body: "slot_body", gauge: "home:floor", gauge_alt: "home:floor", name: "home:floor" },
    on: {},
    seen: { firstError: { slot: "slot_gold_round", reason: "missing_required" } },
  });
  checkInvariants(g3Err, "giant-3 missing required");
  assert.match(g3Err.demoNotice, /示範提示：請填寫這一格/);
  assert.match(g3Err.html, /選填/);
  assert.match(g3Err.sourceLines.join("\n"), /<form>[\s\S]*required/);

  // 9. giant-4 足核冠對應 footer/main/header，拉繩後才逐一亮起
  const g4Unlit = Ch1Board.render("giant", "4", {
    at: { glyph_1: "slot_1", glyph_2: "slot_2", glyph_3: "slot_3", blank_1: "home:west", blank_2: "home:west" },
    on: {},
    seen: { birdLit: {} },
  });
  assert.doesNotMatch(g4Unlit.html, /地標已亮/);
  const g4One = Ch1Board.render("giant", "4", {
    at: { glyph_1: "slot_1", glyph_2: "slot_2", glyph_3: "slot_3", blank_1: "home:west", blank_2: "home:west" },
    on: {},
    seen: { birdLit: { slot_1: true } },
  });
  assert.match(g4One.html, /footer[\s\S]*地標已亮/);
  assert.doesNotMatch(g4One.html, /main[\s\S]*地標已亮/);

  // 10. giant-5 / giant-8 一次只指第一個錯處，標明「公所規定」；giant-8 無工具袋
  const g5Err = Ch1Board.render("giant", "5", {
    at: { g_2: "slot_1", g_3: "slot_2", g_5: "home:floor", n_ok: "home:floor", n_chip: "slot_3" },
    on: {},
    seen: { firstError: { slot: "slot_3", reason: "chipped" } },
  });
  assert.match(g5Err.html, /公所規定/);
  assert.match(g5Err.demoNotice, /公所規定/);
  const g8Err = Ch1Board.render("giant", "8", {
    at: { foot: "slot_foot", body: "slot_body", head: "slot_head", g_1: "pwr_foot", g_3: "pwr_head", g_4: "home:floor", n_ok: "pwr_body" },
    on: {},
    seen: { firstError: { slot: "pwr_foot", reason: "too_low" } },
  });
  assert.match(g8Err.html, /公所規定/);
  assert.doesNotMatch(g8Err.html, /工具袋/);
});

test("stack-3 全框擠同段錯誤態與 giant-2 錯序照寫順序渲染", () => {
  const s3Bad = Ch1Board.render("stack", "3", { at: { wide: "whole", half: "home:pile" }, on: {}, seen: {} });
  checkInvariants(s3Bad, "stack-3 whole");
  assert.equal(s3Bad.error, true);
  assert.match(s3Bad.html, /掉了一隻鐵鞋 誰偷吃滷蛋/);

  const g2Bad = Ch1Board.render("giant", "2", { at: { foot: "slot_head", body: "slot_body", head: "slot_foot" }, on: {}, seen: { wobble: ["slot_head", "slot_foot"] } });
  checkInvariants(g2Bad, "giant-2 wobble");
  assert.equal(g2Bad.error, true);
  assert.ok(g2Bad.sourceLines[0].startsWith("<footer>"));
  assert.ok(g2Bad.sourceLines[2].startsWith("<header>"));
});

test("Ch1Board 可於瀏覽器全域載入", () => {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ch1-board.js"), "utf8"), ctx);
  assert.equal(ctx.Ch1Board.itemTag("stack", "2", "big"), "<h1>");
  assert.equal(ctx.Ch1Board.itemTag("giant", "7", "bag"), "");
});
