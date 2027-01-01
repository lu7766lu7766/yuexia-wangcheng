require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v58 音效檔：檔案品質、離線快取、對準動作的時機、各職業與命中來源、缺檔時的替代音 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), dirOf = name => `assets/sfx${FILES[name].v || 58}`;
const { gameSource, gameFiles } = require('../tools/game-source.cjs');
const FILES = JSON.parse(gameSource().match(/\/\*SFX\*\/(.*?)\/\*SFX\*\//)[1]);

/* v77 依情境命名的聲音：程式裡 playCue("名稱") 用到的全部 */
const CUES = [...new Set([...gameFiles(), 'js/foes/quest.js', 'js/foes/quest-foes.js', 'js/foes/boss.js', 'js/foes/boss-nameless.js', 'js/hero/level.js', 'js/hero/gear.js', 'js/core/slots.js', 'js/audio/music.js', 'js/puzzles/carry.js', ...require('../tools/code-files.cjs').codeFiles(/^zones?[-.].*js$|^puzzle-.*js$/)]
  .flatMap(f => [...fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/(?:playCue|zoneSfx(?:Hold)?)\(([^)]*)\)/g)].flatMap(m => [...m[1].matchAll(/"([a-z]+(?:-[a-z]+)+)"/g)].map(x => x[1]))))];

async function open(t, job, { noFiles = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) && !(noFiles && file.endsWith('.wav')) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.addInitScript(() => { window.offline = 0; const O = window.OfflineAudioContext; window.OfflineAudioContext = class extends O { constructor(...a) { super(...a); window.offline++; } }; });
  await page.goto('http://localhost');
  await page.evaluate(async job => {
    await showSelect();
    S.tutorialDone = true; FOES.off = true; for (const key of ['wolf', 'mist', 'bat']) grantAbility(key, 'test');
    pickJob(job); pickGender('男版'); startGame();
  }, job);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  await page.evaluate(() => {
    const s = battleScene; phaserGame.loop.sleep(); s.fxHitstop = () => {};
    let now = s.time.now;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    s.mobs.getChildren().forEach(m => { m.body.enable = false; });
    s.hero.setPosition(900, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1;
    for (let i = 0; i < 60; i++) step();
    window.log = []; const play = window.playSfx;
    window.playSfx = (kind, opts) => { log.push({ kind, ...opts, at: s.time.now }); return play(kind, opts); };
    window.cb = { s, step };
  });
  return page;
}

function wav(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12), 'RIFFWAVE', file);
  let at = 12, fmt, data;
  while (at + 8 <= b.length) {
    const id = b.toString('latin1', at, at + 4), size = b.readUInt32LE(at + 4);
    if (id === 'fmt ') fmt = { ch: b.readUInt16LE(at + 10), rate: b.readUInt32LE(at + 12), bits: b.readUInt16LE(at + 22) };
    if (id === 'data') data = b.subarray(at + 8, at + 8 + size);
    at += 8 + size + size % 2;
  }
  return { ...fmt, x: Float32Array.from({ length: data.length / 2 }, (_, i) => data.readInt16LE(i * 2) / 32768) };
}

