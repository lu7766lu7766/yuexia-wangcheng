/* v84 大地圖畫面、右上小地圖、霧牆、回音門、探索里程碑。
   設 SHOTS=資料夾 會順便存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { job = 'builder', castleOn = true, viewport = { width: 1280, height: 720 }, touch = false } = {}) {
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
  await page.evaluate(async ([j, on]) => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; FOES.off = true;
    pickJob(j); startGame();
    ZONES.on = true; CASTLE.on = on;
  }, [job, castleOn]);
  /* 併入主幹之後：大地圖開著沒有信使長廊，開場在主幹底層大廳；關著才是長廊 */
  await page.waitForFunction(on => (on ? battleScene?.quest?.key === 'trunk-hall' : battleScene?.mode === 'explore') && battleScene.hero?.body?.blocked.down && !enteringExplore, castleOn, { timeout: 30000 });
  return page;
}

const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });
const enter = async (page, key, at = '') => { await page.evaluate(([k, a]) => Zones.enter(k, a), [key, at]); await inRoom(page, key); };
/* 直接寫進存檔：這些房間「走過了」 */
const walk = (page, keys) => page.evaluate(list => {
  for (const k of list) { const seen = zoneWorld(Castle.zoneOf(k)).seen; if (!seen.includes(k)) seen.push(k); }
}, keys);
const openMap = page => page.evaluate(() => { showMap(); });
const mapState = page => page.evaluate(() => ({
  rooms: [...document.querySelectorAll('#cmSvg .cm-room')].map(g => g.dataset.room).sort(),
  links: [...document.querySelectorAll('#cmSvg [data-link]')].map(g => ({ id: g.dataset.link, kind: g.dataset.kind, oneway: g.dataset.oneway || '' })),
  fog: [...document.querySelectorAll('#cmSvg .cm-fog')].map(g => ({ zone: g.dataset.zone, text: g.textContent })),
  here: document.querySelector('#cmSvg .cm-room.is-here')?.dataset.room,
  zones: [...document.querySelectorAll('.cm-zones li')].map(li => [li.dataset.zone, li.querySelector('b').textContent]),
  total: document.querySelector('.cm-total')?.textContent.replace(/\s+/g, ''),
}));
/* 走過的房間、缺口、目標旗：有沒有哪個被切在地圖畫面外（或被上面的說明列蓋住） */
const outside = (page, extra = '') => page.evaluate(more => {
  const v = document.getElementById('cmView').getBoundingClientRect(), top = document.getElementById('cmInfo').getBoundingClientRect().bottom;
  return [...document.querySelectorAll('#cmSvg .cm-room, #cmSvg [data-link], #cmSvg .cm-goal-spot' + more)].filter(el => {
    const r = el.getBoundingClientRect();
    return r.left < v.left - 1 || r.right > v.right + 1 || r.top < top - 2 || r.bottom > v.bottom + 1;
  }).map(el => el.dataset.room || el.dataset.link || el.getAttribute('class'));
}, extra);
const link = (state, a, b) => state.links.find(l => l.id === [a, b].sort().join('|'));
const shutCity = page => page.evaluate(() => { Gates.partial = null; Gates.data = { at: Date.now(), classes: { [S.cls]: [] }, columns: ['班級', '城門'] }; gatesChanged(); });
const openCity = page => page.evaluate(() => { Gates.data = { at: Date.now(), classes: { [S.cls]: ['pro-01'] }, columns: ['班級', '城門'] }; gatesChanged(); });
const shot = async (page, name, settle = 500) => {
  if (!process.env.SHOTS) return;
  fs.mkdirSync(process.env.SHOTS, { recursive: true });
  await page.waitForTimeout(settle);
  await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
};

