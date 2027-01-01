"use strict";
/* v94 介面：角色頁、存檔格插圖、裝備剪影與差異、設定分頁、結算動畫、各區色調。
   只讀遊戲現成的資料，不改數值、不新增存檔欄位。樣式在 ui-v94.css。
   別的功能可直接用：UI94.zone()／zoneColor()／zoneHex()、UI94.stamp(元素)、UI94.roll(元素)、UI94.pop(元素)。 */
const UI94=(()=>{
 const COLORS={gate:"#8cbcff",hall:"#5fe0c8",map:"#f5c45e",sort:"#eb9a70",reply:"#c29cf8",trunk:"#c9d4ee",ch1:"#ece3c8"};
 const ZONE_OF={"pro-01":"gate","pro-02":"hall","pro-03":"map","pro-04":"sort","pro-05":"reply",trunk:"trunk","cloud-pier":"trunk"};
 const el=id=>document.getElementById(id);
 const reducedMq=window.matchMedia?.("(prefers-reduced-motion: reduce)"),still=()=>!!reducedMq?.matches;
 const zoneKey=id=>!id?"trunk":String(id).startsWith("ch1")?"ch1":ZONE_OF[id]||"trunk";
 const castleHere=()=>typeof castleOn==="function"&&castleOn()&&typeof Castle!=="undefined";

 /* ---------- 各區色調 ---------- */
 function zone(){
  try{
   if(typeof bossArenaOn!=="undefined"&&bossArenaOn)return "trunk";
   return castleHere()?zoneKey(S.castle?.zone):"trunk";
  }catch(e){return "trunk"}
 }
 const zoneColor=()=>COLORS[zone()],zoneHex=()=>parseInt(COLORS[zone()].slice(1),16);
 let lastLv=0,lastRun=null,lastHp=null;
 function syncZone(){
  const title=el("scr-title"),select=el("scr-select");
  const inGame=title&&select&&title.classList.contains("hidden")&&select.classList.contains("hidden");
  const next=inGame?zone():"trunk";
  if(document.body.dataset.zone!==next)document.body.dataset.zone=next;
  /* 換了一局（開新遊戲、讀檔）先記住目前等級，之後變高才算升級 */
  if(inGame)try{if(typeof S!=="undefined"&&S.run!==lastRun){lastRun=S.run;lastLv=heroLv()}}catch(e){/* 新舊檔混用時 game.js 可能還沒有這些東西 */}
 }

 /* ---------- 角色頁 ---------- */
 const portraitSrc=(job,gender)=>"assets/hd14/portrait-"+(JOBS[job]?job:"builder")+"-"+(gender==="男版"?"m":"f")+".webp";
 function whereText(){
  if(typeof bossArenaOn!=="undefined"&&bossArenaOn)return "迷途信使・封印戰";
  if(!castleHere())return "信使長廊";
  const w=Castle.world(),z=Castle.zone(w.zone),a=z?.prefix||z?.name||"",b=(typeof ZONES!=="undefined"&&ZONES.rooms?.[w.room]?.name)||"";
  return !b?a:b.startsWith(a)?b:a+"・"+b;
 }
 /* heroBar 的文字開頭已經是「Lv n」，角色頁上面寫過了，這裡只留經驗 */
 const xpText=t=>{const rest=t.replace(/^Lv\s*\d+\s*/,"");return /^\d/.test(rest)?"經驗 "+rest:rest};
 function renderChar(){
  const box=el("charSheet");if(!box||typeof S==="undefined"||!JOBS[S.job])return;
  const j=JOBS[S.job],bar=heroBar(),src=portraitSrc(S.job,S.gender);
  const equip=GEAR_SLOTS.map(([slot,label])=>{
   const g=gearById(wornId(slot));
   return g?`<span class="ui-slot-ico ui-rare-${g.rare}" title="${label}：${htmlText(g.name)}"><img src="${gearIcon(g)}" alt="${label}：${htmlText(g.name)}"></span>`
    :`<span class="ui-slot-ico is-none" data-ico="${slot}" title="${label}：沒有" aria-label="${label}：沒有"></span>`}).join("");
  const stats=[["chest","寶物",S.loot.own.length+" 件"]];
  if(typeof Lore!=="undefined"&&typeof LORE_CARDS!=="undefined")stats.push(["card","知識卡",Lore.count()+"／"+LORE_CARDS.length]);
  if(castleHere()){
   const z=Castle.zone(Castle.world().zone);
   stats.push(["map","地圖探索",Castle.evalProgress(z?.chapter==="ch1"?"ch1":"pro").pct+"%"]);
  }
  stats.push(["check","點亮房間",S.lit.length+"／"+ROOMS.length]);
  const html=`<div class="ui-sheet-top"><div class="ui-portrait"><img src="${src}" alt="${j.name}立繪"></div>
   <div class="ui-who"><b class="ui-name">${j.name}</b><span class="ui-sub">${htmlText(S.gender)}・${htmlText(S.cls)} 班</span>
   <div class="ui-lv"><b>Lv ${bar.lv}</b><span class="ui-meter" role="progressbar" aria-label="戰鬥經驗" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${bar.pct}"><i style="transform:scaleX(${bar.pct/100})"></i></span></div>
   <small>${htmlText(xpText(bar.text))}</small></div></div>
   <div class="ui-equip" role="group" aria-label="目前裝備">${equip}</div>
   <dl class="ui-stats">${stats.map(([ico,k,v])=>`<div><dt data-ico="${ico}">${k}</dt><dd>${htmlText(v)}</dd></div>`).join("")}</dl>
   <p class="ui-where" data-ico="pin">${htmlText(whereText())}</p>`;
  box.innerHTML=html;
  /* 「擊倒」「印記」兩格要同時放好：晚一步補，會多出一排把立繪擠小（使用者 2027-01-01：進選單人物突然縮小） */
  if(typeof Treasure!=="undefined")Treasure.renderStats();
 }

 /* ---------- 存檔格：頭像＋所在區與探索百分比 ---------- */
 const ZONE_NAME={gate:"城門",hall:"信使大廳",map:"地圖室",sort:"分揀室",reply:"回信室",trunk:"主幹",ch1:"石骨迴廊"};
 function slotPlace(s){
  const data=s?.data,c=data?.classes?.[s.cls],castle=c?.castle||data?.castle;
  if(!castle?.zone||typeof Castle==="undefined")return null;
  const key=zoneKey(castle.zone),chapter=key==="ch1"?"ch1":"pro";
  let seen=0,total=0;
  for(const z of Object.values(Castle.zones)){
   if(z.chapter!==chapter||!z.built)continue;
   const rooms=Object.values(z.rooms).filter(r=>r.built),got=new Set(castle.zones?.[z.id]?.seen||[]);
   total+=rooms.length;seen+=rooms.filter(r=>got.has(r.id)).length;
  }
  return {key,name:castle.zone==="cloud-pier"?"雲渡口":ZONE_NAME[key],pct:total?Math.round(seen*100/total):0};
 }
 function slotArt(s){
  if(!s)return {face:"",zone:""};
  const job=s.job==="engineer"?"mechanic":s.job;
  let place=null;try{place=slotPlace(s)}catch(e){/* 舊紀錄缺資料：只少這一塊，其他照樣顯示 */}
  return {face:`<i class="ui-face" aria-hidden="true"><img src="${portraitSrc(job,s.gender)}" alt="" loading="lazy"></i>`,
   zone:place?`<i class="ui-zone" data-ico="zone-${place.key}" style="--badge:${COLORS[place.key]}">${place.name}<b>探索 ${place.pct}%</b></i>`:""};
 }

 /* ---------- 裝備頁 ---------- */
 let peekId=null,keepPeek=false,swapNext=false;
 function swap(){swapNext=true}
 function peek(id){
  peekId=id;keepPeek=true;renderEquip();
  el("equip").querySelector(`[data-lack="${id}"]`)?.focus({preventScroll:true});
 }
 function diffChips(pick){
  if(!pick||gearWorn(pick.id))return "";
  const worn=wornGear(),now=heroNumbers(gearMods(worn),wornId("weapon"));
  const next=heroNumbers(gearMods([...worn.filter(g=>g.slot!==pick.slot),pick]),pick.slot==="weapon"?pick.id:wornId("weapon"));
  const chips=next.map(([k,v],i)=>{
   if(v===now[i][1])return "";
   const up=better(k,v,now[i][1]);
   return `<span class="ui-diff ${up?"up":"down"}">${k} ${now[i][1]}→${v} ${up?"↑":"↓"}</span>`}).join("");
  return chips?`<span class="ui-diffs" aria-label="和現在身上的差別">${chips}</span>`:"";
 }
 /* renderEquip 每次重畫完呼叫（在還原捲動位置之前） */
 function afterEquip(root,{all,pick}){
  if(!keepPeek)peekId=null;keepPeek=false;
  const box=root.querySelector(".gear-cards"),detail=root.querySelector(".gear-detail");
  const lack=box?all.filter(g=>!gearOwned(g)):[];
  for(const g of lack){
   const b=document.createElement("button");b.type="button";b.className="gear-lack r"+g.rare+(g.id===peekId?" pick":"");b.dataset.lack=g.id;
   b.setAttribute("aria-label","還沒拿到的"+GEAR_RARE[g.rare].name+"裝備，"+gearFrom(g));
   b.innerHTML=`<img src="${gearIcon(g)}" alt="" loading="lazy"><b>？？？</b><em>${htmlText(gearFrom(g))}</em>`;
   b.addEventListener("click",()=>peek(g.id));box.append(b);
  }
  const hidden=lack.find(g=>g.id===peekId);
  if(hidden&&detail){
   box.querySelectorAll(".gear-card.pick").forEach(c=>c.classList.remove("pick"));
   detail.className="gear-detail is-lack r"+hidden.rare;
   detail.innerHTML=`<i class="ui-big"><img src="${gearIcon(hidden)}" alt=""></i><p><b>還沒拿到</b><small>${GEAR_RARE[hidden.rare].name}</small><span class="from">${htmlText(gearFrom(hidden))}</span><span class="from">拿到之後才看得到名字和效果。</span></p>`;
  }else if(pick&&detail){
   const big=document.createElement("i");big.className="ui-big";big.setAttribute("aria-hidden","true");big.innerHTML=`<img src="${gearIcon(pick)}" alt="">`;
   detail.prepend(big);
   detail.querySelector("p")?.insertAdjacentHTML("beforeend",diffChips(pick));
  }
  if(swapNext){
   swapNext=false;const doll=root.querySelector("#gearDoll");
   if(doll&&!still()){doll.classList.add("ui-swap");
    const f=document.createElement("div");f.className="ui-doll-flash";f.setAttribute("aria-hidden","true");f.style.setProperty("--h",(doll.offsetHeight||160)+"px");doll.after(f);
    setTimeout(()=>f.remove(),380)}
  }
 }

 /* ---------- 設定分頁 ---------- */
 function setTab(name){ /* 使用者換分頁才會呼叫；重開面板沿用上次那一頁、不動捲動位置 */
  const card=document.querySelector("#settingsPanel .settings-card");if(!card)return;
  card.dataset.tab=name;
  card.querySelectorAll("[data-set-tab]").forEach(b=>{const on=b.dataset.setTab===name;b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1});
  if(typeof cancelKeyCapture==="function")cancelKeyCapture();
  const body=card.querySelector(".set-body");if(body)body.scrollTop=0;
 }

 /* ---------- 結算：數字滾動、印章落下，按一下全部跳過（文字內容不變） ---------- */
 function wrapNumbers(node){
  const walk=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),texts=[];
  while(walk.nextNode())if(/\d/.test(walk.currentNode.nodeValue))texts.push(walk.currentNode);
  const spans=[];
  for(const t of texts){
   const frag=document.createDocumentFragment();
   for(const part of t.nodeValue.split(/(\d+)/)){
    if(!part)continue;
    if(/^\d+$/.test(part)){const s=document.createElement("span");s.className="ui-num";s.textContent=part;spans.push(s);frag.append(s)}
    else frag.append(part);
   }
   t.replaceWith(frag);
  }
  return spans;
 }
 /* 把元素裡的數字從 0 滾到原本的值；回傳「馬上跳到底」的函式 */
 function roll(node,ms=520,delay=0){
  const spans=wrapNumbers(node);
  if(!spans.length||still())return ()=>{};
  let stop=false;const t0=performance.now()+delay;
  const end=()=>{stop=true;spans.forEach(s=>{s.classList.remove("is-rolling");s.removeAttribute("data-show")})};
  spans.forEach(s=>{s.classList.add("is-rolling");s.dataset.show="0"});
  const step=now=>{
   if(stop)return;
   const k=Math.max(0,Math.min(1,(now-t0)/ms)),e=1-(1-k)*(1-k);
   spans.forEach(s=>{s.dataset.show=String(Math.round(+s.textContent*e))});
   if(k<1&&spans[0].isConnected)requestAnimationFrame(step);else end();
  };
  requestAnimationFrame(step);return end;
 }
 function stamp(box){
  if(box.querySelector(":scope>.ui-stamp"))return null;
  const s=document.createElement("i");s.className="ui-stamp";s.setAttribute("aria-hidden","true");box.append(s);return s;
 }
 function pop(node){node.classList.remove("ui-pop");void node.offsetWidth;node.classList.add("ui-pop")}
 let skipResult=null;
 function dressResult(box){
  box.dataset.ui="1";
  if(box.classList.contains("is-lesson"))return;
  stamp(box);
  const ends=[...box.querySelectorAll(".q-got li")].map((li,i)=>roll(li,520,i*80));
  const loot=box.querySelector(".q-loot p>span");if(loot)ends.push(roll(loot,520,120));
  let done=false;
  const thud=setTimeout(()=>{if(!done&&box.isConnected&&typeof playCue==="function")playCue("prop-stamp")},still()?0:640);
  skipResult=()=>{
   if(done||!box.isConnected)return;done=true;clearTimeout(thud);box.classList.add("ui-done");ends.forEach(f=>f());
  };
  box.addEventListener("pointerdown",skipResult);
 }
 addEventListener("keydown",()=>{skipResult?.()},true);

 /* ---------- 面板開關：開的時候選項依序滑入，關的時候框淡出 ---------- */
 const PANELS=["pausePanel","settingsPanel","slotPanel","helpPanel","teacherPanel","roomPanel","jobPanel","bossMissingPanel","proofPanel"];
 const rects=new Map(),timers=new Map();
 function ghost(rect){
  if(!rect||still())return;
  const g=document.createElement("div");g.className="ui-ghost";g.setAttribute("aria-hidden","true");g.style.zIndex="79";
  Object.assign(g.style,{left:rect.left+"px",top:rect.top+"px",width:rect.width+"px",height:rect.height+"px"});
  document.body.append(g);setTimeout(()=>g.remove(),190);
 }
 function watchPanel(panel){
  if(!panel)return;
  const card=panel.querySelector(".help-card");let open=!panel.classList.contains("hidden");
  const measure=()=>{if(panel.classList.contains("hidden")||!card)return;const r=card.getBoundingClientRect();if(r.width)rects.set(panel,{left:card.offsetLeft+panel.offsetLeft,top:card.offsetTop+panel.offsetTop,width:card.offsetWidth,height:card.offsetHeight})};
  if(card&&window.ResizeObserver)new ResizeObserver(measure).observe(card);
  new MutationObserver(()=>{
   const now=!panel.classList.contains("hidden");if(now===open)return;open=now;
   if(!now){panel.classList.remove("ui-opening");ghost(rects.get(panel));return}
   panel.classList.add("ui-opening");clearTimeout(timers.get(panel));timers.set(panel,setTimeout(()=>panel.classList.remove("ui-opening"),420));
   if(panel.id==="pausePanel")renderChar();
  }).observe(panel,{attributes:true,attributeFilter:["class"]});
 }

 /* ---------- 血條：受擊閃一下、升級時徽章發光 ---------- */
 function restart(node,cls,ms){node.classList.remove(cls);void node.offsetWidth;node.classList.add(cls);setTimeout(()=>node.classList.remove(cls),ms)}
 function watchHud(){
  const badge=el("hudLvBadge"),hp=el("hudHpBarWrap"),hud=el("domHud");if(!badge||!hp||!hud)return;
  new MutationObserver(()=>{
   const lv=+(badge.textContent.match(/\d+/)||[0])[0];
   if(S.run===lastRun&&lastLv&&lv>lastLv){restart(badge,"ui-levelup",1700);restart(badge.parentElement,"ui-levelup",1700)}
   lastRun=S.run;lastLv=lv;
  }).observe(badge,{childList:true,characterData:true,subtree:true});
  lastHp=+hp.getAttribute("aria-valuenow");
  new MutationObserver(()=>{
   const v=+hp.getAttribute("aria-valuenow");
   if(v<lastHp&&!still())restart(hud,"ui-hit",300);
   lastHp=v;
  }).observe(hp,{attributes:true,attributeFilter:["aria-valuenow"]});
 }

 function init(){
  PANELS.forEach(id=>watchPanel(el(id)));
  watchHud();
  const equip=el("equip");
  if(equip){let shown=false;new MutationObserver(()=>{
   const now=!equip.classList.contains("hidden");if(now===shown)return;shown=now;
   if(now){equip.classList.add("ui-opening-equip");setTimeout(()=>equip.classList.remove("ui-opening-equip"),420)}
  }).observe(equip,{attributes:true,attributeFilter:["class"]})}
  const quest=el("questUi");
  if(quest)new MutationObserver(()=>{const b=quest.querySelector(".q-box.is-result:not([data-ui])");if(b)dressResult(b)}).observe(quest,{childList:true,subtree:true});
  const bfTitle=el("bfTitle"),boss=el("bossUi");
  if(bfTitle&&boss)new MutationObserver(()=>{
   if(bfTitle.textContent==="封印完成！")stamp(boss);else boss.querySelector(":scope>.ui-stamp")?.remove();
  }).observe(bfTitle,{childList:true,characterData:true,subtree:true});
  const tabs=document.querySelector("#settingsPanel .ui-tabs");
  if(tabs){
   tabs.addEventListener("click",e=>{const b=e.target.closest("[data-set-tab]");if(b)setTab(b.dataset.setTab)});
   tabs.addEventListener("keydown",e=>{
    if(!/^Arrow(Left|Right)$/.test(e.key))return;
    const list=[...tabs.querySelectorAll("[data-set-tab]")],i=list.indexOf(document.activeElement);if(i<0)return;
    e.preventDefault();const next=list[(i+(e.key==="ArrowRight"?1:list.length-1))%list.length];setTab(next.dataset.setTab);next.focus();
   });
   setTab("control");
  }
  /* 有掛 touchstart，iOS 才會在按下的當下套用 :active */
  document.addEventListener("touchstart",()=>{},{passive:true});
  syncZone();setInterval(syncZone,250);
 }
 init();
 return {zone,zoneColor,zoneHex,syncZone,renderChar,slotArt,afterEquip,peek,swap,setTab,roll,stamp,pop,COLORS};
})();
