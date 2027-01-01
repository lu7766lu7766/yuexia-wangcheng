"use strict";
/* v97 探索場地・分揀室「輸送塔」（廢信坑左邊）。設計：docs/設計稿_探索場地.md。
   主角機關是「會載人的帶子」和「落下的包裹」：帶子有高有低，站上去就跟著走；包裹從滑槽掉下來，
   掉完是一塊會跟著帶子移動的踏腳箱，要踩著它才上得了下一層。最上層的總閘一拉，入口旁的貨架伸出來、地面的帶子倒轉。 */
const FIELD_SORT={room:"sort-field",flag:"sort-switch",chests:["sort-field-ledge","sort-field-tunnel","sort-field-top"],
  bg:"field-bg-sort",low:470,mid:130,fast:-60,top:-260,nook:{id:"sort-field-nook",x:1110,floor:-260}};
const FIELD_PARCEL={key:"f-crate",path:"assets/hd82/crate.webp",size:64,warn:.8,gravity:1500,hurt:.06};
if(typeof RUN_FILES!=="undefined")RUN_FILES["field-chute"]=[[FIELD_PARCEL.key,FIELD_PARCEL.path]];

/* {type:"field-belt",id,x1,x2,top,dir:-1|1,speed,flip} 帶子。top 省略＝鋪在地面（推人）；有 top＝高架的帶子，站上去跟著走。
   flip 是旗標名：旗標成立之後帶子反著走 */
function fieldBeltPart(room,d){
  const s=room.s,run=runCtl(room),top=d.top??GROUND_Y,ground=top>=GROUND_Y,w=d.x2-d.x1,mid=(d.x1+d.x2)/2,speed=d.speed??100;
  const dir=()=>d.flip&&room.done(d.flip)?-d.dir:d.dir,y=top+12;
  let shown=dir();
  const {plate,wheel}=bBeltArt(s,shown);
  if(!ground){ /* 高架：底下一道鐵樑、兩頭各一條吊鏈，看得出是掛著的 */
    const sky=-(room.data.rise||0);
    for(const x of [d.x1+12,d.x2-12])runChain(s,x,2.6,.55).setY(sky).setSize(8,top-sky);
    s.add.rectangle(mid,top+30,w-16,12,0x17151b,1).setDepth(5.42);
    s.add.rectangle(mid,top+25,w-16,3,0x8c6b30,.9).setDepth(5.43);
  }
  const strip=s.add.tileSprite(mid,y,w,26,plate).setDepth(ground?5.45:6.25);
  const rollers=[d.x1,d.x2].map(x=>s.add.image(x,y,wheel).setDepth(ground?5.47:6.27).setScale(.9));
  const carry=dx=>{const b=s.hero.body;b.position.x+=dx;b.updateCenter();room.lastX+=dx};
  const part={span:{x1:d.x1,x2:d.x2,top},vel:()=>dir()*speed,pushing:false,
    update(time,dt){
      if(dir()!==shown){shown=dir();strip.setTexture(bBeltArt(s,shown).plate)}
      if(QuestUi.open)return;
      const sec=Math.min(.05,dt/1000),v=part.vel();
      strip.tilePositionX-=v*sec;
      for(const r of rollers)r.rotation+=v*sec/17;
      if(!ground)return;
      const b=s.hero.body,x=s.hero.x;
      part.pushing=!s.dead&&!s.flying&&b.blocked.down&&Math.abs(b.bottom-GROUND_Y)<6&&x>=d.x1&&x<=d.x2&&s.time.now-run.at>B_BELT.calm;
      if(part.pushing)carry(v*sec);
    }
  };
  if(!ground){
    const ledge=part.ledge={x1:d.x1,x2:d.x2,top,lift:true};
    part.step=dt=>{if(room.rider===part)carry(part.vel()*dt)};
    s.ledges.push(ledge);room.lifts.push(part);
  }
  return part;
}

