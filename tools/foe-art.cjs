/* v94 十三種新怪的圖集安裝工具。圖到幾張裝幾張，可重複跑，不用改程式。
     node tools/foe-art.cjs <放圖集的資料夾>          檢查、複製進專案、更新尺寸資料與 sw.js
     node tools/foe-art.cjs <資料夾> --check          只檢查，不寫任何檔
   已經手動放進 assets/hd94/foes/ 的圖，資料夾就指它自己。
   每種怪要兩個檔：foe-<代號>-s.webp（4 欄 2 列共 8 格、朝右、去背）與 <代號>.json（{w,h,cols,foot,stature}）。
   沒通過檢查的那張不裝，遊戲繼續用原本的圖（沒有圖的怪用獵犬圖頂著）。 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const codex = path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || (fs.existsSync(codex) ? codex : 'playwright'));

const KINDS = ['hound', 'archer', 'merman', 'raven', 'ghost', 'spider', 'clockwork', 'mimic', 'inkslime', 'quill', 'snakehead', 'rubble', 'portrait'];
const AIRBORNE = ['raven', 'ghost', 'snakehead', 'portrait']; /* 這幾種的第一格本來就不踩地 */
const COLS = 4, ROWS = 2, DIR = 'assets/hd94/foes';

const args = process.argv.slice(2), checkOnly = args.includes('--check');
const ROOT = path.resolve(args.find(a => a.startsWith('--root='))?.slice(7) || path.join(__dirname, '..'));
const source = args.find(a => !a.startsWith('--'));
if (!source || !fs.existsSync(source)) { console.error('用法：node tools/foe-art.cjs <放圖集的資料夾> [--check]'); process.exit(2); }

const find = (dir, kind) => {
  const sheet = path.join(dir, `foe-${kind}-s.webp`), meta = [`${kind}.json`, `foe-${kind}-s.json`].map(n => path.join(dir, n)).find(f => fs.existsSync(f));
  return fs.existsSync(sheet) && meta ? { sheet, meta } : null;
};

