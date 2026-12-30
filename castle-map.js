"use strict";
/* v84 城堡大地圖的畫面：全圖、右上小地圖、霧牆、回音門、探索里程碑。
   資料一律讀 Castle 註冊表（房間方格、開口、歇腳間、回音門、寶箱），這裡不寫死任何一區。
   CASTLE.on=false 時什麼都不換，地圖頁與房間照舊。 */
const CastleMap=(()=>{
  const CW=72,CH=52,PAD=5;                       /* 全圖一格的大小與房間之間的縫 */
  const MW=34,MH=24;                             /* 小地圖一格 */
  const MINI={x:962,y:96,w:188,h:80};            /* 小地圖的格子區（下面一行寫房名），跟 ZONE_MAP 同一塊 */
  const FIT={min:.72,max:1.45,name:9};           /* 打開地圖的自動縮放：房名在螢幕上不小於約 9px */
  const CHAPTER_NAME={pro:"序曲・月下信使驛站",ch1:"第一章・石骨迴廊"};
  const MILESTONE={pro:{50:"c-scout",80:"o12",100:"a-atlas"},ch1:{50:"c-tally",80:"b-cloister",100:"a-ossuary"}};
  const ART={"z-cm-fog":"assets/hd84/fog-wall.webp","z-cm-echo-off":"assets/hd84/echo-gate-off2.webp","z-cm-echo-on":"assets/hd84/echo-gate-on.webp"};
  const ECHO={h:288,gap:140,room:430};          /* 回音門高度（gap 要讓前庭右端的機房小門跟漩渦門之間留得出空）；擺在原房寬右外 gap 處、房間加寬 room：不壓既有物件，鏡頭到底時也不躲在小地圖下 */
  const TINT={"pro-01":"#5276c4",trunk:"#7d66b8","cloud-pier":"#3f93a6"},TINTS=["#8a6fb0","#4f8f7a","#a06a5a","#6a7fa8","#9a8448"];
  const active=()=>typeof CASTLE!=="undefined"&&CASTLE.on&&typeof Castle!=="undefined";
  const esc=v=>htmlText(v);
  const tint=(id,i)=>TINT[id]||TINTS[i%TINTS.length];

  /* ---------- 資料 ---------- */
  const saveOf=id=>Castle.world().zones[id]||{};
  const has=(id,key,v)=>(saveOf(id)[key]||[]).includes(v);
  function currentKey(){
    const q=typeof battleScene!=="undefined"&&battleScene?.mode==="quest"?battleScene.quest:null;
    const key=q?.key||(q?.id==="rest"?battleScene.cfg.back?.room||"rest":"")||Castle.world().room;
    return Castle.roomDef(key)?key:CASTLE.trunkStart;
  }
  /* 探索度與里程碑看「人現在在哪一章」 */
  const chapterOf=key=>Castle.zone(Castle.zoneOf(key))?.chapter||"pro";
  /* 守衛打贏了沒：第 1 章記在各關自己的旗標，序章看點亮與迷途信使 */
  function beatenRoom(z,r){
    if(z.chapter==="ch1"&&typeof Chapter1!=="undefined")return r.kind==="boss"?Chapter1.beaten():Chapter1.cleared(z.id);
    return r.kind==="boss"?S.boss<=0:S.lit.includes(z.stageId||z.id);
  }
  function model(){
    const cw=Castle.world(),cur=currentKey(),rooms={},zones=[],progress=Castle.evalProgress(chapterOf(cur));
    Object.values(Castle.zones).forEach((z,i)=>{
      const open=Castle.isOpen(z.id),save=saveOf(z.id),seen=new Set(save.seen||[]),chests=new Set(save.chests||[]),list=[];
      for(const r of Object.values(z.rooms)){
        if(!r.built)continue;
        const visited=seen.has(r.id)||r.id===cur,guard=r.kind==="guard"||r.kind==="boss"||!!r.bossId;
        const beaten=guard&&beatenRoom(z,r);
        rooms[r.id]={key:r.id,zone:z.id,zoneName:z.name,name:r.name,kind:r.kind,g:r.grid,open,visited,
          chest:visited&&r.chests.some(c=>!chests.has(c)),rest:r.kind==="rest"||!!r.restId,
          echo:r.echoId||"",echoOn:!!r.echoId&&cw.echoes.includes(r.echoId),guard,beaten};
        list.push(rooms[r.id]);
      }
      if(list.length)zones.push({id:z.id,name:z.name,open,color:tint(z.id,i),rooms:list,chapter:z.chapter,...(progress.byZone[z.id]||{explored:0,total:list.length,pct:0})});
    });
    const from={},goal=findGoal(rooms,cur,from);
    return {rooms,zones,cur,progress,goal,goalFrom:from[goal]||""};
  }
  /* 下一個可達目標：從現在的房間往外找最近的「沒去過、機關沒解、守衛沒打」；歇腳間和密室排在最後 */
  function findGoal(rooms,cur,from={}){
    const todo=key=>{
      const r=rooms[key];if(!r)return 0;
      const solve=typeof ZONES!=="undefined"?ZONES.rooms[key]?.solve:null;
      if(solve&&!has(r.zone,"solved",solve))return 2;
      if(r.guard&&!r.beaten)return 2;
      if(!r.visited)return r.kind==="rest"||r.kind==="secret"?1:2;
      return 0;
    };
    const queue=[cur],seen=new Set(queue);let spare="";
    for(let i=0;i<queue.length;i++){
      const key=queue[i],want=todo(key);
      if(want===2)return key;
      if(want===1&&!spare)spare=key;
      for(const op of Castle.openings(key)){
        if(seen.has(op.to))continue;
        if(Passage.passable(op,key)){seen.add(op.to);from[op.to]=key;queue.push(op.to);continue} /* 和換房同一套判定 */
        /* 只差能力、能力道具就在這一間：目標指回這裡，不指到走不到的房 */
        const need=Passage.routeKey(key,op);
        if(need&&!abilityUsable(need)&&ZONES.rooms[key]?.abilityPickup?.key===need&&Passage.reachable(op,key)&&Passage.passable({...op,needRoute:null},key))return key;
      }
    }
    return spare;
  }
  function goalNote(key){
    const def=Castle.roomDef(key),room=typeof ZONES!=="undefined"?ZONES.rooms[key]:null,q=battleScene?.quest;
    let text=def?.nextGoal||"";
    if(!text&&q?.key===key&&typeof q.goal==="function")text=q.goal();
    if(!text&&typeof room?.goal==="string")text=room.goal;
    return String(text||"").replace(/^目標：/,"");
  }
  const roomTitle=r=>r.zoneName+"｜"+r.name;
  /* ---------- 通路分類與狀態（一律問 Passage.passable／Passage.reachable，不寫死房名） ---------- */
  const PASS_RANK={boat:9,ride:8,flight:7,hole:6,guard:5,rest:4,high:3,door:2,edge:1};
  const STATE_RANK={closed:4,form:3,shortcut:2,locked:1,open:0};
  const STATE_TEXT={open:"走得過",locked:"機關未解",shortcut:"捷徑未通",form:"要變身",closed:"老師沒開"};
  const PASS_TEXT={hole:"上下缺口",ride:"升降籠",boat:"船",flight:"飛行通道",high:"高低出口",guard:"守衛門",rest:"歇腳間",door:"門",edge:"通路"};
  const FORM_TEXT={bat:"蝙蝠",mist:"霧",wolf:"狼",airJump:"二段跳"};
  const GY=()=>typeof GROUND_Y==="number"?GROUND_Y:470;
  function opForms(op,fromKey){
    const set=new Set([].concat(op?.ability||[]));
    if(fromKey&&typeof Passage!=="undefined"){
      const rk=Passage.routeKey(fromKey,op);
      if(rk)set.add(rk);
    }
    return [...set].filter(Boolean);
  }
  const isShortcutOp=(op,backOp)=>!!(op?.needShort||op?.short||backOp?.short||/^short-|^cut-/.test(op?.id||""));
  const isHighExit=op=>!!op&&(op.dir==="left"||op.dir==="right")&&op.kind!=="door"&&op.pass!=="boat"&&Number.isFinite(op.y)&&Math.abs(op.y-GY())>=40;
  function classifyPass(op,toRoom,fromRoom){
    if(!op)return "edge";
    if(op.pass==="boat")return "boat";
    if(op.pass==="ride"||op.kind==="lift")return "ride";
    if(op.pass==="flight")return "flight";
    if(op.pass==="hole"||op.kind==="stair"||op.kind==="shaft"||op.kind==="well"||op.kind==="ladder")return "hole";
    if(toRoom?.kind==="rest"||!!toRoom?.restId||fromRoom?.kind==="rest"||!!fromRoom?.restId)return "rest";
    if(op.kind==="door"&&(toRoom?.kind==="guard"||toRoom?.kind==="boss"||!!toRoom?.bossId||fromRoom?.kind==="guard"||fromRoom?.kind==="boss"||!!fromRoom?.bossId))return "guard";
    if(isHighExit(op))return "high";
    if(op.kind==="door")return "door";
    return "edge";
  }
  function evalOpState(op,fromKey,backOp){
    if(!op)return "locked";
    if(Passage.passable(op,fromKey))return "open";
    const reach=Passage.reachable(op,fromKey);
    const toDef=Castle.roomDef(op.to);
    if(!toDef||!toDef.built||!Castle.isOpen(toDef.zone))return "closed";
    const ab=[].concat(op.ability||[]).length>0||op.pass==="flight";
    const rk=Passage.routeKey(fromKey,op);
    const routeLock=!!rk&&typeof abilityUsable==="function"&&!abilityUsable(rk);
    if(ab||(!reach&&!op.arriveOnly)||routeLock)return "form";
    if(isShortcutOp(op,backOp))return "shortcut";
    return "locked";
  }
  function roomInfo(r){
    const bits=[roomTitle(r)];
    if(!r.visited)bits.push("還沒去過");
    if(r.rest)bits.push("有歇腳間");
    if(r.echo&&r.visited)bits.push(r.echoOn?"回音門已啟用":"回音門未啟用");
    if(r.guard)bits.push(r.beaten?"守衛已打贏":"守衛在這裡");
    if(r.chest)bits.push("還有寶箱沒拿");
    if(r.visited){
      const ops=Castle.openings(r.key);
      if(ops.some(o=>o.pass==="boat"))bits.push("有船");
      if(ops.some(o=>o.pass==="ride"))bits.push("有升降籠");
      const fl=new Set();for(const o of ops)if(o.pass==="flight")for(const f of [].concat(o.ability||[]))fl.add(FORM_TEXT[f]||f);
      if(fl.size)bits.push("有飛行通道（"+[...fl].join("、")+"）");
      if(ops.some(o=>o.arriveOnly))bits.push("有只能抵達的口");
      if(ops.some(o=>isShortcutOp(o)&&!Passage.passable(o,r.key)))bits.push("有捷徑未通");
      if(ops.some(o=>!o.arriveOnly&&evalOpState(o,r.key)==="locked"))bits.push("有未解鎖的口");
    }
    return bits.join("　");
  }

  /* 兩間房接在哪一段：回傳 {axis:"v" 左右相鄰／"h" 上下相鄰, at, mid, from}，不相鄰回傳 null */
  function seam(a,b){
    const ov=(p,q,r,s)=>{const lo=Math.max(p,r),hi=Math.min(q,s);return lo<hi?(lo+hi)/2:null};
    let m=ov(a.y,a.y+a.h,b.y,b.y+b.h);
    if(m!==null&&a.x+a.w===b.x)return {axis:"v",at:b.x,mid:m,dir:1};
    if(m!==null&&b.x+b.w===a.x)return {axis:"v",at:a.x,mid:m,dir:-1};
    m=ov(a.x,a.x+a.w,b.x,b.x+b.w);
    if(m!==null&&a.y+a.h===b.y)return {axis:"h",at:b.y,mid:m,dir:1};
    if(m!==null&&b.y+b.h===a.y)return {axis:"h",at:a.y,mid:m,dir:-1};
    return null;
  }
  /* 走過的房間身上每一個開口：兩邊都走過＝通道或走廊；只走過一邊＝缺口或短記號（不洩漏沒去過的地方） */
  function matchBack(fromKey,op,toOps){
    const list=toOps.filter(o=>o.to===fromKey);
    if(!list.length)return null;
    if(op.at){const hit=list.find(o=>o.id===op.at);if(hit)return hit}
    const rev=list.find(o=>o.at&&o.at===op.id);
    return rev||list[0];
  }
  function links(m){
    const out=new Map(),pairCount=new Map();
    const pairKey=(ka,kb,opA,opB)=>{
      const base=[ka,kb].sort().join("|");
      const idA=opA?.id||"",idB=opB?.id||"";
      const sub=ka<=kb?idA+"~"+idB:idB+"~"+idA;
      return {base,key:base+"|"+sub};
    };
    const seenPair=new Set();
    for(const a of Object.values(m.rooms)){
      if(!a.visited)continue;
      for(const op of Castle.openings(a.key)){
        const b=m.rooms[op.to];if(!b)continue;
        const backOp=matchBack(a.key,op,Castle.openings(b.key));
        const pk=pairKey(a.key,b.key,op,backOp);
        if(seenPair.has(pk.key))continue;
        seenPair.add(pk.key);
        const n=(pairCount.get(pk.base)||0)+1;pairCount.set(pk.base,n);
        const id=n===1?pk.base:pk.base+"#"+n;
        const both=b.visited,s=seam(a.g,b.g);
        let from=a,to=b,opF=op,opT=backOp,oneWay=false,arriveOnly=false,arriveEnd="",openDir=0,state="open";
        if(!both){
          /* 只走過 a：不讀 b 的鎖或秘密，避免洩漏沒去過的地方 */
          arriveOnly=!!op.arriveOnly;
          if(arriveOnly)arriveEnd=a.key;
          oneWay=!arriveOnly&&!backOp;
          state=arriveOnly?"locked":evalOpState(op,a.key,backOp);
          if(s&&s.axis==="v"&&op.dir&&(op.dir==="left"||op.dir==="right")){/* 保留方向 */}
        }else{
          const aArr=!!op.arriveOnly,bArr=!!backOp?.arriveOnly;
          if(!backOp){
            oneWay=true;from=a;to=b;opF=op;opT=null;
            state=evalOpState(op,a.key,null);
          }else if(aArr&&!bArr){
            oneWay=true;arriveOnly=true;arriveEnd=a.key;from=b;to=a;opF=backOp;opT=op;
            state=evalOpState(backOp,b.key,op);
          }else if(bArr&&!aArr){
            oneWay=true;arriveOnly=true;arriveEnd=b.key;from=a;to=b;opF=op;opT=backOp;
            state=evalOpState(op,a.key,backOp);
          }else if(aArr&&bArr){
            arriveOnly=true;state="locked";
          }else{
            const passA=Passage.passable(op,a.key),passB=Passage.passable(backOp,b.key);
            const formA=!!(op.ability||op.pass==="flight"||op.needRoute),formB=!!(backOp.ability||backOp.pass==="flight"||backOp.needRoute);
            if(!a.open||!b.open)state="closed";
            else if(passA&&passB)state="open";
            else if((!passA&&formA)||(!passB&&formB)){
              const sA=passA?"open":evalOpState(op,a.key,backOp),sB=passB?"open":evalOpState(backOp,b.key,op);
              state=STATE_RANK[sA]>=STATE_RANK[sB]?sA:sB;
              if(passA)openDir=1;else if(passB)openDir=-1;
            }else if(passA){state="open";openDir=1}
            else if(passB){state="open";openDir=-1}
            else{
              const sA=evalOpState(op,a.key,backOp),sB=evalOpState(backOp,b.key,op);
              state=STATE_RANK[sA]>=STATE_RANK[sB]?sA:sB;
            }
          }
        }
        const pF=classifyPass(opF,to,from),pT=opT&&both?classifyPass(opT,from,to):"edge";
        const passKind=PASS_RANK[pF]>=PASS_RANK[pT]?pF:pT;
        const formSet=new Set(opForms(opF,from.key));
        if(opT&&both)for(const f of opForms(opT,to.key))formSet.add(f);
        const forms=[...formSet];
        const shortcut=isShortcutOp(opF,both?opT:null)||(both&&opT?isShortcutOp(opT,opF):false);
        const high=isHighExit(opF)||(both&&isHighExit(opT));
        const opY=Number.isFinite(opF.y)?opF.y:both&&Number.isFinite(opT?.y)?opT.y:null;
        const realSeam=seam(from.g,to.g);
        out.set(id,{id,a:from,b:to,op:opF,opBack:both?opT:null,oneWay,arriveOnly,arriveEnd,openDir,both,seam:realSeam,passKind,state,forms,shortcut,high,opY,dir:opF.dir||""});
      }
    }
    return [...out.values()];
  }

  /* 目標那間還沒走過、地圖上沒畫：旗子插在通往它的缺口外面（回傳格子座標） */
  function goalSpot(m,list){
    const r=m.rooms[m.goal];if(!r||r.visited)return null;
    const into=list.filter(l=>l.b.key===m.goal&&l.seam),s=(into.find(l=>l.a.key===m.goalFrom)||into[0])?.seam;if(!s)return null;
    return s.axis==="v"?{x:s.at+s.dir*.19,y:s.mid}:{x:s.mid,y:s.at+s.dir*.25};
  }

  /* ---------- 遠距走廊繞行（沿格子間的溝槽走，絕對不穿過房間，交會不相通畫跨橋） ---------- */
  let graphCache={sig:"",g:null};
  function buildGutterGraph(rooms){
    const list=Object.values(rooms);
    let sig="";
    for(const r of list)sig+=`${r.key}:${r.g.x},${r.g.y},${r.g.w},${r.g.h};`;
    if(graphCache.sig===sig&&graphCache.g)return graphCache.g;
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(const r of list){minX=Math.min(minX,r.g.x);maxX=Math.max(maxX,r.g.x+r.g.w);minY=Math.min(minY,r.g.y);maxY=Math.max(maxY,r.g.y+r.g.h)}
    if(!list.length)return null;
    minX-=1;maxX+=1;minY-=1;maxY+=1;
    const W=maxX-minX+1,H=maxY-minY+1;
    const idx=(x,y)=>(y-minY)*W+(x-minX);
    const blockedH=new Uint8Array(W*H),blockedV=new Uint8Array(W*H);
    const seamH=new Uint8Array(W*H),seamV=new Uint8Array(W*H);
    for(const r of list){
      const {x,y,w,h}=r.g;
      for(let gy=y+1;gy<y+h;gy++)for(let gx=x;gx<x+w;gx++)blockedH[idx(gx,gy)]=1;
      for(let gx=x+1;gx<x+w;gx++)for(let gy=y;gy<y+h;gy++)blockedV[idx(gx,gy)]=1;
    }
    /* 記住相鄰房間之間的縫，走廊盡量避開直接壓過門口 */
    for(const r of list){
      for(const op of Castle.openings(r.key)){
        const t=rooms[op.to];if(!t)continue;
        const s=seam(r.g,t.g);if(!s)continue;
        if(s.axis==="v"){const gx=s.at,gy=Math.floor(s.mid);if(gx>=minX&&gx<=maxX&&gy>=minY&&gy<maxY)seamV[idx(gx,gy)]=1}
        else{const gy=s.at,gx=Math.floor(s.mid);if(gy>=minY&&gy<=maxY&&gx>=minX&&gx<maxX)seamH[idx(gx,gy)]=1}
      }
    }
    const g={minX,maxX,minY,maxY,W,H,idx,blockedH,blockedV,seamH,seamV};
    graphCache={sig,g};
    return g;
  }
  function sidePorts(g,dir,want){
    const ports=[],add=(side,x,y,nx,ny)=>ports.push({side,x,y,nx,ny,pref:side===want?0:1});
    const {x,y,w,h}=g;
    if(!dir||dir==="up")for(let i=0;i<=w;i++)add("up",x+i,y,0,-1);
    if(!dir||dir==="down")for(let i=0;i<=w;i++)add("down",x+i,y+h,0,1);
    if(!dir||dir==="left")for(let j=0;j<=h;j++)add("left",x,y+j,-1,0);
    if(!dir||dir==="right")for(let j=0;j<=h;j++)add("right",x+w,y+j,1,0);
    return ports;
  }
  function astarGutter(gr,startPorts,endPorts,usedEdge,usedNode){
    const {minX,maxX,minY,maxY,W,H,idx,blockedH,blockedV,seamH,seamV}=gr;
    const N=W*H*4; /* state = node*4 + dir (0=E,1=W,2=S,3=N) */
    const dist=new Float32Array(N);dist.fill(1e12);
    const prev=new Int32Array(N);prev.fill(-1);
    const closed=new Uint8Array(N);
    const target=new Set();
    let tx=0,ty=0;
    for(const p of endPorts){target.add(idx(p.x,p.y));tx+=p.x*CW;ty+=p.y*CH}
    tx/=endPorts.length||1;ty/=endPorts.length||1;
    const heap=[];
    const push=(s,f)=>{let i=heap.length;heap.push([f,s]);while(i>0){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}};
    const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let i=0;for(;;){let l=i*2+1,r=l+1,m=i;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===i)break;[heap[i],heap[m]]=[heap[m],heap[i]];i=m}}return top};
    const hVal=(x,y)=>(Math.abs(x*CW-tx)+Math.abs(y*CH-ty))*.85;
    const dirMap={right:0,left:1,down:2,up:3};
    for(const p of startPorts){
      const id=idx(p.x,p.y),d=dirMap[p.side]??0,s=id*4+d;
      const c=p.pref*18;
      if(c<dist[s]){dist[s]=c;push(s,c+hVal(p.x,p.y))}
    }
    const DX=[1,-1,0,0],DY=[0,0,1,-1],COST=[CW,CW,CH,CH];
    let bestS=-1,bestD=1e12;
    while(heap.length){
      const [f,s]=pop();
      if(closed[s])continue;
      if(f>bestD)break;
      closed[s]=1;
      const nid=s>>2,dir=s&3;
      const gx=minX+(nid%W),gy=minY+Math.floor(nid/W);
      if(target.has(nid)){
        const ep=endPorts.find(p=>p.x===gx&&p.y===gy);
        const total=dist[s]+(ep?.pref||0)*18;
        if(total<bestD){bestD=total;bestS=s}
        continue;
      }
      for(let nd=0;nd<4;nd++){
        const nx=gx+DX[nd],ny=gy+DY[nd];
        if(nx<minX||nx>maxX||ny<minY||ny>maxY)continue;
        const ex=nd===1?nx:gx,ey=nd===3?ny:gy;
        const eKey=(nd<2?"H:":"V:")+ex+","+ey;
        const eIdx=idx(ex,ey);
        if(nd<2?blockedH[eIdx]:blockedV[eIdx])continue;
        const nnid=idx(nx,ny),ns=nnid*4+nd;
        if(closed[ns])continue;
        const turn=nd===dir?0:16;
        const share=(usedEdge.get(eKey)||0)*34;
        const seamPen=(nd<2?seamH[eIdx]:seamV[eIdx])?24:0;
        const cross=(usedNode.get(nnid)||0)*10;
        const c=dist[s]+COST[nd]+turn+share+seamPen+cross;
        if(c<dist[ns]){dist[ns]=c;prev[ns]=s;push(ns,c+hVal(nx,ny))}
      }
    }
    if(bestS<0)return null;
    const pts=[];
    for(let s=bestS;s>=0;s=prev[s]){
      const nid=s>>2;
      pts.push([minX+(nid%W),minY+Math.floor(nid/W)]);
    }
    pts.reverse();
    return pts;
  }
  /* 幫房間挑出離開溝槽進入房邊的那一小段接頭，剛好停在房間邊線上 */
  function attachStub(g,gx,gy,otherX,otherY){
    const r=rect(g),px=gx*CW,py=gy*CH;
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    /* 若就在房間四個邊線上，往房內拉 PAD 距離接到房邊 */
    const nearL=Math.abs(px-g.x*CW)<1,nearR=Math.abs(px-(g.x+g.w)*CW)<1;
    const nearT=Math.abs(py-g.y*CH)<1,nearB=Math.abs(py-(g.y+g.h)*CH)<1;
    if((nearT||nearB)&&!nearL&&!nearR){
      const y=nearT?r.y:r.y+r.h,x=clamp(px,r.x+6,r.x+r.w-6);
      return [x,y];
    }
    if((nearL||nearR)&&!nearT&&!nearB){
      const x=nearL?r.x:r.x+r.w,y=clamp(py,r.y+6,r.y+r.h-6);
      return [x,y];
    }
    /* 在角落節點：看往下一點方向是水平還是垂直，決定從哪一邊接出 */
    const horiz=Math.abs(otherX-gx)>=Math.abs(otherY-gy);
    if(horiz){
      const x=nearL?r.x:r.x+r.w,y=nearT?r.y+9:r.y+r.h-9;
      return [[x,y],[px,y]];
    }
    const x=nearL?r.x+9:r.x+r.w-9,y=nearT?r.y:r.y+r.h;
    return [[x,y],[x,py]];
  }
  let routeCache={key:"",routes:null};
  function routeFarCorridors(farList,m){
    if(!farList.length)return new Map();
    const gr=buildGutterGraph(m.rooms);
    if(!gr)return new Map();
    const cacheKey=graphCache.sig+"#"+farList.map(l=>`${l.id}:${l.a.key}>${l.b.key}:${l.op?.dir||""}/${l.opBack?.dir||""}`).sort().join("|");
    if(routeCache.key===cacheKey&&routeCache.routes)return routeCache.routes;
    const out=new Map();
    const usedEdge=new Map(),usedNode=new Map();
    /* 排序讓短的、船／主線先走乾淨的路線，結果也固定不飄 */
    const ordered=[...farList].sort((x,y)=>{
      const d=l=>Math.abs((l.a.g.x+l.a.g.w/2)-(l.b.g.x+l.b.g.w/2))+Math.abs((l.a.g.y+l.a.g.h/2)-(l.b.g.y+l.b.g.h/2));
      return d(x)-d(y)||x.id.localeCompare(y.id);
    });
    const rawRoutes=[];
    const edgeUsers=new Map();
    for(const l of ordered){
      const sPorts=sidePorts(l.a.g,null,l.op?.dir),ePorts=sidePorts(l.b.g,null,l.opBack?.dir);
      let gPts=astarGutter(gr,sPorts,ePorts,usedEdge,usedNode);
      if(!gPts||gPts.length<2){
        /* 理論上外圍環繞保證有路；真的找不到才走外框折線 */
        const ax=l.a.g.x+l.a.g.w/2,bx=l.b.g.x+l.b.g.w/2,oy=gr.minY;
        gPts=[[Math.round(ax),l.a.g.y],[Math.round(ax),oy],[Math.round(bx),oy],[Math.round(bx),l.b.g.y]];
      }
      const edges=[];
      for(let i=0;i<gPts.length-1;i++){
        const [x1,y1]=gPts[i],[x2,y2]=gPts[i+1];
        const horiz=y1===y2,k=(horiz?"H:":"V:")+Math.min(x1,x2)+","+Math.min(y1,y2);
        edges.push({k,horiz,x1,y1,x2,y2});
        usedEdge.set(k,(usedEdge.get(k)||0)+1);
        if(!edgeUsers.has(k))edgeUsers.set(k,[]);
        edgeUsers.get(k).push(l.id);
      }
      for(const [x,y] of gPts){const nid=gr.idx(x,y);usedNode.set(nid,(usedNode.get(nid)||0)+1)}
      rawRoutes.push({link:l,gPts,edges});
    }
    /* 同一個溝槽邊若有多條走廊共用，左右／上下各錯開一點（最多 ±2.6px，保證仍在 PAD=5 的縫裡不碰房間） */
    const laneOffset=(k,id)=>{
      const users=edgeUsers.get(k);
      if(!users||users.length<=1)return 0;
      const pos=users.indexOf(id),span=Math.min(5.2,(users.length-1)*2.6);
      return -span/2+(pos/(users.length-1))*span;
    };
    const allSegs=[];
    for(const rr of rawRoutes){
      const {link:l,gPts,edges}=rr;
      const pts=[];
      const [sx,sy]=gPts[0],[nx,ny]=gPts[1];
      const sCap=attachStub(l.a.g,sx,sy,nx,ny);
      if(Array.isArray(sCap[0]))pts.push(...sCap);else pts.push(sCap);
      const segs=[];
      /* 把每條格子邊加上平行車道偏移，轉成正交像素折線 */
      for(let i=0;i<edges.length;i++){
        const e=edges[i],off=laneOffset(e.k,l.id);
        const p1=[e.x1*CW+(e.horiz?0:off),e.y1*CH+(e.horiz?off:0)];
        const p2=[e.x2*CW+(e.horiz?0:off),e.y2*CH+(e.horiz?off:0)];
        if(pts.length){
          const last=pts[pts.length-1];
          if(Math.abs(last[0]-p1[0])>.05&&Math.abs(last[1]-p1[1])>.05)pts.push(e.horiz?[last[0],p1[1]]:[p1[0],last[1]]);
          if(Math.hypot(last[0]-p1[0],last[1]-p1[1])>.05)pts.push(p1);
        }else pts.push(p1);
        pts.push(p2);
        segs.push({id:l.id,horiz:e.horiz,x1:p1[0],y1:p1[1],x2:p2[0],y2:p2[1],len:Math.hypot(p2[0]-p1[0],p2[1]-p1[1]),isGutter:true});
      }
      const [ex,ey]=gPts[gPts.length-1],[px,py]=gPts[gPts.length-2];
      const eCap=attachStub(l.b.g,ex,ey,px,py);
      const eArr=Array.isArray(eCap[0])?eCap.slice().reverse():[eCap];
      for(const p of eArr){
        const last=pts[pts.length-1];
        if(Math.abs(last[0]-p[0])>.05&&Math.abs(last[1]-p[1])>.05)pts.push(Math.abs(last[0]-p[0])>Math.abs(last[1]-p[1])?[p[0],last[1]]:[last[0],p[1]]);
        if(Math.hypot(last[0]-p[0],last[1]-p[1])>.05)pts.push(p);
      }
      /* 合併共線點，SVG 乾淨、找最長直線也準 */
      const clean=[pts[0]];
      for(let i=1;i<pts.length-1;i++){
        const a=clean[clean.length-1],b=pts[i],c=pts[i+1];
        const colX=Math.abs(a[0]-b[0])<.05&&Math.abs(b[0]-c[0])<.05;
        const colY=Math.abs(a[1]-b[1])<.05&&Math.abs(b[1]-c[1])<.05;
        if(!colX&&!colY)clean.push(b);
      }
      clean.push(pts[pts.length-1]);
      let best=null;
      const mergedSegs=[];
      for(let i=0;i<clean.length-1;i++){
        const p=clean[i],q=clean[i+1],len=Math.hypot(q[0]-p[0],q[1]-p[1]);
        const horiz=Math.abs(q[1]-p[1])<.05;
        const seg={id:l.id,horiz,x1:p[0],y1:p[1],x2:q[0],y2:q[1],len};
        mergedSegs.push(seg);allSegs.push(seg);
        if(!best||len>best.len)best=seg;
      }
      const badgePt=best?[(best.x1+best.x2)/2,(best.y1+best.y2)/2]:clean[0];
      const endPrev=clean[clean.length-2],endPt=clean[clean.length-1];
      const endDeg=Math.atan2(endPt[1]-endPrev[1],endPt[0]-endPrev[0])*180/Math.PI;
      const startNext=clean[1],startPt=clean[0];
      const startDeg=Math.atan2(startPt[1]-startNext[1],startPt[0]-startNext[0])*180/Math.PI;
      const f=v=>v.toFixed(1);
      const d=clean.map((p,i)=>(i?"L":"M")+f(p[0])+" "+f(p[1])).join("");
      out.set(l.id,{id:l.id,pts:clean,segs:mergedSegs,d,badgePt,endPt,endDeg,startPt,startDeg,hops:[],crossings:0});
      void segs;
    }
    /* 偵測正交交會但不相通：水平段畫在垂直段上，在交會點挖暗縫並拱一小座跨橋 */
    for(let i=0;i<allSegs.length;i++){
      const s1=allSegs[i];if(!s1.horiz)continue;
      const xMin=Math.min(s1.x1,s1.x2)+4,xMax=Math.max(s1.x1,s1.x2)-4,hy=s1.y1;
      for(let j=0;j<allSegs.length;j++){
        const s2=allSegs[j];if(s2.horiz||s2.id===s1.id)continue;
        const yMin=Math.min(s2.y1,s2.y2)+4,yMax=Math.max(s2.y1,s2.y2)-4,vx=s2.x1;
        if(vx>xMin&&vx<xMax&&hy>yMin&&hy<yMax){
          const r1=out.get(s1.id),r2=out.get(s2.id);
          r1.hops.push({x:vx,y:hy,horiz:true});
          r1.crossings++;r2.crossings++;
        }
      }
    }
    routeCache={key:cacheKey,routes:out};
    return out;
  }
  /* ---------- 全圖（SVG） ---------- */
  const STATE_COLOR={open:"#f0cf7e",locked:"#f08c42",shortcut:"#66c9e0",form:"#c28cff",closed:"#8c98b8"};
  const STATE_DASH={open:"",locked:"4 3",shortcut:"8 3 2 3",form:"2 3",closed:"2 4"};
  /* 小記號（精簡 inline SVG path，不包多餘 <g>，色弱也能靠形狀辨認） */
  function glyph(kind,x,y,col,forms){
    const f=v=>v.toFixed(1),tr=`transform="translate(${f(x)} ${f(y)})"`;
    if(kind==="hole")return `<path ${tr} class="cm-glyph" d="M-3-1L0-4.5 3-1M-3 1L0 4.5 3 1" fill="none" stroke="${col}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    if(kind==="ride")return `<path ${tr} class="cm-glyph" d="M0-5V5M-3.2-3h6.4v6h-6.4z" fill="#0b1128" stroke="${col}" stroke-width="1.2"/>`;
    if(kind==="boat")return `<g ${tr} class="cm-glyph"><path d="M-5-1h10l-2 3.2h-6z" fill="${col}"/><path d="M-5.5 4q2.7-1.6 5.5 0t5.5 0" fill="none" stroke="#8fd8ff" stroke-width="1.2"/></g>`;
    if(kind==="flight"){
      if(forms?.includes("mist")&&!forms?.includes("bat"))return `<path ${tr} class="cm-glyph" d="M-4.5-2.5q2.2-1.6 4.5 0t4.5 0M-4.5 0.5q2.2-1.6 4.5 0t4.5 0M-3.5 3.5q1.8-1.4 3.5 0t3.5 0" fill="none" stroke="${col}" stroke-width="1.3" stroke-linecap="round"/>`;
      return `<path ${tr} class="cm-glyph" d="M0 1.8c-1.8-3.4-4.5-4.4-6-2.4 1.2.4 1.8 1.5 2.4 2.8 1-.6 2.2-.8 3.6-.4 1.4-.4 2.6-.2 3.6.4.6-1.3 1.2-2.4 2.4-2.8-1.5-2-4.2-1-6 2.4z" fill="${col}"/>`;
    }
    if(kind==="high")return `<path ${tr} class="cm-glyph" d="M-4 3h2.8V0h2.8v-3h2.4" fill="none" stroke="${col}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`;
    if(kind==="guard")return `<path ${tr} class="cm-glyph" d="M0-4.8 4-3.2v2.8c0 2.3-1.7 3.8-4 4.8-2.3-1-4-2.5-4-4.8v-2.8z" fill="#b8323e" stroke="${col}" stroke-width="1.1"/>`;
    if(kind==="rest")return `<path ${tr} class="cm-glyph" d="M1-4a3.8 3.8 0 1 0 3.2 5.4 3.2 3.2 0 0 1-3.2-5.4z" fill="#cfe8ff" stroke="#0a1030" stroke-width=".6"/>`;
    if(kind==="door")return `<path ${tr} class="cm-glyph" d="M-3.2 4V-1a3.2 3.2 0 0 1 6.4 0v5z" fill="#182042" stroke="${col}" stroke-width="1.3"/>`;
    return "";
  }
  function stateMark(state,x,y,forms){
    const f=v=>v.toFixed(1),tr=`transform="translate(${f(x)} ${f(y)})"`;
    if(state==="locked")return `<path ${tr} class="cm-stmark" d="M-3.4-1.2h6.8v4.6h-6.8zM-1.8-1.2v-1.2a1.8 1.8 0 0 1 3.6 0v1.2" fill="#f08c42" stroke="#2a1204" stroke-width=".9"/>`;
    if(state==="shortcut")return `<path ${tr} class="cm-stmark" d="M0-4.4 4.4 0 0 4.4-4.4 0z" fill="#071e2b" stroke="#66c9e0" stroke-width="1.4"/>`;
    if(state==="closed")return `<path ${tr} class="cm-stmark" d="M-3.2-3.2 3.2 3.2M3.2-3.2-3.2 3.2" stroke="#b0bddb" stroke-width="1.6" stroke-linecap="round"/>`;
    if(state==="form"){
      if(forms?.includes("mist"))return glyph("flight",x,y,"#d6b3ff",["mist"]);
      if(forms?.includes("wolf"))return `<path ${tr} class="cm-stmark" d="M-3.5 3-3-3.5 0-0.5 3-3.5 3.5 3z" fill="#c28cff" stroke="#1d0d33" stroke-width=".9" stroke-linejoin="round"/>`;
      if(forms?.includes("airJump"))return `<path ${tr} class="cm-stmark" d="M-3.2 0.2L0-3 3.2 0.2M-3.2 3.8L0 .6 3.2 3.8" fill="none" stroke="#d6b3ff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      return glyph("flight",x,y,"#d6b3ff",["bat"]);
    }
    return "";
  }
  const ICON={
    rest:`<path d="M12 3.2a5.6 5.6 0 1 0 5.4 7.1A4.6 4.6 0 0 1 12 3.2z" fill="#cfe8ff" stroke="#0a1030" stroke-width="1.2"/><path d="M4 16.5q4-2.6 8 0t8 0M6 20.5q3-2 6 0t6 0" fill="none" stroke="#7fd0ff" stroke-width="2.2" stroke-linecap="round"/>`,
    "echo-off":`<path d="M5 21V10q0-6 7-8 7 2 7 8v11z" fill="#151a36" stroke="#9aa2bc" stroke-width="2.2" stroke-linejoin="round"/>`,
    "echo-on":`<path d="M5 21V10q0-6 7-8 7 2 7 8v11z" fill="#6a55d8" stroke="#ffe6a0" stroke-width="2.2" stroke-linejoin="round"/><path d="m12 7 1.5 3.6 3.7 1.4-3.7 1.4L12 17l-1.5-3.6L6.8 12l3.7-1.4z" fill="#fff"/>`,
    guard:`<path d="M12 2.5 20 5.5v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10v-6z" fill="#b8323e" stroke="#ffe0a0" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 7v7M12 17v.4" stroke="#fff4d6" stroke-width="2.6" stroke-linecap="round"/>`,
    beaten:`<path d="M12 2.5 20 5.5v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10v-6z" fill="#2f7a55" stroke="#d8ffe4" stroke-width="1.8" stroke-linejoin="round"/><path d="m7.8 12 3 3 5.4-6" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    chest:`<path d="M3 11V9q0-4 5-4h8q5 0 5 4v2z" fill="#c98a2c" stroke="#3a1d08" stroke-width="1.5"/><path d="M3 11h18v8H3z" fill="#e2a83c" stroke="#3a1d08" stroke-width="1.5"/><path d="M10 9.5h4v5h-4z" fill="#fff0b8" stroke="#3a1d08" stroke-width="1.3"/>`,
    goal:`<path d="M6 22V3" stroke="#fff0b8" stroke-width="2.4" stroke-linecap="round"/><path d="M7 3.5q4-2 7 0t6 .5v9q-3 1.6-6 0t-7 .2z" fill="#ff6a4a" stroke="#4a0d08" stroke-width="1.4" stroke-linejoin="round"/>`,
    here:`<circle cx="12" cy="12" r="7" fill="#ffd45a" stroke="#1a1030" stroke-width="2"/><circle cx="12" cy="12" r="2.8" fill="#1a1030"/>`,
    lock:`<path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="#e8edff" stroke-width="2.4"/><rect x="5.5" y="10.5" width="13" height="10" rx="2" fill="#e8edff"/>`
  };
  const icon=(name,x,y,size,cls="")=>`<svg x="${x-size/2}" y="${y-size/2}" width="${size}" height="${size}" viewBox="0 0 24 24" class="cm-icon ${cls}" data-icon="${name}">${ICON[name]}</svg>`;
  const rect=g=>({x:g.x*CW+PAD,y:g.y*CH+PAD,w:g.w*CW-PAD*2,h:g.h*CH-PAD*2});

  function drawRoom(r,m,zone){
    const b=rect(r.g),cx=b.x+b.w/2,cy=b.y+b.h/2,here=r.key===m.cur;
    const short=r.name.split("・").pop(),named=short.length*9.4<=b.w-4;
    const marks=[];
    if(here)marks.push("here");
    if(r.open||here){ /* 沒開放的區只留形狀，上面蓋霧與一塊「尚未開放」 */
    if(r.key===m.goal)marks.push("goal");
    if(r.guard)marks.push(r.beaten?"beaten":"guard");
    if(r.rest)marks.push("rest");
    if(r.echo)marks.push(r.echoOn?"echo-on":"echo-off");
    if(r.chest)marks.push("chest");
    }
    const per=Math.max(1,Math.floor((b.w-2)/17)),rows=Math.ceil(marks.length/per),size=rows>1||per<2?15:17;
    const icons=marks.map((n,i)=>{
      const row=Math.floor(i/per),inRow=Math.min(per,marks.length-row*per),x=cx+(i%per-(inRow-1)/2)*(size+1),y=cy+(row-(rows-1)/2)*size-(named&&rows<2?6:0);
      return (n==="here"?`<circle class="cm-pulse" cx="${x}" cy="${y}" r="11"/>`:"")+icon(n,x,y,n==="here"?size+2:size,n==="goal"?"cm-bob":"");
    }).join("");
    return `<g class="cm-room${here?" is-here":""}" data-room="${r.key}" data-zone="${r.zone}" data-state="visited" tabindex="0" role="img" aria-label="${esc(roomInfo(r))}${here?"　目前位置":""}">
      <rect class="cm-floor" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="4" fill="${zone.color}"/>
      <rect class="cm-inner" x="${b.x+3}" y="${b.y+3}" width="${b.w-6}" height="${b.h-6}" rx="2"/>
      ${named&&rows<2&&(r.open||here)?`<text class="cm-name" style="--max:${((b.w-3)/short.length).toFixed(1)}px" x="${cx}" y="${b.y+b.h-7}">${esc(short)}</text>`:""}${icons}</g>`;
  }
  function linkAttrs(l,kind){
    return `data-link="${l.id}" data-kind="${kind}" data-pass="${l.passKind}" data-state="${l.state}"`
      +(l.oneWay?' data-oneway="1"':"")
      +(l.arriveOnly?' data-arrive-only="1"':"")
      +(l.shortcut?' data-shortcut="1"':"")
      +(l.forms?.length?` data-forms="${l.forms.join(",")}"`:"");
  }
  /* 不相鄰且目的地還沒去過：只在出發房牆邊畫一小段開口記號（不畫走廊、不洩漏目的地位置） */
  function drawFarStub(l,zoneColor){
    const r=rect(l.a.g),col=STATE_COLOR[l.state]||"#e6c478",dash=STATE_DASH[l.state];
    const dir=l.dir||(l.passKind==="boat"?"right":"down");
    let x1,y1,x2,y2,gx,gy;
    if(dir==="left"){x1=r.x;y1=r.y+r.h*.5;x2=r.x-10;y2=y1;gx=r.x-14;gy=y1}
    else if(dir==="right"){x1=r.x+r.w;y1=r.y+r.h*.5;x2=r.x+r.w+10;y2=y1;gx=r.x+r.w+14;gy=y1}
    else if(dir==="up"){x1=r.x+r.w*.5;y1=r.y;x2=x1;y2=r.y-10;gx=x1;gy=r.y-14}
    else{x1=r.x+r.w*.5;y1=r.y+r.h;x2=x1;y2=r.y+r.h+10;gx=x1;gy=r.y+r.h+14}
    const f=v=>v.toFixed(1),st=dash?` stroke-dasharray="${dash}"`:"";
    const mark=l.arriveOnly
      ?`<path class="cm-arrive-cap" d="M${f(x2-(dir==="up"||dir==="down"?5:0))} ${f(y2-(dir==="left"||dir==="right"?5:0))}L${f(x2+(dir==="up"||dir==="down"?5:0))} ${f(y2+(dir==="left"||dir==="right"?5:0))}" stroke="${col}" stroke-width="2.6"/>`
      :l.state!=="open"&&l.passKind==="edge"?stateMark(l.state,gx,gy,l.forms):glyph(l.passKind,gx,gy,col,l.forms);
    const badge=(l.passKind!=="edge"&&l.state!=="open"&&!l.arriveOnly)?stateMark(l.state,gx+(dir==="left"?-9:dir==="right"?9:9),gy,l.forms):"";
    void zoneColor;
    return `<g ${linkAttrs(l,"gap")} class="cm-link cm-state-${l.state}"><path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}" stroke="${col}" stroke-width="2.4" fill="none"${st}/>${mark}${badge}</g>`;
  }
  function drawLink(l,zoneColor,farRoute){
    const {a,b,seam:s,both,oneWay,arriveOnly,state,passKind,forms,high}=l;
    if(!s)return both?drawFar(l,farRoute):drawFarStub(l,zoneColor);
    const X=s.at*(s.axis==="v"?CW:CH);
    /* 高低水平出口：依高度稍微往上靠，避免看起來都一樣高 */
    let M=s.mid*(s.axis==="v"?CH:CW);
    if(s.axis==="v"&&high&&Number.isFinite(l.opY)){
      const lo=Math.max(a.g.y,b.g.y)*CH+PAD+11,hi=Math.min(a.g.y+a.g.h,b.g.y+b.g.h)*CH-PAD-11;
      if(hi>lo){const k=Math.max(0,Math.min(1,(l.opY-120)/(GY()-120)));M=lo+(hi-lo)*k}
    }
    const along=PAD+2,half=8,col=STATE_COLOR[state]||"#e6c478",dash=STATE_DASH[state];
    const xy=(u,v)=>s.axis==="v"?[u,v]:[v,u],jambs=(u1,u2,cls,st="")=>{
      const [x1,y1]=xy(u1,M-half),[x2,y2]=xy(u2,M-half),[x3,y3]=xy(u1,M+half),[x4,y4]=xy(u2,M+half);
      return `<path class="${cls}" d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}M${x3.toFixed(1)} ${y3.toFixed(1)}L${x4.toFixed(1)} ${y4.toFixed(1)}"${st}/>`;
    };
    const box=(u1,u2,cls,fill)=>{const [x1,y1]=xy(u1,M-half),[x2,y2]=xy(u2,M+half);
      return `<rect class="${cls}" x="${Math.min(x1,x2).toFixed(1)}" y="${Math.min(y1,y2).toFixed(1)}" width="${Math.abs(x2-x1).toFixed(1)}" height="${Math.abs(y2-y1).toFixed(1)}" fill="${fill}"/>`};
    const jambStyle=` stroke="${col}"${dash?` stroke-dasharray="${dash}"`:""}`;
    let html="";
    if(both){
      const fill=state==="open"?zoneColor:state==="closed"?"#252c44":state==="form"?"#341e4d":state==="shortcut"?"#103440":"#3d200c";
      html=box(X-along,X+along,"cm-pass",fill)+jambs(X-along,X+along,"cm-jamb",jambStyle);
    }else{ /* 缺口：牆上開了一段，往外伸一小截 */
      const edge=X-s.dir*PAD;
      html=box(edge-s.dir*2.5,edge+s.dir*2.5,"cm-hole",state==="open"?zoneColor:"#1a1e33")+jambs(edge,edge+s.dir*9,"cm-stub",jambStyle);
    }
    const [mx,my]=xy(both?X:X-s.dir*PAD+s.dir*5,M);
    /* 只能抵達的單向口：在抵達端畫平頭封板 */
    if(arriveOnly){
      const endU=both?(l.arriveEnd===a.key?X-s.dir*along:X+s.dir*along):X-s.dir*PAD+s.dir*2;
      const [cx1,cy1]=xy(endU,M-half-1),[cx2,cy2]=xy(endU,M+half+1);
      html+=`<path class="cm-arrive-cap" d="M${cx1.toFixed(1)} ${cy1.toFixed(1)}L${cx2.toFixed(1)} ${cy2.toFixed(1)}" stroke="${col}" stroke-width="2.8"/>`;
    }
    if(oneWay){
      const deg=s.axis==="v"?(s.dir>0?0:180):(s.dir>0?90:270);
      html+=`<path class="cm-oneway" transform="translate(${mx.toFixed(1)} ${my.toFixed(1)}) rotate(${deg})" d="M-5-5.5 5.5 0-5.5 5.5z" fill="${col}"/>`;
    }else if(l.openDir){
      const d=l.openDir*s.dir,deg=s.axis==="v"?(d>0?0:180):(d>0?90:270);
      html+=`<path class="cm-oneway cm-opendir" transform="translate(${mx.toFixed(1)} ${my.toFixed(1)}) rotate(${deg})" d="M-3.5-4 4 0-3.5 4z" fill="${col}"/>`;
    }
    /* 型態與狀態小記號（放在不擋箭頭的位置） */
    if(state!=="open"){
      const [sx,sy]=xy(both?X:X-s.dir*PAD+s.dir*11,M+(oneWay?half-2:0));
      html+=`<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="5.2" fill="#090e26" stroke="${col}" stroke-width=".9"/>`+stateMark(state,sx,sy,forms);
    }else if(passKind!=="edge"&&!oneWay){
      html+=`<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="5.2" fill="#090e26" opacity=".88"/>`+glyph(passKind,mx,my,col,forms);
    }else if(high&&!oneWay){
      html+=`<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="4.8" fill="#090e26" opacity=".88"/>`+glyph("high",mx,my,col,forms);
    }
    return `<g ${linkAttrs(l,both?"pass":"gap")} class="cm-link cm-state-${state}">${html}</g>`;
  }
  function drawFar(l,route){
    if(!route)return "";
    const col=STATE_COLOR[l.state]||"#e6c478",dash=STATE_DASH[l.state],f=v=>v.toFixed(1);
    const st=dash?` stroke-dasharray="${dash}"`:"";
    /* 暗底外框＋走廊細線：交會處才看得清楚誰在上面 */
    let html=`<path class="cm-far-bg" d="${route.d}"/><path class="cm-far" d="${route.d}" stroke="${col}"${st}/>`;
    /* 交會不相通：在水平穿越點挖斷下層並拱一小座橋 */
    for(const h of route.hops){
      html+=`<path class="cm-cross-gap" d="M${f(h.x-5.5)} ${f(h.y)}L${f(h.x+5.5)} ${f(h.y)}"/>`
        +`<path class="cm-cross-hop" d="M${f(h.x-5)} ${f(h.y)}A5 4.2 0 0 1 ${f(h.x+5)} ${f(h.y)}" stroke="${col}"/>`;
    }
    if(l.arriveOnly){
      const [px,py]=l.arriveEnd===l.a.key?route.startPt:route.endPt;
      const deg=(l.arriveEnd===l.a.key?route.startDeg:route.endDeg)+90;
      html+=`<path class="cm-arrive-cap" transform="translate(${f(px)} ${f(py)}) rotate(${f(deg)})" d="M-5 0L5 0" stroke="${col}" stroke-width="2.8"/>`;
    }
    if(l.oneWay){
      const [x2,y2]=route.endPt;
      html+=`<path class="cm-oneway" transform="translate(${f(x2)} ${f(y2)}) rotate(${f(route.endDeg)})" d="M-10-5 0 0-10 5z" fill="${col}"/>`;
    }else if(l.openDir){
      const [px,py]=l.openDir>0?route.endPt:route.startPt;
      const deg=l.openDir>0?route.endDeg:route.startDeg;
      html+=`<path class="cm-oneway cm-opendir" transform="translate(${f(px)} ${f(py)}) rotate(${f(deg)})" d="M-8-4 0 0-8 4z" fill="${col}"/>`;
    }
    /* 走廊最長段放一個清楚的小膠囊記號（不重疊兩個圓圈） */
    if(route.badgePt){
      const [bx,by]=route.badgePt;
      const showTwo=l.state!=="open"&&l.passKind!=="edge"&&l.passKind!=="door"&&l.passKind!=="guard";
      if(showTwo){
        html+=`<rect class="cm-badge" x="${f(bx-13)}" y="${f(by-6.8)}" width="26" height="13.6" rx="6.8" fill="#090e26" stroke="${col}" stroke-width="1.1"/>`
          +stateMark(l.state,bx-6,by,l.forms)+glyph(l.passKind,bx+6,by,col,l.forms);
      }else{
        html+=`<circle class="cm-badge" cx="${f(bx)}" cy="${f(by)}" r="6.8" fill="#090e26" stroke="${col}" stroke-width="1.2"/>`
          +(l.state!=="open"?stateMark(l.state,bx,by,l.forms):glyph(l.passKind==="edge"?"door":l.passKind,bx,by,col,l.forms));
      }
    }
    return `<g ${linkAttrs(l,"far")} data-crossings="${route.crossings}" class="cm-link cm-state-${l.state}">${html}</g>`;
  }
  function drawFog(z,m){
    const boxes=z.rooms.map(r=>rect(r.g));
    /* 字放在離目前位置最近的那間房上：打開地圖就看得到 */
    const c=rect(m.rooms[m.cur]?.g||{x:0,y:0,w:1,h:1}),mid=[c.x+c.w/2,c.y+c.h/2],near=boxes.map(b=>[b.x+b.w/2,b.y+b.h/2]).sort((p,q)=>Math.hypot(p[0]-mid[0],p[1]-mid[1])-Math.hypot(q[0]-mid[0],q[1]-mid[1]))[0];
    const puffs=boxes.map((b,i)=>{
      const n=Math.max(1,Math.round(b.w/56)),m=Math.max(1,Math.round(b.h/44));let out="";
      for(let c=0;c<n;c++)for(let r=0;r<m;r++)out+=`<ellipse class="cm-puff" style="animation-delay:-${(i*7+c*3+r*5)%9}s" cx="${b.x+b.w*(c+.5)/n}" cy="${b.y+b.h*(r+.5)/m}" rx="${b.w/n*.82}" ry="${b.h/m*.9}" fill="url(#cm-mist)"/>`;
      return `<rect class="cm-veil" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="4"/>`+out;
    }).join("");
    return `<g class="cm-fog" data-zone="${z.id}">${puffs}<g class="cm-fog-label"><rect x="${near[0]-31}" y="${near[1]-22}" width="62" height="45" rx="6"/>${icon("lock",near[0],near[1]-11,17)}<text x="${near[0]}" y="${near[1]+8}">${esc(z.name)}</text><text class="cm-shut" x="${near[0]}" y="${near[1]+19}">尚未開放</text></g></g>`;
  }
  function svgBody(m,list,routes){
    const color=id=>m.zones.find(z=>z.id===id)?.color||"#5276c4";
    const seen=Object.values(m.rooms).filter(r=>r.visited),spot=goalSpot(m,list);
    const flag=spot?`<g class="cm-goal-spot" data-goal="${m.goal}"><circle cx="${spot.x*CW}" cy="${spot.y*CH}" r="10"/>${icon("goal",spot.x*CW,spot.y*CH,15,"cm-bob")}</g>`:"";
    const adj=[],far=[];
    for(const l of list)(l.seam?adj:far).push(l);
    return `<defs><radialGradient id="cm-mist"><stop offset="0" stop-color="#cfd9f4" stop-opacity=".62"/><stop offset=".6" stop-color="#a9b7dc" stop-opacity=".34"/><stop offset="1" stop-color="#8ea4d8" stop-opacity="0"/></radialGradient></defs>`
      +`<g class="cm-pan">`
      +far.map(l=>drawLink(l,color(l.a.zone),routes.get(l.id))).join("")
      +seen.map(r=>drawRoom(r,m,{color:color(r.zone)})).join("")
      +adj.map(l=>drawLink(l,color(l.a.zone))).join("")
      +m.zones.filter(z=>!z.open).map(z=>drawFog(z,m)).join("")
      +flag+`</g>`;
  }
  function legendHtml(){
    const sw=inner=>`<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
    const items=[
      ["here","目前位置"],["goal","下一個目標"],["rest","歇腳間"],["echo-on","回音門（已啟用）"],
      ["echo-off","回音門（未啟用）"],["guard","守衛"],["beaten","守衛已打贏"],["chest","寶箱還沒拿"],
      ["lock","尚未開放"]
    ].map(([k,t])=>`<li>${sw(ICON[k])}${t}</li>`);
    const extra=[
      [`<path d="M2 12h20" stroke="#f0cf7e" stroke-width="2.6"/>`,"走得過"],
      [`<path d="M2 12h20" stroke="#f08c42" stroke-width="2.4" stroke-dasharray="4 3"/>${stateMark("locked",12,12)}`,"鎖住（機關未解）"],
      [`<path d="M2 12h20" stroke="#66c9e0" stroke-width="2.4" stroke-dasharray="8 3 2 3"/>${stateMark("shortcut",12,12)}`,"捷徑未通"],
      [`<path d="M2 12h20" stroke="#c28cff" stroke-width="2.4" stroke-dasharray="2 3"/>${stateMark("form",12,12,["bat"])}`,"要變身"],
      [`<path d="M2 12h20" stroke="#8c98b8" stroke-width="2.2" stroke-dasharray="2 4"/>${stateMark("closed",12,12)}`,"老師沒開"],
      [`<path d="M8 3v5M8 16v5" stroke="#e6c478" stroke-width="3"/><path d="M8 8h12M8 16h12" stroke="#e6c478" stroke-width="2" stroke-dasharray="3 3" fill="none"/>`,"沒走過的通路"],
      [glyph("hole",12,12,"#f0cf7e"),"上下缺口"],
      [glyph("ride",12,12,"#f0cf7e"),"升降籠"],
      [glyph("boat",12,12,"#f0cf7e"),"船"],
      [glyph("high",12,12,"#f0cf7e"),"高低出口"],
      [glyph("flight",12,12,"#c28cff",["bat"]),"飛行（蝙蝠）"],
      [glyph("flight",12,12,"#c28cff",["mist"]),"飛行（霧）"],
      [`<path d="M6 5l13 7-13 7z" fill="#ffe694"/>`,"單向通路"],
      [`<path d="M4 12h12" stroke="#f0cf7e" stroke-width="2.4"/><path d="M16 5v14" stroke="#f0cf7e" stroke-width="3"/>`,"只能抵達"],
      [`<path d="M12 3v18" stroke="#66c9e0" stroke-width="2"/><path d="M3 12h4.5M16.5 12H21" stroke="#f0cf7e" stroke-width="2.2"/><path d="M7.5 12A4.5 4.2 0 0 1 16.5 12" fill="none" stroke="#f0cf7e" stroke-width="2.2"/>`,"交會不相通"]
    ].map(([svg,t])=>`<li>${sw(svg)}${t}</li>`);
    return items.concat(extra).join("");
  }
  function ensureStyle(){
    if($("cmV93Style"))return;
    const st=document.createElement("style");st.id="cmV93Style";
    st.textContent=`.cm-far-bg{fill:none;stroke:#080c24;stroke-width:5.4;stroke-linejoin:round;stroke-linecap:round;opacity:.88}
.cm-far{fill:none;stroke-width:2.1;stroke-linejoin:round;stroke-linecap:round;opacity:.95}
.cm-cross-gap{fill:none;stroke:#080c24;stroke-width:6.8;stroke-linecap:butt}
.cm-cross-hop{fill:none;stroke-width:2.1;stroke-linecap:round}
.cm-arrive-cap{fill:none;stroke-linecap:square}
.cm-badge{pointer-events:none}
.cm-glyph,.cm-stmark{pointer-events:none}
#cmInfo{z-index:4}
.cm-ctrl{z-index:5}
#cmLegend{z-index:6;max-height:calc(100% - 112px)}
@media (max-height:520px){
 #cmLegend{grid-template-columns:repeat(3,auto);gap:2px 9px;padding:5px 8px;font-size:11.5px;bottom:48px;max-height:calc(100% - 86px)}
 #cmLegend svg{width:15px;height:15px}
}`;
    document.head.append(st);
  }

  /* ---------- 畫面、拖曳與縮放 ---------- */
  const view={x:0,y:0,z:1,shown:false,box:null,model:null,links:[],routes:new Map(),auto:"",extent:null};
  let ui=null;
  const visible=()=>{const v=$("view-map"),main=$("scr-main");return !!v&&!v.classList.contains("hidden")&&!!main&&!main.classList.contains("hidden")};
  function build(){
    if(ui)return ui;
    ensureStyle();
    const host=$("view-map");if(!host)return null;
    const head=host.querySelector(".map-head"),proof=$("proofOpen");
    const tools=document.createElement("div");tools.className="cm-head";
    tools.innerHTML=`<button type="button" id="cmNotes">課堂筆記</button><button type="button" id="cmBoss" hidden>Boss</button><button type="button" id="cmClose" class="primary">回到探索</button>`;
    head.insertBefore(tools.querySelector("#cmNotes"),proof);head.append(tools.querySelector("#cmBoss"),tools.querySelector("#cmClose"));
    const wrap=document.createElement("div");wrap.id="castleMap";wrap.className="hidden";
    wrap.innerHTML=`<div class="cm-view" id="cmView" tabindex="0" role="application" aria-label="城堡地圖：方向鍵移動，加減鍵縮放，0 回到目前位置">
        <svg id="cmSvg" xmlns="http://www.w3.org/2000/svg"></svg>
        <div class="cm-ctrl"><button type="button" id="cmIn" aria-label="放大">＋</button><button type="button" id="cmOut" aria-label="縮小">－</button><button type="button" id="cmHome">回到目前位置</button><button type="button" id="cmAll">看全部</button><button type="button" id="cmLegendBtn" aria-expanded="false" aria-controls="cmLegend">圖例</button></div>
        <ul id="cmLegend" hidden>${legendHtml()}</ul>
        <p id="cmInfo" role="status"></p>
        ${[["left","◀"],["right","▶"],["up","▲"],["down","▼"]].map(([d,c])=>`<span class="cm-more" data-dir="${d}" aria-hidden="true" hidden>${c}</span>`).join("")}
      </div>
      <aside class="cm-side" id="cmSide" aria-label="探索進度"></aside>`;
    host.insertBefore(wrap,$("map"));
    ui={wrap,view:wrap.querySelector("#cmView"),svg:wrap.querySelector("#cmSvg"),info:wrap.querySelector("#cmInfo"),side:wrap.querySelector("#cmSide"),legend:wrap.querySelector("#cmLegend")};
    $("cmNotes").onclick=()=>{openTools("tools");toolsTab("clues")};
    $("cmBoss").onclick=()=>showBoss();
    $("cmClose").onclick=()=>closeTools();
    $("cmIn").onclick=()=>zoomBy(1.3);
    $("cmOut").onclick=()=>zoomBy(1/1.3);
    $("cmHome").onclick=()=>recenter();
    $("cmAll").onclick=()=>fit(true);
    $("cmLegendBtn").onclick=()=>{ui.legend.hidden=!ui.legend.hidden;$("cmLegendBtn").setAttribute("aria-expanded",String(!ui.legend.hidden))};
    gestures(ui.view);
    new ResizeObserver(()=>{if(visible()&&active()&&view.box){const r=ui.view.getBoundingClientRect();if(!r.width)return;
      if(view.auto)return fit(view.auto==="all");
      view.x+=(r.width-view.box.w)/2;view.y+=(r.height-view.box.h)/2;view.box={w:r.width,h:r.height};apply()}}).observe(ui.view);
    return ui;
  }
  function apply(){
    const pan=ui?.svg.querySelector(".cm-pan");if(!pan||!view.box)return;
    /* 至少留一塊地圖在畫面中央，拖不丟 */
    const rooms=Object.values(view.model.rooms).filter(r=>r.visited||!r.open);
    if(rooms.length){
      const lo=k=>Math.min(...rooms.map(r=>r.g[k])),hi=(k,s)=>Math.max(...rooms.map(r=>r.g[k]+r.g[s]));
      const clamp=(v,size,a,b)=>Math.max(size/2-b*view.z,Math.min(size/2-a*view.z,v));
      view.x=clamp(view.x,view.box.w,lo("x")*CW,hi("x","w")*CW);view.y=clamp(view.y,view.box.h,lo("y")*CH,hi("y","h")*CH);
    }
    pan.setAttribute("transform",`translate(${view.x.toFixed(2)} ${view.y.toFixed(2)}) scale(${view.z.toFixed(4)})`);
    ui.svg.style.setProperty("--cm-name",Math.max(FIT.name,FIT.name/view.z).toFixed(2)+"px");
    arrows();
  }
  /* 畫面外還有走過的房間或缺口：在那一邊畫箭頭 */
  function arrows(){
    const e=view.extent;
    const over=e&&{left:view.x+e.x1*view.z<-6,right:view.x+e.x2*view.z>view.box.w+6,up:view.y+e.y1*view.z<-6,down:view.y+e.y2*view.z>view.box.h+6};
    for(const a of ui.view.querySelectorAll(".cm-more"))a.hidden=!over?.[a.dataset.dir];
  }
  /* 地圖座標裡畫了東西的範圍（直接由幾何算，免掉 200 多次 getBBox 重排）；all 連未開放區的霧一起算 */
  function extent(all){
    const m=view.model;if(!m)return null;
    let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;
    const add=(ax,ay,bx,by)=>{x1=Math.min(x1,ax);y1=Math.min(y1,ay);x2=Math.max(x2,bx);y2=Math.max(y2,by)};
    for(const r of Object.values(m.rooms)){
      if(!r.visited&&!(all&&!r.open))continue;
      const b=rect(r.g);add(b.x-2,b.y-2,b.x+b.w+2,b.y+b.h+2);
    }
    for(const l of view.links){
      if(l.seam){
        const X=l.seam.at*(l.seam.axis==="v"?CW:CH),M=l.seam.mid*(l.seam.axis==="v"?CH:CW);
        if(!l.both){
          const edge=X-l.seam.dir*PAD,ex=edge+l.seam.dir*14;
          if(l.seam.axis==="v")add(Math.min(edge,ex),M-10,Math.max(edge,ex),M+10);
          else add(M-10,Math.min(edge,ex),M+10,Math.max(edge,ex));
        }
      }else if(l.both){
        const rt=view.routes.get(l.id);
        if(rt)for(const [px,py] of rt.pts)add(px-8,py-8,px+8,py+8);
      }else{
        const b=rect(l.a.g),d=l.dir||(l.passKind==="boat"?"right":"down");
        if(d==="left")add(b.x-24,b.y+b.h/2-8,b.x,b.y+b.h/2+8);
        else if(d==="right")add(b.x+b.w,b.y+b.h/2-8,b.x+b.w+24,b.y+b.h/2+8);
        else if(d==="up")add(b.x+b.w/2-8,b.y-24,b.x+b.w/2+8,b.y);
        else add(b.x+b.w/2-8,b.y+b.h,b.x+b.w/2+8,b.y+b.h+24);
      }
    }
    const spot=goalSpot(m,view.links);
    if(spot)add(spot.x*CW-11,spot.y*CH-11,spot.x*CW+11,spot.y*CH+11);
    return x1<=x2?{x1,y1,x2,y2}:null;
  }
  function zoomTo(z,cx,cy){
    if(!view.box)return;
    const next=Math.max(.12,Math.min(3,z)),k=next/view.z;view.auto="";
    view.x=cx-(cx-view.x)*k;view.y=cy-(cy-view.y)*k;view.z=next;apply();
  }
  const zoomBy=f=>view.box&&zoomTo(view.z*f,view.box.w/2,view.box.h/2);
  function panBy(dx,dy){view.x+=dx;view.y+=dy;view.auto="";apply()}
  function centerOn(key){
    const r=view.model?.rooms[key];if(!r||!view.box)return;
    const b=rect(r.g);view.x=view.box.w/2-(b.x+b.w/2)*view.z;view.y=view.box.h/2-(b.y+b.h/2)*view.z;view.auto="";apply();
  }
  function recenter(){
    if(!ui)return;
    const r=ui.view.getBoundingClientRect();if(!r.width)return;
    view.box={w:r.width,h:r.height};
    view.z=Math.max(1,Math.min(1.45,r.width/(CW*9),r.height/(CH*6)));
    centerOn(view.model.cur);
  }
  /* 一次看到走過的房間與缺口（all＝看全部，連未開放區、不設下限）；放不下就以目前位置為中心 */
  function fit(all=false){
    if(!ui)return;
    const r=ui.view.getBoundingClientRect(),e=r.width&&extent(all);if(!e)return recenter();
    view.box={w:r.width,h:r.height};
    const top=ui.info.offsetHeight+10,bottom=ui.view.querySelector(".cm-ctrl").offsetHeight+10,side=12;
    const w=r.width-side*2,h=Math.max(60,r.height-top-bottom),room=Math.min(w/(e.x2-e.x1),h/(e.y2-e.y1));
    view.z=Math.max(all?.12:FIT.min,Math.min(FIT.max,room));
    if(room<view.z-.001)centerOn(view.model.cur);
    else{view.x=side+w/2-(e.x1+e.x2)/2*view.z;view.y=top+h/2-(e.y1+e.y2)/2*view.z;apply()}
    view.auto=all?"all":"walked";
  }
  function select(key){
    const r=view.model?.rooms[key];
    ui.svg.querySelectorAll(".cm-room.is-pick").forEach(g=>g.classList.remove("is-pick"));
    if(!r)return tellDefault();
    ui.svg.querySelector(`.cm-room[data-room="${CSS.escape(key)}"]`)?.classList.add("is-pick");
    ui.info.textContent=roomInfo(r);
  }
  function tellDefault(){
    const m=view.model,cur=m.rooms[m.cur],goal=m.rooms[m.goal];
    const here=m.goal===m.cur,note=here?goalNote(m.goal):Castle.roomDef(m.goal)?.nextGoal||"";
    const where=here?"就在這一間":goal&&!goal.visited&&goalSpot(m,view.links)?"旗子那個還沒走過的通路":goal&&roomTitle(goal);
    ui.info.innerHTML=(cur?`<span>目前：${esc(roomTitle(cur))}</span>`:"")
      +(goal?`<span><b>下一個目標：</b>${esc(where)}${note?"・"+esc(note):""}</span>`:`<span>能走到的地方都探索完了。</span>`);
  }
  function gestures(el){
    const pts=new Map();let moved=0,pinch=0;
    const at=e=>{const r=el.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
    el.addEventListener("pointerdown",e=>{
      if(e.target.closest("button,ul"))return;
      pts.set(e.pointerId,at(e));try{el.setPointerCapture(e.pointerId)}catch(_){}
      if(pts.size===1)moved=0;else{const [a,b]=[...pts.values()];pinch=Math.hypot(a[0]-b[0],a[1]-b[1]);moved=99}
    });
    el.addEventListener("pointermove",e=>{
      const from=pts.get(e.pointerId);if(!from)return;
      const to=at(e),before=[...pts.values()];pts.set(e.pointerId,to);
      if(pts.size===1){moved+=Math.hypot(to[0]-from[0],to[1]-from[1]);panBy(to[0]-from[0],to[1]-from[1]);return}
      const after=[...pts.values()],mid=l=>[(l[0][0]+l[1][0])/2,(l[0][1]+l[1][1])/2],dist=Math.hypot(after[0][0]-after[1][0],after[0][1]-after[1][1]);
      const m0=mid(before),m1=mid(after);panBy(m1[0]-m0[0],m1[1]-m0[1]);
      if(pinch>0&&dist>0)zoomTo(view.z*dist/pinch,m1[0],m1[1]);
      pinch=dist;
    });
    const up=e=>{
      if(!pts.delete(e.pointerId))return;
      if(e.type==="pointerup"&&!pts.size&&moved<8)select(document.elementFromPoint(e.clientX,e.clientY)?.closest?.(".cm-room")?.dataset.room);
    };
    el.addEventListener("pointerup",up);el.addEventListener("pointercancel",up);
    el.addEventListener("wheel",e=>{e.preventDefault();const [x,y]=at(e);zoomTo(view.z*Math.exp(-e.deltaY*(e.deltaMode?.05:.0016)),x,y)},{passive:false});
    el.addEventListener("focusin",e=>{const g=e.target.closest?.(".cm-room");if(!g||pts.size)return;
      if(g.matches(":focus-visible")){centerOn(g.dataset.room);select(g.dataset.room)}});
    el.addEventListener("keydown",e=>{
      if(e.target.closest("button"))return;
      const step={ArrowLeft:[56,0],ArrowRight:[-56,0],ArrowUp:[0,56],ArrowDown:[0,-56]}[e.key];
      if(step)panBy(...step);
      else if(e.key==="+"||e.key==="=")zoomBy(1.3);
      else if(e.key==="-"||e.key==="_")zoomBy(1/1.3);
      else if(e.key==="0"||e.key==="Home"){recenter();tellDefault()}
      else return;
      e.preventDefault();
    });
  }

  /* ---------- 側欄：探索度、各區、里程碑、複習 ---------- */
  function sideHtml(m){
    const p=m.progress,claimed=new Set(p.claimed),names=MILESTONE[p.chapter]||{};
    const zones=m.zones.filter(z=>z.chapter===p.chapter).map(z=>`<li data-zone="${z.id}"><i style="background:${z.color}"></i><span>${esc(z.name)}</span><b>${z.open?z.pct+"%":"尚未開放"}</b></li>`).join("");
    const rewards=Object.entries(names).map(([at,id])=>{
      const g=gearById(id);if(!g)return "";
      const done=claimed.has(p.chapter+":"+at),ready=p.claimable.includes(+at);
      return `<li data-milestone="${at}" class="${done?"is-done":ready?"is-ready":""}"><img src="${gearIcon(g)}" alt=""><span><b>${at}%</b>${esc(g.name)}</span>${done?"<em>已領取</em>":ready?`<button type="button" class="primary" data-claim="${at}">領取</button>`:"<em>未達成</em>"}</li>`;
    }).join("");
    const lit=Teacher.is()?[]:ROOMS.filter(r=>S.lit.includes(r.id));
    return `<p class="cm-total">本章已探索 <b>${p.explored}</b>／${p.total} 間<span>${p.pct}%</span></p>
      <div class="cm-bar" role="progressbar" aria-label="本章探索度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.pct}"><i style="width:${p.pct}%"></i></div>
      <ul class="cm-zones">${zones}</ul>
      ${plateHtml(m)}
      ${rewards?`<h3>探索獎勵</h3><ul class="cm-rewards">${rewards}</ul>`:""}
      ${lit.length?`<h3>複習教材</h3><div class="cm-lessons">${lit.map(r=>`<button type="button" data-lesson="${r.id}">${esc(r.name)}</button>`).join("")}</div>`:""}`;
  }
  /* 遺物「刻名骨牌」（打贏第 1 章 Boss）：在地圖頁選一座啟用過的回音門傳回去；老師沒開放的區照樣不能去 */
  function plateHtml(m){
    if(typeof Chapter1==="undefined"||!Chapter1.beaten())return "";
    const why=Chapter1.warpBlock(),list=why?[]:echoList(m.cur);
    return `<section class="cm-plate"><h3><img class="cm-relic" src="assets/hd90/gear/i-relic-plate.webp" alt="">刻名骨牌</h3>`+(list.length
      ?`<p class="cm-plate-why">選一座回音門，馬上傳回去。</p><div class="cm-lessons">${list.map(({zone,room})=>`<button type="button" data-warp="${room.id}">${esc(zone.name+"・"+room.name)}</button>`).join("")}</div>`
      :`<p class="cm-plate-why">${esc(why||"還沒有啟用別的回音門。")}</p>`)+`</section>`;
  }
  function warp(toKey){
    if(typeof Chapter1==="undefined"||Chapter1.warpBlock())return false;
    const room=battleScene.quest;
    closeTools();
    return travel(room,toKey);
  }
  function claim(at){
    const chapter=chapterOf(currentKey()),p=Castle.evalProgress(chapter),id=MILESTONE[chapter]?.[at],g=id&&gearById(id);
    if(!g||!p.claimable.includes(at))return false;
    Castle.world().rewards.push(chapter+":"+at);
    if(!S.loot.fresh.includes(id))S.loot.fresh.push(id);
    save(true);playCue("loot-get");refreshChar();render();
    if(ui)ui.info.textContent="拿到「"+g.name+"」了！到「裝備」換上看看。";
    return true;
  }

  /* 地圖頁的內容：開著大地圖時換成全圖（老師另外保留直達房間的卡片） */
  function render(){
    const on=active();
    document.body.classList.toggle("castle-map",on);
    if(!build())return;
    const teacher=Teacher.is();
    ui.wrap.classList.toggle("hidden",!on);
    $("view-map").classList.toggle("cm-on",on);
    $("view-map").classList.toggle("cm-teacher",on&&teacher);
    $("cmNotes").hidden=!on;$("cmClose").hidden=!on;$("cmBoss").hidden=!on||!roomUnlock("boss").open;
    if(!on||!visible())return;
    view.model=model();
    view.links=links(view.model);
    view.routes=routeFarCorridors(view.links.filter(l=>!l.seam&&l.both),view.model);
    $("cmTitle").textContent=" 城堡地圖｜"+CHAPTER_NAME[chapterOf(view.model.cur)];
    /* 簡短狀態：同內容重開不重寫 SVG DOM */
    const nextSvg=svgBody(view.model,view.links,view.routes);
    if(view.lastSvg!==nextSvg){view.lastSvg=nextSvg;ui.svg.innerHTML=nextSvg}
    const nextSide=sideHtml(view.model);
    if(view.lastSide!==nextSide){
      view.lastSide=nextSide;ui.side.innerHTML=nextSide;
      ui.side.querySelectorAll("[data-claim]").forEach(b=>b.onclick=()=>claim(+b.dataset.claim));
      ui.side.querySelectorAll("[data-warp]").forEach(b=>b.onclick=()=>warp(b.dataset.warp));
      ui.side.querySelectorAll("[data-lesson]").forEach(b=>b.onclick=()=>openLesson(b.dataset.lesson));
    }
    tellDefault();
    view.extent=extent(false);
    if(!view.shown){view.shown=true;fit()}else if(view.auto)fit(view.auto==="all");else apply(); /* 使用者自己拖過就不動 */
  }
  function watch(){
    const was=view.shown;
    if(!visible()){view.shown=false;return}
    if(!was){render();if(active()&&document.body.dataset.input==="keyboard")ui?.view.focus({preventScroll:true})}
  }

  /* ---------- 右上小地圖 ---------- */
  let miniAt=null;
  function drawMini(room){
    const s=room.s,g=room.mapG,m=model();
    const target=m.rooms[m.cur]?.g||{x:0,y:0,w:1,h:1},to={x:target.x+target.w/2,y:target.y+target.h/2};
    const paint=c=>{
      if(!g.active)return;
      g.clear();
      g.fillStyle(0x070a1c,.78).fillRoundedRect(MINI.x,MINI.y,MINI.w,MINI.h+30,9);g.lineStyle(1.5,typeof UI94!=="undefined"?UI94.zoneHex():0xc9a227,.85).strokeRoundedRect(MINI.x,MINI.y,MINI.w,MINI.h+30,9);
      const L=MINI.x+4,T=MINI.y+4,R=MINI.x+MINI.w-4,B=MINI.y+MINI.h,cx=(L+R)/2,cy=(T+B)/2;
      const px=x=>cx+(x-c.x)*MW,py=y=>cy+(y-c.y)*MH;
      const fill=(x,y,w,h,color,a=1)=>{const x1=Math.max(L,x),y1=Math.max(T,y),x2=Math.min(R,x+w),y2=Math.min(B,y+h);if(x2>x1&&y2>y1)g.fillStyle(color,a).fillRect(x1,y1,x2-x1,y2-y1)};
      const box=r=>({x:px(r.g.x)+2,y:py(r.g.y)+2,w:r.g.w*MW-4,h:r.g.h*MH-4});
      for(const r of Object.values(m.rooms)){
        if(!r.visited&&r.open)continue;
        const b=box(r),here=r.key===m.cur;
        if(!r.open&&!r.visited){fill(b.x-1,b.y-1,b.w+2,b.h+2,0x8ea4d8,.34);continue}
        fill(b.x,b.y,b.w,b.h,here?0xffe9a8:0xb9962f);
        fill(b.x+1.5,b.y+1.5,b.w-3,b.h-3,here?0xf3c64a:Phaser.Display.Color.HexStringToColor(m.zones.find(z=>z.id===r.zone).color).color);
      }
      const list=links(m),flag=(x,y)=>g.fillStyle(0xff6a4a,1).fillTriangle(x-2.6,y-3.6,x+3.8,y-1.4,x-2.6,y+.8).fillRect(x-3.2,y-3.6,1.2,7.4);
      const stateHex={open:0xf0cf7e,locked:0xf08c42,shortcut:0x66c9e0,form:0xc28cff,closed:0x8c98b8};
      for(const l of list){
        const k=l.seam,sc=stateHex[l.state]||0xffe694;
        if(!k){
          /* 非相鄰開口（船、升降籠、遠距捷徑）：只在出發房邊上畫一個小記號，讓玩家知道這裡有路 */
          if(!l.a.visited)continue;
          const b=box(l.a),d=l.dir||(l.passKind==="boat"?"right":"down");
          if(d==="left")fill(b.x-3,b.y+b.h/2-2.5,3,5,sc);
          else if(d==="right")fill(b.x+b.w,b.y+b.h/2-2.5,3,5,sc);
          else if(d==="up")fill(b.x+b.w/2-3.5,b.y-3,7,3,sc);
          else fill(b.x+b.w/2-3.5,b.y+b.h,7,3,sc);
          continue;
        }
        const v=k.axis==="v",X=v?px(k.at):py(k.at),M=v?py(k.mid):px(k.mid),color=Phaser.Display.Color.HexStringToColor(m.zones.find(z=>z.id===l.a.zone).color).color;
        const put=(u,w,n,h,col)=>v?fill(u,n,w,h,col):fill(n,u,h,w,col);
        if(l.both){
          const open=l.state==="open";
          put(X-3.5,7,M-3.5,7,open&&(l.a.key===m.cur||l.b.key===m.cur)?0xf3c64a:open?color:sc);
          if(!v&&(l.passKind==="hole"||l.passKind==="ride"||l.passKind==="flight"))put(X-1.5,3,M-4.5,9,open?0xfff3b0:sc);
        }else{
          const edge=X-k.dir*2;
          put(k.dir>0?edge-2:edge-1,3,M-3.5,7,l.state==="open"?color:sc);
          for(const n of [M-4.5,M+3])put(k.dir>0?edge:edge-6,6,n,1.5,sc);
        }
      }
      for(const r of Object.values(m.rooms)){
        if(!r.visited)continue;
        const b=box(r),dots=[];
        if(r.key===m.goal&&r.key!==m.cur)dots.push("goal");
        if(r.guard&&!r.beaten)dots.push("guard");
        if(r.rest)dots.push("rest");
        if(r.echo)dots.push(r.echoOn?"echo-on":"echo-off");
        if(r.chest)dots.push("chest");
        dots.slice(0,Math.max(1,Math.floor(b.w/11))).forEach((d,i,all)=>{
          const x=b.x+b.w/2+(i-(all.length-1)/2)*11,y=b.y+b.h/2;
          if(x<L+4||x>R-4||y<T+4||y>B-4)return;
          g.fillStyle(0x0a0d22,1).fillCircle(x,y,4.6);
          if(d==="goal")flag(x,y);
          else if(d==="chest")g.fillStyle(0xffd45a,1).fillRect(x-3,y-2.2,6,4.6);
          else g.fillStyle({guard:0xe0485a,rest:0x8fd8ff,"echo-on":0xc0a8ff,"echo-off":0x7a80a0}[d],1).fillCircle(x,y,3.2);
        });
      }
      const spot=goalSpot(m,list);
      if(spot){const x=px(spot.x),y=py(spot.y);if(x>L+5&&x<R-5&&y>T+5&&y<B-5){g.fillStyle(0x0a0d22,1).fillCircle(x,y,5);flag(x,y)}}
    };
    const from=miniAt||to;miniAt=to;
    if(room.miniTween?.parent)room.miniTween.remove();room.miniTween=null; /* 播完的動畫沒有 parent，再 remove 會丟錯 */
    if((from.x!==to.x||from.y!==to.y)&&!s.fxReduced&&Math.hypot(to.x-from.x,to.y-from.y)<6){
      paint(from);
      room.miniTween=s.tweens.addCounter({from:0,to:1,duration:260,ease:"Sine.easeOut",onUpdate:tw=>{const k=tw.getValue();paint({x:from.x+(to.x-from.x)*k,y:from.y+(to.y-from.y)*k})},onComplete:()=>{paint(to);room.miniTween=null}});
    }else paint(to);
    room.mapT.setText(room.mapTitle).setPosition(MINI.x+MINI.w/2,MINI.y+MINI.h+6);
  }

  /* ---------- 房間裡：霧牆 ---------- */
  function mistBlob(s){
    const key="z-cm-fogblob";
    if(!s.textures.exists(key)){
      const c=document.createElement("canvas");c.width=c.height=256;
      const x=c.getContext("2d"),src=s.textures.get("z-cm-fog").getSourceImage();
      for(const [dx,dy] of [[-40,-10],[20,0],[80,8]])x.drawImage(src,dx,dy,200,256);
      x.globalCompositeOperation="destination-in";
      const g=x.createRadialGradient(128,128,10,128,128,128);g.addColorStop(0,"rgba(0,0,0,1)");g.addColorStop(.6,"rgba(0,0,0,.85)");g.addColorStop(1,"rgba(0,0,0,0)");
      x.fillStyle=g;x.fillRect(0,0,256,256);
      s.textures.addCanvas(key,c);
    }
    return key;
  }
  /* 流動的霧：左右開口是一整面往上飄的霧牆；上下缺口只在開口那一小塊翻騰 */
  function fogSprite(s,fog){
    if(!s.textures.exists("z-cm-fog"))return s.add.rectangle(fog.x,fog.vertical?fog.y-fog.h/2:fog.band?(fog.band[0]+fog.band[1])/2:fog.h/2,fog.w,fog.h,0x8ea4d8,.38).setDepth(7.6);
    const calm=s.fxReduced;
    if(!fog.vertical){
      const w=200,side=fog.dir==="right"?1:-1,edge=fog.x+side*18; /* 畫面邊緣 */
      /* 有 band 的霧只蓋那一段高度（和擋人的範圍一致）；沒有的照舊從頂蓋到地面下 */
      const band=fog.band,top=band?band[0]:0,h=band?band[1]-band[0]:GROUND_Y+24;
      const tileY=band?top+h/2:h/2-12,fillH=band?h:h-12,fillY=top+fillH/2;
      const box=s.add.container(edge-side*w/2,0).setDepth(9.3);
      /* 底下一層由邊緣往內淡出的濃霧：亮背景前也看得出這裡過不去 */
      const base=s.add.graphics(),solid=side>0?[0,.92,0,.92]:[.92,0,.92,0];
      const soft=band&&top>0?Math.min(90,h/2):0; /* 只蓋一段高度的霧：上緣慢慢散開，不要像一塊切齊的板子 */
      if(soft)for(let i=0;i<18;i++)base.fillGradientStyle(0x9fb0de,0x9fb0de,0x9fb0de,0x9fb0de,...solid.map(v=>v*(i+.5)/18)).fillRect(-w/2,top+soft*i/18,w,soft/18);
      base.fillGradientStyle(0x9fb0de,0x9fb0de,0x9fb0de,0x9fb0de,...solid).fillRect(-w/2,top+soft,w,fillH-soft);box.add(base);
      [[0,1,1,3400],[-side*22,1.45,.85,5600]].forEach(([dx,k,alpha,ms])=>{
        const t=s.add.tileSprite(dx,tileY,w,h,"z-cm-fog").setTileScale(w/160*k,w/160*k).setAlpha(alpha).setTint(0xdbe5ff);
        t.tilePositionX=(160-w/(w/160*k))/2;if(soft)t.setAlpha(0,0,alpha*.9,alpha*.9);box.add(t);
        if(!calm){s.tweens.add({targets:t,tilePositionY:{from:270,to:0},duration:ms,repeat:-1});
          s.tweens.add({targets:t,x:dx+(dx?-12:10),duration:ms*.7,yoyo:true,repeat:-1,ease:"Sine.easeInOut"})}
      });
      /* 右邊鏡頭比房間多看一截（留給小地圖）：那一段一起蓋滿，霧牆才不會像一塊板子、後面又露出背景 */
      const pad=side>0?s.padR||0:0;
      if(pad){
        box.add(s.add.rectangle(w/2+pad/2,fillY,pad,fillH,0x9fb0de,.92));
        const t=s.add.tileSprite(w/2+pad/2,tileY,pad,h,"z-cm-fog").setTileScale(w/160,w/160).setAlpha(.85).setTint(0xdbe5ff);box.add(t);
        if(!calm)s.tweens.add({targets:t,tilePositionY:{from:270,to:0},duration:4200,repeat:-1});
      }
      const blob=mistBlob(s);
      /* 矮的一段霧：三團縮小、排在那一段裡面，上下飄的幅度也收小 */
      const fit=size=>band?Math.min(size,h*.6):size,low=band?top+h-fit(190)*.575:GROUND_Y-40,high=band?top+fit(170)*.575+8:70,mid=band?top+h/2:GROUND_Y-230,lift=band?8:26;
      [[14,low,fit(190),2900],[-6,mid,fit(150),3700],[24,high,fit(170),4300]].forEach(([dx,y,size,ms],i)=>{
        const im=s.add.image(side*dx,y,blob).setDisplaySize(size,size*1.15).setAlpha(.8).setTint(0xe4ecff).setFlipX(i===1);box.add(im);
        if(!calm)s.tweens.add({targets:im,x:side*(dx-34),y:y-lift,angle:i%2?10:-10,duration:ms,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
      });
      return box;
    }
    const key=mistBlob(s),box=s.add.container(fog.x,fog.y-fog.h*.46).setDepth(9.3);
    [[-.18,.1,1.5,2600],[.2,-.14,1.3,3300],[0,.22,1.7,4100]].forEach(([dx,dy,k,ms],i)=>{
      const im=s.add.image(dx*fog.w,dy*fog.h,key).setDisplaySize(fog.w*k,fog.h*k).setAlpha(.85).setTint(0xcbd8ff).setFlipX(i===1);
      box.add(im);
      if(!calm)s.tweens.add({targets:im,x:-dx*fog.w,y:dy*fog.h-12,angle:i%2?9:-9,duration:ms,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
    });
    return box;
  }
  /* 開關霧牆：剛剛還在、現在開放了，就當場翻散 */
  function setFog(room,fog,on){
    const s=room.s,sp=fog.sprite;
    if(fog.was===true&&!on&&sp?.active){
      const x=sp.x,y=fog.vertical?fog.y-fog.h/2:fog.band?(fog.band[0]+fog.band[1])/2:GROUND_Y-110;
      sp.setVisible(true);playCue("prop-spark",.7);
      for(const dy of fog.vertical?[0]:fog.band?[-fog.h/3,0,fog.h/3]:[-190,-80,40])s.fxBurst(x,y+dy,{n:12,speed:[50,190],grav:-40,colors:[0xffffff,0xcfdcff,0x8ea4d8],ttl:[500,1100],scale:1.6,shrink:.3});
      s.tweens.add({targets:sp,alpha:0,scaleX:2.1,scaleY:fog.vertical?2.1:1.06,duration:s.fxReduced?250:1100,ease:"Sine.easeOut",onComplete:()=>sp.setVisible(false)});
    }else if(on){sp?.setVisible?.(true);sp?.setAlpha?.(1)}
    else if(fog.was!==true)sp?.setVisible?.(false);
    if(fog.was!==undefined&&fog.was!==on&&room.mapG)room.drawMap();
    fog.was=on;
  }
  /* 霧牆前可以按上：頭上出現鎖頭，按了說原因 */
  const fogThings=room=>(room.fogWalls||[]).filter(f=>f.active()).map(f=>f.thing||=({type:"fog",id:"fog:"+f.id,x:f.x,base:f.vertical?f.y:f.band?Math.min(f.band[1],GROUND_Y):GROUND_Y,r:f.vertical?f.w/2+30:120,
    mark:()=>"shut",use:()=>room.say0(f.reason())}));

  /* ---------- 回音門 ---------- */
  let arriving="",echoBack=null;
  const echoRooms=()=>Object.values(Castle.zones).flatMap(z=>Object.values(z.rooms).filter(r=>r.built&&r.echoId).map(r=>({zone:z,room:r})));
  const echoList=fromKey=>echoRooms().filter(({zone,room})=>room.id!==fromKey&&Castle.world().echoes.includes(room.echoId)&&Castle.isOpen(zone.id)&&ZONES.rooms[room.id]);
  /* 房間資料自己有 echo 物件時照它的位置，不加寬。要在讀房寬之前呼叫 */
  function prepare(key){
    if(!active())return;
    const def=Castle.roomDef(key),data=ZONES.rooms[key];
    if(!def?.echoId||!data||data.arena||data.things.some(t=>t.type==="echo"))return;
    const base=data.width||1170;
    data.things.push({type:"echo",id:"echo",x:base+ECHO.gap});
    data.width=base+ECHO.room;
  }
  /* 漩渦貼圖：現場畫一次，之後重複用 */
  function swirlTexture(s){
    if(s.textures.exists("cm-swirl"))return;
    const t=s.textures.createCanvas("cm-swirl",128,128),c=t.getContext();
    c.translate(64,64);c.lineCap="round";
    for(let arm=0;arm<4;arm++)for(let i=0;i<46;i++){
      const at=k=>{const a=arm*Math.PI/2+k*.11,r=4+k*1.22;return [Math.cos(a)*r,Math.sin(a)*r]},fade=Math.sin(Math.PI*(i+1)/48);
      c.strokeStyle=(arm%2?"rgba(150,215,255,":"rgba(200,170,255,")+(.75*fade).toFixed(3)+")";c.lineWidth=2+6*fade;
      c.beginPath();c.moveTo(...at(i));c.lineTo(...at(i+1));c.stroke();
    }
    const g=c.createRadialGradient(0,0,0,0,0,22);g.addColorStop(0,"rgba(245,240,255,.95)");g.addColorStop(1,"rgba(180,160,255,0)");
    c.fillStyle=g;c.beginPath();c.arc(0,0,22,0,7);c.fill();
    t.refresh();
  }
  /* 啟用後的流光：兩層反向轉的漩渦、門內光點、腳下的地面光。fxReduced 時只留靜止畫面 */
  function echoFlow(s,x,B){
    swirlTexture(s);
    const ADD=Phaser.BlendModes.ADD,calm=s.fxReduced,cy=B-106;
    const parts=[[.86,.9,9000,0xffffff],[.6,.6,-6000,0x9fd8ff]].map(([scale,alpha,ms,color])=>{
      const im=s.add.image(0,0,"cm-swirl").setBlendMode(ADD).setTint(color).setScale(scale).setAlpha(alpha);
      if(!calm)s.tweens.add({targets:im,angle:ms>0?360:-360,duration:Math.abs(ms),repeat:-1});
      return im;
    });
    const eye=s.add.container(x,cy,parts).setScale(1,1.4).setDepth(3.46);
    const floor=s.add.image(x,B+3,"dress-glow").setBlendMode(ADD).setTint(0x9c96ff).setScale(6.5,1.1).setDepth(3.47).setAlpha(.85);
    if(!calm)s.tweens.add({targets:floor,alpha:.5,scaleX:5.6,duration:1300,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
    const motes=calm?[]:[-38,-20,-4,14,30,42].map((dx,i)=>{
      const dot=s.add.circle(x+dx,B-44,i%2?2:3,i%2?0xcfeaff:0xe6d4ff).setBlendMode(ADD).setDepth(3.48).setAlpha(0);
      s.tweens.add({targets:dot,y:B-150-(i%3)*14,alpha:{from:.95,to:0},duration:1900+i*170,delay:i*310,repeat:-1});
      return dot;
    });
    return [eye,floor,...motes];
  }
  function echoPart(room,d){
    if(!active())return {};
    const s=room.s,id=Castle.roomDef(room.key)?.echoId;if(!id)return {};
    const on=()=>Castle.world().echoes.includes(id),B=d.base,art=room.data.echoArt||["z-cm-echo-off","z-cm-echo-on"],key=()=>art[on()?1:0]; /* echoArt：分區自己的回音門圖 [沒亮, 亮] */
    softShadow(s,d.x,B+5,224,20,.6);
    const glow=s.add.image(d.x,B-128,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x8f8cff).setScale(4.4,7).setDepth(3.35).setAlpha(0);
    const im=zoneImg(s,key(),d.x,B+8,ECHO.h,3.45);
    let flow=null;
    const lit=()=>{
      if(s.textures.exists(key()))im.setTexture(key());
      if(!on()||flow)return;
      flow=echoFlow(s,d.x,B);glow.setAlpha(.7);
      if(!s.fxReduced)s.tweens.add({targets:glow,alpha:.36,duration:1100,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
    };
    room.plate(d.x,B<320?B+34:B-304,"回音門");
    const arrived=arriving===room.key;
    if(arrived){arriving="";room.echoLockUntil=s.time.now+1500;
      room.later(80,()=>{s.whiteFlash?.(.35,320);s.fxPillar(d.x,1.6);s.fxRing(d.x,B-80,0xc0a8ff,2);playCue("prop-bell",1.6)})}
    const t={r:90,
      mark:()=>on()?"seen":"new",
      use:()=>{
        if(s.time.now<(room.echoLockUntil||0))return; /* 剛從回音門出來：按著的「上」不會又把人送走 */
        if(room.ambushOn){room.say0("先打退怪物，回音門才聽得見你。");return}
        if(!on()){
          Castle.world().echoes.push(id);save(true);room.echoLockUntil=s.time.now+700;
          lit();playCue("prop-bell",1.3);s.fxRing(d.x,B-90,0xc0a8ff,2.2);s.fxPillar(d.x,1.4);room.drawMap();
          room.say0(echoList(room.key).length?"回音門亮起來了！再按一次，就能傳到別的回音門。":"回音門亮起來了！再啟用另一座，就能在兩座之間傳送。");return;
        }
        if(!echoList(room.key).length){room.say0("還沒有其他可以傳送的回音門。");return}
        openEcho(room);
      }};
    lit();
    return t;
  }
  function openEcho(room){
    let p=$("echoPanel");
    if(!p){
      p=document.createElement("div");p.id="echoPanel";p.className="hidden help-panel";p.setAttribute("role","dialog");p.setAttribute("aria-modal","true");p.setAttribute("aria-labelledby","echoTitle");
      p.innerHTML=`<div class="help-card menu-card"><h2 id="echoTitle"><span class="dia" aria-hidden="true"></span> 回音門：要去哪裡？</h2><div id="echoList"></div><button type="button" id="echoCancel">先不走</button></div>`;
      document.body.append(p);
      p.querySelector("#echoCancel").onclick=()=>closeEcho();
      p.addEventListener("keydown",e=>{
        const step=e.key==="ArrowDown"||e.key==="ArrowRight"?1:e.key==="ArrowUp"||e.key==="ArrowLeft"?-1:0;if(!step)return;
        e.preventDefault();const all=[...p.querySelectorAll("button")];all[(all.indexOf(document.activeElement)+step+all.length)%all.length].focus();
      });
    }
    const list=$("echoList");list.textContent="";
    for(const {zone,room:r} of echoList(room.key)){
      const b=document.createElement("button");b.type="button";b.className="primary";b.dataset.echo=r.id;b.textContent=zone.name+"・"+r.name;
      b.onclick=()=>{closeEcho(false);travel(room,r.id)};list.append(b);
    }
    echoBack=room;pauseExplore();p.classList.remove("hidden");list.querySelector("button")?.focus({preventScroll:true});
  }
  function closeEcho(resume=true){
    const p=$("echoPanel");if(!p||p.classList.contains("hidden"))return;
    p.classList.add("hidden");document.activeElement?.blur?.();
    const room=echoBack;echoBack=null;
    if(room?.s)room.echoLockUntil=room.s.time.now+400;
    if(resume)resumeExplore();
  }
  function travel(room,toKey){
    const s=room.s,target=echoList(room.key).find(e=>e.room.id===toKey);
    closeEcho(false);resumeExplore();
    if(!target||room.busy||s.quest!==room)return false;
    prepare(toKey);
    const door=ZONES.rooms[toKey].things.find(t=>t.type==="echo");
    room.busy=true;room.phase="scene";room.halt?.(); /* 歇腳間沒有 halt */
    playCue("prop-bell",1.1);s.fxPillar(s.hero.x,1.8);s.fxRing(s.hero.x,s.hero.body.center.y,0xc0a8ff,2.4);
    const cam=s.cameras.main;
    cam.once("camerafadeoutcomplete",()=>{
      if(s.quest!==room)return;
      arriving=toKey;
      if(Zones.enter(toKey,door.id,{hp:s.hp,mana:s.mana,startX:door.x,startY:GROUND_Y})===false){
        arriving="";room.busy=false;room.phase=room.puzzleOpen?"puzzle":"explore";cam.fadeIn(160,40,28,90);
      }
    });
    cam.fadeOut(s.fxReduced?180:420,150,130,255);
    return true;
  }
  /* 這間房要先載好的圖 */
  function roomArt(key){
    if(!active())return [];
    const zid=Castle.zoneOf(key),out=[];
    if(Castle.openings(key).some(o=>Castle.zoneOf(o.to)!==zid))out.push(["z-cm-fog",ART["z-cm-fog"]]);
    if(Castle.roomDef(key)?.echoId)out.push(["z-cm-echo-off",ART["z-cm-echo-off"]],["z-cm-echo-on",ART["z-cm-echo-on"]]);
    return out;
  }

  if(typeof Castle!=="undefined"&&typeof ZONE_PARTS!=="undefined")Castle.registerPart("echo",echoPart);
  if(typeof document!=="undefined"&&$("view-map")){
    const mo=new MutationObserver(watch);
    for(const id of ["view-map","scr-main"])mo.observe($(id),{attributes:true,attributeFilter:["class"]});
    /* Esc：先收回音門，再收地圖 */
    document.addEventListener("keydown",e=>{
      if(e.key!=="Escape"||e.repeat)return;
      if($("echoPanel")&&!$("echoPanel").classList.contains("hidden")){e.preventDefault();e.stopImmediatePropagation();closeEcho();return}
      if(active()&&visible()&&!overlayOpen()){e.preventDefault();e.stopImmediatePropagation();closeTools()}
    },true);
  }

  return {active,render,model,claim,warp,drawMini,fogSprite,setFog,fogThings,prepare,roomArt,openEcho,closeEcho,travel,echoList,view,CW,CH,MILESTONE,PASS_TEXT,STATE_TEXT};
})();
