/* edge-brake.js — v97 按著方向鍵走邊緣換房時，新房間的洞如果就在門邊，先在洞口站住半秒多再放行。
   不這樣做的話，玩家還沒看清楚新房間就掉下去了（斷軌懸橋、分揀 8、回信長廊、石巨人 2…）。
   換方向、起跳、或等過那半秒，都照平常走；每次換房只擋一次。
   放開再按不算數（不然一放一按就掉下去），半秒照樣算完。衝刺、狼衝不歸這裡管。 */
const EDGE_BRAKE={ms:600,near:30,far:260,life:2500};
const EdgeBrake={
  arm(room,dir,x){room.edgeBrake=dir==="left"||dir==="right"?{dir:dir==="right"?1:-1,x,until:0,end:0}:null},
  filter(scene,axis){
    const room=scene.quest,b=room?.edgeBrake;
    if(!b)return axis;
    const h=scene.hero,now=scene.time.now;
    b.end||=now+EDGE_BRAKE.life;
    if(Math.abs(axis)<.05)return axis;
    if(Math.sign(axis)!==b.dir||now>b.end||Math.abs(h.x-b.x)>EDGE_BRAKE.far||h.body.velocity.y<-20||b.until&&now>=b.until){room.edgeBrake=null;return axis}
    if(!h.body.blocked.down||Math.abs(h.body.bottom-GROUND_Y)>6)return axis;
    const near=room.openGaps?.().some(g=>{const d=b.dir>0?g.from-h.x:h.x-g.to;return d>-20&&d<EDGE_BRAKE.near});
    if(!near)return axis;
    b.until||=now+EDGE_BRAKE.ms;
    return 0;
  }
};
if(typeof Castle!=="undefined"){
  const carryOn=Castle.applyCarry;
  Castle.applyCarry=function(scene,room,carry,opening={}){
    const out=carryOn.call(this,scene,room,carry,opening);
    if(carry&&!opening.reset&&!Passage.isPass(opening))EdgeBrake.arm(room,carry.dir,scene.hero.x);
    return out;
  };
}
