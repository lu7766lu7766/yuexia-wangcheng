"use strict";
/* v65 紙娃娃裝備與打寶：裝備清單、武器調整、套裝、掉寶與鍛造的純邏輯，以及每一格動作握武器的位置。
   五個部位各有多件可選；換上之後畫面看得到、打法也不同。裝備只影響戰鬥，不影響答題、分數與 Boss 階段扣血。 */
const GEAR_SLOTS=[["weapon","武器"],["outfit","衣裝"],["boots","靴子"],["charm","光靈"],["aura","光環"]];
const GEAR_RARE=[{name:"普通",color:"#cfd6ee",hex:0xcfd6ee},{name:"精良",color:"#7cc8ff",hex:0x5ab4ff},
 {name:"稀有",color:"#d7a2ff",hex:0xb66bff},{name:"傳說",color:"#ffb84d",hex:0xffa62e}];
/* mod：atk／magic／cost／speed／rest／taken／hp 是倍率，crit／critMul／critShield／regen／luck 是加值；shield＝對 Boss 護盾的單次上限倍率。
   v78：killHp／killMp＝擊倒回血回魔、rage＝生命低於四成時加攻、air＝跳起來加攻、dodge＝被打時滑開的機率、thorn＝反彈倍率、
   heart＝愛心多回幾成、xp＝戰鬥經驗加成、revive＝每張地圖復活一次、form＝變身耗魔倍率。
   drop＝哪種怪掉、每次擊倒的機率（%）；pro-0x＝那一關的守衛，boss＝迷途信使的獎勵戰。完整表見 docs/裝備總表.md（tools/gear-table.cjs 產生）。
   room＝完成哪一間房取得；base＝一開始就有；how／owned＝其他取得方式。
   ch＝第 1 章的裝備（主題「石骨」）：序章的迷途信使不送；守衛專屬的那三件第一次打贏就給。
   衣裝的 dye＝[色相, 飽和倍率, 明度倍率]；靴子、光靈、光環的 tone＝光的顏色。 */
