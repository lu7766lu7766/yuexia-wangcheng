"use strict";
/* v94.2 遊戲迴圈的保險（使用者 2026-12-31 回報「死掉有一定機率死當」）。
   根因：在空中倒下、或倒下時按鍵跳過，起身是在「這一格算到一半」發生的；換房會當場拆掉舊場景，
   同一格後面的程式再去碰已經拆掉的東西就出錯，而 Phaser 的迴圈一出錯就不會排下一格，整個遊戲停住。
   三道保險：
   1. 一格算到一半要換場景，先記下來，等這一格算完才換（跟 Phaser 自己的 ScenePlugin 同一個做法）。
   2. 單獨一格出錯只丟掉那一格：錯誤照樣報出來，下一格照走；連續錯太多格就重建畫面，進度都在存檔裡。
      起身或換場做到一半出錯，下一格也不會好（人一直躺著、房間沒建完），所以不等，直接重建。
   3. 倒下後一直沒起來（各種沒想到的情況），時間到就直接起來。 */
const LOOP_GUARD={maxBad:45,downMs:7000,sameMs:5000};
const LoopGuard={
  bad:0,seen:"",seenAt:0,downFor:0,broken:false,gaveUp:false,
  attach(game){
    const manager=game.scene,{start,create}=manager;
    this.bad=0;this.seen="";this.downFor=0;this.broken=false;this.gaveUp=false;
    manager.start=(key,data)=>{
      if(!game.guardStep)return this.must(()=>start.call(manager,key,data));
      game.guardNext=[key,data];return manager; /* 同一格要換好幾次：只有最後一次算數 */
    };
    manager.create=scene=>this.must(()=>create.call(manager,scene)); /* 圖載完才建房間，不在一格裡，所以要另外包 */
    game.guardFlush=()=>{const next=game.guardNext;game.guardNext=null;if(next)this.must(()=>start.call(manager,...next))};
  },
  /* 做到一半出錯就回不去的事（換場、起身）：記下來，這一格結束就重建 */
  must(f){try{return f()}catch(e){this.broken=true;throw e}},
  /* 走一格。step＝Phaser 這一格要做的事 */
  run(game,step,delta){
    let failed=false;
    const attempt=f=>{try{f()}catch(e){failed=true;this.report(e)}};
    game.guardStep=true;
    attempt(step);
    game.guardStep=false;
    if(failed)game.scene.isProcessing=false; /* 算到一半跳出來，場景管理員還以為在忙，之後的換場會一直排隊 */
    if(game.guardNext)attempt(game.guardFlush);
    if(!failed)attempt(()=>this.watchDown(delta));
    if(!failed)this.bad=0;
    if(this.gaveUp||!this.broken&&(!failed||++this.bad<LOOP_GUARD.maxBad))return;
    this.bad=0;this.broken=false;
    setTimeout(()=>{if(game===phaserGame)recoverGame()},0); /* 不能在迴圈裡拆自己 */
  },
  /* 錯誤要看得到（主控台、測試），但同一句五秒內只報一次；已經放棄重建就不再報，免得蓋掉「重新整理」按鈕 */
  report(e){
    const text=String(e?.stack||e),now=performance.now();
    if(this.gaveUp||text===this.seen&&now-this.seenAt<LOOP_GUARD.sameMs)return;
    this.seen=text;this.seenAt=now;setTimeout(()=>{throw e},0);
  },
  /* 只算遊戲真的在走的時間：暫停、開著選單都不算 */
  watchDown(delta){
    const s=battleScene;
    if(!s?.dead||s.ended||!s.riseNow||!s.sys.isActive()){this.downFor=0;return}
    this.downFor+=Math.min(delta||16,100);
    if(this.downFor<LOOP_GUARD.downMs)return;
    this.downFor=0;console.warn("倒下太久沒起來，直接起身");
    s.riseNow();
  }
};
