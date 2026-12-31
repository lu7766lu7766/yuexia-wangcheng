#!/usr/bin/env node
/* tools/map-solve.cjs — 排大地圖格子的求解器（v95）。
   守則：出口方向一定跟大地圖一致。加房間、改缺口位置以後，用它找一組 Castle.check() 會過的格子。

   先把現在的地圖倒出來，再求解：
     node tools/map-solve.cjs dump map.json
     node tools/map-solve.cjs map.json pro-04
   常用選項：
     --mir=sort-r3,sort-r4            試試看把這幾間左右翻面（遊戲裡用 run-parts.js 的 mirrorRoom）
     --ov='{"sort-6.to-r3":{"x":925}}'  試試看改開口；"房間代號":{"width":3010} 是改房寬；"to":null 是拿掉
     --init='{"sort-9":[-7,-4,6]}'     從這組格子開始找
     --fix=ch1-fork,ch1-ante           這幾間不准動
     --runs=12 --iter=60000            找久一點
   印出 best 小於 1、沒有 ✗ 和「重疊」就是合法的一組，把最後一行抄進 castle-grid.js。
   找不到時多半是房間本身的缺口順序就跟地圖矛盾：先考慮翻面、把房間加寬、搬缺口，不要放寬規則。 */
const fs=require('fs'),path=require('path');
async function dump(out){
  const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),ROOT=path.join(__dirname,'..');
  const b=await chromium.launch({channel:'chrome'}),page=await b.newPage({serviceWorkers:'block'});
  await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='http://localhost')return r.abort();const f=path.join(ROOT,u.pathname==='/'?'index.html':u.pathname.slice(1));return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:404})});
  await page.goto('http://localhost');await page.waitForFunction(()=>preloadState.done);
  const map=await page.evaluate(()=>{const R={};for(const [zone,Z] of Object.entries(Castle.zones))for(const k of Object.keys(Z.rooms)){const d=Castle.roomDef(k);R[k]={zone,grid:d.grid,width:ZONES.rooms[k]?.width||d.width,ops:Castle.openings(k).map(({id,dir,to,at,x,y,pass,deep})=>({id,dir,to,at,x,y,pass,deep}))}}return R});
  fs.writeFileSync(out,JSON.stringify(map));console.log(Object.keys(map).length+' 間 → '+out);
  const errs=await page.evaluate(()=>Castle.check());console.log(errs.join('\n')||'Castle.check() 沒有問題');await b.close();
}
if(process.argv[2]==='dump'){dump(process.argv[3]);return}
const R=JSON.parse(fs.readFileSync(process.argv[2]));const zones=process.argv[3].split(',');
const arg=n=>(process.argv.find(a=>a.startsWith('--'+n+'='))||'').slice(n.length+3);
const ov=arg('ov')?JSON.parse(arg('ov')):{};const fix=(arg('fix')||'').split(',');
for(const m of (arg('mir')||'').split(',').filter(Boolean))for(const o of R[m].ops)if(Number.isFinite(o.x))o.x=R[m].width-o.x;
for(const [k,v] of Object.entries(ov)){const [r,o]=k.split('.');if(!o){Object.assign(R[r],v);continue}const op=R[r].ops.find(x=>x.id===o);if(!op){R[r].ops.push({id:o,...v});continue}Object.assign(op,v)}
const G={};for(const k in R){const g=R[k].grid;G[k]=[g.x,g.y,g.w,g.h]}
for(const [k,v] of Object.entries(JSON.parse(arg('init')||'{}')))G[k]=[v[0],v[1],v[2]||1,v[3]||1];
const mine=Object.keys(R).filter(k=>zones.includes(R[k].zone)&&!fix.includes(k)),set=new Set(mine),orig=JSON.parse(JSON.stringify(G));
const rel=[];for(const k in R)for(const o of R[k].ops){if(!o.to||!R[o.to]||!o.dir)continue;if(!set.has(k)&&!set.has(o.to))continue;const b=R[o.to].ops.find(p=>p.id===o.at);rel.push({k,o,t:o.to,b})}
const ax=(k,o)=>G[k][0]+o.x/(R[k].width||1170)*G[k][2];
const ovx=(a,b)=>Math.max(0,Math.max(a[0]-(b[0]+b[2]),b[0]-(a[0]+a[2]))),ovy=(a,b)=>Math.max(0,Math.max(a[1]-(b[1]+b[3]),b[1]-(a[1]+a[3])));
function cost(e){const a=G[e.k],b=G[e.t],d=e.o.dir;let c=0;
 const touch=(p,q)=>p<q?0:1+p-q;
 if(d==='right'||d==='left'){const gap=d==='right'?b[0]-a[0]-a[2]:a[0]-b[0]-b[2];const v=Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]);c+=Math.abs(gap)+(v>=1?0:1-v);if(e.o.pass==='boat')return 0;}
 else{const gap=d==='down'?b[1]-a[1]-a[3]:a[1]-b[1]-b[3];const v=Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]);c+=Math.abs(gap)+(v>=1?0:1-v);
  if(e.o.deep){return v>=1?0:1-v}
  if(e.o.pass&&Number.isFinite(e.o.x)){const at=ax(e.k,e.o);const out=Math.max(b[0]-.25-at,at-b[0]-b[2]-.25,0);if(out>1e-6)c+=.5+out;if(Number.isFinite(e.b?.x)){const df=Math.abs(at-ax(e.t,e.b));if(df>1)c+=.5+df-1}}}
 return c}
