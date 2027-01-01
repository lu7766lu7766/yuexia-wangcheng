/* v77 配樂與情境音效：換曲、答題時退到後面、循環接點、音量設定、缺檔也不影響遊戲 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const TRACKS = JSON.parse(read('js/audio/music.js').match(/\/\*MUSIC\*\/(.*?)\/\*MUSIC\*\//)[1]);

async function open(t, { noMusic = false, init } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' }), errors = [];
  page.songs = []; page.on('request', r => { if (r.url().endsWith('.mp3') && r.url().includes('/bgm')) page.songs.push(new URL(r.url()).pathname); });
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) && !(noMusic && file.endsWith('.mp3')) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  if (init) await page.addInitScript(init);
  await page.goto('http://localhost');
  return page;
}
/* 玩過的人（配樂已放行）：標題畫面一碰就出聲 */
const returning = () => localStorage.setItem('wangcheng-bgm', '1');
const playing = (page, name) => page.waitForFunction(n => Music.playing === n, name, { timeout: 15000 });
const enter = (page, mode = 'explore') => page.evaluate(async mode => {
  /* 守衛房的共用機制拿信使大廳（pro-02）測；城門解謎版的配樂在 zones-c-v83 */
  await showSelect(); S.tutorialDone = true; FOES.off = false; S.quest = { 'pro-02': { talk: true, found: QUEST_ROOMS['pro-02'].props.map(p => p.id), pass: false, lose: 0 } };
  pickJob('builder'); pickGender('男版'); startGame(); window.wantMode = mode;
}, mode);
/* v84 大地圖沒有長廊：'explore' 指主幹底層大廳（放的還是長廊那首）；'quest' 指進了信使大廳的守衛房 */
const ready = (page, mode) => page.waitForFunction(m => battleScene?.sys.isActive() && (m === 'explore' ? battleScene.quest?.key === 'trunk-hall' : battleScene.quest?.id === 'pro-02') && battleScene.hero?.body.blocked.down, mode, { timeout: 40000 });

test('v77 起的配樂都在、進離線快取；檔案頭尾留有重疊，循環點落在檔案裡面', () => {
  const sw = read('sw.js'); let bytes = 0;
  const added = Object.keys(TRACKS).filter(n => /bgm9[46]/.test(TRACKS[n].dir)); /* 新曲與短句另外在 music-v94 檢查 */
  assert.deepEqual(Object.keys(TRACKS).sort(), [...added, 'crypt', 'lose', 'nameless'].sort());
  for (const [n, i] of Object.entries(TRACKS).filter(([n]) => !added.includes(n))) {
    const f = `${i.dir || 'assets/bgm77/'}${n}.mp3`; bytes += fs.statSync(path.join(ROOT, f)).size;
    assert.ok(sw.includes(`"${f}"`), f); assert.ok(i.gain > .05 && i.gain < 1.4, n + i.gain);
    if (['win', 'lose'].includes(n)) assert.ok(i.len > 3 && i.len < 12); else assert.ok(i.loop >= 60 && i.loop <= 110, n + ' 循環 ' + i.loop);
  }
  assert.ok(bytes < 9e6, '總大小 ' + bytes); /* v90 多了第 1 章兩首 */
});

