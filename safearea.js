"use strict";
/* v96 手機安全區：瀏海、圓角、底部橫條各佔多少 px。貼著畫面邊、用程式算位置的東西（知識卡、寶物卡、小地圖）都問這裡，
   不要再寫死離邊 8px（使用者 2027-01-01：手機版知識卡超出螢幕）。 */
const SafeArea={
 at:"",v:null,
 get(){
  const at=innerWidth+"x"+innerHeight+"@"+(screen.orientation?.angle??window.orientation??0); /* 左右翻轉時瀏海換邊，寬高卻沒變 */
  if(this.v&&this.at===at)return this.v;
  const p=document.createElement("div");
  p.style.cssText="position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
  document.body.append(p);
  const c=getComputedStyle(p),n=k=>parseFloat(c["padding"+k])||0;
  this.v={t:n("Top"),r:n("Right"),b:n("Bottom"),l:n("Left")};this.at=at;
  p.remove();return this.v;
 },
 /* 真的看得到的範圍：再扣掉手機瀏覽器收放的網址列 */
 box(gap=8){
  const i=this.get(),v=window.visualViewport,x=v?.offsetLeft||0,y=v?.offsetTop||0,w=v?Math.min(v.width,innerWidth):innerWidth,h=v?Math.min(v.height,innerHeight):innerHeight;
  return {left:x+i.l+gap,top:y+i.t+gap/2,right:x+w-i.r-gap,bottom:y+h-i.b-gap/2};
 },
 /* 畫在畫布上的東西，右邊緣在 x（畫布座標）時要往左讓多少 */
 shiftLeft(game,x){
  const i=this.get();if(!i.r||!game?.canvas)return 0;
  const c=game.canvas.getBoundingClientRect(),k=c.width/game.scale.width;
  return k?Math.max(0,Math.round((c.left+x*k-(innerWidth-i.r))/k)):0;
 }
};
/* 轉向、網址列收放：小地圖跟著重新讓位 */
for(const ev of ["resize","orientationchange"])addEventListener(ev,()=>{
 clearTimeout(SafeArea.timer);
 SafeArea.timer=setTimeout(()=>{SafeArea.v=null;const q=typeof battleScene!=="undefined"&&battleScene?.quest;if(q&&!q._disposed&&q.mapG?.active&&q.drawMap)q.drawMap()},260);
});
