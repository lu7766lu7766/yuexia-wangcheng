"use strict";
/* v94 第 5 輪：打寶的驚喜＋還想再玩一下。
   第一件保證、金色信鬼、稀有以上落地、撿到新裝備的小卡、解謎回報、連斬、三枚印記、「接下來」、這趟冒險、倒下提示。
   只從外面包一層，原本的流程不動；掉落率與保底（gear.js 的 LOOT）不改。印記全部由現有旗標推算，不另存。 */
const TREASURE={
 early:3,                                    /* 第一件裝備：前幾隻內一定掉 */
 impChance:.05,impGap:8,impTime:12000,       /* 金色信鬼：進有怪的房間的機率、兩次至少隔幾間、待多久 */
 impRare:[0,45,45,10],                       /* 打倒信鬼掉的稀有度：精良／稀有／傳說（%） */
 combo:3000,comboAt:5,comboMp:6,             /* 連斬：幾毫秒內接上、×幾起回魔、每隻回多少 */
 card:4000,slow:250,                         /* 小卡停多久；稀有以上落地的慢動作 */
 solveScraps:1,solveHearts:2,markScraps:8
};
/* 一般怪的死因（foes-more.js 與 foes.js 的新怪自己帶 hint） */
const DEATH_HINT={
 skeleton:["骷髏兵","牠靠近才打得到你：打兩下就退一步，或跳到牠背後。"],
 grimoire:["咒語書","丟出來的信箋可以打掉，也能跳過去；別站在遠處乾等。"],
 gargoyle:["石像鬼","牠俯衝前會先停一下：看到停住就往旁邊走。"],
 imp:["小鬼","牠飛得低的時候再出手，跳起來打最穩。"],
 guard:["守衛","看準牠抬手的預備動作再閃；牠收招喘氣的時候才是出手的機會。"],
 boss:["迷途信使","牠出招前會亮起地面記號：先離開記號，停下來的時候再打。"],
 other:["機關","先看它怎麼動，抓到空檔再過。"]
};
const ELITE_HINT={slash:"看到牠舉起武器就後退一步，等揮空再打。",dash:"牠蓄力後會直衝：跳過去。",dive:"地上出現影子就離開那一塊。",bolt:"遠遠射來的光球可以跳過，或直接衝到牠身邊。"};
const MARK_KEYS=[["guard","打贏守衛","key"],["chests","寶箱全開","chest"],["cards","知識卡全收","card"]];
const MARK_TITLE={"pro-01":"城門開路人","pro-02":"大廳總信使","pro-03":"地圖領航員","pro-04":"分揀大師","pro-05":"回信達人"};
/* 「接下來」：下一區的名字、底圖、守衛專屬裝備、一句懸念 */
const NEXT_UP=[
 {id:"pro-01",lit:1.15,name:"城門",bg:"assets/hd82/bg-court.webp",gear:"a-crown",line:"城門的燈一直亮著，可是沒有人知道今晚誰會來敲門。"},
 {id:"pro-02",name:"信使大廳",bg:"assets/hd85/bg-hall-main.webp",gear:"b-star",line:"大廳裡的信一封封寄出去，回信匣卻是空的。"},
 {id:"pro-03",lit:2.7,name:"地圖室",bg:"assets/hd86/bg-map-room.webp",gear:"a-compass",line:"地圖上有一座城被人用墨塗掉了，名冊裡卻還留著它的號碼。"},
 {id:"pro-04",name:"分揀室",bg:"assets/hd87/bg-sort-main.webp",gear:"c-phoenix",line:"退回來的信堆成小山，有一封蓋了三次印，還是沒人拆。"},
 {id:"pro-05",lit:2.6,name:"回信室",bg:"assets/hd88/bg-reply-long.webp",gear:"o11",line:"回信寫到一半，筆停在收件人那一欄。"},
 {id:"boss",name:"迷途信使",bg:"assets/hd82/bg-hall.webp",gear:"",line:"五盞燈都亮了。那位一直找不到收件人的信使，正朝大廳走來。"},
 {id:"ch1-stack",name:"石骨迴廊",bg:"assets/hd90/stack/bg-stack-yard.webp",gear:"a-cairn",line:"城的下面還有一層，石頭上刻著看不懂的記號。"},
 {id:"ch1-frames",name:"懸門畫廊",bg:"assets/hd90/frames/bg-gal-front.webp",gear:"c-nameplate",line:"畫框裡的門打得開，但不是每一扇都通往它寫的地方。"},
 {id:"ch1-giant",name:"石巨人之廳",bg:"assets/hd90/giant/bg-giant-hall.webp",gear:"o15",line:"一個沒有頭的巨人坐在廳裡，像在等誰告訴它該怎麼站起來。"}
];
const CHEST_PARTS=new Set(["chest","map-chest","reply-chest","run-reward"]);

