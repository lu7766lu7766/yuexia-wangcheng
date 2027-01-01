/* 原 game.js 拆出，載入順序見 index.html，不可調換。
   本檔：缺圖色塊、長廊石造背景、招式常數、特效小工具、衣服換色。 */
"use strict";
/* ---------- fallback 色塊 sprite 繪製（素材缺失時） ---------- */
function fbCanvas(frames, fw, fh, painter) {
  const c = document.createElement("canvas");
  c.width = fw * frames; c.height = fh;
  const x = c.getContext("2d");
  for (let i = 0; i < frames; i++) { x.save(); x.translate(i * fw, 0); painter(x, i, fw, fh); x.restore(); }
  return c;
}
const FB = {
  hero: (color, cape) => (x, i, w, h) => {
    const bob = i < 4 ? Math.sin(i / 4 * 6.28) * 2 : 0;
    const leg = i >= 4 && i < 12 ? Math.sin((i - 4) / 8 * 6.28) * 10 : (i >= 12 && i < 14 ? 8 : 3);
    x.fillStyle = cape; x.beginPath(); x.moveTo(w * .42, h * .3 + bob);
    x.lineTo(w * .12, h * .92); x.lineTo(w * .45, h * .92); x.closePath(); x.fill();
    x.fillStyle = "#1c2148";
    x.fillRect(w * .38 - leg * .4, h * .68, w * .13, h * .26);
    x.fillRect(w * .52 + leg * .4, h * .68, w * .13, h * .26);
    x.fillStyle = color; x.fillRect(w * .34, h * .3 + bob, w * .32, h * .4);
    x.fillStyle = "#c9a227"; x.fillRect(w * .47, h * .3 + bob, w * .06, h * .4);
    x.fillStyle = "#e8c39a"; x.fillRect(w * .38, h * .1 + bob, w * .24, h * .22);
    x.fillStyle = "#3a2a1a"; x.fillRect(w * .36, h * .06 + bob, w * .28, h * .1);
    if (i >= 14 && i < 20) { /* 攻擊揮劍弧 */
      const a = -1.9 + (i - 14) / 5 * 2.6;
      x.strokeStyle = "#cfd8ff"; x.lineWidth = 5; x.beginPath();
      x.moveTo(w * .62, h * .42);
      x.lineTo(w * .62 + Math.cos(a) * w * .34, h * .42 + Math.sin(a) * h * .34); x.stroke();
      x.strokeStyle = "#7ab8ff88"; x.lineWidth = 9; x.beginPath();
      x.arc(w * .62, h * .42, w * .3, a - .5, a); x.stroke();
    } else { x.strokeStyle = "#cfd8ff"; x.lineWidth = 4; x.beginPath();
      x.moveTo(w * .64, h * .5); x.lineTo(w * .8, h * .72); x.stroke(); }
    if (i >= 20) { x.fillStyle = "#ff000066"; x.fillRect(w * .3, h * .05, w * .42, h * .9); }
  },
  /* 怪的圖都還沒抓到時的替身：一團披著破布的暗影，只看得到眼睛；圖到了就換回真的。不分怪種，所以不畫兵器 */
  skeleton: (x, i, w, h) => {
    const down = i >= 11 ? (i - 10) / 4 : 0, hit = i >= 6 && i < 10 ? (i - 6) / 3 : 0, sway = i < 6 ? Math.sin(i / 6 * 6.28) : 0;
    x.globalAlpha = 1 - down * .8;
    const top = h * (.08 + down * .5), lean = w * (hit * .12 - (i === 10 ? .1 : 0)), cx = w * .5 + lean, foot = h * .95;
    const g = x.createLinearGradient(0, top, 0, foot);
    g.addColorStop(0, "#2b2750"); g.addColorStop(.55, "#15132e"); g.addColorStop(1, "#07060f");
    x.fillStyle = g; x.strokeStyle = i === 10 ? "#ff9a8a" : "#6f7fd0"; x.lineWidth = 1.5; x.lineJoin = "round";
    x.beginPath(); x.moveTo(cx, top);
    x.bezierCurveTo(cx + w * .17, top, cx + w * .16, h * .3 + top * .3, w * .74, h * .5 + top * .3);
    x.lineTo(w * .78 + sway * 3, foot - h * .06);
    for (let k = 0; k < 6; k++) x.lineTo(w * (.72 - k * .09) + sway * 3, k % 2 ? foot : foot - h * .13);
    x.lineTo(w * .2 + sway * 3, foot - h * .04); x.lineTo(w * .27, h * .5 + top * .3);
    x.bezierCurveTo(cx - w * .16, h * .3 + top * .3, cx - w * .17, top, cx, top);
    x.closePath(); x.fill(); x.stroke();
    if (!down) { /* 前臂：出手時往前伸 */
      x.lineWidth = w * .07; x.lineCap = "round"; x.strokeStyle = "#1c1938"; x.beginPath(); x.moveTo(w * .62, h * .48);
      x.lineTo(w * (.72 + hit * .2), h * (.62 - hit * .2)); x.stroke(); }
    x.fillStyle = "#bfe3ff"; x.shadowColor = "#7ab8ff"; x.shadowBlur = 6;
    for (const d of [.02, .11]) { x.beginPath(); x.ellipse(cx + w * d, top + h * .14, w * .024, h * .016, .2, 0, 7); x.fill(); }
    x.shadowBlur = 0;
  },
  boss: (x, i, w, h) => {
    if (i >= 10) { const k = (i - 10) / 5; x.globalAlpha = 1 - k * .75;
      x.translate(0, k * h * .35); }
    const bob = Math.sin((i % 4) / 4 * 6.28) * 4;
    x.fillStyle = "#1c1440"; x.beginPath();
    x.moveTo(w * .5, h * .05 + bob); x.lineTo(w * .78, h * .3 + bob);
    x.lineTo(w * .85, h * .95); x.lineTo(w * .15, h * .95); x.lineTo(w * .22, h * .3 + bob);
    x.closePath(); x.fill();
    x.strokeStyle = "#c9a227"; x.lineWidth = 3; x.stroke();
    x.fillStyle = "#0a0718"; x.beginPath(); x.arc(w * .5, h * .3 + bob, w * .17, 0, 7); x.fill();
    x.fillStyle = "#ffdf6b";
    x.beginPath(); x.arc(w * .44, h * .3 + bob, 4, 0, 7); x.fill();
    x.beginPath(); x.arc(w * .56, h * .3 + bob, 4, 0, 7); x.fill();
    x.fillStyle = "#5b3a1a"; x.fillRect(w * .3, h * .62, w * .42, h * .2);
    x.fillStyle = "#e9e2cf"; x.fillRect(w * .4, h * .58, w * .24, h * .15);
    x.strokeStyle = "#7a1f3d"; x.lineWidth = 2; x.strokeRect(w * .4, h * .58, w * .24, h * .15);
    if (i >= 4 && i < 8) { x.fillStyle = "#e9e2cf";
      x.fillRect(w * .72 + (i - 4) * 6, h * .42, w * .18, h * .11); }
    if (i >= 8 && i < 10) { x.fillStyle = "#ff000055"; x.fillRect(w * .15, h * .05, w * .7, h * .9); }
  },
  wolf: (x, i, w, h) => {
    const leg = Math.sin(i / 6 * 6.28) * 8;
    x.fillStyle = "#4a4a66"; x.beginPath(); x.ellipse(w * .45, h * .58, w * .32, h * .17, 0, 0, 7); x.fill();
    x.fillStyle = "#5a5a7a"; x.fillRect(w * .68, h * .4, w * .2, h * .18);
    x.fillRect(w * .84, h * .5, w * .13, h * .09);
    x.beginPath(); x.moveTo(w * .7, h * .42); x.lineTo(w * .74, h * .28); x.lineTo(w * .8, h * .42); x.fill();
    x.fillStyle = "#ffdf6b"; x.fillRect(w * .76, h * .47, 4, 4);
    x.fillStyle = "#3a3a52";
    x.fillRect(w * .24 - leg * .4, h * .7, w * .09, h * .24);
    x.fillRect(w * .6 + leg * .4, h * .7, w * .09, h * .24);
    x.strokeStyle = "#5a5a7a"; x.lineWidth = 7; x.beginPath();
    x.moveTo(w * .14, h * .52); x.lineTo(w * .02, h * .4); x.stroke();
  },
  bat: (x, i, w, h) => {
    const flap = Math.sin(i / 4 * 6.28) * h * .16;
    x.fillStyle = "#2a1c5e";
    x.beginPath(); x.moveTo(w * .5, h * .45); x.lineTo(w * .04, h * .2 - flap);
    x.lineTo(w * .2, h * .52); x.lineTo(w * .06, h * .6 - flap); x.lineTo(w * .5, h * .62); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(w * .5, h * .45); x.lineTo(w * .96, h * .2 - flap);
    x.lineTo(w * .8, h * .52); x.lineTo(w * .94, h * .6 - flap); x.lineTo(w * .5, h * .62); x.closePath(); x.fill();
    x.fillStyle = "#3a2a7a"; x.fillRect(w * .4, h * .36, w * .2, h * .3);
    x.beginPath(); x.moveTo(w * .42, h * .38); x.lineTo(w * .44, h * .22); x.lineTo(w * .5, h * .38); x.fill();
    x.beginPath(); x.moveTo(w * .5, h * .38); x.lineTo(w * .56, h * .22); x.lineTo(w * .58, h * .38); x.fill();
    x.fillStyle = "#ffdf6b"; x.fillRect(w * .44, h * .46, 4, 4); x.fillRect(w * .53, h * .46, 4, 4);
  },
  mist: (x, i, w, h) => {
    x.globalAlpha = .55; x.fillStyle = "#aeb8dd";
    for (let k = 0; k < 5; k++) { x.beginPath();
      x.ellipse(w * (.3 + k * .11), h * (.55 + Math.sin(i * 3 + k) * .08), w * .17, h * .2, 0, 0, 7); x.fill(); }
    x.globalAlpha = .9; x.fillStyle = "#0a0718";
    x.fillRect(w * .44, h * .48, 5, 7); x.fillRect(w * .55, h * .48, 5, 7);
  },
  candle: (x, i, w, h) => {
    x.fillStyle = "#8a6410"; x.fillRect(w * .2, h * .9, w * .6, h * .07);
    x.fillStyle = "#3a2a1a"; x.fillRect(w * .46, h * .62, w * .08, h * .3);
    x.fillStyle = "#e9e2cf"; x.fillRect(w * .36, h * .34, w * .28, h * .3);
    x.fillStyle = "#cbbfa0"; x.fillRect(w * .36, h * .34, w * .09, h * .3);
    const fl = i ? 3 : -3;
    x.fillStyle = "#ffb84d"; x.beginPath();
    x.ellipse(w * .5 + fl * .4, h * .22, w * .11, h * .14 + fl, 0, 0, 7); x.fill();
    x.fillStyle = "#fff3c4"; x.beginPath();
    x.ellipse(w * .5 + fl * .4, h * .26, w * .05, h * .08, 0, 0, 7); x.fill();
  },
  heart: (x, i, w, h) => {
    x.fillStyle = "#e5484d"; x.beginPath();
    x.moveTo(w * .5, h * .88);
    x.bezierCurveTo(w * .05, h * .55, w * .12, h * .12, w * .34, h * .14);
    x.bezierCurveTo(w * .46, h * .15, w * .5, h * .26, w * .5, h * .32);
    x.bezierCurveTo(w * .5, h * .26, w * .54, h * .15, w * .66, h * .14);
    x.bezierCurveTo(w * .88, h * .12, w * .95, h * .55, w * .5, h * .88); x.fill();
    x.fillStyle = "#ffffffaa"; x.beginPath(); x.arc(w * .32, h * .32, w * .09, 0, 7); x.fill();
  }
};
function fbBg(far) {
  const c = document.createElement("canvas"); c.width = 960; c.height = 540;
  const x = c.getContext("2d");
  if (far) {
    const g = x.createLinearGradient(0, 0, 0, 540);
    g.addColorStop(0, "#141a44"); g.addColorStop(.7, "#0d1130"); g.addColorStop(1, "#1a1230");
    x.fillStyle = g; x.fillRect(0, 0, 960, 540);
    const cols = ["#7a1f3d", "#1f4d7a", "#2e6e4e", "#5b2a86"];
    for (let i = 0; i < 4; i++) {
      const wx = 60 + i * 240;
      x.beginPath(); x.moveTo(wx, 400); x.lineTo(wx, 150);
      x.quadraticCurveTo(wx + 60, 60, wx + 120, 150); x.lineTo(wx + 120, 400); x.closePath();
      x.save(); x.clip();
      for (let r = 0; r < 6; r++) for (let q = 0; q < 3; q++) {
        x.fillStyle = cols[(i + r + q) % 4] + "bb"; x.fillRect(wx + q * 40, 80 + r * 56, 40, 56);
      }
      x.fillStyle = "#f3d27a66"; x.beginPath(); x.arc(wx + 60, 170, 24, 0, 7); x.fill();
      x.restore(); x.strokeStyle = "#c9a227"; x.lineWidth = 4; x.stroke();
    }
    x.fillStyle = "#f3d27a"; x.beginPath(); x.arc(880, 70, 30, 0, 7); x.fill();
    x.fillStyle = "#141a44"; x.beginPath(); x.arc(866, 60, 26, 0, 7); x.fill();
  } else {
    x.clearRect(0, 0, 960, 540);
    for (let i = 0; i < 4; i++) {
      const pxX = 20 + i * 260;
      const pg = x.createLinearGradient(pxX, 0, pxX + 64, 0);
      pg.addColorStop(0, "rgba(5,6,15,.92)"); pg.addColorStop(.5, "rgba(44,52,104,.92)");
      pg.addColorStop(1, "rgba(5,6,15,.92)");
      x.fillStyle = pg; x.fillRect(pxX, 0, 64, 470);
      x.fillStyle = "#c9a227"; x.fillRect(pxX - 6, 44, 76, 12); x.fillRect(pxX - 6, 428, 76, 12);
    }
    x.fillStyle = "#241a3d"; x.fillRect(0, 470, 960, 70);
    for (let i = 0; i < 11; i++) {
      x.fillStyle = i % 2 ? "#2e2150" : "#1d1536"; x.fillRect(i * 90, 474, 88, 62);
    }
    x.fillStyle = "#c9a227"; x.fillRect(0, 468, 960, 4);
  }
  return c;
}

