"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const PuzzleStack = require("../js/puzzles/puzzle-stack.js");
const PuzzleFrames = require("../js/puzzles/puzzle-frames.js");
const PuzzleGiant = require("../js/puzzles/puzzle-giant.js");
const Ch1Board = require("../js/puzzles/ch1-board.js");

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
  assert.match(g4One.html, /<footer class="lit">[^<]*地標已亮[^<]*<\/footer>/);
  assert.doesNotMatch(g4One.html, /<main class="lit">/);
  assert.doesNotMatch(g4One.html, /<header class="lit">/);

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
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/puzzles/ch1-board.js"), "utf8"), ctx);
  assert.ok(ctx.Ch1Board.itemTag("stack", "2", "big") === "<h1>");
  assert.equal(ctx.Ch1Board.itemTag("giant", "7", "bag"), "");
});

test("真實語意 HTML（img/alt、header/main/footer、input type/required）與 closed 兄弟標籤", () => {
  for (const r of ["3", "5", "7", "8"]) {
    const sol = findSolution(PuzzleFrames, r);
    let st = PuzzleFrames.start(r);
    for (const a of sol) st = PuzzleFrames.apply(st, a);
    const v = Ch1Board.render("frames", r, st);
    assert.match(v.html, /<img\b[^>]*alt="/, `frames-${r} 右側須含真實 <img alt="...">`);
  }
  for (const r of ["2", "4", "8"]) {
    const sol = findSolution(PuzzleGiant, r);
    let st = PuzzleGiant.start(r);
    for (const a of sol) st = PuzzleGiant.apply(st, a);
    const v = Ch1Board.render("giant", r, st);
    assert.match(v.html, /<header\b/i, `giant-${r} 須含 <header>`);
    assert.match(v.html, /<main\b/i, `giant-${r} 須含 <main>`);
    assert.match(v.html, /<footer\b/i, `giant-${r} 須含 <footer>`);
    if (r === "8") {
      assert.match(v.sourceLines[0], /<header>.*<\/header>.*<main>.*<\/main>.*<footer>.*<\/footer>/, "giant-8 左側原碼須含完整閉合兄弟標籤");
    }
  }
  for (const r of ["3", "5", "8"]) {
    const st = PuzzleGiant.start(r);
    const v = Ch1Board.render("giant", r, st);
    assert.match(v.html, /<input\b[^>]*type="number"[^>]*required/i, `giant-${r} 須含 type="number" required`);
  }
  assert.match(Ch1Board.slotTag("giant", "3", "slot_gold_round"), /<input type="number" required>/);
  assert.match(Ch1Board.slotTag("giant", "5", "slot_1"), /<input type="number" required>/);
  assert.match(Ch1Board.slotTag("giant", "8", "pwr_body"), /<input type="text" required>/);
});

test("Must-Fix #5 & #6：巨人錯誤實值、第 8 房精確錯誤行號與差異突出", () => {
  // giant-3: 日徽放進圓槽再拉桿 -> wrong_shape，顯示「日徽」而非「3」／「必填欄不可空」
  let g3 = PuzzleGiant.start("3");
  g3 = PuzzleGiant.apply(g3, { type: "pick", id: "body" });
  g3 = PuzzleGiant.apply(g3, { type: "put", id: "slot_body" });
  g3 = PuzzleGiant.apply(g3, { type: "pick", id: "name" });
  g3 = PuzzleGiant.apply(g3, { type: "put", id: "slot_gold_round" });
  const g3Prev = g3;
  g3 = PuzzleGiant.apply(g3, { type: "use", id: "wake" });
  const g3View = Ch1Board.render("giant", "3", g3, g3Prev);
  assert.equal(g3.seen.firstError?.reason, "wrong_shape");
  assert.match(g3View.sourceLines[2], /value="日徽"/);
  assert.match(g3View.html, /型別與槽位不符/);
  assert.doesNotMatch(g3View.highlight.reason, /必填欄不可空/);

  // giant-8: 填 g_1 與 g_4、留空 pwr_body -> pwr_body missing_required 須突出第 4 行
  const g8 = {
    at: { foot: "slot_foot", body: "slot_body", head: "slot_head", g_1: "pwr_foot", g_4: "pwr_head", g_3: "home:mid", n_ok: "home:mid" },
    on: {},
    seen: { firstError: { slot: "pwr_body", reason: "missing_required" } },
  };
  const g8View = Ch1Board.render("giant", "8", g8);
  assert.equal(g8View.highlight.line, 4);
  assert.match(g8View.highlight.reason, /必填欄不可空/);
  assert.match(g8View.demoNotice, /請填寫這一格/);

  // stack-4: 放第 2、3 階分別突出對應 li 行（line 3 / line 4）
  const s4a = { at: { one: "stair-1", two: "home:pile", three: "home:pile" }, on: {}, seen: {} };
  const s4b = { at: { one: "stair-1", two: "stair-2", three: "home:pile" }, on: {}, seen: {} };
  const s4c = { at: { one: "stair-1", two: "stair-2", three: "stair-3" }, on: {}, seen: {} };
  assert.equal(Ch1Board.render("stack", "4", s4b, s4a).highlight.line, 3);
  assert.equal(Ch1Board.render("stack", "4", s4c, s4b).highlight.line, 4);
  assert.match(Ch1Board.render("stack", "4", s4c, s4b).html, /<li class="hl">熄火<\/li>/);

  // frames-8: 召回門二（deer）突出第 2 行，而非卡在燈畫
  const f8a = { at: { moon: "door4", crow: "door1", deer: "door2", bridgePic: "bridgeFrame", lampPic: "lampFrame", key: "pocket" }, on: {}, seen: {} };
  const f8b = { at: { moon: "door4", crow: "door1", deer: "home:B", bridgePic: "bridgeFrame", lampPic: "lampFrame", key: "pocket" }, on: {}, seen: {} };
  const f8v = Ch1Board.render("frames", "8", f8b, f8a);
  assert.equal(f8v.highlight.line, 2);
  assert.match(f8v.highlight.reason, /門2/);

  // giant-5: 放入徽記突出第 4 行，且僅 1 個 .hl
  const g5a = { at: { g_2: "slot_1", g_3: "slot_2", g_5: "home:floor", n_ok: "home:floor", n_chip: "home:floor" }, on: {}, seen: {} };
  const g5b = { at: { g_2: "slot_1", g_3: "slot_2", g_5: "home:floor", n_ok: "slot_3", n_chip: "home:floor" }, on: {}, seen: {} };
  const g5v = Ch1Board.render("giant", "5", g5b, g5a);
  assert.equal(g5v.highlight.line, 4);
  assert.match(g5v.html, /id="e"[^>]*class="req hl"/);
  assert.equal((g5v.html.match(/class="[^"]*\bhl\b[^"]*"/g) || []).length, 1);

  // MF#2: giant-5 左 5 右空（too_low）-> 顯示層應改報必填欄不可空，絕不誤報合計不足 5
  const g5Empty = Ch1Board.render("giant", "5", {
    at: { g_5: "slot_1", g_2: "home:floor", g_3: "home:floor", n_ok: "home:floor", n_chip: "home:floor" },
    on: {},
    seen: { firstError: { slot: "slot_2", reason: "too_low", needle: 5 } },
  });
  assert.match(g5Empty.highlight.reason, /必填欄不可空/);
  assert.doesNotMatch(g5Empty.html, /合計不足 5/);
  assert.match(g5Empty.demoNotice, /請填寫這一格/);

  // MF#2: giant-5 左放缺角日徽、右空、徽放 3 -> 只標紅第一個錯處（1 個 err / 1 個 bad-tag）
  const g5Multi = Ch1Board.render("giant", "5", {
    at: { n_chip: "slot_1", g_2: "home:floor", g_3: "slot_3", g_5: "home:floor", n_ok: "home:floor" },
    on: {},
    seen: { firstError: { slot: "slot_1", reason: "wrong_shape" } },
  });
  assert.equal((g5Multi.html.match(/class="[^"]*\berr\b[^"]*"/g) || []).length, 2); // input.err + p.err 說明
  assert.equal((g5Multi.html.match(/class="[^"]*\bbad-tag\b[^"]*"/g) || []).length, 1);
  assert.equal((g5Multi.html.match(/<input\b[^>]*class="[^"]*\berr\b/g) || []).length, 1);

  // MF#2: giant-3 人數正確而日徽槽放數字 -> 指向第 5 行（seal），不誤指第 3 行
  const g3Sq = Ch1Board.render("giant", "3", {
    at: { body: "slot_body", gauge: "slot_gold_round", gauge_alt: "slot_square", name: "home:floor" },
    on: {},
    seen: {},
  });
  assert.equal(g3Sq.highlight.line, 5);
  assert.equal((g3Sq.html.match(/<input\b[^>]*class="[^"]*\berr\b/g) || []).length, 1);

  // MF#3: giant-2 移開 head -> 原因顯示移開 <header> 且空槽亮 .hl；head 放 slot_foot 指第 3 行
  const g2Put = { at: { head: "slot_head", body: "home:floor", foot: "home:floor" }, on: {}, seen: {} };
  const g2Rem = { at: { head: "held", body: "home:floor", foot: "home:floor" }, on: {}, seen: {} };
  const g2RemV = Ch1Board.render("giant", "2", g2Rem, g2Put);
  assert.match(g2RemV.highlight.reason, /移開 <header>/);
  assert.match(g2RemV.html, /class="box hl"[^>]*>（上槽空）/);
  const g2Foot = Ch1Board.render("giant", "2", { at: { head: "slot_foot", body: "home:floor", foot: "home:floor" }, on: {}, seen: {} }, { at: { head: "held", body: "home:floor", foot: "home:floor" }, on: {}, seen: {} });
  assert.equal(g2Foot.highlight.line, 3);

  // MF#3: frames-8 開鎖第四門 -> 右側門4 可連帶 .hl
  const f8Lock = { at: { moon: "door4", crow: "door1", deer: "door3", bridgePic: "bridgeFrame", lampPic: "lampFrame", key: "pocket" }, on: {}, seen: {} };
  const f8Unlock = { at: { moon: "door4", crow: "door1", deer: "door3", bridgePic: "bridgeFrame", lampPic: "lampFrame", key: "lock4" }, on: { door4: true }, seen: {} };
  const f8UnlockV = Ch1Board.render("frames", "8", f8Unlock, f8Lock);
  assert.equal(f8UnlockV.highlight.line, 4);
  assert.match(f8UnlockV.html, /class="badge ok-tag hl"[^>]*>門4 可連/);
});

