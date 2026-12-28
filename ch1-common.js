"use strict";
/* 第 1 章「石骨迴廊」三關共用的收尾：守衛獎勵、章末收尾、遺物「刻名骨牌」、課堂筆記。
   要掛在 zone-ch1.js 之後、castle-map.js 之前。各關與 Boss 房怎麼呼叫，見 docs/契約_大地圖資料.md。 */
const Chapter1=(()=>{
  const ZONE="ch1",ROOM="ch1-boss";
  const WIN="nameless"; /* 打贏無名骸骨記在石骨迴廊的 solved（跟 Boss 包的預設旗標同名） */
  const LETTER="我不知道該從哪裡寫起，",CLUE="信紙・"+LETTER;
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

  return {ZONE,ROOM,WIN,LETTER,CLUE,STAGES,cleared,beaten,guardReward,bossFinish,warpBlock,notes};
})();

/* Boss 房（zone-ch1.js 的 onWin）呼叫：發章末獎勵，要列在結算卡的字交給 Boss 房 */
function ch1NamelessWon({room}){room.rewardLines=Chapter1.bossFinish().lines}
