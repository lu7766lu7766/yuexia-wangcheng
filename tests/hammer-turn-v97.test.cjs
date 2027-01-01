/* v97 T-47②：戰士鐵鎚每一格都有透視，揮擊時鎚頭會轉，不是一直側面朝人。純資料檢查，不開瀏覽器。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ctx = vm.createContext({ Math, console });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js/hero/gear.js'), 'utf8') + ';globalThis.A=WEAPON_ANCHORS', ctx);
for (const art of ['builder-m', 'builder-f']) test('戰士鐵鎚透視：' + art, () => {
  for (const act of ['atk1', 'atk2', 'atk3', 'quake']) {
    const list = ctx.A[art][act].filter(Boolean), w = list.map(a => a[3]);
    assert.ok(list.every(a => a.length >= 5 && a[3] >= .5 && a[3] <= 1 && a[4] >= .9 && a[4] <= 1), act + ' 每一格都要有寬度比與長度比 ' + JSON.stringify(list));
    assert.ok(w.includes(1), act + ' 打中那格完全側面');
    assert.ok(new Set(w).size >= 5 && Math.min(...w) <= .68, act + ' 揮擊中鎚頭要看得出在轉 ' + w);
    for (let i = 1; i < w.length; i++) assert.ok(Math.abs(w[i] - w[i - 1]) <= .3, act + ' 相鄰兩格不能忽寬忽窄 ' + w);
  }
});
