/* 每間房的目標、開場白、提示掃一遍：所有狀態都有字、資料表沒有用不到的列、手機上放得進框。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const textStates = require('./helpers/text-states.js');
const ROOT = path.join(__dirname, '..');
/* 在資料表外面再改一次字的（zone-ch1-run.js 的 retarget） */
const WRAPPED = ['stack-6.goal', 'frames-6.goal', 'giant-6.goal'];

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' })).newPage(), errors = [];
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
  await textStates(page);
  return page;
}

test('v97 文字表：每間房每種狀態都有字，每一列都用得到，沒有另外手寫的分支', { timeout: 300000 }, async t => {
  const page = await open(t);
  const bad = await page.evaluate(wrapped => {
    const bad = [], fired = [];
    for (const [key, d] of Object.entries(ZONES.rooms)) for (const field of ['goal', 'doneGoal', 'intro']) {
      d[field]?.rows?.slice(0, -1).forEach((row, i) => {
        const when = row[0], seen = { id: `${key}.${field} 第 ${i + 1} 列`, n: 0 };
        row[0] = (w, room) => { const yes = when(w, room); if (yes) seen.n++; return yes; };
        fired.push(seen);
      });
      if (typeof d[field] === 'string' && !d[field].trim()) bad.push(`${key}.${field} 是空的`);
    }
    const all = textStates.all();
    for (const [id, states] of Object.entries(all)) {
      const key = id.slice(0, id.lastIndexOf('.')), field = id.slice(id.lastIndexOf('.') + 1);
      for (const s of states) if (typeof s.text !== 'string' || !s.text.trim() || /undefined|null|NaN|\[object/.test(s.text)) { bad.push(id + ' ' + JSON.stringify(s)); break; }
      if (!ZONES.rooms[key][field].rows && !wrapped.includes(id) && new Set(states.map(s => s.text)).size > 1) bad.push(id + ' 用程式分支寫字，請改成 textTable');
    }
    return [...bad, ...fired.filter(f => !f.n).map(f => f.id + ' 沒有任何狀態會用到')];
  }, WRAPPED);
  assert.deepEqual(bad, []);
});

test('v97 文字表：667×375 手機上，目標、開場白、提示都放得進框', { timeout: 300000 }, async t => {
  const page = await open(t);
  await page.evaluate(async () => { TRIAL.on = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  const got = await page.evaluate(() => {
    const goals = new Set(), says = new Set();
    for (const [id, states] of Object.entries(textStates.all())) for (const s of states) (id.endsWith('.intro') ? says : goals).add(s.text);
    for (const d of Object.values(ZONES.rooms)) {
      for (const f of ['goal', 'doneGoal']) if (typeof d[f] === 'string') goals.add(d[f]);
      for (const f of ['intro', 'doneText']) if (typeof d[f] === 'string') says.add(d[f]);
      for (const h of d.hints || []) if (typeof h.text === 'string') says.add(h.text);
    }
    const scene = battleScene, q = scene.quest, tip = document.getElementById('tutorialMsg'), bad = [];
    scene.scene.pause();
    const probe = (text, goal, puzzle) => {
      document.body.classList.toggle('in-puzzle', puzzle);
      tip.classList.remove('hint-faded'); tip.textContent = text;
      if (goal) tip.dataset.goal = goal; else delete tip.dataset.goal;
      const r = tip.getBoundingClientRect();
      if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 || r.height > innerHeight * .45 || tip.scrollWidth > tip.clientWidth + 1)
        bad.push((goal || text) + ' ' + [r.left, r.top, r.right, r.bottom, tip.scrollWidth, tip.clientWidth].map(Math.round));
    };
    for (const text of says) for (const puzzle of [false, true]) probe(text, '', puzzle);
    for (const goal of goals) {
      probe('', goal, true); /* 盤面房：目標寫在提示框裡 */
      q.goalT.setText(goal); if (q.goalT.width > 1100) bad.push(goal + ' 目標字寬 ' + q.goalT.width);
    }
    return { goals: goals.size, says: says.size, bad };
  });
  console.log(`目標 ${got.goals} 種、開場白與提示 ${got.says} 種`);
  assert.deepEqual(got.bad, []);
});
