"use strict";
/* v66 打怪升級與菁英怪：升級公式、存檔檢查的純邏輯，以及場景裡的經驗、升級演出與四種菁英招式。
   這裡的等級只影響戰鬥。課堂的 EXP（S.exp，老師發的）是另一份紀錄，兩邊互不加減，也不影響答題與 Boss 階段扣血。 */
const HERO_LEVEL={max:20,step:.02,cap0:5,capRoom:3,room:38,guard:60,boss:80,trial:[1,5,10,15,20]};
const LEVEL_PERKS=[[5,"擊倒怪物，回復 4 點生命"],[10,"擊倒菁英怪，再回復 12 點生命、15 點魔力"],[15,"愛心回復 20 → 28 點生命"],[20,"滿級，名字前有金色徽記"]];
const MOB_XP={imp:[1,8],skeleton:[1,10],grimoire:[3,12],gargoyle:[5,16],boneguard:[7,19],rollbug:[7,18]}; /* [怪的等級, 經驗] */
/* 升下一級要多少經驗；一路到 20 級共 3,040 */
function heroNeed(lv){return 25+15*(lv-1)}
/* 生命與攻擊（普攻、魔法、武器附傷）每級各 +2%；其他數值不隨等級變 */
function levelMul(lv){return 1+HERO_LEVEL.step*(lv-1)}
/* 等級上限：打贏一區的守衛 +3；還沒打贏的區，機關解開三分之一先 +1、三分之二先 +2（打贏時補足成 +3）。
   使用者 2027-01-02：「卡 Lv 5，說多探索就開放，實際也沒有開」。已經練到的等級不會倒扣。steps＝還沒打贏的區先給的級數 */
function heroCap(lit,lv=1,steps=0){return Math.max(lv,Math.min(HERO_LEVEL.max,HERO_LEVEL.cap0+HERO_LEVEL.capRoom*lit+steps))}
const capStep=(done,total)=>total?Math.min(HERO_LEVEL.capRoom-1,Math.floor(done*HERO_LEVEL.capRoom/total)):0;
/* 再解開幾間機關上限會再 +1；0＝要打贏守衛 */
const capLeft=(done,total)=>{const now=capStep(done,total);return now>=HERO_LEVEL.capRoom-1?0:Math.ceil((now+1)*total/HERO_LEVEL.capRoom)-done};
/* 就地修正，S.hero 與班級裡的那一份才會是同一個 */
function validHero(v){
 const h=v!==null&&typeof v==="object"&&!Array.isArray(v)?v:{},whole=n=>Number.isFinite(+n)?Math.floor(+n):0;
 h.lv=Math.max(1,Math.min(HERO_LEVEL.max,whole(h.lv)));
 h.xp=h.lv>=HERO_LEVEL.max?0:Math.max(0,Math.min(heroNeed(h.lv)-1,whole(h.xp)));
 /* v97 升級強化（talents.js）：{5:"a"|"b",…}；spent＝「不倒」用掉了。舊存檔沒有這兩欄照樣可用 */
 const picks={};for(const at of [5,10,15,20]){const side=h.picks?.[at];if(side==="a"||side==="b")picks[at]=side}
 if(Object.keys(picks).length)h.picks=picks;else delete h.picks;
 if(h.spent!==true)delete h.spent;
 return h}
/* 加經驗，回傳升了幾級。到上限時經驗留在差 1 點的地方，點亮下一間房後打一隻就升級 */
function addHeroXp(h,n,cap){
 const from=h.lv;h.xp+=Math.max(0,Math.floor(n)||0);
 while(h.lv<cap&&h.lv<HERO_LEVEL.max&&h.xp>=heroNeed(h.lv)){h.xp-=heroNeed(h.lv);h.lv++}
 if(h.lv>=HERO_LEVEL.max)h.xp=0;else h.xp=Math.min(h.xp,heroNeed(h.lv)-1);
 return h.lv-from}
