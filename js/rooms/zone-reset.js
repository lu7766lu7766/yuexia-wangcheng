/* v91 重置這間的機關：右上角的鍵。只把這一房的盤面放回最初；旗標、寶箱、鑰匙、捷徑、血量魔力都不動。
   盤面零件提供 dirty()（和一開始不一樣嗎）；有存檔的盤面另外提供 clear()（寫回一開始）。
   沒存檔的機關（鏡子、水池、木箱、升降台）重新蓋房間就回去了。 */
const ResetKey=(()=>{
  let shown="";
  function sync(room){
    const state=!room||!room.resettable()?"hide":room.resetBlock()?"off":"on";
    if(state===shown)return;
    const el=document.getElementById("btnReset");if(!el)return;
    shown=state;el.hidden=state==="hide";
    el.classList.toggle("is-off",state==="off");el.setAttribute("aria-disabled",state==="off"?"true":"false");
  }
  return {sync,hide:()=>sync(null)};
})();

if(typeof ZoneRoom!=="undefined")Object.assign(ZoneRoom.prototype,{
  /* 解開以前才有得重置；只有伏擊的房間（noReset）沒有盤面 */
  resettable(){return this.puzzleOpen&&!this.data.noReset},
  /* 現在不能按的原因；空字串＝可以按。怪物還在就不行，不能拿重置跳過戰鬥 */
  resetBlock(){
    const s=this.s;
    if(this.ambushOn||this.fighting||s.mobs?.getChildren().some(m=>m.active&&m.body?.enable&&!m.getData("dead")))return "先打退怪物，才能重置。";
    if(this.things.some(t=>t.chasing?.()))return "先把追逐關掉，才能重置。";
    if(s.dead||this.locked||this.things.some(t=>t.flying))return "現在還不能重置。";
    return "";
  },
  resetDirty(){return !!this.s.carrying||this.things.some(t=>t.dirty?.())},
  askReset(){
    if(this.s.quest!==this||!this.resettable())return;
    const why=this.resetBlock();if(why){this.say0(why);return}
    if(!this.resetDirty()){this.say0("機關還在一開始的位置。");return}
    resetBattleInput();
    QuestUi.card("重置這間的機關？","<p>只有這間的機關會回到一開始，人回到門口。拿到的寶物、鑰匙和其他房間的進度都會保留。</p>",
      [["重置",()=>this.doReset()],["取消"]],"is-reset");
  },
  doReset(){
    const s=this.s;
    if(s.quest!==this||!this.resettable()||this.resetBlock())return;
    const gate=Castle.gateStatus(this.zoneId);if(!gate.open){this.say0(gate.reason);return} /* 老師剛關掉這一區：盤面先不要動 */
    /* 鐘調寬、沙漏這些是照顧玩家的設定，提示走到哪也留著：重置的只有機關 */
    const [x,y]=this.entry,keep={fails:this.fails,free:this.free,hint:this.hint,idle:this.idle,boards:this.boards};
    if(typeof Carry!=="undefined")Carry.cancel(); /* 先把手上的東西放回去，再寫回一開始 */
    for(const t of this.things)t.clear?.();
    /* 缺素材時換房要等載入，edgeGo 回來的當下 s.quest 還是舊房：要帶過去的東西等新房蓋好才給 */
    const arrived=next=>{
      Object.assign(next,keep);
      s.hero.setVelocity(0,0);
      playCue("gate-open");next.say0("機關回到一開始了。");save(true);
    };
    Zones.edgeGo(this,this.key,undefined,{reset:true,toX:x,toY:y,at:s.cfg.at,arrived});
  }
});

function askResetRoom(){
  const el=document.getElementById("btnReset");el?.blur();
  if(typeof battleScene!=="undefined"&&battleScene?.sys?.isActive())battleScene.quest?.askReset?.();
}
/* 確認框按 Esc＝取消 */
addEventListener("keydown",e=>{
  if(e.code!=="Escape"||!QuestUi.open||!QuestUi.root().querySelector(".is-reset"))return;
  e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)QuestUi.close();
},true);
