/* 線上存檔測試用的假雲端：假的 Google 登入頁、假的登入元件（攔截 gstatic）、記在記憶體裡的資料庫。
   版次與欄位規則照 tools/cloud/firestore.rules。所有外部網址都在這裡接住或擋掉，測試不會連到任何真正的服務。 */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..', '..'), ORIGIN = 'http://localhost';

const APP = 'export const initializeApp = config => ({ config });';
const AUTH = `
export const browserSessionPersistence = 'session', indexedDBLocalPersistence = 'local', browserLocalPersistence = 'local';
export function initializeAuth(app, { persistence }) {
  const store = persistence[0] === 'session' ? sessionStorage : localStorage;
  return window.__auth = { currentUser: null, store, listeners: [], async authStateReady() { this.currentUser = JSON.parse(store.getItem('fake-auth')); } };
}
export class OAuthProvider { constructor(id) { this.id = id; } credential(x) { return x; } }
const tell = auth => auth.listeners.forEach(f => f(auth.currentUser));
export async function signInWithCredential(auth, { idToken, rawNonce }) {
  if (!navigator.onLine) throw { code: 'auth/network-request-failed' };
  const p = JSON.parse(atob(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawNonce)))].map(b => b.toString(16).padStart(2, '0')).join('');
  if (hash !== p.nonce) throw { code: 'auth/invalid-credential' };
  auth.currentUser = { uid: p.sub, email: p.email, displayName: p.name };
  auth.store.setItem('fake-auth', JSON.stringify(auth.currentUser)); tell(auth);
}
export function onAuthStateChanged(auth, f) { auth.listeners.push(f); queueMicrotask(() => f(auth.currentUser)); }
export async function signOut(auth) { auth.currentUser = null; auth.store.removeItem('fake-auth'); tell(auth); }`;
const STORE = `
async function call(body) {
  if (!navigator.onLine) throw { code: 'unavailable' };
  const r = await (await fetch('/__cloud', { method: 'POST', body: JSON.stringify({ ...body, auth: window.__auth.currentUser }) })).json();
  if (r.error) throw { code: r.error };
  return r;
}
const snap = r => ({ id: r.id, exists: () => r.data !== null, data: () => r.data && { ...r.data, at: { toMillis: () => r.data.at } } });
export const getFirestore = () => ({});
export const collection = (db, col) => ({ col });
export const doc = (db, col, id) => ({ col, id });
export const serverTimestamp = () => '__now__';
export const getDocFromServer = async ref => snap(await call({ op: 'get', ...ref }));
export const getDocsFromServer = async ref => ({ docs: (await call({ op: 'list', ...ref })).docs.map(snap) });
export async function runTransaction(db, fn) {
  for (let i = 0; i < 5; i++) {
    const reads = [], writes = [];
    await fn({ get: async ref => { const r = await call({ op: 'get', ...ref }); reads.push({ ...ref, v: r.v }); return snap(r); }, set: (ref, value) => writes.push({ ...ref, value }) });
    if (!(await call({ op: 'commit', reads, writes })).retry) return;
  }
  throw { code: 'aborted' };
}
export function writeBatch() {
  const writes = [];
  return { delete: ref => writes.push({ ...ref, value: null }), commit: () => call({ op: 'commit', reads: [], writes }) };
}`;

const isMap = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v, most) => typeof v === 'string' && v.length <= most;
const count = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;
const within = (d, all, need) => Object.keys(d).every(k => all.includes(k)) && need.every(k => k in d);
const SAVE = ['n', 'run', 'rev', 'at', 'ver', 'sum', 'data'];
/* 和 firestore.rules 同一套條件 */
function allowed(col, id, value, old, auth) {
  if (!auth || auth.uid !== id) return false;
  if (!['saves', 'players'].includes(col)) return false;
  if (value === null) return true;
  const d = value;
  if (col === 'saves') return within(d, SAVE, SAVE) && count(d.n, 1e8) && d.n === (old ? old.n + 1 : 1) && text(d.run, 64) && text(d.rev, 64) && text(d.ver, 16)
    && d.at === '__now__' && isMap(d.sum) && Object.keys(d.sum).length <= 12 && text(d.data, 400000);
  if (col === 'players') return within(d, ['cls', 'seat', 'name', 'email', 'at', 'ver', 'stats', 'days'], ['cls', 'seat', 'email', 'at', 'stats'])
    && /^[0-9A-Za-z]{1,6}$/.test(d.cls) && count(d.seat, 99) && d.email === auth.email && (!('name' in d) || text(d.name, 60)) && (!('ver' in d) || text(d.ver, 16))
    && d.at === '__now__' && isMap(d.stats) && Object.keys(d.stats).length <= 24 && (!('days' in d) || isMap(d.days) && Object.keys(d.days).length <= 400);
  return false;
}

