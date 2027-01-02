/* 紙娃娃：把「某個職業、穿目前的裝備、拿他那把武器」畫到一張畫布上。裝備頁與換職業畫面共用。
   只管畫；要穿什麼看 gear.js 的 wornId，圖怎麼抓看 game-equip.js 的 dollImage。
   zoom＝畫布放大幾倍（站立圖本來就比較大張，放大不會糊）；floor＝要不要畫腳下的光；left、top＝左上角裁掉多少。 */
const dollTurns=new WeakMap(); /* 同一張畫布連續要求兩次，只留最後一次 */
async function paintDoll(cv,{job,gender,weapon=wornId("weapon",job),zoom=1,floor=true,left=0,top=0}){
 if(!cv)return;
 const turn=(dollTurns.get(cv)||0)+1,art=job+"-"+(gender==="男版"?"m":"f"),sheet="hero-"+art,wid=weapon,dye=gearById(wornId("outfit"))?.dye;
 dollTurns.set(cv,turn);
 const hat=HatLayer.worn(),pet=SpiritLayer.worn(),shoe=BootLayer.worn(),[body,arm,cap,spirit,slipper]=await Promise.all([dollImage(HERO_STAND_DIR(sheet)+sheet+"-idle.webp"),dollImage(weaponFile(wid,sheet)),hat&&dollImage(hat.file),pet&&dollImage(pet.file),shoe&&dollImage(shoe.file)]);
 if(turn!==dollTurns.get(cv)||!cv.isConnected||!body)return;
 const ctx=cv.getContext("2d"),k=.86,[fx,fy]=HERO_POSES[art].idle[1],X=152,Y=304,tone=slot=>{const t=gearById(wornId(slot))?.tone;return t===undefined?null:"#"+t.toString(16).padStart(6,"0")};
 const glow=(x,y,rx,ry,color,a)=>{ctx.save();ctx.translate(x,y);ctx.scale(1,ry/rx);ctx.globalCompositeOperation="lighter";const g=ctx.createRadialGradient(0,0,0,0,0,rx);g.addColorStop(0,color);g.addColorStop(1,color+"00");ctx.globalAlpha=a;ctx.fillStyle=g;ctx.fillRect(-rx,-rx,rx*2,rx*2);ctx.restore()};
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.setTransform(zoom,0,0,zoom,-left*zoom,-top*zoom);
 if(floor)glow(X,Y,120,26,"#4a62c8",.5);
 const own=document.createElement("canvas");own.width=body.width;own.height=body.height;
 const o=own.getContext("2d",{willReadFrequently:true});o.drawImage(body,0,0);
 if(dye){const d=o.getImageData(0,0,own.width,own.height);dyePixels(d.data,job,dye);o.putImageData(d,0,0)}
 const [ax,ay,deg]=WEAPON_ANCHORS[art].idle[0],drawArm=()=>{if(!arm)return;
  const t=document.createElement("canvas");t.width=t.height=192;const q=t.getContext("2d");q.drawImage(arm,0,0);if(job==="mechanic")q.clearRect(83,0,26,192);
  const z=k*WEAPON_SCALE*2*(WEAPON_TUNE[wid]?.size||1);ctx.save();ctx.translate(X+(ax-fx)*k,Y+(ay-fy)*k);ctx.rotate(deg*Math.PI/180);ctx.scale(z,z);ctx.drawImage(t,-96,-96);ctx.restore();
  t.width=t.height=0};
 const front=WEAPON_FRONT[art]===true;
 HaloLayer.draw(ctx,art,X,Y,fx,fy,k);
 if(!front)drawArm();
 ctx.drawImage(own,X-fx*k,Y-fy*k,own.width*k,own.height*k);
 own.width=own.height=0;
 BootLayer.draw(ctx,slipper,art,X,Y,fx,fy,k);
 if(cap)HatLayer.draw(ctx,cap,art,X,Y,fx,fy,k);
 if(front)drawArm();
 const charm=tone("charm");if(charm){glow(X-104,Y-232,40,40,charm,spirit?.5:1);glow(X-104,Y-232,13,13,"#ffffff",spirit?.25:.95)}
 if(spirit)ctx.drawImage(spirit,X-128,Y-256,48,48);
 return true;
}
