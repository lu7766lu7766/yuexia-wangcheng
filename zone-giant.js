"use strict";
/* 第 1 章關 3「石巨人之廳」：十房的房間資料、各房自己的機關與分區註冊。
   盤面規則在 puzzle-giant.js，畫面共用在 zone-giant-view.js。要掛在 zone-ch1.js 之前（小主幹靠房在不在決定接不接）。
   房：1 前廳 → 2 頭身腳 → 3 動力爐 → 4 報路鳥 → 5 退件 → 6 工地（伏擊）↓ 7 兩個巨人 → 8 起身 ↓ 9 守衛房；10 密室在 6 右邊（變狼）。 */
const giantGuardData=()=>guardData("ch1-giant",{startX:250,exit:100,platforms:[],
  boss:ch1GuardBoss("headless"), /* 再給一次：guardData 會把序章的左右邊界左移，這間房要用自己的座標 */
  guard:{bg:"c1g-bg-hall",exit:["giant-8","to-9"],after:["回起身廳","giant-8","to-9"],backlight:0x9fb4e8,
    notes:["位置說明用途：冠與眼在上、核心在中、足紋在下。","金框槽一定要裝；失敗時先改亮起的第一個錯處。"]}});

/* 無頭石衛：打贏後的獎勵不走序章那套（這一關不是序章的房），進度記在本區存檔 */
const GiantGuardRoom=typeof GuardRoom==="function"?class GiantGuardRoom extends GuardRoom{
  get beaten(){return zoneWorld(this.zoneId).solved.includes("giant-guard")}
  review(done){done()}
  fresh(p){return p.id==="statue"&&!this.beaten}
  tip(){const t=this.data.talk;if(this.phase!=="explore")return;showTip($("tutorialMsg"),this.q.pass?t.tipPass:this.beaten?t.tipWon:t.tipAsk,true)}
  goal(){
    const t=this.data.talk;
    if(this.phase==="explore")return this.q.pass?t.goalFight:this.beaten?t.goalWon:t.goalAsk;
    return this.phase==="won"?t.goalWon:t.goalBattle;
  }
  won(){
    if(this.phase==="won")return;
    const s=this.s,r=this.data,b=this.boss,x=b.x,lv0=heroLv(),first=!this.beaten;
    this.phase="won";s.levelQuiet=true;this.waves=[];this.act=null;this.fx.clear();this.shots.clear();this.top.clear();this.warn.setVisible(false);
    b.setData("dead",true);b.body.enable=false;b.clearTint();this.eye?.setVisible(false);
    S.quest[r.id]={...this.q,pass:false,lose:0};delete S.quest[r.id].answered;
    const xp=HERO_LEVEL.guard+(first?HERO_LEVEL.room:0),list=[];
    gainHeroXp(xp);list.push("戰鬥經驗 +"+xp);
    if(first){zoneWorld(this.zoneId).solved.push("giant-guard");grantMoonShards(1,"完成"+r.name,false);list.push("月光碎片 +1")}
    const reward=Chapter1.guardReward(this.zoneId,first);list.push(...reward.list);
    S.jobPass=true;list.push("到歇腳間可以轉職一次");
    s.levelQuiet=false;save(true);refreshChar();updateSkillUI();
    s.cameras.main.setBounds(0,0,r.width,540);
    this.setPose(this.art?.hurt);
    s.bossFall(b,{floor:this.floorY,fig:this.art?FOE_ART[this.data.boss.pose]:null,h:this.data.boss.height,onBurst:()=>{QuestUi.bar(null);this.setPose(this.art?.down);if(reward.drop)s.spawnDrop(reward.drop,x,b.y)},
      lines:[...(first?[r.name+"點亮！"]:["守衛退下了！"]),...(heroLv()>lv0?["升到 Lv "+heroLv()+"！"]:[])],
      done:()=>{playCue("prop-spark",.9);s.fxPillar(r.bossX,2.2);this.later(1100,()=>{this.unlock();this.result(first,list)})}});
  }
  result(first,list){
    const r=this.data,notes=r.guard.notes;
    for(const n of notes){const t=r.cluePrefix+n;if(!S.clues.includes(t))S.clues.push(t)}
    save();renderClues();
    const done=[["回起身廳看看",()=>Zones.enter("giant-8","to-9")],["回石骨岔路廳",()=>Zones.enter("ch1-fork","to-giant")]];
    const title=first?r.talk.winTitle:r.talk.replayTitle;
    const body=`<ul class="q-got">${[...list,...notes.map(n=>"線索　"+n)].map(t=>`<li>${htmlText(t)}</li>`).join("")}</ul>`;
    if(!first){QuestUi.card(title,body,done,"is-result");return}
    QuestUi.card(title,body,[["繼續",()=>this.lesson(done)]],"is-result");
    QuestUi.lock=performance.now()+1200;
  }
  lesson(buttons){
    const res=this.data.result;
    const rows=res.rows.map(row=>`<p><b>${htmlText(row.title)}</b><span>${htmlText(row.life)}</span></p>`).join("");
    QuestUi.card("今天記住這一句",`<p class="q-core">${htmlText(res.core)}</p><div class="q-life">${rows}</div>${res.html}`,buttons,"is-result is-lesson");
  }
}:null;

