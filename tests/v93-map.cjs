/* v93 工作包 7：大地圖與小地圖真實路線驗證。
   設 SHOTS=資料夾 會同時輸出桌機 1280×720 與手機 844×390 的三種存檔截圖。 */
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
  await page.evaluate(async () => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; FOES.off = true;
    pickJob('builder'); startGame();
    ZONES.on = true; CASTLE.on = true;
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  return page;
}

const openAllGates = page => page.evaluate(() => {
  const cols = ['班級', '城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳', '石骨迴廊', '無名骸骨'];
  const ids = ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05', 'ch1-stack', 'ch1-frames', 'ch1-giant', 'ch1', 'ch1-boss'];
  Gates.partial = null;
  Gates.data = { at: Date.now(), classes: { [S.cls]: ids }, columns: cols };
  gatesChanged();
});
const visitAll = page => page.evaluate(() => {
  const all = Object.values(Castle.zones).flatMap(z => Object.values(z.rooms).filter(r => r.built).map(r => r.id));
  for (const k of all) {
    const seen = zoneWorld(Castle.zoneOf(k)).seen;
    if (!seen.includes(k)) seen.push(k);
  }
  return all.length;
});
const visitList = (page, list) => page.evaluate(keys => {
  for (const k of keys) {
    const seen = zoneWorld(Castle.zoneOf(k)).seen;
    if (!seen.includes(k)) seen.push(k);
  }
}, list);
const shot = async (page, name, settle = 250) => {
  if (!process.env.SHOTS) return;
  fs.mkdirSync(process.env.SHOTS, { recursive: true });
  await page.waitForTimeout(settle);
  await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
};

