"use strict";
/* 第 1 章「石巨人之廳」的畫面：石巨人、部件、動力爐、壓力針、扛人過谷、報路鳥。
   盤面規則在 puzzle-giant.js；房間位置與註冊在 zone-giant.js。 */
const GiantView=(()=>{
const key=n=>"c1g-"+n;
  /* 只取圖的一塊來用（回傳 frame 名稱；重進房間不重複登記） */
  const cutFrame=(s,tex,name,x,y,w,h)=>{const t=s.textures.get(tex);if(!t.has(name))t.add(name,0,x,y,w,h);return name};
const FLOOR=GROUND_Y+2,PART_W=110,PART_H=90;
/* 巨人各姿勢：圖的大小（遊戲像素）、為了讓腳不滑動的左右修正、三個槽的中心（相對圖左上角）、手掌頂面 */
const SIT={w:520,h:400,dx:0,slot:{foot:[141,330,0],body:[279,170,0],head:[272,60,0]}};
const POSE={
  base:{...SIT,img:"giant-base"},awake:{...SIT,img:"giant-awake"},
  wobble:{w:520,h:400,dx:-36,img:"giant-wobble",slot:{foot:[177,331,0],body:[270,159,-12],head:[205,60,-14]}},
  carry:{w:520,h:400,dx:28,img:"giant-carry",slot:{foot:[113,327,0],body:[233,167,0],head:[225,55,0]},palm:[443,116]},
  stand:{w:420,h:520,dx:-19,img:"giant-stand",slot:{foot:[110,437,0],body:[197,179,0],head:[195,61,0]},palm:[347,169]}
};
const PARTS=["foot","body","head"];

/* 空槽的淺浮雕：從坐姿圖上照部件的外形剪一塊下來，換姿勢時蓋在沒裝的槽上 */
function emptyTex(s,part){
  const k=key("empty-"+part);
  if(s.textures.exists(k))return k;
  if(!s.textures.exists(key("giant-base"))||!s.textures.exists(key("part-"+part)))return "";
  const base=s.textures.get(key("giant-base")).getSourceImage(),shape=s.textures.get(key("part-"+part)).getSourceImage();
  const r=base.width/SIT.w,w=Math.round(PART_W*r),h=Math.round(PART_H*r),[cx,cy]=SIT.slot[part];
  const tex=s.textures.createCanvas(k,w,h),c=tex.getContext();
  c.drawImage(shape,0,0,w,h);c.globalCompositeOperation="source-in";
  c.drawImage(base,cx*r-w/2,cy*r-h/2,w,h,0,0,w,h);c.globalCompositeOperation="source-over";
  tex.refresh();return k;
}

/* 一座坐著的石巨人。cfg：{x, s 縮放, slots:{部位:槽代號}, fixed:{部位:圖名}（本房不能動的部件）} */
function figure(s,cfg,filled){
  const k=cfg.s;
  const img=zoneImg(s,key("giant-base"),cfg.x,GROUND_Y+4,400*k,3.6,520*k);
  const holes={},fixed={};
  for(const part of PARTS){
    const t=emptyTex(s,part);
    if(t)holes[part]=s.add.image(0,0,t).setDisplaySize(PART_W*k,PART_H*k).setDepth(3.65).setVisible(false);
    if(cfg.fixed?.[part])fixed[part]=zoneImg(s,key(cfg.fixed[part]),0,0,PART_H*k,3.7,PART_W*k).setOrigin(.5);
  }
  const red=s.add.graphics().setDepth(5.5);
  const f={cfg,x:cfg.x,s:k,pose:"base",bob:0,rot:0,squash:1,img,bad:[],
    origin(){return {x:f.x+POSE[f.pose].dx*k,y:GROUND_Y+4+f.bob}},
    /* 圖上一點 → 畫面座標（跟著整尊的傾斜與壓扁走） */
    at(px,py){
      const P=POSE[f.pose],o=f.origin(),lx=(px-P.w/2)*k,ly=(py-P.h)*k*f.squash,a=f.rot*Math.PI/180;
      return {x:o.x+lx*Math.cos(a)-ly*Math.sin(a),y:o.y+lx*Math.sin(a)+ly*Math.cos(a)};
    },
    slot(part){const [px,py,r]=POSE[f.pose].slot[part];return {...f.at(px,py),a:r+f.rot}},
    palm(){const p=POSE[f.pose].palm||POSE.carry.palm;return f.at(p[0],p[1])},
    setPose(p){
      f.pose=p;const P=POSE[p];
      if(s.textures.exists(key(P.img)))img.setTexture(key(P.img));
      f.draw();
    },
    draw(){
      const P=POSE[f.pose],o=f.origin();
      img.setPosition(o.x,o.y).setAngle(f.rot).setDisplaySize(P.w*k,P.h*k*f.squash);
      for(const part of PARTS){
        const p=f.slot(part),hole=holes[part];
        /* 坐著（base）時空槽本來就刻在圖上；別的姿勢圖上是亮的浮雕，空槽要蓋回暗的 */
        hole?.setPosition(p.x,p.y).setAngle(p.a).setVisible(f.pose!=="base"&&!filled(f,part));
        fixed[part]?.setPosition(p.x,p.y).setAngle(p.a);
      }
      red.clear();
      if(f.bad.length){
        const a=.55+.35*Math.sin(s.time.now/140);
        for(const part of f.bad){const p=f.slot(part);red.lineStyle(5,0xff5a4a,a).strokeRoundedRect(p.x-PART_W*k/2-3,p.y-PART_H*k/2-3,PART_W*k+6,PART_H*k+6,12)}
      }
    }};
  f.draw();return f;
}

/* ===== 盤面本體 ===== */
const encode=st=>{
  const r={v:1,room:st.room,island:st.island,at:Object.entries(st.at).map(([k,v])=>k+":"+v)};
  const on=Object.keys(st.on).filter(k=>st.on[k]);if(on.length)r.on=on;
  const seen=["awake","awakeLow","awakeUp"].filter(k=>st.seen[k]);
  for(const k in st.seen.birdLit||{})seen.push("lit:"+k);
  if(seen.length)r.seen=seen;
  return r;
};
const decode=rec=>{
  if(!rec||!Array.isArray(rec.at))return null;
  const at={};for(const t of rec.at){const i=String(t).indexOf(":");if(i<1)return null;at[t.slice(0,i)]=t.slice(i+1)}
  const on={};for(const k of rec.on||[])on[k]=true;
  const seen={};for(const t of rec.seen||[]){if(t.startsWith("lit:"))(seen.birdLit||={})[t.slice(4)]=true;else seen[t]=true}
  return {v:rec.v,room:rec.room,island:rec.island,hold:null,at,on,seen};
};

const SMALL=56,GLYPH=64;
function itemArt(item){
  if(item.kind==="body")return {img:"part-"+(item.id==="bag"?"bag":item.id),w:PART_W,h:PART_H,size:"lg",held:.7,part:true};
  if(item.kind==="glyph")return {img:"glyph-"+item.motif,w:GLYPH,h:GLYPH,size:"md",held:.85};
  const img=item.shape==="round"?"power-"+item.value:item.chipped?"power-sun-chip":"power-"+item.emblem;
  return {img,w:SMALL,h:SMALL,size:"sm",held:.9};
}

function corePart(room,d){
  const s=room.s,L=d.layout,logic=PuzzleGiant,def=logic.ROOMS[L.board],zone=room.zoneId;
  const done=()=>room.done(L.flag);
  const load=()=>{
    const rec=decode(zoneWorld(zone).puzzle?.[room.key]);
    let st=rec?logic.load(L.board,rec):logic.start(L.board);
    /* 旗標已經解開、盤面沒跟上（兩份進度合併、測試補旗標）：擺成解開的樣子 */
    if(done()&&!rec)st=logic.solveState(L.board);
    return st;
  };
  let state=load(),rest=state,busy=false;
  const keep=()=>{const w=zoneWorld(zone);w.puzzle={...w.puzzle,[room.key]:encode(rest)};save()};
  const can=(type,id)=>logic.actions(state).some(a=>a.type===type&&a.id===id);
  const step=(type,id)=>{if(!can(type,id))return false;state=logic.apply(state,{type,id});return true};
  const occupant=slot=>logic.occupant(state,slot);
  const layoutKey=st=>JSON.stringify([Object.entries(st.at).sort(),Object.keys(st.on).filter(k=>st.on[k]).sort()]);

  /* ---------- 擺東西 ---------- */
  const figs=(L.giants||[]).map(cfg=>figure(s,cfg,(f,part)=>!!cfg.fixed?.[part]||!!cfg.slots?.[part]&&!!occupant(cfg.slots[part])));
  const figOfSlot=slot=>{for(const f of figs)for(const part of PARTS)if(f.cfg.slots?.[part]===slot)return [f,part];return null};
  const items={},art={};
  for(const item of Object.values(def.items)){
    const a=art[item.id]=itemArt(item),k=a.part?L.partScale:1;
    const sprite=zoneImg(s,key(a.img),L.pile[item.id],FLOOR,a.h*k,6,a.w*k);
    sprite.setDisplaySize(a.w*k,a.h*k);
    const label=typeof Ch1Board!=="undefined"?Ch1Board.itemTag("giant",L.board,item.id):"";
    const carryLabel=typeof Ch1Board!=="undefined"?Ch1Board.carryTag("giant",L.board,item.id):"";
    const badge=typeof Ch1BoardView!=="undefined"&&label?Ch1BoardView.bindTag(s,sprite,label,{dy:-8,size:11,depth:7.1,avoidTouch:true,hideWhen:()=>Carry.holding()===items[item.id]||def.slots[state.at[item.id]]?.kind==="power"}):null;
    items[item.id]={id:"c1g-"+item.id,sprite,tag:carryLabel,badge,size:a.size,held:a.held,onReturn:()=>{state=rest;layout();wall?.sync(false)}};
  }
  const height=id=>art[id].h*(art[id].part?L.partScale:1),width=id=>art[id].w*(art[id].part?L.partScale:1);
  /* 一樣東西在某個地方時：底邊中點與角度 */
  const spotOf=(id,loc)=>{
    if(loc.startsWith("home:"))return {x:L.pile[id],y:FLOOR,a:0,depth:6};
    const f=figOfSlot(loc);
    if(f){const p=f[0].slot(f[1]),a=p.a*Math.PI/180,half=height(id)/2;return {x:p.x-Math.sin(a)*half,y:p.y+Math.cos(a)*half,a:p.a,depth:3.7}}
    const q=L.sockets[loc];return {x:q.x,y:q.y+height(id)/2,a:0,depth:5.2};
  };
  const layout=()=>{
    for(const [id,loc] of Object.entries(state.at)){
      const it=items[id];
      if(loc==="held"){it.badge?.sync();continue}
      if(it.landing||Carry.holding()===it){it.badge?.sync();continue}
      const p=spotOf(id,loc),k=art[id].part?L.partScale:1;
      it.sprite.setPosition(p.x,p.y).setAngle(p.a).setDepth(p.depth).setDisplaySize(art[id].w*k,art[id].h*k);
      it.badge?.sync();
    }
    for(const [slot,bt] of Object.entries(slotBadgeMap)){
      const base=slotBaseTag[slot];if(!base)continue;
      const occ=occupant(slot);
      if(!occ){bt.setText(base);continue}
      const val=typeof Ch1Board!=="undefined"?Ch1Board.itemTag("giant",L.board,occ):"";
      const lines=base.split("\n");
      lines[0]=val?`${lines[0]} value="${val}"`:lines[0];
      bt.setText(lines.join("\n"));
    }
  };

  /* ---------- 動力爐、石座、壓力針 ---------- */
  const SLOT_TAG_POS={
    /* 坐著的巨人頭在 x 748（第 3 房）與 993（第 5 房）、高 190 起：標籤排在頭的兩側與頭頂上方，不蓋住頭和胸口的徽記 */
    "3":{slot_gold_round:[866,186],slot_square:[1010,186]},
    "5":{slot_1:[868,192],slot_2:[993,146],slot_3:[1118,192]},
    "8":{pwr_foot:[880,244],pwr_body:[1100,214],pwr_head:[1320,244]},
  };
  const narrow=text=>L.board==="8"?text:text.replace(" required>","\n required>"); /* 三個爐子靠得近：標籤折一行，才不會互相壓到 */
  const WALL_X={"2":350,"3":340,"4":440,"5":340,"7":760,"8":340};
  const sockets={},lids={},seats={},slotBadges=[],slotBadgeMap={},slotBaseTag={},tagLineSegs=[];
  const tagLines=s.add.graphics().setDepth(5.25);
  for(const [slot,q] of Object.entries(L.sockets||{})){
    const sl=def.slots[slot];
    if(typeof Ch1BoardView!=="undefined"&&typeof Ch1Board!=="undefined"){
      const stg=Ch1Board.slotTag("giant",L.board,slot);
      if(stg){
        const pos=SLOT_TAG_POS[L.board]?.[slot];
        if(sl.kind==="glyph"){
          const bt=Ch1BoardView.tag(s,stg,{x:q.x,y:q.base+14,size:11,depth:5.3,color:"#dbeafe",bg:"#1e293b"});
          if(bt)slotBadges.push(bt);
        }else if(pos){
          const [tx,ty]=pos;
          const bt=Ch1BoardView.tag(s,narrow(stg),{x:tx,y:ty,size:10.5,depth:5.35,color:"#dbeafe",bg:"#162233"});
          if(bt){
            slotBadges.push(bt);
            slotBadgeMap[slot]=bt;
            slotBaseTag[slot]=narrow(stg);
            const startY=bt.y+bt.displayHeight/2;
            const endY=Math.min(q.y-34,322);
            tagLines.lineStyle(1.5,0xd9b465,0.75).beginPath().moveTo(tx,startY).lineTo(q.x,endY).strokePath();
            tagLines.fillStyle(0xd9b465,0.85).fillTriangle(q.x-3,endY-5,q.x+3,endY-5,q.x,endY+1);
            tagLineSegs.push({slot,x1:tx,y1:startY,x2:q.x,y2:endY});
          }
        }
      }
    }
    if(sl.kind==="glyph"){
      const seat=zoneImg(s,key("glyph-seat"),q.x,q.base+2,40,4.6,80);seat.setDisplaySize(80,40);
      /* 這座要什麼紋：亮色刻在石座上，輪到這一座才看得見（前面的暗台沒亮就是一片黑） */
      const mark=zoneImg(s,key("glyph-"+sl.silhouette),q.x,q.base-3,34,4.7,34);mark.setDisplaySize(34,34).setTint(0xffe9a8);
      seats[slot]={seat,mark};continue;
    }
    /* 底座：和刻紋石座同一塊石料，拉到地面 */
    const top=q.y+22,h=q.base-top+3;
    zoneImg(s,key("glyph-seat"),q.x,q.base+2,h,4.2,96).setDisplaySize(96,h);
    const name=sl.shape==="round"?(sl.required?"slot-round-gold":"slot-round"):(sl.required?"slot-square-gold":"slot-square");
    sockets[slot]=zoneImg(s,key(name),q.x,q.y+32,64,4.4,64);sockets[slot].setOrigin(.5).setPosition(q.x,q.y).setDisplaySize(64,64);
    /* 石蓋：一塊蓋在爐口上的方石 */
    lids[slot]=s.add.image(q.x,q.y,key("lid")).setDisplaySize(72,70).setDepth(5.6);
  }
  let needle=null,needleAt=172,gaugeGlow=null;
  if(L.gauge){
    const {x,y}=L.gauge;
    const post=s.add.graphics().setDepth(3.9);post.fillStyle(0x2b2436,1).fillRect(x-7,y+32,14,GROUND_Y-y-32);
    const face=zoneImg(s,key("gauge"),x,y+35,70,4,120);face.setDisplaySize(120,70);
    needle=zoneImg(s,key("gauge-needle"),x,y+19,14,4.1,55);needle.setOrigin(.13,.5).setPosition(x,y+19).setDisplaySize(55,14).setAngle(-needleAt);
    gaugeGlow=s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x6dff9a).setScale(2.4).setDepth(3.8).setAlpha(0);
  }
  const degFor=v=>{
    const {min,max}=def.gauge,pts=[[0,172],[min-1,70],[min,42],[max,16],[max+1,-6],[99,-10]];
    for(let i=1;i<pts.length;i++){const [a,A]=pts[i-1],[b,B]=pts[i];if(v<=b)return A+(B-A)*(v-a)/(b-a||1)}
    return -10;
  };
  const swing=(deg,ms)=>{
    if(!needle)return;
    s.tweens.addCounter({from:needleAt,to:deg,duration:s.fxReduced?80:ms,ease:"Back.Out",onUpdate:t=>needle.setAngle(-t.getValue())});
    needleAt=deg;
  };
  const sockState=()=>{
    for(const [slot,x] of Object.entries(seats))x.mark.setVisible(def.slots[slot].open(state));
    for(const [slot,lid] of Object.entries(lids)){
      const open=def.slots[slot].open(state);
      if(open&&lid.visible){ /* 部位裝對了：石蓋掀開 */
        if(!lid.lifting){lid.lifting=true;s.fxDust(L.sockets[slot].x,L.sockets[slot].y+30,.7,.6);
          s.tweens.add({targets:lid,y:L.sockets[slot].y-46,alpha:0,duration:s.fxReduced?60:320,onComplete:()=>{lid.lifting=false;lid.setVisible(false)}})}
      }else if(!open){s.tweens.killTweensOf(lid);lid.lifting=false;lid.setVisible(true).setAlpha(1).setY(L.sockets[slot].y)}
    }
  };

  /* 第一個錯處亮紅框 */
  const flag=s.add.graphics().setDepth(6.4);let wrongSlot="",wrongUntil=0;
  const clearBad=()=>{wrongSlot="";for(const f of figs)f.bad=[]};
  const rest3=()=>{ /* 目前這個盤面，巨人該是什麼姿勢 */
    for(const f of figs){
      const full=PARTS.every(p=>f.cfg.fixed?.[p]||f.cfg.slots?.[p]&&occupant(f.cfg.slots[p])===def.slots[f.cfg.slots[p]].want);
      const up=done()?L.solvedPose||"awake":f.cfg.key==="low"?state.seen.awakeLow&&"awake":f.cfg.key==="up"?state.seen.awakeUp&&"awake":state.seen.awake&&(L.solvedPose||"awake");
      f.setPose(full&&up?up:"base");
    }
  };
  const wall=typeof Ch1BoardView!=="undefined"?Ch1BoardView.mountWall(room,"giant",L.board,()=>state,{x:WALL_X[L.board]??340,y:112}):null;
  const refresh=()=>{rest3();layout();sockState();if(needle)swing(done()?degFor(def.gauge.min):172,200);wall?.sync(false);L.changed?.(part)};

  /* ---------- 抱起、放下、拉桿 ---------- */
  const part={
    r:0,figs,items,L,rules:def,s,room,
    get state(){return state},get busy(){return busy},set busy(v){busy=v},get wrongSlot(){return wrongSlot},
    occupant,done,can,degFor,swing,
    dirty:()=>layoutKey(rest)!==layoutKey(logic.start(L.board)),
    clear:()=>{state=rest=logic.start(L.board);keep()},
    at:(id)=>state.at[id],
    heldId(){const h=Carry.holding();return h?Object.keys(items).find(k=>items[k]===h)||"":""},
    slotPoint(slot){
      const f=figOfSlot(slot);
      if(f){const p=f[0].slot(f[1]),k=f[0].s;return {x:p.x,y:p.y+PART_H*k/2,top:p.y-PART_H*k/2,w:PART_W*k}}
      const q=L.sockets[slot];return {x:q.x,y:def.slots[slot].kind==="glyph"?q.base-28:q.y+28,top:def.slots[slot].kind==="glyph"?q.base-92:q.y-28,w:64};
    },
    pilePoint(id){return {x:L.pile[id],y:FLOOR,top:FLOOR-height(id),w:width(id)}},
    pick(id){
      if(busy||!can("pick",id)||!Carry.pick(room,items[id]))return false;
      clearBad();step("pick",id);rest3();layout();sockState();if(needle)swing(172,200);wall?.sync(false);L.changed?.(part);
      room.idle=0;return true;
    },
    put(slot){
      const id=part.heldId();if(busy||!id||!can("put",slot))return false;
      const at=part.slotPoint(slot),to={x:at.x,y:def.slots[slot].kind==="power"?L.sockets[slot].y+height(id)/2:at.y,depth:figOfSlot(slot)?3.7:5.2};
      if(!Carry.drop(room,to,()=>refresh()))return false;
      step("put",slot);rest=state;keep();clearBad();room.idle=0;sockState();return true;
    },
    home(){
      const id=part.heldId();if(busy||!id)return false;
      const isle=state.island;
      if(!can("drop",isle)&&!can("drop",def.items[id].home))return false;
      if(!Carry.drop(room,{x:L.pile[id],y:FLOOR,depth:6},()=>refresh()))return false;
      if(!step("drop",isle))step("drop",def.items[id].home);
      rest=state;keep();return true;
    },
    /* 人走到哪一層，盤面就跟著換（邏輯的 go） */
    walk(island){
      if(state.island===island)return true;
      const seen=new Set([state.island]),queue=[[state,[]]];
      for(let i=0;i<queue.length;i++){
        const [st,path]=queue[i];
        for(const a of logic.actions(st)){
          if(a.type!=="go"||seen.has(a.id))continue;
          seen.add(a.id);const next=logic.apply(st,a);
          if(a.id===island){state=next;rest=state.hold?{...rest,island}:state;return true}
          queue.push([next,[...path,a]]);
        }
      }
      return false;
    },
    keep(){keep()},
    use(mech){
      if(busy||room.phase==="scene")return false;
      if(Carry.holding()){room.say0("手上還抱著石頭，先放下。");return false}
      const before=state;
      if(!step("use",mech)){room.say0(def.mechs[mech].isReset?"東西都還在原位。":"現在拉不動。");return false}
      rest=state;keep();room.idle=0;clearBad();
      if(state.lastRun&&state.lastRun!==before.lastRun)play(state.lastRun,before);
      else refresh();
      return true;
    },
    reset(mech){
      if(busy)return;
      if(done()){room.say0("這裡已經解開了。");return}
      Carry.cancel();
      const changed=Object.keys(state.at).filter(id=>state.at[id]!=="home:"+def.items[id].home);
      for(const id of changed)s.fxDust(items[id].sprite.x,items[id].sprite.y,.8,.6);
      if(!part.use(mech))return;
      zoneSfx("room-reset");
    },
    layout,refresh,
    showWrong(slot){wrongSlot=slot;wrongUntil=s.time.now+2600}
  };

  /* 一個動作的演出 */
  const lock=(ms,after)=>{busy=true;room.cutscene(ms,()=>{busy=false;after?.()})};
  function play(run,before){
    wall?.sync(false);
    if(run.kind==="reset"){refresh();return}
    if(run.status==="sit_back"){sitBack(run);return}
    if(run.status==="power_fail"){powerFail(run);return}
    L.run?.(part,run,before);
  }
  /* 裝錯：撐起身子、搖搖晃晃、滑稽地坐回去；搖的地方就是錯處 */
  function sitBack(run){
    const f=figs.find(f=>Object.values(f.cfg.slots||{}).includes(run.wobble[0]))||figs[0];
    const bad=run.wobble.map(slot=>PARTS.find(p=>f.cfg.slots[p]===slot)).filter(Boolean);
    zoneSfx("giant-stand",1.15);
    f.setPose("wobble");f.bob=0;
    const tick=s.time.addEvent({delay:16,loop:true,callback:()=>{f.draw();layout()}});
    s.tweens.addCounter({from:0,to:1,duration:s.fxReduced?200:900,onUpdate:t=>{const k=t.getValue();f.rot=Math.sin(k*Math.PI*6)*4*(1-k*.4)}});
    lock(s.fxReduced?500:1550,()=>{tick.remove();f.rot=0;f.squash=1;f.bad=bad;rest3();f.bad=bad;f.draw();layout();
      room.say0(run.wobble.some(slot=>!occupant(slot))?"牠撐不起來：亮紅框的地方還空著。":"牠坐回去了：亮紅框的地方裝得不對。")});
    room.later(s.fxReduced?250:950,()=>{ /* 一屁股坐回去 */
      f.rot=0;f.setPose("base");f.bad=bad;layout();zoneSfx("giant-sit");s.fxShake(260,.009);
      for(const dx of [-150,-60,60,150])s.fxDust(f.x+dx*f.s,GROUND_Y+4,1.6,.8);
      s.tweens.addCounter({from:.9,to:1,duration:360,ease:"Back.Out",onUpdate:t=>{f.squash=t.getValue()},onComplete:()=>{f.squash=1}});
    });
  }
  function powerFail(run){
    const e=run.firstError;
    const reason=(e.reason==="too_low"&&e.slot&&!occupant(e.slot))?"missing_required":e.reason;
    const level=reason==="too_low"||reason==="too_high";
    zoneSfx("switch-throw");
    lock(level?1150:700);
    if(level){
      swing(degFor(run.needle),420);
      room.later(460,()=>{
        part.showWrong(def.gauge.slots[0]);
        for(const slot of def.gauge.slots)if(occupant(slot))s.tweens.add({targets:items[occupant(slot)].sprite,x:"+=5",yoyo:true,repeat:3,duration:50});
        if(reason==="too_high"){zoneSfx("gauge-steam");s.fxShake(220,.006);
          s.fxBurst(L.gauge.x+40,L.gauge.y,{n:22,dir:-Math.PI/2,spread:1.1,speed:[90,260],grav:-60,colors:[0xffffff,0xdfe8ff],ttl:[320,720],scale:1.6});
          room.say0("壓力太大，蒸氣噴出來了！");
        }else room.say0("指針沒到綠色區，力氣不夠。");
      });
      return;
    }
    part.showWrong(e.slot);swing(172,200);
    const occ=occupant(e.slot);
    if(occ)s.tweens.add({targets:items[occ].sprite,x:"+=6",yoyo:true,repeat:3,duration:55});
    room.say0({missing_required:"亮紅框的槽一定要裝。",wrong_shape:"亮紅框那一塊，形狀跟槽對不上。",chipped:"那塊石頭缺了一角。",
      wrong_emblem:"徽記對不起來。",wrong_mark:"那塊石頭的刻痕不合。"}[reason]||"亮紅框的地方不對。");
  }

  part.marks=()=>{for(const [slot,x] of Object.entries(seats))x.mark.setVisible(def.slots[slot].open(state))};
  part.update=()=>{
    const h=s.hero;
    if(!busy&&L.islandAt&&h?.body){const isle=L.islandAt(part);if(isle)part.walk(isle)}
    for(const it of Object.values(items))it.badge?.sync();
    flag.clear();
    if(wrongSlot&&s.time.now<wrongUntil){
      const p=part.slotPoint(wrongSlot);
      flag.lineStyle(5,0xff5a4a,.55+.35*Math.sin(s.time.now/130)).strokeRoundedRect(p.x-p.w/2-6,p.top-6,p.w+12,p.w+12,10);
    }
    for(const f of figs)if(f.bad.length)f.draw();
    /* 站上高廊、人剛好在目標那行字底下時，字先收起來，不壓在頭上 */
    const g=room.goalT;if(g&&!room.riding)g.setVisible(!(h?.body&&h.body.bottom<=260&&Math.abs(h.x-s.cameras.main.scrollX-585)<g.width/2+40));
    L.update?.(part);
  };
  part.solved=(flag2,now)=>{if(flag2!==L.flag)return;rest3();layout();sockState();L.solvedArt?.(part,now);if(!now){zoneSfx("puzzle-solved");wall?.sync(true,{solvedJustNow:true})}};
  part.dispose=()=>{part.rideStop?.();wall?.dispose();tagLines.destroy();for(const it of Object.values(items))it.badge?.destroy();for(const bt of slotBadges)bt.destroy();busy=false;L.dispose?.(part)};
  part.arrive=()=>{L.arrive?.(part)};
  part.wall=wall;
  part.tagLineSegs=tagLineSegs;
  room.giant=part;
  rest3();layout();sockState();
  if(needle&&done()){needleAt=degFor(def.gauge.min);needle.setAngle(-needleAt)}
  return part;
}

/* ===== 按上的位置：石堆、槽 ===== */
const SAY_EMPTY={body:"石像上有一塊凹下去的淺浮雕，大小剛好放得下一塊方石。",power:"空槽。要放一顆動力石進去。",glyph:"石座上刻著淺淺的紋路，上面是空的。"};
function spotPart(room,d){
  const board=room.giant;
  if(d.slot){
    const sl=board.rules.slots[d.slot];
    const use=()=>{
      const held=board.heldId(),occ=board.occupant(d.slot);
      if(board.done()){room.say0("石巨人已經醒了，別拆牠。");return}
      if(!sl.open(board.state)){room.say0(sl.kind==="glyph"?"那座石台還是暗的。":"石蓋蓋著。先把對的部位裝上。");return}
      if(held){
        if(occ){room.say0("這裡已經有一塊了，先把它拿下來。");return}
        if(!board.put(d.slot))room.say0("這塊放不進這個槽。");
      }else if(occ)board.pick(occ);
      else room.say0(SAY_EMPTY[sl.kind]);
    };
    return {r:d.r??54,use,putHeld:()=>board.can("put",d.slot)&&board.put(d.slot),
      get glowAt(){const p=board.slotPoint(d.slot);return [p.x,(p.y+p.top)/2]},
      focus:()=>board.slotPoint(d.slot),
      mark:()=>{
        if(board.done())return "seen";
        if(board.heldId())return board.can("put",d.slot)?"new":"shut";
        /* 門閂扣住以後，左邊那尊身上的石頭要拆下來重用：亮出來 */
        const occ=board.occupant(d.slot);
        return sl.giant==="low"&&board.state.on.latch_down&&occ&&board.can("pick",occ)?"new":"seen";
      }};
  }
  const id=d.item,usable=()=>{const held=board.heldId();return held?held===id:board.at(id)==="home:"+board.rules.items[id].home};
  const act=()=>{if(board.heldId())board.home();else board.pick(id)};
  return {r:d.r??46,
    get use(){return !board.done()&&usable()?act:undefined},
    putHeld:()=>!board.done()&&usable()&&board.home(),
    get glowAt(){const p=board.pilePoint(id);return [p.x,(p.y+p.top)/2]},
    focus:()=>board.pilePoint(id),
    mark:()=>board.heldId()?"seen":"new"};
}

/* 拉桿：拉下去喚醒巨人；解開以後同一根桿子用來叫巨人扛人（ride＝房間給的函式） */
function leverPart(room,d){
  const s=room.s,board=room.giant;
  softShadow(s,d.x,GROUND_Y+4,80,13,.6);
  const im=zoneImg(s,key("wake-lever"),d.x,GROUND_Y+6,100,6.3,70);
  const bt=typeof Ch1BoardView!=="undefined"?Ch1BoardView.tag(s,"<button>",{x:d.x,y:GROUND_Y-158,size:11,depth:6.5,color:"#dbeafe",bg:"#1e293b"}):null;
  const pull=()=>{s.tweens.add({targets:im,angle:14,duration:110,yoyo:true,hold:120});zoneSfx("switch-throw")};
  return {r:56,glowAt:[d.x,GROUND_Y-60],
    mark:()=>board.done()||board.heldId()?"seen":"new",
    dispose:()=>bt?.destroy(),
    use:()=>{
      if(board.busy)return;
      if(board.heldId()){room.say0("手上還抱著石頭，先放下。");return}
      if(board.done()){if(d.ride){pull();d.ride(board)}else room.say0("石巨人已經醒了。");return}
      pull();room.tried(board.L.flag);board.use(d.mech);
    }};
}

function resetPart(room,d){
  const s=room.s,board=room.giant;
  softShadow(s,d.x,GROUND_Y+4,80,14,.6);
  const im=zoneImg(s,key("reset-bell"),d.x,GROUND_Y+5,82,6.4,54);
  room.plate(d.x,GROUND_Y-102,"歸位鈴");
  return {r:50,glowAt:[d.x,GROUND_Y-50],upOnly:true,mark:()=>"seen",
    use:()=>{s.tweens.add({targets:im,angle:{from:-9,to:9},duration:90,yoyo:true,repeat:2,onComplete:()=>im.setAngle(0)});board.reset(d.mech)}};
}

/* 解開後叫巨人的地方（對岸、高廊上） */
function callPart(room,d){
  const s=room.s,board=room.giant,B=d.base;
  const g=s.add.graphics().setDepth(3.4);
  g.fillStyle(0x2b2436,1).fillRect(d.x-4,B-74,8,74);g.fillStyle(0xc9a227,1).fillCircle(d.x,B-80,13);g.lineStyle(2,0x5a4410,1).strokeCircle(d.x,B-80,13);
  return {r:56,
    get use(){return board.done()?()=>{if(!board.busy)d.ride(board)}:undefined},
    mark:()=>"seen",glowAt:[d.x,B-80],
    update:()=>g.setVisible(board.done())};
}

/* ===== 扛人 ===== */
/* 巨人把人托在手掌上走過去。fromX＝在哪裡接人，toX＝走到哪裡，land＝{x,y} 把人放在哪；走完自己回原位。done 在人站穩後呼叫。 */
function ride(board,f,fromX,toX,land,done){
  const room=board.room,s=board.s,h=s.hero,calm=s.fxReduced,home=f.cfg.x;
  const T=calm?{up:150,hop:200,rise:120,walk:380,down:120}:{up:330,hop:430,rise:320,walk:1150,down:250};
  board.busy=true;room.riding=true;room.phase="scene";room.halt();h.body.enable=false;
  let carrying=false,off={x:0,y:0},tick=null;
  const set=(x,y)=>{h.setPosition(x,y);h.setVelocity(0,0);s.syncHeroBody()};
  const paint=()=>{f.draw();board.layout();
    if(room.riding)room.goalT?.setVisible(false); /* 扛人時主角會升到目標那行字的位置：這段先收起來 */
    if(carrying){const p=f.palm();set(p.x+off.x,p.y+off.y)}};
  const hop=(to,ms,arc,end)=>{
    const from={x:h.x,y:h.y};
    s.tweens.addCounter({from:0,to:1,duration:ms,onUpdate:t=>{const k=t.getValue();set(from.x+(to.x-from.x)*k,from.y+(to.y-from.y)*k-arc*Math.sin(Math.PI*k))},onComplete:end});
  };
  /* 換姿勢時手掌位置會跳：人從舊位置順著移到新位置，腳不離開手掌 */
  const morph=(pose,ms,end)=>{
    const a=f.palm();f.setPose(pose);const b=f.palm();
    off={x:a.x-b.x,y:a.y-b.y};const o={...off};
    s.tweens.addCounter({from:1,to:0,duration:ms,onUpdate:t=>{const k=t.getValue();off={x:o.x*k,y:o.y*k}},onComplete:()=>{off={x:0,y:0};end()}});
  };
  const stride=(to,ms,end)=>{
    const from=f.x,steps=Math.max(2,Math.round(Math.abs(to-from)/150));let last=0;
    s.tweens.addCounter({from:0,to:1,duration:ms,onUpdate:t=>{
      const k=t.getValue(),n=Math.floor(k*steps);
      f.x=from+(to-from)*k;f.bob=-Math.abs(Math.sin(k*steps*Math.PI))*14;f.rot=Math.sin(k*steps*Math.PI)*1.4;
      if(n!==last&&n<=steps){last=n;s.fxShake(130,.005);zoneSfx("stone-put-lg",.7);s.fxDust(f.x-90*f.s,GROUND_Y+4,1.7,.8);s.fxDust(f.x+90*f.s,GROUND_Y+4,1.7,.8)}
    },onComplete:()=>{f.x=to;f.bob=0;f.rot=0;end()}});
  };
  tick=s.time.addEvent({delay:16,loop:true,callback:paint});
  board.rideStop=()=>{tick?.remove();tick=null;carrying=false;room.riding=false;room.goalT?.setVisible(true);if(h.body)h.body.enable=true};
  const kneel=()=>{f.setPose("carry");zoneSfx("giant-stand");s.fxShake(300,.004);
  room.later(T.up,()=>hop(f.palm(),T.hop,110,()=>{
    carrying=true;paint();
    room.later(120,()=>morph("stand",T.rise,()=>stride(toX,T.walk,()=>morph("carry",T.down,()=>{
      room.later(120,()=>{
        carrying=false;
        hop(land,T.hop,80,()=>{
          h.body.enable=true;room.place(land.x,land.y);s.fxDust(land.x,land.y+2,.9,.7);
          room.riding=false;room.goalT?.setVisible(true);room.phase=room.puzzleOpen?"puzzle":"explore";
          done?.();
          f.setPose("stand");
          stride(home,T.walk*.7,()=>{tick?.remove();tick=null;room.goalT?.setVisible(true);board.rideStop=null;board.busy=false;f.setPose("awake");board.layout()});
        });
      });
    }))));
  }));};
  /* 人在對岸叫牠：先走過去接，再蹲下讓人上手掌 */
  if(Math.abs(fromX-f.x)>5){f.setPose("stand");zoneSfx("giant-stand");stride(fromX,T.walk*.7,kneel)}else kneel();
}

return {key,cutFrame,POSE,figure,corePart,spotPart,leverPart,resetPart,callPart,ride,encode,decode,FLOOR,PART_W,PART_H};
})();

if(typeof Castle!=="undefined"){
  Castle.registerPart("giant-core",GiantView.corePart);
  Castle.registerPart("giant-spot",GiantView.spotPart);
  Castle.registerPart("giant-lever",GiantView.leverPart);
  Castle.registerPart("giant-reset",GiantView.resetPart);
  Castle.registerPart("giant-call",GiantView.callPart);
}
