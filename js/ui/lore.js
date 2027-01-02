"use strict";
/* v94 第 4 輪：知識卡。每解開一間序章解謎房，角落滑出一張卡（不暫停、不搶焦點），「線索」頁收集。
   收集＝直接看已解開的房間，不另外存檔；舊存檔與密語讀進來就自動有。文字改動要跟 docs/v94/體檢與五輪優化.md 一起改。 */
const LORE_REGIONS=[["pro-01","城門"],["pro-02","信使大廳"],["pro-03","地圖室"],["pro-04","分揀室"],["pro-05","回信室"]];
/* 區 → [房號（＝解開旗標）, 標題, 剛才你, 真的網站, 試試看] */
const LORE_TABLE={
 "pro-01":[
  ["tower1","內容從遠方來","把遠處的月光接到光石上。","網頁平常放在遠方的電腦（伺服器），你的手機負責接住它、顯示出來。","開飛航模式再重新整理網頁，看哪些東西不見了。"],
  ["tower2","中間斷一段就到不了","光被擋住，後面全暗。","資料要經過好幾台機器才到你手上，哪一段斷了都連不上。","連不上時改用行動網路；換了就好，代表問題在 Wi-Fi 那一段。"],
  ["tower3","伺服器一直等著","月光一直都在，角度對了才接得到。","伺服器整天開著等人；你打開網址，它才把內容交給你。","半夜打開學校網站，看看是不是一樣開得起來。"],
  ["water1","開關在這裡，東西在遠方","轉這頭的閥門，那頭池子的水就排掉了。","雲端硬碟也是：檔案在遠方的機器，你手上的是開關。","看看手機相簿，有雲朵圖示的照片就是還放在遠方。"],
  ["water2","先存一份比較快","讓水留在池子裡，箱子才浮得起來。","看過的圖片會先存在你的裝置，下次不必重抓，這叫快取。","同一個網頁連開兩次，比比看哪次快。"],
  ["water3","前一步好了才有下一步","先排水、再推箱、再注水，順序錯就卡住。","網站做事也照順序：登入、選商品、付款，前一步沒完成，下一步就不會開。","找一個還沒填完的線上表單，看看「送出」按不按得下去。"],
  ["belfry1","送出去，要等它回來","放出信鳥，在鳥架旁等到牠帶回信。","點開網頁，瀏覽器先去向伺服器要資料，資料回來了才畫得出來；轉圈圈就是在等。","找一個開得慢的網頁，數數看轉圈圈轉了幾秒。"],
  ["belfry2","字先到，圖後到","兩隻信鳥各飛各的，近的先到。","一個網頁的文字和圖片分開送來，所以常常字先出現、圖才補上。","用慢一點的網路打開新聞網站，看圖片一張一張出現。"],
  ["belfry3","越遠越慢","窗越遠，信鳥越晚回來。","資料來回一趟要時間，這叫延遲；伺服器越遠通常越久。","打線上遊戲時看 ping，數字就是來回幾毫秒。"],
  ["engine1","前台與後台","你在前面敲鐘，後面的機器才動。","看得到的畫面叫前端，看不到的機房工作叫後端。","想想購物網站：哪些是前端？哪些得靠後端記住？"],
  ["engine2","很多機器分工","光、水、鐵鍊各做一件事，門才會開。","大型網站也分工：有的放圖片，有的管帳號，有的送網頁。","某個 App 只有圖片出不來時，猜猜是哪一台出問題。"],
  ["engine3","先搬回家就能離線用","把升降台扣住，之後不敲鐘它也停在上面。","這款遊戲也把檔案先存進你的裝置，所以沒網路也能玩。","載入完成後開飛航模式，再開一次這款遊戲。"]],
 "pro-02":[
  ["hall-2","打開網址就是寄信","把信送到對的櫃台。","你按下網址，瀏覽器就寄出一封「請求」，寫著要哪一頁。","打開任何網頁，心裡數「寄出去了」。"],
  ["hall-3","有去也要有回","讓回信回到回信匣。","伺服器收到請求，會送回「回應」，網頁就裝在裡面。還沒等到就關掉，回應就沒人收。","有電腦的話按 F12 → Network，重新整理，一列就是一次來回。"],
  ["hall-4","一條路很多人用","讓去和回借用同一段管子。","一個網頁常常要來回幾十次，文字、圖片、字型各要一次。","在 Network 頁看左下角，數一數總共幾次請求。"],
  ["hall-5","信要裝進信封","讓信穿過牆送到另一邊。","網址開頭是 https，代表內容加了密，路上的人看不懂。","看看網址列；沒有 https 的網站不要輸入密碼。"],
  ["hall-7","要東西，還是交東西","把信送上樓，再等回信下來。","看網頁是「要」（GET），送出表單是「交」（POST）。","下次按「送出」時想想：這次是要，還是交？"],
  ["hall-8","誰先回來不一定","兩封信各走各的，都要收回來。","瀏覽器會同時寄出很多請求，先回來的先顯示。","打開有很多照片的網頁，看看是不是照順序出現。"]],
 "pro-03":[
  ["map-2","名字要先查成號碼","翻名冊，把城名換成號碼。","每個網站都有號碼，叫 IP 位址；幫你把名字查成號碼的叫 DNS。","想想手機通訊錄：你記名字，它記號碼。"],
  ["map-3","岔路有人指路","轉動大轉盤，把貨引到要去的那條路。","資料走到岔路時，有一種機器會看目的地，決定往哪邊送，它叫路由器。","家裡的 Wi-Fi 分享器就是一台路由器，看看它背後接了幾條線。"],
  ["map-4","城市和房間","先到對的城，再到對的房。","網址也分兩段：網域是城市，斜線後面是房間（路徑）。","把網址斜線後面全刪掉再按 Enter，會回到首頁。"],
  ["map-5","搬家不用改名字","城換了新號碼，照名冊改就好。","網站換機器時 IP 會變，名字不變；舊號碼會被記住一陣子，所以有人比較晚看到新站。","想想：為什麼大家記名字，不記號碼？"],
  ["map-7","看清楚再上車","先弄清楚軌道通到哪裡才上車。","假網站愛用很像的網址：apple.com.login.xyz 其實是 login.xyz 的。","收到連結先看網域最右邊，不要只看開頭眼熟。"],
  ["map-8","一座城很多分館","招牌前面多了分館、驛站，後面對的還是同一座城。","maps.google.com 和 mail.google.com 都是 google.com 底下的分館，叫子網域。","找找看學校網站有沒有不同的子網域。"]],
 "pro-04":[
  ["sort-2","200：成功","讓每封信都蓋上綠印。","伺服器的回應帶著三位數字；200 代表一切順利。","在 F12 → Network 看 Status 欄，大多是 200。"],
  ["sort-3","301：搬家了","原本的路斷了，你讓信轉向，照樣送到。","3 開頭代表搬家，瀏覽器會自動帶你去新地址。","輸入 http:// 開頭的網址，看它自己變成 https。"],
  ["sort-4","404：找不到","寫錯的信要退回去改。","4 開頭代表要求有問題，像網址打錯或頁面被刪了。","在常去的網站網址後面亂打幾個字，看看它的 404 長怎樣。"],
  ["sort-5","500：它那邊壞了","機器停擺，得先修好。","5 開頭是伺服器自己出錯，不是你的錯，等一下再試。","下次看到 500，不用一直重打網址。"],
  ["sort-7","403：不准進","少了東西，信就過不去。","401 是要先登入；403 是認得你，但你沒有權限。","想想哪些網頁只有老師看得到？"],
  ["sort-8","看開頭就知道找誰","一次處理四種信。","2 成功、3 搬家、4 檢查自己、5 等對方修。","考考同學：503 是誰的問題？"]],
 "pro-05":[
  ["reply-2","標籤成對出現","開了門，就要關門。","網頁用標籤包住文字：<b>重要</b> 會變粗體，有斜線的是關門。","有電腦的話，在網頁按右鍵選「檢視網頁原始碼」。"],
  ["reply-3","忘了關會怎樣","門沒關，後面的東西跟著變。","<b> 忘了關，後面的字全部變粗。","寫社群貼文時忘了關引號，感覺很像。"],
  ["reply-4","先開的後關","門裡面還有門，照相反順序關。","標籤可以包標籤：<b><i>字</i></b>，先開的最後關。","想想俄羅斯娃娃，最外面那個最後才蓋上。"],
  ["reply-5","標籤不會顯示","你開關的是月門，看得到的只有石頭和橋在動。","瀏覽器讀標籤、照著排版，畫面上只看得到結果。","在原始碼裡找一句你在畫面上看到的字。"],
  ["reply-7","開門時附上說明","兩道門都是門，刻紋寫明各管哪些石頭。","標籤裡可以寫說明：<a href=\"網址\"> 的 href 就是要去哪裡。","把滑鼠停在連結上，左下角會出現它要去的地方。"],
  ["reply-8","一頁就是很多層門","長廊走完，沒有一扇門還開著。","整張網頁就是一層包一層：最外面是 <html>，裡面有 <body>。","有電腦的話按 F12 → Elements，改改看文字，只有你看得到，重新整理就恢復。"]]};
