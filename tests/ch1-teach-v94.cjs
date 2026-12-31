/* v94 第 1 章三個課堂重點：少了結尾標籤（肋骨長階起點）、圖片變連結（畫中門）、開新分頁（倒影展廳兩扇門）。
   每一項：解得開、亂敲不會過、重新進房維持已解；舊存檔與改版前產生的密語讀得進來。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
/* 改版前的版本產生的密語：懸門畫廊解了 frames-2、伏擊、石橋，拿過兩個寶箱 */
const OLD_CODE = 'E4000-00000-00000-00000-00000-00000-00000-00000-00001-24800-00520-10H18';

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => {
    TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; S.lit = ['pro-01']; FOES.off = true; pickJob('builder'); startGame();
    Gates.data = { at: Date.now(), classes: { [S.cls || '112']: ['pro-01', 'ch1', 'ch1-stack', 'ch1-frames', 'ch1-giant'] }, columns: ['班級', '城門', '石骨迴廊', '疊石庭', '懸門畫廊', '石巨人之廳'] };
    Gates.partial = null; Gates.last = Date.now();
  });
  await inRoom(page, 'trunk-hall');
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => { const q = battleScene?.quest; return q && !q.old && q.key === k && battleScene.hero?.body?.blocked.down && !q.busy && !q.passage?.riding && !enteringExplore; }, key, { timeout: 30000 });
const jump = async (page, key, at = '') => {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await inRoom(page, key);
};
const put = (page, x, y = 470) => page.evaluate(([x, y]) => { const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; }, [x, y]);
const heroX = page => page.evaluate(() => battleScene.hero.x);
const solved = (page, zone, flag) => page.evaluate(([z, f]) => zoneWorld(z).solved.includes(f), [zone, flag]);
const tap = async (page, key, ms = 80) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
const frames = async (page, n = 4) => {
  await page.evaluate(() => { window.__from = battleScene.game.loop.frame; });
  await page.waitForFunction(n => battleScene.game.loop.frame - window.__from >= n, n);
};
const thing = (page, id, field) => page.evaluate(([id, f]) => { const t = battleScene.quest.thing(id); return f ? t[f] : null; }, [id, field]);
/* 按上觸發（和頭上符號同一條路）；等機關的冷卻過去 */
const use = async (page, id) => { await page.evaluate(id => battleScene.quest.thing(id).use(), id); await page.waitForTimeout(520); };
/* 邊走邊亂敲：按住方向、不停按攻擊，走到 x 為止（走不過去就等時間到） */
async function mash(page, dir, until, ms = 9000) {
  await page.keyboard.down(dir);
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await tap(page, 'z', 60); await page.waitForTimeout(130);
    const x = await heroX(page);
    if (dir === 'ArrowRight' ? x >= until : x <= until) break;
  }
  await page.keyboard.up(dir);
  await page.waitForTimeout(400);
}

test('少了結尾：石柱擋住路；放錯的要先打下來；敲回對的那塊才縮小，重進房維持', { timeout: 200000 }, async t => {
  const page = await open(t);
  await jump(page, 'stack-r2', 'to-stack6');
  assert.equal(await thing(page, 'title', 'open'), false);
  await put(page, 620); await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowRight');
  assert.ok(await heroX(page) < 740, '大石柱擋住');
  /* 開始標籤那塊：飛進凹槽但什麼都沒縮，另外兩塊放不進去 */
  await put(page, 520); await frames(page); await tap(page, 'z');
  await page.waitForFunction(() => battleScene.quest.thing('title').socket === '<h1>');
  await put(page, 410); await page.waitForTimeout(500); await use(page, 'tb-end');
  assert.equal(await thing(page, 'title', 'socket'), '<h1>');
  assert.equal(await solved(page, 'ch1-stack', 'stack-title'), false);
  await put(page, 620); await use(page, 'title');
  await page.waitForFunction(() => battleScene.quest.thing('title').socket === null && !battleScene.quest.thing('tb-open').out);
  /* 段落的結尾：一樣收不住 */
  await put(page, 300); await use(page, 'tb-p');
  await page.waitForFunction(() => battleScene.quest.thing('title').socket === '</p>');
  assert.equal(await solved(page, 'ch1-stack', 'stack-title'), false);
  await put(page, 620); await use(page, 'title');
  await page.waitForFunction(() => battleScene.quest.thing('title').socket === null && !battleScene.quest.thing('tb-p').out);
  /* 用武器把對的敲回去 */
  await put(page, 440); await page.evaluate(() => { battleScene.face = -1; }); await frames(page); await use(page, 'tb-end');
  assert.equal(await solved(page, 'ch1-stack', 'stack-title'), true, '敲對的當下就記下來');
  await page.waitForFunction(() => battleScene.quest.thing('title').open, null, { timeout: 15000 });
  await put(page, 620); await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.hero.x > 1000, null, { timeout: 15000 }); await page.keyboard.up('ArrowRight');
  await jump(page, 'stack-6'); await jump(page, 'stack-r2', 'to-stack6');
  assert.equal(await thing(page, 'title', 'open'), true, '重進房維持已解');
  await put(page, 620); await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.hero.x > 1000, null, { timeout: 15000 }); await page.keyboard.up('ArrowRight');
});