test('畫面依註冊表產生：走過才填色，沒走過的開口畫缺口，兩邊都走過才是通道，大房間佔多格', async t => {
  const page = await open(t);
  await enter(page, 'trunk-hall');
  await openMap(page);
  let m = await mapState(page);
  assert.deepEqual(m.rooms, ['trunk-hall'], '沒走過的房間不畫');
  assert.equal(m.here, 'trunk-hall');
  assert.equal(link(m, 'trunk-hall', 'trunk-east').kind, 'gap');
  assert.equal(link(m, 'trunk-hall', 'trunk-west').kind, 'gap');
  assert.equal(await page.evaluate(() => phaserGame.scene.isPaused('Explore')), true, '開著地圖要暫停');

  await walk(page, ['trunk-east', 'trunk-west', 'court', 'belfry3']);
  await openMap(page);
  m = await mapState(page);
  assert.deepEqual(m.rooms, ['belfry3', 'court', 'trunk-east', 'trunk-hall', 'trunk-west']);
  assert.equal(link(m, 'trunk-hall', 'trunk-east').kind, 'pass');
  /* 鐘樓捷徑放下來以後兩邊都走得通（needShort），不畫箭頭；單向的是機房大門直通守衛廳那一段 */
  assert.equal(link(m, 'belfry3', 'court').oneway, '', '兩邊都能走的捷徑不畫箭頭');
  const size = await page.evaluate(() => Object.fromEntries(['trunk-hall', 'trunk-west', 'trunk-east'].map(k => {
    const r = document.querySelector(`.cm-room[data-room="${k}"] .cm-floor`);
    return [k, [+r.getAttribute('width'), +r.getAttribute('height')]];
  })));
  assert.ok(size['trunk-hall'][0] > size['trunk-east'][0] * 1.8, '兩格寬的大廳');
  assert.ok(size['trunk-west'][1] > size['trunk-east'][1] * 2.5, '三格高的豎井');
  /* 圖示：目前位置、下一個目標、回音門、寶箱、歇腳間、圖例 */
  const icons = await page.evaluate(() => [...document.querySelectorAll('#cmSvg .cm-icon')].map(i => i.dataset.icon));
  for (const name of ['here', 'goal', 'echo-off', 'chest']) assert.ok(icons.includes(name), '要有圖示 ' + name);
  await page.click('#cmLegendBtn');
  const legend = await page.locator('#cmLegend').textContent();
  for (const word of ['目前位置', '下一個目標', '歇腳間', '回音門', '守衛', '寶箱還沒拿', '單向通路', '尚未開放']) assert.ok(legend.includes(word), '圖例缺 ' + word);
  await page.click('#cmLegendBtn');
  await walk(page, ['engine3', 'square']);
  await openMap(page);
  m = await mapState(page);
  assert.equal(link(m, 'engine3', 'square').oneway, '1', '單向通路要畫箭頭');
  assert.equal(await page.locator('#cmSvg [data-oneway] .cm-oneway').count() > 0, true);

  /* 不寫死任何一區：執行期註冊一個新區，地圖就畫得出來 */
  await page.evaluate(() => {
    Castle.registerZone('zz-map', { name: '測試塔', chapter: 'pro', gateKey: '', legacyDefaultOpen: true, start: 'zz-1',
      bounds: { x1: 8, x2: 10, y1: 8, y2: 9 },
      rooms: { 'zz-1': { name: '塔一', grid: { x: 8, y: 8, w: 1, h: 1 } }, 'zz-2': { name: '塔二', grid: { x: 9, y: 8, w: 1, h: 1 } } },
      openings: { 'zz-1': [{ id: 'r', dir: 'right', to: 'zz-2' }], 'zz-2': [{ id: 'l', dir: 'left', to: 'zz-1' }] } });
    zoneWorld('zz-map').seen.push('zz-1');
    renderMap();
  });
  m = await mapState(page);
  assert.ok(m.rooms.includes('zz-1') && !m.rooms.includes('zz-2'));
  assert.equal(link(m, 'zz-1', 'zz-2').kind, 'gap');
  assert.ok(m.zones.some(([id]) => id === 'zz-map'));
});

