/* v77 背景音樂：依畫面自動換曲。
   主題是「敲門」：雲城問一句，遠方答一句；斷線之後，長廊裡只剩問句。v96 起換成哥德古堡風，每個地方一首，用真實樂器錄音彈奏（tools/music/compose96.py）。
   每首檔案都是「前奏一小段＋完整一圈＋下一圈開頭」，用 loopStart／loopEnd 取中間那一圈，
   所以 MP3 前後的空白不影響接縫。音樂與音效共用同一個輸出，靜音一次管兩種。
   v94：每區一首、部分守衛換 battle2；分區曲另有一條同速度的「戰鬥鼓層」（長度＝一圈÷drum），
   和主曲用同一個時鐘起點，打起來才淡入；解謎、傳說裝備、知識卡收滿各有一句短句。 */
const MUSIC_TRACKS=/*MUSIC*/{"title":{"gain":0.701,"loop":96.0,"dir":"assets/bgm96/"},"explore":{"gain":0.474,"loop":94.2857,"dir":"assets/bgm96/","drum":11},"search":{"gain":0.479,"loop":83.4783,"dir":"assets/bgm96/","drum":4},"battle":{"gain":0.742,"loop":75.7895,"dir":"assets/bgm96/"},"boss":{"gain":0.742,"loop":80.0,"dir":"assets/bgm96/"},"win":{"gain":0.662,"len":8.2,"dir":"assets/bgm96/"},"lose":{"gain":0.296,"len":4.6},"crypt":{"gain":0.46,"loop":100,"dir":"assets/bgm90/","drum":5},"nameless":{"gain":0.67,"loop":98.824,"dir":"assets/bgm90/"},"gate":{"gain":0.479,"loop":97.6271,"dir":"assets/bgm96/","drum":6},"atlas":{"gain":0.479,"loop":104.3478,"dir":"assets/bgm96/","drum":10},"sort":{"gain":0.479,"loop":87.2727,"dir":"assets/bgm96/","drum":6},"reply":{"gain":0.479,"loop":100.0,"dir":"assets/bgm96/","drum":5},"battle2":{"gain":0.742,"loop":84.0,"dir":"assets/bgm96/"},"solved":{"gain":0.59,"len":3.5,"dir":"assets/bgm96/"},"legend":{"gain":0.935,"len":3.9,"dir":"assets/bgm96/"},"lore":{"gain":0.742,"len":2.7,"dir":"assets/bgm96/"},"hall":{"gain":0.479,"loop":77.1429,"dir":"assets/bgm96/","drum":9},"gallery":{"gain":0.479,"loop":96.0,"dir":"assets/bgm96/","drum":10},"giant":{"gain":0.479,"loop":87.2727,"dir":"assets/bgm96/","drum":4},"rest":{"gain":0.418,"loop":87.2727,"dir":"assets/bgm96/"}}/*MUSIC*/;
const MUSIC_DIR="assets/bgm77/",MUSIC_LEAD=.3; /* 換曲子檔案時一律換資料夾 */
const musicPath=name=>(MUSIC_TRACKS[name]?.dir||MUSIC_DIR)+name+".mp3";
const drumPath=name=>"assets/bgm96/drum-"+name+".mp3";
/* 抓不到（沒快取又沒網路）就退回大廳那首，玩家一定先聽過、已經在手上；不報錯 */
const MUSIC_FALLBACK={gate:"explore",hall:"explore",atlas:"explore",sort:"explore",reply:"explore",gallery:"explore",giant:"explore",rest:"explore",search:"explore",crypt:"explore",battle2:"battle",boss:"battle"};
const SECOND_GUARD=["pro-03","pro-04","pro-05"]; /* 地圖室、分揀室、回信室的守衛 */
/* 短句出現時主曲壓到幾成；主曲不停、不從頭播 */
const JINGLE_DUCK={solved:.45,legend:.18,lore:.28};
/* 鼓層：畫面附近醒著的怪達 2 隻才進；進場範圍比留場範圍小，在邊緣來回不會忽進忽出 */
const DRUM={need:2,enter:60,stay:220,hold:2500,fadeIn:.4,fadeOut:1.2};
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
  const menu=on("cloudPanel")||on("pausePanel")||on("settingsPanel")||on("slotPanel")||on("teacherPanel")||on("helpPanel")||on("jobPanel");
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
    if(q?.id==="rest"||typeof atSpring==="function"&&atSpring(q))return{name:"rest",soft:menu}; /* 歇腳間：外面還是古堡，這裡有爐火 */
    const bgm=(typeof Castle!=="undefined"?(Castle.roomDef(q?.key)?.bgm||Castle.zone(q?.zoneId)?.bgm):null)||"search";
    if(p==="intro"||p==="fight")return{name:s.dead?bgm:SECOND_GUARD.includes(q.data?.id)?"battle2":"battle",soft:menu};
    const ui=typeof QuestUi!=="undefined"?QuestUi.mode:""; /* 對話時退一步，讀題作答時退更多並變悶 */
    return{name:bgm,talk:ui==="say",think:!!ui&&ui!=="say",soft:menu||p==="won"||p==="lost"};
  }
  return{name:s.mode==="battle"?"battle":"explore",soft:menu};
}
/* 畫面附近（外擴 margin）醒著的小怪：活著、看得到、碰得到、不是陪練、已經現身 */
function awakeFoes(margin){
  const s=typeof battleScene!=="undefined"?battleScene:null;
  if(!s?.mobs?.children||!s.hero||s.dead||s.physics.world.isPaused)return 0;
  const v=s.cameras.main.worldView;
  return s.mobs.getChildren().filter(m=>m.active&&m.visible&&m.body?.enable&&!m.getData("dead")&&!m.getData("practice")&&
    !(s.time.now<m.getData("appearUntil"))&&m.x>v.x-margin&&m.x<v.right+margin&&m.y>v.y-margin&&m.y<v.bottom+margin).length;
}
const Music=(()=>{
  const FADE=1.1,THINK_HZ=1500,OPEN_HZ=18000,RETRY=8000;
  const files=new Map();                /* 壓縮檔留在記憶體（一首約 1 MB）；解碼後的只留正在放的那一首 */
  let cur=null,wantName=null,cue={},shaped="",loading=false,retryAt=0,ticket=0,timer=0,stingTicket=-1,decodeCtx=null;
  /* v82 第一次開遊戲先不抓配樂（一首約 1 MB，會拖慢進長廊）：進了長廊、停下來才放行，之後照常 */
  let allowed=false;try{allowed=!!localStorage.getItem("wangcheng-bgm")}catch(e){}
  function allow(){if(allowed)return;allowed=true;retryAt=0;try{localStorage.setItem("wangcheng-bgm","1")}catch(e){}}
  const fading=new Set(),got=new Map();  /* got＝已經抓到手的壓縮檔，短句要馬上知道能不能放 */
  const jingles=new Set();let jingleEnd=0,musicBus=null;
  /* v95 打起來時音效很密，配樂要跟著抬一點才聽得到旋律：守衛戰、Boss 戰，以及路上鼓層響起的時候 */
  const FIGHT_UP=1.15,fighting=name=>/^(?:battle2?|boss)$/.test(name)||cur?.name===name&&!!cur.drum?.on;
  const target=(name,c)=>Volume.get("music")/100*(MUSIC_TRACKS[name].gain??1)*(c.soft?.45:c.think?.42:c.talk?.7:fighting(name)?FIGHT_UP:1);
  const shapeKey=c=>[c.think?1:0,c.soft?1:0,c.talk?1:0,Volume.get("music")].join();
  function load(name,path=musicPath(name)){
    if(!allowed)return Promise.resolve(null);
    if(!files.has(name))files.set(name,fetch(path).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null).then(d=>{if(!d)files.delete(name);else got.set(name,d);return d}));
    return files.get(name);
  }
  /* 主曲與鼓層都先進這條匯流排：短句只壓這裡，不會和音效的讓位互相取消 */
  function busFor(ctx,out){
    if(musicBus?.ctx!==ctx){const node=ctx.createGain();node.connect(out);musicBus={ctx,node}}
    return musicBus.node;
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
    try{const t=v.ctx.currentTime;ramp(v.gain.gain,0,t,sec);v.src.stop(t+sec+.05);v.drum?.src.stop(t+sec+.05);fading.add(v)}catch(e){}
  }
  function dropDrum(v){const d=v.drum;if(!d)return;v.drum=null;try{d.src.stop()}catch(e){}for(const n of[d.src,d.gain])try{n.disconnect()}catch(e){}}
  /* 鼓層和主曲同一個時鐘起點：晚到也照主曲現在走到哪裡接上 */
  async function attachDrum(v){
    const info=MUSIC_TRACKS[v.name];if(!info.drum)return;
    try{
      const data=await load("drum-"+v.name,drumPath(v.name));if(!data||v.ended)return;
      const buffer=await decode(v.ctx,data);if(v.ended||cur!==v)return;
      const len=info.loop/info.drum,src=v.ctx.createBufferSource(),gain=v.ctx.createGain(),at=Math.max(v.ctx.currentTime+.05,v.t0);
      src.buffer=buffer;src.loop=true;src.loopStart=MUSIC_LEAD;src.loopEnd=MUSIC_LEAD+len;gain.gain.setValueAtTime(0,v.ctx.currentTime);
      src.connect(gain);gain.connect(v.filter);src.start(at,MUSIC_LEAD+(at-v.t0)%len);
      v.drum={src,gain,on:false,calm:0};
    }catch(e){} /* 沒有鼓層也照常放主曲 */
  }
  function drumStep(c){
    const d=cur?.drum;if(!d||cur.ended)return;
    const blocked=c.think||c.talk||c.soft||(typeof overlayOpen==="function"&&overlayOpen())||battleScene?.dead,now=performance.now();
    let on=d.on;
    if(blocked){on=false;d.calm=0}
    else if(awakeFoes(on?DRUM.stay:DRUM.enter)>=DRUM.need){on=true;d.calm=0}
    else if(on){d.calm||=now;if(now-d.calm>=DRUM.hold)on=false}
    if(on===d.on)return;
    d.on=on;d.calm=0;shape(cur,c,on?DRUM.fadeIn:DRUM.fadeOut);
    try{ramp(d.gain.gain,on?1:0,cur.ctx.currentTime,on||blocked?DRUM.fadeIn:DRUM.fadeOut)}catch(e){}
  }
  function shape(v,c,sec=.5){
    shaped=shapeKey(c);
    try{const t=v.ctx.currentTime;ramp(v.gain.gain,target(v.name,c),t,sec);ramp(v.filter.frequency,c.think?THINK_HZ:OPEN_HZ,t,sec,true)}catch(e){}
  }
  async function start(want,c,opts={}){
    const mine=++ticket;loading=true;
    try{
      const bus=AudioSfx.bus?.();let name=want,data=bus&&await load(name);
      if(bus&&!data&&mine===ticket&&MUSIC_FALLBACK[want]){name=MUSIC_FALLBACK[want];data=await load(name)}
      const buffer=data&&mine===ticket?await decode(bus.ctx,data):null;
      if(mine!==ticket)return;
      if(!buffer){retryAt=performance.now()+RETRY;return}
      if(muted||document.hidden||!Volume.get("music"))return; /* 解碼途中切到背景或關掉音樂：不要播出舊的 */
      const {ctx,out}=bus,info=MUSIC_TRACKS[name],src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),dip=ctx.createGain(),t=ctx.currentTime,t0=t+.05;
      src.buffer=buffer;filter.type="lowpass";filter.frequency.setValueAtTime(OPEN_HZ,t);gain.gain.setValueAtTime(0,t);
      src.connect(filter);filter.connect(gain);gain.connect(dip);dip.connect(busFor(ctx,out));
      const v={name,want,ctx,src,filter,gain,dip,t0,drum:null,ended:false,stingEnd:opts.sting?t0+info.len:0};
      if(info.loop){src.loop=true;src.loopStart=MUSIC_LEAD;src.loopEnd=MUSIC_LEAD+info.loop}
      src.onended=()=>{v.ended=true;fading.delete(v);dropDrum(v);for(const n of[src,filter,gain,dip])try{n.disconnect()}catch(e){}if(cur===v)cur=null};
      fadeOut(cur,opts.cut??FADE);cur=v;
      /* 過關／倒下的短句優先：還沒放到一半的短句收掉，排到它後面重放 */
      const again=opts.sting?[...jingles].filter(j=>ctx.currentTime<(j.at+j.end)/2).map(j=>j.name):[];
      if(opts.sting)stopJingles();
      src.start(t0,info.loop?MUSIC_LEAD:0);shape(v,opts.sting?{}:cue,opts.sting?.02:.7);
      again.forEach(jingle);
      attachDrum(v);
      for(const n of Object.keys(JINGLE_DUCK))load(n); /* 短句很小，先抓好 */
    }catch(e){if(mine===ticket)retryAt=performance.now()+RETRY}
    finally{if(mine===ticket)loading=false}
  }
  /* 每次照「還沒放完的短句」整段重排：後一句排隊時不可以把前一句的壓低取消掉 */
  function duckPlan(){
    const p=musicBus.node.gain,now=musicBus.ctx.currentTime,list=[...jingles].filter(j=>j.end>now).sort((a,b)=>a.at-b.at);
    p.cancelScheduledValues(now);p.setValueAtTime(p.value,now);
    let t=now,level=p.value;
    list.forEach((j,i)=>{
      const at=Math.max(t,j.at),depth=JINGLE_DUCK[j.name]??.4,next=list[i+1];
      p.setValueAtTime(level,at);p.linearRampToValueAtTime(depth,at+.12);p.setValueAtTime(depth,j.end);level=depth;t=j.end;
      if(!next||next.at>j.end+.7){p.linearRampToValueAtTime(1,j.end+.6);level=1;t=j.end+.6}
    });
  }
  function stopJingles(){
    for(const j of jingles){j.dead=true;try{j.src?.stop()}catch(e){}}
    jingles.clear();jingleEnd=0;
    try{const p=musicBus.node.gain,t=musicBus.ctx.currentTime;ramp(p,1,t,.05)}catch(e){}
  }
  /* 短句：回傳 true＝一定會放（呼叫端就不要再放同一件事的音效）。一次一句，前一句或過關短句還沒完就排在後面 */
  function jingle(name){
    const info=MUSIC_TRACKS[name],data=got.get(name);
    if(!info||!data||muted||document.hidden||!Volume.get("music"))return false;
    const bus=AudioSfx.bus?.(true);if(!bus)return false;
    try{
      const {ctx,out}=bus,sting=cur?.stingEnd&&!cur.ended?cur.stingEnd:0,at=Math.max(ctx.currentTime+.03,jingleEnd,sting),j={name,at,end:at+info.len,dead:false,src:null};
      busFor(ctx,out);jingleEnd=j.end;jingles.add(j);
      duckPlan();
      decode(ctx,data).then(buffer=>{
        if(j.dead||muted)return;
        const src=ctx.createBufferSource(),gain=ctx.createGain();
        src.buffer=buffer;gain.gain.setValueAtTime(Volume.get("music")/100*info.gain,ctx.currentTime);src.connect(gain);gain.connect(out);
        src.onended=()=>{jingles.delete(j);try{src.disconnect();gain.disconnect()}catch(e){}};
        j.src=src;src.start(Math.max(j.at,ctx.currentTime));
      }).catch(()=>{jingles.delete(j)});
      return true;
    }catch(e){return false}
  }
  function silence(sec=FADE){ticket++;loading=false;wantName=null;fadeOut(cur,sec);cur=null}
  function tick(){
    const now=performance.now();
    if(muted||document.hidden||!AudioSfx.bus?.(true))return; /* 還沒有手勢解鎖：不下載也不播 */
    if(cur&&cur.ctx!==AudioSfx.bus?.(true).ctx)silence(0); /* 音訊環境重建過 */
    const c=musicCue(),name=c.keep?wantName:c.name;cue=c;drumStep(c);
    const quiet=!Volume.get("music")||!c.keep&&!c.name; /* 關掉音樂、老師開始講課：短句也要停 */
    if(!quiet&&(loading&&ticket===stingTicket||cur?.stingEnd&&!cur.ended&&cur.ctx.currentTime<cur.stingEnd))return;
    if(quiet||!name||!MUSIC_TRACKS[name]){if(wantName||cur||loading)silence();return}
    if(name!==wantName){wantName=name;retryAt=0;start(name,c);return}
    if((!cur||cur.want!==name)&&!loading&&now>=retryAt){start(name,c);return}
    if(cur&&cur.want===name&&shapeKey(c)!==shaped)shape(cur,c);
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
  return{sting,tick,duck,allow,jingle,stop(){silence(.05);stopJingles();for(const v of fading)try{v.src.stop();v.drum?.src.stop()}catch(e){}},init(){timer||=setInterval(tick,220)},
    refresh(){if(cur&&!cur.ended&&Volume.get("music"))shape(cur,cur.stingEnd?{}:cue,.08);tick()},
    get playing(){return cur&&!cur.ended?cur.name:null},get voice(){return cur},get jingles(){return[...jingles]},get hush(){return musicBus?musicBus.node.gain.value:1},prefetch:load};
})();
/* 介面按鈕的輕點聲；戰鬥用的觸控鍵不在這些面板裡，不會跟著響 */
document.addEventListener("click",e=>{const b=e.target.closest?.("button,summary");if(b&&!b.disabled&&b.closest(".help-card,#scr-title,#scr-select,#scr-main,#questUi,.game-top"))playCue("ui-click")},true);
/* 其他檔案用這個放短句；舊版主程式沒有這個函式時，原本的音效照常 */
function musicJingle(name){try{return Music.jingle(name)}catch(e){return false}}
Music.init();AudioSfx.setLevel?.(Volume.get("sfx")/100);
/* 設定面板的兩條音量 */
for(const k of["music","sfx"]){
  const r=$("vol-"+k),o=$("vol-"+k+"-val");if(!r)continue;
  const show=()=>{r.value=Volume.get(k);o.textContent=r.value+"%"};show();
  r.addEventListener("input",()=>{Volume.set(k,r.value);show()});
  if(k==="sfx")r.addEventListener("change",()=>playSfx("hit",{light:true})); /* 放開時敲一下，聽得出大小 */
}
