// 門牌同步實測：node tests/doors.test.js（需 playwright，可用 PLAYWRIGHT_MODULE 指定）
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.join(__dirname,'..');
const ok=(c,m)=>{if(!c){console.error('FAIL',m);process.exitCode=1;throw new Error(m)}console.log('ok',m)};
(async()=>{const url='http://localhost/';
 const br=await chromium.launch({channel:'chrome'});const pg=await br.newPage({serviceWorkers:'block'});const errs=[];
 await pg.route('**/*',route=>{
   const req=new URL(route.request().url());
   if(req.origin!=='http://localhost')return route.abort();
   return route.fulfill({path:path.join(root,req.pathname==='/'?'index.html':req.pathname)});
 });
 pg.on('pageerror',e=>errs.push(String(e)));
 await pg.goto(url);await pg.evaluate(()=>{localStorage.clear()});await pg.reload();
 await pg.evaluate(()=>startGame());
 await pg.waitForFunction(()=>phaserGame&&phaserGame.scene.getScene('Explore')&&phaserGame.scene.getScene('Explore').doorSprites,null,{timeout:30000});
 const snap=()=>pg.evaluate(()=>{const sc=phaserGame.scene.getScene('Explore');return sc.doorSprites.map(d=>({id:d.id,tex:d.dm.texture.key,label:d.label.text,color:d.label.style.color,sub:d.sub.text,glow:!!d.glow}))});
 const tweens=()=>pg.evaluate(()=>phaserGame.scene.getScene('Explore').tweens.getTweens().length);
 let s=await snap();ok(s[0].tex==='door'&&!s[0].glow&&!s[1].label.includes('完成')&&s[1].label.startsWith('🔒'),'初始：pro-01 未亮、pro-02 鎖定');
 // 完成房間（問答）返回探索
 const finish=id=>pg.evaluate(id=>{pauseExplore();currentRoom=ROOMS.find(r=>r.id===id);finishRoom(false)},id);
 const posBefore=await pg.evaluate(()=>({x:phaserGame.scene.getScene('Explore').hero.x,hp:battleScene.hp}));
 await finish('pro-01');await pg.waitForTimeout(400);
 s=await snap();const t1=await tweens();
 ok(s[0].tex==='door-lit'&&s[0].glow&&s[0].label.includes('完成')&&s[0].color==='#f3d27a','pro-01 立即亮：貼圖/字色/標題/發光');
 ok(!s[1].label.includes('🔒')&&s[1].sub===(await pg.evaluate(()=>ROOMS[1].topic)),'pro-02 解鎖：鎖頭移除、副標改主題');
 await pg.waitForTimeout(100);
 // 重複完成不重建動畫
 await finish('pro-01');await pg.waitForTimeout(300);const t2=await tweens();
 ok(t1===t2,'重複完成不增加 tween（'+t1+'→'+t2+'）');
 const same=await pg.evaluate(()=>{const sc=phaserGame.scene.getScene('Explore');return sc.scene.isActive()||sc.scene.isPaused()});ok(same,'場景仍存在未重啟');
 const posAfter=await pg.evaluate(()=>({x:phaserGame.scene.getScene('Explore').hero.x}));
 ok(Math.abs(posAfter.x-posBefore.x)<5,'玩家位置未變');
 for(const id of ['pro-02','pro-03','pro-04']){await finish(id)}
 s=await snap();ok(!s[5].label.includes('已開啟'),'Boss 在第五間前仍鎖');
 await finish('pro-05');await pg.evaluate(()=>closeTools());await pg.waitForTimeout(400);
 s=await snap();const b=s[5];
 ok(b.tex==='door-lit'&&b.glow&&b.label.includes('已開啟')&&!b.label.includes('🔒')&&b.sub==='全班封印戰','Boss 解鎖：貼圖/標題/副標/發光');
 ok(s.slice(0,5).every(d=>d.glow&&d.tex==='door-lit'),'五間房皆亮');
 ok(errs.length===0,'無頁面錯誤 '+errs.join(';'));
 await br.close();console.log('ALL PASS')})().catch(e=>{console.error(e);process.exit(1)});
