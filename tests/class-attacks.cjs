const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

test('法球的可見邊緣、方向鎖定、連段與掉幀判定', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const origin = 'http://localhost';
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (file.startsWith('assets/hd41/') && !fs.existsSync(path.join(__dirname, '..', file))) return route.fulfill({ status: 404 });
      return route.fulfill({ path: path.join(__dirname, '..', file) });
    });
    await page.goto(origin);
    await page.evaluate(() => showSelect());
    assert.match(await page.locator('#jobs .job').nth(1).textContent(), /機關雙扳手/);

    for (const [job, reach, kinds] of [
      ['appraiser', 470, ['orb', 'orb2', 'orb3']],
    ]) {
      await t.test(job, async () => {
        await page.waitForFunction(() => !enteringExplore);
        await page.evaluate(job => {
          S.tutorialDone = true;
          pickJob(job);
          startGame();
        }, job);
        await page.waitForFunction(job => battleScene?.cfg.jobKey === job &&
          battleScene.sys.isActive() && battleScene.mobs.getLength() === 5, job);
        const result = await page.evaluate(({ job, reach }) => {
          const s = battleScene;
          const game = phaserGame;
          const [edge, beyond, behind, high, corner] = s.mobs.getChildren();
          const boss = s.boss;
          const candle = s.candles[0];
          const heroX = 800;
          const heroY = GROUND_Y;
          const targets = [edge, beyond, behind, high, corner, boss];
          const lastHp = target => target.getData('hp');
          let now = s.time.now;
          const step = delta => game.step(now += delta, delta);
          const at = time => step(time - now);
          const hitFx = s.fxAttack;
          const damageMob = s.damageMob;
          const frames = [];
          const edgeHits = [];
          function renderedCrystal(hit) {
            const v = s.heroVisual;
            const [tx, ty] = hit.motion.tip[Number(v.frame.name)];
            const x = (tx - v.displayOriginX) * v.scaleX * (v.flipX ? -1 : 1);
            const y = (ty - v.displayOriginY) * v.scaleY;
            return {
              x: v.x + x * Math.cos(v.rotation) - y * Math.sin(v.rotation),
              y: v.y + x * Math.sin(v.rotation) + y * Math.cos(v.rotation),
            };
          }
          s.fxAttack = function (hit, shape) {
            // 記錄這一幀畫出的所有多邊形頂點，檢查可見斬擊不會超出判定射程。
            hit.fx ??= this.add.graphics().setDepth(12);
            if (!hit.fx.recordPoints) {
              const graphic = hit.fx, fillPoints = graphic.fillPoints;
              graphic.recordPoints = [];
              graphic.fillPoints = function (points, ...rest) {
                graphic.recordPoints.push(...points);
                return fillPoints.call(this, points, ...rest);
              };
            }
            hit.fx.recordPoints.length = 0;
            hitFx.call(this, hit, shape);
            const forward = Math.max(-Infinity, ...hit.fx.recordPoints.map(point => shape.face * point.x));
            frames.push({ kind: shape.kind, x: hit.fx.x, y: hit.fx.y, forward,
              rx: shape.rx, ry: shape.ry, stage: hit.stage, face: shape.face,
              drawn: hit.fx.visible && hit.fx.commandBuffer.length > 0 });
          };
          s.damageMob = function (target, damage, face, crit, stage, knock) {
            if (target === edge) edgeHits.push(stage);
            damageMob.call(this, target, damage, face, crit, stage, knock);
          };

          function place(target, x, y, face = 1) {
            // 使用真實 Phaser body 的前緣與頂邊。sprite 中心故意位在攻擊可及距離之外。
            target.body.updateFromGameObject();
            const edgeX = face > 0 ? target.body.left : target.body.right;
            target.setPosition(target.x + x - edgeX, target.y + y - target.body.top);
            target.body.updateFromGameObject();
          }

          function reset() {
            s.clearAttacks();
            s.comboStage = -1;
            s.comboQueued = false;
            s.atkBufferUntil = 0;
            s.lastAtk = -Infinity;
            s.comboRestUntil = 0;
            s.hurtUntil = 0;
            s.hero.setPosition(heroX, heroY).setVelocity(0, 0);
            s.syncHeroBody();
            s.hero.body.moves = false;
            targets.forEach((target, index) => {
              target.setData({ hp: 1000, lockUntil: Infinity });
              target.body.enable = true;
              target.body.moves = false;
              place(target, 1900 + index * 120, 180);
            });
          }

          function attack(face) {
            BattleInput.axisX = face;
            BattleInput.attackTap = true;
            step(16);
            return s.attacks.at(-1);
          }

          try {
            game.loop.sleep();
            s.tweens.killTweensOf(boss);
            // 取各怪原始高度與真實碰撞框，依飛行速度 36*sin(t/420) 的振幅取樣一圈。
            const natural = s.mobs.getChildren().map(m => ({
              name: m.getData('pre'), fly: m.getData('fly'),
              top: m.getData('baseY') + m.body.top - m.y, height: m.body.height,
            }));
            const shots = [];
            for (const face of [1, -1]) {
              reset();
              const first = frames.length;
              const hit = attack(face);
              const { rx, ry, lift } = hit.profile;
              const y = hit.originY - lift;
              place(edge, heroX + face * reach, y - 10, face);
              place(boss, heroX + face * reach, y - 128, face);
              place(beyond, heroX + face * (reach + .5), y - 10, face);
              place(behind, heroX - face * 42, y - 10, -face);
              place(high, heroX + face * (reach - rx), y + ry + .5, face);
              place(corner, heroX + face * (reach - rx * .1), y + ry * .65, face);
              const contactBodies = [Math.abs(edge.body.center.x - heroX), Math.abs(boss.body.center.x - heroX)];
              at(hit.hitStart - 1);
              const windup = { hp: targets.map(lastHp), drawn: !!hit.fx };
              BattleInput.axisX = -face;
              at(hit.hitStart);
              const launch = { hp: targets.map(lastHp), frame: frames[first], flipped: s.heroVisual.flipX,
                crystal: renderedCrystal(hit) };
              at(hit.hitEnd - 1);
              const beforeContact = targets.map(lastHp);
              at(hit.hitEnd);
              const contact = targets.map(lastHp);
              const once = [...hit.hitSet].filter(target => targets.includes(target)).length;
              const final = frames.at(-1);
              at(hit.hitEnd + 1);
              shots.push({ face, contactBodies, windup, launch, beforeContact, contact, once, final,
                removed: !hit.fx.active && s.attacks.length === 0 });
            }

            reset();
            const hits = [];
            const first = frames.length;
            const firstDamage = edgeHits.length;
            const hit = attack(1);
            hits.push(hit);
            // 同一骨架持續接觸，每一段只能各扣一次。
            place(edge, heroX + 89, heroY - 80);
            s.attack();
            while (hits.length < 3) {
              at(hits.at(-1).hitStart);
              at(s.comboCancelAt);
              hits.push(s.attacks.at(-1));
              if (hits.length < 3) s.attack();
            }
            at(hits[2].hitEnd);
            for (const h of hits) {
              const high = [h.hitStart, h.hitStart + 50, h.hitEnd].map(t => weaponAttackShape(h, t));
              const paths = [high, high.map(shape => weaponAttackLowShape(h, shape))];
              for (const mob of natural) {
                for (let phase = 0; phase < 24; phase++) {
                  const top = mob.top + (mob.fly ? 36 * .42 * Math.cos(phase * Math.PI / 12) : 0);
                  const bounds = { left: h.originX + 67, right: h.originX + 113, top, bottom: top + mob.height };
                  if (!paths.some(path => path.slice(1).some((to, i) => weaponAttackTouches(path[i], to, bounds, bounds, 0, 1))))
                    throw Error([job, h.stage, mob.name, phase, top, high[0].y].join(' '));
                }
              }
            }
            const combo = {
              contacts: hits.map(hit => hit.hitSet.has(edge)),
              sets: hits.map(hit => hit.hitSet.size),
              frames: [...new Set(frames.slice(first).map(frame => `${frame.stage}:${frame.kind}`))],
              damageStages: edgeHits.slice(firstDamage),
            };

            let skipped, movingCast;
            if (job === 'appraiser') {
              reset();
              const cast = attack(1);
              s.hero.setPosition(heroX + 32, heroY - 21);
              s.syncHeroBody();
              at(cast.hitStart);
              const launched = frames.at(-1);
              const crystal = renderedCrystal(cast);
              s.hero.setPosition(heroX + 64, heroY - 45);
              s.syncHeroBody();
              at(cast.hitStart + 20);
              const travelling = frames.at(-1);
              s.hurtHero(1, s.hero.x + 10);
              movingCast = { launched, crystal, travelling, cancelled: !cast.fx.active && s.attacks.length === 0 };

              reset();
              const hit = attack(1);
              const y = hit.originY - hit.profile.lift;
              place(edge, heroX + 112, y - 20);
              place(boss, heroX + 144, y - 118);
              place(high, heroX + 107, y - high.body.height - 75);
              place(beyond, heroX + 150, y + 114);
              candle.setPosition(heroX + 131, y + 30).setData('on', true);
              const heartCount = s.heartsGroup.getLength();
              const first = frames.length;
              at(hit.hitStart - 1);
              place(high, heroX + 107, y + 51);
              place(beyond, heroX + 150, y + 10);
              at(hit.hitEnd + 90);
              skipped = { hp: targets.map(lastHp), hits: hit.hitSet.size,
                expired: s.attacks.length === 0 && frames.length === first,
                candle: candle.getData('on'), hearts: s.heartsGroup.getLength() - heartCount };
            }
            return { shots, combo, skipped, movingCast, sharedSlash: s.textures.exists('fx-slash-hd'),
              overshoot: Math.max(...frames.map(frame => frame.forward - frame.rx)) };
          } finally {
            s.fxAttack = hitFx;
            s.damageMob = damageMob;
            BattleInput.axisX = 0;
            BattleInput.attackTap = false;
            game.loop.wake();
          }
        }, { job, reach });

        const fullHp = Array(6).fill(1000);
        for (const shot of result.shots) {
          assert.ok(shot.contactBodies.every(distance => distance > reach));
          assert.deepEqual(shot.windup, { hp: fullHp, drawn: false });
          assert.deepEqual(shot.launch.hp, fullHp);
          assert.deepEqual(shot.beforeContact, fullHp);
          assert.equal(shot.launch.flipped, shot.face < 0, '移動反向時維持原出手朝向');
          assert.ok(Math.abs(shot.launch.frame.x - shot.launch.crystal.x) < .001);
          assert.ok(Math.abs(shot.launch.frame.y - shot.launch.crystal.y) < .001);
          assert.equal(shot.final.x + shot.face * shot.final.rx, 800 + shot.face * reach);
          assert.ok(Math.abs(shot.final.y - shot.launch.crystal.y) < .001, '主球停在晶石高度');
          assert.equal(shot.final.kind, kinds[0]);
          assert.ok(shot.final.drawn && shot.launch.frame.drawn);
          assert.ok(shot.contact[0] < 1000, '碰到小怪 body 邊緣即命中');
          assert.ok(shot.contact[5] < 1000, '碰到 Boss body 邊緣即命中');
          assert.deepEqual(shot.contact.slice(1, 5), fullHp.slice(1, 5));
          assert.equal(shot.once, 2);
          assert.ok(shot.removed, '判定窗結束立即移除主特效');
        }
        assert.deepEqual(result.combo, {
          contacts: [true, true, true],
          sets: [1, 1, 1],
          frames: kinds.map((kind, index) => `${index}:${kind}`),
          damageStages: [0, 1, 2],
        });
        assert.equal(result.sharedSlash, false);
        assert.ok(result.overshoot <= .5, '可見斬擊超出判定前緣 ' + result.overshoot);
        if (job === 'appraiser') {
          assert.ok(Math.abs(result.movingCast.launched.x - result.movingCast.crystal.x) < .001);
          assert.ok(Math.abs(result.movingCast.launched.y - result.movingCast.crystal.y) < .001);
          assert.ok(Math.abs(result.movingCast.travelling.y - result.movingCast.launched.y) < .001, '離開晶石後水平直飛');
          assert.ok(result.movingCast.travelling.x > result.movingCast.launched.x);
          assert.ok(result.movingCast.cancelled);
          assert.ok(result.skipped.hp[0] < 1000 && result.skipped.hp[5] < 1000);
          assert.ok(result.skipped.hp[3] < 1000, '目標在掉幀期間穿過法球仍命中');
          assert.equal(result.skipped.hp[1], 1000, '窗口結束後才接近法球路徑不受傷');
          assert.equal(result.skipped.hits, 4);
          assert.ok(result.skipped.expired);
          assert.equal(result.skipped.candle, false);
          assert.equal(result.skipped.hearts, 1);
        }
      });
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('男女近戰三段：可見外緣＝判定外緣、起點總觸及不短於 v41、貼身、遮擋、掉幀與前踏', { timeout: 420000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  /* v44 依使用者回饋：戰士三段與刺客前兩段都改為原地（lunge=0）；戰士沿用 v43 總觸及 168/190/228（不短於 v41 的 165/185/215），
     刺客前兩段改為貼身短距近戰揮擊（118/130，不再硬拉到 v41 的 172/186 射出長線）；刺客第 3 段擲出的遠程觸及另有測試（≥214）。 */
  for (const [job, ranges] of [['builder', [165,185,215]], ['mechanic', [118,130,214]]]) {
    for (const gender of ['男版', '女版']) {
      await t.test(job + ' ' + gender, async () => {
        const page = await browser.newPage({ serviceWorkers: 'block' });
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route('**/*', route => {
          const url = new URL(route.request().url());
          if (url.origin !== 'http://localhost') return route.abort();
          const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
          if (/^assets\/hd4[24]\//.test(file) && !fs.existsSync(path.join(__dirname, '..', file))) return route.fulfill({ status: 404 });
          return route.fulfill({ path: path.join(__dirname, '..', file) });
        });
        await page.goto('http://localhost');
        await page.evaluate(async ({ job, gender }) => {
          await showSelect();
          S.tutorialDone = true;
          S.calmMode = false;
          pickJob(job);
          pickGender(gender);
          startGame();
        }, { job, gender });
        await page.waitForFunction(job => battleScene?.cfg.jobKey === job &&
          battleScene.sys.isActive() && battleScene.hero?.body.blocked.down, job);
        const result = await page.evaluate(ranges => {
          const s = battleScene, b = s.hero.body, game = phaserGame, job = s.cfg.jobKey;
          const [edge, beyond, near, behind, high] = s.mobs.getChildren();
          const enemies = [edge, beyond, near, behind, high];
          game.loop.sleep();
          s.fxHitstop = () => {};
          s.fxShake = () => {};
          s.cameras.main.shake = () => {};
          s.invulnUntil = Infinity;
          let now = s.time.now, drawn = null;
          const step = (dt = 1000/30) => game.step(now += dt, dt);
          const at = time => step(Math.max(0, time - now));
          const move = (x, y, moves = false) => {
            s.hero.setPosition(x, y).setVelocity(0, 0);
            s.syncHeroBody();
            b.moves = moves;
          };
          const place = (m, x, cy, face) => {
            m.body.updateFromGameObject();
            const edgeX = face > 0 ? m.body.left : m.body.right;
            m.setPosition(m.x + x - edgeX, m.y + cy - m.body.height / 2 - m.body.top);
            m.body.updateFromGameObject();
            m.body.enable = true;
            m.body.moves = false;
            m.setData({ hp: 1000, lockUntil: Infinity });
          };
          const park = () => enemies.forEach((m, i) => place(m, 3000 + i * 200, GROUND_Y - 60, 1));
          /* 錄下實際畫出的外緣多邊形（與判定橢圓同一份資料） */
          const drawEdge = s.drawMeleeEdge;
          s.drawMeleeEdge = function (hit, shape) {
            const g = hit.fx ??= this.add.graphics().setDepth(11);
            const fill = g.fillPoints, pts = [];
            g.fillPoints = function (p, ...rest) { pts.push(...p); return fill.call(this, p, ...rest); };
            drawEdge.call(this, hit, shape);
            g.fillPoints = fill;
            drawn = pts.length ? { forward: Math.max(...pts.map(p => hit.face * (p.x - b.center.x))),
              hitFront: hit.face * (shape.ring.cx - b.center.x) + shape.ring.rx,
              /* 戰士鎚風第一次畫出時接在畫面上的鎚頭，之後留在原地；盜賊殘影一直接在武器端 */
              rootGap: !hit.gust ? Math.min(...pts.map(p => Math.hypot(p.x - shape.tip.x, p.y - shape.tip.y))) : hit.rootSeen ? 0 :
                (q => Math.hypot((q[0].x + q.at(-1).x) / 2 - shape.tip.x, (q[0].y + q.at(-1).y) / 2 - shape.tip.y))(shape.wind.polys[0].pts),
              cy: shape.ring.cy, cx: shape.ring.cx, rx: shape.ring.rx, tip: shape.tip,
              ymin: Math.min(...pts.map(p => p.y)), ymax: Math.max(...pts.map(p => p.y)) } : null;
            if (pts.length) hit.rootSeen = true;
          };
          const begin = (stage, face, x) => {
            s.clearAttacks();
            s.comboStage = -1; s.lastAtk = -Infinity; s.atkBufferUntil = 0;
            move(x, GROUND_Y);
            s.face = face;
            s.startComboStage(stage);
            return s.attacks.at(-1);
          };
          /* 乾跑一次，找出外緣最遠點與當時的高度 */
          const probe = (stage, face, x) => {
            park();
            const hit = begin(stage, face, x);
            let best = null, worstRoot = 0;
            for (let tt = hit.hitStart; tt <= hit.hitEnd + 9; tt += 8) {
              at(tt);
              if (drawn) worstRoot = Math.max(worstRoot, drawn.rootGap);
              if (drawn && (!best || drawn.hitFront > best.hitFront)) best = { ...drawn };
            }
            at(hit.hitEnd + 60);
            return { best, tipR: hit.tipR, worstRoot };
          };
          const proto = Phaser.GameObjects.Graphics.prototype, circles = { n: 0 }, orig = {};
          for (const name of ['strokeEllipse', 'strokeCircle', 'fillCircle', 'fillEllipse']) {
            orig[name] = proto[name];
            proto[name] = function (...a) { circles.n++; return orig[name].apply(this, a); };
          }
          const strokePoints = proto.strokePoints;
          proto.strokePoints = function (pts, closed, ...a) { if (closed) circles.n++; return strokePoints.call(this, pts, closed, ...a); };
          const scenarios = [];
          for (const face of [1, -1]) {
            for (const [stage, v41] of ranges.entries()) {
              if (WEAPONS[job].stages[stage].boomerang) continue; /* 擲出的扳手另有測試 */
              const x = face > 0 ? 600 : 780;
              circles.n = 0;
              const { best, tipR, worstRoot } = probe(stage, face, x);
              const circlesSeen = circles.n;
              const lunge = WEAPONS[job].stages[stage].lunge[0];
              const rec = { face, stage, v41, front: best?.hitFront, seen: best?.forward, lunge, tipReach: best ? face * (best.tip.x - x) + tipR : 0, circles: circlesSeen, worstRoot };
              if (!best) { scenarios.push(rec); continue; }
              const cy = best.cy;
              /* 外緣內 1px 必中、外緣外 1px 必不中 */
              for (const [name, delta] of [['inside', -1], ['outside', 1]]) {
                park();
                const hit = begin(stage, face, x);
                place(edge, x + face * (best.hitFront + delta), cy, face);
                at(hit.hitEnd + 60);
                rec[name] = hit.hitSet.has(edge);
              }
              /* 貼身與背後 */
              park();
              let hit = begin(stage, face, x);
              place(near, x + face * 8, GROUND_Y - 50, face);
              place(behind, x - face * 58, GROUND_Y - 50, -face);
              place(beyond, x + face * (best.hitFront + 1), cy, face);
              at(hit.hitEnd + 60);
              rec.near = hit.hitSet.has(near); rec.behind = hit.hitSet.has(behind);
              /* 掉幀：整個出手窗被單一大步吃掉，仍命中且畫出一次 */
              park();
              hit = begin(stage, face, x);
              place(edge, x + face * (best.hitFront - 1), cy, face);
              at(hit.hitStart - 1);
              step(250);
              rec.dropped = hit.hitSet.has(edge);
              rec.shown = !!hit.fx && hit.fx.commandBuffer.length > 0;
              step();
              rec.disposed = !hit.fx.active;
              /* 同一個目標只吃一次（同時驗證扣血函式只觸發一次） */
              park();
              let dmgCalls = 0;
              const origDmg = s.damageMob;
              s.damageMob = function (t, ...a) { if (t === edge) dmgCalls++; return origDmg.call(this, t, ...a); };
              hit = begin(stage, face, x);
              /* v44 原地出招：改放在正前方 40px 的地面敵人高度（原本取外緣最遠點的高度 cy，戰士第 3 段上挑時 cy=85 是空中，前踏 50px 才掃得到） */
              place(edge, x + face * 40, GROUND_Y - 60, face);
              at(hit.hitEnd + 60);
              s.damageMob = origDmg;
              rec.once = hit.hitSet.size === 1 && dmgCalls === 1;
              rec.trailInWindow = hit.trailFrom >= hit.hitStart;
              /* 前踏：實際位移要跟資料一致（範圍內累積，不被加減速吃掉） */
              park();
              s.clearAttacks();
              move(x, GROUND_Y, true);
              s.face = face; s.comboStage = -1; s.lastAtk = -Infinity;
              for (let i = 0; i < 4; i++) step(16);
              const x0 = b.center.x;
              s.startComboStage(stage);
              for (let i = 0; i < 40; i++) step(16);
              rec.lungeMoved = face * (b.center.x - x0);
              s.clearAttacks();
              scenarios.push(rec);
            }
          }
          /* 柵欄擋住：外緣不得畫過柵欄，柵欄另一側的敵人打不到 */
          park();
          const wall = s.fenceZone.body.left;
          const cut = begin(1, 1, 3880);
          place(edge, wall - 3, GROUND_Y - 90, 1);
          place(beyond, wall + .5, GROUND_Y - 90, 1);
          at(cut.hitEnd + 40);
          const barrier = { wall, hitNear: cut.hitSet.has(edge), hitFar: cut.hitSet.has(beyond) };
          return { scenarios, barrier };
        }, ranges);
        await page.close();
        for (const r of result.scenarios) {
          const m = JSON.stringify(r);
          assert.ok(r.front > 0, '要畫出外緣 ' + m);
          assert.ok(Math.abs(r.seen - r.front) <= 8, '可見最前端＝判定外緣（≤8px） ' + m);
          assert.ok(r.worstRoot <= 8, '風痕根部接在武器端走過的位置 ' + m);
          assert.equal(r.circles, 0, '揮空不得出現封閉圓圈或橢圓 ' + m);
          assert.equal(r.inside, true, '外緣內 1px 要命中 ' + m);
          assert.equal(r.outside, false, '外緣外 1px 不命中 ' + m);
          assert.ok(r.tipReach <= r.front + 2, '武器端不超出可見外緣 ' + m);
          assert.ok(r.near && !r.behind, m);
          assert.ok(r.dropped && r.shown && r.disposed && r.once, m);
          assert.equal(r.trailInWindow, true, '拖影不早於命中窗 ' + m);
          assert.ok(r.lunge + r.seen >= r.v41, '畫面上的風痕前緣加前踏不得短於 v41 ' + m);
          assert.ok(r.lungeMoved >= r.lunge * .8 && r.lungeMoved <= r.lunge + 6, '前踏位移 ' + m);
          if (r.lunge === 0) assert.ok(Math.abs(r.lungeMoved) <= 1, 'v44 原地出招：三連擊 X 位移 0 px ' + m);
        }
        assert.ok(result.barrier.hitNear && !result.barrier.hitFar, JSON.stringify(result.barrier));
        assert.deepEqual(errors, []);
      });
    }
  }
});

async function openJob(browser, job, gender = '男版') {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (/^assets\/hd4[24]\//.test(file) && !fs.existsSync(path.join(__dirname, '..', file))) return route.fulfill({ status: 404 });
    return route.fulfill({ path: path.join(__dirname, '..', file) });
  });
  await page.goto('http://localhost');
  await page.evaluate(async ({ job, gender }) => {
    await showSelect();
    S.tutorialDone = true;
    S.calmMode = false;
    pickJob(job);
    pickGender(gender);
    startGame();
  }, { job, gender });
  await page.waitForFunction(job => battleScene?.cfg.jobKey === job &&
    battleScene.sys.isActive() && battleScene.hero?.body.blocked.down, job);
  return { page, errors };
}

test('盜賊第三段：真的擲出去的扳手去程、折返、回手，限制與中斷收回', { timeout: 180000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const { page, errors } = await openJob(browser, 'mechanic');
  const result = await page.evaluate(() => {
    const s = battleScene, b = s.hero.body, game = phaserGame;
    const [edge, mid, far] = s.mobs.getChildren();
    const all = s.mobs.getChildren();
    game.loop.sleep();
    s.fxHitstop = () => {}; s.fxShake = () => {}; s.cameras.main.shake = () => {};
    s.invulnUntil = 0;
    let now = s.time.now;
    const step = (dt = 8) => game.step(now += dt, dt);
    const at = time => { while (now < time) step(Math.min(8, time - now)); };
    const place = (m, x, cy) => {
      m.body.updateFromGameObject();
      m.setPosition(m.x + x - m.body.left, m.y + cy - m.body.height / 2 - m.body.top);
      m.body.updateFromGameObject();
      m.body.enable = true; m.body.moves = false;
      m.setData({ hp: 1000, lockUntil: Infinity });
    };
    const park = () => all.forEach((m, i) => place(m, 3000 + i * 200, GROUND_Y - 60));
    const begin = (x, face) => {
      s.clearAttacks();
      s.comboStage = -1; s.lastAtk = -Infinity;
      s.hero.setPosition(x, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); b.moves = false;
      s.face = face;
      s.startComboStage(2);
      return now;
    };
    const out = {};
    const track = [];
    const damage = [];
    const damageMob = s.damageMob;
    s.damageMob = function (m, dmg, face, crit, stage, knock, impact) {
      damage.push({ m: all.indexOf(m), dmg, crit, impact, knock });
      return damageMob.call(this, m, dmg, face, crit, stage, knock, impact);
    };
    for (const face of [1, -1]) {
      park();
      const x = face > 0 ? 600 : 800;
      const t0 = begin(x, face);
      out['noObject' + face] = s.boomerang && !s.boomerang.released;
      const snap = [];
      const proto = Phaser.GameObjects.Graphics.prototype, seen = { n: 0 };
      const orig = { strokeCircle: proto.strokeCircle, strokeEllipse: proto.strokeEllipse, fillCircle: proto.fillCircle };
      for (const k of Object.keys(orig)) proto[k] = function (...a) { seen.n++; return orig[k].apply(this, a); };
      out['circles' + face] = seen;
      for (let tt = 0; tt <= 500; tt += 8) {
        at(t0 + tt);
        const bm = s.boomerang;
        snap.push({ tt, has: !!bm, x: bm?.pos ? face * (bm.pos.x - x) : null, drawn: !!bm?.fx && bm.fx.commandBuffer.length > 0 });
      }
      Object.assign(proto, orig);
      out['snap' + face] = snap;
    }
    /* 命中：路徑中段與最遠端的敵人各被打兩次（去程、回程），共用一次暴擊骰 */
    park();
    damage.length = 0;
    const x = 600, t0 = begin(x, 1);
    place(mid, x + 100, GROUND_Y - 90);
    place(far, x + 205, GROUND_Y - 90);
    at(t0 + 520);
    out.hits = damage.map(d => ({ ...d }));
    out.boomNull = s.boomerang === null;
    /* 貼著出手點的敵人：去程剛離手就碰到，最多仍只吃兩下 */
    park();
    damage.length = 0;
    const t1 = begin(x, 1);
    place(edge, x + 12, GROUND_Y - 90);
    at(t1 + 520);
    out.nearHits = damage.map(d => ({ ...d }));
    /* 柵欄：飛行距離被擋 */
    park();
    const wall = s.fenceZone.body.left;
    const t2 = begin(wall - 120, 1);
    let maxX = -Infinity;
    for (let tt = 0; tt <= 300; tt += 8) { at(t2 + tt); if (s.boomerang?.pos) maxX = Math.max(maxX, s.boomerang.pos.x); }
    out.fence = { maxX, wall };
    /* 中斷：受傷、變身、死亡、切換平靜模式、落坑救援都立刻收回 */
    const interrupts = {};
    const arm = () => { park(); const t = begin(600, 1); at(t + 150); return !!s.boomerang; };
    interrupts.hurt = [arm(), (s.invulnUntil = 0, s.hurtUntil = 0, s.hurtHero(1, 900), s.boomerang === null)];
    interrupts.calm = [arm(), (s.applyCalm(), s.boomerang === null)];
    interrupts.transform = [arm(), (s.clearAttacks(), s.boomerang === null)];
    arm(); s.hero.setPosition(DEMO.bridgeGap[0] + 30, GROUND_Y + 80); s.syncHeroBody(); at(now + 40);
    interrupts.pit = [true, s.boomerang === null];
    out.interrupts = interrupts;
    /* 取消窗：第一、二段 140／145ms 可接下一段 */
    const cancel = [];
    for (const stage of [0, 1]) {
      s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity;
      s.hero.setPosition(600, GROUND_Y).setVelocity(0, 0); s.syncHeroBody();
      s.face = 1; s.startComboStage(stage);
      cancel.push(Math.round(s.comboCancelAt - s.comboStageStart));
    }
    out.cancel = cancel;
    out.reach = WEAPONS.mechanic.stages[2].reach;
    return out;
  });
  await page.close();
  for (const face of [1, -1]) {
    assert.ok(result['noObject' + face], '出手前扳手還在手上');
    assert.equal(result['circles' + face].n, 0, '飛行扳手周圍不得有圓環框線');
    const snap = result['snap' + face];
    const at = tt => snap.find(f => f.tt >= tt);
    assert.ok(!at(80).has || at(80).x === null, '90ms 前尚未離手');
    assert.ok(at(100).x !== null && at(100).drawn, '出手後有獨立畫面物件');
    const far = Math.max(...snap.filter(f => f.x !== null).map(f => f.x));
    assert.ok(far >= result.reach - 34 - 1 && far <= result.reach - 34 + 1, '最遠位置＝資料總觸及扣掉判定半徑 ' + far + ' / ' + result.reach);
    assert.ok(result.reach >= 214, '總觸及不得短於 v41 的 214');
    assert.ok(Math.abs(at(224).x - far) <= 1 && Math.abs(at(256).x - far) <= 1, '去程在 225ms 抵達、停到 260ms');
    assert.ok(at(300).x < far - 5 && at(400).x < at(300).x, '260ms 後折返');
    assert.ok(at(408).has && !at(416).has, '410ms 接住後消失');
  }
  const [first, second] = result.hits.filter(h => h.m === 1);
  assert.equal(result.hits.length, 4, JSON.stringify(result.hits));
  const pairs = [1, 2].map(m => result.hits.filter(h => h.m === m));
  for (const pair of pairs) {
    assert.equal(pair.length, 2, '同一敵人最多吃兩下');
    assert.deepEqual(pair.map(h => h.impact), ['throw', 'throwBack']);
    assert.equal(pair[0].crit, pair[1].crit, '去回程共用一次暴擊骰');
    assert.ok(pair[1].dmg - pair[0].dmg === 0 || pair[1].dmg - pair[0].dmg === 1, '總傷害拆成兩半 ' + JSON.stringify(pair));
    assert.ok(pair[0].knock < pair[1].knock, '去程擊退較輕');
  }
  assert.ok(result.nearHits.length >= 1 && result.nearHits.length <= 2, '貼身敵人最多兩下 ' + JSON.stringify(result.nearHits));
  assert.ok(result.boomNull);
  assert.ok(result.fence.maxX <= result.fence.wall - 34 + 1, JSON.stringify(result.fence));
  for (const [name, [armed, cleared]] of Object.entries(result.interrupts)) {
    assert.ok(armed && cleared, name + ' ' + JSON.stringify(result.interrupts));
  }
  assert.deepEqual(result.cancel, [130, 135]);
  assert.deepEqual(errors, []);
});

test('戰士拖影前緣貼著實際錘頭座標，揮空不停格、命中才停格', { timeout: 180000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const { page, errors } = await openJob(browser, 'builder');
  const result = await page.evaluate(() => {
    const s = battleScene, b = s.hero.body, game = phaserGame;
    const [edge] = s.mobs.getChildren();
    game.loop.sleep();
    s.fxShake = () => {}; s.cameras.main.shake = () => {};
    let freezes = 0; s.fxHitstop = () => { freezes++; };
    let now = s.time.now, tweenDt = 8;
    s.tweens.getDelta = () => tweenDt; /* 補間與場景時間同步，不受機器負載影響 */
    const step = (dt = 8) => { tweenDt = dt; return game.step(now += dt, dt); };
    const at = time => { while (now < time) step(Math.min(8, time - now)); };
    const park = () => s.mobs.getChildren().forEach((m, i) => {
      m.body.updateFromGameObject();
      m.setPosition(m.x + 3000 + i * 200 - m.body.left, m.y); m.body.updateFromGameObject(); m.body.moves = false;
    });
    const out = [];
    for (const face of [1, -1]) for (const stage of [0, 1, 2]) {
      park();
      s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity;
      s.hero.setPosition(face > 0 ? 600 : 800, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); b.moves = false;
      s.face = face;
      freezes = 0;
      s.startComboStage(stage);
      const motion = s.motion['atk' + (stage + 1)], t0 = now;
      let worst = 0, samples = 0, ribbon = 0;
      for (let tt = 0; tt <= s.weapon().stages[stage].dur; tt += 4) {
        at(t0 + tt);
        const pts = s.trail?.pts;
        if (!pts?.length || now - pts[0].t > 12) continue;
        const shown = s.heroVisual.frame.name;
        let i = 0; for (let k = 0; k < motion.n; k++) if (String(motion.frame(k)) === String(shown)) i = k;
        const tip = s.motionTip(motion, i, b.center.x, b.bottom, face);
        if (!tip) continue;
        worst = Math.max(worst, Math.hypot(pts[0].x - tip.x, pts[0].y - tip.y));
        samples++; ribbon = Math.max(ribbon, pts.length);
      }
      at(t0 + 700);
      out.push({ face, stage, worst, samples, ribbon, missFreezes: freezes, depth: s.trail.g.depth, hero: s.heroVisual.depth });
    }
    /* 命中才停格 */
    park();
    s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity;
    s.hero.setPosition(600, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); b.moves = false; s.face = 1;
    edge.body.updateFromGameObject();
    edge.setPosition(edge.x + 690 - edge.body.left, edge.y + (GROUND_Y - 60 - edge.body.height / 2) - edge.body.top);
    edge.body.updateFromGameObject(); edge.body.moves = false; edge.setData({ hp: 1000, lockUntil: Infinity });
    freezes = 0;
    s.startComboStage(0);
    at(now + 700);
    return { out, hitFreezes: freezes };
  });
  await page.close();
  for (const r of result.out) {
    assert.ok(r.samples > 5, '拖影要有取樣 ' + JSON.stringify(r));
    assert.ok(r.worst <= 8, '拖影前緣離錘頭座標 ≤8px ' + JSON.stringify(r));
    assert.equal(r.missFreezes, 0, '揮空不停格');
    assert.ok(r.depth < r.hero, '拖影在角色後方');
  }
  assert.ok(result.hitFreezes >= 1, '命中要停格');
  assert.deepEqual(errors, []);
});

test('戰士鎚頭弧線與斜劈、上撩、重砸方向相符，遠端塵浪貼地（男女、左右）', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const gender of ['男版', '女版']) {
    const { page, errors } = await openJob(browser, 'builder', gender);
    const rows = await page.evaluate(() => {
      phaserGame.loop.sleep();
      const s = battleScene, b = s.hero.body, out = [];
      s.invulnUntil = Infinity;
      let now = s.time.now;
      const step = dt => phaserGame.step(now += dt, dt);
      s.mobs.getChildren().forEach(m => { m.body.enable = false; });
      for (const face of [1, -1]) for (const stage of [0, 1, 2]) {
        s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity;
        s.hero.setPosition(800, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = face;
        s.startComboStage(stage);
        const hit = s.attacks.at(-1);
        let sharpest = 0, gap = 0, headOff = 0, seen = 0, points = 0;
        while (now < hit.hitEnd) {
          step(1000 / 60);
          const raw = s.trail?.pts;
          if (!(raw?.length > 1)) continue;
          const p = s.smoothTrail(raw);
          if (p.length < 4) continue;
          seen++; points = Math.max(points, p.length);
          headOff = Math.max(headOff, Math.hypot(p[0].x - raw[0].x, p[0].y - raw[0].y));
          for (let i = 1; i < p.length; i++) gap = Math.max(gap, Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y));
          for (let i = 1; i < p.length - 1; i++) {
            const u = [p[i].x - p[i - 1].x, p[i].y - p[i - 1].y], v = [p[i + 1].x - p[i].x, p[i + 1].y - p[i].y];
            if (Math.hypot(...u) < 3 || Math.hypot(...v) < 3) continue;
            sharpest = Math.max(sharpest, Math.abs(Phaser.Math.RadToDeg(Phaser.Math.Angle.Wrap(Math.atan2(v[1], v[0]) - Math.atan2(u[1], u[0])))));
          }
        }
        const dust = s.gustShape(hit, .6, b.center.x, b.bottom);
        const rootX = hit.gust.fwd + b.center.x * face;
        const farDust = dust.wind.polys.flatMap(p => p.pts).filter(p => p.x * face - rootX > 28);
        const dustHeight = Math.max(...farDust.map(p => b.bottom - p.y));
        const nearFloor = farDust.some(p => b.bottom - p.y <= 5);
        const swingFrames = [[1, 4], [2, 5], [2, hit.motion.events.impact]][stage];
        const [from, to] = swingFrames.map(i => s.motionTip(hit.motion, i, 0, 0, face, 0));
        out.push({ face, stage, seen, points, sharpest, gap, headOff, dustHeight, nearFloor,
          dx: face * (to.x - from.x), dy: to.y - from.y, slamHeight: -to.y });
        for (let i = 0; i < 40; i++) step(16);
      }
      return out;
    });
    await page.close();
    for (const r of rows) {
      const m = gender + JSON.stringify(r);
      assert.ok(r.seen > 2 && r.points >= 12, '弧線要細分 ' + m);
      assert.ok(r.sharpest <= 30, '沒有尖角 ' + m);
      assert.ok(r.gap <= 12 && r.headOff < .5, '弧線連續、起點就在鎚頭 ' + m);
      assert.ok(r.nearFloor && r.dustHeight <= 56, '離開鎚頭的打擊外緣必須是貼地塵浪 ' + m);
      if (r.stage === 0) assert.ok(r.dx >= 130 && r.dy >= 40, 'v51 第一段從背後掄過頭頂、斜劈到身前 ' + m);
      if (r.stage === 1) assert.ok(r.dy <= -75, '第二段從低處向上撩 ' + m);
      if (r.stage === 2) assert.ok(r.dy >= 90 && r.slamHeight <= 25, '第三段由頭頂向地面砸落 ' + m);
    }
    assert.deepEqual(errors, []);
  }
});

