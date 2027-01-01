"use strict";
/* v94 十三種新怪（T-27）。每種有自己的身體姿勢與打法：預備（地上畫出會打到的地方＋預警聲）→出手→可以反擊的空檔。
   放在房間資料裡照舊寫 [x,種類,菁英]，要指定高度時加第四個：[x,"archer",false,{top:256}]（石台面／天花板／畫框下緣）。
   圖集格子順序就是 names；圖一律朝右。 */
const MORE_FOE_RULE={wind:2,shots:12,leash:300,sight:520,speedUp:1};
/* 出手那一格圖上的位置（畫面像素，從身體中心往面向的方向量；菁英照體型放大）。換圖要跟著量，判定與預警都用這裡 */
const MORE_FOE_REACH={
  claw:66,            /* 魚人撲擊的爪 */
  mouth:[78,-38],     /* 魚人張嘴：水彈從這裡出去 */
  sac:[64,18],        /* 魚人鼓起的喉囊：預備時冒泡 */
  tongue:84,          /* 寶箱怪伸出的舌頭 */
  nib:140,nibHigh:88, /* 羽筆騎士突刺的筆尖（往前、離地） */
  stuck:90            /* 刺空後筆尖插在地上的位置 */
};
const MORE_FOES={
  hound:{name:"骸骨獵犬",height:92,body:[92,58],hp:34,dmg:9,speed:200,css:"#ffd38a",color:0xffb84d,xp:[3,11],loot:"skeleton",
    names:["stand","run1","run2","crouch","leap","skid","hurt","fall"],
    pose:{walk:["run1","run2"],idle:["stand"],wind:["crouch"],go:["leap"],rest:["skid"]},
    hint:"骸骨獵犬伏低就是要撲了。往後退或跳過去，牠落地打滑時再打。"},
  archer:{name:"骷髏弩手",height:128,body:[46,98],hp:32,dmg:8,speed:70,css:"#ffd38a",color:0xffb84d,xp:[3,11],loot:"skeleton",
    names:["idle","walk1","walk2","aim","fired","crank","hurt","fall"],
    pose:{walk:["walk1","idle","walk2","idle"],idle:["idle"],wind:["aim"],go:["fired"],rest:["crank"]},
    hint:"弩手跪下瞄準時，跳過箭或舉起武器擋下，趁牠上弦時衝上去。"},
  merman:{name:"水道魚人",height:126,body:[56,100],hp:42,dmg:9,speed:62,css:"#a8e8ff",color:0x6fd0ff,xp:[4,13],loot:"gargoyle",
    names:["idle","walk1","walk2","swell","spit","jump","hurt","fall"],
    pose:{walk:["walk1","idle","walk2","idle"],idle:["idle"],wind:["swell"],go:["spit"],rest:["idle"]},
    hint:"魚人嘴巴鼓起來就要吐水彈。後退或跳開，吐完牠會喘一下。"},
  raven:{name:"送信烏鴉",height:78,body:[58,46],hp:22,dmg:8,speed:170,fly:true,css:"#c9d4ff",color:0x8fb0ff,xp:[2,9],loot:"imp",
    names:["up","mid","down","perch","ready","dive","hurt","fall"],
    pose:{walk:["up","mid","down","mid"],idle:["mid"],wind:["ready"],go:["dive"],rest:["perch"]},
    hint:"烏鴉盯住你就會斜斜俯衝。閃開以後，趁牠停在地上時打。"},
  ghost:{name:"提燈幽魂",height:118,body:[52,96],hp:36,dmg:9,speed:62,fly:true,css:"#a8d8ff",color:0x7fd0ff,xp:[4,13],loot:"grimoire",
    names:["float","left","right","hide","raise","lunge","hurt","fall"],
    pose:{walk:["float","left","float","right"],idle:["float"],wind:["hide"],go:["lunge"],rest:["float"]},
    hint:"幽魂遮住臉就會消失。看到地上有藍光，快離開那裡。"},
  spider:{name:"礦坑蜘蛛",height:86,body:[84,56],hp:40,dmg:10,speed:105,css:"#e2c2ff",color:0xc07bff,xp:[4,13],loot:"gargoyle",
    names:["idle","walk1","walk2","hang","rear","stab","hurt","fall"],
    pose:{walk:["walk1","idle","walk2","idle"],idle:["idle"],wind:["rear"],go:["stab"],rest:["idle"]},
    hint:"頭上垂著絲線就先停一步，蜘蛛會掉下來。"},
  clockwork:{name:"發條衛兵",height:146,body:[68,116],hp:70,dmg:13,speed:40,css:"#ffcfaa",color:0xf6a266,xp:[6,18],loot:"skeleton",
    names:["idle","walk1","walk2","wind","punch","spent","hurt","fall"],
    pose:{walk:["walk1","idle","walk2","idle"],idle:["idle"],wind:["wind"],go:["punch"],rest:["idle"]},
    hint:"發條衛兵正面很硬。打完兩拳發條會停住，這時用力打。"},
  mimic:{name:"寶箱怪",height:96,body:[86,80],hp:48,dmg:12,speed:110,css:"#ffb0a4",color:0xff6a5a,xp:[5,16],loot:"grimoire",
    names:["shut","peek","hop","open","wind","bite","hurt","fall"],
    pose:{walk:["hop","open"],idle:["shut"],wind:["wind"],go:["bite"],rest:["open"]},
    hint:"寶箱怪！真的寶箱不會抖，看到會抖的就先敲它。"},
  inkslime:{name:"墨水怪",height:84,body:[72,58],hp:40,dmg:8,speed:58,css:"#d6b8ff",color:0xa45cff,xp:[4,13],loot:"grimoire",
    names:["dome","flat","tall","crouch","leap","splat","hurt","fall"],
    pose:{walk:["dome","flat","dome","tall"],idle:["dome"],wind:["crouch"],go:["leap"],rest:["splat"]},
    hint:"墨水怪蹲低就要撲過來。打倒以後，牠會分成兩隻小的。"},
  quill:{name:"羽筆騎士",height:142,body:[52,112],hp:56,dmg:12,speed:72,css:"#c9d4ff",color:0x8fb0ff,xp:[6,17],loot:"skeleton",
    names:["idle","walk1","walk2","draw","thrust","stuck","hurt","fall"],
    pose:{walk:["walk1","idle","walk2","idle"],idle:["idle"],wind:["draw"],go:["thrust"],rest:["idle"]},
    hint:"羽筆騎士拉開弓步就要突刺。跳過去，趁筆尖卡在地上時反擊。"},
  snakehead:{name:"石蛇首",height:72,body:[54,52],hp:18,dmg:8,speed:96,fly:true,css:"#ffe2a0",color:0xd8b27a,xp:[5,9],loot:"imp",
    names:["float","curl1","curl2","glow","scream","spin","hurt","fall"],
    pose:{walk:["float","curl1","float","curl2"],idle:["float"],wind:["glow"],go:["scream"],rest:["spin"]},
    hint:"石蛇首飛到低處時打。眼睛亮起來就退開。"},
  rubble:{name:"碎石魔像",height:162,body:[92,128],hp:90,dmg:14,speed:32,css:"#ffcfaa",color:0xf6a266,xp:[8,22],loot:"gargoyle",
    names:["idle","walk1","walk2","raise","slam","guard","hurt","fall"],
    pose:{walk:["walk1","idle","walk2","idle"],idle:["idle"],wind:["raise"],go:["slam"],rest:["guard"]},
    hint:"碎石魔像砸地會震出衝擊波。跳過去，趁牠停住時打。"},
  portrait:{name:"畫中人",height:128,body:[72,108],hp:44,dmg:11,speed:56,css:"#ffd0d6",color:0xff7f9f,xp:[6,15],loot:"grimoire",
    names:["still","left","right","lean","grab","slump","hurt","fall"],
    pose:{walk:["still"],idle:["still"],wind:["lean"],go:["grab"],rest:["still"]},
    hint:"會眨眼的畫要小心。躲開它伸出的手，抓空時反擊。"}
};
/* 每種怪的圖固定是 assets/hd94/foes/foe-<代號>-s.webp（4 欄、8 格、朝右）。
   裝好的圖和它的尺寸列在 foes-more-art.js（tools/foe-art.cjs 產生）；還沒列到的用獵犬圖頂著，其他設定照自己的。 */
