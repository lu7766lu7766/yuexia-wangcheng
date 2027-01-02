/* 地圖編輯器的靜態檢查：只看房間資料，不開遊戲。瀏覽器（panel.js）和 node（測試）共用。
   紅色＝不能上線，黃色＝只提醒。每一條都附白話文字和畫面上的位置（x、牆頂 top、底 bottom）。
   補牆看 room()；搬石台、改缺口看 terrain()，怪看 mobs()，陷阱看 traps()（改之前就有的問題不算，見 changed()）。 */
(function(root){
"use strict";
const GROUND=470,
  HALF=26,          /* 牆的半寬（跟 MapEdits.WALL.half 一樣） */
  HERO=21,          /* 主角半身寬 */
  EDGE_HALF=42,     /* 盡頭自動石牆的半寬（edge-wall.js） */
  JUMP=160,         /* 牆高不超過這麼多：跳得過（三職業實測 160 過、180 不過；map-editor-v96.cjs 會真的跳） */
  EXIT_NEAR=110,    /* 離左右出口多近算蓋住 */
  MIN_HEIGHT=60;
const MOB_NAME={skeleton:"骷髏",imp:"小鬼",grimoire:"魔書",gargoyle:"石像鬼",boneguard:"石骨兵",rollbug:"滾石蟲",merman:"魚人",raven:"烏鴉",
  hound:"獵犬",archer:"弓手",spider:"蜘蛛",ghost:"幽靈",mimic:"寶箱怪",clockwork:"發條兵",inkslime:"墨團",quill:"羽筆",snakehead:"蛇首",rubble:"碎石怪",portrait:"畫像怪"};
/* 看看而已、不必走到的東西。確定不用按、不用敲、不用讀的才放進來；沒列到的一律當成「要走得到」 */
const DECOR=/^(run-(decor|webs|stars|veil|abyss|course|peek)|zone-sign|litdeco|rest-mark|b-(mood|steam|scrap|belt)|reply-decor|map-mine-decor|c1-(mood|theme|collapse|ribs|gallery|stomp)|fr-dim|giant-(statue|emblem|core)|grate-tip|puzzle|candle|edit-wall|door)$/;
/* 零件的位置寫在別的地方、這裡算不出來的機關 */
const HIDDEN=/^(puzzle|fr-board|crate|pipe|chain|light|trial|bridge|c1board|c1-(mirror|works|blank)|giant-core)$/;
const CHEST=/chest|run-reward|run-cache|niche|hallchest/;
/* 會動、會出現的落腳處：零件種類 → 人踩得到的位置 [x1,x2,高度]。加新零件就在這裡加一筆 */
const STANDS={
  "star-ring":t=>Array.from({length:t.n},(_,k)=>k*360/t.n).flatMap(k=>{const out=[];for(let a=0;a<360;a+=t.step){const r=((t.phase??0)+k+a)*Math.PI/180,x=t.cx+t.r*Math.cos(r),w=t.w??110;out.push([x-w/2,x+w/2,Math.round(t.cy-t.r*Math.sin(r))])}return out}), /* 星圖環每一格（按幾下都行、隨時能再轉） */
  "bird-bell":t=>t.steps||[], /* 敲了鈴才有的信封踏板，鈴一直可以敲 */
  "field-belt":t=>t.top===undefined?[]:[[t.x1,t.x2,t.top]],
  "field-chute":(t,things)=>{const b=things.find(o=>o.id===t.belt);return b?[[b.x1,b.x2,(b.top??GROUND)-FIELD_PARCEL.size]]:[]}, /* 落定的包裹跟著帶子走完全程 */
  "field-ladder":t=>{const base=t.base??GROUND,n=t.hang?1:t.steps??2,w=FIELD_LADDER.width;
    return [t.x,t.to].flatMap(x=>Array.from({length:n},(_,i)=>[x-w/2,x+w/2,t.hang?base:base-Math.round((t.h??220)*(i+1)/n)]))},
  "field-slab":t=>[[t.x1,t.x2,t.base]],
  "field-prop":t=>[[t.rock.x1,t.rock.x2,t.rock.top]],
  "giant-ledge":t=>[[t.x1,t.x2,t.top]], /* 報路鳥點亮的石台 */
  "hall-lift":t=>[[t.x1,t.end??t.x2,t.top]] /* 升降籠載上去的那一層樓 */
};
/* ---------- 石台與缺口的數字（map-editor-drag-v96.cjs 會真的量、真的跳） ----------
   三職業實測（60fps）：單跳腳底最高升 162.6、二段跳 243.4，三個一樣；平地單跳橫跨 攻城師 196／鑑定師 229／架構師 261
   （二段跳 288／336／384）。一律用最慢的攻城師（每秒 240）算，任何職業都過得去才算過。 */
const TERRAIN={
  narrow:60,          /* 石台最窄 */
  ceil:100,           /* 石台頂最高到這裡（再高人站上去頂到畫面上緣） */
  slab:30,            /* 兩座石台左右重疊、高度差不到這麼多＝疊在一起（石台本身厚 22～24） */
  head:100,           /* 石台頂比腳下的地面高不到這麼多＝人站不直（人高 74＋石台厚 22；原本的房間最低是 110） */
  easy:130,           /* 一般石台一階 110；超過這麼多要按滿跳鍵（輕點只有一半多） */
  rise:[160,240],     /* 單跳、二段跳上得去的高度 */
  speed:240,fall:2350,up:[.45,.75],peak:[162,243],slack:30, /* 橫向跳得到多遠＝速度×（上升秒數＋落下秒數）＋身體寬 */
  seam:82,            /* 往上的通路：腳底要升過這條線（passage.js PASSAGE.seam） */
  clear:30,exit:60    /* 缺口離落點、左右出口至少這麼遠 */
};
/* 只有這些要踩在地上；會飛的、住在坑裡的魚人、站高處的弩手，缺口挖到不算問題 */
const WALKERS=/^(skeleton|boneguard|rollbug|hound|clockwork|mimic|inkslime|quill|rubble)$/;
/* 純擺飾：浮在半空或底下被挖空只提醒。按了會說話的（有 say）、人、門、機關都不算，一律擋 */
const SOFT=/^(candle|run-decor|b-scrap|c1-theme|c1ruin|prop|giant-statue|sort-heap)$/,isSoft=t=>SOFT.test(t.type)&&!t.say;
/* 不必踩在石台上的怪：會飛的、住在坑裡的魚人 */
const FLYERS=/^(imp|grimoire|gargoyle|raven|ghost|snakehead|merman)$/;
/* 二段跳在地圖室 map-6 才拿到：在那之前走得到的地方，只有二段跳上得去＝走不通（紅）；之後的區只提醒（黃） */
const EARLY_ZONE=/^pro-0[12]$/,EARLY_ROOM=/^map-([1-6]|r[12])$/;
const noDouble=ctx=>EARLY_ZONE.test(ctx.zone||"")||EARLY_ROOM.test(ctx.key||"");
const LATER="（這一區還拿不到二段跳）";
const NOT_PLACED=/^(run-(course|veil|abyss|webs|stars|peek|lamp|blade|mover|crumble)|b-mood|c1-(mood|stomp))$/;
const THING_NAME={"edit-gate":"鐵柵","edit-lever":"拉桿","edit-plate":"壓板","run-crumble":"崩落石台","run-mover":"移動台","run-spikes":"地刺","run-blade":"擺錘刀","run-lamp":"吊燈","run-wall":"裂牆","run-decor":"擺設",
  "b-belt":"輸送帶","b-steam":"蒸汽口","b-scrap":"廢齒輪",candle:"蠟燭","bird-post":"鳥架","bird-gate":"石門","run-tablet":"畫板","run-note":"手記",
  "edit-chest":"寶箱","edit-item":"道具","zone-sign":"指示牌","c1-sign":"指示牌","c1-tablet":"石板","c1-title":"刻字牆","c1-title-block":"石塊","c1-barrier":"木樑","giant-crack":"裂縫","c1-blank-door":"門","c1-blank-key":"鑰匙","c1-blank-back":"回程記號"};
const nameOf=type=>THING_NAME[type]||(CHEST.test(type)?"寶箱":thingLabel(type));
const thingLabel=type=>CHEST.test(type)?"寶箱":type==="edit-item"?"道具":/^edit-(gate|lever|plate)$/.test(type)?THING_NAME[type]:/keeper|mason|npc|ferryman|foreman/.test(type)?"角色":/winch/.test(type)?"絞盤":/lever/.test(type)?"拉桿":/key/.test(type)?"鑰匙":
  /tablet|note|ruin|title$/.test(type)?"石板":/stone|title-block/.test(type)?"石塊":/bell/.test(type)?"鐘":/hourglass/.test(type)?"沙漏":/mirror/.test(type)?"鏡子":/valve|sluice/.test(type)?"水閥":
  /lamp|light/.test(type)?"燈":/lift/.test(type)?"升降台":/door|gate/.test(type)?"門":"機關";

/* 不用站在地上的怪（跟 run-packs 的測試同一份名單） */
const AIRBORNE=/^(imp|grimoire|gargoyle|raven|ghost|snakehead|merman|portrait|spider)$/;
/* 跑圖房的規矩（跟 tests/run-packs-v95 一樣） */
const PACK={total:[10,20],wave:[2,7],elite:1,edge:40,near:200};
const TRAP=/^(run-(spikes|blade|lamp|crumble|mover)|b-steam)$/,SPIKY=/^(run-spikes|b-steam)$/; /* SPIKY＝一段地面定時會傷人 */
const Things=typeof module!=="undefined"&&typeof require==="function"?require("./check-things.js").MapThingRules:root.MapThingRules;
const Gates=typeof module!=="undefined"&&typeof require==="function"?require("./check-gates.js").MapGates:root.MapGates;
/* 一次放不齊的東西（怪要一隻一隻加、鐵柵要先放再接拉桿）：擺的時候只提醒，送出前才擋 */
const PENDING=["mob-total","mob-wave","mob-elite","gate-unlinked","gate-stuck"];
/* 陷阱會占到哪裡：一段或幾段 {x1,x2,y}（y＝它所在的高度）。移動台是兩頭 */
const BLADE=42; /* 擺錘刀會受傷的半寬，跟 run-parts.js 的 RUN_BLADE.w 一樣 */
const reachOf=t=>{
  if(t.type==="run-mover"){const top=t.top??GROUND,dx=t.to?.x||0;return [{x1:t.x1,x2:t.x2,y:top},{x1:t.x1+dx,x2:t.x2+dx,y:t.to?.top??top}]}
  if(SPIKY.test(t.type)||t.type==="run-crumble")return [{x1:t.x1,x2:t.x2,y:t.top??GROUND}];
  const floor=t.floor??GROUND;
  if(t.type==="run-lamp")return [{x1:t.x-56,x2:t.x+56,y:floor}];
  const len=t.len??floor-48-(t.y??24),half=Math.round(len*Math.sin((t.arc??20)*Math.PI/180))+BLADE;
  return [{x1:t.x-half,x2:t.x+half,y:floor}];
};

const MapCheck={
  HALF,HERO,JUMP,GROUND,DECOR,TERRAIN,CHEST,nameOf,MOB_NAME,AIRBORNE,PACK,reachOf,PENDING,
  gates(ctx){return Gates.gates(ctx,{flood:this.flood.bind(this),spans:this.spans.bind(this),reachOf,nameOf})},

  /* ---------- 怪：數量、菁英、站位（只看有波次的房間） ---------- */
  mobs(ctx){
    if(!ctx.waves)return [];
    const out=[],all=ctx.waves.flatMap(w=>w.off?[]:w.mobs),
      add=(code,text,extra)=>out.push({level:"red",code,room:ctx.key,text,tag:extra?.mob?[extra.mob.wave,extra.mob.i??"",extra.x].join(","):"",...extra});
    const elites=all.filter(m=>m.elite).length;
    if(all.length<PACK.total[0]||all.length>PACK.total[1])add("mob-total","這間有 "+all.length+" 隻怪，要 "+PACK.total.join("～")+" 隻。"+(all.length>PACK.total[1]?"請拿掉幾隻。":"請再加幾隻。"));
    if(elites!==PACK.elite)add("mob-elite","這間要剛好一隻菁英（現在 "+elites+" 隻）。");
    ctx.waves.forEach((w,n)=>{
      if(w.off)return;
      const name="第 "+(n+1)+" 波",mid=(w.zone[0]+w.zone[1])/2;
      const at=m=>({x:m.x,top:(m.top??GROUND)-90,box:{x1:m.x-26,x2:m.x+26,top:(m.top??GROUND)-90,bottom:m.top??GROUND},mob:{wave:n,i:m.i}}),
        say=(code,m,what)=>add(code,name+"的"+(MOB_NAME[m.kind]||"怪")+what+"（x="+m.x+"）。",at(m));
      if(w.zone[0]<0||w.zone[1]>ctx.width||w.zone[0]>=w.zone[1]||w.y&&(w.y[0]<-ctx.rise||w.y[1]>GROUND||w.y[0]>=w.y[1]))
        add("wave-outside",name+"的出現區超出房間。",{x:mid,top:w.y?.[0]??GROUND,mob:{wave:n}});
      if(w.mobs.length<PACK.wave[0]||w.mobs.length>PACK.wave[1])add("mob-wave",name+"有 "+w.mobs.length+" 隻，一波要 "+PACK.wave.join("～")+" 隻。"+(w.mobs.length>PACK.wave[1]?"請拿掉幾隻，或改加到別的波。":"請再加幾隻。"),{x:mid,top:200,mob:{wave:n}});
      else if(w.mobs.filter(m=>Math.abs(m.x-mid)>PACK.near).length<PACK.wave[0])add("mob-near",name+"的怪站得離出現區中間太近，走進來時不會出現（至少兩隻要站遠一點）。",{x:mid,top:200,mob:{wave:n}});
      for(const m of w.mobs){
        /* 任何怪種都能放（套用時會補載圖）；只有遊戲裡根本沒有的才擋 */
        if(!MOB_NAME[m.kind]||ctx.art&&!ctx.art(m.kind))say("mob-kind",m,"不能用，遊戲裡沒有這種怪的圖");
        const picky=this.habitat(ctx,m);
        if(picky)out.push({level:"yellow",code:"mob-habitat",room:ctx.key,...at(m),tag:[n,m.i,m.x,m.kind].join(","),text:name+"的"+MOB_NAME[m.kind]+picky+"（x="+m.x+"）。"});
        if(m.x<PACK.edge||m.x>ctx.width-PACK.edge)say("mob-outside",m,"跑出房間了");
        /* 遊戲不會把怪生在人的旁邊（run-course：200 以內略過）：從哪一頭走進來會少這一隻，逐隻講 */
        const L=Math.abs(m.x-w.zone[0])<=PACK.near,R=Math.abs(m.x-w.zone[1])<=PACK.near;
        if(L||R)out.push({level:"yellow",code:"mob-close",room:ctx.key,...at(m),tag:[n,m.i,m.x].join(","),
          text:name+"的"+(MOB_NAME[m.kind]||"怪")+"離出現區太近：從"+(L&&R?"兩邊":L?"左邊":"右邊")+"走進來時，這隻不會出現。請搬到離出現區 "+(PACK.near+10)+" 以外（x="+m.x+"）。"});
        /* 這一波要爬到上面才出現，新的怪卻放在地面：玩家在上面打不到牠 */
        if(m.top===undefined&&w.y&&w.y[1]<GROUND)out.push({level:"yellow",code:"mob-floor",room:ctx.key,...at(m),tag:[n,m.i,m.x].join(","),
          text:name+"是走到上面才出現的，"+(MOB_NAME[m.kind]||"怪")+"卻放在地面，玩家打不到牠。請搬到上層的石台（x="+m.x+"）。"});
        if(AIRBORNE.test(m.kind))continue;
        if(m.top!==undefined){if(!(ctx.steps||[]).some(p=>p.top===m.top&&m.x>=p.x1+10&&m.x<=p.x2-10))say("mob-float",m,"腳下沒有石台，會浮在半空")}
        else if((ctx.gaps||[]).some(g=>m.x>g.from&&m.x<g.to))say("mob-pit",m,"站在坑裡，請搬到地面上");
      }
    });
    return out;
  },
  /* 有些怪要有特定的地方才像樣：不擋，只提醒 */
  habitat(ctx,m){
    const home=ctx.homes?.has(m.kind); /* 這一區本來就有牠：背景已經合用 */
    if(m.kind==="merman"&&!home&&!(ctx.gaps||[]).some(g=>m.x>g.from-200&&m.x<g.to+200))return "住在水裡，附近沒有坑或水道，只會在地上走";
    if(m.kind==="portrait"&&!home&&!(ctx.walls||[]).some(w=>Math.abs(w.x-m.x)<130)&&!(ctx.edgeSides||[]).some(e=>Math.abs(m.x-(e.right?ctx.width:0))<130))
      return "是掛在牆上的畫，這裡沒有牆面，看起來會浮在半空（可以在旁邊補一道石牆）";
    if(m.kind==="spider"&&!(ctx.steps||[]).some(p=>m.x>=p.x1&&m.x<=p.x2&&p.top<(m.top??132)))return "要倒掛在石台下面，這裡上面沒有石台，會掛在半空";
    return "";
  },

  /* ---------- 自己放的寶箱和道具：不壓出入口、不跟要按上的東西擠在一起 ---------- */
  loot(ctx){
    const out=[];
    for(const t of ctx.loot||[]){
      const name=t.type==="edit-item"?"道具":"寶箱",half=t.type==="edit-item"?20:40;
      const push=(code,text)=>out.push({level:"red",code,room:ctx.key,text:name+text+"（x="+t.x+"）。",x:t.x,top:t.y-70,box:{x1:t.x-half,x2:t.x+half,top:t.y-70,bottom:t.y},thing:t.id,tag:[t.id,t.x,t.y,code].join(",")});
      const near=(x,y,d)=>Math.abs(y-t.y)<40&&Math.abs(x-t.x)<d;
      if(t.x-half<0||t.x+half>ctx.width)push("loot-outside","超出房間了");
      const land=(ctx.landings||[]).find(l=>near(l.x,l.y,half+HERO+20));
      if(land)push("loot-landing","壓在從"+land.label+"進來的落點上");
      const exit=(ctx.exits||[]).find(e=>Math.abs(e.y-t.y)<40&&(e.dir==="left"?t.x<EXIT_NEAR:t.x>ctx.width-EXIT_NEAR));
      if(exit)push("loot-exit","壓在"+exit.label+"上");
      if(Number.isFinite(ctx.lamp)&&near(ctx.lamp,ctx.lampY??GROUND,90))push("loot-lamp","和存檔燈擠在一起");
      const on=(ctx.traps||[]).find(o=>reachOf(o).some(p=>near((p.x1+p.x2)/2,p.y,(p.x2-p.x1)/2+half)));
      if(on)out.push({level:"yellow",code:"loot-trap",room:ctx.key,text:name+"和"+nameOf(on.type)+"疊在一起，拿的時候容易受傷（x="+t.x+"）。",x:t.x,top:t.y-70,box:{x1:t.x-half,x2:t.x+half,top:t.y-70,bottom:t.y},thing:t.id,tag:[t.id,t.x,t.y,"loot-trap"].join(",")});
      if(t.type==="edit-chest"&&(ctx.presses||[]).some(o=>o.id!==t.id&&near(o.x,o.y,100)))push("loot-crowd","和旁邊要按上的東西太近，會分不出按到哪一個");
    }
    return out;
  },

  /* ---------- 陷阱：不可壓在出口、落點、存檔燈上；吊台兩頭要接得到；地刺要有地方插 ---------- */
  traps(ctx){
    const out=[],W=ctx.width,all=ctx.traps||[];
    const ground=this.spans(ctx.gaps||[],W),solid=[...ground,...(ctx.steps||[]).filter(p=>!p.locked),...all.filter(t=>t.type==="run-crumble").map(t=>({x1:t.x1,x2:t.x2,top:t.top??GROUND}))];
    const movers=all.filter(t=>t.type==="run-mover");
    for(const t of all){
      const name=nameOf(t.type),parts=reachOf(t),mid=(parts[0].x1+parts[0].x2)/2;
      const push=(level,code,text,p)=>out.push({level,code,room:ctx.key,text:text+"（x="+Math.round((p.x1+p.x2)/2)+"）。",x:(p.x1+p.x2)/2,top:p.y-60,box:{x1:p.x1,x2:p.x2,top:p.y-60,bottom:p.y+4},thing:t.id,tag:[t.id,Math.round(p.x1),p.y,code].join(",")});
      const sweep=parts.length>1&&parts[0].y===parts[1].y?[{x1:Math.min(parts[0].x1,parts[1].x1),x2:Math.max(parts[0].x2,parts[1].x2),y:parts[0].y}]:parts;
      for(const p of sweep){
        const level=y=>Math.abs(p.y-y)<40,hit=(a,b)=>p.x1<b&&p.x2>a;
        const land=(ctx.landings||[]).find(l=>level(l.y)&&hit(l.x-HERO,l.x+HERO));
        if(land)push("red","trap-landing",name+"壓在從"+land.label+"進來的落點上",p);
        const exit=(ctx.exits||[]).find(e=>level(e.y)&&(e.dir==="left"?p.x1<EXIT_NEAR:p.x2>W-EXIT_NEAR));
        if(exit)push("red","trap-exit",name+"壓在"+exit.label+"上",p);
        const hole=(ctx.holes||[]).find(h=>h.dir==="down"&&level(GROUND)&&hit(h.from,h.to));
        if(hole)push("red","trap-hole",name+"蓋住了"+hole.label,p);
        if(Number.isFinite(ctx.lamp)&&level(ctx.lampY??GROUND)&&hit(ctx.lamp-30,ctx.lamp+(/^run-(blade|lamp)$/.test(t.type)||SPIKY.test(t.type)?40+HERO:30))) /* 倒下回來站在燈的右邊 40 */
          push("red","trap-lamp",name+"壓在存檔燈上",p);
      }
      if(t.type==="run-mover"){
        const others=[...solid,...movers.filter(o=>o!==t).flatMap(o=>reachOf(o).map(p=>({x1:p.x1,x2:p.x2,top:p.y})))];
        parts.forEach((p,i)=>{
          if(!others.some(s=>Math.max(0,s.x1-p.x2,p.x1-s.x2)<=100&&Math.abs(s.top-p.y)<=TERRAIN.rise[0]))push("yellow","mover-end",name+(i?"的另一頭":"的這一頭")+"接不到石台",p);
        });
      }
      /* 寬到跳不過的地刺，縮回去的時間要夠走過去（寬 180 以內跳得過） */
      if(SPIKY.test(t.type)&&t.x2-t.x1>180&&t.x2-t.x1+30>TERRAIN.speed*((t.off??(t.type==="b-steam"?1.6:1.4))-.2))push("red","spikes-slow",name+"太寬、縮回去的時間太短，來不及走過去",parts[0]);
      if(t.type==="run-blade"&&(t.arc??20)>30)push("yellow","blade-wide",name+"擺得很開，不一定跳得過，請試玩看看",parts[0]);
      const top=t.top??GROUND;
      if(SPIKY.test(t.type)&&top<GROUND&&!(ctx.steps||[]).some(p=>Math.abs(p.top-top)<4&&p.x1<=t.x1+4&&p.x2>=t.x2-4))
        push("red","spikes-float",name+"底下的石台不夠寬，會懸在半空",parts[0]);
      else if(SPIKY.test(t.type)&&top===GROUND&&(ctx.gaps||[]).some(g=>t.x1<g.to&&t.x2>g.from))push("red","spikes-pit",name+"底下是缺口",parts[0]);
    }
    return out;
  },

  /* ---------- 搬石台、改缺口 ---------- */
  reach(rise,two){const T=TERRAIN;return T.speed*(T.up[two]+Math.sqrt(2*Math.max(0,T.peak[two]-rise)/T.fall))+T.slack},
  /* 地面上還踩得到的段落 */
  spans(gaps,width){
    const out=[];let x=0;
    for(const g of [...gaps].sort((a,b)=>a.from-b.from)){if(g.from>x)out.push({x1:x,x2:Math.min(g.from,width),top:GROUND,ground:true});x=Math.max(x,g.to)}
    if(x<width)out.push({x1:x,x2:width,top:GROUND,ground:true});
    return out;
  },
  /* 從 seeds 這些落腳處出發，跳得到哪些（two＝有沒有二段跳）。同一座移動台的各個位置（group）踩到一個等於都到得了 */
  flood(surfaces,seeds,two,max=TERRAIN.rise[two]){
    const seen=new Set(seeds),queue=[...seen];
    const visit=s=>{if(seen.has(s))return;seen.add(s);queue.push(s);if(s.group!==undefined)surfaces.filter(o=>o.group===s.group).forEach(visit)};
    seeds.forEach(s=>{if(s.group!==undefined)surfaces.filter(o=>o.group===s.group).forEach(visit)});
    while(queue.length){
      const a=queue.shift();
      for(const b of surfaces){
        if(seen.has(b))continue;
        const rise=a.top-b.top;
        if(rise<=max&&Math.max(0,b.x1-a.x2,a.x1-b.x2)<=this.reach(rise,two))visit(b);
      }
    }
    return seen;
  },
  terrain(ctx){
    const T=TERRAIN,out=[],W=ctx.width,steps=ctx.steps||[],gaps=ctx.gaps||[],G=GROUND;
    const stepBox=p=>({x1:p.x1,x2:p.x2,top:p.top,bottom:p.top+22}),gapBox=g=>({x1:g.from,x2:g.to,top:G,bottom:G+40});
    const stepItem=p=>({kind:"step",geo:{x1:p.x1,x2:p.x2,top:p.top}}),gapItem=g=>({kind:"gap",geo:{from:g.from,to:g.to}});
    const at=x=>"（x="+Math.round(x)+"）";
    const early=noDouble(ctx),dj=early?"red":"yellow",note=early?LATER:""; /* dj＝「要二段跳」這類問題的顏色 */
    const onStep=(level,code,text,p,tag="")=>out.push({level,code,room:ctx.key,text:text+at((p.x1+p.x2)/2),x:(p.x1+p.x2)/2,top:p.top,box:stepBox(p),item:stepItem(p),tag});
    const onGap=(level,code,text,g,tag="")=>out.push({level,code,room:ctx.key,text:text+at((g.from+g.to)/2),x:(g.from+g.to)/2,top:G,box:gapBox(g),item:gapItem(g),tag});
    const under=(p,x,half)=>p.x1<x+half&&p.x2>x-half;

    /* 落腳處：地面、固定石台、崩落台、移動台 */
    const fixed=steps.filter(p=>!p.locked),spans=this.spans(gaps,W),all=[...spans,...fixed,...(ctx.bridges||[])];
    const holds=(x,y)=>[...all,...(ctx.supports||[]),...steps.filter(p=>p.locked)].some(s=>!s.ground&&Math.abs(s.top-y)<4&&x>=s.x1-20&&x<=s.x2+20);
    /* 本來就是從高處進房的落點、出口也算起點 */
    const entries=[...(ctx.landings||[]),...(ctx.exits||[])].filter(e=>e.y<G-4);
    const seeds=[...spans,...all.filter(s=>entries.some(e=>Math.abs(s.top-e.y)<4&&e.x>=s.x1-20&&e.x<=s.x2+20))];
    const one=this.flood(all,seeds,0),two=this.flood(all,seeds,1),easy=this.flood(all,seeds,0,T.easy);

    /* 東西的頭上：[x, 腳下高度, 半寬, 名字] */
    const heads=[...(Number.isFinite(ctx.lamp)?[[ctx.lamp,ctx.lampY??G,20,"存檔燈"]]:[]),
      ...(ctx.chests||[]).map(c=>[c.x,c.y,30,"寶箱"]),
      ...(ctx.landings||[]).map(l=>[l.x,l.y,21,l.label+"進來的落點"]),
      ...(ctx.mobs||[]).filter(m=>WALKERS.test(m.kind)).map(m=>[m.x,m.top??G,20,MOB_NAME[m.kind]||"怪"])]; /* 有給高度的怪站在石台上 */
    steps.forEach((p,i)=>{
      if(p.x1<0||p.x2>W)onStep("red","step-outside","石台超出房間了。",p);
      if(p.x2-p.x1<T.narrow)onStep("red","step-narrow","石台太窄，站不住（至少要 "+T.narrow+"）。",p);
      if(p.top<T.ceil-(ctx.rise||0))onStep("red","step-ceiling","石台離房頂太近，人站上去會頂到畫面外。",p);
      for(const q of steps.slice(i+1))if(p.x1<q.x2&&q.x1<p.x2&&Math.abs(p.top-q.top)<T.slab)onStep("red","step-overlap","兩座石台疊在一起了。",q,JSON.stringify(stepItem(p).geo));
      if(p.locked)return;
      for(const [x,base,half,name] of heads)if(p.top<base&&base-p.top<T.head&&under(p,x,half))onStep("red","step-head","石台壓在"+name+"的頭上，站不直。",p,name+x);
      if(!two.has(p))onStep("red","step-unreachable","這座石台跳不上去（附近沒有夠近、夠高的地面或石台）。",p);
      else if(!one.has(p))p.nook?onStep("yellow","step-double","能力密室：要有二段跳或蝙蝠才上得去。",p):onStep(dj,"step-double","這座石台要有二段跳才上得去"+note+"。",p);
      else if(!easy.has(p))onStep("yellow","step-high","這座石台比一般的高，跳鍵要按滿才上得去。",p);
    });
    /* 原本站在高處的東西，腳下的石台不見了 */
    for(const f of ctx.floats||[])if(f.y<G-4&&!holds(f.x,f.y))
      out.push({level:f.soft?"yellow":"red",code:"float",room:ctx.key,text:f.label+"腳下沒有石台，會浮在半空"+at(f.x)+"。",x:f.x,top:f.y,box:{x1:f.x-24,x2:f.x+24,top:f.y-50,bottom:f.y},tag:f.label+f.x+","+f.y});
    /* 站在高處的怪（資料有給 top 的），腳下的石台搬走或刪掉就浮在半空；會飛的不算 */
    for(const m of ctx.mobs||[])if(m.top<G-4&&!FLYERS.test(m.kind)&&m.kind!=="spider"/* 倒掛的，top 是掛的高度 */&&m.kind!=="portrait"/* 掛在牆上的畫 */&&!holds(m.x,m.top)){const name=MOB_NAME[m.kind]||"怪";
      out.push({level:"red",code:"float-mob",room:ctx.key,text:name+"腳下沒有石台，會浮在半空"+at(m.x)+"。",x:m.x,top:m.top,box:{x1:m.x-24,x2:m.x+24,top:m.top-60,bottom:m.top},tag:m.kind+m.x+","+m.top})}
    for(const l of ctx.landings||[])if(l.y<G-4&&!holds(l.x,l.y))
      out.push({level:"red",code:"float-landing",room:ctx.key,text:"從"+l.label+"進來的落點腳下沒有石台了"+at(l.x)+"。",x:l.x,top:l.y,box:{x1:l.x-24,x2:l.x+24,top:l.y-74,bottom:l.y},tag:l.label+l.x+","+l.y});
    /* 往上的通路：要有一處跳得到天花板的落腳處 */
    for(const h of ctx.holes||[]){
      if(h.dir!=="up"||h.pass!=="hole")continue;
      const near=set=>[...set].some(s=>s.top-T.peak[1]<=T.seam&&Math.max(0,h.from-s.x2,s.x1-h.to)<=100),
        low=set=>[...set].some(s=>s.top-T.peak[0]<=T.seam&&Math.max(0,h.from-s.x2,s.x1-h.to)<=100);
      const where={level:"red",code:"up",room:ctx.key,x:(h.from+h.to)/2,top:60,box:{x1:h.from,x2:h.to,top:0,bottom:60},tag:h.label+h.from}; /* 同一間可能有兩個同名的通路 */
      if(!near(two))out.push({...where,text:h.label+"跳不到了：下面要有高一點的石台"+at(where.x)+"。"});
      else if(!low(one))out.push({...where,level:dj,code:"up-double",text:h.label+"要有二段跳才跳得到"+note+at(where.x)+"。"});
    }

    gaps.forEach((g,i)=>{
      const covers=(x,half)=>g.from<x+half&&g.to>x-half;
      if(g.from<0||g.to>W)onGap("red","gap-outside","缺口超出房間了。",g);
      for(const h of gaps.slice(i+1))if(g.from<h.to&&h.from<g.to)onGap("red","gap-overlap","兩段缺口疊在一起了。",h,JSON.stringify(gapItem(g).geo));
      for(const l of ctx.landings||[])if(l.y>=G-4&&covers(l.x,T.clear))onGap("red","gap-landing","缺口壓到從"+l.label+"進來的落點。",g,l.label+l.x);
      for(const e of ctx.exits||[])if(e.y>=G-4&&(e.dir==="left"?g.from<T.exit:g.to>W-T.exit))onGap("red","gap-exit","缺口壓到"+e.label+"。",g,e.label);
      if(Number.isFinite(ctx.lamp)&&ctx.lampY===undefined&&covers(ctx.lamp,24))onGap("red","gap-lamp","缺口壓到存檔燈。",g);
      for(const c of ctx.chests||[])if(c.y>=G-4&&covers(c.x,30))onGap("red","gap-chest","缺口壓到寶箱。",g,"c"+c.x);
      for(const m of ctx.mobs||[])if(WALKERS.test(m.kind)&&!(m.top<G-4)&&covers(m.x,20))onGap("red","gap-mob","缺口壓到"+(MOB_NAME[m.kind]||"怪")+"的出生點。",g,m.kind+m.x);
      for(const p of ctx.posts||[])if(covers(p.x,p.half))onGap(p.soft?"yellow":"red","gap-thing","缺口挖在"+p.label+"底下，它會浮在半空。",g,p.label+p.x);
      for(const b of ctx.beds||[])if(g.from<b.to&&b.from<g.to)onGap("red","gap-thing","缺口挖在"+b.label+"底下，它會浮在半空。",g,b.label+b.from);
      for(const h of ctx.holes||[])if(h.dir==="down"&&g.from<h.to&&h.from<g.to)onGap("red","gap-hole","缺口和"+h.label+"疊在一起了。",g,h.label);
      /* 左右兩邊的地面互相過不過得去（可以先在自己這一邊爬高再跳過去） */
      const L=spans.filter(s=>s.x2<=g.from),R=spans.filter(s=>s.x1>=g.to);
      if(!L.length||!R.length)return;
      const over=(from,to,n)=>{const got=this.flood(all,from,n);return to.some(s=>got.has(s))},cross=n=>over(L,R,n)&&over(R,L,n);
      if(!cross(1))onGap("red","gap-wide","缺口太寬，跳不過去（中間要有石台或崩落台可以踩）。",g);
      else if(!cross(0))onGap(dj,"gap-double","這段缺口要有二段跳才過得去"+note+"。",g);
    });
    return out;
  },
  /* ---------- 高處出口走不走得到 ----------
     出發點：地面，和每一個從高處進房的落點。目的地：高處的左右出口、往上的通路。
     回傳 [{from, to, one, two}]（one＝單跳走得到、two＝有二段跳走得到） */
  routes(ctx){
    const T=TERRAIN,G=GROUND,W=ctx.width,spans=this.spans(ctx.gaps||[],W),all=[...spans,...(ctx.steps||[]).filter(p=>!p.locked),...(ctx.bridges||[])];
    const under=e=>all.filter(s=>!s.ground&&Math.abs(s.top-e.y)<4&&e.x>=s.x1-20&&e.x<=s.x2+20);
    const sources=[{id:"ground",label:"地面",seeds:spans},
      ...(ctx.landings||[]).filter(l=>l.y<G-4).map(l=>({id:l.label+l.x,label:l.label+"進來的落點",seeds:under(l),x:l.x,y:l.y}))];
    const targets=[
      /* 左右高處出口：房間邊、出口那個高度，跳得過去就算（盡頭的石牆只砌到出口腳下） */
      ...(ctx.exits||[]).filter(e=>e.y<G-4).map(e=>{const x1=e.dir==="left"?0:W-20,x2=x1+20;
        return {id:e.label,label:e.label,x:e.dir==="left"?40:W-40,y:e.y,box:{x1:e.dir==="left"?0:W-80,x2:e.dir==="left"?80:W,top:e.y-74,bottom:e.y},
          hit:(s,two)=>s.top-e.y<=T.rise[two]&&Math.max(0,x1-s.x2,s.x1-x2)<=this.reach(s.top-e.y,two)}}),
      /* 往上的通路：算法跟「往上的通路」那條規則一樣 */
      ...(ctx.holes||[]).filter(h=>h.dir==="up"&&h.pass==="hole"&&!h.arriveOnly).map(h=>({id:h.label+h.from,label:h.label,x:(h.from+h.to)/2,y:60,box:{x1:h.from,x2:h.to,top:0,bottom:60},
        hit:(s,two)=>s.top-T.peak[two]<=T.seam&&Math.max(0,h.from-s.x2,s.x1-h.to)<=100}))];
    const out=[];
    for(const from of sources){
      if(!from.seeds.length)continue; /* 落點腳下沒石台了：另一條規則會說 */
      const got=[0,1].map(two=>[...this.flood(all,from.seeds,two)]);
      for(const to of targets){
        if(from.y!==undefined&&Math.abs(from.y-to.y)<4&&Math.abs(from.x-to.x)<150)continue; /* 進來的那一個出口本身 */
        out.push({from,to,one:got[0].some(s=>to.hit(s,0)),two:got[1].some(s=>to.hit(s,1))});
      }
    }
    return out;
  },
  /* 改之前走得到的高處出口，改完還要走得到（拿改之前當基準，原本就走不到的不算） */
  lost(now,before){
    const id=r=>r.from.id+"→"+r.to.id,after=new Map(this.routes(now).map(r=>[id(r),r])),out=new Map();
    const early=noDouble(now);
    for(const was of this.routes(before)){
      const is=after.get(id(was));
      if(!is||!(was.one||was.two))continue;
      let level,code,text;
      const t=is.to,head="從"+is.from.label;
      if(!is.one&&!is.two){level="red";code="exit-lost";text=head+"走不到"+t.label+"了（x="+Math.round(t.x)+"）。"}
      else if(was.one&&!is.one){level=early?"red":"yellow";code="exit-double";text=head+"到"+t.label+"變成要有二段跳"+(early?LATER:"")+"（x="+Math.round(t.x)+"）。"}
      else continue;
      const prev=out.get(t.id); /* 同一個出口只說一次，挑最嚴重的 */
      if(!prev||prev.code==="exit-double"&&code==="exit-lost")out.set(t.id,{level,code,room:now.key,text,x:t.x,top:t.y,box:t.box,tag:t.id});
    }
    return [...out.values()];
  },
  /* 鷹架的直柱不會跟著石台走：原本靠著它的石台搬走了，提醒一下 */
  posts(now,before){
    const rests=(list,x,top)=>list.some(p=>p.x1<=x&&p.x2>=x&&Math.abs(p.top-top)<TERRAIN.slab);
    return (now.frames||[]).filter(f=>(before.steps||[]).some(p=>p.top>=f.top-4&&p.x1<=f.x&&p.x2>=f.x&&!rests(now.steps||[],f.x,p.top)))
      .map(f=>({level:"yellow",code:"post",room:now.key,text:"鷹架直柱旁邊的石台搬走了，直柱會留在原地（x="+f.x+"）。",x:f.x,top:f.top,box:{x1:f.x-20,x2:f.x+20,top:f.top,bottom:GROUND},tag:"post"+f.x}));
  },
  /* 改過之後才出現的問題；改之前就是那樣的不算 */
  changed(now,before){
    const sign=i=>[i.code,i.item?JSON.stringify(i.item.geo):"",i.tag||""].join("|"),all=ctx=>[...this.terrain(ctx),...this.traps(ctx),...this.mobs(ctx),...this.loot(ctx),...this.gates(ctx),
      ...Things.placed(ctx),...Things.lamp(ctx,{flood:this.flood.bind(this),spans:this.spans.bind(this)}),...Things.squads(ctx),...Things.stranded(ctx,{flood:this.flood.bind(this),spans:this.spans.bind(this)})];
    const had=new Set(all(before).map(sign));
    let out=all(now).filter(i=>!had.has(sign(i)));
    /* 同一隻怪的同一個毛病只說一次：浮在半空用怪的規則說（比較嚴），缺口壓到怪用缺口的說法（看得出是哪個缺口） */
    const floating=new Set(out.filter(i=>i.code==="mob-float").map(i=>i.x));
    /* 缺口沒動、是怪被搬（或加）到坑上：要講「怪站在坑裡」，不是「缺口壓到出生點」 */
    const oldGap=g=>(before.gaps||[]).some(b=>b.from===g.from&&b.to===g.to),pits=new Set(out.filter(i=>i.code==="mob-pit").map(i=>i.x));
    out=out.filter(i=>!(i.code==="gap-mob"&&oldGap(i.item.geo)&&[...pits].some(x=>i.tag.endsWith(String(x)))));
    /* 缺口沒動、是東西被搬到缺口上 */
    out=out.map(i=>{
      if(i.code!=="gap-thing"||!oldGap(i.item.geo))return i;
      const x=Number(/-?[\d.]+$/.exec(i.tag)?.[0]); /* 出問題的是東西，不是缺口：框和位置都指向它 */
      return {...i,item:undefined,x,top:GROUND-60,box:{x1:x-30,x2:x+30,top:GROUND-60,bottom:GROUND},text:"下面是缺口，"+i.tag.replace(/-?[\d.]+$/,"")+"會浮在半空（x="+Math.round(x)+"）。"};
    });
    const dug=new Set(out.filter(i=>i.code==="gap-mob").map(i=>i.tag));
    out=out.filter(i=>!(i.code==="float-mob"&&floating.has(i.x))&&!(i.code==="mob-pit"&&[...dug].some(t=>t.endsWith(String(i.x)))));
    out.push(...this.posts(now,before));
    /* 往上的通路已經照「跳不到／要二段跳」說過一樣嚴重的，不再說第二次 */
    const said=new Map(out.filter(i=>i.code==="up"||i.code==="up-double").map(i=>[i.tag,i.level]));
    out.push(...Things.crossed(now,before),...Things.retry(now,before));
    return [...out,...this.lost(now,before).filter(i=>said.get(i.tag)!=="red"&&said.get(i.tag)!==i.level)];
  },
  overlap:(a,b,c,d)=>a<d&&b>c,
  /* 牆有沒有擋到腳踩在高度 y 的人 */
  covers:(wall,y)=>!wall.top||y>wall.top+12,

  /* 一間房。ctx 見 context()；walls＝這間房的編輯牆 */
  room(ctx){
    const sky=0-(ctx.rise||0); /* 往上長的房間：整面牆一直砌到這裡 */
    const out=[],add=(level,code,text,w,extra)=>out.push({level,code,room:ctx.key,text,id:w?.id,x:w?.x,top:w?.top||sky,bottom:GROUND+4,...extra});
    if(ctx.guard&&ctx.walls.length)for(const w of ctx.walls)add("red","guard","守衛房不能補牆。",w);
    for(const w of ctx.walls){
      const left=w.x-HALF,right=w.x+HALF,height=GROUND-w.top,at=b=>this.covers(w,b);
      if(left<0||right>ctx.width){add("red","outside","牆超出房間左右邊界了。",w);continue}
      if(height<MIN_HEIGHT)add("red","short","這面牆太矮了，幾乎看不出來。",w);
      else if(w.top&&height<=JUMP)add("yellow","jumpable",height>140?"這面牆很難跳，有的職業可能過不去。":"這面牆很矮，跳得過去。",w);
      for(const e of ctx.edgeSides||[]){
        if(e.top&&e.top>sky&&(w.top||sky)>=e.top)continue; /* 盡頭石牆只砌到高處出口腳下：整道在它底下的不算疊 */
        const side=e.right?"右":"左",space=Math.abs(w.x-(e.right?ctx.width:0))-HALF-EDGE_HALF;
        if(space<20)add("red","edge",side+"邊本來就有盡頭石牆，再放一道會疊成兩道。",w);
        else if(space<HERO*4)add("yellow","edge-near",side+"邊本來就有盡頭石牆，兩道牆中間只剩一條縫。",w);
      }
      for(const g of ctx.gaps||[])if(this.overlap(left,right,g.from,g.to))add("red","gap","牆壓在缺口上。",w);
      for(const h of ctx.holes||[])if(this.overlap(left,right,h.from,h.to))add("red","hole","牆擋住了"+h.label+"。",w);
      for(const e of ctx.exits||[]){
        const edge=e.dir==="left"?0:ctx.width;
        if(Math.abs(w.x-edge)-HALF<EXIT_NEAR&&at(e.y))add("red","exit","牆蓋住了"+e.label+"。",w);
      }
      for(const d of ctx.doors||[])if(Math.abs(w.x-d.x)<HALF+40&&at(d.y))add("red","door","牆蓋住了"+d.label+"。",w);
      for(const l of ctx.landings||[])if(Math.abs(w.x-l.x)<HALF+HERO&&at(l.y))add("red","landing","牆蓋住了落點：從"+l.label+"進來的人會卡在牆裡。",w);
      if(Number.isFinite(ctx.lamp)&&Math.abs(w.x-ctx.lamp)<HALF+30&&at(ctx.lampY??GROUND))add("red","lamp","牆蓋住了存檔燈。",w);
      for(const c of ctx.chests||[])if(Math.abs(w.x-c.x)<HALF+30&&at(c.y))add("red","chest","牆蓋住了寶箱。",w);
      for(const m of ctx.mobs||[])if(Math.abs(w.x-m.x)<HALF+24&&at(m.top??GROUND))add("red","mob","牆壓在"+(MOB_NAME[m.kind]||"怪")+"的出生點上（x="+m.x+"）。",w);
      for(const t of ctx.targets||[])if(!CHEST.test(t.type)&&Math.abs(w.x-t.x)<HALF+20&&at(t.y))add("yellow","thing","牆和"+thingLabel(t.type)+"疊在一起。",w);
      const before=out.length;
      this.split(ctx,w,add);
      /* 有些零件的位置這裡看不到：老實說看不到，不能當成沒問題 */
      if(ctx.hidden&&!this.passable(ctx,w)&&!out.slice(before).some(i=>i.level==="red"))
        add("yellow","unchecked","這間的機關檢查不到，請把機關解一遍，確定沒被牆隔開。",w);
    }
    ctx.walls.forEach((a,i)=>ctx.walls.slice(i+1).forEach(b=>{
      if(Math.abs(a.x-b.x)<HALF*2)add("yellow","stack","兩道牆疊在一起了。",b);
    }));
    return out;
  },
  /* 這道牆能不能繞：矮牆從地面跳得過，或附近有夠高的石台可以跳過去 */
  passable(ctx,w){
    if(!w.top)return false;
    if(GROUND-w.top<=JUMP)return true;
    return (ctx.ledges||[]).some(p=>p.top-JUMP<=w.top&&p.x1<=w.x+HALF+190&&p.x2>=w.x-HALF-190);
  },
  /* 牆把房間分成兩邊：兩邊都有人走得進來＝路被切斷；一邊進不去卻有東西＝走不到 */
  split(ctx,w,add){
    if(this.passable(ctx,w)){
      if(GROUND-w.top>JUMP)add("yellow","climb","附近有高石台，這面牆也許跳得過去，請實際走一次。",w);
      return;
    }
    const side=list=>{const L=[],R=[];for(const a of list)if(this.covers(w,a.y))(a.x<w.x?L:R).push(a);return [L,R]};
    const [inL,inR]=side([...(ctx.exits||[]),...(ctx.doors||[]),...(ctx.landings||[])]);
    if(inL.length&&inR.length){add("red","split","這面牆把路切成兩半：左邊有"+(inL[0].entry||inL[0].label)+"，右邊有"+(inR[0].entry||inR[0].label)+"。",w);return}
    const targets=[...(ctx.targets||[]).map(t=>({...t,label:thingLabel(t.type)})),
      ...(ctx.mobs||[]).map(m=>({x:m.x,y:m.top??GROUND,label:MOB_NAME[m.kind]||"怪"})),
      ...(Number.isFinite(ctx.lamp)?[{x:ctx.lamp,y:ctx.lampY??GROUND,label:"存檔燈"}]:[])];
    const [tL,tR]=side(targets);
    const [dead,far]=inL.length?[tR,"右"]:inR.length?[tL,"左"]:[[],""];
    if(dead.length)add("red","unreachable","牆"+far+"邊的"+dead[0].label+"走不到了（x="+dead[0].x+"）。",w);
  },

  /* 整份資料的格式、房號，以及套用時跳過的項目 */
  data(data,{validate,report=[],known}={}){
    const out=[];
    for(const why of validate?validate(data):[])out.push({level:"red",code:"format",text:"有一段修改讀不懂："+why+"。"});
    if(known)for(const key of Object.keys(data))if(!known(key))out.push({level:"red",code:"room",room:key,text:"找不到房號 "+key+"。"});
    for(const r of report)if(r.reason)out.push({level:"yellow",code:r.kind,room:r.room,...(r.kind==="skipped"&&{index:r.index}),
      text:r.kind==="skipped"?"有一項沒套上，要再看一次："+r.reason+"。":r.reason+"。"});
    return out;
  },
  /* Castle.check() 的結果：提到這間的算這間的，其他的當全城問題 */
  castle(errors){
    return (errors||[]).map(text=>{
      const m=/\/([a-z0-9-]+)/.exec(text);
      return {level:"red",code:"castle",room:m?.[1],text:"地圖檢查："+text};
    });
  },

  /* ---------- 瀏覽器：沒有入口代號時站的位置（新遊戲、每一區的第一間） ----------
     電腦和手機站的地方不一樣；直接問遊戲，不另外抄一份算式 */
  spawns(key){
    if(Castle.zone(Castle.zoneOf(key))?.start!==key)return [];
    const real=root.isDesktop,out=new Set();
    try{for(const desktop of [true,false]){root.isDesktop=()=>desktop;out.add(Math.round(Zones.data(key,"").startX))}}
    finally{root.isDesktop=real}
    return [...out];
  },

  /* ---------- 瀏覽器：從遊戲資料整理出一間房的 ctx ---------- */
  context(key,terrain){
    const d={...ZONES.rooms[key],...terrain},width=d.width||1170,ops=Castle.openings(key),name=to=>ZONES.rooms[to]?.name||to;
    const things=d.things||[],num=Number.isFinite;
    const sideLabel=op=>"往"+(op.dir==="left"?"左":"右")+"的出口（到「"+name(op.to)+"」）";
    const exits=[],holes=[],landings=[];
    for(const op of ops){
      if(Array.isArray(op.land))landings.push({x:op.land[0],y:op.land[1],label:"「"+name(op.to)+"」",entry:"從「"+name(op.to)+"」進來的落點"});
      if(Passage.isPass(op)){
        if(num(op.x)){const [from,to]=Passage.range(op);holes.push({from,to,dir:op.dir,pass:op.pass,arriveOnly:!!op.arriveOnly,label:(op.dir==="up"?"上面":op.dir==="down"?"下面":"")+"往「"+name(op.to)+"」的通路"})}
      }else if((op.dir==="left"||op.dir==="right")&&op.kind!=="door"&&op.to)
        exits.push({dir:op.dir,x:op.dir==="left"?0:width,y:Passage.y(op),label:sideLabel(op)});
    }
    const list=a=>(a||[]).flatMap((m,i)=>m[3]?.off?[]:[{x:m[0],kind:m[1],i,elite:!!m[2],...(m[3]?.top!==undefined&&{top:m[3].top})}]);
    const course=things.filter(t=>t.type==="run-course").flatMap(t=>(t.waves||[]).flatMap(w=>w.off?[]:list(w.mobs)));
    const pos=t=>{const x=num(t.x)?t.x:t.x1;return num(x)&&x>=0&&x<=width?x:null}; /* 房外的 x＝拿來藏東西的，不算 */
    /* 搬石台、改缺口要看的東西 */
    const posts=[],beds=[],floats=[],bridges=[],spec=t=>typeof MapEdits!=="undefined"?MapEdits.look(t):null,
      called=t=>spec(t)?.name||(typeof MapLocked!=="undefined"&&MapLocked.NAME[t.type])||nameOf(t.type);
    things.forEach((t,i)=>{
      if(t.type==="run-mover"){
        const top=t.top??GROUND,dx=t.to?.x||0,dy=(t.to?.top??top)-top;
        for(let p=0;p<=1;p+=.25)bridges.push({x1:t.x1+dx*p,x2:t.x2+dx*p,top:top+dy*p,group:i});
        if(!dy)bridges.push({x1:Math.min(t.x1,t.x1+dx),x2:Math.max(t.x2,t.x2+dx),top,group:i});
      }
      if(t.type==="run-crumble")bridges.push({x1:t.x1,x2:t.x2,top:t.top??GROUND});
      for(const [x1,x2,top] of STANDS[t.type]?.(t,things)||[])bridges.push({x1,x2,top,...(t.type==="field-ladder"&&{group:i})});
      if(spec(t)?.hang||t.name==="banner"){} /* 掛著的不用踩石台 */
      else if(num(t.base)&&t.base<GROUND&&num(pos(t)))floats.push({x:pos(t),y:t.base,label:called(t),soft:isSoft(t)});
      else if(num(t.floor)&&t.floor<GROUND&&num(pos(t)))floats.push({x:pos(t),y:t.floor,label:called(t),soft:true}); /* 擺錘、吊燈掛在上面，floor 只是它打到的地方 */
      else if(t.type==="candle"&&num(t.y)&&t.y<GROUND)floats.push({x:t.x,y:t.y,label:"蠟燭",soft:true});
      else if(NOT_PLACED.test(t.type)||CHEST.test(t.type)||t.type==="edit-wall"||num(t.y)&&t.y<GROUND){}
      else if(num(t.y2)&&t.y2<GROUND){} /* 架在高處的遮板 */
      else if(num(t.x1)&&num(t.x2)){if(!num(t.top)||t.top>=GROUND)beds.push({from:t.x1,to:t.x2,label:called(t)})}
      else if(num(pos(t)))posts.push({x:pos(t),half:t.type==="run-wall"?36:24,label:called(t),soft:isSoft(t)});
    });
    const stand=d.abilityPickup; /* 獸印石座不在 things 裡 */
    if(num(stand?.x)){if((stand.base??GROUND)<GROUND)floats.push({x:stand.x,y:stand.base,label:"獸印石座"});else posts.push({x:stand.x,half:36,label:"獸印石座"})}
    for(const x of this.spawns(key))landings.push({x,y:GROUND,label:"「遊戲開始」",entry:"遊戲開始時站的位置"});
    const zone=Castle.zoneOf(key);
    const lamp=typeof SAVE_LAMPS!=="undefined"&&num(SAVE_LAMPS[key])?d.savelamp||{x:SAVE_LAMPS[key],y:SAVE_LAMP_BASE[key]??d.lampBase??GROUND}:null; /* d 可能是預覽用的房間 */
    const squad=(set,a)=>list(a).map(m=>({...m,set,label:MOB_NAME[m.kind]||"怪"}));
    return {
      key,width,zone,guard:!!d.arena,
      homes:new Set(Object.keys(Castle.zone(zone)?.rooms||{}).flatMap(r=>ZONES.rooms[r]?MapEdits.original(ZONES.rooms[r]).foes:[])), /* 這一區本來就有的怪 */
      art:typeof FOE_ART!=="undefined"?kind=>!!FOE_ART[kind]?.s:undefined,
      loot:things.filter(t=>t.type==="edit-chest"||t.type==="edit-item").map(t=>({type:t.type,id:t.id,x:t.x,y:t.base??GROUND})),
      presses:things.filter(t=>(CHEST.test(t.type)||/tablet|note|lever/.test(t.type))&&num(pos(t))).map(t=>({id:t.id,x:pos(t),y:t.base??GROUND})),
      gates:things.filter(t=>t.type==="edit-gate").map(t=>({id:t.id,x:t.x})),
      triggers:things.filter(t=>t.type==="edit-lever"||t.type==="edit-plate").map(t=>({id:t.id,type:t.type,x:t.x,y:t.base??GROUND,gate:t.gate})),
      waves:things.find(t=>t.type==="run-course")?.waves?.map(w=>({zone:w.zone,y:w.y,off:w.off,mobs:list(w.mobs)})),
      traps:things.filter(t=>TRAP.test(t.type)),
      walls:things.filter(t=>t.type==="edit-wall").map(t=>({id:t.id,x:t.x,top:t.top||0})),
      gaps:(d.gaps||[]).map(g=>({from:g.from,to:g.to})),
      ledges:[...(d.steps||[]),...(d.platforms||[])].filter(p=>p.when===undefined).map(p=>({x1:p.x1,x2:p.x2,top:p.top})),
      steps:[...(d.steps||[]),...(d.platforms||[])].map(p=>({x1:p.x1,x2:p.x2,top:p.top,locked:p.when!==undefined,nook:!!p.nook})),
      posts,beds,floats,bridges,supports:d.supports||[], /* supports＝謎題盤面自己畫的固定石台 */
      frames:things.filter(t=>t.type==="field-frame").flatMap(t=>(t.posts||[]).map(x=>({x,top:t.top??0}))),
      exits,holes,landings,
      doors:things.filter(t=>t.type==="door"&&t.to&&num(t.x)).map(t=>({x:t.x,y:t.base??GROUND,label:"往「"+name(t.to)+"」的門"})),
      lamp:lamp?lamp.x:null,
      lampY:lamp&&lamp.y!==GROUND?lamp.y:undefined,lampHidden:!!d.solve&&!d.noReset, /* 高層的燈 */
      chests:things.filter(t=>CHEST.test(t.type)&&num(pos(t))).map(t=>({x:pos(t),y:t.base??GROUND})),
      /* 搬得動的東西、固定的怪、擋路的牆（check-things.js 用） */
      placed:typeof MapLocked==="undefined"?[]:things.filter(t=>t.id&&spec(t)&&!TRAP.test(t.type)&&!/^(candle|run-decor|edit-)/.test(t.type)&&num(t.x??t.x1)).map(t=>{
        const s=spec(t),a=MapEdits.anchor(t);return {id:t.id,...a,...(num(t.x2)&&{x1:t.x1,x2:t.x2}),reach:[a.x,...(s.along||[]).map(k=>t[k]).filter(num)],label:s.name||nameOf(t.type),hang:!!s.hang,need:!!s.need,press:CHEST.test(t.type)||!!s.need||/npc|keeper|mason|foreman|ferryman|tablet|note/.test(t.type)}}),
      squads:[...squad("mobs",d.mobs),...squad("after",d.afterMobs?.mobs),...squad("ambush",d.ambush?.mobs),...squad("ambush2",d.ambush?.wave2),...squad("wave2",d.wave2),
        ...things.flatMap(t=>t.type==="run-course"?[]:squad("thing:"+t.id,t.mobs))],
      barriers:typeof MapLocked==="undefined"?[]:things.filter(t=>MapLocked.BARRIER.test(t.type)).map(t=>({x:t.x??(t.from+t.to)/2,label:t.type==="bridge"?"斷橋":MapLocked.NAME[t.type]||nameOf(t.type)})).filter(w=>num(w.x)),
      puzzle:!!d.solve||things.some(t=>HIDDEN.test(t.type)),
      rise:d.rise||0, /* 探索場地往上長的高度 */
      mobs:[...list(d.mobs),...list(d.ambush?.mobs),...list(d.wave2),...list(d.ambush?.wave2),...list(d.afterMobs?.mobs),...course,
        ...things.flatMap(t=>t.type==="run-course"?[]:list(t.mobs))],
      /* 跑圖房的機關可能架在高處：看它自己的高度 */
      targets:things.filter(t=>!DECOR.test(t.type)&&num(pos(t))).map(t=>({type:t.type,x:pos(t),y:(/^run-(crumble|mover|spikes|blade|lamp)$/.test(t.type)?t.top??t.floor:undefined)??t.base??GROUND})),
      hidden:!!d.solve||things.some(t=>HIDDEN.test(t.type)),
      edgeSides:typeof EdgeWall!=="undefined"?EdgeWall.sides(key):[]
    };
  }
};

if(typeof module!=="undefined"&&module.exports)module.exports={MapCheck};
root.MapCheck=MapCheck;
})(typeof window!=="undefined"?window:globalThis);