const LEGEND_ARM={skeleton:.2,grimoire:.2,gargoyle:.2,imp:.2,boss:20}; /* 每職一把的傳說武器：哪種怪都有極小機會，守衛與信使最容易出 */
const GEAR=[
 {id:"o0",slot:"outfit",rare:0,name:"旅人布衣",icon:"hd78/i-o0",base:true,good:"輕便的旅行裝束",mod:{}},
 {id:"o1",slot:"outfit",rare:1,name:"緋紅戰袍",icon:"hd78/i-o1",drop:{skeleton:2},good:"攻擊 +18%",bad:"受到傷害 +10%",dye:[355,1,1.15],mod:{atk:1.18,taken:1.1}},
 {id:"o2",slot:"outfit",rare:1,name:"墨黑夜衣",icon:"hd78/i-o2",drop:{grimoire:2},good:"暴擊率 +8%",dye:[255,.18,.62],mod:{crit:.08}},
 {id:"o3",slot:"outfit",rare:2,name:"彩繪聖袍",icon:"hd78/i-o3",room:"pro-03",good:"受到傷害 −35%",dye:[40,.62,1.55],mod:{taken:.65}},
 {id:"o4",slot:"outfit",rare:2,name:"時光斗篷",icon:"hd78/i-o4",room:"pro-05",good:"重擊喘息減半",dye:[326,.8,1.3],mod:{rest:.5}},
 {id:"o5",slot:"outfit",rare:2,name:"翠金學者袍",icon:"hd78/i-o5",room:"pro-02",good:"魔法 +50%、耗魔 −30%",dye:[132,.95,1.15],mod:{magic:1.5,cost:.7}},
 {id:"o6",slot:"outfit",rare:1,name:"薄荷巡夜服",dir:"hd78",drop:{imp:1.5},good:"移動 +10%、擊倒回 4 魔力",dye:[165,.75,1.35],mod:{speed:1.1,killMp:4}},
 {id:"o7",slot:"outfit",rare:1,name:"鐵灰重衣",dir:"hd78",drop:{gargoyle:2},good:"受到傷害 −22%",bad:"移動 −8%",dye:[215,.1,1.05],mod:{taken:.78,speed:.92}},
 {id:"o8",slot:"outfit",rare:2,name:"星空學士袍",dir:"hd78",drop:{grimoire:1},good:"每秒回魔 +5、魔法 +15%",bad:"生命 −10%",dye:[232,1.35,.85],hat:"scholar",mod:{regen:5,magic:1.15,hp:.9}},
 {id:"o9",slot:"outfit",rare:2,name:"玫瑰鬥士裝",dir:"hd78",drop:{skeleton:1},good:"生命低於四成時攻擊 +45%",dye:[338,1.05,1.1],mod:{rage:.45}},
 {id:"o10",slot:"outfit",rare:2,name:"黃小鴨雨衣",dir:"hd78",drop:{imp:.75},good:"被打時五次有一次「呱！」滑開",dye:[50,1.15,2.5],hat:"duck",mod:{dodge:.2}},
 {id:"o11",slot:"outfit",rare:3,name:"白金禮服",dir:"hd78",drop:{"pro-05":20,boss:4},good:"攻擊 +15%、擊倒回 6 生命",dye:[48,.16,1.95],hat:"tophat",mod:{atk:1.15,killHp:6}},
 {id:"b0",slot:"boots",rare:0,name:"旅靴",icon:"hd78/i-b0",base:true,good:"走慣長路的靴子",mod:{}},
 {id:"b-moon",slot:"boots",rare:2,name:"月影之靴",icon:"hd78/i-b-moon",how:"從城裡的石座",owned:()=>airJumpEarned(),good:"移動 +20%",tone:0xbfd8ff,mod:{speed:1.2}},
 {id:"b-wind",slot:"boots",rare:1,name:"疾風羽靴",icon:"hd78/i-b-wind",drop:{imp:2},good:"移動 +30%",bad:"受到傷害 +10%",tone:0x8dffc4,mod:{speed:1.3,taken:1.1}},
 {id:"b-iron",slot:"boots",rare:1,name:"鐵壁重靴",icon:"hd78/i-b-iron",drop:{gargoyle:2},good:"受傷 −20%、生命 +15%",bad:"移動 −10%",tone:0xd8b27a,mod:{taken:.8,hp:1.15,speed:.9}},
 {id:"b-gold",slot:"boots",rare:1,name:"尋寶短靴",dir:"hd78",drop:{imp:1.5},good:"移動 +8%、掉寶機率 ×1.2",tone:0xffcf5a,mod:{speed:1.08,luck:.2}},
 {id:"b-spike",slot:"boots",rare:1,name:"釘刺戰靴",dir:"hd78",drop:{skeleton:2},good:"跳起來攻擊 +30%",tone:0xff6b5a,mod:{air:.3}},
 {id:"b-slip",slot:"boots",rare:2,name:"兔子拖鞋",dir:"hd78",shoe:"slipper",drop:{grimoire:1},good:"移動 +12%、擊倒回 4 生命",tone:0xffb3d1,mod:{speed:1.12,killHp:4}},
 {id:"b-star",slot:"boots",rare:3,name:"流星長靴",dir:"hd78",drop:{"pro-02":20,boss:4},good:"移動 +25%、重擊喘息 −25%",tone:0xa9c8ff,mod:{speed:1.25,rest:.75}},
 {id:"c-ask",slot:"charm",rare:0,name:"提問護符",icon:"hd78/i-c-ask",base:true,good:"每秒回魔 +4",tone:0x6fb4ff,mod:{regen:4}},
 {id:"c-fire",slot:"charm",rare:1,name:"火靈",icon:"hd78/i-c-fire",drop:{skeleton:2},good:"攻擊 +12%",tone:0xff7a3c,mod:{atk:1.12}},
 {id:"c-gold",slot:"charm",rare:1,name:"金靈",icon:"hd78/i-c-gold",drop:{imp:2},good:"掉寶機率 ×1.25",tone:0xffd24d,mod:{luck:.25}},
 {id:"c-lens",slot:"charm",rare:2,name:"鑑定之眼",icon:"hd78/i-c-lens",room:"pro-04",good:"暴擊 +10% 且更痛",tone:0xc88bff,mod:{crit:.1,critMul:.3,critShield:4}},
 {id:"c-heart",slot:"charm",rare:1,name:"心靈",dir:"hd78",drop:{gargoyle:2},good:"愛心回復加倍",tone:0xff7f9f,mod:{heart:1}},
 {id:"c-thorn",slot:"charm",rare:1,name:"荊棘靈",dir:"hd78",drop:{gargoyle:2},good:"被打時反彈傷害給身邊的怪",tone:0x7fd06a,mod:{thorn:1.2}},
 {id:"c-book",slot:"charm",rare:1,name:"書靈",dir:"hd78",drop:{grimoire:2},good:"打怪的戰鬥經驗 +20%",tone:0x8fb0ff,mod:{xp:.2}},
 {id:"c-moon",slot:"charm",rare:2,name:"月兔靈",dir:"hd78",drop:{imp:1},good:"變身耗魔 −30%",tone:0xe6e0ff,mod:{form:.7}},
 {id:"c-rage",slot:"charm",rare:2,name:"怒靈",dir:"hd78",drop:{skeleton:1},good:"生命低於四成時攻擊 +30%、跳擊 +10%",tone:0xff4a3a,mod:{rage:.3,air:.1}},
 {id:"c-phoenix",slot:"charm",rare:3,name:"鳳凰羽",dir:"hd78",drop:{"pro-04":20,boss:4},good:"每張地圖一次，倒下時原地復活",tone:0xffa23c,mod:{revive:1}},
 {id:"a-tower",slot:"aura",rare:2,name:"燈塔徽記",icon:"hd78/i-a-tower",room:"pro-01",good:"生命 +40%",tone:0xffd98a,mod:{hp:1.4}},
 {id:"a-frost",slot:"aura",rare:2,name:"霜月光環",icon:"hd78/i-a-frost",drop:{grimoire:1},good:"受傷 −15%、耗魔 −10%",tone:0x8fe4ff,mod:{taken:.85,cost:.9}},
 {id:"a-forge",slot:"aura",rare:3,name:"淬火符石",icon:"hd64/gear-whetstone",how:"擊敗迷途信使",owned:()=>S.boss<=0,good:"攻擊 +30%、破盾更快",tone:0xff8a4a,mod:{atk:1.3,shield:1.35}},
 {id:"a-wind",slot:"aura",rare:1,name:"疾風光環",dir:"hd78",drop:{imp:1.5},good:"重擊喘息 −20%",tone:0x9dffd0,mod:{rest:.8}},
 {id:"a-blood",slot:"aura",rare:2,name:"緋月光環",dir:"hd78",drop:{skeleton:1},good:"擊倒回 5 生命",tone:0xff5a6e,mod:{killHp:5}},
 {id:"a-star",slot:"aura",rare:2,name:"星塵光環",dir:"hd78",drop:{grimoire:1},good:"魔法 +30%",tone:0xb9a2ff,mod:{magic:1.3}},
 {id:"a-crown",slot:"aura",rare:3,name:"雲王之冠",dir:"hd78",drop:{"pro-01":20,boss:4},good:"攻擊 +12%、生命 +15%、受傷 −8%",tone:0xffe9a0,hat:"crown",mod:{atk:1.12,hp:1.15,taken:.92}},
 {id:"a-compass",slot:"aura",rare:3,name:"尋寶星盤",dir:"hd78",drop:{"pro-03":20,boss:4},good:"掉寶機率 ×1.5、每秒回魔 +2",tone:0x7fe0ff,mod:{luck:.5,regen:2}},
 /* v84 大地圖探索里程碑（50／80／100%）：在地圖頁領，每檔限一次，領過記在 castle.rewards；圖示暫時借用 */
 {id:"c-scout",slot:"charm",rare:1,name:"引路螢",icon:"hd84/i-c-scout",how:"序章地圖探索到 50%",owned:()=>castleReward("pro:50"),good:"移動 +8%、戰鬥經驗 +10%",tone:0xbfff9a,mod:{speed:1.08,xp:.1}},
 {id:"o12",slot:"outfit",rare:2,name:"巡城斗篷",icon:"hd84/i-o12",how:"序章地圖探索到 80%",owned:()=>castleReward("pro:80"),good:"移動 +8%、受到傷害 −12%",dye:[212,.9,1.3],mod:{speed:1.08,taken:.88}},
 {id:"a-atlas",slot:"aura",rare:3,name:"雲城星圖",icon:"hd84/i-a-atlas",how:"序章地圖探索到 100%",owned:()=>castleReward("pro:100"),good:"攻擊 +12%、掉寶機率 ×1.3、每秒回魔 +2",tone:0xffe6a0,mod:{atk:1.12,luck:.3,regen:2}},
 /* ---- 武器：每職八把，各有好處與代價。數值調整在 WEAPON_TUNE ---- */
 {id:"w-builder-0",job:"builder",rare:0,name:"標記戰錘",base:true,good:"攻守平均的老搭檔"},
 {id:"w-builder-1",job:"builder",rare:2,name:"雷霆戰錘",drop:{grimoire:1.25},good:"重擊與地裂落雷，劈中附近敵人",bad:"前兩下 −12%",tone:[0x3a6fd8,0x8fd8ff]},
 {id:"w-builder-2",job:"builder",rare:2,name:"寒霜重錘",drop:{gargoyle:1.25},good:"打中會凍慢，凍慢的更容易暴擊",bad:"擊退 −35%",tone:[0x3f8fc4,0xc4f2ff]},
 {id:"w-builder-3",job:"builder",rare:2,name:"黑曜巨岩錘",drop:{skeleton:1.25},good:"又大又重：傷害 +35%、地裂更遠",bad:"揮得慢、喘得久",tone:[0x3a2f3c,0xc2633a]},
 {id:"w-builder-4",job:"builder",rare:1,name:"喵喵鎚",dir:"hd77",gag:"paw",drop:{imp:2},good:"貓掌連拍快 1/4、不太喘",bad:"傷害 −25%、打得近",tone:[0xd98a5a,0xffc6d2]},
 {id:"w-builder-5",job:"builder",rare:3,name:"聖盾反擊錘",drop:LEGEND_ARM,good:"擋下攻擊後，下一擊必暴擊並回血",bad:"平時傷害 −15%",tone:[0xc08a2c,0xfff0b8]},
 {id:"w-builder-6",job:"builder",rare:2,name:"獠牙血錘",dir:"hd78",drop:{gargoyle:1.25},good:"每次打中都回一點生命",bad:"傷害 −15%",tone:[0xa02036,0xffa0a8]},
 {id:"w-builder-7",job:"builder",rare:2,name:"沼澤毒蕈鎚",dir:"hd78",drop:{grimoire:1.25},good:"打中會中毒，最多疊三層",bad:"直傷 −20%",tone:[0x5a7a2a,0xc8f06a]},
 {id:"w-mechanic-0",job:"mechanic",rare:0,name:"機關雙扳手",base:true,good:"快又準的老搭檔"},
 {id:"w-mechanic-1",job:"mechanic",rare:2,name:"雙飛齒輪扳",drop:{imp:1.25},good:"第三下丟兩把，飛得更遠",bad:"收回較慢、喘得久",tone:[0xb0823c,0xffe0a0]},
 {id:"w-mechanic-2",job:"mechanic",rare:2,name:"隔夜鹹魚",dir:"hd77",gag:"fish",drop:{grimoire:1.25},good:"臭到中毒，最多疊三層",bad:"暴擊 −10%、直傷 −15%",tone:[0x4c9a3a,0xb6ff7a]},
 {id:"w-mechanic-3",job:"mechanic",rare:1,name:"赤銅斬切扳",drop:{skeleton:2},good:"打得更遠，第三下貼身二連斬、命中回魔",bad:"不能丟出去",tone:[0xb4552c,0xffb27a]},
 {id:"w-mechanic-4",job:"mechanic",rare:2,name:"磁力鉤鎖扳",drop:{gargoyle:1.25},good:"飛回來時把怪拉到面前定住",bad:"前兩下 −12%",tone:[0x4a62d0,0xa8c4ff]},
 {id:"w-mechanic-5",job:"mechanic",rare:3,name:"幽影瞬切扳",drop:LEGEND_ARM,good:"閃過攻擊或瞬殺後，普攻必暴擊",bad:"生命 −15%",tone:[0x5a2fa0,0xd6a8ff],mod:{hp:.85}},
 {id:"w-mechanic-6",job:"mechanic",rare:2,name:"雷光感應扳",dir:"hd78",drop:{skeleton:1.25},good:"第三下落雷，劈中附近敵人",bad:"前兩下 −15%",tone:[0x3a6fd8,0xa8e4ff]},
 {id:"w-mechanic-7",job:"mechanic",rare:2,name:"寒鐵冰鉤扳",dir:"hd78",drop:{gargoyle:1.25},good:"打中會凍慢，凍慢的更容易暴擊",bad:"直傷 −10%",tone:[0x3f8fc4,0xd2f6ff]},
 {id:"w-appraiser-0",job:"appraiser",rare:0,name:"鑑定之眼杖",base:true,good:"追蹤又會爆炸的老搭檔"},
 {id:"w-appraiser-1",job:"appraiser",rare:1,name:"連星雙晶杖",drop:{imp:2},good:"每次連發兩顆、出手快",bad:"不會爆炸",tone:[0x3f8fff,0xc8ecff]},
 {id:"w-appraiser-2",job:"appraiser",rare:2,name:"緋紅爆裂杖",drop:{gargoyle:1.25},good:"爆炸大一半、重擊更痛",bad:"不追蹤、出手慢",tone:[0xe23a3a,0xffc08a]},
 {id:"w-appraiser-3",job:"appraiser",rare:2,name:"通靈馬桶吸",dir:"hd77",gag:"plunger",drop:{grimoire:1.25},good:"啵！吸回魔力、星落更常放",bad:"直傷 −25%",tone:[0x2f9a6a,0xa8ffd0]},
 {id:"w-appraiser-4",job:"appraiser",rare:2,name:"貫星雷棱杖",drop:{skeleton:1.25},good:"光彈貫穿一整排，射得最遠",bad:"不爆炸、幾乎不轉彎",tone:[0xd8a42c,0xfff2b0]},
 {id:"w-appraiser-5",job:"appraiser",rare:3,name:"星界召喚杖",drop:LEGEND_ARM,good:"重擊召來一顆星、聚氣時更耐打",bad:"前兩下射程短、重擊耗 10 魔",tone:[0xc04ad8,0xffd8f4]},
 {id:"w-appraiser-6",job:"appraiser",rare:2,name:"寒星雪花杖",dir:"hd78",drop:{grimoire:1.25},good:"光彈凍慢敵人，凍慢的更容易暴擊",bad:"直傷 −12%",tone:[0x4aa0e0,0xe8fbff]},
 {id:"w-appraiser-7",job:"appraiser",rare:2,name:"深紅血月杖",dir:"hd78",drop:{skeleton:1.25},good:"每次打中都回一點生命",bad:"直傷 −20%",tone:[0xb01c3c,0xffb0b8]},
 /* ---- v90 第 1 章石骨迴廊（代號只往後加）。圖示在 assets/hd90/gear ---- */
 /* 疊石庭 */
 {id:"a-cairn",slot:"aura",rare:3,name:"疊石基環",ch:"ch1",icon:"hd90/gear/i-a-cairn",drop:{"ch1-stack":20},good:"生命 +20%、受傷 −10%、被打時反彈",tone:0xd8cfb4,mod:{hp:1.2,taken:.9,thorn:.8}},
 {id:"o13",slot:"outfit",rare:2,name:"石匠圍裙",ch:"ch1",icon:"hd90/gear/i-o13",how:"第一次打贏「疊石庭」守衛",good:"受傷 −20%、重擊喘息 −15%",dye:[34,.5,1.2],hat:"mason",mod:{taken:.8,rest:.85}},
 {id:"b-cobble",slot:"boots",rare:2,name:"碎石綁腿",ch:"ch1",icon:"hd90/gear/i-b-cobble",how:"第一次打贏「疊石庭」守衛",good:"跳起來攻擊 +25%、移動 +8%",tone:0xcbbfa0,mod:{air:.25,speed:1.08}},
 /* 懸門畫廊 */
 {id:"c-nameplate",slot:"charm",rare:3,name:"銅門牌靈",ch:"ch1",icon:"hd90/gear/i-c-nameplate",drop:{"ch1-frames":20},good:"暴擊 +8%、耗魔 −20%、戰鬥經驗 +15%",tone:0xe0b25a,mod:{crit:.08,cost:.8,xp:.15}},
 {id:"o14",slot:"outfit",rare:2,name:"畫廊守夜衣",ch:"ch1",icon:"hd90/gear/i-o14",how:"第一次打贏「懸門畫廊」守衛",good:"移動 +8%、被打時偶爾滑開",dye:[190,.45,1.6],mod:{speed:1.08,dodge:.12}},
 {id:"a-gild",slot:"aura",rare:2,name:"鎏金畫框",ch:"ch1",icon:"hd90/gear/i-a-gild",how:"第一次打贏「懸門畫廊」守衛",good:"魔法 +20%、每秒回魔 +2",tone:0xf0d27a,mod:{magic:1.2,regen:2}},
 /* 石巨人之廳 */
 {id:"o15",slot:"outfit",rare:3,name:"石衛重鎧",ch:"ch1",icon:"hd90/gear/i-o15",drop:{"ch1-giant":20},good:"攻擊 +8%、生命 +20%、受傷 −20%",bad:"移動 −6%",dye:[40,.2,1.35],hat:"stonehelm",mod:{atk:1.08,hp:1.2,taken:.8,speed:.94}},
 {id:"b-colossus",slot:"boots",rare:2,name:"巨足石靴",ch:"ch1",icon:"hd90/gear/i-b-colossus",how:"第一次打贏「石巨人之廳」守衛",good:"生命 +15%、受傷 −10%、重擊喘息 −15%",bad:"移動 −5%",tone:0xb9ac92,mod:{hp:1.15,taken:.9,rest:.85,speed:.95}},
 {id:"c-core",slot:"charm",rare:2,name:"爐心石靈",ch:"ch1",icon:"hd90/gear/i-c-core",how:"第一次打贏「石巨人之廳」守衛",good:"攻擊 +10%、破盾更快",tone:0xffb46a,mod:{atk:1.1,shield:1.15}},
 /* 第 1 章地圖探索 50／80／100%（在地圖頁領，每檔限一次） */
 {id:"c-tally",slot:"charm",rare:1,name:"骨牌燈",ch:"ch1",icon:"hd90/gear/i-c-tally",how:"第 1 章地圖探索到 50%",owned:()=>castleReward("ch1:50"),good:"擊倒回 3 生命、戰鬥經驗 +10%",tone:0xeae2c8,mod:{killHp:3,xp:.1}},
 {id:"b-cloister",slot:"boots",rare:2,name:"迴廊行靴",ch:"ch1",icon:"hd90/gear/i-b-cloister",how:"第 1 章地圖探索到 80%",owned:()=>castleReward("ch1:80"),good:"移動 +12%、重擊喘息 −15%",tone:0xd9d2bd,mod:{speed:1.12,rest:.85}},
 {id:"a-ossuary",slot:"aura",rare:3,name:"石骨星環",ch:"ch1",icon:"hd90/gear/i-a-ossuary",how:"第 1 章地圖探索到 100%",owned:()=>castleReward("ch1:100"),good:"攻擊 +10%、生命 +10%、掉寶機率 ×1.3、每秒回魔 +2",tone:0xf4ecd4,mod:{atk:1.1,hp:1.1,luck:.3,regen:2}}
].map(g=>({...(g.job?{slot:"weapon",mod:{}}:null),...g,from:g.drop&&Object.keys(g.drop)[0]}));
const GEAR_BY_ID=new Map(GEAR.map(g=>[g.id,g]));
const GEAR_SETS=[
 {need:["o1","c-fire"],name:"烈焰",desc:"攻擊再 +8%",mod:{atk:1.08}},
 {need:["o2","b-moon"],name:"夜行",desc:"暴擊再 +5%",mod:{crit:.05}},
 {need:["o3","a-tower"],name:"聖塔",desc:"受傷再 −10%",mod:{taken:.9}},
 {need:["o5","c-ask"],name:"博學",desc:"每秒回魔再 +3",mod:{regen:3}},
 {need:["o4","a-frost"],name:"凝時",desc:"喘息再 −20%",mod:{rest:.8}}];
