/* 地圖編輯器新增的鐵柵、拉桿、壓板在遊戲裡的樣子與效果。鐵柵從地面擋到房頂；拉桿敲了或按上、壓板踩一次，就打開指定的那一扇。
   開了沒只記在這一次進房：離開再回來又關著。不寫存檔、不碰旗標，也不管任何既有的謎題和主線的門。
   壓板踩一次就開而不是「踩著才開」：這些房間沒有可以壓著板子的東西，人一走開就關會永遠過不去。 */
"use strict";

const EDIT_GATE={half:26,w:52,plate:36};

/* {type:"edit-gate",id,x} */
function editGatePart(room,d){
  const s=room.s,G=GROUND_Y,top=0-(room.data?.rise||0),h=G+4-top;
  const art=Barrier.build(s,d.x,G+4,h,{w:EDIT_GATE.w,depth:6.5,tint:/^ch1/.test(room.zoneId)?BARRIER.crypt:undefined});
  let open=false,moving=false;
  room.walls.push({x:d.x,half:EDIT_GATE.half,solid:true,art,on:()=>!open,
    msg:()=>"鐵柵關著。找找附近的拉桿或壓板。",shake:()=>Barrier.shake(s,art)});
  const done=()=>{open=true;art.setVisible(false)};
  return {
    get opened(){return open||moving},
    lift(){
      if(open||moving)return;
      moving=true;playCue("gate-open");s.fxDust(d.x,G-2,1,.7);
      if(s.fxReduced){done();return}
      s.tweens.killTweensOf(art);art.x=d.x;
      s.tweens.add({targets:art,y:G+4-h*.85,duration:BARRIER.rise,ease:"Quad.InOut",onComplete:done});
      s.tweens.add({targets:art,alpha:0,delay:BARRIER.rise-110,duration:110});
    }
  };
}

/* {type:"edit-lever",id,x,base,gate} 扳下去就停在那裡 */
function editLeverPart(room,d){
  const s=room.s,B=d.base??GROUND_Y;
  softShadow(s,d.x,B+3,100,16,.7);zonePlinth(s,d.x,B+2,72,32,5.9);
  const im=zoneImg(s,"z-lever-off",d.x,B-22,88,6.3);
  let pulled=false;
  const t={r:56,remote:true,box:{left:d.x-30,right:d.x+30,top:B-112,bottom:B-4},y:B-64,glowAt:[d.x,B-66],
    get pulled(){return pulled},
    mark:()=>pulled?"seen":"new",
    use:()=>{if(pulled){room.say0("拉桿已經扳下去了。");return}room.trigger(t)},
    act:()=>{
      const gate=room.thing(d.gate);if(pulled||!gate?.lift)return;
      pulled=true;playCue("gear-equip",.7);s.fxSpark(d.x,B-84,1.3,0xffe27a);
      if(s.textures.exists("z-lever-on"))im.setTexture("z-lever-on").setScale(88/im.height);
      gate.lift();
    }};
  return t;
}

/* {type:"edit-plate",id,x,base,gate} 地上的踏板：人站上去就壓下，之後一直是壓著的 */
function editPlatePart(room,d){
  const s=room.s,B=d.base??GROUND_Y,has=s.textures.exists("z-plate-off");
  const im=s.add.image(d.x,B+3,has?"z-plate-off":zoneStandIn(s,90,30)).setOrigin(.5,1).setDepth(6.2);
  const fit=(key,h)=>{if(s.textures.exists(key))im.setTexture(key);im.setDisplaySize(90,h)};
  fit("z-plate-off",32);
  let down=false;
  return {
    get pulled(){return down},
    update(){
      const b=s.hero.body;
      if(down||s.dead||QuestUi.open||b.right<=d.x-EDIT_GATE.plate||b.left>=d.x+EDIT_GATE.plate||Math.abs(b.bottom-B)>6)return;
      const gate=room.thing(d.gate);if(!gate?.lift)return;
      down=true;fit("z-plate-on",22);playCue("gear-equip",.7);s.fxRing(d.x,B-14,0x9fe8ff,1.2);
      gate.lift();
    }
  };
}

if(typeof Castle!=="undefined"){
  Castle.registerPart("edit-gate",editGatePart);
  Castle.registerPart("edit-lever",editLeverPart);
  Castle.registerPart("edit-plate",editPlatePart);
  RUN_FILES["edit-gate"]=[[BARRIER.key,BARRIER.path]];
  RUN_FILES["edit-lever"]=["off","on"].map(n=>["z-lever-"+n,"assets/hd82/lever-"+n+".webp"]);
  RUN_FILES["edit-plate"]=["off","on"].map(n=>["z-plate-"+n,"assets/hd82/plate-"+n+".webp"]);
}
