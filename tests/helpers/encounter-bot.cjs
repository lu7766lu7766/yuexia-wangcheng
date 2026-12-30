/* 普通玩家：看到 250 毫秒前的畫面、只用普攻、每隔幾秒放一次魔法、不刻意躲 */
module.exports = async function battle(page) {
  return page.evaluate(() => {
    const s = battleScene;
    const live = () => s.mobs.getChildren().filter(m => m.body?.enable && !m.getData('dead'));
    let lost = 0; const hurt = s.hurtHero;
    s.hurtHero = function (...a) { const before = this.hp; hurt.apply(this, a); lost += Math.max(0, before - this.hp); };
    const waiting = () => s.quest.pendingEntryMobs || [];
    const count = live().length + waiting().length, hits = [], seen = [], casting = s.cfg.jobKey === 'appraiser', range = casting ? 335 : 115;
    let first = 0, lastCast = 0;
    v91.freeze();
    for (let i = 0; i < 2400 && (live().length || waiting().length) && !s.dead; i++) {
      /* 入口旁那幾隻等主角走開才出來：普通玩家就是繼續往前走 */
      if (!live().length) { BattleInput.axisX = Math.sign(waiting()[0].m[0] - s.quest.entry[0]) || 1; v91.tick(); continue; }
      const h = s.hero, near = live().sort((a, b) => Math.abs(h.x - a.x) - Math.abs(h.x - b.x))[0];
      seen.push({ x: near.x, y: near.body.center.y, fly: near.getData('fly') });
      const o = seen[Math.max(0, seen.length - 16)];
      const dx = o.x - h.x, face = Math.sign(dx) || 1, gap = Math.abs(dx);
      BattleInput.axisX = gap > range ? face : gap < 40 && !casting ? -face : 0;
      if (gap <= range + 5) {
        first ||= s.time.now;
        if (o.fly && o.y < h.body.center.y - 38 && i % 45 === 0 && h.body.blocked.down) BattleInput.jumpTap = true;
        if (i % 12 === 0) s.attack(face);
        if (s.time.now - first > 3000 && s.time.now - lastCast > 5000 && s.mana >= s.spellCost() && s.time.now >= s.atkPoseUntil) { lastCast = s.time.now; s.startMagic(face); }
      }
      v91.tick();
    }
    BattleInput.axisX = 0;
    s.hurtHero = hurt;
    const out = { count, seconds: +((s.time.now - first) / 1000).toFixed(1), lost, pct: Math.round(100 * lost / s.maxhp), hp: s.maxhp, left: live().length, dead: s.dead };
    v91.wake();
    return out;
  });
}
