"use strict";
/* v96 地圖編輯器改的東西：只存在這個檔，原本的房間程式不動。
   刪掉某一間那一段＝那間回到原樣。編輯器按「存檔」會重寫下面兩行 MAP_EDITS 記號之間的內容（那裡面自己寫的註解會不見）。
   格式：房號: {base: 改之前那間房的指紋, edits: [一項一項]}
     補牆：{"op":"add","kind":"wall","id":"edit-wall-1","to":{"x":1540,"top":0,"art":"stone"}}
           top 是牆頂高度（地面是 470）；0＝整面牆。往上長的房間（rise）高處是負的。
     石台、缺口（step、gap）的搬移與刪除用 at 寫「原本的樣子」認出是哪一個（畫面上的座標，翻面之後的）。
     怪（mob）：跑圖房的 at 寫第幾波（wave，從 0 算）第幾隻（i）。新增一律加在那一波最後；
       刪掉是標記 off（不生成），不抽掉，所以後面的重生編號不會錯位。
       其他房間的怪用 set 寫是哪一組：mobs（進房就在）、after（解完謎）、ambush／ambush2／wave2（伏擊）、thing:代號（機關叫出來的）。
       mobs 可以換種類、拿掉、加在最後（跟進度連動的那間不行）；其他組只能搬位置。
     出現區（wave）：可以調整既有波的位置或在最後新增，既有波的索引不變。
       怪種可以放這間原本沒有的：套用時補進這間的 foes，圖才會跟著載。
     寶箱、道具、擺設、陷阱、人、牌子（thing）：用代號 id 認。守衛房以外都能搬；哪些能搬見 THINGS 與 js/fields/edit-movable.js。原有的改位置（陷阱另可改寬度、節奏；沒有跟主線連動的
       跑圖房寶箱可改內容）；新增的代號用 edit- 開頭。新寶箱 edit-chest-…、道具 edit-item-… 的代號全城不重複，
       打開、撿過就用代號記在存檔裡。裡面能放什麼寫在 js/fields/edit-loot-rules.js。
     存檔燈（lamp）：每間最多一盞，只能搬。at 是原本的位置，y 是燈座的高度。
       鐵柵 edit-gate 只立在地面；拉桿 edit-lever、壓板 edit-plate 用 gate 指同一間新增的鐵柵代號（js/fields/edit-gate.js）。
   指紋跟現在的房間不同（程式後來改過那間）時，找不到原本那一項就跳過那一項，不會亂猜。 */
/* MAP_EDITS:START */
const MAP_EDITS={};
/* MAP_EDITS:END */

