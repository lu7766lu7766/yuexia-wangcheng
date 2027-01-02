/* v82 工作包三：四尺寸面板掃描、精簡 HUD、變身鍵隱藏與探索淡化、設定頁防遮擋、電腦按鍵列淡出 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const ROOT = path.join(__dirname, '..');
console.log('受測目錄：', ROOT);

async function open(t, { w = 844, h = 390, touch = true, live = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'docs.google.com') return route.fulfill({ contentType: 'text/csv', body: '' });
    if (url.origin !== 'http://localhost') return route.abort();
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const full = path.join(ROOT, file);
    if (live && file === 'js/core/game.js') {
      return route.fulfill({
        contentType: 'text/javascript; charset=utf-8',
        body: fs.readFileSync(full, 'utf8').replace('TRIAL={on:true}', 'TRIAL={on:false}').replace('trial:true}', 'trial:false}')
      });
    }
    return fs.existsSync(full) ? route.fulfill({ path: full }) : route.fulfill({ status: 404, body: '' });
  });
  await page.goto('http://localhost/');
  await page.waitForFunction(() => typeof preloadState !== 'undefined' && preloadState.done, null, { timeout: 30000 });
  return page;
}

async function enterHall(page, { tutorialDone = true } = {}) {
  await page.evaluate(async done => {
    await showSelect(); pickJob('builder'); pickGender('女版');
    S.tutorialDone = done; FOES.off = true;
    startGame();
  }, tutorialDone);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body?.blocked.down && battleScene.kbReady, null, { timeout: 30000 });
}

test('v82 左上 HUD 手機高度 ≤60px、移走長廊與班級字樣、進場房名淡入與字體分層變數', { timeout: 90000 }, async t => {
  const page = await open(t, { w: 844, h: 390, touch: true });
  await enterHall(page);
  const info = await page.evaluate(() => {
    const hud = document.getElementById('domHud');
    const r = hud.getBoundingClientRect();
    const rootStyle = getComputedStyle(document.documentElement);
    const banner = document.getElementById('roomBanner');
    return {
      h: Math.round(r.height),
      w: Math.round(r.width),
      vis: getComputedStyle(hud).visibility,
      text: hud.textContent,
      hasIcon: !!document.getElementById('hudJobIcon')?.getAttribute('src'),
      hasBadge: !!document.getElementById('hudLvBadge')?.textContent.match(/Lv\s*\d+/),
      expH: Math.round(document.getElementById('hudLvBar').getBoundingClientRect().height),
      fontTitle: rootStyle.getPropertyValue('--font-title').trim(),
      fontBody: rootStyle.getPropertyValue('--font-body').trim(),
      bannerText: banner.textContent,
      menuMetaHidden: !document.getElementById('menuMeta'),
      mapMetaHidden: !document.getElementById('mapMeta'),
      persistentHidden: getComputedStyle(document.getElementById('persistentHud')).display === 'none',
    };
  });
  assert.ok(info.h <= 60, `手機 HUD 高度應 ≤60px，實測 ${info.h}px`);
  assert.equal(info.vis, 'visible');
  assert.ok(info.hasIcon && info.hasBadge && info.expH <= 8, JSON.stringify(info));
  assert.doesNotMatch(info.text, /信使長廊|線索|112班|0\/5房/);
  assert.ok(info.fontTitle.length > 0 && info.fontBody.length > 0);
  assert.equal(info.bannerText, '主幹・底層大廳'); /* v84 進場的房間從信使長廊改成主幹底層大廳 */
  assert.equal(info.persistentHidden, true);

  // 選單頂與地圖頂顯示職業／性別／班級／房數／線索
  await page.evaluate(() => openMenu());
  await page.waitForTimeout(260);
  assert.match(await page.locator('#menuMeta').textContent(), /攻城師（女版）・112班・0\/5房・線索 0/);
  await page.evaluate(() => { closeMenu(); showMap(); });
  await page.waitForTimeout(260);
  assert.match(await page.locator('#mapMeta').textContent(), /攻城師（女版）・112班・0\/5房・線索 0/);
});

