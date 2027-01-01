"use strict";
/* v97 淬鍊（docs/設計稿_v97_成長有感與難度.md E 段）：鍛造碎片把手上的裝備淬鍊到 +1、+2。
   每一階「好處的部分」+15%（倍率只放大超過 1 的那一截；武器的特效加強），壞處不變，角色身上的武器造型與大小不變。
   不淬鍊的兩樣：掉寶機率（不可以改掉寶率）、對 Boss 護盾的上限（shield／critShield／cap／capAdd）。
   存在 S.loot.temper={裝備代號:1|2}（gear.js validLoot 檢查）。載入順序：gear.js 之後。 */
const TEMPER={step:.15,cost:[8,20],max:2};
const TEMPER_SAY={
  atk:(v,p)=>"攻擊 +"+p(v-1),magic:(v,p)=>"魔法 +"+p(v-1),speed:(v,p)=>"移動 +"+p(v-1),hp:(v,p)=>"生命 +"+p(v-1),
  taken:(v,p)=>"受到傷害 −"+p(1-v),cost:(v,p)=>"耗魔 −"+p(1-v),rest:(v,p)=>"重擊喘息 −"+p(1-v),form:(v,p)=>"變身耗魔 −"+p(1-v),
  killHp:v=>"擊倒回 "+v+" 生命",killMp:v=>"擊倒回 "+v+" 魔力",crit:(v,p)=>"暴擊率 +"+p(v),critMul:(v,p)=>"暴擊傷害 +"+p(v),
  regen:v=>"每秒回魔 +"+v,rage:(v,p)=>"生命低於四成時攻擊 +"+p(v),air:(v,p)=>"跳起來攻擊 +"+p(v),dodge:(v,p)=>"閃開機率 "+p(v),
  thorn:(v,p)=>"反彈傷害 "+p(v),heart:(v,p)=>"愛心回復 +"+p(v),xp:(v,p)=>"戰鬥經驗 +"+p(v)};