const GEAR_BASE={atk:1,shield:1,taken:1,magic:1,cost:1,rest:1,speed:1,hp:1,crit:0,critMul:0,critShield:0,regen:0,luck:0,
 killHp:0,killMp:0,rage:0,air:0,dodge:0,thorn:0,heart:0,xp:0,revive:0,form:1};
const GEAR_ADD=new Set(["crit","critMul","critShield","regen","luck","killHp","killMp","rage","air","dodge","thorn","heart","xp","revive"]);
/* pace＝每段動作時間倍率（圖、判定、取消窗一起變）；dmg＝每段傷害倍率；cap＝對 Boss 護盾上限的倍率，capAdd＝另外加幾點。
   reach＝前緣加減 px；knock／rest／cd／range／blast 直接是倍率或新值；fx＝特殊效果代號，由場景處理。 */
const WEAPON_TUNE={
 "w-builder-1":{fx:"bolt",dmg:[.88,.88,1],capAdd:[0,0,2]},
 "w-builder-2":{fx:"frost",dmg:[.92,.92,.92],knock:.65},
 "w-builder-3":{fx:"rock",pace:[1.22,1.22,1.22],dmg:[1.35,1.35,1.35],cap:1.2,capAdd:[0,0,4],reach:20,rest:580,size:1.25,quake:420},
 "w-builder-4":{fx:"swift",pace:[.76,.76,.76],dmg:[.73,.73,.73],cap:.72,reach:-10,knock:.7,rest:200},
 "w-builder-5":{fx:"counter",dmg:[.85,.85,.85]},
 "w-builder-6":{fx:"vamp",dmg:[.85,.85,.85]},
 "w-builder-7":{fx:"poison",venom:9,dmg:[.8,.8,.8]},
 "w-mechanic-6":{fx:"bolt",dmg:[.85,.85,1]},
 "w-mechanic-7":{fx:"frost",dmg:[.9,.9,.9]},
 "w-appraiser-6":{fx:"frost",dmg:[.88,.88,.88]},
 "w-appraiser-7":{fx:"vamp",dmg:[.8,.8,.8]},
 "w-mechanic-1":{fx:"twin",pace:[1,1,1.21],dmg:[1,1,1.35],cap:1.1,capAdd:[0,0,1],throwReach:310,rest:360},
 "w-mechanic-2":{fx:"poison",dmg:[.85,.85,.85],crit:-.1},
 "w-mechanic-3":{fx:"cleave",dmg:[1.1,1.1,1],reach:28,rest:240},
 "w-mechanic-4":{fx:"chain",dmg:[.88,.88,1]},
 "w-mechanic-5":{fx:"phantom",magicCost:30},
 "w-appraiser-1":{fx:"double",pace:[.85,.85,.85],dmg:[.45,.45,.45],cap:1.1,rest:220,blast:[0,0,0]},
 "w-appraiser-2":{fx:"blast",pace:[1.18,1.18,1.18],dmg:[1,1,1.3],capAdd:[0,0,1],rest:572,blast:[175,195,260],turn:0},
 "w-appraiser-3":{fx:"leech",dmg:[.75,.75,.75],magicCd:1700},
 "w-appraiser-4":{fx:"pierce",range:[540,540,540],blast:[0,0,0],turn:.25},
 "w-appraiser-5":{fx:"meteor",range:[310,310,440]}
};
/* 依武器調整三段普攻；base 不動，回傳新的一份。 */
function tuneWeapon(base,tune){
 if(!tune)return base;
 const scale=(o,keys,k)=>{for(const key of keys)if(typeof o[key]==="number")o[key]=Math.round(o[key]*k)};
 const pace=tune.pace||[1,1,1],w={...base,cd:Math.round(base.cd*pace[0])};
 w.stages=base.stages.map((st,i)=>{
  const n={...st,dmg:st.dmg*(tune.dmg?.[i]??1)};
  scale(n,["dur","startup","span","cancel","release","arrive","turn","catch"],pace[i]);
  if(st.gust){n.gust={...st.gust};scale(n.gust,["at","trail"],pace[i])}
  if(st.rest&&tune.rest)n.rest=tune.rest;
  if(tune.knock)scale(n,["knock"],tune.knock);
  if(tune.reach&&st.ring)n.ring={...st.ring,front:st.ring.front+tune.reach};
  if(tune.throwReach&&st.reach)n.reach=tune.throwReach;
  if(tune.range)n.range=tune.range[i];
  if(tune.blast)n.blast=tune.blast[i];
  return n});
 /* 斬切扳：第三下不丟，改成接在一起的兩下貼身斬 */
 if(tune.fx==="cleave"){const two=w.stages[1],lead=base.stages[0].cancel;
  w.stages[2]={...two,dur:lead+two.dur+40,startup:66,span:lead+two.startup+two.span-66,cancel:undefined,rest:tune.rest,dmg:.95,knock:210,lead,
   hits:[[66,64],[lead+two.startup,two.span]]}}
 return w}
