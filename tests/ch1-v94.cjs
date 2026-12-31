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
  await page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.active && battleScene.hero?.body?.blocked?.down && !battleScene.quest.locked && !battleScene.quest.busy && !enteringExplore, roomKey, { timeout: 20000 });
  await page.waitForTimeout(350);
}

/* 右上角重置鍵（確認之後那一步）：整間重蓋、盤面回到一開始 */
async function resetRoom(page) {
  await page.waitForFunction(() => { const q = battleScene?.quest; return !!q && !q.busy && q.phase !== 'scene' && !q.resetBlock(); }, null, { timeout: 10000 });
  assert.ok(await page.evaluate(() => { const q = battleScene.quest; q.doReset(); return battleScene.quest !== q; }), '重置沒作用');
  await page.waitForFunction(() => battleScene.hero?.body?.blocked.down && !battleScene.quest.busy && !Carry.holding(), null, { timeout: 10000 });
  await page.waitForTimeout(250);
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

  // 無名骸骨未打過石巨人時，第 3 階段須顯示短示例；打過但援護已用掉時不可顯示
  await enter(page, "ch1-boss", "");
  const bossDemo = await page.evaluate(() => {
    const q = battleScene.quest;
    const origHas = q.options.hasGiant;
    q.options.hasGiant = () => false;
    q.stage = 3; q.giantReady = false; q.ask();
    const noGiantOk = !!document.querySelector('#questUi iframe[title="石巨人短示例"]');
    const sandbox = document.querySelector('#questUi iframe[title="石巨人短示例"]')?.getAttribute("sandbox");
    const count = QuestUi.quizDeal[0].shownOptions.length;
    QuestUi.close();
    q.options.hasGiant = () => true;
    q.stage = 3; q.giantReady = false; q.ask();
    const spentShieldOk = !document.querySelector('#questUi iframe[title="石巨人短示例"]');
    QuestUi.close();
    q.options.hasGiant = origHas;
    return { noGiantOk, spentShieldOk, sandbox, count };
  });
  assert.deepEqual(bossDemo, { noGiantOk: true, spentShieldOk: true, sandbox: "", count: 3 });

  // Must-Fix #1, #2, #3: 守衛連錯 3 次不減題不跳過、鍵盤不能改鎖定題、48 題每個錯選項皆有對應示範
  const quizAudit = await page.evaluate(() => {
    const checkRoom = (key, entry) => {
      Zones.enter(key, entry);
      const q = battleScene.quest;
      const pages = questPages(q.data);
      return pages.map(p => ({ count: p.count, items: p.items.length }));
    };
    void checkRoom;
    const targets = [
      ["stack-9", "from-8"],
      ["frames-9", "back"],
      ["giant-9", "back"],
    ];
    const results = [];
    for (const [rk] of targets) {
      const def = rk === "stack-9" ? ZONES.rooms["stack-9"]?.questData?.()
        : rk === "frames-9" ? ZONES.rooms["frames-9"]?.questData?.()
          : QUEST_ROOMS["ch1-giant"];
      const pages = def ? questPages(def) : [];
      for (const [pIdx, qdef] of pages.entries()) {
        const expected = qdef.count;
        let locked = [], missed = [], last = [];
        for (let fail = 1; fail <= 3; fail++) {
          const deal = QUEST_QUIZ.pick.deal(qdef, fail, last, locked, missed);
          const picks = deal.map((it, idx) => idx < deal.length - 1 ? it.ansIndex : (it.ansIndex + 1) % it.shownOptions.length);
          const res = QUEST_QUIZ.pick.judge(qdef, deal, { picks });
          if (res.ok) return { err: `${rk} p${pIdx} fail=${fail} 竟然通過` };
          if (deal.length !== expected) return { err: `${rk} p${pIdx} fail=${fail} 題數從 ${expected} 變成 ${deal.length}` };
          if (qdef._missedGroups) return { err: `${rk} p${pIdx} 污染了共用 _missedGroups` };
          locked = res.correctItems;
          missed = res.wrongGroups;
          last = deal.map(d => d.id);
        }
        // 確認鍵盤無法竄改已鎖定題答案（多題頁才有已鎖定題）
        const dealAfter = QUEST_QUIZ.pick.deal(qdef, 3, last, locked, missed);
        const st = QUEST_QUIZ.pick.init(qdef, dealAfter);
        if (locked.length > 0) {
          const beforeLocked = st.picks[0];
          const fakeApi = { root: () => document.createElement("div"), syncSubmit() {}, ready: () => true, submit() {} };
          const mkEvt = code => ({ code, repeat: false, preventDefault() {}, stopImmediatePropagation() {} });
          const ctxBase = { s: st, deal: dealAfter, is: () => false, ok: false, eat() {}, api: fakeApi };
          QUEST_QUIZ.pick.key(mkEvt("ArrowUp"), ctxBase);
          QUEST_QUIZ.pick.key(mkEvt("Digit2"), ctxBase);
          QUEST_QUIZ.pick.key(mkEvt("Digit3"), ctxBase);
          if (st.picks[0] !== beforeLocked) return { err: `${rk} p${pIdx} 鍵盤改動了鎖定題答案: ${beforeLocked} -> ${st.picks[0]}` };
        }
        results.push({ rk, pIdx, expected, finalLen: dealAfter.length, lockedCount: locked.length });
      }
    }
    // 檢查 42 題／84 錯選項：用真實 DOMParser 解析 HTML，確認標籤零吞字與 DOM 結構吻合
    let checkedWrong = 0;
    const allPools = [];
    for (const [rk] of targets) {
      const def = rk === "stack-9" ? ZONES.rooms["stack-9"]?.questData?.()
        : rk === "frames-9" ? ZONES.rooms["frames-9"]?.questData?.()
          : QUEST_ROOMS["ch1-giant"];
      for (const p of questPages(def)) allPools.push(...p.items);
    }
    for (const [sIdx, arr] of NAMELESS_QUESTIONS.entries()) {
      arr.forEach(([prompt, options, why, ans = 0, demo], i) => allPools.push({ id: `boss-${sIdx}-${i}`, prompt, options, why, ans, demo }));
    }
    const parser = new DOMParser();
    for (const it of allPools) {
      for (let oi = 0; oi < it.options.length; oi++) {
        if (oi === it.ans) continue;
        const d = it.demo(oi, it);
        if (!d || !d.html || !d.html.includes("<!doctype html>")) return { err: `${it.id} opt=${oi} 缺示範 HTML` };
        const doc = parser.parseFromString(d.html, "text/html");
        const bodyText = doc.body.textContent || "";
        // 凡選項文字出現在「你猜」說明內，該選項裡的 <tag> / </tag> 都必須完整出現在 textContent
        if (bodyText.includes("你猜")) {
          const tags = String(it.options[oi]).match(/<\/?[a-zA-Z0-9]+[^>]*>/g) || [];
          for (const tg of tags) {
            if (!bodyText.includes(tg)) return { err: `${it.id} opt=${oi} 猜測文字標籤被吞掉: 缺 ${tg} in ${bodyText}` };
          }
        }
        // 檢查固定說明內沒有雙空白吞字痕跡
        if (/少了\s{2,}結尾|已經有\s{2,}；|兩個\s{2,}各是/.test(bodyText)) {
          return { err: `${it.id} opt=${oi} 固定說明疑似吞掉標籤: ${bodyText}` };
        }
        // 關鍵真實 DOM 斷言
        if (it.id === "lm1" && !(doc.querySelector("header") && doc.querySelector("main") && doc.querySelector("footer"))) {
          return { err: `lm1 opt=${oi} 缺真實 header/main/footer 地標` };
        }
        if (it.id === "tp1" && oi === 2 && !doc.querySelector("button label")) {
          return { err: `tp1 opt=2 缺真實 button > label` };
        }
        if (it.id === "ord2" && oi === 1 && !doc.querySelector("nav a")) {
          return { err: `ord2 opt=1 缺真實 nav a` };
        }
        if (it.id === "nv1" && oi === 1 && !doc.querySelector("footer a")) {
          return { err: `nv1 opt=1 缺真實 footer a` };
        }
        if ((it.id === "d1" && oi === 1) || it.id === "d2" || (it.id === "boss-1-1")) {
          if (!doc.querySelector("img[alt]")) return { err: `${it.id} opt=${oi} 缺真實裝飾圖片 <img alt>` };
        }
        // Astra R3 MF#3：核對原碼教的真實表單與連結屬性
        if (it.id === "tp1" && oi === 1 && !doc.querySelector('input#qty[name="qty"][type="text"]')) {
          return { err: `tp1 opt=1 缺 input#qty[name="qty"][type="text"]` };
        }
        if (it.id === "tp2" && !doc.querySelector('input#qty[name="qty"][type="number"][required]')) {
          return { err: `tp2 opt=${oi} 缺 input#qty[name="qty"][type="number"][required]` };
        }
        if (it.id === "lb2" && oi === 1) {
          const inp = doc.querySelector("ul input");
          if (!inp || inp.type !== "text") return { err: `lb2 opt=1 ul 內 input 應為預設 text 欄，實得 ${inp?.type}` };
        }
        if (it.id === "boss-2-1" && !doc.querySelector('input#qty[name="qty"][type="number"][required]')) {
          return { err: `boss-2-1 opt=${oi} 缺 input#qty[name="qty"][type="number"][required]` };
        }
        if (it.id === "t1") {
          const a = doc.querySelector("a.off");
          if (!a || a.hasAttribute("href")) return { err: `t1 opt=${oi} 應為無 href 的 <a class="off">` };
        }
        checkedWrong++;
      }
      const wrongs = it.options.map((_, i) => i).filter(i => i !== it.ans);
      if (wrongs.length === 2) {
        const d1 = it.demo(wrongs[0], it);
        const d2 = it.demo(wrongs[1], it);
        if (d1.html === d2.html) return { err: `${it.id} 兩個錯選項回傳完全相同示範 HTML` };
      }
    }
    return { ok: true, results, totalItems: allPools.length, checkedWrong };
  });
  assert.equal(quizAudit.ok, true, JSON.stringify(quizAudit));
  assert.equal(quizAudit.totalItems, 48, "應涵蓋全部 48 題");
  assert.equal(quizAudit.checkedWrong, 96, "應涵蓋全部 96 個錯選項");

  // 巨人 pick() 即時同步牆上石板
  await enter(page, "giant-2", "to-1");
  await page.evaluate(() => {
    const b = battleScene.quest.giant;
    b.pick("head");
    b.put("slot_head");
  });
  await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
  const g2PickSync = await page.evaluate(() => {
    const b = battleScene.quest.giant;
    const afterPut = b.wall.getView().sourceLines[0];
    b.pick("head");
    const afterPick = b.wall.getView().sourceLines[0];
    Carry.cancel();
    return { afterPut, afterPick };
  });
  assert.match(g2PickSync.afterPut, /<header>/);
  assert.match(g2PickSync.afterPick, /空槽/);

  assert.deepEqual(errors, [], errors.join("\n"));
});

