"use strict";
/* v94 高解析畫面：遊戲邏輯一樣用 1170×540 的座標，畫布改照螢幕真正的像素數畫，平板、手機與大螢幕才不會糊。
   作法：只在「畫到畫布上」時把繪圖範圍乘上倍率 k；特效用的離螢幕畫面維持原尺寸。鏡頭、座標、判定都不受影響。
   裝置跟不上就自動降一級，最低回到以前的畫質。 */
const Sharp={
  k:1,cap:2,step:.25,textK:2,slowMs:23,slowFrames:75,game:null,
  /* 螢幕上實際有多少像素 → 倍率；差不到 15% 就照原樣，不多花力氣 */
  want(){
    const c=this.game?.canvas;if(!c)return 1;
    const need=(c.clientWidth||1170)*(window.devicePixelRatio||1)/1170;
    return need<1.15?1:Math.min(this.cap,Power.cap(this.game.canvas.clientWidth||1170),Math.ceil(need/this.step)*this.step);
  },
  attach(game){
    const r=game.renderer,gl=r?.gl;this.k=1;this.game=game;this.put=null;this.bad=0;this.last=0;
    if(!gl)return; /* 沒有 WebGL 的瀏覽器維持原樣 */
    const raw={viewport:gl.viewport.bind(gl),scissor:gl.scissor.bind(gl),bind:gl.bindFramebuffer.bind(gl)};
    const last={viewport:[0,0,r.width,r.height],scissor:[0,0,r.width,r.height]};let off=false; /* off＝正在畫離螢幕畫面 */
    const put=kind=>{const k=off?1:this.k,[x,y,w,h]=last[kind];raw[kind](Math.round(x*k),Math.round(y*k),Math.round(w*k),Math.round(h*k))};
    gl.viewport=(x,y,w,h)=>{last.viewport=[x,y,w,h];put("viewport")};
    gl.scissor=(x,y,w,h)=>{last.scissor=[x,y,w,h];put("scissor")};
    gl.bindFramebuffer=(target,fb)=>{raw.bind(target,fb);if(off!==!!fb){off=!!fb;put("viewport");put("scissor")}};
    Object.defineProperty(gl,"drawingBufferHeight",{configurable:true,get:()=>r.height}); /* 引擎拿它把上下顛倒的座標換回來，要給邏輯高度 */
    this.put=()=>{put("viewport");put("scissor")};
    const fit=()=>this.fit();
    game.scale.on("resize",fit);game.events.on("prestep",fit);
    game.events.on("poststep",()=>this.watch());
    fit();
  },
  fit(){
    const c=this.game?.canvas,r=this.game?.renderer;if(!c||!this.put||!r?.gl)return;
    const k=this.want(),w=Math.round(r.width*k),h=Math.round(r.height*k);
    if(c.width===w&&c.height===h&&k===this.k)return;
    this.k=k;c.width=w;c.height=h;this.put();
  },
  /* 連續一段時間都低於約 43 fps：降一級（細的降半倍、手機降四分之一倍）。切到別的分頁、暫停、載入時的停頓不算 */
  watch(){
    const now=performance.now(),d=now-this.last;this.last=now;
    if(this.k<=1||Power.resting||document.hidden||d>250||!battleScene?.hero?.body||battleScene.sys.isPaused?.())return;
    this.bad=Math.max(0,this.bad+(d>this.slowMs?1:-.6));
    if(this.bad>this.slowFrames){this.bad=0;this.cap=Math.max(1,this.k-(this.k>1.5?.5:.25));this.fit()}
  }
};
/* 遊戲裡的字也用兩倍畫，放大後邊緣才利 */
if(typeof Phaser!=="undefined"){
  const T=Phaser.GameObjects.Text.prototype,draw=T.updateText;
  T.updateText=function(){
    if(!this.sharpText){this.sharpText=true;if(Sharp.game?.renderer?.gl&&this.style.resolution===1)this.style.resolution=Sharp.textK}
    return draw.apply(this,arguments);
  };
}