test('戰士鎚風：出手窗走到一半掉幀仍補畫、甩出後留在原地、拖影不過柵欄、缺新圖也從前方出風', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const setup = () => {
    phaserGame.loop.sleep();
    const s = battleScene, b = s.hero.body;
    let now = s.time.now;
    s.invulnUntil = Infinity; s.fxHitstop = () => {};
    s.mobs.getChildren().forEach(m => { m.body.enable = false; });
    const step = dt => phaserGame.step(now += dt, dt);
    const at = time => { while (now < time - .01) step(Math.min(1000 / 60, time - now)); };
    const begin = (stage, face, x, y = GROUND_Y) => {
      s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity;
      s.hero.setPosition(x, y).setVelocity(0, 0); s.syncHeroBody(); s.face = face;
      s.startComboStage(stage);
      return s.attacks.at(-1);
    };
    window.fxd = { s, b, step, at, begin };
  };
  for (const gender of ['男版', '女版']) {
    const { page, errors } = await openJob(browser, 'builder', gender);
    await page.evaluate(setup);
    const r = await page.evaluate(() => {
      const { s, b, step, at, begin } = fxd, out = { late: [], warm: [], long: [], air: [], tilt: [], wall: [] };
      for (const stage of [0, 1, 2]) {
        /* 出手窗已開、氣流還沒出現時，一個長幀跨過整段 */
        const hit = begin(stage, 1, 700);
        at(hit.startedAt + hit.gust.at - 3);
        const before = hit.fx?.commandBuffer.length || 0, opened = s.time.now >= hit.hitStart;
        step(300);
        out.late.push({ stage, opened, before, after: hit.fx?.active ? hit.fx.commandBuffer.length : 0 });
        for (let i = 0; i < 40; i++) step(16);
      }
      /* 氣流剛出現就掉幀、又預輸入下一段：判定掃到的最前緣要上過畫面 */
      for (const stage of [0, 1]) {
        const hit = begin(stage, 1, 700), drawn = [], draw = s.drawMeleeEdge;
        s.drawMeleeEdge = function (h, shape) { if (h === hit && shape.ring) drawn.push(shape.wind.front); return draw.call(this, h, shape); };
        at(hit.startedAt + hit.gust.at + 8);
        s.attack();
        const first = Math.max(...drawn);
        step(s.comboCancelAt - s.time.now + 5);
        s.drawMeleeEdge = draw;
        const kept = !!hit.fx?.active && hit.fx.commandBuffer.length > 0, next = s.comboStage;
        const full = s.gustShape(hit, 1, 0, 0).wind.front;
        for (let i = 0; i < 6; i++) step(16);
        out.warm.push({ stage, next, first: full - first, gap: full - Math.max(...drawn), kept, gone: !hit.fx?.active });
        for (let i = 0; i < 60; i++) step(16);
      }
      /* 起手後一個長幀跨過前踏與出風：出風位置＝物理步當下的位置，觸及不短於 v41 */
      const m = s.mobs.getChildren()[0];
      for (const face of [1, -1]) for (const stage of [0, 1, 2]) {
        s.clearAttacks(); s.hero.setPosition(800, GROUND_Y).setVelocity(0, 0); s.syncHeroBody();
        for (let i = 0; i < 20; i++) step(16);
        const hit = begin(stage, face, 800), limit = [162.5, 185.9, 222.7][stage], x0 = b.center.x;
        m.body.enable = true; m.body.moves = false; m.body.updateFromGameObject();
        const edge = face > 0 ? m.body.left : m.body.right;
        m.setPosition(m.x + x0 + face * limit - edge, m.y + b.center.y - m.body.center.y); m.body.updateFromGameObject();
        m.setData({ hp: 1e6, lockUntil: Infinity });
        step(420);
        out.long.push({ face, stage, hit: hit.hitSet.has(m), anchor: face * (hit.gust.world.x - x0), lunge: WEAPONS.builder.stages[stage].lunge[0] });
        m.body.enable = false;
        for (let i = 0; i < 60; i++) step(16);
      }
      /* 空中邊移動邊揮：甩出去的氣流留在世界座標原地 */
      for (const face of [1, -1]) {
        const hit = begin(2, face, 800, GROUND_Y - 120);
        const roots = [], hero = [], draw = s.drawMeleeEdge;
        s.drawMeleeEdge = function (h, shape) {
          if (h === hit && shape.ring) { const q = shape.wind.polys[0].pts, a = q[0], z = q.at(-1); roots.push([(a.x + z.x) / 2, (a.y + z.y) / 2]); hero.push(b.center.x); }
          return draw.call(this, h, shape);
        };
        while (s.time.now < hit.hitEnd) { s.hero.setVelocityX(face * 240); step(1000 / 60); }
        s.drawMeleeEdge = draw;
        out.air.push({ face, n: roots.length, moved: Math.abs(hero.at(-1) - hero[0]),
          drift: Math.max(...roots.map(p => Math.hypot(p[0] - roots[0][0], p[1] - roots[0][1]))) });
        for (let i = 0; i < 60; i++) step(16);
      }
      /* 跳起來揮（身體傾斜）：鎚風在畫面上時，鎚頭判定不超出它的前緣 */
      for (const dt of [1000 / 120, 1000 / 60, 1000 / 33, 31, 1000 / 30]) for (const face of [1, -1]) for (const stage of [0, 1, 2]) for (const delay of [0, 60, 120]) {
        for (let i = 0; i < 12; i++) step(dt);
        b.moves = true;
        const hit = begin(stage, face, 800), draw = s.drawMeleeEdge;
        for (let i = 0; i * dt < delay; i++) step(dt);
        s.hero.setVelocityY(-520);
        let over = -Infinity, lean = 0;
        s.drawMeleeEdge = function (h, shape) {
          if (h === hit && shape.ring) { over = Math.max(over, face * (shape.tip.x - shape.wind.front) + hit.tipR); lean = Math.max(lean, Math.abs(s.heroTilt())); }
          return draw.call(this, h, shape);
        };
        while (s.time.now < hit.hitEnd) step(dt);
        s.drawMeleeEdge = draw;
        out.tilt.push({ dt, face, stage, delay, over, lean });
        for (let i = 0; i < 50; i++) step(16);
      }
      /* 貼柵欄：拖影與鎚風都不得畫過去，被切成零面積的風痕也打不到另一側 */
      const fence = s.fenceZone.body, fill = Phaser.GameObjects.Graphics.prototype.fillPoints;
      for (const face of [1, -1]) for (const stage of [0, 1, 2]) {
        const wall = face > 0 ? fence.left : fence.right;
        const hit = begin(stage, face, wall - face * 24);
        let over = -Infinity, n = 0, ghost = false;
        Phaser.GameObjects.Graphics.prototype.fillPoints = function (pts, ...a) {
          if (this === s.trail?.g || this === hit.fx) for (const p of pts) { n++; over = Math.max(over, face * (p.x - wall)); }
          return fill.call(this, pts, ...a);
        };
        while (s.time.now < hit.hitEnd) {
          step(1000 / 60);
          const shape = s.meleeShape(hit, Math.min(s.time.now, hit.hitEnd), b.center.x, b.bottom);
          for (const q of shape.wind?.polys || []) if (Math.max(...q.pts.map(p => p.x)) - Math.min(...q.pts.map(p => p.x)) <= .5) ghost = true;
        }
        Phaser.GameObjects.Graphics.prototype.fillPoints = fill;
        out.wall.push({ face, stage, n, over, ghost, stop: hit.stopX === wall });
        for (let i = 0; i < 40; i++) step(16);
      }
      return out;
    });
    await page.close();
    for (const x of r.late) assert.ok(x.opened && x.before === 0 && x.after > 0, '掉幀仍要補畫鎚風 ' + gender + JSON.stringify(x));
    for (const x of r.warm) assert.ok(x.first > 5 && x.gap < 1 && x.kept && x.next === x.stage + 1 && x.gone, '判定掃到的前緣要上過畫面 ' + gender + JSON.stringify(x));
    for (const x of r.long) assert.ok(x.hit && x.anchor >= x.lunge - 3, '長幀不縮短觸及 ' + gender + JSON.stringify(x));
    for (const x of r.air) assert.ok(x.n > 2 && x.moved > 10 && x.drift < 1, '鎚風甩出後不跟著人走 ' + gender + JSON.stringify(x));
    for (const x of r.tilt) assert.ok(Number.isFinite(x.over) && x.over <= 2, '鎚頭判定不超出鎚風前緣 ' + gender + JSON.stringify(x));
    assert.ok(r.tilt.some(x => x.lean > .05), '要涵蓋身體傾斜的情況');
    for (const x of r.wall) assert.ok(x.stop && x.n > 0 && x.over <= .01 && !x.ghost, '不畫過柵欄 ' + gender + JSON.stringify(x));
    assert.deepEqual(errors, []);

    /* 新圖載入失敗：退回舊圖，出風格要跟著舊圖的動作 */
    const old = await browser.newPage({ serviceWorkers: 'block' });
    await old.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') return route.abort();
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (/hd(?:4[249]|5[01])\/hero-builder-.-atk/.test(file)) return route.fulfill({ status: 404 });
      return route.fulfill({ path: path.join(__dirname, '..', file) });
    });
    await old.goto('http://localhost');
    await old.evaluate(async g => { await showSelect(); S.tutorialDone = true; S.calmMode = false; pickJob('builder'); pickGender(g); startGame(); }, gender);
    await old.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down);
    await old.evaluate(setup);
    const fb = await old.evaluate(() => [0, 1, 2].map(stage => {
      const hit = fxd.begin(stage, 1, 700), m = hit.motion;
      return { stage, old: m.n < 6, at: hit.gust.at, fwd: hit.gust.fwd, inWindow: hit.startedAt + hit.gust.at < hit.hitEnd - 50,
        same: Math.abs(fxd.s.motionTip(m, fxd.s.motionFrameAt(m, hit.gust.at), 0, 0, 1, 0).x - hit.gust.fwd) < .01 };
    }));
    const note = await old.evaluate(() => ({ missing: battleScene.missing.filter(k => k.startsWith('hero42-')).length, text: $('battleMsg').textContent }));
    /* 揮到一半死亡：拖影當場清掉，不留在畫面上（舊圖 atk1 第 2 格停 85 ms，過 95 ms 才有兩點形成拖影） */
    const trail = await old.evaluate(() => {
      const { s, begin, step } = fxd, hit = begin(0, 1, 800);
      while (s.time.now < hit.hitStart + 95) step(1000 / 60);
      const before = s.trail.g.commandBuffer.length;
      s.die(); step(1000 / 60);
      return { before, after: s.trail.g.commandBuffer.length };
    });
    await old.close();
    assert.equal(note.missing, 3);
    assert.match(note.text, /HP \d+ 攻擊/);
    assert.ok(!note.text.includes('色塊'), '有舊圖可用就不說用色塊替代');
    assert.ok(trail.before > 0 && trail.after === 0, '死亡清掉拖影 ' + JSON.stringify(trail));
    for (const x of fb) assert.ok(x.old && x.fwd > 30 && x.inWindow && x.same, '舊圖也從鎚頭前方出風 ' + gender + JSON.stringify(x));
  }
});