const MORE_FOE_STAND_IN="hound";
const MORE_FOE_DIR="assets/hd94/foes/";
const MORE_FOE_ART={dir:MORE_FOE_DIR,right:true,cols:4};
for(const [kind,d] of Object.entries(MORE_FOES)){
  const art=MORE_FOE_SHEETS[kind]?kind:MORE_FOE_STAND_IN,c=MORE_FOE_SHEETS[art];
  if(typeof FOE_ART!=="undefined"){
    FOE_ART[kind]={...MORE_FOE_ART,names:d.names,s:{file:"foe-"+art+"-s.webp",...c}};
    FOE_BACKUP[kind]=[kind,MORE_FOE_DIR+"foe-"+art+"-idle.webp"];
    const p=d.pose;
    FOE_MOBS[kind]={art:kind,walk:[p.walk,7,-1],attack:[p.go,1,-1],idle:[p.idle,1,-1],hurt:[["hurt"],8,0],die:[["hurt","fall"],7,0],
      wind:[p.wind,1,-1],go:[p.go,1,-1],rest:[p.rest,1,-1]};
  }
  if(typeof ELITES!=="undefined")ELITES[kind]={name:"強壯的"+d.name,color:d.color,css:d.css};
  if(typeof MOB_XP!=="undefined")MOB_XP[kind]=d.xp;
  if(typeof MOB_NAME!=="undefined")MOB_NAME[kind]=d.name;
}

/* ===== 每種怪的打法 =====
   S＝m.more；S.a＝目前這一招 {stage:"wind"|"go"|"rest",age,dir,hit}。dt 已經乘過凍慢。 */