test("Astra R3 MF#2 & MF#5：巨人 3/5/8 成功高亮 button.hl、疊石 5/7/8 移除路徑與疊石 4 高度", () => {
  const countHl = html => (html.match(/class="[^"]*\bhl\b[^"]*"/g) || []).length;

  // 巨人 3/5/8 解開態：hl.part === "wake" 且右側恰 1 個 .hl 且是 button.hl
  for (const r of ["3", "5", "8"]) {
    const sol = findSolution(PuzzleGiant, r);
    let st = PuzzleGiant.start(r);
    let prev = null;
    for (const a of sol) { prev = st; st = PuzzleGiant.apply(st, a); }
    const v = Ch1Board.render("giant", r, st, prev);
    assert.equal(v.solved, true, `giant-${r} 須已解開`);
    assert.equal(v.highlight.part, "wake", `giant-${r} 須指向 wake`);
    assert.equal(countHl(v.html), 1, `giant-${r} 解開態右側須恰 1 個 .hl`);
    assert.match(v.html, /<button\b[^>]*class="hl"/, `giant-${r} 解開態須高亮 button.hl`);
  }

  // 疊石 5：移開 top-left 與 top-right 後，左右都指向原班別並保留佔位註解
  const s5LeftPut = { at: { big: "base-slot", left: "mid-left", small: "top-left", right: "home:pile" }, on: {}, seen: {} };
  const s5LeftRem = { at: { big: "base-slot", left: "mid-left", small: "home:pile", right: "home:pile" }, on: {}, seen: {} };
  const s5LeftV = Ch1Board.render("stack", "5", s5LeftRem, s5LeftPut);
  assert.equal(s5LeftV.highlight.line, 3);
  assert.match(s5LeftV.sourceLines[2], /已移開 <h3>/);
  assert.equal(countHl(s5LeftV.html), 1);
  assert.match(s5LeftV.html, /class="note hl">（左班已移開 &lt;h3&gt;）/);

  const s5RightPut = { at: { big: "base-slot", left: "mid-left", right: "mid-right", small: "top-right" }, on: {}, seen: {} };
  const s5RightRem = { at: { big: "base-slot", left: "mid-left", right: "mid-right", small: "home:pile" }, on: {}, seen: {} };
  const s5RightV = Ch1Board.render("stack", "5", s5RightRem, s5RightPut);
  assert.equal(s5RightV.highlight.line, 4);
  assert.match(s5RightV.sourceLines[3], /已移開 <h3>/);
  assert.equal(countHl(s5RightV.html), 1);
  assert.match(s5RightV.html, /class="note hl">（右班已移開 &lt;h3&gt;）/);

  // 疊石 7：拆下 mount、移開 stair-3、移開 bridge-1
  const s7MountPut = { at: { one: "stair-1", two: "stair-2", three: "home:pile", rack: "mount", dot: "home:pile" }, on: {}, seen: {} };
  const s7MountRem = { at: { one: "stair-1", two: "stair-2", three: "home:pile", rack: "home:pile", dot: "home:pile" }, on: {}, seen: {} };
  const s7MountV = Ch1Board.render("stack", "7", s7MountRem, s7MountPut);
  assert.equal(s7MountV.highlight.line, 4);
  assert.equal(s7MountV.highlight.reason, "移開 <ul>");
  assert.match(s7MountV.sourceLines[3], /已拆下子清單 <ul>/);
  assert.equal(countHl(s7MountV.html), 1);
  assert.equal((s7MountV.html.match(/<li\b/g) || []).length, 2);

  const s7S3Put = { at: { one: "stair-1", two: "stair-2", three: "stair-3", rack: "home:pile", dot: "home:pile" }, on: {}, seen: {} };
  const s7S3Rem = { at: { one: "stair-1", two: "stair-2", three: "home:pile", rack: "home:pile", dot: "home:pile" }, on: {}, seen: {} };
  const s7S3V = Ch1Board.render("stack", "7", s7S3Rem, s7S3Put);
  assert.equal(s7S3V.highlight.line, 4);
  assert.equal(s7S3V.highlight.reason, "移開 <li>");
  assert.match(s7S3V.sourceLines[3], /已移開第三項 <li>/);
  assert.equal(countHl(s7S3V.html), 1);
  assert.equal((s7S3V.html.match(/<li\b/g) || []).length, 2);

  const s7B1Put = { at: { one: "stair-1", two: "stair-2", three: "home:pile", rack: "mount", dot: "bridge-1" }, on: {}, seen: {} };
  const s7B1Rem = { at: { one: "stair-1", two: "stair-2", three: "home:pile", rack: "mount", dot: "home:pile" }, on: {}, seen: {} };
  const s7B1V = Ch1Board.render("stack", "7", s7B1Rem, s7B1Put);
  assert.equal(s7B1V.highlight.line, 4);
  assert.equal(s7B1V.highlight.reason, "移開 <li>");
  assert.equal(countHl(s7B1V.html), 1);
  assert.match(s7B1V.html, /class="note hl">（子清單已移開 &lt;li&gt;）/);
  assert.equal((s7B1V.html.match(/<li\b/g) || []).length, 2);

  // 疊石 8：移開 top-slot、bridge-mount、bridge-core（零假 li）
  const s8TopPut = { at: { wide: "split-left", half: "split-right", big: "base-slot", medium: "mid-slot", small: "top-slot", rack: "home:pile", dot: "home:pile" }, on: {}, seen: {} };
  const s8TopRem = { at: { wide: "split-left", half: "split-right", big: "base-slot", medium: "mid-slot", small: "home:pile", rack: "home:pile", dot: "home:pile" }, on: {}, seen: {} };
  const s8TopV = Ch1Board.render("stack", "8", s8TopRem, s8TopPut);
  assert.equal(s8TopV.highlight.line, 5);
  assert.equal(s8TopV.highlight.reason, "移開 <h3>");
  assert.match(s8TopV.sourceLines[4], /已移開 <h3>/);
  assert.equal(countHl(s8TopV.html), 1);

  const s8MPut = { at: { wide: "split-left", half: "split-right", big: "base-slot", medium: "mid-slot", small: "top-slot", rack: "bridge-mount", dot: "home:pile" }, on: {}, seen: {} };
  const s8MRem = { at: { wide: "split-left", half: "split-right", big: "base-slot", medium: "mid-slot", small: "top-slot", rack: "home:pile", dot: "home:pile" }, on: {}, seen: {} };
  const s8MV = Ch1Board.render("stack", "8", s8MRem, s8MPut);
  assert.equal(s8MV.highlight.line, 6);
  assert.equal(s8MV.highlight.reason, "移開 <ul>");
  assert.match(s8MV.sourceLines[5], /已移開 <ul>/);
  assert.equal(countHl(s8MV.html), 1);

  const s8CPut = { at: { wide: "split-left", half: "split-right", big: "base-slot", medium: "mid-slot", small: "top-slot", rack: "bridge-mount", dot: "bridge-core" }, on: {}, seen: {} };
  const s8CRem = { at: { wide: "split-left", half: "split-right", big: "base-slot", medium: "mid-slot", small: "top-slot", rack: "bridge-mount", dot: "home:pile" }, on: {}, seen: {} };
  const s8CV = Ch1Board.render("stack", "8", s8CRem, s8CPut);
  assert.equal(s8CV.highlight.line, 6);
  assert.equal(s8CV.highlight.reason, "移開 <li>");
  assert.equal(countHl(s8CV.html), 1);
  assert.equal((s8CV.html.match(/<li\b/g) || []).length, 0);
  assert.match(s8CV.html, /class="note hl">（&lt;ul&gt; 已移開 &lt;li&gt;）/);

  // 疊石 2、3、4 移除路徑（Astra R4 P1-02）
  const s2Put = { at: { big: "base-slot", medium: "mid-slot", small: "home:pile" }, on: {}, seen: {} };
  const s2Rem = { at: { big: "base-slot", medium: "home:pile", small: "home:pile" }, on: {}, seen: {} };
  const s2V = Ch1Board.render("stack", "2", s2Rem, s2Put);
  assert.equal(s2V.highlight.line, 2);
  assert.equal(s2V.highlight.reason, "移開 <h2>");
  assert.match(s2V.sourceLines[1], /已移開 <h2>/);
  assert.equal(countHl(s2V.html), 1);
  assert.match(s2V.html, /class="note hl">（已移開 &lt;h2&gt;）/);

  const s3Put = { at: { wide: "split-left", half: "split-right" }, on: {}, seen: {} };
  const s3Rem = { at: { wide: "home:pile", half: "split-right" }, on: {}, seen: {} };
  const s3V = Ch1Board.render("stack", "3", s3Rem, s3Put);
  assert.equal(s3V.highlight.line, 1);
  assert.equal(s3V.highlight.reason, "移開 <p>");
  assert.match(s3V.sourceLines[0], /已移開左 <p>/);
  assert.equal(countHl(s3V.html), 1);
  assert.match(s3V.html, /class="note hl">（已移開左段 &lt;p&gt;）/);
  const s3AllEmpty = Ch1Board.render("stack", "3", { at: { wide: "home:pile", half: "home:pile" }, on: {}, seen: {} }, { at: { wide: "whole", half: "home:pile" }, on: {}, seen: {} });
  assert.equal(s3AllEmpty.highlight.line, 1);
  assert.equal(s3AllEmpty.highlight.reason, "移開 <p>");
  assert.equal(countHl(s3AllEmpty.html), 1);

  const s4Put = { at: { one: "stair-1", two: "stair-2", three: "home:pile" }, on: {}, seen: {} };
  const s4Rem = { at: { one: "stair-1", two: "home:pile", three: "home:pile" }, on: {}, seen: {} };
  const s4V = Ch1Board.render("stack", "4", s4Rem, s4Put);
  assert.equal(s4V.highlight.line, 3);
  assert.equal(s4V.highlight.reason, "移開 <li>");
  assert.match(s4V.sourceLines[2], /已移開 <li>/);
  assert.equal(countHl(s4V.html), 1);
  assert.equal((s4V.html.match(/<li\b/g) || []).length, 1);
  assert.ok(s4V.frameHeight >= 280, `stack-4 移除態 frameHeight 過小：${s4V.frameHeight}`);

  // 疊石 7 子清單逐槽獨立行號（Astra R5 必修 2）
  const s7BothPut = { at: { one: "stair-1", two: "stair-2", three: "bridge-1", rack: "mount", dot: "bridge-2" }, on: {}, seen: {} };
  const s7Sub2Rem = { at: { one: "stair-1", two: "stair-2", three: "bridge-1", rack: "mount", dot: "home:pile" }, on: {}, seen: {} };
  const s7Sub2V = Ch1Board.render("stack", "7", s7Sub2Rem, s7BothPut);
  assert.equal(s7Sub2V.highlight.line, 5);
  assert.equal(s7Sub2V.highlight.reason, "移開 <li>");
  assert.equal(s7Sub2V.sourceLines[3], "    <li>掃把</li>");
  assert.equal(s7Sub2V.sourceLines[4], "    <!-- 已移開 <li> -->");
  assert.equal(countHl(s7Sub2V.html), 1);
  assert.equal((s7Sub2V.html.match(/<li\b/g) || []).length, 3);
  assert.ok(s7Sub2V.sourceLines.length <= 8, `stack-7 行數超限：${s7Sub2V.sourceLines.length}`);

  const s7Sub1After = { at: { one: "stair-1", two: "stair-2", three: "home:pile", rack: "mount", dot: "home:pile" }, on: {}, seen: {} };
  const s7Sub1AfterV = Ch1Board.render("stack", "7", s7Sub1After, s7Sub2Rem);
  assert.equal(s7Sub1AfterV.highlight.line, 4);
  assert.equal(s7Sub1AfterV.highlight.reason, "移開 <li>");
  assert.equal(s7Sub1AfterV.sourceLines[3], "    <!-- 已移開 <li> -->");
  assert.equal(countHl(s7Sub1AfterV.html), 1);
  assert.equal((s7Sub1AfterV.html.match(/<li\b/g) || []).length, 2);

  const s7Sub1Keep2 = { at: { one: "stair-1", two: "stair-2", three: "home:pile", rack: "mount", dot: "bridge-2" }, on: {}, seen: {} };
  const s7Sub1Keep2V = Ch1Board.render("stack", "7", s7Sub1Keep2, s7BothPut);
  assert.equal(s7Sub1Keep2V.highlight.line, 4);
  assert.equal(s7Sub1Keep2V.highlight.reason, "移開 <li>");
  assert.equal(s7Sub1Keep2V.sourceLines[3], "    <!-- 已移開 <li> -->");
  assert.equal(s7Sub1Keep2V.sourceLines[4], "    <li>水桶</li>");
  assert.equal(countHl(s7Sub1Keep2V.html), 1);
  assert.equal((s7Sub1Keep2V.html.match(/<li\b/g) || []).length, 3);

  // 疊石 8：初始全框拆除（抱起 home:off 與放回石堆 home:pile，Astra R5 必修 1）
  const s8Init = { at: { wide: "whole", half: "home:pile", big: "home:pile", medium: "home:pile", small: "home:pile", rack: "home:pile", dot: "home:pile" }, on: {}, seen: {} };
  for (const dst of ["home:off", "home:pile"]) {
    const s8WhRem = { at: { ...s8Init.at, wide: dst }, on: {}, seen: {} };
    const s8WhV = Ch1Board.render("stack", "8", s8WhRem, s8Init);
    assert.equal(s8WhV.highlight.line, 1);
    assert.equal(s8WhV.highlight.reason, "移開 <p>");
    assert.match(s8WhV.sourceLines[0], /已拆下全框 <p>/);
    assert.equal(countHl(s8WhV.html), 1);
    assert.ok(!s8WhV.html.includes("全框壓住石座"), `dst=${dst} 右側不可仍顯示全框壓住石座`);
    assert.match(s8WhV.html, /class="note hl">/);
  }
  // 疊石 8 單段與拆空重進（Astra R6 P1，符合 puzzle-stack.js:227 真實可達規則）
  const s8Empty = { at: { ...s8Init.at, wide: "home:pile" }, on: {}, seen: {} };
  const s8EmptyReopen = Ch1Board.render("stack", "8", s8Empty, null);
  assert.equal(s8EmptyReopen.wallBlocks[0].text, "待放兩段 p");
  assert.equal(s8EmptyReopen.wallBlocks[0].err, false);
  assert.notEqual(s8EmptyReopen.highlight.part, "whole");
  assert.ok(!s8EmptyReopen.sourceLines.join("\n").includes("全框壓住石座"));
  assert.ok(!s8EmptyReopen.html.includes("全框壓住石座"));

  const s8Left = { at: { ...s8Init.at, wide: "split-left" }, on: {}, seen: {} };
  for (const prev of [s8Empty, null]) {
    const v = Ch1Board.render("stack", "8", s8Left, prev);
    assert.equal(v.wallBlocks[0].text, "左段已放・補右段 p");
    assert.equal(v.highlight.part, "split-left");
    assert.equal(v.highlight.line, 1);
    assert.ok(!v.highlight.reason.includes("全框"), `單左段 reason 不應提全框：${v.highlight.reason}`);
    assert.equal(countHl(v.html), 1);
  }

  const s8Right = { at: { ...s8Init.at, wide: "home:pile", half: "split-right" }, on: {}, seen: {} };
  for (const prev of [s8Empty, null]) {
    const v = Ch1Board.render("stack", "8", s8Right, prev);
    assert.equal(v.wallBlocks[0].text, "右段已放・補左段 p");
    assert.equal(v.highlight.part, "split-right");
    assert.equal(v.highlight.line, 1);
    assert.ok(!v.highlight.reason.includes("全框"), `單右段 reason 不應提全框：${v.highlight.reason}`);
    assert.equal(countHl(v.html), 1);
  }

  const s8Both = { at: { ...s8Init.at, wide: "split-left", half: "split-right" }, on: {}, seen: {} };
  const s8RemLeft = Ch1Board.render("stack", "8", s8Right, s8Both);
  assert.equal(s8RemLeft.highlight.line, 1);
  assert.equal(s8RemLeft.highlight.reason, "移開 <p>");
  assert.match(s8RemLeft.sourceLines[0], /已移開 <p>/);
  assert.equal(s8RemLeft.wallBlocks[0].text, "右段已放・補左段 p");
  assert.equal(countHl(s8RemLeft.html), 1);

  const s8RemRight = Ch1Board.render("stack", "8", s8Left, s8Both);
  assert.equal(s8RemRight.highlight.line, 2);
  assert.equal(s8RemRight.highlight.reason, "移開 <p>");
  assert.match(s8RemRight.sourceLines[1], /已移開 <p>/);
  assert.equal(s8RemRight.wallBlocks[0].text, "左段已放・補右段 p");
  assert.equal(countHl(s8RemRight.html), 1);

  // 疊石 8 全可達狀態重進不變量檢查（prev = null）
  const s8Queue = [PuzzleStack.start("8")];
  const s8Seen = new Set();
  const s8AtSeen = new Set();
  let s8Checked = 0, seenH1 = false, seenH2 = false, seenMount = false;
  while (s8Queue.length) {
    const cur = s8Queue.shift();
    const fullKey = JSON.stringify([cur.island, cur.hold, Object.entries(cur.at).sort()]);
    if (s8Seen.has(fullKey)) continue;
    s8Seen.add(fullKey);
    const normAt = {};
    for (const [k, loc] of Object.entries(cur.at)) normAt[k] = loc.startsWith("home:") ? "home:pile" : loc;
    if (cur.hold) normAt[cur.hold] = "home:pile";
    const atKey = JSON.stringify(Object.entries(normAt).sort());
    if (!s8AtSeen.has(atKey)) {
      s8AtSeen.add(atKey);
      const v = Ch1Board.render("stack", "8", { at: normAt, on: cur.on, seen: {} }, null);
      s8Checked++;
      assert.ok(v.sourceLines.length <= 8, `stack-8 重進 ${atKey} 行數超過 8`);
      const values = Object.values(normAt);
      const hasWhole = values.includes("whole");
      const hasL = values.includes("split-left");
      const hasR = values.includes("split-right");
      const hasH1 = values.includes("base-slot");
      const hasH2 = values.includes("mid-slot");
      const hasH3 = values.includes("top-slot");
      const hasM = values.includes("bridge-mount");
      const hasCore = values.includes("bridge-core");
      const hasNonWhole = values.some(loc => loc !== "whole" && !loc.startsWith("home:"));
      assert.ok(Array.from(v.highlight.reason).length <= 12, `stack-8 重進 ${atKey} reason 超過 12 字：${v.highlight.reason}`);
      assert.doesNotMatch(v.highlight.reason, /<[^>]*$/, `stack-8 重進 ${atKey} reason 截斷 HTML 標籤：${v.highlight.reason}`);
      if (hasH1 && !hasH2 && !hasH3 && !hasM && !hasCore) {
        seenH1 = true;
        assert.equal(v.highlight.reason, "已有<h1>，補<h2>");
      }
      if (hasH2 && !hasH3 && !hasM && !hasCore) {
        seenH2 = true;
        assert.equal(v.highlight.reason, "已有<h2>，補<h3>");
      }
      if (hasM && !hasCore) {
        seenMount = true;
        assert.equal(v.highlight.reason, "已掛<ul>，補<li>");
      }
      if (!hasWhole) {
        assert.ok(!v.wallBlocks[0].text.includes("全框壓住石座"), `stack-8 重進 ${atKey} wallBlocks 仍寫全框壓住石座`);
        assert.ok(!v.html.includes("全框壓住石座"), `stack-8 重進 ${atKey} html 仍寫全框壓住石座`);
        assert.notEqual(v.highlight.part, "whole", `stack-8 重進 ${atKey} highlight.part 錯指 whole`);
        assert.ok(!v.highlight.reason.includes("先拆全框"), `stack-8 重進 ${atKey} reason 仍寫先拆全框：${v.highlight.reason}`);
      }
      if ((hasL && !hasR) || (!hasL && hasR)) {
        assert.match(v.wallBlocks[0].text, hasL ? /補右段/ : /補左段/, `stack-8 重進 ${atKey} 單段提示錯誤：${v.wallBlocks[0].text}`);
      }
      if (hasNonWhole) {
        assert.equal(countHl(v.html), 1, `stack-8 重進 ${atKey} 須剛好 1 個 .hl`);
        assert.ok(v.highlight.line >= 1 && v.highlight.line <= v.sourceLines.length, `stack-8 重進 ${atKey} 行號越界`);
      }
    }
    if (s8Seen.size > 4000) break;
    for (const act of PuzzleStack.actions(cur)) {
      const next = PuzzleStack.apply(cur, act);
      const nk = JSON.stringify([next.island, next.hold, Object.entries(next.at).sort()]);
      if (!s8Seen.has(nk)) s8Queue.push(next);
    }
  }
  assert.ok(s8Checked >= 20, `stack-8 可達盤面數過少：${s8Checked}`);
  assert.ok(seenH1 && seenH2 && seenMount, `stack-8 掃描未涵蓋全部關鍵狀態：${JSON.stringify({ seenH1, seenH2, seenMount })}`);

  // 明確驗證大石／中石／橋架就位後重進之完整 12 字提示（Astra R7 P1）
  const s8H1V = Ch1Board.render("stack", "8", { at: { ...s8Both.at, big: "base-slot" }, on: {}, seen: {} }, null);
  assert.equal(s8H1V.highlight.reason, "已有<h1>，補<h2>");
  const s8H2V = Ch1Board.render("stack", "8", { at: { ...s8Both.at, big: "base-slot", medium: "mid-slot" }, on: {}, seen: {} }, null);
  assert.equal(s8H2V.highlight.reason, "已有<h2>，補<h3>");
  const s8MountV = Ch1Board.render("stack", "8", { at: { ...s8Both.at, big: "base-slot", medium: "mid-slot", small: "top-slot", rack: "bridge-mount" }, on: {}, seen: {} }, null);
  assert.equal(s8MountV.highlight.reason, "已掛<ul>，補<li>");

  // 全 6 疊石房單步移除不變量掃描（Astra R5 必修 3）
  const remCases = [
    ["2", { big: "base-slot", medium: "mid-slot", small: "top-slot" }, "small", 0],
    ["2", { big: "base-slot", medium: "mid-slot", small: "home:pile" }, "medium", 0],
    ["2", { big: "base-slot", medium: "home:pile", small: "home:pile" }, "big", 0],
    ["3", { wide: "whole", half: "home:pile" }, "wide", 0],
    ["3", { wide: "split-left", half: "split-right" }, "wide", 0],
    ["3", { wide: "split-left", half: "split-right" }, "half", 0],
    ["4", { one: "stair-1", two: "stair-2", three: "stair-3" }, "two", 2],
    ["4", { one: "stair-1", two: "stair-2", three: "stair-3" }, "three", 2],
    ["5", { big: "base-slot", left: "mid-left", right: "mid-right", small: "top-left" }, "small", 0],
    ["5", { big: "base-slot", left: "mid-left", right: "mid-right", small: "top-right" }, "small", 0],
    ["5", { big: "base-slot", left: "mid-left", right: "mid-right", small: "home:pile" }, "left", 0],
    ["7", { one: "stair-1", two: "stair-2", three: "stair-3", rack: "mount", dot: "bridge-2" }, "three", 3],
    ["7", { one: "stair-1", two: "stair-2", three: "bridge-1", rack: "mount", dot: "bridge-2" }, "dot", 3],
    ["7", { one: "stair-1", two: "stair-2", three: "bridge-1", rack: "mount", dot: "bridge-2" }, "three", 3],
    ["7", { one: "stair-1", two: "stair-2", three: "home:pile", rack: "mount", dot: "home:pile" }, "rack", 2],
    ["8", { wide: "whole", half: "home:pile", big: "home:pile", medium: "home:pile", small: "home:pile", rack: "home:pile", dot: "home:pile" }, "wide", 0],
    ["8", { wide: "split-left", half: "split-right", big: "base-slot", medium: "mid-slot", small: "top-slot", rack: "bridge-mount", dot: "bridge-core" }, "dot", 0],
    ["8", { wide: "split-left", half: "split-right", big: "base-slot", medium: "mid-slot", small: "top-slot", rack: "bridge-mount", dot: "home:pile" }, "rack", 0],
    ["8", { wide: "split-left", half: "split-right", big: "base-slot", medium: "mid-slot", small: "top-slot", rack: "home:pile", dot: "home:pile" }, "small", 0],
  ];
  for (const [room, baseAt, remId, expLi] of remCases) {
    const prev = { at: { ...baseAt }, on: {}, seen: {} };
    const next = { at: { ...baseAt, [remId]: "home:pile" }, on: {}, seen: {} };
    const v = Ch1Board.render("stack", room, next, prev);
    assert.ok(v.sourceLines.length <= 8, `stack-${room} 移除 ${remId} 行數超過 8：${v.sourceLines.length}`);
    const hlLine = v.sourceLines[v.highlight.line - 1] || "";
    assert.match(hlLine, /<!--.*(已移開|已拆下)/, `stack-${room} 移除 ${remId} 高亮行須為移除註解，實際：${hlLine}`);
    assert.equal(countHl(v.html), 1, `stack-${room} 移除 ${remId} 須剛好 1 個 .hl`);
    assert.equal((v.html.match(/<li\b/g) || []).length, expLi, `stack-${room} 移除 ${remId} 真實 <li> 數量不符`);
  }

  // 疊石 4 frameHeight 至少 245px（修復 667×375 裁切）
  const s4 = Ch1Board.render("stack", "4", PuzzleStack.start("4"));
  assert.ok(s4.frameHeight >= 245, `stack-4 frameHeight 過小：${s4.frameHeight}`);
});

