/* 十三種新怪共用的場景方法（MORE_SCENE，併入 BattleScene）：生成、移動、判定、投射物、特效。每一種怪的打法在 foes-more.js。 */
"use strict";
/* ===== 接上 BattleScene ===== */
const MORE_SCENE={
  moreFoeInit(){this.foeShots=[];this.foeShotRoom=null;this.moreTold=new Set()},
  /* 生出來的當下：高度、掛牆、泡水、菁英數值 */
  initMoreFoe(m,opt={}){
    const def=MORE_FOES[m.getData("kind")];if(!def)return;
    const kind=m.getData("kind"),elite=!!m.elite,k=elite?ELITE_RULE.size:1,small=!!opt.small;
    const tall=def.height*k*(small?.62:1),S=m.more={def,a:null,home:m.x,phase:(m.getData("spawnIdx")||0)*1.9,opt,
      foot:tall/2,bw:def.body[0]*k*(small?.62:1),bh:def.body[1]*k*(small?.62:1),sight:MORE_FOE_RULE.sight,small,floor:GROUND_Y};
    if(small){m.setScale(m.scaleX*.62,m.scaleY*.62)}
    m.setData({opt,barDY:tall/2+14});
    const floorTop=opt.top;
    const rest=y=>{this.moreWarp(m,m.x,y);m.setData("baseY",y)};
    const still=()=>{m.body.setAllowGravity(false);m.body.checkCollision.down=false};
    if(def.fly){
      S.hover=floorTop??(kind==="snakehead"?GROUND_Y-116:GROUND_Y-118);
      still();rest(S.hover);
      if(kind==="ghost"){m.setData("noclip",true);m.body.checkCollision.none=true;m.body.setCollideWorldBounds(false)}
    }else if(kind==="portrait"){
      S.hy=(floorTop??GROUND_Y-28)-tall/2;S.floor=floorTop??GROUND_Y;
      still();rest(S.hy);m.setData("noclip",true);
    }else if(kind==="spider"&&!small){
      S.hang=true;S.hy=floorTop??132;still();rest(S.hy);
      const g=S.thread=this.add.graphics().setDepth(8.6);m.once("destroy",()=>g.destroy());
    }else if(kind==="merman"&&this.moreInGap(m.x)){
      S.pit=true;still();m.body.setCollideWorldBounds(false);rest(GROUND_Y+26-tall/2+24);
      m.setData({untouchable:true,noclip:true});m.setAlpha(0);
    }else if(floorTop!==undefined){
      this.moreLand(m,floorTop);rest(floorTop-S.foot);
    }else{
      rest(GROUND_Y-S.foot-2);
    }
    if(small){
      m.setData({hp:1,maxhp:1,noReward:true,noRespawn:true,spawnIdx:undefined,untouchable:true,lockUntil:this.time.now+380,appearUntil:0});
      S.born=this.time.now;
    }
  },
  moreDmg(m){const S=m.more;return this.foeDmg(S.small?5:m.elite?Math.max(m.elite.dmg,Math.round(S.def.dmg*1.2)):S.def.dmg)},
  /* ---- 每幀 ---- */
  stepMoreFoe(m,time,dt,slow){
    this.moreLoud=foeWarns(m); /* 紅色預警只給菁英（danger.js） */
    const S=m.more;
    if(S.born&&time-S.born>=380){S.born=0;m.setData("untouchable",false)}
    const sh=m.getData("shadow");
    if(sh){
      sh.y=(S.perch?S.perch.top:GROUND_Y)+6;
      sh.setAlpha(S.pit||S.hang||S.def===MORE_FOES.portrait&&!S.free?0:m.alpha*(S.def.fly?.25:.42));
    }
    if(m.elite?.ring){m.elite.ring.y=(S.perch?S.perch.top:GROUND_Y)+3;if(S.pit)m.elite.ring.setVisible(false)}
    if(S.pit||m.getData("untouchable")&&m.alpha<.5){m.getData("hpBg")?.setVisible(false);m.getData("hpFill")?.setVisible(false)}
    if(this.quakeAir.has(m)){S.a=null;S.arc=null;m.setData("telegraphUntil",0);return} /* 被地裂拋起來：招式作廢 */
    const air=S.def.fly||S.perch||S.hang||S.pit||S.arc||S.def===MORE_FOES.portrait;
    if(!air&&!m.body.allowGravity)m.body.setAllowGravity(true); /* 拋完、躍完要落得回地上 */
    if(air&&m.body.allowGravity)m.body.setAllowGravity(false);
    if(S.perch&&!S.arc){ /* 站在石台上：貼著台面，不掉下去 */
      m.body.setVelocityY(0);m.y=S.perch.top-S.foot;m.x=Phaser.Math.Clamp(m.x,S.perch.x1+S.bw/2,S.perch.x2-S.bw/2);
    }
    if(this.physics.world.isPaused)return this.moreRedraw(m,S);
    if(this.stepFlinch(m,dt*slow))return; /* 撲到一半被打下來（flinch.js） */
    if(time<m.getData("lockUntil"))return this.moreRedraw(m,S);
    if(!S.perch&&!S.hang&&!S.pit&&!S.arc&&!S.def.fly&&S.def!==MORE_FOES.portrait&&m.body.blocked.down)S.floor=m.body.bottom;
    this.moreGreet(m,S);
    if(S.a)S.a.age+=dt*slow;
    MORE_STEP[m.getData("kind")](this,m,S,time,dt*slow,slow);
  },
  /* 停格、挨打的那幾幀招式不往前走，但預警要留在畫面上 */
  moreRedraw(m,S){
    if(S.hang)this.moreThread(m,S,m.y-S.def.height*.42);
    this.moreLoud=foeWarns(m);
    if(S.a?.stage!=="wind"||!this.moreLoud&&!S.hang)return;
    const p=Math.min(1,S.a.age/600);
    this.moreSpot(m.x,(S.perch?S.perch.top:GROUND_Y)+2,44,p);
  },
  moreGreet(m,S){
    const kind=m.getData("kind");
    if(this.moreTold.has(kind)||kind==="mimic"&&!S.awake||Math.abs(this.hero.x-m.x)>430||!this.moreInView(m))return;
    this.moreTold.add(kind);
    setMsg((m.elite?"菁英怪「"+m.elite.name+"」！":"")+S.def.hint,true);
  },
  moreWake(m,dir){
    const S=m.more;S.awake=true;m.x=S.home;
    this.moreWind(m,dir,{first:true,to:this.moreClamp(m,m.x+dir*70)},.9);
  },
  /* ---- 招式階段 ---- */
  foeWinding(m){
    if(m.getData("dead"))return false;
    return m.more?.a?.stage==="wind"||m.stoneAct?.stage==="wind"||m.elite?.act?.stage==="wind"||this.time.now<(m.getData("telegraphUntil")||0);
  },
  /* 可以開始預備：冷卻好了、在畫面裡、全場預備中的不到兩隻 */
  moreReady(m,time,pad=0,cool){
    if(time<(m.getData("lastAtk")||0)||!this.moreInView(m,pad)||this.dead||cool!==undefined&&time<cool)return false;
    let n=0;for(const o of this.mobs.getChildren())if(o!==m&&this.foeWinding(o))n++;
    return n<this.warnMost(); /* v97 中間難度＝MORE_FOE_RULE.wind */
  },
  moreWind(m,dir,extra,pitch){
    const S=m.more;S.a={stage:"wind",age:0,dir,hit:false,...extra};
    this.moreFace(m,dir);m.setVelocityX(0);
    m.setData("telegraphUntil",this.time.now+500);
    this.moreSound("foe-warn",pitch||1);
  },
  moreGo(m){const a=m.more.a;a.stage="go";a.age=0;m.setData("telegraphUntil",0)},
  moreRest(m,len){const S=m.more,a=S.a;S.arc=null;S.restLen=len;S.a={stage:"rest",age:0,len,dir:a?.dir||1};m.setData("telegraphUntil",0);if(m.body.enable)m.setVelocityX(0)},
  moreDone(m,time,delay){const rest=m.more.restLen||0;m.more.restLen=0;m.more.a=null;m.more.arc=null;m.setData("lastAtk",time+this.foeCool(rest,m.elite?delay*.6:delay))},
  moreSound(name,rate){playCue(name,rate)},
  /* ---- 姿勢 ---- */
  moreFace(m,dir){if(dir)m.setFlipX(dir<0)},
  morePose(m,name){
    if(m.more.shown===name&&!m.anims.isPlaying)return;
    const i=m.more.def.names.indexOf(name);
    if(i<0||!m.texture.has("p"+i))return;
    if(m.anims.isPlaying)m.anims.stop();
    m.setFrame("p"+i,false,false);m.more.shown=name;
  },
  moreCycle(m,time,ms){
    const list=m.more.def.pose.walk;
    this.morePose(m,list[Math.floor((time+m.more.phase*200)/ms)%list.length]);
  },
  /* ---- 站位 ---- */
  moreInView(m,pad=0){const v=this.cameras.main.worldView;return !v.width||m.x>v.x+pad&&m.x<v.right-pad},
  /* 主角和牠差不多同一層才打得到 */
  moreLevel(m,d){return Math.abs(this.hero.body.bottom-m.more.floor)<d},
  moreInGap(x){
    const q=this.quest;if(q?.overGap)return !!q.overGap(x);
    return !this.openField&&x>DEMO.bridgeGap[0]&&x<DEMO.bridgeGap[1];
  },
  /* 這隻怪可以走到哪：石台上就那座台；地面怪不進缺口、不穿牆 */
  moreSpan(m){
    const S=m.more,half=S.bw/2;
    if(S.perch)return [S.perch.x1+half,S.perch.x2-half];
    let lo=(this.worldL||0)+half,hi=this.worldW-half;
    if(S.def.fly)return [lo,hi];
    const q=this.quest;
    if(q?.groundSpan){
      const [a,b]=q.groundSpan(m.x);
      if(b>a){lo=Math.max(lo,a+half);hi=Math.min(hi,b-half)}
    }else if(!this.openField){
      const [a,b]=DEMO.bridgeGap;
      if(m.x<=a)hi=Math.min(hi,a-half);else if(m.x>=b)lo=Math.max(lo,b+half);
    }
    return lo<=hi?[lo,hi]:[m.x,m.x];
  },
  moreClamp(m,x){
    const [lo,hi]=this.moreSpan(m),v=Phaser.Math.Clamp(x,lo,hi);
    return m.more.def===MORE_FOES.ghost?v:this.fenceClamp(m.x,v,m.more.floor);
  },
  moreWalk(m,dir,speed){
    const [lo,hi]=this.moreSpan(m);
    if(dir>0&&m.x>=hi-1||dir<0&&m.x<=lo+1){m.setVelocityX(0);return false}
    m.setVelocityX(dir*speed);return true;
  },
  /* 同一側、差不多高、排在前面的同伴佔了多少位置。距離相近時照固定順序，不會互相搶位抖動 */
  moreLine(m){
    const h=this.hero,side=Math.sign(m.x-h.x)||1,gap=Math.abs(m.x-h.x);let n=0;
    for(const o of this.mobs.getChildren()){
      if(o===m||!o.body||o.getData("dead")||o.more?.hang||o.more?.pit||(Math.sign(o.x-h.x)||1)!==side||Math.abs(o.y-m.y)>90)continue;
      const d=Math.abs(o.x-h.x)-gap;
      if(!o.more?d<70:Math.abs(d)<70?o.more.phase<m.more.phase||o.more.phase===m.more.phase&&d<0:d<0)n++; /* 骷髏那類不會讓位，由新怪讓 */
    }
    return Math.min(n,3)*Math.min(64,m.more.bw*.85);
  },
  /* 同時只有一隻可以擠上去，其他的繼續排，才不會一起疊在主角身上 */
  morePushing(m,time){return this.mobs.getChildren().some(o=>o!==m&&o.more&&!o.getData("dead")&&time-o.more.pushAt<300)},
  /* 一般地面怪：看得到就靠近（停在 near），太遠就在原地附近走動 */
  moreChase(m,time,slow,{near,speed,frame}){
    const S=m.more,h=this.hero,dx=h.x-m.x,gap=Math.abs(dx),leash=m.elite?ELITE_RULE.leash:140;
    let move=0,v=speed;
    if(gap<S.sight&&(!m.elite||Math.abs(m.x-S.home)<leash)&&Math.abs(h.body.bottom-S.floor)<200){
      let line=this.moreLine(m);
      /* 前面有同伴就排在牠後面，不疊成一團；排了 2.6 秒還輪不到就擠上去出手 */
      if(!(time-S.chaseAt<300)||!line&&gap<=near+12)S.lineAt=time;S.chaseAt=time; /* 剛開始追、或真的站到最前面，才重新計時；前面暫時空出來不算 */
      if(line&&time-S.lineAt>2600&&!this.morePushing(m,time)){S.pushAt=time;line=0}
      const stop=near+line;
      move=gap>stop?Math.sign(dx):line&&gap<stop-34?-Math.sign(dx):0;if(gap<stop)v=speed*.7;this.moreFace(m,Math.sign(dx));
    }else{
      if(m.x<S.home-110)S.walk=1;else if(m.x>S.home+110)S.walk=-1;
      move=S.walk||(S.walk=S.phase%2<1?1:-1);v=speed*.42;this.moreFace(m,move);
    }
    if(move&&this.moreWalk(m,move,v*slow))this.moreCycle(m,time,frame);
    else{if(!move)m.setVelocityX(0);else S.walk=-move;this.morePose(m,S.def.pose.idle[0])}
  },
  /* 飛行怪朝一個點靠過去 */
  moreSteer(m,x,y,speed,dt){
    const dx=x-m.x,dy=y-m.y,len=Math.hypot(dx,dy);
    if(len<3){m.setVelocity(0,0);return}
    const v=Math.min(speed,len*6);
    m.setVelocity(dx/len*v,dy/len*v);
  },
  /* 拋物線：floor 是起落的地面（台面） */
  moreLeap(m,to,floor,height,ms){
    const S=m.more;S.arc={x0:m.x,y0:m.y,x1:to,y1:floor-S.foot,h:height,ms,t:0,floor};
    m.body.setAllowGravity(false);m.setVelocity(0,0);
  },
  moreArc(m,dt){
    const S=m.more,c=S.arc;if(!c)return 1;
    c.t+=dt;const p=Math.min(1,c.t/c.ms);
    m.setVelocity(0,0);m.setPosition(c.x0+(c.x1-c.x0)*p,c.y0+(c.y1-c.y0)*p-4*c.h*p*(1-p));
    if(p>=1){
      S.arc=null;S.floor=c.floor;this.moreWarp(m,m.x,c.y1);
      if(!S.perch&&!S.def.fly){m.body.setAllowGravity(true);m.body.checkCollision.down=true;m.body.setCollideWorldBounds(true);m.setData("noclip",false)}
    }
    return p;
  },
  /* 直接搬位置。不用 body.reset：它在更新途中呼叫，畫面後處理會把怪再推走一次 */
  moreWarp(m,x,y){
    m.setPosition(x,y);const b=m.body;
    b.updateFromGameObject();b.prev.copy(b.position);b.prevFrame?.copy(b.position);b.velocity.set(0,0);
  },
  /* 躍出水面落在哪：往主角那邊的實地 */
  moreLanding(m,hx){
    const g=this.quest?.openGaps?.().find(g=>m.x>g.from&&m.x<g.to),half=m.more.bw/2+28;
    if(g){const right=hx>=(g.from+g.to)/2;return Phaser.Math.Clamp(right?g.to+Math.min(150,Math.max(half,hx-g.to)):g.from-Math.min(150,Math.max(half,g.from-hx)),(this.worldL||0)+half,this.worldW-half)}
    return Phaser.Math.Clamp(hx,(this.worldL||0)+half,this.worldW-half);
  },
  /* 某個位置往下第一個站得住的台面 */
  moreFloorUnder(x,y){
    let floor=GROUND_Y;
    for(const p of this.ledges||[])if(x>p.x1&&x<p.x2&&p.top>y+20&&p.top<floor)floor=p.top;
    return floor;
  },
  moreFoot(x,bottom){
    const p=(this.ledges||[]).find(p=>x>p.x1&&x<p.x2&&Math.abs(bottom-p.top)<40);
    return p?p.top:GROUND_Y;
  },
  /* 站上台面（或回到地面） */
  moreLand(m,top){
    const S=m.more;S.hang=false;S.floor=top;
    if(top<GROUND_Y-8){
      const p=(this.ledges||[]).find(p=>Math.abs(p.top-top)<6&&m.x>p.x1-8&&m.x<p.x2+8);
      S.perch=p?{top:p.top,x1:p.x1,x2:p.x2}:{top,x1:m.x-90,x2:m.x+90};
      m.body.setAllowGravity(false);m.body.checkCollision.down=false;
    }else{
      S.perch=null;m.body.setAllowGravity(true);m.body.checkCollision.down=true;
    }
    m.setData("baseY",top-S.foot);S.thread?.clear();
  },
  /* ---- 打到人 ---- */
  moreTouch(l,r,t,b){const h=this.heroHurtBox();return h.right>l&&h.left<r&&h.bottom>t&&h.top<b},
  moreStrike(m,a,l,r,t,b){
    if(a.hit||!this.moreTouch(l,r,t,b))return false;
    a.hit=true;this.readDashInput();this.hurtHero(this.moreDmg(m),m.x);return true;
  },
  moreStrikeBody(m,a,pad){
    const S=m.more,b=m.y+S.foot;
    return this.moreStrike(m,a,m.x-S.bw/2-pad,m.x+S.bw/2+pad,b-S.bh,b+4);
  },
  /* 身體加上往前伸出去的爪子、舌頭 */
  moreStrikeAhead(m,a,pad,reach){
    const S=m.more,b=m.y+S.foot,back=S.bw/2+pad,front=Math.max(back,reach*this.moreSize(m));
    return this.moreStrike(m,a,m.x-(a.dir>0?back:front),m.x+(a.dir>0?front:back),b-S.bh,b+4);
  },
  /* 這一隻比一般體型大多少（菁英、小墨水怪） */
  moreSize(m){return m.more.foot*2/m.more.def.height},
  /* ---- 預警（紅色＝會打到的地方，越接近出手越深）。只有菁英畫紅色；一般小怪從上面掉下來時，地上只有影子 ---- */
  moreG(){this.eliteDrawn=true;return this.eliteG||=this.add.graphics().setDepth(8.7)},
  moreBand(x0,x1,floor,p,high=10){
    if(!this.moreLoud)return;
    const g=this.moreG(),w=Math.abs(x1-x0),l=Math.min(x0,x1);
    dangerBand(g,l,floor-Math.max(high,10),w,Math.max(high,10)+1,.15+.75*p);
  },
  moreSpot(x,y,rx,p){
    const g=this.moreG();
    if(!this.moreLoud){g.fillStyle(0x05060f,.16+.34*p).fillEllipse(x,y,rx*(1.1+.7*p),12+6*p);return}
    dangerSpot(g,x,y,rx,20,p);
  },
  moreAim(x0,y0,x1,y1,p){
    if(!this.moreLoud)return;
    const g=this.moreG(),len=Math.hypot(x1-x0,y1-y0),ux=(x1-x0)/(len||1),uy=(y1-y0)/(len||1);
    g.lineStyle(2.5,0xff6a7c,.3+.55*p);
    for(let d=8;d<len;d+=30)g.lineBetween(x0+ux*d,y0+uy*d,x0+ux*Math.min(len,d+15),y0+uy*Math.min(len,d+15));
  },
  moreRing(x,y,r,p){
    if(!this.moreLoud)return;
    const g=this.moreG();
    g.fillStyle(0xff2d45,.08+.16*p).fillCircle(x,y,r);g.lineStyle(3,0xffd0d6,.45+.5*p).strokeCircle(x,y,r);
    g.lineStyle(2,0xff8090,.5).strokeCircle(x,y,r*p);
  },
  moreGlow(x,y,p){
    const g=this.moreG();
    for(const [rx,al] of [[62,.14],[44,.24],[24,.45]])g.fillStyle(0x5fc8ff,al*(.4+.6*p)).fillEllipse(x,y,rx*2,rx*.5);
    g.lineStyle(2,0xd8f4ff,.4+.55*p).strokeEllipse(x,y,100-32*p,26-8*p);
    for(let i=0;i<3;i++)g.fillStyle(0xd8f4ff,.3+.5*p).fillCircle(x-22+i*22,y-14-p*(20+i*9),3);
  },
  moreBubbles(x,y,age){
    const g=this.moreG();
    for(let i=0;i<5;i++){const k=(age/520+i*.2)%1,r=3+i%3*2;
      g.lineStyle(2,0xd8f4ff,.9*(1-k*.6)).strokeCircle(x+(i-2)*9,y-k*30,r);g.fillStyle(0x6fd0ff,.35).fillCircle(x+(i-2)*9,y-k*30,r)}
  },
  moreThread(m,S,to){
    const g=S.thread;if(!g?.active)return;
    g.clear();if(!S.hang)return;
    /* 絲從頭上那塊石台底下（沒有就從房頂）垂下來；有樓層的房間，房頂在 0 以上 */
    const from=S.threadTop??=(this.ledges||[]).reduce((y,p)=>S.home>p.x1&&S.home<p.x2&&p.top<S.hy-30&&p.top+20>y?p.top+20:y,-(this.quest?.data?.rise||0));
    g.lineStyle(2,0xdfe6ff,.75).lineBetween(S.home,from,m.x,to);
  },
  /* ---- 受擊與倒下 ---- */
  moreFoeHit(m,face,hit){
    const S=m.more;if(!S)return 1;
    const kind=m.getData("kind"),a=S.a,ultimate=hit?.ultimate||hit?.quake||hit?.starWave!==undefined;
    if(kind==="clockwork"){
      if(a?.stall)return 1.5;
      const front=(hit?.originX??this.hero.x)-m.x;
      if((Math.abs(front)<2?-face:Math.sign(front))!==(m.flipX?-1:1))return 1;
      return ultimate?1:.5;
    }
    if(kind==="mimic"){
      if(!S.awake){ /* 先下手：多 1.5 倍、必掉碎片 */
        S.awake=true;S.ambushed=true;m.x=S.home;
        S.a={stage:"rest",age:0,len:600,dir:Math.sign(this.hero.x-m.x)||1,startle:true};
        this.floatText(m.x,m.y-S.def.height*.62,"識破！","#fff2c4",24);
        return 1.5;
      }
      return a?.startle?1.5:1;
    }
    return 1;
  },
  moreFoeDied(m){
    const M=m.more;if(!M)return;
    this.clearFoeShots(m);M.a=null;M.arc=null;M.thread?.clear();
    m.setData("telegraphUntil",0);m.setAlpha(1);
    if(!M.pit&&!M.def.fly&&!M.perch&&M.def!==MORE_FOES.portrait)m.body.setAllowGravity(true);
    this.morePose(m,"fall");
    if(M.ambushed){ /* 識破寶箱怪：多一片鍛造碎片（S＝存檔） */
      M.ambushed=false;const n=Temper.scrapMul();S.loot.scraps+=n;save();
      this.floatText(m.x,m.y-90,"鍛造碎片 +"+n,"#ffe694",22);
    }
    if(m.getData("kind")==="inkslime"&&!M.small)this.splitSlime(m);
  },
  splitSlime(m){
    const S=m.more,y=S.floor<GROUND_Y-8?S.floor:undefined;
    for(const side of [-1,1]){
      const x=Phaser.Math.Clamp(m.x+side*30,(this.worldL||0)+40,this.worldW-40);
      this.spawnMobs([[this.moreInGap(x)?m.x:x,"inkslime",false,{small:true,top:y}]]);
      const kid=this.mobs.getChildren().at(-1);
      if(!kid?.more)continue;
      kid.setData("stayOnGround",m.getData("stayOnGround"));
      if(!kid.more.perch)kid.setVelocity(side*130,-230);
    }
    this.fxBurst(m.x,m.body.center.y,{n:18,speed:[80,260],grav:420,colors:[0x3b1a6e,0x6a3fc0,0x1a1030],blend:"NORMAL",ttl:[260,520]});
  },
  /* 主角倒下：投射物全清，每隻回到沒在出招的樣子 */
  clearMoreFoes(){
    this.clearFoeShots();
    for(const m of this.mobs?.getChildren()||[]){
      const S=m.more;if(!S||m.getData("dead"))continue;
      S.a=null;m.setData("telegraphUntil",0);
      if(S.arc){S.arc=null;this.moreWarp(m,m.x,S.floor-S.foot)}
      if(!S.pit){m.setData("untouchable",false);m.setAlpha(1)}
      if(m.getData("kind")==="ghost")m.setData("untouchable",false);
    }
  },
  /* ---- 投射物：箭、水彈、衝擊波。擋得下、衝刺穿得過，換房就清掉 ---- */
  spawnFoeShot(o){
    if(this.foeShots.length>=MORE_FOE_RULE.shots)return null;
    if(!this.foeShots.length)this.foeShotRoom=this.quest||null;
    const g=this.add.graphics().setDepth(11).setPosition(o.x,o.y),side=Math.sign(o.vx)||1;
    if(o.kind==="arrow"){
      g.fillStyle(0x1a1008,1).fillRect(-22,-3,40,6);g.fillStyle(0xd9b36a,1).fillRect(-20,-1.5,38,3);
      g.fillStyle(0xf4f0e4,1).fillTriangle(side*26,0,side*13,-7,side*13,7);
      g.fillStyle(0xc0504a,1).fillTriangle(-side*22,0,-side*31,-7,-side*16,0).fillTriangle(-side*22,0,-side*31,7,-side*16,0);
    }else if(o.kind==="bubble"){
      g.fillStyle(0x2b6ca8,.9).fillCircle(0,0,11);g.fillStyle(0x6fd0ff,.95).fillCircle(0,0,8);g.fillStyle(0xffffff,.95).fillCircle(-3,-3,3);
      g.lineStyle(1.5,0xd8f4ff,.8).strokeCircle(0,0,11);
    }else{
      g.fillStyle(0x3a2a1c,.95).fillTriangle(-22,17,-2,-17,22,17);g.fillStyle(0xd8b27a,.95).fillTriangle(-14,17,-1,-8,14,17);
      g.fillStyle(0xffe2a0,.95).fillTriangle(-6,17,side*3,0,8,17);
    }
    const shot={...o,g,moved:0};this.foeShots.push(shot);return shot;
  },
  stepFoeShots(time,dt){
    const list=this.foeShots;if(!list?.length)return;
    if((this.quest||null)!==this.foeShotRoom||this.dead||this.ended){this.clearFoeShots();return}
    if(this.physics.world.isPaused)return;
    const h=this.heroHurtBox(),walls=this.quest?.walls||[];
    this.foeShots=list.filter(p=>{
      const sx=p.vx*dt/1000,sy=p.vy*dt/1000,x0=p.x;
      p.x+=sx;p.y+=sy;p.moved+=Math.hypot(sx,sy);
      const drop=()=>{p.g.destroy();return false};
      if(p.moved>p.range||p.x<(this.worldL||0)-30||p.x>this.worldW+30||p.y>GROUND_Y+20)return drop();
      if(walls.some(w=>w.solid&&w.on()&&Math.abs(p.x-w.x)<w.half+p.hw))return drop();
      if(p.kind==="wave"&&this.moreInGap(p.x))return drop();
      p.g.setPosition(p.x,p.y);
      if(h.right<Math.min(x0,p.x)-p.hw||h.left>Math.max(x0,p.x)+p.hw||h.bottom<p.y-p.hh||h.top>p.y+p.hh)return true;
      this.readDashInput();
      const guard=this.dash?.hold==="guard"&&this.holdActive(this.time.now);
      if(!guard&&(this.time.now<this.invulnUntil||this.wolfSafe()))return true; /* 衝刺無敵：穿過去 */
      this.fxSpark(p.x,p.y,.7,p.kind==="bubble"?0x9fdcff:0xffd76a,.5);
      this.hurtHero(p.dmg,p.x-Math.sign(p.vx)*30);
      return drop();
    });
  },
  /* 不給 owner＝全部清掉 */
  clearFoeShots(owner){
    if(!this.foeShots)return;
    this.foeShots=this.foeShots.filter(p=>{if(owner&&p.owner!==owner)return true;p.g.destroy();return false});
  }
};
if(typeof BattleScene!=="undefined"&&BattleScene)Object.assign(BattleScene.prototype,MORE_SCENE);
