"use strict";
/* v73 資料驅動探索關卡引擎：關卡資料在 quest-rooms.js，守衛招式在 quest-foes.js。
   流程：NPC 給線索 → 沿路看四樣東西 → 守衛出題（一到多頁：sort / order / pick / fill） → 必須對戰 → 打贏才點亮與領獎。
   關卡裡只用城堡的說法；課本名詞只在打贏後的結算面板出現。 */
let activeQuestId=null;
const CIRCLED_NUMS=["①","②","③","④","⑤","⑥"];
const circledNum=i=>CIRCLED_NUMS[i]||String(i+1);

function questState(id){
  id=id||activeQuestId||"pro-01";
  if(!isRecord(S.quest))S.quest={};
  if(!isRecord(S.quest[id]))S.quest[id]={talk:false,found:[],pass:false,lose:0};
  return S.quest[id];
}
function questRef(roomOrId){
  if(roomOrId&&typeof roomOrId==="object")return roomOrId;
  return questRoomData(roomOrId||activeQuestId||"pro-01");
}
function questPages(roomOrId){
  const r=questRef(roomOrId);if(!r||!r.quiz)return [];
  return Array.isArray(r.quiz)?r.quiz:[r.quiz];
}
function questLeft(roomOrId){
  const r=questRef(roomOrId);if(!r)return 0;
  const q=questState(r.id);
  return (r.props||[]).filter(p=>!q.found.includes(p.id)).length;
}
function questBossHp(lose,roomOrId){
  const r=questRef(roomOrId),B=r.boss;
  return Math.round((B.hp[S.job]||B.hp.builder)*Math.max(B.weakest,1-B.weaken*lose));
}
/* 五關守衛共用的難度：出手間隔、破綻長度、傷害的倍率。只調這三項，預告時間不變——變密、變痛，但一樣看得懂、躲得掉。
   戰敗後守衛仍會逐次變弱（各關 weaken／weakest），不會卡關 */
const QUEST_HARD={gap:.78,open:.92,dmg:1.12};
/* v83 城門解謎版分在三支程式（zones／zones-rooms／zones-square）。十五個房間、房裡用到的機關、守衛廳的類別都登記好才算載入完整；
   首頁的更新提示和進場檢查共用。缺一支就走重新載入，不碰存檔。
   （中途出錯的程式會讓宣告停在「還不能讀」的狀態，連 typeof 都會丟例外，所以整段包 try） */
const ZONE_ROOM_IDS=["bridge","court","square","tower1","tower2","tower3","water1","water2","water3","belfry1","belfry2","belfry3","engine1","engine2","engine3"];
function zonesReady(){
  try{return typeof SquareRoom==="function"&&
    ZONE_ROOM_IDS.every(id=>ZONES.rooms[id]?.things.every(d=>typeof ZONE_PARTS[d.type]==="function"))}
  catch(e){return false}
}
/* 關卡資料、場景、樣式或引擎少一樣（舊快取、沒網路、該關尚未製作）就不能進場，見 game.js roomFailed */
function canStartQuest(id){
  if(id==="pro-01"&&!zonesReady())return false;
  if(typeof questRoomData!=="function"||typeof questImg!=="function"||typeof questTexMap!=="function"||typeof bossShuffle!=="function"||
    !phaserGame||!BattleScene||typeof QUEST_MOVES==="undefined"||!$("questUi")||
    getComputedStyle(document.documentElement).getPropertyValue("--quest-css").trim()!=="73")return false;
  const room=questRoomData(id),pages=room&&questPages(room),moves=room?.boss?.moves;
  if(!pages?.length||pages.length!==STUDY_PAGES[id]||!Array.isArray(moves)||!moves.length||
    !moves.every(name=>typeof QUEST_MOVES[name]?.wind==="function"&&room.boss.moveParams?.[name]))return false;
  try{return pages.every(q=>{
    const type=q?.type||"sort";
    if(!q||!Object.hasOwn(QUEST_QUIZ,type))return false;
    const bank=type==="order"?q.groups:typeof q.items==="function"?q.items(0,[]):q.items;
    if(!Array.isArray(bank)||!bank.length)return false;
    if(type==="sort")return !!q.options?.length;
    return bank.every(item=>!!(type==="order"?item?.steps:type==="fill"?item?.rows:item?.options)?.length);
  })}catch(e){return false}
}
function startQuest(id){
  id=id||"pro-01";
  if(!roomUnlock(id).open){lockedMsg(id);return}
  if(!canStartQuest(id)){roomFailed(id);return}
  if(battleScene?.mode==="explore"&&battleScene.hero?.active)S.posX=Math.round(battleScene.hero.x);
  activeQuestId=id;questState(id);
  Gates.enter(id);journalLocation(id);save(true);resetBattleInput();
  battleActive=true;bossArenaOn=false;currentRoom=null;
  $("battleResult").textContent="";$("courseMsg").textContent="";setMsg("");
  showScreen("scr-game");$("topbar").classList.add("hidden");setBg("battle");playSfx("door");
  if(typeof Zones!=="undefined"&&Zones.active(id))Zones.start(); /* v82 城門解謎版（開關開著才走） */
  else if(typeof CASTLE!=="undefined"&&CASTLE.on&&Castle.zone(id)?.enter)Castle.zone(id).enter(); /* v85 大地圖上的分區 */
  else phaserGame.scene.start("Explore",sceneData("quest",id));
  requestAnimationFrame(()=>refreshScale());
}
function leaveQuest(extra={}){
  activeQuestId=null;journalLocation("hall");save(true);QuestUi.close();resetBattleInput();
  phaserGame.scene.start("Explore",{...sceneData("explore"),...extra});
}

/* 兩個生活例子（分揀室是四色卡）；結算第二拍與線索頁共用 */
function questLifeHtml(res){
  if(res.cards)return `<div class="q-life is-cards">${res.cards.map(c=>`<p class="is-${c.kind}">${QUEST_ICON[c.icon]||""}<b>${htmlText(c.title)}</b><span>${htmlText(c.sub)}</span></p>`).join("")}</div>`;
  return `<div class="q-life">${(res.life||[]).map(x=>`<p><b>${htmlText(x.t)}</b><span>${htmlText(x.d)}</span></p>`).join("")}</div>`;
}
/* 城門的結算與課堂筆記要講同一套東西：解謎版開著時，「城堡裡」的例子是閥門、鏡子、斷線的電報機那一版（zones-square），
   關掉開關才用 quest-rooms 原本的表。分區程式沒載齊就先不列城門，免得寫出場景裡沒有的東西 */
function questResult(id){
  const room=questRoomData(id);if(!room?.result||id!=="pro-01")return room?.result;
  if(!zonesReady())return null;
  return Zones.active(id)?squareResult(room):room.result;
}
/* 線索頁的「課堂筆記」：點亮過的關，結算的那句話、生活例子與完整對照表 */
function questNotesHtml(){
  if(typeof questRoomData!=="function")return "";
  const note=({name,res})=>{
    const rows=(res.rows||[]).map(row=>`<section class="is-${row.kind||"self"}"><h4>${QUEST_ICON[row.icon]||""}${htmlText(row.title)}</h4><p class="q-sub">${htmlText(row.sub||"")}</p><p><b>城堡裡</b>${htmlText(row.castle||"")}</p><p><b>生活中</b>${htmlText(row.life||"")}</p><p class="q-mem">${htmlText(row.mem||"")}</p></section>`).join("");
    return `<details class="q-note-room"><summary>${htmlText(name)}：${htmlText(res.core||"")}</summary>${questLifeHtml(res)}<h5>${htmlText(res.heading||"")}</h5><div class="q-map">${rows}</div>${res.html?`<div class="q-result-extra">${res.html}</div>`:""}</details>`;
  };
  const prologue=ROOMS.filter(r=>S.lit.includes(r.id)).map(r=>({name:r.name,res:questResult(r.id)})).filter(n=>n.res);
  const boards=typeof Chapter1!=="undefined"&&Chapter1.solvedBoards?Chapter1.solvedBoards():[];
  const boardHtml=boards.length?`<div class="ch1-note-boards"><h5>第 1 章解開的網頁石板（點開重看）</h5><div class="ch1-note-btns">${boards.map(b=>`<button type="button" onclick="Ch1BoardView.openSaved('${htmlText(b.zone)}','${htmlText(b.roomId)}',this)">${htmlText(b.title)}</button>`).join("")}</div></div>`:"";
  return [...prologue,...(typeof Chapter1!=="undefined"?Chapter1.notes():[])].map(note).join("")+boardHtml;
}