test('v82 未取得的變身鍵隱藏（TRIAL 關）；找線索階段職技/魔法/變身 40% 透明，開戰恢復，編輯模式不受影響', { timeout: 90000 }, async t => {
  const page = await open(t, { w: 844, h: 390, touch: true, live: true });
  await enterHall(page);
  const locked = await page.locator('.skill-transform').evaluateAll(keys => keys.map(key => [getComputedStyle(key).display, key.offsetWidth]));
  assert.deepEqual(locked, Array.from({ length: 3 }, () => ['none', 0]));

  // 解鎖全部變身並進入探索關卡
  await page.evaluate(() => {
    for (const key of ['wolf', 'mist', 'bat']) grantAbility(key, 'test');
    updateSkillUI();
    ZONES.on = false; /* v83：這裡測的是守衛房的共用機制，城門解謎版的開關關掉再測（廣場新流程在 zones-c-v83） */
    startQuest('pro-01');
  });
  await page.waitForFunction(() => battleScene?.mode === 'quest' && battleScene.quest?.phase === 'explore' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.waitForTimeout(200);
  await page.waitForFunction(() => Math.abs(parseFloat(getComputedStyle(document.querySelector('#tDash')).opacity) - 0.4) < 0.02, null, { timeout: 5000 }); /* 淡化有過場，等它到位 */
  const exploreOps = await page.evaluate(() => {
    const pick = sel => parseFloat(getComputedStyle(document.querySelector(sel)).opacity);
    return { dash: pick('#tDash'), magic: pick('#tMagic'), wolf: pick('.t-wolf'), atk: pick('#tAtk'), cls: document.getElementById('scr-game').classList.contains('quest-explore') };
  });
  assert.equal(exploreOps.cls, true);
  for (const k of ['dash', 'magic', 'wolf']) assert.ok(Math.abs(exploreOps[k] - 0.4) < 0.02, `${k} 應為 0.4，實測 ${exploreOps[k]}`);
  assert.ok(exploreOps.atk > 0.45, '普攻鍵保持正常透明度');

  // 進入編輯位置模式：不受探索淡化影響
  await page.evaluate(() => LayoutEditor.start());
  await page.waitForFunction(() => parseFloat(getComputedStyle(document.querySelector('#tDash')).opacity) > 0.7, null, { timeout: 5000 }); /* 過場是瀏覽器的時間，快轉快不了它，要等條件 */
  const editOps = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#tDash')).opacity));
  assert.ok(editOps > 0.7, `編輯模式應不受淡化影響，實測 ${editOps}`);
  await page.evaluate(() => LayoutEditor.finish());

  // 切到開戰：立即恢復
  await page.evaluate(() => { battleScene.quest.phase = 'fight'; battleScene.updatePersistentHud(); });
  await page.waitForFunction(() => ['#tDash', '#tMagic', '.t-wolf'].every(q => parseFloat(getComputedStyle(document.querySelector(q)).opacity) >= 0.49), null, { timeout: 5000 });
  const fightOps = await page.evaluate(() => {
    const pick = sel => parseFloat(getComputedStyle(document.querySelector(sel)).opacity);
    return { dash: pick('#tDash'), magic: pick('#tMagic'), wolf: pick('.t-wolf'), hudVis: getComputedStyle(document.getElementById('domHud')).visibility };
  });
  assert.ok(fightOps.dash >= 0.49 && fightOps.magic >= 0.49 && fightOps.wolf >= 0.49, JSON.stringify(fightOps));
  assert.equal(fightOps.hudVis, 'visible');
});

test('v82 設定頁底部不被「完成」蓋住、滑桿已客製古銅金樣式', { timeout: 60000 }, async t => {
  const page = await open(t, { w: 667, h: 375, touch: true });
  await enterHall(page);
  await page.evaluate(() => {
    openSettings();
    document.getElementById('setTouch').open = true;
    const body = document.querySelector('#settingsPanel .set-body');
    body.scrollTop = body.scrollHeight;
  });
  await page.waitForTimeout(150);
  const r = await page.evaluate(() => {
    const body = document.querySelector('#settingsPanel .set-body').getBoundingClientRect();
    const foot = document.querySelector('#settingsPanel .set-foot').getBoundingClientRect();
    const touchLast = document.getElementById('setAlpha').getBoundingClientRect();
    const slider = document.getElementById('vol-music');
    return {
      bodyBottom: body.bottom,
      footTop: foot.top,
      touchBottom: touchLast.bottom,
      appearance: getComputedStyle(slider).webkitAppearance || getComputedStyle(slider).appearance,
    };
  });
  assert.ok(r.bodyBottom <= r.footTop + 1, `捲動區不應侵入完成列：${JSON.stringify(r)}`);
  assert.ok(r.touchBottom <= r.footTop + 1, `最後一項滑桿不應被完成按鈕蓋住：${JSON.stringify(r)}`);
  assert.equal(r.appearance, 'none', '滑桿應取消原生外觀');
});

test('v82 四種尺寸主要面板掃描：字級、按鈕高度與關鍵重疊檢查', { timeout: 180000 }, async t => {
  const viewports = [
    { w: 667, h: 375, touch: true },
    { w: 844, h: 390, touch: true },
    { w: 915, h: 412, touch: true },
    { w: 1280, h: 720, touch: false },
  ];
  for (const vp of viewports) {
    const page = await open(t, vp);
    const tag = `${vp.w}×${vp.h}`;
    const issues = [];

    const checkVisibleButtons = async (label, sel, minH = 44) => {
      if (!vp.touch) return;
      const bad = await page.evaluate(({ sel, minH }) => {
        const out = [];
        for (const el of document.querySelectorAll(sel)) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.height < minH - 0.5) out.push(`${(el.textContent || el.id).trim().slice(0, 12)}=${Math.round(r.height)}px`);
        }
        return out;
      }, { sel, minH });
      if (bad.length) issues.push(`[${label}] 按鈕 <${minH}px: ${bad.join(', ')}`);
    };

    const checkMinFont = async (label, sel, minPx) => {
      const bad = await page.evaluate(({ sel, minPx }) => {
        const out = [];
        for (const el of document.querySelectorAll(sel)) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (!el.textContent.trim()) continue;
          const fs = parseFloat(getComputedStyle(el).fontSize);
          if (fs < minPx - 0.1) out.push(`${el.tagName}.${el.className}=${fs}px`);
        }
        return out.slice(0, 5);
      }, { sel, minPx });
      if (bad.length) issues.push(`[${label}] 字級 <${minPx}px: ${bad.join(', ')}`);
    };

    // 1. 標題
    await checkVisibleButtons('標題', '#scr-title .title-main button', 44);
    // 2. 選角
    await page.evaluate(() => showSelect());
    await page.waitForTimeout(100);
    await checkVisibleButtons('選角', '#scr-select .select-actions button', 44);
    // 3. 進長廊＋選單＋設定＋存檔＋地圖＋裝備
    await enterHall(page, { tutorialDone: false });
    await page.waitForTimeout(150);
    const skipOverlap = await page.evaluate(() => {
      const tip = document.getElementById('tutorialMsg')?.getBoundingClientRect();
      const skip = document.getElementById('skipPractice')?.getBoundingClientRect();
      if (!tip || !skip || !tip.width || !skip.width) return false;
      return tip.left < skip.right - 1 && skip.left < tip.right - 1 && tip.top < skip.bottom - 1 && skip.top < tip.bottom - 1;
    });
    assert.equal(skipOverlap, false, `${tag} 略過練習不應壓到提示文字`);

    await page.evaluate(() => openMenu());
    await checkVisibleButtons('選單', '#pausePanel button', 44);
    await page.evaluate(() => menuPage('sys'));
    await checkVisibleButtons('選單・系統', '#pausePanel button', 44);
    await page.evaluate(() => { closeMenu(); openSettings(); });
    await checkVisibleButtons('設定', '#settingsPanel .set-foot button', 44);
    await page.evaluate(() => { closeSettings(); openSlots('save'); });
    await checkVisibleButtons('存檔', '#slotPanel #slotClose', 44);
    await page.evaluate(() => { closeSlots(); showMap(); });
    await checkMinFont('地圖', '#view-map .room .small', 14);
    await page.evaluate(() => { openTools('equip'); });
    await checkVisibleButtons('裝備', '#equip .gear-detail button', 40);
    await page.evaluate(() => { closeTools(); });

    // 4. 歇腳間與換職業面板
    await page.evaluate(() => { const tr = Teacher.trial; Teacher.trial = () => true; openJobPanel(); Teacher.trial = tr; }); /* 這裡只量面板版面 */
    assert.equal(await page.locator('#jobPanel').isVisible(), true);
    await page.waitForTimeout(100);
    await checkVisibleButtons('換職業', '#jobPanel .job-foot button', 44);
    await page.evaluate(() => closeJobPanel());

    // 5. Boss 介面（破盾與作答）
    await page.evaluate(() => { S.lit = ROOMS.map(r => r.id); S.boss = 100; S.bossStages = []; S.told = [...(S.told || []), 'boss:intro']; save(); startBossBattle(); }); /* 開戰前那句聽過了：這裡量戰鬥版面 */
    await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.bossFight, null, { timeout: 30000 });
    await page.waitForTimeout(150);
    assert.equal(await page.locator('#bossTop').isVisible(), true, `${tag} bossTop 應顯示`);
    await page.evaluate(() => battleScene.bossFight.enterAnswer());
    await page.waitForTimeout(150);
    await checkVisibleButtons('Boss答題', '#bossUi button', 44);
    await checkMinFont('Boss答題', '#bossUi #bfText, #bossUi .bq-card, #bossUi .bq-opt', 15);
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('domHud')).visibility), 'visible', `${tag} Boss 作答時左上血條仍可見`);
    await page.evaluate(() => quitBossArena());

    assert.deepEqual(issues, [], `${tag} 掃描發現問題：\n` + issues.join('\n'));
  }
});

