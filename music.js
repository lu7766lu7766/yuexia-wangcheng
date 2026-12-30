/* v77 背景音樂：依畫面自動換曲。
   主題是「敲門」：雲城問一句，遠方答一句；斷線之後，長廊裡只剩問句。
   每首檔案都是「前奏一小段＋完整一圈＋下一圈開頭」，用 loopStart／loopEnd 取中間那一圈，
   所以 MP3 前後的空白不影響接縫。音樂與音效共用同一個輸出，靜音一次管兩種。 */
const MUSIC_TRACKS=/*MUSIC*/{"title":{"gain":0.662,"loop":75.774},"explore":{"gain":0.339,"loop":92.328},"search":{"gain":0.364,"loop":78.352},"battle":{"gain":0.647,"loop":70.588},"boss":{"gain":0.625,"loop":76.8},"win":{"gain":0.55,"len":8.4},"lose":{"gain":0.296,"len":4.6},"crypt":{"gain":0.345,"loop":100,"dir":"assets/bgm90/"},"nameless":{"gain":0.59,"loop":98.824,"dir":"assets/bgm90/"}}/*MUSIC*/;
const MUSIC_DIR="assets/bgm77/",MUSIC_LEAD=.3; /* 換曲子檔案時一律換資料夾 */
const musicPath=name=>(MUSIC_TRACKS[name]?.dir||MUSIC_DIR)+name+".mp3";
/* 更新到一半可能配到舊版主程式：沒有這些功能就安靜，不報錯 */
if(typeof playCue!=="function")window.playCue=()=>false;
if(typeof musicSting!=="function")window.musicSting=()=>false;
const Volume=(()=>{
  const read=(k,d)=>{try{const v=parseInt(localStorage.getItem("wangcheng-vol-"+k),10);return v>=0&&v<=100?v:d}catch(e){return d}};
  const v={music:read("music",70),sfx:read("sfx",100)};
  return{get:k=>v[k],set(k,n){v[k]=Math.max(0,Math.min(100,Math.round(+n||0)));try{localStorage.setItem("wangcheng-vol-"+k,v[k])}catch(e){}
    if(k==="sfx")AudioSfx.setLevel?.(v.sfx/100);else Music.refresh()}};
})();
/* 現在該放哪一首：直接看畫面狀態，不靠各處通知，讀檔、重開、中途離場都不會放錯 */
function musicCue(){
  const on=id=>{const e=$(id);return !!e&&!e.classList.contains("hidden")};
  const menu=on("pausePanel")||on("settingsPanel")||on("slotPanel")||on("teacherPanel")||on("helpPanel")||on("jobPanel");
  if($("introLayer")||on("scr-title")||on("scr-select"))return{name:"title",soft:false};
  if(on("scr-student"))return{name:null};
  if(on("scr-main"))return on("view-room")?{name:null}:{keep:true,soft:true}; /* 老師講課時安靜；看地圖、裝備時沿用原曲轉小聲 */
  const s=typeof battleScene!=="undefined"?battleScene:null;
  if(!s?.cfg||!s.sys?.settings||s.sys.settings.status<4)return{keep:true,soft:menu};
  if(s.mode==="boss"){
    const p=s.bossFight?.phase;
    if(p==="done"||p==="board")return{name:"search",soft:true};
    return{name:"boss",think:["brief","answer","followup","wrong"].includes(p),soft:menu};
  }
  if(s.mode==="quest"){
    const q=s.quest,p=q?.phase;
    if(q?.data?.nameless)return{name:"nameless",think:QuestUi.mode==="quiz",soft:menu||["lost","down","finale","won"].includes(p)};
    if(p==="intro"||p==="fight")return{name:s.dead?"search":"battle",soft:menu};
    const ui=typeof QuestUi!=="undefined"?QuestUi.mode:""; /* 對話時退一步，讀題作答時退更多並變悶 */
    const bgm=(typeof Castle!=="undefined"?(Castle.roomDef(q?.key)?.bgm||Castle.zone(q?.zoneId)?.bgm):null)||"search";
    return{name:bgm,talk:ui==="say",think:!!ui&&ui!=="say",soft:menu||p==="won"||p==="lost"};
  }
  return{name:s.mode==="battle"?"battle":"explore",soft:menu};
}
const Music=(()=>{
  const FADE=1.1,THINK_HZ=1500,OPEN_HZ=18000,RETRY=8000;
  const files=new Map();                /* 壓縮檔留在記憶體（一首約 1 MB）；解碼後的只留正在放的那一首 */
  let cur=null,wantName=null,cue={},shaped="",loading=false,retryAt=0,ticket=0,timer=0,stingTicket=-1,decodeCtx=null;
  /* v82 第一次開遊戲先不抓配樂（一首約 1 MB，會拖慢進長廊）：進了長廊、停下來才放行，之後照常 */
  let allowed=false;try{allowed=!!localStorage.getItem("wangcheng-bgm")}catch(e){}
  function allow(){if(allowed)return;allowed=true;retryAt=0;try{localStorage.setItem("wangcheng-bgm","1")}catch(e){}}
  const fading=new Set();
  const target=(name,c)=>Volume.get("music")/100*(MUSIC_TRACKS[name].gain??1)*(c.soft?.45:c.think?.42:c.talk?.7:1);
  const shapeKey=c=>[c.think?1:0,c.soft?1:0,c.talk?1:0,Volume.get("music")].join();
  function load(name){
    if(!allowed)return Promise.resolve(null);
    if(!files.has(name))files.set(name,fetch(musicPath(name)).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null).then(d=>{if(!d)files.delete(name);return d}));
    return files.get(name);
  }
  /* 解成 32 kHz：聽感幾乎不變，一首少佔三分之一記憶體；舊瀏覽器不支援就用輸出的取樣率 */
  function decode(ctx,data){
    const O=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    if(!decodeCtx&&O)try{decodeCtx=new O(2,1,32000)}catch(e){} /* 共用一個：iPhone 開太多個會失敗 */
    const run=c=>new Promise((ok,no)=>{const p=c.decodeAudioData(data.slice(0),ok,no);if(p?.then)p.then(ok,no)});
    return decodeCtx?run(decodeCtx).catch(()=>run(ctx)):run(ctx);
  }
  function ramp(param,to,t,sec,exp){param.cancelScheduledValues(t);param.setValueAtTime(param.value,t);exp?param.exponentialRampToValueAtTime(to,t+sec):param.linearRampToValueAtTime(to,t+sec)}
  function fadeOut(v,sec){
    if(!v||v.ended)return;v.ended=true;
    try{const t=v.ctx.currentTime;ramp(v.gain.gain,0,t,sec);v.src.stop(t+sec+.05);fading.add(v)}catch(e){}
  }
  function shape(v,c,sec=.5){
    shaped=shapeKey(c);
    try{const t=v.ctx.currentTime;ramp(v.gain.gain,target(v.name,c),t,sec);ramp(v.filter.frequency,c.think?THINK_HZ:OPEN_HZ,t,sec,true)}catch(e){}
  }
  async function start(name,c,opts={}){
    const mine=++ticket;loading=true;
    try{
      const bus=AudioSfx.bus?.(),data=bus&&await load(name),buffer=data&&mine===ticket?await decode(bus.ctx,data):null;
      if(mine!==ticket)return;
      if(!buffer){retryAt=performance.now()+RETRY;return}
      if(muted||document.hidden||!Volume.get("music"))return; /* 解碼途中切到背景或關掉音樂：不要播出舊的 */
      const {ctx,out}=bus,info=MUSIC_TRACKS[name],src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),dip=ctx.createGain(),t=ctx.currentTime;
      src.buffer=buffer;filter.type="lowpass";filter.frequency.setValueAtTime(OPEN_HZ,t);gain.gain.setValueAtTime(0,t);
      src.connect(filter);filter.connect(gain);gain.connect(dip);dip.connect(out);
      const v={name,ctx,src,filter,gain,dip,ended:false,stingEnd:opts.sting?t+info.len:0};
      if(info.loop){src.loop=true;src.loopStart=MUSIC_LEAD;src.loopEnd=MUSIC_LEAD+info.loop}
      src.onended=()=>{v.ended=true;fading.delete(v);for(const n of[src,filter,gain,dip])try{n.disconnect()}catch(e){}if(cur===v)cur=null};
      fadeOut(cur,opts.cut??FADE);cur=v;
      src.start(t,info.loop?MUSIC_LEAD:0);shape(v,opts.sting?{}:cue,opts.sting?.02:.7);
    }catch(e){if(mine===ticket)retryAt=performance.now()+RETRY}
    finally{if(mine===ticket)loading=false}
  }
  function silence(sec=FADE){ticket++;loading=false;wantName=null;fadeOut(cur,sec);cur=null}
  function tick(){
    const now=performance.now();
    if(muted||document.hidden||!AudioSfx.bus?.(true))return; /* 還沒有手勢解鎖：不下載也不播 */
    if(cur&&cur.ctx!==AudioSfx.bus?.(true).ctx)silence(0); /* 音訊環境重建過 */
    const c=musicCue(),name=c.keep?wantName:c.name;cue=c;
    const quiet=!Volume.get("music")||!c.keep&&!c.name; /* 關掉音樂、老師開始講課：短句也要停 */
    if(!quiet&&(loading&&ticket===stingTicket||cur?.stingEnd&&!cur.ended&&cur.ctx.currentTime<cur.stingEnd))return;
    if(quiet||!name||!MUSIC_TRACKS[name]){if(wantName||cur||loading)silence();return}
    if(name!==wantName){wantName=name;retryAt=0;start(name,c);return}
    if((!cur||cur.name!==name)&&!loading&&now>=retryAt){start(name,c);return}
    if(cur&&cur.name===name&&shapeKey(c)!==shaped)shape(cur,c);
  }
  /* 過關、倒下的短句：原曲先讓開，播完再依畫面接回去 */
  function sting(name){
    const info=MUSIC_TRACKS[name];if(!info||muted||!Volume.get("music")||!AudioSfx.bus?.(true))return;
    wantName=null;start(name,{},{cut:.35,sting:true});stingTicket=ticket;
  }
  /* 敵人預警、破盾、重擊時音樂讓一下，重要的聲音才聽得清楚 */
  function duck([depth,hold]){
    if(!cur||cur.ended)return;
    try{const p=cur.dip.gain,t=cur.ctx.currentTime;p.cancelScheduledValues(t);p.setValueAtTime(p.value,t);p.linearRampToValueAtTime(depth,t+.03);p.setValueAtTime(depth,t+.03+hold);p.linearRampToValueAtTime(1,t+.03+hold+.45)}catch(e){}
  }
  return{sting,tick,duck,allow,stop(){silence(.05);for(const v of fading)try{v.src.stop()}catch(e){}},init(){timer||=setInterval(tick,220)},
    refresh(){if(cur&&!cur.ended&&Volume.get("music"))shape(cur,cur.stingEnd?{}:cue,.08);tick()},
    get playing(){return cur&&!cur.ended?cur.name:null},get voice(){return cur},prefetch:load};
})();
/* 介面按鈕的輕點聲；戰鬥用的觸控鍵不在這些面板裡，不會跟著響 */
document.addEventListener("click",e=>{const b=e.target.closest?.("button,summary");if(b&&!b.disabled&&b.closest(".help-card,#scr-title,#scr-select,#scr-main,#questUi"))playCue("ui-click")},true);
Music.init();AudioSfx.setLevel?.(Volume.get("sfx")/100);
/* 設定面板的兩條音量 */
for(const k of["music","sfx"]){
  const r=$("vol-"+k),o=$("vol-"+k+"-val");if(!r)continue;
  const show=()=>{r.value=Volume.get(k);o.textContent=r.value+"%"};show();
  r.addEventListener("input",()=>{Volume.set(k,r.value);show()});
  if(k==="sfx")r.addEventListener("change",()=>playSfx("hit",{light:true})); /* 放開時敲一下，聽得出大小 */
}