/* ===== 可插換題型：統一介面 { deal(quiz,fails,last), init(quiz,deal), render(quiz,deal,state,root,api), canSubmit(quiz,deal,state), judge(quiz,deal,state,room), key(e,ctx) } ===== */
const QUEST_QUIZ={
  /* 分類題：layout="grid"（城門 2×2 清單，不變）或 layout="step"（逐封版面：①～④ 分頁鈕 + 中間大字 + 下方 N 顆大鈕 ≥130×46） */
  sort:{
    deal(quiz,fails=0,last=[]){
      const reduce=fails>=(quiz.reduceAt??3),opts=quiz.options||[];
      const ansOf=it=>it.ans!==undefined?it.ans:Number(!!it.far);
      if(quiz.perCat){
        const n=reduce?quiz.perCat[1]:quiz.perCat[0];
        const pick=cat=>bossShuffle(quiz.items.filter(i=>ansOf(i)===cat)).sort((a,b)=>last.includes(a.id)-last.includes(b.id)).slice(0,n);
        return bossShuffle(opts.flatMap((_,cat)=>pick(cat)));
      }
      const total=reduce?(quiz.reducedCount||Math.max(2,Math.floor((quiz.count||4)/2))):(quiz.count||4);
      const minCat=reduce?Math.min(quiz.minCategories||1,total):(quiz.minCategories||1);
      for(let tries=0;tries<20;tries++){
        const picked=bossShuffle(quiz.items).sort((a,b)=>last.includes(a.id)-last.includes(b.id)).slice(0,total);
        if(new Set(picked.map(ansOf)).size>=minCat)return picked;
      }
      return bossShuffle(quiz.items).slice(0,total);
    },
    init(quiz,deal){return {picks:Array(deal.length).fill(null),at:0,optAt:0,opts:quiz.options||[],layout:quiz.layout||"grid"}},
    canSubmit(_q,_d,s){return !s.picks.includes(null)},
    render(quiz,deal,s,root,api){
      if(s.layout==="step"){this.renderStep(quiz,deal,s,root,api);return}
      const opts=quiz.options||[],multi=opts.length>2,room=api.room;
      const body=document.createElement("ul");
      body.className="q-items"+(multi?" is-multi":"");
      if(multi)body.style.setProperty("--q-cols",String(opts.length));
      body.innerHTML=deal.map((it,i)=>{
        const imgSrc=it.img||(room?questImg(room,"item-"+it.id):"");
        const img=imgSrc&&!quiz.noItemImg?`<img src="${htmlText(imgSrc)}" alt="" onerror="this.remove()">`:"";
        const btns=opts.map((o,ci)=>{
          const icon=o.icon&&QUEST_ICON[o.icon]?QUEST_ICON[o.icon]:"";
          const farAttr=o.far!==undefined?` data-far="${o.far}"`:"";
          const toneAttr=o.tone?` data-tone="${htmlText(o.tone)}"`:"";
          return `<button type="button" data-cat="${ci}"${farAttr}${toneAttr} aria-pressed="false">${icon}${htmlText(o.label)}</button>`;
        }).join("");
        return `<li data-i="${i}">${img}<b>${htmlText(it.name)}</b><span class="q-opts">${btns}</span></li>`;
      }).join("");
      /* N=2 保留原本平坦 li > button 結構，樣式與城門 v72 完全一致 */
      if(!multi)body.querySelectorAll(".q-opts").forEach(span=>span.replaceWith(...span.childNodes));
      root.append(body);
      body.addEventListener("click",e=>{
        const b=e.target.closest("button[data-cat]");if(!b||!api.ready())return;b.blur();
        this.choose(s,+b.closest("li").dataset.i,+b.dataset.cat,api);
      });
      this.sync(s,root,api);
    },
    renderStep(quiz,deal,s,root,api){
      const opts=quiz.options||[];
      const wrap=document.createElement("div");wrap.className="q-sort-step";
      const tabs=deal.map((_,i)=>`<button type="button" class="q-step-tab" data-tab="${i}" aria-pressed="false">${circledNum(i)}</button>`).join("");
      const btns=opts.map((o,ci)=>{
        const icon=o.icon&&QUEST_ICON[o.icon]?QUEST_ICON[o.icon]:"";
        const toneAttr=o.tone?` data-tone="${htmlText(o.tone)}"`:"";
        const sub=o.sub?`<small class="q-step-sub">${htmlText(o.sub)}</small>`:"";
        const lbl=o.sub?`<span class="q-step-lbl"><b>${htmlText(o.label)}</b>${sub}</span>`:htmlText(o.label);
        return `<button type="button" class="q-step-opt" data-cat="${ci}"${toneAttr} aria-pressed="false">${icon}${lbl}</button>`;
      }).join("");
      wrap.innerHTML=`<div class="q-tabs" role="tablist" aria-label="題目切換">${tabs}</div><div class="q-step-card" role="status" aria-live="polite"><p class="q-step-name"></p></div><div class="q-step-opts">${btns}</div>`;
      root.append(wrap);
      wrap.addEventListener("click",e=>{
        const b=e.target.closest("button");if(!b||!api.ready())return;b.blur();
        if(b.dataset.tab!==undefined){s.at=+b.dataset.tab;this.sync(s,api.root(),api)}
        else if(b.dataset.cat!==undefined){s.optAt=+b.dataset.cat;this.choose(s,s.at,+b.dataset.cat,api)}
      });
      this.sync(s,root,api);
    },
    choose(s,i,cat,api){
      const next=s.picks.findIndex((p,k)=>p===null&&k!==i);
      s.picks[i]=cat;s.at=next<0?i:next;
      this.sync(s,api.root(),api);api.onPick?.(s.picks);
    },
    sync(s,root,api){
      if(s.layout==="step"){
        const deal=api.deal||[],cur=deal[s.at];
        const nm=root.querySelector(".q-step-name");
        if(nm)nm.textContent=cur?(cur.text||cur.name||""):"";
        root.querySelectorAll(".q-step-tab").forEach((b,i)=>{
          const done=s.picks[i]!==null;
          b.classList.toggle("is-cur",i===s.at);
          b.classList.toggle("is-done",done);
          b.setAttribute("aria-pressed",String(i===s.at));
          b.textContent=circledNum(i)+(done?" ✓":"");
        });
        root.querySelectorAll(".q-step-opt").forEach((b,ci)=>{
          b.classList.toggle("is-at",ci===s.optAt&&isDesktop());
          b.setAttribute("aria-pressed",String(s.picks[s.at]===ci));
        });
        api.syncSubmit();
        return;
      }
      root.querySelectorAll(".q-items li").forEach((li,i)=>{
        li.classList.toggle("is-at",i===s.at&&isDesktop());
        li.querySelectorAll("button[data-cat]").forEach(b=>b.setAttribute("aria-pressed",String(s.picks[i]===+b.dataset.cat)));
      });
      api.syncSubmit();
    },
    judge(quiz,deal,s,room){
      const ansOf=it=>it.ans!==undefined?it.ans:Number(!!it.far);
      const bad=deal.filter((it,i)=>ansOf(it)!==s.picks[i]);
      if(!bad.length)return {ok:true};
      const it=Phaser.Math.RND.pick(bad),imgSrc=it.img||(room?questImg(room,"item-"+it.id):"");
      const title=quiz.wrongTitle?quiz.wrongTitle(it):"「"+(it.name||it.text)+"」分錯了";
      const img=imgSrc&&!quiz.noItemImg?`<img src="${htmlText(imgSrc)}" alt="" onerror="this.remove()">`:"";
      const quote=s.layout==="step"?`<p class="q-wrong-item">「${htmlText(it.text||it.name||"")}」</p>`:"";
      return {ok:false,item:it,title,body:`<div class="q-wrong${img?"":" is-text"}">${img}${quote}<p>${htmlText(it.why)}</p></div>`};
    },
    key(e,ctx){
      const {s,is,ok,eat,api}=ctx,n=ctx.deal.length,cols=s.opts.length;
      if(s.layout==="step"){
        if(is("left","ArrowLeft")||is("right","ArrowRight")){
          eat();if(!e.repeat){const d=is("left","ArrowLeft")?-1:1;s.optAt=(s.optAt+d+cols)%cols;this.sync(s,api.root(),api)}return true;
        }
        if(e.code==="ArrowUp"||e.code==="ArrowDown"||e.code==="KeyW"||is("down")){
          eat();if(!e.repeat){const d=e.code==="ArrowUp"||e.code==="KeyW"?-1:1;s.at=(s.at+d+n)%n;this.sync(s,api.root(),api)}return true;
        }
        if(/^Digit[1-9]$/.test(e.code)){
          const idx=+e.code.slice(5)-1;if(idx<cols){eat();if(!e.repeat){s.optAt=idx;this.choose(s,s.at,idx,api)}return true}
        }
        if(ok){
          eat();if(e.repeat||!api.ready())return true;
          if(e.code!=="Space"&&this.canSubmit(null,ctx.deal,s)){api.submit();return true}
          this.choose(s,s.at,s.optAt,api);return true;
        }
        return false;
      }
      if(cols===2&&(is("left","ArrowLeft")||is("right","ArrowRight"))){
        eat();if(!e.repeat)this.choose(s,s.at,is("left","ArrowLeft")?0:1,api);return true;
      }
      if(cols>2&&(is("left","ArrowLeft")||is("right","ArrowRight"))){
        eat();if(!e.repeat){const cur=s.picks[s.at],d=is("left","ArrowLeft")?-1:1;
          this.choose(s,s.at,cur===null?(d>0?0:cols-1):(cur+d+cols)%cols,api)}return true;
      }
      if(cols>2&&/^Digit[1-9]$/.test(e.code)){
        const idx=+e.code.slice(5)-1;if(idx<cols){eat();if(!e.repeat)this.choose(s,s.at,idx,api);return true}
      }
      if(e.code==="ArrowUp"||e.code==="ArrowDown"||e.code==="KeyW"||is("down")){
        eat();s.at=(s.at+(e.code==="ArrowUp"||e.code==="KeyW"?n-1:1))%n;this.sync(s,api.root(),api);return true;
      }
      if(ok){eat();if(!e.repeat&&api.ready())api.submit();return true}
      return false;
    }
  },

  /* 排序題：2×2 四張卡，依先後點選標上 ①②③④，再點取消，送出判定 */
  order:{
    deal(quiz,fails=0,last=[]){
      const groups=quiz.groups||[],reduce=fails>=(quiz.reduceAt??3);
      const group=bossShuffle(groups).sort((a,b)=>last.includes(a.id)-last.includes(b.id))[0]||groups[0];
      const cards=bossShuffle(group.steps.map((text,orig)=>({text,orig})));
      const locked=reduce&&cards.length>1?[cards.findIndex(c=>c.orig===0)]:[];
      return {id:group.id,group,cards,locked};
    },
    init(_q,deal){return {order:[...deal.locked],at:0}},
    canSubmit(_q,deal,s){return s.order.length===deal.cards.length},
    render(_quiz,deal,s,root,api){
      const wrap=document.createElement("div");wrap.className="q-order";
      wrap.innerHTML=`<div class="q-ord-grid">${deal.cards.map((c,i)=>`<button type="button" class="q-ord-card" data-card="${i}" aria-pressed="false"${deal.locked.includes(i)?' data-lock="1"':""}><span class="q-ord-num" aria-hidden="true"></span><span class="q-ord-txt">${htmlText(c.text)}</span></button>`).join("")}</div>`;
      root.append(wrap);
      wrap.addEventListener("click",e=>{
        const b=e.target.closest("button[data-card]");if(!b||!api.ready())return;b.blur();
        this.toggle(deal,s,+b.dataset.card,api);
      });
      this.sync(deal,s,root,api);
    },
    toggle(deal,s,cardIdx,api){
      if(deal.locked.includes(cardIdx))return;
      const pos=s.order.indexOf(cardIdx);
      if(pos>=0)s.order.splice(pos,1);else s.order.push(cardIdx);
      s.at=cardIdx;
      this.sync(deal,s,api.root(),api);api.onPick?.(s);
    },
    sync(deal,s,root,api){
      root.querySelectorAll(".q-ord-card").forEach((b,i)=>{
        const pos=s.order.indexOf(i),lock=deal.locked.includes(i);
        b.classList.toggle("is-at",i===s.at&&isDesktop());
        b.classList.toggle("is-locked",lock);
        b.setAttribute("aria-pressed",String(pos>=0));
        b.querySelector(".q-ord-num").textContent=pos>=0?circledNum(pos):"";
      });
      api.syncSubmit();
    },
    judge(_quiz,deal,s){
      const g=deal.group;
      for(let pos=0;pos<deal.cards.length;pos++){
        const c=deal.cards[s.order[pos]];
        if(!c||c.orig!==pos){
          const why=(g.whyByPos&&g.whyByPos[pos])||"第 "+(pos+1)+" 步不是「"+(c?c.text:"")+"」，再想想先後順序！";
          return {ok:false,title:"第 "+(pos+1)+" 步排錯了",body:`<div class="q-wrong is-text"><p>${htmlText(why)}</p></div>`};
        }
      }
      return {ok:true};
    },
    key(e,ctx){
      const {s,deal,is,ok,eat,api}=ctx,nc=deal.cards.length;
      if(e.code==="Backspace"){
        for(let k=s.order.length-1;k>=0;k--){if(!deal.locked.includes(s.order[k])){eat();if(!e.repeat){s.order.splice(k,1);this.sync(deal,s,api.root(),api);api.onPick?.(s)}return true}}
        return false;
      }
      if(/^Digit[1-9]$/.test(e.code)){
        const idx=+e.code.slice(5)-1;
        if(idx<nc){eat();if(!e.repeat)this.toggle(deal,s,idx,api);return true}
      }
      if(is("left","ArrowLeft")||is("right","ArrowRight")||e.code==="ArrowUp"||e.code==="ArrowDown"||e.code==="KeyW"||is("down")){
        eat();
        const back=is("left","ArrowLeft")||e.code==="ArrowUp"||e.code==="KeyW";
        const step=e.code==="ArrowUp"||e.code==="ArrowDown"||e.code==="KeyW"||is("down")?2:1;
        s.at=(s.at+(back?nc-step:step))%nc;
        this.sync(deal,s,api.root(),api);return true;
      }
      if(ok){
        eat();if(e.repeat||!api.ready())return true;
        if(e.code!=="Space"&&this.canSubmit(null,deal,s)){api.submit();return true}
        this.toggle(deal,s,s.at,api);return true;
      }
      return false;
    }
  },

  /* 選擇題：一頁可放 1～2 小題，各三選一（或 N 選一） */
  pick:{
    deal(quiz,fails=0,last=[],lockedCorrect=[],missedGroups=[]){
      const items=typeof quiz.items==="function"?quiz.items(fails,last):(quiz.items||[]),reduce=!quiz.keepCorrect&&fails>=(quiz.reduceAt??3);
      const total=reduce?(quiz.reducedCount||1):(quiz.count||2);
      const keep=quiz.keepCorrect&&Array.isArray(lockedCorrect)?lockedCorrect.slice(0,total):[];
      const prevSet=new Set(last||[]),usedIds=new Set([...(last||[]),...keep.map(k=>k.id)]);
      const picked=keep.map(k=>({...k,locked:true}));
      const needGroups=keep.map(k=>k.origItem?.group).filter(Boolean);
      const allGroups=[...new Set(items.map(i=>i.group).filter(Boolean))];
      // 答錯的題優先換同概念（group）的另一題，且優先避開前一次剛答錯的 id
      const missed=quiz.keepCorrect&&Array.isArray(missedGroups)?missedGroups:[];
      for(const g of missed){
        if(picked.length>=total)break;
        const cand=bossShuffle(items.filter(i=>i.group===g&&!picked.some(p=>p.id===i.id)))
          .sort((a,b)=>(prevSet.has(a.id)-prevSet.has(b.id))||(usedIds.has(a.id)-usedIds.has(b.id)))[0];
        if(cand)picked.push(cand);
      }
      if(picked.length<total&&allGroups.length>=total){
        for(const g of bossShuffle(allGroups.filter(g=>!needGroups.includes(g)))){
          if(picked.length>=total)break;
          const c=bossShuffle(items.filter(i=>i.group===g&&!picked.some(p=>p.id===i.id)))
            .sort((a,b)=>(prevSet.has(a.id)-prevSet.has(b.id))||(usedIds.has(a.id)-usedIds.has(b.id)))[0];
          if(c)picked.push(c);
        }
      }
      if(picked.length<total){
        const rest=bossShuffle(items.filter(i=>!picked.some(p=>p.id===i.id)))
          .sort((a,b)=>(prevSet.has(a.id)-prevSet.has(b.id))||(usedIds.has(a.id)-usedIds.has(b.id)));
        picked.push(...rest.slice(0,total-picked.length));
      }
      return picked.map(it=>{
        if(it.locked)return it;
        const opts=it.shuffle?bossShuffle(it.options.map((label,orig)=>({label,orig}))):it.options.map((label,orig)=>({label,orig}));
        return {...it,origItem:it,shownOptions:opts,ansIndex:opts.findIndex(o=>o.orig===it.ans)};
      });
    },
    init(_q,deal){const picks=deal.map(it=>it.locked?it.ansIndex:null),at=deal.findIndex(it=>!it.locked);return {picks,at:at<0?0:at,deal}},
    canSubmit(_q,_d,s){return !s.picks.includes(null)},
    render(quiz,deal,s,root,api){
      if(quiz.introHtml){const intro=document.createElement("div");intro.className="q-intro-demo";intro.innerHTML=quiz.introHtml;root.append(intro)}
      const wrap=document.createElement("ul");wrap.className="q-picks";
      wrap.innerHTML=deal.map((it,ri)=>`<li data-row="${ri}"${it.locked?' class="is-locked"':""}><p class="q-pick-q">${deal.length>1?circledNum(ri)+" ":""}${it.locked?'<span class="badge ok-tag">已答對</span> ':""}${htmlText(it.prompt)}</p><div class="q-pick-opts">${it.shownOptions.map((o,oi)=>`<button type="button" data-opt="${oi}"${it.locked?" disabled":""} aria-pressed="false">${htmlText(o.label)}</button>`).join("")}</div></li>`).join("");
      root.append(wrap);
      wrap.addEventListener("click",e=>{
        const b=e.target.closest("button[data-opt]");if(!b||b.disabled||!api.ready())return;b.blur();
        this.choose(s,+b.closest("li").dataset.row,+b.dataset.opt,api,deal);
      });
      this.sync(s,root,api);
    },
    choose(s,ri,oi,api,deal){
      const list=deal||s.deal;
      if(list?.[ri]?.locked)return;
      const next=s.picks.findIndex((p,k)=>p===null&&k!==ri&&!list?.[k]?.locked);
      s.picks[ri]=oi;s.at=next<0?ri:next;
      this.sync(s,api.root(),api);api.onPick?.(s.picks);
    },
    sync(s,root,api){
      root.querySelectorAll(".q-picks li").forEach((li,ri)=>{
        li.classList.toggle("is-at",ri===s.at&&isDesktop());
        li.querySelectorAll("button[data-opt]").forEach((b,oi)=>b.setAttribute("aria-pressed",String(s.picks[ri]===oi)));
      });
      api.syncSubmit();
    },
    judge(_quiz,deal,s){
      const correctItems=[],wrongItems=[];
      for(let i=0;i<deal.length;i++){
        const it=deal[i];
        if(s.picks[i]===it.ansIndex)correctItems.push(it);
        else wrongItems.push({it,index:i,chosen:it.shownOptions[s.picks[i]]?.orig});
      }
      if(!wrongItems.length)return {ok:true,correctItems};
      const first=wrongItems[0],it=first.it;
      let demoBlock="";
      if(typeof it.demo==="function"){
        const d=it.demo(first.chosen,it);
        if(d&&d.html){
          demoBlock=`<div class="q-wrong-demo"><p class="q-wrong-demo-label">${htmlText(d.label||"石板實際顯示結果")}</p>${d.code?`<pre class="q-wrong-code">${htmlText(d.code)}</pre>`:""}<iframe class="q-wrong-frame" title="示範結果" sandbox="" referrerpolicy="no-referrer" srcdoc="${htmlText(d.html)}"></iframe></div>`;
        }
      }
      return {
        ok:false,
        correctItems,
        wrongGroups:wrongItems.map(w=>w.it.origItem?.group).filter(Boolean),
        title:(deal.length>1?"第 "+(first.index+1)+" 題":"這一題")+"選錯了",
        body:`<div class="q-wrong is-text"><p>${htmlText(it.why||"再想想看哪一個最符合！")}</p>${demoBlock}</div>`
      };
    },
    key(e,ctx){
      const {s,deal,is,ok,eat,api}=ctx;
      const unlocked=deal.map((it,i)=>it.locked?-1:i).filter(i=>i>=0);
      if(e.code==="ArrowUp"||e.code==="ArrowDown"||e.code==="KeyW"||is("down")){
        eat();
        if(!e.repeat&&unlocked.length){
          const pos=unlocked.indexOf(s.at),dir=e.code==="ArrowUp"||e.code==="KeyW"?-1:1;
          s.at=unlocked[(pos<0?0:pos+dir+unlocked.length)%unlocked.length];
          this.sync(s,api.root(),api);
        }
        return true;
      }
      if(deal[s.at]?.locked&&unlocked.length)s.at=unlocked[0];
      const cols=deal[s.at]?.shownOptions?.length||0;
      if(is("left","ArrowLeft")||is("right","ArrowRight")){
        eat();if(!e.repeat&&cols&&unlocked.length&&!deal[s.at]?.locked){const cur=s.picks[s.at],d=is("left","ArrowLeft")?-1:1;
          this.choose(s,s.at,cur===null?(d>0?0:cols-1):(cur+d+cols)%cols,api,deal)}return true;
      }
      if(/^Digit[1-9]$/.test(e.code)){
        const idx=+e.code.slice(5)-1;if(idx<cols){eat();if(!e.repeat&&unlocked.length&&!deal[s.at]?.locked)this.choose(s,s.at,idx,api,deal);return true}
      }
      if(ok){eat();if(!e.repeat&&api.ready())api.submit();return true}
      return false;
    }
  },

  /* 填空題：左欄放說明內容（HTML），右欄放選項；
     layout: "all"（全部列一起顯示） | "step"（一次只顯示目前那一格）；
     previewMode: "live"（即時預覽） | "submit"（送出後才畫） */
  fill:{
    deal(quiz,fails=0,last=[]){
      const items=typeof quiz.items==="function"?quiz.items(fails,last):(quiz.items||[]),reduce=fails>=(quiz.reduceAt??3);
      let item=bossShuffle(items).sort((a,b)=>last.includes(a.id)-last.includes(b.id))[0]||items[0];
      if(quiz.shuffleRows)item={...item,rows:item.rows.map(r=>{const options=bossShuffle(r.options);return {...r,options,ans:options.indexOf(r.options[r.ans])}})};
      const locked=reduce&&item.rows.length>1?[item.rows.length-1]:[];
      return {id:item.id,item,locked};
    },
    init(quiz,deal){
      const picks=deal.item.rows.map((r,i)=>deal.locked.includes(i)?r.ans:null);
      const at=picks.findIndex(p=>p===null);
      return {picks,at:at<0?0:at,layout:quiz.layout||"all",previewMode:quiz.previewMode||"live"};
    },
    canSubmit(_q,_d,s){return !s.picks.includes(null)},
    render(_quiz,deal,s,root,api){
      const item=deal.item,wrap=document.createElement("div");
      wrap.className="q-fill"+(s.layout==="step"?" is-step":" is-all");
      const rightHtml=s.layout==="step"?this.stepRightHtml(deal):this.allRightHtml(deal);
      const livePv=s.previewMode==="live"&&item.preview?'<div class="q-preview" role="region" aria-label="預覽" aria-live="polite"></div>':"";
      wrap.innerHTML=`<div class="q-fill-cols"><div class="q-fill-left"></div><div class="q-fill-right">${rightHtml}</div></div>${livePv}`;
      root.append(wrap);
      wrap.querySelector(".q-fill-left").addEventListener("click",e=>{
        const slot=e.target.closest("[data-fill-row]");if(!slot||!api.ready())return;
        const ri=+slot.dataset.fillRow;
        if(ri>=0&&ri<item.rows.length&&!deal.locked.includes(ri)){s.at=ri;this.sync(deal,s,api.root(),api)}
      });
      wrap.querySelector(".q-fill-right").addEventListener("click",e=>{
        const b=e.target.closest("button");if(!b||!api.ready())return;b.blur();
        if(b.dataset.tab!==undefined){const ri=+b.dataset.tab;if(!deal.locked.includes(ri)){s.at=ri;this.sync(deal,s,api.root(),api)}}
        else if(b.dataset.opt!==undefined){
          const ri=s.layout==="step"?s.at:+b.closest("li").dataset.row;
          this.choose(deal,s,ri,+b.dataset.opt,api);
        }
      });
      this.sync(deal,s,root,api);
    },
    allRightHtml(deal){
      return `<ul class="q-fill-rows">${deal.item.rows.map((r,ri)=>{
        const lock=deal.locked.includes(ri);
        return `<li data-row="${ri}"${lock?' class="is-locked"':""}><b>${htmlText(r.label)}${lock?"（已填）":""}</b><span class="q-fill-opts">${r.options.map((t,oi)=>`<button type="button" data-opt="${oi}" aria-pressed="false"${lock?" disabled":""}>${htmlText(t)}</button>`).join("")}</span></li>`;
      }).join("")}</ul>`;
    },
    stepRightHtml(deal){
      const tabs=deal.item.rows.map((r,ri)=>{
        const lock=deal.locked.includes(ri);
        return `<button type="button" class="q-step-tab" data-tab="${ri}" aria-pressed="false"${lock?' data-lock="1"':""}>${circledNum(ri)}</button>`;
      }).join("");
      return `<div class="q-tabs q-fill-tabs">${tabs}</div><p class="q-fill-cur"></p><div class="q-fill-step-opts"></div>`;
    },
    previewHtml(deal,s){
      const out=deal.item.preview?deal.item.preview(s.picks,deal.item):"";
      if(out&&typeof out==="object"&&"html" in out)return out.html;
      return htmlText(String(out??""));
    },
    choose(deal,s,ri,oi,api){
      if(deal.locked.includes(ri))return;
      s.picks[ri]=oi;
      const next=s.picks.findIndex((p,k)=>p===null&&k!==ri);
      s.at=next<0?ri:next;
      this.sync(deal,s,api.root(),api);api.onPick?.(s.picks);
    },
    sync(deal,s,root,api){
      const item=deal.item,left=root.querySelector(".q-fill-left");
      if(left){
        const raw=typeof item.left==="function"?item.left(item,s.picks,s.at):(item.left||"");
        if(raw)left.innerHTML=raw;
        else{
          const meta=item.meta?.length?`<div class="q-meta">${item.meta.map(t=>`<span>${htmlText(t)}</span>`).join("")}</div>`:"";
          left.innerHTML=(item.prompt?`<p class="q-fill-q">${htmlText(item.prompt)}</p>`:"")+meta;
        }
        left.querySelectorAll("[data-fill-row]").forEach(el=>el.classList.toggle("is-cur",+el.dataset.fillRow===s.at));
      }
      if(s.previewMode==="live"){
        const pv=root.querySelector(".q-preview");
        if(pv){
          const out=item.preview?item.preview(s.picks,item):"";
          if(out&&typeof out==="object"&&"html" in out)pv.innerHTML=out.html;
          else pv.textContent=String(out??"");
        }
      }
      if(s.layout==="step"){
        const row=item.rows[s.at];
        root.querySelectorAll(".q-fill-tabs .q-step-tab").forEach((b,ri)=>{
          const done=s.picks[ri]!==null;
          b.classList.toggle("is-cur",ri===s.at);
          b.classList.toggle("is-done",done);
          b.setAttribute("aria-pressed",String(ri===s.at));
          b.textContent=circledNum(ri)+(done?" ✓":"");
        });
        const curEl=root.querySelector(".q-fill-cur");
        if(curEl)curEl.textContent=row?row.label:"";
        const optsEl=root.querySelector(".q-fill-step-opts");
        if(optsEl&&row){
          optsEl.innerHTML=row.options.map((t,oi)=>`<button type="button" data-opt="${oi}" aria-pressed="${String(s.picks[s.at]===oi)}">${htmlText(t)}</button>`).join("");
        }
      }else{
        root.querySelectorAll(".q-fill-rows li").forEach((li,ri)=>{
          li.classList.toggle("is-at",ri===s.at&&isDesktop());
          li.querySelectorAll("button[data-opt]").forEach((b,oi)=>b.setAttribute("aria-pressed",String(s.picks[ri]===oi)));
        });
      }
      api.syncSubmit();
    },
    judge(quiz,deal,s){
      const isSubmitPv=(quiz.previewMode||s.previewMode)==="submit"&&!!deal.item.preview;
      const pvHtml=isSubmitPv?this.previewHtml(deal,s):"";
      for(let i=0;i<deal.item.rows.length;i++){
        const r=deal.item.rows[i];
        if(s.picks[i]!==r.ans){
          const whyText=typeof r.why==="function"?r.why(s.picks[i],r.options[s.picks[i]],deal.item):r.why;
          const pv=pvHtml?`<div class="q-preview is-bad">${pvHtml}</div>`:"";
          return {ok:false,title:"「"+r.label+"」選錯了",body:`${pv}<div class="q-wrong is-text"><p>${htmlText(whyText)}</p></div>`};
        }
      }
      return isSubmitPv?{ok:true,resultTitle:"畫出來了！完全正確",resultBody:`<div class="q-preview is-ok">${pvHtml}</div>`}:{ok:true};
    },
    key(e,ctx){
      const {s,deal,is,ok,eat,api}=ctx,rows=deal.item.rows,n=rows.length;
      if(e.code==="ArrowUp"||e.code==="ArrowDown"||e.code==="KeyW"||is("down")){
        eat();const dir=e.code==="ArrowUp"||e.code==="KeyW"?-1:1;
        for(let step=1;step<=n;step++){const cand=(s.at+dir*step+n)%n;if(!deal.locked.includes(cand)){s.at=cand;break}}
        this.sync(deal,s,api.root(),api);return true;
      }
      const opts=rows[s.at]?.options||[];
      if(is("left","ArrowLeft")||is("right","ArrowRight")){
        eat();if(!e.repeat&&opts.length){const cur=s.picks[s.at],d=is("left","ArrowLeft")?-1:1;
          this.choose(deal,s,s.at,cur===null?(d>0?0:opts.length-1):(cur+d+opts.length)%opts.length,api)}return true;
      }
      if(/^Digit[1-9]$/.test(e.code)){
        const idx=+e.code.slice(5)-1;if(idx<opts.length){eat();if(!e.repeat)this.choose(deal,s,s.at,idx,api);return true}
      }
      if(ok){eat();if(!e.repeat&&api.ready())api.submit();return true}
      return false;
    }
  }
};

