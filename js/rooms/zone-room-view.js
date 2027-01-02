/* ZoneRoom 的畫面部分：佈景、地板、目標提示、小地圖、霧牆。 */
"use strict";
if(typeof ZoneRoom!=="undefined")Object.assign(ZoneRoom.prototype,{
  /* ---------- 場景 ---------- */
  buildScenery(reuseBg){
    const s=this.s,d=this.data;
    s.bgFore?.setVisible(false);
    if(s.textures.exists(d.bg)){
      s.bgFar.setVisible(false);s.bgMid.setVisible(false);
      const under=d.bgBase??56,im=reuseBg||s.add.image(0,GROUND_Y+under,d.bg);
      /* 換房沿用同一張背景時也要重算：兩房寬度可能不同 */
      im.setOrigin(0,1).setPosition(0,GROUND_Y+under).setScrollFactor(1).setDepth(1.2);
      {
        const scroll=d.width+s.padL+s.padR-1170; /* 背景要鋪滿鏡頭走得到的整段 */
        if(d.bgTop){ /* 主幹與渡口的背景：上緣對齊畫面頂，圖上的地板線剛好是 GROUND_Y */
          im.setOrigin(0,0).setPosition(0,0).setScale(Math.max(1,1290/im.width));
          const over=im.displayWidth-1170,sf=scroll>0?Math.min(1,over/scroll):0;
          im.setScrollFactor(sf,0);im.x=s.padL?-s.padL*sf:-(over-sf*scroll)/2;
        }else if(d.bgPin){ /* 圖上有東西要對準房間裡的位置（月光泉）：跟著場景走、不做視差。at＝那個東西在圖上的橫向比例，x＝要對到哪裡。房間外面有石牆擋著，不必鋪到那裡 */
          const {at,x}=d.bgPin,W=im.width;
          im.setScale(Math.max(1290/W,(GROUND_Y+under)/im.height));im.x=x-at*im.displayWidth;
        }else{
          im.setScale(Math.max(1290/im.width,(GROUND_Y+under)/im.height));
          const over=im.displayWidth-1170;
          if(scroll>0){const sf=over/scroll;im.setScrollFactor(sf,0);im.x=-s.padL*sf}else im.x=-s.padL-over/2;
        }
      }
      if(d.rise)FieldRoom.backdrop(s,im,d);
      if(d.smallMap)im.setScrollFactor(im.scrollFactorX,0); /* 盤面房鏡頭會往上讓，背景釘在畫面上 */
      this._bgImg=im;
      /* v94 解謎房背景提亮一階：同一張圖再疊一層加色，按原本亮度等比例變亮（暗處仍暗、不泛灰）；機關與線路畫在上面，還是最亮 */
      if(d.safe&&!d.arena)s.add.image(im.x,im.y,d.bg).setOrigin(im.originX,im.originY).setScale(im.scaleX,im.scaleY)
        .setScrollFactor(im.scrollFactorX,im.scrollFactorY).setDepth(1.21).setBlendMode(Phaser.BlendModes.ADD).setAlpha(ZONE_BG_LIFT).setName("bg-lift");
    }else if(d.bg){
      /* 貼圖逾時／載入失敗備援：畫石牆底色，絕不出現空背景 */
      s.bgFar.setVisible(false);s.bgMid.setVisible(false);
      this._bgImg=s.add.rectangle((d.width+s.padR-s.padL)/2,270,Math.max(1290,d.width+s.padL+s.padR+400),560,0x16192e,1).setDepth(1.2);
      if(d.smallMap)this._bgImg.setScrollFactor(1,0);
    }
    for(const {from,to} of d.gaps||[]){for(const im of stonePit(s,from,to))im.setDepth(2.2);pitShards(s,from,to,2.27)}
  },
  plate(x,y,text){
    const t=this.s.add.text(x,y,text,{fontFamily:FLOAT_FONT,fontSize:"19px",fontStyle:"bold",color:"#fff4d6",stroke:"#120a1c",strokeThickness:5,padding:{top:2,bottom:2}}).setOrigin(.5).setDepth(9.2);
    this.plates.push({t,x,y0:y});return t;
  },
  /* 水滴、月亮、鐘：三條路各一個圖案 */
  emblem(x,y,kind,lit){
    const g=this.s.add.graphics({x,y}).setDepth(9);
    g.fillStyle(0x0d1230,.92).fillCircle(0,0,19);g.lineStyle(2.5,lit?0xf3d27a:0x8a90ad,1).strokeCircle(0,0,19);
    this.drawIcon(g,kind,0,0,1,lit?{drop:0x6fd0ff,moon:0xffd27a,bell:0xffe27a}[kind]:0x9aa2bc);
    return g;
  },
  drawIcon(g,kind,x,y,k,color){
    g.fillStyle(color,1);
    if(kind==="drop")g.fillCircle(x,y+3*k,7*k).fillTriangle(x-6.4*k,y+.4*k,x+6.4*k,y+.4*k,x,y-12*k);
    else if(kind==="moon"){ /* 弦月：外弧減內弧 */
      const pts=[];for(let a=60;a<=300;a+=20)pts.push({x:x+Math.cos(a*Math.PI/180)*10*k+2*k,y:y+Math.sin(a*Math.PI/180)*10*k});
      for(let a=280;a>=80;a-=20)pts.push({x:x+Math.cos(a*Math.PI/180)*8*k+6*k,y:y+Math.sin(a*Math.PI/180)*8.6*k});g.fillPoints(pts,true)}
    else g.fillRoundedRect(x-7*k,y-8*k,14*k,14*k,{tl:7*k,tr:7*k,bl:0,br:0}).fillRect(x-10*k,y+5*k,20*k,3*k).fillCircle(x,y+11*k,2.6*k);
  },
  addFloor(from,to){
    const s=this.s,x=(from+to)/2,g=s.add.zone(x,GROUND_Y+35,to-from,70);
    s.physics.add.existing(g,true);g.body.setSize(to-from,70);g.body.reset(x,GROUND_Y+35);s.grounds.push(g);
    (this.floors||=[]).push([from,to]);
  },
  /* ---------- 右上角小地圖：亮框＝目前在哪，實心＝去過 ---------- */
  buildMap(){
    this.mapG=this.s.add.graphics().setScrollFactor(0).setDepth(49);
    this.mapT=this.s.add.text(0,0,"",{fontFamily:FLOAT_FONT,fontSize:"15px",fontStyle:"bold",color:"#fff4d6",stroke:"#05060f",strokeThickness:4}).setOrigin(.5,0).setScrollFactor(0).setDepth(49.1);
    this.goalT=this.s.add.text(585,66,"",{fontFamily:FLOAT_FONT,fontSize:"20px",fontStyle:"bold",color:"#ffe694",stroke:"#05060f",strokeThickness:5}).setOrigin(.5,0).setScrollFactor(0).setDepth(49.1);
    this.goalBand=this.s.add.image(585,66,goalBandTex(this.s)).setOrigin(.5,0).setScrollFactor(0).setDepth(49).setVisible(false);
    this.drawMap();
  },
  /* 目標字的襯底跟著字走：字收起來、淡掉、換行，襯底一起 */
  bandGoal(){
    const g=this.goalT,b=this.goalBand;if(!b)return;
    const on=g.visible&&!!g.text&&g.alpha>.02;b.setVisible(on);
    if(on)b.setPosition(g.x,g.y-3).setDisplaySize(g.width+150,g.height+6).setAlpha(g.alpha);
  },
  /* 手機的版面放不下上方目標列，改寫在提示框下面正中間：兩邊的門、圖示和按鈕都不會被壓到 */
  drawGoal(){
    const tip=$("tutorialMsg"),said=tip.textContent;
    if(this.data?.safe){ /* 盤面房：目標寫在提示框裡（樣式在 style.css），不另外蓋在盤面上 */
      const text=this.goal();if(tip.dataset.goal!==text)tip.dataset.goal=text;
      if(this.shownGoal!==""){this.shownGoal="";this.goalT.setText("")}
      return;
    }
    if(said!==this.saidTip){ /* 手機的提示常折成兩三行：目標讓到提示框下面，不被蓋住 */
      this.saidTip=said;const c=this.s.game.canvas.getBoundingClientRect(),b=tip.getBoundingClientRect();
      this.goalT.y=b.height&&c.height&&b.top-c.top<c.height/2?Math.max(66,Math.ceil((b.bottom-c.top)*540/c.height)+2):66;
      this.fitGoal();
    }
    const text=this.goal(),el=$("hudGoal");if(text===this.shownGoal)return;
    this.shownGoal=text;this.goalT.setText(!el||getComputedStyle(el).display==="none"?text:"");this.fitGoal();
  },
  /* 長的目標會伸進左上血條或右上按鈕底下：往中間的空檔靠；空檔也放不下就移到它們下面 */
  fitGoal(){
    const g=this.goalT,c=this.s.game.canvas.getBoundingClientRect(),k=1170/c.width,m=540/c.height;g.x=585;if(!g.text||!c.width)return;
    let left=8,right=1162,low=0;
    for(const id of ["domHud","btnReset","btnMap","btnEquip","btnMenu"]){const r=$(id)?.getBoundingClientRect();if(!r?.width)continue;
      const a=(r.left-c.left)*k,z=(r.right-c.left)*k,end=(r.bottom-c.top)*m;if(end<=g.y)continue;
      if(z<585)left=Math.max(left,z+8);else right=Math.min(right,a-8);low=Math.max(low,end)}
    const half=g.width/2;
    if(right-left>=g.width)g.x=Math.max(left+half,Math.min(right-half,585));else if(low)g.y=Math.ceil(low)+4;
  },
  /* 手機站上高台，頭和頭上的符號會頂到上方提示框：提示框改到腳下那條地板帶（樣式在 style.css），壓到人的目標字先收起來 */
  makeRoom(b){
    if(this.data?.safe)return; /* 盤面房的提示幾秒就收起來，不用搬到腳下（腳下是把手） */
    const high=b.bottom<240;
    if(high!==this.heroHigh){this.heroHigh=high;document.body.classList.toggle("hero-high",high);this.saidTip=null}
    /* 看的是頭和頭上符號跟那行字有沒有真的疊在一起（腳不必很高：站在門台上符號就頂到了） */
    const s=this.s,cam=s.cameras.main,g=this.goalT,m=s.heroMark,
      top=Math.min(b.top-10,m?.kind?m.im.y-m.im.displayHeight:Infinity)-cam.scrollY;
    const near=Math.abs(s.hero.x-cam.scrollX-g.x)<g.width/2+30&&top<g.y+g.height&&b.bottom-cam.scrollY>g.y;
    g.setAlpha(near?0:1);this.bandGoal();
  },
  /* 手機：寬房的鏡頭停在房尾時，拉桿或名牌會轉到左下搖桿底下（鏡頭再怎麼限制都會有一支在那裡）。
     沒在按搖桿時讓搖桿淡下去，看得見底下有什麼 */
  yieldStick(time){
    if(isDesktop()||time<(this.stickAt||0))return;this.stickAt=time+150;
    const base=$("joyBase");if(!base)return;
    const view=this.s.cameras.main.worldView,c=this.s.game.canvas.getBoundingClientRect(),b=base.getBoundingClientRect(),k=c.width/1170,m=c.height/540;
    document.body.classList.toggle("stick-yield",this.things.some(t=>{
      if(!t.use)return false;
      const x=c.left+(t.x-view.x)*k,y=c.top+((t.base??GROUND_Y)-40-view.y)*m;
      return x>b.left-20&&x<b.right+20&&y>b.top-20&&y<b.bottom+20;
    }));
  },
  nodeOf(key){return ZONES.rooms[key]?.node??key},
  /* 盤面房的高台貼著畫面頂：站上去鏡頭往上讓一點，人不鑽到血條和按鈕底下（最多讓到地面貼著畫面下緣） */
  liftView(dt){
    if(!this.data.smallMap)return;
    const s=this.s,b=s.hero.body;
    if(b.blocked.down||b.touching.down)this.standY=b.bottom;
    const want=Math.max(-ZONE_LIFT.max,Math.min(0,(this.standY??GROUND_Y)-ZONE_LIFT.feet)),now=this.lift||0;
    if(want===now)return;
    this.lift=Math.abs(want-now)<.5?want:now+(want-now)*Math.min(1,dt/160);
    s.cameras.main.setBounds(-s.padL,this.lift,s.worldW+s.padL+s.padR,540); /* 邊界高度剛好一個畫面，鏡頭就停在 lift */
  },
  /* 人站上右上高台、飛到小地圖底下時，小地圖慢慢淡掉，看得見人 */
  fadeMap(dt=16){
    if(!this.mapG)return;
    if(typeof CastleMap!=="undefined"&&CastleMap.active())CastleMap.miniHere(this);
    const small=!!this.data.smallMap,s=this.s,cam=s.cameras.main,a=this.mapArea||ZONE_MAP,x=s.hero.x-cam.scrollX,top=s.hero.body.bottom-cam.scrollY-(small?170:140);
    const want=x+50>a.x&&top<a.bottom?.2:small?.8:1,now=this.mapG.alpha,k=Math.abs(want-now)<.02?want:now+(want-now)*Math.min(1,dt/90);
    if(k!==now){this.mapG.setAlpha(k);this.mapT.setAlpha(k)}
  },
  drawMap(){ /* Y 要讓開右上角的地圖、裝備、選單鈕（手機上鈕比較大） */
    /* 有盤面的房：小地圖整塊縮成右上角的小圖示、收掉房名，不蓋到盤面右上的機關；一般房照原樣 */
    const small=!!(this.data.smallMap||this.data.things?.some(t=>t.type==="puzzle")),k=small?.42:1;
    const dx=this.mapDx=SafeArea.shiftLeft(this.s.game,1150); /* 右邊有瀏海的手機：整塊往左讓 */
    this.mapG.setScale(k).setPosition(1150*(1-k)-dx,96*(1-k)).setAlpha(small?.8:1);this.mapT.setVisible(!small);
    this.mapArea=small||dx?{x:1150-(1150-ZONE_MAP.x)*k-(small?4:0)-dx,top:ZONE_MAP.top,bottom:ZONE_MAP.top+(ZONE_MAP.bottom-ZONE_MAP.top)*k+(small?4:0)}:ZONE_MAP; /* 名牌要讓開的範圍跟著縮 */
    if(typeof CastleMap!=="undefined"&&CastleMap.active()){CastleMap.drawMini(this);return} /* v84 跟大地圖同一份資料 */
    const z=typeof Castle!=="undefined"?Castle.zone(this.zoneId):null;
    const mapData=z?.map&&Object.keys(z.map).length?z.map:ZONES.map;
    const links=z?.links?.length?z.links:ZONES.links;
    const icons=z?.icons&&Object.keys(z.icons).length?z.icons:ZONES.icons;
    const g=this.mapG.clear(),w=zoneWorld(this.zoneId),X=986,Y=114,cell=([c,r])=>[X+c*46,Y+r*26];
    g.fillStyle(0x070a1c,.74).fillRoundedRect(X-24,Y-18,188,110,9);g.lineStyle(1.5,0xc9a227,.7).strokeRoundedRect(X-24,Y-18,188,110,9);
    g.lineStyle(2,0x6c7398,.8);for(const [a,b] of links){if(!mapData[a]||!mapData[b])continue;const [x1,y1]=cell(mapData[a]),[x2,y2]=cell(mapData[b]);g.lineBetween(x1,y1,x2,y2)}
    for(const id in mapData){
      const [x,y]=cell(mapData[id]),here=id===this.nodeOf(this.key),seen=w.seen.some(k=>this.nodeOf(k)===id);
      g.fillStyle(here?0xf3d27a:seen?0x4a63a8:0x171c36,1).fillRoundedRect(x-17,y-10,34,20,4);
      g.lineStyle(here?2.5:1.2,here?0xfff4d6:0x8a93b8,1).strokeRoundedRect(x-17,y-10,34,20,4);
      const icon=icons[id];
      if(icon)this.drawIcon(g,icon,x,y,.62,w.keys.includes(icon)?0xffe27a:here?0x3a1d08:0xc8cde4);
    }
    this.mapT.setText(this.mapTitle).setPosition(X+70-dx,Y+66);
  },
  /* 霧牆與高處出口鎖牆：
     - 水平開口（left／right）：未開放＝邊緣整面實心霧牆；機關、伏擊等條件擋著＝落下的鐵柵（barrier.js）。
     - 垂直開口（up／down）：不可在房內切出整面牆（會把房間切成兩半），只記錄開口位置／尺寸的霧狀態並攔截觸發。 */
  buildOpenWalls(){
    this.fogWalls=[];
    if(typeof CASTLE==="undefined"||!CASTLE.on||typeof Castle==="undefined")return;
    const s=this.s,w=this.data.width||1170,ops=Castle.openings(this.key);
    for(const op of ops){
      const vertical=op.dir==="up"||op.dir==="down";
      if(Passage.isPass(op))continue; /* 缺口與升降籠：擋路物（鐵柵、鐵板）由 passage.js 畫 */
      const toZone=op.to?Castle.zoneOf(op.to):op.zone; /* 沒有 to＝那一區還沒做好：路口看得到，霧一直在 */
      if(toZone&&toZone!==this.zoneId&&!op.grate){
        const fx=vertical?(op.x??w/2):(op.dir==="right"?w-16:16);
        const fw=vertical?(op.w||90):36;
        const fh=vertical?(op.h||110):op.band?op.band[1]-op.band[0]:GROUND_Y; /* band＝[上,下]：霧只擋這一段高度 */
        const fy=vertical?(op.y??GROUND_Y)-fh/2:op.band?op.band[0]+fh/2:GROUND_Y/2;
        const fog={id:op.id,dir:op.dir,x:fx,y:op.y??GROUND_Y,w:fw,h:fh,zoneId:toZone,vertical,band:vertical?null:op.band||null,
          reason:()=>!op.to?op.needMsg||"這條路還在整修。":Castle.gateStatus(toZone).reason||op.needMsg,
          active:()=>!op.to||!Castle.gateStatus(toZone).open||!!(op.ready&&!op.ready()), /* ready：對面那一區還沒走到這裡 */
          sprite:null};
        fog.sprite=typeof CastleMap!=="undefined"?CastleMap.fogSprite(s,fog):s.add.rectangle(fx,fy,fw,fh,0x8ea4d8,.38).setDepth(7.6);
        this.fogWalls.push(fog);
        if(!vertical)this.walls.push({x:fx,half:18,solid:true,isFog:true,fog,on:op.band?()=>fog.active()&&s.hero.body.bottom>op.band[0]&&s.hero.body.bottom<op.band[1]+40:fog.active});
      }
      /* 垂直開口還是舊式樓梯／豎井的：站到跟前按上就走（v93 不畫箭頭、不冒驚嘆號） */
      if(vertical&&op.to&&op.kind!=="door"&&Number.isFinite(op.x)){ /* 還沒做好的上下路口只有霧牆，按上由霧牆說原因 */
        this.things.push({id:op.id,type:"passage",x:op.x,base:op.y??GROUND_Y,r:(op.w||90)/2,def:op,
          mark:()=>"",use:()=>this.takeOpening(op)});
      }
    }
    this.syncFogWalls();
  },
  syncFogWalls(){
    for(const fog of this.fogWalls||[]){
      const on=fog.active();
      if(typeof CastleMap!=="undefined")CastleMap.setFog(this,fog,on);else fog.sprite?.setVisible?.(on);
    }
  },
});
