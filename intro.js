"use strict";
/* 開場五張圖卡（句子在 story.js），接著在雲渡口上第一堂課（移動、跳、打、職技），一次只教一件。
   新圖放 assets/hd94/story/（登記在 story.js 的 STORY_ART）；還沒放的那一張用現有的圖。每次開新冒險都播，隨時可以跳過；「信紙 → 重看劇情」可再看。 */
const INTRO_SHOTS=STORY.cards;
const INTRO_STEP=700,INTRO_SHOW=5600,INTRO_HOLD=5000; /* 每一截晚 0.7 秒浮出；一張 5.6 秒自己換；按一下出全文後再停 5 秒 */
/* 這三張立繪邊上帶到別人的一角，圖卡用清乾淨的另一份（assets/story/） */
const INTRO_CLEAN=["mechanic-f","mechanic-m","appraiser-m"];
const introArt=()=>{const hero=S.job+"-"+(S.gender==="男版"?"m":"f");
  /* 新圖還沒到（或抓不到）就用 back；town：替代圖另外點起家鄉的燈 */
  const fresh=(name,back,town)=>storyArt(name)?{bg:storyArt(name),back,town}:{bg:back,town,standIn:true};
  return [{bg:"assets/hd82/intro-1.webp"},
    fresh("city-falling","assets/hd82/intro-1.webp",true),
    fresh("master-leaves","assets/hd82/intro-3.webp"),
    fresh("blank-letter","assets/hd82/intro-2.webp"),
    {bg:"assets/hd84/bg-ferry.webp",letter:true,extra:[["assets/hd85/npc-boatman.webp","intro-boatman"],
      [INTRO_CLEAN.includes(hero)?"assets/story/hero-"+hero+".webp":"assets/hd14/portrait-"+hero+".webp","intro-hero"]]}]};
/* 照標點分截（引號跟著前一截走），接起來和原句一字不差 */
const introRows=text=>text.match(/[^，。！？」]+[，。！？]?」?/g)||[text];
const Intro={
  el:null,arts:null,shot:0,shownAt:0,timer:0,
  /* 新的冒險才播；讀檔、換職業不會播。教室的平板會換人用，所以每次開新冒險都播，按一下「跳過」就走 */
  due(){return !S.started&&!S.tutorialDone},
  play(){
    if(this.el)return;
    const el=this.el=document.createElement("div");
    el.id="introLayer";el.setAttribute("role","dialog");el.setAttribute("aria-label","開場");
    el.innerHTML='<div class="intro-art"></div><p class="intro-line" aria-live="polite"></p><span class="intro-next" aria-hidden="true">點一下繼續</span><button type="button" class="intro-skip">跳過</button>';
    el.addEventListener("pointerup",e=>{e.stopPropagation();if(e.target.closest(".intro-skip"))this.skip();else this.tap()});
    el.querySelector(".intro-skip").addEventListener("click",()=>this.skip()); /* 鍵盤、輔助工具按下 */
    for(const t of ["pointerdown","touchstart","mousedown","click"])el.addEventListener(t,e=>e.stopPropagation());
    document.body.appendChild(el);
    /* 圖只在播開場時載入，播完連同元素一起丟掉；缺新圖退回現有的圖，連退路都沒有就拿掉那一張、留漸層底照常走完 */
    const arts=this.arts=introArt().map(shot=>{
      const stage=document.createElement("div");stage.className="intro-stage";
      const standIn=()=>{stage.classList.add("is-fallback");
        if(shot.town){const town=document.createElement("i");town.className="intro-town";stage.appendChild(town)}};
      const add=(src,cls,back)=>{const img=new Image();img.alt="";if(cls)img.className=cls;
        img.onerror=()=>{if(!back){img.remove();return}standIn();img.onerror=()=>img.remove();img.src=back;back=""};
        img.src=src;stage.appendChild(img)};
      add(shot.bg,"intro-bg",shot.back);if(shot.standIn)standIn();for(const [src,cls] of shot.extra||[])add(src,cls);
      if(shot.letter){const letter=document.createElement("i");letter.className="intro-letter";stage.appendChild(letter)}
      return stage});
    addEventListener("keydown",this.key,true);
    this.show(0);
  },
  key(e){
    if(!Intro.el)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.repeat)return;
    if(e.code==="Escape"||e.target?.classList?.contains("intro-skip"))Intro.skip();else Intro.tap();
  },
  show(i){
    clearTimeout(this.timer);this.shot=i;this.shownAt=performance.now();this.full=false;
    const art=this.el.querySelector(".intro-art");
    art.className="intro-art intro-s"+(i+1);art.textContent="";
    const stage=this.arts[i];art.appendChild(stage);
    if(!stage.querySelector(".intro-light")){const light=document.createElement("i");light.className="intro-light";stage.appendChild(light)}
    const line=this.el.querySelector(".intro-line"),rows=introRows(INTRO_SHOTS[i]);
    line.textContent="";line.classList.remove("is-full");
    rows.forEach((text,n)=>{const row=document.createElement("span");row.textContent=text;row.style.animationDelay=(350+n*INTRO_STEP)+"ms";line.appendChild(row)});
    this.rowsDone=350+(rows.length-1)*INTRO_STEP+500;
    this.timer=setTimeout(()=>this.next(),INTRO_SHOW);
    playCue("prop-bell",[.9,.62,.8,.74,1.1][i]);
  },
  /* 點一下：先讓這張的字全部出現；再點換下一張 */
  tap(){
    if(!this.full&&performance.now()-this.shownAt<this.rowsDone){
      this.full=true;this.el.querySelector(".intro-line").classList.add("is-full");
      clearTimeout(this.timer);this.timer=setTimeout(()=>this.next(),INTRO_HOLD);
    }else this.next();
  },
  next(){if(this.shot+1<INTRO_SHOTS.length)this.show(this.shot+1);else this.skip()},
  skip(){
    if(!this.el)return;
    clearTimeout(this.timer);removeEventListener("keydown",this.key,true);
    this.el.remove();this.el=this.arts=null;
    resumeExplore();
  }
};