test('瀏覽器真的卡住時，攻擊與前踏同步、觸及不短於 v41；低更新率淡出不回亮', { timeout: 180000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  /* v44：刺客前兩段改為貼身短距近戰（front 118／130），不再要求 v41 的 174.2／196.1 */
  const limits = { builder: [162.5, 185.9, 222.7], mechanic: [116, 128] };
  for (const job of ['builder', 'mechanic']) {
    const { page, errors } = await openJob(browser, job);
    const r = await page.evaluate(async limits => {
      const s = battleScene, b = s.hero.body, m = s.mobs.getChildren()[0], out = { freeze: [], fade: [] };
      s.fxHitstop = () => {}; s.invulnUntil = Infinity;
      const sleep = ms => new Promise(done => setTimeout(done, ms));
      const frame = () => new Promise(done => s.events.once('postupdate', done));
      const until = async ok => { for (let i = 0; i < 900 && !ok(); i++) await frame(); };
      /* 真實 requestAnimationFrame：起手後堵住主執行緒 */
      for (const block of [180, 420]) for (const face of [1, -1]) for (const [stage, limit] of limits.entries()) {
        s.clearAttacks(); s.comboStage = -1; s.comboQueued = false; s.atkPoseUntil = 0; s.lastAtk = -Infinity;
        s.mobs.getChildren().forEach(q => { q.body.enable = false; });
        s.hero.setPosition(800, GROUND_Y).setVelocity(0, 0); s.syncHeroBody();
        await frame(); await until(() => b.blocked.down); await frame();
        s.face = face;
        const x0 = b.center.x;
        m.body.enable = true; m.body.moves = false; m.body.updateFromGameObject();
        m.setPosition(m.x + x0 + face * limit - (face > 0 ? m.body.left : m.body.right), m.y + b.center.y - m.body.center.y);
        m.body.updateFromGameObject(); m.setData({ hp: 1e6, lockUntil: Infinity });
        s.startComboStage(stage);
        const hit = s.attacks.at(-1), t0 = s.time.now;
        let physics = 0, skew = 0;
        const count = dt => { physics += dt * 1000; };
        s.physics.world.on('worldstep', count);
        const end = performance.now() + block;
        while (performance.now() < end);
        await until(() => { skew = Math.max(skew, Math.abs(s.time.now - t0 - physics)); return s.time.now > hit.hitEnd + 60; });
        s.physics.world.off('worldstep', count);
        out.freeze.push({ block, face, stage, hit: hit.hitSet.has(m), skew });
      }
      /* 各種低更新率相位：濃度只會往下 */
      phaserGame.loop.sleep();
      let now = s.time.now;
      const step = dt => phaserGame.step(now += dt, dt);
      s.mobs.getChildren().forEach(q => { q.body.enable = false; });
      const g = Phaser.GameObjects.Graphics.prototype, style = g.fillStyle;
      for (const dt of [1000 / 60, 1000 / 30, 50]) for (let phase = 0; phase < dt; phase += 3) for (const stage of limits.keys()) {
        s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity;
        s.hero.setPosition(800, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1;
        s.startComboStage(stage);
        const hit = s.attacks.at(-1), alphas = [], draw = s.drawMeleeEdge;
        s.drawMeleeEdge = function (h, shape) {
          let top = 0;
          g.fillStyle = function (c, a, ...rest) { top = Math.max(top, a); return style.call(this, c, a, ...rest); };
          draw.call(this, h, shape); g.fillStyle = style;
          if (h === hit && top) alphas.push(top);
        };
        if (phase) step(phase);
        while (now < hit.hitEnd + 120) step(dt);
        s.drawMeleeEdge = draw;
        out.fade.push({ dt, phase, stage, n: alphas.length, rise: Math.max(0, ...alphas.slice(1).map((a, i) => a - alphas[i])) });
      }
      return out;
    }, limits[job]);
    await page.close();
    for (const x of r.freeze) assert.ok(x.hit && x.skew < 10, '卡頓時時間與物理同步、打得到 ' + job + JSON.stringify(x));
    for (const x of r.fade) assert.ok(x.n > 0 && x.rise < 1e-6, '淡出不回亮 ' + job + JSON.stringify(x));
    assert.deepEqual(errors, []);
  }
});

test('遊戲時鐘：卡頓後重選角色不跳時間、補間與場景同步、失焦低更新率不變慢', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const { page, errors } = await openJob(browser, 'builder');
  const r = await page.evaluate(async () => {
    const out = {}, frame = () => new Promise(done => battleScene.events.once('postupdate', done));
    const stall = ms => { const end = performance.now() + ms; while (performance.now() < end); };
    let s = battleScene;
    await frame(); await frame();
    /* 補間與 delayedCall 用同一個時鐘 */
    const t0 = s.time.now;
    let tween = 0, call = 0, n = 0, tweenN = 0, callN = 0;
    const count = () => n++;
    s.events.on('postupdate', count);
    s.tweens.add({ targets: { v: 0 }, v: 1, duration: 600, onComplete: () => { tween = s.time.now - t0; tweenN = n; } });
    s.time.delayedCall(600, () => { call = s.time.now - t0; callN = n; });
    await frame(); stall(420);
    for (let i = 0; i < 300 && !(tween && call); i++) await frame();
    s.events.off('postupdate', count);
    out.tween = tween; out.call = call; out.lag = tweenN - callN;
    /* 卡頓後重選角色：時間延續，不把卡掉的時間補回來 */
    await frame(); stall(420); await frame();
    const before = s.time.now, hero = s.hero;
    pickJob('mechanic'); pickGender('男版'); startExplore(true);
    const stamps = [];
    for (let i = 0; i < 900 && stamps.length < 5; i++) {
      await new Promise(done => requestAnimationFrame(done));
      if (battleScene.hero !== hero && battleScene.sys.isActive()) stamps.push(battleScene.time.now);
    }
    out.jump = stamps[0] - before;
    out.steps = stamps.slice(1).map((v, i) => v - stamps[i]);
    /* 視窗失焦、每幀約 30 ms：遊戲速度仍跟著真實時間 */
    s = battleScene;
    phaserGame.loop.blur();
    const busy = () => stall(28);
    s.events.on('postupdate', busy);
    for (let i = 0; i < 15; i++) await frame();
    const w0 = performance.now(), g0 = s.time.now;
    for (let i = 0; i < 40; i++) await frame();
    out.speed = (s.time.now - g0) / (performance.now() - w0);
    s.events.off('postupdate', busy);
    return out;
  });
  await page.close();
  const m = JSON.stringify(r);
  /* 啟動、收尾與 16.66／16.67 ms 的捨入會差 1～3 幀；以幀數比，忙碌時單幀變長也不誤判（脫節會差二十幾幀） */
  assert.ok(r.lag >= -1 && r.lag <= 3 && r.tween >= 580 && r.call >= 580, '補間與場景計時同步 ' + m);
  assert.ok(r.jump >= 0 && r.jump < 200, '重選角色時間不跳 ' + m);
  assert.ok(r.steps.every(d => d >= 0 && d < 200), '時間只往前 ' + m);
  assert.ok(r.speed > .85 && r.speed < 1.15, '失焦時不變慢 ' + m);
  assert.deepEqual(errors, []);
});

