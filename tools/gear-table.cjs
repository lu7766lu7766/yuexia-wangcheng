/* 由 gear.js 產生 docs/裝備總表.md：node tools/gear-table.cjs（加 --check 只比對，不寫檔） */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), box = { document: {}, window: {} };
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(root, 'js/hero/gear.js'), 'utf8') + ';globalThis.out={GEAR,GEAR_SLOTS,GEAR_RARE,GEAR_SETS,LOOT,LOOT_MOBS,GUARD_THEME,LEGEND_ARM,lootTable,gearById}', box);
const { GEAR, GEAR_SLOTS, GEAR_RARE, GEAR_SETS, LOOT, LOOT_MOBS, GUARD_THEME, LEGEND_ARM, lootTable, gearById } = box.out;
const MOB = { skeleton: '骷髏兵', grimoire: '飛魔書', gargoyle: '石像鬼', imp: '信件小鬼', 'pro-01': '城門守衛', 'pro-02': '信使大廳守衛', 'pro-03': '地圖室守衛', 'pro-04': '分揀室守衛', 'pro-05': '回信室守衛', 'ch1-stack': '疊石庭守衛', 'ch1-frames': '懸門畫廊守衛', 'ch1-giant': '石巨人之廳守衛', boss: '迷途信使（獎勵戰）' };
const ROOM = { 'pro-01': '城門', 'pro-02': '信使大廳', 'pro-03': '地圖室', 'pro-04': '分揀室', 'pro-05': '回信室' };
const JOB = { builder: '攻城師', mechanic: '架構師', appraiser: '鑑定師' }, n = x => String(+x.toFixed(x < 2 ? 2 : 1)), rare = g => GEAR_RARE[g.rare].name;
const pct = (kind, g, elite) => lootTable(kind, { job: g.job || 'builder', elite }).find(e => e.g === g)?.pct || 0;
/* 守衛只打得到一次，專屬傳說第一次打贏就給；信使獎勵戰照機率 */
const relic = (k, g) => g.drop && g.drop !== LEGEND_ARM && g.drop[k];
const where = g => g.base ? '一開始就有' : g.room ? `第一次完成「${ROOM[g.room]}」` : g.how ? g.how :
  [...LOOT_MOBS.map(m => [m, pct(m, g)]).filter(x => x[1]).map(([m, p]) => `${MOB[m]} ${n(p)}%`),
   ...Object.keys(GUARD_THEME).filter(k => k !== 'boss' && relic(k, g)).map(k => `第一次打贏${MOB[k]}必得`),
   ...[pct('boss', g)].filter(Boolean).map(p => `${MOB.boss} ${n(p)}%`)].join('、');