/* ---------- Phaser 戰鬥場景 ---------- */
const WORLD_W = 4400, GROUND_Y = 470;
/* v23 變身示範區（Boss門後，選修不擋主線）：斷橋3600-3780(狼) → 鐵柵欄3950(霧穿/蝠越) → 高台4150(蝠) */
const DEMO={x:3420,bridgeGap:[3600,3780],bridgeCheckpoint:3540,fenceX:3950,fenceH:256, /* 高過全跳加二段（最高 248），非用霧不可；低於高台 260，狼從高台衝出去不會撞到 */

 platform:{x1:4150,x2:4360,top:GROUND_Y-260}};
const BRIDGE_MID=(DEMO.bridgeGap[0]+DEMO.bridgeGap[1])/2;
/* v50 長廊石陽台：站在兩扇門正中間（門距 500＝柱距節奏），避開門牌與線索信封；
   只從上方承接，地面路線照走，三職單段跳上得去、走出邊緣就下來。 */
const BALCONIES=[1450,1950,2450].map(x=>({x1:x-80,x2:x+80,top:GROUND_Y-122}));
/* ===== 城堡石作：從地板素材裁石塊與銅飾帶烘成貼圖（2 倍解析度），素材缺失時退回石色 ===== */
function stoneArt(scene,key,w,h,paint){
  if(!scene.textures.exists(key)){
    const c=document.createElement("canvas");c.width=w*2;c.height=h*2;
    const ctx=c.getContext("2d");ctx.scale(2,2);
    const floor=scene.textures.exists("raw-floor")?scene.textures.get("raw-floor").getSourceImage():null;
    /* 裁地板素材（原圖 1360×340）的一塊貼到指定矩形 */
    const cut=(sx,sy,sw,sh,x,y,dw,dh)=>{
      if(floor)ctx.drawImage(floor,sx,sy,sw,sh,x,y,dw,dh);
      else{ctx.fillStyle="#3d4672";ctx.fillRect(x,y,dw,dh)}};
    const fill=(style,x,y,dw,dh)=>{ctx.fillStyle=style;ctx.fillRect(x,y,dw,dh)};
    const fade=(x0,y0,x1,y1,stops)=>{const g=ctx.createLinearGradient(x0,y0,x1,y1);
      stops.forEach((c,i)=>g.addColorStop(i/(stops.length-1),c));return g};
    paint({ctx,cut,fill,fade});
    scene.textures.addCanvas(key,c);
  }
  return key;
}
const stoneImage=(scene,key,x,y,depth=6)=>scene.add.image(x,y,key).setOrigin(0).setScale(.5).setDepth(depth);
function softShadow(scene,x,y,w,h,alpha){
  if(!scene.textures.exists("stone-shadow"))scene.textures.addCanvas("stone-shadow",fbCanvas(1,64,64,ctx=>{
    const g=ctx.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,"rgba(0,0,0,.9)");g.addColorStop(.55,"rgba(0,0,0,.55)");g.addColorStop(1,"rgba(0,0,0,0)");
    ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  }));
  return scene.add.image(x,y,"stone-shadow").setDisplaySize(w,h).setAlpha(alpha).setDepth(5);
}
/* 石板：h 是可站的厚度（等於碰撞高度），下面再加 8px 線腳；頂緣一條月光冷白邊。 */
function stoneSlab(scene,x1,top,w,h){
  const key=stoneArt(scene,"stone-slab-"+w+"x"+h,w,h+8,({cut,fill,fade})=>{
    cut(525,38,w*2.4,h*2.4,0,0,w,h);
    fill("rgba(150,170,235,.22)",0,0,w,h);
    fill(fade(0,0,0,h,["rgba(0,0,0,0)","rgba(0,0,0,.05)","rgba(0,0,0,.45)"]),0,0,w,h);
    cut(572,274,218,34,8,h-9,w-16,7);                         /* 銅飾帶 */
    fill("#0b0e24",0,h-1,w,2);
    cut(525,120,w*2.4,20,6,h+1,w-12,7);fill("rgba(5,6,20,.45)",6,h+1,w-12,7);
    fill("#eaf3ff",0,0,w,3);fill("rgba(196,218,255,.5)",0,3,w,2);
    fill("rgba(230,240,255,.55)",0,0,1.5,h);fill("rgba(0,0,0,.55)",w-2,3,2,h-3);
  });
  return stoneImage(scene,key,x1,top);
}
/* 尖拱：掛在石板下、兩柱之間，拱內鏤空；讓平台讀成城堡的石廊而不是桌子。 */
function stoneArch(scene,x1,top,w,h){
  const key=stoneArt(scene,"stone-arch-"+w+"x"+h,w,h,({ctx,cut,fill,fade})=>{
    const spandrel=()=>{ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(w,0);ctx.lineTo(w,h);
      ctx.quadraticCurveTo(w*.9,h*.2,w/2,4);ctx.quadraticCurveTo(w*.1,h*.2,0,h);ctx.closePath()};
    ctx.save();spandrel();ctx.clip();
    cut(525,120,w*2.2,h*2.2,0,0,w,h);fill("rgba(150,170,235,.18)",0,0,w,h);
    fill(fade(0,0,0,h,["rgba(0,0,0,.45)","rgba(0,0,0,.1)","rgba(0,0,0,.35)"]),0,0,w,h);
    ctx.restore();
    ctx.lineWidth=1.5;ctx.strokeStyle="rgba(206,222,255,.55)";
    ctx.beginPath();ctx.moveTo(0,h);ctx.quadraticCurveTo(w*.1,h*.2,w/2,4);ctx.quadraticCurveTo(w*.9,h*.2,w,h);ctx.stroke();
  });
  return stoneImage(scene,key,x1,top,5.9);
}
/* 矮欄杆：站在主角身後，扶手刻意不打亮，免得被看成可站的面。 */
function stoneRail(scene,x1,top,w){
  const key=stoneArt(scene,"stone-rail-"+w,w,22,({cut,fill,fade})=>{
    for(let x=6;x<w-8;x+=16){
      cut(60,0,30,120,x+2,4,5,18);cut(640,45,40,30,x,9,9,7);
      fill(fade(x,0,x+9,0,["rgba(190,208,255,.25)","rgba(0,0,0,.25)","rgba(0,0,0,.6)"]),x,4,9,18);
    }
    cut(525,38,w*2.4,14,0,0,w,6);fill("rgba(5,7,24,.3)",0,0,w,6);fill("rgba(196,214,255,.45)",0,0,w,1);
  });
  return stoneImage(scene,key,x1,top-22,5.9);
}
/* 銅燭架（裝飾）：三支蠟燭加一圈暖光。和地面可打破的燭台長得不一樣，免得學生去打它。 */
function stoneCandelabra(scene,cx,base){
  const key=stoneArt(scene,"stone-candelabra",36,44,({ctx,fill})=>{
    const bronze="#b08a45",dark="#3a2a10";
    ctx.lineCap="round";
    for(const [width,color] of [[4.5,dark],[2.2,bronze]]){
      ctx.lineWidth=width;ctx.strokeStyle=color;
      ctx.beginPath();ctx.moveTo(18,42);ctx.lineTo(18,18);
      ctx.moveTo(6,20);ctx.quadraticCurveTo(6,30,18,30);ctx.quadraticCurveTo(30,30,30,20);ctx.stroke();
    }
    fill(dark,10,40,16,4);fill(bronze,11,40,14,2);
    for(const [x,y] of [[6,20],[18,18],[30,20]]){
      fill(dark,x-4,y-1,8,3);fill("#f2e4c0",x-2,y-9,4,8);
      const g=ctx.createRadialGradient(x,y-12,0,x,y-12,5);
      g.addColorStop(0,"#fffbe0");g.addColorStop(.5,"#ffc04d");g.addColorStop(1,"rgba(255,120,20,0)");
      ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(x,y-12,3.2,5.5,0,0,Math.PI*2);ctx.fill();
    }
  });
  const glow=scene.add.ellipse(cx,base-30,62,52,0xffb45e,.14).setDepth(6.1).setBlendMode(Phaser.BlendModes.ADD);
  scene.tweens.add({targets:glow,alpha:.55,scale:1.08,duration:520,yoyo:true,repeat:-1,ease:"Sine.InOut"});
  return scene.add.image(cx,base+1,key).setOrigin(.5,1).setScale(.5).setDepth(6.2);
}
/* 石柱：cx 為柱心，柱頭、柱身、柱礎加柱腳柔影。 */
function stonePillar(scene,cx,top,width){
  const h=GROUND_Y-top,w=width+10;
  const key=stoneArt(scene,"stone-pillar-"+width+"x"+h,w,h,({cut,fill,fade})=>{
    cut(60,0,width*3,340,5,0,width,h);
    fill(fade(5,0,5+width,0,["rgba(200,218,255,.38)","rgba(120,140,210,.14)","rgba(0,0,0,.2)","rgba(0,0,0,.6)"]),5,0,width,h);
    for(const [y,dh] of [[0,9],[h-12,12]]){
      cut(640,45,120,40,0,y,w,dh);
      fill(fade(0,0,w,0,["rgba(190,208,255,.3)","rgba(0,0,0,.1)","rgba(0,0,0,.55)"]),0,y,w,dh);
      fill("rgba(226,238,255,.7)",0,y,w,1.5);
    }
  });
  softShadow(scene,cx,GROUND_Y+3,w*2.1,16,.75);
  return stoneImage(scene,key,cx-w/2,top);
}
/* 斷崖：深坑兩壁是石塊，缺口兩端的橋面斷裂（長廊斷橋與城門分區房間共用） */
function stonePit(scene,x1,x2){
  const gap=x2-x1,made=[stoneImage(scene,stoneArt(scene,"stone-pit-"+gap,gap,70,({cut,fill,fade})=>{
    fill(fade(0,0,0,70,["#141938","#070916","#010104"]),0,0,gap,70);
    for(const [x,dir] of [[0,1],[gap,-1]])for(let i=0;i<4;i++){
      const w=[24,17,21,12][i],left=dir>0?x:x-w;
      cut(540+i*90,50,w*3,54,left,i*18,w,17);fill("rgba(4,6,20,"+(.3+i*.17)+")",left,i*18,w,17);
    }
  }),x1,GROUND_Y)];
  for(const [end,dir] of [[x1,1],[x2,-1]]){ /* dir：往缺口的方向 */
    const slab=stoneArt(scene,"stone-broken"+dir,78,18,({ctx,cut,fill,fade})=>{
      if(dir<0){ctx.translate(78,0);ctx.scale(-1,1)}
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(78,0);ctx.lineTo(70,5);ctx.lineTo(74,9);ctx.lineTo(62,13);ctx.lineTo(64,18);ctx.lineTo(0,18);ctx.closePath();ctx.clip();
      cut(525,38,190,44,0,0,78,18);fill("rgba(150,170,235,.22)",0,0,78,18);
      fill(fade(0,0,0,18,["rgba(0,0,0,0)","rgba(0,0,0,.5)"]),0,0,78,18);
      fill("rgba(196,214,250,.5)",0,0,78,1.5);fill("rgba(170,192,240,.2)",0,1.5,78,1.5); /* 只留一線月光：太白會像沒畫完的線 */
    });
    made.push(stoneImage(scene,slab,dir>0?end-74:end-4,GROUND_Y-8));
  }
  return made;
}
/* 斷橋端的短石柱 */
function stonePillarStub(scene,cx,top,h){
  const key=stoneArt(scene,"stone-stub-"+h,16,h,({cut,fill,fade})=>{
    cut(60,0,40,120,2,0,12,h);cut(640,45,90,40,0,0,16,8);
    fill(fade(0,0,16,0,["rgba(200,218,255,.35)","rgba(0,0,0,.1)","rgba(0,0,0,.6)"]),0,0,16,h);
    fill("#eaf3ff",0,0,16,2);
  });
  return stoneImage(scene,key,cx-8,top);
}
/* 托座：浮台兩端下方的楔形石，讓石台像是從城堡牆面挑出來的。 */
/* 信使飛彈缺圖時的手繪版：96×64，朝左。 */
function boltFallback(scene,key,urgent){
  const g=scene.make.graphics({add:false}),fire=urgent?[0xb4232f,0xff6a3c,0xffe2a8]:[0x5a22b8,0xa45cff,0xf0dcff];
  fire.forEach((c,i)=>{const k=1-i*.28;g.fillStyle(c,.85).fillEllipse(40,34,56*k,40*k).fillTriangle(40,34-20*k,92-i*16,34,40,34+20*k)});
  if(!urgent){g.fillStyle(0xe8d29a,1).fillRoundedRect(20,24,40,20,8);g.lineStyle(3,0x8a6410,1).strokeRoundedRect(20,24,40,20,8)}
  g.generateTexture(key,96,64);g.destroy();
}
function stoneCorbel(scene,cx,top){
  const key=stoneArt(scene,"stone-corbel",26,22,({ctx,cut,fill,fade})=>{
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(26,0);ctx.lineTo(19,13);ctx.lineTo(13,22);ctx.lineTo(7,13);ctx.closePath();ctx.clip();
    cut(640,45,100,85,0,0,26,22);
    fill(fade(0,0,26,0,["rgba(190,208,255,.3)","rgba(0,0,0,.15)","rgba(0,0,0,.6)"]),0,0,26,22);
  });
  return stoneImage(scene,key,cx-13,top);
}
/* 物理步固定為 240 Hz。每職獨立起手、爆發、煞停與收勢。 */
const DASH={invulnerable:240,buffer:120};
/* 三職職技都沒有冷卻。hold 技按住持續生效，放開才結束；minHold 讓極短按也有一小段動作。 */
const CLASS_SKILLS={
  builder:{name:"鐵壁",hold:"guard",minHold:150,cooldown:0,distance:0,phases:[16,48,58,76]},
  mechanic:{name:"爆衝",cooldown:0,distance:200,phases:[12,35,62,76]},
  appraiser:{name:"聚氣",hold:"charge",minHold:120,cooldown:0,distance:0,rate:34,phases:[9,27,53,68]}
};
const BLINK_DISTANCE=460;
/* v42 職技／魔法鍵圖示：viewBox 0 0 36 36，依職業換圖，鍵名 {job}-{skill|magic}。 */
const SKILL_ICONS={
 "builder-skill":"<path d='M18 2.5 31 7v10.5c0 7.6-5.2 13-13 16.2C10.2 30.5 5 25.1 5 17.5V7Z' fill='#f3c94f' stroke='#4a3208' stroke-width='1.5'/><path d='M18 6.2 27.7 9.5v8c0 5.6-3.7 9.7-9.7 12.5Z' fill='#8fa6cf'/><path d='M18 6.2 8.3 9.5v8c0 5.6 3.7 9.7 9.7 12.5Z' fill='#dfe8fa'/><path d='M11 11h3.5v2.5h1.8V11h3.4v2.5h1.8V11H25v6l-1.8 1.5V25H12.8v-6.5L11 17Z' fill='#f3c94f' stroke='#4a3208' stroke-width='1.1' stroke-linejoin='round'/>",
 "builder-magic":"<g transform='rotate(24 20 13)'><rect x='18.3' y='-4' width='3.6' height='17' rx='1.5' fill='#a8692a' stroke='#3a2106' stroke-width='1'/><rect x='9.6' y='9.6' width='20.8' height='13.4' rx='2.2' fill='#f3c94f' stroke='#4a3208' stroke-width='1.7'/><path d='M10.6 10.8h4v11h-4zM25.4 10.8h4v11h-4z' fill='#fff3c4'/></g><path d='M1 26.5h12l3 3.5 3-3.5h16V35H1Z' fill='#77839f' stroke='#1b2030' stroke-width='1'/><path d='M16.5 24.5 13.5 29l3.5 1.5-2.5 5M19 26l5 3.5-1 2.5 4.5 3M13 28l-6 2.5 1 4.5' fill='none' stroke='#1a0d05' stroke-width='4' stroke-linejoin='round' stroke-linecap='round'/><path d='M16.5 24.5 13.5 29l3.5 1.5-2.5 5M19 26l5 3.5-1 2.5 4.5 3M13 28l-6 2.5 1 4.5' fill='none' stroke='#ff9a3d' stroke-width='1.9' stroke-linejoin='round' stroke-linecap='round'/>",
 "mechanic-skill":"<path d='M15 4h10.5v13.5l7 4.2c1.5.9 2 2.3 2 4.3v2.5H13.5V20Z' fill='#c98a45' stroke='#33200c' stroke-width='1.5' stroke-linejoin='round'/><path d='M13.5 28.5h21V32h-21z' fill='#f3c94f' stroke='#33200c' stroke-width='1.2'/><path d='M15 4h10.5v4H15z' fill='#f3c94f' stroke='#33200c' stroke-width='1.2'/><path d='M1.5 12.5h10M3.5 19.5h8M.8 26.5h10' stroke='#7df3ea' stroke-width='3' stroke-linecap='round'/>",
 "mechanic-magic":"<path d='M2 31 15 14 33 4 22 21Z' fill='#ffab58' stroke='#6c3223' stroke-width='1.4'/><path d='m6 9 14 6 10 13-14-7Z' fill='#bf673f' stroke='#5b2d23' stroke-width='1.3'/><path d='m5 28 13-12 12-9-11 12ZM9 11l10 6 7 7-10-6Z' fill='#ffe3b1'/><path d='m19 9 2.4 5.6L27 17l-5.6 2.4L19 25l-2.4-5.6L11 17l5.6-2.4Z' fill='#fff1cc'/>",
 "appraiser-skill":"<circle cx='18' cy='18' r='15.5' fill='#4b1f8f' stroke='#e6c8ff' stroke-width='2.4'/><path d='M27.7 22L31.9 23.7M22 27.7L23.7 31.9M14 27.7L12.3 31.9M8.3 22L4.1 23.7M8.3 14L4.1 12.3M14 8.3L12.3 4.1M22 8.3L23.7 4.1M27.7 14L31.9 12.3' stroke='#c58cff' stroke-width='2'/><circle cx='18' cy='18' r='10.5' fill='#2c0f5e' stroke='#d59bff' stroke-width='1.6'/><path d='M18 8L20.5 15.5L28 18L20.5 20.5L18 28L15.5 20.5L8 18L15.5 15.5Z' fill='#f0d8ff'/><circle cx='18' cy='18' r='2.4' fill='#ffe27a'/>",
 "appraiser-magic":"<path d='M1 1 23 15l-8 8Z' fill='#8f4fe0'/><path d='M7 0 24 14l-4 4ZM0 8l14 14 4-4Z' fill='#dcb0ff'/><path d='m22 10.5 3.3 8.2 8.2 3.3-8.2 3.3L22 33.5l-3.3-8.2L10.5 22l8.2-3.3Z' fill='#ffe27a' stroke='#4a2a08' stroke-width='1.5' stroke-linejoin='round'/><path d='m30 5 1.2 2.8L34 9l-2.8 1.2L30 13l-1.2-2.8L26 9l2.8-1.2Z' fill='#fff3c4'/>"};
