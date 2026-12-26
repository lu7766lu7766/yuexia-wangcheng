/* v77 換職業：選好就跟著走，打贏守衛或 Boss 才有一次機會換。換之前把三個職業的武器與數值擺在一起比。
   機會記在 S.jobPass（每班一份），用掉才消失。v80 起在歇腳間的月光泉轉職，選單只留給教師版（走原本的選角頁）。 */
function canSwapJob(){return Teacher.is()||!!S.jobPass}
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
 const kits=Object.keys(JOBS).map(jobKit),top=bestJob(kits),shared=wornGear().filter(g=>g.slot!=="weapon"&&!g.base),show=["生命","攻擊","攻速","暴擊率","受到傷害"];
 $("jobNow").innerHTML=`現在是 <b>${JOBS[S.job].name}・Lv ${heroLv()}</b>　點亮 ${S.lit.length}/5 房　月光碎片 ${S.moonShards||0} 枚<br>等級、變身、衣裝、靴子、光靈、光環換了職業都帶得走${shared.length?"（"+shared.map(g=>g.name).join("、")+"）":""}，只有武器不同。`;
 $("jobCards").innerHTML=kits.map(k=>{const j=JOBS[k.job],r=GEAR_RARE[k.best.rare],now=k.job===S.job;
  return `<button type="button" class="job-card${k.job===jobPick?" pick":""}" data-job="${k.job}" aria-pressed="${k.job===jobPick}" onclick="pickSwap('${k.job}')">
   <span class="job-top"><img src="assets/hd14/portrait-${k.job}-${jobGender==="男版"?"m":"f"}.webp${assetVersion}" alt=""><span><b>${j.name}</b>${now?`<i class="job-tag">目前</i>`:""}${top===k.job?`<i class="job-tag best">武器最好</i>`:""}<small>${j.role}</small></span></span>
   <span class="job-best r${k.use.rare}">拿「${k.use.name}」<small>武器 ${k.own.length}/${k.all.length}・最好的是${r.name}</small></span>
   <span class="job-arms">${k.own.map(g=>`<img class="r${g.rare}" src="${gearIcon(g)}" alt="${g.name}" title="${g.name}">`).join("")}</span>
   <span class="job-stats">${k.stats.filter(([n])=>show.includes(n)).map(([n,v])=>`<span>${n}<b>${v}</b></span>`).join("")}</span></button>`}).join("");
 const go=$("jobGo"),same=jobPick===S.job&&jobGender===S.gender;
 go.disabled=jobPick===S.job;go.textContent=same||jobPick===S.job?"點一個別的職業":"換成"+JOBS[jobPick].name+"（"+jobGender.slice(0,1)+"）";
 $("jobStay").textContent="維持"+JOBS[S.job].name;
 for(const g of["男版","女版"])$(g==="男版"?"jobMale":"jobFemale").setAttribute("aria-pressed",String(jobGender===g))}
function pickSwap(job){if(!Object.hasOwn(JOBS,job))return;jobPick=job;renderJobPanel();$("jobCards").querySelector(`[data-job="${job}"]`)?.focus({preventScroll:true})}
function pickSwapGender(g){jobGender=g;renderJobPanel()}
function swapJob(){
 if(!canSwapJob()||jobPick===S.job||!Object.hasOwn(JOBS,jobPick))return;
 const kit=jobKit(jobPick);
 if(battleScene?.mode==="explore"&&battleScene.hero?.active)S.posX=Math.round(battleScene.hero.x); /* 換完站在原地 */
 const resting=battleScene?.quest?.id==="rest",at=resting?Math.round(battleScene.hero.x):0,back=resting?battleScene.cfg.back:undefined;
 if(typeof activeQuestId!=="undefined")activeQuestId=null;
 S.loot.wear.weapon[jobPick]=kit.use.id;S.job=jobPick;S.gender=jobGender;if(!Teacher.is())S.jobPass=false;
 closeJobPanel(false);if(bossArenaOn){resetBattleInput();BossUi.hide()}
 save();playCue("gear-equip");
 if(resting){applySkillIcons(S.job);refreshChar();AudioSfx.prepare(S.job);enterRest(at,back)}else enterExplore(true)} /* 在歇腳間轉職：留在泉水旁 */
