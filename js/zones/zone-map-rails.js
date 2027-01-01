/* 地圖室的軌道畫面（mapRailView）：礦車、道岔、轉盤、橋。規則在 js/puzzles/puzzle-rails.js。 */
"use strict";
function mapRailView(room,state,d){
  const s=room.s,board=d.board,graph=PuzzleRails.ROOM_GRAPHS[board],layout=MAP_LAYOUTS[board],B=GROUND_Y+4,calm=()=>s.fxReduced;
  const emap=Object.fromEntries(graph.edges.map(e=>[e.id,e]));
  const isStation=id=>graph.nodes[id]?.kind==="station";
  const pt=id=>layout.nodes[id];
  const img=(key,x,y,w,h,depth)=>{
    const im=s.add.image(x,y,s.textures.exists(key)?key:zoneStandIn(s,32,32)).setDepth(depth);
    if(w&&h)im.setDisplaySize(w,h);
    return im;
  };
  const stand=(key,x,w,h,depth,base=B)=>img(key,x,base,w,h,depth).setOrigin(.5,1);
  const shade=(x,w)=>s.add.ellipse(x,B+1,w,11,0x000000,.42).setDepth(3);

  /* 第 7 房深谷斷崖：層次岩壁、漸暗深淵、谷霧（無白亮條） */
  if(layout.chasm){
    const {from,to}=layout.chasm,cx=(from+to)/2;
    mapChasm(s,from,to);
    s.add.text(cx,GROUND_Y-10,"深谷斷崖",{
      fontFamily:FLOAT_FONT,fontSize:"12px",fontStyle:"bold",color:"#9cb8e8",stroke:"#05060f",strokeThickness:3
    }).setOrigin(.5,1).setDepth(3.2);
  }
  const onStartShore=st=>["west","westDead","westLoop","westSpur"].includes(st.player);

  /* 每條軌段的折線（站牌進入左緣或對應邊，不壓進文字框） */
  function edgePts(edge){
    const a=pt(edge.from),b=pt(edge.to),mids=layout.bends[edge.id]||[];
    let end=b;
    if(isStation(edge.to)){
      const dx=b[0]-(mids.length?mids[mids.length-1][0]:a[0]);
      const dy=b[1]-(mids.length?mids[mids.length-1][1]:a[1]);
      if(Math.abs(dy)>Math.abs(dx)*1.3)end=[b[0],b[1]+(dy>0?-layout.signH/2+4:layout.signH/2-4)];
      else if(dx<0)end=[b[0]+layout.signW/2-4,b[1]];
      else end=[b[0]-layout.signW/2+4,b[1]];
    }
    return [a,...mids,end];
  }
  function drawRailSeg(x1,y1,x2,y2,depth,thick=18,texKey="m-rail"){
    const len=Math.hypot(x2-x1,y2-y1);if(len<2)return null;
    const ang=Math.atan2(y2-y1,x2-x1)*180/Math.PI;
    const mx=(x1+x2)/2,my=(y1+y2)/2;
    const useKey=s.textures.exists(texKey)?texKey:"m-rail";
    const src=s.textures.exists(useKey)&&s.textures.get(useKey).getSourceImage();
    const seg=src
      ?s.add.tileSprite(mx,my,len,thick,useKey).setTileScale(thick/src.height)
      :s.add.rectangle(mx,my,len,thick*.6,0x5e6a7c);
    return seg.setDepth(depth).setAngle(ang);
  }
  /* 畫所有軌段：底軌＋彩色側邊識別條＋通電亮光＋接點鉚釘 */
  const edgeDraw={};
  for(const e of graph.edges){
    const pts=edgePts(e),parts=[],glowPts=[];
    const trackHex=e.trackColor?MAP_COLOR_HEX[e.trackColor]:e.color?MAP_COLOR_HEX[e.color]:null;
    const trimG=trackHex?s.add.graphics().setDepth(3.55):null;
    const glowG=s.add.graphics().setDepth(3.75).setBlendMode(Phaser.BlendModes.ADD);
    const overChasm=board===7&&(e.id==="swW->chasm"||e.id==="swE->chasm");
    for(let i=1;i<pts.length;i++){
      const [x1,y1]=pts[i-1],[x2,y2]=pts[i];
      const seg=drawRailSeg(x1,y1,x2,y2,3.4,overChasm?24:18,overChasm?"m-rail-bridge":"m-rail");
      if(seg)parts.push(seg);
      if(trimG){
        trimG.lineStyle(4,trackHex,.92).lineBetween(x1,y1-8,x2,y2-8);
        trimG.lineStyle(4,trackHex,.92).lineBetween(x1,y1+8,x2,y2+8);
      }
      glowPts.push({x:x1,y:y1},{x:x2,y:y2});
      if(i<pts.length-1)s.add.circle(x2,y2,7.5,0x6e5b3f).setStrokeStyle(2,0x2a2117).setDepth(3.65);
    }
    const gColor=trackHex||0xffe066;
    glowG.lineStyle(11,gColor,.34).strokePoints(glowPts);
    glowG.lineStyle(3,0xfff2b2,.92).strokePoints(glowPts);
    if(e.isLoop){
      const mid=pts[pts.length-1];
      s.add.circle(mid[0]+22,mid[1],14,0x000000,0).setStrokeStyle(3,0xa78bfa,.8).setDepth(3.6);
    }
    edgeDraw[e.id]={e,pts,parts,trimG,glowG,lit:false};
  }

  /* 第 5 房貨運鎖燈（改用圖示燈號與鎖頭，不放懸浮長句） */
  let lockLamp5=null;
  if(board===5){
    const g=s.add.graphics({x:516,y:266}).setDepth(4.6);
    const drawLamp=on=>{
      g.clear();
      g.fillStyle(0x161b2e,.94).fillRoundedRect(-14,-16,28,32,7);
      g.lineStyle(2,on?0xffe066:0x8c96a8,.95).strokeRoundedRect(-14,-16,28,32,7);
      if(on){
        g.fillStyle(0x6be0a6,1).fillCircle(0,-2,7);
        g.lineStyle(2.5,0xfff3b0,1).lineBetween(-4,8,4,8);
      }else{
        g.lineStyle(2.5,0xb8c2d4,1).strokeCircle(0,-5,5);
        g.fillStyle(0x525d70,1).fillRoundedRect(-7,-2,14,11,2);
        g.fillStyle(0x2a3140,1).fillCircle(0,3,2);
      }
    };
    drawLamp(!!state.seenNewNo);
    lockLamp5={g,draw:drawLamp};
  }
  const returnLock7=board===7?s.add.text(995,212,"鎖",{
    fontFamily:FLOAT_FONT,fontSize:"13px",fontStyle:"bold",color:"#ff9c8a",stroke:"#1a070b",strokeThickness:4,
    backgroundColor:"rgba(30,10,16,.86)",padding:{x:4,y:1}
  }).setOrigin(.5).setDepth(4.6):null;

  function updateLit(st){
    const lit=new Set(PuzzleRails.litSegments(st).segments);
    for(const [id,obj] of Object.entries(edgeDraw)){
      const on=lit.has(id);
      obj.lit=on;
      const locked5=board===5&&obj.e.requiresRoster&&!st.seenNewNo;
      for(const p of obj.parts){
        /* 沒通電與上鎖軌道都維持清晰暗軌，不可隱形讓道岔懸空 */
        p.setAlpha(locked5?.78:on?1:.88);
        if(p.type!=="Rectangle"){if(on)p.clearTint();else p.setTint(locked5?0x7c8a9e:0xa0aebf)}
      }
      if(obj.trimG)obj.trimG.setAlpha(locked5?.65:on?1:.78);
      obj.glowG.setVisible(on);
    }
    if(lockLamp5)lockLamp5.draw(!!st.seenNewNo);
    if(returnLock7){returnLock7.setText(st.eastUnlocked?"開":"鎖");returnLock7.setColor(st.eastUnlocked?"#9ff0b8":"#ff9c8a")}
  }

  /* 節點：發車台、轉盤、中轉站、道岔標誌、站牌 */
  const ttArrows={},swMarkers={},signObjs={};
  const edgeDirAngle=(nodeId,edgeId)=>{
    const e=emap[edgeId];if(!e)return 0;
    const pts=edgePts(e);
    if(e.from===nodeId)return Math.atan2(pts[1][1]-pts[0][1],pts[1][0]-pts[0][0])*180/Math.PI;
    const n=pts.length;
    return Math.atan2(pts[n-2][1]-pts[n-1][1],pts[n-2][0]-pts[n-1][0])*180/Math.PI;
  };
  const activeEdgeOf=(n,st)=>{
    if(n.kind==="switch")return n.out[st[n.mech]?1:0];
    if(n.kind==="turntable")return n.out[st[n.mech]%n.out.length];
    return null;
  };
  const connectRod=(x,topY)=>{
    const g=s.add.graphics().setDepth(3.1);
    g.lineStyle(2,0xc8a452,.42);
    for(let y=topY+22;y<B-72;y+=14)g.lineBetween(x,y,x,Math.min(y+7,B-72));
  };

  for(const n of Object.values(graph.nodes)){
    const [x,y]=pt(n.id);
    if(n.kind==="dock"){
      s.add.rectangle(x,y,20,22,0x3c3450).setStrokeStyle(2,0xc8a452).setDepth(3.9);
      if(board===3)s.add.text(x,y+38,"進站軌",{fontFamily:FLOAT_FONT,fontSize:"12px",fontStyle:"bold",color:"#ffe694",stroke:"#0b0d1d",strokeThickness:3}).setOrigin(.5).setDepth(4.2);
      connectRod(x,y);
    }else if(n.kind==="hub"){
      const ns=PuzzleRails.NUMBER_SETS[state.setIndex||0];
      img("m-sign",x,y,74,32,4.1);
      s.add.text(x,y,`${ns.cities[n.city]}`,{fontFamily:FLOAT_FONT,fontSize:"14px",fontStyle:"bold",color:"#ffe694",stroke:"#120a1c",strokeThickness:3}).setOrigin(.5).setDepth(4.3);
    }else if(n.kind==="waypoint"&&board===5){
      const ns=PuzzleRails.NUMBER_SETS[state.setIndex||0];
      img("m-sign-new",x,y,134,42,4.2);
      s.add.text(x,y,`白塔新號 ${ns.newWhiteTower}`,{fontFamily:FLOAT_FONT,fontSize:"13px",fontStyle:"bold",color:"#d8ffe8",stroke:"#0d241a",strokeThickness:3}).setOrigin(.5).setDepth(4.4);
    }else if(n.kind==="turntable"){
      img("m-turntable",x,y,...MAP_SIZE.turntable,4.1);
      const arr=img("m-turntable-arrow",x,y,...MAP_SIZE["turntable-arrow"],4.3).setOrigin(.32,.5);
      arr.setAngle(edgeDirAngle(n.id,activeEdgeOf(n,state)));
      ttArrows[n.id]={n,arr};
      connectRod(x,y+24);
    }else if(n.kind==="switch"){
      s.add.circle(x,y,17,0x1d253d,.95).setStrokeStyle(2.5,0x6bd5f7).setDepth(4.1);
      const arr=img("m-turntable-arrow",x,y,38,18,4.3).setOrigin(.28,.5);
      arr.setAngle(edgeDirAngle(n.id,activeEdgeOf(n,state)));
      swMarkers[n.id]={n,arr};
      connectRod(x,y);
    }else if(n.kind==="station"){
      const sw=layout.signW,sh=layout.signH;
      const tex=board===5?(n.isOld?"m-sign-old":n.isNew||n.isScenic?"m-sign-new":"m-sign"):"m-sign";
      const bg=img(tex,x,y,sw,sh,4.2);
      const ns=PuzzleRails.NUMBER_SETS[state.setIndex||0];
      let text="",fontSize=15,color="#fff4d6",crest=null;
      if(board===2||board===3){
        text=`${ns.cities[n.city]} 號`;fontSize=19;
      }else if(board===4){
        text=`${ns.cities[n.city]}-${ns.subCodes[n.room]}`;fontSize=17;
        const m=PuzzleRails.CITY_META[n.city];
        if(m)crest=img(mapCrestKey(s,m.badge,false),x-sw/2+2,y-sh/2+2,24,24,4.5);
      }else if(board===5){
        if(n.isScenic){text="觀光短程";fontSize=14;color="#b8ffe0"}
        else if(n.isOld){text=`舊 ${ns.oldWhiteTower} 號`;fontSize=15;color="#ffcfb8"}
        else if(n.isNew){text=`新 ${ns.newWhiteTower} 號`;fontSize=15;color="#d2ffe4"}
        else{text=`${ns.cities[n.city]} 號`;fontSize=16}
      }else if(board===7){
        const r7Label={westDead:"東短軌",westLoop:"東環形軌",westSpur:"東檢修台"};
        text=r7Label[n.id]||n.label;fontSize=13;color=n.subtype==="latch"?"#ffe694":"#e6f0ff";
      }else{
        /* 第 8 房：完整城名 15px 清晰顯示＋徽章（假站用缺角 crest-fake）＋軌道色條 */
        text=n.label;fontSize=15;color="#fff6e0";
        crest=img(mapCrestKey(s,n.badge,!!n.fake),x-sw/2+2,y-sh/2+2,26,26,4.5);
        const barColor=MAP_COLOR_HEX[n.trackColor]||0x8c96a6;
        s.add.rectangle(x,y+sh/2-5,sw-44,3,barColor,.92).setDepth(4.35);
      }
      const label=s.add.text(board===8?x+8:x,y,text,{
        fontFamily:FLOAT_FONT,fontSize:fontSize+"px",fontStyle:"bold",color,stroke:"#120a1c",strokeThickness:3.5
      }).setOrigin(.5).setDepth(4.4);
      const maxW=board===8?sw-34:sw-20;
      if(label.width>maxW)label.setScale(maxW/label.width,1);
      signObjs[n.id]={n,bg,label,crest};
    }
  }

  /* 地面控制把手（發車桿、道岔把手、轉盤旋柄） */
  const handles={};
  /* 一支桿子管來回（使用者 2027-01-01 嫌鈴跟桿子擠在一起）：車在站裡就發車，車在外面就叫回來；鎖台那支開鎖後改成坐車回西岸 */
  const LEVER_BACK={recall:"叫車回來",returnDockE:"回西岸"};
  const leverAct=(id,st)=>{
    if(PuzzleRails.solved(st))return id;
    if(id==="pull:latchE")return st.eastUnlocked?"returnDockE":id;
    const can=PuzzleRails.actions(st);return !can.includes(id)&&can.includes("recall")?"recall":id;
  };
  /* 「叫回來」「回西岸」要扳哪一支：人在的那一岸、車停的那一段 */
  const leverFor=(a,st)=>a==="returnDockE"?"pull:latchE":a!=="recall"?a
    :board===7?(onStartShore(st)?"launchW":"launchE"):board===4?(st.player==="hub"?"launch1":"launch2"):"launch";
  const throwLever=h=>{if(h?.im)s.tweens.add({targets:h.im,angle:{from:0,to:h.im.flipX?-24:24},duration:160,yoyo:true})};
  const showLevers=st=>{
    for(const [id,h] of Object.entries(handles)){
      if(!h.plate)continue;
      const act=homing?id:leverAct(id,st),text=act==="returnDockE"&&st.player!=="eastLatch"?"鎖已開":LEVER_BACK[act]||h.label;
      if(h.plate.text!==text){h.plate.setText(text);h.im.setFlipX(act!==id)}
    }
  };
  for(const [action,cfg] of Object.entries(layout.controls)){
    const x=cfg.x;
    if(action.startsWith("launch")||action.startsWith("pull:")){
      shade(x,64);const im=stand("m-lever",x,...MAP_SIZE.lever,6.3);
      handles[action]={x,im,label:cfg.label,plate:room.plate(x,GROUND_Y+14,cfg.label)};
    }else if(action.startsWith("flip:")){
      const id=action.slice(5),n=graph.nodes[id],ang=edgeDirAngle(id,activeEdgeOf(n,state));
      shade(x,58);
      const im=stand("m-switch-right",x,...MAP_SIZE["switch-right"],6.3).setAngle(Phaser.Math.Clamp(ang*.4,-12,12));
      const chevron=img("m-turntable-arrow",x,B-86,36,16,6.4).setOrigin(.3,.5).setAngle(ang);
      room.plate(x,GROUND_Y+14,cfg.label);
      handles[action]={x,im,chevron,n};
    }else if(action.startsWith("turn:")){
      const id=action.slice(5),n=graph.nodes[id];
      shade(x,66);
      const wheel=img("m-turntable",x,B-40,56,56,6.3);
      const chevron=img("m-turntable-arrow",x,B-40,42,20,6.4).setOrigin(.3,.5).setAngle(edgeDirAngle(id,activeEdgeOf(n,state)));
      room.plate(x,GROUND_Y+14,cfg.label);
      handles[action]={x,wheel,chevron,n};
    }
  }

  /* 第 8 房：真實缺口斷橋（層次斷崖、補齊前鎖牆擋變身／二段跳／衝刺，補好加地面 collider 可過橋） */
  let bridgeIm=null,bridgeText=null,bridgeFloorAdded=false;
  if(layout.bridge){
    const {x,y,w,h,from,to,wallX}=layout.bridge;
    if(from&&to)mapChasm(s,from,to);
    const initLv=room.opened("map-8")?3:Math.min(3,state.bridge||0);
    bridgeIm=stand("m-bridge-"+initLv,x,w,h,3.8,y);
    bridgeText=s.add.text(x,y-h-4,initLv>=3?"橋已補好 3/3":`斷橋 ${initLv}/3`,{
      fontFamily:FLOAT_FONT,fontSize:"14px",fontStyle:"bold",color:"#ffe694",stroke:"#0b0d1d",strokeThickness:4,
      backgroundColor:"rgba(10,12,28,.78)",padding:{x:5,y:1}
    }).setOrigin(.5,1).setDepth(4.5);
    if(wallX){
      room.walls.push({x:wallX,half:18,solid:true,gap:true,on:()=>!room.opened("map-8")});
    }
    const ensureBridgeFloor=()=>{
      if(bridgeFloorAdded||!from||!to)return;
      bridgeFloorAdded=true;
      room.addFloor(from,to);
      if(s.groundCollider)s.physics.world.removeCollider(s.groundCollider);
      s.groundCollider=s.physics.add.collider(s.hero,s.grounds,null,()=>s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=GROUND_Y+14,s);
    };
    if(room.opened("map-8"))ensureBridgeFloor();
    room._openBridgeFloor=ensureBridgeFloor;
  }
  const setBridgeLook=lv=>{
    if(!bridgeIm)return;
    const n=Math.min(3,lv|0),k="m-bridge-"+n;
    if(s.textures.exists(k))bridgeIm.setTexture(k).setDisplaySize(layout.bridge.w,layout.bridge.h);
    bridgeText?.setText(n>=3?"橋已補好 3/3":`斷橋 ${n}/3`);
    if(n>=3)room._openBridgeFloor?.();
  };

  /* 礦車（第 7 房載人時疊層：cart → heroRider → cart-front） */
  const cartTex="m-"+layout.cargo;
  const [cw,ch]=MAP_SIZE[layout.cargo];
  const cartSeat=mapCartSeat(board,state,graph),initNode=board===7?(pt(state.cart)?state.cart:"west"):"start";
  const cart=img(cartTex,...pt(initNode),cw,ch,7.2);
  const cartFront=layout.ride?img("m-cart-front",...pt(initNode),...MAP_SIZE["cart-front"],7.6).setVisible(false):null;
  let riderPic=null;
  let stopTag=null;
  const clearStopTag=()=>{if(!stopTag)return;const {lbl,sign}=stopTag;stopTag=null;
    s.tweens.killTweensOf(lbl);lbl.destroy();
    if(sign){s.tweens.killTweensOf(sign);sign.setAlpha(1).clearTint()}};
  /* 到站：站牌自己亮兩下、上面冒出站名，幾秒後都收掉。不畫框，也不留東西在場上（使用者 2027-01-01） */
  const showStopTag=(x,y,text,bad)=>{
    clearStopTag();
    const sign=Object.values(signObjs).find(o=>Math.hypot(o.bg.x-x,o.bg.y-y)<4)?.bg||null;
    const lbl=s.add.text(x,y-layout.signH/2-18,text,{
      fontFamily:FLOAT_FONT,fontSize:"14px",fontStyle:"bold",color:bad?"#ffb3b3":"#b9ffd0",stroke:"#120a1c",strokeThickness:4,
      backgroundColor:"rgba(10,12,28,.85)",padding:{x:6,y:2}
    }).setOrigin(.5,1).setDepth(8.8);
    const mine=stopTag={lbl,sign};
    if(sign){sign.setTint(bad?0xff9a8a:0xb4ffc8);if(!calm())s.tweens.add({targets:sign,alpha:.55,duration:260,yoyo:true,repeat:1})}
    s.tweens.add({targets:lbl,alpha:0,delay:bad?4200:3000,duration:420,onComplete:()=>{if(stopTag===mine)clearStopTag()}});
  };
  /* 車停在這一站時的位置：開進來那段軌道的末端（站牌前面），不是站牌正中間 */
  const seatAt=(nid,eid)=>{
    const e=emap[eid]||Object.values(emap).find(o=>o.to===nid),ep=e&&edgePts(e);
    return ep?.length?ep[e.to===nid?ep.length-1:0]:pt(nid);
  };
  const placeCartAtNode=nid=>{
    const p=seatAt(nid);if(!p)return;
    cart.setPosition(...p).setAngle(0);
    if(cartFront)cartFront.setPosition(p[0],p[1]+10).setAngle(0);
  };
  const syncControls=st=>{
    for(const [id,o] of Object.entries(swMarkers)){
      const ang=edgeDirAngle(id,activeEdgeOf(o.n,st));
      o.arr.setAngle(ang);
      const h=handles["flip:"+id];
      if(h?.chevron)h.chevron.setAngle(ang);
      if(h?.im)h.im.setAngle(Phaser.Math.Clamp(ang*.4,-12,12));
    }
    for(const [id,o] of Object.entries(ttArrows)){
      const ang=edgeDirAngle(id,activeEdgeOf(o.n,st));
      o.arr.setAngle(ang);
      const h=handles["turn:"+id];
      if(h?.chevron)h.chevron.setAngle(ang);
    }
  };
  if(cartSeat.node!=="start"&&pt(cartSeat.node))cart.setPosition(...seatAt(cartSeat.node,cartSeat.edge)); /* 車停在外面時離房再進來：停在當初停下的那一站 */
  updateLit(state);
  syncControls(state);

  /* 把 run.segments 展開成整條折線，雙向軌自動按起訖方向反轉 */
  function pathPolyline(run){
    const pts=[];let len=0;
    const add=p=>{const q=pts[pts.length-1];if(q){const d0=Math.hypot(p[0]-q[0],p[1]-q[1]);if(d0<1)return;len+=d0}pts.push(p)};
    const pNodes=run.path||[];
    for(let i=0;i<(run.segments||[]).length;i++){
      const eid=run.segments[i],e=emap[eid];if(!e)continue;
      let ep=edgePts(e);
      if(pNodes[i]?.node===e.to)ep=ep.slice().reverse();
      for(const p of ep)add(p);
    }
    if(!pts.length)add(pt(initNode));
    return {pts,len};
  }
  const sample=(pts,dist)=>{
    for(let i=1;i<pts.length;i++){
      const x1=pts[i-1][0],y1=pts[i-1][1],x2=pts[i][0],y2=pts[i][1];
      const step=Math.hypot(x2-x1,y2-y1);
      if(dist<=step||i===pts.length-1){
        const k=step?Math.min(1,dist/step):1;
        let deg=Math.atan2(y2-y1,x2-x1)*180/Math.PI;
        if(deg>90)deg-=180;else if(deg<-90)deg+=180;
        const ang=Phaser.Math.Clamp(deg,-26,26);
        return [Phaser.Math.Linear(x1,x2,k),Phaser.Math.Linear(y1,y2,k),ang];
      }
      dist-=step;
    }
    return [pts[0][0],pts[0][1],0];
  };

  /* 除錯／測試唯讀檢核接口：目前發亮的軌段與最後一趟車走的軌段 */
  room.mapState={
    get litSegments(){return Object.entries(edgeDraw).filter(([,o])=>o.lit).map(([id])=>id)},
    lastRunSegments:[]
  };

  /* 主角本尊坐進礦車（露出胸口以上，用站立幀確保不因跑步彎腰沉入車裡）：cart (7.2) → 本尊上半身 (7.4) → cart-front (7.6) */
  function mountRider(sx,sy,flip){
    if(s.heroVisual)s.heroVisual.setVisible(false);
    s.hero.setVisible(false);
    const hv=s.heroVisual,useKey=s.cfg?.sheet&&s.textures.exists(s.cfg.sheet)?s.cfg.sheet:hv?.texture?.key;
    if(useKey&&s.textures.exists(useKey)){
      const fr=s.textures.getFrame(useKey,0)||hv?.frame,fw=fr?.width||1,fh=fr?.height||1;
      riderPic=s.add.image(sx,sy+2,useKey,fr?.name??0).setOrigin(.5,.46).setDepth(7.4);
      riderPic.setScale(136/fh);
      riderPic.setCrop(0,0,fw,Math.round(fh*.46));
      riderPic.setFlipX(flip);
    }
    cartFront?.setPosition(sx,sy+10).setVisible(true);
  }
  /* 把車叫回來、送達後自動回車：礦車沿著剛才的軌道跑回來，不瞬移（使用者 2027-01-01） */
  const trips=[];let homing=null,booked=null; /* booked＝記著的發車 */
  const gap=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  function routeBack(goalId,here=[cart.x,cart.y]){
    const goal=pt(goalId),last=trips.pop();
    if(last&&gap(last[0],goal)<30&&gap(last[last.length-1],here)<layout.signW+40)return [here,...last.slice(0,-1).reverse()];
    /* 車本來就停在外面（重進房間、連搖兩次）：從最近的站沿軌道找路回去 */
    const from=Object.keys(graph.nodes).filter(id=>pt(id)).sort((a,b)=>gap(pt(a),here)-gap(pt(b),here))[0],came={[from]:null},queue=[from];
    while(queue.length&&!(goalId in came)){
      const at=queue.shift();
      for(const e of Object.values(emap)){const to=e.from===at?e.to:e.to===at?e.from:null;if(to&&!(to in came)&&pt(to)){came[to]={at,e};queue.push(to)}}
    }
    if(!(goalId in came))return [here,goal];
    const back=[];
    for(let id=goalId;came[id];id=came[id].at){const {at,e}=came[id],ep=edgePts(e);back.unshift(...(e.from===at?ep:ep.slice().reverse()))}
    return [here,...back];
  }
  /* 這條路還沒走完的部分 */
  function pathRest(pts,at,here){
    let i=1;for(;i<pts.length;i++){const step=gap(pts[i],pts[i-1]);if(at<step)break;at-=step}
    return [here,...pts.slice(i)];
  }
  function stopHome(arrive){
    booked=null;const h=homing;if(!h)return;homing=null;
    h.wait?.remove?.(false);h.tween?.stop();zoneSfxStop("cart-roll");
    if(arrive){placeCartAtNode(h.goalId);h.done?.()}
  }
  function driveHome(goalId,wait=0,done=null){
    /* 還在回來的路上又叫一次（走錯房間要叫兩次）：從現在的位置接著跑完這一段，再跑下一段，不可以跳到終點 */
    const h=homing,rest=h?pathRest(h.pts,h.at,[cart.x,cart.y]):[];
    if(h){stopHome(false);h.done?.()}
    if(!pt(goalId))return 0;
    const pts=[...rest,...routeBack(goalId,h?pt(h.goalId):undefined)].filter((p,i,a)=>!i||gap(p,a[i-1])>1);
    let len=0;for(let i=1;i<pts.length;i++)len+=gap(pts[i],pts[i-1]);
    if(len<4){placeCartAtNode(goalId);done?.();return 0}
    const ms=Math.min(rest.length?2400:1500,Math.max(420,len/.75)),mine=homing={goalId,done,pts,at:0};
    mine.wait=s.time.delayedCall(wait,()=>{
      if(homing!==mine)return;
      zoneSfxHold("cart-roll");s.fxDust(cart.x,cart.y+14,.5,.4);
      mine.tween=s.tweens.addCounter({from:0,to:len,duration:ms,ease:"Sine.InOut",onUpdate:tw=>{
        const [x,y,ang]=sample(pts,mine.at=tw.getValue());
        cart.setPosition(x,y).setAngle(ang);cartFront?.setPosition(x,y+10).setAngle(ang);
        if(riderPic)riderPic.setPosition(x,y+2).setAngle(ang*.25);
      },onComplete:()=>{if(homing!==mine)return;const keep=booked;stopHome(true);booked=keep;zoneSfx("cart-stop");s.fxDust(cart.x,cart.y+12,.6,.4);mine.then?.()}});
    });
    return wait+ms;
  }

  let runningCart=false,fakeMobSpawned=false;
  function play(run,after){
    clearStopTag();stopHome(true);
    /* 確認發車瞬間所有燈線與箭頭與實際狀態同步 */
    if(after){
      /* 用發車前那趟 run.segments 亮著，確保「亮線＝車走的路＝run 的路徑」 */
      const runSet=new Set(run.segments||[]);
      for(const [id,obj] of Object.entries(edgeDraw)){
        const on=runSet.has(id);obj.lit=on;
        for(const p of obj.parts){p.setAlpha(on?1:.88);if(p.type!=="Rectangle"){if(on)p.clearTint();else p.setTint(0xa0aebf)}}
        if(obj.trimG)obj.trimG.setAlpha(on?1:.78);
        obj.glowG.setVisible(on);
      }
      room.mapState.lastRunSegments=[...(run.segments||[])];
    }
    const {pts,len}=pathPolyline(run);
    trips.push(pts);if(trips.length>4)trips.shift();
    const travel=Math.min(2200,Math.max(650,run.durationMs||900));
    runningCart=true;
    const [sx,sy]=pts[0];cart.setPosition(sx,sy).setAngle(0);
    if(layout.ride)mountRider(sx,sy,run.action==="launchW");
    zoneSfxHold("cart-roll");s.fxDust(sx,sy+14,.6,.5);
    const rumble=s.time.addEvent({delay:1130,loop:true,callback:()=>zoneSfxHold("cart-roll")}); /* 音檔 1.2 秒：車還在跑就接下一段 */
    throwLever(handles[run.action]);
    s.tweens.addCounter({from:0,to:len,duration:travel,ease:"Sine.InOut",onUpdate:tw=>{
      const [cx,cy,ang]=sample(pts,tw.getValue());
      cart.setPosition(cx,cy).setAngle(ang);
      if(riderPic)riderPic.setPosition(cx,cy+2).setAngle(ang*.25);
      if(cartFront)cartFront.setPosition(cx,cy+10).setAngle(ang);
    },onComplete:()=>{
      rumble.remove();zoneSfxStop("cart-roll");zoneSfx("cart-stop");s.fxDust(cart.x,cart.y+12,.75,.5);
    }});
    return travel+120;
  }

  function finishRide(after){
    if(!layout.ride)return;
    if(riderPic){riderPic.destroy();riderPic=null}
    cartFront?.setVisible(false);
    cart.setAngle(0);
    s.hero.setVisible(true);
    if(s.heroVisual)s.heroVisual.setVisible(true);
    const landX=after.player==="west"?1435:after.player==="east"?290:after.player==="eastLatch"?680:(onStartShore(after)?1485:290);
    s.hero.x=landX;s.hero.y=GROUND_Y-2;s.hero.body.setVelocity(0,0);
  }

  function done(run,after){
    runningCart=false;
    finishRide(after);
    s.cameras.main.startFollow(s.hero,false,.08,.08);
    MapRosterUI.updateState(after);
    const endId=run.stop&&pt(run.stop)?run.stop:null;
    const ep=endId?pt(endId):[cart.x,cart.y];
    if(board===5&&run.outcome==="observed"){
      mapNote(0);
      showStopTag(ep[0],ep[1],`新號：${run.seenNewNo}`,false);
      room.say0(run.message);
      updateLit(after);
      return;
    }
    if(board===7&&(run.outcome==="crossed"||run.outcome==="returned"||run.outcome==="reach_latch")){
      s.fxSpark(ep[0],ep[1],1.1,0x80f0a6);
      room.say0(run.message);
      updateLit(after);
      return;
    }
    if(run.outcome==="ok"||run.outcome==="step"){
      s.fxSpark(ep[0],ep[1],1.3,0x80f0a6);
      if(board===2||board===3){mapNote(0);mapNote(1);showStopTag(ep[0],ep[1],`送達 ${run.stationNo} 號！`,false);updateLit(after)}
      else if(board===4){
        mapNote(2);
        if(run.outcome==="step"){showStopTag(ep[0],ep[1],`${run.city}中轉`,false);room.say0(run.message);updateLit(after)}
        else if(PuzzleRails.solved(after)){
          /* 解開後車停在最後一站，亮線維持該趟實際路線 */
          const sid=run.stationId&&pt(run.stationId)?run.stationId:endId;
          if(sid){showStopTag(...pt(sid),`送達 ${run.stationNo}！`,false)}
          room.say0(run.message);
        }else{showStopTag(ep[0],ep[1],`送達 ${run.stationNo}！`,false);driveHome("start",500);room.say0(run.message);updateLit(after)}
      }else if(board===5){
        mapNote(0);showStopTag(ep[0],ep[1],`送達 ${run.stationNo} 號！`,false);
        if(after.step<2)driveHome("start",500);
        room.say0(run.message);updateLit(after);
      }else if(board===8){
        mapNote(2);mapNote(3);
        const lv=after.bridge||0;
        if(layout.bridge){
          const blk=img("m-stone-block",ep[0],ep[1],...MAP_SIZE["stone-block"],8.9);
          s.tweens.add({targets:blk,x:layout.bridge.x,y:layout.bridge.y-28,duration:520,ease:"Quad.In",onComplete:()=>{
            blk.destroy();setBridgeLook(lv);zoneSfx("bridge-piece");s.fxShake(240,.0035);s.fxDust(layout.bridge.x,layout.bridge.y-12,1.2,.7);
          }});
        }
        driveHome("start",500);
        room.say0(lv>=3?"最後一車石料送到了！斷橋全部補好，左邊的守衛門開了，過橋吧！":`石料送達真站！斷橋補好第 ${lv}/3 段，請看名冊送下一趟。`);
        updateLit(after);
      }
      return;
    }
    if(run.outcome==="fake"){
      mapNote(3);
      if(endId&&signObjs[endId]&&s.textures.exists("m-sign-fake")){
        signObjs[endId].bg.setTexture("m-sign-fake").setDisplaySize(layout.signW,layout.signH);
      }
      showStopTag(ep[0],ep[1],"冒牌站！",true);
      s.fxSmoke(ep[0],ep[1],1.2);
      const mobX=Math.max(layout.bridge.wallX+120,Math.min(layout.width-200,s.hero.x-210));
      s.spawnMobs([[mobX,(after.fakeHits||0)%2?"grimoire":"skeleton"]]);
      fakeMobSpawned=true;
      room.say0(`冒牌站「${run.station?.label||""}」！缺角徽章、鉛灰軌與招牌對不上，跳出小怪了！打完再扳發車桿，把車叫回來。`);
      return;
    }
    showStopTag(ep[0],ep[1],run.stationNo?`停在 ${run.stationNo}`:"已停下",true);
    s.fxSmoke(ep[0],ep[1],.9);
    if(board===2||board===3){
      const where=run.stationNo?`停在 ${run.stationNo} 號`:"停在別的站";
      room.say0(`${where}，不是目標站！點「名冊」核對號碼，再扳發車桿把車叫回來重調。`);
    }else{
      room.say0(run.message||"走錯站了，再扳一次發車桿，把車叫回來。");
    }
  }

  /* 第 7 房解完後可重複雙向搭車，不改已解盤面狀態 */
  if(board===7){
    room.mapFerry=fromShore=>{
      if(runningCart||!room.opened("map-7"))return;
      stopHome(true);
      const toWest=fromShore==="right",sx=toWest?1435:290,ex=toWest?290:1435,sy=244;
      runningCart=true;room.phase="scene";room.halt();
      cart.setPosition(sx,sy).setAngle(0);
      if(s.heroVisual)s.heroVisual.setVisible(false);
      s.hero.setVisible(false);
      const hv=s.heroVisual,useKey=s.cfg?.sheet&&s.textures.exists(s.cfg.sheet)?s.cfg.sheet:hv?.texture?.key;
      if(useKey&&s.textures.exists(useKey)){
        const fr=s.textures.getFrame(useKey,0)||hv?.frame,fw=fr?.width||1,fh=fr?.height||1;
        riderPic=s.add.image(sx,sy+2,useKey,fr?.name??0).setOrigin(.5,.46).setDepth(7.4);
        riderPic.setScale(136/fh);riderPic.setCrop(0,0,fw,Math.round(fh*.46));riderPic.setFlipX(toWest);
      }
      cartFront?.setPosition(sx,sy+10).setVisible(true);
      zoneSfxHold("cart-roll");s.fxDust(sx,sy+14,.6,.5);
      s.tweens.addCounter({from:sx,to:ex,duration:1050,ease:"Sine.InOut",onUpdate:tw=>{
        const cx=tw.getValue();
        cart.setPosition(cx,sy).setAngle(0);
        if(riderPic)riderPic.setPosition(cx,sy+2);
        if(cartFront)cartFront.setPosition(cx,sy+10);
      },onComplete:()=>{
        if(riderPic){riderPic.destroy();riderPic=null}
        cartFront?.setVisible(false);
        s.hero.setVisible(true);if(s.heroVisual)s.heroVisual.setVisible(true);
        s.hero.x=ex;s.hero.y=GROUND_Y-2;s.hero.body.setVelocity(0,0);
        s.cameras.main.startFollow(s.hero,false,.08,.08);
        runningCart=false;room.phase="explore";
        zoneSfxStop("cart-roll");zoneSfx("cart-stop");s.fxDust(ex,sy+12,.75,.5);
        room.say0(toWest?"抵達西岸了。往左通往補橋總站。":"抵達東岸了。往右回礦坑。");
      }});
    };
  }

  /* 掛上名冊按鈕（第 7 房不需名冊；同場景切房 dispose 時清掉） */
  let sawEntryFoe=false,remindedRoster=false;
  if(board!==7)MapRosterUI.attach(room,board,state);
  document.body.classList.add("in-map-board"); /* 矮手機：提示框長的時候不壓最上排站名（style.css） */
  if(typeof room.dispose==="function"){const prevDispose=room.dispose.bind(room);room.dispose=opts=>{MapRosterUI.detach(room);return prevDispose(opts)}}

  return {
    /* 車子還在回來就按了發車：先記著，一到站就出發，不用重按 */
    defer(a,st){
      if(!homing||!a.startsWith("launch"))return false;
      const host=room.puzzle.host;
      /* 車到站時叫車那一下可能還沒收尾：等它收完再出發，不可以默默丟掉 */
      const mine=booked={x:s.hero.x};
      const go=()=>{if(room._disposed||booked!==mine)return;if(host.running||room.busy){s.time.delayedCall(80,go);return}booked=null;if(room.phase!=="scene"&&host.can(a))host.act(a)};
      homing.then=go;
      room.say0("車一到站就出發。");return true;
    },
    /* 鎖台拉過了就不用再拉 */
    missing:(a,st)=>a==="pull:latchE"&&st.eastUnlocked?true:null,
    thingFor:leverFor,leverAct,
    control(action,thing){
      const x=thing.x;
      const atLatch=st=>board===7&&st.player==="eastLatch";
      const why=fn=>st=>PuzzleRails.solved(st)?"這一間已經送達了。":atLatch(st)&&!action.startsWith("pull:")?"車停在回程鎖台，回鎖台扳桿子坐車回來。":fn(st);
      if(action.startsWith("launch"))return {glowAt:[x,B-60],why:why(st=>board===5&&!st.seenNewNo?"貨運線還沒亮燈，先把轉盤對準綠色觀光短程。":board===4&&action==="launch2"?"車還沒開過來，先扳「出發」。":"人和車都不在這一頭。")};
      if(action.startsWith("pull:"))return {glowAt:[x,B-60],why:why(st=>onStartShore(st)?"回程鎖已經開了，你也已經在西岸。":"目前不在鎖台旁。")};
      if(action.startsWith("flip:"))return {glowAt:[x,B-64],why:why(st=>board===4&&st.cart==="start"?"車還沒開過來，先扳「出發」。":board===4&&st.cart==="hub"?"車不在這座城，撥車停的那座城的道岔。":"先扳發車桿把車叫回來，再撥道岔。")};
      return {glowAt:[x,B-50],why:why(()=>"先扳發車桿把車叫回來，再轉轉盤。")};
    },
    change(action,before,after){
      MapRosterUI.updateState(after);
      if(action.startsWith("flip:")){
        const id=action.slice(5),h=handles[action],n=graph.nodes[id],mk=swMarkers[id];
        zoneSfx("switch-throw");
        const targetAng=edgeDirAngle(id,activeEdgeOf(n,after));
        if(h?.im){s.tweens.killTweensOf(h.im);s.tweens.add({targets:h.im,angle:Phaser.Math.Clamp(targetAng*.4,-12,12),duration:180,ease:"Back.Out"})}
        for(const o of [mk?.arr,h?.chevron])if(o){s.tweens.killTweensOf(o);s.tweens.add({targets:o,angle:targetAng,duration:180,ease:"Back.Out"})}
        updateLit(after);
      }else if(action.startsWith("turn:")){
        const id=action.slice(5),n=graph.nodes[id],tt=ttArrows[id],h=handles[action];
        zoneSfx("turn-table");
        const targetAng=edgeDirAngle(id,activeEdgeOf(n,after));
        if(tt?.arr){s.tweens.killTweensOf(tt.arr);s.tweens.add({targets:tt.arr,angle:targetAng,duration:260,ease:"Back.Out"})}
        if(h?.chevron){s.tweens.killTweensOf(h.chevron);s.tweens.add({targets:h.chevron,angle:targetAng,duration:260,ease:"Back.Out"})}
        if(h?.wheel)s.tweens.add({targets:h.wheel,angle:h.wheel.angle+90,duration:260,ease:"Quad.Out"});
        updateLit(after);
      }else if(action==="pull:latchE"){
        zoneSfx("switch-throw");s.fxSpark(680,B-60,1.2,0x80f0a6);
        room.say0("回程鎖打開了！回西岸月台就能開車返回東岸。");
        updateLit(after);
      }else if(action==="returnDockE"){
        /* 人在鎖台，坐同一台車回去 */
        throwLever(handles["pull:latchE"]);zoneSfx("switch-throw");updateLit(after);mountRider(cart.x,cart.y,true);
        room.cutscene(driveHome("east")+60,()=>{stopHome(true);finishRide(after);room.say0("回到西岸月台了。")});
      }else if(action==="recall"){
        const h=handles[leverFor("recall",before)];
        clearStopTag();throwLever(h);zoneSfx("recall-bell");s.fxRing(h.x,B-60,0xffe27a,1);
        driveHome(board===7?(onStartShore(after)?"west":"east"):after.cart==="hub"?mapHubOf(after):"start");
        updateLit(after);
        room.say0("礦車沿著軌道退回來了。");
      }
    },
    play,done,
    dispose(){stopHome(false);document.body.classList.remove("in-map-board")},
    solved(){
      if(board===8)setBridgeLook(3);
      clearStopTag();
    },
    demo(action,st){
      const h=handles[leverFor(action,st)];if(!h)return;
      const g=s.add.graphics().setDepth(8.9);
      g.lineStyle(4,0xffe694,.95).strokeCircle(h.x,B-56,36);
      s.tweens.add({targets:g,alpha:0,scale:1.25,duration:520,repeat:2,onComplete:()=>g.destroy()});
    },
    /* 車子正在自己滑回來（發車桿用攻擊扳的時候要等它停好） */
    moving:()=>!!homing,
    update(time,dt,host){
      /* 記著的發車：人一走開就取消，免得車到站自己開走。回程很短（約 0.6 秒），所以從按下的地方算，走幾步就算 */
      if(booked&&Math.abs(s.hero.x-booked.x)>LEVER_LEAVE){booked=null;room.say0("你走開了，車到站先不出發。")}
      if(runningCart&&layout.width>1170){
        const cam=s.cameras.main,max=Math.max(0,s.worldW+s.padR-1170);
        cam.stopFollow();
        cam.scrollX+=(Phaser.Math.Clamp(cart.x-585,0,max)-cam.scrollX)*Math.min(1,dt/110);
      }
      /* 第 7 房防變身／二段跳越谷：解完前依盤面所在岸夾位，解完後依主角實際所在岸夾位 */
      if(board===7&&!runningCart&&layout.chasm){
        const rightShore=room.opened("map-7")?s.hero.x>(layout.chasm.from+layout.chasm.to)/2:onStartShore(host.state);
        if(rightShore&&s.hero.x<layout.chasm.to+18){s.hero.x=layout.chasm.to+18;s.hero.body.setVelocityX(Math.max(0,s.hero.body.velocity.x))}
        else if(!rightShore&&s.hero.x>layout.chasm.from-18){s.hero.x=layout.chasm.from-18;s.hero.body.setVelocityX(Math.min(0,s.hero.body.velocity.x))}
        if(s.hero.y>GROUND_Y+45){s.hero.x=rightShore?layout.chasm.to+42:layout.chasm.from-42;s.hero.y=GROUND_Y-10;s.hero.body.setVelocity(0,0)}
      }
      /* 第 8 房防變身／二段跳越斷橋＋掉落回崖邊（讓位給 ZoneRoom.walls，不將主角夾在牆內） */
      if(board===8&&layout.bridge){
        if(!room.opened("map-8")&&s.hero.x<layout.bridge.from-4){s.hero.x=layout.bridge.wallX+44;s.hero.body.updateCenter?.();s.hero.body.setVelocityX(Math.max(0,s.hero.body.velocity.x))}
        if(s.hero.y>GROUND_Y+45){s.hero.x=layout.bridge.to+56;s.hero.y=GROUND_Y-10;s.hero.body.setVelocity(0,0)}
      }
      if(fakeMobSpawned&&!FOES.off){
        const alive=s.mobs.getChildren().filter(m=>m.active&&!m.getData("dead")).length;
        if(alive===0){fakeMobSpawned=false;room.say0("小怪退散了！扳發車桿把車叫回來。")}
      }
      if(board===2&&!remindedRoster&&!room.opened("map-2")&&!MapRosterUI.hasOpened()&&!FOES.off){
        const live=s.mobs.getChildren().filter(m=>m.active&&!m.getData("dead")).length;
        const pend=room.pendingEntryMobs?.length||0;
        if(live>0)sawEntryFoe=true;
        else if(sawEntryFoe&&pend===0&&!room.idlePaused){
          remindedRoster=true;
          room.say0("打退怪物了！站牌只寫號碼，點發亮的「名冊」查白塔城是幾號，再撥道岔發車。");
        }
      }
      if(room.idlePaused)room.idle=0;
      const st=host.state;showLevers(st);
      if(board===8&&bridgeText&&!room.opened("map-8")&&st.bridge!==undefined&&bridgeText.text!==(st.bridge>=3?"橋已補好 3/3":`斷橋 ${st.bridge}/3`))setBridgeLook(st.bridge);
    }
  };
}