test('v82 電腦按鍵列：練習完成 3 秒淡出、首獲變身與首進 Boss 短暫再現、文字跟自訂鍵位', { timeout: 90000 }, async t => {
  const page = await open(t, { w: 1280, h: 720, touch: false });
  await enterHall(page, { tutorialDone: false });
  assert.equal(await page.evaluate(() => document.querySelector('.hotkey-row').classList.contains('is-faded')), false);
  // 自訂攻擊鍵為 G，按鍵列跟著改
  await page.evaluate(() => { KeyInput.set('attack', 0, 'KeyG'); renderKeyHints(); });
  const keys = page.locator('.hotkey-row');
  assert.match(await keys.textContent(), /G攻擊/);
  assert.equal(await keys.locator('[data-hk]').count(), 0);
  assert.doesNotMatch(await keys.textContent(), /在城裡找得到/);

  // 完成練習 → 約 3 秒淡出
  await page.evaluate(() => battleScene.finishPractice(true));
  await page.waitForTimeout(3400);
  assert.equal(await page.evaluate(() => document.querySelector('.hotkey-row').classList.contains('is-faded')), true, '練習完成約 3 秒後按鍵列應淡出');

  // 首次取得變身 → 短暫再現並標亮
  await page.evaluate(() => { grantAbility('wolf', 'test'); });
  await page.waitForTimeout(120);
  const fl = await page.evaluate(() => {
    const row = document.querySelector('.hotkey-row');
    return { faded: row.classList.contains('is-faded'), flash: row.classList.contains('is-flash'), tag: row.dataset.flash };
  });
  assert.equal(fl.faded, false);
  assert.equal(fl.flash, true);
  assert.equal(fl.tag, 'wolf');
  assert.equal(await keys.locator('[data-hk]').count(), 1);
  assert.equal(await keys.locator('[data-hk="wolf"]').textContent(), '1狼衝');
  await page.evaluate(() => returnAbility('wolf'));
  assert.equal(await keys.locator('[data-hk]').count(), 0);
  assert.equal(await keys.evaluate(row => row.classList.contains('is-flash')), false);

  // 首次進 Boss 戰 → 短暫再現
  await page.evaluate(() => {
    S.lit = ROOMS.map(r => r.id); S.boss = 100; S.bossStages = []; save();
    document.querySelector('.hotkey-row').classList.add('is-faded');
    startBossBattle();
  });
  await page.waitForFunction(() => battleScene?.mode === 'boss', null, { timeout: 30000 });
  assert.equal(await page.evaluate(() => document.querySelector('.hotkey-row').classList.contains('is-faded')), false);
});