/* 比怪高 3 級以內拿全額，之後每高一級剩三分之二，最少 1；菁英怪不打折 */
function mobXp(kind,lv,elite=false){
 if(elite)return 24+2*lv;
 const [at,xp]=MOB_XP[kind]||[1,8];return Math.max(1,Math.round(xp*(2/3)**Math.max(0,lv-at-3)))}
const ELITE_FROM=3;
function eliteChance(lv){return lv<ELITE_FROM?0:Math.min(.4,.15+.25*(lv-ELITE_FROM)/12)}
function eliteStats(lv){return {hp:Math.round(95*(1+.015*(lv-1))),dmg:12+Math.floor((lv-1)/5)}}
const eliteHp=(base,stats)=>Math.max(stats.hp,Math.round(base*1.4));
/* 四種菁英怪各有一招，出招前看得到要打哪裡。wind＝預警毫秒、rest＝出招後的破綻、wait＝下一招間隔 */
const ELITES={
 skeleton:{name:"重甲骷髏",move:"slash",wind:700,rest:420,wait:2200,near:0,far:135,armor:true,extra:2,color:0xffb84d,css:"#ffd38a"},
 imp:{name:"疾衝小鬼",move:"dash",wind:600,rest:480,wait:2400,near:110,far:330,rush:true,color:0xff6a5a,css:"#ffb0a4"},
 gargoyle:{name:"俯衝石像鬼",move:"dive",wind:650,rest:620,wait:2600,near:0,far:300,rush:true,color:0x6fbcff,css:"#b9deff"},
 grimoire:{name:"咒彈魔書",move:"bolt",wind:550,rest:300,wait:2600,near:120,far:430,color:0xc07bff,css:"#e2c2ff"},
 boneguard:{name:"玄岩石骨兵",color:0xffb84d,css:"#ffd38a"},
 rollbug:{name:"黑曜滾石蟲",color:0xf6a266,css:"#ffcfaa"}};
const ELITE_RULE={size:1.32,leash:300,door:100,slash:140,slashHigh:74,dash:320,dashSpeed:620,dashHigh:74,dive:240,diveHalf:78,diveHigh:70,lock:200,bolt:230,mana:4};
/* ---- 接上存檔 ---- */
/* 測試期間可直接切等級試用（另外存，不改真正練到的等級） */
function trialHeroLv(){return Teacher.trial()&&HERO_LEVEL.trial.includes(S.trialHeroLv)?S.trialHeroLv:0}
function heroLv(){return trialHeroLv()||S.hero.lv}
/* 還沒打贏守衛的各區：機關解開幾間、總共幾間 */
function capZones(){
 if(typeof Castle==="undefined"||typeof ZONES==="undefined")return [];
 const lit=validLit(S.lit),world=Castle.world().zones;
 return ROOMS.filter(r=>!lit.includes(r.id)).map(r=>{
  const z=Castle.zoneByStage(r.id),flags=[...new Set(Object.keys(z?.rooms||{}).map(k=>ZONES.rooms[k]?.solve).filter(Boolean))],solved=world[z?.id]?.solved||[];
  return {id:z?.id,name:r.name,done:flags.filter(f=>solved.includes(f)).length,total:flags.length}})}
function heroCapNow(){return heroCap(validLit(S.lit).length,S.hero.lv,capZones().reduce((n,z)=>n+capStep(z.done,z.total),0))}
/* 上限到了要怎麼再往上：說清楚差幾間 */
function capHint(){
 const list=capZones().filter(z=>z.total),here=battleScene?.quest?.zoneId,z=list.find(z=>z.id===here)||list.find(z=>z.done)||list[0],n=z?capLeft(z.done,z.total):0;
 return !z?"":n?"在「"+z.name+"」再解開 "+n+" 間機關，就能繼續升級。":"打贏「"+z.name+"」的守衛，就能繼續升級。"}
