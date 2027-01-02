/* 換職業：在歇腳間的月光泉隨時可以換，不必先打贏守衛（使用者 2026-12-30 決定）。換之前把三個職業的武器與數值擺在一起比。
   S.jobPass 是舊版「打贏才有一次機會」的紀錄，只為了舊存檔與旅誌密語照樣讀寫而留著，不再影響能不能換。 */
function canSwapJob(){return Teacher.trial()||atSpring()}
/* 這個職業現在拿得出什麼：best＝最稀有的那把；use＝換過去會拿的（換過武器就尊重原本的選擇） */
function jobKit(job){
 const all=GEAR.filter(g=>g.slot==="weapon"&&g.job===job),own=all.filter(gearOwned);
 const best=own.reduce((a,g)=>g.rare>a.rare?g:a),worn=gearById(wornId("weapon",job)),use=worn.base?best:worn;
 return {job,all,own,best,use,score:best.rare*10+own.length,
  stats:heroNumbers(gearMods([...wornGear().filter(g=>g.slot!=="weapon"),use]),use.id,job)}}
/* 武器最好的職業；大家一樣好就不標 */
function bestJob(kits){const top=Math.max(...kits.map(k=>k.score)),win=kits.filter(k=>k.score===top);return win.length===1?win[0].job:""}
let jobPick="",jobGender="男版",jobFocus=null;
function openJobPanel(){
 const p=$("jobPanel");if(!p||!canSwapJob()||!p.classList.contains("hidden"))return;
 jobFocus=document.activeElement;jobPick=S.job;jobGender=S.gender;p.classList.remove("hidden");if(battleScene)pauseExplore();
 renderJobPanel();$("jobStay").focus({preventScroll:true})}
function closeJobPanel(resume=true){
 const p=$("jobPanel");if(!p||p.classList.contains("hidden"))return;
 p.classList.add("hidden");jobFocus?.blur?.();jobFocus=null;document.activeElement?.blur?.();if(resume)resumeExplore()}
function renderJobPanel(){
 const kits=Object.keys(JOBS).map(jobKit),top=bestJob(kits),show=["生命","攻擊","攻速","暴擊率"],num=v=>parseFloat(v)||0;
 const shared=wornGear().filter(g=>g.slot!=="weapon"&&!g.base);
 const most=Object.fromEntries(show.map(n=>[n,Math.max(1,...kits.map(k=>num(k.stats.find(([x])=>x===n)[1])))])); /* 長條以三職最高的為滿格，一眼比得出來 */
 $("jobNow").innerHTML=`現在是 <b>${JOBS[S.job].name}・Lv ${heroLv()}</b>。等級、變身和其他裝備${shared.length?"（"+shared.map(g=>g.name).join("、")+"）":""}都帶得走，只有武器不同。<br>想換回來，再到月光泉就行。`;
 $("jobCards").innerHTML=kits.map(k=>{const j=JOBS[k.job],r=GEAR_RARE[k.best.rare],now=k.job===S.job;
  return `<button type="button" class="job-card${k.job===jobPick?" pick":""}" data-job="${k.job}" aria-pressed="${k.job===jobPick}" onclick="pickSwap('${k.job}')">
   <span class="job-art"><img src="${heroPortrait(k.job+"-"+(jobGender==="男版"?"m":"f"))}" alt=""><canvas data-doll="${k.job}" role="img" aria-label="${j.name}拿著${k.use.name}"></canvas></span>
   <span class="job-info"><span class="job-name"><b>${j.name}</b>${now?`<i class="job-tag">目前</i>`:""}${top===k.job?`<i class="job-tag best">武器最好</i>`:""}<small>${j.pick}</small></span>
   <span class="job-stats">${show.map(n=>{const v=k.stats.find(([x])=>x===n)[1];return `<span>${n}<i style="--v:${Math.round(num(v)/most[n]*100)}%"></i><b>${v}</b></span>`}).join("")}</span>
   <span class="job-best r${k.use.rare}"><img src="${gearIcon(k.use)}" alt=""><span>${k.use.name}<small>武器 ${k.own.length}/${k.all.length}・最好的是${r.name}</small></span></span>
   <span class="job-arms">${k.own.map(g=>`<img class="r${g.rare}" src="${gearIcon(g)}" alt="${g.name}" title="${g.name}">`).join("")}${"<i></i>".repeat(Math.max(0,k.all.length-k.own.length))}</span></span></button>`}).join("");
 paintJobs(kits);
 const go=$("jobGo"),same=jobPick===S.job&&jobGender===S.gender;
 go.disabled=same;go.textContent=same?"點別的職業，或換男女":"換成"+JOBS[jobPick].name+"（"+jobGender.slice(0,1)+"）";
 $("jobStay").textContent="維持"+JOBS[S.job].name;
 for(const g of["男版","女版"])$(g==="男版"?"jobMale":"jobFemale").setAttribute("aria-pressed",String(jobGender===g))}
/* 卡片上的人＝換過去以後的樣子：穿現在這一身、拿他那把武器。三張用同一個框與倍率，人才會一樣大；畫好之前先看到全身像 */
const JOB_DOLL={zoom:2,left:8,top:2,w:264,h:308};
function paintJobs(kits){
 for(const k of kits){const cv=$("jobCards").querySelector(`[data-doll="${k.job}"]`);cv.width=JOB_DOLL.w*JOB_DOLL.zoom;cv.height=JOB_DOLL.h*JOB_DOLL.zoom;
  paintDoll(cv,{job:k.job,gender:jobGender,weapon:k.use.id,floor:false,...JOB_DOLL}).then(ok=>{if(ok)cv.parentElement.classList.add("worn")})}}
function pickSwap(job){if(!Object.hasOwn(JOBS,job))return;jobPick=job;renderJobPanel();$("jobCards").querySelector(`[data-job="${job}"]`)?.focus({preventScroll:true})}
function pickSwapGender(g){jobGender=g;renderJobPanel()}
function swapJob(){
 if(!canSwapJob()||!Object.hasOwn(JOBS,jobPick)||jobPick===S.job&&jobGender===S.gender)return; /* 只換男女也可以（使用者 2027-01-02） */
 const kit=jobKit(jobPick);
 if(battleScene?.mode==="explore"&&battleScene.hero?.active)S.posX=Math.round(battleScene.hero.x); /* 換完站在原地 */
 const resting=atSpring(),at=resting?Math.round(battleScene.hero.x):0,here=battleScene?.quest?.key,back=resting?here&&isSpringRoom(here)?{room:here}:battleScene.cfg.back:undefined;
 if(typeof activeQuestId!=="undefined")activeQuestId=null;
 if(jobPick!==S.job)S.loot.wear.weapon[jobPick]=kit.use.id; /* 只換男女就留著手上那把 */
 S.job=jobPick;S.gender=jobGender;
 closeJobPanel(false);if(bossArenaOn){resetBattleInput();BossUi.hide()}
 save();playCue("gear-equip");
 if(resting){applySkillIcons(S.job);refreshChar();AudioSfx.prepare(S.job);enterRest(at,back)}else enterExplore(true)} /* 在歇腳間轉職：留在泉水旁 */
