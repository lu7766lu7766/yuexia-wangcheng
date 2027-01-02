/* 掉出來的東西不會跑掉：愛心落地就停、不滑出房間、掉進缺口會飛回主角手上；裝備也不掉到房間外面。
   使用者 2027-01-02：「掉落的物品會移動，剛剛有個愛心飄出地圖了」。
   只管位置。愛心怎麼來、補多少在 game-scene.js；裝備掉落在 gear.js。 */
"use strict";
const DROP_STAY={edge:34,brake:900,deep:60,pull:7};
const DROP_STAY_SCENE={
  dropBounds(){return [(this.worldL||0)+DROP_STAY.edge,this.worldW-DROP_STAY.edge]},
  /* 每幀一次 */
  keepDrops(dt){
    const [lo,hi]=this.dropBounds(),h=this.hero;
    for(const d of this.drops||[]){const x=Phaser.Math.Clamp(d.x,lo,hi);if(x!==d.x){d.x=x;d.vx=0}}
    for(const heart of this.heartsGroup?.getChildren()||[]){
      heart.getData("glow")?.setPosition(heart.x,heart.y);
      const b=heart.body;if(!b?.enable||!b.allowGravity&&!heart.getData("back"))continue; /* 編輯器擺的愛心本來就不動 */
      if(!heart.getData("back")&&heart.y>GROUND_Y+DROP_STAY.deep){heart.setData("back",true);b.setAllowGravity(false);heart.setVelocity(0,0)}
      if(heart.getData("back")){ /* 掉進缺口：飛回主角身邊，碰到就撿起來 */
        const k=1-Math.exp(-dt/1000*DROP_STAY.pull);
        heart.setVelocity(0,0);heart.setPosition(heart.x+(h.x-heart.x)*k,heart.y+(h.y-heart.y)*k);continue;
      }
      b.setDragX(b.blocked.down||b.touching.down?DROP_STAY.brake:b.drag.x<DROP_STAY.brake?b.drag.x:0);
      const x=Phaser.Math.Clamp(heart.x,lo,hi);if(x!==heart.x){heart.x=x;heart.setVelocityX(0)}
    }
  }
};
if(typeof BattleScene!=="undefined"&&BattleScene){
  Object.assign(BattleScene.prototype,DROP_STAY_SCENE);
  const P=BattleScene.prototype,update=P.update;
  P.update=function(time,dt){const out=update.call(this,time,dt);if(this.heartsGroup?.children&&this.hero?.body&&!this.physics.world.isPaused)this.keepDrops(Math.min(50,dt));return out};
}