test('每種通路記號（含 boat、arriveOnly、flight bat/mist、ride、hole、high、guard、rest）都由開口資料自動畫出', async t => {
  const page = await open(t);
  await openAllGates(page);
  await page.evaluate(() => {
    /* 執行期註冊合成測試區，驗證不寫死房名、含未來才會加進正式資料的 pass:"boat" 與 arriveOnly */
    Castle.registerZone('zz-v93', {
      name: '通路測試', chapter: 'pro', gateKey: '', legacyDefaultOpen: true, start: 'zz-a',
      bounds: { x1: 12, x2: 18, y1: 0, y2: 3 },
      rooms: {
        'zz-a': { name: '起點', grid: { x: 12, y: 1, w: 1, h: 1 } },
        'zz-b': { name: '高口', grid: { x: 13, y: 1, w: 1, h: 1 } },
        'zz-c': { name: '缺口頂', grid: { x: 12, y: 0, w: 1, h: 1 } },
        'zz-d': { name: '籠底', grid: { x: 15, y: 2, w: 1, h: 1 } },
        'zz-e': { name: '彼岸', grid: { x: 17, y: 1, w: 1, h: 1 } },
        'zz-f': { name: '蝠洞', grid: { x: 13, y: 0, w: 1, h: 1 }, kind: 'secret' },
        'zz-g': { name: '霧縫', grid: { x: 14, y: 0, w: 1, h: 1 }, kind: 'secret' },
        'zz-h': { name: '高頂', grid: { x: 14, y: 1, w: 1, h: 1 } },
        'zz-i': { name: '單向底', grid: { x: 12, y: 2, w: 1, h: 1 } },
        'zz-j': { name: '捷徑屋', grid: { x: 16, y: 2, w: 1, h: 1 } },
        'zz-k': { name: '歇腳', grid: { x: 16, y: 1, w: 1, h: 1 }, kind: 'rest', restId: 'zz-rest' },
        'zz-l': { name: '守衛', grid: { x: 15, y: 1, w: 1, h: 1 }, kind: 'guard', bossId: 'zz-boss' }
      },
      openings: {
        'zz-a': [
          { id: 'to-b', dir: 'right', to: 'zz-b', at: 'from-a', y: 250 },
          { id: 'to-c', dir: 'up', to: 'zz-c', at: 'from-a', pass: 'hole', x: 300, land: [420, 470] },
          { id: 'to-d', dir: 'down', to: 'zz-d', at: 'from-a', pass: 'ride', x: 400, land: [520, 470] },
          { id: 'to-e', dir: 'right', to: 'zz-e', at: 'from-a', pass: 'boat', x: 500, land: [600, 470] },
          { id: 'to-i', dir: 'down', to: 'zz-i', at: 'from-a', pass: 'hole', x: 600, land: [720, 470], arriveOnly: true }
        ],
        'zz-b': [
          { id: 'from-a', dir: 'left', to: 'zz-a', at: 'to-b', y: 470 },
          { id: 'to-f', dir: 'up', to: 'zz-f', at: 'from-b', pass: 'flight', ability: 'bat', x: 300, y: 230, land: [420, 470] },
          { id: 'to-h', dir: 'right', to: 'zz-h', at: 'from-b', need: 'zz-lock' }
        ],
        'zz-c': [{ id: 'from-a', dir: 'down', to: 'zz-a', at: 'to-c', pass: 'hole', x: 300, land: [420, 470] }],
        'zz-d': [{ id: 'from-a', dir: 'up', to: 'zz-a', at: 'to-d', pass: 'ride', x: 400, land: [520, 470] }],
        'zz-e': [{ id: 'from-a', dir: 'left', to: 'zz-a', at: 'to-e', pass: 'boat', x: 500, land: [600, 470] }],
        'zz-f': [{ id: 'from-b', dir: 'down', to: 'zz-b', at: 'to-f', pass: 'hole', x: 300, land: [420, 470] }],
        'zz-g': [{ id: 'from-h', dir: 'down', to: 'zz-h', at: 'to-g', pass: 'hole', x: 300, land: [420, 470] }],
        'zz-h': [
          { id: 'from-b', dir: 'left', to: 'zz-b', at: 'to-h', need: 'zz-lock' },
          { id: 'to-g', dir: 'up', to: 'zz-g', at: 'from-h', pass: 'flight', ability: 'mist', x: 300, y: 260, land: [420, 470] },
          { id: 'to-l', dir: 'right', to: 'zz-l', at: 'from-h', kind: 'door' },
          { id: 'to-j', dir: 'down', to: 'zz-j', at: 'from-h', needShort: 'zz-s' }
        ],
        'zz-i': [{ id: 'from-a', dir: 'up', to: 'zz-a', at: 'to-i', pass: 'hole', x: 600, land: [720, 470] }],
        'zz-j': [{ id: 'from-h', dir: 'up', to: 'zz-h', at: 'to-j', needShort: 'zz-s' }],
        'zz-k': [{ id: 'from-l', dir: 'left', to: 'zz-l', at: 'to-k', kind: 'door' }],
        'zz-l': [
          { id: 'from-h', dir: 'left', to: 'zz-h', at: 'to-l', kind: 'door' },
          { id: 'to-k', dir: 'right', to: 'zz-k', at: 'from-l', kind: 'door' }
        ]
      }
    });
    const seen = zoneWorld('zz-v93').seen;
    for (const k of ['zz-a', 'zz-b', 'zz-c', 'zz-d', 'zz-e', 'zz-f', 'zz-g', 'zz-h', 'zz-i', 'zz-j', 'zz-k', 'zz-l']) seen.push(k);
    showMap();
  });

  const info = await page.evaluate(() => [...document.querySelectorAll('#cmSvg [data-link^="zz-"]')].map(g => ({
    id: g.dataset.link, kind: g.dataset.kind, pass: g.dataset.pass, state: g.dataset.state,
    oneway: g.dataset.oneway || '', arrive: g.dataset.arriveOnly || '', forms: g.dataset.forms || '',
    dash: g.querySelector('.cm-far, .cm-jamb, .cm-stub')?.getAttribute('stroke-dasharray') || '',
    hasCap: !!g.querySelector('.cm-arrive-cap'), hasMark: !!g.querySelector('.cm-stmark, .cm-glyph')
  })));
  const byId = (a, b) => info.find(x => x.id === [a, b].sort().join('|'));

  assert.equal(byId('zz-a', 'zz-b').pass, 'high');
  assert.equal(byId('zz-a', 'zz-c').pass, 'hole');
  assert.equal(byId('zz-a', 'zz-d').pass, 'ride');
  assert.equal(byId('zz-a', 'zz-d').kind, 'far');
  assert.equal(byId('zz-a', 'zz-e').pass, 'boat');
  assert.equal(byId('zz-a', 'zz-e').kind, 'far');
  assert.equal(byId('zz-b', 'zz-f').pass, 'flight');
  assert.equal(byId('zz-b', 'zz-f').forms, 'bat');
  assert.equal(byId('zz-h', 'zz-g').pass, 'flight');
  assert.equal(byId('zz-h', 'zz-g').forms, 'mist');
  assert.equal(byId('zz-h', 'zz-l').pass, 'guard');
  assert.equal(byId('zz-l', 'zz-k').pass, 'rest');
  assert.equal(byId('zz-a', 'zz-i').arrive, '1');
  assert.equal(byId('zz-a', 'zz-i').hasCap, true);

  /* 五種狀態確認：open / locked / shortcut / form / closed（色弱也靠不同 dash 與記號區分） */
  assert.equal(byId('zz-a', 'zz-c').state, 'open');
  assert.equal(byId('zz-b', 'zz-h').state, 'locked');
  assert.equal(byId('zz-h', 'zz-j').state, 'shortcut');
  assert.equal(byId('zz-b', 'zz-f').state, 'form');
  /* 再驗證第 5 種狀態 closed（老師關區） */
  await page.evaluate(() => {
    Gates.data = { at: Date.now(), classes: { [S.cls]: [] }, columns: ['班級', '城門'] };
    gatesChanged();
    zoneWorld('pro-01').seen.push('court', 'square');
    zoneWorld('trunk').seen.push('trunk-hall', 'trunk-west');
    showMap();
  });
  const closedInfo = await page.evaluate(() => {
    const el = document.querySelector('#cmSvg [data-link="square|trunk-west"]');
    return el && { state: el.dataset.state, dash: el.querySelector('.cm-jamb,.cm-far,.cm-stub')?.getAttribute('stroke-dasharray') || '', mark: !!el.querySelector('.cm-stmark') };
  });
  assert.equal(closedInfo.state, 'closed');
  assert.ok(closedInfo.dash && closedInfo.mark);

  /* 狀態的 dash 樣式必須各不相同（色弱也分得出） */
  const dashes = new Set([
    byId('zz-a', 'zz-c').dash,
    byId('zz-b', 'zz-h').dash,
    byId('zz-h', 'zz-j').dash,
    byId('zz-b', 'zz-f').dash,
    closedInfo.dash
  ]);
  assert.equal(dashes.size, 5, '五種狀態線條樣式都要不同：' + JSON.stringify([...dashes]));
});