/* 同一張卡的另一個來源：解開這個旗標也拿得到（旗標 → 哪張卡、那時的「剛才你」）。卡的張數不變，收滿的人不受影響 */
const LORE_ALSO={"hall-r3":{room:"hall-3",did:"留在鳥架旁，等信鳥把回信帶回來。"}};
const loreGot=(room,solved)=>!!solved&&(solved.includes(room)||Object.keys(LORE_ALSO).some(k=>LORE_ALSO[k].room===room&&solved.includes(k)));
const LORE_CARDS=LORE_REGIONS.flatMap(([zone,region])=>LORE_TABLE[zone].map(([room,title,did,web,tryIt])=>({room,zone,region,title,did,web,tryIt})));
/* 守衛題答錯時指回哪一張卡：關 → 題目 id → 房號。對不上的題目不寫。 */
const LORE_QUIZ={
 "pro-01":{message:"tower2",send:"tower2",live:"tower1",stream:"tower1",bus:"tower3",rain:"tower3",notice:"tower3",photos:"engine3",saved:"engine3"},
 "pro-02":{s1:"hall-2",s2:"hall-2",w1:"hall-3",w2:"hall-3",o1:"hall-3",o2:"hall-3",chart:"hall-3",bread:"hall-3",ferry:"hall-3",loan:"hall-3"},
 "pro-03":{no:"map-2",rm:"map-4","sg-白塔城":"map-7","sg-金獅港":"map-7","sg-銀月村":"map-7"},
 "pro-04":{g1:"sort-2",g2:"sort-2",g3:"sort-2",b1:"sort-3",b2:"sort-3",b3:"sort-3",y1:"sort-4",y2:"sort-7",y3:"sort-4",r1:"sort-5",r2:"sort-5",r3:"sort-5"},
 "pro-05":{open:"reply-2",close:"reply-3"}
};
/* 標籤與網址一律當文字顯示，用等寬字 */
const LORE_CODE=/<\/?[A-Za-z][^<>]*>|https?:\/\/|(?:[a-z0-9-]*\.)+[a-z]{2,}|\b(?:F12|GET|POST|href|https|Network|Status|Elements)\b/g;
const loreRich=text=>{
 let out="",at=0;
 for(const m of text.matchAll(LORE_CODE)){out+=htmlText(text.slice(at,m.index))+"<code>"+htmlText(m[0])+"</code>";at=m.index+m[0].length}
 return out+htmlText(text.slice(at));
};
const LORE_LOCK='<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M5 7V5.2a3 3 0 0 1 6 0V7h1v7H4V7zm1.6 0h2.8V5.2a1.4 1.4 0 0 0-2.8 0z"/></svg>';
const LORE_STAR='<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 0l1.9 6.1L16 8l-6.1 1.9L8 16 6.1 9.9 0 8l6.1-1.9z"/></svg>';
const LORE_WAIT=800,LORE_STAY=6000,LORE_SPAWN=4000; /* 滑出前等多久、停多久、最多等解開後的怪出場多久 */

