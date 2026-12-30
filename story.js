"use strict";
/* v94 主線《沒有人回的第一封信》。劇情的句子只寫在這裡（依 docs/story/審查_劇情逐句定稿_Neon.md 第 3 節），
   開場圖卡、船夫、守衛、信使、信紙、彩蛋都讀這一份。台詞裡不放網頁名詞。
   這支要排在 intro.js、pier.js、ch1-common.js 前面；介面函式在用到時才碰其他檔案的全域。 */
const STORY={
  /* 開場三張圖卡，一張一句；畫面上遇到逗號換行 */
  cards:["雲城能浮在半空，全靠每晚一去一回的信。","直到那一晚，城裡寄出了信，遠方卻再沒回音。","最後一班渡船靠了岸。你口袋裡，躺著一封全白的信。"],
  /* 雲渡口船夫：每次最多三句。hello 是靠岸，send 是暖完身以後的送行（原稿的「順著石階上去」改成現在的吊橋） */
  boatman:{
    hello:["到了。別怪我沒提醒，昨晚開始城裡的燈就一直在滅。","你口袋裡那張白紙……行吧，現在連信都鬧脾氣了。","上去前先暖個身。城裡那些守衛最近誰都不認，見人就揮拳。"],
    send:["還行，至少不會第一回合就飛回雲海裡。","往右過吊橋就是城門。那張白紙要是冒出字，記得回來讓我瞧一眼。"]},
  /* 序章五關守衛倒下後的一句（第一次打贏、結算之前） */
  guards:{
    "pro-01":"……頭好痛。那晚敲門聲一直沒停，我把門反鎖了——然後就什麼都不記得了。",
    "pro-02":"我才沒偷！那晚有人一直敲門，我怕信被白影擦掉，才全搶來藏著的！",
    "pro-03":"門牌沒錯……是有個沒臉的白影，把城名一頁一頁抹成空白……",
    "pro-04":"印章不是我藏的。敲門聲響完，回信全變白紙，我根本不知道該蓋哪一顆！",
    "pro-05":"不是我想亂塗……白影把字擦光了，我只想把牆重新填滿而已。"},
  /* 迷途信使倒下 */
  messenger:["我沒有迷路。是信上的地址，被擦掉了。","……你口袋裡那張紙，字是不是浮出來了？"],
  /* 信紙九行，順序＝章節順序（序章、第 1 章…逆城）。拿到第幾行見 Story.has */
  letter:["你好，有人在嗎？","我不知道該從哪裡寫起，","只好把字寫得好看一點，免得你一眼就略過。","我試了無數次，想讓這張紙一打開就先動起來。","改過好多次，每一張我都留著。",
    "今天終於把它寄出去了。","是不是你們找不到我？","有回音了，語氣很客氣，卻連我問了什麼都沒看。","如果你看到了，可以回我一句嗎？"],
  /* 彩蛋：一句就好，不擋路 */
  eggs:{wolf:"你這身毛哪來的？……算了，只要不是那道白影就行。",bell:"它自己就會響，別再幫它上發條了。",
    ferry:"身子還沒暖，就想搭船開溜？先往右，城門在等你。"}
};