async function waitBannerGone(page) {
  await page.waitForFunction(() => {
    const b = document.getElementById("roomBanner");
    return !b || b.hidden || getComputedStyle(b).opacity === "0";
  }, null, { timeout: 6000 }).catch(() => {});
}

async function assertModalFrame(page, label, domCheck) {
  await page.waitForFunction(() => {
    const f = document.getElementById("ch1BoardFrame");
    return !!f && f.srcdoc.includes("<!doctype html>");
  }, null, { timeout: 5000 });
  const fl = page.frameLocator("#ch1BoardFrame");
  const text = (await fl.locator("body").innerText()).trim();
  assert.ok(text.length > 0, `${label} iframe 內容不可空白`);
  if (domCheck) await domCheck(fl, label);
}

async function waitTagNoOverlap(page, label, { requireInput = true } = {}) {
  const res = await page.evaluate(() => {
    const s = battleScene, cam = s.cameras.main, c = s.game.canvas.getBoundingClientRect();
    const kx = c.width / s.scale.width, ky = c.height / s.scale.height;
    const toScreen = b => ({ l: c.left + (b.left - cam.scrollX) * kx, t: c.top + (b.top - cam.scrollY) * ky, r: c.left + (b.right - cam.scrollX) * kx, b: c.top + (b.bottom - cam.scrollY) * ky });
    const ptScreen = (x, y) => ({ x: c.left + (x - cam.scrollX) * kx, y: c.top + (y - cam.scrollY) * ky });
    const tags = s.children.list
      .filter(o => o.type === "Text" && o.visible && o.alpha > 0.5 && (o.text.includes("<input") || o.text.includes("<button") || o.text.includes("日徽") || o.text.includes("value=") || /^[1-5]$/.test(o.text.trim())))
      .map(o => ({ text: o.text.replace(/\n/g, " "), box: toScreen(o.getBounds()) }));
    const btns = [...document.querySelectorAll(".skill-cluster button,#tDash,#tMagic,#tJump,#tAtk,#tGuard,#tSkill,#joyBase,#btnReset,#btnMap,#btnEquip,#btnMenu")]
      .filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden" && getComputedStyle(el).display !== "none"; })
      .map(el => ({ id: el.id || el.className, box: { l: el.getBoundingClientRect().left, t: el.getBoundingClientRect().top, r: el.getBoundingClientRect().right, b: el.getBoundingClientRect().bottom } }));
    const segHitsRect = (p1, p2, r) => {
      for (let k = 0; k <= 12; k++) {
        const px = p1.x + (p2.x - p1.x) * (k / 12), py = p1.y + (p2.y - p1.y) * (k / 12);
        if (px > r.l + 1 && px < r.r - 1 && py > r.t + 1 && py < r.b - 1) return true;
      }
      return false;
    };
    const hits = [];
    for (let i = 0; i < tags.length; i++) {
      for (let j = i + 1; j < tags.length; j++) {
        const a = tags[i].box, b = tags[j].box;
        if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2) hits.push(`標籤互疊：${tags[i].text} × ${tags[j].text}`);
      }
      for (const btn of btns) {
        const a = tags[i].box, b = btn.box;
        if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2) hits.push(`標籤壓按鍵：${tags[i].text} × ${btn.id}`);
      }
    }
    const segs = battleScene.quest.giant?.tagLineSegs || [];
    for (const seg of segs) {
      const p1 = ptScreen(seg.x1, seg.y1), p2 = ptScreen(seg.x2, seg.y2);
      for (const btn of btns) {
        if (segHitsRect(p1, p2, btn.box)) hits.push(`引線壓按鍵：${seg.slot} × ${btn.id}`);
      }
    }
    return {
      count: tags.length,
      inputCount: tags.filter(t => t.text.includes("<input")).length,
      hasDashBtn: btns.some(b => b.id === "tDash"),
      sunVisible: tags.some(t => t.text.includes("日徽")),
      segCount: segs.length,
      hits,
    };
  });
  if (requireInput) assert.ok(res.inputCount > 0, `${label} 應量到 <input> 槽位標籤`);
  assert.deepEqual(res.hits, [], `${label} 刻字/引線重疊：${res.hits.join("; ")}`);
  return res;
}

async function assertFrameFits(page, label) {
  await page.waitForFunction(() => {
    const f = document.getElementById("ch1BoardFrame");
    return !!f && f.srcdoc.includes("<!doctype html>");
  }, null, { timeout: 5000 });
  const fl = page.frameLocator("#ch1BoardFrame");
  const metrics = await fl.locator("html").evaluate(el => ({
    sh: el.scrollHeight,
    ch: el.clientHeight,
    textLen: (document.body.innerText || "").trim().length,
  }));
  assert.ok(metrics.textLen > 0, `${label} iframe 內容不可空白`);
  assert.ok(metrics.sh <= metrics.ch + 2, `${label} iframe 內容被裁切：scrollHeight=${metrics.sh}, clientHeight=${metrics.ch}`);
  return fl;
}