const Treasure={
 card:null,queue:[],cardLeft:0,comboN:0,comboLeft:0,clock:0,impClock:0,room:null,roomWait:0,marks:null,owner:null,hurtBy:null,letter:null,slowTimer:0,
 /* ---- 第一件保證 ---- */
 firstDrop(scene,x,y,opts){
  const loot=S.loot,guard=Object.hasOwn(GUARD_THEME,opts.kind);
  if(guard||scene.tutorial||scene.bossFight||loot.own.some(id=>gearById(id)?.drop))return false;
  loot.early++;
  if(loot.early<TREASURE.early&&Math.random()>=1/(TREASURE.early-loot.early+1)){ /* 還沒輪到：前三隻機率均分 */
   if(opts.elite)return false; /* 菁英怪照自己的掉寶機率 */
   save();return true;
  }
  const g=this.pick(1,S.job);if(!g)return false;
  loot.dry=0;scene.spawnDrop(gainLoot(loot,g),x,y);save(true);return true;
 },
 /* 自己職業用得到的一件：先挑還沒有的 */
 pick(rare,job,rnd=Math.random){
  const all=GEAR.filter(g=>g.drop&&!g.ch&&g.rare===rare&&(!g.job||g.job===job)),fresh=all.filter(g=>!S.loot.own.includes(g.id)),list=fresh.length?fresh:all;
  return list.length?list[Math.floor(rnd()*list.length)]:null;
 },
 impRarity(rnd=Math.random){let x=rnd()*100;for(const r of [1,2,3])if((x-=TREASURE.impRare[r])<0)return r;return 1},
 /* ---- 金色信鬼 ---- */
 /* 每走進一間有怪的房間算一次：隔夠了才抽 */
 impRoll(state,rnd=Math.random){
  state.gap++;
  if(state.gap<TREASURE.impGap||rnd()>=TREASURE.impChance)return false;
  state.gap=0;return true;
 },
 quiet(q){return q?.constructor===ZoneRoom&&!q.data.arena&&!q.data.rest&&!q.ambushOn&&!q.puzzleOpen}, /* data.safe 只是手機左側留白，跟有沒有怪無關 */
 live(s){return !!s?.quest&&!!s.hero?.body&&!s.dead&&!overlayOpen()&&!QuestUi.open&&!!phaserGame?.scene.isActive("Explore")},
 watchRoom(s,dt){
  const q=s.quest;
  if(q!==this.room){this.room=q;this.roomWait=600;return}
  if(this.roomWait<=0||!this.live(s)||(this.roomWait-=dt)>0)return;
  if(!this.quiet(q)||s.tutorial||s.bossFight)return;
  if(!s.mobs.getChildren().some(m=>m.active&&!m.getData("dead")&&m.body?.enable&&!m.getData("practice")))return;
  if(this.impRoll(S.loot))this.summon(s);
  save();
 },
 /* 有怪的房間不一定有小鬼的圖，先載好再放出來 */
 summon(s){
  const q=s.quest,go=()=>{if(s.quest===q&&!s.dead&&!s.imp)this.spawnImp(s)};
  if(s.textures.exists("foe-imp-s"))return go();
  if(typeof Castle!=="undefined"&&q?.key)Castle.spareRoom(s,q.key);
  s.loadSceneImage("foe-imp-s",foeFile("imp",true),()=>s.quest===q&&!q.busy).then(go); /* 圖還沒到就換房：不要再補進來 */
 },
 spawnImp(s){
  const h=s.hero,q=s.quest,w=s.worldW,left=s.worldL||0;
  let x=h.x<(left+w)/2?Math.min(w-140,h.x+420):Math.max(left+140,h.x-420);
  const [a,b]=q.groundSpan?.(x)||[left,w];x=Phaser.Math.Clamp(x,a+60,Math.max(a+60,b-60));
  s.spawnMobs([[x,"imp",false,{}]]);
  const m=s.mobs.getChildren().at(-1);if(!m)return null;
  const hp=Math.max(1,Math.round(m.getData("hp")*1.6));
  m.setData({gold:true,noReward:true,noRespawn:true,spawnIdx:undefined,hp,maxhp:hp,goldLeft:TREASURE.impTime});
  m.setTint(0xffd34d);
  s.imp=m;
  const add=Phaser.BlendModes.ADD;
  m.goldGlow=s.add.image(x,m.y,"dress-glow").setBlendMode(add).setTint(0xffc22e).setDepth(m.depth-.1).setScale(3);
  m.goldTag=s.add.text(x,m.y-80,"金色信鬼",{fontFamily:"inherit",fontSize:"19px",fontStyle:"bold",color:"#ffe08a",stroke:"#3a2200",strokeThickness:5}).setOrigin(.5).setDepth(13);
  m.once("destroy",()=>this.dropImp(s,m)); /* 換房、重置把怪收掉時，金光跟著收 */
  playCue("goldimp-in");
  s.floatText(h.x,h.y-200,"金色信鬼！別讓牠跑了","#ffd75e",24,false,"rgba(10,12,28,.88)");
  setMsg("金色信鬼！別讓牠跑了");
  return m;
 },
 /* 逃跑：離主角遠一點；被逼到牆邊就從頭上翻到另一邊 */
 stepImp(s,m,dt){
  if(m.getData("dead")){this.dropImp(s,m);return}
  if(!m.isTinted)m.setTint(0xffd34d); /* 受擊閃光會把染色洗掉 */
  const left=m.getData("goldLeft")-dt;m.setData("goldLeft",left);
  if(left<=0){this.escape(s,m);return}
  const h=s.hero,lo=(s.worldL||0)+70,hi=s.worldW-70,slow=s.chilled(m)?.6:1;
  let dir=m.getData("goldDir")||(m.x>=h.x?1:-1);
  const near=Math.abs(m.x-h.x)<330,cornered=dir>0?m.x>=hi:m.x<=lo;
  if(cornered)dir=-dir;
  else if(near&&s.time.now>(m.getData("turnAt")||0)){const away=m.x>=h.x?1:-1;if(away!==dir){dir=away;m.setData("turnAt",s.time.now+700)}}
  m.setData("goldDir",dir);
  if(s.time.now>=(m.getData("hurtUntil")||0)&&s.time.now>=(m.getData("lockUntil")||0))m.setVelocityX(dir*(near?190:90)*slow);
  if(h.body.blocked.down||m.goldBase===undefined)m.goldBase=h.body.blocked.down?Math.min(GROUND_Y,h.body.bottom):GROUND_Y; /* 跟著主角站的那一層，高處也追得到 */
  const want=m.goldBase-118-(Math.abs(m.x-h.x)<110?70:0)+Math.sin(s.time.now/240)*14;
  m.setVelocityY((want-m.y)*4);
  m.setFlipX(dir<0);
  m.goldGlow?.setPosition(m.x,m.body.center.y).setAlpha(s.fxReduced?.45:.4+.2*Math.sin(s.time.now/110));
  m.goldTag?.setPosition(m.x,m.body.center.y-62);
  if(!s.fxReduced&&s.time.now-(m.getData("sparkAt")||0)>90){
   m.setData("sparkAt",s.time.now);
   s.fxBurst(m.x+Phaser.Math.Between(-16,16),m.body.center.y+Phaser.Math.Between(-10,22),{n:2,speed:[10,60],grav:180,colors:[0xffffff,0xffd34d,0xffa62e],ttl:[300,620],scale:1.1});
  }
 },
 dropImp(s,m){m.goldGlow?.destroy();m.goldTag?.destroy();m.goldGlow=m.goldTag=null;if(s.imp===m)s.imp=null},
 escape(s,m){
  playCue("goldimp-out");
  s.fxBurst(m.x,m.body.center.y,{n:18,dir:-Math.PI/2,spread:1.4,speed:[90,260],grav:-80,colors:[0xffffff,0xffd34d],ttl:[320,700],scale:1.2});
  s.floatText(m.x,m.y-70,"跑掉了…","#ffe08a",20);
  this.dropImp(s,m);
  m.setData("dead",true);m.body.enable=false;m.hpBg?.destroy();m.hpFg?.destroy();m.shadow?.destroy();m.destroy();
 },
 /* 打倒信鬼：必掉一件 */
 reward(s,m){
  const x=m.x,y=m.y;this.dropImp(s,m);
  const g=this.pick(this.impRarity(),S.job);
  if(g)s.spawnDrop(gainLoot(S.loot,g),x,y);
  s.killReward?.(m);save(true);
 },
 /* ---- 稀有以上的落地 ---- */
 land(s,d){
  d.landed=true;
  const legend=d.g.rare===3;
  d.beam.setVisible(true);
  if(!s.fxReduced){
   this.slow(s);
   s.fxRing(d.x,d.y,d.color,legend?2.4:1.7);
   s.fxBurst(d.x,d.y,{n:legend?26:14,dir:-Math.PI/2,spread:1.6,speed:[90,320],grav:220,colors:[0xffffff,d.color],ttl:[380,800],scale:1.2});
   if(legend)this.flash();
  }
 },
 slow(s){
  clearTimeout(this.slowTimer);
  const set=k=>{if(s.physics?.world)s.physics.world.timeScale=1/k;if(s.anims)s.anims.globalTimeScale=k;if(s.tweens)s.tweens.timeScale=k};
  set(.35);this.slowTimer=setTimeout(()=>set(1),TREASURE.slow);
 },
 flash(){
  let el=$("treasureFlash");
  if(!el){el=document.createElement("div");el.id="treasureFlash";el.setAttribute("aria-hidden","true");$("scr-game").append(el)}
  el.classList.remove("on");void el.offsetWidth;el.classList.add("on");
 },
 /* ---- 撿到新裝備的小卡 ---- */
 /* 換上之後哪些數字會變（最多三項） */
 diff(g){
  const s=battleScene;if(!s||(g.slot==="weapon"&&g.job!==S.job))return [];
  const wear=S.loot.wear,now=wornGear(),next=[...now.filter(x=>x.slot!==g.slot),g];
  const weapon=g.slot==="weapon"?g.id:wornId("weapon",S.job);
  const a=heroNumbers(gearMods(now),wornId("weapon",S.job),S.job),b=heroNumbers(gearMods(next),weapon,S.job);
  return a.map(([k,v],i)=>({k,from:v,to:b[i][1]})).filter(r=>String(r.from)!==String(r.to)).slice(0,3);
 },
 offer(g){this.queue.push(g.id);if(!this.card)this.nextCard()},
 nextCard(){
  const g=gearById(this.queue.shift());
  if(!g){this.closeCard();return}
  if(gearWorn(g.id))return this.nextCard();
  const el=this.element(),rare=GEAR_RARE[g.rare],usable=g.slot!=="weapon"||g.job===S.job;
  const old=gearById(wornId(g.slot,S.job));
  el.className=`ui-card ui-rare-${g.rare}`;el.dataset.id=g.id;
  el.innerHTML=`<img src="${gearIcon(g)}" alt="" onerror="this.remove()"><div class="tc-text"><small style="color:${rare.color}">新・${rare.name}${g.slot==="weapon"?"武器":"裝備"}</small>`+
   `<b>${htmlText(g.name)}</b><span>${htmlText(g.good||"")}${g.bad?`<em>${htmlText(g.bad)}</em>`:""}</span>`+
   `<span class="tc-diff">${usable?this.diffHtml(g,old):htmlText(JOBS[g.job].name+"用的，換職業後可以拿")}</span></div>`+
   (usable?`<button type="button" class="ui-btn primary" tabindex="-1">換上${isDesktop()?" <kbd>E</kbd>":""}</button>`:"");
  const b=el.querySelector("button");
  b?.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();this.wear()});
  el.hidden=false;this.cardLeft=TREASURE.card;this.card=g.id;
  this.place(el);
 },
 diffHtml(g,old){
  const rows=this.diff(g);
  const head=old?`比「${htmlText(old.name)}」`:"這個部位原本空著";
  if(!rows.length)return head+(old?"：數值相同":"");
  return head+"："+rows.map(({k,from,to})=>{
   const up=better(k,to,from);
   return `<i class="${up?"up":"down"}">${htmlText(k)} ${htmlText(from)}→${htmlText(to)}</i>`;
  }).join("");
 },
 element(){
  let el=$("treasureCard");
  if(!el){el=document.createElement("div");el.id="treasureCard";el.hidden=true;el.setAttribute("role","status");$("scr-game").append(el)}
  return el;
 },
 place(el){
  if(typeof Lore==="undefined"||!battleScene?.quest)return;
  el.hidden=false;
  /* 知識卡在場、兩張擺不下會蓋到按鍵：這張先等，知識卡收掉再出來（等的時候不算時間） */
  const other=$("loreCard");if(Lore.place(el)&&other&&!other.hidden)el.hidden=true;
 },
 covered(el){
  const a=el.getBoundingClientRect();
  return ["loreCard","roomBanner","questBar","bossTop","tutorialMsg"].some(id=>{
   const n=$(id),b=n&&!n.hidden&&n.getBoundingClientRect();
   return b&&b.width&&b.height&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
  });
 },
 closeCard(){this.card=null;const el=$("treasureCard");if(el)el.hidden=true},
 wear(){
  const g=gearById(this.card),s=battleScene;
  if(!g||(g.slot==="weapon"&&g.job!==S.job))return false;
  this.closeCard();
  wearGear(g.id,g.slot);S.loot.fresh=S.loot.fresh.filter(id=>id!==g.id);
  playCue("loot-get",1.25);
  if(s?.hero?.active)s.floatText(s.hero.x,s.hero.y-170,"換上「"+g.name+"」","#ffe9a8",20,false,"rgba(10,12,28,.88)");
  this.apply(s,g,performance.now());
  this.nextCard();return true;
 },
 /* 武器要等手上這一招收完、貼圖到了才換，不然會卡住動作 */
 apply(s,g,since){
  save(true);updateSkillUI();renderEquip();
  if(!s?.hero?.active)return;
  if(g.slot!=="weapon"){s.applyGear();return}
  const run=()=>{
   if(battleScene!==s||!s.hero?.active)return;
   const busy=(s.time.now<s.atkPoseUntil||s.dash||s.cast)&&performance.now()-since<1500;
   if(busy){setTimeout(run,60);return}
   s.applyGear();
  };
  const ready=s.prepareWeapon?.(g.id);
  if(ready?.then)ready.then(run,run);else run();
 },
 /* ---- 連斬 ---- */
 kill(s,m){
  if(m.getData("practice")||s.tutorial)return;
  S.loot.kills++;if(typeof Playtime!=="undefined")Playtime.count("kills");
  this.comboN=this.comboLeft>0?this.comboN+1:1;this.comboLeft=TREASURE.combo;
  if(this.comboN>=TREASURE.comboAt){s.addMana(TREASURE.comboMp);s.drawHud();if(this.comboN===TREASURE.comboAt)s.gearText("連斬回魔","#a8ffd0",205)}
  if(this.comboN>=2)this.chip();
 },
 chip(){
  let el=$("comboChip");
  if(!el){el=document.createElement("div");el.id="comboChip";el.className="ui-chip";el.setAttribute("role","status");$("scr-game").append(el)}
  el.innerHTML=`連斬 <b>×${this.comboN}</b>`;
  el.classList.toggle("is-hot",this.comboN>=TREASURE.comboAt);
  el.hidden=false;
  el.classList.remove("ui-pop");void el.offsetWidth;el.classList.add("ui-pop");
  this.placeChip(el);
 },
 /* 放在血條下面；被小卡或知識卡佔住就再往下。量版面位置（offset*），彈出動畫中的位移不算 */
 placeChip(el){
  const hud=$("domHud")?.getBoundingClientRect();
  if(!hud?.width)return;
  const x=Math.round(hud.left);let y=Math.round(hud.bottom)+6;
  const boxes=["treasureCard","loreCard"].map(id=>$(id)).filter(n=>n&&!n.hidden&&n.offsetWidth)
   .map(n=>({l:n.offsetLeft,t:n.offsetTop,r:n.offsetLeft+n.offsetWidth,b:n.offsetTop+n.offsetHeight})).sort((a,b)=>a.t-b.t);
  for(const o of boxes)if(x<o.r&&x+el.offsetWidth>o.l&&y<o.b&&y+el.offsetHeight>o.t)y=o.b+6;
  el.style.left=x+"px";el.style.top=y+"px";
 },
 endCombo(){this.comboN=0;this.comboLeft=0;const el=$("comboChip");if(el)el.hidden=true},
 /* ---- 解謎回報 ---- */
 solved(room){
  const s=room.s;
  S.loot.scraps=Math.min(PASS_LIMIT,S.loot.scraps+TREASURE.solveScraps);save(true);
  if(!s?.hero?.active)return;
  s.floatText(s.hero.x,s.hero.y-196,"解開了！鍛造碎片 +"+TREASURE.solveScraps,"#ffe9a8",20,false,"rgba(10,12,28,.88)");
  for(let i=0;i<TREASURE.solveHearts;i++)this.heart(s,s.hero.x+(i?52:-52),s.hero.y-140);
 },
 heart(s,x,y){
  const h=s.heartsGroup.create(x,y,"heart",0).setDepth(9);
  s.hdFit(h,38);s.fxHeartFlash(x,y);h.body.setSize(30,30);h.setVelocity(0,-190);h.setBounce(.45);
  s.tweens.add({targets:h,scaleX:h.scaleX*1.18,scaleY:h.scaleY*1.18,duration:320,yoyo:true,repeat:-1});
 },
 /* ---- 三枚印記 ---- */
 /* 印記的來源：現在這一局，或某一格紀錄裡存的那一份 */
 live_:{lit:zone=>S.lit.includes(zone),world:zone=>zonePeek(zone)},
 chests(zone,src=this.live_){
  const ids=Castle.zone(zone)?.chests||[],got=new Set(src.world(zone)?.chests||[]);
  return ids.map(id=>({id,got:got.has(id)}));
 },
 chestRoom(zone,id){
  for(const [key,r] of Object.entries(ZONES.rooms)){
   if(Castle.zoneOf(key)!==zone)continue;
   if(r.things.some(t=>(CHEST_PARTS.has(t.type)&&t.id===id)||(t.chest===id)))return r.name;
  }
  return "";
 },
 /* 一區拿到哪幾枚。每半秒會問一次，只做判斷、不組文字 */
 earned(zone,src=this.live_){
  const chests=this.chests(zone,src),cards=LORE_CARDS.filter(c=>c.zone===zone),solved=src.world(zone)?.solved||[];
  return {guard:!!src.lit(zone),chests:!!chests.length&&chests.every(c=>c.got),cards:!!cards.length&&cards.every(c=>loreGot(c.room,solved))};
 },
 /* 畫面用：done＝拿到了沒；miss＝還缺什麼、在哪一間 */
 mark(zone,src=this.live_){
  const got=this.earned(zone,src),left=this.chests(zone,src).filter(c=>!c.got),solved=src.world(zone)?.solved||[],noCard=LORE_CARDS.filter(c=>c.zone===zone&&!loreGot(c.room,solved));
  const rooms=list=>{const all=[...new Set(list.filter(Boolean))];return all.slice(0,3).join("、")+(all.length>3?` 等 ${all.length} 間`:"")};
  return {zone,
   guard:{done:got.guard,miss:got.guard?"":"還沒打贏守衛"},
   chests:{done:got.chests,miss:left.length?`還有 ${left.length} 個寶箱：${rooms(left.map(c=>this.chestRoom(zone,c.id)))}`:""},
   cards:{done:got.cards,miss:noCard.length?`還差 ${noCard.length} 張卡：${rooms(noCard.map(c=>ZONES.rooms[c.room]?.name))}`:""}};
 },
 full(zone,src){return Object.values(this.earned(zone,src)).every(Boolean)},
 markCount(src){return LORE_REGIONS.reduce((n,[zone])=>n+Object.values(this.earned(zone,src)).filter(Boolean).length,0)},
 title(){const zones=LORE_REGIONS.filter(([z])=>this.full(z));return zones.length?MARK_TITLE[zones.at(-1)[0]]:""},
 markHtml(zone,label){
  const m=this.mark(zone),miss=MARK_KEYS.filter(([k])=>!m[k].done);
  return `<section class="tm-zone"><h4>${htmlText(label)}${miss.length?"":` <em class="ui-badge">稱號：${htmlText(MARK_TITLE[zone])}</em>`}</h4><div class="tm-row">`+
   MARK_KEYS.map(([k,name,ico])=>`<span class="ui-chip tm-mark${m[k].done?" is-got":""}" data-ico="${ico}">${m[k].done?"●":"○"} ${name}</span>`).join("")+"</div>"+
   (miss.length?`<ul class="tm-miss">${miss.map(([k])=>`<li>${htmlText(m[k].miss)}</li>`).join("")}</ul>`:"")+"</section>";
 },
 /* 三枚在這一局裡第一次湊齊：碎片 8。讀進來就已經齊的不補發，也就不用另外存「領過沒」 */
 watchMarks(){
  if(typeof Castle==="undefined"||!S.loot)return;
  const owner=S.cls+"/"+S.job,now=LORE_REGIONS.filter(([z])=>this.full(z)).map(([z])=>z);
  if(!this.marks||this.owner!==owner||this.save!==S.loot){this.marks=new Set(now);this.owner=owner;this.save=S.loot;return}
  for(const zone of now){
   if(this.marks.has(zone))continue;
   this.marks.add(zone);
   S.loot.scraps=Math.min(PASS_LIMIT,S.loot.scraps+TREASURE.markScraps);save(true);
   const label=LORE_REGIONS.find(([z])=>z===zone)[1];
   setMsg(`${label}三枚印記齊全！稱號「${MARK_TITLE[zone]}」、鍛造碎片 +${TREASURE.markScraps}`);
   const s=battleScene;if(s?.hero?.active)s.floatText(s.hero.x,s.hero.y-210,"三枚印記齊全！碎片 +"+TREASURE.markScraps,"#ffd75e",22,false,"rgba(10,12,28,.88)");
   playCue("loot-rare");
  }
 },
 /* ---- 結算：印記＋接下來 ---- */
 resultMarks(){
  const s=battleScene,box=$("questUi")?.querySelector(".q-box.is-result:not(.is-lesson)");
  const zone=s?.quest?.id;if(!box||!LORE_REGIONS.some(([z])=>z===zone))return;
  const el=document.createElement("div");el.className="tm-result";
  el.innerHTML=this.markHtml(zone,LORE_REGIONS.find(([z])=>z===zone)[1]+"印記");
  box.insertBefore(el,box.querySelector(".q-foot"));
 },
 nextUp(from){
  const cleared=e=>e.id==="boss"?S.boss<=0:e.id.startsWith("ch1")?typeof Chapter1!=="undefined"&&Chapter1.cleared(e.id):S.lit.includes(e.id);
  const at=NEXT_UP.findIndex(e=>e.id===from);if(at<0)return null;
  return [...NEXT_UP.slice(at+1),...NEXT_UP.slice(0,at)].find(e=>!cleared(e))||null;
 },
 showNext(room,buttons){
  const next=this.nextUp(room.id);if(!next){buttons[0]?.[1]?.();return}
  const g=gearById(next.gear);
  QuestUi.card("接下來",`<div class="tm-next"><div class="tm-shot"${next.lit?` style="--lit:${next.lit}"`:""}><img src="${next.bg}" alt="" onerror="this.remove()"><b>${htmlText(next.name)}</b></div>`+
   `<p class="q-core">${htmlText(next.line)}</p>`+
   (g?`<p class="tm-gear"><img src="${gearIcon(g)}" alt="" onerror="this.remove()"><span>那裡的守衛身上，有一件別處拿不到的裝備。</span></p>`:"")+`</div>`,
   buttons,"is-result is-lesson is-next");
  QuestUi.lock=performance.now()+600;
 },
 /* ---- 這趟冒險 ---- */
 stats(){
  return [["擊倒",S.loot.kills+" 隻","key"],["寶物",S.loot.own.length+" 件","chest"],["知識卡",Lore.count()+"／"+LORE_CARDS.length,"card"],["印記",this.markCount()+"／"+LORE_REGIONS.length*3,"check"]];
 },
 renderStats(){
  const panel=$("pausePanel");if(!panel||panel.classList.contains("hidden")||!S.loot)return;
  const stats=this.stats(),title=this.title(),host=panel.querySelector("#charSheet .ui-stats");
  if(host){ /* 介面改版：併進角色頁的數字表；寶物、知識卡已經有了，只補缺的 */
   const have=new Set([...host.querySelectorAll("dt")].map(dt=>dt.textContent));
   for(const [k,v,ico] of stats)if(!have.has(k)){const row=document.createElement("div");row.innerHTML=`<dt data-ico="${ico}">${k}</dt><dd>${v}</dd>`;host.append(row)}
   const name=panel.querySelector("#charSheet .ui-name");
   if(title&&name&&!name.querySelector(".tm-title"))name.insertAdjacentHTML("beforeend",` <span class="tm-title ui-badge">${htmlText(title)}</span>`);
   return;
  }
  let el=$("tmStats");
  if(!el){el=document.createElement("div");el.id="tmStats";const meta=$("menuMeta");meta?.after(el)}
  if(!el)return;
  const html=`<h4>這趟冒險${title?` <span class="tm-title ui-badge">${htmlText(title)}</span>`:""}</h4><div class="tm-row">${stats.map(([k,v])=>`<span class="ui-chip">${k} <b>${v}</b></span>`).join("")}</div>`;
  if(el.innerHTML!==html)el.innerHTML=html;
 },
 /* 讀取紀錄：從那一格存的資料推算，不另外存 */
 slotSummary(slot){
  const data=slot?.data;if(!data||typeof Castle==="undefined")return "";
  const from=data.classes?.[data.cls]||data,lit=Array.isArray(from.lit)?from.lit:[];
  const src={lit:zone=>lit.includes(zone),world:zone=>from.castle?.zones?.[zone]||from.quest?.[zone]?.world};
  const full=LORE_REGIONS.filter(([zone])=>this.full(zone,src)),title=full.length?MARK_TITLE[full.at(-1)[0]]:"";
  const cards=LORE_CARDS.filter(c=>loreGot(c.room,src.world(c.zone)?.solved)).length,marks=this.markCount(src);
  return `${title?"「"+title+"」":""}擊倒 ${Math.max(0,Math.floor(from.loot?.kills)||0)}・寶物 ${from.loot?.own?.length||0}・知識卡 ${cards}・印記 ${marks}`;
 },
 renderSlotStats(){
  const list=readSlots(),auto=slotMode==="save"?null:readAuto();
  for(const b of $("slotList").querySelectorAll("button.slot")){
   const slot=b.classList.contains("is-auto")?auto:list[+b.dataset.slot],text=this.slotSummary(slot),span=b.querySelector("span");
   if(!text||!span||span.querySelector(".tm-slot"))continue;
   const el=document.createElement("small");el.className="tm-slot";el.textContent=text;span.append(el);
  }
 },
 /* 地圖頁：五區的印記。一區一行放在探索度下面，點開看缺什麼、在哪一間；人所在的那一區先打開 */
 renderMapMarks(){
  const side=document.querySelector("#view-map #cmSide"),list=side?.querySelector(".cm-zones");
  if(!list||side.querySelector(".tm-map"))return;
  const el=document.createElement("div"),here=battleScene?.quest?.zoneId;el.className="tm-map";
  el.innerHTML=`<h3>三枚印記 ${this.markCount()}／${LORE_REGIONS.length*3}</h3>`+LORE_REGIONS.map(([zone,label])=>{
   const m=this.mark(zone),miss=MARK_KEYS.filter(([k])=>!m[k].done);
   return `<details${zone===here?" open":""}><summary><span>${htmlText(label)}${miss.length?"":` <em class="ui-badge">${htmlText(MARK_TITLE[zone])}</em>`}</span>`+
    `<i aria-label="拿到 ${3-miss.length} 枚">${MARK_KEYS.map(([k])=>m[k].done?"●":"○").join("")}</i></summary>`+
    `<ul class="tm-miss">${MARK_KEYS.map(([k,name])=>`<li>${name}${m[k].done?"：拿到了":"："+htmlText(m[k].miss)}</li>`).join("")}</ul></details>`;
  }).join("");
  list.after(el);
 },
 /* ---- 倒下：被什麼打倒、怎麼躲 ---- */
 source(s,fromX){
  if(s.bossFight)return DEATH_HINT.boss;
  if(s.quest&&["intro","fight"].includes(s.quest.phase))return DEATH_HINT.guard;
  const of=m=>{
   const kind=m.getData("kind"),info=MORE_FOES[kind]||(typeof STONE_FOES!=="undefined"?STONE_FOES[kind]:null);
   if(m.elite&&ELITE_HINT[m.elite.move])return ["菁英"+(info?.name||DEATH_HINT[kind]?.[0]||"怪"),ELITE_HINT[m.elite.move]];
   return info?.hint?[info.name,info.hint]:DEATH_HINT[kind]||DEATH_HINT.other;
  };
  const shot=(s.foeShots||[]).find(p=>Math.abs(p.x-Math.sign(p.vx)*30-fromX)<1);
  if(shot?.owner?.getData)return of(shot.owner);
  if(this.letter&&Math.abs(this.letter.x-fromX)<1)return DEATH_HINT.grimoire;
  const near=s.mobs.getChildren().filter(m=>m.active&&!m.getData("dead")).sort((a,b)=>Math.abs(a.x-fromX)-Math.abs(b.x-fromX))[0];
  return near&&Math.abs(near.x-fromX)<60?of(near):DEATH_HINT.other;
 },
 fell(){
  const [name,hint]=this.hurtBy||DEATH_HINT.other;
  let el=$("treasureFall");
  if(!el){el=document.createElement("div");el.id="treasureFall";el.className="ui-card";el.setAttribute("role","status");$("scr-game").append(el)}
  el.innerHTML=`<b>被${htmlText(name)}打倒了</b><span>${htmlText(hint)}</span>`;
  el.hidden=false;this.fallLeft=3800;
  this.endCombo();this.closeCard();this.queue=[];
 },
 reset(){
  this.queue=[];this.closeCard();this.endCombo();this.room=null;this.marks=null;this.hurtBy=null;this.letter=null;
  const el=$("treasureFall");if(el)el.hidden=true;
 },
 tick(dt){
  const s=battleScene,game=!$("scr-game").classList.contains("hidden");
  if(this.fallLeft>0&&(this.fallLeft-=dt)<=0){const el=$("treasureFall");if(el)el.hidden=true}
  this.renderStats();
  if(!game){this.closeCard();return}
  const live=this.live(s);
  for(const id of ["treasureCard","comboChip"]){const el=$(id);if(el)el.style.visibility=live||s?.dead?"":"hidden"}
  if(!live)return;
  if(this.comboLeft>0&&(this.comboLeft-=dt)<=0)this.endCombo();
  const chip=$("comboChip");if(chip&&!chip.hidden)this.placeChip(chip);
  this.watchRoom(s,dt);
  if(this.card){
   if($("treasureCard").hidden){const other=$("loreCard");if(!other||other.hidden)this.place($("treasureCard"))}
   else if((this.cardLeft-=dt)<=0)this.nextCard();
   else if(this.covered($("treasureCard")))this.place($("treasureCard")); /* 不跟著主角跳來跳去：被別的東西蓋到才挪 */
  }
  if((this.markClock=(this.markClock||0)+dt)>=500){this.markClock=0;this.watchMarks()}
 }
};