test('v58 音效檔齊全且乾淨：打擊聲一播就響、頭尾沒有爆音、大小適合手機，也都放進離線快取', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), expected = [], zone = {};
  let bytes = 0, later = 0;
  for (const [name, { n }] of Object.entries(FILES)) for (let i = 1; i <= n; i++) {
    const ext = FILES[name].x || 'wav', f = `${dirOf(name)}/${name}-${i}.${ext}`, file = path.join(ROOT, f); expected.push(f);
    const size = fs.statSync(file).size, z = FILES[name].z; if (z) zone[z] = (zone[z] || 0) + size; else if (FILES[name].g) later += size; else bytes += size; /* 分區音效進那一區才下載、g 是進場後背景抓，都分開算 */
    assert.ok(sw.includes(`"${f}"`), '離線快取漏了 ' + f);
    if (ext === 'mp3') { assert.ok(size > 2000 && size < 25000, f + ' 大小 ' + size); continue; } /* 壓縮檔的峰值、起音、長度由 tools/sfx-check.py 解碼後檢查 */
    const { ch, rate, bits, x } = wav(file);
    assert.deepEqual([ch, bits], [1, 16], f); assert.ok(rate >= 32000, f);
    const abs = x.map(Math.abs), peak = Math.max(...abs), from = abs.findIndex(v => v > peak * .3) / rate;
    assert.ok(peak > .2 && peak <= .98, f + ' 峰值 ' + peak);
    assert.ok(abs[0] < .02 && Math.max(...abs.slice(-32)) < .02, f + ' 頭尾要收乾淨');
    if (/^(hit-|crit|guard|hurt|land|quake|light|cast)/.test(name)) assert.ok(from < .02, f + ' 起音太慢 ' + from);
  }
  /* 離線快取只列用得到的檔，換掉的舊檔不佔玩家空間 */
  assert.deepEqual([...sw.matchAll(/"(assets\/sfx\d+\/[^"]+)"/g)].map(m => m[1]).sort(), expected.sort());
  assert.ok(bytes < 4e6, '總大小 ' + bytes);
  assert.ok(later <= 3 * 1024 * 1024, 'v94 新增音效太大 ' + later);
  for (const [z, size] of Object.entries(zone)) assert.ok(size < 7e5, z + ' 音效太大 ' + size);
  for (const name of ['swing-hammer', 'swing-wrench', 'cast-bolt', 'hit-hammer', 'hit-wrench', 'hit-magic']) assert.ok(FILES[name].n >= 3, name + ' 連打要有多個版本');
});

test('v58 三職普攻的聲音各自不同，法師的出手聲對準法球離杖，命中聲跟著武器走', { timeout: 120000 }, async t => {
  for (const [job, src] of [['builder', 'hammer'], ['mechanic', 'wrench'], ['appraiser', 'magic']]) {
    const page = await open(t, job);
    const r = await page.evaluate(() => {
      const { s, step } = cb, m = s.mobs.getChildren().find(m => m.getData('pre') === 'sk'), out = { stages: [] };
      for (let i = 0; i < 3; i++) {
        log.length = 0; s.comboRestUntil = 0; s.comboStage = i - 1; const at = s.time.now; s.startComboStage(i, 1);
        const start = s.weapon().stages[i].startup;
        for (let k = 0; k < 70; k++) step();
        out.stages.push({ start, log: log.map(l => ({ ...l, at: l.at - at })) });
      }
      /* 打中 */
      m.body.enable = true; m.setPosition(s.hero.x + 70, m.getData('baseY')).setVelocity(0, 0); m.body.updateFromGameObject();
      m.setData({ hp: 1, maxhp: 9, home: m.x, dead: false, lockUntil: Infinity });
      log.length = 0; s.comboRestUntil = 0; s.comboStage = -1; s.lastAtk = 0; s.attack(1); for (let k = 0; k < 60; k++) step();
      out.hit = log.filter(l => l.kind === 'hit');
      s.mobs.getChildren().forEach(m => { m.body.enable = false; });
      out.cues = [0, 1, 2].map(stage => sfxCues('attack', { stage })[0][0]);
      return out;
    });
    const m = job + JSON.stringify(r);
    r.stages.forEach(({ start, log }, stage) => {
      const press = log.filter(l => l.kind === 'attack'), cast = log.filter(l => l.kind === 'cast');
      assert.ok(press.length === 1 && press[0].at === 0 && press[0].stage === stage, '按下立刻有聲音 ' + m);
      assert.equal(cast.length, job === 'appraiser' ? 1 : 0, m);
      if (cast.length) assert.ok(cast[0].at >= start - 1 && cast[0].at < start + 34 && cast[0].stage === stage, '出手聲對準法球 ' + m);
    });
    assert.ok(r.hit.length === 1 && r.hit[0].src === src && r.hit[0].killed === true, m);
    assert.deepEqual(r.cues, { builder: ['swing-hammer', 'swing-hammer', 'swing-hammer'], mechanic: ['swing-wrench', 'swing-wrench', 'throw-wrench'], appraiser: ['charge', 'charge', 'charge'] }[job]);
    await page.context().browser().close();
  }
});