(function registerGiantHall(){
  if(typeof Castle==="undefined"||typeof ZONES==="undefined"||typeof PuzzleGiant==="undefined")return;
  const V=GiantView,key=V.key;
  const TEX={
    ...Object.fromEntries(["hall","dark","works"].map(n=>["c1g-bg-"+n,"assets/hd90/giant/bg-giant-"+n+".webp"])),
    ...Object.fromEntries(["giant-base","giant-awake","giant-wobble","giant-carry","giant-stand","part-head","part-body","part-foot","part-bag",
      "slot-round","slot-round-gold","slot-square","slot-square-gold","power-1","power-3","power-4","power-2","power-5","power-sun","power-sun-chip",
      "gauge","gauge-needle","wake-lever","bird","bird-fly-1","bird-fly-2","perch","bird-rope","glyph-foot","glyph-core","glyph-crown","glyph-blank",
      "glyph-seat","ledge-dark","ledge-lit","bolt","bolt-hook","foreman"].map(n=>["c1g-"+n,"assets/hd90/giant/"+n+".webp"])),
    "c1g-reset-bell":"assets/hd82/reset-bell.webp","c1g-door-stone":"assets/hd82/door-stone.webp",
    "c1g-crack-wall":"assets/hd84/crack-wall.webp","c1g-ledge-stone":"assets/hd82/ledge-stone.webp","c1g-blank-tablet":"assets/hd90/trunk/blank-tablet.webp","c1g-lid":"assets/hd90/stack/stone-small.webp","c1g-rubble":"assets/hd90/stack/rubble.webp",
    "c1-stairs-up":"assets/hd84/stairs-up.webp","c1-stairs-down":"assets/hd84/stairs-down.webp","c1-ladder":"assets/hd84/ladder.webp",
    "z-chest-shut":"assets/hd83/chest-shut.webp","z-chest-open":"assets/hd83/chest-open.webp",
    ...Object.fromEntries(["deep","left","right"].map(n=>["c1g-chasm-"+n,"assets/hd86/chasm-"+n+".webp"]))
  };

  /* ---------- 各房自己的零件 ---------- */
  Object.assign(ZONE_PARTS,{
    /* 深谷：走不下去、飛不過去；巨人扛著的時候才過得去 */
    "giant-gap"(room,d){
      /* 斷崖用地圖室那套手繪岩壁：蓋掉內建坑洞的平直斷面和亮白條 */
      const s=room.s,gap=d.to-d.from;
      if(["deep","left","right"].every(n=>s.textures.exists(key("chasm-"+n)))){
        for(const o of s.children.list){const k=o.texture?.key||"";if(k==="stone-broken1"||k==="stone-broken-1"||k==="stone-pit-"+gap)o.setVisible(false)}
        s.add.image(d.from-16,GROUND_Y,key("chasm-deep")).setOrigin(0,0).setDisplaySize(gap+32,74).setDepth(6.12);
        s.add.image(d.from-84,GROUND_Y,key("chasm-left")).setOrigin(0,0).setDisplaySize(118,74).setTint(0xc0ccdf).setDepth(6.15);
        s.add.image(d.to+84,GROUND_Y,key("chasm-right")).setOrigin(1,0).setDisplaySize(118,74).setTint(0xc0ccdf).setDepth(6.15);
      }
      room.walls.push({x:(d.from+d.to)/2,half:(d.to-d.from)/2-4,solid:false,on:()=>!room.riding,
        msg:()=>room.done(d.flag)?"谷上的風太大。按「上」叫石巨人扛你過去。":"深谷的風太大，跳不過去。讓石巨人扛你過去。"});
      return {};
    },
    /* 高廊的石崖：跳、飛都上不去，只能讓巨人扛上去；站在上面可以往下跳 */
    "giant-cliff"(room,d){
      const s=room.s,x=d.x,top=d.top,w=(room.data.width||1170)+s.padR-x,h=GROUND_Y-top-16; /* 畫到鏡頭看得到的最右邊 */
      /* 牆面用地磚同一套石磚；左緣立一條石邊，裡側壓暗，才看得出是一道牆 */
      s.add.tileSprite(x,top+18,w,h,"raw-floor").setOrigin(0,0).setTileScale(.42,.42).setTint(0xc4c6d8).setDepth(2.6);
      s.add.tileSprite(x+8,top+18+h/2,h,16,key("ledge-dark")).setTileScale(.4,.2).setAngle(90).setTint(0xd8d2c8).setDepth(2.62);
      const g=s.add.graphics().setDepth(2.61);g.fillStyle(0x07060b,.55).fillRect(x+16,top+18,8,h);g.fillStyle(0x07060b,.3).fillRect(x+24,top+18,10,h);
      for(let i=0;i<4;i++)g.fillStyle(0x07060b,.5-i*.11).fillRect(x+16,top+18+i*8,w-16,8); /* 壁架投下的影子 */
      room.walls.push({x,half:6,solid:true,msg:()=>"石崖太高了，要讓石巨人扛你上去。",
        on:()=>!room.riding&&!(s.hero.body.bottom<=top+12&&s.hero.x>x-6)});
      return {};
    },
    /* 石門：條件成立就升起來 */
    "giant-gate"(room,d){
      const s=room.s,B=d.base,h=d.h||B+12;
      const open=()=>d.latch?!!room.giant.state.on.latch_down||room.done(d.flag):room.done(d.flag);
      const im=zoneImg(s,key("door-stone"),d.x,B+6,h,6.5,84);im.setDisplaySize(d.w||84,h);
      let up=open();if(up)im.setVisible(false);
      room.walls.push({x:d.x,half:30,solid:true,msg:()=>d.msg,on:()=>!up&&s.hero.body.bottom<=B+40&&s.hero.body.bottom>B-h});
      const lift=now=>{
        if(up||!open())return;up=true;
        if(now){im.setVisible(false);return}
        playCue("door");s.fxShake(420,.004);
        s.tweens.add({targets:im,y:B-h*.6,alpha:0,duration:900,ease:"Quad.InOut",onComplete:()=>{im.setVisible(false);s.fxDust(d.x,B+2,1.6,.7)}});
      };
      return {solved:(f,now)=>lift(now),lift};
    },
    /* 工頭：一進廳就講清楚三塊石頭各是什麼 */
    "giant-foreman"(room,d){
      const s=room.s;softShadow(s,d.x,GROUND_Y+4,74,12,.45);
      const im=zoneImg(s,key("foreman"),d.x,GROUND_Y+5,120,8.4,98);
      room.plate(d.x,GROUND_Y-134,"工頭");
      let talked=false;
      return {r:60,glowAt:[d.x,GROUND_Y-60],mark:()=>talked?"seen":"new",
        use:()=>{talked=true;room.say("工頭","assets/hd72/face-keeper.webp",d.lines)},
        update:()=>im.setFlipX(s.hero.x<d.x)};
    },
    /* 前廳那尊睡著的巨人（三個槽都空著） */
    "giant-statue"(room,d){
      softShadow(room.s,d.x,GROUND_Y+6,420*d.s,20,.55);
      zoneImg(room.s,key("giant-base"),d.x,GROUND_Y+4,400*d.s,3.6,520*d.s);
      return {};
    },
    /* 胸口露出的半截日紋徽記（第 5 房） */
    "giant-emblem"(room,d){
      const s=room.s;
      if(!s.textures.exists(key("power-sun")))return {};
      const im=s.add.image(d.x,d.y,key("power-sun")).setDepth(3.8),src=s.textures.get(key("power-sun")).getSourceImage();
      im.setCrop(0,0,src.width/2,src.height).setDisplaySize(62,62);
      const g=s.add.graphics({x:d.x,y:d.y}).setDepth(3.85);g.lineStyle(3,0x2a2030,.9);
      g.beginPath();g.moveTo(0,-31);g.lineTo(-5,-14);g.lineTo(4,2);g.lineTo(-4,18);g.lineTo(1,31);g.strokePath();
      /* 徽記刻在胸口：巨人換姿勢、走動時跟著胸口走 */
      return {r:0,update:()=>{const f=room.giant?.figs[0];if(!f)return;const p=f.slot("body");for(const o of [im,g])o.setPosition(p.x,p.y).setAngle(p.a)}};
    },
    /* 第 4 房的暗台：鳥停過、點亮了才踩得上去 */
    "giant-ledge"(room,d){
      const s=room.s,board=room.giant,w=d.x2-d.x1,cx=(d.x1+d.x2)/2,flag="giant-4";
      const dark=zoneImg(s,key("ledge-dark"),cx,d.top+34,40,3.1,w).setDisplaySize(w,38).setAlpha(.38);
      const lit=zoneImg(s,key("ledge-lit"),cx,d.top+34,40,3.2,w).setDisplaySize(w,38);
      const on=()=>room.done(flag)||!!board.state.seen.birdLit?.[d.slot]&&board.shown[d.slot]!==false;
      const z=s.add.zone(cx,d.top+11,w,22);s.physics.add.existing(z,true);
      (s.platformColliders||(s.platformColliders=[])).push(s.physics.add.collider(s.hero,z,null,()=>on()&&s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=d.top+14));
      let was=on();lit.setAlpha(was?1:0);
      return {update:()=>{
        const now=on();if(now===was)return;was=now;
        s.tweens.add({targets:lit,alpha:now?1:0,duration:320});
        if(now){zoneSfx("bird-chirp",1.1);for(let x=d.x1+20;x<d.x2;x+=60)s.fxSpark(x,d.top,.8,0xffe27a)}
      }};
    },
    /* 鳥鈴繩：拉一下，報路鳥從這一層起飛 */
    "giant-bell"(room,d){
      const s=room.s,board=room.giant,B=d.base;
      const perch=zoneImg(s,key("perch"),d.px,B+3,104,3.4,48);
      const rope=zoneImg(s,key("bird-rope"),d.x,B-34,120,6.2,30);
      return {r:44,glowAt:[d.x,B-60],
        mark:()=>board.done()||board.heldId()?"seen":"new",
        use:()=>{
          if(board.busy)return;
          if(board.heldId()){room.say0("手上還抱著石頭，先放下。");return}
          s.tweens.add({targets:rope,y:rope.y+16,yoyo:true,duration:130});
          if(board.done()){zoneSfx("bird-chirp");return}
          room.tried("giant-4");board.use(d.mech);
        },
        update:()=>perch.setVisible(true)};
    },
    /* 起身廳通回岔路廳的梯子：放下來以後兩邊都能走 */
    "giant-short"(room,d){
      const s=room.s,B=d.base,has=()=>zoneWorld(room.zoneId).short.includes("trunk");
      const im=zoneImg(s,"c1-ladder",d.x,B+4,170,3.3,44);im.setAlpha(has()?1:.55);
      room.plate(d.x,B+36,"回岔路廳"); /* 掛在壁架下面，手機上方的提示才壓不到 */
      return {r:42,glowAt:[d.x,B-80],mark:()=>has()?"seen":room.done("giant-8")?"new":"shut",
        use:()=>{
          if(!has()){
            if(!room.done("giant-8")){room.say0("先讓石巨人站起來，梯子才放得下去。");return} /* v92 飛得上高廊也不能先放梯子 */
            zoneWorld(room.zoneId).short.push("trunk");save(true);im.setAlpha(1);zoneSfx("stone-put-md");room.say0("梯子放下來了！以後可以從岔路廳直接爬上來。");return}
          room.go("ch1-fork","short-giant");
        }};
    },
    /* 工頭留下的舊石牌 */
    "giant-tablet"(room,d){
      const s=room.s;softShadow(s,d.x,d.base+4,72,12,.55);
      zoneImg(s,key("blank-tablet"),d.x,d.base+5,104,3.4,78);
      return {r:44,mark:()=>"seen",use:()=>room.say0(d.say)};
    },
    /* 通往密室的窄石縫：只有狼鑽得過 */
    "giant-crack"(room,d){
      const s=room.s,x=d.x,low=GROUND_Y-66;
      /* 底下的矮洞：畫在主角後面，只有狼的身高過得去 */
      const hole=s.add.graphics().setDepth(3);
      for(let i=0;i<6;i++)hole.fillStyle(0x07060b,.26).fillEllipse(x,GROUND_Y,108-i*13,(GROUND_Y-low)*2-i*12);
      hole.fillStyle(0x07060b,.6).fillRect(x-34,low,68,GROUND_Y-low);
      for(const [dx,w,flip] of [[-40,58,false],[42,50,true]])zoneImg(s,key("rubble"),x+dx,GROUND_Y+3,w*.24,3.2,w).setDisplaySize(w,w*.24).setFlipX(flip).setTint(0x8d93ad);
      /* 上面是裂開的磚牆（裂牆那張圖取中段往上接），牆腳壓一條石樑 */
      const cut=V.cutFrame(s,key("crack-wall"),"body",0,44,120,192);
      for(let y=low-6;y>-20;y-=120)s.add.image(x,y,key("crack-wall"),cut).setOrigin(.5,1).setDisplaySize(76,121).setDepth(11.5);
      s.add.image(x,low+10,key("ledge-stone")).setOrigin(.5,1).setDisplaySize(98,18).setDepth(11.52);
      room.walls.push({x,half:26,solid:true,msg:()=>"石縫太窄又太低，只有變成狼鑽得過去。",on:()=>s.form!=="狼"&&s.hero.x<x});
      return {};
    }
  });

  /* ---------- 各房的盤面擺法 ---------- */
  const onFloorBelow=board=>board.s.hero.body.bottom;
  const wakeThen=(board,f,ms,run)=>{ /* 眼睛亮起來 → 接著演 */
    board.busy=true;board.room.phase="scene";board.room.halt();
    f.setPose("awake");board.layout();zoneSfx("giant-stand");board.s.fxShake(320,.004);
    const p=f.slot("head");board.s.fxRing?.(p.x,p.y,0xffd98a,1.6);
    board.room.later(ms,run);
  };
  const finish=(board,island)=>{board.walk(island);board.keep();board.room.solve(board.L.flag)};
  const settle=board=>{board.busy=false;board.room.phase=board.room.puzzleOpen?"puzzle":"explore"};

  /* 2：裝好三塊 → 扛過深谷 */
  const ride2={home:840,east:1307};
  const L2={board:"2",flag:"giant-2",partScale:.82,
    giants:[{x:840,s:.82,slots:{foot:"slot_foot",body:"slot_body",head:"slot_head"}}],
    pile:{foot:400,body:495,head:590},
    islandAt:b=>b.s.hero.x>1360?"east":"floor",
    run(board,run){
      const f=board.figs[0];
      if(run.status!=="stand_bridge")return;
      wakeThen(board,f,600,()=>V.ride(board,f,ride2.home,ride2.east,{x:1480,y:GROUND_Y},()=>finish(board,"east")));
    }};

  /* 3、5：動力爐點亮 → 巨人站起來，石門升起 */
  const standUp=(board,run)=>{
    if(run.status!=="stand_bridge")return;
    const f=board.figs[0],gauge=!!board.L.gauge;
    board.busy=true;board.room.phase="scene";board.room.halt();
    if(gauge){board.swing(board.degFor(run.needle),420);playCue("prop-bell",1.3)}
    board.room.later(gauge?520:120,()=>{
      f.setPose("awake");board.layout();
      board.room.later(420,()=>{
        f.setPose("stand");board.layout();zoneSfx("giant-stand");board.s.fxShake(520,.008);
        for(const dx of [-120,0,120])board.s.fxDust(f.x+dx*f.s,GROUND_Y+4,1.8,.8);
        board.room.later(700,()=>{settle(board);finish(board,"exit")});
      });
    });
  };
  const L3={board:"3",flag:"giant-3",partScale:.75,solvedPose:"stand",
    giants:[{x:740,s:.75,slots:{body:"slot_body"},fixed:{head:"part-head",foot:"part-foot"}}],
    pile:{body:370,gauge_alt:465,gauge:550,name:640},
    sockets:{slot_gold_round:{x:870,y:385,base:GROUND_Y},slot_square:{x:980,y:385,base:GROUND_Y}},
    run:standUp};
  const L5={board:"5",flag:"giant-5",partScale:.75,solvedPose:"stand",
    giants:[{x:1000,s:.75,slots:{},fixed:{head:"part-head",body:"part-body",foot:"part-foot"}}],
    pile:{g_5:420,g_2:510,g_3:600,n_chip:690,n_ok:780},
    sockets:{slot_1:{x:880,y:385,base:GROUND_Y},slot_2:{x:995,y:385,base:GROUND_Y},slot_3:{x:1110,y:385,base:GROUND_Y}},
    gauge:{x:1230,y:240},
    run:standUp};

  /* 4：報路鳥 */
  const PERCH={west:[336,358],step_1:[1046,243],step_2:[1216,128]};
  const L4={board:"4",flag:"giant-4",
    pile:{blank_1:470,blank_2:545,glyph_1:620,glyph_2:695,glyph_3:770},
    sockets:{slot_1:{x:880,base:GROUND_Y},slot_2:{x:960,base:355},slot_3:{x:1120,base:240}},
    islandAt(board){const h=board.s.hero,b=h.body.bottom;return b<=250?h.x>=1310?"east":"step_2":b<=365?"step_1":"west"},
    arrive(board){
      const s=board.s;
      board.shown={};
      const bird=zoneImg(s,key("bird"),PERCH.west[0],PERCH.west[1],50,7.2,60);
      board.bird=bird;
    },
    update(board){ /* 停著的鳥輕輕點頭 */
      const b=board.bird;if(b&&!board.busy&&!board.s.fxReduced)b.setAngle(Math.sin(board.s.time.now/420)*3);
    },
    run(board,run){
      if(run.kind!=="bird_flight")return;
      const s=board.s,room=board.room,bird=board.bird,path=run.path,calm=s.fxReduced,leg=calm?140:420;
      const home=PERCH[run.fromIsland]||PERCH.west;
      board.busy=true;room.phase="scene";room.halt();
      for(const slot in run.lit)if(!board.shown[slot]&&path.some(p=>p.slot===slot&&p.event==="stop"))board.shown[slot]=false;
      const fly=(to,ms,done)=>{
        const fx=bird.x,fy=bird.y;let frame=0;
        bird.setFlipX(to.x<fx).setAngle(0);
        const flap=s.time.addEvent({delay:110,loop:true,callback:()=>{frame^=1;const k=key("bird-fly-"+(frame+1));if(s.textures.exists(k))bird.setTexture(k).setDisplaySize(75,61)}});
        zoneSfx("wing-flap");
        s.tweens.addCounter({from:0,to:1,duration:ms,ease:"Sine.InOut",onUpdate:t=>{const k=t.getValue();bird.setPosition(fx+(to.x-fx)*k,fy+(to.y-fy)*k-46*Math.sin(Math.PI*k))},
          onComplete:()=>{flap.remove();if(s.textures.exists(key("bird")))bird.setTexture(key("bird")).setDisplaySize(60,50);done()}});
      };
      /* 素石不停：鳥往前探一段，遠處被牠照亮一瞬間 */
      const peek=(p,done)=>{
        const next=p.slot==="slot_1"?"slot_2":p.slot==="slot_2"?"slot_3":"";
        const spot=next?{x:board.L.sockets[next].x,y:board.L.sockets[next].base}:{x:1470,y:240};
        zoneSfx("bird-chirp",1.2);
        const glow=s.add.image(spot.x,spot.y-44,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff0b0).setScale(4.2,3.4).setDepth(7.9).setAlpha(0);
        const ghost=[];
        const ledge=zoneImg(s,key("ledge-lit"),next?spot.x+40:1455,spot.y+34,40,7.95,220).setDisplaySize(next?220:290,38).setAlpha(0);ghost.push(ledge);
        if(next){
          const seat=zoneImg(s,key("glyph-seat"),spot.x,spot.y+2,40,8,80).setDisplaySize(80,40).setAlpha(0);
          const mark=zoneImg(s,key("glyph-"+board.rules.slots[next].silhouette),spot.x,spot.y-34,64,8.1,64).setDisplaySize(64,64).setAlpha(0);
          ghost.push(seat,mark);
        }else ghost.push(zoneImg(s,"door",1540,spot.y+8,150,8,100).setAlpha(0));
        s.tweens.add({targets:[glow,...ghost],alpha:{from:0,to:.95},duration:220,hold:calm?500:1100,yoyo:true,onComplete:()=>{glow.destroy();for(const o of ghost)o.destroy();done()}});
      };
      let i=1;
      bird.setPosition(home[0],home[1]);
      const go=()=>{
        const p=path[i++];
        if(!p){ /* 飛回拉繩那一層 */
          fly({x:home[0],y:home[1]},leg,()=>{
            board.shown={};settle(board);board.busy=false;board.marks();
            const e=run.firstError;
            if(run.status==="lit_all"){board.keep();room.solve("giant-4")}
            else room.say0(!e?"":e.reason==="empty"?"鳥在空石座上轉了一圈就回來了。":e.reason==="blank_stone"?"素石上沒有紋，鳥不停，只是往前照了一下。":"紋樣不合，鳥停不住。");
          });
          return;
        }
        if(p.event==="scout"){peek(path[i-2],go);return}
        fly({x:p.x,y:p.y},leg,()=>{
          if(p.event==="stop"){board.shown[p.slot]=true;board.marks();room.later(260,go)}
          else if(p.event==="stop_wrong"){zoneSfx("bird-chirp",.7);s.tweens.add({targets:bird,x:"+=9",yoyo:true,repeat:3,duration:60,onComplete:go})}
          else go();
        });
      };
      room.cutscene(path.length*(leg+260)+2400,()=>{});
      go();
    }};

  /* 7：同一批部件先組下面壓門閂，再組上面扛人（v93 左擴 380 放回程缺口與石台，避開左上血條與右側門閂、拉桿、巨人區） */
  const OX7=380,ride7={home:1050+OX7,up:1453+OX7};
  const L7={board:"7",flag:"giant-7",partScale:.65,
    giants:[{key:"low",x:550+OX7,s:.65,slots:{foot:"low_foot",body:"low_body",head:"low_head"}},
            {key:"up",x:1050+OX7,s:.65,slots:{foot:"up_foot",body:"up_body",head:"up_head"}}],
    pile:{bag:200+OX7,foot:732+OX7,body:800+OX7,head:868+OX7},
    islandAt:b=>b.s.hero.x>=1540+OX7&&onFloorBelow(b)<=250?"upper":"floor",
    arrive(board){
      const s=board.s,latched=()=>!!board.state.on.latch_down||board.done();
      const chain=s.add.graphics().setDepth(2.8);
      zoneImg(s,key("bolt-hook"),232+OX7,268,40,5,40);
      const bolt=zoneImg(s,key("bolt"),(latched()?176:132)+OX7,268,36,5.1,162).setDisplaySize(162,36);
      board.room.plate(170+OX7,214,"門閂");
      const paint=()=>{
        const on=latched();chain.clear();chain.lineStyle(on?5:4,on?0xffd27a:0x6a6276,on?.95:.8);
        chain.beginPath();chain.moveTo(240+OX7,250);chain.lineTo(240+OX7,116);chain.lineTo(1650+OX7,116);chain.strokePath();
        for(let x=270+OX7;x<1640+OX7;x+=46)chain.strokeCircle(x,116,5);
      };
      paint();board.latchArt={bolt,paint};
    },
    run(board,run){
      const room=board.room,s=board.s,low=board.figs[0],up=board.figs[1];
      if(run.status==="press_latch"){
        wakeThen(board,low,450,()=>{
          low.setPose("stand");board.layout();zoneSfx("giant-stand",.9);s.fxShake(420,.006);
          room.later(420,()=>s.tweens.add({targets:board.latchArt.bolt,x:176+OX7,duration:220,ease:"Quad.In",onComplete:()=>{
            zoneSfx("stone-put-lg",1.2);s.fxSpark(232+OX7,250,1.6,0xffe27a);s.fxShake(200,.008);board.latchArt.paint();room.thing("updoor")?.lift();
          }}));
          room.later(1350,()=>{low.setPose("awake");board.layout();settle(board);room.say0("門閂扣住了，不會再彈開。石頭可以拆下來用。")});
        });
        return;
      }
      if(run.status==="lift_upper"){
        board.keep();
        wakeThen(board,up,450,()=>V.ride(board,up,ride7.home,ride7.up,{x:1590+OX7,y:240},()=>{
          if(board.state.on.latch_down)finish(board,"upper");
          else room.say0("上面的門還閂著。下面那尊還沒站起來壓過門閂。");
        }));
      }
    }};

  /* 8：組身、填爐、巨人起身把人送上高廊 */
  const ride8={west:1182,east:1292};
  const L8={board:"8",flag:"giant-8",partScale:.75,
    giants:[{x:720,s:.75,slots:{foot:"slot_foot",body:"slot_body",head:"slot_head"}}],
    pile:{foot:360,body:445,head:530,g_1:985,g_3:1070,g_4:1155,n_ok:1240},
    sockets:{pwr_foot:{x:980,y:298,base:355},pwr_body:{x:1100,y:298,base:355},pwr_head:{x:1220,y:298,base:355}},
    gauge:{x:1100,y:170},
    islandAt(board){const h=board.s.hero,b=h.body.bottom;return b<=250?"east":b<=365&&h.x>=910&&h.x<=1300?"mid":"floor"},
    run(board,run){
      if(run.status!=="stand_bridge")return;
      const f=board.figs[0],room=board.room,s=board.s;
      board.busy=true;room.phase="scene";room.halt();
      board.swing(board.degFor(run.needle),420);playCue("prop-bell",1.3);
      room.later(560,()=>wakeThen(board,f,700,()=>V.ride(board,f,ride8.west,ride8.east,{x:1450,y:240},()=>finish(board,"exit"))));
    }};

  /* ---------- 房間 ---------- */
  const spot=(id,x,base=GROUND_Y)=>({type:"giant-spot",id:"at-"+id,x,base,[/^(slot|low|up|pwr)_/.test(id)?"slot":"item"]:id});
  const core=L=>({type:"giant-core",id:"core",x:-999,layout:L});
  const piles=L=>Object.entries(L.pile).map(([id,x])=>spot(id,x));
  const candles=(...xs)=>xs.map((x,i)=>({type:"candle",id:"c"+i,x}));
  const room=(name,o)=>({name,node:o.node,width:1170,bg:"c1g-bg-hall",ledge:"stone",bgm:"crypt",gaps:[],platforms:[],hints:[],things:[],hintBy:"工頭",...o});

  Object.assign(ZONES.rooms,{
    "giant-1":room("石巨人前廳",{width:1580,padR:250,entry:"to-fork",alias:{"stairs":"to-fork"},earlyFight:true,mobs:[[1130,"boneguard"],[1295,"rollbug"]],
      steps:[{x1:200,x2:380,top:360},{x1:60,x2:260,top:250},{x1:120,x2:300,top:140}],
      goal:"目標：問問工頭，往右走",intro:"一尊很大的石巨人坐著睡著了。",
      things:[
        {type:"giant-statue",id:"statue",x:930,s:.82},
        {type:"giant-foreman",id:"foreman",x:520,lines:[
          "這是守廳的石巨人。牠睡太久，身上的方石都掉光了。",
          "牠身上有三塊凹下去的淺浮雕。方石要跟浮雕對得上，牠才站得穩。",
          "冠和眼睛在最上面，讓人一看就知道這是誰。核心在正中央，最要緊的東西放這裡，一尊只有一顆。",
          "腳上的足紋在最下面，收尾、指路；蓋牠的人也把名號刻在腳邊。帶側鉤的是工具袋，不是牠身上的。",
          "裝好就拉喚醒桿。裝錯了牠會坐回去，晃的地方就是錯的。"]},
        ...candles(360,720)]}),

    "giant-2":room("頭身腳",{solve:"giant-2",smallMap:true,padR:250,width:1650,carry:true,gaps:[{from:1190,to:1360}],
      goal:"目標：裝好三塊方石，讓巨人扛你過深谷",doneGoal:"目標：過了深谷，往右走",
      intro:"前面是深谷。把方石裝回巨人身上，牠會扛你過去。",doneText:"石巨人醒了！按「上」就能請牠扛你過谷。",
      hints:[{at:70,text:"看巨人身上的淺浮雕：哪一塊刻的圖案跟地上的方石一樣？"},
             {at:140,text:"走到石像前按「上」把石頭放進去，三塊都裝好再拉右邊的桿子。",glow:"wake"}],
      things:[core(L2),...piles(L2),
        spot("slot_foot",715),spot("slot_body",840),spot("slot_head",970),
        {type:"giant-reset",id:"reset",x:270,mech:"reset"},
        {type:"giant-lever",id:"wake",x:1100,mech:"wake",ride:b=>V.ride(b,b.figs[0],ride2.home,ride2.east,{x:1480,y:GROUND_Y},()=>{})},
        {type:"giant-gap",id:"gap",x:-999,from:1190,to:1360,flag:"giant-2"},
        {type:"giant-call",id:"call",x:1480,ride:b=>V.ride(b,b.figs[0],ride2.east,ride2.home,{x:1100,y:GROUND_Y},()=>{})},
        ...candles(320,1560)]}),

    "giant-3":room("動力爐",{solve:"giant-3",smallMap:true,width:1400,carry:true,
      afterMobs:{mobs:[[555,"boneguard"],[735,"rollbug"]],range:[300,1120]},
      goal:"目標：讓巨人有力氣，打開石門",doneGoal:"目標：石門開了，往右走",
      intro:"頭和腳還在，胸口空著。裝對了，爐子的蓋子才會掀開。",doneText:"石巨人站起來了，石門打開。",
      hints:[{at:70,text:"先把胸口那塊裝上，爐子上的兩個槽才打得開。"},
             {at:140,text:"金框的槽一定要裝。圓槽放圓石，方槽放方石。",glow:"at-slot_gold_round"}],
      things:[core(L3),...piles(L3),
        spot("slot_body",740),spot("slot_gold_round",870),spot("slot_square",980),
        {type:"giant-reset",id:"reset",x:270,mech:"reset"},
        {type:"giant-lever",id:"wake",x:1130,mech:"wake"},
        {type:"giant-tablet",id:"sign",x:210,say:"石牌刻著：金框的槽一定要裝。失敗時牠只亮最前面那個錯處；裝對的石頭會留在原位。"},
        {type:"giant-gate",id:"stonegate",x:1260,flag:"giant-3",msg:"石門關著。先讓石巨人站起來。"},
        ...candles(320,1330)]}),

    "giant-4":room("報路鳥",{solve:"giant-4",smallMap:true,padR:250,width:1600,carry:true,bg:"c1g-bg-dark",
      goal:"目標：讓報路鳥點亮三座石台",doneGoal:"目標：爬上高台，往右走",
      intro:"高處一片黑。石鳥只停在刻了紋的石塊上。",doneText:"三座石台全亮了。",
      hints:[{at:70,text:"把石塊放上石座，再拉旁邊的鳥鈴繩。石座刻什麼紋，石塊就要什麼紋。"},
             {at:150,text:"素石不會讓石台亮，可是鳥飛過去時，看得到下一座石座要什麼紋。"}],
      things:[core(L4),...piles(L4),
        spot("slot_1",880),spot("slot_2",960,355),spot("slot_3",1120,240),
        {type:"giant-ledge",id:"ledge1",x:-999,slot:"slot_1",x1:900,x2:1100,top:355},
        {type:"giant-ledge",id:"ledge2",x:-999,slot:"slot_2",x1:1050,x2:1310,top:240},
        {type:"giant-ledge",id:"ledge3",x:-999,slot:"slot_3",x1:1300,x2:1850,top:240},
        {type:"giant-reset",id:"reset",x:260,mech:"reset"},
        {type:"giant-bell",id:"bell_w",x:370,px:336,mech:"bell_w"},
        {type:"giant-bell",id:"bell_1",x:1070,px:1046,base:355,mech:"bell_1"},
        {type:"giant-bell",id:"bell_2",x:1240,px:1216,base:240,mech:"bell_2"},
        ...candles(230,1540)]}),

    "giant-5":room("退件",{solve:"giant-5",smallMap:true,width:1480,carry:true,
      afterMobs:{mobs:[[640,"boneguard"],[825,"rollbug"]],range:[310,1250]},
      goal:"目標：把爐子填對，打開石門",doneGoal:"目標：石門開了，往右走",
      intro:"指針要停在綠色區。胸口還露著半個徽記。",doneText:"爐子收下了，石門打開。",
      hints:[{at:70,text:"圓石上有刻痕，兩顆的力氣會加在同一根指針上。"},
             {at:140,text:"方石的圖案要跟胸口那半個徽記一樣，而且不能缺角。",glow:"at-slot_3"}],
      things:[core(L5),...piles(L5),
        spot("slot_1",880),spot("slot_2",995),spot("slot_3",1110),
        {type:"giant-emblem",id:"emblem",x:1014,y:298},
        {type:"giant-reset",id:"reset",x:270,mech:"reset"},
        {type:"giant-lever",id:"wake",x:1230,mech:"wake"},
        {type:"giant-gate",id:"stonegate",x:1340,flag:"giant-5",msg:"石門關著。爐子還沒點著。"},
        ...candles(320,1420)]}),

    "giant-6":room("修石工地",{width:1400,bg:"c1g-bg-works",alias:{"stairs-down":"to-7"},
      goal:(w,r)=>!w.solved.includes("giant-ambush")?"目標：打退怪物":Ch1Route.passed(r)?"目標：從前面的井口下去":abilityUsable("wolf")?"目標：化狼鑽過低石樑":"目標：到石座拿疾行獸印",
      intro:w=>w.solved.includes("giant-ambush")?"工地安靜下來了。低石樑後方有個落井，最右邊牆角有一道很窄的石縫。":"工地裡有動靜！前面的低石樑擋住了路。",
      ambush:{flag:"giant-ambush",say:"怪物從石料堆裡爬出來！打退牠們，井口才會打開。",mobs:[[520,"boneguard"],[640,"rollbug"],[760,"boneguard"]]},foes:["boneguard","rollbug"],
      /* v92 打退怪物升起狼石座；低石樑要化狼鑽過，煞車停在 x1000～1090 實心地板，落井在 1090～1210，1210～1270 往密室 */
      abilityPickup:{key:"wolf",x:720,ready:()=>zoneWorld("ch1-giant").solved.includes("giant-ambush"),riseText:"工地的石座升起來了！",hint:"石樑底下有一道低低的抓痕。"},
      abilityRoute:{id:"giant-beam",key:"wolf",kind:"crawl",fromX:840,toX:1000,safeBefore:790,safeAfter:1055,
        reason:"石樑太低，人鑽不過去。",where:"打退工地的怪物，石座就會升起。",doneText:"鑽過來了！前面有落井，往右跳過去能到石縫。",onDone:room=>Ch1Route.brake(room)},
      things:[
        {type:"c1-barrier",id:"beam",style:"beam",x:920},
        {type:"giant-crack",id:"crack",x:1310},
        ...candles(240,680)]}),

    "giant-7":room("兩個巨人",{solve:"giant-7",smallMap:true,padR:250,width:1700+OX7,entry:"to-6",carry:true,platforms:[{x1:1540+OX7,x2:1950+OX7,top:240}],
      steps:[{x1:220,x2:380,top:360},{x1:240,x2:400,top:250},{x1:220,x2:380,top:140}],
      goal:(w,r)=>w.solved.includes("giant-7")?"目標：在高廊上往右走":r.giant?.state.on.latch_down?"目標：走上高廊":"目標：打開高廊上的門",
      intro:"上面的門被門閂扣著。兩尊巨人，石頭只有一份。",doneText:"你上到高廊了。",
      hints:[{at:90,text:"左邊那尊站起來會壓到門閂。壓下去就永遠扣住了。"},
             /* 指下一步：先拆左邊的、裝到右邊空位，三塊都裝好才指右邊的桿子 */
             {at:180,text:"門閂扣住後，把三塊石頭拆下來，改裝到右邊那尊身上。",glow:(w,r)=>{
               const b=r.giant,at=slot=>b.occupant(slot),low=["low_foot","low_body","low_head"],up=["up_foot","up_body","up_head"];
               if(!b.state.on.latch_down)return "wake_low";
               const spare=b.heldId()?up.find(slot=>!at(slot)&&b.can("put",slot)):low.find(at);
               return spare?"at-"+spare:"wake_up";
             }}],
      things:[core(L7),...piles(L7),
        spot("low_foot",435+OX7),spot("low_body",550+OX7),spot("low_head",665+OX7),
        spot("up_foot",935+OX7),spot("up_body",1050+OX7),spot("up_head",1165+OX7),
        {type:"giant-lever",id:"wake_low",x:295+OX7,mech:"wake_low"},
        {type:"giant-lever",id:"wake_up",x:1330+OX7,mech:"wake_up",ride:b=>V.ride(b,b.figs[1],ride7.home,ride7.up,{x:1590+OX7,y:240},()=>{})},
        {type:"giant-reset",id:"reset",x:1440+OX7,mech:"reset"},
        {type:"giant-cliff",id:"cliff",x:1540+OX7,top:240},
        {type:"giant-gate",id:"updoor",x:1652+OX7,base:240,h:150,w:56,latch:true,flag:"giant-7",msg:"上面的門還閂著。"},
        ...candles(470+OX7,1180+OX7)]}),

    "giant-8":room("起身廳",{solve:"giant-8",smallMap:true,padR:250,width:1700,carry:true,platforms:[{x1:915,x2:1290,top:355},{x1:1420,x2:1950,top:240}],
      goal:"目標：走上高廊，找到守衛房",doneGoal:"目標：在高廊上走進守衛房",
      intro:"最後一尊。身體裝對，工架上的爐槽才會打開。",doneText:"石巨人把你送上高廊了。",
      hints:[{at:90,text:"三塊身體石先裝對，工架上的三個爐槽才會一個個打開。"},
             {at:180,text:"兩顆圓石加起來要剛好停在綠色區，最大的不一定對。",glow:"at-pwr_foot"}],
      things:[core(L8),...Object.entries(L8.pile).map(([id,x])=>spot(id,x)),
        spot("slot_foot",610),spot("slot_body",720),spot("slot_head",835),
        spot("pwr_foot",980,355),spot("pwr_body",1100,355),spot("pwr_head",1220,355),
        {type:"giant-reset",id:"reset",x:260,mech:"reset"},
        {type:"giant-lever",id:"wake",x:1340,mech:"wake",ride:b=>V.ride(b,b.figs[0],ride8.west,ride8.east,{x:1450,y:240},()=>{})},
        {type:"giant-cliff",id:"cliff",x:1420,top:240},
        {type:"giant-call",id:"call",x:1465,base:240,ride:b=>V.ride(b,b.figs[0],ride8.east,ride8.west,{x:1340,y:GROUND_Y},()=>{})},
        {type:"door",id:"to-9",x:1648,base:240,to:"giant-9",at:"back",label:"守衛房",need:"giant-8",needMsg:"先讓石巨人站起來。"},
        ...candles(230,900)]}),

    "giant-9":{name:"無頭石衛之間",width:1170,arena:true,bg:"c1g-bg-hall",platforms:[],
      questData:giantGuardData,make:scene=>new GiantGuardRoom(scene,giantGuardData(),"giant-9"),
      things:[{type:"door",id:"back",x:100}]},

    "giant-10":room("石料密室",{width:1170,bg:"c1g-bg-works",
      goal:"目標：看看裡面藏了什麼",intro:"堆滿石料的小房間。",
      things:[
        {type:"chest",id:"giant-chest",x:720},
        {type:"giant-tablet",id:"note",x:470,say:"工頭的舊筆記：「每塊石頭都知道自己該在哪，名字寫清楚就好。」"},
        ...candles(300,900)]})
  });

  const g=(x,y)=>({x,y,w:1,h:1});
  const R=(name,x,y,more)=>({name,grid:g(x,y),bg:"c1g-bg-hall",ledge:"stone",bgm:"crypt",...more});
  const way=(id,dir,to,at,more)=>({id,dir,to,at,...more});
  const down=(id,to,at,x,more)=>way(id,"down",to,at,{kind:"stair",x,y:GROUND_Y,w:110,...more});
  Castle.registerZone("ch1-giant",{
    name:"石巨人之廳",prefix:"石巨人之廳",chapter:"ch1",stageId:"ch1-giant",gateKey:"石巨人之廳",legacyDefaultOpen:false,built:true,
    start:"giant-1",bgm:"crypt",textures:TEX,
    shorts:["trunk"],chests:["giant-chest"],
    solved:["giant-2","giant-3","giant-4","giant-5","giant-ambush","giant-7","giant-8","giant-guard"],
    map:{"giant-1":[0,0],"giant-2":[1,0],"giant-3":[2,0],"giant-4":[3,0],"giant-5":[0,1],"giant-6":[1,1],"giant-10":[2,1],"giant-7":[1,2],"giant-8":[2,2],"giant-9":[2,3]},
    links:[["giant-1","giant-2"],["giant-2","giant-3"],["giant-3","giant-4"],["giant-4","giant-5"],["giant-5","giant-6"],["giant-6","giant-10"],["giant-6","giant-7"],["giant-7","giant-8"],["giant-8","giant-9"]],
    extra:{optionalGate:true},
    rooms:{
      "giant-1":R("石巨人前廳",2,9,{width:ZONES.rooms["giant-1"].width}),"giant-2":R("頭身腳",3,9),"giant-3":R("動力爐",4,9),
      "giant-4":R("報路鳥",5,9,{bg:"c1g-bg-dark",width:1600}),"giant-5":R("退件",6,9),
      "giant-6":R("修石工地",7,9,{bg:"c1g-bg-works"}),"giant-10":R("石料密室",8,9,{kind:"secret",bg:"c1g-bg-works",ability:"wolf"}),
      "giant-7":R("兩個巨人",7,10,{width:ZONES.rooms["giant-7"].width}),"giant-8":R("起身廳",8,10),"giant-9":R("無頭石衛之間",8,11,{kind:"guard",bossId:"ch1-giant"})
    },
    openings:{
      "giant-1":[way("to-fork","up","ch1-fork","to-giant",{pass:"hole",x:200,w:150,land:[350,GROUND_Y]}),way("to-2","right","giant-2","to-1")],
      "giant-2":[way("to-1","left","giant-1","to-2"),way("to-3","right","giant-3","to-2",{need:"giant-2",needMsg:"深谷還沒過去。"})],
      "giant-3":[way("to-2","left","giant-2","to-3"),way("to-4","right","giant-4","to-3",{need:"giant-3",needMsg:"石門還關著。"})],
      "giant-4":[way("to-3","left","giant-3","to-4"),way("to-5","right","giant-5","to-4",{y:240,toY:GROUND_Y,need:"giant-4",lockWall:false,needMsg:"高台那頭還是暗的。"})],
      "giant-5":[way("to-4","left","giant-4","to-5",{toY:240}),way("to-6","right","giant-6","to-5",{need:"giant-5",needMsg:"石門還關著。"})],
      "giant-6":[way("to-5","left","giant-5","to-6"),
        way("to-secret","right","giant-10","to-6",{ability:"wolf"}),
        way("to-7","down","giant-7","to-6",{pass:"hole",x:1150,w:120,land:[1055,GROUND_Y],need:"giant-ambush",needMsg:"怪物守著這座井，先打退牠們。",needRoute:(w,room)=>Ch1Route.behind(room)?"":"giant-beam"})],
      "giant-10":[way("to-6","left","giant-6","to-secret",{toX:1245})],
      "giant-7":[way("to-6","up","giant-6","to-7",{pass:"hole",x:310,w:120,land:[400,GROUND_Y]}),
        way("to-8","right","giant-8","to-7",{y:240,toY:GROUND_Y,need:"giant-7",lockWall:false,needMsg:"上面的門還閂著。"})],
      "giant-8":[way("to-7","left","giant-7","to-8",{toY:240}),way("to-9","down","giant-9","back",{kind:"door"}),
        way("short-fork","down","ch1-fork","short-giant",{pass:"ride",x:1555,w:76,y:240,land:[1485,240],need:"giant-8",oneWay:true,short:"trunk",setFlag:"giant-8",needMsg:"先讓石巨人站起來，升降籠才放得下去。"})],
      "giant-9":[way("back","up","giant-8","to-9",{kind:"door"})]
    }
  });
})();
