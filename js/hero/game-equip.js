/* 原 game.js 拆出，載入順序見 index.html，不可調換。
   本檔：裝備頁：部位選單、紙娃娃、角色數值、鍛造。 */
"use strict";
/* ===== v65 裝備畫面：左邊是穿好裝備的角色與數值，右邊選部位、點一下就換上；沒拿到的看得到從哪裡來 ===== */
let gearTab="weapon",gearPick=null,gearNew=new Set();
function heroNumbers(m,weaponId,job=S.job){
 const j=JOBS[job],tune=Temper.tune(weaponId),w=tuneWeapon(WEAPONS[job],tune),base=WEAPONS[job],pct=v=>Math.round(v*100)+"%",lvl=levelMul(heroLv());
 const spell=tune?.magicCost||MAGIC[job].cost,rest=w.stages[2].rest*m.rest,power=w.stages[0].dmg/base.stages[0].dmg;
 return [["生命",heroMaxHp(m,job)],["攻擊",Math.round(j.atk*m.atk*power*lvl)],["攻速",pct(base.stages[0].dur/w.stages[0].dur)],
  ["暴擊率",pct(critRate(j.crit+m.crit+(tune?.crit||0)))],["暴擊傷害","×"+((j.critMul||2)+m.critMul).toFixed(1)],["受到傷害",pct(m.taken)],["移動",pct(m.speed)],
  ["重擊喘息",(rest/1000).toFixed(2)+"秒"],["魔法傷害",pct(m.magic)],["魔法耗魔",Math.round(spell*m.cost*Talents.cost())],["每秒回魔",8+m.regen],["掉寶機率","×"+(1+Math.min(m.luck,LOOT.luck)).toFixed(2).replace(/0$/,"")]]}
