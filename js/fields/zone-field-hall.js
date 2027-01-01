"use strict";
/* v97 探索場地「信塔」（信使大廳）：一座很高的窄塔，一層一層往上爬。設計：docs/設計稿_探索場地.md。
   主角機關是喚鳥鈴：敲響銅鈴，信鳥叼著信封飛來搭成踏板，撐幾秒就飛走；趁踏板還在趕快跳上去。掉下去只是回下層。
   位置：暗管的右邊（地面左出口），塔頂左邊通往上方的沉水迴廊（轉開絞盤才開），走回去再跳下缺口就回到暗管。 */
const FIELD_HALL={room:"mailtower",flag:"hall-tower",chests:["tower-perch","tower-chute","tower-top"],top:-760,nook:{id:"tower-nook",x:620,floor:-760}};
const FIELD_HALL_BG="field-bg-hall";
const MAIL_BELL={stay:7,warn:2,come:.65,go:.45,drop:GROUND_Y+600};

/* 一張大信封踏板：紙色、摺線、紅蠟封（畫一次存成貼圖） */
const mailSlab=(s,w,x,y)=>runBake(s,"field-g-mail"+w,x,y,[0,-1,w,30],g=>{
  g.fillStyle(0x0b0d18,.55).fillRoundedRect(0,2,w,27,5);
  g.fillStyle(0xe9ddb8,1).fillRoundedRect(0,0,w,24,4);
  g.fillStyle(0xfff6da,1).fillRect(2,0,w-4,4);
  g.lineStyle(2,0xb39a6a,1).lineBetween(3,3,w/2,17).lineBetween(w-3,3,w/2,17).lineBetween(3,22,w*.32,11).lineBetween(w-3,22,w*.68,11);
  g.lineStyle(2,0x8a6f3f,1).strokeRoundedRect(0,0,w,24,4);
  g.fillStyle(0x9c2b2b,1).fillCircle(w/2,16,7);g.fillStyle(0xd95b48,1).fillCircle(w/2-2,14,2.6);
});

