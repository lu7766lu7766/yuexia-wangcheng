/* 出入口淨空（使用者 2027-01-01：「每個地圖出入口不要有怪」）：管「生怪時站哪裡」和「剛進房的怪先不動手」；
   不管怪種與數量（encounters.js、run-packs.js）、怪怎麼打（各怪自己的檔）。房裡生的怪都經過 ZoneRoom.spawnRoomMobs 或
   spawnAfterMobs 呼叫這裡，新房間、新出入口不用另外寫。伏擊（機關叫出來的）、守衛戰、Boss 走別的路，不受影響。
   規則（測試 tests/entry-calm-v98.cjs）：同一層（高度差 level 內）的怪，離走進來的落點 near 以上（太窄放不下時挑最遠的平地，
   仍要 min 以上，再不行才少一隻），固定站位離任何出入口 home 以上（出入口太密時，以走進來的這一邊為先）。
   跑圖波次：只管這次走進來的口就在觸發區旁的（一進來就叫出牠們），只要求離那個口夠遠；房間中段的波次照原樣。 */
"use strict";
const ENTRY_CALM={near:420,min:300,home:260,level:200,ms:1500,
  edge:84,      /* 走左右邊緣進房站的位置（castle.js edgeSafeLanding） */
  gap:140,      /* 怪跟怪盡量隔這麼開（原本的站位大約隔 150；擠在一起會被一鎚掃光） */
  spread:70,    /* 再擠也不要疊在一起（比這個近就像一隻打三下） */
  npc:380,      /* 不往 NPC 身邊挪 */
  trigger:150,  /* 波次觸發區離出入口這麼近＝一進來就會叫出牠們 */
  hover:118,    /* 會飛的怪停在離地這麼高（game-scene-spawn.js），高台上的入口也搆得到 */
  step:10,wall:40,
  shift:600,    /* 整組平移最多挪這麼遠 */
  squeeze:[1,.9,.8,.7,.65]}; /* 整組搬不進去時，間距可以收到原本的幾成 */

