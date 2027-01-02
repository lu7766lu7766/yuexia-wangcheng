/* 管編輯器的出入口淨空預覽，直接問遊戲的 EntryCalm，不移動物件或改規則。 */
"use strict";
window.MapClearance=(()=>{
  const {G,mobY}=MapObjects,{rect,words}=MapWorkspaceView;
  const label=(env,p)=>{
    const op=Castle.openings(env.key).find(o=>o.id===p.id),to=ZONES.rooms[op?.to]?.name;
    return to?"「"+to+"」入口":p.id==="lamp"?"存檔燈":p.id==="start"?"房間起點":"入口 x "+Math.round(p.x);
  };
  function areas(env,points){
    return points.map(p=>{
      const x1=Math.max(0,p.x-ENTRY_CALM.near),x2=Math.min(MapObjects.width(env.room),p.x+ENTRY_CALM.near);
      const y1=Math.max(MapObjects.sky(env.room),p.y-ENTRY_CALM.level),y2=Math.min(G+4,p.y+ENTRY_CALM.level);
      return rect("entry",{x1,x2,y1,y2})+words("hint",p.x,y1+17,"入口淨空");
    }).join("");
  }
  function predict(env,points,wave,added,editing){
    const w=MapObjects.crew(env.room,wave);
    if(!w||!added.length)return [];
    const at=editing?.i??w.mobs.length,tuple=m=>[m.x,m.kind,m.elite,m.top===undefined?undefined:{top:m.top}];
    const list=w.mobs.flatMap((m,i)=>m[3]?.off||i===editing?.i?[]:[{m,idx:i}]);
    const entries=added.map((m,i)=>({m:tuple(m),idx:at+i}));list.push(...entries);list.sort((a,b)=>a.idx-b.idx);
    return points.flatMap(p=>{
      const ctx=EntryCalm.ctx(env.live,{entry:[p.x,p.y],at:p.id,...(wave!=="mobs"&&{wave:w})});
      if(!EntryCalm.focus(points,ctx).length)return [];
      const to=EntryCalm.plan(env.key,list,ctx),name=label(env,p);
      return entries.flatMap(({m,idx})=>{
        const next=to.find(a=>a.idx===idx)?.m;
        if(next&&m[0]===next[0])return [];
        return [{from:m[0],to:next?.[0],y:mobY(MapEdits.mobAt(m)),name}];
      });
    });
  }
  function markers(moves){
    return moves.map(({from,to,y})=>to===undefined?words("hint",from,y-20,"淨空後不出現"):
      '<line class="goto" x1="'+from+'" x2="'+to+'" y1="'+(y-20)+'" y2="'+(y-20)+'"/>'+
      rect("goto",{x1:to-22,x2:to+22,y1:y-56,y2:y})+words("hint",to,y-60,"遊戲出生點")).join("");
  }
  function message(moves){
    return [...new Set(moves.map(m=>m.to===undefined?"從"+m.name+"進來，這隻找不到空位，遊戲裡不會出現。":
      "從"+m.name+"進來，遊戲裡會被挪到 x "+m.to+"。"))].join(" ");
  }
  return {areas,predict,markers,message};
})();
