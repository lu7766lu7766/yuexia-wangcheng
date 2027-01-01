/* 守衛關的對話框、試煉盤、結算畫面與守衛血條（QuestUi）。作答方式在 quest-quiz.js。 */
"use strict";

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
