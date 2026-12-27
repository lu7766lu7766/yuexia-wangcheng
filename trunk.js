"use strict";
/* v84 中央主幹（獨立分區檔，示範新區自行註冊房間、配樂、小地圖與開口）。
   C 節範圍：x ∈ [-1, 2], y ∈ [-1, 2]。正式內容由丙接手補完，這裡先放四間空房、歇腳間與月光試煉場佔位，
   證明可以從城門（守衛廳）跨區走到主幹，再走回城門。 */
(function registerTrunk(){
  if(typeof Castle==="undefined"||typeof ZONES==="undefined")return;
  const TRUNK_BG="t-bg-hall";
  const TRUNK_TEX={[TRUNK_BG]:"assets/hd12/corridor-mid.webp"};
  const TRUNK_MAP={
    "trunk-west":[0,1],"trunk-hall":[1,1],"trunk-east":[2,1],"trunk-upper":[1.5,0],"rest":[1,2],"trial-field":[2,2]
  };
  const TRUNK_LINKS=[
    ["trunk-west","trunk-hall"],["trunk-hall","trunk-east"],["trunk-east","trunk-upper"],
    ["trunk-upper","trunk-west"],["trunk-hall","rest"],["trunk-hall","trial-field"]
  ];
  const TRUNK_NAMES={
    "trunk-hall":"底層大廳","trunk-east":"東翼樓梯","trunk-upper":"上層迴廊",
    "trunk-west":"西翼豎井","rest":"歇腳間","trial-field":"月光試煉場"
  };

  Object.assign(ZONES.rooms,{
    "trunk-hall":{name:"底層大廳",node:"trunk-hall",width:1170,bg:TRUNK_BG,ledge:"stone",gaps:[],platforms:[],bgm:"explore",
      goal:"目標：沿主幹探索各區",intro:"這裡是雲城中央主幹。左右與上方各有通道。",hints:[],
      things:[
        {type:"door",id:"restDoor",x:585,to:"rest",label:"歇腳間"},
        {type:"door",id:"trialDoor",x:780,to:"trial-field",at:"fromHall",label:"月光試煉場"}]},
    "trunk-east":{name:"東翼樓梯",node:"trunk-east",width:1170,bg:TRUNK_BG,ledge:"stone",gaps:[],platforms:[{x1:520,x2:760,top:340}],bgm:"explore",
      goal:"目標：往東或往上探索",intro:"東翼樓梯往上通到上層迴廊，往左回到大廳。",hints:[],
      things:[]},
    "trunk-upper":{name:"上層迴廊",node:"trunk-upper",width:1170,bg:TRUNK_BG,ledge:"stone",gaps:[],platforms:[],bgm:"explore",
      goal:"目標：沿迴廊俯瞰主幹",intro:"上層迴廊連通西翼豎井與東翼樓梯。",hints:[],
      things:[]},
    "trunk-west":{name:"西翼豎井",node:"trunk-west",width:1170,bg:TRUNK_BG,ledge:"stone",gaps:[],platforms:[{x1:420,x2:640,top:340}],bgm:"explore",
      goal:"目標：往左可回城門守衛廳",intro:"西翼豎井。往左回到城門，往右進底層大廳，往上可到迴廊。",hints:[],
      things:[]},
    "trial-field":{name:"月光試煉場",node:"trial-field",width:1170,bg:TRUNK_BG,ledge:"stone",gaps:[],platforms:[],bgm:"explore",
      goal:"目標：試煉場佔位（由丙補完）",intro:"月光試煉場，沿用原碎片識別碼。",hints:[],
      things:[{type:"door",id:"fromHall",x:120,to:"trunk-hall",at:"trialDoor",label:"回底層大廳"}]}
  });

  Castle.registerZone("trunk",{
    name:"中央主幹",prefix:"主幹",chapter:"pro",stageId:"hall",gateKey:"",legacyDefaultOpen:true,built:true,
    start:"trunk-hall",fallback:"trunk-hall",bgm:"explore",
    restRooms:["rest","trunk-rest"],echoes:["echo-trunk"],
    textures:TRUNK_TEX,
    map:TRUNK_MAP,links:TRUNK_LINKS,names:TRUNK_NAMES,
    rooms:{
      "trunk-hall":{name:"底層大廳",kind:"trunk",grid:{x:0,y:0,w:2,h:1},bg:TRUNK_BG,ledge:"stone",bgm:"explore",width:1170},
      "trunk-east":{name:"東翼樓梯",kind:"trunk",grid:{x:2,y:0,w:1,h:1},bg:TRUNK_BG,ledge:"stone",bgm:"explore",width:1170},
      "trunk-upper":{name:"上層迴廊",kind:"trunk",grid:{x:0,y:-1,w:3,h:1},bg:TRUNK_BG,ledge:"stone",bgm:"explore",width:1170,restId:"trunk-rest",echoId:"echo-trunk"},
      "trunk-west":{name:"西翼豎井",kind:"trunk",grid:{x:-1,y:-1,w:1,h:3},bg:TRUNK_BG,ledge:"stone",bgm:"explore",width:1170},
      "rest":{name:"歇腳間",kind:"rest",grid:{x:0,y:1,w:1,h:1},width:1170,restId:"rest-hall"},
      "trial-field":{name:"月光試煉場",kind:"trunk",grid:{x:1,y:1,w:1,h:1},bg:TRUNK_BG,ledge:"stone",bgm:"explore",width:1170}
    },
    openings:{
      "trunk-west":[
        {id:"to-square",dir:"left",to:"square",at:"edge-trunk",toX:1080,toY:GROUND_Y},
        {id:"to-hall",dir:"right",to:"trunk-hall",at:"from-west"},
        {id:"to-upper",dir:"right",to:"trunk-upper",at:"from-west",kind:"shaft",x:530,y:340,w:110,toX:120,toY:GROUND_Y}
      ],
      "trunk-hall":[
        {id:"from-west",dir:"left",to:"trunk-west",at:"to-hall"},
        {id:"to-east",dir:"right",to:"trunk-east",at:"from-hall"},
        {id:"to-rest",dir:"down",to:"rest",at:"exit",kind:"door"},
        {id:"to-trial",dir:"down",to:"trial-field",at:"fromHall",kind:"door"}
      ],
      "trunk-east":[
        {id:"from-hall",dir:"left",to:"trunk-hall",at:"to-east"},
        {id:"to-upper",dir:"up",to:"trunk-upper",at:"from-east",kind:"stair",x:640,y:340,w:110}
      ],
      "trunk-upper":[
        {id:"from-west",dir:"left",to:"trunk-west",at:"to-upper",kind:"shaft",x:120,y:GROUND_Y,w:110},
        {id:"from-east",dir:"down",to:"trunk-east",at:"to-upper",kind:"stair",x:1020,y:GROUND_Y,w:110}
      ],
      "rest":[
        {id:"exit",dir:"up",to:"trunk-hall",at:"to-rest",kind:"door"}
      ],
      "trial-field":[
        {id:"fromHall",dir:"up",to:"trunk-hall",at:"to-trial",kind:"door"}
      ]
    }
  });
})();
