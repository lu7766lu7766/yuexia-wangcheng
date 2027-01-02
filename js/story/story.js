"use strict";
/* v94 主線《沒有人回的第一封信》。劇情的句子只寫在這裡（序章依 docs/story/設計稿_序章主線_師父與提燈少女.md，台詞照抄），
   開場圖卡、船夫、守衛、提燈少女、結尾、信紙、彩蛋都讀這一份。台詞裡不放網頁名詞。
   這支要排在 intro.js、pier.js、ch1-common.js 前面；介面函式在用到時才碰其他檔案的全域。 */
const STORY={
  /* 開場五張圖卡（定稿：docs/story/設計稿_序章主線_師父與提燈少女.md）。一張一段，畫面上照標點分成幾截浮出 */
  cards:["雲城會浮在天上，是因為每晚都有人寄信，也都等得到回音。",
    "七天前，回音停了。燈一盞盞熄滅，整座城開始往下掉。正下方，就是你的家鄉。",
    "你的師父羅恩，是城裡最後一位信使。他說：「我進去看看，三天就回來。」",
    "第七天，只回來一封信。封蠟是師父的，裡面一個字也沒有。",
    "你搭上最後一班渡船。找到師父，把燈點回來，趕在雲城墜落以前。"],
  /* 雲渡口船夫：每次最多三句。hello 是靠岸，send 是暖完身以後的送行 */
  boatman:{
    hello:["到了。再晚一天，這座城就直接砸在你家屋頂上了。","找羅恩？是我載他過來的。他翻過城牆，就沒再出來。","先暖個身。城裡的守衛忘了自己在守誰，見人就打。"],
    send:["往右過吊橋就是城門。五盞大燈都點亮，鐘樓的門才會開。羅恩最後就是往那裡去的。","要是看見一道沒有臉的白影，別跟它說話。你說過的話，它會擦掉。"]},
  /* 序章五關守衛倒下後的一句（第一次打贏、結算之前） */
  guards:{
    "pro-01":"……頭好痛。戴寬帽的？我不敢開門，他自己翻進去了。可是那一晚，敲門聲還是沒停。",
    "pro-02":"我沒有偷信！白影一碰，字就沒了，我才全藏起來。",
    "pro-03":"門牌沒有錯……是那道白影，把城名一頁一頁抹掉。老信使追著它，往鐘樓去了。",
    "pro-04":"印章不是我藏的。以前一晚要蓋一千封，現在全是白紙，我不知道該蓋哪一顆。",
    "pro-05":"我不是想亂塗。字都不見了，我只想把牆填滿……老信使進了鐘樓以後，裡面就沒聲音了。"},
  /* 提燈少女：五區各一段（順序不固定，句子互不依賴）＋鐘樓門前（五盞燈全亮） */
  lantern:{
    "pro-01":["你看得見我？……太好了，好久沒有人理我了。","我替這座城提燈。你找的那個戴寬帽的人，我見過。","打贏守衛，那一區的燈就會亮。跟著燈走，就追得上他。"],
    "pro-02":["感覺到了嗎？城頓了一下。每亮一盞燈，它就掉得慢一點。","以前每晚有一千封信，從這些管子飛過去。","你師父在這裡翻了很久。他在找一封沒有地址的信。"],
    "pro-03":["地圖上的城名，一個一個不見了。是那道白影擦的。","大家叫它『無聲』。它走過的地方，連腳步聲都沒有。","我很怕它。可是……它好像也在找東西。"],
    "pro-04":["小心齒輪。沒有人告訴它們，信已經停了。","你看，爐邊有你師父的封蠟。他在這裡封了一封信。","就是你口袋裡那封吧？他寄出去的時候，上面還有字的。"],
    "pro-05":["這裡收著每一封回信。現在跟你口袋裡那封一樣，全白了。","我好像……也等過一封回信。等了好久好久。","想不起來了。走吧，過了這裡就是鐘樓。"],
    boss:["門開了。他就在裡面。","可是他的腳步聲不見了，跟那道白影一樣。","如果他不認得你，也別停手。把他叫醒。"]},
  /* 最終 Boss 開戰前：一句＋一行旁白 */
  bossIntro:{line:"……收件人是誰？地址……地址在哪裡？",aside:"你認得那頂帽子。"},
  /* 序章結尾六步 */
  ending:{
    awake:["……是你啊。身手變好了。","我沒有迷路。是信上的地址，被擦掉了。","你口袋裡那張紙，是不是有字浮出來了？"],
    heard:["就是這句。我追著白影跑遍全城，到處都聽得到。","它不是來毀掉這裡的……它只是在等一個回音。"],
    calm:"風停了。雲城不再往下掉。",
    mine:"那是……我的字。",ask:"你在跟誰說話？",
    handover:["白影鑽進地底了。我這身傷，追不動了。","接下來交給你了，信使。"]},
  /* 信紙九行，順序＝章節順序（序章、第 1 章…逆城）。拿到第幾行見 Story.has */
  letter:["你好，有人在嗎？","我不知道該從哪裡寫起，","只好把字寫得好看一點，免得你一眼就略過。","我試了無數次，想讓這張紙一打開就先動起來。","改過好多次，每一張我都留著。",
    "今天終於把它寄出去了。","是不是你們找不到我？","有回音了，語氣很客氣，卻連我問了什麼都沒看。","如果你看到了，可以回我一句嗎？"],
  /* 彩蛋：一句就好，不擋路 */
  eggs:{wolf:"你這身毛哪來的？……算了，只要不是那道白影就行。",bell:"它自己就會響，別再幫它上發條了。",
    ferry:"身子還沒暖，就想搭船開溜？先往右，城門在等你。"}
};
/* 誰說的：名字給對話框和「重看劇情」用 */
/* 已經放進 assets/hd94/story/ 的主線圖（寫檔名、不含 .webp）。沒列的一律用替代圖，遊戲不會去抓還不存在的檔。
   補圖的人：放檔 → 這裡加名字 → sw.js 的 OFFLINE_ASSETS 加路徑（tests/story-v95.cjs 會核對三邊一致）。 */
