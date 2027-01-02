/* 管可編輯物件的座標、修改紀錄與放置檢查，不接滑鼠或畫面。 */
"use strict";
window.MapObjects=(()=>{
  const G=470,STEP=10;
  const snap=n=>Math.round(n/STEP)*STEP;
  const limit=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
  const course=room=>room.things?.find(t=>t.type==="run-course");
  const waves=room=>course(room)?.waves||[];
  const isRun=room=>!!room&&!room.arena&&!!course(room);
  /* 一組可以加減的怪：跑圖房的第幾波，或一般房「進房就在」的那些（wave="mobs"） */
  const crew=(room,wave)=>wave==="mobs"?(room.mobs?.length?room:undefined):waves(room)[wave];
  const width=room=>room.width||1170;
  const sky=room=>-(room.rise||0);
  const steps=room=>[...(room.platforms||[]),...(room.steps||[])];
  const air=kind=>MapCheck.AIRBORNE.test(kind);
  const {mobY:legacyMobY,thingBox,thingName,gateName}=MapThings.geometry;
  const TRIGGER=/^edit-(lever|plate)$/,PUZZLE=/^edit-(gate|lever|plate)$/;
  const gates=room=>(room.things||[]).filter(t=>t.type==="edit-gate");
  /* 沒指定、或指定的那扇不在了：接最近的一扇 */
  const gateFor=(room,id,x)=>gates(room).some(g=>g.id===id)?id:[...gates(room)].sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))[0]?.id||"";
  const defaultHover=kind=>EntryCalm.flies(kind)&&!mobDefinition(kind)?.special;
  const mobY=m=>defaultHover(m.kind)?(m.top??G)-ENTRY_CALM.hover:legacyMobY(m);
  const mobBox=m=>{
    const y=mobY(m);
    return air(m.kind)&&m.kind!=="merman"?{x1:m.x-26,x2:m.x+26,y1:y-30,y2:y+30}:{x1:m.x-26,x2:m.x+26,y1:y-68,y2:y};
  };
  function fixedMobs(room){
    const as=(set,list,when)=>(list||[]).map((tuple,i)=>({set,i,tuple,when}));
    return [
      ...(room.mobs||[]).map((tuple,i)=>({set:"mobs",i,tuple,when:!room.mobWhen?"進房就在":room.mobWhen(i)?"現在進度會出現":room.mobNote||"要到特定進度才出現"})),
      ...as("after",room.afterMobs?.mobs,room.afterMobs?.patrol?"解完謎、再進來才出現":"解完謎才出現"),
      ...as("ambush",room.ambush?.mobs,"伏擊時才出現"),...as("ambush2",room.ambush?.wave2,"伏擊第二波"),...as("wave2",room.wave2,"伏擊第二波"),
      ...(room.things||[]).filter(t=>t.type!=="run-course"&&Array.isArray(t.mobs)).flatMap(t=>as("thing:"+t.id,t.mobs,"伏擊時才出現"))
    ];
  }
  const airTop=(kind,y,room)=>defaultHover(kind)?limit(snap(y+ENTRY_CALM.hover),sky(room)+50,G):limit(snap(y),sky(room)+50,G-30);
  const terrainBox=(g,top,bottom)=>({x1:g.x1??g.from,x2:g.x2??g.to,y1:top,y2:bottom});
  const centre=b=>({x:(b.x1+b.x2)/2,y:(b.y1+b.y2)/2});
  const has=(b,p)=>p.x>=b.x1&&p.x<=b.x2&&p.y>=b.y1&&p.y<=b.y2;
  const geometry=(kind,p)=>kind==="gap"?{from:p.from,to:p.to}:{x1:p.x1,x2:p.x2,top:p.top};
  const terrainKey=(kind,g)=>kind+":"+Object.values(g).join(":");
  const findEdit=(edits,kind,id)=>edits.find(e=>e.kind===kind&&e.id===id);
  const unique=(room,edits,stem)=>{
    const ids=new Set([...room.things.map(t=>t.id),...edits.map(e=>e.id)]);
    let n=1;while(ids.has(stem+n))n++;
    return stem+n;
  };
  /* 寶箱和道具的代號記在玩家存檔裡：全城不重複，刪掉再放也不會沿用舊的 */
  const savedId=type=>{
    const used=new Set(Object.values(MAP_EDITS).flatMap(r=>r.edits.map(e=>e.id)));
    let id;do id=type+"-"+Math.random().toString(36).slice(2,8).padEnd(6,"0");while(used.has(id));
    return id;
  };
  const WIDE=/^run-(spikes|crumble|mover)$/; /* 拉左右兩邊可以改寬度 */
  const label=t=>t.type==="edit-item"?EditLoot.ITEMS[t.item].name:t.type==="edit-gate"?gateName(t.id||"edit-gate-新")
    :TRIGGER.test(t.type)?thingName(t.type)+(t.gate?" → "+gateName(t.gate):""):thingName(t.type,t.name,t);
  /* 移動台的另一頭 */
  const endBox=t=>{
    if(t.type!=="run-mover")return null;
    const dx=t.to?.x||0,top=t.to?.top??t.top;
    return {x1:t.x1+dx,x2:t.x2+dx,y1:top-4,y2:top+28};
  };
  const resize=(coord,delta,part)=>part==="body"?{lo:coord.lo+delta,hi:coord.hi+delta}
    :{lo:part==="lo"?Math.min(coord.hi-20,coord.lo+delta):coord.lo,hi:part==="hi"?Math.max(coord.lo+20,coord.hi+delta):coord.hi};
  const anchored=(env,x1,x2,y,includeGround=true)=>{
    const middle=(x1+x2)/2;
    const levels=steps(env.room).filter(p=>p.when===undefined&&x1>=p.x1&&x2<=p.x2).map(p=>p.top);
    if(includeGround&&!env.pits.some(p=>x2>p.from&&x1<p.to||middle>p.from&&middle<p.to))levels.push(G);
    return levels.sort((a,b)=>Math.abs(a-y)-Math.abs(b-y))[0];
  };
  const height=(top)=>top===G?{}:{top};
  /* 這間能不能新增這一種（搬原有的看 items 給的 lock） */
  const editable=(env,kind,type)=>!MapLocked.adding(env.room,kind,type);
  const patches=(edits,item,next)=>MapEdits.retouch(edits,item,next);
  const forTerrain=kind=>({
    spawn({x,y},o){
      const w=o.w||140,x1=snap(x-w/2);
      return kind==="gap"?{from:x1,to:x1+w}:{x1,x2:x1+w,top:snap(y)};
    },
    box:(g)=>kind==="gap"?terrainBox(g,G-4,G+65):terrainBox(g,g.top-8,g.top+23),
    move:(item,dx,dy,part,env)=>MapDrag.geometry.dragged(kind,item.geo,part,dx,dy,width(env.room),-sky(env.room)),
    add:(env,edits,g)=>{edits.push({kind,op:"add",to:g});return terrainKey(kind,g)},
    edit:(env,edits,item,g)=>{MapEdits.reshape(edits,kind,item.geo,g);return g&&terrainKey(kind,g)},
    copy:item=>({type:kind,w:(item.geo.x2??item.geo.to)-(item.geo.x1??item.geo.from)}),
    text:g=>MapDrag.geometry.describe(kind,g),
    handles:["l","r"], deletable:()=>true
  });
  const thingDraft=(env,props,x,y)=>{
    const w=props.w||0,x1=snap(x-w/2),surface=anchored(env,x1,x1+w,y);
    const floor=surface??G,top=props.type==="run-crumble"||props.type==="run-mover"?snap(y):floor;
    const wallY=limit(snap(y),sky(env.room),floor-85);
    const extra={
      "run-lamp":()=>({y:wallY,floor}),
      "run-blade":()=>({y:floor,hang:Math.max(sky(env.room),floor-350)}),
      "run-decor":()=>({y:props.name==="banner"?wallY:floor}),
      "edit-gate":()=>({y:G}), /* 鐵柵只立在地面 */
      "edit-lever":()=>({gate:gateFor(env.room,props.gate,snap(x))}),
      "edit-plate":()=>({gate:gateFor(env.room,props.gate,snap(x))})
    };
    return {...props,x:x1,y:top,...extra[props.type]?.()};
  };
  const buildThing=(to,id)=>MapEdits.build(id,to);
  const thingCopy=t=>Object.hasOwn(MapEdits.ADD_THINGS,t.type)?{type:t.type,...MapEdits.values(t),...(t.name&&{name:t.name})}:undefined;
  function waveBox(w){
    return {x1:w.x1,x2:w.x2,y1:w.y1??G+10,y2:w.y2??G+33};
  }
  const types={
    step:forTerrain("step"),
    gap:forTerrain("gap"),
    wall:{
      spawn:({x})=>({x:snap(x),top:0,art:"stone"}),
      box:(g,env)=>({x1:g.x-25,x2:g.x+25,y1:g.top||sky(env.room),y2:G+4}),
      move:(item,dx,dy,part,env)=>({...item.geo,x:snap(item.geo.x+dx),
        top:dy?limit(snap((item.geo.top||sky(env.room))+dy),sky(env.room)+10,G-60):item.geo.top}),
      add(env,edits,g){const id=unique(env.room,edits,"edit-wall-");edits.push({kind:"wall",op:"add",id,to:g});return "wall:"+id},
      edit(env,edits,item,g){
        const i=edits.indexOf(findEdit(edits,"wall",item.id));
        if(i<0)return null;
        if(!g){edits.splice(i,1);return null}
        edits[i]={...edits[i],to:g};return item.key;
      },
      copy:item=>({type:"wall",top:item.geo.top}),
      text:g=>g.top?"石牆　高 "+(G-g.top):"石牆　整面",deletable:()=>true
    },
    wave:{
      spawn({x,y},o,env){
        const w=o.w||180,h=o.h||90,x1=snap(x-w/2),y2=limit(snap(y+(o.h?h/2:25)),sky(env.room)+h,G);
        return {x1,x2:x1+w,...((o.h||y2<G-25)&&{y1:y2-h,y2})};
      },
      box:waveBox,
      move(item,dx,dy,part,env){
        const g=item.geo,x=resize({lo:g.x1,hi:g.x2},part==="t"||part==="b"?0:snap(dx),part==="l"?"lo":part==="r"?"hi":"body");
        let y=g.y1===undefined?{}:{y1:g.y1,y2:g.y2};
        if(dy){
          const old=waveBox(g),vert=part==="t"?"lo":part==="b"?"hi":"body";
          if(part==="body"||vert!=="body"){
            const span=resize({lo:g.y1??G-90,hi:g.y2??G},snap(dy),vert);
            const y1=limit(span.lo,sky(env.room),G-20),y2=limit(span.hi,y1+20,G);
            y=y2===G&&old.y1>G?{}:{y1,y2};
          }
        }
        return {x1:x.lo,x2:x.hi,...y};
      },
      add(env,edits,g){
        const wave=waves(env.room).length;
        edits.push({kind:"wave",op:"add",wave,to:g});return "wave:"+wave;
      },
      edit(env,edits,item,g){
        const i=edits.findIndex(e=>e.kind==="wave"&&e.wave===item.wave);
        if(!g){if(i>=0)edits[i]={...edits[i],off:true};return item.key}
        if(i>=0){const {off,...active}=edits[i];edits[i]={...active,to:g};}
        else edits.push({kind:"wave",op:"move",wave:item.wave,at:item.geo,to:g});
        return item.key;
      },
      copy:item=>({type:"wave",w:item.geo.x2-item.geo.x1,...(item.geo.y1!==undefined&&{h:item.geo.y2-item.geo.y1})}),
      text:g=>"出現區　"+g.x1+"～"+g.x2+(g.y1!==undefined?"　離地 "+(G-g.y2)+"～"+(G-g.y1):""),
      handles:["l","r","t","b"],
      deletable:(item,env)=>env.edits.some(e=>e.kind==="wave"&&e.op==="add"&&e.wave===item.wave)
    },
    /* 存檔燈：每間最多一盞，只能搬（位置表在 js/core/savelamp.js，搬過的記在房間的 savelamp） */
    lamp:{
      box:g=>({x1:g.x-24,x2:g.x+24,y1:g.y-124,y2:g.y+6}),
      move(item,dx,dy,part,env){
        const x=limit(snap(item.geo.x+dx),20,width(env.room)-20),want=item.geo.y+dy;
        return {x,y:anchored(env,x-10,x+10,want)??limit(snap(want),sky(env.room),G)};
      },
      edit(env,edits,item,g){
        const i=edits.findIndex(e=>e.kind==="lamp"),same=g.x===item.at.x&&g.y===item.at.y;
        if(i>=0)edits.splice(i,1);
        if(!same)edits.push({op:"move",kind:"lamp",at:item.at,to:g}); /* 搬回原位＝沒改 */
        return item.key;
      },
      copy:()=>undefined,text:g=>"存檔燈　x "+g.x,deletable:()=>false
    },
    mob:{
      spawn({x,y},o,env){
        const crowd=crew(env.room,o.wave)?.mobs.filter(m=>!m[3]?.off).map(m=>m[0])||[];
        const spacing=ENTRY_CALM.gap,n=o.count||1,to=[];
        for(let i=0;i<n;i++){
          const want=snap(x+(i-(n-1)/2)*spacing),spots=[want,want+spacing,want-spacing,want+2*spacing,want-2*spacing];
          const at=spots.find(v=>v>=48&&v<=width(env.room)-48&&[...crowd,...to.map(m=>m.x)].every(x=>Math.abs(x-v)>=ENTRY_CALM.spread))??want;
          const m={x:at,kind:o.id,elite:!!o.elite&&i===0};
          const top=air(m.kind)?airTop(m.kind,y,env.room):anchored(env,at-10,at+10,y);
          to.push({...m,...height(top??G)});
        }
        return to;
      },
      box:mobBox,
      move(item,dx,dy,part,env){
        const old=item.geo,x=snap(old.x+dx),y=mobY(old)+dy;
        const near=anchored(env,x-10,x+10,y),next={x,kind:old.kind,elite:old.elite};
        return {...next,...height(air(old.kind)?dy?airTop(old.kind,y,env.room):old.top??G:near??old.top??G)};
      },
      add(env,edits,to,opts){
        const list=crew(env.room,opts.wave).mobs,where=opts.wave==="mobs"?{set:"mobs"}:{wave:opts.wave};
        to.forEach(m=>edits.push({kind:"mob",op:"add",...where,to:m}));
        return "mob:"+opts.wave+":"+list.length;
      },
      edit(env,edits,item,next){patches(edits,item,next);return item.key},
      copy:(item,env)=>item.set&&!MapLocked.crewOpen(env.room)?undefined:{type:"mob",id:item.geo.kind,elite:item.geo.elite,wave:item.wave,count:1},
      text:m=>MapCatalog.name(m.kind)+(m.elite?"（菁英）":"")+"　x "+m.x,
      deletable:item=>!item.off&&!item.still
    },
    thing:{
      spawn:(p,o,env)=>thingDraft(env,o.props,p.x,p.y),
      box:thingBox,
      move(item,dx,dy,part,env){
        const t=item.geo,a=MapEdits.anchor(t),x=snap(a.x+dx),want=a.y+dy;
        if(part==="end"){ /* 只拖移動台的終點 */
          const ex=limit(snap((t.to?.x||0)+dx),-400,400),ey=limit(snap((t.to?.top??t.top)+dy),Math.max(sky(env.room),t.top-400),Math.min(G,t.top+400));
          return {...t,to:{x:ex,top:ey}};
        }
        if((part==="l"||part==="r")&&WIDE.test(t.type)){
          const r=resize({lo:t.x1,hi:t.x2},snap(dx),part==="l"?"lo":"hi"),w=limit(r.hi-r.lo,40,400),x1=part==="l"?t.x2-w:t.x1;
          return {...t,x1,x2:x1+w};
        }
        const spec=MapEdits.spec(t.type),loose=/^(run-lamp|run-mover|run-crumble)$/.test(t.type)||t.name==="banner"||spec.hang;
        /* 腳下的石台不在房間資料裡（謎題盤面畫的）：左右搬就留在原本的高度，不要吸到地面 */
        const own=!snap(dy)&&a.y<G&&!steps(env.room).some(p=>Math.abs(p.top-a.y)<4&&a.x>=p.x1-20&&a.x<=p.x2+20);
        const y=own?a.y:t.type==="edit-gate"||!spec.y?G:loose?limit(snap(want),sky(env.room),G):anchored(env,x,x+(t.x2-t.x1||0),want)??snap(want);
        return MapEdits.shifted(t,x-a.x,y-a.y);
      },
      add(env,edits,g){
        const id=g.type==="edit-chest"||g.type==="edit-item"?savedId(g.type):unique(env.room,edits,PUZZLE.test(g.type)?g.type+"-":"edit-"+g.type+"-");
        edits.push({kind:"thing",op:"add",id,to:g});return "thing:"+id;
      },
      edit(env,edits,item,next){
        let to=next&&spotOf(next);
        if(next&&item.edit?.op==="add"&&next.floor!==undefined&&Object.hasOwn(item.edit.to,"floor"))to={...to,floor:next.floor};
        if(next&&item.edit?.op==="add"&&Object.hasOwn(item.edit.to,"hang"))to={...to,hang:next.y};
        /* 寬度、節奏、內容這些：新增的只寫這次改的；原有的寫「跟原本不同的全部」 */
        if(next)Object.assign(to,MapEdits.changes(item.edit?.op==="add"?item.geo:item.origin,next));
        patches(edits,item,to);
        if(!next)MapEdits.dropOrphans(edits);
        return item.key;
      },
      copy:item=>({type:"thing",props:thingCopy(item.geo)}),
      text:t=>label(t)+"　x "+MapEdits.anchor(t).x,
      handles:item=>WIDE.test(item.type)?["l","r"]:[],
      deletable:item=>item.edit?.op==="add"||MapEdits.canHide(item.type)
    }
  };
  /* 存進修改裡的「原本在哪」：取整數（有些房間的座標帶小數） */
  const spotOf=t=>{const a=MapEdits.anchor(t);return {x:Math.round(a.x),y:Math.round(a.y)}};
  function items(env){
    const {room,key,edits}=env,result=[];
    const add=(kind,key,geo,extra={})=>result.push({kind,key,geo,b:types[kind].box(geo,env),...extra});
    const lock=(key,b,name,lock)=>result.push({key,b,name,lock});
    for(const [kind,list] of [["step",steps(room)],["gap",room.gaps||[]]])for(const raw of list){
      const geo=geometry(kind,raw),id=terrainKey(kind,geo);
      const why=MapLocked.terrain(raw,kind,room);
      if(!why)add(kind,id,geo);
      else lock(id,types[kind].box(geo,env),types[kind].text(geo),why);
    }
    if(!room.arena)waves(room).forEach((w,n)=>{
      add("wave","wave:"+n,MapEdits.waveAt(w),{wave:n,off:!!w.off});
      if(w.off)return;
      w.mobs.forEach((tuple,i)=>{
        const geo=MapEdits.mobAt(tuple),src=MapEdits.source(tuple);
        add("mob","mob:"+n+":"+i,geo,{wave:n,i,off:!!tuple[3]?.off,edit:src?.edit,
          orig:src?.edit?.op==="add"?undefined:MapEdits.mobAt(src?.orig||tuple),
          at:src?.edit?.at||{wave:n,i,x:geo.x,kind:geo.kind}});
      });
    });
    /* 不在波次裡的怪：半透明站在原地，寫出什麼時候才出現。位置都能搬；still＝只能搬位置（跟進度、伏擊、解謎連動） */
    fixedMobs(room).forEach(({set,i,tuple,when})=>{
      const mob=MapEdits.mobAt(tuple),src=MapEdits.source(tuple),off=!!tuple[3]?.off,name=MapCatalog.name(mob.kind)+(mob.elite?"（菁英）":"");
      const shown={foe:off?undefined:mob,when,foot:mobY(mob)+(air(mob.kind)?MapCatalog.tall(mob.kind,mob.elite)/2:0)}; /* foot＝腳底的高度 */
      if(room.arena){lock("fixed-mob:"+set+":"+i,mobBox(mob),name,MapLocked.ARENA);Object.assign(result.at(-1),shown);return}
      add("mob","mob:"+set+":"+i,mob,{set,wave:set,i,off,...shown,name,still:set!=="mobs"||!MapLocked.crewFree(room),edit:src?.edit,
        orig:src?.edit?.op==="add"?undefined:MapEdits.mobAt(src?.orig||tuple),at:src?.edit?.at||{set,i,x:Math.round(mob.x),kind:mob.kind}});
    });
    for(const [i,t] of room.things.entries()){
      if(t.type==="edit-wall"){
        const edit=findEdit(edits,"wall",t.id);if(edit)add("wall","wall:"+t.id,edit.to,{id:t.id});
        continue;
      }
      const why=MapLocked.thing(t,room);
      if(!why&&Number.isFinite(t.x??t.x1)){
        const src=MapEdits.source(t);
        add("thing","thing:"+t.id,t,{id:t.id,type:t.type,t,edit:src?.edit,orig:src?.edit?.op==="add"?undefined:spotOf(src?.orig||t),
          origin:src?.orig||t,end:endBox(t),at:src?.edit?.at||spotOf(t)});
        continue;
      }
      if(MapCheck.DECOR.test(t.type)&&t.type!=="door"&&!t.id)continue;
      const live=env.live.things?.[i],x=t.x??live?.x??t.x1??t.cx;
      if(!Number.isFinite(x))continue;
      const y=t.base??t.floor??t.y??t.top??G;
      const b=t.x2!==undefined?{x1:x,x2:t.x2,y1:y-26,y2:y+24}:{x1:x-32,x2:x+32,y1:y-(t.type==="door"?145:85),y2:y+8};
      lock("locked:"+i,b,thingName(t.type,t.name),why||MapLocked.WHOLE);
    }
    Castle.openings(key).forEach((op,i)=>{
      const label=op.to?"往「"+(ZONES.rooms[op.to]?.name||op.to)+"」的出口":"出口",reason=MapLocked.EXIT;
      if(Passage.isPass(op)&&Number.isFinite(op.x)){
        const [x1,x2]=Passage.range(op),y=Passage.seam(op);
        if(Number.isFinite(y))lock("pass:"+i,{x1,x2,y1:y-18,y2:y+18},label,reason);
      }else if(op.dir==="left"||op.dir==="right"){
        const w=width(room),y=Passage.y(op);
        lock("pass:"+i,{x1:op.dir==="left"?0:w-65,x2:op.dir==="left"?65:w,y1:y-105,y2:y+10},label,reason);
      }
    });
    if(Number.isFinite(SAVE_LAMPS[key]))add("lamp","lamp",{x:saveLampX(key),y:saveLampBase(key)},{at:{x:SAVE_LAMPS[key],y:SAVE_LAMP_BASE[key]??room.lampBase??G},
      ...(saveLampQuiet(env.live)&&{name:"倒下後站起來的地方"})}); /* 解謎房不畫燈，只記位置 */
    /* 不在房間資料裡、但畫面上看得到的：出口的牌子與地道口、獸印石座 */
    zoneExtra(key).forEach((t,i)=>{
      if(!Number.isFinite(t.x))return;
      const y=t.y??G;lock("extra:"+i,{x1:t.x-46,x2:t.x+(t.row?126:46),y1:y-(t.y?22:52),y2:y+(t.y?22:6)},thingName(t.type),MapLocked.EXIT);
    });
    const stand=room.abilityPickup;
    if(stand)lock("pedestal",{x1:stand.x-36,x2:stand.x+36,y1:(stand.base??G)-90,y2:(stand.base??G)+6},"獸印石座",MapLocked.WHY.pedestal);
    const boss=env.live.s.boss;
    if(room.arena&&boss?.visible){
      const b=boss.getBounds();
      lock("boss",{x1:b.left,x2:b.right,y1:b.top,y2:b.bottom},"守衛或魔王",MapLocked.ARENA);
    }
    return result;
  }
  function staged(env,fn){
    const edits=[...env.edits],key=fn(edits);
    const error=MapEdits.validate({[env.key]:{base:MapEdits.fingerprint(env.room),edits}},ZONES.rooms)[0];
    return {edits,key,error};
  }
  /* 與真正套用使用同一個檢查器，預覽時以暫時的房間資料算。 */
  function trial(env,fn,kind,geo,wave){
    const result=staged(env,fn),{edits,key}=result;
    if(result.error)return result;
    const room={...env.room,...MapEdits.original(env.room)};
    const old=new Set(MapEdits.report.filter(r=>r.room===env.key&&r.kind==="skipped").map(r=>env.edits[r.index]));
    const skipped=MapEdits._applyRoom(room,edits).find(r=>!old.has(edits[r.index]));
    if(skipped)return {error:skipped.reason};
    const before=MapCheck.context(env.key),now=MapCheck.context(env.key,room);
    const found=MapCheck.changed(now,before),blocker=found.find(i=>i.level==="red"&&!MapCheck.PENDING.includes(i.code));
    const wall=kind==="wall"&&MapCheck.room(now).find(i=>i.level==="red"&&i.id===key?.slice(5));
    const warn=kind==="mob"?MapCheck.mobs(now).find(i=>(i.code==="mob-close"||i.code==="mob-habitat")&&i.mob.wave===wave&&geo.some(m=>m.x===i.x))
      :(kind==="thing"||kind==="lamp")&&found.find(i=>(i.thing||i.code.startsWith("lamp-"))&&(i.level==="yellow"||MapCheck.PENDING.includes(i.code)));
    return {edits,key,error:(blocker||wall)?.text,
      warning:[warn?.text,MapEdits.spec(geo?.type)?.note,...found.filter(i=>/^(puzzle-retry|squad-entry)$/.test(i.code)).map(i=>i.text)].filter(Boolean).join(" ")};
  }
  /* 一條檢查說的是哪一個物件：有寫代號、地形就照著找；怪和其他沒寫代號的，找同一個位置的那一個 */
  function culprit(items,issue){
    const near=i=>issue.x>=i.b.x1-4&&issue.x<=i.b.x2+4,y=issue.box?.bottom??issue.top;
    if(issue.thing)return items.find(i=>i.kind==="thing"&&i.id===issue.thing);
    if(issue.item)return items.find(i=>i.key===terrainKey(issue.item.kind,geometry(issue.item.kind,issue.item.geo)));
    if(!Number.isFinite(issue.x))return undefined;
    const mobs=/mob|squad/.test(issue.code),far=i=>(i.lock?1e4:0)+(Number.isFinite(y)?Math.abs(i.b.y2-y):0)+Math.abs((i.b.x1+i.b.x2)/2-issue.x);
    return items.filter(i=>near(i)&&(i.lock?!mobs:i.kind===(mobs?"mob":"thing"))).sort((a,b)=>far(a)-far(b))[0]; /* 門這類搬不動的排後面 */
  }
  /* 大件的框本來就可能超出房間：原有的東西只看中心 */
  const spotBox=t=>{const a=MapEdits.anchor(t);return {x1:t.x1??a.x-20,x2:t.x2??a.x+20,y1:a.y,y2:a.y}};
  function accepts(env,kind,g,opts){
    const subtype=opts?.props?.type??g.type;
    const no=env.room.arena?MapLocked.ARENA:opts?.existing?"":MapLocked.adding(env.room,kind,subtype);
    if(no)return no;
    const thing=kind==="thing"?(opts.existing?g:buildThing(g)):null;
    if(thing?.type==="edit-chest"&&!EditLoot.lootOk({...thing.loot},GEAR))return "寶箱是空的：先選裡面要放什麼。";
    if(thing&&TRIGGER.test(thing.type)&&!gates(env.room).some(g=>g.id===thing.gate))return "先放一扇鐵柵，再放拉桿或壓板。";
    const boxes=kind==="mob"?g.map(mobBox):[kind==="thing"&&opts.existing&&MapEdits.spec(g.type).size?spotBox(g):types[kind].box(thing||g,env)];
    if(thing?.type==="run-mover"){
      const [_,to]=MapCheck.reachOf(thing);
      boxes.push({x1:to.x1,x2:to.x2,y1:to.y,y2:to.y});
    }
    for(const b of boxes){
      if(b.x1<0||b.x2>width(env.room)||b.y1<sky(env.room)-15||b.y2>G+70)return "這裡超出房間的範圍。";
    }
    if(kind==="wave"&&opts&&!opts.existing&&waves(env.room).length>=16)return "這間的出現區已滿。";
    if(kind==="mob"&&!opts.existing&&(!crew(env.room,opts.wave)||crew(env.room,opts.wave).off))return "先放一個出現區，再放怪。";
    if(kind==="mob"&&g.some(m=>!air(m.kind)&&m.top===undefined&&env.pits.some(p=>m.x>p.from-10&&m.x<p.to+10)))return "腳下是缺口，請放在地面或石台上。";
    if(kind==="mob"&&g.some((m,i)=>g.slice(i+1).some(n=>Math.abs(m.x-n.x)<ENTRY_CALM.spread)))return "這裡太窄，放不下這麼多隻。";
    return "";
  }
  return {G,STEP,snap,limit,width,sky,centre,has,steps,anchored,isRun,editable,crew,types,waves,items,trial,staged,culprit,accepts,buildThing,mobY,endBox,gates,gateName};
})();
