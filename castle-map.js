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
  function roomInfo(r){
    const bits=[roomTitle(r)];
    if(!r.visited)bits.push("還沒去過");
    if(r.rest)bits.push("有歇腳間");
    if(r.echo&&r.visited)bits.push(r.echoOn?"回音門已啟用":"回音門未啟用");
    if(r.guard)bits.push(r.beaten?"守衛已打贏":"守衛在這裡");
    if(r.chest)bits.push("還有寶箱沒拿");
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
  /* 走過的房間身上每一個開口：兩邊都走過＝通道；只走過一邊＝缺口；回不去的＝單向箭頭 */
  function links(m){
    const out=new Map();
    for(const a of Object.values(m.rooms)){
      if(!a.visited)continue;
      for(const op of Castle.openings(a.key)){
        const b=m.rooms[op.to];if(!b)continue;
        const id=[a.key,b.key].sort().join("|"),oneWay=!Castle.openings(b.key).some(o=>o.to===a.key);
        if(!out.has(id))out.set(id,{id,a,b,oneWay,both:b.visited,seam:seam(a.g,b.g)});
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

  /* ---------- 全圖（SVG） ---------- */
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
  function drawLink(l,zoneColor){
    const {id,a,b,seam:s,both,oneWay}=l;
    if(!s)return both?drawFar(l):""; /* 地圖上不相鄰（回前庭的捷徑）：畫一道弧線，單向的在落點加箭頭 */
    const X=s.at*(s.axis==="v"?CW:CH),M=s.mid*(s.axis==="v"?CH:CW),along=PAD+2,half=8;
    const xy=(u,v)=>s.axis==="v"?[u,v]:[v,u],line=(u1,v1,u2,v2,cls)=>{const [x1,y1]=xy(u1,v1),[x2,y2]=xy(u2,v2);return `<path class="${cls}" d="M${x1} ${y1}L${x2} ${y2}"/>`};
    const box=(u1,u2,cls,fill)=>{const [x1,y1]=xy(u1,M-half),[x2,y2]=xy(u2,M+half);
      return `<rect class="${cls}" x="${Math.min(x1,x2)}" y="${Math.min(y1,y2)}" width="${Math.abs(x2-x1)}" height="${Math.abs(y2-y1)}" fill="${fill}"/>`};
    let html="";
    if(both){
      html=box(X-along,X+along,"cm-pass",zoneColor)+line(X-along,M-half,X+along,M-half,"cm-jamb")+line(X-along,M+half,X+along,M+half,"cm-jamb");
    }else{ /* 缺口：牆上開了一段，往外伸一小截虛線 */
      const edge=X-s.dir*PAD;
      html=box(edge-s.dir*2.5,edge+s.dir*2.5,"cm-hole",zoneColor)+line(edge,M-half,edge+s.dir*9,M-half,"cm-stub")+line(edge,M+half,edge+s.dir*9,M+half,"cm-stub");
    }
    if(oneWay){
      const [x,y]=xy(both?X:X-s.dir*PAD+s.dir*4,M),deg=s.axis==="v"?(s.dir>0?0:180):(s.dir>0?90:270);
      html+=`<path class="cm-oneway" transform="translate(${x} ${y}) rotate(${deg})" d="M-5-6 6 0-5 6z"/>`;
    }
    return `<g data-link="${id}" data-kind="${both?"pass":"gap"}"${oneWay?' data-oneway="1"':""}>${html}</g>`;
  }
  function drawFar({id,a,b,oneWay}){
    const mid=g=>{const r=rect(g);return {x:r.x+r.w/2,y:r.y+r.h/2,w:r.w/2,h:r.h/2}},p=mid(a.g),q=mid(b.g);
    const dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy)||1,flip=(dx/len)*(dy>0?-1:1)>0?1:-1,bow=Math.min(46,len*.22);
    const c={x:(p.x+q.x)/2-dy/len*bow*flip,y:(p.y+q.y)/2+dx/len*bow*flip};
    /* 兩端停在房間邊上，不蓋住房裡的圖示 */
    const edge=r=>{const ux=c.x-r.x,uy=c.y-r.y,k=Math.min(1,r.w/(Math.abs(ux)||1e-6),r.h/(Math.abs(uy)||1e-6));return [r.x+ux*k,r.y+uy*k]};
    const [x1,y1]=edge(p),[x2,y2]=edge(q),deg=Math.atan2(y2-c.y,x2-c.x)*180/Math.PI,f=v=>v.toFixed(1);
    return `<g data-link="${id}" data-kind="far"${oneWay?' data-oneway="1"':""}><path class="cm-far" d="M${f(x1)} ${f(y1)}Q${f(c.x)} ${f(c.y)} ${f(x2)} ${f(y2)}"/>`
      +(oneWay?`<path class="cm-oneway" transform="translate(${f(x2)} ${f(y2)}) rotate(${f(deg)})" d="M-11-6 0 0-11 6z"/>`:"")+`</g>`;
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
  function svgBody(m){
    const color=id=>m.zones.find(z=>z.id===id)?.color||"#5276c4";
    const seen=Object.values(m.rooms).filter(r=>r.visited),list=links(m),spot=goalSpot(m,list);
    const flag=spot?`<g class="cm-goal-spot" data-goal="${m.goal}"><circle cx="${spot.x*CW}" cy="${spot.y*CH}" r="10"/>${icon("goal",spot.x*CW,spot.y*CH,15,"cm-bob")}</g>`:"";
    return `<defs><radialGradient id="cm-mist"><stop offset="0" stop-color="#cfd9f4" stop-opacity=".62"/><stop offset=".6" stop-color="#a9b7dc" stop-opacity=".34"/><stop offset="1" stop-color="#8ea4d8" stop-opacity="0"/></radialGradient></defs>`
      +`<g class="cm-pan">`
      +seen.map(r=>drawRoom(r,m,{color:color(r.zone)})).join("")
      +list.map(l=>drawLink(l,color(l.a.zone))).join("")
      +m.zones.filter(z=>!z.open).map(z=>drawFog(z,m)).join("")
      +flag+`</g>`;
  }

  /* ---------- 畫面、拖曳與縮放 ---------- */
  const view={x:0,y:0,z:1,shown:false,box:null,model:null,auto:"",extent:null};
  let ui=null;
  const visible=()=>{const v=$("view-map"),main=$("scr-main");return !!v&&!v.classList.contains("hidden")&&!!main&&!main.classList.contains("hidden")};
  function build(){
    if(ui)return ui;
    const host=$("view-map");if(!host)return null;
    const head=host.querySelector(".map-head"),proof=$("proofOpen");
    const tools=document.createElement("div");tools.className="cm-head";
    tools.innerHTML=`<button type="button" id="cmNotes">課堂筆記</button><button type="button" id="cmBoss" hidden>Boss</button><button type="button" id="cmClose" class="primary">回到探索</button>`;
    head.insertBefore(tools.querySelector("#cmNotes"),proof);head.append(tools.querySelector("#cmBoss"),tools.querySelector("#cmClose"));
    const wrap=document.createElement("div");wrap.id="castleMap";wrap.className="hidden";
    wrap.innerHTML=`<div class="cm-view" id="cmView" tabindex="0" role="application" aria-label="城堡地圖：方向鍵移動，加減鍵縮放，0 回到目前位置">
        <svg id="cmSvg" xmlns="http://www.w3.org/2000/svg"></svg>
        <div class="cm-ctrl"><button type="button" id="cmIn" aria-label="放大">＋</button><button type="button" id="cmOut" aria-label="縮小">－</button><button type="button" id="cmHome">回到目前位置</button><button type="button" id="cmAll">看全部</button><button type="button" id="cmLegendBtn" aria-expanded="false" aria-controls="cmLegend">圖例</button></div>
        <ul id="cmLegend" hidden>${[["here","目前位置"],["goal","下一個目標"],["rest","歇腳間"],["echo-on","回音門（已啟用）"],["echo-off","回音門（未啟用）"],["guard","守衛"],["beaten","守衛已打贏"],["chest","寶箱還沒拿"],["gap","還沒走過的通路"],["oneway","單向通路"],["lock","尚未開放"]]
          .map(([k,t])=>`<li><svg viewBox="0 0 24 24" aria-hidden="true">${k==="gap"?'<path d="M9 3v5M9 16v5" stroke="#e6c478" stroke-width="3"/><path d="M9 8h11M9 16h11" stroke="#e6c478" stroke-width="2" stroke-dasharray="3 3" fill="none"/>':k==="oneway"?'<path d="M6 5l13 7-13 7z" fill="#ffe694"/>':ICON[k]}</svg>${t}</li>`).join("")}</ul>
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
  /* 地圖座標裡畫了東西的範圍；all 連未開放區的霧一起算 */
  function extent(all){
    let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;
    for(const el of ui.svg.querySelectorAll(".cm-room,[data-link],.cm-goal-spot"+(all?",.cm-fog":""))){
      const b=el.getBBox();if(!b.width&&!b.height)continue;
      x1=Math.min(x1,b.x);y1=Math.min(y1,b.y);x2=Math.max(x2,b.x+b.width);y2=Math.max(y2,b.y+b.height);
    }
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
    const where=here?"就在這一間":goal&&!goal.visited&&goalSpot(m,links(m))?"旗子那個還沒走過的通路":goal&&roomTitle(goal);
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
    $("cmTitle").textContent=" 城堡地圖｜"+CHAPTER_NAME[chapterOf(view.model.cur)];
    ui.svg.innerHTML=svgBody(view.model);
    ui.side.innerHTML=sideHtml(view.model);
    ui.side.querySelectorAll("[data-claim]").forEach(b=>b.onclick=()=>claim(+b.dataset.claim));
    ui.side.querySelectorAll("[data-warp]").forEach(b=>b.onclick=()=>warp(b.dataset.warp));
    ui.side.querySelectorAll("[data-lesson]").forEach(b=>b.onclick=()=>openLesson(b.dataset.lesson));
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
      g.fillStyle(0x070a1c,.78).fillRoundedRect(MINI.x,MINI.y,MINI.w,MINI.h+30,9);g.lineStyle(1.5,0xc9a227,.75).strokeRoundedRect(MINI.x,MINI.y,MINI.w,MINI.h+30,9);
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
      for(const l of list){
        const k=l.seam;if(!k)continue;
        const v=k.axis==="v",X=v?px(k.at):py(k.at),M=v?py(k.mid):px(k.mid),color=Phaser.Display.Color.HexStringToColor(m.zones.find(z=>z.id===l.a.zone).color).color;
        const put=(u,w,n,h,col)=>v?fill(u,n,w,h,col):fill(n,u,h,w,col);
        if(l.both)put(X-3.5,7,M-3.5,7,l.a.key===m.cur||l.b.key===m.cur?0xf3c64a:color);
        else{const edge=X-k.dir*2;put(k.dir>0?edge-2:edge-1,3,M-3.5,7,color);for(const n of [M-4.5,M+3])put(k.dir>0?edge:edge-6,6,n,1.5,0xffe694)}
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
  /* 流動的霧：左右開口是一整面往上飄的霧牆；樓梯、豎井只在開口那一小塊翻騰 */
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
      base.fillGradientStyle(0x9fb0de,0x9fb0de,0x9fb0de,0x9fb0de,...solid).fillRect(-w/2,top,w,fillH);box.add(base);
      [[0,1,1,3400],[-side*22,1.45,.85,5600]].forEach(([dx,k,alpha,ms])=>{
        const t=s.add.tileSprite(dx,tileY,w,h,"z-cm-fog").setTileScale(w/160*k,w/160*k).setAlpha(alpha).setTint(0xdbe5ff);
        t.tilePositionX=(160-w/(w/160*k))/2;box.add(t);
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

  return {active,render,model,claim,warp,drawMini,fogSprite,setFog,fogThings,prepare,roomArt,openEcho,closeEcho,travel,echoList,view,CW,CH,MILESTONE};
})();
