/* v95 拆掉電梯（docs/設計稿_v95_拆掉電梯.md）：全城只留一組升降籠，其他地方用走的、跳的、掉下去的；
   從任何一間房、什麼都還沒解開，都走得回大廳或渡口，不會被關住。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, job = 'builder', view = { width: 1170, height: 658 }) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: view }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => {
    TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true; await showSelect(); S.tutorialDone = true; S.cls = '112';
    pickJob(job); startGame();
    const all = Object.values(Castle.zones).flatMap(z => [z.id, z.stageId, z.gateKey]).filter(Boolean);
    Gates.data = { at: Date.now(), classes: { 112: all }, columns: ['班級', ...new Set(Object.values(Castle.zones).map(z => z.gateKey).filter(Boolean))] };
    Gates.partial = null; Gates.last = Date.now();
  }, job);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 40000 });
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy && !battleScene.passageSlide && !enteringExplore, key, { timeout: 20000 });
const hold = async (page, key, until, arg) => { await page.keyboard.down(key); try { await page.waitForFunction(until, arg, { polling: 'raf', timeout: 9000 }); } finally { await page.keyboard.up(key); } };

test('全城只有一組升降籠；通路資料沒有錯，也沒有待辦', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const all = Object.values(Castle.zones).flatMap(z => Object.entries(z.openings).flatMap(([k, ops]) => ops.map(o => ({ k, ...o, ready: 0 }))));
    const floor = {}; for (const o of all) if (o.pass === 'hole' && o.dir === 'down' && !o.arriveOnly) (floor[o.k] ||= []).push(o.id);
    return { rides: all.filter(o => o.pass === 'ride').map(o => o.k + '.' + o.id), check: Castle.check(), pending: Castle.pending,
      many: Object.entries(floor).filter(([k, v]) => v.length > (/^(trunk-hall|court|ch1-fork)$/.test(k) ? 3 : 2)),
      cages: Object.keys(ZONES.rooms).filter(k => k !== 'trunk-hall' && k !== 'ch1-lift' && /升降籠|籠子|搭籠/.test(JSON.stringify(ZONES.rooms[k], (_, v) => typeof v === 'function' ? String(v) : v) + JSON.stringify(Castle.openings(k)))) };
  });
  assert.deepEqual(r.rides.sort(), ['ch1-lift.up', 'trunk-hall.to-lift']);
  assert.deepEqual(r.check, []); assert.deepEqual(r.pending, []);
  assert.deepEqual(r.many, [], '同一間地板的缺口太多');
  assert.deepEqual(r.cages, [], '文字還在講升降籠的房間');
});

test('不會被關住：走得進哪一間房，用同樣的進度就走得回大廳或渡口', { timeout: 300000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const home = ['trunk-hall', 'cloud-pier'], rooms = Object.keys(ZONES.rooms).filter(k => Castle.roomDef(k)?.built);
    /* 房裡隨手拉得到的地板蓋開關：房間走得到、前置機關解了就拉得開 */
    const winches = rooms.flatMap(k => (ZONES.rooms[k].things || []).filter(d => d.type === 'run-winch').map(d => ({ zone: Castle.zoneOf(k), ...d })));
    /* 一份進度：各區解開的機關與打通的捷徑、點亮的區、拿到的能力 */
    const all = [];
    const zones = Object.values(Castle.zones).map(z => z.id);
    for (const z of zones) {
      const ops = Object.values(Castle.zone(z).openings).flat();
      for (const f of new Set([...(Castle.zone(z).solved || []), ...ops.map(o => o.need), ...winches.filter(w => w.zone === z).map(w => w.after)].filter(Boolean))) all.push(['solved', z, f]);
      for (const f of new Set([...(Castle.zone(z).shorts || []), ...ops.map(o => o.needShort)].filter(Boolean))) all.push(['short', z, f]);
      all.push(['lit', z, Castle.zone(z).stageId || z]);
    }
    for (const a of ['airJump', 'wolf', 'bat', 'mist']) all.push(['ability', '', a]);
    const lit = S.lit.slice(), relics = { ...S.relics };
    const apply = state => {
      for (const z of zones) { const w = zoneWorld(z); w.solved.splice(0); w.short.splice(0); }
      S.lit.splice(0); for (const a of Object.keys(S.relics)) S.relics[a] = false;
      for (const [kind, z, f] of state) {
        if (kind === 'lit') S.lit.push(f); else if (kind === 'ability') S.relics[f] = true; else zoneWorld(z)[kind].push(f);
      }
      replyHatch.clear(); for (const w of winches) if (!w.after || zoneWorld(w.zone).solved.includes(w.after)) replyHatch.add(w.hatch);
    };
    /* 去程可以用型態通道（變身的密室），回程不可以靠它 */
    const path = (from, goals, forms) => {
      const seen = new Set([from]), list = [from];
      while (list.length) {
        const k = list.shift(); if (goals.includes(k)) return true;
        for (const o of Passage.openings(k)) if (o.to && !seen.has(o.to)) {
          const use = forms && Passage.forms(o).some(f => S.relics[Object.keys(PASSAGE.forms).find(a => PASSAGE.forms[a] === f)]) ? { ...o, ability: undefined } : o;
          if (!Passage.blocker(k, use, null)) { seen.add(o.to); list.push(o.to); }
        }
      }
      return false;
    };
    const reach = k => home.some(h => path(h, [k], true));
    /* 什麼都沒解開就回得來的房不用再往下查（進度越多、路只會越多）；其餘的房，逐項拿掉「走進去用不到的進度」再驗回程 */
    apply([]);
    const rest = rooms.filter(k => !path(k, home, false)), stuck = [], unreachable = [];
    const orders = [all, [...all].reverse(), [...all].sort((a, b) => a[2].localeCompare(b[2])), [...all].sort((a, b) => b[2].localeCompare(a[2]))];
    for (const start of rest) {
      apply(all); if (!reach(start)) { unreachable.push(start); continue; }
      for (const order of orders) {
        let state = all.slice();
        for (const item of order) {
          const less = state.filter(x => x !== item); apply(less);
          if (reach(start)) state = less;
        }
        apply(state);
        if (!path(start, home, false)) { stuck.push(start + '（進度：' + state.map(x => x[2]).join(',') + '）'); break; }
      }
    }
    apply([]); S.lit.push(...lit); Object.assign(S.relics, relics);
    return { stuck, unreachable, checked: rest.length, rooms: rooms.length };
  });
  console.log(`共 ${r.rooms} 房，其中 ${r.checked} 房要靠解開機關才走得回，逐房驗過`);
  assert.deepEqual(r.unreachable, [], '全部解開還是走不進去');
  assert.deepEqual(r.stuck, []);
});

