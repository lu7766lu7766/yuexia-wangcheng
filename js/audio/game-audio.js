/* 原 game.js 拆出，載入順序見 index.html，不可調換。
   本檔：音效與靜音：音效檔清單 SFX_FILES、哪個事件放哪個聲音 sfxCues、殘響、AudioSfx、playSfx。 */
"use strict";
/* v21 WebAudio 合成音效（無外部檔）＋靜音（v31 強化：首次手勢解鎖、背景/中斷恢復、Master匯流排防爆音疊音、立即靜音、動作回饋與跳躍落地音） */
function readMutedPref(){try{return localStorage.getItem("wangcheng-muted")==="1"}catch(e){return false}}
function writeMutedPref(v){try{localStorage.setItem("wangcheng-muted",v?"1":"0")}catch(e){}}
let audioCtx=null,muted=readMutedPref();
/* v58 音效檔：揮擊、出手、命中分開，三職各有自己的聲音；n 是版本數，job 表示只有該職業要載入 */
const SFX_FILES=/*SFX*/{"swing-hammer":{"n":4,"job":"builder","v":99},"swing-wrench":{"n":4,"job":"mechanic","v":97},"throw-wrench":{"n":2,"job":"mechanic","v":97},"charge":{"n":3,"v":9319},"cast-bolt":{"n":4,"job":"appraiser","v":99},"cast-heavy":{"n":2,"job":"appraiser","v":99},"hit-hammer":{"n":4,"job":"builder","v":99},"hit-wrench":{"n":4,"job":"mechanic","v":97},"hit-magic":{"n":4,"v":99},"hit-magic-heavy":{"n":2,"job":"appraiser","v":99},"hit-claw":{"n":3,"v":97},"crit":{"n":2,"v":97},"kill":{"n":3,"v":99},"light":{"n":3,"v":96},"guard":{"n":3,"job":"builder","v":96},"hurt":{"n":3,"v":9319},"dash":{"n":3,"v":9319},"jump":{"n":3,"v":9319},"land":{"n":3,"v":9319},"land-hard":{"n":2,"v":9319},"quake":{"n":1,"job":"builder","v":9319},"blades":{"n":1,"job":"mechanic","v":9319},"stars":{"n":1,"job":"appraiser","v":9319},"swing-claw":{"n":3,"v":97},"wolf":{"n":1,"v":9319},"bat":{"n":1,"v":9319},"mist":{"n":1,"v":9319},"revert":{"n":1,"v":9319},"boom":{"n":1,"v":9319},"crash":{"n":1,"v":9319},"door":{"n":1,"v":9319},"foe-warn":{"n":4,"v":96},"foe-roar":{"n":2,"v":9319},"foe-paper":{"n":2,"v":9319},"foe-ink":{"n":2,"v":9319},"foe-spell":{"n":2,"v":9319},"foe-blade":{"n":4,"v":96},"prop-stamp":{"n":2,"v":9319},"prop-spark":{"n":2,"v":9319},"door-locked":{"n":1,"v":9319},"gear-equip":{"n":2,"v":9319},"shield-break":{"n":1,"v":9319},"boss-heavy":{"n":1,"v":9319},"npc-talk":{"n":2,"v":9319},"ui-click":{"n":2,"v":9319},"quiz-ok":{"n":1,"v":9319},"quiz-wrong":{"n":1,"v":9319},"stage-clear":{"n":1,"v":9319},"level-up":{"n":1,"v":9319},"loot-get":{"n":1,"v":96},"heart-heal":{"n":1,"v":9319},"prop-bell":{"n":1,"v":9319},"save-chime":{"n":1,"v":96},"hero-revive":{"n":1,"v":9319},"hero-down":{"n":1,"v":9319},"gag-meow":{"n":2,"job":"builder","v":9319},"gag-slap":{"n":2,"job":"mechanic","v":9319},"gag-pop":{"n":2,"job":"appraiser","v":9319},"pipe-turn":{"n":1,"v":85,"z":"pro-02"},"ball-send":{"n":1,"v":85,"z":"pro-02"},"ball-roll":{"n":1,"v":85,"z":"pro-02"},"ball-drop":{"n":1,"v":85,"z":"pro-02"},"desk-bell":{"n":1,"v":85,"z":"pro-02"},"reply-in":{"n":1,"v":85,"z":"pro-02 pro-04"},"gate-valve":{"n":1,"v":85,"z":"pro-02 pro-04 pro-05"},"puzzle-solved":{"n":1,"v":9319},"chest-open":{"n":1,"v":9319},"cart-roll":{"n":1,"v":87,"z":"pro-03"},"cart-stop":{"n":1,"v":87,"z":"pro-03"},"switch-throw":{"n":1,"v":87,"z":"pro-03 ch1-stack ch1-giant"},"turn-table":{"n":1,"v":87,"z":"pro-03"},"recall-bell":{"n":1,"v":87,"z":"pro-03 ch1-frames"},"bridge-piece":{"n":1,"v":87,"z":"pro-03"},"gate-open":{"n":1,"v":87,"z":"trunk pro-01 pro-02 pro-03 pro-04 pro-05 ch1 ch1-stack ch1-frames ch1-giant"},"belt-run":{"n":1,"v":88,"z":"pro-04"},"belt-flap":{"n":1,"v":88,"z":"pro-04"},"seal-stamp":{"n":1,"v":88,"z":"pro-04"},"patch-in":{"n":1,"v":88,"z":"pro-04"},"repair-done":{"n":1,"v":88,"z":"pro-04"},"gate-shut":{"n":1,"v":89,"z":"pro-05"},"stone-grow":{"n":1,"v":89,"z":"pro-05"},"slab-grow":{"n":1,"v":90,"z":"ch1-stack ch1-boss"},"stone-shrink":{"n":1,"v":89,"z":"pro-05"},"order-wrong":{"n":1,"v":9319,"z":"pro-05"},"frame-fall":{"n":1,"v":90,"z":"ch1-stack"},"rack-click":{"n":1,"v":90,"z":"ch1-stack"},"stone-pick":{"n":1,"v":90,"z":"ch1-stack ch1-frames ch1-giant ch1-boss"},"stone-put-sm":{"n":1,"v":90,"z":"ch1-stack ch1-frames ch1-giant ch1-boss"},"stone-put-md":{"n":1,"v":90,"z":"ch1-stack ch1-frames ch1-giant ch1-boss"},"stone-put-lg":{"n":1,"v":90,"z":"ch1 ch1-stack ch1-frames ch1-giant ch1-boss"},"portal-in":{"n":1,"v":90,"z":"ch1-boss ch1-frames"},"portal-bounce":{"n":1,"v":90,"z":"ch1-boss ch1-frames"},"giant-stand":{"n":1,"v":90,"z":"ch1-boss ch1-giant"},"name-tag-set":{"n":1,"v":90,"z":"ch1-boss"},"giant-sit":{"n":1,"v":90,"z":"ch1-giant"},"wing-flap":{"n":1,"v":90,"z":"ch1-giant"},"bird-chirp":{"n":1,"v":90,"z":"ch1-giant"},"dove-coo":{"n":2,"v":98,"z":"pro-02"},"dove-wing":{"n":1,"v":98,"z":"pro-02"},"gauge-steam":{"n":1,"v":90,"z":"ch1-giant"},"painting-alive":{"n":1,"v":90,"z":"ch1-frames"},"frame-wrong":{"n":1,"v":9319,"z":"ch1-frames"},"story-knock":{"n":1,"v":99,"z":"pro-02","x":"mp3"},"story-whisper":{"n":1,"v":99,"z":"pro-05","x":"mp3"},"story-murmur":{"n":1,"v":99,"z":"ch1","x":"mp3"},"story-hum":{"n":1,"v":99,"z":"pro-01","x":"mp3"},"step-stone-builder":{"n":2,"v":94,"g":1,"job":"builder"},"step-stone-mechanic":{"n":2,"v":94,"g":1,"job":"mechanic"},"step-stone-appraiser":{"n":2,"v":94,"g":1,"job":"appraiser"},"step-stone-wolf":{"n":2,"v":94,"g":1},"step-wood-builder":{"n":2,"v":94,"g":1,"job":"builder"},"step-wood-mechanic":{"n":2,"v":94,"g":1,"job":"mechanic"},"step-wood-appraiser":{"n":2,"v":94,"g":1,"job":"appraiser"},"step-wood-wolf":{"n":2,"v":94,"g":1},"step-metal-builder":{"n":2,"v":94,"g":1,"job":"builder"},"step-metal-mechanic":{"n":2,"v":94,"g":1,"job":"mechanic"},"step-metal-appraiser":{"n":2,"v":94,"g":1,"job":"appraiser"},"step-metal-wolf":{"n":2,"v":94,"g":1},"step-earth-builder":{"n":2,"v":94,"g":1,"job":"builder"},"step-earth-mechanic":{"n":2,"v":94,"g":1,"job":"mechanic"},"step-earth-appraiser":{"n":2,"v":94,"g":1,"job":"appraiser"},"step-earth-wolf":{"n":2,"v":94,"g":1},"foe-bone-hurt":{"n":2,"v":97,"g":1},"foe-paper-hurt":{"n":2,"v":97,"g":1},"foe-stone-hurt":{"n":2,"v":94,"g":1},"foe-ink-hurt":{"n":2,"v":97,"g":1},"foe-iron-hurt":{"n":2,"v":97,"g":1},"foe-spirit-hurt":{"n":2,"v":97,"g":1},"foe-bird-hurt":{"n":2,"v":97,"g":1},"foe-bug-hurt":{"n":2,"v":96,"g":1},"foe-wood-hurt":{"n":2,"v":97,"g":1},"foe-flesh-hurt":{"n":2,"v":97,"g":1},"loot-rare":{"n":1,"v":94,"g":1},"loot-legend":{"n":1,"v":94,"g":1},"goldimp-in":{"n":1,"v":94,"g":1},"goldimp-out":{"n":1,"v":94,"g":1},"die-skeleton":{"n":2,"v":94,"g":1,"x":"mp3"},"die-hound":{"n":2,"v":94,"g":1,"x":"mp3"},"die-archer":{"n":2,"v":94,"g":1,"x":"mp3"},"die-gargoyle":{"n":2,"v":94,"g":1,"x":"mp3"},"die-boneguard":{"n":2,"v":94,"g":1,"x":"mp3"},"die-rollbug":{"n":2,"v":94,"g":1,"x":"mp3"},"die-imp":{"n":2,"v":94,"g":1,"x":"mp3"},"die-merman":{"n":2,"v":94,"g":1,"x":"mp3"},"die-raven":{"n":2,"v":94,"g":1,"x":"mp3"},"hero-fall-m":{"n":2,"v":94,"g":1,"x":"mp3"},"hero-fall-f":{"n":2,"v":94,"g":1,"x":"mp3"},"die-ghost":{"n":2,"v":94,"g":1,"x":"mp3"},"die-spider":{"n":2,"v":94,"g":1,"x":"mp3"},"die-clockwork":{"n":2,"v":94,"g":1,"x":"mp3"},"die-mimic":{"n":2,"v":94,"g":1,"x":"mp3"},"die-inkslime":{"n":2,"v":94,"g":1,"x":"mp3"},"die-quill":{"n":2,"v":94,"g":1,"x":"mp3"},"die-grimoire":{"n":2,"v":94,"g":1,"x":"mp3"},"die-snakehead":{"n":2,"v":94,"g":1,"x":"mp3"},"die-rubble":{"n":2,"v":94,"g":1,"x":"mp3"},"die-portrait":{"n":2,"v":94,"g":1,"x":"mp3"},"die-ink":{"n":2,"v":94,"g":1,"x":"mp3"},"die-guard-mason":{"n":2,"v":94,"g":1,"x":"mp3"},"die-guard-frame":{"n":2,"v":94,"g":1,"x":"mp3"},"die-guard-headless":{"n":2,"v":94,"g":1,"x":"mp3"},"die-messenger":{"n":2,"v":94,"g":1,"x":"mp3"},"die-nameless":{"n":2,"v":94,"g":1,"x":"mp3"},"die-boss-skeleton":{"n":2,"v":94,"g":1,"x":"mp3"},"die-boss-gargoyle":{"n":2,"v":94,"g":1,"x":"mp3"},"die-boss-imp":{"n":2,"v":94,"g":1,"x":"mp3"},"die-boss-grimoire":{"n":2,"v":94,"g":1,"x":"mp3"}}/*SFX*/;
/* z＝只有這幾區會用的機關音效（空白分隔）：進到那一區才下載，不算進第一次載入。
   g＝v94 腳步、怪聲、掉寶：進了場面在背景抓（sfx-world.js），一樣不算進第一次載入 */
