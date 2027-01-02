/* 房間的光影（T-120，借 HD-2D 的層次）：遠景模糊、近景清楚且動得快一點、前景模糊剪影、光束與灰塵、燈照到人身上、暗角。
   管：只管好看，不影響碰撞、機關、怪。不管：房間的背景圖怎麼選（rooms/zone-room-view.js）、存檔燈（core/savelamp.js）。
   模糊都先畫進圖裡（assets/hd99/light），遊戲裡只有貼圖，手機不用即時算。要加一間房：在 ROOM_LIGHT 加一筆。
   看得到危險最重要：怪、機關、出口不變暗；前景碰到洞口、高台、牌子就自己淡掉。 */
"use strict";
const LIGHT_ART="assets/hd99/light/";
/* far／near＝同一張背景拆成的遠近兩層；zoom＝近景放大多少（越大動得越快）；base＝近景底邊的高度
   lamps＝近景圖上的燈 [橫向比例, 縱向比例, 光暈大小]；warm＝房間裡的燈 [x, 高度, 照多遠, 顏色]；
   beams＝光束 [近景橫向比例, 寬, 斜度, 濃度]；ivy、hang＝前景 [房間 x, 大小]；clear＝前景要讓開的地方 [從, 到] */
const ROOM_LIGHT={
  court:{far:"rl-court-far",near:"rl-court-near",zoom:1.14,base:540,ambient:0xb4c0e4,
    lamps:[[.064,.63,150],[.258,.64,150],[.447,.645,150],[.484,.71,120]],
    warm:[[385,392,210,0xffe2b0],[820,395,170,0xbfe6ff],[1110,395,170,0xbfe6ff],[1150,410,170,0xffe2b0],[2200,390,200,0xffe2b0],[2400,390,200,0xffe2b0]],
    beams:[[.2,170,-190,.34],[.4,120,-170,.26],[.66,240,-230,.34],[.9,150,-190,.28]],
    ivy:[[60,1],[1000,1.1],[2080,.95],[2960,1.05]],hang:[[520,1],[1120,1.1],[2060,1]],
    clear:[[430,760],[1640,1880]],high:[[60,420],[640,980],[1150,1470],[2180,2420]]}
};
const LIGHT_FILES={"rl-court-far":"court-far","rl-court-near":"court-near","rl-ivy":"fg-ivy","rl-hang":"fg-hang"};
function roomLightArt(key){const d=ROOM_LIGHT[key];return d?[d.far,d.near,"rl-ivy","rl-hang"].map(k=>[k,LIGHT_ART+LIGHT_FILES[k]+".webp"]):[]}

/* 光束與暗角：小張漸層，放大來用 */
function lightTex(s,key,w,h,paint){
  if(!s.textures.exists(key)){const t=s.textures.createCanvas(key,w,h);paint(t.getContext(),w,h);t.refresh()}
  return key;
}
const beamTex=s=>lightTex(s,"rl-beam",64,128,(c,w,h)=>{
  const p=c.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=Math.sin(Math.PI*(x+.5)/w),v=y/h,i=(y*w+x)*4,a=Math.pow(u,1.7)*Math.min(1,v*5)*Math.pow(1-v,1.15);
    p.data[i]=186;p.data[i+1]=212;p.data[i+2]=255;p.data[i+3]=255*a}
  c.putImageData(p,0,0)});
const vignetteTex=s=>lightTex(s,"rl-vignette",234,108,(c,w,h)=>{
  const p=c.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const dx=(x/w-.5)*2,dy=(y/h-.46)*2,i=(y*w+x)*4,r=Math.sqrt(dx*dx*.8+dy*dy*.55),a=Math.max(0,(r-.62)/.62);
    p.data[i]=4;p.data[i+1]=6;p.data[i+2]=20;p.data[i+3]=150*Math.min(1,a*a*1.5)}
  c.putImageData(p,0,0)});

const mixTint=(a,b,k)=>{const m=n=>Math.round(((a>>n)&255)+(((b>>n)&255)-((a>>n)&255))*k);return m(16)<<16|m(8)<<8|m(0)};
/* 人站的地方有多亮：暗處用環境色，越靠近燈越接近燈的顏色（純計算） */
function lightAt(d,x,y){
  let k=0,c=0xffffff;
  for(const [lx,ly,r,color] of d.warm){const near=Math.max(0,1-Math.hypot(lx-x,(ly-y)*.7)/r),v=Math.min(1,near*1.8);if(v>k){k=v;c=color}}
  return mixTint(d.ambient,c,k);
}