for (const job of ['builder', 'mechanic', 'appraiser'])
  test(`${job}：大廳走一走就掉進歇腳間，喝泉水、換職業都不換場景，再踩石台跳回大廳`, { timeout: 90000 }, async t => {
    const page = await open(t, job, job === 'appraiser' ? { width: 844, height: 390 } : undefined);
    await page.evaluate(() => { Zones.enter('trunk-hall', ''); });
    await inRoom(page, 'trunk-hall');
    const id = await page.evaluate(() => { battleScene.quest.place(1060); /* 歇腳間缺口在 x1180，左邊那個 x500 是信使大廳 */ battleScene.hp = 20; battleScene.mark95 = 1; return 1; });
    assert.equal(id, 1);
    await hold(page, 'ArrowRight', () => battleScene.quest?.key === 'rest');
    await inRoom(page, 'rest');
    assert.equal(await page.evaluate(() => battleScene.mark95), 1, '走進歇腳間是同一個場景，沒有黑畫面重載');
    await hold(page, 'ArrowRight', () => battleScene.hero.x > 500 && battleScene.hero.body.blocked.down);
    await page.evaluate(() => battleScene.hero.setVelocityX(0));
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => QuestUi.mode === 'card' && battleScene.hp === battleScene.maxhp, null, { timeout: 12000 });
    const s = await page.evaluate(() => ({ can: canSwapJob(), rest: Castle.world().rest, save: Castle.world().savepoint, at: Castle.world().room, home: Castle.home().zone }));
    assert.deepEqual(s, { can: true, rest: { zone: 'trunk', room: 'rest', id: 'rest-hall' }, save: { kind: 'spring', zone: 'trunk', room: 'rest' }, at: 'rest', home: 'rest' });
    await page.evaluate(() => { QuestUi.lock = 0; }); /* 剛跳出來的防連點 */
    await page.evaluate(() => [...document.querySelectorAll('#questUi button')].find(b => /繼續冒險/.test(b.textContent)).click());
    await page.waitForFunction(() => !QuestUi.open);
    /* 三階石台跳回去：真的按鍵 */
    for (const [x, top] of [[300, 360], [170, 250], [285, 140]]) {
      await page.evaluate(() => battleScene.hero.body.blocked.down);
      for (let n = 0; n < 4; n++) {
        const dir = await page.evaluate(x => Math.sign(x - battleScene.hero.x), x);
        const key = dir > 0 ? 'ArrowRight' : 'ArrowLeft';
        const near = top === 360 ? 150 : 95;
        await page.keyboard.down(key);
        await page.waitForFunction(([x, near]) => Math.abs(battleScene.hero.x - x) < near, [x, near], { polling: 'raf', timeout: 6000 }).catch(() => {});
        await page.keyboard.down('Space');
        await page.waitForFunction(([x, dir]) => (battleScene.hero.x - x) * dir > -12, [x, dir], { polling: 'raf', timeout: 4000 }).catch(() => {});
        await page.keyboard.up(key); await page.keyboard.up('Space');
        await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { timeout: 4000 });
        if (await page.evaluate(top => Math.abs(battleScene.hero.body.bottom - top) < 6, top)) break;
      }
      assert.ok(await page.evaluate(top => Math.abs(battleScene.hero.body.bottom - top) < 6, top), '踩上 y=' + top + ' 那一階');
    }
    await page.keyboard.down('Space');
    await page.waitForFunction(() => battleScene.quest?.key === 'trunk-hall', null, { timeout: 6000 });
    await page.keyboard.up('Space');
    await inRoom(page, 'trunk-hall');
  });

