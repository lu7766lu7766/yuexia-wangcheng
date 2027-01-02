/* 房間的光影（T-120，借 HD-2D 的層次）：遠景模糊、近景清楚且動得快一點、前景模糊剪影、光束與灰塵、燈照到人身上、暗角。
   管：只管好看，不影響碰撞、機關、怪；設定裡的開關也在這裡。不管：每張背景的燈與窗在哪裡（ui/room-light-art.js）、存檔燈（core/savelamp.js）。
   模糊都先畫進圖裡（assets/hd99/light），遊戲裡只有貼圖，手機不用即時算。換背景、加房間不用改這一檔。
   看得到危險最重要：怪、機關、出口不變暗；前景碰到洞口、高台、機關就自己淡掉；解謎盤面與守衛房不放前景。 */
"use strict";
const ROOM_LIGHT={store:"wangcheng-light",zoom:1.12,reach:210,front:1.35};

/* 光束與暗角：小張漸層，放大來用 */
function lightTex(s,key,w,h,pixel){
  if(!s.textures.exists(key)){
    const t=s.textures.createCanvas(key,w,h),c=t.getContext(),p=c.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)p.data.set(pixel(x,y,w,h),(y*w+x)*4);
    c.putImageData(p,0,0);t.refresh();
  }
  return key;
}
const beamTex=s=>lightTex(s,"rl-beam",64,128,(x,y,w,h)=>[255,255,255,255*Math.pow(Math.sin(Math.PI*(x+.5)/w),1.7)*Math.min(1,y/h*5)*Math.pow(1-y/h,1.15)]);
const vignetteTex=s=>lightTex(s,"rl-vignette",234,108,(x,y,w,h)=>{
  const dx=(x/w-.5)*2,dy=(y/h-.46)*2,a=Math.max(0,(Math.sqrt(dx*dx*.8+dy*dy*.55)-.62)/.62);return [4,6,20,150*Math.min(1,a*a*1.5)]});

const mixTint=(a,b,k)=>{const m=n=>Math.round(((a>>n)&255)+(((b>>n)&255)-((a>>n)&255))*k);return m(16)<<16|m(8)<<8|m(0)};
/* 人站的地方有多亮：暗處用環境色，越靠近燈越接近燈的顏色（純計算）。lamps＝[x, 高度, 照多遠, 顏色] */
function lightAt(ambient,lamps,x,y){
  let k=0,c=0xffffff;
  for(const [lx,ly,r,color] of lamps){const near=Math.max(0,1-Math.hypot(lx-x,(ly-y)*.7)/r),v=Math.min(1,near*1.8);if(v>k){k=v;c=color}}
  return mixTint(ambient,c,k);
}
/* 前景要讓開的地方：low＝貼地那排（洞口、坑、機關、出入口），high＝垂下來那排（石台、天花板的洞） */
function lightClear(data,ops,width){
  const low=[],high=[],side=130;
  for(const g of data.gaps||[])low.push([g.from-60,g.to+60]);
  for(const o of ops)if(o.x!==undefined)(o.dir==="up"?high:low).push([o.x-side,o.x+side]);
    else if(o.dir==="left"||o.dir==="right")low.push(o.dir==="left"?[-400,170]:[width-170,width+400]);
  for(const t of data.things||[])if(Number.isFinite(t.x)&&t.type!=="candle")low.push([t.x-90,t.x+90]);
  for(const p of [...data.platforms||[],...data.steps||[]])high.push([p.x1-60,p.x2+60]);
  return {low,high};
}
/* 前景放哪裡：從左到右隔一段放一叢，會被擋到的位置不放 */
function lightSpots(width,clear,half,gap){
  const out=[];
  for(let x=half*.5;x<width;){if(clear.some(([a,b])=>x+half>a&&x-half<b)){x+=40;continue}out.push(x);x+=gap}
  return out;
}

