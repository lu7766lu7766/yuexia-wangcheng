/* v94 分區曲、戰鬥鼓層、短句：每區放對的曲子、鼓層進出與遲滯、對齊不漂移、換區釋放、缺檔退回、靜音與背景、短句不疊 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const TRACKS = JSON.parse(read('music.js').match(/\/\*MUSIC\*\/(.*?)\/\*MUSIC\*\//)[1]);
const NEW = ['title', 'explore', 'gate', 'hall', 'atlas', 'sort', 'reply', 'search', 'gallery', 'giant', 'rest', 'battle', 'battle2', 'boss'], DRUMMED = ['gate', 'hall', 'search', 'atlas', 'sort', 'reply', 'explore', 'gallery', 'giant', 'crypt'], JINGLES = ['solved', 'legend', 'lore'];
const fileOf = n => `${TRACKS[n].dir || 'assets/bgm77/'}${n}.mp3`;

test('v94 新曲、鼓層、短句的檔案與清單：每首一圈 ≥75 秒、鼓層長度是主曲整數分之一、只進下載清單、總量 ≤20 MB', () => {
  const sw = read('sw.js'), list = name => [...sw.match(new RegExp('const ' + name + ' = \\[([\\s\\S]*?)\\n\\];'))[1].matchAll(/"([^"]+)"/g)].map(m => m[1].split('?')[0]);
  const pre = list('PRECACHE'), off = list('OFFLINE_ASSETS');
  for (const n of NEW) assert.ok(TRACKS[n].dir === 'assets/bgm96/' && TRACKS[n].loop >= 75 && TRACKS[n].loop <= 110, n + ' ' + JSON.stringify(TRACKS[n]));
  for (const n of JINGLES) assert.ok(TRACKS[n].len >= 2 && TRACKS[n].len <= 4 && TRACKS[n].gain > .05 && TRACKS[n].gain < 1.6, n + ' ' + JSON.stringify(TRACKS[n]));
  for (const n of DRUMMED) assert.ok(Number.isInteger(TRACKS[n].drum) && TRACKS[n].drum >= 1, n + ' 鼓層分割');
  assert.deepEqual(Object.keys(TRACKS).filter(n => TRACKS[n].drum).sort(), [...DRUMMED].sort());
  const files = [...NEW.map(fileOf), ...JINGLES.map(fileOf), ...DRUMMED.map(n => `assets/${n === 'crypt' ? 'bgm94' : 'bgm96'}/drum-${n}.mp3`)];
  assert.deepEqual(['bgm94', 'bgm96'].flatMap(d => fs.readdirSync(path.join(ROOT, 'assets', d)).map(f => `assets/${d}/${f}`)).sort(), [...files].sort());
  for (const f of files) assert.ok(off.includes(f) && !pre.includes(f), f);
  const bytes = files.reduce((a, f) => a + fs.statSync(path.join(ROOT, f)).size, 0);
  assert.ok(bytes <= 20e6, '新增總量 ' + bytes);
});

async function open(t, { missing = () => false, init } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1), file = path.join(ROOT, rel);
    return fs.existsSync(file) && !missing(rel) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  /* 記下每一個長聲源有沒有開始、有沒有拆掉，才知道前一首是不是真的放掉 */
  await page.addInitScript(() => {
    localStorage.setItem('wangcheng-bgm', '1');
    const live = window.liveSources = new Set(), P = AudioScheduledSourceNode.prototype, start = AudioBufferSourceNode.prototype.start, off = AudioNode.prototype.disconnect;
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer?.duration > 8 && !(this.loop && !this.loopStart)) live.add(this); /* 環境聲從 0 開始循環，不算配樂 */ return start.apply(this, a); };
    AudioNode.prototype.disconnect = function (...a) { live.delete(this); return off.apply(this, a); };
  });
  if (init) await page.addInitScript(init);
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.mouse.click(5, 5);
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; pickJob('builder'); pickGender('男版'); startGame(); });
  await inRoom(page, 'trunk-hall');
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.sys.isActive() && battleScene.quest?.key === k && !battleScene.quest.busy && battleScene.hero?.body.blocked.down, key, { timeout: 90000 });
const playing = (page, name) => page.waitForFunction(n => Music.playing === n, name, { timeout: 30000 });
const zone = async (page, stage, key) => { await page.evaluate(s => startQuest(s), stage); await inRoom(page, key); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* 清掉房裡原本的怪，主角打不死，在指定的相對位置放骷髏（陪練的不算數，所以不用陪練） */
const spawn = (page, offsets) => page.evaluate(offsets => {
  const s = battleScene; s.invulnUntil = 1e12; s.mobs.clear(true, true);
  s.spawnMobs(offsets.map(dx => [Math.max(80, Math.min(s.worldW - 80, s.hero.x + dx)), 'skeleton']));
  s.mobs.getChildren().forEach(m => m.setData('hp', 1e6));
}, offsets);
const drumGain = page => page.evaluate(() => Music.voice?.drum?.gain.gain.value ?? null);
const drumOn = (page, on) => page.waitForFunction(v => Music.voice?.drum && (v ? Music.voice.drum.gain.gain.value > .97 : Music.voice.drum.gain.gain.value < .03), on, { timeout: 20000 });

test('v94 每區放對的曲子；守衛戰城門、大廳用 battle，地圖室、分揀室、回信室用 battle2', { timeout: 300000 }, async t => {
  const page = await open(t);
  await playing(page, 'explore');
  const cue = () => page.evaluate(() => musicCue().name);
  for (const [stage, first, bgm, guard, fight] of [['pro-01', 'bridge', 'gate', 'square', 'battle'], ['pro-02', 'hall-1', 'hall', 'hall-9', 'battle'],
    ['pro-03', 'map-1', 'atlas', 'map-9', 'battle2'], ['pro-04', 'sort-1', 'sort', 'sort-9', 'battle2'], ['pro-05', 'reply-1', 'reply', 'reply-9', 'battle2']]) {
    await zone(page, stage, first);
    await playing(page, bgm);
    assert.equal(await cue(), bgm, stage);
    assert.ok(await page.evaluate(() => Music.voice.src.loop && Music.voice.src.buffer.duration > Music.voice.src.loopEnd), bgm + ' 循環點在檔案裡');
    await page.evaluate(k => Zones.enter(k, 'back'), guard); await inRoom(page, guard);
    await playing(page, bgm);
    await page.evaluate(() => { battleScene.invulnUntil = 1e12; battleScene.quest.phase = 'fight'; }); await playing(page, fight);
    assert.equal(await cue(), fight, stage + ' 守衛');
    assert.equal(await page.evaluate(() => Music.voice.drum), null, '守衛曲沒有鼓層');
    await page.evaluate(() => { battleScene.quest.phase = 'explore'; });
  }
  await page.evaluate(() => Zones.enter('ch1-fork', 'back')); await inRoom(page, 'ch1-fork'); await playing(page, 'crypt');
  await page.evaluate(() => Zones.enter('frames-1', 'back')); await inRoom(page, 'frames-1'); await playing(page, 'gallery');
  await page.evaluate(() => Zones.enter('giant-1', 'back')); await inRoom(page, 'giant-1'); await playing(page, 'giant');
  await page.evaluate(() => enterRest()); await playing(page, 'rest'); assert.equal(await cue(), 'rest', '歇腳間');
});

test('v94 鼓層：2 隻醒著的怪在附近才淡入；打剩 1 隻或走開 2.5 秒後淡出；邊緣來回不忽進忽出；作答、對話、選單時關掉', { timeout: 300000 }, async t => {
  const page = await open(t);
  await zone(page, 'pro-01', 'bridge'); await playing(page, 'gate');
  await page.evaluate(() => { battleScene.invulnUntil = 1e12; battleScene.mobs.clear(true, true); });
  await page.waitForFunction(() => Music.voice.drum, null, { timeout: 30000 });
  /* 鼓層和主曲同一個時鐘起點、長度是整數分之一 */
  const d = await page.evaluate(() => { const v = Music.voice, s = v.drum.src; return { loop: s.loop, len: s.loopEnd - s.loopStart, main: v.src.loopEnd - v.src.loopStart, a: s.loopStart, dur: s.buffer.duration, ch: s.buffer.numberOfChannels }; });
  assert.ok(d.loop && Math.abs(d.main / TRACKS.gate.drum - d.len) < 1e-9 && d.a + d.len < d.dur && d.ch === 1, JSON.stringify(d));
  await spawn(page, [140]); await sleep(1200);
  assert.ok(await drumGain(page) < .03, '1 隻怪不打鼓');
  await spawn(page, [140, -140]); const from = Date.now(); await drumOn(page, true);
  assert.ok(Date.now() - from < 6000, '淡入太慢');
  /* 打掉一隻：遲滯 2.5 秒，之後淡出 */
  const gap = await page.evaluate(async () => {
    const s = battleScene, m = s.mobs.getChildren()[0]; m.setData('dead', true); m.body.enable = false; const t = performance.now();
    while (Music.voice.drum.gain.gain.value > .97) await new Promise(r => setTimeout(r, 50));
    return (performance.now() - t) / 1000;
  });
  assert.ok(gap >= 2.4 && gap < 6, '淡出前撐了 ' + gap + ' 秒');
  await drumOn(page, false);
  /* 邊緣來回：短暫少於 2 隻又回來，音量一直不掉 */
  await spawn(page, [140, -140]); await drumOn(page, true);
  const low = await page.evaluate(async () => {
    const [a] = battleScene.mobs.getChildren(), wait = ms => new Promise(r => setTimeout(r, ms));
    let min = 1;
    for (let i = 0; i < 4; i++) {
      a.body.enable = false; await wait(700); min = Math.min(min, Music.voice.drum.gain.gain.value);
      a.body.enable = true; await wait(500); min = Math.min(min, Music.voice.drum.gain.gain.value);
    }
    return min;
  });
  assert.ok(low > .97, '忽進忽出 ' + low);
  /* 選單、對話、作答：立刻收掉，關掉之後回來 */
  await page.click('#btnMenu'); await drumOn(page, false); await page.click('#menuResume'); await drumOn(page, true);
  await page.evaluate(() => QuestUi.say('keeper', ['測試'], () => {}, battleScene.quest.data)); await drumOn(page, false);
  await page.evaluate(() => QuestUi.close()); await drumOn(page, true);
  /* 走開：怪都離畫面很遠 */
  await page.evaluate(() => battleScene.mobs.getChildren().forEach(m => { m.body.enable = false; m.setVisible(false); })); await drumOn(page, false);
  assert.equal(await page.evaluate(() => Music.playing), 'gate', '主曲不換、不重播');
});

test('v94 鼓層與主曲的循環長度整除：離線連放 10 分鐘，每一拍鼓層起點和主曲的相位差 ≤15 毫秒', { timeout: 300000 }, async t => {
  const page = await open(t);
  for (const [stage, first, name] of [['pro-01', 'bridge', 'gate'], ['pro-02', 'hall-1', 'hall'], ['pro-03', 'map-1', 'atlas'], ['pro-04', 'sort-1', 'sort'], ['pro-05', 'reply-1', 'reply']]) {
    await zone(page, stage, first); await playing(page, name); await page.waitForFunction(() => Music.voice.drum, null, { timeout: 30000 });
    const r = await page.evaluate(async () => {
      /* 用遊戲實際設的循環點與緩衝長度，把內容換成「圈頭一下」的脈衝，跑 600 秒看兩邊的脈衝有沒有走開 */
      const v = Music.voice, main = v.src, drum = v.drum.src, rate = 8000, secs = 600;
      const ctx = new OfflineAudioContext(2, rate * secs, rate), merger = ctx.createChannelMerger(2);
      merger.connect(ctx.destination);
      const make = (src, ch) => {
        const b = ctx.createBuffer(1, Math.ceil(src.buffer.duration * rate), rate); b.getChannelData(0).fill(1, Math.floor(src.loopStart * rate), Math.floor(src.loopStart * rate) + 10);   // 脈衝給 10 個取樣：循環點落在兩取樣之間時也量得到
        const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = src.loopStart; s.loopEnd = src.loopEnd; s.connect(merger, 0, ch); s.start(0, src.loopStart); return s;
      };
      make(main, 0); make(drum, 1);
      const out = await ctx.startRendering(), peaks = ch => { const d = out.getChannelData(ch), p = []; for (let i = 0; i < d.length; i++) if (d[i] > .3 && (!p.length || i - p.at(-1) > rate)) p.push(i); return p.map(i => i / rate); };
      const a = peaks(0), b = peaks(1), len = drum.loopEnd - drum.loopStart, k = Math.round((main.loopEnd - main.loopStart) / len);
      const off = a.map((x, i) => b[i * k] === undefined ? null : Math.abs(b[i * k] - x)).filter(x => x !== null);
      return { loops: a.length, drums: b.length, k, max: Math.max(...off), checked: off.length };
    });
    assert.ok(r.loops >= 5 && r.checked >= 5 && r.drums >= (r.loops - 1) * r.k && r.max <= .015, name + ' ' + JSON.stringify(r));
    console.log(name, '10 分鐘主曲', r.loops, '圈、鼓層', r.drums, '圈，最大相位差', (r.max * 1000).toFixed(2), '毫秒');
  }
});

test('v94 換曲後前一首與鼓層都放掉；靜音、切背景時一起停', { timeout: 300000 }, async t => {
  const page = await open(t);
  await zone(page, 'pro-01', 'bridge'); await playing(page, 'gate'); await page.waitForFunction(() => Music.voice.drum);
  const count = () => page.evaluate(() => liveSources.size);
  await sleep(2000); assert.equal(await count(), 2, '一首主曲加一條鼓層');
  for (const [stage, first, name] of [['pro-03', 'map-1', 'atlas'], ['pro-04', 'sort-1', 'sort'], ['pro-01', 'bridge', 'gate']]) {
    await zone(page, stage, first); await playing(page, name); await page.waitForFunction(() => Music.voice.drum); await sleep(2500);
    assert.equal(await count(), 2, name + ' 前一首沒放掉');
    assert.equal(await page.evaluate(() => Music.voice.src.buffer.duration > 75 && Music.voice.drum.src.buffer.duration < 30), true);
  }
  await page.evaluate(() => toggleMute()); await sleep(800);
  assert.deepEqual([await page.evaluate(() => Music.playing), await count()], [null, 0]);
  await page.evaluate(() => toggleMute()); await playing(page, 'gate'); await page.waitForFunction(() => Music.voice.drum);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.away }); window.away = true; document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(1200);
  assert.equal(await page.evaluate(() => Music.voice?.ctx.state ?? 'suspended'), 'suspended', '背景時音訊整個停住');
  await page.evaluate(() => { window.away = false; document.dispatchEvent(new Event('visibilitychange')); });
  await page.mouse.click(5, 5); await page.waitForFunction(() => Music.voice?.ctx.state === 'running', null, { timeout: 20000 });
});

