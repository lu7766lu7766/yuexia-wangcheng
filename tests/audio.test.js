"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const vm = require("node:vm");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");

/* ============================================================================
   Helper: Minimal DOM + Configurable Mock WebAudio Sandbox for Node Unit Tests
   ============================================================================ */
function createMockAudioEnv(options = {}) {
  const strictGesture = options.strictGesture !== false;
  let inUserGesture = false;
  let nowPerf = 1000;
  const storage = new Map(Object.entries(options.initialStorage || {}));
  const listeners = new Map();
  const docListeners = new Map();

  function addEv(map, type, fn) {
    if (!map.has(type)) map.set(type, []);
    map.get(type).push(fn);
  }
  function fireEv(map, type, ev = {}, asGesture = false) {
    const prev = inUserGesture;
    if (asGesture) inUserGesture = true;
    try {
      for (const fn of map.get(type) || []) fn(ev);
    } finally {
      inUserGesture = prev;
    }
  }

  class MockParam {
    constructor(init = 0) {
      this.value = init;
      this.events = [];
    }
    setValueAtTime(v, t) { this.value = v; this.events.push(["set", v, t]); }
    linearRampToValueAtTime(v, t) { this.value = v; this.events.push(["lin", v, t]); }
    exponentialRampToValueAtTime(v, t) {
      if (v <= 0) throw new RangeError("exponentialRamp value must be > 0");
      this.value = v;
      this.events.push(["exp", v, t]);
    }
    cancelScheduledValues(t) { this.events.push(["cancel", t]); }
    cancelAndHoldAtTime(t) { this.events.push(["hold", t]); }
  }

  class MockNode {
    constructor(ctx) { this.context = ctx; this.connected = []; this.disconnected = false; }
    connect(dest) { this.connected.push(dest); return dest; }
    disconnect() { this.disconnected = true; }
  }

  class MockOscillator extends MockNode {
    constructor(ctx) {
      super(ctx);
      this.type = "sine";
      this.frequency = new MockParam(440);
      this.started = false;
      this.stopped = false;
      this.ended = false;
      this.stopWhen = Infinity;
      this.endedListeners = [];
      this.onended = null;
      ctx.oscillators.push(this);
    }
    addEventListener(type, fn) { if (type === "ended") this.endedListeners.push(fn); }
    start(when = 0) { this.started = true; this.startWhen = when; }
    stop(when = this.context.currentTime) {
      this.stopped = true;
      this.stopWhen = Math.min(this.stopWhen, when);
      if (this.stopWhen <= this.context.currentTime) this._finish();
    }
    _finish() {
      if (this.ended) return;
      this.ended = true;
      if (this.onended) this.onended();
      for (const fn of this.endedListeners) fn();
    }
  }

  class MockBufferSource extends MockNode {
    constructor(ctx) {
      super(ctx);
      this.buffer = null;
      this.playbackRate = new MockParam(1);
      this.started = false;
      this.stopped = false;
      this.ended = false;
      this.stopWhen = Infinity;
      this.endedListeners = [];
      this.onended = null;
      ctx.bufferSources.push(this);
    }
    addEventListener(type, fn) { if (type === "ended") this.endedListeners.push(fn); }
    start(when = 0, offset = 0, dur) {
      this.started = true;
      this.startWhen = when;
      if (typeof dur === "number") this.stopWhen = Math.min(this.stopWhen, when + dur);
    }
    stop(when = this.context.currentTime) {
      this.stopped = true;
      this.stopWhen = Math.min(this.stopWhen, when);
      if (this.stopWhen <= this.context.currentTime) this._finish();
    }
    _finish() {
      if (this.ended) return;
      this.ended = true;
      if (this.onended) this.onended();
      for (const fn of this.endedListeners) fn();
    }
  }

  const createdContexts = [];
  class MockAudioContext {
    constructor() {
      if (options.throwOnConstruct) throw new Error("No audio device");
      this.state = options.initialState || (strictGesture && !inUserGesture ? "suspended" : (options.asyncGestureResume ? "suspended" : "running"));
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.destination = new MockNode(this);
      this.oscillators = [];
      this.bufferSources = [];
      this.gains = [];
      this.stateListeners = [];
      this.onstatechange = null;
      this.resumeCalls = 0;
      this.suspendCalls = 0;
      createdContexts.push(this);
    }
    addEventListener(type, fn) { if (type === "statechange") this.stateListeners.push(fn); }
    _emitState() {
      if (this.onstatechange) this.onstatechange();
      for (const fn of this.stateListeners) fn();
    }
    createGain() {
      const g = new MockNode(this);
      g.gain = new MockParam(1);
      this.gains.push(g);
      return g;
    }
    createOscillator() { return new MockOscillator(this); }
    createBiquadFilter() {
      const f = new MockNode(this);
      f.type = "lowpass";
      f.frequency = new MockParam(800);
      f.Q = new MockParam(1);
      return f;
    }
    createDynamicsCompressor() {
      const c = new MockNode(this);
      c.threshold = new MockParam(-24);
      c.knee = new MockParam(30);
      c.ratio = new MockParam(12);
      c.attack = new MockParam(0.003);
      c.release = new MockParam(0.25);
      return c;
    }
    createBuffer(ch, len, sr) {
      const arr = new Float32Array(len);
      return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: () => arr };
    }
    createBufferSource() { return new MockBufferSource(this); }
    resume() {
      this.resumeCalls++;
      if (options.hangNonGestureResume && !inUserGesture) {
        return new Promise(() => {}); // Simulate iOS Safari hanging non-gesture resume promise
      }
      if (strictGesture && !inUserGesture && !this._everUnlocked) {
        return Promise.reject(new Error("NotAllowedError: play() failed because the user didn't interact"));
      }
      if (options.requireGestureForInterrupted && this.state === "interrupted" && !inUserGesture) {
        return Promise.reject(new Error("Interrupted state requires gesture on iOS"));
      }
      this._everUnlocked = true;
      if (options.asyncGestureResume) {
        return Promise.resolve().then(() => {
          this.state = "running";
          this._emitState();
        });
      }
      this.state = "running";
      this._emitState();
      return Promise.resolve();
    }
    suspend() {
      this.suspendCalls++;
      this.state = "suspended";
      this._emitState();
      return Promise.resolve();
    }
  }

  const elements = new Map();
  function makeEl(id, hidden = false) {
    const classes = new Set(hidden ? ["hidden"] : []);
    const attrs = new Map();
    const el = {
      id,
      tagName: "DIV",
      textContent: "",
      innerHTML: "",
      value: "",
      disabled: false,
      style: { setProperty() {} },
      dataset: {},
      nextElementSibling: null,
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c),
        toggle: (c, force) => {
          const on = force === undefined ? !classes.has(c) : !!force;
          if (on) classes.add(c); else classes.delete(c);
          return on;
        }
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => attrs.get(k) ?? null,
      addEventListener() {},
      querySelector: () => null,
      closest: () => null,
      blur() {},
      click() {}
    };
    elements.set(id, el);
    return el;
  }

  ["scr-title", "scr-select", "scr-game", "scr-main", "scr-student", "topbar",
   "loadingOverlay", "loadRetry", "loadFill", "loadText", "btnContinue", "btnMute",
   "tutorialMsg", "battleMsg", "battleResult", "helpPanel",
   "equip", "view-map", "view-room", "view-boss", "view-tools", "map", "clues", "expLog",
   "relicPanel", "charTitle", "hud", "gameHud", "bossFace", "bossWrap", "bossHpBar",
   "bossHpText", "bossMsg", "csvFile", "joyZone", "joyBase", "joyKnob", "tJump", "tAtk",
   "hudRoom", "hudGoal", "hudClues", "battleCountdown", "atkIcon", "heroPreview",
   "previewName", "previewRoleText", "previewWeapon", "btnMale", "btnFemale", "jobs",
   "cls", "seatMin", "seatMax", "teacherPanel"].forEach((id) => {
    const initiallyHidden = ["scr-select", "scr-game", "scr-main", "scr-student", "topbar", "helpPanel", "teacherPanel"].includes(id);
    makeEl(id, initiallyHidden);
  });

  const documentObj = {
    hidden: false,
    visibilityState: "visible",
    activeElement: null,
    body: { dataset: {} },
    documentElement: {},
    getElementById: (id) => elements.get(id) || makeEl(id),
    querySelectorAll: () => [],
    querySelector: () => null,
    createElement: () => makeEl("dyn"),
    addEventListener: (t, fn) => addEv(docListeners, t, fn)
  };

  let storageBlocked = false;
  const localStorageObj = {
    getItem(k) {
      if (storageBlocked) throw new Error("Storage disabled");
      return storage.has(k) ? storage.get(k) : null;
    },
    setItem(k, v) {
      if (storageBlocked) throw new Error("Storage disabled");
      storage.set(k, String(v));
    },
    removeItem(k) { storage.delete(k); }
  };

  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Promise,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    RegExp,
    Error,
    RangeError,
    Float32Array,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    performance: { now: () => nowPerf },
    localStorage: localStorageObj,
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { search: "", reload() {} },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    MutationObserver: class { observe() {} },
    Image: class {
      set src(_v) { setTimeout(() => this.onload && this.onload(), 0); }
    },
    document: documentObj,
    alert() {},
    confirm: () => false,
    addEventListener: (t, fn) => addEv(listeners, t, fn)
  };
  if (!options.noAudioContext) {
    sandbox.AudioContext = MockAudioContext;
  }
  sandbox.window = sandbox;
  vm.createContext(sandbox);

  const src = fs.readFileSync(path.join(ROOT, "js/story/prologue.js"), "utf8") + "\n" + fs.readFileSync(path.join(ROOT, "js/hero/gear.js"), "utf8") + "\n" + fs.readFileSync(path.join(ROOT, "js/hero/temper.js"), "utf8") + "\n" + fs.readFileSync(path.join(ROOT, "js/hero/talents.js"), "utf8") + "\n" + fs.readFileSync(path.join(ROOT, "js/hero/hats.js"), "utf8") + "\n" + fs.readFileSync(path.join(ROOT, "js/hero/level.js"), "utf8") + "\n" + fs.readFileSync(path.join(ROOT, "js/story/teacher.js"), "utf8") + "\n" + fs.readFileSync(path.join(ROOT, "js/core/slots.js"), "utf8") + "\n" + fs.readFileSync(path.join(ROOT, "js/story/gates.js"), "utf8") + "\n" + require("../tools/game-source.cjs").gameSource();
  // Expose internal state helpers for unit inspection at end of script
  vm.runInContext(
    src + `\n;window.__test = { AudioSfx, getCtx: () => audioCtx, isMuted: () => muted, playSfx, toggleMute, refreshMuteUI, openRoom, showBoss, finishRoom, revealAnswer, S, ROOMS, Teacher };`,
    sandbox,
    { filename: "js/core/game.js" }
  );

  return {
    sandbox,
    api: sandbox.__test,
    elements,
    storage,
    createdContexts,
    setStorageBlocked(v) { storageBlocked = !!v; },
    advanceMs(ms) {
      nowPerf += ms;
      for (const ctx of createdContexts) {
        if (ctx.state === "running" || options.advanceWhileSuspended) ctx.currentTime += ms / 1000;
        for (const o of ctx.oscillators) if (o.started && !o.ended && o.stopWhen <= ctx.currentTime) o._finish();
        for (const s of ctx.bufferSources) if (s.started && !s.ended && s.stopWhen <= ctx.currentTime) s._finish();
      }
    },
    withGesture(fn) {
      const prev = inUserGesture;
      inUserGesture = true;
      try { return fn(); } finally { inUserGesture = prev; }
    },
    fireWindow(type, ev = {}, asGesture = false) { fireEv(listeners, type, ev, asGesture); },
    fireDoc(type, ev = {}, asGesture = false) { fireEv(docListeners, type, ev, asGesture); },
    setHidden(h) {
      documentObj.hidden = h;
      documentObj.visibilityState = h ? "hidden" : "visible";
      fireEv(docListeners, "visibilitychange", {}, false);
    }
  };
}

