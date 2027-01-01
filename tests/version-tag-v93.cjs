/* v93.1 主選單置中＋小版號移到副標右下＋遊戲選單標題旁。設 SHOTS=資料夾 會存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { viewport = { width: 1280, height: 720 }, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  return page;
}

const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

async function inspectTitle(page) {
  return page.evaluate(() => {
    const ver = document.querySelector('#scr-title .title-chapter>.ver-tag');
    const chap = document.querySelector('#scr-title .title-chapter');
    const badge = document.getElementById('teacherBadge');
    const btnNew = document.getElementById('btnNew');
    const btnLoad = document.getElementById('btnLoad');
    const btnCont = document.getElementById('btnContinue');
    const rect = el => {
      if (!el || !el.offsetParent && getComputedStyle(el).position !== 'fixed' || el.hidden) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, cx: r.left + r.width / 2 };
    };
    const isHit = (a, b) => !!(a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
    const vr = ver.getBoundingClientRect();
    const cr = chap.getBoundingClientRect();
    const tr = document.querySelector('#scr-title .game-title').getBoundingClientRect();
    const br = badge && !badge.hidden ? badge.getBoundingClientRect() : null;
    const nr = rect(btnNew);
    const buttons = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.checkVisibility() && isHit(vr, b.getBoundingClientRect())).map(b => b.id || b.textContent);
    return {
      text: ver.textContent,
      want: 'v' + GAME_VERSION,
      w: innerWidth,
      h: innerHeight,
      titleRect: { left: tr.left, right: tr.right, top: tr.top, bottom: tr.bottom },
      ver: { left: vr.left, right: vr.right, top: vr.top, bottom: vr.bottom, width: vr.width },
      chap: { left: cr.left, right: cr.right, top: cr.top, bottom: cr.bottom },
      badge: br ? { left: br.left, right: br.right, top: br.top, bottom: br.bottom } : null,
      btnNew: nr,
      btnLoad: rect(btnLoad),
      btnCont: rect(btnCont),
      inside: vr.width > 0 && vr.left >= 0 && vr.right <= innerWidth && vr.top >= 0 && vr.bottom <= innerHeight,
      overButtons: buttons,
      overNew: isHit(vr, nr),
      overBadge: isHit(vr, br),
    };
  });
}

function assertTitleLayout(info, label) {
  assert.equal(info.text, info.want, label + ' 版號文字');
  assert.ok(info.titleRect.left >= 0 && info.titleRect.right <= info.w, label + ` 大標題左右裁切 left=${info.titleRect.left.toFixed(1)} right=${info.titleRect.right.toFixed(1)} w=${info.w}`);
  assert.equal(info.inside, true, label + ' 版號須在視窗內 ' + JSON.stringify(info.ver));
  assert.deepEqual(info.overButtons, [], label + ' 版號不可壓到按鈕');
  assert.equal(info.overNew, false, label + ' 版號不可壓到開始鈕');
  assert.equal(info.overBadge, false, label + ' 版號不可壓到教師版標籤');
  assert.ok(info.ver.left >= info.chap.right - 6, label + ` 版號須在副標右側 ver.left=${info.ver.left.toFixed(1)} chap.right=${info.chap.right.toFixed(1)}`);
  assert.ok(Math.abs(info.ver.bottom - info.chap.bottom) <= 8, label + ` 版號須貼副標下緣 ver.bottom=${info.ver.bottom.toFixed(1)} chap.bottom=${info.chap.bottom.toFixed(1)}`);
  const mid = info.w / 2;
  /* v97 兩顆主按鈕左右錯開排：整組置中就好，每一顆都要在畫面裡 */
  const list = [info.btnNew, info.btnLoad, info.btnCont].filter(Boolean), left = Math.min(...list.map(r => r.left)), right = Math.max(...list.map(r => r.right));
  assert.ok(Math.abs((left + right) / 2 - mid) <= Math.max(12, info.w * .03), label + ` 主按鈕整組未置中 ${left.toFixed(1)}～${right.toFixed(1)} mid=${mid}`);
  assert.ok(left >= 0 && right <= info.w, label + ' 主按鈕超出畫面');
}

for (const [w, h, touch] of [[1280, 720, false], [844, 390, true], [667, 375, true], [390, 844, true]]) {
  test(`主選單置中與小版號 ${w}×${h}：無續玩、長字續玩、教師版與遊戲選單`, { timeout: 60000 }, async t => {
    const page = await open(t, { viewport: { width: w, height: h }, touch });
    const snap = async name => { if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.SHOTS, `ver-${name}-${w}.png`) }); } };

    // 直向先留一張真實「請旋轉手機」提示截圖，再於測試內暫隱遮罩以目視檢查主選單版面
    if (w < h) {
      await snap('rotate');
      await page.evaluate(() => {
        const hint = document.getElementById('rotateHint');
        if (hint) hint.style.setProperty('display', 'none', 'important');
      });
    }

    // 1) 一般主選單（無續玩鈕）
    const title = await inspectTitle(page);
    await snap('title');
    assertTitleLayout(title, `${w}×${h} 一般`);

    // 2) 長字續玩鈕出現時（v93 以前會被撐偏右 +83~114px）
    await page.evaluate(() => {
      const b = document.getElementById('btnContinue');
      b.hidden = false;
      b.textContent = '接著上次的冒險：112 班・Lv 3・石骨迴廊・懸門畫廊（自動存檔・剛剛）';
    });
    const withCont = await inspectTitle(page);
    await snap('title-continue');
    assertTitleLayout(withCont, `${w}×${h} 長字續玩`);

    // 3) 教師版標籤開啟時（版號要跟著推到教師版標籤右下方）
    await page.evaluate(() => {
      document.getElementById('btnContinue').hidden = true;
      document.getElementById('teacherBadge').hidden = false;
    });
    const teacher = await inspectTitle(page);
    await snap('title-teacher');
    assertTitleLayout(teacher, `${w}×${h} 教師版`);
    await page.evaluate(() => { document.getElementById('teacherBadge').hidden = true; });

    // 橫式尺寸順便檢查遊戲選單標題旁的小版號
    if (w > h) {
      await page.evaluate(async () => { TRIAL.on = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
      await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('pausePanel').classList.contains('hidden'));
      const menu = await page.evaluate(() => {
        const e = document.querySelector('#menuTitle .ver-tag'), r = e.getBoundingClientRect();
        const isHit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        return { text: e.textContent, want: 'v' + GAME_VERSION, inside: r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
          over: [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.checkVisibility() && isHit(r, b.getBoundingClientRect())).map(b => b.id || b.textContent) };
      });
      await page.waitForTimeout(300);
      await snap('menu');
      assert.equal(menu.text, menu.want); assert.equal(menu.inside, true); assert.deepEqual(menu.over, []);
    }
  });
}