test('v77 依畫面換曲：標題、長廊、關卡、對戰、過關；答題時變小聲又變悶，選單打開時退後', { timeout: 120000 }, async t => {
  const page = await open(t);
  await page.waitForTimeout(500); assert.equal(await page.evaluate(() => Music.playing), null, '還沒碰畫面之前不下載也不出聲');
  /* v82：第一次開遊戲不抓配樂（一首約 1 MB，會拖慢進長廊），進了長廊停下來才放行 */
  await page.mouse.click(5, 5); await page.waitForTimeout(1500);
  assert.deepEqual([await page.evaluate(() => Music.playing), page.songs], [null, []], '第一次開遊戲：進長廊前不下載配樂');
  await enter(page); await ready(page, 'explore'); await playing(page, 'explore');
  const buf = await page.evaluate(() => { const v = Music.voice, s = v.src; return { loop: s.loop, a: s.loopStart, b: s.loopEnd, d: s.buffer.duration, rate: s.buffer.sampleRate }; });
  assert.ok(buf.loop && buf.b < buf.d - .1 && Math.abs(buf.b - buf.a - TRACKS.explore.loop) < 1e-3 && buf.rate === 32000, JSON.stringify(buf));
  /* 藍牙耳機的通話模式只有 16 kHz，濾波器最高只能開到 8000，所以「全開」要看輸出裝置 */
  const lv = () => page.evaluate(async () => { await new Promise(r => setTimeout(r, 1100)); return { g: Music.voice.gain.gain.value, f: Music.voice.filter.frequency.value, open: Math.min(9000, Music.voice.filter.context.sampleRate / 2 - 1), n: Music.playing }; });
  const full = await lv(); await page.click('#btnMenu'); const menu = await lv(); await page.click('#menuResume');
  assert.ok(menu.g < full.g * .6 && menu.n === 'explore', JSON.stringify([full, menu]));
  await page.evaluate(() => startQuest('pro-02')); await ready(page, 'quest');
  await page.evaluate(() => { zoneWorld('pro-02').solved.push('hall-8'); Zones.enter('hall-9', 'back'); }); /* v85：出題在大廳深處的守衛房 */
  await page.waitForFunction(() => battleScene?.quest?.key === 'hall-9' && battleScene.hero?.body.blocked.down, null, { timeout: 40000 });
  await playing(page, 'hall');
  const walk = await lv();
  await page.evaluate(() => battleScene.quest.ask()); const quiz = await lv();
  assert.ok(quiz.g < walk.g * .5 && quiz.f < 2000 && walk.f > walk.open && quiz.n === 'hall', JSON.stringify([walk, quiz]));
  /* 對話時只退一步；敵人預警時音樂讓一下再回來 */
  await page.evaluate(() => { QuestUi.close(); QuestUi.say('keeper', ['測試'], () => {}, battleScene.quest.data); }); const talk = await lv();
  assert.ok(talk.g < walk.g * .8 && talk.g > quiz.g * 1.3 && talk.f > talk.open, JSON.stringify([walk, talk, quiz]));
  const dip = await page.evaluate(async () => { const v = Music.voice.dip.gain; playCue('foe-warn'); await new Promise(r => setTimeout(r, 180)); const low = v.value; await new Promise(r => setTimeout(r, 1100)); return [low, v.value]; });
  assert.ok(dip[0] < .7 && dip[1] > .97, '預警讓位 ' + dip);
  await page.evaluate(() => { QuestUi.close(); battleScene.quest.q.pass = true; battleScene.quest.startFight(); }); await playing(page, 'battle');
  await page.evaluate(() => { battleScene.quest.phase = 'fight'; battleScene.quest.won(); }); await playing(page, 'win');
  await page.waitForFunction(() => Music.playing === 'hall', null, { timeout: 15000 });
  await page.evaluate(() => backToTitle()); await playing(page, 'title'); /* 放行過之後，標題曲照常 */
});

test('v77 音樂與音效可以分開調，記得住；靜音一次管兩種；音樂檔載不到也照常玩', { timeout: 120000 }, async t => {
  const [page, none] = await Promise.all([open(t, { init: returning }), open(t, { noMusic: true })]);
  await page.mouse.click(5, 5); await playing(page, 'title');
  const r = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), set = (id, v) => { $(id).value = v; $(id).dispatchEvent(new Event('input')); };
    openSettings(); await wait(900); const a = Music.voice.gain.gain.value; set('vol-music', 35); await wait(400); const b = Music.voice.gain.gain.value;
    set('vol-music', 0); await wait(1500); const off = Music.playing; set('vol-sfx', 50); set('vol-music', 70); await wait(1500); const back = Music.playing;
    toggleMute(); await wait(500); const muted = Music.playing; toggleMute(); await wait(1500);
    return { a, b, off, back, muted, again: Music.playing, saved: [localStorage['wangcheng-vol-music'], localStorage['wangcheng-vol-sfx']], out: $('vol-sfx-val').textContent };
  });
  assert.ok(Math.abs(r.b / r.a - .5) < .06, JSON.stringify(r));
  assert.deepEqual([r.off, r.back, r.muted, r.again, r.saved, r.out], [null, 'title', null, 'title', ['70', '50'], '50%']);
  await none.mouse.click(5, 5); await enter(none); await ready(none, 'explore'); await none.waitForTimeout(900);
  assert.equal(await none.evaluate(() => Music.playing), null); assert.equal(await none.evaluate(() => playSfx('hit', { src: 'hammer', stage: 0 })), true);
});

