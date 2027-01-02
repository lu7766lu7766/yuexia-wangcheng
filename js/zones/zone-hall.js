"use strict";
/* v85 信使大廳：房間資料、各房自己的零件、分區註冊。
   盤面規則在 puzzle-pipes.js，盤面畫面在 zone-hall-pipes.js；框架在 zone-puzzle.js（解謎房）與 zone-guard.js（守衛房）。
   房：1 收發前廳 → 2 直管間 → 3 鈴室 → 4 借道 → 5 暗管 ↓ 6 夾層郵道（伏擊）← 7 水車升降台 ← 8 總收發間 ← 9 守衛房；10 密室在 6 的右邊（變霧）。 */

/* 右邊或左邊的石門：這一間解開（或整區放行）才升上去；別區用 d.tex 換自己的門圖 */
function hallDoorPart(room,d){
  const s=room.s,tex=d.tex||"h-door",im=s.textures.exists(tex)?s.add.image(d.x,GROUND_Y+6,tex).setOrigin(.5,1).setDisplaySize(104,GROUND_Y+12)
    :s.add.rectangle(d.x,GROUND_Y+6,88,GROUND_Y+12,0x3b4060).setOrigin(.5,1);
  im.setDepth(6.5);
  if(room.opened(d.flag))im.setVisible(false);
  let rising=false; /* 門圖升到人走得過去之前，牆還在 */
  room.walls.push({x:d.x,half:44,solid:true,art:im,...(d.msg&&{msg:()=>d.msg(room)}),on:()=>!room.opened(d.flag)||rising&&im.y>GROUND_Y-150});
  return {solved:(flag,now)=>{
    if(flag!==d.flag||!im.visible)return;
    if(now){im.setVisible(false);return}
    zoneSfx("gate-valve");s.fxShake(420,.004);rising=true;
    s.tweens.add({targets:im,y:-12,duration:900,ease:"Quad.InOut",onComplete:()=>{rising=false;im.setVisible(false);s.fxDust(d.x,GROUND_Y+2,1.6,.7)}});
  }};
}

/* 第 7 房的升降台與樓上站台：人在哪一層由這裡管（平台的上下在 zone-hall-pipes.js 畫）。
   樓上只有升降台在上面時爬得上去；跳、蝙蝠飛都上不去（沒上樓時樓板不擋人也不接人）。 */
function hallLiftPart(room,d){
  const s=room.s,host=room.puzzle.host,view=room.puzzle.view,{x1,x2,top,end}=d,cx=(x1+x2)/2;
  if(!s.roomLedge({ledge:"brass"},{x1:x2,x2:end,top}))stoneSlab(s,x2,top,end-x2,22);
  room.up=false;let busy=false;
  const solved=()=>PuzzlePipes.solved(host.state);
  const floorOf=(a,b,on)=>{
    const z=s.add.zone((a+b)/2,top+11,b-a,22);s.physics.add.existing(z,true);
    (s.platformColliders||(s.platformColliders=[])).push(s.physics.add.collider(s.hero,z,null,()=>on()&&s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=top+14));
  };
  floorOf(x2,end,()=>room.up);floorOf(x1,x2,()=>room.up&&(host.state.lift==="upper"||solved()));
  const gap=()=>!solved()&&host.state.lift!=="upper"; /* 平台降下去了：站台左緣圍住 */
  /* v94 樓上能走多遠看得到：黃銅欄杆立在牆的位置，上樓才出現 */
  const rail=x=>{
    const g=s.add.graphics({x,y:top}).setDepth(8.1).setVisible(false),h=96;
    g.fillStyle(0x1a1208,.95).fillRect(-11,-h,22,8).fillRect(-11,-h*.5,22,6);
    for(const bx of [-8,0,8]){g.fillStyle(0x4a3416,1).fillRect(bx-3,-h,6,h);g.fillStyle(0xd9b465,1).fillRect(bx-2,-h,2,h)}
    g.fillStyle(0xd9b465,1).fillRect(-11,-h,22,3).fillRect(-11,-h*.5,22,2);
    for(const bx of [-8,0,8])g.fillCircle(bx,-h-4,4);
    return {o:g,top:-h-8,bottom:0};
  };
  const rails=[rail(x1-12),rail(x2-6),rail(end-70)];
  const showRails=()=>rails.forEach((r,i)=>r.o.setVisible(room.up&&(i!==1||gap())));
  room.walls.push({x:x1-12,half:12,solid:true,art:rails[0],shake:()=>Barrier.shake(s,rails[0].o),on:()=>room.up},
    {x:x2-6,half:6,solid:true,art:rails[1],shake:()=>Barrier.shake(s,rails[1].o),on:()=>room.up&&gap()},
    {x:end-70,half:10,solid:true,art:rails[2],shake:()=>Barrier.shake(s,rails[2].o),on:()=>room.up});
  const climb=up=>{
    const h=s.hero;busy=true;if(solved())view.lift?.move("upper");
    room.cutscene(520,()=>{busy=false});h.body.enable=false;
    s.tweens.add({targets:h,x:cx,y:up?top:GROUND_Y,duration:s.fxReduced?120:440,ease:"Sine.InOut",onUpdate:()=>s.syncHeroBody(),
      onComplete:()=>{h.body.enable=true;room.up=up;room.place(cx,up?top:GROUND_Y);s.fxDust(cx,(up?top:GROUND_Y)+2,.8,.6)}});
  };
  return {r:100,
    get base(){return room.up?top:GROUND_Y},set base(v){},
    get glowAt(){return [cx,(room.up?top:GROUND_Y)-60]},
    mark:()=>host.useful(room.up?"call":"walk:upper")?"new":"seen",
    use:()=>{
      if(busy||host.running)return;
      const open=solved()||host.state.lift==="upper";
      if(room.up){
        if(open){if(!solved())host.act("walk:floor");climb(false)}
        else host.act("call");
      }else if(open){if(!solved())host.act("walk:upper");climb(true)}
      else room.say0("升降台停在下面。它跟中間的水車連著。");
    },
    arrive:()=>{if(!solved()&&host.state.position!=="floor")host.place("floor")},
    update:showRails
  };
}