test('未開放的區蓋著霧寫「尚未開放」，開放後霧散', async t => {
  const page = await open(t);
  await walk(page, ['trunk-hall', 'trunk-west']);
  await shutCity(page);
  await openMap(page);
  let m = await mapState(page);
  assert.deepEqual(m.fog.map(f => f.zone), ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05', 'ch1-stack', 'ch1-frames', 'ch1-giant', 'ch1']); /* v85/v87 大廳、地圖室、回信室、v90 第 1 章（含疊石庭、懸門畫廊、石巨人之廳）也是已做好的區：老師表上沒開就一樣蓋霧 */
  assert.ok(m.fog[0].text.includes('尚未開放') && m.fog[0].text.includes('城門'));
  assert.equal(m.zones.find(z => z[0] === 'pro-01')[1], '尚未開放');
  await shot(page, 'desktop-fogzone');
  await openCity(page);
  m = await mapState(page);
  assert.deepEqual(m.fog.map(f => f.zone), ['pro-02', 'pro-03', 'pro-04', 'pro-05', 'ch1-stack', 'ch1-frames', 'ch1-giant', 'ch1']);
  assert.match(m.zones.find(z => z[0] === 'pro-01')[1], /%$/);
});

test('探索里程碑 50／80／100%：各領一次，寫進 castle.rewards 並立刻存檔', async t => {
  const page = await open(t);
  const all = await page.evaluate(() => Object.values(Castle.zones).filter(z => z.chapter === 'pro').flatMap(z => Object.values(z.rooms).filter(r => r.built).map(r => r.id)));
  await walk(page, all.slice(0, Math.ceil(all.length * .3)));
  await openMap(page);
  assert.equal(await page.locator('[data-claim]').count(), 0, '不到 50% 沒得領');
  await walk(page, all.slice(0, Math.ceil(all.length * .5)));
  await openMap(page);
  assert.deepEqual(await page.locator('[data-claim]').evaluateAll(b => b.map(x => x.dataset.claim)), ['50']);
  assert.equal(await page.evaluate(() => gearById('c-scout').owned()), false);
  await page.click('[data-claim="50"]');
  const got = await page.evaluate(() => ({
    rewards: S.castle.rewards, owned: gearById('c-scout').owned(), fresh: S.loot.fresh.includes('c-scout'),
    saved: JSON.parse(sessionStorage.getItem(LIVE_STORE)).castle?.rewards, again: CastleMap.claim(50),
    kept: Castle.validCastleWorld(JSON.parse(JSON.stringify(S.castle))).rewards,
  }));
  assert.deepEqual(got, { rewards: ['pro:50'], owned: true, fresh: true, saved: ['pro:50'], again: false, kept: ['pro:50'] });
  assert.equal(await page.locator('li[data-milestone="50"].is-done').count(), 1);
  assert.equal(await page.locator('[data-claim]').count(), 0);
  await walk(page, all);
  await openMap(page);
  assert.deepEqual(await page.locator('[data-claim]').evaluateAll(b => b.map(x => x.dataset.claim)), ['80', '100']);
  await page.click('[data-claim="80"]');
  await page.click('[data-claim="100"]');
  assert.deepEqual(await page.evaluate(() => [S.castle.rewards, gearById('o12').owned(), gearById('a-atlas').owned()]), [['pro:50', 'pro:80', 'pro:100'], true, true]);
});

test('拖曳、滾輪、按鈕與兩指縮放；回到目前位置；鍵盤可操作，Esc 收起', async t => {
  const page = await open(t);
  await walk(page, ['trunk-east', 'trunk-west', 'court', 'trunk-upper']);
  await enter(page, 'trunk-hall');
  await openMap(page);
  const view = () => page.evaluate(() => ({ x: CastleMap.view.x, y: CastleMap.view.y, z: CastleMap.view.z }));
  /* 目前房間在畫面中央 */
  const offCenter = () => page.evaluate(() => {
    const v = document.getElementById('cmView').getBoundingClientRect(), r = document.querySelector('.cm-room.is-here .cm-floor').getBoundingClientRect();
    return Math.hypot(r.x + r.width / 2 - v.x - v.width / 2, r.y + r.height / 2 - v.y - v.height / 2);
  });
  assert.deepEqual(await outside(page), [], '打開就看得到所有走過的房間與缺口');
  assert.equal(await page.locator('.cm-more:not([hidden])').count(), 0);
  await page.click('#cmHome');
  assert.ok(await offCenter() < 3, '回到目前位置');
  let a = await view();
  await page.click('#cmIn'); let b = await view(); assert.ok(b.z > a.z);
  await page.click('#cmOut'); await page.click('#cmOut'); b = await view(); assert.ok(b.z < a.z);
  const box = await page.locator('#cmView').boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  a = await view();
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 80, cy + 30, { steps: 4 }); await page.mouse.up();
  b = await view();
  assert.ok(Math.abs(b.x - a.x - 80) < 3 && Math.abs(b.y - a.y - 30) < 3, '拖曳');
  await page.mouse.wheel(0, -200); await page.waitForTimeout(100);
  assert.ok((await view()).z > b.z, '滾輪放大');
  a = await view();
  await page.evaluate(([x, y]) => {
    const el = document.getElementById('cmView'), send = (type, id, px) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: px, clientY: y, bubbles: true }));
    send('pointerdown', 11, x - 40); send('pointerdown', 12, x + 40);
    send('pointermove', 11, x - 90); send('pointermove', 12, x + 90);
    send('pointerup', 11, x - 90); send('pointerup', 12, x + 90);
  }, [cx, cy]);
  assert.ok((await view()).z > a.z * 1.3, '兩指拉開放大');
  await page.click('#cmHome');
  assert.ok(await offCenter() < 3, '回到目前位置');
  /* 拖不丟：拖很遠，畫面裡還留著地圖 */
  for (let i = 0; i < 6; i++) { await page.mouse.move(box.x + 20, box.y + 120); await page.mouse.down(); await page.mouse.move(box.x + box.width - 20, box.y + 120, { steps: 2 }); await page.mouse.up(); }
  assert.ok(await page.evaluate(() => {
    const v = document.getElementById('cmView').getBoundingClientRect();
    return [...document.querySelectorAll('.cm-room .cm-floor')].some(r => { const q = r.getBoundingClientRect(); return q.right > v.left && q.left < v.right && q.bottom > v.top && q.top < v.bottom; });
  }));
  /* 點房間只顯示資訊，不會進關 */
  await page.click('#cmHome');
  await page.locator('.cm-room[data-room="trunk-east"]').click();
  assert.match(await page.locator('#cmInfo').textContent(), /東翼樓梯/);
  assert.equal(await page.evaluate(() => battleScene.quest.key), 'trunk-hall');
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => !document.getElementById('view-map').classList.contains('hidden') && phaserGame.scene.isPaused('Explore')), true);

  await page.focus('#cmView');
  a = await view(); await page.keyboard.press('ArrowRight'); assert.ok((await view()).x < a.x);
  a = await view(); await page.keyboard.press('ArrowDown'); assert.ok((await view()).y < a.y);
  a = await view(); await page.keyboard.press('+'); assert.ok((await view()).z > a.z);
  a = await view(); await page.keyboard.press('-'); assert.ok((await view()).z < a.z);
  await page.keyboard.press('0'); assert.ok(await offCenter() < 3);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !phaserGame.scene.isPaused('Explore') && document.getElementById('scr-main').classList.contains('hidden'), null, { timeout: 5000 });
});

