"use strict";
/* v82 城門解謎版 B 批：城樓（月光與鏡子）。每一區三個房間：先教一個規則、再加難、最後混用。
   共用骨架與存檔在 zones.js。存檔只記「哪一題解開了」，半途的鏡子角度不存；重進時照 answer 擺回解好的樣子。 */

/* 線段 a→b 第一次碰到方框的點（月光被木板擋住的位置）；沒碰到回 null */
function zoneCut(a,b,r){
  const dx=b.x-a.x,dy=b.y-a.y;let t0=0,t1=1;
  for(const [p,q] of [[-dx,a.x-r.left],[dx,r.right-a.x],[-dy,a.y-r.top],[dy,r.bottom-a.y]]){
    if(!p){if(q<0)return null;continue}
    const t=q/p;if(p<0){if(t>t1)return null;if(t>t0)t0=t}else{if(t<t0)return null;if(t<t1)t1=t}
  }
  return {x:a.x+dx*t0,y:a.y+dy*t0};
}
/* 罩在大光石上的石罩：兩條鐵鍊吊著，打開時往上拉走。石面用現成的石雕台座裁成拱形，鑲一圈銅邊 */
function zoneHood(room,x,y){
  const s=room.s,key=zoneArt(room,"z-cv-hood",92,74,(ctx,bg,fade)=>{
    ctx.save();zoneArch(ctx,3,3,86,68,46);ctx.clip();
    if(s.textures.exists("z-plinth"))ctx.drawImage(s.textures.get("z-plinth").getSourceImage(),0,0,92,74);else{ctx.fillStyle="#4a4658";ctx.fillRect(0,0,92,74)}
    ctx.fillStyle=fade(0,0,92,74,[[0,"rgba(190,200,240,.25)"],[.45,"rgba(30,30,60,.1)"],[1,"rgba(5,5,20,.6)"]]);ctx.fillRect(0,0,92,74);ctx.restore();
    zoneArch(ctx,3,3,86,68,46);ctx.lineWidth=5;ctx.strokeStyle="#120a1c";ctx.stroke();ctx.lineWidth=2.5;ctx.strokeStyle="#c9a227";ctx.stroke();
    ctx.fillStyle="#6a4416";ctx.beginPath();ctx.arc(46,42,10,0,7);ctx.fill();ctx.fillStyle="#d9b14a";ctx.beginPath();ctx.arc(46,42,6,0,7);ctx.fill();
    ctx.fillStyle="#120a1c";ctx.fillRect(44.5,42,3,9);
  });
  const chains=[-22,22].map(cx=>{const im=zoneLinks(s,0);zoneLay(im,cx,-y,cx,-28,0);im.setTint?.(0x8d8a96);return im});
  return s.add.container(x,y,[...chains,s.add.image(0,0,key).setDisplaySize(92,74).setTint(0xaaa4bc)]).setDepth(6.7);
}
/* 深水裡的主角：在水面以下疊一層同一格的人影（含手上的武器、帽子和拖鞋），外緣描一圈月光色，才不會整個被水蓋掉 */
function zoneSubmerged(room){
  const s=room.s,area=s.add.graphics().setVisible(false),mask=area.createGeometryMask();
  const copy=(depth,alpha)=>s.add.sprite(0,0,"__WHITE").setVisible(false).setDepth(depth).setAlpha(alpha).setMask(mask);
  const set=src=>({src,rim:[[-2,0],[2,0],[0,-2]].map(([x,y])=>({im:copy(10.505,.24).setTintFill(0xbfe6ff),x,y})),body:{im:copy(10.51,.82).setTint(0xc4dcff),x:0,y:0}});
  let sets=null;
  return pool=>{
    const h=s.hero,v=s.heroVisual;if(!h?.body||!v)return;
    sets||=[set(()=>s.heroVisual),set(()=>s.heroWeapon),set(()=>s.heroHat),...[0,1].map(i=>set(()=>s.heroShoes?.[i]))];
    const wet=h.body.bottom-pool.level>60&&h.x>pool.x1-24&&h.x<pool.x2+24;
    area.clear();if(wet)area.fillStyle(0xffffff,1).fillRect(pool.x1,pool.level+2,pool.x2-pool.x1,GROUND_Y+8-pool.level);
    for(const {src,rim,body} of sets){
      const from=src();
      for(const o of [...rim,body]){
        const im=o.im;if(!wet||!from?.visible){im.setVisible(false);continue}
        im.setVisible(true).setTexture(from.texture.key,from.frame.name).setOrigin(from.originX,from.originY).setPosition(from.x+o.x,from.y+o.y)
          .setScale(from.scaleX,from.scaleY).setFlipX(from.flipX).setRotation(from.rotation);
      }
      if(from?.pipeline?.name==="HeroCloth")body.im.setPipeline("HeroCloth");else body.im.resetPipeline?.();
    }
  };
}
/* 畫好的鐵鍊鋪在 a→b 之間（貼圖是直的，轉到線的方向；at＝前面已經鋪了多長，花紋接得起來） */
const ZONE_LINK=.4;
function zoneLinks(s,depth){
  return s.textures.exists("z-bridge-chain")?s.add.tileSprite(0,0,30,30,"z-bridge-chain").setOrigin(.5,0).setScale(ZONE_LINK).setDepth(depth):s.add.rectangle(0,0,30,30,0x6a6258).setOrigin(.5,0).setScale(ZONE_LINK).setDepth(depth);
}
function zoneLay(im,ax,ay,bx,by,at){
  const len=Math.hypot(bx-ax,by-ay),h=Math.max(1,Math.ceil((len+1.5)/ZONE_LINK));
  im.setSize(30,h).setPosition(ax,ay).setRotation(Math.atan2(by-ay,bx-ax)-Math.PI/2);if(im.tilePositionY!==undefined)im.tilePositionY=at/ZONE_LINK;
  return len;
}
/* 還沒解開時才動得了；解開以後卡在正確的樣子，免得回頭亂敲又關上 */
const zoneStuck=(room,text)=>{if(room.puzzleOpen)return false;room.say0(text);return true};
const ZONE_FACE={wall:["z-mirror-wall"],upleft:["z-mirror-up"],upright:["z-mirror-window"],right:["z-mirror-right"],left:["z-mirror-right",true]};

