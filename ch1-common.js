"use strict";
/* 第 1 章「石骨迴廊」三關共用的收尾：守衛獎勵、章末收尾、遺物「刻名骨牌」、課堂筆記。
   要掛在 zone-ch1.js 之後、castle-map.js 之前。各關與 Boss 房怎麼呼叫，見 docs/契約_大地圖資料.md。 */
const Chapter1=(()=>{
  const ZONE="ch1",ROOM="ch1-boss";
  const WIN="nameless"; /* 打贏無名骸骨記在石骨迴廊的 solved（跟 Boss 包的預設旗標同名） */
  const LETTER=STORY.letter[1],CLUE="信紙・"+LETTER;
  /* 順序固定。flag＝守衛打贏的旗標；rares＝首次打贏固定送的兩件（守衛專屬傳說是重打時掉，寫在 gear.js 的 drop） */
  const STAGES={
    "ch1-stack":{flag:"stack-guard",rares:["o13","b-cobble"]},
    "ch1-frames":{flag:"frames-guard",rares:["o14","a-gild"]},
    "ch1-giant":{flag:"giant-guard",rares:["b-colossus","c-core"]}
  };
  /* 只讀 S.castle，不呼叫 Castle.world()：課堂筆記在開新局的當下就會重畫，那時建出大地圖進度會把起點定死在雲渡口 */
  const solvedIn=id=>(typeof S!=="undefined"&&S.castle?.zones?.[id]?.solved)||[];
  const cleared=id=>!!STAGES[id]&&solvedIn(id).includes(STAGES[id].flag);
  const beaten=()=>solvedIn(ZONE).includes(WIN);
  const gotText=got=>got.scraps?got.g.name+"（重複，鍛造碎片 +"+got.scraps+"）":GEAR_RARE[got.g.rare].name+"裝備「"+got.g.name+"」";
  /* 三關守衛打贏時呼叫一次。first＝第一次打贏：固定送兩件稀有；重打：跟序章守衛一樣必掉一件。
     回傳 list＝結算要列的字；drop＝重打掉的那一件（交給 scene.spawnDrop 做地上的光） */
  function guardReward(id,first){
    const list=[];let drop=null;
    if(!STAGES[id])return {list,drop};
    if(first)for(const gid of STAGES[id].rares)list.push(gotText(gainLoot(S.loot,gearById(gid))));
    else{
      const g=rollLoot(S.loot,{kind:id,job:S.job});
      if(g){drop=gainLoot(S.loot,g);list.push(gotText(drop))}
    }
    save(true);
    return {list,drop};
  }

  /* 章末 Boss 倒下時呼叫（重複呼叫沒關係）：記下打贏、信紙多一行、拿到刻名骨牌 */
  function bossFinish(){
    const w=zoneWorld(ZONE),first=!S.clues.includes(CLUE); /* Boss 房呼叫時旗標已經記了，看信紙有沒有這一行 */
    if(!w.solved.includes(WIN))w.solved.push(WIN);
    if(!S.clues.includes(CLUE))S.clues.push(CLUE);
    save(true);renderClues();
    const lines=["信紙多了一行：「"+LETTER+"」","拿到遺物「刻名骨牌」！打開地圖，就能傳回啟用過的回音門。"];
    setMsg(lines[1]);
    return {first,letter:LETTER,lines};
  }

  /* ---------- 刻名骨牌 ---------- */
  /* 現在能不能用：回傳空字串＝可以；否則是白話的原因 */
  function warpBlock(){
    const s=typeof battleScene!=="undefined"?battleScene:null,room=s?.quest;
    if(!beaten())return "還沒有刻名骨牌。";
    if(!s||s.mode!=="quest"||!room||!s.hero?.active||s.dead)return "回到城堡房間裡才能用。";
    if(room.busy)return "先把眼前的事做完。";
    if(room.id!=="rest"){
      const key=room.key,data=key&&ZONES.rooms[key];
      if(!data||data.arena)return "守衛房裡不能用。";
      if(room.ambushOn)return "先打退怪物。";
      const open=room.phase==="puzzle"; /* 解謎房盤面開著時是 puzzle，不是過場 */
      if(!open&&room.phase!=="explore")return "先把眼前的事做完。";
      const flag=data.solve||data.puzzleFlag||(data.carry?key:"");
      if(open||flag&&!solvedIn(Castle.zoneOf(key)).includes(flag))return "這一間的機關還沒解開。";
    }
    if(s.mobs?.getChildren().some(m=>!m.getData("dead")&&m.body?.enable&&Math.abs(m.x-s.hero.x)<480))return "身邊還有怪物，先甩開牠們。";
    return "";
  }

  /* ---------- 課堂筆記：打贏哪一關才列哪一關 ----------
     各關的對照表就放在守衛房的題目資料（ZONES.rooms[…].questData().result），之後補上的關卡自動出現 */
  function stageResult(id){
    const zone=typeof Castle!=="undefined"&&Castle.zone(id);if(!zone)return null;
    for(const key of Object.keys(zone.rooms)){
      const res=ZONES.rooms[key]?.questData?.().result;
      /* 守衛資料沒給自己的結算時會沿用序章那一份，不要當成這一關的 */
      if(res&&!ROOMS.some(r=>QUEST_ROOMS[r.id]?.result===res))return {name:zone.name,res};
    }
    return null;
  }
  const notes=()=>Object.keys(STAGES).filter(cleared).map(stageResult).filter(Boolean);
  /* v94 課堂筆記收錄第 1 章已解開的網頁石板（不改存檔格式） */
  const BOARD_ROOMS={
    stack:["2","3","4","5","7","8"],
    frames:["2","3","4","5","7","8"],
    giant:["2","3","4","5","7","8"]
  };
  const BOARD_TITLES={
    "stack-2":"宵禁公告","stack-3":"失物招領","stack-4":"石匠煮湯","stack-5":"值夜表","stack-7":"大掃除","stack-8":"石骨城導覽",
    "frames-2":"傳送目錄","frames-3":"斷崖圖鑑","frames-4":"換乘表","frames-5":"語音圖鑑","frames-7":"雙層密室","frames-8":"畫廊手冊",
    "giant-2":"公所首頁","giant-3":"訪客登記","giant-4":"公所地標","giant-5":"夜間通行證","giant-7":"閘門／升空","giant-8":"巨人啟用單"
  };
  function solvedBoards(){
    const out=[];
    for(const [z,rooms] of Object.entries(BOARD_ROOMS)){
      const s=solvedIn("ch1-"+z);
      for(const r of rooms){const key=z+"-"+r;if(s.includes(key))out.push({zone:z,roomId:r,key,title:BOARD_TITLES[key]||key})}
    }
    return out;
  }

  return {ZONE,ROOM,WIN,LETTER,CLUE,STAGES,cleared,beaten,guardReward,bossFinish,warpBlock,notes,solvedBoards};
})();

