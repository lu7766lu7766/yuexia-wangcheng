"use strict";
/* v97 升級強化（docs/設計稿_v97_成長有感與難度.md C 段）：5／10／15／20 級各二選一，三職業共用選擇、效果依職業套用。
   原本自動的小好處（level.js LEVEL_PERKS）保留。選擇存在 S.hero.picks（每班一份，level.js validHero 檢查）；
   用「試用等級」挑的另外記在 S.trialPicks，不會弄髒真正的存檔。「不倒」用掉記在 S.hero.spent。
   加成規則：沉重、接招、崩天和裝備的「攻擊 +x%」同一池相加（不連乘）；沉重、接招只給普攻，崩天只給大絕。Boss 護盾上限不受影響。 */
const TALENT_AT=[5,10,15,20];
const TALENT_NUM={heavy:.25,wide:1.2,riposte:.5,riposteMs:1500,chargeNeed:400,ward:.65,wardMs:1500,endureMs:1200,ruin:.25,echo:.7,
 ultEdge:{builder:1.2,mechanic:1.25}, /* 大絕保底（見 ultMul）；法師的大絕本來就遠勝普攻，不加 */
 reap:{builder:[8,10],mechanic:[7,8],appraiser:[6,12]}}; /* [回血, 回魔]：血量、大絕耗魔差很多，各職業各給一個數字，換算成「血條／大絕幾分之幾」三職差不多 */
const TALENT_SKILL={builder:"防禦擋下攻擊",mechanic:"爆衝",appraiser:"聚氣滿半秒"};
const TALENT_ROWS={
 5:{title:"第三下",a:{id:"heavy",name:"沉重",desc:()=>"普攻第三下傷害 +25%"},b:{id:"wide",name:"開闊",desc:()=>"普攻第三下打得到的範圍 +20%"}},
 10:{title:"職技",a:{id:"riposte",name:"接招",desc:job=>TALENT_SKILL[job]+"之後 1.5 秒內，下一下普攻 +50%"},
  b:{id:"ward",name:"護身",desc:job=>"用職技"+({builder:"（放開防禦）",mechanic:"（爆衝）",appraiser:"（聚氣）"})[job]+"後 1.5 秒，受傷 −35%"}},
 15:{title:"保命",a:{id:"endure",name:"不倒",desc:()=>"致命一擊改成剩 1 點血並短暫無敵；到存檔燈或月光泉恢復"},
  b:{id:"reap",name:"斬獲",desc:job=>"擊倒怪物回 "+TALENT_NUM.reap[job][0]+" 血、"+TALENT_NUM.reap[job][1]+" 魔"}},
 20:{title:"大絕",a:{id:"ruin",name:"崩天",desc:()=>"大絕傷害 +25%"},b:{id:"echo",name:"餘韻",desc:()=>"大絕耗魔 −30%"}}};