function gearById(id){return GEAR_BY_ID.get(id)||null}
function castleReward(id){return !!S.castle?.rewards?.includes(id)} /* v84 大地圖領過的里程碑 */
/* ---- 存檔：每班一份 loot ---- */
function freshLoot(oldOn){
 const loot={own:[],wear:{weapon:{},outfit:"o0",boots:"b0",charm:null,aura:null},scraps:0,dry:0,fine:0,fresh:[],early:0,gap:0,kills:0}; /* early＝第一件保證走到第幾隻、gap＝上次金色信鬼後走過幾間、kills＝擊倒數 */
 /* v64 穿著的八件搬進新的部位；同一部位只能穿一件，取排在前面的 */
 const map={shield:"o3",tome:"o5",cloak:"o4",boots:"b-moon",lens:"c-lens",amulet:"c-ask",weapon:"a-forge",emblem:"a-tower"},done=new Set();
 for(const [old,id] of Object.entries(map))if(Array.isArray(oldOn)&&oldOn.includes(old)){
  const slot=gearById(id).slot;if(!done.has(slot)){done.add(slot);loot.wear[slot]=id}}
 return loot}
function validLoot(v){
 const out=freshLoot(),rec=o=>o!==null&&typeof o==="object"&&!Array.isArray(o),count=n=>Number.isFinite(+n)&&+n>0?Math.floor(+n):0;
 if(!rec(v))return out;
 const ids=list=>[...new Set(Array.isArray(list)?list:[])].filter(id=>GEAR_BY_ID.has(id));
 out.own=ids(v.own);out.fresh=ids(v.fresh);out.scraps=count(v.scraps);out.dry=count(v.dry);out.fine=count(v.fine);out.early=count(v.early);out.gap=count(v.gap);out.kills=count(v.kills);
 if(rec(v.wear)){
  for(const [slot] of GEAR_SLOTS)if(slot!=="weapon"){const g=gearById(v.wear[slot]);if(g?.slot===slot)out.wear[slot]=g.id}
  if(rec(v.wear.weapon))for(const [job,id] of Object.entries(v.wear.weapon))if(gearById(id)?.job===job)out.wear.weapon[job]=id;
 }
 /* v97 淬鍊（temper.js）：只收認得的裝備、1 或 2；沒淬鍊過就不帶這一欄 */
 if(rec(v.temper)){const t=Object.entries(v.temper).filter(([id,lv])=>GEAR_BY_ID.has(id)&&(lv===1||lv===2));if(t.length)out.temper=Object.fromEntries(t)}
 return out}
const LOOT_OK=new WeakSet(); /* 檢查過的存檔不重做，S.loot 與班級裡的那一份才會是同一個 */
function checkedLoot(v){if(v&&typeof v==="object"&&LOOT_OK.has(v))return v;v=validLoot(v);LOOT_OK.add(v);return v}
/* ---- 打寶 ---- */
/* 一般怪：每件裝備各自的機率，一次最多掉一件；連續 pity 次沒掉，下一隻必掉。別的職業的武器是四分之一機率。
   菁英怪依 LOOT.elite 總和機率（50%）掉落；守衛與信使獎勵戰必掉一件，依 guard 比例分配。respawn＝同一張地圖待著時多久補一隻；換地圖回來則全部復活。 */
const LOOT={pity:12,scrap:[0,1,3,6],craft:[0,8,8,15],other:.25,fresh:.75,respawn:60000,luck:.6,elite:[0,15,30,5],guard:[0,0,65,15]};
const LOOT_MOBS=["skeleton","grimoire","gargoyle","imp"],GUARD_THEME={"pro-01":"gargoyle","pro-02":"imp","pro-03":"grimoire","pro-04":"skeleton","pro-05":null,boss:null,
 "ch1-stack":"gargoyle","ch1-frames":"grimoire","ch1-giant":"skeleton"};
const lootable=g=>!!g.drop;
/* 這隻怪身上有什麼、各幾 %：畫面、總表、實際掉落都讀這一份 */
function lootTable(kind,{job="",elite=false}={}){
 kind=({boneguard:"skeleton",rollbug:"gargoyle", /* 後來的怪沿用四種基本怪的掉落 */
  hound:"skeleton",archer:"skeleton",merman:"gargoyle",raven:"imp",ghost:"grimoire",spider:"gargoyle",clockwork:"skeleton",mimic:"grimoire",inkslime:"grimoire",quill:"skeleton",snakehead:"imp",rubble:"gargoyle",portrait:"grimoire"})[kind]||kind;
 const own=g=>!g.job||g.job===job?1:LOOT.other,guard=Object.hasOwn(GUARD_THEME,kind);
 if(!elite&&!guard)return GEAR.filter(g=>g.drop?.[kind]).map(g=>({g,pct:g.drop[kind]*own(g)}));
 const share=guard?LOOT.guard:LOOT.elite,theme=guard?GUARD_THEME[kind]:kind,out=[];
 for(const rare of [1,2,3]){
  if(!share[rare])continue;
  const list=GEAR.filter(g=>g.rare===rare&&(rare===3?g.drop===LEGEND_ARM:LOOT_MOBS.some(m=>g.drop?.[m]&&(!theme||m===theme)))),sum=list.reduce((n,g)=>n+own(g),0);
  for(const g of list)out.push({g,pct:share[rare]*own(g)/sum})}
 if(guard)for(const g of GEAR)if(g.drop!==LEGEND_ARM&&g.drop?.[kind])out.push({g,pct:g.drop[kind]});
 return out}
/* 這次掉不掉、掉哪一件。state.dry＝連續沒掉的次數；luck 把一般怪的機率放大；rnd 可換成固定亂數測試 */
function rollLoot(state,{kind,job,luck=0,elite=false,rnd=Math.random}){
 let list=lootTable(kind,{job,elite});if(!list.length)return null;
 const guard=Object.hasOwn(GUARD_THEME,kind);
 if(!guard&&elite){
  const total=LOOT.elite.reduce((n,v)=>n+v,0);
  if(rnd()*100>=total)return null;
 }else if(!guard&&state.dry<LOOT.pity){
  let x=rnd()*100;for(const {g,pct} of list)if((x-=pct*(1+Math.min(luck,LOOT.luck)))<0){state.dry=0;return g}
  state.dry++;return null}
 else if(!guard)state.dry=0;
 const fresh=list.filter(e=>!state.own.includes(e.g.id));if(fresh.length&&rnd()<LOOT.fresh)list=fresh; /* 必掉／菁英掉寶時多半給還沒有的 */
 let x=rnd()*list.reduce((n,e)=>n+e.pct,0);for(const e of list)if((x-=e.pct)<0)return e.g;
 return list.at(-1).g}
/* 鍛造：用碎片做一件這個部位還沒有的，做出來才知道是哪件；只剩傳說時比較貴 */
function forgePool(state,slot,job){
 const open=g=>!g.ch||typeof Chapter1!=="undefined"&&Chapter1.cleared(g.from); /* 還沒打贏過的關，傳說鍛造不出來 */
 const left=GEAR.filter(g=>g.drop&&open(g)&&g.slot===slot&&(!g.job||g.job===job)&&!state.own.includes(g.id)),low=left.filter(g=>g.rare<3);
 return low.length?low:left}
/* 守衛專屬的那一件傳說：每個守衛一生只打一次（使用者 2027-01-01：魔王離開再回來會復活，可以重複刷），第一次打贏就給 */
const guardRelic=kind=>kind==="boss"?null:GEAR.find(g=>g.rare===3&&g.drop&&g.drop!==LEGEND_ARM&&g.drop[kind])||null;
function forgeCost(pool){return pool.length?LOOT.craft[pool[0].rare]:0}
/* 收下：新的進收藏，重複的變成鍛造碎片 */
function gainLoot(state,g){
 if(state.own.includes(g.id)){const n=LOOT.scrap[g.rare]*(typeof Temper!=="undefined"?Temper.scrapMul():1);state.scraps+=n;return {g,scraps:n}}
 state.own.push(g.id);if(!state.fresh.includes(g.id))state.fresh.push(g.id);return {g,scraps:0}}
/* 首通第 2、4 關多送一把自己職業的武器（精良、稀有）：先挑同階還沒有的，該階都有了改挑沒有的稀有，再沒有就給碎片。 */
const ROOM_GIFT={"pro-02":1,"pro-04":2};
function roomGift(state,job,roomId){
 const rare=ROOM_GIFT[roomId];if(!rare)return null;
 const mine=GEAR.filter(g=>g.slot==="weapon"&&g.job===job&&!g.base&&!state.own.includes(g.id));
 const pool=[rare,2].map(r=>mine.filter(g=>g.rare===r)).find(list=>list.length);
 if(pool)return gainLoot(state,pool[Math.floor(Math.random()*pool.length)]);
 state.scraps+=LOOT.scrap[rare];return {g:null,scraps:LOOT.scrap[rare]}}
