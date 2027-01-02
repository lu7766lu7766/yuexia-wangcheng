/* 跑圖房的「怪・寶箱・陷阱」：在遊戲畫面上標出每一波的怪、出現區和房裡的東西，用滑鼠拖、加、拿掉。
   只由本機伺服器插進首頁（server.cjs）。鏡頭和座標換算借用 drag.js 的；兩個工具一次只開一個。
   怪只能「標成不出現」，不抽掉（重生編號不能錯位）；陷阱和寶箱只改位置。 */
(function(root){
"use strict";
const GROUND=470,SNAP=10,PULL=14,ON=50,EDGE=60,SCROLL=700;
const COLORS=["#6fd1ff","#ffb05c","#c79bff","#7ee08a","#ff8fb1","#e8e36a"];
const DECOR_NAME={brazier:"火盆",candelabra:"燭台",banner:"旗子",books:"書堆","big-gear":"大齒輪",sarcophagus:"石棺"};
const round=v=>Math.round(v/SNAP)*SNAP;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const esc=v=>String(v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const airborne=kind=>MapCheck.AIRBORNE.test(kind);
const mobName=kind=>MapCheck.MOB_NAME[kind]||"怪";
const thingName=(type,name,t)=>type==="run-decor"?DECOR_NAME[name]||"擺設":(typeof MapEdits!=="undefined"&&(t?MapEdits.look(t):MapEdits.spec(type))?.name)||(typeof MapLocked!=="undefined"&&MapLocked.NAME[type])||MapCheck.nameOf(type);
/* 鐵柵用代號尾巴的號碼認：鐵柵 1、鐵柵 2 */
const gateName=id=>"鐵柵 "+String(id).split("-").pop();
/* 怪在畫面上的位置：走路的看腳，會飛的看中心（沒寫高度＝遊戲預設的高度） */
const diver=kind=>kind==="merman"; /* 魚人不用站地面（坑裡也行），但人在地面高度，框照走路的畫 */
const mobY=m=>m.top??(!airborne(m.kind)||diver(m.kind)?GROUND:m.kind==="spider"?132:m.kind==="portrait"?GROUND-28:GROUND-118);
const mobBox=m=>{const y=mobY(m);return airborne(m.kind)&&!diver(m.kind)?{x1:m.x-26,x2:m.x+26,y1:y-30,y2:y+30}:{x1:m.x-26,x2:m.x+26,y1:y-68,y2:y}};
function thingBox(t){
  const a=MapEdits.anchor(t),y=a.y;
  if(t.type==="run-spikes")return {x1:t.x1,x2:t.x2,y1:y-30,y2:y+6};
  if(t.type==="run-crumble"||t.type==="run-mover")return {x1:t.x1,x2:t.x2,y1:y-4,y2:y+28};
  if(t.type==="run-blade"){const bob=y-48;return {x1:t.x-34,x2:t.x+34,y1:bob-34,y2:bob+34}}
  if(t.type==="run-lamp")return {x1:t.x-44,x2:t.x+44,y1:y-70,y2:y+6};
  if(t.type==="edit-item")return {x1:t.x-22,x2:t.x+22,y1:y-62,y2:y};
  if(t.type==="edit-gate")return {x1:t.x-26,x2:t.x+26,y1:y-280,y2:y};
  if(t.type==="edit-lever")return {x1:t.x-30,x2:t.x+30,y1:y-112,y2:y};
  if(t.type==="edit-plate")return {x1:t.x-45,x2:t.x+45,y1:y-32,y2:y+4};
  if(t.type==="run-decor"&&t.name==="banner")return {x1:t.x-24,x2:t.x+24,y1:y,y2:y+90};
  if(t.type==="candle")return {x1:t.x-18,x2:t.x+18,y1:y-64,y2:y};
  const {size,box}=MapEdits.look(t)||{};
  if(box)return {x1:t.x+box[0],x2:t.x+box[2],y1:box[1],y2:box[3]}; /* 掛著、垂下來的：照真的畫出來的位置 */
  if(size)return {x1:(t.x1??t.x)-size[0],x2:(t.x2??t.x)+size[0],y1:y-size[1],y2:y+size[2]};
  if(t.type==="run-decor")return {x1:t.x-30,x2:t.x+30,y1:y-84,y2:y};
  return {x1:t.x-36,x2:t.x+36,y1:y-66,y2:y};
}
/* 擺設是哪一種：修改裡只有代號，回那間房原本的資料查 */
function sourceOf(e,key){
  try{return MapEdits.original(ZONES.rooms[key]).things.find(t=>t.id===e.id&&t.type===e.type)}catch(err){return undefined}
}
/* 清單上要講出來的設定：寶箱裡有什麼、機關調成多少 */
const SETTING={w:"寬",off:"縮回秒數",on:"伸出秒數",dx:"終點左右",dy:"終點上下",period:"一趟秒數",arc:"擺幅",n:"數量"};
function settings(to){
  const out=Object.keys(SETTING).filter(k=>k in to).map(k=>SETTING[k]+" "+to[k]);
  if(to.gate)out.push("開"+gateName(to.gate));
  if("gear" in to&&typeof EditLoot!=="undefined"&&typeof GEAR!=="undefined")out.unshift("裡面："+EditLoot.words(to,GEAR,r=>GEAR_RARE[r].name));
  return out.length?"（"+out.join("、")+"）":"";
}
const SQUAD={mobs:"進房就在的",after:"解完謎才出現的"};
/* 清單上的一行（key＝哪一間）；不是怪或東西就回 undefined（讓石台那一邊去講） */
function describe(e,key){
  if(e?.kind!=="mob"&&e?.kind!=="thing")return undefined;
  try{
    const height=y=>y===undefined||y===GROUND?"":" 高 "+(GROUND-y); /* 地面上的不寫高度 */
    if(e.kind==="mob"){
      const one=m=>mobName(m.kind)+(m.elite?"（菁英）":"")+" x="+m.x+height(m.top);
      if(e.op==="add")return (e.set!==undefined?"加一隻 ":"第 "+(e.wave+1)+" 波加一隻 ")+one(e.to)+(e.off?"（不出現）":"");
      const head=(e.at.set!==undefined?SQUAD[e.at.set]||"伏擊的":"第 "+(e.at.wave+1)+" 波的")+mobName(e.at.kind)+"（原本 x="+e.at.x+"）";
      return e.op==="delete"?head+"不出現":head+" → "+one(e.to);
    }
    if(e.op==="add"){
      const named=e.to.type==="edit-item"&&typeof EditLoot!=="undefined"?EditLoot.ITEMS[e.to.item].name:e.to.type==="edit-gate"?gateName(e.id):thingName(e.to.type,e.to.name);
      return "新增"+named+"　x="+e.to.x+height(e.to.y)+settings(e.to);
    }
    const was=sourceOf(e,key),name=thingName(e.type,was?.name,was);
    if(e.op==="hide")return "隱藏"+name+"　x="+e.at.x;
    const stayed=e.to.x===e.at.x&&e.to.y===e.at.y;
    return (stayed?"調整"+name+"　x="+e.at.x+height(e.at.y):"搬動"+name+"　x="+e.at.x+height(e.at.y)+" → x="+e.to.x+height(e.to.y))+settings(e.to);
  }catch(err){return "認不得的修改"}
}

if(typeof module!=="undefined"&&module.exports)module.exports={describe};
if(!root.document)return;

/* 拖到一半時按鍵不可以讓主角動；Esc＝放棄。要在模組一載入就接（排在遊戲前面） */
let live=null;
for(const type of ["keydown","keyup","keypress"])addEventListener(type,e=>live?.key(type,e),true);

const CSS=`
#me-thing-layer{position:fixed;z-index:55;touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden}
#me-thing-layer svg{display:block;width:100%;height:100%}
#me-thing-layer rect,#me-thing-layer path,#me-thing-layer line{vector-effect:non-scaling-stroke}
#me-thing-layer .zone{fill-opacity:.55;stroke:#05060f;stroke-width:1}
#me-thing-layer .floor{fill-opacity:.07;stroke-opacity:.6;stroke-width:1.5;stroke-dasharray:8 6}
#me-thing-layer .mob{fill:rgba(9,11,22,.55);stroke-width:2.5}
#me-thing-layer .off{stroke-dasharray:5 5;fill:rgba(9,11,22,.3);opacity:.6}
#me-thing-layer .thing{fill:rgba(233,226,207,.12);stroke:#e9e2cf;stroke-width:1.5}
#me-thing-layer .ghost{fill:none;stroke:#e9e2cf;stroke-width:1.5;stroke-dasharray:6 5;opacity:.8}
#me-thing-layer .hover{stroke:#ffe3a0;stroke-width:3.5;fill:rgba(255,227,160,.24)}
#me-thing-layer .sel{stroke:#ffd76a;stroke-width:5;fill:rgba(255,215,106,.34)}
#me-thing-layer text{font:700 17px "Noto Sans TC","PingFang TC",sans-serif;fill:#fff3cf;stroke:#05060f;stroke-width:5px;paint-order:stroke;text-anchor:middle}
#me-thing-layer text.zonename{font-size:15px}
#me-onudge{margin:2px 0;padding:2px 8px;text-align:center;border:1px dashed #6d5a2a;border-radius:3px;cursor:pointer;color:#b9b6c4}
#mapedit #me-onudge:focus{color:#fff3cf;background:rgba(214,170,92,.2);border-style:solid;outline:2px solid #ffe3a0;outline-offset:1px}
#me-okinds,#me-choose{display:flex;flex-wrap:wrap;gap:2px}
#mapedit #me-okinds button,#mapedit #me-choose button{flex:1 1 30%;min-height:28px!important}
#me-mobsum{margin:2px 0}
`;
const HTML=`
<button id="me-thingtoggle" class="me-wide">怪・寶箱・陷阱</button>
<div id="me-thingbox" hidden>
 <small class="mut">拖它就能搬，拖空白處＝移動畫面。下面的彩色長條是每一波的出現區：主角走到那裡，同顏色的怪才出來。</small>
 <div id="me-mobsum"></div>
 <div class="me-row"><button id="me-newmob">＋ 怪</button><button id="me-newcandle">＋ 蠟燭</button><button id="me-newdecor">＋ 擺設</button></div>
 <div id="me-choose" hidden></div>
 <div id="me-opick" hidden>
  <div id="me-oinfo"></div>
  <div id="me-onudge" tabindex="0"></div>
  <div class="me-row"><button id="me-oleft">◀ 左移</button><button id="me-oright">右移 ▶</button></div>
  <div class="me-row"><button id="me-oup">▲ 上移</button><button id="me-odown">▼ 下移</button></div>
  <button id="me-odelete" class="me-wide"></button>
  <small class="mut" id="me-okind-title">換成別種怪：</small>
  <div id="me-okinds"></div>
  <button id="me-oelite" class="me-wide"></button>
 </div>
</div>
`;

root.MapThings=function(api,stage){
  const style=document.createElement("style");style.textContent=CSS;document.head.append(style);
  const layer=document.createElement("div");layer.id="me-thing-layer";layer.hidden=true;
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("preserveAspectRatio","none");
  layer.append(svg);document.body.append(layer);
  let box=null,sel=null,hover=null,drag=null,choosing="",drawn="",last=0,pointer={x:0,y:0};
  let focus=null;
  const $=id=>box.querySelector("#"+id);
  const scene=()=>battleScene;
  const isRun=room=>!!room&&!room.arena&&(room.things||[]).some(t=>t.type==="run-course");
  const on=()=>api.prefs.things&&isRun(api.room());
  const width=()=>api.room()?.width||1170;
  const rise=()=>api.room()?.rise||0;
  const course=()=>api.room().things.find(t=>t.type==="run-course");
  const waves=()=>course()?.waves||[];
  const steps=()=>[...(api.room().steps||[]),...(api.room().platforms||[])];
  const surfaces=x=>[...new Set([GROUND,...steps().filter(p=>p.when===undefined&&x>=p.x1&&x<=p.x2).map(p=>p.top)])].sort((a,b)=>a-b);

  /* ---------- 這間房裡有什麼 ---------- */
  function items(){
    if(!api.room())return [];
    const mobs=waves().flatMap((w,wave)=>w.off?[]:w.mobs.map((tuple,i)=>{
      const m=MapEdits.mobAt(tuple),src=MapEdits.source(tuple);
      return {kind:"mob",key:"m:"+wave+":"+i,wave,i,m,off:!!tuple[3]?.off,edit:src?.edit,
        orig:src?.edit?.op==="add"?undefined:MapEdits.mobAt(src?.orig||tuple),at:src?.edit?.at||{wave,i,x:m.x,kind:m.kind}};
    }));
    const things=api.room().things.filter(t=>Object.prototype.hasOwnProperty.call(MapEdits.THINGS,t.type)&&t.id&&Number.isFinite(t.x??t.x1)).map(t=>{
      const src=MapEdits.source(t),added=src?.edit?.op==="add";
      return {kind:"thing",key:"t:"+t.id,id:t.id,type:t.type,t,edit:src?.edit,orig:added?undefined:MapEdits.anchor(src?.orig||t),at:src?.edit?.at||MapEdits.anchor(t)};
    });
    return [...things,...mobs];
  }
  const boxOf=item=>item.kind==="mob"?mobBox(item.m):thingBox(item.t);
  const nameOf=item=>item.kind==="mob"?mobName(item.m.kind):thingName(item.type,item.t.name,item.t);
  const find=key=>items().find(i=>i.key===key);
  const selected=()=>sel&&sel.room===api.key()?find(sel.key)||null:null;
  const added=item=>item.edit?.op==="add";

  /* ---------- 搬：算出新的樣子 ---------- */
  /* grid＝用滑鼠拖的時候吸到 10 的倍數；按鈕和方向鍵就是剛好移 10 */
  function movedMob(item,dx,dy,grid){
    const m=item.m,next={...m},snap=grid?round:v=>v;
    if(Math.abs(dx)>=SNAP/2)next.x=clamp(snap(m.x+dx),40,width()-40);
    if(Math.abs(dy)>=SNAP){
      const want=mobY(m)+dy;
      if(airborne(m.kind))next.top=clamp(snap(want),80-rise(),GROUND-30);
      else{ /* 走路的吸到最近的地面或石台；附近沒有就留在半空，檢查會標紅 */
        const near=surfaces(next.x).filter(s=>Math.abs(s-want)<=ON).sort((a,b)=>Math.abs(a-want)-Math.abs(b-want))[0];
        const top=near??clamp(snap(want),SNAP-rise(),GROUND);
        if(top===GROUND)delete next.top;else next.top=top;
      }
    }
    return next;
  }
  function movedThing(item,dx,dy,grid){
    const t=item.t,a=MapEdits.anchor(t),to={...a},snap=grid?round:v=>v;
    if(Math.abs(dx)>=SNAP/2){
      const end=t.type==="run-mover"?t.to?.x||0:0;
      if(t.x1!==undefined){const w=t.x2-t.x1;to.x=clamp(snap(a.x+dx),Math.max(0,-end),width()-w-Math.max(0,end))}
      else to.x=clamp(snap(a.x+dx),20,width()-20);
    }
    if(Math.abs(dy)>=SNAP/2){
      const want=a.y+dy,near=steps().map(p=>p.top).concat(GROUND).find(s=>Math.abs(s-want)<=PULL);
      to.y=t.type==="edit-gate"?GROUND:t.type==="run-lamp"?clamp(snap(want),80-rise(),GROUND-40):clamp(near??snap(want),SNAP-rise(),GROUND);
    }
    return to;
  }
  const moved=(item,dx,dy,grid)=>item.kind==="mob"?movedMob(item,dx,dy,grid):movedThing(item,dx,dy,grid);
  /* 拖的時候先畫出來的樣子（資料還沒動） */
  const preview=(item,next)=>item.kind==="mob"?{...item,m:next}:{...item,t:MapEdits.shifted(item.t,next.x-MapEdits.anchor(item.t).x,next.y-MapEdits.anchor(item.t).y)};

  /* next＝null：怪標成不出現／自己加的拿掉／擺設隱藏 */
  function change(item,next){
    api.change(api.key(),edits=>MapEdits.retouch(edits,item,next));
  }
  function update(item,next){
    const now=item.kind==="mob"?item.m:MapEdits.anchor(item.t);
    if(next&&!item.off&&JSON.stringify(next)===JSON.stringify(now))return;
    change(item,next);
  }
  function nudge(dx,dy){
    const item=selected();if(!item||api.busy()||item.off)return;
    if(item.kind==="mob"&&dy&&!airborne(item.m.kind)){ /* 走路的上下：跳到上一層／下一層 */
      const all=surfaces(item.m.x),y=mobY(item.m),to=dy<0?all.filter(s=>s<y).pop():all.find(s=>s>y);
      if(to===undefined){api.say(dy<0?"上面沒有石台可以站。":"已經在最下面了。",true);return}
      const next={...item.m};if(to===GROUND)delete next.top;else next.top=to;
      return update(item,next);
    }
    update(item,moved(item,dx,dy));
  }
  function remove(){
    const item=selected();if(!item||api.busy())return;
    if(item.off)return change(item,item.orig||item.m); /* 放回來 */
    if(item.kind==="thing"&&!added(item)&&!MapEdits.canHide(item.type))return;
    if(added(item)||item.kind==="thing")sel=null;
    change(item,null);
  }
  function setKind(kind){
    const item=selected();if(!item||item.kind!=="mob"||item.off||item.m.kind===kind)return;
    const next={...item.m,kind};
    if(airborne(kind)!==airborne(item.m.kind))delete next.top; /* 走的換飛的：高度的意思不一樣 */
    update(item,next);
  }
  function toggleElite(){const item=selected();if(item?.kind==="mob"&&!item.off)update(item,{...item.m,elite:!item.m.elite})}

  /* ---------- 新增 ---------- */
  function spot(){
    const h=scene().hero,face=scene().face||1;
    return {x:clamp(round(h.x+face*140),40,width()-40),foot:Math.min(GROUND,h.body.bottom)};
  }
  function select(key){api.deselectWall();choosing="";sel={room:api.key(),key}}
  /* 新的怪放哪裡：跟同一波的夥伴同一層、離出現區兩頭都超過 200（不然走進來時不會出現）、腳下有地、不疊在別隻身上 */
  function place(wave,kind){
    const w=waves()[wave],mates=w.mobs.filter(m=>!m[3]?.off),near=MapCheck.PACK.near+20,W=width();
    const top=mates.find(m=>!airborne(m[1]))?.[3]?.top??GROUND,gaps=api.room().gaps||[],mid=mates.length?mates.reduce((n,m)=>n+m[0],0)/mates.length:W/2;
    const ok=x=>x>=60&&x<=W-60&&(x<=w.zone[0]-near||x>=w.zone[1]+near)&&!mates.some(m=>Math.abs(m[0]-x)<50)&&
      (airborne(kind)||(top===GROUND?!gaps.some(g=>x>g.from-30&&x<g.to+30):steps().some(p=>p.top===top&&x>=p.x1+30&&x<=p.x2-30)));
    let best;for(let x=60;x<=W-60;x+=10)if(ok(x)&&(best===undefined||Math.abs(x-mid)<Math.abs(best-mid)))best=x;
    if(best!==undefined)return {x:best,...(!airborne(kind)&&top!==GROUND&&{top})};
    const {x,foot}=spot(),at=surfaces(x).find(s=>s>=foot-20)??GROUND; /* 找不到好位置就放在人旁邊，檢查會提醒 */
    return {x,...(!airborne(kind)&&at!==GROUND&&{top:at})};
  }
  function addMob(wave){
    const foes=api.room().foes||[],kind=foes.find(k=>!airborne(k))||foes[0];if(!kind||!waves()[wave])return;
    const to={kind,elite:false,...place(wave,kind)};
    focus={x:to.x,y:to.top??GROUND}; /* 重進房間以後，畫面帶到新的怪那邊 */
    select("m:"+wave+":"+waves()[wave].mobs.length);
    api.change(api.key(),edits=>edits.push({op:"add",kind:"mob",wave,to}));
    api.render();$("me-onudge").focus({preventScroll:true});
  }
  function addThing(type,name){
    const {x,foot}=spot(),used=new Set(api.room().things.map(t=>t.id)),stem=type==="candle"?"edit-candle-":"edit-decor-";
    let n=1;while(used.has(stem+n))n++;
    const id=stem+n,y=clamp(round(name==="banner"?foot-150:foot),SNAP-rise(),GROUND);
    stage.release();select("t:"+id);
    api.change(api.key(),edits=>edits.push({op:"add",kind:"thing",id,to:{type,x,y:type==="candle"?Math.round(foot):y,...(name?{name}:{})}}));
    api.render();$("me-onudge").focus({preventScroll:true});
  }

  /* ---------- 滑鼠 ---------- */
  function hit(p){
    const inside=item=>{const b=boxOf(item);return p.x>=b.x1-6&&p.x<=b.x2+6&&p.y>=b.y1-6&&p.y<=b.y2+6};
    const now=selected();
    if(now&&inside(now))return {type:"item",item:now};
    const all=items(),item=[...all].reverse().find(inside); /* 後畫的在上面：怪蓋在東西上 */
    if(item)return {type:"item",item};
    const wall=(api.room().things||[]).find(t=>t.type==="edit-wall"&&Math.abs(p.x-t.x)<=26&&p.y>=(t.top||0-rise())&&p.y<=GROUND+4);
    return wall?{type:"wall",id:wall.id}:{type:"pan"};
  }
  function move(){
    if(!drag)return;
    if(drag.type==="pan"){
      const r=stage.canvas().getBoundingClientRect(),s=scene().scale;
      stage.scrollTo(drag.scroll-(pointer.x-drag.x)*s.width/r.width,drag.scrollY-(pointer.y-drag.y)*s.height/r.height);
      return;
    }
    if(!drag.moved&&Math.hypot(pointer.x-drag.x,pointer.y-drag.y)<4)return;
    drag.moved=true;
    const p=stage.world(pointer);
    drag.next=moved(drag.item,p.x-drag.from.x,p.y-drag.from.y,true);
  }
  layer.addEventListener("pointerdown",e=>{
    if(e.button!==0||api.busy()||drag)return;
    pointer={x:e.clientX,y:e.clientY};
    const h=hit(stage.world(pointer));
    if(h.type==="wall"){sel=null;api.selectWall(h.id);return}
    layer.setPointerCapture(e.pointerId);
    api.deselectWall();choosing="";
    const c=stage.cam();
    if(h.type==="pan"){sel=null;drag={type:"pan",x:e.clientX,y:e.clientY,scroll:c.scrollX,scrollY:c.scrollY,id:e.pointerId};layer.style.cursor="grabbing";api.render();return}
    sel={room:api.key(),key:h.item.key};
    drag={type:"item",item:h.item,from:stage.world(pointer),x:e.clientX,y:e.clientY,next:null,moved:false,scrolled:false,free:!stage.held(),id:e.pointerId,room:api.key()};
    stage.hold(); /* 拖的時候畫面不跟著主角晃 */
    api.render();
  });
  layer.addEventListener("pointermove",e=>{
    pointer={x:e.clientX,y:e.clientY};
    if(drag){move();return}
    if(api.busy())return;
    const h=hit(stage.world(pointer));hover=h.type==="item"?h.item.key:null;
    layer.style.cursor=h.type==="pan"?"grab":h.type==="wall"?"pointer":h.item.off?"pointer":"move";
  });
  const unfreeze=d=>{if(d.type==="item"&&d.free&&!d.scrolled)stage.release()};
  layer.addEventListener("pointerup",e=>{
    if(!drag||e.pointerId!==drag.id)return;
    pointer={x:e.clientX,y:e.clientY};move();
    const d=drag;drag=null;layer.style.cursor="grab";
    if(d.type==="pan")return;
    unfreeze(d);
    if(d.room===api.key()&&d.next&&!d.item.off)update(d.item,d.next);
    api.render();$("me-onudge").focus({preventScroll:true});
  });
  const cancel=()=>{if(drag){try{layer.releasePointerCapture(drag.id)}catch(e){}unfreeze(drag)}drag=null};
  layer.addEventListener("pointercancel",cancel);
  layer.addEventListener("pointerleave",()=>{if(!drag)hover=null});
  for(const type of ["pointerdown","pointerup","mousedown","mouseup","click","dblclick","touchstart","touchend","contextmenu","wheel"])
    layer.addEventListener(type,e=>{e.stopPropagation();if(type==="contextmenu"||type==="mousedown")e.preventDefault()},{passive:false});

  /* ---------- 畫 ---------- */
  const rect=(cls,b,extra="")=>'<rect class="'+cls+'" x="'+b.x1+'" y="'+b.y1+'" width="'+Math.max(0,b.x2-b.x1)+'" height="'+Math.max(0,b.y2-b.y1)+'" rx="3"'+extra+"/>";
  const text=(x,y,words,cls="")=>'<text'+(cls?' class="'+cls+'"':"")+' x="'+x+'" y="'+y+'">'+esc(words)+"</text>";
  const color=w=>COLORS[w%COLORS.length];
  function zones(){
    let out="";
    waves().forEach((w,i)=>{
      if(w.off)return;
      const [x1,x2]=w.zone,c=color(i),low=GROUND+8+(i%3)*20,row=w.y?Math.min(w.y[1]-18,low):low; /* 多層的房間：長條畫在那一層 */
      if(w.y)out+=rect("floor",{x1,x2,y1:w.y[0],y2:w.y[1]},' fill="'+c+'" stroke="'+c+'"');
      out+=rect("zone",{x1,x2,y1:row,y2:row+17},' fill="'+c+'"')+text((x1+x2)/2,row+14,"第 "+(i+1)+" 波出現區","zonename");
    });
    return out;
  }
  /* 移動台的另一頭、擺錘的擺幅、吊燈掉到哪 */
  function extras(t){
    if(t.type==="run-mover"){const b=thingBox(t),dx=t.to?.x||0,dy=(t.to?.top??t.top??GROUND)-(t.top??GROUND);return rect("ghost",{x1:b.x1+dx,x2:b.x2+dx,y1:b.y1+dy,y2:b.y2+dy})}
    if(t.type==="run-blade"){
      const floor=t.floor??GROUND,py=t.y??24,len=t.len??floor-48-py,a=(t.arc??20)*Math.PI/180,x=Math.sin(a)*len,y=py+Math.cos(a)*len;
      return '<path class="ghost" d="M'+t.x+" "+py+"L"+(t.x-x)+" "+y+"A"+len+" "+len+" 0 0 0 "+(t.x+x)+" "+y+"L"+t.x+" "+py+'"/>';
    }
    if(t.type==="run-lamp")return '<line class="ghost" x1="'+t.x+'" y1="'+MapEdits.anchor(t).y+'" x2="'+t.x+'" y2="'+(t.floor??GROUND)+'"/>'+rect("ghost",{x1:t.x-56,x2:t.x+56,y1:(t.floor??GROUND)-6,y2:t.floor??GROUND});
    return "";
  }
  function shapes(){
    const pick=selected(),moving=drag?.type==="item"&&drag.next?preview(drag.item,drag.next):null;
    let out=zones(),top="",names="";
    const tags=[]; /* 名字擠在一起時往上錯開，才讀得出誰是誰 */
    const tag=(x,y,words)=>{
      const half=words.length*9+4;
      while(tags.some(t=>Math.abs(t.x-x)<t.half+half&&Math.abs(t.y-y)<18))y-=19;
      tags.push({x,y,half});return text(x,y,words);
    };
    for(const raw of items()){
      const item=moving&&raw.key===moving.key?moving:raw;
      const chosen=pick?.key===item.key,over=!chosen&&!drag&&hover===item.key,state=chosen?" sel":over?" hover":"",b=boxOf(item);
      let shape;
      if(item.kind==="mob"){
        const c=color(item.wave),m=item.m;
        shape=rect("mob"+(item.off?" off":"")+state,b,' stroke="'+c+'"');
        names+=tag(m.x,b.y1-6,(m.elite?"★":"")+mobName(m.kind)+(item.off?"（不出）":""));
      }else{
        shape=extras(item.t)+rect("thing"+state,b);
        if(chosen||over||/^(run-cache|chest|run-reward|edit-chest|edit-item|edit-gate|edit-lever|edit-plate)$/.test(item.type))names+=tag((b.x1+b.x2)/2,b.y1-6,nameOf(item));
      }
      if(chosen||over)top+=shape;else out+=shape;
    }
    return out+top+names;
  }
  function frame(now){
    requestAnimationFrame(frame);
    const dt=Math.min(.05,(now-last)/1000)||0;last=now;
    const show=api.ready()&&api.open()&&on()&&scene()?.sys?.isActive()&&scene().hero&&!(typeof QuestUi!=="undefined"&&QuestUi.open);
    if(!show){if(!layer.hidden){layer.hidden=true;cancel();hover=null;drawn=""}if(live===instance)live=null;return}
    live=instance;
    scene().invulnUntil=Math.max(scene().invulnUntil||0,scene().time.now+500);
    const r=stage.canvas().getBoundingClientRect(),place=[r.left,r.top,r.width,r.height].join();
    if(layer.hidden||layer.dataset.place!==place){
      layer.hidden=false;layer.dataset.place=place;
      Object.assign(layer.style,{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
    }
    if(api.busy()){cancel();if(drawn!==""){svg.innerHTML="";drawn=""}return}
    if(drag?.type==="item"&&drag.moved){ /* 拖到畫面邊緣：鏡頭跟著捲 */
      const dir=pointer.x<r.left+EDGE?-1:pointer.x>r.right-EDGE?1:0;
      const up=rise()?(pointer.y<r.top+EDGE&&pointer.y<drag.y-8?-1:pointer.y>r.bottom-EDGE&&pointer.y>drag.y+8?1:0):0;
      if(dir||up){
        const c=stage.cam(),was=c.scrollX,wasY=c.scrollY;
        stage.scrollTo(was+dir*SCROLL*dt,up?wasY+up*SCROLL*dt:undefined);
        if(c.scrollX!==was||c.scrollY!==wasY)drag.scrolled=true;
        move();
      }
    }
    const v=stage.seen(),vb=[v.x,v.y,v.w,v.h].join(" ");
    if(svg.getAttribute("viewBox")!==vb)svg.setAttribute("viewBox",vb);
    const html=shapes();
    if(html!==drawn){drawn=html;svg.innerHTML=html}
  }

  /* ---------- 面板 ---------- */
  function info(item){
    if(item.kind==="mob")return "第 "+(item.wave+1)+" 波・"+(item.m.elite?"菁英":"")+mobName(item.m.kind)+"　x="+item.m.x+(item.off?"（不出現）":"");
    const a=MapEdits.anchor(item.t);
    return nameOf(item)+"　x="+a.x+(a.y===GROUND?"":"　高 "+(GROUND-a.y));
  }
  const chips=(list,attr,name,current)=>list.map(v=>'<button data-'+attr+'="'+v+'" aria-pressed="'+(v===current)+'">'+esc(name(v))+"</button>").join("");
  const put=(el,html)=>{if(el._html!==html){el._html=html;el.innerHTML=html}};

  const instance={
    describe,
    mount(el){el.innerHTML=HTML;box=el;requestAnimationFrame(frame)},
    click(button){
      const id=button.id,d=button.dataset;
      if(d.kind!==undefined&&button.closest("#me-okinds")){setKind(d.kind);return true}
      if(d.wave!==undefined){addMob(+d.wave);return true}
      if(d.decor!==undefined){addThing("run-decor",d.decor);return true}
      const acts={
        "me-thingtoggle":()=>{api.prefs.things=!api.prefs.things;if(api.prefs.things){api.prefs.drag=false;api.offTerrain()}else{sel=null;stage.release()}choosing="";api.remember();api.render()},
        "me-newmob":()=>{choosing=choosing==="mob"?"":"mob";api.render()},
        "me-newdecor":()=>{choosing=choosing==="decor"?"":"decor";api.render()},
        "me-newcandle":()=>addThing("candle"),
        "me-oleft":()=>nudge(-SNAP,0),"me-oright":()=>nudge(SNAP,0),"me-oup":()=>nudge(0,-SNAP),"me-odown":()=>nudge(0,SNAP),
        "me-oelite":toggleElite,"me-odelete":remove,"me-onudge":()=>{}};
      if(!Object.prototype.hasOwnProperty.call(acts,id))return false;
      acts[id]();return true;
    },
    render(){
      if(!box||!api.ready())return;
      const room=api.room(),run=isRun(room);
      $("me-thingtoggle").hidden=!run;$("me-thingtoggle").setAttribute("aria-pressed",!!api.prefs.things);
      $("me-thingbox").hidden=!on();
      if(!on())return;
      const live=waves().flatMap(w=>w.off?[]:w.mobs).filter(m=>!m[3]?.off),elite=live.filter(m=>m[2]).length,[lo,hi]=MapCheck.PACK.total;
      put($("me-mobsum"),'這間 <b>'+live.length+"</b> 隻怪（要 "+lo+"～"+hi+"）・菁英 <b>"+elite+"</b> 隻（要 "+MapCheck.PACK.elite+"）"+
        (live.length<lo||live.length>hi||elite!==MapCheck.PACK.elite?' <span class="bad">← 不合</span>':""));
      $("me-choose").hidden=!choosing;
      put($("me-choose"),choosing==="mob"?"<small class=\"mut\" style=\"flex:1 0 100%\">加在哪一波？（放在主角面前）</small>"+
          waves().map((w,i)=>w.off?"":'<button data-wave="'+i+'" style="box-shadow:inset 0 -3px 0 '+color(i)+'!important">第 '+(i+1)+" 波</button>").join("")
        :choosing==="decor"?chips(MapEdits.DECOR,"decor",v=>DECOR_NAME[v]):"");
      const item=selected();
      $("me-opick").hidden=!item;
      if(!item)return;
      const mob=item.kind==="mob",off=!!item.off;
      $("me-oinfo").textContent=info(item);
      $("me-onudge").textContent=document.activeElement===$("me-onudge")?"← → ↑ ↓ 搬動中・按 Esc 回去走路":"點這裡，用方向鍵搬";
      for(const id of ["me-onudge","me-oleft","me-oright","me-oup","me-odown"])$(id).hidden=off;
      $("me-okind-title").hidden=$("me-okinds").hidden=$("me-oelite").hidden=!mob||off;
      if(mob){
        put($("me-okinds"),chips(room.foes||[],"kind",mobName,item.m.kind));
        $("me-oelite").textContent=item.m.elite?"菁英：是（按一下變普通）":"菁英：不是（按一下變菁英）";
      }else put($("me-okinds"),"");
      const del=$("me-odelete");
      del.hidden=!mob&&!added(item)&&!MapEdits.canHide(item.type);
      del.textContent=off?"放回來":added(item)?"拿掉":mob?"讓牠不出現":"隱藏";
    },
    /* 焦點在「用方向鍵搬」那一格時 */
    nudgeKey(e){
      const dir={ArrowLeft:[-SNAP,0],ArrowRight:[SNAP,0],ArrowUp:[0,-SNAP],ArrowDown:[0,SNAP]}[e.code];
      if(dir){e.preventDefault();nudge(...dir)}
      else if(e.code==="Delete"||e.code==="Backspace"){e.preventDefault();remove()}
      else if(e.code==="Escape"||e.code==="Enter"){e.preventDefault();e.target.blur()}
    },
    /* 焦點在遊戲畫面時的按鍵 */
    key(type,e){
      if(drag?.type==="item"){
        e.preventDefault();e.stopImmediatePropagation();
        if(type==="keydown"&&e.code==="Escape"){cancel();api.render()}
      }else if(type==="keydown"&&stage.held()&&!e.target.closest?.("#mapedit")&&/^(Arrow|Key[ADWS]$|Space)/.test(e.code))stage.release();
    },
    clear(){sel=null;choosing=""},
    /* 點「檢查」裡跟怪、陷阱有關的一項：打開這個工具、選到它、鏡頭帶過去 */
    pick(issue){
      if(!isRun(api.room()))return;
      api.prefs.things=true;api.prefs.drag=false;api.offTerrain();api.remember();api.deselectWall();
      const item=issue.mob?.i!==undefined?find("m:"+issue.mob.wave+":"+issue.mob.i):issue.thing?find("t:"+issue.thing):null;
      sel=item?{room:api.key(),key:item.key}:null;
      if(Number.isFinite(issue.x))stage.scrollTo(issue.x-stage.cam().width/2,Number.isFinite(issue.top)?issue.top-stage.cam().height/2:undefined);
      api.render();
    },
    /* 怪和東西改了就要重進房間（牆不用，石台由 drag.js 看） */
    sig(key){return JSON.stringify((MAP_EDITS[key]?.edits||[]).filter(e=>e.kind==="mob"||e.kind==="thing"||e.kind==="wave"))},
    entered(same){
      cancel();choosing="";if(!same)sel=null;
      if(focus&&same)stage.scrollTo(focus.x-stage.cam().width/2,focus.y-stage.cam().height/2);focus=null;
    }
  };
  return instance;
};
root.MapThings.describe=describe;
root.MapThings.geometry={mobBox,mobY,thingBox,thingName,gateName};
})(typeof window!=="undefined"?window:globalThis);