const TALENT_OF=Object.fromEntries(TALENT_AT.flatMap(at=>["a","b"].map(side=>[TALENT_ROWS[at][side].id,{at,side}])));
const Talents={
  armed:0, /* 裝備頁「再按一次確定」的那一格（"5a"） */
  wideCache:new WeakMap(),
  picks(){return (trialHeroLv()?S.trialPicks:S.hero.picks)||{}},
  has(id){const t=TALENT_OF[id];return heroLv()>=t.at&&this.picks()[t.at]===t.side},
  /* 已經到級、還沒選的 */
  pending(){const p=this.picks(),lv=heroLv();return TALENT_AT.filter(at=>lv>=at&&!p[at])},
  /* 第一次選隨時可以；改選只能在月光泉（試用等級是拿來試的，隨時可以改） */
  canRedo(){return !!trialHeroLv()||typeof atSpring==="function"&&atSpring()},
  choose(at,side){
    if(!TALENT_AT.includes(at)||side!=="a"&&side!=="b"||heroLv()<at)return false;
    const now=this.picks()[at];
    if(now===side||now&&!this.canRedo())return false;
    const next={...this.picks(),[at]:side};
    if(trialHeroLv())S.trialPicks=next;else S.hero.picks=next;
    return true;
  },
  /* ---------- 傷害與耗魔 ---------- */
  atk(s,hit){
    if(hit.spell)return this.has("ruin")?TALENT_NUM.ruin:0;
    if(s.form!=="人")return 0;
    return (hit.stage===2&&this.has("heavy")?TALENT_NUM.heavy:0)+(hit.riposte?TALENT_NUM.riposte:0);
  },
  /* 大絕保底（最高守則：大絕要勝過同時間的普攻）。普攻因為武器、淬鍊、沉重、接招變快變重，大絕跟著補上：
     ①手上的武器普攻比基本款重多少、整套裝備讓一輪三連擊快多少（出手和喘息），取大的那個，大絕就加重多少；
     ②選了「第三下」或「職技」的強化（哪一邊都一樣）再加重一份。
     ③血少時攻擊加成的裝備（怒氣類）只加普攻，大絕也補同一份。
     只乘在大絕的傷害上，Boss 護盾上限不看它。 */
  ultMul(s){
    const edge=TALENT_NUM.ultEdge[s.cfg.jobKey];
    if(!edge)return 1;
    const dmg=s.arm?.tune?.dmg,p=this.picks(),lv=heroLv();
    const cycle=([a,b,c],rest)=>(a.cancel||a.dur)+(b.cancel||b.dur)+c.dur+(c.rest||0)*rest;
    return Math.max(1,dmg?(dmg[0]+dmg[1]+dmg[2])/3:1,cycle(WEAPONS[s.cfg.jobKey].stages,1)/cycle(s.weapon().stages,s.gear.rest))*(lv>=5&&p[5]||lv>=10&&p[10]?edge:1)*(s.hp<s.maxhp*.4?1+(s.gear.rage||0):1);
  },
  cost(){return this.has("echo")?TALENT_NUM.echo:1},
  /* 開闊：第三下的範圍放大，特效跟著同一份資料畫，判定和畫面一致。人與武器的大小不動 */
  weapon(w){
    if(!w||!this.has("wide"))return w;
    let out=this.wideCache.get(w);
    if(out)return out;
    const k=TALENT_NUM.wide,st={...w.stages[2],wide:k},grow=v=>Math.round(v*k);
    if(st.ring)st.ring={...st.ring,front:grow(st.ring.front),r:grow(st.ring.r),ry:grow(st.ring.ry),wide:k};
    if(st.reach)st.reach=grow(st.reach); /* 盜賊：扳手丟得更遠 */
    if(st.proj){if(st.blast)st.blast=grow(st.blast);else st.range=grow(st.range)} /* 法師：爆炸更大；不會爆的杖改成射得更遠 */
    out={...w,stages:[w.stages[0],w.stages[1],st]};
    this.wideCache.set(w,out);
    return out;
  },
  /* ---------- 職技：接招、護身 ---------- */
  ready(s){
    if(!this.has("riposte"))return;
    if(!(s.time.now<s.riposteUntil))s.gearText("接招！","#ffe9a8",160);
    s.riposteUntil=s.time.now+TALENT_NUM.riposteMs;
  },
  blocked(s){if(s.cfg.jobKey==="builder")this.ready(s)},
  /* 一次爆衝／聚氣／防禦結束（被打斷的不算） */
  skillEnd(s,d){
    const now=s.time.now;
    s.wardUntil=now+TALENT_NUM.wardMs;
    if(d.hold==="charge"&&now-d.startedAt>=TALENT_NUM.chargeNeed||!d.hold&&s.cfg.jobKey==="mechanic")this.ready(s);
  },
  sync(s){
    const d=s.dash||null,was=s.talentDash||null;
    if(d===was)return;
    s.talentDash=d;
    if(was&&!s.dead&&!(s.time.now<s.hurtUntil))this.skillEnd(s,was);
  },
  /* 每幀一次 */
  update(s){
    this.sync(s);
    if(!(s.time.now<this.dotAt)){this.dotAt=s.time.now+400;this.dot()}
    else if(this.dotAt-s.time.now>400)this.dotAt=0; /* 換房、重開場景後時鐘歸零 */
  },
  /* 出普攻的那一下：接招的加成掛在這一次揮擊的每一個判定上 */
  swing(s){
    this.sync(s);
    if(!(s.time.now<s.riposteUntil)||!this.has("riposte"))return;
    s.riposteUntil=0;
    for(const h of s.attacks)if(h.seq===s.atkSeq)h.riposte=true;
    if(s.boomerang&&s.boomerang.out.seq===s.atkSeq)s.boomerang.out.riposte=s.boomerang.back.riposte=true;
  },
  ward(s){return this.has("ward")&&(s.dash||s.time.now<s.wardUntil)?TALENT_NUM.ward:1},
  /* ---------- 保命：不倒、斬獲 ---------- */
  /* 致命的那一下：先用「不倒」，下一次才輪到鳳凰羽，兩個不會一次吃掉 */
  endure(s){
    const own=trialHeroLv()?S:S.hero,key=own===S?"trialSpent":"spent"; /* 試用等級的另外記，不弄髒真正的存檔 */
    if(own[key]||!this.has("endure"))return false;
    own[key]=true;s.hp=1;s.invulnUntil=Math.max(s.invulnUntil,s.time.now+TALENT_NUM.endureMs);
    s.gearText("不倒！","#ffd08a",170);s.fxRing(s.hero.x,s.hero.body.center.y,0xffd98a,1.8);playCue("hero-revive");s.drawHud();save();
    return true;
  },
  /* 存檔燈、月光泉、倒下後重新開始 */
  refill(){delete S.hero.spent;delete S.trialSpent},
  kill(job){return this.has("reap")?TALENT_NUM.reap[job]:[0,0]},
  /* ---------- 提醒與畫面 ---------- */
  /* 升級當下不跳視窗：接在升級那一行後面 */
  notice(at){return TALENT_ROWS[at]&&!this.picks()[at]?"到「裝備 → 等級」可以選一個強化。":""},
  dot(){
    const on=this.pending().length>0;
    for(const el of document.querySelectorAll('#btnEquip,[data-ico="equip"],[data-main-tab="equip"]'))el.classList.toggle("talent-dot",on);
    /* 暫停選單的字左右已經被遊標、花牌用掉，亮點用獨立的一顆 */
    for(const el of document.querySelectorAll(".ui-char-nav [data-ico=equip]")){let i=el.querySelector(".talent-mark");if(on&&!i){i=document.createElement("i");i.className="talent-mark";i.setAttribute("aria-hidden","true");el.append(i)}else if(!on)i?.remove()}
  },
  /* 裝備畫面的「等級」分頁：四列二選一，左邊的小字是原本就有的小好處 */
  pane(){
    const lv=heroLv(),job=S.job,p=this.picks(),redo=this.canRedo();
    const rows=TALENT_AT.map(at=>{
      const row=TALENT_ROWS[at],open=lv>=at,perk=LEVEL_PERKS.find(x=>x[0]===at)?.[1]||"";
      const opt=side=>{const o=row[side],on=p[at]===side,locked=!open||!!p[at]&&!on&&!redo,armed=this.armed===at+side;
        return `<button type="button" class="talent-opt${on?" picked":""}${armed?" armed":""}" data-talent="${at}${side}" aria-pressed="${on}" ${locked?"disabled":""} onclick="Talents.tap(${at},'${side}')"><b>${o.name}${on?`<i>已選</i>`:armed?`<i>再按一次</i>`:""}</b><span>${o.desc(job)}</span></button>`};
      const state=!open?"升到 Lv "+at+" 開放":!p[at]?"選一個":redo?"可以改選":"改選到月光泉";
      return `<li class="${open?"on":""}${open&&!p[at]?" todo":""}"><p><b>Lv ${at}　${row.title}</b><small>${perk}</small><em>${state}</em></p>${opt("a")}${opt("b")}</li>`}).join("");
    return `<ol class="level-perks talent-rows">${rows}</ol>${TALENT_NUM.ultEdge[job]?`<p class="talent-note">選了「第三下」或「職技」的強化，大絕也會跟著加重。</p>`:""}`;
  },
  tap(at,side){
    const key=at+side;
    if(heroLv()<at||this.picks()[at]===side||this.picks()[at]&&!this.canRedo())return;
    if(this.armed!==key){this.armed=key;renderEquip();$("equip").querySelector(`[data-talent="${key}"]`)?.focus({preventScroll:true});return}
    this.armed=0;
    if(!this.choose(at,side))return;
    playCue("gear-equip");gearChanged(`[data-talent="${key}"]`);this.dot();
  },
  /* 月光泉卡片的「重選強化」 */
  openPicks(){this.armed=0;openTools("equip");gearTabSet("level")}
};
