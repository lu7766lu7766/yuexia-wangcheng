"use strict";
/* QR Model 2，容錯 L，位元組模式。只在本機畫出掃碼網址。裝得下就用版本 8（原本的尺寸），長密語才往上換 10／11／12。 */
const PASS_QR_VERSIONS=[ /* 版本、各區塊資料碼字、每區塊校正碼字、對位圖座標、位元組上限 */
 {v:8,blocks:[97,97],ecc:24,align:[6,24,42],max:192},
 {v:10,blocks:[68,68,69,69],ecc:18,align:[6,28,50],max:271},
 {v:11,blocks:[81,81,81,81],ecc:20,align:[6,30,54],max:321},
 {v:12,blocks:[92,92,93,93],ecc:24,align:[6,32,58],max:367}
];
function passQrMatrix(text){
 const bytes=new TextEncoder().encode(text);
 const spec=PASS_QR_VERSIONS.find(s=>bytes.length<=s.max);
 if(!spec)throw Error("網址太長，請使用上面的文字密語。");
 const size=17+spec.v*4,dataSize=spec.blocks.reduce((a,b)=>a+b,0),eccSize=spec.ecc;
 const data=[];
 let bit=0;
 const push=(value,width)=>{
  for(let i=width-1;i>=0;i--){data[bit>>3]=(data[bit>>3]||0)|((value>>>i&1)<<(7-bit%8));bit++}
 };
 push(4,4);push(bytes.length,spec.v<10?8:16);
 for(const b of bytes)push(b,8);
 push(0,4);
 while(data.length<dataSize)push(data.length%2===bytes.length%2?236:17,8);

 const mul=(a,b)=>{
  let n=0;
  for(let i=7;i>=0;i--){n=(n<<1)^((n>>>7)*0x11d);n^=(b>>>i&1)*a}
  return n
 };
 const poly=Array(eccSize).fill(0);poly[eccSize-1]=1;
 for(let i=0,root=1;i<eccSize;i++,root=mul(root,2))
  for(let j=0;j<eccSize;j++)poly[j]=mul(poly[j],root)^(poly[j+1]||0);
 let from=0;
 const blocks=spec.blocks.map(n=>data.slice(from,from+=n));
 const checks=blocks.map(block=>{
  const rest=Array(eccSize).fill(0);
  for(const n of block){
   const factor=n^rest.shift();rest.push(0);
   for(let j=0;j<eccSize;j++)rest[j]^=mul(poly[j],factor)
  }
  return rest
 });
 const stream=[];
 for(let i=0;i<Math.max(...spec.blocks);i++)for(const block of blocks)if(i<block.length)stream.push(block[i]);
 for(let i=0;i<eccSize;i++)for(const check of checks)stream.push(check[i]);

 const cells=Array.from({length:size},()=>Array(size).fill(null));
 const put=(x,y,v)=>{if(x>=0&&x<size&&y>=0&&y<size)cells[y][x]=!!v};
 const square=(cx,cy,r,draw)=>{
  for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++)put(cx+dx,cy+dy,draw(Math.max(Math.abs(dx),Math.abs(dy))))
 };
 for(let i=0;i<size;i++){put(6,i,i%2===0);put(i,6,i%2===0)}
 for(const [x,y] of [[3,3],[size-4,3],[3,size-4]])square(x,y,4,d=>d!==2&&d!==4);
 const first=spec.align[0],last=spec.align[spec.align.length-1]; /* 三個定位角的位置不放對位圖 */
 for(const x of spec.align)for(const y of spec.align)if(!(x===first&&(y===first||y===last)||x===last&&y===first))square(x,y,2,d=>d!==1);

 const bch=(n,degree,poly)=>{
  let rest=n;
  for(let i=0;i<degree;i++)rest=(rest<<1)^((rest>>>(degree-1))*poly);
  return n<<degree|rest
 };
 const v=bch(spec.v,12,0x1f25);
 for(let i=0;i<18;i++){
  const x=size-11+i%3,y=Math.floor(i/3);
  put(x,y,v>>>i&1);put(y,x,v>>>i&1)
 }
 const mask=0,f=bch(8|mask,10,0x537)^0x5412;
 for(let i=0;i<15;i++){
  const b=f>>>i&1;
  if(i<6)put(8,i,b);
  else if(i<8)put(8,i+1,b);
  else if(i===8)put(7,8,b);
  else put(14-i,8,b);
  if(i<8)put(size-1-i,8,b);else put(8,size-15+i,b)
 }
 put(8,size-8,true);

 bit=0;
 for(let right=size-1;right>=1;right-=2){
  if(right===6)right=5;
  const up=((right+1)&2)===0;
  for(let i=0;i<size;i++){
   const y=up?size-1-i:i;
   for(let x=right;x>=right-1;x--)if(cells[y][x]===null){
    const n=stream[bit>>3]>>>(7-bit%8)&1;bit++;
    put(x,y,n^Number((x+y)%2===0))
   }
  }
 }
 return cells
}
function drawPassQr(canvas,text){
 const cells=passQrMatrix(text),quiet=4,scale=5;
 const n=(cells.length+quiet*2)*scale;canvas.width=canvas.height=n;
 canvas.style.width=cells.length>49?Math.round((cells.length+quiet*2)*3.6)+"px":""; /* 格子多的版本放大顯示，手機才掃得到 */
 const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,n,n);ctx.fillStyle="#000";
 cells.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)ctx.fillRect((quiet+x)*scale,(quiet+y)*scale,scale,scale)}))
}