test('v82 B1/B2 手機三尺寸：地圖卡片不溢出不撞標題；五關全頁與 Boss 三階段字級 ≥15px、按鈕 ≥44px、不捲動不截字', { timeout: 180000 }, async t => {
  for (const [w, h] of [[667, 375], [740, 360], [844, 390]]) {
    const tag = `${w}×${h}`;
    const page = await open(t, { w, h, touch: true });
    await enterHall(page, { tutorialDone: true });
    await page.evaluate(() => showMap());
    await page.waitForTimeout(100);
    const mapBad = await page.evaluate(() => {
      const bad = [];
      const proof = document.getElementById('proofOpen')?.getBoundingClientRect();
      const h2 = document.querySelector('#view-map .map-head h2')?.getBoundingClientRect();
      if (!proof || !h2 || proof.left < h2.right + 4) bad.push('冒險證明與地圖標題重疊');
      if (proof && proof.height < 43.5) bad.push('冒險證明鈕小於 44px');
      for (const r of document.querySelectorAll('#view-map .room')) {
        const rb = r.getBoundingClientRect();
        for (const ch of r.querySelectorAll('svg, b, .small, .room-kind')) {
          const cb = ch.getBoundingClientRect();
          if (cb.top < rb.top - .5 || cb.bottom > rb.bottom + .5 || cb.left < rb.left - .5 || cb.right > rb.right + .5) {
            bad.push(`${r.querySelector('b')?.textContent}:${ch.tagName} 溢出卡片`);
          }
        }
      }
      return bad;
    });
    assert.deepEqual(mapBad, [], `${tag} 地圖異常`);
    await page.evaluate(() => closeTools());
    const scan = (sel, label) => page.evaluate(([sel, label]) => {
      const root = document.querySelector(sel), bad = [];
      const vis = el => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false; const st = getComputedStyle(el); return st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0'; };
      for (const el of root.querySelectorAll('*')) {
        if (!vis(el) || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
        const fs = parseFloat(getComputedStyle(el).fontSize);
        if (fs < 15) bad.push(`${label} 字級<15px: ${el.tagName}${el.id ? '#' + el.id : ''}=${fs}px`);
      }
      for (const b of root.querySelectorAll('button')) {
        if (vis(b) && b.getBoundingClientRect().height < 43.5) bad.push(`${label} 按鈕<44px: ${b.id || b.textContent.trim().slice(0, 8)}`);
        if (vis(b) && b.scrollWidth > b.clientWidth + 1) bad.push(`${label} 按鈕截字: ${b.textContent.trim().slice(0, 10)}`);
      }
      const box = root.querySelector('.q-box') || root;
      if (box.scrollHeight > box.clientHeight + 2) bad.push(`${label} 需捲動 ${box.scrollHeight}>${box.clientHeight}`);
      return bad;
    }, [sel, label]);
    for (const rid of ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05']) {
      /* 接上大地圖的區：題目在它的守衛房（註冊表裡 kind:"guard" 那一間）；還沒接上的照舊直接開 */
      const guard = await page.evaluate(id => {
        const rooms = Castle.zoneByStage(id)?.rooms || {}, key = Object.keys(rooms).find(k => rooms[k].kind === 'guard' && rooms[k].built !== false && ZONES.rooms[k]) || '';
        if (key) Zones.enter(key, 'back'); else openRoom(id);
        return key;
      }, rid);
      if (rid === 'pro-01' || rid === 'pro-02') assert.ok(guard, rid + ' 已接上大地圖，要找得到守衛房');
      await page.waitForFunction(([id, key]) => battleScene?.quest?.id === id && (!key || battleScene.quest.key === key) && battleScene.quest.data.quiz && battleScene.hero?.body?.blocked.down, [rid, guard], { timeout: 25000 });
      const nPages = await page.evaluate(() => battleScene.quest.data.quiz.length);
      for (let pi = 0; pi < nPages; pi++) {
        await page.evaluate(pi => { const q = battleScene.quest; q.q.found = q.data.props.map(p => p.id); q.page = pi; q.deal = null; q.ask(); }, pi);
        await page.waitForTimeout(60);
        assert.deepEqual(await scan('#questUi', `${rid}:p${pi}`), [], tag);
      }
    }
    await page.evaluate(() => { S.lit = ROOMS.map(r => r.id); S.boss = 100; S.bossStages = []; S.told = [...(S.told || []), 'boss:intro']; save(); startBossBattle(); }); /* 開戰前那句聽過了：這裡量戰鬥版面 */
    await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.bossFight, null, { timeout: 25000 });
    for (const stage of [0, 1, 2]) {
      await page.evaluate(st => {
        const f = battleScene.bossFight;
        f.resetStage(st); f.after = null; f.removeCards?.(); f.phase = 'answer';
        f.picked = []; f.submitted = [];
        if (st === 1) { f.diag = null; f.enterDiag(0); } else f.dealSteps();
        f.hintLevel = 0; f.shown = null; f.render();
      }, stage);
      await page.waitForTimeout(40);
      assert.deepEqual(await scan('#bossUi', `boss${stage}:ans`), [], tag);
      await page.evaluate(() => {
        const f = battleScene.bossFight, B = window.LessonEngine.BOSS_BANK;
        f.hintLevel = 3; f.feedback = B.diagnosis.questions[0].variants[0].answers.find(a => !a.ok).why;
        f.phase = 'wrong'; f.lockUntil = 0; f.shown = null; f.render();
      });
      await page.waitForTimeout(40);
      assert.deepEqual(await scan('#bossUi', `boss${stage}:wrong`), [], tag);
    }
  }
});

