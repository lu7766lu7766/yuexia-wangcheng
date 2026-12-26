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

Object.assign(ZONE_PARTS,{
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
    const s=room.s,g=s.add.graphics().setDepth(2.4),x=d.x,y=d.y;
    const draw=lit=>{
      g.clear();
      g.fillStyle(0x0a1230,1).fillRoundedRect(x-44,y-56,88,112,{tl:44,tr:44,bl:4,br:4});
      g.fillStyle(0xdfeaff,.8).fillCircle(x-20,y-26,7);
      g.fillStyle(0x2a3358,1).fillRect(x+6,y-14,22,66).fillTriangle(x+2,y-14,x+32,y-14,x+17,y-34).fillRect(x-40,y+34,80,18);
      g.fillStyle(lit?0xffe27a:0x141b38,1).fillRect(x+12,y-4,10,13).fillRect(x+12,y+18,10,13);
      if(lit)g.fillStyle(0xffe27a,.25).fillCircle(x+17,y+2,28);
      g.lineStyle(6,0xc9a227,1).strokeRoundedRect(x-44,y-56,88,112,{tl:44,tr:44,bl:4,br:4});
    };
    draw(false);room.plate(x,y-74,"望塔窗口");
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
    stonePillarStub(s,d.x,B-44,44).setDepth(5.9);softShadow(s,d.x,B+4,70,12,.6);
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
  tower1:{name:"城樓・鏡廳",node:"tower",width:1170,bg:"z-bg-tower",gaps:[],platforms:[{x1:760,x2:870,top:200}],solve:"tower1",show:"m1",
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
  tower2:{name:"城樓・雙鏡間",node:"tower",width:1170,bg:"z-bg-tower",gaps:[],platforms:[{x1:575,x2:795,top:345}],solve:"tower2",show:"m1",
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
  tower3:{name:"城樓・望塔",node:"tower",width:1170,bg:"z-bg-tower",gaps:[],platforms:[{x1:150,x2:266,top:345}],solve:"tower3",show:"m1",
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
      {type:"window",id:"window",x:765,y:165},
      {type:"light",id:"light",from:{x:540,y:40},to:"m1"},
      {type:"stone",id:"stone",x:940,flag:"tower3"},
      {type:"key",id:"key",x:1018,key:"moon",short:"tower",need:"tower3"},
      {type:"door",id:"home",x:1112,to:"court",at:"tower",label:"回前庭",ready:room=>zoneWorld().keys.includes("moon"),needMsg:"台座上的鑰匙還沒拿。"}]}
});