test('學生版沒有直達卡片但看得到課堂筆記與冒險證明；老師版保留直達', async t => {
  const page = await open(t);
  await openMap(page);
  assert.equal(await page.locator('#map .room').count(), 0);
  assert.equal(await page.locator('#castleMap').isVisible(), true);
  assert.equal(await page.locator('#proofOpen').isVisible(), true);
  await page.click('#cmNotes');
  assert.equal(await page.locator('#view-tools').isVisible(), true);
  assert.equal(await page.locator('#clues').isVisible(), true);
  /* 點亮過的關可以從大地圖複習教材 */
  await page.evaluate(() => { S.lit.push(ROOMS[0].id); showMap(); });
  assert.equal(await page.locator('.cm-lessons button').count(), 1);
  await page.click('.cm-lessons button');
  assert.equal(await page.locator('#view-room').isVisible(), true);
  /* 畫面上沒有網頁名詞 */
  await openMap(page);
  assert.doesNotMatch(await page.locator('#view-map').innerText(), /HTML|CSS|JavaScript|API|伺服器|前端|後端|資料庫/);
  await page.evaluate(() => { Teacher.enter(); showMap(); });
  assert.ok(await page.locator('#map .room').count() >= 5, '老師版有直達卡片');
  assert.equal(await page.locator('#castleMap').isVisible(), true);
  await shot(page, 'desktop-teacher');
  await page.evaluate(() => { Teacher.leave(); showMap(); });
  assert.equal(await page.locator('#map .room').count(), 0);
});

test('CASTLE.on=false：地圖頁照舊，沒有大地圖、小地圖維持原樣、房間沒有回音門', async t => {
  const page = await open(t, { castleOn: false });
  await openMap(page);
  assert.ok(await page.locator('#map .room').count() >= 5);
  assert.equal(await page.locator('#castleMap').isVisible(), false);
  assert.equal(await page.locator('#cmClose').isVisible(), false);
  assert.equal(await page.evaluate(() => document.body.classList.contains('castle-map')), false);
  await page.evaluate(() => closeTools());
  await enter(page, 'court');
  const r = await page.evaluate(() => ({
    echo: battleScene.quest.things.some(t => t.type === 'echo' && t.use), fog: (battleScene.quest.fogWalls || []).length,
    art: ['z-cm-fog', 'z-cm-echo-off'].some(k => battleScene.textures.exists(k)), mapX: battleScene.quest.mapT.x,
  }));
  assert.deepEqual(r, { echo: false, fog: 0, art: false, mapX: 1056 });
});