let md = `# 裝備總表（共 ${GEAR.length} 件）

> 這份表由 \`tools/gear-table.cjs\` 從 \`gear.js\` 產生，遊戲實際掉落讀的是同一份資料。要改裝備或機率，改 \`gear.js\` 再重新產生。

## 規則
- **裝備頁只顯示已經打到的裝備**，下方寫「已收集幾件／共幾件」。教師版的測試模式才會全部顯示。
- **一般怪**：每次擊倒擲一次，最多掉一件；表上的百分比就是那件裝備的機率。連續 ${LOOT.pity} 隻都沒掉，下一隻必掉。
- **其他職業的武器**也會掉，機率是自己職業的四分之一，換職業時用得到。
- **菁英怪掉寶機率 ${LOOT.elite.reduce((a, b) => a + b, 0)}%**：精良 ${LOOT.elite[1]}%、稀有 ${LOOT.elite[2]}%、傳說武器 ${LOOT.elite[3]}%。
- **關卡守衛只打得到一次**：第一次打贏就給那個守衛專屬的一件傳說（不用碰運氣），之後守衛倒在原地，不能重複刷。信使獎勵戰必掉一件：稀有 ${LOOT.guard[2]}%、傳說武器 ${LOOT.guard[3]}%、守衛專屬傳說各 4%。
- 保底、菁英與守衛掉寶時，四次有三次會優先給還沒有的。「掉寶機率 ×」的裝備只放大一般怪，加起來最多 ×${(1 + LOOT.luck).toFixed(1)}。
- **第 1 章（石骨迴廊）**：三關守衛打贏時，各固定送兩件稀有，再加守衛專屬的一件傳說。迷途信使不送第 1 章裝備；沒打贏過那一關，它的傳說也鍛造不出來。
- **重複的裝備變成鍛造碎片**：精良 ${LOOT.scrap[1]}、稀有 ${LOOT.scrap[2]}、傳說 ${LOOT.scrap[3]} 片。用 ${LOOT.craft[1]} 片可以鍛造一件該部位還沒有的裝備，做出來才知道是哪件；只剩傳說時要 ${LOOT.craft[3]} 片（守衛專屬傳說也做得出來，給一直沒掉到的人保底）。
- **淬鍊**（v97）：手上有的裝備可以花碎片淬鍊到 +1（8 片）、+2（再 20 片），每一階好處加強 15%、壞處不變；序章最多 +1，打贏第 1 章任一守衛後開放 +2。第 1 章的怪與守衛給的碎片加倍。只有掉寶機率的裝備和基本裝備沒得淬鍊。
- **迷途信使封印戰**：前兩個階段各送一件稀有、最後送一件傳說，優先給自己職業還沒有的武器；都有了改送碎片（3、3、8 片）。
- **怪物復活**：換地圖再回來，全部復活（菁英怪 60 秒內回來先變成普通的那一種，不能一直進出門刷；燭台也要等 60 秒）；待在同一張地圖，要過 60 秒而且在畫面外才會補一隻，不會補菁英怪。
- 新手練習不掉寶。裝備只影響戰鬥，不影響答題、課堂 EXP 與 Boss 階段扣血。

## 每種怪掉什麼
| 怪物 | 一次擊倒掉寶的機率 | 掉落清單（以攻城師為例） |
|---|---|---|
`;
for (const k of LOOT_MOBS) { const t = lootTable(k, { job: 'builder' }); md += `| ${MOB[k]} | ${n(t.reduce((a, e) => a + e.pct, 0))}% | ${t.filter(e => !e.g.job || e.g.job === 'builder').sort((a, b) => b.pct - a.pct).map(e => `${e.g.name} ${n(e.pct)}%`).join('、')} |\n`; }
for (const k of Object.keys(GUARD_THEME)) {
  const own = GEAR.filter(g => relic(k, g)), boss = k === 'boss';
  md += `| ${MOB[k]} | 必掉${boss ? '' : '（只有第一次）'} | 專屬：${own.map(g => boss ? `${g.name} ${n(g.drop[k])}%` : g.name).join('、')}${boss ? '；其餘是各種怪的稀有裝備與傳說武器' : ''} |\n`;
}
for (const [slot, label] of GEAR_SLOTS) {
  md += `\n## ${label}\n| 名稱 | 稀有度 |${slot === 'weapon' ? ' 職業 |' : ''} 效果 | 代價 | 從哪裡來 |\n|---|---|${slot === 'weapon' ? '---|' : ''}---|---|---|\n`;
  for (const g of GEAR.filter(x => x.slot === slot)) md += `| ${g.name} | ${rare(g)} |${g.job ? ` ${JOB[g.job]} |` : ''} ${g.good} | ${g.bad || '—'} | ${where(g)} |\n`;
}
md += '\n## 套裝（兩件一起穿）\n| 套裝 | 需要 | 加成 |\n|---|---|---|\n' + GEAR_SETS.map(s => `| ${s.name} | ${s.need.map(i => gearById(i).name).join('＋')} | ${s.desc} |`).join('\n') + '\n';
const file = path.join(root, 'docs', '裝備總表.md');
if (process.argv.includes('--check')) { const same = fs.existsSync(file) && fs.readFileSync(file, 'utf8') === md; console.log(same ? '一致' : '不一致，請重新產生'); process.exit(same ? 0 : 1); }
fs.writeFileSync(file, md); console.log(GEAR.length, '件');
