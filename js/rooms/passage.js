/* passage.js — v93 城堡通路：缺口、跳台、升降籠、渡船、通行判定、安全落點、捲動換房。
   怎麼寫資料看 docs/契約_大地圖資料.md「通路怎麼寫」；各區只宣告資料，行為都在這裡。 */
const PASSAGE={
  width:150,          /* 缺口淨寬 */
  seam:82,            /* 往上：腳底升過這條線就換房 */
  fall:36,            /* 往下：腳底沉過缺口所在的地面這麼多才換房 */
  perchMs:350,        /* 往上進房後，缺口暫作單向踏板的最短時間 */
  riseV:-420,         /* 往上進房的最小托舉 */
  fallV:[260,620],    /* 往下進房保留的落下速度範圍 */
  drift:200,          /* 往上進房後往旁邊帶開的速度 */
  slide:{x:200,y:240,calm:100},
  hold:{normal:150,calm:90}, /* 捲動開始後多久交還操作 */
  moonMs:180,         /* 圖還沒載好：多久後才出現小月牙 */
  board:250,          /* 站上升降籠多久就開（船要按上才走） */
  boardWalk:420,      /* 擋在主走道上的籠子（stopOnly）：停久一點才開，路過停一下不會被載走 */
  boardFoe:1000,      /* 旁邊有醒著的怪：打到一半站住不算要搭，站滿一秒才開（要逃還是逃得掉） */
  foeNear:360,
  ride:420,
  sail:{normal:1200,calm:480},
  rearm:48,           /* 飛行通道：離開口子這麼遠才重新待命 */
  clear:30,           /* 安全落點：中心離缺口、深坑邊至少這麼遠 */
  side:20,            /* 安全落點：中心離房間左右邊至少這麼遠（主角半寬） */
  minWidth:60,        /* 缺口淨寬下限（主角身寬 40） */
  settle:{x:0,y:240,calm:110}, /* 上下換房：缺口對齊後鏡頭回正的時間 */
  forms:{wolf:"狼",bat:"蝙蝠",mist:"霧"},
  flyers:["bat","mist"]
};
/* pending＝還沒畫好：不載入（不會 404），先畫替身。畫好後從 pending 拿掉，並把路徑登記到 sw.js */
const PASSAGE_ART={
  dir:"assets/hd93/",
  files:{"p93-step-stone":"step-stone-corbel","p93-step-brass":"step-brass-corbel","p93-step-iron":"step-iron-corbel","p93-step-bone":"step-crypt-corbel",
    "p93-slot":"step-slot-wall","p93-grate":"gate-gap-grate","p93-floor":"gap-floor-frame","p93-ceil":"gap-ceil-frame","p93-shaft":"gap-light-shaft",
    "p93-trim":"ceil-trim-stone","p93-arch":"arch-edge-stone","p93-arch-crypt":"arch-edge-crypt","p93-cage":"well-cage",
    "p93-boat":"ferry-boat","p93-shrine":"mana-shrine","p93-breach":"wall-breach"},
  pending:[]
};
const Passage={
  /* 這一間用得到的通路圖（跟房間的其他圖一起載，不在開機時全抓） */
  roomArt(key){
    const ops=this.allOpenings(key);if(!ops.length)return EdgeWall.art(key); /* 藏著的也先載圖：從另一頭打通走過來時馬上要用 */
    const data=(typeof ZONES!=="undefined"&&ZONES.rooms[key])||{},want=new Set(),zone=Castle.zoneOf(key);
    for(const op of ops){
      if(this.isPass(op)){
        if(this.isBoat(op))want.add("p93-boat");
        else if(op.pass==="ride")for(const k of op.dir==="up"?["p93-cage","p93-grate","p93-ceil"]:["p93-cage","p93-grate"])want.add(k); /* 籠子沒開放時要蓋鐵柵，少載就會變成一條素色長方形 */
        else if(op.pass==="flight"){want.add("p93-grate");want.add("p93-breach")}
        else for(const k of op.dir==="up"?["p93-ceil","p93-shaft","p93-trim","p93-grate"]:["p93-floor","p93-grate"])want.add(k);
      }else if((op.dir==="left"||op.dir==="right")&&op.kind!=="door"&&op.to){
        if(op.arch!==false)want.add(/^ch1/.test(zone)?"p93-arch-crypt":"p93-arch");
        if(op.need||op.needShort||op.ready||op.needRoute||op.grate||data.ambush||data.arena||data.make||(data.things||[]).some(t=>/ambush/.test(t.type)))want.add(BARRIER.key); /* 出口可能落鐵柵 */
      }
    }
    if(data.abilityRoute&&data.abilityRoute.refill!==false)want.add("p93-shrine"); /* 能力牆兩側回魔的月光燈座 */
    for(const def of data.steps||[]){want.add("p93-step-"+(def.mat||"stone"));if(def.when!==undefined)want.add("p93-slot")}
    const barrier=want.delete(BARRIER.key)?[[BARRIER.key,BARRIER.path]]:[]; /* 沿用既有的圖，不在 hd93 */
    return [...EdgeWall.art(key),...barrier,...[...want].filter(k=>PASSAGE_ART.files[k]&&!PASSAGE_ART.pending.includes(PASSAGE_ART.files[k])).map(k=>[k,PASSAGE_ART.dir+PASSAGE_ART.files[k]+".webp"])];
  },
  /* ---------- 開口的幾何 ---------- */
  vertical:op=>!!op&&(op.dir==="up"||op.dir==="down"),
  isBoat:op=>op?.pass==="boat",
  /* 新式通路含上下缺口、升降籠、飛行通道，以及橫向渡船。 */
  isPass(op){return this.isBoat(op)||this.vertical(op)&&(op.pass==="hole"||op.pass==="ride"||op.pass==="flight")},
  y:op=>Number.isFinite(op?.y)?op.y:GROUND_Y,
  /* 飛行通道的觸發高度（腳底）。預設就是口子的 y */
  seam(op){return Number.isFinite(op?.seam)?op.seam:this.y(op)},
  forms(op){return [].concat(op?.ability||[]).map(a=>PASSAGE.forms[a]||a)},
  range(op){const w=op.w||PASSAGE.width;return [op.x-w/2,op.x+w/2]},
  openings(key){return typeof Castle!=="undefined"&&typeof CASTLE!=="undefined"&&CASTLE.on?Castle.openings(key).filter(op=>!this.veiled(op)):[]},
  /* 還沒從另一頭打通的捷徑（veil）：在這一頭完全看不到，地板是完整的，免得大廳站一排不能用的籠子 */
  veiled:op=>!!op?.veil&&typeof op.ready==="function"&&!op.ready(),
  allOpenings(key){return typeof Castle!=="undefined"&&typeof CASTLE!=="undefined"&&CASTLE.on?Castle.openings(key):[]},
  holes(key){return this.openings(key).filter(op=>this.isPass(op)&&!this.isBoat(op))},
  /* 地面上被挖開（或蓋著鐵柵、停著升降籠）的範圍：這裡的地板另外鋪蓋子 */
  floorCuts(key,ops=this.openings(key)){return ops.filter(op=>this.isPass(op)&&!this.isBoat(op)&&op.dir==="down"&&op.pass!=="flight"&&this.y(op)>=GROUND_Y-1).map(op=>{const [from,to]=this.range(op);return {from,to}})},
  /* 要鋪實地的段落：扣掉致命深坑和地面缺口 */
  spans(key,pits,width){
    const cuts=[...(pits||[]),...this.floorCuts(key)].sort((a,b)=>a.from-b.from),out=[];
    let x=0;
    for(const c of cuts){if(c.from>x)out.push([x,c.from]);x=Math.max(x,c.to)}
    if(x<width)out.push([x,width]);
    return out;
  },
  /* ---------- 通行判定：只有這一套，一律吃完整的開口。空字串＝過得去 ----------
     room＝人就在那一房（看伏擊、戰鬥、型態、這次進房做過的能力動作）；不給 room＝只照存檔看（地圖）。
     later＝日後可達：只看那一區開了沒，不看還可以解開的機關與能力動作。 */
  blocker(fromKey,op,room,later){
    if(!op||!op.to)return op?.needMsg||"這條路還在整修。";
    /* 永久單向的抵達端：人只會從這裡出來，永遠不能從這裡走 */
    if(op.arriveOnly)return op.needMsg||(op.dir==="up"?"這裡只能從上面下來，跳不回去。":op.dir==="down"?"這裡只能從下面上來。":"這邊只能過來，回不去。");
    const def=Castle.roomDef(op.to);
    if(!def||!def.built)return op.needMsg||"這條路還在整修。";
    if(!Castle.isOpen(def.zone))return Castle.gateStatus(def.zone).reason||"這一區老師還沒開放。";
    if(room){
      if(room.ambushOn)return "怪物守著門，先把牠們打退。";
      if(["intro","fight","quiz","won","lost"].includes(room.phase))return "先打完這一場。";
    }
    const forms=this.forms(op),needForm="需要「"+forms.join("」或「")+"」型態才能通過這條捷徑。";
    if(later)return forms.length?needForm:"";
    if(op.ready&&!op.ready())return op.needMsg||"這條路現在還過不去。";
    const zid=Castle.zoneOf(fromKey),w=zoneWorld(zid);
    if(op.need&&!(room?this.opened(room,op.need):w.solved.includes(op.need)||!!Castle.zone(zid)?.free?.()))
      return room?.needText?room.needText(op):op.needMsg||"機關還沒解開。";
    if(op.needShort&&!w.short.includes(op.needShort))return op.needMsg||"這條捷徑要從另一邊打開。";
    if(forms.length&&!(room&&forms.includes(room.s.form)))return needForm; /* 要變身的捷徑不算地圖上的主線 */
    if(room)return room.routeBlock?.(op)||"";
    const key=this.routeKey(fromKey,op);
    return key&&!abilityUsable(key)?"還沒有通過這裡要用的能力。":"";
  },
  /* 這個開口要做的能力動作用哪一種能力；不用回傳 ""。地圖用（人不在房裡，算不出「是不是從後面回來」就當成要做） */
  routeKey(fromKey,op){
    let need=op?.needRoute;
    if(typeof need==="function")try{need=need(zoneWorld(Castle.zoneOf(fromKey)),null)}catch(e){need=true}
    return need&&(typeof ZONES!=="undefined"&&ZONES.rooms[fromKey]?.abilityRoute?.key)||"";
  },
  why(room,op){return this.blocker(room.key,op,room)},
  opened(room,flag){return room.opened?room.opened(flag):zoneWorld(room.zoneId).solved.includes(flag)||!!Castle.zone(room.zoneId)?.free?.()},
  /* 地圖：現在就走得過去嗎 */
  passable(op,fromKey){return !this.blocker(fromKey,op,null)},
  /* 地圖：之後有辦法走過去嗎 */
  reachable(op,fromKey){return !this.blocker(fromKey,op,null,true)},
  /* 換房端拿到的可能只是半套資料（只有 at）：依出發房、目的房、入口找出實際那一個開口。
     找不到、不只一個、缺欄位＝丟出看得懂的錯誤，呼叫端一律不放行 */
  resolve(fromKey,toKey,part={}){
    const all=this.allOpenings(fromKey),where=Castle.zoneOf(fromKey)+"/"+fromKey;
    let list=all.includes(part)&&part.to===toKey?[part]:all.filter(o=>o.to===toKey);
    if(list.length>1&&part.id)list=list.filter(o=>o.id===part.id);
    else if(list.length&&part.at)list=list.filter(o=>o.at===part.at);
    if(list.length!==1)throw Error(`通路資料不完整：${where} → ${toKey}（id ${part.id||"未給"}、at ${part.at||"未給"}）對到 ${list.length} 個開口，要剛好一個`);
    const op=list[0],miss=!op.id?"id":!op.dir?"dir":this.isPass(op)&&!Number.isFinite(op.x)?"x":"";
    if(miss)throw Error(`通路資料不完整：${where}.${op.id||"?"} → ${toKey} 缺 ${miss}`);
    return part===op||part.toX===undefined&&part.toY===undefined?op:{...op,toX:part.toX??op.toX,toY:part.toY??op.toY};
  },
  /* ---------- 安全落腳點：讀檔、倒下、重整、被送回都經過這裡 ---------- */
  cuts(key){
    const boats=this.openings(key).filter(op=>this.isBoat(op)).map(op=>{const [from,to]=this.range(op);return {from,to}});
    return [...(ZONES.rooms[key]?.gaps||[]),...this.floorCuts(key),...boats];
  },
  inCut(room,x,pad=0){return this.cuts(room.key).find(c=>x>c.from-pad&&x<c.to+pad)||null},
  /* ---------- 安全落點：Castle.check() 和執行期都用這一套 ----------
     某個高度上整個人站得住的區間（主角中心 x）。撐得住的：地面整條；高處只算資料寫明、一直都在的台面
     （platforms／supports／沒有 when 的 steps，還沒開的條件式石台不算）。
     扣掉：致命深坑（地面）、這個高度上所有往下的缺口、地面上的石槽，兩邊各讓 clear。 */
  safeRanges(key,y,ops=this.openings(key),clear=PASSAGE.clear){
    const room=ZONES.rooms[key]||{},width=room.width||Castle.roomDef(key)?.width||1170,side=PASSAGE.side,floor=Math.abs(y-GROUND_Y)<4;
    let out=floor?[[side,width-side]]:[...(room.platforms||[]),...(room.supports||[]),...(room.steps||[]).filter(p=>p.when===undefined)]
      .filter(p=>Math.abs(p.top-y)<4).map(p=>[Math.max(side,p.x1),Math.min(width-side,p.x2)]);
    const cuts=floor?(room.gaps||[]).map(g=>[g.from,g.to]):[];
    for(const op of ops){
      /* 不先過濾寫壞的資料：宣告了 pass、不是往上的口、有座標，就當成洞。升降籠上下兩端都佔地面 */
      if(op.pass===undefined||op.pass==="flight"||(op.dir==="up"&&op.pass!=="ride")||!Number.isFinite(op.x))continue;
      const half=Math.abs(op.w||PASSAGE.width)/2,at=this.y(op);
      if((this.isBoat(op)&&floor)||Math.abs(at-y)<4)cuts.push([op.x-half,op.x+half]);
      else if(floor&&op.shaft)cuts.push([op.x-half-22,op.x+half+22]); /* 石槽兩側是牆，地面上站進去出不來 */
    }
    for(const [c0,c1] of cuts)out=out.flatMap(([a,b])=>[[a,Math.min(b,c0-clear)],[Math.max(a,c1+clear),b]].filter(([m,n])=>n>=m));
    return out;
  },
  safeAt(key,x,y,ops){return this.safeRanges(key,y,ops).some(([a,b])=>x>=a-.5&&x<=b+.5)},
  halfWidth:room=>room.s?.hero?.body?.halfWidth||20,
  /* 腳下撐不撐得住：資料寫明的地方，或房間自己畫、不是通路石台的台面 */
  supported(room,x,y){
    if(this.safeAt(room.key,x,y))return true;
    if(Math.abs(y-GROUND_Y)<4)return false;
    if(this.openings(room.key).some(op=>this.isPass(op)&&op.dir==="down"&&Math.abs(this.y(op)-y)<4&&Math.abs(op.x-x)<(op.w||PASSAGE.width)/2+PASSAGE.clear))return false;
    const on=p=>Math.abs(p.top-y)<4&&x>=p.x1&&x<=p.x2;
    /* 條件式石台：check() 不算；執行期只有「現在真的伸出來」的才算（例：守衛廳的高台只在戰鬥中收起來） */
    return (ZONES.rooms[room.key]?.steps||[]).some(p=>p.when!==undefined&&on(p)&&this.stepOn(room,p))||(room.s.ledges||[]).some(p=>!p.passage&&on(p));
  },
  safeSpot(room,x,y=GROUND_Y){
    if(this.supported(room,x,y))return [x,y];
    const nearest=list=>list.reduce((best,[a,b])=>{const to=Math.max(a,Math.min(b,x));return best===null||Math.abs(to-x)<Math.abs(best-x)?to:best},null);
    if(Math.abs(y-GROUND_Y)>=4){ /* 壓在高台的洞上：先留在同一層，挪到旁邊站得住的地方 */
      const to=nearest(this.safeRanges(room.key,y));
      if(to!==null&&Math.abs(to-x)<=PASSAGE.width)return [to,y];
    }
    const wide=this.halfWidth(room)+20; /* 先留寬一點；缺口擠在一起時退到最低距離 */
    for(const clear of [PASSAGE.clear,wide]){
      if(clear===PASSAGE.clear&&this.safeAt(room.key,x,GROUND_Y))return [x,GROUND_Y];
      const to=nearest(this.safeRanges(room.key,GROUND_Y,this.openings(room.key),clear));
      if(clear===wide&&to!==null)return [to,GROUND_Y];
    }
    return [nearest(this.safeRanges(room.key,GROUND_Y))??x,GROUND_Y];
  },
  /* 換房或讀檔擺好主角之後呼叫：不讓人懸在缺口上 */
  settle(room){
    if(!room.passage)return;
    const s=room.s,[x,y]=this.safeSpot(room,...room.entry);
    if(x===room.entry[0]&&y===room.entry[1])return;
    room.entry=[x,y];room.safe=room.entry;room.lastX=x;
    s.hero.setPosition(x,y);s.hero.setVelocity(0,0);s.syncHeroBody();
  },
  /* 換房沒走成（老師關區、資料擋下、倒下）：籠子、地板、角色、控制權、鏡頭、旗標全部回到出發前。
     同步拒絕和載圖中途取消都走這一個 */
  clearHits(room){for(const H of room?.passage?.holes||[])H.upHit=0},
  restore(room,move=true){
    const s=room.s,st=room.passage;
    if(typeof CastleRun!=="undefined")CastleRun.loadGen++;
    if(st){
      this.clearHits(room);
      if(st.sailing)this.stopBoat(room,true);
      if(st.riding?.C.H.op.stopOnly)s.hero.body.moves=st.riding.moves;
      st.riding=null;st.drift=null;this.dropPerch(room);
      for(const H of st.holes){
        H.armed=false;
        if(H.cage){H.cage.box.y=H.y;H.cage.armed=false;H.cage.stand=0}
        if(H.lid?.body)H.lid.body.enable=(H.op.pass==="ride"&&!H.hidden)||(H.op.pass!=="ride"&&H.shut);
      }
    }
    this.stopSlide(s);
    room.busy=false;room.phase=room.puzzleOpen?"puzzle":"explore";
    if(s.hero?.body){s.hero.body.enable=true;s.hero.body.setAllowGravity(!s.flying)}
    if(move&&!s.dead)room.place?.(...room.safe);
  },
  /* ---------- 房間裡的通路物件 ---------- */
  img(s,key,x,y,ox=.5,oy=.5){return s.textures.exists(key)?s.add.image(x,y,key).setOrigin(ox,oy).setScale(.5):null},
  attach(room){
    this.detach(room);
    const s=room.s,data=ZONES.rooms[room.key]||{},ops=this.openings(room.key),width=data.width||1170;
    const st=room.passage={holes:[],sides:[],steps:[],boats:[],names:[],perch:null,drift:null,riding:null,sailing:null,dead:false,toldAt:-1e9,stuck:0};
    for(const op of ops){
      if(this.isBoat(op))st.boats.push(this.buildBoat(room,op));
      else if(this.isPass(op))st.holes.push(this.buildHole(room,op));
      else if((op.dir==="left"||op.dir==="right")&&op.kind!=="door"&&op.to)this.buildSide(room,st,op,width);
    }
    const tops=st.holes.filter(h=>h.up);
    if(tops.length&&s.textures.exists("p93-trim")){ /* 天花板簷樑：缺口處斷開 */
      let x=0;
      for(const [a,b] of [...tops.map(h=>[h.x0,h.x1]).sort((m,n)=>m[0]-n[0]),[width,width]]){
        if(a>x)s.add.tileSprite((x+a)/2,24,a-x,48,"p93-trim").setDepth(2.1).setTileScale(.5,.5);
        x=b;
      }
    }
    for(const def of data.steps||[])st.steps.push(this.buildStep(room,def));
    EdgeWall.attach(room,width); /* 走不出去的那一側砌牆（edge-wall.js） */
    this.boatThings(room,st.boats);
    const world=s.physics.world;
    st.world=world;st.onStep=dt=>this.step(room,dt);
    world.on("worldstep",st.onStep);
    return st;
  },
  detach(room){
    const st=room?.passage;if(!st||st.dead)return;
    st.dead=true;st.world?.off("worldstep",st.onStep);
    if(st.sailing)this.stopBoat(room);
    this.dropPerch(room);
  },
  /* 單向踏面：只從上方承接。zone 放進 s.arenaPlatforms，換房時引擎一起清 */
  ledgeZone(room,x1,x2,top,isOn){
    const s=room.s,zone=s.add.zone((x1+x2)/2,top+11,x2-x1,22);
    s.physics.add.existing(zone,true);
    (s.arenaPlatforms||(s.arenaPlatforms=[])).push(zone);
    const col=s.physics.add.collider(s.hero,zone,null,()=>(!isOn||isOn())&&s.platformFromAbove(top),s);
    (s.platformColliders||(s.platformColliders=[])).push(col);
    return {zone,col};
  },
  buildHole(room,op){
    const s=room.s,[x0,x1]=this.range(op),y=this.y(op),up=op.dir==="up",cx=op.x;
    const H={op,x0,x1,y,up,shut:false,why:"",lid:null,grate:[],cage:null,flight:op.pass==="flight",armed:false,upHit:0};
    if(H.flight){
      this.mouth(s,H);
      H.grate=this.grate(room,cx,this.seam(op)+(up?-22:22),x1-x0);
      H.shut=!!this.barred(room,op); /* 口子永遠看得到；機關沒開才蓋鐵柵（型態不對不算關） */
      if(!H.shut)for(const g of H.grate)g.setVisible(false);
      return H;
    }
    if(up){
      /* 頂口：往上漸亮的洞，兩側斷面，斜斜透下一道光 */
      const g=s.add.graphics().setDepth(1.9),tint=op.light??0xbfd0ff;
      g.fillStyle(0x0b1020,1).fillRect(x0,0,x1-x0,24);
      g.fillGradientStyle(0x0b1020,0x0b1020,0x0b1020,0x0b1020,1,1,0,0).fillRect(x0,24,x1-x0,26);
      this.lining(s,x0,x1,0,30,2);
      const glow=s.add.graphics().setDepth(2.05).setBlendMode(Phaser.BlendModes.ADD),mid=(x0+x1)/2;
      for(const [l,rr,from,to] of [[x0+8,mid,0,.3],[mid,x1-8,.3,0]])glow.fillGradientStyle(tint,tint,tint,tint,from,to,0,0).fillRect(l,0,rr-l,46);
      this.frame(s,"p93-ceil",x0,x1,0,0,2.3);
      s.textures.exists("p93-shaft")&&s.add.image(cx,0,"p93-shaft").setOrigin(125/180,0).setScale(.5).setDepth(2.4)
        .setBlendMode(Phaser.BlendModes.ADD).setAlpha(.22).setTint(tint);
      H.grate=this.grate(room,cx,26,x1-x0);
    }else{
      if(y>=GROUND_Y-1){ /* 地板缺口：底下是深藍紫的樓板夾層，不是致命深坑的黑 */
        const g=s.add.graphics().setDepth(1.9),tint=op.light??0x5f86c8,mid=(x0+x1)/2;
        g.fillGradientStyle(0x05060e,0x05060e,0x101a30,0x101a30,1).fillRect(x0,GROUND_Y,x1-x0,540-GROUND_Y);
        this.lining(s,x0,x1,GROUND_Y,70,2.1);
        const glow=s.add.graphics().setDepth(2).setBlendMode(Phaser.BlendModes.ADD); /* 下面那一房透上來的光 */
        for(const [l,rr,from,to] of [[x0+10,mid,0,.34],[mid,x1-10,.34,0]])glow.fillGradientStyle(tint,tint,tint,tint,0,0,from,to).fillRect(l,GROUND_Y+12,rr-l,58);
        const zone=s.add.zone(cx,GROUND_Y+35,x1-x0,70);
        s.physics.add.existing(zone,true);(s.grounds||(s.grounds=[])).push(zone);H.lid=zone;
      }else{
        if(op.shaft)this.chute(room,x0,x1,y);
        H.lid=this.ledgeZone(room,x0,x1,y).zone;
      }
      if(op.pass==="hole"){
        this.frame(s,"p93-floor",x0,x1,y,15/84,2.4);
        H.grate=this.grate(room,cx,y+5,x1-x0);
      }
    }
    if(op.pass==="ride")H.cage=this.buildCage(room,H);
    H.shut=!!this.why(room,op);
    if(H.cage)this.hideCage(room,H);
    if(H.lid)H.lid.body.enable=(op.pass==="ride"&&!H.hidden)||(op.pass!=="ride"&&H.shut);
    if(!H.shut)for(const g of H.grate)g.setVisible(false);
    return H;
  },
  /* 飛行通道的牆洞：碎石比淨寬多伸出一點，洞心對齊原本的口子。 */
  mouth(s,H){
    const top=this.seam(H.op)-52,w=H.x1-H.x0,tint=H.op.light??0x8fb8ff;
    if(s.textures.exists("p93-breach")){
      const x=(H.x0+H.x1)/2,y=top+28;
      /* 分揀室的舊通風柵只是裝飾，會蓋住同一個飛行口。 */
      s.children.list.find(o=>o.texture?.key==="s-vent"&&o.x===x&&o.y===top+52)?.setVisible(false);
      s.add.image(x,y,"p93-breach").setDisplaySize(w+24,80).setDepth(2.15);
      s.add.image(x,y+(H.up?5:-5),"dress-glow").setDisplaySize(w-30,32).setDepth(2.2)
        .setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setAlpha(.14);
      return;
    }
    const g=s.add.graphics().setDepth(2.15);
    g.fillStyle(0x070b18,.92).fillRoundedRect(H.x0,top,w,56,14);
    g.lineStyle(9,0x3a3f55,1).strokeRoundedRect(H.x0,top,w,56,14);
    g.lineStyle(2,0xc6ccf0,.75).strokeRoundedRect(H.x0-4,top-4,w+8,64,16);
    const glow=s.add.graphics().setDepth(2.2).setBlendMode(Phaser.BlendModes.ADD);
    glow.fillGradientStyle(tint,tint,tint,tint,H.up?0:.3,H.up?0:.3,H.up?.3:0,H.up?.3:0).fillRect(H.x0+10,top+6,w-20,44);
  },
  /* 樓板的切面：缺口左右各露一條石磚，看得出樓板有厚度 */
  lining(s,x0,x1,y,h,depth){
    const t=s.textures.exists("raw-floor");
    for(const side of [0,1]){
      const x=side?x1-7:x0+7;
      if(t)s.add.tileSprite(x,y+h/2,14,h,"raw-floor").setTileScale(.34,.34).setTint(0x7f8aa6).setDepth(depth);
      const g=s.add.graphics().setDepth(depth+.01),L=x-7;
      g.fillGradientStyle(0x03040a,0x03040a,0x03040a,0x03040a,side?.85:.1,side?.1:.85,side?.85:.1,side?.1:.85).fillRect(L,y,14,h);
    }
  },
  /* 缺口兩側的斷面：圖中間留 150 的洞，拆成左右半張貼到實際缺口的兩邊 */
  frame(s,key,x0,x1,y,oy,depth){
    if(!s.textures.exists(key))return;
    for(const half of [0,1]){
      const im=s.add.image(half?x1-75:x0+75,y,key).setOrigin(.5,oy).setScale(.5).setDepth(depth);
      im.setCrop(half?im.width/2:0,0,im.width/2,im.height);
    }
  },
  barred(room,op){return this.blocker(room.key,{...op,ability:null},room)},
  /* 兩半鐵柵：解開時往兩側抽開 */
  grate(room,x,y,w){
    const s=room.s,out=[];
    if(s.textures.exists("p93-grate"))for(const half of [0,1]){
      const im=s.add.image(x,y,"p93-grate").setDepth(3.2);
      im.setScale((w+18)/im.width,.5).setCrop(half?im.width/2:0,0,im.width/2,im.height);
      im.setData("home",x);out.push(im);
    }else{
      const g=s.add.rectangle(x,y,w+18,12,0x3a3f55,1).setStrokeStyle(2,0x8d94b8).setDepth(3.2);
      g.setData("home",x);out.push(g);
    }
    return out;
  },
  setShut(room,H,shut){
    const s=room.s,was=H.shut;H.shut=shut;
    if(was===shut)return;
    const dist=(H.x1-H.x0)/2;
    H.grate.forEach((g,i)=>{
      s.tweens.killTweensOf(g);
      const away=g.getData("home")+(H.grate.length>1?(i?dist:-dist):dist);
      if(shut){g.setVisible(true).setAlpha(1);s.tweens.add({targets:g,x:g.getData("home"),duration:220})}
      else s.tweens.add({targets:g,x:away,alpha:0,duration:s.fxReduced?250:320,ease:"Cubic.easeIn",onComplete:()=>g.active&&g.setVisible(false)});
    });
    if(!shut&&H.grate.length)playCue("gate-open");
  },
  /* 塔身的石槽：平台以下兩側是牆，地面上走不進缺口 */
  chute(room,x0,x1,y){
    const s=room.s,h=GROUND_Y-y-4,g=s.add.graphics().setDepth(2.15),sides=[];
    if(s.textures.exists("raw-floor")){ /* 整座石槽是砌出來的：裡面暗、兩側的牆亮一階 */
      s.add.tileSprite((x0+x1)/2,y+4+h/2,x1-x0,h,"raw-floor").setTileScale(.34,.34).setTint(0x66718f).setDepth(2.1);
      for(const x of [x0-11,x1+11])sides.push(s.add.tileSprite(x,y+4+h/2,22,h,"raw-floor").setTileScale(.34,.34).setTint(0xd4dbec).setDepth(2.2));
    }else{g.fillStyle(0x12141f,1).fillRect(x0,y+4,x1-x0,h);for(const x of [x0-22,x1])g.fillStyle(0x3a3f55,1).fillRect(x,y+4,22,h);sides.push(...[0,1].map(()=>({o:g,top:y+4,bottom:GROUND_Y})))}
    g.fillGradientStyle(0x04050b,0x04050b,0x04050b,0x04050b,.1,.1,.62,.62).fillRect(x0,y+4,x1-x0,h);
    const edge=s.add.graphics().setDepth(2.25);
    edge.fillGradientStyle(0x000000,0x000000,0x000000,0x000000,.6,0,.6,0).fillRect(x0,y+4,30,h);
    edge.fillGradientStyle(0x000000,0x000000,0x000000,0x000000,0,.6,0,.6).fillRect(x1-30,y+4,30,h);
    edge.lineStyle(2,0xc2cbe0,.35).lineBetween(x0-22,y+4,x0-22,GROUND_Y);edge.lineBetween(x1+22,y+4,x1+22,GROUND_Y);
    for(const [i,x] of [x0-10,x1+10].entries())room.walls?.push({x,half:10,solid:true,art:sides[i],msg:()=>"石槽的牆太滑，只能從上面落下去。",on:()=>s.hero.body.bottom>y+30});
  },
  /* ---------- 跳台 ---------- */
  stepArt(s,x1,x2,top,mat){
    const key="p93-step-"+mat,w=x2-x1,out=[];
    if(s.textures.exists(key)){
      const n=Math.max(1,Math.ceil(w/230)),seg=w/n;
      for(let i=0;i<n;i++){
        const im=s.add.image(x1+seg*(i+.5),top,key).setOrigin(.5,4/72).setDepth(3);
        im.setDisplaySize(seg*192/172,72);out.push(im);
      }
      return out;
    }
    const g=s.add.graphics().setDepth(3),bone=mat==="bone";
    g.fillStyle(bone?0x7d8f92:0x6c7298,1).fillRoundedRect(x1,top,w,18,4);
    g.fillStyle(bone?0x49595f:0x3e4368,1);
    for(const x of [x1+18,x2-18])g.fillTriangle(x-16,top+18,x+16,top+18,x,top+52);
    g.lineStyle(2,bone?0xd8e2d4:0xc6ccf0,.8).lineBetween(x1+3,top+2,x2-3,top+2);
    return [g];
  },
  stepOn(room,def){
    const w=def.when;
    return w===undefined?true:typeof w==="function"?!!w(room):this.opened(room,w);
  },
  buildStep(room,def){
    const s=room.s,step={def,on:false,art:[],slot:null,ledge:{x1:def.x1,x2:def.x2,top:def.top,passage:true}};
    step.zone=this.ledgeZone(room,def.x1,def.x2,def.top,()=>step.on).zone;
    step.zone.body.enable=false;
    if(def.when!==undefined&&s.textures.exists("p93-slot")){
      step.slot=s.add.image((def.x1+def.x2)/2,def.top,"p93-slot").setOrigin(.5,4/40).setDepth(2.2);
      step.slot.setDisplaySize((def.x2-def.x1)*192/172,40);
    }
    step.art=this.stepArt(s,def.x1,def.x2,def.top,def.mat||"stone");
    for(const a of step.art)a.setVisible(false);
    if(this.stepOn(room,def))this.setStep(room,step,true,0);
    return step;
  },
  setStep(room,step,on,delay){
    const s=room.s;step.on=on;
    const live=()=>{
      if(!step.on||room.passage?.dead)return;
      step.zone.body.enable=true;
      if(!s.ledges.includes(step.ledge))s.ledges.push(step.ledge);
    };
    for(const a of step.art){s.tweens.killTweensOf(a);a.setVisible(on)}
    step.slot?.setVisible(!on);
    if(!on){
      step.zone.body.enable=false;
      const i=s.ledges.indexOf(step.ledge);if(i>=0)s.ledges.splice(i,1);
      return;
    }
    if(!delay){live();return}
    const calm=s.fxReduced;
    for(const a of step.art){
      const y=a.y;a.setAlpha(0);a.y=y+(calm?0:18);
      s.tweens.add({targets:a,alpha:1,y,delay:calm?0:delay,duration:calm?250:220,ease:calm?"Linear":"Back.easeOut"});
    }
    room.later?.(calm?250:delay+220,()=>{
      live();
      if(!calm){s.fxDust?.((step.def.x1+step.def.x2)/2,step.def.top+6,.8,.6);playCue("prop-stamp",.8+delay/1000)}
    })??live();
  },
  /* ---------- 升降籠 ---------- */
  /* show：台子還沒升起之類的時候，籠子先不出現，也不能踩 */
  hideCage(room,H){
    H.hidden=!!H.op.show&&!H.op.show(room);
    H.cage.box.setVisible(!H.hidden);H.cage.plate.setVisible(!H.hidden&&!!this.why(room,H.op));
    if(H.op.show&&H.lid&&!room.passage?.riding)H.lid.body.enable=!H.hidden;
  },
  buildCage(room,H){
    const s=room.s,w=H.x1-H.x0,c=s.add.container(H.op.x,H.y).setDepth(3.4);
    if(s.textures.exists("p93-cage"))c.add(s.add.image(0,0,"p93-cage").setOrigin(.5,.9).setScale(.5*w/PASSAGE.width,.5*Math.max(.82,Math.min(1,w/PASSAGE.width))));
    else if(s.textures.exists("c1-lift")&&s.textures.exists("c1-lift-chain")){
      for(const x of [-w/2+10,w/2-10])c.add(s.add.tileSprite(x,4,28,620,"c1-lift-chain").setOrigin(.5,1).setTileScale(.35,.35).setAlpha(.9));
      c.add(s.add.image(0,-5,"c1-lift").setOrigin(.5,.05).setDisplaySize(w+22,42));
    }else{
      const g=s.add.graphics();
      g.lineStyle(5,0x2a2e48,1).lineBetween(0,-600,0,-150);
      g.fillStyle(0x5a3d28,1).fillRect(-w/2+6,-2,w-12,14);
      g.lineStyle(3,0xc9a86a,1).strokeRect(-w/2+6,-2,w-12,14);
      for(const x of [-w/2+8,w/2-12]){g.fillStyle(0x4a5074,1).fillRect(x,-150,5,150)}
      g.fillStyle(0x4a5074,1).fillRect(-w/2+6,-158,w-12,10);
      g.lineStyle(2,0x8d94b8,.9).strokeRect(-w/2+6,-158,w-12,10);
      c.add(g);
    }
    /* 沒開放：鐵板蓋住，籠子不動 */
    let plate;
    if(s.textures.exists("p93-grate")){plate=s.add.image(H.op.x,H.y+3,"p93-grate").setDepth(3.6);plate.setScale((w+8)/plate.width,.5)}
    else{
      plate=s.add.graphics().setDepth(3.6);
      plate.fillStyle(0x3a3f55,1).fillRect(H.x0,H.y-4,w,14);plate.lineStyle(2,0x8d94b8,1).strokeRect(H.x0,H.y-4,w,14);
    }
    return {box:c,plate,armed:false,stand:0,H};
  },
  cageAt(room,C,offset){
    C.box.y=C.H.y+offset;
    const s=room.s,b=s.hero.body;
    /* 人和碰撞框一起對到籠底：Arcade 可能還留著上一房或上一格的位移，不同步人會浮起來或沉下去。 */
    s.hero.setPosition(C.H.op.x,C.H.y+offset);s.syncHeroBody();room.lastX=C.H.op.x;
    b.setVelocity(0,0);b.blocked.down=true;
  },
  rideStart(room,C,from,to,mode){
    const st=room.passage,s=room.s;
    st.riding={C,from,to,mode,t:0,phase:room.phase,moves:s.hero.body.moves};
    room.halt?.();room.phase="scene";
    if(C.H.lid)C.H.lid.body.enable=false;
    s.hero.body.setAllowGravity(false);
    if(C.H.op.stopOnly)s.hero.body.moves=false;
    s.hero.setPosition(C.H.op.x,C.H.y+from);s.hero.setVelocity(0,0);s.syncHeroBody();room.lastX=C.H.op.x;
    C.box.y=C.H.y+from;
    playCue("prop-stamp",.7);
  },
  rideStep(room,ms){
    const st=room.passage,r=st.riding,s=room.s,C=r.C,H=C.H;
    r.t+=ms;
    if(r.mode!=="arrive"&&s.time.now<s.hurtUntil)r.t=Math.min(r.t,PASSAGE.ride*.7); /* 擊退硬直中不換房：停在半途等 */
    const k=Math.min(1,r.t/(r.dur||PASSAGE.ride)),e=k*k*(3-2*k),offset=r.from+(r.to-r.from)*e;
    this.cageAt(room,C,offset);
    const done=r.mode==="arrive"?k>=1:k>=.75;
    if(!done)return;
    st.riding=null;s.hero.body.setAllowGravity(true);
    if(H.op.stopOnly)s.hero.body.moves=r.moves;
    room.phase=r.phase==="scene"?(room.puzzleOpen?"puzzle":"explore"):r.phase;
    if(r.mode==="arrive"){
      this.cageAt(room,C,0);if(H.lid)H.lid.body.enable=true;C.armed=false;C.stand=0;return;
    }
    if(!Zones.edgeGo(room,H.op.to,H.op.dir,H.op))this.restore(room); /* 換房被擋下 */
  },
  /* 升降籠抵達：籠子跟著捲動一起進站，交還操作時一定已經停好 */
  dock(room){
    if(!room.s.hero?.body)return; /* 捲動途中場景被重開 */
    const trip=room.passage?.sailing;
    if(trip?.mode==="arrive"){this.stopBoat(room,true);return}
    const r=room.passage?.riding;
    if(r?.mode!=="arrive")return;
    r.t=r.dur||PASSAGE.ride;this.rideStep(room,0);
    room.s.syncHeroBody(); /* 發車定位和到站落在同一格時，免得物理結算把這段位移再加一次、人浮在籠子上方 */
  },
  /* ---------- 渡船 ---------- */
  buildBoat(room,op){
    const s=room.s,[x0,x1]=this.range(op),y=GROUND_Y;
    const box=s.add.container(op.x,y).setDepth(4.1);
    const sprite=this.img(s,"p93-boat",0,0,.5,45/64);
    if(sprite)box.add(sprite.setFlipX(op.dir==="left"));
    else box.add(s.add.rectangle(0,11,x1-x0,22,0x523b3b).setStrokeStyle(2,0xc3986d));
    /* 船停在石岸切出來的水道裡：水要不透明，才不會像一塊半透明方框蓋在石磚上。走道照樣連通。 */
    const quay=s.add.graphics().setDepth(4),L=x0-8,R=x1+8,H=90;
    quay.fillStyle(0x05070f,1).fillRect(L-5,y+1,R-L+10,H);
    quay.fillGradientStyle(0x1d4a63,0x1d4a63,0x060d1c,0x060d1c,1).fillRect(L,y+7,R-L,H);
    quay.fillGradientStyle(0x04060e,0x04060e,0x04060e,0x04060e,.75,.75,0,0).fillRect(L,y+7,R-L,16); /* 船底的影子 */
    for(const [x,w] of [[L-9,9],[R,9]]){quay.fillStyle(0x3b4660,1).fillRect(x,y,w,H);quay.fillStyle(0x8fa3c4,.8).fillRect(x,y,w,3);quay.fillStyle(0x05070f,.6).fillRect(x===R?x:x+w-2,y+3,2,H)}
    /* 月光碎在水面上：幾道短波紋慢慢左右晃 */
    [[.24,34,46],[.62,42,58],[.4,54,38],[.78,64,30]].forEach(([k,dy,w],i)=>{
      const wave=s.add.ellipse(L+(R-L)*k,y+dy,w,2.4,i%2?0x7fc4dc:0xb9e2ee,.42).setDepth(4.05);
      if(!s.fxReduced)s.tweens.add({targets:wave,x:wave.x+(i%2?-9:9),scaleX:.7,alpha:.2,duration:1500+i*260,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
    });
    return {op,box,x0,x1,y};
  },
  boardingPose(s,time){
    return s.form==="人"&&!s.autoForm&&!s.carrying&&!s.dash&&!s.cast&&!s.lunge&&
      time>=s.hurtUntil&&time>=s.atkPoseUntil;
  },
  /* v94 船不會踩上去就開：站在甲板上，頭上出現符號，按上（或攻擊）才走 */
  boatThings(room,boats){
    const list=room.things;if(!list)return;
    for(let i=list.length-1;i>=0;i--)if(list[i].type==="boat")list.splice(i,1);
    for(const boat of boats){
      const op=boat.op;
      list.push({id:op.id,type:"boat",x:op.x,base:boat.y,r:(boat.x1-boat.x0)/2-24,def:op,
        mark:()=>this.why(room,op)?"shut":op.fresh?.()?"new":"seen",use:()=>this.takeBoat(room,boat)});
    }
  },
  takeBoat(room,boat){
    const s=room.s,st=room.passage,b=s.hero.body,time=s.time.now,op=boat.op;
    if(!st||st.dead||st.sailing||this.busy(room)||s.dead||time<room.edgeLockUntil||time<s.hurtUntil)return;
    if((!b.blocked.down&&!b.touching.down)||Math.abs(b.bottom-boat.y)>=8)return;
    if(!this.boardingPose(s,time)){if(s.form!=="人")showTip($("tutorialMsg"),"變回人形才能上船。",true);return}
    const why=this.why(room,op);
    if(why){if(op.refuse&&why===op.needMsg)op.refuse(room,why);else showTip($("tutorialMsg"),why,true);return}
    this.startBoat(room,boat,false);
  },
  startBoat(room,boat,arriving){
    const s=room.s,b=s.hero.body,sign=boat.op.dir==="right"?1:-1;
    const cam=s.cameras.main,edge=sign>0?cam.scrollX+cam.width/cam.zoom:cam.scrollX;
    const distance=Math.max(365,(edge-boat.op.x)*sign+125);
    const seat=arriving?0:s.hero.x-boat.op.x;
    const trip=room.passage.sailing={boat,mode:arriving?"arrive":"depart",t:0,seat,
      from:arriving?sign*155:0,to:arriving?0:sign*distance,
      dur:arriving?PASSAGE.hold.normal:s.fxReduced?PASSAGE.sail.calm:PASSAGE.sail.normal,moves:b.moves,phase:room.phase};
    room.halt?.();room.phase="scene";b.moves=false;b.setAllowGravity(false);
    this.boatAt(room,trip,0);
    if(arriving)return;
    showTip($("tutorialMsg"),"跳躍、攻擊或點畫面可略過航程。",true);
    const skip=e=>{
      if(s.sys.isPaused()||(e.type==="keydown"&&(e.repeat||e.ctrlKey||e.metaKey||e.altKey||
        !KeyInput.actionsFor(e.code).some(a=>a==="jump"||a==="attack"))))return;
      e.preventDefault();e.stopImmediatePropagation();trip.t=trip.dur;
    };
    addEventListener("keydown",skip,true);addEventListener("pointerdown",skip,true);
    trip.unbind=()=>{removeEventListener("keydown",skip,true);removeEventListener("pointerdown",skip,true)};
    trip.stopSound=this.sailSound(trip.dur);
  },
  /* 短水聲用帶通噪音，輸出走遊戲原有的靜音總線。 */
  sailSound(ms){
    if(muted)return null;
    const bus=AudioSfx.bus(true);
    if(!bus)return null;
    const {ctx,out}=bus,seconds=ms/1000,buffer=ctx.createBuffer(1,Math.ceil(22050*seconds),22050);
    const samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),now=ctx.currentTime;
    source.buffer=buffer;filter.type="bandpass";filter.frequency.setValueAtTime(680,now);
    filter.frequency.linearRampToValueAtTime(320,now+seconds);filter.Q.value=.7;
    gain.gain.setValueCurveAtTime(new Float32Array([0,.045,.12,.062,.09,.035,0]),now,seconds);
    source.connect(filter).connect(gain).connect(out);
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect()};
    source.start(now);
    return ()=>{if(ctx.currentTime<now+seconds)source.stop()};
  },
  boatAt(room,trip,k){
    const {boat,seat,from,to}=trip,s=room.s,b=s.hero.body,e=k*k*(3-2*k);
    const bob=s.fxReduced?0:Math.sin(k*Math.PI*4)*Math.sin(k*Math.PI)*4;
    boat.box.setPosition(boat.op.x+from+(to-from)*e,boat.y+bob);
    s.hero.setPosition(boat.box.x+seat,boat.box.y);s.hero.setVelocity(0,0);s.syncHeroBody();
    b.blocked.down=true;room.lastX=s.hero.x;
  },
  stopBoat(room,dock=false){
    const st=room.passage,trip=st.sailing,s=room.s;
    if(!trip)return;
    st.sailing=null;
    trip.unbind?.();trip.stopSound?.();trip.cancelLoad?.();
    if(dock){
      trip.from=trip.to=0;this.boatAt(room,trip,1);
      room.safe=this.safeSpot(room,...(trip.boat.op.land||[trip.boat.op.x]));
    }
    if(s.hero?.body){s.hero.body.moves=trip.moves;s.hero.body.setAllowGravity(!s.flying)}
    room.phase=trip.phase;
  },
  boatStep(room,ms){
    const trip=room.passage.sailing,s=room.s,op=trip.boat.op;
    const why=trip.mode==="depart"&&this.why(room,op);
    if(s.dead||why){this.restore(room);this.say(room,why,s.time.now);return}
    const k=Math.min(1,(trip.t+=ms)/trip.dur);
    this.boatAt(room,trip,k);
    if(k<1)return;
    if(trip.mode==="arrive"){this.dock(room);return}
    trip.mode="load";trip.unbind?.();trip.unbind=null;trip.stopSound?.();trip.stopSound=null;
    if(!Zones.edgeGo(room,op.to,op.dir,op))this.restore(room);
  },
  /* ---------- 左右出口：拱框、鐵柵（barrier.js）、跨區名 ---------- */
  buildSide(room,st,op,width){
    const s=room.s,right=op.dir==="right",y=this.y(op),zone=Castle.zoneOf(op.to);
    if(op.arch!==false){
      const key=/^ch1/.test(room.zoneId)?"p93-arch-crypt":"p93-arch",scale=y<GROUND_Y-120?.36:.5;
      /* 半截石拱：柱子貼在畫面邊、拱往房內彎 */
      if(s.textures.exists(key))s.add.image(right?width+6:-6,y+2,key).setOrigin(right?126/128:2/128,319/320).setFlipX(right).setScale(scale).setDepth(8);
    }
    this.barrier(room,st,op,width); /* 擋著的時候要看得到：落下的鐵柵（barrier.js） */
    if(zone&&zone!==room.zoneId){ /* 只有跨大區的路口，走近才淡入區名 */
      const high=y<GROUND_Y-120,t=s.add.text(right?width-(high?270:120):(high?270:120),high?y-60:y-190, /* 高處的出口：字放在拱門內側，不壓到上方按鈕與小地圖 */
        Castle.zone(zone)?.name||"",{fontFamily:FLOAT_FONT,fontSize:"22px",color:"#e8ecff",stroke:"#120a1c",strokeThickness:5}).setOrigin(.5).setDepth(9.35).setAlpha(0);
      st.names.push({t,x:right?width:0,y});
    }
  },
  /* ---------- 每一格 ---------- */
  say(room,text,time){
    const st=room.passage;
    if(!text||time-st.toldAt<1200)return;
    st.toldAt=time;showTip($("tutorialMsg"),text,true);
  },
  busy:room=>QuestUi.open||room.busy||room.phase==="scene",
  /* 由 checkEdge 開頭呼叫（每個畫面格）。回傳 true＝這一格已經換房 */
  tick(room,time,dt){
    const st=room.passage,s=room.s,b=s.hero?.body;
    if(!st||st.dead||!b)return false;
    if(st.sailing){
      this.clearHits(room);
      if(st.sailing.mode==="load"){
        const why=this.why(room,st.sailing.boat.op);
        if(why){this.restore(room);this.say(room,why,time)}
      }
      return true;
    }
    const x=s.hero.x,foot=b.bottom;
    const locked=time<s.hurtUntil; /* 擊退硬直中：缺口接住人、口子和籠子都不走 */
    for(const H of st.holes){
      H.why=this.why(room,H.op);
      if(H.cage){this.hideCage(room,H);continue}
      const shut=H.flight?!!this.barred(room,H.op):!!H.why;
      /* 講話、演出中不改開合：解開的那一下鐵柵要讓人看得到 */
      if(shut!==H.shut&&!QuestUi.open)this.setShut(room,H,shut);
      if(H.lid)H.lid.body.enable=(H.shut||locked)&&!(x>H.x0&&x<H.x1&&foot>H.y+14);
    }
    for(const side of st.sides)this.barrierStep(room,side);
    let order=0;
    if(!QuestUi.open)for(const step of [...st.steps].sort((m,n)=>n.def.top-m.def.top)){
      const on=this.stepOn(room,step.def);
      if(on!==step.on)this.setStep(room,step,on,on?120+180*order++:0);
    }
    for(const n of st.names){
      const want=Math.abs(x-n.x)<260&&Math.abs(foot-n.y)<90?1:0;
      n.t.alpha+=(want-n.t.alpha)*Math.min(1,dt/120);
    }
    const P=st.perch;
    if(P&&P.since!==null&&time-P.since>=PASSAGE.perchMs&&(x+b.halfWidth<P.x0||x-b.halfWidth>P.x1))this.dropPerch(room);
    if(st.riding||this.busy(room)||s.dead){this.clearHits(room);return false}
    for(const H of st.holes){
      const hitAt=H.upHit;H.upHit=0;
      const inside=x>H.x0&&x<H.x1;
      const now=s.time.now,nearUp=!!hitAt&&now>=hitAt&&now-hitAt<=Math.max(dt,50)+5&&Math.abs(x-H.op.x)<=(H.x1-H.x0)/2+32&&foot<=PASSAGE.seam+90;
      if(H.cage){if(!H.hidden&&this.board(room,H,time,dt))return true;continue}
      if(H.flight){if(this.fly(room,H,time,inside))return true;continue}
      if((!inside&&!(H.up&&nearUp))||time<room.edgeLockUntil)continue;
      if(H.up){
        if(H.shut){if(foot<=PASSAGE.seam+20)this.say(room,H.why,time);continue}
        if(!locked&&(nearUp||foot<=PASSAGE.seam&&b.velocity.y<=0))return Zones.edgeGo(room,H.op.to,H.op.dir,H.op);
      }else if(foot>H.y+PASSAGE.fall&&b.velocity.y>=-1){
        if(locked){this.restore(room);return false} /* 挨打時已經掉過了頭：送回安全的地方 */
        if(!H.why&&Zones.edgeGo(room,H.op.to,H.op.dir,H.op))return true;
        this.say(room,H.why,time);this.restore(room); /* 掉到一半被關掉 */
      }
    }
    return false;
  },
  /* 飛行通道：只有指定型態飛進口子才算。剛進房、剛被擋下都要先離開口子一段才重新待命 */
  fly(room,H,time,inside){
    const s=room.s,b=s.hero.body,foot=b.bottom,line=this.seam(H.op),up=H.up;
    if(!inside||(up?foot>line+PASSAGE.rearm:foot<line-PASSAGE.rearm)){H.armed=true;return false}
    if(!H.armed||!s.flying||(up?foot>line:foot<line)||time<room.edgeLockUntil||time<s.hurtUntil)return false;
    const vy=b.velocity.y,going=up?vy<-20||KeyInput.isDown("jump")||KeyInput.isDown("door")||BattleInput.jump||BattleInput.axisY<-.45
      :vy>20||KeyInput.isDown("down")||BattleInput.axisY>.45;
    if(!going)return false;
    if(H.why){H.armed=false;this.say(room,H.why,time);return false}
    H.armed=false;
    return Zones.edgeGo(room,H.op.to,H.op.dir,H.op);
  },
  boardMs(s,op){
    if(!op.stopOnly)return PASSAGE.board;
    const h=s.hero,near=s.mobs?.getChildren().some(m=>m.active&&m.visible&&m.body?.enable&&!m.getData("dead")&&!m.getData("practice")&&
      Math.abs(m.x-h.x)<PASSAGE.foeNear&&Math.abs(m.body.bottom-h.body.bottom)<140);
    return op.dwell||(near?PASSAGE.boardFoe:PASSAGE.boardWalk)}, /* dwell：解謎房裡的籠子，站著想題目時不會被載走 */
  board(room,H,time,dt){
    const s=room.s,b=s.hero.body,C=H.cage,x=s.hero.x;
    const over=x>H.x0+12&&x<H.x1-12;
    /* 只有走出籠子或跳高離開才重新待命；剛抵達那一格還沒踩實不算離開 */
    if(!over||b.bottom<H.y-24){C.armed=true;C.stand=0;return false}
    /* 主走道上的籠子：衝刺、攻擊或被打到時重新計時，站好停夠久才開；不必走出去再回來。變身衝過來的，先走下來再搭，免得衝完就被載走。 */
    if(H.op.stopOnly&&!this.boardingPose(s,time)){if(s.form!=="人"||s.autoForm)C.armed=false;C.stand=0;return false}
    if(Math.abs(b.bottom-H.y)>=8||!b.blocked.down){C.stand=0;return false}
    if(!C.armed||s.form!=="人"||s.autoForm||s.carrying||time<room.edgeLockUntil||time<s.hurtUntil){C.stand=0;return false}
    const down=H.op.dir==="down";
    const pressed=!H.op.stopOnly&&(down?KeyInput.isDown("down")||BattleInput.axisY>.45:KeyInput.isDown("door")||BattleInput.axisY<-.45);
    C.stand=Math.abs(b.velocity.x)<30&&(!H.op.stopOnly||Math.abs(s.moveAxis())<=.05)?C.stand+dt:0;
    if(C.stand<this.boardMs(s,H.op)&&!pressed)return false;
    if(H.why){C.armed=false;this.say(room,H.why,time);return false}
    this.rideStart(room,C,0,down?150:-280,"depart");
    return false;
  },
  step(room,dt){
    const st=room.passage,s=room.s,b=s.hero?.body;
    if(!st||st.dead||!b)return;
    if(st.sailing){if(st.sailing.mode!=="load")this.boatStep(room,dt*1000);return}
    room.wallStep?.(); /* 守衛房沒有自己的物理步：牆在這裡擋 */
    if(st.riding){this.rideStep(room,dt*1000);return}
    const D=st.drift;
    if(D){ /* 往上進房：往旁邊帶開，落在缺口邊，不掉回去 */
      D.t+=dt;
      const x=b.center.x,held=KeyInput.isDown("left")||KeyInput.isDown("right")||Math.abs(BattleInput.axisX)>.2;
      if(held||D.t>.9||x<D.x0-b.halfWidth-6||x>D.x1+b.halfWidth+6)st.drift=null; /* 整個人離開缺口 */
      else{b.position.x+=D.dir*PASSAGE.drift*dt;b.updateCenter();room.lastX=b.center.x}
    }
    if(!this.busy(room)&&!s.dead){
      const time=s.time.now;
      if(time>=room.edgeLockUntil&&time>=s.hurtUntil){
        const x=b.center.x,foot=b.bottom;
        if(foot<=PASSAGE.seam&&(b.velocity.y<=0||b.blocked.up))for(const H of st.holes)if(H.up&&!H.cage&&!H.flight&&!H.shut&&x>H.x0&&x<H.x1)H.upHit=time||1;
      }
    }
  },
  dropPerch(room){
    const st=room.passage,P=st?.perch;if(!P)return;
    st.perch=null;
    const s=room.s;
    if(P.zone.body)P.zone.body.enable=false;
    if(P.col?.world)s.physics.world?.removeCollider(P.col);
  },
  /* ---------- 抵達：applyCarry 擺好主角後呼叫 ---------- */
  arrive(room,carry,opening){
    const s=room.s,B=this.openings(room.key).find(o=>o.id===opening?.at);
    if(!room.passage||!this.isPass(B))return false;
    const b=s.hero.body;
    /* 資料寫壞的落點（壓在洞上、靠還沒開的石台）不採用 */
    const land=B.land&&this.safeAt(room.key,...B.land)?B.land:this.safeSpot(room,...(B.land||[B.x]));
    room.entry=[...land];room.safe=room.entry;
    if(this.isBoat(B)){
      this.startBoat(room,room.passage.boats.find(boat=>boat.op.id===B.id),true);
      return true;
    }
    if(B.pass==="ride"){
      const H=room.passage.holes.find(h=>h.op.id===B.id);
      this.rideStart(room,H.cage,B.dir==="up"?-260:110,0,"arrive");
      return true;
    }
    /* carry.holeDX＝離開時人偏離缺口中心多少（applyCarry 已經把人搬過了，不能現在才量） */
    const half=(B.w||PASSAGE.width)/2-24,x=B.x+Math.max(-half,Math.min(half,carry.holeDX||0));
    const y=this.y(B);
    b.setAllowGravity(!s.flying);
    if(B.pass==="flight"){ /* 從口子出來：停在口子外緣、還沒待命，離開一段才算 */
      s.hero.setPosition(x,this.seam(B)+(B.dir==="up"?PASSAGE.rearm-12:12-PASSAGE.rearm));
      /* 人從上面掉出口子：接著原本的速度落，不要停一下再掉。飛著的照舊停住（帶著速度會又飛回口子裡） */
      s.hero.setVelocity(0,B.dir==="up"&&!s.flying?Phaser.Math.Clamp(carry.vy,...PASSAGE.fallV):0);
    }else if(B.dir==="down"){ /* 從下面上來 */
      s.hero.setPosition(x,y+12);s.hero.setVelocity(0,Math.min(carry.vy,PASSAGE.riseV));
      const P=this.ledgeZone(room,...this.range(B),y);
      room.passage.perch={...P,x0:this.range(B)[0],x1:this.range(B)[1],since:null};
      room.passage.drift={dir:Math.sign(land[0]-B.x)||1,x0:this.range(B)[0],x1:this.range(B)[1],t:0};
    }else{ /* 從上面落下 */
      s.hero.setPosition(x,PASSAGE.seam+4);s.hero.setVelocity(0,Phaser.Math.Clamp(carry.vy,...PASSAGE.fallV));
    }
    s.syncHeroBody();room.lastX=x;
    s.fallPeakY=s.hero.y;
    return true;
  },
  /* 換房畫面到位：踏板和防折返從這裡起算 */
  landed(room){
    if(!room)return;
    if(room.passage?.perch)room.passage.perch.since=room.s.time.now;
    room.edgeLockUntil=Math.max(room.edgeLockUntil||0,room.s.time.now+CASTLE.edgeNoBackMs);
  },
  /* ---------- 捲動換房 ---------- */
  /* 舊房拍成一張（不含主角、特效、提示、小地圖）。拍不到回傳 false，換房就直接切 */
  snapshot(room,hole){
    const s=room.s,cam=s.cameras.main,seen=[cam.scrollX,cam.scrollY]; /* 回正到一半又換房：照現在看到的拍 */
    this.stopSlide(s);
    try{
      let rt=s.passageRT;
      if(!rt||!rt.scene)rt=s.passageRT=s.add.renderTexture(0,0,1170,540).setOrigin(0).setScrollFactor(0).setDepth(9.95).setVisible(false);
      const skip=new Set([rt,s.hero,s.heroVisual,s.heroShadow,s.bgFore,s.actionFx,s.effortFx,s.knowledgeAura,s.heroMark?.im,
        ...(s.passageSkip||[]),...(s.fxParts||[]).map(p=>p.spr),...(s.fxGhosts||[]).flatMap(g=>[g.spr,g.arm]),...(s.wolfEcho?.spr||[])]);
      /* 換房時用進站的籠子接續動作；快照只留下井道。 */
      const cage=hole?.pass==="ride"&&room.passage?.holes.find(h=>h.op.id===hole.id)?.cage?.box;
      if(cage)skip.add(cage);
      const list=s.children.list.filter(o=>!skip.has(o)&&o.visible&&o.alpha!==0&&(o.renderWebGL||o.renderCanvas)&&o.type!=="Zone"&&o.depth<30&&(o.scrollFactorX!==0||o.depth<5));
      list.sort((a,b)=>a.depth-b.depth);
      rt.clear();rt.camera.setScroll(...seen);
      rt.draw(list);
      rt.setPosition(0,0);
      return {mouth:hole?hole.x-seen[0]:null,cageY:cage?cage.y-seen[1]:null}; /* 缺口與籠底在快照上的位置 */
    }catch(e){console.warn("換房截圖失敗，直接切換",e);s.passageRT?.setVisible(false);return false}
  },
  /* align＝{x:新房缺口的世界座標, screen:舊房那個缺口在螢幕上的位置}：上下換房時兩邊的口要接得起來。
     房間邊緣鏡頭本來到不了的位置，捲動期間暫時讓它超出去（那一塊是底色），到位後再平滑回正 */
  slide(room,dir,align,since){
    const s=room.s,cam=s.cameras.main,rt=s.passageRT;
    const vx=dir==="right"?1:dir==="left"?-1:0,vy=dir==="down"?1:dir==="up"?-1:0;
    if(!rt||!vx&&!vy){this.dock(room);this.landed(room);return}
    const calm=!!s.fxReduced,total=calm?PASSAGE.slide.calm:vx?PASSAGE.slide.x:PASSAGE.slide.y;
    /* since＝確認越界的時刻（素材要等的話，是圖到齊的時刻）。建新房花掉的時間從 hold 扣掉，最少留一格 */
    const from=since??performance.now(),hold=Math.max(0,(calm?PASSAGE.hold.calm:PASSAGE.hold.normal)-(performance.now()-from));
    const ride=room.passage?.riding;
    if(ride?.mode==="arrive")ride.dur=Math.max(1,hold);
    const trip=room.passage?.sailing;
    if(trip?.mode==="arrive")trip.dur=Math.max(1,hold);
    const back=align?(calm?PASSAGE.settle.calm:PASSAGE.settle.y):0;
    /* 新房裡固定或視差的底圖也要跟著滑：位置暫時補上 */
    const lag=s.children.list.filter(o=>o!==rt&&o.depth<5&&(o.scrollFactorX<1||o.scrollFactorY<1)).map(o=>({o,x:o.x,y:o.y}));
    const own=Object.prototype.hasOwnProperty.call(cam,"preRender"),orig=cam.preRender;
    const S=s.passageSlide={t:0,ox:0,oy:0,lx:0,w:align?1:0,progress:0,room,held:true,moving:true,wall:performance.now()};
    const cage=Number.isFinite(align?.cageY)&&ride?.mode==="arrive"?ride.C.box:null;
    const riderArt=cage?[cage,...s.passageSkip,s.heroMark?.im]
      .filter(o=>o&&o!==s.hero).map(o=>({o,y:o.y})):[];
    let painted=false;
    const unpaint=()=>{
      if(!painted)return;
      for(const part of riderArt)part.o.y=part.y;
      painted=false;
    };
    const cageDepth=cage?.depth;
    if(cage){rt.setDepth(9.4);cage.setDepth(9.5);cam.on("postrender",unpaint)}
    const restoreCage=()=>{
      if(!cage)return;
      unpaint();cam.off("postrender",unpaint);
      cage.setDepth(cageDepth);rt.setDepth(9.95);
    };
    /* 對齊缺口時鏡頭停在 align.x-align.screen，回正時從那裡走回房內。照這一次看得到的範圍把房外砌成石牆，不露底色 */
    const beyond=[];
    if(align&&s.textures.exists("raw-floor")){
      const view=cam.width/cam.zoom,at=align.x-align.screen,lo=-(s.padL||0),hi=s.worldW+(s.padR||0);
      for(const [edge,side,need] of [[lo,-1,lo-at],[hi,1,at+view-hi]]){
        if(need<=0)continue;
        const w=need+40; /* 多鋪一點給震動 */
        beyond.push(s.add.tileSprite(edge+side*w/2,270,w,540,"raw-floor").setTileScale(.34,.34).setTint(0x4a5478).setDepth(4.8),
          s.add.rectangle(edge+side*5,270,10,540,0x1a2038).setDepth(4.81));
      }
    }
    const unshift=()=>{cam.scrollX-=S.ax||0;cam.scrollY-=S.ay||0;S.ax=S.ay=0};
    cam.preRender=function(...a){
      this.scrollX-=S.ax||0;this.scrollY-=S.ay||0;
      orig.apply(this,a);
      const normalY=this.scrollY;
      if(align)S.lx=(align.x-this.scrollX-align.screen)*S.w;
      S.ax=S.ox+S.lx;S.ay=S.oy;this.scrollX+=S.ax;this.scrollY+=S.ay;
      /* 房間平移要帶著底圖，對齊上下井口時仍照原本的水平視差取景。 */
      for(const l of lag)if(l.o.scene){l.o.x=l.x-S.ox*(1-l.o.scrollFactorX);l.o.y=l.y-S.ay*(1-l.o.scrollFactorY)}
      if(cage&&S.moving){
        /* 同一個籠底從舊畫面滑到新房停靠點，位移只用於繪圖。 */
        const dockY=ride.C.H.y,startY=align.cageY+normalY-vy*540;
        const dy=dockY+(startY-dockY)*(1-S.progress)-cage.y;
        for(const part of riderArt){part.y=part.o.y;part.o.y+=dy}
        painted=true;
      }
    };
    const apply=k=>{
      S.progress=k;
      const rest=1-k;
      S.ox=-vx*1170*rest;S.oy=-vy*540*rest;
      rt.setPosition(-vx*1170*k,-vy*540*k);
    };
    const release=()=>{if(S.held){S.held=false;this.dock(room);s.physics.world?.resume();S.ready=performance.now()-from}};
    const arrived=()=>{
      S.moving=false;apply(1);S.ox=S.oy=0;rt.setVisible(false);restoreCage();release();
      const stat=CastleRun.stats?.at(-1);if(stat){stat.ready=S.ready;stat.done=performance.now()-from}
      this.landed(room);
    };
    const update=(_,delta)=>{
      unshift(); /* 鏡頭跟隨要照沒偏移的位置算，不然每一格都多拉一點 */
      S.t+=Math.min(delta,50);
      if(S.held&&room.passage?.riding?.mode==="arrive")this.rideStep(room,Math.min(delta,50)); /* 世界暫停中，籠子跟著捲動進站 */
      if(S.held&&room.passage?.sailing?.mode==="arrive")this.boatStep(room,Math.min(delta,50));
      if(S.moving){
        const k=Math.min(1,S.t/total);
        apply(k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2);
        if(S.t>=hold||performance.now()-S.wall>=hold)release(); /* 掉格時 delta 有上限，照實際時間交還 */
        if(k>=1)arrived();
      }
      if(!S.moving){
        const k=back?Math.min(1,(S.t-total)/back):1;
        S.w=align?1-k*k*(3-2*k):0;
        if(k>=1)S.end();
      }
    };
    S.end=()=>{
      if(s.passageSlide!==S)return;
      s.passageSlide=null;
      s.events.off("update",update);s.events.off("shutdown",S.end);
      if(S.moving)restoreCage();
      apply(1);S.ox=S.oy=S.lx=0;unshift();
      for(const l of lag)if(l.o.scene){l.o.x=l.x;l.o.y=l.y}
      for(const o of beyond)o.destroy();
      if(own)cam.preRender=orig;else delete cam.preRender;
      rt.setVisible(false);release();
    };
    rt.setVisible(true);apply(0);
    s.physics.world.pause();
    s.events.on("update",update);s.events.once("shutdown",S.end);
  },
  stopSlide(s){s.passageSlide?.end()},
  /* 圖還沒載好：停在舊畫面，超過一下子才亮出小月牙。回傳收掉用的函式 */
  wait(s){
    let moon=null;
    const show=setTimeout(()=>{
      if(!s.sys?.isActive?.()&&!s.sys?.isPaused?.())return;
      moon=s.add.graphics().setScrollFactor(0).setDepth(60);
      moon.fillStyle(0xfff0b8,1).fillCircle(0,0,16);moon.fillStyle(0x141236,1).fillCircle(8,-5,14);
      moon.setPosition(585,56).setName("passage-moon");
      s.tweens.add({targets:moon,alpha:.35,duration:420,yoyo:true,repeat:-1});
    },PASSAGE.moonMs);
    s.physics.world.pause();
    /* 一鍵狼衝只是凍住（取消換房時什麼都不能少）；恢復時把它的計時往後挪掉等待的長度 */
    const since=s.time.now;s.passageWait=true;
    return ()=>{
      clearTimeout(show);if(moon?.scene){s.tweens.killTweensOf(moon);moon.destroy()}s.physics.world?.resume();
      if(!s.passageWait)return;
      s.passageWait=false;
      const af=s.autoForm,gap=s.time.now-since;
      if(!af)return;
      for(const k of ["start","until","last"])if(Number.isFinite(af[k]))af[k]+=gap;
      if(af.tap)af.tap.at+=gap;
      if(af.bounce)af.bounce.at+=gap;
    };
  }
};