test('少了結尾：從起點一路亂敲過去、敲回來，解不開', { timeout: 200000 }, async t => {
  const page = await open(t);
  await jump(page, 'stack-r2', 'to-stack6');
  for (let i = 0; i < 3; i++) { await mash(page, 'ArrowRight', 690); await mash(page, 'ArrowLeft', 250); }
  assert.equal(await solved(page, 'ch1-stack', 'stack-title'), false);
  assert.equal(await thing(page, 'title', 'open'), false);
});

test('兩扇門：沒有 target 的把整面換掉（拿不到）；target="_blank" 旁邊多開一扇，鑰匙交得到寶箱', { timeout: 200000 }, async t => {
  const page = await open(t);
  await jump(page, 'frames-r2', 'to-frames6');
  const chest = () => page.evaluate(() => zoneWorld('ch1-frames').chests.includes('frames-blank-chest'));
  await put(page, 2650); await frames(page); await tap(page, 'ArrowUp'); await page.waitForTimeout(400);
  assert.equal(await chest(), false, '沒有鑰匙打不開');
  await put(page, 2870); await frames(page); await tap(page, 'ArrowUp');
  await page.waitForFunction(() => battleScene.quest.thing('blank').page === 'new');
  assert.deepEqual(await page.evaluate(() => ['door-same', 'door-new', 'frames-blank-chest', 'key-side'].map(id => battleScene.quest.thing(id).r)), [-1, -1, -1, -1], '原本那一頁的東西碰不到');
  await page.waitForTimeout(500); await use(page, 'key-page');
  assert.equal(await solved(page, 'ch1-frames', 'frames-blank'), false, '換掉的那一頁拿鑰匙沒有用');
  await use(page, 'back');
  assert.equal(await thing(page, 'blank', 'page'), 'here');
  /* 換頁中走遠也會自己回來，不會卡住 */
  await use(page, 'door-same'); await put(page, 2300);
  await page.waitForFunction(() => battleScene.quest.thing('blank').page === 'here');
  await put(page, 3090); await frames(page); await use(page, 'door-new');
  assert.deepEqual(await page.evaluate(() => { const c = battleScene.quest.thing('blank'); return [c.page, c.extra]; }), ['here', true]);
  await put(page, 3290); await frames(page); await tap(page, 'ArrowUp');
  await page.waitForFunction(() => zoneWorld('ch1-frames').solved.includes('frames-blank'), null, { timeout: 10000 });
  await put(page, 2650); await page.waitForTimeout(600); await tap(page, 'ArrowUp');
  await page.waitForFunction(() => zoneWorld('ch1-frames').chests.includes('frames-blank-chest'), null, { timeout: 10000 });
  await jump(page, 'frames-6', 'to-r2'); await jump(page, 'frames-r2', 'to-frames6');
  assert.deepEqual(await page.evaluate(() => [battleScene.quest.thing('blank').extra, battleScene.quest.thing('key-side').r]), [true, -1], '重進房維持已解');
});

