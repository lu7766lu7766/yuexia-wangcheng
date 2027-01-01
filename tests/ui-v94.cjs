/* v94 介面：面板開關與六種尺寸、對比、按鈕高度、動畫中按 Esc、連點、減少動態、各區換色、舊存檔顯示 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const ROOT = path.join(__dirname, '..');
console.log('受測目錄：', ROOT);
const TOUCH = [[667, 375], [844, 390], [1024, 768], [768, 1024]], DESK = [[1366, 768], [1920, 1080]];

async function open(t, { w = 844, h = 390, touch = true } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'docs.google.com') return route.fulfill({ contentType: 'text/csv', body: '' });
    if (url.origin !== 'http://localhost') return route.abort();
    const full = path.join(ROOT, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1)));
    return fs.existsSync(full) ? route.fulfill({ path: full }) : route.fulfill({ status: 404, body: '' });
  });
  await page.goto('http://localhost/');
  await page.waitForFunction(() => typeof preloadState !== 'undefined' && preloadState.done, null, { timeout: 45000 });
  await page.addStyleTag({ content: '#rotateHint{display:none!important}' });
  return page;
}
async function enter(page) {
  await page.evaluate(async () => {
    await showSelect(); pickJob('builder'); pickGender('女版');
    S.tutorialDone = true; FOES.off = true; startGame();
  });
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body?.blocked.down && battleScene.kbReady, null, { timeout: 45000 });
  await page.evaluate(() => {
    S.hero.lv = 7; S.hero.xp = 30;
    S.loot.own.push('o1', 'o3', 'b-wind', 'w-builder-1', 'a-tower'); S.loot.scraps = 11; save(true);
    /* 一格新紀錄、一格很舊的紀錄（缺很多欄位） */
    saveToSlot(0);
    const list = readSlots();
    list[1] = { at: Date.now() - 86400000 * 30, v: 70, job: 'engineer', gender: '男版', cls: '112', lit: 2, lv: 3, boss: 100, data: { job: 'engineer', gender: '男版', cls: '112' } };
    writeSlots(list);
    document.getElementById('journalSaved').hidden = true;
  });
}
/* 等進場動畫跑完再量 */
const settled = page => page.waitForFunction(() => !document.querySelector('.ui-opening,.ui-opening-equip,.ui-ghost') &&
  document.getAnimations().every(a => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity));
const PANELS = {
  menu: { open: () => openMenu(), close: () => closeMenu(), root: '#pausePanel .menu-card', main: '#pausePanel .ui-char-nav button' },
  save: { open: () => openSlots('save'), close: () => closeSlots(), root: '#slotPanel .slot-card', main: '#slotClose,#slotList .slot:nth-child(-n+2)' },
  load: { open: () => openSlots('load'), close: () => closeSlots(), root: '#slotPanel .slot-card', main: '#slotClose,#slotList .slot:nth-child(-n+2)' },
  settings: { open: () => openSettings(), close: () => closeSettings(), root: '#settingsPanel .settings-card', main: '#settingsPanel .ui-tabs button,#settingsClose' },
  equip: { open: () => openTools('equip'), close: () => closeTools(), root: '#scr-main', main: '#equip .gear-tab,#charCard .char-actions button:first-child,#equip .gear-detail' },
};
async function measure(page, p) {
  return page.evaluate(({ root, main }) => {
    const shown = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
    const box = document.querySelector(root);
    const items = [...document.querySelectorAll(main)].filter(shown);
    const rects = items.map(el => ({ name: (el.id || el.textContent.trim()).slice(0, 14), r: el.getBoundingClientRect(), el }));
    const off = rects.filter(({ r }) => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).map(x => x.name);
    /* 被捲動區切掉：中心點按下去要點得到自己 */
    const covered = rects.filter(({ r, el }) => { const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(hit && (el === hit || el.contains(hit))); }).map(x => x.name);
    const overlap = [];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i].r, b = rects[j].r;
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) overlap.push(rects[i].name + '×' + rects[j].name);
    }
    const texts = [...box.querySelectorAll('button,h2,dt,dd,small,span,b,em,p,label,summary')].filter(shown).filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim()));
    const tiny = texts.filter(el => parseFloat(getComputedStyle(el).fontSize) < 12 && !el.closest('.sr-only,.menu-meta,sup')).map(el => el.textContent.trim().slice(0, 12) + ' ' + getComputedStyle(el).fontSize);
    const cut = [...box.querySelectorAll('.ui-char-nav button,.ui-tabs button,.ui-stats dt,.ui-stats dd,.ui-zone,.slot,.gear-tab')].filter(shown)
      .filter(el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).map(el => el.textContent.trim().slice(0, 14));
    return { n: items.length, off, covered, overlap, tiny, cut, side: document.documentElement.scrollWidth - innerWidth,
      short: rects.filter(x => x.el.tagName === 'BUTTON' && x.r.height < 43.5).map(x => x.name + ' ' + Math.round(x.r.height)),
      gold: [...box.querySelectorAll('button.primary')].filter(shown).length };
  }, { root: p.root, main: p.main });
}
async function sweep(page, sizes, touch) {
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    for (const [name, p] of Object.entries(PANELS)) {
      await page.evaluate(p.open);
      await settled(page);
      const m = await measure(page, p), at = `${name} ${w}×${h}`;
      assert.ok(m.n > 0, at + ' 找不到主要按鈕');
      assert.deepEqual(m.off, [], at + ' 主要按鈕超出畫面');
      assert.deepEqual(m.covered, [], at + ' 主要按鈕被蓋住或要捲動');
      assert.deepEqual(m.overlap, [], at + ' 主要按鈕重疊');
      assert.deepEqual(m.tiny, [], at + ' 有小於 12px 的字');
      assert.deepEqual(m.cut, [], at + ' 文字被切掉');
      assert.ok(m.side <= 0, at + ' 出現橫向捲動');
      if (touch) assert.deepEqual(m.short, [], at + ' 觸控按鈕不到 44px');
      assert.ok(m.gold <= 1, `${at} 同一面板有 ${m.gold} 顆金色主按鈕`);
      await page.evaluate(p.close);
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('.help-panel')].filter(x => !x.classList.contains('hidden')).length), 0, at + ' 關閉後還開著');
    }
  }
}

