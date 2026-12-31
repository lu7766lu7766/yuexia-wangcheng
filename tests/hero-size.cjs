/* 人物大小守則（AGENTS.md「角色與戰鬥」）：同一個角色不管做什麼動作、哪一格，畫出來都要一樣大。
   使用者回報過很多次「跳躍變小」「待機移動攻擊大小不一」「三連擊會縮小」，每次都是新圖比站立圖畫得小、卻照同一個站高放進遊戲。
   這裡不信資料表寫的數字：拿站立圖的頭當尺，照遊戲實際的縮放畫出每一格，量出頭是站立時的幾倍。
   蹲低、前傾會讓整個人變矮，但頭不會變小，所以量頭最準。新增或更換任何角色圖，這支都要過。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const MEDIAN = [.9, 1.11], FRAME = [.86, 1.17], SURE = .74; /* 一個動作的中位數、單格的上下限；相似度不到 SURE 的格子（仰頭、被手或披風擋住）量不準，不判 */

/* 看圖確認過大小沒問題、但量不準的格子（舉起的手臂或頭髮蓋住臉）。只有真的看過圖才可以加 */
const HIDDEN = { 'builder-f': { hurt: [1, 2], run: [21], atk1: [0], atk2: [5, 6], atk3: [0, 2] } };

for (const job of ['builder', 'mechanic', 'appraiser']) for (const gender of ['男版', '女版'])
  test(`${job} ${gender}：每個動作、每一格的人物都跟站立時一樣大`, { timeout: 120000 }, async t => {
    const browser = await chromium.launch({ channel: 'chrome' });
    t.after(() => browser.close());
    const page = await browser.newPage({ serviceWorkers: 'block' });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') return route.abort();
      const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
      return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
    });
    await page.goto('http://localhost');
    await page.waitForFunction(() => preloadState.done);
    await page.evaluate(async ([job, gender]) => { TRIAL.on = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(job); pickGender(gender); startGame(); }, [job, gender]);
    await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 40000 });
    const rows = await page.evaluate(() => {
      phaserGame.loop.sleep();
      const s = battleScene, sheet = s.cfg.sheet, art = sheet.slice(5), heads = HEAD_ANCHORS[art];
      const Z = .6 * 300, C = 64; /* 站高一律畫成 180 px；C＝取樣格半寬 */
      const actionOf = key => key === sheet ? 'idle' : key.startsWith('hero42-') ? key.split('-').pop() : key.replace(sheet + '-', '').replace('-sheet', '');
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = C * 2;
      const q = canvas.getContext('2d', { willReadFrequently: true });
      /* 以頭為中心，照遊戲的縮放（站高）畫出來；zoom、turn 給樣板用 */
      const draw = (key, i, zoom = 1, turn = 0, flip = 1) => {
        const pose = s.heroPoses[key], n = pose[1].length / 2, tex = s.textures.get(key), f = n === 1 ? tex.get() : tex.get(i);
        const stature = Array.isArray(pose[0]) ? pose[0][i] : i === n - 1 && pose[2] || pose[0], k = Z / stature * zoom, h = heads[actionOf(key)][i];
        q.setTransform(1, 0, 0, 1, 0, 0); q.fillStyle = '#888899'; q.fillRect(0, 0, C * 2, C * 2);
        q.translate(C, C); q.scale(flip, 1); q.rotate(turn * Math.PI / 180);
        q.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, -h[0] * k, -h[1] * k, f.cutWidth * k, f.cutHeight * k);
        const d = q.getImageData(0, 0, C * 2, C * 2).data, g = new Float32Array(C * C * 4);
        for (let p = 0; p < g.length; p++) g[p] = d[p * 4] * .3 + d[p * 4 + 1] * .59 + d[p * 4 + 2] * .11;
        return g;
      };
      const R0 = heads.idle[0][3] * Z / 300 * 1.25;
      /* 樣板：站立圖的頭，放大縮小與轉動後取圓內的點 */
      const cache = {}, model = (zoom, turn, flip) => cache[[zoom, turn, flip]] ||= (() => {
        const g = draw(sheet, 0, zoom, turn, flip), r = Math.floor(R0 * zoom), at = [], v = [];
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) { at.push(y * C * 2 + x); v.push(g[(C + y) * C * 2 + C + x]); }
        const m = v.reduce((a, b) => a + b) / v.length; let e = 0;
        for (let i = 0; i < v.length; i++) { v[i] -= m; e += v[i] * v[i]; }
        return { at: Int32Array.from(at), v: Float32Array.from(v), e: Math.sqrt(e), r };
      })();
      const score = (g, m, cx, cy) => {
        const o = cy * C * 2 + cx, n = m.at.length; let sum = 0, sq = 0, dot = 0;
        for (let i = 0; i < n; i++) { const p = g[o + m.at[i]]; sum += p; sq += p * p; dot += p * m.v[i]; }
        return dot / (m.e * Math.sqrt(Math.max(1, sq - sum * sum / n)));
      };
      const out = [];
      for (const key of Object.keys(s.heroPoses)) {
        const action = actionOf(key), pose = s.heroPoses[key];
        if (action === 'idle' || !pose || !heads[action] || !s.textures.exists(key)) continue;
        const list = [];
        for (let i = 0; i < pose[1].length / 2; i++) {
          const h = heads[action][i]; if (!h) continue;
          const g = draw(key, i); let best = [-1, 0];
          for (let z = 68; z <= 132; z += 4) for (const d of [-16, 0, 16]) {
            const m = model(z / 100, Math.round((h[2] + d) / 8) * 8, h[4] || 1), far = Math.min(C - m.r - 1, 16);
            let top = [-1, 0, 0];
            for (let y = -far; y <= far; y += 3) for (let x = -far; x <= far; x += 3) { const v = score(g, m, C + x, C + y); if (v > top[0]) top = [v, x, y]; }
            for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const X = top[1] + x, Y = top[2] + y; if (Math.max(Math.abs(X), Math.abs(Y)) + m.r < C) top[0] = Math.max(top[0], score(g, m, C + X, C + Y)); }
            if (top[0] > best[0]) best = [top[0], z / 100];
          }
          list.push([i, best[1], +best[0].toFixed(2)]);
        }
        out.push([action, list]);
      }
      return out;
    });
    const bad = [], report = [], hidden = HIDDEN[job + (gender === '男版' ? '-m' : '-f')] || {};
    for (const [action, list] of rows) {
      const sure = list.filter(f => f[2] >= SURE && !hidden[action]?.includes(f[0])), sizes = sure.map(f => f[1]).sort((a, b) => a - b), mid = sizes[sizes.length >> 1];
      report.push(`${action} ${mid ?? '量不準'}（${sizes[0]}～${sizes.at(-1)}，${sure.length}/${list.length} 格）`);
      if (sizes.length && (mid < MEDIAN[0] || mid > MEDIAN[1])) bad.push(`${action} 整體是站立時的 ${mid} 倍`);
      for (const [i, size, v] of sure) if (size < FRAME[0] || size > FRAME[1]) bad.push(`${action} 第 ${i} 格是站立時的 ${size} 倍（相似度 ${v}）`);
    }
    t.diagnostic(report.join('；'));
    assert.ok(rows.length >= 5, '動作數 ' + rows.length);
    assert.ok(rows.flatMap(r => r[1]).filter(f => f[2] >= SURE).length >= rows.flatMap(r => r[1]).length * .5, '至少一半的格子要量得準：' + report);
    assert.deepEqual(bad, [], '人物忽大忽小，改那一格的 stature／statures：\n' + bad.join('\n'));
  });