for (const vp of [{ width: 1280, height: 720 }, { width: 667, height: 375 }]) {
  const tag = `${vp.width}x${vp.height}`;
  test(`第 11 輪石板提示與截圖（${tag}）：巨人 7 錯放頭部、疊石 7 無鑰匙重進`, { timeout: 90000 }, async t => {
    const { page, errors } = await openGame(t, vp);
    const touch = vp.width <= 900;
    const cdp = touch ? await page.context().newCDPSession(page) : null;

    // 從機關旁開始，抱起與放入都走玩家的上鍵／觸控搖桿。
    const upAt = async id => {
      await page.evaluate(id => {
        const room = battleScene.quest;
        const thing = room.thing(id);
        room.place(thing.x, thing.base);
      }, id);
      await page.waitForFunction(() => battleScene.hero.body.blocked.down);
      if (cdp) {
        const { x, y, width, height } = await page.locator("#joyZone").boundingBox();
        const start = { x: x + Math.min(110, width / 2), y: y + height - 90 };
        const move = { x: start.x, y: start.y - 60 };
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [move] });
        await page.waitForTimeout(120);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await page.keyboard.press("ArrowUp", { delay: 110 });
      }
    };

    const openBoard = async () => {
      if (touch) {
        await page.evaluate(() => {
          const q = battleScene.quest;
          const w = (q.giant || q.stack).wall;
          q.place(w.x + w.w / 2, GROUND_Y);
        });
        const center = await page.evaluate(async () => {
          const s = battleScene, q = s.quest, cam = s.cameras.main;
          const w = (q.giant || q.stack).wall;
          await new Promise(resolve => s.events.once("postupdate", resolve));
          const c = s.game.canvas.getBoundingClientRect();
          return {
            x: c.left + (w.x + w.w / 2 - cam.scrollX) * c.width / s.scale.width,
            y: c.top + (w.y + w.h / 2 - cam.scrollY) * c.height / s.scale.height,
          };
        });
        await page.touchscreen.tap(center.x, center.y);
      } else {
        await page.keyboard.press("KeyB");
      }
      await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 5000 });
    };

    const checkGiant = async (section, label) => {
      await openBoard();
      assert.equal(await page.locator("#ch1BoardReason.is-err").textContent(), "錯放 <header>");
      assert.match(await page.locator("#ch1BoardCode .is-err").textContent(), new RegExp(`<section id="${section}">`));
      const preview = await assertFrameFits(page, label);
      assert.equal(await preview.locator(".hl").count(), 1);
      assert.equal(await preview.locator("section.hl").getAttribute("id"), section);
      assert.equal(await preview.locator("nav a.on").getAttribute("href"), `#${section}`);
      await shot(page, label);
      const close = page.locator("#ch1BoardClose");
      if (touch) await close.tap();
      else await close.click();
    };

    await enter(page, "giant-7", "to-6");
    await upAt("at-head");
    await page.waitForFunction(() => battleScene.quest.giant.heldId() === "head");
    await upAt("at-low_foot");
    await page.waitForFunction(() => battleScene.quest.giant.at("head") === "low_foot" && !Carry.busy());
    await checkGiant("gate", `r11-giant-7-low-wrong-${tag}`);

    await upAt("at-low_foot");
    await page.waitForFunction(() => battleScene.quest.giant.heldId() === "head");
    await upAt("at-up_foot");
    await page.waitForFunction(() => battleScene.quest.giant.at("head") === "up_foot" && !Carry.busy());
    await enter(page, "giant-8", "to-7");
    await enter(page, "giant-7", "to-6");
    assert.equal(await page.evaluate(() => battleScene.quest.giant.at("head")), "up_foot");
    await checkGiant("lift", `r11-giant-7-up-reopen-${tag}`);

    await enter(page, "stack-7", "from-6");
    const items = ["one", "two", "three"];
    for (const [i, item] of items.entries()) {
      await upAt(`it-${item}`);
      await page.waitForFunction(id => Carry.holding()?.id === id, item);
      const slot = `stair-${i + 1}`;
      await upAt(`sl-${slot}`);
      await page.waitForFunction(([id, slot]) => battleScene.quest.stack.state.at[id] === slot && !Carry.busy(), [item, slot]);
    }
    await enter(page, "stack-8", "from-7");
    await enter(page, "stack-7", "from-6");
    assert.deepEqual(await page.evaluate(ids => {
      const { at, seen } = battleScene.quest.stack.state;
      return { slots: ids.map(id => at[id]), gotKey: !!seen?.key };
    }, items), { slots: ["stair-1", "stair-2", "stair-3"], gotKey: false });
    await openBoard();
    assert.equal(await page.locator("#ch1BoardReason").textContent(), "放入第三項 <li>");
    assert.equal((await page.locator("#ch1BoardCode .is-hl").textContent()).trim(), "<li>鎖門</li>");
    const label = `r11-stack-7-no-key-reopen-${tag}`;
    const preview = await assertFrameFits(page, label);
    assert.deepEqual(await preview.locator("ol > li").allTextContents(), ["搬桌", "清溝", "鎖門"]);
    assert.equal(await preview.locator(".hl").count(), 1);
    assert.equal(await preview.locator("ol > li.hl").textContent(), "鎖門");
    await shot(page, label);
    assert.deepEqual(errors, [], errors.join("\n"));
  });
}

