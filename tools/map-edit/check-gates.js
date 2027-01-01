/* 地圖編輯器的鐵柵檢查：蓋到不該蓋的、沒接拉桿或壓板、從某一頭走進來會永遠打不開。
   只看整理好的房間資料（check.js 的 context()），不碰畫面；一般的牆、石台、怪、寶箱歸 check.js。 */
"use strict";
(function(root){
const HALF=26,    /* 鐵柵擋人的半寬（edit-gate.js 的 EDIT_GATE.half） */
  GROUND=470,
  HERO=21,
  NEAR_EXIT=90,
  APART=100;      /* 兩個要按上的東西至少隔多遠 */
const TRIGGER={"edit-lever":"拉桿","edit-plate":"壓板"};

const MapGates={
  HALF,
  /* ctx.gates＝[{id,x}]、ctx.triggers＝[{id,type,x,y,gate}]；flood、spans 借 check.js 的跳躍算法 */
  gates(ctx,{flood,spans,reachOf,nameOf}){
    const out=[],gates=ctx.gates||[],triggers=ctx.triggers||[],W=ctx.width,sky=0-(ctx.rise||0);
    const add=(thing,code,text,level="red")=>out.push({level,code,room:ctx.key,text:text+"（x="+thing.x+"）。",x:thing.x,
      top:thing.y===undefined?sky:thing.y-90,box:{x1:thing.x-HALF,x2:thing.x+HALF,top:thing.y===undefined?sky:thing.y-90,bottom:thing.y??GROUND},
      thing:thing.id,tag:[thing.id,thing.x,code].join(",")});
    const name=g=>"鐵柵 "+(g.id.split("-").pop());
    gates.forEach((g,i)=>{
      const say=(code,what)=>add(g,code,name(g)+what),hits=(x,half)=>Math.abs(g.x-x)<HALF+half;
      if(g.x-HALF<0||g.x+HALF>W){say("gate-outside","超出房間了");return}
      if((ctx.exits||[]).some(e=>Math.abs(g.x-(e.dir==="left"?0:W))-HALF<NEAR_EXIT))say("gate-exit","蓋住了出口");
      if((ctx.doors||[]).some(d=>hits(d.x,40)))say("gate-door","蓋住了門");
      const land=(ctx.landings||[]).find(l=>hits(l.x,HERO));
      if(land)say("gate-landing","蓋住了落點：從"+land.label+"進來的人會卡住");
      if(Number.isFinite(ctx.lamp)&&hits(ctx.lamp,30))say("gate-lamp","蓋住了存檔燈");
      if((ctx.chests||[]).some(c=>hits(c.x,30)))say("gate-chest","蓋住了寶箱");
      if((ctx.mobs||[]).some(m=>hits(m.x,24)))say("gate-mob","壓在怪的出生點上");
      if((ctx.gaps||[]).some(p=>g.x+HALF>p.from&&g.x-HALF<p.to))say("gate-gap","壓在缺口上");
      if((ctx.holes||[]).some(h=>g.x+HALF>h.from&&g.x-HALF<h.to))say("gate-hole","擋住了上下的通路");
      if(gates.slice(i+1).some(o=>hits(o.x,HALF)))say("gate-stack","和另一扇鐵柵疊在一起");
      const trap=(ctx.traps||[]).find(o=>reachOf(o).some(r=>Math.abs(r.y-GROUND)<40&&r.x1<g.x+HALF&&r.x2>g.x-HALF));
      if(trap)add(g,"gate-trap",name(g)+"和"+nameOf(trap.type)+"疊在一起，人會卡在陷阱上","yellow");
      if(!triggers.some(t=>t.gate===g.id))say("gate-unlinked","沒有接拉桿或壓板，永遠打不開。請放一支並選這一扇");
    });
    const floor=spans(ctx.gaps||[],W),steps=(ctx.steps||[]).filter(p=>!p.locked);
    triggers.forEach((t,i)=>{
      const what=TRIGGER[t.type];
      if(!gates.some(g=>g.id===t.gate)){add(t,"gate-missing",what+"接的鐵柵不在這間");return}
      if(gates.some(g=>Math.abs(g.x-t.x)<HALF+30))add(t,"trigger-gate",what+"和鐵柵疊在一起了，挪開一點");
      const others=[...triggers.slice(i+1),...(ctx.presses||[]).filter(o=>o.id!==t.id&&!triggers.some(x=>x.id===o.id))];
      if(others.some(o=>Math.abs(o.x-t.x)<APART&&Math.abs((o.y??GROUND)-t.y)<40))add(t,"trigger-crowd",what+"和旁邊要按上的東西太近，會分不出按到哪一個");
    });
    if(!gates.length)return out;

    /* 鐵柵（和整面的牆）把房間切成幾段 */
    const cuts=[...gates.map(g=>({x:g.x,gate:g.id})),...(ctx.walls||[]).filter(w=>!w.top).map(w=>({x:w.x}))].sort((a,b)=>a.x-b.x);
    const region=x=>cuts.filter(c=>c.x<x).length;
    const bounds=r=>[r?cuts[r-1].x:0,r<cuts.length?cuts[r].x:W];
    /* 架在高處的拉桿、壓板：同一段裡要從地面跳得上去（不算二段跳） */
    const usable=triggers.filter(t=>{
      if(!gates.some(g=>g.id===t.gate))return false;
      if(t.y>=GROUND)return true;
      const [lo,hi]=bounds(region(t.x));
      const clip=p=>({...p,x1:Math.max(p.x1,lo),x2:Math.min(p.x2,hi)});
      const ground=floor.map(clip).filter(p=>p.x2>p.x1),all=[...ground,...steps.map(clip).filter(p=>p.x2>p.x1)];
      const ok=[...flood(all,ground,0)].some(s=>Math.abs(s.top-t.y)<4&&t.x>=s.x1&&t.x<=s.x2);
      if(!ok)add(t,"trigger-high",TRIGGER[t.type]+"放在跳不上去的地方，請改放地面或矮一點的石台");
      return ok;
    });
    /* 從每一個入口走進來：打得開的打開、走過去再找下一支，最後每一扇接了線的鐵柵都要打得開 */
    const entries=[...(ctx.exits||[]).map(e=>({x:e.dir==="left"?0:W,label:e.label})),
      ...(ctx.doors||[]).map(d=>({x:d.x,label:d.label})),...(ctx.landings||[]).map(l=>({x:l.x,label:l.entry||l.label}))];
    const stuck=new Map();
    for(const entry of entries){
      const open=new Set(),reach=new Set([region(entry.x)]);
      for(let grew=true;grew;){
        grew=false;
        for(const t of usable)if(reach.has(region(t.x))&&!open.has(t.gate)){open.add(t.gate);grew=true}
        cuts.forEach((c,i)=>{
          if(!c.gate||!open.has(c.gate)||reach.has(i)===reach.has(i+1))return;
          reach.add(i);reach.add(i+1);grew=true;
        });
      }
      for(const g of gates){
        const i=cuts.findIndex(c=>c.gate===g.id);
        if(!open.has(g.id)&&(reach.has(i)||reach.has(i+1))&&usable.some(t=>t.gate===g.id)&&!stuck.has(g.id))stuck.set(g.id,{g,entry});
      }
    }
    for(const {g,entry} of stuck.values())add(g,"gate-stuck",name(g)+"：從"+entry.label+"走進來打不開（能開它的拉桿或壓板在另一邊）。請在這一邊也放一支接它的");
    return out;
  }
};

if(typeof module!=="undefined"&&module.exports)module.exports={MapGates};
root.MapGates=MapGates;
})(typeof window!=="undefined"?window:globalThis);
