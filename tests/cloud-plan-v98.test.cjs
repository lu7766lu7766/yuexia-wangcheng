/* 線上存檔的規則（純函式）：設計稿「登入或打開遊戲時」那張表的每一列，加上登出、換帳號、共用裝置、額度用完。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const Plan = require('../js/cloud/cloud-plan.js');

const ME = 'uid-me', OTHER = 'uid-other';
/* 本機：上次和線上對在第 3 版；dirty＝之後又玩出新進度 */
const local = (more = {}) => ({ owner: ME, run: 'r1', n: 3, rev: 'v3', base: 'A', mark: 'A', ...more });
const dirty = (more = {}) => local({ mark: 'B', ...more });
const remote = (more = {}) => ({ n: 3, rev: 'v3', run: 'r1', mark: 'A', ...more });
const newer = (more = {}) => remote({ n: 4, rev: 'v4', mark: 'C', ...more });

test('表：本機沒有進度 → 有線上的就直接用；兩邊都沒有就沒事', () => {
  assert.equal(Plan.decide(ME, null, remote()), 'download');
  assert.equal(Plan.decide(ME, null, null), 'idle');
});
test('表：是本人的、沒有新進度、線上較新 → 直接用線上的', () => {
  assert.equal(Plan.decide(ME, local(), newer()), 'download');
  assert.equal(Plan.decide(ME, local(), newer({ run: 'r2' })), 'download', '在別台開了新的一局也是');
  assert.equal(Plan.decide(ME, local(), remote()), 'same', '沒變就什麼都不做');
});
test('表：是本人的、有新進度、線上沒變 → 上傳', () => {
  assert.equal(Plan.decide(ME, dirty(), remote()), 'upload');
});
test('表：是本人的、有新進度、線上也變了 → 合在一起', () => {
  assert.equal(Plan.decide(ME, dirty(), newer()), 'merge');
  assert.equal(Plan.decide(ME, dirty(), remote({ rev: 'x', mark: 'C' })), 'merge', '版次數字一樣、記號不同（刪掉重建過）也要合');
  assert.equal(Plan.decide(ME, local(), remote({ n: 1, rev: 'x', mark: 'C' })), 'merge', '線上版次比較小：不默默蓋掉任何一邊');
});
test('表：都是本人的、但不是同一局，兩邊都有新的 → 一定問，不自己合', () => {
  assert.equal(Plan.decide(ME, dirty(), newer({ run: 'r2' })), 'choose');
  assert.equal(Plan.decide(ME, local({ n: 0, rev: '', base: '', mark: 'B' }), newer({ run: 'r2' })), 'choose', '登入著新開的一局');
});
test('表：玩家剛從紀錄格讀回來 → 照讀的那份、線上那份先留好；不管版次高低、是不是同一局，結果都一樣', () => {
  for (const mine of [local({ base: '' }), local({ n: 1, rev: 'v1', base: '' }), dirty()])
    for (const cloud of [remote({ mark: 'Z' }), newer(), newer({ run: 'r2' })])
      assert.equal(Plan.decide(ME, { ...mine, back: true }, cloud), 'rewind');
  assert.equal(Plan.decide(ME, local({ base: '', back: true }), remote()), 'same', '讀回來的跟線上一模一樣：不用做事');
  const sent = { uid: ME, run: 'r1', from: 3, rev: 'v4', mark: 'C' };
  assert.equal(Plan.adoptPending(ME, { ...dirty(), back: true }, newer(), [sent]).n, 3, '不可以當成「剛傳到一半」認回來，那樣會蓋掉線上較新的');
});
test('表：沒有主人、線上沒有 → 問「這是你的進度嗎」', () => {
  assert.equal(Plan.decide(ME, local({ owner: '', n: 0, rev: '', base: '' }), null), 'claim');
});
test('表：沒有主人、線上有 → 先問是不是自己的，再合或選；內容完全一樣只要記下版次', () => {
  assert.equal(Plan.decide(ME, local({ owner: '', n: 0, rev: '', base: '' }), newer()), 'choose');
  assert.equal(Plan.decide(ME, local({ owner: '', n: 0, rev: '', base: '' }), remote()), 'link');
  assert.equal(Plan.decide(ME, local({ owner: '', n: 0, rev: '', base: '' }), remote({ run: 'r2' })), 'choose', '記號一樣但不是同一局，不當成同一份');
});
test('表：是別人的 → 不管線上有沒有、有沒有新進度，一律不上傳', () => {
  for (const mine of [local({ owner: OTHER }), dirty({ owner: OTHER }), dirty({ owner: OTHER, n: 0 })])
    for (const cloud of [null, remote(), newer(), remote({ mark: mine.mark })]) {
      assert.equal(Plan.decide(ME, mine, cloud), cloud ? 'foreign-cloud' : 'foreign');
      assert.equal(Plan.shouldPush({ uid: ME, local: mine, now: 1e9, last: 0, force: true }), false);
    }
});
test('線上那份被刪掉（在別台刪的）：傳過的本機進度要再問一次，不默默傳回去；沒傳成功過的直接傳', () => {
  assert.equal(Plan.decide(ME, local(), null), 'claim');
  assert.equal(Plan.decide(ME, local({ n: 0, rev: '', base: '' }), null), 'upload');
});
test('傳到一半關頁：線上那版是自己傳的就認回來，不用再合一次', () => {
  const sent = { uid: ME, run: 'r1', from: 3, rev: 'v4', mark: 'B' }, cloud = newer({ mark: 'B' });
  const back = Plan.adoptPending(ME, dirty(), cloud, [sent]);
  assert.deepEqual([back.n, back.rev, back.base], [4, 'v4', 'B']);
  assert.equal(Plan.decide(ME, back, cloud), 'same');
  assert.equal(Plan.decide(ME, Plan.adoptPending(ME, dirty({ mark: 'D' }), cloud, [sent]), cloud), 'upload', '之後又玩了：接著傳');
  for (const other of [{ ...sent, uid: OTHER }, { ...sent, run: 'r9' }, { ...sent, from: 2 }, { ...sent, rev: 'zz' }])
    assert.equal(Plan.decide(ME, Plan.adoptPending(ME, dirty(), newer(), [other]), newer()), 'merge', '認不出是自己傳的：合在一起');
  assert.equal(Plan.adoptPending(ME, null, cloud, [sent]), null);
  assert.equal(Plan.adoptPending(ME, dirty(), cloud, 'junk').n, 3);
});
test('上傳時機：沒有新進度不傳；平常至少隔 2 分鐘；打贏、存檔、切走、登出立刻傳', () => {
  const push = more => Plan.shouldPush({ uid: ME, local: dirty(), now: 1000000, last: 1000000 - 60000, ...more });
  assert.equal(push(), false);
  assert.equal(push({ last: 1000000 - Plan.GAP }), true);
  assert.equal(push({ force: true }), true);
  assert.equal(push({ force: true, local: local() }), false, '沒有新進度');
  assert.equal(push({ force: true, held: true }), false);
  assert.equal(push({ force: true, uid: '' }), false);
  assert.equal(push({ force: true, local: null }), false);
  assert.equal(push({ force: true, local: dirty({ owner: '' }) }), false, '還沒認領的不傳');
});
test('額度用完：認得出來、停一段時間，按什麼都不傳', () => {
  assert.equal(Plan.errorKind({ code: 'resource-exhausted' }), 'quota');
  assert.equal(Plan.errorKind({ code: 'firestore/resource-exhausted' }), 'quota');
  assert.equal(Plan.shouldPush({ uid: ME, local: dirty(), now: 5, last: 0, force: true, pausedUntil: 5 + Plan.QUOTA_WAIT }), false);
  assert.equal(Plan.shouldPush({ uid: ME, local: dirty(), now: 10 + Plan.QUOTA_WAIT, last: 0, force: true, pausedUntil: 5 + Plan.QUOTA_WAIT }), true);
});
test('錯誤分類：斷網、登入過期、被規則擋、版次變了', () => {
  const kind = code => Plan.errorKind({ code });
  assert.deepEqual(['unavailable', 'auth/network-request-failed', 'timeout', 'aborted', 'failed-precondition'].map(kind), Array(5).fill('offline'));
  assert.deepEqual(['unauthenticated', 'auth/user-token-expired'].map(kind), ['auth', 'auth']);
  assert.equal(kind('permission-denied'), 'denied');
  assert.equal(kind('mismatch'), 'race');
  assert.equal(kind('invalid-argument'), 'other');
  assert.equal(Plan.errorKind(null), 'other');
});
test('登出：共用裝置一定清掉；沒傳上去就清，先放一份到紀錄格；留在這台要拿掉主人', () => {
  const plan = Plan.logoutPlan;
  assert.deepEqual(plan({ shared: true, keepHere: true, pushed: true }), { clear: true, strip: false, backup: false });
  assert.deepEqual(plan({ shared: true, keepHere: false, pushed: false }), { clear: true, strip: false, backup: true });
  assert.deepEqual(plan({ shared: false, keepHere: false, pushed: true }), { clear: true, strip: false, backup: false });
  assert.deepEqual(plan({ shared: false, keepHere: false, pushed: false }), { clear: true, strip: false, backup: true });
  assert.deepEqual(plan({ shared: false, keepHere: true, pushed: false }), { clear: false, strip: true, backup: false });
});
test('換帳號（學校改個人）：拿掉主人之後，新帳號照「沒有主人」問一次', () => {
  const stripped = local({ owner: '', n: 0, rev: '', base: '' });
  assert.equal(Plan.decide(OTHER, stripped, null), 'claim');
  assert.equal(Plan.decide(OTHER, stripped, newer({ run: 'z' })), 'choose');
  assert.equal(Plan.decide(OTHER, local(), null), 'foreign', '沒拿掉（共用裝置）就絕不傳');
});
test('太大不傳：超過 400000 字，或中文多到超過一份文件的大小', () => {
  assert.equal(Plan.tooBig('a'.repeat(Plan.MAX_CHARS)), false);
  assert.equal(Plan.tooBig('a'.repeat(Plan.MAX_CHARS + 1)), true);
  assert.equal(Plan.tooBig('字'.repeat(340000)), true);
});

