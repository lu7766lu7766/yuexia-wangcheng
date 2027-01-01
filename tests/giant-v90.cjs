/* v90 石巨人之廳：真的用按鍵（手機用搖桿和跳躍鈕）把十房走完。三職業不變身、不二段跳；測試開關關閉。
   SHOTS=資料夾 時另存截圖（進房、解到一半、解開、巨人坐回／起身／扛人）。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.SHOTS || '';
const DESKTOP = { width: 1280, height: 720 }, PHONE = { width: 844, height: 390 };

async function open(t, { job = 'builder', viewport = DESKTOP, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => {
    if (/Service worker is disabled because the context is sandboxed/i.test(e.message || '')) return;
    errors.push(e.stack || e.message);
  }); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await boot(page);
  await page.evaluate(async job => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(job); startGame(); }, job);
  await inRoom(page, 'trunk-hall');
  await openGates(page);
  const cdp = touch ? await context.newCDPSession(page) : null;
  return driver(page, cdp);
}
const boot = page => page.evaluate(() => { TRIAL.on = false; AIR_JUMP.trial = false; });
const openGates = page => page.evaluate(() => { Gates.entered.add(S.cls + '/ch1-boss'); Gates.entered.add(S.cls + '/ch1-giant'); });
const inRoom = (page, key) => page.waitForFunction(k => {
  const q = battleScene?.quest; return q && q.key === k && battleScene.hero?.body?.blocked.down && !q.busy && !enteringExplore;
}, key, { timeout: 30000 });

/* 每一幀量一次：主角（看得到的像素）和頭上符號有沒有超出畫面上緣，或被血條、選單鈕、小地圖蓋住 */
const watchHero = page => page.evaluate(() => {
  const boxes = new Map(), bad = window.__covered = {};
  window.__frames = 0;
  const alphaBox = f => {
    const id = f.texture.key + ':' + f.name;
    if (!boxes.has(id)) {
      const c = document.createElement('canvas'); c.width = f.realWidth; c.height = f.realHeight;
      const x = c.getContext('2d', { willReadFrequently: true });
      HeroPack.draw(x, f);
      const a = x.getImageData(0, 0, c.width, c.height).data;
      let l = c.width, t = c.height, r = 0, b = 0;
      for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) if (a[(y * c.width + i) * 4 + 3] > 40) { l = Math.min(l, i); r = Math.max(r, i); t = Math.min(t, y); b = Math.max(b, y); }
      boxes.set(id, { l, t, r, b });
    }
    return boxes.get(id);
  };
  const tick = () => {
    requestAnimationFrame(tick);
    const s = typeof battleScene !== 'undefined' && battleScene, q = s && s.quest, h = s && s.heroVisual;
    const canvas = document.querySelector('#phaser-wrap canvas');
    if (!q || !h?.visible || !canvas || !q.key?.startsWith('giant-') || QuestUi.open) return;
    if (!q.riding && !s.hero.body?.blocked.down) return; /* 量站著（含站在巨人手上）的時候，跳到一半不算 */
    if (s.cameras.main.scrollX < -1) return; /* v93 從上一間掉進來，鏡頭還在滑進這一間（約半秒）：不算擋住 */
    window.__frames++;
    const R = canvas.getBoundingClientRect(), k = R.width / s.scale.width, cam = s.cameras.main;
    const screen = (x, y, w, ht, fixed) => ({ l: R.left + (x - (fixed ? 0 : cam.scrollX)) * k, t: R.top + (y - (fixed ? 0 : cam.scrollY)) * k, r: R.left + (x + w - (fixed ? 0 : cam.scrollX)) * k, b: R.top + (y + ht - (fixed ? 0 : cam.scrollY)) * k });
    const f = h.frame, a = alphaBox(f), sx = Math.abs(h.scaleX), sy = Math.abs(h.scaleY);
    const left = h.x - h.displayOriginX * sx + (h.flipX ? f.cutWidth - a.r : a.l) * sx;
    const mine = [['主角', screen(left, h.y - h.displayOriginY * sy + a.t * sy, (a.r - a.l) * sx, (a.b - a.t) * sy)]];
    const mark = s.heroMark?.im;
    if (mark?.visible) { const m = mark.getBounds(); mine.push(['頭上符號', screen(m.x + m.width * .25, m.y + m.height * .2, m.width * .5, m.height * .6)]); }
    const hud = ['.hud-avatar', '.hud-bars', '#btnMap', '#btnEquip', '#btnMenu'].map(sel => {
      const el = document.querySelector(sel), b = el?.getBoundingClientRect();
      return b && b.width ? [sel, { l: b.left, t: b.top, r: b.right, b: b.bottom }] : null;
    }).filter(Boolean);
    if (q.mapG && q.mapG.alpha > .5) { /* 人走到縮小的小地圖底下時它會淡到看得見人 */
      const z = q.mapG.scaleX, ox = q.mapG.x, oy = q.mapG.y;
      hud.push(['小地圖', screen(ox + 962 * z, oy + 96 * z, 188 * z, 110 * z, true)]);
    }
    for (const [who, m] of mine) {
      if (m.t < R.top - 1) bad[q.key + ' ' + who + ' 超出上緣'] ||= { x: Math.round(h.x), y: Math.round(s.hero.y), top: Math.round(m.t) };
      for (const [name, b] of hud) if (Math.min(m.r, b.r) - Math.max(m.l, b.l) > 4 && Math.min(m.b, b.b) - Math.max(m.t, b.t) > 4) bad[q.key + ' ' + who + ' 被 ' + name + ' 蓋住'] ||= { x: Math.round(h.x), y: Math.round(s.hero.y) };
    }
  };
  requestAnimationFrame(tick);
});

