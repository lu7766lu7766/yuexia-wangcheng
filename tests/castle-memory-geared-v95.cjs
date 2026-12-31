/* v95 驗收補測：全裝備女法師（貼圖最重）加上金色信鬼，畫廊來回走不可超過手機的 170 MiB；
   從倒影展廳往上進分島，牆面要在；信鬼在場時換房，圖不可被抽走。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'application/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

async function open(t, room, at) {
  const ctl = { slow: null, ms: 0 };
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://127.0.0.1'), f = u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1)), p = path.join(ROOT, f);
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); r.end(); return; }
    const go = () => { r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); };
    if (ctl.slow?.test(f)) setTimeout(go, ctl.ms); else go();
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); t.after(() => srv.close());
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const errors = []; page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => {
    await showSelect(); pickJob('appraiser'); pickGender('女版'); S.tutorialDone = true;
    for (const k of ['wolf', 'mist', 'bat', 'airJump']) grantAbility(k, 'test');
    for (const z of Object.values(Castle.zones)) z.legacyDefaultOpen = true;
    S.teacher = true; startGame();
  });
  await page.waitForFunction(() => battleScene?.sys?.isActive() && battleScene?.quest?.key === 'trunk-hall' && battleScene?.kbReady, null, { timeout: 30000 });
  await page.evaluate(([room, at]) => {
    for (const slot of ['weapon', 'outfit', 'boots', 'charm', 'aura', 'hat']) {
      const g = GEAR.filter(g => g.slot === slot && (!g.job || g.job === S.job)).sort((a, b) => (b.rare || 0) - (a.rare || 0))[0];
      if (g) { if (!S.loot.own.includes(g.id)) S.loot.own.push(g.id); wearGear(g.id, slot); }
    }
    battleScene.applyGear(); Treasure.impRoll = () => false;
    for (const f of ['frames-2', 'frames-3', 'frames-4', 'frames-5', 'frames-ambush', 'frames-gap', 'frames-7']) zoneWorld('ch1-frames').solved.push(f);
    battleScene.quest.old = true; Zones.enter(room, at);
  }, [room, at]);
  await page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && battleScene.kbReady && battleScene.hero.body.blocked.down, room, { timeout: 30000 });
  await page.waitForFunction(() => CastleRun.prefetched.size === 0, null, { timeout: 15000 });
  await page.evaluate(() => {
    battleScene.invulnUntil = 1e15;
    const T = phaserGame.textures;
    window.__mb = () => { let b = 0; for (const k of T.getTextureKeys()) for (const s of T.get(k).source) b += s.width * s.height * 4; return b / 1048576; };
    window.__peak = [0, ''];
    T.on('addtexture', k => { const v = __mb(); if (v > __peak[0]) __peak = [v, String(k)]; });
  });
  const go = to => page.evaluate(to => {
    battleScene.invulnUntil = 1e15; __peak = [0, ''];
    const r = battleScene.quest, op = Castle.openings(r.key).find(o => o.to === to);
    const w = zoneWorld(r.zoneId);
    if (op.need && !w.solved.includes(op.need)) w.solved.push(op.need);
    if (op.needShort && !w.short.includes(op.needShort)) w.short.push(op.needShort);
    if (op.needRoute) r.routeBlock = () => '';
    if (r.ambushOn) { r.ambushOn = false; r.phase = 'explore'; }
    return Zones.edgeGo(r, to, op.dir, op);
  }, to).then(ok => assert.equal(ok, true, to));
  const settle = async to => {
    await page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.busy && !battleScene.passageSlide, to, { timeout: 30000 });
    await page.waitForTimeout(300); await page.waitForFunction(() => CastleRun.prefetched.size === 0, null, { timeout: 15000 });
  };
  const under = async what => {
    const [mb, peak, key] = await page.evaluate(() => [__mb(), ...__peak]);
    if (process.env.MEM_LOG) console.log(what, mb.toFixed(1), peak.toFixed(1), key);
    assert.ok(mb <= 170 && peak <= 170, `${what}：停留 ${mb.toFixed(1)}、載圖當下 ${peak.toFixed(1)} MiB（${key}）`);
  };
  const imp = async () => {
    await page.evaluate(() => { __peak = [0, '']; Treasure.summon(battleScene); });
    await page.waitForFunction(() => battleScene.imp?.active, null, { timeout: 8000 });
  };
  return { page, ctl, go, settle, under, imp };
}

test('全裝備女法師：畫廊來回與金色信鬼都不超過 170 MiB，分島從哪邊進都有牆面', { timeout: 150000 }, async t => {
  const { page, go, settle, under, imp } = await open(t, 'frames-6', 'to-f5');
  for (const to of ['frames-7', 'frames-8', 'frames-r2', 'frames-8', 'frames-7']) {
    await go(to); await settle(to); await under(to);
    if (to === 'frames-8') assert.ok(await page.evaluate(() => battleScene.children.list.some(o => o.texture?.key === 'f-bgmix-8')), '分島的牆面不見了');
  }
  await imp(); await under('frames-7 信鬼出場');
});

test('金色信鬼在場時換房：等圖那段時間牠的圖還在，也不超過 170 MiB', { timeout: 150000 }, async t => {
  const { page, ctl, go, settle, under, imp } = await open(t, 'frames-r1', 'to-frames5');
  for (const to of ['frames-5', 'frames-r1', 'frames-7']) {
    if (to !== 'frames-r1') { await imp(); await under('信鬼出場'); ctl.slow = /bg-gal-|foe-|p93|f-wall/; ctl.ms = 400; }
    await go(to);
    assert.ok(await page.evaluate(() => !battleScene.imp || !!battleScene.imp.frame?.source && battleScene.textures.exists('foe-imp-s')), '信鬼的圖被抽走了');
    await settle(to); ctl.slow = null; await under('帶著信鬼進 ' + to);
  }
});

for (const withImp of [true, false]) test(`倒影展廳的怪都活著${withImp ? '、金色信鬼也在' : ''}，退回斷頭路與走暗道：載圖當下不超過 170 MiB`, { timeout: 150000 }, async t => {
  const { page, go, settle, under, imp } = await open(t, 'frames-6', 'to-f5');
  const fight = async () => { /* 走到第一波的位置，讓那間的怪自己出來 */
    await page.evaluate(() => { battleScene.hero.setPosition(900, 380); battleScene.hero.setVelocity(0, 0); });
    await page.waitForFunction(() => battleScene.mobs.getChildren().some(m => m.active), null, { timeout: 8000 }); await page.waitForTimeout(500);
    if (withImp) { await imp(); await under('信鬼出場'); }
  };
  await go('frames-r2'); await settle('frames-r2'); await fight();
  for (const to of ['frames-6', 'frames-7', 'frames-r1']) { await go(to); await settle(to); await under('進 ' + to); }
  await fight();
  for (const to of ['frames-5', 'frames-4', 'frames-3', 'frames-2']) { await go(to); await settle(to); await under('進 ' + to); }
});
