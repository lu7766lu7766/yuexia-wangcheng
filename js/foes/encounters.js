"use strict";
/* v94 多一點地圖探索和打怪：每一間放幾隻怪，寫在下面這一張表，各區註冊完之後一次套用。
   寫法「x+代號」：sk 骷髏、gr 魔書、ga 石像鬼、im 小鬼、bg 石骨兵、rb 滾石蟲；後面加 * ＝菁英。
   mobs＝進房就在；after＝解開機關後才出現（[怪, 站位左界, 右界]）；patrol＝解開過、再次進來才有的巡邏怪；
   waves＝伏擊兩波（第一波清光出第二波）。只用那一區本來就有的怪種（貼圖不多載）。沒解開的解謎房不加怪。 */
const ENCOUNTERS={
  /* 城門 */
  "bridge":{after:["1360sk 1500im",1340,1540]},
  "court":{mobs:"760sk 1600im 2130im"},
  "engine1":{after:["360sk 520im 760gr",220,940]},
  "engine2":{waves:["560im 680sk 800gr","420im 880sk"]},
  "engine3":{after:["400sk 760gr",270,940]},
  "belfry1":{after:["450sk 750im",270,900]},
  "belfry2":{waves:["520ga 640im 760sk","760ga 900im"]},
  "belfry3":{after:["450sk 750ga",270,900]},
  "tower1":{after:["400im 800sk",270,900]},
  "tower2":{waves:["520sk 660im 800ga","500im 900sk"]},
  "tower3":{after:["420ga 760sk",270,900]},
  "water1":{after:["725im 890sk 560sk",300,940]},
  "water2":{waves:["510im 600sk 700gr","520sk 900im"]},
  "water3":{after:["450im 800sk",270,900]},
  /* 主幹 */
  "trunk-east":{mobs:"640sk 990im 1420sk"},
  "trunk-upper":{mobs:"640gr 1150sk 900sk"},
  "trunk-west":{mobs:"760ga 570sk 420sk"},
  /* 信使大廳 */
  "hall-1":{mobs:"1140im 1295ga 990im"},
  "hall-2":{patrol:["700im 880ga",420,940]},
  "hall-3":{after:["760im 900ga 600im",270,1100]},
  "hall-4":{patrol:["700im 1000ga",420,1150]},
  "hall-5":{after:["1090im 1280ga 900im",310,1280]},
  "hall-6":{waves:["520im 700ga 880im","400ga 1000im"]},
  "hall-7":{patrol:["700im 1100ga",420,1300]},
  "hall-8":{patrol:["800im 1200ga",420,1350]},
  "hall-10":{mobs:"760ga*"},
  /* 地圖室 */
  "map-2":{after:["770sk 900gr 500sk",300,940]},
  "map-3":{patrol:["600sk 850gr",400,940]},
  "map-4":{after:["1180sk 1360gr 1000sk",300,1500]},
  "map-5":{patrol:["800sk 1200gr",420,1550]},
  "map-6":{waves:["300gr 480sk 660sk","430sk 880gr"]},
  "map-7":{patrol:["500sk 1200gr",350,1500]},
  "map-8":{patrol:["900sk 1500gr",420,1850]},
  "map-10":{mobs:"900sk*"},
  /* 分揀室 */
  "sort-1":{mobs:"1010im 1155sk 1300im"},
  "sort-2":{patrol:["600im 850sk",400,940]},
  "sort-3":{after:["760im 900sk 560im",80,940]},
  "sort-4":{patrol:["700im 950sk",420,1050]},
  "sort-5":{after:["1200im 1380sk 1000sk",300,1480]},
  "sort-6":{waves:["360im 520sk 720im","400sk 960im"]},
  "sort-7":{patrol:["700im 1100sk",420,1350]},
  "sort-8":{patrol:["700im 1100sk",420,1350]},
  "sort-10":{mobs:"900im*"},
  /* 回信室 */
  "reply-1":{mobs:"1150gr 1305ga 1000gr"},
  "reply-2":{patrol:["600gr 850ga",400,940]},
  "reply-3":{after:["740gr 890ga 560gr",290,940]},
  "reply-4":{patrol:["700gr 1000ga",420,1250]},
  "reply-5":{after:["610gr 760ga 910gr",280,1240]},
  "reply-6":{waves:["300gr 520ga 720gr","430ga 880gr"]},
  "reply-7":{patrol:["700gr 1100ga",420,1320]},
  "reply-8":{patrol:["700gr 1350ga",420,1400]},
  "reply-10":{mobs:"760gr*"},
  /* 第 1 章 */
  "stack-1":{mobs:"330sk 480im 625sk"},
  "stack-2":{after:["535im 700sk",340,860]},
  "stack-4":{after:["405sk 580im 900sk",75,1250]},
  "stack-5":{after:["420sk 560im",300,940]},
  "stack-6":{waves:["500sk 760im 980sk","380im 880sk"]},
  "stack-7":{patrol:["500sk 750im",350,1100]},
  "stack-8":{patrol:["600sk 900im",420,1500]},
  "stack-10":{mobs:"760sk*"},
  "frames-1":{mobs:"1120sk 1280gr 960sk"},
  "frames-2":{patrol:["750sk 900gr",420,940]},
  "frames-3":{after:["920sk 1050gr 600sk",390,1135]},
  "frames-4":{after:["820sk 960gr 1150sk",600,1200]},
  "frames-5":{patrol:["700sk 1000gr",420,1350]},
  "frames-6":{waves:["760sk 300gr 560sk","420sk 880gr"]},
  "frames-7":{after:["600sk 900gr",300,1150]},
  "frames-10":{mobs:"760gr*"},
  "giant-1":{mobs:"1130bg 1295rb 960bg"},
  "giant-2":{patrol:["600bg 900rb",420,1120]},
  "giant-3":{after:["555bg 735rb 915bg",300,1120]},
  "giant-4":{patrol:["700bg 1000rb",420,1300]},
  "giant-5":{after:["640bg 825rb 1010rb",310,1250]},
  "giant-6":{waves:["620bg 700rb 790bg","430rb 900bg"]},
  "giant-7":{after:["700bg 1000rb",300,1500]},
  "giant-8":{patrol:["800bg 1200rb",420,1400]},
  "giant-10":{mobs:"760bg*"},
  "ch1-ante":{mobs:"640sk 800im"}
};
/* 怪的血依區遞增。設計稿原本 1.0～1.75，實測一組不到 4 秒，整體提高到 1.6～2.3（近戰 2～4 下倒，法球 5～8 下）。石像類與菁英本來就有自己的血量，不乘 */
const ENCOUNTER_HP={"pro-01":1.6,trunk:1.6,"pro-02":1.8,"pro-03":2,"pro-04":2.1,"pro-05":2.2,"ch1-stack":2.3,"ch1-frames":2.3,"ch1-giant":2.3,"ch1":2.3};
const encounterHp=roomKey=>1.2*((typeof Castle!=="undefined"&&ENCOUNTER_HP[Castle.zoneOf(roomKey)])||1); /* 1.2：v95 出招中打得斷以後補回來的血，難度才跟以前差不多 */
/* 房裡的小怪比長廊的兇一點（練習怪不算）：看得遠、追得快、出手時往前撲、出招中被打到會中斷，之後短時間硬撐（flinch.js） */
const MOB_TUNE={chase:480,speed:135,strike:118,hit:100,lunge:150,gap:650,dmg:11,orbKnock:.15,orbStun:160}; /* orb＝鑑定師的法球：退得少，怪會逼上來；v95 頓久一點（40→160），被貼身時才有空退開 */
/* 最多兩隻同時預警，而且不在同一瞬間起手 */
const WARN={most:2,gap:220};
/* 遠距魔書：停在一段距離外，書頁泛紫光後丟一發打得碎的咒彈 */
const CASTER={near:170,far:380,shoot:430,wind:550,wait:2600,speed:230,dmg:7,walk:70};
const ENCOUNTER_KINDS={sk:"skeleton",gr:"grimoire",ga:"gargoyle",im:"imp",bg:"boneguard",rb:"rollbug"};
const encounterList=text=>text.split(" ").map(word=>{
  const [,x,kind,elite]=/^(\d+)([a-z]{2})(\*?)$/.exec(word);
  return elite?[+x,ENCOUNTER_KINDS[kind],true]:[+x,ENCOUNTER_KINDS[kind]];
});