const num=v=>+String(v).replace(/[^\d.-]/g,""),better=(k,v,b)=>/受到傷害|喘息|耗魔/.test(k)?num(v)<num(b):num(v)>num(b);
let eliteAgainAt=0;
const MOB_NAME={skeleton:"骷髏兵",grimoire:"飛魔書",gargoyle:"石像鬼",imp:"信件小鬼",boss:"迷途信使","pro-01":"城門守衛","pro-02":"信使大廳守衛","pro-03":"地圖室守衛","pro-04":"分揀室守衛","pro-05":"回信室守衛","ch1-stack":"疊石庭守衛","ch1-frames":"懸門畫廊守衛","ch1-giant":"石巨人之廳守衛"};
const dropFrom=g=>g.drop===LEGEND_ARM?"菁英怪與迷途信使":Object.keys(g.drop).map(k=>MOB_NAME[k]).join("、");
function gearFrom(g){return g.base?"一開始就有":g.room?"完成「"+(ROOMS.find(r=>r.id===g.room)?.name||"")+"」取得":g.how?g.how+"取得":dropFrom(g)+"會掉落"}
function gearSetOf(id){return GEAR_SETS.find(t=>t.need.includes(id))}
function renderEquip(){
 const el=$("equip");if(!el)return;
 const j=JOBS[S.job],worn=wornGear(),wid=wornId("weapon"),base=heroNumbers(GEAR_BASE,"w-"+S.job+"-0"),now=heroNumbers(gearMods(worn),wid),sets=gearSets(worn);
 const all=GEAR.filter(g=>g.slot===gearTab&&(!g.job||g.job===S.job)),list=all.filter(gearOwned),keep=$("equip").querySelector(".gear-cards")?.dataset.tab===gearTab?$("equip").querySelector(".gear-cards").scrollTop:null,pick=list.find(g=>g.id===gearPick)||list.find(g=>gearWorn(g.id))||list[0];
 const tabs=[...GEAR_SLOTS,["relic","變身"],["level","等級"]].map(([slot,label])=>{
  const g=slot==="relic"||slot==="level"?null:gearById(wornId(slot)),n=GEAR.filter(x=>x.slot===slot&&(!x.job||x.job===S.job)&&gearNew.has(x.id)).length;
  const img=slot==="relic"?"assets/hd94/ui/ico-wolf.webp":g?gearIcon(g):"";
  return `<button type="button" role="tab" data-gear-tab="${slot}" class="gear-tab${slot===gearTab?" on":""}${slot==="level"&&Talents.pending().length?" talent-dot":""}" aria-selected="${slot===gearTab}" onclick="gearTabSet('${slot}')">${img?`<img src="${img}" alt="">`:slot==="level"?`<i class="gear-lvico">${heroLv()}</i>`:`<i class="gear-none"></i>`}<span>${label}${n?`<sup>${n}</sup>`:""}</span></button>`}).join("");
 const card=g=>{const on=gearWorn(g.id);
  return `<button type="button" class="gear-card r${g.rare}${on?" on":""}${g===pick?" pick":""}" data-gear="${g.id}" aria-pressed="${on}" onclick="pickGear('${g.id}')"><img src="${gearIcon(g)}" alt=""><b>${g.name}</b><em>${g.good}</em>${Temper.badge(g.id)}${on?`<i class="gear-tag">穿著</i>`:gearNew.has(g.id)?`<i class="gear-tag new">新</i>`:""}</button>`};
 const relics=()=>Object.entries(RELICS).map(([k,r])=>{const un=relicUnlocked(k),lv=relicLevel(k);
  return `<div class="gear-relic${un?"":" locked"}"><img src="assets/hd94/ui/ico-${k}.webp" alt=""><p><b>${r.form}・${r.name}</b><em>${un?r.tiers[lv-1].desc:"還沒拿到，"+ABILITY_SEARCH+`<i>${ABILITY_LURE[k]}</i>`}</em></p>
   <span class="gear-lv">${gearTrial()&&un?[1,2,3].map(n=>`<button type="button" class="${n===lv?"on":""}" aria-pressed="${n===lv}" aria-label="${r.form} 等級 ${n}" onclick="setTrialLevel('${k}',${n})">${n}</button>`).join(""):un?"Lv"+lv+(lv<3?`<button type="button" class="up" aria-label="${r.form} 升到 Lv ${lv+1}" onclick="upgradeRelic('${k}')" ${(S.moonShards||0)>=UPGRADE_COST?"":"disabled"}>升級・${UPGRADE_COST} 碎片</button>`:""):""}</span></div>`}).join("");
 const detail=g=>{if(!g)return `<div class="gear-detail"><p><span>還沒有打到這個部位的裝備。打倒怪物、守衛和 Boss 都有機會掉。</span></p></div>`;
  const on=gearWorn(g.id),set=gearSetOf(g.id),mate=set&&gearById(set.need.find(id=>id!==g.id));
  const act=on&&!["charm","aura"].includes(g.slot)?"":`<button type="button" class="${on?"":"primary"}" onclick="pickGear('${g.id}')">${on?"卸下":"換上"}</button>`;
  return `<div class="gear-detail r${g.rare}"><p><b>${g.name}</b><small>${GEAR_RARE[g.rare].name}</small><span class="${g.base?"":"plus"}">${g.good}</span>${g.bad?`<span class="minus">${g.bad}</span>`:""}${Temper.note(g)}${set&&gearOwned(mate)?`<span class="set${sets.includes(set)?" on":""}">搭配「${mate.name}」：${set.desc}</span>`:""}<span class="from">${gearFrom(g)}</span></p>${act}${Temper.button(g)}</div>`};
 const pool=forgePool(S.loot,gearTab,S.job),cost=forgeCost(pool);
 el.innerHTML=`<section class="gear-hero" aria-label="角色與數值">
  <h3>${j.name}・Lv ${heroLv()}<small>${sets.map(t=>"套裝・"+t.name).join(" ")}</small></h3>
  <canvas class="gear-doll" id="gearDoll" width="300" height="330" role="img" aria-label="${j.name}穿著${worn.map(g=>g.name).join("、")}"></canvas>
  <dl class="gear-stats">${now.map(([k,v],i)=>`<div class="${v===base[i][1]?"":better(k,v,base[i][1])?"up":"down"}"><dt>${k}</dt><dd><b>${v}</b></dd></div>`).join("")}</dl>
 </section>
 <section class="gear-main">
  <p id="gearStatus" role="status" hidden></p>
  <div class="gear-tabs" role="tablist" aria-label="裝備部位">${tabs}</div>
  ${gearTab==="level"?levelPane():gearTab==="relic"?`<div class="gear-relics" role="group" aria-label="變身遺物">${relics()}<div class="gear-relic${airJumpUnlocked()?"":" locked"}"><img src="assets/hd92/ability/item-boots.webp" alt=""><p><b>二段跳・月影之靴</b><em>${airJumpUnlocked()?"空中再按一次跳。":"還沒拿到，"+ABILITY_SEARCH+`<i>${ABILITY_LURE.airJump}</i>`}</em></p></div></div>`:`<div class="gear-cards" data-tab="${gearTab}" role="group" aria-label="點一下換上">${list.map(card).join("")}</div>${detail(pick)}`}
  ${gearTab==="level"?`<p class="gear-foot">等級只影響戰鬥，不影響答題，和課堂 EXP 分開計算；三個職業共用。</p>`:`<p class="gear-foot">${gearTab==="relic"?"":`已收集 <b>${list.length}</b>／${all.length} 件　鍛造碎片 ${S.loot.scraps} 片${pool.length&&!gearTrial()?`<button type="button" class="gear-forge" onclick="craftGear()" ${S.loot.scraps>=cost?"":"disabled"}>鍛造一件新的（${cost} 片）</button>`:"　"}`}${gearTab==="relic"?(gearTrial()?"教師測試可以試用變身。":"月光碎片 "+(S.moonShards||0)+" 枚，3 枚升一階變身。"):gearTrial()?"教師版測試：全部可換。":""}<span>裝備只影響戰鬥，不影響答題。</span></p>`}
 </section>`;
 if(typeof UI94!=="undefined")UI94.afterEquip(el,{all,pick}); /* v94：剪影、大圖、差異 */
 const box=el.querySelector(".gear-cards");
 if(box){if(keep!==null)box.scrollTop=keep;else box.querySelector(".pick")?.scrollIntoView({block:"nearest"})}
 drawDoll();}