function driver(page, cdp) {
  const d = {
    page,
    info: () => page.evaluate(() => {
      const s = battleScene, q = s.quest, h = s.hero, g = q.giant;
      return { room: q.key, x: Math.round(h.x), y: Math.round(h.body.bottom), phase: q.phase, form: s.form, air: h.body.blocked.down ? 0 : 1,
        held: g ? g.heldId() : '', at: g ? { ...g.state.at } : {}, solved: [...zoneWorld(q.zoneId).solved], busy: !!g?.busy, scroll: s.cameras.main.scrollX };
    }),
    at: async id => (await d.info()).at[id],
    wait: ms => page.waitForTimeout(ms),
    async shot(name) {
      if (!SHOTS) return;
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, `${cdp ? 'phone' : 'desk'}-${name}.png`) });
    },
    /* 按住往某個方向，回傳放開用的函式 */
    async hold(dir) {
      if (!cdp) {
        const key = dir > 0 ? 'ArrowRight' : 'ArrowLeft';
        await page.keyboard.down(key); return () => page.keyboard.up(key);
      }
      const b = await page.locator('#joyZone').boundingBox(), x = b.x + Math.min(110, b.width / 2), y = b.y + b.height - 90;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 70 * dir, y }] });
      return () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    },
    async walk(x, tol = 16) {
      for (let tries = 0; tries < 14; tries++) {
        const i = await d.info(), gap = x - i.x;
        if (Math.abs(gap) <= tol) return;
        const dir = Math.sign(gap), release = await d.hold(dir);
        if (Math.abs(gap) > 60) await page.waitForFunction(([x, dir]) => dir * (x - battleScene.hero.x) < 24, [x, dir], { polling: 'raf', timeout: 15000 }).catch(() => {});
        else await page.waitForTimeout(Math.max(16, Math.abs(gap) * 2.4));
        await release(); await page.waitForTimeout(90);
      }
      assert.fail(`走不到 x=${x}：${JSON.stringify(await d.info())}`);
    },
    /* 頭上出現符號，按上觸發 */
    async up() {
      if (!cdp) { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(110); await page.keyboard.up('ArrowUp'); }
      else {
        const b = await page.locator('#joyZone').boundingBox(), x = b.x + Math.min(110, b.width / 2), y = b.y + b.height - 90;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 60 }] });
        await page.waitForTimeout(120);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      await page.waitForTimeout(360);
    },
    async act(x) { await d.walk(x); await d.wait(120); await d.up(); },
    /* 右上角重置鍵（確認之後那一步）；解開的房沒得重置，回 false */
    async reset() {
      await d.idle();
      await page.waitForFunction(() => !battleScene.quest.busy && !battleScene.quest.resetBlock(), null, { timeout: 10000 });
      const did = await page.evaluate(() => { const q = battleScene.quest; q.doReset(); return battleScene.quest !== q; });
      await d.wait(600); await d.idle();
      return did;
    },
    /* 抱起在 from 的東西，放到 to */
    async move(id, from, to) {
      await d.act(from);
      assert.equal((await d.info()).held, id, `在 x=${from} 抱不起 ${id}：${JSON.stringify(await d.info())}`);
      await d.act(to);
    },
    async jump() {
      if (!cdp) { await page.keyboard.down('Space'); await page.waitForTimeout(260); await page.keyboard.up('Space'); }
      else { /* 按住跳躍鈕（輕點是小跳） */
        const b = await page.locator('#tJump').boundingBox();
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
        await page.waitForTimeout(260);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      await page.waitForTimeout(250);
      await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { timeout: 8000 });
      await page.waitForTimeout(120);
    },
    /* 往右走、跳過地板上的缺口（手機是兩根手指：搖桿不放開，另一指按住跳躍鈕） */
    async hopOver(from, past) {
      const until = () => page.waitForFunction(x => battleScene.hero.x > x && battleScene.hero.body.blocked.down, past, { timeout: 8000 });
      const near = () => page.waitForFunction(x => battleScene.hero.x >= x, from, { polling: 'raf', timeout: 8000 });
      if (!cdp) {
        await page.keyboard.down('ArrowRight');
        try { await near(); await page.keyboard.down('Space'); await until(); } finally { await page.keyboard.up('Space'); await page.keyboard.up('ArrowRight'); }
      } else {
        const j = await page.locator('#joyZone').boundingBox(), x = j.x + Math.min(110, j.width / 2), y = j.y + j.height - 90;
        const b = await page.locator('#tJump').boundingBox(), stick = { x: x + 70, y, id: 0 };
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [stick] });
        try {
          await near();
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stick, { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 1 }] });
          await until();
        } finally { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      }
      await page.waitForTimeout(150);
    },
    async hop(x, level) {
      await d.walk(x); await d.jump();
      const i = await d.info(); assert.ok(Math.abs(i.y - level) < 14, `跳不上 ${level}：${JSON.stringify(i)}`);
    },
    /* 走到房間邊緣換房 */
    async leave(dir, to) {
      const release = await d.hold(dir);
      try { await inRoom(page, to); } finally { await release(); }
      await page.waitForTimeout(500);
    },
    async door(x, to) { await d.walk(x); await d.wait(150); await d.up(); await inRoom(page, to); await page.waitForTimeout(500); },
    /* 對話一路按完 */
    async talk() {
      for (let i = 0; i < 40; i++) {
        const open = await page.evaluate(() => QuestUi.open && QuestUi.mode === 'say');
        if (!open) return;
        await page.evaluate(() => { QuestUi.lock = 0; });
        if (cdp) await page.locator('#questUi').tap(); else await page.keyboard.press('Enter');
        await page.waitForTimeout(150);
      }
    },
    solved: async flag => (await d.info()).solved.includes(flag),
    async untilSolved(flag, ms = 20000) {
      await page.waitForFunction(f => zoneWorld(battleScene.quest.zoneId).solved.includes(f) && !battleScene.quest.giant?.busy && !battleScene.quest.riding && battleScene.quest.phase !== 'scene' && (typeof Ch1BoardView === 'undefined' || !Ch1BoardView.isOpen()), flag, { timeout: ms });
      await page.waitForTimeout(500);
    },
    async idle() { await page.waitForFunction(() => !battleScene.quest.giant?.busy && battleScene.quest.phase !== 'scene', null, { timeout: 20000 }); await page.waitForTimeout(250); },
    /* 連拍一段演出 */
    async film(name, n, every) { for (let i = 0; i < n && SHOTS; i++) { await d.shot(`${name}-${i}`); await page.waitForTimeout(every); } }
  };
  return d;
}

