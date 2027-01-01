/* 《雲城協奏曲》v50 正式 Boss 戰。
   場地由 game.js 的 BattleScene（mode "boss"）建立；這裡管理戰鬥流程、戰場卡片答題與 DOM 橫幅。
   每階段：破盾 → 安全答題 → 情境追問 → 完成階段（與黑板共用 completeBossStage）→ 重創演出。
   一、六步排序；二、故障診斷（答案＋原因一起送出）；三、組 HTML 再修 HTML。從第一個未完成的階段開打。 */
/* stopLeft／stopRight 是衝撞停點與信使活動範圍（內縮到 667×375、740×360 的觸控鍵之外，含霧鍵）；bandPad 讓紅光帶蓋到身體外緣。 */
const BOSS_ARENA={width:1170,heroX:230,bossX:880,bossY:340,stopLeft:250,stopRight:880,bandPad:64,answerX:960,
  platforms:[{x1:40,x2:232,top:348},{x1:938,x2:1130,top:348}]};
/* shield 依階段加厚（第一～三階段） */
const BOSS_RULE={shield:[60,80,100],hitCap:6,stunHitCap:10,heavyCap:5,shieldIcd:380,opening:800,minRun:160,
  letterWind:650,letterLock:250,letterSpeed:430,letterDamage:10,letterMana:6,
  /* 擲咒卷隔一發改成貼地滑行的赤焰：腳踩地面打不掉，跳起來（或站上浮台）就躲得掉，空中揮擊也能打破。 */
  lowWind:750,lowSpeed:315,lowHeight:18,lowCore:12,slamReach:170,
  chargeWind:750,chargeSpeed:950,chargeDamage:18,chargeHigh:72,stun:700,rest:900,
  /* 折返突進（第三階段）：第一次到牆不撞暈，轉身短預告再衝回來；撞暈得比平常久當獎勵 */
  turnWind:560,reboundStun:1100,
  /* 咒卷雨（第二階段起）：八個落點等距排開，一波用隔開的四個，下一波砸在剛才的空隙。
     柱寬 54、空隙 140，站得下人；整排剛好避開手機的搖桿與按鍵，改數字要跑觸控那幾條測試。 */
  rainWind:900,rainFall:220,rainBreath:1000,rainDamage:12,rainX:245,rainStep:97,rainHalf:27,rainTop:64,
  pickGap:350,readLock:1500,briefLock:600,armMs:700,aim:78,tolerance:54,
  stepX:[276,390,504,618,732,846],optionX:[353,581,809],resetX:467,submitX:695,
  cardY:GROUND_Y-80,cardH:64};
const BOSS_STAGE={num:["一","二","三"],why:["實戰封印第一階段：六步旅程與情境追問完成",
  "實戰封印第二階段：故障診斷與情境題完成","實戰封印第三階段：HTML 公告板修復完成"]};
/* 前兩階段的出招順序（第三階段四招洗牌抽）；破盾前一定要看過的招式 */
const BOSS_CYCLE=[["letter","charge"],["letter","rain","charge"]];
const BOSS_NEED=[["letter","charge"],["rain"],["rebound"]];
const bossCounts=()=>({low:0,letter:0,charge:0,rain:0,rebound:0,stun:0});
/* 信使四種姿勢的切換點。新美術到位後登記同名動畫鍵即可；缺圖時退回現有動畫。 */
/* 信使新姿勢圖（assets/hd50）：4 格一列、單格 512、腳底 y=488、中心 x=256、站高約 442、面向左。
   只在 Boss 戰場載入；四張缺任何一張就整組退回舊圖。 */
const BOSS_ART={names:["idle","throw","charge","kneel"],cell:512,feet:488,stature:442,height:248};
const BOSS_POSES={idle:["boss-idle-v50","boss-idle"],throw:["boss-throw-v50","boss-attack"],
  charge:["boss-charge-v50","boss-attack"],kneel:["boss-kneel-v50","boss-hurt"]};
/* v82 新美術：assets/hd82/（已壓縮為 WebP，缺圖自動退回程式占位）。 */
const BOSS_HD82_ART={ready:true,shield:"assets/hd82/shield-rune.webp",altar:"assets/hd82/seal-altar.webp",gem:"assets/hd82/seal-gem.webp",ledge:"assets/hd82/ledge-stone.webp"};

/* 站定左右掃場（含中途折返）能依序打到的位置順序；排序題的正解不可落在這些順序上。 */
function bossSweepOrders(n){
  const out=[];
  for(let k=0;k<n;k++)for(const d of [1,-1]){
    const seq=[];
    for(let i=k;i>=0&&i<n;i+=d)seq.push(i);
    for(let i=k-d;i>=0&&i<n;i-=d)seq.push(i);
    out.push(seq.join());
  }
  return out;
}
/* 從任一格起、固定方向繞一圈（含反向）的位置順序；「每輪換下一個起點繞場」走的就是這些。 */
function bossCycleOrders(n){
  const out=[];
  for(let k=0;k<n;k++)for(const d of [1,-1])out.push(Array.from({length:n},(_,i)=>((k+d*i)%n+n)%n).join());
  return out;
}
function bossShuffle(list){
  const a=list.slice();
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a;
}
/* 全排列（六步最多 720 種）。 */
function bossPermutations(n){
  if(n<=1)return [[...Array(n).keys()]];
  return bossPermutations(n-1).flatMap(p=>Array.from({length:n},(_,i)=>[...p.slice(0,i),n-1,...p.slice(i)]));
}
/* 這一輪是不是「看位置按」：單向或折返掃場，或重複前兩輪的同一套位置順序。picks 是這一輪依序按的 x。 */
function bossPositionHabit(picks,history){
  const slots=[...picks].sort((a,b)=>a-b);
  return bossSweepOrders(slots.length).includes(picks.map(x=>slots.indexOf(x)).join())||
    history.slice(-2).some(h=>h.filter(x=>picks.includes(x)).join()===picks.join());
}
/* 回傳值第 i 項＝（依正解順序）第 i 張待排卡放在由左數來第幾個可用位置；前 need 張是正解，其餘是陷阱。
   avoid 依重要性排列：下一步正解不放在這些位置；接著排除「掃場或繞圈能一路打對」與和上次相同的排法。
   每個條件只在還有排法可選時套用。剩三張以下不排除掃場：全部排除後只剩一兩種排法，正解位置反而固定。 */
function bossStepLayout(n,{avoid=[],previous,need=n}={}){
  let pool=bossPermutations(n);
  const narrow=keep=>{const next=pool.filter(keep);if(next.length)pool=next};
  for(const i of avoid)narrow(p=>p[0]!==i);
  if(n>3){
    const head=order=>order.slice(0,need).join();
    const swept=new Set([...bossSweepOrders(n),...bossCycleOrders(n)].map(o=>head(o.split(","))));
    narrow(p=>!swept.has(head(p)));
  }
  narrow(p=>p.join()!==previous);
  return pool[Math.floor(Math.random()*pool.length)];
}
function bossCardLabel(text){
  if(text.startsWith("<"))return text.replace(/^(<[^>]+>)(?=.)/,"$1\n"); /* HTML 磚：標籤一行、文字一行 */
  if([...text].length<=4)return text;
  if(text.includes(" "))return text.replace(" ","\n");
  return [...text].slice(0,3).join("")+"\n"+[...text].slice(3).join("");
}

