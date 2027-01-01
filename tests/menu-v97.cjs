/* v97 暫停選單（使用者 2027-01-01 挑定 F 版）：「選項並排視覺上很怪」→ 一排只准一個。
   每種螢幕、每一層都量：斜排、不並排、不捲動、不出界、不撞到右邊的金框，手指按得到。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ serviceWorkers: 'block', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })).newPage();
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; FOES.off = true; Lantern.off = true; await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 40000 });
  return page;
}
/* [寬, 高, 瀏海 上右下左] */
const SIZES = [[568, 320], [667, 320], [667, 375], [812, 375, [0, 50, 21, 50]], [844, 390, [0, 59, 21, 59]], [1024, 768], [768, 1024], [1280, 720], [1920, 1080]];
/* [名字, 老師, Boss 戰中, 哪一層, 應該看到] */
const VIEWS = [
  ['學生', 0, 0, 'main', ['繼續遊戲', '存檔', '裝備', '地圖', '線索', '系統']],
  ['學生・系統', 0, 0, 'sys', ['讀取紀錄', '線上存檔', '設定', '操作說明', '聲音開', '全螢幕', '回主選單', '返回']],
  ['老師', 1, 0, 'main', ['繼續遊戲', '存檔', '裝備', '地圖', '線索', '系統', '課堂工具']],
  ['老師・課堂工具', 1, 0, 'class', ['命運骰', 'EXP 發放', '遺物管理', '換職業', '教師專區', '返回']],
  ['Boss 戰', 0, 1, 'main', ['繼續戰鬥', '離場返回', '系統']],
  ['Boss 戰・老師', 1, 1, 'main', ['繼續戰鬥', '離場返回', '返回黑板', '系統']],
  ['Boss 戰・系統', 0, 1, 'sys', ['設定', '操作說明', '聲音開', '全螢幕', '返回']]];

test('每種螢幕、每一層：一排一個斜排，看得完、按得到，不撞金框與主線', { timeout: 120000 }, async t => {
  const page = await open(t), cdp = await page.context().newCDPSession(page), bad = [];
  await page.evaluate(() => { /* 放最長的情況：有新進度、稱號、長的主線 */
    S.hero.lv = 20; S.loot.kills = 1234; unsaved = () => true; Treasure.title = () => '回信的見習信使'; Story.goal = () => STORY_GOAL_AFTER_CH1;
    for (const b of document.querySelectorAll('.btn-fullscreen')) { b.hidden = false; b.style.setProperty('display', 'flex', 'important'); } });
  for (const [width, height, [top, right, bottom, left] = [0, 0, 0, 0]] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '直著也能玩' && b.getClientRects().length)?.click()); /* 平板直拿的提醒 */
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } });
    for (const [name, teacher, boss, layer, all] of VIEWS) {
      const want = height < 375 ? all.filter(n => n !== '線上存檔') : all; /* 矮到排不下第八項：線上存檔收起來，從讀取紀錄進 */
      const out = await page.evaluate(async ([teacher, boss, layer, want, safe]) => {
        document.body.dataset.role = teacher ? 'teacher' : 'student'; const is = Teacher.is, on = bossArenaOn; Teacher.is = () => !!teacher; bossArenaOn = !!boss;
        openMenu(); menuPage(layer, false); Teacher.is = is; bossArenaOn = on;
        await new Promise(r => setTimeout(r, 30)); document.getAnimations().forEach(a => { try { a.finish(); } catch { /* 無限循環的不管 */ } });
        const out = [], box = e => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        const list = [...document.querySelectorAll('#menuNav button')].filter(b => b.getClientRects().length), sheet = box($('charSheet')), goal = box($('menuStory'));
        const names = list.map(b => b.querySelector('.cap').textContent.replace('（有新進度）', ''));
        if (names.join() !== want.join()) out.push('項目不對 ' + names);
        list.forEach((b, i) => {
          const r = box(b), c = box(b.querySelector('.cap')), n = names[i], prev = i && box(list[i - 1]);
          if (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1) out.push(n + ' 字被切');
          if (Math.abs(c.left - r.left) > 1) out.push(n + ' 花牌沒有靠左對齊斜線');
          if (r.height < 43.5) out.push(n + ' 太矮 ' + r.height.toFixed(1));
          if (prev && r.top < prev.bottom - 1) out.push(n + ' 和上一項並排'); if (prev && r.left <= prev.left + 8) out.push(n + ' 沒有斜排');
          if (c.top < -1 || c.bottom > innerHeight - safe[2] + 1 || c.left < safe[3] || Math.max(r.right, c.right) > innerWidth - safe[1]) out.push(n + ' 出界');
          for (const [k, o] of [['金框', sheet], ['主線', goal]]) if (hit({ left: r.left, right: Math.max(r.right, c.right), top: c.top, bottom: c.bottom }, o)) out.push(n + ' 撞到' + k);
          const at = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); if (!b.contains(at)) out.push(n + ' 按不到');
        });
        if (hit(sheet, goal)) out.push('主線撞金框');
        if (sheet.right > innerWidth - safe[1] || goal.right > innerWidth - safe[1] || goal.bottom > innerHeight - safe[2] || sheet.top < 0) out.push('金框或主線出界');
        const dl = document.querySelector('#charSheet .ui-stats'); if (dl.scrollHeight > dl.clientHeight + 1 || box(dl).bottom > sheet.bottom) out.push('數字表放不下');
        for (const e of dl.children) if (e.scrollWidth > e.clientWidth + 1 || parseFloat(getComputedStyle(e).fontSize) < 12) out.push('數字表的字 ' + e.textContent);
        if (dl.children.length !== 6) out.push('要有六項進度，實際 ' + dl.children.length);
        closeMenu(false); return out;
      }, [teacher, boss, layer, want, [top, right, bottom, left]]);
      if (out.length) bad.push(`${width}×${height} ${name}：${out.join('、')}`);
    }
  }
  assert.deepEqual(bad, []);
});

/* 使用者 2027-01-01：「遊戲中進到選單，會看到人物圖像突然縮小」——晚一步補的資料把版面擠動了。打開後每一格都要在原位。 */
test('打開選單到全部放好，金框與每一行的位置從頭到尾不動', { timeout: 90000 }, async t => {
  const page = await open(t);
  for (const [width, height] of [[1180, 820], [844, 390], [667, 320]]) {
    await page.setViewportSize({ width, height });
    const seen = await page.evaluate(() => new Promise(done => {
      const all = new Set(); openMenu(); let n = 0;
      const look = () => { const s = $('charSheet'); if (s.children.length) all.add([s, ...s.querySelectorAll('.ui-stats>div')].map(e => e.offsetTop + ':' + e.offsetHeight).join()); if (++n < 30) requestAnimationFrame(look); else done([...all]); };
      requestAnimationFrame(look);
    }));
    await page.evaluate(() => closeMenu()); assert.equal(seen.length, 1, `${width}×${height} 版面跳動：${seen.join(' → ')}`);
  }
});
