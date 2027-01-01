"use strict";
/* v97 探索場地・第 1 章「石骨豎井」（疊石庭・肋骨長階右邊）。設計：docs/設計稿_探索場地.md。
   跟其他場地相反：從高處走進來，主要是「往下挖」再爬回來。
   主角機關：敲得碎的骨板（往下的路）與敲得斷的撐柱（撐柱一斷，上面的大石掉下來墊腳，才爬得回去）。
   挖到井底後從右邊的爬升道爬回來；爬升道頂上的絞盤放出一道骨階（井口直通井底），井口那只扣著的寶箱也跟著打開。 */
const FIELD_CH1={room:"stack-field",flag:"ch1-field-winch",rocks:["ch1-field-rock1","ch1-field-rock2"],
  chests:["ch1-field-mouth","ch1-field-niche","ch1-field-deep"],bg:"field-bg-ch1",low:470,levels:[-210,-40,130,300],nook:{id:"ch1-field-nook",x:470,floor:-210}};
const FIELD_BONE={light:0xcfc3a8,mid:0x9c9079,dark:0x3a3229,hits:2,gone:600};

/* 手繪的骨板、脊椎骨柱、骨牆（直向可接）、大石；沒載到就用下面程式畫的 */
const BONE_ART={slab:"bone-slab",pillar:"bone-pillar",wall:"bone-wall",rock:"bone-rock"};
const boneArt=(s,n)=>s.textures.exists(BONE_ART[n])?BONE_ART[n]:"";
if(typeof RUN_FILES!=="undefined")for(const [type,list] of [["field-slab",["slab"]],["field-prop",["pillar","rock"]],["field-bone-wall",["wall"]]])RUN_FILES[type]=list.map(n=>[BONE_ART[n],"assets/hd97/field/"+BONE_ART[n]+".webp"]);

/* 骨石：一塊淺色石頭加幾道接縫，跟一般石台分得出來 */
function boneBlock(g,x,y,w,h){
  g.fillStyle(FIELD_BONE.dark,1).fillRoundedRect(x-2,y-2,w+4,h+4,6);
  g.fillStyle(FIELD_BONE.mid,1).fillRoundedRect(x,y,w,h,5);
  g.fillStyle(FIELD_BONE.light,1).fillRoundedRect(x+3,y+2,w-6,Math.max(5,h*.28),3);
}
function fieldBoneLedge(room,x1,x2,top){
  const ledge={x1,x2,top,lift:true};
  room.s.ledges.push(ledge);room.lifts.push({ledge,step(){}});
  return ledge;
}

/* {type:"field-slab",id,x1,x2,base} 裂開的骨板：站在上面或旁邊敲兩下就碎，人掉到下一層。離開再進來會長回來 */
function fieldSlabPart(room,d){
  const s=room.s,run=runCtl(room),top=d.base,w=d.x2-d.x1,mid=(d.x1+d.x2)/2;
  const ledge=fieldBoneLedge(room,d.x1,d.x2,top),g=s.add.container(d.x1,top).setDepth(6.2),key=boneArt(s,"slab"),lines=s.add.graphics();
  if(key)g.add(s.add.image(w/2,-4,key).setOrigin(.5,0).setDisplaySize(w+14,34));
  g.add(lines);
  let hp=FIELD_BONE.hits;
  const draw=()=>{
    lines.clear();if(!key)boneBlock(lines,0,0,w,24);
    const cracks=[[[.5,0],[.44,.45],[.56,.6],[.48,1]],[[.22,0],[.3,.5],[.2,1]],[[.78,0],[.7,.4],[.82,1]],[[.44,.45],[.3,.5]],[[.56,.6],[.7,.4]]];
    for(const line of cracks.slice(0,hp<FIELD_BONE.hits?5:3)){
      for(const [lw,c,a] of key?(hp<FIELD_BONE.hits?[[6,0xffc76a,.5],[2.5,0x0c0804,1]]:[[3,0xffc76a,.3],[1.5,0x0c0804,.9]]):[[5,0xffc76a,.4],[2,0x120c06,1]]){
        lines.lineStyle(lw,c,a).beginPath();
        line.forEach(([px,py],i)=>i?lines.lineTo(px*w,py*24):lines.moveTo(px*w,py*24));
        lines.strokePath();
      }
    }
  };
  draw();
  const part={x:mid,y:top,base:top,ledge,box:{left:d.x1,right:d.x2,top:top-70,bottom:top+16},
    r:w/2+24,glowAt:[mid,top-60],mark:()=>"new",use:()=>room.trigger(part,"use"),
    get broken(){return hp<=0},
    act(){
      if(hp<=0)return;
      hp--;
      s.fxBurst(mid,top+4,{n:10,speed:[50,220],grav:700,colors:[0xcfc3a8,0x9c9079,0xffd98a]});
      run.sound("crash",mid,{rate:1.5});
      if(hp>0){draw();s.tweens.add({targets:g,x:d.x1+5,duration:40,yoyo:true,repeat:3,onComplete:()=>g.setX(d.x1)});return}
      part.box=part.use=null;ledge.top=GROUND_Y+FIELD_BONE.gone;g.setVisible(false);
      run.sound("boom",mid,{rate:1.3});s.fxShake?.(160,.005);
      for(let x=d.x1+12;x<d.x2;x+=30)s.fxBurst(x,top+12,{n:6,speed:[60,260],grav:900,colors:[0xcfc3a8,0x9c9079,0x3a3229]});
    }};
  return part;
}