test('兩扇門：從左邊一路亂敲，解不開', { timeout: 150000 }, async t => {
  const page = await open(t);
  await jump(page, 'frames-r2', 'to-frames6');
  for (let i = 0; i < 2; i++) { await put(page, 2740); await frames(page); await mash(page, 'ArrowRight', 3330); await mash(page, 'ArrowLeft', 2700); }
  assert.equal(await solved(page, 'ch1-frames', 'frames-blank'), false);
});

test('圖包進門牌框：只掛圖走不進去；掛進有連結的畫框就是一扇門', { timeout: 150000 }, async t => {
  const page = await open(t);
  await jump(page, 'frames-7', 'to-f6');
  const at = () => page.evaluate(() => zoneWorld('ch1-frames').puzzle?.['frames-7']?.at.find(v => v.startsWith('doorPic:')));
  const texts = () => page.evaluate(() => battleScene.children.list.filter(o => o.type === 'Text' && o.text.startsWith('<a href=')).map(o => o.text).sort());
  assert.deepEqual(await texts(), ['<a href="crow.html">\n  （放圖）\n</a>', '<a href="deer.html">\n  （放圖）\n</a>']);
  const press = async x => { await put(page, x); await page.waitForTimeout(500); await tap(page, 'ArrowUp'); };
  const pickUp = async x => { await press(x); await page.waitForFunction(() => !!Carry.holding()); await page.waitForTimeout(500); };
  const putDown = async x => { await press(x); await page.waitForFunction(() => !Carry.busy()); await page.waitForTimeout(500); };
  await pickUp(470); await putDown(1020);
  assert.equal(await at(), 'doorPic:stairs');
  assert.ok((await texts()).every(v => v.includes('（放圖）')));
  await pickUp(1020); await putDown(720);
  assert.equal(await at(), 'doorPic:wallL');
  assert.ok((await texts()).includes('<a href="crow.html">\n  <img src="door.png">\n</a>'));
  /* 畫框就是一扇門：廊橋伸出來，用走的走到對岸（v94 起不傳送） */
  await put(page, 780); await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.hero.x > 1100, null, { timeout: 15000 }); await page.keyboard.up('ArrowRight');
  assert.ok(await heroX(page) > 1100, '從門走到對岸 ' + await heroX(page));
});

test('舊存檔與改版前的密語讀得進來；新旗標和新寶箱往返一致', { timeout: 150000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(old => {
    const back = decodePass(old).c.castle.zones['ch1-frames'];
    const c = blankClass(), zone = (s, chests) => ({ here: '', safe: '', solved: s, keys: [], chests, short: [], seen: [], log: {} });
    S.cls = '112';
    const state = { job: 'builder', gender: '女版', cls: '112', tutorialDone: true, classes: { 112: { ...c, castle: { v: 1, zone: 'ch1-frames', room: 'frames-r2', entry: '', rest: { zone: 'pro-01', room: 'court', id: 'court-rest' }, echoes: [], rewards: [],
      zones: { 'ch1-frames': zone(['frames-blank'], ['frames-blank-chest']), 'ch1-stack': zone(['stack-title'], []) } } } } };
    const all = decodePass(encodePass(state).code).c.castle.zones;
    return { old: [[...back.solved].sort(), [...back.chests].sort()], now: [all['ch1-frames'].solved, all['ch1-frames'].chests, all['ch1-stack'].solved] };
  }, OLD_CODE);
  assert.deepEqual(r.old, [['frames-2', 'frames-ambush', 'trunk'], ['frames-7-chest', 'frames-r2-chest']]);
  assert.deepEqual(r.now, [['frames-blank'], ['frames-blank-chest'], ['stack-title']]);
  /* 舊存檔沒有這兩個旗標：房間照常開，機關是還沒解的樣子 */
  await page.evaluate(() => { for (const z of ['ch1-stack', 'ch1-frames']) zoneWorld(z).solved = [z === 'ch1-stack' ? 'stack-2' : 'frames-2']; });
  await jump(page, 'stack-r2', 'to-stack8');
  assert.equal(await thing(page, 'title', 'open'), false);
  await jump(page, 'frames-r2', 'to-frames6');
  assert.equal(await thing(page, 'blank', 'extra'), false);
});