/* {type:"field-chute",id,x,y,belt,every,phase} 滑槽：每隔 every 秒往帶子 belt 上丟一個包裹。
   落地前地上先出現影子；掉下來的包裹砸到人會痛，落定以後是一塊跟著帶子走的踏腳箱，走到帶子盡頭掉下去 */
function fieldChutePart(room,d){
  const s=room.s,W=FIELD_PARCEL.size,mouth=d.y,every=d.every??3.2,HIDE=GROUND_Y+600,sky=-(room.data.rise||0);
  const belt=()=>room.thing(d.belt);
  /* 滑槽本體：從天花板下來的鐵管，下緣一道銅口 */
  s.add.rectangle(d.x,sky,40,mouth-sky-14,0x1b1a22,1).setOrigin(.5,0).setDepth(2.4);
  s.add.rectangle(d.x-12,sky,5,mouth-sky-14,0x4d4a58,.9).setOrigin(.5,0).setDepth(2.41);
  for(let y=mouth-70;y>sky;y-=120)s.add.rectangle(d.x,y,48,9,0x6e5324,1).setDepth(2.42);
  s.add.rectangle(d.x,mouth-8,W+16,16,0x3a3740,1).setStrokeStyle(2,0x8c6b30,1).setDepth(6.5);
  const shadow=s.add.ellipse(d.x,0,W,14,0x000000,.5).setDepth(6.3).setVisible(false);
  const parcel=()=>{
    const box=s.add.container(0,0).setDepth(6.4).setVisible(false);
    if(s.textures.exists(FIELD_PARCEL.key))box.add(s.add.image(0,0,FIELD_PARCEL.key).setDisplaySize(W+6,W+6));
    else box.add(s.add.rectangle(0,0,W,W,0x6d5438,1).setStrokeStyle(3,0x2b2119,1));
    box.add([s.add.rectangle(0,2,30,20,0xe9dcbb,1).setAngle(-6),s.add.circle(5,5,5,0x8f1f2c,1)]); /* 貼著信封和封蠟：是包裹不是空箱 */
    const ledge={x1:-W,x2:0,top:HIDE,lift:true},p={ledge,state:"idle",t:0,x:d.x,y:mouth,vy:0};
    const put=()=>box.setPosition(p.x,p.y+W/2);
    const end=()=>{p.state="idle";box.setVisible(false);ledge.top=HIDE;ledge.x1=-W;ledge.x2=0};
    p.drop=()=>{p.state="warn";p.t=0;p.x=d.x;p.y=mouth;p.vy=0;ledge.top=HIDE;box.setVisible(true).setAlpha(1);put()};
    p.step=dt=>{
      if(p.state==="idle")return;
      const b=belt().span;p.t+=dt;
      if(p.state==="warn"){if(p.t>=FIELD_PARCEL.warn)p.state="fall";return}
      if(p.state==="fall"){
        p.vy+=FIELD_PARCEL.gravity*dt;p.y+=p.vy*dt;
        if(p.y+W>=b.top){
          p.y=b.top-W;p.state="ride";ledge.x1=p.x-W/2;ledge.x2=p.x+W/2;ledge.top=p.y;
          if(Math.abs(s.hero.x-p.x)<640)playSfx("land-hard",{rate:1.15});
          s.fxDust?.(p.x,b.top+4,.7,.6);
        }else if(runTouch(s,p.x-W/2+10,p.x+W/2-10,p.y+8,p.y+W)){
          const before=s.hp;s.hurtHero(s.foeDmg(Math.round(s.maxhp*FIELD_PARCEL.hurt)),p.x);
          if(s.hp<before)room.say0("被掉下來的包裹砸到了。看到影子先讓開。");
        }
        put();return;
      }
      if(p.state==="ride"){
        const dx=belt().vel()*dt;p.x+=dx;ledge.x1+=dx;ledge.x2+=dx;
        if(room.rider===p){ridden=true;const h=s.hero.body;h.position.x+=dx;h.updateCenter();room.lastX+=dx}
        if(p.x<b.x1||p.x>b.x2){p.state="off";p.vy=0;ledge.top=HIDE}
        put();return;
      }
      p.vy+=FIELD_PARCEL.gravity*dt;p.y+=p.vy*dt;put();box.setAlpha(Math.max(0,1-(p.y-(b.top-W))/150));
      if(p.y>b.top+90)end();
    };
    s.ledges.push(ledge);room.lifts.push(p);
    return p;
  };
  let ridden=false; /* 踩過這條滑槽的包裹 */
  const pool=[parcel(),parcel(),parcel()];
  let clock=(d.phase??0)*every;
  return {pool,get worked(){return ridden},
    update(time,dt=16){
      const warn=pool.some(p=>p.state==="warn"||p.state==="fall");
      shadow.setVisible(warn);if(warn){shadow.y=belt().span.top+2;shadow.setAlpha(.3+.25*Math.sin(time/70))}
      if(QuestUi.open||s.dead)return;
      if((clock-=dt/1000)>0)return;
      clock+=every;
      pool.find(p=>p.state==="idle")?.drop();
    }
  };
}
if(typeof Castle!=="undefined")for(const [type,part] of [["field-belt",fieldBeltPart],["field-chute",fieldChutePart]])Castle.registerPart(type,part);