/* ===== 各房解法（全部只用走、跳、按上） ===== */
const ROOMS = {
  async 1(d) {
    await d.shot('r01-enter');
    await d.act(520); await d.page.waitForFunction(() => QuestUi.open); await d.shot('r01-talk'); await d.talk();
    await d.walk(930); await d.shot('r01-solved');
    await d.leave(1, 'giant-2');
  },
  async 2(d) {
    await d.shot('r02-enter');
    /* 深谷：走不過去 */
    await d.walk(1100); const release = await d.hold(1); await d.wait(900); await release();
    assert.ok((await d.info()).x < 1200, '沒解開不能過深谷');
    /* 先故意裝錯：頭和腳對調 */
    await d.move('head', 590, 715); await d.move('body', 495, 840); await d.shot('r02-half'); await d.move('foot', 400, 970);
    await d.act(1100); await d.film('r02-wobble', 6, 260); await d.idle(); await d.shot('r02-sitback');
    assert.equal(await d.solved('giant-2'), false);
    /* 只改錯的兩塊 */
    await d.act(715); await d.act(590); await d.act(970); await d.act(400);
    await d.move('head', 590, 970); await d.move('foot', 400, 715);
    assert.deepEqual(await d.at('body'), 'slot_body', '裝對的留在原位');
    await d.act(1100); await d.film('r02-ride', 16, 280); await d.untilSolved('giant-2');
    const i = await d.info(); assert.ok(i.x > 1360 && i.y === 470, '被放到對岸：' + JSON.stringify(i));
    await d.shot('r02-solved');
    /* v95 對岸地板有往巨人腳下的缺口（x1655～1765）：跳過去再往右走 */
    await d.hopOver(1600, 1780);
    await d.leave(1, 'giant-3');
  },
  async 3(d) {
    await d.shot('r03-enter');
    await d.act(870); assert.equal((await d.info()).held, '', '石蓋蓋著，空手按了沒事');
    await d.move('body', 370, 740);
    await d.move('name', 640, 980); await d.shot('r03-half');
    await d.act(1130); await d.idle(); await d.shot('r03-fail'); /* 金框空著 */
    assert.equal(await d.solved('giant-3'), false);
    await d.move('gauge', 550, 870);
    await d.act(1130); await d.film('r03-stand', 6, 300); await d.untilSolved('giant-3'); await d.shot('r03-solved');
    await d.leave(1, 'giant-4');
  },
  async 4(d) {
    await d.shot('r04-enter');
    await d.move('blank_1', 470, 880);
    await d.act(370); await d.film('r04-scout', 8, 260); await d.idle(); /* 素石：照亮遠處一瞬間 */
    await d.act(880); await d.act(470); assert.equal(await d.at('blank_1'), 'home:west');
    await d.move('glyph_1', 620, 880);
    await d.act(370); await d.film('r04-fly', 4, 260); await d.idle(); await d.shot('r04-half');
    await d.act(695); await d.hop(930, 355); await d.act(960); assert.equal(await d.at('glyph_2'), 'slot_2');
    await d.act(1070); await d.idle();
    await d.walk(860); await d.wait(600);
    await d.act(770); await d.hop(930, 355); await d.hop(1065, 240); await d.act(1120); assert.equal(await d.at('glyph_3'), 'slot_3');
    await d.act(1240); await d.untilSolved('giant-4'); await d.shot('r04-solved');
    await d.walk(1400); await d.leave(1, 'giant-5');
  },
  async 5(d) {
    await d.shot('r05-enter');
    await d.move('g_5', 420, 880); await d.move('g_3', 600, 995); await d.move('n_ok', 780, 1110);
    await d.act(1230); await d.wait(500); await d.shot('r05-steam'); await d.idle();
    assert.equal(await d.solved('giant-5'), false);
    await d.act(880); await d.act(420);
    await d.shot('r05-half');
    await d.move('g_2', 510, 880);
    await d.act(1230); await d.film('r05-stand', 5, 330); await d.untilSolved('giant-5'); await d.shot('r05-solved');
    await d.page.evaluate(() => { FOES.off = false; battleScene.invulnUntil = 1e12; }); /* 下一間有伏擊，要真的放怪 */
    await d.leave(1, 'giant-6');
  },
  async 6(d) {
    await d.page.waitForTimeout(900); await d.shot('r06-enter');
    assert.equal(await d.solved('giant-ambush'), false, '怪還在');
    assert.ok(await d.page.evaluate(() => battleScene.mobs.getChildren().length) >= 3, '伏擊有放怪');
    assert.deepEqual(await d.page.evaluate(() => battleScene.mobs.getChildren().map(m => m.getData('kind')).sort()), ['boneguard', 'boneguard', 'rollbug']);
    await d.page.evaluate(() => { battleScene.invulnUntil = 0; battleScene.__low = battleScene.hp; battleScene.__lowT = setInterval(() => (battleScene.__low = Math.min(battleScene.__low, battleScene.hp)), 50); });
    /* 電腦很忙時這個自動打法會慢半拍、被打倒，回到上一房的存檔燈：跟玩家一樣走回來再打，最多倒四次 */
    let falls = 0;
    for (let i = 0; i < 160 && !(await d.solved('giant-ambush')); i++) {
      if (await d.page.evaluate(() => battleScene.dead || battleScene.quest?.key !== 'giant-6')) {
        assert.ok(++falls <= 4, '第 6 房伏擊連倒五次，太難了');
        await inRoom(d.page, 'giant-5'); await d.page.waitForTimeout(600); await d.leave(1, 'giant-6'); await d.page.waitForTimeout(900);
        continue;
      }
      /* 打怪：靠近最近的一隻、按攻擊（不開無敵，血量要撐得住） */
      const near = await d.page.evaluate(() => {
        const s = battleScene;
        const m = s.mobs.getChildren().filter(m => m.active && !m.getData('dead')).sort((a, b) => Math.abs(a.x - s.hero.x) - Math.abs(b.x - s.hero.x))[0];
        return m ? { dx: m.x - s.hero.x } : null;
      });
      if (!near) { await d.page.waitForTimeout(300); continue; }
      const release = await d.hold(Math.sign(near.dx) || 1); await d.page.waitForTimeout(Math.min(500, Math.max(30, (Math.abs(near.dx) - 70) * 3))); await release();
      for (let k = 0; k < 3; k++) { if (await d.page.locator('#tAtk').isVisible()) await d.page.locator('#tAtk').tap(); else await d.page.keyboard.press('KeyZ'); await d.page.waitForTimeout(330); }
      await d.page.waitForTimeout(350);
    }
    await d.untilSolved('giant-ambush', 5000); await d.shot('r06-solved');
    const hp = await d.page.evaluate(() => { clearInterval(battleScene.__lowT); return { low: battleScene.__low, max: battleScene.maxhp }; });
    console.log(`第 6 房伏擊（${await d.page.evaluate(() => S.job)}）：最低血量 ${hp.low}/${hp.max}、倒下 ${falls} 次`);
    await d.page.evaluate(() => { FOES.off = true; });
    /* v92：石座拿疾行獸印 → 化狼鑽過低石樑（停在煞車台）→ 走樓梯 */
    assert.equal(await d.page.evaluate(() => abilityOwned('wolf')), false);
    await d.page.waitForFunction(() => battleScene.quest.thing('ability-wolf').use, null, { timeout: 8000 });
    await d.act(720);
    await d.page.waitForFunction(() => abilityOwned('wolf') && battleScene.quest.phase === 'explore', null, { timeout: 15000 });
    await d.page.evaluate(() => battleScene.loadFormArt('wolf'));
    await d.walk(795);
    const face = await d.hold(1); await d.wait(40); await face();
    if (await d.page.locator('.t-wolf').isVisible()) await d.page.locator('.t-wolf').tap(); else await d.page.keyboard.press('Digit1', { delay: 90 });
    await d.page.waitForFunction(() => battleScene.quest.routeDone('giant-beam') && battleScene.form === '人' && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
    /* 掉進 x1090～1210 落井 */
    await d.walk(1150, 18); await inRoom(d.page, 'giant-7'); await d.wait(500);
  },
  async 7(d) {
    const OX = 380;
    await d.shot('r07-enter');
    await d.move('foot', 732 + OX, 435 + OX); await d.move('body', 800 + OX, 550 + OX); await d.move('head', 868 + OX, 665 + OX); await d.shot('r07-half');
    await d.act(295 + OX); await d.film('r07-latch', 5, 350); await d.idle(); await d.shot('r07-latched');
    await d.act(435 + OX); await d.act(935 + OX); await d.act(550 + OX); await d.act(1050 + OX); await d.act(665 + OX); await d.act(1165 + OX);
    assert.deepEqual([await d.at('foot'), await d.at('body'), await d.at('head')], ['up_foot', 'up_body', 'up_head']);
    await d.act(1330 + OX); await d.film('r07-ride', 14, 300); await d.untilSolved('giant-7');
    const i = await d.info(); assert.ok(i.x >= 1540 + OX && i.y === 240, '被放到高廊：' + JSON.stringify(i));
    await d.shot('r07-solved');
    await d.leave(1, 'giant-8');
  },
  async 8(d) {
    await d.walk(300); await d.shot('r08-enter');
    await d.move('foot', 360, 610); await d.move('body', 445, 720); await d.move('head', 530, 835); await d.shot('r08-half');
    const up = async (id, from, slot, x) => {
      await d.act(from); assert.equal((await d.info()).held, id);
      await d.hop(940, 355); await d.act(x); assert.equal(await d.at(id), slot);
      await d.walk(880); await d.wait(600);
    };
    await up('g_1', 985, 'pwr_foot', 980); await up('g_4', 1155, 'pwr_head', 1220); await up('n_ok', 1240, 'pwr_body', 1100);
    await d.shot('r08-loaded');
    await d.act(1340); await d.film('r08-ride', 16, 290); await d.untilSolved('giant-8');
    const i = await d.info(); assert.ok(i.x > 1420 && i.y === 240, '被送上高廊：' + JSON.stringify(i));
    await d.shot('r08-solved');
    await d.door(1648, 'giant-9');
  }
};

/* 守衛：走過去 → 出題 → 答題 → 對戰（王的招式是整合時換上的占位，這裡把血量壓到一下就倒，只驗流程與獎勵） */
async function guard(d) {
  const page = d.page;
  await page.waitForTimeout(800); await d.shot('r09-enter');
  await d.walk(520, 30); await d.wait(200); await d.up();
  await page.waitForFunction(() => QuestUi.open, null, { timeout: 30000 });
  await d.shot('r09-ask'); await d.talk();
  await page.waitForFunction(() => QuestUi.open && QuestUi.mode !== 'say', null, { timeout: 30000 });
  await d.shot('r09-quiz');
  /* 兩頁題目都答對 → 守衛放話 → 開打 */
  for (let step = 0; step < 30 && await page.evaluate(() => battleScene.quest.phase === 'explore'); step++) {
    const kind = await page.evaluate(() => {
      if (!QuestUi.open) return 'wait';
      if (QuestUi.mode === 'say') return 'say';
      QuestUi.lock = 0;
      if (document.querySelector('.q-submit')) return battleScene.quest.deal.map(it => it.ansIndex);
      return 'card';
    });
    if (Array.isArray(kind)) { /* 題目：按實際的選項按鈕 */
      for (const [row, opt] of kind.entries()) await page.locator(`#questUi li[data-row="${row}"] button[data-opt="${opt}"]`).click();
      await page.locator('#questUi .q-submit').click();
    } else if (kind === 'card') await page.locator('#questUi .primary').click();
    if (kind === 'say') await d.talk();
    await page.waitForTimeout(700);
  }
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 30000 }).catch(async e => { await d.shot('r09-stuck'); console.log(await page.evaluate(() => JSON.stringify({ phase: battleScene.quest.phase, mode: QuestUi.open && QuestUi.mode, busy: battleScene.quest.busy, q: battleScene.quest.q, text: document.querySelector('#questUi')?.innerText.slice(0, 300) }))); throw e; });
  await page.waitForTimeout(1500); await d.shot('r09-fight');
  assert.deepEqual(await page.evaluate(() => [battleScene.boss.texture.key, battleScene.quest.data.boss.moves]), ['foe-guard-headless', ['lampSwing', 'giantStomp']], '對戰的是無頭石衛');
  await page.evaluate(() => { battleScene.invulnUntil = 1e12; battleScene.boss.setData('hp', 1); });
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => ({ phase: battleScene.quest.phase, dx: battleScene.boss.x - battleScene.hero.x }));
    if (st.phase !== 'fight') break;
    const go = await d.hold(Math.sign(st.dx) || 1); await page.waitForTimeout(Math.min(600, Math.max(20, (Math.abs(st.dx) - 90) * 3))); await go();
    if (await page.locator('#tAtk').isVisible()) await page.locator('#tAtk').tap(); else await page.keyboard.press('KeyZ');
    await page.waitForTimeout(400);
  }
  await page.waitForFunction(() => QuestUi.mode === 'say', null, { timeout: 40000 }); /* v97 倒下先說一句，說完才結算 */
  assert.equal(await page.evaluate(() => $('questLine').textContent === StoryBeats.byId('guard-giant').lines[0]), true);
  await page.evaluate(() => { QuestUi.lock = 0; QuestUi.next(); });
  await page.waitForFunction(() => QuestUi.open && QuestUi.mode === 'card', null, { timeout: 40000 });
  await d.shot('r09-result');
  assert.equal(await d.solved('giant-guard'), true);
}

