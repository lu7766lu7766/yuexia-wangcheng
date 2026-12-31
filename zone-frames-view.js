"use strict";
/* 第 1 章關 2 懸門畫廊的畫面零件：貼圖表、程式畫的畫／牌／鑰匙、島的徽記、鈴、拱門、盲眼守衛。
   盤面規則在 puzzle-frames.js，房間與操作在 zone-frames.js。
   美術圖在 assets/hd90/frames/，貼圖鍵＝"f-"＋檔名；圖沒載到時退回程式畫的版本。 */
const FRAMES_DIR="assets/hd90/frames/";
const FRAMES_ART=["arch-dead","arch-live","arch-fixed","plaque-moon","plaque-crow","plaque-deer","plaque-key","plaque-chip",
  "bg-gal-front","frame-empty","card-blank","recall-bell","lock-door","lock-door-open",
  "pic-ladder","pic-lamp-on","pic-door","pic-fall","pic-brazier",
  "real-bridge","real-broken","real-steps","real-lamp-on","real-lamp-off","real-door","real-fall","real-brazier",
  "keeper","blind-guard","blind-guard-shake","blind-guard-aside"];
/* 橋和斷橋在畫框裡偏小：原圖是兩倍大，顯示時把中間放大（只改顯示，不改原圖） */
const FRAMES_ZOOM=["bridge","broken"];
/* 三座島的牆面：鍵名不能帶 -bg-（帶了只有房間自己的底圖那張會載入） */
const FRAMES_TEX=Object.fromEntries([...FRAMES_ART.map(n=>["f-"+n,FRAMES_DIR+n+".webp"]),...["moon","crow","deer"].map(n=>["f-wall-"+n,FRAMES_DIR+"bg-gal-"+n+".webp"]),...FRAMES_ZOOM.map(n=>["f-picsrc-"+n,FRAMES_DIR+"pic-"+n+".webp"])]);

