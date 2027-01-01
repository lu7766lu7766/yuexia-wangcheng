/* 回信室的盤面畫面（replyGateView）：符文門、升降石、橋、橫樑燈、追逐。規則在 js/puzzles/puzzle-gates.js。 */
"use strict";
function replyGateView(room,initState,cfg){
  const s=room.s,board=cfg.board,def=PuzzleGates.ROOMS[board],calm=()=>s.fxReduced;
  const B=GROUND_Y+4;
  const img=(key,x,y,w,h,depth)=>{
    const ok=s.textures.exists(key);
    const im=s.add.image(x,y,ok?key:zoneStandIn(s,w||32,h||32)).setDepth(depth);
    if(w&&h)im.setDisplaySize(w,h);
    return im;
  };
  let curState=initState;

  /* ---- 平台與實心石牆（含真實站立面與側面擋牆） ---- */
  const wallBodies=[];
  /* 瞬移、爆衝要知道哪裡有牆：石牆，加上這一刻擋著路的石頭（條件跟下面 update 擋人的一樣） */
  (room.solids||=[]).push(()=>[...wallBodies.map(w=>({...w,top:w.top+16})),
    ...(room.opened("reply-"+board)||PuzzleGates.solved(curState)?[]:Object.values(stoneObjs).filter(o=>o.blocks&&o.curBottom-o.curTop>46)
      .map(o=>({x1:o.x-o.w/2,x2:o.x+o.w/2,top:o.curTop+18,bottom:o.curBottom-6})))]);
  for(const p of def.platforms){
    if(p.kind==="wall"){
      const h=GROUND_Y-p.y,w=p.x2-p.x1,cx=(p.x1+p.x2)/2;
      /* 石牆本體：沿用 stone-moon-mid 砌石貼圖（偏暗區隔可升月石）＋立體可踩石板頂蓋 */
      if(s.textures.exists("r-stone-moon-mid")){
        s.add.tileSprite(cx,p.y+18,w,h-18,"r-stone-moon-mid").setOrigin(.5,0).setTileScale(w/220).setTint(0x606c8e).setDepth(3.6);
      }else{
        s.add.rectangle(cx,p.y+h/2,w,h,0x283049).setDepth(3.6);
      }
      if(!s.roomLedge({ledge:"stone"},{x1:p.x1-4,x2:p.x2+4,top:p.y}))stoneSlab(s,p.x1-4,p.y,w+8,20);
      const wg=s.add.graphics().setDepth(3.65);
      wg.lineStyle(2,0x22293f,.9).lineBetween(p.x1,p.y+20,p.x1,GROUND_Y+4).lineBetween(p.x2,p.y+20,p.x2,GROUND_Y+4);
      const z=s.add.zone(cx,p.y+10,w+4,20);s.physics.add.existing(z,true);
      (s.platformColliders||(s.platformColliders=[])).push(
        s.physics.add.collider(s.hero,z,null,()=>s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=p.y+16)
      );
      wallBodies.push({x1:p.x1,x2:p.x2,top:p.y,bottom:GROUND_Y});
    }else if(p.kind==="ledge"){
      if(!s.roomLedge({ledge:"stone"},{x1:p.x1,x2:p.x2,top:p.y}))stoneSlab(s,p.x1,p.y,p.x2-p.x1,20);
      const z=s.add.zone((p.x1+p.x2)/2,p.y+10,p.x2-p.x1,20);s.physics.add.existing(z,true);
      (s.platformColliders||(s.platformColliders=[])).push(
        s.physics.add.collider(s.hero,z,null,()=>s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=p.y+16)
      );
    }
  }
  /* 房 8 地面真實缺口（層次斷崖＋落谷安全拉回） */
  for(const g of (room.data?.gaps||[]))replyChasm(s,g.from,g.to);

  /* ---- 橫樑燈列（使用手繪 beam.webp＋beam-lamp-off／on.webp，亮燈改用清楚大圖徽，不用難讀小字） ---- */
  function drawBeamEmblem(g,kind,hex){
    g.clear();
    if(kind==="crescent"){
      /* 飽滿新月（左彎鉤） */
      const pts=[];
      for(let a=55;a<=305;a+=18)pts.push({x:Math.cos(a*Math.PI/180)*9.5+1.5,y:Math.sin(a*Math.PI/180)*9.5});
      for(let a=295;a>=65;a-=18)pts.push({x:Math.cos(a*Math.PI/180)*7.5+5.5,y:Math.sin(a*Math.PI/180)*8.0});
      g.fillStyle(0x101326,.85).fillCircle(0,0,12);
      g.fillStyle(hex,1).fillPoints(pts,true);
    }else if(kind==="full"){
      /* 明亮滿月圓盤 */
      g.fillStyle(0x101326,.85).fillCircle(0,0,12);
      g.fillStyle(hex,1).fillCircle(0,0,8.5);
      g.lineStyle(2,0xfff7cf,.95).strokeCircle(0,0,9);
    }else if(kind==="moon"){
      /* 上弦月 */
      const pts=[];
      for(let a=70;a<=290;a+=20)pts.push({x:Math.cos(a*Math.PI/180)*9+1,y:Math.sin(a*Math.PI/180)*9});
      for(let a=275;a>=85;a-=20)pts.push({x:Math.cos(a*Math.PI/180)*6.8+4.2,y:Math.sin(a*Math.PI/180)*7.5});
      g.fillStyle(0x101326,.85).fillCircle(0,0,12);
      g.fillStyle(hex,1).fillPoints(pts,true);
    }else if(kind==="star"){
      /* 銳利八芒星 */
      g.fillStyle(0x101326,.85).fillCircle(0,0,12);
      const pts=[];
      for(let i=0;i<8;i++){const a=-Math.PI/2+i*Math.PI/4,r=i%2?4.2:10;pts.push({x:Math.cos(a)*r,y:Math.sin(a)*r})}
      g.fillStyle(hex,1).fillPoints(pts,true);
    }
  }
  const beamGroups=[];
  function makeBeam(cx,y){
    const n=def.requiredDoors.length,slotW=56,bw=Math.max(146,n*slotW+52),bh=44;
    if(s.textures.exists("r-beam")){
      s.add.image(cx,y,"r-beam").setDisplaySize(bw,bh).setDepth(8.2).setScrollFactor(0);
    }else{
      const bg=s.add.graphics({x:cx,y}).setDepth(8.2).setScrollFactor(0);
      bg.fillStyle(0x14192e,.92).fillRoundedRect(-bw/2,-bh/2,bw,bh,9);
      bg.lineStyle(2,0xc8a454,.92).strokeRoundedRect(-bw/2,-bh/2,bw,bh,9);
    }
    const lamps=[];
    for(let i=0;i<n;i++){
      const lx=cx-(n-1)*slotW/2+i*slotW;
      const im=s.textures.exists("r-beam-lamp-off")
        ?s.add.image(lx,y,"r-beam-lamp-off").setDisplaySize(38,48).setDepth(8.3).setScrollFactor(0)
        :null;
      const ring=im?null:s.add.graphics({x:lx,y}).setDepth(8.3).setScrollFactor(0);
      const ico=s.add.graphics({x:lx,y}).setDepth(8.45).setScrollFactor(0);
      const txt=s.add.text(lx,y+1,String(i+1),{fontFamily:FLOAT_FONT,fontSize:"13px",fontStyle:"bold",color:"#d4dceb",stroke:"#0a0d1c",strokeThickness:3}).setOrigin(.5).setDepth(8.4).setScrollFactor(0);
      lamps.push({im,ring,ico,txt});
    }
    beamGroups.push({lamps});
  }
  makeBeam(585,96);
  function syncBeams(st){
    for(const grp of beamGroups){
      for(let i=0;i<grp.lamps.length;i++){
        const l=grp.lamps[i],doorId=st.openStack[i],meta=doorId?def.doors[doorId]:null;
        const hex=meta?(REPLY_DOOR_HEX[doorId]||0xffd98a):0xffffff;
        if(l.im){
          l.im.setTexture(meta&&s.textures.exists("r-beam-lamp-on")?"r-beam-lamp-on":"r-beam-lamp-off").setTint(hex);
        }else if(l.ring){
          l.ring.clear();
          l.ring.fillStyle(meta?hex:0x28324d,meta?.95:1).fillCircle(0,0,15);
        }
        if(meta){
          l.txt.setVisible(false);
          drawBeamEmblem(l.ico,meta.kind,hex);
        }else{
          l.ico.clear();
          l.txt.setVisible(true).setText(String(i+1)).setColor("#b6c4dc");
        }
      }
    }
  }

  /* ---- 門框與開關把手視覺 ---- */
  const frameObjs={},leverObjs={};
  const doorHandles=def.handles.filter(h=>h.kind==="open"||h.kind==="close");
  for(const h of doorHandles){
    const door=def.doors[h.target],hex=REPLY_DOOR_HEX[h.target]||0x93c5fd;
    const isClose=h.kind==="close",baseY=h.floor===0?GROUND_Y+4:def.zones[h.zone].y+4;
    const fh=h.floor>0?132:184,fw=h.floor>0?96:116;
    const frameKey=door.kind==="star"?"r-frame-star":door.kind==="new"||door.kind==="crescent"?"r-frame-new":door.kind==="full"?"r-frame-full":"r-frame-moon";
    const glow=s.textures.exists("r-gate-glow")
      ?s.add.image(h.x,baseY-fh*.02,"r-gate-glow").setOrigin(.5,1).setDisplaySize(fw*.76,fh*.88).setTint(hex).setAlpha(.85).setDepth(2.9).setVisible(false)
      :s.add.ellipse(h.x,baseY-fh/2,fw*.8,fh*.88,hex,.24).setBlendMode(Phaser.BlendModes.ADD).setDepth(2.9).setVisible(false);
    const frame=frameKey==="r-frame-star"
      ?drawStarFrame(s,h.x,baseY,fw,fh,3.1)
      :img(frameKey,h.x,baseY,fw,fh,3.1).setOrigin(.5,1);
    /* 門上方只留一塊乾淨門牌：「開 月門」／「關 月門」；若上方 200px 內有二樓平台（如房 7 關月門）略偏右下方；若左側緊鄰房間門（如房 7 開星門）略右移避開門牌 */
    const underLedge=h.floor===0&&def.platforms.some(p=>p.kind==="ledge"&&h.x>=p.x1-30&&h.x<=p.x2+30);
    const nearLeftDoor=h.floor===0&&!underLedge&&(room.data?.things||[]).some(t=>t.type==="door"&&h.x>t.x&&h.x-t.x<75);
    const badgeX=underLedge?h.x+32:nearLeftDoor?h.x+30:h.x;
    const badgeY=underLedge?baseY-152:nearLeftDoor?baseY-fh+6:baseY-fh-6;
    const badge=s.add.text(badgeX,badgeY,`${isClose?"關":"開"} ${door.label}`,{
      fontFamily:FLOAT_FONT,fontSize:"13px",fontStyle:"bold",color:isClose?"#ffb4bc":"#e8f0ff",
      stroke:"#080b18",strokeThickness:4,backgroundColor:"rgba(10,13,28,.86)",padding:{x:7,y:2}
    }).setOrigin(.5,1).setDepth(4.5);
    const ring=s.add.graphics({x:h.x,y:baseY-46}).setDepth(6.9).setVisible(false);
    ring.lineStyle(4,0xffe066,.95).strokeCircle(0,0,46);
    room.plates.push({t:badge,x:h.x,y0:badgeY}); /* 跟其他名牌一樣：頭上出現符號時往上讓開、不壓小地圖 */
    frameObjs[h.action]={glow,frame,badge,ring,doorId:h.target,isClose,baseX:h.x,baseY};
  }
  function syncFrames(st){
    for(const o of Object.values(frameObjs)){
      const open=st.openStack.includes(o.doorId);
      o.glow.setVisible(open);
      if(o.frame?.setAlpha)o.frame.setAlpha(open?1:.62);
      const hi=st.highlightDoor===o.doorId&&o.isClose;
      o.ring.setVisible(hi);
      if(hi&&!calm()&&!o.ring._pulsing){
        o.ring._pulsing=true;
        s.tweens.add({targets:o.ring,alpha:{from:1,to:.25},duration:380,yoyo:true,repeat:-1});
      }else if(!hi&&o.ring._pulsing){
        o.ring._pulsing=false;s.tweens.killTweensOf(o.ring);o.ring.setAlpha(1);
      }
    }
  }

  /* ---- 月紋石／星紋石（1 秒內升降、碰頂暫停、抬起主角、側邊退路） ---- */
  const stoneObjs={};
  const initStones=PuzzleGates.stoneStates(initState);
  for(const [sid,st] of Object.entries(initStones)){
    const door=def.doors[st.door],hex=REPLY_DOOR_HEX[st.door]||0x93c5fd;
    const isStar=door.kind==="star";
    const capKey=isStar?"r-stone-star":door.kind==="new"||door.kind==="crescent"?"r-stone-new":door.kind==="full"?"r-stone-full":"r-stone-moon-top";
    /* 暗色細虛線預告框（無填色，避免像色塊，清楚示意石頭將長到的高度） */
    const maxTop=Math.min(st.topY,door.stones.find(x=>x.id===sid).openY,door.stones.find(x=>x.id===sid).closedY);
    const maxBot=Math.max(st.bottomY,door.stones.find(x=>x.id===sid).openBottom,door.stones.find(x=>x.id===sid).closedBottom);
    const groove=s.add.graphics().setDepth(2.6);
    groove.lineStyle(1.2,hex,.22);
    for(let yy=maxTop;yy<maxBot;yy+=14){
      const ye=Math.min(maxBot,yy+6);
      groove.lineBetween(st.x-st.w/2+2,yy,st.x-st.w/2+2,ye);
      groove.lineBetween(st.x+st.w/2-2,yy,st.x+st.w/2-2,ye);
    }
    for(let xx=st.x-st.w/2+2;xx<st.x+st.w/2-2;xx+=12){
      groove.lineBetween(xx,maxTop,Math.min(st.x+st.w/2-2,xx+6),maxTop);
    }
    /* 地緣極淡石縫刻痕（去掉藍黃亮色短橫條，避免看起來像破圖） */
    const rim=s.add.graphics().setDepth(3.3);
    rim.fillStyle(0x1b2236,.75).fillRect(st.x-st.w/2,maxBot-4,st.w,5);

    const mid=isStar?null:s.add.tileSprite(st.x,st.bottomY,st.w,1,"r-stone-moon-mid").setOrigin(.5,0).setDepth(3.8).setVisible(false);
    const cap=img(capKey,st.x,st.topY,st.w,44,4.0).setOrigin(.5,0).setVisible(false);

    /* 實時物理站台（每格隨 curTop 更新） */
    const z=s.add.zone(st.x,st.topY+10,st.w,20);s.physics.add.existing(z,true);
    const obj={
      id:sid,door:st.door,x:st.x,w:st.w,role:st.role,isStar,
      curTop:st.topY,curBottom:st.bottomY,targetTop:st.topY,targetBottom:st.bottomY,
      blocks:st.blocks,speed:0,pausedByHead:false,bumpCd:0,
      cap,mid,zone:z,groove,rim
    };
    (s.platformColliders||(s.platformColliders=[])).push(
      s.physics.add.collider(s.hero,z,null,()=>obj.curBottom-obj.curTop>10&&s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=obj.curTop+18)
    );
    stoneObjs[sid]=obj;
  }
  function paintStone(o){
    const h=Math.max(0,o.curBottom-o.curTop);
    const capSrcH=o.isStar?Math.min(Math.max(h,0),54):42;
    if(h<=6){
      o.cap.setVisible(false);if(o.mid)o.mid.setVisible(false);
      o.zone.setPosition(o.x,GROUND_Y+40);o.zone.body.updateFromGameObject();
      return;
    }
    const ch=Math.min(h,capSrcH);
    o.cap.setVisible(true).setPosition(o.x,o.curTop).setDisplaySize(o.w,ch);
    if(o.mid){
      const mh=Math.max(0,h-ch);
      if(mh>2){
        o.mid.setVisible(true).setPosition(o.x,o.curTop+ch).setSize(o.w,mh).setTileScale(o.w/180);
      }else o.mid.setVisible(false);
    }
    o.zone.setPosition(o.x,o.curTop+10);o.zone.body.updateFromGameObject();
  }
  for(const o of Object.values(stoneObjs))paintStone(o);
  function stoneTargetFor(sid,st){
    const map=PuzzleGates.stoneStates(st),t=map[sid];if(!t)return null;
    const free=replyFree(room,board)||PuzzleGates.solved(st);
    const sDef=def.doors[t.door]?.stones.find(x=>x.id===sid);
    /* 房間已解開（或舊存檔已點亮）後，收合原本閉合時擋路的石門，避免打贏守衛回房後被困在右半邊 */
    if(free&&(sDef?.blocksWhenClosed||t.blocks)){
      return {...t,topY:GROUND_Y,bottomY:GROUND_Y,blocks:false};
    }
    return t;
  }
  function setStoneTargets(st,instant=false){
    for(const sid of Object.keys(stoneObjs)){
      const o=stoneObjs[sid],t=stoneTargetFor(sid,st);if(!t)continue;
      const dist=Math.max(Math.abs(t.topY-o.curTop),Math.abs(t.bottomY-o.curBottom));
      o.targetTop=t.topY;o.targetBottom=t.bottomY;o.blocks=t.blocks;
      /* 800ms 內到達定高（設計稿 ≤1 秒） */
      o.speed=Math.max(120,dist/0.75);
      o.pausedByHead=false;
      if(instant){o.curTop=t.topY;o.curBottom=t.bottomY;paintStone(o)}
    }
  }

  /* ---- 吊橋／永久石橋（bridge.webp＋未放下時的虛線預告） ---- */
  const bridgeObjs={};
  for(const [bid,br] of Object.entries(def.bridges||{})){
    const bw=br.x2-br.x1,bcx=(br.x1+br.x2)/2;
    const ghost=s.add.graphics().setDepth(2.9);
    ghost.lineStyle(2,0xf59e0b,.4);
    for(let xx=br.x1;xx<br.x2;xx+=14)ghost.lineBetween(xx,br.y+4,Math.min(br.x2,xx+7),br.y+4);
    const im=s.textures.exists("r-bridge")
      ?s.add.image(bcx,br.y-2,"r-bridge").setOrigin(.5,0).setDisplaySize(bw,26).setDepth(4.0)
      :s.add.rectangle(bcx,br.y+8,bw,14,0xb45309).setDepth(4.0);
    const z=s.add.zone(bcx,br.y+10,bw+4,20);s.physics.add.existing(z,true);
    const bo={id:bid,br,im,ghost,zone:z,down:!!initState.bridges[bid]};
    im.setVisible(bo.down);ghost.setVisible(!bo.down);
    (s.platformColliders||(s.platformColliders=[])).push(
      s.physics.add.collider(s.hero,z,null,()=>bo.down&&s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=br.y+16)
    );
    bridgeObjs[bid]=bo;
  }
  function syncBridges(st){
    const free=replyFree(room,board);
    for(const [bid,bo] of Object.entries(bridgeObjs)){
      const on=free||!!st.bridges[bid];
      bo.down=on;bo.im.setVisible(on);bo.ghost.setVisible(!on);
    }
  }

  /* ---- 出口鐵閘（銳利垂直鐵矛欄＋鑄鐵橫樑與鉚釘，不壓扁原圖成木梯；關閉時真實擋住去路） ---- */
  function drawIronPortcullis(x,bottomY,h){
    const gw=56,hw=gw/2,g=s.add.graphics({x,y:bottomY}).setDepth(5.8);
    /* 半透明暗底陰影襯出欄杆立體感 */
    g.fillStyle(0x070a14,.28).fillRect(-hw+4,-h+4,gw-8,h-4);
    /* 外框側柱 */
    g.fillStyle(0x1f2736,1).fillRect(-hw,-h,6,h-4).fillRect(hw-6,-h,6,h-4);
    g.fillStyle(0x52627c,.9).fillRect(-hw+1,-h,2,h-4).fillRect(hw-5,-h,2,h-4);
    /* 5 根垂直尖矛鐵欄 */
    for(const bx of [-18,-9,0,9,18]){
      g.fillStyle(0x283244,1).fillRect(bx-2.5,-h+6,5,h-22);
      g.fillStyle(0x9fb2cc,.85).fillRect(bx-1.5,-h+6,1.5,h-22);
      g.fillStyle(0x111622,1).fillRect(bx+1,-h+6,1.5,h-22);
      /* 尖頭矛尖 */
      g.fillStyle(0x4a5b75,1).fillTriangle(bx-4,-16,bx+4,-16,bx,0);
      g.fillStyle(0xb7c9e0,.8).fillTriangle(bx-2.5,-16,bx,-16,bx,-2);
    }
    /* 上下兩道鑄鐵橫樑＋鉚釘 */
    for(const ry of [-h+14,-Math.round(h*.48)]){
      g.fillStyle(0x1a2130,1).fillRect(-hw-2,ry-7,gw+4,14);
      g.fillStyle(0x6e829e,.85).fillRect(-hw-1,ry-6,gw+2,2.5);
      g.fillStyle(0x0b0f18,.95).fillRect(-hw-1,ry+4.5,gw+2,2.5);
      for(const rx of [-22,-9,0,9,22]){
        g.fillStyle(0xb4c6dc,.9).fillCircle(rx,ry,2);
        g.fillStyle(0x141a26,.9).fillCircle(rx+.6,ry+.6,1.1);
      }
    }
    /* 頂端石楣壓樑 */
    g.fillStyle(0x2c3448,1).fillRect(-hw-6,-h-6,gw+12,10);
    g.fillStyle(0x7c8ca8,.6).fillRect(-hw-6,-h-6,gw+12,2);
    return g;
  }
  const gateObjs={},gateUp=g=>board===3?96:GROUND_Y-g.h+34;
  const gateOpen=(gid)=>!!initState.gates[gid]||replyBypass(board);
  for(const [gid,g] of Object.entries(def.gates||{})){
    const im=drawIronPortcullis(g.x,GROUND_Y+4,g.h);
    const go={id:gid,g,im,open:gateOpen(gid)};
    if(go.open)im.setY(gateUp(g));
    room.walls.push({x:g.x,half:18,solid:true,art:{o:im,top:-g.h,bottom:0},shake:()=>Barrier.shake(s,im),on:()=>!go.open});
    gateObjs[gid]=go;
  }
  function syncGates(st,instant=false){
    const free=replyFree(room,board);
    for(const [gid,go] of Object.entries(gateObjs)){
      const on=free||!!st.gates[gid];if(go.open===on&&!instant)continue;
      go.open=on;const ty=on?gateUp(go.g):GROUND_Y+4;
      if(instant||calm())go.im.setY(ty);
      else s.tweens.add({targets:go.im,y:ty,duration:520,ease:"Quad.InOut"});
    }
  }

  /* ---- 頂部踏板（第 7 房月石頂壓觸發橋扣；pedal-up／down.webp） ---- */
  const plateObjs={};
  for(const [pid,pl] of Object.entries(def.plates||{})){
    const im=s.textures.exists("r-pedal-up")
      ?s.add.image(pl.x,pl.y,"r-pedal-up").setDisplaySize(90,20).setDepth(4.2)
      :null;
    const g=im?null:s.add.graphics({x:pl.x,y:pl.y}).setDepth(4.2);
    plateObjs[pid]={pl,im,g};
  }
  function syncPlates(st){
    for(const [pid,po] of Object.entries(plateObjs)){
      const on=PuzzleGates.platePowered(def,st,pid);
      if(po.im){
        po.im.setTexture(on&&s.textures.exists("r-pedal-down")?"r-pedal-down":"r-pedal-up").setTint(on?0xb8ffcf:0xffffff);
      }else if(po.g){
        po.g.clear();
        po.g.fillStyle(on?0x4ade80:0x475569,1).fillRoundedRect(-32,-6,64,12,4);
      }
    }
  }

  /* ---- 移台（房 8 兩段移台，垂直移動並載著主角走） ---- */
  const platObjs={};
  for(const [pid,mp] of Object.entries(def.movingPlatforms||{})){
    const track=s.add.graphics().setDepth(2.7);
    track.lineStyle(3,0x9d7ce8,.35);
    const minY=Math.min(mp.posA.y,mp.posB.y),maxY=Math.max(mp.posA.y,mp.posB.y);
    for(let yy=minY;yy<maxY;yy+=16)track.lineBetween(mp.posA.x,yy,mp.posA.x,Math.min(maxY,yy+8));
    const initPos=initState.plats[pid]==="b"?mp.posB:mp.posA;
    /* 使用手繪 mover.webp 浮台 */
    let bar;
    if(s.textures.exists("r-mover")){
      bar=s.add.image(initPos.x,initPos.y+8,"r-mover").setDisplaySize(mp.w,26).setDepth(4.1);
    }else{
      bar=s.add.graphics({x:initPos.x,y:initPos.y}).setDepth(4.1);
      bar.fillStyle(0x523a78,1).fillRoundedRect(-mp.w/2,-2,mp.w,20,5);
    }
    /* 若對應把手就站在移台同一個 X（如房 7），不重複畫第二塊「升降移台」字牌 */
    const sameSpot=def.handles.some(h=>h.kind==="platform"&&h.target===pid&&Math.abs(h.x-mp.posA.x)<60);
    const lbl=s.add.text(initPos.x,initPos.y-8,mp.label,{
      fontFamily:FLOAT_FONT,fontSize:"11px",fontStyle:"bold",color:"#e9d8ff",stroke:"#080b18",strokeThickness:3
    }).setOrigin(.5,1).setDepth(4.3).setVisible(!sameSpot);
    const z=s.add.zone(initPos.x,initPos.y+10,mp.w+4,20);s.physics.add.existing(z,true);
    const po={id:pid,mp,x:initPos.x,curY:initPos.y,targetY:initPos.y,bar,lbl,zone:z};
    (s.platformColliders||(s.platformColliders=[])).push(
      s.physics.add.collider(s.hero,z,null,()=>s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=po.curY+18)
    );
    platObjs[pid]=po;
  }
  function setPlatTargets(st){
    for(const [pid,po] of Object.entries(platObjs)){
      po.targetY=(st.plats[pid]==="b"?po.mp.posB:po.mp.posA).y;
    }
  }

  /* ---- 房 8 安全點燈柱（safe-lamp.webp） ---- */
  const safeObjs=[];
  if(def.chase){
    for(const sp of def.chase.safePoints){
      const im=s.textures.exists("r-safe-lamp")
        ?s.add.image(sp.x,GROUND_Y+4,"r-safe-lamp").setOrigin(.5,1).setDisplaySize(40,110).setDepth(3.1)
        :null;
      const g=im?null:s.add.graphics({x:sp.x,y:GROUND_Y+4}).setDepth(3.1);
      const glow=s.add.image(sp.x,GROUND_Y-86,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x2dd4bf).setScale(1.1).setAlpha(0).setDepth(3.2);
      safeObjs.push({sp,im,g,glow});
    }
  }
  function syncSafeLamps(st){
    for(const o of safeObjs){
      const on=o.sp.requiresClosed.every(d=>st.closed.includes(d));
      if(o.im)o.im.setTint(on?0xffffff:0x66758f);
      else if(o.g){
        o.g.clear();
        o.g.fillStyle(0x283640,1).fillRect(-4,-48,8,48);
        o.g.fillStyle(on?0x2dd4bf:0x475569,on?.95:.6).fillCircle(0,-50,9);
      }
      o.glow.setAlpha(on?.55:0);
    }
  }

  /* ---- 房 8 墨影追逐 ---- */
  let chaseOn=false,chasePaused=false,chaseElapsed=0,catches=0,shadowX=def.chase?.shadowStartX??20;
  let shadowSprite=null,shadowAura=null,shadowPauseTag=null;
  if(def.chase){
    shadowAura=s.add.ellipse(shadowX,GROUND_Y-76,96,158,0x7e22ce,.34).setBlendMode(Phaser.BlendModes.ADD).setDepth(7.8).setVisible(false);
    shadowSprite=s.textures.exists("r-foe")
      ?s.add.image(shadowX,GROUND_Y+4,"r-foe").setOrigin(.5,1).setDepth(8.0).setVisible(false)
      :s.add.rectangle(shadowX,GROUND_Y-72,56,144,0x4c1d95).setDepth(8.0).setVisible(false);
    if(s.textures.exists("r-foe"))shadowSprite.setScale(158/shadowSprite.height);
    shadowPauseTag=s.add.text(shadowX,GROUND_Y-168,"暫停",{
      fontFamily:FLOAT_FONT,fontSize:"13px",fontStyle:"bold",color:"#fde68a",stroke:"#080614",strokeThickness:4,
      backgroundColor:"rgba(24,14,42,.88)",padding:{x:5,y:1}
    }).setOrigin(.5,1).setDepth(8.6).setVisible(false);
    ReplyChaseUI.show(false,0,()=>{
      chaseOn=!chaseOn;
      if(chaseOn){
        chaseElapsed=0;catches=0;shadowX=def.chase.shadowStartX;
        room.say0("墨影開始追來了！隨時可按左上角關閉追逐；關門時它會暫停。");
      }else{
        shadowSprite.setVisible(false);shadowAura.setVisible(false);shadowPauseTag.setVisible(false);
        room.say0("追逐已關閉，可以安心解開機關。");
      }
      ReplyChaseUI.update(chaseOn,catches);
    });
    const oldDispose=room.dispose?.bind(room);
    room.dispose=opts=>{ReplyChaseUI.hide();return oldDispose?.(opts)};
    s.events.once("shutdown",()=>ReplyChaseUI.hide());
  }
  function highestSafePoint(st){
    const pts=def.chase.safePoints.filter(sp=>sp.requiresClosed.every(d=>st.closed.includes(d)));
    return pts[pts.length-1]||def.chase.safePoints[0];
  }

  /* ---- v92 上層封印（第 7 房）：看得見的光柵；開不開跟把手能不能按是同一份判斷（PuzzleGates.sealedAreas） ---- */
  const SEAL_LIP=14; /* 連台面厚度一起擋：從下面跳不穿 */
  const seals=(def.seals||[]).map(q=>{
    const w=q.x2-q.x1,top=132,g=s.add.graphics().setDepth(6.0).setVisible(false);
    g.fillStyle(0x6d4fc4,.07).fillRect(q.x1,top,w,46);
    g.fillStyle(0x6d4fc4,.18).fillRect(q.x1,top+46,w,q.y-top-46);
    for(let x=q.x1+10;x<q.x2-4;x+=20){
      g.lineStyle(3,0xb9a2ff,.6).lineBetween(x,top+40,x,q.y);
      g.fillStyle(0xe9deff,.9).fillTriangle(x-4,top+40,x+4,top+40,x,top+28);
    }
    for(const y of [top+64,q.y-3])g.lineStyle(4,0xc9b8ff,.9).lineBetween(q.x1,y,q.x2,y);
    g.lineStyle(2,0xc9a227,.9).strokeRect(q.x1+1,q.y-8,w-2,SEAL_LIP+6);
    const tag=q.id==="pad"?null:s.add.text((q.x1+q.x2)/2,q.y-42,"封住了",{fontFamily:FLOAT_FONT,fontSize:"15px",fontStyle:"bold",
      color:"#efe3ff",stroke:"#140c2a",strokeThickness:5}).setOrigin(.5).setDepth(6.05).setVisible(false);
    return {...q,g,tag};
  });
  let sealFor=null,shut=[],sealTold=-1e9;
  function syncSeals(st){
    const free=replyFree(room,board);
    if(sealFor!==st||free){sealFor=st;shut=free?[]:PuzzleGates.sealedAreas(st).map(q=>q.id)}
    for(const o of seals){const on=shut.includes(o.id);o.g.setVisible(on);o.tag?.setVisible(on)}
  }
  /* 物理步裡擋：從左右來的退回那一側；從下面跳上來、或人本來就在裡面的壓回台面下 */
  function holdSeals(){
    const b=s.hero?.body;if(!b||room._disposed||s.dead)return;
    let hit=false;
    for(const o of seals){
      if(!shut.includes(o.id))continue;
      const low=o.y+SEAL_LIP,w=b.width,x=b.position.x,y=b.position.y,px=b.prev.x,py=b.prev.y;
      if(y>=low-.5)continue;
      const crossed=px+w<=o.x1&&x>=o.x2||px>=o.x2&&x+w<=o.x1;
      if(!crossed&&(x+w<=o.x1||x>=o.x2))continue;
      if(py<low-1&&px+w<=o.x1+1){b.position.x=o.x1-w;b.setVelocityX(Math.min(0,b.velocity.x))}
      else if(py<low-1&&px>=o.x2-1){b.position.x=o.x2;b.setVelocityX(Math.max(0,b.velocity.x))}
      else{b.position.y=low;b.setVelocityY(Math.max(0,b.velocity.y))}
      b.updateCenter();hit=true;
    }
    if(hit&&s.time.now-sealTold>1800){sealTold=s.time.now;room.say0("這一層還封著。下面的機關接通了，封印才會散開。")}
  }
  const sealWorld=seals.length?s.physics.world:null;
  if(sealWorld){syncSeals(initState);sealWorld.on("worldstep",holdSeals)}

  /* ---- 出口石門（解開才顯現柔和淡綠光暈，邊緣漸淡不蓋住門牌與門） ---- */
  const exitZ=def.zones[def.exitZone];
  const exitGlow=s.add.image(exitZ.x,GROUND_Y-86,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x6ee7b7).setScale(2.8,4.0).setAlpha(.28).setDepth(2.8).setVisible(PuzzleGates.solved(initState));
  /* 窄房（如房 2 寬 1080）右側補上暗色石牆，避免寬畫面右緣出現空隙 */
  if(def.width<1170){
    const gw=1170-def.width;
    s.add.rectangle(def.width+gw/2,GROUND_Y/2,gw,GROUND_Y+70,0x0c0f1e).setDepth(1.5);
  }

  syncBeams(initState);syncFrames(initState);syncSafeLamps(initState);syncBridges(initState);syncGates(initState,true);syncPlates(initState);setStoneTargets(initState,true);

  /* ---- 唯讀測試與檢核接口 ---- */
  room.replyState={
    get stones(){return Object.fromEntries(Object.entries(stoneObjs).map(([k,o])=>[k,{curTop:Math.round(o.curTop),targetTop:Math.round(o.targetTop),pausedByHead:o.pausedByHead,blocks:o.blocks}]))},
    get plats(){return Object.fromEntries(Object.entries(platObjs).map(([k,o])=>[k,{curY:Math.round(o.curY),targetY:Math.round(o.targetY)}]))},
    get openStack(){return [...curState.openStack]},
    get chaseOn(){return chaseOn},
    get chasePaused(){return chasePaused},
    get catches(){return catches},
    get shadowX(){return Math.round(shadowX)},
    get safePoint(){return def.chase?highestSafePoint(curState).id:null},
    toggleChase(on){
      if(!def.chase)return;
      chaseOn=!!on;
      if(chaseOn){chaseElapsed=0;catches=0;shadowX=def.chase.shadowStartX}
      else{shadowSprite?.setVisible(false);shadowAura?.setVisible(false);shadowPauseTag?.setVisible(false)}
      ReplyChaseUI.update(chaseOn,catches);
    },
    advanceShadow(dx){if(chaseOn)shadowX+=dx},
    /* 測試輔助：設天花板上限驗證碰頂暫停 */
    _ceilOverride:null
  };

  function shakeObject(target){
    if(!target)return;
    const ox=target.x;
    s.tweens.add({targets:target,x:ox+8,duration:55,yoyo:true,repeat:4,onComplete:()=>target.setX(ox)});
  }

  return {
    arrive:()=>{},
    dispose:()=>sealWorld?.off("worldstep",holdSeals),
    chasing:()=>chaseOn,
    control(id,ctlDef){
      const h=def.handles.find(x=>x.action===id);
      const isClose=h?.kind==="close",isPlat=h?.kind==="platform",isBr=h?.kind==="bridge",isGt=h?.kind==="gate",x=ctlDef.x??h?.x??200;
      const base=(ctlDef.base??GROUND_Y)+4;
      const leverKey=isClose?"r-shut-lever":"r-open-lever";
      const tint=isPlat?0xd8b4fe:isBr?0xfcd34d:isGt?0x6ee7b7:null;
      const im=img(leverKey,x,base,62,80,6.3).setOrigin(.5,1);
      if(tint)im.setTint(tint);
      if(isClose){
        /* 關門機關本身的斜紋標示（直接畫在把手上，無額外重複字牌） */
        const sl=s.add.graphics({x,y:base-44}).setDepth(6.45);
        sl.lineStyle(5,0x140b10,.9).lineBetween(-14,16,14,-16);
        sl.lineStyle(2.5,0xff7585,1).lineBetween(-14,16,14,-16);
      }else if(!h||h.kind!=="open"){
        room.plate(x,base-82,h?.label||id);
      }
      leverObjs[id]=im;
      return {
        glowAt:[x,base-52],
        why:st=>{
          if(h?.kind==="open"&&st.openStack.includes(h.target))return "這扇門已經開著了，先去別處找關門處。";
          if(h?.kind==="close"&&!st.openStack.includes(h.target))return "這扇門還沒開，不必關。";
          if(h?.kind==="bridge")return "踏板還沒被月紋石壓住，橋扣解不開。";
          return "現在還夠不到這個把手，先走過去或調整石頭。";
        }
      };
    },
    change(action,before,after){
      curState=after;
      syncBeams(after);syncFrames(after);syncSafeLamps(after);syncBridges(after);syncGates(after);syncPlates(after);
      setStoneTargets(after);setPlatTargets(after);
      if(PuzzleGates.solved(after))exitGlow.setVisible(true);
    },
    play(run,after,action){
      curState=after;
      const anim=run.anim||{};
      if(anim.outcome==="wrong-shake"||anim.outcome==="wrong-highlight"){
        zoneSfx("order-wrong");
        shakeObject(leverObjs[action]);
        shakeObject(frameObjs[action]?.frame);
        s.fxShake(220,.003);
        syncFrames(after);
        room.say0(anim.outcome==="wrong-highlight"
          ?"順序不對！發黃圈的那一扇門還開著，先去關它。"
          :"關錯順序了！要照開門的相反順序關。");
        return Math.min(500,anim.durationMs||400);
      }
      if(anim.kind==="open"){
        zoneSfx("gate-open");zoneSfx("stone-grow");
        if(board===2)replyNote(0);
      }else if(anim.kind==="close"){
        zoneSfx("gate-shut");zoneSfx("stone-shrink");
        if(run.pauseShadow){chasePaused=true;shadowPauseTag?.setVisible(chaseOn)}
        if(board===2)replyNote(3);
      }else if(anim.kind==="platform"||anim.kind==="bridge"||anim.kind==="gate"){
        zoneSfx("gate-valve");
      }
      if(leverObjs[action])s.tweens.add({targets:leverObjs[action],angle:{from:0,to:20},duration:160,yoyo:true});
      syncBeams(after);syncFrames(after);syncSafeLamps(after);syncBridges(after);syncGates(after);syncPlates(after);
      setStoneTargets(after);setPlatTargets(after);
      return Math.min(1200,anim.durationMs||800);
    },
    done(run,after){
      curState=after;
      chasePaused=false;shadowPauseTag?.setVisible(false);
      if(PuzzleGates.solved(after)){
        exitGlow.setVisible(true);
        if(board===8)replyNote(1);
      }
      syncBeams(after);syncFrames(after);syncSafeLamps(after);syncBridges(after);syncGates(after);syncPlates(after);
    },
    solved(){
      exitGlow.setVisible(true);
      syncBeams(curState);syncFrames(curState);syncSafeLamps(curState);syncBridges(curState);syncGates(curState,true);syncPlates(curState);setStoneTargets(curState,true);
    },
    demo(action){
      const h=def.handles.find(x=>x.action===action);if(!h)return;
      const ring=s.add.circle(h.x,GROUND_Y-44,42,0xffe066,.15).setStrokeStyle(3,0xffe066,.95).setDepth(8.8);
      s.tweens.add({targets:ring,scale:{from:.8,to:1.25},alpha:{from:.95,to:0},duration:900,onComplete:()=>ring.destroy()});
    },
    update(time,dt,host){
      const sec=Math.min(.05,(dt||16)/1000);
      const hero=s.hero,hb=hero.body;

      if(seals.length)syncSeals(host.state);

      /* 1. 石頭平滑升降＋抬起主角＋碰頂暫停＋側邊退路 */
      for(const o of Object.values(stoneObjs)){
        if(o.bumpCd>0)o.bumpCd-=sec;
        const diff=o.targetTop-o.curTop;
        if(Math.abs(diff)>.5){
          const step=Math.sign(diff)*Math.min(Math.abs(diff),o.speed*sec);
          const rising=step<0;
          const onTop=hb&&Math.abs(hero.x-o.x)<=o.w/2+12&&Math.abs(hb.bottom-o.curTop)<=18&&hb.velocity.y>=-20;
          if(rising&&onTop){
            const ceil=room.replyState._ceilOverride??REPLY_CEIL_Y;
            if(hb.top+step<=ceil){
              o.pausedByHead=true;
              if(o.bumpCd<=0){o.bumpCd=.6;s.fxDust(hero.x,hb.top,.5,.35)}
            }else{
              o.pausedByHead=false;
              o.curTop+=step;
              hero.y+=step;s.syncHeroBody();
              paintStone(o);
            }
          }else{
            o.pausedByHead=false;
            o.curTop+=step;
            paintStone(o);
          }
        }else{
          o.pausedByHead=false;
          if(o.curTop!==o.targetTop){o.curTop=o.targetTop;paintStone(o)}
        }
        /* bottom 同步移動（星石浮起清出下層） */
        const bdiff=o.targetBottom-o.curBottom;
        if(Math.abs(bdiff)>.5){
          o.curBottom+=Math.sign(bdiff)*Math.min(Math.abs(bdiff),o.speed*sec);
          paintStone(o);
        }
        /* 阻擋型石頭側面擋人（解開或已點亮後不再卡住折返路徑） */
        const freeNow=replyFree(room,board)||PuzzleGates.solved(curState);
        if(hb&&o.blocks&&!freeNow&&o.curBottom-o.curTop>46){
          const insideY=hb.bottom>o.curTop+18&&hb.top<o.curBottom-6;
          const half=o.w/2+hb.halfWidth;
          if(insideY&&Math.abs(hero.x-o.x)<half){
            hero.x=hero.x<o.x?o.x-half:o.x+half;
            hb.setVelocityX(0);s.syncHeroBody();
          }
        }
      }

      /* 2. 靜態石牆側面擋人（高於牆頂才可通過） */
      if(hb){
        for(const wb of wallBodies){
          if(hb.bottom>wb.top+16&&hero.x+hb.halfWidth>wb.x1&&hero.x-hb.halfWidth<wb.x2){
            const mid=(wb.x1+wb.x2)/2;
            hero.x=hero.x<mid?wb.x1-hb.halfWidth:wb.x2+hb.halfWidth;
            hb.setVelocityX(0);s.syncHeroBody();
          }
        }
      }

      /* 3. 房 8 移台平滑移動＋載著主角走 */
      for(const po of Object.values(platObjs)){
        const diff=po.targetY-po.curY;
        if(Math.abs(diff)>.5){
          const step=Math.sign(diff)*Math.min(Math.abs(diff),160*sec);
          const onPlat=hb&&Math.abs(hero.x-po.x)<=po.mp.w/2+10&&Math.abs(hb.bottom-po.curY)<=18&&hb.velocity.y>=-20;
          po.curY+=step;
          po.bar.setY(po.bar.type==="Image"?po.curY+8:po.curY);po.lbl.setY(po.curY-8);
          po.zone.setPosition(po.x,po.curY+10);po.zone.body.updateFromGameObject();
          if(onPlat){hero.y+=step;s.syncHeroBody()}
        }
      }

      /* 4. 房 8 掉落缺口安全拉回（永不卡死） */
      if(room.key==="reply-8"&&hb&&hero.y>GROUND_Y+45&&!room.passage?.riding&&room.openPits().some(p=>hero.x>p.from&&hero.x<p.to)){
        const safe=hero.x<420?195:hero.x<960?865:1185;
        hero.x=safe;hero.y=GROUND_Y-8;hb.setVelocity(0,0);s.syncHeroBody();
      }

      /* 5. 同步邏輯站位（站在某個可達把手的 zone 旁時更新 zone，不改規則） */
      if(!host.running&&hb&&!s.dead){
        const reach=PuzzleGates.reachableZones(host.state);
        for(const h of def.handles){
          const zy=def.zones[h.zone].y;
          if(reach.has(h.zone)&&Math.abs(hero.x-h.x)<=60&&Math.abs(hb.bottom-zy)<=44){
            if(host.state.zone!==h.zone){host.place(h.zone);curState=host.state}
            break;
          }
        }
      }

      /* 6. 房 8 墨影追逐（開著時速度 0.7×240，關門演出暫停，抓到 3 次自動關） */
      if(def.chase&&chaseOn){
        chaseElapsed+=sec;
        shadowSprite.setVisible(true);shadowAura.setVisible(true);
        if(!chasePaused&&chaseElapsed>def.chase.startDelaySec*.25){
          const spd=def.chase.baseHeroSpeed*def.chase.speedMul;
          shadowX=Math.min(hero.x+20,shadowX+spd*sec);
        }
        shadowSprite.setPosition(shadowX,GROUND_Y+4);
        shadowAura.setPosition(shadowX,GROUND_Y-76).setAlpha(chasePaused?.16:.34+Math.sin(time/180)*.08);
        shadowPauseTag.setPosition(shadowX,GROUND_Y-168).setVisible(chasePaused);
        if(!chasePaused&&Math.abs(hero.x-shadowX)<44){
          catches+=1;
          const sp=highestSafePoint(curState);
          hero.x=sp.x;hero.y=sp.y-2;hb?.setVelocity(0,0);s.syncHeroBody();
          shadowX=Math.max(20,sp.x-180);
          s.fxShake(260,.005);s.fxRing(sp.x,sp.y-40,0x99f6e4,1.2);
          if(catches>=def.chase.maxCatchesAutoDisable){
            chaseOn=false;shadowSprite.setVisible(false);shadowAura.setVisible(false);shadowPauseTag.setVisible(false);
            room.say0("被墨影追上 3 次了，追逐已自動關閉！已關好的門都保留著。");
          }else{
            room.say0(`被墨影追上了（${catches}/3）！已回到安全點，關好的門都還在。`);
          }
          ReplyChaseUI.update(chaseOn,catches);
        }
      }
    }
  };
}
