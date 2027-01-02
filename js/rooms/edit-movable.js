/* 地圖編輯器搬得動的東西：管「哪一種零件可以搬、高度寫在哪個欄位」這張表；不管怎麼套用（map-edits.js）、不管畫面。
   只收位置全由資料決定、搬了不影響解法與出口的零件。加新零件時在這裡加一列就能搬；不能搬的寫進 tools/map-edit/locked.js 並附原因。
   跑圖房的陷阱、寶箱、擺設在 map-edits.js 的 THINGS，這裡不重複。
     name 編輯器上的名字    y 高度寫在哪個欄位（沒寫＝只立在地面，只能左右搬）
     rest 那個欄位沒填時的高度（數字或 t=>數字；不寫＝地面 470）    hang 掛著的：高度隨便放，不用踩在地上
     along／rise 跟著一起左右／上下移的其他欄位    size 框的大小 [半寬, 往上, 往下]
     need 這一種是過關要用的：搬到門或斷橋的另一邊就解不開（along 的欄位也算，例如觸發線）    note 搬的時候要提醒的話
     box 掛在牆上、從天花板垂下來的：真正畫出來的範圍 [左, 頂, 右, 底]（左右從 x 算，上下是畫面高度）
     look 同一種零件有好幾個樣子時，t=>要換掉的欄位（名字、hang、box）
   測試 tests/map-editor-move-all.cjs 會把每一種真的搬一次，核對畫面跟著走。 */
"use strict";
const EDIT_NPC=[38,172,6],EDIT_BOX=[40,72,6];
/* 第 1 章的背景擺設：刻字碑、木框立在地上；畫框掛在牆上，巨人零件從天花板垂下來（畫法在 zone-ch1-run-view.js 的 THEME） */
const EDIT_THEME={
  steles:()=>({name:"刻字碑",box:[-168,267,172,473]}),
  nest:()=>({name:"木框石堆",box:[-165,297,165,473]}),
  frames:t=>({name:"成排的畫框",hang:true,box:[-251,(t.y??250)-66,251,(t.y??250)+116]}),
  parts:()=>({name:"吊著的巨人零件",hang:true,box:[-206,0,206,346]})
};
const EDIT_MOVABLE={
  /* 人 */
  keeper:{name:"老守門人",y:"base",size:EDIT_NPC},
  "map-npc":{name:"老製圖師",y:"",size:EDIT_NPC},
  "reply-npc":{name:"抄寫師",y:"",size:EDIT_NPC},
  "hall-npc":{name:"櫃台長",y:"",size:EDIT_NPC},
  "sort-npc":{name:"分揀長",y:"",size:EDIT_NPC},
  "fr-keeper":{name:"看守人",y:"base",size:EDIT_NPC},
  "giant-foreman":{name:"工頭",y:"",size:EDIT_NPC},
  c1mason:{name:"石匠",y:"base",size:EDIT_NPC},
  ferryman:{name:"船夫",y:"",size:EDIT_NPC},
  /* 寶箱 */
  "map-chest":{name:"寶箱",y:"base",size:EDIT_BOX},
  "reply-chest":{name:"寶箱",y:"base",size:EDIT_BOX},
  "run-mapchest":{name:"寶箱",y:"base",size:EDIT_BOX},
  c1chest:{name:"寶箱",y:"base",size:EDIT_BOX},
  hallchest:{name:"大寶箱",y:"",along:["sign"],size:[70,110,6]},
  shard:{name:"月光碎片",y:"y",hang:true,size:[30,34,50]},
  /* 牌子、石板、畫：看的東西 */
  "zone-sign":{name:"指示牌",y:"y",rest:258,hang:true,size:[62,22,16],note:"指示牌寫的是附近的出口，別搬到看不出在指哪裡的地方。"},
  "c1-sign":{name:"指示牌",y:"y",rest:t=>(t.floor??470)-150,hang:true,size:[62,22,16],note:"指示牌寫的是附近的出口，別搬到看不出在指哪裡的地方。"},
  "c1-tablet":{name:"石板",y:"y",rest:150,hang:true,size:[200,0,120]},
  c1tablet:{name:"石牌",y:"base",size:[34,84,6]},
  "giant-tablet":{name:"石牌",y:"base",size:[36,92,6]},
  "run-tablet":{name:"畫板",y:"",size:[62,156,4]},
  "run-note":{name:"手記",y:"",size:[62,156,4]},
  "run-peek":{name:"小窗",y:"y",rest:294,hang:true,size:[62,64,54]},
  "fr-show":{name:"掛畫",y:"",hang:true,size:[90,330,0],box:[-80,165,80,312]},
  /* 擺飾 */
  lamp:{name:"提燈",y:"base",size:[24,122,6]},
  "giant-statue":{name:"石巨人像",y:"",size:[110,300,6]},
  "hall-box":{name:"回信匣",y:"",size:[46,112,6]},
  "hall-pile":{name:"公告堆",y:"",size:[60,70,6]},
  "sort-heap":{name:"廢信堆",y:"",size:[70,80,8]},
  "sort-mouths":{name:"收件口",y:"",hang:true,size:[160,340,0],box:[-43,112,403,235]},
  "reply-slab":{name:"石板",y:"",size:[80,200,4]},
  c1ruin:{name:"倒下的石塔",y:"base",size:[120,190,6]},
  prop:{name:"擺設",y:"base",rise:["labelY"],size:[40,128,6]},
  "c1-theme":{name:"背景擺設",y:"",size:[90,200,6],look:t=>EDIT_THEME[t.set]?.(t)},
  "b-scrap":{name:"廢齒輪",y:"",size:[50,70,6],look:t=>t.kind==="chain"?{name:"斷鍊",hang:true,box:[-20,0,20,(t.len??190)+24]}:null},
  /* 獨立的機關 */
  "b-steam":{name:"蒸汽口",y:"top",size:[0,40,8]},
  "b-belt":{name:"輸送帶",y:"",size:[0,10,24]},
  "field-winch":{name:"絞盤",y:"base",size:[46,120,6],need:true},
  "run-winch":{name:"絞盤",y:"",size:[36,84,6],need:true},
  hourglass:{name:"沙漏",y:"base",size:[26,92,4],need:true},
  lever:{name:"拉桿",y:"base",size:[34,112,4],need:true},
  barrel:{name:"木桶",y:"base",size:[50,106,4],need:true},
  "hall-theft":{name:"牆上的管子",y:"",hang:true,size:[170,300,-250],box:[-170,168,170,224]},
  "hall-nest":{name:"偷信鬼的窩",y:"",size:[76,134,6],need:true},
  "fr-chip":{name:"缺角的門",y:"base",along:["trigger"],size:[50,230,4],need:true},
  spring:{name:"月光泉",y:"base",size:[110,150,8],need:true}
};
if(typeof module!=="undefined"&&module.exports)module.exports={EDIT_MOVABLE};