/* 在瀏覽器裡解圖：回傳問題清單、每格最低的實心列、第一格的備援圖 */
function inspect({ data, meta, airborne }) {
  return (async () => {
    const im = new Image(); im.src = data; await im.decode();
    const { w, h, foot, stature } = meta, bad = [], bottoms = [];
    if (im.width !== w * 4 || im.height !== h * 2) return { bad: [`大小 ${im.width}×${im.height}，應該是 ${w * 4}×${h * 2}（4 欄 2 列）`] };
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true });
    let idle;
    for (let i = 0; i < 8; i++) {
      x.clearRect(0, 0, w, h); x.drawImage(im, -(i % 4) * w, -Math.floor(i / 4) * h);
      if (!i) idle = c.toDataURL('image/webp', .9);
      const d = x.getImageData(0, 0, w, h).data; let on = 0, residue = 0, low = -1, edge = 0;
      for (let y = 0; y < h; y++) for (let px = 0; px < w; px++) {
        const p = (y * w + px) * 4; if (d[p + 3] < 40) continue;
        on++; low = y; if (px === 0 || px === w - 1 || y === 0) edge++;
        const r = d[p], g = d[p + 1], b = d[p + 2];
        if ((g > 180 && g > r + 90 && g > b + 90) || (r > 180 && b > 180 && r > g + 90 && b > g + 90)) residue++;
      }
      bottoms.push(low < 0 ? null : low + 1 - foot);
      const cell = `第 ${i + 1} 格`;
      if (on < stature * stature * .05) bad.push(cell + '幾乎空白（少一格？）');
      if (residue > on * .01) bad.push(cell + '殘留底色');
      if (edge > 6) bad.push(cell + '貼到格子邊，可能被切到');
      if (low + 1 > foot + 3) bad.push(`${cell}比腳底線低 ${low + 1 - foot} 點，會陷進地板`);
      if (!i && !airborne && low + 1 < foot - 6) bad.push(`${cell}（站姿）比腳底線高 ${foot - low - 1} 點，會浮在空中`);
    }
    return { bad, bottoms, idle };
  })();
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage();
  const dst = path.join(ROOT, DIR), installed = [], rejected = [];
  try {
    for (const kind of KINDS) {
      const src = find(source, kind); if (!src) continue;
      let meta, problem;
      try { meta = JSON.parse(fs.readFileSync(src.meta, 'utf8')); } catch { problem = ['json 讀不懂']; }
      if (meta && !['w', 'h', 'foot', 'stature'].every(k => Number.isInteger(meta[k]) && meta[k] > 0)) problem = ['json 要有正整數的 w、h、foot、stature'];
      if (meta && !problem && (meta.cols ?? COLS) !== COLS) problem = [`cols 要是 ${COLS}`];
      if (meta && !problem && meta.foot > meta.h) problem = ['foot 超出格子'];
      const r = problem ? { bad: problem } : await page.evaluate(inspect, { data: 'data:image/webp;base64,' + fs.readFileSync(src.sheet).toString('base64'), meta, airborne: AIRBORNE.includes(kind) });
      if (r.bad.length) { rejected.push(kind); console.log(`✗ ${kind}：${r.bad.join('；')}`); continue; }
      installed.push(kind); console.log(`✓ ${kind}　各格最低點離腳底線：${r.bottoms.join(' ')}`);
      if (checkOnly) continue;
      fs.mkdirSync(dst, { recursive: true });
      const to = path.join(dst, `foe-${kind}-s.webp`);
      if (path.resolve(src.sheet) !== to) fs.copyFileSync(src.sheet, to);
      const { w, h, foot, stature } = meta;
      fs.writeFileSync(path.join(dst, `${kind}.json`), JSON.stringify({ w, h, cols: COLS, foot, stature }) + '\n');
      fs.writeFileSync(path.join(dst, `foe-${kind}-idle.webp`), Buffer.from(r.idle.split(',')[1], 'base64'));
    }
  } finally { await browser.close(); }

  if (!checkOnly) {
    /* 尺寸資料＝專案裡目前有的全部（之前裝過的照留） */
    const have = KINDS.filter(k => find(dst, k));
    const rows = have.map(k => { const m = JSON.parse(fs.readFileSync(find(dst, k).meta, 'utf8')); return `  ${k}:{w:${m.w},h:${m.h},foot:${m.foot},stature:${m.stature}}`; });
    fs.writeFileSync(path.join(ROOT, 'js/foes/foes-more-art.js'), '"use strict";\n/* 新怪圖集的尺寸：由 tools/foe-art.cjs 產生，不要手改。沒列到的怪用獵犬圖頂著。 */\nconst MORE_FOE_SHEETS={\n' + rows.join(',\n') + '\n};\n');
    /* sw.js：放進「下載全部」清單（首次載入不抓） */
    const file = path.join(ROOT, 'sw.js'), anchor = '  "assets/hd90/chars/foe-rollbug-idle.webp",\n';
    let sw = fs.readFileSync(file, 'utf8').replace(/  "assets\/hd94\/foes\/[^"]+",\n/g, '');
    if (!sw.includes(anchor)) throw Error('sw.js 找不到插入位置');
    sw = sw.replace(anchor, anchor + have.map(k => `  "${DIR}/foe-${k}-s.webp",\n  "${DIR}/foe-${k}-idle.webp",\n`).join(''));
    fs.writeFileSync(file, sw);
  }
  const missing = KINDS.filter(k => !installed.includes(k) && !find(dst, k));
  console.log(`${checkOnly ? '檢查通過' : '裝好'} ${installed.length} 張；退回 ${rejected.length} 張；還沒有圖（用獵犬頂著）：${missing.join(' ') || '無'}`);
  process.exitCode = rejected.length ? 1 : 0;
})();