/* 櫃台長：開場、卡住時指方向、打完收尾 */
function hallNpcPart(room,d){
  const s=room.s,im=zoneImg(s,"h-npc",d.x,GROUND_Y+5,172,8.4);
  s.add.ellipse(d.x,GROUND_Y+6,74,12,0x000000,.42).setDepth(3);
  room.plate(d.x,GROUND_Y-188,"櫃台長");
  let talked=false;
  const lines=()=>{
    if(S.lit.includes("pro-02"))return ["信袋拿回來了！","先寫清楚要什麼，送到櫃台，櫃台處理好，才會有回信。"];
    if(room.done("hall-8"))return ["兩個櫃台都回信了！","就像在飯館點菜：你先開口說要什麼，廚房做好，才端回來給你。","守衛門開了。去找偷信鬼，把信袋討回來！"];
    if(room.done("hall-2"))return ["卡住的話，先分清楚是哪一段：信沒送到櫃台，還是回信沒回到匣子？","管子轉錯，球就從那個口掉出來。看它掉在哪。"];
    return ["你來得正好！公告信全亂了套，櫃台的伙計拿著空信封到處亂跑。","有人沒寫信就等回音，有人信寄丟了還在怪對方不理他。",
      "往右走，把送信管一節一節接好。信到得了櫃台、回得了匣子，再去找偷信鬼討回信袋！"];
  };
  return {r:70,glowAt:[d.x,GROUND_Y-90],mark:()=>talked?"seen":"new",
    use:()=>{talked=true;room.say("櫃台長","assets/hd73/hall-face.webp",lines())},
    update:()=>im.setFlipX(s.hero.x>d.x)};
}

/* 前廳看得到的回信匣：大廳點亮以後匣子裡有信 */
function hallBoxPart(room,d){
  const s=room.s,lit=S.lit.includes("pro-02")||room.done("hall-8");
  softShadow(s,d.x,GROUND_Y+4,92,12,.45);
  s.add.image(d.x,GROUND_Y+6,lit?"h-reply-box-open":"h-reply-box").setOrigin(.5,1).setDisplaySize(...HALL_SIZE["reply-box"]).setDepth(6.2);
  room.plate(d.x,GROUND_Y-128,"回信匣");
  return {r:56,glowAt:[d.x,GROUND_Y-60],mark:()=>"seen",
    use:()=>room.say0(lit?"匣裡躺著一封新到的信：「這是你要的公告。」":"匣子是空的。信從這裡寄出去，回信也該回到這裡。")};
}

/* 第 6 房：牆上有一節刻羽紋的管子，偷信鬼當著面叼走，塞進右邊的窩，再叫出同伴 */
function hallTheftPart(room,d){
  const s=room.s,x=d.x,y=196,nestX=room.data.things.find(t=>t.type==="hall-nest")?.x??d.nest; /* 窩搬走了，偷信鬼跟著飛過去 */
  const tube=(cx,w)=>{const t=s.textures.exists("h-pipe-straight")&&s.textures.get("h-pipe-straight").getSourceImage();
    return (t?s.add.tileSprite(cx,y,w,28,"h-pipe-straight").setTileScale(28/t.height):s.add.rectangle(cx,y,w,20,0x2f6f66)).setDepth(3.6)};
  tube(x-102,132);tube(x+102,132);
  let pipe=null,thief=null,running=false;
  if(!room.done("hall-ambush")&&!room.done("hall-pipe"))pipe=s.add.image(x,y,"h-lost-pipe").setDisplaySize(...HALL_SIZE["lost-pipe"]).setDepth(4.2);
  const gap=s.add.graphics().setDepth(3.5);gap.lineStyle(3,0xd9b45a,.8).strokeRoundedRect(x-38,y-20,76,40,6);
  const steal=()=>{
    if(running||!pipe)return;running=true;
    const sheet=s.mobSheets?.imp?.walk||"enemy-letter-imp",calm=s.fxReduced;
    thief=s.add.sprite(1220,110,sheet,0).setDepth(9);thief.setScale(116/thief.height).setFlipX(true);
    if(s.anims.exists("imp-walk"))thief.play("imp-walk");
    room.say0("偷信鬼！牠盯上了那節管子。");
    s.tweens.add({targets:thief,x:x+34,y:y-6,duration:calm?200:900,ease:"Sine.InOut",onComplete:()=>{
      zoneSfx("pipe-turn");s.fxSpark(x,y,1.2,0xffd98a);
      thief.setFlipX(false);
      s.tweens.add({targets:[thief,pipe],x:nestX,y:GROUND_Y-96,duration:calm?200:1000,ease:"Sine.In",onComplete:()=>{
        pipe.destroy();pipe=null;
        s.tweens.add({targets:thief,y:-90,duration:420,onComplete:()=>{thief.destroy();thief=null}});
        room.thing("nest")?.stash();
        room.ambush(true);
      }});
    }});
  };
  /* 進房一會兒動手；打贏過就不再演 */
  return {arrive:()=>{if(!room.done("hall-ambush"))room.later(700,steal)}};
}

