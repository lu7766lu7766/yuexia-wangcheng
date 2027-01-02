"use strict";
/* 水池兩端的擋水石牆（使用者 2027-01-02：「蓄水旁邊沒有東西圍著，背離現實物理」）。
   管：石牆跟著水位升降、擋人、讓人跳過或站上去、讓怪跳過來。不管：水位怎麼變（zones-rooms-water.js 的 pool 呼叫這裡）。
   規則：牆頂永遠比水面高 rim；水排乾就沉進地板，只露一道石檻，走得過去。牆只擋走路，不擋揮砍、彈道與月光。 */
const WEIR={key:"z-weir",w:34,half:12,rim:10,sill:3,hop:24};

function zoneWeirs(room,d,full){
  const s=room.s,tall=GROUND_Y-full+WEIR.rim,has=s.textures.exists(WEIR.key);
  const sides=[d.x1-WEIR.half,d.x2+WEIR.half].map(x=>{
    const image=depth=>has?s.add.image(x,0,WEIR.key).setOrigin(.5,0).setDepth(depth):s.add.rectangle(x,0,WEIR.w,tall,0x3b4666).setOrigin(.5,0).setDepth(depth);
    /* 後面那根是閘槽的石柱，水乾了也看得出牆從哪裡升起來 */
    const jamb=image(2.7),face=image(6.7),scale=WEIR.w/jamb.width;
    const lay=(im,top)=>{im.y=top;if(has)im.setScale(scale).setCrop(0,0,im.width,Math.max(1,(GROUND_Y+4-top)/scale));else im.setSize(WEIR.w,GROUND_Y+4-top)};
    lay(jamb,GROUND_Y-tall-8);jamb.setTint?.(0x59607c);
    const ledge={x1:x-WEIR.half-3,x2:x+WEIR.half+3,top:9999,lift:true};
    s.ledges.push(ledge);room.lifts.push({ledge,before:9999,step(){}});
    const side={x,top:GROUND_Y,up:()=>side.top<GROUND_Y-14,ledge,face,lay};
    room.walls.push({x,half:WEIR.half,solid:false,low:true,art:{o:face,top:0,bottom:tall},on:()=>side.up()&&s.hero.body.bottom>side.top+8});
    return side;
  });
  /* 怪走到牆邊就跳過去（牆升起時剛好站在上面的也一樣） */
  const hop=(side,m,now)=>{
    if(!m.body?.enable||m.getData("dead")||m.getData("noclip")||m.getData("fly")||m.more?.perch)return;
    let h=m.getData("weirHop");
    if(h&&h.side===side){
      const k=Math.min(1,(now-h.at)/h.ms);m.x=h.from+(h.to-h.from)*k;m.body.updateFromGameObject();
      if(k>=1)m.setData("weirHop",null);
      return;
    }
    const gap=m.x-side.x,near=WEIR.half+20;
    if(h||!side.up()||Math.abs(gap)>near||m.body.bottom<side.top+4)return;
    const dir=Math.abs(gap)<WEIR.half?Math.sign(gap)||1:Math.sign(m.body.velocity.x)||-Math.sign(gap);
    if(dir===Math.sign(gap)&&Math.abs(gap)>=WEIR.half)return; /* 正要走開 */
    const g=s.physics.world.gravity.y+m.body.gravity.y,ms=Math.sqrt(8*(GROUND_Y-side.top+WEIR.hop)/g)*1000;
    m.setVelocityY(-g*ms/2000);m.setData("weirHop",{side,at:now,ms,from:m.x,to:side.x+dir*(near+6)});
  };
  return (level,now)=>{
    for(const side of sides){
      side.top=Math.min(GROUND_Y-WEIR.sill,level-WEIR.rim);
      side.ledge.top=side.top<GROUND_Y-WEIR.sill?side.top:9999; /* 一離開地板就托得住人，站在牆位上的會被抬上去 */
      side.lay(side.face,side.top);
      if(now!==undefined)for(const m of s.mobs.getChildren())hop(side,m,now);
    }
  };
}