/* ====================== v42 第三輪：真的放怪、真的命中 ====================== */
const V41_REACH = { builder: [162.5, 185.9, 222.7], mechanic: [116, 128, 245.3] }; /* v44：刺客前兩段改為貼身近戰 118／130（原 v41 174.2／196.1）；第 3 段擲出仍 ≥ 245.3 */

test('三段普攻實際觸及不短於 v41：同高度靜止起手，真的放怪、60 Hz 逐幀、左右兩向（男女、戰士盜賊）', { timeout: 420000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const job of ['builder', 'mechanic']) for (const gender of ['男版', '女版']) {
    const { page, errors } = await openJob(browser, job, gender);
    const reach = await page.evaluate(() => {
      phaserGame.loop.sleep();
      const s = battleScene, b = s.hero.body;
      let T = s.time.now;
      const go = ms => { for (let r = ms; r > .01;) { const d = Math.min(r, 1000 / 60); T += d; phaserGame.step(T, d); r -= d; } };
      s.fxHitstop = () => {}; s.fxShake = () => {}; s.cameras.main.shake = () => {}; s.invulnUntil = Infinity;
      const mobs = s.mobs.getChildren(), m = mobs[0];
      const place = (x, face) => {
        mobs.forEach((q, i) => { q.body.updateFromGameObject(); q.setPosition(q.x + 3000 + i * 200 - q.body.left, q.y); q.body.updateFromGameObject(); q.body.moves = false; q.setData({ hp: 1e6, lockUntil: Infinity }); });
        m.body.updateFromGameObject();
        const edge = face > 0 ? m.body.left : m.body.right;
        m.setPosition(m.x + x - edge, m.y + (b.center.y - m.body.center.y));
        m.body.updateFromGameObject(); m.body.moves = false; m.body.enable = true; m.setData({ hp: 1e6, lockUntil: Infinity });
      };
      const tryHit = (stage, face, d) => {
        s.clearAttacks(); s.comboStage = -1; s.lastAtk = -1e9; s.atkBufferUntil = 0; s.hurtUntil = 0;
        s.hero.setPosition(face > 0 ? 700 : 900, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = face; go(300);
        const sx = b.center.x; place(sx + face * d, face);
        const hp0 = m.getData('hp');
        s.startComboStage(stage); go(900);
        const hit = m.getData('hp') < hp0;
        s.clearAttacks();
        return hit;
      };
      const out = {};
      for (const face of [1, -1]) for (const stage of [0, 1, 2]) {
        let lo = 0, hi = 400;
        for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (tryHit(stage, face, mid)) lo = mid; else hi = mid; }
        out[face + '_' + stage] = Math.round(lo * 10) / 10;
      }
      return out;
    });
    await page.close();
    const v41 = V41_REACH[job];
    for (const face of [1, -1]) for (const stage of [0, 1, 2]) {
      const got = reach[face + '_' + stage];
      assert.ok(got >= v41[stage], `${job} ${gender} 面向${face} 第${stage + 1}段 實測 ${got} < v41 ${v41[stage]}`);
    }
    assert.deepEqual(errors, []);
  }
});