test('v58 所有遊戲事件都對得到音效檔；檔案載不到時改用內建合成音，不會變成沒聲音', { timeout: 120000 }, async t => {
  const ok = await open(t, 'mechanic');
  const cues = await ok.evaluate(() => {
    const names = NAMELESS_SOUND.map(k => [k]);
    for (const job of ['builder', 'mechanic', 'appraiser']) for (const stage of [0, 1, 2]) for (const k of ['attack', 'cast', 'magic', 'magicStart']) names.push(...sfxCues(k, { job, stage }));
    for (const form of ['狼', '蝙蝠', '霧']) names.push(...sfxCues('attack', { form }), ...sfxCues('jump', { form }), ...sfxCues('transform', { form }));
    for (const src of ['hammer', 'wrench', 'magic', 'claw']) names.push(...sfxCues('hit', { src, crit: true, killed: true }));
    names.push(...sfxCues('hit', { src: 'magic', job: 'appraiser', stage: 2 }));
    names.push(...sfxCues('hit', { light: true }), ...sfxCues('hit', { guard: true }), ...sfxCues('hit', { crash: true }), ...sfxCues('transform', { revert: true }));
    for (const k of ['hurt', 'dash', 'boom', 'jump', 'door', 'heal']) names.push(...sfxCues(k)); names.push(...sfxCues('land'), ...sfxCues('land', { hard: true }));
    return names.map(c => c[0]);
  });
  cues.push('dove-coo', 'dove-wing', /* v96 信鳥：bird-post.js 直接放 */ 'story-knock', 'story-whisper', 'story-murmur', 'story-hum', /* v97 劇情的聲音：story-beats.js 組名字 */ ...CUES, ...await ok.evaluate(() => SfxWorld.allKeys())); /* 腳步、怪聲的名字是組出來的 */
  assert.deepEqual([...new Set(cues)].sort(), Object.keys(FILES).sort());
  await ok.waitForFunction(() => AudioSfx.loaded('swing-wrench') === SFX_FILES['swing-wrench'].n);
  assert.equal(await ok.evaluate(() => AudioSfx.loaded('swing-hammer')), 0, '別職業的聲音不必載入');
  assert.ok(await ok.evaluate(() => offline) <= 1, '解碼共用一個環境，iPhone 才不會撞到數量上限');
  /* 分區的機關音效：在外面不下載，走進那一區就備好 */
  const zoned = Object.keys(FILES).filter(k => FILES[k].z?.split(' ').includes('pro-03')); assert.ok(zoned.length >= 7);
  assert.deepEqual(await ok.evaluate(ks => ks.filter(k => AudioSfx.loaded(k)), zoned), []);
  await ok.evaluate(() => AudioSfx.prepare(S.job, zoneSounds('pro-03')));
  await ok.waitForFunction(ks => ks.every(k => AudioSfx.loaded(k) === SFX_FILES[k].n), zoned);
  const zoned5 = Object.keys(FILES).filter(k => FILES[k].z?.split(' ').includes('pro-05')); assert.ok(zoned5.length >= 6);
  await ok.evaluate(() => AudioSfx.prepare(S.job, zoneSounds('pro-05')));
  await ok.waitForFunction(ks => ks.every(k => AudioSfx.loaded(k) === SFX_FILES[k].n), zoned5);
  const events = ['attack', 'hit', 'magic', 'magicStart', 'dash', 'boom', 'cast', 'ui-click', 'loot-get', 'quiz-ok',
    'quiz-wrong', 'puzzle-solved', 'foe-roar', 'jump', 'gag-meow', 'gag-pop'];
  const play = p => p.evaluate(events => {
    return Object.fromEntries(events.map(k => {
      AudioSfx.stopAll();
      const done = playSfx(k, { job: k === 'cast' ? 'appraiser' : 'mechanic', src: 'wrench', stage: 0 });
      return [k, done && AudioSfx.activeCount() > 0];
    }));
  }, events);
  const expected = Object.fromEntries(events.map(k => [k, true]));
  assert.deepEqual(await play(ok), expected);
  await ok.context().browser().close();
  const none = await open(t, 'mechanic', { noFiles: true });
  assert.equal(await none.evaluate(() => AudioSfx.loaded('swing-wrench')), 0);
  assert.deepEqual(await play(none), expected);
});
