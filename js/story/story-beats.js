"use strict";
/* v97 劇情推進點（docs/story/設計稿_劇情推進點.md，台詞照抄）。台詞與位置只寫在下面的 STORY_BEATS，一套共用程式演出，不替單一房間寫分支。
   看過的記在 S.told（"beat:<id>"，第 1 章守衛記 "guard:ch1-…"），跟提燈少女同一本。
   kind：note 師父的字條（撿起來就收進「信紙」，畫面在 master-notes.js；一區最多一張）／writing 牆上的字（頭上出現符號才讀，沒讀也能往前走）；shadow 無聲／quake 城往下掉／voice 聲音／
         prop 熄掉的提燈／aside 旁白（符合條件自己播：字幕浮在畫面下方，玩家照常能走能打）。
   area＝哪一區算點數；zone＝打贏了就不再自動補播的分區（舊存檔）。rooms 有兩個時，先走到哪個就在哪個演。
   字串＝旁白一行。 */
const STORY_BEATS=[
  /* 城門 */
  {id:"gate-note",area:"pro-01",rooms:["court"],kind:"note",x:185,
    lines:["大門從裡面鎖死了。老守門人不敢開，我只好翻牆。","要是你跟來了，別學我。照規矩，把三把鑰匙找齊。","——羅恩"]},
  {id:"gate-roof",area:"pro-01",rooms:["rooftops"],kind:"aside",x:385,near:260,glint:true,
    lines:["從屋頂往下看，整條街沒有一個人。桌上的湯還擺著。","師父說三天就回來。今天已經是第四天了。"]},
  {id:"gate-tomb",area:"pro-01",rooms:["catacomb"],kind:"aside",x:660,near:260,glint:true,
    lines:["這些石棺裡沒有人，裝的全是沒人領的信。","最舊的那一格空了，灰塵上留著手印。很小的手。"]},
  {id:"gate-hum",area:"pro-01",rooms:["clockhall"],kind:"voice",sound:"hum",
    lines:["齒輪後面有人哼歌。師父修東西的時候，哼的就是這一首。","你喊了一聲。歌停了，只剩齒輪在轉。"]},
  {id:"gate-quake",area:"pro-01",rooms:["tower3","belfry3"],kind:"quake",
    lines:["腳下猛地一沉，城又掉了一截。","從這裡看得見家鄉的燈火。比剛下船時近多了。"]},
  {id:"gate-shadow",area:"pro-01",rooms:["engine1"],kind:"shadow",
    lines:["一道白影滑過牆邊，沒有腳步聲。","它經過的門牌，字一個一個不見了。"]},
  /* 信使大廳 */
  {id:"hall-note",area:"pro-02",rooms:["hall-5"],kind:"note",x:1165,
    lines:["管子裡的信全是白的。字不見了，信封倒是一封都沒丟。","它不偷東西。它在讀信。","——羅恩"]},
  {id:"hall-knock",area:"pro-02",rooms:["hall-7"],kind:"voice",sound:"knock",
    lines:["管子深處傳來敲門聲。叩、叩、叩。","你應了一聲。敲門聲停了一下，又從更遠的地方響起來。"]},
  /* 地圖室 */
  {id:"map-shadow",area:"pro-03",rooms:["map-5"],kind:"shadow",
    lines:["白影停在地圖前面，一個城名一個城名地看。","它好像在找一個地方。找不到，就擦掉。"]},
  {id:"map-note",area:"pro-03",rooms:["map-8"],kind:"note",x:2070,
    lines:["我追上它一次。它沒有臉，可是它停下來聽我說話。","我問它要找誰。它把我的名字擦掉了。","現在我得想一下，才寫得出這兩個字：羅恩"]},
  /* 分揀室 */
  {id:"sort-quake",area:"pro-04",rooms:["sort-5"],kind:"quake",
    lines:["整排輸送帶往一邊滑。城歪了。","鐵架上的燈晃了很久才停。得快一點。"]},
  {id:"sort-note",area:"pro-04",rooms:["sort-8"],kind:"note",x:1300,
    lines:["找到了。沒有地址的那封信，壓在爐子底下不知道多少年。","我封上自己的蠟，寄給你保管。別讓白影看見。",{who:"aside",text:"最後該簽名的地方，是空的。"}]},
  /* 回信室 */
  {id:"reply-whisper",area:"pro-05",rooms:["reply-5"],kind:"voice",sound:"whisper",
    lines:["紙堆裡有人小聲說話，像在問什麼。","你一回頭，聲音就停了。"]},
  {id:"reply-note",area:"pro-05",rooms:["reply-8"],kind:"note",x:60,crooked:true,
    lines:["鐘樓。它要去鐘樓。","我記得我有一個徒弟。","名字寫在帽子裡。可是帽子裡的字，也不見了。"]},
  /* 底層大廳：每亮一盞燈，第一次走回來 */
  {id:"lamp-1",area:"trunk",rooms:["trunk-hall"],kind:"aside",lamp:1,lines:["大廳頂上亮起一盞燈。腳下的晃動小了一點。"]},
  {id:"lamp-2",area:"trunk",rooms:["trunk-hall"],kind:"aside",lamp:2,lines:["第二盞。遠處有人在試著敲鐘，敲得零零落落。"]},
  {id:"lamp-3",area:"trunk",rooms:["trunk-hall"],kind:"aside",lamp:3,lines:["三盞燈了。城還在掉，可是慢得多。","牆上的舊信，有幾個字浮了回來。"]},
  {id:"lamp-4",area:"trunk",rooms:["trunk-hall"],kind:"aside",lamp:4,lines:["第四盞。守衛們開始想起自己的名字。","只有鐘樓那邊，還是一片黑。"]},
  /* 第 1 章 石骨迴廊 */
  {id:"ch1-lift",area:"ch1",zone:"ch1",rooms:["ch1-lift"],kind:"aside",
    lines:["師父把他的燈借給你，自己留在上面守著鐘。","下面很安靜。安靜得不像是空的。"]},
  {id:"ch1-lantern",area:"ch1",zone:"ch1",rooms:["ch1-fork"],kind:"prop",x:800,near:320,
    lines:["地上有一盞熄掉的提燈。還是溫的。","白影和她，往同一個方向走了。"]},
  {id:"stack-writing",area:"ch1",zone:"ch1-stack",rooms:["stack-5"],kind:"writing",x:285,
    lines:["『有人在這裡蓋房子，蓋到一半就不見了。』","是她的字。"]},
  {id:"frames-shadow",area:"ch1",zone:"ch1-frames",rooms:["frames-5"],kind:"shadow",
    lines:["白影在空畫框前面，一格一格地看。","像在找自己的臉。"]},
  {id:"frames-writing",area:"ch1",zone:"ch1-frames",rooms:["frames-8"],kind:"writing",x:300,
    lines:["『我不記得我長什麼樣子了。你記得嗎？』"]},
  {id:"giant-quake",area:"ch1",zone:"ch1-giant",rooms:["giant-3","giant-r1"],kind:"quake",
    lines:["地底傳來悶響。不是城在掉，是有東西在翻身。"]},
  {id:"giant-writing",area:"ch1",zone:"ch1-giant",rooms:["giant-8"],kind:"writing",x:200,
    lines:["『它沒有惡意。它只是忘了自己是誰。跟我一樣。』"]},
  {id:"ch1-voice",area:"ch1",zone:"ch1",rooms:["ch1-ante"],kind:"voice",sound:"murmur",
    lines:["門後有人在念同一句話。念到一半就停，再從頭來。","像一封不知道怎麼開頭的信。"]},
  /* 第 1 章三位守衛倒下（第一次打贏、結算之前；接在守衛房的 result） */
  {id:"guard-stack",area:"ch1",zone:"ch1-stack",rooms:["stack-9"],kind:"guard",name:"疊錯的石匠像",
    lines:["提燈的小姑娘？她說下面有人在哭，就往下走了。"]},
  {id:"guard-frames",area:"ch1",zone:"ch1-frames",rooms:["frames-9"],kind:"guard",name:"缺角畫框",
    lines:["白影在我面前站了好久。框裡什麼也沒有，它還是一直看。"]},
  {id:"guard-giant",area:"ch1",zone:"ch1-giant",rooms:["giant-9"],kind:"guard",name:"無頭石衛",
    lines:["我想起來了。骸骨之間裡睡著的，是以前專門替人寫信的人。"]},
  /* 無名骸骨倒下、信紙浮出第二行之後（接在 boss-nameless.js 的 win） */
  {id:"ch1-boss-end",area:"ch1",zone:"ch1",rooms:["ch1-boss"],kind:"epilogue",
    lines:["謝謝你。我想起一點點了。","那封信是我寫的……可是沒有寫完。","下一句，在有顏色的地方。"]}
];
const STORY_GOAL_AFTER_CH1="找到信的下一行：有顏色的地方";