/* 水管、水面、窗框的材質直接從這間房的背景圖裁（背景裡本來就畫著銅管、水和尖拱窗），色調才不會像貼上去的向量圖。
   畫成兩倍解析的小畫布，同一個鍵只畫一次 */
function zoneArt(room,key,w,h,paint){
  const s=room.s;
  if(!s.textures.exists(key)){
    const c=document.createElement("canvas");c.width=w*2;c.height=h*2;
    const ctx=c.getContext("2d");ctx.scale(2,2);
    const bg=s.textures.exists(room.data.bg)?s.textures.get(room.data.bg).getSourceImage():null;
    const fade=(x0,y0,x1,y1,stops)=>{const g=ctx.createLinearGradient(x0,y0,x1,y1);for(const [at,color] of stops)g.addColorStop(at,color);return g};
    paint(ctx,bg,fade);s.textures.addCanvas(key,c);
  }
  return key;
}
/* 水管、水面的材質來源 [圖, 左, 上]。水道房就是背景本身；機房背景裡沒有銅管和水，用同一張水道背景裁下來的小圖，兩區色調才一致 */
function zoneMat(room,bg){
  const t=room.s.textures,own=room.data.node==="engine"&&t.exists("z-water-pipe")&&t.exists("z-water-surface");
  return own?{pipe:[t.get("z-water-pipe").getSourceImage(),0,0],water:[t.get("z-water-surface").getSourceImage(),0,0]}:{pipe:[bg,348,574],water:[bg,0,664]};
}
/* 把一塊畫在暫存畫布上上色再貼回去，才不會把旁邊一起染了（paint 要畫滿整個方框） */
function zoneTinted(hex,w,h,paint){
  const p=document.createElement("canvas");p.width=w*2;p.height=h*2;const q=p.getContext("2d");q.scale(2,2);paint(q);
  q.globalCompositeOperation="color";q.globalAlpha=.72;q.fillStyle=hex;q.fillRect(0,0,w,h);
  q.globalCompositeOperation="source-over";q.globalAlpha=1;return p;
}
/* 一段圓管（橫的）：背景水管的花紋加圓管明暗（上暗、偏上一道反光、下緣最暗） */
function zoneTube(src,hex,w){
  const p=zoneTinted(hex,w,14,q=>{const [img,ox,oy]=src;if(img)for(let x=0;x<w;x+=66)q.drawImage(img,ox+20,oy+4,110,17,x,0,66,14);else{q.fillStyle="#6b5a3a";q.fillRect(0,0,w,14)}});
  const q=p.getContext("2d"),g=q.createLinearGradient(0,0,0,14);
  for(const [at,col] of [[0,"rgba(0,0,0,.45)"],[.3,"rgba(255,244,214,.55)"],[.55,"rgba(255,255,255,.08)"],[1,"rgba(0,0,0,.65)"]])g.addColorStop(at,col);
  q.fillStyle=g;q.fillRect(0,0,w,14);return p;
}
/* 接頭：背景水管上的銅箍 */
function zoneCollar(ctx,src,hex,x,y,angle,w=11,h=22){
  const ring=zoneTinted(hex,11,22,q=>{const [img,ox,oy]=src;if(img)q.drawImage(img,ox,oy,13,25,0,0,11,22);else{q.fillStyle="#8a6a2c";q.fillRect(0,0,11,22)}});
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle="rgba(4,4,10,.65)";ctx.fillRect(-w/2-1,-h/2-1,w+2,h+2);ctx.drawImage(ring,-w/2,-h/2,w,h);
  ring.width=ring.height=0;
  ctx.fillStyle="rgba(255,240,200,.4)";ctx.fillRect(-w/2+1.5,-h/2+3,w-3,1.5);ctx.restore();
}
/* 尖拱路徑：x,y,w,h 是外框，rise 是拱高 */
function zoneArch(ctx,x,y,w,h,rise){
  ctx.beginPath();ctx.moveTo(x,y+h);ctx.lineTo(x,y+rise);ctx.quadraticCurveTo(x,y+rise*.3,x+w/2,y);
  ctx.quadraticCurveTo(x+w,y+rise*.3,x+w,y+rise);ctx.lineTo(x+w,y+h);ctx.closePath();
}
/* 一扇窗：外圈石框照背景裡的窗子裁，裡面換成這裡要看的夜景 */
function zoneWindow(room,key,w,h,src,pane,view){
  return zoneArt(room,key,w,h,(ctx,bg,fade)=>{
    ctx.save();zoneArch(ctx,0,0,w,h,w*.62);ctx.clip();
    if(bg)ctx.drawImage(bg,...src,0,0,w,h);else{ctx.fillStyle="#2b2f45";ctx.fillRect(0,0,w,h)}
    ctx.fillStyle="rgba(150,170,220,.12)";ctx.fillRect(0,0,w,h);ctx.restore();
    const [px,py,pw,ph]=pane;
    ctx.save();zoneArch(ctx,px,py,pw,ph,pw*.66);ctx.clip();
    ctx.fillStyle=fade(0,py,0,py+ph,[[0,"#070c22"],[.6,"#141f47"],[1,"#2a3563"]]);ctx.fillRect(px,py,pw,ph);
    for(let i=0;i<26;i++){ctx.fillStyle="rgba(225,235,255,"+(.25+(i%4)*.18)+")";ctx.fillRect(px+(i*37%pw),py+(i*53%(ph*.62)),1,1)}
    view(ctx,fade,px,py,pw,ph);ctx.restore();
    zoneArch(ctx,px,py,pw,ph,pw*.66);ctx.lineWidth=5;ctx.strokeStyle="rgba(8,8,18,.75)";ctx.stroke(); /* 窗洞的深度 */
    zoneArch(ctx,px-2.5,py-2.5,pw+5,ph+3,pw*.68);ctx.lineWidth=1.2;ctx.strokeStyle="rgba(255,226,160,.55)";ctx.stroke();
    zoneArch(ctx,0,0,w,h,w*.62);ctx.lineWidth=3;ctx.strokeStyle="rgba(6,6,14,.8)";ctx.stroke();
  });
}