for (const vp of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
  const tag = `${vp.width}x${vp.height}`;
  test(`雙尺寸真實操作與截圖驗證（${tag}）：錯誤態、真實解開自動彈窗、抱物刻字、守衛 HTML 示範`, { timeout: 180000 }, async t => {
    const { page, errors } = await openGame(t, vp);

    // 疊石庭 5 進房態牆上石板零遮擋檢查（Astra R4 P2-01）＋拉桿後複檢＋抱起即同步＋開關石板不歸位
    async function checkStack5WallClear(label) {
      const res = await page.evaluate(() => {
        const s = battleScene, cam = s.cameras.main, c = s.game.canvas.getBoundingClientRect();
        const kx = c.width / s.scale.width, ky = c.height / s.scale.height;
        const w = s.quest.stack.wall;
        const toScreen = b => ({ l: c.left + (b.left - cam.scrollX) * kx, t: c.top + (b.top - cam.scrollY) * ky, r: c.left + (b.right - cam.scrollX) * kx, b: c.top + (b.bottom - cam.scrollY) * ky });
        const wb = toScreen({ left: w.x, top: w.y, right: w.x + w.w, bottom: w.y + w.h });
        const blockers = [];
        // 左塔拉桿高台（world x=[735,840], y=[155,175]）與拉桿/名牌
        blockers.push({ name: "左塔拉桿高台", box: toScreen({ left: 735, top: 155, right: 840, bottom: 175 }) });
        for (const o of s.children.list) {
          if (!o.visible || o.alpha <= 0.05) continue;
          if (o.texture?.key === "c1s-latch") blockers.push({ name: "c1s-latch", box: toScreen(o.getBounds()) });
          if (o.type === "Text" && /^(左塔拉桿|石匠)$/.test(o.text.trim())) blockers.push({ name: o.text.trim(), box: toScreen(o.getBounds()) });
        }
        for (const el of document.querySelectorAll("#btnReset,#btnMap,#btnEquip,#btnMenu,#miniMap,.mini-map")) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden") {
            blockers.push({ name: el.id || el.className, box: { l: r.left, t: r.top, r: r.right, b: r.bottom } });
          }
        }
        const hits = [];
        for (const bl of blockers) {
          const ox = Math.min(wb.r, bl.box.r) - Math.max(wb.l, bl.box.l);
          const oy = Math.min(wb.b, bl.box.b) - Math.max(wb.t, bl.box.t);
          if (ox > 1 && oy > 1) hits.push(`石板重疊 ${bl.name} (${Math.round(ox)}x${Math.round(oy)})`);
        }
        return { wb, hits };
      });
      assert.deepEqual(res.hits, [], `${label} 疊石 5 石板被遮擋：${res.hits.join("; ")}`);
    }

    await enter(page, "stack-5", "from-4");
    await waitBannerGone(page);
    await page.waitForTimeout(200);
    await checkStack5WallClear(`stack-5-initial-${tag}`);
    await shot(page, `stack-5-initial-${tag}`);

    await page.evaluate(() => { const b = battleScene.quest.stack; b.pick("big"); b.put("base-slot"); });
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy());
    await page.evaluate(() => { const b = battleScene.quest.stack; b.pick("left"); b.put("mid-left"); });
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy());
    await page.evaluate(() => { const b = battleScene.quest.stack; b.pick("small"); b.put("top-left"); });
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy());
    await page.evaluate(() => { battleScene.quest.stack.use("latch"); });
    await page.waitForTimeout(200);
    await checkStack5WallClear(`stack-5-latch-${tag}`);
    await shot(page, `stack-5-latch-${tag}`);

    // 從左塔抱起小石（尚未放回石堆）：按 B 立即顯示移除且關閉後小石仍在手上
    await page.evaluate(() => { battleScene.quest.stack.pick("small"); });
    await page.waitForFunction(() => Carry.holding()?.id === "small", null, { timeout: 6000 });
    await page.waitForTimeout(180);
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => Carry.holding()?.id), "small", "stack-5 抱小石開啟石板期間不可歸位");
    const s5HeldInfo = await page.evaluate(() => {
      const v = battleScene.quest.stack.wall.getView();
      return { line: v.highlight.line, code: v.sourceLines[2] || "", reason: v.highlight.reason };
    });
    assert.equal(s5HeldInfo.line, 3, `stack-5 抱起小石後左側應立即高亮第 3 行，實得 ${s5HeldInfo.line}`);
    assert.match(s5HeldInfo.code, /已移開 <h3>/);
    assert.equal(s5HeldInfo.reason, "移開 <h3>");
    await assertModalFrame(page, `stack-5-held-${tag}`, async fl => {
      assert.equal(await fl.locator(".hl").count(), 1, "stack-5 抱起小石右側須恰 1 個 .hl");
      assert.match(await fl.locator(".hl").innerText(), /左班已移開/);
    });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !Ch1BoardView.isOpen(), null, { timeout: 2000 });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => Carry.holding()?.id), "small", "stack-5 關閉石板後小石必須仍在手上");

    // 放回石堆後石板維持同樣的移除高亮
    await page.evaluate(() => { battleScene.quest.stack.drop("pile"); });
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    const s5RemInfo = await page.evaluate(() => {
      const v = battleScene.quest.stack.wall.getView();
      return { line: v.highlight.line, code: v.sourceLines[2] || "", reason: v.highlight.reason };
    });
    assert.equal(s5RemInfo.line, 3, `stack-5 放回石堆後左側仍應高亮第 3 行，實得 ${s5RemInfo.line}`);
    assert.match(s5RemInfo.code, /已移開 <h3>/);
    assert.equal(s5RemInfo.reason, "移開 <h3>");
    await page.evaluate(() => battleScene.quest.stack.wall.open(false));
    await assertModalFrame(page, `stack-5-remove-${tag}`, async fl => {
      assert.equal(await fl.locator(".hl").count(), 1, "stack-5 移除右側須恰 1 個 .hl");
      assert.match(await fl.locator(".hl").innerText(), /左班已移開/);
    });
    await page.waitForTimeout(150);
    await shot(page, `stack-5-remove-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 疊石庭 3 真實放整框觸發錯誤態
    await enter(page, "stack-3", "from-2");
    await page.evaluate(() => {
      const b = battleScene.quest.stack;
      b.pick("wide"); b.put("whole");
    });
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy() && battleScene.quest.stack.wall.getView().error, null, { timeout: 6000 });
    await waitBannerGone(page);
    await page.waitForTimeout(200);
    await shot(page, `stack-3-err-${tag}`);

    // 疊石庭 2 抱物刻字 + 真實放完三石觸發 2.8s 自動彈窗（驗證自動關閉＋手動不倒數）
    await enter(page, "stack-2", "from-1");
    await page.evaluate(() => { battleScene.quest.stack.pick("big"); });
    await waitBannerGone(page);
    await page.waitForTimeout(250);
    await shot(page, `stack-2-carry-${tag}`);
    await page.evaluate(() => {
      const b = battleScene.quest.stack;
      b.put("base-slot");
    });
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy());
    await page.evaluate(() => { const b = battleScene.quest.stack; b.pick("medium"); b.put("mid-slot"); });
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy());
    await page.evaluate(() => { const b = battleScene.quest.stack; b.pick("small"); b.put("top-slot"); });
    await page.waitForFunction(() => Ch1BoardView.isOpen() && Ch1BoardView.getModalState()?.auto === true, null, { timeout: 6000 });
    const autoOpenedAt = Date.now();
    await assertModalFrame(page, `stack-2-modal-${tag}`, async fl => {
      assert.equal(await fl.locator("h1").count(), 1);
      assert.equal(await fl.locator("h2").count(), 1);
      assert.equal(await fl.locator("h3.hl").count(), 1, "stack-2 解開右側 h3 必須保留高亮");
    });
    await page.waitForTimeout(200);
    await shot(page, `stack-2-modal-${tag}`);
    if (vp.width === 844) {
      // 量測約 2.8s 自動收起（1.5s 仍開、2.2s~4.5s 間關閉），手動開啟超過 3.1s 仍開著
      const waitLeft = Math.max(0, 1500 - (Date.now() - autoOpenedAt));
      if (waitLeft > 0) await page.waitForTimeout(waitLeft);
      assert.equal(await page.evaluate(() => Ch1BoardView.isOpen()), true, "自動彈窗 1.5s 內不應提前關閉");
      await page.waitForFunction(() => !Ch1BoardView.isOpen(), null, { timeout: 3200 });
      const closedMs = Date.now() - autoOpenedAt;
      assert.ok(closedMs >= 2200 && closedMs <= 4500, `自動收起時間應約 2.8s，實得 ${closedMs}ms`);
      await page.evaluate(() => battleScene.quest.stack.wall.open(false));
      await page.waitForTimeout(3100);
      assert.equal(await page.evaluate(() => Ch1BoardView.isOpen()), true, "手動開啟不應在 2.8s 後自動關閉");
      await page.evaluate(() => Ch1BoardView.closeModal());
    } else {
      await page.evaluate(() => Ch1BoardView.closeModal());
    }

    // 懸門畫廊 3 真實抱瀑布畫放進空框（畫框內真的有瀑布畫）
    await enter(page, "frames-3", "to-f2");
    await page.evaluate(() => {
      const b = battleScene.quest.things.find(t => t.type === "fr-board")?.board;
      b.act("pick", "fall");
    });
    await page.waitForFunction(() => !!Carry.holding(), null, { timeout: 6000 });
    await page.waitForTimeout(220);
    await page.evaluate(() => {
      const b = battleScene.quest.things.find(t => t.type === "fr-board")?.board;
      b.act("put", "frame");
    });
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy() && battleScene.quest.things.find(t => t.type === "fr-board")?.board.wall.getView().error, null, { timeout: 6000 });
    await waitBannerGone(page);
    await page.waitForTimeout(250);
    await shot(page, `frames-3-err-${tag}`);

    // 懸門畫廊 5 真實搬運換妥兩張描述卡＋走過出口門觸發自動彈窗（跳過一次性開場運鏡避免搶拍）
    await page.evaluate(() => { const w = zoneWorld("ch1-frames"); w.puzzle = { ...w.puzzle, "frames-5-demo": { seen: true } }; });
    await enter(page, "frames-5", "to-f4");
    const frMove = async (item, dropOrPut, target) => {
      await page.evaluate(id => battleScene.quest.things.find(t => t.type === "fr-board")?.board.act("pick", id), item);
      await page.waitForFunction(() => !!Carry.holding(), null, { timeout: 6000 });
      await page.waitForTimeout(220);
      await page.evaluate(([t, id]) => battleScene.quest.things.find(t => t.type === "fr-board")?.board.act(t, id), [dropOrPut, target]);
      await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    };
    await frMove("fire", "drop", "home:A");
    await frMove("litLamp", "put", "card1");
    await frMove("ladderWords", "drop", "home:A");
    await frMove("fire", "put", "card2");
    await page.evaluate(() => { const q = battleScene.quest, b = q.things.find(t => t.type === "fr-board").board, i = PuzzleFrames.rooms[b.room].islands["X"]; q.place(i.arrive + b.ox, i.y ?? GROUND_Y); }); /* v94 門不再傳送：路接上後走到出口那座島 */
    await page.waitForFunction(() => Ch1BoardView.isOpen() && Ch1BoardView.getModalState()?.auto === true, null, { timeout: 8000 });
    await assertModalFrame(page, `frames-5-modal-${tag}`, async fl => {
      assert.equal(await fl.locator("img[alt]").count(), 2, "frames-5 iframe 須含 2 張真實 <img alt>");
    });
    await page.waitForTimeout(200);
    await shot(page, `frames-5-modal-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());

    const gMove = async (item, slot) => {
      await page.evaluate(id => battleScene.quest.giant.pick(id), item);
      await page.waitForFunction(() => !!Carry.holding(), null, { timeout: 6000 });
      await page.waitForTimeout(220);
      await page.evaluate(sl => battleScene.quest.giant.put(sl), slot);
      await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    };

    // 石巨人之廳 5 左 5 右空拉桿：場景紅框須指 slot_2 且顯示必填提示（不可誤指左爐或「力氣不夠」）
    await enter(page, "giant-5", "to-4");
    await gMove("g_5", "slot_1");
    await page.evaluate(() => battleScene.quest.giant.use("wake"));
    await page.waitForFunction(() => battleScene.quest.giant.wrongSlot === "slot_2", null, { timeout: 6000 });
    const g5EmptyScene = await page.evaluate(() => ({
      wrongSlot: battleScene.quest.giant.wrongSlot,
      msg: document.getElementById("tutorialMsg")?.textContent || "",
    }));
    assert.equal(g5EmptyScene.wrongSlot, "slot_2", "giant-5 左 5 右空場景紅框須指 slot_2");
    assert.match(g5EmptyScene.msg, /亮紅框的槽一定要裝。/);
    assert.doesNotMatch(g5EmptyScene.msg, /力氣不夠/);
    await waitBannerGone(page);
    await page.waitForTimeout(200);
    await shot(page, `giant-5-empty-right-${tag}`);

    // 石巨人之廳 5 真實搬運放 g_2, g_3, n_chip 並拉桿觸發退件紅框 + 驗證刻字/引線不與觸控鍵重疊
    await enter(page, "giant-5", "to-4");
    await page.evaluate(() => { battleScene.quest.giant.clear(); });
    await enter(page, "giant-5", "to-4");
    await gMove("g_2", "slot_1");
    await gMove("g_3", "slot_2");
    await gMove("n_chip", "slot_3");
    await page.evaluate(() => battleScene.quest.giant.use("wake"));
    await page.waitForFunction(() => battleScene.quest.giant.wall.getView().error, null, { timeout: 6000 });
    await waitBannerGone(page);
    await page.waitForTimeout(250);
    await waitTagNoOverlap(page, `giant-5-${tag}`);
    await shot(page, `giant-5-err-${tag}`);

    // 石巨人之廳 3 真實搬運裝身石、圓石、方石並驗證手動按 B 立即點預覽再按 Esc 不受 800ms 鎖阻擋
    await enter(page, "giant-3", "to-2");
    await waitTagNoOverlap(page, `giant-3-${tag}`);
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const manualOpenedAt = Date.now();
    const hostBox = await page.locator("#ch1BoardFrameHost").boundingBox();
    assert.ok(hostBox && hostBox.width > 50, "預覽外框須可見");
    await page.mouse.click(hostBox.x + hostBox.width * 0.45, hostBox.y + 40);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !Ch1BoardView.isOpen() && !phaserGame.scene.isPaused("Explore"), null, { timeout: 600 });
    const manualClosedMs = Date.now() - manualOpenedAt;
    assert.ok(manualClosedMs < 800, `手動 KeyB 開啟不應被 800ms 鎖擋住，實得 ${manualClosedMs}ms`);

    await gMove("body", "slot_body");
    await gMove("gauge", "slot_gold_round");
    await gMove("name", "slot_square");
    await page.evaluate(() => battleScene.quest.giant.use("wake"));
    await page.waitForFunction(() => Ch1BoardView.isOpen() && Ch1BoardView.getModalState()?.auto === true, null, { timeout: 8000 });
    await assertModalFrame(page, `giant-3-modal-${tag}`, async fl => {
      assert.equal(await fl.locator('input[type="number"][required]').count(), 1, "giant-3 iframe 須含 type=number required");
      assert.equal(await fl.locator(".hl").count(), 1, "giant-3 解開右側須恰 1 個 .hl");
      assert.equal(await fl.locator("button.hl").count(), 1, "giant-3 解開右側須高亮 button.hl");
    });
    await page.waitForTimeout(200);
    await shot(page, `giant-3-modal-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 石巨人之廳 8 自然鏡頭鍵盤行走（不 stopFollow、不手改 scrollX）：驗證地面值牌零壓觸控鍵（含 tDash）
    await enter(page, "giant-8", "to-7");
    if (vp.width === 667) {
      let shotWalk = false;
      let sawSunRecovered = false;
      await page.keyboard.down("ArrowRight");
      for (let i = 0; i < 65; i++) {
        await page.waitForTimeout(70);
        const pos = await page.evaluate(() => ({ x: Math.round(battleScene.hero.x), sx: Math.round(battleScene.cameras.main.scrollX) }));
        const info = await waitTagNoOverlap(page, `giant-8-walk-${tag}-x${pos.x}`, { requireInput: false });
        if (info.sunVisible && pos.x >= 900) sawSunRecovered = true;
        if (!shotWalk && pos.x >= 725) {
          shotWalk = true;
          await page.keyboard.up("ArrowRight");
          await page.waitForTimeout(100);
          await waitTagNoOverlap(page, `giant-8-walk-stop-${tag}-x${pos.x}`, { requireInput: false });
          await shot(page, `giant-8-walk-${tag}`);
          await page.keyboard.down("ArrowRight");
        }
        if (pos.x >= 1150) break;
      }
      await page.keyboard.up("ArrowRight");
      await page.waitForTimeout(150);
      const afterWalk = await waitTagNoOverlap(page, `giant-8-walk-end-${tag}`, { requireInput: false });
      assert.ok(sawSunRecovered || afterWalk.sunVisible, "giant-8 走到爐槽附近後，日徽值牌應恢復顯示");
    }

    // 石巨人之廳 8 右爐留空拉桿：場景紅框須指 pwr_head 且顯示必填提示
    const gMoveMid = async (item, slot) => {
      await page.evaluate(id => { const b = battleScene.quest.giant; b.walk("floor"); b.pick(id); }, item);
      await page.waitForFunction(() => !!Carry.holding(), null, { timeout: 6000 });
      await page.waitForTimeout(180);
      await page.evaluate(sl => { const b = battleScene.quest.giant; b.walk("mid"); b.put(sl); }, slot);
      await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    };
    await gMove("foot", "slot_foot");
    await gMove("body", "slot_body");
    await gMove("head", "slot_head");
    await gMoveMid("g_1", "pwr_foot");
    await gMoveMid("n_ok", "pwr_body");
    await page.evaluate(() => { const b = battleScene.quest.giant; b.walk("floor"); b.use("wake"); });
    await page.waitForFunction(() => battleScene.quest.giant.wrongSlot === "pwr_head", null, { timeout: 6000 });
    const g8EmptyScene = await page.evaluate(() => ({
      wrongSlot: battleScene.quest.giant.wrongSlot,
      msg: document.getElementById("tutorialMsg")?.textContent || "",
    }));
    assert.equal(g8EmptyScene.wrongSlot, "pwr_head", "giant-8 右爐空槽場景紅框須指 pwr_head");
    assert.match(g8EmptyScene.msg, /亮紅框的槽一定要裝。/);
    assert.doesNotMatch(g8EmptyScene.msg, /力氣不夠/);

    // 鏡頭捲動至右側爐槽與拉桿區，驗證標籤/引線不互疊也不壓觸控鍵
    await page.evaluate(() => {
      const s = battleScene;
      s.cameras.main.stopFollow();
      s.cameras.main.scrollX = Math.max(0, Math.min(s.worldW - s.scale.width, 1340 - s.scale.width / 2));
    });
    await page.waitForTimeout(200);
    await waitTagNoOverlap(page, `giant-8-scrolled-${tag}`);

    // 雙尺寸遍歷全部 18 房重看態，驗證 iframe 內容零裁切（疊石 4 加拍截圖並確認末句可見）
    for (const roomKey of ALL_18) {
      const [zone, r] = roomKey.split("-");
      await page.evaluate(([z, id]) => Ch1BoardView.openSaved(z, id), [zone, r]);
      const fl = await assertFrameFits(page, `${roomKey}-saved-${tag}`);
      if (roomKey === "stack-4" && vp.width === 667) {
        const noteText = (await fl.locator("p.note").last().innerText()).trim();
        assert.match(noteText, /不再表示「這是有先後的步驟」/);
        await page.waitForTimeout(150);
        await shot(page, `stack-4-saved-${tag}`);
        const hostScroll = await page.evaluate(() => {
          const host = document.getElementById("ch1BoardFrameHost");
          const canScroll = host.scrollHeight > host.clientHeight;
          host.scrollTop = host.scrollHeight;
          return { sh: host.scrollHeight, ch: host.clientHeight, st: host.scrollTop, canScroll };
        });
        assert.equal(hostScroll.canScroll, true, `stack-4 外層捲動區應可捲動：${JSON.stringify(hostScroll)}`);
        assert.ok(hostScroll.st > 0, `stack-4 外層捲動區應能捲到底：${JSON.stringify(hostScroll)}`);
        await page.waitForTimeout(100);
        const noteBox = await fl.locator("p.note").last().boundingBox();
        const hostBox2 = await page.locator("#ch1BoardFrameHost").boundingBox();
        assert.ok(noteBox && hostBox2, "須量到 stack-4 末句與預覽外框");
        assert.ok(noteBox.y + noteBox.height <= hostBox2.y + hostBox2.height + 2,
          `stack-4 捲底後末句仍被裁切：noteBottom=${noteBox.y + noteBox.height}, hostBottom=${hostBox2.y + hostBox2.height}`);
        await shot(page, `stack-4-saved-scrolled-${tag}`);
      }
      await page.evaluate(() => Ch1BoardView.closeModal());
    }

    if (vp.width === 844) {
      // 驗證 giant-8 重看模式首屏（免捲動）看得到核准起身按鈕並留截圖
      await page.evaluate(() => Ch1BoardView.openSaved("giant", "8"));
      await assertModalFrame(page, "giant-8-saved-844x390", async fl => {
        const btnBox = await fl.locator("button").boundingBox();
        const hBox = await page.locator("#ch1BoardFrameHost").boundingBox();
        assert.ok(btnBox && hBox, "須量到核准起身鈕與預覽外框");
        assert.ok(btnBox.y + btnBox.height <= hBox.y + hBox.height + 2, `giant-8 核准起身鈕超出首屏：btnBottom=${btnBox.y + btnBox.height}, hostBottom=${hBox.y + hBox.height}`);
      });
      await page.waitForTimeout(200);
      await shot(page, "giant-8-saved-844x390");
      await page.evaluate(() => Ch1BoardView.closeModal());
    }

    // 守衛答錯 HTML 示範截圖：強制顯示 #journalSaved 時答題卡須隱藏之不遮字
    await enter(page, "frames-9", "back");
    await page.evaluate(() => {
      const toast = document.getElementById("journalSaved");
      if (toast) toast.hidden = false;
      const q = battleScene.quest;
      q.page = 0; q.ask(); QuestUi.lock = 0;
      const d = QuestUi.quizDeal;
      QuestUi.state.picks = d.map((it, i) => i === 0 ? (it.ansIndex + 1) % it.shownOptions.length : it.ansIndex);
      QuestUi.submit();
    });
    await page.waitForTimeout(250);
    const toastHidden = await page.evaluate(() => getComputedStyle(document.getElementById("journalSaved")).display === "none");
    assert.equal(toastHidden, true, "答題卡開啟時 #journalSaved 必須隱藏");
    await shot(page, `frames-9-wrong-${tag}`);
    await page.evaluate(() => { QuestUi.close(); const toast = document.getElementById("journalSaved"); if (toast) toast.hidden = true; });

    assert.deepEqual(errors, [], errors.join("\n"));
  });
}

test("Astra R4 回歸：三區抱物開關石板不歸位（含點擊石板與重置）＋疊石 2/3/4/7 移除路徑與零假 li", { timeout: 180000 }, async t => {
  for (const vp of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
    const tag = `${vp.width}x${vp.height}`;
    const { page, errors } = await openGame(t, vp);

    // P1-01：疊石 2（KeyB 與點擊牆上石板）、畫廊 3、巨人 2 抱物暫停不歸位，關閉後仍可放下；重置仍正常歸位
    await enter(page, "stack-2", "from-1");
    await page.evaluate(() => battleScene.quest.stack.pick("big"));
    await page.waitForFunction(() => Carry.holding()?.id === "big", null, { timeout: 6000 });
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => Carry.holding()?.id), "big", `stack-2 ${tag} KeyB 暫停期間不可歸位`);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !Ch1BoardView.isOpen(), null, { timeout: 2000 });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => Carry.holding()?.id), "big", `stack-2 ${tag} KeyB 關閉後仍應抱著大石`);
    // 直接點擊牆上石板
    const wallCenter = await page.evaluate(() => {
      const s = battleScene, cam = s.cameras.main, c = s.game.canvas.getBoundingClientRect();
      const kx = c.width / s.scale.width, ky = c.height / s.scale.height;
      const w = s.quest.stack.wall;
      return { x: c.left + (w.x + w.w / 2 - cam.scrollX) * kx, y: c.top + (w.y + w.h / 2 - cam.scrollY) * ky };
    });
    await page.mouse.click(wallCenter.x, wallCenter.y);
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => Carry.holding()?.id), "big", `stack-2 ${tag} 點擊石板期間不可歸位`);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !Ch1BoardView.isOpen(), null, { timeout: 2000 });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => Carry.holding()?.id), "big", `stack-2 ${tag} 點擊關閉後仍應抱著大石`);
    await page.evaluate(() => battleScene.quest.stack.put("base-slot"));
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await page.evaluate(() => battleScene.quest.stack.pick("medium"));
    await page.waitForFunction(() => Carry.holding()?.id === "medium", null, { timeout: 6000 });
    await resetRoom(page);
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => Carry.holding()), null, `stack-2 ${tag} 重置須清空手上物件`);

    await enter(page, "frames-3", "to-f2");
    await page.evaluate(() => battleScene.quest.things.find(t => t.type === "fr-board")?.board.act("pick", "fall"));
    await page.waitForFunction(() => !!Carry.holding(), null, { timeout: 6000 });
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    await page.waitForTimeout(250);
    assert.ok(await page.evaluate(() => !!Carry.holding()), `frames-3 ${tag} 開石板期間不可歸位`);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !Ch1BoardView.isOpen(), null, { timeout: 2000 });
    await page.waitForTimeout(250);
    assert.ok(await page.evaluate(() => !!Carry.holding()), `frames-3 ${tag} 關石板後仍應抱著瀑布畫`);
    await page.evaluate(() => battleScene.quest.things.find(t => t.type === "fr-board")?.board.act("put", "frame"));
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });

    await enter(page, "giant-2", "to-1");
    await page.evaluate(() => battleScene.quest.giant.pick("head"));
    await page.waitForFunction(() => battleScene.quest.giant.heldId() === "head", null, { timeout: 6000 });
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => battleScene.quest.giant.heldId()), "head", `giant-2 ${tag} 開石板期間不可歸位`);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !Ch1BoardView.isOpen(), null, { timeout: 2000 });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => battleScene.quest.giant.heldId()), "head", `giant-2 ${tag} 關石板後仍應抱著頭部`);
    await page.evaluate(() => battleScene.quest.giant.put("slot_head"));
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });

    // P1-02：疊石 2、3、4、7 真實搬放＋移除（含零假 li 與真實原因）
    const stPut = async (item, slot) => {
      await page.evaluate(id => battleScene.quest.stack.pick(id), item);
      await page.waitForFunction(id => Carry.holding()?.id === id, item, { timeout: 6000 });
      await page.evaluate(sl => battleScene.quest.stack.put(sl), slot);
      await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    };
    const stRem = async item => {
      await page.evaluate(id => battleScene.quest.stack.pick(id), item);
      await page.waitForFunction(id => Carry.holding()?.id === id, item, { timeout: 6000 });
      await page.waitForTimeout(150);
      await page.evaluate(() => battleScene.quest.stack.drop("pile"));
      await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    };

    // 疊石 2 移除中石
    await enter(page, "stack-2", "from-1");
    await resetRoom(page);
    await page.waitForTimeout(120);
    await stPut("big", "base-slot");
    await stPut("medium", "mid-slot");
    await stRem("medium");
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v2 = await page.evaluate(() => { const v = battleScene.quest.stack.wall.getView(); return { line: v.highlight.line, reason: v.highlight.reason, code: v.sourceLines[1] || "" }; });
    assert.deepEqual(v2, { line: 2, reason: "移開 <h2>", code: "<!-- 已移開 <h2> -->" });
    const fl2 = await assertFrameFits(page, `stack-2-remove-${tag}`);
    assert.equal(await fl2.locator(".hl").count(), 1);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 疊石 3 移除左框（留右框）
    await enter(page, "stack-3", "from-2");
    await resetRoom(page);
    await page.waitForTimeout(120);
    await stPut("wide", "split-left");
    await stPut("half", "split-right");
    await stRem("wide");
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v3 = await page.evaluate(() => { const v = battleScene.quest.stack.wall.getView(); return { line: v.highlight.line, reason: v.highlight.reason, code: v.sourceLines[0] || "" }; });
    assert.deepEqual(v3, { line: 1, reason: "移開 <p>", code: "<!-- 已移開左 <p> -->" });
    const fl3 = await assertFrameFits(page, `stack-3-remove-${tag}`);
    assert.equal(await fl3.locator(".hl").count(), 1);
    assert.equal(await fl3.locator("p.hl:not(.note)").count(), 0, "stack-3 移除左段時右段不可被高亮");
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 疊石 4 移除第二階（留第一階）
    await enter(page, "stack-4", "from-3");
    await resetRoom(page);
    await page.waitForTimeout(120);
    await stPut("one", "stair-1");
    await stPut("two", "stair-2");
    await stRem("two");
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v4 = await page.evaluate(() => { const v = battleScene.quest.stack.wall.getView(); return { line: v.highlight.line, reason: v.highlight.reason, code: v.sourceLines[2] || "" }; });
    assert.deepEqual(v4, { line: 3, reason: "移開 <li>", code: "  <!-- 已移開 <li> -->" });
    const fl4 = await assertFrameFits(page, `stack-4-remove-${tag}`);
    assert.equal(await fl4.locator(".hl").count(), 1);
    assert.equal(await fl4.locator("ol li").count(), 1, "stack-4 移除第二階後 ol 內僅能有 1 個真實 li");
    if (vp.width === 667) { await page.waitForTimeout(120); await shot(page, `stack-4-remove-${tag}`); }
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 疊石 7 移除第三項（留前兩項，零假第三個 li，原因為 移開 <li>）
    await enter(page, "stack-7", "from-6");
    await resetRoom(page);
    await page.waitForTimeout(120);
    await stPut("one", "stair-1");
    await stPut("two", "stair-2");
    await stPut("three", "stair-3");
    await stRem("three");
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v7 = await page.evaluate(() => { const v = battleScene.quest.stack.wall.getView(); return { line: v.highlight.line, reason: v.highlight.reason, code: v.sourceLines[3] || "" }; });
    assert.deepEqual(v7, { line: 4, reason: "移開 <li>", code: "  <!-- 已移開第三項 <li> -->" });
    const fl7 = await assertFrameFits(page, `stack-7-remove-${tag}`);
    assert.equal(await fl7.locator(".hl").count(), 1);
    assert.equal(await fl7.locator("ol li").count(), 2, "stack-7 移除第三項後 ol 內僅能有 2 個真實 li");
    await page.waitForTimeout(120);
    await shot(page, `stack-7-remove-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 疊石 7 子清單移除路徑：抱起當下與放回石堆後皆高亮移除註解而非現存 <li>（Astra R5 必修 2/3）
    await enter(page, "stack-7", "from-6");
    await resetRoom(page);
    await page.waitForTimeout(120);
    await stPut("one", "stair-1");
    await stPut("two", "stair-2");
    await stPut("rack", "mount");
    await stPut("three", "bridge-1");
    await stPut("dot", "bridge-2");
    await page.evaluate(() => battleScene.quest.stack.pick("dot"));
    await page.waitForFunction(() => Carry.holding()?.id === "dot", null, { timeout: 6000 });
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v7SubHeld = await page.evaluate(() => { const v = battleScene.quest.stack.wall.getView(); return { line: v.highlight.line, reason: v.highlight.reason, l3: v.sourceLines[3] || "", l4: v.sourceLines[4] || "" }; });
    assert.deepEqual(v7SubHeld, { line: 5, reason: "移開 <li>", l3: "    <li>掃把</li>", l4: "    <!-- 已移開 <li> -->" });
    const fl7sh = await assertFrameFits(page, `stack-7-sub-held-${tag}`);
    assert.equal(await fl7sh.locator(".hl").count(), 1);
    assert.equal(await fl7sh.locator("li").count(), 3);
    await page.waitForTimeout(120);
    await shot(page, `stack-7-sub-held-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());
    await page.evaluate(() => battleScene.quest.stack.drop("pile"));
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v7SubDrop = await page.evaluate(() => { const v = battleScene.quest.stack.wall.getView(); return { line: v.highlight.line, reason: v.highlight.reason, l3: v.sourceLines[3] || "", l4: v.sourceLines[4] || "" }; });
    assert.deepEqual(v7SubDrop, { line: 5, reason: "移開 <li>", l3: "    <li>掃把</li>", l4: "    <!-- 已移開 <li> -->" });
    const fl7sd = await assertFrameFits(page, `stack-7-sub-drop-${tag}`);
    assert.equal(await fl7sd.locator(".hl").count(), 1);
    assert.equal(await fl7sd.locator("li").count(), 3);
    await page.waitForTimeout(120);
    await shot(page, `stack-7-sub-drop-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 繼續移除 bridge-1（掃把）：不可退回 <!-- 子清單空 -->
    await page.evaluate(() => battleScene.quest.stack.pick("three"));
    await page.waitForFunction(() => Carry.holding()?.id === "three", null, { timeout: 6000 });
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v7B1Held = await page.evaluate(() => { const v = battleScene.quest.stack.wall.getView(); return { line: v.highlight.line, reason: v.highlight.reason, l3: v.sourceLines[3] || "" }; });
    assert.deepEqual(v7B1Held, { line: 4, reason: "移開 <li>", l3: "    <!-- 已移開 <li> -->" });
    const fl7b1h = await assertFrameFits(page, `stack-7-b1-held-${tag}`);
    assert.equal(await fl7b1h.locator(".hl").count(), 1);
    assert.equal(await fl7b1h.locator("li").count(), 2);
    await page.evaluate(() => Ch1BoardView.closeModal());
    await page.evaluate(() => battleScene.quest.stack.drop("pile"));
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v7B1Drop = await page.evaluate(() => { const v = battleScene.quest.stack.wall.getView(); return { line: v.highlight.line, reason: v.highlight.reason, l3: v.sourceLines[3] || "" }; });
    assert.deepEqual(v7B1Drop, { line: 4, reason: "移開 <li>", l3: "    <!-- 已移開 <li> -->" });
    const fl7b1d = await assertFrameFits(page, `stack-7-b1-drop-${tag}`);
    assert.equal(await fl7b1d.locator(".hl").count(), 1);
    assert.equal(await fl7b1d.locator("li").count(), 2);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 疊石 8 初始全框移除路徑：抱起當下與放回石堆後皆不可再顯示全框壓住石座（Astra R5 必修 1/3）
    await enter(page, "stack-8", "from-7");
    const s8InitCheck = await page.evaluate(() => {
      const v = battleScene.quest.stack.wall.getView();
      return { wideAt: battleScene.quest.stack.state.at.wide, code0: v.sourceLines[0] || "" };
    });
    assert.equal(s8InitCheck.wideAt, "whole");
    assert.match(s8InitCheck.code0, /全框壓住石座/);
    await page.evaluate(() => battleScene.quest.stack.pick("wide"));
    await page.waitForFunction(() => Carry.holding()?.id === "wide", null, { timeout: 6000 });
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v8Held = await page.evaluate(() => { const v = battleScene.quest.stack.wall.getView(); return { line: v.highlight.line, reason: v.highlight.reason, code0: v.sourceLines[0] || "", html: v.html }; });
    assert.equal(v8Held.line, 1);
    assert.equal(v8Held.reason, "移開 <p>");
    assert.match(v8Held.code0, /已拆下全框 <p>/);
    assert.ok(!v8Held.html.includes("全框壓住石座"));
    const fl8h = await assertFrameFits(page, `stack-8-whole-held-${tag}`);
    assert.equal(await fl8h.locator(".hl").count(), 1);
    await page.waitForTimeout(120);
    await shot(page, `stack-8-whole-held-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());
    await page.evaluate(() => battleScene.quest.stack.drop("pile"));
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v8Drop = await page.evaluate(() => { const v = battleScene.quest.stack.wall.getView(); return { line: v.highlight.line, reason: v.highlight.reason, code0: v.sourceLines[0] || "", html: v.html }; });
    assert.equal(v8Drop.line, 1);
    assert.equal(v8Drop.reason, "移開 <p>");
    assert.match(v8Drop.code0, /已拆下全框 <p>/);
    assert.ok(!v8Drop.html.includes("全框壓住石座"));
    const fl8d = await assertFrameFits(page, `stack-8-whole-drop-${tag}`);
    assert.equal(await fl8d.locator(".hl").count(), 1);
    await page.waitForTimeout(120);
    await shot(page, `stack-8-whole-drop-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 疊石 8 單放左段＋離房重進（Astra R6 P1）
    await stPut("wide", "split-left");
    const s8LeftWall = await page.evaluate(() => battleScene.quest.stack.wall.getView().wallBlocks[0].text);
    assert.equal(s8LeftWall, "左段已放・補右段 p");
    await enter(page, "stack-7", "from-8");
    await enter(page, "stack-8", "from-7");
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v8Left = await page.evaluate(() => {
      const v = battleScene.quest.stack.wall.getView();
      return { line: v.highlight.line, part: v.highlight.part, reason: v.highlight.reason, wb0: v.wallBlocks[0].text };
    });
    assert.equal(v8Left.line, 1);
    assert.equal(v8Left.part, "split-left");
    assert.ok(!v8Left.reason.includes("全框"), v8Left.reason);
    assert.equal(v8Left.wb0, "左段已放・補右段 p");
    const fl8l = await assertFrameFits(page, `stack-8-left-reopen-${tag}`);
    assert.equal(await fl8l.locator(".hl").count(), 1);
    await page.waitForTimeout(120);
    await shot(page, `stack-8-left-reopen-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 疊石 8 單放右段＋離房重進（Astra R6 P1）
    await stRem("wide");
    await stPut("half", "split-right");
    const s8RightWall = await page.evaluate(() => battleScene.quest.stack.wall.getView().wallBlocks[0].text);
    assert.equal(s8RightWall, "右段已放・補左段 p");
    await enter(page, "stack-7", "from-8");
    await enter(page, "stack-8", "from-7");
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v8Right = await page.evaluate(() => {
      const v = battleScene.quest.stack.wall.getView();
      return { line: v.highlight.line, part: v.highlight.part, reason: v.highlight.reason, wb0: v.wallBlocks[0].text };
    });
    assert.equal(v8Right.line, 1);
    assert.equal(v8Right.part, "split-right");
    assert.ok(!v8Right.reason.includes("全框"), v8Right.reason);
    assert.equal(v8Right.wb0, "右段已放・補左段 p");
    const fl8r = await assertFrameFits(page, `stack-8-right-reopen-${tag}`);
    assert.equal(await fl8r.locator(".hl").count(), 1);
    await page.waitForTimeout(120);
    await shot(page, `stack-8-right-reopen-${tag}`);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // 疊石 8 雙段拆左段（保持移除態優先順序與單段提示）
    await stPut("wide", "split-left");
    await stRem("wide");
    await page.keyboard.press("KeyB");
    await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
    const v8RemL = await page.evaluate(() => {
      const v = battleScene.quest.stack.wall.getView();
      return { line: v.highlight.line, code0: v.sourceLines[0] || "", reason: v.highlight.reason, wb0: v.wallBlocks[0].text };
    });
    assert.equal(v8RemL.line, 1);
    assert.match(v8RemL.code0, /已移開 <p>/);
    assert.equal(v8RemL.reason, "移開 <p>");
    assert.equal(v8RemL.wb0, "右段已放・補左段 p");
    const fl8rl = await assertFrameFits(page, `stack-8-rem-left-${tag}`);
    assert.equal(await fl8rl.locator(".hl").count(), 1);
    await page.evaluate(() => Ch1BoardView.closeModal());

    // Astra R8 回歸：frames-2 / frames-3 / frames-5 實機抱放移除原因零截斷＋截圖（雙尺寸）
    const checkFramesReason = async (expected, shotName) => {
      await page.keyboard.press("KeyB");
      await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 4000 });
      const info = await page.evaluate(() => {
        const fr = battleScene.quest.things.find(x => x.type === "fr-board")?.board;
        const v = fr?.wall?.getView?.();
        return {
          reason: v?.highlight?.reason || "",
          domReason: document.getElementById("ch1BoardReason")?.textContent || "",
        };
      });
      assert.equal(info.reason, expected, `${shotName} view reason 不符：${info.reason}`);
      assert.equal(info.domReason, expected, `${shotName} DOM reason 不符：${info.domReason}`);
      assert.equal((info.reason.match(/"/g) || []).length % 2, 0, `${shotName} 雙引號不成對`);
      assert.doesNotMatch(info.reason, /\b(href|src|alt)=/, `${shotName} 含原始屬性`);
      assert.ok(Array.from(info.reason).length <= 12, `${shotName} 超過 12 字`);
      await page.waitForTimeout(120);
      await shot(page, shotName);
      await page.evaluate(() => Ch1BoardView.closeModal());
    };
    const frAct = async (type, id) => {
      await page.evaluate(([t, i]) => battleScene.quest.things.find(x => x.type === "fr-board")?.board.act(t, i), [type, id]);
    };

    // frames-2: 抱起地面 crow（state.hold，不改網頁內容）並放下 crow 觸發 diffHighlight
    await enter(page, "frames-2", "to-f1");
    await frAct("pick", "crow");
    await page.waitForFunction(() => Carry.holding()?.id === "crow", null, { timeout: 6000 });
    await frAct("drop", "home:A");
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await checkFramesReason("放下鴉島門牌", `frames-2-drop-crow-${tag}`);

    // frames-3: 放入 fall → 抱起移開 → 放下
    await enter(page, "frames-3", "to-f2");
    const f3HasFall = await page.evaluate(() => battleScene.quest.things.find(x => x.type === "fr-board")?.board.state.at.fall === "frame");
    if (!f3HasFall) {
      await frAct("pick", "fall");
      await page.waitForFunction(() => Carry.holding()?.id === "fall", null, { timeout: 6000 });
      await frAct("put", "frame");
      await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    }
    await frAct("pick", "fall");
    await page.waitForFunction(() => Carry.holding()?.id === "fall", null, { timeout: 6000 });
    assert.equal(await page.evaluate(() => battleScene.quest.things.find(x => x.type === "fr-board")?.board.wall.getView().highlight.reason), "移開瀑布畫");
    await frAct("drop", "home:A");
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await checkFramesReason("放下瀑布畫", `frames-3-drop-fall-${tag}`);

    // frames-5: 先修妥 card1 為 litLamp（error === false）再移開 card2 上的 ladderWords 並放下
    await page.evaluate(() => { const w = zoneWorld("ch1-frames"); w.puzzle = { ...w.puzzle, "frames-5-demo": { seen: true } }; });
    await enter(page, "frames-5", "to-f4");
    await frAct("pick", "fire");
    await page.waitForFunction(() => !!Carry.holding(), null, { timeout: 6000 });
    await frAct("drop", "home:A");
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await frAct("pick", "litLamp");
    await page.waitForFunction(() => !!Carry.holding(), null, { timeout: 6000 });
    await frAct("put", "card1");
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await frAct("pick", "ladderWords");
    await page.waitForFunction(() => !!Carry.holding(), null, { timeout: 6000 });
    await frAct("drop", "home:A");
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await checkFramesReason("放下石階牌", `frames-5-drop-alt-${tag}`);

    // frames-7: 抱起與放下 doorPic（Astra R8 第 4 條重現路徑）
    await enter(page, "frames-7");
    await frAct("pick", "doorPic");
    await page.waitForFunction(() => Carry.holding()?.id === "doorPic", null, { timeout: 6000 });
    await frAct("drop", "home:A");
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await checkFramesReason("放下門畫", `frames-7-drop-door-${tag}`);

    // Astra R9 回歸 P1-01：frames-7 錯放瀑布畫到中區＋移開不可顯示「梯畫補進中區」
    await frAct("pick", "fall");
    await page.waitForFunction(() => Carry.holding()?.id === "fall", null, { timeout: 6000 });
    await frAct("put", "stairs");
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await checkFramesReason("中區放入瀑布畫", `frames-7-wrong-stairs-${tag}`);
    await frAct("pick", "fall");
    await page.waitForFunction(() => Carry.holding()?.id === "fall", null, { timeout: 6000 });
    await checkFramesReason("移開瀑布畫", `frames-7-rem-stairs-${tag}`);
    await frAct("drop", "home:A");
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });

    // Astra R9 回歸 P1-02：frames-8 橋框移除與放錯吊燈畫不可宣稱「石橋圖接通對岸」
    await enter(page, "frames-8");
    await frAct("pick", "crow");
    await page.waitForFunction(() => Carry.holding()?.id === "crow", null, { timeout: 6000 });
    await frAct("put", "door1");
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await page.evaluate(() => { const q = battleScene.quest, b = q.things.find(t => t.type === "fr-board").board, i = PuzzleFrames.rooms[b.room].islands["B"]; q.place(i.arrive + b.ox, i.y ?? GROUND_Y); });
    await page.waitForFunction(() => {
      const b = battleScene.quest.things.find(x => x.type === "fr-board")?.board;
      return b?.state?.island === "B" && !Carry.busy() && !battleScene.quest.busy && battleScene.quest.phase !== "scene";
    }, null, { timeout: 8000 });
    await frAct("pick", "bridgePic");
    await page.waitForFunction(() => Carry.holding()?.id === "bridgePic", null, { timeout: 6000 });
    await frAct("put", "bridgeFrame");
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    assert.equal(await page.evaluate(() => battleScene.quest.things.find(x => x.type === "fr-board")?.board.wall.getView().highlight.reason), "石橋圖接通對岸");
    await frAct("pick", "bridgePic");
    await page.waitForFunction(() => Carry.holding()?.id === "bridgePic", null, { timeout: 6000 });
    await checkFramesReason("移開石橋畫", `frames-8-rem-bridge-${tag}`);
    await frAct("drop", "home:B");
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await frAct("pick", "lampPic");
    await page.waitForFunction(() => Carry.holding()?.id === "lampPic", null, { timeout: 6000 });
    await frAct("put", "bridgeFrame");
    await page.waitForFunction(() => !Carry.holding() && !Carry.busy(), null, { timeout: 6000 });
    await checkFramesReason("橋框放錯吊燈畫", `frames-8-wrong-bridge-${tag}`);

    assert.deepEqual(errors, [], errors.join("\n"));
  }
});
