"use strict";
/* v94 危險預告的畫法（守衛、菁英、小怪共用一套）。
   範圍和以前的紅色長方形一模一樣，只改長相：紅光從地面往上淡、地上冒出荊棘、箭頭順著攻擊方向流動。
   k＝0～1，越接近出手越亮。全部只用畫線與填色，不需要新圖檔。 */
/* 使用者 2026-12-31：平常關卡不要紅色警告，菁英以上才有。一般小怪靠蓄力姿勢與聲音看出來要出手。 */
const foeWarns=m=>!!m?.elite;
const DANGER={deep:0x8e0f28,red:0xff2d45,rim:0xff9a86,hot:0xffe0cc,thorn:0x3a0713,thornLit:0xd2334a};
/* 上下漸層；沒有 WebGL 的瀏覽器改畫幾條由淡到濃的色帶 */
function dangerFade(g,x,y,w,h,top,bottom,aTop,aBottom){
  if(w<=0||h<=0)return;
  if(g.scene.sys.game.renderer?.gl){g.fillGradientStyle(top,top,bottom,bottom,aTop,aTop,aBottom,aBottom);g.fillRect(x,y,w,h);return}
  for(let i=0;i<6;i++)g.fillStyle(i<3?top:bottom,aTop+(aBottom-aTop)*(i+.5)/6).fillRect(x,y+h*i/6,w,h/6+.5);
}
const dangerClock=g=>g.scene.fxReduced?0:g.scene.time.now;
/* 地上的一整條：上緣細光＝要跳過的高度 */
function dangerBand(g,x,y,w,h,k){
  if(w<=0)return;
  k=Math.min(1,k);const floor=y+h;
  dangerFade(g,x,y,w,h,DANGER.red,DANGER.red,.05+.1*k,.3+.42*k);
  if(h>18){dangerFade(g,x,y-5,w,5,DANGER.rim,DANGER.rim,0,.16+.3*k);g.fillStyle(DANGER.rim,.3+.55*k).fillRect(x,y,w,2)}
  dangerThorns(g,x,floor,w,Math.min(46,h*.72),k);
}
/* 地上冒出來的荊棘：高矮不一，越接近出手越高 */
function dangerThorns(g,x,floor,w,high,k){
  const t=dangerClock(g),tall=high*(.3+.7*k),n=Math.max(2,Math.round(w/19)),step=w/n;
  for(let i=0;i<n;i++){
    const seed=(i*37+Math.round(x))%11/11,cx=x+step*(i+.5),up=tall*(.4+.6*seed)+(t?Math.sin(t/110+i*1.7)*2*k:0),lean=(seed-.5)*16;
    g.fillStyle(DANGER.thorn,.6+.4*k).fillTriangle(cx-step*.34,floor,cx+step*.34,floor,cx+lean,floor-up);
    g.fillStyle(DANGER.thornLit,.25+.65*k).fillTriangle(cx-step*.05,floor,cx+step*.24,floor,cx+lean,floor-up);
  }
  g.fillStyle(DANGER.hot,.3+.55*k).fillRect(x,floor-2,w,2);
}
/* 整片都危險、跳起來也躲不掉：不畫高度線，免得以為跳得過 */
function dangerField(g,x,y,w,h,k){
  dangerFade(g,x,y,w,h*.45,DANGER.red,DANGER.red,0,.16+.22*k);
  dangerFade(g,x,y+h*.45,w,h*.55,DANGER.red,DANGER.red,.16+.22*k,.32+.34*k);
  dangerThorns(g,x,y+h,w,54,k);
}
/* 從天而降的一整柱：地面最亮，往上散掉 */
function dangerColumn(g,x,y,w,h,k){
  k=Math.min(1,k);
  dangerFade(g,x,y,w,h,DANGER.red,DANGER.red,0,.2+.36*k);
  dangerFade(g,x+w*.3,y,w*.4,h,DANGER.rim,DANGER.rim,0,.08+.2*k);
  for(const sx of [x,x+w-2])dangerFade(g,sx,y+h*.35,2,h*.65,DANGER.rim,DANGER.rim,0,.3+.55*k);
}
/* 半空中的一條（丟過來的東西會走的路） */
function dangerBeam(g,x,y,w,h,k){
  k=Math.min(1,k);const m=y+h/2;
  dangerFade(g,x,y,w,h/2,DANGER.red,DANGER.red,.04,.24+.4*k);dangerFade(g,x,m,w,h/2,DANGER.red,DANGER.red,.24+.4*k,.04);
  g.fillStyle(DANGER.hot,.3+.5*k).fillRect(x,m-1,w,2);
}
/* 落點：外圈往內收，收到底就是出手的一刻；刻度會慢慢轉 */
function dangerSpot(g,x,y,rx,ry,p,lock=p>.75){
  const t=dangerClock(g),wide=1.5-.5*p;
  g.fillStyle(DANGER.deep,.3+.35*p).fillEllipse(x,y,rx*2,ry);
  g.fillStyle(DANGER.red,.2+.4*p).fillEllipse(x,y,rx*1.5,ry*.72);
  g.fillStyle(DANGER.hot,.08+.34*p).fillEllipse(x,y,rx*.8,ry*.36);
  g.lineStyle(2,DANGER.rim,.45+.45*p).strokeEllipse(x,y,rx*2,ry);
  for(let i=0;i<10;i++){const a=i/10*Math.PI*2+t/900,c=Math.cos(a),s=Math.sin(a);g.lineBetween(x+c*rx*.8,y+s*ry*.4,x+c*rx,y+s*ry*.5)}
  g.lineStyle(lock?4:2.5,lock?0xffffff:0xffb0ba,.55+.45*p).strokeEllipse(x,y,rx*2*wide,ry*wide);
}
/* 攻擊方向：一排尖角，亮光順著方向跑過去 */
function dangerArrows(g,from,to,dir,y,{gap=84,size=13,k=1}={}){
  const t=dangerClock(g);let i=0;
  for(let x=from;(to-x)*dir>0;x+=dir*gap,i++){
    const run=t?.35+.65*Math.max(0,Math.sin(t/120-i*.9)):.85;
    for(const [o,a] of [[0,1],[-11,.5]]){const cx=x+dir*o;
      g.lineStyle(4,DANGER.hot,run*a*k).beginPath();g.moveTo(cx-dir*size*.6,y-size);g.lineTo(cx+dir*size*.6,y);g.lineTo(cx-dir*size*.6,y+size);g.strokePath()}
  }
}
/* 安全的地方：一道月金色的光從上面灑下來，地上有金圈 */
function safeLight(g,x,y,half,h,k=1){
  const t=dangerClock(g),beat=t?.5+.5*Math.sin(t/150):.7,floor=y+h;
  dangerFade(g,x-half,y,half*2,h,0x7ff0c4,0xfff0b0,0,(.34+.12*beat)*k);
  for(const sx of [x-half-1.5,x+half-1.5])dangerFade(g,sx,y,3,h,0xfff2a6,0xfff2a6,0,.95*k);
  g.fillStyle(0xfff2a6,(.2+.16*beat)*k).fillEllipse(x,floor-1,half*2,24);
  g.lineStyle(3,0xfff2a6,.95*k).strokeEllipse(x,floor-1,half*2,24);
  g.lineStyle(2,0xa8ffdc,(.4+.4*beat)*k).strokeEllipse(x,floor-1,half*1.5,17);
  if(t)for(let i=0;i<9;i++){const q=(t/1500+i*.37)%1,mx=x+Math.sin(i*12.9)*half*.8;g.fillStyle(0xfff6d0,(1-q)*.8*k).fillCircle(mx,floor-10-q*h*.7,1.6+i%3*.6)}
}