Object.assign(ZONE_PARTS,{
  /* 光能送到的落點：一圈慢慢轉的虛線。鏡子還在下面時，上面那個位置也看得出「光可以打到這裡」 */
  spot(room,d){
    const s=room.s,g=s.add.graphics({x:d.x,y:d.y}).setDepth(6.4),
      halo=s.add.image(d.x,d.y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x8fbdff).setScale(1.6).setAlpha(.3).setDepth(6.35);
    for(let i=0;i<8;i++){const a=i*Math.PI/4;
      g.lineStyle(7,0x0b1030,.7).beginPath().arc(0,0,38,a,a+.46).strokePath();
      g.lineStyle(3.5,0xdcecff,.95).beginPath().arc(0,0,38,a,a+.46).strokePath()}
    return {update:time=>{const on=room.puzzleOpen;g.setVisible(on).setRotation(time/2400);halo.setVisible(on).setAlpha(.26+Math.sin(time/320)*.1)}};
  },
  /* 守門人的提燈：卡住時按上，隨時問得到提示 */
  lamp(room,d){
    const s=room.s,B=d.base,g=s.add.graphics().setDepth(6.3);
    softShadow(s,d.x,B+4,56,10,.55);
    g.fillStyle(0x241a10,1).fillRect(d.x-3,B-66,6,66).fillTriangle(d.x-20,B,d.x+20,B,d.x,B-12); /* 鐵柱與腳座 */
    g.fillStyle(0x5a3f16,1).fillRect(d.x-14,B-72,28,7).fillTriangle(d.x-18,B-100,d.x+18,B-100,d.x,B-116); /* 燈座與尖頂 */
    g.fillStyle(0xffd772,.95).fillRect(d.x-10,B-100,20,28);g.fillStyle(0xfff6c8,1).fillEllipse(d.x,B-84,9,16); /* 玻璃與燭火 */
    g.lineStyle(2.5,0x3a2a10,1).strokeRect(d.x-11,B-101,22,30).lineBetween(d.x,B-101,d.x,B-92);
    g.lineStyle(1.5,0xffe9a8,.8).lineBetween(d.x-17,B-100,d.x,B-115).strokeCircle(d.x,B-119,4);
    const halo=s.add.image(d.x,B-86,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffa63a).setScale(1.4).setAlpha(.4).setDepth(6.35);
    room.plate(d.x,B-128,"守門人提燈");
    return {r:46,glowAt:[d.x,B-88],mark:()=>"seen",use:()=>room.askKeeper(),update:time=>halo.setAlpha(.34+Math.sin(time/300)*.08)};
  },
  /* 月光：從窗口射到第一面鏡子，照著鏡子朝的方向走；碰到另一面鏡子就再反射，碰到光石就點亮，碰到木板就停 */
  light(room,d){
    const s=room.s,g=s.add.graphics().setDepth(7.2).setBlendMode(Phaser.BlendModes.ADD);
    s.add.image(d.from.x,d.from.y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xcfe4ff).setScale(1.9).setAlpha(.9).setDepth(7.1);
    const trace=()=>{
      const path=[d.from],lit=new Set();let a=d.from,end=room.thing(d.to).eye(),crate=null;
      for(let i=0;i<6;i++){
        let cut=null;
        for(const o of room.things){const p=o.rect&&!o.broken&&zoneCut(a,end,o.rect);if(p&&(!cut||Math.hypot(p.x-a.x,p.y-a.y)<Math.hypot(cut.x-a.x,cut.y-a.y))){cut=p;cut.box=!!o.rect.crate;cut.rect=o.rect}}
        if(cut){path.push(cut);if(cut.box){crate=cut;cut.to=end;cut.out=zoneCut(end,a,cut.rect)}break}
        path.push(end);
        const at=room.things.find(o=>o.eye&&!lit.has(o.id)&&Math.hypot(o.eye().x-end.x,o.eye().y-end.y)<20);
        if(!at)break;lit.add(at.id);
        const next=at.aim?.();if(!next)break;a=at.eye();end=next;
      }
      return {path,lit,crate};
    };
    const draw=(path,wide,thin,a,tail=1)=>{ /* tail＝最後一段的濃淡：打到的光石已經跟著石門升走，就淡掉 */
      for(let i=1;i<path.length;i++){const p=path[i-1],q=path[i],k=a*(i===path.length-1?tail:1);
        g.lineStyle(wide,0x8fbdff,.24*k).lineBetween(p.x,p.y,q.x,q.y);g.lineStyle(thin,0xf2f9ff,.92*k).lineBetween(p.x,p.y,q.x,q.y)}
      const e=path[path.length-1];g.fillStyle(0xeaf4ff,.6*a*tail).fillCircle(e.x,e.y,9);
    };
    const tail=path=>{const e=path[path.length-1],o=room.things.find(o=>o.beam&&Math.hypot(o.eye().x-e.x,o.eye().y-e.y)<20);return o?o.beam():1};
    let spark=0;
    const shade=s.add.graphics().setDepth(7.15); /* 浮箱擋住時，箱子後面原本照得到的那一段壓暗 */
    const t={trace,path:[],blocked:false,
      update:time=>{
        const now=trace();t.path=now.path;g.clear();shade.clear();draw(now.path,14,3.5,1,tail(now.path));
        const hid=now.crate;if(hid?.out)for(const [wide,a] of [[52,.2],[28,.3]])shade.lineStyle(wide,0x01020a,a).lineBetween(hid.out.x,hid.out.y,hid.to.x,hid.to.y);
        if(now.crate){g.fillStyle(0xeaf4ff,.35+Math.sin(time/90)*.15).fillCircle(now.crate.x,now.crate.y,17);if(time>spark){spark=time+420;s.fxSpark(now.crate.x,now.crate.y,.8,0xcfe4ff)}}
        else if(t.blocked&&now.path.length>1){const e=now.path[now.path.length-1];playCue("quiz-ok",1.6);s.fxRing(e.x,e.y,0xcfe4ff,1.1)}
        t.blocked=!!now.crate;
        const gh=room.ghost,m=gh&&s.time.now<gh.until&&room.thing(gh.id);
        if(m){const keep=m.index;m.index=gh.index;draw(trace().path,10,2,.35+Math.sin(time/90)*.1);m.index=keep} /* 示範：照到哪裡先淡淡畫給你看 */
        for(const o of room.things)o.light?.(now.lit.has(o.id));
      }};
    return t;
  },
  /* 鏡子：敲一下換一個方向。ride＝放在升降台上，高度、判定框、光點跟著走 */
  mirror(room,d){
    const s=room.s,up=d.raise||0,face=ZONE_FACE.wall[0],im=s.add.image(d.x,d.base+3-up,s.textures.exists(face)?face:zoneStandIn(s,66,120)).setOrigin(.5,1).setDepth(6.6);
    if(up)zonePlinth(s,d.x,d.base+4,62,up+10,6.55);
    if(d.front)im.setDepth(10.2); /* 站在升降台上的主角不能把鏡子整面擋掉 */
    const tip=s.add.graphics().setDepth(d.front?10.25:6.7);
    const locked=()=>!!d.lock&&!room.done(d.lock);
    const t={r:66,index:d.init||0,y:d.base-70-up,glowAt:[d.x,d.base-76-up],box:{left:d.x-34,right:d.x+34,top:d.base-118-up,bottom:d.base-4},
      eye:()=>({x:d.x,y:t.base-76-up}),
      /* parallel＝裝在升降台上：to 是「升到頂時」照到的地方，平台低多少，光就整條低多少，半路照不到東西 */
      aim:()=>{const to=d.states[t.index].to;if(!to)return null;return d.parallel?{x:to.x,y:to.y+t.base-room.thing(d.ride).high}:to},
      mark:()=>locked()?"shut":room.puzzleOpen?"new":"seen",
      use:()=>room.trigger(t),
      act:()=>{
        if(locked()){room.say0("鏡子被鐵鍊鎖死了。鐵鍊通到哪裡？");playSfx("hit",{light:true});s.tweens.add({targets:im,angle:{from:-4,to:4},duration:60,yoyo:true,repeat:2,onComplete:()=>im.setAngle(0)});return}
        if(zoneStuck(room,"鏡子已經卡在正確的方向了。"))return;
        t.index=(t.index+1)%d.states.length;t.show();room.tried(room.data.solve);playSfx("hit",{light:true});playCue("ui-click",1.3);
        s.fxSpark(d.x,t.base-76-up,1,0xcfe4ff);
      },
      dirty:()=>t.index!==(d.init||0),
      reset:()=>{if(room.puzzleOpen){t.index=d.init||0;t.show()}},
      solved:(flag,now)=>{if(now&&flag===room.data.solve){t.index=d.answer;t.show()}},
      /* 月光掃到時光束本身就看得出方向；沒照到才畫箭頭。朝牆（背對）不畫 */
      light:hit=>{
        const to=!hit&&t.aim();t.arrow=null;tip.clear();if(!to)return;
        const eye=t.eye(),a=Math.atan2(to.y-eye.y,to.x-eye.x),at=(r,turn=0)=>({x:eye.x+Math.cos(a+turn)*r,y:eye.y+Math.sin(a+turn)*r});
        t.arrow=a;const p=at(58),q=at(42,.24),k=at(42,-.24);
        tip.fillStyle(0xffe694,.95).fillTriangle(p.x,p.y,q.x,q.y,k.x,k.y).lineStyle(2,0x120a1c,.9).strokeTriangle(p.x,p.y,q.x,q.y,k.x,k.y);
      },
      show:()=>{const [key,flip]=ZONE_FACE[d.states[t.index].face];if(s.textures.exists(key)){im.setTexture(key);im.setScale(120/im.height)}im.setFlipX(!!flip)},
      demo:()=>{room.ghost={id:d.id,index:d.answer,until:s.time.now+2600}},
      sync:()=>{
        if(!d.ride)return;const top=room.thing(d.ride).ledge.top;
        t.base=top;im.y=top+3-up;t.y=top-70-up;t.glowAt[1]=top-76-up;t.box.top=top-118-up;t.box.bottom=top-4;
      }};
    t.show();return t;
  },
  /* 擋光的破木板：敲一下就碎 */
  boards(room,d){
    const s=room.s,im=zoneImg(s,"z-boards",d.x,d.y+66,132,6.7,80),chain=s.add.graphics().setDepth(6.65);
    chain.lineStyle(3,0x4a3a22,1).lineBetween(d.x-24,0,d.x-24,d.y-50).lineBetween(d.x+24,0,d.x+24,d.y-50);
    const show=on=>{im.setVisible(on);chain.setVisible(on)};
    const box={left:d.x-40,right:d.x+40,top:d.y-52,bottom:d.y+60};
    const use=()=>room.trigger(t);
    const t={r:56,above:250,broken:false,box,rect:box,y:d.y,glowAt:[d.x,d.y],use,
      mark:()=>t.broken?"seen":"new",
      act:()=>{
        if(t.broken||zoneStuck(room,""))return;
        t.broken=true;t.use=null;t.box=null;show(false);room.tried(room.data.solve);playSfx("hit",{crash:true});s.fxShake(180,.005);
        s.fxBurst(d.x,d.y,{n:22,speed:[80,300],grav:760,colors:[0x8a5a2c,0xc98a45,0x4a2f18],blend:"NORMAL",ttl:[360,820],scale:1.4});
      },
      dirty:()=>t.broken,
      reset:()=>{if(room.puzzleOpen){t.broken=false;t.use=use;t.box=box;show(true)}},
      solved:(flag,now)=>{if(now&&flag===room.data.solve){t.broken=true;t.use=null;t.box=null;show(false)}}};
    return t;
  },
  /* 光石：月光照到就亮。opens＝解開這一題；raise＝讓升降台升到頂並鎖住 */
  lightstone(room,d){
    const s=room.s,size=d.size||64;
    if(d.post!==0)stonePillarStub(s,d.x,d.y+size*.4,d.post||40).setDepth(5.9);
    const im=s.add.image(d.x,d.y,s.textures.exists("z-lightstone-off")?"z-lightstone-off":zoneStandIn(s,size,size)).setDepth(6.5),halo=s.add.image(d.x,d.y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x8fd8ff).setScale(size/27).setDepth(6.55).setVisible(false);
    const fit=key=>{if(s.textures.exists(key)){im.setTexture(key);im.setScale(size/im.height)}};
    fit("z-lightstone-off");
    let on=false;
    if(d.label)room.plate(d.x,d.y-size*.8,d.label);
    /* 石罩：cover 那個旗標還沒立起來就照不進去；打開時往上拉走 */
    const hood=d.cover?zoneHood(room,d.x,d.y):null,covered=()=>!!d.cover&&!room.done(d.cover);
    const t={lit:false,eye:()=>({x:d.x,y:d.y}),glowAt:[d.x,d.y],
      solved:(flag,now)=>{
        if(d.rideGate&&flag===room.data.solve){
          if(now){im.setVisible(false);halo.setVisible(false);t.gone=true;t.beam=()=>0}
          else{let a=1;t.beam=()=>a;s.tweens.addCounter({from:1,to:0,duration:700,delay:450,onUpdate:tw=>a=tw.getValue(),onComplete:()=>a=0});
            s.tweens.add({targets:[im,halo],y:-70,duration:900,delay:250,ease:"Quad.InOut",onComplete:()=>{t.gone=true;im.setVisible(false);halo.setVisible(false)}})}}
        if(flag!==d.cover||!hood)return;
        if(now){hood.setVisible(false);return}
        room.later(d.coverAfter||0,()=>{playCue("shield-break",.8);s.fxShake(260,.004);s.fxRing(d.x,d.y,0x9fdcff,1.6);s.tweens.add({targets:hood,y:d.y-120,alpha:0,duration:800,ease:"Quad.In"})})},
      light:hit=>{
        /* d.when：機台狀態不對（例如還沒敲鐘、平台不在頂）光就算掃到也不算 */
        const lit=hit&&!covered()&&(!d.when||d.when(room))||!!d.keep&&room.done(room.data.solve);
        t.lit=lit;
        if(lit!==on&&!t.gone){on=lit;fit(lit?"z-lightstone-on":"z-lightstone-off");halo.setVisible(lit);if(lit){playCue("quiz-ok",1.4);s.fxRing(d.x,d.y,0x9fdcff,1.2)}}
        if(!lit||room.phase==="scene")return;
        if(d.opens&&room.puzzleOpen)room.solve(room.data.solve);
        const lift=d.raise&&room.thing(d.raise);
        if(lift&&lift.locked===null){lift.lock(lift.high);playCue("door");s.fxShake(300,.004);room.say0("升降台升上去了！卡榫扣住，不會再掉下來。")}
      }};
    return t;
  },
  /* 塔外的窗口：光射出去，遠方哨塔亮起、把光送回來，石門才開 */
  window(room,d){
    const s=room.s,x=d.x,y=d.y;
    const art=lit=>zoneWindow(room,"z-cv-watch-"+(lit?1:0),96,128,[186,224,136,200],[13,11,70,109],(ctx,fade,px,py,pw,ph)=>{
      const moon=ctx.createRadialGradient(px+17,py+28,1,px+17,py+28,15);
      moon.addColorStop(0,"#f4f8ff");moon.addColorStop(.45,"#cfe0ff");moon.addColorStop(1,"rgba(160,190,255,0)");
      ctx.fillStyle=moon;ctx.fillRect(px,py+10,36,36);
      ctx.fillStyle="#0b1130";ctx.fillRect(px,py+ph-18,pw,18); /* 遠處城牆 */
      for(let i=0;i<pw;i+=12)ctx.fillRect(px+i,py+ph-23,7,6);
      ctx.fillStyle=fade(px+40,0,px+62,0,[[0,"#2b3560"],[1,"#10172f"]]);ctx.fillRect(px+40,py+42,21,ph-46);
      ctx.beginPath();ctx.moveTo(px+36,py+43);ctx.lineTo(px+50.5,py+20);ctx.lineTo(px+65,py+43);ctx.fill();
      for(const wy of [52,72]){
        if(lit){const g=ctx.createRadialGradient(px+50,py+wy+5,1,px+50,py+wy+5,17);g.addColorStop(0,"rgba(255,214,110,.85)");g.addColorStop(1,"rgba(255,190,70,0)");ctx.fillStyle=g;ctx.fillRect(px+30,py+wy-14,40,38)}
        ctx.fillStyle=lit?"#ffe6a0":"#060a1c";ctx.fillRect(px+46.5,py+wy,8,11)}
    });
    const im=s.add.image(x,y,art(false)).setScale(.5).setDepth(2.4);
    const draw=lit=>im.setTexture(art(lit));
    room.plate(x,y+76,"望塔窗口"); /* 寫在窗下：手機上窗子上方是提示和目標 */
    let sent=false;
    return {eye:()=>({x,y}),glowAt:[x,y],
      solved:(flag,now)=>{if(now&&flag===room.data.solve){sent=true;draw(true)}},
      light:lit=>{
        if(!lit||sent||!room.puzzleOpen||room.phase==="scene")return;
        sent=true;const back=[...room.thing("light").path].reverse();
        room.cutscene(3000,()=>room.say0(room.data.doneText));
        room.later(500,()=>{draw(true);playCue("prop-bell",1.4);s.fxRing(x+17,y,0xffe27a,1.8)});
        room.later(1100,()=>{ /* 回來的光沿著原路走一遍 */
          const dot=s.add.image(back[0].x,back[0].y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd24a).setScale(2).setDepth(8);
          s.tweens.addCounter({from:0,to:back.length-1,duration:1300,onUpdate:tw=>{const v=tw.getValue(),i=Math.min(back.length-2,Math.floor(v)),k=v-i,a=back[i],b=back[i+1];dot.setPosition(a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k)},onComplete:()=>dot.destroy()});
        });
        room.later(2500,()=>room.solve(room.data.solve));
      }};
  },
  /* 台座上的鑰匙：拿了就記下來，順便開通回前庭的捷徑 */
  key(room,d){
    const s=room.s,B=d.base,have=()=>zoneWorld(room.zoneId).keys.includes(d.key),
      name=(typeof Castle!=="undefined"&&Castle.keyList(room.zoneId).find(k=>k.id===d.key)?.name)||ZONE_KEYS.find(([k])=>k===d.key)?.[1]||d.key;
    zonePlinth(s,d.x,B+2,78,46,5.9);softShadow(s,d.x,B+4,90,14,.6);
    const im=zoneImg(s,"z-key-"+d.key,d.x,B-52,76,6.6),halo=s.add.image(d.x,B-88,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd98a).setScale(2.2).setAlpha(.6).setDepth(6.55);
    const t={r:56,glowAt:[d.x,B-88],
      mark:()=>have()?"seen":"new",
      use:()=>{
        if(have())return;
        if(d.need&&!room.done(d.need)){room.say0(d.needMsg||"機關還沒解開，拿不起來。");return}
        room.giveKey(d.key,d.short);playCue("gate-open");s.fxShake(260,.004); /* 遠處的前庭同時多了一條路 */
        room.say0("拿到「"+name+"」的鑰匙！"+(castleOn()&&d.way||"遠處喀啦一聲，前庭多了一條路。"));
      },
      update:time=>{const gone=have();im.setVisible(!gone);halo.setVisible(!gone);im.y=B-52+Math.sin(time/380)*4;if(gone)t.use=null}};
    return t;
  }
});