test('近戰可見風痕與命中共用同一份幾何：46×80 測試框、外緣容差、補畫看得見、浮空怪各相位', { timeout: 420000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const [job, gender] of [['builder', '男版'], ['builder', '女版'], ['mechanic', '男版'], ['mechanic', '女版']]) {
    const { page, errors } = await openJob(browser, job, gender);
    const r = await page.evaluate(() => {
      phaserGame.loop.sleep();
      const s = battleScene, b = s.hero.body, job = s.cfg.jobKey;
      s.fxHitstop = () => {}; s.fxShake = () => {}; s.cameras.main.shake = () => {}; s.invulnUntil = Infinity;
      let now = s.time.now;
      const step = (dt = 1000 / 60) => phaserGame.step(now += dt, dt);
      const at = time => { while (now < time) step(Math.min(1000 / 60, time - now)); };
      const mobs = s.mobs.getChildren();
      const park = () => mobs.forEach((m, i) => { m.body.updateFromGameObject(); m.setPosition(m.x + 3000 + i * 200 - m.body.left, m.y); m.body.updateFromGameObject(); m.body.moves = false; m.setData({ hp: 1000, lockUntil: Infinity }); });
      const begin = (stage, face, x) => {
        s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity; s.atkBufferUntil = 0;
        s.hero.setPosition(x, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); b.moves = false; s.face = face;
        s.startComboStage(stage);
        return s.attacks.at(-1);
      };
      /* 獨立於引擎的幾何：多邊形（取畫出的點）與矩形距離、線段膠囊與矩形距離 */
      const inPoly = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i].y > y) !== (pts[j].y > y) && x < (pts[j].x - pts[i].x) * (y - pts[i].y) / (pts[j].y - pts[i].y) + pts[i].x) c = !c; return c; };
      const polyTouch = (pts, R) => {
        if (pts.some(p => p.x >= R.left && p.x <= R.right && p.y >= R.top && p.y <= R.bottom)) return true;
        if (inPoly(pts, R.left, R.top) || inPoly(pts, R.right, R.top) || inPoly(pts, R.left, R.bottom) || inPoly(pts, R.right, R.bottom)) return true;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const a = pts[j], c = pts[i], n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y)));
          for (let k = 0; k <= n; k++) { const x = a.x + (c.x - a.x) * k / n, y = a.y + (c.y - a.y) * k / n; if (x >= R.left && x <= R.right && y >= R.top && y <= R.bottom) return true; }
        }
        return false;
      };
      const segTouch = (a, c, rad, R) => {
        const n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / 2));
        for (let k = 0; k <= n; k++) {
          const x = a.x + (c.x - a.x) * k / n, y = a.y + (c.y - a.y) * k / n;
          const px = Math.min(Math.max(x, R.left), R.right), py = Math.min(Math.max(y, R.top), R.bottom);
          if ((px - x) ** 2 + (py - y) ** 2 <= rad * rad) return true;
        }
        return false;
      };
      const grow = (R, d) => ({ left: R.left - d, right: R.right + d, top: R.top - d, bottom: R.bottom + d });
      const proto = Phaser.GameObjects.Graphics.prototype, fillPoints = proto.fillPoints, fillStyle = proto.fillStyle;
      const out = { geometry: [], catchup: [], floating: [] };
      for (const face of [1, -1]) for (const stage of [0, 1, 2]) {
        if (WEAPONS[job].stages[stage].boomerang) continue;
        const x = face > 0 ? 700 : 900;
        park();
        const hit = begin(stage, face, x);
        const foot = b.bottom, bx = b.center.x;
        let prevTip = null, mism = [], drawnEqual = true, polysSeen = 0;
        for (let tt = hit.hitStart - hit.startedAt; tt <= hit.hitEnd - hit.startedAt; tt += 10) {
          const tau = hit.startedAt + tt;
          const q = s.meleeShape(hit, tau - 1, bx, foot);
          const shape = s.meleeShape(hit, tau, bx, foot, q.tip);
          if (!shape.ring) continue;
          /* 實際畫出去的多邊形＝碰撞用的多邊形 */
          const drawn = [], alphas = [];
          proto.fillPoints = function (p, ...a) { drawn.push(p.map(v => ({ x: v.x, y: v.y }))); return fillPoints.call(this, p, ...a); };
          proto.fillStyle = function (c, a, ...rest) { alphas.push(a); return fillStyle.call(this, c, a, ...rest); };
          s.drawMeleeEdge(hit, shape);
          proto.fillPoints = fillPoints; proto.fillStyle = fillStyle;
          polysSeen += drawn.length;
          if (drawn.length !== shape.wind.polys.length || !drawn.every((p, i) => p.length === shape.wind.polys[i].pts.length && p.every((v, k) => v.x === shape.wind.polys[i].pts[k].x && v.y === shape.wind.polys[i].pts[k].y))) drawnEqual = false;
          if (!alphas.some(a => a > .04)) drawnEqual = false;
          /* 46×80 測試框掃過整個區域：引擎的接觸判定與畫出來的幾何一致（容差 1px） */
          for (let dx = -40; dx <= 330; dx += 7) for (let cy = foot - 190; cy <= foot + 10; cy += 9) {
            const cx = bx + face * dx, R = { left: cx - 23, right: cx + 23, top: cy - 40, bottom: cy + 40 };
            const eng = s.meleeTouches(shape, R, hit.tipR, {});
            const geo = (R2, d) => drawn.some(p => polyTouch(p, R2)) || segTouch(shape.prev, shape.tip, hit.tipR + d, R2) || segTouch(shape.chest, shape.tip, 12 + d, R2);
            if (eng && !geo(grow(R, 1.5), 1.5)) mism.push(['engine-only', tt, dx, Math.round(cy - foot)]);
            if (!eng && geo({ left: R.left + 1.5, right: R.right - 1.5, top: R.top + 1.5, bottom: R.bottom - 1.5 }, -1.5)) mism.push(['draw-only', tt, dx, Math.round(cy - foot)]);
          }
        }
        out.geometry.push({ face, stage, drawnEqual, polysSeen, mism: mism.slice(0, 4), mismCount: mism.length });
        /* 整段出手窗被一個長幀跨過：補畫的圖形不透明度大於 0 且就是真實形狀 */
        park();
        const hit2 = begin(stage, face, x);
        at(hit2.hitStart - 1);
        const alphas = [];
        proto.fillStyle = function (c, a, ...rest) { alphas.push(a); return fillStyle.call(this, c, a, ...rest); };
        step(250);
        proto.fillStyle = fillStyle;
        out.catchup.push({ face, stage, drawn: !!hit2.fx && hit2.fx.commandBuffer.length > 0, maxAlpha: Math.max(0, ...alphas) });
      }
      /* 浮空小鬼：第一、二段貼 100px，各相位（出手時刻在 60Hz 幀內的位置）都要命中 */
      if (job === 'builder') {
        const imp = mobs.find(m => m.getData('fly')) || mobs[0];
        for (const face of [1, -1]) for (const stage of [0, 1]) {
          const x = face > 0 ? 700 : 900;
          const res = [];
          for (let phase = 0; phase < 16; phase += 2) {
            park();
            imp.body.updateFromGameObject();
            const cx = x + face * 100, cy = GROUND_Y - 70;
            imp.setPosition(imp.x + cx - imp.body.center.x, imp.y + cy - imp.body.center.y);
            imp.body.updateFromGameObject(); imp.body.moves = false; imp.body.enable = true; imp.setData({ hp: 1000, lockUntil: Infinity });
            now += phase;
            const hit = begin(stage, face, x);
            at(hit.hitEnd + 80);
            res.push(hit.hitSet.has(imp));
          }
          out.floating.push({ face, stage, res });
        }
      }
      return out;
    });
    await page.close();
    for (const g of r.geometry) {
      const m = JSON.stringify(g);
      assert.ok(g.drawnEqual && g.polysSeen > 0, '畫出的多邊形＝碰撞多邊形，且不透明度大於 0 ' + m + job + gender);
      assert.equal(g.mismCount, 0, '測試框接觸判定與畫出的幾何一致（容差 1.5px） ' + job + gender + m);
    }
    for (const c of r.catchup) assert.ok(c.drawn && c.maxAlpha > .05, '長幀補畫看得見 ' + job + gender + JSON.stringify(c));
    for (const f of r.floating) assert.ok(f.res.every(Boolean), '浮空小鬼各相位都命中 ' + job + gender + JSON.stringify(f));
    assert.deepEqual(errors, []);
  }
});