async function walkThrough(d) {
  if (process.env.ROOM === '9') { await enter(d, 'giant-9', 'back'); return guard(d); }
  await d.page.evaluate(() => Zones.enter('giant-1', 'to-fork'));
  await inRoom(d.page, 'giant-1'); await d.page.waitForTimeout(1200);
  for (let n = 1; n <= 8; n++) await ROOMS[n](d);
  await guard(d);
}

const RUNS = [['builder', DESKTOP, false, '電腦'], ['mechanic', DESKTOP, false, '電腦'], ['appraiser', PHONE, true, '手機 844×390']];
for (const [job, viewport, touch, where] of RUNS) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(job)) continue;
  test(`石巨人之廳全部走完：${job}・${where}（不變身、不二段跳）`, { timeout: 900000 }, async t => {
    const d = await open(t, { job, viewport, touch });
    await watchHero(d.page);
    await walkThrough(d);
    const seen = await d.page.evaluate(() => ({ frames: window.__frames, covered: window.__covered }));
    assert.ok(seen.frames > 2000, '量到的畫面太少 ' + seen.frames);
    assert.deepEqual(seen.covered, {}, '主角或頭上符號被擋住');
    const i = await d.page.evaluate(() => ({ solved: zoneWorld('ch1-giant').solved, form: battleScene.form, trial: [TRIAL.on, AIR_JUMP.trial] }));
    for (const flag of ['giant-2', 'giant-3', 'giant-4', 'giant-5', 'giant-ambush', 'giant-7', 'giant-8', 'giant-guard']) assert.ok(i.solved.includes(flag), '缺 ' + flag);
    assert.deepEqual(i.trial, [false, false]);
  });
}