/* ===== 信紙、信使告別 ===== */
const Story={
  /* 第 i 行拿到了沒：沿用打贏旗標與線索，不另開一份進度，舊存檔讀進來就有。
     之後的章節只要在打贏時把「信紙・那一行」放進線索，這裡不用改。 */
  has(i){
    if(S.clues?.includes("信紙・"+STORY.letter[i]))return true;
    if(i===0)return S.boss<=0;
    if(i===1)return !!S.castle?.zones?.ch1?.solved?.includes("nameless");
    return false;
  },
  got(){return STORY.letter.map((_,i)=>i).filter(i=>this.has(i))},
  /* 拿到了但還沒翻看過的行（看過的記在每班的 told） */
  fresh(){return this.got().filter(i=>!S.told?.includes("letter:"+i))},

  /* ---------- 地圖頁的信封鈕 ---------- */
  button(){
    let b=$("letterOpen");if(b)return b;
    const head=document.querySelector("#view-map .map-head"),proof=$("proofOpen");if(!head||!proof)return null;
    b=document.createElement("button");b.type="button";b.id="letterOpen";
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.500h18v13H3z" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.700" stroke-linejoin="round"/><path d="m3.500 6 8.500 7 8.500-7" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linejoin="round"/></svg><span>信紙</span>';
    b.onclick=()=>this.open();head.insertBefore(b,proof);return b;
  },
  refresh(){
    const b=this.button();if(!b)return;
    const fresh=this.fresh().length>0;
    b.classList.toggle("is-new",fresh);b.setAttribute("aria-label",fresh?"信紙（有新的一行）":"信紙");
  },

  /* ---------- 信紙檢視 ---------- */
  paper(lines){
    return '<div class="letter-paper"><ol class="letter-lines">'+STORY.letter.map((text,i)=>
      lines.has(i)?'<li class="'+lines.get(i)+'"><span>'+htmlText(text)+'</span></li>':'<li class="is-blank"><span aria-label="還是空白"></span></li>').join("")+'</ol></div>';
  },
  open(){
    this.close();
    const fresh=new Set(this.fresh()),got=this.got();
    const el=document.createElement("div");el.id="letterPanel";el.className="story-layer";
    el.innerHTML='<div class="story-box ui-frame" role="dialog" aria-modal="true" aria-label="那封信"><h2 class="ui-title">口袋裡的信</h2>'+
      this.paper(new Map(got.map(i=>[i,fresh.has(i)?"is-new":""])))+
      '<div class="story-foot"><span class="letter-count">浮出 '+got.length+' / '+STORY.letter.length+' 行</span>'+
      '<button type="button" class="ui-btn" data-act="intro">重看開場</button><button type="button" class="ui-btn primary" data-act="close">收起來</button></div></div>';
    el.addEventListener("click",e=>{
      const act=e.target.closest("button")?.dataset.act;
      if(act==="close"||e.target===el)this.close();
      else if(act==="intro"){this.close();Intro.play()}
    });
    this.lastFocus=document.activeElement;document.body.appendChild(el);
    addEventListener("keydown",this.panelKey,true);
    el.querySelector('[data-act="close"]').focus({preventScroll:true});
    if(fresh.size){S.told||=[];for(const i of fresh)S.told.push("letter:"+i);save()}
    this.refresh();
  },
  panelKey(e){
    if(e.code!=="Escape"){if(e.code!=="Tab"&&e.code!=="Enter"&&e.code!=="Space")e.stopImmediatePropagation();return}
    e.preventDefault();e.stopImmediatePropagation();Story.close();
  },
  close(){
    const el=$("letterPanel");if(!el)return;
    removeEventListener("keydown",this.panelKey,true);el.remove();
    this.lastFocus?.focus?.({preventScroll:true});this.lastFocus=null;
  },

  /* ---------- 信使告別：兩句話 → 信紙第一行一個字一個字浮出來 → 回到結算 ---------- */
  messengerFace(s){
    const key="boss-kneel-v50";if(!s.textures.exists(key))return "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";
    const c=document.createElement("canvas");c.width=c.height=200;
    c.getContext("2d").drawImage(s.textures.get(key).getSourceImage(),1024+125,105,190,190,0,0,200,200);
    return c.toDataURL();
  },
  farewell(scene,done){
    QuestUi.say("boss",STORY.messenger,()=>this.reveal(0,done),{talk:{boss:"迷途信使"},scene:{bossFace:this.messengerFace(scene)}});
  },
  /* 浮出第 i 行：1.5 秒內寫完；寫到一半按一下直接寫完，寫完再按一下收起來 */
  reveal(i,done){
    const text=STORY.letter[i],el=document.createElement("div");
    el.id="storyReveal";el.className="story-layer";
    el.innerHTML='<div class="story-box ui-frame" role="dialog" aria-label="信紙浮出了字"><div class="letter-paper is-single"><p class="letter-reveal" aria-label="'+htmlText(text)+'">'+
      [...text].map(ch=>'<span aria-hidden="true">'+htmlText(ch)+'</span>').join("")+'</p></div>'+
      '<div class="story-foot"><span class="letter-count">地圖頁的「信紙」可以隨時翻看。</span><button type="button" class="ui-btn primary">繼續</button></div></div>';
    const chars=[...el.querySelectorAll(".letter-reveal span")],step=Math.min(150,1300/chars.length);
    chars.forEach((c,n)=>c.style.animationDelay=Math.round(200+n*step)+"ms");
    const opened=performance.now(),until=200+chars.length*step;
    let shown=!!matchMedia("(prefers-reduced-motion:reduce)").matches; /* 減少動態：字直接出現，按一下就收 */
    const full=()=>shown||performance.now()-opened>=until;
    const next=()=>{
      if(performance.now()-opened<350)return; /* 剛剛按掉對話的那一下不算 */
      if(!full()){shown=true;el.classList.add("is-full");return}
      removeEventListener("keydown",key,true);el.remove();done?.();
    };
    const key=e=>{if(e.code==="Tab")return;e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)next()};
    el.addEventListener("click",next);addEventListener("keydown",key,true);
    if(typeof resetBattleInput==="function")resetBattleInput();
    document.body.appendChild(el);playCue("prop-spark",.8);
  }
};