test('盜賊第三段：長幀補掃去回命中、柵欄前出手不穿牆、從實際握點出手', { timeout: 180000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const { page, errors } = await openJob(browser, 'mechanic');
  const r = await page.evaluate(() => {
    phaserGame.loop.sleep();
    const s = battleScene, b = s.hero.body;
    s.fxHitstop = () => {}; s.fxShake = () => {}; s.cameras.main.shake = () => {}; s.invulnUntil = Infinity;
    let now = s.time.now;
    const step = (dt = 8) => phaserGame.step(now += dt, dt);
    const at = time => { while (now < time) step(Math.min(8, time - now)); };
    const all = s.mobs.getChildren(), [, mid, far] = all;
    const place = (m, x, cy) => {
      m.body.updateFromGameObject();
      m.setPosition(m.x + x - m.body.left, m.y + cy - m.body.height / 2 - m.body.top);
      m.body.updateFromGameObject(); m.body.enable = true; m.body.moves = false;
      m.setData({ hp: 1000, lockUntil: Infinity });
    };
    const park = () => all.forEach((m, i) => place(m, 3000 + i * 200, GROUND_Y - 60));
    const begin = (x, face = 1) => {
      s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity;
      s.hero.setPosition(x, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); b.moves = false; s.face = face;
      s.startComboStage(2);
      return now;
    };
    const damage = [], damageMob = s.damageMob;
    s.damageMob = function (m, dmg, face, crit, stage, knock, impact) {
      damage.push({ m: all.indexOf(m), impact });
      return damageMob.call(this, m, dmg, face, crit, stage, knock, impact);
    };
    const out = {};
    /* 1. 離手後下一幀直接跳 250 ms（以及一次吃掉整個去回）：去程與回程都要補掃到 */
    const gaps = {};
    for (const [label, plan] of [['release+250', t0 => { at(t0 + 96); step(250); at(t0 + 520); }],
                                 ['整段一幀', t0 => { at(t0 + 40); step(480); }],
                                 ['去程中跳過折返', t0 => { at(t0 + 100); step(180); step(60); at(t0 + 520); }]]) {
      park(); damage.length = 0;
      const t0 = begin(600);
      place(mid, 700, GROUND_Y - 60); place(far, 805, GROUND_Y - 60);
      plan(t0);
      gaps[label] = { hits: damage.map(d => d.m + ':' + d.impact).sort(), done: s.boomerang === null };
    }
    out.gaps = gaps;
    /* 2. 柵欄前 36px 出手：起點、去程、回程都在柵欄同側，牆後目標不受傷 */
    park(); damage.length = 0;
    const wall = s.fenceZone.body.left;
    const t1 = begin(wall - 36);
    place(mid, wall + 24, GROUND_Y - 60);        // 牆後
    place(far, wall - 70, GROUND_Y - 60);        // 牆前
    let maxX = -Infinity;
    for (let tt = 0; tt <= 520; tt += 4) { at(t1 + tt); if (s.boomerang?.pos) maxX = Math.max(maxX, s.boomerang.pos.x, s.boomerang.start?.x ?? -Infinity); }
    out.fence = { maxX, wall, behind: damage.some(d => d.m === 1), front: damage.some(d => d.m === 2) };
    /* 3. 出手點＝離手那一幀畫面上的握點，不是身體高度（角色懸空，身體正在傾斜；各種更新率） */
    out.grip = [];
    for (const face of [1, -1]) for (const dt of [1000 / 120, 1000 / 60, 1000 / 30]) {
      park();
      begin(600, face);
      for (let i = 0; i < 60 && !s.boomerang?.released; i++) step(dt);
      const bm = s.boomerang, m = bm.motion, rot = s.heroVisual.rotation;
      const hand = s.motionTip(m, m.events.release, b.center.x, b.bottom, face, rot, 'hand');
      out.grip.push({ face, dt, rot, gap: Math.hypot(bm.start.x - hand.x, bm.start.y - hand.y), lift: Math.abs(hand.y - (b.bottom - 60)) });
    }
    return out;
  });
  await page.close();
  for (const [label, g] of Object.entries(r.gaps)) {
    assert.deepEqual(g.hits, ['1:throw', '1:throwBack', '2:throw', '2:throwBack'], label + ' ' + JSON.stringify(g));
    assert.ok(g.done, label + ' 結算到接住後才銷毀');
  }
  assert.ok(r.fence.maxX <= r.fence.wall - 1, '起點與飛行都在柵欄同側 ' + JSON.stringify(r.fence));
  assert.ok(!r.fence.behind, '牆後目標不受傷 ' + JSON.stringify(r.fence));
  assert.ok(r.fence.front, '牆前目標仍被打到 ' + JSON.stringify(r.fence));
  for (const g of r.grip) assert.ok(g.gap < 1 && g.lift > 5 && Math.abs(g.rot) > .05, '出手點＝離手當幀的握點 ' + JSON.stringify(g));
  assert.deepEqual(errors, []);
});