/* ============================================================================
   Suite A: Deterministic Unit Tests (Node VM)
   ============================================================================ */
test("First interaction unlocks AudioContext and allows subsequent non-gesture rAF playback without t=0 pile-up", async () => {
  const env = createMockAudioEnv({ strictGesture: true, asyncGestureResume: true });
  const { api, createdContexts } = env;

  // Before any user gesture, non-gesture rAF playSfx must NOT pile up oscillators at t=0
  assert.equal(api.playSfx("hurt"), false);
  assert.equal(createdContexts.length, 1);
  assert.equal(createdContexts[0].state, "suspended");
  assert.equal(createdContexts[0].oscillators.length, 0, "Should not schedule zombie oscillators while suspended");

  // User touches screen / clicks menu button (real gesture) and triggers attack right away
  env.fireWindow("pointerdown", {}, true);
  api.playSfx("attack", { job: "builder", stage: 0 });
  // Wait microtask for async resume() to resolve and flush pending first sound
  await Promise.resolve();
  await Promise.resolve();

  assert.equal(createdContexts[0].state, "running");
  assert.ok(createdContexts[0].oscillators.length >= 1, "Pending first gesture SFX should play once resumed");

  // Subsequent rAF (non-gesture) jump / land / hit sounds play synchronously
  env.advanceMs(200);
  const beforeOsc = createdContexts[0].oscillators.length;
  assert.equal(api.playSfx("jump", { form: "人" }), true);
  assert.equal(api.playSfx("land", { hard: true }), true);
  assert.ok(createdContexts[0].oscillators.length > beforeOsc);
});

