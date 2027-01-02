/* v98.4 菁英怪要像菁英（使用者 2027-01-02：「精英怪一擊就死，也沒有特別精英啊」）：
   血量、一下最多打掉多少、頭上一直看得到的血條、打到一半發怒（更快、連出兩招、震地）、倒下一定有獎勵。
   四種老怪自己的招式在 js/hero/level.js，新怪的打法在 foes-more.js；這裡不管怎麼出那些招。 */
"use strict";
const ELITE_RAGE={
  hp:3.2,floor:220,           /* 同房小怪的幾倍血；最少多少（每級再加 1.5%） */
  hit:.2,ult:.5,ultMs:1800,   /* 一下最多打掉兩成；一次大絕（連著幾段算同一次）最多一半 */
  at:{easy:.35,normal:.5,hard:.7},pace:.62,combo:140,   /* 血剩多少時發怒（照難度，越難越早）；出手間隔；連出第二招只隔這麼久 */
  wind:850,rest:620,reach:190,high:70,extra:3,near:300,again:6500, /* 震地：往兩邊的距離、要跳多高、多痛、多久一次 */
  color:0xff5a36,bar:104,scraps:2};
/* 新怪的菁英名字：不再只是「強壯的…」 */
const ELITE_NAMES={hound:"噬骨獵犬王",archer:"穿心弩骸",merman:"深潭魚人長",raven:"黑羽傳令鴉",ghost:"青燈怨魂",spider:"礦脈蛛后",clockwork:"鏽甲發條將",
  mimic:"貪食寶箱王",inkslime:"濃墨巨怪",quill:"斷筆騎士長",snakehead:"石蛇王首",rubble:"崩岩巨像",portrait:"血框畫中人"};
for(const [kind,name] of Object.entries(ELITE_NAMES))if(ELITES[kind])ELITES[kind].name=name;
const eliteHpNow=(base,lv)=>Math.round(Math.max(ELITE_RAGE.floor*(1+.015*(lv-1)),base*ELITE_RAGE.hp));