test("Astra R8 回歸：diffHighlight 零截斷、零屬性片段與全 18 房 reason 不變量", () => {
  const RAW_ID_RE = /\b(crow|deer|moon|chip|fall|broken|rail|doorPic|ladder|litLamp|darkLamp|fire|ladderWords|bridgePic|lampPic|bag|key|slot_\d)\b/;
  const assertReason = (view, label) => {
    const reason = view.highlight?.reason ?? "";
    const len = Array.from(reason).length;
    assert.ok(len >= 1 && len <= 12, `${label} reason 長度異常（${len}）：${reason}`);
    assert.equal((reason.match(/"/g) || []).length % 2, 0, `${label} reason 雙引號不成對：${reason}`);
    assert.doesNotMatch(reason, /<[^>]*$/, `${label} reason 截斷 HTML 標籤：${reason}`);
    assert.doesNotMatch(reason, /\b(href|src|alt)=/, `${label} reason 混入原始屬性：${reason}`);
    assert.doesNotMatch(reason, RAW_ID_RE, `${label} reason 混入原始英文 ID：${reason}`);
  };

  // Astra R8 四條重現路徑＋frames-8 moon/key＋giant-7 bag＋giant-4 lit
  const f2Start = PuzzleFrames.start("2");
  const f2Held = { ...f2Start, at: { ...f2Start.at, crow: "held" } };
  assert.equal(Ch1Board.render("frames", "2", f2Held, f2Start).highlight.reason, "抱起鴉島門牌");
  assert.equal(Ch1Board.render("frames", "2", f2Start, f2Held).highlight.reason, "放下鴉島門牌");

  const f3Base = PuzzleFrames.start("3");
  const f3FallOn = { ...f3Base, at: { ...f3Base.at, fall: "frame" } };
  const f3FallHeld = { ...f3Base, at: { ...f3Base.at, fall: "held" } };
  assert.equal(Ch1Board.render("frames", "3", f3FallHeld, f3FallOn).highlight.reason, "移開瀑布畫");
  assert.equal(Ch1Board.render("frames", "3", f3Base, f3FallHeld).highlight.reason, "放下瀑布畫");

  const f5Ready = { at: { litLamp: "card1", darkLamp: "home:A", fire: "home:A", ladderWords: "home:A" }, on: {}, seen: {} };
  const f5Held = { at: { ...f5Ready.at, ladderWords: "held" }, on: {}, seen: {} };
  assert.equal(Ch1Board.render("frames", "5", f5Held, f5Ready).highlight.reason, "抱起石階牌");
  assert.equal(Ch1Board.render("frames", "5", f5Ready, f5Held).highlight.reason, "放下石階牌");

  const f7Base = PuzzleFrames.start("7");
  const f7DoorHeld = { ...f7Base, at: { ...f7Base.at, doorPic: "held" } };
  assert.equal(Ch1Board.render("frames", "7", f7DoorHeld, f7Base).highlight.reason, "抱起門畫");
  assert.equal(Ch1Board.render("frames", "7", f7Base, f7DoorHeld).highlight.reason, "放下門畫");

  const f8Base = PuzzleFrames.start("8");
  const f8MoonOnB = { ...f8Base, at: { ...f8Base.at, moon: "home:B" } };
  const f8MoonHeld = { ...f8Base, at: { ...f8Base.at, moon: "held" } };
  assert.equal(Ch1Board.render("frames", "8", f8MoonHeld, f8Base).highlight.reason, "門4牌已撤下");
  assert.equal(Ch1Board.render("frames", "8", f8MoonHeld, f8MoonOnB).highlight.reason, "抱起月島門牌");
  assert.equal(Ch1Board.render("frames", "8", f8MoonOnB, f8MoonHeld).highlight.reason, "放下月島門牌");
  const f8KeyHeld = { ...f8Base, at: { ...f8Base.at, key: "held" } };
  const f8KeyPocket = { ...f8Base, at: { ...f8Base.at, key: "pocket" } };
  assert.equal(Ch1Board.render("frames", "8", f8KeyPocket, f8Base).highlight.reason, "收到鑰匙");
  assert.equal(Ch1Board.render("frames", "8", f8Base, f8KeyHeld).highlight.reason, "放下鑰匙");

  const g7Base = PuzzleGiant.start("7");
  const g7BagHeld = { ...g7Base, at: { ...g7Base.at, bag: "held" } };
  assert.equal(Ch1Board.render("giant", "7", g7BagHeld, g7Base).highlight.reason, "工具袋非標籤");
  assert.equal(Ch1Board.render("giant", "7", g7Base, g7BagHeld).highlight.reason, "放下工具袋");

  const g4Lit0 = { at: { glyph_1: "slot_1", glyph_2: "home:west", glyph_3: "home:west", blank_1: "home:west", blank_2: "home:west" }, on: {}, seen: { birdLit: {} } };
  const g4Lit1 = { ...g4Lit0, seen: { birdLit: { slot_1: true } } };
  assert.equal(Ch1Board.render("giant", "4", g4Lit1, g4Lit0).highlight.reason, "點亮地標");

  // 全 18 房（含 frames-6）初始態＋所有物件 pick／drop＋所有合法槽位 remove／put 掃描
  const LEGAL_SLOTS = {
    stack: {
      "2": { big: ["base-slot"], medium: ["mid-slot"], small: ["top-slot"] },
      "3": { wide: ["whole", "split-left"], half: ["split-right"] },
      "4": { one: ["stair-1", "stair-2", "stair-3", "bridge-1", "bridge-2", "bridge-3"], two: ["stair-1", "stair-2", "stair-3", "bridge-1", "bridge-2", "bridge-3"], three: ["stair-1", "stair-2", "stair-3", "bridge-1", "bridge-2", "bridge-3"] },
      "5": { big: ["base-slot"], left: ["mid-left", "mid-right"], right: ["mid-left", "mid-right"], small: ["top-left", "top-right"] },
      "7": { one: ["stair-1", "stair-2", "stair-3"], two: ["stair-1", "stair-2", "stair-3"], three: ["stair-1", "stair-2", "stair-3", "bridge-1", "bridge-2"], rack: ["mount"], dot: ["bridge-1", "bridge-2"] },
      "8": { wide: ["whole", "split-left"], half: ["split-right"], big: ["base-slot"], medium: ["mid-slot"], small: ["top-slot"], rack: ["bridge-mount"], dot: ["bridge-core"] },
    },
    frames: {
      "2": { crow: ["door1", "door2"], deer: ["door1", "door2"] },
      "3": { fall: ["frame"], broken: ["frame"], rail: ["frame"] },
      "4": { crow: ["door1", "door2", "door3"], deer: ["door1", "door2", "door3"], key: ["gate"] },
      "5": { litLamp: ["card1", "card2"], darkLamp: ["card1", "card2"], fire: ["card1", "card2"], ladderWords: ["card1", "card2"] },
      "7": { doorPic: ["wallL", "stairs", "wallU"], fall: ["wallL", "stairs", "wallU"], ladder: ["wallL", "stairs", "wallU"], key: ["gate"] },
      "8": { crow: ["door1", "door2", "door3", "door4"], deer: ["door1", "door2", "door3", "door4"], moon: ["door1", "door2", "door3", "door4"], bridgePic: ["bridgeFrame", "lampFrame"], lampPic: ["bridgeFrame", "lampFrame"], key: ["lock4"] },
    },
    giant: {
      "2": { foot: ["slot_foot", "slot_body", "slot_head"], body: ["slot_foot", "slot_body", "slot_head"], head: ["slot_foot", "slot_body", "slot_head"] },
      "3": { body: ["slot_body"], gauge: ["slot_gold_round", "slot_square"], gauge_alt: ["slot_gold_round", "slot_square"], name: ["slot_gold_round", "slot_square"] },
      "4": { glyph_1: ["slot_1", "slot_2", "slot_3"], glyph_2: ["slot_1", "slot_2", "slot_3"], glyph_3: ["slot_1", "slot_2", "slot_3"], blank_1: ["slot_1", "slot_2", "slot_3"], blank_2: ["slot_1", "slot_2", "slot_3"] },
      "5": { g_2: ["slot_1", "slot_2", "slot_3"], g_3: ["slot_1", "slot_2", "slot_3"], g_5: ["slot_1", "slot_2", "slot_3"], n_ok: ["slot_1", "slot_2", "slot_3"], n_chip: ["slot_1", "slot_2", "slot_3"] },
      "7": { foot: ["low_foot", "low_body", "low_head", "up_foot", "up_body", "up_head"], body: ["low_foot", "low_body", "low_head", "up_foot", "up_body", "up_head"], head: ["low_foot", "low_body", "low_head", "up_foot", "up_body", "up_head"], bag: ["low_foot", "low_body", "low_head", "up_foot", "up_body", "up_head"] },
      "8": { foot: ["slot_foot", "slot_body", "slot_head"], body: ["slot_foot", "slot_body", "slot_head"], head: ["slot_foot", "slot_body", "slot_head"], g_1: ["pwr_foot", "pwr_body", "pwr_head"], g_3: ["pwr_foot", "pwr_body", "pwr_head"], g_4: ["pwr_foot", "pwr_body", "pwr_head"], n_ok: ["pwr_foot", "pwr_body", "pwr_head"] },
    },
  };
  const itemKeysOf = (zone, r) => Object.keys(Ch1Board.ITEM_TAGS[zone]?.[r] || {});

  let checked = 0;
  for (const [zone, logic, rooms] of ZONES) {
    for (const r of rooms) {
      const start = logic.start(r);
      const base = (zone === "frames" && r === "5") ? f5Ready : start;
      assertReason(Ch1Board.render(zone, r, start, null), `${zone}-${r} start`);
      checked++;
      const items = itemKeysOf(zone, r);
      for (const item of items) {
        const home = String(start.at[item] || "").startsWith("home:") ? start.at[item] : "home:A";
        const atHome = { ...base, at: { ...base.at, [item]: home } };
        const atHeld = { ...base, at: { ...base.at, [item]: "held" } };
        const atPocket = { ...base, at: { ...base.at, [item]: "pocket" } };
        assertReason(Ch1Board.render(zone, r, atHeld, atHome), `${zone}-${r} pick ${item}`);
        assertReason(Ch1Board.render(zone, r, atHome, atHeld), `${zone}-${r} drop ${item}`);
        checked += 2;
        if (item === "key") {
          assertReason(Ch1Board.render(zone, r, atPocket, atHome), `${zone}-${r} pocket ${item}`);
          checked++;
        }
        const slots = LEGAL_SLOTS[zone]?.[r]?.[item] || [];
        for (const sl of slots) {
          const others = { ...base.at };
          for (const [k, v] of Object.entries(others)) if (v === sl && k !== item) others[k] = "home:tmp";
          const atSlot = { ...base, at: { ...others, [item]: sl } };
          const remHeld = { ...base, at: { ...others, [item]: "held" } };
          const remHome = { ...base, at: { ...others, [item]: home } };
          assertReason(Ch1Board.render(zone, r, atSlot, remHeld), `${zone}-${r} put ${item}->${sl}`);
          assertReason(Ch1Board.render(zone, r, remHeld, atSlot), `${zone}-${r} remHeld ${item}<-${sl}`);
          assertReason(Ch1Board.render(zone, r, remHome, atSlot), `${zone}-${r} remHome ${item}<-${sl}`);
          checked += 3;
        }
      }
    }
  }
  assertReason(Ch1Board.renderBrokenLink(), "frames-6");
  checked++;
  assert.ok(checked >= 350, `全 18 房掃描案例數過少：${checked}`);
});

test("Astra R9 回歸：畫廊 7/8 與全區錯放／移除語意準確與 clip 前原文長度檢查", () => {
  // P1-01：frames-7 錯放與移除不可宣稱「梯畫補進中區」
  const f7Start = PuzzleFrames.start("7");
  const f7FallStairs = { ...f7Start, at: { ...f7Start.at, fall: "stairs" } };
  assert.equal(Ch1Board.render("frames", "7", f7FallStairs, f7Start).highlight.reason, "中區放入瀑布畫");
  assert.equal(Ch1Board.render("frames", "7", { ...f7Start, at: { ...f7Start.at, fall: "held" } }, f7FallStairs).highlight.reason, "移開瀑布畫");
  const f7FallUp = { ...f7Start, at: { ...f7Start.at, fall: "wallU" } };
  assert.equal(Ch1Board.render("frames", "7", f7FallUp, f7Start).highlight.reason, "上欄放入瀑布畫");
  const f7DoorUp = { ...f7Start, at: { ...f7Start.at, doorPic: "wallU" } };
  assert.equal(Ch1Board.render("frames", "7", f7DoorUp, f7Start).highlight.reason, "門畫搬至上欄");
  assert.equal(Ch1Board.render("frames", "7", { ...f7Start, at: { ...f7Start.at, doorPic: "held" } }, f7DoorUp).highlight.reason, "移開門畫");
  const f7LadStairs = { ...f7Start, at: { ...f7Start.at, ladder: "stairs" } };
  assert.equal(Ch1Board.render("frames", "7", f7LadStairs, f7Start).highlight.reason, "梯畫補進中區");

  // P1-02：frames-8 橋框／燈框移除與錯放不可宣稱接通或照亮
  const f8Start = PuzzleFrames.start("8");
  const f8BrOk = { ...f8Start, at: { ...f8Start.at, bridgePic: "bridgeFrame" } };
  assert.equal(Ch1Board.render("frames", "8", f8BrOk, f8Start).highlight.reason, "石橋圖接通對岸");
  assert.equal(Ch1Board.render("frames", "8", { ...f8Start, at: { ...f8Start.at, bridgePic: "held" } }, f8BrOk).highlight.reason, "移開石橋畫");
  const f8BrBad = { ...f8Start, at: { ...f8Start.at, lampPic: "bridgeFrame" } };
  const f8BrBadV = Ch1Board.render("frames", "8", f8BrBad, f8Start);
  assert.equal(f8BrBadV.highlight.reason, "橋框放錯吊燈畫");
  assert.match(f8BrBadV.wallBlocks[1].text, /橋:錯圖/);
  const f8LpOk = { ...f8Start, at: { ...f8Start.at, lampPic: "lampFrame" } };
  assert.equal(Ch1Board.render("frames", "8", f8LpOk, f8Start).highlight.reason, "吊燈圖照亮鑰匙");
  assert.equal(Ch1Board.render("frames", "8", { ...f8Start, at: { ...f8Start.at, lampPic: "held" } }, f8LpOk).highlight.reason, "移開吊燈畫");
  const f8LpBad = { ...f8Start, at: { ...f8Start.at, bridgePic: "lampFrame" } };
  const f8LpBadV = Ch1Board.render("frames", "8", f8LpBad, f8Start);
  assert.equal(f8LpBadV.highlight.reason, "燈框放錯石橋畫");
  assert.match(f8LpBadV.wallBlocks[1].text, /燈:錯圖/);

  // 同類語意盤點：frames-5、stack-7、giant-2/3/4/5/8
  const f5WithLad = { at: { litLamp: "card1", darkLamp: "home:A", fire: "home:A", ladderWords: "card2" }, on: {}, seen: {} };
  const f5RemLad = { at: { litLamp: "card1", darkLamp: "home:A", fire: "home:A", ladderWords: "home:A" }, on: {}, seen: {} };
  assert.equal(Ch1Board.render("frames", "5", f5RemLad, f5WithLad).highlight.reason, "移開石階牌");

  const s7NoKey = { at: { one: "stair-1", two: "stair-2", three: "home:pile", rack: "home:pile", dot: "home:pile" }, on: {}, seen: {} };
  const s7Put3 = { ...s7NoKey, at: { ...s7NoKey.at, three: "stair-3" } };
  assert.equal(Ch1Board.render("stack", "7", s7Put3, s7NoKey).highlight.reason, "放入第三項 <li>");
  assert.equal(Ch1Board.render("stack", "7", { ...s7Put3, seen: { key: true } }, { ...s7NoKey, seen: { key: true } }).highlight.reason, "拆橋補回第三項");

  const g2HeadFoot = { at: { head: "slot_foot", body: "home:floor", foot: "home:floor" }, on: {}, seen: {} };
  const g2RemHead = { at: { head: "held", body: "home:floor", foot: "home:floor" }, on: {}, seen: {} };
  assert.equal(Ch1Board.render("giant", "2", g2RemHead, g2HeadFoot).highlight.reason, "移開 <header>");

  const g3NameNum = { at: { body: "slot_body", gauge: "home:floor", gauge_alt: "home:floor", name: "slot_gold_round" }, on: {}, seen: {} };
  const g3RemName = { at: { body: "slot_body", gauge: "home:floor", gauge_alt: "home:floor", name: "held" }, on: {}, seen: {} };
  assert.equal(Ch1Board.render("giant", "3", g3RemName, g3NameNum).highlight.reason, "移開日徽");

  const g4Empty = { at: { glyph_1: "home:west", glyph_2: "home:west", glyph_3: "home:west", blank_1: "home:west", blank_2: "home:west" }, on: {}, seen: { birdLit: {} } };
  const g4Blank = { ...g4Empty, at: { ...g4Empty.at, blank_1: "slot_1" } };
  assert.equal(Ch1Board.render("giant", "4", g4Blank, g4Empty).highlight.reason, "放入 <div>");
  assert.equal(Ch1Board.render("giant", "4", g4Empty, g4Blank).highlight.reason, "移開 <div>");

  const g5Chip = { at: { g_2: "slot_1", g_3: "slot_2", g_5: "home:floor", n_ok: "home:floor", n_chip: "slot_3" }, on: {}, seen: {} };
  const g5RemChip = { at: { ...g5Chip.at, n_chip: "home:floor" }, on: {}, seen: {} };
  assert.equal(Ch1Board.render("giant", "5", g5RemChip, g5Chip).highlight.reason, "移開缺角日徽");

  const g8Ok = { at: { foot: "slot_foot", body: "slot_body", head: "slot_head", g_1: "pwr_foot", g_3: "home:floor", g_4: "pwr_head", n_ok: "pwr_body" }, on: {}, seen: {} };
  const g8RemOk = { at: { ...g8Ok.at, n_ok: "home:floor" }, on: {}, seen: {} };
  assert.equal(Ch1Board.render("giant", "8", g8RemOk, g8Ok).highlight.reason, "移開日徽");

  // 用 vm 監聽 clip() 截字前原文，確認全 18 房真實通關路徑＋合法槽位／抱放零超長截斷
  const clipped = [];
  const src = fs.readFileSync(path.join(__dirname, "../js/puzzles/ch1-board.js"), "utf8");
  const patched = src.replace("const clip = (s, max = 12) => {", "const clip = (s, max = 12) => { if (Array.from(String(s || \"\")).length > max) __onClip(String(s));");
  const ctx = vm.createContext({ __onClip: s => clipped.push(s), module: { exports: {} } });
  vm.runInContext(patched, ctx);
  const Board = ctx.Ch1Board;
  for (const [zone, logic, rooms] of ZONES) {
    for (const r of rooms) {
      const sol = findSolution(logic, r);
      let st = logic.start(r), prev = null;
      Board.render(zone, r, st, prev);
      for (const a of sol) { prev = st; st = logic.apply(st, a); Board.render(zone, r, st, prev); }
    }
  }
  const extraFrames = [
    ["7", f7FallStairs, f7Start], ["7", { ...f7Start, at: { ...f7Start.at, fall: "held" } }, f7FallStairs],
    ["7", f7FallUp, f7Start], ["7", f7DoorUp, f7Start],
    ["8", f8BrBad, f8Start], ["8", f8LpBad, f8Start],
    ["8", { ...f8Start, at: { ...f8Start.at, bridgePic: "held" } }, f8BrOk],
    ["8", { ...f8Start, at: { ...f8Start.at, lampPic: "held" } }, f8LpOk],
  ];
  for (const [r, cur, prev] of extraFrames) Board.render("frames", r, cur, prev);
  Board.renderBrokenLink();
  assert.deepEqual(clipped, [], `發現 clip() 前超過 12 字的原文：${clipped.join(", ")}`);
});

test("巨人 7 兩尊的錯放、移除與重進都指向實際部件和頁面", () => {
  const initial = PuzzleGiant.start("7");
  for (const [prefix, page, line] of [["low", "gate", 2], ["up", "lift", 3]]) {
    for (const [item, suffix, tag] of [["head", "foot", "<header>"], ["foot", "head", "<footer>"],
      ["body", "foot", "<main>"], ["body", "body", "<main>"], ["bag", "foot", ""]]) {
      const slot = `${prefix}_${suffix}`;
      const held = PuzzleGiant.apply(initial, { type: "pick", id: item });
      const placed = PuzzleGiant.apply(held, { type: "put", id: slot });
      assert.equal(placed.at[item], slot);
      const wrong = item !== suffix;
      const reason = tag ? `${wrong ? "錯放" : "放入"} ${tag}` : "工具袋非標籤";
      const view = Ch1Board.render("giant", "7", placed, held);
      assert.equal(view.error, wrong);
      assert.deepEqual(view.highlight, { line, part: slot, reason });
      assert.match(view.sourceLines[line - 1], new RegExp(`<section id="${page}">`));
      assert.deepEqual(view.tabs.filter(tab => tab.active).map(tab => tab.id), [page]);
      assert.deepEqual(view.html.match(/<[^>]+class="hl"[^>]*>/g), [`<section id="${page}" class="hl">`]);

      if (wrong) {
        const restored = PuzzleGiant.load("7", PuzzleGiant.save(placed));
        const reopened = Ch1Board.render("giant", "7", restored);
        assert.equal(reopened.error, true);
        assert.deepEqual(reopened.highlight, view.highlight);
        assert.deepEqual(reopened.tabs, view.tabs);
        assert.equal(reopened.html, view.html);
      }

      const removed = PuzzleGiant.apply(placed, { type: "pick", id: item });
      const after = Ch1Board.render("giant", "7", removed, placed);
      assert.equal(after.error, false);
      assert.deepEqual(after.highlight, { line, part: slot, reason: `移開 ${tag || "工具袋"}` });
      assert.match(after.html, new RegExp(`<section id="${page}" class="hl">`));
    }
  }
});

test("疊石 7 重進後依存檔的鑰匙狀態提示第三項", () => {
  const initial = PuzzleStack.start("7");
  const twoItems = { ...initial, at: { ...initial.at, one: "stair-1", two: "stair-2" } };
  for (const gotKey of [false, true]) {
    const before = gotKey ? { ...twoItems, seen: { key: true } } : twoItems;
    const placed = { ...before, at: { ...before.at, three: "stair-3" } };
    const restored = PuzzleStack.load("7", PuzzleStack.save(placed));
    const reason = gotKey ? "拆橋補回第三項" : "放入第三項 <li>";
    for (const view of [Ch1Board.render("stack", "7", placed, before), Ch1Board.render("stack", "7", restored)]) {
      assert.deepEqual(view.highlight, { line: 4, part: "stair-3", reason });
      assert.equal(view.solved, gotKey);
      assert.equal(view.sourceLines[3], "  <li>鎖門</li>");
      assert.match(view.html, /<ol><li>搬桌<\/li><li>清溝<\/li><li class="hl">鎖門<\/li><\/ol>/);
    }
  }
});