test("Background suspend & foreground / iOS interrupted state recovery", async () => {
  const env = createMockAudioEnv({
    strictGesture: true,
    hangNonGestureResume: true,
    requireGestureForInterrupted: true
  });
  const { api, createdContexts } = env;

  // Initial gesture unlock
  env.fireWindow("keydown", { key: " " }, true);
  assert.equal(createdContexts[0].state, "running");
  env.advanceMs(100);
  assert.equal(api.playSfx("reveal"), true);
  assert.ok(api.AudioSfx.activeCount() > 0);

  // Switch app to background -> stops active voices immediately and suspends context
  env.setHidden(true);
  assert.equal(api.AudioSfx.activeCount(), 0, "Active voices should be stopped on background");
  assert.equal(createdContexts[0].state, "suspended");
  assert.equal(api.playSfx("hit"), false, "Should not play SFX while hidden");

  // Simulate iOS Safari returning from lock screen with "interrupted" state & hanging visibilitychange resume
  createdContexts[0].state = "interrupted";
  env.setHidden(false);
  assert.equal(createdContexts[0].state, "interrupted", "Still interrupted before gesture on strict iOS");

  // Next user touch must bypass hung non-gesture promise and force resume back to running!
  env.advanceMs(200);
  env.fireWindow("touchend", {}, true);
  assert.equal(createdContexts[0].state, "running", "User touch after interrupted state must restore running");
  assert.equal(api.playSfx("jump"), true);
});

