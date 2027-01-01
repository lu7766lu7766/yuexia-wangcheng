"use strict";
/* v96 探索場地（使用者：「探索地圖打怪部分我覺得還是不夠」）。設計：docs/設計稿_探索場地.md。
   房間資料多一欄 rise（往上長幾像素）：地面永遠是 GROUND_Y，鏡頭與世界的上緣跟著往上移；沒寫的房間一點都不變。
   場地裡沒有解謎，只有路、怪、寶箱，和一條從上面打通的捷徑。樣板：城牆外壁（城外棧道正上方）。 */
/* 背景圖底部全黑的列數（原圖像素）。拿新的背景圖做往上長的房間時，先看圖底，有黑的就記在這裡 */
const FIELD_BG_DEAD={"z-bg-rampart":205};
const FieldRoom={
  /* 鏡頭：在高層時把人放在畫面中下方，才不會被上緣的目標文字和小地圖擋住；離開後恢復原樣 */
  view(s){
    const cam=s.cameras.main,up=(s.rise||0)>0;
    if(!cam||!!cam.fieldView===up)return;
    cam.fieldView=up;cam.setFollowOffset(cam.followOffset.x,up?125:0);cam.setDeadzone(cam.deadzone?.width||72,up?90:160);
  },
  /* 遠景：圖放大一點，人往上爬時跟著慢慢往下移，最上層看得到圖的頂端 */
  backdrop(s,im,d){
    /* 有些背景圖最下面是一大塊黑（一般房間在畫面外看不到）：當成沒有那幾列，免得在地面露出一條黑 */
    const need=540+Math.min(260,d.rise*.36),art=(im.height-(FIELD_BG_DEAD[d.bg]||0))*im.scaleY,k=need/art;
    if(k>1){
      im.setScale(im.scaleX*k);
      const scroll=d.width+s.padL+s.padR-1170,over=im.displayWidth-1170,sf=scroll>0?Math.min(1,over/scroll):0;
      im.setScrollFactor(sf,0);im.x=s.padL?-s.padL*sf:-(over-sf*scroll)/2;
    }
    const spare=(im.height-(FIELD_BG_DEAD[d.bg]||0))*im.scaleY-540;
    im.setOrigin(0,0).setScrollFactor(im.scrollFactorX,spare/d.rise).setY(-spare);
  }
};

const FIELD_WINCH={key:"field-winch",path:"assets/hd96/field-winch.webp"};
if(typeof RUN_FILES!=="undefined")RUN_FILES["field-winch"]=[[FIELD_WINCH.key,FIELD_WINCH.path]];
/* {type:"field-winch",id,x,base,flag,say,need,lock} 絞盤：按上轉一次，把遠處的鐵柵放下來，之後永遠是開的。
   need＝這間房一定要動過的機關（零件 id，或 {flag} 旗標）；每座一盞小燈，全亮了才轉得動，用飛的、二段跳上來也一樣。lock＝還沒亮齊時說的話 */