/* 等級頁：目前等級、再多少經驗升級、升級加什麼、里程碑；測試期間可直接試各等級 */
function levelPane(){
 const h=S.hero,lv=heroLv(),bar=heroBar(),cap=heroCapNow(),pct=n=>"+"+Math.round((levelMul(n)-1)*100)+"%",trial=trialHeroLv(),max=HERO_LEVEL.max;
 const next=trial?"試用等級中，不累積經驗；按「實際」回到練到的 Lv "+h.lv:lv>=max?"已經滿級":lv>=cap?(h.xp<heroNeed(lv)-1?"還能再存 "+(heroNeed(lv)-1-h.xp)+" 經驗；":"經驗存滿了；")+"目前最高 Lv "+cap+(heroCap(validLit(S.lit).length+1,lv)>cap?"，打贏這一區的守衛可到 Lv "+heroCap(validLit(S.lit).length+1):"，要再打贏更多守衛才能提高"):"再 "+(heroNeed(lv)-h.xp)+" 經驗升級；目前最高可到 Lv "+cap;
 return `<div class="level-pane"><div class="level-top"><b class="level-now${lv>=max?" lv-max":""}">Lv ${lv}</b><div><div class="level-bar" role="progressbar" aria-label="戰鬥經驗" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${bar.pct}"><i style="width:${bar.pct}%"></i></div><p>${next}</p></div></div>
  <p class="level-gain">打倒怪物、點亮房間、擊破封印都有經驗。每升一級生命與攻擊各 +2%，並回滿生命與魔力。目前累計：生命 ${pct(lv)}、攻擊 ${pct(lv)}</p>
  ${Talents.pane()}
  ${TRIAL.on?`<div class="gear-lv level-trial" role="group" aria-label="試用等級"><span>測試期間試等級</span><button type="button" class="${trial?"":"on"}" aria-pressed="${!trial}" onclick="setTrialHeroLv(0)">實際</button>${HERO_LEVEL.trial.map(n=>`<button type="button" class="lv ${n===trial?"on":""}" aria-pressed="${n===trial}" onclick="setTrialHeroLv(${n})">${n}</button>`).join("")}</div>`:""}</div>`}