class BossFight{
  /* 新舊快取混用時，三階段的題庫齊全才開戰。 */
  static ready(b){
    const has=a=>Array.isArray(a)&&a.length>0;
    const options=a=>has(a)&&a.some(o=>o?.ok)&&a.every(o=>o?.text);
    const followups=(a,valid=()=>true)=>has(a)&&a.every(q=>valid(q)&&options(q?.options));
    const sequence=q=>typeof q?.firstWrong==="function"&&typeof q.reason==="function"&&!!q.hints;
    const d=b?.diagnosis,h=b?.html;
    return !!(b?.premise&&has(b.lessons)&&sequence(b.order)&&has(b.order.steps)&&b.followupHints&&followups(b.followups)
      &&has(d?.questions)&&d.questions.every(q=>q?.hints&&has(q.variants)&&q.variants.every(v=>options(v?.answers)&&options(v.reasons)))
      &&followups(d.followups,q=>d.questions.some(item=>item.key===q?.concept))
      &&h?.goal&&sequence(h)&&has(h.bricks)&&has(h.answer)&&h.answer.every(x=>h.bricks.includes(x))&&h.fixHints&&followups(h.followups));
  }
  constructor(scene){
    this.s=scene;
    this.bank=window.LessonEngine.BOSS_BANK;
    this.phase="break";this.userPaused=false;
    this.attack=null;this.cards=[];this.pending=null;this.lastPickAt=-Infinity;this.lastShieldHit=-Infinity;
    this.lockUntil=0;this.after=null;this.shown=null;this.toastKey="";
    this.warnCounts=bossCounts();this.hitStreak=bossCounts();this.rain=[];
    this.resetStage(this.nextStage());
    this.fx=scene.add.graphics().setDepth(8.5);
    this.shieldFx=scene.add.graphics().setDepth(9.5);
    this.shieldSprite=scene.textures.exists("boss-shield-rune")?scene.add.image(BOSS_ARENA.bossX,BOSS_ARENA.bossY,"boss-shield-rune").setDepth(9.6).setBlendMode(Phaser.BlendModes.SCREEN).setAlpha(.85).setVisible(false):null;
    this.warn=scene.add.text(0,0,"",{fontFamily:FLOAT_FONT,fontSize:"26px",fontStyle:"bold",color:"#fff2c4",
      stroke:"#7a0f1c",strokeThickness:5,padding:{top:3,bottom:2}}).setOrigin(.5).setDepth(13).setVisible(false);
    this.boss=scene.boss;
    this.boss.setPosition(BOSS_ARENA.bossX,BOSS_ARENA.bossY);
    this.baseScale={x:this.boss.scaleX,y:this.boss.scaleY};
    this.art=BOSS_ART.names.every(n=>scene.anims.exists("boss-"+n+"-v50"));
    this.home={x:BOSS_ARENA.bossX};
    scene.bossShadow.x=this.boss.x;
    this.buildArena();
    scene.events.once("shutdown",()=>BossUi.hide());
    if(this.stage<0)this.enterBoard();
    else{this.pose("idle");this.attack={type:"rest",until:scene.time.now+BOSS_RULE.opening}}
    this.render();
    if(this.stage>=0&&typeof Story!=="undefined")Story.bossIntro(this); /* v94 開戰前一句與旁白 */
  }
  /* 第一個未完成的階段（黑板或教師結算做過的跳過）；全部完成回 -1。 */
  nextStage(){
    if(S.boss<=0)return -1;
    const i=[0,1,2].find(i=>!S.bossStages.includes(i));
    return i===undefined?-1:i;
  }
  resetStage(stage){
    this.stage=stage;this.phase="break";
    this.shield=this.shieldMax=BOSS_RULE.shield[Math.max(0,stage)];this.seen=new Set(); /* 破盾前要看過的招式見 BOSS_NEED */
    this.nextAttack="letter";this.sent=[];this.bag=[];this.letterCount=0;
    this.picked=[];this.kept=0;this.history=[];this.submitted=null;this.question=null;this.diag=null;this.lastDiag=null;
    this.streak=0;this.hintLevel=0;this.feedback=null;this.praise="";
  }
  /* 上一階段重創後接著打：信使站起來重新張開護盾。 */
  startStage(stage){
    const b=this.boss;
    this.toastKey="";
    this.resetStage(stage);
    this.removeCards();
    b.clearTint();b.setDepth(9).setAngle(0).setScale(this.baseScale.x,this.baseScale.y);
    b.body.enable=true;b.anims.timeScale=1;this.pose("idle");
    this.home.x=BOSS_ARENA.bossX;
    this.attack={type:"rest",until:this.s.time.now+BOSS_RULE.opening};
  }
  /* 跪地停在末格，重複呼叫不從頭演（restart 才重演）。投信、衝鋒由出招進度逐格指定。 */
  pose(name,restart){
    const key=BOSS_POSES[name].find(k=>this.s.anims.exists(k)),b=this.boss;
    if(!key)return;
    if(restart||!(key==="boss-kneel-v50"&&b.anims.currentAnim?.key===key))b.play(key,!restart);
    if(name==="throw"||name==="charge")this.frame(name,0);
    this.ground();
  }
  frame(name,i){
    if(!this.art)return;
    this.boss.anims.stop();this.boss.setTexture("boss-"+name+"-v50",i);this.ground();
  }
  /* 物理錨點與畫面分開：碰撞框只跟著 boss.x／y（位置、大小和舊圖相同），
     新圖靠原點把腳底固定在地面，浮動、衝刺、答題移位都不浮不沉。 */
  ground(){
    if(!this.art)return;
    const b=this.boss,k=BOSS_ART.height/BOSS_ART.stature;
    b.setScale(k).setOrigin(.5,(BOSS_ART.feet-(GROUND_Y-b.y)/k)/BOSS_ART.cell);
    b.body.setSize(76/k,150/k,false);
    b.body.setOffset(b.displayOriginX-38/k,b.displayOriginY-26/k);
  }
  /* 舊圖靠傾斜、壓扁裝動作；新圖有真姿勢，保持直立。 */
  tilt(deg){this.boss.setAngle(this.art?0:deg)}
  get answering(){return this.phase==="brief"||this.phase==="answer"||this.phase==="followup"||this.phase==="wrong"}
  /* 破盾演出到答題結束、答對後的重創與封印演出：職技、魔法、變身一律不收 */
  get locked(){return this.phase==="shatter"||this.phase==="heavy"||this.answering}
  letters(){return this.s.letters.getChildren().filter(l=>l.active)}