test('v94 介面：平板與手機四種尺寸，面板開關、不溢出不重疊不用捲、字級與按鈕高度', { timeout: 180000 }, async t => {
  const page = await open(t, { w: 844, h: 390, touch: true });
  await enter(page);
  await sweep(page, TOUCH, true);
});

test('v94 介面：電腦兩種尺寸；電腦只看到按鍵設定，原本的設定都還在', { timeout: 120000 }, async t => {
  const page = await open(t, { w: 1366, h: 768, touch: false });
  await enter(page);
  await sweep(page, DESK, false);
  await page.evaluate(() => openSettings());
  const panes = () => page.evaluate(() => ['setSound', 'setKeys', 'setTouch', 'downloadOffline'].filter(id => document.getElementById(id).getClientRects().length));
  assert.deepEqual(await panes(), ['setKeys']);
  await page.locator('#setTabSound').click();
  assert.deepEqual(await panes(), ['setSound']);
  await page.locator('#setTabScreen').click();
  assert.deepEqual(await panes(), ['downloadOffline']);
  assert.equal(await page.locator('#setTabScreen').getAttribute('aria-selected'), 'true');
  /* 原本的控制項一個都沒少 */
  assert.deepEqual(await page.evaluate(() => ['vol-music', 'vol-sfx', 'keyRows', 'keyReset', 'layoutEditBtn', 'layoutResetBtn', 'setAlpha', 'downloadOffline', 'downloadProgress', 'settingsClose'].filter(id => !document.getElementById(id))), []);
  assert.equal(await page.locator('#settingsPanel input[name="joyMode"]').count(), 2);
  /* 方向鍵換分頁，焦點框看得見 */
  await page.locator('#setTabControl').click();
  await page.locator('#setTabControl').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'setTabScreen');
  assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
  /* 換成觸控裝置：只看到觸控設定 */
  await page.evaluate(() => { document.body.dataset.input = 'touch'; });
  await page.locator('#setTabControl').click();
  assert.deepEqual(await panes(), ['setTouch']);
});

test('v97 按鈕材質在打開任何面板前就抓好，慢網路不會出現深色字配深色底', { timeout: 60000 }, async t => {
  const page = await open(t);
  const need = ['plate-iron-s', 'plate-brass-s', 'tile', 'tile-gold', 'medal'];
  await page.waitForFunction(need => need.every(n => performance.getEntriesByType('resource').some(e => e.name.endsWith('/' + n + '.webp') && e.responseEnd)), need, { timeout: 15000 });
});

