/* 測試快轉時鐘（node --require 本檔，TURBO=1 啟用）。
   遊戲永遠走 1/60 秒的小步；測試在下指令時照原速，測試在「等」的時候全速往前推。 */
if (process.env.TURBO === '1') {
  const Module = require('node:module'), load = Module._load;
  const realNow = Date.now; let skew = 0;
  Date.now = () => Math.round(realNow() + skew);
  const install = () => {
    const rnow = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window);
    const RT = window.setTimeout.bind(window), RD = Date, epoch = RD.now() - rnow(), STEP = 1000 / 60;
    let now = rnow(), id = 1, cbs = new Map(), timers = new Map(), skip = false, drawn = 0, jobs = new Set(), looping = false;
    performance.now = () => now;
    window.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(Math.round(epoch + now)); } static now() { return Math.round(epoch + now); } };
    window.requestAnimationFrame = f => { cbs.set(++id, f); return id; };
    window.cancelAnimationFrame = i => { cbs.delete(i); };
    const add = (f, ms, args, every) => { ms = Math.max(0, +ms || 0); timers.set(++id, { at: now + ms, f, args, every: every ? Math.max(1, ms) : 0 }); return id; };
    window.setTimeout = (f, ms, ...a) => add(f, ms, a);
    window.setInterval = (f, ms, ...a) => add(f, ms, a, true);
    window.clearTimeout = window.clearInterval = i => { timers.delete(i); };
    const call = (f, ...a) => { try { typeof f === 'function' ? f.apply(window, a) : (0, eval)(f); } catch (e) { RT(() => { throw e; }); } };
    const step = () => {
      now += STEP;
      const due = [...timers].filter(([, t]) => t.at <= now).sort((a, b) => a[1].at - b[1].at);
      for (const [i, t] of due) { if (!timers.has(i)) continue; if (t.every) t.at = now + t.every; else timers.delete(i); call(t.f, ...t.args); }
      const run = cbs; cbs = new Map(); for (const f of run.values()) call(f, now);
    };
    for (const P of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (P) for (const m of ['drawElements', 'drawArrays']) {
      const o = P.prototype[m]; P.prototype[m] = function (...a) { if (!skip) return o.apply(this, a); };
    }
    /* 圖、檔案、聲音還在載入或解碼時不快轉，免得遊戲以為缺圖 */
    let busy = 0, last = 0;
    const hold = pr => { busy++; const off = () => { busy--; }; pr.then(off, off); return pr; };
    const f0 = window.fetch; window.fetch = (...a) => hold(f0.apply(window, a));
    const xs = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (...a) { busy++; this.addEventListener('loadend', () => { busy--; }, { once: true }); return xs.apply(this, a); };
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', { ...src, set(v) {
      if (v) { let on = true; const off = () => { if (on) { on = false; busy--; } }; busy++; this.addEventListener('load', off, { once: true }); this.addEventListener('error', off, { once: true }); RT(off, 4000); }
      src.set.call(this, v);
    } });
    const dec = HTMLImageElement.prototype.decode; if (dec) HTMLImageElement.prototype.decode = function () { return hold(dec.call(this)); };
    const cib = window.createImageBitmap; if (cib) window.createImageBitmap = (...a) => hold(cib.apply(window, a));
    const ch = new MessageChannel();
    const check = () => { for (const j of [...jobs]) j(); };
    ch.port1.onmessage = () => {
      if (!jobs.size) { looping = false; return; }
      const t = rnow();
      if (busy > 0 && t - last < STEP) { RT(() => ch.port2.postMessage(0), 3); return; }
      last = t; skip = !window.__drawAll && t - drawn < 15; /* 要讀畫面像素的測試設 __drawAll，快轉時也每格都畫 */ if (!skip) drawn = t;
      step(); skip = false; check(); ch.port2.postMessage(0);
    };
    const go = () => { if (!looping) { looping = true; ch.port2.postMessage(0); } };
    const tick = () => { raf(tick); if (!looping) { step(); check(); } };
    raf(tick);
    window.__turbo = {
      wait: ms => new Promise(done => { const at = now + ms, j = () => { if (now >= at - .5) { jobs.delete(j); done(); } }; jobs.add(j); go(); }),
      until: (src, arg, limit) => new Promise((done, fail) => {
        const f = (0, eval)('(' + src + ')'), t0 = now, r0 = rnow(); let busy = false;
        const end = (ok, v) => { jobs.delete(j); ok ? done({ v, ms: now - t0 }) : fail(v); };
        const j = async () => {
          if (busy) return; busy = true;
          try { const v = await f(arg); if (v) return end(true, v); } catch (e) { return end(false, e); }
          busy = false;
          if (limit && rnow() - r0 > limit) end(false, new Error('TurboTimeout'));
        };
        jobs.add(j); j(); go();
      })
    };
  };
  const wrap = (p, chrome) => {
    const wt = p.waitForTimeout.bind(p), wf = p.waitForFunction.bind(p);
    const lost = e => /context was destroyed|navigat|__turbo|Target|closed/i.test(e.message);
    p.waitForTimeout = async ms => {
      const t = realNow();
      try { await p.evaluate(ms => window.__turbo.wait(ms), ms); } catch (e) { if (!lost(e)) throw e; return wt(Math.max(0, ms - (realNow() - t))); }
      skew += Math.max(0, ms - (realNow() - t));
    };
    p.waitForFunction = async (fn, arg, opt = {}) => {
      const limit = opt?.timeout ?? 30000, t = realNow();
      if (typeof fn !== 'function') return wf(fn, arg, opt);
      try {
        const h = await p.evaluateHandle(([s, a, l]) => window.__turbo.until(s, a, l), [fn.toString(), arg, limit]);
        const ms = await h.evaluate(r => r.ms); skew += Math.max(0, ms - (realNow() - t));
        return h.getProperty('v');
      } catch (e) {
        if (/TurboTimeout/.test(e.message)) { const x = new Error(`page.waitForFunction: Timeout ${limit}ms exceeded.`); x.name = 'TimeoutError'; throw x; }
        if (lost(e)) return wf(fn, arg, { ...opt, timeout: limit && Math.max(1000, limit - (realNow() - t)) });
        throw e;
      }
    };
    return p;
  };
  Module._load = function (name, ...rest) {
    const m = load.call(this, name, ...rest);
    if (m?.chromium?.launch && !m.__turbo) {
      Object.defineProperty(m, '__turbo', { value: true });
      for (const b of [m.chromium, m.webkit]) {
        /* 同一個測試檔共用一個瀏覽器：每次重開都要重新編譯顯示卡程式，很吃 CPU。每條測試仍有自己的乾淨環境（context）。 */
        const launch = b.launch.bind(b), pool = new Map();
        b.launch = async (opt = {}) => {
          const key = JSON.stringify(opt), slot = pool.get(key) || { users: 0 }; pool.set(key, slot);
          slot.users++; clearTimeout(slot.timer);
          if (!slot.br || !(await slot.br).isConnected()) slot.br = launch(opt);
          const br = await slot.br, mine = new Set(); let open = true;
          const newContext = async (...o) => {
            const c = await br.newContext(...o); mine.add(c); await c.addInitScript(install);
            const np = c.newPage.bind(c); c.newPage = async () => wrap(await np());
            return c;
          };
          const own = {
            newContext, contexts: () => [...mine],
            newPage: async (...o) => { const c = await own.newContext(...o), p = await c.newPage(), cl = p.close.bind(p); p.close = async () => { await cl(); await c.close(); }; return p; },
            close: async () => {
              if (!open) return; open = false;
              await Promise.all([...mine].map(c => c.close().catch(() => {})));
              if (--slot.users === 0) slot.timer = setTimeout(() => { if (!slot.users) { pool.delete(key); br.close(); } }, 400);
            }
          };
          /* 測試輔助會改寫 browser.newContext：寫進自己這份，不碰共用的瀏覽器 */
          return new Proxy(br, { get: (t, k) => k in own ? own[k] : typeof t[k] === 'function' ? t[k].bind(t) : t[k], set: (t, k, v) => { own[k] = v; return true; } });
        };
      }
    }
    return m;
  };
}