const STORY_ART=["city-falling","master-leaves","blank-letter","lantern-girl","lantern-girl-face"];
const storyArt=name=>STORY_ART.includes(name)?"assets/hd94/story/"+name+".webp":"";
const SPEAKERS={master:"師父",lost:"迷途信使",girl:"提燈少女",boatman:"船夫",guard:"守衛",aside:""};
const ZONE_LABELS={"pro-01":"城門","pro-02":"信使大廳","pro-03":"地圖室","pro-04":"分揀室","pro-05":"回信室"};
const GUARD_NAMES={"pro-01":"石像守衛","pro-02":"偷信鬼","pro-03":"失序的地圖冊","pro-04":"骨頭總管","pro-05":"墨影"};

/* ===== 過場演出：開戰前、結尾。每一句到時間自己換、按一下換下一句、右上角「略過」整段跳過 ===== */
const Cutscene={
  el:null,steps:null,i:0,done:null,onStep:null,timer:0,shownAt:0,scene:null,
  get open(){return !!this.el},
  play(steps,{scene,done,onStep,faces}={}){
    this.close();
    this.steps=steps;this.i=0;this.done=done;this.onStep=onStep;this.scene=scene;this.faces=faces||{};
    const el=this.el=document.createElement("div");el.id="storyScene";el.className="story-scene";el.setAttribute("role","dialog");el.setAttribute("aria-label","劇情");
    el.innerHTML='<div class="ss-box ui-frame"><img class="ss-face" alt=""><div class="ss-words"><b class="ss-who"></b><p class="ss-text" aria-live="polite"></p></div></div>'+
      '<div class="ss-paper letter-paper is-single" hidden><p class="letter-reveal"></p></div>'+
      '<span class="ss-next" aria-hidden="true">點一下繼續</span><button type="button" class="ss-skip">略過</button>';
    el.addEventListener("pointerup",e=>{e.stopPropagation();if(!e.target.closest(".ss-skip"))this.advance()});
    el.querySelector(".ss-skip").addEventListener("click",()=>this.finish());
    for(const t of ["pointerdown","touchstart","mousedown","click"])el.addEventListener(t,e=>e.stopPropagation());
    if(typeof resetBattleInput==="function"){resetBattleInput();resetSceneKeys()}
    $("scr-game").classList.add("in-cutscene");
    document.body.appendChild(el);
    addEventListener("keydown",this.key,true);
    document.addEventListener("visibilitychange",this.visible);
    scene?.events.once("shutdown",this.gone); /* 場面換掉了（讀檔、離開戰場）：過場跟著收，不留一層蓋在畫面上 */
    this.show(0);
  },
  key(e){
    if(!Cutscene.el||e.code==="Tab")return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.repeat)return;
    if(e.code==="Escape"||e.target?.classList?.contains("ss-skip"))Cutscene.finish();else Cutscene.advance();
  },
  visible(){
    if(!Cutscene.el)return;
    clearTimeout(Cutscene.timer);
    if(!document.hidden)Cutscene.arm(Cutscene.steps[Cutscene.i].ms);
  },
  arm(ms){clearTimeout(this.timer);this.timer=setTimeout(()=>this.next(),ms)},
  show(i){
    this.i=i;this.shownAt=performance.now();
    const step=this.steps[i],el=this.el,box=el.querySelector(".ss-box"),paper=el.querySelector(".ss-paper"),face=el.querySelector(".ss-face");
    el.classList.remove("is-full");el.dataset.step=String(i);
    const isLetter=step.letter!==undefined;
    box.hidden=isLetter;paper.hidden=!isLetter;
    if(isLetter){
      const text=STORY.letter[step.letter],p=paper.querySelector(".letter-reveal");
      p.setAttribute("aria-label",text);
      p.innerHTML=[...text].map(ch=>'<span aria-hidden="true">'+htmlText(ch)+'</span>').join("");
      const chars=[...p.children],gap=Math.min(150,1300/chars.length);
      chars.forEach((c,n)=>c.style.animationDelay=Math.round(200+n*gap)+"ms");
      this.full=200+chars.length*gap;
      playCue("prop-spark",.8);
    }else{
      const art=this.faces[step.who];
      box.classList.toggle("is-aside",!step.who||step.who==="aside");
      face.hidden=!art;if(art)face.src=art;else face.removeAttribute("src");
      el.querySelector(".ss-who").textContent=SPEAKERS[step.who]||"";
      el.querySelector(".ss-text").textContent=step.text;
      this.full=0;
      playCue("npc-talk");
    }
    this.onStep?.(step,i);
    this.arm(step.ms);
  },
  advance(){
    if(!this.el||performance.now()-this.shownAt<350)return; /* 剛剛按掉上一句的那一下不算 */
    /* 信紙還沒寫完：先寫完，再按才換 */
    if(this.full&&!this.el.classList.contains("is-full")&&performance.now()-this.shownAt<this.full&&!matchMedia("(prefers-reduced-motion:reduce)").matches){this.el.classList.add("is-full");return}
    this.next();
  },
  next(){if(!this.el)return;if(this.i+1<this.steps.length)this.show(this.i+1);else this.finish()},
  /* 走完或按略過：後面該發生的事（結算）照常發生 */
  finish(){const done=this.done;this.close();done?.()},
  gone(){Cutscene.close()},
  close(){
    clearTimeout(this.timer);
    if(!this.el)return;
    this.scene?.events.off("shutdown",this.gone);
    removeEventListener("keydown",this.key,true);document.removeEventListener("visibilitychange",this.visible);
    this.el.remove();this.el=this.steps=this.done=this.onStep=this.scene=null;
    $("scr-game")?.classList.remove("in-cutscene");
    if(typeof resumeExplore==="function")resumeExplore();
  }
};

