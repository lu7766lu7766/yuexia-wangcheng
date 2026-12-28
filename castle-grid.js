/* castle-grid.js — v93 大地圖格子（docs/v93/逐對改造表.md 的 D 段）。只放格子、分區範圍和「還沒改好的舊開口」清單。
   載入順序：各區註冊完之後、castle-map.js 之前。 */
(()=>{
  /* 房間代號: [x, y, 寬, 高]（寬高不寫就是 1） */
  const GRID={
    "cloud-pier":[-14,2,2,1],bridge:[-12,2,2,1],court:[-10,2,6,1],
    belfry1:[-10,1],belfry2:[-9,1],belfry3:[-8,1],tower1:[-7,1],tower2:[-6,1],tower3:[-5,1],
    water1:[-10,3,2,1],water2:[-8,3,2,1],water3:[-6,3,2,1],
    engine1:[-4,2],engine2:[-3,2],engine3:[-2,2],square:[-2,0,1,2],
    "trunk-west":[-1,-2,1,3],"trunk-hall":[0,0,3,1],"trunk-east":[3,0],"trunk-upper":[0,-1,4,1],rest:[1,1],"trial-field":[2,1],
    "hall-1":[-1,1,2,2],"hall-2":[1,2],"hall-3":[2,2],"hall-4":[3,2],"hall-5":[4,2],"hall-6":[4,3],"hall-7":[3,3],"hall-8":[1,3,2,1],"hall-9":[0,3],"hall-10":[5,3],
    "map-1":[4,0],"map-2":[5,0],"map-3":[6,0],"map-4":[7,0],"map-5":[8,0],"map-6":[8,1],"map-7":[7,1],"map-8":[5,1,2,1],"map-9":[4,1],"map-10":[9,1],
    "sort-1":[-2,-1],"sort-2":[-3,-1],"sort-3":[-4,-1],"sort-4":[-5,-1],"sort-5":[-7,-1,2,1],"sort-6":[-9,-1,2,1],
    "sort-10":[-9,-2],"sort-7":[-8,-2,2,1],"sort-8":[-6,-2,2,1],"sort-9":[-4,-2,3,1],
    "reply-1":[0,-2],"reply-2":[1,-2],"reply-3":[2,-2],"reply-4":[2,-3],"reply-5":[1,-3],"reply-6":[0,-3],"reply-7":[0,-4],"reply-8":[1,-4,2,1],"reply-9":[2,-5],"reply-10":[-1,-3],
    "stack-1":[-1,5],"stack-2":[-2,5],"stack-3":[-2,6],"stack-4":[-3,6],"stack-5":[-4,6],"stack-6":[-4,7],"stack-7":[-3,7],"stack-8":[-2,7],"stack-9":[-1,7],"stack-10":[-4,5],
    "frames-1":[3,5],"frames-2":[4,5],"frames-3":[5,5],"frames-4":[6,5],"frames-5":[7,5],"frames-6":[8,5],"frames-7":[8,4,2,1],"frames-8":[10,4,2,1],"frames-9":[10,3],"frames-10":[3,4],
    "giant-1":[2,6],"giant-2":[3,6],"giant-3":[4,6],"giant-4":[5,6],"giant-5":[6,6],"giant-6":[7,6],"giant-10":[8,6],"giant-7":[7,7],"giant-8":[8,7],"giant-9":[8,8],
    "ch1-lift":[1,4],"ch1-fork":[0,5,3,1],"ch1-rest":[0,6],"ch1-ante":[1,6],"ch1-boss":[1,7]
  };
  const BOUNDS={
    "cloud-pier":{x1:-14,x2:-13,y1:2,y2:2},
    "pro-01":{x1:-12,x2:-2,y1:0,y2:3},
    trunk:{x1:-1,x2:3,y1:-2,y2:1},
    "pro-02":{x1:-1,x2:5,y1:1,y2:3},
    "pro-03":{x1:4,x2:9,y1:0,y2:1},
    "pro-04":{x1:-9,x2:-2,y1:-2,y2:-1},
    "pro-05":{x1:-1,x2:2,y1:-5,y2:-2},
    ch1:{x1:-4,x2:8,y1:4,y2:9}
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
  Castle.pending=[
    /* 分揀室下排改成向西走（工包：分揀室） */
    "pro-04/sort-1.to-2",
    "pro-04/sort-2.to-1",
    "pro-04/sort-2.to-3",
    "pro-04/sort-3.to-2",
    "pro-04/sort-3.to-4",
    "pro-04/sort-4.to-3",
    "pro-04/sort-4.to-5",
    "pro-04/sort-5.to-4",
    "pro-04/sort-5.to-6",
    "pro-04/sort-6.to-5"
  ];
})();
