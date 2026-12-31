"use strict";
/* v96 探索場地（使用者：「探索地圖打怪部分我覺得還是不夠」）。設計：docs/設計稿_探索場地.md。
   房間資料多一欄 rise（往上長幾像素）：地面永遠是 GROUND_Y，鏡頭與世界的上緣跟著往上移；沒寫的房間一點都不變。
   場地裡沒有解謎，只有路、怪、寶箱，和一條從上面打通的捷徑。樣板：城牆外壁（城外棧道正上方）。 */
const FieldRoom={
  /* 鏡頭：在高層時把人放在畫面中下方，才不會被上緣的目標文字和小地圖擋住；離開後恢復原樣 */
  view(s){
    const cam=s.cameras.main,up=(s.rise||0)>0;
    if(!cam||!!cam.fieldView===up)return;
    cam.fieldView=up;cam.setFollowOffset(cam.followOffset.x,up?125:0);cam.setDeadzone(cam.deadzone?.width||72,up?90:160);
  },
  /* 遠景：圖放大一點，人往上爬時跟著慢慢往下移，最上層看得到圖的頂端 */
  backdrop(s,im,d){
    const need=540+Math.min(260,d.rise*.36),k=need/im.displayHeight;
    if(k>1){
      im.setScale(im.scaleX*k);
      const scroll=d.width+s.padL+s.padR-1170,over=im.displayWidth-1170,sf=scroll>0?Math.min(1,over/scroll):0;
      im.setScrollFactor(sf,0);im.x=s.padL?-s.padL*sf:-(over-sf*scroll)/2;
    }
    const spare=im.displayHeight-540;
    im.setOrigin(0,0).setScrollFactor(im.scrollFactorX,spare/d.rise).setY(-spare);
  }
};

/* {type:"field-winch",id,x,base,flag,say} 絞盤：按上轉一次，把遠處的鐵柵放下來，之後永遠是開的 */
function fieldWinchPart(room,d){
  const s=room.s,B=d.base??GROUND_Y,done=()=>room.done(d.flag),im=zoneImg(s,done()?"z-lever-on":"z-lever-off",d.x,B-22,88,6.3);
  return {r:60,sign:{x:d.x,y:B-116},
    mark:()=>done()?"seen":"new",
    use(){
      if(done()){room.say0("絞盤已經轉到底了。");return}
      zoneWorld(room.zoneId).solved.push(d.flag);
      if(s.textures.exists("z-lever-on"))im.setTexture("z-lever-on").setScale(88/im.height);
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
  s.add.rectangle(d.x1+w/2,d.y1+h/2,w,h,0x0a0d18,.72).setDepth(1.4); /* 走進去以後，牆裡還是比外面暗 */
  return {shade:g,update(time,dt=16){
    const x=s.hero.x,y=s.hero.body.center.y,into=x>d.x1-30&&x<d.x2+30&&y>d.y1&&y<d.y2+10;
    g.alpha+=((into?0:1)-g.alpha)*Math.min(1,dt/140);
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
if(typeof Castle!=="undefined")for(const [type,part] of [["field-winch",fieldWinchPart],["field-shade",fieldShadePart],["field-frame",fieldFramePart]])Castle.registerPart(type,part);

const FIELD_WALL={room:"outerwall",flag:"wall-winch",chests:["wall-ledge","wall-tunnel","wall-top"],low:470,mid:120,scaffold:0,top:-230};
if(typeof Castle!=="undefined"&&Castle.zone("pro-01")&&typeof ZONES!=="undefined"&&ZONES.rooms.rampart&&typeof CITY_RUN!=="undefined"){
  const F=FIELD_WALL,M=F.mid,U=F.scaffold,T=F.top,step=(x1,x2,top)=>({x1,x2,top,mat:"stone",...(x2-x1>260?{tile:true}:{})});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y!==undefined?{y}:{})}),decor=(name,x,y)=>({type:"run-decor",id:"decor-"+name+x+(y??""),name,x,...(y!==undefined?{y}:{})});
  const chest=(id,x,base)=>({type:"run-cache",id,x,base});
  ZONES.rooms[F.room]={name:"城牆外壁",width:3200,rise:560,bg:"z-bg-rampart",bgTop:true,ledge:"stone",hints:[],gaps:[],
    foes:["hound","archer","raven","skeleton"],
    platforms:[
      step(2350,2490,240), /* 進門就看得到的寶箱：在中層右端的缺口正下方，沒跳過去就會踩到它 */
      step(640,780,355),step(440,580,240), /* 左邊往上 */
      step(300,2340,M),
      step(1130,1880,U), /* 暗道頂上的鷹架 */
      step(2480,2620,M-110),step(2680,2820,M-220),step(2440,2600,T), /* 右邊往上 */
      step(1660,2300,T),step(300,1380,T)],
    goal:(w,room)=>room.done(F.flag)?"目標：到處看看，從左邊的地板口可以直接回棧道起點":"目標：繞上去找絞盤，把左邊的地板口打開",
    intro:"城牆外面搭著三層鷹架。左邊地板有一道鐵柵，絞盤的鏈子一路通到最上面。",
    things:[
      {type:"run-veil",id:"veil",tint:0x071233,alpha:.2,fog:0x6f8fd8,fogAlpha:.3},
      {type:"field-frame",id:"frame",posts:[320,980,1910,2320,2610],top:T},
      {type:"field-shade",id:"shade",x1:1130,x2:1880,y1:U+22,y2:M+2},
      {type:"run-course",id:"course",waves:[
        {zone:[2150,2700],y:[380,600],mobs:[[1900,"hound"],[1720,"skeleton"],[1560,"archer"]]},
        {zone:[1000,1500],y:[380,600],mobs:[[640,"skeleton"],[520,"hound"],[380,"archer"]]},
        {zone:[420,760],y:[60,260],mobs:[[1300,"archer",false,{top:U}],[1720,"archer",false,{top:U}],[1450,"hound",false,{top:M}],[1000,"raven",false,{top:M-90}]]},
        {zone:[1700,2060],y:[-60,260],mobs:[[2480,"raven",false,{top:-60}],[2660,"raven",false,{top:-150}]]},
        {zone:[2380,2640],y:[-330,-160],mobs:[[2000,"hound",false,{top:T}],[1800,"archer",false,{top:T}]]},
        {zone:[1300,1760],y:[-460,-160],mobs:[[900,"hound",false,{top:T}],[640,"archer",true,{top:T}],[1050,"raven",false,{top:T-120}]]}]},
      {type:"run-mover",id:"cradle",x1:1420,x2:1550,top:T,to:{x:100},period:1.8,pause:.8},
      candle("a",2820),candle("b",1300),candle("c",700),candle("d",420,M),candle("e",1240,M),candle("f",1780,M),candle("g",2060,M),candle("h",2200,T),candle("i",1100,T),candle("j",480,T),
      decor("brazier",2700),decor("brazier",860,M),decor("banner",2100,T+30),decor("banner",760,T-150),decor("brazier",560,T),
      chest(F.chests[0],2420,240),chest(F.chests[1],1600,M),chest(F.chests[2],420,T),
      {type:"field-winch",id:"winch",x:340,base:T,flag:F.flag,say:"鏈子一路往下滑：底下那道鐵柵開了。"},
      {type:"zone-sign",id:"sign-in",x:2760,text:"← 往上的路在左邊"}]};
  const D=ZONES.rooms[F.room],z=Castle.zone("pro-01");
  Castle.registerRoom("pro-01",F.room,{name:D.name,bg:D.bg,ledge:D.ledge,width:D.width,chests:F.chests});
  z.chests.push(...F.chests);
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
