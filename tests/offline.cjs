const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

test('首頁資源、遊戲、預快取與離線首頁的版號一致',()=>{
  const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  const sw=read('sw.js'),html=read('index.html');
  const current=sw.match(/CACHE_PREFIX \+ "([\d.]+)"/)[1];
  assert.equal(read('js/core/game.js').match(/const GAME_VERSION="([\d.]+)"/)[1],current);
  for(const source of [html,sw]){
    const versions=Array.from(source.matchAll(/\?v=([\d.]+)/g),match=>match[1]);
    assert.deepEqual([...new Set(versions)],[current]);
  }
  assert.ok(sw.includes('cache.match("index.html?v='+current+'")'));
  assert.ok(sw.includes('"js/story/lesson.js?v='+current+'"'),'sw.js PRECACHE 必須包含 lesson.js');
  /* 首頁載入的每支程式都要預先快取，而且連網時先拿新的；漏掉會新舊混用 */
  const fresh=new RegExp(sw.match(/if \(\/(.+)\/\.test\(url\.pathname\)\)/g).map(m=>m.slice(5,m.lastIndexOf('/.test'))).find(m=>m.includes('lesson')));
  for(const [,file] of html.matchAll(/<script[^>]* src="([\w/-]+\.js)\?v=/g)){
    assert.ok(sw.includes('"'+file+'?v='+current+'"'),'預先快取缺 '+file);
    assert.ok(fresh.test('/'+file),'網路優先缺 '+file);
  }
  assert.ok(html.includes('src="js/story/lesson.js?v='+current+'"'),'index.html 必須載入同版號 lesson.js');
});

const root=path.resolve(__dirname,'..');
const mime={'.json':'application/json','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png',
  '.webmanifest':'application/manifest+json','.html':'text/html','.mp3':'audio/mpeg','.wav':'audio/wav','.svg':'image/svg+xml','.woff2':'font/woff2','.txt':'text/plain'};
const current=fs.readFileSync(path.join(root,'sw.js'),'utf8').match(/CACHE_PREFIX \+ "([\d.]+)"/)[1];

async function serveGame(t,{missing=()=>false,transform=(_file,bytes)=>bytes}={}){
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
    const name=path.join(root,file),ext=path.extname(file);
    if(missing(file)||!mime[ext]||!fs.existsSync(name)){
      res.writeHead(404);res.end();return;
    }
    res.writeHead(200,{'Content-Type':mime[ext],'Cache-Control':'no-store'});
    res.end(transform(file,fs.readFileSync(name)));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  return 'http://127.0.0.1:'+server.address().port+'/';
}

test('男女聚氣圖回傳 404 時，Service Worker 仍安裝啟用且首頁可離線載入', {timeout:120000}, async t=>{
  const missing=new Set();
  const base=await serveGame(t,{missing:file=>{
    if(!/^assets\/hd65\/hero-appraiser-[mf]-charge\.webp$/.test(file))return false;
    missing.add(file);
    return true;
  }});
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const ctx=await browser.newContext(); await ctx.route('https://docs.google.com/**',r=>r.fulfill({contentType:'text/csv',body:''})); /* 測試不連真的試算表 */ const page=await ctx.newPage();
  await page.goto(base);
  await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated'&&preloadState.done);
  /* v82 聚氣圖不在必載清單：「下載全部」才會抓到它，缺了只回報未完成 */
  await page.evaluate(()=>openSettings());
  await page.click('#setTabScreen'); /* v94 設定分頁：下載全部在「畫面」 */
  await page.click('#downloadOffline');
  await page.waitForFunction(()=>/有素材未下載/.test(document.getElementById('downloadProgress').textContent),null,{timeout:90000});
  await page.evaluate(()=>closeSettings());
  assert.deepEqual([...missing].sort(),[
    'assets/hd65/hero-appraiser-f-charge.webp',
    'assets/hd65/hero-appraiser-m-charge.webp'
  ]);
  assert.deepEqual(await page.evaluate(()=>caches.keys()),['yuexia-v'+current+'-core']);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForFunction(()=>preloadState.done);
  assert.equal(await page.evaluate(()=>GAME_VERSION),current);
});

test('更新缺教材時仍可離線啟動舊版，成功接管後保留分班存檔與靜音', {timeout:120000}, async t=>{
  const old=String(+current-1);
  let version=old,broken=false,edited=false;
  const base=await serveGame(t,{
    missing:file=>broken&&file==='js/story/prologue.js',
    transform:(file,bytes)=>{
      if(['sw.js','index.html','js/core/game.js'].includes(file)){
        return bytes.toString().replaceAll('?v='+current,'?v='+version)
          .replace('const GAME_VERSION="'+current+'"','const GAME_VERSION="'+version+'"')
          .replace('CACHE_PREFIX + "'+current+'"','CACHE_PREFIX + "'+version+'"');
      }
      return edited&&file==='js/story/prologue.js'?bytes.toString().replace('分隊（','課前活動（'):bytes;
    }
  });
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const ctx=await browser.newContext(); await ctx.route('https://docs.google.com/**',r=>r.fulfill({contentType:'text/csv',body:''})); /* 測試不連真的試算表 */ const page=await ctx.newPage();
  await page.goto(base);
  await page.waitForFunction(()=>navigator.serviceWorker.controller&&preloadState.done);
  assert.equal(await page.isVisible('#updateNotice'),false);
  await page.evaluate(()=>{
    localStorage.setItem('wangcheng',JSON.stringify({cls:'203',job:'engineer',gender:'男版',started:true,
      exp:{3:9},lit:['pro-01','pro-02'],clues:['線索'],boss:100,seatMin:1,seatMax:32}));
    localStorage.setItem('wangcheng-muted','1');
    window.stillHere=true;
  });
  const update=()=>page.evaluate(async()=>{
    const reg=await navigator.serviceWorker.ready;
    let seen=false;
    const state=new Promise(resolve=>{
      const watch=worker=>{seen=true;worker.addEventListener('statechange',()=>{
        if(['activated','redundant'].includes(worker.state))resolve(worker.state);
      })};
      /* 瀏覽器可能已搶先自己開始更新，這時不會再有 updatefound */
      const running=reg.installing||reg.waiting;
      if(running)watch(running);
      else reg.addEventListener('updatefound',()=>watch(reg.installing),{once:true});
    });
    await reg.update();
    await new Promise(r=>setTimeout(r,1000));
    return seen?state:reg.active.state; /* 沒有新的安裝＝掛監聽前就更新完了，快取名稱由後面的斷言把關 */
  });
  const keys=()=>page.evaluate(()=>caches.keys());
  const snapshot=()=>page.evaluate(()=>[S.cls,S.job,S.exp,S.lit,S.clues,S.seatMax,muted]);
  const expected=['203','mechanic',{'3':9},['pro-01','pro-02'],['線索'],32,true];
  version=current;broken=true;
  assert.equal(await update(),'redundant');
  assert.deepEqual(await keys(),['yuexia-v'+old+'-core']);
  assert.equal(await page.evaluate(()=>window.stillHere),true);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForFunction(()=>preloadState.done);
  await page.click('#btnLoad'); await page.click('#slotList .slot'); /* v70 舊的自動存檔已搬進第一格 */
  await page.waitForFunction(()=>battleScene?.hero?.body.blocked.down);
  assert.deepEqual(await snapshot(),expected);
  await page.evaluate(()=>{backToTitle();window.stillHere=true});
  await ctx.setOffline(false);broken=false;
  /* 缺檔期間瀏覽器自動開始的那一輪可能這時才失敗收尾；檔案補齊後再更新一次就要成功 */
  let state=await update();
  if(state==='redundant')state=await update();
  assert.equal(state,'activated');
  assert.equal(await page.evaluate(()=>window.stillHere),true);
  assert.deepEqual(await keys(),['yuexia-v'+current+'-core']);
  /* v82 沒用到的舊圖不再隨安裝抓下來，按「下載全部」才補齊 */
  await page.evaluate(()=>openSettings());
  await page.click('#setTabScreen'); /* v94 設定分頁：下載全部在「畫面」 */
  await page.click('#downloadOffline');
  await page.waitForFunction(()=>/下載完成/.test(document.getElementById('downloadProgress').textContent),null,{timeout:90000});
  await page.evaluate(()=>closeSettings());
  edited=true;
  await page.goto(base+'?mode=student&room=pro-01');
  assert.match(await page.textContent('#scr-student'),/課前活動/);
  await ctx.setOffline(true);
  await page.reload();
  assert.match(await page.textContent('#scr-student'),/課前活動/);
  await page.goto(base);
  await page.waitForFunction(()=>preloadState.done);
  assert.equal(await page.evaluate(()=>GAME_VERSION),current);
  assert.equal(await page.isVisible('#updateNotice'),false);
  assert.equal(await page.evaluate(async()=>{
    const res=await caches.match('assets/sprites2/boss-messenger.png');
    return res?.ok && res.headers.get('content-type')==='image/png' && (await res.blob()).size>0;
  }),true);
  await page.click('#btnContinue');
  await page.waitForFunction(()=>battleScene?.hero?.body.blocked.down);
  assert.deepEqual(await snapshot(),expected);
  assert.deepEqual(await page.evaluate(()=>battleScene.missing),[]);
});

test('真實 v41 升級到本版：舊 service worker 還在服務時六個角色待機都正常，新版接管後離線也正常', {timeout:180000}, async t=>{
  const {execFileSync}=require('node:child_process'),os=require('node:os');
  const release='078831d',git=args=>execFileSync('git',args,{cwd:root,maxBuffer:1<<28});
  /* 舊 SW 對圖片只認路徑：已上線的圖不得同路徑換內容（排除 v43 僅正名 game 欄位的 3 份中繼 json） */
  assert.equal(git(['diff','--name-only','--diff-filter=MT',release,'--','assets',':!assets/sprites/atlas.json',':!assets/sprites2/atlas.json',':!assets/sprites2/fx-atlas.json']).toString(),'','換圖要換路徑');
  const old=fs.mkdtempSync(path.join(os.tmpdir(),'yuexia-v41-'));
  t.after(()=>fs.rmSync(old,{recursive:true,force:true}));
  execFileSync('tar',['-x','-C',old],{input:git(['archive',release,'index.html','game.js','sw.js','pwa.js','prologue.js','style.css','manifest.webmanifest','assets'])});
  /* 這張圖舊 SW 有快取，只有新 SW 安裝時才會連網抓；扣住它，新版就停在「尚未接管」
     v87：原本扣 corridor-far，首次載入瘦身後它不在必載清單了，改扣一樣在必載清單裡的圖；v98.2 拿掉裁錯的愛心圖，改扣石板紋 */
  let from=old,open_,held=0;
  const gate=new Promise(resolve=>{open_=resolve});
  const server=http.createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),file=url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(from===root&&file==='assets/hd13/ui-stone.webp'){held++;await gate}
    const name=path.join(from,file);
    if(!mime[path.extname(file)]||!fs.existsSync(name)){res.writeHead(404);res.end();return}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'});
    res.end(fs.readFileSync(name));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{open_();server.closeAllConnections();server.close()});
  const base='http://127.0.0.1:'+server.address().port+'/';
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const ctx=await browser.newContext(); await ctx.route('https://docs.google.com/**',r=>r.fulfill({contentType:'text/csv',body:''})); /* 測試不連真的試算表 */ const page=await ctx.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base);
  await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated'&&preloadState.done);
  assert.equal(await page.evaluate(()=>GAME_VERSION),'41');
  const idle=async()=>{
    await page.evaluate(()=>{S.tutorialDone=true;FOES.off=false});
    const out=[];
    for(const job of ['builder','mechanic','appraiser'])for(const gender of ['男版','女版']){
      await page.waitForFunction(()=>!enteringExplore);
      await page.evaluate(async([job,gender])=>{
        window.lastHero=battleScene?.hero;await showSelect();pickJob(job);pickGender(gender);startGame();
      },[job,gender]);
      await page.waitForFunction(()=>battleScene?.hero&&battleScene.hero!==window.lastHero&&battleScene.sys.isActive()&&
        battleScene.hero.body.blocked.down&&battleScene.heroVisual.texture.key===battleScene.cfg.sheet);
      await page.evaluate(()=>new Promise(done=>battleScene.events.once('postupdate',done)));
      out.push(await page.evaluate(()=>{
        const v=battleScene.heroVisual;
        return {sheet:battleScene.cfg.sheet,height:v.displayHeight,sunk:v.y+(1-v.originY)*v.displayHeight-GROUND_Y,missing:battleScene.missing};
      }));
    }
    return out;
  };
  const check=(list,when)=>{
    assert.equal(list.length,6);
    for(const x of list){
      assert.ok(x.height>130&&x.height<190&&Math.abs(x.sunk)<12,when+JSON.stringify(x));
      assert.deepEqual(x.missing,[],when+JSON.stringify(x));
    }
  };
  from=root;
  await page.goto(base);
  await page.waitForFunction(()=>preloadState.done);
  assert.equal(await page.evaluate(()=>GAME_VERSION),current);
  check(await idle(),'舊 SW 服務中 ');
  assert.ok(held>0,'新版確實還在安裝');
  assert.ok((await page.evaluate(()=>caches.keys())).includes('yuexia-v41-core'),'舊快取仍在服務');
  open_();
  /* 在頁面裡逐次等到接管完成（waitForFunction 不會等非同步條件的結果，會太早斷網） */
  await page.evaluate(async current=>{
    while((await caches.keys()).join()!=='yuexia-v'+current+'-core'||navigator.serviceWorker.controller?.state!=='activated')
      await new Promise(done=>setTimeout(done,50));
  },current);
  await ctx.setOffline(true);
  await page.goto(base);
  await page.waitForFunction(()=>preloadState.done);
  check(await idle(),'新版離線 ');
  assert.deepEqual(errors,[]);
});

test('新首頁遇到無版號或不同版號的遊戲會提醒連網，關閉提示不會重載',async t=>{
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:740,height:360},hasTouch:true});
  let script;
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://localhost')return route.abort();
    if(url.pathname==='/js/core/game.js')return route.fulfill({contentType:'text/javascript',body:script});
    return route.fulfill({path:path.join(__dirname,'..',url.pathname==='/'?'index.html':url.pathname)});
  });
  for(script of ['/* 舊版沒有 GAME_VERSION */','const GAME_VERSION="0";']){
    await page.goto('http://localhost/');
    assert.equal(await page.isVisible('#updateNotice'),true);
    assert.match(await page.textContent('#updateNotice'),/連網後按「重新整理」/);
    assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('mobileTimer')).display),'none');
    await page.evaluate(()=>{window.stillHere=true});
    await page.click('#updateNotice button[type=submit]');
    assert.equal(await page.isVisible('#updateNotice'),false);
    assert.equal(await page.evaluate(()=>window.stillHere),true);
  }
});