/* 偷信鬼的窩：打退同伴後，翻出那節羽紋管帶走 */
function hallNestPart(room,d){
  const s=room.s,x=d.x,taken=()=>room.done("hall-pipe"),ready=()=>room.opened("hall-ambush");
  softShadow(s,x,GROUND_Y+5,160,16,.55);
  s.add.image(x,GROUND_Y+8,"h-nest").setOrigin(.5,1).setDisplaySize(150,115).setDepth(6.2);
  const pipe=s.add.image(x,GROUND_Y-72,"h-lost-pipe").setDisplaySize(...HALL_SIZE["lost-pipe"]).setAngle(-12).setDepth(6.3).setVisible(!taken()&&ready());
  room.plate(x,GROUND_Y-134,"偷信鬼的窩");
  return {r:64,glowAt:[x,GROUND_Y-60],
    stash:()=>pipe.setVisible(!taken()),
    mark:()=>!taken()&&ready()?"new":"seen",
    use:()=>{
      if(taken()){room.say0("窩裡只剩一堆拆開的信。");return}
      if(room.ambushOn){room.say0("先打退這些小鬼！");return}
      if(!ready()){room.say0("窩裡還沒藏什麼。");return}
      pipe.setVisible(false);zoneSfx("chest-open");s.fxRing(x,GROUND_Y-70,0xffd98a,1.4);
      room.solve("hall-pipe");room.say0("拿回了刻著羽紋的管節！裝回總收發間的缺槽就行了。");
    }};
}

/* v92 破管：從天花板接到地面，人身高那一段裂開一個口（圖 assets/hd92/ability/pipe-slit）。
   左邊的主線破管與右邊通往密室的空管用同一張畫布，兩處長得一樣；畫布先用程式畫，裂口圖抓到了才蓋上去 */
const HALL_PIPE={key:"ab92-hall-pipe",w:100,h:480,cut:188};
function hallPipeTexture(s){
  const {key,w,h,cut}=HALL_PIPE;
  if(s.textures.exists(key))return key;
  const tex=s.textures.createCanvas(key,w,h),c=tex.getContext(),top=h-cut;
  const tube=(y0,y1)=>{
    const g=c.createLinearGradient(14,0,86,0);
    [[0,"#0d211f"],[.3,"#2f5a53"],[.5,"#5d8f83"],[.72,"#2c524b"],[1,"#0a1a19"]].forEach(([k,color])=>g.addColorStop(k,color));
    c.fillStyle=g;c.fillRect(14,y0,72,y1-y0);
  };
  const flange=y=>{c.fillStyle="#1b3431";c.fillRect(6,y,88,14);c.fillStyle="#b08d4a";c.fillRect(6,y+2,88,3);c.fillRect(6,y+10,88,2)};
  const paint=img=>{
    c.clearRect(0,0,w,h);
    tube(0,top+4);for(let y=24;y<top-30;y+=92)flange(y);flange(top-10);
    if(img){ /* 往上接的管身也用圖裡上端那一節直管，上下同一根 */
      const seg=56,dh=seg*w/img.width; /* 圖的前 56 列是完整的直管節 */
      for(let y=top-dh;y>-dh;y-=dh-1)c.drawImage(img,0,0,img.width,seg,0,y,w,dh);
      c.drawImage(img,0,top,w,cut);
    }else{ /* 裂口圖還沒到：畫上下兩截管子與鋸齒裂邊 */
      tube(top,top+44);tube(h-42,h);flange(top+32);flange(h-48);flange(h-14);
      c.strokeStyle="#5d8f83";c.lineWidth=6;
      for(const [x0,y0,y1] of [[20,top+44,h-48],[80,h-48,top+44]]){c.beginPath();c.moveTo(x0,y0);c.lineTo(x0+9,(y0*2+y1)/3);c.lineTo(x0-5,(y0+y1*2)/3);c.lineTo(x0,y1);c.stroke()}
    }
    tex.refresh();
  };
  paint(null);
  s.loadSceneImage?.("ab92-pipe-slit","assets/hd92/ability/pipe-slit.webp").then(ok=>{
    if(ok&&s.textures.exists("ab92-pipe-slit"))paint(s.textures.get("ab92-pipe-slit").getSourceImage());
  });
  return key;
}
/* 左邊主線破管：圖和通行判定由房間的 abilityRoute 管，這裡只先把畫布備好、掛名牌 */
function hallCrackPart(room,d){
  hallPipeTexture(room.s);
  room.plate(d.x,GROUND_Y-216,"破管");
  return {};
}