test('新遊戲不可洩漏沒去過的房間與遠距走廊', async t => {
  const page = await open(t);
  await openAllGates(page);
  await page.evaluate(() => showMap());
  const st = await page.evaluate(() => ({
    rooms: [...document.querySelectorAll('#cmSvg .cm-room')].map(g => g.dataset.room),
    farCorridors: [...document.querySelectorAll('#cmSvg [data-kind="far"]')].map(g => g.dataset.link),
    stubs: [...document.querySelectorAll('#cmSvg [data-kind="gap"]')].map(g => ({ id: g.dataset.link, pass: g.dataset.pass, state: g.dataset.state })),
    secretShown: [...document.querySelectorAll('#cmSvg [data-pass="flight"]')].length,
    totalDenom: Castle.evalProgress('pro').total,
    allBuilt: Object.values(Castle.zones).flatMap(z => Object.values(z.rooms).filter(r => r.built)).length,
  }));
  assert.deepEqual(st.rooms, ['trunk-hall'], '新遊戲只畫目前房間');
  assert.deepEqual(st.farCorridors, [], '沒去過目的地前不畫遠距走廊');
  assert.equal(st.secretShown, 0, '沒去過前不洩漏飛行密室通道');
  assert.equal(st.allBuilt, 130, '130 房分母不可改變'); /* v94 ＋二十六間跑圖房、城門歇腳間；v96 ＋城牆外壁；v97 ＋信塔、星圖穹頂、輸送塔、書庫天井、石骨豎井 */
  const ride = list => list.some(s => s.id === 'ch1-lift|trunk-hall' && s.pass === 'ride');
  assert.ok(!ride(st.stubs), '還沒走到升降籠那個角落，地圖不先透露');
  const after = await page.evaluate(() => { const w = zoneWorld('trunk'); delete w.trod; showMap();
    return [...document.querySelectorAll('#cmSvg [data-kind="gap"]')].map(g => ({ id: g.dataset.link, pass: g.dataset.pass })); });
  assert.ok(ride(after), '整間走過以後，只畫自家牆邊的升降籠記號');
});