test('右上小地圖：只畫目前附近，跟著換房移動', async t => {
  const page = await open(t);
  await enter(page, 'trunk-hall');
  /* 大地圖同一份資料：走另一個繪圖路徑時會記下畫了什麼 */
  const first = await page.evaluate(() => {
    const q = battleScene.quest, g = q.mapG, rects = [], fill = g.fillRect.bind(g);
    g.fillRect = (x, y, w, h) => { rects.push([x, y, w, h]); return fill(x, y, w, h); };
    q.drawMap();
    return { rects, text: q.mapT.text, x: q.mapT.x, y: q.mapT.y };
  });
  assert.ok(first.rects.length > 3);
  assert.ok(first.rects.every(([x, y, w, h]) => x >= 962 && y >= 96 && x + w <= 1150.5 && y + h <= 176.5), '小地圖不可畫出框外');
  assert.equal(first.text, await page.evaluate(() => battleScene.quest.mapTitle));
  await shot(page, 'room-minimap-start');
  await enter(page, 'trunk-east');
  const second = await page.evaluate(() => {
    const q = battleScene.quest, g = q.mapG, rects = [], fill = g.fillRect.bind(g);
    q.miniTween?.remove();
    g.fillRect = (x, y, w, h) => { rects.push([x, y, w, h]); return fill(x, y, w, h); };
    q.drawMap();
    return { rects };
  });
  assert.notDeepEqual(second.rects, first.rects);
  await shot(page, 'room-minimap-east');
});