function applyEncounters(){
  if(typeof ZONES==="undefined")return;
  for(const [key,e] of Object.entries(ENCOUNTERS)){
    const r=ZONES.rooms[key];if(!r)continue;
    const kinds=new Set(r.foes||[]),list=text=>encounterList(text).map(m=>(kinds.add(m[1]),m));
    if(e.mobs)r.mobs=list(e.mobs);
    if(e.after){const [text,lo,hi]=e.after;r.afterMobs={...r.afterMobs,mobs:list(text),range:[lo,hi]}}
    if(e.patrol&&!r.afterMobs&&r.solve){const [text,lo,hi]=e.patrol;r.afterMobs={mobs:list(text),range:[lo,hi],patrol:true}}
    if(e.waves){
      const [first,second]=e.waves.map(list),thing=(r.things||[]).find(t=>t.mobs); /* 礦坑、墨水庫的伏擊由房裡的機關自己叫 */
      if(r.ambush)r.ambush={...r.ambush,mobs:first};else if(thing)thing.mobs=first;
      r.wave2=second;
    }
    r.foes=[...kinds];
  }
}
applyEncounters();

if(typeof ZoneRoom!=="undefined")Object.assign(ZoneRoom.prototype,{
  /* 伏擊的怪另外編號，打倒不會算到房裡固定那幾隻的重生紀錄上 */
  spawnAmbush(mobs,from,appear){
    const s=this.s;
    s.spawnMobs(mobs);
    s.mobs.getChildren().slice(-mobs.length).forEach((m,i)=>{
      m.setData({spawnIdx:from+i,ambush:true});
      if(appear){m.setData("appearUntil",s.time.now+500);m.setAlpha(.35);s.tweens.add({targets:m,alpha:1,duration:500});s.fxDust(m.x,(m.getData("ledge")?.top??GROUND_Y)+2,1.2,.7)}
    });
  },
  /* 第一波清光：喘一口氣，出第二波。站位離主角至少 220、離門 250（擠不下時先放寬離門，再放寬彼此的間隔），不出在主角過不去的石門另一邊；Lv 3 起其中一隻是菁英 */
  nextWave(){
    const wave=this.waveNext;this.waveNext=null;
    this.say0("第二波！");
    this.waveTimer=this.later(900,()=>{
      this.waveTimer=null;
      const s=this.s,taken=[],doors=this.things.filter(t=>t.type==="door").map(t=>t.x);
      const mobs=wave.map(([home,kind,elite,opt],i)=>{
        const ledge=FoeLedge.at(s.ledges,home,opt?.top); /* 站在石台上的：只在那一座台上找位置 */
        const fits=(x,door,apart)=>{const [a,b]=ledge?[ledge.x1,ledge.x2]:this.groundSpan(x);return !this.blocked(s.hero.x,x)&&(ledge||b-a>=200)&&x>=a+(ledge?30:48)&&x<=b-(ledge?30:48)&&Math.abs(x-s.hero.x)>=220&&taken.every(t=>Math.abs(t-x)>=apart)&&doors.every(d=>Math.abs(d-x)>=door)};
        let x;
        for(const [door,apart] of [[250,120],[250,60],[0,120],[0,0]]){
          for(let d=0;d<=1600&&x===undefined;d+=20)x=[home+d,home-d].find(v=>fits(v,door,apart));
          if(x!==undefined)break;
        }
        x??=home;taken.push(x);
        const strong=!!elite||i===wave.length-1&&heroLv()>=ELITE_FROM;
        return opt?[x,kind,strong,opt]:strong?[x,kind,true]:[x,kind];
      });
      this.spawnAmbush(mobs,1100,true);
    });
  },
  /* 在原地倒下再起（沒有歇腳點可回）：整場伏擊從第一波重來 */
  restartAmbush(){
    const a=this.ambushNow||this.data.ambush;
    this.waveTimer?.remove?.(false);this.waveTimer=null;this.waveNext=null;
    for(const m of this.s.mobs.getChildren().slice()){
      if(!m.getData("ambush"))continue;
      for(const key of ["shadow","hpBg","hpFill","warnTxt"])m.getData(key)?.destroy();
      m.destroy();
    }
    this.ambushOn=false;this.lockAmbush(a);
  }
});

