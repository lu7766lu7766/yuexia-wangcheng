/* v96 信鳥：一趟怎麼走（不開瀏覽器）。人在旁邊才收得到、走掉就把信帶回去、烏鴉一趟最多嚇一次、可以一直重放 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { BIRD, BirdLogic } = require('../js/puzzles/bird-post.js');

const make = (win = [2260, 130], stay = 2.2) => BirdLogic.make([2050, 324], win, stay);
/* 走到下一次回到架上，記下發生的事與秒數 */
function trip(b, near, crow = () => false) {
  const log = []; let t = 0;
  assert.equal(BirdLogic.send(b), true);
  for (; t < 40 && b.state !== 'perch'; t += 1 / 60) { const ev = BirdLogic.step(b, 1 / 60, near(t, b), crow(t, b)); if (ev) log.push(ev); }
  return { log, t };
}

test('一直待在旁邊：進窗、帶信回來、收到；一趟 6 秒上下', () => {
  const b = make(), r = trip(b, () => true);
  assert.deepEqual(r.log, ['in', 'back', 'got']);
  assert.ok(Math.abs(r.t - BirdLogic.trip(b)) < .1 && r.t < 6.5, '一趟 ' + r.t);
  assert.equal(b.got, true);
  assert.equal(BirdLogic.send(b), false, '收過的不用再放');
});

test('人先走了：找人、等不到就把信帶回去，再放一次就收得到', () => {
  const b = make(), r = trip(b, () => false);
  assert.deepEqual(r.log, ['in', 'back', 'seek', 'gone', 'home']);
  assert.equal(b.got, false);
  assert.deepEqual(trip(b, () => true).log, ['in', 'back', 'got']);
});

test('在牠找人的那幾秒趕回來，還是收得到', () => {
  const b = make(), r = trip(b, (t, x) => x.state === 'seek' && x.t > BIRD.wait - .5);
  assert.deepEqual(r.log, ['in', 'back', 'seek', 'got']);
});

test('烏鴉一趟最多嚇到一次，最多晚 2 秒；去程不受影響', () => {
  const calm = trip(make(), () => true).t, b = make(), r = trip(b, () => true, () => true);
  assert.deepEqual(r.log, ['in', 'back', 'scare', 'got']);
  assert.ok(r.t - calm < BIRD.upset + .1, '晚了 ' + (r.t - calm));
});

test('飛在路上不能再放；位置連續，不會一格跳很遠', () => {
  const b = make([1598, 135], 2.4); BirdLogic.send(b);
  assert.equal(BirdLogic.send(b), false);
  let last = [b.x, b.y];
  for (let i = 0; i < 1200 && b.state !== 'perch'; i++) {
    BirdLogic.step(b, 1 / 60, false, i === 200);
    if (b.state !== 'in' && b.state !== 'perch') { const d = Math.hypot(b.x - last[0], b.y - last[1]); assert.ok(d < 45, b.state + ' 跳了 ' + d); }
    last = [b.x, b.y];
  }
});

test('第二站先放遠的、再走去放近的，走回來兩封都接得到', () => {
  const far = BirdLogic.make([1400, 324], [1598, 135], 2.4), close = BirdLogic.make([1090, 324], [1200, 110], .5);
  const walk = (1270 - 1220) / 200; /* 兩個範圍之間的空地 */
  assert.ok(BirdLogic.trip(far) > BirdLogic.trip(close) + 1.5);
  assert.ok(BirdLogic.trip(far) + BIRD.wait > BirdLogic.trip(close) + walk + 2.5, '收完近的走回去還來得及');
  assert.ok(1400 - 130 > 1090 + 130, '兩個範圍不重疊：站中間接不到兩隻');
});