const state = { job: 'builder', cls: '101', classes: { 101: { hero: { lv: 7 }, lit: ['a', 'b'], boss: 3, loot: { kills: 42, own: ['x', 'y', 'z'] },
  quest: { a: { pass: true }, b: { pass: false }, c: { pass: true } }, castle: { zones: { h: { seen: [1, 2, 3] }, m: { seen: [1] } } },
  study: { 'pro-01': { first: [true, false, true] }, review: { first: [true] } } } } };
test('摘要與統計：只算這一班；欄位不超過規則上限', () => {
  const sum = Plan.summary(state, { place: '城門', sec: 90.7 });
  assert.deepEqual(sum, { job: 'builder', lv: 7, lit: 2, boss: false, place: '城門', sec: 90 });
  assert.ok(Object.keys(sum).length <= 12);
  assert.deepEqual(Plan.progressStats(state, 5), { lv: 7, job: 'builder', kills: 42, loot: 3, cards: 5, seen: 4, lit: 2, guards: 2, boss: false, right: 2, total: 3 });
  assert.equal(Plan.milestone(state), 4);
  assert.doesNotThrow(() => { Plan.summary(null); Plan.progressStats(undefined); Plan.milestone({ classes: 5 }); });
});
test('每日秒數：同一天相加、亂寫的丟掉、超過 400 天刪最舊的', () => {
  assert.deepEqual(Plan.mergeDays({ '2027-01-01': 60, junk: 5 }, { '2027-01-01': 30, '2027-01-02': 99999 }), { '2027-01-01': 90, '2027-01-02': 86400 });
  const many = Object.fromEntries(Array.from({ length: 450 }, (_, i) => [new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), 1]));
  const kept = Object.keys(Plan.mergeDays(many, {}));
  assert.equal(kept.length, 400);
  assert.equal(kept[0], Object.keys(many)[50]);
});
test('投入狀況那一份：通得過資料庫規則的欄位與上限；數字只加不減', () => {
  const cur = { stats: { sec: 100, downs: 2, kills: 50, lv: 9, up: 'old' }, days: { '2027-01-01': 100 } };
  const doc = Plan.playerDoc({ cur, batch: { id: 'b1', days: { '2027-01-01': 20, '2027-01-02': 5 }, downs: 1, kills: 3 }, now: Plan.progressStats(state, 5),
    profile: { cls: '101', seat: 7 }, email: 'kid@example.test', name: 'x'.repeat(99), ver: '97' });
  assert.deepEqual([doc.stats.sec, doc.stats.downs, doc.stats.kills, doc.stats.up, doc.stats.lv], [125, 3, 53, 'b1', 7]);
  assert.deepEqual(doc.days, { '2027-01-01': 120, '2027-01-02': 5 });
  const rules = fs.readFileSync(path.join(__dirname, '..', 'tools/cloud/firestore.rules'), 'utf8');
  const only = rules.match(/function goodPlayer[\s\S]*?hasOnly\(\[([^\]]+)\]/)[1].match(/'(\w+)'/g).map(s => s.slice(1, -1));
  assert.deepEqual([...Object.keys(doc), 'at'].sort(), only.sort(), '欄位要和規則一樣（at 由 cloud.js 填）');
  assert.ok(Object.keys(doc.stats).length <= 24);
  assert.equal(doc.name.length, 60);
  const blank = Plan.playerDoc({ cur, batch: null, now: null, profile: { cls: '101', seat: 7 }, email: 'a@example.test', ver: '97' });
  assert.deepEqual([blank.stats.lv, blank.stats.sec, blank.stats.kills], [9, 100, 50], '這台的進度不是本人的：保留線上原本的數字');
});
test('班級座號：班級英數 1～6 字，座號 1～99', () => {
  assert.deepEqual(Plan.profile(' 101 ', '07'), { cls: '101', seat: 7 });
  assert.deepEqual(Plan.profile('A1b2C3', 99), { cls: 'A1b2C3', seat: 99 });
  for (const [c, s] of [['', 1], ['1234567', 1], ['一年', 1], ['1-1', 1], ['101', 0], ['101', 100], ['101', ''], ['101', '1.5'], ['101', '<b>']]) assert.equal(Plan.profile(c, s), null, c + ' ' + s);
});
