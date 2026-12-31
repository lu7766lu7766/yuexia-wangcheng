/* castle-grid.js — v93 大地圖格子（docs/v93/逐對改造表.md 的 D 段）。只放格子、分區範圍和「還沒改好的舊開口」清單。
   載入順序：各區註冊完之後、castle-map.js 之前。 */
(()=>{
  /* 房間代號: [x, y, 寬, 高]（寬高不寫就是 1） */
  const GRID={
    "cloud-pier":[-16,2,2,1],bridge:[-14,2,2,1],rampart:[-12,2,2,1],"court-rest":[-6,3],court:[-10,2,6,1],
    belfry1:[-10,1],clockhall:[-9,1],belfry3:[-8,1],tower1:[-7,1],rooftops:[-6,1],tower3:[-5,1],belfry2:[-9,0,2,1],tower2:[-6,0,2,1],
    water1:[-9,3,1,2],catacomb:[-8,4],water2:[-8,3,2,1],water3:[-7,4,2,1],
    engine1:[-4,2],engine2:[-3,2],engine3:[-2,2],square:[-4,0,3,2],
    "trunk-west":[-1,-2,1,3],"trunk-hall":[0,0,3,1],"trunk-east":[3,0],"trunk-upper":[0,-1,4,1],rest:[2,1],"trial-field":[3,1],
    "hall-1":[-1,1,2,3],"hall-2":[1,3],"hall-r1":[2,3,2,1],"hall-3":[4,3],"hall-4":[5,3],"hall-5":[6,3],"hall-r2":[3,2,4,1],
    "hall-6":[6,4],"hall-7":[5,4],"hall-8":[3,4,2,1],"hall-9":[0,4,3,1],"hall-10":[7,4],"hall-r3":[4,5,2,1],"hall-r4":[3,5],
    "map-1":[4,0],"map-2":[5,0],"map-r1":[6,0,2,1],"map-r2":[7,-1,4,1],"map-3":[8,0],"map-4":[9,0],"map-5":[10,0],"map-6":[10,1],"map-7":[9,1],"map-8":[7,1,2,1],"map-9":[4,1,3,1],"map-10":[11,1],"map-r3":[8,2,3,1],"map-r4":[7,2],
    /* v95 分揀室三層（拆掉電梯）：第一層 1、2、r1、3、4、5；廢信坑兩格高，上面接密室、共用帶、廢件輸送道；總分揀台在最上排，蒸汽長廊在它下面 */
    "sort-1":[-2,-3,1,3],"sort-2":[-3,-1],"sort-r1":[-5,-1,2,1],"sort-3":[-6,-1],"sort-4":[-7,-1],"sort-5":[-9,-1,2,1],"sort-6":[-13,-2,4,2],
    "sort-10":[-13,-3],"sort-7":[-12,-4,1,2],"sort-r3":[-11,-3,3,1],"sort-r4":[-9,-2],"sort-r2":[-8,-3,4,2],"sort-8":[-11,-4,4,1],"sort-9":[-7,-4,6,1],
    "reply-1":[1,-2],"reply-2":[2,-2],"reply-r1":[3,-2,2,1],"reply-3":[5,-2],"reply-r2":[3,-3,2,1],"reply-4":[5,-4,1,2],"reply-5":[4,-4],"reply-6":[2,-4,2,1],"reply-10":[1,-4],
    "reply-r4":[0,-4],"reply-r3":[0,-5,3,1],"reply-7":[3,-5],"reply-8":[4,-5,2,1],"reply-9":[6,-5],
    "stack-1":[-1,7],"stack-2":[-2,7],"stack-3":[-2,8],"stack-4":[-3,8],"stack-5":[-5,8,2,1],"stack-6":[-5,9,2,1],"stack-7":[-3,9],"stack-8":[-2,9,2,1],"stack-9":[0,9],"stack-10":[-5,7],
    "frames-1":[3,7],"frames-2":[4,7],"frames-3":[5,7],"frames-4":[6,7],"frames-5":[7,7],"frames-6":[8,7],"frames-7":[8,6,2,1],"frames-8":[10,6,2,1],"frames-9":[10,5],"frames-10":[3,6],
    "stack-r1":[-4,7,2,1],"stack-r2":[-4,10,5,1],"frames-r1":[4,6,4,1],"frames-r2":[9,7,3,1],"giant-r1":[3,9,4,1],"giant-r2":[9,9,3,1],
    "giant-1":[2,8],"giant-2":[3,8],"giant-3":[4,8],"giant-4":[5,8],"giant-5":[6,8],"giant-6":[7,8,3,1],"giant-10":[10,8],"giant-7":[7,9],"giant-8":[8,9],"giant-9":[8,10],
    "ch1-lift":[1,6],"ch1-fork":[0,7,3,1],"ch1-rest":[-1,8,2,1],"ch1-ante":[1,8],"ch1-boss":[1,9]
  };
  const BOUNDS={
    "cloud-pier":{x1:-16,x2:-15,y1:2,y2:2},
    "pro-01":{x1:-14,x2:-2,y1:0,y2:4},
    trunk:{x1:-1,x2:3,y1:-2,y2:1},
    "pro-02":{x1:-1,x2:7,y1:1,y2:5},
    "pro-03":{x1:4,x2:11,y1:-1,y2:2},
    "pro-04":{x1:-14,x2:-2,y1:-5,y2:-1},
    "pro-05":{x1:0,x2:6,y1:-5,y2:-2},
    ch1:{x1:-5,x2:11,y1:6,y2:11}
  };
  for(const [key,[x,y,w=1,h=1]] of Object.entries(GRID)){
    const r=Castle.roomDef(key);
    if(r)r.grid={x,y,w,h};
  }
  for(const [id,b] of Object.entries(BOUNDS)){
    CASTLE.bounds[id]=b;
    const z=Castle.zone(id);if(z)z.bounds=b;
  }
  /* 格子搬了、出口還沒改成缺口或升降籠的舊開口（"分區/房間.開口代號"）。改好一條就刪一條；整合完必須是空的 */
  Castle.pending=[];
})();
