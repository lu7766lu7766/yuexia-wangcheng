/* 大地圖上遠距離通路的走線：在房間之間的空隙找路、並排不重疊。畫面在 castle-map.js。 */
"use strict";
const CastleMapRoute = ({ seam, CW, CH, rect }) => {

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
      if(gPts?.length===1)gPts=[gPts[0],gPts[0]]; /* 兩間房只碰到一個角：就在角上相接，不要繞外框 */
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

  return { routeFarCorridors };
};
