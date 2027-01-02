/* 搬東西、搬怪的檢查規則：壓到出入口、搬到門的另一邊、站得太靠近出口、解謎房提醒試玩。
   只看 MapCheck.context 整理好的資料，不碰畫面。由 check.js 的 changed() 呼叫；改之前就有的不算。 */
(function(root){
"use strict";
const GROUND=470,HERO=21,EXIT_NEAR=110,HOME=260,LEVEL=200,STAND=40; /* STAND 跟 SAVE_LAMP.stand 一樣 */
const issue=(ctx,level,code,text,x,y,extra)=>({level,code,room:ctx.key,text:text+"（x="+Math.round(x)+"）。",x,top:y-70,box:{x1:x-30,x2:x+30,top:y-70,bottom:y},...extra});
const MapThingRules={
  /* 東西放的地方：出房、壓住落點、出口、往下的通路、存檔燈；跟別的東西擠在一起只提醒 */
  placed(ctx){
    const out=[],list=ctx.placed||[];
    for(const t of list){
      if(t.hang)continue; /* 掛在牆上的不擋路 */
      const add=(level,code,text)=>out.push(issue(ctx,level,code,t.label+text,t.x,t.y,{thing:t.id,tag:[t.id,Math.round(t.x),t.y,code].join(",")}));
      /* 有寬度的（輸送帶）看整段 [x1,x2]，不是只看左端 */
      const long=Number.isFinite(t.x2),x1=long?t.x1:t.x,x2=long?t.x2:t.x,edge=long?0:20,pad=long?0:24;
      const level=y=>Math.abs(y-t.y)<40,near=(x,y,d)=>level(y)&&x1-x<d&&x-x2<d;
      if(x1<edge||x2>ctx.width-edge){add("red","thing-outside","超出房間了");continue}
      const land=(ctx.landings||[]).find(l=>near(l.x,l.y,pad+HERO));
      if(land)add("red","thing-landing","壓在從"+land.label+"進來的落點上");
      const exit=(ctx.exits||[]).find(e=>level(e.y)&&(e.dir==="left"?x1<EXIT_NEAR:x2>ctx.width-EXIT_NEAR));
      if(exit)add("red","thing-exit","壓在"+exit.label+"上");
      const hole=(ctx.holes||[]).find(h=>h.dir==="down"&&level(GROUND)&&x2>h.from-20&&x1<h.to+20);
      if(hole)add("red","thing-hole","蓋住了"+hole.label);
      if(Number.isFinite(ctx.lamp)&&near(ctx.lamp,ctx.lampY??GROUND,long?30:56))add("red","thing-lamp","和存檔燈擠在一起");
      if(t.press&&list.some(o=>o!==t&&o.press&&near(o.x,o.y,64)))add("yellow","thing-crowd","和旁邊要按上的東西太近，可能分不出按到哪一個");
    }
    return out;
  },
  /* 存檔燈：人倒下後站在燈的右邊（STAND），那裡也要站得住、不壓出口和要按的東西。flood、spans 借 check.js 的 */
  lamp(ctx,{flood,spans}){
    const x=ctx.lamp,y=ctx.lampY??GROUND,out=[];
    if(!Number.isFinite(x))return out;
    const add=(level,code,text)=>out.push(issue(ctx,level,code,"存檔燈"+text,x,y,{tag:[x,y].join(",")})),level=v=>Math.abs(v-y)<40;
    const ground=spans(ctx.gaps||[],ctx.width),fixed=(ctx.steps||[]).filter(p=>!p.locked),all=[...ground,...fixed,...(ctx.bridges||[])],still=[...ground,...fixed,...(ctx.supports||[])];
    const on=(s,at)=>Math.abs(s.top-y)<4&&at>=s.x1&&at<=s.x2;
    if(x<20||x+STAND>ctx.width-20)add("red","lamp-outside","太靠近房間邊緣，倒下後站不進來");
    else if(![x,x+STAND].every(at=>still.some(s=>on(s,at))))add("red","lamp-float","或它右邊那一格底下沒有東西可以站");
    const hole=(ctx.holes||[]).find(h=>h.dir==="down"&&y>=GROUND-4&&x+STAND+8>h.from&&x-8<h.to);
    if(hole)add("red","lamp-hole","蓋住了"+hole.label);
    const exit=(ctx.exits||[]).find(e=>level(e.y)&&(e.dir==="left"?x<60:x+STAND>ctx.width-30));
    if(exit)add("red","lamp-exit","壓在"+exit.label+"上");
    const door=(ctx.doors||[]).find(d=>level(d.y)&&Math.abs(d.x-x)<70);
    if(door)add("red","lamp-door","擋住"+door.label);
    const near=!ctx.lampHidden&&(ctx.placed||[]).find(t=>t.press&&level(t.y)&&Math.abs(t.x-x)<36);
    if(near)add("red","lamp-thing","和"+near.label+"擠在一起");
    const wall=(ctx.barriers||[]).find(w=>Math.abs(w.x-x)<60||Math.abs(w.x-x-STAND)<30);
    if(wall)add("red","lamp-wall","擠在"+wall.label+"上");
    if(y<GROUND-4){
      const entries=[...(ctx.landings||[]),...(ctx.exits||[])].filter(e=>e.y<GROUND-4);
      const got=flood(all,[...ground,...all.filter(s=>entries.some(e=>Math.abs(s.top-e.y)<4&&e.x>=s.x1-20&&e.x<=s.x2+20))],1);
      if(![...got].some(s=>on(s,x)))add("red","lamp-stranded","放在跳不上去的石台上，走不到");
    }
    return out;
  },
  /* 伏擊的怪遊戲不會自動挪開：離出入口太近要先講 */
  squads(ctx){
    return (ctx.squads||[]).filter(m=>m.set!=="mobs"&&m.set!=="after").flatMap(m=>{
      const y=m.top??GROUND,at=[...(ctx.landings||[]),...(ctx.exits||[])].find(p=>Math.abs(p.y-y)<LEVEL&&Math.abs(p.x-m.x)<HOME);
      return at?[issue(ctx,"yellow","squad-entry",m.label+"離"+at.label+"太近，一走進來就會碰到",m.x,y,{tag:[m.set,m.i,m.x].join(",")})]:[];
    });
  },
  /* 跟改之前比：怪或東西被搬到門、斷橋的另一邊 */
  crossed(now,before){
    const out=[],walls=now.barriers||[],between=(a,b)=>walls.find(w=>(a-w.x)*(b-w.x)<0);
    for(const m of now.squads||[]){
      const was=(before.squads||[]).find(o=>o.set===m.set&&o.i===m.i),wall=was&&m.set!=="mobs"&&between(was.x,m.x);
      if(wall)out.push(issue(now,"red","squad-crossed",m.label+"被"+wall.label+"隔在另一邊，打不到牠，門就不會開",m.x,m.top??GROUND,{tag:[m.set,m.i].join(",")}));
    }
    /* 燈搬到門或斷橋的另一邊：倒下後會從還沒打開的那一頭站起來 */
    const wall=Number.isFinite(now.lamp)&&Number.isFinite(before.lamp)&&between(before.lamp,now.lamp);
    if(wall)out.push(issue(now,"red","lamp-crossed","存檔燈被搬到"+wall.label+"的另一邊，倒下後會從那裡站起來",now.lamp,now.lampY??GROUND,{tag:"lamp"}));
    for(const t of now.placed||[]){
      const was=(before.placed||[]).find(o=>o.id===t.id),from=was?.reach||[was?.x],ends=t.reach||[t.x];
      /* 過關要用的連觸發線一起看：線在石樑後面，伏擊就叫不出來 */
      const wall=was&&(between(was.x,t.x)||t.need&&ends.map((x,i)=>between(from[i]??was.x,x)).find(Boolean));
      if(wall&&!t.hang)out.push(issue(now,t.need?"red":"yellow","thing-crossed",t.label+(t.need?"搬到"+wall.label+"的另一邊，就用不到、過不了關":"搬到"+wall.label+"的另一邊了，要過了那裡才碰得到"),t.x,t.y,{thing:t.id,tag:t.id}));
    }
    return out;
  },
  /* 過關要用的東西放在跳不上去的石台上。flood、spans 借 check.js 的 */
  stranded(ctx,{flood,spans}){
    const ground=spans(ctx.gaps||[],ctx.width),all=[...ground,...(ctx.steps||[]).filter(p=>!p.locked),...(ctx.bridges||[])];
    const entries=[...(ctx.landings||[]),...(ctx.exits||[])].filter(e=>e.y<GROUND-4);
    const on=(s,x,y)=>Math.abs(s.top-y)<4&&x>=s.x1-20&&x<=s.x2+20;
    const got=flood(all,[...ground,...all.filter(s=>entries.some(e=>on(s,e.x,e.y)))],1);
    return (ctx.placed||[]).filter(t=>!t.hang&&t.press&&t.y<GROUND-4&&all.some(s=>on(s,t.x,t.y))&&![...got].some(s=>on(s,t.x,t.y)))
      .map(t=>issue(ctx,"red","thing-stranded",t.label+"放在跳不上去的石台上，碰不到",t.x,t.y,{thing:t.id,tag:t.id+","+t.y}));
  },
  /* 有機關的房間：程式看不出解不解得開，老實說要試一次 */
  retry(now,before){
    const shape=c=>JSON.stringify([c.steps,c.gaps,(c.placed||[]).filter(t=>!t.hang).map(t=>[t.id,t.x,t.y])]);
    if(!now.puzzle||shape(now)===shape(before))return [];
    return [{level:"yellow",code:"puzzle-retry",room:now.key,text:"這間有機關，程式看不出解不解得開，記得試玩一次。",tag:"retry"}];
  }
};
if(typeof module!=="undefined"&&module.exports)module.exports={MapThingRules};
root.MapThingRules=MapThingRules;
})(typeof window!=="undefined"?window:globalThis);