/* 畫出穿好裝備的角色：和場上同一張待機圖、同一個握點、同一套換色 */
const dollImages=new Map();const dollFails=new Map();let DOLL_WAIT_MS=18000;
function dollImage(src){let p=dollImages.get(src);if(!p)dollImages.set(src,p=new Promise(done=>{const im=new Image();
 const n=dollFails.get(src)||0,fail=()=>{clearTimeout(slow);dollFails.set(src,n+1);if(dollImages.get(src)===p)dollImages.delete(src);done(null)},slow=setTimeout(()=>{im.onload=im.onerror=null;im.src="";fail()},DOLL_WAIT_MS); /* 連線卡住沒有回應也算失敗：中斷並清掉，才能重抓 */
 im.onload=()=>{clearTimeout(slow);done(im)};im.onerror=fail;im.src=n?src+(src.includes("?")?"&":"?")+"again="+n:src}));return p} /* 失敗過就換個查詢字串：同一網址會排在卡住的那一條後面 */
const pendingSceneImages=new Map();
function loadTransientImage(src){
 let p=pendingSceneImages.get(src);if(p)return p;
 const n=dollFails.get(src)||0;
 p=new Promise(done=>{
  const im=new Image();let settled=false;
  const finish=res=>{if(settled)return;settled=true;clearTimeout(slow);if(pendingSceneImages.get(src)===p)pendingSceneImages.delete(src);done(res)};
  const fail=()=>{dollFails.set(src,n+1);finish(null)};
  const slow=setTimeout(()=>{im.onload=im.onerror=null;im.src="";fail()},DOLL_WAIT_MS);
  im.onload=()=>finish(im);im.onerror=fail;im.src=n?src+(src.includes("?")?"&":"?")+"again="+n:src;
 });
 pendingSceneImages.set(src,p);return p;
}
let dollTurn=0;
async function drawDoll(){
 const cv=$("gearDoll"),turn=++dollTurn,sheet=heroSheetKey(),art=sheet.slice(5),wid=wornId("weapon"),dye=gearById(wornId("outfit"))?.dye;
 if(!cv)return;
 const hat=HatLayer.worn(),pet=SpiritLayer.worn(),shoe=BootLayer.worn(),[body,arm,cap,spirit,slipper]=await Promise.all([dollImage(HERO_STAND_DIR(sheet)+sheet+"-idle.webp"),dollImage(weaponFile(wid,sheet)),hat&&dollImage(hat.file),pet&&dollImage(pet.file),shoe&&dollImage(shoe.file)]);
 if(turn!==dollTurn||!cv.isConnected||!body)return;
 const ctx=cv.getContext("2d"),k=.86,[fx,fy]=HERO_POSES[art].idle[1],X=152,Y=304,tone=slot=>{const t=gearById(wornId(slot))?.tone;return t===undefined?null:"#"+t.toString(16).padStart(6,"0")};
 const glow=(x,y,rx,ry,color,a)=>{ctx.save();ctx.translate(x,y);ctx.scale(1,ry/rx);ctx.globalCompositeOperation="lighter";const g=ctx.createRadialGradient(0,0,0,0,0,rx);g.addColorStop(0,color);g.addColorStop(1,color+"00");ctx.globalAlpha=a;ctx.fillStyle=g;ctx.fillRect(-rx,-rx,rx*2,rx*2);ctx.restore()};
 ctx.clearRect(0,0,cv.width,cv.height);
 glow(X,Y,120,26,"#4a62c8",.5);
 const own=document.createElement("canvas");own.width=body.width;own.height=body.height;
 const o=own.getContext("2d",{willReadFrequently:true});o.drawImage(body,0,0);
 if(dye){const d=o.getImageData(0,0,own.width,own.height);dyePixels(d.data,S.job,dye);o.putImageData(d,0,0)}
 const [ax,ay,deg]=WEAPON_ANCHORS[art].idle[0],drawArm=()=>{if(!arm)return;
  const t=document.createElement("canvas");t.width=t.height=192;const q=t.getContext("2d");q.drawImage(arm,0,0);if(S.job==="mechanic")q.clearRect(83,0,26,192);
  const z=k*WEAPON_SCALE*2*(WEAPON_TUNE[wid]?.size||1);ctx.save();ctx.translate(X+(ax-fx)*k,Y+(ay-fy)*k);ctx.rotate(deg*Math.PI/180);ctx.scale(z,z);ctx.drawImage(t,-96,-96);ctx.restore();
  t.width=t.height=0};
 const front=WEAPON_FRONT[art]===true;
 HaloLayer.draw(ctx,art,X,Y,fx,fy,k);
 if(!front)drawArm();
 ctx.drawImage(own,X-fx*k,Y-fy*k,own.width*k,own.height*k);
 own.width=own.height=0;
 BootLayer.draw(ctx,slipper,art,X,Y,fx,fy,k);
 if(cap)HatLayer.draw(ctx,cap,art,X,Y,fx,fy,k);
 if(front)drawArm();
 const charm=tone("charm");if(charm){glow(X-104,Y-232,40,40,charm,spirit?.5:1);glow(X-104,Y-232,13,13,"#ffffff",spirit?.25:.95)}
 if(spirit)ctx.drawImage(spirit,X-128,Y-256,48,48);
}
function gearTabSet(slot){gearTab=slot;gearPick=null;Talents.armed=0;renderEquip();$("equip").querySelector(`[data-gear-tab="${slot}"]`)?.focus({preventScroll:true})}
function gearChanged(focus){save();battleScene?.applyGear?.();updateSkillUI();renderEquip();
 if(focus)$("equip").querySelector(focus)?.focus({preventScroll:true})}