/* ===== 接上遊戲 ===== */
if(typeof BattleScene==="function"){
 const P=BattleScene.prototype;
 const dropLoot=P.dropLoot;
 P.dropLoot=function(x,y,opts){if(!Treasure.firstDrop(this,x,y,opts))dropLoot.call(this,x,y,opts)};
 const spawnDrop=P.spawnDrop;
 P.spawnDrop=function(got,x,y){
  spawnDrop.call(this,got,x,y);
  const d=this.drops.at(-1);if(d&&got.g.rare>=2){d.hold=900;d.big=true}
 };
 const stepDrop=P.stepDrop;
 P.stepDrop=function(d,time){
  const keep=stepDrop.call(this,d,time);
  if(keep&&d.big){
   if(d.rest&&!d.landed)Treasure.land(this,d);
   if(d.landed&&d.beam.visible){d.grow=Math.min(1,(d.grow||0)+.08);d.beam.setScale((.5+.14*d.g.rare)*(this.fxReduced?1:d.grow),4.2+2.3*d.grow).setY(d.y-70-55*d.grow)}
  }
  return keep;
 };
 const takeDrop=P.takeDrop;
 P.takeDrop=function(d){takeDrop.call(this,d);if(!d.scraps)Treasure.offer(d.g)};
 const died=P.moreFoeDied;
 P.moreFoeDied=function(m){died?.call(this,m);Treasure.kill(this,m)};
 const damageMob=P.damageMob;
 P.damageMob=function(m,...rest){
  const alive=!m.getData?.("dead");
  const out=damageMob.call(this,m,...rest);
  if(alive&&m.getData?.("gold")&&m.getData("dead"))Treasure.reward(this,m);
  return out;
 };
 const hurtHero=P.hurtHero;
 P.hurtHero=function(dmg,fromX){
  const before=this.hp,was=Treasure.hurtBy;
  Treasure.hurtBy=Treasure.source(this,fromX); /* 倒下就發生在裡面，要先記 */
  const out=hurtHero.call(this,dmg,fromX);
  if(this.hp>=before&&!this.dead)Treasure.hurtBy=was; /* 擋掉、閃掉的不算 */
  return out;
 };
 const die=P.die;
 P.die=function(...a){const was=this.dead,out=die.apply(this,a);if(!was&&this.dead)Treasure.fell();return out};
 const destroyLetter=P.destroyLetter;
 P.destroyLetter=function(letter,...a){Treasure.letter={x:letter?.x};return destroyLetter.call(this,letter,...a)};
}
if(typeof ZoneRoom==="function"){
 const solve=ZoneRoom.prototype.solve;
 ZoneRoom.prototype.solve=function(flag){
  const first=!this.done(flag);solve.call(this,flag);
  if(first&&flag===this.data.solve)Treasure.solved(this);
 };
}
if(typeof QuestRoom==="function"){
 const wrapLesson=C=>{
  const lesson=C.prototype.lesson;
  C.prototype.lesson=function(buttons){
   lesson.call(this,[["繼續",()=>Treasure.showNext(this,buttons)]]);
  };
 };
 wrapLesson(QuestRoom);
 if(typeof GiantGuardRoom==="function"&&GiantGuardRoom&&Object.hasOwn(GiantGuardRoom.prototype,"lesson"))wrapLesson(GiantGuardRoom);
 const lost=QuestRoom.prototype.lost;
 QuestRoom.prototype.lost=function(quiet){
  lost.call(this,quiet);
  const box=!quiet&&QuestUi.mode==="card"&&QuestUi.root().querySelector(".q-box");if(!box)return;
  const [name,hint]=Treasure.hurtBy||DEATH_HINT.guard;
  const p=document.createElement("p");p.className="q-hint tm-why";p.textContent=`被${name}打倒：${hint}`;
  box.insertBefore(p,box.querySelector(".q-foot"));
 };
}
if(typeof QuestUi!=="undefined"){
 const card=QuestUi.card;
 QuestUi.card=function(title,body,buttons,kind=""){
  card.call(this,title,body,buttons,kind);
  if(kind.includes("is-result")&&!kind.includes("is-lesson"))Treasure.resultMarks();
 };
}
if(typeof renderSlots==="function"){
 const render=renderSlots;
 renderSlots=function(...args){render(...args);if(!$("slotPanel").classList.contains("hidden"))Treasure.renderSlotStats()};
}
if(typeof CastleRun!=="undefined"){
 const reset=CastleRun.reset;
 CastleRun.reset=function(){reset.call(this);Treasure.reset()};
}
addEventListener("keydown",e=>{
 if(e.code!=="KeyE"||e.repeat||e.ctrlKey||e.metaKey||e.altKey||!Treasure.card||isTyping()||KeyInput.actionsFor(e.code).length)return;
 const b=$("treasureCard")?.querySelector("button");
 if(b&&!overlayOpen()&&!QuestUi.open){e.preventDefault();e.stopImmediatePropagation();Treasure.wear()}
},true);
{
 const view=document.getElementById("view-map");
 if(view)new MutationObserver(()=>Treasure.renderMapMarks()).observe(view,{childList:true,subtree:true});
}
setInterval(()=>{const t=performance.now(),dt=Math.min(250,t-(Treasure.clock||t));Treasure.clock=t;Treasure.tick(dt)},100);
