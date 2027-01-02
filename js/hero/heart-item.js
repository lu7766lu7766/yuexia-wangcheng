/* 補血的紅寶石心：長相、大小、怎麼掉出來。燭台、菁英、解謎、守衛戰、地圖編輯器擺的都用這一支。
   撿到補多少在 game-scene.js，不會跑掉在 drops-stay.js。
   使用者 2027-01-02：「愛心這道具看起來很突兀」——原本是平塗的紅心，尖端還陷進地板。 */
"use strict";
const HEART_ITEM={url:"assets/hd98/item/heart.webp",h:46,glow:"heart-glow"};
const HEART_SCENE={
  /* still＝擺在原地不會掉；size＝畫出來的高度 */
  dropHeart(x,y,{size=HEART_ITEM.h,vx=0,vy=-190,bounce=.45,depth=9,still=false}={}){
    const heart=this.heartsGroup.create(x,y,"heart",0).setDepth(depth),k=this.hdFit(heart,size),b=heart.body;
    b.setSize(size*.7/k,size*.98/k); /* 碰撞到圖的底：尖端站在石面上，不陷下去 */
    if(still)b.setAllowGravity(false);else heart.setBounce(bounce);
    heart.setVelocity(vx,vy);
    if(!this.textures.exists(HEART_ITEM.glow))this.textures.addCanvas(HEART_ITEM.glow,fbCanvas(1,96,96,c=>{
      const g=c.createRadialGradient(48,48,4,48,48,48);g.addColorStop(0,"rgba(255,96,72,.75)");g.addColorStop(.4,"rgba(200,40,50,.28)");g.addColorStop(1,"rgba(150,10,40,0)");
      c.fillStyle=g;c.fillRect(0,0,96,96)}));
    /* 呼吸的是寶石透出來的光，東西本身不縮放 */
    const glow=this.add.image(x,y,HEART_ITEM.glow).setDepth(depth-.1).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(size*2,size*2).setAlpha(.45);
    this.tweens.add({targets:glow,alpha:.85,duration:760,yoyo:true,repeat:-1,ease:"Sine.inOut"});
    heart.setData("glow",glow);heart.once("destroy",()=>{this.tweens?.killTweensOf(glow);glow.destroy()});
    return heart;
  }
};
if(typeof BattleScene!=="undefined"&&BattleScene)Object.assign(BattleScene.prototype,HEART_SCENE);