/* {type:"bird-bell",id,x,base,steps:[[x1,x2,top],…],stay} 喚鳥鈴：敲它或按上 */
function birdBellPart(room,d){
  const s=room.s,base=d.base??GROUND_Y,stay=d.stay??MAIL_BELL.stay,M=MAIL_BELL;
  softShadow(s,d.x,base+4,54,10,.5);
  runBake(s,"field-g-bellpost",d.x,base,[-26,-46,52,48],g=>{
    g.fillStyle(0x3a2d16,1).fillRect(-5,-44,10,44).fillRoundedRect(-22,-7,44,9,3);
    g.fillStyle(0xb08a3a,1).fillRect(-3,-44,3,40).fillRect(-24,-46,48,6);
  }).setDepth(5.7);
  const bell=(s.textures.exists("h-counter-bell")?s.add.image(d.x,base-44,"h-counter-bell").setDisplaySize(62,70)
    :s.add.ellipse(d.x,base-68,48,44,0xd9b45a)).setOrigin(.5,1).setDepth(5.75);
  const halo=s.add.image(d.x,base-76,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd98a).setDisplaySize(130,130).setDepth(5.72).setAlpha(.3);
  const steps=d.steps.map(([x1,x2,top],i)=>{
    const ledge={x1,x2,top:M.drop,lift:true},w=x2-x1,from=(x1+x2)/2>d.x?1:-1;
    s.ledges.push(ledge);room.lifts.push({ledge,step(){}});
    const slab=mailSlab(s,w,x1,top).setDepth(6.2).setVisible(false);
    const birds=[0,1].map(k=>BirdArt.bird(s,0,0).setDepth(6.25).setVisible(false));
    return {x1,x2,top,w,from,ledge,slab,birds,late:i*.12};
  });
  let state="idle",t=0,rung=false,cooed=false;
  const draw=(time,st,p,alpha)=>{ /* p＝0 就位，1 在遠處 */
    const ox=st.from*240*p,oy=-170*p;
    const shake=state==="here"&&t>stay-M.warn?Math.sin(time/20)*3:0;
    st.slab.setVisible(alpha>0).setPosition(st.x1+ox+shake,st.top+oy).setAlpha(alpha);
    st.birds.forEach((b,k)=>{
      const left=st.from>0;
      b.setVisible(alpha>0).setAlpha(alpha).setPosition(st.x1+ox+(k?st.w-16:16)+shake,st.top+oy+48+Math.sin(time/90+k*2)*2).setScale(.26);
      BirdArt.pose(b,Math.floor(time/(state==="here"?150:80)+k)%2?"up":"down",left);
    });
  };
  const ring=()=>{
    if(state==="coming")return;
    zoneSfx("desk-bell");playSfx("dove-wing",{rate:1.05});s.fxRing(d.x,base-76,0xffd98a,1.3);
    s.tweens.killTweensOf(bell);bell.setAngle(0);s.tweens.add({targets:bell,angle:{from:-16,to:16},duration:70,yoyo:true,repeat:3,onComplete:()=>bell.setAngle(0)});
    if(!rung){rung=true;room.say0("信鳥叼著信封來搭橋了！趁牠們還沒飛走，快跳上去。")}
    if(state==="here"){t=0;cooed=false;return} /* 鳥還在：再敲一次就多留一會兒 */
    state="coming";t=0;cooed=false;playSfx("dove-coo");
  };
  const part={r:56,x:d.x,base,glowAt:[d.x,base-70],
    box:{left:d.x-30,right:d.x+30,top:base-116,bottom:base-34},
    get state(){return state},get worked(){return rung},
    get left(){return state==="here"?Math.max(0,stay-t):0},
    mark:()=>rung?"seen":"new",
    use:()=>room.trigger(part,"use"),
    act:ring,
    update(time,dt){
      const sec=QuestUi.open||room.phase==="scene"?0:Math.min(.1,dt/1000);t+=sec;
      halo.setAlpha((state==="idle"?.3:.5)+Math.sin(time/260)*.08);
      if(state==="coming"){
        const all=t>=M.come+steps.at(-1).late;
        for(const st of steps){const p=Phaser.Math.Clamp((t-st.late)/M.come,0,1),q=1-p*p*(3-2*p);draw(time,st,q,Math.min(1,p*1.6));if(p>=1)st.ledge.top=st.top}
        if(all){state="here";t=0}
      }else if(state==="here"){
        const warn=t>stay-M.warn;
        if(warn&&!cooed){cooed=true;playSfx("dove-coo",{rate:1.25})}
        for(const st of steps)draw(time,st,0,warn?.55+Math.abs(Math.sin(time/110))*.45:1);
        if(t>=stay){state="leaving";t=0;playSfx("dove-wing",{rate:.9});for(const st of steps)st.ledge.top=M.drop}
      }else if(state==="leaving"){
        const p=Math.min(1,t/M.go);
        for(const st of steps)draw(time,st,p*p,1-p);
        if(p>=1){state="idle";for(const st of steps){st.slab.setVisible(false);st.birds.forEach(b=>b.setVisible(false))}}
      }
    }};
  return part;
}