test("Immediate mute stops all playing/scheduled oscillators, updates UI & persists setting", () => {
  const env = createMockAudioEnv({ strictGesture: false });
  const { api, elements, storage } = env;

  env.fireWindow("click", {}, true);
  env.advanceMs(50);
  assert.equal(api.playSfx("reveal"), true);
  assert.ok(api.AudioSfx.activeCount() >= 3, "Multi-note reveal should have active voices");

  // Mute immediately while reveal is playing
  env.withGesture(() => api.toggleMute());
  assert.equal(api.isMuted(), true);
  assert.equal(storage.get("wangcheng-muted"), "1");
  assert.equal(elements.get("btnMute").textContent, "聲音關");
  assert.equal(elements.get("btnMute").getAttribute("aria-pressed"), "true");
  assert.equal(api.AudioSfx.activeCount(), 0, "All active voices must be stopped immediately on mute");

  // While muted, no oscillators are created
  const ctx = api.getCtx();
  const oscCountMuted = ctx.oscillators.length;
  env.advanceMs(300);
  assert.equal(api.playSfx("attack"), false);
  assert.equal(ctx.oscillators.length, oscCountMuted);

  // Unmute restores audio and plays confirmation chord
  env.withGesture(() => api.toggleMute());
  assert.equal(api.isMuted(), false);
  assert.equal(storage.get("wangcheng-muted"), "0");
  assert.equal(elements.get("btnMute").textContent, "聲音開");
  assert.equal(elements.get("btnMute").getAttribute("aria-pressed"), "false");
  assert.ok(ctx.oscillators.length > oscCountMuted, "Unmuting should play confirmation SFX");
});

test("Anti-stacking cooldown deduplication & polyphony cap prevent clipping bursts", () => {
  const env = createMockAudioEnv({ strictGesture: false });
  const { api } = env;
  env.fireWindow("click", {}, true);
  env.advanceMs(200);

  const ctx = api.getCtx();
  const startOsc = ctx.oscillators.length;

  // Simultaneous multi-mob hit in the exact same frame -> only 1 hit synthesized
  assert.equal(api.playSfx("hit", { crit: false }), true);
  const afterFirstHit = ctx.oscillators.length;
  assert.ok(afterFirstHit > startOsc);
  assert.equal(api.playSfx("hit", { crit: false }), false);
  assert.equal(api.playSfx("hit", { light: true }), false);
  assert.equal(ctx.oscillators.length, afterFirstHit, "Same-frame hits must deduplicate");

  // The fifth room completion still plays one clear chord.
  env.advanceMs(250);
  api.S.lit = ["pro-01", "pro-02", "pro-03", "pro-04"];
  api.S.relics = { wolf: false, mist: false, bat: false, airJump: false };
  api.Teacher.enter(); /* 只有教師版能用教材頁完成點亮 */
  api.openRoom("pro-05");
  env.advanceMs(250);
  const beforeFinishOsc = ctx.oscillators.length;
  api.finishRoom(false);
  const finishOscDelta = ctx.oscillators.length - beforeFinishOsc;
  assert.equal(finishOscDelta, 4, "5th room completion should play exactly 1 reveal chord (4 tones), not double");

  // Rapid burst across all kinds respects polyphony cap (MAX_VOICES = 10)
  for (let i = 0; i < 15; i++) {
    env.advanceMs(120);
    api.playSfx(["attack", "hit", "jump", "land", "reveal", "transform"][i % 6]);
    assert.ok(api.AudioSfx.activeCount() <= 10, `Active voices (${api.AudioSfx.activeCount()}) exceeded cap 10`);
  }
});

