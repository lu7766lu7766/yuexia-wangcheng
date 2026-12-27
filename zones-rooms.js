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
      const path=[d.from],lit=new Set();let a=d.from,end=room.thing(d.to).eye();
      for(let i=0;i<6;i++){
        let cut=null;
        for(const o of room.things){const p=o.rect&&!o.broken&&zoneCut(a,end,o.rect);if(p&&(!cut||Math.hypot(p.x-a.x,p.y-a.y)<Math.hypot(cut.x-a.x,cut.y-a.y)))cut=p}
        if(cut){path.push(cut);break}
        path.push(end);
        const at=room.things.find(o=>o.eye&&!lit.has(o.id)&&Math.hypot(o.eye().x-end.x,o.eye().y-end.y)<20);
        if(!at)break;lit.add(at.id);
        const next=at.aim?.();if(!next)break;a=at.eye();end=next;
      }
      return {path,lit};
    };
    const draw=(path,wide,thin,a)=>{
      for(let i=1;i<path.length;i++){const p=path[i-1],q=path[i];
        g.lineStyle(wide,0x8fbdff,.24*a).lineBetween(p.x,p.y,q.x,q.y);g.lineStyle(thin,0xf2f9ff,.92*a).lineBetween(p.x,p.y,q.x,q.y)}
      const e=path[path.length-1];g.fillStyle(0xeaf4ff,.6*a).fillCircle(e.x,e.y,9);
    };
    const t={trace,path:[],
      update:time=>{
        const now=trace();t.path=now.path;g.clear();draw(now.path,14,3.5,1);
        const gh=room.ghost,m=gh&&s.time.now<gh.until&&room.thing(gh.id);
        if(m){const keep=m.index;m.index=gh.index;draw(trace().path,10,2,.35+Math.sin(time/90)*.1);m.index=keep} /* 示範：照到哪裡先淡淡畫給你看 */
        for(const o of room.things)o.light?.(now.lit.has(o.id));
      }};
    return t;
  },
  /* 鏡子：敲一下換一個方向。ride＝放在升降台上，高度、判定框、光點跟著走 */
  mirror(room,d){
    const s=room.s,im=s.add.image(d.x,d.base+3,ZONE_FACE.wall[0]).setOrigin(.5,1).setDepth(6.6);
    const t={r:66,index:d.init||0,y:d.base-70,glowAt:[d.x,d.base-76],box:{left:d.x-34,right:d.x+34,top:d.base-118,bottom:d.base-4},
      eye:()=>({x:d.x,y:t.base-76}),
      aim:()=>d.states[t.index].to||null,
      mark:()=>room.puzzleOpen?"new":"seen",
      use:()=>room.trigger(t),
      act:()=>{
        if(zoneStuck(room,"鏡子已經卡在正確的方向了。"))return;
        t.index=(t.index+1)%d.states.length;t.show();room.tried(room.data.solve);playSfx("hit",{light:true});playCue("ui-click",1.3);
        s.fxSpark(d.x,t.base-76,1,0xcfe4ff);
      },
      reset:()=>{if(room.puzzleOpen){t.index=d.init||0;t.show()}},
      solved:(flag,now)=>{if(now&&flag===room.data.solve){t.index=d.answer;t.show()}},
      show:()=>{const [key,flip]=ZONE_FACE[d.states[t.index].face];if(s.textures.exists(key)){im.setTexture(key);im.setScale(120/im.height)}im.setFlipX(!!flip)},
      demo:()=>{room.ghost={id:d.id,index:d.answer,until:s.time.now+2600}},
      sync:()=>{
        if(!d.ride)return;const top=room.thing(d.ride).ledge.top;
        t.base=top;im.y=top+3;t.y=top-70;t.glowAt[1]=top-76;t.box.top=top-118;t.box.bottom=top-4;
      }};
    t.show();return t;
  },
  /* 擋光的破木板：敲一下就碎 */
  boards(room,d){
    const s=room.s,im=zoneImg(s,"z-boards",d.x,d.y+66,132,6.7),chain=s.add.graphics().setDepth(6.65);
    chain.lineStyle(3,0x4a3a22,1).lineBetween(d.x-24,0,d.x-24,d.y-50).lineBetween(d.x+24,0,d.x+24,d.y-50);
    const show=on=>{im.setVisible(on&&s.textures.exists("z-boards"));chain.setVisible(on)};
    const box={left:d.x-40,right:d.x+40,top:d.y-52,bottom:d.y+60};
    const use=()=>room.trigger(t);
    const t={r:56,above:250,broken:false,box,rect:box,y:d.y,glowAt:[d.x,d.y],use,
      mark:()=>t.broken?"seen":"new",
      act:()=>{
        if(t.broken||zoneStuck(room,""))return;
        t.broken=true;t.use=null;t.box=null;show(false);room.tried(room.data.solve);playSfx("hit",{crash:true});s.fxShake(180,.005);
        s.fxBurst(d.x,d.y,{n:22,speed:[80,300],grav:760,colors:[0x8a5a2c,0xc98a45,0x4a2f18],blend:"NORMAL",ttl:[360,820],scale:1.4});
      },
      reset:()=>{if(room.puzzleOpen){t.broken=false;t.use=use;t.box=box;show(true)}},
      solved:(flag,now)=>{if(now&&flag===room.data.solve){t.broken=true;t.use=null;t.box=null;show(false)}}};
    return t;
  },
  /* 光石：月光照到就亮。opens＝解開這一題；raise＝讓升降台升到頂並鎖住 */
  lightstone(room,d){
    const s=room.s;
    stonePillarStub(s,d.x,d.y+26,40).setDepth(5.9);
    const im=s.add.image(d.x,d.y,"z-lightstone-off").setDepth(6.5),halo=s.add.image(d.x,d.y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x8fd8ff).setScale(2.4).setDepth(6.55).setVisible(false);
    const fit=key=>{if(s.textures.exists(key)){im.setTexture(key);im.setScale(64/im.height)}};
    fit("z-lightstone-off");
    let on=false;
    if(d.label)room.plate(d.x,d.y-52,d.label);
    return {eye:()=>({x:d.x,y:d.y}),
      light:lit=>{
        if(lit!==on){on=lit;fit(lit?"z-lightstone-on":"z-lightstone-off");halo.setVisible(lit);if(lit){playCue("quiz-ok",1.4);s.fxRing(d.x,d.y,0x9fdcff,1.2)}}
        if(!lit||room.phase==="scene")return;
        if(d.opens&&room.puzzleOpen)room.solve(room.data.solve);
        const lift=d.raise&&room.thing(d.raise);
        if(lift&&lift.locked===null){lift.lock(lift.high);playCue("door");s.fxShake(300,.004);room.say0("升降台升上去了！卡榫扣住，不會再掉下來。")}
      }};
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
    const s=room.s,B=d.base,have=()=>zoneWorld().keys.includes(d.key),name=ZONE_KEYS.find(([k])=>k===d.key)[1];
    zonePlinth(s,d.x,B+2,78,46,5.9);softShadow(s,d.x,B+4,90,14,.6);
    const im=zoneImg(s,"z-key-"+d.key,d.x,B-52,76,6.6),halo=s.add.image(d.x,B-88,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd98a).setScale(2.2).setAlpha(.6).setDepth(6.55);
    const t={r:56,glowAt:[d.x,B-88],
      mark:()=>have()?"seen":"new",
      use:()=>{
        if(have())return;
        if(d.need&&!room.done(d.need)){room.say0(d.needMsg||"機關還沒解開，拿不起來。");return}
        room.giveKey(d.key,d.short);room.say0("拿到「"+name+"」的鑰匙！旁邊的捷徑通回前庭。");
      },
      update:time=>{const gone=have();im.setVisible(!gone&&s.textures.exists("z-key-"+d.key));halo.setVisible(!gone);im.y=B-52+Math.sin(time/380)*4;if(gone)t.use=null}};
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
      {type:"lamp",id:"lamp",x:185},
      {type:"mirror",id:"m1",x:430,answer:2,states:[{face:"upleft",to:{x:230,y:150}},{face:"upright",to:{x:650,y:90}},{face:"right",to:{x:840,y:394}}]},
      {type:"lightstone",id:"eye",x:840,y:394,opens:true},
      {type:"light",id:"light",from:{x:330,y:40},to:"m1"},
      {type:"stone",id:"stone",x:950,flag:"tower1"},
      {type:"chest",id:"tower-sky",x:815,base:200},
      zoneNext(1095,"tower2","tower1")]},
  /* ---------- 城樓二：兩面鏡子，先清路再調光 ---------- */
  tower2:{name:"城樓・雙鏡間",node:"tower",width:1170,bg:"z-bg-tower",ledge:"stone",gaps:[],platforms:[{x1:575,x2:795,top:345}],solve:"tower2",show:"m1",
    goal:"目標：把月光接到右邊的光石",doneGoal:"目標：走進下一間",
    intro:"兩面鏡子一低一高，中間還吊著一塊破木板。",doneText:"光石亮了，石門升起來了！",
    keeperTalk:["光會被木板擋住。路通了，再調鏡子。"],
    hints:[{at:40,text:"下面那面鏡子要把月光送到上面那一面。"},
      {at:80,text:"中間那塊破木板擋著光，走過去敲掉它。",glow:"boards"},
      {at:120,text:"上面那面鏡子轉向右邊的光石。跳上石台才敲得到。",glow:"m2",demo:"m2"}],
    ambush:{flag:"tower2-fight",mobs:[[420,"skeleton"],[590,"imp"],[760,"gargoyle"]]},
    things:[
      {type:"door",id:"back",x:90,to:"tower1",at:"next",label:"回上一間"},
      {type:"reset",id:"bell",x:185,resets:["m1","m2","boards"]},
      {type:"mirror",id:"m1",x:300,answer:1,states:[{face:"upleft",to:{x:110,y:240}},{face:"upright",to:{x:640,y:269}},{face:"wall",to:null}]},
      {type:"boards",id:"boards",x:470,y:334},
      {type:"mirror",id:"m2",x:640,base:345,answer:2,states:[{face:"upleft",to:{x:430,y:110}},{face:"upright",to:{x:850,y:100}},{face:"right",to:{x:900,y:269}}]},
      {type:"lightstone",id:"eye",x:900,y:269,opens:true},
      {type:"light",id:"light",from:{x:170,y:60},to:"m1"},
      {type:"chest",id:"tower-chest",x:755,base:345},
      {type:"lamp",id:"lamp",x:860},
      {type:"stone",id:"stone",x:985,flag:"tower2"},
      zoneNext(1110,"tower3","tower2",zoneGuarded("tower2-fight"))]},
  /* ---------- 城樓三：鏡子放在升降台上，有先後順序 ---------- */
  tower3:{name:"城樓・望塔",node:"tower",width:1170,bg:"z-bg-tower",ledge:"stone",gaps:[],platforms:[],solve:"tower3",show:"m1",
    goal:"目標：讓月光從望塔窗口射出去",
    doneGoal:(w)=>w.keys.includes("moon")?"目標：走捷徑回前庭":"目標：拿走月亮鑰匙",
    intro:"升降台上的鏡子背對著你。下面這面鏡子，能把月光送到兩個地方。",doneText:"遠方哨塔亮了，光沿著原路傳回來，石門開了！",
    keeperTalk:["升降台升上去以後就不會掉下來。慢慢來。"],
    hints:[{at:40,text:"下面的鏡子先照右邊那顆光石，看看什麼會動。",glow:"m1"},
      {at:80,text:"升降台上去以後，把下面的光改送到上面那面鏡子。",glow:"m1"},
      {at:120,text:"最後跳上升降台，把上面那面鏡子轉向望塔窗口。",glow:"m2",demo:"m2"}],
    things:[
      {type:"door",id:"back",x:90,to:"tower2",at:"next",label:"回上一間"},
      {type:"lamp",id:"lamp",x:200},
      {type:"lift",id:"lift",x1:272,x2:412,low:GROUND_Y,high:345,speed:80,answer:345},
      {type:"mirror",id:"m2",x:342,ride:"lift",answer:2,states:[{face:"wall",to:null},{face:"upleft",to:{x:120,y:130}},{face:"upright",to:{x:765,y:165}}]},
      {type:"reset",id:"bell",x:500,resets:["m1","m2"]},
      {type:"mirror",id:"m1",x:620,answer:0,states:[{face:"upleft",to:{x:342,y:269}},{face:"right",to:{x:830,y:394}}]},
      {type:"lightstone",id:"eye",x:830,y:394,raise:"lift"},
      {type:"spot",id:"spot-mirror",x:342,y:269},
      {type:"spot",id:"spot-stone",x:830,y:394},
      {type:"window",id:"window",x:765,y:165},
      {type:"light",id:"light",from:{x:540,y:40},to:"m1"},
      {type:"stone",id:"stone",x:940,flag:"tower3"},
      {type:"key",id:"key",x:1018,key:"moon",short:"tower",need:"tower3"},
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

Object.assign(ZONE_PARTS,{
  /* 水池：full 滿／false 空。水面慢慢升降；dryAfter＝拿到那把鑰匙後水全部退掉 */
  pool(room,d){
    const s=room.s,color=d.color||"drop",c=ZONE_WATER[color],empty=GROUND_Y+14,front=s.add.graphics().setDepth(10.52),back=s.add.graphics().setDepth(2.6);
    for(const x of [d.x1-12,d.x2-2])stoneSlab(s,x,GROUND_Y-16,14,16).setDepth(6).setTint(ZONE_STONE); /* 池邊石沿 */
    back.fillStyle(0x05070f,.55).fillRect(d.x1,GROUND_Y-12,d.x2-d.x1,12);
    back.lineStyle(2,c.pipe,.45).strokeRect(d.x1,GROUND_Y-12,d.x2-d.x1,12);
    const w=d.x2-d.x1,deep=GROUND_Y+8-ZONE_FLOAT,hex="#"+c.main.toString(16).padStart(6,"0");
    const water=s.add.tileSprite(d.x1,ZONE_FLOAT,w,deep,zoneArt(room,"z-cv-water-"+color,256,deep,(ctx,bg,fade)=>{
      if(bg)ctx.drawImage(bg,0,664,620,170,0,0,256,deep);else{ctx.fillStyle=hex;ctx.fillRect(0,0,256,deep)}
      ctx.globalCompositeOperation="color";ctx.fillStyle=hex;ctx.fillRect(0,0,256,deep);
      ctx.globalCompositeOperation="screen";ctx.fillStyle=fade(0,0,0,deep,[[0,hex],[.5,"rgba(0,0,0,0)"]]);ctx.globalAlpha=.55;ctx.fillRect(0,0,256,deep);
      ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
      ctx.fillStyle=fade(0,0,0,deep,[[0,"rgba(0,0,0,0)"],[1,"rgba(2,6,14,.72)"]]);ctx.fillRect(0,0,256,deep);
      for(let i=0;i<44;i++){const y=3+(i*29%(deep-16)),x=i*67%240,len=6+i*11%18;ctx.fillStyle="rgba(220,240,255,"+(.34-y/deep*.26)+")";ctx.fillRect(x,y,len,1)}
    })).setOrigin(0,0).setTileScale(.5,.5).setAlpha(.86).setDepth(10.5);
    const t={full:!!d.full,level:d.full?ZONE_FLOAT:empty,x1:d.x1,x2:d.x2,
      set:(full,now)=>{if(t.full===full&&!now)return;t.full=full;if(now)t.level=full?ZONE_FLOAT:empty;else playSfx("dash")},
      reset:()=>{if(room.puzzleOpen)t.set(!!d.full)},
      solved:(flag,now)=>{if(now&&flag===room.data.solve)t.set(!(d.dryAfter&&zoneWorld().keys.includes(d.dryAfter))&&!!d.answer,true)},
      update:(time,dt)=>{
        if(d.dryAfter&&t.full&&zoneWorld().keys.includes(d.dryAfter))t.set(false);
        const want=t.full?ZONE_FLOAT:empty,step=dt*.09;t.level+=Phaser.Math.Clamp(want-t.level,-step,step);
        front.clear();const on=t.level<=GROUND_Y+4;water.setVisible(on);if(!on)return;
        water.y=t.level;const h=Math.max(1,GROUND_Y+8-t.level);if(Math.abs(water.height-h)>.5)water.setSize(w,h);
        water.tilePositionX=time*.012;water.tilePositionY=0;
        /* 水面線：下面一道暗、上面一道亮，再加幾點反光 */
        for(const [dy,width,tone,a] of [[2,4,0x04121c,.5],[0,2,0xd6f1ff,.75]]){
          front.lineStyle(width,tone,a).beginPath();
          for(let x=d.x1;;x+=12){const px=Math.min(x,d.x2),y=t.level+dy+Math.sin(px/21+time/260)*2.2;if(x===d.x1)front.moveTo(px,y);else front.lineTo(px,y);if(px>=d.x2)break}
          front.strokePath();
        }
        for(let i=0;i<w/44;i++){const gx=d.x1+((i*47+time*.02)%(w-14)),a=.5+Math.sin(time/300+i*2)*.4;front.fillStyle(0xffffff,Math.max(0,a)*.6).fillRect(gx,t.level+5+i*13%20,9,1.5)}
      }};
    return t;
  },
  /* 牆上的水管：顏色加圖案，從閥門接到它管的那一池 */
  pipe(room,d){
    const s=room.s,c=ZONE_WATER[d.color],hex="#"+c.pipe.toString(16).padStart(6,"0"),g=s.add.graphics().setDepth(2.52);
    const xs=d.points.map(p=>p[0]),ys=d.points.map(p=>p[1]),ox=Math.min(...xs)-16,oy=Math.min(...ys)-16;
    s.add.image(ox,oy,zoneArt(room,"z-cv-"+room.key+"-"+d.id,Math.max(...xs)-ox+16,Math.max(...ys)-oy+16,(ctx,bg,fade)=>{
      const tone=()=>{ctx.globalCompositeOperation="color";ctx.globalAlpha=.8;ctx.fillStyle=hex;return()=>{ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1}};
      /* 把一塊畫在暫存畫布上上色再貼回來，才不會把旁邊一起染了（每塊都畫滿整個方框） */
      const piece=(w,h,paint)=>{const p=document.createElement("canvas");p.width=w*2;p.height=h*2;const q=p.getContext("2d");q.scale(2,2);paint(q);
        q.globalCompositeOperation="color";q.globalAlpha=.72;q.fillStyle=hex;q.fillRect(0,0,w,h);
        q.globalCompositeOperation="source-over";q.globalAlpha=1;return p};
      /* 圓管的明暗：上暗、偏上一道反光、下緣最暗 */
      const shade=(q,w,h)=>{const g=q.createLinearGradient(0,0,0,h);for(const [at,col] of [[0,"rgba(0,0,0,.45)"],[.3,"rgba(255,244,214,.55)"],[.55,"rgba(255,255,255,.08)"],[1,"rgba(0,0,0,.65)"]])g.addColorStop(at,col);q.fillStyle=g;q.fillRect(0,0,w,h)};
      for(let i=1;i<d.points.length;i++){
        const [ax,ay]=d.points[i-1],[bx,by]=d.points[i],len=Math.hypot(bx-ax,by-ay);
        const w=Math.ceil(len),tube=piece(w,14,q=>{
          if(bg)for(let x=0;x<w;x+=66)q.drawImage(bg,368,578,110,17,x,0,66,14);else{q.fillStyle="#6b5a3a";q.fillRect(0,0,w,14)}});
        shade(tube.getContext("2d"),w,14);
        ctx.save();ctx.translate(ax-ox,ay-oy);ctx.rotate(Math.atan2(by-ay,bx-ax));
        ctx.fillStyle="rgba(4,4,10,.65)";ctx.fillRect(-1,-8.5,len+2,18);ctx.drawImage(tube,0,-7,w,14);
        ctx.fillStyle=hex;ctx.globalAlpha=.5;ctx.fillRect(0,-3.5,len,1.5);ctx.globalAlpha=1;
        ctx.restore();
      }
      /* 接頭：背景水管上的銅箍 */
      const collar=(x,y,angle)=>{
        const ring=piece(11,22,q=>{if(bg)q.drawImage(bg,348,574,13,25,0,0,11,22);else{q.fillStyle="#8a6a2c";q.fillRect(0,0,11,22)}});
        ctx.save();ctx.translate(x-ox,y-oy);ctx.rotate(angle);ctx.fillStyle="rgba(4,4,10,.65)";ctx.fillRect(-6.5,-12,13,24);ctx.drawImage(ring,-5.5,-11,11,22);
        ctx.fillStyle="rgba(255,240,200,.4)";ctx.fillRect(-4,-8,8,1.5);ctx.restore();
      };
      d.points.forEach(([x,y],i)=>{
        const near=d.points[i?i-1:1],angle=Math.atan2(y-near[1],x-near[0]);
        if(i&&i<d.points.length-1){
          const r=ctx.createRadialGradient(x-ox-3,y-oy-3,1,x-ox,y-oy,11);r.addColorStop(0,"#f6e2b0");r.addColorStop(.35,hex);r.addColorStop(1,"#14100c");
          ctx.fillStyle=r;ctx.beginPath();ctx.arc(x-ox,y-oy,10,0,7);ctx.fill();
          const next=d.points[i+1];
          for(const p of [near,next]){const a=Math.atan2(p[1]-y,p[0]-x);collar(x+Math.cos(a)*14,y+Math.sin(a)*14,a)}
        }else collar(x-Math.cos(angle)*5,y-Math.sin(angle)*5,angle);
      });
    })).setOrigin(0,0).setScale(.5).setDepth(2.5);
    const [ix,iy]=d.badge;g.fillStyle(0x04040a,.6).fillCircle(ix,iy+2,21).fillStyle(0x6a5226,1).fillCircle(ix,iy,20).fillStyle(0x0d1230,1).fillCircle(ix,iy,16);
    g.lineStyle(1.5,0xf2dca0,.8).strokeCircle(ix,iy,19).lineStyle(2,c.pipe,.9).strokeCircle(ix,iy,16);
    if(c.icon==="drop")room.drawIcon(g,"drop",ix,iy,1,0x6fd0ff);
    else{g.fillStyle(0xffd76a,1).fillCircle(ix,iy,7);g.lineStyle(2.5,0xffd76a,1);for(let a=0;a<8;a++){const r=a*Math.PI/4;g.lineBetween(ix+Math.cos(r)*10,iy+Math.sin(r)*10,ix+Math.cos(r)*15,iy+Math.sin(r)*15)}}
    return {};
  },
  /* 轉盤閥門：敲一下或按上，它管的水池滿／空互換 */
  valve(room,d){
    const s=room.s,B=d.base,c=ZONE_WATER[d.color];
    softShadow(s,d.x,B+4,80,12,.55);
    s.add.image(d.x,B+2,valvePost(s,"#"+c.pipe.toString(16).padStart(6,"0"),d.color)).setOrigin(.5,1).setScale(.5).setDepth(6.2);
    const key="z-valve-"+(d.color==="sun"?"gold":"blue"),im=s.add.image(d.x,B-72,key).setDepth(6.4);
    if(s.textures.exists(key))im.setScale(94/im.height);else im.setVisible(false);
    room.plate(d.x,B-140,d.color==="sun"?"金閥門":"藍閥門");
    let turns=0;
    const t={r:66,y:B-72,glowAt:[d.x,B-72],box:{left:d.x-34,right:d.x+34,top:B-118,bottom:B-20},
      mark:()=>room.puzzleOpen?"new":"seen",
      use:()=>room.trigger(t),
      act:()=>{
        if(zoneStuck(room,"水閥固定住了，水位就停在這裡。"))return;
        for(const id of d.pools){const p=room.thing(id);p.set(!p.full);room.say0(p.full?"嘩啦啦……水灌進來了。":"咕嚕嚕……水排掉了。")}
        room.tried(room.data.solve);playSfx("hit",{light:true});playCue("gear-equip",1.2);
        s.tweens.add({targets:im,angle:++turns*180,duration:420,ease:"Quad.Out"});
      },
      demo:()=>{s.fxRing(d.x,B-72,0x9fe8ff,1.6);s.tweens.add({targets:im,angle:{from:turns*180,to:turns*180+45},duration:320,yoyo:true,repeat:2})}};
    return t;
  },
  /* 鐵閘：上半是石牆，下半是鐵柵；水滿的時候關著，排乾就升上去 */
  grate(room,d){
    const s=room.s,H=210,top=GROUND_Y+6-H;
    if(s.textures.exists("z-door-stone"))s.add.image(d.x,-20,"z-door-stone").setOrigin(.5,0).setDisplaySize(96,top+26).setDepth(6.7);
    else s.add.rectangle(d.x,-20,88,top+26,0x3b4060).setOrigin(.5,0).setDepth(6.7);
    const im=s.textures.exists("z-grate")?s.add.image(d.x,GROUND_Y+6,"z-grate").setOrigin(.5,1).setDisplaySize(86,H).setDepth(6.6)
      :s.add.rectangle(d.x,GROUND_Y+6,70,H,0x2a2f45).setOrigin(.5,1).setDepth(6.6);
    stoneSlab(s,d.x-52,top-10,104,20).setDepth(6.8).setTint(ZONE_STONE);
    let want=false;
    const t={open:false,
      sync:()=>{
        const open=!room.thing(d.pool).full;if(open===want)return;want=open;s.tweens.killTweensOf(im);
        if(!open){t.open=false;s.tweens.add({targets:im,y:GROUND_Y+6,duration:420,ease:"Quad.In",onComplete:()=>{playSfx("hit",{crash:true});s.fxShake(160,.004)}})}
        else s.tweens.add({targets:im,y:top+20,duration:700,delay:350,ease:"Quad.InOut",onComplete:()=>{t.open=true}});
      },
      solved:(flag,now)=>{if(now&&flag===room.data.solve&&!room.thing(d.pool).full){want=true;t.open=true;im.y=top+20}}};
    room.walls.push({x:d.x,half:36,solid:true,on:()=>!t.open});
    return t;
  },
  /* 兩池中間的水閘：任一邊有水就關著，箱子過不去（只是畫面，推箱子的規則在 crate） */
  sluice(room,d){
    const s=room.s,g=s.add.graphics().setDepth(6.05);
    for(const x of [d.x-48,d.x+48])stonePillarStub(s,x,GROUND_Y-70,16).setDepth(6);
    const board=s.textures.exists("z-grate")?s.add.image(d.x,0,"z-grate").setOrigin(.5,0).setDisplaySize(84,66).setDepth(6.15)
      :s.add.rectangle(d.x,0,76,60,0x2a2f45).setOrigin(.5,0).setDepth(6.15);
    let lift=0;
    return {update:(time,dt)=>{
      const open=room.things.every(o=>o.type!=="pool"||!o.full&&o.level>GROUND_Y);
      lift=Phaser.Math.Clamp(lift+(open?dt:-dt)/450,0,1);
      const y=GROUND_Y-62-lift*96;board.y=y;g.clear();
      g.lineStyle(3,0x6b5a3a,1).lineBetween(d.x-30,0,d.x-30,y+4).lineBetween(d.x+30,0,d.x+30,y+4);
    }};
  },
  /* 會浮的木箱：只能停在固定的幾格。有水就推不動；那一格的池子滿了會浮起來當踏腳 */
  crate(room,d){
    const s=room.s,H=ZONE_CRATE,ledge={x1:0,x2:0,top:9999,lift:true},floor=GROUND_Y-H;
    const slotIm=s.textures.exists("z-slot")?s.add.image(d.slots[d.goal],GROUND_Y+4,"z-slot").setDisplaySize(112,24).setDepth(3.2):null;
    const slotGlow=s.add.image(d.slots[d.goal],GROUND_Y-8,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x5fd8ff).setScale(3,.8).setDepth(3.3);
    const im=zoneImg(s,"z-crate",d.slots[d.start],GROUND_Y+4,H+4,6.3);
    const pool=()=>room.thing(d.pools[t.slot]),lift={ledge,before:9999,step:()=>{},update:()=>{}};
    const place=x=>{t.x=x;im.x=x;ledge.x1=x-H/2;ledge.x2=x+H/2;t.box.left=x-H/2-4;t.box.right=x+H/2+4;t.glowAt[0]=x};
    /* 停下推到一半的動畫，畫面一定落在程式記的那一格：歸位鈴打斷、掉幀、切頁都一樣 */
    let slide=null;
    const settle=()=>{slide?.remove();slide=null;t.moving=false;place(d.slots[t.slot])};
    const wobble=text=>{room.say0(text);playSfx("hit",{light:true});s.tweens.add({targets:im,angle:{from:-5,to:5},duration:70,yoyo:true,repeat:2,onComplete:()=>im.setAngle(0)})};
    const t={r:66,slot:d.start,y:floor+H/2,moving:false,glowAt:[d.slots[d.start],floor+H/2],box:{left:0,right:0,top:floor-10,bottom:GROUND_Y},
      mark:()=>room.puzzleOpen?"new":"seen",
      use:()=>room.trigger(t),
      act:by=>{
        if(t.moving||zoneStuck(room,"箱子卡在這裡就好。"))return;
        if(room.things.some(o=>o.type==="pool"&&o.full)){wobble(room.things.some(o=>o.type==="sluice")?"水閘關著，箱子只晃了一下。先把水都排掉。":"箱子浮在水上推不動，先把水排掉。");return}
        const dir=by==="hit"?s.face:Math.sign(t.x-s.hero.x)||1,next=t.slot+dir;
        if(next<0||next>=d.slots.length){wobble(dir<0?"箱子到最左邊了。繞到箱子左邊，往右推。":"箱子到最右邊了。繞到箱子右邊，往左推。");return}
        t.slot=next;t.moving=true;room.tried(room.data.solve);playSfx("hit",{heavy:true});s.fxDust(t.x,GROUND_Y+2,1.2,.6);
        slide=s.tweens.addCounter({from:t.x,to:d.slots[next],duration:300,ease:"Quad.Out",onUpdate:tw=>place(tw.getValue()),onComplete:settle});
      },
      reset:()=>{if(room.puzzleOpen){t.slot=d.start;settle()}},
      solved:(flag,now)=>{if(now&&flag===room.data.solve){t.slot=d.answer;settle()}},
      /* 水面高過地板就浮起來，頂面跟著水走，才站得上去；排乾就坐回地上（只是擺設） */
      sync:()=>{
        const p=d.pools[t.slot]&&pool(),wet=p&&p.level<GROUND_Y-30&&!t.moving,was=ledge.top;
        ledge.top=wet?Math.min(floor-2,p.level-30):9999;
        if(was>GROUND_Y)lift.before=ledge.top; /* 剛浮起來：只接從上面踩下來的人，站在旁邊的不會被吸上去 */
        t.base=GROUND_Y;t.box.top=(wet?ledge.top:floor)-6;t.box.bottom=wet?ledge.top+H:GROUND_Y;
      },
      demo:()=>{const ghost=zoneImg(s,"z-crate",t.x,GROUND_Y+4,H+4,6.35).setAlpha(.45);s.tweens.add({targets:ghost,x:d.slots[d.goal],duration:1300,ease:"Sine.InOut",onComplete:()=>ghost.destroy()})},
      update:(time)=>{
        const wet=ledge.top<GROUND_Y;im.y=wet?ledge.top+H+Math.sin(time/300)*1.6:GROUND_Y+4;
        slotIm?.setAlpha(t.slot===d.goal?1:.75);slotGlow.setAlpha(t.slot===d.goal?.85:.35+Math.sin(time/260)*.18).setVisible(room.puzzleOpen);
        if(d.solveWhen==="float"&&room.puzzleOpen&&!t.moving&&t.slot===d.goal&&pool().full&&pool().level<=ZONE_FLOAT+2)room.solve(room.data.solve);
      }};
    place(d.slots[d.start]);
    room.lifts.push(lift);s.ledges.push(ledge);
    return t;
  },
  /* 天花板垂下來的感應板：木箱浮上來頂到它就亮 */
  plate(room,d){
    const s=room.s,y=ZONE_FLOAT-32,g=s.add.graphics().setDepth(6);
    g.lineStyle(3,0x6b5a3a,1).lineBetween(d.x-40,0,d.x-40,y-52).lineBetween(d.x+40,0,d.x+40,y-52);
    const im=s.add.image(d.x,y+2,"z-plate-off").setOrigin(.5,1).setDepth(6.5);
    const fit=key=>{if(s.textures.exists(key)){im.setTexture(key);im.setScale(100/im.width)}};
    let on=room.done(room.data.solve);fit(on?"z-plate-on":"z-plate-off"); /* 解過的重進不再響一次 */room.plate(d.x,y-82,"感應板");
    return {update:()=>{
      const crate=room.thing(d.crate),now=room.done(room.data.solve)||crate.slot===d.slot&&room.thing(d.pool).level<=ZONE_FLOAT+2;
      if(now!==on){on=now;fit(now?"z-plate-on":"z-plate-off");if(now){playCue("quiz-ok",1.3);s.fxRing(d.x,y-20,0x9fe8ff,1.4)}}
    }};
  }
});

Object.assign(ZONES.rooms,{
  /* ---------- 水道一：認識排水 ---------- */
  water1:{name:"地下水道・引水口",node:"water",width:1170,bg:"z-bg-water",ledge:"iron",gaps:[],platforms:[{x1:545,x2:665,top:345}],solve:"water1",show:"valve",
    goal:"目標：讓鐵閘升起來",doneGoal:"目標：走進下一間",
    intro:"鐵閘泡在水裡，關得緊緊的。牆上的水管接著那個藍色閥門。",doneText:"水排掉了，鐵閘升起來了！",
    keeperTalk:["閥門轉一下水就動，不用等誰。下一間有個會浮的箱子。"],
    hints:[{at:40,text:"順著藍色水管看過去，它接到哪裡？"},
      {at:80,text:"敲一下藍閥門。",glow:"valve"},
      {at:120,text:"看好了：閥門一轉，池子裡的水就會動。",glow:"valve",demo:"valve"}],
    rule:room=>{if(!room.thing("pool").full&&room.thing("grate").open)room.solve("water1")},
    things:[
      {type:"door",id:"back",x:90,to:"court",at:"water",label:"回前庭"},
      {type:"lamp",id:"lamp",x:185},
      {type:"pipe",id:"pipe",color:"drop",points:[[300,390],[300,200],[500,200],[500,456]],badge:[400,200]},
      {type:"valve",id:"valve",x:300,color:"drop",pools:["pool"]},
      {type:"pool",id:"pool",x1:420,x2:860,full:true,answer:false},
      {type:"chest",id:"water-chest",x:605,base:345},
      {type:"grate",id:"grate",x:760,pool:"pool"},
      zoneNext(1090,"water2","water1")]},
  /* ---------- 水道二：先擺箱子，再注水 ---------- */
  water2:{name:"地下水道・浮箱間",node:"water",width:1170,bg:"z-bg-water",ledge:"iron",gaps:[],platforms:[{x1:735,x2:965,top:285}],solve:"water2",show:"crate",
    goal:"目標：爬上高台的門",doneGoal:"目標：踩著箱子上高台",
    intro:"高台上有扇門，跳不上去。地上有個會浮的箱子，和一格發亮的卡槽。",doneText:"箱子浮起來卡住了，高台那扇門的鎖也鬆開了！",
    keeperTalk:["浮起來的箱子可以踩。"],
    hints:[{at:40,text:"箱子浮起來就能踩。要讓它浮在哪裡，才搆得到高台？"},
      {at:80,text:"趁沒水的時候，把箱子敲到發亮的卡槽。",glow:"crate"},
      {at:120,text:"箱子推到卡槽，再轉金閥門注水。",glow:"valve",demo:"crate"}],
    ambush:{flag:"water2-fight",mobs:[[420,"imp"],[500,"skeleton"],[610,"grimoire"]]},
    things:[
      {type:"door",id:"back",x:90,to:"water1",at:"next",label:"回上一間"},
      {type:"reset",id:"bell",x:180,resets:["pool","crate"]},
      {type:"pipe",id:"pipe",color:"sun",points:[[270,390],[270,200],[500,200],[500,456]],badge:[385,200]},
      {type:"valve",id:"valve",x:270,color:"sun",pools:["pool"]},
      {type:"pool",id:"pool",x1:360,x2:720,color:"sun",full:false,answer:true},
      {type:"crate",id:"crate",slots:[430,550,670],pools:["pool","pool","pool"],start:0,goal:2,answer:2,solveWhen:"float"},
      {type:"lamp",id:"lamp",x:800},
      zoneNext(880,"water3","water2",{base:285,needMsg:"高台的門卡著。要讓箱子浮在發亮的卡槽上。",...zoneGuarded("water2-fight")})]},
  /* ---------- 水道三：兩個水池，順序不能錯 ---------- */
  water3:{name:"地下水道・雙水池",node:"water",width:1170,bg:"z-bg-water",ledge:"iron",gaps:[],platforms:[],solve:"water3",show:"crate",
    goal:"目標：讓箱子頂到右邊的感應板",
    doneGoal:w=>w.keys.includes("drop")?"目標：走捷徑回前庭":"目標：拿走水滴鑰匙",
    intro:"箱子浮在左邊的金色水池裡。右邊的藍色水池上面，吊著一塊感應板。",doneText:"感應板亮了，石門升起來了！",
    keeperTalk:["水閘只有兩邊都沒水的時候才打開。"],
    hints:[{at:40,text:"箱子要到右邊去，可是中間的水閘關著。什麼時候它才會開？"},
      {at:80,text:"兩個水池都排空，箱子才推得過去。",glow:"gold"},
      {at:120,text:"排左池，把箱子敲到右邊的卡槽，再注滿右池。",glow:"crate",demo:"crate"}],
    things:[
      {type:"door",id:"back",x:90,to:"water2",at:"next",label:"回上一間"},
      {type:"lamp",id:"lamp",x:320},
      {type:"pipe",id:"pipeL",color:"sun",points:[[240,390],[240,205],[375,205],[375,456]],badge:[307,205]},
      {type:"pipe",id:"pipeR",color:"drop",points:[[858,390],[858,205],[790,205],[790,456]],badge:[824,205]},
      {type:"valve",id:"gold",x:240,color:"sun",pools:["left"]},
      {type:"pool",id:"left",x1:345,x2:535,color:"sun",full:true,answer:false,dryAfter:"drop"},
      {type:"sluice",id:"sluice",x:598},
      {type:"pool",id:"right",x1:662,x2:812,full:false,answer:true,dryAfter:"drop"},
      {type:"crate",id:"crate",slots:[430,598,737],pools:["left",null,"right"],start:0,goal:2,answer:2,solveWhen:"float"},
      {type:"reset",id:"bell",x:165,resets:["left","right","crate"]},
      {type:"plate",id:"plate",x:737,crate:"crate",pool:"right",slot:2},
      {type:"valve",id:"blue",x:858,color:"drop",pools:["right"]},
      {type:"stone",id:"stone",x:940,flag:"water3"},
      {type:"key",id:"key",x:1018,key:"drop",short:"water",need:"water3"},
      {type:"door",id:"home",x:1112,to:"court",at:"water",label:"回前庭",ready:room=>zoneWorld().keys.includes("drop"),needMsg:"台座上的鑰匙還沒拿。"}]}
});

/* ===== 鐘樓：升降台與時間 =====
   敲鐘以後平台只動一陣子，鐘上的光圈就是剩下的時間；趕不上兩次自動延長，三次以後可以翻沙漏不倒數。 */
const zoneBellSecs=room=>room.free?null:room.fails>=2?16:12;
const BELFRY_MEET=45; /* 鐘樓二「碰頭附近」的高度容許值 */
function zoneLate(room,key,part){ /* 這樣東西的倒數又走完一次（沒趕上） */
  if(part.expired===(room.memo[key]||0))return false;room.memo[key]=part.expired;return true;
}
function zoneFail(room){
  room.fails++;room.logOf(room.data.solve).tries++;
  if(room.fails===2)room.say0("守門人把鐘擺調鬆了：接下來的時間會長一點。");
  else if(room.fails===3)room.say0("守門人把沙漏放在旁邊了：翻過來，鐘就不倒數。");
}

Object.assign(ZONE_PARTS,{
  /* 吊鐘：敲或按上。watch＝鐘上的光圈跟著哪一樣東西倒數 */
  bell(room,d){
    const s=room.s,B=d.base,cy=B-88,rope=s.add.graphics().setDepth(2.7),ring=s.add.graphics().setDepth(6.75);
    rope.lineStyle(4,0x6b5a3a,1).lineBetween(d.x,0,d.x,B-134);
    const key="z-bell-"+d.art,im=s.add.image(d.x,B-138,key).setOrigin(.5,0).setDepth(6.6);
    if(s.textures.exists(key))im.setScale(100/im.height);else im.setVisible(false);
    room.plate(d.x,B-154,d.label);
    let tick=-1;
    const t={r:66,y:cy,glowAt:[d.x,cy],box:{left:d.x-38,right:d.x+38,top:B-132,bottom:B-40},
      mark:()=>room.puzzleOpen?"new":"seen",
      use:()=>room.trigger(t),
      act:()=>{playCue("prop-bell",d.art==="sun"?1:.82);s.fxRing(d.x,cy,0xffe27a,1.1);
        s.tweens.add({targets:im,angle:{from:-11,to:11},duration:110,yoyo:true,repeat:2,onComplete:()=>im.setAngle(0)});
        room.data.ring(room,d.id)},
      demo:()=>{ /* 鐘響一下、要動的那塊平台淡淡地走一遍 */
        s.fxRing(d.x,cy,0xffe27a,1.6);const L=room.thing(d.watch);if(!L)return;
        const w=L.ledge.x2-L.ledge.x1||(L.full??140),x=L.ledge.x1;
        const ghost=s.add.rectangle(x,L.demoFrom??L.ledge.top,w,14,0xffe694,.45).setOrigin(0,0).setDepth(8);
        s.tweens.add({targets:ghost,y:L.demoTo??(L.ledge.top===L.low?L.high:L.low),duration:1400,ease:"Sine.InOut",onComplete:()=>ghost.destroy()});
      },
      update:()=>{
        ring.clear();const L=room.thing(d.watch);if(!L||L.left===null||!L.total){tick=-1;return}
        const k=Math.max(0,L.left/L.total),last=L.left<=(d.urgent??3); /* urgent：最後幾秒才變紅急響 */
        ring.lineStyle(7,0x120a1c,.7).beginPath().arc(d.x,cy,58,0,Math.PI*2).strokePath();
        ring.lineStyle(5,last?0xff6b5a:0xffe27a,1).beginPath().arc(d.x,cy,58,-Math.PI/2,-Math.PI/2+Math.PI*2*k).strokePath();
        const beat=Math.floor(L.left*(last?3:1));if(beat!==tick){tick=beat;playCue("ui-click",last?1.9:1.2)}
      }};
    return t;
  },
  /* 伸縮橋：伸出來才踩得到，時間到收回去；站在上面就退回 back */
  span(room,d){
    const s=room.s,full=d.x2-d.x1,ledge={x1:d.x1,x2:d.x1,top:9999,lift:true},ghost=s.add.graphics().setDepth(2.8);
    /* 收起來的樣子：橋板縮在側邊露出一截，下面一道很淡的影子，看得出它會伸出來 */
    for(let i=0;i<4;i++)ghost.fillStyle(0x0a0712,.13-i*.025).fillRect(d.x1,d.top+2+i*7,full,22-i*3);
    const gear=(x,width)=>(s.textures.exists("z-bridge-gear")?s.add.tileSprite(x,d.top-4,width,32,"z-bridge-gear").setTileScale(.5,.5):s.add.rectangle(x,d.top-4,width,22,0xb8892e)).setOrigin(0,0);
    const stub=gear(d.x1-6,46).setDepth(6.1);
    for(const x of [d.x1,d.x2])zoneBracket(s,x,d.top+27);
    const im=gear(d.x1,full).setDepth(6).setVisible(false);
    let w=0;
    const t={ledge,left:null,total:null,on:false,locked:false,expired:0,ticket:0,full,demoFrom:d.top,demoTo:d.top,
      extend:secs=>{if(t.locked)return;t.on=true;t.left=t.total=secs;playCue("door")},
      lock:()=>{t.locked=t.on=true;t.left=null;w=full},
      reset:()=>{t.ticket++;if(!t.locked){t.on=false;t.left=null}}, /* ticket：還沒伸出來的那一次一起作廢 */
      solved:flag=>{if(flag===room.data.solve)t.lock()},
      step:dt=>{
        if(t.left!==null&&(t.left-=dt)<=0){
          t.left=null;t.on=false;t.expired++;
          if(room.rider===t){room.place(d.back,d.top);room.say0("橋收回去了！退回中層，再敲一次乙鐘。")}
        }
        w=Phaser.Math.Clamp(w+(t.on?dt:-dt)*560,0,full);ledge.x2=d.x1+w;ledge.top=t.on&&w>6?d.top:9999;
      },
      update:time=>{im.setVisible(w>2).setSize(Math.max(1,w),im.height).setAlpha(t.left!==null&&t.left<3&&Math.sin(time/60)<0?.55:1);if(im.setTileScale)im.tilePositionX=(full-w)*2; /* 花紋跟著前端滑出來 */ghost.setVisible(!t.locked);stub.setVisible(w<full)}};
    room.lifts.push(t);s.ledges.push(ledge);
    return t;
  },
  /* 窗外遠方鐘塔的鐘：聽到這邊的鐘聲會亮起來回敲 */
  far(room,d){
    const s=room.s,x=d.x,y=d.y;
    s.add.image(x,y,zoneWindow(room,"z-cv-farbell",100,128,[52,172,104,170],[13,11,74,109],(ctx,fade,px,py,pw,ph)=>{
      ctx.fillStyle=fade(px+14,0,px+pw-14,0,[[0,"#2c3660"],[1,"#141b38"]]);ctx.fillRect(px+16,py+52,pw-32,ph); /* 遠方鐘塔 */
      ctx.beginPath();ctx.moveTo(px+8,py+53);ctx.lineTo(px+pw/2,py+22);ctx.lineTo(px+pw-8,py+53);ctx.fill();
      ctx.fillStyle="rgba(5,8,22,.85)";zoneArch(ctx,px+23,py+58,pw-46,46,16);ctx.fill();
    })).setScale(.5).setDepth(2.4);
    const im=s.add.image(x,y+10,"z-farbell-off").setDepth(2.5);
    const fit=key=>{if(s.textures.exists(key)){im.setTexture(key);im.setScale(52/im.height)}};
    fit("z-farbell-off");room.plate(x,y-76,"遠方的鐘");
    const lit=on=>{fit(on?"z-farbell-on":"z-farbell-off")};
    return {
      ring:()=>room.later(450,()=>{lit(true);playCue("prop-bell",1.7);s.fxRing(x,y+8,0xffd24a,1.7);
        s.tweens.add({targets:im,angle:{from:-16,to:16},duration:120,yoyo:true,repeat:3,onComplete:()=>im.setAngle(0)});
        room.later(2200,()=>{if(!room.done(room.data.solve))lit(false)})}),
      solved:flag=>{if(flag===room.data.solve)lit(true)}};
  },
  /* 沙漏：趕不上三次以後才出現，翻過來鐘就不倒數 */
  hourglass(room,d){
    const s=room.s,x=d.x,B=d.base,g=s.add.graphics().setDepth(6.4);
    const plate=room.plate(x,B-92,"沙漏");
    const draw=()=>{const on=room.fails>=3;g.clear();plate.setVisible(on);if(!on)return;
      g.fillStyle(0x6a4416,1).fillRect(x-18,B-66,36,7).fillRect(x-18,B-12,36,7);
      g.fillStyle(room.free?0x8fd8ff:0xffd76a,1).fillTriangle(x-13,B-59,x+13,B-59,x,B-36).fillTriangle(x-13,B-12,x+13,B-12,x,B-36);
      g.lineStyle(2,0xfff4d6,.9).strokeTriangle(x-13,B-59,x+13,B-59,x,B-36).strokeTriangle(x-13,B-12,x+13,B-12,x,B-36)};
    const use=()=>{room.free=!room.free;playCue("gear-equip");room.say0(room.free?"沙漏翻過來了：鐘不倒數，慢慢走。":"沙漏轉回來了：鐘照常倒數。")};
    const t={r:50,glowAt:[x,B-36],mark:()=>"new",update:()=>{t.use=room.fails>=3?use:null;draw()}};
    return t;
  }
});

Object.assign(ZONES.rooms,{
  /* ---------- 鐘樓一：認識計時 ---------- */
  belfry1:{name:"鐘樓・鐘梯",node:"belfry",width:1170,bg:"z-bg-belfry",ledge:"brass",gaps:[],platforms:[{x1:222,x2:322,top:345},{x1:662,x2:962,top:285}],solve:"belfry1",show:"bell",
    goal:"目標：搭升降台到上層",doneGoal:"目標：走進下一間",
    intro:"上層的門太高了。旁邊有一口鐘，和一塊掛著鐵鍊的升降台。",doneText:"上來了！高處的門打開了。",
    keeperTalk:["鐘聲只能讓平台動一陣子。下一間有兩塊。"],
    hints:[{at:40,text:"敲敲看那口鐘，注意哪裡在動。"},
      {at:80,text:"鐘響完，升降台才會動。趁這一下站上去。",glow:"bell"},
      {at:120,text:"看淡淡的影子：鐘響以後平台往上走，你要在上面。",glow:"bell",demo:"bell"}],
    ring:room=>{const L=room.thing("lift");if(room.free&&L.target===L.high&&room.rider!==L)L.go(L.low);else L.start(zoneBellSecs(room))},
    rule:(room,rider)=>{const L=room.thing("lift"),m=room.memo;
      if(rider===L&&L.ledge.top<=L.high+.5){room.solve("belfry1");L.lock(L.high);return}
      if(rider!==L)m.riding=false;else if(!m.riding){m.riding=true;room.say0("站到頂再離開！")} /* 半路跳去門口不算 */
      if(zoneLate(room,"lift",L))zoneFail(room)},
    things:[
      {type:"door",id:"back",x:90,to:"court",at:"belfry",label:"回前庭"},
      {type:"lamp",id:"lamp",x:170},
      {type:"reset",id:"reset",x:720,resets:["lift"]},
      {type:"chest",id:"belfry-chest",x:272,base:345},
      {type:"bell",id:"bell",x:420,art:"sun",label:"日鐘",watch:"lift"},
      {type:"lift",id:"lift",x1:520,x2:655,low:GROUND_Y,high:285,speed:92,delay:1.8,call:true,answer:285},
      {type:"hourglass",id:"glass",x:800},
      zoneNext(862,"belfry2","belfry1",{base:285,needMsg:"門還鎖著：要搭升降台，站到頂再離開。"})]},
  /* ---------- 鐘樓二：兩台一起動，在中間換乘 ---------- */
  belfry2:{name:"鐘樓・雙升降台",node:"belfry",width:1170,bg:"z-bg-belfry",ledge:"brass",gaps:[],platforms:[{x1:150,x2:250,top:235},{x1:610,x2:905,top:212}],solve:"belfry2",show:"bell",
    goal:"目標：換乘到右邊的升降台上去",doneGoal:"目標：走進下一間",
    intro:"一口鐘，兩塊升降台。一塊往上、一塊往下，會在中間碰頭停一下。",doneText:"接上了！高處的門打開了。",
    keeperTalk:["兩塊平台碰頭的時候，可以從這塊走到那塊。"],
    hints:[{at:40,text:"敲鐘以後，看兩塊平台在哪裡碰頭。"},
      {at:80,text:"敲完鐘，趁升降台還沒動，站上左邊那塊。",glow:"bell"},
      {at:120,text:"兩塊停在一起的時候，往右走過去。",glow:"bell",demo:"bell"}],
    ambush:{flag:"belfry2-fight",mobs:[[360,"gargoyle"],[460,"imp"],[550,"skeleton"]]},
    ring:room=>{
      const A=room.thing("liftA"),B=room.thing("liftB");
      room.memo.rung=true;
      if(room.free&&A.target===A.high&&room.rider!==B){A.go(A.low);B.go(B.high);return}
      const secs=room.free?null:1.8+2.5+(room.fails>=2?3:1.5); /* 敲完等 1.8 秒、走 2.5 秒碰頭，停一下就各自回去 */
      A.start(secs);B.start(secs);
    },
    rule:(room,rider)=>{
      const A=room.thing("liftA"),B=room.thing("liftB"),b=room.s.hero.body,m=room.memo;
      /* 一定要敲過鐘、左邊那塊真的載著人升起來，再換到右邊才算（二段跳、蝙蝠直接上右台不算） */
      /* 兩台都要在交會高度附近（前後各約一秒，走早走晚一點都算）：剛起飛就飛過去、或右台還高高在上就跳上去，都不算 */
      if(rider===A){if(m.rung&&A.ledge.top<=A.high+BELFRY_MEET)m.chain="A"}
      else if(rider===B){if(m.chain==="A")m.chain=B.ledge.top>=B.low-BELFRY_MEET?"AB":""}
      else if(b.blocked.down&&Math.abs(b.bottom-GROUND_Y)<3||m.chain==="A"&&A.ledge.top>=A.low-1)m.chain="";
      const level=rider===A&&m.chain==="A"&&Math.abs(A.ledge.top-B.ledge.top)<4;
      if(level&&!m.level){const s=room.s,x=(A.ledge.x2+B.ledge.x1)/2,y=A.ledge.top; /* 兩台齊平那一刻：喊一聲、兩塊亮一下 */
        s.floatText(x,y-150,"現在往右走！","#ffe694",32,false,"rgba(10,12,28,.86)");room.say0("兩台齊平了，現在往右走！");playCue("quiz-ok",1.3);
        for(const L of [A,B])s.fxRing((L.ledge.x1+L.ledge.x2)/2,y,0xffe694,1.3)}
      m.level=level;
      if(rider===B&&B.ledge.top<=B.high+.5){
        if(m.chain==="AB"){room.solve("belfry2");A.lock(A.high);B.lock(B.high);return}
        if(!m.told){m.told=true;room.say0("門沒有反應。要先搭左邊那塊，碰頭時走過來，機關才接得上。")}
      }else m.told=false;
      if(room.free&&rider===B&&B.ledge.top>=B.low-.5&&!m.leaving){m.leaving=true;room.later(600,()=>{m.leaving=false;if(room.rider===B){A.go(A.low);B.go(B.high)}})}
      if(zoneLate(room,"lift",B)&&m.chain!=="AB")zoneFail(room);
    },
    things:[
      {type:"door",id:"back",x:90,to:"belfry1",at:"next",label:"回上一間"},
      {type:"bell",id:"bell",x:235,art:"moon",label:"月鐘",watch:"liftA",urgent:.8},
      {type:"chest",id:"belfry-sky",x:200,base:235},
      {type:"lift",id:"liftA",x1:318,x2:450,low:GROUND_Y,high:295,speed:70,delay:1.8,call:true,answer:295},
      {type:"lift",id:"liftB",x1:462,x2:594,low:295,high:212,home:"high",speed:34,delay:1.8,answer:212},
      {type:"reset",id:"reset",x:690,resets:["liftA","liftB"]},
      {type:"hourglass",id:"glass",x:760},
      {type:"lamp",id:"lamp",x:880},
      zoneNext(830,"belfry3","belfry2",{base:212,needMsg:"門還鎖著：要從左邊的升降台換到右邊，機關才接得上。",...zoneGuarded("belfry2-fight")})]},
  /* ---------- 鐘樓三：兩段計時，等遠方回敲 ---------- */
  belfry3:{name:"鐘樓・回聲橋",node:"belfry",width:1170,bg:"z-bg-belfry",ledge:"brass",gaps:[],platforms:[{x1:436,x2:622,top:295},{x1:778,x2:1050,top:295}],solve:"belfry3",show:"bellA",
    goal:"目標：走到右邊高台",
    doneGoal:w=>w.keys.includes("bell")?"目標：走捷徑回前庭":"目標：拿走鐘的鑰匙",
    intro:"左邊一塊升降台，右邊的橋收著。中層還掛著另一口鐘。",doneText:"走過來了！橋扣住了，不會再收回去。",
    keeperTalk:["這裡的鐘聲要等遠方回敲。沒有回音，橋就不會動。"],
    hints:[{at:40,text:"先想辦法上到中層。下面那口鐘管哪一塊？"},
      {at:80,text:"搭上升降台以後，敲中層那口鐘。",glow:"bellB"},
      {at:120,text:"遠方的鐘回敲，橋就會伸出來。趁它沒收回去走過去。",glow:"bellB",demo:"bellB"}],
    ring:(room,id)=>{
      const L=room.thing("lift");
      if(id==="bellA"){if(L.locked!==null)room.say0("升降台已經扣住了。站到它下面，它會下來接你。");else L.start(zoneBellSecs(room));return}
      if(L.locked===null&&Math.abs(L.ledge.top-L.high)>1){room.say0("月鐘還沒接上：要趁升降台停在上面的時候敲。");room.s.floatText(545,150,"月鐘還沒接上","#ffd0a0",26,false,"rgba(10,12,28,.86)");return}
      if(L.locked===null){L.lock(L.high);room.say0("月鐘接上了！升降台扣在中層。聽，遠方的鐘……")}
      room.thing("far").ring();const secs=zoneBellSecs(room);
      const span=room.thing("span"),ticket=span.ticket;
      room.later(900,()=>{if(span.ticket===ticket)span.extend(secs)});
    },
    rule:(room,rider)=>{
      const P=room.thing("span"),h=room.s.hero,m=room.memo;
      if(rider===P)m.crossed=true;else if(!P.on)m.crossed=false;
      if(m.crossed&&h.body.blocked.down&&Math.abs(h.body.bottom-P.demoTo)<4&&h.x>P.ledge.x1+P.full){room.solve("belfry3");return}
      const lift=zoneLate(room,"lift",room.thing("lift")),span=zoneLate(room,"span",P);if(lift||span)zoneFail(room);
    },
    things:[
      {type:"door",id:"back",x:90,to:"belfry2",at:"next",label:"回上一間"},
      {type:"bell",id:"bellA",x:205,art:"sun",label:"日鐘",watch:"lift"},
      {type:"lift",id:"lift",x1:296,x2:428,low:GROUND_Y,high:295,speed:90,delay:1.8,call:true,answer:295},
      {type:"bell",id:"bellB",x:545,base:295,art:"moon",label:"月鐘",watch:"span"},
      {type:"far",id:"far",x:700,y:190},
      {type:"reset",id:"reset",x:660,resets:["lift","span"]},
      {type:"span",id:"span",x1:622,x2:778,top:295,back:560},
      {type:"hourglass",id:"glass",x:740},
      {type:"lamp",id:"lamp",x:1010},
      {type:"key",id:"key",x:835,base:295,key:"bell",short:"belfry",need:"belfry3",needMsg:"鑰匙被扣著。要讓橋接上、走過來才行。"},
      {type:"door",id:"home",x:920,base:295,to:"court",at:"belfry",label:"回前庭",ready:room=>zoneWorld().keys.includes("bell"),needMsg:"台座上的鑰匙還沒拿。"}]}
});