/* ===== 對話框、試煉盤、結算：蓋在遊戲畫面下半部，開著時角色不動 ===== */
const QuestUi={
  mode:"",lock:0,state:null,room:null,quizDef:null,quizDeal:null,quizType:null,handlers:null,
  get open(){return !!this.mode},
  root(){return $("questUi")},
  show(mode,html){
    const root=this.root();
    if(!this.mode){resetBattleInput();resetSceneKeys()}
    this.mode=mode;this.lock=performance.now()+260; /* 打開的那一下按鍵不可以順便翻頁 */
    root.className="quest-ui q-"+mode;root.innerHTML=html;root.hidden=false;
    $("scr-game").classList.add("quest-talk");
  },
  close(){
    const root=this.root();if(!root||!this.mode)return;
    this.mode="";this.state=null;this.quizDef=null;this.quizDeal=null;this.quizType=null;this.handlers=null;
    root.hidden=true;root.innerHTML="";root.className="quest-ui";
    $("scr-game").classList.remove("quest-talk");
  },
  /* who＝keeper、statue／boss，或關卡 props 其中一樣 */
  say(who,lines,done,room){
    const r=questRef(room||this.room);this.room=r;
    const prop=r?.props?.find(p=>p.id===who);
    const faceFile=prop?(prop.file||who):who==="keeper"?r?.scene?.keeper?.face:r?.scene?.bossFace;
    const speaker=prop?prop.name:(r?.talk?.[who]||who);
    this.show("say",`<div class="q-box" role="dialog" aria-label="對話"><img class="q-face" src="${questImg(r,faceFile||who)}" alt="" onerror="this.remove()"><div class="q-line"><b>${htmlText(speaker)}</b><p id="questLine" role="status"></p></div><button type="button" class="q-next">繼續</button></div>`);
    this.state={lines:[].concat(lines),i:0,done};
    this.root().firstChild.addEventListener("click",()=>this.next());
    this.line();
  },
  line(){
    const s=this.state;$("questLine").textContent=s.lines[s.i];playCue("npc-talk");
    if(s.names)this.root().querySelector(".q-line b").textContent=s.names[s.i]; /* 字條裡的旁白那一行不掛名字 */
  },
  /* 眼前這段對話可以整段跳過（提燈少女自己開口時）：多一顆「略過」，Esc 也行；該接著做的照常做 */
  skippable(){
    if(this.mode!=="say")return;
    this.state.skip=true;
    const b=document.createElement("button");b.type="button";b.className="q-skip";b.textContent="略過";
    b.addEventListener("click",e=>{e.stopPropagation();this.skip()});
    this.root().firstChild.append(b);
  },
  skip(){
    if(this.mode!=="say"||performance.now()<this.lock)return;
    const done=this.state.done;this.close();done?.();
  },
  next(){
    if(this.mode!=="say"||performance.now()<this.lock)return;
    const s=this.state;
    if(++s.i<s.lines.length){this.lock=performance.now()+140;this.line();return}
    this.close();s.done?.();
  },
  /* 通用試煉盤：依 quiz.type 派給 QUEST_QUIZ[type]；pageIndex/pageTotal 大於 1 頁時顯示頁碼 */
  quiz(deal,{pick,submit,leave,quiz,room,pageIndex=0,pageTotal=1}={}){
    const r=questRef(room||this.room);this.room=r;
    const qdef=quiz||questPages(r)[0],qt=QUEST_QUIZ[qdef.type||"sort"];
    if(!qt)throw new Error("未知的題型："+qdef.type);
    this.quizDef=qdef;this.quizDeal=deal;this.quizType=qt;this.handlers={pick,submit,leave};
    const noteList=r?.props?.length?r.props.map(p=>p.note):(r?.guard?.notes||[]);
    const notes=noteList.map(n=>`<li>${htmlText(n)}</li>`).join("");
    const rule=qdef.rule||r?.talk?.rule||"";
    const pageBadge=pageTotal>1?`<span class="q-page-no">${pageIndex+1} / ${pageTotal}</span>`:"";
    const submitLabel=qdef.submitLabel||"請守衛判定";
    this.show("quiz",`<div class="q-box" role="dialog" aria-label="守衛的考驗"><p class="q-rule">${pageBadge}${htmlText(rule)}</p><div class="q-body"></div>${(qdef.type||"sort")==="sort"&&qdef.layout!=="step"&&qdef.options?.length===2?'<p class="q-keys">鍵盤：上下選題、左右選答案</p>':""}<ul class="q-notes" hidden>${notes}</ul><div class="q-foot"><button type="button" class="q-back">先離開</button>${notes?'<button type="button" class="q-note" aria-pressed="false">看線索</button>':""}<button type="button" class="q-submit primary" disabled>${htmlText(submitLabel)}</button></div></div>`);
    this.state=qt.init(qdef,deal);
    const root=this.root(),api=this.api();
    qt.render(qdef,deal,this.state,root.querySelector(".q-body"),api);
    root.querySelector(".q-foot").addEventListener("click",e=>{
      const b=e.target.closest("button");if(!b||performance.now()<this.lock)return;b.blur();
      if(b.classList.contains("q-note"))this.notes();
      else if(b.classList.contains("q-submit"))this.submit();
      else{this.close();leave?.()}
    });
  },
  api(){
    const self=this;
    return {
      room:self.room,
      deal:self.quizDeal,
      root:()=>self.root(),
      ready:()=>performance.now()>=self.lock,
      onPick:p=>{playCue("ui-click");self.handlers?.pick?.(p)},
      submit:()=>self.submit(),
      syncSubmit:()=>{const btn=self.root()?.querySelector(".q-submit");if(btn&&self.quizType)btn.disabled=!self.quizType.canSubmit(self.quizDef,self.quizDeal,self.state)}
    };
  },
  /* 向下相容：外部（如測試或舊呼叫）直接呼叫 choose(i, farOrCat) */
  choose(i,val){
    if(this.quizType!==QUEST_QUIZ.sort||!this.state)return;
    const cat=typeof val==="boolean"?Number(val):+val;
    QUEST_QUIZ.sort.choose(this.state,i,cat,this.api());
  },
  notes(){
    const root=this.root(),b=root.querySelector(".q-note"),on=b.getAttribute("aria-pressed")!=="true";
    b.setAttribute("aria-pressed",String(on));b.textContent=on?"回到考驗":"看線索";
    const body=root.querySelector(".q-body");if(body)body.hidden=on;
    root.querySelector(".q-notes").hidden=!on;
  },
  submit(){
    if(!this.quizType||!this.quizType.canSubmit(this.quizDef,this.quizDeal,this.state))return;
    this.handlers?.submit?.(this.state,this.quizType.judge(this.quizDef,this.quizDeal,this.state,this.room));
  },
  /* 標題＋內容＋按鈕：答錯說明、倒下、結算共用。第一顆按鈕可以用 Enter 按。 */
  card(title,body,buttons,kind=""){
    this.show("card",`<div class="q-box ${kind}" role="dialog" aria-label="${htmlText(title)}"><h2>${htmlText(title)}</h2>${body}<div class="q-foot"></div></div>`);
    const foot=this.root().querySelector(".q-foot");
    buttons.forEach(([label,run],i)=>{
      const b=document.createElement("button");b.type="button";b.textContent=label;if(!i&&!kind.includes("is-review"))b.className="primary"; /* 選答案的卡片不能暗示哪一個 */
      b.addEventListener("click",()=>{if(performance.now()<this.lock)return;b.blur();this.close();run?.()});foot.append(b);
    });
  },
  key(e){
    if(!this.open||overlayOpen()||$("scr-game").classList.contains("hidden")||e.ctrlKey||e.metaKey||e.altKey)return;
    const acts=KeyInput.actionsFor(e.code),ok=/^(Enter|NumpadEnter|Space)$/.test(e.code),is=(a,...codes)=>acts.includes(a)||codes.includes(e.code);
    const eat=()=>{e.preventDefault();e.stopImmediatePropagation()};
    if(e.code==="Escape"){if(this.mode==="quiz"&&!e.repeat){eat();const leave=this.handlers?.leave;this.close();leave?.()}else if(this.mode==="card"&&this.root().querySelector(".is-rest")){eat();if(!e.repeat)this.close()}else if(this.mode==="say"&&this.state.skip){eat();if(!e.repeat)this.skip()}return}
    if(e.code==="Tab")return;
    if(this.mode==="say"){
      if(this.state.skip&&e.target?.classList?.contains("q-skip")&&ok){eat();if(!e.repeat)this.skip();return}if(ok||is("attack")||is("door")||is("jump")){eat();if(!e.repeat)this.next()}return}
    if(this.mode==="card"){
      if(this.root().querySelector(".is-review")&&/^Digit[12]$/.test(e.code)){eat();if(!e.repeat)this.root().querySelectorAll(".q-foot button")[+e.code.slice(5)-1].click();return}
      if(ok&&document.activeElement?.closest?.("#questUi")==null){eat();if(!e.repeat)this.root().querySelector(".primary")?.click()}return}
    /* 正在看線索：不可以動到後面的答案，按確定就回考驗 */
    if(!this.root().querySelector(".q-notes").hidden){if(ok||is("left","ArrowLeft")||is("right","ArrowRight")||/^Arrow/.test(e.code)){eat();if(ok&&!e.repeat)this.notes()}return}
    if(this.quizType?.key)this.quizType.key(e,{s:this.state,deal:this.quizDeal,quiz:this.quizDef,is,ok,eat,api:this.api()});
  },
  bar(hp,max,label){
    const el=$("questBar");if(!el)return;
    if(label){el.setAttribute("aria-label",label);const b=el.querySelector("b");if(b)b.textContent=label}
    el.hidden=hp===null;if(hp===null)return;
    el.setAttribute("aria-valuenow",String(Math.ceil(hp/max*100)));el.querySelector("i").style.width=Math.max(0,hp/max*100)+"%";
  }
};
addEventListener("keydown",e=>QuestUi.key(e),true);

