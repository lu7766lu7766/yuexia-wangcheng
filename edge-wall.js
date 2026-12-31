/* edge-wall.js — v95 房間盡頭的石牆（使用者 2026-12-31：鐘樓 3/3 明明不能往右，畫面上卻沒有牆）
   左右哪一側走不出去，那一側就砌一道牆，人停在牆面前。不用每間房自己寫：看出口資料就知道。
   只有高處有出口的那一側，牆只砌到出口腳下。
   房間中間要一段落地牆的，資料寫 pier:true（先載圖），再叫 EdgeWall.build。
   盡頭本來就有門、石崖擋著看得到的房間，在房間資料寫 edge:{left:false}；掃描在 tests/edge-walls-v95.cjs。
   地面有出口、上面又有石台靠到房邊的，寫 edge:{right:高度}：從畫面頂砌到那個高度（接在出口鐵柵上面）。 */
const EDGE_WALL={key:"edge-wall",path:"assets/hd95/edge-wall.webp",w:51,half:42,ledge:20,crypt:0xc4dccf};

const EdgeWall={
  /* 這一間哪幾側是盡頭：[{right, top}]，top＝牆頂的高度（0＝整面） */
  sides(key){
    const data=(typeof ZONES!=="undefined"&&ZONES.rooms[key])||{},out=[],sky=-(data.rise||0); /* 往上長的房間，牆也要砌到頂 */
    for(const dir of ["left","right"]){
      const set=data.edge?.[dir];
      if(set===false)continue;
      if(typeof set==="number"){out.push({right:dir==="right",top:sky,bottom:set});continue}
      const ys=Passage.allOpenings(key).filter(o=>o.dir===dir&&o.kind!=="door"&&!Passage.isPass(o)&&o.to).map(o=>Passage.y(o));
      if(ys.some(y=>y>=GROUND_Y-5))continue;
      out.push({right:dir==="right",top:ys.length?Math.max(...ys)+EDGE_WALL.ledge:sky});
    }
    return out;
  },
  /* 一段石牆：x＝靠外的那一面，right＝牆在右邊；從 top 砌到 bottom */
  build(s,x,right,top,bottom){
    const h=bottom-top,ox=right?1:0;
    if(!s.textures.exists(EDGE_WALL.key))return s.add.rectangle(x,bottom,EDGE_WALL.w,h,0x1c2230,1).setOrigin(ox,1); /* 圖沒載到也要看得見 */
    const one=(b,h)=>{const im=s.add.image(x,b,EDGE_WALL.key).setScale(.5).setFlipX(right).setOrigin(ox,1);return im.setCrop(0,im.height-h*2,im.width,h*2)};
    const full=s.textures.get(EDGE_WALL.key).getSourceImage().height/2;
    if(h<=full)return one(bottom,h);
    const parts=[];for(let b=bottom;b>top;b-=full)parts.push(one(b,Math.min(full,b-top))); /* 比一張圖高就往上接 */
    return {setDepth(d){parts.forEach(p=>p.setDepth(d));return this},setTint(c){parts.forEach(p=>p.setTint(c));return this},setVisible(v){parts.forEach(p=>p.setVisible(v));return this},setAlpha(v){parts.forEach(p=>p.setAlpha(v));return this},destroy(){parts.forEach(p=>p.destroy())}};
  },
  art(key){return this.sides(key).length||ZONES.rooms[key]?.pier?[[EDGE_WALL.key,EDGE_WALL.path]]:[]},
  attach(room,width){
    const s=room.s;
    for(const {right,top,bottom} of this.sides(room.key)){
      const base=bottom??GROUND_Y+4,h=base-top,x=right?width:0,art=this.build(s,x,right,top,base).setDepth(2.12);
      if(/^ch1/.test(room.zoneId))art.setTint?.(EDGE_WALL.crypt);
      room.walls?.push({x,half:EDGE_WALL.half,solid:true,edge:true,art:{o:art,top:-h,bottom:0},
        on:()=>bottom?s.hero.body.bottom<=bottom+1:top<=0||s.hero.body.bottom>top+12}); /* 站在高處出口那一層的人照樣走得出去；上半段牆不擋地面出口 */
    }
  }
};
