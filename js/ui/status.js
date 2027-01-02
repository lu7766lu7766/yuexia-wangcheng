/* 「狀態」頁（選單與上方頁籤）：等級、經驗值、目前的等級上限，以及每一區還差什麼才能把上限往上推。
   使用者 2027-01-02：「缺少經驗值跟等級上限，還有解鎖的辦法，應該在選單加個狀態」。
   只管畫；規則在 js/hero/level.js（heroCap、capZones、capLeft），強化在 js/hero/talents.js，人像在 js/hero/doll.js。樣式在 css/status.css */
"use strict";
const Status=(()=>{
 /* 五區各自的進度：打贏守衛＝三格全滿；還沒打贏＝照解開的機關先給一、兩格 */
 function zones(){
  const open=capZones(),lit=validLit(S.lit),full=HERO_LEVEL.capRoom;
  return ROOMS.map(r=>{
   if(lit.includes(r.id))return {name:r.name,got:full,full,text:"守衛已打贏",done:true};
   const z=open.find(o=>o.name===r.name)||{done:0,total:0},left=capLeft(z.done,z.total);
   return {name:r.name,got:capStep(z.done,z.total),full,count:z.total?"機關 "+z.done+"／"+z.total:"",
    text:left&&z.total?"再解開 "+left+" 間機關，上限 +1":"打贏守衛，上限 +"+(full-capStep(z.done,z.total))};
  });
 }
 function level(){
  const h=S.hero,lv=heroLv(),max=HERO_LEVEL.max,cap=heroCapNow(),need=heroNeed(h.lv),full=lv>=max,stuck=!full&&h.lv>=cap&&h.xp>=need-1;
  return {lv,max,cap,pct:heroBar().pct,stuck,
   xp:full?"已經滿級":"經驗值 "+h.xp+"／"+need,
   next:full?"每一招都練到頂了":stuck?"經驗值存滿了，上限提高就會升級":"再 "+(need-h.xp)+" 升到 Lv "+(h.lv+1)};
 }
 function render(){
  const el=$("view-status");if(!el||!JOBS[S.job])return;
  const j=JOBS[S.job],v=level(),todo=Talents.pending().length,picks=Talents.picks(),nums=heroNumbers(gearMods(),wornId("weapon")).slice(0,6);
  const steps=Array.from({length:v.max},(_,i)=>`<i class="${i<v.lv?"got":i<v.cap?"open":""}"></i>`).join("");
  const skills=TALENT_AT.map(at=>{const row=TALENT_ROWS[at],side=picks[at];return `<li class="${side?"on":v.lv>=at?"todo":""}"><b>Lv ${at}</b><span>${side?row[side].name:v.lv>=at?"可以選了":"還沒開放"}</span></li>`}).join("");
  el.innerHTML=`<section class="st-who" aria-label="角色">
   <h3>${j.name}</h3>
   <div class="st-doll"><canvas id="statusDoll" width="528" height="616" role="img" aria-label="${j.name}目前的樣子"></canvas></div>
   <dl>${nums.map(([k,n])=>`<div><dt>${k}</dt><dd>${n}</dd></div>`).join("")}</dl>
  </section>
  <section class="st-main">
   <div class="st-level"><b class="st-lv">Lv ${v.lv}</b>
    <div><p><b>${v.xp}</b><span class="${v.stuck?"st-stuck":""}">${v.next}</span></p>
     <div class="st-bar" role="progressbar" aria-label="經驗值" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${v.pct}"><i style="width:${v.pct}%"></i></div></div></div>
   <div class="st-cap"><p><b>等級上限 Lv ${v.cap}</b><span>${v.cap>=v.max?"已經全部打開":"最高可以開到 Lv "+v.max}</span></p><div class="st-steps" aria-hidden="true">${steps}</div></div>
   <div class="st-zones"><h4>怎麼提高等級上限</h4><ul>${zones().map(z=>`<li class="${z.done?"done":""}"><b>${z.name}</b><span class="st-pips" aria-label="已經加了 ${z.got} 級，最多 ${z.full} 級">${"<i class=\"on\"></i>".repeat(z.got)}${"<i></i>".repeat(z.full-z.got)}</span><small>${z.count||""}</small><em>${z.text}</em></li>`).join("")}</ul></div>
   <div class="st-skills"><h4>升級強化</h4><ul>${skills}</ul><button type="button" class="${todo?"primary":""}" onclick="Talents.openPicks()">${todo?"去選強化（"+todo+"）":"看強化"}</button></div>
   <p class="st-foot">打倒怪物、打贏守衛都有經驗值；每升一級，生命與攻擊 +2%。</p>
  </section>`;
  paintDoll($("statusDoll"),{job:S.job,gender:S.gender,zoom:2,left:8,top:2,floor:false});
 }
 return {render,zones,level};
})();