function fieldWinchPart(room,d){
  const s=room.s,B=d.base??GROUND_Y,done=()=>room.done(d.flag),art=s.textures.exists(FIELD_WINCH.key);
  const im=art?s.add.image(d.x,B+5,FIELD_WINCH.key).setOrigin(.5,1).setScale(.5).setDepth(5.7).setTint(0xd4d9f0):zoneImg(s,done()?"z-lever-on":"z-lever-off",d.x,B-22,88,6.3);
  const need=d.need||[],met=n=>n.flag?room.done(n.flag):!!room.thing(n)?.worked,left=()=>done()?0:need.filter(n=>!met(n)).length;
  const lamps=need.map((n,i)=>{
    const x=d.x+(i-(need.length-1)/2)*30,y=B-128;
    s.add.circle(x,y,9.5,0x2b2119,1).setStrokeStyle(2.5,0xb08a3a).setDepth(5.8);
    const glow=s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc86a).setDisplaySize(64,64).setDepth(5.79);
    return {n,glow,core:s.add.circle(x,y,6,0x4a5068,1).setDepth(5.81)};
  });
  if(lamps.length)s.add.rectangle(d.x,B-116,lamps.length*30+6,4,0x6e5324,1).setDepth(5.78); /* 燈掛在一根銅桿上 */
  return {r:60,sign:{x:d.x,y:B-152},
    get left(){return left()},
    mark:()=>done()?"seen":left()?"shut":"new",
    update(){for(const l of lamps){const on=done()||met(l.n);l.core.setFillStyle(on?0xffe2a0:0x4a5068);l.glow.setVisible(on)}},
    use(){
      if(done()){room.say0("絞盤已經轉到底了。");return}
      if(left()){playCue("door-locked");room.say0((d.lock||"絞盤還鎖著。")+(need.length>1?`（還差 ${left()} 盞燈）`:""));return}
      zoneWorld(room.zoneId).solved.push(d.flag);
      if(art)s.tweens.add({targets:im,x:d.x+3,duration:45,yoyo:true,repeat:9,onComplete:()=>im.setX(d.x)});
      else if(s.textures.exists("z-lever-on"))im.setTexture("z-lever-on").setScale(88/im.height);
      playCue("gate-open");s.fxRing(d.x,B-50,0xffe694,1.4);s.fxShake?.(180,.004);save(true);room.say0(d.say);
    }};
}
/* {type:"field-shade",x1,x2,y1,y2} 牆裡的暗道：一塊黑，走進去整塊淡掉，外面就看不到裡面有什麼 */
function fieldShadePart(room,d){
  const s=room.s,w=d.x2-d.x1,h=d.y2-d.y1,g=s.add.container(0,0).setDepth(12.4);
  /* 外面看到的是一面石牆，兩頭各一道黑洞口 */
  if(s.textures.exists("raw-floor"))g.add(s.add.tileSprite(d.x1,d.y1,w,h,"raw-floor").setOrigin(0,0).setTileScale(.5).setTint(0x59627a));
  else g.add(s.add.rectangle(d.x1+w/2,d.y1+h/2,w,h,0x1c2230,1));
  for(const [x,o] of [[d.x1,0],[d.x2,1]])for(let i=0;i<5;i++)g.add(s.add.rectangle(x,d.y1+h/2,96-i*17,h,0x03040a,.42).setOrigin(o,.5));
  /* 走進去以後看到的是牆裡的暗石壁，不是外面的夜空 */
  if(s.textures.exists("raw-floor"))s.add.tileSprite(d.x1,d.y1,w,h,"raw-floor").setOrigin(0,0).setTileScale(.5).setTint(0x2a3044).setDepth(1.4);
  else s.add.rectangle(d.x1+w/2,d.y1+h/2,w,h,0x0a0d18,.96).setDepth(1.4);
  let inside=false;
  return {shade:g,update(time,dt=16){
    /* 牆裡的頂是實心的：從底下跳，頭頂到就落下，不會穿到上一層 */
    const b=s.hero.body,over=b.right>d.x1&&b.left<d.x2;
    if(inside&&over&&b.top<d.y1&&b.bottom<=d.y2+6){b.position.y+=d.y1-b.top;b.updateCenter();if(b.velocity.y<0)b.velocity.y=0}
    inside=over&&b.top>=d.y1-.5&&b.bottom<=d.y2+6;
    const x=s.hero.x,y=s.hero.body.center.y,into=x>d.x1-30&&x<d.x2+30&&y>d.y1&&y<d.y2+10;
    g.alpha+=((into?0:1)-g.alpha)*Math.min(1,dt/140);
  }};
}
/* {type:"field-front",shade,style,name} 暗道的外牆照各區長相畫：steel 鋼板、books 書牆、bone 骨石；掛一塊名牌，看得出是地方、不是沒載到圖 */
function fieldFrontPart(room,d){
  const s=room.s,LOOK={steel:[0x2c1c16,0x5a3a26,0xd98a3c],books:[0x1d130c,0x4a3019,0xb8944a],bone:[0x2a241d,0x8d8372,0xcfc3a8]}[d.style];
  return {arrive(){
    const t=room.thing(d.shade),def=t?.def,box=t?.shade;if(!box)return;
    const {x1,y1,x2,y2}=def,w=x2-x1,h=y2-y1,g=s.add.graphics(),[dark,mid,light]=LOOK;
    g.fillStyle(dark,1).fillRect(x1,y1,w,h);
    const ribs=d.style==="bone"&&s.textures.exists("bone-wall"),back=ribs?s.add.container(0,0):null; /* 一根一根脊椎骨並排 */
    if(ribs){back.add(s.add.rectangle(x1,y1,w,h,dark,1).setOrigin(0));const n=Math.round(w/44),k=46/s.textures.get("bone-wall").getSourceImage().width;
      for(let i=0;i<n;i++)back.add(s.add.tileSprite(x1+(i+.5)*w/n,y1,46,h,"bone-wall").setOrigin(.5,0).setTileScale(k).setTilePosition(0,(i*97)%200).setTint(i%2?0xb8ab98:0xd8ccb8));box.add(back);g.clear()}
    if(ribs){}else if(d.style==="steel"){
      const n=Math.round(w/120),each=w/n;
      for(let i=0;i<n;i++){const x=x1+i*each;g.fillStyle(mid,1).fillRect(x+4,y1+8,each-8,h-16);g.fillStyle(0xffffff,.07).fillRect(x+4,y1+8,each-8,5);
        g.lineStyle(3,dark,.7).lineBetween(x+14,y2-18,x+each-14,y1+18);g.fillStyle(light,.8);for(const [a,b] of [[14,18],[each-14,18],[14,h-18],[each-14,h-18]])g.fillCircle(x+a,y1+b,3.2)}
    }else if(d.style==="books"){
      const tint=[0x6b2f2a,0x2f4a5c,0x5c5230,0x3d5a3a,0x4d345c,0x7a5a30],rows=3,each=h/rows;
      for(let r=0;r<rows;r++){const foot=y1+(r+1)*each-7;
        for(let x=x1+6,i=r*5;x<x2-14;i++){const bw=9+(i*7)%8,bh=each-16-(i*11)%13;g.fillStyle(tint[(i*5+r)%6],1).fillRect(x,foot-bh,bw,bh);g.fillStyle(light,.55).fillRect(x+2,foot-bh+6,bw-4,2);x+=bw+1}
        g.fillStyle(mid,1).fillRect(x1,foot,w,7);g.fillStyle(light,.35).fillRect(x1,foot,w,1.5)}
    }else for(let y=y1+3,r=0;y<y2-6;y+=32,r++)for(let x=x1+3-(r%2)*34,i=0;x<x2-6;x+=70,i++){
      const a=Math.max(x,x1+3),b=Math.min(x+66,x2-3);if(b-a<10)continue;
      g.fillStyle(mid,1).fillRoundedRect(a,y,b-a,28,6);g.fillStyle(light,.55).fillRoundedRect(a+3,y+2,b-a-6,8,4);if((i+r)%3===0)g.lineStyle(2,dark,.8).lineBetween(a+(b-a)*.4,y+4,a+(b-a)*.55,y+24)}
    for(const [x,o] of [[x1,0],[x2,1]])for(let i=0;i<5;i++)g.fillStyle(0x03040a,.34).fillRect(o?x-(70-i*13):x,y1,70-i*13,h); /* 兩頭是黑洞口 */
    const cx=(x1+x2)/2;
    g.lineStyle(6,dark,1).strokeRect(x1,y1,w,h).lineStyle(2.5,light,.9).strokeRect(x1,y1,w,h);
    g.fillStyle(dark,1).fillRoundedRect(cx-62,y1-14,124,28,6).lineStyle(2,light,1).strokeRoundedRect(cx-62,y1-14,124,28,6);
    box.add(g);box.add(s.add.text(cx,y1,d.name,{fontFamily:FLOAT_FONT,fontSize:"17px",fontStyle:"bold",color:"#fff0c2"}).setOrigin(.5));
  }};
}
/* {type:"field-frame",posts:[x…],top} 鷹架的直柱與繩索：看得出這幾層石台是搭在牆外的 */
const FIELD_POST={key:"field-post",path:"assets/hd96/field-post.webp"};
if(typeof RUN_FILES!=="undefined")RUN_FILES["field-frame"]=[[FIELD_POST.key,FIELD_POST.path]];
function fieldFramePart(room,d){
  const s=room.s,art=s.textures.exists(FIELD_POST.key);
  for(const [i,x] of d.posts.entries()){
    const h=GROUND_Y-d.top;
    if(art){s.add.tileSprite(x,d.top,56,h*2,FIELD_POST.key).setOrigin(.5,0).setScale(.5).setTilePosition(0,i*137).setDepth(2.32);continue}
    s.add.rectangle(x,d.top,14,h,0x2b2119,1).setOrigin(.5,0).setDepth(2.32);
    s.add.rectangle(x-5,d.top,3,h,0x6d5438,.55).setOrigin(.5,0).setDepth(2.33);
    for(let y=d.top+60;y<GROUND_Y-20;y+=120)s.add.rectangle(x,y,22,9,0x8a734c,.8).setDepth(2.34);
  }
  return {};
}
if(typeof Castle!=="undefined")for(const [type,part] of [["field-winch",fieldWinchPart],["field-shade",fieldShadePart],["field-front",fieldFrontPart],["field-frame",fieldFramePart]])Castle.registerPart(type,part);