const StoryBeats={
  off:false, /* 測試開關，跟 Lantern.off 一樣（兩個任一開著就不出現、不自己播） */
  CLEAR:500, /* 這麼近以內還有活著的怪就先不播 */
  WAIT:900,  /* 進房後先讓房名、提示出來 */
  LINE_MS:2600,
  ART:"assets/hd97/story/",
  room:null,plan:null,wait:0,fx:[],
  cap:null,
  muted(){return this.off||typeof Lantern!=="undefined"&&Lantern.off},

  /* ---------- 資料 ---------- */
  byId(id){return STORY_BEATS.find(b=>b.id===id)},
  key(b){return b.kind==="guard"?"guard:"+b.zone:"beat:"+b.id},
  seen(b){return Story.seen(this.key(b))},
  auto:b=>["shadow","quake","voice","prop","aside"].includes(b.kind),
  /* 那一區已經打贏：舊存檔不補播自動的（沒撿的字條與牆上的字是擺在場景裡的東西，照樣在） */
  cleared(b){
    if(b.area==="trunk")return false;
    if(b.area.startsWith("pro-"))return S.lit.includes(b.area);
    if(typeof Chapter1==="undefined")return false;
    return b.zone==="ch1"?Chapter1.beaten():Chapter1.cleared(b.zone);
  },
  due(b){
    if(this.seen(b)||this.cleared(b))return false;
    if(b.lamp)return Story.seen("beat:lamp:due:"+b.lamp)&&validLit(S.lit).length===b.lamp;
    return true;
  },
  /* 守衛第一次打贏、燈亮起來：之後第一次走回底層大廳要講 */
  lampLit(){
    const n=validLit(S.lit).length;
    if(n>=1&&n<=4)Story.mark("beat:lamp:due:"+n);
  },
  goal(){return typeof Chapter1!=="undefined"&&Chapter1.beaten()?STORY_GOAL_AFTER_CH1:""},

  /* ---------- 房間接口（zones.js 呼叫） ---------- */
  attach(room){
    this.clearRoom();
    this.room=room;this.plan=null;this.wait=0;
    if(this.muted())return;
    for(const b of STORY_BEATS){
      if(!b.rooms.includes(room.key))continue;
      if(b.kind==="note")MasterNotes.place(room,b);
      else if(b.kind==="writing")this.place(room,b);
      else if(b.kind==="prop"&&!this.cleared(b))this.placeLantern(room,b);
    }
    this.plan=STORY_BEATS.find(b=>this.auto(b)&&b.rooms.includes(room.key)&&this.due(b))||null;
    if(this.plan?.kind==="shadow")this.image(room,"silent");
  },
  detach(room){if(this.room===room)this.clearRoom()},
  clearRoom(){
    for(const f of this.fx.splice(0).reverse())f(); /* 反著收：先拆圖上的東西，再放掉貼圖 */
    this.room=null;this.plan=null;this.wait=0;
  },

  /* 附近沒怪、站在地上、沒有對話或作答才自己開始 */
  calm(room){
    const s=room.s,h=s.hero,b=h?.body;
    if(!b||s.dead||room.locked||room.ambushOn||room.fighting||s.practicing||room.busy)return false;
    if(!b.blocked.down||s.autoForm||s.form!=="人")return false;
    if(overlayOpen()||QuestUi.open||room.passage?.riding||room.passage?.sailing||this.cap)return false;
    if(typeof Cutscene!=="undefined"&&Cutscene.open)return false;
    if(typeof Lantern!=="undefined"&&Lantern.room===room&&(Lantern.phase==="talk"||Lantern.phase==="wait"))return false;
    return !s.mobs.getChildren().some(m=>m.body?.enable&&!m.getData("dead")&&Math.abs(m.x-h.x)<this.CLEAR);
  },
  /* 每幀由 ZoneRoom.update 叫 */
  step(room,dt){
    if(this.room!==room)return;
    const b=this.plan;if(!b||this.muted())return;
    if(!this.due(b)){this.plan=null;return}
    if(b.near&&Math.abs(room.s.hero.x-b.x)>b.near){this.wait=0;return}
    if(!this.calm(room)){this.wait=0;return}
    this.wait+=dt;
    if(this.wait<this.WAIT||b.kind==="shadow"&&!room.s.textures.exists("story-silent"))return;
    this.plan=null;
    this.play(room,b);
  },
  play(room,b){
    Story.mark(this.key(b));
    const lines=b.lines.map(l=>this.row(l));
    if(b.kind==="shadow"){this.shadow(room);this.caption(lines,500)}
    else if(b.kind==="quake"){this.quake(room);this.caption(lines,500)}
    else if(b.kind==="voice"){this.voice(room,b.sound);this.caption(lines,1100)}
    else{ /* aside、prop */
      if(b.glint)this.glint(room,b.x);else if(b.kind==="aside")this.glow(room,!!b.lamp);
      this.caption(lines,b.kind==="prop"?100:300);
    }
  },
  row(l){return typeof l==="string"?{who:"aside",text:l}:l},

  /* ---------- 圖：用到才載，離開房間就放掉 ---------- */
  image(room,name,done){
    const s=room.s,key="story-"+name,here=()=>this.room===room&&!room._disposed;
    this.fx.push(()=>s.dropTexture(key));
    s.loadSceneImage(key,this.ART+name+".webp",here).then(ok=>{if(ok&&here())done?.(key)});
  },

  /* 對話框逐句讀：夾在裡面的旁白那一行不掛名字，可以略過 */
  read(room,name,face,b,done){
    room.say(name,face,b.lines.map(l=>this.row(l).text),done);
    QuestUi.state.names=b.lines.map(l=>typeof l==="string"?name:"");
    $("questUi").querySelector(".q-line b").textContent=QuestUi.state.names[0];
    QuestUi.skippable();
  },

  /* ---------- 牆上的字 ---------- */
  place(room,b){
    const s=room.s,x=b.x,read=()=>Story.seen(this.key(b));
    const y=GROUND_Y-96,parts=[];
    const halo=s.add.image(x,y,this.haloTex(s,b.kind)).setBlendMode(Phaser.BlendModes.ADD).setDepth(3.45).setDisplaySize(130,130);
    parts.push(halo);
    const dim=()=>{const seen=read();halo.setAlpha(seen?.12:.55);for(const p of parts)if(p!==halo)p.setTint(seen?0x8a86a0:0xffffff)};
    const slab=s.add.image(x,y,this.slabTex(s)).setDepth(3.5);parts.push(slab);
    dim();
    const thing={id:"beat-"+b.id,type:"story-beat",x,base:GROUND_Y,r:44,
      mark:()=>read()?"seen":"new",
      use:()=>{
        this.read(room,"牆上的字",slab.texture.getSourceImage().toDataURL(),b);
        Story.mark(this.key(b));dim();
      }};
    room.things.push(thing);
    /* 手上沒讀的牆上字：走近一點光亮一點 */
    let pulse=0;
    const tick=()=>{
      if(!halo.active)return;pulse+=.05;
      if(!read()){const near=Phaser.Math.Clamp(1-Math.abs(s.hero.x-x)/260,0,1);halo.setAlpha(.3+near*.45+(s.fxReduced?0:Math.sin(pulse)*.08))}
    };
    s.events.on("update",tick);
    this.fx.push(()=>{s.events.off("update",tick);for(const p of parts)p.destroy()});
  },
  haloTex(s,kind){
    const key="story-halo-"+kind;
    if(!s.textures.exists(key))s.textures.addCanvas(key,fbCanvas(1,128,128,c=>{
      const g=c.createRadialGradient(64,64,4,64,64,62),rgb=kind==="note"?"255,214,150":"160,214,255";
      g.addColorStop(0,"rgba("+rgb+",.75)");g.addColorStop(.45,"rgba("+rgb+",.24)");g.addColorStop(1,"rgba("+rgb+",0)");
      c.fillStyle=g;c.fillRect(0,0,128,128);
    }));
    return key;
  },
  /* 牆上一塊舊石面，上面用石子刻出幾行手寫痕跡、泛著淡光（看得出是字，讀了才知道寫什麼） */
  slabTex(s){
    const key="story-slab";
    if(!s.textures.exists(key))s.textures.addCanvas(key,fbCanvas(1,104,76,c=>{
      let seed=7;const rnd=()=>(seed=(seed*137+29)%997)/997;
      const shape=()=>{c.beginPath();[[8,11],[27,5],[55,8],[80,3],[97,12],[100,34],[95,47],[99,63],[82,72],[56,68],[30,73],[9,66],[4,47],[9,33]].forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath()};
      c.lineJoin=c.lineCap="round";
      const g=c.createLinearGradient(0,0,0,76);g.addColorStop(0,"#6b6f80");g.addColorStop(.5,"#52566a");g.addColorStop(1,"#393c50");
      shape();c.fillStyle=g;c.globalAlpha=.94;c.fill();c.globalAlpha=1;
      c.save();shape();c.clip();
      for(let i=0;i<150;i++){c.fillStyle=rnd()>.5?"rgba(255,255,255,.08)":"rgba(0,0,0,.2)";c.fillRect(rnd()*104,rnd()*76,1+rnd()*2,1+rnd()*1.5)}
      c.strokeStyle="rgba(15,16,28,.55)";c.lineWidth=1.2;
      c.beginPath();c.moveTo(80,3);c.lineTo(76,14);c.lineTo(83,20);c.moveTo(9,66);c.lineTo(19,60);c.lineTo(22,63);c.stroke();
      c.restore();
      shape();c.lineWidth=1.6;c.strokeStyle="rgba(20,20,34,.7)";c.stroke();
      c.strokeStyle="rgba(205,208,224,.35)";c.lineWidth=1.2;c.beginPath();c.moveTo(9,12);c.lineTo(27,6);c.lineTo(55,9);c.lineTo(80,4);c.lineTo(96,12);c.stroke();
      /* 一筆一筆短而斜的刻痕，先壓暗影再疊亮面 */
      const strokes=[];
      [[17,23,66],[15,39,74],[19,55,48]].forEach(([left,y,w])=>{
        for(let x=left;x<left+w;x+=7+rnd()*3){
          const h=4+rnd()*5,lean=1+rnd()*3;
          strokes.push([x,y+h/2,x+lean,y-h/2]);
          if(rnd()>.35)strokes.push([x+lean-1,y-h/2+2+rnd()*2,x+lean+3,y-1+rnd()*4]);
        }
      });
      const draw=(color,dy,width)=>{c.strokeStyle=color;c.lineWidth=width;for(const [x1,y1,x2,y2] of strokes){c.beginPath();c.moveTo(x1,y1+dy);c.lineTo(x2,y2+dy);c.stroke()}};
      draw("rgba(12,12,24,.75)",1.3,1.9);
      c.shadowColor="#8fd0ff";c.shadowBlur=5;draw("rgba(208,236,255,.92)",0,1.3);
    }));
    return key;
  },
  placeLantern(room,b){
    this.image(room,"cold-lantern",key=>{
      const s=room.s,im=s.add.image(b.x,GROUND_Y+4,key).setOrigin(.5,1).setDepth(3.6).setDisplaySize(68,56);
      this.fx.push(()=>im.destroy());
    });
  },

  /* ---------- 演出 ---------- */
  remove(items){this.fx.push(()=>{for(const o of items)if(o?.scene){o.scene.tweens.killTweensOf(o);o.destroy()}})},
  /* 無聲：燈光暗一下、聲音變小，白影從右邊滑過去；它碰過的門牌字不見，幾秒後回來 */
  shadow(room){
    const s=room.s,calm=s.fxReduced,view=s.cameras.main.worldView,feet=Math.min(GROUND_Y,s.hero.body.bottom);
    if(typeof Music!=="undefined")Music.duck([.25,3]);
    if(typeof Ambience!=="undefined")Ambience.hush?.(3400,.2);
    playCue("foe-spirit-hurt",.5);
    const dim=s.add.rectangle(585,270,1700,720,0x03040c,1).setScrollFactor(0).setDepth(8.55).setAlpha(0);
    const src=s.textures.get("story-silent").getSourceImage(),h=224,w=h*src.width/src.height;
    const from=view.right-w*.35,to=calm?from:Math.max(view.x+w*.35,view.x+view.width*.22);
    const ghost=s.add.image(calm?view.x+view.width*.68:from,feet-6,"story-silent").setOrigin(.5,1).setDisplaySize(w,h).setDepth(8.6).setAlpha(0);
    s.tweens.add({targets:dim,alpha:.36,duration:500,yoyo:true,hold:2100});
    s.tweens.add({targets:ghost,alpha:.82,duration:700,yoyo:true,hold:1700});
    if(!calm){
      s.tweens.add({targets:ghost,x:to,duration:3100,ease:"Sine.InOut"});
      s.tweens.add({targets:ghost,y:feet-20,duration:780,yoyo:true,repeat:1,ease:"Sine.InOut"});
    }
    const start=s.time.now,touched=()=>{
      if(!ghost.active||s.time.now-start>3100)return s.events.off("update",touched);
      for(const p of room.plates)if(Math.abs(p.x-ghost.x)<w*.5)p.gone=s.time.now+4200;
    };
    s.events.on("update",touched);
    this.fx.push(()=>s.events.off("update",touched));
    this.remove([dim,ghost]);
    room.later(3300,()=>{dim.destroy();ghost.destroy()});
  },
  /* 城往下掉：畫面一震、灰塵落下、頂上的吊燈晃動 */
  quake(room){
    const s=room.s,view=s.cameras.main.worldView,calm=s.fxReduced;
    playSfx("boom",{rate:.55});
    s.fxShake(900,.008);
    if(!calm)for(let i=0;i<9;i++){
      room.later(i*90,()=>s.fxBurst(view.x+60+((i*379)%(view.width-120)),view.y+30,{n:7,dir:Math.PI/2,spread:.4,speed:[60,190],grav:520,colors:[0x9aa0bc,0x666c8c,0x454a66],blend:"NORMAL",ttl:[700,1300],scale:1.2}));
    }
    const lamps=[.3,.72].map((f,i)=>{
      const x=view.x+view.width*f,len=96+i*34,lamp=s.add.container(x,view.y-6).setDepth(8.5).setAlpha(0);
      const chain=s.add.graphics();
      chain.lineStyle(3,0x8a6a30,1);for(let y=0;y<len;y+=11)chain.strokeEllipse(0,y+5,6,11);
      const halo=s.add.image(0,len+30,this.haloTex(s,"note")).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(140,140);
      const body=s.add.image(0,len+30,Lantern.standTexture(s)).setDisplaySize(46,58);
      lamp.add([chain,halo,body]);
      s.tweens.add({targets:lamp,alpha:1,duration:200});
      if(!calm){lamp.setAngle(i?-15:17);s.tweens.add({targets:lamp,angle:{from:i?-15:17,to:i?13:-14},duration:620,yoyo:true,repeat:2,ease:"Sine.InOut"})}
      s.tweens.add({targets:lamp,alpha:0,delay:3300,duration:600,onComplete:()=>lamp.destroy()});
      return lamp;
    });
    this.remove(lamps);
  },
  /* 聲音：先聽到，聲音來的那一邊同時看得見一圈一圈的動靜 */
  voice(room,sound){
    const s=room.s,view=s.cameras.main.worldView,right=s.hero.x<view.x+view.width/2;
    const x=right?view.right-110:view.x+110,y=GROUND_Y-170;
    if(typeof Music!=="undefined")Music.duck([.45,sound==="whisper"?2:3.2]);
    /* 整段人聲播一次（assets/sfx99/story-*）；光圈跟著敲門的三下、字句的起伏 */
    const beat={knock:[20,360,700],whisper:[200,750,1300],murmur:[250,1450,2050],hum:[200,900,1600,2400]}[sound];
    room.later(60,()=>playCue("story-"+sound));
    beat.forEach(ms=>room.later(ms+60,()=>{
      s.fxRing(x,y,0xbfd8ff,.9);
      if(sound==="whisper"&&!s.fxReduced)s.fxBurst(x,y,{n:5,spread:Math.PI*2,speed:[20,80],grav:60,colors:[0xfff4d6,0xd8c9a0],blend:"NORMAL",ttl:[600,1100],scale:1.2});
    }));
  },
  /* 旁白講的那樣東西在哪裡：原地亮一團暖光，字幕講完就淡掉 */
  glint(room,x){
    const s=room.s,halo=s.add.image(x,GROUND_Y-70,this.haloTex(s,"note")).setBlendMode(Phaser.BlendModes.ADD).setDepth(3.45).setDisplaySize(220,180).setAlpha(0);
    s.tweens.add({targets:halo,alpha:.85,duration:s.fxReduced?200:700,yoyo:true,hold:4200,onComplete:()=>halo.destroy()});
    this.remove([halo]);
  },
  /* 旁白：大廳亮燈點一盞暖燈在頂上；其他（師父借的燈）跟在人身邊一下 */
  glow(room,ceiling){
    const s=room.s,view=s.cameras.main.worldView;
    const x=ceiling?view.x+view.width/2:s.hero.x-(s.face||1)*46,y=ceiling?view.y+128:s.hero.body.bottom-140;
    const halo=s.add.image(x,y,this.haloTex(s,"note")).setBlendMode(Phaser.BlendModes.ADD).setDepth(8.5).setDisplaySize(ceiling?320:150,ceiling?320:150).setAlpha(0);
    const lamp=s.add.image(x,y,Lantern.standTexture(s)).setDepth(8.51).setDisplaySize(ceiling?58:34,ceiling?72:42).setAlpha(0);
    s.tweens.add({targets:[halo,lamp],alpha:1,duration:s.fxReduced?200:700});
    const follow=()=>{
      if(!lamp.active)return s.events.off("update",follow);
      if(!ceiling){const tx=s.hero.x-(s.face||1)*46,ty=s.hero.body.bottom-140;lamp.x+=(tx-lamp.x)*.08;lamp.y+=(ty-lamp.y)*.08;halo.setPosition(lamp.x,lamp.y)}
    };
    s.events.on("update",follow);
    this.fx.push(()=>s.events.off("update",follow));
    s.tweens.add({targets:[halo,lamp],alpha:0,delay:4200,duration:800,onComplete:()=>{halo.destroy();lamp.destroy()}});
    this.remove([halo,lamp]);
    playCue("prop-spark",.7);
  },

  /* ---------- 下方字幕：每句約 2.6 秒自己換，點字幕換下一句，可略過；不停住遊戲。
     攻擊鍵不換句：解謎房裡一直在敲機關，字會還沒看就被刷掉 ---------- */
  caption(rows,delay=0){
    this.closeCaption();
    const el=document.createElement("div");el.id="storyCaption";el.setAttribute("role","status");el.hidden=true;
    el.innerHTML='<p class="sc-text"></p><button type="button" class="sc-skip">略過</button>';
    for(const t of ["pointerdown","touchstart","mousedown","click"])el.addEventListener(t,e=>e.stopPropagation());
    el.addEventListener("pointerup",e=>{e.stopPropagation();if(!e.target.closest(".sc-skip"))this.advance()});
    el.querySelector(".sc-skip").addEventListener("click",()=>this.closeCaption());
    $("scr-game").append(el);
    const cap=this.cap={el,rows,i:-1,left:delay,at:performance.now()};
    cap.timer=setInterval(()=>this.tick(),80);
    this.tick();
  },
  /* 遊戲停著（選單、對話、過場）字幕也停著；離開遊戲畫面就收掉 */
  held(){return overlayOpen()||QuestUi.open||!!battleScene?.scene.isPaused()||document.hidden},
  tick(){
    const c=this.cap;if(!c)return;
    const now=performance.now(),dt=Math.min(250,now-c.at);c.at=now;
    if($("scr-game").classList.contains("hidden")||!battleScene?.quest){this.closeCaption();return}
    const q=battleScene.quest;if(q.ambushOn||q.phase==="fight"){this.closeCaption();return} /* 走進下一間就開打：字幕讓開 */
    if(this.held()){c.el.hidden=true;$("scr-game").classList.remove("has-caption");return}
    if(c.i>=0&&c.el.hidden){c.el.hidden=false;$("scr-game").classList.add("has-caption")}
    c.left-=dt;
    if(c.left<=0)this.next();
  },
  next(){
    const c=this.cap;if(!c)return;
    if(++c.i>=c.rows.length){this.closeCaption();return}
    c.left=this.LINE_MS;c.shown=performance.now();
    const p=c.el.querySelector(".sc-text");
    p.textContent=c.rows[c.i].text;p.classList.remove("in");void p.offsetWidth;p.classList.add("in");
    c.el.hidden=false;$("scr-game").classList.add("has-caption");
    this.placeCaption();
  },
  advance(){
    const c=this.cap;
    if(!c||c.el.hidden||c.i<0||performance.now()-c.shown<350)return;
    this.next();
  },
  /* 夾在左下搖桿與右下按鍵中間，讓開瀏海和底部橫條 */
  placeCaption(){
    const c=this.cap;if(!c)return;
    const safe=SafeArea.get(),wrap=$("scr-game").getBoundingClientRect(),bottom=safe.b+6;
    let left=safe.l+8,right=wrap.width-safe.r-8;
    const band=wrap.bottom-bottom-76;
    for(const node of document.querySelectorAll("#scr-game .touch #joyBase, #scr-game .touch .skill")){
      const r=node.getBoundingClientRect();
      if(!r.width||r.bottom<=band)continue;
      if(r.left+r.width/2-wrap.left<wrap.width/2)left=Math.max(left,r.right-wrap.left+8);
      else right=Math.min(right,r.left-wrap.left-8);
    }
    if(right-left<240){left=safe.l+8;right=wrap.width-safe.r-8}
    const w=Math.min(720,right-left);
    Object.assign(c.el.style,{left:Math.round(left+(right-left-w)/2)+"px",width:Math.round(w)+"px",bottom:Math.round(bottom)+"px"});
  },
  closeCaption(){
    const c=this.cap;if(!c)return;this.cap=null;
    clearInterval(c.timer);
    c.el.remove();$("scr-game")?.classList.remove("has-caption");
  },

  /* ---------- 守衛倒下（第 1 章三位）：第一次打贏、結算之前一句。回傳 true＝先講，講完再叫 next ---------- */
  guard(zone,first,data,next){
    const b=STORY_BEATS.find(b=>b.kind==="guard"&&b.zone===zone);
    if(!b||!first||this.seen(b))return false;
    Story.mark(this.key(b));
    QuestUi.say("statue",b.lines,next,data);
    QuestUi.lock=performance.now()+600; /* 剛打完還在按攻擊，別連這句一起翻過去 */
    return true;
  },
  /* 無名骸骨倒下：信紙浮出第二行，提燈少女的光回來一下，再進結算。可略過；重打不重演 */
  epilogue(scene,first,next){
    const b=this.byId("ch1-boss-end");
    if(!first||this.seen(b)){next();return}
    Story.mark(this.key(b));
    let girl=null;
    const leave=()=>{girl?.vanish(scene.fxReduced);girl=null};
    const onStep=step=>{
      if(step.who!=="girl"||girl)return;
      const h=scene.hero.x,x=Phaser.Math.Clamp(h+(h<(scene.worldW||1170)/2?150:-150),90,(scene.worldW||1170)-90);
      girl=Lantern.actor(scene,x,GROUND_Y);girl.face(h-x);girl.appear(scene.fxReduced?200:450);
      if(!scene.fxReduced)girl.flicker();
    };
    Cutscene.play([{letter:1,ms:3800},...b.lines.map(text=>({who:"girl",text,ms:3200}))],
      {scene,faces:{girl:Lantern.faceURL(scene)},onStep,done:()=>{leave();next()}});
  },
  prepareEpilogue(scene){Lantern.load(scene);Lantern.faceURL(scene)},

  /* ---------- 信紙 → 重看劇情 ---------- */
  titles:{note:"師父的字條",writing:"牆上的字",shadow:"白影",quake:"城往下掉",voice:"聲音",prop:"熄掉的提燈",aside:"旁白",guard:"守衛倒下",epilogue:"提燈少女"},
  replay(area){
    return STORY_BEATS.filter(b=>b.area===area&&this.seen(b)).map(b=>{
      const rows=b.lines.map(l=>{
        if(typeof l!=="string")return [l.who,l.text];
        if(b.kind==="note")return ["師父的字條",l];
        if(b.kind==="writing")return ["牆上的字",l];
        if(b.kind==="guard")return [b.name,l];
        if(b.kind==="epilogue")return ["girl",l];
        return ["aside",l];
      });
      if(b.kind==="epilogue")rows.unshift(["信紙",STORY.letter[1]]);
      return {title:(ZONE_LABELS[area]||(area==="trunk"?"底層大廳":"第 1 章"))+"・"+this.titles[b.kind],rows};
    });
  }
};