test("Graceful degradation when Web Audio or localStorage is unsupported or throws", () => {
  const envNoAudio = createMockAudioEnv({ noAudioContext: true });
  envNoAudio.setStorageBlocked(true);
  assert.doesNotThrow(() => {
    envNoAudio.fireWindow("pointerdown", {}, true);
    envNoAudio.api.playSfx("attack");
    envNoAudio.api.playSfx("jump");
    envNoAudio.api.playSfx("land", { hard: true });
    envNoAudio.api.toggleMute();
    envNoAudio.api.toggleMute();
    envNoAudio.setHidden(true);
    envNoAudio.setHidden(false);
  });

  const envThrowingAudio = createMockAudioEnv({ throwOnConstruct: true });
  assert.doesNotThrow(() => {
    envThrowingAudio.fireWindow("click", {}, true);
    envThrowingAudio.api.playSfx("door");
  });
});

/* ============================================================================
   Suite B: Real Headless Chrome E2E (DSP Waveform, Door Re-entry, Jump/Land, UI)
   ============================================================================ */
const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium"
].filter(Boolean);
const CHROME_PATH = CHROME_CANDIDATES.find((p) => fs.existsSync(p));

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

function startStaticServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, "http://127.0.0.1");
      let rel = decodeURIComponent(u.pathname);
      if (rel === "/") rel = "/index.html";
      const fp = path.join(ROOT, rel);
      if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404); res.end("Not found"); return;
      }
      res.writeHead(200, { "Content-Type": MIME[path.extname(fp)] || "application/octet-stream" });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve({ srv, port: srv.address().port }));
  });
}

class CDPClient {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(JSON.stringify(msg.error)));
        else res(msg.result);
      }
    };
  }
  send(method, params = {}, sessionId = undefined) {
    const id = ++this.id;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    this.ws.send(JSON.stringify(payload));
    return new Promise((res, rej) => this.pending.set(id, { res, rej }));
  }
  close() { try { this.ws.close(); } catch (_) {} }
}