/* 每一塊探索場地 {room,flag,chests}：都放不進密語，密語提示與測試看這份清單 */
const FIELD_BLOCKS=[];
/* 能力密室：最上層再往上 190 的小台，單跳（約 165）搆不到，二段跳（約 250）或蝙蝠才拿得到。只多一個寶箱，不通往別處。
   房間上緣跟著加高，人站上去時頭和驚嘆號都看得到，蝙蝠也飛得到。要在 registerRoom 之前叫；F.nook＝{id,x,floor:底下那一層的高度}，寶箱接在 F.chests 最後面 */
const FIELD_NOOK_RISE=190;
function addFieldNook(F,room){
  const {id,x,floor}=F.nook,top=floor-FIELD_NOOK_RISE,mat=room.platforms[0].mat;
  room.rise=Math.max(room.rise,250-top);
  F.chests.push(id);room.platforms.push({x1:x-75,x2:x+75,top,nook:true,...(mat?{mat}:{})});
  room.things.push({type:"run-cache",id,x,base:top},
    {type:"zone-sign",id:"sign-nook",x,y:floor-150,base:floor,near:150,text:"太高了，學會新本事再來",when:()=>!abilityHeld("airJump")&&!abilityHeld("bat")});
}
const FIELD_WALL={room:"outerwall",flag:"wall-winch",chests:["wall-ledge","wall-tunnel","wall-top"],low:470,mid:120,scaffold:-60,top:-260};
if(typeof Castle!=="undefined"&&Castle.zone("pro-01")&&typeof ZONES!=="undefined"&&ZONES.rooms.rampart&&typeof CITY_RUN!=="undefined"){
  const F=FIELD_WALL,M=F.mid,U=F.scaffold,T=F.top;FIELD_BLOCKS.push(F);
  const step=(x1,x2,top)=>({x1,x2,top,mat:"stone",...(x2-x1>260?{tile:true}:{})});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y!==undefined?{y}:{})}),decor=(name,x,y)=>({type:"run-decor",id:"decor-"+name+x+(y??""),name,x,...(y!==undefined?{y}:{})});
  const chest=(id,x,base)=>({type:"run-cache",id,x,base});
  ZONES.rooms[F.room]={name:"城牆外壁",width:3200,rise:560,bg:"z-bg-rampart",bgTop:true,ledge:"stone",hints:[],gaps:[],
    foes:["hound","archer","raven","skeleton"],
    platforms:[
      step(2350,2490,240), /* 進門就看得到的寶箱：在中層右端的缺口正下方，沒跳過去就會踩到它 */
      step(640,780,355),step(440,580,240), /* 左邊往上 */
      step(300,2340,M),
      step(1010,1110,M-90),step(1130,1880,U),step(1900,2000,M-90), /* 暗道頂上的鷹架，兩頭各墊一階 */
      step(2480,2620,M-110),step(2440,2600,T), /* 右邊往上：中間那一段靠上下動的吊板 */
      step(1660,2300,T),step(1200,1380,T),step(300,880,T)], /* 中間是兩塊會崩的石台 */
    goal:textTable(
      [(w,room)=>room.done(F.flag),"目標：到處看看，從左邊的地板口可以直接回棧道起點"],
      "目標：往上爬，找到最上層的絞盤"),
    intro:"城牆外面搭著三層鷹架。最上層有一座絞盤，轉開它，就能從左邊直接回棧道起點。",
    things:[
      {type:"run-veil",id:"veil",tint:0x071233,alpha:.2,fog:0x6f8fd8,fogAlpha:.3},
      {type:"field-frame",id:"frame",posts:[320,860,1910,2320,2610],top:T},
      {type:"field-shade",id:"shade",x1:1130,x2:1880,y1:U+22,y2:M+2},
      {type:"run-course",id:"course",waves:[
        {zone:[2150,2700],y:[380,600],mobs:[[1900,"hound"],[1720,"skeleton"],[1560,"archer"]]},
        {zone:[1000,1500],y:[380,600],mobs:[[640,"skeleton"],[520,"hound"],[380,"archer"]]},
        {zone:[420,760],y:[60,260],mobs:[[1300,"archer",false,{top:U}],[1720,"archer",false,{top:U}],[1450,"hound",false,{top:M}],[1000,"raven",false,{top:M-90}]]},
        {zone:[1700,2060],y:[-60,260],mobs:[[2480,"raven",false,{top:-60}],[2660,"raven",false,{top:-150}]]},
        {zone:[2380,2640],y:[-330,-160],mobs:[[2000,"hound",false,{top:T}],[1800,"archer",false,{top:T}]]},
        {zone:[1300,1760],y:[-460,-160],mobs:[[800,"hound",false,{top:T}],[640,"archer",true,{top:T}],[1050,"raven",false,{top:T-120}]]}]},
      {type:"run-mover",id:"cradle",x1:1420,x2:1550,top:T,to:{x:100},period:1.8,pause:.8},
      {type:"run-mover",id:"hoist",x1:2690,x2:2810,top:-20,to:{top:-190},period:1.7,pause:1},
      {type:"run-blade",id:"swing",x:920,y:M+30,len:284},{type:"run-spikes",id:"spike-low",x1:1250,x2:1370},
      {type:"run-spikes",id:"spike-a",x1:1300,x2:1390,top:U},{type:"run-spikes",id:"spike-b",x1:1590,x2:1680,top:U,phase:.5},
      {type:"run-crumble",id:"fall-a",x1:1060,x2:1160,top:T},{type:"run-crumble",id:"fall-b",x1:920,x2:1020,top:T},
      candle("a",2820),candle("b",1300),candle("c",700),candle("d",420,M),candle("e",1240,M),candle("f",1780,M),candle("g",2060,M),candle("h",2200,T),candle("i",1240,T),candle("j",620,T),
      decor("brazier",2700),decor("brazier",740,M),decor("banner",2100,T+30),decor("brazier",700,T),
      chest(F.chests[0],2420,240),chest(F.chests[1],1600,M),chest(F.chests[2],540,T),
      {type:"field-winch",id:"winch",x:380,base:T,flag:F.flag,say:"鏈子一路往下滑：底下那道鐵柵開了。"},
      {type:"zone-sign",id:"sign-in",x:2760,text:"← 往上的路在左邊"}]};
  const D=ZONES.rooms[F.room],z=Castle.zone("pro-01");
  Castle.registerRoom("pro-01",F.room,{name:D.name,bg:D.bg,ledge:D.ledge,width:D.width,chests:F.chests});
  z.chests.push(...F.chests);z.solved.push(F.flag); /* 沒登記的旗標讀檔時會被清掉 */
  /* 棧道：盡頭踩三階石台往上；起點頭頂的鐵柵要從上面打開 */
  const R=ZONES.rooms.rampart,hole=(id,dir,to,at,x,land,extra)=>({id,dir,to,at,pass:"hole",x,land:[land,GROUND_Y],...extra});
  R.platforms=[...R.platforms,step(2640,2800,250),step(2520,2680,140),step(300,440,360),step(500,640,250),step(360,520,140)];
  const lid={need:F.flag,needMsg:"鐵柵蓋著，鏈子通到最上面那一層。"};
  Castle.setOpenings("pro-01","rampart",[...Castle.openings("rampart"),
    hole("to-wall","up",F.room,"to-rampart",2600,2480),hole("to-wall-west","up",F.room,"to-rampart-west",440,320,lid)]);
  Castle.setOpenings("pro-01",F.room,[hole("to-rampart","down","rampart","to-wall",3040,2900) /* 不放在右邊石階底下：跳失誤只會掉回地面，不會掉出房間 */,hole("to-rampart-west","down","rampart","to-wall-west",180,300,lid)]);
  /* 走到跳台那一段才說得出「上面有路」 */
  R.things.push({type:"zone-sign",id:"sign-wall",x:2440,text:"城牆外壁 ↑"});
}
