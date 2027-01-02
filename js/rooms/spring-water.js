/* 月光泉的水：泉水本身（新月出水口、石槽）已經砌在歇腳間的背景圖裡，這裡只畫會動的部分——
   沿水柱往下跑的亮光、石槽水面的漣漪、牆上晃動的水光。新舊兩種歇腳間（rooms/spring.js、core/world.js）共用。
   要排在 spring.js 前面：房間資料要用 pin。位置是在 1290 寬的圖上、相對於水柱與地面量出來的；換背景圖要重量一次。 */
"use strict";
const SPRING_WATER={pin:{at:869/1720,x:585}, /* 水柱在圖上的橫向位置，釘在房間 x 585 */
  spout:-222,rim:-97,half:104,nameY:-312}; /* 出水口、水面離地多高；石槽半寬；「月光泉」三個字的高度 */
/* 畫面比較寬時背景會放大一點，水要跟著放大才對得上 */
const springScale=bg=>bg?.width?bg.scaleX*bg.width/1290:1;
function springWater(s,x,B,bg){
  const add=Phaser.BlendModes.ADD,W=SPRING_WATER,k=springScale(bg),top=B+W.spout*k,rim=B+W.rim*k,half=W.half*k,g=s.add.graphics().setBlendMode(add).setDepth(1.4);
  const light=s.add.image(x,rim-18,"dress-glow").setBlendMode(add).setTint(0x5aa4ff).setDepth(1.35).setDisplaySize(250*k,120*k);
  return {
    /* pour：0 平常、1 正在喝（水變亮、變寬） */
    draw(time,pour=0){
      const t=s.fxReduced?0:time/1000,len=rim-top;g.clear();
      light.setAlpha(.14+.05*Math.sin(t*1.7)+.3*pour);
      g.fillStyle(0xbfe3ff,.12+.3*pour).fillRect(x-1.2-2*pour,top,2.4+4*pour,len);
      /* 一段段往下跑的亮光，中間亮、兩頭淡，才像水不像虛線 */
      for(let i=0;i<4;i++){const p=(t*.7+i/4)%1,y=top+len*p*p,h=20+26*p;
        for(let j=0;j<6;j++){const a=y+h*j/6,b=Math.min(rim,a+h/6);if(b>a)g.fillStyle(0xe6f5ff,(.3+.3*pour)*Math.sin(Math.PI*(j+.5)/6)).fillRect(x-.9,a,1.8,b-a)}}
      for(let i=0;i<3;i++){const p=(t*.36+i/3)%1,r=half*p,a=(1-p)*(.3+.4*pour);
        g.lineStyle(1.4,0xcfeaff,a).lineBetween(x-r,rim+1,x-r*.5,rim).lineBetween(x+r*.5,rim,x+r,rim+1)}
    }};
}
