"use strict";
/* v94 腳步與怪的聲音：對照表與觸發規則。聲音檔登記在 game.js 的 SFX_FILES（g＝進場後背景才抓）。 */
const SfxWorld=(()=>{
  /* 怪種 → 材質組（受傷聲按材質共用）。沒列到的怪就沒有受傷聲，不報錯。 */
  const MATERIAL={
    skeleton:"bone",hound:"bone",archer:"bone",
    gargoyle:"stone",boneguard:"stone",snakehead:"stone",rubble:"stone","guard-mason":"stone","guard-headless":"stone",
    grimoire:"paper",messenger:"paper",
    ink:"ink",inkslime:"ink",
    clockwork:"iron",quill:"iron",
    ghost:"spirit",
    raven:"bird",
    spider:"bug",rollbug:"bug",
    mimic:"wood",portrait:"wood","guard-frame":"wood",
    imp:"flesh",merman:"flesh",nameless:"bone"
  };
  const MATERIALS=["bone","paper","stone","ink","iron","spirit","bird","bug","wood","flesh"];
  /* 倒下聲一種怪一個（assets/sfx94/die-<怪>）。DUAL＝小怪也當守衛的，守衛版另一個更重更長的 die-boss-<怪> */
  const DIES=["skeleton","hound","archer","gargoyle","boneguard","rollbug","imp","merman","raven","ghost","spider","clockwork","mimic","inkslime","quill",
    "grimoire","snakehead","rubble","portrait","ink","guard-mason","guard-frame","guard-headless","messenger","nameless"];
  const DUAL=["skeleton","gargoyle","imp","grimoire"];
  /* 房間背景 → 地面。沒列到的一律當石頭。 */
  const FLOOR={
    "z-bg-bridge":"wood","z-bg-belfry":"wood","m-bg-map-room":"wood","h-bg-front":"wood","run-bg-rampart":"stone","run-bg-catacomb":"stone","run-bg-clockhall":"metal",
    "z-bg-engine":"metal","h-bg-pipe":"metal","s-bg-front":"metal","s-bg-belt":"metal","s-bg-main":"metal",
    "m-bg-mine":"earth","c1s-bg-quarry":"earth","c1g-bg-works":"earth",
    /* 跑圖房的背景名（還沒有這些房也沒關係） */
    deepmine:"earth",catacomb:"earth",bonegorge:"earth",clockhall:"metal",library:"wood"
  };
  const FLOORS=["stone","wood","metal","earth"],WHO=["builder","mechanic","appraiser","wolf"];
  /* 腳落地的格號（0 起算）：左腳、右腳。照 assets/hd65 跑步圖集與 hd53 狼圖逐格量的 */
  const CONTACT={"builder-m":[2,14],"builder-f":[1,12],"mechanic-m":[3,19],"mechanic-f":[15,0],"appraiser-m":[2,12],"appraiser-f":[17,30],wolf:[1,3]};

  const floorOf=bg=>FLOOR[bg]||FLOOR[String(bg||"").replace(/^.*?bg-/,"")]||"stone";
  const materialOf=kind=>Object.hasOwn(MATERIAL,kind)?MATERIAL[kind]:null;
  const stepKey=(floor,who)=>"step-"+floor+"-"+who;
  const foeKey=mat=>"foe-"+mat+"-hurt";
  const dieKey=(kind,boss)=>DIES.includes(kind)?(boss&&DUAL.includes(kind)?"die-boss-":"die-")+kind:null;
  const fallKey=()=>"hero-fall-"+(S.gender==="男版"?"m":"f"); /* 玩家倒下的人聲 */
  function roomBg(room){
    if(!room)return "";
    return (typeof Castle!=="undefined"&&Castle.roomDef?.(room)?.bg)||(typeof ZONES!=="undefined"&&ZONES.rooms[room]?.bg)||"";
  }
  /* 這一幀從 prev 走到 cur（n 格循環）有沒有踩過落地格；回傳 0／1（哪隻腳）或 -1。一次跳超過半圈當作重新起步。 */
  function crossed(prev,cur,n,contacts){
    const moved=(cur-prev+n)%n;
    if(!moved||moved>n/2)return -1;
    for(let k=1;k<=moved;k++){const foot=contacts.indexOf((prev+k)%n);if(foot>=0)return foot}
    return -1;
  }

  let lastStep=-1e9;
  function step(scene,who,foot,walk){
    const now=scene.time.now;
    if(now-lastStep<90)return false;
    lastStep=now;
    return playSfx(stepKey(floorOf(roomBg(scene.quest?.key)),who),{job:scene.cfg?.jobKey,index:foot,low:true,gain:walk?.6:1,rate:walk?.93:1,jitter:.05});
  }
  const track=new WeakMap(); /* 場景 → 各種步態上一次的格號 */
  /* 每一幀回報目前的動畫格；踩到落地格就出聲。id＝步態名（換步態或停超過 120 毫秒就重新起算） */
  function gait(scene,id,frame,n,contacts,who,walk){
    const now=scene.time.now,last=track.get(scene);
    track.set(scene,{id,frame,at:now});
    if(!last||last.id!==id||now-last.at>120)return false;
    const foot=crossed(last.frame,frame,n,contacts);
    return foot>=0&&step(scene,who,foot,walk);
  }
  /* 主角跑步（game.js 的 updateGait 呼叫；只有踩在地上、沒在攻擊或衝刺時會走到那裡） */
  function run(scene,motion,frame,ratio){
    const art=String(scene.cfg?.sheet||"").slice(5),half=Math.floor(motion.n/2);
    const contacts=motion.isNew&&CONTACT[art]||[0,half];
    return gait(scene,"run:"+motion.key,frame,motion.n,contacts,scene.cfg?.jobKey,ratio<.62);
  }
  /* 抱著東西走：四格一圈，第 1、3 格踩地 */
  const carry=(scene,frame)=>gait(scene,"carry",frame,4,[0,2],scene.cfg?.jobKey,true);
  /* 狼：在地上跑才有爪聲；急速衝刺、撞到彈開、點一下的滑步不出聲 */
  function wolf(scene){
    if(scene.form!=="狼"||scene.dead)return false;
    const hero=scene.hero,af=scene.autoForm,x=hero.x,was=scene.wolfPawX;
    scene.wolfPawX=x;
    const dx=was===undefined?0:Math.abs(x-was);
    if(dx<.4||dx>60||!scene.heroOnFloor()||af&&(af.rush||af.bounce||!af.hold))return false;
    const anim=scene.heroVisual.anims,frame=anim.currentFrame;
    if(!frame||!anim.isPlaying)return false;
    return gait(scene,"wolf",frame.index-1,anim.currentAnim.frames.length,CONTACT.wolf,"wolf",false);
  }

  /* 連打不膩：同一聲 1 秒內連著出現，兩個版本輪流、音高微變，第 4 聲起小聲一點 */
  const repeats=new Map();
  function vary(key,now){
    const r=repeats.get(key),n=r&&now>=r.at&&now-r.at<1000?r.n+1:0;
    repeats.set(key,{n,at:now});
    return{index:n%2,rate:[1,1.035,.97,1.018][n%4],gain:n<3?1:n===3?.85:.75};
  }
  /* 連續擊倒：每次升半音，最多四個半音；3 秒沒擊倒就歸零 */
  let streak=0,streakAt=-1e9;
  function killRate(now){
    streak=now>=streakAt&&now-streakAt<=3000?Math.min(4,streak+1):0;streakAt=now;
    return 2**(streak/12);
  }
  /* 打到怪：接在命中聲後面 30～35 毫秒，比命中聲小；只用音訊時鐘延後，不影響停格與閃光。
     boss＝守衛倒下：晚 0.2 秒讓開演出的重擊聲，不跟著連斬升調，滿載時也不丟 */
  function foe(kind,killed,now,rate=1,boss=false){
    const key=killed?dieKey(kind,boss):materialOf(kind)&&foeKey(materialOf(kind));
    if(!key)return false;
    const v=vary(killed?"die":key,now),guard=killed&&boss; /* 不同種的怪一起倒，也算同一串，越後面越小聲 */
    return playSfx(key,{low:!guard,delay:guard?.2:killed?.035:.03,index:v.index,gain:guard?1:v.gain,rate:guard?1:killed?rate:v.rate,jitter:killed?.006:.015});
  }

  /* 進了房間先把這裡用得到的聲音在背景抓好（不算進第一次載入） */
  function needed(job,room){
    const floor=floorOf(roomBg(room)),kinds=typeof roomFoes==="function"&&room?roomFoes(room):[];
    const def=typeof ZONES!=="undefined"?ZONES.rooms[room]:null;
    const boss=def?.questData?.()?.boss?.pose||(def?.nameless?"nameless":room?null:"messenger"); /* 沒有房間＝最後的信使戰 */
    const hurts=[...new Set([...kinds,boss].map(materialOf).filter(Boolean))].map(foeKey);
    const dies=[...kinds.map(k=>dieKey(k)),dieKey(boss,true)].filter(Boolean);
    return [stepKey(floor,job),stepKey(floor,"wolf"),...hurts,...dies,fallKey(),"loot-rare","loot-legend"];
  }
  let warmed="",warmAt=0;
  function warm(){
    const s=typeof battleScene!=="undefined"?battleScene:null;
    if(!s?.cfg||!s.sys?.settings||s.sys.settings.status<5){warmed="";return}
    const id=s.cfg.jobKey+"/"+(s.quest?.key||s.mode);
    if(id!==warmed){warmed=id;warmAt=performance.now()+1200;return} /* 場面先出來，晚一點再抓 */
    if(warmAt&&performance.now()>=warmAt){warmAt=0;try{AudioSfx.prepare(s.cfg.jobKey,needed(s.cfg.jobKey,s.quest?.key))}catch(e){}}
  }
  setInterval(warm,400);
  const allKeys=()=>[...FLOORS.flatMap(f=>WHO.map(w=>stepKey(f,w))),...MATERIALS.map(foeKey),...DIES.map(k=>dieKey(k)),...DUAL.map(k=>dieKey(k,true)),
    "hero-fall-m","hero-fall-f","loot-rare","loot-legend","goldimp-in","goldimp-out"]; /* 金色信鬼的兩聲先備好，事件還沒接 */
  return{MATERIAL,MATERIALS,DIES,DUAL,FLOOR,FLOORS,WHO,CONTACT,floorOf,materialOf,stepKey,foeKey,dieKey,fallKey,crossed,gait,run,carry,wolf,vary,killRate,foe,needed,allKeys};
})();
