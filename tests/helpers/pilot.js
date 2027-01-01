/* 時間敏感的操作整段在頁面裡做：每一格判斷、每一格按放。由 Node 端下指令的話，電腦忙的時候放鍵晚到，主角多走一大段，
   站台會崩、地刺又伸出來、擺錘的拍子也對不上（原速和快轉都一樣）。按鍵仍然走遊戲原本的 keydown／keyup。
   用法：await pilot(page); await page.evaluate(() => P.walk(1200)); */
module.exports = page => page.evaluate(() => {
  const frame = () => new Promise(r => requestAnimationFrame(r));
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : code, bubbles: true }));
  const pos = () => [battleScene.quest.key, Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom)];
  async function until(cond, ms, what) {
    const t0 = performance.now();
    while (!cond()) { if (performance.now() - t0 > ms) throw new Error('等不到：' + what + '，停在 ' + JSON.stringify(pos())); await frame(); }
  }
  /* 快轉時順手把時鐘往前推；原速時什麼都不做 */
  const fly = action => async (...args) => {
    let on = true;
    if (window.__turbo) (async () => { while (on) await window.__turbo.wait(50); })();
    try { return await action(...args); } finally { on = false; }
  };
  async function walk(x) {
    const right = battleScene.hero.x < x, code = right ? 'ArrowRight' : 'ArrowLeft';
    if (Math.abs(battleScene.hero.x - x) < 12) return;
    key('keydown', code);
    try { await until(() => right ? battleScene.hero.x >= x : battleScene.hero.x <= x, 15000, '走到 ' + x); } finally { key('keyup', code); }
    await until(() => Math.abs(battleScene.hero.body.velocity.x) < 5, 3000, '停下來');
  }
  /* 跳到 [x1,x2] 這塊台子上：起跳後往台子中間靠 */
  async function hop(x1, x2, top) {
    for (let i = 0; i < 4; i++) {
      const [, x, y] = pos(); if (y === top && x > x1 - 25 && x < x2 + 25) return;
      /* 台子不相連時先走到自己這塊的邊上再跳，跟真人一樣 */
      const mine = battleScene.ledges.find(p => p.top === y && x > p.x1 - 22 && x < p.x2 + 22);
      if (mine && mine.x2 < x1 && mine.x2 - x > 40) { await walk(mine.x2 - 26); i--; continue; }
      if (mine && mine.x1 > x2 && x - mine.x1 > 40) { await walk(mine.x1 + 26); i--; continue; }
      const near = Math.max(x1 + 20, Math.min(x2 - 20, x)), code = near > x ? 'ArrowRight' : near < x ? 'ArrowLeft' : null;
      if (code) key('keydown', code);
      key('keydown', 'Space');
      if (code) {
        const t0 = performance.now();
        await until(() => (code === 'ArrowRight' ? battleScene.hero.x >= x1 + 15 : battleScene.hero.x <= x2 - 15) || performance.now() - t0 > 1500, 2000, '跳向台子');
        key('keyup', code);
      }
      const held = performance.now(); await until(() => performance.now() - held >= 250, 1000, '按住跳'); key('keyup', 'Space');
      await until(() => battleScene.hero.body.blocked.down && battleScene.hero.body.velocity.y >= 0, 4000, '落地');
    }
    throw new Error(`跳不上 ${x1}-${x2}@${top}，停在 ${JSON.stringify(pos())}`);
  }
  window.P = { key, until: fly(until), walk: fly(walk), hop: fly(hop), fly };
});
