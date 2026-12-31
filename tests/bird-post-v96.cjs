/* v96 信鳥樣板（信塔外牆 hall-r3）：三職業真按鍵走完兩站、變身與二段跳都過不了石門、
   人走掉收不到、離開再回來要重放、從左邊來門會自己升、對話時不計時、烏鴉只有第一批給獎勵 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { job = 'builder', at = 'to-hall7', solved = [], foes = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async ([job, foes]) => {
    TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; S.lit = ['pro-01']; FOES.off = !foes; pickJob(job); startGame();
    Gates.data = { at: Date.now(), classes: { [S.cls || '112']: Object.keys(Castle.zones) }, columns: ['班級'] }; Gates.partial = null; Gates.last = Date.now();
  }, [job, foes]);
  await inRoom(page, 'trunk-hall');
  await page.evaluate(list => { zoneWorld('pro-02').solved = list; }, solved);
  await enter(page, 'hall-r3', at);
  return page;
}
const run = (page, fn, arg) => page.evaluate(fn, arg);
const inRoom = (page, key) => page.waitForFunction(k => { const q = battleScene?.quest; return q && !q.old && q.key === k && battleScene.hero?.body?.blocked.down && !q.busy && !enteringExplore; }, key, { timeout: 30000 });
async function enter(page, key, at) { await run(page, ([k, a]) => { battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]); await inRoom(page, key); await run(page, () => { battleScene.invulnUntil = 1e12; }); }
const put = async (page, x) => { await run(page, x => battleScene.quest.place(x, 470), x); await page.waitForFunction(() => battleScene.hero.body.blocked.down); };
const bird = (page, id) => run(page, id => { const b = battleScene.quest.thing(id).bird; return { state: b.state, got: b.got }; }, id);
const state = (page, id, want) => page.waitForFunction(([id, w]) => battleScene.quest.thing(id).bird.state === w, [id, want], { polling: 'raf', timeout: 20000 });
const got = (page, id) => page.waitForFunction(id => battleScene.quest.thing(id).bird.got, id, { polling: 'raf', timeout: 20000 });
const flag = (page, f) => page.waitForFunction(f => zoneWorld('pro-02').solved.includes(f), f, { timeout: 15000 });
const x = page => run(page, () => Math.round(battleScene.hero.x));
/* 按住方向鍵走到 x 的另一邊 */
async function walk(page, to) {
  const key = to < await x(page) ? 'ArrowLeft' : 'ArrowRight';
  await page.keyboard.down(key);
  try { await page.waitForFunction(([to, left]) => left ? battleScene.hero.x <= to : battleScene.hero.x >= to, [to, key === 'ArrowLeft'], { polling: 'raf', timeout: 15000 }); } finally { await page.keyboard.up(key); }
}
const send = async (page, id) => { await page.keyboard.press('ArrowUp'); await state(page, id, 'out'); };

for (const job of ['builder', 'mechanic', 'appraiser']) test('兩站走完，石門升起走得過去（' + job + '，不變身、不二段跳）', { timeout: 120000 }, async t => {
  const page = await open(t, { job });
  await put(page, 2120); await walk(page, 2060);
  await send(page, 'bird1'); await flag(page, 'hall-bird');
  await page.waitForTimeout(900); await walk(page, 1860);
  await put(page, 1420); await send(page, 'bird2');
  await walk(page, 1110); await send(page, 'bird3'); await got(page, 'bird3');
  assert.equal((await bird(page, 'bird2')).got, false, '站在近的那一座接不到遠的那隻');
  await walk(page, 1290); await got(page, 'bird2'); await flag(page, 'hall-r3');
  await page.waitForTimeout(900); await walk(page, 966);
  assert.equal(await run(page, () => Lore.has('hall-3')), true, '沒拿過「有去也要有回」的人在這裡拿到');
  assert.equal(await run(page, () => Lore.count('pro-02')), 1);
});

test('人走掉就收不到，趕回來就收得到；離開房間再回來要重放；開過的門一直開著', { timeout: 120000 }, async t => {
  const page = await open(t);
  await put(page, 2050); await send(page, 'bird1'); await put(page, 2600); await state(page, 'bird1', 'gone'); await state(page, 'bird1', 'perch');
  assert.deepEqual(await run(page, () => zoneWorld('pro-02').solved), [], '人不在也開了門');
  await put(page, 2050); await send(page, 'bird1'); await put(page, 2300); await state(page, 'bird1', 'seek'); await walk(page, 2170); await got(page, 'bird1');
  await flag(page, 'hall-bird');
  await put(page, 1400); await send(page, 'bird2'); await got(page, 'bird2');
  await enter(page, 'hall-r3', 'to-hall7');
  assert.deepEqual([await bird(page, 'bird2'), await run(page, () => [battleScene.quest.thing('bird-gate1').isOpen(), battleScene.quest.thing('bird-gate2').isOpen()])], [{ state: 'perch', got: false }, [true, false]]);
});

