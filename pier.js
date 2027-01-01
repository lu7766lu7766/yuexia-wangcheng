"use strict";
/* v84 雲渡口：新冒險從這裡下船。往右走過吊橋是城門；船夫隨時可以載到主幹底層大廳（老師沒開城門也進得了其他區）。
   第一堂操作練習（移動、跳、攻擊、職技）也在這裡上。C 節範圍：x ∈ [-10, -9], y ∈ [1, 4]。 */
(function registerPier(){
  if(typeof Castle==="undefined"||typeof ZONES==="undefined")return;
  const ART="assets/hd84/";
  const TEX={"p-bg-ferry":ART+"bg-ferry.webp","p-sign-stone":"assets/hd82/sign-stone.webp","p-boatman":"assets/hd85/npc-boatman.webp"};
  /* 船夫立繪 190×500（連斗笠和篙），臉朝左；燈籠在圖上 (172,270)。
     v95 遊戲裡高 185，跟主角差不多高（原本 250，是主角的 1.6 倍） */
  const MAN={scale:.37,lamp:[(172-95)*.37,-(500-270)*.37],face:[30,6,128]};
  /* 立繪沒載到時的備援：斗笠、斗篷、撐篙挑燈的剪影。用程式畫，只有朝燈籠那一側染上暖光，其餘沉進夜色（臉朝右） */
  function ferrymanTexture(s){
    const key="z-cv-ferryman";
    if(!s.textures.exists(key))s.textures.addCanvas(key,fbCanvas(1,220,360,c=>{
      const body=()=>{c.beginPath();c.moveTo(92,104);c.bezierCurveTo(60,128,54,196,46,262);c.bezierCurveTo(40,306,34,336,30,348);
        c.lineTo(74,340);c.lineTo(84,352);c.lineTo(110,342);c.lineTo(136,352);c.lineTo(160,342);c.bezierCurveTo(152,292,152,224,146,176);
        c.bezierCurveTo(142,138,130,112,116,104);c.closePath()};
      const hat=()=>{c.beginPath();c.moveTo(105,36);c.bezierCurveTo(128,48,154,76,176,92);c.bezierCurveTo(132,108,80,108,36,94);c.bezierCurveTo(60,76,82,48,105,36);c.closePath()};
      /* 燈籠的暖光只打在朝燈的那一側：塗在形狀裡面，離燈越遠越淡 */
      const lamp=(path,edge)=>{c.save();path();c.clip();
        const g=c.createRadialGradient(198,56,8,198,56,250);g.addColorStop(0,"rgba(255,184,100,.95)");g.addColorStop(.45,"rgba(235,140,70,.5)");g.addColorStop(1,"rgba(200,100,60,0)");
        path();c.strokeStyle=g;c.lineWidth=edge;c.stroke();c.globalAlpha=.22;c.fillStyle=g;c.fillRect(0,0,220,360);c.restore()};
      /* 撐篙 */
      const pole=c.createLinearGradient(0,12,0,356);pole.addColorStop(0,"#c98f50");pole.addColorStop(.4,"#4a3a30");pole.addColorStop(1,"#14121c");
      c.lineCap="round";c.strokeStyle="#0b0a14";c.lineWidth=9;c.beginPath();c.moveTo(178,12);c.lineTo(164,356);c.stroke();
      c.strokeStyle=pole;c.lineWidth=2;c.beginPath();c.moveTo(179,14);c.lineTo(165,354);c.stroke();
      const cloak=c.createLinearGradient(30,100,170,330);cloak.addColorStop(0,"#2b3154");cloak.addColorStop(.5,"#161a30");cloak.addColorStop(1,"#0a0b16");
      body();c.fillStyle=cloak;c.fill();lamp(body,9);
      c.strokeStyle="rgba(8,8,18,.8)";c.lineWidth=3;for(const [x1,x2] of [[92,70],[108,104],[124,140]]){c.beginPath();c.moveTo(x1,150);c.quadraticCurveTo((x1+x2)/2,250,x2,338);c.stroke()}
      /* 臉藏在斗笠的影子裡，只看得到下巴和鬍子 */
      c.fillStyle="#1b1420";c.beginPath();c.ellipse(105,108,19,18,0,0,7);c.fill();
      c.fillStyle="#8d93ab";c.beginPath();c.moveTo(92,112);c.quadraticCurveTo(105,150,116,112);c.quadraticCurveTo(105,120,92,112);c.fill();
      const straw=c.createLinearGradient(40,40,170,104);straw.addColorStop(0,"#8b7a52");straw.addColorStop(.5,"#4e4330");straw.addColorStop(1,"#241f18");
      hat();c.fillStyle=straw;c.fill();lamp(hat,6);
      c.strokeStyle="rgba(20,16,10,.55)";c.lineWidth=1.5;for(const x of [58,78,98,118,138,156]){c.beginPath();c.moveTo(105,40);c.lineTo(x,99);c.stroke()}
      /* 握篙的手 */
      c.fillStyle="#2a2138";c.beginPath();c.moveTo(130,150);c.quadraticCurveTo(156,166,172,178);c.lineTo(166,194);c.quadraticCurveTo(146,190,126,178);c.closePath();c.fill();
      c.fillStyle="#b08a6e";c.beginPath();c.arc(171,186,8,0,7);c.fill();
      /* 篙頭的燈 */
      const glow=c.createRadialGradient(198,56,2,198,56,30);glow.addColorStop(0,"rgba(255,214,130,.9)");glow.addColorStop(1,"rgba(255,180,80,0)");
      c.strokeStyle="#0b0a14";c.lineWidth=4;c.beginPath();c.moveTo(178,22);c.lineTo(198,30);c.lineTo(198,42);c.stroke();
      c.fillStyle=glow;c.fillRect(168,26,52,60);
      c.fillStyle="#140e08";c.fillRect(188,40,20,4);c.fillRect(188,70,20,5);
      c.fillStyle="#ffd98a";c.fillRect(190,44,16,26);c.strokeStyle="#4a3310";c.lineWidth=2;c.strokeRect(190,44,16,26);c.beginPath();c.moveTo(198,44);c.lineTo(198,70);c.stroke();
      /* 下襬和篙尾往下暗掉，跟地面接在一起 */
      c.save();c.globalCompositeOperation="source-atop";const dusk=c.createLinearGradient(0,270,0,356);dusk.addColorStop(0,"rgba(6,8,20,0)");dusk.addColorStop(1,"rgba(6,8,20,.8)");
      c.fillStyle=dusk;c.fillRect(0,270,220,90);c.restore();
    }));
    return key;
  }
  /* 對話框的頭像直接從場上那一張裁下來 */
  function ferrymanFace(s){
    const c=document.createElement("canvas");c.width=c.height=200;
    const art=s.textures.exists("p-boatman"),[x,y,w]=art?MAN.face:[5,16,200];
    c.getContext("2d").drawImage(s.textures.get(art?"p-boatman":ferrymanTexture(s)).getSourceImage(),x,y,w,w,0,0,200,200);
    return c.toDataURL();
  }
  const WAIT="先往右，城門在等你。";
  /* v94 城門開著、還沒打贏第一次：船先不開，免得新生一下船就跳過城門 */
  const boatReady=()=>!!Teacher.is?.()||S.lit.includes("pro-01")||!Castle.gateStatus("pro-01").open;
  const board=()=>"要去主幹大廳，站到右邊的船上"+useHint()+"就開船。";
  Object.assign(ZONE_PARTS,{
    ferryman(room,d){
      const s=room.s,B=d.base,art=s.textures.exists("p-boatman");
      softShadow(s,d.x,B+4,art?126:170,art?18:24,.85);
      const im=s.add.image(d.x,B+6,art?"p-boatman":ferrymanTexture(s)).setOrigin(.5,1).setScale(art?MAN.scale:.56).setDepth(8.4);
      const lamp=art?s.add.image(d.x+MAN.lamp[0],B+6+MAN.lamp[1],"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb35a).setScale(.7).setAlpha(.55).setDepth(8.45):null;
      room.plate(d.x+2,art?B-199:B-216,"船夫");
      let talked=false,sent=0; /* sent＝送行的兩句講到第幾句 */
      const {hello,send}=STORY.boatman;
      /* 每次最多三句。靠岸講三句；暖完身後再找他，講送行那兩句；之後只提醒怎麼走。
         船可以開了（老師、點亮過城門、城門沒開）就把其中一句換成怎麼搭船 */
      const talk=()=>{
        const done=S.tutorialDone,ride=boatReady();
        /* 講過哪幾句記下來，給「重看劇情」 */
        const heard=lines=>{if(lines.some(t=>hello.includes(t)))Story.mark("boat:hello");if(lines.some(t=>send.includes(t)))Story.mark("boat:send");return lines};
        if(!talked){
          talked=true;
          if(!Castle.gateStatus("pro-01").open)return ["到了。城門那邊暫時過不去。",board()];
          if(ride)return heard([hello[0],hello[1],board()]);
          if(done)sent=1;
          return heard([hello[0],hello[1],done?send[0]:hello[2]]);
        }
        if(done&&!ride&&sent<2){const rest=send.slice(sent);sent=2;return heard(rest)}
        return [ride?board():WAIT];
      };
      return {r:80,mark:()=>talked?"seen":"new",
        use:()=>room.say("船夫",ferrymanFace(s),talk()),
        update:()=>{
          const flip=art?s.hero.x>d.x:s.hero.x<d.x;
          im.setFlipX(flip);lamp?.setX(d.x+(flip?-1:1)*MAN.lamp[0]);
        }};
    }
  });

  Object.assign(ZONES.rooms,{
    "cloud-pier":{name:"碼頭",node:"cloud-pier",width:1700,bg:"p-bg-ferry",bgTop:true,ledge:"stone",gaps:[],platforms:[],bgm:"explore",hints:[],
      goal:textTable(
        [()=>Castle.gateStatus("pro-01").open,"目標：往右走，去城門"],
        "目標：上渡船，去主幹"),
      intro:textTable(
        [()=>Castle.gateStatus("pro-01").open,"剛下船。右邊是城門吊橋，往右走。"],
        ()=>"城門那邊暫時過不去。往右走到船上，"+useHint()+"就能去主幹。"),
      things:[
        {type:"candle",id:"a",x:420},
        {type:"ferryman",id:"boatman",x:820},
        {type:"candle",id:"b",x:1480}]}
  });

  Castle.registerZone("cloud-pier",{
    name:"雲渡口",prefix:"雲渡口",chapter:"pro",stageId:"pier",gateKey:"",legacyDefaultOpen:true,built:true,
    start:"cloud-pier",fallback:"trunk-hall",bgm:"explore",
    textures:TEX,map:{"cloud-pier":[1,1]},links:[],names:{"cloud-pier":"雲渡口"},
    rooms:{"cloud-pier":{name:"碼頭",kind:"trunk",grid:{x:-10,y:2,w:2,h:1},bg:"p-bg-ferry",ledge:"stone",bgm:"explore",width:1700}},
    openings:{"cloud-pier":[
      {id:"to-bridge",dir:"right",to:"bridge",at:"edge-pier"},
      {id:"ferry",dir:"right",to:"trunk-hall",at:"to-pier",pass:"boat",x:1030,w:200,land:[880,GROUND_Y],
        ready:boatReady,needMsg:WAIT,fresh:()=>!Castle.gateStatus("pro-01").open, /* 城門沒開：船是唯一的路，給金色驚嘆號 */
        refuse:room=>room.say("船夫",ferrymanFace(room.s),[S.tutorialDone?WAIT:STORY.eggs.ferry])} /* 彩蛋：身子沒暖就想搭船 */
    ]}
  });
})();