test('倒下回月光泉、舊存檔停在拿掉的門或籠子上，都回得到安全的地方', { timeout: 90000 }, async t => {
  const page = await open(t);
  for (const key of ['rest', 'court-rest', 'ch1-rest']) {
    await page.evaluate(key => {
      const z = Castle.zoneOf(key); Castle.world().rest = { zone: z, room: key, id: Castle.roomDef(key).restId }; SaveLamp.spring();
      SaveLamp.respawn(battleScene, SaveLamp.spot());
    }, key);
    await inRoom(page, key);
    assert.ok(await page.evaluate(() => battleScene.hp === battleScene.maxhp && Math.abs(battleScene.hero.x - 475) < 40), key + ' 站在泉水旁、血是滿的');
  }
  for (const [room, at] of [['trunk-hall', 'to-trial'], ['trunk-hall', 'short-hall'], ['trunk-east', 'short-map'], ['trunk-east', 'to-ch1'], ['trunk-west', 'short-sort'], ['trunk-upper', 'short-reply'],
    ['ch1-lift', 'from-east'], ['ch1-fork', 'short-stack'], ['ch1-fork', 'short-giant'], ['ch1-fork', 'short-frames']]) {
    await page.evaluate(([room, at]) => Zones.enter(room, at), [room, at]);
    await inRoom(page, room);
    const p = await page.evaluate(() => ({ y: battleScene.hero.body.bottom, cut: !!Passage.inCut(battleScene.quest, battleScene.hero.x) }));
    assert.ok(!p.cut && p.y <= 471, `${room} ${at} 落在 ${JSON.stringify(p)}`);
  }
});