const FramesView=(()=>{
  /* 三座島：月＝靛藍、鴉＝紫灰、鹿＝暖棕；一眼認得在哪座 */
  const MARKS={
    "月":{key:"moon",color:0x9fb6ff,css:"#c3d3ff",tint:0x2f45a8},
    "鴉":{key:"crow",color:0xc9a6ff,css:"#ddc8ff",tint:0x6a4a8c},
    "鹿":{key:"deer",color:0xffc27a,css:"#ffd9a8",tint:0x8a5a2c},
    "鑰":{key:"room",color:0xffdf6b,css:"#ffe694",tint:0x2a6a66}, /* 倒影展廳兩扇門通往的鑰匙房 */
    "出":{key:"exit",color:0x8ff0b0,css:"#b8f7cc",tint:0x2f7a55}
  };
  const hex=c=>"#"+c.toString(16).padStart(6,"0");

  /* 島徽：直接用向量畫，縮放到多大都清楚 */
  function emblem(g,mark,x,y,r,color,alpha=1){
    g.lineStyle(Math.max(2,r*.12),color,alpha).strokeCircle(x,y,r);
    g.fillStyle(color,alpha);
    const p=list=>list.map(([px,py])=>({x:x+px*r,y:y+py*r}));
    if(mark==="月"){
      const pts=[];for(let a=60;a<=300;a+=20)pts.push({x:x+Math.cos(a*Math.PI/180)*r*.66+r*.12,y:y+Math.sin(a*Math.PI/180)*r*.66});
      for(let a=280;a>=80;a-=20)pts.push({x:x+Math.cos(a*Math.PI/180)*r*.52+r*.38,y:y+Math.sin(a*Math.PI/180)*r*.57});
      g.fillPoints(pts,true);
    }else if(mark==="鴉"){ /* 展翅的鳥 */
      g.fillPoints(p([[-.74,-.3],[-.4,-.22],[-.16,0],[0,-.34],[.14,-.44],[.34,-.36],[.22,-.24],[.18,0],[.4,-.2],[.74,-.3],[.54,.12],[.26,.26],[.12,.34],[.24,.66],[0,.52],[-.24,.66],[-.12,.34],[-.28,.26],[-.54,.12]]),true);
    }else if(mark==="鑰"){ /* 鑰匙 */
      g.lineStyle(Math.max(3,r*.2),color,alpha).strokeCircle(x-r*.34,y,r*.26);
      g.lineBetween(x-r*.08,y,x+r*.68,y).lineBetween(x+r*.6,y,x+r*.6,y+r*.32).lineBetween(x+r*.36,y,x+r*.36,y+r*.26);
    }else if(mark==="鹿"){ /* 鹿角與鹿頭 */
      g.fillPoints(p([[-.2,-.02],[.2,-.02],[.12,.42],[0,.66],[-.12,.42]]),true);
      g.lineStyle(Math.max(2,r*.12),color,alpha);
      for(const d of [-1,1]){
        g.strokePoints(p([[d*.14,0],[d*.34,-.26],[d*.46,-.66]]));
        g.lineBetween(x+d*r*.32,y-r*.24,x+d*r*.66,y-r*.34);g.lineBetween(x+d*r*.4,y-r*.46,x+d*r*.18,y-r*.68);
      }
    }else{ /* 出口：一扇門 */
      g.fillPoints(p([[-.36,.56],[-.36,-.18],[-.26,-.44],[0,-.58],[.26,-.44],[.36,-.18],[.36,.56]]),true);
    }
  }

  /* ---------- 程式畫的圖（有同名美術就用美術的） ---------- */
  function canvas(s,key,w,h,draw){
    if(!s.textures.exists(key)){const t=s.textures.createCanvas(key,w,h),c=t.getContext();draw(c,w,h);t.refresh()}
    return key;
  }
  const line=(c,color,width,...pts)=>{c.strokeStyle=color;c.lineWidth=width;c.lineCap="round";c.lineJoin="round";c.beginPath();c.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.stroke()};
  /* 畫裡的東西和實物同一輪廓：畫布中心 (55,45) */
  const SHAPES={
    bridge(c){line(c,"#d8d2c2",9,14,62,96,62);line(c,"#d9b465",4,14,38,96,38);for(let x=18;x<=92;x+=18)line(c,"#d9b465",4,x,38,x,60)},
    broken(c){line(c,"#d8d2c2",9,14,56,42,56,48,70);line(c,"#d8d2c2",9,96,56,70,56,60,46);line(c,"#d9b465",4,14,34,40,34);line(c,"#d9b465",4,70,34,96,34);for(const x of [20,34,76,92])line(c,"#d9b465",4,x,34,x,54)},
    waterfall(c){for(const x of [34,45,56,67,77])line(c,"#8bd8ff",5,x,18,x-2,44,x+1,66);line(c,"#e4f7ff",4,24,72,40,66,56,74,72,66,88,72)},
    ladder(c){line(c,"#e2a75a",6,38,14,30,76);line(c,"#e2a75a",6,72,14,80,76);for(const y of [24,38,52,66])line(c,"#e2a75a",5,36-y*.08,y,74+y*.08,y)},
    door(c){c.fillStyle="#ffd98a";c.beginPath();c.moveTo(38,76);c.lineTo(38,40);c.arc(55,40,17,Math.PI,0);c.lineTo(72,76);c.fill();line(c,"#f4ecd8",6,34,76,34,40);line(c,"#f4ecd8",6,76,76,76,40);c.strokeStyle="#f4ecd8";c.beginPath();c.arc(55,40,21,Math.PI,0);c.stroke();line(c,"#f4ecd8",5,26,78,84,78)},
    lamp(c){line(c,"#c9a227",4,55,10,55,30);c.fillStyle="#c9a227";c.beginPath();c.arc(55,46,20,Math.PI,0);c.fill();c.fillStyle="#fff2b0";c.beginPath();c.arc(55,54,10,0,7);c.fill();for(const [x1,y1,x2,y2] of [[55,70,55,80],[36,64,27,72],[74,64,83,72],[30,50,19,50],[80,50,91,50]])line(c,"#ffe27a",4,x1,y1,x2,y2)},
    brazier(c){c.fillStyle="#8a8fa8";c.beginPath();c.moveTo(26,52);c.lineTo(84,52);c.lineTo(68,68);c.lineTo(42,68);c.fill();line(c,"#8a8fa8",5,46,68,38,80);line(c,"#8a8fa8",5,64,68,72,80);c.fillStyle="#ff8a3d";c.beginPath();c.moveTo(38,50);c.quadraticCurveTo(30,30,52,12);c.quadraticCurveTo(50,30,62,24);c.quadraticCurveTo(82,38,70,50);c.fill();c.fillStyle="#ffe27a";c.beginPath();c.moveTo(48,50);c.quadraticCurveTo(44,36,56,28);c.quadraticCurveTo(68,40,62,50);c.fill()}
  };
  const PIC_FILE={waterfall:"fall",lamp:"lamp-on"}; /* 美術工作單的檔名 */
  const source=(s,key)=>s.textures.get(key).getSourceImage();
  /* 畫框照原樣，只把框裡中間那段橋放大鋪滿（手機上欄杆和缺口才看得出來）。原圖 220×180，橋在 y 73～107 */
  const zoomed=(s,shows)=>canvas(s,"f-pic-"+shows,110,90,c=>{
    const im=source(s,"f-picsrc-"+shows);
    c.drawImage(im,0,0,110,90);
    c.drawImage(im,60,65,100,50,15,15,80,60);
  });
  const picture=(s,shows)=>FRAMES_ZOOM.includes(shows)&&s.textures.exists("f-picsrc-"+shows)?zoomed(s,shows):canvas(s,"f-pic-"+(PIC_FILE[shows]||shows),110,90,c=>{
    const g=c.createLinearGradient(0,0,0,90);g.addColorStop(0,"#31506a");g.addColorStop(1,"#1b2a3e");
    c.fillStyle=g;c.fillRect(0,0,110,90);SHAPES[shows](c);
    c.strokeStyle="#c9a227";c.lineWidth=7;c.strokeRect(3.5,3.5,103,83);c.strokeStyle="#5a3d12";c.lineWidth=2;c.strokeRect(8,8,94,74);
  });
  /* 空畫框：框裡墊跟畫作同色的底，牆上的浮雕才不會透出來 */
  const emptyFrame=s=>canvas(s,"f-frame-back",130,110,c=>{
    const art=s.textures.exists("f-frame-empty");
    c.fillStyle="rgba(24,32,44,.9)";c.fillRect(12,12,106,86);
    if(art){c.drawImage(source(s,"f-frame-empty"),0,0,130,110);return}
    c.strokeStyle="#c9a227";c.lineWidth=10;c.strokeRect(5,5,120,100);c.strokeStyle="#6a4a14";c.lineWidth=2;c.strokeRect(11,11,108,88);
  });
  /* 描述牌：字由程式寫 */
  const card=(s,id,text)=>canvas(s,"f-card-"+id,220,64,c=>{ /* 兩倍解析度，顯示時縮一半 */
    if(s.textures.exists("f-card-blank"))c.drawImage(source(s,"f-card-blank"),0,2,220,60);
    else{c.fillStyle="#efe3c2";c.fillRect(0,0,220,64);c.strokeStyle="#7a5a2a";c.lineWidth=4;c.strokeRect(2,2,216,60)}
    c.fillStyle="#2b2438";c.textAlign="center";c.textBaseline="middle";
    let px=32;do{c.font="bold "+px+"px 'PingFang TC','Noto Sans TC',sans-serif";px--}while(c.measureText(text).width>180&&px>22); /* 兩端花邊各留 20 */
    c.fillText(text,110,34);
  });
  const keyArt=s=>canvas(s,"f-plaque-key",52,26,c=>{ /* 有美術就直接用同名貼圖（48×48） */
    c.strokeStyle="#5a3d12";c.lineWidth=9;c.beginPath();c.arc(12,13,8,0,7);c.stroke();line(c,"#5a3d12",9,20,13,48,13);line(c,"#5a3d12",8,40,13,40,22);
    c.strokeStyle="#ffdf6b";c.lineWidth=5;c.beginPath();c.arc(12,13,8,0,7);c.stroke();line(c,"#ffdf6b",5,20,13,48,13);line(c,"#ffdf6b",4,40,13,40,21);line(c,"#ffdf6b",4,47,13,47,19);
  });
  /* 門牌：有美術用美術的（96px），沒有就畫圓牌 */
  function plaque(s,mark){
    const key="f-plaque-"+MARKS[mark].key;
    return s.textures.exists(key)?key:canvas(s,key,96,96,c=>{
      c.fillStyle="#c9a227";c.beginPath();c.arc(48,48,45,0,7);c.fill();c.fillStyle="#241d38";c.beginPath();c.arc(48,48,36,0,7);c.fill();
      c.fillStyle=MARKS[mark].css;c.font="bold 46px 'PingFang TC',sans-serif";c.textAlign="center";c.textBaseline="middle";c.fillText(mark,48,52);
    });
  }

  /* ---------- 場景物件 ---------- */
  /* 寫字的小牌子（固定位置，不跟著頭上符號移動） */
  const tag=(s,x,y,text,opt={})=>s.add.text(x,y,text,{fontFamily:FLOAT_FONT,fontSize:(opt.size||17)+"px",fontStyle:"bold",color:opt.color||"#fff4d6",stroke:"#120a1c",strokeThickness:opt.bg?0:5,
    backgroundColor:opt.bg,padding:opt.bg?{left:8,right:8,top:4,bottom:3}:{top:2,bottom:2}}).setOrigin(.5).setDepth(opt.depth??9.2);
  const paper=(s,x,y,text)=>tag(s,x,y,text,{bg:"#efe3c2",color:"#2b2438",depth:5.6,size:16});

  /* 門裡的對面：拿那一間真的牆面縮小，照門洞的尖拱形狀裁好，底下補地板和透過來的光。wide＝門畫變成的那扇，門洞比較寬 */
  function beyond(s,mark,wide){
    const m=MARKS[mark];
    return canvas(s,"f-beyond-"+m.key+(wide?"-w":""),220,340,c=>{
      const l=wide?34:50,r=220-l,spring=wide?150:160,tip=wide?58:74;
      c.beginPath();c.moveTo(l,336);c.lineTo(l,spring);c.quadraticCurveTo(l+4,tip+34,110,tip);c.quadraticCurveTo(r-4,tip+34,r,spring);c.lineTo(r,336);c.closePath();c.clip();
      c.fillStyle="#0b0c1e";c.fillRect(0,0,220,340);
      const wall=mark==="鑰"?"c1-key-wall":"f-wall-"+m.key;
      if(s.textures.exists(wall)){const im=source(s,wall),sh=im.height*.8,sw=sh*(r-l+8)/(312-tip);c.drawImage(im,im.width/2-sw/2,0,sw,sh,l-4,tip,r-l+8,312-tip)}
      c.globalCompositeOperation="soft-light";c.fillStyle=m.css;c.fillRect(0,0,220,340);
      c.globalCompositeOperation="source-over";
      const haze=c.createRadialGradient(110,196,8,110,196,120);haze.addColorStop(0,m.css);haze.addColorStop(1,"rgba(0,0,0,0)");
      c.globalAlpha=.42;c.fillStyle=haze;c.fillRect(0,0,220,340);c.globalAlpha=1;
      const floor=c.createLinearGradient(0,300,0,336);floor.addColorStop(0,"#565b7c");floor.addColorStop(1,"#20233c");
      c.fillStyle=floor;c.beginPath();c.moveTo(l-4,338);c.lineTo(l+14,302);c.lineTo(r-14,302);c.lineTo(r+4,338);c.closePath();c.fill();
      c.strokeStyle="rgba(10,10,26,.55)";c.lineWidth=2;for(const k of [-.5,0,.5]){c.beginPath();c.moveTo(110+k*(r-l-28),302);c.lineTo(110+k*(r-l+8),338);c.stroke()}
      c.beginPath();c.moveTo(l,317);c.lineTo(r,317);c.stroke();
      const edge=c.createLinearGradient(l,0,r,0);edge.addColorStop(0,"rgba(5,6,18,.75)");edge.addColorStop(.25,"rgba(5,6,18,0)");edge.addColorStop(.75,"rgba(5,6,18,0)");edge.addColorStop(1,"rgba(5,6,18,.75)");
      c.fillStyle=edge;c.fillRect(0,0,220,340);
    });
  }

  /* 拱門：live＝掛了牌（門裡看得到對面）；沒圖就用程式畫。
     kind：fixed＝固定回程門（多一圈鐵箍）；door＝門的畫掛上牆後跑出來的石拱門 */
  function arch(s,x,base,h=170,kind="",road=false){ /* road：立在路口的門樓，門洞是空的，看得到後面真的路 */
    const w=h*110/170,depth=3.4;
    const liveKey=[{fixed:"f-arch-fixed",door:"f-real-door"}[kind],"f-arch-live"].find(k=>k&&s.textures.exists(k));
    const has=s.textures.exists("f-arch-dead")&&!!liveKey;
    const view=s.add.image(x,base+3,beyond(s,"月",false)).setOrigin(.5,1).setDisplaySize(w,h).setDepth(depth-.1).setVisible(false); /* 門裡看得到對面那一間：墊在拱門圖後面 */
    const im=has?s.add.image(x,base+3,"f-arch-dead").setOrigin(.5,1).setDisplaySize(w,h).setDepth(depth):null;
    const g=has?null:s.add.graphics().setDepth(depth);
    const small=s.add.graphics().setDepth(depth+.05);
    let shown=null;
    function set(mark){
      if(shown===(mark||""))return;shown=mark||"";
      view.setVisible(false);small.clear();
      if(im)im.setTexture(mark?liveKey:"f-arch-dead").setDisplaySize(w,h);
      if(g){g.clear();g.lineStyle(9,mark?0xd9b465:0x6c6486,1);g.beginPath();g.moveTo(x-w/2+6,base);g.lineTo(x-w/2+6,base-h+w/2);g.arc(x,base-h+w/2,w/2-6,Math.PI,0);g.lineTo(x+w/2-6,base);g.strokePath();if(!mark){g.fillStyle(0x221b38,1).fillRect(x-w/2+10,base-h+w/2,w-20,h-w/2)}}
      if(!mark)return;
      const m=MARKS[mark];view.setTexture(beyond(s,mark,liveKey==="f-real-door")).setDisplaySize(w,h).setVisible(!road);
      if(!road)emblem(small,mark,x,base-h*.42,w*.17,m.color,1);
    }
    set(null);
    return {set,visible(on){view.setVisible(on&&!!shown&&!road);small.setVisible(on);im?.setVisible(on);g?.setVisible(on)}};
  }

  /* 鈴：掛在小石柱上；收回鈴是橘色，歸位鈴是銀白 */
  function bell(s,x,base,kind){
    const color=kind==="reset"?0xe2ddf2:0xffa84a;
    if(s.textures.exists("f-recall-bell")){ /* 同一座鈴；歸位鈴調成冷色，名字寫清楚 */
      const im=s.add.image(x,base-4,"f-recall-bell").setOrigin(.5,1).setDisplaySize(46,70).setDepth(6.4);
      if(kind==="reset")im.setTint(0xb8c8ff);
      return {name:tag(s,x,base-88,kind==="reset"?"歸位鈴":"收回鈴",{size:15,color:kind==="reset"?"#e6e2f4":"#ffcf94"}),g:im};
    }
    const g=s.add.graphics().setDepth(6.4);
    g.fillStyle(0x3b4060,1).fillRect(x-20,base-8,40,10);g.fillStyle(0x6f7aa8,1).fillRect(x-3,base-62,6,56);g.fillRect(x-18,base-64,36,5);
    g.fillStyle(color,1);g.fillPoints([{x:x-16,y:base-28},{x:x-12,y:base-52},{x,y:base-58},{x:x+12,y:base-52},{x:x+16,y:base-28}],true);
    g.fillRect(x-19,base-29,38,6);g.fillCircle(x,base-19,4.5);
    g.fillStyle(0xffffff,.45).fillRect(x-8,base-48,4,16);
    const name=tag(s,x,base-78,kind==="reset"?"歸位鈴":"收回鈴",{size:15,color:kind==="reset"?"#e6e2f4":"#ffcf94"});
    return {name,g};
  }

  /* 石像人物：看守人與盲眼守衛（圖到之前用程式畫），蒙著眼 */
  function statue(s,x,base,h,key){
    if(key&&s.textures.exists(key)){const im=s.add.image(x,base,key).setOrigin(.5,1).setDepth(5.4);return im.setScale(h/im.height)}
    const k=h/150,c=s.add.container(x,base).setDepth(5.4),g=s.add.graphics();
    const poly=(color,pts)=>{g.fillStyle(color,1).fillPoints(pts.map(([px,py])=>({x:px*k,y:py*k})),true)};
    g.fillStyle(0x000000,.4).fillEllipse(0,2*k,84*k,14*k);
    poly(0x565b7c,[[-34,0],[-28,-62],[-16,-100],[16,-100],[28,-62],[34,0]]);
    poly(0x6d739a,[[-20,0],[-14,-60],[-8,-96],[8,-96],[2,-58],[4,0]]);
    g.fillStyle(0x8c92b4,1).fillCircle(0,-118*k,21*k);g.fillStyle(0x2b2140,1).fillRect(-22*k,-126*k,44*k,10*k);
    g.fillStyle(0x6d739a,1).fillRect(-8*k,-106*k,16*k,6*k);
    const hand=s.add.graphics();
    hand.lineStyle(11*k,0x8c92b4,1).lineBetween(14*k,-88*k,44*k,-70*k);hand.fillStyle(0xaab0d0,1).fillCircle(46*k,-69*k,8*k);
    c.add([g,hand]);c.hand=hand;
    return c;
  }

  /* 出口鎖門 */
  function lockDoor(s,x,base){
    if(s.textures.exists("f-lock-door")&&s.textures.exists("f-lock-door-open")){
      const im=s.add.image(x,base+2,"f-lock-door").setOrigin(.5,1).setDisplaySize(110,170).setDepth(3.4);
      return {set:open=>{im.setTexture(open?"f-lock-door-open":"f-lock-door").setDisplaySize(110,170)}};
    }
    const g=s.add.graphics().setDepth(3.4);
    function set(open){
      g.clear();
      g.fillStyle(0x4a3b52,1).fillRect(x-48,base-150,96,150);g.fillStyle(open?0xfff0b8:0x241a30,open?.85:1).fillRect(x-38,base-140,76,140);
      g.lineStyle(6,0xd9b465,1).strokeRect(x-48,base-150,96,150);
      if(!open){g.lineStyle(3,0x6c5a7a,1);for(const dx of [-19,0,19])g.lineBetween(x+dx,base-138,x+dx,base-2);
        g.fillStyle(0xd9b465,1).fillCircle(x,base-78,15);g.fillStyle(0x1d1830,1).fillCircle(x,base-82,5).fillRect(x-3,base-81,6,13)}
    }
    set(false);
    return {set};
  }

  return {MARKS,hex,emblem,canvas,picture,emptyFrame,card,keyArt,plaque,tag,paper,arch,bell,statue,lockDoor,SHAPES};
})();