test('v77 敵人預警、答對、答錯、領獎各有自己的聲音，不再互借', () => {
  const game = require('../tools/game-source.cjs').gameSource();
  const src = [game, ...['js/foes/quest.js', 'js/foes/quest-foes.js', 'js/foes/boss.js', 'js/hero/level.js', 'js/hero/gear.js', 'js/core/slots.js', 'js/audio/music.js'].map(read)].join('\n');
  assert.ok(!/playSfx\("reveal"\)/.test(src), '「領獎」音不再到處借用');
  const files = JSON.parse(game.match(/\/\*SFX\*\/(.*?)\/\*SFX\*\//)[1]);
  const used = new Set([...src.matchAll(/playCue\("([a-z-]+)"/g)].map(m => m[1]));
  for (const n of used) assert.ok(files[n], '沒有音檔：' + n);
  assert.ok(used.size >= 22, '情境音效 ' + used.size);
  assert.match(read('js/foes/quest.js'), /this\.boss\.setFlipX\(dir>0\);playCue\("foe-warn"\)/); assert.match(read('js/foes/quest.js'), /this\.fails\+\+;this\.fires=\[0,0\];playCue\("quiz-wrong"\)/);
});

test('v77 過關短句播放中也能關音樂、老師開教材就停；看過教材再開地圖只退小聲；切背景時不播舊曲；解碼環境只開一個', { timeout: 120000 }, async t => {
  const page = await open(t, { init: () => { sessionStorage.setItem('wangcheng-role', 'teacher'); const O = window.OfflineAudioContext; window.made = 0; window.OfflineAudioContext = class extends O { constructor(...a) { super(...a); if (a[2] === 32000) window.made++; } }; } });
  await page.mouse.click(5, 5); await enter(page); await ready(page, 'explore'); await playing(page, 'explore');
  const wait = ms => page.waitForTimeout(ms);
  await page.evaluate(() => musicSting('win')); await playing(page, 'win'); await wait(500);
  const half = await page.evaluate(async () => { const a = Music.voice.gain.gain.value; Volume.set('music', 35); await new Promise(r => setTimeout(r, 300)); return Music.voice.gain.gain.value / a; });
  assert.ok(Math.abs(half - .5) < .06, '短句也跟著音量 ' + half);
  await page.evaluate(() => Volume.set('music', 0)); await wait(400); assert.equal(await page.evaluate(() => Music.playing), null, '拉到 0 就停');
  await page.evaluate(() => Volume.set('music', 70)); await playing(page, 'explore');
  await page.evaluate(() => musicSting('win')); await playing(page, 'win');
  await page.evaluate(() => { S.lit = ROOMS.map(r => r.id).filter(i => i !== 'boss'); openLesson('pro-01'); }); await wait(900); assert.equal(await page.evaluate(() => Music.playing), null, '講課時安靜');
  await page.evaluate(() => closeTools()); await ready(page, 'explore'); await playing(page, 'explore');
  await page.evaluate(() => openTools('equip')); await wait(900);
  assert.deepEqual(await page.evaluate(() => [Music.playing, !!currentRoom, Music.voice.gain.gain.value < Volume.get('music') / 100 * MUSIC_TRACKS.explore.gain * .6]), ['explore', true, true], '看裝備只退小聲');
  await page.evaluate(() => closeTools()); await playing(page, 'explore');
  /* 解碼途中切到背景 */
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.away }); window.away = false; musicSting('lose'); window.away = true; }); await wait(900);
  assert.notEqual(await page.evaluate(() => Music.playing), 'lose'); await page.evaluate(() => { window.away = false; }); await playing(page, 'explore');
  /* 一般換曲：解碼途中切到背景，回來要換到新曲，不能卡在舊曲 */
  await wait(1500); await playing(page, 'explore'); /* 中止短句後長廊曲會重新接上，等它穩定 */
  await page.evaluate(() => startQuest('pro-02')); await page.evaluate(async () => { while (musicCue().name !== 'hall') await new Promise(r => setTimeout(r, 5)); Music.tick(); window.away = true; });
  await wait(1200); assert.equal(await page.evaluate(() => Music.playing), 'explore'); await page.evaluate(() => { window.away = false; }); await playing(page, 'hall');
  assert.equal(await page.evaluate(() => made), 1);
});
