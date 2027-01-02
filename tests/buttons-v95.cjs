/* v95 按鈕重新設計（T-58）與選單方向鍵：每個畫面、每顆看得到的按鈕都不是網頁方塊；方向鍵走得到、按下有聲音。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const VIEW = { pc: { viewport: { width: 1280, height: 720 } }, phone: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }, ipad: { viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true } };

async function open(t, dev) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ ...VIEW[dev], serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  return page;
}
/* 看得到的按鈕：用了 v95 的材質（鐵牌、銅牌、石板、圓章、遊標），或是純文字的選單列與頁籤；字不能跑出按鈕 */
const audit = (page, where) => page.evaluate(where => {
  const bad = [];
  for (const b of document.querySelectorAll('button')) {
    const r = b.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || b.closest('.touch,#ch1BoardModal') || getComputedStyle(b).visibility === 'hidden') continue;
    const s = getComputedStyle(b), gem = b.querySelector('.hud-gem'), name = where + '：' + (b.id || b.className) + '「' + b.textContent.trim().slice(0, 10) + '」';
    const tile = b.querySelector('.cap>i'); /* v97 首字花牌 */
    const art = /hd9[57]\/ui\//.test(s.borderImageSource + s.backgroundImage + (gem ? getComputedStyle(gem).backgroundImage : '') + (tile ? getComputedStyle(tile).backgroundImage : ''));
    const plain = b.matches('.ui-char-nav *,[role=tab],[data-main-tab],[data-tools-tab],[data-student-tab],.key-ico,.job,.room');
    if (!art && !plain) bad.push(name + ' 還是舊方塊');
    if (plain && b.matches('.ui-char-nav *,[role=tab]') && s.borderTopWidth !== '0px') bad.push(name + ' 還有方框');
    if (b.scrollWidth > b.clientWidth + 3 && s.overflow !== 'hidden') bad.push(name + ' 字超出按鈕 ' + b.scrollWidth + '>' + b.clientWidth);
  }
  return bad;
}, where);

for (const dev of Object.keys(VIEW))
  test(dev + '：每個畫面的按鈕都換成新的材質，字放得下', { timeout: 120000 }, async t => {
    const page = await open(t, dev), bad = [];
    const look = async (where, on, off) => { if (on) await page.evaluate(on); await page.waitForTimeout(260); bad.push(...await audit(page, where)); if (off) await page.evaluate(off); };
    await look('主選單');
    await look('選角', () => showSelect());
    await page.evaluate(() => { FOES.off = true; S.tutorialDone = true; pickJob('mechanic'); startGame(); });
    await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 40000 });
    await look('遊戲中');
    await look('選單', () => openMenu(), () => closeMenu());
    await look('設定', () => openSettings(), () => closeSettings());
    await look('存檔', () => openSlots('save'), () => closeSlots());
    await look('地圖', () => openTools('map'), () => closeTools());
    await look('裝備', () => openTools('equip'), () => closeTools());
    await look('線索', () => { openTools('tools'); toolsTab('clues'); }, () => closeTools());
    await look('信紙', () => document.getElementById('letterOpen')?.click(), () => document.querySelector('[data-act=close]')?.click());
    for (const [room, i] of await page.evaluate(() => Object.entries(QUEST_ROOMS).flatMap(([k, r]) => { try { return questPages(r).map((q, i) => [k, i]); } catch (e) { return []; } })))
      await look('守衛題 ' + room + '-' + i, `(()=>{const r=QUEST_ROOMS[${JSON.stringify(room)}],q=questPages(r)[${i}];QuestUi.quiz(QUEST_QUIZ[q.type||'sort'].deal(q,0,[],[],[]),{quiz:q,room:r,pageIndex:0,pageTotal:1,pick(){},submit(){},leave(){}})})()`, () => QuestUi.close());
    assert.deepEqual(bad, []);
  });

test('方向鍵在選單裡移動遊標、到底繞回來；人不會跟著走；按下按鈕有聲音；戰鬥中不插手', { timeout: 90000 }, async t => {
  const page = await open(t, 'pc'), at = () => page.evaluate(() => document.activeElement.id || document.activeElement.textContent.trim());
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); assert.equal(await at(), 'btnLoad');
  await page.keyboard.press('ArrowUp'); assert.equal(await at(), 'btnNew');
  await page.evaluate(() => { showSelect(); FOES.off = true; S.tutorialDone = true; pickJob('mechanic'); startGame(); });
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 40000 });
  const x = await page.evaluate(() => { window.cues = []; const keep = playSfx; window.playSfx = (k, o) => { cues.push(k); return keep(k, o); }; openMenu(); return battleScene.hero.x; });
  assert.equal(await at(), 'menuResume');
  const seen = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowDown'); seen.push(await at()); }
  assert.equal(seen[1], 'menuStatus'); assert.ok(seen.includes('menuResume'), '到底要繞回第一項：' + seen);
  assert.equal(new Set(seen).size, 6, '每一項都走得到：' + seen);
  await page.evaluate(() => document.getElementById('menuSystem').focus()); await page.keyboard.press('Enter');
  assert.equal(await at(), 'menuSave', '進「系統」，遊標停在第一項');
  await page.keyboard.press('ArrowUp'); assert.equal(await at(), '返回'); await page.keyboard.press('Enter'); assert.equal(await at(), 'menuSystem', '返回時遊標回到「系統」');
  assert.equal(await page.evaluate(() => battleScene.hero.x), x, '選單開著時人不可以走');
  assert.ok(await page.evaluate(() => cues.includes('ui-click')), '移動遊標要有聲音');
  await page.evaluate(() => { cues.length = 0; document.getElementById('menuResume').click(); });
  assert.ok(await page.evaluate(() => cues.includes('ui-click')), '按下要有聲音');
  await page.keyboard.down('ArrowRight'); await page.waitForFunction(x => battleScene.hero.x > x + 20, x); await page.keyboard.up('ArrowRight');
  assert.equal(await page.evaluate(() => MenuNav.scope()), null);
});

/* 使用者 2027-01-02：「選單線索會到我的筆記頁，但是上面選單沒有這個分頁，然後有個沒辦法點的分頁」 */
test('上面的分頁：選單到得了的頁都有對應的分頁而且亮著，沒有點不下去的', { timeout: 90000 }, async t => {
  const page = await open(t, 'pc');
  const out = await page.evaluate(() => {
    const tabs = () => [...document.querySelectorAll('.main-tabs button')].filter(b => b.offsetParent), rows = [];
    for (const q of ['map', 'equip', 'status', 'tools']) { openTools(q); rows.push([q, tabs().filter(b => b.classList.contains('sel-tab')).map(b => b.dataset.mainTab).join(), tabs().filter(b => b.disabled).length, tabs().length]); }
    S.lit = ROOMS.map(r => r.id); S.boss = 100; openTools('equip'); rows.push(['boss', tabs().at(-1).textContent, tabs().filter(b => b.disabled).length, tabs().length]); closeTools(); return rows;
  });
  assert.deepEqual(out, [['map', 'map', 0, 4], ['equip', 'equip', 0, 4], ['status', 'status', 0, 4], ['tools', 'tools', 0, 4], ['boss', 'Boss', 0, 5]]);
});
