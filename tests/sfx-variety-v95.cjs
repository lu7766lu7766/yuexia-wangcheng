/* v95 音效不單調：同一種聲音的幾個版本要「一輪全播過才重來」，不連播同一聲；常聽到的每一下亮度、音高都有差。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('戰士揮鎚與命中 48 下：四個版本平均輪流、不連兩次同一聲，每一下音高與亮度都不同', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.mouse.click(5, 5);
  await page.evaluate(() => { S.job = 'builder'; AudioSfx.unlock(); AudioSfx.prepare('builder', ['swing-hammer', 'hit-hammer']); });
  await page.waitForFunction(() => AudioSfx.loaded('swing-hammer') === 4 && AudioSfx.loaded('hit-hammer') === 4);
  const played = await page.evaluate(async () => {
    const out = { swing: [], hit: [] }; let into = null;
    const start = AudioBufferSourceNode.prototype.start, ids = new Map();
    const shelf = BiquadFilterNode.prototype.connect;
    let bright = null;
    /* 排好的值要到下一個音訊區塊才讀得到 .value，所以直接記「設了多少」 */
    const set = AudioParam.prototype.setValueAtTime, sets = new Map();
    AudioParam.prototype.setValueAtTime = function (v, at) { sets.set(this, v); return set.call(this, v, at); };
    BiquadFilterNode.prototype.connect = function (...a) { if (this.type === 'highshelf') bright = sets.get(this.gain); return shelf.apply(this, a); };
    AudioBufferSourceNode.prototype.start = function (...a) {
      if (into) { if (!ids.has(this.buffer)) ids.set(this.buffer, ids.size); out[into].push({ v: ids.get(this.buffer), rate: +(sets.get(this.playbackRate) ?? 1).toFixed(4), bright: +(bright ?? 0).toFixed(3) }); bright = null; }
      return start.apply(this, a);
    };
    for (let i = 0; i < 48; i++) {
      into = 'swing'; playSfx('attack', { job: 'builder', stage: 1 }); into = 'hit'; playSfx('hit', { job: 'builder', src: 'hammer', stage: 1 }); into = null;
      await new Promise(r => setTimeout(r, 130));
    }
    return out;
  });
  for (const [kind, list] of Object.entries(played)) {
    assert.equal(list.length, 48, kind + ' 每一下都有聲音，實際 ' + list.length);
    for (let i = 1; i < list.length; i++) assert.notEqual(list[i].v, list[i - 1].v, `${kind} 第 ${i} 下跟上一下同一聲`);
    for (let i = 0; i < 48; i += 4) assert.equal(new Set(list.slice(i, i + 4).map(x => x.v)).size, 4, `${kind} 第 ${i / 4 + 1} 輪沒有四種都播到 ` + JSON.stringify(list.slice(i, i + 4)));
    assert.ok(new Set(list.map(x => x.rate)).size > 30, kind + ' 音高有變化');
    const b = list.map(x => x.bright); assert.ok(Math.max(...b) > 2 && Math.min(...b) < -2, kind + ' 亮度有變化 ' + [Math.min(...b), Math.max(...b)]);
  }
  assert.deepEqual(errors, []);
});