/* 之後的測試不需要走前面的房：直接進指定房 */
async function enter(d, room, at = '') {
  await d.page.evaluate(([k, a]) => { battleScene.quest.old = true; Zones.enter(k, a); }, [room, at]);
  await d.page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old);
  await inRoom(d.page, room); await d.page.waitForTimeout(900);
}

test('離房再進、重置、讀檔：裝好的留著，手上的回原位', { timeout: 300000 }, async t => {
  if (process.env.ONLY && !process.env.ONLY.includes('extra')) return t.skip();
  const d = await open(t), page = d.page;
  await enter(d, 'giant-2', 'to-1');
  await page.evaluate(() => { battleScene.quest.idle = 75000; });
  await page.waitForFunction(() => document.getElementById('tutorialMsg').textContent.startsWith('工頭：'), null, { timeout: 10000 });
  await d.move('foot', 400, 715); await d.act(495); assert.equal((await d.info()).held, 'body');
  await d.walk(300); await d.leave(-1, 'giant-1');
  await d.leave(1, 'giant-2');
  assert.equal(await d.at('foot'), 'slot_foot'); assert.equal(await d.at('body'), 'home:floor'); assert.equal((await d.info()).held, '');
  /* 讀檔 */
  await page.evaluate(() => save(true));
  await page.reload(); await page.waitForFunction(() => preloadState.done); await boot(page);
  await page.evaluate(async () => { await showSelect(); });
  await page.evaluate(() => { S.tutorialDone = true; FOES.off = true; Gates.entered.add(S.cls + '/ch1-boss'); Gates.entered.add(S.cls + '/ch1-giant'); });
  assert.equal(await page.evaluate(() => zoneWorld('ch1-giant').puzzle['giant-2'].at.includes('foot:slot_foot')), true, '自動存檔留著盤面');
  await page.evaluate(() => startGame()); await page.waitForFunction(() => battleScene?.quest?.key); await page.waitForTimeout(1200);
  await openGates(page);
  if ((await d.info()).room !== 'giant-2') await enter(d, 'giant-2', 'to-1');
  assert.equal(await d.at('foot'), 'slot_foot', '讀檔後石頭還在槽裡');
  /* 重置 */
  assert.equal(await d.reset(), true);
  assert.equal(await d.at('foot'), 'home:floor');
  /* 解開以後沒得重置 */
  await d.move('foot', 400, 715); await d.move('body', 495, 840); await d.move('head', 590, 970); await d.act(1100); await d.untilSolved('giant-2');
  await enter(d, 'giant-2', 'to-1'); await d.shot('r02-revisit');
  assert.equal(await page.evaluate(() => battleScene.quest.goal()), '目標：到對岸的缺口跳下去（往右是支線）'); /* v95：主線過了深谷改從缺口跳下去到巨人腳下 */
  assert.equal(await d.reset(), false); assert.equal(await d.at('foot'), 'slot_foot');
  /* 回來的路：按拉桿叫牠扛過去，對岸的柱子扛回來 */
  await d.act(1100); await d.page.waitForFunction(() => battleScene.quest.riding); await d.idle(); await d.wait(1500);
  let i = await d.info(); assert.ok(i.x > 1360 && i.y === 470, '扛過去：' + JSON.stringify(i));
  await d.act(1480); await d.page.waitForFunction(() => battleScene.quest.riding); await d.idle(); await d.wait(1500);
  i = await d.info(); assert.ok(i.x < 1190 && i.y === 470, '扛回來：' + JSON.stringify(i));
  /* 第 7 房：門閂扣住後讀檔也扣著 */
  const OX = 380;
  await enter(d, 'giant-7', 'to-6');
  await d.move('foot', 732 + OX, 435 + OX); await d.move('body', 800 + OX, 550 + OX); await d.move('head', 868 + OX, 665 + OX); await d.act(295 + OX); await d.idle(); await d.wait(600);
  assert.equal(await page.evaluate(() => !!battleScene.quest.giant.state.on.latch_down), true, '拉桿扣上門閂');
  /* 重置整間回到一開始（門閂也鬆開），再扣一次照樣扣得上 */
  assert.equal(await d.reset(), true);
  assert.equal(await d.at('foot'), 'home:floor');
  assert.equal(await page.evaluate(() => !!battleScene.quest.giant.state.on.latch_down), false);
  await d.move('foot', 732 + OX, 435 + OX); await d.move('body', 800 + OX, 550 + OX); await d.move('head', 868 + OX, 665 + OX); await d.act(295 + OX); await d.idle(); await d.wait(600);
  await enter(d, 'giant-6', 'to-7'); await enter(d, 'giant-7', 'to-6');
  assert.equal(await page.evaluate(() => !!battleScene.quest.giant.state.on.latch_down), true);
});