/* ===== 房間 ===== */
const zoneNext=(x,to,need,extra={})=>({type:"door",id:"next",x,to,at:"back",need,needMsg:"機關還沒解開，石門後面的路不通。",label:"往下一間",...extra});
/* 有怪物守門的房間：打退了才給過 */
const zoneGuarded=flag=>({ready:room=>room.done(flag),readyMsg:"怪物守著門，先把牠們打退。"});

Object.assign(ZONES.rooms,{
  /* ---------- 城樓一：一面鏡子 ---------- */
  tower1:{name:"城樓・鏡廳",node:"tower",width:1170,bg:"z-bg-tower",ledge:"stone",gaps:[],platforms:[{x1:760,x2:870,top:200}],solve:"tower1",show:"m1",
    goal:"目標：讓月光照到石門旁的光石",doneGoal:"目標：走進下一間",
    intro:"月光從高窗照進來。敲一下鏡子，光就會轉方向。",doneText:"光石亮了，石門升起來了！",
    keeperTalk:["做得好。上面那一間，有兩面鏡子。"],
    hints:[{at:40,text:"鏡子朝哪邊，月光就往哪邊去。走過去敲一下看看。"},
      {at:80,text:"讓月光橫著射到石門旁邊那顆石頭上。",glow:"m1"},
      {at:120,text:"看淡淡的那道光：鏡子轉到這個方向就行了。",glow:"m1",demo:"m1"}],
    things:[
      {type:"door",id:"back",x:90,to:"court",at:"tower",label:"回前庭"},
      {type:"lamp",id:"lamp",x:255},
      {type:"mirror",id:"m1",x:430,answer:2,states:[{face:"upleft",to:{x:230,y:150}},{face:"upright",to:{x:650,y:90}},{face:"right",to:{x:840,y:394}}]},
      {type:"lightstone",id:"eye",x:840,y:394,opens:true},
      {type:"light",id:"light",from:{x:330,y:40},to:"m1"},
      {type:"stone",id:"stone",x:950,flag:"tower1"},
      {type:"chest",id:"tower-sky",x:815,base:200},
      zoneNext(1095,"tower2","tower1")]},
  /* ---------- 城樓二：兩面鏡子，先清路再調光 ---------- */
  tower2:{name:"城樓・雙鏡間",node:"tower",width:1170,bg:"z-bg-tower",ledge:"stone",gaps:[],platforms:[{x1:575,x2:795,top:345}],solve:"tower2",show:"m1",
    goal:"目標：把月光接到右邊的光石",doneGoal:"目標：走進下一間",
    intro:"兩面鏡子一低一高，中間還吊著一塊破木板。",doneText:"光石亮了！",
    keeperTalk:["光會被木板擋住。路通了，再調鏡子。"],
    hints:[{at:40,text:"下面那面鏡子要把月光送到上面那一面。"},
      {at:80,text:"中間那塊破木板擋著光，走過去敲掉它。",glow:"boards",when:room=>!room.thing("boards").broken},
      {at:120,text:"上面那面鏡子轉向右邊的光石。跳上石台才敲得到。",glow:"m2",demo:"m2"}],
    ambush:{flag:"tower2-fight",mobs:[[420,"skeleton"],[590,"imp"],[760,"gargoyle"]]},
    things:[
      {type:"door",id:"back",x:90,to:"tower1",at:"next",label:"回上一間"},
      {type:"mirror",id:"m1",x:300,answer:1,states:[{face:"upleft",to:{x:110,y:240}},{face:"upright",to:{x:640,y:269}},{face:"wall",to:null}]},
      {type:"boards",id:"boards",x:470,y:334},
      {type:"mirror",id:"m2",x:640,base:345,answer:2,states:[{face:"upleft",to:{x:430,y:110}},{face:"upright",to:{x:850,y:100}},{face:"right",to:{x:900,y:269}}]},
      {type:"lightstone",id:"eye",x:900,y:269,opens:true},
      {type:"light",id:"light",from:{x:170,y:60},to:"m1"},
      {type:"chest",id:"tower-chest",x:755,base:345},
      {type:"lamp",id:"lamp",x:860},
      {type:"stone",id:"stone",x:985,flag:"tower2-fight"},
      zoneNext(1110,"tower3","tower2",zoneGuarded("tower2-fight"))]},
  /* ---------- 城樓三：鏡子放在升降台上，有先後順序 ---------- */
  tower3:{name:"城樓・望塔",node:"tower",width:1170,bg:"z-bg-tower",ledge:"stone",gaps:[],platforms:[],solve:"tower3",show:"m1",
    goal:"目標：讓月光從望塔窗口射出去",
    doneGoal:textTable(
      [(w)=>w.keys.includes("moon"),"目標：從右邊的地板口跳回前庭"],
      "目標：拿走月亮鑰匙"),
    intro:"升降台上的鏡子背對著你。下面這面鏡子，能把月光送到兩個地方。",doneText:"遠方哨塔亮了，光沿著原路傳回來，石門開了！",
    keeperTalk:["升降台升上去以後就不會掉下來。慢慢來。"],
    hints:[{at:40,text:"下面的鏡子先照右邊那顆光石，看看什麼會動。",glow:"m1",when:room=>room.thing("lift").locked===null},
      {at:80,text:"升降台上去以後，把下面的光改送到上面那面鏡子。",glow:"m1"},
      {at:120,text:"最後跳上升降台，把上面那面鏡子轉向望塔窗口。",glow:"m2",demo:"m2"}],
    things:[
      {type:"door",id:"back",x:90,to:"tower2",at:"next",label:"回上一間"},
      {type:"lamp",id:"lamp",x:200},
      {type:"lift",id:"lift",x1:272,x2:412,low:GROUND_Y,high:345,speed:80,answer:345},
      {type:"mirror",id:"m2",x:342,ride:"lift",answer:2,states:[{face:"wall",to:null},{face:"upleft",to:{x:120,y:130}},{face:"upright",to:{x:765,y:165}}]},
      {type:"mirror",id:"m1",x:620,answer:0,states:[{face:"upleft",to:{x:342,y:269}},{face:"right",to:{x:830,y:394}}]},
      {type:"lightstone",id:"eye",x:830,y:394,raise:"lift"},
      {type:"spot",id:"spot-mirror",x:342,y:269},
      {type:"spot",id:"spot-stone",x:830,y:394},
      {type:"window",id:"window",x:765,y:165},
      {type:"light",id:"light",from:{x:540,y:40},to:"m1"},
      {type:"stone",id:"stone",x:940,flag:"tower3"},
      {type:"key",id:"key",x:1000,key:"moon",short:"tower",need:"tower3",way:"右邊地板的鐵柵打開了，跳下去就是前庭。"},
      {type:"door",id:"home",x:1112,to:"court",at:"tower",label:"回前庭",ready:room=>zoneWorld().keys.includes("moon"),needMsg:"台座上的鑰匙還沒拿。"}]}
});