const zoneSounds=zone=>Object.keys(SFX_FILES).filter(k=>SFX_FILES[k].z?.split(" ").includes(zone));
const sfxPath=(name,i)=>"assets/sfx"+(SFX_FILES[name].v||58)+"/"+name+"-"+i+"."+(SFX_FILES[name].x||"wav"); /* v＝哪一版換過，換音檔一律換資料夾；x＝副檔名 */
/* 遊戲事件 → 要播的檔案 [名稱, 音量, 音高]；命中可以疊暴擊與擊破 */
function sfxCues(kind,opts={}){
  const {job=S.job,stage=0,form,src}=opts;
  switch(kind){
    case "attack": /* 揮空要比命中小很多：半分鐘會聽到四、五十次 */
      if(form==="狼")return [["swing-claw",.9]];
      if(form==="蝙蝠")return [["bat",.7,1.1]];
      if(form==="霧")return [["mist",.7,1.15]];
      if(job==="appraiser")return [["charge",[.3,.34,.6][stage],[1.12,1.04,.9][stage]]];
      if(job==="mechanic")return stage===2?[["throw-wrench",.78]]:[["swing-wrench",.6,stage?.95:1.05]];
      return [["swing-hammer",[.52,.58,.72][stage],[1.1,1.02,.88][stage]]];
    case "cast":return stage===2?[["cast-heavy"]]:[["cast-bolt",.72,stage?.95:1.04]]; /* 法球離開杖尖的那一刻 */
    case "magicStart":return [["charge",.9,.8]];
    case "magic":return [[{builder:"quake",mechanic:"blades",appraiser:"stars"}[job]]];
    case "hit":{
      if(opts.guard)return [["guard"]];
      if(opts.crash)return [["crash"]];
      if(!src)return [["light",.8]];
      const cues=src==="magic"&&job==="appraiser"&&stage===2?[["hit-magic-heavy"]]:[["hit-"+src,([.88,.94,1][stage]||1)*(src==="wrench"?.85:1),[1.05,1,.9][stage]||1]];
      if(opts.crit)cues.push(["crit",.55]);
      if(opts.killed)cues.push(["kill",.58]);
      return cues;
    }
    case "hurt":return [["hurt"]];
    case "weak":return [["crit",.5,1.3]]; /* v97 打中弱點 */
    case "dash":return [["dash",.8]];
    case "boom":return [["boom"]];
    case "stardive":return [["cast-heavy"]]; /* 巨星下墜；獨立事件，小星命中時不會把它收掉 */
    case "starfall":return opts.big?[["boom",1,.8],["hit-magic-heavy",1,.8],["cast-heavy",.7,.75]]:[["cast-bolt",.55,1.2]]; /* 小星清脆、巨星低沉 */
    case "jump":return form==="霧"?[["mist",.4,1.3]]:opts.air?[["jump",.6,1.28],["dash",.3,1.35]]:[["jump",.6,form==="狼"?.9:1]];
    case "land":return opts.hard?[["land-hard",.85]]:[["land",.5]];
    case "door":return [["door",.8]];
    case "heal":return [["heart-heal"]];
    case "transform":return opts.revert?[["revert",.7]]:[[{狼:"wolf",蝙蝠:"bat",霧:"mist"}[form]||"mist",.85]];
  }
  return SFX_FILES[kind]?[[kind,(SFX_MIX[kind]||1)*(opts.gain??1),opts.rate||1,opts.jitter,opts.index]]:[]; /* 依情境命名的聲音：事件名就是檔名 */
}
/* 實戰混音後的微調：預兆要最先聽到，怒吼不炸耳 */
const SFX_MIX={"foe-warn":1.45,"foe-roar":.65,"shield-break":1.1,"boss-heavy":.85,"quiz-ok":.82,"quiz-wrong":.78,"puzzle-solved":.86,
  "gag-meow":.65,"gag-slap":.65,"gag-pop":.65,"loot-rare":.9,"save-chime":.75,"hero-fall-m":.8,"hero-fall-f":.8};
