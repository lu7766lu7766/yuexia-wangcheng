/* 管編輯畫布的滑鼠、鍵盤、攝影機和面板狀態，不定義物件格式或遊戲規則。 */
"use strict";
window.MapWorkspace=(api,stage)=>{
  const M=MapObjects,V=MapWorkspaceView,C=MapCatalog,Clear=MapClearance;
  const scene=()=>battleScene;
  let box,layer,svg,category="地形",guide="",key=null,drag=null,hover=null;
  const drafts={}; /* 選單上先設好的內容（放下去之前） */
  const FORMS=/^(run-(spikes|crumble|mover|blade|lamp)|edit-(chest|item|gate|lever|plate))$/;
  const ABOUT={"run-lamp":"走到下面會晃一晃掉下來。放下去的高度就是掛的高度。","edit-chest":"走到旁邊按上打開，一個人只能開一次。","edit-item":"放在地上或石台上，碰到就撿。",
    "run-spikes":"定時伸出來，縮回去的時候走過去。","run-crumble":"站上去會掉，過一下長回來。","run-mover":"兩點之間來回載人。拖另一頭的虛框可以改終點。",
    "edit-gate":"從地面擋到房頂。放好後要接一支拉桿或一塊壓板；兩頭都走得進來的房間，兩邊各放一個。每次進房都關著。",
    "edit-lever":"敲一下或走到旁邊按上就扳下去，指定的鐵柵打開，離開房間前一直開著。",
    "edit-plate":"踩一次就壓下去，指定的鐵柵打開，離開房間前一直開著。","run-blade":"盪到面前時跳過去。"};
  const noEdits=[];
  let clipboard=null,viewBack=null,playBack=null,cache=null,entries=[],drawn="",alert="",bad=false,last=0;
  const $=id=>box.querySelector("#me-"+id);
  const enabled=()=>api.ready()&&api.open()&&!api.prefs.drag&&!api.prefs.things&&!playBack;
  const env=()=>{
    const room=api.room(),key=api.key(),live=scene().quest,edits=MAP_EDITS[key]?.edits||noEdits;
    return {room,key,live,edits,pits:EntryCalm.pits(key)};
  };
  function getItems(e){
    if(!cache||cache.room!==e.room||cache.live!==e.live||cache.edits!==e.edits){
      cache={...e,items:M.items(e),points:EntryCalm.points(e.key)};
    }
    return cache;
  }
  const selected=e=>getItems(e).items.find(item=>item.key===key);
  function inform(message,error=false){
    if(alert===message&&bad===error)return;
    alert=message;bad=error;
    $("edit-alert").textContent=message;
    $("edit-alert").classList.toggle("bad",error);
  }
  const feedback=(problem,hint="")=>inform(problem||hint,!!problem);
  function mounts(container){
    box=container;box.innerHTML=V.html;
    const s=document.createElement("style");s.textContent=V.CSS;document.head.append(s);
    layer=document.createElement("div");layer.id="me-direct-layer";layer.hidden=true;
    svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("preserveAspectRatio","none");
    layer.append(svg);document.body.append(layer);
    $("tabs").innerHTML=C.categories.map(tab=>'<button type="button" data-category="'+tab+'">'+tab+'</button>').join("");
    $("object-search").addEventListener("input",render);
    $("elite").addEventListener("change",render);
    $("wave-choice").addEventListener("change",()=>inform(""));
    box.addEventListener("change",formChange);
    $("direct-kind").addEventListener("change",()=>{
      const e=env(),item=selected(e),kind=$("direct-kind").value;
      if(!enabled()||api.busy()||item?.kind!=="mob"||item.off||item.geo.kind===kind)return;
      const geo={...item.geo,kind};

      if(MapCheck.AIRBORNE.test(item.geo.kind)!==MapCheck.AIRBORNE.test(kind))delete geo.top;
      apply(M.staged(e,edits=>M.types.mob.edit(e,edits,item,geo)));
    });
    box.addEventListener("pointerdown",paletteDown);
    for(const type of ["pointermove","pointerup","pointercancel"])window.addEventListener(type,pointer,{capture:true});
    layer.addEventListener("pointerdown",mapDown);
    layer.addEventListener("pointerleave",()=>{if(!drag)hover=null});
    layer.addEventListener("wheel",wheel,{passive:false});
    for(const type of ["mousedown","mouseup","click","dblclick","contextmenu","touchstart","touchend"])
      layer.addEventListener(type,e=>{e.stopPropagation();if(type==="mousedown"||type==="contextmenu")e.preventDefault()},{passive:false});
    requestAnimationFrame(frame);
  }
  function render(){
    if(!api.ready()||!api.room())return;
    if(!drag)cache=null;
    const e=env(),query=$("object-search").value.trim().toLowerCase(),blocked=api.busy()||!!playBack;
    const kinds=C.kinds(e.key);
    entries=[...C.entries,...kinds].filter(i=>query?(i.name+" "+i.id).toLowerCase().includes(query):i.category===category);
    const direct=!api.prefs.drag&&!api.prefs.things,opts=$("guide-options");
    for(const b of $("tabs").children)b.setAttribute("aria-pressed",b.dataset.category===category);
    let group="";
    V.put($("catalog"),entries.map(i=>{
      const head=i.group&&i.group!==group?'<small class="me-group">'+(group=i.group)+'</small>':"";
      const ready=M.editable(e,i.type,i.props?.type);
      const icon=i.art?'<canvas width="56" height="50" aria-hidden="true"></canvas>':
        i.image?'<img src="'+i.image+'" alt="" draggable="false">':'<span class="me-icon" aria-hidden="true"'+(i.color?' style="color:'+i.color+'"':'')+'>'+i.icon+'</span>';
      return head+'<button type="button" data-entry="'+i.id+'" aria-pressed="'+(i.id===guide)+'"'+(!ready?' title="'+V.esc(MapLocked.adding(e.room,i.type,i.props?.type))+'"':'')+'>'+icon+'<span>'+i.name+'</span></button>';
    }).join("")||'<small class="mut">找不到物件。</small>');
    const choice=$("wave-choice"),before=choice.value;
    const waves=M.waves(e.room);
    V.put(choice,waves.map((w,i)=>w.off?"":'<option value="'+i+'">第 '+(i+1)+' 波</option>').join("")||(MapLocked.crewOpen(e.room)?'<option value="mobs">進房就在</option>':'<option value="">請先放出現區</option>'));
    if(before&&waves[Number(before)]&&!waves[Number(before)].off)choice.value=before;
    const pick=selected(e),mob=pick?.kind==="mob"?pick:null;
    const entry=C.entries.find(i=>i.id===guide&&i.type==="thing"),about=entry?"":guide||mob?.geo.kind,form=$("guide-form");
    $("guide").hidden=!(about||entry)||!direct||!!playBack;
    $("guide-body").querySelector("canvas").hidden=!!entry;
    form.hidden=!entry;
    if(entry){
      const props=draft(entry);
      V.put($("guide-stats"),'<strong>'+entry.name+'</strong><p>'+ABOUT[props.type]+'</p>');
      V.put(form,MapForms.html(props.type,draftValues(props),{gates:M.gates(e.room),things:e.room.things}));
      opts.hidden=true;
    }else if(about){
      const elite=guide?$("elite").checked:mob.geo.elite;
      const d=C.stats(about,e.key,elite);
      V.put($("guide-stats"),'<strong>'+C.name(about)+'</strong><p>'+d.move+'　血量 '+d.hp+'　單次傷害 '+d.damage+
        (d.lv?'（等級 '+d.lv+'）':'')+'</p><p>'+d.about+'</p><p>'+d.weak+'</p>');
      opts.hidden=!guide;
    }
    $("selection").hidden=!pick||!direct||!!playBack;
    const values=pick?.kind==="thing"&&pick.t?selectedValues(pick,e.room):null,picked=$("selection-form");
    picked.hidden=!values;
    if(values)V.put(picked,values.note?'<p class="me-gear-note">'+values.note+'</p>'+(values.html||""):values.html);
    if(pick){
      const spec=M.types[pick.kind];
      V.put($("selection-info"),'<strong>'+V.esc(pick.name||spec?.text(pick.geo)||"")+'</strong>'+(pick.lock?'<p>'+V.esc(pick.lock)+'</p>':
        pick.off?'<p>這裡目前不會出怪。</p>':pick.still?'<p>'+V.esc(pick.when)+'。只能搬位置，種類和數量固定。</p>':pick.kind==="wave"?'<p>拖邊緣改範圍，拖中間搬整個出現區。</p>':''));
      const kindPick=$("direct-kind");
      kindPick.hidden=!mob||mob.off||!!mob.still;
      if(mob){
        V.put(kindPick,[...new Set(kinds.map(i=>i.group))].map(g=>'<optgroup label="'+g+'">'+kinds.filter(i=>i.group===g).map(i=>'<option value="'+i.id+'">'+V.esc(i.name)+'</option>').join("")+'</optgroup>').join(""));
        kindPick.value=mob.geo.kind;
      }
      const twin=spec?.copy(pick,e);
      $("direct-copy").hidden=!twin?.type||pick.kind==="thing"&&!twin.props||!!pick.off||!M.editable(e,pick.kind,pick.type);
      $("direct-delete").hidden=!pick.off&&!spec?.deletable(pick,e);
      $("direct-delete").textContent=pick.off?"放回":"刪除";
      $("direct-elite").hidden=!mob&&!["wall","wave"].includes(pick.kind)||!!pick.off||!!pick.still;
      $("direct-elite").textContent=mob?(mob.geo.elite?"改成普通":"改成菁英"):pick.kind==="wave"?"選這一波放怪":pick.geo?.top?"砌到頂":"改成半高";
    }
    $("play").disabled=api.busy();
    $("play").textContent=playBack?"結束試玩":"從這裡試玩";
    for(const b of box.querySelectorAll("button:not(#me-play)"))b.disabled=blocked;
    $("minus").disabled=blocked||!direct;
    $("plus").disabled=blocked||!direct;
  }
  const draft=entry=>drafts[entry.id]??={...entry.props};
  /* 表單要顯示的值：沒填的照零件原本的 */
  const draftValues=props=>MapEdits.values(M.buildThing({...props,x:0,y:M.G,floor:M.G,hang:24},"edit-draft"));
  /* 選到的東西能調什麼：寶箱內容、道具數量、機關寬度節奏、吊燈高度 */
  function selectedValues(pick,room){
    const t=pick.geo,type=t.type;
    if(type==="run-cache"){
      if(pick.origin.flag)return {note:"這個寶箱跟主線連動，內容不能改。"};
      return {note:"這間原本的寶箱。改內容只影響還沒打開過的人。",
        html:MapForms.html(type,MapEdits.values(t))+(t.loot?'<button type="button" id="me-loot-reset">恢復原本內容</button>':"")};
    }
    if(type==="run-lamp")return {html:MapForms.html(type,{height:(t.floor??M.G)-MapEdits.anchor(t).y})};
    return FORMS.test(type)?{html:MapForms.html(type,MapEdits.values(t),{gates:M.gates(room),things:room.things,picked:t})}:null;
  }
  function formChange(event){
    const root=event.target.closest(".me-form");
    if(!root||!enabled()||api.busy())return;
    const values=MapForms.read(root);
    if(root.id==="me-guide-form"){
      const entry=C.entries.find(i=>i.id===guide);
      if(entry){Object.assign(draft(entry),values);root._html=null;render()}
      return;
    }
    const e=env(),item=selected(e);
    if(item?.kind!=="thing")return;
    const t=item.geo;
    if(values.gear!==undefined&&!EditLoot.lootOk(values,GEAR)){root._html=null;render();feedback("寶箱不能是空的：至少放一樣。");return}
    const next=t.type==="run-lamp"?MapEdits.shifted(t,0,(t.floor??M.G)-values.height-MapEdits.anchor(t).y):MapEdits.tune({...t},values);
    const result=M.staged(e,edits=>M.types.thing.edit(e,edits,item,next));
    root._html=null;
    if(result.error){render();feedback(result.error);return}
    const room={...e.room,...MapEdits.original(e.room)};
    MapEdits._applyRoom(room,result.edits);
    const before=MapCheck.context(e.key),worse=MapCheck.changed(MapCheck.context(e.key,room),before).find(i=>i.level==="red"&&i.thing===item.id&&!MapCheck.PENDING.includes(i.code));
    if(worse){render();feedback(worse.text);return}
    apply(result);
    const left=MapCheck.gates(MapCheck.context(e.key)).find(i=>MapCheck.PENDING.includes(i.code));
    feedback("",left?.text||"改好了。");
  }
  function choose(i){
    guide=i.type==="mob"||FORMS.test(i.props?.type||"")?i.id:"";
    if(FORMS.test(i.props?.type||""))key=null; /* 設新東西的內容時，不同時攤著上一個選到的 */
    render();
  }
  const waveChoice=()=>{const v=$("wave-choice").value;return v==="mobs"?v:Number(v)};
  function option(i){
    return {...i,...(i.type==="thing"&&{props:{...draft(i)}}),wave:waveChoice(),count:M.limit(Math.trunc(Number($("count").value))||1,1,MapCheck.PACK.wave[1]),elite:$("elite").checked};
  }
  function paletteDown(event){
    const button=event.target.closest("button[data-entry]"),i=entries.find(o=>o.id===button?.dataset.entry);
    if(!i||event.button!==0||api.busy()||playBack)return;
    event.preventDefault();
    if(!enabled()){api.defaultMode();api.render()}
    choose(i);
    if(!M.editable(env(),i.type,i.props?.type)){
      inform(MapLocked.adding(api.room(),i.type,i.props?.type),true);return;
    }
    drag={type:"new",opts:option(i),id:event.pointerId,screen:at(event),room:api.key(),last:null};
    inform("拖到地圖上放開。");
  }
  const at=e=>({x:e.clientX,y:e.clientY});
  function hit(point){
    const e=getItems(env()),hits=e.items.filter(i=>touches(i,point));
    return hits.sort((a,b)=>{
      const rank=i=>i.lock?3:i.kind==="wave"?2:0,area=i=>(i.b.x2-i.b.x1)*(i.b.y2-i.b.y1);
      return rank(a)-rank(b)||area(a)-area(b);
    });
  }
  function select(item){
    guide="";key=item?.key||null;
    if(item?.kind==="wave"||item?.kind==="mob")$("wave-choice").value=String(item.wave);
    inform(item?.lock||"",!!item?.lock);api.deselectWall();api.render();
  }
  const handlesOf=item=>{const h=M.types[item.kind]?.handles;return typeof h==="function"?h(item):h||[]};
  /* 點到的地方算在這個東西上：本體，或移動台的另一頭 */
  const touches=(i,p)=>M.has(i.b,p)||!!i.end&&M.has(i.end,p);
  function part(item,p){
    const b=item.b,handles=handlesOf(item);
    if(item.end&&!M.has(b,p)&&M.has(item.end,p))return "end";
    if(!handles.length)return "body";
    const pad=Math.min(15,(b.x2-b.x1)/4),has=tag=>handles.includes(tag);
    if(has("l")&&p.x<b.x1+pad)return "l";
    if(has("r")&&p.x>b.x2-pad)return "r";
    if(has("t")&&p.y<b.y1+9)return "t";
    if(has("b")&&p.y>b.y2-9)return "b";
    return "body";
  }
  function mapDown(event){
    if(event.button!==0||api.busy()||drag)return;
    const screen=at(event),p=stage.world(screen),list=hit(p),chosen=list.find(i=>i.key===key),first=chosen||list[0];
    if(!chosen)select(first);
    if(first?.lock)inform(first.lock,true);
    event.preventDefault();
    resetBattleInput();resetSceneKeys();
    const c=stage.cam();
    layer.style.cursor=first?.lock?"not-allowed":"grabbing";
    drag={type:first?"move":"pan",item:first,list,from:p,screen,id:event.pointerId,room:api.key(),part:first&&part(first,p),
      scroll:[c.scrollX,c.scrollY],wasHeld:stage.held(),already:!!chosen,last:null};
    if(first)stage.hold();
  }
  function inCanvas(p){
    const r=stage.canvas().getBoundingClientRect();
    return p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom;
  }
  function recalc(d,p){
    if(d.type==="pan"){
      const r=stage.canvas().getBoundingClientRect(),v=stage.seen();
      stage.scrollTo(d.scroll[0]-(p.x-d.screen.x)*v.w/r.width,d.scroll[1]-(p.y-d.screen.y)*v.h/r.height);return;
    }
    if(d.item?.lock||d.item?.off)return;
    const e=getItems(env()),point=stage.world(p),kind=d.opts?.type??d.item.kind,spec=M.types[kind];
    const rounded=kind==="mob"?Math.round(point.y/10)*10:M.snap(point.y);
    const place=[M.snap(point.x),rounded,e.key].join(":");
    if(place===d.last)return;
    d.last=place;
    const g=d.opts?spec.spawn(point,d.opts,e):spec.move(d.item,point.x-d.from.x,point.y-d.from.y,d.part,e);
    if(d.opts?.top!==undefined&&kind==="wall")g.top=d.opts.top;
    const mob=kind==="mob",wave=d.opts?.wave??d.item?.wave,shape=mob?[g].flat():g;
    const change=edits=>d.opts?spec.add(e,edits,g,d.opts):spec.edit(e,edits,d.item,g);
    const reason=M.accepts(e,kind,shape,d.opts?d.opts:{wave,existing:true});
    const result=reason?{error:reason}:M.trial(e,change,kind,shape,wave);
    const moves=mob&&e.points.length?Clear.predict(e,e.points,wave,shape,d.item):[];
    d.preview={g,kind,shape,result,moves};
    feedback(result.error,[Clear.message(moves),result.warning].filter(Boolean).join(" ")||"放開滑鼠擺在這裡。");
  }
  function apply(result){
    if(result.error){feedback(result.error);return}
    key=result.key;guide="";
    api.change(api.key(),list=>list.splice(0,list.length,...result.edits));
    api.render();
    if(selected(env())?.kind==="wave")$("wave-choice").value=String(selected(env()).wave);
  }
  /* 能搬的是抓手、能拉寬的是雙箭頭、不能搬的是禁止；空白處拖了是移動畫面 */
  function cursorFor(item,p){
    if(!item)return "default";
    if(item.lock)return "not-allowed";
    const at=part(item,p);
    return at==="l"||at==="r"?"ew-resize":at==="t"||at==="b"?"ns-resize":"grab";
  }
  function pointer(event){
    const p=at(event);
    if(!drag){
      if(!layer.hidden&&event.type==="pointermove"&&event.target===layer){
        hover=hit(stage.world(p))[0]||null;
        layer.style.cursor=cursorFor(hover,stage.world(p));
      }
      return;
    }
    if(event.pointerId!==drag.id)return;
    const d=drag;
    if(event.type==="pointercancel"){cancel();return}
    if(!enabled()||api.busy()||d.room&&d.room!==api.key()){cancel();return}
    if(!d.moved&&Math.hypot(p.x-d.screen.x,p.y-d.screen.y)>=4)d.moved=true;
    d.pointer=p;
    if(d.moved&&(d.type==="pan"||inCanvas(p))){
      if(d.type==="new"&&!d.over){d.wasHeld=stage.held();stage.hold();d.over=true}
      recalc(d,p);
    }else if(d.moved&&d.type==="new"){d.preview=null;d.last=null;inform("拖到地圖上放開。")}
    if(event.type==="pointerup"){
      drag=null;layer.style.cursor=cursorFor(d.item,d.from||stage.world(p));
      if(d.type==="move"&&d.already&&!d.moved&&d.list.length>1){
        select(d.list[(d.list.findIndex(i=>i.key===key)+1)%d.list.length]);
      }
      if((d.type==="move"||d.over)&&!d.wasHeld&&!d.scrolled)stage.release();
      if(d.preview&&inCanvas(p)){
        apply(d.preview.result);
        if(!d.preview.result.error)feedback("",[Clear.message(d.preview.moves),d.preview.result.warning].filter(Boolean).join(" "));
      }else if(d.type==="new"&&d.moved)inform("");
    }
  }
  function cancel(){
    if(drag&&(drag.type==="move"||drag.over)&&!drag.wasHeld&&!drag.scrolled)stage.release();
    drag=null;inform("");
  }
  function action(name){
    if(!enabled()||api.busy())return;
    const e=env(),item=selected(e),spec=M.types[item?.kind];
    if(name==="clear"){cancel();select(null);return}
    if(!spec)return;
    if(name==="loot-reset"){const {loot,...next}=item.geo;apply(M.staged(e,edits=>spec.edit(e,edits,item,next)));return}
    if(name==="copy"){
      const opts=spec.copy(item,e);if(!opts?.type||opts.type==="thing"&&!opts.props)return;
      clipboard={opts,at:M.centre(item.b)};inform("已複製。按 ⌘V 貼上。");render();return;
    }
    if(item.still)return;
    if(name==="elite"&&item.kind==="wave"){
      $("wave-choice").value=item.wave;inform("下一隻怪會加到第 "+(item.wave+1)+" 波。");return;
    }
    if(name==="delete"&&!item.off&&!spec.deletable(item,e))return;
    const next=name==="delete"?(item.off?item.geo:null):
      item.kind==="wall"?{...item.geo,top:item.geo.top?0:M.G-200}:{...item.geo,elite:!item.geo.elite};
    const linked=!next&&item.type==="edit-gate"&&e.edits.some(o=>o.to?.gate===item.id);
    apply(M.staged(e,edits=>spec.edit(e,edits,item,next)));
    if(linked)inform("接在這扇鐵柵上的拉桿、壓板也一起刪掉了。");
  }
  function tweak(dx,dy){
    const e=env(),item=selected(e),spec=M.types[item?.kind];
    if(!spec||item.off)return;
    let next=spec.move(item,dx,dy,"body",e);
    if(item.kind==="mob"&&dy&&!MapCheck.AIRBORNE.test(item.geo.kind)){
      const x=item.geo.x,old=item.geo.top??M.G;
      const all=[M.G,...M.steps(e.room).filter(p=>p.when===undefined&&p.x1+10<=x&&p.x2-10>=x).map(p=>p.top)]
        .filter(y=>(y-old)*dy>0).sort((a,b)=>Math.abs(a-old)-Math.abs(b-old)),top=all[0];
      if(top===undefined){inform("這個方向沒有能站的石台。",true);return}
      next={...item.geo,top};if(top===M.G)delete next.top;
    }
    apply(M.staged(e,edits=>spec.edit(e,edits,item,next)));
  }
  function paste(){
    if(!clipboard)return;
    const e=env(),{opts,at}=clipboard,stageView=stage.seen(),inside=M.has({x1:stageView.x,x2:stageView.x+stageView.w,y1:stageView.y,y2:stageView.y+stageView.h},at);
    const p=inside?at:{x:stageView.x+stageView.w/2,y:stageView.y+stageView.h/2};
    const spec=M.types[opts.type];
    const offset=opts.type==="gap"||opts.type==="step"||opts.type==="wave"?opts.w+20:opts.type==="mob"?ENTRY_CALM.gap:80;
    for(const x of [p.x+offset,p.x-offset]){
      const g=spec.spawn({x,y:p.y},opts,e);
      if(opts.type==="wall")g.top=opts.top;
      if(M.accepts(e,opts.type,g,opts))continue;
      const result=M.trial(e,edits=>spec.add(e,edits,g,opts),opts.type,g,opts.wave);
      if(!result.error){apply(result);inform("已貼上。");return}
    }
    inform("旁邊放不下，請從選單拖一個到空處。",true);
  }
  function keyboard(type,event){
    if(!enabled()||api.busy())return false;
    const field=event.target.closest?.("input,select,textarea,[contenteditable]");
    if(field)return false;
    if(drag){
      if(type==="keydown"&&event.code==="Escape"){cancel();select(null)}
      event.preventDefault();event.stopImmediatePropagation();return true;
    }
    const command=event.metaKey||event.ctrlKey;
    const directions={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]};
    const click={
      Escape:()=>action("clear"),Delete:()=>action("delete"),Backspace:()=>action("delete"),
      KeyC:()=>action("copy"),KeyV:paste,KeyZ:()=>event.shiftKey?api.redo():api.undo()
    };
    const eventAction=command?(/^(KeyC|KeyV|KeyZ)$/.test(event.code)&&click[event.code]):
      (drag||key||guide)&&(click[event.code]&&!event.code.startsWith("Key")?click[event.code]:directions[event.code]&&(()=>tweak(...directions[event.code])));
    if(!eventAction&&!drag){
      if(type==="keydown"&&!key&&stage.held()&&/^(Arrow|Key[ADWS]$|Space)/.test(event.code))stage.release();
      return false;
    }
    if(type==="keydown"&&typeof eventAction==="function")eventAction();
    event.preventDefault();event.stopImmediatePropagation();return true;
  }
  function zoom(by,where){
    const c=stage.cam(),old=where&&stage.world(where);
    stage.hold();c.setZoom(M.limit(c.zoom+by,.6,2));
    if(where){const next=stage.world(where);stage.scrollTo(c.scrollX+old.x-next.x,c.scrollY+old.y-next.y)}
    $("zoom").textContent=Math.round(c.zoom*100)+"%";
  }
  function wheel(event){
    if(!enabled()||api.busy())return;
    event.preventDefault();event.stopPropagation();
    if(event.ctrlKey||event.metaKey){zoom(Math.sign(-event.deltaY)*.1,at(event));return}
    const c=stage.cam(),dy=event.deltaY/c.zoom,dx=event.deltaX/c.zoom;
    stage.scrollTo(c.scrollX+dx+(event.shiftKey||!api.room().rise?dy:0),c.scrollY+(event.shiftKey?0:dy));
  }
  function imageGhost(entry,b){
    let img=entry?.image,box=b;
    if(entry?.art){
      const {url,sheet,frames}=entry.art,{s,cols}=sheet,i=frames[0]??0;
      const w=b.x2-b.x1,h=b.y2-b.y1;
      return '<svg class="foe" x="'+b.x1+'" y="'+b.y1+'" width="'+w+'" height="'+h+'" viewBox="'+(i%cols*s.w)+' '+(Math.floor(i/cols)*s.h)+' '+s.w+' '+s.h+'"><image href="'+url+'" width="'+s.w*cols+'" height="'+s.h*Math.ceil(sheet.names.length/cols)+'"/></svg>';
    }
    if(!img)return "";
    return '<image href="'+img+'" x="'+box.x1+'" y="'+box.y1+'" width="'+(box.x2-box.x1)+'" height="'+(box.y2-box.y1)+'"/>';
  }
  /* 照遊戲裡的大小畫，腳踩在牠的站位上 */
  function fixedFoe(i){
    const art=C.art(i.foe.kind);if(!art)return V.rect("locked",i.b);
    const s=art.sheet.s,k=C.tall(i.foe.kind,i.foe.elite)/s.stature,x=M.centre(i.b).x,y1=i.foot-s.foot*k;
    return '<g class="ghost-foe">'+imageGhost({art},{x1:x-s.w*k/2,x2:x+s.w*k/2,y1,y2:y1+s.h*k})+"</g>";
  }
  /* 東西上方的字：名字；不能搬的下面多一行原因，靠邊時往畫面裡讓 */
  function caption(i,x,y,at,label){
    const why=i.lock||"",half=Math.max(label.length,why.length)*8+10,cx=M.limit(x,at.x+half,Math.max(at.x+half,at.x+at.w-half));
    const top=Math.max(at.y+18,y-(why?20:0));
    return V.words("hint",cx,top,label)+(why?V.words("why",cx,top+20,why):"");
  }
  let recorded=null;
  function shapes(e){
    const chosen=selected(e),preview=drag?.preview,at=stage.seen();
    const clearance=!e.room.arena&&(category==="怪"||chosen?.kind==="mob"||preview?.kind==="mob");
    let html=clearance?Clear.areas(e,e.points):"",front="";
    /* 拉桿、壓板接到哪一扇：在「機關」分類，或選到其中一樣時拉一條線 */
    const linking=category==="機關"||/^edit-(gate|lever|plate)$/.test(chosen?.type||"");
    if(linking)for(const i of e.items){
      const to=i.geo?.gate&&e.items.find(o=>o.id===i.geo.gate&&o.type==="edit-gate");
      if(!to)continue;
      const a=M.centre(i.b),z={x:to.geo.x,y:M.G-60};
      html+='<line class="track" x1="'+a.x+'" y1="'+a.y+'" x2="'+z.x+'" y2="'+z.y+'"/>';
    }
    for(const i of e.items){
      if(i.b.x2<at.x||i.b.x1>at.x+at.w||i.b.y2<at.y||i.b.y1>at.y+at.h)continue;
      const sel=i===chosen,b=i.b,{x,y}=M.centre(b);
      if(i.foe){ /* 不在波次裡的怪：半透明站在原地，腳下寫什麼時候出現 */
        const on=sel||i.key===hover?.key;
        html+=(on?V.rect((i.lock?"locked":"mob")+(sel?" selected":" hover"),b):"")+fixedFoe(i);
        front+=V.words("when",x,Math.min(at.y+at.h-8,i.foot+17),i.when);
        if(on)front+=caption(i,x,i.foot-C.tall(i.foe.kind,i.foe.elite)-4,at,i.name);
        continue;
      }
      if(i.lock&&!sel&&i.key!==hover?.key)continue;
      const bare=i.kind==="wave"?(i.off?"zone off":"zone"):i.off?"mob off":i.kind==="mob"?"mob":i.lock?"locked":"outline";
      const art=i.kind==="mob"&&!i.off&&imageGhost({art:C.art(i.geo.kind)},b);
      const shape=V.rect(bare+(sel?" selected":i.key===hover?.key?" hover":""),b)+(art||"");
      if(!sel&&i.key!==hover?.key&&i.kind!=="mob"&&i.kind!=="wave"){html+=shape;continue}
      const label=i.name||M.types[i.kind]?.text(i.geo)||"";
      if(i.end&&(sel||i.key===hover?.key)){ /* 移動台：另一頭畫虛框，拖它改終點 */
        const a=M.centre(b),z=M.centre(i.end);
        front+=V.rect("goto",i.end)+'<line class="track" x1="'+a.x+'" y1="'+a.y+'" x2="'+z.x+'" y2="'+z.y+'"/>'+V.words("hint",z.x,i.end.y1-6,"終點（可拖）");
      }
      if(sel)for(const edge of handlesOf(i)){
        const px=edge==="l"?b.x1:edge==="r"?b.x2:x,py=edge==="t"?b.y1:edge==="b"?b.y2:y;
        front+=V.rect("handle",{x1:px-5,x2:px+5,y1:py-5,y2:py+5});
      }
      if(linking&&i.type==="edit-gate"&&!sel&&i.key!==hover?.key)front+=V.words("hint",x,Math.max(at.y+18,b.y1-6),M.gateName(i.id));
      if(i.kind==="wave")front+=V.words("hint",x,y+5,"第 "+(i.wave+1)+" 波"+(i.off?"（關閉）":""));
      else if(sel||i.key===hover?.key)front+=caption(i,x,b.y1-6,at,label);
      html+=shape;
    }
    if(preview){
      const {kind,shape,result,moves}=preview,spec=M.types[kind];
      const list=kind==="mob"?shape:[kind==="thing"&&drag.opts?M.buildThing(shape):shape];
      let near;
      for(const g of list){
        const b=spec.box(g,e);near=b;
        front+=imageGhost(drag.opts,b)+V.rect(result.error?"invalid":"drop",b);
        const far=kind==="thing"&&M.endBox(g);if(far)front+=V.rect(result.error?"invalid":"goto",far);
      }
      if(near&&result.error)front+=V.words("danger",M.limit(M.centre(near).x,at.x+150,at.x+at.w-150),Math.max(at.y+22,near.y1-10),result.error);
      front+=Clear.markers(moves);
    }else if(chosen?.kind==="mob"&&!chosen.off){
      if(recorded?.e!==e||recorded.key!==chosen.key)
        recorded={e,key:chosen.key,moves:Clear.predict(e,e.points,chosen.wave,[chosen.geo],chosen)};
      const {moves}=recorded;
      front+=Clear.markers(moves);
      if(moves.length&&!alert)inform(Clear.message(moves));
    }
    return html+front;
  }
  function frame(time){
    requestAnimationFrame(frame);
    const dt=Math.min(.05,(time-last)/1000)||0;last=time;
    if(api.ready()&&api.open()&&api.room()){
      for(const card of $("catalog").querySelectorAll("button[data-entry] canvas")){
        const entry=entries.find(i=>i.id===card.parentNode.dataset.entry);V.paint(card,entry?.art,0);
      }
      if(!$("guide").hidden&&!$("guide-body").querySelector("canvas").hidden){
        const kind=guide||selected(env())?.geo.kind;if(kind)V.paint($("guide-body").querySelector("canvas"),C.art(kind),time);
      }
    }
    const show=enabled()&&scene()?.sys?.isActive()&&scene().hero&&!QuestUi.open;
    layer.hidden=!show;
    if(!show){if(drag)cancel();return}
    const r=stage.canvas().getBoundingClientRect(),v=stage.seen();
    const place=[r.left,r.top,r.width,r.height].join();
    if(layer.dataset.place!==place){
      layer.dataset.place=place;
      Object.assign(layer.style,{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
    }
    const vb=[v.x,v.y,v.w,v.h].join(" ");if(svg.getAttribute("viewBox")!==vb)svg.setAttribute("viewBox",vb);
    scene().invulnUntil=Math.max(scene().invulnUntil||0,scene().time.now+350); /* 編輯時陷阱傷不到人，不會被送回入口、鏡頭跳走；試玩才算數 */
    scene().pickupOffUntil=scene().time.now+350; /* 道具也一樣：擺的時候站上去不撿 */
    if(api.busy()){if(drawn){drawn="";svg.innerHTML=""}return}
    if(drag?.moved&&drag.pointer&&inCanvas(drag.pointer)&&drag.type!=="pan"&&!drag.item?.lock){
      const p=drag.pointer,dx=p.x<r.left+28?-1:p.x>r.right-28?1:0,c=stage.cam();
      const dy=api.room().rise?(p.y<r.top+20?-1:p.y>r.bottom-20?1:0):0;
      if(!dx&&!dy)drag.inside=true;
      if((dx||dy)&&(drag.inside||drag.type!=="new")){ /* 從右邊的面板拖進來會先擦過邊緣：進到畫面裡以後再靠邊才捲 */
        const old=[c.scrollX,c.scrollY];
        stage.scrollTo(c.scrollX+dx*570*dt,c.scrollY+dy*570*dt);
        if(old[0]!==c.scrollX||old[1]!==c.scrollY){drag.scrolled=true;recalc(drag,p)}
      }
    }
    const next=shapes(getItems(env()));
    if(next!==drawn){drawn=next;svg.innerHTML=next}
  }
  const snapshot=()=>{const c=stage.cam();return {x:c.scrollX,y:c.scrollY,zoom:c.zoom}};
  function restore(v){
    stage.cam().setZoom(v.zoom);stage.scrollTo(v.x,v.y);
    $("zoom").textContent=Math.round(v.zoom*100)+"%";
  }
  async function play(){
    if(api.busy())return;
    if(playBack){
      const back=playBack;
      playBack=null;
      api.testMobs(null);
      await api.enter(back.key,{startX:back.hero.x,startY:back.hero.y,walked:true});
      restore(back.view);api.render();return;
    }
    api.defaultMode();
    const e=env(),v=stage.seen(),hero=scene().hero,p={x:v.x+v.w/2,y:v.y+v.h/2};
    const x=Math.round(M.limit(p.x,46,M.width(e.room)-46)),y=M.anchored(e,x-10,x+10,p.y)??M.G;
    playBack={key:e.key,view:snapshot(),hero:{x:hero.x,y:hero.body.bottom}};
    cancel();stage.release();stage.cam().setZoom(1);api.testMobs(true);api.render();
    /* 每次試玩，新增的道具和寶箱（含改過內容的）都當沒拿過；只動編輯器自己的試玩紀錄 */
    const again=new Set(getItems(e).items.filter(i=>i.kind==="thing"&&(i.geo.loot||String(i.geo.id).startsWith("edit-"))).map(i=>i.geo.id));
    const world=zoneWorld(scene().quest.zoneId);
    world.chests=world.chests.filter(id=>!again.has(id));
    await api.enter(e.key,{startX:x,startY:y,walked:true});
  }
  return {
    mounts,render,keyboard,
    click(button){
      const d=button.dataset,id=button.id;
      if(d.category){category=d.category;$("object-search").value="";guide="";inform("");render();return true}
      if(d.entry){const i=entries.find(o=>o.id===d.entry);if(i)choose(i);return true}
      if(id==="me-play"){play();return true}
      const fn={"me-minus":()=>zoom(-.1),"me-plus":()=>zoom(.1),"me-direct-copy":()=>{action("copy");paste()},
        "me-direct-delete":()=>action("delete"),"me-loot-reset":()=>action("loot-reset"),"me-direct-clear":()=>action("clear"),"me-direct-elite":()=>action("elite")}[id];
      if(fn){fn();return true}return false;
    },
    clear(){key=null;guide="";cancel()},
    /* 點「檢查」裡的一項：畫面捲到出問題的地方，選到那一個。兩個舊工具開著、或跑圖房的怪和東西，照舊由它們接手（回傳 false） */
    focus(issue){
      if(!enabled()||M.isRun(api.room()))return false;
      const item=M.culprit(getItems(env()).items,issue),b=item?.b,box=issue.box;
      const x=Number.isFinite(issue.x)?issue.x:b&&(b.x1+b.x2)/2,y=box?(box.top+box.bottom)/2:b?(b.y1+b.y2)/2:undefined,c=stage.cam();
      cancel();select(item||null);
      if(Number.isFinite(x))stage.scrollTo(x-c.width/2,y===undefined?undefined:y-c.height/2);
      feedback(issue.level==="red"?issue.text:"",issue.text);api.render();
      return true;
    },
    leaving(){viewBack=!playBack&&enabled()&&stage.held()?snapshot():null},
    entered(same){cache=null;hover=null;if(!same){key=null;guide="";inform("");$("zoom").textContent="100%"}else if(viewBack)restore(viewBack);viewBack=null},
    playing:()=>!!playBack
  };
};
