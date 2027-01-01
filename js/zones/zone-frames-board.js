/* 懸門畫廊的盤面畫面（frBoard）：島、門牌、畫、鑰匙、搬放與對準。房間資料在 zone-frames.js。 */
"use strict";
const FramesBoard = ({ LAYOUT, readBoard, ZID, putRecord, writeBoard, V, nameplate, edge, dim }) => {

  /* ================= 盤面零件 ================= */
  function frBoard(room,d){
    const id=d.board,def=PuzzleFrames.rooms[id],L=LAYOUT[id],ox=L.ox,s=room.s,flag=room.key,X=x=>x+ox;
    const islands=Object.entries(def.islands).filter(([k])=>!(id==="8"&&k==="X"));
    const exits=Object.keys(def.islands).filter(k=>def.islands[k].exit);
    const winning=st=>PuzzleFrames.solved(st)||exits.some(island=>PuzzleFrames.solved({...st,island}));
    const done=()=>room.done(flag);
    let state=readBoard(id,zoneWorld(ZID).puzzle?.[flag]),from=null;
    if(done()&&!winning(state)){ /* 旗標開了但盤面沒跟上（密語、合併存檔）：照最短解補成解開的樣子 */
      const start=PuzzleFrames.start(id),path=ZonePuzzle.solve(PuzzleFrames,id,start);
      if(path)state=path.reduce((st,a)=>PuzzleFrames.apply(st,a),start);
    }
    const keep=()=>putRecord(flag,writeBoard(state,from));
    const legal=(type,target)=>PuzzleFrames.actions(state).some(a=>a.type===type&&a.id===target);
    const step=(type,target)=>{const before=state;state=PuzzleFrames.apply(state,{type,id:target});return state!==before};
    const spec=item=>def.items[item];
    const itemIn=place=>Object.keys(state.at).find(k=>state.at[k]===place);
    const layoutKey=st=>JSON.stringify([Object.entries(st.at).sort(),Object.keys(st.on).filter(k=>st.on[k]).sort()]);

    /* ---------- 佈景 ---------- */
    /* 島與島之間：深淵上掛著鎖鏈簾，出口台那一側是鐵柵 */
    const barriers=[],HIGH=300; /* HIGH：高處廊橋的高度，走在上面時底下的鎖鏈擋不到 */
    for(let i=1;i<islands.length;i++){
      const a=islands[i-1][1],b=islands[i][1],x1=X(a.x1),x2=X(b.x0),mid=(x1+x2)/2,pit=x2-x1>=40;
      let g,art;
      if(pit){ /* 坑上掛到地面的鎖鏈簾：暗框襯亮鏈，一看就知道過不去 */
        g=s.add.container(0,0).setDepth(5.2);const bar=s.add.graphics(),iron=s.textures.exists("z-bridge-chain");
        for(const cx of iron?[x1+10,mid,x2-10]:[])g.add(s.add.tileSprite(cx,66,30,Math.ceil((GROUND_Y-10-66)/.5),"z-bridge-chain").setOrigin(.5,0).setScale(.5).setTint(cx===mid?0xffffff:0xb9b4cc));
        if(!iron)for(const cx of [x1+8,mid,x2-8])for(let y=70;y<GROUND_Y-6;y+=22){
          const cy=y+(cx===mid?11:0);bar.lineStyle(6,0x120e22,.95).strokeEllipse(cx,cy,10,18);bar.lineStyle(2.5,0xb4abd6,1).strokeEllipse(cx,cy,10,18);
        }
        bar.fillStyle(0x2a2438,1).fillRect(x1,62,x2-x1,9);bar.fillStyle(0x8a7a4a,1).fillRect(x1,62,x2-x1,3);g.add(bar);
        art={o:g,top:62,bottom:GROUND_Y-4};
      }else art=g=Barrier.build(s,mid,GROUND_Y+4,GROUND_Y+24,{depth:5.2}); /* 出口台前的鐵柵：從頂上垂到地面 */
      const road={g,x1,x2,pit,a:islands[i-1][0],b:islands[i][0],open:false};
      room.walls.push({x:mid,half:Math.max(14,(x2-x1)/2),solid:true,art,...(!pit&&{shake:()=>Barrier.shake(s,g)}),on:()=>!road.open&&!(sky?.on&&s.hero.body.bottom<=HIGH+24),msg:()=>pit?"前面是深淵，鎖鏈擋著。這一頁的門牌掛對了，路才會通。":"鐵柵放下來了，走不過去。"});
      if(pit){
        road.floor=movingFloor(x1,x2);
        road.deck=stoneSlab(s,x1-4,GROUND_Y-2,x2-x1+8,22).setDepth(5.3).setVisible(false);
      }
      barriers.push(road);
    }
    /* 掛對門牌，兩座島之間的鎖鏈升起、石橋長出來，用走的過去；人過去以後，那一邊沒有回來的門牌，路就在身後收起。
       解開之後全部留著，來回走動不會卡住 */
    const leads=(from,to)=>[...def.slots,...def.portals].some(q=>{const door=PuzzleFrames.doorTarget(def,state,q.id);
      return door?.open&&door.island===from&&door.to===to&&(id!=="3"||state.at.rail==="frame")});
    const roadOpen=b=>done()||b.a==="A"&&!!state.on.door4||(state.island===b.a?leads(b.a,b.b):state.island===b.b&&leads(b.b,b.a));
    function setRoad(b,on,now){
      if(b.open===on)return;b.open=on;b.floor?.(on);
      const up=b.pit?-(GROUND_Y-96):-(GROUND_Y-120),still=now||s.fxReduced;
      b.home??=b.g.y;s.tweens.killTweensOf(b.deck?[b.g,b.deck]:b.g);
      if(b.deck){b.deck.setVisible(true);b.deckY??=b.deck.y}
      if(still){b.g.y=b.home+(on?up:0);b.g.setAlpha(on?0:1);b.deck?.setVisible(on).setAlpha(1);if(b.deck)b.deck.y=b.deckY;return}
      if(on)b.g.setAlpha(1);
      s.tweens.add({targets:b.g,y:b.home+(on?up:0),alpha:on?0:1,duration:on?520:260,ease:on?"Quad.In":"Quad.Out"});
      if(b.deck){
        if(on){b.deck.y=b.deckY+70;b.deck.setAlpha(0)}
        s.tweens.add({targets:b.deck,y:b.deckY+(on?0:70),alpha:on?1:0,duration:on?420:300,ease:on?"Back.Out":"Quad.In",onComplete:()=>b.deck.setVisible(on)});
      }
      const mid=(b.x1+b.x2)/2;
      zoneSfx(on?"gate-open":"gate-shut",on?1:.8);s.fxDust(mid,GROUND_Y+2,1.4,.8);
      if(on){s.fxShake(160,.004);s.fxRing(mid,GROUND_Y-70,0xffe694,2)}
    }
    let arrived=false; /* 進房當下已經開著的路直接擺好，不演升起（演的時候看起來還關著） */
    let shutSaid=false,crossedAt=-1e9; /* 剛用走的換了一座島：路收起來時才說，拿下門牌收起來的不說 */
    /* 每格看一次：人還站在橋上就先不收 */
    function syncRoads(now){
      const h=s.hero;
      for(const b of barriers){
        const on=roadOpen(b),over=Math.abs(h.x-(b.x1+b.x2)/2)<(b.x2-b.x1)/2+34&&h.body.bottom>HIGH+24;
        if(!on&&b.open&&over)continue;
        const was=b.open;setRoad(b,on,now);
        if(was&&!on&&!now&&!shutSaid&&b.pit&&s.time.now-crossedAt<2500){shutSaid=true;room.say0("路在身後收起來了。門牌只帶你過去，要回來，得靠這一邊自己的門牌。")}
      }
      if(sky){const on=done()||state.island==="C"||state.island==="A"&&leads("A","C");
        if(on||!(h.x>sky.x1-20&&h.x<sky.x2+20&&h.body.bottom<HIGH+30))sky.set(on,now)}
    }
    /* 畫中門：高台那扇畫裡的門通到對岸更遠那座島，路從高處跨過去 */
    let sky=null,steps=null;
    if(id==="7"){
      const x1=X(800)-6,x2=X(1460)+6,on=movingLedge(x1,x2,HIGH),parts=[];
      for(let x=x1,i=0;x<x2-1;i++){const w=Math.min(111,x2-x);parts.push(stoneSlab(s,x,HIGH,Math.round(w),20).setDepth(5.25));if(i%2)parts.push(stoneCorbel(s,x,HIGH+26).setDepth(5.24));x+=w}
      parts.forEach(p=>p.setVisible(false));
      sky={x1,x2,on:false,set(v,now){
        if(sky.on===v)return;sky.on=v;on(v);
        if(now||s.fxReduced){parts.forEach(p=>p.setVisible(v).setAlpha(1));return}
        zoneSfx(v?"gate-open":"gate-shut",v?1:.8);
        parts.forEach((p,i)=>{s.tweens.killTweensOf(p);p.homeY??=p.y;p.setVisible(true);if(v){p.setAlpha(0);p.y=p.homeY+26}
          s.tweens.add({targets:p,alpha:v?1:0,y:p.homeY+(v?0:26),delay:(v?i:0)*45,duration:v?260:220,ease:v?"Back.Out":"Quad.In",onComplete:()=>p.setVisible(v)})});
      }};
    }
    /* 會出現、消失的平台（石階、出口台、補上的橋面）：走「會載人的平台」那一套，只改高度 */
    function movingLedge(x1,x2,top){
      const ledge={x1,x2,top:999,lift:true};s.ledges.push(ledge);room.lifts.push({ledge,before:999,step(){}});
      return on=>{ledge.top=on?top:999};
    }
    function movingFloor(x1,x2){ /* 缺口補上：地面高度的平台，並告訴房間「這裡不是坑」 */
      const set=movingLedge(x1,x2,GROUND_Y),span=[x1,x2];
      return on=>{set(on);const list=room.floors||=[],i=list.indexOf(span);if(on&&i<0)list.push(span);else if(!on&&i>=0)list.splice(i,1)};
    }

    /* ---------- 東西（門牌、畫、描述牌、鑰匙） ---------- */
    const items={};
    for(const [item,sp] of Object.entries(def.items)){
      let im,held=1;
      if(sp.kind==="plaque"){im=s.add.image(0,0,V.plaque(s,sp.mark)).setDisplaySize(50,50);held=1}
      else if(sp.kind==="picture"){im=s.add.image(0,0,V.picture(s,sp.shows));held=.66}
      else if(sp.kind==="card"){im=s.add.image(0,0,V.card(s,id+"-"+item,sp.desc)).setScale(.5);held=.48}
      else{im=s.add.image(0,0,V.keyArt(s));held=1}
      im.setOrigin(.5,1).setDepth(6.6);
      const halo=s.add.image(0,0,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffe2a0).setScale(1.5).setAlpha(.34).setDepth(6.4).setVisible(false);
      const label=typeof Ch1Board!=="undefined"?Ch1Board.itemTag("frames",id,item):"";
      const carryLabel=typeof Ch1Board!=="undefined"?Ch1Board.carryTag("frames",id,item):"";
      const badge=typeof Ch1BoardView!=="undefined"&&label?Ch1BoardView.bindTag(s,im,label,{
        dy:sp.kind==="plaque"?()=>def.slotById[state.at[item]]?.kind==="door"?91:-6:-6,
        size:sp.kind==="plaque"?10:11,depth:7.2,hideWhen:()=>Carry.holding()===items[item]
      }):null;
      items[item]={id:item,sprite:im,halo,tag:carryLabel,badge,size:"sm",held,sx:im.scaleX,sy:im.scaleY,
        /* 沒放下就離房、掉下去、重置：放回抱起來的地方 */
        onReturn:()=>{if(state.hold===item){state={...state,hold:null,at:{...state.at,[item]:from}};keep();refresh()}}};
    }

    /* ---------- 凹槽與門 ---------- */
    const slots={};
    const slotX=h=>X(h.x);
    const frameY=h=>h.id==="stairs"?392:h.id==="wallU"?232:215;
    const wrapCode=(h,item)=>{
      const page={"鴉":"crow","鹿":"deer","月":"moon"}[def.islands[h.doorTo].mark];
      const img=item&&typeof Ch1Board!=="undefined"?"<img "+Ch1Board.itemTag("frames",id,item)+">":"（放圖）";
      return '<a href="'+page+'.html">\n  '+img+"\n</a>";
    };
    const plaqueY=h=>h.y-176;
    /* 東西放進這個凹槽時，圖的底邊中點 */
    function slotSpot(h,kind){
      const x=slotX(h);
      if(h.kind==="door")return {x,y:plaqueY(h)+25,depth:6.5};
      if(h.kind==="frame")return {x,y:frameY(h)+45,depth:6.5};
      if(h.kind==="card")return {x,y:350,depth:6.5};
      return {x,y:h.y-66,depth:6.5};
    }
    for(const h of def.slots){
      const x=slotX(h),o=slots[h.id]={h,x};
      if(h.kind==="door"){
        o.arch=V.arch(s,x,h.y,170,"",true);
        o.dest=nameplate(room,V.tag(s,x,h.locked?h.y+18:plaqueY(h)-42,"",{size:17,depth:9.2})).t; /* 往高處那座門上面有石階與網頁石板，字放在門檻下 */
        if(typeof Ch1BoardView!=="undefined")o.tagMark=Ch1BoardView.tag(s,"<a>",{x,y:h.y-146,size:11,depth:5.8,color:"#dbeafe"});
        const hook=s.add.graphics().setDepth(5.5); /* 掛牌的鐵鉤 */
        hook.lineStyle(3,0x8a7a4a,1).lineBetween(x,plaqueY(h)-30,x,h.y-166);hook.strokeCircle(x,plaqueY(h)-31,4);
        hook.lineStyle(2,0x8a7a4a,.8).strokeCircle(x,plaqueY(h),27);
        if(h.locked){o.lock=s.add.graphics().setDepth(6.8);o.lockTag=V.tag(s,x,h.y-58,"上鎖",{color:"#ffb3b3",size:16,depth:6.9})}
      }else if(h.kind==="frame"){
        const y=frameY(h);
        o.frame=s.add.image(x,y,V.emptyFrame(s)).setDepth(5.4);
        o.desc=V.paper(s,x,h.id==="stairs"?314:y-68,h.desc);
        if(typeof Ch1BoardView!=="undefined"){
          if(h.doorTo){ /* 會變成門的畫框外面多包一圈門牌：外面是連結、裡面是圖 */
            s.add.graphics().setDepth(5.35).lineStyle(5,0xd9b465,1).strokeRoundedRect(x-74,y-64,148,128,8);
            o.wrap=Ch1BoardView.tag(s,wrapCode(h,null),{x,y:y-116,size:12,depth:5.8,color:"#ffe8a3"}).setAlign("left");
          }else o.tagMark=Ch1BoardView.tag(s,"<img>",{x:x+36,y:y+48,size:11,depth:5.8,color:"#dbeafe"});
        }
        if(h.doorTo){o.glow=s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd27a).setScale(3.2).setDepth(5.3).setAlpha(0);
          o.dest=nameplate(room,V.tag(s,x,y+80,"",{size:17})).t}
      }else if(h.kind==="card"){
        s.add.image(x,frameY(h),V.emptyFrame(s)).setDepth(5.4);
        s.add.image(x,frameY(h),V.picture(s,h.painting)).setDepth(5.5);
        const g=s.add.graphics().setDepth(5.6); /* 畫下面的插牌槽，一條繩子垂到地上的拉環 */
        g.fillStyle(0x241d38,.85).fillRect(x-60,316,120,38);g.lineStyle(2,0xefe3c2,.8);
        for(let px=x-60;px<x+60;px+=14){g.lineBetween(px,316,px+7,316);g.lineBetween(px,354,px+7,354)}
        g.lineBetween(x-60,316,x-60,354).lineBetween(x+60,316,x+60,354);g.lineStyle(2,0x8a7a4a,.7).lineBetween(x,354,x,GROUND_Y-4);
        o.glow=s.add.image(x,frameY(h),"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd27a).setScale(3).setDepth(5.3).setAlpha(0);
      }else{ /* 鎖 */
        if(h.opens){o.icon=s.add.image(x,h.y-84,V.keyArt(s)).setDepth(6.9).setVisible(false)}
        else{o.door=V.lockDoor(s,x,h.y);o.tag=nameplate(room,V.tag(s,x,h.y-186,"出口鎖",{color:"#ffe694"})).t}
      }
      /* 拿下門牌、拿下門畫：掛在旁邊的取物鉤（門本身按上是走進去） */
      if(h.kind==="door"||h.doorTo){
        const cx=x+64,g=s.add.graphics().setDepth(6.3);
        g.lineStyle(5,0x8a6a3a,1).lineBetween(cx,h.y,cx,h.y-52);g.lineStyle(4,0xd9b465,1).beginPath();g.arc(cx-7,h.y-52,7,0,Math.PI,true);g.strokePath();
        const tag=V.tag(s,cx,h.y-72,"取下",{size:14,color:"#ffe694"});
        o.cord={x:cx,g,tag,show:on=>{g.setVisible(on);tag.setVisible(on)}};
      }
    }
    /* 固定的回程門與出口門 */
    const portals={};
    for(const p of def.portals){
      const x=X(p.x),to=def.islands[p.to];
      portals[p.id]={p,x,tag:nameplate(room,V.tag(s,x,p.id==="exit"?p.y-190:p.id==="backC"?HIGH-60:p.y-112,p.id==="exit"?"出口 →":"← 回"+to.name,{size:17,color:V.MARKS[to.mark].css})).t};
    }
    const bells={};
    for(const b of def.bells)if(b.kind!=="reset"){const o=bells[b.id]={b,x:X(b.x),...V.bell(s,X(b.x),b.y)};nameplate(room,o.name)}

    /* ---------- 島的牆面與島名 ---------- */
    /* 每座島鋪自己那一面牆，島徽浮雕在牆面中央：整張橫向挪動，讓浮雕落在不被畫框、高台壓住的地方 */
    const WALL={"月":["f-wall-moon",.42],"鴉":["f-wall-crow",.24],"鹿":["f-wall-deer",.24]}; /* [圖, 壓暗]；月島的牆比較亮 */
    const RELIEF={w:240,y:150,h:180,src:850,art:1700}; /* 浮雕在原圖裡的大小與中心、原圖寬 */
    const taken=[],pouch={x1:0,y1:100,x2:150,y2:140},emblems=[]; /* pouch：左上的口袋字樣，只有島名要讓（浮雕是背景） */
    for(const o of Object.values(slots))if(o.h.kind==="frame"||o.h.kind==="card"){
      const y=frameY(o.h);taken.push({x1:o.x-70,y1:y-60,x2:o.x+70,y2:y+60});
      for(const t of [o.desc,o.wrap])if(t){const b=t.getBounds();taken.push({x1:b.x,y1:b.y,x2:b.right,y2:b.bottom})}
    }
    for(const b of barriers)taken.push({x1:b.x1-6,y1:86,x2:b.x2+6,y2:GROUND_Y}); /* 島名不壓在鎖鏈後面；浮雕本來就不會跨過兩座島的交界 */
    for(const p of def.platforms)if(p.y<=300&&p.id!=="step")taken.push({x1:X(p.x0)-24,y1:p.y-180,x2:X(p.x1)+24,y2:p.y+30});
    if(id==="8")taken.push({x1:X(1460)-40,y1:120,x2:X(1460)+40,y2:410}); /* 垂吊的燈 */
    const free=box=>taken.every(t=>box.x2<=t.x1||box.x1>=t.x2||box.y2<=t.y1||box.y1>=t.y2);
    const walls=islands.filter(([,isl])=>WALL[isl.mark]),W=Math.max(L.width,1290);
    /* 畫布要鋪到鏡頭走得到的最右端：房寬可能比盤面寬（2 房右邊多出一段，原本在那裡露出一道直縫）。浮雕與島名仍照 W 擺 */
    const wallW=Math.max(W,room.data.width+(s.padR||0));
    const cuts=walls.slice(1).map(([,isl],i)=>X((walls[i][1].x1+isl.x0)/2));
    for(const [i,[,isl]] of walls.entries()){
      const left=i?cuts[i-1]:0,right=i<cuts.length?cuts[i]:W,half=RELIEF.w/2,mid=(X(isl.x0)+X(isl.x1))/2;
      const lo=left+half,hi=right-half;
      let x=null;
      for(let d=0;x===null&&d<right-left;d+=10)for(const e of [mid-d,mid+d])
        if(x===null&&e>=lo&&e<=hi&&free({x1:e-half,y1:RELIEF.y-RELIEF.h/2,x2:e+half,y2:RELIEF.y+RELIEF.h/2}))x=e;
      emblems.push({x:x??Math.round((left+right)/2),y:RELIEF.y,w:RELIEF.w,h:RELIEF.h,mark:isl.mark,left,right,clear:x!==null});
    }
    if(walls.every(([,isl])=>s.textures.exists(WALL[isl.mark][0]))){
      const key="f-bgmix-"+id;
      if(!s.textures.exists(key)){
        const t=s.textures.createCanvas(key,wallW,540),c=t.getContext(),BLEND=60;
        emblems.forEach((e,i)=>{
          const [art,shade]=WALL[e.mark],from=Math.max(0,e.left-(i?BLEND:0)),w=(i<emblems.length-1?Math.min(wallW,e.right+BLEND):wallW)-from;
          const part=document.createElement("canvas");part.width=w;part.height=540;
          const g=part.getContext("2d");
          const src=s.textures.get(art).getSourceImage(),x0=e.x-RELIEF.src-from;
          g.drawImage(src,x0,0);
          /* 挪動後露出來的左右兩邊，用左右翻過來的同一面牆接上 */
          for(const edge of [x0>0?x0:null,x0+RELIEF.art<w?x0+2*RELIEF.art:null])if(edge!==null){g.save();g.translate(edge,0);g.scale(-1,1);g.drawImage(src,0,0);g.restore()}
          g.fillStyle="rgba(6,4,18,"+shade+")";g.fillRect(0,0,w,540);
          if(i){ /* 跟前一座島的牆漸層接起來 */
            const fade=g.createLinearGradient(0,0,BLEND*2,0);fade.addColorStop(0,"rgba(0,0,0,0)");fade.addColorStop(1,"#000");
            g.globalCompositeOperation="destination-in";g.fillStyle=fade;g.fillRect(0,0,w,540);
          }
          c.drawImage(part,from,0);
          part.width=part.height=0;
        });
        t.refresh();
      }
      s.add.image(0,0,key).setOrigin(0,0).setDepth(1.3).setScrollFactor(1,0);
    }else dim(s,L.width);
    /* 有兩座以上的島才寫名字：放在浮雕旁邊空的地方 */
    if(walls.length>1)for(const [i,[,isl]] of walls.entries()){
      if(isl.x1-isl.x0<150)continue;
      const e=emblems[i],name=V.tag(s,0,94,isl.name,{color:V.MARKS[isl.mark].css,size:18,depth:1.7}),w=name.width/2;
      const at=[e.x+e.w/2+w+8,e.x-e.w/2-w-8,e.x].find(x=>x-w>=Math.max(e.left+8,x-w<pouch.x2?pouch.x2:0)&&x+w<=e.right-8&&free({x1:x-w,y1:82,x2:x+w,y2:106}));
      if(at===undefined){name.destroy();continue}
      name.x=at;nameplate(room,name);
    }

    /* ---------- 畫裡跑出來的東西 ---------- */
    const water=s.add.graphics().setDepth(2.9),real=s.add.graphics().setDepth(3.2),shine=s.add.graphics().setDepth(5.1);
    const moving={};
    if(id==="3")moving.bridge=movingFloor(X(620),X(760));
    if(id==="7")moving.step=movingLedge(X(596),X(668),385);
    const XT=id==="8"?def.platforms.find(p=>p.id==="x"):null,deck=[];
    if(XT){moving.bridge=movingFloor(X(920),X(990));moving.x=movingLedge(X(XT.x0),X(XT.x1),XT.y);
      const w=XT.x1-XT.x0; /* 出口台用城堡的石台，跟其他台子同一套 */
      deck.push(...[X(XT.x0)+26,X(XT.x1)-26].map(x=>stoneCorbel(s,x,XT.y+28)),stoneSlab(s,X(XT.x0),XT.y,w,22));
      steps={x1:X(266),x2:X(366),top:268};steps.set=movingLedge(steps.x1,steps.x2,steps.top); /* 鴉島矮台 → 這一階 → 出口台 */
      deck.push(stoneCorbel(s,(steps.x1+steps.x2)/2,steps.top+28),stoneSlab(s,steps.x1,steps.top,100,22).setDepth(5.4))}
    if(id==="3"||id==="8"){
      const [x1,x2]=id==="3"?[X(620),X(760)]:[X(920),X(990)];
      room.walls.push({x:(x1+x2)/2,half:(x2-x1)/2,solid:true,gap:true,on:()=>!bridged(),msg:()=>"前面斷了一截，跳不過去。"});
    }
    function bridged(){return done()||(id==="3"?state.at.rail==="frame":state.at.bridgePic==="bridgeFrame")}
    /* 畫裡跑出來的實物（美術圖；沒載到就用下面程式畫的） */
    const art=(key,x,y,w,h,depth=3.2,ox=.5,oy=1)=>s.textures.exists(key)?s.add.image(x,y,key).setOrigin(ox,oy).setDisplaySize(w,h).setDepth(depth).setVisible(false):null;
    const made={};
    /* 橋：原圖 240 寬，缺口比較窄就只留中間那一段（不壓扁） */
    const span=(key,x,w)=>{const im=art(key,x,GROUND_Y+20,240,50);im?.setCrop((240-w)/2,0,w,50);return im};
    if(id==="3"){made.bridge=span("f-real-bridge",X(690),152);made.broken=span("f-real-broken",X(690),152);made.fall=art("f-real-fall",X(690),196,120,300,2.8,.5,0)}
    if(id==="5"){made.lamp=art("f-real-lamp-on",X(def.slotById.card1.x)-95,GROUND_Y+4,70,110);made.fire=art("f-real-brazier",X(def.slotById.card2.x)+95,GROUND_Y+4,70,90)}
    if(id==="7")made.steps=art("f-real-steps",X(668)+8,GROUND_Y+3,128,178,3.2,1,1);
    if(id==="8"){made.bridge=span("f-real-bridge",X(955),82);made.lampOn=art("f-real-lamp-on",X(1460),236,70,110,5.15,.5,0);made.lampOff=art("f-real-lamp-off",X(1460),236,70,110,5.15,.5,0)}
    let guard=null;
    const guardPose=name=>{const key="f-blind-guard"+name;if(guard?.setTexture&&s.textures.exists(key))guard.setTexture(key)};
    if(id==="5"){
      const x=X(690);
      guard=V.statue(s,x,GROUND_Y+2,150,"f-blind-guard");
      guard.plate=nameplate(room,V.tag(s,x,GROUND_Y-176,"盲眼守衛",{size:16}));guard.nameTag=guard.plate.t;guard.home=x;
      room.walls.push({x,half:26,solid:true,art:guard,on:()=>!done()&&!guardOpen(),msg:()=>"盲眼守衛伸手擋住路：「牌子不對，過不去。」"});
    }
    function guardOpen(){return state.at.litLamp==="card1"}
    let shownReal="";
    function drawReal(){
      const key=[state.at.rail,state.at.broken,state.at.fall,state.at.ladder,state.at.bridgePic,state.at.lampPic,state.at.litLamp,state.at.fire,state.on.door4,done()].join("|");
      if(key===shownReal)return;shownReal=key;
      real.clear();shine.clear();
      const slab=(x1,x2,rails)=>{
        real.fillStyle(0x8f897c,1).fillRect(x1-6,GROUND_Y-2,x2-x1+12,18);real.fillStyle(0xd8d2c2,1).fillRect(x1-6,GROUND_Y-2,x2-x1+12,5);
        if(rails){real.fillStyle(0xd9b465,1).fillRect(x1,GROUND_Y-40,x2-x1,5);for(let x=x1;x<=x2;x+=(x2-x1)/5)real.fillRect(x-2,GROUND_Y-40,5,40)}
      };
      if(id==="3"){
        const broke=!bridged()&&state.at.broken==="frame";
        if(made.bridge){made.bridge.setVisible(bridged());made.broken?.setVisible(broke);made.fall?.setVisible(state.at.fall==="frame")}
        else if(bridged())slab(X(620),X(760),true);
        else if(broke){slab(X(620),X(668),false);slab(X(718),X(760),false);real.fillStyle(0x8f897c,1).fillTriangle(X(668),GROUND_Y,X(690),GROUND_Y+34,X(668),GROUND_Y+16).fillTriangle(X(718),GROUND_Y,X(698),GROUND_Y+44,X(718),GROUND_Y+16)}
        moving.bridge(bridged());
      }
      if(id==="5"){
        made.lamp?.setVisible(state.at.litLamp==="card1");made.fire?.setVisible(state.at.fire==="card2");
      }
      if(id==="7"){
        const up=state.at.ladder==="stairs";moving.step(up);made.steps?.setVisible(up);
        if(up&&!made.steps){const x1=X(596),x2=X(668);for(let i=0;i<4;i++){const w=(x2-x1)/4,top=GROUND_Y-(i+1)*(GROUND_Y-385)/4;real.fillStyle(0x8f897c,1).fillRect(x1+i*w,top,w,GROUND_Y-top);real.fillStyle(0xd8d2c2,1).fillRect(x1+i*w,top,w,4)}}
      }
      if(id==="8"){
        if(made.bridge)made.bridge.setVisible(bridged());else if(bridged())slab(X(920),X(990),true);moving.bridge(bridged());
        const up=!!state.on.door4||done();moving.x(up);steps.set(up);
        const x1=X(XT.x0),x2=X(XT.x1),y0=XT.y-88;
        for(const im of deck)im.setVisible(up);
        if(!up){real.lineStyle(3,0x9b8fc0,.8);for(let x=x1;x<x2;x+=20){const e=Math.min(x+10,x2);real.lineBetween(x,XT.y,e,XT.y);real.lineBetween(x,y0,e,y0)}for(let y=y0;y<XT.y;y+=20){real.lineBetween(x1,y,x1,y+10);real.lineBetween(x2,y,x2,y+10)}}
        exitShow(up);
        const lit=state.at.lampPic==="lampFrame",x=X(1460);
        if(lit){shine.fillStyle(0xffd27a,.16).fillCircle(x,296,120).fillStyle(0xffe9a8,.2).fillCircle(x,296,64)} /* 燈亮了：鹿島暗處的鑰匙看得見 */
        else real.fillStyle(0x05040c,.62).fillEllipse(x,GROUND_Y-22,120,64);
        shine.lineStyle(3,0xc9a227,1).lineBetween(x,120,x,made.lampOn?238:338);
        if(made.lampOn){made.lampOn.setVisible(lit);made.lampOff?.setVisible(!lit)}
        else if(lit){shine.fillStyle(0xc9a227,1).fillTriangle(x-24,362,x+24,362,x,336);shine.fillStyle(0xfff2b0,1).fillCircle(x,366,10)}
      }
    }
    /* 第 8 房出口台上的守衛房門是房間資料裡的零件：台子升起來才看得到 */
    function exitShow(on){room.exitUp=on;for(const t of room.things||[])if(t.type==="fr-guard-door")t.show?.(on)}

    /* 瀑布與斷橋缺口裡的水氣（會動） */
    function drawWater(time){
      water.clear();
      if(id==="3"&&state.at.fall==="frame"){
        const x1=X(636),x2=X(744),off=s.fxReduced?0:(time/6)%34;
        if(made.fall){ /* 圖上疊幾道會往下流的光 */
          if(!s.fxReduced)for(let x=x1+22;x<x2-12;x+=26)for(let y=220+((x*7+off)%34);y<450;y+=68)water.lineStyle(2,0xe4f7ff,.55).lineBetween(x,y,x,y+16);
          return;
        }
        water.fillStyle(0x4aa8e8,.3).fillRect(x1,190,x2-x1,350);
        for(let x=x1+8;x<x2;x+=17)for(let y=190+((x*7+off)%34);y<530;y+=34)water.lineStyle(3,0xbfe8ff,.85).lineBetween(x,y,x,Math.min(540,y+18));
        water.fillStyle(0xe4f7ff,.7).fillEllipse((x1+x2)/2,GROUND_Y+26,x2-x1+30,18);
      }
    }

    /* ---------- 畫面跟著盤面走 ---------- */
    const busyItem=item=>Carry.holding()===items[item]||items[item].landing||items[item].flying;
    function placeOf(item){
      const at=state.at[item];if(!at||at==="pocket")return null;
      if(def.slotById[at])return slotSpot(def.slotById[at],spec(item).kind);
      const spot=def.places[at]?.[item];
      return spot?{x:X(spot.x),y:spot.y+(spec(item).kind==="plaque"?-2:2),depth:6.6,island:spot.island}:null;
    }
    const wall=typeof Ch1BoardView!=="undefined"?Ch1BoardView.mountWall(room,"frames",id,()=>state,{x:id==="8"?660:id==="5"?520:150,y:102}):null;
    const pocket=V.tag(s,18,124,"口袋：鑰匙",{size:16,color:"#ffdf6b",bg:"#241d38",depth:49}).setOrigin(0,.5).setScrollFactor(0).setVisible(false);
    function refresh(){
      for(const [item,o] of Object.entries(items)){
        if(busyItem(item)){o.badge?.sync();continue}
        const p=placeOf(item),sp=o.sprite;
        sp.setVisible(!!p&&(!spec(item).visible||spec(item).visible(state)));
        if(p)sp.setPosition(p.x,p.y).setScale(o.sx,o.sy).setDepth(p.depth).setAlpha(1);
        o.badge?.sync();
      }
      for(const o of Object.values(slots)){
        const h=o.h,item=itemIn(h.id);
        if(h.kind==="door"){
          const locked=h.locked&&!state.on[h.id],mark=item&&!locked?spec(item).mark:null;
          const to=item&&!locked?def.islands[spec(item).to]:null;
          o.arch.set(mark);
          o.dest.setText(to?wayText(h,spec(item).to):item||done()?"":"沒掛門牌").setColor(mark?V.MARKS[mark].css:"#b9b4d0");
          if(o.lock){o.lock.clear();o.lockTag.setVisible(locked);if(locked){const x=o.x,y=h.y-84;o.lock.lineStyle(6,0xd9b465,1).beginPath();o.lock.arc(x,y-6,13,Math.PI,0);o.lock.strokePath();o.lock.fillStyle(0xd9b465,1).fillRect(x-19,y-7,38,30);o.lock.fillStyle(0x1d1830,1).fillCircle(x,y+5,5).fillRect(x-3,y+6,6,11)}}
        }else if(h.kind==="frame"){
          o.wrap?.setText(wrapCode(h,item));
          if(h.doorTo){
            const open=!!item&&spec(item).shows==="door";
            o.glow.setAlpha(open?.6:0);slots.stairs?.desc?.setVisible(!open);o.dest.setVisible(open).setText(wayText(h,h.doorTo)).setColor(V.MARKS[def.islands[h.doorTo].mark].css);
          }
        }else if(h.kind==="card"){
          const good=h.id==="card1"?item==="litLamp":item==="fire";
          o.glow.setAlpha(good?.55:0);
        }else if(o.door){o.door.set(!!state.on[h.id]);o.tag.setText(state.on[h.id]?"出口":"出口鎖")}
        else o.icon.setVisible(!!state.on[h.opens]);
        o.cord?.show(!!item&&!spec(item).fixed&&!done()&&legal("pick",item));
      }
      for(const o of Object.values(portals)){
        const open=done()||leads(o.p.island,o.p.to);
        o.tag.setAlpha(open?1:.45).setVisible(!done()||o.p.id==="exit");
      }
      for(const b of Object.values(bells)){b.g.setAlpha(done()?.35:1);if(done())b.name.setColor("#8f8aa8")}
      pocket.setVisible(!done()&&Object.values(state.at).includes("pocket"));
      drawReal();syncRoads(!arrived);
      wall?.sync(false);
      if(guard){
        const open=done()||guardOpen(),x=open?guard.home+52:guard.home;
        if(!guard.moving)guardPose(open?"-aside":"");
        if(guard.x!==x&&!guard.moving){guard.x=x;guard.nameTag.x=guard.plate.x=x}
        guard.setAlpha(open?.85:1);guard.nameTag.setText(open?"守衛讓路了":"盲眼守衛");
      }
      syncTargets();
    }

    /* ---------- 按上的目標 ---------- */
    const targets=[];
    function target(tid,data){
      const t={id:tid,type:"fr",def:{},r:-1,x:0,base:GROUND_Y,...data};
      t.glowAt=[0,0];targets.push(t);room.things.push(t);return t;
    }
    const focusOf=sp=>()=>({x:sp.x,y:sp.y,w:Math.max(56,sp.displayWidth),top:sp.y-sp.displayHeight});
    const can=type=>which=>legal(type,which)?"new":"seen";
    function syncTargets(){
      const held=state.hold;
      for(const t of targets){
        const k=t.kind;
        if(k==="item"){
          const p=placeOf(t.key),sp=spec(t.key),onGround=p&&!def.slotById[state.at[t.key]]&&(!sp.visible||sp.visible(state));
          t.r=!done()&&onGround&&(!held||sp.kind==="key")?46:-1;
          if(p){t.x=p.x;t.base=def.places[state.at[t.key]]?.[t.key]?.y??GROUND_Y}
        }else if(k==="spot"){
          const spot=held?def.places[t.key]?.[held]:null;
          const on=!done()&&!!spot&&legal("drop",t.key);
          t.r=on?48:-1;t.mark_.setVisible(on);t.tag.setVisible(on);
          if(on){t.x=X(spot.x);t.base=spot.y;t.mark_.setPosition(t.x,t.base);t.tag.setPosition(t.x,t.base+18)}
        }else if(k==="cord"){
          const item=itemIn(t.key);t.r=!done()&&!!item&&legal("pick",item)?32:-1;
        }else if(k==="bell")t.r=done()?-1:40;
      }
    }
    function buildTargets(){
      for(const item of Object.keys(def.items)){
        const sp=items[item].sprite;
        target("item-"+item,{kind:"item",key:item,use:()=>take(item),mark:()=>can("pick")(item),focus:focusOf(sp)});
      }
      for(const place of Object.keys(def.places)){
        const mark=s.add.container(0,0).setDepth(5.45),g=s.add.graphics();
        g.fillStyle(0xffe38a,.22).fillEllipse(0,-2,76,18);g.lineStyle(3,0xffe38a,.9).strokeEllipse(0,-2,76,18);
        mark.add(g);mark.setVisible(false);
        const tag=V.tag(s,0,0,"放這裡",{size:14,color:"#ffe694"}).setVisible(false);
        const t=target("drop-"+place,{kind:"spot",key:place,mark_:mark,tag,use:()=>putDown("drop",place),putHeld:()=>putDown("drop",place),mark:()=>"seen",
          focus:()=>({x:t.x,y:t.base,w:70,top:t.base-40})});
      }
      for(const o of Object.values(slots)){
        const h=o.h;
        if(h.kind==="lock"&&h.opens)continue; /* 門上的鎖跟門是同一個目標 */
        target("slot-"+h.id,{kind:"slot",key:h.id,def:{},r:h.kind==="door"?40:h.kind==="lock"?48:54,x:o.x,base:h.y,
          use:()=>useSlot(o),putHeld:()=>h.kind!=="lock"&&!PuzzleFrames.doorTarget(def,state,h.id)?.open&&putDown("put",h.id),
          mark:()=>slotMark(o),focus:()=>({x:o.x,y:h.kind==="card"?352:h.y,w:h.kind==="card"?112:96,top:h.kind==="card"?312:h.y-96})});
        if(o.cord)target("cord-"+h.id,{kind:"cord",key:h.id,x:o.cord.x,base:h.y,use:()=>{const item=itemIn(h.id);if(item)take(item)},
          mark:()=>legal("pick",itemIn(h.id))?"new":"seen",focus:()=>({x:o.cord.x,y:h.y,w:40,top:h.y-64})}); /* 拿得下來重用的：亮 */
      }
      for(const b of Object.values(bells))target("bell-"+b.b.id,{kind:"bell",key:b.b.id,r:40,x:b.x,base:b.b.y,use:()=>ring(b),
        mark:()=>legal("use",b.b.id)?"new":"seen"});
    }

    /* ---------- 操作 ---------- */
    const busy=()=>room.phase==="scene"||room.busy;
    function after(){refresh();room.idle=0;if(!done()&&PuzzleFrames.solved(state))room.solve(flag)}
    function fly(sprite,x,y,ms,then){
      s.tweens.killTweensOf(sprite);
      s.tweens.add({targets:sprite,x,y,duration:ms,ease:"Quad.InOut",onComplete:()=>{then?.()}});
    }
    function take(item){
      if(busy()||!legal("pick",item))return;
      const o=items[item];
      if(spec(item).kind==="key"){
        const ghost=s.add.image(o.sprite.x,o.sprite.y,o.sprite.texture.key).setOrigin(.5,1).setDepth(11);
        step("pick",item);keep();playCue("loot-get",1.2);s.fxRing(ghost.x,ghost.y-12,0xffe694,1);
        fly(ghost,s.hero.x,s.hero.y-60,360,()=>ghost.destroy());
        room.say0("撿到鑰匙，收進口袋了。手上的東西不受影響。");after();return;
      }
      if(Carry.holding())return;
      from=state.at[item];
      s.tweens.killTweensOf(o.sprite);
      if(!Carry.pick(room,o))return;
      step("pick",item);keep();after();
    }
    /* 放進凹槽（put）或放回本島的地上（drop） */
    function putDown(type,where){
      const item=state.hold;
      if(busy()||!item||Carry.holding()!==items[item]||!legal(type,where))return false;
      const h=type==="put"?def.slotById[where]:null,spot=h?slotSpot(h,spec(item).kind):{x:X(def.places[where][item].x),y:def.places[where][item].y+2,depth:6.6};
      const before=state;step(type,where);keep();
      if(!Carry.drop(room,spot,()=>placed(item,h))){state=before;keep();return false}
      refresh();return true;
    }
    function placed(item,h){
      if(h?.kind==="frame"){
        if(h.doorTo)room.say0(spec(item).shows==="door"?h.id==="wallU"?"圖包進門牌框裡了：高處伸出一條廊橋，往右走就到。":"圖包進門牌框裡了：右邊的鎖鏈升起，走過去就到。":"這面牆認的是拱門畫，換一幅試試。");
        else if(spec(item).shows==="door")room.say0("只掛了圖，外面沒有包門牌框：看得到，走不進去。");
        zoneSfx("painting-alive");s.fxRing(X(h.x),frameY(h),0x9fe8ff,1.6);s.fxBurst(X(h.x),frameY(h),{n:14,speed:[60,200],grav:200,colors:[0xbfe8ff,0xffe9a8],ttl:[300,700]})}
      else if(h?.kind==="door"){const mark=spec(item).mark;zoneSfx("portal-in",1.3);s.fxRing(X(h.x),h.y-90,V.MARKS[mark].color,1.8);
        const to=spec(item).to;room.say0(to===h.island?"這張門牌指的就是這座島，路繞了一圈，哪裡也沒去。":to==="X"?"出口台放下石階了。":"路接上了，走過去就是"+def.islands[to].name+"。");beam(X(h.x),h.y-90,h.island,to)}
      else if(h?.kind==="card"){ /* 盲眼守衛摸牌：合就讓開，不合就搖頭 */
        if(h.id==="card1"){if(item==="litLamp"){zoneSfx("gate-open");room.say0("盲眼守衛摸了摸牌子，點點頭，往旁邊讓開。")}else shake()}
        else if(item!=="fire")room.say0("這塊牌子跟畫對不上，出口沒有動靜。");
        else zoneSfx("painting-alive",1.2);
      }
      after();
    }
    /* 門牌掛對了：一顆光從門牌飛到打開的那條路，看得出是誰開的 */
    function beam(x,y,from,to){
      const b=barriers.find(q=>q.a===from&&q.b===to||q.a===to&&q.b===from);if(!b||s.fxReduced)return;
      const dot=s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff0b8).setScale(1.5).setDepth(12);
      s.tweens.add({targets:dot,x:(b.x1+b.x2)/2,y:GROUND_Y-90,duration:420,ease:"Sine.In",onComplete:()=>dot.destroy()});
    }
    /* 搖頭：手摸牌子，身體左右晃兩下 */
    function shake(){
      if(!guard)return;
      zoneSfx("frame-wrong");room.say0("盲眼守衛摸了摸牌子，搖搖頭。牠只認描述。");
      const x=guard.home;guard.moving=true;guardPose("-shake");
      if(guard.hand)s.tweens.add({targets:guard.hand,x:-96,y:-6,duration:300,yoyo:true,hold:520});
      s.tweens.add({targets:guard,x:{from:x-9,to:x+9},delay:420,duration:110,yoyo:true,repeat:3,onComplete:()=>{guard.moving=false;guard.x=x;refresh()}});
    }
    function useKey(where){
      if(busy()||!legal("put",where))return false;
      const h=def.slotById[where];
      step("put",where);keep();
      const k=s.add.image(s.hero.x,s.hero.y-60,V.keyArt(s)).setDepth(11);
      room.cutscene(520,()=>{});
      fly(k,X(h.x),h.y-70,340,()=>{k.destroy();zoneSfx("gate-open");s.fxRing(X(h.x),h.y-80,0xffe694,1.8);s.fxShake(200,.005);after()});
      return true;
    }
    /* 下一步是「走過去」時，提示光點指到哪：打開的路口、往高處的廊橋或石階 */
    function roadPoint(id_){
      const door=PuzzleFrames.doorTarget(def,state,id_);if(!door)return [-999,-999];
      if(door.to==="X"&&id==="8")return [(steps.x1+steps.x2)/2,steps.top-30];
      if(sky&&(door.island==="A"&&door.to==="C"||door.island==="C"))return [door.island==="A"?sky.x1+40:sky.x2-40,HIGH-30];
      const b=barriers.find(q=>q.a===door.island&&q.b===door.to||q.b===door.island&&q.a===door.to);
      return b?[(b.x1+b.x2)/2,GROUND_Y-60]:[X(door.x),door.y-90];
    }
    const wayText=(h,to)=>{
      if(to==="X")return "↖ 往 出口台";if(to===h.island)return "繞回 "+def.islands[to].name;
      const right=def.islands[to].x0>def.islands[h.island].x0;return right?"往 "+def.islands[to].name+" →":"← 往 "+def.islands[to].name;
    };
    function useSlot(o){
      if(busy())return;
      const h=o.h,item=itemIn(h.id),held=state.hold;
      if(h.kind==="lock"){
        if(done()){room.say0("出口打開了，往右走過去。");return}
        if(!useKey(h.id)){playCue("door-locked");room.say0("出口鎖著，要找鑰匙。")}
        return;
      }
      if(h.kind==="door"||h.doorTo){
        if(item&&PuzzleFrames.doorTarget(def,state,h.id)?.open){room.say0(PuzzleFrames.doorTarget(def,state,h.id).to===h.island?"這張門牌指的就是這座島。":"路已經通了，直接走過去。");return}
        const lock=def.slots.find(q=>q.opens===h.id);
        if(h.locked&&!state.on[h.id]){if(!lock||!useKey(lock.id)){playCue("door-locked");room.say0("這座門上了鎖，要找鑰匙。")}return}
        if(held){if(legal("put",h.id))putDown("put",h.id);else room.say0(item?"這裡已經有東西了。":"這個放不上去。");return}
        if(h.doorTo){if(item)take(item);else room.say0("空畫框，下面寫著「"+h.desc+"」。");return}
        room.say0("門上沒掛牌子，路不會通。");return;
      }
      if(held){
        if(legal("put",h.id))putDown("put",h.id);
        else room.say0(item?"這裡已經有東西了。":h.kind==="card"?"畫下面只插得進描述牌。":"畫框只裝得下畫。");
        return;
      }
      if(item){if(legal("pick",item))take(item);else room.say0("機關定住了。");return}
      room.say0(h.kind==="card"?"畫下面的插牌槽是空的。":"空畫框，下面寫著「"+h.desc+"」。");
    }
    function ring(b){
      if(busy())return;
      if(!legal("use",b.b.id)){room.say0("收回鈴只叫得回掛過、留在別座島的牌。");playCue("prop-bell",1.6);return}
      const before=state.at;step("use",b.b.id);keep();zoneSfx("recall-bell");s.fxRing(b.x,b.b.y-40,0xffa84a,1.8);
      for(const [item,place] of Object.entries(state.at)){
        if(before[item]===place)continue;
        const o=items[item],p=placeOf(item);o.flying=true;o.sprite.setVisible(true).setDepth(11);
        fly(o.sprite,p.x,p.y,620,()=>{o.flying=false;s.fxRing(p.x,p.y-24,0xffa84a,1);refresh()});
      }
      after();
    }
    function slotMark(o){
      const h=o.h;
      if(h.kind==="lock")return done()?"seen":legal("put",h.id)?"new":"shut";
      if(h.kind==="door"||h.doorTo){
        const lock=def.slots.find(q=>q.opens===h.id);
        if(lock&&legal("put",lock.id))return "new";
        const door=PuzzleFrames.doorTarget(def,state,h.id);
        if(door?.open)return "seen";
      }
      if(state.hold)return legal("put",h.id)?"new":"shut";
      /* 空手：裝著拿得下來的畫或牌就亮；已經放對、讓守衛讓路或出口開了的那一塊不亮 */
      const item=itemIn(h.id),right=h.kind==="card"&&item===(h.id==="card1"?"litLamp":"fire");
      return !done()&&!right&&legal("pick",item)?"new":"seen";
    }

    /* 站上高處時頭和符號會頂到上方的目標字：疊到就先收起來（盤面房不走房間自己的那一套） */
    function clearGoal(){
      const g=room.goalT,m=s.heroMark,cam=s.cameras.main,b=s.hero.body;if(!g)return;
      const top=Math.min(b.top-20,m?.kind?m.im.y-m.im.displayHeight:Infinity)-cam.scrollY;
      g.setAlpha(Math.abs(s.hero.x-cam.scrollX-585)<g.width/2+40&&top<g.y+g.height&&b.bottom-cam.scrollY>g.y?0:1);
    }

    /* ---------- 提示 ---------- */
    let asked=null,answer=null,ghost=0;
    const next=()=>{if(asked!==state){asked=state;answer=ZonePuzzle.solve(PuzzleFrames,id,state)?.[0]||null}return answer};
    function point(){
      const a=next();if(!a)return [-999,-999];
      if(a.type==="pick"){
        const at=def.slotById[state.at[a.id]],cord=at&&slots[at.id]?.cord; /* 掛在門上的牌和畫要按旁邊的取物鉤，不是門本身 */
        if(cord)return [cord.x,at.y-60];
        const p=placeOf(a.id);return p?[p.x,p.y-20]:[-999,-999];
      }
      if(a.type==="drop"){const spot=def.places[a.id][state.hold];return [X(spot.x),spot.y-16]}
      if(a.type==="use")return bells[a.id]?[bells[a.id].x,bells[a.id].b.y-40]:[-999,-999];
      if(a.type==="go")return roadPoint(a.id);
      const h=def.slotById[a.id];
      return [X(h.x),h.kind==="door"?h.y-90:h.kind==="frame"?frameY(h):h.kind==="card"?334:h.y-80];
    }

    const part={
      r:0,wall,
      board:{get state(){return state},next,point,items,targets,emblems,room:id,ox,wall,
        act:(type,target_)=>type==="pick"?take(target_):type==="put"&&def.slotById[target_]?.kind==="lock"?useKey(target_):type==="put"||type==="drop"?putDown(type,target_):type==="use"?ring(bells[target_]):null},
      get glowAt(){return point()},
      dirty:()=>layoutKey(state)!==layoutKey(PuzzleFrames.start(id)),
      clear:()=>{state=PuzzleFrames.start(id);from=null;keep()},
      tangled:()=>{const a=next();return a?.type==="use"&&!bells[a.id]}, /* 最快的下一步是從頭來 */
      demo(){ /* 第三段提示：一顆光點從主角身上飛到下一步要按的地方 */
        const [x,y]=point();if(x<0)return;
        const dot=s.add.image(s.hero.x,s.hero.y-60,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff0b8).setScale(1.6).setDepth(12);
        s.tweens.add({targets:dot,x,y,duration:900,ease:"Sine.InOut",onComplete:()=>{s.fxRing(x,y,0xffe694,1.2);dot.destroy()}});
      },
      arrive(){
        buildTargets();
        refresh();syncRoads(true);arrived=true;
        if(PuzzleFrames.solved(state)&&!done())room.later(200,()=>room.solve(flag)); /* 上一趟剛解開就離開：進房補寫 */
        if(id==="5"&&!done()&&!zoneWorld(ZID).puzzle?.["frames-5-demo"]){ /* 開場演一次：牠用手摸牌子讀 */
          putRecord("frames-5-demo",{seen:true});
          const show=()=>{
            if(QuestUi.open){room.later(200,show);return} /* 確認框開著時不開演：演出中按下的「重置」會被吃掉 */
            if(busy())return;
            const cam=s.cameras.main; /* 手機上守衛在技能鈕那一側，鏡頭帶過去看牠摸牌 */
            room.cutscene(2500,()=>{});cam.stopFollow();cam.pan(guard.home,270,400,"Sine.easeInOut");shake();
            room.later(2100,()=>{cam.pan(s.hero.x,270,350,"Sine.easeInOut",true);room.later(370,()=>cam.startFollow(s.hero,false,.08,.08))});
          };
          room.later(700,show);
        }
      },
      solved(f,now){
        if(f!==flag)return;
        if(state.hold)Carry.cancel(); /* 解開時手上還抱著的放回原位：機關定住以後就沒有地方可放了 */
        if(targets.length)refresh();
        if(!now){zoneSfx("puzzle-solved");syncRoads(false);room.say0(room.data.doneText);wall?.sync(true,{solvedJustNow:true})}
      },
      update(time){
        /* 人走到哪座島，盤面就記哪座島 */
        if(!busy()&&s.hero.body.blocked.down){
          const x=s.hero.x-ox,bottom=s.hero.body.bottom;let where=null,best=1e9;
          if(sky?.on&&bottom<HIGH+24&&s.hero.x>sky.x1&&s.hero.x<sky.x2-16); /* 還在廊橋上：沒有到任何一座島 */
          else if(id==="8"&&(state.on.door4||done())&&bottom<XT.y+30&&x<=XT.x1+10)where="X";
          else for(const [k,isl] of islands){const gap=x<isl.x0?isl.x0-x:x>isl.x1?x-isl.x1:0;if(gap<best){best=gap;where=k}}
          if(where&&where!==state.island){crossedAt=time;state={...state,island:where};keep();refresh();if(!done()&&PuzzleFrames.solved(state))room.solve(flag)}
        }
        syncRoads(false);drawWater(time);
        for(const o of Object.values(items)){const sp=o.sprite;o.halo.setVisible(sp.visible).setPosition(sp.x,sp.y-sp.displayHeight/2)}
        clearGoal();
        if(!s.fxReduced)for(const [item,o] of Object.entries(items))if(spec(item).kind==="key"&&o.sprite.visible&&!def.slotById[state.at[item]]){
          const p=placeOf(item);if(p)o.sprite.y=p.y-6+Math.sin(time/240)*4;
        }
      },
      dispose(){wall?.dispose();for(const o of Object.values(items))o.badge?.destroy();for(const o of Object.values(slots))o.tagMark?.destroy()}
    };
    return part;
  }

  return { frBoard };
};