test('v82 B5 關閉冒險證明與選單：鍵盤模式還原焦點，觸控模式不留焦點', { timeout: 90000 }, async t => {
  const desk = await open(t, { w: 1280, h: 720, touch: false });
  await enterHall(desk, { tutorialDone: true });
  await desk.evaluate(() => { document.body.dataset.input = 'keyboard'; showMap(); $('proofOpen').focus(); openProof(); closeProof(); });
  assert.equal(await desk.evaluate(() => document.activeElement?.id), 'proofOpen', '鍵盤關閉冒險證明應還原焦點');
  await desk.evaluate(() => { closeTools(); document.body.dataset.input = 'keyboard'; $('btnMenu').focus(); openMenu(); closeMenu(true); });
  assert.equal(await desk.evaluate(() => document.activeElement?.id), 'btnMenu', '鍵盤關閉選單應還原焦點');

  const mob = await open(t, { w: 844, h: 390, touch: true });
  await enterHall(mob, { tutorialDone: true });
  await mob.evaluate(() => { document.body.dataset.input = 'touch'; showMap(); $('proofOpen').focus(); openProof(); closeProof(); });
  assert.notEqual(await mob.evaluate(() => document.activeElement?.id), 'proofOpen', '觸控關閉冒險證明不留焦點');
  await mob.evaluate(() => { closeTools(); document.body.dataset.input = 'touch'; $('btnMenu').focus(); openMenu(); closeMenu(true); });
  assert.notEqual(await mob.evaluate(() => document.activeElement?.id), 'btnMenu', '觸控關閉選單不留焦點');
});
