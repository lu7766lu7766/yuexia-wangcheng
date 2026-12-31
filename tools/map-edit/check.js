/* 地圖編輯器的靜態檢查：只看房間資料，不開遊戲。瀏覽器（panel.js）和 node（測試）共用。
   紅色＝不能上線，黃色＝只提醒。每一條都附白話文字和畫面上的位置（x、牆頂 top、底 bottom）。
   目前只檢查「補牆」這種修改；搬石台、改缺口、加怪的規則等那幾樣做出來時再加。 */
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
const thingLabel=type=>CHEST.test(type)?"寶箱":/keeper|mason|npc|ferryman|foreman/.test(type)?"角色":/lever|winch/.test(type)?"拉桿":/key/.test(type)?"鑰匙":
  /tablet|note|ruin|title$/.test(type)?"石板":/stone|title-block/.test(type)?"石塊":/bell/.test(type)?"鐘":/hourglass/.test(type)?"沙漏":/mirror/.test(type)?"鏡子":/valve|sluice/.test(type)?"水閥":
  /lamp|light/.test(type)?"燈":/lift/.test(type)?"升降台":/door|gate/.test(type)?"門":"機關";

const MapCheck={
  HALF,HERO,JUMP,GROUND,DECOR,
  overlap:(a,b,c,d)=>a<d&&b>c,
  /* 牆有沒有擋到腳踩在高度 y 的人 */
  covers:(wall,y)=>!wall.top||y>wall.top+12,

  /* 一間房。ctx 見 context()；walls＝這間房的編輯牆 */
  room(ctx){
    const out=[],add=(level,code,text,w,extra)=>out.push({level,code,room:ctx.key,text,id:w?.id,x:w?.x,top:w?.top||0,bottom:GROUND+4,...extra});
    if(ctx.guard&&ctx.walls.length)for(const w of ctx.walls)add("red","guard","守衛房不能補牆。",w);
    for(const w of ctx.walls){
      const left=w.x-HALF,right=w.x+HALF,height=GROUND-w.top,at=b=>this.covers(w,b);
      if(left<0||right>ctx.width){add("red","outside","牆超出房間左右邊界了。",w);continue}
      if(height<MIN_HEIGHT)add("red","short","這面牆太矮了，幾乎看不出來。",w);
      else if(w.top&&height<=JUMP)add("yellow","jumpable",height>140?"這面牆很難跳，有的職業可能過不去。":"這面牆很矮，跳得過去。",w);
      for(const e of ctx.edgeSides||[]){
        if(e.top&&w.top>=e.top)continue;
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
      if(Number.isFinite(ctx.lamp)&&Math.abs(w.x-ctx.lamp)<HALF+30&&at(GROUND))add("red","lamp","牆蓋住了存檔燈。",w);
      for(const c of ctx.chests||[])if(Math.abs(w.x-c.x)<HALF+30&&at(c.y))add("red","chest","牆蓋住了寶箱。",w);
      for(const m of ctx.mobs||[])if(Math.abs(w.x-m.x)<HALF+24&&at(GROUND))add("red","mob","牆壓在"+(MOB_NAME[m.kind]||"怪")+"的出生點上（x="+m.x+"）。",w);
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
      ...(ctx.mobs||[]).map(m=>({x:m.x,y:GROUND,label:MOB_NAME[m.kind]||"怪"})),
      ...(Number.isFinite(ctx.lamp)?[{x:ctx.lamp,y:GROUND,label:"存檔燈"}]:[])];
    const [tL,tR]=side(targets);
    const [dead,far]=inL.length?[tR,"右"]:inR.length?[tL,"左"]:[[],""];
    if(dead.length)add("red","unreachable","牆"+far+"邊的"+dead[0].label+"走不到了（x="+dead[0].x+"）。",w);
  },

  /* 整份資料的格式、房號，以及套用時跳過的項目 */
  data(data,{validate,report=[],known}={}){
    const out=[];
    for(const why of validate?validate(data):[])out.push({level:"red",code:"format",text:"資料格式不對："+why});
    if(known)for(const key of Object.keys(data))if(!known(key))out.push({level:"red",code:"room",room:key,text:"找不到房號 "+key+"。"});
    for(const r of report)if(r.reason)out.push({level:"yellow",code:r.kind,room:r.room,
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
  context(key){
    const d=ZONES.rooms[key],width=d.width||1170,ops=Castle.openings(key),name=to=>ZONES.rooms[to]?.name||to;
    const things=d.things||[],num=Number.isFinite;
    const sideLabel=op=>"往"+(op.dir==="left"?"左":"右")+"的出口（到「"+name(op.to)+"」）";
    const exits=[],holes=[],landings=[];
    for(const op of ops){
      if(Array.isArray(op.land))landings.push({x:op.land[0],y:op.land[1],label:"「"+name(op.to)+"」",entry:"從「"+name(op.to)+"」進來的落點"});
      if(Passage.isPass(op)){
        if(num(op.x)){const [from,to]=Passage.range(op);holes.push({from,to,label:(op.dir==="up"?"上面":op.dir==="down"?"下面":"")+"往「"+name(op.to)+"」的通路"})}
      }else if((op.dir==="left"||op.dir==="right")&&op.kind!=="door"&&op.to)
        exits.push({dir:op.dir,x:op.dir==="left"?0:width,y:Passage.y(op),label:sideLabel(op)});
    }
    const list=a=>(a||[]).map(m=>({x:m[0],kind:m[1]}));
    const course=things.filter(t=>t.type==="run-course").flatMap(t=>(t.waves||[]).flatMap(w=>list(w.mobs)));
    const pos=t=>{const x=num(t.x)?t.x:t.x1;return num(x)&&x>=0&&x<=width?x:null}; /* 房外的 x＝拿來藏東西的，不算 */
    for(const x of this.spawns(key))landings.push({x,y:GROUND,label:"「遊戲開始」",entry:"遊戲開始時站的位置"});
    return {
      key,width,guard:!!d.arena,
      walls:things.filter(t=>t.type==="edit-wall").map(t=>({id:t.id,x:t.x,top:t.top||0})),
      gaps:(d.gaps||[]).map(g=>({from:g.from,to:g.to})),
      ledges:[...(d.steps||[]),...(d.platforms||[])].filter(p=>p.when===undefined).map(p=>({x1:p.x1,x2:p.x2,top:p.top})),
      exits,holes,landings,
      doors:things.filter(t=>t.type==="door"&&t.to&&num(t.x)).map(t=>({x:t.x,y:t.base??GROUND,label:"往「"+name(t.to)+"」的門"})),
      lamp:typeof SAVE_LAMPS!=="undefined"&&num(SAVE_LAMPS[key])?SAVE_LAMPS[key]:null,
      chests:things.filter(t=>CHEST.test(t.type)&&num(pos(t))).map(t=>({x:pos(t),y:t.base??GROUND})),
      mobs:[...list(d.mobs),...list(d.ambush?.mobs),...list(d.wave2),...list(d.ambush?.wave2),...list(d.afterMobs?.mobs),...course,
        ...things.flatMap(t=>t.type==="run-course"?[]:list(t.mobs))],
      targets:things.filter(t=>!DECOR.test(t.type)&&num(pos(t))).map(t=>({type:t.type,x:pos(t),y:t.base??GROUND})),
      hidden:!!d.solve||things.some(t=>HIDDEN.test(t.type)),
      edgeSides:typeof EdgeWall!=="undefined"?EdgeWall.sides(key):[]
    };
  }
};

if(typeof module!=="undefined"&&module.exports)module.exports={MapCheck};
root.MapCheck=MapCheck;
})(typeof window!=="undefined"?window:globalThis);
