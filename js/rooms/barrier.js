/* barrier.js — v94 擋路的實體（清單：docs/v94/空氣牆清單.md）
   左右出口只要有條件（機關、伏擊、守衛戰……）擋著，房裡又沒有自己的擋路物，就在出口落下鐵柵；解開就升起。
   牆（room.walls）的約定：
     wall.art  ＝看得到的那樣東西（遊戲物件或陣列；Graphics 沒有外框，寫成 {o,top,bottom}，高度相對 o.y）
     wall.gap  ＝斷口本身就看得出過不去（深淵、斷橋）
     wall.shake＝撞上去時輕輕震一下（選用）
   新的牆一定要給 art 或 gap，tests/visible-walls-v94.cjs 會掃全城。 */
const BARRIER={key:"p93-shutter",path:"assets/hd84/shutter.webp",
  w:56,half:38,        /* 出口鐵柵：寬、牆從房邊往房內的厚度（人停在房邊內 56，正好貼著柵） */
  glow:.38,            /* 再疊一層加亮：深色牆前才看得出是鐵柵，不是牆上的線腳 */
  tall:270,high:150,   /* 地面出口、高台出口的柵欄高 */
  rise:420,drop:220,
  crypt:0xb9d8cc};     /* 第 1 章墓穴：染成跟骨拱同一色 */

const Barrier={
  /* 一座鐵柵（容器原點＝底部中央）。比原圖高很多時，中段直欄一節一節接下去，花紋才不會被拉長 */
  build(s,x,bottom,h,{w=BARRIER.w,depth=8.1,tint,shade=true}={}){
    const box=s.add.container(x,bottom).setDepth(depth).setSize(w,h);box.gateH=h;
    if(shade)box.add(s.add.rectangle(0,0,w-4,h-8,0x05060f,.74).setOrigin(.5,1)); /* 襯一層暗底，深色牆前也看得清楚 */
    const add=(y,oy,sx,sy,crop)=>{
      const im=s.add.image(0,y,BARRIER.key).setOrigin(.5,oy).setScale(sx,sy);
      if(crop)im.setCrop(0,crop[0],crop[2],crop[1]);
      if(tint)im.setTint(tint);box.add(im);
      const lit=s.add.image(0,y,BARRIER.key).setOrigin(.5,oy).setScale(sx,sy).setBlendMode(Phaser.BlendModes.ADD).setAlpha(BARRIER.glow);
      if(crop)lit.setCrop(0,crop[0],crop[2],crop[1]);
      if(tint)lit.setTint(tint);box.add(lit);
    };
    if(s.textures.exists(BARRIER.key)){
      const src=s.textures.get(BARRIER.key).getSourceImage(),sx=w/src.width;
      if(h<=src.height*sx*1.4)add(0,1,sx,h/src.height);
      else{ /* 頂花 48px、下緣尖刺 40px 照原比例，中間的直欄分節 */
        const head=Math.round(src.height*.2),foot=Math.round(src.height/6),band=src.height-head-foot,mid=h-(head+foot)*sx;
        const n=Math.max(1,Math.round(mid/(band*sx))),part=mid/n,sy=part/band;
        for(let i=0;i<n;i++)add(-h+head*sx+i*part-head*sy,0,sx,sy,[head,band+1,src.width]);
        add(-h,0,sx,sx,[0,head,src.width]);
        add(0,1,sx,sx,[src.height-foot,foot,src.width]);
      }
    }else{ /* 圖沒載到也要看得見 */
      const g=s.add.graphics();
      for(let i=0;i<4;i++){const bx=-w/2+4+i*(w-12)/3;g.fillStyle(0x3a3f55,1).fillRect(bx,-h,5,h);g.fillStyle(0x9fb2cc,.9).fillRect(bx,-h,2,h)}
      for(const y of [-h,-h*.55,-14])g.fillStyle(0x56627e,1).fillRect(-w/2,y,w,9);
      box.add(g);
    }
    return box;
  },
  /* 撞上去：晃兩下（減少動態就不晃；晃著的時候不重來） */
  shake(s,o){
    if(!o?.active||!o.visible||s.fxReduced||o.shaking||s.tweens.isTweening(o))return;
    const x=o.x;o.shaking=true;
    s.tweens.add({targets:o,x:x+3,duration:45,yoyo:true,repeat:2,onComplete:()=>{o.x=x;o.shaking=false}});
  },
  /* art 看得到的部分佔哪一段高度 [上,下]；整個看不到回 null */
  span(art){
    let top=Infinity,bottom=-Infinity;
    for(const a of [].concat(typeof art==="function"?art():art||[])){
      const o=a?.o||a;
      if(!o?.active||!o.visible||o.alpha<=.5)continue;
      let y0,y1;
      if(a.o){y0=o.y+a.top;y1=o.y+a.bottom}
      else if(o.gateH){y0=o.y-o.gateH;y1=o.y}
      else{const r=o.getBounds?.();if(!r)continue;y0=r.y;y1=r.y+r.height}
      top=Math.min(top,y0);bottom=Math.max(bottom,y1);
    }
    return bottom>top?[top,bottom]:null;
  },
  /* 這樣東西有沒有擋在高度 y（腳底）那一層的路上：要蓋到站在那裡的人身上，只在腳下的（例如腳下的石崖）不算 */
  reaches(art,y){const r=this.span(art);return !!r&&Math.min(r[1],y)-Math.max(r[0],y-110)>=40}
};

