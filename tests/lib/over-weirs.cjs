/* 測試用：按住方向走的時候，遇到水池兩端升起來的擋水石牆就像玩家一樣跳過去。呼叫的人自己按住與放開方向鍵。
   done(arg)＝頁面裡跑的判斷，到了就回傳 true；dir＝1 往右、-1 往左。 */
module.exports = async function overWeirs(page, dir, done, arg, { timeout = 25000, hold = 260 } = {}) {
  for (let hops = 0; hops < 8; hops++) {
    const got = await (await page.waitForFunction(([src, arg, d]) => {
      if ((window.__done ||= {})[src] === undefined) window.__done[src] = (0, eval)('(' + src + ')');
      if (window.__done[src](arg)) return 'there';
      const h = battleScene?.hero; if (!h?.body?.blocked.down) return false;
      return battleScene.ledges.some(l => { const m = (l.x1 + l.x2) / 2; return l.lift && l.x2 - l.x1 < 40 && l.top < h.body.bottom - 14 && l.top > h.body.bottom - 125 && (m - h.x) * d > 0 && Math.abs(m - h.x) < 34; }) && 'weir';
    }, [done.toString(), arg, dir], { timeout, polling: 'raf' })).jsonValue();
    if (got === 'there') return;
    await page.keyboard.down('Space'); await page.waitForTimeout(hold); await page.keyboard.up('Space'); await page.waitForTimeout(250);
  }
  throw new Error('擋水石牆跳不過去');
};
