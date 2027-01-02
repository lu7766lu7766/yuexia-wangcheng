/* v82 載入瘦身：真實 service worker 下首次到長廊 ≤5.3MB、延後的圖用到時都在、閒置只預抓一關、下載全部後可離線、清單完整 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');
const zlib = require('node:zlib');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
console.log('受測目錄', ROOT);
/* v87：上限由 6MB 降到 5.2MB。舊長廊的石牆與亮門、沒遇到的小怪改成用到才抓，三職都在 5MB 以下；降上限是防止再長回去 */
/* v98.5：光影的遠近兩層讓開局多約 70KB（圖已重壓過），上限放到 5.3MB */
const LIMIT = 5.3e6;
/* 大地圖上第一次進遊戲用不到的圖 */
const LATE = /corridor-|door-(lit|boss)\.webp|foe-(gargoyle|imp|grimoire)-s/;
const MIME = { '.svg': 'image/svg+xml', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.html': 'text/html', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };

/* 照 GitHub Pages 的樣子送：文字檔壓縮、快取 10 分鐘、帶 ETag。log 記實際送出的位元組 */
async function serve(t, { root = () => ROOT, transform = (_f, b) => b, missing = () => false, delay = () => 0 } = {}) {
  const log = [];
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), file = u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1)), full = path.join(root(), file);
    if (missing(file) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
    let body = transform(file, fs.readFileSync(full));
    const head = { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=600', ETag: '"' + require('node:crypto').createHash('sha1').update(body).digest('hex') + '"' };
    if (req.headers['if-none-match'] === head.ETag) { log.push([file, 0]); res.writeHead(304, head); res.end(); return; }
    if (/\.(js|css|html|webmanifest)$/.test(file)) { body = zlib.gzipSync(body); head['Content-Encoding'] = 'gzip'; }
    head['Content-Length'] = body.length; log.push([file, body.length]);
    const send = () => { res.writeHead(200, head); res.end(body); }, wait = delay(file, body.length);
    if (wait < 0) return; /* 連線卡住：一直不回應 */
    if (wait) setTimeout(send, wait); else send();
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { base: 'http://127.0.0.1:' + server.address().port + '/', log, bytes: () => log.reduce((n, e) => n + e[1], 0), asked: from => log.slice(from).map(e => e[0]) };
}
async function open(t, base, { w = 844, h = 390 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yx-load-'));
  const ctx = await chromium.launchPersistentContext(dir, { channel: 'chrome', viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
  t.after(async () => { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const page = ctx.pages()[0], errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(base); await page.waitForFunction(() => preloadState.done);
  return page;
}
/* v84 大地圖開著沒有信使長廊：新手開局落在雲渡口、其他落在主幹底層大廳；關著才是長廊 */
const ready = (page, mode = 'explore') => page.waitForFunction(m => battleScene?.sys.isActive() && (m === 'explore' && typeof CASTLE !== 'undefined' && CASTLE.on ? ['trunk-hall', 'cloud-pier'].includes(battleScene.quest?.key) : battleScene.mode === m) && battleScene.hero?.body.blocked.down && !enteringExplore, mode, { timeout: 60000 });
const controlled = page => page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', null, { timeout: 60000 });
async function start(page, job = 'builder', gender = '女版', sealed = null) {
  await page.tap('#btnNew'); await page.waitForSelector('#scr-select:not(.hidden)');
  await page.evaluate(([j, g, sealed]) => { pickJob(j); pickGender(g); if (sealed && abilityOwned(sealed)) returnAbility(sealed); startGame(); }, [job, gender, sealed]);
  await ready(page);
}
const cached = page => page.evaluate(async () => {
  const out = [];
  for (const key of await caches.keys()) for (const req of await (await caches.open(key)).keys()) out.push(new URL(req.url).pathname.slice(1));
  return out;
});
const lists = (sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8')) => Object.fromEntries(['PRECACHE', 'OFFLINE_ASSETS'].map(name =>
  [name, [...sw.match(new RegExp('const ' + name + ' = \\[([\\s\\S]*?)\\n\\];'))[1].matchAll(/"([^"]+)"/g)].map(m => m[1].split('?')[0])]));

test('v82 清單：檔案都在、不重複，首頁引用的都在必載清單，遊戲會用到的圖音都列了', { timeout: 60000 }, async t => {
  const { PRECACHE, OFFLINE_ASSETS } = lists(), all = [...PRECACHE, ...OFFLINE_ASSETS];
  assert.deepEqual(all.filter(f => !fs.existsSync(path.join(ROOT, f))), []);
  assert.deepEqual(all.filter((f, i) => all.indexOf(f) !== i), []);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const linked = [...html.matchAll(/(?:src|href)="([^"#?:]+\.(?:js|css|png|webp|svg|webmanifest))(?:\?v=[\d.]+)?"/g)].map(m => m[1]);
  assert.ok(linked.length > 10);
  assert.deepEqual(linked.filter(f => !PRECACHE.includes(f)), []);
  const srv = await serve(t), page = await open(t, srv.base);
  const used = await page.evaluate(() => {
    const out = [...CRITICAL_ASSETS, ...Object.values(FORM_ASSETS).map(f => HeroPack.file(f)), ...Object.values(CHARGE_ASSETS), ...Object.values(GUARD_ASSETS), ...Object.values(HAMMER_ASSETS).map(h => h.file)];
    for (const g of GEAR) { out.push(gearIcon(g)); if (g.slot === 'weapon') for (const s of ['hero-' + g.job + '-m', 'hero-' + g.job + '-f']) out.push(weaponFile(g.id, s)); }
    for (const k of Object.keys(FOE_ART)) out.push(...[foeFile(k, false), foeFile(k, true)].filter(Boolean));
    out.push(...Object.values(FOE_BACKUP).map(([, file]) => file));
    out.push(MASON_HEAD_ART[1]);
    for (const id of [...Object.keys(QUEST_ROOMS), 'rest']) out.push(...Object.values(questTexMap(id)));
    /* 出題卡片上的圖、最終 Boss 的祭壇與盾紋 */
    out.push(...(JSON.stringify(QUEST_ROOMS).match(/assets\/[\w\/.-]+\.(?:svg|webp|png)/g) || []));
    out.push(...Object.values(BOSS_HD82_ART).filter(v => typeof v === 'string'));
    /* 場景包：長廊石碑、晚一步抓的門與裝飾、開場插畫 */
    hallLoad((key, file) => out.push(file));
    out.push(...HALL_LATE.map(k => HD82 + k + '.webp'), ...[1, 2, 3].map(i => HD82 + 'intro-' + i + '.webp'), ...STORY_ART.map(storyArt)); /* 圖卡：舊的三張插畫＋已經放進來的主線新圖 */
    for (const n of BOSS_ART.names) out.push('assets/hd50/boss-messenger-' + n + '.webp');
    out.push(...NamelessBoss.textures().map(([, file]) => file));
    for (const n of Object.keys(SFX_FILES)) for (let i = 1; i <= SFX_FILES[n].n; i++) out.push(sfxPath(n, i));
    for (const n of Object.keys(MUSIC_TRACKS)) out.push(musicPath(n));
    return [...new Set(out)];
  });
  assert.deepEqual(used.filter(f => !all.includes(f)), []);
});

for (const [job, gender] of [['builder', '女版'], ['mechanic', '男版'], ['appraiser', '男版']]) {
  test(`v82 首次載入到可操作長廊 ≤5.3MB（${job} ${gender}），含背景快取；之後離線照常進得去`, { timeout: 180000 }, async t => {
    const srv = await serve(t), page = await open(t, srv.base);
    await start(page, job, gender); await controlled(page);
    /* 其餘音效在場面出來後才於背景補，不擋進場，另計；進場前那一批（按鈕、門、揮擊）照算 */
    const early = await page.evaluate(() => ['ui-click', 'door', ...sfxCues('attack', { job: S.job }).map(c => c[0])]);
    const bytes = srv.log.reduce((n, [f, b]) => n + (/assets\/sfx/.test(f) && !early.some(k => f.includes('/' + k + '-')) ? 0 : b), 0);
    console.log(job, gender, '首次載入', (bytes / 1e6).toFixed(2), 'MB,', srv.log.length, '次請求');
    assert.ok(bytes <= LIMIT, (bytes / 1e6).toFixed(2) + ' MB');
    assert.deepEqual(srv.asked(0).filter(f => /boss-messenger|hd12\/enemy|bgm77|bgm96|assets\/(hd90|bgm90|sfx90)\//.test(f) || LATE.test(f)), [], '用不到的先不抓');
    assert.equal(await page.evaluate(() => battleScene.missing.join()), '');
    /* 第一次開就用過的東西要進得了快取 */
    await page.waitForFunction(async () => !!(await caches.match(heroSheetKey && HERO_STAND_DIR(heroSheetKey()) + heroSheetKey() + '-idle.webp')), null, { timeout: 30000 });
    await page.context().setOffline(true);
    await page.reload(); await page.waitForFunction(() => preloadState.done); await ready(page);
    assert.equal(await page.evaluate(() => battleScene.missing.join()), '');
  });
}

test('v82 停下來只預抓下一關；配樂進長廊後才抓；延後的圖用到時都在', { timeout: 240000 }, async t => {
  const srv = await serve(t), page = await open(t, srv.base);
  await start(page, 'builder', '女版', 'bat'); await controlled(page);
  const texturesOf = id => page.evaluate(id => [...Object.values(questTexMap(id)), FOE_DIR + FOE_ART[questRoomData(id).boss.pose].file], id);
  /* 城門解謎版：下一關是城門時，要抓的是吊橋那一區與守衛，不是舊城門房間的圖 */
  const first = await page.evaluate(() => [...Zones.textures(ZONES.start).map(e => e[1]), FOE_DIR + FOE_ART[questRoomData('pro-01').boss.pose].file]), others = (await Promise.all(['pro-02', 'pro-03', 'pro-04', 'pro-05'].map(texturesOf))).flat().filter(f => !first.includes(f));
  await page.waitForTimeout(3000);
  const here = await page.evaluate(() => CASTLE.on ? Zones.textures(battleScene.quest.key).map(e => e[1]) : []); /* v84 練習在雲渡口上：這間房自己畫得到的圖（例如霧牆）不算預抓下一關 */
  assert.deepEqual(srv.asked(0).filter(f => first.includes(f) && !here.includes(f)), [], '練習中不預抓');
  const mark = srv.log.length;
  await page.evaluate(() => battleScene.finishPractice(true));
  await page.waitForFunction(() => Music.playing === 'explore', null, { timeout: 30000 });
  /* 配樂練習中就放了，上面那句不代表開始預抓：預抓走遊戲時鐘，機器忙的時候會晚很多。等下一關的圖真的要齊（最多 60 秒），之後照舊再看 3 秒有沒有多抓 */
  for (const until = Date.now() + 60000; Date.now() < until && first.some(f => !here.includes(f) && !srv.asked(mark).includes(f));) await page.waitForTimeout(100);
  await page.waitForTimeout(3000);
  const got = srv.asked(mark);
  assert.deepEqual(first.filter(f => !got.includes(f) && !here.includes(f)), []); /* 這間房已經畫過的圖不會再抓一次 */
  assert.deepEqual(got.filter(f => others.includes(f)), [], '其他關不抓');
  assert.deepEqual(got.filter(f => /hd72\/(clock|dovecote|brazier)/.test(f)), [], '舊城門房間的圖不抓');
  /* 裝備小圖閒置時一次收好：裝備頁、結算、掉寶離線也不缺圖 */
  const icons = await page.evaluate(() => GEAR.map(gearIcon)), have = new Set(await cached(page));
  assert.deepEqual(icons.filter(f => !have.has(f)), []);

  /* 換裝：沒穿過的武器現抓，抓到之前不會變空手 */
  const lazy = await page.evaluate(async () => {
    S.loot.own.push('w-builder-5'); showMain(); renderEquip();
    const key = weaponTexture('w-builder-5', battleScene.cfg.sheet), had = battleScene.textures.exists(key);
    await pickGear('w-builder-5'); const now = [battleScene.textures.exists(key), wornId('weapon'), battleScene.weaponKey];
    enterExplore(false); return { had, now, key };
  });
  assert.equal(lazy.had, false); assert.deepEqual(lazy.now, [true, 'w-builder-5', lazy.key]);
  await ready(page);
  /* 掉寶：圖示現抓 */
  assert.equal(await page.evaluate(async () => {
    const g = gearById('a-crown'); battleScene.spawnDrop({ g, scraps: 0 }, battleScene.hero.x + 200, 300);
    const d = battleScene.drops.at(-1);
    for (let i = 0; i < 100 && d.img.texture.key !== 'i-a-crown'; i++) await new Promise(r => setTimeout(r, 100));
    return d.img.texture.key;
  }), 'i-a-crown');
  /* 變身：尚未取得的形態沒先載；補發後按下去，抓完就變 */
  const form = await page.evaluate(async () => {
    const had = !!battleScene.formAnims.bat; grantAbility('bat', 'test'); battleScene.mana = 100; battleScene.transform('蝙蝠');
    for (let i = 0; i < 100 && battleScene.form !== '蝙蝠'; i++) await new Promise(r => setTimeout(r, 100));
    return [had, battleScene.form, battleScene.formAnims.bat];
  });
  assert.equal(form[0], false); assert.equal(form[1], '蝙蝠'); assert.match(form[2], /23$/);
  /* 進關與最終 Boss：圖都在 */
  /* v85 信使大廳：大門走進第 1 房，守衛在大廳深處的守衛房；兩邊的圖都要在 */
  const room = key => page.waitForFunction(k => battleScene?.sys.isActive() && battleScene.quest?.key === k && battleScene.hero?.body.blocked.down, key, { timeout: 40000 });
  const gone = key => page.evaluate(k => [battleScene.missing.join(), Zones.textures(k).map(e => e[0]).filter(t => !battleScene.textures.exists(t))], key);
  await page.evaluate(() => startQuest('pro-02')); await room('hall-1'); await page.waitForTimeout(900);
  assert.deepEqual(await gone('hall-1'), ['', []]);
  await page.evaluate(() => { zoneWorld('pro-02').solved.push('hall-8'); Zones.enter('hall-9', 'back'); }); await room('hall-9'); await page.waitForTimeout(900);
  assert.deepEqual(await gone('hall-9'), ['', []]);
  assert.equal(await page.evaluate(() => battleScene.boss.texture.key), 'foe-imp');
  await page.evaluate(() => { S.lit = ROOMS.map(r => r.id); startBossBattle(); }); await ready(page, 'boss');
  assert.deepEqual(await page.evaluate(() => [battleScene.missing.join(), BOSS_ART.names.filter(n => !battleScene.textures.exists('boss-' + n + '-v50')),
    ['boss-shield-rune', 'boss-seal-altar', 'boss-seal-gem', 'boss-ledge-stone'].filter(k => !battleScene.textures.exists(k))]), ['', [], []]);
});

/* v87：延後抓的圖，網路慢也不能缺。圖片一律晚 1.2 秒，大的再照 120KB/s 算，比背景等待上限（5 秒）更慢的也有 */
const slow = (file, bytes) => /assets\/.*\.(webp|png|svg)$/.test(file) ? 1200 + bytes / 120 : 0;
const artOf = page => page.evaluate(() => {
  const s = battleScene;
  return { missing: s.missing.join(), mobs: s.mobs.getChildren().map(m => [m.getData('pre'), m.texture.key, m.texture.key === '__MISSING' || m.frame.name === '__BASE']) };
});
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.sys.isActive() && battleScene.quest?.key === k && !battleScene.quest.busy && battleScene.hero?.body.blocked.down, key, { timeout: 90000 }).catch(async e => { /* 逾時要看得出卡在哪：在哪間、是不是回了主選單、分頁裡的旗標 */
  const at = await page.evaluate(() => { const s = battleScene, h = s?.hero, q = s?.quest; return { active: s?.sys.isActive(), key: q?.key, busy: q?.busy, x: h?.x, y: h?.y, down: h?.body?.blocked.down, flags: { ...sessionStorage, 'wangcheng-live': undefined }, text: document.body.innerText.slice(0, 200) }; });
  e.message += ' 要到 ' + key + '，當下 ' + JSON.stringify(at); throw e;
});
const walk = (page, to) => page.evaluate(to => {
  battleScene.invulnUntil = 1e12;
  const q = battleScene.quest, op = Castle.openings(q.key).find(o => o.to === to);
  Zones.edgeGo(q, to, op.dir, { at: op.at, toX: op.toX, toY: op.toY });
}, to);
const withArt = (art, kinds) => {
  assert.equal(art.missing, '');
  assert.deepEqual([...new Set(art.mobs.map(m => m[1]))].sort(), kinds.map(k => 'foe-' + k + '-s').sort(), JSON.stringify(art.mobs));
  assert.ok(art.mobs.every(m => !m[2]), JSON.stringify(art.mobs));
};

test('v87 慢速網路：鑑定師一進場就放大絕，星陣、巨星、爆光都在', { timeout: 240000 }, async t => {
  const srv = await serve(t, { delay: slow }), page = await open(t, srv.base);
  await start(page, 'appraiser', '男版');
  const r = await page.evaluate(async () => {
    const s = battleScene; s.mana = 100; s.magicReadyAt = 0; s.startMagic(1);
    const seen = new Set();
    for (let i = 0; i < 60 && s.starShow; i++) { [s.starShow.disc, ...s.starShow.all].forEach(o => o?.texture && seen.add(o.texture.key)); await new Promise(r => setTimeout(r, 50)); }
    return { missing: s.missing.join(), cast: seen.size > 0, art: ['fx-star-sigil', 'fx-star-comet', 'fx-star-burst', 'fx-magic-hit'].filter(k => !s.textures.exists(k)), stars: [...seen].filter(k => k.startsWith('fx-star-')).sort() };
  });
  assert.deepEqual([r.missing, r.cast, r.art], ['', true, []], JSON.stringify(r));
  assert.ok(r.stars.includes('fx-star-sigil'), JSON.stringify(r));
});

test('v87 慢速網路：馬上換房遇到每一種小怪都有自己的身體；載圖中按暫停不會卡住', { timeout: 420000 }, async t => {
  const srv = await serve(t, { delay: slow }), page = await open(t, srv.base);
  await start(page, 'builder', '女版');
  withArt(await artOf(page), ['skeleton']); /* 雲渡口陪練 */
  await page.evaluate(() => { battleScene.finishPractice(true); Zones.enter('trunk-hall', 'to-pier'); });
  await inRoom(page, 'trunk-hall');
  withArt(await artOf(page), ['skeleton']);
  assert.deepEqual(srv.asked(0).filter(f => /foe-(gargoyle|imp|grimoire)-s/.test(f)), [], '大廳只有骷髏兵，別種的圖先不抓');
  /* 一進大廳就往東走：東翼背景和信件小鬼還沒抓到，簾幕等到齊才換房 */
  const mark = srv.log.length;
  await walk(page, 'trunk-east');
  await page.waitForTimeout(300);
  await page.evaluate(() => pauseExplore());
  await page.waitForTimeout(4000);
  await page.evaluate(() => resumeExplore());
  await inRoom(page, 'trunk-east');
  assert.ok(srv.asked(mark).includes('assets/hd81/foe-imp-s.webp'), '走過去前才抓');
  withArt(await artOf(page), ['skeleton', 'imp']);
  await walk(page, 'trunk-upper'); await inRoom(page, 'trunk-upper'); withArt(await artOf(page), ['grimoire', 'skeleton']);
  await walk(page, 'trunk-west'); await inRoom(page, 'trunk-west');
  withArt(await artOf(page), ['gargoyle', 'skeleton']);
  /* 讀檔直接落在有怪的房間（整頁重開、清掉已抓的貼圖），和從那裡進最終 Boss */
  await page.evaluate(() => { save(true); flushAuto(); });
  await page.reload(); await page.waitForFunction(() => preloadState.done); await inRoom(page, 'trunk-west');
  withArt(await artOf(page), ['gargoyle', 'skeleton']);
  await page.evaluate(() => { S.lit = ROOMS.map(r => r.id); startBossBattle(); }); await ready(page, 'boss');
  assert.deepEqual(await page.evaluate(() => [battleScene.missing.join(), ['raw-bg-far-seamless', 'raw-bg-mid-seamless', 'raw-bg-fore-seamless'].filter(k => !battleScene.textures.exists(k)), battleScene.bgFar.displayTexture?.key]), ['', [], 'raw-bg-far-seamless']); /* Boss 戰場看得到長廊石牆：要是真圖 */
});

test('v87 小怪圖抓不到：重試一次後用替代圖，照樣換得了房', { timeout: 240000 }, async t => {
  const srv = await serve(t, { missing: f => f === 'assets/hd81/foe-gargoyle-s.webp' }), page = await open(t, srv.base);
  await start(page, 'mechanic', '男版');
  await page.evaluate(() => { battleScene.finishPractice(true); Zones.enter('trunk-hall', 'to-pier'); });
  await inRoom(page, 'trunk-hall');
  await walk(page, 'trunk-west'); await inRoom(page, 'trunk-west');
  const art = await artOf(page);
  assert.equal(art.mobs.length, 3);
  const gargoyle = art.mobs.find(m => m[0] === 'gargoyle');
  assert.equal(gargoyle[1], 'enemy-gargoyle-walk-motion', JSON.stringify(art)); assert.equal(gargoyle[2], false);
  assert.ok(art.mobs.some(m => m[0] === 'sk' && m[1] === 'foe-skeleton-s' && !m[2]));
});

test('v87 連線卡住不回應：先用替代圖；網路恢復後再進房就換回真的身體', { timeout: 240000 }, async t => {
  let stuck = true;
  const srv = await serve(t, { delay: f => stuck && f === 'assets/hd81/foe-gargoyle-s.webp' ? -1 : 0 }), page = await open(t, srv.base);
  await start(page, 'builder', '女版');
  await page.evaluate(() => { DOLL_WAIT_MS = 1500; battleScene.finishPractice(true); Zones.enter('trunk-hall', 'to-pier'); });
  await inRoom(page, 'trunk-hall');
  await walk(page, 'trunk-west'); await inRoom(page, 'trunk-west');
  assert.equal((await artOf(page)).mobs[0][1], 'enemy-gargoyle-walk-motion');
  await walk(page, 'trunk-hall'); await inRoom(page, 'trunk-hall');
  stuck = false; const mark = srv.log.length;
  await page.waitForTimeout(1600);
  await walk(page, 'trunk-west'); await inRoom(page, 'trunk-west');
  assert.ok(srv.asked(mark).includes('assets/hd81/foe-gargoyle-s.webp'), '恢復後要重抓');
  await page.waitForFunction(() => battleScene.textures.exists('foe-gargoyle-s'));
});

test('v87 地圖室：礦坑伏擊與冒牌站跳出來的怪，讀檔直接進房也有自己的身體', { timeout: 240000 }, async t => {
  const srv = await serve(t), page = await open(t, srv.base);
  await start(page, 'builder', '女版');
  await page.evaluate(() => battleScene.finishPractice(true));
  /* 每間房宣告會出場的怪都要認得 */
  assert.deepEqual(await page.evaluate(() => Object.keys(ZONES.rooms).flatMap(k => roomFoes(k).filter(f => !FOE_ART[f]?.s).map(f => k + ':' + f))), []);
  await page.evaluate(() => { zoneWorld('pro-03').solved.push('map-1', 'map-2', 'map-3', 'map-4', 'map-5'); Zones.enter('map-6', 'to-map5'); });
  await inRoom(page, 'map-6');
  assert.deepEqual(await page.evaluate(() => ['foe-grimoire-s', 'foe-skeleton-s'].filter(k => !battleScene.textures.exists(k))), []);
  await page.evaluate(() => { save(true); flushAuto(); });
  await page.reload(); await page.waitForFunction(() => preloadState.done); await inRoom(page, 'map-6');
  await page.evaluate(() => { battleScene.invulnUntil = 1e12; battleScene.hero.x = 420; });
  await page.waitForFunction(() => battleScene.mobs.getChildren().length >= 2, null, { timeout: 20000 });
  withArt(await artOf(page), ['grimoire', 'skeleton']);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  /* 總站：冒牌站會輪流跳出兩種 */
  await page.evaluate(() => { zoneWorld('pro-03').solved.push('map-ambush', 'map-7'); Zones.enter('map-8', 'to-map7'); });
  await inRoom(page, 'map-8');
  await page.evaluate(() => { save(true); flushAuto(); sessionStorage.removeItem('wangcheng-autoreload-at'); }); /* 一分鐘內重整兩次會回主選單，這裡不測那個 */
  await page.reload(); await page.waitForFunction(() => preloadState.done); await inRoom(page, 'map-8');
  await page.evaluate(() => battleScene.spawnMobs([[600, 'grimoire'], [800, 'skeleton']]));
  withArt(await artOf(page), ['grimoire', 'skeleton']);
});

test('v87 舊長廊（大地圖關掉）照常：石牆、亮門、四種小怪開場就在', { timeout: 180000 }, async t => {
  const off = (f, b) => f === 'js/rooms/castle.js' ? Buffer.from(b.toString().replace(/const CASTLE=\{\s*on:true/, 'const CASTLE={on:false')) : b;
  const srv = await serve(t, { transform: off }), page = await open(t, srv.base);
  await start(page, 'builder', '女版');
  assert.equal(await page.evaluate(() => CASTLE.on), false);
  await page.evaluate(() => battleScene.finishPractice(true));
  assert.deepEqual(await page.evaluate(() => [battleScene.missing.join(), ['raw-bg-far-seamless', 'door-lit', 'door-boss'].filter(k => !battleScene.textures.exists(k))]), ['', []]);
  withArt(await artOf(page), ['skeleton', 'grimoire', 'gargoyle', 'imp']);
});

test('v82 下載全部：有進度與完成狀態，缺檔可再按一次；完成後離線哪裡都進得去', { timeout: 300000 }, async t => {
  let broken = true;
  const srv = await serve(t, { missing: f => broken && f === 'assets/hd50/boss-messenger-idle.webp' }), page = await open(t, srv.base);
  await start(page); await controlled(page);
  await page.evaluate(() => openSettings());
  await page.click('#setTabScreen'); /* v94 設定分頁：下載全部在「畫面」 */
  const status = () => page.textContent('#downloadProgress');
  await page.click('#downloadOffline');
  await page.waitForFunction(() => /下載中 \d+／\d+/.test($('downloadProgress').textContent), null, { timeout: 30000 });
  await page.waitForFunction(() => !$('downloadOffline').disabled, null, { timeout: 120000 });
  assert.match(await status(), /可再按一次/);
  broken = false;
  const mark = srv.log.length;
  await page.click('#downloadOffline');
  await page.waitForFunction(() => /下載完成/.test($('downloadProgress').textContent), null, { timeout: 120000 });
  assert.deepEqual(srv.asked(mark), ['assets/hd50/boss-messenger-idle.webp'], '只補缺的那一個');
  const have = new Set(await cached(page)), { PRECACHE, OFFLINE_ASSETS } = lists();
  assert.deepEqual([...PRECACHE, ...OFFLINE_ASSETS].filter(f => !have.has(f)), []);
  await page.context().setOffline(true);
  await page.reload(); await page.waitForFunction(() => preloadState.done); await ready(page);
  for (const id of ['pro-01', 'pro-05']) {
    await page.evaluate(id => startQuest(id), id); await ready(page, 'quest'); await page.waitForTimeout(900);
    assert.equal(await page.evaluate(() => battleScene.missing.join()), '');
  }
  await page.evaluate(() => { S.lit = ROOMS.map(r => r.id); startBossBattle(); }); await ready(page, 'boss');
  assert.equal(await page.evaluate(() => battleScene.missing.join()), '');
});

test('v82 從 v81 直接更新到現在這版：裝到一半缺檔時舊版照常；成功後原本離線有的圖音還在', { timeout: 300000 }, async t => {
  const old = fs.mkdtempSync(path.join(os.tmpdir(), 'yuexia-v81-'));
  t.after(() => fs.rmSync(old, { recursive: true, force: true }));
  execFileSync('tar', ['-x', '-C', old], { input: execFileSync('git', ['archive', '05300a2'], { cwd: ROOT, maxBuffer: 1 << 28 }) });
  let from = old, broken = false;
  const now = fs.readFileSync(path.join(ROOT, 'js/core/game.js'), 'utf8').match(/const GAME_VERSION="([\d.]+)"/)[1];
  const srv = await serve(t, { root: () => from, missing: f => broken && f === 'js/core/pass.js' }), page = await open(t, srv.base);
  await controlled(page);
  assert.equal(await page.evaluate(() => GAME_VERSION), '81');
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; pickJob('mechanic'); pickGender('男版'); startGame(); });
  await ready(page);
  await page.evaluate(() => { S.lit.push('pro-01', 'pro-02'); S.hero.lv = 4; save(); flushAuto(); backToTitle(); });
  const update = () => page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const done = new Promise(resolve => {
      const watch = w => w.addEventListener('statechange', () => { if (['activated', 'redundant'].includes(w.state)) resolve(w.state); });
      if (reg.installing || reg.waiting) watch(reg.installing || reg.waiting); else reg.addEventListener('updatefound', () => watch(reg.installing), { once: true });
    });
    await reg.update(); return done;
  });
  from = ROOT; broken = true;
  assert.equal(await update(), 'redundant');
  assert.deepEqual(await page.evaluate(() => caches.keys()), ['yuexia-v81-core']);
  await page.context().setOffline(true); await page.reload(); await page.waitForFunction(() => preloadState.done);
  assert.equal(await page.evaluate(() => GAME_VERSION), '81');
  await page.context().setOffline(false); broken = false;
  let state = await update(); if (state === 'redundant') state = await update();
  assert.equal(state, 'activated');
  assert.deepEqual(await page.evaluate(() => caches.keys()), ['yuexia-v' + now + '-core']);
  const have = new Set(await cached(page));
  for (const f of ['assets/bgm77/lose.mp3', 'assets/hd50/boss-messenger-idle.webp', 'assets/hd72/clock.webp']) assert.ok(have.has(f), '舊版下載過的要留著 ' + f);
  for (const f of ['builder-f-idle', 'builder-m-idle', 'mechanic-f-idle', 'mechanic-m-idle', 'mechanic-f-hurt', 'mechanic-m-hurt']) assert.ok(have.has('assets/hd922/hero-' + f + '.webp'), '換過的站立圖要一起抓：四個角色更新完斷網都進得去 ' + f);
  await page.context().setOffline(true);
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  if (await page.locator('#scr-title').isVisible()) await page.click('#btnContinue');
  await ready(page);
  /* 更新後立刻斷網：只有「點亮後的門」還沒抓過，用同一扇門的平常樣子頂著；光影的圖（rl-）沒抓到就是原本的畫面 */
  assert.deepEqual(await page.evaluate(() => [GAME_VERSION, S.job, S.hero.lv, S.lit, battleScene.missing.filter(k => !/^door-.*-on$|^rl-/.test(k)).join()]), [now, 'mechanic', 4, ['pro-01', 'pro-02'], '']);
  /* v93 大廳改成升降籠：更新完馬上斷網，籠子（含往歇腳間的）照樣畫得出來（回到遊戲的人要用的圖，更新時一起抓好） */
  assert.deepEqual(await page.evaluate(() => ['p93-cage'].filter(k => !battleScene.textures.exists(k))), []);
});