function applySkillIcons(job){
  for(const [id,kind] of [["tDash","skill"],["tMagic","magic"]]){
    const svg=document.querySelector("#"+id+" .skill-ico"),body=SKILL_ICONS[job+"-"+kind];
    if(svg&&body&&svg.dataset.icon!==job+"-"+kind){svg.innerHTML=body;svg.dataset.icon=job+"-"+kind}
  }
}
/* recover＝招式放出後還站著的時間；星落要等巨星砸完（放出後 620 ms 落地）才能走動。 */
const MAGIC={
  builder:{name:"地裂",cost:50,cd:2200,startup:400,recover:450,freeze:60,pose:4},
  mechanic:{name:"瞬殺",cost:40,cd:1800,startup:150,recover:250,color:0xe8fbff,pose:8},
  appraiser:{name:"星落",cost:65,cd:2300,startup:430,recover:850,color:0xc498ff,pose:0}
};
/* 瞬殺演出（拔刀一閃、背後才綻放）：時間都從命中那一刻起算（ms）。
   arcs 每一道＝[出現時間, 角度, 弧長, 最寬, 彎度, 偏移x, 偏移y]，以面向右為準；第一道必須是 0（與傷害同一幀），最後一道最大。 */
const BLINK_FX={dim:.45,dimIn:110,dimHold:55,dimOut:95,shatter:150,end:430,reducedEnd:300,maxMarks:8,
  hold:62,close:88,embers:7, /* 每一道停 hold 就收、close 內收乾淨：線條少、收得快，不留一團殘光 */
  arcs:[[0,-24,176,13,.16,-8,10],[44,52,168,12,-.16,14,-10],[96,-38,268,24,.18,2,-8]],
  reducedArcs:[[0,-28,156,16,.2,-6,8],[70,46,192,19,-.2,6,-6]]};
