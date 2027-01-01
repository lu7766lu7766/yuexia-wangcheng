"use strict";
/* v97 探索場地・回信室「書庫天井」（忘了關右邊）。設計：docs/設計稿_探索場地.md。
   主角機關是「敲得動的書梯」：地上的書梯敲一下（或按上）滑到另一頭，梯子上有幾個落腳點，推到哪裡就從哪裡上去；
   最上層有一座吊梯，站上去再敲，人跟著滑過大缺口。頂層的絞盤放下入口邊的固定書階。 */
const FIELD_REPLY={room:"reply-field",flag:"reply-field-winch",chests:["reply-field-ledge","reply-field-aisle","reply-field-top"],
  bg:"field-bg-reply",low:470,mid:140,high:-50,top:-320,nook:{id:"reply-field-nook",x:780,floor:-320}};
const FIELD_LADDER={width:120,speed:300,home:4};

/* {type:"field-ladder",id,x,to,base,h,steps,hang} 書梯：敲一下在 x、to 兩頭之間滑。base＝它站的那一層；h＝梯頂離地多高；steps＝幾個落腳點（平均分，含梯頂，預設 2）。
   hang＝吊在軌道上的吊梯：只有一塊踏板（高度就是 base），沒人站著幾秒後滑回 x */
function fieldLadderPart(room,d){
  const s=room.s,run=runCtl(room),base=d.base??GROUND_Y,hang=!!d.hang,h=hang?0:d.h??220,n=d.steps??2,rungs=hang?[[FIELD_LADDER.width,base]]:Array.from({length:n},(_,i)=>[FIELD_LADDER.width-(i<n-1?20:0),base-Math.round(h*(i+1)/n)]),W=FIELD_LADDER.width,stops=[d.x,d.to],rail=hang?base-250:base;
  /* 軌道與兩頭的擋塊：看得出它只能停在哪 */
  const lo=Math.min(...stops)-W/2,hi=Math.max(...stops)+W/2,ry=hang?rail:base+2;
  s.add.rectangle((lo+hi)/2,ry,hi-lo+16,6,0x5a4218,1).setDepth(hang?2.5:5.4);
  s.add.rectangle((lo+hi)/2,ry-2,hi-lo+16,2,0xd9b45a,.9).setDepth(hang?2.51:5.41);
  for(const x of [lo-8,hi+8])s.add.rectangle(x,ry-4,10,18,0x8c6b30,1).setDepth(hang?2.52:5.42);
  const art=s.add.container(d.x,base).setDepth(hang?6.2:5.6),g=s.add.graphics();art.add(g);
  const plank=(y,w)=>{
    g.fillStyle(0x2a1a10,1).fillRoundedRect(-w/2-2,y-2,w+4,20,4);
    g.fillStyle(0x8a5d33,1).fillRoundedRect(-w/2,y,w,16,3);
    g.fillStyle(0xc58d4e,1).fillRect(-w/2+3,y+1,w-6,3);
    g.fillStyle(0xd9b45a,1);for(const x of [-w/2+8,w/2-8])g.fillCircle(x,y+9,3);
  };
  if(hang){
    g.lineStyle(3,0x98a2cc,.9);for(const x of [-W/2+10,W/2-10])g.lineBetween(x,rail-base,x,0);
    g.fillStyle(0x8c6b30,1);for(const x of [-W/2+10,W/2-10])g.fillCircle(x,rail-base,9);
    plank(0,W);
  }else{
    for(const side of [-1,1]){ /* 兩根側柱：上窄下寬 */
      g.lineStyle(9,0x2a1a10,1).lineBetween(side*(W/2-2),-4,side*(W/2-26),-h);
      g.lineStyle(5,0x76502c,1).lineBetween(side*(W/2-2),-4,side*(W/2-26),-h);
    }
    for(let y=28;y<h-14;y+=28){const half=W/2-2-24*y/h;g.lineStyle(6,0x2a1a10,1).lineBetween(-half,-y,half,-y);g.lineStyle(3,0x9a6c3c,1).lineBetween(-half,-y,half,-y)}
    for(const [w,top] of rungs)plank(top-base,w);
    for(const x of [-W/2+4,W/2-4]){g.fillStyle(0x2b2b33,1).fillCircle(x,-3,9);g.fillStyle(0xb8944a,1).fillCircle(x,-3,3.5)}
  }
  const parts=rungs.map(([w,top])=>{
    const ledge={x1:d.x-w/2,x2:d.x+w/2,top,lift:true},p={ledge,step(){}};
    s.ledges.push(ledge);room.lifts.push(p);return p;
  });
  let at=d.x,goal=0,idle=0,used=false;
  const box={left:0,right:0,top:base-(hang?90:h),bottom:base+4};
  const place=()=>{art.x=at;box.left=at-W/2-8;box.right=at+W/2+8;part.x=at};
  const riding=()=>parts.includes(room.rider);
  const send=to=>{goal=to;idle=0;run.sound("door-locked",at,{rate:.75})};
  const part={x:d.x,y:base-(hang?30:h/2),base,box,parts,r:W/2+44,
    get glowAt(){return [at,base-(hang?96:Math.min(h,150)+24)]},mark:()=>used?"seen":"new",use:()=>room.trigger(part,"use"),
    get moving(){return at!==stops[goal]},
    get stop(){return goal},get worked(){return used},
    act(){if(!part.moving){used=true;send(1-goal)}},
    sync(){}
  };
  parts[0].step=dt=>{
    if(!part.moving){
      if(hang&&goal===1&&!riding()){if((idle+=dt)>=FIELD_LADDER.home)send(0)}else idle=0;
      return;
    }
    const gap=stops[goal]-at,max=FIELD_LADDER.speed*dt,dx=Math.abs(gap)<=max?gap:Math.sign(gap)*max;
    at+=dx;
    for(const p of parts){p.ledge.x1+=dx;p.ledge.x2+=dx}
    if(riding()){const b=s.hero.body;b.position.x+=dx;b.updateCenter();room.lastX+=dx}
    place();
    if(!part.moving){run.sound("land-hard",at,{rate:1.4});s.fxDust?.(at,base+(hang?14:2),.6,.5)}
  };
  place();
  return part;
}
if(typeof Castle!=="undefined")Castle.registerPart("field-ladder",fieldLadderPart);