const Temper={
  level(id){return typeof S!=="undefined"&&S?.loot?.temper?.[id]||0},
  /* 序章最多 +1；打贏第 1 章任一守衛後 +2 */
  cap(){return typeof Chapter1!=="undefined"&&Object.keys(Chapter1.STAGES).some(Chapter1.cleared)?TEMPER.max:1},
  /* 這件的 mod 淬鍊到 lv 階之後的樣子 */
  mod(g,lv=this.level(g.id)){
    const m=g.mod||{};
    if(!lv)return m;
    const k=1+TEMPER.step*lv,round=v=>Math.round(v*1000)/1000,out={...m};
    for(const [key,v] of Object.entries(m)){
      if(["atk","magic","speed","hp"].includes(key)){if(v>1)out[key]=round(1+(v-1)*k)}
      else if(["taken","cost","rest","form"].includes(key)){if(v<1)out[key]=round(Math.max(.05,1-(1-v)*k))}
      else if(["killHp","killMp"].includes(key)){if(v>0)out[key]=v+Math.max(lv,Math.round(v*TEMPER.step*lv))} /* 回血回魔是整數，每階至少多 1 */
      else if(["crit","critMul","regen","rage","air","dodge","thorn","heart","xp"].includes(key)){if(v>0)out[key]=round(v*k)}
    }
    return out;
  },
  /* 有沒有可以加強的好處（基本裝備、只有掉寶機率的沒有） */
  can(g){
    if(!g)return false;
    const a=g.mod||{},b=this.mod(g,1);
    return !!a.revive||!!WEAPON_TUNE[g.id]||Object.keys(a).some(k=>a[k]!==b[k]);
  },
  /* gearMods 算完之後補兩個數字：Boss 護盾只認沒淬鍊的魔法倍率；鳳凰羽淬鍊後復活的血比較多 */
  finish(m,list,sets){
    m.capMagic=[...list,...sets].reduce((n,{mod})=>n*(mod?.magic||1),1);
    const bird=list.find(g=>g.mod?.revive);
    m.reviveK=bird?1+TEMPER.step*this.level(bird.id):1;
    return m;
  },
  /* 武器特效：只放大「好的那一邊」，跟同職業沒調整的數值比 */
  tune(id,lv=this.level(id)){
    const tune=WEAPON_TUNE[id]||null,g=gearById(id);
    if(!tune||!lv||!g?.job)return tune;
    const k=1+TEMPER.step*lv,t={...tune,temper:lv,k},base=WEAPONS[g.job].stages,spell=MAGIC[g.job];
    const more=(v,from)=>v>from?Math.round(from+(v-from)*k):v,less=(v,from)=>v<from?Math.round(from-(from-v)*k):v;
    if(t.dmg)t.dmg=t.dmg.map(v=>v>1?Math.round((1+(v-1)*k)*1000)/1000:v);
    if(t.pace)t.pace=t.pace.map(v=>v<1?Math.round((1-(1-v)*k)*1000)/1000:v);
    if(t.reach>0)t.reach=Math.round(t.reach*k);
    if(t.rest)t.rest=less(t.rest,base[2].rest);
    if(t.throwReach)t.throwReach=more(t.throwReach,base[2].reach);
    if(t.range)t.range=t.range.map((v,i)=>more(v,base[i].range));
    if(t.blast)t.blast=t.blast.map((v,i)=>more(v,base[i].blast));
    if(t.quake)t.quake=more(t.quake,300);
    if(t.magicCost)t.magicCost=less(t.magicCost,spell.cost);
    if(t.magicCd)t.magicCd=less(t.magicCd,spell.cd);
    if(t.fx==="poison")t.venom=(t.venom||6)*k;
    return t;
  },
  /* 特效裡的整數好處（回血、回魔）：多出來的零頭存著，滿 1 才給，長期剛好多 15%／階 */
  extra(s,n){
    const k=s.arm?.tune?.k||1;
    s.temperBank=(s.temperBank||0)+n*(k-1);
    const got=Math.floor(s.temperBank+1e-9);s.temperBank-=got;
    return n+got;
  },
  /* 第 1 章的怪與守衛給的碎片加倍 */
  scrapMul(){
    const key=typeof battleScene!=="undefined"&&battleScene?.quest?.key;
    if(!key||typeof Castle==="undefined")return 1;
    return Castle.zone(Castle.zoneOf(key))?.chapter==="ch1"?2:1;
  },
  /* ---------- 裝備畫面 ---------- */
  badge(id){const lv=this.level(id);return lv?`<i class="temper-plus">+${lv}</i>`:""},
  /* 好處寫成實際數字：「攻擊 +20.7%、擊倒回 7 生命」。武器的特效不是單一數字，只說加強多少 */
  says(g,lv){
    const a=g.mod||{},b=this.mod(g,lv),pct=v=>Math.round(v*1000)/10+"%",out=[];
    for(const k of Object.keys(a))if(a[k]!==b[k]&&TEMPER_SAY[k])out.push(TEMPER_SAY[k](b[k],pct));
    if(WEAPON_TUNE[g.id])out.push("武器特效加強 "+Math.round(TEMPER.step*lv*100)+"%");
    if(a.revive)out.push("復活時的血多 "+Math.round(TEMPER.step*lv*100)+"%");
    return out.join("、");
  },
  note(g){
    const lv=this.level(g.id),next=gearOwned(g)&&this.can(g)&&lv<this.cap()?this.says(g,lv+1):"";
    return (lv?`<span class="temper-note">淬鍊 +${lv}：${this.says(g,lv)}</span>`:"")+(next?`<span class="temper-note next">再淬鍊：${next}</span>`:"");
  },
  button(g){
    if(!g||!gearOwned(g)||!this.can(g))return "";
    const lv=this.level(g.id);
    const off=text=>`<button type="button" class="temper-btn" disabled>${text}</button>`;
    if(lv>=TEMPER.max)return off("已淬鍊到頂");
    if(lv>=this.cap())return off("第 1 章守衛打贏後可再淬鍊");
    return `<button type="button" class="temper-btn" data-temper="${g.id}" onclick="Temper.upgrade('${g.id}')" ${S.loot.scraps>=TEMPER.cost[lv]?"":"disabled"}>淬鍊 +${lv+1}<small>${TEMPER.cost[lv]} 碎片</small></button>`;
  },
  upgrade(id){
    const g=gearById(id),lv=this.level(id);
    if(!g||!gearOwned(g)||!this.can(g)||lv>=this.cap()||S.loot.scraps<TEMPER.cost[lv])return false;
    S.loot.scraps-=TEMPER.cost[lv];
    S.loot.temper={...S.loot.temper,[id]:lv+1};
    gearPick=id;playCue("gear-equip");gearChanged(`[data-gear="${id}"]`);
    return true;
  }
};