/* 斬弧要落在敵人身上，不是腳邊：碰撞框偏低，往上抬到胸口 */
const blinkChest=t=>t.body?Math.min(t.body.center.y,t.body.bottom-70):t.y-24;
/* v76 星落：四顆小星先落（各自獨立判定），最後一顆巨星砸在敵人頭上。時間都從「放出」起算。
   同樣 1.28 秒站著連打普攻約 5 倍，全中的星落約 11 倍，還能一次掃一整群。 */
const STARFALL={bolt:{n:4,at:150,gap:85,fall:150,dmg:1.55,rx:62,ry:80,lift:58,knock:60},
  main:{at:620,fall:270,dmg:10.6,rx:165,ry:130,lift:92,knock:420},reach:[130,330],near:235,sky:330,fade:900};
const STAR_CRYSTALS={m:[[139,233],[395,185]],f:[[379,243],[362,299]]};
const STAR_ART=[["sigil",512,512],["comet",256,512],["burst",512,384]];
const STAR_DIR=k=>k==="comet"?"assets/hd76/":"assets/hd97/fx/"; /* v97 星陣、爆光的透明度再壓一次，第一次下載少 87 KB，樣子一樣 */
const STAR_VIOLET=0xa56bff, STAR_GOLD=0xffd58b, STAR_CORE=0xfff1db;
/* 每格的位移為順滑曲線相鄰兩點的差，總和等於可用距離。 */
function dashSpeed(distance,step,start,end){
  const u=Math.max(0,Math.min(1,(step-start)/(end-start)));
  const next=Math.max(0,Math.min(1,(step+1-start)/(end-start)));
  const travel=t=>t-Math.sin(t*2*Math.PI)/(2*Math.PI);
  return distance*240*(travel(next)-travel(u));
}
const DOORS=[{id:"pro-01",x:700},{id:"pro-02",x:1200},{id:"pro-03",x:1700},{id:"pro-04",x:2200},{id:"pro-05",x:2700},{id:"boss",x:3150},{id:"rest",x:430},{id:"rest",x:2925}]; /* v80 歇腳間：起點一間、Boss 門前一間，通往同一個房間 */
/* ===== FX 特效系統（攻擊/粒子/殘影/hitstop/shake，素材 assets/sprites2/fx-*.png，
   規格見 fx-atlas.json；素材缺失時 ensureFx 以色塊 fallback，不崩潰） ===== */
