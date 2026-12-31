/* 三職業實戰比較：同一間房、同一組怪，機器人各打幾次，印出清光秒數與掉血（調職業數值時先跑這個，不憑感覺）。
   PLAYWRIGHT_MODULE=… arch -arm64 node tools/balance-bot.cjs <專案資料夾> [次數] [職業,逗號分開] [法師保持的距離，100＝被貼身] */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE),fs=require('fs'),path=require('path');const ROOT=process.argv[2],N=+process.argv[3]||6;
(async()=>{const b=await chromium.launch({channel:'chrome'});
await Promise.all((process.argv[4]||'builder,mechanic,appraiser').split(',').map(async job=>{const page=await(await b.newContext({viewport:{width:1280,height:720},serviceWorkers:'block'})).newPage();
page.on('pageerror',e=>console.log('ERR',job,e.message));page.on('dialog',d=>d.accept());
await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='http://localhost')return r.abort();const f=path.join(ROOT,decodeURIComponent(u.pathname==='/'?'index.html':u.pathname.slice(1)));return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:404})});
await page.goto('http://localhost/?w='+(process.argv[5]||390));await page.waitForFunction(()=>preloadState.done);
await page.evaluate(async job=>{await showSelect();S.tutorialDone=true;pickJob(job);startGame()},job);
await page.waitForFunction(()=>battleScene?.hero?.body?.blocked.down&&!enteringExplore);
await page.evaluate(()=>{Zones.enter('court','')});
await page.waitForFunction(()=>battleScene?.quest?.key==='court'&&battleScene.hero?.body?.blocked.down&&!enteringExplore,null,{timeout:90000});
const out=await page.evaluate(async N=>{phaserGame.loop.sleep();const s=battleScene,res=[];s.fxHitstop=()=>{};let now=s.time.now;const step=()=>{now=Math.max(now,s.time.now)+1000/60;phaserGame.step(now,1000/60)};
 s.readyFoes?.(['skeleton','imp','grimoire']);
 const WANT=+(new URLSearchParams(location.search).get('w')||390);const mage=S.job==='appraiser';let sum=0;const hh=s.hurtHero;s.hurtHero=function(d,...a){const h=this.hp;const r=hh.call(this,d,...a);sum+=Math.max(0,h-this.hp);this.hp=this.maxhp;return r};
 const groups=[['4 隻混合',[[820,'skeleton'],[900,'skeleton'],[980,'imp'],[1080,'grimoire']]],['肉盾 600 血單挑',[[820,'skeleton',0,'tank']]],['單挑骷髏',[[820,'skeleton']]]];
 for(const [name,defs] of groups){const t=[],d=[];for(let n=0;n<N;n++){for(const m of s.mobs.getChildren().slice())m.destroy();s.respawns=[];for(let i=0;i<60;i++)step();
  s.hero.setPosition(500,GROUND_Y-60).setVelocity(0,0);s.syncHeroBody();for(let i=0;i<40;i++)step();s.spawnMobs(defs.map(x=>x.slice(0,2)));if(defs[0][3])s.mobs.getChildren().slice(-1)[0].setData({hp:600,maxhp:600});s.hp=s.maxhp;s.mana=100;sum=0;const t0=s.time.now;let live;
  for(let i=0;i<60*60;i++){live=s.mobs.getChildren().filter(m=>m.body?.enable&&!m.getData('dead'));if(!live.length)break;
   const near=live.sort((a,b)=>Math.abs(a.x-s.hero.x)-Math.abs(b.x-s.hero.x))[0],gap=near.x-s.hero.x,g=Math.abs(gap),want=mage?WANT:100;
   if(g>want){BattleInput.axisX=Math.sign(gap)}else{BattleInput.axisX=0;if(Math.sign(gap)!==s.face&&g>4){s.face=Math.sign(gap)}s.attack(1)}step()}
  BattleInput.axisX=0;t.push(live.length?60:(s.time.now-t0)/1000);d.push(sum)}
  const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;res.push(`${name}：清光 ${avg(t).toFixed(1)} 秒、掉血 ${avg(d).toFixed(0)}／${s.maxhp}（${(avg(d)/s.maxhp*100).toFixed(0)}%）`)}
 return res},N);console.log(job,'\n  '+out.join('\n  '))}));await b.close()})();