function heroMaxHp(gear,job=S.job){return Math.round(JOBS[job].hp*gear.hp*levelMul(heroLv()))+(typeof roomHpBonus==="function"?roomHpBonus():0)}
/* 得到戰鬥經驗。回傳升到第幾級，沒升級是 0；試用等級時不累積 */
function gainHeroXp(n){
 if(trialHeroLv())return 0;
 const before=S.hero.lv,up=addHeroXp(S.hero,n,heroCapNow());
 if(up)battleScene?.heroLevelUp?.(before);
 return up?S.hero.lv:0}
/* 戰鬥畫面與裝備頁共用的等級文字與進度 */
function heroBar(){
 const t=trialHeroLv(),h=S.hero,need=heroNeed(h.lv),cap=heroCapNow();
 if(t)return {pct:100,text:"Lv "+t+"　試用中",lv:t};
 if(h.lv>=HERO_LEVEL.max)return {pct:100,text:"Lv "+h.lv+"　滿級",lv:h.lv};
 return {pct:Math.floor(h.xp/need*100),text:"Lv "+h.lv+"　"+(h.lv>=cap&&h.xp>=need-1?"已到上限":h.xp+" / "+need),lv:h.lv}}
/* ===== 戰鬥場景（併入 BattleScene.prototype） ===== */
const LEVEL_SCENE={
  levelSceneInit(){this.lvMul=levelMul(heroLv());this.eliteG=null;this.eliteDrawn=false;this.eliteTold=false;this.capTold=false;this.breaking=false},
  heroLevelUp(before){
    if(!this.hero?.active||this.ended)return;
    const lv=heroLv(),old=this.maxhp;
    this.capTold=false;this.lvMul=levelMul(lv);this.maxhp=heroMaxHp(this.gear);
    const perk=LEVEL_PERKS.filter(([at])=>at>before&&at<=lv).at(-1);
    if(perk&&!this.bossFight)setMsg("升到 Lv "+perk[0]+"："+perk[1]+"。"+Talents.notice(perk[0]));
    if(this.levelQuiet)return; /* 打贏守衛：升級併進接光球那一刻一起演 */
    if(!this.dead){this.hp=this.maxhp;this.mana=100}
    this.drawHud();
    const x=this.hero.x,gold=lv>=HERO_LEVEL.max;
    this.fxPillar(x,gold?2.1:1.3);this.fxRing(x,this.hero.y-46,0xffdf6b,gold?2.4:1.6);
    this.fxBurst(x,this.hero.y-40,{n:gold?34:18,speed:[80,300],grav:-60,colors:[0xffffff,0xffdf6b,0xffb84d],ttl:[420,900]});
    this.floatText(x,this.hero.y-178,"升級！Lv "+lv,"#ffe694",34);
    this.floatText(x,this.hero.y-140,"生命 +"+(this.maxhp-old)+"・攻擊 +"+Math.round((levelMul(lv)-levelMul(before))*100)+"%","#fff4d6",19,false,"rgba(10,12,28,.86)");
    setTimeout(()=>playCue("level-up"),300); /* 讓最後一擊與重擊先響完 */
  },
  /* 擊倒小怪：經驗與等級帶來的回復 */
  killReward(m){
    const lv=heroLv(),[reapHp,reapMp]=Talents.kill(this.cfg.jobKey),heal=(lv>=5?4:0)+(m.elite&&lv>=10?12:0)+this.gear.killHp+reapHp,mana=(m.elite&&lv>=10?15:0)+this.gear.killMp+reapMp;
    if(!this.dead){
      if(heal)this.hp=Math.min(this.maxhp,this.hp+heal);
      if(mana)this.addMana(mana);
      if(mana||this.gear.killHp||reapHp)this.gearText([heal&&"+"+heal+" HP",mana&&"+"+mana+" MP"].filter(Boolean).join("　"),"#8ff0a4");
    }
    this.earnXp(Math.round(mobXp(m.getData("kind"),lv,!!m.elite)*(1+this.gear.xp)),m.x,m.y-124);
  },
  /* 解開機關之後：上限提高就說一聲；經驗早就存滿的當場升級 */
  capCheck(){
    const cap=heroCapNow(),was=this.capSeen??cap;this.capSeen=cap;
    if(cap<=was||trialHeroLv())return;
    this.capTold=false;this.floatText(this.hero.x,this.hero.y-158,"等級上限提高到 Lv "+cap,"#ffe694",24);
    if(S.hero.lv<cap&&S.hero.xp>=heroNeed(S.hero.lv)-1)gainHeroXp(1);save();
  },
  earnXp(n,x,y){
    if(trialHeroLv()||S.hero.lv>=HERO_LEVEL.max)return;
    const h=S.hero,full=h.lv>=heroCapNow()&&h.xp>=heroNeed(h.lv)-1;
    if(full){if(!this.capTold){this.capTold=true;setMsg("目前最高 Lv "+h.lv+"。"+capHint())}return}
    this.floatText(x,y,"+"+n+" 經驗","#9fdcff",n>=20?21:17);
    gainHeroXp(n);save();
  },
  /* ---------- 菁英怪 ---------- */
  eliteAlive(){return this.mobs.getChildren().filter(m=>m.active&&m.elite&&!m.getData("dead")).length},
  /* 菁英怪腳下的標記圈（只給怪用，主角腳下不畫圈） */
  eliteRingTexture(){
    const key="elite-ring";
    if(!this.textures.exists(key))this.textures.addCanvas(key,fbCanvas(1,192,64,x=>{
      const oval=(rx,ry,w,a)=>{x.strokeStyle="rgba(255,255,255,"+a+")";x.lineWidth=w;x.beginPath();x.ellipse(96,32,rx,ry,0,0,7);x.stroke()};
      const g=x.createRadialGradient(96,96,20,96,96,92);x.save();x.scale(1,1/3);g.addColorStop(0,"rgba(255,255,255,.34)");g.addColorStop(1,"rgba(255,255,255,0)");x.fillStyle=g;x.fillRect(0,0,192,192);x.restore();
      oval(86,24,7,.16);oval(86,24,2.4,.95);oval(68,19,1.4,.8);
      for(let i=0;i<12;i++){const a=i*Math.PI/6;x.fillStyle="rgba(255,255,255,.95)";x.beginPath();x.ellipse(96+Math.cos(a)*77,32+Math.sin(a)*21.5,3.4,1.7,0,0,7);x.fill()}}));
    return key},
  makeElite(m,kind){
    const d=ELITES[kind],st=eliteStats(heroLv()),add=Phaser.BlendModes.ADD;
    const e=m.elite={...d,dmg:st.dmg,act:null,wait:900,every:d.wait*this.foeGap(),back:false,
      glow:this.add.image(m.x,m.y,"dress-glow").setDepth(8.5).setBlendMode(add).setTint(d.color).setScale(3.4),
      ring:this.add.image(m.x,GROUND_Y+3,this.eliteRingTexture()).setDepth(3.2).setBlendMode(add).setTint(d.color).setScale(.72),
      label:this.add.text(m.x,m.y,d.name,{fontFamily:FLOAT_FONT,fontSize:"16px",fontStyle:"bold",color:d.css,stroke:"#14081e",strokeThickness:4}).setOrigin(.5).setDepth(15.5)};
    const hp=eliteHp(m.getData("maxhp")||0,st); /* 後面幾區一般怪的血變多，菁英至少要多四成 */
    m.setData({hp,maxhp:hp});
    m.once("destroy",()=>this.dropEliteLook(m));
    this.lookElite(m,FOES.off);
    return e},
  dropEliteLook(m){const e=m.elite;if(!e?.glow)return;e.glow.destroy();e.ring.destroy();e.label.destroy();e.glow=e.ring=e.label=null},
  lookElite(m,hide){
    const e=m.elite;if(!e?.glow)return;
    for(const o of [e.glow,e.ring,e.label])o.setVisible(!hide);
    if(hide)return;
    const beat=this.fxReduced?.5:.5+.5*Math.sin(this.time.now/260);
    e.glow.setPosition(m.x,m.body.center.y).setAlpha(m.alpha*(.42+.16*beat));
    e.ring.setPosition(m.x,FoeLedge.floor(m)+3).setAlpha(m.alpha*(.55+.3*beat));
    e.label.setPosition(m.x,m.y-(m.getData("fly")?82:94)).setAlpha(m.alpha)},
  /* 收招：被打斷、倒下都走這裡 */
  endEliteAct(m,wait){
    const e=m.elite;if(!e?.act)return;
    e.act=null;e.wait=wait??e.wait;m.anims.timeScale=1;m.lean=0;m.setData("telegraphUntil",0);
    if(m.active&&!m.getData("dead")){m.clearTint();m.setVelocityX(0)}},
  /* 重擊、魔法、地裂、鉤鎖與急速狼衝會打斷 */
  breakElite(m){
    const act=m.elite.act;
    if(act&&act.stage!=="rest"){this.floatText(m.x,m.y-118,"打斷！","#fff2c4",24);playCue("shield-break",1.15);this.fxRing(m.x,m.body.center.y,0xfff2c4,1.3)}
    this.endEliteAct(m,1400)},
  clearElites(){
    this.mobs?.getChildren().forEach(m=>this.endEliteAct(m,1200));
    for(const l of this.eliteBolts())this.destroyLetter(l);
    this.eliteG?.clear();this.eliteDrawn=false},
  eliteBolts(){return this.letters?this.letters.getChildren().filter(l=>l.active&&l.eliteBolt):[]},
  breakEliteBolt(l){
    if(!l.active)return;
    this.fxSpark(l.x,l.y,1,0xe2c2ff);
    this.fxBurst(l.x,l.y,{n:10,speed:[60,220],grav:160,colors:[0xa45cff,0xd9b0ff,0xf3d27a],ttl:[200,460]});
    this.destroyLetter(l);this.addMana(ELITE_RULE.mana);this.gearText("擊碎咒彈 +"+ELITE_RULE.mana+" MP","#cbb6ff");playSfx("hit",{light:true})},
  eliteHit(m,extra=0){this.readDashInput();this.hurtHero(this.foeDmg(m.elite.dmg+extra),m.x)},
  /* 飛行怪收招後慢慢回到原本高度（一邊上下飄） */
  eliteFloat(m){return Phaser.Math.Clamp((m.getData("baseY")-m.y)*4,-260,260)+Math.sin(this.time.now/420+m.getData("phase"))*36},
  /* 每幀一次。回傳 true＝這一幀由菁英招式控制，不走一般小怪的動作 */
  stepElite(m,time,dt,slow){
    const e=m.elite,R=ELITE_RULE,h=this.hero,dx=h.x-m.x,adx=Math.abs(dx);
    if(this.physics.world.isPaused){if(e.act?.stage==="wind")this.warnElite(m,e.act,Math.min(1,e.act.age/e.wind));return !!e.act} /* 停格中不計時，紅光留著 */
    if(e.act){this.stepEliteAct(m,e.act,time,dt*slow);return true}
    e.wait-=dt;
    if(time<m.getData("lockUntil"))return false;
    const home=m.getData("home"),off=home-m.x;
    if(Math.abs(off)>R.leash)e.back=true;
    if(e.back){ /* 追太遠就走回原位 */
      if(Math.abs(off)<40)e.back=false;
      else{const dir=Math.sign(off);m.setVelocityX(dir*120*slow).setFlipX(dir>0).play(m.getData("pre")+"-walk",true);return true}
    }
    if(!this.eliteTold&&adx<420){this.eliteTold=true;setMsg("菁英怪「"+e.name+"」！看到紅光先躲開或防禦，重擊和魔法可以打斷牠。")}
    if(e.wait>0||adx<e.near||adx>e.far||Math.abs(h.body.center.y-m.body.center.y)>150||this.quakeAir.has(m))return false;
    if(e.rush&&this.mode==="explore"&&DOORS.some(d=>Math.abs(d.x-h.x)<R.door))return false; /* 不在門前突襲正要進門的人 */
    if(e.move==="bolt"&&this.eliteBolts().length)return false;
    if(!this.canWarn(m,time))return false;
    const dir=Math.sign(dx)||1;
    e.act={stage:"wind",age:0,dir,x:m.x,y:m.y,hit:false};
    m.setVelocityX(0).setFlipX(dir>0).setTint(0xff8088);
    m.setData("telegraphUntil",time+e.wind);
    if(!this.foeAct?.(m,"wind")){m.play(m.getData("pre")+"-attack",true);m.anims.timeScale=.3}playCue("foe-warn",1.08);
    return true},
  eliteGround(m){return GROUND_Y-46-(m.body.center.y-m.y)},
  stepEliteAct(m,a,time,dt){
    const e=m.elite,R=ELITE_RULE,h=this.hero,fly=m.getData("fly");
    a.age+=dt;
    if(fly)m.setVelocity(0,0);else m.setVelocityX(0);
    if(a.stage==="rest"){if(!a.eased&&a.age>90){a.eased=true;this.foeAct?.(m,"rest")}if(a.age>=e.rest)this.endEliteAct(m,e.every);return}
    const floor=FoeLedge.floor(m),low=foot=>h.body.bottom>floor-foot&&(floor===GROUND_Y||h.body.bottom<floor+40); /* 跳起來就躲得過；站在石台上的打不到底下的人 */
    if(a.stage==="wind"){
      const open=a.age<e.wind-R.lock; /* 最後 0.2 秒方向與落點不再改 */
      if(open){a.dir=Math.sign(h.x-m.x)||a.dir;m.setFlipX(a.dir>0)}
      const k=1-Math.exp(-dt/110);
      if(e.move==="dash"){m.y+=(this.eliteGround(m)-m.y)*k;a.to=this.pullX(m,m.x+a.dir*R.dash)}
      else if(e.move==="dive"){m.y+=(a.y-50-m.y)*k;if(open||a.to===undefined)a.to=this.pullX(m,Phaser.Math.Clamp(h.x,m.x-e.far,m.x+e.far))}
      else if(e.move==="bolt"&&open)a.aim={x:h.x,y:h.body.center.y};
      this.warnElite(m,a,Math.min(1,a.age/e.wind));
      if(a.age<e.wind)return;
      a.age=0;a.x=m.x;a.y0=m.y;if(!this.foeAct?.(m,"go"))m.anims.timeScale=1.5;m.setData("telegraphUntil",0);m.clearTint();
      if(e.move==="slash"){
        const x=m.x+a.dir*78;
        this.fxDust(x,floor+2,1.5,.8);this.fxShake(130,.005);playCue("foe-blade");
        this.fxBurst(x,floor-20,{n:12,dir:a.dir>0?-.7:Math.PI+.7,spread:1.6,speed:[90,320],grav:420,colors:[0xffe2a0,0xffb84d,0xd2c4a0]});
        const d=(h.x-m.x)*a.dir;
        if(d>-24&&d<R.slash&&low(R.slashHigh))this.eliteHit(m,e.extra);
        if(m.elite.act===a)a.stage="rest";
      }else if(e.move==="bolt"){this.throwEliteBolt(m,a);playCue("foe-spell");a.stage="rest"}
      else{a.stage="go";playSfx("dash")}
      return}
    if(e.move==="dash"){
      m.x+=a.dir*Math.min(R.dashSpeed*dt/1000,Math.max(0,(a.to-m.x)*a.dir));
      if(time-(a.dust||0)>50){a.dust=time;this.fxDust(m.x-a.dir*26,GROUND_Y+2,.9,.5)}
      if(!a.hit&&Math.abs(h.x-m.x)<46&&low(R.dashHigh)){a.hit=true;this.eliteHit(m)}
      if((a.to-m.x)*a.dir<=.5){a.stage="rest";a.age=0}
    }else{
      const p=Math.min(1,a.age/R.dive),q=p*p;
      m.setPosition(a.x+(a.to-a.x)*q,a.y0+(this.eliteGround(m)-a.y0)*q);
      if(p<1)return;
      a.stage="rest";a.age=0;
      this.fxDust(m.x,GROUND_Y+2,1.7,.9);this.fxRing(m.x,GROUND_Y-10,0x9fd0ff,1.5);this.fxShake(140,.005);playSfx("land",{hard:true});
      if(Math.abs(h.x-m.x)<R.diveHalf&&low(R.diveHigh))this.eliteHit(m)}},
  /* 預警：地上的紅光就是會被打到的範圍，越接近出手越亮 */
  warnElite(m,a,p){
    const R=ELITE_RULE,g=this.eliteG||=this.add.graphics().setDepth(8.7),e=m.elite;
    this.eliteDrawn=true;
    if(e.move==="bolt"){
      const x=m.x+a.dir*30,y=m.body.center.y-6;
      [[0x5a22b8,.4,1],[0xa45cff,.65,.68],[0xf0dcff,.95,.36]].forEach(([c,al,k])=>g.fillStyle(c,al).fillCircle(x,y,(7+15*p)*k));
      if(a.aim){const ang=Math.atan2(a.aim.y-y,a.aim.x-x);g.lineStyle(2.5,0xff6a7c,.35+.5*p);
        for(let d=26;d<360;d+=30)g.lineBetween(x+Math.cos(ang)*d,y+Math.sin(ang)*d,x+Math.cos(ang)*(d+15),y+Math.sin(ang)*(d+15))}
      return}
    if(e.move==="dive"){
      dangerSpot(g,a.to,GROUND_Y+2,R.diveHalf,24,p);
      g.lineStyle(2,0xff8090,.25+.4*p).lineBetween(m.x,m.y,a.to,GROUND_Y);
      return}
    const slash=e.move==="slash",from=m.x-a.dir*(slash?24:46),end=slash?m.x+a.dir*R.slash:a.to+a.dir*46,high=slash?R.slashHigh:R.dashHigh,x0=Math.min(from,end),w=Math.abs(end-from); /* 身後那一小截也打得到，一起畫 */
    dangerBand(g,x0,FoeLedge.floor(m)-high,w,high+4,.3+.7*p);
    if(e.move==="dash")dangerArrows(g,m.x+a.dir*54,end-a.dir*20,a.dir,GROUND_Y-40,{gap:62,size:11,k:.5+.5*p})},
  throwEliteBolt(m,a){
    const x=m.x+a.dir*34,y=m.body.center.y-6,ang=Math.atan2((a.aim?.y??y)-y,(a.aim?.x??x+a.dir)-x),right=Math.cos(ang)>0,l=this.makeBolt(x,y,false,right?1:-1);
    l.isBossLetter=true;l.eliteBolt=true;l.dmg=this.foeDmg(m.elite.dmg); /* 和信使的信件走同一套：不擋法球、打得碎 */
    this.physics.add.existing(l);this.letters.add(l);
    l.body.setAllowGravity(false);this.boltBody(l,30,24);
    l.body.setVelocity(Math.cos(ang)*ELITE_RULE.bolt,Math.sin(ang)*ELITE_RULE.bolt);
    l.setRotation(right?ang:ang-Math.PI);
    this.fxRing(x,y,0xc07bff,.9);
    this.time.delayedCall(2600,()=>l.active&&this.destroyLetter(l))}
};