/* Boss 房（zone-ch1.js 的 onWin）呼叫：發章末獎勵，要列在結算卡的字交給 Boss 房 */
function ch1NamelessWon({room}){room.rewardLines=Chapter1.bossFinish().lines}

/* ---------- v92 三區的能力障礙（docs/共識_v92_能力道具.md 第 2 節）----------
   石座與通行判定在 zones.js；這裡只放三區共用的「從後面回來免能力」、蝠崖／霧牆／狼樑的畫面與煞車。 */
const Ch1Route={
  /* 落點已經在障礙另一邊＝是從後面回來的：只擋前進，回程和原路折返都不必再做一次 */
  behind(room){
    const d=room.route?.def;if(!d||!room.entry)return false;
    const [x,y]=room.entry;
    return d.kind==="fly"?x>=d.fromX&&y<=d.top+8:x>=d.toX;
  },
  passed(room){return !!room.route&&(room.route.done||this.behind(room))},
  /* 煞車台：一鍵狼衝鑽出石樑就停住，不會一路衝進後面的密室（手動狼自己走，不管） */
  brake(room){
    const s=room.s;if(s.autoForm?.form!=="狼")return;
    s.revertForm("auto");s.hero.setVelocityX(0);
    playSfx("hit",{light:true});s.fxDust(s.hero.x+26,GROUND_Y+2,1.6,.8);s.fxShake(160,.004);
  }
};

/* 一面石牆：跟高廊石崖同一套地磚石紋，兩側收暗、左緣一道受光邊 */
function c1Stone(s,x,y,w,h,tint,depth){
  const wall=s.add.tileSprite(x,y,w,h,"raw-floor").setOrigin(0,0).setTileScale(.42,.42).setTint(tint).setDepth(depth);
  const edge=s.add.graphics().setDepth(depth+.004);
  edge.fillStyle(0x9aa6d8,.55).fillRect(x,y,3,h);edge.fillStyle(0x05040c,.55).fillRect(x+w-7,y,7,h);
  edge.fillStyle(0x05040c,.4).fillRect(x+3,y,10,h);edge.lineStyle(2,0x05040c,.85).strokeRect(x,y,w,h);
  return [wall,edge];
}