/* 點裝備卡：有的就換上；光靈與光環再點一次卸下；沒有的只看說明 */
async function pickGear(id){const g=gearById(id);if(!g||g.job&&g.job!==S.job)return;
 gearPick=id;gearTab=g.slot;
 const focus=`[data-gear="${id}"]`;
 if(!gearOwned(g)||gearWorn(id)&&!["charm","aura"].includes(g.slot)){renderEquip();$("equip").querySelector(focus)?.focus({preventScroll:true});return}
 if(g.slot==="weapon"&&battleScene?.hero?.active){
  const sc=battleScene,run=S,texture=weaponTexture(id,sc.cfg.sheet);
  if(!sc.textures.exists(texture)){
   $("gearStatus")?.removeAttribute("hidden");
   if($("gearStatus"))$("gearStatus").textContent="正在準備武器…";
   if(!await sc.prepareWeapon(id)){
    if($("gearStatus"))$("gearStatus").textContent="武器尚未下載，連線後可再試。";return
   }
   if(sc!==battleScene||run!==S||gearPick!==id)return;
  }
 }
 wearGear(gearWorn(id)?null:id,g.slot);playCue("gear-equip");if(typeof UI94!=="undefined")UI94.swap();gearChanged(focus)}
function wearGear(id,slot){const w=S.loot.wear;if(slot==="weapon")w.weapon[S.job]=id;else w[slot]=id}
/* 鍛造：做出來才知道是哪一件，一定是這個部位還沒有的 */
function craftGear(){
 const pool=forgePool(S.loot,gearTab,S.job),cost=forgeCost(pool);if(!pool.length||S.loot.scraps<cost)return;
 const bag=pool.flatMap(g=>Array(g.rare===1?3:2).fill(g)),g=bag[Math.floor(Math.random()*bag.length)];
 S.loot.scraps-=cost;S.loot.own.push(g.id);gearNew.add(g.id);if(!(g.rare===3&&typeof musicJingle==="function"&&musicJingle("legend")))playCue("gear-equip");gearPick=g.id;gearChanged(`[data-gear="${g.id}"]`);$("equip").querySelector(".gear-card.pick")?.scrollIntoView({block:"nearest"})}
function setTrialLevel(key,lv){if(!gearTrial()||!RELICS[key]||![1,2,3].includes(lv))return;
 S.trialLevels={...(isRecord(S.trialLevels)?S.trialLevels:{}),[key]:lv};playCue("gear-equip");gearChanged();renderRelicPanel()}
function setTrialHeroLv(lv){if(!TRIAL.on)return;
 S.trialHeroLv=HERO_LEVEL.trial.includes(lv)?lv:0;playCue("gear-equip");gearChanged()}