/* {type:"mail-tower",top} 塔裡的景：信架牆、吊著的信、停著的鴿子、飄下來的信。都在石台後面，不擋路 */
function mailTowerPart(room,d){
  const s=room.s,W=room.data.width;
  const envelope=(x,y,k,depth,alpha)=>runBake(s,"field-g-letter",x,y,[-14,-9,28,18],g=>{
    g.fillStyle(0xe9ddb8,1).fillRect(-13,-8,26,16);g.lineStyle(1.5,0x8a6f3f,1).strokeRect(-13,-8,26,16).lineBetween(-13,-8,0,2).lineBetween(13,-8,0,2);
    g.fillStyle(0x9c2b2b,1).fillCircle(0,1,3);
  }).setDepth(depth).setScale(k).setAlpha(alpha);
  if(s.textures.exists("h-shelf-up"))for(const [x,y,h] of [[90,470,300],[560,470,250],[760,150,260],[120,-330,240],[1000,-330,300],[620,-760,230],[1290,-760,280]]){
    const im=s.add.image(x,y+4,"h-shelf-up").setOrigin(.5,1).setDepth(1.6).setTint(0x66709c).setAlpha(.9);im.setScale(h/im.height);
  }
  /* 拱窗：月光從高處灑進來 */
  for(const [x,y] of [[330,300],[940,-80],[200,-600],[1180,-620]]){
    runBake(s,"field-g-arch",x,y,[-52,-92,104,184],g=>{
      g.fillStyle(0x0b1024,1).fillRoundedRect(-50,-90,100,180,{tl:50,tr:50,bl:4,br:4});
      g.fillStyle(0x6f8fd8,.38).fillRoundedRect(-40,-80,80,162,{tl:40,tr:40,bl:2,br:2});
      g.lineStyle(5,0x2d3353,1).strokeRoundedRect(-50,-90,100,180,{tl:50,tr:50,bl:4,br:4}).lineBetween(0,-88,0,88).lineBetween(-48,-10,48,-10);
    }).setDepth(1.5);
    s.add.image(x,y+40,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x8fa8ff).setDisplaySize(220,300).setAlpha(.16).setDepth(1.55);
  }
  /* 一串一串晾著的信 */
  for(const [x,y,n] of [[420,-760,4],[840,-530,3],[680,-330,3],[1200,140,4]]){
    for(let i=0;i<n;i++){
      const lx=x+i*46-n*23,len=40+(i*37)%50;
      s.add.rectangle(lx,y-150,1.5,len,0x8a90ad,.6).setOrigin(.5,0).setDepth(1.7);
      const im=envelope(lx,y-150+len+8,1.25,1.72,.85).setAngle((i%2?8:-8));
      if(!s.fxReduced)s.tweens.add({targets:im,angle:-im.angle,duration:1500+i*230,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
  }
  /* 停在信架上的鴿子 */
  for(const [x,y,left] of [[90,166,false],[760,-114,true],[1000,-634,false],[120,-574,false],[1290,-1042,true]]){
    const b=BirdArt.bird(s,x,y).setDepth(1.75).setTint(0xb8c0e8);b.setScale?.(.28);BirdArt.pose(b,"perch",left);
  }
  /* 慢慢飄下來的信 */
  if(!s.fxReduced)for(let i=0;i<9;i++){
    const x=90+(i*157)%(W-180),im=envelope(x,d.top-200,.9,8.7,.6);
    s.tweens.add({targets:im,y:GROUND_Y-20,duration:13000+(i*1900)%9000,delay:i*1400,repeat:-1});
    s.tweens.add({targets:im,x:x+50,angle:i%2?38:-38,duration:1700+i*90,yoyo:true,repeat:-1,ease:"Sine.InOut"});
  }
  return {};
}

/* {type:"mail-chute",shade} 把暗道的外牆做成一整排信架：走近整片淡掉，裡面是信件夾層 */
function mailChutePart(room,d){
  const s=room.s;
  return {arrive(){
    const t=room.thing(d.shade),def=t?.def,g=t?.shade;if(!g)return;
    const w=def.x2-def.x1,h=def.y2-def.y1;
    if(s.textures.exists("h-shelf-up")){
      const n=Math.max(1,Math.round(w/(h*.45))),each=w/n;
      for(let i=0;i<n;i++)g.add(s.add.image(def.x1+each*(i+.5),def.y2+2,"h-shelf-up").setOrigin(.5,1).setDisplaySize(each+6,h+4).setTint(0x8f97c4));
    }
    const rim=s.add.graphics();
    rim.lineStyle(7,0x3a2d16,1).strokeRect(def.x1,def.y1,w,h).lineStyle(3,0xb08a3a,1).strokeRect(def.x1,def.y1,w,h);
    rim.fillStyle(0x3a2d16,1).fillRoundedRect(def.x1+w/2-66,def.y1-14,132,28,6).lineStyle(2,0xb08a3a,1).strokeRoundedRect(def.x1+w/2-66,def.y1-14,132,28,6);
    g.add(rim);
    g.add(s.add.text(def.x1+w/2,def.y1,"信件夾層",{fontFamily:FLOAT_FONT,fontSize:"17px",fontStyle:"bold",color:"#fff0c2"}).setOrigin(.5));
  }};
}

if(typeof RUN_FILES!=="undefined"){RUN_FILES["bird-bell"]=Object.entries(BIRD_ART).filter(([k])=>k==="bird-sheet")}
if(typeof Castle!=="undefined")for(const [type,part] of [["bird-bell",birdBellPart],["mail-tower",mailTowerPart],["mail-chute",mailChutePart]])Castle.registerPart(type,part);

if(typeof Castle!=="undefined"&&Castle.zone("pro-02")&&typeof ZONES!=="undefined"&&ZONES.rooms["hall-r2"]&&typeof zoneSignPart==="function"){
  FIELD_BLOCKS.push(FIELD_HALL);
  const F=FIELD_HALL,T=F.top,step=(x1,x2,top)=>({x1,x2,top,mat:"brass",...(x2-x1>260?{tile:true}:{})});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y!==undefined?{y}:{})}),chest=(id,x,base)=>({type:"run-cache",id,x,base});
  ZONES.rooms[F.room]={name:"信塔",width:1400,rise:1060,bg:FIELD_HALL_BG,bgTop:true,ledge:"brass",hints:[],gaps:[],
    foes:["imp","skeleton","merman","gargoyle"],
    platforms:[
      step(1080,1220,360),step(800,980,250),
      step(260,720,140), /* 右緣不可以超過 720：架構師跑得快，再寬一點不敲鈴就跳得到信匣台 */
      step(1040,1160,60), /* 進門就看得到的信匣台：要信鳥搭橋才過得去 */
      step(60,180,30),step(250,620,-80),
      step(380,1340,-330), /* 中層岔路口：左邊是信道夾層（暗），右邊走外廊 */
      step(170,290,-430),step(1220,1340,-430),step(250,760,-530),
      step(0,900,T)], /* 塔頂，左端走出去接沉水迴廊 */
    goal:textTable([(w,room)=>room.done(F.flag),"目標：到處看看，從塔頂左邊走出去就能繞回暗管"],"目標：敲鈴喚信鳥，爬到塔頂轉開絞盤"),
    intro:"信塔的信鳥只聽銅鈴。敲鈴，牠們就叼著信封搭成踏板，撐不了多久。塔頂有座絞盤。",
    things:[
      {type:"run-veil",id:"veil",tint:0x0a1030,alpha:.56,fog:0x7f9ae0,fogAlpha:.22},
      {type:"mail-tower",id:"tower",top:T},
      {type:"field-shade",id:"shade",x1:420,x2:860,y1:-512,y2:-328},{type:"mail-chute",id:"chute",shade:"shade"},
      {type:"run-course",id:"course",waves:[ /* 骷髏不吃 {top}，會掉到地面：高層只放魚人、石像鬼、小惡魔 */
        {zone:[420,900],y:[380,600],mobs:[[1000,"skeleton"],[1150,"imp"],[1290,"merman"]]},
        {zone:[560,800],y:[60,200],mobs:[[340,"merman",false,{top:140}],[420,"imp",false,{top:60}]]},
        {zone:[700,1200],y:[-400,-290],mobs:[[520,"gargoyle",false,{top:-330}],[1300,"merman",false,{top:-330}]]},
        {zone:[620,900],y:[-600,-460],mobs:[[300,"merman",false,{top:-530}],[330,"imp",false,{top:-590}]]},
        {zone:[200,380],y:[-600,-460],mobs:[[700,"gargoyle",false,{top:-530}],[640,"imp",false,{top:-590}]]},
        {zone:[640,1110],y:[-840,-670],mobs:[[420,"merman",false,{top:T}],[250,"merman",false,{top:T}],[560,"gargoyle",true,{top:T}]]}]},
      /* 第一座鈴：看得到的信匣台 */
      {type:"bird-bell",id:"bell-a",x:660,base:140,steps:[[850,930,100]]},
      /* 第二座：上到中層 */
      {type:"bird-bell",id:"bell-b",x:560,base:-80,steps:[[700,800,-150],[870,970,-240]]},
      /* 第三座：上塔頂 */
      {type:"bird-bell",id:"bell-c",x:340,base:-530,steps:[[840,940,-580],[1010,1110,-670]]},
      {type:"run-mover",id:"gantry",x1:1040,x2:1140,top:-440,to:{x:-170},period:1.8,pause:.9},
      {type:"run-spikes",id:"spike",x1:490,x2:560,top:140},
      candle("a",420),candle("b",1330),candle("c",300,140),candle("d",430,-80),candle("e",1100,-330),candle("f",500,-530),candle("g",760,T),candle("h",90,T),
      chest(F.chests[0],1100,60),chest(F.chests[1],470,-330),chest(F.chests[2],480,T),
      {type:"field-winch",id:"winch",x:220,base:T,flag:F.flag,need:["bell-b","bell-c"],lock:"絞盤鎖著，鏈子連到下面的喚鳥鈴。把鈴敲響，燈就會亮。",say:"鏈子一節一節收緊，左邊的鐵柵升起來了。走出去就是沉水迴廊。"},
      {type:"zone-sign",id:"sign-in",x:180,y:300,text:"往上的路在右邊 →"}]};
  addFieldNook(F,ZONES.rooms[F.room]);
  const D=ZONES.rooms[F.room],z=Castle.zone("pro-02");
  z.textures[FIELD_HALL_BG]="assets/hd97/bg/field-hall.webp";
  Castle.registerRoom("pro-02",F.room,{name:D.name,bg:D.bg,ledge:D.ledge,width:D.width,chests:F.chests});
  z.chests.push(...F.chests);z.solved.push(F.flag); /* 沒登記的旗標讀檔時會被清掉；只能往後接 */
  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra}),add=(room,o)=>Castle.setOpenings("pro-02",room,[...Castle.openings(room),o]);
  const shut="鐵柵鎖著：要從信塔頂的絞盤打開。";
  /* 同一側有高低兩個出口：兩個都要寫高度，才不會在塔頂走到地面那一個 */
  Castle.setOpenings("pro-02",F.room,[edge("to-hall5","left","hall-5","to-tower",{y:GROUND_Y}),
    edge("to-r2","left","hall-r2","to-tower",{y:T,need:F.flag,needMsg:shut})]);
  add("hall-5",edge("to-tower","right",F.room,"to-hall5"));
  add("hall-r2",edge("to-tower","right",F.room,"to-r2",{y:GROUND_Y,need:F.flag,needMsg:shut,land:[3040,GROUND_Y]}));
  ZONES.rooms["hall-r2"].width=Castle.roomDef("hall-r2").width=3100; /* 右端接長：落點離「往下：暗管間」的洞太近，按著走回來的人會直接掉下去 */
  ZONES.rooms["hall-5"].things.push({type:"zone-sign",id:"sign-tower",x:1540,y:300,text:"信塔 →"});
  ZONES.rooms["hall-r2"].things.push({type:"zone-sign",id:"sign-tower",x:2970,y:240,text:"信塔 →",when:()=>zoneWorld("pro-02").solved.includes(F.flag)});
}