/* 腳步要小；怪的聲音比命中聲小，不蓋掉打擊感 */
for(const k in SFX_FILES){const m=SFX_FILES[k].g&&/^(?:step-[a-z]+-(builder|mechanic|appraiser|wolf)|foe-[a-z]+-(hurt)|(die)-.+)$/.exec(k);
  if(m)SFX_MIX[k]={builder:.23,mechanic:.2,appraiser:.18,wolf:.18,hurt:.5,die:.56}[m[1]||m[2]||m[3]]}
const WARN_CLEAR={ms:320,gain:.5,kinds:["attack","hit","land","dash"]}; /* 預兆響起的瞬間，自己的動作聲退一步（腳步、怪聲也一樣） */
/* 城堡殘響（石造大教堂）：脈衝用程式算出來，不下載檔案。seconds＝尾音長度，pre＝第一道回聲前的空檔。 */
const REVERB={seconds:1.6,pre:.018,wet:.7};
/* 壓縮器後面的天花板：knee 以下原封不動，超過的部分平滑收在 top 以內，疊再多聲也不削波 */
const SFX_CEILING={knee:.9,top:.99};
/* 每種事件送多少進殘響（0＝乾聲）。連打的聲音要乾，才不會糊成一片。 */
const REVERB_MUCH=.6,REVERB_MID=.28,REVERB_DRY=0,REVERB_OTHER=.1;
const SFX_REVERB={
  /* 送多：鐘、解謎、過關、升級、答題、門、寶箱、低吼、Boss 重擊、倒下、變身 */
  "prop-bell":REVERB_MUCH,"desk-bell":REVERB_MUCH,"recall-bell":REVERB_MUCH,"puzzle-solved":REVERB_MUCH,"stage-clear":REVERB_MUCH,"level-up":REVERB_MUCH,
  "quiz-ok":REVERB_MUCH,"quiz-wrong":REVERB_MUCH,"order-wrong":REVERB_MUCH,"frame-wrong":REVERB_MUCH,door:REVERB_MUCH,"door-locked":REVERB_MUCH,
  "gate-open":REVERB_MUCH,"gate-shut":REVERB_MUCH,"chest-open":REVERB_MUCH,"portal-in":REVERB_MUCH,"foe-roar":REVERB_MUCH,"boss-heavy":REVERB_MUCH,
  "shield-break":REVERB_MUCH,"hero-down":REVERB_MUCH,"hero-fall-m":REVERB_MUCH,"hero-fall-f":REVERB_MUCH,"hero-revive":REVERB_MUCH,transform:REVERB_MUCH,
  "loot-rare":REVERB_MUCH,"loot-legend":REVERB_MUCH,"goldimp-in":REVERB_MUCH,"goldimp-out":REVERB_MUCH,
  /* 中等：大絕、重擊、大型機關 */
  magic:REVERB_MID,magicStart:REVERB_MID,stardive:REVERB_MID,boom:REVERB_MID,crash:REVERB_MID,heal:REVERB_MID,"heart-heal":REVERB_MID,"save-chime":REVERB_MID,
  "giant-stand":REVERB_MID,"giant-sit":REVERB_MID,"stone-put-lg":REVERB_MID,"frame-fall":REVERB_MID,"painting-alive":REVERB_MID,"bridge-piece":REVERB_MID,
  /* 乾聲：普攻揮空、跳、落地、介面 */
  attack:.05,jump:REVERB_DRY,land:REVERB_DRY,"ui-click":REVERB_DRY,"npc-talk":REVERB_DRY,"gear-equip":REVERB_DRY,"rack-click":REVERB_DRY
}; /* 沒列到的（小機關、怪物出招、拾取）＝REVERB_OTHER */
/* 同一種事件依輕重再分：一般命中很少，暴擊、擊倒、第三段才多一點 */
function reverbAmount(kind,opts={}){
  if(kind==="hit")return opts.crash?REVERB_MID:opts.light?REVERB_DRY:opts.guard?.06:opts.crit||opts.killed||opts.stage===2?.22:.12;
  if(kind==="land")return opts.hard?.08:REVERB_DRY;
  if(kind==="starfall")return opts.big?REVERB_MID:.08;
  if(kind.startsWith("step-"))return .12; /* 石城裡的一點回音 */
  if(kind.startsWith("die-"))return .22;
  if(/^foe-[a-z]+-hurt$/.test(kind))return .1;
  return SFX_REVERB[kind]??REVERB_OTHER;
}
/* 新聲音缺檔時，用最接近的合成音頂替 */
const SFX_BACKUP={"foe-roar":"dread","foe-warn":"dread","foe-paper":"dash","foe-ink":"cast","foe-spell":"cast","foe-blade":"dash",
  "prop-stamp":"land","prop-bell":"reveal","prop-spark":"cast","door-locked":"latch","gear-equip":"latch","ui-click":"latch","save-chime":"latch",
  "loot-get":"latch","chest-open":"door","gag-meow":"dash","gag-slap":"hit","gag-pop":"cast","npc-talk":"dash",
  "quiz-wrong":"dread","order-wrong":"dread","frame-wrong":"dread","quiz-ok":"reveal","puzzle-solved":"reveal","stage-clear":"reveal","level-up":"reveal",
  "shield-break":"starfall","boss-heavy":"starfall","hero-down":"hurt","hero-revive":"heal","heart-heal":"heal",
  "loot-rare":"reveal","loot-legend":"reveal","goldimp-in":"reveal","goldimp-out":"reveal"};
