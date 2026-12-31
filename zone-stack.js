"use strict";
/* v90 第 1 章 關 1 疊石庭（ch1-stack）：房間資料與盤面畫面。
   盤面規則全部在 puzzle-stack.js（哪樣可以拿、哪個凹槽放得下、下層被壓住抽不走、歸位、讀檔驗證）；
   這裡只管把它畫成能走能跳的房間：石頭搬運用 carry.js，走到哪裡就是站在哪座「島」。
   房：1 前廳 ← 岔路廳；往左 2 大中小 ↓ 3 雙框分段 ← 4 兩種架子 ← 5 雙塔（上面是密室 10）↓
       6 採石坑（伏擊）→ 7 架中架 → 8 倒塔重建 → 9 守衛房。 */
(function registerStack(){
  if(typeof Castle==="undefined"||typeof ZONES==="undefined"||typeof PuzzleStack==="undefined"||typeof Carry==="undefined")return;
  const ZID="ch1-stack",ART="assets/hd90/stack/",F=GROUND_Y;
  /* 還沒到的圖：背景借石匠庭院、道具由 canvas 畫替身；圖到了改這張表 */
  const TEX={
    "c1s-bg-yard":ART+"bg-stack-yard.webp","c1s-bg-tower":ART+"bg-stack-tower.webp","c1s-bg-quarry":ART+"bg-stack-quarry.webp",
    ...Object.fromEntries(["big","mid","small","one","two","three","twin","dot","core"].map(n=>["c1s-stone-"+n,ART+"stone-"+n+".webp"])),
    ...Object.fromEntries(["frame-wide","frame-half","framed-block","framed-post","rubble","rubble-slide","rack-flat-hook","rack-legs","plank-1","plank-2","plank-3","rail-1","rail-2","rail-3","seat-big","seat-glow","latch","gate","gate-hook","mason","key","ruin-tower"].map(n=>["c1s-"+n,ART+n+".webp"])),
    "c1s-reset-bell":"assets/hd82/reset-bell.webp",
    ...Object.fromEntries(["deep","left","right"].map(n=>["m-chasm-"+n,"assets/hd86/chasm-"+n+".webp"])),
    "c1s-chest-shut":"assets/hd83/chest-shut.webp","c1s-chest-open":"assets/hd83/chest-open.webp"
  };

  /* ---------- 歸位鈴的替身圖（共用鈴圖沒載到時） ---------- */
  const canvas=(s,key,w,h,paint)=>{
    if(!s.textures.exists(key)){const t=s.textures.createCanvas(key,w,h);paint(t.getContext(),w,h);t.refresh()}
    return key;
  };
  const box=(c,x,y,w,h,fill,line="#20243a")=>{c.fillStyle=fill;c.fillRect(x,y,w,h);c.strokeStyle=line;c.lineWidth=4;c.strokeRect(x+2,y+2,w-4,h-4)};
  /* 盤面上每一樣東西長什麼樣 */
  const MASON_FACE=ART+"mason.webp";
  const itemTexture=(N,id)=>{
    const stone={big:N==="5"?"twin":"big",medium:"mid",left:"mid",right:"mid",small:"small",one:"one",two:"two",three:"three",dot:N==="8"?"core":"dot"}[id];
    return stone?"c1s-stone-"+stone:id==="rack"?"c1s-rack-flat-hook":"c1s-frame-"+id;
  };

  /* ---------- 各房的擺法 ---------- */
  /* mirror＝盤面左右翻過來畫（往西走的那幾間）。left＝左邊多留的地板：手機搖桿佔左下約 220 px，
     鏡頭到了房間左緣就不能再讓位，要按的東西得自己往右挪（右邊有 padR，不用留） */
  const LAYOUT={2:{mirror:true},3:{left:150},4:{mirror:true},5:{mirror:true},7:{left:150},8:{left:140}};
  const geo=N=>{
    const room=PuzzleStack.rooms[N],cfg=LAYOUT[N],left=cfg.left||0,W=Math.max(1170,room.width+left),off=Math.max(left,(W-room.width)/2);
    const X=x=>cfg.mirror?off+room.width-x:off+x;
    const span=(a,b)=>cfg.mirror?[X(b),X(a)]:[X(a),X(b)];
    return {room,cfg,W,X,span};
  };
  const G=Object.fromEntries(Object.keys(LAYOUT).map(N=>[N,geo(N)]));
  /* 石台在畫面上的左右緣：出口台接到畫面邊，走出去就換房。盤面控制器與資料檢查共用這一份 */
  const ledgeSpan=(N,id)=>{
    const g=G[N],room=g.room,site=room.sites[id],door=room.sites[room.door];
    let [x1,x2]=g.span(site.left,site.right);
    if(id===room.door){if(g.X(door.x)<g.W/2)x1=0;else x2=g.W}
    return [x1,x2];
  };

  /* 畫面高度比盤面矮一成：最高的台子（盤面 120）畫在 155，主角頭才不會頂出畫面、跳得過缺口 */
  const K=.9,VY=y=>F-(F-y)*K;
  /* 坑上的凹槽放在手邊按得到的地方（盤面 x 往岸邊／橋頭挪這麼多） */
  const REACH={4:{"bridge-1":-50,"bridge-2":-50,"bridge-3":-50},7:{"bridge-1":60,"bridge-2":60},8:{"bridge-core":-30}};
  /* 哪個凹槽裡的東西正撐著哪一段路：人踩在上面時不能抽走 */
  const COVER={4:{"bridge-1":"bridge-1","bridge-2":"bridge-2","bridge-3":"bridge-3"},7:{"bridge-1":"bridge-1","bridge-2":"bridge-2"},8:{"bridge-mount":"bridge-base","bridge-core":"bridge-end"}};
  /* 缺口：踩下去回到剛剛站穩的地方 */
  const PITS={3:()=>[[G[3].X(646),G[3].X(890)]],4:()=>[G[4].span(986,1372)]};
  /* 第 4 房的坑分三段，圓點槽放了石頭的那一段就鋪平（盤面 x） */
  const FILLS={4:{"bridge-1":[986,1112],"bridge-2":[1112,1227],"bridge-3":[1227,1372]}};

  /* ---------- 盤面控制器 ---------- */
  function board(part,N){
    const s=part.s,g=G[N],room=g.room,key="stack-"+N,flag=key;
    const record=()=>zoneWorld(ZID).puzzle?.[key];
    const restore=()=>{
      const r=record(),base=PuzzleStack.start(N);
      if(!r)return base;
      const at={...base.at};
      for(const v of r.at||[]){const i=v.indexOf(":");if(i>0)at[v.slice(0,i)]=v.slice(i+1)}
      const on=Object.fromEntries((r.on||[]).map(id=>[id,true])),seen=r.seen?.includes("key")?{key:true}:undefined;
      return PuzzleStack.load(N,{v:1,room:String(N),island:base.island,hold:null,at,on,...(seen&&{seen})});
    };
    let state=restore();
    const persist=()=>{
      const w=zoneWorld(ZID);(w.puzzle||(w.puzzle={}))[key]={at:Object.entries(state.at).map(([i,l])=>i+":"+l),on:Object.keys(state.on),seen:state.seen?["key"]:[]};save();
    };
    const done=()=>part.done(flag);
    const view=y=>typeof y==="number"?VY(y):y;
    const siteY=(id,st=state)=>{if(N==="4"&&id.startsWith("bridge-"))return F;const y=room.sites[id].y;return view(typeof y==="function"?y(st):y)};
    const slotY=(id,st=state)=>{const y=room.slots[id].y;return view(typeof y==="function"?y(st):y)};
    const stairBase=id=>F-(id.at(-1)-1)*90*K;
    const has=id=>Object.values(state.at).includes(id);
    /* 架子上的石頭：底邊坐在架子上，不是地面 */
    const slotBase=(id,item)=>{
      if(/^stair-/.test(id))return stairBase(id);
      const y=slotY(id)??F;
      /* 橋上的石頭和掛上去的架子沉進橋面：頂面和走路的高度齊平 */
      return /^(bridge-|mount)/.test(id)?y+room.items[item].height*K:y;
    };
    const homeSpot=(island,id)=>({x:g.X(room.homes[island]?.[id]??room.sites[island].x),y:siteY(island)});
    const spotOf=id=>{const loc=state.at[id];return loc.startsWith("home:")?homeSpot(loc.slice(5),id):{x:g.X(room.slots[loc].x),y:slotBase(loc,id)}};

    /* 盤面規則問答：人能不能走到、搆不搆得到由房間裡的實際位置決定，這裡只問規則 */
    const probe=(island,hold)=>{const at={...state.at};if(hold)delete at[hold];return {...state,island,hold:hold||null,at}};
    const can=(type,id,island,hold)=>PuzzleStack.actions(probe(island,hold)).some(a=>a.type===type&&a.id===id);
    const islandOf=id=>{const loc=state.at[id];return loc.startsWith("home:")?loc.slice(5):room.slots[loc].island};
    const commit=(type,id,island,hold)=>{
      const before=probe(island,hold),next=PuzzleStack.apply(before,{type,id});
      if(next===before)return false;
      state={...next,island:room.entry,hold:null};
      return true;
    };

    /* 東西的圖 */
    const sprites={};
    const depthOf=id=>{const loc=state.at[id];if(!loc||loc.startsWith("home:"))return 6.2;
      if(/^(bridge-|mount)/.test(loc))return 2.7;
      return 5.4+(470-(slotY(loc)??F))/1000};
    for(const [id,it] of Object.entries(room.items)){
      const w=it.width;
      const im=s.add.image(0,0,itemTexture(N,id)).setOrigin(.5,1).setDisplaySize(w,it.height*K);
      const label=typeof Ch1Board!=="undefined"?Ch1Board.itemTag("stack",N,id):"";
      const carryLabel=typeof Ch1Board!=="undefined"?Ch1Board.carryTag("stack",N,id):"";
      const badge=typeof Ch1BoardView!=="undefined"&&label?Ch1BoardView.bindTag(s,im,label,{dy:-8,size:12,depth:7.1,hideWhen:()=>Carry.holding()===sprites[id]}):null;
      sprites[id]={id,w,sprite:im,tag:carryLabel,badge,size:it.width>=150?"lg":it.width>=70&&it.height>=80?"md":"sm",held:it.width>=300?.34:it.width>=150?.56:.62,onReturn:()=>refresh(true)};
    }

    /* 單向平台：從上面踩得住、從下面跳得穿。判斷用上一步的腳底位置，矮一點的跳不會被「吸」上去 */
    const plats=[];
    const platform=(x1,x2,y,on)=>{
      const z=s.add.zone((x1+x2)/2,(y??F)+8,x2-x1,16);s.physics.add.existing(z,true);
      const c=s.physics.add.collider(s.hero,z,null,()=>{const b=s.hero.body;return on()&&b.velocity.y>=-1&&b.prev.y+b.height<=z.body.y+3});
      (s.platformColliders||(s.platformColliders=[])).push(c);
      const p={z,c,x1,x2,y};plats.push(p);return p;
    };
    const slotArt=s.add.graphics().setDepth(5.3);
    const dyn=[];
    const ledges=[];
    const drawn=paint=>{const n=s.children.list.length;paint();return s.children.list.slice(n)};
    for(const [id,site] of Object.entries(room.sites)){
      if(N==="4"&&id.startsWith("bridge-"))continue;      /* 坑上鋪的石頭當地面，見 FILLS */
      const y=typeof site.y==="function"?null:site.y;
      if(y!==null&&y>=F-2)continue;                       /* 地面的島不用另外做平台 */
      const [x1,x2]=ledgeSpan(N,id);
      /* 石塔的頂面就是石頭本身；第 3 房的上層石台另外整條畫 */
      const stonework=y!==null&&(id==="bridge-base"||!/-top$|^stair-|-base$|-mid$/.test(id))&&!(N==="3"&&y===350),top=y===null?F:VY(y);
      /* v93 台子中間有往下的缺口：踏面分成兩段，缺口的蓋子由 passage.js 管 */
      const cuts=Passage.holes(key).filter(o=>o.dir==="down"&&Math.abs(Passage.y(o)-top)<4).map(o=>Passage.range(o));
      const parts=cuts.reduce((all,[from,to])=>all.flatMap(([a,b])=>to<=a||from>=b?[[a,b]]:[[a,from],[to,b]].filter(([m,n])=>n-m>8)),[[x1,x2]]);
      if(stonework){
        const im=drawn(()=>{for(const [a,b] of parts)if(!s.roomLedge({ledge:"stone"},{x1:a,x2:b,top})){for(const cx of [a+22,b-22])stoneCorbel(s,cx,top+22);stoneSlab(s,a,top,b-a,20)}});
        if(N==="3"&&y<F&&y>350)im.push(s.add.image((x1+x2)/2,F+44,"c1s-framed-post").setOrigin(.5,1).setDisplaySize(x2-x1,F+44-top-8).setDepth(4.5)); /* 框起來的碎石撐著踏面 */
        ledges.push({id,site,im,x:(x1+x2)/2,y:top,shown:null});
      }
      for(const [a,b] of parts){const p=platform(a,b,top,()=>site.open(state)&&siteY(id)!==null);if(y===null)dyn.push({id,p})}
    }
    if(N==="3"){const [,b]=g.span(345,646),top=VY(350);drawn(()=>{if(!s.roomLedge({ledge:"stone"},{x1:0,x2:b,top}))stoneSlab(s,0,top,b,22)})}

    /* 碎石、框成的石塊、堵路的坡 */
    const extra={};
    if(N==="3"){
      extra.loose=s.add.image(g.X(520),VY(350)+2,"c1s-rubble").setOrigin(.5,1).setDisplaySize(250,56).setDepth(4.4);
      /* 碎石坡左邊是平直切面，貼著前廳台子的牆 */
      extra.slide=s.add.image(g.X(646),F+4,"c1s-rubble-slide").setOrigin(.04,1).setDisplaySize(236,150).setDepth(6.3);
      part.walls.push({x:g.X(668),half:12,solid:true,art:extra.slide,on:()=>state.at.wide==="whole",msg:()=>"整框太高了，碎石滑下去把下去的路堵住了。"});
    }
    if(N==="8"){
      extra.loose=s.add.image(g.X(700),F+4,"c1s-rubble").setOrigin(.5,1).setDisplaySize(330,80).setDepth(4.4);
      extra.cover=s.add.image(g.X(900),F+4,"c1s-rubble").setOrigin(.5,1).setDisplaySize(200,62).setDepth(6.4);
      extra.block=s.add.image(g.X(room.slots.whole.x+20),F+4,"c1s-framed-block").setOrigin(.5,1).setDisplaySize(150,75).setDepth(4.6);
    }
    /* 拉桿與鑰匙 */
    const ctl={};
    for(const [id,c] of Object.entries(room.controls)){
      const x=g.X(c.x),y=VY(c.y);
      ctl[id]=id==="key"?s.add.image(x,y-44,"c1s-key").setDisplaySize(50,30).setDepth(6.1)
        :s.add.image(x,y+2,"c1s-latch").setOrigin(.5,1).setDisplaySize(48,64).setDepth(4.9);
      part.plate(x,y<200?y+40:y-90,id==="key"?"鑰匙":c.name); /* 高台上的名牌放台子下面，才不會壓到上方的目標字 */
    }
    /* 出口的石閘：拉桿扣住（第 4 房）／拿到鑰匙並拆回石頭（第 7 房）才升起來 */
    let gate=null;
    if(N==="4"||N==="7"){
      const x=N==="4"?g.X(1372):g.X(1080),bottom=N==="4"?F:VY(135),shut=()=>N==="4"?!state.on.latch:!done();
      const w=N==="4"?60:36,h=N==="4"?230:124,size=N==="4"?40:26;
      gate={im:s.add.image(x,bottom+4,"c1s-gate").setOrigin(.5,1).setDisplaySize(w,h).setDepth(6.6),
        hook:s.add.image(x+w/2,bottom+4-h+size*.8,"c1s-gate-hook").setDisplaySize(size,size).setDepth(6.7),shut};
      part.walls.push({x,half:16,solid:true,art:gate.im,shake:()=>{Barrier.shake(s,gate.im);Barrier.shake(s,gate.hook)},on:()=>shut()&&(N==="4"||s.hero.body.bottom<bottom+40),msg:()=>N==="4"?"石閘扣著。找找高處的拉桿。":"石閘還沒開。"});
    }

    /* 架子：階梯架一段一塊刻紋橫木（Ⅰ Ⅱ Ⅲ）＋斜撐；平橋架一段一組圓點；大石有自己的石座 */
    const rails=[];const slotBadges=[];
    for(const [id,sl] of Object.entries(room.slots)){
      const x=g.X(sl.x),n=+id.at(-1);
      if(/^stair-/.test(id)){
        const top=stairBase(id);
        s.add.image(x,top-2,"c1s-plank-"+n).setOrigin(.5,0).setDisplaySize(100,30).setDepth(4.7);
        if(top<F){const h=F+4-(top+26);s.add.tileSprite(x,top+26,88,h,"c1s-rack-legs").setOrigin(.5,0).setTileScale(.6,.6).setDepth(4.6)}
      }else if(/^bridge-\d$/.test(id))rails.push({id,im:s.add.image(x,F,"c1s-rail-"+n).setOrigin(.5,0).setDisplaySize(96,28).setDepth(2.6)});
      else if(id==="base-slot")s.add.image(x,F+8,"c1s-seat-big").setOrigin(.5,1).setDisplaySize(190,30).setDepth(4.8);
      if(typeof Ch1BoardView!=="undefined"&&typeof Ch1Board!=="undefined"){
        const stg=Ch1Board.slotTag("stack",N,id);
        if(stg){const sy=/^stair-/.test(id)?stairBase(id)+12:(slotY(id)??F)+16;
          const bt=Ch1BoardView.tag(s,stg,{x,y:sy,size:11,depth:5.35,color:"#dbeafe",bg:"#1e293b"});if(bt)slotBadges.push(bt)}
      }
    }
    const boardState=()=>{
      const h=Carry.holding(),id=h&&sprites[h.id]===h?h.id:null,at={};
      for(const k of Object.keys(state.at).sort())at[k]=(k===id||String(state.at[k]).startsWith("home:"))?"home:off":state.at[k];
      return {...state,at};
    };
    const WALL_POS={"3":{x:740,y:112},"5":{x:870,y:150}};
    const wall=typeof Ch1BoardView!=="undefined"?Ch1BoardView.mountWall(part,"stack",N,boardState,WALL_POS[N]||{x:660,y:112}):null;

    /* ---------- 畫面跟著盤面更新 ---------- */
    let openSlots=null;
    function refresh(quiet){
      /* 第 8 房：整框套著碎石時畫成一塊框石，框單獨拿在手上或放到別處才看得到框 */
      const whole8=N==="8"&&state.at.wide==="whole"&&heldId()!=="wide"; /* 抱起來了就算拆下，盤面要放下才改 */
      if(N==="8")sprites.wide.sprite.setAlpha(whole8?0:1);
      for(const [id,o] of Object.entries(sprites)){
        if(Carry.holding()===o||o.landing||!state.at[id]){o.badge?.sync();continue}
        const p=spotOf(id);o.sprite.setPosition(p.x,p.y).setDisplaySize(o.w,room.items[id].height*K).setDepth(depthOf(id)).setVisible(true);
        o.badge?.sync();
      }
      for(const l of ledges){
        const open=l.site.open(state);if(open===l.shown)continue;
        for(const im of l.im)im.setVisible(open);
        if(open&&l.shown===false&&!quiet)for(const dx of [-22,22])s.fxDust(l.x+dx,l.y+6,1.2,.7);
        l.shown=open;
      }
      for(const {id,p} of dyn){const y=siteY(id);if(y!==null&&y!==p.y){p.y=y;p.z.setPosition(p.z.x,y+8);p.z.body.updateFromGameObject()}}
      if(N==="3"){extra.loose.setVisible(!state.at.wide?.startsWith("whole")&&!has("split-left")&&!has("split-right"));extra.slide.setVisible(state.at.wide==="whole")}
      if(N==="8"){const clear=has("split-left")&&has("split-right");extra.cover.setVisible(!clear);extra.block.setVisible(whole8);extra.loose.setVisible(!whole8)}
      for(const [id,im] of Object.entries(ctl)){
        const used=state.on[id]||state.seen?.[id];
        if(id==="key")im.setVisible(!used);else im.setFlipX(!!used);
      }
      if(gate){gate.im.setVisible(gate.shut());gate.hook.setVisible(gate.shut())}
      if(FILLS[N]){ /* 坑裡鋪了石頭的段落當地面 */
        const holes=Object.entries(FILLS[N]).filter(([slot])=>!has(slot)).map(([,[a,b]])=>{const [x1,x2]=g.span(a,b);return {from:x1,to:x2}}).sort((a,b)=>a.from-b.from);
        const joined=[];for(const h of holes){const last=joined.at(-1);if(last&&h.from<=last.to+.5)last.to=h.to;else joined.push({...h})}
        part.data.gaps=joined;
        for(const [slot,[a,b]] of Object.entries(FILLS[N]))if(!extra["fill-"+slot]){const [x1,x2]=g.span(a,b);extra["fill-"+slot]=platform(x1,x2,F,()=>has(slot))}
      }
      for(const {id,im} of rails){
        const y=N==="4"?F+18:slotY(id);
        im.setVisible(y!==null&&!(N==="7"&&!has("mount")));
        if(y!==null)im.setY(y-2).setAlpha(room.slots[id].open(state)||has(id)?1:.45);
      }
      const now=Object.keys(room.slots).filter(id=>room.slots[id].open(state)&&!has(id));
      if(openSlots&&!quiet)for(const id of now)if(!openSlots.includes(id)&&id.match(/mid|top|mount|bridge|stair/)){
        const x=g.X(room.slots[id].x),y=slotY(id)??F;zoneSfx("slab-grow");s.fxSpark(x,y-6,1.2,0xffe38a);
      }
      openSlots=now;
      wall?.sync(false);
    }
    /* 凹槽發光邊：空著而且放得上去就亮；手上的東西放得進去時閃得更亮 */
    const glows={};
    function drawSlots(time){
      slotArt.clear();for(const im of Object.values(glows))im.setVisible(false);
      const held=heldId();
      for(const [id,sl] of Object.entries(room.slots)){
        if(done()||has(id)||!sl.open(state))continue;
        const fits=held&&can("put",id,sl.island,held),x=g.X(sl.x),y=(N==="4"&&id.startsWith("bridge-"))?F:/^stair-/.test(id)?stairBase(id):slotY(id)??F;
        const w=id==="base-slot"?(N==="5"?190:180):sl.frame?92:64,a=fits?.75+(s.fxReduced?0:.25*Math.sin(time/130)):.38;
        const glow=glows[id]||(glows[id]=s.add.image(0,0,"c1s-seat-glow").setBlendMode(Phaser.BlendModes.ADD).setDepth(5.25));
        glow.setPosition(x,y-4).setDisplaySize(w+34,30).setAlpha(a).setVisible(s.textures.exists("c1s-seat-glow"));
        slotArt.lineStyle(fits?3:2,0xffe38a,a).strokeRoundedRect(x-w/2,y-7,w,10,4);
      }
    }
    const heldId=()=>{const h=Carry.holding();return h&&sprites[h.id]===h?h.id:null};
    /* 全部條件都成立：扣住（石頭不能再搬），出口打開 */
    function check(){
      if(!done()&&room.unlocked(state)){part.solve(flag);zoneSfx("gate-open");s.fxShake(240,.004);refresh(true);wall?.sync(true,{solvedJustNow:true})} /* 解開以後再畫一次：石閘要收起來，並自動放大網頁石板 */
    }

    function pick(id){
      if(done()){part.say0("石頭已經扣住了。");return}
      const island=islandOf(id),o=sprites[id];
      if(!can("pick",id,island))return;
      if(!Carry.pick(part,o))return;
      part.tried(flag);refresh(true);
    }
    function put(slot){
      const id=heldId();if(!id||!commit("put",slot,room.slots[slot].island,id))return false;
      const o=sprites[id],p=spotOf(id);persist();
      return Carry.drop(part,{x:p.x,y:p.y,depth:depthOf(id)},()=>{
        if(room.slots[slot].frame){const wood=slot==="whole"||slot.startsWith("split");zoneSfx(wood?"frame-fall":"rack-click");
          if(slot==="whole"&&N==="3"){s.fxShake(360,.007);for(let dx=-60;dx<=60;dx+=40)s.fxDust(g.X(734)+dx,F+2,1.8,.85)}}
        else if(id==="dot"||id==="rack"||slot.startsWith("stair")||slot.startsWith("bridge"))zoneSfx("rack-click");
        refresh();check();
      });
    }
    function drop(island){
      const id=heldId();if(!id||!commit("drop",island,island,id))return false;
      const p=spotOf(id);persist();return Carry.drop(part,{x:p.x,y:p.y,depth:6.2},()=>refresh(true));
    }
    function use(id){
      if(done()||!can("use",id,room.controls[id].island))return;
      commit("use",id,room.controls[id].island,null);persist();
      const x=g.X(room.controls[id].x),y=VY(room.controls[id].y);
      zoneSfx(id==="key"?"rack-click":"switch-throw");s.fxSpark(x,y-40,1.4,0xffe38a);s.fxShake(120,.003);
      if(id==="key")part.say0("拿到石鑰匙了，收進口袋。");else part.say0("拉桿扣住了。");
      refresh(true);check();
    }
    function reset(x){
      Carry.cancel();
      if(done()){part.say0("這裡已經扣好了，不用歸位。");return}
      state={...PuzzleStack.apply({...state,island:x,hold:null},{type:"use",id:"reset"}),island:room.entry,hold:null};
      persist();zoneSfx("room-reset");playCue("prop-bell",1.1);
      for(const o of Object.values(sprites))o.sprite.setVisible(true);
      refresh(true);for(const o of Object.values(sprites))s.fxDust(o.sprite.x,o.sprite.y+2,.8,.6);
      if(part.entryPoint)part.place(...part.entryPoint);
    }
    /* 這個凹槽在哪裡按得到；人正踩在那塊石頭上時不讓抽走 */
    const reachX=slot=>g.X(room.slots[slot].x+(REACH[N]?.[slot]||0));
    const standingOn=slot=>{const under=COVER[N]?.[slot];if(!under)return false;const [a,b]=g.span(...(FILLS[N]?.[slot]||[room.sites[under].left,room.sites[under].right])),h=s.hero;
      return h.x>a&&h.x<b&&Math.abs(h.body.bottom-(siteY(under)??F))<6};
    const layoutKey=st=>JSON.stringify([Object.entries(st.at).sort(),Object.keys(st.on).filter(k=>st.on[k]).sort()]);
    const dirty=()=>layoutKey(state)!==layoutKey(PuzzleStack.start(N)),clear=()=>{state=PuzzleStack.start(N);persist()};
    return {dirty,clear,N,g,room,sprites,reachX,standingOn,gateShown:()=>!!gate?.im.visible,get state(){return state},wall,heldId,done,can,islandOf,siteY,slotY,slotBase,spotOf,pick,put,drop,use,reset,refresh,drawSlots,check,
      dispose(){wall?.dispose();for(const o of Object.values(sprites))o.badge?.destroy();for(const bt of slotBadges)bt.destroy();for(const p of plats)p.c.destroy();if(PITS[N])part.data.gaps=PITS[N]().map(([from,to])=>({from,to}))}};
  }

  /* 深坑：蓋掉 stonePit 的平直斷面和亮白條，用共用的手繪斷崖（石階、石頭要畫在它上面） */
  function chasm(s,from,to){
    const gap=to-from;
    for(const o of s.children.list){const k=o.texture?.key;if(k==="stone-pit-"+gap||k==="stone-broken1"||k==="stone-broken-1")o.setVisible(false)}
    if(!["deep","left","right"].every(n=>s.textures.exists("m-chasm-"+n)))return;
    s.add.image(from-16,GROUND_Y,"m-chasm-deep").setOrigin(0,0).setDisplaySize(gap+32,74).setDepth(2.3);
    s.add.image(from-84,GROUND_Y,"m-chasm-left").setOrigin(0,0).setDisplaySize(118,74).setTint(0xc0ccdf).setDepth(2.35);
    s.add.image(to+84,GROUND_Y,"m-chasm-right").setOrigin(1,0).setDisplaySize(118,74).setTint(0xc0ccdf).setDepth(2.35);
  }

  /* ---------- 第 9 房守衛：疊錯的石匠像（招式與圖在 quest-foes.js 的 ch1GuardBoss("mason")） ---------- */
  const GUARD_WON="stack-guard",GUARD_CLUE="疊石庭・";
  const beaten=()=>zoneWorld(ZID).solved.includes(GUARD_WON);
  const sDemo=(label,code,body)=>({label,code,html:typeof Ch1Board!=="undefined"?Ch1Board.demoHtml(label,body):body});
  const sEsc=s=>typeof Ch1Board!=="undefined"&&Ch1Board.esc?Ch1Board.esc(s):String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const guessNote=(c,it)=>`<p class="note err">你猜的是「${sEsc(it.options[c])}」，跟實際結果不同。</p>`;
  const pickItem=(iid,group,kind,prompt,options,why,demo)=>({id:iid,group,kind,prompt,options,ans:0,why,shuffle:true,demo});
  const QUIZ={type:"pick",keepCorrect:true,rule:"石匠像要聽排得清清楚楚的 HTML 答案",count:3,reducedCount:2,reduceAt:3,hintAt:2,submitLabel:"說給石匠像聽",
    items:[
      pickItem("ol1","ol-ul","view","石板顯示有先後步驟「1.拔栓 2.推門 3.進城」，應該用哪組標籤？",
        ["<ol> 包 <li>","<ul> 包 <li>","三個 <p>"],
        "有先後順序、換了會做錯時用 <ol> 包 <li>；<ul> 換過去不再表示先後。",
        c=>c===1?sDemo("你選的 <ul> 實際結果","<ul><li>拔栓</li><li>推門</li><li>進城</li></ul>","<ul><li>拔栓</li><li>推門</li><li>進城</li></ul><p class=\"note err\">變成圓點清單，不再表示有先後的步驟。</p>")
          :sDemo("你選的三個 <p> 實際結果","<p>拔栓</p><p>推門</p><p>進城</p>","<p>拔栓</p><p>推門</p><p>進城</p><p class=\"note err\">變成三個獨立段落，沒有編號順序。</p>")),
      pickItem("ol2","ol-ul","code","把泡麵步驟（撕蓋、加熱水、等三分鐘）換到 <ul> 裡，會有什麼差別？",
        ["仍有排列順序，但不再表示「有先後的步驟」","網頁會把項目隨機打亂","網頁會報錯拒絕顯示"],
        "<ul> 仍照你寫的順序排，只是語意上不再代表步驟有先後。",
        (c,it)=>sDemo("<ul> 原碼實際結果","<ul><li>撕蓋</li><li>加熱水</li><li>等三分鐘</li></ul>","<ul><li>撕蓋</li><li>加熱水</li><li>等三分鐘</li></ul>"+guessNote(c,it)+"<p class=\"note\">仍照寫的順序出現，只是語意不表示先後。</p>")),
      pickItem("p1","para","bug","<p>掉了一隻鐵鞋\n誰偷吃滷蛋</p> 想分兩段卻擠在一起，怎麼修？",
        ["拆成兩個 <p>","多按幾次 Enter 換行","把 <p> 改成 <h3>"],
        "原始碼換行網頁通常不跟著換行；要分成兩個段落就用兩個 <p>。",
        c=>c===1?sDemo("你選的多按 Enter 實際結果","<p>掉了一隻鐵鞋\n\n\n誰偷吃滷蛋</p>","<p class=\"err\">掉了一隻鐵鞋 誰偷吃滷蛋</p><p class=\"note\">原始碼裡多按 Enter 換行，網頁通常還是擠在同一段。</p>")
          :sDemo("你選的改成 <h3> 實際結果","<h3>掉了一隻鐵鞋\n誰偷吃滷蛋</h3>","<h3 class=\"err\">掉了一隻鐵鞋 誰偷吃滷蛋</h3><p class=\"note\">變成三級標題，仍然擠在同一行且層級錯誤。</p>")),
      pickItem("p2","para","view","兩則不同公告在網頁上分上下兩塊，原始碼通常是哪一種？",
        ["兩個 <p> 分開包","一個 <p> 中間換行","一段沒有標籤的純文字"],
        "要分兩段就寫兩個 <p>，不是靠原始碼裡按換行。",
        c=>c===1?sDemo("你選的一個 <p> 中間換行","<p>明天停課\n週五交回條</p>","<p class=\"err\">明天停課 週五交回條</p><p class=\"note\">沒用兩個 p，瀏覽器通常不會照換行分段。</p>")
          :sDemo("你選的純文字實際結果","明天停課\n週五交回條","<div class=\"raw err\">明天停課 週五交回條</div><p class=\"note\">純文字沒有段落標籤，換行也不會自動分兩段。</p>")),
      pickItem("h1","heading","code","<h1>石骨城宵禁</h1><h2>城門時辰</h2> 在網頁上呈現什麼關係？",
        ["主標底下掛著次標（建議一頁一個 h1）","兩個毫無關係、只是字一大一小的句子","系統禁止使用 h2，必須改 h1"],
        "h1～h3 是內容的主從層級，字變小只是預設樣子；建議一頁一個 h1。",
        (c,it)=>sDemo("原碼實際階層","<h1>石骨城宵禁</h1>\n<h2>城門時辰</h2>","<h1>石骨城宵禁</h1><h2>城門時辰</h2>"+guessNote(c,it)+"<p class=\"note\">先立主標，次標才有地方掛（建議一頁一個 h1）。</p>")),
      pickItem("h2","heading","bug","把小提醒設成 <h1>，只因為想把字放大。這有什麼問題？",
        ["主從層級亂了，h1 該留給整頁主題","<h1> 不能放中文字","瀏覽器會自動把它縮小"],
        "h1～h3 表達主從關係，不是用來調字體大小；建議一頁一個 h1。",
        (c,it)=>sDemo("錯用 <h1> 的實際結果","<h1>（提醒）請關燈</h1>\n<h2>石骨城宵禁</h2>","<h1 class=\"err\">（提醒）請關燈</h1><h2>石骨城宵禁</h2>"+guessNote(c,it)+"<p class=\"note\">字一樣能顯示且不會自動縮小，但主從層級亂了。</p>")),
      pickItem("u1","ul-list","view","露營必帶清單（手電筒、雨衣、水壺，沒規定先後）適合用哪組標籤？",
        ["<ul> 包 <li>","<ol> 包 <li>","<h1>～<h3>"],
        "沒有先後順序的項目放 <ul>，每一項用 <li>。",
        c=>c===1?sDemo("你選的 <ol> 實際結果","<ol><li>手電筒</li><li>雨衣</li><li>水壺</li></ol>","<ol><li>手電筒</li><li>雨衣</li><li>水壺</li></ol><p class=\"note err\">變成有編號的步驟，誤表先後順序。</p>")
          :sDemo("你選的 <h1>～<h3> 實際結果","<h1>手電筒</h1><h2>雨衣</h2><h3>水壺</h3>","<h1>手電筒</h1><h2>雨衣</h2><h3>水壺</h3><p class=\"note err\">變成層層遞減的標題，不是並列清單。</p>")),
      pickItem("u2","ul-list","code","<ul><li>鹽</li><li>蔥</li><li>薑</li></ul> 畫面上會長什麼樣？",
        ["三個圓點項目，沒有編號","自動從一排到三","全部黏成一句話"],
        "<ul> 預設顯示圓點項目符號，代表並列且不強調先後。",
        (c,it)=>sDemo("<ul> 原碼實際結果","<ul><li>鹽</li><li>蔥</li><li>薑</li></ul>","<ul><li>鹽</li><li>蔥</li><li>薑</li></ul>"+guessNote(c,it)+"<p class=\"note\">實際呈現三個圓點項目，沒有數字編號。</p>")),
      pickItem("n1","nest","bug","想在「清溝」底下放工具子清單，<ul> 該放在哪裡？",
        ["放進「清溝」那個 <li> 裡面","直接貼在最外層 <ol> 外面","放進 <h1> 標題裡"],
        "子清單要放在所屬的 <li> 裡面，才看得出它屬於那一項。",
        c=>c===1?sDemo("你選的放在 <ol> 外面","<ol><li>搬桌</li><li>清溝</li></ol>\n<ul><li>掃把</li></ul>","<ol><li>搬桌</li><li>清溝</li></ol><ul class=\"err\"><li>掃把</li></ul><p class=\"note\">子清單跑到外面，看不出屬於「清溝」。</p>")
          :sDemo("你選的放進 <h1> 裡","<h1>大掃除<ul><li>掃把</li></ul></h1>","<h1 class=\"err\">大掃除<ul><li>掃把</li></ul></h1><p class=\"note\">標題裡不該塞清單，也沒有掛在「清溝」底下。</p>")),
      pickItem("n2","nest","view","網頁上「2. 清溝」底下縮排著「• 掃把」，表示原碼怎麼寫？",
        ["第二個 <li> 裡面包著 <ul>","兩個平行的 <p>","一個 <h3> 包著 <ol>"],
        "子清單包在第二個 <li> 裡，所以會縮排在它底下。",
        c=>c===1?sDemo("你選的兩個平行 <p>","<p>清溝</p><p>掃把</p>","<p>清溝</p><p>掃把</p><p class=\"note err\">只是兩段平行文字，沒有編號也沒有縮排階層。</p>")
          :sDemo("你選的 <h3> 包 <ol>","<h3>清溝<ol><li>掃把</li></ol></h3>","<h3>清溝<ol><li>掃把</li></ol></h3><p class=\"note err\">變成標題包編號清單，跟「2. 清溝 › • 掃把」不同。</p>")),
      pickItem("l1","li-parent","bug","本章練習裡，<li> 該放進哪一種外層標籤裡？",
        ["<ol> 或 <ul> 裡面","<h1> 裡面","<p> 的屬性裡"],
        "本章的 <li> 放在 <ol> 或 <ul> 裡，讓瀏覽器知道它是哪種清單的項目。",
        c=>c===1?sDemo("你選的放進 <h1> 裡","<h1><li>觀景橋芯</li></h1>","<h1 class=\"err\"><li>觀景橋芯</li></h1><p class=\"note\">少了 &lt;ol&gt; 或 &lt;ul&gt; 外層，結構不正確。</p>")
          :sDemo("你選的放進 <p> 屬性裡","<p li=\"觀景橋芯\">…</p>","<p class=\"err\">…</p><p class=\"note\">屬性不會變成清單項目，文字直接不見。</p>")),
      pickItem("l2","li-parent","code","<ol><li>燒水</li><li>下骨</li></ol> 裡的 <li> 代表什麼？",
        ["清單裡的其中一項","整頁的大標題","跳轉去別頁的門牌"],
        "<li> 是清單項目，外層 <ol> 表示這些項目有先後順序。",
        (c,it)=>sDemo("原碼實際結果","<ol><li>燒水</li><li>下骨</li></ol>","<ol><li>燒水</li><li>下骨</li></ol>"+guessNote(c,it)+"<p class=\"note\">兩個 &lt;li&gt; 各是編號清單裡的其中一項。</p>")),
      pickItem("uc1","unclosed","view","公告寫了 <h1>城門公告，卻忘了寫結尾標籤 </h1>。後面的字會怎樣？",
        ["跟著一起變成標題那麼大","只有「城門公告」變大，後面照舊","整頁打不開"],
        "少了結尾標籤，網頁不知道標題到哪裡結束，後面的內容會一起算進標題。",
        c=>c===1?sDemo("少了 </h1> 的實際結果","<h1>城門公告\n<p>亥時關門</p>","<h1>城門公告<p class=\"err\">亥時關門</p></h1><p class=\"note\">「亥時關門」也被算進標題，跟著變大。</p>")
          :sDemo("打得開，但版面跑掉","<h1>城門公告\n<p>請走側門</p>","<h1>城門公告<p>請走側門</p></h1><p class=\"note err\">網頁照樣打得開，只是後面的字全部變大。</p>")),
      pickItem("uc2","unclosed","bug","「城門公告」後面的字全都變得好大。要在「城門公告」後面補上哪一個？",
        ["</h1>","<h1>","</p>"],
        "結尾標籤多一條斜線 /，字母要和開始標籤一樣：<h1> 配 </h1>。",
        (c,it)=>c===1?sDemo("又補一個開始標籤","<h1>城門公告<h1>\n<p>亥時關門</p>","<h1>城門公告</h1><h1><p class=\"err\">亥時關門</p></h1>"+guessNote(c,it)+"<p class=\"note\">開始標籤只會再開一個大標題，後面照樣很大。</p>")
          :sDemo("補了段落的結尾","<h1>城門公告</p>\n<p>亥時關門</p>","<h1>城門公告<p class=\"err\">亥時關門</p></h1>"+guessNote(c,it)+"<p class=\"note\">字母對不上，收不住 h1 這個標題。</p>"))]};
  const RESULT={core:"標題（h1～h3）管主從、段落（p）管分段、清單（ol／ul／li）看有沒有先後。",
    life:[{t:"打開一篇長文章",d:"先看 h1 大標、h2 小標，就知道要找的在哪一段"},{t:"照著食譜做菜",d:"步驟有 <ol> 編號，換成 <ul> 不再表示先後"},{t:"字突然全部變大",d:"多半是忘了寫結尾標籤 </h1>，補上就恢復"}],
    heading:"剛才學到的其實就是——標題、段落與清單",
    rows:[
      {kind:"self",icon:"self",title:"一層一層的名字＝標題層級（h1～h3）",sub:"建議一頁一個 h1",castle:"大石在下、小石在上",life:"先立主標 <h1>，次標 <h2>、<h3> 才有地方掛",mem:"層級看主從關係，不是字想多大。"},
      {kind:"far",icon:"far",title:"分段與清單＝<p>、<ol>、<ul>、<li>",sub:"原始碼換行通常不自動分段",castle:"碎石框與兩種架子",life:"要分兩段就用兩個 <p>；有先後用 <ol>，沒先後用 <ul>，本章的 <li> 放在 <ol> 或 <ul> 裡",mem:"換到 <ul> 仍有順序，但不再表示有先後的步驟。"}],
    html:`<p class="q-url-note">口訣：<b>標題管主從，雙 p 才分段，有先後用 ol。</b></p>`};
  const TALK={exit:"回倒塔",keeper:"石匠",statue:"疊錯的石匠像",boss:"疊錯的石匠像",
    ask:"頭在腰上、腳在肩上……誰能告訴我，東西該怎麼排？",rule:QUIZ.rule,
    pass:"排得清楚……那就讓我看看你站不站得穩！",roar:"石匠像搖搖晃晃站起來了！",
    lost:"被石匠像壓倒了…已通過的考驗會保留，這次它的石塊鬆了些，再來一次！",help:"石匠會在途中拋進愛心幫你！",
    winTitle:"石匠像疊回原樣了！",replayTitle:"石匠像又倒下了！",
    hint:"想想你搬過的石頭：誰疊在誰上面？一件事框成一塊了嗎？順序能不能換？",retry:"再想一想",
    tipAsk:"走近石匠像，頭上出現符號就按上。",tipPass:"考驗已通過：走近石匠像按上，直接開戰。",tipWon:"石匠像安穩地站好了。想再挑戰，走近按上就行。",
    goalAsk:"目標：通過石匠像的考驗",goalFight:"目標：打倒石匠像",goalWon:"石匠像疊好了",goalBattle:"目標：打倒石匠像"};
  const NOTES=["先立主標 h1，次標才有地方掛；建議一頁一個 h1","原始碼換行通常不自動分段；換到 ul 仍有順序但不再表示先後","少了結尾標籤，後面的字會一起變大"];
  function stackGuardData(){
    const d=guardData("pro-02",{platforms:[],exit:90,startX:210,candles:[1060,110],talk:TALK,quiz:[QUIZ],result:RESULT,scene:{center:null,plinth:null,bossFace:"assets/hd90/chars/guard-mason-head.webp"},
      guard:{bg:"c1s-bg-yard",exit:["stack-8","to-guard"],after:["回倒塔看看","stack-8","to-guard"],notes:NOTES,doorName:"房"}});
    Object.assign(d,{id:ZID,name:"疊石庭",barTitle:"疊錯的石匠像",cluePrefix:GUARD_CLUE});
    if(typeof ch1GuardBoss==="function")d.boss=ch1GuardBoss("mason",{left:240,right:930});
    return d;
  }
  /* 序章守衛房的存檔與發獎綁著五間序章關，這裡改記在本區存檔 */
  const StackGuardRoom=typeof GuardRoom==="function"&&GuardRoom?class extends GuardRoom{
    constructor(scene){super(scene,stackGuardData(),"stack-9")}
    get q(){const w=zoneWorld(ZID);w.puzzle||={};return w.puzzle[GUARD_WON]||(w.puzzle[GUARD_WON]={pass:false,lose:0})}
    fresh(p){return p.id==="statue"&&!beaten()}
    tip(){const t=this.data.talk;if(this.phase!=="explore")return;showTip($("tutorialMsg"),this.q.pass?t.tipPass:beaten()?t.tipWon:t.tipAsk,true)}
    goal(){const t=this.data.talk;if(this.phase==="explore")return this.q.pass?t.goalFight:beaten()?t.goalWon:t.goalAsk;return this.phase==="won"?t.goalWon:t.goalBattle}
    review(done){done()}
    judge(res,qdef){
      if(res.ok){
        if(this.pageCorrect)this.pageCorrect[this.page]=[];
        if(this.pageMissedGroups)this.pageMissedGroups[this.page]=[];
        if(this.page+1<questPages(this.data).length)this.q.answered=this.page+1;else this.q.pass=true;
        save(true);this.advancePage();return;
      }
      const hint=this.fails+1>=(qdef?.hintAt??2),t=this.data.talk;
      this.fails++;playCue("quiz-wrong");
      if(qdef?.keepCorrect){this.pageCorrect||=[];this.pageMissedGroups||=[];this.pageCorrect[this.page]=res.correctItems||[];this.pageMissedGroups[this.page]=res.wrongGroups||[]}
      QuestUi.card(res.title,`${res.body}${hint?`<p class="q-hint"><b>${htmlText(t.keeper)}</b>${htmlText(t.hint)}</p>`:""}`,
        [["再試一次",()=>this.ask()],["先回去看看",()=>{this.lookBoss(false);this.tip()}]]);
    }
    lost(quiet){
      const r=this.data;this.q.lose=Math.min(99,this.q.lose+1);save(true);this.phase="lost";this.unlock();this.perch();
      if(!quiet)QuestUi.card("倒下了…別灰心",`<p>${htmlText(r.talk.lost)}</p>${this.q.lose>=3?`<p class="q-hint">${htmlText(r.talk.help)}</p>`:""}`,this.lostChoices());
    }
    won(){
      if(this.phase==="won")return;
      const s=this.s,r=this.data,b=this.boss,lv0=heroLv(),first=!beaten();
      this.phase="won";s.levelQuiet=true;this.waves=[];this.act=null;this.fx.clear();this.shots.clear();this.top.clear();this.warn.setVisible(false);
      b.setData("dead",true);b.body.enable=false;b.clearTint();this.eye?.setVisible(false);
      const w=zoneWorld(ZID);
      if(first)w.solved.push(GUARD_WON);
      if(!w.short.includes("trunk"))w.short.push("trunk"); /* 第 8 房往歇腳間的石台伸出來 */
      this.q.pass=false;this.q.lose=0;delete this.q.answered;
      const xp=HERO_LEVEL.guard+(first?HERO_LEVEL.room:0),list=["戰鬥經驗 +"+xp],up=gainHeroXp(xp);
      if(up)list.push("升到 Lv "+up);
      if(first){grantMoonShards(1,"疊石庭守衛",false);list.push("月光碎片 +1","倒塔那邊伸出石台，直通歇腳間")}
      const reward=Chapter1.guardReward(ZID,first);list.push(...reward.list);
      S.jobPass=true;
      s.levelQuiet=false;save(true);refreshChar();updateSkillUI();
      s.cameras.main.setBounds(0,0,r.width,540);
      const finish=()=>{this.unlock();this.result(first,list)};
      if(r.boss.settleMs&&this.settleGuard){if(reward.drop)s.spawnDrop(reward.drop,b.x,b.y);this.settleGuard(finish);return} /* 石匠像倒下時疊回正確順序，停一下再結算 */
      this.setPose(this.art?.hurt);
      s.bossFall(b,{floor:this.floorY,fig:this.art?FOE_ART[r.boss.pose]:null,h:r.boss.height,onBurst:()=>{QuestUi.bar(null);this.setPose(this.art?.down);if(reward.drop)s.spawnDrop(reward.drop,b.x,b.y)},
        lines:[first?r.talk.winTitle:"守衛退下了！",...(heroLv()>lv0?["升到 Lv "+heroLv()+"！"]:[])],
        done:()=>this.later(900,finish)});
    }
    result(first,list){
      const r=this.data;
      for(const n of NOTES){const t=r.cluePrefix+n;if(!S.clues.includes(t))S.clues.push(t)}
      save();renderClues();
      const done=[["回倒塔看看",()=>Zones.enter("stack-8","to-guard")],["回石骨岔路廳",()=>Zones.enter("ch1-fork","to-stack")]];
      const body=`<ul class="q-got">${[...list,...NOTES.map(n=>"線索　"+n)].map(t=>`<li>${htmlText(t)}</li>`).join("")}</ul>`;
      if(!first){QuestUi.card(r.talk.replayTitle,body,done,"is-result");return}
      QuestUi.card(r.talk.winTitle,body,[["繼續",()=>this.lesson(done)]],"is-result");
      QuestUi.lock=performance.now()+1200;
    }
  }:null;

  /* ---------- 房間零件 ---------- */
  const idle={r:0};
  Object.assign(ZONE_PARTS,{
    c1board(room,d){
      const b=room.stack=board(room,String(d.room)),s=room.s;
      /* 背景壓暗一層，搬得動的石頭才跳得出來 */
      if(room.data.bg==="c1s-bg-yard")s.add.rectangle(585,270,1400,760,0x05070f,.34).setScrollFactor(0).setDepth(1.25);
      for(const [from,to] of PITS[d.room]?.()||[])chasm(s,from,to);
      if(s.form!=="人"&&!b.done())s.revertForm(s.autoForm?"auto":"toggle"); /* 解開以後可以變身：蝙蝠密室從這裡上去 */
      return {
        arrive:()=>b.refresh(true),sync:()=>{},dirty:b.dirty,clear:b.clear,
        update:time=>{if(!room.stackReady){room.stackReady=true;room.entryPoint=[s.hero.x,s.hero.body.bottom];b.refresh(true)}room.safe=room.entry;b.drawSlots(time)},
        dispose:()=>b.dispose()
      };
    },
    c1stone(room,d){
      const b=room.stack,id=d.item,o=b.sprites[id],s=room.s;
      const t={r:40,above:56,use:()=>b.pick(id),mark:()=>"new",
        focus:()=>({x:o.sprite.x,y:o.sprite.y,w:o.sprite.displayWidth,top:o.sprite.y-o.sprite.displayHeight}),
        update:()=>{
          const free=!Carry.holding()&&!o.landing&&!b.done()&&b.can("pick",id,b.islandOf(id)),loc=b.state.at[id]; /* 還在落地的抱不起來，符號也不出 */
          const home=loc.startsWith("home:"),site=home?loc.slice(5):b.room.slots[loc].island;
          t.x=home?o.sprite.x:b.reachX(loc);t.base=b.siteY(site)??GROUND_Y;
          t.r=free&&(home||!b.standingOn(loc))?Math.max(40,o.sprite.displayWidth/2):-1; /* 大石很寬：人站在它任何一段前面都搆得到 */
        }};
      return t;
    },
    c1slot(room,d){
      const b=room.stack,id=d.slot,slot=b.room.slots[id];
      const x=b.g.X(slot.x);
      const t={r:-1,above:56,use:()=>b.put(id),putHeld:()=>b.put(id),mark:()=>"new",
        focus:()=>({x,y:t.base,w:slot.frame?92:70,top:t.base-44}),
        update:()=>{
          const held=b.heldId(),fits=!!held&&!b.done()&&b.can("put",id,slot.island,held);
          t.base=b.siteY(slot.island)??GROUND_Y;t.r=fits?62:-1;
        }};
      return t;
    },
    /* 石堆（有「家」的島）：抱著東西、附近沒有凹槽時按上，放回石堆 */
    c1pile(room,d){
      const b=room.stack,island=d.island,s=room.s,[x1,x2]=b.g.span(b.room.sites[island].left,b.room.sites[island].right);
      const t={r:-1,above:40,use:()=>b.drop(island),putHeld:()=>b.drop(island),mark:()=>"seen",
        focus:()=>({x:s.hero.x,y:t.base,w:70,top:t.base-44}),
        update:()=>{
          const inside=s.hero.x>=x1-20&&s.hero.x<=x2+20,on=!!b.heldId()&&inside;
          t.base=b.siteY(island)??GROUND_Y;t.x=s.hero.x+61;t.r=on?62:-1; /* 距離固定排在凹槽後面：旁邊有凹槽就先放凹槽 */
        }};
      return t;
    },
    c1control(room,d){
      const b=room.stack,id=d.control,c=b.room.controls[id];
      const t={r:44,above:56,use:()=>b.use(id),mark:()=>"new",focus:()=>({x:b.g.X(c.x),y:VY(c.y),w:50,top:VY(c.y)-70}),
        update:()=>{t.r=!Carry.holding()&&!b.done()&&b.can("use",id,c.island)?44:-1}};
      return t;
    },
    /* 歸位鈴：人和石頭全部回到進房時的樣子（扣住的門閂保留） */
    c1bell(room,d){
      const s=room.s,b=room.stack,base=d.base;
      softShadow(s,d.x,base+4,48,10,.5);
      if(s.textures.exists("c1s-reset-bell"))zoneImg(s,"c1s-reset-bell",d.x,base+4,70,4.9);
      else s.add.image(d.x,base+4,canvas(s,"c1s-x-bell",100,132,c=>{box(c,46,40,8,92,"#6b4a2c");c.fillStyle="#d9b46a";c.beginPath();c.moveTo(20,62);c.quadraticCurveTo(24,8,50,8);c.quadraticCurveTo(76,8,80,62);c.closePath();c.fill();c.strokeStyle="#20243a";c.lineWidth=4;c.stroke()})).setOrigin(.5,1).setDisplaySize(44,58).setDepth(4.9);
      room.plate(d.x,base-86,"歸位鈴");
      /* 手上抱著東西時鈴不反應：不然把石頭放在鈴旁邊一按，整間就歸位了。先放下再敲 */
      const t={r:34,above:56,upOnly:true,mark:()=>"seen",use:()=>b.reset(b.room.entry),update:()=>{t.r=Carry.holding()?-1:34}};
      return t;
    },
    /* 石匠：給線索。第 1 房講這一關的規矩，解謎房裡三段提示 */
    c1mason(room,d){
      const s=room.s,im=s.add.image(d.x,d.base+5,"c1s-mason").setOrigin(.5,1).setDisplaySize(d.w||74,d.h||90).setDepth(5);
      softShadow(s,d.x,d.base+5,70,12,.45);room.plate(d.x,d.base-(d.h||90)-18,"石匠");
      let talked=false;
      return {r:56,above:56,mark:()=>!talked?"new":"seen",update:()=>im.setFlipX(s.hero.x<d.x),
        use:()=>{
          talked=true;
          if(d.lines){room.say("石匠",MASON_FACE,d.lines);return}
          if(!room.puzzleOpen){room.say("石匠",MASON_FACE,["扣緊了。這樣才叫站得住。"]);return}
          let level=room.nextHint();for(let i=room.data.hints.length;!level&&i>0;i--)if(room.liveHint(i))level=i;
          room.say("石匠",MASON_FACE,[room.data.hints[level-1].text],()=>room.showHint(level));
        }};
    },
    c1ruin(room,d){
      const s=room.s;softShadow(s,d.x,d.base+5,270,20,.5);
      s.add.image(d.x,d.base+6,"c1s-ruin-tower").setOrigin(.5,1).setDisplaySize(260,200).setDepth(2.4).setTint(0xb8bdd4);
      if(d.say)return {r:60,mark:()=>"seen",use:()=>room.say0(d.say)};
      return {};
    },
    /* 第 6 房：一走進去就被包圍 */
    c1ambush(room){return {arrive:()=>{if(!room.done(room.data.ambush.flag))room.later(700,()=>room.ambush(true))}}},
    c1chest(room,d){
      const s=room.s,got=()=>zoneWorld(ZID).chests.includes(d.chest);
      const im=zoneImg(s,got()?"c1s-chest-open":"c1s-chest-shut",d.x,d.base+4,72,4.9,86);
      return {r:52,mark:()=>got()?"seen":"new",use:()=>{
        if(got()){room.say0("箱子已經空了。");return}
        zoneWorld(ZID).chests.push(d.chest);S.loot.scraps+=12;save(true);
        if(s.textures.exists("c1s-chest-open"))im.setTexture("c1s-chest-open");
        zoneSfx("chest-open");playCue("loot-get");s.fxPillar(d.x,1);room.say0("密室的寶箱：鍛造碎片 12 片。");
      }};
    }
  });

  /* ---------- 房間資料 ---------- */
  const hints=(a,b,c)=>[{at:60,text:a},{at:150,text:b},{at:260,text:c}];
  const base=(name,node,o)=>({name,node,width:1170,ledge:"stone",bgm:"crypt",gaps:[],platforms:[],hints:[],things:[],...o});
  /* 解謎房：盤面零件由 PuzzleStack 的資料展開 */
  const puzzle=(N,name,o)=>{
    const g=G[N],r=g.room,entry=r.sites[r.entry],y=typeof entry.y==="function"?F:VY(entry.y);
    const gaps=(PITS[N]?.()||[]).map(([from,to])=>({from,to}));
    /* 固定高度的石台是進房後才由盤面畫出來的，資料檢查（落點要有東西踩）從這裡看得到 */
    const supports=Object.entries(r.sites).filter(([,site])=>typeof site.y==="number"&&site.y<F-2)
      .map(([id,site])=>{const [x1,x2]=ledgeSpan(N,id);return {x1,x2,top:VY(site.y)}});
    return base(name,"stack-"+N,{width:g.W,supports,carry:true,smallMap:true,noForm:true,noAirJump:true,jumpV:668,solve:"stack-"+N,gaps,hintBy:"石匠",
      doneText:"扣住了！出口打開了。",...o,
      things:[{type:"c1board",id:"board",room:N,x:0,base:F},
        ...(o.before||[]),
        ...Object.keys(r.controls).map(id=>({type:"c1control",id:"ctl-"+id,control:id,x:g.X(r.controls[id].x),base:VY(r.controls[id].y)})),
        ...Object.keys(r.items).map(id=>({type:"c1stone",id:"it-"+id,item:id,x:g.X(entry.x),base:y})),
        ...Object.keys(r.slots).map(id=>({type:"c1slot",id:"sl-"+id,slot:id,x:g.X(r.slots[id].x+(REACH[N]?.[id]||0)),base:F})),
        ...Object.keys(r.homes).map(id=>({type:"c1pile",id:"pile-"+id,island:id,x:g.X(r.sites[id].x),base:F}))]});
  };

  Object.assign(ZONES.rooms,{
    "stack-1":base("石匠前廳","stack-1",{bg:"c1s-bg-yard",width:1580,padL:220,
      earlyFight:true,mobs:[[460,"skeleton"],[615,"imp"]],
      goal:"目標：往左走，進石匠的院子",intro:"高處有一扇守衛的門，旁邊的石塔倒了一地。",
      things:[
        {type:"c1ruin",id:"ruin",x:420,say:"倒下的石塔。大塊在下面，小塊滾得到處都是。"},
        {type:"prop",id:"high-door",x:640,base:244,tex:"door",h:128,w:74,label:"守衛的門",labelY:262,noShadow:true,depth:2.2},
        {type:"c1mason",id:"mason",x:1010,lines:["我是砌石頭的。這院子的石頭都刻著 HTML 標籤：<h1> <h2> <h3>、<p>、<ol> <ul> <li>。",
          "先立主標 <h1>，次標 <h2>、<h3> 才有地方掛；建議一頁一個 h1。",
          "原始碼換行網頁通常不跟著換；要分兩段就用兩個 <p>。",
          "有先後步驟放 <ol>；換到 <ul> 仍有順序，但不再表示有先後的步驟。本章的 <li> 放在 <ol> 或 <ul> 裡。",
          "搬石頭：走到石頭前按上抱起來，再按上放進發亮的地方。弄亂了就敲歸位鈴。"]},
        {type:"candle",id:"a",x:220},{type:"candle",id:"b",x:1020}]}),
    "stack-2":puzzle("2","大中小",{bg:"c1s-bg-yard",padL:220,
      afterMobs:{mobs:[[390,"skeleton"],[535,"imp"]],range:[340,860]}, /* v93 石槽（140～290）和它左邊走不到的地面不放怪；右端離石匠 140 以上 */
      alias:{"stairs-down":"to-3"},
      goal:"目標：走到高處的出口",intro:"地上三塊石頭，只有一個石座亮著。",
      hints:hints("出口很高。三塊石頭疊起來，每一塊都是一級台階。","先看哪裡在發亮：亮的地方才放得下東西。","大的放上石座，中的放大的上面，小的放中的上面，再從塔頂跳過去。"),
      entry:"from-1",before:[{type:"c1bell",id:"bell",x:G[2].X(640),base:F},{type:"c1mason",id:"mason",x:1000}]}),
    "stack-3":puzzle("3","雙框分段",{bg:"c1s-bg-yard",
      /* v93 回第 2 房：三階石台接天花板缺口（這一區跳得低，階差 82～84）。踏面要寬：跳得快的職業和手機搖桿才不會衝過頭 */
      steps:[{x1:340,x2:520,top:280},{x1:150,x2:320,top:196},{x1:250,x2:460,top:112}],
      alias:{"stairs-up":"from-2"},
      goal:"目標：到下面打開左邊的出口",intro:"下面看得到一根門閂。碎石一踩就散，框起來才站得住。",
      hints:hints("整框框起來會怎樣？看看它把哪裡堵住了。","框有兩個，一長一短。分開放，中間留一條縫。","歸位後，兩個框放在右邊兩個亮處，踩著石階下去拉門閂。"),
      entry:"from-2",before:[{type:"c1bell",id:"bell",x:G[3].X(70),base:VY(350)},{type:"c1bell",id:"bell-low",x:G[3].X(1040),base:F},{type:"c1mason",id:"mason",x:G[3].X(122),base:VY(350)}]}),
    "stack-4":puzzle("4","兩種架子",{bg:"c1s-bg-tower",padL:220,
      afterMobs:{mobs:[[405,"skeleton"],[580,"imp"]],range:[75,1250],avoid:[G[4].X(400)]},
      goal:"目標：過坑走到出口",intro:"斜的架子刻著一、二、三；平的架子刻著圓點。石頭只有三塊。",
      hints:hints("出口被石閘擋著。高處有根拉桿。","三塊石頭先拿來搭 <ol> 階梯。哪一塊放第一格，跳得到下一格嗎？","注意每石文字固定；換到 <ul> 平橋仍有排列順序，但不再表示「這是有先後的步驟」。"),
      entry:"from-3",before:[{type:"c1bell",id:"bell",x:G[4].X(40),base:F},{type:"c1mason",id:"mason",x:G[4].X(400)}]}),
    "stack-5":puzzle("5","雙塔",{bg:"c1s-bg-tower",
      alias:{"stairs-down":"to-6","stairs-secret":"to-secret"},
      goal:"目標：走到高處的出口",intro:"一塊大石能撐兩座塔。小石只有一塊。",
      hints:hints("左邊高台有拉桿，右邊高台是出口。兩邊都要上得去。","小石只有一塊，但不用同時在兩邊。","先把小石疊在左塔上去拉桿，再把同一塊小石搬到右塔。"),
      entry:"from-4",before:[{type:"c1bell",id:"bell",x:G[5].X(62),base:F},{type:"c1mason",id:"mason",x:960}]}),
    "stack-6":base("採石坑","stack-6",{bg:"c1s-bg-quarry",
      entry:"from-5",alias:{"stairs-up":"from-5"},
      /* v93 回第 5 房：四階骨石台接頂口（階差 88～90、最上階 top 112，踏面 170～200，頂口避開左上角的血條） */
      steps:[{x1:40,x2:220,top:380},{x1:200,x2:370,top:290},{x1:40,x2:220,top:200},{x1:160,x2:360,top:112}],
      goal:(w,room)=>!w.solved.includes("stack-6")?"目標：打退守在坑裡的怪物":Ch1Route.passed(room)?"目標：往右走":abilityUsable("bat")?"目標：化蝠飛上右邊的高崖":room.pickupGoal(),
      intro:(w)=>w.solved.includes("stack-6")?"坑裡安靜了。右邊是一道很高的崖。":"採石坑裡有東西在動。右邊是一道很高的崖。",
      /* v92 打退怪物升起蝠石座；右緣高崖要化蝠先往上再往右飛出崖口 */
      platforms:[{x1:1040,x2:1170,top:F-250}],
      abilityPickup:{key:"bat",first:"airJump",nextText:"石座又升起來了，這次是一對翅膀！",x:860,ready:()=>zoneWorld(ZID).solved.includes("stack-6"),riseText:"崖下的石座升起來了！",hint:"崖壁上刻著一對翅膀。"},
      abilityRoute:{id:"stack-cliff",key:"bat",kind:"fly",fromX:1044,toX:1170,top:F-250,markX:1108,markY:268,safeBefore:970,safeAfter:970,
        reason:"高崖太高，跳不上去。要從崖頂上面飛過去。",where:"打退坑裡的怪物，石座就會升起。",doneText:"飛上崖口了！往右走。"},
      ambush:{flag:"stack-6",manual:true,say:"石堆裡爬出守坑的傢伙！打退牠們，右邊的路才開。",mobs:[[500,"skeleton"],[760,"imp"],[980,"skeleton"]]},
      things:[{type:"c1ambush",id:"ambush"},{type:"c1-barrier",id:"cliff",style:"cliff",x:1040,top:F-250,route:"stack-cliff",notch:[1260,1360]},{type:"c1ruin",id:"ruin",x:640},{type:"candle",id:"a",x:460},{type:"candle",id:"b",x:900}]}),
    "stack-7":puzzle("7","架中架",{bg:"c1s-bg-tower",
      goal:"目標：拿到鑰匙，走到右邊高處的出口",intro:"左邊高台上有一把石鑰匙。階梯中間的掛鉤掛得住平橋架。",
      hints:hints("鑰匙在左邊高台。階梯中間那一層可以往左搭出去。","平橋架掛在中階，要兩塊石頭鋪橋。第三格用的那塊可以先借來。","搭兩階、掛橋架、鋪橋拿鑰匙；再把橋拆掉、架子拿下，補回第三階。"),
      entry:"from-6",before:[{type:"c1bell",id:"bell",x:G[7].X(60),base:F},{type:"c1bell",id:"bell-key",x:G[7].X(402),base:VY(250)},{type:"c1mason",id:"mason",x:G[7].X(1180)}]}),
    "stack-8":puzzle("8","倒塔重建",{bg:"c1s-bg-yard",
      steps:[{x1:150,x2:300,top:380},{x1:330,x2:500,top:290},{x1:190,x2:350,top:200},{x1:300,x2:480,top:110}].map(p=>({...p,when:GUARD_WON})),
      goal:"目標：走到最右邊高處的守衛門",intro:"整塊框好的石頭底下壓著什麼。高台上有架子和一小塊石芯。",
      hints:hints("石座被壓在底下。框能裝上去，也能拆下來。","把兩個框分開放在兩邊，石座就露出來了。","拆框、分兩邊、疊三層上高台，再把平橋架和石芯架到右邊。"),
      entry:"from-7",before:[{type:"c1bell",id:"bell",x:G[8].X(70),base:F},{type:"c1bell",id:"bell-high",x:G[8].X(1000),base:VY(120)},{type:"c1mason",id:"mason",x:G[8].X(1420)}]}),
    "stack-9":base("守衛房","stack-9",{width:1170,arena:true,bg:"c1s-bg-yard",questData:stackGuardData,make:scene=>new StackGuardRoom(scene),things:[{type:"door",id:"back",x:90}]}),
    "stack-10":base("石匠的密室","stack-10",{bg:"c1s-bg-tower",entry:"from-5",alias:{"stairs-down":"from-5"},goal:"目標：看看箱子裡有什麼",intro:"石匠藏東西的小房間。",
      things:[{type:"c1chest",id:"chest",x:780,chest:"stack-secret"},{type:"candle",id:"a",x:420},{type:"candle",id:"b",x:980}]})
  });

  const X=(N,x)=>G[N].X(x);
  const def=(name,x,y,N,o={})=>({name,kind:"room",grid:{x,y,w:1,h:1},ledge:"stone",bgm:"crypt",width:N?G[N].W:1170,...o});
  Castle.registerZone(ZID,{
    name:"疊石庭",prefix:"疊石庭",chapter:"ch1",stageId:ZID,gateKey:"疊石庭",legacyDefaultOpen:false,built:true,
    start:"stack-1",bgm:"crypt",textures:TEX,shorts:["trunk"],chests:["stack-secret"],
    solved:["stack-2","stack-3","stack-4","stack-5","stack-6","stack-7","stack-8",GUARD_WON,"stack-title"],
    extra:{optionalGate:true},
    map:{"stack-1":[4,1],"stack-2":[3,1],"stack-3":[3,2],"stack-4":[2,2],"stack-5":[1,2],"stack-6":[1,3],"stack-7":[2,3],"stack-8":[3,3],"stack-9":[4,3],"stack-10":[1,1]},
    links:[["stack-1","stack-2"],["stack-2","stack-3"],["stack-3","stack-4"],["stack-4","stack-5"],["stack-5","stack-6"],["stack-6","stack-7"],["stack-7","stack-8"],["stack-8","stack-9"],["stack-5","stack-10"]],
    names:{"stack-1":"前廳","stack-2":"大中小","stack-3":"分段","stack-4":"架子","stack-5":"雙塔","stack-6":"採石坑","stack-7":"架中架","stack-8":"倒塔","stack-9":"石匠像","stack-10":"密室"},
    rooms:{
      "stack-1":def("石匠前廳",-1,8,0,{bg:"c1s-bg-yard",width:ZONES.rooms["stack-1"].width}),
      "stack-2":def("大中小",-2,8,2,{bg:"c1s-bg-yard"}),
      "stack-3":def("雙框分段",-2,9,3,{bg:"c1s-bg-yard"}),
      "stack-4":def("兩種架子",-3,9,4,{bg:"c1s-bg-tower"}),
      "stack-5":def("雙塔",-4,9,5,{bg:"c1s-bg-tower"}),
      "stack-6":def("採石坑",-4,10,0,{bg:"c1s-bg-quarry"}),
      "stack-7":def("架中架",-3,10,7,{bg:"c1s-bg-tower"}),
      "stack-8":def("倒塔重建",-2,10,8,{bg:"c1s-bg-yard"}),
      "stack-9":def("疊錯的石匠像",-1,10,0,{bg:"c1s-bg-yard",kind:"guard"}),
      "stack-10":def("石匠的密室",-4,8,0,{bg:"c1s-bg-tower",kind:"secret"})
    },
    openings:{
      "stack-1":[
        {id:"to-fork",dir:"right",to:"ch1-fork",at:"to-stack",toX:84,toY:F},
        {id:"to-2",dir:"left",to:"stack-2",at:"from-1",toX:1085,toY:F}
      ],
      "stack-2":[
        {id:"from-1",dir:"right",to:"stack-1",at:"to-2",toX:90,toY:F},
        {id:"to-3",dir:"down",to:"stack-3",at:"from-2",pass:"hole",shaft:true,x:215,y:VY(120),land:[335,VY(120)],need:"stack-2",needMsg:"出口還扣著：先把塔疊到頂。"}
      ],
      "stack-3":[
        {id:"from-2",dir:"up",to:"stack-2",at:"to-3",pass:"hole",x:X(3,200),land:[470,VY(350)]},
        {id:"to-4",dir:"left",to:"stack-4",at:"from-3",y:VY(350),need:"stack-3",needMsg:"門還鎖著：門閂在下面。",toX:1460,toY:F}
      ],
      "stack-4":[
        {id:"from-3",dir:"right",to:"stack-3",at:"to-4",toX:90,toY:VY(350)},
        {id:"to-5",dir:"left",to:"stack-5",at:"from-4",need:"stack-4",needMsg:"出口還扣著：橋要鋪到對面。",toX:1190,toY:F}
      ],
      "stack-5":[
        {id:"from-4",dir:"right",to:"stack-4",at:"to-5",toX:90,toY:F},
        {id:"to-6",dir:"down",to:"stack-6",at:"from-5",pass:"hole",shaft:true,x:X(5,1110),w:100,y:VY(120),land:[255,VY(120)],need:"stack-5",needMsg:"出口還扣著：右塔也要上得去。"},
        {id:"to-secret",dir:"up",to:"stack-10",at:"from-5",pass:"flight",ability:"bat",x:X(5,950),w:95,y:190,land:[X(5,950),F],need:"stack-5",needMsg:"解開雙塔，才可以變成蝙蝠飛進這裡。"}
      ],
      "stack-6":[
        {id:"from-5",dir:"up",to:"stack-5",at:"to-6",pass:"hole",x:285,w:100,land:[300,F]},
        {id:"to-7",dir:"right",to:"stack-7",at:"from-6",y:F-250,need:"stack-6",needRoute:(w,room)=>Ch1Route.behind(room)?"":"stack-cliff",toX:90,toY:F}
      ],
      "stack-7":[
        {id:"from-6",dir:"left",to:"stack-6",at:"to-7",toX:1110,toY:F-250}, /* 走回頭路落在崖頂，免能力往下跳 */
        {id:"to-8",dir:"right",to:"stack-8",at:"from-7",y:VY(135),need:"stack-7",needMsg:"石閘還沒開。",toX:80,toY:F}
      ],
      "stack-8":[
        {id:"from-7",dir:"left",to:"stack-7",at:"to-8",toX:G[7].W-90,toY:VY(135)},
        {id:"to-guard",dir:"right",to:"stack-9",at:"from-8",y:VY(120),need:"stack-8",needMsg:"守衛門還扣著。",toX:220,toY:F},
        /* v95 打贏守衛伸出石台，往上跳回歇腳間（代號沿用：舊存檔照舊讀得進來） */
        {id:"short-fork",dir:"up",to:"ch1-rest",at:"short-stack",pass:"hole",x:390,land:[470,F],
          need:GUARD_WON,oneWay:true,short:"trunk",setFlag:GUARD_WON,needMsg:"頂口還封著：打贏守衛房的石匠像，石台才會伸出來。"}
      ],
      "stack-9":[{id:"from-8",dir:"left",to:"stack-8",at:"to-guard",toX:G[8].W-90,toY:VY(120)}],
      "stack-10":[{id:"from-5",dir:"down",to:"stack-5",at:"to-secret",pass:"hole",x:150,w:100,land:[330,F]}]
    }
  });
})();