/* 通往密室的空管：人鑽不進去，變成霧才穿得過（只擋從左邊來的） */
function hallMistPart(room,d){
  const s=room.s,x=d.x,y=GROUND_Y-90;
  const pipe=s.add.image(x,GROUND_Y+6,hallPipeTexture(s)).setOrigin(.5,1).setDepth(6.6);
  room.plate(x-22,GROUND_Y-216,"空管");
  room.walls.push({x,half:10,solid:true,art:pipe,on:()=>s.form!=="霧"&&s.hero.x<x});
  return {r:70,glowAt:[x-14,y],mark:()=>"seen",use:()=>room.say0("一根通往牆後的空管，只剩一道裂口。人鑽不進去，變成霧也許可以。")};
}

/* 密室：偷信鬼的藏信處 */
function hallPilePart(room,d){
  const s=room.s,x=d.x;
  softShadow(s,x,GROUND_Y+5,180,16,.55);
  s.add.image(x,GROUND_Y+8,"h-nest").setOrigin(.5,1).setDisplaySize(170,130).setDepth(6.2);
  room.plate(x,GROUND_Y-150,"藏起來的信");
  return {r:70,glowAt:[x,GROUND_Y-60],mark:()=>"seen",
    use:()=>room.say0("一疊蓋著「未寄出」的信。沒寄出去的信，永遠等不到回信。")};
}

/* 往郵道長橋的捷徑開了沒：信櫃推倒過（舊存檔只記了 hall-short 的也認；旗標格式不變） */
/* 只讀不建：從主幹那一側看時不可生出空的分區紀錄，否則剛開局就被當成有沒存檔的進度 */
const hallShortcutOpen=()=>{const w=Castle.world().zones["pro-02"];return !!(w?.short?.includes("trunk")||w?.solved?.includes("hall-short"))};

/* 上下開口的路牌：走近才淡入（左右出口的區名由通路引擎畫，上下的缺口自己掛一塊） */
function zoneSignPart(room,d){
  const s=room.s,t=s.add.text(d.x,GROUND_Y-212,d.text,{fontFamily:FLOAT_FONT,fontSize:"22px",color:"#e8ecff",stroke:"#120a1c",strokeThickness:5}).setOrigin(.5).setDepth(9.35).setAlpha(0);
  if(d.y)t.y=d.y;
  return {update:(time,dt)=>{
    const want=(!d.when||d.when())&&Math.abs(s.hero.x-d.x)<(d.near||135)&&Math.abs(s.hero.body.bottom-(d.base??GROUND_Y))<90?1:0; /* base＝高樓層的牌子 */
    t.alpha+=(want-t.alpha)*Math.min(1,dt/120);
  }};
}

/* 第 8 房的信櫃：解開後推倒信櫃，牆上伸出石台（通往郵道長橋，石台與開口寫在 zone-hall-run.js） */
function hallShelfPart(room,d){
  const s=room.s,x=d.x,w=()=>zoneWorld(room.zoneId),
    pushed=()=>hallShortcutOpen(),active=()=>room.opened("hall-8")||pushed();
  const up=s.add.image(x,GROUND_Y+6,"h-shelf-up").setOrigin(.5,1).setDisplaySize(76,170).setDepth(6.1);
  const down=s.add.image(x-112,GROUND_Y+8,"h-shelf-down").setOrigin(.5,1).setDisplaySize(160,72).setDepth(3.3).setVisible(false); /* 往左倒，空出前面起跳的地方 */
  let plate=null,busy=false,part=null;
  const name=(text,y)=>{
    if(!plate)plate=room.plate(x,y,text);else plate.setText(text);
    const p=room.plates.find(o=>o.t===plate);if(p)p.y0=y;plate.y=y;
  };
  const flat=()=>{up.setVisible(false);down.setVisible(true);if(plate)plate.setVisible(false);if(part)part.use=null};
  const keep=()=>{if(!w().short.includes("trunk"))w().short.push("trunk")};
  const open=()=>{
    if(pushed()){keep();flat()}else name("信櫃",GROUND_Y-188);
  };
  part={r:64,glowAt:[x,GROUND_Y-80],
    mark:()=>active()&&!pushed()?"new":"seen",
    use:()=>{
      if(!active()){room.say0("一座高高的信櫃，後面好像有風。現在推它還太早。");return}
      if(pushed()||busy)return;busy=true;
      room.cutscene(700,()=>{
        busy=false;keep();room.solve("hall-short");open();s.fxShake(360,.006);s.fxDust(x,GROUND_Y+2,2,.8);
        room.say0("信櫃倒下，牆上伸出一排石台！往上跳就是郵道長橋。");
      });
      zoneSfx("gate-valve");s.tweens.add({targets:up,angle:-84,duration:640,ease:"Quad.In"});
    },
    solved:flag=>{if(flag==="hall-8")open()},
    arrive:()=>{if(active())open()}
  };
  return part;
}