test('v94 抓不到分區曲就退回大廳那首、守衛戰退回 battle，不報錯；解謎照放原本的音效', { timeout: 300000 }, async t => {
  const page = await open(t, { missing: f => /^assets\/bgm94\/|^assets\/bgm96\/(?!explore|battle\.)/.test(f) });
  await zone(page, 'pro-01', 'bridge'); await playing(page, 'explore');
  await sleep(1500);
  await zone(page, 'pro-03', 'map-1'); await playing(page, 'explore');
  await page.evaluate(() => Zones.enter('map-9', 'back')); await inRoom(page, 'map-9');
  await page.evaluate(() => { battleScene.invulnUntil = 1e12; battleScene.quest.phase = 'fight'; }); await playing(page, 'battle');
  const r = await page.evaluate(() => { const played = []; const o = window.playSfx; window.playSfx = (k, v) => { played.push(k); return o(k, v); }; zoneSfx('puzzle-solved'); window.playSfx = o; return { played, j: Music.jingles.length }; });
  assert.deepEqual(r, { played: ['puzzle-solved'], j: 0 });
});

test('v94 短句：解謎成功只放短句不疊音效、主曲不中斷只壓低；兩句不重疊；過關短句還沒完就排後面', { timeout: 300000 }, async t => {
  const page = await open(t);
  await zone(page, 'pro-01', 'bridge'); await playing(page, 'gate'); await sleep(1500);
  const r = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), played = [], o = window.playSfx, voice = Music.voice, t0 = voice.t0;
    window.playSfx = (k, v) => { played.push(k); return o(k, v); };
    zoneSfx('puzzle-solved'); musicJingle('legend');
    const [a, b] = Music.jingles, gap = b.at - a.end; await wait(600); const low = Music.hush;
    await wait((b.end - voice.ctx.currentTime) * 1000 + 1200);
    window.playSfx = o;
    return { played, gap, low, back: Music.hush, same: Music.voice === voice && Music.voice.t0 === t0, left: Music.jingles.length };
  });
  assert.ok(!r.played.includes('puzzle-solved'), '解謎成功不可再放原本的音效'); /* 橋上有怪，受傷與落地聲不算 */
  assert.ok(r.gap >= -1e-6, '兩句疊在一起 ' + r.gap);
  assert.ok(r.low < .6 && r.back > .97 && r.same && r.left === 0, JSON.stringify(r));
  const s = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    musicSting('win'); while (Music.playing !== 'win') await wait(50);
    const end = Music.voice.stingEnd; musicJingle('lore');
    return { end, at: Music.jingles[0].at };
  });
  assert.ok(s.at >= s.end - 1e-6, JSON.stringify(s));
  /* 短句放一半過關短句進來：短句收掉，排在後面重放，不重疊 */
  await page.evaluate(() => Music.stop()); await playing(page, 'gate'); await sleep(800);
  const c = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    musicJingle('legend'); musicSting('win'); while (Music.playing !== 'win') await wait(50);
    return { end: Music.voice.stingEnd, list: Music.jingles.map(j => [j.name, j.at]) };
  });
  assert.ok(c.list.length === 1 && c.list[0][0] === 'legend' && c.list[0][1] >= c.end - 1e-6, JSON.stringify(c));
  /* 音樂關掉：短句不放，原本的音效照放 */
  const q = await page.evaluate(() => { Volume.set('music', 0); const played = [], o = window.playSfx; window.playSfx = (k, v) => { played.push(k); return o(k, v); }; zoneSfx('puzzle-solved'); window.playSfx = o; return played; });
  assert.deepEqual(q, ['puzzle-solved']);
});

test('v94 傳說裝備與知識卡收滿各放一次短句', { timeout: 300000 }, async t => {
  const page = await open(t);
  await zone(page, 'pro-01', 'bridge'); await playing(page, 'gate'); await sleep(1500);
  const r = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), heard = [], o = window.musicJingle;
    window.musicJingle = n => { heard.push(n); return o(n); };
    battleScene.takeDrop({ g: gearById('w-builder-5'), scraps: 0, color: 0xffa62e });
    battleScene.takeDrop({ g: gearById('w-builder-5'), scraps: 6, color: 0xffa62e }); /* 重複的變碎片，不放 */
    Lore.now = { room: 'tower1', full: true, left: 6000, age: 0 }; Lore.show(); Lore.hide(); Lore.show(); /* 收起再滑出不重放 */
    Lore.hide(); Lore.now = null;
    await wait(100);
    window.musicJingle = o;
    return heard;
  });
  assert.deepEqual(r, ['legend', 'lore']);
});