test('變身跳不過解謎', { timeout: 300000 }, async t => {
  if (process.env.ONLY && !process.env.ONLY.includes('extra')) return t.skip();
  const d = await open(t), page = d.page;
  await page.evaluate(() => { ['wolf', 'bat', 'mist'].forEach(k => grantAbility(k, 'test')); });
  const used = new Set();
  const push = async (key, ms) => {
    await page.evaluate(() => { battleScene.mana = 100; battleScene.formCd = {}; });
    await page.keyboard.down('ArrowRight'); await page.keyboard.down(key); await page.waitForTimeout(160);
    used.add(await page.evaluate(() => battleScene.form));
    await page.keyboard.down('Space'); await page.waitForTimeout(ms); await page.keyboard.up('Space');
    await page.waitForTimeout(ms); await page.keyboard.up('ArrowRight'); await page.keyboard.up(key);
    await page.waitForTimeout(900);
    return d.info();
  };
  /* 深谷（第 2 房）、石門（第 3、5 房）、高廊石崖（第 7、8 房） */
  for (const [room, at, from, limit] of [['giant-2', 'to-1', 1100, 1200], ['giant-3', 'to-2', 1180, 1260], ['giant-5', 'to-4', 1260, 1340], ['giant-7', 'to-6', 1470 + 380, 1540 + 380], ['giant-8', 'to-7', 1360, 1420]]) {
    await enter(d, room, at);
    for (const key of ['Digit1', 'Digit2', 'Digit3']) {
      await d.walk(from);
      const i = await push(key, 900);
      assert.ok(i.room === room && i.x <= limit, `${room} ${key} 鑽過去了：${JSON.stringify(i)}`);
      await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { timeout: 8000 });
    }
  }
  /* 第 4 房：就算飛到高處，沒點亮石台也過不了門 */
  await enter(d, 'giant-4', 'to-3');
  await d.walk(1200);
  const i = await push('Digit2', 1800);
  assert.equal(i.room, 'giant-4', '暗著的高台出不去');
  assert.deepEqual([...used].filter(f => f !== '人').sort(), ['狼', '蝙蝠', '霧'].sort(), '三種變身都真的變成了');
});

test('密室：變狼鑽過石縫拿寶箱，再走回來', { timeout: 200000 }, async t => {
  if (process.env.ONLY && !process.env.ONLY.includes('extra')) return t.skip();
  const d = await open(t), page = d.page;
  await enter(d, 'giant-6', 'to-7'); /* v92 樓梯前有低石樑：從後面進房（停在煞車地板 1055），跳過落井 1090～1210 去測石縫 */
  await d.walk(1060, 14);
  const jr = await d.hold(1); await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.x > 1215 && battleScene.hero.body.blocked.down, null, { timeout: 8000 }).finally(async () => { await page.keyboard.up('Space'); await jr(); });
  /* v95 修石工地擴成大工地，石縫在最右邊 x2920；中間的大坑與缺口由 giant-works-walk-v95 用真按鍵走，這裡直接站到缺口右邊 */
  await page.evaluate(() => { const s = battleScene; s.invulnUntil = 1e12; s.hero.setPosition(2600, 400); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = 2600; if (s.quest.run) s.quest.run.safe = [2600, 470]; });
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { timeout: 8000 });
  let release = await d.hold(1); await d.wait(1600); await release();
  assert.ok((await d.info()).x > 2800 && (await d.info()).x < 2900 && (await d.info()).room === 'giant-6', '人形鑽不過石縫 ' + JSON.stringify(await d.info())); /* v95：石縫移到 2920 */
  await d.shot('r06-crack');
  await page.evaluate(() => { grantAbility('wolf', 'test'); battleScene.mana = 100; });
  await page.keyboard.down('ArrowRight'); await page.keyboard.down('Digit1');
  try { await inRoom(page, 'giant-10'); }
  catch (e) { console.log(JSON.stringify(await d.info())); await d.shot('r06-wolf-stuck'); throw e; }
  finally { await page.keyboard.up('Digit1'); await page.keyboard.up('ArrowRight'); }
  await page.waitForTimeout(1500);
  if ((await d.info()).form !== '人') { await page.keyboard.press('Digit1'); await page.waitForTimeout(900); } /* 狼形再按一次變回來 */
  console.log('密室內型態', (await d.info()).form);
  await d.shot('r10-enter');
  await d.act(720); await d.wait(900); await d.shot('r10-solved');
  assert.ok(await page.evaluate(() => zoneWorld('ch1-giant').chests.includes('giant-chest')), '寶箱打開');
  await d.talk(); await page.evaluate(() => { if (QuestUi.open) QuestUi.close(); });
  await d.leave(-1, 'giant-6');
  const i = await d.info(); assert.ok(i.x > 2700 && i.x < 2900, '回到石縫這一側：' + JSON.stringify(i)); /* v95：石縫移到 2920 */
});