class RoomLight{
  static attach(room){
    const d=ROOM_LIGHT[room.key],s=room.s;
    return d&&s.textures.exists(d.far)&&s.textures.exists(d.near)?new RoomLight(room,d):null;
  }
  constructor(room,d){
    const s=this.s=room.s;this.d=d;this.room=room;this.tint=0;this.front=[];this.beams=[];this.dust=[];
    const bg=room._bgImg,add=Phaser.BlendModes.ADD,calm=this.calm=s.fxReduced;
    const scroll=Math.max(1,s.worldW+s.padL+s.padR-1170);
    /* 遠景蓋在原本的背景上，位置、捲動都照它 */
    s.add.image(bg.x,bg.y,d.far).setOrigin(bg.originX,bg.originY).setDisplaySize(bg.displayWidth,bg.displayHeight).setScrollFactor(bg.scrollFactorX,bg.scrollFactorY).setDepth(1.205);
    bg.setVisible(false);this.bg=bg;
    const w=bg.displayWidth*d.zoom,h=bg.displayHeight*d.zoom,sf=(w-1170)/scroll,x0=-s.padL*sf;
    const at=(u,v)=>[x0+u*w,d.base-h+v*h];
    s.add.image(x0,d.base,d.near).setOrigin(0,1).setDisplaySize(w,h).setScrollFactor(sf,0).setDepth(1.3);
    for(const [u,v,r] of d.lamps){
      const [x,y]=at(u,v),glow=s.add.image(x,y,"dress-glow").setDisplaySize(r*1.5,r*1.5).setTint(0xffa24a).setBlendMode(add).setScrollFactor(sf,0).setDepth(1.31).setAlpha(.5);
      /* 地上的反光：拉長、壓扁 */
      s.add.image(x,d.base-h*.118,"dress-glow").setDisplaySize(r*.55,h*.14).setTint(0xffb060).setBlendMode(add).setScrollFactor(sf,0).setDepth(1.31).setAlpha(.42);
      if(!calm)s.tweens.add({targets:glow,alpha:.36,duration:900+u*700,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    for(const [u,bw,lean,a] of d.beams){
      const im=s.add.image(at(u,0)[0],40,beamTex(s)).setOrigin(.5,0).setDisplaySize(bw,470).setAngle(Math.atan2(-lean,470)*-180/Math.PI).setBlendMode(add).setScrollFactor(sf,0).setDepth(1.35).setAlpha(a);
      if(!calm)s.tweens.add({targets:im,alpha:a*.55,duration:4200+bw*9,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    for(const [x,y,r,color] of d.warm)s.add.image(x,GROUND_Y-4,"dress-glow").setDisplaySize(r*1.5,46).setTint(color).setBlendMode(add).setDepth(2.45).setAlpha(.2);
    if(!calm)for(let i=0;i<14;i++){
      const im=s.add.image(0,0,"dress-glow").setBlendMode(add).setDepth(i%3?1.4:10.9).setTint(i%2?0xcfe0ff:0xffe2b4);
      this.dust.push({im,x:i*97%1170,y:120+i*71%330,r:5+i%4*2,v:6+i%5*3,p:i*1.7});
    }
    const fore=(key,list,y,oy,k,tall)=>{for(const [x,size] of list)this.front.push({tall,im:s.add.image(x,y,key).setOrigin(.5,oy).setScale(size*k).setScrollFactor(1.35,0).setDepth(46)})};
    fore("rl-ivy",d.ivy,556,1,.72,false);fore("rl-hang",d.hang,18,0,.66,true);
    s.add.image(0,0,vignetteTex(s)).setOrigin(0).setDisplaySize(1170,540).setScrollFactor(0).setDepth(46.5);
    this.update(s.time.now,16,true);
  }
  /* 前景壓到洞口、高台、牌子就淡掉；別的地方才露出來 */
  hides(f){
    const left=f.im.x-f.im.displayWidth/2-this.s.cameras.main.scrollX*.35,right=left+f.im.displayWidth;
    return (f.tall?this.d.high:this.d.clear).some(([a,b])=>right>a&&left<b);
  }
  update(time,dt,now=false){
    const s=this.s,cam=s.cameras.main,k=now?1:Math.min(1,dt/180);
    for(const f of this.front){const want=this.hides(f)?0:.94;f.im.alpha+=(want-f.im.alpha)*k}
    for(const p of this.dust){
      p.x=(p.x+p.v*dt/1000+1170)%1170;const near=p.im.depth>5;
      p.im.setPosition(cam.scrollX+(p.x-cam.scrollX*(near?.2:-.1)%1170+1170)%1170,p.y+Math.sin(time/1900+p.p)*16).setDisplaySize(p.r*(near?1.7:1),p.r*(near?1.7:1)).setAlpha(.32+.28*Math.sin(time/1300+p.p));
    }
    this.lightHero();
  }
  /* 只動自己上的顏色：受傷閃紅、倒下的灰都不蓋掉 */
  lightHero(){
    const v=this.s.heroVisual,h=this.s.hero;if(!v?.setTint)return;
    if(v.isTinted&&(v.tintTopLeft!==this.tint||v.tintFill))return;
    const t=lightAt(this.d,h.x,h.body.center.y);this.tint=Phaser.Display.Color.GetColor((t>>16)&255,(t>>8)&255,t&255);v.setTint(this.tint);this.tint=v.tintTopLeft;
  }
  detach(){const v=this.s.heroVisual;if(v?.isTinted&&v.tintTopLeft===this.tint)v.clearTint();this.bg?.active&&this.bg.setVisible(true)}
}
if(typeof module!=="undefined")module.exports={lightAt,mixTint,ROOM_LIGHT};