class RoomLight{
  static on=(()=>{try{return localStorage.getItem(ROOM_LIGHT.store)!=="0"}catch(e){return true}})();
  /* 設定裡換：馬上看得到。打開時先把這間的圖載好 */
  static async set(on){
    this.on=!!on;try{localStorage.setItem(ROOM_LIGHT.store,on?"1":"0")}catch(e){}
    this.render();
    const s=typeof battleScene!=="undefined"&&battleScene,room=s?.quest;
    if(!room?._bgImg||room._disposed)return;
    if(!on){room.roomLight?.remove();room.roomLight=null;if(typeof Power!=="undefined")Power._drawn=0;return}
    if(room.roomLight)return;
    await Promise.all(roomLightArt(room.key).filter(([k])=>!s.textures.exists(k)).map(([k,u])=>s.loadSceneImage(k,u,()=>this.on&&s.quest===room&&!room._disposed)));
    if(this.on&&s.quest===room&&!room._disposed&&!room.roomLight)room.roomLight=this.attach(room);
    if(typeof Power!=="undefined")Power._drawn=0;
  }
  static render(){document.querySelectorAll('input[name="roomLight"]').forEach(r=>{r.checked=(r.value==="on")===this.on})}
  static attach(room){
    const bg=room._bgImg,d=this.on&&LIGHT_BG[room.data.bg],s=room.s;
    return d&&bg?.texture&&s.textures.exists("rl-"+room.data.bg+"-far")&&s.textures.exists("rl-"+room.data.bg+"-near")?new RoomLight(room,d):null;
  }
  constructor(room,d){
    const s=this.s=room.s,data=room.data,key=data.bg;this.d=d;this.room=room;this.tint=0;this.all=[];this.front=[];this.dust=[];
    const bg=this.bg=room._bgImg,calm=this.calm=s.fxReduced,add=Phaser.BlendModes.ADD,keep=o=>{this.all.push(o);return o};
    const color=bg.isTinted?bg.tintTopLeft:0xffffff,left=bg.x-bg.originX*bg.displayWidth,top=bg.y-bg.originY*bg.displayHeight;
    /* 背景沒有左右捲（解謎房）或圖上有東西要對準場景（月光泉）：近景照原樣，不放大 */
    const flat=!!data.bgPin||bg.scrollFactorX<=0||bg.scrollFactorX>=1,z=flat?1:ROOM_LIGHT.zoom;
    const w=bg.displayWidth*z,h=bg.displayHeight*z,y=GROUND_Y-(GROUND_Y-top)*z,scroll=Math.max(1,s.worldW+s.padL+s.padR-1170);
    const sfx=flat?bg.scrollFactorX:Math.min(1,(w-1170)/scroll),sfy=data.rise&&!flat?-y/data.rise:bg.scrollFactorY,x=flat?left:s.padL?-s.padL*sfx:-(w-1170-sfx*scroll)/2;
    const pic=(k,px,py,pw,ph,fx,fy,depth)=>keep(s.add.image(px,py,k)).setOrigin(0).setDisplaySize(pw,ph).setScrollFactor(fx,fy).setDepth(depth).setTint(color);
    pic("rl-"+key+"-far",left,top,bg.displayWidth,bg.displayHeight,bg.scrollFactorX,bg.scrollFactorY,1.205);
    pic("rl-"+key+"-near",x,y,w,h,sfx,sfy,1.23);
    bg.setVisible(false);
    /* 解謎房本來就多疊一層提亮：換成疊在新的兩層上 */
    this.lift=s.children.list.find(o=>o.name==="bg-lift");
    if(this.lift){this.lift.setVisible(false);
      pic("rl-"+key+"-far",left,top,bg.displayWidth,bg.displayHeight,bg.scrollFactorX,bg.scrollFactorY,1.206).setBlendMode(add).setAlpha(ZONE_BG_LIFT);
      pic("rl-"+key+"-near",x,y,w,h,sfx,sfy,1.231).setBlendMode(add).setAlpha(ZONE_BG_LIFT)}
    const glow=(gx,gy,gw,gh,c,a,depth,fx=1,fy=1)=>keep(s.add.image(gx,gy,"dress-glow")).setDisplaySize(gw,gh).setTint(c).setBlendMode(add).setScrollFactor(fx,fy).setDepth(depth).setAlpha(a);
    /* 圖上的燈：光暈會呼吸，地上有拉長的反光 */
    for(const [u,v,r,c] of d.lamps){
      const gx=x+u*w,gy=y+v*h,im=glow(gx,gy,r*1.5,r*1.5,c,.5,1.27,sfx,sfy);
      if(!data.rise)glow(gx,GROUND_Y+6,r*.55,h*.13,c,.4,1.27,sfx,sfy);
      if(!calm)s.tweens.add({targets:im,alpha:.34,duration:900+u*700,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    for(const [u,v,bw,lean,a,c] of d.beams){
      const im=keep(s.add.image(x+u*w,y+v*h,beamTex(s))).setOrigin(.5,0).setDisplaySize(bw,Math.max(160,GROUND_Y+30-(y+v*h))).setAngle(lean).setTint(c).setBlendMode(add).setScrollFactor(sfx,sfy).setDepth(1.35).setAlpha(a);
      if(!calm)s.tweens.add({targets:im,alpha:a*.55,duration:4200+bw*9,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    /* 場景裡真的燈：照到人身上；圖上的燈跟著背景捲，每次換算 */
    this.lamps=(data.things||[]).filter(t=>t.type==="candle"&&Number.isFinite(t.x)).map(t=>[t.x,(t.base??GROUND_Y)-90,ROOM_LIGHT.reach,0xffe2b0]);
    for(const [lx] of this.lamps)glow(lx,GROUND_Y-4,ROOM_LIGHT.reach*1.5,46,0xffe2b0,.2,2.45);
    const warm=d.lamps.map(([u,v,r,c])=>[x+u*w,y+v*h,r*1.35,mixTint(c,0xffffff,.55)]);
    this.litBy=()=>{const cam=s.cameras.main;return [...this.lamps,...warm.map(([a,b,r,c])=>[a+cam.scrollX*(1-sfx),b+cam.scrollY*(1-sfy),r,c])]};
    if(!calm)for(let i=0;i<14;i++)this.dust.push({im:keep(s.add.image(0,0,"dress-glow")).setBlendMode(add).setScrollFactor(0).setDepth(i%3?1.4:10.9).setTint(i%2?0xcfe0ff:0xffe2b4),
      x:i*97%1170,y:120+i*71%330,r:5+i%4*2,v:6+i%5*3,p:i*1.7});
    if(!data.safe&&!data.arena&&!data.rise&&!data.bgPin&&d.front)this.foreground(data,d.front,keep);
    keep(s.add.image(0,0,vignetteTex(s))).setOrigin(0).setDisplaySize(1170,540).setScrollFactor(0).setDepth(1.42); /* 只壓暗背景：怪、洞口、字都在它前面 */
    this.update(s.time.now,16,true);
  }
  foreground(data,kind,keep){
    const s=this.s,width=data.width||1170,ops=typeof Passage!=="undefined"?Passage.openings(this.room.key):[];
    this.clear=lightClear(data,ops,width);
    for(const [part,list,y,oy,k,half,gap] of [["low",this.clear.low,556,1,.72,240,900],["high",this.clear.high,18,0,.66,130,760]]){
      const key="rl-fg-"+kind+"-"+part;if(!s.textures.exists(key))continue;
      for(const x of lightSpots(width,list,half,gap)) /* 捲到畫面中間時剛好在 x */
        this.front.push({list,im:keep(s.add.image(585+(x-585)*ROOM_LIGHT.front,y,key)).setOrigin(.5,oy).setScale(k).setScrollFactor(ROOM_LIGHT.front,0).setDepth(46)});
    }
  }
  /* 前景壓到要看清楚的地方就淡掉 */
  hides(f){
    const half=f.im.displayWidth/2,x=f.im.x-this.s.cameras.main.scrollX*(ROOM_LIGHT.front-1);
    return f.list.some(([a,b])=>x+half*.8>a&&x-half*.8<b);
  }
  update(time,dt,now=false){
    const k=now?1:Math.min(1,dt/180),cam=this.s.cameras.main;
    for(const f of this.front){const want=this.hides(f)?0:.94;if(f.im.alpha!==want)f.im.alpha=Math.abs(want-f.im.alpha)<.02?want:f.im.alpha+(want-f.im.alpha)*k;f.im.visible=f.im.alpha>0}
    for(const p of this.dust){
      p.x=(p.x+p.v*dt/1000)%1170;const near=p.im.depth>5,r=p.r*(near?1.7:1);
      p.im.setPosition(((p.x-cam.scrollX*(near?1.2:.4))%1170+1170)%1170,p.y+Math.sin(time/1900+p.p)*16).setDisplaySize(r,r).setAlpha(.32+.28*Math.sin(time/1300+p.p));
    }
    this.lightHero();
  }
  /* 只動自己上的顏色：受傷閃紅、倒下的灰都不蓋掉 */
  lightHero(){
    const v=this.s.heroVisual,h=this.s.hero;if(!v?.setTint||!h?.body)return;
    if(v.isTinted&&(v.tintTopLeft!==this.tint||v.tintFill))return;
    v.setTint(lightAt(this.d.ambient,this.litBy(),h.x,h.body.center.y));this.tint=v.tintTopLeft;
  }
  /* 換房：顏色還回去、背景重新露出來（下一間可能沿用同一張）；圖由換房程式一起清 */
  detach(){const v=this.s.heroVisual;if(v?.isTinted&&v.tintTopLeft===this.tint)v.clearTint();if(this.bg?.active)this.bg.setVisible(true);if(this.lift?.active)this.lift.setVisible(true)}
  remove(){this.detach();for(const o of this.all){this.s.tweens.killTweensOf(o);o.destroy()}this.all.length=this.front.length=this.dust.length=0}
}
/* 這間要載哪些圖；關掉就一張都不載 */
function roomLightArt(key){
  const r=ZONES.rooms[key],d=RoomLight.on&&LIGHT_BG[r?.bg];if(!d)return [];
  const list=[["rl-"+r.bg+"-far",LIGHT_ART+d.art+"-far.webp"],["rl-"+r.bg+"-near",LIGHT_ART+d.art+"-near.webp"]];
  if(d.front&&!r.safe&&!r.arena&&!r.rise&&!r.bgPin)for(const p of ["low","high"])list.push(["rl-fg-"+d.front+"-"+p,LIGHT_ART+"fg-"+d.front+"-"+p+".webp"]);
  return list;
}
if(typeof document!=="undefined"){
  document.getElementById("setLight")?.addEventListener("change",e=>{if(e.target.name==="roomLight")RoomLight.set(e.target.value==="on")});
  RoomLight.render();
}
if(typeof module!=="undefined")module.exports={lightAt,mixTint,lightClear,lightSpots};
