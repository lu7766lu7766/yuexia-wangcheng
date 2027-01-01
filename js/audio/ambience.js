"use strict";
/* v94 環境聲：不下載檔案，用 WebAudio 即時產生。
   每一區一層很小聲的底（低頻墊底＋一陣一陣的風＋很輕的持續音＋該區的小細節），再加上每 6～20 秒一個遠處的聲音，左右隨機、走城堡殘響。
   換區時舊的一套與新的一套 1.5 秒交叉淡接；每一套的節點數固定，淡出後全部拆掉。
   對話、開選單時退後；作答時收到無聲；老師講課、標題畫面、靜音、切到背景、音量 0 時停掉。 */
const Ambience=(()=>{
  const KEY="wangcheng-vol-amb",DEFAULT=60,XFADE=1.5,EVENT=[6000,20000];
  const LEVEL={play:1,talk:.55,soft:.4,think:0,off:0};
  const DIP=1750; /* 怪物預警的主頻在 1.5～2kHz：遠處聲音在這裡挖掉一塊，免得聽成有怪要出手 */
  /* low＝[低通頻率, 音量]　air＝[中心頻率, Q, 音量, 起伏, 音高飄移]　drone＝[兩個持續音, 音量]　detail＝[細節種類, 音量]　far＝遠處的聲音 */
  const BEDS={
    gate:  {low:[320,.45],air:[520,.8,.75,.8,190], drone:[110,164.8,.10],detail:["flags",.55],far:["bell","crow","chain"]},
    hall:  {low:[300,.34],air:[760,.7,.32,.5,120], drone:[130.8,196,.09],detail:["paper",.6], far:["door","tube","chain"]},
    map:   {low:[260,.34],air:[430,.9,.34,.45,90], drone:[98,146.8,.09], detail:["gears",.5], far:["creak","bell","door"]},
    sort:  {low:[240,.55],air:[610,1.1,.3,.25,60], drone:[92.5,185,.13], detail:["belt",.55], far:["chain","tube","creak"]},
    reply: {low:[280,.3], air:[900,1.4,.22,.55,210],drone:[146.8,220,.08],detail:["drips",.6], far:["bell","door","drop"]},
    crypt: {low:[210,.7], air:[340,1.3,.42,.6,80],  drone:[73.4,110,.19], detail:["pebbles",.45],far:["chain","stone","door"]},
    mine:  {low:[230,.55],air:[390,1.2,.38,.55,100],drone:[82.4,123.5,.11],detail:["drips",.7],far:["stone","creak","drop"]},
    water: {low:[360,.42],air:[680,.8,.3,.45,130],  drone:[103.8,155.6,.08],detail:["water",.6],far:["drop","chain","door"]},
    roof:  {low:[340,.5], air:[640,1,.95,.9,300],   drone:null,            detail:["flags",.45],far:["crow","bell"]},
    belfry:{low:[260,.34],air:[480,.9,.34,.6,130],  drone:[87.3,174.6,.09],detail:["clock",.55],far:["bell","creak","crow"]},
    engine:{low:[250,.55],air:[560,1,.3,.3,80],     drone:[98,196,.12],   detail:["gears",.65],far:["chain","tube","creak"]},
    pier:  {low:[360,.45],air:[500,.8,.6,.75,160],  drone:[110,165,.07],  detail:["water",.55],far:["bell","crow","creak"]},
    trunk: {low:[300,.38],air:[470,.9,.42,.65,140], drone:[110,164.8,.10],detail:["pebbles",.3],far:["door","bell","chain"]},
    rest:  {low:[280,.24],air:[420,.8,.18,.3,60],   drone:[130.8,196,.07],detail:["fire",.6],  far:["bell"]}
  };
  /* 每區各自修整到 -45 LUFS 左右（歇腳間 -47、地窖 -43.5 因為偏低頻）：音量 60 時比配樂小 12 dB 以上。
     數字來自離線算 30 秒再量響度；改了 BEDS 要重量。遠處聲音另外乘 FAR_LEVEL。 */
  const TRIM={gate:.089,hall:.138,map:.153,sort:.111,reply:.178,crypt:.106,mine:.127,water:.13,roof:.085,belfry:.151,engine:.115,pier:.106,trunk:.129,rest:.141};
  const FAR_LEVEL=.2; /* 隔著石牆傳來：高音濾掉，鐵鍊與烏鴉才不會像在耳邊敲 */
  const BG_BED={"z-bg-bridge":"gate","z-bg-belfry":"belfry","z-bg-engine":"engine","z-bg-water":"water","m-bg-mine":"mine","c1s-bg-quarry":"mine",
    /* 跑圖房的背景名（還沒有這些房也沒關係） */
    rampart:"roof",rooftops:"roof",catacomb:"crypt",clockhall:"belfry",deepmine:"mine",library:"hall",bonegorge:"crypt"};
  const ZONE_BED={"pro-01":"gate","pro-02":"hall","pro-03":"map","pro-04":"sort","pro-05":"reply",trunk:"trunk","cloud-pier":"pier"};
  const bedFor=(zone,bg,room)=>/(^|-)rest$/.test(room||"")?"rest":BG_BED[bg]||BG_BED[String(bg||"").replace(/^.*?bg-/,"")]||ZONE_BED[zone]||(String(zone||"").startsWith("ch1")?"crypt":"trunk");

  /* ---------- 音量（存在瀏覽器設定，不進存檔） ---------- */
  let volume=(()=>{try{const v=parseInt(localStorage.getItem(KEY),10);return v>=0&&v<=100?v:DEFAULT}catch(e){return DEFAULT}})();
  const volumeGain=v=>(v/100)**1.4;

  /* ---------- 產生聲音素材（寫在迴圈緩衝上，尾巴繞回開頭，接縫聽不出來） ---------- */
  const seeded=seed=>()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const hash=s=>[...s].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619),2166136261)|0;
  function pen(buf,sr,rnd,wrap=true){
    const n=buf.length,put=(i,v)=>{if(i<n)buf[i]+=v;else if(wrap)buf[i%n]+=v};
    const between=(a,b)=>a+rnd()*(b-a);
    return{rnd,between,
      /* 衰減正弦，可以滑音 */
      ping(at,f,decay,amp,glide=1,attack=.002){
        const i0=Math.floor(at*sr),len=Math.floor(decay*sr*1.4);let ph=0;
        for(let i=0;i<len;i++){const t=i/sr;ph+=2*Math.PI*f*(1+(glide-1)*Math.min(1,t/decay))/sr;put(i0+i,amp*Math.sin(ph)*Math.min(1,t/attack)*Math.exp(-6.9*t/decay))}
      },
      /* 帶通噪音：一陣沙、一下撞；center 可以從 f 掃到 to */
      hiss(at,f,q,dur,amp,attack=.004,to=f){
        const i0=Math.floor(at*sr),len=Math.floor(dur*sr);let x1=0,x2=0,y1=0,y2=0,b0=0,a1=0,a2=0;
        for(let i=0;i<len;i++){
          if(i%64===0){const fc=Math.min(sr*.45,f*(to/f)**(i/len)),w=2*Math.PI*fc/sr,al=Math.sin(w)/(2*q),a0=1+al;b0=al/a0;a1=-2*Math.cos(w)/a0;a2=(1-al)/a0}
          const x=rnd()*2-1,y=b0*(x-x2)-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;
          const t=i/sr;put(i0+i,amp*y*Math.min(1,t/attack)*Math.min(1,(dur-t)/(dur*.6))*2.2);
        }
      }};
  }
  const DETAILS={
    flags(p,sec){for(let t=.4;t<sec;t+=p.between(1.6,4.6)){let at=t;for(let k=3+Math.floor(p.rnd()*5);k>0;k--){p.hiss(at,p.between(280,760),1.1,p.between(.05,.11),p.between(.2,.55),.012);at+=p.between(.08,.19)}}},
    paper(p,sec){for(let t=.6;t<sec;t+=p.between(1.8,4.8)){for(let k=4+Math.floor(p.rnd()*9);k>0;k--)p.hiss(t+p.rnd()*.55,p.between(1900,4800),1.6,p.between(.012,.05),p.between(.06,.2))}
      for(let t=p.between(2,5);t<sec-1;t+=p.between(6,9)){p.hiss(t,420,2.4,.7,.2,.25,1300);p.hiss(t+.72,240,1.5,.09,.45)}},
    gears(p,sec){for(let t=0,k=0;t<sec-.2;t+=p.between(.47,.53),k++){const f=k%2?1240:930;p.ping(t,f*p.between(.97,1.03),.035,.12);p.ping(t,f*2.71,.018,.05);p.hiss(t,2600,2,.012,.14,.001)}
      for(let t=1;t<sec;t+=p.between(3,6))p.hiss(t,p.between(300,520),5,p.between(.4,.9),.3,.2,p.between(330,600))},
    belt(p,sec){for(let t=0,k=0;t<sec-.3;t+=.62+p.between(-.025,.025),k++){p.hiss(t,p.between(360,470),2.2,.07,.55);p.ping(t,p.between(150,175),.07,.14);if(k%4===2)p.ping(t+.05,p.between(1100,1350),.09,.05)}},
    drips(p,sec){for(let t=.5;t<sec;t+=p.between(.8,3.1)){const f=p.between(620,1350),a=p.between(.08,.3);for(let e=0;e<3;e++)p.ping(t+e*p.between(.17,.21),f,.055,a*.38**e,1.7)}},
    pebbles(p,sec){for(let t=1;t<sec;t+=p.between(2.6,7)){let at=t;for(let k=1+Math.floor(p.rnd()*4);k>0;k--){p.hiss(at,p.between(700,2300),3,p.between(.012,.03),p.between(.1,.35),.001);at+=p.between(.05,.21)}}},
    water(p,sec){for(let t=0;t<sec;t+=p.between(1.3,2.6))p.hiss(t,p.between(330,620),.9,p.between(.7,1.5),p.between(.12,.3),.45,p.between(420,900));
      for(let t=1;t<sec;t+=p.between(2,5))p.ping(t,p.between(500,900),.06,.12,1.9)},
    clock(p,sec){for(let t=0,k=0;t<sec-.2;t+=1,k++){const f=k%2?820:1080;p.ping(t,f,.045,.2);p.ping(t,f*1.83,.03,.1);p.hiss(t,2300,3,.01,.18,.001)}
      for(let t=2;t<sec;t+=p.between(4,7))p.ping(t,p.between(170,185),1.8,.08,1,.3)},
    fire(p,sec){for(let t=0;t<sec;t+=p.between(.02,.24))p.hiss(t,p.between(900,4200),2.4,p.between(.003,.014),p.between(.03,.3)*(p.rnd()<.08?2.4:1),.0005);
      for(let t=0;t<sec;t+=1.4)p.hiss(t,260,.8,1.6,.16,.6)}
  };
  /* 遠處的聲音（每種兩個版本） */
  const FAR={
    bell(p){const f=p.between(196,262);for(const [k,d,a] of [[.5,3.2,.25],[1,2.6,.5],[1.19,2,.3],[1.5,1.6,.16],[2,1.3,.22],[2.74,.8,.1]]){p.ping(0,f*k,d,a*.6,1,.006);p.ping(0,f*k*1.006,d,a*.4,1,.006)}
      p.ping(1.9,f*.5,1.5,.1);p.ping(1.9,f,1.3,.16);return 3.4},
    crow(p){let at=0;for(let k=0;k<2+Math.floor(p.rnd()*2);k++){const d=p.between(.2,.3),f=p.between(520,640)*(1-k*.07);
        /* 喉聲＝一串很密的短脈衝，各自激起兩個共鳴 */
        for(let t=0;t<d;t+=p.between(.9,1.1)/f){const e=Math.sin(Math.PI*Math.min(1,t/d*1.1));p.ping(at+t,p.between(1020,1180),.009,.11*e,1,.0006);p.ping(at+t,p.between(2400,2800),.006,.05*e,1,.0006)}
        p.hiss(at,900,1.4,d,.16,.02);at+=d+p.between(.38,.62)}return at+.2},
    chain(p){let at=0;for(let k=0;k<6+Math.floor(p.rnd()*7);k++){const f=p.between(620,1300),a=p.between(.08,.24)*(1-k*.045);
        p.ping(at,f,.11,a);p.ping(at,f*2.37,.07,a*.5);p.ping(at,f*3.91,.04,a*.3);p.hiss(at,p.between(2400,4200),2,.012,a*.8,.001);at+=p.between(.04,.23)}return at+.4},
    door(p){let at=0,f=p.between(26,34);while(at<.9){const e=Math.sin(Math.PI*at/.9);p.ping(at,p.between(430,520),.03,.2*e);p.ping(at,p.between(900,1020),.018,.09*e);at+=p.between(.85,1.2)/f;f*=1.014}
      p.ping(1.15,p.between(62,78),.7,.5,.8,.004);p.ping(1.15,p.between(168,190),.35,.24);p.hiss(1.15,310,1,.22,.5,.002);return 2},
    tube(p){p.hiss(0,330,2.2,1,.45,.4,1350);p.hiss(1.04,220,1.3,.11,.7,.002);p.ping(1.04,132,.3,.28,.85);return 1.5},
    creak(p){let at=0,f=p.between(55,75);while(at<.75){const e=Math.sin(Math.PI*at/.75);p.ping(at,p.between(610,700),.022,.18*e,1,.001);p.ping(at,p.between(1180,1300),.012,.07*e);at+=p.between(.8,1.25)/f;f*=p.between(.96,1.015)}return 1.1},
    stone(p){p.hiss(0,190,1,.25,.9,.003);p.ping(0,p.between(68,84),.6,.4,.8);for(let k=0;k<8;k++)p.hiss(.12+p.rnd()*.8,p.between(500,1500),2.5,p.between(.015,.05),p.between(.06,.22),.001);return 1.5},
    drop(p){const f=p.between(430,640);for(let e=0;e<5;e++)p.ping(e*.24,f*(1-e*.012),.11,.34*.55**e,1.8);return 1.5}
  };
  function loopBuffer(ctx,seconds,sr,draw){
    const buf=ctx.createBuffer(1,Math.floor(sr*seconds),sr);draw(buf.getChannelData(0),sr);return buf;
  }
  let cache={ctx:null,map:new Map()};
  function cached(ctx,id,make){
    if(cache.ctx!==ctx)cache={ctx,map:new Map()};
    let v=cache.map.get(id);
    if(v)cache.map.delete(id);else v=make();
    cache.map.set(id,v);
    const details=[...cache.map.keys()].filter(k=>k.startsWith("detail:"));
    if(details.length>3)cache.map.delete(details[0]); /* 細節迴圈只留最近三區，省記憶體 */
    return v;
  }
  const noise=ctx=>cached(ctx,"noise",()=>loopBuffer(ctx,7.3,22050,d=>{const rnd=seeded(11);let low=0;for(let i=0;i<d.length;i++){const w=rnd()*2-1;low=low*.86+w*.14;d[i]=low*1.7+w*.22}}));
  /* 一陣一陣的起伏：平滑的亂數曲線（-1～1），比固定週期的振盪器自然 */
  const gust=ctx=>cached(ctx,"gust",()=>loopBuffer(ctx,23,8000,(d,sr)=>{
    const rnd=seeded(23),pts=[];for(let t=0;t<22;){pts.push([t,rnd()*2-1]);t+=1.2+rnd()*3}
    pts.push([23,pts[0][1]]);
    for(let i=0,k=0;i<d.length;i++){const t=i/sr;while(t>pts[k+1][0])k++;const [a,u]=pts[k],[b,v]=pts[k+1],x=(t-a)/(b-a);d[i]=u+(v-u)*x*x*(3-2*x)}}));
  const detail=(ctx,kind)=>cached(ctx,"detail:"+kind,()=>loopBuffer(ctx,kind==="clock"?16:14.7,16000,(d,sr)=>DETAILS[kind](pen(d,sr,seeded(hash(kind))),d.length/sr)));
  const farBuffer=(ctx,kind,v)=>cached(ctx,"far:"+kind+v,()=>loopBuffer(ctx,3.6,16000,(d,sr)=>{const len=FAR[kind](pen(d,sr,seeded(hash(kind)+v*977),false));
    const end=Math.min(d.length,Math.floor(len*sr)),fade=Math.floor(sr*.25);for(let i=end-fade;i<d.length;i++)d[i]*=Math.max(0,(end-i)/fade)}));

  /* ---------- 接線 ---------- */
  let live=0;
  const mk=(list,node)=>{live++;list.push(node);return node};
  const drop=list=>{for(const n of list.splice(0)){live--;try{n.disconnect()}catch(e){}}};
  function gainNode(ctx,list,v){const g=mk(list,ctx.createGain());g.gain.setValueAtTime(v,ctx.currentTime);return g}
  function filter(ctx,list,type,f,q){const n=mk(list,ctx.createBiquadFilter());n.type=type;n.frequency.setValueAtTime(f,ctx.currentTime);if(q)n.Q.setValueAtTime(q,ctx.currentTime);return n}
  function loop(ctx,list,buffer,offset=0){const s=mk(list,ctx.createBufferSource());s.buffer=buffer;s.loop=true;s.start(ctx.currentTime,offset%buffer.duration);return s}
  /* 固定的輸出：床（依狀態退後）→ 音量 → 喇叭；遠處聲音另經過挖頻與城堡殘響 */
  function makeRig(ctx,out){
    const nodes=[],level=gainNode(ctx,nodes,volumeGain(volume)),duck=gainNode(ctx,nodes,0);
    duck.connect(level);level.connect(out);
    const farIn=gainNode(ctx,nodes,FAR_LEVEL),dip=filter(ctx,nodes,"notch",DIP,.9),dull=filter(ctx,nodes,"lowpass",950,.5),dry=gainNode(ctx,nodes,.55);
    farIn.connect(dip);dip.connect(dull);dull.connect(dry);dry.connect(duck);
    const impulse=typeof AudioSfx!=="undefined"?AudioSfx.impulse?.(ctx):null;
    if(impulse&&ctx.createConvolver){
      const conv=mk(nodes,ctx.createConvolver()),wet=gainNode(ctx,nodes,.55);
      conv.normalize=false;conv.buffer=impulse;dull.connect(conv);conv.connect(wet);wet.connect(duck);
    }
    return{ctx,out,level,duck,farIn,nodes};
  }
  /* 一區的底：一套固定的節點 */
  function makeDeck(rig,name,fadeIn){
    const {ctx}=rig,B=BEDS[name],nodes=[],sources=[],t=ctx.currentTime,deck=gainNode(ctx,nodes,0);
    deck.gain.linearRampToValueAtTime(TRIM[name],t+fadeIn);deck.connect(rig.duck);
    const src=(buffer,offset)=>{const s=loop(ctx,nodes,buffer,offset);sources.push(s);return s};
    const low=filter(ctx,nodes,"lowpass",B.low[0],.6),lowGain=gainNode(ctx,nodes,B.low[1]*.5);
    src(noise(ctx),0).connect(low);low.connect(lowGain);lowGain.connect(deck);
    const [f,q,g,depth,sweep]=B.air,air=filter(ctx,nodes,"bandpass",f,q),airGain=gainNode(ctx,nodes,g*.5);
    src(noise(ctx),3.1).connect(air);air.connect(airGain);airGain.connect(deck);
    const mod=src(gust(ctx),Math.abs(hash(name))%2300/100),swell=gainNode(ctx,nodes,g*.5*depth),bend=gainNode(ctx,nodes,sweep);
    mod.connect(swell);swell.connect(airGain.gain);mod.connect(bend);bend.connect(air.frequency);
    if(B.drone&&ctx.createOscillator){
      const [f1,f2,level]=B.drone,soft=filter(ctx,nodes,"lowpass",620),dg=gainNode(ctx,nodes,level*.45);
      soft.connect(dg);dg.connect(deck);
      for(const [freq,type,detune] of [[f1,"triangle",-4],[f2,"triangle",5],[f2*2.003,"sine",0]]){
        const o=mk(nodes,ctx.createOscillator());o.type=type;o.frequency.setValueAtTime(freq,t);o.detune?.setValueAtTime(detune,t);o.connect(soft);o.start(t);sources.push(o);
      }
    }
    const [kind,dGain]=B.detail,dg=gainNode(ctx,nodes,dGain);
    src(detail(ctx,kind),0).connect(dg);dg.connect(deck);
    return{name,deck,nodes,sources,done:false};
  }
  function release(d,sec=XFADE){
    if(!d||d.done)return;d.done=true;
    const g=d.deck.gain,ctx=d.deck.context,t=ctx.currentTime;
    try{g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(0,t+sec)}catch(e){}
    for(const s of d.sources)try{s.stop(t+sec+.05)}catch(e){}
    const last=d.sources[0],clean=()=>drop(d.nodes);
    if(sec<=.05||!last){clean()}else last.onended=clean;
  }
  /* 放一個遠處的聲音 */
  function playFar(rig,kind,variant,pan,level,at=0){
    const {ctx}=rig,nodes=[],s=mk(nodes,ctx.createBufferSource());
    s.buffer=farBuffer(ctx,kind,variant);
    let tail=s;
    if(ctx.createStereoPanner){const p=mk(nodes,ctx.createStereoPanner());p.pan.setValueAtTime(pan,ctx.currentTime);s.connect(p);tail=p}
    const g=gainNode(ctx,nodes,level);tail.connect(g);g.connect(rig.farIn);
    s.onended=()=>{drop(nodes);far.delete(s)};
    far.add(s);s.start(at||ctx.currentTime);
    return s;
  }

  /* ---------- 現在是哪一區、要多大聲 ---------- */
  const shown=id=>{const e=document.getElementById(id);return !!e&&!e.classList.contains("hidden")};
  function sense(){
    if(shown("scr-title")||shown("scr-select")||shown("scr-student"))return{bed:null,state:"off"};
    if(shown("scr-main"))return{bed:undefined,state:shown("view-room")?"off":"soft"}; /* 老師講課時停；看地圖、裝備時沿用原區 */
    const menu=["cloudPanel","pausePanel","settingsPanel","slotPanel","teacherPanel","helpPanel","jobPanel"].some(shown);
    const s=typeof battleScene!=="undefined"?battleScene:null;
    if(!s?.cfg||!s.sys?.settings||s.sys.settings.status<4)return{bed:undefined,state:menu?"soft":"play"};
    const q=s.mode==="quest"?s.quest:null,room=q?.key;
    const bg=room&&((typeof Castle!=="undefined"&&Castle.roomDef?.(room)?.bg)||(typeof ZONES!=="undefined"&&ZONES.rooms[room]?.bg));
    const bed=s.mode==="boss"?"crypt":bedFor(q?.zoneId,bg,room);
    let state="play";
    if(q){const ui=typeof QuestUi!=="undefined"?QuestUi.mode:"";if(ui)state=ui==="say"?"talk":"think"}
    else if(s.mode==="boss"&&["brief","answer","followup","wrong"].includes(s.bossFight?.phase))state="think";
    if(menu&&state!=="think")state="soft";
    return{bed,state};
  }

  let rig=null,deck=null,level=0,nextFar=0,timer=0,hushUntil=0,hushTo=1;
  const far=new Set();
  const api={clock:()=>performance.now(),random:Math.random};
  function stop(sec=.05){
    release(deck,sec);deck=null;level=0;nextFar=0;
    if(!rig)return;
    const old=rig;rig=null;
    for(const s of far)try{s.stop()}catch(e){}
    try{const g=old.duck.gain,t=old.ctx.currentTime;g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(0,t+sec)}catch(e){}
    if(sec<=.05)drop(old.nodes);else setTimeout(()=>drop(old.nodes),sec*1000+120);
  }
  function tick(){
    try{
      if((typeof muted!=="undefined"&&muted)||document.hidden||!volume){stop();return}
      const bus=typeof AudioSfx!=="undefined"?AudioSfx.bus?.(true):null;
      if(!bus)return; /* 還沒有手勢解鎖 */
      if(rig&&rig.ctx!==bus.ctx)stop(0);
      const now=sense(),want=LEVEL[now.state]*(api.clock()<hushUntil?hushTo:1),bed=now.bed===undefined?deck?.name:now.bed;
      if(!bed){if(deck||rig)stop(.6);return}
      if(!want){if(rig&&level!==0){ramp(0,.5);nextFar=api.clock()+between(EVENT)} /* 回來以後不要馬上冒一聲 */if(deck&&deck.name!==bed){release(deck);deck=null}return}
      rig||=makeRig(bus.ctx,bus.out);
      if(deck?.name!==bed){release(deck);deck=makeDeck(rig,bed,XFADE);nextFar=api.clock()+between(EVENT)*.6}
      if(level!==want)ramp(want,want<level?.35:.9);
      const t=api.clock();
      if(nextFar&&t>=nextFar){
        if(now.state==="play"||now.state==="talk")fire();
        nextFar=t+between(EVENT);
      }
    }catch(e){} /* 環境聲壞掉不能影響遊戲 */
  }
  const between=([a,b])=>a+api.random()*(b-a);
  function ramp(to,sec){
    level=to;const g=rig.duck.gain,t=rig.ctx.currentTime;
    g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(to,t+sec);
  }
  let lastKind="";
  function fire(){
    if(!rig||!deck||far.size>=2)return null;
    const list=BEDS[deck.name].far;let kind=list[Math.floor(api.random()*list.length)];
    if(kind===lastKind)kind=list[(list.indexOf(kind)+1)%list.length];
    lastKind=kind;
    const pan=(api.random()<.5?-1:1)*(.25+api.random()*.65);
    playFar(rig,kind,Math.floor(api.random()*2),pan,.5+api.random()*.35);
    return{kind,pan};
  }
  /* 離線算一段（試聽檔、量響度用）：同一套接線，out＝ctx.destination，音量照預設 */
  function render(ctx,name,seconds,{seed=1,master=.9,events=true}={}){
    const out=ctx.createGain();out.gain.value=master;out.connect(ctx.destination);
    const r=makeRig(ctx,out);r.duck.gain.value=1;r.duck.gain.setValueAtTime(1,0);
    makeDeck(r,name,.5);
    const rnd=seeded(hash(name)+seed),list=BEDS[name].far,used=[];
    if(events)for(let t=2+rnd()*3,k=0;t<seconds-2;t+=6+rnd()*14,k++){
      const kind=list[k%list.length];used.push([t,kind]);
      playFar(r,kind,k%2,(k%2?1:-1)*(.3+rnd()*.6),.5+rnd()*.35,t);
    }
    return used;
  }

  /* 劇情演出：底聲暫時壓低，時間到自己回來 */
  function hush(ms,to){hushUntil=api.clock()+ms;hushTo=to;tick()}
  function setVolume(v){
    volume=Math.max(0,Math.min(100,Math.round(+v||0)));
    try{localStorage.setItem(KEY,volume)}catch(e){}
    if(rig)rig.level.gain.setTargetAtTime(volumeGain(volume),rig.ctx.currentTime,.03);
    tick();
  }
  function init(){
    if(timer)return;timer=setInterval(tick,250);
    document.addEventListener("visibilitychange",()=>{if(document.hidden)stop()});
    addEventListener("pagehide",()=>stop());
    const r=document.getElementById("vol-amb"),o=document.getElementById("vol-amb-val");
    if(r){const show=()=>{r.value=volume;o.textContent=volume+"%"};show();r.addEventListener("input",()=>{setVolume(r.value);show()})}
  }
  /* 用 defineProperties：Object.assign 會把 getter 當下的值抄走，之後永遠不變 */
  Object.defineProperties(api,{volume:{get:()=>volume},bed:{get:()=>deck?.name||null},level:{get:()=>level}});
  return Object.assign(api,{BEDS,bedFor,init,tick,fire,stop,render,sense,setVolume,hush,stats:()=>({nodes:live,far:far.size})});
})();
Ambience.init();
