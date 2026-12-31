"use strict";
/* v96 地圖編輯器改的東西：只存在這個檔，原本的房間程式不動。
   刪掉某一間那一段＝那間回到原樣。編輯器按「存檔」會重寫下面兩行 MAP_EDITS 記號之間的內容（那裡面自己寫的註解會不見）。
   格式：房號: {base: 改之前那間房的指紋, edits: [一項一項]}
     補牆：{"op":"add","kind":"wall","id":"edit-wall-1","to":{"x":1540,"top":0,"art":"stone"}}
           top 是牆頂高度（地面是 470）；0＝整面牆。往上長的房間（rise）高處是負的。
     石台、缺口（step、gap）的搬移與刪除用 at 寫「原本的樣子」認出是哪一個（畫面上的座標，翻面之後的）。
   指紋跟現在的房間不同（程式後來改過那間）時，找不到原本那一項就跳過那一項，不會亂猜。 */
/* MAP_EDITS:START */
const MAP_EDITS={};
/* MAP_EDITS:END */

const MapEdits={
  GROUND:470,           /* 地面高度（全專案固定） */
  NEAR:24,              /* 指紋不同時，位置差多少以內算同一個 */
  WALL:{half:26,w:51},  /* 一道牆：擋人的半寬、圖寬 */
  FLOOR:-2000,          /* 不知道是哪一間時（伺服器端），高度最低收到這裡 */
  OPS:{wall:["add"],step:["add","move","delete"],gap:["add","move","delete"]},
  OP_NAME:{add:"新增",move:"搬動",delete:"刪掉"},
  KIND_NAME:{wall:"牆",step:"石台",gap:"缺口"},
  report:[],            /* 最近一次套用時跳過或要再看的項目 */
  _prints:new WeakMap(),
  _orig:new WeakMap(),
  _made:new WeakSet(),  /* 套用時做出來的石台與缺口：下一項的 at 只認原本的，不會搬到剛搬過去的那一座 */
  _from:new WeakMap(),  /* 做出來的那一個是從誰來的：編輯器用它認「腳下這座石台搬到哪了」 */
  originOf(o){return this._from.get(o)??o},

  /* ---------- 指紋：只看可以編輯的數字，函式與文字都不算 ---------- */
  snapshot(room){
    const num=v=>Number.isFinite(v)?v:null;
    const list=(a,pick)=>(a||[]).map(pick).map(x=>x.join(",")).sort();
    return {
      width:num(room.width),
      gaps:list(room.gaps,g=>[g.from,g.to]),
      steps:list(room.steps,p=>[p.x1,p.x2,p.top]),
      platforms:list(room.platforms,p=>[p.x1,p.x2,p.top]),
      mobs:list(room.mobs,m=>[m[0]]),
      things:list((room.things||[]).filter(t=>!String(t.id||"").startsWith("edit-")),
        t=>[t.id||t.type,num(t.x),num(t.x1),num(t.x2),num(t.base)])
    };
  },
  hash(text){
    let h=0x811c9dc5;
    for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}
    return h.toString(16).padStart(8,"0");
  },
  /* 原本那間房的指紋：第一次算好就記住（有些房間執行中會改自己的缺口） */
  fingerprint(room){
    let p=this._prints.get(room);
    if(!p){p=this.hash(JSON.stringify(this.snapshot(room)));this._prints.set(room,p)}
    return p;
  },

  /* ---------- 套用與復原（就地改房間物件，原本的陣列留著不動） ---------- */
  _touch(room,field){
    let o=this._orig.get(room);
    if(!o)this._orig.set(room,o={});
    if(!(field in o)){
      o[field]={had:Object.prototype.hasOwnProperty.call(room,field),value:room[field]};
      if(Array.isArray(room[field]))room[field]=[...room[field]];
      else if(room[field]===undefined&&field!=="pier")room[field]=[];
    }
    return room[field];
  },
  revert(rooms,key){
    for(const k of key===undefined?Object.keys(rooms):[key]){
      const room=Object.prototype.hasOwnProperty.call(rooms,k)?rooms[k]:null,o=room&&this._orig.get(room);
      if(!o)continue;
      for(const [field,{had,value}] of Object.entries(o)){if(had)room[field]=value;else delete room[field]}
      this._orig.delete(room);
    }
  },
  /* 改之前的石台、平台、缺口（檢查用：原本就有的問題不算在修改頭上） */
  original(room){
    const o=this._orig.get(room)||{},was=f=>(f in o?o[f].value:room[f])||[];
    return {steps:was("steps"),platforms:was("platforms"),gaps:was("gaps")};
  },
  /* 畫面上現在的那一座石台或缺口 cur 要變成 next（null＝刪掉）：併進原有的那一項，at 永遠是原本的樣子 */
  reshape(edits,kind,cur,next){
    const keys=kind==="gap"?["from","to"]:["x1","x2","top"],pick=o=>Object.fromEntries(keys.map(k=>[k,o[k]]));
    const same=(a,b)=>!!a&&!!b&&keys.every(k=>a[k]===b[k]);
    if(next&&same(cur,next))return edits;
    let i=edits.findIndex(e=>e.kind===kind&&e.op!=="delete"&&same(e.to,cur));
    if(i<0){edits.push(next?{op:"move",kind,at:pick(cur),to:pick(next)}:{op:"delete",kind,at:pick(cur)});return edits}
    const e=edits[i];
    if(e.op==="add"){if(next)edits[i]={...e,to:pick(next)};else edits.splice(i,1)}
    else if(!next)edits[i]={op:"delete",kind,at:e.at};
    else if(same(e.at,next))edits.splice(i,1); /* 搬回原位 */
    else edits[i]={...e,to:pick(next)};
    return edits;
  },
  /* 把 data（預設 MAP_EDITS）套到 rooms 上；only＝只重套一間。回傳要注意的項目 */
  apply(rooms,data=MAP_EDITS,only){
    for(const room of Object.values(rooms))this.fingerprint(room); /* 動手前全部記下原本的樣子 */
    this.revert(rooms,only);
    const keys=only===undefined?Object.keys(data):[only],out=only===undefined?[]:this.report.filter(r=>r.room!==only);
    for(const key of keys){
      if(!Object.prototype.hasOwnProperty.call(data,key))continue;
      const entry=data[key];
      if(!Object.prototype.hasOwnProperty.call(rooms,key)){out.push({room:key,index:-1,kind:"skipped",reason:"找不到這間房"});continue}
      const room=rooms[key],stale=this.fingerprint(room)!==entry.base;
      let skipped=0,added=0;
      (entry.edits||[]).forEach((e,index)=>{
        const why=this._one(room,e,e?.op==="add"?added++:0);
        if(why){skipped++;out.push({room:key,index,kind:"skipped",reason:why})}
      });
      if(stale&&!skipped)out.push({room:key,index:-1,kind:"stale",reason:"這間後來有變，請再看一次"});
    }
    return this.report=out;
  },
  _one(room,e,addNo){
    if(!this.OPS[e?.kind]?.includes(e.op))return "這一版還不會套用這種修改（"+e?.op+" "+e?.kind+"）";
    if(e.kind==="wall"){
      if((room.things||[]).some(t=>t.id===e.id))return "代號 "+e.id+" 重複了";
      this._touch(room,"things").push({type:"edit-wall",id:e.id,x:e.to.x,top:e.to.top,art:e.to.art});
      this._touch(room,"pier");room.pier=true; /* 石牆的圖要跟著房間先載好 */
      return "";
    }
    const gap=e.kind==="gap",fields=gap?["gaps"]:["steps","platforms"];
    if(e.op==="add"){
      const list=this._touch(room,fields[0]),mat=!gap&&list.find(p=>p.mat)?.mat,made={...(mat?{mat}:{}),...e.to}; /* 新石台跟這間原有的同一種石材 */
      this._made.add(made);this._from.set(made,"add:"+addNo);list.push(made);return "";
    }
    const size=o=>gap?o.to-o.from:o.x2-o.x1;
    const off=o=>gap?[o.from-e.at.from,size(o)-size(e.at)]:[o.x1-e.at.x1,size(o)-size(e.at),o.top-e.at.top];
    const found=[];
    for(const field of fields)(room[field]||[]).forEach((o,i)=>{if(!this._made.has(o)&&off(o).every(d=>Math.abs(d)<=this.NEAR))found.push({field,i,exact:off(o).every(d=>!d)})});
    const exact=found.filter(f=>f.exact),pick=exact.length===1?exact[0]:found.length===1?found[0]:null;
    if(!pick)return found.length?"附近有 "+found.length+" 個長得一樣的，不知道是哪一個":"找不到原本那一"+(gap?"段缺口":"座石台");
    const list=this._touch(room,pick.field);
    if(e.op==="delete")list.splice(pick.i,1);
    else{const made={...list[pick.i],...e.to};this._made.add(made);this._from.set(made,list[pick.i]);list[pick.i]=made} /* when、mat 之類原封帶著 */
    return "";
  },

  /* ---------- 格式檢查（編輯器、伺服器共用）：回傳白話的錯誤清單，空的＝合格 ---------- */
  /* rooms＝房間資料（有的話高度下限照那一間往上長的 rise 算） */
  validate(data,rooms=typeof ZONES!=="undefined"?ZONES.rooms:null){
    const errs=[],plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null||Object.getPrototypeOf(v)?.constructor?.name==="Object");
    const only=(o,keys)=>Object.keys(o).every(k=>keys.includes(k))&&keys.every(k=>Object.prototype.hasOwnProperty.call(o,k));
    const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
    const X=v=>int(v,-200,8000);
    let low=this.FLOOR;
    const Y=v=>int(v,low,this.GROUND);
    const shape={
      wall:o=>only(o,["x","top","art"])&&X(o.x)&&Y(o.top)&&o.art==="stone",
      step:o=>only(o,["x1","x2","top"])&&X(o.x1)&&X(o.x2)&&o.x2>o.x1&&Y(o.top),
      gap:o=>only(o,["from","to"])&&X(o.from)&&X(o.to)&&o.to>o.from
    };
    if(!plain(data))return ["檔案裡的內容讀不出來"];
    const keys=Object.keys(data);
    if(keys.length>200)errs.push("改到的房間太多了");
    for(const key of keys){
      if(!/^[a-z0-9][a-z0-9-]{0,39}$/.test(key)){errs.push("有一段的房間代號看不懂");continue}
      const entry=data[key],room=rooms&&Object.prototype.hasOwnProperty.call(rooms,key)?rooms[key]:null,name="「"+(room?.name||key)+"」";
      low=room?0-(room.rise||0):this.FLOOR;
      if(!plain(entry)||!only(entry,["base","edits"])||typeof entry.base!=="string"||!/^[0-9a-f]{8}$/.test(entry.base)||!Array.isArray(entry.edits)){errs.push(name+"那一段缺了資料");continue}
      if(entry.edits.length>100){errs.push(name+"改太多了（一間最多 100 項）");continue}
      const ids=new Set();
      entry.edits.forEach((e,i)=>{
        const at=name+"第 "+(i+1)+" 項";
        if(!plain(e)||!Object.prototype.hasOwnProperty.call(this.OPS,e.kind)||!this.OPS[e.kind].includes(e.op)){errs.push(at+"：這一版認不得這種修改");return}
        const what=at+"（"+this.OP_NAME[e.op]+this.KIND_NAME[e.kind]+"）";
        const fields={add:e.kind==="wall"?["op","kind","id","to"]:["op","kind","to"],move:["op","kind","at","to"],delete:["op","kind","at"]}[e.op];
        if(!only(e,fields)){errs.push(what+"：資料多了或少了東西");return}
        for(const f of ["at","to"])if(fields.includes(f)&&!(plain(e[f])&&shape[e.kind](e[f])))errs.push(what+"："+(f==="at"?"原本":"改後")+"的位置或大小不合理");
        if(e.kind==="wall"){
          if(typeof e.id!=="string"||!/^edit-[a-z0-9-]{1,32}$/.test(e.id))errs.push(what+"：牆的編號不對");
          else if(ids.has(e.id))errs.push(what+"：有兩面牆的編號一樣");
          ids.add(e.id);
        }
      });
    }
    return errs;
  },
  /* 固定的排法：房號照字母、欄位照固定順序，同樣的內容一定產生同樣的文字 */
  serialize(data){
    const ORDER=["op","kind","id","at","to"],INNER=["x","x1","x2","from","to","top","art"];
    const flat=o=>"{"+INNER.filter(k=>k in o).map(k=>JSON.stringify(k)+":"+JSON.stringify(o[k])).join(",")+"}";
    const item=e=>"{"+ORDER.filter(k=>k in e).map(k=>JSON.stringify(k)+":"+(k==="at"||k==="to"?flat(e[k]):JSON.stringify(e[k]))).join(",")+"}";
    const rooms=Object.keys(data).sort().filter(k=>data[k].edits.length).map(k=>
      " "+JSON.stringify(k)+":{\"base\":"+JSON.stringify(data[k].base)+",\"edits\":[\n"+data[k].edits.map(e=>"  "+item(e)).join(",\n")+"\n ]}");
    return rooms.length?"{\n"+rooms.join(",\n")+"\n}":"{}";
  },

  /* ---------- 零件 edit-wall：一道看得到、擋得住的石牆 ---------- */
  wallPart(room,d){
    const s=room.s,G=GROUND_Y,top=d.top||0,bottom=G+4,head=top||0-(room.data?.rise||0); /* 整面牆：往上長的房間要砌到頂，不然上面是空氣牆 */
    const art=EdgeWall.build(s,d.x+MapEdits.WALL.w/2,true,head,bottom).setDepth(2.12);
    if(/^ch1/.test(room.zoneId))art.setTint?.(EDGE_WALL.crypt);
    const wall={x:d.x,half:MapEdits.WALL.half,solid:true,edit:d.id,art:{o:art,top:head-bottom,bottom:0},
      on:()=>!top||s.hero.body.bottom>top+12}; /* 只砌到一半的牆：腳在牆頂以上的人照樣走得過去 */
    room.walls.push(wall);
    return {editWall:wall,editArt:art};
  }
};

if(typeof ZONE_PARTS!=="undefined")ZONE_PARTS["edit-wall"]=MapEdits.wallPart;
if(typeof ZONES!=="undefined")MapEdits.apply(ZONES.rooms);
if(typeof module!=="undefined"&&module.exports)module.exports={MapEdits,MAP_EDITS};