test('石門關著：走、跳、二段跳、狼、霧、蝙蝠都過不去', { timeout: 120000 }, async t => {
  const page = await open(t);
  await run(page, () => { for (const k of ['wolf', 'mist', 'bat', 'airJump']) grantAbility(k, 'test'); });
  const push = async ms => { await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(ms); await page.keyboard.up('ArrowLeft'); };
  const kept = async why => assert.ok(await x(page) > 1935, why + '穿過了石門 x' + await x(page));
  await put(page, 2050); await push(900); await kept('用走的');
  await put(page, 2050); await page.keyboard.down('ArrowLeft'); for (let i = 0; i < 4; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(260); } await page.keyboard.up('ArrowLeft'); await kept('二段跳');
  for (const [key, form] of [['Digit1', '狼'], ['Digit3', '霧'], ['Digit2', '蝠']]) {
    await put(page, 2110); await run(page, () => { const s = battleScene; s.mp = 100; for (const k in s.transformCdUntilByForm) s.transformCdUntilByForm[k] = 0; });
    await page.keyboard.down('ArrowLeft'); await page.keyboard.down(key); await page.waitForTimeout(1100); await page.keyboard.up(key); await page.waitForTimeout(700); await page.keyboard.up('ArrowLeft'); await kept(form);
    if (await run(page, () => battleScene.form !== '人')) { await page.keyboard.press(key); await page.waitForFunction(() => battleScene.form === '人'); }
  }
});

test('從左邊捷徑走過來：兩道門靠近就自己升起，不寫旗標', { timeout: 60000 }, async t => {
  const page = await open(t, { at: 'to-hall8' });
  await put(page, 740); await page.keyboard.down('ArrowRight'); await page.waitForTimeout(60); await page.keyboard.up('ArrowRight');
  assert.equal(await run(page, () => battleScene.quest.thing('bird-gate2').isOpen()), false, '還很遠就開了');
  await put(page, 1); await put(page, 700); await run(page, () => battleScene.quest.place(800, 300));
  await page.waitForFunction(() => battleScene.quest.thing('bird-gate2').isOpen(), null, { timeout: 5000 });
  await put(page, 1760); await page.waitForFunction(() => battleScene.quest.thing('bird-gate1').isOpen(), null, { timeout: 5000 });
  assert.deepEqual(await run(page, () => zoneWorld('pro-02').solved), []);
});

test('對話打開時鳥停在半空不計時；烏鴉只有第一批有獎勵，信到齊就散掉', { timeout: 90000 }, async t => {
  const page = await open(t, { foes: true });
  await run(page, () => { battleScene.mobs.getChildren().slice().forEach(m => { m.setData('dead', true); m.body.enable = false; m.setVisible(false); }); });
  const crows = () => run(page, () => battleScene.mobs.getChildren().filter(m => m.active && !m.getData('dead') && m.getData('birdPost') === 'bird1').map(m => !!m.getData('noReward')));
  await put(page, 2050); await send(page, 'bird1');
  await page.waitForFunction(() => battleScene.mobs.getChildren().some(m => m.getData('birdPost') === 'bird1'), null, { timeout: 5000 });
  assert.deepEqual(await crows(), [false, false]);
  const stop = await run(page, async () => { const b = battleScene.quest.thing('bird1').bird; battleScene.quest.say('測試', '', ['停一下']); const a = b.t; await new Promise(r => setTimeout(r, 700)); const z = b.t; QuestUi.close(); return z - a; });
  assert.ok(stop < .05, '對話時還在飛 ' + stop);
  await run(page, () => { battleScene.mobs.getChildren().forEach(m => { m.setData('dead', true); m.body.enable = false; m.setVisible(false); }); battleScene.quest.place(2600, 470); });
  await state(page, 'bird1', 'perch'); await put(page, 2050); await send(page, 'bird1');
  await page.waitForFunction(() => battleScene.mobs.getChildren().some(m => m.active && !m.getData('dead') && m.getData('birdPost') === 'bird1'), null, { timeout: 5000 });
  assert.deepEqual(await crows(), [true, true], '重放的烏鴉不可以再給獎勵');
  await flag(page, 'hall-bird'); assert.deepEqual(await crows(), [], '門開了烏鴉要散掉');
});