test('預輸入遇長幀：先把前一段補掃到命中窗尾端再接下一段；暫停清前踏同時清速度', { timeout: 180000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const job of ['builder', 'mechanic']) {
    const { page, errors } = await openJob(browser, job);
    const r = await page.evaluate(() => {
      phaserGame.loop.sleep();
      const s = battleScene, b = s.hero.body;
      s.fxHitstop = () => {}; s.fxShake = () => {}; s.cameras.main.shake = () => {}; s.invulnUntil = Infinity;
      let now = s.time.now;
      const step = (dt = 1000 / 60) => phaserGame.step(now += dt, dt);
      const mobs = s.mobs.getChildren(), m = mobs[0];
      const place = x => {
        mobs.forEach((q, i) => { q.body.updateFromGameObject(); q.setPosition(q.x + 3000 + i * 200 - q.body.left, q.y); q.body.updateFromGameObject(); q.body.moves = false; q.setData({ hp: 1e6, lockUntil: Infinity }); });
        m.body.updateFromGameObject();
        m.setPosition(m.x + x - m.body.left, m.y + (b.center.y - m.body.center.y));
        m.body.updateFromGameObject(); m.body.moves = false; m.body.enable = true;
      };
      const run = bigFrame => {
        s.clearAttacks(); s.comboStage = -1; s.lastAtk = -1e9; s.atkBufferUntil = 0; s.hurtUntil = 0; s.atkPoseUntil = 0;
        s.hero.setPosition(600, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1;
        for (let i = 0; i < 20; i++) step();
        place(b.center.x + (s.cfg.jobKey === 'mechanic' ? 100 : 120)); /* v44：刺客第 1 段改為貼身近戰（觸及 118），敵人放 100 */
        const hp0 = m.getData('hp');
        s.startComboStage(0);
        step(30);
        BattleInput.attackTap = true;
        const need = s.comboCancelAt - s.comboStageStart - 30 + 20; /* 跨過取消點 */
        if (bigFrame) step(need); else for (let t = 0; t < need; t += 1000 / 60) step();
        const result = { hit: m.getData('hp') < hp0, stage: s.comboStage };
        for (let i = 0; i < 30; i++) step();
        return result;
      };
      const normal = run(false), big = run(true);
      /* 取消窗仍是 140／145 ms */
      const cancel = [];
      for (const stage of [0, 1]) {
        s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity;
        s.hero.setPosition(600, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1; s.startComboStage(stage);
        cancel.push(Math.round(s.comboCancelAt - s.comboStageStart));
      }
      /* 暫停（resetBattleInput 與暫停同一路徑）清前踏：恢復後第一個 16ms 幀不再滑動 */
      s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity; s.atkBufferUntil = 0;
      b.moves = true;
      s.hero.setPosition(600, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1;
      for (let i = 0; i < 20; i++) step();
      s.startComboStage(0);
      for (let i = 0; i < 60 && !(s.lunge?.active && Math.abs(b.velocity.x) > 60); i++) step();
      const moving = Math.abs(b.velocity.x);
      resetBattleInput();
      const x0 = b.center.x;
      step(16);
      const drift = Math.abs(b.center.x - x0);
      return { normal, big, cancel, moving, drift };
    });
    await page.close();
    assert.ok(r.normal.hit && r.normal.stage === 1, job + ' 逐幀對照組 ' + JSON.stringify(r.normal));
    assert.ok(r.big.hit && r.big.stage === 1, job + ' 長幀也要先打到第一段再接第二段 ' + JSON.stringify(r.big));
    if (job === 'mechanic') assert.deepEqual(r.cancel, [130, 135]);
    assert.equal(r.moving, 0, 'v44：戰士與盜賊普攻都原地不前踏 ' + job); /* v44：戰士原本 moving>60，依使用者回饋改為原地 */
    assert.ok(r.drift < 1, job + ' 暫停恢復後不再滑動 ' + r.drift);
    assert.deepEqual(errors, []);
  }
});

test('盜賊瞬殺特效：速度線與扳手命中火花，不用青色、白色粗線與矩形，殘影不偏紫，減少動態也簡化', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const { page, errors } = await openJob(browser, 'mechanic');
  const r = await page.evaluate(() => {
    phaserGame.loop.sleep();
    const s = battleScene, b = s.hero.body;
    s.fxHitstop = () => {}; s.fxShake = () => {}; s.cameras.main.shake = () => {}; s.invulnUntil = Infinity;
    let now = s.time.now;
    const step = (dt = 1000 / 60) => phaserGame.step(now += dt, dt);
    const proto = Phaser.GameObjects.Graphics.prototype, names = ['fillStyle', 'lineStyle', 'fillRect', 'strokeRect', 'fillRoundedRect', 'strokeRoundedRect', 'fillCircle', 'strokeCircle', 'fillEllipse', 'strokeEllipse', 'fillPoints', 'strokePoints', 'lineBetween'];
    const orig = Object.fromEntries(names.map(n => [n, proto[n]]));
    const run = reduced => {
      const rec = { colors: [], calls: Object.fromEntries(names.map(n => [n, 0])), widths: [], closed: 0, durations: [] };
      for (const n of names) proto[n] = function (...a) {
        rec.calls[n]++;
        if (n === 'fillStyle') rec.colors.push(a[0]);
        if (n === 'lineStyle') { rec.colors.push(a[1]); rec.widths.push(a[0]); }
        if (n === 'strokePoints' && a[1]) rec.closed++;
        return orig[n].apply(this, a);
      };
      const tweenAdd = s.tweens.add;
      s.tweens.add = function (cfg) { if (cfg && cfg.targets && cfg.targets.commandBuffer) rec.durations.push(cfg.duration); return tweenAdd.call(this, cfg); };
      s.fxReduced = reduced;
      const mobs = s.mobs.getChildren(), m = mobs[0];
      mobs.forEach((q, i) => { q.body.updateFromGameObject(); q.setPosition(q.x + 3000 + i * 200 - q.body.left, q.y); q.body.updateFromGameObject(); q.body.moves = false; q.setData({ hp: 1000, lockUntil: Infinity }); });
      s.hero.setPosition(600, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1; s.invulnUntil = 0;
      m.body.updateFromGameObject();
      m.setPosition(m.x + 700 - m.body.center.x, m.y + (b.center.y - m.body.center.y));
      m.body.updateFromGameObject(); m.body.moves = false; m.body.enable = true; m.setData({ hp: 1000, lockUntil: Infinity });
      const hp0 = m.getData('hp'), x0 = b.center.x;
      s.shadowBlink(1);
      const result = { hit: m.getData('hp') < hp0, moved: b.center.x - x0, invuln: s.invulnUntil - s.time.now };
      for (let i = 0; i < 30; i++) step();
      Object.assign(proto, orig);
      s.tweens.add = tweenAdd;
      s.fxReduced = false;
      return { ...rec, ...result };
    };
    return { normal: run(false), reduced: run(true), ghost: s.fxJob().ghost, dist: BLINK_DISTANCE };
  });
  await page.close();
  const isCyan = c => { const R = c >> 16 & 255, G = c >> 8 & 255, B = c & 255; return G > R + 40 && B > R + 40; };
  const isPurple = c => { const R = c >> 16 & 255, G = c >> 8 & 255, B = c & 255; return B > G + 40 && R > G + 20; };
  for (const [label, x] of [['一般', r.normal], ['減少動態', r.reduced]]) {
    assert.ok(x.hit && x.moved > 100, label + ' 判定與距離不變 ' + JSON.stringify({ hit: x.hit, moved: x.moved }));
    assert.ok(x.invuln > 250, label + ' 無敵時間不變 ' + x.invuln);
    assert.equal(x.calls.fillRect + x.calls.strokeRect + x.calls.fillRoundedRect + x.calls.strokeRoundedRect, 0, label + ' 不用矩形');
    assert.equal(x.calls.fillCircle + x.calls.strokeCircle + x.calls.fillEllipse + x.calls.strokeEllipse + x.closed, 0, label + ' 不用圓圈');
    assert.ok(!x.colors.some(isCyan), label + ' 不用青色 ' + x.colors.map(c => c.toString(16)));
    assert.ok(!x.colors.some(c => c === 0xffffff), label + ' 不用純白');
    assert.ok(!x.widths.some(w => w >= 4), label + ' 不用粗線');
    assert.ok(x.calls.fillPoints >= 3, label + ' 速度線與火花用漸尖多邊形');
    assert.ok(x.durations.length >= 2 && x.durations.every(d => d <= 260), label + ' 淡出不超過 260 ms ' + x.durations);
  }
  assert.ok(r.reduced.calls.fillPoints < r.normal.calls.fillPoints, '減少動態更簡化');
  assert.ok(!isPurple(r.ghost) && !isCyan(r.ghost), '殘影顏色不偏紫 ' + r.ghost.toString(16));
  assert.deepEqual(errors, []);
});

test('長幀預輸入時前段補畫至少上一次畫面才清除；扳手不飛出世界邊界', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const { page, errors } = await openJob(browser, 'mechanic');
  const r = await page.evaluate(() => {
    phaserGame.loop.sleep();
    const s = battleScene, b = s.hero.body;
    s.invulnUntil = Infinity;
    s.mobs.getChildren().forEach(m => { m.body.enable = false; });
    let now = s.time.now;
    const step = (dt = 8) => phaserGame.step(now += dt, dt);
    const reset = (x, face) => {
      s.clearAttacks(); s.comboStage = -1; s.comboQueued = false; s.lastAtk = -Infinity; s.comboRestUntil = 0; s.atkPoseUntil = 0;
      s.hero.setPosition(x, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = face;
    };
    reset(600, 1);
    s.attack();
    const first = s.attacks.find(h => h.melee);
    let shown = 0;
    phaserGame.events.on('postrender', () => { if (first.fx?.active && first.fx.visible && first.fx.alpha > 0) shown++; });
    for (let i = 0; i < 3; i++) step(10);
    s.attack();                      // 預輸入
    const before = shown;
    step(250);
    const out = { stage: s.comboStage, drawn: !!first.fx, shown: shown - before };
    for (let i = 0; i < 12; i++) step(16);
    out.cleared = !first.fx?.active;
    out.edge = [[WORLD_W - 30, 1], [30, -1]].map(([x, face]) => {
      reset(x, face); b.moves = false; s.startComboStage(2);
      let lo = Infinity, hi = -Infinity, seen = 0;
      for (let i = 0; i < 70; i++) { step(); const q = s.boomerang?.pos; if (q) { seen++; lo = Math.min(lo, q.x); hi = Math.max(hi, q.x); } }
      b.moves = true;
      return { seen, lo, hi, w: WORLD_W };
    });
    return out;
  });
  assert.equal(r.stage, 1);
  assert.ok(r.drawn && r.shown >= 1, JSON.stringify(r));
  assert.ok(r.cleared, '補畫之後仍要清除');
  for (const e of r.edge) assert.ok(e.seen > 0 && e.lo >= 0 && e.hi <= e.w, JSON.stringify(e));
  assert.deepEqual(errors, []);
});

test('刺客強制退回舊圖：第 1、2 段月牙中心線長度全程 ≤ 58 px（男女、左右、完整命中窗）', { timeout: 90000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const gender of ['男版', '女版']) {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') return route.abort();
      if (/\/assets\/hd(?:4[249]|5[01])\/hero-mechanic-[mf]-atk[123]\.webp/.test(url.pathname)) return route.fulfill({ status: 404, body: '' });
      const file = path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
      route.fulfill({ path: file });
    });
    await page.goto('http://localhost');
    await page.evaluate(async g => { await showSelect(); S.tutorialDone = true; S.calmMode = true; pickJob('mechanic'); pickGender(g); startGame(); }, gender);
    await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down);
    const res = await page.evaluate(() => {
      const s = battleScene, b = s.hero.body;
      const rows = [];
      for (const face of [1, -1]) for (const stage of [0, 1]) {
        s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity; s.face = face;
        s.hero.setPosition(700, GROUND_Y); s.hero.setVelocity(0, 0); b.updateFromGameObject();
        s.startComboStage(stage);
        const hit = s.attacks[0];
        let maxArc = 0, samples = 0;
        const times = [];
        for (let t = hit.hitStart; t < hit.hitEnd; t += 2) times.push(t);
        times.push(hit.hitEnd);
        for (const t of times) {
          const shape = s.meleeShape(hit, t, b.center.x, b.bottom);
          const slash = shape.wind?.polys.find(p => p.kind === 'slash');
          if (!slash) continue;
          const n = slash.pts.length / 2;
          const mid = Array.from({ length: n }, (_, i) => {
            const a = slash.pts[i], c = slash.pts[slash.pts.length - 1 - i];
            return { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 };
          });
          let arc = 0;
          for (let i = 1; i < mid.length; i++) arc += Math.hypot(mid[i].x - mid[i - 1].x, mid[i].y - mid[i - 1].y);
          if (arc > maxArc) maxArc = arc;
          samples++;
        }
        rows.push({ face, stage, isNew: !!hit.motion?.isNew, samples, maxArc });
      }
      return rows;
    });
    await page.close();
    assert.deepEqual(errors, []);
    for (const r of res) {
      assert.equal(r.isNew, false, '必須確定退回舊圖 ' + gender + JSON.stringify(r));
      assert.ok(r.samples > 10 && r.maxArc <= 58, '舊圖月牙中心線應 ≤ 58 px ' + gender + JSON.stringify(r));
    }
  }
});

test('法師貼身射擊不漏判（男女、左右、三段 20–50 px）且杖尖跨柵欄不傷牆後、變身冷卻維持 520 ms', { timeout: 90000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const gender of ['男版', '女版']) {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') return route.abort();
      const file = path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
      route.fulfill({ path: file });
    });
    await page.goto('http://localhost');
    await page.evaluate(async g => { await showSelect(); S.tutorialDone = true; S.calmMode = true; pickJob('appraiser'); pickGender(g); startGame(); }, gender);
    await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down);
    const out = await page.evaluate(() => {
      const s = battleScene, b = s.hero.body, mob = s.mobs.getChildren()[0];
      const origStop = s.fxHitstop, origInvuln = s.invulnUntil;
      s.fxHitstop = () => {}; s.fxShake = () => {};
      const step = (ms = 16) => s.sys.step(s.time.now + ms, ms);
      const park = m => { m.setPosition(-900, 300).setData({ hp: 1000, dead: false, lockUntil: Infinity }); m.body.moves = false; m.body.enable = true; m.body.updateFromGameObject(); };
      const resetHero = x => {
        s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity;
        s.invulnUntil = Infinity; s.hurtUntil = 0; s.lockUntil = 0; s.atkPoseUntil = 0; s.dead = false;
        s.hero.setPosition(x, GROUND_Y); s.hero.setVelocity(0, 0); b.updateFromGameObject();
      };
      const placeGround = x => {
        mob.setPosition(x, GROUND_Y - mob.displayHeight / 2);
        mob.setData({ hp: 1000, dead: false, lockUntil: Infinity });
        mob.body.moves = false; mob.body.enable = true; mob.body.updateFromGameObject();
        mob.y += GROUND_Y - mob.body.bottom; mob.body.updateFromGameObject();
      };
      const rows = [];
      for (const face of [1, -1]) for (const stage of [0, 1, 2]) for (const dist of [20, 30, 40, 50]) {
        s.mobs.getChildren().forEach(park);
        s.face = face; resetHero(700);
        placeGround(b.center.x + face * dist);
        s.startComboStage(stage);
        const hit = s.attacks[0];
        while (s.time.now <= hit.hitEnd + 20) step(16);
        rows.push({ face, stage, dist, launched: !!hit.launched, hit: mob.getData('hp') < 1000, bottom: mob.body.bottom });
      }
      /* 每幀 80 ms 的掉幀仍必中貼身地面怪 */
      const lagRows = [];
      for (const face of [1, -1]) for (const stage of [0, 1, 2]) {
        s.mobs.getChildren().forEach(park);
        s.face = face; resetHero(700);
        placeGround(b.center.x + face * 20);
        s.startComboStage(stage);
        const hit = s.attacks[0];
        while (s.time.now <= hit.hitEnd + 20) step(80);
        lagRows.push({ face, stage, launched: !!hit.launched, hit: mob.getData('hp') < 1000 });
      }
      /* 杖尖跨過柵欄：牆後敵人仍不可受傷 */
      const fence = s.fenceZone.body;
      const wallRows = [];
      for (const face of [1, -1]) {
        const wall = face > 0 ? fence.left : fence.right;
        s.mobs.getChildren().forEach(park);
        s.face = face; resetHero(wall - face * 26);
        placeGround(wall + face * 30);
        s.startComboStage(0);
        const hit = s.attacks[0];
        while (s.time.now <= hit.hitEnd + 20) step(16);
        wallRows.push({ face, launched: !!hit.launched, hitBehind: mob.getData('hp') < 1000 });
      }
      /* 變身攻擊冷卻維持 520 ms */
      s.clearAttacks(); s.form = '狼'; s.lastAtk = 1000;
      const savedNow = s.time.now;
      s.time.now = 1450; s.attack();
      const blockedAt450 = s.lastAtk === 1000;
      s.time.now = 1520; s.attack();
      const allowedAt520 = s.lastAtk === 1520;
      s.time.now = savedNow; s.form = '人'; s.invulnUntil = origInvuln; s.fxHitstop = origStop;
      return { rows, lagRows, wallRows, blockedAt450, allowedAt520, groundY: GROUND_Y };
    });
    await page.close();
    assert.deepEqual(errors, []);
    for (const r of out.rows) {
      assert.equal(r.launched, true, '應成功出手 ' + gender + JSON.stringify(r));
      assert.equal(r.bottom, out.groundY, '怪物腳底應貼地 ' + gender + JSON.stringify(r));
      assert.equal(r.hit, true, '貼身必中 ' + gender + JSON.stringify(r));
    }
    for (const r of out.lagRows) {
      assert.equal(r.launched, true, '單幀掉幀應成功出手 ' + gender + JSON.stringify(r));
      assert.equal(r.hit, true, '80 ms 掉幀貼身必中 ' + gender + JSON.stringify(r));
    }
    for (const w of out.wallRows) {
      assert.equal(w.launched, true, '柵欄前應成功出手 ' + gender + JSON.stringify(w));
      assert.equal(w.hitBehind, false, '杖尖跨柵欄不傷牆後 ' + gender + JSON.stringify(w));
    }
    assert.equal(out.blockedAt450, true, '變身攻擊 450 ms 內仍冷卻');
    assert.equal(out.allowedAt520, true, '變身攻擊滿 520 ms 可出手');
  }
});