  /* ---------- 場地 ---------- */
  buildArena(){
    const s=this.s,x=585;
    s.bgFar.setTint(0x7c6cb8);s.bgMid?.setTint(0x9685d8);s.bgFore?.setVisible(false);
    const useAltar=s.textures.exists("boss-seal-altar"),useGem=s.textures.exists("boss-seal-gem");
    let gemY=318,gemGap=52,gemSize=28;
    if(useAltar){
      /* 縮為約 68% 大小、壓暗偏紫藍並置於主角/Boss 後方，當成背景石碑祭壇；嵌入符石時才逐漸提亮 */
      this.altarImg=s.add.image(x,GROUND_Y-2,"boss-seal-altar").setOrigin(.5,1).setDepth(2.2).setTint(0x6c6890).setAlpha(.78);
      const scale=Math.min(1,300/this.altarImg.width,160/this.altarImg.height);
      this.altarImg.setScale(scale);
      const aw=this.altarImg.displayWidth,ah=this.altarImg.displayHeight,top=this.altarImg.y-ah;
      gemY=top+ah*0.505;gemGap=aw*0.205;gemSize=Math.round(ah*0.30);
    }else{
      const st=s.add.graphics().setDepth(2.1);
      st.fillStyle(0x161726,.82);st.fillRoundedRect(x-108,GROUND_Y-16,216,16,3);
      st.lineStyle(1.5,0x6e5b38,.6);st.strokeRoundedRect(x-108,GROUND_Y-16,216,16,3);
      const pts=[{x:x-84,y:GROUND_Y-16},{x:x-84,y:296},{x:x-54,y:258},{x:x,y:236},{x:x+54,y:258},{x:x+84,y:296},{x:x+84,y:GROUND_Y-16}];
      st.fillStyle(0x181b2e,.78);st.fillPoints(pts,true);
      st.lineStyle(2.5,0x6e5b38,.65);st.strokePoints(pts,true);
      st.lineStyle(1.5,0x5e506e,.45);st.lineBetween(x-52,gemY,x+52,gemY);
    }
    this.boardTitle=s.add.text(x,useAltar?302:278,"雲城封印",{fontFamily:"'Noto Serif TC','PMingLiU',serif",fontSize:"17px",fontStyle:"bold",color:"#9d97ba",
      stroke:"#0c0918",strokeThickness:3,padding:{top:2,bottom:2}}).setOrigin(.5).setDepth(2.6);
    this.lamps=["一","二","三"].map((n,i)=>{
      const lx=x+(i-1)*gemGap,ly=gemY;
      const g=s.add.graphics().setDepth(2.35);
      const gem=useGem?s.add.image(lx,ly,"boss-seal-gem").setDepth(2.45).setDisplaySize(gemSize,gemSize):null;
      const t=s.add.text(lx,ly+(useAltar?gemSize*.78:28),n,{fontFamily:"'Noto Serif TC','PMingLiU',serif",fontSize:"14px",fontStyle:"bold",color:"#8882a6",
        stroke:"#0b0916",strokeThickness:3,padding:{top:1,bottom:1}}).setOrigin(.5).setDepth(2.6);
      return {g,gem,t,x:lx,y:ly};
    });
    this.lightBoard();
  }
  lightBoard(){
    const doneCount=S.boss<=0?3:[0,1,2].filter(i=>S.bossStages.includes(i)).length;
    this.lamps.forEach((l,i)=>this.lampOn(i,S.bossStages.includes(i)||S.boss<=0));
    if(this.altarImg){
      const tints=[0x6c6890,0x8580aa,0xa49dc4,0xd8d2ec];
      const alphas=[0.76,0.82,0.88,0.96];
      this.altarImg.setTint(tints[doneCount]).setAlpha(alphas[doneCount]);
    }
    this.boardTitle.setText(this.nextStage()<0?"雲城重光":"雲城封印")
      .setColor(doneCount>=3?"#ffe69a":doneCount>0?"#c9c0dc":"#9d97ba");
  }
  lampOn(i,on){
    const l=this.lamps[i];
    l.g.clear();
    if(l.gem){
      if(on){
        l.gem.setAlpha(1).clearTint();
        l.g.fillStyle(0x7cb8ff,.32);l.g.fillCircle(l.x,l.y,26);
        l.g.fillStyle(0xffe08a,.38);l.g.fillCircle(l.x,l.y,19);
      }else{
        l.gem.setAlpha(.22).setTint(0x3a3856);
      }
    }else{
      const r=12,{x,y}=l;
      if(on){l.g.fillStyle(0xffdf6b,.28);l.g.fillCircle(x,y,24);l.g.fillStyle(0x7ab8ff,.22);l.g.fillCircle(x,y,30)}
      l.g.fillStyle(0x111322,1);l.g.fillPoints([{x,y:y-r-4},{x:x+r+4,y},{x,y:y+r+4},{x:x-r-4,y}],true);
      l.g.lineStyle(2,on?0xf3d27a:0x58526e,.85);l.g.strokePoints([{x,y:y-r-4},{x:x+r+4,y},{x,y:y+r+4},{x:x-r-4,y}],true);
      l.g.fillStyle(on?0xf6b93b:0x252840,1);l.g.fillPoints([{x,y:y-r},{x:x+r,y},{x,y:y+r},{x:x-r,y}],true);
      if(on){l.g.fillStyle(0xfff4c2,.85);l.g.fillPoints([{x,y:y-r+2},{x:x+r*.55,y:y-2},{x,y:y+2},{x:x-r*.45,y:y-2}],true)}
    }
    l.t.setColor(on?"#ffe8a3":"#7e7898");
  }
  /* 符文光罩繪製（有 assets/hd82/shield-rune.png 用貼圖，否則用多層符文圈占位）。 */
  drawShield(time){
    const g=this.shieldFx,b=this.boss,k=Math.max(0,this.shield/this.shieldMax);
    if(this.shieldSprite){
      g.clear();
      const pulse=1+Math.sin(time/240)*.025;
      this.shieldSprite.setVisible(true).setPosition(b.x,b.y-4).setDisplaySize(276*pulse,296*pulse).setAlpha(this.casting?1:.42+.52*k).setRotation(time/3200);
      if(this.casting)this.shieldSprite.setTint(0xffd76a);else this.shieldSprite.clearTint();
      return;
    }
    g.clear();
    const rx=86+Math.sin(time/240)*3,ry=126+Math.sin(time/240)*3,cx=b.x,cy=b.y+6;
    /* 外柔光＋半透明護罩面 */
    g.fillStyle(this.casting?0xd9a43c:0x5299e6,.05+.09*k);g.fillEllipse(cx,cy,rx*2,ry*2);
    g.lineStyle(2,this.casting?0xffd76a:0xa6dcff,this.casting?.9:.25+.45*k);g.strokeEllipse(cx,cy,rx*2,ry*2);
    g.lineStyle(1.2,0xf3d27a,.18+.35*k);g.strokeEllipse(cx,cy,rx*1.82,ry*1.82);
    /* 旋轉符文弧段與星點 */
    const rot=time/1100;
    for(let i=0;i<6;i++){
      const a0=rot+i*Math.PI/3,a1=a0+.42;
      g.lineStyle(2.8,i%2?0x9fe0ff:0xf3d27a,.32+.5*k);
      g.beginPath();
      for(let s=0;s<=8;s++){
        const a=a0+(a1-a0)*(s/8),px=cx+Math.cos(a)*rx*1.04,py=cy+Math.sin(a)*ry*1.04;
        if(s===0)g.moveTo(px,py);else g.lineTo(px,py);
      }
      g.strokePath();
      const sx=cx+Math.cos(a0+.21)*rx*.92,sy=cy+Math.sin(a0+.21)*ry*.92;
      g.fillStyle(0xfff4d6,.35+.5*k);g.fillCircle(sx,sy,2.4);
    }
  }
  /* 招式大字只在每場前 2 次顯示，之後靠姿勢／落點／音效（連中 2 次才再提醒）。 */
  shouldWarn(kind){
    const c=this.warnCounts[kind]||0;
    if(c<2)return true;
    return (this.hitStreak[kind]||0)>=2;
  }
  triggerWarn(kind,text,x,y){
    const key=kind+":"+(this.attack?.born||this.attack?.start||0); /* born：同一招換段（咒卷雨第二波）仍算同一次 */
    if(this.warnShownKey!==key){
      this.warnShownKey=key;
      this.warnShowing=this.shouldWarn(kind);
      this.warnCounts[kind]=(this.warnCounts[kind]||0)+1;
      if(this.warnShowing&&(this.hitStreak[kind]||0)>=2)this.hitStreak[kind]=0;
    }
    if(this.warnShowing)this.warn.setText(text).setPosition(x,y).setVisible(true);
    else this.warn.setVisible(false);
  }
  /* 約 2 秒的封印收尾：三盞燈依序點亮，封印石碑重新亮起。 */
  finale(){
    const s=this.s;
    this.warn.setVisible(false); /* 倒下和告別時不能還掛著「跳起來」 */
    this.boardTitle.setText("雲城封印");
    this.lamps.forEach((l,i)=>{
      this.lampOn(i,false);
      s.time.delayedCall(350+i*450,()=>{this.lampOn(i,true);s.fxRing(l.x,l.y,0xffdf6b,1.3);s.fxSpark(l.x,l.y,1.5,0xffe27a);playCue("prop-bell",.9+i*.12)});
    });
    s.time.delayedCall(1700,()=>{
      this.boardTitle.setText("雲城重光");s.fxPillar(585,1.8);s.fxShake(260,.005);
      s.floatText(585,184,"封印完成！","#fff06a",36);
    });
  }