test('v94 介面：文字對比 ≥4.5（量實際畫面的底色）', { timeout: 120000 }, async t => {
  const page = await open(t, { w: 844, h: 390, touch: true });
  await enter(page);
  const check = async (name, selector) => {
    await settled(page);
    const list = await page.evaluate(sel => {
      const out = [];
      for (const el of document.querySelectorAll(sel)) {
        if (!el.getClientRects().length || el.disabled) continue;
        for (const n of el.childNodes) {
          if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
          const range = document.createRange(); range.selectNodeContents(n);
          const r = range.getBoundingClientRect();
          if (r.width < 4 || r.bottom > innerHeight || r.right > innerWidth || r.top < 0) continue;
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          if (!hit || !(el === hit || el.contains(hit) || hit.contains(el))) continue;
          out.push({ text: n.nodeValue.trim().slice(0, 14), color: getComputedStyle(el).color, x: r.left, y: r.top, w: r.width, h: r.height });
        }
      }
      return out;
    }, selector);
    assert.ok(list.length, name + ' 沒有量到文字');
    /* 把字和圖示藏起來拍一張，拿字底下的實際顏色來比 */
    const hide = await page.addStyleTag({ content: '*:not(#_):not(#__){color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;transition:none!important}[data-ico]::before,.hud-gem svg{opacity:0!important}' });
    const png = (await page.screenshot()).toString('base64');
    await hide.evaluate(x => x.remove());
    if (process.env.DUMP) fs.writeFileSync(path.join(process.env.DUMP, name + '.png'), Buffer.from(png, 'base64'));
    const low = await page.evaluate(async ({ png, list }) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const k = img.width / innerWidth;
      const lum = (r, gg, b) => [r, gg, b].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
      const bad = [];
      for (const t of list) {
        const d = g.getImageData(t.x * k, t.y * k, Math.max(1, t.w * k), Math.max(1, t.h * k)).data, ls = [];
        for (let i = 0; i < d.length; i += 4) ls.push(lum(d[i], d[i + 1], d[i + 2]));
        ls.sort((a, b) => a - b);
        const [r, gg, b] = t.color.match(/[\d.]+/g).map(Number), fg = lum(r, gg, b);
        /* 亮字拿偏亮的底比、暗字拿偏暗的底比（取第 85／15 百分位，花紋的細亮線不算整片底色） */
        const bg = fg > ls[ls.length >> 1] ? ls[Math.floor(ls.length * .85)] : ls[Math.floor(ls.length * .15)];
        const ratio = (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05);
        if (ratio < 4.5) bad.push(t.text + ' ' + ratio.toFixed(2));
      }
      return bad;
    }, { png, list });
    assert.deepEqual(low, [], name + ' 對比不足');
  };
  await page.evaluate(() => openMenu());
  await check('選單', '#pausePanel button,#pausePanel h2,#charSheet b,#charSheet span,#charSheet small,#charSheet dt,#charSheet dd,#charSheet p');
  await page.evaluate(() => { closeMenu(); openSlots('load'); });
  await check('讀取', '#slotPanel h2 span,#slotStatus,#slotList .slot b,#slotList .slot i,#slotList .slot small,#slotClose');
  await page.evaluate(() => { closeSlots(); openSettings(); });
  await check('設定', '#settingsPanel button,#settingsPanel h2,#settingsPanel summary,#settingsPanel legend,#settingsPanel label');
  await page.evaluate(() => { closeSettings(); openTools('equip'); gearTabSet('outfit'); document.querySelector('#equip .gear-lack').click(); });
  await check('裝備', '#equip .gear-lack b,#equip .gear-lack em,#equip .gear-detail b,#equip .gear-detail small,#equip .gear-detail span,#equip .gear-tab span');
});

test('v94 介面：動畫途中按 Esc、連點都不卡住不吃輸入', { timeout: 90000 }, async t => {
  const page = await open(t, { w: 1366, h: 768, touch: false });
  await enter(page);
  const state = () => page.evaluate(() => ({
    open: [...document.querySelectorAll('.help-panel')].filter(x => !x.classList.contains('hidden')).map(x => x.id),
    paused: phaserGame.scene.isPaused('Explore')
  }));
  /* 一打開馬上按 Esc（動畫還沒跑完） */
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  assert.deepEqual(await state(), { open: [], paused: false });
  for (let i = 0; i < 12; i++) await page.keyboard.press('Escape');
  assert.deepEqual(await state(), { open: [], paused: false });
  /* 開了馬上點裡面的按鈕：第一下就要有作用 */
  await page.keyboard.press('Escape');
  await page.locator('#pausePanel button', { hasText: '存檔' }).click({ force: true });
  assert.deepEqual((await state()).open, ['slotPanel']);
  await page.locator('#slotClose').click({ force: true });
  assert.deepEqual(await state(), { open: [], paused: false });
  /* 關掉的那一瞬間，後面的東西就點得到（淡出的框不擋） */
  await page.evaluate(() => openMenu());
  await page.locator('#menuResume').click();
  await page.locator('#btnMenu').click();
  assert.deepEqual((await state()).open, ['pausePanel']);
  await page.evaluate(() => closeMenu());
  await page.evaluate(() => openSettings());
  for (const id of ['#setTabSound', '#setTabScreen', '#setTabControl', '#setTabSound', '#setTabScreen']) await page.locator(id).click({ force: true });
  assert.equal(await page.locator('#settingsPanel .settings-card').getAttribute('data-tab'), 'screen');
  await page.keyboard.press('Escape');
  assert.deepEqual(await state(), { open: [], paused: false });
  await page.waitForFunction(() => !document.querySelector('.ui-ghost,.ui-opening'));
});