const FX_DEFS=[
 {key:"fx-hit-spark",file:"assets/sprites2/fx-hit-spark.png",fw:64,fh:64,frames:5,rate:26,blend:"ADD"},
 {key:"fx-impact-ring",file:"assets/sprites2/fx-impact-ring.png",fw:96,fh:96,frames:5,rate:24,blend:"ADD"},
 {key:"fx-dust",file:"assets/sprites2/fx-dust.png",fw:64,fh:64,frames:6,rate:16,blend:"NORMAL"},
 {key:"fx-ember",file:"assets/sprites2/fx-ember.png",fw:16,fh:16,frames:4,rate:8,blend:"ADD"},
 {key:"fx-letter-trail",file:"assets/sprites2/fx-letter-trail.png",fw:48,fh:48,frames:4,rate:14,blend:"NORMAL"},
 {key:"fx-light-pillar",file:"assets/sprites2/fx-light-pillar.png",fw:96,fh:192,frames:6,rate:14,blend:"ADD"},
 {key:"fx-heart-flash",file:"assets/sprites2/fx-heart-flash.png",fw:64,fh:64,frames:5,rate:18,blend:"ADD"},
 {key:"fx-smoke",file:"assets/sprites2/fx-smoke.png",fw:96,fh:96,frames:6,rate:16,blend:"NORMAL"},
 {key:"fx-particle",file:"assets/sprites2/fx-particle.png",fw:16,fh:16,frames:8,rate:0,blend:"ADD"},
 {key:"fx-door-glow",file:"assets/sprites2/fx-door-glow.png",fw:96,fh:160,frames:4,rate:6,blend:"ADD"}];
