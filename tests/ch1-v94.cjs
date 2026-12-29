"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const ROOT = path.join(__dirname, "..");
const SHOT_DIR = process.env.V94_SHOT_DIR || path.join(os.tmpdir(), "v94-shots");
const ALL_18 = [
  "stack-2", "stack-3", "stack-4", "stack-5", "stack-7", "stack-8",
  "frames-2", "frames-3", "frames-4", "frames-5", "frames-7", "frames-8",
  "giant-2", "giant-3", "giant-4", "giant-5", "giant-7", "giant-8",
];

async function openGame(t, viewport = { width: 844, height: 390 }, { reducedMotion = false } = {}) {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width <= 900, reducedMotion: reducedMotion ? "reduce" : "no-preference" });
  await ctx.route("https://docs.google.com/**", r => r.fulfill({ contentType: "text/csv", body: "" }));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
  await page.route("http://127.0.0.1:1/**", r => r.abort());
  const http = require("node:http");
  const mime = { ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".html": "text/html", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg", ".wav": "audio/wav" };
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, "http://127.0.0.1").pathname;
    const f = path.join(ROOT, pathname === "/" ? "index.html" : pathname.slice(1));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(fs.readFileSync(f));
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/`;
  await page.goto(url);
  await page.waitForFunction(() => typeof preloadState !== "undefined" && preloadState.done && typeof startGame === "function");
  await page.evaluate(() => {
    S.cls = "112"; S.job = "builder"; S.gender = "男版"; S.started = true; S.tutorialDone = true;
    localStorage.setItem("wangcheng-muted", "1");
    startGame();
  });
  await page.waitForFunction(() => typeof battleScene !== "undefined" && battleScene?.hero?.active && battleScene.kbReady);
  await page.evaluate(() => {
    Zones.enter("stack-2", "from-1");
  });
  await page.waitForFunction(() => battleScene?.quest?.key === "stack-2" && battleScene.hero.active);
  return { page, errors };
}

async function enter(page, roomKey, entry = "") {
  await page.evaluate(([k, e]) => Zones.enter(k, e), [roomKey, entry]);
  await page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.active, roomKey, { timeout: 15000 });
  await page.waitForTimeout(350);
}

async function shot(page, name) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SHOT_DIR, name + ".png") });
}

test("18 房牆上石板掛載、無執行期錯誤、手動放大檢視暫停與焦點歸還", { timeout: 180000 }, async t => {
  const { page, errors } = await openGame(t, { width: 844, height: 390 });
  for (const key of ALL_18) {
    await enter(page, key);
    const info = await page.evaluate(() => {
      const q = battleScene.quest;
      const fr = q.things?.find(t => t.type === "fr-board");
      const wall = q.stack?.wall || q.giant?.wall || fr?.wall || fr?.board?.wall || q.wall;
      const v = wall?.getView?.();
      return { hasWall: !!wall, key: v?.key, lines: v?.sourceLines?.length || 0, reason: v?.highlight?.reason || "" };
    });
    assert.equal(info.hasWall, true, `${key} 缺少牆上石板`);
    assert.ok(info.lines >= 1 && info.lines <= 8, `${key} 原始碼行數異常: ${info.lines}`);
  }

  // 手動打開放大檢視：不倒數、暫停場景、清輸入、關掉焦點回原處
  await enter(page, "stack-2", "from-1");
  const modalOk = await page.evaluate(() => {
    const btn = document.getElementById("btnMenu");
    btn.focus();
    const w = battleScene.quest.stack.wall;
    const ok = w.open(false);
    const st = Ch1BoardView.getModalState();
    const paused = phaserGame.scene.isPaused("Explore");
    const frame = document.getElementById("ch1BoardFrame");
    return { ok, auto: st?.auto, paused, sandbox: frame.getAttribute("sandbox"), hasSrcdoc: frame.srcdoc.includes("<!doctype html>") };
  });
  assert.deepEqual(modalOk, { ok: true, auto: false, paused: true, sandbox: "", hasSrcdoc: true });
  await page.waitForTimeout(950);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !Ch1BoardView.isOpen());
  const afterClose = await page.evaluate(() => ({
    paused: phaserGame.scene.isPaused("Explore"),
    focusId: document.activeElement?.id,
    overlay: overlayOpen(),
  }));
  assert.equal(afterClose.paused, false);
  assert.equal(afterClose.focusId, "btnMenu");
  assert.equal(afterClose.overlay, false);

  // 自動放大（解開態）：0.8s 防誤觸鎖定、0.8s 後按任意鍵可收、平靜模式加 is-calm
  const autoCheck = await page.evaluate(() => {
    battleScene.fxReduced = true;
    const w = battleScene.quest.stack.wall;
    w.open(true);
    return {
      auto: Ch1BoardView.getModalState()?.auto,
      calm: document.getElementById("ch1BoardModal").classList.contains("is-calm"),
      open: Ch1BoardView.isOpen(),
    };
  });
  assert.deepEqual(autoCheck, { auto: true, calm: true, open: true });
  await page.keyboard.press("KeyZ"); // 0.8s 內應被防誤觸擋住
  assert.equal(await page.evaluate(() => Ch1BoardView.isOpen()), true);
  await page.waitForTimeout(900);
  await page.keyboard.press("KeyA"); // 0.8s 後任意鍵可收
  await page.waitForFunction(() => !Ch1BoardView.isOpen());
  assert.equal(await page.evaluate(() => KeyInput.down.size), 0, "關閉後鍵盤狀態應已清空");

  assert.deepEqual(errors, [], errors.join("\n"));
});

test("抱物頭上刻字（giant-7 工具袋無刻字）＋課堂筆記重看＋守衛答錯真 HTML＋Boss 短示例", { timeout: 180000 }, async t => {
  const { page, errors } = await openGame(t, { width: 844, height: 390 });

  // 抱物刻字檢查
  await enter(page, "stack-2", "from-1");
  const sTag = await page.evaluate(() => {
    const b = battleScene.quest.stack;
    b.pick("big");
    return Carry.holding()?.tag || "";
  });
  assert.equal(sTag, "<h1>");
  await page.evaluate(() => Carry.cancel());

  await enter(page, "frames-2", "to-f1");
  const fTag = await page.evaluate(() => {
    const b = battleScene.quest.things.find(t => t.type === "fr-board")?.board;
    b.act("pick", "crow");
    return Carry.holding()?.tag || "";
  });
  assert.equal(fTag, 'href="crow.html"');
  await page.evaluate(() => Carry.cancel());

  await enter(page, "giant-7", "to-6");
  const gBagTag = await page.evaluate(() => {
    const b = battleScene.quest.giant;
    b.pick("bag");
    return Carry.holding()?.tag ?? "MISSING";
  });
  assert.equal(gBagTag, "", "giant-7 工具袋不可刻字");
  await page.evaluate(() => Carry.cancel());

  // 課堂筆記列出已解石板並可重開
  const notesInfo = await page.evaluate(() => {
    zoneWorld("ch1-stack").solved.push("stack-2");
    zoneWorld("ch1-frames").solved.push("frames-3");
    zoneWorld("ch1-giant").solved.push("giant-5");
    renderClues();
    const html = document.getElementById("studyNotes").innerHTML;
    return {
      hasStack2: html.includes("宵禁公告"),
      hasFrames3: html.includes("斷崖圖鑑"),
      hasGiant5: html.includes("夜間通行證"),
    };
  });
  assert.deepEqual(notesInfo, { hasStack2: true, hasFrames3: true, hasGiant5: true });
  await page.evaluate(() => Ch1BoardView.openSaved("stack", "2", null));
  assert.equal(await page.evaluate(() => Ch1BoardView.isOpen()), true);
  await page.evaluate(() => Ch1BoardView.closeModal());

  // 三關守衛：答錯顯示真 HTML iframe，且答對保留、只換錯題
  for (const [roomKey, entry] of [["stack-9", "from-8"], ["frames-9", "back"], ["giant-9", "back"]]) {
    await enter(page, roomKey, entry);
    await page.evaluate(() => {
      const q = battleScene.quest;
      q.page = 0; q.ask();
      QuestUi.lock = 0;
    });
    await page.waitForFunction(() => QuestUi.mode === "quiz");
    const deal1 = await page.evaluate(() => {
      const d = QuestUi.quizDeal;
      const picks = d.map((it, i) => i === 0 ? (it.ansIndex + 1) % it.shownOptions.length : it.ansIndex);
      QuestUi.state.picks = picks;
      QuestUi.submit();
      return {
        wrongId: d[0].id,
        keptIds: d.slice(1).map(x => x.id),
        hasIframe: !!document.querySelector("#questUi .q-wrong-frame"),
        iframeSrcdoc: document.querySelector("#questUi .q-wrong-frame")?.srcdoc || "",
        sandbox: document.querySelector("#questUi .q-wrong-frame")?.getAttribute("sandbox"),
      };
    });
    assert.equal(deal1.hasIframe, true, `${roomKey} 答錯卡片應顯示真實 HTML iframe`);
    assert.equal(deal1.sandbox, "");
    assert.ok(deal1.iframeSrcdoc.includes("<!doctype html>"), `${roomKey} iframe 需完整 srcdoc`);
    // 按「再試一次」：答對的保留且鎖定，答錯的那題換掉
    await page.evaluate(() => { QuestUi.lock = 0; });
    await page.locator("#questUi button", { hasText: "再試一次" }).click();
    await page.waitForFunction(() => QuestUi.mode === "quiz");
    const deal2 = await page.evaluate(() => QuestUi.quizDeal.map(x => ({ id: x.id, locked: !!x.locked })));
    for (const kid of deal1.keptIds) {
      assert.ok(deal2.some(x => x.id === kid && x.locked), `${roomKey} 答對題 ${kid} 應保留鎖定`);
    }
    assert.equal(deal2.some(x => x.id === deal1.wrongId), false, `${roomKey} 答錯題 ${deal1.wrongId} 應換題`);
    await page.evaluate(() => QuestUi.close());
  }

  // 無名骸骨未打過石巨人時，第 3 階段須顯示短示例
  await enter(page, "ch1-boss", "");
  const bossDemo = await page.evaluate(() => {
    const q = battleScene.quest;
    q.stage = 3; q.giantReady = false; q.ask();
    const f = document.querySelector('#questUi iframe[title="石巨人短示例"]');
    return { ok: !!f, sandbox: f?.getAttribute("sandbox"), count: QuestUi.quizDeal[0].shownOptions.length };
  });
  assert.deepEqual(bossDemo, { ok: true, sandbox: "", count: 3 });
  await page.evaluate(() => QuestUi.close());

  assert.deepEqual(errors, [], errors.join("\n"));
});

async function waitBannerGone(page) {
  await page.waitForFunction(() => {
    const b = document.getElementById("roomBanner");
    return !b || b.hidden || getComputedStyle(b).opacity === "0";
  }, null, { timeout: 6000 }).catch(() => {});
}

async function assertModalFrame(page, label) {
  await page.waitForFunction(() => {
    const f = document.getElementById("ch1BoardFrame");
    return !!f && f.srcdoc.includes("<!doctype html>");
  }, null, { timeout: 5000 });
  const text = (await page.frameLocator("#ch1BoardFrame").locator("body").innerText()).trim();
  assert.ok(text.length > 0, `${label} iframe 內容不可空白`);
}

for (const vp of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
  const tag = `${vp.width}x${vp.height}`;
  test(`雙尺寸截圖驗證（${tag}）：錯誤態、放大彈窗、抱物刻字、守衛 HTML 示範`, { timeout: 180000 }, async t => {
    const { page, errors } = await openGame(t, vp);

    // 疊石庭 3 錯誤態
    await enter(page, "stack-3", "from-2");
    await page.evaluate(() => {
      const b = battleScene.quest.stack;
      b.state.at.wide = "whole"; b.refresh(true);
    });
    await waitBannerGone(page);
    await page.waitForTimeout(200);
    await shot(page, `stack-3-err-${tag}`);
    // 疊石庭 2 抱物刻字 + 解開彈窗
    await enter(page, "stack-2", "from-1");
    await page.evaluate(() => { battleScene.quest.stack.pick("big"); });
    await waitBannerGone(page);
    await page.waitForTimeout(250);
    await shot(page, `stack-2-carry-${tag}`);
    await page.evaluate(() => {
      Carry.cancel();
      Ch1BoardView.openSaved("stack", "2", null);
    });
    await assertModalFrame(page, `stack-2-modal-${tag}`);
    await page.waitForTimeout(200);
    await shot(page, `stack-2-modal-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 懸門畫廊 3 錯誤態（放瀑布畫）
    await enter(page, "frames-3", "to-f2");
    await page.evaluate(() => {
      const b = battleScene.quest.things.find(t => t.type === "fr-board")?.board;
      b.state.at.fall = "frame";
      b.wall?.sync(true);
    });
    await waitBannerGone(page);
    await page.waitForTimeout(250);
    await shot(page, `frames-3-err-${tag}`);
    await page.evaluate(() => Ch1BoardView.openSaved("frames", "5", null));
    await assertModalFrame(page, `frames-5-modal-${tag}`);
    await page.waitForTimeout(200);
    await shot(page, `frames-5-modal-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 石巨人之廳 5 錯誤態（缺角日徽）
    await enter(page, "giant-5", "to-4");
    await page.evaluate(() => {
      const b = battleScene.quest.giant;
      b.state.at.g_2 = "slot_1"; b.state.at.g_3 = "slot_2"; b.state.at.n_chip = "slot_3";
      b.state.seen.firstError = { slot: "slot_3", reason: "chipped" };
      b.refresh(); b.wall?.sync(true);
    });
    await waitBannerGone(page);
    await page.waitForTimeout(250);
    await shot(page, `giant-5-err-${tag}`);
    await page.evaluate(() => Ch1BoardView.openSaved("giant", "3", null));
    await assertModalFrame(page, `giant-3-modal-${tag}`);
    await page.waitForTimeout(200);
    await shot(page, `giant-3-modal-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 守衛答錯 HTML 示範截圖
    await enter(page, "frames-9", "back");
    await page.evaluate(() => {
      const q = battleScene.quest;
      q.page = 0; q.ask(); QuestUi.lock = 0;
      const d = QuestUi.quizDeal;
      QuestUi.state.picks = d.map((it, i) => i === 0 ? (it.ansIndex + 1) % it.shownOptions.length : it.ansIndex);
      QuestUi.submit();
    });
    await page.waitForTimeout(250);
    await shot(page, `frames-9-wrong-${tag}`);
    await page.evaluate(() => QuestUi.close());

    assert.deepEqual(errors, [], errors.join("\n"));
  });
}