const all=Object.keys(R);
function total(){let c=0;for(const e of rel)c+=cost(e)*3;for(let i=0;i<mine.length;i++){const a=G[mine[i]];for(const k of all){if(k===mine[i]||set.has(k)&&k<mine[i])continue;const b=G[k];const w=Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]),h=Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]);if(w>0&&h>0)c+=2+Math.min(w,h)}
  const o=orig[mine[i]];const want=Math.max(1,Math.min(5,(R[mine[i]].width||1170)/1300));c+=.02*Math.abs(a[2]-want)+.03*(a[3]-1)+.004*(Math.abs(a[0]-o[0])+Math.abs(a[1]-o[1]))}
 return c}
const rnd=n=>Math.floor(Math.random()*n);let best=1e9,bg;
const adj={};for(const e of rel){(adj[e.k]??=new Set).add(e.t);(adj[e.t]??=new Set).add(e.k)}
for(let run=0;run<(+arg('runs')||10);run++){for(const k of mine)G[k]=[...(run%2&&bg?bg[k]:orig[k])];let cur=total();const N=+arg('iter')||60000;
 for(let i=0;i<N;i++){const T=1.5*Math.pow(1-i/N,2)+.005;const k=mine[rnd(mine.length)];let grp=[k];const m=rnd(6);
  if(m<2){/* 整群搬 */const s=new Set([k]);const n=1+rnd(mine.length);const q=[k];while(q.length&&s.size<n){const c=q.shift();for(const t of adj[c]||[])if(set.has(t)&&!s.has(t)&&s.size<n&&Math.random()<.7){s.add(t);q.push(t)}}grp=[...s]}
  const old=grp.map(g=>[...G[g]]);
  if(m<4){const dx=rnd(5)-2,dy=rnd(3)-1;for(const g of grp){G[g][0]+=dx;G[g][1]+=dy}}
  else if(m===4){const d=rnd(2)?1:-1;if(G[k][2]+d<1||G[k][2]+d>8)continue;G[k][2]+=d;if(rnd(2))G[k][0]-=d}
  else{const d=rnd(2)?1:-1;if(G[k][3]+d<1||G[k][3]+d>3)continue;G[k][3]+=d;if(rnd(2))G[k][1]-=d}
  const c=total();if(c<=cur||Math.random()<Math.exp((cur-c)/T)){cur=c;if(c<best){best=c;bg=JSON.parse(JSON.stringify(G))}}else grp.forEach((g,j)=>G[g]=old[j])}}
Object.assign(G,bg);console.log('best',best.toFixed(3));for(const e of rel){const c=cost(e);if(c>1e-6)console.log('  ✗',e.k+'.'+e.o.id,e.o.dir,e.t,c.toFixed(2),'x'+e.o.x,'w'+R[e.k].width,'對面x'+e.b?.x,'w'+R[e.t].width)}
for(let i=0;i<mine.length;i++)for(const k of all)if(k!==mine[i]){const a=G[mine[i]],b=G[k];if(Math.min(a[0]+a[2],b[0]+b[2])>Math.max(a[0],b[0])&&Math.min(a[1]+a[3],b[1]+b[3])>Math.max(a[1],b[1]))console.log('  重疊',mine[i],k)}
console.log(mine.map(k=>`"${k}":[${G[k].slice(0,G[k][3]>1?4:G[k][2]>1?4:2)}]`).join(','));