if(typeof Castle!=="undefined"&&Castle.zone("pro-05")&&typeof ZONES!=="undefined"&&ZONES.rooms["reply-4"]&&typeof FieldRoom!=="undefined"){
  const F=FIELD_REPLY,M=F.mid,H=F.high,T=F.top;FIELD_BLOCKS.push(F);
  const step=(x1,x2,top,more)=>({x1,x2,top,...(x2-x1>260?{tile:true}:{}),...more});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y!==undefined?{y}:{})}),decor=(name,x,y,k)=>({type:"run-decor",id:"decor-"+name+x+(y??""),name,x,...(y!==undefined?{y}:{}),...(k?{k}:{})});
  const chest=(id,x,base)=>({type:"run-cache",id,x,base});
  ZONES.rooms[F.room]={name:"書庫天井",width:2400,rise:650,bg:F.bg,bgTop:true,ledge:"stone",hints:[],
    gaps:[{from:880,to:990}],
    foes:["inkslime","grimoire","quill","gargoyle"],
    platforms:[
      step(570,730,200), /* 進門就看得到的寶箱：在中層缺口正下方。離地 270，二段跳（250）搆不到 */
      step(700,1700,M),step(150,600,M), /* 中層：右段（左半是書牆暗道）、缺口、入口正上方 */
      step(1100,1180,40),step(930,1040,H),step(760,870,H),step(600,700,H), /* 書頂上的快路 */
      step(640,1090,T),step(1720,2320,T)], /* 最上層中間斷開：只有吊梯過得去。離書頂 270：二段跳上不來，要推書梯 */
    /* 絞盤放下的固定書階：從入口直接回中層 */
    steps:[step(30,130,360,{when:F.flag}),step(150,250,250,{when:F.flag})],
    goal:textTable([(w,room)=>room.done(F.flag),"目標：到處看看，入口邊的書階可以直接回到中層"],"目標：推動書梯往上爬，找到最上層的絞盤"),
    intro:"書架一路疊到天花板。地上的書梯敲一下就會滑走。",
    things:[
      {type:"run-veil",id:"veil",tint:0x04120e,alpha:.3},
      {type:"b-mood",id:"mood",tint:0xffd59a,veil:.24,shade:0x140a02,motes:"page",glows:[[250,520,0xffb45a,3,.28],[1430,540,0xffb45a,2.4,.22],[2250,520,0xffb45a,3,.28]]},
      {type:"field-shade",id:"shade",x1:730,x2:1080,y1:H+22,y2:M+2},
      {type:"field-front",id:"front",shade:"shade",style:"books",name:"書牆暗道"},
      {type:"run-course",id:"course",waves:[
        {zone:[320,700],y:[380,600],mobs:[[1200,"inkslime"],[1360,"quill"]]},
        {zone:[1300,1700],y:[380,600],mobs:[[2040,"inkslime"],[2250,"grimoire"]]},
        {zone:[1200,1700],y:[60,200],mobs:[[900,"inkslime",false,{top:M}],[780,"grimoire",false,{top:M}]]},
        {zone:[420,620],y:[60,200],mobs:[[170,"quill",false,{top:M}],[880,"gargoyle",false,{top:H}]]},
        {zone:[640,900],y:[-550,-270],mobs:[[1130,"grimoire",false,{top:T}],[1760,"quill",false,{top:T}]]},
        {zone:[1500,1900],y:[-550,-270],mobs:[[2120,"gargoyle",true,{top:T}],[2300,"grimoire",false,{top:T}]]}]},
      {type:"field-ladder",id:"ladder-low",x:2200,to:1850,h:220},
      {type:"field-ladder",id:"ladder-mid",x:230,to:520,base:M,h:345,steps:3},
      {type:"field-ladder",id:"ladder-hang",x:1170,to:1645,base:T,hang:true},
      candle("a",150),candle("b",800),candle("c",1600),candle("d",2320),candle("e",1300,M),candle("f",380,M),candle("g",700,T),candle("h",2050,T),
      decor("books",560),decor("books",1500,undefined,.34),decor("candelabra",2370),decor("books",1560,M,.3),decor("candelabra",1680,M),decor("banner",900,T+30),decor("books",1790,T,.3),
      chest(F.chests[0],650,200),chest(F.chests[1],790,M),chest(F.chests[2],1950,T),
      {type:"field-winch",id:"winch",x:2240,base:T,flag:F.flag,need:["ladder-low","ladder-mid","ladder-hang"],lock:"絞盤鎖著，鏈子連到三座梯子。每一座都要推過，燈才會亮。",say:"鏈子一路往下滑：入口邊的書階放下來了。"},
      {type:"zone-sign",id:"sign-in",x:330,text:"往上的路在右邊 →"},
      {type:"zone-sign",id:"sign-ladder",x:2040,y:230,near:260,text:"書梯敲一下會滑走"},
      {type:"zone-sign",id:"sign-hang",x:970,y:T-200,base:T,near:220,text:"站上吊梯，敲一下 →"}]};
  addFieldNook(F,ZONES.rooms[F.room]);
  const D=ZONES.rooms[F.room],z=Castle.zone("pro-05");
  z.textures[F.bg]="assets/hd97/bg/field-reply.webp";
  Castle.registerRoom("pro-05",F.room,{name:D.name,bg:D.bg,ledge:D.ledge,width:D.width,chests:F.chests});
  z.chests.push(...F.chests);z.solved.push(F.flag); /* 沒登記的旗標讀檔時會被清掉 */
  /* 忘了關往右走就是書庫 */
  const side=(id,dir,to,at)=>({id,dir,to,at});
  Castle.setOpenings("pro-05","reply-4",[...Castle.openings("reply-4"),side("to-field","right",F.room,"to-reply4")]);
  Castle.setOpenings("pro-05",F.room,[side("to-reply4","left","reply-4","to-field")]);
  ZONES.rooms["reply-4"].things.push({type:"zone-sign",id:"sign-field",x:1340,y:220,near:360,text:"書庫天井 →"});
}
