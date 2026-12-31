/* v94 城門四間跑圖房的自動玩家與走法：run-city-v94 與 trunk-v84 共用。放在子資料夾，不會被當成一支測試。 */
async function installBot(page) {
  await page.evaluate(() => {
    /* 自動玩家：照步驟按方向鍵與跳。{to} 走到 x；{jump,dir,until} 走到 jump 起跳、飛到 until 放開；{wait} 等條件；{blade,until} 邊躲擺錘邊前進 */
    const real = KeyInput.isDown, bot = window.bot = { right: false, left: false, jump: false };
    KeyInput.isDown = a => a in bot ? bot[a] || real(a) : real(a);
    window.stop = () => { bot.right = bot.left = bot.jump = false; };
    window.runSteps = (list, room, limit = 60000) => new Promise(done => {
      let i = 0, stage = 0, seen = null; const t0 = performance.now();
      /* 被機關打回去：從頭找第一個還沒走過的步驟（人也是回到那裡接著走） */
      const passed = (st, x) => {
        if (st.to !== undefined) return x >= st.to - 5 && x <= st.to + 5 ? true : null;
        if (st.jump !== undefined) return (st.dir === 'left' ? x < st.jump - 20 : x > st.jump + 20);
        if (st.blade) return x >= st.until;
        return null;
      };
      const rewind = x => { stop(); i = 0; stage = 0; while (list[i]) { const st = list[i]; delete st.px; let done = passed(st, x);
        if (done === null) { const next = list.slice(i + 1).find(n => n.jump !== undefined || n.blade), dir = next?.dir === 'left' || list.some(n => n.dir === 'left') ? -1 : 1;
          done = st.to !== undefined ? (x - st.to) * dir >= 0 : !!next && passed(next, x); }
        if (!done) break; i++; } };
      const tick = () => {
        const s = battleScene, q = s.quest, h = s.hero, b = h?.body, falls = q?.run?.falls || 0;
        seen ??= falls; if (falls !== seen) { seen = falls; rewind(h.x); }
        const st = list[i];
        if (!st || q?.key !== room || performance.now() - t0 > limit) { stop(); return done({ ok: !st, at: i, key: q?.key, x: Math.round(h.x), y: Math.round(b.bottom), falls: q?.run?.falls || 0, ms: Math.round(performance.now() - t0) }); }
        const floor = b.blocked.down, next = () => { i++; stage = 0; };
        if (st.to !== undefined) {
          stage ||= h.x < st.to ? 'right' : 'left'; bot.right = stage === 'right'; bot.left = stage === 'left';
          if (stage === 'right' ? h.x >= st.to : h.x <= st.to) { stop(); next(); }
        } else if (st.jump !== undefined) {
          const dir = st.dir || 'right', past = x => dir === 'right' ? h.x >= x : h.x <= x;
          if (stage === 0) { bot[dir] = true; if (past(st.jump) && floor) { bot.jump = true; BattleInput.jumpTap = true; stage = 1; } }
          else if (stage === 1) { if (!floor) stage = 2; }
          else { bot[dir] = st.until === undefined || !past(st.until); if (floor) { stop(); next(); } else if (b.velocity.y > 0) bot.jump = false; }
        } else if (st.blade) {
          /* 刀迎面盪過來才跳；刀往遠處盪時在後面等。69＝刀刃半寬＋受擊箱半寬 */
          const p = q.thing(st.blade).tip, now = performance.now(), v = st.px === undefined ? 0 : (p.x - st.px) / Math.max(8, now - st.pt) * 1000; st.px = p.x; st.pt = now;
          const gap = p.x - h.x, coming = v < -80;
          if (!floor) bot.right = true;
          else bot.right = gap < -69 || coming || gap > 130;
          if (floor && coming && gap > 45 && gap - 69 < (260 - v) * .15) { bot.jump = true; BattleInput.jumpTap = true; }
          else if (b.velocity.y > 0) bot.jump = false;
          if (h.x >= st.until && floor) { stop(); next(); }
        } else {
          stop(); if (new Function('s', 'q', 'h', 'return ' + st.wait)(s, q, h)) next();
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  });
}
const moverX = (id, op, v) => `q.thing('${id}').ledge.x1${op}${v}`;
const spikesDone = id => `(()=>{const o=q.thing('${id}').out,r=!o&&window.seenOut==='${id}';window.seenOut=o?'${id}':window.seenOut==='${id}'?null:window.seenOut;return r})()`;
const RAMPART = [{ to: 1250 }, { jump: 1578, until: 1720 }, { jump: 1872, until: 2020 }, { to: 2960 }];
const RAMPART_UP = [{ jump: 1100, until: 1180 }, { jump: 1228, until: 1370 }, { jump: 1415, until: 1540 }, { jump: 1575, until: 1710 }];
const CATACOMB = [{ to: 700 }, { jump: 745, until: 930 }, ...[0, 1, 2, 3, 4, 5].flatMap(i => [{ to: 1138 + i * 170 }, { wait: spikesDone('wave' + i) }]),
  { to: 2160 }, { jump: 2185, until: 2350 }, { to: 2470 }, { jump: 2505, until: 2670 }, { to: 3000 }];
const CATACOMB_UP = [{ jump: 1010, until: 1080 }, { jump: 1135, until: 1240 }, { jump: 1305, until: 1395 }, { wait: spikesDone('top') }, { jump: 1542, until: 1660 }];
const ROOFTOPS = [{ jump: 545, until: 660 }, { jump: 745, until: 890 }, { jump: 1025, until: 1170 }, { jump: 1285, until: 1420 },
  { blade: 'blade1', until: 1790 }, { blade: 'blade2', until: 2175 }, { jump: 2185, until: 2300 }, { jump: 2375, until: 2480 }, { to: 2900 }];
const ROOFTOPS_UP = [{ jump: 1785, until: 1795 }];
const CLOCKHALL = [{ to: 560 }, { wait: moverX('ferryA', '<', 622) }, { to: 700 }, { wait: moverX('ferryA', '>', 768) }, { to: 960 }, { to: 1250 },
  { wait: moverX('ferry', '<', 1302) }, { to: 1420 }, { wait: moverX('ferry', '>', 2138) }, { to: 2450 }, { to: 2900 }];
const CLOCKHALL_UP = [{ jump: 925, until: 990 }, { wait: "q.thing('lift').ledge.top>356" }, { jump: 1035, until: 1150 }, { wait: "q.thing('lift').ledge.top<164" }, { jump: 1142, dir: 'left', until: 1030 }];
/* v95 跑圖房尾端上支線房的三階石台：[站上去的 x, 台高]；最後一階正上方就是頂口 */
const SIDE = { catacomb: [[2710, 360], [2860, 250], [2760, 140]], rooftops: [[2560, 360], [2760, 250], [2660, 140]], clockhall: [[2560, 360], [2760, 250], [2660, 140]] };
module.exports = { SIDE, installBot, RAMPART, RAMPART_UP, CATACOMB, CATACOMB_UP, ROOFTOPS, ROOFTOPS_UP, CLOCKHALL, CLOCKHALL_UP, moverX, spikesDone };
