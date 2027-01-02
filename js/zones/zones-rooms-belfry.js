/* 城門・鐘樓三房的房間資料：放信鳥去問，等牠把回信帶回來，台階才伸出來（2027-01-02 取代敲鐘搭升降台）。
   一、一隻鳥：學會「放出去、留下來等」。二、一近一遠兩隻：先放遠的，不用等兩次。三、一隻接一隻，第二隻飛得遠、等得久。
   零件在 js/puzzles/bird-post.js、bird-mail.js；出口與支線的改接在 js/fields/zone-city-run.js。 */
"use strict";

/* 載入順序在 bird-mail.js 前面：石階等房間蓋的時候才去問收信零件 */
const belfryStep=(x1,x2,top,post)=>({x1,x2,top,mat:"brass",post,when:room=>!!room.things.find(t=>t.type==="bird-mail")?.stepOut(post)});

Object.assign(ZONES.rooms,{
  /* ---------- 鐘樓一：一隻信鳥 ---------- */
  belfry1:{name:"鐘樓・鐘梯",node:"belfry",width:1170,bg:"z-bg-belfry",ledge:"brass",gaps:[],platforms:[{x1:222,x2:322,top:345},{x1:662,x2:1170,top:285}],
    steps:[belfryStep(530,650,378,"post")],solve:"belfry1",show:"post",foes:["raven"],
    goal:"目標：放出信鳥，等牠把回信帶回來",doneGoal:"目標：走進下一間",
    intro:"上層太高，跳不上去。鳥架上有一隻信鳥，高處有一扇窗。",doneText:"回信到了！石階伸出來，可以往上走了。",
    hints:[{at:40,text:"鳥架上的信鳥在等人。放牠出去看看。",glow:"post"},
      {at:80,text:"信鳥飛去窗口問，再把回信帶回來。你要在鳥架旁邊收。",glow:"post"},
      {at:120,text:"站在兩盞小燈中間等。烏鴉來搶信，就打退牠們。",glow:"post",demo:"post"}],
    things:[
      {type:"door",id:"back",x:90,to:"court",at:"belfry",label:"回前庭"},
      {type:"lamp",id:"lamp",x:1040},
      {type:"chest",id:"belfry-chest",x:272,base:345},
      {type:"bird-mail",id:"mail",flag:"belfry1"},
      {type:"bird-post",id:"post",x:420,gate:"mail",r:120,window:{x:760,y:140},stay:1.6,tone:"white",crows:[[640,"raven"]]},
      zoneNext(862,"belfry2","belfry1",{base:285,needMsg:"門還鎖著：要等信鳥把回信帶回來。"})]},
  /* ---------- 鐘樓二：一近一遠 ---------- */
  belfry2:{name:"鐘樓・雙信窗",node:"belfry",width:1170,bg:"z-bg-belfry",ledge:"brass",gaps:[],platforms:[{x1:150,x2:250,top:235},{x1:610,x2:1170,top:212}],
    steps:[belfryStep(400,520,384,"near"),belfryStep(285,385,298,"near"),belfryStep(500,600,298,"far")],solve:"belfry2",show:"far",foes:["raven"],
    goal:"目標：收到兩封回信",doneGoal:"目標：走進下一間",
    intro:"兩座鳥架，兩扇窗。一扇近，一扇很遠。",doneText:"兩封回信都到了！石階接到高台上。",
    hints:[{at:40,text:"兩隻信鳥可以同時在外面飛。",glow:"far"},
      {at:80,text:"遠的那隻要飛比較久。先放牠，再去放近的。",glow:"far",demo:"far"},
      {at:120,text:"收到近的回信，馬上跑回遠的鳥架接另一封。",glow:"near",demo:"near"}],
    ambush:{flag:"belfry2-fight",mobs:[[360,"gargoyle"],[460,"imp"],[550,"skeleton"]]},
    things:[
      {type:"door",id:"back",x:90,to:"belfry1",at:"next",label:"回上一間"},
      {type:"chest",id:"belfry-sky",x:200,base:235},
      {type:"bird-mail",id:"mail",flag:"belfry2",say:{near:"近的回信到了！還差遠的那一封。",far:"遠的回信到了！還差近的那一封。"}},
      {type:"bird-post",id:"near",x:255,gate:"mail",r:110,window:{x:470,y:150},stay:.8,tone:"white",crows:[[420,"raven"]]},
      {type:"bird-post",id:"far",x:700,gate:"mail",r:120,window:{x:1200,y:300},stay:2.6,tone:"blue",crows:[[980,"raven"]]},
      {type:"lamp",id:"lamp",x:880},
      zoneNext(830,"belfry3","belfry2",{base:212,needMsg:"門還鎖著：兩封回信都要收到才會開。",...zoneGuarded("belfry2-fight")})]},
  /* ---------- 鐘樓三：一隻接一隻，第二隻飛得遠 ---------- */
  belfry3:{name:"鐘樓・回聲橋",node:"belfry",width:1170,bg:"z-bg-belfry",ledge:"brass",gaps:[],platforms:[{x1:436,x2:622,top:295},{x1:778,x2:1050,top:295}],
    steps:[belfryStep(300,420,384,"post"),belfryStep(622,778,295,"high")],solve:"belfry3",show:"post",foes:["raven"],
    goal:textTable(
      [(w,room)=>!!room.thing("mail")?.slotLit("post"),"目標：上到中層，放出第二隻信鳥"],
      "目標：放出地上的信鳥，等牠帶回信"),
    doneGoal:textTable(
      [w=>w.keys.includes("bell"),"目標：從右邊的地板口跳回前庭"],
      "目標：拿走鐘的鑰匙"),
    intro:"地上一座鳥架，中層還有一座。右邊的橋還沒伸出來。",doneText:"遠方的回信到了！橋伸出來，走得過去了。",
    hints:[{at:40,text:"先放地上那隻信鳥，上得了中層再說。",glow:"post",when:room=>!room.thing("mail").slotLit("post")},
      {at:80,text:"中層那隻要飛到最遠的窗。放牠出去，留在中層等。",glow:"high",when:room=>room.thing("mail").slotLit("post")},
      {at:120,text:"窗越遠，回信越慢。別走開，等牠回來。",glow:"high",demo:"high",when:room=>room.thing("mail").slotLit("post")}],
    things:[
      {type:"door",id:"back",x:90,to:"belfry2",at:"next",label:"回上一間"},
      {type:"bird-mail",id:"mail",flag:"belfry3",say:{post:"回信到了！石階伸出來，可以上中層了。",high:"遠方的回信到了！還差地上那一封。"}},
      {type:"bird-post",id:"post",x:215,gate:"mail",r:110,window:{x:390,y:150},stay:1,tone:"white",crows:[[400,"raven"]]},
      {type:"bird-post",id:"high",x:530,base:295,gate:"mail",r:85,window:{x:935,y:140},stay:3.4,tone:"blue",crows:[[760,"raven"],[900,"raven"]]},
      {type:"lamp",id:"lamp",x:1010},
      {type:"key",id:"key",x:835,base:295,key:"bell",short:"belfry",need:"belfry3",needMsg:"鑰匙被扣著。兩封回信都要到才拿得到。",way:"右邊地板的鐵柵打開了，跳下去就是前庭。"},
      {type:"door",id:"home",x:920,base:295,to:"court",at:"belfry",label:"回前庭",ready:room=>zoneWorld().keys.includes("bell"),needMsg:"台座上的鑰匙還沒拿。"}]}
});
