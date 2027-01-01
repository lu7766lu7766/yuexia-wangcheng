/* 守衛出題的四種作答方式（sort／order／pick／fill）與共用小工具。場景流程在 quest.js，對話框在 quest-ui.js。 */
"use strict";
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