const Lore={
 queue:[],now:null,panel:null,el:null,clock:0,
 card:room=>LORE_CARDS.find(c=>c.room===room),
 has(room){const c=this.card(room);return !!c&&loreGot(room,zonePeek(c.zone)?.solved)},
 /* 只從另一個來源拿到的，「剛才你」照那一次寫 */
 did(c){const solved=zonePeek(c.zone)?.solved||[],k=Object.keys(LORE_ALSO).find(k=>LORE_ALSO[k].room===c.room&&solved.includes(k));return k&&!solved.includes(c.room)?LORE_ALSO[k].did:c.did},
 count(zone){return LORE_CARDS.filter(c=>(!zone||c.zone===zone)&&this.has(c.room)).length},
 reset(){this.queue=[];this.now=null;this.hide();this.close()},
 /* 某間房第一次解開。收滿的獎勵只跟著這一下給：解開旗標收不回去，同一份進度不會領第二次，密語也帶得走碎片數 */
 solved(flag){
  const room=LORE_ALSO[flag]?.room||flag,c=this.card(room);if(!c)return;
  const had=(zonePeek(c.zone)?.solved||[]).some(f=>f!==flag&&(f===room||LORE_ALSO[f]?.room===room)); /* 從另一邊拿過了：再滑出一次就好，不重複給獎勵 */
  const full=!had&&this.count(c.zone)===LORE_TABLE[c.zone].length;
  if(full){S.loot.scraps=Math.min(PASS_LIMIT,S.loot.scraps+1);save(true)}
  this.queue.push({room,wait:LORE_WAIT,left:LORE_STAY,age:0,full});
 },
 /* 畫面在跑、沒有面板蓋著、人在探索房裡 */
 live(){
  const s=battleScene;
  return !!s&&s.mode==="quest"&&!!s.quest&&!!s.hero?.body&&!$("scr-game").classList.contains("hidden")&&!overlayOpen()&&!!phaserGame?.scene.isActive("Explore");
 },
 /* 戰鬥、演出、對話中，或解開後正要出怪：先不出現 */
 busy(age){
  const s=battleScene,q=s.quest;
  if(QuestUi.open||s.dead||q.busy||q.locked||["intro","fight","won","scene"].includes(q.phase)||q.ambushOn)return true;
  if(s.mobs?.getChildren().some(m=>m.active&&!m.getData("dead")&&m.body?.enable))return true;
  if(!q.data||!q.done||age>=LORE_SPAWN)return false;
  const a=q.data.ambush;
  if(a&&!a.manual&&!q.puzzleOpen&&!q.done(a.flag))return true;
  return !!q.data.afterMobs&&!q.afterMobsDone&&q.done(q.data.solve)&&q.data.afterMobs.ready?.(q)!==false;
 },
 tick(dt){
  if(!this.live()){this.hide();return}
  if(!this.now){
   const next=this.queue[0];if(!next)return;
   if(!this.has(next.room)){this.queue.shift();return} /* 換了存檔：這張不是這份進度的 */
   next.age+=dt;
   if(this.busy(next.age))return;
   if((next.wait-=dt)>0)return;
   this.now=this.queue.shift();this.now.age=LORE_SPAWN;
  }
  if(!this.has(this.now.room)){this.now=null;this.hide();return}
  if(this.busy(this.now.age)){this.hide();return}
  if(!this.el||this.el.hidden||this.el.dataset.room!==this.now.room)this.show();
  else if((this.now.left-=dt)<=0){this.now=null;this.hide()}
 },
 element(){
  if(this.el)return this.el;
  const el=this.el=document.createElement("div"); /* 不用 button：會套到按鈕的鐵牌外框，字就跑到框外 */
  el.id="loreCard";el.setAttribute("role","button");el.tabIndex=-1;el.hidden=true;
  el.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation()}); /* 不搶鍵盤焦點 */
  el.addEventListener("click",()=>{el.blur();this.open(el.dataset.room)});
  $("scr-game").append(el);
  return el;
 },
 show(){
  const el=this.element(),c=this.card(this.now.room);
  el.dataset.room=c.room;
  el.innerHTML=`<span class="lore-kicker">${LORE_STAR}知識卡<em>${isDesktop()?"按 I 或點一下":"點一下"}看「試試看」</em></span><b class="lore-title">${loreRich(c.title)}</b>`+
   `<span class="lore-line lore-did"><i>剛才你</i>${loreRich(this.did(c))}</span><span class="lore-line"><i>真的網站</i>${loreRich(c.web)}</span>`+
   (this.now.full?`<span class="lore-bonus">${htmlText(c.region)}知識卡收滿！鍛造碎片 +1</span>`:"");
  el.classList.toggle("is-calm",!!battleScene.fxReduced);
  el.hidden=false;
  /* 裝備卡已經在場、兩張擺不下會蓋到按鍵：這張先等，裝備卡收掉再出來 */
  const other=$("treasureCard");if(this.place(el)&&other&&!other.hidden)el.hidden=true;
  else if(this.now.full&&!this.now.rang&&typeof musicJingle==="function"){this.now.rang=true;musicJingle("lore")}
 },
 hide(){if(this.el)this.el.hidden=true},
 /* 左上或右上，挑比較不擋主角、機關和按鍵的那一邊。回傳：放好以後還是蓋到按鈕 */
 place(el){
  const s=battleScene,cv=s.game.canvas.getBoundingClientRect(),view=s.cameras.main.worldView,fit=SafeArea.box();
  el.style.width="";el.style.maxWidth=fit.right-fit.left+"px";el.style.maxHeight=fit.bottom-fit.top+"px";
  const kx=cv.width/view.width,ky=cv.height/view.height;
  const box=(x1,y1,x2,y2,weight)=>({left:x1,top:y1,right:x2,bottom:y2,weight});
  const world=(x1,y1,x2,y2,weight)=>box(cv.left+(x1-view.x)*kx,cv.top+(y1-view.y)*ky,cv.left+(x2-view.x)*kx,cv.top+(y2-view.y)*ky,weight);
  const shown=n=>{const r=n?.getBoundingClientRect();return r&&r.width&&r.height?r:null};
  const a=s.quest.mapArea||ZONE_MAP; /* 右上小地圖（盤面房會縮小） */
  const map=box(cv.left+a.x/s.scale.width*cv.width,cv.top+a.top/s.scale.height*cv.height,cv.right,cv.top+a.bottom/s.scale.height*cv.height,100);
  const keys=[];
  for(const n of document.querySelectorAll("#scr-game button,#joyBase,#domHud,#tutorialMsg,#treasureCard,#loreCard,#comboChip,#roomBanner,#questBar,#bossTop")){
   if(el.contains(n))continue;
   const card=n.id==="loreCard"||n.id==="treasureCard"; /* 兩張卡進場時在滑動，畫面上量到的位置不準，要用版面位置 */
   const r=card?!n.hidden&&n.offsetWidth&&{left:n.offsetLeft,top:n.offsetTop,right:n.offsetLeft+n.offsetWidth,bottom:n.offsetTop+n.offsetHeight}:shown(n);
   if(r)keys.push({...box(r.left,r.top,r.right,r.bottom,card?1e6:100),press:n.tagName==="BUTTON"})}
  const h=s.hero,avoid=[map,...keys,world(h.x-50,h.body.bottom-170,h.x+50,h.body.bottom,12)];
  for(const t of s.quest.things||[])if(Number.isFinite(t.x)&&t.type!=="light")avoid.push(world(t.x-45,(t.base??GROUND_Y)-130,t.x+45,t.base??GROUND_Y,1));
  const W=el.offsetWidth,H=el.offsetHeight,hud=shown($("domHud")),menu=shown($("btnMenu"));
  /* 左右兩欄各從最上面排起；欄位上半部有別的按鈕（例如「追逐」）就多一個排在它下面的位置 */
  const spots=[["left",fit.left,(hud?.bottom??cv.top+56)+6],["right",fit.right-W,Math.max(map.bottom,menu?.bottom??0)+6]].flatMap(([side,x,y])=>
   [y,...keys.filter(k=>k.left<x+W&&k.right>x&&k.bottom>y&&k.bottom<innerHeight/2).map(k=>k.bottom+6)].map(y=>({side,x,y})));
  const cost=p=>avoid.reduce((sum,o)=>sum+o.weight*Math.max(0,Math.min(p.x+W,o.right)-Math.max(p.x,o.left))*Math.max(0,Math.min(p.y+H,o.bottom)-Math.max(p.y,o.top)),0)
   +(p.y+H>fit.bottom?1e9:0);
  const hero=cv.left+(h.x-view.x)*kx,far=hero>innerWidth/2?"left":"right";
  /* 矮螢幕兩邊都會壓到東西：沿著上半部每 24px 找一個不壓的空位 */
  if(Math.min(...spots.map(cost))>0)for(let x=fit.left;x<=fit.right-W;x+=24)for(const y of [fit.top,(hud?.bottom??cv.top+56)+6,(menu?.bottom??0)+6])spots.push({side:x+W/2<innerWidth/2?"left":"right",x,y});
  /* 另一張卡在場：左右緊挨著、正下方都算一個位置，兩張才不會疊在一起 */
  for(const k of keys.filter(k=>k.weight>100))for(const [x,y] of [[k.left-W-4,k.top],[k.right+4,k.top],[fit.left,k.bottom+4],[fit.right-W,k.bottom+4]])
   if(x>=fit.left&&x<=fit.right-W)spots.push({side:x+W/2<innerWidth/2?"left":"right",x,y});
  /* 一樣空就靠邊：卡停在正中間，另一張就沒地方放 */
  const edge=p=>Math.min(p.x-fit.left,fit.right-W-p.x);
  spots.sort((a,b)=>cost(a)-cost(b)||edge(a)-edge(b)||(a.side===far?-1:1));
  const at={...spots[0]};
  /* 還是疊到另一張：那一側剩下的寬度夠看，就收窄放進去 */
  const hit=keys.find(k=>k.weight>100&&at.x<k.right&&at.x+W>k.left&&at.y<k.bottom&&at.y+H>k.top);
  if(hit){const L=hit.left-4-fit.left,R=fit.right-hit.right-4;
   if(Math.max(L,R)>=264){el.style.width=Math.min(W,Math.max(L,R))+"px";at.x=L>=R?fit.left:hit.right+4;at.side=L>=R?"left":"right"}}
  el.dataset.side=at.side;el.style.left=at.x+"px";const y=Math.max(fit.top,Math.min(at.y,fit.bottom-H));el.style.top=y+"px";
  const w=el.offsetWidth,tall=el.offsetHeight;
  return keys.some(k=>(k.press||k.weight>100)&&at.x<k.right-2&&at.x+w>k.left+2&&y<k.bottom-2&&y+tall>k.top+2);
 },
 open(room){
  const c=this.card(room);if(!c||!this.has(room))return;
  let p=$("lorePanel");
  if(!p){
   p=document.createElement("div");p.id="lorePanel";p.className="help-panel lore-panel hidden";
   p.setAttribute("role","dialog");p.setAttribute("aria-modal","true");p.setAttribute("aria-labelledby","loreTitle");
   p.addEventListener("click",e=>{if(e.target===p||e.target.closest(".lore-close"))this.close()});
   document.body.append(p);
  }
  const part=(name,text)=>`<div class="lore-part"><i>${name}</i><p>${loreRich(text)}</p></div>`;
  p.innerHTML=`<div class="lore-detail"><div class="lore-body"><span class="lore-kicker">${LORE_STAR}知識卡・${htmlText(c.region)}</span><h2 id="loreTitle">${loreRich(c.title)}</h2>`+
   part("剛才你",this.did(c))+part("真的網站",c.web)+part("試試看",c.tryIt)+`</div><button type="button" class="primary lore-close">關閉</button></div>`;
  const inGame=!$("scr-game").classList.contains("hidden");
  this.panel={room,back:document.activeElement,inGame};
  if(this.now?.room===room)this.now=null; /* 看過細的，角落那張就收掉 */
  this.hide();p.classList.remove("hidden");
  if(inGame)pauseExplore();
  p.querySelector(".lore-close").focus({preventScroll:true});
 },
 close(){
  const open=this.panel;if(!open)return;
  this.panel=null;$("lorePanel").classList.add("hidden");
  document.activeElement?.blur?.();
  if(open.inGame)resumeExplore();
  else if(open.back?.isConnected)open.back.focus?.({preventScroll:true});
 },
 /* 「線索」頁 */
 renderBook(){
  const el=$("loreBook");if(!el)return;
  $("loreJump").textContent=`知識卡 ${this.count()}／${LORE_CARDS.length} ▾`;
  if(!el.onclick)el.onclick=e=>{const b=e.target.closest("button[data-lore]");if(b)this.open(b.dataset.lore)};
  el.innerHTML=`<h3>知識卡 ${this.count()}／${LORE_CARDS.length}</h3>`+LORE_REGIONS.map(([zone,region])=>{
   const cards=LORE_CARDS.filter(c=>c.zone===zone),n=this.count(zone);
   return `<section class="lore-region"><h4>${htmlText(region)} <span>${n}／${cards.length}</span>${n===cards.length?'<em class="lore-full">收滿</em>':""}</h4><div class="lore-grid">`+
    cards.map(c=>this.has(c.room)?`<button type="button" class="lore-chip" data-lore="${c.room}">${loreRich(c.title)}</button>`
     :`<span class="lore-chip is-locked">${LORE_LOCK}<span class="sr-only">還沒拿到：</span>${htmlText(ZONES.rooms[c.room]?.name||c.room)}</span>`).join("")+`</div></section>`;
  }).join("");
 },
 /* 守衛題答錯：指回哪一張卡（沒拿到那張、對不上的題目＝不加）。在 judge 換掉畫面之前呼叫 */
 quizCard(stage,res,qdef){
  const table=LORE_QUIZ[stage],deal=QuestUi.quizDeal,state=QuestUi.state;if(!table||!deal||!state)return null;
  const type=qdef?.type||"sort";let id;
  if(type==="sort")id=res.item?.id;
  else if(type==="order")id=deal.id;
  else if(type==="pick")id=deal.find((it,i)=>state.picks[i]!==it.ansIndex)?.id;
  else if(type==="fill"){
   const row=deal.item.rows.find((r,i)=>state.picks[i]!==r.ans);
   id=stage==="pro-05"&&row?(row.options[row.ans].includes("／")?"close":"open"):row?.id;
  }
  const room=Object.hasOwn(table,id??"")?table[id]:null;
  return room&&this.has(room)?this.card(room):null;
 },
 quizHint(c){
  const box=QuestUi.mode==="card"&&QuestUi.root().querySelector(".q-box");if(!box)return;
  const p=document.createElement("p");p.className="q-lore";
  p.innerHTML=`<button type="button" tabindex="-1">${LORE_STAR}想一想知識卡〈${loreRich(c.title)}〉</button>`;
  p.firstChild.addEventListener("pointerdown",e=>e.preventDefault());
  p.firstChild.addEventListener("click",()=>this.open(c.room));
  box.insertBefore(p,box.querySelector(".q-foot"));
 }
};