/* ===== 房間 ===== */
/* 盤面房。view＝畫面層的設定（櫃台位置、暗管牆、翻面、管閘、升降台）；text 補目標、提示等 */
function hallPipeRoom(board,view,things,text){
  const data=PuzzlePipes.rooms[board],key="hall-"+board,y=position=>data.positions[position].y<GROUND_Y-20?data.positions[position].y:GROUND_Y;
  const ctl=(id,x,extra)=>({type:"ctl",id,x,...extra});
  const list=[{type:"puzzle",id:"next",logic:()=>PuzzlePipes,board,flag:key,view:hallPipeView,...view},
    ...data.wheels.map(id=>ctl("turn:"+id,data.tiles[id].px,{base:y(data.tiles[id].position)})),
    ctl("send",data.tiles[data.trips[0].from].px)];
  const bells=[...new Set(data.trips.filter(t=>t.action==="ring").map(t=>t.from))];
  bells.forEach((id,i)=>{const t=data.tiles[id];list.push(ctl(i?"ring-b":"ring",t.px,{act:"ring",at:t.position,base:y(t.position)}))});
  return {name:data.name,width:data.width,safe:true,bg:"h-bg-pipe",ledge:"brass",gaps:[],platforms:[],solve:key,hintBy:"櫃台長",
    doneGoal:"目標：往右走，進下一間",things:[...list,...things],...text};
}
const hallStep=key=>zoneWorld("pro-02").puzzle?.[key]?.step||0;
const hall8=()=>zoneWorld("pro-02").puzzle?.["hall-8"];
/* 提示三段：一句白話 → 下一步發光 → 做給你看 */
const hallHints=(first,second,at)=>[{at,text:first},{at:at+45,text:second,glow:"next"},{at:at+90,text:"看好了，下一步是這樣。",glow:"next",demo:"next"}];
/* 沒有盤面的房（前廳、夾層郵道、密室） */
const hallPlainRoom=(name,bg,things,extra)=>({name,width:1170,safe:true,bg,ledge:"brass",gaps:[],platforms:[],things,...extra});
const hallRight=flag=>({type:"hall-door",id:"exit",x:1136,flag});

