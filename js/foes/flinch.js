"use strict";
/* v95 小怪出招時被打到也會痛（T-56，使用者 2026-12-31）：預備或出手中被打中，這一招作廢，露出受傷的樣子，停一下、微微後退。
   菁英、守衛、Boss 不走這裡。被打斷 chain 次以後，牠會咬牙硬撐 steel 毫秒：這段時間再出招，被打到照樣露出受傷的樣子、頓 wince 毫秒，
   但招式會接著打完，不會被普攻一路連到不能還手（tests/encounters-v94.cjs 的扣血比例看著這件事）。
   法術與大絕一定打得斷；石骨兵、發條衛兵的正面盾與滾石蟲滾動中照原本規則擋下（damageMob 的 blocked）。 */
const FLINCH={stun:220,again:120,chain:1,forget:2600,steel:1600,wince:110};
const FLINCH_SCENE={
  /* 正在預備或出手（收招不算：那時本來就會受傷，而且空檔要留著給人打） */
  foeActing(m){
    const stage=(m.more?.a||m.stoneAct)?.stage;
    return stage==="wind"||stage==="go"||this.time.now<(m.getData("telegraphUntil")||0);
  },
  /* 回傳 false＝硬撐住：照樣扣血、露出受傷的樣子，但招式不中斷、打不退 */
  foeFlinch(m,face,hit){
    if(m.elite||!this.foeActing(m))return true;
    const now=this.time.now,F=m.flinch||={n:0,at:0,steel:0};
    const force=hit?.spell||hit?.ultimate||hit?.quake||hit?.starWave!==undefined;
    if(!force){
      if(now<F.steel){this.foeWince(m,now);return false}
      if(now-F.at>FLINCH.forget)F.n=0;
      F.at=now;
      if(++F.n>=FLINCH.chain){F.n=0;F.steel=now+FLINCH.steel} /* 這一下還是打得斷，下一招就撐住 */
    }
    F.now=now;m.swing=(m.swing||0)+1; /* 舊怪的出手排在計時器上：編號換掉就打不出來 */
    m.setData("telegraphUntil",0);
    if(m.stoneAct){m.stoneAct=null;m.setData("lastAtk",now+FLINCH.again)}
    if(m.more&&!hit?.quake)this.flinchMore(m,face,now);
    return true;
  },
  foeWince(m,now){
    const pre=m.getData("pre"),swing=m.swing,until=now+FLINCH.wince;
    m.play(pre+"-hurt",true);
    if(m.more||m.stoneAct){ /* 新怪與石像類：招式停在原地頓一下再接著走 */
      if(m.more)m.more.shown=null;
      m.setData("lockUntil",Math.max(m.getData("lockUntil")||0,until));
      const stage=m.stoneAct?.stage;
      this.time.delayedCall(FLINCH.wince,()=>{if(stage&&m.active&&!m.getData("dead")&&m.stoneAct?.stage===stage)this.foeAct(m,stage)});
    }else this.time.delayedCall(FLINCH.wince,()=>{ /* 舊怪的出手在計時器上照常打出來，只把姿勢換回去 */
      if(m.active&&!m.getData("dead")&&m.swing===swing&&this.time.now<m.getData("lockUntil")){if(foeWarns(m))m.setTint(0xff8088);m.play(pre+"-attack",true)}
    });
  },
  flinchMore(m,face,now){
    const S=m.more,lift=S.arc?S.arc.floor-S.foot-m.y:0;
    S.a=null;m.setAlpha(1);m.setData({untouchable:false,lastAtk:now+FLINCH.again});m.setVelocity(0,0);
    if(S.hang){ /* 掛在絲線上的蜘蛛：被打落 */
      const floor=this.moreFloorUnder(S.home,m.y);
      S.hang=false;S.thread?.clear();this.flinchDrop(m,m.x,floor,true);
    }else if(S.arc){ /* 撲到一半：從半空掉下來，不會停在空中也不會瞬移 */
      const x=m.x+face*26;
      if(lift>3)this.flinchDrop(m,this.moreInGap(m.x)?this.moreLanding(m,m.x):this.moreClamp(m,x),S.arc.floor,false);
      else{S.arc=null;this.moreWarp(m,m.x,S.floor-S.foot)}
    }else if(S.def===MORE_FOES.portrait&&!S.free){S.free=true;m.setData("noclip",false)} /* 從牆上被打下來 */
  },
  flinchDrop(m,x,floor,land){
    const S=m.more;
    this.moreLeap(m,x,floor,0,Math.max(110,Math.sqrt(Math.max(0,floor-S.foot-m.y))*24));
    S.arc.fall=true;S.arc.land=land;
  },
  /* 每幀：掉落中的怪繼續掉，回傳 true＝這一格不做別的事 */
  stepFlinch(m,dt){
    const S=m.more,c=S.arc;if(!c?.fall)return false;
    this.moreArc(m,dt);
    if(!S.arc){if(c.land)this.moreLand(m,c.floor);this.fxDust(m.x,c.floor+2,.9,.5)}
    return true;
  }
};
if(typeof BattleScene!=="undefined"&&BattleScene)Object.assign(BattleScene.prototype,FLINCH_SCENE);