test('石巨人援護旗標：打贏石巨人之廳的守衛前 hasGiant 為假，打贏後為真', { timeout: 300000 }, async t => {
  if (process.env.ONLY && !process.env.ONLY.includes('extra')) return t.skip();
  const d = await open(t), page = d.page;
  const hasGiant = () => page.evaluate(() => ZONES.rooms['ch1-boss'].nameless.hasGiant());
  assert.equal(await hasGiant(), false);
  await enter(d, 'giant-9', 'back');
  assert.equal(await hasGiant(), false, '只是走進守衛房還不算');
  await guard(d);
  assert.equal(await hasGiant(), true);
});

/* 小主幹的通路由各關自己的測試雙向走（trunk-v84 不走 ch1-*） */
test('石巨人之廳每個開口都走得過去，連岔路廳雙向', { timeout: 500000 }, async t => {
  if (process.env.ONLY && !process.env.ONLY.includes('extra')) return t.skip();
  const d = await open(t), page = d.page, bad = [];
  const ops = await page.evaluate(() => [...Object.keys(Castle.zones['ch1-giant'].rooms).flatMap(from => Castle.openings(from).map(o => ({ from, ...o }))),
    ...Castle.openings('ch1-fork').filter(o => o.to === 'giant-1').map(o => ({ from: 'ch1-fork', ...o }))]
    .map(o => ({ from: o.from, id: o.id, dir: o.dir, to: o.to, kind: o.kind || '', pass: o.pass || '', x: o.x, y: o.y, toY: o.toY, ability: o.ability || '',
      stairX: o.kind === 'stair' ? Castle.openings(o.to).find(r => r.kind === 'stair' && r.to === o.from)?.x : undefined })));
  assert.ok(ops.length >= 20, '開口太少 ' + ops.length);
  const press = async (key, on) => key && page.keyboard[on ? 'down' : 'up'](key);
  const climbGap = async (steps, x, to) => {
    for (const s of steps) {
      const h = await d.info(), mid = (s.x1 + s.x2) / 2;
      /* 兩階左右錯開時從下一階正下方以外的地方起跳會掉回地上：先走到目前腳下這一階裡最靠近下一階的位置 */
      const from = await page.evaluate(([mid, y]) => {
        const s = battleScene, here = (ZONES.rooms[s.quest.key].steps || []).concat(ZONES.rooms[s.quest.key].platforms || [])
          .find(p => Math.abs((p.top) - y) < 8 && s.hero.x >= p.x1 - 20 && s.hero.x <= p.x2 + 20);
        return here ? Math.max(here.x1 + 20, Math.min(here.x2 - 20, mid)) : mid;
      }, [mid, h.y]);
      await d.walk(from, 16);
      const dir = Math.abs(mid - (await d.info()).x) < 12 ? 0 : Math.sign(mid - (await d.info()).x), arrow = dir ? (dir < 0 ? 'ArrowLeft' : 'ArrowRight') : null;
      await page.keyboard.down('Space'); await press(arrow, true);
      try {
        if (arrow) { await page.waitForFunction(([tx, td]) => (battleScene.hero.x - tx) * td >= -6, [mid, dir], { polling: 'raf', timeout: 8000 }); await press(arrow, false); }
        await page.waitForTimeout(260);
      } finally { await press(arrow, false); await page.keyboard.up('Space'); }
      await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 10, s.top, { timeout: 8000 });
    }
    await d.walk(x, 14);
    await page.keyboard.down('Space'); await page.waitForFunction(k => battleScene?.quest?.key === k, to, { timeout: 8000 }).finally(() => page.keyboard.up('Space'));
  };
  for (const op of ops) {
    await page.evaluate(([flags, wolf]) => {
      const w = zoneWorld('ch1-giant'); w.solved = [...flags, 'giant-guard']; w.short = ['trunk']; delete w.puzzle;
      if (wolf) grantAbility('wolf', 'test'); else returnAbility('wolf'); battleScene.mana = 100;
    }, [ALL_FLAGS, !!op.ability]);
    await enter(d, op.from);
    /* v92 這裡只看開口的幾何：房裡的能力障礙當作已經通過（能力通行在 ability-ch1-v92） */
    await page.evaluate(() => { const r = battleScene.quest.route; if (r) r.done = true; });
    const side = op.dir === 'left' || op.dir === 'right', door = op.kind === 'door';
    try {
      if (op.pass === 'hole') {
        if (op.dir === 'up') {
          const [steps, start] = await page.evaluate(({ x, y }) => {
            const room = ZONES.rooms[battleScene.quest.key], foot = y ?? 470;
            const near = (room.steps || []).filter(p => Math.abs((p.x1 + p.x2) / 2 - x) < 450 && p.top < foot).sort((a, b) => b.top - a.top).map(p => ({ x1: p.x1, x2: p.x2, top: p.top }));
            return [near, near.length ? Math.round((near[0].x1 + near[0].x2) / 2) : x + 140];
          }, { x: op.x, y: op.y });
          /* 頂口本身就在高台上（y 有值）時，從那個高台起跳；否則從地板踩石台上去 */
          const y = op.y ?? 470, begin = op.y ? op.x + 140 : start;
          await page.evaluate(([x, y]) => { const s = battleScene; s.invulnUntil = 1e12; s.hero.setPosition(x, y - 60); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; }, [begin, y]);
          /* 剛瞬移完 blocked.down 還是上一格的值：等人真的落到定位、停住，才開始跳（否則半空起跳會跳過一階） */
          await page.waitForFunction(y => { const h = battleScene.hero; return h.body.blocked.down && h.body.velocity.y === 0 && Math.abs(h.body.bottom - y) < 6; }, y, { timeout: 8000 });
          await climbGap(op.y ? [] : steps, op.x, op.to);
        } else {
          /* 掉下去的缺口：站到旁邊（沒有缺口的那一側），走進去 */
          const side = op.x < 200 ? 1 : -1;
          await page.evaluate(({ x, y }) => { const s = battleScene; s.invulnUntil = 1e12; s.hero.setPosition(x, y - 60); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; }, { x: op.x + side * 130, y: op.y ?? 470 });
          await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { timeout: 8000 });
          const arrow = side > 0 ? 'ArrowLeft' : 'ArrowRight';
          await page.keyboard.down(arrow);
          try { await inRoom(page, op.to); } finally { await page.keyboard.up(arrow); }
        }
        await inRoom(page, op.to);
      } else if (op.pass === 'ride') {
        assert.fail('v95 起石巨人之廳不該再有升降籠 ' + op.from + '.' + op.id);
      } else {
        const spot = await page.evaluate(([op, side, door]) => {
          const q = battleScene.quest, W = q.data.width || 1170;
          if (door) { const t = q.things?.find(t => t.id === op.id) || ZONES.rooms[q.key].things.find(t => t.id === op.id); return { x: t.x, y: t.base ?? 470 }; }
          /* v95 第 5 房左緣前面是往下的缺口：從缺口右邊起步，跳過去走到左緣 */
          return { x: side ? (op.dir === 'right' ? W - 70 : q.key === 'giant-5' ? 300 : 70) : op.x, y: op.y ?? 470 };
        }, [op, side, door]);
        await page.evaluate(({ x, y }) => { const s = battleScene; s.invulnUntil = 1e12; s.hero.setPosition(x, y - 60); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; }, spot);
        await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { timeout: 8000 });
        await page.waitForTimeout(300);
        const keys = side ? [...(op.ability ? ['Digit1'] : []), op.dir === 'right' ? 'ArrowRight' : 'ArrowLeft'] : [];
        for (const k of keys) await page.keyboard.down(k);
        try {
          if (!side) await d.up();
          else if (op.from === 'giant-5' && op.dir === 'left') {
            await page.waitForFunction(() => battleScene.hero.x <= 215, null, { polling: 'raf', timeout: 8000 });
            await page.keyboard.down('Space');
            try { await inRoom(page, op.to); } finally { await page.keyboard.up('Space'); }
          }
          await inRoom(page, op.to);
        } finally { for (const k of keys) await page.keyboard.up(k); }
      }
    } catch (e) { bad.push(`${op.from}.${op.id} → ${op.to} 走不過去：${JSON.stringify(await page.evaluate(() => ({ room: battleScene.quest.key, x: Math.round(battleScene.hero.x), y: Math.round(battleScene.hero.body.bottom) })))}`); continue; }
    await page.waitForTimeout(500);
    const at = await page.evaluate(() => ({ room: battleScene.quest.key, x: Math.round(battleScene.hero.x), y: Math.round(battleScene.hero.body.bottom) }));
    if (at.room !== op.to) bad.push(`${op.from}.${op.id} 一進房又彈出去：${at.room}`);
    if (op.stairX !== undefined && Math.abs(at.x - op.stairX) > 60) bad.push(`${op.from}.${op.id} 沒落在樓梯旁：x=${at.x}，樓梯在 ${op.stairX}`);
    if (op.toY && Math.abs(at.y - op.toY) > 6) bad.push(`${op.from}.${op.id} 落點高度 ${at.y}≠${op.toY}`);
    t.diagnostic(`${op.from}.${op.id} → ${at.room} x=${at.x} y=${at.y}`);
    if (op.ability && (await d.info()).form !== '人') { await page.keyboard.press('Digit1'); await page.waitForTimeout(900); }
  }
  assert.deepEqual(bad, []);
});

