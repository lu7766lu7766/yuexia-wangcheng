/* T-95 教師投入狀況的純計算：不載網頁或登入元件。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/story/teacher-cloud-plan.js');

const time = (day, hour = 12) => new Date(day + 'T' + String(hour).padStart(2, '0') + ':00:00').valueOf();
const A = (uid, data) => ({ uid, data });
const iso = day => ({ toMillis: () => time(day) });

test('逐欄驗證並保留可用的資料：錯型、超長、逾限、無效日期、壞時間戳', () => {
  const days = Object.fromEntries(Array.from({ length: 410 }, (_, i) =>
    [new Date(Date.UTC(2025, 0, i + 1)).toISOString().slice(0, 10), 140000]));
  const [good, bad] = P.normalize([
    A('first', { cls: 'X102', seat: 3, at: iso('2026-12-25'), name: '名'.repeat(90), email: 'a'.repeat(500), ver: '98',
      stats: { sec: 1e10, lv: '9', kills: -1, loot: Infinity, right: 75, total: 10, boss: true, job: 'builder' }, days }),
    A('second', { cls: ['A'], seat: 0, at: { toMillis() { throw new Error('壞時間戳'); } }, name: {}, stats: [],
      days: { '2026-02-29': 5, '2026-12-25': '60', '2026-12-26': 0, '2026-12-27': -1, '2026-12-28': 60, '2026-12-32': 5 } })
  ]);
  assert.deepEqual(good.stats, { sec: 1e9, right: 10, total: 10, boss: true, job: 'builder' });
  assert.equal(good.name.length, 60);
  assert.equal(good.email.length, 320);
  assert.equal(good.at, time('2026-12-25'));
  assert.equal(Object.keys(good.days).length, 400);
  assert.equal(Object.keys(good.days)[0], '2025-01-11');
  assert.ok(Object.values(good.days).every(sec => sec === 86400));
  assert.deepEqual(bad, { uid: 'second', cls: '', seat: null, at: null, name: '', email: '', ver: '', stats: {},
    days: { '2026-12-26': 0, '2026-12-28': 60 } });
  assert.equal(P.ratio(bad.stats), null);
});

test('時數涵蓋今天與前六天，封存按實際遊玩日，班級與同座號分組各自獨立', () => {
  const rows = P.normalize([
    A('one', { cls: '102', seat: 7, at: iso('2026-12-31'), stats: { sec: 5400 }, days: { '2026-12-24': 60, '2026-12-25': 630, '2026-12-31': 600, '2027-01-01': 3600 } }),
    A('two', { cls: '102', seat: 7, at: iso('2026-12-31'), stats: { sec: 7200 }, days: { '2026-12-23': 7200 } }),
    A('three', { cls: '9', seat: 7, at: iso('2026-12-31'), stats: { sec: 3600 } }),
    A('four', { cls: '9', seat: 8, at: iso('2026-12-31'), stats: { sec: 0 }, days: {} })
  ]);
  const today = '2026-12-31', archive = '2026-12-24';
  assert.deepEqual(P.classes(rows), ['9', '102']);
  const group = P.rowsFor(rows, { cls: '102', today });
  assert.deepEqual(group.map(r => [r.week, r.duplicate]), [[1230, true], [0, true]]);
  assert.deepEqual(P.summary(group), { people: 2, average: 6300, active: 1 });
  assert.deepEqual(P.rowsFor(rows, { archive, today }).map(r => r.uid), ['one', 'three']);
  assert.deepEqual(P.rowsFor(rows, { archive, today, archived: true }).map(r => r.uid), ['two', 'four']);
  assert.equal(P.rowsFor(rows, { archive: today, today }).length, 0, '封存日當天算前期');
  assert.equal(P.dayKey(time('2026-03-08', 23)), '2026-03-08');
});

test('依座號、時數、進度與答對率排序，空值在兩種方向都放最後', () => {
  const rows = P.rowsFor(P.normalize([
    A('a', { cls: '101', seat: 12, name: '學生 12', stats: { sec: 60, lit: 1, guards: 1e9, right: 1, total: 2 } }),
    A('b', { cls: '101', seat: 2, name: '學生 2', stats: { sec: 600, lit: 2, guards: 1, right: 4, total: 5 } }),
    A('c', { cls: '101', seat: '3', name: '學生 3', stats: {} })
  ]));
  const seq = (key, dir) => P.sorted(rows, key, dir).map(r => r.uid);
  assert.deepEqual(seq('seat'), ['b', 'a', 'c']);
  assert.deepEqual(seq('seat', -1), ['a', 'b', 'c']);
  assert.deepEqual(seq('name'), ['b', 'c', 'a']);
  assert.deepEqual(seq('progress', -1), ['b', 'a', 'c']);
  assert.deepEqual(seq('ratio'), ['a', 'b', 'c']);
  assert.deepEqual(seq('sec', -1), ['b', 'a', 'c']);
});

test('CSV 有 BOM、CRLF、完整每日資料與欄位跳脫，擋各種公式開頭', () => {
  const names = ['=1+1', '+1', '-1', '@cmd', '\t字', '  =1', '王,"小明"\n同學'];
  const rows = P.rowsFor(P.normalize(names.map((name, i) =>
    A('u' + i, { cls: '101', seat: i + 1, name, email: 'user@example.test', days: { '2026-12-24': 15 }, stats: { sec: 15 } }))));
  const csv = P.csv(rows);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /遊玩秒數.*每日秒數.*\r\n/);
  for (const name of names.slice(0, 6)) assert.ok(csv.includes(",'" + name + ','));
  assert.ok(csv.includes(',"王,""小明""\n同學",user@example.test,15,'));
  assert.ok(csv.includes('"{""2026-12-24"":15}"'));
  assert.ok(csv.endsWith('\r\n'));
});