/* {type:"field-prop",id,x,base,flag,rock:{x1,x2,top,from}} 撐柱：敲兩下斷掉，吊在上面的大石落到 top，變成踏腳石（落下過就記住） */
function fieldPropPart(room,d){
  const s=room.s,run=runCtl(room),base=d.base,R=d.rock,w=R.x2-R.x1,done=()=>room.done(d.flag),fallen=done();
  const ledge=fieldBoneLedge(room,R.x1,R.x2,fallen?R.top:GROUND_Y+FIELD_BONE.gone);
  /* 大石：上面是平的（踩得住），下面缺角 */
  let rock;const rockKey=boneArt(s,"rock"),pillarKey=boneArt(s,"pillar");
  if(rockKey){const src=s.textures.get(rockKey).getSourceImage(),k=w/(src.width*.7);rock=s.add.image(R.x1+w/2,fallen?R.top:R.from,rockKey).setOrigin(.51,0).setScale(k).setDepth(6.15)}
  else{
    rock=s.add.graphics().setDepth(6.15).setPosition(R.x1,fallen?R.top:R.from);
    rock.fillStyle(FIELD_BONE.dark,1).fillPoints([{x:-3,y:-3},{x:w+3,y:-3},{x:w-4,y:44},{x:w*.62,y:66},{x:w*.3,y:56},{x:6,y:38}],true);
    rock.fillStyle(0x6f6a62,1).fillPoints([{x:0,y:0},{x:w,y:0},{x:w-7,y:41},{x:w*.62,y:61},{x:w*.3,y:52},{x:9,y:35}],true);
    rock.fillStyle(0xaaa394,1).fillRect(2,1,w-4,8);
    rock.lineStyle(2,0x241d16,.9).lineBetween(w*.35,10,w*.45,48).lineBetween(w*.7,8,w*.62,36);
  }
  /* 吊著它的繩索 */
  const ropes=[R.x1+16,R.x2-16].map(x=>s.add.rectangle(x,R.from,4,90,0x8a734c,1).setOrigin(.5,1).setDepth(6.1).setVisible(!fallen));
  const g=s.add.graphics().setDepth(5.75),post=pillarKey?s.add.image(d.x,base+4,pillarKey).setOrigin(.5,1).setDisplaySize(64,132).setDepth(5.7):null;
  let hp=fallen?0:FIELD_BONE.hits;
  const draw=()=>{
    g.clear();
    if(post){ /* 斷了只剩底座那一截 */
      const src=s.textures.get(pillarKey).getSourceImage();
      if(hp<=0)post.setCrop(0,src.height*.78,src.width,src.height*.22);
      else for(const [lw,c,a] of [[6,0xffc76a,hp<FIELD_BONE.hits?.55:.28],[2.5,0x0c0804,1]])g.lineStyle(lw,c,a).beginPath().moveTo(d.x-15,base-62).lineTo(d.x+1,base-52).lineTo(d.x-4,base-44).lineTo(d.x+15,base-36).strokePath();
      return;
    }
    if(hp<=0){boneBlock(g,d.x-14,base-26,28,26);return}
    boneBlock(g,d.x-13,base-118,26,118);boneBlock(g,d.x-21,base-126,42,14);boneBlock(g,d.x-21,base-14,42,14);
    g.lineStyle(3,0x120c06,1).beginPath().moveTo(d.x-13,base-62).lineTo(d.x+1,base-52).lineTo(d.x-4,base-44).lineTo(d.x+13,base-36).strokePath();
    if(hp<FIELD_BONE.hits)g.lineStyle(3,0x120c06,1).beginPath().moveTo(d.x+13,base-80).lineTo(d.x-2,base-68).lineTo(d.x+3,base-58).strokePath();
  };
  draw();
  const part={x:d.x,y:base-60,base,ledge,box:fallen?null:{left:d.x-22,right:d.x+22,top:base-126,bottom:base},
    r:64,glowAt:[d.x,base-130],mark:()=>"new",use:fallen?null:()=>room.trigger(part,"use"),
    act(){
      if(hp<=0)return;
      hp--;draw();
      s.fxBurst(d.x,base-52,{n:10,speed:[50,220],grav:700,colors:[0xcfc3a8,0x9c9079,0xffd98a]});
      run.sound("crash",d.x,{rate:1.5});
      if(hp>0)return;
      part.box=part.use=null;zoneWorld(room.zoneId).solved.push(d.flag);save(true);
      for(const r of ropes)r.setVisible(false);
      s.tweens.add({targets:rock,y:R.top,duration:460,ease:"Quad.in",onComplete:()=>{
        ledge.top=R.top;run.sound("boom",d.x);s.fxShake?.(200,.007);s.fxDust?.((R.x1+R.x2)/2,R.top+50,1.4,.8);
        room.say0(d.say||"大石掉下來了，踩得上去。");
      }});
    }};
  return part;
}