if(typeof Castle!=="undefined"&&Castle.zone("pro-04")&&typeof ZONES!=="undefined"&&ZONES.rooms["sort-6"]&&typeof FieldRoom!=="undefined"){
  const F=FIELD_SORT,M=F.mid,A=F.fast,T=F.top;FIELD_BLOCKS.push(F);
  const step=(x1,x2,top,more)=>({x1,x2,top,mat:"iron",...(x2-x1>260?{tile:true}:{}),...more});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y!==undefined?{y}:{})}),decor=(name,x,y,k)=>({type:"run-decor",id:"decor-"+name+x+(y??""),name,x,...(y!==undefined?{y}:{}),...(k?{k}:{})});
  const chest=(id,x,base)=>({type:"run-cache",id,x,base});
  const belt=(id,x1,x2,top,dir,speed,more)=>({type:"field-belt",id,x1,x2,top,dir,speed,...more});
  const chute=(id,x,y,on,phase)=>({type:"field-chute",id,x,y,belt:on,every:3.2,phase});
  ZONES.rooms[F.room]={name:"輸送塔",width:2400,rise:560,bg:F.bg,bgTop:true,ledge:"iron",hints:[],
    gaps:[{from:1150,to:1270}],
    foes:["mimic","clockwork","imp","skeleton","gargoyle"],
    platforms:[
      step(640,760,290), /* 練習踩包裹的小台 */
      step(420,560,360),step(230,370,250),step(430,820,M), /* 左邊往上 */
      step(720,800,30), /* 通往上面快帶的踏階 */
      step(890,960,M),step(1380,1980,M), /* 暗道（中間那段是往回拖的帶子） */
      step(1945,2105,240), /* 進門就看得到的寶箱 */
      step(1880,2040,-50),step(2120,2240,-160),step(1760,2060,T), /* 踩著包裹往上 */
      step(900,1220,T),step(180,540,T)],
    /* 總閘拉下才伸出來的貨架：從入口直接回中層 */
    steps:[step(2300,2390,360,{when:F.flag}),step(2170,2270,250,{when:F.flag})],
    goal:textTable([(w,room)=>room.done(F.flag),"目標：到處看看，入口旁的貨架可以直接回到中層"],"目標：往上爬，找到最上層的總閘"),
    intro:"分揀室後面是一座高塔，帶子和包裹一直在跑。最上面有一座總閘。",
    things:[
      {type:"run-veil",id:"veil",tint:0x140805,alpha:.5},
      {type:"b-mood",id:"mood",tint:0xffa862,veil:.2,shade:0x1a0602,motes:"page",glows:[[1210,560,0xff9a4a,2,.4],[2300,520,0xff9a4a,3,.24],[120,520,0xff9a4a,3,.24]]},
      {type:"field-shade",id:"shade",x1:960,x2:1560,y1:A+22,y2:M+2},
      {type:"field-front",id:"front",shade:"shade",style:"steel",name:"檢修夾道"},
      {type:"run-course",id:"course",waves:[
        {zone:[1900,2200],y:[380,600],mobs:[[1620,"clockwork"],[1420,"mimic"]]},
        {zone:[860,1100],y:[380,600],mobs:[[520,"skeleton"],[360,"imp"]]},
        {zone:[430,660],y:[60,200],mobs:[[1440,"mimic",false,{top:M}],[940,"imp",false,{top:M}]]},
        {zone:[880,1200],y:[-200,0],mobs:[[1440,"imp",false,{top:A}],[1540,"gargoyle",false,{top:A}]]},
        {zone:[1640,1960],y:[60,200],mobs:[[2220,"gargoyle",false,{top:M}],[2340,"imp",false,{top:M}]]},
        {zone:[1780,2060],y:[-460,-200],mobs:[[1500,"imp",false,{top:T}],[1000,"clockwork",true,{top:T}]]},
        {zone:[900,1220],y:[-460,-200],mobs:[[660,"gargoyle",false,{top:T}],[300,"clockwork",false,{top:T}]]}]},
      belt("low-back",1500,1900,undefined,1,110,{flip:F.flag}),
      belt("low-parcel",600,900,undefined,-1,100),
      belt("tunnel",960,1380,M,-1,90),
      belt("fast",880,1560,A,1,130),
      belt("dock",2070,2390,M,-1,100),
      belt("top-back",1300,1690,T,1,110),
      belt("top-help",620,820,T,-1,100),
      chute("chute-low",860,250,"low-parcel",.2),
      chute("chute-fast",1100,-200,"fast",.6),
      chute("chute-dock",2340,-40,"dock",.1),
      candle("a",2250),candle("b",1750),candle("c",700,290),candle("d",300),candle("e",480,M),candle("f",1700,M),candle("g",1800,T),candle("h",400,T),
      decor("brazier",2380),decor("big-gear",1760,undefined,.8),decor("brazier",80),decor("big-gear",260,undefined,.55),decor("brazier",560,M),decor("brazier",1960,T),decor("brazier",500,T),
      chest(F.chests[0],2025,240),chest(F.chests[1],1500,M),chest(F.chests[2],960,T),
      {type:"field-winch",id:"winch",x:270,base:T,flag:F.flag,need:["chute-dock"],lock:"總閘鎖著。右邊卸貨帶上的包裹要踩實一次，這盞燈才會亮。",say:"總閘落下：入口旁的貨架推了出來，地上的帶子也倒轉了。"},
      {type:"zone-sign",id:"sign-in",x:2250,text:"← 往上的路在左邊"},
      {type:"zone-sign",id:"sign-parcel",x:1010,y:390,text:"包裹落定了踩得住"}]};
  addFieldNook(F,ZONES.rooms[F.room]);
  const D=ZONES.rooms[F.room],z=Castle.zone("pro-04");
  z.textures[F.bg]="assets/hd97/bg/field-sort.webp";
  Castle.registerRoom("pro-04",F.room,{name:D.name,bg:D.bg,ledge:D.ledge,width:D.width,chests:F.chests});
  z.chests.push(...F.chests);z.solved.push(F.flag); /* 沒登記的旗標讀檔時會被清掉 */
  /* 廢信坑往左走就是塔底 */
  const side=(id,dir,to,at)=>({id,dir,to,at});
  Castle.setOpenings("pro-04","sort-6",[...Castle.openings("sort-6"),side("to-field","left",F.room,"to-sort6")]);
  Castle.setOpenings("pro-04",F.room,[side("to-sort6","right","sort-6","to-field")]);
  ZONES.rooms["sort-6"].things.push({type:"zone-sign",id:"sign-field",x:130,y:300,near:260,text:"← 輸送塔"});
}