/* ---------- 第一堂課 ---------- */
const skillName=job=>CLASS_SKILLS[job].name;
const LESSONS=[
  {btn:"joystick",icon:"⇆",text:()=>isDesktop()?"按 "+KeyInput.first("left")+" "+KeyInput.first("right")+"\n走兩步":"推左下搖桿\n走兩步"},
  {btn:"skill-jump",icon:"▲",text:()=>(isDesktop()?"按 "+KeyInput.first("jump"):"按「跳躍」")+"\n跳起來"},
  {btn:"skill-atk",icon:"⚔︎",text:()=>(isDesktop()?"按 "+KeyInput.first("attack"):"按「攻擊」")+"\n揮一下"},
  {btn:"skill-dash",icon:"✦",text:job=>(CLASS_SKILLS[job].hold?"按住":"按")+(isDesktop()?" "+KeyInput.first("skill")+"\n":"\n")+"「"+skillName(job)+"」"}];
/* v94 練習石碑的圖用自己的鍵：換房時各區的圖會放掉，這一張不屬於任何區，邊走邊練到哪一間都在 */
const LESSON_STONE="lesson-stone",LESSON_STONE_URL="assets/hd82/sign-stone.webp",LESSON_SLAB="lesson-slab";
function lessonStoneKey(scene){
  const key=[LESSON_STONE,"sign-stone","p-sign-stone"].find(k=>scene.textures.exists(k));
  if(key)return key;
  if(!scene.textures.exists(LESSON_SLAB)){
    const g=scene.make.graphics({add:false});
    g.fillStyle(0x151a2c,1).fillRoundedRect(14,8,198,272,{tl:92,tr:92,bl:6,br:6});
    g.lineStyle(7,0x596483,1).strokeRoundedRect(14,8,198,272,{tl:92,tr:92,bl:6,br:6});
    g.lineStyle(2,0xb9c2dc,.6).strokeRoundedRect(24,18,178,256,{tl:82,tr:82,bl:4,br:4});
    g.fillStyle(0x3a425e,1).fillRoundedRect(2,262,222,18,4);
    g.generateTexture(LESSON_SLAB,226,280);g.destroy();
  }
  return LESSON_SLAB;
}
const LESSON_SCENE={
  /* 石碑、頭上符號、該按的鍵：換一課就換一次 */
  lessonStep(){
    const job=this.cfg.jobKey,i=Math.min(this.tutStep,LESSONS.length-1),L=LESSONS[i];
    const text="練習 "+(i+1)+"/"+LESSONS.length+"："+L.text(job).replace("\n","，");
    showTip($("tutorialMsg"),text); /* 給輔助工具讀；畫面上看石碑 */
    let b=this.board;
    if(!b){
      const x=this.mode==="quest"?PIER_BOARD_X[0]:900; /* 建石碑時房間物件還沒生出來，看模式就好 */ /* 雲渡口：下船處與船夫之間；長廊：兩扇門之間的空牆 */
      const art=lessonStoneKey(this),dark=art===LESSON_SLAB; /* 圖不在就畫深色石板，絕不用白方塊 */
      const stone=this.add.image(0,0,art).setOrigin(.5,1);
      stone.setDisplaySize(226,280);
      const ink={fontFamily:FLOAT_FONT,fontStyle:"bold",color:dark?"#f3e6c8":"#3b2410",align:"center",padding:{top:2,bottom:2}};
      const head=this.add.text(5,-175,"",{...ink,fontSize:"16px",color:dark?"#e0c27e":"#7a5426"}).setOrigin(.5);
      const body=this.add.text(5,-132,"",{...ink,fontSize:"20px",lineSpacing:9}).setOrigin(.5);
      const root=this.add.container(x,GROUND_Y+8,[stone,head,body]).setDepth(6.4);
      const bubble=this.add.graphics().fillStyle(0x140c1e,.92).fillCircle(0,0,19).lineStyle(3,0xf3d27a,1).strokeCircle(0,0,19).fillStyle(0xf3d27a,1).fillTriangle(-7,17,7,17,0,27);
      const glyph=this.add.text(0,0,"",{fontSize:"23px",fontStyle:"bold",color:"#ffe694",padding:{top:2,bottom:2}}).setOrigin(.5);
      b=this.board={root,head,body,icon:this.add.container(this.hero.x,GROUND_Y-182,[bubble,glyph]).setDepth(12),glyph};
      if(dark)this.loadSceneImage?.(LESSON_STONE,LESSON_STONE_URL,()=>this.board===b).then(ok=>{
        if(!ok||this.board!==b)return;
        stone.setTexture(LESSON_STONE).setDisplaySize(226,280);
        head.setColor("#7a5426");body.setColor("#3b2410");
      });
    }
    b.head.setText("第 "+(i+1)+" 課　共 "+LESSONS.length+" 課");b.body.setText(L.text(job));b.glyph.setText(L.icon);
    if(b.btn!==L.btn){this.unflashLesson();b.btn=L.btn;flashKey(L.btn,600000)}
  },
  unflashLesson(){
    for(const el of document.querySelectorAll("."+(this.board?.btn||"hint-none"))){clearTimeout(el.flashTimer);el.classList.remove("hint-flash")}
  },
  /* 每幀：符號跟著主角；主角走遠了，石碑挪到畫面裡 */
  /* v94 四步沒做完就快走出碼頭：石碑挪到右緣提醒一次，只提醒、不擋路 */
  nudgeLesson(){
    const b=this.board;
    if(this.lessonNudged||this.quest?.key!=="cloud-pier"||!this.practicing||this.hero.x<PIER_NUDGE_X)return;
    this.lessonNudged=true;
    const left=LESSONS.length-this.tutStep;
    b.nudge=this.time.now+4200;b.root.x=PIER_NUDGE_STONE_X;
    b.head.setText("練習還沒做完");b.body.setText("還剩 "+left+" 步\n邊走邊練也行");
    showTip($("tutorialMsg"),"練習還剩 "+left+" 步。想邊走邊練也可以。",true);
  },
  stepLesson(){
    const b=this.board;if(!b)return;
    const h=this.hero,cam=this.cameras.main;
    this.nudgeLesson();
    if(b.nudge&&this.time.now>=b.nudge){b.nudge=0;this.lessonStep()}
    b.icon.setPosition(h.x,h.body.bottom-182+(this.fxReduced?0:Math.sin(this.time.now/220)*4)).setVisible(!this.heroMark?.kind);
    const vx=b.root.x-cam.scrollX;
    if(vx<90||vx>1080){
      /* 渡口只有兩塊放得下的空地（不能蓋住船夫和陪練），長廊跟著鏡頭走 */
      b.root.x=this.mode==="quest"?PIER_BOARD_X[cam.scrollX>260?1:0]:Phaser.Math.Clamp(cam.scrollX+(vx<90?360:780),130,this.worldW-130);if(!this.fxReduced){b.root.setAlpha(0);this.tweens.add({targets:b.root,alpha:1,duration:300})}}
  },
  /* now＝馬上收掉（換房時石碑的貼圖會跟著放掉，淡出到一半不能留在畫面上） */
  clearLesson(now){
    if(this.board){
      this.unflashLesson();this.board.icon.destroy();
      const root=this.boardFade=this.board.root;this.board=null;
      this.tweens.add({targets:root,alpha:0,duration:700,delay:200,onComplete:()=>{root.destroy();if(this.boardFade===root)this.boardFade=null}});
    }
    if(now&&this.boardFade){this.tweens.killTweensOf(this.boardFade);this.boardFade.destroy();this.boardFade=null}
  }
};
if(BattleScene)Object.assign(BattleScene.prototype,LESSON_SCENE);
