"use strict";
/* v94 受擊箱（T-07）：hero.body（人形 42×74）照舊只管地形、缺口、換房、拾取與機關；
   「怪、守衛、Boss、投射物、陷阱打不打得到主角」一律看這一個。腳底對齊 body.bottom，大小照畫面上的人（站姿約 150 px 高）。
   新的攻擊判定請用 heroHurtBox()，不要直接讀 hero.body 的寬高與 top。 */
const HURT_BODY={
  "人":{w:46,h:122,low:92,guard:114},
  "狼":{w:84,h:54},
  "蝙蝠":{w:46,h:44},
  "霧":{w:50,h:80}
};
/* 畫面明顯變矮的下蹲格：攻城師第三下與地裂的砸地（跳躍圖的蹲、落地格在 heroLowPose 裡看） */
const HURT_LOW=[[/^hero42-builder-[mf]-atk3$/,[3,4,5]],[/^hero42-builder-[mf]-quake$/,[6,7]]];
/* 頭上有石台時，往上多出來的部分只到石台底下：踏面往下這麼多以內算石板 */
const HURT_SLAB=18;

if(typeof BattleScene!=="undefined"&&BattleScene)Object.assign(BattleScene.prototype,{
  heroLowPose(){
    const v=this.heroVisual;if(this.form!=="人"||!v)return false;
    const key=v.texture.key,n=Number(v.frame.name);
    if(key===this.heroJumpSheet)return this.jumpTilts?n===HERO_JUMP_ART.crouch||n===HERO_JUMP_ART.land:n===0||n===5;
    return HURT_LOW.some(([re,list])=>re.test(key)&&list.includes(n));
  },
  heroHurtBox(){
    const b=this.hero.body,spec=HURT_BODY[this.form]||HURT_BODY["人"],x=b.center.x,bottom=b.bottom;
    let height=spec.h;
    if(this.form==="人"){
      if(this.dash?.hold==="guard")height=spec.guard;
      if(this.heroLowPose())height=spec.low;
    }
    let top=bottom-height;
    /* 不隔著地板被打到：人整個站在某片石台下面時，受擊箱不穿過它（但至少還有原本的碰撞箱那麼高） */
    for(const p of this.ledges||[])
      if(p.top<bottom-40&&x>=p.x1&&x<=p.x2)top=Math.max(top,Math.min(p.top+HURT_SLAB,b.top));
    return {x,left:x-spec.w/2,right:x+spec.w/2,top,bottom,width:spec.w,height:bottom-top,centerY:(top+bottom)/2};
  },
  /* 小怪近身：上下方向碰不碰得到（margin＝兩個框之間可以隔多遠） */
  heroInReach(m,margin){
    const hit=this.heroHurtBox();
    return hit.top<m.body.bottom+margin&&hit.bottom>m.body.top-margin;
  },
  /* 飛行中的信件／咒卷／赤焰：每個物理步看一次有沒有碰到受擊箱（取代原本和 hero.body 的 overlap） */
  stepHurt(){
    const list=this.letters?.children&&this.letters.getChildren();
    if(!list?.length||!this.hero?.body?.enable)return;
    let hit=null;
    for(const l of list.slice()){
      const b=l.body;if(!l.active||!b?.enable)continue;
      hit??=this.heroHurtBox();
      if(b.right<=hit.left||b.x>=hit.right||b.bottom<=hit.top||b.y>=hit.bottom)continue;
      this.letterHit(l);
    }
  }
});