const AudioSfx=(()=>{
 const MAX_VOICES=10,MASTER_LEVEL=.9;
 const COOLDOWN_MS={attack:45,cast:45,magic:90,hit:38,hurt:90,jump:75,land:110,door:180,reveal:140,transform:90,heal:80,"ui-click":60,"foe-warn":120,"foe-spell":60,"shield-break":120};
 let masterGain=null,sfxGain=null,sfxLevel=1,limiter=null,noiseBuf=null,boundCtx=null,unlocked=false,lastGestureAt=0,pending=null,resuming=null;
 const activeVoices=new Set(),lastPlayedAt={};
 let reverb=null,impulse=null,reverbBroken=null;
 const nowMs=()=>typeof performance!=="undefined"&&performance.now?performance.now():Date.now();
 const isRunning=ctx=>!!ctx&&ctx.state==="running";
 const needsResume=ctx=>!!ctx&&ctx.state!=="running"&&ctx.state!=="closed";
 function buildNoise(ctx){
  if(typeof ctx.createBuffer!=="function")return null;
  try{
   const sr=ctx.sampleRate||44100,len=Math.max(64,Math.floor(sr*.16));
   const buf=ctx.createBuffer(1,len,sr),ch=buf.getChannelData(0);
   let prev=0;
   for(let i=0;i<len;i++){prev=prev*.62+(Math.random()*2-1)*.38;ch[i]=prev}
   return buf;
  }catch(e){return null}
 }
 /* 石造空間的脈衝：衰減噪音，越後面越悶（高頻衰得快），前面加幾道牆面早期反射。能量正規化，送出量才好估。 */
 function buildImpulse(ctx){
  const sr=ctx.sampleRate||44100,len=Math.floor(sr*REVERB.seconds),from=Math.floor(sr*REVERB.pre),buf=ctx.createBuffer(2,len,sr);
  for(let c=0;c<2;c++){
   const h=buf.getChannelData(c);
   let low=0,energy=0;
   for(let i=from;i<len;i++){
    const k=(i-from)/(len-from);
    low+=(.05+.7*(1-k)**3)*(Math.random()*2-1-low);
    h[i]=low*10**(-3*k)*Math.min(1,(i-from)/(sr*.008));
   }
   for(const [ms,g] of c?[[23,.32],[41,-.24],[67,.17]]:[[19,.32],[37,-.25],[59,.18]])h[Math.floor(sr*ms/1000)]+=g;
   for(let i=0;i<len;i++)energy+=h[i]*h[i];
   const scale=1/Math.sqrt(energy||1);
   for(let i=0;i<len;i++)h[i]*=scale;
  }
  return buf;
 }
 /* 送出匯流排：第一次能出聲、又真的需要時才建立。建不起來就照舊播乾聲。 */
 function ensureReverb(ctx){
  if(reverb?.ctx===ctx)return reverb;
  if(reverbBroken===ctx||typeof ctx.createConvolver!=="function"||typeof ctx.createBuffer!=="function")return null;
  try{
   if(impulse?.ctx!==ctx)impulse={ctx,buffer:buildImpulse(ctx)};
   const input=ctx.createGain(),conv=ctx.createConvolver(),wet=ctx.createGain();
   conv.normalize=false;conv.buffer=impulse.buffer;wet.gain.setValueAtTime(REVERB.wet,ctx.currentTime||0);
   input.connect(conv);conv.connect(wet);wet.connect(sfxGain);
   reverb={ctx,input,conv,wet,buses:new Map()};
   return reverb;
  }catch(e){reverbBroken=ctx;return null}
 }
 /* 這一聲要接到哪裡：同樣送出量共用一個節點，乾聲接原本的音效音量，另一路送進殘響 */
 function outputFor(ctx,amount){
  const r=amount>0?ensureReverb(ctx):null;
  if(!r)return sfxGain||ctx.destination;
  let bus=r.buses.get(amount);
  if(!bus){
   try{
    const dry=ctx.createGain(),send=ctx.createGain();
    send.gain.setValueAtTime(amount,ctx.currentTime||0);
    dry.connect(sfxGain);dry.connect(send);send.connect(r.input);
    bus={dry,send};r.buses.set(amount,bus);
   }catch(e){return sfxGain}
  }
  return bus.dry;
 }
 /* 停止全部、靜音、切到背景：連還在迴盪的尾音一起收掉，下一聲再重建 */
 function flushReverb(){
  const r=reverb;
  if(!r)return;
  reverb=null;
  try{
   const t=r.ctx.currentTime||0,g=r.wet.gain;
   g.cancelScheduledValues(t);g.setValueAtTime(REVERB.wet,t);g.linearRampToValueAtTime(0,t+.008);
  }catch(e){}
  setTimeout(()=>{
   for(const n of [r.wet,r.conv,r.input,...[...r.buses.values()].flatMap(b=>[b.dry,b.send])])try{n.disconnect()}catch(e){}
  },40);
 }
 function flushPending(){
  if(!pending||muted||!isRunning(audioCtx))return;
  const item=pending;pending=null;
  if(nowMs()-item.at<=160)dispatch(item.kind,item.opts,true);
 }
 /* 回傳壓縮器要接的節點；建不起來就直接接喇叭 */
 function ceiling(ctx){
  if(typeof ctx.createWaveShaper!=="function")return ctx.destination;
  try{
   const node=ctx.createWaveShaper(),n=2049,curve=new Float32Array(n),{knee,top}=SFX_CEILING,room=top-knee;
   for(let i=0;i<n;i++){
    const x=i*2/(n-1)-1,a=Math.abs(x);
    curve[i]=Math.sign(x)*(a<=knee?a:knee+room*Math.tanh((a-knee)/room));
   }
   node.curve=curve;node.connect(ctx.destination);
   return node;
  }catch(e){return ctx.destination}
 }
 function ensureBus(){
  try{
   if(audioCtx&&audioCtx.state==="closed"){audioCtx=null;boundCtx=null;masterGain=null;limiter=null;noiseBuf=null;reverb=null;impulse=null;unlocked=false}
   if(!audioCtx){
    const AC=typeof window!=="undefined"&&(window.AudioContext||window.webkitAudioContext);
    if(!AC)return null;
    audioCtx=new AC();
   }
   if(boundCtx!==audioCtx||!masterGain){
    boundCtx=audioCtx;reverb=null;
    masterGain=audioCtx.createGain();
    masterGain.gain.setValueAtTime(muted?0:MASTER_LEVEL,audioCtx.currentTime||0);
    limiter=null;
    if(typeof audioCtx.createDynamicsCompressor==="function"){
     try{
      const c=audioCtx.createDynamicsCompressor(),t=audioCtx.currentTime||0;
      c.threshold.setValueAtTime(-8,t);c.knee.setValueAtTime(10,t);c.ratio.setValueAtTime(12,t);
      c.attack.setValueAtTime(.002,t);c.release.setValueAtTime(.08,t);
      masterGain.connect(c);c.connect(ceiling(audioCtx));limiter=c;
     }catch(e){limiter=null;masterGain.connect(audioCtx.destination)}
    }else masterGain.connect(audioCtx.destination);
    sfxGain=audioCtx.createGain();sfxGain.gain.setValueAtTime(sfxLevel,audioCtx.currentTime||0);sfxGain.connect(masterGain); /* 音樂直接進 masterGain，音效多一層自己的音量 */
    noiseBuf=buildNoise(audioCtx);
    const onState=()=>{if(isRunning(audioCtx)){unlocked=true;syncMasterGain(false);flushPending()}};
    if(typeof audioCtx.addEventListener==="function")audioCtx.addEventListener("statechange",onState);
    else audioCtx.onstatechange=onState;
   }
   return audioCtx;
  }catch(e){return null}
 }
 function syncMasterGain(immediateMute){
  if(!audioCtx||!masterGain)return;
  try{
   const t=audioCtx.currentTime||0,g=masterGain.gain;
   if(!isRunning(audioCtx)){g.cancelScheduledValues(t);g.setValueAtTime(muted||immediateMute?0:MASTER_LEVEL,t);return}
   if(typeof g.cancelAndHoldAtTime==="function")g.cancelAndHoldAtTime(t);
   else{const cur=Math.max(0,typeof g.value==="number"?g.value:(muted?0:MASTER_LEVEL));g.cancelScheduledValues(t);g.setValueAtTime(cur,t)}
   if(muted||immediateMute){g.linearRampToValueAtTime(0,t+.008);g.setValueAtTime(0,t+.0085)}
   else g.linearRampToValueAtTime(MASTER_LEVEL,t+.012);
  }catch(e){}
 }
 function killVoice(v,fast,slow){
  activeVoices.delete(v);
  if(!v||v.stopped)return;
  v.stopped=true;
  try{
   const t=v.ctx.currentTime||0,fade=slow||(fast?.008:.014),g=v.gain.gain;
   if(typeof g.cancelAndHoldAtTime==="function")g.cancelAndHoldAtTime(t);
   else{const cur=Math.max(0,g.value||0);g.cancelScheduledValues(t);g.setValueAtTime(cur,t)}
   g.linearRampToValueAtTime(0,t+fade);
   v.src.stop(t+fade+.002);
  }catch(e){try{v.src.stop()}catch(_){}v.cleanup()}
 }
 function stopAllVoices(fast){
  Array.from(activeVoices).forEach(v=>killVoice(v,fast));
  activeVoices.clear();
  flushReverb();
 }
 function trimPolyphony(need){
  while(activeVoices.size+need>MAX_VOICES){
   let victim=null;
   for(const v of activeVoices)if(v.low){victim=v;break} /* 先收腳步與怪聲 */
   victim||=activeVoices.values().next().value;
   if(!victim)break;
   killVoice(victim,false);
  }
 }
 function registerVoice(ctx,src,gain,nodes){
  if(ctx!==audioCtx)return null;
  const v={ctx,src,gain,stopped:false,cleanup(){
   activeVoices.delete(v);
   for(const n of nodes){try{if(n&&n.disconnect)n.disconnect()}catch(e){}}
  }};
  activeVoices.add(v);
  const done=()=>v.cleanup();
  if(typeof src.addEventListener==="function")src.addEventListener("ended",done,{once:true});
  else src.onended=done;
  return v;
 }
 function scheduleEnv(g,t0,atk,dur,peak){
  const a=Math.max(.003,atk||.005),d=Math.max(a+.012,dur||.08),p=Math.max(.0005,peak||.04);
  g.gain.setValueAtTime(0,t0);
  g.gain.linearRampToValueAtTime(p,t0+a);
  g.gain.setValueAtTime(p,t0+a);
  g.gain.exponentialRampToValueAtTime(.0001,t0+d);
  g.gain.linearRampToValueAtTime(0,t0+d+.01);
  return t0+d+.012;
 }
 function tone(ctx,dest,o){
  if(typeof ctx.createOscillator!=="function")return;
  if(ctx===audioCtx)trimPolyphony(1);
  const t0=Math.max((ctx.currentTime||0)+.0015,o.at||(ctx.currentTime||0)+.0015);
  const osc=ctx.createOscillator(),g=ctx.createGain(),nodes=[osc,g];
  osc.type=o.type||"triangle";
  const f0=Math.max(24,o.f0||440),f1=o.f1?Math.max(24,o.f1):f0,dur=Math.max(.02,o.dur||.09);
  osc.frequency.setValueAtTime(f0,t0);
  if(Math.abs(f1-f0)>.5)osc.frequency.exponentialRampToValueAtTime(f1,t0+dur);
  let tail=osc;
  if(o.filter&&typeof ctx.createBiquadFilter==="function"){
   const bf=ctx.createBiquadFilter();
   bf.type=o.filter;bf.frequency.setValueAtTime(Math.max(40,o.ff0||900),t0);
   if(o.ff1)bf.frequency.exponentialRampToValueAtTime(Math.max(40,o.ff1),t0+dur);
   if(o.q)bf.Q.setValueAtTime(o.q,t0);
   tail.connect(bf);tail=bf;nodes.push(bf);
  }
  const stopAt=scheduleEnv(g,t0,o.atk,dur,o.gain);
  tail.connect(g);g.connect(dest);
  registerVoice(ctx,osc,g,nodes);
  osc.start(t0);osc.stop(stopAt);
 }
 function burstNoise(ctx,dest,buf,o){
  if(!buf||typeof ctx.createBufferSource!=="function")return false;
  if(ctx===audioCtx)trimPolyphony(1);
  const t0=Math.max((ctx.currentTime||0)+.0015,o.at||(ctx.currentTime||0)+.0015);
  const src=ctx.createBufferSource(),g=ctx.createGain(),nodes=[src,g];
  src.buffer=buf;
  if(o.rate&&src.playbackRate)src.playbackRate.setValueAtTime(o.rate,t0);
  const dur=Math.max(.02,Math.min(buf.duration-.012,o.dur||.06));
  let tail=src;
  if(typeof ctx.createBiquadFilter==="function"){
   const bf=ctx.createBiquadFilter();
   bf.type=o.filter||"bandpass";
   bf.frequency.setValueAtTime(Math.max(50,o.ff0||800),t0);
   if(o.ff1)bf.frequency.exponentialRampToValueAtTime(Math.max(50,o.ff1),t0+dur);
   bf.Q.setValueAtTime(o.q||1.4,t0);
   tail.connect(bf);tail=bf;nodes.push(bf);
  }
  const stopAt=scheduleEnv(g,t0,o.atk||.004,dur,o.gain||.035);
  tail.connect(g);g.connect(dest);
  registerVoice(ctx,src,g,nodes);
  src.start(t0,0,dur+.014);src.stop(stopAt);
  return true;
 }
 function synth(ctx,dest,buf,kind,opts){
  opts=opts||{};
  const base=(ctx.currentTime||0)+.0015;
  if(kind==="attack"){
   const job=opts.job||(typeof S!=="undefined"&&S&&S.job)||"builder";
   const stage=opts.stage>0?Math.min(2,opts.stage):0;
   const mul=(1+stage*.075)*(.985+Math.random()*.03);
   if(job==="mechanic"){
    burstNoise(ctx,dest,buf,{at:base,filter:"bandpass",ff0:1180*mul,ff1:440*mul,q:1.9,dur:.072,atk:.005,gain:.044});
    tone(ctx,dest,{at:base,type:"triangle",f0:390*mul,f1:185*mul,dur:.068,atk:.004,gain:.04});
   }else if(job==="appraiser"){
    burstNoise(ctx,dest,buf,{at:base,filter:"bandpass",ff0:960*mul,ff1:380*mul,q:2.1,dur:.088,atk:.007,gain:.04});
    tone(ctx,dest,{at:base,type:"triangle",f0:286*mul,f1:173*mul,dur:.095,atk:.005,gain:.042});
   }else{
    burstNoise(ctx,dest,buf,{at:base,filter:"bandpass",ff0:640*mul,ff1:210*mul,q:1.6,dur:.105,atk:.009,gain:.052});
    tone(ctx,dest,{at:base,type:"triangle",f0:235*mul,f1:96*mul,dur:.095,atk:.005,gain:.048});
   }
  }else if(kind==="hit"){
   const crit=!!opts.crit,light=!!opts.light;
   tone(ctx,dest,{at:base,type:"triangle",f0:crit?245:light?260:195,f1:light?110:56,dur:crit?.11:light?.072:.09,atk:.003,gain:crit?.08:light?.046:.068});
   burstNoise(ctx,dest,buf,{at:base,filter:"bandpass",ff0:crit?1450:light?1750:1050,ff1:420,q:1.5,dur:.048,atk:.003,gain:crit?.052:.04});
   if(crit)burstNoise(ctx,dest,buf,{at:base,ff0:2100,ff1:820,q:2.4,dur:.08,atk:.003,gain:.046});
  }else if(kind==="hurt"){
   tone(ctx,dest,{at:base,type:"sawtooth",f0:265,f1:102,dur:.16,atk:.005,gain:.05,filter:"lowpass",ff0:880,ff1:320});
   tone(ctx,dest,{at:base,type:"triangle",f0:136,f1:54,dur:.14,atk:.004,gain:.05});
  }else if(kind==="magicStart"){
   synth(ctx,dest,buf,"transform",{form:"霧"});
  }else if(kind==="magic"){
   synth(ctx,dest,buf,opts.job==="mechanic"?"dash":"attack",{job:opts.job,stage:2});
  }else if(kind==="cast"){
   const heavy=opts.stage===2;
   tone(ctx,dest,{at:base,type:"triangle",f0:heavy?220:350,f1:heavy?78:140,dur:heavy?.24:.13,atk:.005,gain:.048});
   burstNoise(ctx,dest,buf,{at:base,ff0:1250,ff1:430,q:1.4,dur:.14,atk:.005,gain:.055});
  }else if(kind==="stardive"){
   tone(ctx,dest,{at:base,type:"sine",f0:900,f1:180,dur:.26,atk:.02,gain:.04});
  }else if(kind==="starfall"){
   if(opts.big)tone(ctx,dest,{at:base,type:"triangle",f0:120,f1:38,dur:.32,atk:.004,gain:.09});
   burstNoise(ctx,dest,buf,{at:base,filter:"bandpass",ff0:opts.big?900:1900,ff1:opts.big?160:700,q:1.1,dur:opts.big?.3:.08,atk:.004,gain:opts.big?.09:.04});
  }else if(kind==="dash"||kind==="boom"){
   burstNoise(ctx,dest,buf,{at:base,filter:"bandpass",ff0:1750,ff1:370,q:1.1,dur:.138,atk:.033,gain:.085});
  }else if(kind==="jump"){
   const mist=opts.form==="霧",wolf=opts.form==="狼";
   burstNoise(ctx,dest,buf,{at:base,ff0:mist?700:1180,ff1:mist?300:580,q:1.2,dur:mist?.11:.07,atk:.005,gain:.072});
   if(!mist)tone(ctx,dest,{at:base,type:"sine",f0:wolf?136:178,f1:85,dur:.052,atk:.003,gain:.034});
  }else if(kind==="land"){
   const hard=!!opts.hard;
   tone(ctx,dest,{at:base,type:hard?"triangle":"sine",f0:hard?148:118,f1:hard?45:54,dur:hard?.095:.065,atk:.004,gain:hard?.056:.035});
   burstNoise(ctx,dest,buf,{at:base,filter:"lowpass",ff0:hard?680:500,ff1:220,q:1,dur:hard?.066:.042,atk:.004,gain:hard?.035:.022});
  }else if(kind==="door"){
   synth(ctx,dest,buf,"latch",{});
   tone(ctx,dest,{at:base+.025,type:"triangle",f0:202,f1:109,dur:.24,atk:.012,gain:.066});
  }else if(kind==="latch"){
   burstNoise(ctx,dest,buf,{at:base,ff0:1810,ff1:670,q:2.1,dur:.063,atk:.003,gain:.095});
   tone(ctx,dest,{at:base+.012,type:"triangle",f0:414,f1:351,dur:.051,atk:.003,gain:.037});
  }else if(kind==="dread"){
   tone(ctx,dest,{at:base,type:"sawtooth",f0:166,f1:81,dur:.22,atk:.008,gain:.071,filter:"lowpass",ff0:790,ff1:335});
   burstNoise(ctx,dest,buf,{at:base,ff0:1020,ff1:355,q:2,dur:.14,atk:.006,gain:.062});
  }else if(kind==="reveal"){
   /* 同一個鐘擊的非整數倍泛音，高頻先消退。 */
   for(const [f0,dur,gain] of [[171,.42,.075],[286,.34,.048],[493,.25,.038],[743,.12,.028]]){
    tone(ctx,dest,{at:base,type:"sine",f0,dur,atk:.005,gain});
   }
  }else if(kind==="transform"){
   if(opts.revert){
    tone(ctx,dest,{at:base,type:"triangle",f0:262,f1:125,dur:.15,atk:.008,gain:.036});
    burstNoise(ctx,dest,buf,{at:base,filter:"bandpass",ff0:720,ff1:320,q:1.4,dur:.11,atk:.008,gain:.022});
   }else{
    const f=opts.form||"狼";
    const f0=f==="蝙蝠"?395:f==="霧"?224:168,f1=f==="蝙蝠"?184:f==="霧"?152:88;
    tone(ctx,dest,{at:base,type:"triangle",f0,f1,dur:.19,atk:.008,gain:.046});
    burstNoise(ctx,dest,buf,{at:base,filter:"bandpass",ff0:940,ff1:420,q:1.6,dur:.14,atk:.01,gain:.049});
   }
  }else if(kind==="heal"){
   tone(ctx,dest,{at:base,type:"sine",f0:297,f1:218,dur:.19,atk:.013,gain:.059});
   burstNoise(ctx,dest,buf,{at:base,ff0:750,ff1:475,q:1.2,dur:.14,atk:.012,gain:.041});
  }else{
   synth(ctx,dest,buf,SFX_BACKUP[kind]||"land",kind==="boss-heavy"?{big:true}:{});
  }
 }
 function resumeCtx(ctx,fromGesture){
  if(!needsResume(ctx)||typeof ctx.resume!=="function")return Promise.resolve();
  if(resuming&&!fromGesture)return resuming;
  try{
   const p=ctx.resume();
   if(p&&typeof p.then==="function"){
    const tracked=p.then(()=>{if(resuming===tracked)resuming=null;if(isRunning(ctx)){unlocked=true;syncMasterGain(false);flushPending()}})
                   .catch(()=>{if(resuming===tracked)resuming=null});
    resuming=tracked;
    return tracked;
   }
   if(isRunning(ctx)){unlocked=true;syncMasterGain(false);flushPending()}
  }catch(e){resuming=null}
  return Promise.resolve();
 }
 function unlock(){
  lastGestureAt=nowMs();
  if(muted||(typeof document!=="undefined"&&document.hidden))return;
  if(isRunning(audioCtx)&&unlocked)return;
  const ctx=ensureBus();if(!ctx)return;
  if((!unlocked||needsResume(ctx))&&typeof ctx.createBuffer==="function"&&typeof ctx.createBufferSource==="function"){
   try{
    const b=ctx.createBuffer(1,1,22050),s=ctx.createBufferSource();
    s.buffer=b;s.connect(masterGain||ctx.destination);s.start(0);
   }catch(e){}
  }
  if(needsResume(ctx))resumeCtx(ctx,true);
  else if(isRunning(ctx)){unlocked=true;syncMasterGain(false);flushPending()}
 }
 // 錄音檔音效：進場時載入該職業與共用的；還沒載好或載入失敗時，用上面的合成音頂替。
 const SFX_LEVEL=.5; /* 連打疊音時仍留餘裕，重擊不會被限幅器壓扁 */
 const bank=new Map(),loading=new Set(),unavailable=new Map(),bags={};
 /* 解碼共用一個環境（iPhone 同時開太多個會失敗）；舊版 Safari 只支援回呼形式 */
 let decodeCtx=null;
 const OfflineCtx=()=>window.OfflineAudioContext||window.webkitOfflineAudioContext;
 function decode(data){
  let ctx=audioCtx&&audioCtx.state!=="closed"?audioCtx:decodeCtx;
  if(!ctx)ctx=decodeCtx=new (OfflineCtx())(1,1,44100);
  return new Promise((ok,fail)=>{const p=ctx.decodeAudioData(data,ok,fail);if(p&&p.then)p.then(ok,fail)});
 }
 function prepare(job,names=Object.keys(SFX_FILES).filter(k=>!SFX_FILES[k].z&&!SFX_FILES[k].g)){
  if(muted||typeof fetch!=="function"||!(audioCtx||OfflineCtx()))return;
  const queue=[...new Set(names)].filter(name=>SFX_FILES[name]&&(!SFX_FILES[name].job||SFX_FILES[name].job===job))
   .flatMap(name=>Array.from({length:SFX_FILES[name].n},(_,i)=>[name,i]))
   .filter(([name,i])=>!bank.get(name)?.[i]&&!loading.has(name+"-"+i)&&(unavailable.get(name+"-"+i)||0)<=nowMs());
  const next=async()=>{
   while(queue.length&&!muted){
    const [name,i]=queue.shift(),id=name+"-"+i;
    if(loading.has(id)||bank.get(name)?.[i])continue;
    loading.add(id);
    try{
     const r=await fetch(sfxPath(name,i+1));
     if(!r.ok)throw Error("音效未下載");
     const buffer=await decode(await r.arrayBuffer());
     if(!bank.has(name))bank.set(name,[]);
     bank.get(name)[i]=buffer;
    }catch(e){unavailable.set(id,nowMs()+8000)}finally{loading.delete(id)}
   }
  };
  for(let i=0;i<4;i++)next();
 }
 // 每次換一個版本、音高微幅變動，連打才不會像同一聲一直重播。
 /* v95 像抽牌：一輪全部播過才重洗，而且新一輪的第一張不跟上一張一樣。隨機亂跳會出現「甲乙甲乙」，聽起來還是同一聲 */
 function nextVariant(name,n){
  if(n<2)return 0;
  const bag=bags[name]??={last:-1,left:[]};
  bag.left=bag.left.filter(i=>i<n);
  if(!bag.left.length){
   bag.left=Array.from({length:n},(_,i)=>i);
   for(let i=n-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[bag.left[i],bag.left[j]]=[bag.left[j],bag.left[i]]}
   if(bag.left[0]===bag.last)bag.left.push(bag.left.shift());
  }
  return bag.last=bag.left.shift();
 }
 /* 半分鐘會聽到幾十次的聲音：每一下的亮度（2.2 kHz 以上）再差一點，像每次敲到不同的地方 */
 const OFTEN=/^(?:swing-|hit-|foe-warn|hurt$|light$|throw-)/,SHELF={hz:2200,db:4.5};
 function playBank(ctx,cues,mix=1,out=sfxGain,delay=0,low=false){
  let played=null;
  for(const [name,gain=1,rate=1,jitter=.04,index] of cues){
   const all=(bank.get(name)||[]).filter(Boolean);
   if(!all.length)continue;
   const i=index===undefined?nextVariant(name,all.length):index%all.length, /* index＝指定左右腳或輪流的版本 */
    often=index===undefined&&OFTEN.test(name),wide=often&&jitter===.04?.06:jitter;
   const voice=playSample(ctx,all[i],SFX_LEVEL*gain*mix*(.92+Math.random()*.16),rate*(1-wide+Math.random()*wide*2),out,delay,low,often?(Math.random()*2-1)*SHELF.db:0);played??=voice||true;
  }
  return played;
 }
 function playSample(ctx,buffer,level=1,rate=1,out=sfxGain,delay=0,low=false,shelf=0){
  if(low&&activeVoices.size>=MAX_VOICES)return null; /* 滿載時腳步與怪聲直接不出 */
  trimPolyphony(1);
  const src=ctx.createBufferSource(),gain=ctx.createGain();
  src.buffer=buffer;gain.gain.setValueAtTime(level,ctx.currentTime);src.playbackRate?.setValueAtTime(rate,ctx.currentTime);gain.connect(out);
  const nodes=[src,gain];
  if(shelf&&ctx.createBiquadFilter){const f=ctx.createBiquadFilter();f.type="highshelf";f.frequency.setValueAtTime(SHELF.hz,ctx.currentTime);f.gain.setValueAtTime(shelf,ctx.currentTime);src.connect(f);f.connect(gain);nodes.push(f)}
  else src.connect(gain);
  const voice=registerVoice(ctx,src,gain,nodes);if(voice)voice.low=low;src.start(delay?ctx.currentTime+delay:0);return voice;
 }
 // 法術的聲音一段接一段：法球離杖就收掉蓄力聲，炸開就收掉飛行聲，不會糊成一團。
 let spellVoice=null;
 const held=new Map(); /* 要能中途收掉的聲音（例：球滾）：play 帶 hold，stop 收掉 */
 function stopHeld(kind){const v=held.get(kind);held.delete(kind);if(v&&activeVoices.has(v))killVoice(v,false,.08)}
 function chainSpell(kind,opts,voice){
  const job=opts?.job||S.job,part=job==="appraiser"&&!opts?.form&&(kind==="attack"||kind==="cast"),burst=kind==="hit"&&opts?.src==="magic";
  if(!part&&!burst)return;
  if(spellVoice&&activeVoices.has(spellVoice))killVoice(spellVoice,false,.045);
  spellVoice=part&&voice?.src?voice:null;
 }
 function dispatch(kind,opts,fromPending){
  if(muted||(typeof document!=="undefined"&&document.hidden))return false;
  const now=nowMs(),cd=COOLDOWN_MS[kind]||35;
  if(!fromPending&&lastPlayedAt[kind]&&now-lastPlayedAt[kind]<cd)return false;
  const ctx=ensureBus();if(!ctx)return false;
  if(!isRunning(ctx)){
   if(now-lastGestureAt<=250)pending={kind,opts,at:now};
   if(needsResume(ctx))resumeCtx(ctx);
   if(!isRunning(ctx))return false;
   pending=null;
  }
  lastPlayedAt[kind]=now;
  syncMasterGain(false);
  const cues=sfxCues(kind,opts);prepare(opts?.job||S.job,cues.map(c=>c[0]));
  const out=outputFor(ctx,reverbAmount(kind,opts));
  const low=!!opts?.low; /* 腳步、怪聲：最先被捨棄，缺檔也不用合成音頂替 */
  const voice=playBank(ctx,cues,(low||WARN_CLEAR.kinds.includes(kind))&&now-(lastPlayedAt["foe-warn"]??-1e9)<WARN_CLEAR.ms?WARN_CLEAR.gain:1,out,opts?.delay||0,low);
  chainSpell(kind,opts,voice);
  if(opts?.hold&&voice?.src){stopHeld(kind);held.set(kind,voice)}
  if(!voice&&!low)synth(ctx,out,noiseBuf,kind,opts);
  return true;
 }
 function setMuted(next){
  muted=!!next;writeMutedPref(muted);
  if(muted){pending=null;syncMasterGain(true);stopAllVoices(true);try{Music.stop()}catch(e){}}
  else{unlock();syncMasterGain(false);prepare(S.job,["ui-click","door"])}
 }
 function suspend(){
  pending=null;stopAllVoices(true);
  if(audioCtx&&isRunning(audioCtx)&&typeof audioCtx.suspend==="function"){
   try{const p=audioCtx.suspend();if(p&&p.catch)p.catch(()=>{})}catch(e){}
  }
 }
 function resume(){
  if(muted||(typeof document!=="undefined"&&document.hidden)||!audioCtx)return;
  if(needsResume(audioCtx))resumeCtx(audioCtx);
 }
 if(typeof window!=="undefined"&&window.addEventListener){
  ["pointerdown","pointerup","touchend","mousedown","keydown","click"].forEach(ev=>
   window.addEventListener(ev,unlock,{capture:true,passive:true}));
 }
 /* 音樂用的輸出；quiet＝只問「能不能出聲」，不主動建立 */
 function bus(quiet){
  if(quiet&&!(audioCtx&&isRunning(audioCtx)&&unlocked))return null;
  const ctx=ensureBus();return ctx?{ctx,out:masterGain}:null;
 }
 function setLevel(v){sfxLevel=v;if(sfxGain)sfxGain.gain.setTargetAtTime(v,audioCtx.currentTime||0,.02)}
 /* 城堡殘響的脈衝：環境聲的遠處聲音用同一個 */
 function hallImpulse(ctx){try{if(impulse?.ctx!==ctx)impulse={ctx,buffer:buildImpulse(ctx)};return impulse.buffer}catch(e){return null}}
 return{play:(k,o)=>dispatch(k,o,false),stop:stopHeld,bus,setLevel,prepare,impulse:hallImpulse,setMuted,unlock,suspend,resume,stopAll:()=>stopAllVoices(true),
  synthOffline:(ctx,kind,opts)=>synth(ctx,ctx.destination,buildNoise(ctx),kind,opts),
  loaded:name=>(bank.get(name)||[]).filter(Boolean).length,activeCount:()=>activeVoices.size,masterValue:()=>masterGain?masterGain.gain.value:0};
})();
function refreshMuteUI(){const b=$("btnMute");if(!b)return;
 b.textContent=muted?"聲音關":"聲音開";b.setAttribute("aria-pressed",muted?"true":"false");
 b.setAttribute("aria-label",muted?"聲音已關閉，點擊開啟":"聲音已開啟，點擊靜音");
 b.classList.toggle("sel-tab",muted)}
function toggleMute(){AudioSfx.setMuted(!muted);refreshMuteUI();if(!muted)playCue("ui-click")}
/* v77 依情境命名的聲音；rate＝音高，同一個聲音可換音高給不同場合 */
function playCue(name,rate){return playSfx(name,rate?{rate}:undefined)}
const MUSIC_DUCK={"foe-warn":[.55,.3],"foe-roar":[.55,.6],"shield-break":[.5,.5],"boss-heavy":[.5,.7],hurt:[.7,.15],"quiz-ok":[.6,.6],"quiz-wrong":[.6,.4],"level-up":[.45,1],"loot-get":[.6,.7],"loot-rare":[.55,.8],"loot-legend":[.4,1.6]};
function playSfx(kind,opts){if(muted)return false;try{const ok=AudioSfx.play(kind,opts);if(ok&&MUSIC_DUCK[kind]&&typeof Music!=="undefined")Music.duck(MUSIC_DUCK[kind]);return ok}catch(e){return false}}
/* 過關／倒下的音樂短句；音樂檔沒載到也不影響遊戲 */
function musicSting(name){try{Music.sting(name)}catch(e){}}