/* ===== 信紙、看過的劇情、結尾 ===== */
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
      '<button type="button" class="ui-btn" data-act="notes">師父的字條</button><button type="button" class="ui-btn" data-act="replay">重看劇情</button><button type="button" class="ui-btn primary" data-act="close">收起來</button></div></div>';
    el.addEventListener("click",e=>{
      const act=e.target.closest("button")?.dataset.act;
      if(act==="close"||e.target===el)this.close();
      else if(act==="notes"){this.close();MasterNotes.open()}
      else if(act==="replay"){this.close();this.replay()}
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

  /* ---------- 看過什麼（記在每班的 told，跟「講過就不再講」同一本） ---------- */
  seen(key){return !!S.told?.includes(key)},
  mark(key){S.told||=[];if(!S.told.includes(key)){S.told.push(key);save()}},

  /* ---------- 主線目標：暫停選單、地圖頁最上面一行 ---------- */
  goal(){
    const next=typeof StoryBeats!=="undefined"?StoryBeats.goal():"";if(next)return next; /* 第 1 章打完之後 */
    if(S.boss<=0)return "追進地底，找回提燈的女孩";
    const lit=validLit(S.lit).length;
    if(lit>=ROOMS.length)return "鐘樓的門開了";
    return lit?"跟著燈走，還有 "+(ROOMS.length-lit)+" 盞":"進城門找師父";
  },
  goalInto(id){const el=$(id);if(el)el.textContent="主線："+this.goal()},

  /* ---------- 最終 Boss：開戰前一句與旁白；倒下後照定稿六步 ---------- */
  messengerFace(s){
    const key="boss-kneel-v50";if(!s.textures.exists(key))return "";
    const c=document.createElement("canvas");c.width=c.height=200;
    c.getContext("2d").drawImage(s.textures.get(key).getSourceImage(),1024+125,105,190,190,0,0,200,200);
    return c.toDataURL();
  },
  /* 開戰前先停住招式，講完才打。只講一次；重打不再講。
     這裡只先記「要講」：戰場建好、主角落地後才開口（建場當下就蓋上對話，整個場面會停格在半空） */
  bossIntro(fight){
    if(this.seen("boss:intro"))return;
    fight.talking=true;fight.introDue=true;
  },
  playBossIntro(fight){
    fight.introDue=false;this.mark("boss:intro");
    const s=fight.s;
    Cutscene.play([{who:"lost",text:STORY.bossIntro.line,ms:3800},{who:"aside",text:STORY.bossIntro.aside,ms:3000}],
      {scene:s,faces:{lost:this.messengerFace(s)},done:()=>{
        fight.talking=false;fight.attack={type:"rest",until:s.time.now+BOSS_RULE.opening};
        fight.toastKey="";fight.shown=null;fight.render(); /* 階段提示在對話底下放掉了，講完再亮一次 */
      }});
  },
  /* 結尾六步，一共 36.4 秒（要在 40 秒內） */
  ending(){
    const E=STORY.ending,say=(who,text,ms,fx)=>({who,text,ms,fx});
    return [
      say("master",E.awake[0],3000),say("master",E.awake[1],3200),say("master",E.awake[2],3400),
      {letter:0,ms:3600},
      say("master",E.heard[0],3800),say("master",E.heard[1],3400),
      say("aside",E.calm,4000,"calm"),
      say("girl",E.mine,2800,"girl"),say("master",E.ask,2400,"gone"),
      say("master",E.handover[0],3600,"crack"),say("master",E.handover[1],3200)
    ];
  },
  farewell(scene,done){
    const faces={master:this.messengerFace(scene),girl:typeof Lantern!=="undefined"?Lantern.faceURL(scene):""};
    /* 重打：不重演，只留一句 */
    if(this.seen("boss:end")){Cutscene.play([{who:"master",text:STORY.ending.awake[0],ms:3000}],{scene,done,faces});return}
    this.mark("boss:end"); /* 一開始演就記下來：中途重新整理也能從「重看劇情」翻到 */
    const fx=this.endingFx(scene);
    Cutscene.play(this.ending(),{scene,faces,onStep:fx.step,done:()=>{fx.settle();done?.()}});
  },
  /* 大廳裡看得到的那幾下：風停燈亮、少女、地板裂開。減少動態時不震不閃，只淡入 */
  endingFx(s){
    const made=new Set();let girl=null;
    const still=()=>s.fxReduced;
    const spot=()=>{
      const h=s.hero.x,b=s.boss?.x??BOSS_ARENA.bossX;
      let x=Phaser.Math.Clamp(h+120,90,BOSS_ARENA.width-90);
      if(Math.abs(x-b)<150)x=Phaser.Math.Clamp(h-120,90,BOSS_ARENA.width-90);
      return x;
    };
    const once=(name,run)=>{if(made.has(name))return;made.add(name);run()};
    /* 遠處燈火：幾叢暖黃的小窗一盞一盞亮起來 */
    const lights=()=>once("calm",()=>{
      if(!still())s.fxShake(360,.004);
      [[96,236],[132,250],[168,228],[250,262],[318,240],[352,266],[486,214],[522,230],[566,208],[668,252],[702,236],[742,262],[858,226],[894,246],[936,222],[1024,258],[1066,234],[1096,252]].forEach(([x,y],i)=>{
        const halo=s.add.circle(x,y,13,0xffb35a,.22).setBlendMode(Phaser.BlendModes.ADD).setDepth(1.3).setAlpha(0),
          win=s.add.rectangle(x,y,4,6,0xffe0a0,1).setDepth(1.35).setAlpha(0);
        s.tweens.add({targets:[halo,win],alpha:1,delay:still()?0:120+i*90,duration:700});
      });
    });
    const crack=()=>once("crack",()=>{
      const x0=Phaser.Math.Clamp((s.hero.x+(s.boss?.x??BOSS_ARENA.bossX))/2,260,BOSS_ARENA.width-260),y=GROUND_Y+3;
      const glow=s.add.ellipse(x0,y+12,230,40,0x8a5cff,.35).setBlendMode(Phaser.BlendModes.ADD).setDepth(3.1).setAlpha(0),g=s.add.graphics().setDepth(3.2).setAlpha(0);
      const line=(pts,w)=>{g.lineStyle(w+4,0x05030a,1);g.strokePoints(pts.map(([x,dy])=>({x:x0+x,y:y+dy})),false);g.lineStyle(Math.max(1,w-2),0x9a78ff,.9);g.strokePoints(pts.map(([x,dy])=>({x:x0+x,y:y+dy})),false)};
      line([[-118,0],[-82,9],[-56,3],[-22,17],[0,10],[26,24],[52,8],[88,14],[124,2]],6);
      line([[-22,17],[-34,34],[-28,52]],4);line([[26,24],[46,42],[40,60]],4);line([[-56,3],[-70,22]],3);
      s.tweens.add({targets:[g,glow],alpha:1,duration:still()?200:450});
      if(!still()){s.fxShake(520,.007);for(let i=-2;i<=2;i++)s.fxDust(x0+i*48,y+4,1.1,.6);
        s.fxBurst(x0,y+6,{n:18,dir:-Math.PI/2,spread:1.7,speed:[60,230],grav:700,colors:[0x6c7398,0x3b4060,0xb9a0ff],blend:"NORMAL",ttl:[420,820],scale:1.4})}
      playSfx("hit",{light:false});
    });
    const show=()=>once("girl",()=>{
      if(typeof Lantern==="undefined")return;
      const x=spot();girl=Lantern.actor(s,x,GROUND_Y);girl.face(s.hero.x-x);girl.appear(still()?200:450);
      if(!still())girl.flicker();
    });
    return {
      step:st=>{
        if(st.fx==="calm")lights();
        else if(st.fx==="girl")show();
        else if(st.fx==="gone"){girl?.vanish(still());girl=null}
        else if(st.fx==="crack"){girl?.destroy();girl=null;crack()}
      },
      /* 整段按略過：該留下的東西（燈火、裂縫）直接擺好，少女收掉 */
      settle:()=>{girl?.destroy();girl=null;lights();crack()}
    };
  },

  /* ---------- 重看劇情：開場重播，看過的對話照原樣列出來 ---------- */
  scenes(){
    const out=[],say=(who,lines)=>[].concat(lines).map(text=>[who,text]),add=(title,rows)=>out.push({title,rows});
    const beats=area=>typeof StoryBeats!=="undefined"?StoryBeats.replay(area):[]; /* v97 劇情推進點：看過的才列 */
    if(this.seen("boat:hello"))add("雲渡口・靠岸",say("boatman",STORY.boatman.hello));
    if(this.seen("boat:send"))add("雲渡口・送行",say("boatman",STORY.boatman.send));
    for(const id of Object.keys(ZONE_LABELS)){
      if(this.seen("girl:"+id))add(ZONE_LABELS[id]+"・提燈少女",say("girl",STORY.lantern[id]));
      for(const sc of beats(id))out.push(sc);
      if(this.seen("guard:"+id))add(ZONE_LABELS[id]+"・守衛倒下",[[GUARD_NAMES[id],STORY.guards[id]]]);
    }
    out.push(...beats("trunk"));
    if(this.seen("girl:boss"))add("鐘樓門前",say("girl",STORY.lantern.boss));
    if(this.seen("boss:intro"))add("鐘樓",[["lost",STORY.bossIntro.line],["aside",STORY.bossIntro.aside]]);
    if(this.seen("boss:end"))add("序章結尾",this.ending().map(st=>st.letter!==undefined?["信紙",STORY.letter[st.letter]]:[st.who,st.text]));
    out.push(...beats("ch1"));
    return out;
  },
  replay(){
    this.closeReplay();
    const scenes=this.scenes(),el=document.createElement("div");el.id="storyReplay";el.className="story-layer";
    el.innerHTML='<div class="story-box ui-frame" role="dialog" aria-modal="true" aria-label="重看劇情"><h2 class="ui-title">重看劇情</h2><div class="replay-list" tabindex="0">'+
      (scenes.length?scenes.map(sc=>'<section><h3>'+htmlText(sc.title)+'</h3>'+sc.rows.map(([who,text])=>{const name=SPEAKERS[who]??who;
        return name?'<p><b>'+htmlText(name)+'</b><span>'+htmlText(text)+'</span></p>':'<p class="is-aside"><span>'+htmlText(text)+'</span></p>'}).join("")+'</section>').join("")
        :'<p class="replay-empty">還沒有看過的對話。進城走走，聽到的都會記在這裡。</p>')+
      '</div><div class="story-foot"><button type="button" class="ui-btn" data-act="intro">重看開場</button><button type="button" class="ui-btn primary" data-act="back">回信紙</button></div></div>';
    el.addEventListener("click",e=>{
      const act=e.target.closest("button")?.dataset.act;
      if(act==="back"||e.target===el){this.closeReplay();this.open()}
      else if(act==="intro"){this.closeReplay();Intro.play()}
    });
    this.lastFocus=document.activeElement;document.body.appendChild(el);
    addEventListener("keydown",this.replayKey,true);
    el.querySelector('[data-act="back"]').focus({preventScroll:true});
  },
  replayKey(e){
    if(e.code!=="Escape"){if(!/^(Tab|Enter|Space|Arrow|Page|Home|End)/.test(e.code))e.stopImmediatePropagation();return}
    e.preventDefault();e.stopImmediatePropagation();Story.closeReplay();Story.open();
  },
  closeReplay(){
    const el=$("storyReplay");if(!el)return;
    removeEventListener("keydown",this.replayKey,true);el.remove();
  }
};