const ELITE_SCENE={
  /* 這一下實際扣多少：裝備再好也不會一下打死 */
  eliteCap(m,dmg,hit,impact){
    if(!m.elite||!hit&&impact!=="proc")return dmg; /* 沒有帶招式資料的＝清場，不限 */
    const R=ELITE_RAGE,max=m.getData("maxhp"),e=m.elite,now=this.time.now;
    if(!(hit?.spell||hit?.ultimate))return Math.min(dmg,Math.ceil(max*R.hit));
    if(!e.ult||now-e.ult.at>R.ultMs)e.ult={at:now,sum:0};
    const n=Math.max(1,Math.min(dmg,Math.ceil(max*R.ult)-e.ult.sum));e.ult.sum+=n;return n;
  },
  rageAt(){return ELITE_RAGE.at[this.diffRoom?.().id]||ELITE_RAGE.at.normal},
  eliteFloor(m){return m.more?.floor??FoeLedge.floor(m)},
  /* 頭頂的高度：血條和名字都排在這上面 */
  eliteTop(m){return m.y-(m.getData("barDY")??m.elite.half)},
  eliteBar(m){
    const e=m.elite,R=ELITE_RAGE,g=e.bar||=this.add.graphics().setDepth(15.1),pct=Phaser.Math.Clamp(m.getData("hp")/m.getData("maxhp"),0,1),w=R.bar;
    e.lag=e.lag===undefined?pct:Math.max(pct,e.lag-.012);
    const sig=pct.toFixed(3)+e.lag.toFixed(3)+!!e.rage;
    if(sig!==e.barSig){
      e.barSig=sig;g.clear();
      g.fillStyle(0x070a14,.94).fillRect(-w/2-2,-5,w+4,10).lineStyle(1.5,e.rage?R.color:0xf3d27a,1).strokeRect(-w/2-2,-5,w+4,10);
      g.fillStyle(0xfff0c0,.85).fillRect(-w/2,-3,w*e.lag,6).fillStyle(e.rage?0xff7a3c:0xe5484d,1).fillRect(-w/2,-3,w*pct,6);
      g.fillStyle(0xf3d27a,1).fillRect(-w/2+w*this.rageAt()-1,-5,2,10); /* 刻度＝打到這裡就會發怒 */
    }
    return g;
  },
  /* 每幀一次，排在各種怪自己的動作前面。回傳 true＝這一幀由發怒／震地控制 */
  stepRage(m,time,dt){
    const e=m.elite,R=ELITE_RAGE,a=e.act;
    if(this.physics.world.isPaused){if(a?.quake&&a.stage==="wind")this.warnQuake(m,a);return !!a?.quake}
    if(a?.quake){this.stepQuake(m,a,dt);return true}
    if(!e.rage){
      if(m.getData("hp")>m.getData("maxhp")*this.rageAt())return false;
      e.rage=true;e.quakeIn=0;
      if(e.act)this.endEliteAct(m,200);
      this.floatText(m.x,this.eliteTop(m)-46,"發怒！","#ffb089",30);playCue("foe-warn",.72);
      this.fxRing(m.x,m.body.center.y,R.color,2);this.fxShake(160,.004);
      if(!this.rageTold){this.rageTold=true;setMsg("菁英怪發怒了：出手更快，還會震地。看到兩邊的地面變紅就跳起來！",true)}
    }
    e.quakeIn-=dt;
    const S=m.more,busy=S&&(S.a||S.arc||S.hang||S.pit)||m.stoneAct||e.act||m.getData("untouchable"),h=this.hero;
    if(busy||e.quakeIn>0||time<m.getData("lockUntil")||this.quakeAir.has(m)||Math.abs(h.x-m.x)>R.near||Math.abs(h.body.bottom-this.eliteFloor(m))>150||!this.canWarn(m,time))return false;
    e.act={quake:true,stage:"wind",age:0,dir:Math.sign(h.x-m.x)||1};
    m.setVelocityX(0);m.setData("telegraphUntil",time+R.wind);
    if(!this.foeAct?.(m,"wind")){m.play(m.getData("pre")+"-attack",true);m.anims.timeScale=.3}
    playCue("foe-warn",.85);return true;
  },
  warnQuake(m,a){
    const R=ELITE_RAGE,g=this.eliteG||=this.add.graphics().setDepth(8.7),lo=Math.max(this.worldL||0,m.x-R.reach),hi=Math.min(this.worldW,m.x+R.reach);
    this.eliteDrawn=true;dangerBand(g,lo,this.eliteFloor(m)-R.high,hi-lo,R.high+4,.3+.7*Math.min(1,a.age/R.wind));
  },
  stepQuake(m,a,dt){
    const R=ELITE_RAGE,e=m.elite,h=this.hero,floor=this.eliteFloor(m);
    a.age+=dt;if(m.getData("fly"))m.setVelocity(0,0);else m.setVelocityX(0);
    if(a.stage==="wind"){
      this.warnQuake(m,a);if(a.age<R.wind)return;
      a.stage="rest";a.age=0;m.setData("telegraphUntil",0);if(!this.foeAct?.(m,"go"))m.anims.timeScale=1.5;
      for(const k of [-.85,-.45,0,.45,.85]){const x=m.x+k*R.reach;this.fxDust(x,floor+2,1.5,.8);
        this.fxBurst(x,floor-6,{n:7,dir:-Math.PI/2,spread:.9,speed:[120,360],grav:640,colors:[0xffe2a0,R.color,0xd2c4a0],ttl:[260,560]})}
      this.fxRing(m.x,floor-10,R.color,2.2);this.fxShake(200,.008);playSfx("land",{hard:true});playCue("foe-blade",.7);
      const foot=h.body.bottom;
      if(Math.abs(h.x-m.x)<R.reach&&foot>floor-R.high&&foot<floor+24)this.eliteHit(m,R.extra);
      return;
    }
    if(!a.eased&&a.age>140){a.eased=true;this.foeAct?.(m,"rest")}
    if(a.age>=R.rest){e.quakeIn=R.again;this.endEliteAct(m,500);m.setData("lastAtk",this.time.now)}
  },
  /* 發怒後出招的間隔：一招接一招，再停久一點，還是留得出空檔給人打 */
  ragePace(m,wait){const e=m.elite;if(!e?.rage)return wait;e.combo=!e.combo;return e.combo?ELITE_RAGE.combo:wait*ELITE_RAGE.pace},
  /* 倒下的獎勵：一定有愛心；沒掉裝備就給鍛造碎片 */
  eliteReward(x,y,got){
    const heart=this.heartsGroup.create(x,y-30,"heart",0).setDepth(9);this.hdFit(heart,38);heart.body.setSize(30,30);heart.setVelocity(Phaser.Math.Between(-60,60),-230);heart.setBounce(.45);
    if(!got){S.loot.scraps+=ELITE_RAGE.scraps;save();this.floatText(x,y-70,"鍛造碎片 +"+ELITE_RAGE.scraps,"#ffe694",21)}
  }
};
if(typeof BattleScene!=="undefined"&&BattleScene){
  Object.assign(BattleScene.prototype,ELITE_SCENE);
  const P=BattleScene.prototype,make=P.makeElite,look=P.lookElite,drop=P.dropEliteLook,end=P.endEliteAct,done=P.moreDone,loot=P.dropLoot,mark=P.weakIcon;
  P.makeElite=function(m,kind){
    const base=m.getData("maxhp")||0,tall=STONE_FOES?.[kind]?.height??{skeleton:128,grimoire:112,gargoyle:124,imp:96}[kind]??120,e=make.call(this,m,kind),hp=eliteHpNow(base,heroLv());
    e.half=tall*ELITE_RULE.size/2+10;m.setData({hp,maxhp:hp});return e};
  /* 頭上的名字與血條；發怒後光暈變紅、跳得更快 */
  P.lookElite=function(m,hide){
    look.call(this,m,hide);const e=m.elite;if(!e?.glow)return;
    m.setData("hpUntil",0); /* 小血條換成自己的大血條 */
    const gone=hide||m.getData("untouchable")&&m.alpha<.5,top=this.eliteTop(m);
    this.eliteBar(m).setVisible(!gone).setPosition(m.x,top).setAlpha(m.alpha);
    if(hide)return;
    e.label.setVisible(!gone).setPosition(m.x,top-17);e.ring.setY(this.eliteFloor(m)+3);
    if(e.rage&&!e.hot){e.hot=true;e.glow.setTint(ELITE_RAGE.color).setScale(4.4);e.ring.setTint(ELITE_RAGE.color);e.label.setColor("#ffb089")}
    if(e.rage&&!this.fxReduced)e.glow.setAlpha(m.alpha*(.6+.25*Math.sin(this.time.now/90)));
  };
  P.dropEliteLook=function(m){const e=m.elite;if(e?.bar){e.bar.destroy();e.bar=null}drop.call(this,m)};
  P.weakIcon=function(m,show,alpha,y){
    if(!m.elite)return mark.call(this,m,show,alpha,y);
    mark.call(this,m,!!m.elite.bar?.visible,m.alpha,this.eliteTop(m));m.weakMark?.setX(m.x-ELITE_RAGE.bar/2-14)};
  P.endEliteAct=function(m,wait){const e=m.elite;end.call(this,m,e&&wait===e.every?this.ragePace(m,wait):wait)};
  P.moreDone=function(m,time,delay){done.call(this,m,time,m.elite?this.ragePace(m,delay):delay)};
  for(const name of ["stepElite","stepStoneFoe","stepMoreFoe"]){
    const step=P[name];if(!step)continue;
    P[name]=function(m,time,dt,slow,...rest){return m.elite&&this.stepRage(m,time,dt*slow)||step.call(this,m,time,dt,slow,...rest)};
  }
  P.dropLoot=function(x,y,opts){
    const n=this.drops.length;loot.call(this,x,y,opts);
    if(opts?.elite&&!this.tutorial&&!this.bossFight)this.eliteReward(x,y,this.drops.length>n)};
}