/* 一個「雲端」：好幾台裝置共用 */
function fakeCloud() {
  const docs = {}, refused = [], writes = [], reads = [];
  const world = {
    docs, refused, writes, reads, quota: false, listError: '', adminError: '',
    save: uid => docs['saves/' + uid]?.data || null,
    player: uid => docs['players/' + uid]?.data || null,
    record: uid => JSON.parse(world.save(uid).data),
    handle(body) {
      const mine = !!body.auth && body.auth.uid === body.id;
      const teacher = !!body.auth && docs['admins/' + body.auth.uid]?.data != null;
      if (body.op === 'list') {
        reads.push('list:' + body.col);
        if (body.col !== 'players' || !teacher) return { error: 'permission-denied' };
        if (world.listError) return { error: world.listError };
        return { docs: Object.entries(docs).filter(([key, d]) => key.startsWith('players/') && d.data != null)
          .map(([key, d]) => ({ id: key.slice('players/'.length), data: d.data })) };
      }
      if (body.op === 'get') {
        reads.push('get:' + body.col);
        if (!(['saves', 'admins'].includes(body.col) && mine || body.col === 'players' && (mine || teacher))) return { error: 'permission-denied' };
        if (body.col === 'admins' && world.adminError) return { error: world.adminError };
        const d = docs[body.col + '/' + body.id];
        return { data: d?.data ?? null, v: d?.v ?? 0 };
      }
      if (world.quota) return { error: 'resource-exhausted' };
      if (body.reads.some(r => (docs[r.col + '/' + r.id]?.v ?? 0) !== r.v)) return { retry: true };
      for (const w of body.writes) if (!allowed(w.col, w.id, w.value, docs[w.col + '/' + w.id]?.data, body.auth)) { refused.push(w.col + '/' + w.id); return { error: 'permission-denied' }; }
      for (const w of body.writes) {
        const key = w.col + '/' + w.id;
        writes.push(key);
        docs[key] = { v: (docs[key]?.v ?? 0) + 1, data: w.value && { ...w.value, at: Date.now() } };
      }
      return {};
    }
  };
  return world;
}

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
/* 一台裝置（一個瀏覽器環境）。who＝在 Google 頁面上選的帳號；google＝'ok' | 'deny' | 'badstate' */
async function device(browser, world, options = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, ...options });
  const dev = { ctx, local: [], who: { sub: 'stu-a', email: 'student-a@example.test', name: 'Student A' }, google: 'ok', hold: null, outside: [], google_urls: [], tokens: [], errors: [], logs: [] };
  await ctx.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === ORIGIN) {
      if (url.pathname === '/__cloud') {
        const body = JSON.parse(route.request().postData()), json = world.handle(body);
        if (body.op === 'commit') await dev.hold; /* hold＝一個 Promise：已經寫到線上、但這台要等它完成才收到回應 */
        return route.fulfill({ json });
      }
      dev.local.push(url.pathname);
      const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
      return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
    }
    if (url.hostname === 'docs.google.com') return route.abort(); /* 遊戲本來就有的「關卡開關」試算表，跟線上存檔無關：擋掉、不算 */
    dev.outside.push(url.href);
    const module = url.href.match(/^https:\/\/www\.gstatic\.com\/firebasejs\/13\.5\.1\/firebase-(app|auth|firestore)\.js$/);
    if (module && dev.noSdk) return route.abort(); /* 登入元件載不到 */
    if (module) return route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: { app: APP, auth: AUTH, firestore: STORE }[module[1]] });
    if (url.origin === 'https://accounts.google.com') {
      dev.google_urls.push(url);
      const q = url.searchParams, state = dev.google === 'badstate' ? 'someone-else' : q.get('state');
      const token = b64({ alg: 'none' }) + '.' + b64({ ...dev.who, nonce: q.get('nonce') }) + '.sig' + crypto.randomBytes(8).toString('hex');
      dev.tokens.push(token);
      const hash = dev.google === 'deny' ? { error: 'access_denied', state } : { id_token: token, state };
      return route.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(q.get('redirect_uri') + '#' + new URLSearchParams(hash))})</script>` });
    }
    return route.abort();
  });
  dev.open = async (where = '/') => {
    const page = await ctx.newPage();
    page.on('pageerror', e => dev.errors.push(e.message));
    page.on('console', m => dev.logs.push(m.text()));
    page.on('dialog', d => d.accept());
    await page.goto(ORIGIN + where);
    await settle(page);
    return page;
  };
  return dev;
}
/* 進到網頁（或從 Google 跳回來）之後：等載好、關掉測試開關與會自己冒出來的旁白 */
async function settle(page) {
  await page.waitForFunction(() => typeof preloadState !== 'undefined' && preloadState.done && document.readyState === 'complete');
  await page.evaluate(() => { TRIAL.on = AIR_JUMP.trial = false; FOES.off = true; Lantern.off = true; StoryBeats.off = true; });
}
const ready = page => page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.quest?.key && !battleScene.quest.busy && !enteringExplore && battleScene.hero?.body.blocked.down, null, { timeout: 40000 });
async function play(page) {
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await ready(page);
}
const view = (page, name) => page.waitForSelector(`#cloudPanel:not(.hidden) #cloudBody[data-view="${name}"]`, { timeout: 20000 });
const press = (page, act) => page.click(`#cloudBody button[data-act="${act}"]`);
const status = (page, want) => page.waitForFunction(w => typeof Cloud !== 'undefined' && Cloud.status() === w, want, { timeout: 20000 });
/* 認出是老師帳號，而且這次同步做完了 */
const teacher = page => page.waitForFunction(() => typeof Teacher !== 'undefined' && Teacher.is() && !['wait', 'load'].includes(Cloud.status()), null, { timeout: 20000 });
const closed = page => page.waitForSelector('#cloudPanel', { state: 'hidden' });
/* 按下登入（從主選單右上角的 Google 圖示進去），走完假的 Google 再回來 */
async function signIn(page, { shared = false } = {}) {
  if (await page.locator('#scr-title').isVisible()) await page.click('#btnCloudIco');
  else await page.evaluate(() => CloudEntry.open());
  await view(page, 'login');
  if (shared) await page.check('#cloudShared');
  await Promise.all([page.waitForEvent('framenavigated', f => f.url().startsWith(ORIGIN) && f === page.mainFrame()), press(page, 'login')]);
  await page.waitForURL(url => url.origin === ORIGIN && !url.hash.includes('id_token') && !url.hash.includes('error'));
  await settle(page);
}
async function fillProfile(page, cls = '101', seat = '7') {
  await view(page, 'profile');
  await page.fill('#cloudCls', cls); await page.fill('#cloudSeat', seat);
  await press(page, 'ok'); await closed(page);
}
/* 玩出一點新進度：城門多解開一個機關（名字要是城門真的有的，讀回來才不會被檢查丟掉） */
const earn = (page, name) => page.evaluate(k => { const w = zoneWorld('pro-01'); if (!w.solved.includes(k)) w.solved.push(k); flushAuto(); }, name);
const keys = state => state.classes[state.cls]?.castle?.zones?.['pro-01']?.solved || [];
const autoKeys = page => page.evaluate(() => { const a = readAuto(); return a ? a.data.classes[a.data.cls]?.castle?.zones?.['pro-01']?.solved || [] : null; });
const slotKeys = page => page.evaluate(() => readSlots().filter(Boolean).map(s => ({ note: s.note, keys: s.data.classes[s.data.cls]?.castle?.zones?.['pro-01']?.solved || [] })));
/* 每條測試收尾：頁面沒有錯、憑證沒有寫到任何看得到的地方、沒有連到假的以外的地方 */
async function clean(dev) {
  assert.deepEqual(dev.errors, []);
  for (const page of dev.ctx.pages()) {
    const kept = await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), location.href]));
    for (const token of dev.tokens) {
      assert.ok(!kept.includes(token) && !kept.includes(token.split('.')[1]), '憑證不可以留在網址或儲存空間');
      assert.ok(!dev.logs.some(l => l.includes(token) || l.includes(token.split('.')[1])), '憑證不可以印出來');
    }
  }
  assert.deepEqual(dev.outside.filter(u => !/^https:\/\/(www\.gstatic\.com\/firebasejs\/13\.5\.1\/|accounts\.google\.com\/)/.test(u)), []);
}

module.exports = { ORIGIN, fakeCloud, allowed, device, settle, ready, play, view, press, status, teacher, closed, signIn, fillProfile, earn, keys, autoKeys, slotKeys, clean };