if(typeof ZONE_PARTS!=="undefined")ZONE_PARTS["c1-barrier"]=(room,d)=>{
  const s=room.s,B=GROUND_Y;
  /* 共用零件的圖照整面牆的高度放大，這三處要配自己的開口大小 */
  const routeImage=name=>{
    const key="ab92-"+name,body=room.routeArt?.body;
    return body?.texture?.key===key?body:room._artSwaps?.find(([,to])=>to.texture?.key===key)?.[1];
  };
  const fit=(name,x,y,w,h)=>{const im=routeImage(name);if(im&&!im.getData("c1fit"))im.setData("c1fit",1).setPosition(x,y).setDisplaySize(w,h)};
  /* 怪物不會自己鑽牆：留在玩家打得到的這一側 */
  const keepMobs=limit=>{for(const m of s.mobs.getChildren())if(m.body?.enable&&m.x>limit){
    m.x=limit;m.body.updateFromGameObject();if(m.body.velocity.x>0)m.setVelocityX(-m.body.velocity.x);m.setData("dir",-1)}};

  if(d.style==="cliff"){ /* 右緣高崖：人被崖壁擋住，蝠飛過崖頂才上得去 */
    const x=d.x,top=d.top,w=(room.data.width||1170)+s.padR-x+20,h=B-top+80;
    const face=c1Stone(s,x,top+18,w,h-18,0x9298bc,2.7);
    const rock=s.add.graphics().setDepth(2.71); /* 崖面的橫向岩層和裂縫 */
    for(const [y,a,len] of [[top+74,14,70],[top+138,40,62],[top+196,8,96]]){
      rock.lineStyle(4,0x05040c,.6).lineBetween(x+a,y,x+a+len,y+7);rock.lineStyle(2,0xaab4e6,.28).lineBetween(x+a,y+5,x+a+len,y+12);
    }
    rock.lineStyle(3,0x05040c,.7).lineBetween(x+58,top+30,x+46,top+70).lineBetween(x+46,top+70,x+62,top+112);
    room.walls.push({x:x+4,half:4,solid:true,art:face,msg:()=>room.routeReason(d.route)||"崖太高了，要從空中飛上去。",
      on:()=>s.hero.body.bottom>top+4});
    return {};
  }
  if(d.style==="frame"){ /* 畫廊的牆：打完怪，封住缺口的石板碎開，露出偏高的破框缺口 */
    const def=room.data.abilityRoute,cx=(def.fromX+def.toX)/2,lo=def.fromX,w=def.toX-def.fromX;
    c1Stone(s,lo,-10,w,214,0x6d7194,6.5);c1Stone(s,lo,def.top,w,B-def.top+6,0x8a8fb2,6.5);
    const slab=c1Stone(s,lo,204,w,def.top-204,0x9a9fc0,6.76),crack=s.add.graphics().setDepth(6.77);
    crack.lineStyle(3,0x05040c,.9).lineBetween(cx-14,240,cx+6,288).lineBetween(cx+6,288,cx-8,330).lineBetween(cx-8,330,cx+12,384);
    const sealed=[...slab,crack]; /* 打怪以前封住缺口的石板 */
    const open=()=>room.done(d.flag);
    let shown=null;
    const show=(on,live)=>{
      shown=on;room.routeArt?.body.setAlpha(on?1:0);
      if(!on)return;
      const hide=()=>{for(const o of sealed)o.setVisible(false)};
      if(!live){hide();return}
      playCue("door");s.fxShake(360,.006);
      for(const y of [240,300,360])s.fxBurst(cx,y,{n:10,speed:[40,170],grav:700,colors:[0x6c7398,0x3b4060,0x8a93b8],blend:"NORMAL",ttl:[380,760],scale:1.4});
      s.tweens.add({targets:sealed,alpha:0,duration:420,onComplete:hide});
      if(s.hero.x>def.fromX-40)room.place(def.safeBefore); /* 打怪時站在牆的位置：牆露出來時退回這一側 */
    };
    return {
      arrive:()=>{
        const barrier=room.routeBarrier.bind(room); /* 缺口還沒露出來以前，什麼型態都過不去 */
        room.routeBarrier=()=>open()?barrier():{x:def.fromX,dir:1};
        show(open(),false);
      },
      update:()=>{
        if(shown!==open())show(open(),true);
        keepMobs(def.fromX-30);
        fit("frame-crack",cx,461,181,271);
      }
    };
  }
  /* beam：樓梯前塌下來的低石樑，只有狼鑽得過；出口是煞車台 */
  const def=room.data.abilityRoute,cx=(def.fromX+def.toX)/2,lo=def.fromX,w=def.toX-def.fromX;
  /* 石樑上面塌下來的石牆一路堆到頂：飛起來也過不去 */
  c1Stone(s,lo+12,-10,w-24,330,0x6d7194,6.52);
  /* 煞車台：鑽出石樑就踩到的厚石板，冷灰石面、暗金壓邊 */
  const pad=s.add.graphics().setDepth(6.65),px=def.toX+2,pw=86; /* 蓋在石樑柱腳前面、主角後面 */
  pad.fillStyle(0x05040c,.55).fillRect(px-3,B-13,pw+6,20);
  pad.fillGradientStyle(0x737a99,0x737a99,0x464c68,0x464c68,1).fillRect(px,B-10,pw,16);
  pad.fillStyle(0xa9b0cc,.9).fillRect(px,B-10,pw,2);
  pad.lineStyle(2,0x8a7440,.9).strokeRect(px+5,B-5,pw-10,8);
  pad.lineStyle(1,0x2a2f48,.9);for(let i=1;i<3;i++)pad.lineBetween(px+i*pw/3,B-10,px+i*pw/3,B+6);
  return {update:()=>{keepMobs(def.fromX-30);fit("low-beam",cx,B+4,w+80,170)}};
};
