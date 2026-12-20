const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

test('首頁資源、遊戲、預快取與離線首頁的版號一致',()=>{
  const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  const sw=read('sw.js'),html=read('index.html');
  const current=sw.match(/CACHE_PREFIX \+ "(\d+)"/)[1];
  assert.equal(read('game.js').match(/const GAME_VERSION="(\d+)"/)[1],current);
  for(const source of [html,sw]){
    const versions=Array.from(source.matchAll(/\?v=(\d+)/g),match=>match[1]);
    assert.deepEqual([...new Set(versions)],[current]);
  }
  assert.ok(sw.includes('cache.match("index.html?v='+current+'")'));
});

const root=path.resolve(__dirname,'..');
const mime={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png',
  '.webmanifest':'application/manifest+json','.html':'text/html'};
const current=fs.readFileSync(path.join(root,'sw.js'),'utf8').match(/CACHE_PREFIX \+ "(\d+)"/)[1];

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
    if(!file.startsWith('assets/hd41/'))return false;
    missing.add(file);
    return true;
  }});
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const ctx=await browser.newContext(),page=await ctx.newPage();
  await page.goto(base);
  await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated'&&preloadState.done);
  assert.deepEqual([...missing].sort(),[
    'assets/hd41/hero-appraiser-f-charge.webp',
    'assets/hd41/hero-appraiser-m-charge.webp'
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
    missing:file=>broken&&file==='prologue.js',
    transform:(file,bytes)=>{
      if(['sw.js','index.html','game.js'].includes(file)){
        return bytes.toString().replaceAll('?v='+current,'?v='+version)
          .replace('const GAME_VERSION="'+current+'"','const GAME_VERSION="'+version+'"')
          .replace('CACHE_PREFIX + "'+current+'"','CACHE_PREFIX + "'+version+'"');
      }
      return edited&&file==='prologue.js'?bytes.toString().replace('分隊（','課前活動（'):bytes;
    }
  });
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const ctx=await browser.newContext(),page=await ctx.newPage();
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
    const state=new Promise(resolve=>reg.addEventListener('updatefound',()=>{
      const worker=reg.installing;
      worker.addEventListener('statechange',()=>{
        if(['activated','redundant'].includes(worker.state))resolve(worker.state);
      });
    },{once:true}));
    await reg.update();
    return state;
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
  assert.deepEqual(await snapshot(),expected);
  await page.click('#btnContinue');
  await page.waitForFunction(()=>battleScene?.hero?.body.blocked.down);
  await page.evaluate(()=>{backToTitle();window.stillHere=true});
  await ctx.setOffline(false);broken=false;
  assert.equal(await update(),'activated');
  assert.equal(await page.evaluate(()=>window.stillHere),true);
  assert.deepEqual(await keys(),['yuexia-v'+current+'-core']);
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

test('新首頁遇到無版號或不同版號的遊戲會提醒連網，關閉提示不會重載',async t=>{
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:740,height:360},hasTouch:true});
  let script;
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://localhost')return route.abort();
    if(url.pathname==='/game.js')return route.fulfill({contentType:'text/javascript',body:script});
    return route.fulfill({path:path.join(__dirname,'..',url.pathname==='/'?'index.html':url.pathname)});
  });
  for(script of ['/* 舊版沒有 GAME_VERSION */','const GAME_VERSION="0";']){
    await page.goto('http://localhost/');
    assert.equal(await page.isVisible('#updateNotice'),true);
    assert.match(await page.textContent('#updateNotice'),/連網後重新開啟/);
    assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('mobileTimer')).display),'none');
    await page.evaluate(()=>{window.stillHere=true});
    await page.click('#updateNotice button');
    assert.equal(await page.isVisible('#updateNotice'),false);
    assert.equal(await page.evaluate(()=>window.stillHere),true);
  }
});
