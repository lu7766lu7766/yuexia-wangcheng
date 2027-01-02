/* v98.4 狀態頁與換職業的人像。使用者 2027-01-02：
   「缺少經驗值跟等級上限，還有解鎖的辦法，應該在選單加個狀態」「選角色角色樣式是不是就直接顯示該角色當時裝備樣式」 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin !== 'http://localhost') return r.abort(); const f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname.slice(1))); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 }); });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  return page;
}
const text = page => page.evaluate(() => document.getElementById('view-status').innerText.replace(/\s+/g, ' '));

test('選單有「狀態」：經驗值、上限、每一區怎麼提高都寫得出來，進度變了跟著變', { timeout: 90000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { S.hero.lv = 5; S.hero.xp = 37; S.lit = []; openMenu(); });
  await page.click('#menuStatus'); await page.waitForSelector('#view-status .st-main');
  let s = await text(page);
  assert.match(s, /Lv 5/); assert.match(s, /經驗值 37 ?／ ?85/); assert.match(s, /再 48 升到 Lv 6/); assert.match(s, /等級上限 Lv 5/);
  assert.match(s, /城門 機關 0 ?／ ?\d+ 再解開 \d+ 間機關，上限 \+1/);
  /* 存滿了要說清楚；解開機關、打贏守衛後上限跟著變 */
  await page.evaluate(() => { S.hero.xp = heroNeed(5) - 1; openTools('status'); }); assert.match(await text(page), /存滿了，上限提高就會升級/);
  const caps = await page.evaluate(() => {
    const z = Castle.zoneByStage(ROOMS[0].id), flags = [...new Set(Object.keys(z.rooms).map(k => ZONES.rooms[k]?.solve).filter(Boolean))], w = Castle.world().zones, out = [], look = () => { openTools('status'); out.push([+document.querySelector('.st-cap b').innerText.match(/\d+/)[0], document.querySelectorAll('.st-zones li:first-child .st-pips .on').length, document.querySelector('.st-zones li:first-child em').innerText]); };
    w[z.id] = { ...(w[z.id] || Castle.zoneSave(z.id)), solved: flags }; look(); S.lit = [ROOMS[0].id]; look(); S.lit = ROOMS.map(r => r.id); look(); return out;
  });
  assert.deepEqual(caps, [[7, 2, '打贏守衛，上限 +1'], [8, 3, '守衛已打贏'], [20, 3, '守衛已打贏']]);
  await page.evaluate(() => { S.hero.lv = 20; S.hero.xp = 0; openTools('status'); }); s = await text(page); assert.match(s, /已經滿級/); assert.match(s, /已經全部打開/);
  /* 換到別的頁就收起來 */
  await page.evaluate(() => openTools('equip')); assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('view-status')).display), 'none');
  await page.evaluate(() => openTools('map')); assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('view-status')).display), 'none');
});

test('換職業的三個人：穿現在這一身、拿各自會換上的那把武器，而且三個人一樣大', { timeout: 90000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(async () => {
    window.canSwapJob = () => true; const calls = [], real = paintDoll; window.paintDoll = (cv, o) => { const p = real(cv, o); calls.push({ ...o, p }); return p; };
    const g = GEAR.find(g => g.slot === 'weapon' && g.job === 'mechanic' && g.rare === 3); S.loot.own.push(g.id);
    const shot = async () => { calls.length = 0; renderJobPanel(); await Promise.all(calls.map(c => c.p)); return [...document.querySelectorAll('#jobCards canvas')].map(c => c.toDataURL().length + ':' + c.toDataURL().slice(-400)); };
    openJobPanel(); const plain = await shot(), jobs = calls.map(c => [c.job, c.weapon, c.zoom, c.left, c.top]);
    const dye = GEAR.find(g => g.slot === 'outfit' && g.dye); S.loot.own.push(dye.id); S.loot.wear.outfit = dye.id; const worn = await shot();
    return { jobs, best: g.id, changed: plain.map((d, i) => d !== worn[i]), shown: [...document.querySelectorAll('#jobCards .job-art')].map(a => a.classList.contains('worn')) };
  });
  assert.deepEqual(r.jobs.map(j => j[0]), ['builder', 'mechanic', 'appraiser']); assert.equal(r.jobs[1][1], r.best, '拿最好的那把');
  assert.equal(new Set(r.jobs.map(j => j.slice(2).join())).size, 1, '三張同一個倍率與框');
  assert.deepEqual(r.changed, [true, true, true], '換了衣服三張都要變'); assert.deepEqual(r.shown, [true, true, true]);
});