  /* ---------- 破盾 ---------- */
  clearAttack(){
    this.attack={type:"rest",until:this.s.time.now+BOSS_RULE.rest};
    this.fx.clear();this.warn.setVisible(false);this.clearRain();
    this.boss.setScale(this.baseScale.x,this.baseScale.y).setAngle(0);
    const key=this.boss.anims.currentAnim?.key; /* 出招中斷：不停在出招格 */
    if(this.art&&(key==="boss-throw-v50"||key==="boss-charge-v50"))this.pose("idle");
    this.ground();
  }
  resolveLetter(l,took=false){
    if(!l?.isBossLetter||l.resolved)return;
    l.resolved=true;
    const k=l.urgent?"low":"letter";
    this.hitStreak[k]=took?(this.hitStreak[k]||0)+1:0;
  }
  clearLetters(){
    for(const l of [...this.s.letters.getChildren()])this.s.destroyLetter(l);
  }
  breakLetter(letter){
    const s=this.s;
    if(!letter.active)return;
    const body=s.hero.body;
    /* 赤焰要跳起來打：站在地上（或浮台上）揮到只彈開，不碎。 */
    if(letter.urgent&&(body.blocked.down||body.touching.down)){
      if(!letter.bounced){
        letter.bounced=true;s.fxSpark(letter.x,letter.y,.8,0xff8a8a);playSfx("hit",{light:true});
        s.floatText(Phaser.Math.Clamp(s.hero.x,140,BOSS_ARENA.width-140),s.hero.y-180,"赤焰要跳起來打！","#ffc4c4",22);
      }
      return;
    }
    s.fxSpark(letter.x,letter.y,1,0xffe3a3);
    s.fxBurst(letter.x,letter.y,{n:12,speed:[60,220],grav:160,colors:letter.urgent?[0xff5a3c,0xffb84d,0xffe2a8]:[0xa45cff,0xd9b0ff,0xf3d27a],ttl:[200,460]});
    this.resolveLetter(letter,false);
    s.destroyLetter(letter);
    s.mana=Math.min(100,s.mana+BOSS_RULE.letterMana);
    s.floatText(s.hero.x,s.hero.y-150,(letter.urgent?"擊散赤焰 +":"擊碎咒卷 +")+BOSS_RULE.letterMana+" MP","#cbb6ff",20);
    playSfx("hit",{light:true});
  }
  /* 浮字：靠左時往下放，避開左上角的血條。 */
  textAt(dy){
    const b=this.boss,y=b.y-dy;
    return [Phaser.Math.Clamp(b.x,120,BOSS_ARENA.width-120),b.x<440?Math.max(y,300):y];
  }
  hitShield(dmg,face,crit,impact){
    const s=this.s,b=this.boss,now=s.time.now;
    if(this.phase!=="break"||!b.body.enable)return;
    if(now-this.lastShieldHit<BOSS_RULE.shieldIcd){ /* 間隔內的命中只給火花，不扣護盾 */
      s.fxSpark(b.x-face*34,b.y-20,.6,0x9fd8ff);return;
    }
    this.lastShieldHit=now;
    /* 第三下重擊（含瞬殺）單次上限再加 heavyCap：喘息換來的破盾力 */
    const open=this.attack?.stage==="stun"||this.attack?.stage==="breath",hard=this.casting;
    let cap=Math.round(((open?BOSS_RULE.stunHitCap:BOSS_RULE.hitCap)+(s.meleeStage===2?BOSS_RULE.heavyCap:0))*(s.gearShield||1)*(s.hitCap?.mul||1))+(s.hitCap?.add||0)+(crit?s.gear.critShield:0); /* v64 裝備也讓破盾變快 */
    if(hard){
      cap=Math.ceil(cap/2);
      if(!this.attack.toldHard){this.attack.toldHard=true;s.floatText(...this.textAt(150),"唸咒中護盾變硬！","#ffd76a",22)}
    }
    const floor=this.sealed?1:0;
    const amount=Math.min(cap,dmg,this.shield-floor);
    this.shield-=amount;
    const melee=impact==="hammer"||impact==="wrench"||impact==="throw"||impact==="throwBack";
    if(melee){
      const c=s.meleeContact;
      s.fxMeleeHit(impact==="hammer"?"hammer":"wrench",c?c.x:b.x-face*30,c?c.y:b.body.center.y,face,s.meleeStage||0);
      s.meleeFeel(impact,s.meleeStage||0,this.shield<=0);
    }else if(s.magicBlast){
      s.fxRing(b.x,b.y-8,0xc9a0ff,1.3);s.meleeFeel(impact,s.meleeStage||0,this.shield<=0,crit);
    }else if(impact!=="quake"){
      s.fxSpark(b.x-face*34,b.y-30,1.3);s.fxRing(b.x,b.y-8,0x9fd8ff,1.3);
      s.fxHitstop(FxUtil.hitstopMs(crit,this.shield<=0,true));s.fxShake(120,.003);
    }
    s.floatText(...this.textAt(120),amount>0?"護盾 -"+amount:"護盾撐住了！先看清招式",
      amount>0?"#9fe0ff":"#fff2c4",amount>0?28:22);
    s.hurtFlash(b,120,null,s.hitSource(impact)==="magic");playSfx("hit",{crit,src:s.hitSource(impact),stage:s.meleeStage||0});
    if(this.shield<=0)this.shatter();
    this.render();
  }
  /* 這一階段該看的招式還沒看過：護盾打不穿 */
  get sealed(){return !BOSS_NEED[this.stage]?.every(k=>this.seen.has(k))}
  /* 咒卷雨唸咒中：護盾變硬（單下減半），落完喘氣才是大破綻 */
  get casting(){return this.attack?.type==="rain"&&this.attack.stage!=="breath"}
  /* 中毒慢慢磨掉護盾，但最後一下要自己打 */
  drainShield(n){
    const amount=Math.min(n,this.shield-1);
    if(this.phase!=="break"||amount<=0)return;
    this.shield-=amount;this.s.floatText(...this.textAt(96),"毒 -"+amount,"#b6ff7a",20);this.render();
  }
  /* 每過一個階段送一件稀有裝備，封印完成送傳說：先送自己職業還沒有的武器，再送其他沒拿過的；都有了改送碎片 */
  giveLoot(){
    const rare=this.nextStage()<0?3:2,left=GEAR.filter(g=>g.from&&!g.ch&&g.rare===rare&&!S.loot.own.includes(g.id));
    const mine=left.filter(g=>g.job===S.job),pool=mine.length?mine:left,scraps=rare===3?8:3;
    if(!pool.length){S.loot.scraps+=scraps;save();return "鍛造碎片 +"+scraps+"。"}
    const g=Phaser.Math.RND.pick(pool);
    gainLoot(S.loot,g);save();refreshChar();
    if(rare===3)this.legendWon=true;
    return "獲得"+GEAR_RARE[rare].name+"裝備「"+g.name+"」！到「裝備」換上。"}
  shatter(){
    const s=this.s,b=this.boss;
    this.phase="shatter";this.clearAttack();this.clearLetters();this.shieldFx.clear();this.shieldSprite?.setVisible(false);this.clearTips();
    b.body.enable=false;playCue("shield-break");
    s.fxRing(b.x,b.y,0x9fd8ff,2.2);
    s.fxBurst(b.x,b.y,{n:30,speed:[120,420],grav:200,colors:[0x9fe0ff,0xffffff,0xc9a0ff],ttl:[300,700]});
    s.floatText(BOSS_ARENA.width/2,370,"護盾破裂！","#fff2c4",34);
    this.pose("kneel");
    s.time.delayedCall(700,()=>this.enterBrief());
    this.render();
  }
  /* 第一階段一信一衝；第二階段 信→咒卷雨→突進；第三階段四招一輪洗牌抽，同一招最多連兩次。 */
  pickAttack(){
    if(this.stage!==2){
      const order=BOSS_CYCLE[this.stage],type=this.nextAttack;
      this.nextAttack=order[(order.indexOf(type)+1)%order.length];
      return type;
    }
    if(!this.bag.length){
      this.bag=bossShuffle(["letter","charge","rain","rebound"]);
      /* 第一輪的折返突進排在前兩招，一開打就看得到新招 */
      const i=this.bag.indexOf("rebound");
      if(!this.sent.length&&i>1)[this.bag[0],this.bag[i]]=[this.bag[i],this.bag[0]];
    }
    const type=this.bag.shift();
    this.sent.push(type);
    return type;
  }
  startAttack(){
    const s=this.s,b=this.boss,type=this.pickAttack(),rush=type==="charge"||type==="rebound";
    let dir=Math.sign(s.hero.x-b.x)||-1;
    /* 主角那側已經沒有衝刺距離（信使停在端點）時改往另一側衝，招式仍看得見 */
    if(rush&&(this.wall(dir)-b.x)*dir<BOSS_RULE.minRun)dir=-dir;
    /* 咒卷與貼地赤焰輪流，第一發是赤焰：站著不動一定會遇到。 */
    const low=type==="letter"&&this.letterCount++%2===0,now=s.time.now;
    this.attack={type,stage:"wind",start:now,born:now,dir,low,aim:{x:s.hero.x,y:s.hero.body.center.y-20}};
    if(type==="rain"){
      /* 第一波挑離主角最近的那一組：站著不動一定會砸到 */
      const i=Phaser.Math.Clamp(Math.round((s.hero.x-BOSS_RULE.rainX)/BOSS_RULE.rainStep),0,7);
      Object.assign(this.attack,{parity:i%2,wave:0,cols:this.rainColumns(i%2)});
    }
    this.pose(rush?"charge":"throw");
    playCue("foe-warn");
  }
  rainColumns(parity){return [0,1,2,3].map(k=>BOSS_RULE.rainX+(parity+2*k)*BOSS_RULE.rainStep)}
  dropRain(a){
    this.clearRain();
    this.rain=a.cols.map(x=>{ /* 既有的咒卷圖轉成頭朝下 */
      const im=this.s.makeBolt(x,BOSS_RULE.rainTop,false,-1);
      return im.setRotation(-Math.PI/2).setScale(im.scaleX*1.4,im.scaleY*1.4);
    });
  }
  clearRain(){for(const im of this.rain)im.destroy();this.rain=[]}
  /* 咒卷雨：舉手（抽卷→舉卷）→四個落點亮柱→同時砸下，兩波；之後降下來喘一口氣，好打。 */
  updateRain(time,dt,a){
    const s=this.s,b=this.boss,fx=this.fx,R=BOSS_RULE,age=time-a.start;
    b.y+=((a.stage==="breath"?GROUND_Y-100:BOSS_ARENA.bossY)-b.y)*(1-Math.exp(-dt/140));
    a.dir=Math.sign(s.hero.x-b.x)||a.dir;b.setFlipX(a.dir>0);
    fx.clear();
    if(a.stage==="breath"){
      this.frame("throw",3);
      if(age>=R.rainBreath){this.pose("idle");this.clearAttack()}
      return;
    }
    const p=a.stage==="wind"?Math.min(1,age/R.rainWind):1;
    for(const x of a.cols){
      dangerColumn(fx,x-R.rainHalf,R.rainTop,R.rainHalf*2,GROUND_Y-R.rainTop,p);
      dangerSpot(fx,x,GROUND_Y+3,R.rainHalf,22,p);
    }
    if(a.stage==="wind"){
      this.frame("throw",a.wave||age>320?1:0);
      this.triggerWarn("rain","咒卷雨！站到光柱中間的空隙",Phaser.Math.Clamp(b.x,190,980),b.y-158);
      if(age>=R.rainWind){
        a.stage="fall";a.start=time;a.hit=false;this.seen.add("rain");this.warn.setVisible(false);
        this.dropRain(a);this.frame("throw",2);playCue("foe-spell",.9);
      }
      return;
    }
    const q=Math.min(1,age/R.rainFall),y=R.rainTop+(GROUND_Y-10-R.rainTop)*q*q;
    for(const im of this.rain)im.y=y;
    if(!a.hit){
      const hero=s.heroHurtBox(),x=a.cols.find(x=>Math.abs(hero.x-x)<R.rainHalf+hero.width/2);
      if(x!==undefined&&y>=hero.top){
        a.hit=true;const before=s.hp;s.hurtHero(s.guardDmg(R.rainDamage),x);
        if(s.hp<before)a.didHurt=true;
        if(this.attack!==a)return; /* 這一下打倒主角（或反傷破盾）：招式已經收掉 */
      }
    }
    if(q<1)return;
    this.clearRain();
    for(const x of a.cols){
      s.fxDust(x,GROUND_Y,1,.6);
      s.fxBurst(x,GROUND_Y-8,{n:8,dir:-Math.PI/2,spread:2.4,speed:[60,240],grav:520,colors:[0xf3e6c2,0xf3d27a,0xa45cff],ttl:[220,480]});
    }
    s.fxShake(140,.005);playSfx("land",{hard:true});
    a.start=time;
    fx.clear(); /* 這一波已經落地：不留上一波的光柱 */
    if(++a.wave<2){a.stage="wind";a.cols=this.rainColumns(1-a.parity);playCue("foe-warn")}
    else{a.stage="breath";this.hitStreak.rain=a.didHurt?this.hitStreak.rain+1:0}
  }
  wall(dir){return dir>0?BOSS_ARENA.stopRight:BOSS_ARENA.stopLeft}
  updateAttack(time,dt){
    const s=this.s,b=this.boss,a=this.attack,fx=this.fx;
    if(a.type==="rest"){
      fx.clear();
      const bob=Math.sin(time/450)*6,l=1-Math.exp(-dt/160);
      this.home.x=Phaser.Math.Clamp(this.home.x,BOSS_ARENA.stopLeft,BOSS_ARENA.stopRight);
      b.x+=(this.home.x-b.x)*l;b.y+=(BOSS_ARENA.bossY+bob-b.y)*l;
      b.setAngle(0);
      if(time>=a.until)this.startAttack();
      return;
    }
    if(a.type==="rain"){this.updateRain(time,dt,a);return}
    const age=time-a.start;
    b.setFlipX(a.dir>0);
    if(a.type==="letter"){
      if(a.stage==="wind"){
        const wind=a.low?BOSS_RULE.lowWind:BOSS_RULE.letterWind,locked=age>=wind-BOSS_RULE.letterLock;
        if(!locked)a.aim={x:s.hero.x,y:s.hero.body.center.y-20};
        const from={x:b.x+a.dir*46,y:GROUND_Y-(a.low?BOSS_RULE.lowHeight:112)};
        const ang=a.low?(a.dir>0?0:Math.PI):Math.atan2(a.aim.y-from.y,a.aim.x-from.x);
        const reach=a.low?Math.abs((a.dir>0?BOSS_ARENA.width:0)-from.x):520;
        fx.clear();
        fx.lineStyle(locked?4:2,locked||a.low?0xff4d5e:0xf3d27a,locked?.9:.65);
        for(let d=0;d<reach;d+=34)fx.lineBetween(from.x+Math.cos(ang)*d,from.y+Math.sin(ang)*d,
          from.x+Math.cos(ang)*(d+20),from.y+Math.sin(ang)*(d+20));
        /* 出手處聚起一團火：越接近出手越大 */
        const q=Math.min(1,age/wind),tone=a.low?[0xb4232f,0xff6a3c,0xffe2a8]:[0x5a22b8,0xa45cff,0xf0dcff];
        tone.forEach((c,i)=>{fx.fillStyle(c,[.35,.6,.9][i]);fx.fillCircle(from.x,from.y,(8+16*q+Math.sin(age/45+i)*2)*(1-i*.3))});
        this.triggerWarn(a.low?"low":"letter",a.low?"貼地赤焰！跳起來":"咒卷！擊碎它",Phaser.Math.Clamp(b.x,170,1000),b.y-148);
        if(age>=wind){
          fx.clear();this.warn.setVisible(false);
          this.throwLetter(from,ang,a.low);this.seen.add("letter");
          a.stage="recover";a.start=time;
          if(this.art)this.frame("throw",2);else this.pose("idle"); /* 甩出格＝咒卷出手 */
        }else this.frame("throw",locked?1:0); /* 抽卷→蓄力（鎖定瞄準時拉臂） */
      }else if(age>=500){this.pose("idle");this.clearAttack()}
      else if(age>=180)this.frame("throw",3);
      return;
    }
    const low=GROUND_Y-100;
    if(a.stage==="wind"){
      const p=Math.min(1,age/250);
      b.y+=(low-b.y)*Math.min(1,dt/90);
      if(this.art)this.frame("charge",age<BOSS_RULE.chargeWind-220?0:1); /* 蓄力→起步 */
      else b.setScale(this.baseScale.x*(1+.08*p),this.baseScale.y*(1-.16*p));
      this.rushWarn(a,b.x-a.dir*BOSS_ARENA.bandPad,.35+.65*Math.min(1,age/BOSS_RULE.chargeWind));
      this.triggerWarn("charge","突進！跳開或上平台",Phaser.Math.Clamp(b.x,170,1000),b.y-138);
      if(age>=BOSS_RULE.chargeWind){this.seen.add("charge");this.launch(time,a)}
    }else if(a.stage==="turn"){
      this.frame("charge",1); /* 起步姿勢：看得出還要衝 */
      b.y=low;
      /* 衝撞判定寬 64：紅光帶往身後多畫一截，貼在牠背後也看得出危險 */
      this.rushWarn(a,b.x-a.dir*BOSS_ARENA.bandPad,.5+.5*Math.min(1,age/BOSS_RULE.turnWind));
      this.triggerWarn("rebound","還會衝回來，再跳一次",Phaser.Math.Clamp(b.x,170,1000),b.y-138);
      if(age>=BOSS_RULE.turnWind){this.seen.add("rebound");this.launch(time,a)}
    }else if(a.stage==="dash"){
      const wall=this.wall(a.dir);
      b.x+=a.dir*BOSS_RULE.chargeSpeed*dt/1000;b.y=low;
      if(time-(a.dustAt||0)>50){a.dustAt=time;s.fxDust(b.x-a.dir*50,GROUND_Y+2,1,.45)}
      /* 判定高度等於紅光帶：腳高過光帶（含輕點小跳）或站在浮台上就不會中。 */
      if(!a.hit&&Math.abs(s.hero.x-b.x)<64&&s.hero.body.bottom>GROUND_Y-BOSS_RULE.chargeHigh){
        a.hit=true;const before=s.hp;s.hurtHero(s.guardDmg(BOSS_RULE.chargeDamage),b.x-a.dir*40);
        if(this.attack!==a)return;
        if(s.hp<before)a.didHurt=true;
      }
      if((b.x-wall)*a.dir>=0){
        const kind=a.turned?"rebound":"charge";
        this.hitStreak[kind]=a.didHurt?(this.hitStreak[kind]||0)+1:0;
        b.x=wall;a.start=time;this.home.x=wall;
        s.fxDust(wall+a.dir*40,GROUND_Y,1.6,.8);
        if(a.type==="rebound"&&!a.turned){ /* 不撞暈：蹬牆轉身 */
          a.turned=true;a.stage="turn";a.dir=-a.dir;a.didHurt=false;b.setFlipX(a.dir>0);this.frame("charge",1);
          s.fxShake(120,.004);playCue("foe-warn");
        }else{
          a.stage="stun";this.frame("charge",3);
          s.fxShake(200,.007);playSfx("land",{hard:true});
        }
      }
    }else{
      this.frame("charge",3);this.tilt(Math.sin(time/45)*5);
      this.triggerWarn("stun","✶ 撞暈了 ✶",Phaser.Math.Clamp(b.x,170,1000),b.y-138);
      if(age>=(a.turned?BOSS_RULE.reboundStun:BOSS_RULE.stun)){this.pose("idle");this.clearAttack()}
    }
  }
  /* 衝撞預告：從 from 到對面停點的紅光帶與方向箭頭 */
  rushWarn(a,from,k){
    const fx=this.fx,end=this.wall(a.dir)+a.dir*BOSS_ARENA.bandPad;
    fx.clear();
    dangerBand(fx,Math.min(from,end),GROUND_Y-BOSS_RULE.chargeHigh,Math.abs(end-from),BOSS_RULE.chargeHigh+4,k);
    dangerArrows(fx,this.boss.x+a.dir*90,end-20*a.dir,a.dir,GROUND_Y-46);
  }
  launch(time,a){
    a.stage="dash";a.start=time;a.hit=false;
    this.warn.setVisible(false);this.fx.clear();this.frame("charge",2);playSfx("dash");
  }
  throwLetter(from,ang,urgent=false){
    const s=this.s,speed=urgent?BOSS_RULE.lowSpeed:BOSS_RULE.letterSpeed;
    const face=Math.cos(ang)>0?1:-1,letter=s.makeBolt(from.x,from.y,urgent,face);
    letter.isBossLetter=true;letter.urgent=urgent;playCue("foe-spell",urgent?.88:1);
    s.physics.add.existing(letter);
    s.letters.add(letter);
    letter.body.setAllowGravity(false);
    s.boltBody(letter,urgent?26:42,urgent?22:40); /* 赤焰的判定比畫面小，輕點小跳的時機也寬一點 */
    letter.body.setVelocity(Math.cos(ang)*speed,Math.sin(ang)*speed);
    if(!urgent)letter.setRotation(face>0?ang:ang-Math.PI);
    s.tweens.add({targets:letter,alpha:{from:1,to:.82},duration:90,yoyo:true,repeat:-1}); /* 火光閃動 */
    s.time.delayedCall(3200,()=>{if(letter.active){this.resolveLetter(letter,false);s.destroyLetter(letter)}}); /* 赤焰較慢，也要飛得完整個場地 */
  }
  onHeroDown(){
    this.clearLetters();this.pending=null;
    if(this.phase==="break")this.clearAttack();
  }
  onHeroRevive(){
    this.warnCounts=bossCounts();this.hitStreak=bossCounts();
    if(this.phase==="break")this.attack={type:"rest",until:this.s.time.now+1800};
  }