/* 出口門牌、鈴、NPC 名字：桌機與手機、解開前後、鏡頭在左中右，看得見的字兩兩不重疊 */
const ALL_FLAGS = ['giant-2', 'giant-3', 'giant-4', 'giant-5', 'giant-ambush', 'giant-7', 'giant-8'];
for (const [name, viewport, touch] of [['電腦', DESKTOP, false], ['手機', PHONE, true]]) test(`名牌不重疊：${name}，十房解開前後`, { timeout: 400000 }, async t => {
  if (process.env.ONLY && !process.env.ONLY.includes('extra')) return t.skip();
  const d = await open(t, { viewport, touch }), page = d.page, bad = [], read = new Set();
  for (const solved of [false, true]) {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 10]) {
      const room = 'giant-' + n;
      await page.evaluate(([flags, solved]) => { const w = zoneWorld('ch1-giant'); w.solved = solved ? [...flags] : []; w.short = solved ? ['trunk'] : []; delete w.puzzle; }, [ALL_FLAGS, solved]);
      await enter(d, room);
      const width = await page.evaluate(() => battleScene.quest.data.width || 1170);
      for (const x of [100, Math.round(width / 2), width - 100]) {
        await page.evaluate(at => { const s = battleScene; s.invulnUntil = 1e12;
          /* v95 量測點剛好在往下的缺口上時，往房間中間挪到缺口旁 */
          const hole = Castle.openings(s.quest.key).find(o => o.pass === 'hole' && o.dir === 'down' && Math.abs(o.x - at) < (o.w || 150) / 2 + 30);
          const x = hole ? hole.x + (hole.x < (s.quest.data.width || 1170) / 2 ? 1 : -1) * ((hole.w || 150) / 2 + 60) : at;
          s.hero.setPosition(x, 470); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; }, x);
        await page.waitForTimeout(700);
        const hits = await page.evaluate(() => {
          const s = battleScene, out = [], cam = s.cameras.main;
          const walk = (list, fixed) => { for (const o of list) {
            if (!o.visible || o.alpha < .3 || (fixed ?? o.scrollFactorX) === 0) continue;
            if (o.type === 'Container') walk(o.list, o.scrollFactorX);
            else if (o.type === 'Text' && o.text.trim()) { const b = o.getBounds(); if (b.right > cam.scrollX && b.x < cam.scrollX + 1170) out.push({ text: o.text, l: b.x + 4, t: b.y + 4, r: b.right - 4, b: b.bottom - 4 }); }
          } };
          walk(s.children.list);
          const hits = [];
          for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
            const a = out[i], b = out[j];
            if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2) hits.push(a.text + ' ╳ ' + b.text);
          }
          return { hits, texts: out.map(o => o.text) };
        });
        const { hits: overlaps, texts } = hits; texts.forEach(x => read.add(x));
        for (const h of overlaps) bad.push(`${room} ${solved ? '解開後' : '解開前'} x=${x}：${h}`);
      }
      await d.shot(`plates-${n}-${solved ? 'solved' : 'fresh'}`);
    }
  }
  for (const want of ['工頭', '門閂']) assert.ok(read.has(want), '沒量到名牌 ' + want);
  assert.deepEqual(bad, []);
});
