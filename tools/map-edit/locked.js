/* 地圖編輯器搬不動的東西：每一種零件附一句「為什麼」，滑鼠移上去就會看到；也管哪些地形、哪幾隻怪動不得。
   搬得動的寫在 js/fields/edit-movable.js，兩張表加起來要涵蓋全城每一種零件（tests/map-editor-move-all.cjs 會掃）。 */
"use strict";
window.MapLocked=(()=>{
  const EXIT="這是出口的一部分，方向要跟大地圖一致，不能搬。";
  const DOOR="這道門擋住出口，跟機關是一組，不能搬。";
  const BOARD="這是謎題的答案，位置是題目的一部分，不能搬。";
  const TIMING="距離和時間是算好的，搬開就來不及，不能搬。";
  const MAIN="主線道具，取得順序固定，不能搬。";
  const ROUTE="要用獸印才過得去的路，位置和牆是一組，不能搬。";
  const WHOLE="整間房的背景或氣氛，沒有單一位置，不能搬。";
  const SCENE="看不見的觸發點，怪可以搬，它不用搬。";
  const LIST=[
    [EXIT,"door zonedoor gate hatch cut sign rest-mark sort-vent run-wall map-bridge-teaser c1rift hall-shelf hall-crack fr-crack reply-crack giant-crack grate"],
    [DOOR,"stone hall-door sort-door map-door reply-door fr-guard-door giant-gate bird-gate field-bone-wall c1-blank-door"],
    [MAIN,"key pedestal c1-blank-key c1-blank-back c1-blank-chest"],
    [ROUTE,"niche hall-mist c1-barrier giant-cliff trial"],
    ["光線的路徑是照這個位置算的，搬了就照不到，不能搬。","light mirror lightstone spot window boards far"],
    ["水管和浮箱的位置是對好的，搬了就接不上，不能搬。","pipe valve pool crate plate sluice chain claws gears"],
    [TIMING,"bell lift span hall-lift bird-post bird-mail bird-bell mail-tower mail-chute c1-stomp"],
    [BOARD,"puzzle ctl map-lever map-ferry sort-fit sort-parts fr-board c1board c1control c1slot c1stone c1pile giant-core giant-spot giant-lever giant-call giant-bell giant-ledge giant-gap giant-emblem c1-title c1-title-block c1-blank c1-mirror"],
    ["橋和缺口是一組，位置要對齊，不能搬。","bridge"],
    ["這一組石台、帶子和落石要互相接得上，不能單獨搬。","field-belt field-chute field-prop field-slab field-ladder star-ring star-chart star-vault field-front field-shade field-frame"],
    [SCENE,"map-ambush reply-ambush c1ambush run-course"],
    [WHOLE,"litdeco map-mine-decor reply-decor fr-dim b-mood c1-mood c1-collapse c1-gallery c1-ribs c1-works run-veil run-abyss run-webs run-stars grate-tip"]
  ];
  const WHY=Object.fromEntries(LIST.flatMap(([why,types])=>types.split(" ").map(type=>[type,why])));
  /* 名字比「機關」清楚一點的 */
  const NAME={hatch:"鐵柵的拉桿",cut:"地板口",sign:"出口的牌子","rest-mark":"歇腳口",gate:"城門",stone:"石門",grate:"鐵柵",ctl:"把手",pedestal:"石座",bell:"鐘",pool:"水池",crate:"浮箱",niche:"壁龕",
    "c1-barrier":"石樑","hall-shelf":"信櫃","map-ferry":"渡台","run-wall":"裂牆","bird-post":"鳥架","bird-mail":"收信機關","bird-bell":"喚鳥鈴","field-belt":"輸送帶","field-chute":"包裹口","field-slab":"骨板","field-prop":"撐柱",
    "field-ladder":"書梯","field-shade":"暗道","sort-vent":"通風口",claws:"吊爪","star-ring":"星圖環",span:"吊橋",window:"高窗","map-lever":"把手",c1slot:"石槽",c1stone:"刻字石","giant-spot":"石槽"};
  /* 擋路的牆與斷橋：怪和過關要用的東西不可以搬到另一邊 */
  const BARRIER=/^(stone|grate|(hall|sort|map|reply)-door|giant-(gate|cliff)|bird-gate|c1-barrier|field-bone-wall|hall-mist|bridge|trial)$/;
  /* 地面本身就是題目的房間：平台和缺口由謎題程式決定（之後加的石階 steps 不算） */
  const BOARDS=/^(puzzle|fr-board|c1board|giant-core)$/;
  const isBoard=room=>(room.things||[]).some(t=>BOARDS.test(t.type));
  const ARENA="守衛和魔王的房間由關卡決定，不能改。";

  /* 這個東西為什麼不能搬；"" ＝可以搬 */
  function thing(t,room){
    if(room.arena)return ARENA;
    if(t.needRoute&&/chest$/.test(t.type))return "要用獸印才拿得到的箱子，跟旁邊的壁龕是一組，不能搬。";
    if(!t.id)return WHOLE;
    if(MapEdits.spec(t.type))return "";
    return WHY[t.type]||"跟關卡流程連動，不能搬。";
  }
  function terrain(raw,kind,room){
    if(room.arena)return ARENA;
    if(raw.when!==undefined)return "機關解開才會出現的石台，位置跟著機關，不能搬。";
    if(isBoard(room)&&(kind==="gap"||(room.platforms||[]).includes(raw)))return "這塊地面是謎題的一部分，搬了就解不開，不能搬。";
    const r=room.abilityRoute;
    if(kind==="step"&&r&&Number.isFinite(r.top)&&Math.abs(raw.top-r.top)<4&&raw.x1<Math.max(r.fromX,r.toX)&&raw.x2>Math.min(r.fromX,r.toX))return ROUTE;
    return "";
  }
  /* 進房就在的怪：沒有跟進度、解謎後的怪連著編號，才能加減、換種類 */
  const crewFree=room=>!room.arena&&!!room.mobs?.length&&!room.mobWhen;
  const crewOpen=room=>crewFree(room)&&!room.afterMobs;
  /* 這間能不能新增這一種；"" ＝可以 */
  function adding(room,kind,type){
    if(room.arena)return ARENA;
    if(kind==="wall"||kind==="step"||kind==="thing"&&MapEdits.DRESS.includes(type))return "";
    if(kind==="gap")return isBoard(room)?"這間的地面是謎題的一部分，不能再挖缺口。":"";
    if((room.things||[]).some(t=>t.type==="run-course"))return "";
    if(kind==="mob")return crewOpen(room)?"":room.mobs?.length?"這間的怪跟進度連動，只能搬位置，不能加。":"這間原本沒有怪，放進來會打斷解謎，不能加。";
    return "這一種只能放在跑圖房。這間可以搬原有的東西，也可以加石台、牆和裝飾。";
  }
  return {WHY,NAME,ARENA,EXIT,BARRIER,isBoard,thing,terrain,crewFree,crewOpen,adding};
})();
