/* 正式 Boss 戰的作答部分（BossFight 的方法）：讀題、排順序、診斷、追問、交卷與畫面資料。對戰與招式在 boss.js。 */
"use strict";
if(typeof BossFight!=="undefined")Object.assign(BossFight.prototype,{
  /* 戰鬥中的提示（變身說明、魔力不足等）不帶進答題，免得蓋住卡片。 */
  clearTips(){setMsg("");this.s.showDashHint("")},
  /* v62 答題前先看這一段要用到的重點（黑板同一份）；讀完自己按開始，不會受傷也不計時。 */
  enterBrief(){
    if(!this.bank.briefs?.[this.stage]){this.enterAnswer();return} /* 舊快取的題庫沒有重點 */
    this.quietBoss();this.settleHero();this.clearTips();
    this.phase="brief";this.streak=0;this.hintLevel=0;this.feedback=null;this.praise="";
    this.lockUntil=this.s.time.now+BOSS_RULE.briefLock;
    this.render();
  },
  enterAnswer(){
    this.quietBoss();
    this.settleHero();
    this.clearTips();
    this.phase="answer";this.streak=0;this.hintLevel=0;this.feedback=null;this.praise="";
    this.picked=[];this.kept=0;this.submitted=null;this.question=null;this.diag=null;
    if(this.stage===1)this.enterDiag(0);else this.dealSteps();
    this.render();
  },
  /* 排序題：第一階段六步、第三階段 HTML 磚（多兩塊陷阱）。 */
  sequence(){
    const {order,html}=this.bank;
    return this.stage===2?{q:html,labels:html.bricks,need:html.answer.length}
      :{q:order,labels:order.steps,need:order.steps.length};
  },
  makeCard(kind,label,x,width){
    const card={kind,label,x:x||0,y:BOSS_RULE.cardY,width:width||120,placed:false,lit:false,armedAt:this.s.time.now};
    this.cards.push(card);
    return card;
  },
  removeCards(filter=()=>true){
    this.cards=this.cards.filter(c=>!filter(c));
  },
  dealSteps(){
    this.removeCards();
    const {labels,need}=this.sequence(),layout=bossStepLayout(labels.length,{need});
    this.kept=0;this.history=[];
    labels.forEach((label,i)=>this.makeCard("step",label,BOSS_RULE.stepX[layout[i]],106));
    this.syncSteps();
  },
  reshuffleSteps(avoid=[]){
    const cards=this.cards.filter(c=>c.kind==="step"&&!this.picked.includes(c.label));
    const slots=cards.map(c=>c.x).sort((a,b)=>a-b);
    const previous=cards.map(c=>slots.indexOf(c.x)).join();
    const layout=bossStepLayout(cards.length,{avoid:avoid.map(x=>slots.indexOf(x)),previous,need:this.sequence().need-this.kept});
    cards.forEach((c,i)=>{c.x=slots[layout[i]]});
  },
  endRound(miss){
    if(this.stage===2)return [];
    const picks=this.picked.slice(this.kept).map(label=>this.cards.find(c=>c.label===label).x);
    const left=picks.length-miss,recent=this.history.slice(-2);
    const habit=bossPositionHabit(picks,recent);
    this.history.push(picks);
    if(left>3)return habit?[picks[miss],picks.at(-1)]:[];
    if(left===3){
      const straight=picks.every((x,i)=>!i||x>picks[i-1])||picks.every((x,i)=>!i||x<picks[i-1]);
      const repeat=recent.some(h=>h.filter(x=>picks.includes(x)).join()===picks.join());
      return straight||repeat?[picks[miss]]:[];
    }
    if(left===2){
      const rest=picks.slice(miss),before=(recent.at(-1)||[]).filter(x=>rest.includes(x));
      return [before.length&&before[0]!==rest[0]?before[0]:rest[0]];
    }
    return [];
  },
  syncSteps(){
    const full=this.picked.length===this.sequence().need;
    this.cards.filter(c=>c.kind==="step").forEach(c=>{c.placed=this.picked.includes(c.label)});
    this.removeCards(c=>c.kind==="submit"||c.kind==="reset");
    if(full){
      this.makeCard("reset","重排",BOSS_RULE.resetX,150);
      this.makeCard("submit","送出",BOSS_RULE.submitX,150);
    }
  },
  grounded(){
    const b=this.s.hero.body;
    return (b.blocked.down||b.touching.down)&&b.bottom>=GROUND_Y-10;
  },
  pickChoice(card){
    if(!card||(this.phase!=="answer"&&this.phase!=="followup")||this.userPaused||!this.cards.includes(card)||card.placed)return;
    playCue("ui-click");
    this.commit(card);
  },
  resetChoices(){
    const r=this.cards.find(c=>c.kind==="reset");
    if(r)this.commit(r);
  },
  submitChoices(){
    const s=this.cards.find(c=>c.kind==="submit");
    if(s)this.commit(s);
  },
  unpickStep(i){
    if(this.phase!=="answer"||this.stage===1||i<this.kept||i>=this.picked.length)return;
    this.picked.splice(i,1);this.syncSteps();playCue("ui-click");this.render();
  },
  commit(card){
    this.pending=null;
    if((this.phase!=="answer"&&this.phase!=="followup")||!this.cards.includes(card))return;
    if(card.kind==="step"){
      this.picked.push(card.label);
      this.syncSteps();
    }else if(card.kind==="pick"){
      this.diag[this.diag.answer?"reason":"answer"]={o:card.option,x:card.x};
      this.dealPicks();
    }else if(card.kind==="reset"&&this.stage===1){
      this.diag.answer=this.diag.reason=null;this.dealPicks();
    }else if(card.kind==="reset"){
      const left=this.sequence().need-this.kept;
      const [from,to]=this.endRound(0);
      this.picked=[];this.kept=0;this.syncSteps();
      this.reshuffleSteps(from===undefined?[]:left>3?[from,BOSS_RULE.stepX[0],BOSS_RULE.stepX.at(-1),to]:[from]);
    }else if(card.kind==="submit")this.stage===1?this.submitDiag():this.submitOrder();
    else this.submitOption(card);
    this.render();
  },
  submitOrder(){
    const {q}=this.sequence(),wrong=q.firstWrong(this.picked),unit=this.stage===2?"塊":"格";
    this.submitted=this.picked.slice(); /* 答錯時預覽仍顯示剛送出的樣子 */
    if(wrong<0){
      this.streak=0;this.hintLevel=0;
      this.praise=this.stage===2?"公告板修好了！接著看一段壞掉的 HTML。":"六步順序正確！";
      playCue("quiz-ok");this.enterFollowup();return;
    }
    const reason=q.reason(this.picked,wrong);
    const avoid=this.endRound(wrong-this.kept); /* 重排時不讓同一套按法直接變正解 */
    this.picked=this.picked.slice(0,wrong);this.kept=wrong; /* 保留正確的前段 */
    this.syncSteps();
    this.lock(reason+(wrong?"　前 "+wrong+" "+unit+"正確，幫你保留。":""),()=>{
      this.phase="answer";
      this.reshuffleSteps(avoid);
    });
  },
  lock(reason,after){
    this.streak++;
    if(this.streak>=2)this.hintLevel=Math.min(3,Math.max(this.hintLevel,this.streak)); /* 第二次錯開兩句，第三次全開 */
    playCue("quiz-wrong");this.phase="wrong";this.after=after;this.feedback=reason;
    this.lockUntil=this.s.time.now+BOSS_RULE.readLock;
  },
  /* 閱讀鎖定後的確認：只接受橫幅上的按鈕或非攻擊鍵。 */
  confirm(){
    if(this.userPaused||this.s.time.now<this.lockUntil)return;
    if(this.canContinue()){this.startStage(this.nextStage());this.render();return}
    if(this.phase==="brief"){this.enterAnswer();this.lastPickAt=this.s.time.now;return}
    if(this.phase!=="wrong")return;
    const after=this.after;this.after=null;this.feedback=null;
    after();
    for(const c of this.cards)c.armedAt=Math.max(c.armedAt,this.s.time.now+350);
    this.lastPickAt=this.s.time.now;
    this.render();
  },
  hint(){
    if(!this.answering||this.phase==="brief")return;
    this.hintLevel=Math.min(3,this.hintLevel+1);
    this.render();
  },
  hintData(){
    const b=this.bank;
    if(this.stage===0)return this.question?b.followupHints:b.order.hints;
    if(this.stage===2)return this.question?b.html.fixHints:b.html.hints;
    const key=this.question?this.question.concept:b.diagnosis.questions[this.diag.index].key;
    return b.diagnosis.questions.find(q=>q.key===key).hints;
  },
  hintText(){
    if(!this.hintLevel)return "";
    const h=this.hintData();
    return [h.where,h.how,h.example].slice(0,this.hintLevel).join("　／　");
  },
  /* ---------- 換題 ---------- */
  /* 先出沒看過的；全看過就出最久沒出的。exclude 是剛才那題。已見題隨班級存檔。 */
  pickFresh(pool,exclude){
    const record=classState(S.cls),all=Array.isArray(record.bossSeen)?record.bossSeen:[];
    const seen=all.filter(id=>pool.some(q=>q.id===id));
    const fresh=pool.filter(q=>!seen.includes(q.id)&&q.id!==exclude);
    const q=fresh.length?fresh[Math.floor(Math.random()*fresh.length)]
      :pool.find(x=>x.id===seen.find(id=>id!==exclude));
    record.bossSeen=[...all.filter(id=>id!==q.id),q.id];save();
    return q;
  },
  /* 洗牌後，正解不放回剛才按的位置：一直打同一格不會中。 */
  placeOptions(list,missedX){
    const options=bossShuffle(list),missed=BOSS_RULE.optionX.indexOf(missedX);
    if(missed>=0&&options[missed].ok){
      const other=(missed+1+Math.floor(Math.random()*2))%options.length;
      [options[missed],options[other]]=[options[other],options[missed]];
    }
    return options;
  },
  optionCards(kind,options){
    options.forEach((o,i)=>{this.makeCard(kind,o.card,BOSS_RULE.optionX[i],196).option=o});
  },
  /* ---------- 故障診斷 ---------- */
  enterDiag(index,missed={}){
    const variant=this.pickFresh(this.bank.diagnosis.questions[index].variants,this.diag?.variant.id);
    this.diag={index,variant,answer:null,reason:null,
      answers:this.placeOptions(variant.answers,missed.answer),reasons:this.placeOptions(variant.reasons,missed.reason)};
    this.phase="answer";this.feedback=null;
    this.dealPicks();
  },
  /* 先打答案卡、再打原因卡，兩張都選好才出現「送出／重選」。 */
  dealPicks(){
    const d=this.diag;
    this.removeCards();
    if(d.answer&&d.reason){
      this.makeCard("reset","重選",BOSS_RULE.resetX,150);
      this.makeCard("submit","送出",BOSS_RULE.submitX,150);
    }else this.optionCards("pick",d.answer?d.reasons:d.answers);
  },
  submitDiag(){
    const {index,answer,reason}=this.diag;
    if(answer.o.ok&&reason.o.ok){
      playCue("quiz-ok");
      this.streak=0;this.hintLevel=0;this.praise="第 "+(index+1)+" 題答對！"+reason.o.why;
      if(index+1<this.bank.diagnosis.questions.length)this.enterDiag(index+1);else this.enterFollowup();
      return;
    }
    /* 連兩次按同一格才避開那一格：一直打同一格很快就中不了，來回換著按也不會比亂按占便宜。 */
    const last=this.lastDiag,again=key=>{const x=this.diag[key].x;return last&&last[key]===x?x:undefined};
    const avoid={answer:again("answer"),reason:again("reason")};
    this.lastDiag={answer:answer.x,reason:reason.x};
    const say=(name,o)=>name+"「"+o.card+"」"+(o.ok?"可以。":"不對："+o.why);
    this.praise="";
    this.lock(say("答案",answer.o)+"\n"+say("原因",reason.o)+"換一題，重新選。",
      ()=>this.enterDiag(index,avoid));
  },
  /* ---------- 情境追問 ---------- */
  followupPool(){
    const b=this.bank;
    return this.stage===0?b.followups:this.stage===1?b.diagnosis.followups:b.html.followups;
  },
  pickFollowup(exclude){return this.pickFresh(this.followupPool(),exclude)},
  /* missedX：上一題選錯的位置。 */
  enterFollowup(missedX){
    const q=this.pickFollowup(this.question?.id);
    this.question={...q,options:this.placeOptions(q.options,missedX)};
    this.phase="followup";this.feedback=null;
    this.removeCards();
    this.optionCards("option",this.question.options);
    this.render();
  },
  submitOption(card){
    const o=card.option;
    if(o.ok){this.complete();return}
    const x=card.x;
    this.praise="";
    this.lock("「"+o.card+"」不對："+o.why+"　換一題再試。",()=>this.enterFollowup(x));
  },
  /* ---------- 完成 ---------- */
  complete(){
    const s=this.s,b=this.boss,stage=this.stage;
    const why=this.question.options.find(o=>o.ok).why;
    this.phase="heavy";this.removeCards();this.feedback="答對了！"+why;
    playCue("boss-heavy");
    const before=S.moonShards||0;
    completeBossStage(stage,BOSS_STAGE.why[stage],true);
    const got=(S.moonShards||0)-before; /* 碎片獎勵寫進結算面板，戰鬥中不另外跳字 */
    this.reward=got>0?"取得月光碎片 ×"+got+"，目前 "+S.moonShards+" 枚；3 枚可升一階遺物。":"";
    const leveled=gainHeroXp(HERO_LEVEL.boss);
    this.reward+=(this.reward?"\n":"")+this.giveLoot()+(leveled?"升到 Lv "+leveled+"！":"");
    flushAuto(); /* 獎勵馬上寫進自動存檔 */
    this.lightBoard();
    b.anims.timeScale=1;b.clearTint();this.pose("kneel",true);
    s.fxPillar(b.x,1.7);s.fxShake(420,.008);s.fxRing(b.x,b.y,0xffdf6b,2.4);
    if(this.nextStage()<0)this.finale();else s.fxPillar(585,1.3);
    const hit=s.floatText(830,330,"重創！-"+BOSS_PHASE_DMG[stage],"#fff06a",48);
    if(hit){ /* 預設浮字淡得快：重創要停住讓全班看清楚，最後才淡出 */
      hit.setStroke("#7a0f1c",8).setShadow(0,0,"#ffdf6b",14,true,true);
      s.tweens.killTweensOf(hit);hit.setScale(1.35);
      s.tweens.add({targets:hit,scaleX:1,scaleY:1,duration:260,ease:"Back.Out"});
      s.tweens.add({targets:hit,y:296,duration:1700,ease:"Quad.Out"});
      s.tweens.add({targets:hit,alpha:0,delay:1350,duration:350,onComplete:()=>hit.destroy()});
    }
    s.tweens.add({targets:b,angle:this.art?0:14,y:GROUND_Y-112,duration:520,ease:"Back.In"});
    const done=()=>{this.phase="done";this.lockUntil=s.time.now+800;this.render();
      if(this.legendWon&&typeof musicJingle==="function"){this.legendWon=false;musicJingle("legend")}}; /* 結算出來才放，過關短句還沒完就接在後面 */
    /* 最後一段：封印光牌亮完，信使全身迸光，光球落下、接住了才出結算（信使沒有被消滅，只是跪下） */
    if(this.nextStage()<0)s.time.delayedCall(2300,()=>{
      if(typeof SfxWorld!=="undefined")SfxWorld.foe("messenger",true,s.time.now,1,true); /* 信使跪下：信件撒落 */
      s.bossFall(b,{burn:false,floor:b.y,lines:["封印完成！"],done:()=>typeof Story!=="undefined"?Story.farewell(s,done):done()}) /* v94 序章結尾（story.js 的六步）演完才出結算 */
    });
    else s.time.delayedCall(2000,done);
    this.render();
  },
  canContinue(){return this.phase==="done"&&this.nextStage()>=0},
  enterBoard(){
    this.phase="board";this.quietBoss();this.pose("kneel");
    this.boss.setPosition(BOSS_ARENA.bossX,GROUND_Y-124);this.tilt(12);this.ground();
    this.s.bossShadow.x=this.boss.x;
  },
  /* ---------- 暫停 ---------- */
  togglePause(){
    this.userPaused=!this.userPaused;
    if(this.userPaused)pauseExplore();else resumeExplore();
    this.render();
  },
  update(time,dt){
    const s=this.s,b=this.boss;
    if(this.talking){this.ground();s.bossShadow.x=b.x;if(this.introDue&&s.hero.body.blocked.down)Story.playBossIntro(this);return} /* 開戰前的對話還沒講完：招式停著 */
    /* 暫停或切走分頁時場景時鐘會一口氣跳過去：出招進度跟著往後挪，回來時不會瞬間出手 */
    const gap=time-(this.tickAt??time);this.tickAt=time;
    if(gap>250&&this.attack)for(const k of ["start","until"])if(this.attack[k]!==undefined)this.attack[k]+=gap;
    if(this.phase==="break"){
      this.updateAttack(time,dt);
      if(this.phase==="break")this.drawShield(time);
      /* 跳起來揮擊會一路劈到腳下：身前近處的赤焰一併打散（貼著地，空中的武器本身碰不到）。 */
      const h=s.hero.body,slam=!h.blocked.down&&!h.touching.down&&s.comboStage>=0&&time<s.atkPoseUntil;
      for(const l of this.letters()){
        const ahead=(l.x-s.hero.x)*s.face;
        if(slam&&l.urgent&&ahead>-40&&ahead<BOSS_RULE.slamReach){this.breakLetter(l);continue}
        if(l.urgent&&time-(l.dustAt||0)>60){l.dustAt=time;s.fxDust(l.x,GROUND_Y+2,1,.35)}
        if(l.x<-60||l.x>BOSS_ARENA.width+60||l.y>GROUND_Y+20){this.resolveLetter(l,false);s.destroyLetter(l)}
      }
    }else if(this.answering){
      const l=1-Math.exp(-dt/220);
      b.x+=(BOSS_ARENA.answerX-b.x)*l;b.y+=(GROUND_Y-124+Math.sin(time/900)*3-b.y)*l;this.tilt(10);
      if(this.phase==="wrong"||this.phase==="brief")this.render();
    }else if(this.phase==="done")this.render();
    this.ground();
    s.bossShadow.x=b.x;
  },
  toastMessage(){
    if(this.phase==="break")return "第"+BOSS_STAGE.num[this.stage]+"階段・破盾："+(this.stage===2?"招式混著來，看清楚再動":"擊碎咒卷回魔，跳開赤焰與突進");
    if(this.phase==="shatter")return "護盾破裂！準備安全作答";
    if(this.phase==="heavy")return "重創！-"+BOSS_PHASE_DMG[this.stage]+" HP";
    return "";
  },
  view(){
    const hp="信使 HP "+S.boss,num=BOSS_STAGE.num;
    const lessons=this.bank.lessons.map((t,i)=>"①②③"[i]+" "+t).join("\n");
    const bar={hp:Math.max(0,S.boss),shield:Math.max(0,this.shield),shieldMax:this.shieldMax,
      stage:this.stage,doneStages:S.bossStages.slice(),showShield:this.phase==="break"};
    const panel=this.answering||this.phase==="done"||this.phase==="board";
    if(this.userPaused)return {bar,panel:false,toast:""};
    if(!panel)return {bar,panel:false,toast:this.toastMessage()};
    if(this.phase==="brief")return {bar,panel:true,title:"先看重點（不會受傷）",brief:true,status:hp,text:this.bank.briefs[this.stage].join("\n"),
      confirm:{ready:this.s.time.now>=this.lockUntil,label:"看懂了，開始作答",wait:"看懂了，開始作答"}};
    if(this.phase==="board")return {bar,panel:true,title:"封印完成！",status:hp,text:"本班已完成封印。\n"+lessons};
    if(this.phase==="done"){
      const next=this.nextStage();
      if(next<0)return {bar,panel:true,title:"封印完成！",status:hp,text:"這場學到三件事：\n"+lessons+(this.reward?"\n"+this.reward:"")};
      return {bar,panel:true,title:"第"+num[this.stage]+"階段完成！",status:hp,text:(this.reward?this.reward+"\n":"")+"信使還撐著。準備好就挑戰第"+num[next]+"階段。",
        confirm:{ready:this.s.time.now>=this.lockUntil,label:"迎戰第"+num[next]+"階段",wait:"迎戰第"+num[next]+"階段"}};
    }
    const view=this.question&&this.phase!=="answer"?this.followupView():
      this.stage===1?this.diagView():this.stage===2?this.buildView():this.orderView();
    const wrong=this.phase==="wrong";
    return Object.assign({bar,panel:true,status:hp,feedback:wrong?this.feedback:"",hint:this.hintText(),canHint:this.hintLevel<3,
      confirm:wrong?{ready:this.s.time.now>=this.lockUntil}:null},view);
  },
  choiceItems(){
    if(this.phase==="wrong")return [];
    if(this.question&&this.phase!=="answer")return this.cards.filter(c=>c.kind==="option").map(c=>({kind:"option",label:c.option.text,code:c.label}));
    if(this.stage===1){
      const d=this.diag;if(d.answer&&d.reason)return [];
      return this.cards.filter(c=>c.kind==="pick").map(c=>({kind:"option",label:c.option.text,code:c.label}));
    }
    const full=this.picked.length===this.sequence().need;
    if(full)return [];
    return this.cards.filter(c=>c.kind==="step"&&!c.placed).sort((a,b)=>a.x-b.x).map(c=>({kind:"card",label:c.label}));
  },
  orderView(){
    const full=this.picked.length===this.bank.order.steps.length;
    return {title:"安全答題（不會受傷）",
      text:this.phase==="wrong"?this.bank.premise
        :full?"六格已排滿：按「送出」檢查，或按「重排」重來。"
        :this.bank.premise+"\n依序點選「輸入網址→看到畫面」的 6 個步驟。",
      slots:this.bank.order.steps.map((_,i)=>({text:this.picked[i]||"",kept:i<this.kept})),
      choices:this.choiceItems(),
      actions:full&&this.phase==="answer"?{reset:"重排",submit:"送出"}:null};
  },
  diagView(){
    const d=this.diag,chosen=d.answer&&d.reason,wrong=this.phase==="wrong";
    const slot=(name,pick)=>({text:name+"："+(pick?pick.o.text:"？"),filled:!!pick,kept:false});
    return {title:"故障診斷 "+(d.index+1)+"/"+this.bank.diagnosis.questions.length+"（不會受傷）",
      text:d.variant.text+(wrong?"":"\n"+(chosen?"按「送出」檢查，或按「重選」。":d.answer?"再點一個「原因」。":"先點「答案」，再點「原因」。")),
      slots:[slot("答案",d.answer),slot("原因",d.reason)],
      choices:chosen?[]:this.choiceItems(),
      actions:chosen&&!wrong?{reset:"重選",submit:"送出"}:null,
      praise:wrong?"":this.praise};
  },
  buildView(){
    const html=this.bank.html,need=html.answer.length,wrong=this.phase==="wrong";
    const shown=wrong?this.submitted:this.picked,full=this.picked.length===need;
    return {title:"HTML 封印（不會受傷）",
      text:wrong?html.goal:full?"按「送出」檢查，或按「重排」重來。":html.goal+"依序點選 4 塊磚（有 2 塊陷阱）。",
      preview:{code:shown.concat(Array(need-shown.length).fill("□")).join("　"),html:shown.join("")},
      slots:this.stage===2&&!wrong?shown.concat(Array(need-shown.length).fill("")).map((t,i)=>({text:t,kept:i<this.kept})):null,
      choices:this.choiceItems(),
      actions:full&&this.phase==="answer"?{reset:"重排",submit:"送出"}:null};
  },
  followupView(){
    const q=this.question;
    return {title:this.stage===2?"修好它（不會受傷）":"情境追問（不會受傷）",
      text:this.stage===0?this.bank.premise+"\n"+q.text:q.text,
      preview:q.code?{code:q.code,html:q.code}:null,
      choices:this.choiceItems(),
      praise:this.phase==="followup"?this.praise:""};
  },
  render(){
    const view=this.view();
    view.quiz=view.wide=this.answering;
    view.paused=this.userPaused;view.over=this.phase==="done"||this.phase==="board";
    const sig=JSON.stringify(view);
    if(sig===this.shown)return;
    this.shown=sig;
    const toastKey=view.toast?this.phase+"-"+this.stage:"";
    const newToast=!!toastKey&&toastKey!==this.toastKey;
    if(toastKey)this.toastKey=toastKey;
    BossUi.show(view,newToast,this);
  },
});