const EntryCalm={
  /* ---------- 出入口的落點：只看資料表 ---------- */
  /* 往下掉進來的人，落在 x 正下方第一個台面 */
  floorUnder(room,x,from){
    let top=GROUND_Y;
    for(const p of [...(room.platforms||[]),...(room.steps||[]).filter(p=>p.when===undefined)])if(x>=p.x1&&x<=p.x2&&p.top>from&&p.top<top)top=p.top;
    return top;
  },
  /* 全部出入口：{id,x,y}。一個開口可能有兩個點（缺口正下方、帶開後站定的地方） */
  points(key){
    const room=ZONES.rooms[key]||{},w=room.width||1170,out=[],add=(id,x,y=GROUND_Y)=>out.push({id,x,y});
    const ops=typeof Castle!=="undefined"?Castle.openings(key):[];
    for(const op of ops){
      if(Passage.isPass(op)){
        const y=Passage.y(op);
        if(op.land)add(op.id,...op.land);
        if(!Number.isFinite(op.x))continue;
        if(Passage.isBoat(op)||op.pass==="ride")add(op.id,op.x,y);
        else if(op.pass==="flight")add(op.id,op.x,Passage.seam(op));
        else if(op.dir==="up")add(op.id,op.x,this.floorUnder(room,op.x,y)); /* 從天花板掉下來 */
        else add(op.id,op.x,y);
      }else{
        const door=(room.things||[]).find(t=>t.id===op.id&&Number.isFinite(t.x)); /* 按上走進去的門：人站在門那裡 */
        const x=Number.isFinite(op.x)?op.x:door?door.x:op.dir==="left"?ENTRY_CALM.edge:op.dir==="right"?w-ENTRY_CALM.edge:w/2;
        add(op.id,x,Number.isFinite(op.y)?op.y:door?.base??GROUND_Y);
      }
    }
    if(typeof Castle!=="undefined"){
      /* 對面寫明走過來站哪（toX／toY） */
      for(const z of Object.values(Castle.zones))for(const list of Object.values(z.openings))for(const op of list)
        if(op.to===key&&Number.isFinite(op.toX))add(op.at,op.toX,op.toY??GROUND_Y);
      for(const t of room.things||[])if(t.type==="door"&&Number.isFinite(t.x)&&!Castle.isEdgeReplacedDoor(key,t.id))add(t.id,t.x,t.base??GROUND_Y);
    }
    if(typeof SAVE_LAMPS!=="undefined"&&SAVE_LAMPS[key]!==undefined)add("lamp",SAVE_LAMPS[key]+SAVE_LAMP.stand,saveLampBase(key));
    /* 沒帶入口代號的讀檔、傳送、備援（Zones.data）：沒門的房站左邊 */
    if(!room.entry&&typeof Castle!=="undefined"&&key===Castle.zone(Castle.zoneOf(key))?.start&&!(room.things||[]).some(t=>t.type==="door"))add("start",room.width?120:585);
    return out;
  },
  /* ---------- 怪站在哪一層 ---------- */
  level(room,m){
    const [x,kind,,opt]=m;
    if(this.flies(kind))return (Number.isFinite(opt?.top)?opt.top:GROUND_Y)-ENTRY_CALM.hover;
    if(!Number.isFinite(opt?.top))return GROUND_Y;
    return kind==="spider"?this.floorUnder(room,x,opt.top):opt.top; /* 蜘蛛的 top 是倒掛的高度，會落到下面那一層 */
  },
  flies(kind){return typeof MORE_FOES!=="undefined"&&MORE_FOES[kind]?!!MORE_FOES[kind].fly:typeof STONE_FOES!=="undefined"&&STONE_FOES[kind]?!!STONE_FOES[kind].fly:kind!=="skeleton"},
  /* ---------- 距離 ---------- */
  /* 這隻怪離出入口多遠（只算同一層）：near＝離這次走進來的那幾個點，other＝離任何一個出入口 */
  reach(points,focus,x,level){
    const least=list=>list.reduce((d,p)=>Math.abs(p.y-level)<=ENTRY_CALM.level?Math.min(d,Math.abs(x-p.x)):d,Infinity);
    return {near:least(focus),other:least(points)};
  },
  /* 這次要當「走進來」的點：實際落點＋同一個開口的其他點；波次只認在自己觸發區旁的（一進來就會叫出牠們） */
  focus(points,{entry,at,wave}={}){
    const out=points.filter(p=>p.id===at);
    if(entry)out.push({id:at,x:entry[0],y:entry[1]});
    if(!wave)return out;
    const [a,b]=wave.zone,[lo,hi]=wave.y||[-Infinity,Infinity],m=ENTRY_CALM.trigger;
    return out.filter(p=>p.x>=a-m&&p.x<=b+m&&p.y>=lo-m&&p.y<=hi+m);
  },
  /* ---------- 可以挪去哪 ---------- */
  /* 踩不到的段落：致命深坑、往下的缺口、停船的水面 */
  pits(key){
    const room=ZONES.rooms[key]||{},ops=typeof Castle!=="undefined"?Castle.openings(key):[];
    const boats=ops.filter(op=>Passage.isBoat(op)).map(op=>{const [from,to]=Passage.range(op);return {from,to}});
    return [...(room.gaps||[]),...Passage.floorCuts(key,ops),...boats];
  },
  /* 不能跨過去的線：現在擋著的實牆、能力石樑的兩端 */
  fences(room,walls=[]){
    const route=room.abilityRoute;
    const block=route&&(route.block??(route.kind==="crawl"||route.kind==="mist"));
    return [...walls.map(w=>({x:w.x,half:w.half||0})),...(block?[{x:route.fromX,half:0},{x:route.toX,half:0}]:[])];
  },
  /* m 能不能站到 x：平地上、跟原站位在牆的同一側、站台上的怪留在原本那座台；會飛的可以停在坑上。
     波次的怪另外不挪進觸發區旁（叫出來的那一刻太靠近主角，run-parts.js 會直接不生） */
  stands(room,pits,fences,m,x,wave){
    const [from,kind,,opt]=m,width=room.width||1170,top=opt?.top;
    if(x<48||x>width-48)return false;
    if(fences.some(f=>Math.abs(x-f.x)<f.half+ENTRY_CALM.wall||(from-f.x)*(x-f.x)<0))return false;
    if(wave){const [a,b]=wave.zone,away=v=>v<a-200||v>b+200;if(away(from)&&!away(x))return false}
    if(this.flies(kind))return true;
    if(Number.isFinite(top)){
      const p=[...(room.platforms||[]),...(room.steps||[]),...(room.supports||[])].find(p=>p.top===top&&from>=p.x1&&from<=p.x2);
      return p?x>=p.x1+30&&x<=p.x2-30:Math.abs(x-from)<1;
    }
    const inPit=v=>pits.find(g=>v>g.from&&v<g.to),was=inPit(from);
    if(was)return inPit(x)===was; /* 泡在坑裡的魚人只在原本那個坑 */
    return !pits.some(g=>x>g.from-48&&x<g.to+48);
  },
  npcOk:(npcs,x,from)=>!npcs.some(n=>Math.abs(x-n)<Math.min(ENTRY_CALM.npc,Math.abs(from-n))),
  /* 整組搬：以中心收窄 k 倍再平移，挑收得最少、挪得最近的那一個；全部合格才算 */
  shift(list,ok){
    const xs=list.map(e=>e.m[0]),mid=(Math.min(...xs)+Math.max(...xs))/2;
    for(const k of ENTRY_CALM.squeeze)for(let d=0;d<=ENTRY_CALM.shift;d+=ENTRY_CALM.step)for(const by of d?[-d,d]:[0]){
      const to=xs.map(x=>Math.round(mid+(x-mid)*k+by));
      if(list.every((e,i)=>ok(e,to[i])))return list.map((e,i)=>({...e,m:Object.assign([...e.m],{0:to[i]})}));
    }
    return null;
  },
  /* ---------- 排位置（不碰畫面，測試直接呼叫） ----------
     list＝[{m:[x,怪種,菁英,附加],idx}]。回傳同樣格式：夠遠的不動，太近的挪走，實在放不下的拿掉（菁英先排）。
     挑位置的順序：不疊在同伴身上 → 離走進來的點越遠越好（到 near 就夠）→ 離任何口 home → 離別的口遠 → 離原站位近。
     ctx：entry 實際落點 [x,y]、at 入口代號、wave {zone,y}、walls 擋著的實牆、npcs NPC 的 x */
  plan(key,list,ctx={}){
    const room=ZONES.rooms[key];if(!room)return list;
    const points=this.points(key),focus=this.focus(points,ctx),pits=this.pits(key),fences=this.fences(room,ctx.walls);
    if(ctx.wave&&!focus.length)return list; /* 房間中段的波次不受影響 */
    const npcs=ctx.npcs||[],taken=[],out=new Array(list.length),moving=[],width=room.width||1170;
    list.forEach((e,i)=>{
      const got=this.reach(points,focus,e.m[0],this.level(room,e.m));
      /* 波次不是固定站位（進房時還沒有牠們），只看離走進來的點夠不夠遠 */
      if(got.near>=ENTRY_CALM.near&&(ctx.wave||got.other>=ENTRY_CALM.home)){out[i]=e;taken.push(e.m[0])}else moving.push(i);
    });
    if(!moving.length)return list;
    /* 整組一起搬：隊形照舊，打起來跟原本差不多（只挪一隻常會疊到同伴身上）。搬不出全部合格的位置才一隻一隻挑 */
    const fits=home=>(e,x)=>{
      if(!this.stands(room,pits,fences,e.m,x,ctx.wave)||!this.npcOk(npcs,x,e.m[0]))return false;
      const got=this.reach(points,focus,x,this.level(room,e.m));
      return got.near>=ENTRY_CALM.near&&got.other>=home;
    };
    const shifted=this.shift(list,fits(ctx.wave?0:ENTRY_CALM.home));
    if(shifted)return shifted;
    moving.sort((a,b)=>!!list[b].m[2]-!!list[a].m[2]);
    for(const i of moving){
      const e=list[i],[from]=e.m,level=this.level(room,e.m),cands=[];
      const add=x=>{
        if(x!==from&&(!this.stands(room,pits,fences,e.m,x,ctx.wave)||!this.npcOk(npcs,x,from)))return;
        const got=this.reach(points,focus,x,level);
        if(got.near<ENTRY_CALM.min)return;
        cands.push({x,clear:ctx.wave||got.other>=ENTRY_CALM.home?1:0,far:Math.min(got.near,ENTRY_CALM.near),other:ctx.wave?0:Math.min(got.other,ENTRY_CALM.home),
          apart:Math.min(ENTRY_CALM.gap,...taken.map(t=>Math.abs(t-x))),
          cross:pits.some(g=>(from-(g.from+g.to)/2)*(x-(g.from+g.to)/2)<0)?1:0});
      };
      add(from);
      for(let x=50;x<=width-50;x+=ENTRY_CALM.step)add(x);
      /* near、gap 是除數的整數倍：夠遠、夠開的全排在同一級，差一點的不算數 */
      const spread=c=>c.apart>=ENTRY_CALM.spread?1:0,reachOut=c=>Math.floor(c.far/30),roomy=c=>Math.floor(c.apart/35),off=c=>Math.round(c.other/40);
      cands.sort((a,b)=>spread(b)-spread(a)||reachOut(b)-reachOut(a)||b.clear-a.clear||roomy(b)-roomy(a)||off(b)-off(a)||a.cross-b.cross||Math.abs(a.x-from)-Math.abs(b.x-from));
      const best=cands[0];
      if(!best)continue;
      taken.push(best.x);out[i]=best.x===from?e:{...e,m:Object.assign([...e.m],{0:best.x})};
    }
    const got=out.filter(Boolean);
    /* 反正有怪守不住離出口 home（出入口太密）：保住隊形比較好打得像原設計，不要擠成一團。貼著出口的隻數不可以變多 */
    const crowded=l=>ctx.wave?0:l.filter(e=>this.reach(points,focus,e.m[0],this.level(room,e.m)).other<ENTRY_CALM.home).length;
    const kept=list.length>1&&crowded(got)&&this.shift(list,fits(0)); /* 只有一隻就沒有隊形，照上面挑離出口最遠的 */
    return kept&&crowded(kept)<=crowded(got)?kept:got;
  },
  /* ---------- 接到房間上 ---------- */
  ctx(room,extra={}){
    return {entry:room.entry,at:room.s.cfg.at||"",walls:(room.walls||[]).filter(w=>w.solid&&w.on()),
      npcs:(room.things||[]).filter(t=>/npc|keeper|mason/.test(t.type)).map(t=>t.x),...extra};
  },
  /* spawnRoomMobs 用；wave＝跑圖波次 */
  place(room,entries,wave){
    return this.plan(room.key,entries,this.ctx(room,wave?{wave}:{}));
  },
  /* spawnAfterMobs 用：它自己挑位置，這裡只回答「x 能不能用」。min＝離走進來的落點至少多遠 */
  filter(room){
    const points=this.points(room.key),focus=this.focus(points,this.ctx(room));
    return (x,m,min=ENTRY_CALM.near,home=ENTRY_CALM.home)=>{const got=this.reach(points,focus,x,this.level(room.data,[x,...m.slice(1)]));return got.other>=home&&got.near>=min};
  },
  /* ---------- 剛進房的保護 ---------- */
  /* 房間蓋好後 ms 內生出來的怪：站著待機，不追、不起手、不射擊（各怪本來就看 lockUntil）。被打到就解除 */
  hold(room,mobs){
    const until=room.calmUntil,s=room.s;
    if(!until||s.time.now>=until)return;
    for(const m of mobs){
      m.setData({lockUntil:until,calmUntil:until});m.setVelocityX(0);
      const idle=m.getData("pre")+"-idle";if(s.anims.exists(idle))m.play(idle);
    }
  },
  release(m){
    if(!m.getData("calmUntil"))return;
    m.setData({calmUntil:0,lockUntil:0});
  }
};