test('全開存檔：遠距走廊不穿過任何房間格子，交會不相通有跨橋記號，文案不含樓梯／按上', async t => {
  const page = await open(t);
  await openAllGates(page);
  const total = await visitAll(page);
  assert.equal(total, 130);
  await page.evaluate(() => showMap());

  const check = await page.evaluate(() => {
    const CW = CastleMap.CW, CH = CastleMap.CH, PAD = 5;
    const rooms = [...document.querySelectorAll('#cmSvg .cm-room')].map(g => {
      const r = g.querySelector('.cm-floor');
      return {
        id: g.dataset.room,
        x1: +r.getAttribute('x'), y1: +r.getAttribute('y'),
        x2: +r.getAttribute('x') + +r.getAttribute('width'),
        y2: +r.getAttribute('y') + +r.getAttribute('height')
      };
    });
    const parseD = d => {
      const pts = [];
      for (const m of d.matchAll(/[ML](-?[\d.]+)\s+(-?[\d.]+)/g)) pts.push([+m[1], +m[2]]);
      return pts;
    };
    const far = [...document.querySelectorAll('#cmSvg [data-kind="far"]')].map(g => {
      const d = g.querySelector('.cm-far').getAttribute('d');
      return { id: g.dataset.link, d, pts: parseD(d), crossings: +g.dataset.crossings || 0, hops: g.querySelectorAll('.cm-cross-hop').length };
    });
    const hits = [], nonOrtho = [];
    for (const f of far) {
      for (let i = 0; i < f.pts.length - 1; i++) {
        const [x1, y1] = f.pts[i], [x2, y2] = f.pts[i + 1];
        const horiz = Math.abs(y1 - y2) < 0.2, vert = Math.abs(x1 - x2) < 0.2;
        if (!horiz && !vert) nonOrtho.push([f.id, i, x1, y1, x2, y2]);
        const sx1 = Math.min(x1, x2), sx2 = Math.max(x1, x2), sy1 = Math.min(y1, y2), sy2 = Math.max(y1, y2);
        for (const r of rooms) {
          /* 允許端點剛碰到自己的房邊，不可穿進任何房間內部（內縮 0.5px 排除邊線接觸） */
          if (sx2 > r.x1 + 0.5 && sx1 < r.x2 - 0.5 && sy2 > r.y1 + 0.5 && sy1 < r.y2 - 0.5) {
            hits.push({ link: f.id, room: r.id, seg: [x1, y1, x2, y2], rect: r });
          }
        }
      }
    }
    const text = document.getElementById('cmLegend').textContent + ' ' + document.getElementById('cmInfo').textContent;
    const totalHops = far.reduce((s, f) => s + f.hops, 0);
    const totalCross = far.reduce((s, f) => s + f.crossings, 0);
    const legendItems = document.querySelectorAll('#cmLegend li').length;
    return { roomCount: rooms.length, farCount: far.length, hits, nonOrtho, totalHops, totalCross, text, legendItems };
  });

  assert.equal(check.roomCount, 130);
  assert.ok(check.farCount >= 1, /* v95 出口方向跟大地圖對齊後，大多數房間直接相鄰，遠距的只剩幾條 */ '遠距走廊要畫出跨距離的路，實際：' + check.farCount);
  assert.deepEqual(check.nonOrtho, [], '走廊應為正交折線');
  assert.deepEqual(check.hits, [], '走廊線不可穿過任何房間格子');
  if (check.totalCross > 0) assert.ok(check.totalHops > 0, '交會不相通要有跨橋記號');
  assert.doesNotMatch(check.text, /按上進門|走樓梯|按上/);
  assert.ok(check.legendItems >= 18);
});