test('v94 介面：減少動態時直接切換；結算數字與印章按一下跳過、文字不變', { timeout: 90000 }, async t => {
  const page = await open(t, { w: 844, h: 390, touch: true });
  await enter(page);
  const result = () => page.evaluate(() => QuestUi.card('城門守衛讓開了！', '<ul class="q-got"><li>月光碎片 +1</li><li>戰鬥經驗 +60</li></ul>', [['回到大廳', () => {}]], 'is-result'));
  const read = () => page.evaluate(() => {
    const b = document.querySelector('#questUi .q-box.is-result');
    return b && { stamp: !!b.querySelector('.ui-stamp'), rolling: b.querySelectorAll('.is-rolling').length,
      text: [...b.querySelectorAll('.q-got li')].map(x => x.textContent), done: b.classList.contains('ui-done') };
  });
  await result();
  await page.waitForFunction(() => document.querySelector('#questUi .q-box.is-result[data-ui]'));
  await page.locator('#questUi .q-box.is-result h2').click({ force: true });
  assert.deepEqual(await read(), { stamp: true, rolling: 0, text: ['月光碎片 +1', '戰鬥經驗 +60'], done: true });
  await page.evaluate(() => QuestUi.close());

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await result();
  await page.waitForFunction(() => document.querySelector('#questUi .q-box.is-result[data-ui]'));
  const calm = await read();
  assert.equal(calm.rolling, 0);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#questUi .ui-stamp')).animationName), 'none');
  await page.evaluate(() => { QuestUi.close(); openMenu(); });
  assert.deepEqual(await page.evaluate(() => ['#pausePanel', '#pausePanel .menu-card', '#pausePanel .ui-char-nav button'].map(s => getComputedStyle(document.querySelector(s)).animationName)), ['none', 'none', 'none']);
  await page.evaluate(() => closeMenu());
  await page.waitForFunction(() => !document.getElementById('pausePanel').classList.contains('ui-opening'));
  assert.equal(await page.locator('.ui-ghost').count(), 0);
});