const MORE_STEP={
  /* 快跑接近，伏低後長撲，落地打滑 */
  hound(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero,d=S.def;
    if(!a){
      const dx=h.x-m.x,gap=Math.abs(dx),dir=Math.sign(dx)||1;
      if(gap<=240&&s.moreLevel(m,110)&&s.moreReady(m,time))return s.moreWind(m,dir,{to:s.moreClamp(m,m.x+dir*270)},1.25);
      s.moreChase(m,time,slow,{near:34,speed:d.speed,frame:95});
      return;
    }
    if(a.stage==="wind"){
      const r=S.bw/2+6;
      s.moreBand(Math.min(m.x,a.to)-r,Math.max(m.x,a.to)+r,S.floor,Math.min(1,a.age/450));
      s.morePose(m,"crouch");
      if(a.age<450)return;
      s.moreGo(m);s.morePose(m,"leap");s.moreSound("foe-blade",1.15);
      s.moreLeap(m,a.to,S.floor,42,390);
      return;
    }
    if(a.stage==="go"){
      s.morePose(m,"leap");
      const p=s.moreArc(m,dt);
      s.moreStrikeBody(m,a,6);
      if(p<1)return;
      s.moreRest(m,700);s.fxDust(m.x,S.floor+2,1.1,.6);s.moreSound("land",1.1);
      return;
    }
    s.morePose(m,"skid");
    const k=Math.max(0,1-a.age/360);
    m.setVelocityX(a.dir*260*k*slow);
    if(a.age>=700)s.moreDone(m,time,420);
  },
  /* 保持距離，跪下瞄準後射一支平直的箭 */
  archer(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero;
    const arrowY=()=>S.floor-58;
    if(!a){
      const dx=h.x-m.x,gap=Math.abs(dx),dir=Math.sign(dx)||1;
      s.moreFace(m,dir);
      if(gap>=130&&gap<=600&&Math.abs(h.body.center.y-arrowY())<80&&s.moreReady(m,time,40))return s.moreWind(m,dir,{},1.45);
      if(gap<150)s.moreWalk(m,-dir,S.def.speed*slow);
      else if(gap>520&&s.moreInView(m))s.moreWalk(m,dir,S.def.speed*slow);
      else{m.setVelocityX(0);s.morePose(m,"idle");return}
      s.moreFace(m,dir);s.moreCycle(m,time,160);
      return;
    }
    if(a.stage==="wind"){
      m.setVelocityX(0);s.morePose(m,"aim");
      s.moreAim(m.x+a.dir*34,arrowY(),m.x+a.dir*600,arrowY(),Math.min(1,a.age/700));
      if(a.age<700)return;
      s.moreGo(m);s.morePose(m,"fired");s.moreSound("foe-paper",1.3);
      s.spawnFoeShot({owner:m,kind:"arrow",x:m.x+a.dir*36,y:arrowY(),vx:a.dir*430,vy:0,hw:20,hh:5,dmg:s.moreDmg(m),range:640});
      return;
    }
    m.setVelocityX(0);
    if(a.stage==="go"){s.morePose(m,"fired");if(a.age>=240)s.moreRest(m,1200);return}
    s.morePose(m,"crank");
    if(a.age>=1200)s.moreDone(m,time,250);
  },
  /* 坑裡／水面躍出；中距離吐三顆水彈 */
  merman(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero,dx=h.x-m.x,gap=Math.abs(dx),dir=Math.sign(dx)||1;
    if(S.pit){ /* 泡在坑裡：打不到，靠近了冒泡再躍出 */
      m.setAlpha(0); /* 出場淡入會把牠顯出來，蹲在坑裡時每格蓋回去 */
      if(!a){
        m.setVelocity(0,0);s.morePose(m,"swell");
        if(gap<270&&s.moreReady(m,time,0,200))return s.moreWind(m,dir,{},.8);
        return;
      }
      if(a.stage==="wind"){
        s.moreBubbles(m.x,GROUND_Y-6,a.age);
        if(a.age<400||a.to===undefined)a.to=s.moreLanding(m,h.x); /* 落點先跟著人，最後 0.3 秒定住讓人閃 */
        const side=Math.sign(a.to-m.x)||dir,edge=a.to+side*MORE_FOE_REACH.claw*s.moreSize(m);
        s.moreBand(Math.min(m.x,edge),Math.max(m.x,edge),GROUND_Y,Math.min(1,a.age/700)); /* 從坑裡一路撲到落點 */
        if(a.age<700)return;
        s.moreGo(m);S.pit=false;m.setData("untouchable",false);m.setAlpha(1);s.moreSound("foe-ink",1.3);
        s.fxBurst(m.x,GROUND_Y,{n:18,dir:-Math.PI/2,spread:1.6,speed:[120,340],grav:520,colors:[0xffffff,0x9fdcff,0x4a86c8],ttl:[260,560]});
        const to=a.to;
        S.floor=GROUND_Y;a.dir=Math.sign(to-m.x)||dir;s.moreFace(m,a.dir);
        s.moreLeap(m,to,GROUND_Y,150,640);
        return;
      }
    }
    if(!a){
      s.moreFace(m,dir);
      if(gap<=130&&s.moreLevel(m,100)&&s.moreReady(m,time))return s.moreWind(m,dir,{leap:true,to:s.moreClamp(m,m.x+dir*(gap+30))},1.1);
      if(gap>130&&gap<=390&&s.moreLevel(m,120)&&s.moreReady(m,time,20))return s.moreWind(m,dir,{},.9);
      s.moreChase(m,time,slow,{near:110,speed:S.def.speed,frame:170});
      return;
    }
    if(a.stage==="wind"){
      m.setVelocityX(0);s.morePose(m,"swell");
      if(a.leap){
        const tip=a.to+a.dir*Math.max(S.bw/2+4,MORE_FOE_REACH.claw*s.moreSize(m)),back=m.x-a.dir*(S.bw/2+4);
        s.moreBand(Math.min(back,tip),Math.max(back,tip),S.floor,Math.min(1,a.age/420));
        if(a.age<420)return;
        s.moreGo(m);s.moreLeap(m,a.to,S.floor,64,420);s.moreSound("foe-ink",1.5);
        return;
      }
      const z=s.moreSize(m),[sx,sy]=MORE_FOE_REACH.sac,[mx,my]=MORE_FOE_REACH.mouth;
      s.moreBubbles(m.x+a.dir*sx*z,m.y+sy*z,a.age);
      s.moreAim(m.x+a.dir*mx*z,m.y+my*z,m.x+a.dir*470,m.y-16,Math.min(1,a.age/700));
      if(a.age<700)return;
      s.moreGo(m);a.n=0;
      return;
    }
    if(a.stage==="go"){
      if(a.leap||S.arc){ /* 躍出與撲擊走拋物線 */
        s.morePose(m,"jump");
        const p=s.moreArc(m,dt);
        s.moreStrikeAhead(m,a,4,MORE_FOE_REACH.claw);
        if(p<1)return;
        s.fxDust(m.x,S.floor+2,1.3,.7);s.moreSound("land",.9);
        s.moreRest(m,700);
        return;
      }
      s.morePose(m,"spit");
      m.setVelocityX(0);
      if(a.n<3&&a.age>=a.n*220){
        a.n++;
        const z=s.moreSize(m),[mx,my]=MORE_FOE_REACH.mouth;
        /* 人貼到嘴邊時從人身上出去，不會越過人射空 */
        const ox=m.x+a.dir*Phaser.Math.Clamp((h.x-m.x)*a.dir,36*z,mx*z),oy=m.y+my*z,ang=Phaser.Math.Clamp(Math.atan2(h.body.center.y-oy,Math.max(40,(h.x-ox)*a.dir)),-.42,.42);
        s.spawnFoeShot({owner:m,kind:"bubble",x:ox,y:oy,vx:a.dir*Math.cos(ang)*265,vy:Math.sin(ang)*265,hw:9,hh:9,dmg:s.moreDmg(m),range:390});
        s.moreSound("foe-ink",1.7);
      }
      if(a.n>=3&&a.age>=640)s.moreRest(m,800);
      return;
    }
    m.setVelocityX(0);s.morePose(m,"idle");
    if(a.age>=(a.len||800))s.moreDone(m,time,300);
  },
  /* 盤旋，盯住後斜線俯衝，落地停一下 */
  raven(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero;
    const flap=()=>s.moreCycle(m,time,105);
    if(!a){
      const dx=h.x-m.x,gap=Math.abs(dx),dir=Math.sign(dx)||1;
      s.moreFace(m,dir);flap();
      const near=gap<460,cx=near?h.x+Math.sin(time/720+S.phase)*170:S.home+Math.sin(time/900+S.phase)*90;
      s.moreSteer(m,s.moreClamp(m,cx),S.hover+Math.sin(time/300+S.phase)*16,S.def.speed*slow,dt);
      if(gap<300&&gap>40&&h.body.bottom>m.y+30&&Math.abs(m.y-S.hover)<50&&s.moreReady(m,time))s.moreWind(m,dir,{tx:h.x,ty:s.moreFoot(h.x,h.body.bottom)},1.6);
      return;
    }
    if(a.stage==="wind"){
      m.setVelocity(0,0);s.morePose(m,"ready");
      if(a.age<360){a.tx=h.x;a.ty=s.moreFoot(h.x,h.body.bottom);a.dir=Math.sign(a.tx-m.x)||a.dir;s.moreFace(m,a.dir)}
      s.moreAim(m.x,m.y,a.tx,a.ty-4,Math.min(1,a.age/560));
      s.moreSpot(a.tx,a.ty+2,46,Math.min(1,a.age/560));
      if(a.age<560)return;
      s.moreGo(m);s.morePose(m,"dive");s.moreSound("foe-blade",1.4);
      const fx=s.moreClamp(m,a.tx),fy=a.ty-S.foot;
      a.from={x:m.x,y:m.y};a.to={x:fx,y:fy};a.dur=Math.max(180,Math.hypot(fx-m.x,fy-m.y)/560*1000);
      return;
    }
    if(a.stage==="go"){
      s.morePose(m,"dive");
      const p=Math.min(1,a.age/a.dur);
      m.setVelocity(0,0);m.setPosition(a.from.x+(a.to.x-a.from.x)*p,a.from.y+(a.to.y-a.from.y)*p);
      s.moreStrikeBody(m,a,4);
      if(p<1)return;
      s.fxDust(m.x,a.to.y+S.foot+2,.9,.55);s.moreRest(m,800);
      return;
    }
    if(a.age<800){m.setVelocity(0,0);s.morePose(m,"perch");return}
    flap();
    s.moreSteer(m,m.x+a.dir*30,S.hover,200*slow,dt);
    if(a.age>=1300||Math.abs(m.y-S.hover)<8)s.moreDone(m,time,700);
  },
  /* 穿地形飄來，遮臉淡出（打不到），背後藍光現身抓一下 */
  ghost(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero,dx=h.x-m.x,gap=Math.abs(dx),dir=Math.sign(dx)||1;
    const hover=()=>Phaser.Math.Clamp(h.body.bottom-S.foot-14,150,GROUND_Y-S.foot-10);
    if(!a){
      m.setAlpha(1);s.moreFace(m,dir);s.moreCycle(m,time,240);
      const goal=gap<S.def.speed*9?h.x-dir*(110+s.moreLine(m)):S.home+Math.sin(time/1300+S.phase)*80;
      s.moreSteer(m,s.moreClamp(m,goal),hover()+Math.sin(time/380+S.phase)*9,S.def.speed*slow,dt);
      if(gap<240&&s.moreReady(m,time))s.moreWind(m,dir,{},.62);
      return;
    }
    if(a.stage==="wind"){
      m.setVelocity(0,0);
      if(a.age<500){ /* 遮臉，慢慢淡出 */
        s.morePose(m,"hide");
        const v=a.age<200?1:1-Math.min(1,(a.age-200)/300)*.92;
        m.setAlpha(v);m.setData("untouchable",v<.6);
        return;
      }
      if(a.age<1100){ /* 背後先亮藍光 */
        m.setAlpha(.06);m.setData("untouchable",true);
        if(a.spot===undefined){a.spot=s.moreClamp(m,h.x-s.face*92);a.fy=hover()}
        s.moreGlow(a.spot,GROUND_Y,Math.min(1,(a.age-500)/600));
        return;
      }
      if(!a.up){a.up=true;m.setPosition(a.spot,a.fy);a.dir=Math.sign(h.x-a.spot)||1;s.moreFace(m,a.dir);s.moreSound("mist",1.4)}
      m.setAlpha(Math.min(1,.2+(a.age-1100)/160));m.setData("untouchable",a.age<1180);
      s.morePose(m,"raise");
      const back=m.x-a.dir*26,tip=s.moreClamp(m,m.x+a.dir*70)+a.dir*78; /* 前衝 70 再加手上的燈 */
      s.moreBand(Math.min(back,tip),Math.max(back,tip),m.y+S.foot,Math.min(1,(a.age-1100)/420),S.def.height);
      if(a.age<1520)return;
      s.moreGo(m);s.morePose(m,"lunge");s.moreSound("foe-blade",1.05);a.x0=m.x;a.x1=s.moreClamp(m,m.x+a.dir*70);
      return;
    }
    if(a.stage==="go"){
      m.setAlpha(1);m.setData("untouchable",false);s.morePose(m,"lunge");
      const p=Math.min(1,a.age/190),x=a.x0+(a.x1-a.x0)*p;
      m.setVelocity(0,0);m.x=x;
      s.moreStrike(m,a,x-22+a.dir*26-30,x+22+a.dir*26+30,m.y-S.bh/2,m.y+S.foot);
      if(p>=1)s.moreRest(m,800);
      return;
    }
    m.setVelocity(0,0);s.moreCycle(m,time,240);m.setAlpha(1);
    if(a.age>=800)s.moreDone(m,time,900);
  },
  /* 掛在天花板，人走到下面就落下，再快速戳刺 */
  spider(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero,dx=h.x-m.x,gap=Math.abs(dx),dir=Math.sign(dx)||1;
    if(S.hang){
      s.moreThread(m,S,a?.stage==="go"?m.y:m.y-S.def.height*.42);
      if(m.getData("hp")<m.getData("maxhp")&&!a)return s.moreWind(m,dir,{},1.7); /* 被打到就直接掉下來 */
      if(!a){
        m.setVelocity(0,0);m.x=S.home;m.y=S.hy+(s.fxReduced?0:Math.sin(time/520+S.phase)*3);s.morePose(m,"hang");
        if(gap<100&&h.body.top>m.y&&s.moreReady(m,time,0,120))s.moreWind(m,dir,{},1.7);
        return;
      }
      if(a.stage==="wind"){
        m.setVelocity(0,0);s.morePose(m,"hang");m.x=S.home+(s.fxReduced?0:Math.sin(a.age/28)*2.5);
        const floor=s.moreFloorUnder(S.home,m.y);
        s.moreSpot(S.home,floor+2,52,Math.min(1,a.age/520));
        if(a.age<520)return;
        s.moreGo(m);m.x=S.home;a.y0=m.y;a.floor=floor;a.ty=floor-S.foot;s.moreSound("dash",.7);
        return;
      }
      if(a.stage==="go"){
        s.morePose(m,"hang");
        const p=Math.min(1,a.age/300);
        m.setVelocity(0,0);m.setPosition(S.home,a.y0+(a.ty-a.y0)*p*p);
        s.moreStrikeBody(m,a,6);
        if(p<1)return;
        s.moreLand(m,a.floor);s.fxDust(m.x,a.floor+2,1.3,.7);s.moreSound("land",.85);
        s.moreRest(m,450);
        return;
      }
    }
    if(!a){
      if(gap<=112&&s.moreLevel(m,90)&&s.moreReady(m,time))return s.moreWind(m,dir,{},1.35);
      s.moreChase(m,time,slow,{near:80,speed:S.def.speed,frame:100});
      return;
    }
    if(a.stage==="wind"){
      m.setVelocityX(0);s.morePose(m,"rear");
      const tip=s.moreClamp(m,m.x+a.dir*38)+a.dir*112; /* 刺出去會前移 38 */
      s.moreBand(Math.min(m.x,tip),Math.max(m.x,tip),S.floor,Math.min(1,a.age/420),54);
      if(a.age<420)return;
      s.moreGo(m);s.moreSound("foe-blade",1.5);a.x0=m.x;a.x1=s.moreClamp(m,m.x+a.dir*38);
      return;
    }
    if(a.stage==="go"){
      s.morePose(m,"stab");
      const p=Math.min(1,a.age/150);
      m.setVelocityX(0);m.x=a.x0+(a.x1-a.x0)*p;
      s.moreStrike(m,a,a.dir>0?m.x:m.x-112,a.dir>0?m.x+112:m.x,S.floor-54,S.floor+8);
      if(a.age>=230)s.moreRest(m,650);
      return;
    }
    m.setVelocityX(0);s.morePose(m,a.age<220?"stab":"idle");
    if(a.age>=(a.len||650))s.moreDone(m,time,200);
  },
  /* 慢走正面硬，蓄力重拳；打兩拳後發條停住 */
  clockwork(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero,dx=h.x-m.x,gap=Math.abs(dx),dir=Math.sign(dx)||1;
    if(!a){
      if(gap<=130&&s.moreLevel(m,100)&&s.moreReady(m,time))return s.moreWind(m,dir,{},.75);
      s.moreChase(m,time,slow,{near:92,speed:S.def.speed,frame:230});
      return;
    }
    if(a.stage==="wind"){
      m.setVelocityX(0);s.morePose(m,"wind");
      const back=m.x-a.dir*10,tip=s.moreClamp(m,m.x+a.dir*52)+a.dir*104;
      s.moreBand(Math.min(back,tip),Math.max(back,tip),S.floor,Math.min(1,a.age/800),82);
      if(a.age<800)return;
      s.moreGo(m);s.moreSound("boss-heavy",1.35);a.x0=m.x;a.x1=s.moreClamp(m,m.x+a.dir*52);s.fxShake(110,.004);
      return;
    }
    if(a.stage==="go"){
      s.morePose(m,"punch");
      const p=Math.min(1,a.age/140);
      m.setVelocityX(0);m.x=a.x0+(a.x1-a.x0)*p;
      if(s.moreStrike(m,a,a.dir>0?m.x-10:m.x-104,a.dir>0?m.x+104:m.x+10,S.floor-82,S.floor+8)&&!s.dead&&s.invulnUntil>s.time.now)h.setVelocityX(a.dir*380); /* 被重拳往前推 */
      if(a.age<320)return;
      S.punches=(S.punches||0)+1;
      if(S.punches>=2){S.punches=0;s.moreRest(m,1600);S.a.stall=true;s.moreSound("foe-spell",.6);s.floatText(m.x,m.y-S.def.height*.62,"發條停了！","#fff2c4",22)}
      else s.moreRest(m,520);
      return;
    }
    m.setVelocityX(0);s.morePose(m,a.stall?"spent":"idle");
    if(a.age>=a.len)s.moreDone(m,time,a.stall?200:0);
  },
  /* 裝成寶箱，靠近才張嘴；之後用跳的追 */
  mimic(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero,dx=h.x-m.x,gap=Math.abs(dx),dir=Math.sign(dx)||1;
    if(!S.awake){
      if(!a){
        m.setVelocityX(0);
        const t=(time+S.phase*900)%2600,shake=t<380;
        s.morePose(m,shake?"peek":"shut");m.x=S.home+(shake&&!s.fxReduced?Math.sin(time/26)*2.4:0);
        if(gap<115&&s.moreLevel(m,90)&&s.moreReady(m,time,0,0))return s.moreWake(m,dir);
        return;
      }
    }
    if(!a){
      if(gap<=145&&s.moreLevel(m,100)&&s.moreReady(m,time))return s.moreWind(m,dir,{to:s.moreClamp(m,m.x+dir*Math.min(150,gap+24))},1.2);
      s.moreFace(m,dir);
      if(gap>70&&gap<S.sight){ /* 一跳一跳地靠過來 */
        const beat=(time+S.phase*500)%520;
        if(beat<300)s.moreWalk(m,dir,S.def.speed*slow),s.morePose(m,"hop");else{m.setVelocityX(0);s.morePose(m,"open")}
      }else{m.setVelocityX(0);s.morePose(m,"open")}
      return;
    }
    if(a.stage==="wind"){
      m.setVelocityX(0);
      const len=a.first?520:460;
      s.morePose(m,a.first&&a.age<260?"open":"wind");
      const tip=a.to+a.dir*Math.max(S.bw/2+14,MORE_FOE_REACH.tongue*s.moreSize(m)),back=m.x-a.dir*(S.bw/2+14);
      s.moreBand(Math.min(back,tip),Math.max(back,tip),S.floor,Math.min(1,a.age/len));
      if(a.age<len)return;
      s.moreGo(m);s.moreSound("foe-blade",.85);s.moreLeap(m,a.to,S.floor,a.first?34:58,a.first?240:330);
      return;
    }
    if(a.stage==="go"){
      s.morePose(m,"bite");
      const p=s.moreArc(m,dt);
      s.moreStrikeAhead(m,a,14,MORE_FOE_REACH.tongue);
      if(p<1)return;
      s.fxDust(m.x,S.floor+2,1,.55);s.moreRest(m,700);
      return;
    }
    m.setVelocityX(0);s.morePose(m,a.startle?"hurt":"open");
    if(a.age>=a.len)s.moreDone(m,time,a.startle?0:220);
  },
  /* 蹲低後拋物線撲；打倒分成兩隻小的 */
  inkslime(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero,dx=h.x-m.x,gap=Math.abs(dx),dir=Math.sign(dx)||1;
    const aim=h.x+(Math.round(S.phase/1.9)%3-1)*(S.small?18:36); /* 幾隻一起撲時落點錯開，不疊成一隻；都還在打得到的圈裡 */
    if(!a){
      if(gap<=(S.small?190:300)&&s.moreLevel(m,130)&&s.moreReady(m,time))return s.moreWind(m,dir,{to:s.moreClamp(m,aim)},S.small?1.9:1.3);
      s.moreChase(m,time,slow,{near:S.small?40:84,speed:S.def.speed*(S.small?1.45:1),frame:190});
      return;
    }
    if(a.stage==="wind"){
      const len=S.small?480:600;
      m.setVelocityX(0);s.morePose(m,"crouch");
      if(a.age<len-200){a.to=s.moreClamp(m,aim);a.dir=Math.sign(a.to-m.x)||a.dir;s.moreFace(m,a.dir)}
      s.moreSpot(a.to,S.floor+2,S.small?36:60,Math.min(1,a.age/len));
      if(a.age<len)return;
      s.moreGo(m);s.moreSound("foe-ink",S.small?1.8:1.05);s.moreLeap(m,a.to,S.floor,S.small?70:118,S.small?440:540);
      return;
    }
    if(a.stage==="go"){
      s.morePose(m,"leap");
      const p=s.moreArc(m,dt);
      const r=S.small?36:60;
      if(Math.abs(m.x-a.to)<=r)s.moreStrikeBody(m,a,0); /* 從頭上飛過去不算打到，落到畫好的那一圈裡才算 */
      if(p<1)return;
      s.moreStrike(m,a,m.x-r,m.x+r,S.floor-40,S.floor+8);
      s.fxBurst(m.x,S.floor-6,{n:S.small?8:16,dir:-Math.PI/2,spread:2.6,speed:[80,260],grav:520,colors:[0x3b1a6e,0x6a3fc0,0x1a1030],blend:"NORMAL",ttl:[240,520]});
      s.moreSound("land",S.small?1.4:.8);s.moreRest(m,700);
      return;
    }
    m.setVelocityX(0);s.morePose(m,a.age<420?"splat":"dome");
    if(a.age>=700)s.moreDone(m,time,S.small?100:260);
  },
  /* 拉弓步後長突刺，刺空會卡住 */
  quill(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero,dx=h.x-m.x,gap=Math.abs(dx),dir=Math.sign(dx)||1;
    if(!a){
      if(gap<=250&&s.moreLevel(m,100)&&s.moreReady(m,time))return s.moreWind(m,dir,{to:s.moreClamp(m,m.x+dir*160)},1.0);
      s.moreChase(m,time,slow,{near:96,speed:S.def.speed,frame:175});
      return;
    }
    if(a.stage==="wind"){
      m.setVelocityX(0);s.morePose(m,"draw");
      const z=s.moreSize(m),tip=a.to+a.dir*MORE_FOE_REACH.nib*z;
      s.moreBand(Math.min(m.x,tip),Math.max(m.x,tip),S.floor,Math.min(1,a.age/600),MORE_FOE_REACH.nibHigh*z);
      if(a.age<600)return;
      s.moreGo(m);s.moreSound("foe-blade",1.2);a.x0=m.x;
      return;
    }
    if(a.stage==="go"){
      s.morePose(m,"thrust");
      const last=m.x,len=Math.abs(a.to-a.x0),p=Math.min(1,a.age/Math.max(80,len/.95));
      m.setVelocityX(0);m.x=a.x0+(a.to-a.x0)*p;
      const z=s.moreSize(m),nib=MORE_FOE_REACH.nib*z;
      s.moreStrike(m,a,Math.min(last,m.x)-(a.dir>0?0:nib),Math.max(last,m.x)+(a.dir>0?nib:0),S.floor-MORE_FOE_REACH.nibHigh*z,S.floor+8);
      if(p<1)return;
      const miss=!a.hit;s.moreRest(m,miss?1100:520);S.a.stuck=miss;
      if(miss){s.fxDust(m.x+a.dir*MORE_FOE_REACH.stuck*z,S.floor+2,1,.6);s.moreSound("crash",1.5)}
      return;
    }
    m.setVelocityX(0);s.morePose(m,a.stuck?"stuck":"idle");
    if(a.age>=a.len)s.moreDone(m,time,200);
  },
  /* 沿波浪線飛過；眼睛亮起時尖叫一圈 */
  snakehead(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero,dx=h.x-m.x,gap=Math.abs(dx);
    if(!a){
      s.moreCycle(m,time,150);
      if(S.go===undefined)S.go=Math.sign(dx)||1;
      if(gap<420){if(dx*S.go<-170)S.go=Math.sign(dx)}
      else if(Math.abs(m.x-S.home)>240)S.go=Math.sign(S.home-m.x)||1;
      const lo=(s.worldL||0)+60,hi=s.worldW-60;
      if(m.x<=lo)S.go=1;else if(m.x>=hi)S.go=-1;
      s.moreFace(m,S.go);S.t=(S.t||0)+dt;
      const y=S.hover+Math.sin(S.t/520+S.phase)*58;
      m.setVelocity(S.go*S.def.speed*slow,Phaser.Math.Clamp((y-m.y)*7,-220,220)*slow);
      if(gap<118&&Math.abs(h.body.center.y-m.y)<95&&s.moreReady(m,time))s.moreWind(m,Math.sign(dx)||1,{},1.9);
      return;
    }
    const R=94;
    if(a.stage==="wind"){
      m.setVelocity(0,0);s.morePose(m,"glow");
      s.moreRing(m.x,m.y,R,Math.min(1,a.age/650));
      if(a.age<650)return;
      s.moreGo(m);s.morePose(m,"scream");s.moreSound("foe-roar",1.7);s.fxRing(m.x,m.y,0xffe2a0,1.8);
      const b=s.heroHurtBox(),px=Phaser.Math.Clamp(m.x,b.left,b.right),py=Phaser.Math.Clamp(m.y,b.top,b.bottom);
      if(Math.hypot(px-m.x,py-m.y)<=R){s.readDashInput();s.hurtHero(s.moreDmg(m),m.x)}
      return;
    }
    m.setVelocity(0,0);
    if(a.stage==="go"){s.morePose(m,"scream");if(a.age>=260)s.moreRest(m,850);return}
    s.morePose(m,"spin");
    if(a.age>=850)s.moreDone(m,time,1100);
  },
  /* 很慢，雙拳砸地，衝擊波往兩邊各走一段 */
  rubble(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero,dx=h.x-m.x,gap=Math.abs(dx),dir=Math.sign(dx)||1;
    if(!a){
      if(gap<=220&&s.moreLevel(m,120)&&s.moreReady(m,time))return s.moreWind(m,dir,{},.6);
      s.moreChase(m,time,slow,{near:110,speed:S.def.speed,frame:300});
      return;
    }
    if(a.stage==="wind"){
      m.setVelocityX(0);s.morePose(m,"raise");
      const p=Math.min(1,a.age/900);
      s.moreBand(m.x-92,m.x+92,S.floor,p,74);
      s.moreAim(m.x+92,S.floor-10,m.x+300,S.floor-10,p*.7);s.moreAim(m.x-92,S.floor-10,m.x-300,S.floor-10,p*.7);
      if(a.age<900)return;
      s.moreGo(m);s.morePose(m,"slam");s.moreSound("quake",1.15);s.fxShake(180,.007);
      s.fxDust(m.x-60,S.floor+2,1.6,.8);s.fxDust(m.x+60,S.floor+2,1.6,.8);
      s.moreStrike(m,a,m.x-92,m.x+92,S.floor-74,S.floor+8);
      for(const side of [-1,1])s.spawnFoeShot({owner:m,kind:"wave",x:m.x+side*76,y:S.floor-17,vx:side*290,vy:0,hw:18,hh:17,dmg:s.moreDmg(m),range:240});
      return;
    }
    m.setVelocityX(0);
    if(a.stage==="go"){s.morePose(m,"slam");if(a.age>=260)s.moreRest(m,1300);return}
    s.morePose(m,a.age<500?"slam":"guard");
    if(a.age>=1300)s.moreDone(m,time,350);
  },
  /* 掛在牆上像畫，經過時伸手抓；之後飄在空中 */
  portrait(s,m,S,time,dt,slow){
    const a=S.a,h=s.hero,dx=h.x-m.x,gap=Math.abs(dx),dir=Math.sign(dx)||1;
    if(!a){
      if(!S.free){
        m.setVelocity(0,0);m.setPosition(S.home,S.hy);
        const t=(time+S.phase*1100)%2400; /* 真的畫不會眨眼 */
        s.morePose(m,t<220?"left":t>1200&&t<1420?"right":"still");
        if(gap<135&&s.moreLevel(m,140)&&s.moreReady(m,time,0,0))s.moreWind(m,dir,{},.9);
        return;
      }
      s.moreFace(m,dir);s.morePose(m,"still");
      const goal=gap<S.sight?h.x-dir*78:S.home;
      s.moreSteer(m,s.moreClamp(m,goal),GROUND_Y-S.foot-26+Math.sin(time/420+S.phase)*12,S.def.speed*slow,dt);
      if(gap<150&&Math.abs(h.body.center.y-m.y)<110&&s.moreReady(m,time))s.moreWind(m,dir,{},1.0);
      return;
    }
    const reach=124;
    if(a.stage==="wind"){
      m.setVelocity(0,0);s.morePose(m,"lean");
      const tip=(S.free?s.moreClamp(m,m.x+a.dir*46):m.x)+a.dir*reach;
      s.moreBand(Math.min(m.x,tip),Math.max(m.x,tip),m.y+S.foot,Math.min(1,a.age/500),S.bh);
      if(a.age<500)return;
      s.moreGo(m);s.moreSound("foe-paper",.75);a.x0=m.x;a.x1=S.free?s.moreClamp(m,m.x+a.dir*46):m.x;
      return;
    }
    m.setVelocity(0,0);
    if(a.stage==="go"){
      s.morePose(m,"grab");
      if(S.free)m.x=a.x0+(a.x1-a.x0)*Math.min(1,a.age/160);
      s.moreStrike(m,a,a.dir>0?m.x:m.x-reach,a.dir>0?m.x+reach:m.x,m.y+S.foot-S.bh,m.y+S.foot);
      if(a.age<240)return;
      const miss=!a.hit;s.moreRest(m,miss?1000:500);S.a.slump=miss;
      return;
    }
    s.morePose(m,a.slump?"slump":"still");
    if(S.free&&a.slump)m.y+=(GROUND_Y-S.foot-4-m.y)*Math.min(1,dt/90);
    if(a.age>=a.len){S.free=true;m.setData("noclip",false);s.moreDone(m,time,700)}
  }
};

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