test('小地圖在缺口房看得到上下口，主角靠近時會淡出，且不可畫出框外', async t => {
  const page = await open(t);
  await page.evaluate(() => Zones.enter('trunk-upper', 'from-east'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-upper' && !battleScene.quest.busy, null, { timeout: 30000 });
  const mini = await page.evaluate(() => {
    const q = battleScene.quest, g = q.mapG, rects = [], fill = g.fillRect.bind(g);
    q.miniTween?.remove();
    g.fillRect = (x, y, w, h) => { rects.push([x, y, w, h]); return fill(x, y, w, h); };
    q.drawMap();
    return { rects };
  });
  assert.ok(mini.rects.every(([x, y, w, h]) => x >= 962 && y >= 96 && x + w <= 1150.5 && y + h <= 176.5), '小地圖不可超出框外');
  /* 缺口房下緣應有開口小段（寬度明顯小於房間寬 132） */
  assert.ok(mini.rects.some(([, , w, h]) => w >= 6 && w <= 10 && h >= 2 && h <= 8), '應畫出上下缺口記號');

  /* 主角升到右上小地圖底下時要淡出 */
  await page.evaluate(() => {
    const s = battleScene, cam = s.cameras.main;
    s.hero.setPosition(cam.scrollX + 1040, 150);
    s.hero.setVelocity(0, 0);
    s.syncHeroBody();
    s.quest.fadeMap(500);
  });
  const alpha = await page.evaluate(() => battleScene.quest.mapG.alpha);
  assert.ok(alpha < 0.4, '小地圖底下角色會淡出，實際 alpha=' + alpha);
});

test('效能：開地圖耗時不可比基準慢超過 20%（基準：新遊戲 2.90ms／全開 10.50ms）', async t => {
  const page = await open(t);
  await openAllGates(page);
  const measure = () => page.evaluate(() => {
    const times = [];
    for (let i = 0; i < 12; i++) {
      closeTools();
      const t0 = performance.now();
      showMap();
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    return times[Math.floor(times.length / 2)];
  });
  const newMs = await measure();
  await visitAll(page);
  const allMs = await measure();
  console.log(`v93 openMap median (ms): new=${newMs.toFixed(2)} (limit 3.48), all=${allMs.toFixed(2)} (limit 12.60)`);
  assert.ok(newMs <= 2.90 * 1.2, '新遊戲開地圖變太慢：' + newMs.toFixed(2) + 'ms');
  assert.ok(allMs <= 10.50 * 1.2, '全開開地圖變太慢：' + allMs.toFixed(2) + 'ms');
});

if (process.env.SHOTS) {
  for (const [label, viewport, touch] of [['desktop', { width: 1280, height: 720 }, false], ['mobile', { width: 844, height: 390 }, true]]) {
    test(`截圖 ${label}：新遊戲、序章過半、全開`, async t => {
      const page = await open(t, { viewport, touch });
      await openAllGates(page);
      await page.evaluate(() => showMap());
      await shot(page, `${label}-1-newgame`);

      const half = await page.evaluate(() => Object.values(Castle.zones).filter(z => z.chapter === 'pro').flatMap(z => Object.values(z.rooms).filter(r => r.built).map(r => r.id)).slice(0, 30));
      await visitList(page, half);
      await page.evaluate(() => {
        zoneWorld('pro-01').solved.push('engine3');
        zoneWorld('pro-02').short.push('trunk');
        showMap();
      });
      await shot(page, `${label}-2-half`);

      await visitAll(page);
      await page.evaluate(() => showMap());
      await shot(page, `${label}-3-all`);

      await page.click('#cmLegendBtn');
      await shot(page, `${label}-4-legend`);
    });
  }
}