/* ===== 場景 ===== */
const QUEST_SCENE={
  buildQuestZone(room){
    const r=questRef(room);
    this.shardPickups=null;this.demoSigns=[];this.bridgeBarrier=null;this.bridgeSign=null;this.platformZone=null;this.nearDoor=null;
    this.fenceZone=this.add.zone(DEMO.fenceX,GROUND_Y-DEMO.fenceH/2,36,DEMO.fenceH); /* 在場外，只供既有位移判定讀取 */
    this.physics.add.existing(this.fenceZone,true);
    this.ledges=r.platforms;this.balconyZones=[];
    const before=new Set(this.children.list); /* 平台的圖另外記著：同場景換房要跟著舊房間收掉 */
    this.arenaPlatforms=r.platforms.map(p=>{
      const w=p.x2-p.x1,cx=(p.x1+p.x2)/2;
      softShadow(this,cx,p.top+36,w*1.1,22,.55);
      if(!this.roomLedge(r,p)){for(const x of [p.x1+26,p.x2-26])stoneCorbel(this,x,p.top+28);stoneSlab(this,p.x1,p.top,w,22)}
      const zone=this.add.zone(cx,p.top+11,w,22);
      this.physics.add.existing(zone,true);
      return zone;
    });
    this.ledgeArt=this.children.list.filter(o=>!before.has(o)&&o.type!=="Zone");
  }
};