/* {type:"field-bone-wall",id,x,y1,y2,flag} 骨牆：y1～y2 之間走不過去（看得到的一道牆）；有 flag 的，旗標成立就倒下 */
function fieldBoneWallPart(room,d){
  const s=room.s,key=boneArt(s,"wall"),g=key?s.add.tileSprite(d.x,d.y1-6,50,d.y2-d.y1+8,key).setOrigin(.5,0).setDepth(6.3):s.add.graphics().setDepth(6.3),open=()=>!!d.flag&&room.done(d.flag);
  if(key)g.setTileScale(50/s.textures.get(key).getSourceImage().width);
  else for(let y=d.y1,i=0;y<d.y2;y+=34,i++)boneBlock(g,d.x-19+(i%2)*3,y,34,Math.min(30,d.y2-y));
  room.walls.push({x:d.x,half:20,solid:true,art:key?g:{o:g,top:d.y1,bottom:d.y2},
    on:()=>{const foot=s.hero.body.bottom;return !open()&&foot>d.y1+12&&foot<=d.y2+1},
    ...(d.msg?{msg:()=>d.msg}:{})});
  let shown=true;
  return {update(){if(shown&&open()){shown=false;s.tweens.add({targets:g,alpha:0,duration:500})}else if(shown===false&&!open()){shown=true;g.alpha=1}}};
}
if(typeof Castle!=="undefined")for(const [type,part] of [["field-slab",fieldSlabPart],["field-prop",fieldPropPart],["field-bone-wall",fieldBoneWallPart]])Castle.registerPart(type,part);