/* ===== 地下水道：水位 =====
   排水＝露出底部通道、鐵閘升起；注水＝鐵閘關上、木箱浮到上層。
   地板一直是實心的：水只是蓋在上面的一層，深度到膝蓋，不用缺口做。 */
const ZONE_WATER={drop:{main:0x1f6f8f,pipe:0x3f8fd8,icon:"drop"},sun:{main:0x8a6a1e,pipe:0xd9a43a,icon:"sun"}};
const ZONE_STONE=0x8b92b4; /* 小石台壓暗一點，不要比背景亮太多 */
const ZONE_CRATE=72,ZONE_FLOAT=405; /* 木箱邊長；滿水時的水面高度 */

/* 橋兩端的黃銅托架：拿齒輪橋的花紋剪成彎角，下緣與背光面壓暗 */
function zoneBracket(s,cx,top){
  const key=stoneArt(s,"z-cv-bracket",30,30,({ctx,fill,fade})=>{
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(30,0);ctx.lineTo(30,6);ctx.quadraticCurveTo(19,11,17,30);ctx.lineTo(13,30);ctx.quadraticCurveTo(11,11,0,6);ctx.closePath();ctx.save();ctx.clip();
    if(s.textures.exists("z-bridge-gear"))ctx.drawImage(s.textures.get("z-bridge-gear").getSourceImage(),8,4,60,60,0,0,30,30);else fill("#8a6420",0,0,30,30);
    fill(fade(0,0,30,0,["rgba(255,224,150,.18)","rgba(0,0,0,.1)","rgba(0,0,0,.55)"]),0,0,30,30);
    fill(fade(0,0,0,30,["rgba(0,0,0,0)","rgba(0,0,0,.55)"]),0,0,30,30);
    ctx.restore();ctx.strokeStyle="#1a0f04";ctx.lineWidth=1.5;ctx.stroke();fill("rgba(255,226,160,.75)",0,0,30,1.5);
  });
  return stoneImage(s,key,cx-15,top);
}

