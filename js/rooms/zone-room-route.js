/* ZoneRoom 的通路部分：走到邊緣換房、能力障礙、安全落點、通路的畫面。 */
"use strict";
if(typeof ZoneRoom!=="undefined")Object.assign(ZoneRoom.prototype,{
  go(to,at){
    if(this.busy)return false;
    /* 淡出前先查老師開關；未開放絕不淡出黑畫面 */
    if(to&&to!=="rest"&&typeof Castle!=="undefined"){
      const toZone=Castle.zoneOf(to);
      if(toZone&&!Castle.isOpen(toZone)){this.say0(Castle.gateStatus(toZone).reason);return false}
      /* v92 保底：通往這一房的開口全都要能力動作時，零件自己呼叫 go 也過不去 */
      const all=Castle.openings(this.key).filter(o=>o.to===to),exact=all.filter(o=>o.at===at);
      const no=(exact.length?exact:all).map(o=>Passage.why(this,o)).find(Boolean); /* 同一房有幾個入口：照要走的那一個查，認不出是哪一個就全部都要過得去 */
      if(no){this.say0(no);return false}
    }
    const s=this.s,cam=s.cameras.main;this.busy=true;this.phase="scene";this.halt();
    cam.once("camerafadeoutcomplete",()=>{
      if(s.quest!==this)return;
      if(Zones.enter(to,at,{hp:s.hp,mana:s.mana,walked:true})===false){
        this.busy=false;this.phase=this.puzzleOpen?"puzzle":"explore";cam.fadeIn(120,5,6,20);
      }
    });
    cam.fadeOut(180,5,6,20);
    return true;
  },
  /* v84 多形態開口檢查（左右邊緣、上下樓梯／豎井／升降台、ability 能力閘、單向捷徑、老師霧牆、伏擊鎖） */
  checkEdge(time,dt,axis){
    this.routeStep(); /* v92 場景在狼衝收尾的同一格先問出口：動作先記下來 */
    if(typeof CASTLE==="undefined"||!CASTLE.on||typeof Castle==="undefined")return false;
    if(this.passage&&Passage.tick(this,time,dt))return true;
    if(this.busy||this.locked||this.s.dead||time<this.s.hurtUntil||time<this.edgeLockUntil){
      this.edgeDwell=0;this.edgeDir=null;return false;
    }
    const ops=Castle.openings(this.key);if(!ops.length)return false;
    const s=this.s,x=s.hero.x,y=s.hero.body.bottom,m=CASTLE.edgeMargin,w=s.worldW;
    /* 往上：站著按「進門」鍵走頭上符號那一套（tryEnterDoor，樓梯也是一樣可按的東西）；這裡接飛行中（按上或上升）和手機推搖桿。
       站著時手上抱著東西、或頭上符號指的是別樣東西，往上就歸那樣東西，不被旁邊的樓梯帶走 */
    const upPressed=(s.flying&&(KeyInput.isDown("door")||KeyInput.isDown("jump")||BattleInput.jump))||(BattleInput.axisY<-.45);
    const taken=op=>{if(s.flying)return false;const p=this.near();return !!(s.carrying||p&&p.id!==op.id)};
    const downPressed=KeyInput.isDown("down")||(BattleInput.axisY>.45);
    let hit=null;
    for(const op of ops){
      if(op.kind==="door"||!op.to||Passage.isPass(op))continue;
      /* 同一側有高低兩個出口才用高度分辨；只有一個出口時照舊不看高度 */
      const level=!Number.isFinite(op.y)||Math.abs(y-op.y)<52||!ops.some(o=>o!==op&&o.dir===op.dir&&o.kind!=="door"&&!Passage.isPass(o));
      const inEdge=(op.dir==="right"&&level&&x>=w-m&&(axis>.1||s.hero.body.velocity.x>10||s.autoForm?.face>0))
        ||(op.dir==="left"&&level&&x<=m&&(axis<-.1||s.hero.body.velocity.x<-10||s.autoForm?.face<0))
        ||((op.dir==="up"||op.dir==="down")&&Number.isFinite(op.x)&&Math.abs(x-op.x)<=(op.w||90)/2&&Math.abs(y-(op.y??GROUND_Y))<52&&(op.dir==="up"?upPressed&&!taken(op):downPressed));
      if(!inEdge)continue;
      const why=Passage.why(this,op);
      if(why){
        if(time-this.toldAt>1200){this.toldAt=time;this.say0(why)}
        continue;
      }
      if(op.needRoute&&op.kind==="stair"&&s.flying){ /* 飛著經過樓梯：往上往下是在調整高度，不是要上樓 */
        if(time-this.toldAt>1200){this.toldAt=time;this.say0("先變回人形，再走這條路。")}
        continue;
      }
      hit=op;break;
    }
    if(!hit){this.edgeDwell=0;this.edgeDir=null;return false}
    if(hit.dir==="up"||hit.dir==="down"){this.edgeDwell=0;this.edgeDir=null;return Zones.edgeGo(this,hit.to,hit.dir,hit)}
    if(this.edgeDir!==hit.dir){this.edgeDir=hit.dir;this.edgeDwell=dt}
    else this.edgeDwell+=dt;
    if(this.edgeDwell<CASTLE.edgeBufferMs&&!s.autoForm?.atExit)return false; /* 全速撞到開著的出口：不等那 60ms */
    this.edgeDwell=0;this.edgeDir=null;
    return Zones.edgeGo(this,hit.to,hit.dir,hit);
  },
  /* 全速狼衝頂到房間邊時問一聲：這一側、這個高度有沒有現在走得過的出口。有就不反彈，交給 checkEdge 換房 */
  dashExit(face){
    if(typeof CASTLE==="undefined"||!CASTLE.on||this.busy||QuestUi.open||this.s.dead||!["explore","puzzle"].includes(this.phase))return false;
    const ops=Castle.openings(this.key),dir=face>0?"right":"left",foot=this.s.hero.body.bottom;
    const side=o=>o.kind!=="door"&&!Passage.isPass(o);
    return ops.some(op=>side(op)&&op.to&&op.dir===dir&&!Passage.why(this,op)
      &&(!Number.isFinite(op.y)||Math.abs(foot-op.y)<52||!ops.some(o=>o!==op&&o.dir===op.dir&&side(o))));
  },
  /* ---------- v92 能力石座與能力障礙 ---------- */
  needOf(spec){const n=spec?.needRoute;return (typeof n==="function"?n(zoneWorld(this.zoneId),this):n)||""},
  /* 門、開口、寶箱共用的同一個判斷：空字串＝過得去。自己沒寫 needRoute 的門，看通往同一房的開口有沒有寫 */
  routeBlock(spec){
    if(!spec)return "";
    let id=this.needOf(spec);
    if(!id&&spec.type==="door"&&typeof spec.to==="string"&&typeof Castle!=="undefined"){
      const ops=Castle.openings(this.key).filter(o=>o.to===spec.to);
      if(ops.length&&ops.every(o=>this.needOf(o)))id=this.needOf(ops[0]);
    }
    return id?this.routeReason(id):"";
  },
  routeDone(id){return !!this.route&&this.route.def.id===id&&this.route.done},
  /* 只能由 routeStep 的實際移動判定呼叫 */
  completeRoute(id){
    const r=this.route;if(!r||r.def.id!==id||r.done)return false;
    r.done=true;r.armed=false;r.air=false;
    playCue("quiz-ok",1.2);this.routeArt?.done(true);
    r.def.onDone?.(this);
    if(r.def.doneText)this.say0(r.def.doneText);
    return true;
  },
  resetRoute(){
    const r=this.route;if(!r)return;
    const was=r.done;r.done=false;r.armed=false;r.air=false;this.routeForget();
    if(was)this.routeArt?.done(false);
  },
  routeForget(){const r=this.route;if(r){r.px=r.py=undefined;r.form="";r.hp=undefined;r.armed=false;r.air=false}},
  routeReason(id){
    const r=this.route;
    if(!r||r.def.id!==id)return "這裡要有對的能力才過得去。";
    if(r.done)return "";
    const d=r.def,kind=ABILITY_KIND[d.kind],see=d.reason||kind.see;
    return see+(abilityUsable(d.key)?(d.how||kind.how(d.key)):"還沒有「"+ABILITY_INFO[d.key].name+"」。"+(d.where||""));
  },
  /* 二段跳真的觸發（game.js airJump 呼叫）。不看 airJumped：霧也會改那個值 */
  onAirJump(){
    if(this.firstTry===false&&abilityHeld(this.data.abilityPickup.first))this.firstTry=true;
    const r=this.route;if(r&&r.def.kind==="doubleJump"&&!r.done&&this.s.form==="人")r.air=true;
  },
  /* 這一房的石座現在要給什麼（目標文字用） */
  pickupGoal(){
    const p=this.data.abilityPickup,first=p.first&&!abilityHeld(p.first);
    return p.first&&!first&&this.firstTry===false?"目標：跳到空中，再跳一次":"目標：到石座拿"+ABILITY_INFO[first?p.first:p.key].name;
  },
  /* 老師把能力放回石座：完成紀錄清掉；人正卡在牆裡就退回入口 */
  onAbilityReturned(key){
    const r=this.route;if(!r||r.def.key!==key)return;
    const inside=this.routeInside(this.s.hero.x);this.resetRoute();
    if(inside||this.routeHigh(this.s.hero.x,this.s.hero.body.bottom))this.routeRetreat();
  },
  buildAbility(){
    const data=this.data,def=data.abilityRoute;
    this.route=null;this.routeArt=null;this._artSwaps=[];
    if(def){
      const dir=Math.sign(def.toX-def.fromX)||1,block=def.block??(def.kind==="crawl"||def.kind==="mist");
      const d={...def,dir,block,safeBefore:def.safeBefore??def.fromX-dir*70,safeAfter:def.safeAfter??def.toX+dir*70};
      this.route={def:d,done:false,armed:false,air:false,form:""};
      this.routeArt=this.buildRouteArt(d);
    }
    const p=data.abilityPickup;
    if(p){
      const add=o=>{const d={base:GROUND_Y,...p,...o,type:"pedestal"};d.id="ability-"+d.key;
        this.things.push(Object.assign(ZONE_PARTS.pedestal(this,d),{id:d.id,type:d.type,x:d.x,base:d.base,def:d}))};
      /* v95 先後順序（使用者 2026-12-31：二段跳一定要比蝙蝠先拿到）：還沒有 first 的人，同一座石座先給 first，
         當場用一次以後才升起原本的道具。不管老師先開哪一區都一樣 */
      if(p.first&&!abilityHeld(p.first)){
        this.firstTry=false;
        add({key:p.first,teachMore:"試一次，石座會再升起來。"});
        add({ready:room=>(!p.ready||p.ready(room))&&abilityHeld(p.first)&&room.firstTry,riseText:p.nextText||"石座又升起來了！"});
      }else add();
    }
  },
  abilityArtSwap(from,to){this._artSwaps.push([from,to])},
  /* 能力牆（只有 block 的爬行、化霧）：做完或本來就是對的型態時沒有這道牆 */
  routeBarrier(){
    const r=this.route;if(!r||!r.def.block||r.done||this.routeFits(this.s.form))return null;
    return {x:r.def.fromX,dir:r.def.dir};
  },
  /* 這個型態、這個高度過不過得了（型態以外：狼要貼地，霧有高度缺口時要飄得夠高） */
  routeFits(form){
    const d=this.route.def,info=ABILITY_INFO[d.key],foot=this.s.hero.body.bottom;
    if(form!==info.form)return false;
    if(d.kind==="crawl")return foot>=(d.base??GROUND_Y)-24;
    if(d.kind==="mist"&&Number.isFinite(d.top))return foot<=d.top+14; /* 放開就停在空中會輕輕浮動，留一點寬容 */
    return true;
  },
  routeBumped(){
    const s=this.s,now=s.time.now;
    if(now-this.toldAt<1200)return;this.toldAt=now;this.say0(this.routeReason(this.route.def.id));
  },
  routeInside(x){
    const r=this.route;if(!r||!r.def.block)return false;
    return x>Math.min(r.def.fromX,r.def.toX)&&x<Math.max(r.def.fromX,r.def.toX);
  },
  routeHigh(x,foot){
    const r=this.route;if(!r||r.def.block||!Number.isFinite(r.def.top)||r.def.kind==="crawl")return false;
    const lo=Math.min(r.def.fromX,r.def.toX)-60,hi=Math.max(r.def.fromX,r.def.toX)+60;
    return foot<=r.def.top+40&&x>=lo&&x<=hi;
  },
  routeCeiling(x){const r=this.route;return !!r&&r.def.block&&r.def.kind==="crawl"&&!r.done&&this.s.form==="狼"&&this.routeInside(x)},
  /* 回到能力牆前面最近的合法地面；解題與伏擊紀錄不動 */
  routeRetreat(){
    const s=this.s;
    if(s.form!=="人")s.revertForm("death"); /* death＝不進冷卻：馬上能再試 */
    this.place(zoneSafeX(this.data,this.route.def.safeBefore),GROUND_Y);s.fxPillar(s.hero.x,.7);
  },
  /* 這個落點能不能用：不行回傳安全的 x */
  unsafeSpot(x,y){
    const r=this.route;if(!r)return null;
    return this.routeInside(x)||this.routeHigh(x,y)?zoneSafeX(this.data,r.def.safeBefore):null;
  },
  safeEntry(){
    const s=this.s,safe=this.unsafeSpot(...this.entry);if(safe===null)return;
    this.entry=[safe,GROUND_Y];this.safe=this.entry;this.lastX=safe;
    s.hero.setPosition(safe,GROUND_Y);s.hero.setVelocity(0,0);s.syncHeroBody();
  },
  /* 前後兩次位置的跨越判定。一格裡狼衝可能先跨過出口、再變回人形，所以那一段仍算原本的型態 */
  routeStep(){
    const r=this.route,s=this.s,b=s.hero?.body;if(!r||!b)return;
    const x=s.hero.x,y=b.bottom,px=r.px??x,py=r.py??y,was=r.form,hurt=r.hp!==undefined&&s.hp<r.hp;
    r.px=x;r.py=y;r.form=s.form;r.hp=s.hp;
    if(r.done)return;
    if(this.busy||this.phase==="scene")return;
    if(s.dead){r.armed=r.air=false;return}
    const d=r.def,need=ABILITY_INFO[d.key].form,form=s.form==="人"&&was===need?was:s.form;
    if(d.kind==="fly"){
      if(form===need&&!hurt&&abilitySwept(px,py,x,y,Math.min(d.fromX,d.toX),Math.max(d.fromX,d.toX),d.top+8))this.completeRoute(d.id);
      return;
    }
    if(d.kind==="doubleJump"){
      if(s.form!=="人"){r.air=false;return}
      const landed=b.blocked.down||b.touching.down;if(!landed||!r.air)return;
      r.air=false;
      if(x>=Math.min(d.fromX,d.toX)&&x<=Math.max(d.fromX,d.toX)&&Math.abs(y-d.top)<=8)this.completeRoute(d.id);
      return;
    }
    /* 爬行、化霧：從一端跨進去（前進方向）→ 帶著對的型態跨出另一端 */
    const ok=!hurt&&form===need&&(form!==s.form||this.routeFits(form));
    if(!r.armed){
      if(!ok)return;
      for(const [from,to] of d.block?[[d.fromX,d.toX]]:[[d.fromX,d.toX],[d.toX,d.fromX]]){
        const dir=Math.sign(to-from)||1;
        if((px-from)*dir<=0&&(x-from)*dir>0){r.armed={from,to,dir};break}
      }
      if(!r.armed)return;
    }
    const {from,to,dir}=r.armed;
    if(ok&&(x-to)*dir>=0){this.completeRoute(d.id);return}
    if((x-from)*dir<0){r.armed=false;return} /* 原路退回去了 */
    if(!ok){ /* 中途沒魔、換形態、受擊、被收回 */
      r.armed=false;
      if(d.block&&this.routeInside(x))this.routeRetreat();
      else if(d.block&&(x-to)*dir>=0)this.routeRetreat();
      else if(!hurt&&s.form===need)return;
      this.say0(ABILITY_KIND[d.kind].fail);
    }
  },
  /* 牆兩側的回魔光：清完伏擊、靠近就把魔力補到至少 60，免得卡在牆前面沒魔 */
  routeShow(time){
    const r=this.route;if(!r)return;
    this.routeArt.update(time);
    this._artSwaps=this._artSwaps.filter(([from,to])=>{if(!to.active)return false;to.setAlpha(from.alpha).setDepth(from.depth);return true});
    const s=this.s,a=this.data.ambush,clear=!this.ambushOn&&(!a||this.done(a.flag));
    for(const o of this.routeArt.orbs){
      o.lamp?.setTint(clear?0xffffff:0x5d6480);
      o.im.setVisible(clear).setAlpha(.5+Math.sin(time/260+o.x)*.2);
      if(clear&&!s.dead&&Math.abs(s.hero.x-o.x)<ABILITY_REFILL.reach&&s.mana<ABILITY_REFILL.mana&&s.form==="人"){
        s.mana=ABILITY_REFILL.mana;s.fxRing(o.x,GROUND_Y-50,0x8fd8ff,1.1);playCue("ui-click",1.6);s.drawHud();
      }
    }
  },
  /* 障礙的樣子。圖檔可換（art 指定檔名），缺檔退回程式畫的 */
  buildRouteArt(d){
    const s=this.s,kind=ABILITY_KIND[d.kind],lo=Math.min(d.fromX,d.toX),hi=Math.max(d.fromX,d.toX),w=hi-lo,cx=(lo+hi)/2,B=d.base??GROUND_Y;
    const name=d.art||(d.kind==="crawl"&&!d.block?"arch":kind.art);
    const pictured=(h,y,depth,draw)=>abilityArt(this,name,key=>{const im=s.add.image(cx,y,key).setOrigin(.5,1).setDepth(depth);im.setDisplaySize(Math.max(w,h*im.width/im.height),h);return im},()=>{const g=s.add.graphics().setDepth(depth);draw(g);return g});
    let body,marks=null;
    if(d.kind==="crawl"&&!d.block){
      body=pictured(118,B+4,3.6,g=>{ /* 比人矮一截：一看就知道要低下身子鑽 */
        const rx=w/2+6,spring=B-70,arc=(a,b,n=18)=>Array.from({length:n+1},(_,i)=>{const t=Math.PI+i*Math.PI/n;return {x:cx+Math.cos(t)*a,y:spring+Math.sin(t)*b}});
        g.fillStyle(0x565d86,1).fillPoints([...arc(rx,68),...arc(rx-20,46).reverse()],true);
        g.lineStyle(2,0x1c2040,1);const out=arc(rx,68,8),inner=arc(rx-20,46,8);for(let i=1;i<8;i++)g.lineBetween(out[i].x,out[i].y,inner[i].x,inner[i].y);
        g.lineStyle(3,0x8a93b8,1).strokePoints(arc(rx,68),false);g.lineStyle(3,0xc9a227,.9).strokePoints(arc(rx-20,46),false);
        for(const x of [cx-rx,cx+rx-20]){g.fillStyle(0x3b4060,1).fillRect(x,spring,20,B-spring);g.fillStyle(0x8a93b8,1).fillRect(x-4,spring-5,28,9).fillRect(x-4,B-8,28,8)}
        g.fillStyle(0x0d1230,1).fillCircle(cx,spring-57,13);g.lineStyle(2,0xc9a227,1).strokeCircle(cx,spring-57,13);
        g.fillStyle(0xffe694,.9).fillEllipse(cx,spring-53,10,8);for(const [px,py] of [[-7,-59],[-3,-63],[3,-63],[7,-59]])g.fillCircle(cx+px,spring+py,2.2);
      });
    }else if(d.kind==="crawl"){
      const top=B-190,under=B-100;
      body=pictured(B-top,B+4,d.block?6.6:3.6,g=>{
        g.fillStyle(0x3b4060,1).fillRect(lo,top,w,under-top);g.fillStyle(0x6c7398,1).fillRect(lo-4,top,w+8,8);
        g.lineStyle(2,0x1c2040,1);for(let x=lo+34;x<hi;x+=34)g.lineBetween(x,top+8,x,under);
        g.lineStyle(3,0xc9a227,.8).lineBetween(lo,under,hi,under);
        for(const x of [lo,hi-12])g.fillStyle(0x2a3052,1).fillRect(x,under,12,B-under);
      });
    }else if(d.kind==="mist"){
      const gap=Number.isFinite(d.top)?d.top:B-70;
      body=pictured(B+10,B+6,d.block?6.6:3.6,g=>{
        g.fillStyle(0x2a3052,.96).fillRect(cx-22,-10,44,gap-44).fillRect(cx-22,gap+10,44,B-gap-4);
        g.fillStyle(0x6c7398,1).fillRect(cx-28,gap-60,56,16).fillRect(cx-28,gap+10,56,16).fillRect(cx-28,B-10,56,16);
        g.lineStyle(3,0x1c2040,1).strokeRect(cx-22,-10,44,gap-44).lineBetween(cx-10,gap-44,cx+2,gap-20).lineBetween(cx+10,gap+10,cx-4,gap-14);
        g.fillStyle(0xbfe6ff,.28).fillEllipse(cx,gap-16,w*.8,22);
      });
    }else if(d.kind==="fly"){
      const y=(d.markY??d.top-64),x=d.markX??cx;
      body=abilityArt(this,name,key=>{const im=s.add.image(x,y,key).setDepth(3.6);im.setScale(64/Math.max(im.width,im.height));return im},()=>{
        const g=s.add.graphics({x,y}).setDepth(3.6);g.fillStyle(0x0d1230,.9).fillCircle(0,0,27);g.lineStyle(2.5,0xb18cff,1).strokeCircle(0,0,27);
        g.fillStyle(0xd9c6ff,1).fillPoints([{x:-22,y:-6},{x:-5,y:-2},{x:0,y:-12},{x:5,y:-2},{x:22,y:-6},{x:13,y:11},{x:0,y:5},{x:-13,y:11}],true);return g});
    }else{
      const y=d.top+2,x=d.markX??cx;
      body=abilityArt(this,name,key=>{const im=s.add.image(x,y,key).setOrigin(.5,0).setDepth(3.6);im.setScale(Math.min(w/im.width,48/im.height));return im},()=>{
        const g=s.add.graphics({x,y}).setDepth(6.3);g.lineStyle(4,0xbfd8ff,.95).beginPath().arc(0,30,13,Math.PI*.25,Math.PI*1.55).strokePath();
        g.fillStyle(0xbfd8ff,.9).fillTriangle(-6,54,6,54,0,44).fillTriangle(-6,66,6,66,0,56);return g});
    }
    /* 做到了：記號亮起金光；爬行的石樑碎石依序落下 */
    const glow=s.add.image(d.kind==="fly"?d.markX??cx:cx,d.kind==="fly"?d.markY??d.top-64:d.kind==="doubleJump"?d.top+24:B-60,"dress-glow")
      .setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd76a).setScale(d.kind==="crawl"||d.kind==="mist"?4:2.6).setDepth(d.block?6.7:3.7).setVisible(false);
    const orbs=d.refill===false?[]:[d.safeBefore,d.safeAfter].filter((x,i,all)=>all.indexOf(x)===i).map(x=>{
      /* v93 光有來源：地上的月光燈座，水晶亮起來才會補魔力 */
      const lamp=s.textures.exists("p93-shrine")?s.add.image(x,GROUND_Y+2,"p93-shrine").setOrigin(.5,94/96).setDisplaySize(72,96).setDepth(3.5):null;
      return {x,lamp,im:s.add.image(x,GROUND_Y-(lamp?68:42),"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x6fd8ff).setScale(1.5).setDepth(3.55)};
    });
    return {orbs,body,
      done:on=>{
        glow.setVisible(on);
        if(!on)return;
        if(d.kind==="crawl"&&d.block)for(let i=0;i<4;i++)this.later(i*140,()=>{playSfx("hit",{light:true});s.fxBurst(lo+w*(i+.5)/4,B-100,{n:10,speed:[30,150],grav:900,colors:[0x6c7398,0x3b4060,0x8a93b8],blend:"NORMAL",ttl:[380,760],scale:1.4});s.fxDust(lo+w*(i+.5)/4,B+2,1,.6)});
        else{s.fxRing(glow.x,glow.y,0xffe694,1.5);s.fxPillar(glow.x,.7)}
      },
      update:time=>{
        if(glow.visible)glow.setAlpha(.55+Math.sin(time/240)*.15);
        /* 拱門：狼在裡面時畫在狼前面（看得出是鑽過去），人走過時畫在身後 */
        if(d.kind==="crawl"&&!d.block&&body.active)body.setDepth(s.form==="狼"?10.7:3.6).setAlpha(s.form==="狼"&&s.hero.x>lo-50&&s.hero.x<hi+50?.82:1);
      }};
  },
  /* ---------- 牆、缺口（game.js 的衝刺、狼衝、遠程、地裂都問這裡） ---------- */
  clampX(from,x){
    const s=this.s,b=s.hero.body,half=b.halfWidth;
    if(!s.flying&&b.bottom>GROUND_Y+14){ /* 已經掉到地面以下：坑壁擋著，不能橫移鑽回地面 */
      const g=this.openGaps().find(g=>from>g.from&&from<g.to);
      if(g)x=Phaser.Math.Clamp(x,g.from+half,g.to-half);
    }
    for(const w of this.walls){
      if(!w.on())continue;
      if(from<w.x){if(x>w.x-w.half-half){x=w.x-w.half-half;this.bumped(w)}}
      else if(x<w.x+w.half+half){x=w.x+w.half+half;this.bumped(w)}
    }
    const g=this.routeBarrier(); /* v92 能力牆只擋前進：from 在前側才擋 */
    if(g&&(from-g.x)*g.dir<0){
      const stop=g.x-g.dir*half;
      if((x-stop)*g.dir>0){x=stop;this.routeBumped()}
    }
    return x;
  },
  bumped(w){
    if(w.low)return; /* 矮牆跳得過去，碰到不用說什麼 */
    const s=this.s,now=s.time.now;
    if(w.isFog){if(now-this.toldAt>=1200){this.toldAt=now;this.say0(w.fog.reason())}return}
    if(w.solid&&!w.msg||now-this.toldAt<1500)return;
    this.toldAt=now;w.shake?.();this.say0(w.msg?w.msg():"橋下的風太大，跳不過去。先把吊橋放下來！");
    if(w.solid)return;
    playSfx("dash");
    for(let y=GROUND_Y-30;y>GROUND_Y-230;y-=50)s.fxBurst(w.x,y,{n:6,dir:s.hero.x<w.x?Math.PI:0,spread:.5,speed:[120,320],grav:-40,colors:[0xdfe8ff,0x9fc4ff],ttl:[260,520]});
  },
  /* 遠程與揮擊停在石門前（強風不擋）。top、bottom＝這一招掃過的高度：房間零件自己擋人的石牆，比它高才擋（站在牆頂往外打不擋） */
  wallStop(x,face,edge,top=this.s.hero.body.top,bottom=this.s.hero.body.bottom){
    for(const w of this.walls){
      if(!w.solid||!w.on()||(w.x-x)*face<=0)continue;
      const stop=w.x-face*w.half;if((stop-edge)*face<0)edge=stop;
    }
    for(const list of this.solids||[])for(const w of list()){
      const stop=face>0?w.x1:w.x2;
      if(bottom>w.top&&top<w.bottom&&((w.x1+w.x2)/2-x)*face>0&&(stop-edge)*face<0)edge=stop;
    }
    return edge;
  },
  blocked(a,b){return this.walls.some(w=>w.solid&&w.on()&&(w.x-a)*(w.x-b)<0)},
  openPits(){return (this.data.gaps||[]).filter(g=>!this.floors?.some(([a,b])=>a<=g.from&&b>=g.to))},
  /* 地面上現在踩不到東西的段落：致命深坑＋開著的通路缺口 */
  openGaps(){
    const holes=(this.passage?.holes||[]).filter(h=>h.lid&&!h.lid.body?.enable&&h.y>=GROUND_Y-1).map(h=>({from:h.x0,to:h.x1}));
    return holes.length?[...this.openPits(),...holes]:this.openPits();
  },
  overGap(x){return this.openGaps().some(g=>x>g.from&&x<g.to)},
  /* 爆衝、瞬移停在缺口邊、平台邊與牆前 */
  dashLimit(x,dir,distance){
    const s=this.s,b=s.hero.body;let stop=dir>0?s.worldW-36:s.worldL+36;
    const near=v=>{stop=dir>0?Math.min(stop,v):Math.max(stop,v)};
    for(const w of this.walls)if(w.on()&&(w.x-x)*dir>0)near(w.x-dir*(w.half+b.halfWidth));
    const gate=this.routeBarrier();if(gate&&gate.dir===dir&&(gate.x-x)*dir>=0)near(gate.x-dir*b.halfWidth);
    /* 房間零件自己擋人的石牆、石門（不在 walls 裡）：頂端比腳高、底端比頭低才擋 */
    for(const list of this.solids||[])for(const w of list())if(b.bottom>w.top&&b.top<w.bottom){const edge=dir>0?w.x1:w.x2;if((dir>0?w.x2:w.x1)*dir>x*dir)near(edge-dir*b.halfWidth)}
    for(const g of this.openGaps()){const edge=dir>0?g.from:g.to;if((edge-x)*dir>=0)near(edge-dir*8)}
    const ledge=s.ledges.find(p=>Math.abs(b.bottom-p.top)<3&&x>=p.x1-20&&x<=p.x2+20);
    if(ledge)near(dir>0?ledge.x2-8:ledge.x1+8);
    return dir*Math.max(0,Math.min(Math.abs(distance),(stop-x)*dir));
  },
  /* 地裂往前裂到哪：缺口和石門都不越過 */
  groundSpan(x){
    let left=this.s.worldL,right=this.s.worldW;
    for(const g of this.openGaps()){if(g.to<=x)left=Math.max(left,g.to);else if(g.from>=x)right=Math.min(right,g.from);else return [x,x]}
    return [this.wallStop(x,-1,left),this.wallStop(x,1,right)];
  },
});