if(typeof Castle!=="undefined"&&Castle.zone("ch1-stack")&&typeof ZONES!=="undefined"&&ZONES.rooms["stack-r2"]&&typeof FieldRoom!=="undefined"){
  const F=FIELD_CH1,[L0,L1,L2,L3]=F.levels,FLY=116, /* 石蛇首的 top 是盤旋高度，不是腳下那層 */
    G=F.low,[rock1,rock2]=F.rocks;FIELD_BLOCKS.push(F);
  const step=(x1,x2,top,more)=>({x1,x2,top,...(x2-x1>260?{tile:true}:{}),...more});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y!==undefined?{y}:{})}),decor=(name,x,y,k)=>({type:"run-decor",id:"decor-"+name+x+(y??""),name,x,...(y!==undefined?{y}:{}),...(k?{k}:{})});
  const chest=(id,x,base,flag)=>({type:"run-cache",id,x,base,...(flag?{flag}:{})});
  const slab=(id,x1,x2,base)=>({type:"field-slab",id,x1,x2,base});
  const foe=(x,kind,top,elite)=>[x,kind,!!elite,...(top===undefined?[]:[{top}])];
  const when=top=>step(40,180,top,{when:F.flag});
  ZONES.rooms[F.room]={name:"石骨豎井",width:1400,rise:560,bg:F.bg,bgTop:true,ledge:"stone",hints:[],lampBase:L0,
    gaps:[{from:480,to:590}],
    foes:["rubble","boneguard","rollbug","snakehead"],
    platforms:[
      step(0,720,L0),step(860,1100,L0),          /* 井口這一層 */
      step(0,120,L1),step(260,600,L1),step(740,900,L1),
      step(0,720,L2),step(860,920,L2),
      step(0,200,L3),step(340,900,L3),
      /* 右邊的爬升道 */
      step(1250,1390,360),step(980,1140,250),step(1000,1140,30),step(1120,1280,-170)],
    /* 絞盤放出的骨階：井口直通井底 */
    steps:[when(390),when(215),when(45),when(-125)],
    goal:textTable([(w,room)=>room.done(F.flag),"目標：到處看看，左邊的骨階直通井口，井口的寶箱打得開了"],"目標：敲開裂掉的骨板往下挖，再從右邊爬回來找絞盤"),
    intro:"豎井裡一層一層都是老骨板，裂開的地方敲得碎。",
    things:[
      {type:"c1-mood",id:"mood",color:0x2a3a2a,alpha:.2},
      {type:"field-shade",id:"shade",x1:240,x2:540,y1:L1+24,y2:L2+2},
      {type:"field-front",id:"front",shade:"shade",style:"bone",name:"骨縫"},
      {type:"run-course",id:"course",waves:[ /* 高層只能放有 {top} 的怪（碎石魔像、石蛇首）；骨衛兵、滾甲蟲走地面，放井底 */
        {zone:[300,600],y:[L0-60,L0+40],mobs:[foe(660,"rubble",L0),foe(930,"snakehead",L0-FLY)]},
        {zone:[560,900],y:[L1-60,L1+40],mobs:[foe(320,"rubble",L1),foe(200,"snakehead",L1-FLY)]},
        {zone:[560,880],y:[L2-60,L2+40],mobs:[foe(100,"rubble",L2),foe(320,"snakehead",L2-FLY)]},
        {zone:[620,880],y:[L3-60,L3+40],mobs:[foe(420,"rubble",L3),foe(140,"snakehead",L3-FLY)]},
        {zone:[150,460],y:[380,600],mobs:[foe(780,"boneguard",undefined,true),foe(900,"rollbug")]},
        {zone:[980,1100],y:[200,290],mobs:[foe(1340,"snakehead",30-FLY)]}]},
      slab("s0",720,860,L0),slab("s1-in",120,260,L1),slab("s1",600,740,L1),slab("s2",720,860,L2),slab("s3",200,340,L3),
      {type:"field-prop",id:"prop1",x:1030,base:250,flag:rock1,rock:{x1:1260,x2:1390,top:140,from:0},say:"大石掉下來了。再往上爬一層。"},
      {type:"field-prop",id:"prop2",x:1040,base:30,flag:rock2,rock:{x1:1260,x2:1390,top:-80,from:-340},say:"大石掉下來，井口那道骨閘也鬆開了。"},
      {type:"field-bone-wall",id:"wall",x:920,y1:L0+2,y2:L3+6},
      {type:"field-bone-wall",id:"bonegate",x:1100,y1:-900,y2:L0,flag:rock2,msg:"骨閘卡住了，從下面爬上來才鬆得開。"},
      candle("a",640,L0),candle("b",820,L1),candle("c",660,L2),candle("d",760,L3),candle("e",1050),candle("f",1320,360),
      decor("candelabra",80,L3),decor("sarcophagus",370,undefined,.32),decor("sarcophagus",1060,undefined,.28),
      chest(F.chests[0],230,L0,F.flag),chest(F.chests[1],440,L2),chest(F.chests[2],700,G),
      {type:"field-winch",id:"winch",x:1210,base:-170,flag:F.flag,need:[{flag:rock1},{flag:rock2}],lock:"絞盤鎖著，鏈子繞在兩根撐柱上。把撐柱敲斷，燈才會亮。",say:"鏈子一路往下滑：左邊的骨階伸出來了。"},
      {type:"zone-sign",id:"sign-dig",x:690,y:L0-195,base:L0,near:190,text:"裂開的骨板敲得碎 ↓"},
      {type:"zone-sign",id:"sign-up",x:430,y:G-180,near:220,text:"爬回去的路在右邊 →"},
      {type:"zone-sign",id:"sign-prop",x:1205,y:165,base:250,near:150,text:"敲斷撐柱試試"}]};
  addFieldNook(F,ZONES.rooms[F.room]);
  const D=ZONES.rooms[F.room],z=Castle.zone("ch1-stack"),R=ZONES.rooms["stack-r2"];
  z.textures[F.bg]="assets/hd97/bg/field-ch1.webp";
  Castle.registerRoom("ch1-stack",F.room,{name:D.name,bg:D.bg,ledge:D.ledge,width:D.width,chests:F.chests});
  z.chests.push(...F.chests);z.solved.push(F.flag,...F.rocks); /* 沒登記的旗標讀檔時會被清掉 */
  /* 肋骨長階的右邊走出去，就站在豎井的井口（高處） */
  R.edge={...R.edge,right:200}; /* 右端上面有石台靠到房邊：上半段砌牆，只有地面走得出去 */
  const side=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  Castle.setOpenings("ch1-stack","stack-r2",[...Castle.openings("stack-r2"),side("to-field","right",F.room,"to-r2",{toX:70,toY:L0})]);
  Castle.setOpenings("ch1-stack",F.room,[side("to-r2","left","stack-r2","to-field",{y:L0,land:[90,L0],toX:R.width-70,toY:GROUND_Y})]);
  R.things.push({type:"zone-sign",id:"sign-field",x:R.width-120,near:260,text:"石骨豎井 →"});
}
