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
      ['appraiser', 330, ['orb', 'orb2', 'orb3']],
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
              const { rx, ry, lift, start } = hit.profile;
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
              const launch = { hp: targets.map(lastHp), frame: frames[first], flipped: s.heroVisual.flipX };
              at(hit.hitEnd - 1);
              const beforeContact = targets.map(lastHp);
              at(hit.hitEnd);
              const contact = targets.map(lastHp);
              const once = [...hit.hitSet].filter(target => targets.includes(target)).length;
              const final = frames.at(-1);
              at(hit.hitEnd + 1);
              shots.push({ face, start, contactBodies, windup, launch, beforeContact, contact, once, final,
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
              const from = weaponAttackShape(h, h.hitStart);
              const to = weaponAttackShape(h, h.hitEnd);
              for (const mob of natural) {
                for (let phase = 0; phase < 24; phase++) {
                  const top = mob.top + (mob.fly ? 36 * .42 * Math.cos(phase * Math.PI / 12) : 0);
                  const bounds = { left: h.originX + 67, right: h.originX + 113, top, bottom: top + mob.height };
                  if (!weaponAttackTouches(from, to, bounds, bounds, 0, 1))
                    throw Error([job, h.stage, mob.name, phase, top, from.y].join(' '));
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
              s.hero.setPosition(heroX + 64, heroY - 45);
              s.syncHeroBody();
              at(cast.hitStart + 20);
              const travelling = frames.at(-1);
              s.hurtHero(1, s.hero.x + 10);
              movingCast = { launched, travelling, cancelled: !cast.fx.active && s.attacks.length === 0 };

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
          assert.equal(shot.launch.frame.x, 800 + shot.face * shot.start);
          assert.equal(shot.final.x + shot.face * shot.final.rx, 800 + shot.face * reach);
          assert.equal(shot.final.y, shot.launch.frame.y);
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
          assert.equal(result.movingCast.launched.x, 800 + 32 + result.shots[0].start);
          assert.equal(result.movingCast.launched.y, result.shots[0].launch.frame.y - 21);
          assert.equal(result.movingCast.travelling.y, result.movingCast.launched.y);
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

test('男女近戰三段刀弧跟隨角色，同步判定外緣、貼身、遮擋與掉幀', { timeout: 300000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const [job, ranges] of [['builder', [165,185,215]], ['mechanic', [172,186,214]]]) {
    for (const gender of ['男版', '女版']) {
      await t.test(job + ' ' + gender, async () => {
        const page = await browser.newPage({ serviceWorkers: 'block' });
        await page.route('**/*', route => {
          const url = new URL(route.request().url());
          if (url.origin !== 'http://localhost') return route.abort();
          return route.fulfill({ path: path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname) });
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
          const s = battleScene, b = s.hero.body, game = phaserGame;
          const [edge, beyond, near, behind, high] = s.mobs.getChildren();
          const enemies = [edge, beyond, near, behind, high];
          game.loop.sleep();
          s.fxHitstop = () => {};
          s.fxShake = () => {};
          s.invulnUntil = Infinity;
          let now = s.time.now, drawn;
          const step = (dt = 1000/30) => game.step(now += dt, dt);
          const move = (x,y) => {
            s.hero.setPosition(x,y).setVelocity(0,0);
            s.syncHeroBody();
            b.moves = false;
          };
          const place = (m,x,y,face) => {
            m.body.updateFromGameObject();
            m.setPosition(m.x + x - (face > 0 ? m.body.left : m.body.right), m.y + y - m.body.top);
            m.body.updateFromGameObject();
            m.body.enable = true;
            m.body.moves = false;
            m.setData({hp:1000,lockUntil:Infinity});
          };
          const begin = (stage,face,x) => {
            s.clearAttacks();
            move(x,GROUND_Y);
            s.face = face;
            s.startComboStage(stage);
            return s.attacks.at(-1);
          };
          const drawSlash = s.drawSlash;
          s.drawSlash = function(hit, anchor, ...args) {
            const g = hit.fx ??= this.add.graphics().setDepth(12);
            const fill = g.fillPoints, points = [];
            g.fillPoints = function(path, ...rest) { points.push(...path); return fill.call(this,path,...rest); };
            drawSlash.call(this,hit,anchor,...args);
            g.fillPoints = fill;
            drawn = { ...anchor, extent: Math.max(...points.map(p => p.x * hit.face)),
              radius: Math.max(...points.map(p=>Math.hypot(p.x,p.y/SLASH_FLATTEN))) };
          };
          const scenarios = [];
          for (const face of [1,-1]) {
            for (const [stage,range] of ranges.entries()) {
              const x = face > 0 ? 600 : 780;
              const hit = begin(stage,face,x);
              const render=slashSamples(hit,0,1,SLASH_RENDER_STEPS);
              let renderError=0;
              for(let i=1;i<render.length;i++){
                const [a,c]=[slashPoint(hit,render[i-1]),slashPoint(hit,render[i])];
                const mid=slashPoint(hit,(render[i-1]+render[i])/2);
                renderError=Math.max(renderError,Math.hypot(mid.x-(a.x+c.x)/2,mid.y-(a.y+c.y)/2));
              }
              const y = b.bottom - SLASH_CENTER;
              place(edge,x+face*range,y-16,face);
              place(beyond,x+face*(range+.5),y-16,face);
              place(near,x+face*8,b.bottom-SLASH_CENTER-22,face);
              place(behind,x-face*58,b.bottom-SLASH_CENTER-22,-face);
              place(high,x+face*85,y-range*SLASH_FLATTEN-high.body.height-1,face);
              step(hit.hitStart-1-now);
              const clean = !hit.fx && enemies.every(m=>m.getData('hp')===1000);
              s.face = -face;
              step(1000/30);
              step(1000/30);
              const peak = drawn.extent, radius=drawn.radius;
              const direction = s.heroVisual.flipX;
              const damage = enemies.map(m=>hit.hitSet.has(m));
              const hps = enemies.map(m=>m.getData('hp'));
              move(x+face*42,GROUND_Y-25);
              step();
              const anchored = drawn.x === b.center.x && drawn.y === b.bottom-SLASH_CENTER && s.heroVisual.flipX===direction;
              step(hit.hitEnd-now+1);
              const expired = !hit.fx.active;
              const once = hps.every((hp,i)=> !damage[i] || hp===enemies[i].getData('hp'));
              scenarios.push({clean,peak,radius,renderError,direction,damage,anchored,expired,once,range,face});
              const skip = begin(stage,face,x);
              place(edge,x+face*range,y-16,face);
              step(skip.hitStart-1-now);
              step(250);
              scenarios.push({dropped:skip.hitSet.has(edge),shown:skip.fx.active && skip.fx.commandBuffer.length>0});
              step();
              scenarios.at(-1).disposed = !skip.fx.active;
            }
          }
          const cut = begin(1,1,3880);
          const wall = s.fenceZone.body.left;
          place(edge,wall-3,GROUND_Y-90,1);
          place(beyond,wall+.5,GROUND_Y-90,1);
          step(cut.hitStart-now+60);
          const barrier = [drawn.x+drawn.extent,wall,cut.hitSet.has(edge),cut.hitSet.has(beyond)];
          return {scenarios,barrier};
        }, ranges);
        await page.close();
        for (const trial of result.scenarios) {
          if ('dropped' in trial) assert.deepEqual(trial, {dropped:true,shown:true,disposed:true});
          else {
            assert.equal(trial.peak,trial.range,JSON.stringify(trial));
            assert.ok(Math.abs(trial.radius-trial.range)<.001 && trial.renderError<2,JSON.stringify(trial));
            assert.equal(trial.direction,trial.face < 0);
            assert.deepEqual(trial.damage,[true,false,true,false,false],JSON.stringify(trial));
            assert.ok(trial.clean && trial.anchored && trial.expired && trial.once,JSON.stringify(trial));
          }
        }
        assert.deepEqual(result.barrier,[result.barrier[1],result.barrier[1],true,false]);
      });
    }
  }
});