  /* ---------- 安全答題（與守衛同規格點選面板） ---------- */
  quietBoss(){
    this.clearAttack();this.attack=null;this.clearLetters();this.shieldFx.clear();this.shieldSprite?.setVisible(false);
    this.boss.body.enable=false;
    this.pose(this.art?"kneel":"idle");
    this.boss.anims.timeScale=.4;
    this.boss.setTint(0x8fa0d8).setFlipX(false).setDepth(7);
  }
  /* 進答題前把主角收回乾淨的人形：變身、按住中的職技、施法與殘留攻擊全部結束。 */
  settleHero(){
    const s=this.s;
    if(s.form!=="人")s.revertForm("teacher");
    s.clearClassActions();s.clearAttacks();s.clearQuake();
    s.holdFace=0;s.comboStage=-1;s.comboQueued=false;s.atkBufferUntil=0;s.atkPoseUntil=0;s.lockUntil=0;
    s.restoreHeroIdle();
  }
}

/* DOM 介面：上方細血條／護盾條／三階段點＋換階段一行提示＋與守衛同規格的點選答題面板 */
const BossUi={
  toastTimer:null,
  updateTop(bar){
    const top=$("bossTop");if(!top||!bar)return;
    top.hidden=false;
    const hp=Math.max(0,Math.min(100,bar.hp));
    const fill=$("btHpFill"),num=$("btHpNum"),wrap=$("btHpWrap");
    if(fill)fill.style.width=hp+"%";
    if(num)num.textContent=hp+" / 100";
    if(wrap)wrap.setAttribute("aria-valuenow",String(hp));
    const sw=$("btShieldWrap"),sf=$("btShieldFill"),sn=$("btShieldNum");
    if(sw)sw.hidden=!bar.showShield;
    if(bar.showShield){
      const sp=Math.round(bar.shield/bar.shieldMax*100);
      if(sf)sf.style.width=sp+"%";
      if(sn)sn.textContent="護盾 "+bar.shield+"/"+bar.shieldMax;
      sw?.setAttribute("aria-valuemax",String(bar.shieldMax));sw?.setAttribute("aria-valuenow",String(bar.shield));
    }
    const pips=$("btPips");
    if(pips)pips.querySelectorAll("i").forEach((el,i)=>{
      el.classList.toggle("is-done",bar.doneStages.includes(i)||hp<=0);
      el.classList.toggle("is-cur",hp>0&&i===bar.stage&&!bar.doneStages.includes(i));
    });
  },
  showToast(text){
    const el=$("bossToast");if(!el||!text)return;
    clearTimeout(this.toastTimer);
    el.textContent=text;el.hidden=false;el.classList.remove("is-faded");
    void el.offsetWidth;
    this.toastTimer=setTimeout(()=>{
      el.classList.add("is-faded");
      this.toastTimer=setTimeout(()=>{el.hidden=true},500);
    },3600);
  },
  show(v,newToast,fight){
    const root=$("bossUi"),game=$("scr-game");
    game.classList.add("boss-mode");game.classList.toggle("boss-quiz",!!v.quiz);
    game.classList.toggle("boss-over",!!v.over);
    if(v.bar)this.updateTop(v.bar);
    if(newToast&&v.toast)this.showToast(v.toast);
    if(!v.panel){root.hidden=true;return}
    root.hidden=false;
    root.classList.toggle("is-wide",!!v.wide);root.classList.toggle("is-over",!!v.over);root.classList.toggle("is-brief",!!v.brief);
    root.classList.toggle("is-crowded",!!(v.feedback&&v.hint));root.classList.toggle("has-preview",!!v.preview);
    $("bfTitle").textContent=v.title||"";$("bfStatus").textContent=v.status||"";
    $("bfText").textContent=v.text||"";
    const sl=$("bfSlots");
    if(sl){
      sl.hidden=!v.slots;sl.textContent="";
      (v.slots||[]).forEach((item,i)=>{
        const li=document.createElement("li");
        const isObj=item&&typeof item==="object";
        const txt=isObj?item.text:item;
        const filled=isObj&&"filled" in item?item.filled:!!txt;
        li.textContent=isObj&&"filled" in item?txt:(i+1)+" "+(txt||"？");
        li.classList.toggle("is-filled",filled);
        if(isObj&&item.kept)li.classList.add("is-kept");
        if(filled&&fight&&fight.phase==="answer"&&fight.stage!==1&&!(isObj&&item.kept)){
          li.classList.add("is-removable");li.title="點一下拿掉這一步";
          li.addEventListener("click",()=>fight.unpickStep(i));
        }
        sl.appendChild(li);
      });
    }
    const preview=$("bfPreview");
    if(preview){
      preview.hidden=!v.preview;
      if(v.preview){$("bfCode").textContent=v.preview.code;window.LessonEngine.renderSafeDom(v.preview.html,$("bfPage"))}
    }
    const ch=$("bfChoices");
    if(ch){
      const items=v.choices||[];
      ch.hidden=!items.length;ch.textContent="";
      ch.classList.toggle("is-cards",items.some(it=>it.kind==="card"));
      ch.classList.toggle("is-opts",items.every(it=>it.kind==="option"));
      items.forEach((it,i)=>{
        const btn=document.createElement("button");
        btn.type="button";btn.className=it.kind==="card"?"bq-card":"bq-opt";
        btn.dataset.idx=String(i);
        if(it.kind==="option"&&it.code){
          const b=document.createElement("b");b.textContent=(i+1)+" ";
          btn.append(b,it.label);
        }else btn.textContent=(i+1)+". "+it.label;
        btn.addEventListener("click",()=>{
          if(!fight)return;
          const match=fight.cards.find(c=>!c.placed&&(it.kind==="card"?c.kind==="step"&&c.label===it.label:(c.kind==="option"||c.kind==="pick")&&c.option.text===it.label));
          if(match)fight.pickChoice(match);
        });
        ch.appendChild(btn);
      });
    }
    const ol=$("bfOptions");if(ol){ol.hidden=true;ol.textContent=""}
    $("bfRemain").hidden=true;$("bfRemain").textContent="";
    if($("bfPraise")){$("bfPraise").textContent=v.praise||"";$("bfPraise").hidden=!v.praise}
    for(const [id,text] of [["bfFeedback",v.feedback],["bfHintOut",v.hint?"提示："+v.hint:""]]){
      $(id).textContent=text||"";$(id).hidden=!text;
    }
    const rs=$("bfReset"),sb=$("bfSubmit");
    if(rs){rs.hidden=!v.actions?.reset;if(v.actions?.reset)rs.textContent=v.actions.reset}
    if(sb){sb.hidden=!v.actions?.submit;if(v.actions?.submit)sb.textContent=v.actions.submit}
    const confirm=$("bfConfirm");
    confirm.hidden=!v.confirm;
    if(v.confirm){confirm.disabled=!v.confirm.ready;
      confirm.textContent=v.confirm.ready?(v.confirm.label||"知道了，繼續")+(isDesktop()?"（Enter）":""):v.confirm.wait||"先讀一下原因…"}
    $("bfHint").hidden=!v.quiz||!v.canHint;
    if(v.over&&$("bfOverLeave")==null){
      const foot=root.querySelector(".bf-foot");
      if(foot){
        const btn=document.createElement("button");btn.id="bfOverLeave";btn.type="button";btn.className="primary";
        btn.textContent="回到"+(typeof hallName==="function"?hallName():"長廊");btn.addEventListener("click",()=>quitBossArena());
        foot.appendChild(btn);
      }
    }
    const olBtn=$("bfOverLeave");if(olBtn)olBtn.hidden=!v.over;
  },
  hide(){
    clearTimeout(this.toastTimer);
    const root=$("bossUi");if(root)root.hidden=true;
    const top=$("bossTop");if(top)top.hidden=true;
    const toast=$("bossToast");if(toast)toast.hidden=true;
    $("scr-game")?.classList.remove("boss-mode","boss-quiz","boss-over");
  }
};
(function initBossUi(){
  const fight=()=>typeof bossArenaOn!=="undefined"&&bossArenaOn&&battleScene?.mode==="boss"?battleScene.bossFight:null;
  const actions={bfHint:()=>fight()?.hint(),bfReset:()=>fight()?.resetChoices(),bfSubmit:()=>fight()?.submitChoices(),bfConfirm:()=>fight()?.confirm()};
  for(const [id,run] of Object.entries(actions)){
    const el=$(id);if(!el)continue;
    el.addEventListener("click",()=>{el.blur();run()});
    el.addEventListener("pointerup",e=>{if(!e.isPrimary){e.preventDefault();if(!el.disabled)run()}});
  }
  addEventListener("keydown",e=>{
    const f=fight();
    if(!f||f.userPaused||overlayOpen()||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
    const root=$("bossUi");if(!root||root.hidden)return;
    if(e.code==="Enter"||e.code==="NumpadEnter"){
      if(e.target?.tagName!=="BUTTON"){
        if(f.phase==="wrong"||f.phase==="brief"||f.canContinue()){e.preventDefault();f.confirm()}
        else if(!($("bfSubmit")?.hidden)){e.preventDefault();f.submitChoices()}
      }
      return;
    }
    const m=/^Digit([1-6])$/.exec(e.code);
    if(m&&(f.phase==="answer"||f.phase==="followup")){
      const btn=$("bfChoices")?.querySelectorAll("button")[+m[1]-1];
      if(btn&&!btn.disabled){e.preventDefault();btn.click()}
    }
  });
})();
