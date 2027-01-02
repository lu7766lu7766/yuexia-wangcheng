/* 基本怪（骷髏、石骨兵、滾石蟲）站在石台上：管「腳下給一塊只接住牠的地、走到台邊就停」。
   不管會飛的怪，也不管新怪（foes-more-scene.js 自己有站台的規則）。高度寫在怪的第四欄 {top}，沒寫的怪完全不走這裡。 */
"use strict";
const FoeLedge={
  /* x 腳下、高度 top 的那一座石台；沒寫高度、高度是地面、那裡沒有石台都回 null */
  at(ledges,x,top){return Number.isFinite(top)&&top<GROUND_Y-8?(ledges||[]).find(p=>Math.abs(p.top-top)<6&&x>p.x1-8&&x<p.x2+8)||null:null},
  /* 這隻怪腳下的高度：預警、揚塵、揮砍判定都用它 */
  floor(m){return m.getData("ledge")?.top??GROUND_Y},
  /* 走到台邊就停 */
  keep(x,p){const pad=Math.min(24,(p.x2-p.x1)/2);return Math.max(p.x1+pad,Math.min(p.x2-pad,x))},
  /* 生出來的當下把牠放到台上；回傳 false＝照舊站地面 */
  stand(s,m,opt){
    if(m.more||m.getData("fly"))return false;
    const p=this.at(s.ledges,m.x,opt?.top);if(!p)return false;
    const lift=GROUND_Y-p.top,floor=s.add.zone((p.x1+p.x2)/2,p.top+10,p.x2-p.x1,20);
    s.physics.add.existing(floor,true);
    const hold=s.physics.add.collider(m,floor);
    m.y-=lift;m.body.updateFromGameObject();
    m.setData({ledge:{top:p.top,x1:p.x1,x2:p.x2},opt,baseY:m.getData("baseY")-lift});
    m.getData("shadow")?.setY(p.top+6);
    m.once("destroy",()=>{s.physics?.world?.removeCollider(hold);floor.destroy()});
    return true;
  }
};
if(typeof module!=="undefined"&&module.exports)module.exports={FoeLedge};