const MapEdits={
  GROUND:470,           /* 地面高度（全專案固定） */
  NEAR:24,              /* 指紋不同時，位置差多少以內算同一個 */
  WALL:{half:26,w:51},  /* 一道牆：擋人的半寬、圖寬 */
  FLOOR:-2000,          /* 不知道是哪一間時（伺服器端），高度最低收到這裡 */
  OPS:{wall:["add"],step:["add","move","delete"],gap:["add","move","delete"],mob:["add","move","delete"],wave:["add","move"],thing:["add","move","hide"],lamp:["move"]},
  OP_NAME:{add:"新增",move:"搬動",delete:"刪掉",hide:"隱藏"},
  KIND_NAME:{wall:"牆",step:"石台",gap:"缺口",mob:"怪",wave:"出現區",thing:"東西",lamp:"存檔燈"},
  MOBS:["skeleton","grimoire","gargoyle","imp","boneguard","rollbug","merman","raven","hound","archer","spider","ghost","mimic","clockwork","inkslime","quill","snakehead","rubble","portrait"],
  /* 可以搬的東西：名字是「高度寫在哪個欄位」。寶箱只能搬位置，內容和代號不能改 */
  THINGS:{"run-cache":"base",chest:"base","run-reward":"base","edit-chest":"base","edit-item":"base","edit-gate":"base","edit-lever":"base","edit-plate":"base",candle:"y","run-decor":"y","run-spikes":"top","run-crumble":"top","run-mover":"top","run-blade":"floor","run-lamp":"y"},
  /* 全部能搬的：上面那張加 js/fields/edit-movable.js。回傳 {y 高度欄位, rest, hang, along, rise…}，不能搬的回 null */
  movable(){return typeof EDIT_MOVABLE!=="undefined"?EDIT_MOVABLE:require("./js/fields/edit-movable.js").EDIT_MOVABLE},
  spec(type){return Object.hasOwn(this.THINGS,type)?{y:this.THINGS[type]}:Object.hasOwn(this.movable(),type)?this.movable()[type]:null},
  /* 這一個東西的樣子：同一種零件有好幾種畫法時（斷鍊、廢齒輪），以它自己的為準 */
  look(t){const s=this.spec(t.type),own=s?.look?.(t);return own?{...s,...own}:s},
  SQUADS:{after:["afterMobs","mobs"],ambush:["ambush","mobs"],ambush2:["ambush","wave2"]}, /* 怪的組別 → 寫在房間的哪裡 */
  DRESS:["candle","run-decor"], /* 可放進一般房的擺設；陷阱限跑圖房 */
  ADD_THINGS:{
    candle:{fields:{},make:(x,y)=>({x,...(y!==470&&{y})})},
    "run-decor":{fields:{name:"decor"},make:(x,y,p)=>({x,...(y!==470&&{y}),name:p.name})},
    "run-spikes":{fields:{w:"width"},opt:["off","on"],make:(x,y,p)=>({x1:x,x2:x+p.w,top:y})},
    "run-crumble":{fields:{w:"width"},make:(x,y,p)=>({x1:x,x2:x+p.w,top:y})},
    "run-mover":{fields:{w:"width",dx:"offset",dy:"offset"},opt:["period"],make:(x,y,p)=>({x1:x,x2:x+p.w,top:y,to:{x:p.dx,top:y+p.dy}})},
    "run-lamp":{fields:{floor:"height"},make:(x,y,p)=>({x,y,floor:p.floor})},
    "run-blade":{fields:{hang:"height",arc:"arc"},opt:["period"],make:(x,y,p)=>({x,floor:y,y:p.hang,arc:p.arc})},
    "edit-chest":{fields:{scraps:"scraps",moon:"moon",gear:"gear",heal:"flag"},make:(x,y,p)=>({x,base:y,loot:{scraps:p.scraps,moon:p.moon,gear:p.gear,heal:p.heal}})},
    "edit-item":{fields:{item:"item",n:"amount"},make:(x,y,p)=>({x,base:y,item:p.item,n:p.n})},
    "edit-gate":{fields:{},ground:true,make:x=>({x})},
    "edit-lever":{fields:{gate:"gateRef"},make:(x,y,p)=>({x,base:y,gate:p.gate})},
    "edit-plate":{fields:{gate:"gateRef"},make:(x,y,p)=>({x,base:y,gate:p.gate})}
  },
  /* 放好以後還能調的欄位：名字是格式檢查用的規則。陷阱沒寫的照零件原本的值 */
  LOOT_KEYS:["scraps","moon","gear","heal"],
  TUNE:{
    "run-spikes":{w:"width",off:"spikeOff",on:"spikeOn"},
    "run-crumble":{w:"width"},
    "run-mover":{w:"width",dx:"offset",dy:"offset",period:"moverPeriod"},
    "run-blade":{arc:"arc",period:"bladePeriod"},
    "run-cache":{scraps:"scraps",moon:"moon",gear:"gear",heal:"flag"},
    "edit-chest":{scraps:"scraps",moon:"moon",gear:"gear",heal:"flag"},
    "edit-item":{item:"item",n:"amount"},
    "edit-lever":{gate:"gateRef"},
    "edit-plate":{gate:"gateRef"}
  },
  /* 只有編輯器和格式檢查用得到（遊戲套用時不用），所以用到才抓 */
  lootRules(){return typeof EditLoot!=="undefined"?EditLoot:require("./js/fields/edit-loot-rules.js").EditLoot},
  gearList(){return typeof GEAR!=="undefined"?GEAR:this.gear||null}, /* 伺服器端由 tools/map-edit/gear-list.cjs 給 */
  build(id,to){
    const kind=this.ADD_THINGS[to.type],made={type:to.type,id,...kind.make(to.x,to.y,to)};
    for(const k of kind.opt||[])if(to[k]!==undefined)made[k]=to[k];
    return made;
  },
  /* 這個東西現在的可調值 */
  values(t){
    const keys=Object.keys(this.TUNE[t?.type]||{});
    if(!keys.length)return {};
    const now={w:t.x2-t.x1,off:t.off??1.4,on:t.on??.9,period:t.period??(t.type==="run-blade"?2.6:2.2),arc:t.arc??20,
      dx:t.to?.x||0,dy:(t.to?.top??t.top)-t.top,item:t.item,n:t.n,gate:t.gate,...(t.loot||(t.type==="run-cache"?this.lootRules().CACHE:{}))};
    return Object.fromEntries(keys.map(k=>[k,now[k]]));
  },
  /* 兩個樣子之間調過哪些值；寶箱內容四樣一起寫 */
  changes(from,to){
    const a=this.values(from),b=this.values(to),out=Object.fromEntries(Object.keys(b).filter(k=>a[k]!==b[k]).map(k=>[k,b[k]]));
    if(this.LOOT_KEYS.some(k=>k in out))for(const k of this.LOOT_KEYS)out[k]=b[k];
    return out;
  },
  /* 把 v 裡的可調值寫到 t 上（t 是這次套用做出來的複本；裡面的物件換新的，不動原本的） */
  tune(t,v){
    for(const k of Object.keys(this.TUNE[t.type]||{})){
      if(v[k]===undefined)continue;
      if(k==="w")t.x2=t.x1+v.w;
      else if(k==="dx")t.to={...t.to,x:v.dx};
      else if(k==="dy")t.to={...t.to,top:t.top+v.dy};
      else if(this.LOOT_KEYS.includes(k))t.loot={...t.loot,[k]:v[k]};
      else t[k]=v[k];
    }
    return t;
  },
  canHide(type){return Object.hasOwn(this.ADD_THINGS,type)&&!/^edit-/.test(type)}, /* 原有的寶箱和關卡機關只移動 */
  waveAt(w){return {x1:w.zone[0],x2:w.zone[1],...(w.y?{y1:w.y[0],y2:w.y[1]}:{})}},
  DECOR:["brazier","candelabra","banner","books","big-gear","sarcophagus"],
  report:[],            /* 最近一次套用時跳過或要再看的項目 */
  _prints:new WeakMap(),
  _orig:new WeakMap(),
  _made:new WeakSet(),  /* 套用時做出來的石台與缺口：下一項的 at 只認原本的，不會搬到剛搬過去的那一座 */
  _from:new WeakMap(),  /* 做出來的那一個是從誰來的：編輯器用它認「腳下這座石台搬到哪了」 */
  originOf(o){return this._from.get(o)??o},
  _src:new WeakMap(),   /* 改過的怪、東西 → {edit:哪一項改的, orig:原本那一個} */
  source(o){return this._src.get(o)||null},
  /* 畫面上的位置：x＝左端或中心，y＝高度那個欄位（沒寫就是地面；吊燈沒寫掛在 210） */
  anchor(t){
    const s=this.spec(t.type),rest=t.type==="run-lamp"?210:typeof s?.rest==="function"?s.rest(t):s?.rest??this.GROUND;
    return {x:t.x??t.x1,y:(s?.y?t[s.y]:undefined)??rest};
  },
  mobAt(m){return {x:m[0],kind:m[1],elite:!!m[2],...(m[3]?.top!==undefined?{top:m[3].top}:{})}},
  shifted(t,dx,dy){
    const n={...t},{y:field,along=[],rise=[]}=this.spec(t.type)||{};
    if(n.x!==undefined)n.x+=dx;
    if(n.x1!==undefined){n.x1+=dx;n.x2+=dx}
    for(const k of along)if(Number.isFinite(n[k]))n[k]+=dx;
    if(dy&&field){
      n[field]=this.anchor(t).y+dy;
      for(const k of rise)if(Number.isFinite(n[k]))n[k]+=dy;
      if(t.to?.top!==undefined)n.to={...t.to,top:t.to.top+dy}; /* 移動台的另一頭跟著上下 */
      if(t.type==="run-blade")n.y=(t.y??24)+dy;               /* 擺錘刀的軸跟著地面，擺幅才不變 */
    }
    return n;
  },
  /* 畫面上的一隻怪或一個東西要變成 next（null＝刪掉／隱藏）。item＝{kind, edit, orig, at, id?, type?} */
  retouch(edits,item,next){
    const keys=["x","y","kind","elite","top"],same=a=>keys.every(k=>a[k]===item.orig?.[k])&&Object.keys(a).every(k=>keys.includes(k)); /* 多了調整值就不算原樣 */
    const head=item.kind==="thing"?{kind:"thing",id:item.id,type:item.type}:{kind:"mob"},gone=item.kind==="thing"?"hide":"delete";
    const i=item.edit?edits.indexOf(item.edit):-1,e=edits[i];
    if(e?.op==="add"){
      if(next){const {off,...active}=e;edits[i]={...active,to:item.kind==="thing"?{...e.to,...next}:next}}
      else if(item.kind==="mob")edits[i]={...e,off:true};
      else edits.splice(i,1);
    }
    else{
      const made=!next?{op:gone,...head,at:item.at}:same(next)?null:{op:"move",...head,at:item.at,to:next};
      if(i<0){if(made)edits.push(made)}else if(made)edits[i]=made;else edits.splice(i,1);
    }
    return edits;
  },

  /* 鐵柵拆掉了（刪除、還原那一項）：接在它上面的拉桿、壓板一起拿掉。就地改 edits */
  dropOrphans(edits){
    const gates=new Set(edits.filter(e=>e.to?.type==="edit-gate").map(e=>e.id));
    for(let i=edits.length-1;i>=0;i--)if(edits[i].to?.gate&&!gates.has(edits[i].to.gate))edits.splice(i,1);
    return edits;
  },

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
      else if(room[field]===undefined&&field!=="pier"&&field!=="savelamp")room[field]=[];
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
  /* 改之前的石台、平台、缺口、東西和怪（檢查用：原本就有的問題不算在修改頭上） */
  original(room){
    const o=this._orig.get(room)||{},raw=f=>f in o?o[f].value:room[f],was=f=>raw(f)||[];
    return {steps:was("steps"),platforms:was("platforms"),gaps:was("gaps"),things:was("things"),foes:was("foes"),
      savelamp:raw("savelamp"),mobs:raw("mobs"),afterMobs:raw("afterMobs"),ambush:raw("ambush"),wave2:raw("wave2")};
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
      if(!Array.isArray(entry?.edits)){out.push({room:key,index:-1,kind:"skipped",reason:"這間的修改讀不懂"});continue}
      if(!Object.prototype.hasOwnProperty.call(rooms,key)){out.push({room:key,index:-1,kind:"skipped",reason:"找不到這間房"});continue}
      const room=rooms[key],stale=this.fingerprint(room)!==entry.base;
      const skipped=this._applyRoom(room,entry.edits);
      for(const item of skipped)out.push({room:key,kind:"skipped",...item});
      if(stale&&!skipped.length)out.push({room:key,index:-1,kind:"stale",reason:"這間後來有變，請再看一次"});
    }
    return this.report=out;
  },
  _applyRoom(room,edits){
    let added=0;
    const blocked=new Set(),skipped=[];
    edits.forEach((e,index)=>{
      const copy=e?.op==="add"?added++:0,w=e?.op==="add"?e.wave:e?.at?.wave;
      const reason=!this._whole(e)?"這一項缺了資料，讀不懂":e.kind==="mob"&&blocked.has(w)?"原本那個出現區沒有套上":this._one(room,e,copy);
      if(reason){
        if(e?.kind==="wave"&&e.op==="add")blocked.add(e.wave);
        skipped.push({index,reason});
      }
    });
    return skipped;
  },
  /* 這一項該有的欄位都在、數字是數字。動手前先看，缺一樣就整項不套：遊戲啟動時不可以因為一條壞掉的修改停住。
     只看「套得下去」，值合不合理由 validate() 管；認不得的種類交給 _one 講 */
  _whole(e){
    const box=v=>v!==null&&typeof v==="object"&&!Array.isArray(v),nums=(o,keys)=>box(o)&&keys.every(k=>Number.isFinite(o[k])),text=v=>typeof v==="string"&&v!=="";
    if(!box(e))return false;
    if(!Object.hasOwn(this.OPS,e.kind)||!this.OPS[e.kind].includes(e.op))return true;
    const spot={wall:["x","top"],step:["x1","x2","top"],gap:["from","to"],wave:["x1","x2"],mob:["x"],thing:["x","y"],lamp:["x","y"]}[e.kind];
    if(e.op!=="delete"&&e.op!=="hide"&&!nums(e.to,spot))return false;
    if(e.op!=="add"&&!nums(e.at,spot))return false;
    if(e.kind==="wall")return text(e.id);
    if(e.kind==="wave")return Number.isInteger(e.wave);
    if(e.kind==="mob"){
      const from=e.op==="add"?e:e.at; /* 第幾波或哪一組 */
      return (from.set!==undefined?text(from.set):Number.isInteger(from.wave))&&(e.op==="delete"||text(e.to.kind))&&(e.op==="add"||text(e.at.kind)&&Number.isInteger(e.at.i))
        &&(e.to?.top===undefined||Number.isFinite(e.to.top));
    }
    if(e.kind!=="thing")return true;
    if(!text(e.id)||!text(e.op==="add"?e.to.type:e.type))return false;
    /* 新東西自己的欄位：規則跟存檔時同一份（寬、終點、內容…），少一個就做不出來 */
    return e.op!=="add"||!Object.hasOwn(this.ADD_THINGS,e.to.type)||Object.keys(this.ADD_THINGS[e.to.type].fields).every(k=>e.to[k]!==undefined&&e.to[k]!==null);
  },
  _one(room,e,addNo){
    if(!this.OPS[e?.kind]?.includes(e.op))return "這一版還不會套用這種修改（"+e?.op+" "+e?.kind+"）";
    if(e.kind==="wall"){
      if((room.things||[]).some(t=>t.id===e.id))return "代號 "+e.id+" 重複了";
      this._touch(room,"things").push({type:"edit-wall",id:e.id,x:e.to.x,top:e.to.top,art:e.to.art});
      this._touch(room,"pier");room.pier=true; /* 石牆的圖要跟著房間先載好 */
      return "";
    }
    if(e.kind==="lamp"){ /* 位置由 savelamp.js 的 saveLampX／saveLampBase 讀 */
      if(room.arena)return "守衛房沒有存檔燈";
      this._touch(room,"savelamp");room.savelamp={x:e.to.x,y:e.to.y};return "";
    }
    if(e.kind==="mob"||e.kind==="thing"||e.kind==="wave")return this._thing(room,e);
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

  /* 怪、寶箱、擺設、陷阱、人。守衛房一律不動；出現區、陷阱、寶箱的新增只有跑圖房。原本的物件一個都不就地改 */
  _thing(room,e){
    const type=e.type??e.to?.type,set=e.set??e.at?.set;
    const free=e.kind==="thing"?this.DRESS.includes(type)||e.op==="move"&&!!this.spec(type):set!==undefined;
    if(room.arena||!free&&!(room.things||[]).some(t=>t.type==="run-course"))return "這間的怪和東西不能在這裡改";
    const list=this._touch(room,"things");
    if(e.kind==="wave"){
      const waves=this._waves(list),w=waves?.[e.wave];
      if(!waves)return "找不到這間的出現區";
      const next={zone:[e.to.x1,e.to.x2],...(e.to.y1!==undefined&&{y:[e.to.y1,e.to.y2]})};
      if(e.op==="add"){
        if(e.wave!==waves.length)return "波次編號已變，請重新放這個出現區";
        waves.push({...next,mobs:[],...(e.off&&{off:true})});return "";
      }
      if(!w||JSON.stringify(this.waveAt(w))!==JSON.stringify(e.at))return "找不到原本的出現區";
      waves[e.wave]={...next,mobs:w.mobs};return "";
    }
    if(e.kind==="mob"){
      const kind=e.op==="delete"?null:e.to.kind;
      if(kind&&!this.MOBS.includes(kind))return "認不得這種怪";
      /* 這間原本沒有的怪種：補進 foes，進房才會先載牠的圖（還原時跟著拿掉） */
      const load=()=>{if(kind&&!(room.foes||[]).includes(kind))this._touch(room,"foes").push(kind)};
      const w=e.op==="add"?e.wave:e.at.wave,mobs=set!==undefined?this._squad(room,set):this._waves(list)?.[w]?.mobs;
      if(!mobs)return set!==undefined?"找不到原本那一組怪":"找不到第 "+(w+1)+" 波";
      if(set!==undefined&&(set!=="mobs"||room.mobWhen)&&(e.op!=="move"||e.to.kind!==e.at.kind))return "這隻怪跟進度連動，只能搬位置";
      if(set==="mobs"&&e.op==="add"&&room.afterMobs)return "這間不能再加怪"; /* 解完謎的怪接著編號，多一隻會錯位 */
      const tuple=(to,old)=>{
        const opt={...old?.[3]};delete opt.top;
        if(to.top!==undefined)opt.top=to.top;
        if(e.off)opt.off=true;else delete opt.off;
        return Object.keys(opt).length?[to.x,to.kind,to.elite,opt]:[to.x,to.kind,to.elite];
      };
      if(e.op==="add"){const made=tuple(e.to);this._made.add(made);this._src.set(made,{edit:e});mobs.push(made);load();return ""}
      const fits=m=>!!m&&!this._made.has(m)&&m[1]===e.at.kind&&Math.abs(m[0]-e.at.x)<=this.NEAR;
      let i=e.at.i;
      if(!fits(mobs[i])){const near=mobs.map((m,n)=>[m,n]).filter(([m])=>fits(m));if(near.length!==1)return "找不到原本那一隻怪";i=near[0][1]}
      if(set!==undefined&&(set!=="mobs"||room.mobWhen)&&e.to.elite!==!!mobs[i][2])return "這隻怪只能搬位置";
      const old=mobs[i],made=e.op==="delete"?[old[0],old[1],!!old[2],{...old[3],off:true}]:tuple(e.to,old);
      this._made.add(made);this._src.set(made,{edit:e,orig:old});mobs[i]=made;load();return "";
    }
    if(e.op==="add"){
      if(list.some(t=>t.id===e.id))return "代號 "+e.id+" 重複了";
      if(!Object.hasOwn(this.ADD_THINGS,e.to.type))return "這種東西不能新增";
      const made=this.build(e.id,e.to);
      this._made.add(made);this._src.set(made,{edit:e});list.push(made);return "";
    }
    const i=list.findIndex(t=>t.id===e.id&&t.type===e.type),old=list[i],a=old&&this.anchor(old);
    if(!old||Math.abs(a.x-e.at.x)>this.NEAR||Math.abs(a.y-e.at.y)>this.NEAR)return "找不到原本那一個東西";
    if(e.op==="hide"){list.splice(i,1);return ""}
    if(old.flag&&this.LOOT_KEYS.some(k=>k in e.to))return "這個寶箱跟主線連動，內容不能改";
    const dy=e.to.y-a.y,made=this.tune(this.shifted(old,e.to.x-a.x,Math.abs(dy)<1?0:dy),e.to); /* 修改裡只記整數：差不到 1＝沒有上下搬 */
    this._made.add(made);this._src.set(made,{edit:e,orig:old});list[i]=made;return "";
  },

  /* 一組怪的清單（已經是複本，可以改）；沒有那一組回 null */
  _squad(room,set){
    const own=(box,key)=>{if(!this._made.has(box[key])){box[key]=[...box[key]];this._made.add(box[key])}return box[key]};
    if(set==="mobs"||set==="wave2")return room[set]?.length?this._touch(room,set):null;
    if(set.startsWith("thing:")){
      const list=this._touch(room,"things"),i=list.findIndex(t=>t.id===set.slice(6)&&t.type!=="run-course"&&Array.isArray(t.mobs));
      if(i<0)return null;
      if(!this._made.has(list[i].mobs))list[i]={...list[i]};
      return own(list[i],"mobs");
    }
    const [field,key]=this.SQUADS[set]||[];
    if(!field||!room[field]?.[key])return null;
    this._touch(room,field);
    if(!this._made.has(room[field])){room[field]={...room[field]};this._made.add(room[field])}
    return own(room[field],key);
  },

  _waves(list){
    const i=list.findIndex(t=>t.type==="run-course"),course=list[i];
    if(!course?.waves)return null;
    if(!this._made.has(course)){
      list[i]={...course,waves:course.waves.map(w=>({...w,mobs:[...w.mobs]}))};
      this._made.add(list[i]);
    }
    return list[i].waves;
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
    const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),top=o=>!own(o,"top")||Y(o.top);
    const WAVE=v=>int(v,0,15),ID=(v,re)=>typeof v==="string"&&re.test(v),NEW=/^edit-[a-z0-9-]{1,32}$/,OLD=/^[A-Za-z0-9_-]{1,40}$/;
    const spot=o=>plain(o)&&only(o,["x","y"])&&X(o.x)&&Y(o.y);
    const mobTo=o=>plain(o)&&only(o,["x","kind","elite",...(own(o,"top")?["top"]:[])])
      &&X(o.x)&&this.MOBS.includes(o.kind)&&typeof o.elite==="boolean"&&top(o);
    const SET=v=>ID(v,/^(mobs|after|ambush|ambush2|wave2|thing:[A-Za-z0-9_-]{1,40})$/);
    const mobAt=o=>plain(o)&&(own(o,"set")?only(o,["set","i","x","kind"])&&SET(o.set):only(o,["wave","i","x","kind"])&&WAVE(o.wave))&&int(o.i,0,99)&&X(o.x)&&this.MOBS.includes(o.kind);
    const tenth=(lo,hi)=>v=>typeof v==="number"&&v>=lo&&v<=hi&&Math.round(v*10)/10===v; /* 秒數只到小數一位 */
    const extra={decor:v=>this.DECOR.includes(v),width:v=>int(v,20,400),offset:v=>int(v,-400,400),height:Y,arc:v=>int(v,1,45),
      spikeOff:tenth(.8,4),spikeOn:tenth(.4,2.5),moverPeriod:tenth(1,8),bladePeriod:tenth(1.6,5),
      flag:v=>typeof v==="boolean",scraps:v=>int(v,0,this.lootRules().SCRAPS),moon:v=>int(v,0,this.lootRules().MOON),
      gear:v=>this.lootRules().gearOk(v,this.gearList()),item:v=>typeof v==="string"&&Object.hasOwn(this.lootRules().ITEMS,v),amount:v=>int(v,1,10),
      gateRef:v=>typeof v==="string"&&/^edit-gate-[a-z0-9-]{1,20}$/.test(v)};
    /* 寶箱和道具整體要說得通（至少放一樣、數量在那一種的範圍內） */
    const filled=(o,type)=>type==="edit-item"?this.lootRules().itemOk(o.item,o.n):type!=="edit-chest"&&type!=="run-cache"||this.lootRules().lootOk(o,this.gearList());
    const newThing=o=>{
      if(!plain(o)||typeof o.type!=="string"||!Object.hasOwn(this.ADD_THINGS,o.type)||!X(o.x)||!Y(o.y))return false;
      const {fields,opt=[],ground}=this.ADD_THINGS[o.type],extras=opt.filter(k=>own(o,k));
      return (!ground||o.y===this.GROUND)&&only(o,["type","x","y",...Object.keys(fields),...extras])&&Object.entries(fields).every(([key,rule])=>extra[rule](o[key]))
        &&extras.every(k=>extra[this.TUNE[o.type][k]](o[k]))&&filled(o,o.type);
    };
    /* 原有東西改後的樣子：位置，加上這一種能調的欄位 */
    const movedTo=(o,type)=>{
      if(!plain(o)||!X(o.x)||!Y(o.y)||!this.spec(type).y&&o.y!==this.GROUND)return false; /* 只立在地面的不能搬高 */
      const rules=own(this.TUNE,type)?this.TUNE[type]:{},more=Object.keys(o).filter(k=>k!=="x"&&k!=="y");
      return more.every(k=>own(rules,k)&&extra[rules[k]](o[k]))&&(type!=="run-cache"||!more.length||filled(o,type));
    };
    const waveRange=o=>plain(o)&&only(o,["x1","x2",...(own(o,"y1")||own(o,"y2")?["y1","y2"]:[])])
      &&X(o.x1)&&X(o.x2)&&o.x2>o.x1&&(!own(o,"y1")||Y(o.y1)&&Y(o.y2)&&o.y2>o.y1);
    if(!plain(data))return ["檔案裡的內容讀不出來"];
    const keys=Object.keys(data),claimed=new Set(); /* 新寶箱、道具的代號記在存檔裡，全城不能重複 */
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
        const fields=e.kind==="wave"?["op","kind","wave","to",...(e.op==="move"?["at"]:own(e,"off")?["off"]:[])]:e.kind==="thing"?{add:["op","kind","id","to"],move:["op","kind","id","type","at","to"],hide:["op","kind","id","type","at"]}[e.op]
          :{add:{wall:["op","kind","id","to"],mob:["op","kind",own(e,"set")?"set":"wave","to",...(own(e,"off")?["off"]:[])]}[e.kind]||["op","kind","to"],move:["op","kind","at","to"],delete:["op","kind","at"]}[e.op];
        if(!only(e,fields)){errs.push(what+"：資料多了或少了東西");return}
        if(e.kind==="lamp"){
          if(!spot(e.at)||!spot(e.to)||ids.has("lamp"))errs.push(what+"：存檔燈的位置不合理，或搬了兩次");
          ids.add("lamp");return;
        }
        if(e.kind==="wave"){
          if(!WAVE(e.wave)||!waveRange(e.to)||e.op==="move"&&!waveRange(e.at)||own(e,"off")&&e.off!==true)errs.push(what+"：出現區的位置不合理");
          return;
        }
        if(e.kind==="mob"){
          if(e.op==="add"&&(!(own(e,"set")?e.set==="mobs":WAVE(e.wave))||own(e,"off")&&e.off!==true))errs.push(what+"：第幾波不對");
          if(e.op!=="add"&&!mobAt(e.at))errs.push(what+"：認不出原本是哪一隻");
          const fixed=own(e.at||{},"set")&&e.at.set!=="mobs"; /* 伏擊、解謎後的怪只能搬位置 */
          if(fixed&&(e.op==="delete"||e.to?.kind!==e.at.kind))errs.push(what+"：這隻怪只能搬位置");
          if(e.op!=="delete"&&!mobTo(e.to))errs.push(what+"：改後的位置或怪種不合理");
          return;
        }
        if(e.kind==="thing"){
          if(e.op==="add"){
            const saved=plain(e.to)&&(e.to.type==="edit-chest"||e.to.type==="edit-item");
            if(!ID(e.id,saved?new RegExp("^"+e.to.type+"-[a-z0-9]{1,12}$"):NEW)||ids.has(e.id)||saved&&claimed.has(e.id))errs.push(what+"：編號不對");
            if(!newThing(e.to))errs.push(what+"：這種東西不能新增，或位置、內容不合理");
            ids.add(e.id);if(saved)claimed.add(e.id);return;
          }
          if(!ID(e.id,OLD)||typeof e.type!=="string"||!this.spec(e.type)||/^edit-/.test(e.type)||e.op==="hide"&&!this.canHide(e.type))errs.push(what+"：這個東西不能這樣改");
          if(!spot(e.at))errs.push(what+"：原本的位置或大小不合理");
          if(e.op==="move"&&this.spec(e.type)&&!movedTo(e.to,e.type))errs.push(what+"：改後的位置、大小或內容不合理");
          return;
        }
        for(const f of ["at","to"])if(fields.includes(f)&&!(plain(e[f])&&shape[e.kind](e[f])))errs.push(what+"："+(f==="at"?"原本":"改後")+"的位置或大小不合理");
        if(e.kind==="wall"){
          if(typeof e.id!=="string"||!/^edit-[a-z0-9-]{1,32}$/.test(e.id))errs.push(what+"：牆的編號不對");
          else if(ids.has(e.id))errs.push(what+"：有兩面牆的編號一樣");
          ids.add(e.id);
        }
      });
      /* 拉桿、壓板指的鐵柵一定要是同一間新增的那幾扇 */
      const gates=new Set(entry.edits.filter(e=>e?.kind==="thing"&&e.op==="add"&&e.to?.type==="edit-gate").map(e=>e.id));
      entry.edits.forEach((e,i)=>{
        if(e?.kind==="thing"&&e.op==="add"&&/^edit-(lever|plate)$/.test(e.to?.type)&&!gates.has(e.to.gate))errs.push(name+"第 "+(i+1)+" 項：接的鐵柵不在這間");
      });
    }
    return errs;
  },
  /* 固定的排法：房號照字母、欄位照固定順序，同樣的內容一定產生同樣的文字 */
  serialize(data){
    const ORDER=["op","kind","id","type","set","wave","at","to","off"],INNER=["type","name","set","wave","i","x","y","x1","x2","from","to","top","art","kind","elite","y1","y2","w","dx","dy","floor","hang","arc","off","on","period","item","n","scraps","moon","gear","heal","gate"];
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