/* ---- 換色：只動衣服那一段色相，臉、頭髮、皮革不變。畫面用 shader、裝備頁用同一套算式的 JS 版 ---- */
const CLOTH_HUE={builder:[200,262],mechanic:[150,205],appraiser:[245,320]};
const CLOTH_FRAG=`precision mediump float;
uniform sampler2D uMainSampler;
uniform vec4 uCloth; /* 色相下界、上界、目標色相（度）、開關 */
uniform vec2 uTone;  /* 飽和倍率、明度倍率 */
varying vec2 outTexCoord;varying float outTintEffect;varying vec4 outTint;
vec3 toHsv(vec3 c){float mx=max(c.r,max(c.g,c.b)),d=mx-min(c.r,min(c.g,c.b)),h=0.;
 if(d>.0001){if(mx==c.r)h=mod((c.g-c.b)/d,6.);else if(mx==c.g)h=(c.b-c.r)/d+2.;else h=(c.r-c.g)/d+4.;}
 return vec3(h*60.,mx>0.?d/mx:0.,mx);}
vec3 toRgb(float h,float s,float v){vec3 k=mod(vec3(5.,3.,1.)+h/60.,6.);return v-v*s*max(min(k,min(4.-k,1.)),0.);}
void main(){
 vec4 t=texture2D(uMainSampler,outTexCoord);
 if(uCloth.w>.5&&t.a>.003){
  vec3 c=t.rgb/t.a,q=toHsv(c);
  float m=smoothstep(uCloth.x-10.,uCloth.x,q.x)*(1.-smoothstep(uCloth.y,uCloth.y+10.,q.x))*smoothstep(.18,.34,q.y);
  t.rgb=mix(c,toRgb(uCloth.z,min(1.,q.y*uTone.x),min(1.,q.z*uTone.y)),m)*t.a;}
 vec4 texel=vec4(outTint.bgr*outTint.a,outTint.a),color=t*texel;
 if(outTintEffect==1.)color.rgb=mix(t.rgb,outTint.bgr*outTint.a,t.a);
 else if(outTintEffect==2.)color=texel;
 gl_FragColor=color;}`;
function dyePixels(px,job,dye){
 const [lo,hi]=CLOTH_HUE[job],[hue,sm,vm]=dye,step=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
 for(let i=0;i<px.length;i+=4){
  if(!px[i+3])continue;
  const r=px[i]/255,g=px[i+1]/255,b=px[i+2]/255,mx=Math.max(r,g,b),d=mx-Math.min(r,g,b);
  if(d<.0001)continue;
  const h=60*(mx===r?((g-b)/d+6)%6:mx===g?(b-r)/d+2:(r-g)/d+4),s=d/mx;
  const m=step(lo-10,lo,h)*(1-step(hi,hi+10,h))*step(.18,.34,s);
  if(m<=0)continue;
  const S1=Math.min(1,s*sm),V=Math.min(1,mx*vm),f=n=>{const k=(n+hue/60)%6;return V-V*S1*Math.max(0,Math.min(k,4-k,1))};
  px[i]=255*(r+(f(5)-r)*m);px[i+1]=255*(g+(f(3)-g)*m);px[i+2]=255*(b+(f(1)-b)*m);
 }}
/* ---- 每格握武器的位置 [x, y, 角度]（素材像素；0＝這格武器不在手上）。武器圖 192×192、中心對準這一點、前端朝右。 ---- */
const WEAPON_SCALE=.375;
const WEAPON_FRONT={"builder-m":["guard"],"builder-f":["guard","run"],"mechanic-m":true,"mechanic-f":true};
const WEAPON_ANCHORS={"builder-m":{"run":[[352,224,-5],[353,226,-4],[353,228,-4],[354,231,-4],[354,234,-4],[354,235,-4],[354,237,-3],[354,234,-4],[354,232,-4],[354,229,-6],[354,227,-6],[353,224,-6],[352,222,-6],[353,224,-6],[352,226,-6],[352,231,-4],[353,235,-4],[353,235,-4],[353,235,-6],[352,232,-6],[352,229,-6],[352,226,-6],[352,224,-6],[352,224,-4],[352,223,-4],[352,225,-4]],"atk1":[[134,216,164],[102,245,151],[373,207,-36],[453,333,0],[373,411,26],[380,349,17],[321,217,-9]],"atk2":[[112,344,-179],[104,343,178],[368,439,29],[383,282,-22],[373,207,-36],[342,155,-15],[114,226,159]],"atk3":[[114,226,159],[79,268,154],[362,155,-15],[403,417,26],[443,444,8],[418,433,23],[380,349,17],[321,217,-9]],"quake":[[106,343,178],[79,268,154],[167,189,160],[153,211,151],[468,172,-29],[368,337,2],[443,444,8],[418,433,23],[380,349,17]],"idle":[[200,44,-9]],"hurt":[[364,262,37],[367,271,42],[409,224,-7],[345,263,37]],"jump":[[379,436,16],[359,278,15],[275,129,-165],[270,55,-164],[368,337,2],[395,449,-5]],"guard":[[202,425,57]]},"builder-f":{"run":[[211,245,-164],[211,247,-163],[212,250,-162],[211,250,-162],[211,251,-160],[211,250,-161],[211,250,-161],[211,248,-162],[211,247,-162],[211,246,-163],[211,246,-163],[212,247,-163],[213,248,-163],[212,249,-161],[213,251,-160],[212,250,-159],[213,250,-159],[212,248,-159],[211,245,-162],[212,245,-162],[211,244,-163],[211,244,-163],[211,244,-165],[211,246,-164]],"quake":[[144,329,166],[108,199,152],[128,108,158],[87,154,142],[395,121,-33],[396,325,30],[433,446,2],[431,428,14],[396,340,17]],"atk1":[[150,198,154],[108,199,152],[373,220,-29],[416,345,15],[392,407,31],[396,340,17],[201,204,-157]],"atk2":[[150,329,166],[130,340,168],[377,427,32],[385,292,-21],[373,220,-29],[300,170,-42],[128,198,152]],"atk3":[[128,200,154],[108,199,152],[319,169,-44],[419,434,25],[434,446,4],[431,428,14],[396,340,17],[201,204,-157]],"idle":[[87,48,-157]],"hurt":[[364,269,34],[388,255,25],[388,255,25],[350,277,35]],"jump":[[113,410,158],[395,282,31],[397,141,-40],[395,121,-33],[396,325,30],[395,441,28]],"guard":[[190,418,64]]},"mechanic-m":{"run":[[177,291,80],[177,290,80],[174,288,78],[179,299,72],[184,313,65],[189,322,57],[195,330,52],[209,339,42],[236,360,30],[249,364,20],[251,366,12],[299,353,2],[314,349,0],[323,341,-20],[331,329,-30],[348,314,-52],[350,301,-62],[351,301,-62],[351,300,-60],[344,318,-45],[334,327,-35],[324,340,-15],[310,354,5],[281,360,15],[253,359,25],[241,360,35],[240,358,40],[217,349,45],[207,341,48],[203,306,68]],"idle":[[53,155,-4]],"hurt":[[200,243,-42],[163,372,70],[159,377,68],[250,400,47],[210,320,-4],[210,320,-4]],"jump":[[184,354,55],[200,273,46],[194,217,-38],[210,208,-30],[208,256,66],[184,353,55]],"atk1":[[161,252,-105,1,1,0],[296,332,-32,0.75,1,0],[342,397,84,0.6,0.95,0]],"atk2":[[266,394,157,0.5,0.85,1],[293,359,2,0.35,0.6,1],[369,347,-20,0.4,1,1]],"atk3":[[123,396,130,0.7,0.95,1],[330,246,-55,1,1,1],0,[239,353,25,0.7,0.9,0]]},"mechanic-f":{"run":[[203,299,70],[204,302,66],[204,306,52],[218,315,40],[226,319,35],[236,326,28],[238,326,32],[249,335,18],[275,335,-6],[294,331,-10],[304,325,-12],[316,321,-25],[323,316,-32],[334,310,-42],[339,310,-50],[348,301,-52],[350,300,-52],[349,301,-54],[345,301,-52],[340,304,-45],[312,319,-35],[302,326,-15],[296,327,5],[261,334,10],[236,316,22],[217,308,22],[216,303,47],[203,281,66],[191,279,70],[204,284,68]],"idle":[[70,173,-2]],"hurt":[[179,319,-18],[156,338,-38],[143,347,-42],[186,314,-17],[212,331,-2],[212,331,-2]],"jump":[[189,377,45],[166,315,-63],[190,306,-60],[205,303,-50],[191,274,-62],[189,378,45]],"atk1":[[161,311,-110,1,1,0],[275,348,-30,0.75,1,0],[316,422,82,0.6,0.95,0]],"atk2":[[256,417,155,0.5,0.85,1],[275,372,2,0.35,0.6,1],[306,329,-20,0.4,1,1]],"atk3":[[118,416,130,0.7,0.95,1],[321,283,-57,1,1,1],0,[230,370,28,0.7,0.9,0]]},"appraiser-m":{"run":[[438,324,2],[438,326,2],[438,328,2],[438,330,2],[438,330,2],[438,328,2],[438,328,3],[438,326,2],[438,324,2],[439,325,3],[438,327,2],[438,330,2],[438,334,2],[438,335,2],[439,336,3],[438,335,2],[438,333,2],[438,330,2],[438,327,2],[438,326,2]],"atk1":[[279,222,-68],[271,224,-72],[272,230,-71],[362,244,-32],[391,249,-25],[377,229,-36],[351,241,-37],[322,247,-46],[296,247,-56],[285,231,-63]],"atk2":[[340,241,-43],[310,264,-48],[304,272,-49],[380,245,-34],[393,249,-24],[376,232,-33],[339,234,-46],[307,248,-52],[291,243,-60],[285,230,-63]],"atk3":[[318,244,-48],[312,211,-65],[299,196,-75],[292,192,-80],[340,208,-57],[392,240,-34],[398,249,-30],[389,245,-29],[364,219,-40],[343,227,-42],[333,242,-48],[309,267,-48],[293,264,-60],[288,265,-65],[288,267,-66],[287,265,-67],[286,257,-67],[286,254,-67],[286,246,-66],[281,228,-67]],"idle":[[170,28,-80]],"hurt":[[317,195,-34],[151,452,139],[353,203,-81],[377,426,30]],"jump":[[375,441,28],[401,159,-60],[401,159,-60],[394,146,-67],[394,145,-67],[390,152,-63],[390,152,-63],[364,337,18],[364,337,18],[375,441,28]],"charge":[[279,223,-67]]},"appraiser-f":{"run":[[377,292,-14],[378,290,-16],[377,285,-22],[377,285,-18],[378,283,-15],[377,283,-14],[377,281,-18],[377,283,-17],[376,285,-17],[376,287,-16],[377,288,-17],[376,288,-17],[376,286,-16],[376,283,-18],[376,279,-22],[375,278,-25],[375,278,-24],[376,280,-25],[376,281,-26],[376,283,-26],[377,287,-21],[377,287,-18],[376,286,-18],[377,285,-18],[376,285,-15],[376,282,-17],[374,279,-18],[374,280,-20],[373,281,-21],[374,284,-20],[374,289,-18],[376,290,-15]],"atk1":[[270,209,-89],[261,211,-94],[261,213,-93],[360,235,-35],[381,248,-19],[368,226,-32],[349,231,-42],[318,228,-60],[286,221,-76],[276,212,-85]],"atk2":[[335,227,-52],[303,238,-67],[296,243,-70],[370,240,-33],[382,248,-18],[367,228,-30],[336,222,-52],[300,225,-69],[281,219,-80],[275,212,-85]],"atk3":[[313,225,-63],[303,200,-75],[290,189,-84],[283,186,-89],[336,202,-60],[382,239,-30],[388,250,-24],[379,244,-23],[356,217,-37],[342,218,-45],[328,227,-56],[302,240,-67],[287,244,-82],[283,249,-87],[282,253,-88],[282,251,-88],[280,244,-88],[280,240,-88],[279,231,-86],[272,214,-88]],"idle":[[190,37,-87]],"hurt":[[288,194,-62],[276,208,-26],[254,185,-69],[322,226,-68]],"jump":[[378,388,-9],[368,306,12],[368,306,12],[342,131,-75],[341,131,-75],[342,131,-75],[342,131,-75],[368,411,42],[368,410,41],[371,435,-3]],"charge":[[270,209,-89]]}};
/* 戰士鐵鎚的透視（使用者：武器每一格都要看得出角度）：揮擊時鎚頭會轉向鏡頭或轉開，不是一直側面朝人。
   每格 [寬度比, 長度比]，接在上面那張表的角度後面；蓄力時轉開、劈過頭頂最窄、打中那格完全側面（1）。男女動作同一套節奏。 */
