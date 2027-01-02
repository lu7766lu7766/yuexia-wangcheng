/* 地面怎麼鋪：石磚牆面、走得上去的石面與金飾收邊、背景往地面沉下去的影子。
   使用者 2027-01-02：「地板跟背景的銜接很生硬」「腳尖完全顯示出來會不會好一點」。
   人站在石面中間（前後都看得到石板），不是踩在一條切齊的線上。只管畫面；踩得到的地在 zones.js 的 grounds。 */
"use strict";
/* 圖是 0.21 倍畫的：back 是石面露在站立線後面的高度，h 是整張圖的高度；帶子一半在站立線後（墊在物件後面）、一半在前 */
const FLOOR_EDGE={key:"floor-edge",url:"assets/hd98/floor/floor-edge.webp",scale:.21,back:11,h:36.75,
  depth:{shade:1.235,back:1.24,front:2.01},shade:{h:58,alpha:.5},end:10};
const FLOOR_SCENE={
  /* spans＝有地的幾段；缺口處斷開。同場景換房寬度和缺口都會變，要整排重鋪 */
  buildFloor(spans){
    for(const t of [...this.floorTiles||[],...this.floorEdges||[]])t.destroy();
    this.floorTiles=[];this.floorEdges=[];
    if(!this.textures.exists("raw-floor"))return;
    if(spans.length)this.floorShade();
    for(const [from,to] of spans){
      const x1=from===0?from-this.padL:from,x2=to===this.worldW?to+this.padR:to;
      const ft=this.add.tileSprite((x1+x2)/2,GROUND_Y+35,x2-x1,70,"raw-floor").setDepth(2);
      ft.tileScaleX=0.21;ft.tileScaleY=0.21;this.floorTiles.push(ft);
      if(this.textures.exists(FLOOR_EDGE.key))this.floorEdge(x1,x2,from>0,to<this.worldW);
    }
  },
  /* 背景往地面沉下去：整間房一整條，遇到缺口不斷開，不然牆上會留一道直線；
     一路暗到站立線為止，早停的話坑口上緣會露出一條亮帶 */
  floorShade(){
    const {h,alpha}=FLOOR_EDGE.shade,c=0x04050c,g=this.add.graphics().setDepth(FLOOR_EDGE.depth.shade);
    g.fillGradientStyle(c,c,c,c,0,0,alpha,alpha).fillRect(-this.padL,GROUND_Y-h,this.worldW+this.padL+this.padR,h);
    this.floorEdges.push(g);
  },
  /* cutL／cutR＝那一頭是缺口：石面在斷口暗下來，看得出樓板到這裡為止 */
  floorEdge(x1,x2,cutL,cutR){
    const E=FLOOR_EDGE,keep=o=>{this.floorEdges.push(o);return o},w=x2-x1,top=GROUND_Y-E.back,c=0x04050c;
    const strip=(y,h,skip,depth)=>{
      const t=keep(this.add.tileSprite(x1,y,w,h,E.key).setOrigin(0,0).setDepth(depth));
      t.tileScaleX=t.tileScaleY=E.scale;t.tilePositionX=x1/E.scale;t.tilePositionY=skip/E.scale;
    };
    strip(top,E.back,0,E.depth.back);strip(GROUND_Y,E.h-E.back,E.back,E.depth.front);
    const ends=keep(this.add.graphics().setDepth(E.depth.front+.005)),H=E.h-E.back;
    if(cutL)ends.fillGradientStyle(c,c,c,c,.7,0,.7,0).fillRect(x1,GROUND_Y,E.end,H);
    if(cutR)ends.fillGradientStyle(c,c,c,c,0,.7,0,.7).fillRect(x2-E.end,GROUND_Y,E.end,H);
  }
};
if(typeof BattleScene!=="undefined"&&BattleScene)Object.assign(BattleScene.prototype,FLOOR_SCENE);