function hallRooms(){
  return {
    "hall-1":hallPlainRoom("收發前廳","h-bg-front",[
      {type:"zone-sign",id:"sign-trunk",x:560,y:180,text:"往上：中央主幹"},
      {type:"hall-npc",id:"chief",x:300},
      {type:"hall-box",id:"box",x:460},
      {type:"door",id:"to-guard",x:900,to:"hall-9",at:"back",label:"守衛房",ready:room=>room.opened("hall-8"),readyMsg:"守衛門鎖著。兩個櫃台都收到回信，它才會開。"},
      {type:"chest",id:"hall-post-chest",x:1020,base:GROUND_Y-230}
    ],{width:1580,padR:250,earlyFight:true,mobs:[[1140,"imp"],[1295,"gargoyle"]],platforms:[{x1:965,x2:1075,top:GROUND_Y-230}],
      steps:[{x1:630,x2:810,top:360,mat:"brass"},{x1:515,x2:690,top:250,mat:"brass"},{x1:625,x2:805,top:140,mat:"brass"}], /* v95 中間的石台跳回中央主幹 */
      goal:textTable(
        [w=>S.lit.includes("pro-02"),"目標：公告信通了，到處看看或跳上石台回主幹"],
        [w=>w.solved.includes("hall-8"),"目標：到守衛房找偷信鬼"],
        [w=>w.solved.includes("hall-2"),"目標：往右走，把送信管接完"],
        "目標：往右走，進直管間"),
      intro:textTable(
        [w=>S.lit.includes("pro-02"),"公告信又能寄到了。"],
        [w=>w.solved.includes("hall-8"),"兩個櫃台都回信了，守衛門開了。"],
        [w=>w.solved.includes("hall-2"),"送信管接到一半了。卡住就找櫃台長問問。"],
        "公告信全亂了套。找櫃台長問問，再往右走。")}),
    "hall-2":hallPipeRoom(2,{counters:[{sink:"C",x:840}]},[hallRight("hall-2")],{
      goal:"目標：把信送到右邊的櫃台",
      intro:"寄件台會送出綠球。右邊的櫃台還在等這封信。",
      doneText:"櫃台收到信了！右邊的石門開了。",
      hints:hallHints("綠球要從寄件台一路滾到櫃台。先送一次，看它從哪個管口掉出來。","把手在轉輪下方，指針畫的就是轉輪現在的兩個管口。",40)}),
    "hall-3":hallPipeRoom(3,{counters:[{sink:"C",x:846,bell:800,label:"櫃台・鈴"}]},[hallRight("hall-3")],{
      afterMobs:{mobs:[[760,"imp"],[900,"gargoyle"]],range:[290,940]},
      goal:textTable(
        [()=>hallStep("hall-3"),"目標：讓回信回到回信匣"],
        "目標：把信送到櫃台"),
      intro:"信寄到了還不算完，回信匣也要收到回信。",
      doneText:"回信進匣子了！有去有回，石門開了。",
      hints:hallHints("櫃台收到信會響鈴，搖了鈴才放回信。看看回信匣接在哪一邊。","回信匣下面那根管子，接到哪裡去？",40)}),
    "hall-4":hallPipeRoom(4,{counters:[{sink:"C",x:1134,bell:1180,label:"櫃台・鈴"}]},[{type:"hall-door",id:"exit",x:1416,flag:"hall-4"}],{
      goal:textTable(
        [()=>hallStep("hall-4"),"目標：讓回信回到回信匣"],
        "目標：把信送到櫃台"),
      intro:"這一間的管子繞來繞去。信要寄到，回信也要回得來。",
      doneText:"回信進匣子了！右邊的石門開了。",
      hints:hallHints("看清楚：去信的綠球和回信的金球，用的是同一組轉輪。","亮起來的那一樣，先動它。",45)}),
    "hall-5":hallPipeRoom(5,{counters:[{sink:"C",x:1106,bell:1060,label:"櫃台・鈴"}],dark:{x1:575,x2:922,y1:104,y2:312}},
      [],{
        afterMobs:{mobs:[[1090,"imp"],[1280,"gargoyle"]],range:[310,1280]},
      goal:textTable(
        [()=>hallStep("hall-5"),"目標：讓回信回到回信匣"],
        "目標：讓信穿過牆，送到櫃台"),
      intro:"有一段管子藏進牆裡了，只剩幾扇小窗。",
      doneText:"回信進匣子了！右邊的地板縮回去，露出往下的郵道。",
      doneGoal:"目標：跳下地板的缺口",
      hints:hallHints("球經過的窗會亮。最後亮的那扇窗，後面那一節沒接好。","窗框刻什麼，就找刻著同一個記號的把手。",45)}),
    "hall-6":hallPlainRoom("夾層郵道","h-bg-pipe",[
      {type:"hall-crack",id:"crack",x:170},
      {type:"hall-theft",id:"theft",x:560,nest:860},
      {type:"hall-nest",id:"nest",x:860},
      {type:"hall-mist",id:"mist",x:1090},
      {type:"hall-door",id:"exit",x:34,flag:"hall-pipe",msg:room=>room.done("hall-ambush")?"管節還在偷信鬼的窩裡，先拿回來。":"石門關著。先看住牆上那節管子。"}
    ],{steps:[{x1:270,x2:430,top:360,mat:"brass"},{x1:310,x2:480,top:255,mat:"brass"},{x1:270,x2:470,top:145,mat:"brass"}], /* v93 回暗管的踏台：不越過左邊破管 */
      ambush:{flag:"hall-ambush",manual:true,say:"偷信鬼叫來同伴！打退牠們，把管節搶回來。",clearText:"怪物打退了！去窩裡把管節拿回來。",mobs:[[520,"imp"],[700,"gargoyle"],[880,"imp"]]},
      /* v92 打退伏擊、拿回管節後石座升起；左邊的破管要化霧飄過去才到第 7 房 */
      abilityPickup:{key:"mist",x:440,ready:room=>room.opened("hall-ambush")&&room.opened("hall-pipe"),
        riseText:"拿回羽紋管節了！破管旁的石座升起來了。",hint:"石座的紋樣暗著。化成霧，從左邊破管的裂口飄過去。"},
      abilityRoute:{id:"hall-crack",key:"mist",kind:"mist",fromX:220,toX:120,art:"hall-pipe",safeBefore:290,safeAfter:80,
        reason:"左邊的破管只剩一道裂口，人過不去。",where:"石座在房間中間，拿回管節就升起來。",doneText:"飄過破管了！往左走。"},
      goal:textTable(
        [(w,room)=>!w.solved.includes("hall-ambush")&&room.ambushOn,"目標：打退怪物"],
        [(w,room)=>!w.solved.includes("hall-ambush"),"目標：看住牆上那節管子"],
        [(w,room)=>!w.solved.includes("hall-pipe"),"目標：把被偷走的管節拿回來"],
        [(w,room)=>room.routeDone("hall-crack"),"目標：往左走，去水車升降台"],
        [(w,room)=>abilityUsable("mist"),"目標：化霧飄過左邊的破管"],
        "目標：到石座拿薄紗"),
      intro:textTable(
        [w=>w.solved.includes("hall-pipe"),"偷信鬼的窩裡只剩拆開的信。左邊那根破管，縫裡透著風。"],
        [w=>w.solved.includes("hall-ambush"),"牆上那節管子不見了。"],
        "牆上那節刻羽紋的管子，好像有誰在盯著它。")}),
    "hall-7":hallPipeRoom(7,{counters:[{sink:"C",x:1146,bell:1100,base:349,label:"櫃台・鈴"}],lift:{x1:915,x2:1035,top:345}},
      [{type:"hall-lift",id:"lift",x:975,x1:915,x2:1035,top:345,end:1745},{type:"chest",id:"hall-lift-chest",x:1320,base:345},{type:"hall-door",id:"exit",x:34,flag:"hall-7"}],{
      goal:textTable(
        [()=>hallStep("hall-7"),"目標：讓回信回到回信匣"],
        "目標：把信送到樓上的櫃台"),
      doneGoal:textTable(
        [(w,room)=>room.up,"目標：下樓往左走"],
        "目標：往左走"),
      intro:"這一間分成樓上樓下，櫃台在樓上。",
      doneText:"回信進匣子了！左邊的石門開了。",
      entry:"to-hall6", /* 從右邊進來、往左走的房：沒帶入口時站右邊 */
      hints:hallHints("注意中間的水車：綠球滾過它，升降台才會升上去。","樓上的轉輪管回信的路。升降台沒在上面，就按上把它叫回來。",50)}),
    "hall-8":hallPipeRoom(8,{mirror:true,grate:660,flags:room=>({hasPipe:room.done("hall-pipe")}),
      counters:[{sink:"CA",x:765,bell:775,label:"甲櫃台・鈴"},{sink:"CB",x:270,bell:380,label:"乙櫃台",bellLabel:"乙櫃台鈴"}]},
      [{type:"ctl",id:"install",x:1230},{type:"hall-shelf",id:"shelf",x:590},{type:"hall-door",id:"exit",x:34,flag:"hall-8"}],{
      goal:textTable(
        [()=>!hall8()?.installed&&(zoneWorld("pro-02").solved.includes("hall-pipe")||hall8()?.hasPipe),"目標：把缺的那節管子補回去"],
        [()=>!hall8()?.installed,"目標：回夾層郵道拿回羽紋管節"],
        [()=>hall8().step<2,"目標：甲、乙兩個櫃台的回信都要回來"],
        "目標：讓乙櫃台的回信也回來"),
      doneGoal:textTable(
        [w=>(w.short.includes("trunk")||w.solved.includes("hall-short"))&&S.lit.includes("pro-02"),"目標：跳上石台走捷徑"],
        [w=>w.short.includes("trunk")||w.solved.includes("hall-short"),"目標：跳上石台走捷徑，或往左找偷信鬼"],
        [w=>S.lit.includes("pro-02"),"目標：推倒信櫃走捷徑"],
        "目標：推倒信櫃走捷徑，或往左找偷信鬼"),
      intro:textTable(
        [w=>w.puzzle?.["hall-8"]?.installed,"甲、乙兩個櫃台都在等回信。"],
        "有一節管子不見了。甲、乙兩個櫃台都在等回信。"),
      doneText:"兩封回信都到了！左邊的守衛門開了。",
      entry:"to-hall7", /* 鐵柵沒開時左側走不出去：預設一定站右邊 */
      hints:hallHints("缺槽刻著羽紋：那節管子在偷信鬼的窩。甲的回信寄出去，管閘才會開。","亮起來的那一樣，先動它。",60)}),
    "hall-9":{name:"守衛房",width:1170,arena:true,bg:"h-bg-main",ledge:"brass",gaps:[],
      platforms:[{x1:260,x2:420,top:GROUND_Y-115},{x1:750,x2:910,top:GROUND_Y-115}], /* 左邊讓出回大廳的門與手機的落點 */
      questData:hallGuardData,make:scene=>new GuardRoom(scene,hallGuardData(),"hall-9"),
      things:[{type:"door",id:"back",x:90}]}, /* 進出位置用；門與偷信鬼由 GuardRoom 畫 */
    "hall-10":hallPlainRoom("密室","h-bg-pipe",[
      {type:"hall-pile",id:"pile",x:560},
      {type:"chest",id:"hall-mist-chest",x:820}
    ],{mobs:[[760,"gargoyle"]],goal:textTable(
      [w=>w.chests.includes("hall-mist-chest"),"目標：往左走回夾層郵道"],
      "目標：找找偷信鬼藏了什麼"),intro:"偷信鬼藏東西的地方。往左走回夾層郵道。"})
  };
}

