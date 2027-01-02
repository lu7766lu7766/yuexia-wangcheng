/* 跑圖房的「搬石台・缺口」：在遊戲畫面上蓋一層框，用滑鼠拖、拉、加、減。只由本機伺服器插進首頁（server.cjs）。
   滑鼠只落在這一層，傳不進遊戲；放開滑鼠才算一步，之後由面板重進房間，畫面和碰撞才是真的。 */
(function(root){
"use strict";
const GROUND=470,SNAP=10,HIGH=[360,250,140],PULL=12,NEW_W=140,MIN_W=20,EDGE=60,SCROLL=700,AWAY=200,TEXT=19,
  NEW_TOP=110; /* 新石台最高放到「房頂往下這麼多」，跟檢查規則的上限一致 */
const snap=v=>Math.round(v/SNAP)*SNAP;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
/* 高度：靠近常用的那幾階就吸過去。rise＝這間房往上長幾像素（高處的 top 是負的） */
const snapTop=(v,rise=0)=>clamp(HIGH.find(h=>Math.abs(v-h)<=PULL)??snap(v),SNAP-rise,GROUND);

/* 拖了 (dx,dy) 之後的樣子。part＝body 整個搬、l／r 拉左右端。沒有真的往那個方向拖，那個數字就原封不動 */
function dragged(kind,o,part,dx,dy,width,rise=0){
  const [a,b]=kind==="gap"?["from","to"]:["x1","x2"],next={...o},sideways=Math.abs(dx)>=SNAP/2;
  if(part==="body"){
    const w=o[b]-o[a];
    if(sideways){next[a]=clamp(snap(o[a]+dx),0,Math.max(0,width-w));next[b]=next[a]+w}
    if(kind==="step"&&Math.abs(dy)>=SNAP/2)next.top=snapTop(o.top+dy,rise);
  }else if(sideways){
    if(part==="l")next[a]=clamp(snap(o[a]+dx),0,o[b]-MIN_W);
    else next[b]=clamp(snap(o[b]+dx),o[a]+MIN_W,width);
  }
  return next;
}
const describe=(kind,g)=>kind==="gap"?"缺口　x "+g.from+"～"+g.to+"　寬 "+(g.to-g.from)
  :"石台　x "+g.x1+"～"+g.x2+"　寬 "+(g.x2-g.x1)+"　高 "+(GROUND-g.top);
/* 「這間改了什麼」清單的一行 */
function describeEdit(e){
  try{
    if(e.kind==="wall")return "補牆　x="+e.to.x+"　"+(e.to.top?"高 "+(GROUND-e.to.top):"整面");
    if(e.kind==="lamp")return "搬動存檔燈　x="+e.at.x+" → x="+e.to.x+(e.to.y===GROUND?"":" 高 "+(GROUND-e.to.y));
    const where=g=>e.kind==="gap"?"x "+g.from+"～"+g.to:"x "+g.x1+"～"+g.x2+" 高 "+(GROUND-g.top),name=e.kind==="gap"?"缺口":e.kind==="step"?"石台":"";
    if(!name)return "認不得的修改";
    if(e.op==="add")return "新增"+name+"　"+where(e.to);
    if(e.op==="delete")return "刪掉"+name+"　"+where(e.at);
    return "搬動"+name+"　"+where(e.at)+" → "+where(e.to);
  }catch(err){return "認不得的修改"}
}
/* 石台、缺口的標示文字要放哪裡：g＝那一塊 {x1,x2,y1,y2}，view＝看得到的範圍 {x,y,w,h}。
   平常在它上面，上面沒位置就放下面；怎樣都留在畫面裡。字寬用估的（中文 19、其他 11） */
function labelAt(g,text,view,above){
  let half=0;for(const ch of text)half+=ch.charCodeAt(0)>255?19:11;
  half=half/2+6;
  let y=above??g.y1-12;
  if(y-TEXT<view.y)y=g.y2+TEXT+4;
  return {x:clamp((g.x1+g.x2)/2,view.x+half,Math.max(view.x+half,view.x+view.w-half)),y:clamp(y,view.y+TEXT+3,view.y+view.h-6)};
}

if(typeof module!=="undefined"&&module.exports)module.exports={dragged,snapTop,describeEdit,labelAt};
if(!root.document)return;

/* 拖到一半時按鍵不可以讓主角動；Esc＝放棄這次拖曳。要在模組一載入就接（排在遊戲前面） */
let live=null;
for(const type of ["keydown","keyup","keypress"])addEventListener(type,e=>live?.key(type,e),true);

const CSS=`
#me-drag-layer{position:fixed;z-index:55;touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden}
#me-drag-layer svg{display:block;width:100%;height:100%}
#me-drag-layer rect{vector-effect:non-scaling-stroke}
#me-drag-layer .step{fill:rgba(233,226,207,.10);stroke:#e9e2cf;stroke-width:1.5}
#me-drag-layer .gap{fill:rgba(90,130,255,.16);stroke:#9db8ff;stroke-width:1.5}
#me-drag-layer .hover{fill:rgba(255,227,160,.26);stroke:#ffe3a0;stroke-width:3}
#me-drag-layer .sel{fill:rgba(255,215,106,.22);stroke:#ffd76a;stroke-width:3.5}
#me-drag-layer .locked{fill:rgba(150,150,160,.12);stroke:#a8a8b4;stroke-width:2;stroke-dasharray:6 5}
#me-drag-layer .handle{fill:#ffd76a;stroke:#3d2410;stroke-width:1.5}
#me-drag-layer text{font:700 19px "Noto Sans TC","PingFang TC",sans-serif;fill:#fff3cf;stroke:#05060f;stroke-width:5px;paint-order:stroke;text-anchor:middle}
#me-tnudge{margin:2px 0;padding:2px 8px;text-align:center;border:1px dashed #6d5a2a;border-radius:3px;cursor:pointer;color:#b9b6c4}
#mapedit #me-tnudge:focus{color:#fff3cf;background:rgba(214,170,92,.2);border-style:solid;outline:2px solid #ffe3a0;outline-offset:1px}
`;
const HTML=`
<button id="me-dragtoggle" class="me-wide">搬石台・缺口</button>
<div id="me-dragbox" hidden>
 <small class="mut">拖中間＝搬，拖兩端＝改寬窄，拖空白處＝移動畫面。開著時機關傷不到主角。</small>
 <div class="me-row"><button id="me-newstep">＋ 石台</button><button id="me-newgap">＋ 缺口</button></div>
 <div id="me-pick" hidden>
  <div id="me-tinfo"></div>
  <div id="me-tnudge" tabindex="0"></div>
  <div class="me-row"><button id="me-tleft">◀ 左移</button><button id="me-tright">右移 ▶</button><button id="me-tdelete">刪掉</button></div>
  <div class="me-row" id="me-tvert"><button id="me-tup">▲ 上移</button><button id="me-tdown">▼ 下移</button></div>
  <div class="me-row"><button id="me-tnarrow">－ 窄一點</button><button id="me-twide">＋ 寬一點</button></div>
 </div>
</div>
<div id="me-dragnote" hidden><small class="mut">石台、怪和東西直接在畫面上拖；移上去就看得到能不能搬。</small></div>
`;

root.MapDrag=function(api){
  const style=document.createElement("style");style.textContent=CSS;document.head.append(style);
  const layer=document.createElement("div");layer.id="me-drag-layer";layer.hidden=true;
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("preserveAspectRatio","none");
  layer.append(svg);document.body.append(layer);
  let box=null,sel=null,hover=null,drag=null,held=null,view=null,drawn="",last=0,pointer={x:0,y:0};
  const $=id=>box.querySelector("#"+id);
  const scene=()=>battleScene;
  const cam=()=>scene().cameras.main;
  const isRun=room=>!!room&&!room.arena&&(room.things||[]).some(t=>t.type==="run-course");
  const on=()=>api.prefs.drag&&isRun(api.room());
  const width=()=>api.room()?.width||1170;
  const rise=()=>api.room()?.rise||0;
  const same=(a,b)=>!!a&&!!b&&a.kind===b.kind&&JSON.stringify(a.geo)===JSON.stringify(b.geo);

  /* ---------- 這間房裡有什麼 ---------- */
  const steps=room=>[...(room.steps||[]),...(room.platforms||[])].map(p=>({kind:"step",geo:{x1:p.x1,x2:p.x2,top:p.top},locked:p.when!==undefined}));
  const gaps=room=>(room.gaps||[]).map(g=>({kind:"gap",geo:{from:g.from,to:g.to}}));
  const items=()=>{const room=api.room();return room?[...gaps(room),...steps(room)]:[]};
  /* 畫面上看得到、但不能在這裡搬的東西 */
  function frozen(){
    const out=[];
    for(const t of api.room().things||[]){
      if(/^(run-(course|veil|abyss|stars|webs)|b-mood|c1-mood|edit-wall)$/.test(t.type))continue;
      const look=MapEdits.look(t),label=look?.name||MapCheck.nameOf(t.type),base=t.base??t.floor??GROUND;
      let b=null;
      if(look?.box){const q=MapThings.geometry.thingBox(t);b=[q.x1,q.x2,q.y1,q.y2]}else
      if(Number.isFinite(t.x1)&&Number.isFinite(t.x2)){const top=t.top??GROUND;b=/spikes|belt|steam/.test(t.type)?[t.x1,t.x2,top-30,top+8]:[t.x1,t.x2,top-6,top+28]}
      else if(Number.isFinite(t.x)){const y=t.type==="run-blade"?(t.floor??GROUND):t.y??base,half=/blade|lamp/.test(t.type)?48:28;b=[t.x-half,t.x+half,y-(t.type==="run-lamp"?120:80),y+4]}
      if(b)out.push({label,movable:!!t.id&&Object.prototype.hasOwnProperty.call(MapEdits.THINGS,t.type),x1:b[0],x2:b[1],y1:b[2],y2:b[3]});
    }
    return out;
  }
  const exists=s=>!!s&&items().some(i=>!i.locked&&same(i,s));
  const selected=()=>sel&&sel.room===api.key()&&exists(sel)?sel:null;

  /* ---------- 座標 ---------- */
  const canvas=()=>scene().game.canvas;
  function world(e){
    const r=canvas().getBoundingClientRect(),c=cam(),s=scene().scale;
    const sx=(e.x-r.left)*s.width/r.width,sy=(e.y-r.top)*s.height/r.height;
    return {x:c.scrollX+c.width*(1-1/c.zoom)/2+sx/c.zoom,y:c.scrollY+c.height*(1-1/c.zoom)/2+sy/c.zoom};
  }
  /* 鏡頭：拖著看別處時先不跟主角，一走路就回到人身上 */
  function hold(){
    const c=cam();
    if(held?.cam!==c)held={cam:c,x:c.followOffset.x,y:c.followOffset.y};
    c.stopFollow();
  }
  function release(){
    if(held&&held.cam===scene()?.cameras?.main&&scene().hero)held.cam.startFollow(scene().hero,false,.08,.08,held.x,held.y);
    held=null;
  }
  /* y 只有往上長的房間才動（鏡頭最上面到 −rise）；其他房間照舊只左右 */
  const scrollTo=(x,y)=>{hold();const c=cam();c.scrollX=c.clampX(x);if((rise()||c.zoom>1)&&y!==undefined)c.scrollY=c.clampY(y)};
  /* 看得到的範圍（世界座標） */
  function seen(){const c=cam(),s=scene().scale;return {x:c.scrollX+c.width*(1-1/c.zoom)/2,y:c.scrollY+c.height*(1-1/c.zoom)/2,w:s.width/c.zoom,h:s.height/c.zoom}}

  /* ---------- 點到什麼 ---------- */
  function hit(p){
    const room=api.room(),all=items(),list=all.filter(i=>!i.locked),pick=selected();
    const part=(x1,x2)=>{const e=Math.min(16,(x2-x1)/4);return p.x<x1+e?"l":p.x>x2-e?"r":"body"};
    const onStep=i=>p.y>=i.geo.top-10&&p.y<=i.geo.top+30&&p.x>=i.geo.x1-10&&p.x<=i.geo.x2+10;
    const onGap=i=>p.y>=GROUND-12&&p.x>=i.geo.from-10&&p.x<=i.geo.to+10;
    const as=(i,pt)=>({type:"item",kind:i.kind,geo:i.geo,part:pt});
    const step=[...(pick?.kind==="step"?[pick]:[]),...list.filter(i=>i.kind==="step").reverse()].find(onStep);
    if(step)return as(step,part(step.geo.x1,step.geo.x2));
    const wall=(room.things||[]).find(t=>t.type==="edit-wall"&&Math.abs(p.x-t.x)<=26&&p.y>=(t.top||0-rise())&&p.y<=GROUND+4);
    if(wall)return {type:"wall",id:wall.id};
    const holes=[...(pick?.kind==="gap"?[pick]:[]),...list.filter(i=>i.kind==="gap")].filter(onGap);
    const end=holes.find(i=>part(i.geo.from,i.geo.to)!=="body");
    if(end)return as(end,part(end.geo.from,end.geo.to));
    const locked=all.find(i=>i.locked&&onStep(i));
    if(locked)return {type:"locked",geo:locked.geo};
    const thing=frozen().find(t=>p.x>=t.x1&&p.x<=t.x2&&p.y>=t.y1&&p.y<=t.y2);
    if(thing)return {type:"thing",label:thing.label,movable:thing.movable};
    return holes.length?as(holes[0],"body"):{type:"pan"};
  }
  const cursor=h=>!h||h.type==="pan"?"grab":h.type==="locked"||h.type==="thing"?"not-allowed":h.type==="wall"?"pointer":h.part==="body"?(h.kind==="gap"?"ew-resize":"move"):"col-resize";

  /* ---------- 改 ---------- */
  function apply(kind,cur,next){
    const key=api.key();
    if(!next){sel=null;api.change(key,edits=>MapEdits.reshape(edits,kind,cur,null));return}
    sel={room:key,kind,geo:next};
    api.change(key,edits=>MapEdits.reshape(edits,kind,cur,next));
  }
  function create(kind,geo){
    const key=api.key();
    api.deselectWall();sel={room:key,kind,geo};
    api.change(key,edits=>edits.push({op:"add",kind,to:geo}));
    api.render();$("me-tnudge").focus({preventScroll:true});
  }
  function newStep(){
    const h=scene().hero,face=scene().face||1,foot=Math.min(GROUND,h.body.bottom);
    const x1=clamp(snap(face>0?h.x+40:h.x-40-NEW_W),0,width()-NEW_W);
    release(); /* 新石台放在人旁邊：剛才看著別處的話，鏡頭回到人身上 */
    create("step",{x1,x2:x1+NEW_W,top:clamp(snapTop(foot-110,rise()),NEW_TOP-rise(),GROUND)});
  }
  function newGap(){
    const h=scene().hero,face=scene().face||1,taken=api.room().gaps||[];
    for(const side of [face,-face])for(let d=AWAY;d<width();d+=20){
      const from=side>0?Math.ceil((h.x+d)/SNAP)*SNAP:Math.floor((h.x-d-NEW_W)/SNAP)*SNAP,to=from+NEW_W;
      if(from<EDGE||to>width()-EDGE)break;
      if(!taken.some(g=>from<g.to&&g.from<to)){
        if(rise())scrollTo(from+NEW_W/2-cam().width/2,GROUND); /* 缺口開在地面：人在高處也要看得到 */
        return create("gap",{from,to});
      }
    }
    api.say("主角前後都放不下新缺口，換個位置再按。",true);
  }
  /* 按鈕與方向鍵：一次 10px */
  function nudge(dx,dy,dw=0){
    const s=selected();if(!s||api.busy())return;
    const g={...s.geo},[a,b]=s.kind==="gap"?["from","to"]:["x1","x2"],w=g[b]-g[a];
    if(dx){g[a]=clamp(g[a]+dx,0,Math.max(0,width()-w));g[b]=g[a]+w}
    if(dy&&s.kind==="step")g.top=clamp(g.top+dy,SNAP-rise(),GROUND);
    if(dw)g[b]=clamp(g[b]+dw,g[a]+MIN_W,width());
    apply(s.kind,s.geo,g);
  }
  function remove(){const s=selected();if(s&&!api.busy())apply(s.kind,s.geo,null)}

  /* ---------- 滑鼠 ---------- */
  function move(){
    if(!drag)return;
    if(drag.type==="pan"){
      const r=canvas().getBoundingClientRect(),s=scene().scale;
      scrollTo(drag.scroll-(pointer.x-drag.x)*s.width/r.width,drag.scrollY-(pointer.y-drag.y)*s.height/r.height);
      return;
    }
    if(!drag.moved&&Math.hypot(pointer.x-drag.x,pointer.y-drag.y)<4)return;
    drag.moved=true;
    const p=world(pointer);
    drag.cur=dragged(drag.kind,drag.geo,drag.part,p.x-drag.from.x,p.y-drag.from.y,width(),rise());
  }
  layer.addEventListener("pointerdown",e=>{
    if(e.button!==0||api.busy()||drag)return;
    pointer={x:e.clientX,y:e.clientY};
    const h=hit(world(pointer));
    if(h.type==="locked"){sel=null;api.render();api.say("這座石台跟機關連在一起，請用「這裡有問題」回報。",true);return}
    if(h.type==="thing"){sel=null;api.render();api.say(h.movable?"要搬"+h.label+"，先按下面的「怪・寶箱・陷阱」。":h.label+"不能在這裡搬，想改請用「這裡有問題」回報。",true);return}
    if(h.type==="wall"){sel=null;api.selectWall(h.id);return}
    layer.setPointerCapture(e.pointerId);
    if(h.type==="pan"){sel=null;api.deselectWall();drag={type:"pan",x:e.clientX,y:e.clientY,scroll:cam().scrollX,scrollY:cam().scrollY,id:e.pointerId};layer.style.cursor="grabbing";api.render();return}
    api.deselectWall();
    sel={room:api.key(),kind:h.kind,geo:h.geo};
    drag={...h,from:world(pointer),x:e.clientX,y:e.clientY,cur:h.geo,moved:false,scrolled:false,free:!held,id:e.pointerId,room:api.key()};
    hold(); /* 拖的時候畫面不跟著主角晃 */
    api.render();
  });
  layer.addEventListener("pointermove",e=>{
    pointer={x:e.clientX,y:e.clientY};
    if(drag){move();return}
    if(api.busy())return;
    hover=hit(world(pointer));layer.style.cursor=cursor(hover);
  });
  layer.addEventListener("pointerup",e=>{
    if(!drag||e.pointerId!==drag.id)return;
    pointer={x:e.clientX,y:e.clientY};move();
    const d=drag;drag=null;layer.style.cursor=cursor(d);
    if(d.type==="pan")return;
    unfreeze(d);
    if(d.room===api.key()&&JSON.stringify(d.cur)!==JSON.stringify(d.geo))apply(d.kind,d.geo,d.cur);
    api.render();$("me-tnudge").focus({preventScroll:true});
  });
  /* 只是拖一下、沒有捲到別處：放開就讓鏡頭照舊跟著主角 */
  const unfreeze=d=>{if(d.type==="item"&&d.free&&!d.scrolled)release()};
  const cancel=()=>{if(drag){try{layer.releasePointerCapture(drag.id)}catch(e){}unfreeze(drag)}drag=null};
  layer.addEventListener("pointercancel",cancel);
  layer.addEventListener("pointerleave",()=>{if(!drag)hover=null});
  for(const type of ["pointerdown","pointerup","mousedown","mouseup","click","dblclick","touchstart","touchend","contextmenu","wheel"])
    layer.addEventListener(type,e=>{e.stopPropagation();if(type==="contextmenu"||type==="mousedown")e.preventDefault()},{passive:false});

  /* ---------- 畫框 ---------- */
  const rect=(cls,x1,y1,x2,y2)=>'<rect class="'+cls+'" x="'+x1+'" y="'+y1+'" width="'+Math.max(0,x2-x1)+'" height="'+Math.max(0,y2-y1)+'" rx="2"/>';
  function shapes(){
    const pick=selected(),moving=drag?.type==="item"?drag:null,h=hover?.type==="item"?hover:null,view=seen();
    let out="",top="";
    for(const item of items()){
      const chosen=moving?same(item,moving):same(item,pick),g=chosen&&moving?moving.cur:item.geo,gap=item.kind==="gap";
      const x1=gap?g.from:g.x1,x2=gap?g.to:g.x2,y1=gap?GROUND:g.top,y2=gap?536:g.top+22;
      const over=!chosen&&!moving&&same(item,h),cls=item.locked?"locked":(gap?"gap":"step")+(chosen?" sel":over?" hover":"");
      const shape=rect(cls,x1,y1,x2,y2);
      if(!chosen&&!over){out+=shape;continue}
      top+=shape;
      if(chosen&&!item.locked)for(const x of [x1,x2])top+=rect("handle",x-6,(y1+y2)/2-(gap?22:11),x+6,(y1+y2)/2+(gap?22:11));
      const words=describe(item.kind,g),at=labelAt({x1,x2,y1,y2},words,view,gap?GROUND-14:undefined);
      top+='<text x="'+at.x+'" y="'+at.y+'">'+words+"</text>";
    }
    return out+top;
  }
  function frame(now){
    requestAnimationFrame(frame);
    const dt=Math.min(.05,(now-last)/1000)||0;last=now;
    const show=api.ready()&&api.open()&&on()&&scene()?.sys?.isActive()&&scene().hero&&!(typeof QuestUi!=="undefined"&&QuestUi.open);
    if(!show){if(!layer.hidden){layer.hidden=true;cancel();hover=null;drawn=""}if(live===instance)live=null;return}
    live=instance;
    scene().invulnUntil=Math.max(scene().invulnUntil||0,scene().time.now+500); /* 搬到一半被機關打回入口，畫面會跳走 */
    const r=canvas().getBoundingClientRect(),place=[r.left,r.top,r.width,r.height].join();
    if(layer.hidden||layer.dataset.place!==place){
      layer.hidden=false;layer.dataset.place=place;
      Object.assign(layer.style,{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
    }
    if(api.busy()){cancel();if(drawn!==""){svg.innerHTML="";drawn=""}return}
    if(drag?.type==="item"){ /* 拖到畫面邊緣：鏡頭跟著捲，才搬得遠 */
      const dir=pointer.x<r.left+EDGE?-1:pointer.x>r.right-EDGE?1:0;
      /* 上下（往上長的房間、整座石台在搬）：要真的往那一邊拖才捲，只左右搬的時候高度不會自己跑掉 */
      const up=rise()&&drag.kind==="step"&&drag.part==="body"?(pointer.y<r.top+EDGE&&pointer.y<drag.y-8?-1:pointer.y>r.bottom-EDGE&&pointer.y>drag.y+8?1:0):0;
      if((dir||up)&&drag.moved){
        const c=cam(),was=c.scrollX,wasY=c.scrollY;
        scrollTo(was+dir*SCROLL*dt,up?wasY+up*SCROLL*dt:undefined);
        if(c.scrollX!==was||c.scrollY!==wasY)drag.scrolled=true;
        move();
      }
    }
    const v=seen(),vb=[v.x,v.y,v.w,v.h].join(" ");
    if(svg.getAttribute("viewBox")!==vb)svg.setAttribute("viewBox",vb);
    const html=shapes();
    if(html!==drawn){drawn=html;svg.innerHTML=html}
  }

  const instance={
    stage:{canvas,cam,world,hold,release,scrollTo,seen,held:()=>!!held}, /* 給「怪・寶箱・陷阱」（things.js）借鏡頭和座標 */
    mount(el){el.innerHTML=HTML;box=el;requestAnimationFrame(frame)},
    click(id){
      const acts={"me-dragtoggle":()=>{api.prefs.drag=!api.prefs.drag;if(api.prefs.drag){api.prefs.things=false;api.offThings()}else{sel=null;release()}api.remember();api.render()},
        "me-newstep":newStep,"me-newgap":newGap,"me-tleft":()=>nudge(-SNAP,0),"me-tright":()=>nudge(SNAP,0),"me-tup":()=>nudge(0,-SNAP),"me-tdown":()=>nudge(0,SNAP),
        "me-tnarrow":()=>nudge(0,0,-2*SNAP),"me-twide":()=>nudge(0,0,2*SNAP),"me-tdelete":remove,"me-tnudge":()=>{}};
      if(!Object.prototype.hasOwnProperty.call(acts,id))return false;
      acts[id]();return true;
    },
    render(off){
      if(!box||!api.ready())return;
      const room=api.room(),run=isRun(room),s=run&&api.prefs.drag?selected():null;
      $("me-dragtoggle").hidden=!run;$("me-dragtoggle").setAttribute("aria-pressed",!!api.prefs.drag);
      $("me-dragbox").hidden=!on();
      $("me-dragnote").hidden=run||!room||!!room.arena; /* 守衛房連牆都不能補，上面已經寫了 */
      $("me-pick").hidden=!s;
      if(!s)return;
      $("me-tinfo").textContent=describe(s.kind,s.geo);
      $("me-tnudge").textContent=document.activeElement===$("me-tnudge")?(s.kind==="gap"?"← → 搬動中":"← → ↑ ↓ 搬動中")+"・按 Esc 回去走路":"點這裡，用方向鍵搬";
      $("me-tvert").hidden=s.kind==="gap";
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
      }else if(type==="keydown"&&held&&!e.target.closest?.("#mapedit")&&/^(Arrow|Key[ADWS]$|Space)/.test(e.code))release();
    },
    clear(){sel=null},
    /* 點「檢查」裡的一項：選到那一座，鏡頭帶過去 */
    pick(issue){
      if(!isRun(api.room()))return;
      if(issue.item||rise()&&!api.prefs.drag){
        if(!api.prefs.drag){api.prefs.drag=true;api.prefs.things=false;api.offThings();api.remember()}
      }
      if(issue.item){api.deselectWall();sel={room:api.key(),...issue.item}}
      if(Number.isFinite(issue.x)){
        const y=issue.box?(issue.box.top+issue.box.bottom)/2:issue.top;
        scrollTo(issue.x-cam().width/2,Number.isFinite(y)?y-cam().height/2:undefined);
      }
      api.render();
    },
    release,
    /* 地形的樣子：跟蓋房間時的不一樣，就要重進 */
    sig(key){const room=ZONES.rooms[key];return room?JSON.stringify([gaps(room),steps(room)]):""},
    /* 重進房間前後：人看著別處的話，鏡頭停在原地 */
    leaving(){view=held&&held.cam===cam()&&(on()||api.prefs.things)?[cam().scrollX,cam().scrollY]:null},
    entered(same){held=null;cancel();if(!same)sel=null;else if(view!==null)scrollTo(...view);view=null}
  };
  return instance;
};
root.MapDrag.describeEdit=describeEdit;
root.MapDrag.geometry={dragged,describe};
})(typeof window!=="undefined"?window:globalThis);
