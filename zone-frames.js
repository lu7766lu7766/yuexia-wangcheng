"use strict";
/* 第 1 章關 2 懸門畫廊（十房）。盤面規則在 puzzle-frames.js（含步數、卡死、亂按的測試），畫面零件在 zone-frames-view.js。
   房：1 畫廊前廳 → 2 掛門牌 → 3 空畫框 → 4 少一張牌 → 5 描述對不上 → 6 斷頭路（伏擊）↑ 7 畫中門 ← 8 迴廊總圖 ← 9 守衛房；
       10 密室在 1 的上面（變霧）。
   房裡每一樣能按上的東西（地上的牌與畫、凹槽、門、鈴、放下的位置）都是一個 thing；能不能做一律問 PuzzleFrames.actions。
   存檔只記每樣東西上次放下的位置，手上抱著什麼不存（carry.js 的約定）。 */
(function registerFrames(){
  if(typeof Castle==="undefined"||typeof ZONES==="undefined"||typeof Carry==="undefined"||typeof PuzzleFrames==="undefined"
    ||typeof ZonePuzzle==="undefined"||typeof FramesView==="undefined")return;
  const V=FramesView,ZID="ch1-frames",GUARD_WON="frames-guard",AMBUSH="frames-ambush";
  /* ox＝盤面座標往右移多少，width＝遊戲裡的房寬。兩端留給手機的搖桿與按鍵；
     手機進房落點固定在 x=260（zoneSafeX），所以 ox 要讓鈴和牌子離 260 超過按上範圍。 */
  const LAYOUT={"2":{ox:270,width:1240},"3":{ox:270,width:1590},"4":{ox:300,width:2070},"5":{ox:300,width:1620},"7":{ox:300,width:2240},"8":{ox:310,width:2250}};
  const ROOM_KEY=id=>"frames-"+id;

  /* ---------- 存檔：攤成一層的字串清單（分區存檔不收巢狀物件） ---------- */
  const pair=text=>{const i=text.indexOf(":");return [text.slice(0,i),text.slice(i+1)]};
  const flags=list=>Object.fromEntries(list.map(k=>[k,true]));
  function readBoard(id,rec){
    if(!rec)return PuzzleFrames.start(id);
    try{return PuzzleFrames.load(id,{v:rec.v,room:id,island:rec.island,hold:null,at:Object.fromEntries(rec.at.map(pair)),on:flags(rec.on),seen:{hung:flags(rec.hung)}})}
    catch(e){return PuzzleFrames.start(id)}
  }
  function writeBoard(state,from){
    const at=Object.entries(state.at).map(([item,place])=>item+":"+place);
    if(state.hold)at.push(state.hold+":"+from); /* 手上抱著的記回原本的位置 */
    return {v:state.v,island:state.island,at,on:Object.keys(state.on),hung:Object.keys(state.seen.hung)};
  }
  const putRecord=(key,value)=>{const w=zoneWorld(ZID);w.puzzle={...w.puzzle,[key]:value};save()};
  /* 自己畫的名牌也登記給房間：頭上出現符號時往上讓、壓到小地圖時淡掉 */
  const nameplate=(room,t)=>{const entry={t,x:t.x,y0:t.y};room.plates.push(entry);return entry};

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
        /* 沒放下就離房、掉下去、敲歸位鈴：放回抱起來的地方 */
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
    for(const b of def.bells){const o=bells[b.id]={b,x:X(b.x),...V.bell(s,X(b.x),b.y,b.kind)};nameplate(room,o.name)}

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
        const t=s.textures.createCanvas(key,W,540),c=t.getContext(),BLEND=60;
        emblems.forEach((e,i)=>{
          const [art,shade]=WALL[e.mark],from=Math.max(0,e.left-(i?BLEND:0)),w=Math.min(W,e.right+BLEND)-from;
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
    /* 第 8 房出口台上的守衛房門是房間資料裡的零件（捷徑籠看 room.exitUp）：台子升起來才看得到 */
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
    const wall=typeof Ch1BoardView!=="undefined"?Ch1BoardView.mountWall(room,"frames",id,()=>state,{x:id==="8"?660:150,y:102}):null;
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
      for(const b of Object.values(bells))target("bell-"+b.b.id,{kind:"bell",key:b.b.id,r:40,x:b.x,base:b.b.y,use:()=>ring(b),upOnly:b.b.kind==="reset",
        mark:()=>b.b.kind!=="reset"&&legal("use",b.b.id)?"new":"seen"}); /* 歸位鈴一律暗色 */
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
      if(b.b.kind==="reset"){
        Carry.cancel(); /* 第一步：手上的、落地中的先結算（契約 13.2） */
        if(done())return;
        if(!legal("use",b.b.id)){room.say0("東西都還在原來的位置。");playCue("prop-bell",1.3);return}
        step("use",b.b.id);keep();zoneSfx("room-reset");playCue("prop-bell",1.2);s.fxRing(b.x,b.b.y-40,0xe2ddf2,1.6);
        for(const o of Object.values(items))s.tweens.killTweensOf(o.sprite),o.flying=false;
        const at=PuzzleFrames.spawn(state),x=X(at.x);
        room.cutscene(320,()=>{});room.place(x,at.y);s.cameras.main.scrollX=Phaser.Math.Clamp(x-585,0,Math.max(0,s.worldW-1170));s.cameras.main.flash(240,60,80,160);
        room.say0("歸位鈴響了：東西和人都回到原處。");after();return;
      }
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
      if(a.type==="use")return [bells[a.id].x,bells[a.id].b.y-40];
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
          room.later(700,()=>{
            if(busy())return;
            const cam=s.cameras.main; /* 手機上守衛在技能鈕那一側，鏡頭帶過去看牠摸牌 */
            room.cutscene(2500,()=>{});cam.stopFollow();cam.pan(guard.home,270,400,"Sine.easeInOut");shake();
            room.later(2100,()=>{cam.pan(s.hero.x,270,350,"Sine.easeInOut",true);room.later(370,()=>cam.startFollow(s.hero,false,.08,.08))});
          });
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

  /* ================= 其他零件 ================= */
  /* 蒙眼的看守人：講怎麼認畫與認牌（守衛房出題前的線索） */
  function frKeeper(room,d){
    const s=room.s;V.statue(s,d.x,d.base+2,130,"f-keeper");s.add.ellipse(d.x,d.base+6,84,12,0x000000,.4).setDepth(3);
    room.plate(d.x,d.base-160,"畫廊看守人");
    return {r:70,mark:()=>zoneWorld(ZID).puzzle?.keeper?"seen":"new",
      use:()=>{putRecord("keeper",{seen:true});room.say("畫廊看守人","",[
        "我的眼睛看不見。alt 替代文字讓我聽得懂這張圖；純裝飾的圖寫 alt=\"\"。",
        "門楣是 <a>，門牌 href 寫要去的檔名（例如 crow.html），中文檔名也合法。",
        "<img> 沒有結尾標籤，src 指圖片位置；載不到時 alt 也可能直接顯示。"])}};
  }
  /* 牆上掛著看的畫（附小字），不能拿 */
  function frShow(room,d){
    const s=room.s;
    s.add.image(d.x,225,V.emptyFrame(s)).setDepth(3.4);s.add.image(d.x,225,V.picture(s,d.shows)).setDepth(3.5);V.paper(s,d.x,296,d.text).setDepth(3.6);
    return {};
  }
  /* 通往密室的細裂縫 */
  function frCrack(room,d){
    const s=room.s,g=s.add.graphics().setDepth(3.3),x=d.x,B=GROUND_Y;
    g.fillStyle(0x05040c,.95).fillPoints([[-7,0],[-16,-46],[-4,-84],[-12,-122],[3,-158],[8,-112],[0,-84],[12,-42],[8,0]].map(([dx,dy])=>({x:x+dx,y:B+dy})),true);
    g.lineStyle(2,0x9aa2c8,.55).lineBetween(x-16,B-46,x-30,B-54);g.lineBetween(x+8,B-112,x+24,B-124);
    nameplate(room,V.tag(s,x,B-182,"細裂縫",{size:15,color:"#c9c6e0"}));
    /* 變成霧飄進裂縫就鑽進去。飛行時鍵盤的 ↑ 是往上飛，不能靠「按上」；出來後要先離開裂縫才會再鑽 */
    let armed=false;
    return {update(){
      const h=s.hero,inside=Math.abs(h.x-x)<28&&h.body.bottom>B-90;
      if(!inside){armed=true;return}
      if(armed&&s.form==="霧"&&!room.busy&&room.phase==="explore"){armed=false;room.go("frames-10","to-f1")}
    }};
  }
  /* 缺角門牌的門：走進去原地彈回，怪物跟著醒來 */
  function frChip(room,d){
    const s=room.s,x=d.x,B=d.base,arch=V.arch(s,x,B);arch.set("月");
    const chip=s.textures.exists("f-plaque-chip"),p=s.add.image(x,B-176,chip?"f-plaque-chip":V.plaque(s,"月")).setDisplaySize(50,50).setDepth(6.5);
    if(!chip)s.add.graphics().setDepth(6.6).fillStyle(0x0d0a18,1).fillTriangle(x+4,B-203,x+28,B-203,x+28,B-179);
    nameplate(room,V.tag(s,x,B-218,"缺角的牌",{color:"#ffb3b3",size:16}));
    const chipTag=typeof Ch1BoardView!=="undefined"?Ch1BoardView.tag(s,'href=\n"cro.html"',{x,y:B-142,size:11,depth:6.8,color:"#fecaca",bg:"#5c1919"}):null;
    const wake=()=>{if(!room.done(AMBUSH)&&!room.ambushOn){zoneSfx("portal-bounce");room.ambush(true)}};
    return {r:44,mark:()=>"seen",
      use:()=>{zoneSfx("portal-bounce");s.fxRing(x,B-80,0xff9ca8,1.6);s.fxShake(180,.006);
        room.place(x-110,B);s.hero.setVelocity(-220,-200);room.say0("模擬：伺服器說找不到 cro.html（404），門把人彈回來了！");
        if(typeof Ch1Board!=="undefined"&&typeof Ch1BoardView!=="undefined")Ch1BoardView.openModal(Ch1Board.renderBrokenLink(),{auto:true});
        wake()},
      dispose:()=>chipTag?.destroy(),
      update:()=>{if(s.hero.x>d.trigger&&!s.dead&&room.phase==="explore")wake();p.setAlpha(.85+.15*Math.sin(s.time.now/260))}};
  }
  /* 第 8 房出口台上的守衛房門：台子升起來才出現 */
  function frGuardDoor(room,d){
    const s=room.s,B=d.base,im=zoneImg(s,"door",d.x,B+6,150,3.4),tag=V.tag(s,d.x,B-138,"守衛房",{size:17});nameplate(room,tag);
    const open=()=>room.opened("frames-8");
    return {r:52,show:on=>{im.setVisible(on);tag.setVisible(on)},
      mark:()=>open()?(zoneWorld(ZID).solved.includes(GUARD_WON)?"seen":"new"):"shut",
      use:()=>{if(!open()){room.say0("出口台還沒通。");return}room.go("frames-9","back")}};
  }

  /* 牆面壓暗，畫框、門牌才跳得出來；地板與坑洞維持原本的斷崖畫法 */
  const dim=(s,width)=>s.add.rectangle(width/2,GROUND_Y/2,width+800,GROUND_Y,0x060412,.22).setDepth(1.5);
  function frDim(room){if(!room.data.things.some(t=>t.type==="fr-board"))dim(room.s,room.data.width);return {}} /* 盤面房在鋪牆面時一起壓暗 */

  /* ================= 房間資料 ================= */
  const hints=(first,second,third)=>[{at:45,text:first},{at:90,text:second,glow:"next"},{at:135,text:third||"看好了，下一步按那裡。",glow:"next",demo:"next"}];
  const base=(name,o)=>({name,width:1170,safe:true,bg:"f-bg-gal-front",bgTop:true,ledge:"stone",bgm:"gallery",gaps:[],platforms:[],hints:[],hintBy:"看守人",...o,things:[{type:"fr-dim",id:"dim"},...(o.things||[])]});
  function puzzleRoom(n,name,o){
    const def=PuzzleFrames.rooms[n],L=LAYOUT[n],key=ROOM_KEY(n),islands=Object.entries(def.islands).filter(([k])=>!(n==="8"&&k==="X")).map(([,v])=>v);
    const gaps=[];
    for(let i=1;i<islands.length;i++){const from=islands[i-1].x1+L.ox,to=islands[i].x0+L.ox;if(to-from>=40)gaps.push({from,to})}
    if(n==="3")gaps.push({from:620+L.ox,to:760+L.ox});
    if(n==="8")gaps.push({from:920+L.ox,to:990+L.ox});
    const platforms=def.platforms.filter(p=>p.y<GROUND_Y&&p.id!=="step"&&p.id!=="x").map(p=>({x1:p.x0+L.ox,x2:p.x1+L.ox,top:p.y}));
    return base(name,{width:L.width,gaps,platforms,solve:key,carry:true,smallMap:true,...o,things:[{type:"fr-board",id:"next",board:n},...(o.things||[])]});
  }
  Object.assign(ZONES.rooms,{
    "frames-1":base("畫廊前廳",{width:1580,padR:250,earlyFight:true,mobs:[[1120,"skeleton"],[1280,"grimoire"]],alias:{"crack":"to-f10"},
      goal:"目標：往右走進畫廊",intro:"牆上掛著畫，畫下各有一行小字。看守人蒙著眼站在那裡。",
      things:[
        {type:"fr-show",id:"show-a",x:300,shows:"bridge",text:"能走過溪的扶手石橋"},
        {type:"fr-keeper",id:"keeper",x:560},
        {type:"fr-show",id:"show-b",x:760,shows:"lamp",text:"照亮夜路的銅吊燈"},
        {type:"candle",id:"a",x:180},{type:"candle",id:"b",x:1060}]}),
    "frames-2":puzzleRoom("2","掛門牌",{entry:"to-f1",
      goal:"目標：走到對面的鹿島",doneGoal:"目標：往右走到下一間",intro:"三座浮島隔著深淵，路口的門樓都沒掛門牌。",doneText:"石橋升起來了！往右走。",
      hints:hints("地上那塊牌子可以抱起來。門樓上有掛鉤。","牌上寫哪座島，路就接到哪座島。")}),
    "frames-3":puzzleRoom("3","空畫框",{entry:"to-f2",
      afterMobs:{mobs:[[920,"skeleton"],[1050,"grimoire"]],range:[390,1135]},
      goal:"目標：走到右邊的出口",doneGoal:"目標：往右走到下一間",intro:"前面斷了一截。空畫框下寫著一行小字。",doneText:"橋接上了！過橋往右走，鐵柵也升起來了。",
      hints:hints("讀一讀畫框下面那行小字。","放對的畫，畫裡的東西會變成真的。")}),
    "frames-4":puzzleRoom("4","少一張牌",{entry:"to-f3",
      afterMobs:{mobs:[[820,"skeleton"],[960,"grimoire"]],range:[790,1200]},
      goal:"目標：打開鴉島的出口鎖",doneGoal:"目標：往右走進下一間",intro:"三座門，門牌卻只有兩張。鴉島盡頭的出口上了鎖。",doneText:"出口打開了！石橋也升起來了，往右走。",
      hints:hints("留在門上的牌子帶不走。想想哪一張之後還用得到。","收回鈴能把掛在別座島的牌叫回身邊。")}),
    "frames-5":puzzleRoom("5","描述對不上",{entry:"to-f4",
      goal:"目標：讓盲眼守衛讓路，走到出口",doneGoal:"目標：往右走到下一間",intro:"盲眼守衛用手摸畫下的牌子。牠看不見畫。",doneText:"鐵柵升起來了！往右走。",
      hints:hints("守衛摸的是牌子上的字。看看字跟畫合不合。","地上的牌子不只一張，把對得上的那張換上去。")}),
    "frames-6":base("斷頭路",{entry:"to-f5",alias:{"stair":"to-f7"},
      steps:[
        {x1:880,x2:1060,top:360,when:room=>room.done(AMBUSH)&&Ch1Route.passed(room)},
        {x1:990,x2:1160,top:250,when:room=>room.done(AMBUSH)&&Ch1Route.passed(room)},
        {x1:880,x2:1080,top:140,when:room=>room.done(AMBUSH)&&Ch1Route.passed(room)}
      ],
      goal:(w,room)=>room.ambushOn?"目標：打退守在這裡的怪物":!room.done(AMBUSH)?"目標：找路往上走":Ch1Route.passed(room)?"目標：踩石台跳上缺口":abilityUsable("mist")?"目標：化霧飄過牆上的缺口":"目標：到石座拿透明薄紗",
      intro:"路到這裡就斷了。只有一座掛著缺角牌的門，缺口被一道牆隔開。",foes:["skeleton","grimoire"],
      ambush:{flag:AMBUSH,manual:true,mobs:[[760,"skeleton"],[300,"grimoire"]],say:"門裡的怪物被驚動了！打退牠們，石台才會伸出來。"},
      /* v92 打退怪物：牆上露出偏高的缺口、霧石座升起；化霧稍微升起飄過去，石台伸出後跳上缺口 */
      abilityPickup:{key:"mist",x:690,ready:()=>zoneWorld(ZID).solved.includes(AMBUSH),riseText:"牆上的石板碎了，露出一個缺口！石座也升起來了。",hint:"缺口的邊緣沾著一層白霧。"},
      abilityRoute:{id:"frames-gap",key:"mist",kind:"mist",fromX:780,toX:860,top:420,art:"frame-crack",safeBefore:690,safeAfter:930,
        reason:"缺口開得偏高，人跨不過去。",where:"打退怪物，缺口和石座就會出現。",doneText:"飄過缺口了！變回人形，踩石台往上去。"},
      things:[{type:"fr-chip",id:"chip",x:560,trigger:680},{type:"c1-barrier",id:"gapwall",style:"frame",x:820,flag:AMBUSH},{type:"candle",id:"a",x:220},{type:"candle",id:"b",x:1070}]}),
    "frames-7":puzzleRoom("7","畫中門",{entry:"to-f6",alias:{"stair":"to-f6"},
      goal:"目標：打開最遠那頭的出口鎖",doneGoal:"目標：往右走進下一間",intro:"兩面牆、幾幅畫。出口鎖在最遠的那一頭。",doneText:"出口打開了！往右走出去。",
      hints:hints("畫框下的小字寫著這面牆要什麼。","門的畫掛上牆，牆上那條路就會通。")}),
    "frames-8":puzzleRoom("8","迴廊總圖",{entry:"to-f7",alias:{"back-7":"to-f7"},
      goal:"目標：走上月島出口台",doneGoal:"目標：上出口台，進守衛房",intro:"四座門、三張牌、兩幅畫。月島上方的出口台四面都鎖著。",doneText:"出口台通了！上面的門通往守衛房。",
      hints:hints("暗處要先有光。缺口要先有橋。","掛過的牌可以用收回鈴叫回來。"),
      things:[{type:"fr-guard-door",id:"guard-door",to:"frames-9",x:LAYOUT["8"].ox+190,base:230}]}),
    "frames-10":base("密室",{alias:{"stair":"to-f1"},
      goal:w=>w.chests.includes("frames-c1")?"目標：從缺口落下回畫廊前廳":"目標：看看霧道後藏了什麼",intro:"霧道後是一間堆著舊畫框的小室。",
      platforms:[{x1:760,x2:920,top:GROUND_Y-115}],
      things:[{type:"fr-show",id:"old",x:430,shows:"door",text:"回家的那扇門"},{type:"chest",id:"frames-c1",x:840,base:GROUND_Y-115},{type:"candle",id:"a",x:620}]})
  });

  /* ================= 守衛房：缺角畫框 ================= */
  const beaten=()=>zoneWorld(ZID).solved.includes(GUARD_WON);
  const PLATFORMS=[{x1:220,x2:380,top:GROUND_Y-135},{x1:780,x2:940,top:GROUND_Y-135}];
  const fDemo=(label,code,body)=>({label,code,html:typeof Ch1Board!=="undefined"?Ch1Board.demoHtml(label,body):body});
  const fEsc=s=>typeof Ch1Board!=="undefined"&&Ch1Board.esc?Ch1Board.esc(s):String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const fImg=(k,alt)=>typeof Ch1Board!=="undefined"&&Ch1Board.realImg?Ch1Board.realImg(k,alt):"";
  const guessNote=(c,it)=>`<p class="note err">你猜的是「${fEsc(it.options[c])}」，跟實際結果不同。</p>`;
  const pickItem=(iid,group,kind,prompt,options,why,demo)=>({id:iid,group,kind,prompt,options,ans:0,why,shuffle:true,demo});
  const QUIZ={type:"pick",keepCorrect:true,rule:"回想剛才的畫廊，選出正確的 HTML 答案",count:3,reducedCount:2,reduceAt:3,hintAt:2,submitLabel:"說給畫框聽",
    items:[
      pickItem("g1","href-swap","bug","想連到目標檔名 crow.html，畫面顯示字為「鴉島」。原碼寫 <a href=\"鴉島\">crow.html</a>，錯在哪？",
        ["href 要寫 crow.html，中間才放「鴉島」","<a> 要改成 <img>","檔名不可含 .html"],
        "href 是要去的目標檔名，標籤夾住的是給人看的文字；中文檔名本身合法，錯在對不上實際檔名。",
        c=>c===1?fDemo("你選的改成 <img> 實際結果","<img src=\"鴉島\" alt=\"crow.html\">","<div class=\"row err\">"+fImg("brokenImg","crow.html")+"<div><b>img 不是超連結</b><br><small>點了不會跳頁，且找不到「鴉島」圖檔。</small></div></div>")
          :fDemo("原碼實際結果（.html 是合法副檔名）","<a href=\"鴉島\">crow.html</a>","<p class=\"err\">模擬點擊：伺服器說找不到「鴉島」（404）</p><p>畫面字印成：<a href=\"#bad\">crow.html</a>；檔名含 .html 完全合法。</p>")),
      pickItem("g2","href-swap","view","網頁上出現藍色底線可點文字「鹿島」，點下去前往 deer.html，對應原碼是？",
        ["<a href=\"deer.html\">鹿島</a>","<a href=\"鹿島\">deer.html</a>","<img src=\"deer.html\">"],
        "href 寫要去的位置 deer.html，中間放給人看的「鹿島」。",
        c=>c===1?fDemo("你選的 <a href=\"鹿島\">deer.html</a>","<a href=\"鹿島\">deer.html</a>","<p class=\"err\">畫面顯示成 <a href=\"#bad\">deer.html</a>，點下去會找「鹿島」（模擬 404）。</p>")
          :fDemo("你選的 <img src=\"deer.html\">","<img src=\"deer.html\">","<div class=\"row err\">"+fImg("brokenImg","")+"<div><b>這不是連結</b><br><small>把 HTML 網頁當圖片載入只會破圖。</small></div></div>")),
      pickItem("b1","bad-404","code","缺角門牌寫 <a href=\"cro.html\">鴉島</a>（少了字、檔案不存在），點下去會怎樣？",
        ["模擬：伺服器說找不到（404）","瀏覽器會自動猜成 crow.html","網頁把門牌改寫成正確檔名"],
        "404 是伺服器找不到檔案時回的訊息，瀏覽器不會替你改錯字。",
        (c,it)=>fDemo("模擬：伺服器說找不到","<a href=\"cro.html\">鴉島</a>","<p class=\"err\">模擬：伺服器說找不到 cro.html（404）</p>"+guessNote(c,it)+"<p class=\"note\">瀏覽器不會猜成 crow.html，也不會改寫門牌。</p>")),
      pickItem("b2","bad-404","bug","門牌寫 <a href=\"中文頁.html\">說明</a> 但伺服器裡根本沒有這個檔。真正的原因是？",
        ["寫的檔名跟實際存在的檔名對不上","中文檔名在 HTML 裡是非法的","少了 </a> 結尾標籤"],
        "中文檔名也合法；找不到檔案的原因是它對不上伺服器裡真正的檔名。",
        (c,it)=>fDemo("模擬 404 說明","<a href=\"中文頁.html\">說明</a>","<p class=\"err\">模擬：伺服器說找不到「中文頁.html」（404）</p>"+guessNote(c,it)+"<p class=\"note\">中文檔名合法，且原碼已經有 &lt;/a&gt;；問題只在檔案不存在。</p>")),
      pickItem("i1","img-tag","bug","寫成 <img src=\"bridge.png\"></img> 放扶手石橋圖，哪個說法最正確？",
        ["<img> 沒有結尾標籤，不寫 </img>","<img> 必須包文字在中間","src 只能寫中文名稱"],
        "img 的 src 是圖片位置，是單標籤、沒有結尾標籤。",
        c=>c===1?fDemo("你說 <img> 要包文字","<img src=\"bridge.png\">扶手石橋</img>","<div class=\"row err\">"+fImg("bridge","")+"<div><b>扶手石橋</b>（文字不會收進圖裡）</div></div><p class=\"note\">&lt;img&gt; 是單標籤，替代文字要寫在 alt 屬性。</p>")
          :fDemo("英文檔名完全合法","<img src=\"bridge.png\" alt=\"扶手石橋\">","<div class=\"row\">"+fImg("bridge","扶手石橋")+"<div><b>bridge.png 正常載入</b></div></div><p class=\"note err\">src 可用英文或中文檔名，沒有「只能中文」。</p>")),
      pickItem("i2","img-tag","view","圖框裡還沒放圖，先顯示「待放圖」。要放扶手橋圖片應該怎麼填？",
        ["在 src 填 bridge.png","把 alt 改成 bridge.png","改成 <a href=\"bridge.png\">"],
        "src 決定要載入哪一張圖，alt 是替代文字。",
        c=>c===1?fDemo("你選的把 alt 改成 bridge.png","<img src=\"\" alt=\"bridge.png\">","<div class=\"row err\">"+fImg("empty","bridge.png")+"<div><b>還是沒圖</b><br><small>alt 只是說明文字，不會載入圖片。</small></div></div>")
          :fDemo("你選的改成 <a href=\"bridge.png\">","<a href=\"bridge.png\">扶手橋</a>","<p class=\"err\"><a href=\"#bridge\">扶手橋</a> → 變成超連結，不會把圖直接放進畫框。</p>")),
      pickItem("w1","alt-purpose","code","盲眼守衛看不見吊燈圖，<img src=\"lamp.png\" alt=\"…\"> 的替代文字該寫什麼？",
        ["亮著的銅吊燈","lamp.png","圖一"],
        "alt 是給看不見圖的人聽的說明，破圖時也可能顯示；寫檔名或編號沒辦法讓人懂。",
        c=>c===1?fDemo("你選的 alt=\"lamp.png\"","<img src=\"lamp.png\" alt=\"lamp.png\">","<div class=\"row\">"+fImg("lamp","lamp.png")+"<div class=\"say bad\">守衛聽到：lamp.png ✕（只聽到檔名）</div></div>")
          :fDemo("你選的 alt=\"圖一\"","<img src=\"lamp.png\" alt=\"圖一\">","<div class=\"row\">"+fImg("lamp","圖一")+"<div class=\"say bad\">守衛聽到：圖一 ✕（不知是什麼圖）</div></div>")),
      pickItem("w2","alt-purpose","view","圖片破圖時，<img src=\"brazier.png\" alt=\"燒旺的火盆\"> 通常能讓讀者看見什麼？",
        ["破圖圖示配文字「燒旺的火盆」","什麼都看不到變成全黑","自動跳轉到首頁"],
        "圖片載不出來時，alt 文字也可能顯示在破圖旁，協助人理解圖片內容。",
        (c,it)=>fDemo("破圖＋alt 實際結果","<img src=\"brazier.png\" alt=\"燒旺的火盆\">","<div class=\"row\">"+fImg("brokenImg","燒旺的火盆")+"<div><b>燒旺的火盆</b></div></div>"+guessNote(c,it)+"<p class=\"note\">不會變全黑，也不會自動跳回首頁。</p>")),
      pickItem("d1","alt-deco","code","一張純粹裝飾用的金色花邊線條，alt 應該怎麼寫？",
        ["alt=\"\"（空字串）","alt=\"一條很漂亮的金色裝飾線條\"","把 <img> 改成 <a>"],
        "純裝飾的圖寫 alt=\"\"，讀螢幕軟體就會安靜跳過，不會干擾聽重點。",
        c=>c===1?fDemo("你選的長文字 alt","<img src=\"border.png\" alt=\"一條很漂亮的金色裝飾線條\">","<div class=\"row\">"+fImg("decoBorder","一條很漂亮的金色裝飾線條")+"<div class=\"say bad\">讀螢幕：一條很漂亮的金色裝飾線條……（干擾閱讀重點）</div></div>")
          :fDemo("你選的改成 <a>","<a href=\"border.png\"></a>","<p class=\"err\"><a href=\"#border\"></a>裝飾線條變成空的超連結（&lt;a&gt; 沒圖也沒字），更會讓讀螢幕混亂。</p>")),
      pickItem("d2","alt-deco","bug","如果每條裝飾花邊都硬寫很長的 alt，對看不見圖的人有什麼影響？",
        ["會聽到一堆沒用的重複說明，較慢找到重點","圖片會自動隱形","瀏覽器會跳出 404"],
        "純裝飾圖寫 alt=\"\" 才能讓讀螢幕專心讀真正的資訊。",
        (c,it)=>fDemo("裝飾圖寫太長 vs alt=\"\"","<img src=\"border.png\" alt=\"金色花邊\">","<div class=\"row\">"+fImg("decoBorder","金色花邊")+"<div class=\"say bad\">讀螢幕一直唸出：金色花邊、金色花邊…</div></div>"+guessNote(c,it)+"<p class=\"note\">圖片不會隱形，也不會因此變 404。</p>")),
      pickItem("t1","link-text","view","多島換乘表上，把鴉牌從門一召回後，門一在網頁上會變成什麼？",
        ["沒有 href 的無效門（變灰不可連）","仍然能傳送去鴉島","自動改成連到鹿島"],
        "牌召回後原門失去 href，連結同步失效變灰。",
        (c,it)=>fDemo("召回後原門實際結果","<a>門一（已失效）</a>","<p><a class=\"off\">門一（無牌，已失效）</a></p>"+guessNote(c,it)+"<p class=\"note\">原門不會保留連結，也不會自己改連鹿島。</p>")),
      pickItem("t2","link-text","code","<a href=\"moon.html\">月島出口台</a> 裡的「月島出口台」有什麼作用？",
        ["顯示在畫面上給人看並點擊的文字","伺服器必須建立的資料夾名稱","圖片的替代文字"],
        "href 是目標位置，標籤中間夾住的是給人看的連結文字。",
        (c,it)=>fDemo("原碼實際結果","<a href=\"moon.html\">月島出口台</a>","<p><a href=\"#moon\">月島出口台</a> <span class=\"badge ok-tag\">前往 moon.html</span></p>"+guessNote(c,it)+"<p class=\"note\">標籤中間的字是顯示在畫面的連結文字。</p>")),
      pickItem("il1","img-link","bug","想讓一張門的圖「按了就走到鹿島」，哪一個寫法對？",
        ["<a href=\"deer.html\"><img src=\"door.png\" alt=\"鹿島的門\"></a>","<img src=\"door.png\" href=\"deer.html\">","<img src=\"deer.html\">"],
        "把 <img> 整個包在 <a> 的開始標籤和結尾標籤中間，按圖就是按連結。",
        c=>c===1?fDemo("你選的 img 加 href","<img src=\"door.png\" href=\"deer.html\">","<div class=\"row\">"+fImg("door","鹿島的門")+"<div class=\"say bad\">按了沒反應：圖片標籤沒有 href 這個屬性</div></div>")
          :fDemo("你選的 img 指向網頁","<img src=\"deer.html\">","<div class=\"row err\">"+fImg("brokenImg","")+"<div><b>破圖</b><br><small>網頁不是圖片，而且這樣也按不走。</small></div></div>")),
      pickItem("il2","img-link","view","牆上只有 <img src=\"door.png\">，外面沒有包 <a>。按下去會怎樣？",
        ["只是一張圖，按了不會走","自動走到 door.png 那一頁","圖片消失"],
        "圖片自己不是連結，外面要包 <a href=\"…\"> 才按得走。",
        c=>c===1?fDemo("只有圖片","<img src=\"door.png\">","<div class=\"row\">"+fImg("door","門")+"<div class=\"say bad\">沒有換頁：這裡沒有任何連結</div></div>")
          :fDemo("圖片還在","<img src=\"door.png\">","<div class=\"row\">"+fImg("door","門")+"<div><b>圖照樣掛著</b><br><small>按圖片不會讓它不見。</small></div></div>")),
      pickItem("nt1","new-tab","view","<a href=\"deer.html\">鹿島</a> 沒有寫 target，按下去會怎樣？",
        ["原來這一頁直接換成鹿島","多開一個新分頁，原頁還在","什麼都不會發生"],
        "沒寫 target，就在原來的分頁換過去，原本的畫面會離開。",
        (c,it)=>c===1?fDemo("沒有 target 的連結","<a href=\"deer.html\">鹿島</a>","<p><a href=\"#deer\">鹿島</a> → 這一頁換成鹿島</p>"+guessNote(c,it)+"<p class=\"note\">要開新分頁得另外寫 target 屬性。</p>")
          :fDemo("連結照樣有作用","<a href=\"deer.html\">鹿島</a>","<p><a href=\"#deer\">鹿島</a> 按得下去</p>"+guessNote(c,it)+"<p class=\"note\">有 href 就會前往，只是在原分頁換過去。</p>")),
      pickItem("nt2","new-tab","bug","想要按了連結後，原來的頁面還留著、另外開一個新分頁。要加哪個屬性？",
        ["target=\"_blank\"","href=\"_blank\"","alt=\"_blank\""],
        "target=\"_blank\" 讓連結開在新分頁，原來那一頁還在。",
        c=>c===1?fDemo("你選的 href=\"_blank\"","<a href=\"_blank\">鹿島</a>","<p class=\"err\">原頁換成找 _blank 這個檔案（模擬 404）。href 是「要去哪」。</p>")
          :fDemo("你選的 alt=\"_blank\"","<a href=\"deer.html\" alt=\"_blank\">鹿島</a>","<p><a href=\"#deer\">鹿島</a> → 照樣在原分頁換過去。<br>alt 是圖片的替代文字，管不到開哪個分頁。</p>"))]};
  const RESULT={core:"<a> 的 href 寫去哪、中間放顯示字；<img> 無結尾標籤，alt 說明圖片（純裝飾寫 alt=\"\"）。",
    life:[{t:"點網頁上的連結",d:"href 決定去哪一頁，404 是伺服器說找不到（中文檔名合法）"},{t:"圖片載不出來",d:"alt 給看不見圖的人聽，破圖時也可能顯示"},{t:"按圖片就換頁",d:"<a href> 包住 <img>，圖就是連結"},{t:"看完還想回原頁",d:"連結加 target=\"_blank\"，會開新分頁"}],
    heading:"剛才學到的其實就是——超連結與替代文字",
    rows:[
      {kind:"self",icon:"self",title:"門楣與門牌＝<a href=\"…\">顯示字</a>",sub:"404 是伺服器找不到檔案",castle:"掛牌的拱門與缺角牌",life:"<a href=\"crow.html\">鴉島</a>；缺字 cro.html 會找不到",mem:"href 寫目標檔名，中間才是給人看的字。"},
      {kind:"far",icon:"far",title:"畫框與描述牌＝<img src=\"…\" alt=\"…\">",sub:"<img> 沒有結尾標籤",castle:"空畫框與守衛聽到的話",life:"alt 讓看不見圖的人聽得懂，純裝飾圖寫 alt=\"\"",mem:"src 指位置，alt 講內容。"}],
    html:`<p class="q-url-note">口訣：<b>href 寫去哪，alt 說圖是什麼，裝飾留 alt=""。</b></p>`};
  const TALK={exit:"回迴廊總圖",keeper:"畫廊看守人",statue:"缺角畫框",boss:"缺角畫框",
    ask:"缺了一角的我，只認得說得清楚的人。先答我！",rule:QUIZ.rule,
    pass:"說得清楚……那就看你打不打得過我！",roar:"畫框動起來了！",
    lost:"不敵缺角畫框…已通過的考驗會保留，這次牠的體力變弱了，再來一次！",help:"看守人會在途中拋進愛心幫你！",
    winTitle:"缺角畫框倒下了！",replayTitle:"再次擊敗缺角畫框！",hint:"想想剛才的門和畫：門看掛的牌，畫看那行小字說它做什麼。",retry:"再想一想",
    tipAsk:"走近缺角畫框，頭上出現符號就按上。",tipPass:"考驗已通過：走近畫框按上，直接開戰。",tipWon:"畫廊安靜了。想再挑戰，走近按上就行。",
    goalAsk:"目標：通過缺角畫框的考驗",goalFight:"目標：打倒缺角畫框",goalWon:"缺角畫框倒下了",goalBattle:"目標：打倒缺角畫框"};
  const NOTES=["href 寫目標檔名，中文檔名合法；404 是伺服器說找不到","<img> 無結尾標籤；純裝飾圖寫 alt=\"\"","<a> 包住 <img>，按圖就走","target=\"_blank\" 開新分頁，原頁還在"];
  function framesGuardData(){
    const d=guardData("pro-02",{platforms:PLATFORMS,exit:90,startX:190,candles:[1060,110],talk:TALK,quiz:[QUIZ],result:RESULT,scene:{center:null,plinth:null},
      guard:{bg:"f-bg-gal-front",exit:["frames-8","to-guard"],after:["回迴廊看看","frames-8","to-guard"],notes:NOTES,doorName:"房"}});
    Object.assign(d,{id:ZID,name:"懸門畫廊",barTitle:"缺角畫框",cluePrefix:"懸門畫廊・"});
    d.boss=ch1GuardBoss("frame",{left:240,right:930}); /* 招式與圖見 quest-foes.js、foes.js */
    return d;
  }
  /* 序章守衛房的存檔與發獎綁著五間序章關（S.quest、S.study、ROOMS），這裡改記在本區存檔 */
  const FramesGuardRoom=typeof GuardRoom==="function"&&GuardRoom?class extends GuardRoom{
    constructor(scene){super(scene,framesGuardData(),"frames-9")}
    buildDecor(){super.buildDecor();dim(this.s,this.data.width)}
    get q(){const w=zoneWorld(ZID);w.puzzle||={};return w.puzzle["frames-guard"]||(w.puzzle["frames-guard"]={pass:false,lose:0})}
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
      const w=zoneWorld(ZID);if(first)w.solved.push(GUARD_WON);this.q.pass=false;this.q.lose=0;delete this.q.answered;
      const xp=HERO_LEVEL.guard+(first?HERO_LEVEL.room:0),list=["戰鬥經驗 +"+xp],up=gainHeroXp(xp);
      if(up)list.push("升到 Lv "+up);
      if(first){grantMoonShards(1,"懸門畫廊守衛",false);list.push("月光碎片 +1")}
      const reward=Chapter1.guardReward(ZID,first);list.push(...reward.list);
      S.jobPass=true;
      s.levelQuiet=false;save(true);refreshChar();updateSkillUI();
      s.cameras.main.setBounds(0,0,r.width,540);this.setPose(this.art?.hurt);
      s.bossFall(b,{floor:this.floorY,fig:this.art?FOE_ART[r.boss.pose]:null,h:r.boss.height,onBurst:()=>{QuestUi.bar(null);this.setPose(this.art?.down);if(reward.drop)s.spawnDrop(reward.drop,b.x,b.y)},
        lines:[first?r.talk.winTitle:"守衛退下了！",...(heroLv()>lv0?["升到 Lv "+heroLv()+"！"]:[])],
        done:()=>this.later(900,()=>{this.unlock();this.result(first,list)})});
    }
    result(first,list){
      const r=this.data;
      for(const n of NOTES){const t=r.cluePrefix+n;if(!S.clues.includes(t))S.clues.push(t)}
      save();renderClues();
      const done=[["回迴廊看看",()=>Zones.enter("frames-8","to-guard")],["回石骨岔路廳",()=>Zones.enter("ch1-fork","to-frames")]];
      const body=`<ul class="q-got">${[...list,...NOTES.map(n=>"線索　"+n)].map(t=>`<li>${htmlText(t)}</li>`).join("")}</ul>`;
      if(!first){QuestUi.card(r.talk.replayTitle,body,done,"is-result");return}
      QuestUi.card(r.talk.winTitle,body,[["繼續",()=>this.lesson(done)]],"is-result");
      QuestUi.lock=performance.now()+1200;
    }
  }:null;
  if(FramesGuardRoom)ZONES.rooms["frames-9"]={name:"守衛房",width:1170,arena:true,bg:"f-bg-gal-front",ledge:"brass",gaps:[],platforms:PLATFORMS,
    questData:framesGuardData,make:scene=>new FramesGuardRoom(scene),things:[{type:"door",id:"back",x:90}]};

  /* ================= 註冊 ================= */
  for(const [type,part] of [["fr-board",frBoard],["fr-dim",frDim],["fr-keeper",frKeeper],["fr-show",frShow],["fr-crack",frCrack],["fr-chip",frChip],["fr-guard-door",frGuardDoor]])Castle.registerPart(type,part);
  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const grid=(x,y,w=1)=>({x,y,w,h:1});
  const X7=LAYOUT["7"].ox,X4=LAYOUT["4"].ox;
  const CELLS={
    "frames-1":["畫廊前廳",grid(3,8)],"frames-2":["掛門牌",grid(4,8)],"frames-3":["空畫框",grid(5,8)],"frames-4":["少一張牌",grid(6,8),{width:LAYOUT["4"].width}],
    "frames-5":["描述對不上",grid(7,8),{width:LAYOUT["5"].width}],"frames-6":["斷頭路",grid(8,8)],"frames-7":["畫中門",grid(7,7,2),{width:LAYOUT["7"].width}],
    "frames-8":["迴廊總圖",grid(5,7,2),{width:LAYOUT["8"].width}],"frames-9":["守衛房",grid(4,7),{kind:"guard",bossId:ZID}],
    "frames-10":["密室",grid(3,7),{kind:"secret",ability:"mist"}]
  };
  const names=Object.fromEntries(Object.entries(CELLS).map(([k,[n]])=>[k,n]));
  Castle.registerZone(ZID,{
    name:"懸門畫廊",prefix:"懸門畫廊",chapter:"ch1",stageId:ZID,gateKey:"懸門畫廊",legacyDefaultOpen:false,built:true,
    start:"frames-1",bgm:"gallery",textures:{...FRAMES_TEX,"z-bridge-chain":"assets/hd82/bridge-chain.webp","z-chest-shut":"assets/hd83/chest-shut.webp","z-chest-open":"assets/hd83/chest-open.webp"},
    chests:["frames-c1"],shorts:["trunk"],
    solved:["frames-2","frames-3","frames-4","frames-5",AMBUSH,"frames-7","frames-8",GUARD_WON,"trunk","frames-blank"],
    map:Object.fromEntries(Object.entries(CELLS).map(([k,[,g]])=>[k,[g.x,g.y]])),
    links:[["frames-1","frames-2"],["frames-2","frames-3"],["frames-3","frames-4"],["frames-4","frames-5"],["frames-5","frames-6"],["frames-6","frames-7"],["frames-7","frames-8"],["frames-8","frames-9"],["frames-1","frames-10"]],
    names,
    rooms:Object.fromEntries(Object.entries(CELLS).map(([k,[name,g,extra]])=>[k,{name,grid:g,bg:"f-bg-gal-front",ledge:"stone",bgm:"gallery",width:ZONES.rooms[k]?.width,...extra}])),
    openings:{
      "frames-1":[edge("to-fork","left","ch1-fork","to-frames"),edge("to-f2","right","frames-2","to-f1"),
        edge("to-f10","up","frames-10","to-f1",{pass:"flight",ability:"mist",x:930,w:95,y:260,land:[830,GROUND_Y],
          needMsg:"一道很細的霧道。變成霧才能飛進去。"})],
      "frames-2":[edge("to-f1","left","frames-1","to-f2"),edge("to-f3","right","frames-3","to-f2",{need:"frames-2"})],
      "frames-3":[edge("to-f2","left","frames-2","to-f3"),edge("to-f4","right","frames-4","to-f3",{need:"frames-3"})],
      "frames-4":[edge("to-f3","left","frames-3","to-f4"),edge("to-f5","right","frames-5","to-f4",{need:"frames-4",grate:true,needMsg:"出口鎖還沒打開，要找鑰匙。"})],
      "frames-5":[edge("to-f4","left","frames-4","to-f5"),edge("to-f6","right","frames-6","to-f5",{need:"frames-5"})],
      "frames-6":[edge("to-f5","left","frames-5","to-f6"),
        edge("to-f7","up","frames-7","to-f6",{pass:"hole",x:1000,w:150,land:[930,GROUND_Y],need:AMBUSH,needMsg:"怪物守著這裡，先把牠們打退。",needRoute:(w,room)=>Ch1Route.behind(room)?"":"frames-gap"})],
      "frames-7":[edge("to-f6","down","frames-6","to-f7",{pass:"hole",x:200,w:150,land:[310,GROUND_Y]}),
        edge("to-f8","right","frames-8","to-f7",{need:"frames-7",grate:true,needMsg:"出口鎖還沒打開，要找鑰匙。"})],
      "frames-8":[edge("to-f7","left","frames-7","to-f8"),
        edge("to-guard","left","frames-9","back",{kind:"door",x:LAYOUT["8"].ox+190,y:230}),
        edge("short-fork","down","ch1-fork","short-frames",{pass:"ride",x:LAYOUT["8"].ox+78,w:76,y:230,land:[430,GROUND_Y],need:"frames-8",oneWay:true,short:"trunk",setFlag:"trunk",show:room=>!!room.exitUp,needMsg:"出口台還沒通。"})],
      "frames-9":[edge("back","right","frames-8","to-guard",{kind:"door"})],
      "frames-10":[edge("to-f1","down","frames-1","to-f10",{pass:"hole",x:200,w:100,land:[360,GROUND_Y]})]
    },
    extra:{
      optionalGate:true,
      enter(){
        const z=Castle.zone(ZID),w=zoneWorld(ZID),here=[Castle.world().room,w.here].find(k=>z.rooms[k]?.built);
        const key=here||z.start;Zones.enter(key,key==="frames-9"?"back":w.safe||"");
      }
    }
  });
})();