const HAMMER_TURN={
 atk1:[[.74,.96],[.68,.94],[.66,.95],[.82,.98],[1,1],[.9,1],[.8,1]],
 atk2:[[.72,.96],[.66,.94],[.8,.97],[.9,1],[1,1],[.78,.97],[.68,.95]],
 atk3:[[.74,.96],[.66,.94],[.66,.95],[.84,.98],[1,1],[.95,1],[.86,1],[.8,1]],
 quake:[[.74,.96],[.7,.95],[.66,.94],[.66,.94],[.66,.95],[.84,.98],[1,1],[.95,1],[.88,1]],
 jump:[[.9,1],[.86,1],[.74,.96],[.7,.95],[.82,.98],[.9,1]],
 hurt:[[.84,1],[.72,.97],[.72,.97],[.86,1]]
};
for(const art of ["builder-m","builder-f"])for(const [act,turn] of Object.entries(HAMMER_TURN))turn.forEach((t,i)=>{const a=WEAPON_ANCHORS[art]?.[act]?.[i];if(a&&a.length===3)a.push(...t)});
/* 圖檔 */
const GEAR_DIR="assets/hd65/",gearDir=g=>g?.dir?"assets/"+g.dir+"/":GEAR_DIR;
function gearIcon(g){return g.icon?"assets/"+g.icon+".webp":gearDir(g)+"i-"+g.id+".webp"}
/* 預設的戰錘與法杖男女造型不同（跟原本角色圖一致），其他武器共用 */
function weaponTexture(id,sheet){return /^w-(builder|appraiser)-0$/.test(id)?id+sheet.slice(-1):id}
function weaponFile(id,sheet){return gearDir(gearById(id))+weaponTexture(id,sheet)+".webp"}
/* 惡搞武器：打法照舊，重擊時多一個字、一個聲音 */
const GAGS={paw:{say:"喵！",color:"#ffc6d2",cue:()=>playCue("gag-meow")},fish:{say:"好臭！",color:"#c8ff8a",cue:()=>playCue("gag-slap")},plunger:{say:"啵！",color:"#a8ffd0",cue:()=>playCue("gag-pop")}};
/* ===== 戰鬥場景裡的裝備效果與打寶（併入 BattleScene.prototype） ===== */
const GEAR_SCENE={
  gearSceneInit(){this.empower=null;this.phoenixUsed=false;this.meteors=[];this.drops=[];this.respawns=[];this.hitCap=null},
  tone(i,fallback){return this.arm?.g.tone?.[i]??fallback},
  addMana(n){this.mana=Math.min(100,this.mana+n)},
  heal(n,show=true){
    const got=Math.min(n,this.maxhp-this.hp);if(got<=0||this.dead)return 0;
    this.hp+=got;if(show)this.gearText("+"+got+" HP","#8ff0a4",170);this.drawHud();return got},
  /* 荊棘：被打的當下，身邊的怪也受傷 */
  thornBack(){
    const x=this.hero.x,y=this.hero.body.center.y;this.fxRing(x,y,0x9be07a,1.5);
    for(const m of this.foes())if(m?.body?.enable&&!m.isBossLetter&&!m.eliteBolt&&!m.getData("dead")&&Math.abs(m.x-x)<190&&Math.abs(m.body.center.y-y)<150)this.procHit(m,this.gear.thorn,Math.sign(m.x-x)||1)},
  /* 鳳凰羽：每張地圖／本區一次（CASTLE.on 時跨房不刷新） */
  phoenix(){
    const castleKey=typeof CASTLE!=="undefined"&&CASTLE.on&&typeof Castle!=="undefined"&&this.quest?.id;
    const used=castleKey?Castle.isPhoenixUsed(this.quest.id):this.phoenixUsed;
    if(!this.gear.revive||used||this.dead)return false;
    this.phoenixUsed=true;if(castleKey)Castle.markPhoenixUsed(this.quest.id);
    this.hp=Math.round(this.maxhp*.4*(this.gear.reviveK||1));this.invulnUntil=this.time.now+2200;
    this.fxPillar(this.hero.x,1.4);this.fxRing(this.hero.x,this.hero.body.center.y,0xffa23c,2);this.gearText("鳳凰重生！","#ffd08a",170);playCue("hero-revive");this.drawHud();return true},
  gearText(txt,color,dy=150){this.floatText(this.hero.x,this.hero.y-dy,txt,color,20)},
  /* 打中之前：武器的暴擊、強化狀態與對 Boss 護盾的上限。變身中的攻擊與武器無關。 */
  armStrike(hit){
    const arm=this.form==="人"?this.arm:null,tune=arm?.tune,plain=!hit.spell,fx=arm?.fx||"";
    if(hit.boost===undefined)hit.boost=plain&&arm&&this.empower&&this.time.now<this.empower.until?this.empower:null;
    this.hitCap={mul:plain&&tune?.cap||1,add:(plain&&tune?.capAdd?.[hit.stage]||0)+(hit.boost?.cap||0)+(plain&&fx==="frost"?1:0)};
    return {fx,plain,crit:arm&&tune?.crit||0,boost:hit.boost,mul:hit.boost?.mul||1}},
  gagHit(m){
    const kind=this.arm?.g.gag,g=GAGS[kind],now=this.time.now;if(!g||!m)return;
    g.cue();if(now-(this.gagAt||-1e9)<900)return;this.gagAt=now;
    const x=m.x,y=m.body?.center.y??m.y;this.floatText(x+this.face*26,y-64,g.say,g.color,30);
    if(kind!=="paw"||this.fxReduced)return;
    const p=this.add.graphics().setDepth(14.1).setPosition(x,y).setRotation(this.face*.35);  /* 肉球掌印 */
    p.fillStyle(0xffa9bd,.95).fillEllipse(0,12,44,34);for(const [a,b,w,h] of [[-25,-8,15,20],[-9,-22,16,22],[9,-22,16,22],[25,-8,15,20]])p.fillEllipse(a,b,w,h);
    p.setScale(1.5);this.tweens.add({targets:p,scale:1,duration:90,ease:"Quad.Out"});this.tweens.add({targets:p,alpha:0,delay:240,duration:260,onComplete:()=>p.destroy()})},
  chilled(m){return this.time.now<(m.getData("slowUntil")||0)},
  /* 武器附帶的額外傷害：不停格、不擊退，也不搶主攻擊的聲音 */
  procHit(m,mul,face){
    const buff=this.time.now<(this.knowledgeBuffUntil||0)?1.25:1;
    const dmg=Math.max(1,Math.round(this.cfg.stats.atk*this.gear.atk*this.lvMul*mul*buff*(.9+Math.random()*.2)));
    if(m===this.boss){if(!this.bossFight)this.damageBoss(dmg,face,false,"proc")}
    else this.damageMob(m,dmg,face,false,0,0,"proc")},
  /* 打中之後：各武器的特殊效果，和扣血同一刻發生 */
  armEffect(hit,landed,arm){
    const {fx,plain,boost}=arm,now=this.time.now,face=hit.face,heavy=plain&&hit.stage===2;
    if(heavy&&!hit.gagged){hit.gagged=true;this.gagHit(landed[0])}
    const alive=m=>m.active&&m.body?.enable&&!m.getData("dead");
    if(boost?.kind==="counter"&&this.empower===boost){
      this.empower=null;const heal=Math.min(Temper.extra(this,8),this.maxhp-this.hp);
      if(heal>0){this.hp+=heal;this.gearText("+"+heal+" HP","#8ff0a4");this.drawHud()}
      this.fxRing(landed[0].x,landed[0].body.center.y,0xfff0b8,1.7);
    }
    const once=hit.shared||hit; /* 回力鏢去回是兩個判定，丟一次只落一次雷 */
    if(fx==="bolt"&&(hit.quake||heavy)&&!once.bolted){
      once.bolted=true;const a=landed[0],away=m=>Math.abs(m.x-a.x);
      const near=this.foes().filter(m=>m&&m!==a&&!m.isBossLetter&&alive(m)&&away(m)<260).sort((p,q)=>away(p)-away(q)).slice(0,2);
      for(const m of near.length?near:[a]){this.fxBolt(m.x,m.body.center.y);if(alive(m))this.procHit(m,.7*(this.arm.tune?.k||1),face)}
    }else if(fx==="frost"&&plain){
      for(const m of landed){m.setData("slowUntil",now+2500*(this.arm.tune?.k||1));
        this.fxBurst(m.x,m.body.center.y,{n:8,speed:[40,170],grav:260,colors:[0xffffff,0xc4f2ff,0x7fd0ff],ttl:[260,520],scale:1.1})}
    }else if(fx==="poison"&&plain){
      for(const m of landed){const p=m.getData("poison"),live=p&&now<p.until;
        m.setData("poison",{n:Math.min(3,(live?p.n:0)+1),until:now+4000,next:live?p.next:now+1000,venom:this.arm?.tune?.venom})}
    }else if(fx==="cleave"&&heavy&&!hit.refund){hit.refund=true;this.addMana(Temper.extra(this,4))}
    else if(fx==="leech"&&plain){
      const got=Math.min(18-(hit.leeched||0),6*landed.length);hit.leeched=(hit.leeched||0)+got;
      if(got>0){const more=Temper.extra(this,got);this.addMana(more);this.gearText("+"+more+" MP","#a8ffd0");for(const m of landed.slice(0,3))this.fxDrain(m.x,m.body.center.y)}
    }else if(fx==="vamp"&&plain){
      const got=Math.min((heavy?4:2)-(hit.drunk||0),(heavy?3:1)*landed.length);
      if(got>0&&this.heal(Temper.extra(this,got))){hit.drunk=(hit.drunk||0)+got;for(const m of landed.slice(0,2))this.fxDrain(m.x,m.body.center.y)}
    }else if(fx==="chain"&&hit.impact==="throwBack"){
      for(const m of landed){
        if(m===this.boss){this.addMana(Temper.extra(this,10));continue}
        if(!alive(m))continue;
        m.setData("lockUntil",now+600*(this.arm.tune?.k||1));m.setVelocityX(0);
        this.tweens.add({targets:m,x:this.pullX(m,this.hero.x+face*78),duration:130,ease:"Quad.Out",onComplete:()=>m.body&&m.setVelocityX(0)});
      }
    }else if(fx==="meteor"&&heavy&&!hit.meteor&&this.mana>=10){
      hit.meteor=true;this.mana-=10;const m=landed[0];
      this.meteors.push({x:m.x,y:m.body.center.y,face,born:now,at:now+400,g:this.add.graphics().setDepth(12.6).setBlendMode(Phaser.BlendModes.ADD)});
    }},
  /* 拉過來的落點：不出場地、不穿過柵欄，也不會把怪拉到斷橋上方 */
  pullX(m,x){
    x=this.fenceClamp(m.x,Phaser.Math.Clamp(x,(this.worldL||0)+40,this.worldW-40),m.body.bottom);
    const [a,b]=DEMO.bridgeGap;return !this.openField&&x>a-30&&x<b+30?m.x<(a+b)/2?a-30:b+30:x},
  /* 強化狀態：counter＝擋下攻擊後的下一擊；phantom＝閃過攻擊或瞬殺後的一小段時間 */
  empowerUp(kind){
    const now=this.time.now,fresh=!this.empower||now>=this.empower.until;
    const k=this.arm?.tune?.k||1;
    this.empower=kind==="counter"?{kind,until:now+3000,mul:1+.8*k,cap:5}:{kind,until:now+2500*k,mul:1,cap:0};
    if(kind==="counter")this.addMana(12);
    if(fresh){this.gearText(kind==="counter"?"反擊就緒！":"看破！",kind==="counter"?"#fff0b8":"#d6a8ff");
      this.fxRing(this.hero.x,this.hero.body.center.y,this.tone(1),1.2)}},
  gearUpdate(time){
    const w=this.heroWeapon;
    if(this.empower&&time>=this.empower.until)this.empower=null;
    if(this.empower&&w?.visible&&!this.fxReduced&&time-(this.empowerSpark||0)>70){
      this.empowerSpark=time;
      this.fxBurst(w.x,w.y,{n:2,speed:[10,70],grav:-90,colors:[0xffffff,this.tone(1)],ttl:[240,460],scale:1.2});
    }
    const fighting=!this.bossFight||this.bossFight.phase==="break";
    for(const m of this.foes()){
      const p=m?.getData?.("poison");if(!p)continue;
      if(time>=p.until||!m.body?.enable||m.getData("dead")||m===this.boss&&!fighting){m.setData("poison",null);continue}
      if(!this.fxReduced&&time-(p.puff||0)>150){p.puff=time;
        this.fxBurst(m.x+Phaser.Math.Between(-16,16),m.body.center.y,{n:p.n,dir:-Math.PI/2,spread:1,speed:[20,70],grav:-60,colors:[0xb6ff7a,0x4c9a3a],ttl:[380,680],scale:1.1})}
      if(time<p.next)continue;
      p.next+=1000;
      if(m===this.boss&&this.bossFight)this.bossFight.drainShield(2);
      else this.poisonHit(m,Math.round((p.venom||6)*p.n*this.lvMul));
    }
    if(this.meteors.length)this.meteors=this.meteors.filter(t=>this.stepMeteor(t,time,fighting));
    if(this.drops.length)this.drops=this.drops.filter(d=>this.stepDrop(d,time));
    const v=this.cameras.main.worldView;
    if(this.respawns.length&&v.width)this.respawns=this.respawns.filter(r=>{
      if(time<r.at||r.home>v.left-80&&r.home<v.right+80)return true; /* 只在畫面外補，不會在眼前冒出來 */
      this.spawnMobs([[r.home,r.kind,false,r.opt]]); /* 菁英怪只在換地圖回來時重新出現 */
      const m=this.mobs.getChildren().at(-1);m.setAlpha(0);this.tweens.add({targets:m,alpha:1,duration:500});
      this.fxSmoke(r.home,m.y+10,.9);return false})},
  poisonHit(m,dmg){const f=Math.sign(m.x-this.hero.x)||1;m===this.boss?this.damageBoss(dmg,f,false,"proc"):this.damageMob(m,dmg,f,false,0,0,"proc")},
  stepMeteor(t,time,fighting){
    if(!fighting){this.dropMeteor(t);return false}
    const p=Math.min(1,(time-t.born)/(t.at-t.born)),e=p*p,x=t.x-t.face*150*(1-e),y=t.y-380*(1-e),[dark,light]=[this.tone(0,0x8f4dff),this.tone(1,0xffffff)];
    t.g.clear();
    if(p<1){
      const ux=-t.face*.367,uy=-.93,L=70+110*p; /* 彗尾沿著落下的方向往回拖，越後面越細 */
      for(const [w,c,a,len] of [[30,dark,.4,1],[18,light,.5,.8],[7,0xffffff,.85,.55]])
        for(let i=0;i<8;i++){const q=i/8,u=(i+1)/8,b=w*(1-q),d=w*(1-u),l=L*len;
          t.g.fillStyle(c,a*(1-q)).fillPoints([{x:x+ux*l*q-uy*b,y:y+uy*l*q+ux*b},{x:x+ux*l*u-uy*d,y:y+uy*l*u+ux*d},{x:x+ux*l*u+uy*d,y:y+uy*l*u-ux*d},{x:x+ux*l*q+uy*b,y:y+uy*l*q-ux*b}],true)}
      const orb="fx-orb"+(this.magicSkin||"");
      if(this.textures.exists(orb))(t.star??=this.add.image(x,y,orb).setDepth(12.7).setBlendMode(Phaser.BlendModes.ADD)).setPosition(x,y).setDisplaySize(150+50*p,150+50*p).setRotation(this.fxReduced?0:p*5);
      t.g.lineStyle(2.5,light,.8*p).strokeEllipse(t.x,Math.min(GROUND_Y,t.y+46),190*(1.3-.3*p),34);
      return true}
    this.dropMeteor(t);this.fxMagicHit(t.x,t.y,t.face,2,null);this.fxShake(180,.006);playSfx("hit",{src:"magic",stage:2});
    for(const m of this.foes()){
      if(!m?.body?.enable||m.isBossLetter||m.getData("dead")||Math.hypot(Math.max(m.body.left-t.x,0,t.x-m.body.right),Math.max(m.body.top-t.y,0,t.y-m.body.bottom))>120)continue;
      if(m===this.boss&&this.bossFight){this.meleeStage=0;this.hitCap=null;this.bossFight.hitShield(3,t.face,false,"proc")}
      else this.procHit(m,this.arm.tune?.k||1,t.face);
    }
    return false},
  dropMeteor(t){t.g.destroy();t.star?.destroy()},
  fxBolt(x,y){
    const g=this.add.graphics().setDepth(14.2).setBlendMode(Phaser.BlendModes.ADD),top=y-330,n=9,pts=[{x:x+Phaser.Math.Between(-50,50),y:top}];
    for(let i=1;i<n;i++)pts.push({x:x+Phaser.Math.Between(-24,24)*(1-i/n*.5),y:top+(y-top)*i/n});
    pts.push({x,y});
    const line=(w,c,a,list)=>g.lineStyle(w,c,a).strokePoints(list,false);
    line(15,this.tone(0,0x3a6fd8),.45,pts);line(6,this.tone(1,0x8fd8ff),.9,pts);line(2.4,0xffffff,1,pts);
    for(const i of [3,6]){const a=pts[i],d=i%2?1:-1;line(3,this.tone(1,0x8fd8ff),.8,[a,{x:a.x+d*26,y:a.y+20},{x:a.x+d*38,y:a.y+52}])}
    this.tweens.add({targets:g,alpha:0,delay:50,duration:170,onComplete:()=>g.destroy()});
    this.fxSpark(x,y,1.1,this.tone(1,0x8fd8ff),.8)},
  /* 吸魔：光點從怪身上飛回法杖 */
  fxDrain(x,y){
    if(this.fxReduced)return;
    for(let i=0;i<4;i++){
      const o=this.add.image(x+Phaser.Math.Between(-18,18),y+Phaser.Math.Between(-22,22),"dress-glow").setDepth(13).setBlendMode(Phaser.BlendModes.ADD).setTint(this.tone(1)).setScale(.42),sx=o.x,sy=o.y,bend=Phaser.Math.Between(-70,-20);
      this.tweens.addCounter({from:0,to:1,delay:i*45,duration:330,ease:"Quad.In",onUpdate:t=>{const k=t.getValue();
        o.setPosition(sx+(this.hero.x-sx)*k,sy+(this.hero.y-90-sy)*k+bend*Math.sin(Math.PI*k)).setScale(.42-.2*k)},onComplete:()=>o.destroy()})}},
  /* 法球、晶石與爆光換成這把杖的顏色：依明暗重新上色，只做目前拿的這一把 */
  toneMagic(){
    if(this.cfg.jobKey!=="appraiser")return;
    const tone=this.arm.g.tone,id=tone?"-"+this.arm.g.id:"";
    if(this.magicSkin===id)return;
    if(this.magicSkin){const old=["fx-orb","fx-shard","fx-magic-hit"].map(k=>k+this.magicSkin);
      for(const o of this.children.list.slice())if(old.includes(o.texture?.key))o.destroy()} /* 還沒散掉的爆光先收掉，貼圖才能釋放 */
    if(this.magicSkin)for(const k of ["fx-orb","fx-shard","fx-magic-hit"]){this.anims.remove(k+this.magicSkin+"-play");this.dropTexture(k+this.magicSkin)}
    this.magicSkin="";
    if(!tone||!["fx-orb","fx-shard","fx-magic-hit"].every(k=>this.textures.exists(k)))return;
    if(this.quest?.key&&typeof Castle!=="undefined"&&Castle.pruneBeforeLoad)Castle.pruneBeforeLoad(this,this.quest.key,this.quest.key);
    const rgb=c=>[c>>16&255,c>>8&255,c&255],[lo,hi]=tone.map(rgb);
    for(const k of ["fx-orb","fx-shard","fx-magic-hit"]){
      const src=this.textures.get(k).getSourceImage(),c=document.createElement("canvas");c.width=src.width;c.height=src.height;
      const x=c.getContext("2d",{willReadFrequently:true});x.drawImage(src,0,0);const im=x.getImageData(0,0,c.width,c.height),d=im.data;
      for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;
        const mx=Math.max(d[i],d[i+1],d[i+2]),t=mx?Math.min(d[i],d[i+1],d[i+2])/mx:0,v=mx/255;
        for(let j=0;j<3;j++){const a=t<.5?lo[j]+(hi[j]-lo[j])*t*2:hi[j]+(255-hi[j])*(t*2-1);d[i+j]=a*v}}
      x.putImageData(im,0,0);const tex=this.textures.addCanvas(k+id,c);
      if(k==="fx-magic-hit"){for(let f=0;f<4;f++)tex.add(f,0,f*384,0,384,384);
        this.anims.create({key:k+id+"-play",frames:[0,1,2,3].map(f=>({key:k+id,frame:f})),frameRate:21,repeat:0})}
    }
    this.magicSkin=id},
  /* ---- 打寶：擊倒當下就收進存檔，地上的光只是演出，走掉或關掉也不會弄丟 ---- */
  dropLoot(x,y,opts){
    if(this.tutorial||this.bossFight)return;
    const g=rollLoot(S.loot,{job:S.job,luck:this.gear.luck,...opts});
    if(g)this.spawnDrop(gainLoot(S.loot,g),x,y);
    if(g)save(true);else save()},
  spawnDrop(got,x,y){
    const {g}=got,key="i-"+g.id,color=GEAR_RARE[g.rare].hex,add=Phaser.BlendModes.ADD,[a,b]=DEMO.bridgeGap;
    x=Phaser.Math.Clamp(x,(this.worldL||0)+50,this.worldW-50);
    if(!this.openField&&x>a-40&&x<b+40)x=x<(a+b)/2?a-40:b+40;
    const ledge=this.ledges.find(p=>x>p.x1&&x<p.x2&&y<=p.top+4),beam=this.add.image(x,y,"dress-glow").setBlendMode(add).setTint(color).setDepth(8.6).setVisible(false);
    this.drops.push({...got,x,y,vx:Phaser.Math.Between(-40,40),vy:-380,floor:(ledge?ledge.top:GROUND_Y)-24,born:this.time.now,last:this.time.now,color,beam,
      glow:this.add.image(x,y,"dress-glow").setBlendMode(add).setTint(color).setDepth(10.4).setScale(1.5),
      img:this.add.image(x,y,this.textures.exists(key)?key:"dress-glow").setDepth(10.5).setDisplaySize(46,46)});
    const drop=this.drops.at(-1);
    if(!this.textures.exists(key))this.loadSceneImage(key,gearIcon(g)).then(ok=>{
      if(ok&&drop.img.active)drop.img.setTexture(key).setDisplaySize(46,46);
    });
    if(g.rare>=2)playCue(g.rare===3?"loot-legend":"loot-rare");else playCue("loot-get",0.9)}, /* 稀有以上一落地就聽得出來 */
  stepDrop(d,time){
    const dt=Math.min(50,time-d.last)/1000,age=time-d.born,h=this.hero;d.last=time;
    if(!d.rest){d.vy+=1300*dt;d.y+=d.vy*dt;d.x+=d.vx*dt;
      if(d.y>=d.floor){d.y=d.floor;if(d.vy>140){d.vy*=-.42;d.vx*=.5}else d.rest=true}}
    const home=age>4500,hx=h.x,hy=h.y-60; /* 沒去撿也會自己飛過來 */
    if(home){d.rest=true;const k=1-Math.exp(-dt*7);d.x+=(hx-d.x)*k;d.y+=(hy-d.y)*k}
    const bob=d.rest&&!home&&!this.fxReduced?Math.sin(time/260)*4:0,pulse=this.fxReduced?1:1+.12*Math.sin(time/170);
    d.img.setPosition(d.x,d.y+bob);d.glow.setPosition(d.x,d.y+bob).setScale((1.2+.25*d.g.rare)*pulse).setAlpha(.8);
    d.beam.setVisible(d.rest&&!home&&d.g.rare>=2).setPosition(d.x,d.y-70).setScale(.5+.12*d.g.rare,4.2).setAlpha(.5*pulse);
    if(age<(d.hold||350)||Math.abs(d.x-hx)>56||Math.abs(d.y-hy)>120)return true;
    d.img.destroy();d.glow.destroy();d.beam.destroy();this.takeDrop(d);return false},
  takeDrop({g,scraps,color}){
    const rare=GEAR_RARE[g.rare];
    const now=this.time.now,row=now-(this.lootAt||-1e9)<1400?(this.lootRow+1)%4:0;this.lootAt=now;this.lootRow=row; /* 一次撿好幾件時往上疊，不蓋字 */
    this.floatText(this.hero.x,this.hero.y-176-row*34,scraps?g.name+"　碎片 +"+scraps:rare.name+"・"+g.name,rare.color,22,false,"rgba(10,12,28,.88)");
    this.fxBurst(this.hero.x,this.hero.y-60,{n:14,dir:-Math.PI/2,spread:2.4,speed:[60,220],grav:120,colors:[0xffffff,color],ttl:[360,700],scale:1.1});
    if(g.rare===3&&!scraps)this.fxPillar(this.hero.x,1);
    if(!(g.rare===3&&!scraps&&typeof musicJingle==="function"&&musicJingle("legend")))playCue("loot-get",1.1);
    if(scraps)return;
    setMsg("撿到"+rare.name+"裝備「"+g.name+"」"+(g.job&&g.job!==S.job?"（"+JOBS[g.job].name+"用的）":"")+"！到「裝備」換上看看。");
    refreshChar()}
};