const FLOAT_FONT='"Noto Serif TC","PMingLiU","Songti TC",serif';
const FLOAT_SHADOW={offsetX:2,offsetY:3,color:"#000000",blur:0,fill:true};
const FX_MAX_PARTICLES=140,FX_MAX_GHOSTS=24; /* 效能上限：粒子/殘影物件池重用，滿了回收最舊 */
const FX_JOB={
 builder:{ghost:0xc9a227,parts:[0xf3d27a,0xfff4d6,0x7ab8ff]},
 mechanic:{ghost:0xbcc0c4,parts:[0x9fd8e8,0x6a3fd4,0x2e8a7a,0xf3d27a]},
 appraiser:{ghost:0x7b3fd4,parts:[0xc9a0ff,0x7b3fd4,0xfff4d6]}};
const FxUtil={
 clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),
 /* 池槽位：先用閒置；未滿回 -1（新建）；滿了回收最舊 */
 pickSlot(pool,max){for(let i=0;i<pool.length;i++)if(!pool[i].active)return i;
   if(pool.length<max)return -1;
   let old=0;for(let i=1;i<pool.length;i++)if(pool[i].born<pool[old].born)old=i;return old},
 /* 粒子物理一步（dt ms），回傳是否存活 */
 step(p,dt){p.life+=dt;if(p.life>=p.ttl)return false;const s=dt/1000;
   p.vy+=(p.grav||0)*s;
   if(p.drag){const d=Math.max(0,1-p.drag*s);p.vx*=d;p.vy*=d}
   p.x+=p.vx*s;p.y+=p.vy*s;p.angle=(p.angle||0)+(p.spin||0)*dt;
   if(p.shrink)p.scale=Math.max(.01,p.scale-p.shrink*s);return true},
 hitstopMs(crit,kill,boss){return boss?90:kill?90:crit?80:60} /* v14 頓幀60-90ms */
};

/* 衣服換色：同一時間只有主角使用，換裝時改 cloth */
const HeroClothPipeline = typeof Phaser === "undefined" ? null : class extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  constructor(game){super({game,fragShader:CLOTH_FRAG});this.cloth=null}
  onBind(){
    super.onBind?.();const c=this.cloth;
    this.set4f("uCloth",...(c?c.slice(0,4):[0,0,0,0]));this.set2f("uTone",...(c?c.slice(4):[1,1]));
  }
};
