/* 把每間房的目標／開場白在所有狀態下的文字問出來：遊戲狀態換成「問到什麼就兩邊都試」的假資料。
   裝進頁面後用 textStates.all()；傳入先前的結果可用同一組狀態重問（textStates.replay(old)）。 */
module.exports = page => page.evaluate(() => {
  let answers, asked;
  const ask = (key, options) => {
    if (!(key in answers)) { asked.push([key, options]); answers[key] = options[0]; }
    return answers[key];
  };
  const bool = key => ask(key, [false, true]);
  const list = name => new Proxy({}, { get: (_, p) => p === 'includes' ? x => bool(name + ':' + x)
    : p === 'some' ? f => [0].some(() => false) : p === 'length' ? ask(name + '.length', [0, 1, 3]) : p === 'push' ? () => 0 : undefined });
  const NUM = [null, 0, 1, 2, 3];
  const entry = key => new Proxy({}, { get: (_, f) => ask('pz:' + key + '.' + String(f), NUM) });
  const puzzle = () => new Proxy({}, { get: (_, k) => bool('pz:' + String(k)) ? entry(String(k)) : undefined });
  const world = () => ({ solved: list('solved'), keys: list('keys'), chests: list('chests'), seen: list('seen'), short: list('short'), puzzle: puzzle() });
  const room = () => ({
    get gateOpen() { return bool('gateOpen'); }, get ambushOn() { return bool('ambushOn'); }, get up() { return bool('up'); },
    zoneId: 'z', s: { hero: { get x() { return ask('hero.x', [0, 991, 1699, 1700, 1936, 2479, 2501, 2651, 3000]); } } },
    done: f => bool('done:' + f), routeDone: f => bool('route:' + f), opened: f => bool('opened:' + f), pickupGoal: () => '（拿能力）',
    thing: id => ({ isOpen: () => bool('open:' + id), slotLit: k => bool('lit:' + id + ':' + k) }), giant: { state: { on: { get latch_down() { return bool('latch_down'); } } } }
  });
  function stub() {
    const keep = [window.zoneWorld, window.zonePeek, window.abilityAvailable, window.useHint, Castle.world, Castle.gateStatus, SortBelts.load, Ch1Route.passed, S, window.isDesktop, MapRosterUI.hasOpened];
    window.zoneWorld = world; window.zonePeek = world; window.abilityAvailable = k => bool('ability:' + k); window.useHint = () => '（互動）';
    Castle.world = () => ({ zones: new Proxy({}, { get: () => world() }) });
    Castle.gateStatus = id => ({ open: bool('gate:' + id) });
    SortBelts.load = () => ({ settings: { get outlet() { return bool('outlet'); } } });
    Ch1Route.passed = () => bool('ch1passed');
    MapRosterUI.hasOpened = () => bool('roster');
    S = { ...S, lit: list('lit'), quest: new Proxy({}, { get: (_, k) => ({ get pass() { return bool('pass:' + String(k)); } }) }) };
    return () => { [window.zoneWorld, window.zonePeek, window.abilityAvailable, window.useHint, Castle.world, Castle.gateStatus, SortBelts.load, Ch1Route.passed, S, window.isDesktop, MapRosterUI.hasOpened] = keep; };
  }
  const FIELDS = ['goal', 'doneGoal', 'intro'];
  /* 從 seed 出發，問到新的問題就把其他答案也排進去 */
  function explore(fn, seed) {
    const out = [], todo = [seed];
    while (todo.length) {
      answers = { ...todo.pop() }; asked = [];
      const undo = stub();
      let text; try { text = fn(world(), room()); } finally { undo(); }
      out.push({ when: { ...answers }, text });
      const base = { ...answers };
      asked.forEach(([key, options], i) => {
        for (const v of options.slice(1)) {
          const next = { ...base }; next[key] = v;
          for (const [later] of asked.slice(i + 1)) delete next[later];
          todo.push(next);
        }
      });
      if (out.length > 5000) throw new Error('狀態太多');
    }
    return out;
  }
  const each = f => Object.entries(ZONES.rooms).flatMap(([key, d]) => FIELDS.filter(field => typeof d[field] === 'function').map(field => f(key, field, d[field])));
  window.textStates = {
    all: () => Object.fromEntries(each((key, field, fn) => [key + '.' + field, explore(fn, {})])),
    replay: old => {
      const bad = [];
      for (const [id, states] of Object.entries(old)) {
        const [key, field] = [id.slice(0, id.lastIndexOf('.')), id.slice(id.lastIndexOf('.') + 1)];
        const fn = ZONES.rooms[key]?.[field];
        if (typeof fn !== 'function') { bad.push(id + ' 不見了'); continue; }
        for (const s of states) for (const got of explore(fn, s.when)) if (got.text !== s.text) { bad.push(id + ' ' + JSON.stringify(got.when) + ' → ' + got.text + '（原本 ' + s.text + '）'); break; }
      }
      return bad;
    }
  };
});