/* 需要的程式少一支就整區不註冊：信使大廳退回原本的房間，不會走進壞掉的地圖 */
if(typeof Castle!=="undefined"&&typeof PuzzlePipes!=="undefined"&&typeof ZONES!=="undefined"&&typeof hallPipeView==="function"
   &&typeof zoneControlPart==="function"&&typeof guardData==="function"&&typeof GuardRoom==="function"){
  for(const [type,part] of [["hall-door",hallDoorPart],["hall-lift",hallLiftPart],["hall-npc",hallNpcPart],["hall-box",hallBoxPart],
    ["zone-sign",zoneSignPart],["hall-theft",hallTheftPart],["hall-nest",hallNestPart],["hall-crack",hallCrackPart],["hall-mist",hallMistPart],["hall-pile",hallPilePart],["hall-shelf",hallShelfPart]])Castle.registerPart(type,part);
  Object.assign(ZONES.rooms,hallRooms());

  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const grid=(x,y,w=1)=>({x,y,w,h:1});
  const rooms={
    "hall-1":["收發前廳",grid(-1,3),"h-bg-front"],"hall-2":["直管間",grid(0,3)],"hall-3":["鈴室",grid(1,3)],"hall-4":["借道",grid(2,3)],
    "hall-5":["暗管",grid(3,3)],"hall-6":["夾層郵道",grid(3,4)],"hall-7":["水車升降台",grid(2,4)],"hall-8":["總收發間",grid(0,4,2)],
    "hall-9":["守衛房",grid(-1,4),"h-bg-main",{kind:"guard",bossId:"pro-02"}],"hall-10":["密室",grid(4,4),"h-bg-pipe",{kind:"secret"}]
  };
  Castle.registerZone("pro-02",{
    name:"信使大廳",prefix:"信使大廳",chapter:"pro",stageId:"pro-02",gateKey:"信使大廳",legacyDefaultOpen:true,built:true,
    start:"hall-1",fallback:"trunk-hall",bgm:"hall",
    shorts:["trunk"],
    chests:["hall-post-chest","hall-lift-chest","hall-mist-chest"],
    solved:["hall-2","hall-3","hall-4","hall-5","hall-ambush","hall-pipe","hall-7","hall-8","hall-short"],
    textures:HALL_TEX,
    rooms:Object.fromEntries(Object.entries(rooms).map(([key,[name,g,bg,extra]])=>[key,{name,grid:g,bg:bg||"h-bg-pipe",ledge:"brass",built:true,width:ZONES.rooms[key]?.width,...extra}])),
    openings:{
      /* 主幹、城門守衛廳和大廳的方格不相鄰，用門接；回程開口在 trunk.js 與 zones.js 的城門分區 */
      "hall-1":[edge("to-hall2","right","hall-2","to-hall1"),edge("to-trunk","up","trunk-hall","to-hall1",{pass:"hole",x:740,land:[880,GROUND_Y]}),
        edge("to-square","left","square","to-hall",{y:GROUND_Y,ready:()=>S.lit.includes("pro-01"),needMsg:"城門的考驗還沒過，這條路走不通。"}),edge("to-guard","down","hall-9","to-hall1",{kind:"door",need:"hall-8"})],
      "hall-2":[edge("to-hall1","left","hall-1","to-hall2"),edge("to-hall3","right","hall-3","to-hall2",{need:"hall-2"})],
      "hall-3":[edge("to-hall2","left","hall-2","to-hall3"),edge("to-hall4","right","hall-4","to-hall3",{need:"hall-3"})],
      "hall-4":[edge("to-hall3","left","hall-3","to-hall4"),edge("to-hall5","right","hall-5","to-hall4",{need:"hall-4"})],
      "hall-5":[edge("to-hall4","left","hall-4","to-hall5"),edge("to-hall6","down","hall-6","to-hall5",{pass:"hole",x:1270,land:[1150,GROUND_Y],need:"hall-5",needMsg:"回信還沒進匣子，郵道的地板不會縮回去。"})],
      "hall-6":[edge("to-hall5","up","hall-5","to-hall6",{pass:"hole",x:320,land:[320,GROUND_Y]}),edge("to-hall7","left","hall-7","to-hall6",{need:"hall-pipe",needMsg:"管節還在偷信鬼的窩裡，先拿回來。",
        needRoute:(w,room)=>room.entry?.[0]<=120?"":"hall-crack"}),
        edge("to-secret","right","hall-10","to-hall6",{ability:"mist"})],
      "hall-7":[edge("to-hall6","right","hall-6","to-hall7"),edge("to-hall8","left","hall-8","to-hall7",{need:"hall-7"})],
      "hall-8":[edge("to-hall7","right","hall-7","to-hall8"),edge("to-guard","left","hall-9","to-hall8",{need:"hall-8"})],
      "hall-9":[edge("to-hall8","right","hall-8","to-guard"),edge("to-hall1","up","hall-1","to-guard",{kind:"door"})],
      "hall-10":[edge("to-hall6","left","hall-6","to-secret",{toX:1000})] /* 落在空管這一側：能力被放回也走得回去 */
    },
    extra:{
      /* 舊存檔已經點亮信使大廳的：守衛房和所有房間直接走得進去，機關可自由玩 */
      free:()=>Array.isArray(S.lit)&&S.lit.includes("pro-02"),
      /* 從地圖或房門進大廳：考驗過了還沒打贏就直接去守衛房；從主幹的大門走進來是第 1 房；其他回上次離開的房間 */
      enter(){
        const z=Castle.zone("pro-02"),fromTrunk=Castle.world().zone===CASTLE.trunkZone,
          here=[Castle.world().room,zoneWorld("pro-02").here].find(k=>z.rooms[k]?.built);
        const key=questState("pro-02").pass&&!S.lit.includes("pro-02")?"hall-9":fromTrunk?z.start:here||z.start,w=zoneWorld("pro-02");
        /* 回上次的房間要帶上次的入口代號（站回同一側） */
        Zones.enter(key,key==="hall-9"?"back":fromTrunk?"to-trunk":key===w.here?w.safe:"");
      }
    }
  });
}

/* 守衛是 v73 原本的偷信鬼：題目、招式、數值都沿用 quest-rooms.js，只換場地和幾句跟「四樣東西」有關的話 */
function hallGuardData(){
  return guardData("pro-02",{platforms:ZONES.rooms["hall-9"].platforms,
    candles:[], /* 長廊版的燭台在這張背景上會切出方邊 */
    scene:{center:{...QUEST_ROOMS["pro-02"].scene.center,tint:0x56618f}},
    talk:{exit:"回大廳",tipAsk:"走近偷信鬼，頭上出現符號就按上。",tipPass:"考驗已通過：走近偷信鬼按上，直接開戰。",
      tipWon:"信袋拿回來了。",retry:"再想一想",goalAsk:"目標：接受偷信鬼的考驗",goalFight:"目標：迎戰偷信鬼"},
    guard:{bg:"h-bg-main",exit:["hall-1","to-guard"],after:["回大廳看看","hall-1","to-guard"],notes:HALL_NOTES,
      backlight:0xc8884a,decor:[{key:"h-shelf-up",x:362,h:196,alpha:.95},{key:"h-shelf-up",x:808,h:196,alpha:.95}]}});
}