class QuestRoom{
  constructor(scene,roomId){
    const s=this.s=scene,r=this.data=questRef(roomId||scene.cfg?.questId||"pro-01");
    this.id=r.id;this.roomName=r.name;this.texKeys=Object.keys(questTexMap(r));
    this.phase="explore";this.page=0;this.pageFails=[];this.pageLast=[];
    this.act=null;this.waves=[];this.used={};this.second=false;this.fires=[0,0];this.busy=false;
    this.boss=s.boss;
    QuestUi.room=r;QuestUi.bar(null,1,r.barTitle||r.talk.boss);
    this.back=s.add.graphics().setDepth(4.4);this.fx=s.add.graphics().setDepth(8.6);this.shots=s.add.graphics().setDepth(10.6);this.top=s.add.graphics().setDepth(11.5);
    this.warn=s.add.text(0,0,"",{fontFamily:FLOAT_FONT,fontSize:"27px",fontStyle:"bold",color:"#fff2c4",stroke:"#7a0f1c",strokeThickness:5,padding:{top:3,bottom:2}}).setOrigin(.5).setDepth(13).setVisible(false);
    this.buildRoom();this.buildBoss();
    this.retired=this.beaten;if(this.retired)this.layDown();
    this.arrow=s.add.text(1112,250,"➤",{fontFamily:FLOAT_FONT,fontSize:"54px",color:"#ffdf6b",stroke:"#3d2410",strokeThickness:6}).setOrigin(.5).setScrollFactor(0).setDepth(40).setVisible(false);
    s.events.once("shutdown",()=>{QuestUi.close();QuestUi.bar(null);$("scr-game").classList.remove("quest-fight");
      for(const k of this.texKeys)s.dropTexture(k);if(this.data.boss.pose)s.dropTexture("foe-"+this.data.boss.pose);
      if(this.data.boss.pose==="guard-mason")s.dropTexture(MASON_HEAD_ART[0])});
    if(this.q.pass)this.wake(true);
    this.tip();
  }
  /* 打贏過的守衛不再站起來（使用者 2027-01-01）：倒在原地，不能再打，也不再掉東西 */
  get beaten(){return S.lit.includes(this.id)}
  layDown(){
    const b=this.boss,q=this.q,g=guardRelic(this.id);
    if(q.pass)q.pass=false; /* 舊存檔可能停在「重打考驗已通過」 */
    this.eye?.setVisible(false);this.s.bossShadow.setVisible(false);
    if(this.art?.down){b.setPosition(this.data.bossX,this.floorY).setDepth(6.8);this.setPose(foePose(this.art.down,0));b.setTint(BOSS_HUSK)}else b.setVisible(false);
    /* 背後的門維持打贏時的亮色；結算前就離開的，課堂線索在這裡補記 */
    const lit=this.data.scene?.center?.litTint;if(lit!==undefined)this.gate?.setTint(lit);this.gateGlow?.setAlpha(.75);
    const miss=(this.data.guard?.notes||[]).map(n=>(this.data.cluePrefix||this.data.name+"・")+n).filter(t=>!S.clues.includes(t));
    if(miss.length){S.clues.push(...miss);save(true)}
    /* 以前要重打才會掉的專屬裝備：已經打贏、還沒拿到的，回來時補給 */
    if(g&&!S.loot.own.includes(g.id))this.later(900,()=>{
      if(S.loot.own.includes(g.id))return;
      this.s.spawnDrop(gainLoot(S.loot,g),b.x,GROUND_Y-60);save(true);refreshChar();
      showTip($("tutorialMsg"),"倒下的守衛身邊留著一件裝備：「"+g.name+"」",true);
    });
  }
  get q(){return questState(this.id)} /* save()/syncClass() 會重建 S.quest，不可快取舊參照 */
  get fails(){return this.pageFails[this.page]||0}
  set fails(n){this.pageFails[this.page]=n}
  get last(){return this.pageLast[this.page]||[]}
  set last(v){this.pageLast[this.page]=v}
  get fighting(){return this.phase==="fight"}
  get locked(){return QuestUi.open||this.busy||this.phase==="intro"||this.phase==="won"}
  later(ms,run){this.s.time.delayedCall(ms,()=>{if(this.s.quest===this)run()})}
  pic(key,x,base,h,depth){
    const s=this.s;if(!s.textures.exists(key))return null;
    const im=s.add.image(x,base,key).setOrigin(.5,1).setDepth(depth);s.hdFit(im,h);return im;
  }
  glow(x,y,color,scale,depth){return this.s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(color).setScale(scale).setDepth(depth)}
  plate(x,y,text){return this.s.add.text(x,y,text,{fontFamily:FLOAT_FONT,fontSize:"19px",fontStyle:"bold",color:"#fff4d6",stroke:"#120a1c",strokeThickness:5,padding:{top:2,bottom:2}}).setOrigin(.5).setDepth(9.2)}
  buildRoom(){
    const s=this.s,r=this.data,q=this.q,sc=r.scene||{};
    s.bgFore?.setAlpha(.16);s.sceneRoom(r);
    if(s.textures.exists("door"))s.add.image(r.exit,GROUND_Y+8,"door").setOrigin(.5,1).setDepth(6).setDisplaySize(Math.round(214*s.textures.get("door").get().width/s.textures.get("door").get().height),214);
    this.plate(r.exit,GROUND_Y-222,castleOn()?"返回主幹":r.talk.exit||"返回長廊");
    this.keeper=this.pic("quest-keeper",r.keeper,GROUND_Y+5,sc.keeper?.h||172,8.4);
    s.add.ellipse(r.keeper,GROUND_Y+6,78,12,0x000000,.42).setDepth(3);
    this.keeperGlow=this.glow(r.keeper,GROUND_Y-46,sc.keeper?.glowColor??0xffb24a,2.6,8.5).setAlpha(.5);
    this.plates={keeper:this.plate(r.keeper,GROUND_Y-192,r.talk.keeper)};
    this.mark=s.add.text(r.keeper,GROUND_Y-226,"！",{fontFamily:FLOAT_FONT,fontSize:"34px",fontStyle:"bold",color:"#ffdf6b",stroke:"#3d2410",strokeThickness:6}).setOrigin(.5).setDepth(9.2).setVisible(!q.talk);
    this.props=r.props.map(p=>{
      const im=this.pic("quest-"+p.id,p.x,p.base,p.h,7.4)||s.add.image(p.x,p.base,"dress-glow").setOrigin(.5,1).setDepth(7.4).setDisplaySize(90,p.h);
      const isFb=!s.textures.exists("quest-"+p.id);
      if(isFb&&p.fallbackTint!==undefined)im.setTint(p.fallbackTint);
      const o={...p,im,glow:this.glow(p.x,p.base-p.h*.55,p.glowColor??0xffe2a0,2.6,7.2),plate:this.plate(p.x,p.base-p.h-(p.plateOffset||16),p.name),angle:0};
      this.plates[p.id]=o.plate;
      s.add.ellipse(p.x,p.base+2,im.displayWidth*.8,10,0x000000,.4).setDepth(6.4);
      im.setData({on:!q.found.includes(p.id),prop:p.id});s.candles.push(im);
      /* 道具上的字（符文、門牌…）：u 由左到右、v 由下到上，都是佔圖片寬高的比例；圖沒載到就不寫 */
      if(!isFb)for(const gl of p.glyphs||[])s.add.text(p.x+(gl.u-.5)*im.displayWidth,p.base-gl.v*p.h,gl.t,{fontFamily:FLOAT_FONT,fontSize:gl.s*2+"px",fontStyle:"bold",color:gl.c}).setOrigin(.5).setScale(.5).setDepth(7.45);
      if(!isFb&&p.startTint!==undefined)im.setTint(p.startTint);
      if(p.extra){const ex=p.extra;o.extra=this.pic("quest-"+ex.key,p.x+(ex.dx||0),p.base-p.h+(ex.dy||0),ex.h,7.5);if(ex.key==="dove")this.dove=o.extra}
      if(q.found.includes(p.id))this.settle(o);
      return o;
    });
    const ctr=sc.center;
    if(ctr){
      this.gate=this.pic("quest-"+ctr.key,r.bossX,GROUND_Y+6,ctr.h,4);
      if(ctr.tint!==undefined)this.gate?.setTint(ctr.tint);
      this.gateGlow=this.glow(r.bossX,GROUND_Y-(ctr.glowY||170),ctr.glowColor??0xffd98a,ctr.glowScale||9,4.2).setAlpha(0);
    }else{this.gate=null;this.gateGlow=null}
    if(r.plinth>0){
      const pl=sc.plinth;
      this.plinth=pl?this.pic("quest-"+pl.key,r.bossX,GROUND_Y+6,pl.h||r.plinth+6,6.6):null;
      if(!this.plinth){this.plinth=s.add.graphics().setDepth(6.6);this.plinth.fillStyle(0x3b4060,1).fillRect(r.bossX-110,GROUND_Y-r.plinth,220,r.plinth+4).fillStyle(0x6c7398,1).fillRect(r.bossX-122,GROUND_Y-r.plinth,244,12)}
      else if(pl?.w)this.plinth.setDisplaySize(pl.w,pl.h||r.plinth+12);
    }else this.plinth=null;
    const br=sc.braziers;
    this.bowls=br?(r.braziers||[]).map((x,i)=>({x,im:this.pic("quest-"+br.key,x,r.brazierY+84,br.h||200,5.4),glow:this.glow(x,r.brazierY,(br.glowColors?.[i])??(i?0x7fc4ff:0xffb24a),4,5.5).setAlpha(.12)})):[];
  }
  /* ---------- 守衛 ---------- */
  buildBoss(){
    const s=this.s,b=this.boss,B=this.data.boss;
    let texKey=B.file&&s.textures.exists("quest-boss")?"quest-boss":(B.tex||"enemy-gargoyle");
    if(!s.textures.exists(texKey))texKey="enemy-gargoyle";
    this.bossTex=texKey;
    const src=s.textures.get(texKey).get(),k=B.height/src.height;
    const sheet=typeof FOE_ART==="undefined"?null:s.foeSheet(B.pose),A=sheet?FOE_ART[B.pose]:null; /* v81 真動作圖；沒有就用單張圖 */
    this.art=A?FOE_ACTS[B.pose]:null;this.k=A?B.height/A.stature:k;if(A)this.bossTex=sheet.key;this.pose="";
    b.anims.stop();b.setTexture(this.bossTex,A?"p0":undefined).setOrigin(.5,A?(A.foot-A.stature/2)/A.h:.5);
    const bw=(B.body?.w||112)/this.k,bh=(B.body?.h||184)/this.k,oy=(B.body?.oy||0)/this.k;
    b.body.setSize(bw,bh,false).setOffset((b.frame.realWidth-bw)/2,(A?A.foot-A.stature/2:b.frame.realHeight/2)-bh/2+oy);
    b.body.setAllowGravity(false);b.setData({hp:questBossHp(0,this.data),dead:false});
    this.eye=B.eye&&!A?this.glow(0,0,B.eye.color??0xffb24a,B.eye.scale??.9,9.3).setVisible(false):null;
    this.perch();
  }
  /* 換姿勢：舊姿勢留一瞬殘影淡出，動作接得起來 */
  setPose(name){
    const b=this.boss,A=FOE_ART[this.data.boss.pose];if(!this.art||!name||name===this.pose)return;
    const i=A.names.indexOf(name);if(i<0)return;
    if(this.pose&&b.visible&&!this.s.fxReduced){const o=this.s.add.image(b.x,b.y,b.texture.key,b.frame.name).setOrigin(b.originX,b.originY).setScale(b.scaleX,b.scaleY).setFlipX(b.flipX).setAngle(b.angle).setDepth(b.depth-.05).setAlpha(.55);
      this.s.tweens.add({targets:o,alpha:0,duration:110,onComplete:()=>o.destroy()})}
    this.pose=name;b.setFrame("p"+i,false,false);
  }
  /* 依目前招式與階段挑姿勢；姿勢本身已經有動作，程式的傾斜只留一點 */
  stepPose(time){
    const a=this.act,P=this.art,b=this.boss;if(!P||!a)return;
    if(time<(this.painUntil||0)){this.setPose(P.hurt);return}
    let spec;
    if(a.name==="rest")spec=P.still&&Math.abs(this.home-b.x)<8?P.still:P.rest;
    else if(a.name==="roar")spec=P.roar;
    else{const M=P[a.name]||{},w=a.stage==="wind"&&!a.sub?this.v(this.data.boss.moveParams[a.name]?.wind)||1:0;
      spec=w&&M.late&&a.t>w*.6?M.late:a.stage==="open"?M.open:M[a.sub]||M[a.stage]||P.rest}
    const key=a.name+(a.stage||"")+(a.sub||"");if(key!==this.poseKey){this.poseKey=key;this.poseAt=time}
    this.setPose(foePose(spec,time-this.poseAt));b.setAngle(b.angle*.22);
    const k=this.k,still=a.stage==="open",hold=a.stage==="wind"&&spec===this.pose; /* 定住的姿勢也要有呼吸：暈倒時慢慢喘，蓄力時繃緊發抖 */
    if(still)b.setScale(k*(1-.012*Math.sin(time/210)),k*(1+.022*Math.sin(time/210)));
    else if(hold&&!this.s.fxReduced)b.setScale(k*(1+.012*Math.sin(time/34)),k*(1-.012*Math.sin(time/34)));
  }
  get floorY(){return GROUND_Y+4-this.data.boss.height/2}
  perch(){
    const b=this.boss,B=this.data.boss;this.s.tweens.killTweensOf(b);
    const lift=(B.onPlinth?this.data.plinth:0)+(B.idleFloat||0);
    b.setPosition(this.data.bossX,this.floorY-lift).setScale(this.k).setAngle(0).setFlipX(false).setAlpha(1).setVisible(true).setDepth(7).setVelocity(0,0);
    b.body.enable=false;
    if(this.q.pass||B.idleTint===undefined)b.clearTint();else b.setTint(B.idleTint);
    this.eye?.setVisible(!!this.q.pass);this.placeEye();
    this.s.bossShadow.setVisible(false);
    this.setPose(this.q.pass?foePose(this.art?.rest,0):this.art?.perch);
  }
  wake(calm){this.boss.clearTint();if(!calm)this.setPose(this.art?.roar);if(this.eye){this.eye.setVisible(true);this.placeEye()}}
  placeEye(){
    const e=this.data.boss.eye;if(!e||!this.eye)return;
    const b=this.boss,f=b.flipX?-1:1,a=b.rotation,x=f*e.dx*(b.scaleX/this.k),y=e.dy*(b.scaleY/this.k);
    this.eye.setPosition(b.x+x*Math.cos(a)-y*Math.sin(a),b.y+x*Math.sin(a)+y*Math.cos(a)).setDepth(b.depth+.3);
  }
  /* ---------- 互動 ---------- */
  points(){const r=this.data;return [{id:"exit",x:r.exit},{id:"keeper",x:r.keeper},...this.props.map(p=>({id:p.id,x:p.x,base:p.base})),...(this.retired?[]:[{id:"statue",x:r.bossX,wide:150}])]}
  near(){
    const h=this.s.hero;
    if(this.phase!=="explore"||this.locked||this.s.dead||!h)return null;
    const gap=p=>Math.abs(p.x-h.x),ok=p=>gap(p)<=(p.wide||78)&&(!p.base||p.base>GROUND_Y||h.body.bottom<=p.base+14);
    return this.points().filter(ok).sort((a,b)=>gap(a)-gap(b))[0]||null;
  }
  /* 還有新事情可做的才用醒目的符號：沒說過話的人、沒看過的東西、線索齊了的守衛 */
  fresh(p){
    if(p.id==="exit")return false;
    if(p.id==="keeper")return !this.q.talk;
    if(p.id==="statue")return !questLeft(this.data);
    return !this.q.found.includes(p.id);
  }
  use(p){
    const q=this.q,t=this.data.talk;
    if(p.id==="exit"){leaveQuest();return}
    if(p.id==="keeper"){
      if(!q.talk)QuestUi.say("keeper",t.hello,()=>{q.talk=true;save(true);this.mark.setVisible(false);this.tip()},this.data);
      else QuestUi.say("keeper",questLeft(this.data)?t.left(questLeft(this.data)):t.done,null,this.data);
      return;
    }
    if(p.id==="statue"){this.meetStatue();return}
    this.look(p.id);
  }
  look(id){
    const s=this.s,r=this.data,q=this.q,p=this.props.find(x=>x.id===id),first=!q.found.includes(id);
    if(!p||this.phase!=="explore"||this.locked)return;
    this.busy=true;p.im.setData("on",false);
    this.play(p);
    if(first){q.found.push(id);const note=(r.cluePrefix||r.name+"・")+p.note;if(!S.clues.includes(note))S.clues.push(note);save(true);renderClues()}
    s.floatText(p.x,p.base<GROUND_Y?p.base+54:p.base-p.h-44,first?"線索 "+q.found.length+" / "+r.props.length:p.name,"#ffe694",24,false,"rgba(10,12,28,.88)");
    this.later(p.lookDelay||750,()=>{
      this.busy=false;this.settle(p);
      QuestUi.say(id,p.say,()=>{this.tip();if(first&&!questLeft(r))QuestUi.say("keeper",r.talk.done,()=>this.tip(),r)},r);
    });
  }
  play(p){
    const s=this.s,y=p.base-p.h*.6;
    if(p.fx==="clock"){
      s.tweens.add({targets:p.im,angle:{from:-3.2,to:3.2},duration:150,yoyo:true,repeat:2,ease:"Sine.InOut",onComplete:()=>p.im.setAngle(0)});
      for(const i of [0,1])this.later(i*380,()=>{playCue("prop-bell",0.86);s.fxRing(p.x,p.base-p.h*.78,0xffdf6b,1.2);
        for(const d of [-1,1]){const t=s.add.text(p.x+d*26,p.base-p.h*.8,"♪",{fontSize:"30px",color:"#ffe27a",stroke:"#3d2410",strokeThickness:4}).setOrigin(.5).setDepth(12);
          s.tweens.add({targets:t,x:t.x+d*46,y:t.y-60,alpha:0,duration:900,ease:"Quad.Out",onComplete:()=>t.destroy()})}});
    }else if(p.fx==="mirror"){
      playCue("prop-spark",0.85);s.fxRing(p.x,y,0x9fc4ff,1.1);
      this.later(180,()=>{for(const d of [-24,0,24])s.fxSmoke(p.x+d,y+10,.9)});
      const t=s.add.text(p.x,y-20,"？",{fontFamily:FLOAT_FONT,fontSize:"40px",fontStyle:"bold",color:"#dfe6f5",stroke:"#1c2440",strokeThickness:6}).setOrigin(.5).setDepth(12);
      s.tweens.add({targets:t,y:t.y-56,alpha:0,delay:260,duration:900,onComplete:()=>t.destroy()});
    }else if(p.fx==="lamp"){
      playSfx("hit",{light:true});s.fxSpark(p.x,p.base-p.h*.74,1.2,0xffe27a);
      this.later(260,()=>{playCue("prop-spark");s.fxBurst(p.x,p.base-p.h*.74,{n:14,dir:-Math.PI/2,spread:2.2,speed:[30,150],grav:-60,colors:[0xffe27a,0xffb24a,0xffffff],ttl:[380,760]});p.im.clearTint();p.lit=true});
    }else if(p.fx==="dovecote"){
      playSfx("transform",{form:"蝙蝠"});
      const d=p.extra||this.dove;if(!d)return;
      const x=d.x,y0=d.y,k=d.getData("baseScale");s.tweens.killTweensOf(d);d.setPosition(x,y0).setAlpha(1).setFlipX(false);
      s.tweens.add({targets:d,scaleY:{from:k*.72,to:k*1.18},duration:75,yoyo:true,repeat:6,onComplete:()=>d.setScale(k)});
      s.tweens.add({targets:d,x:x+190,y:y0-62,angle:-12,alpha:.2,duration:480,ease:"Quad.Out",yoyo:true,hold:120,
        onYoyo:()=>{s.fxSmoke(d.x,d.y-14,.9);d.setFlipX(true)},onComplete:()=>{d.setPosition(x,y0).setAngle(0).setAlpha(1).setFlipX(false);s.fxDust(x,y0,.6,.4)}});
    }else if(p.fx==="hall-desk"){
      /* 寫信台：羽毛筆疾書，寫好的信紙帶金光浮起 */
      playCue("foe-paper",1.1);s.tweens.add({targets:p.im,angle:{from:-2.2,to:2.2},duration:110,yoyo:true,repeat:2,onComplete:()=>p.im.setAngle(0)});
      const pg=s.add.text(p.x,p.base-p.h*.7,"✉",{fontSize:"36px",color:"#fff4d6",stroke:"#3d2410",strokeThickness:4}).setOrigin(.5).setDepth(12);
      s.tweens.add({targets:pg,x:p.x+42,y:pg.y-64,angle:12,alpha:0,duration:920,ease:"Quad.Out",onComplete:()=>pg.destroy()});
      this.later(220,()=>{s.fxSpark(p.x+16,p.base-p.h*.72,1.1,0xffe27a)});
    }else if(p.fx==="hall-tube"){
      /* 送信筒：咻——信封從筒口向右噴飛出去 */
      playCue("foe-paper",0.95);playSfx("dash");s.fxRing(p.x+14,y,0x9fc4ff,1.1);
      const env=s.add.text(p.x+6,y-10,"✉",{fontSize:"34px",color:"#d6efff",stroke:"#1c2440",strokeThickness:4}).setOrigin(.5).setDepth(12);
      s.tweens.add({targets:env,x:p.x+185,y:y-48,angle:-14,alpha:0,duration:820,ease:"Quad.In",onComplete:()=>env.destroy()});
      this.later(160,()=>{s.fxBurst(p.x+18,y,{n:10,dir:0,spread:.7,speed:[80,220],grav:0,colors:[0xd6efff,0x7fc4ff,0xffffff],ttl:[300,560]})});
    }else if(p.fx==="hall-counter"){
      /* 遠方櫃台：叮！金鈴震出音波，紙頁翻飛 */
      playCue("prop-bell",1.15);s.fxRing(p.x,p.base-p.h*.76,0xffdf6b,1.3);
      const b=s.add.text(p.x,p.base-p.h*.85,"叮！",{fontFamily:FLOAT_FONT,fontSize:"26px",fontStyle:"bold",color:"#ffe27a",stroke:"#3d2410",strokeThickness:5}).setOrigin(.5).setDepth(12);
      s.tweens.add({targets:b,y:b.y-52,alpha:0,duration:850,ease:"Quad.Out",onComplete:()=>b.destroy()});
      this.later(240,()=>{s.fxBurst(p.x,p.base-p.h*.62,{n:8,dir:-Math.PI/2,spread:1.5,speed:[60,160],grav:260,colors:[0xfff4d6,0xffe27a],blend:"NORMAL",ttl:[420,760]});s.fxRing(p.x,p.base-p.h*.76,0xffe27a,1.05)});
    }else if(p.fx==="hall-box"){
      /* 回信匣：微亮震動，一封新到的回信冒出來 */
      playCue("foe-paper");this.later(160,()=>playCue("prop-bell",1.3));s.tweens.add({targets:p.im,scaleY:{from:p.im.getData("baseScale")*.94,to:p.im.getData("baseScale")*1.04},duration:160,yoyo:true,repeat:1,onComplete:()=>p.im.setScale(p.im.getData("baseScale"))});
      const env=s.add.text(p.x,p.base-p.h*.68,"✉",{fontSize:"36px",color:"#ffe27a",stroke:"#3d2410",strokeThickness:4}).setOrigin(.5).setDepth(12);
      s.tweens.add({targets:env,y:env.y-58,scale:1.18,alpha:0,duration:920,ease:"Back.Out",onComplete:()=>env.destroy()});
      s.fxSpark(p.x,p.base-p.h*.7,1.2,0xffdf6b);
    }else if(p.fx==="map-book"){
      /* 城名名冊：翻頁閃出門牌「17 號」 */
      playCue("foe-paper",0.9);s.tweens.add({targets:p.im,angle:{from:-2.5,to:2.5},duration:120,yoyo:true,repeat:2,onComplete:()=>p.im.setAngle(0)});
      const t=s.add.text(p.x,p.base-p.h*.68,"17 號",{fontFamily:FLOAT_FONT,fontSize:"28px",fontStyle:"bold",color:"#ffe27a",stroke:"#121933",strokeThickness:5}).setOrigin(.5).setDepth(12);
      s.tweens.add({targets:t,y:t.y-56,alpha:0,duration:940,ease:"Quad.Out",onComplete:()=>t.destroy()});
      s.fxRing(p.x,y,0xffdf6b,1.15);
    }else if(p.fx==="map-post"){
      /* 驛馬路標：三個門牌號碼依序亮起 */
      ["17","23","31"].forEach((n,i)=>this.later(i*200,()=>{playCue("prop-spark",1+i*.12);
        const t=s.add.text(p.x+(i-1)*38,y-14+i*6,n,{fontFamily:FLOAT_FONT,fontSize:"25px",fontStyle:"bold",color:"#bfe2ff",stroke:"#121933",strokeThickness:5}).setOrigin(.5).setDepth(12);
        s.tweens.add({targets:t,y:t.y-42,alpha:0,duration:680,onComplete:()=>t.destroy()});s.fxSpark(p.x+(i-1)*38,y,0.8,0x7fc4ff)}));
    }else if(p.fx==="map-envelope"){
      /* 地址信封樣本：城 → 房 → 物 三段依序亮起 */
      playCue("foe-paper");["城","房","物"].forEach((ch,i)=>this.later(i*230,()=>{playCue("prop-spark",1+i*.12);
        const t=s.add.text(p.x+(i-1)*42,y-10,ch,{fontFamily:FLOAT_FONT,fontSize:"26px",fontStyle:"bold",color:i===2?"#9ef5c2":i===1?"#bfe2ff":"#ffe27a",stroke:"#121933",strokeThickness:5}).setOrigin(.5).setDepth(12);
        s.tweens.add({targets:t,y:t.y-48,alpha:0,duration:650,onComplete:()=>t.destroy()});s.fxRing(p.x+(i-1)*42,y,0xffdf6b,.75)}));
    }else if(p.fx==="map-sign"){
      /* 冒牌招牌：前字轉灰，最後一個名字閃起金紅警示 */
      playCue("quiz-wrong");
      const a=s.add.text(p.x-52,y-18,"白塔城．王都．",{fontFamily:FLOAT_FONT,fontSize:"22px",color:"#9aa2bc",stroke:"#121933",strokeThickness:4}).setOrigin(.5).setDepth(12);
      s.tweens.add({targets:a,alpha:0,y:a.y-24,duration:750,onComplete:()=>a.destroy()});
      this.later(260,()=>{const b=s.add.text(p.x+24,y-18,"黑鴉鎮!",{fontFamily:FLOAT_FONT,fontSize:"28px",fontStyle:"bold",color:"#ff8f9c",stroke:"#3d0b14",strokeThickness:5}).setOrigin(.5).setDepth(12);
        s.tweens.add({targets:b,y:b.y-44,alpha:0,duration:820,onComplete:()=>b.destroy()});s.fxRing(p.x+24,y-18,0xff6b7a,1.1)});
    }else if(p.fx==="stamp-green"||p.fx==="stamp-blue"||p.fx==="stamp-yellow"||p.fx==="stamp-red"){
      /* 分揀室四座印泥台：印章下壓蓋印，再各自浮出對應圖示與效果（0.8～1.0 秒） */
      const map={
        "stamp-green":[0x5ec98a,"✓","#8be6a8"],
        "stamp-blue":[0x7fc4ff,"➜","#a9d6ff"],
        "stamp-yellow":[0xf3d27a,"◎","#ffe58a"],
        "stamp-red":[0xf27485,"⚙","#ff9ca8"]
      }[p.fx];
      const [col,sym,fg]=map,k=p.im.scaleX,ky=p.im.scaleY;
      playCue("prop-stamp");s.fxRing(p.x,p.base-p.h*.35,col,1.45);
      s.tweens.add({targets:p.im,scaleX:k*1.08,scaleY:ky*.86,duration:120,yoyo:true,ease:"Quad.Out",onComplete:()=>p.im.setScale(k,ky)});
      const t=s.add.text(p.x,p.base-p.h*.72,sym,{fontFamily:FLOAT_FONT,fontSize:"42px",fontStyle:"bold",color:fg,stroke:"#120a1c",strokeThickness:5}).setOrigin(.5).setDepth(12);
      if(p.fx==="stamp-green"){
        this.later(200,()=>playCue("quiz-ok"));s.fxBurst(p.x,p.base-p.h*.6,{n:10,dir:-Math.PI/2,spread:1.8,speed:[40,120],grav:-40,colors:[0x8be6a8,0xffffff],ttl:[380,680]});
        s.tweens.add({targets:t,y:t.y-58,scale:1.2,alpha:0,duration:900,ease:"Quad.Out",onComplete:()=>t.destroy()});
      }else if(p.fx==="stamp-blue"){
        this.later(180,()=>playCue("foe-paper",1.1));s.tweens.add({targets:t,x:t.x+78,y:t.y-18,alpha:0,duration:880,ease:"Quad.Out",onComplete:()=>t.destroy()});
        this.later(180,()=>s.fxRing(p.x+42,p.base-p.h*.68,col,.9));
      }else if(p.fx==="stamp-yellow"){
        this.later(200,()=>playCue("prop-spark"));s.tweens.add({targets:t,x:t.x+28,y:t.y-36,duration:320,yoyo:true,ease:"Sine.InOut",onComplete:()=>s.tweens.add({targets:t,alpha:0,duration:260,onComplete:()=>t.destroy()})});
        this.later(260,()=>s.fxSpark(p.x+20,p.base-p.h*.7,1.1,0xffe58a));
      }else{
        this.later(200,()=>playCue("quiz-wrong"));s.fxSmoke(p.x,p.base-p.h*.72,.95);
        s.tweens.add({targets:t,angle:150,y:t.y-40,alpha:0,duration:920,ease:"Quad.Out",onComplete:()=>t.destroy()});
        this.later(220,()=>s.fxSpark(p.x-10,p.base-p.h*.62,1,0xff7a8e));
      }
    }else if(p.fx==="rune-letter"){
      /* 符文信：信紙輕抖，依序浮出【大】與【／大】 */
      playCue("foe-paper",1.05);s.fxRing(p.x,y,0xffe08a,1.25);
      s.tweens.add({targets:p.im,angle:{from:-3,to:3},duration:130,yoyo:true,repeat:1,onComplete:()=>p.im.setAngle(0)});
      ["【大】","【／大】"].forEach((txt,i)=>this.later(i*240,()=>{
        const t=s.add.text(p.x+(i?34:-34),y-10,txt,{fontFamily:FLOAT_FONT,fontSize:"24px",fontStyle:"bold",color:"#ffe694",stroke:"#1b1228",strokeThickness:5}).setOrigin(.5).setDepth(12);
        s.tweens.add({targets:t,y:t.y-64,alpha:0,duration:820,ease:"Quad.Out",onComplete:()=>t.destroy()});
      }));
    }else if(p.fx==="rune-quill"){
      /* 會畫畫的羽毛筆：擺筆畫弧，浮字由大縮回小 */
      playCue("foe-paper",1.2);s.fxSpark(p.x+16,y-20,1.2,0xffe08a);
      s.tweens.add({targets:p.im,angle:{from:-8,to:9},duration:210,yoyo:true,repeat:1,ease:"Sine.InOut",onComplete:()=>p.im.setAngle(0)});
      const t=s.add.text(p.x,y-24,"大",{fontFamily:FLOAT_FONT,fontSize:"50px",fontStyle:"bold",color:"#ffe694",stroke:"#1b1228",strokeThickness:5}).setOrigin(.5).setDepth(12);
      this.later(340,()=>{t.setText("平");s.fxRing(p.x,y-24,0xa9d6ff,.9)});
      s.tweens.add({targets:t,scale:{from:1.15,to:.62},y:t.y-46,alpha:0,duration:960,ease:"Quad.Out",onComplete:()=>t.destroy()});
    }else if(p.fx==="rune-slab"){
      /* 撐爆的石板：劇烈震動＋冒煙＋字一路變大撐出 */
      playSfx("hit",{crash:true});s.fxSmoke(p.x,y+12,1.1);s.fxBurst(p.x,y,{n:12,speed:[50,180],grav:420,colors:[0x9aa0b4,0x6b7186,0xff9ca8],blend:"NORMAL",ttl:[340,700],scale:1.1});
      s.tweens.add({targets:p.im,x:{from:p.x-5,to:p.x+5},duration:55,yoyo:true,repeat:5,onComplete:()=>p.im.setX(p.x)});
      const t=s.add.text(p.x,y-10,"撐爆了！",{fontFamily:FLOAT_FONT,fontSize:"26px",fontStyle:"bold",color:"#ff9ca8",stroke:"#2e050b",strokeThickness:5}).setOrigin(.5).setDepth(12);
      s.tweens.add({targets:t,scale:{from:.65,to:1.55},y:t.y-48,alpha:0,duration:950,ease:"Quad.Out",onComplete:()=>t.destroy()});
    }else if(p.fx==="rune-rubbing"){
      /* 兩種符文的拓本：兩組開收符文依序亮起 */
      const kx=p.im.scaleX,ky=p.im.scaleY;
      playCue("prop-spark",0.92);s.fxRing(p.x,y,0xbfe2ff,1.2);
      s.tweens.add({targets:p.im,scaleX:{from:kx*.94,to:kx*1.06},duration:160,yoyo:true,repeat:1,onComplete:()=>p.im.setScale(kx,ky)});
      [["【大】…【／大】",0xffe694],["【段】…【／段】",0xbfe2ff]].forEach(([txt,c],i)=>this.later(i*280,()=>{
        const t=s.add.text(p.x,y-10-i*26,txt,{fontFamily:FLOAT_FONT,fontSize:"21px",fontStyle:"bold",color:"#"+c.toString(16).padStart(6,"0"),stroke:"#120a1c",strokeThickness:5}).setOrigin(.5).setDepth(12);
        s.tweens.add({targets:t,y:t.y-52,alpha:0,duration:880,ease:"Quad.Out",onComplete:()=>t.destroy()});
      }));
    }else{
      playCue("prop-spark");s.fxRing(p.x,y,0xffdf6b,1.1);
      s.tweens.add({targets:p.im,angle:{from:-2.5,to:2.5},duration:120,yoyo:true,repeat:1,onComplete:()=>p.im.setAngle(0)});
    }
  }
  settle(p){
    p.plate.setText("✓ "+p.name).setColor("#ffdf6b");
    p.glow.setVisible(!!p.litGlow);
    if(p.litGlow){p.im.clearTint();p.lit=true;p.glow.setTint(p.litGlow.color).setScale(p.litGlow.scale).setPosition(p.x,p.base-p.h*(p.litGlow.yRatio||.74))}
  }
  tip(){
    const q=this.q,r=this.data,t=r.talk,n=questLeft(r),talk=useHint();
    if(this.phase!=="explore")return;
    showTip($("tutorialMsg"),!q.talk&&n===r.props.length?t.tipStart(talk):n?t.tipLeft(n,talk):
      q.pass?t.tipPass:t.tipAsk,true);
  }
  goal(){
    const t=this.data.talk,total=this.data.props.length;
    if(this.phase==="explore")return this.q.pass?t.goalFight:questLeft(this.data)?t.goalLook(this.q.found.length,total):t.goalAsk;
    return this.phase==="won"?t.goalWon:t.goalBattle;
  }
  /* ---------- 多頁出題 ---------- */
  meetStatue(){
    const r=this.data;if(this.retired)return;
    if(questLeft(r)){QuestUi.say("statue",r.talk.early,()=>this.tip(),r);return}
    if(this.q.pass){this.startFight();return}
    this.lookBoss(true);this.wake();playCue("foe-roar",1.12);
    QuestUi.say("statue",r.talk.ask,()=>this.review(()=>this.ask()),r);
  }
  /* 首次挑戰第 2～5 關：先回想一題已點亮別關的生活題，首答答錯過的關優先。答一次就算，不擋關、不重問 */
  review(done){
    const id=this.id,pool=ROOMS.filter(r=>r.id!==id&&S.lit.includes(r.id)&&questRoomData(r.id)?.review?.length).map(r=>r.id);
    if(id===ROOMS[0].id||S.lit.includes(id)||typeof S.study.review[id]==="boolean"||!pool.length){done();return}
    const wrong=pool.filter(k=>S.study[k].first.includes(false));
    const it=bossShuffle(questRoomData(bossShuffle(wrong.length?wrong:pool)[0]).review)[0];
    const answer=ok=>{
      S.study.review[id]=ok;save();playCue(ok?"quiz-ok":"quiz-wrong");
      QuestUi.card(ok?"答對了！":"再記一下",`<div class="q-wrong is-text"><p>${htmlText(ok?it.options[0]:it.why)}</p></div>`,[["開始考驗",done]]);
    };
    QuestUi.card("考驗前，先回想一題",`<p class="q-review-q">${htmlText(it.q)}</p>`,
      bossShuffle(it.options.map((label,i)=>[label,()=>answer(i===0)])),"is-review");
  }
  lookBoss(on=true){
    const s=this.s,cam=s.cameras.main;
    if(on){cam.stopFollow();cam.pan(this.data.bossX,270,420,"Sine.easeInOut")}
    else{cam.panEffect.reset();cam.startFollow(s.hero,false,.08,.08)}
  }
  ask(){
    const r=this.data,pages=questPages(r);
    if(this.page>=pages.length)this.page=0;
    this.page=Math.max(this.page,Math.min(this.q.answered||0,pages.length-1));
    const qdef=pages[this.page],qt=QUEST_QUIZ[qdef.type||"sort"];
    this.pageCorrect||=[];this.pageMissedGroups||=[];
    this.deal=qt.deal(qdef,this.fails,this.last,qdef.keepCorrect?(this.pageCorrect[this.page]||[]):[],qdef.keepCorrect?(this.pageMissedGroups[this.page]||[]):[]);
    this.last=Array.isArray(this.deal)?this.deal.map(i=>i.id):[this.deal.id];
    this.fires=[0,0];
    QuestUi.quiz(this.deal,{quiz:qdef,room:r,pageIndex:this.page,pageTotal:pages.length,
      pick:p=>this.feed(p,qdef),submit:(_st,res)=>this.judge(res,qdef),
      leave:()=>{this.fires=[0,0];this.lookBoss(false);this.tip()}});
  }
  /* 每分好一件，那一側的火盆就竄高（只對有啟用火盆反饋的題頁生效） */
  feed(picks,qdef){
    const r=this.data;if(!qdef?.brazierFeed||!this.bowls.length||!Array.isArray(picks))return;
    const cols=r.scene?.braziers?.burstColors||[[0xfff0b8,0xffb24a,0xff7a2a],[0xd6efff,0x7fc4ff,0x4b86ff]];
    const now=[picks.filter(p=>p===0).length,picks.filter(p=>p===1).length];
    now.forEach((n,i)=>{if(n>this.fires[i]){const x=r.braziers[i];playCue("prop-spark");this.s.fxBurst(x,r.brazierY-10,{n:12,dir:-Math.PI/2,spread:1.4,speed:[60,240],grav:-80,colors:cols[i],ttl:[300,620]})}});
    this.fires=now;
  }
  advancePage(){
    const pages=questPages(this.data);
    if(this.page+1<pages.length){this.page++;playCue("quiz-ok");this.ask();return}
    this.page=0;this.passed();
  }
  judge(res,qdef){
    const s=this.s,r=this.data,log=S.study[r.id];
    const hint=!res.ok&&this.fails+1>=(qdef?.hintAt??2);
    /* 次數只從「這一關從沒答過」開始記：舊存檔以前答過幾次查不到，就一直留白（冒險證明顯示未知） */
    const fresh=log.first.every(v=>v===null)&&!log.miss&&!log.lose&&!this.q.pass&&!this.q.answered&&!this.q.lose&&!S.lit.includes(r.id);
    if(log.tries||fresh){log.tries=Math.min(99,(log.tries||0)+1);log.hints=Math.min(99,(log.hints||0)+Number(hint))}
    /* 舊存檔已點亮但沒記首答時，以第一次實際作答補上。 */
    log.first[this.page]??=res.ok;
    if(!res.ok)log.miss=Math.min(99,log.miss+1);
    save();
    if(res.ok){
      const q=this.q;
      if(this.pageCorrect)this.pageCorrect[this.page]=[];
      if(this.pageMissedGroups)this.pageMissedGroups[this.page]=[];
      if(this.page+1<questPages(r).length)q.answered=this.page+1;
      else q.pass=true;
      save(true);
      if(res.resultBody){
        playCue("quiz-ok");
        QuestUi.card(res.resultTitle||"完全正確！",res.resultBody,[[this.page+1<questPages(r).length?"下一題":"繼續",()=>this.advancePage()]]);
        return;
      }
      this.advancePage();return;
    }
    this.fails++;this.fires=[0,0];playCue("quiz-wrong");
    if(qdef?.keepCorrect){
      this.pageCorrect||=[];this.pageMissedGroups||=[];
      this.pageCorrect[this.page]=res.correctItems||[];
      this.pageMissedGroups[this.page]=res.wrongGroups||[];
    }
    for(const x of r.braziers||[])s.fxSmoke(x,r.brazierY,1.2);
    QuestUi.card(res.title,`${res.body}${hint?`<p class="q-hint"><b>${htmlText(r.talk.keeper)}</b>${htmlText(r.talk.hint)}</p>`:""}`,
      [["再試一次",()=>this.ask()],[r.talk.retry||"先去看看那四樣東西",()=>{this.lookBoss(false);this.tip()}]]);
  }
  passed(){
    const s=this.s,r=this.data,q=this.q;
    q.pass=true;delete q.answered;this.pageFails=[];this.pageLast=[];this.pageCorrect=[];this.pageMissedGroups=[];save(true);QuestUi.close();setMsg("");this.busy=true;playCue("stage-clear");
    const gc=r.scene?.braziers?.glowColors||[0xffb24a,0x7fc4ff];
    (r.braziers||[]).forEach((x,i)=>{for(let n=0;n<7;n++){
      const o=this.glow(x,r.brazierY,gc[i]||0xffd98a,1.5,12);
      s.tweens.add({targets:o,x:this.boss.x,y:this.boss.y-20,scaleX:.5,scaleY:.5,delay:n*70,duration:430,ease:"Quad.In",onComplete:()=>{o.destroy();s.fxSpark(this.boss.x+Phaser.Math.Between(-40,40),this.boss.y+Phaser.Math.Between(-60,40),1,i?0x9fd4ff:0xffd98a)}})}});
    this.later(980,()=>{this.busy=false;this.fires=[0,0];this.wake();s.fxShake(220,.005);QuestUi.say("statue",r.talk.pass,()=>this.startFight(),r)});
  }
  /* ---------- 對戰 ---------- */
  startFight(){
    const s=this.s,r=this.data,b=this.boss,h=s.hero,w=s.physics.world;
    this.phase="intro";const turn=this.turn=(this.turn||0)+1,off=()=>this.phase!=="intro"||turn!==this.turn; /* 快速停手又開戰：上一次的演出不算數 */
    this.second=false;this.waves=[];this.count=0;this.since=0;this.lastMove="";this.shield=false;this.act=null;this.used={};
    this.maxhp=questBossHp(this.q.lose,r);b.setData({hp:this.maxhp,dead:false,poison:null,slowUntil:0});
    s.mana=100;s.hp=s.maxhp;s.drawHud();setMsg("");$("scr-game").classList.add("quest-fight");QuestUi.bar(this.maxhp,this.maxhp,r.barTitle||r.talk.boss);
    if(h.x<r.gate+70)h.setPosition(r.gate+90,h.y);
    s.syncHeroBody();
    s.worldL=r.gate;w.setBounds(r.gate,0,r.width-r.gate,540);
    const cam=s.cameras.main;cam.panEffect.reset();cam.setBounds(r.gate,0,r.width-r.gate,540);cam.startFollow(h,false,.08,.08);
    if(r.candles?.length)this.candle(0);
    this.perch();this.wake();playCue("foe-roar");s.fxShake(420,.006);
    if(r.plinth>0){
      const crack=n=>s.fxBurst(b.x,b.y,{n,speed:[80,360],grav:640,colors:[0x9aa0b4,0x6b7186,0xd8dcea],blend:"NORMAL",ttl:[420,900],scale:1.5});
      crack(16);
      this.later(420,()=>{if(off())return;crack(26);playSfx("hit",{crash:true});
        const dir=h.x<r.bossX?1:-1,x=r.bossX+dir*230;
        b.setFlipX(dir<0);b.setDepth(9);this.setPose(this.art?.leap);
        s.tweens.add({targets:b,x,duration:620,ease:"Sine.InOut"});
        s.tweens.add({targets:b,y:b.y-90,duration:280,ease:"Quad.Out",onComplete:()=>s.tweens.add({targets:b,y:this.floorY,duration:300,ease:"Quad.In",onComplete:()=>{
          this.setPose(this.art?.land);this.squash();s.fxDust(b.x,GROUND_Y,2,1);s.fxShake(260,.008);playSfx("land",{hard:true})}})})});
      this.later(1500,()=>{if(off())return;this.phase="fight";b.body.enable=true;b.setData("poison",null);this.rest(450)});
    }else{
      b.setDepth(9);s.fxRing(b.x,b.y,0xff9a4a,2.2);
      this.later(800,()=>{if(off())return;this.phase="fight";b.body.enable=true;b.setData("poison",null);this.rest(450)});
    }
  }
  candle(i){const x=this.data.candles[i];if(x!==undefined&&!this.s.candles.some(c=>c.active&&c.x===x&&c.getData("on")))this.s.addCandle(x)}
  squash(){const b=this.boss;this.s.tweens.add({targets:b,scaleX:{from:this.k*1.1,to:this.k},scaleY:{from:this.k*.86,to:this.k},duration:220,ease:"Back.Out"})}
  v(pair){return Array.isArray(pair)?pair[this.second?1:0]:pair}
  rest(ms){const B=this.data.boss;this.act={name:"rest",t:0,len:ms??this.v(B.gap)*QUEST_HARD.gap};this.warn.setVisible(false);this.home=Phaser.Math.Clamp(this.boss.x,B.left+60,B.right-60)}
  pick(){
    const B=this.data.boss,all=B.moves||["dive","charge","slam"];
    if(!this.second)return all[this.count++%all.length];
    if(B.guaranteedMove&&this.since>=2)return B.guaranteedMove;
    return Phaser.Math.RND.pick(all.filter(m=>m!==this.lastMove));
  }
  moveCtx(name){
    const self=this,B=this.data.boss;
    return {
      room:this.data,cfg:B.moveParams[name],scene:this.s,boss:this.boss,hero:this.s.hero,fx:this.fx,front:this.shots,
      floorY:this.floorY,k:this.k,
      v:p=>self.v(p),wall:d=>self.wall(d),say:(t,c)=>{if(self.act?.stage==="open"||self.used[name]?.show!==false)self.say(t,c)},hideWarn:()=>self.warn.setVisible(false),
      hurt:(dmg,x)=>{const hp=self.s.hp;self.hurt(dmg,x);if(self.s.hp<hp&&self.used[name])self.used[name].hit=true},open:n=>self.open(n),ghost:(t,g)=>self.ghost(t,g),squash:()=>self.squash(),
      spawnWave:w=>self.waves.push(w),isCurrent:a=>self.act===a,
      moveImage:(key,x,y,h,flip,angle)=>self.moveImage(key,x,y,h,flip,angle)
    };
  }
  moveImage(key,x,y,h,flip,angle){
    const image=this.moveArt||=this.s.add.image(x,y,key).setDepth(10.6);
    this.s.hdFit(image,h);
    image.setVisible(true).setPosition(x,y).setFlipX(flip).setRotation(angle);
  }
  begin(){
    const name=this.pick(),B=this.data.boss,move=QUEST_MOVES[name];
    this.lastMove=name;this.since=B.guaranteedMove&&name===B.guaranteedMove?0:this.since+1;
    const dir=move?.pickDir?move.pickDir(this.moveCtx(name),this.boss,this.s.hero):(Math.sign(this.s.hero.x-this.boss.x)||-1);
    this.act={name,stage:"wind",t:0,dir,x:this.s.hero.x};this.track(name);this.boss.setFlipX(dir>0);playCue("foe-warn");
  }
  /* 大字只在還需要的時候出：每招前兩次、半血變招後再一次、連兩次被同一招打中就再提醒。姿勢、落點、聲音與預警時間不變 */
  track(name){
    const prev=this.used[name],count=(prev?.count||0)+1,run=prev?.hit?prev.run+1:0,again=this.second&&!prev?.second;
    this.used[name]={count,run,second:this.second,hit:false,show:count<=2||again||run>=2};
  }
  wall(dir){const B=this.data.boss;return dir>0?B.right:B.left}
  open(name){
    const B=this.data.boss,a=this.act;
    a.stage="open";a.t=0;a.len=this.v(B.moveParams[name].open)*QUEST_HARD.open+(this.q.lose>=3?B.mercy:0);
    this.warn.setVisible(false);this.boss.clearTint();
  }
  say(text,color="#fff2c4"){
    const r=this.data,b=this.boss;
    const x=Phaser.Math.Clamp(b.x,r.gate+210,r.width-190),yMin=x<r.gate+420?185:132,top=b.y-r.boss.height/2-24;
    /* 飛到高處時頭上沒位置：字改放腳下，不蓋住臉 */
    this.warn.setText(text).setColor(color).setPosition(x,top<yMin-40?b.y+r.boss.height/2+26:Math.max(top,yMin)).setVisible(true);
  }
  hurt(dmg,x){const s=this.s;s.readDashInput();s.hurtHero(s.guardDmg(dmg*QUEST_HARD.dmg*(this.data.boss.soft?.[S.job]||1)),x)}
  struck(){
    const r=this.data,B=r.boss,hp=this.boss.getData("hp");QuestUi.bar(hp,this.maxhp);
    if(this.art&&(this.act?.name==="rest"||this.act?.stage==="open"))this.painUntil=this.s.time.now+150; /* 破綻與喘息時被打會縮一下；出招中不打斷 */
    if(!this.second&&hp<=this.maxhp/2){
      this.second=true;this.shield=true;this.waves=[];this.fx.clear();this.shots.clear();
      this.act={name:"roar",t:0};this.say(r.talk.roar||"守衛動真格了！","#ffd0a0");
      const s=this.s,b=this.boss;s.fxShake(500,.007);s.fxRing(b.x,b.y,0xff9a4a,2.6);playCue("foe-roar",0.92);
      if(r.candles?.[1]!==undefined){this.candle(1);s.fxPillar(r.candles[1],.8)}
      if(this.q.lose>=3)this.throwHeart();
    }
  }
  throwHeart(){
    const s=this.s,r=this.data,x=r.gate+40,heart=s.heartsGroup.create(x,300,"heart",0).setDepth(12);
    s.hdFit(heart,56);heart.setData("heal",r.boss.heart);heart.body.setSize(40/heart.scaleX,40/heart.scaleY);heart.setVelocity(260,-260);heart.body.setDragX(190);heart.setBounce(.4);
    s.floatText(x+170,250,r.talk.keeper+"：接住！","#ffd9e0",24,false,"rgba(10,12,28,.88)");
  }
  step(time,dt){
    const a=this.act,b=this.boss,B=this.data.boss;if(!a)return;
    a.t+=dt;this.fx.clear();this.shots.clear();
    const slow=this.s.chilled(b)?1.12:1;if(slow>1&&a.name==="rest")a.t-=dt*(1-1/slow);
    if(a.name==="rest"){
      const l=1-Math.exp(-dt/170),ry=B.fly?(B.restY??326)+Math.sin(time/300)*(B.restBob??9):this.floorY;
      b.x+=(this.home-b.x)*l;b.y+=(ry-b.y)*l;
      b.setAngle(B.fly?Math.sin(time/300)*2.2:0).setScale(this.k*(1+Math.sin(time/150)*.018),this.k).setFlipX(this.s.hero.x>b.x);
      if(a.t>=a.len)this.begin();
    }else if(a.name==="roar"){
      b.setAngle(Math.sin(time/28)*1.6).setScale(this.k*1.06).setTint(0xffb48a);
      if(a.t>=B.roar){this.shield=false;b.clearTint();this.rest()}
    }else{
      const move=QUEST_MOVES[a.name],ctx=this.moveCtx(a.name);
      if(a.stage==="open"){
        move?.open?.(ctx,a,time,dt);
        if(a.t>=a.len)this.rest();
      }else if(a.stage==="wind")move?.wind?.(ctx,a,time,dt);
      else move?.act?.(ctx,a,time,dt);
    }
    this.stepPose(time);
    this.moveWaves(time,dt);
  }
  moveWaves(time,dt){
    const list=this.waves;
    if(list.length){
      const keep=list.filter(w=>{
        if(this.waves!==list)return false;
        const mn=w.move||"slam",move=QUEST_MOVES[mn];
        return move?.stepWave?move.stepWave(this.moveCtx(mn),w,time,dt):false;
      });
      if(this.waves===list)this.waves=keep; /* 這一波打倒主角時已經清空，不要再寫回去 */
    }
    if(this.s.dead){this.fx.clear();this.shots.clear()} /* 致死的那一格，招式會接著把自己畫完：一起收掉 */
  }
  ghost(time,gap){
    if(this.s.fxReduced||time-(this.ghostAt||0)<gap)return;this.ghostAt=time;
    const b=this.boss,o=this.s.add.image(b.x,b.y,this.bossTex||this.data.boss.tex,b.frame.name).setOrigin(b.originX,b.originY).setScale(b.scaleX,b.scaleY).setFlipX(b.flipX).setAngle(b.angle).setDepth(8.4).setTint(0xff9a6a).setAlpha(.42);
    this.s.tweens.add({targets:o,alpha:0,duration:240,onComplete:()=>o.destroy()});
  }
  /* ---------- 勝負 ---------- */
  unlock(){
    const s=this.s,r=this.data,cam=s.cameras.main;
    s.worldL=0;s.physics.world.setBounds(0,0,r.width,540);cam.setBounds(0,0,r.width,540);
    this.waves=[];this.act=null;this.fx.clear();this.shots.clear();this.top.clear();this.warn.setVisible(false);QuestUi.bar(null);$("scr-game").classList.remove("quest-fight");
  }
  settleGuard(done){
    const b=this.boss;
    this.moveArt?.setVisible(false);
    QuestUi.bar(null);
    b.setPosition(b.x,this.floorY).setAngle(0).setScale(this.k).clearTint();
    this.setPose(this.art?.down);
    this.s.fxDust(b.x,GROUND_Y+2,1.28,.54);playSfx("land",{hard:true});
    this.later(this.data.boss.settleMs,done);
  }
  won(){
    if(this.phase==="won")return;
    const s=this.s,r=this.data,b=this.boss,x=b.x,lv0=heroLv();
    this.phase="won";s.levelQuiet=true;this.waves=[];this.act=null;this.fx.clear();this.shots.clear();this.top.clear();this.warn.setVisible(false);
    b.setData("dead",true);b.body.enable=false;b.clearTint();this.eye?.setVisible(false);
    S.quest[r.id]={...this.q,pass:false,lose:0};delete S.quest[r.id].answered;journalLocation("hall");
    const first=!S.lit.includes(r.id),room=ROOMS.find(rm=>rm.id===r.id),got=awardRoom(room,HERO_LEVEL.guard),list=got.list;
    list.push("戰鬥經驗 +"+(HERO_LEVEL.guard+(first?HERO_LEVEL.room:0)));
    let drop=null;
    if(first){const g=guardRelic(r.id);
      if(g&&!S.loot.own.includes(g.id)){drop=gainLoot(S.loot,g);list.unshift(drop.scraps?g.name+"（重複，鍛造碎片 +"+drop.scraps+"）":GEAR_RARE[g.rare].name+"裝備「"+g.name+"」")}}
    if(first)list.push("生命上限 +"+ROOM_HP);
    S.jobPass=true;
    s.levelQuiet=false;save(true);refreshChar();updateSkillUI();
    s.cameras.main.setBounds(0,0,r.width,540); /* 守衛倒在場邊時，鏡頭也能把牠放到中間 */
    if(r.boss.settleMs){
      if(drop)s.spawnDrop(drop,x,b.y);
      this.settleGuard(()=>{this.unlock();this.confess(first,()=>this.result(first,list,got,drop))});
      return;
    }
    this.setPose(this.art?.hurt);
    s.bossFall(b,{keep:!!this.art?.down,floor:this.floorY,fig:this.art?FOE_ART[this.data.boss.pose]:null,h:this.data.boss.height,onBurst:()=>{QuestUi.bar(null);this.setPose(this.art?.down);if(drop)s.spawnDrop(drop,x,b.y)},
      lines:[...(first?[r.name+"點亮！","生命上限 +"+ROOM_HP]:["守衛退下了！"]),...(heroLv()>lv0?["升到 Lv "+heroLv()+"！"]:[])],
      done:()=>{
        playCue("prop-spark",0.9);if(r.scene?.center?.litTint!==undefined)this.gate?.setTint(r.scene.center.litTint);
        if(this.gateGlow)s.tweens.add({targets:this.gateGlow,alpha:.75,duration:700});s.fxPillar(r.bossX,2.2);
        this.later(1100,()=>{this.unlock();this.confess(first,()=>this.result(first,list,got,drop))});
      }});
  }
  /* v94 守衛倒下後的一句（主線，第一次打贏才講）：單獨一個對話框，按攻擊或跳就往下，之後才是結算 */
  confess(first,next){
    if(first&&typeof StoryBeats!=="undefined")StoryBeats.lampLit(); /* v97 之後走回底層大廳有一句 */
    const line=first&&typeof STORY!=="undefined"&&STORY.guards[this.data.id];
    if(!line){next();return}
    if(typeof Story!=="undefined")Story.mark("guard:"+this.data.id);
    QuestUi.say("statue",[line],next,this.data);
    QuestUi.lock=performance.now()+600; /* 剛打完還在按攻擊，別連這句一起翻過去 */
  }
  /* 結算分兩拍：先看拿到什麼，首通再看一句話與兩個生活例子；對照表收進線索頁。重打只有第一拍 */
  result(first,list,got,drop){
    const r=this.data,res=r.result||{},loot=drop||got.gift,g=loot?.g;
    const home=()=>leaveQuest({entryMessage:got.short,buffTopic:first?ROOMS.find(rm=>rm.id===r.id).topic:""});
    const done=this.resultChoices([["回到"+hallName(),home],["查看裝備",()=>{home();openTools("equip")}]]);
    const hero=g?`<div class="q-loot r${g.rare}"><img src="${gearIcon(g)}" alt="" onerror="this.remove()"><p><small>${GEAR_RARE[g.rare].name}${g.slot==="weapon"?"武器":"裝備"}${loot.scraps?"（重複）":""}</small><b>${htmlText(g.name)}</b><span>${htmlText(loot.scraps?"鍛造碎片 +"+loot.scraps:g.good)}</span></p></div>`:"";
    const rest=g?list.filter(t=>!t.includes(g.name)):list;
    const title=first?r.talk.winTitle:r.talk.replayTitle,body=`${hero}<ul class="q-got">${rest.map(t=>`<li>${htmlText(t)}</li>`).join("")}</ul>`;
    if(!first){QuestUi.card(title,body,done,"is-result");return}
    QuestUi.card(title,body,[["繼續",()=>this.lesson(done)]],"is-result");
    QuestUi.lock=performance.now()+1200; /* 剛打完還在按攻擊，別一下就翻過去 */
  }
  lesson(buttons){
    const res=this.data.result||{};
    QuestUi.card("今天記住這一句",`<p class="q-core">${htmlText(res.core||"")}</p>${questLifeHtml(res)}<p class="q-tip">完整對照表收在「線索」裡，隨時可以回頭看。</p>`,buttons,"is-result is-lesson");
  }
  onDown(){this.act=null;this.waves=[];this.fx.clear();this.shots.clear();this.warn.setVisible(false);this.moveArt?.setVisible(false);this.boss.body.enable=false}
  lost(quiet){ /* quiet＝直接回存檔點，不跳選單 */
    const r=this.data,log=S.study[r.id];this.q.lose++;log.lose=Math.min(99,log.lose+1);save(true);this.phase="lost";this.unlock();this.perch();
    if(!quiet)QuestUi.card("倒下了…別灰心",`<p>${htmlText(r.talk.lost)}</p>${this.q.lose>=3?`<p class="q-hint">${htmlText(r.talk.help)}</p>`:""}`,
      this.lostChoices());
  }
  lostChoices(){return [["立刻再戰",()=>this.startFight()],["先回"+hallName(),()=>leaveQuest()]]}
  resultChoices(done){return done}
  /* ---------- 每幀 ---------- */
  update(time,dt){
    const s=this.s,r=this.data,b=this.boss,calm=s.fxReduced;
    if(this.keeper){this.keeper.setFlipX(s.hero.x>r.keeper);const k=this.keeper.getData("baseScale");this.keeper.setScale(k,k*(1+.008*Math.sin(time/520)))}
    this.keeperGlow.setAlpha(.42+.1*Math.sin(time/170));
    /* 角色頭上出現符號時，那樣東西的名字往上讓開，不被符號蓋住；站在說話對象旁邊時只留角色頭上那一個 */
    const at=s.heroMark?.kind?s.nearDoor?.id:null;
    for(const id in this.plates){
      const t=this.plates[id],y0=t.getData("y0")??t.y;if(t.getData("y0")===undefined)t.setData("y0",y0);
      const want=id===at?Math.min(y0,s.hero.body.bottom-226):y0;t.y+=(want-t.y)*Math.min(1,dt/90);
    }
    this.mark.setVisible(!this.q.talk&&at!=="keeper"&&!QuestUi.open).setY(GROUND_Y-226+(calm?0:Math.sin(time/220)*5));
    for(const p of this.props){
      const seen=this.q.found.includes(p.id);
      if(!seen)p.glow.setAlpha(.3+.18*Math.sin(time/320+p.x));
      else if(p.lit)p.glow.setAlpha(.62+.1*Math.sin(time/90)+.06*Math.sin(time/37));
    }
    this.back.clear();
    if(this.bowls.length){
      const brCols=r.scene?.braziers?.colors||[[0xd8481c,0xffb24a,0xfff2c0],[0x2b57d8,0x7fc4ff,0xe6f6ff]];
      this.bowls.forEach((o,i)=>{
        o.level=(o.level||0)+((this.fires[i]||0)-(o.level||0))*Math.min(1,dt/140);
        const l=.35+o.level,cols=brCols[i]||brCols[0];
        o.glow.setAlpha(Math.min(.95,.2+.22*l)).setScale(3+1.5*l);
        cols.forEach((c,n)=>{const h=(26+26*l)*(1-n*.26),w=(15+5*l)*(1-n*.28);
          for(const [dx,k] of [[-14,.72],[14,.78],[0,1]]){const sway=calm?0:Math.sin(time/95+dx+n)*5,bx=o.x+dx,by=r.brazierY+6;
            this.back.fillStyle(c,.72+.1*n).fillPoints([{x:bx-w*k,y:by},{x:bx-w*k*.72+sway*.3,y:by-h*k*.45},{x:bx+sway,y:by-h*k},{x:bx+w*k*.72+sway*.3,y:by-h*k*.45},{x:bx+w*k,y:by}],true)}})});
    }
    this.arrow.setVisible(this.phase==="explore"&&!QuestUi.open&&!questLeft(r)&&s.cameras.main.scrollX<r.bossX-1100);
    if(this.arrow.visible)this.arrow.setX(1100+Math.sin(time/170)*10);
    if(this.phase==="intro"||this.phase==="fight"){ /* 光壁：打完才散去 */
      const g=this.top.clear(),x=r.gate;
      /* 單畫面守衛房（gate=0）房緣就是牆；照畫只會在左緣剩半截淡黃條 */
      if(x>0)for(const [w,a] of [[26,.12],[15,.2],[7,.5]])g.fillStyle(0xffdf9a,a*(.8+.2*Math.sin(time/200))).fillRect(x,0,w,GROUND_Y+4);
      s.bossShadow.setVisible(true).setPosition(b.x,GROUND_Y+6).setScale(1.7*Math.max(.5,1-(this.floorY-b.y)/420),1).setAlpha(.45);
    }else if(this.phase!=="won")s.bossShadow.setVisible(false);
    if(!s.physics.world.isPaused)this.moveArt?.setVisible(false);
    if(this.phase==="fight"&&!s.dead&&!s.physics.world.isPaused&&!QuestUi.open)this.step(time,dt);
    if(this.eye?.visible){this.placeEye();this.eye.setAlpha(.7+.2*Math.sin(time/130))}
  }
}
if(BattleScene)Object.assign(BattleScene.prototype,QUEST_SCENE);