test('法球在晶石高度水平直飛；只有低位打到時劈紫金電弧、不越牆，空揮與高位命中沒有電弧（男女、左右、三段）', { timeout: 180000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const gender of ['男版', '女版']) {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') return route.abort();
      const file = path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
      route.fulfill({ path: file });
    });
    await page.goto('http://localhost');
    await page.evaluate(async g => { await showSelect(); S.tutorialDone = true; S.calmMode = true; pickJob('appraiser'); pickGender(g); startGame(); }, gender);
    await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down);
    const out = await page.evaluate(() => {
      const s = battleScene, b = s.hero.body, [skeleton, flyer] = s.mobs.getChildren();
      s.fxHitstop = () => {}; s.fxShake = () => {};
      phaserGame.loop.sleep();
      let now = s.time.now;
      const step = (ms = 16) => phaserGame.step(now += ms, ms);
      const shapes = [], arcs = [];
      const draw = s.fxAttack, arc = s.orbArc;
      s.fxAttack = function (hit, shape) { shapes.push(shape); return draw.call(this, hit, shape); };
      s.orbArc = function (...args) {
        const g = arc.apply(this, args);
        arcs.push({ g, points: g.points, glowCenter: g.glowCenter, strokePad: g.strokePad, stopX: args[0].stopX });
        return g;
      };
      const park = () => {
        s.mobs.getChildren().forEach(m => {
          m.body.moves = false; m.setPosition(-900, 300).setData({ hp: 1000, dead: false, lockUntil: Infinity });
          m.body.enable = true; m.body.updateFromGameObject();
        });
        s.candles.forEach(c => c.setData('on', false));
        s.candles = [];
      };
      /* 以碰撞框的中心 x 與底邊放怪 */
      const place = (m, x, bottom) => {
        m.body.updateFromGameObject();
        m.setPosition(m.x + x - m.body.center.x, m.y + bottom - m.body.bottom);
        m.body.updateFromGameObject();
      };
      const shoot = (face, stage, x, setup) => {
        park(); s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity;
        s.invulnUntil = Infinity; s.hurtUntil = s.lockUntil = s.atkPoseUntil = 0;
        s.hero.setPosition(x, GROUND_Y).setVelocity(0, 0); b.updateFromGameObject();
        s.face = face; shapes.length = arcs.length = 0;
        setup?.(b.center.x);
        s.startComboStage(stage);
        const hit = s.attacks[0];
        while (s.time.now <= hit.hitEnd + 20) step();
        return { hit, ys: shapes.map(shape => shape.y), arcs: arcs.map(a => ({ points: a.points, glowCenter: a.glowCenter, strokePad: a.strokePad, stopX: a.stopX, graphic: a.g })) };
      };
      const summary = r => ({
        frames: r.ys.length, spread: Math.max(...r.ys) - Math.min(...r.ys),
        lift: r.hit.originY - r.ys[0], tipLift: r.hit.tipLift,
        arcs: r.arcs.length, arcBottom: r.arcs.map(a => a.points.at(-1).y), arcTop: r.arcs.map(a => a.points[0].y),
      });
      const rows = [];
      for (const face of [1, -1]) for (const stage of [0, 1, 2]) {
        const row = { face, stage, ground: [] };
        row.whiff = summary(shoot(face, stage, 700));
        for (const dist of [20, 90, 180, 260]) {
          const r = shoot(face, stage, 700, x => place(skeleton, x + face * dist, GROUND_Y));
          row.ground.push({ dist, hp: skeleton.getData('hp'), top: skeleton.body.top, ...summary(r) });
          /* 燭台判定框只有約 14 px 寬，貼身 40 px 內 v45 起就打不到（在杖尖後方）。命中後會銷毀，每次放新的。 */
          const near = Math.max(40, dist);
          let candle;
          const c = shoot(face, stage, 700, x => {
            candle = s.add.sprite(x + face * near, GROUND_Y - 30, 'candle', 0);
            s.hdFit(candle, 62);
            s.candles = [candle.setData('on', true)];
          });
          row.ground.push({ dist: near, candle: !!candle.getData('on'), ...summary(c) }); /* 命中後銷毀，資料會是 undefined */
        }
        /* 飛行怪浮在晶石高度：主球直接打中，沒有電弧 */
        const high = shoot(face, stage, 700, x => place(flyer, x + face * 180, b.center.y - row.whiff.lift + flyer.body.height / 2));
        row.high = { hp: flyer.getData('hp'), ...summary(high) };
        rows.push(row);
      }
      /* 緊貼柵欄近側的地面怪：打得到，電弧不越過牆面 */
      const walls = [];
      for (const face of [1, -1]) for (const stage of [0, 1, 2]) {
        const fence = s.fenceZone.body, wall = face > 0 ? fence.left : fence.right;
        const r = shoot(face, stage, wall - face * 90, () => place(skeleton, wall - face * 6, GROUND_Y));
        walls.push({ face, stage, wall, hp: skeleton.getData('hp'), stops: r.arcs.map(a => a.stopX),
          past: r.arcs.flatMap(a => [
            ...a.points.map(p => (p.x + face * (a.strokePad || 0) - wall) * face),
            ...(a.glowCenter ? [(a.glowCenter.x + face * a.glowCenter.r - wall) * face] : []),
          ]) });
      }
      /* 同幀到牆：直接驅動 updateAttacks，確認整幀單段必漏、clip 切分必中 */
      const wallClip = (() => {
        const fence = s.fenceZone.body, wall = fence.left, face = 1;
        park(); s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity;
        s.invulnUntil = Infinity; s.hurtUntil = s.lockUntil = s.atkPoseUntil = 0;
        s.hero.setPosition(wall - 160, GROUND_Y).setVelocity(0, 0); b.updateFromGameObject();
        s.face = face;
        s.startComboStage(0);
        const h2 = s.attacks[0];
        s.setAttackBarrier(h2);
        const tip = s.motionTip(h2.motion, s.motionFrameAt(h2.motion, h2.hitStart - h2.startedAt), h2.originX, b.bottom, face, 0, 'tip', 0);
        h2.baseStart = h2.profile.start; h2.baseLift = h2.profile.lift;
        h2.profile = { ...h2.profile, start: (tip.x - h2.originX) * face };
        h2.tipLift = h2.originY - tip.y;
        h2.launched = true; h2.closeChecked = true;
        s.setAttackBarrier(h2);
        const c2 = h2.hitStart + (h2.hitEnd - h2.hitStart) * (((wall - h2.originX) - h2.profile.rx - h2.profile.start) / (h2.range - h2.profile.rx - h2.profile.start));
        const t0 = c2 - 10, t1 = t0 + 21;
        const orbY = h2.originY - h2.tipLift;
        const s0 = weaponAttackShape(h2, t0), sc = weaponAttackShape(h2, c2), s1 = weaponAttackShape(h2, t1);
        /* 移動目標貼著牆內（left = wall - 2）垂直上升：t0 在法球左側、t1 升出圓弧，
           整幀等速插值在 c2 時尚未到牆而漏判，clip 切分會在 c2 準時掃中。 */
        const pastB = { left: wall - 2, right: wall + 10, top: orbY - 10, bottom: orbY + 2 };
        const curB = { left: wall - 2, right: wall + 10, top: orbY - 32, bottom: orbY - 20 };
        const fc = (c2 - t0) / 21;
        const naiveHit = weaponAttackTouches(s0, s1, curB, pastB, 0, 1);
        const splitHit = weaponAttackTouches(s0, sc, curB, pastB, 0, fc) || weaponAttackTouches(sc, s1, curB, pastB, fc, 1);
        s.time.now = t1;
        place(flyer, wall + 4, orbY - 26 + flyer.body.height / 2);
        flyer.setData('hp', 1000);
        s.attackSample = {
          time: t0,
          hero: { x: h2.originX, y: h2.originY, foot: b.bottom, tilt: 0 },
          bodies: new Map([[flyer, { ...pastB }]]),
        };
        const hitBox = { ...curB };
        const oldCenter = flyer.body.left, oldR = flyer.body.right, oldT = flyer.body.top, oldB = flyer.body.bottom;
        const restoreBox = () => { Object.defineProperties(flyer.body, {
          left: { value: oldCenter, configurable: true }, right: { value: oldR, configurable: true },
          top: { value: oldT, configurable: true }, bottom: { value: oldB, configurable: true },
        }); };
        Object.defineProperties(flyer.body, {
          left: { get: () => hitBox.left, configurable: true }, right: { get: () => hitBox.right, configurable: true },
          top: { get: () => hitBox.top, configurable: true }, bottom: { get: () => hitBox.bottom, configurable: true },
        });
        s.updateAttacks(t1);
        restoreBox();
        return { naiveHit, splitHit, actualHit: flyer.getData('hp') < 1000, hit: !naiveHit && splitHit && flyer.getData('hp') < 1000 };
      })();
      /* 電弧約 100 ms 後銷毀 */
      const last = shoot(1, 0, 700, x => place(skeleton, x + 90, GROUND_Y));
      for (let i = 0; i < 10; i++) step();
      const gone = last.arcs.length === 1 && !last.arcs[0].graphic.scene;
      s.fxAttack = draw; s.orbArc = arc; phaserGame.loop.wake();
      return { rows, walls, wallClip, gone };
    });
    await page.close();
    assert.deepEqual(errors, []);
    for (const row of out.rows) {
      const where = gender + ' face=' + row.face + ' stage=' + row.stage;
      assert.ok(row.whiff.frames > 5 && row.whiff.spread < .001, '空揮全程水平 ' + where + JSON.stringify(row.whiff));
      assert.ok(Math.abs(row.whiff.lift - row.whiff.tipLift) < .001 && row.whiff.lift > 40, '主球在晶石高度 ' + where);
      assert.equal(row.whiff.arcs, 0, '空揮沒有電弧 ' + where);
      for (const g of row.ground) {
        const label = where + ' ' + JSON.stringify(g);
        assert.ok(g.frames > 0 && g.spread < .001, '命中時主球也水平 ' + label);
        if ('candle' in g) assert.equal(g.candle, false, '燭台命中 ' + label);
        else assert.ok(g.hp < 1000, '地面怪命中 ' + label);
        assert.equal(g.arcs, 1, '只有低位打到時劈一道電弧 ' + label);
        assert.ok(g.arcBottom[0] > g.arcTop[0], '電弧往下劈 ' + label);
      }
      assert.ok(row.high.hp < 1000, '高位飛行怪命中 ' + where);
      assert.equal(row.high.arcs, 0, '主球打中沒有電弧 ' + where);
    }
    for (const w of out.walls) {
      const label = gender + JSON.stringify(w);
      assert.ok(w.hp < 1000 && w.stops.length === 1 && w.stops[0] === w.wall, '柵欄前仍打得到 ' + label);
      assert.ok(w.past.every(d => d <= .001), '電弧（含筆畫寬與末端光圈）不越過牆面 ' + label);
    }
    assert.ok(out.wallClip.hit, '同幀到牆切分掃掠不可漏判移動目標 ' + gender + JSON.stringify(out.wallClip));
    assert.ok(out.gone, '電弧淡出後銷毀 ' + gender);
  }
});

test('orbArc 在 Phaser Canvas 實際渲染像素下絕不越過 stopX（左右、貼牆極窄、減少動態）', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ path: file });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => typeof BattleScene === 'function' && typeof Phaser === 'object');
  const results = await page.evaluate(async () => {
    const wrap = document.createElement('div');
    document.body.appendChild(wrap);
    let scene;
    const game = new Phaser.Game({
      type: Phaser.CANVAS, width: 260, height: 220, transparent: true, parent: wrap, audio: { noAudio: true },
      scene: { create() { scene = this; } }
    });
    await new Promise(r => { const tick = () => scene ? r() : setTimeout(tick, 10); tick(); });
    game.loop.sleep();
    scene.orbArc = BattleScene.prototype.orbArc;
    let now = 1000;
    const check = (name, face, stopX, left, right, reduced, scrollX = 0) => {
      const ctx = game.canvas.getContext('2d');
      let worstPxPast = -Infinity, litCount = 0;
      for (let trial = 0; trial < 20; trial++) {
        scene.children.removeAll(true);
        scene.tweens.killAll();
        scene.cameras.main.setScroll(scrollX, 0);
        scene.fxReduced = reduced;
        const hit = { stopX, originY: 160, tipLift: 110 };
        const from = { x: stopX - face * 20, y: 120, rx: 22, ry: 22, face };
        const to = { x: stopX - face * 10, y: 120, rx: 22, ry: 22, face };
        const g = scene.orbArc(hit, [from, to], { left, right, top: 100, bottom: 170 });
        game.step(now += 16, 16);
        const img = ctx.getImageData(0, 0, 260, 220).data;
        for (let y = 0; y < 220; y++) {
          for (let x = 0; x < 260; x++) {
            if (img[(y * 260 + x) * 4 + 3] > 0) {
              litCount++;
              const worldX = x + 0.5 + scrollX;
              const past = face > 0 ? (worldX - stopX) : (stopX - worldX);
              if (past > worstPxPast) worstPxPast = past;
            }
          }
        }
        g.destroy();
      }
      return { name, scrollX, litCount, worstPxPast };
    };
    const out = [
      check('right-normal', 1, 130, 115, 145, false, 0),
      check('left-normal', -1, 130, 115, 145, false, 0),
      check('right-scroll-0.51', 1, 130, 115, 145, false, 0.51),
      check('left-scroll-0.49', -1, 130, 115, 145, false, 0.49),
      check('right-narrow', 1, 130, 128, 132, false, 0.51),
      check('left-narrow', -1, 130, 128, 132, false, 0.49),
      check('right-reduced', 1, 130, 115, 145, true, 0.51),
      check('left-reduced', -1, 130, 115, 145, true, 0.49),
    ];
    game.destroy(true);
    return out;
  });
  await page.close();
  for (const r of results) {
    assert.ok(r.litCount > 0, '應有實際渲染像素 ' + JSON.stringify(r));
    assert.ok(r.worstPxPast <= 0, 'Canvas 像素中心絕不可越過 stopX ' + JSON.stringify(r));
  }
});