/* ===== 接上遊戲（只包一層，原本的流程不動） ===== */
if(typeof ZoneRoom==="function"){
 const solve=ZoneRoom.prototype.solve;
 ZoneRoom.prototype.solve=function(flag){const first=!this.done(flag);solve.call(this,flag);if(first)Lore.solved(flag)};
}
if(typeof QuestRoom==="function"){
 const judge=QuestRoom.prototype.judge;
 QuestRoom.prototype.judge=function(res,qdef){
  const card=res.ok?null:Lore.quizCard(this.id,res,qdef);
  judge.call(this,res,qdef);
  if(card)Lore.quizHint(card);
 };
}
if(typeof CastleRun!=="undefined"){
 const reset=CastleRun.reset; /* 換存檔格、新遊戲、換班、讀密語、回標題 */
 CastleRun.reset=function(){reset.call(this);Lore.reset()};
}
addEventListener("keydown",e=>{
 if(Lore.panel){
  if(e.code==="Escape"||e.code==="KeyI"){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)Lore.close()}
  return;
 }
 if(e.code!=="KeyI"||e.repeat||e.ctrlKey||e.metaKey||e.altKey||isTyping()||KeyInput.actionsFor(e.code).length)return;
 if(Lore.el&&!Lore.el.hidden){e.preventDefault();e.stopImmediatePropagation();Lore.open(Lore.el.dataset.room)}
},true);
setInterval(()=>{const t=performance.now(),dt=Math.min(250,t-(Lore.clock||t));Lore.clock=t;Lore.tick(dt)},100);