if(typeof BattleScene!=="undefined"&&BattleScene)Object.assign(BattleScene.prototype,{
  mobTune(m){return this.mode==="quest"&&!m.getData("practice")?MOB_TUNE:null},
  canWarn(m,time){
    if(time-(this.warnStartAt||-1e9)<WARN.gap&&time>=(this.warnStartAt||0))return false;
    let busy=0;
    for(const o of this.mobs.getChildren())if(o!==m&&o.body?.enable&&!o.getData("dead")&&time<(o.getData("telegraphUntil")||0))busy++;
    if(busy>=this.warnMost())return false; /* v97 預設 WARN.most，難度改幾隻在 difficulty.js */
    this.warnStartAt=time;return true;
  },
  /* 回傳 true＝這一格由遠距的走法接手；貼身時交回原本的撲咬 */
  stepCaster(m,time,slow){
    if(this.mode!=="quest"||m.elite||m.getData("practice"))return false;
    const h=this.hero,dx=h.x-m.x,adx=Math.abs(dx),dir=Math.sign(dx)||1;
    if(adx<78||adx>CASTER.shoot||Math.abs(h.body.center.y-m.body.center.y)>170)return false;
    const walk=v=>{m.setVelocityX(v*slow);m.play(m.getData("pre")+"-walk",true)};
    m.setFlipX(dir>0);
    if(adx>=110&&time>=(m.getData("shotAt")??(m.setData("shotAt",time+900),time+900))&&this.canWarn(m,time)){
      const end=time+CASTER.wind/slow;
      m.setVelocityX(0).setTint(0xcfa8ff);m.play(m.getData("pre")+"-attack",true);
      m.setData({telegraphUntil:end,lockUntil:end,shotAt:time+CASTER.wait*this.foeGap()/slow});
      this.time.delayedCall(end-time,()=>{
        if(!m.active||m.getData("dead")||!m.body?.enable)return;
        m.clearTint();
        if(m.getData("lockUntil")===end)this.throwCasterBolt(m); /* 預警中被打到就丟不出來 */
      });
      return true;
    }
    const edge=dir>0?m.x<this.worldL+90:m.x>this.worldW-90;
    if(adx<CASTER.near&&!edge)walk(-dir*CASTER.walk);else if(adx>CASTER.far)walk(dir*CASTER.walk);else walk(0);
    return true;
  },
  throwCasterBolt(m){
    const h=this.hero,dir=Math.sign(h.x-m.x)||1,x=m.x+dir*30,y=m.body.center.y-6;
    const angle=Math.atan2(h.body.center.y-y,h.x-x),right=Math.cos(angle)>0,bolt=this.makeBolt(x,y,false,right?1:-1);
    bolt.isBossLetter=true;bolt.eliteBolt=true;bolt.dmg=this.foeDmg(CASTER.dmg); /* 和菁英咒彈同一套：打得碎、不擋法球 */
    this.physics.add.existing(bolt);this.letters.add(bolt);
    bolt.body.setAllowGravity(false);this.boltBody(bolt,30,24);
    bolt.body.setVelocity(Math.cos(angle)*CASTER.speed,Math.sin(angle)*CASTER.speed);
    bolt.setRotation(right?angle:angle-Math.PI);
    playCue("foe-spell");
    this.time.delayedCall(2400,()=>bolt.active&&this.destroyLetter(bolt));
  }
});