Object.assign(Passage,{
  /* 左右出口的共用鐵柵：Passage.attach 對每一個側邊出口呼叫一次，之後每格照通行判定開關 */
  barrier(room,st,op,width){
    const s=room.s,right=op.dir==="right",y=this.y(op),high=y<GROUND_Y-120;
    let h=high?BARRIER.high:BARRIER.tall;
    /* 同一側上面還有出口：地面的柵欄不能高過那一層的腳下 */
    for(const o of this.openings(room.key))if(o!==op&&o.dir===op.dir&&o.kind!=="door"&&!this.isPass(o)&&this.y(o)<y)h=Math.min(h,y-this.y(o)-16);
    /* 盡頭旁邊有比柵欄還高的石台：柵欄一起加高，站在上面的人才不會撞到看不見的牆 */
    if(!high&&h===BARRIER.tall){
      const tops=(ZONES.rooms[room.key].steps||[]).filter(p=>right?p.x2>width-130:p.x1<130).map(p=>p.top);
      if(tops.length&&Math.min(...tops)<y-h+30)h=y-Math.min(...tops)+60;
    }
    const side={op,h,high,why:"",shut:false,want:false,fresh:true,img:null,
      x:right?width-BARRIER.w/2:BARRIER.w/2,y:y+4};
    room.walls?.push({x:right?width:0,half:BARRIER.half,solid:true,barrier:side,
      msg:()=>side.why,
      on:()=>side.shut&&s.hero.body.bottom<y+50&&(side.high||s.hero.body.bottom>y-h-10), /* 高台出口上面整段都擋（跟舊鐵柵一樣） */
      shake:()=>Barrier.shake(s,side.img),
      get art(){return side.img}});
    st.sides.push(side);
    this.barrierStep(room,side);side.fresh=true; /* 房間還沒建完（伏擊、解過的旗標）：第一格再照實際狀態定一次，不播動畫 */
  },
  /* 這一側、這個高度，房裡已經有看得到的東西擋著（石門、斷橋、能力障礙）就不用再落柵欄。
     只算「站在房間這一頭的人」：人已經在那道牆的外側（反向進來）就另外落柵 */
  covered(room,op){
    const s=room.s,W=s.worldW,right=op.dir==="right",y=this.y(op),mid=W/2,hx=s.hero.x;
    const inside=x=>right?x>mid&&hx<x:x<mid&&hx>x;
    if((room.walls||[]).some(w=>!w.barrier&&inside(w.x)&&(w.gap?y>=GROUND_Y-1&&w.on():Barrier.reaches(w.art,y))))return true;
    const g=room.routeBarrier?.();
    return !!g&&inside(g.x);
  },
  /* 同一側、這個高度已經有霧牆擋著（老師沒開、還沒走到那一區）：霧就是看得到的東西，不再疊一道柵 */
  fogged(room,op){
    const y=this.y(op);
    return !!room.fogWalls?.some(f=>f.active()&&(f.id===op.id||!f.vertical&&f.dir===op.dir&&(!f.band||y>f.band[0]&&y<=f.band[1]+4)));
  },
  /* 要不要落柵、撞上去講什麼。空字串＝不用。型態不對不算關（跟缺口的鐵柵一樣） */
  barrierWhy(room,op){
    const why=this.barred(room,op);
    return !why||this.fogged(room,op)||this.covered(room,op)?"":why;
  },
  barrierStep(room,side){
    const why=this.barrierWhy(room,side.op),want=!!why;
    if(why)side.why=why;
    if(side.fresh){side.fresh=false;this.setBarrier(room,side,want,true);return}
    if(QuestUi.open||want===side.want)return; /* 講話、演出中不改開合：解開的那一下要讓人看得到 */
    this.setBarrier(room,side,want,false);
  },
  /* now＝進房時直接定好，不播動畫。開：柵欄升完才放行；關：立刻擋住 */
  setBarrier(room,side,want,now){
    const s=room.s;side.want=want;
    if(want&&!side.img)side.img=Barrier.build(s,side.x,side.y,side.h,{tint:/^ch1/.test(room.zoneId)?BARRIER.crypt:undefined});
    const g=side.img;if(!g){side.shut=want;return}
    s.tweens.killTweensOf(g);g.shaking=false;g.setPosition(side.x,side.y).setAlpha(1);
    const instant=now||s.fxReduced;
    if(want){
      side.shut=true;g.setVisible(true);
      if(instant)return;
      g.y=side.y-side.h*.7;g.setAlpha(.2);playCue("prop-stamp",.7);
      s.tweens.add({targets:g,y:side.y,alpha:1,duration:BARRIER.drop,ease:"Quad.In",onComplete:()=>s.fxDust?.(side.x,side.y-2,.8,.6)});
      return;
    }
    if(!now&&side.shut)playCue("gate-open");
    if(instant||!side.shut){side.shut=false;g.setVisible(false);return}
    s.fxDust?.(side.x,side.y-2,1,.7);
    s.tweens.add({targets:g,y:side.y-side.h*.85,duration:BARRIER.rise,ease:"Quad.InOut",onComplete:()=>{side.shut=false;g.setVisible(false);g.y=side.y}});
    s.tweens.add({targets:g,alpha:0,delay:BARRIER.rise-110,duration:110});
  }
});