/* 閥門的立管：圓管明暗、上下銅箍、底座法蘭；只帶一點水管的顏色，分得出是哪一支 */
function valvePost(scene,tint,name){
  return stoneArt(scene,"z-cv-valve-post-"+name,38,74,({ctx,fade,fill})=>{
    const tube=(x,y,w,h)=>{fill(fade(x,0,x+w,0,["#1c1206","#6e4d1c","#f4d999","#b98a3a","#5a3d15","#150d04"]),x,y,w,h);
      ctx.globalAlpha=.28;fill(tint,x,y,w,h);ctx.globalAlpha=1;fill("rgba(8,5,2,.85)",x,y+h-1,w,1);fill("rgba(255,240,200,.55)",x+1,y,w-2,1)};
    tube(12,4,14,62);
    tube(9,0,20,8);tube(10,34,18,6);tube(7,62,24,6);tube(3,67,32,7);
    for(const [x,y] of [[8,70],[30,70],[19,37]]){ctx.fillStyle="#2a1b08";ctx.beginPath();ctx.arc(x,y,2.4,0,7);ctx.fill();ctx.fillStyle="#f6e2b0";ctx.beginPath();ctx.arc(x-.4,y-.5,1.3,0,7);ctx.fill()}
  });
}

/* 機房的閥門立管：跟牆上的水管同一套材質（直的管身、三道銅箍、底座） */
function zonePost(room,hex,name){
  return zoneArt(room,"z-cv-engine-post-"+name,38,74,(ctx,bg)=>{
    const src=zoneMat(room,bg).pipe;
    const tube=zoneTube(src,hex,64);ctx.save();ctx.translate(19,68);ctx.rotate(-Math.PI/2);ctx.fillStyle="rgba(4,4,10,.65)";ctx.fillRect(0,-8.5,64,17);ctx.drawImage(tube,0,-7,64,14);tube.width=tube.height=0;ctx.restore();
    zoneCollar(ctx,src,hex,19,7,Math.PI/2,9,20);zoneCollar(ctx,src,hex,19,39,Math.PI/2,8,19);zoneCollar(ctx,src,hex,19,68,Math.PI/2,10,30);
  });
}