test("Real Chrome E2E: OfflineAudioContext DSP click/clip audit, door dedupe, jump/land SFX & btnMute visibility", { skip: !CHROME_PATH }, async () => {
  const { srv, port } = await startStaticServer();
  const userDataDir = "/tmp/chrome-yuexia-audio-test-" + process.pid + "-" + Date.now();
  const proc = spawn(CHROME_PATH, [
    "--headless=new",
    "--remote-debugging-port=0",
    "--user-data-dir=" + userDataDir,
    "--no-first-run",
    "--no-default-browser-check",
    "--autoplay-policy=user-gesture-required",
    "--mute-audio"
  ], { stdio: ["ignore", "pipe", "pipe"] });

  let cdp = null;
  try {
    const wsUrl = await new Promise((resolve, reject) => {
      let buf = "";
      const timer = setTimeout(() => reject(new Error("Chrome launch timeout: " + buf)), 12000);
      proc.stderr.on("data", (c) => {
        buf += c.toString();
        const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) { clearTimeout(timer); resolve(m[1]); }
      });
    });

    cdp = new CDPClient(wsUrl);
    await cdp.connect();
    const { targetId } = await cdp.send("Target.createTarget", { url: `http://127.0.0.1:${port}/` });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);

    const evalJs = async (expression, userGesture = false) => {
      const r = await cdp.send("Runtime.evaluate", {
        expression, awaitPromise: true, returnByValue: true, userGesture
      }, sessionId);
      if (r.exceptionDetails) {
        throw new Error(r.exceptionDetails.text + " " + JSON.stringify(r.exceptionDetails.exception));
      }
      return r.result.value;
    };

    await evalJs(`new Promise((resolve, reject) => {
      const t0 = Date.now();
      const poll = () => {
        if (typeof ensurePreloaded === "function" && typeof AudioSfx !== "undefined") resolve(true);
        else if (Date.now() - t0 > 5000) reject(new Error("App init timeout"));
        else setTimeout(poll, 40);
      };
      poll();
    })`);
    await evalJs(`ensurePreloaded()`);

    // 1) Real Web Audio DSP Waveform Audit via OfflineAudioContext
    const dspReport = await evalJs(`(async () => {
      const cases = [
        ["attack-builder", "attack", { job: "builder", stage: 0 }],
        ["attack-mechanic", "attack", { job: "mechanic", stage: 2 }],
        ["attack-appraiser", "attack", { job: "appraiser", stage: 1 }],
        ["hit-normal", "hit", { crit: false }],
        ["hit-crit", "hit", { crit: true }],
        ["hurt", "hurt", {}],
        ["jump-human", "jump", { form: "人" }],
        ["jump-wolf", "jump", { form: "狼" }],
        ["jump-mist", "jump", { form: "霧" }],
        ["land-soft", "land", { hard: false }],
        ["land-hard", "land", { hard: true }],
        ["door", "door", {}],
        ["reveal", "reveal", {}],
        ["transform-on", "transform", { form: "狼" }],
        ["transform-off", "transform", { revert: true }],
        ["heal", "heal", {}]
      ];
      const out = [];
      for (const [label, kind, opts] of cases) {
        const sr = 44100, len = Math.floor(sr * 0.55);
        const off = new OfflineAudioContext(1, len, sr);
        AudioSfx.synthOffline(off, kind, opts);
        const buf = await off.startRendering();
        const ch = buf.getChannelData(0);
        let peak = 0, sumSq = 0, maxStep = 0, tailPeak = 0;
        for (let i = 0; i < ch.length; i++) {
          const a = Math.abs(ch[i]);
          if (a > peak) peak = a;
          sumSq += ch[i] * ch[i];
          if (i > 0) {
            const step = Math.abs(ch[i] - ch[i - 1]);
            if (step > maxStep) maxStep = step;
          }
          if (i >= ch.length - 64 && a > tailPeak) tailPeak = a;
        }
        out.push({ label, peak, rms: Math.sqrt(sumSq / ch.length), firstSample: Math.abs(ch[0]), tailPeak, maxStep });
      }
      // Heavy simultaneous mix stress test
      const offMix = new OfflineAudioContext(1, Math.floor(44100 * 0.55), 44100);
      ["attack", "hit", "hurt", "land", "reveal"].forEach((k) => AudioSfx.synthOffline(offMix, k, { crit: true, hard: true }));
      const mixBuf = await offMix.startRendering();
      const mixCh = mixBuf.getChannelData(0);
      let mixPeak = 0;
      for (let i = 0; i < mixCh.length; i++) if (Math.abs(mixCh[i]) > mixPeak) mixPeak = Math.abs(mixCh[i]);
      return { out, mixPeak };
    })()`);

    for (const item of dspReport.out) {
      assert.ok(item.rms > 0.0005, `${item.label} should produce audible signal (rms=${item.rms})`);
      assert.ok(item.peak < 0.45, `${item.label} individual peak should have ample headroom (peak=${item.peak})`);
      assert.ok(item.firstSample < 1e-4, `${item.label} start sample must be zero-ramped without click (${item.firstSample})`);
      assert.ok(item.tailPeak < 1e-3, `${item.label} tail must decay cleanly to silence (${item.tailPeak})`);
      assert.ok(item.maxStep < 0.12, `${item.label} must not contain sharp step discontinuity click (${item.maxStep})`);
    }
    assert.ok(dspReport.mixPeak < 0.95, `Simultaneous 5-SFX mix peak must not clip (${dspReport.mixPeak})`);

    // 2) Real DOM Mouse Click Gesture Unlock on Title Screen -> Enter Explore
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 844, height: 390, deviceScaleFactor: 2, mobile: true,
      screenOrientation: { type: "landscapePrimary", angle: 90 }
    }, sessionId);
    await new Promise((r) => setTimeout(r, 120));

    // Dispatch real hardware mouse click via CDP to trigger window capture pointerdown/click unlock
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 10, y: 10, button: "left", clickCount: 1 }, sessionId);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 10, y: 10, button: "left", clickCount: 1 }, sessionId);
    await new Promise((r) => setTimeout(r, 80));

    const ctxStateAfterTouch = await evalJs(`audioCtx ? audioCtx.state : "null"`);
    assert.equal(ctxStateAfterTouch, "running", "First real pointer interaction must unlock audioCtx to running");

    // Start explore mode and install SFX logger
    await evalJs(`(() => {
      window.__sfxLog = [];
      const orig = window.playSfx;
      window.playSfx = function(kind, opts) {
        const ok = orig.apply(this, arguments);
        window.__sfxLog.push({ kind, opts: opts || null, ok, at: performance.now() });
        return ok;
      };
      S.started = true;
      FOES.off = true;
      S.tutorialDone = true;
      S.lit = ["pro-01", "pro-02", "pro-03", "pro-04", "pro-05"];
      CASTLE.on = false; /* 這裡拿舊長廊（有斷橋）當跳躍落地音效的場地 */
      enterExplore(true);
    })()`, true);
    // 等待真實物理狀態，避免負載較高時在第一個遊戲幀前放開按鍵。
    await evalJs(`(async () => {
      window.__waitPhysics = async (label, ready) => {
        const deadline = performance.now() + 30000;
        while (!ready()) {
          if (performance.now() > deadline)
            throw new Error(label + " timeout, sounds=" + JSON.stringify(window.__sfxLog));
          await new Promise(requestAnimationFrame);
        }
      };
      window.__onFloor = () => {
        const body = battleScene?.hero?.body;
        return body && (body.blocked.down || body.touching.down) && Math.abs(body.bottom - GROUND_Y) < .1;
      };
      await __waitPhysics("spawn", __onFloor);
    })()`);

    // Verify spawn does NOT misfire land SFX
    const spawnLandCount = await evalJs(`window.__sfxLog.filter(x => x.kind === "land").length`);
    assert.equal(spawnLandCount, 0, "Spawning on ground must not trigger landing SFX");

    // 3) Verify Jump & Landing SFX in real Phaser physics loop
    const jumpLandResult = await evalJs(`(async () => {
      window.__sfxLog = [];
      BattleInput.jump = true;
      await __waitPhysics("jump", () => battleScene.hero.body.bottom < GROUND_Y - 50);
      BattleInput.jump = false;
      await __waitPhysics("land", __onFloor);
      const jumps = window.__sfxLog.filter(x => x.kind === "jump");
      const lands = window.__sfxLog.filter(x => x.kind === "land");
      return { jumps: jumps.length, lands: lands.length, log: window.__sfxLog };
    })()`);
    assert.equal(jumpLandResult.jumps, 1, JSON.stringify(jumpLandResult.log));
    assert.equal(jumpLandResult.lands, 1, JSON.stringify(jumpLandResult.log));
    assert.ok(jumpLandResult.log.every(entry => entry.ok), JSON.stringify(jumpLandResult.log));

    // 3b) Verify hard landing from height & bridge pit rescue does NOT misfire land SFX
    const hardAndBridge = await evalJs(`(async () => {
      window.__sfxLog = [];
      battleScene.hero.setPosition(400, GROUND_Y - 240);
      battleScene.hero.setVelocity(0, 0);
      battleScene.syncHeroBody();
      await __waitPhysics("hard landing", __onFloor);
      const hardLands = window.__sfxLog.filter(x => x.kind === "land" && x.opts && x.opts.hard === true).length;

      // Bridge pit rescue check via real physics drop into bridge gap (3600..3780)
      await new Promise(r => setTimeout(r, 180));
      window.__sfxLog = [];
      battleScene.hero.setPosition(3690, GROUND_Y - 10);
      battleScene.hero.setVelocity(0, 320);
      battleScene.syncHeroBody();
      await __waitPhysics("bridge rescue", () => battleScene.hero.x < 3600 && __onFloor());
      await new Promise(requestAnimationFrame);
      const pitLands = window.__sfxLog.filter(x => x.kind === "land").length;
      return { hardLands, pitLands, rescuedX: Math.round(battleScene.hero.x) };
    })()`);
    assert.equal(hardAndBridge.hardLands, 1, "Dropping from high altitude must trigger hard landing SFX");
    assert.ok(hardAndBridge.rescuedX < 3600, "Dropping into bridge pit must rescue hero out of bridge gap");
    assert.equal(hardAndBridge.pitLands, 0, "Bridge pit rescue teleport must not misfire landing SFX");

    // 3c) Verify real DOM click on #btnMute immediately silences playing reveal chord
    const realMuteCheck = await evalJs(`(async () => {
      await new Promise(r => setTimeout(r, 200));
      playSfx("reveal");
      const beforeActive = AudioSfx.activeCount();
      document.getElementById("btnMute").click();
      await new Promise(r => setTimeout(r, 30));
      const afterActive = AudioSfx.activeCount();
      const afterGain = AudioSfx.masterValue();
      const labelMuted = document.getElementById("btnMute").textContent;
      document.getElementById("btnMute").click(); // unmute back
      const labelUnmuted = document.getElementById("btnMute").textContent;
      return { beforeActive, afterActive, afterGain, labelMuted, labelUnmuted };
    })()`, true);
    assert.ok(realMuteCheck.beforeActive >= 3);
    assert.equal(realMuteCheck.afterActive, 0, "Clicking #btnMute must immediately stop active voices");
    assert.ok(realMuteCheck.afterGain < 0.001, "Master gain must ramp down to ~0 within 30ms");
    assert.equal(realMuteCheck.labelMuted, "聲音關");
    assert.equal(realMuteCheck.labelUnmuted, "聲音開");

    // 4) Verify Door Entry Deduplication (single door SFX, no re-entry while in room, bat form doesn't enter)
    const doorResult = await evalJs(`(async () => {
      // Bat form over door should NOT enter door
      grantAbility('bat', 'test');
      await battleScene.loadFormArt('bat');
      S.transformMode = "manual";
      battleScene.hero.setPosition(700, GROUND_Y);
      battleScene.update(performance.now(), 16);
      battleScene.transform("蝙蝠");
      if (battleScene.form !== "蝙蝠") throw Error("Bat form did not activate");
      window.__sfxLog = [];
      battleScene.tryEnterDoor();
      const batEntered = !document.getElementById("scr-main").classList.contains("hidden");
      battleScene.revertForm("toggle");

      await new Promise(r => setTimeout(r, 250));
      delete QUEST_ROOMS["pro-02"]; Teacher.enter(); battleScene.hero.setPosition(1200, GROUND_Y); /* v73 五間都是探索關卡；這裡測教材頁的門聲與防重進：教師版在關卡沒資料時退回教材頁 */
      battleScene.update(performance.now(), 16);
      window.__sfxLog = [];
      // Simulate double trigger in same tick (keydown-UP + update/joystick)
      battleScene.tryEnterDoor();
      battleScene.tryEnterDoor();
      const doorSfxNormal = window.__sfxLog.filter(x => x.kind === "door").length;
      const inNormalRoom = !document.getElementById("scr-main").classList.contains("hidden");

      // While inside room (#scr-main), tryEnterDoor again after 500ms must be blocked
      await new Promise(r => setTimeout(r, 500));
      battleScene.tryEnterDoor();
      const doorSfxWhileInRoom = window.__sfxLog.filter(x => x.kind === "door").length;

      closeTools(); Teacher.leave();
      await new Promise(r => setTimeout(r, 500));
      // Boss door also plays door SFX once
      battleScene.hero.setPosition(3150, GROUND_Y);
      battleScene.update(performance.now(), 16);
      window.__sfxLog = [];
      battleScene.tryEnterDoor();
      const doorSfxBoss = window.__sfxLog.filter(x => x.kind === "door").length;
      closeTools();
      return { batEntered, doorSfxNormal, inNormalRoom, doorSfxWhileInRoom, doorSfxBoss };
    })()`, true);

    assert.equal(doorResult.batEntered, false, "Bat form UP must fly, not enter door");
    assert.equal(doorResult.inNormalRoom, true);
    assert.equal(doorResult.doorSfxNormal, 1, "Normal room entry must play door SFX exactly once");
    assert.equal(doorResult.doorSfxWhileInRoom, 1, "Must not re-enter door while room panel is open");
    assert.equal(doorResult.doorSfxBoss, 1, "Boss door entry must play door SFX exactly once");

    // 5) Verify #btnMute visibility, hit-test & non-overlap across mobile & desktop viewports
    for (const vp of [
      { width: 640, height: 360, mobile: true },
      { width: 667, height: 375, mobile: true },
      { width: 844, height: 390, mobile: true },
      { width: 1024, height: 768, mobile: false },
      { width: 1280, height: 720, mobile: false }
    ]) {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: vp.width, height: vp.height, deviceScaleFactor: 2, mobile: vp.mobile,
        screenOrientation: { type: "landscapePrimary", angle: 90 }
      }, sessionId);
      /* v64 音效開關在遊戲選單裡。尺寸真的換好、選單展開動畫走完才量位置 */
      for (let i = 0; i < 50 && await evalJs("innerWidth") !== vp.width; i++) await new Promise((r) => setTimeout(r, 100));
      await evalJs("openMenu();menuPage('sys')"); await new Promise((r) => setTimeout(r, 600));
      const ui = await evalJs(`(() => {
        const b = document.getElementById("btnMute");
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const joy = document.getElementById("joyZone").getBoundingClientRect();
        const atk = document.getElementById("tAtk").getBoundingClientRect();
        const overlap = (a, c) => c.width > 0 && !(a.right <= c.left || a.left >= c.right || a.bottom <= c.top || a.top >= c.bottom);
        return {
          inViewport: r.width >= 40 && r.height >= 32 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
          clickable: hit === b || (hit && b.contains(hit)),
          overlapsControls: overlap(r, joy) || overlap(r, atk)
        };
      })()`);
      assert.equal(ui.inViewport, true, `btnMute must be visible in viewport at ${vp.width}x${vp.height}`);
      assert.equal(ui.clickable, true, `btnMute must be directly clickable at ${vp.width}x${vp.height}`);
      assert.equal(ui.overlapsControls, false, `btnMute must not block controls at ${vp.width}x${vp.height}`);
    }
  } finally {
    if (cdp) cdp.close();
    proc.kill("SIGKILL");
    srv.close();
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); // Chrome 子程序收尾要一點時間
  }
});