test('v94 介面：換區換色、角色頁、裝備剪影、舊紀錄照樣顯示、血條受擊與升級', { timeout: 90000 }, async t => {
  const page = await open(t, { w: 844, h: 390, touch: true });
  await enter(page);
  const zones = await page.evaluate(() => {
    const keep = S.castle.zone, out = {};
    for (const z of ['trunk', 'pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05', 'ch1']) {
      S.castle.zone = z; UI94.syncZone();
      out[z] = [document.body.dataset.zone, getComputedStyle(document.body).getPropertyValue('--zone').trim(), UI94.zoneHex()];
    }
    S.castle.zone = keep; UI94.syncZone();
    return out;
  });
  assert.deepEqual(Object.values(zones).map(x => x[0]), ['trunk', 'gate', 'hall', 'map', 'sort', 'reply', 'ch1']);
  assert.equal(new Set(Object.values(zones).map(x => x[1])).size, 7, JSON.stringify(zones));
  for (const [, css, hex] of Object.values(zones)) assert.equal(parseInt(css.slice(1), 16), hex, '小地圖外框要和 CSS 同色');

  await page.evaluate(() => openMenu());
  const sheet = await page.locator('#charSheet').textContent();
  assert.match(sheet, /攻城師/); assert.match(sheet, /Lv 7/); assert.match(sheet, /經驗 30 \/ \d+/);
  assert.match(sheet, /寶物\d+ 件/); assert.match(sheet, /知識卡0／36/); assert.match(sheet, /地圖探索\d+%/); assert.match(sheet, /底層大廳/);
  assert.equal(await page.locator('#charSheet .ui-slot-ico').count(), 5);
  assert.equal(await page.locator('#charSheet .ui-portrait img').evaluate(i => i.complete && i.naturalWidth > 0), true);
  assert.equal(await page.locator('#menuJob').isVisible(), false, '學生看不到換職業（hidden 要照樣生效）');
  await page.evaluate(() => closeMenu());

  await page.evaluate(() => openSlots('load'));
  const slots = await page.evaluate(() => [...document.querySelectorAll('#slotList .slot[data-slot]')].slice(0, 3).map(b => ({
    text: b.textContent.replace(/\s+/g, ' ').trim(), face: !!b.querySelector('.ui-face img'), zone: b.querySelector('.ui-zone')?.textContent || '', empty: b.classList.contains('is-empty') })));
  assert.ok(slots[0].face && /探索 \d+%/.test(slots[0].zone), JSON.stringify(slots));
  assert.ok(slots[1].face && slots[1].zone === '' && /架構師（男）・112 班・Lv 3・2\/5 房/.test(slots[1].text), JSON.stringify(slots));
  assert.ok(slots[2].empty && !slots[2].face && /空的紀錄格/.test(slots[2].text));
  await page.waitForFunction(() => [...document.querySelectorAll('#slotList .ui-face img')].every(i => i.complete && i.naturalWidth > 0));
  await page.evaluate(() => closeSlots());

  await page.evaluate(() => { openTools('equip'); gearTabSet('weapon'); });
  const lack = await page.evaluate(() => ({
    n: document.querySelectorAll('#equip .gear-lack').length,
    all: GEAR.filter(g => g.slot === 'weapon' && g.job === 'builder' && !gearOwned(g)).length,
    leaked: GEAR.filter(g => !gearOwned(g) && document.getElementById('equip').textContent.includes(g.name)).map(g => g.name),
    hint: document.querySelector('#equip .gear-lack em')?.textContent
  }));
  assert.ok(lack.n === lack.all && lack.n > 0 && lack.hint, JSON.stringify(lack));
  assert.deepEqual(lack.leaked, [], '沒拿到的裝備不可以先露出名字');
  await page.locator('#equip .gear-lack').first().click();
  assert.match(await page.locator('#equip .gear-detail').textContent(), /還沒拿到/);
  assert.equal(await page.locator('#equip .gear-detail button').count(), 0);
  await page.locator('#equip .gear-card[data-gear="w-builder-1"]').click();
  assert.equal(await page.locator('#equip .gear-detail .ui-big img').count(), 1);
  await page.evaluate(() => { gearPick = 'o1'; gearTabSet('outfit'); gearPick = 'o1'; renderEquip(); });
  const diffs = await page.evaluate(() => [...document.querySelectorAll('#equip .ui-diff')].map(x => [x.className, x.textContent]));
  assert.ok(diffs.length && diffs.every(([c, s]) => c.includes('up') ? s.endsWith('↑') : s.endsWith('↓')), JSON.stringify(diffs));
  await page.evaluate(() => closeTools());

  await page.waitForFunction(() => /Lv 7/.test(document.getElementById('hudLvBadge').textContent));
  await page.evaluate(() => { S.hero.lv = 8; });
  await page.waitForFunction(() => document.getElementById('hudLvBadge').classList.contains('ui-levelup'));
  await page.evaluate(() => { battleScene.hp = Math.max(1, battleScene.hp - 40); });
  await page.waitForFunction(() => document.getElementById('domHud').classList.contains('ui-hit'));
});

test('v94 平板右上角四顆按鈕：字整個落在頂欄金邊線上方，按鈕 ≥44px', { timeout: 180000 }, async t => {
  const page = await open(t, { w: 1180, h: 820 });
  await enter(page);
  await page.evaluate(() => { $('btnReset').hidden = false; });
  for (const [w, h] of [[1180, 820], [820, 1180], [1024, 768], [1133, 744], [1366, 1024]]) {
    await page.setViewportSize({ width: w, height: h });
    /* 換尺寸後舞台位置要一點時間才跟上 */
    await page.waitForFunction(() => Math.abs($('phaser-wrap').getBoundingClientRect().width - innerWidth) < 2);
    const m = await page.evaluate(() => ({
      line: $('phaser-wrap').getBoundingClientRect().top - 1,
      btn: [...document.querySelectorAll('.game-top .hud-ico')].filter(e => e.getClientRects().length).map(e => {
        const r = e.getBoundingClientRect();
        return [e.id, r.width, r.height, e.querySelector('small').getBoundingClientRect().bottom];
      })
    }));
    assert.equal(m.btn.length, 4, `${w}x${h}`);
    for (const [id, width, height, textBottom] of m.btn) {
      assert.ok(width >= 43.5 && height >= 43.5, `${w}x${h} ${id} ${width}x${height}`);
      assert.ok(textBottom <= m.line - 2, `${w}x${h} ${id} 字底 ${textBottom} 線 ${m.line}`);
    }
  }
});
