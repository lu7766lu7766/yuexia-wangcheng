/* hud-fade.js — v95 血條擋到路的時候自動變淡
   左上角的血條（手機更大塊）會蓋住房間左上角：往上的缺口看不見、跳到高處連主角都被遮住。
   主角跳到血條後面，或走近一個被血條蓋住的往上出口時，血條變淡看得穿；剛受傷 1.6 秒內一律恢復清楚。 */
const HUD_FADE={near:340,every:90,hurt:1600};
const HudFade=(()=>{
  let on=false,next=0,hp=null,hurtAt=-1e9;
  const over=(a,b)=>a.l<b.r&&a.r>b.l&&a.t<b.b&&a.b>b.t;
  function want(room){
    const s=room?.s,h=s?.hero,hud=document.getElementById("domHud");if(!h?.body||!hud)return false;
    if(hp!==null&&s.hp<hp)hurtAt=performance.now();
    hp=s.hp;
    if(performance.now()-hurtAt<HUD_FADE.hurt)return false;
    const c=s.game.canvas.getBoundingClientRect(),r=hud.getBoundingClientRect();if(!r.width||!c.width)return false;
    const cam=s.cameras.main,k=c.width/s.scale.width,ky=c.height/s.scale.height;
    /* 血條換成房間裡的座標 */
    const box={l:(r.left-c.left)/k+cam.scrollX,r:(r.right-c.left)/k+cam.scrollX,t:(r.top-c.top)/ky+cam.scrollY,b:(r.bottom-c.top)/ky+cam.scrollY};
    const b=h.body;
    if(over(box,{l:b.left,r:b.right,t:b.bottom-120,b:b.bottom}))return true;
    return (room.passage?.holes||[]).some(o=>{
      if(!o.up)return false;
      const w=(o.op.w||PASSAGE.width)/2,x=o.op.x;
      return Math.abs(h.x-x)<HUD_FADE.near&&over(box,{l:x-w,r:x+w,t:0,b:46});
    });
  }
  function sync(room){
    const now=performance.now();if(room&&now<next)return;
    next=now+HUD_FADE.every;
    const to=!!room&&want(room);if(!room)hp=null;
    if(to===on)return;
    on=to;document.getElementById("domHud")?.classList.toggle("see-through",on);
  }
  return {sync,get on(){return on}};
})();