test('霧牆：未開放的區邊界有流動的霧，靠近按上看原因；開放時散去', async t => {
  const page = await open(t);
  await shutCity(page);
  await enter(page, 'trunk-west');
  const fog = await page.evaluate(() => {
    const q = battleScene.quest, f = q.fogWalls.find(x => !x.vertical);
    return { n: q.fogWalls.length, active: f.active(), visible: f.sprite.visible, kids: f.sprite.list?.length, dir: f.dir, x: f.x, tex: battleScene.textures.exists('z-cm-fog') };
  });
  assert.equal(fog.active, true); assert.equal(fog.visible, true); assert.equal(fog.tex, true); assert.ok(fog.kids >= 2);
  await page.evaluate(x => { const s = battleScene; s.hero.setPosition(x, s.hero.y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; }, fog.x + 70);
  await page.waitForTimeout(500);
  const near = await page.evaluate(() => { const t = battleScene.quest.near(); return t && { type: t.type, mark: t.mark() }; });
  assert.deepEqual(near, { type: 'fog', mark: 'shut' });
  await shot(page, 'room-fogwall');
  await page.evaluate(() => battleScene.quest.near().use());
  assert.match(await page.locator('#tutorialMsg').textContent(), /老師還沒開放/);
  await openCity(page);
  /* 主幹通守衛廳的路：老師開了城門還不夠，內門機房沒解完霧一直在，按了告訴人要從城門那邊打通 */
  assert.equal(await page.evaluate(() => battleScene.quest.fogWalls.find(x => !x.vertical).active()), true, '內門沒解完，霧不能散');
  await page.evaluate(() => battleScene.quest.near().use());
  assert.match(await page.locator('#tutorialMsg').textContent(), /從城門那邊打通/);
  await page.evaluate(() => { zoneWorld('pro-01').solved.push('engine3'); save(true); gatesChanged(); });
  const after = await page.evaluate(() => { const f = battleScene.quest.fogWalls.find(x => !x.vertical); return { active: f.active(), near: battleScene.quest.near()?.type || '' }; });
  assert.deepEqual(after, { active: false, near: '' });
  /* 不是瞬間消失：散到一半時還看得到、越來越淡 */
  await page.waitForFunction(() => { const sp = battleScene.quest.fogWalls.find(x => !x.vertical).sprite; return sp.visible && sp.alpha < .8 && sp.alpha > .1; }, null, { timeout: 8000, polling: 'raf' });
  await shot(page, 'room-fog-opening', 0);
  await page.waitForFunction(() => !battleScene.quest.fogWalls.find(x => !x.vertical).sprite.visible, null, { timeout: 8000 });
});

test('回音門：按上啟用並存檔；兩座以上才能傳送；只列啟用且開放的；出口不會立刻再觸發', async t => {
  const page = await open(t);
  const standAt = async () => {
    await page.evaluate(() => { const s = battleScene, d = ZONES.rooms[s.quest.key].things.find(t => t.type === 'echo'); s.hero.setPosition(d.x, s.hero.y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = d.x; });
    await page.waitForFunction(() => battleScene.quest.near()?.type === 'echo', null, { timeout: 8000 });
  };
  const use = () => page.evaluate(() => battleScene.quest.near().use());
  const cool = () => page.evaluate(() => new Promise(done => battleScene.time.delayedCall(Math.max(0, (battleScene.quest.echoLockUntil || 0) - battleScene.time.now) + 60, done)));

  await enter(page, 'court', 'bridge');
  await standAt();
  assert.equal(await page.evaluate(() => battleScene.quest.near().mark()), 'new');
  await shot(page, 'room-echo-off');
  await use();
  assert.deepEqual(await page.evaluate(() => [S.castle.echoes, JSON.parse(sessionStorage.getItem(LIVE_STORE)).castle.echoes]), [['echo-court'], ['echo-court']]);
  assert.deepEqual(await page.evaluate(() => Castle.validCastleWorld(JSON.parse(JSON.stringify(S.castle))).echoes), ['echo-court'], '讀檔不會被濾掉');
  await page.waitForTimeout(400);
  await shot(page, 'room-echo-on');
  await cool(); await use();
  assert.match(await page.locator('#tutorialMsg').textContent(), /還沒有其他可以傳送/);

  await enter(page, 'trunk-upper');
  await standAt(); await use(); await cool(); await use();
  await page.waitForSelector('#echoPanel:not(.hidden)');
  assert.deepEqual(await page.locator('#echoList button').evaluateAll(b => b.map(x => x.dataset.echo)), ['court']);
  assert.equal(await page.evaluate(() => phaserGame.scene.isPaused('Explore')), true);
  await shot(page, 'room-echo-panel');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#echoPanel').isVisible(), false);
  assert.equal(await page.evaluate(() => phaserGame.scene.isPaused('Explore')), false);

  /* 目的地那一區關著就不列 */
  await shutCity(page);
  assert.equal(await page.evaluate(() => CastleMap.echoList('trunk-upper').length), 0);
  await openCity(page);
  await cool(); await use();
  await page.click('#echoList [data-echo="court"]');
  await inRoom(page, 'court');
  await standAt();
  assert.equal(await page.evaluate(() => (battleScene.quest.echoLockUntil || 0) > battleScene.time.now), true);
  await use();
  assert.equal(await page.locator('#echoPanel').isVisible(), false, '剛出來按上不會又跳出');
  await shot(page, 'room-echo-arrive');
  await cool(); await use();
  await page.waitForSelector('#echoPanel:not(.hidden)');
  assert.deepEqual(await page.locator('#echoList button').evaluateAll(b => b.map(x => x.dataset.echo)), ['trunk-upper']);
});

for (const [name, viewport, touch] of [['desktop', { width: 1280, height: 720 }, false], ['landscape', { width: 844, height: 390 }, true], ['small', { width: 568, height: 320 }, true]]) {
  test(`自動縮放 ${name}：打開看得到走過的地方，太大就置中並標箭頭；看全部一次看完；按鈕一排`, async t => {
    const page = await open(t, { viewport, touch });
    const all = await page.evaluate(() => Object.values(Castle.zones).filter(z => z.chapter === 'pro').flatMap(z => Object.values(z.rooms).filter(r => r.built).map(r => r.id)));
    const state = () => page.evaluate(() => {
      const v = document.getElementById('cmView').getBoundingClientRect(), r = document.querySelector('.cm-room.is-here .cm-floor').getBoundingClientRect();
      const buttons = [...document.querySelectorAll('.cm-ctrl button')].map(b => b.getBoundingClientRect());
      const names = [...document.querySelectorAll('.cm-name')].map(n => parseFloat(getComputedStyle(n).fontSize) * CastleMap.view.z);
      return { z: CastleMap.view.z, off: Math.hypot(r.x + r.width / 2 - v.x - v.width / 2, r.y + r.height / 2 - v.y - v.height / 2), name: Math.min(...names),
        arrows: [...document.querySelectorAll('.cm-more:not([hidden])')].map(a => a.dataset.dir),
        rows: new Set(buttons.map(b => Math.round(b.top))).size, inside: buttons.every(b => b.left >= v.left && b.right <= v.right + 1) };
    });
    await enter(page, 'trunk-hall');
    await walk(page, ['trunk-east', 'trunk-west', 'square', 'court']);
    await openMap(page);
    let st = await state();
    assert.equal(st.rows, 1, '控制鈕一排'); assert.equal(st.inside, true, '控制鈕不出框');
    assert.ok(st.name >= 8.4, '房名不小於下限 ' + st.name);
    if (!st.arrows.length) assert.deepEqual(await outside(page), []); else assert.ok(st.off < 3, '放不下時以目前位置為中心 ' + JSON.stringify(st));
    await shot(page, 'fit-' + name + '-half');
    await walk(page, all);
    await openMap(page);
    st = await state();
    assert.ok(st.z >= .72 - 1e-6 && st.name >= 8.4);
    if (st.arrows.length) assert.ok(st.off < 3, '放不下時以目前位置為中心 ' + JSON.stringify(st)); else assert.deepEqual(await outside(page), []);
    if (name === 'small') assert.ok(st.arrows.length, '小手機整章放不下，要有箭頭');
    await shot(page, 'fit-' + name + '-full');
    await page.click('#cmAll');
    st = await state();
    assert.deepEqual(await outside(page, ', #cmSvg .cm-veil'), [], '看全部');
    assert.deepEqual(st.arrows, []);
    await shot(page, 'fit-' + name + '-all');
    await page.click('#cmHome');
    st = await state();
    assert.ok(st.off < 3 && st.z >= 1, '回到目前位置');
  });
}

test('回音門放大約 1.4 倍、不壓旁邊物件；沒啟用是灰石沒流光；走邊緣換房也算好房寬', async t => {
  const page = await open(t);
  await enter(page, 'bridge');
  await page.evaluate(() => { zoneWorld('pro-01').solved.push('bridge'); const q = battleScene.quest; Zones.edgeGo(q, 'court', 'right', { toX: 120, toY: GROUND_Y }); }); /* v93 換房照開口本身的條件：橋要先放下 */
  await inRoom(page, 'court');
  const look = () => page.evaluate(() => {
    const s = battleScene, q = s.quest, d = ZONES.rooms[q.key].things.find(t => t.type === 'echo');
    const gate = s.children.list.find(o => o.texture?.key?.startsWith('z-cm-echo-') && o.active);
    const others = ZONES.rooms[q.key].things.filter(t => t.type !== 'echo').map(t => Math.max(...[t.x, t.x2, ...(t.slots || [])].filter(Number.isFinite)));
    return { world: s.worldW, room: ZONES.rooms[q.key].width, x: d.x, others: Math.max(0, ...others), h: gate.displayHeight, w: gate.displayWidth, key: gate.texture.key,
      src: gate.texture.getSourceImage().src, flow: s.children.list.filter(o => o.active && o.list?.some(c => c.texture?.key === 'cm-swirl')).length };
  });
  let r = await look();
  assert.equal(r.world, r.room, '鏡頭與地面用的房寬要是加寬後的');
  assert.ok(r.h >= 206 * 1.38 && r.w >= 220);
  assert.ok(r.x - r.w / 2 > r.others + 90 && r.x + r.w / 2 < r.world, '不壓旁邊物件 ' + JSON.stringify(r));
  assert.equal(r.key, 'z-cm-echo-off'); assert.match(r.src, /echo-gate-off2|^blob:|^data:/); assert.equal(r.flow, 0);
  await page.evaluate(() => { Castle.world().echoes.push('echo-court'); });
  await enter(page, 'court', 'bridge');
  r = await look();
  assert.equal(r.key, 'z-cm-echo-on'); assert.equal(r.flow, 1, '啟用後有流光');
  await page.evaluate(() => { const s = battleScene, d = ZONES.rooms.court.things.find(t => t.type === 'echo'); s.hero.setPosition(d.x, s.hero.y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = d.x; });
  await page.waitForTimeout(1200);
  assert.ok(await page.evaluate(() => battleScene.quest.plates.find(p => p.t.text === '回音門').t.alpha > .9), '走到門前看得到名牌，沒有被小地圖蓋掉');
});

test('走進隔壁房、小地圖滑完以後再重畫（老師開區、解開機關）不會當掉', async t => {
  const page = await open(t);
  await enter(page, 'bridge');
  await page.evaluate(() => { zoneWorld('pro-01').solved.push('bridge'); const q = battleScene.quest; Zones.edgeGo(q, 'court', 'right', { toX: 120, toY: GROUND_Y }); }); /* v93 換房照開口本身的條件：橋要先放下 */
  await inRoom(page, 'court');
  await page.waitForTimeout(700); /* 小地圖的平移動畫 260ms，等它播完 */
  await page.evaluate(() => { battleScene.quest.drawMap(); battleScene.quest.drawMap(); });
});

test('三件里程碑裝備各有自己的圖示', async t => {
  const page = await open(t);
  const r = await page.evaluate(async () => {
    const ids = ['c-scout', 'o12', 'a-atlas'], icons = ids.map(id => gearIcon(gearById(id)));
    const loaded = await Promise.all(icons.map(u => new Promise(done => { const i = new Image(); i.onload = () => done(true); i.onerror = () => done(false); i.src = u; })));
    return { icons, loaded, users: icons.map(u => GEAR.filter(g => gearIcon(g) === u).length) };
  });
  assert.deepEqual(r.loaded, [true, true, true]);
  assert.deepEqual(r.users, [1, 1, 1]);
});

/* 三種尺寸 × 剛開始／走一半／有未開放區：重要區塊都在畫面內、彼此不重疊 */
for (const [name, viewport, touch] of [['desktop', { width: 1280, height: 720 }, false], ['landscape', { width: 844, height: 390 }, true], ['portrait', { width: 390, height: 844 }, true]]) {
  test(`版面 ${name}：不出界、不重疊、按得到`, async t => {
    const page = await open(t, { viewport, touch });
    const all = await page.evaluate(() => Object.values(Castle.zones).filter(z => z.chapter === 'pro').flatMap(z => Object.values(z.rooms).filter(r => r.built).map(r => r.id)));
    const check = async label => {
      const bad = await page.evaluate(() => {
        const q = s => document.querySelector(s), box = e => e.getBoundingClientRect(), W = innerWidth, H = innerHeight, out = [];
        const parts = { head: q('#view-map .map-head'), view: q('#cmView'), side: q('#cmSide') };
        for (const [k, e] of Object.entries(parts)) { const b = box(e); if (b.left < -1 || b.top < -1 || b.right > W + 1 || b.bottom > H + 1 || b.width < 100 || b.height < 30) out.push(k + ' 出界 ' + JSON.stringify([b.x, b.y, b.width, b.height])); }
        const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        const pairs = Object.entries(parts);
        for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) if (hit(box(pairs[i][1]), box(pairs[j][1]))) out.push(pairs[i][0] + ' 重疊 ' + pairs[j][0]);
        if (hit(box(q('#cmInfo')), box(q('.cm-ctrl')))) out.push('說明列蓋到按鈕');
        for (const b of document.querySelectorAll('#view-map .map-head button:not([hidden]),.cm-ctrl button,.cm-side button')) {
          const r = box(b); if (!r.width) continue;
          b.scrollIntoView({ block: 'nearest' });
          const c = box(b), top = document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2);
          if (c.width < 36 || c.height < 34 || !(b === top || b.contains(top))) out.push('按不到 ' + b.textContent + ' ' + Math.round(c.width) + 'x' + Math.round(c.height));
          if (b.scrollWidth > b.clientWidth + 2) out.push('字擠出按鈕 ' + b.textContent);
        }
        q('#cmSide').scrollTop = 0;
        if (q('#cmSide').scrollWidth > q('#cmSide').clientWidth + 1) out.push('側欄橫向捲動');
        const rot = document.getElementById('rotateHint');
        if (getComputedStyle(rot).display !== 'none') out.push('被「請橫拿」擋住');
        return out;
      });
      assert.deepEqual(bad, [], label);
    };
    await enter(page, 'trunk-hall');
    await openMap(page);
    await check('剛開始');
    await shot(page, name + '-1-start');
    await walk(page, all.slice(0, Math.ceil(all.length * .55)));
    await openMap(page);
    await check('走一半');
    await shot(page, name + '-2-half');
    await page.click('#cmLegendBtn');
    await shot(page, name + '-3-legend');
    await page.click('#cmLegendBtn');
    await walk(page, ['trunk-east', 'trunk-west', 'trunk-upper', 'rest', 'trial-field', 'square']);
    await shutCity(page);
    await openMap(page);
    await check('有未開放區');
    await shot(page, name + '-4-closed');
    /* 桌機用上排頁籤旁的返回鈕，不重複放一顆；手機地圖蓋滿畫面才放 */
    assert.equal(await page.locator('#cmClose').isVisible(), name !== 'desktop');
    if (name === 'desktop') await page.evaluate(() => closeTools()); else await page.click('#cmClose');
    await page.waitForFunction(() => document.getElementById('scr-main').classList.contains('hidden'));
    if (name === 'portrait') assert.notEqual(await page.evaluate(() => getComputedStyle(document.getElementById('rotateHint')).display), 'none', '回到遊戲後照舊提醒橫拿');
  });
}
