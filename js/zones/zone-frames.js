"use strict";
/* 第 1 章關 2 懸門畫廊（十房）。盤面規則在 puzzle-frames.js（含步數、卡死、亂按的測試），畫面零件在 zone-frames-view.js。
   房：1 畫廊前廳 → 2 掛門牌 → 3 空畫框 → 4 少一張牌 → 5 描述對不上 → 6 斷頭路（伏擊）↑ 7 畫中門 ← 8 迴廊總圖 ← 9 守衛房；
       10 密室在 1 的上面（變霧）。
   房裡每一樣能按上的東西（地上的牌與畫、凹槽、門、鈴、放下的位置）都是一個 thing；能不能做一律問 PuzzleFrames.actions。
   存檔只記每樣東西上次放下的位置，手上抱著什麼不存（carry.js 的約定）。 */
(function registerFrames(){
  if(typeof Castle==="undefined"||typeof ZONES==="undefined"||typeof Carry==="undefined"||typeof PuzzleFrames==="undefined"
    ||typeof ZonePuzzle==="undefined"||typeof FramesView==="undefined")return;
  const V=FramesView,ZID="ch1-frames",GUARD_WON="frames-guard",AMBUSH="frames-ambush";
  /* ox＝盤面座標往右移多少，width＝遊戲裡的房寬。兩端留給手機的搖桿與按鍵；
     手機進房落點固定在 x=260（zoneSafeX），所以 ox 要讓鈴和牌子離 260 超過按上範圍。 */
  const LAYOUT={"2":{ox:270,width:1240},"3":{ox:270,width:1590},"4":{ox:300,width:2070},"5":{ox:300,width:1620},"7":{ox:300,width:2240},"8":{ox:310,width:2250}};
  const ROOM_KEY=id=>"frames-"+id;

  /* ---------- 存檔：攤成一層的字串清單（分區存檔不收巢狀物件） ---------- */
  const pair=text=>{const i=text.indexOf(":");return [text.slice(0,i),text.slice(i+1)]};
  const flags=list=>Object.fromEntries(list.map(k=>[k,true]));
  function readBoard(id,rec){
    if(!rec)return PuzzleFrames.start(id);
    try{return PuzzleFrames.load(id,{v:rec.v,room:id,island:rec.island,hold:null,at:Object.fromEntries(rec.at.map(pair)),on:flags(rec.on),seen:{hung:flags(rec.hung)}})}
    catch(e){return PuzzleFrames.start(id)}
  }
  function writeBoard(state,from){
    const at=Object.entries(state.at).map(([item,place])=>item+":"+place);
    if(state.hold)at.push(state.hold+":"+from); /* 手上抱著的記回原本的位置 */
    return {v:state.v,island:state.island,at,on:Object.keys(state.on),hung:Object.keys(state.seen.hung)};
  }
  const putRecord=(key,value)=>{const w=zoneWorld(ZID);w.puzzle={...w.puzzle,[key]:value};save()};
  /* 自己畫的名牌也登記給房間：頭上出現符號時往上讓、壓到小地圖時淡掉 */
  const nameplate=(room,t)=>{const entry={t,x:t.x,y0:t.y};room.plates.push(entry);return entry};

  /* ================= 其他零件 ================= */
  /* 蒙眼的看守人：講怎麼認畫與認牌（守衛房出題前的線索） */
  function frKeeper(room,d){
    const s=room.s;V.statue(s,d.x,d.base+2,130,"f-keeper");s.add.ellipse(d.x,d.base+6,84,12,0x000000,.4).setDepth(3);
    room.plate(d.x,d.base-160,"畫廊看守人");
    return {r:70,mark:()=>zoneWorld(ZID).puzzle?.keeper?"seen":"new",
      use:()=>{putRecord("keeper",{seen:true});room.say("畫廊看守人","",[
        "我的眼睛看不見。alt 替代文字讓我聽得懂這張圖；純裝飾的圖寫 alt=\"\"。",
        "門楣是 <a>，門牌 href 寫要去的檔名（例如 crow.html），中文檔名也合法。",
        "<img> 沒有結尾標籤，src 指圖片位置；載不到時 alt 也可能直接顯示。"])}};
  }
  /* 牆上掛著看的畫（附小字），不能拿 */
  function frShow(room,d){
    const s=room.s;
    s.add.image(d.x,225,V.emptyFrame(s)).setDepth(3.4);s.add.image(d.x,225,V.picture(s,d.shows)).setDepth(3.5);V.paper(s,d.x,296,d.text).setDepth(3.6);
    return {};
  }
  /* 通往密室的細裂縫 */
  function frCrack(room,d){
    const s=room.s,g=s.add.graphics().setDepth(3.3),x=d.x,B=GROUND_Y;
    g.fillStyle(0x05040c,.95).fillPoints([[-7,0],[-16,-46],[-4,-84],[-12,-122],[3,-158],[8,-112],[0,-84],[12,-42],[8,0]].map(([dx,dy])=>({x:x+dx,y:B+dy})),true);
    g.lineStyle(2,0x9aa2c8,.55).lineBetween(x-16,B-46,x-30,B-54);g.lineBetween(x+8,B-112,x+24,B-124);
    nameplate(room,V.tag(s,x,B-182,"細裂縫",{size:15,color:"#c9c6e0"}));
    /* 變成霧飄進裂縫就鑽進去。飛行時鍵盤的 ↑ 是往上飛，不能靠「按上」；出來後要先離開裂縫才會再鑽 */
    let armed=false;
    return {update(){
      const h=s.hero,inside=Math.abs(h.x-x)<28&&h.body.bottom>B-90;
      if(!inside){armed=true;return}
      if(armed&&s.form==="霧"&&!room.busy&&room.phase==="explore"){armed=false;room.go("frames-10","to-f1")}
    }};
  }
  /* 缺角門牌的門：走進去原地彈回，怪物跟著醒來 */
  function frChip(room,d){
    const s=room.s,x=d.x,B=d.base,arch=V.arch(s,x,B);arch.set("月");
    const chip=s.textures.exists("f-plaque-chip"),p=s.add.image(x,B-176,chip?"f-plaque-chip":V.plaque(s,"月")).setDisplaySize(50,50).setDepth(6.5);
    if(!chip)s.add.graphics().setDepth(6.6).fillStyle(0x0d0a18,1).fillTriangle(x+4,B-203,x+28,B-203,x+28,B-179);
    nameplate(room,V.tag(s,x,B-218,"缺角的牌",{color:"#ffb3b3",size:16}));
    const chipTag=typeof Ch1BoardView!=="undefined"?Ch1BoardView.tag(s,'href=\n"cro.html"',{x,y:B-142,size:11,depth:6.8,color:"#fecaca",bg:"#5c1919"}):null;
    const wake=()=>{if(!room.done(AMBUSH)&&!room.ambushOn){zoneSfx("portal-bounce");room.ambush(true)}};
    return {r:44,mark:()=>"seen",
      use:()=>{zoneSfx("portal-bounce");s.fxRing(x,B-80,0xff9ca8,1.6);s.fxShake(180,.006);
        room.place(x-110,B);s.hero.setVelocity(-220,-200);room.say0("模擬：伺服器說找不到 cro.html（404），門把人彈回來了！");
        if(typeof Ch1Board!=="undefined"&&typeof Ch1BoardView!=="undefined")Ch1BoardView.openModal(Ch1Board.renderBrokenLink(),{auto:true});
        wake()},
      dispose:()=>chipTag?.destroy(),
      update:()=>{if(s.hero.x>d.trigger&&!s.dead&&room.phase==="explore")wake();p.setAlpha(.85+.15*Math.sin(s.time.now/260))}};
  }
  /* 第 8 房出口台上的守衛房門：台子升起來才出現 */
  function frGuardDoor(room,d){
    const s=room.s,B=d.base,im=zoneImg(s,"door",d.x,B+6,150,3.4),tag=V.tag(s,d.x,B-138,"守衛房",{size:17});nameplate(room,tag);
    const open=()=>room.opened("frames-8");
    return {r:52,show:on=>{im.setVisible(on);tag.setVisible(on)},
      mark:()=>open()?(zoneWorld(ZID).solved.includes(GUARD_WON)?"seen":"new"):"shut",
      use:()=>{if(!open()){room.say0("出口台還沒通。");return}room.go("frames-9","back")}};
  }

  /* 牆面壓暗，畫框、門牌才跳得出來；地板與坑洞維持原本的斷崖畫法 */
  const dim=(s,width)=>s.add.rectangle(width/2,GROUND_Y/2,width+800,GROUND_Y,0x060412,.22).setDepth(1.5);
  function frDim(room){if(!room.data.things.some(t=>t.type==="fr-board"))dim(room.s,room.data.width);return {}} /* 盤面房在鋪牆面時一起壓暗 */

  /* ================= 房間資料 ================= */
  const hints=(first,second,third)=>[{at:45,text:first},{at:90,text:second,glow:"next"},{at:135,text:third||"看好了，下一步按那裡。",glow:"next",demo:"next"}];
  const base=(name,o)=>({skipTex:/^c1-key-wall$/,name,width:1170,safe:true,bg:"f-bg-gal-front",bgTop:true,ledge:"stone",bgm:"gallery",gaps:[],platforms:[],hints:[],hintBy:"看守人",...o,things:[{type:"fr-dim",id:"dim"},...(o.things||[])]});
  function puzzleRoom(n,name,o){
    const def=PuzzleFrames.rooms[n],L=LAYOUT[n],key=ROOM_KEY(n),islands=Object.entries(def.islands).filter(([k])=>!(n==="8"&&k==="X")).map(([,v])=>v);
    const gaps=[];
    for(let i=1;i<islands.length;i++){const from=islands[i-1].x1+L.ox,to=islands[i].x0+L.ox;if(to-from>=40)gaps.push({from,to})}
    if(n==="3")gaps.push({from:620+L.ox,to:760+L.ox});
    if(n==="8")gaps.push({from:920+L.ox,to:990+L.ox});
    const platforms=def.platforms.filter(p=>p.y<GROUND_Y&&p.id!=="step"&&p.id!=="x").map(p=>({x1:p.x0+L.ox,x2:p.x1+L.ox,top:p.y}));
    return base(name,{width:L.width,gaps,platforms,solve:key,carry:true,smallMap:true,...o,things:[{type:"fr-board",id:"next",board:n},...(o.things||[])]});
  }
  Object.assign(ZONES.rooms,{
    "frames-1":base("畫廊前廳",{width:1580,padR:250,earlyFight:true,mobs:[[1120,"skeleton"],[1280,"grimoire"]],alias:{"crack":"to-f10"},
      goal:"目標：往右走進畫廊",intro:"牆上掛著畫，畫下各有一行小字。看守人蒙著眼站在那裡。",
      things:[
        {type:"fr-show",id:"show-a",x:300,shows:"bridge",text:"能走過溪的扶手石橋"},
        {type:"fr-keeper",id:"keeper",x:560},
        {type:"fr-show",id:"show-b",x:760,shows:"lamp",text:"照亮夜路的銅吊燈"},
        {type:"candle",id:"a",x:180},{type:"candle",id:"b",x:1060}]}),
    "frames-2":puzzleRoom("2","掛門牌",{entry:"to-f1",
      goal:"目標：走到對面的鹿島",doneGoal:"目標：往右走到下一間",intro:"三座浮島隔著深淵，路口的門樓都沒掛門牌。",doneText:"石橋升起來了！往右走。",
      hints:hints("地上那塊牌子可以抱起來。門樓上有掛鉤。","牌上寫哪座島，路就接到哪座島。")}),
    "frames-3":puzzleRoom("3","空畫框",{entry:"to-f2",
      afterMobs:{mobs:[[920,"skeleton"],[1050,"grimoire"]],range:[390,1135]},
      goal:"目標：走到右邊的出口",doneGoal:"目標：往右走到下一間",intro:"前面斷了一截。空畫框下寫著一行小字。",doneText:"橋接上了！過橋往右走，鐵柵也升起來了。",
      hints:hints("讀一讀畫框下面那行小字。","放對的畫，畫裡的東西會變成真的。")}),
    "frames-4":puzzleRoom("4","少一張牌",{entry:"to-f3",trapEntry:["to-f5"],
      afterMobs:{mobs:[[820,"skeleton"],[960,"grimoire"]],range:[790,1200]},
      goal:"目標：打開鴉島的出口鎖",doneGoal:"目標：往右走進下一間",intro:"三座門，門牌卻只有兩張。鴉島盡頭的出口上了鎖。",doneText:"出口打開了！石橋也升起來了，往右走。",
      hints:hints("留在門上的牌子帶不走。想想哪一張之後還用得到。","收回鈴能把掛在別座島的牌叫回身邊。")}),
    "frames-5":puzzleRoom("5","描述對不上",{entry:"to-f4",
      goal:"目標：讓盲眼守衛讓路，走到出口",doneGoal:"目標：往右走到下一間",intro:"盲眼守衛用手摸畫下的牌子。牠看不見畫。",doneText:"鐵柵升起來了！往右走。",
      hints:hints("守衛摸的是牌子上的字。看看字跟畫合不合。","地上的牌子不只一張，把對得上的那張換上去。")}),
    "frames-6":base("斷頭路",{skipTex:/^(f-wall-(crow|deer)|c1-key-wall)$/,entry:"to-f5",alias:{"stair":"to-f7"},
      steps:[
        {x1:880,x2:1060,top:360,when:room=>room.done(AMBUSH)&&Ch1Route.passed(room)},
        {x1:990,x2:1160,top:250,when:room=>room.done(AMBUSH)&&Ch1Route.passed(room)},
        {x1:880,x2:1080,top:140,when:room=>room.done(AMBUSH)&&Ch1Route.passed(room)}
      ],
      goal:textTable(
        [(w,room)=>room.ambushOn,"目標：打退守在這裡的怪物"],
        [(w,room)=>!room.done(AMBUSH),"目標：找路往上走"],
        [(w,room)=>Ch1Route.passed(room),"目標：踩石台跳上缺口"],
        [(w,room)=>abilityUsable("mist"),"目標：化霧飄過牆上的缺口"],
        "目標：到石座拿透明薄紗"),
      intro:"路到這裡就斷了。只有一座掛著缺角牌的門，缺口被一道牆隔開。",foes:["skeleton","grimoire"],
      ambush:{flag:AMBUSH,manual:true,mobs:[[760,"skeleton"],[300,"grimoire"]],say:"門裡的怪物被驚動了！打退牠們，石台才會伸出來。"},
      /* v92 打退怪物：牆上露出偏高的缺口、霧石座升起；化霧稍微升起飄過去，石台伸出後跳上缺口 */
      abilityPickup:{key:"mist",x:690,ready:()=>zoneWorld(ZID).solved.includes(AMBUSH),riseText:"牆上的石板碎了，露出一個缺口！石座也升起來了。",hint:"缺口的邊緣沾著一層白霧。"},
      abilityRoute:{id:"frames-gap",key:"mist",kind:"mist",fromX:780,toX:860,top:420,art:"frame-crack",safeBefore:690,safeAfter:930,
        reason:"缺口開得偏高，人跨不過去。",where:"打退怪物，缺口和石座就會出現。",doneText:"飄過缺口了！變回人形，踩石台往上去。"},
      things:[{type:"fr-chip",id:"chip",x:560,trigger:680},{type:"c1-barrier",id:"gapwall",style:"frame",x:820,flag:AMBUSH},{type:"candle",id:"a",x:220},{type:"candle",id:"b",x:1070}]}),
    "frames-7":puzzleRoom("7","畫中門",{entry:"to-f6",alias:{"stair":"to-f6"},
      goal:"目標：打開最遠那頭的出口鎖",doneGoal:"目標：往右走進下一間",intro:"兩面牆、幾幅畫。出口鎖在最遠的那一頭。",doneText:"出口打開了！往右走出去。",
      hints:hints("畫框下的小字寫著這面牆要什麼。","門的畫掛上牆，牆上那條路就會通。")}),
    "frames-8":puzzleRoom("8","迴廊總圖",{entry:"to-f7",alias:{"back-7":"to-f7","short-fork":"to-f7"},
      goal:"目標：走上月島出口台",doneGoal:"目標：上出口台，進守衛房",intro:"四座門、三張牌、兩幅畫。月島上方的出口台四面都鎖著。",doneText:"出口台通了！上面的門通往守衛房。",
      hints:hints("暗處要先有光。缺口要先有橋。","掛過的牌可以用收回鈴叫回來。"),
      things:[{type:"fr-guard-door",id:"guard-door",to:"frames-9",x:LAYOUT["8"].ox+190,base:230}]}),
    "frames-10":base("密室",{alias:{"stair":"to-f1"},
      goal:textTable(
        [w=>w.chests.includes("frames-c1"),"目標：從缺口落下回畫廊前廳"],
        "目標：看看霧道後藏了什麼"),intro:"霧道後是一間堆著舊畫框的小室。",
      platforms:[{x1:760,x2:920,top:GROUND_Y-115}],
      things:[{type:"fr-show",id:"old",x:430,shows:"door",text:"回家的那扇門"},{type:"chest",id:"frames-c1",x:840,base:GROUND_Y-115},{type:"candle",id:"a",x:620}]})
  });

  /* ================= 守衛房：缺角畫框 ================= */
  const beaten=()=>zoneWorld(ZID).solved.includes(GUARD_WON);
  const PLATFORMS=[{x1:220,x2:380,top:GROUND_Y-135},{x1:780,x2:940,top:GROUND_Y-135}];
  const fDemo=(label,code,body)=>({label,code,html:typeof Ch1Board!=="undefined"?Ch1Board.demoHtml(label,body):body});
  const fEsc=s=>typeof Ch1Board!=="undefined"&&Ch1Board.esc?Ch1Board.esc(s):String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const fImg=(k,alt)=>typeof Ch1Board!=="undefined"&&Ch1Board.realImg?Ch1Board.realImg(k,alt):"";
  const guessNote=(c,it)=>`<p class="note err">你猜的是「${fEsc(it.options[c])}」，跟實際結果不同。</p>`;
  const pickItem=(iid,group,kind,prompt,options,why,demo)=>({id:iid,group,kind,prompt,options,ans:0,why,shuffle:true,demo});
  const QUIZ={type:"pick",keepCorrect:true,rule:"回想剛才的畫廊，選出正確的 HTML 答案",count:3,reducedCount:2,reduceAt:3,hintAt:2,submitLabel:"說給畫框聽",
    items:[
      pickItem("g1","href-swap","bug","想連到目標檔名 crow.html，畫面顯示字為「鴉島」。原碼寫 <a href=\"鴉島\">crow.html</a>，錯在哪？",
        ["href 要寫 crow.html，中間才放「鴉島」","<a> 要改成 <img>","檔名不可含 .html"],
        "href 是要去的目標檔名，標籤夾住的是給人看的文字；中文檔名本身合法，錯在對不上實際檔名。",
        c=>c===1?fDemo("你選的改成 <img> 實際結果","<img src=\"鴉島\" alt=\"crow.html\">","<div class=\"row err\">"+fImg("brokenImg","crow.html")+"<div><b>img 不是超連結</b><br><small>點了不會跳頁，且找不到「鴉島」圖檔。</small></div></div>")
          :fDemo("原碼實際結果（.html 是合法副檔名）","<a href=\"鴉島\">crow.html</a>","<p class=\"err\">模擬點擊：伺服器說找不到「鴉島」（404）</p><p>畫面字印成：<a href=\"#bad\">crow.html</a>；檔名含 .html 完全合法。</p>")),
      pickItem("g2","href-swap","view","網頁上出現藍色底線可點文字「鹿島」，點下去前往 deer.html，對應原碼是？",
        ["<a href=\"deer.html\">鹿島</a>","<a href=\"鹿島\">deer.html</a>","<img src=\"deer.html\">"],
        "href 寫要去的位置 deer.html，中間放給人看的「鹿島」。",
        c=>c===1?fDemo("你選的 <a href=\"鹿島\">deer.html</a>","<a href=\"鹿島\">deer.html</a>","<p class=\"err\">畫面顯示成 <a href=\"#bad\">deer.html</a>，點下去會找「鹿島」（模擬 404）。</p>")
          :fDemo("你選的 <img src=\"deer.html\">","<img src=\"deer.html\">","<div class=\"row err\">"+fImg("brokenImg","")+"<div><b>這不是連結</b><br><small>把 HTML 網頁當圖片載入只會破圖。</small></div></div>")),
      pickItem("b1","bad-404","code","缺角門牌寫 <a href=\"cro.html\">鴉島</a>（少了字、檔案不存在），點下去會怎樣？",
        ["模擬：伺服器說找不到（404）","瀏覽器會自動猜成 crow.html","網頁把門牌改寫成正確檔名"],
        "404 是伺服器找不到檔案時回的訊息，瀏覽器不會替你改錯字。",
        (c,it)=>fDemo("模擬：伺服器說找不到","<a href=\"cro.html\">鴉島</a>","<p class=\"err\">模擬：伺服器說找不到 cro.html（404）</p>"+guessNote(c,it)+"<p class=\"note\">瀏覽器不會猜成 crow.html，也不會改寫門牌。</p>")),
      pickItem("b2","bad-404","bug","門牌寫 <a href=\"中文頁.html\">說明</a> 但伺服器裡根本沒有這個檔。真正的原因是？",
        ["寫的檔名跟實際存在的檔名對不上","中文檔名在 HTML 裡是非法的","少了 </a> 結尾標籤"],
        "中文檔名也合法；找不到檔案的原因是它對不上伺服器裡真正的檔名。",
        (c,it)=>fDemo("模擬 404 說明","<a href=\"中文頁.html\">說明</a>","<p class=\"err\">模擬：伺服器說找不到「中文頁.html」（404）</p>"+guessNote(c,it)+"<p class=\"note\">中文檔名合法，且原碼已經有 &lt;/a&gt;；問題只在檔案不存在。</p>")),
      pickItem("i1","img-tag","bug","寫成 <img src=\"bridge.png\"></img> 放扶手石橋圖，哪個說法最正確？",
        ["<img> 沒有結尾標籤，不寫 </img>","<img> 必須包文字在中間","src 只能寫中文名稱"],
        "img 的 src 是圖片位置，是單標籤、沒有結尾標籤。",
        c=>c===1?fDemo("你說 <img> 要包文字","<img src=\"bridge.png\">扶手石橋</img>","<div class=\"row err\">"+fImg("bridge","")+"<div><b>扶手石橋</b>（文字不會收進圖裡）</div></div><p class=\"note\">&lt;img&gt; 是單標籤，替代文字要寫在 alt 屬性。</p>")
          :fDemo("英文檔名完全合法","<img src=\"bridge.png\" alt=\"扶手石橋\">","<div class=\"row\">"+fImg("bridge","扶手石橋")+"<div><b>bridge.png 正常載入</b></div></div><p class=\"note err\">src 可用英文或中文檔名，沒有「只能中文」。</p>")),
      pickItem("i2","img-tag","view","圖框裡還沒放圖，先顯示「待放圖」。要放扶手橋圖片應該怎麼填？",
        ["在 src 填 bridge.png","把 alt 改成 bridge.png","改成 <a href=\"bridge.png\">"],
        "src 決定要載入哪一張圖，alt 是替代文字。",
        c=>c===1?fDemo("你選的把 alt 改成 bridge.png","<img src=\"\" alt=\"bridge.png\">","<div class=\"row err\">"+fImg("empty","bridge.png")+"<div><b>還是沒圖</b><br><small>alt 只是說明文字，不會載入圖片。</small></div></div>")
          :fDemo("你選的改成 <a href=\"bridge.png\">","<a href=\"bridge.png\">扶手橋</a>","<p class=\"err\"><a href=\"#bridge\">扶手橋</a> → 變成超連結，不會把圖直接放進畫框。</p>")),
      pickItem("w1","alt-purpose","code","盲眼守衛看不見吊燈圖，<img src=\"lamp.png\" alt=\"…\"> 的替代文字該寫什麼？",
        ["亮著的銅吊燈","lamp.png","圖一"],
        "alt 是給看不見圖的人聽的說明，破圖時也可能顯示；寫檔名或編號沒辦法讓人懂。",
        c=>c===1?fDemo("你選的 alt=\"lamp.png\"","<img src=\"lamp.png\" alt=\"lamp.png\">","<div class=\"row\">"+fImg("lamp","lamp.png")+"<div class=\"say bad\">守衛聽到：lamp.png ✕（只聽到檔名）</div></div>")
          :fDemo("你選的 alt=\"圖一\"","<img src=\"lamp.png\" alt=\"圖一\">","<div class=\"row\">"+fImg("lamp","圖一")+"<div class=\"say bad\">守衛聽到：圖一 ✕（不知是什麼圖）</div></div>")),
      pickItem("w2","alt-purpose","view","圖片破圖時，<img src=\"brazier.png\" alt=\"燒旺的火盆\"> 通常能讓讀者看見什麼？",
        ["破圖圖示配文字「燒旺的火盆」","什麼都看不到變成全黑","自動跳轉到首頁"],
        "圖片載不出來時，alt 文字也可能顯示在破圖旁，協助人理解圖片內容。",
        (c,it)=>fDemo("破圖＋alt 實際結果","<img src=\"brazier.png\" alt=\"燒旺的火盆\">","<div class=\"row\">"+fImg("brokenImg","燒旺的火盆")+"<div><b>燒旺的火盆</b></div></div>"+guessNote(c,it)+"<p class=\"note\">不會變全黑，也不會自動跳回首頁。</p>")),
      pickItem("d1","alt-deco","code","一張純粹裝飾用的金色花邊線條，alt 應該怎麼寫？",
        ["alt=\"\"（空字串）","alt=\"一條很漂亮的金色裝飾線條\"","把 <img> 改成 <a>"],
        "純裝飾的圖寫 alt=\"\"，讀螢幕軟體就會安靜跳過，不會干擾聽重點。",
        c=>c===1?fDemo("你選的長文字 alt","<img src=\"border.png\" alt=\"一條很漂亮的金色裝飾線條\">","<div class=\"row\">"+fImg("decoBorder","一條很漂亮的金色裝飾線條")+"<div class=\"say bad\">讀螢幕：一條很漂亮的金色裝飾線條……（干擾閱讀重點）</div></div>")
          :fDemo("你選的改成 <a>","<a href=\"border.png\"></a>","<p class=\"err\"><a href=\"#border\"></a>裝飾線條變成空的超連結（&lt;a&gt; 沒圖也沒字），更會讓讀螢幕混亂。</p>")),
      pickItem("d2","alt-deco","bug","如果每條裝飾花邊都硬寫很長的 alt，對看不見圖的人有什麼影響？",
        ["會聽到一堆沒用的重複說明，較慢找到重點","圖片會自動隱形","瀏覽器會跳出 404"],
        "純裝飾圖寫 alt=\"\" 才能讓讀螢幕專心讀真正的資訊。",
        (c,it)=>fDemo("裝飾圖寫太長 vs alt=\"\"","<img src=\"border.png\" alt=\"金色花邊\">","<div class=\"row\">"+fImg("decoBorder","金色花邊")+"<div class=\"say bad\">讀螢幕一直唸出：金色花邊、金色花邊…</div></div>"+guessNote(c,it)+"<p class=\"note\">圖片不會隱形，也不會因此變 404。</p>")),
      pickItem("t1","link-text","view","多島換乘表上，把鴉牌從門一召回後，門一在網頁上會變成什麼？",
        ["沒有 href 的無效門（變灰不可連）","仍然能傳送去鴉島","自動改成連到鹿島"],
        "牌召回後原門失去 href，連結同步失效變灰。",
        (c,it)=>fDemo("召回後原門實際結果","<a>門一（已失效）</a>","<p><a class=\"off\">門一（無牌，已失效）</a></p>"+guessNote(c,it)+"<p class=\"note\">原門不會保留連結，也不會自己改連鹿島。</p>")),
      pickItem("t2","link-text","code","<a href=\"moon.html\">月島出口台</a> 裡的「月島出口台」有什麼作用？",
        ["顯示在畫面上給人看並點擊的文字","伺服器必須建立的資料夾名稱","圖片的替代文字"],
        "href 是目標位置，標籤中間夾住的是給人看的連結文字。",
        (c,it)=>fDemo("原碼實際結果","<a href=\"moon.html\">月島出口台</a>","<p><a href=\"#moon\">月島出口台</a> <span class=\"badge ok-tag\">前往 moon.html</span></p>"+guessNote(c,it)+"<p class=\"note\">標籤中間的字是顯示在畫面的連結文字。</p>")),
      pickItem("il1","img-link","bug","想讓一張門的圖「按了就走到鹿島」，哪一個寫法對？",
        ["<a href=\"deer.html\"><img src=\"door.png\" alt=\"鹿島的門\"></a>","<img src=\"door.png\" href=\"deer.html\">","<img src=\"deer.html\">"],
        "把 <img> 整個包在 <a> 的開始標籤和結尾標籤中間，按圖就是按連結。",
        c=>c===1?fDemo("你選的 img 加 href","<img src=\"door.png\" href=\"deer.html\">","<div class=\"row\">"+fImg("door","鹿島的門")+"<div class=\"say bad\">按了沒反應：圖片標籤沒有 href 這個屬性</div></div>")
          :fDemo("你選的 img 指向網頁","<img src=\"deer.html\">","<div class=\"row err\">"+fImg("brokenImg","")+"<div><b>破圖</b><br><small>網頁不是圖片，而且這樣也按不走。</small></div></div>")),
      pickItem("il2","img-link","view","牆上只有 <img src=\"door.png\">，外面沒有包 <a>。按下去會怎樣？",
        ["只是一張圖，按了不會走","自動走到 door.png 那一頁","圖片消失"],
        "圖片自己不是連結，外面要包 <a href=\"…\"> 才按得走。",
        c=>c===1?fDemo("只有圖片","<img src=\"door.png\">","<div class=\"row\">"+fImg("door","門")+"<div class=\"say bad\">沒有換頁：這裡沒有任何連結</div></div>")
          :fDemo("圖片還在","<img src=\"door.png\">","<div class=\"row\">"+fImg("door","門")+"<div><b>圖照樣掛著</b><br><small>按圖片不會讓它不見。</small></div></div>")),
      pickItem("nt1","new-tab","view","<a href=\"deer.html\">鹿島</a> 沒有寫 target，按下去會怎樣？",
        ["原來這一頁直接換成鹿島","多開一個新分頁，原頁還在","什麼都不會發生"],
        "沒寫 target，就在原來的分頁換過去，原本的畫面會離開。",
        (c,it)=>c===1?fDemo("沒有 target 的連結","<a href=\"deer.html\">鹿島</a>","<p><a href=\"#deer\">鹿島</a> → 這一頁換成鹿島</p>"+guessNote(c,it)+"<p class=\"note\">要開新分頁得另外寫 target 屬性。</p>")
          :fDemo("連結照樣有作用","<a href=\"deer.html\">鹿島</a>","<p><a href=\"#deer\">鹿島</a> 按得下去</p>"+guessNote(c,it)+"<p class=\"note\">有 href 就會前往，只是在原分頁換過去。</p>")),
      pickItem("nt2","new-tab","bug","想要按了連結後，原來的頁面還留著、另外開一個新分頁。要加哪個屬性？",
        ["target=\"_blank\"","href=\"_blank\"","alt=\"_blank\""],
        "target=\"_blank\" 讓連結開在新分頁，原來那一頁還在。",
        c=>c===1?fDemo("你選的 href=\"_blank\"","<a href=\"_blank\">鹿島</a>","<p class=\"err\">原頁換成找 _blank 這個檔案（模擬 404）。href 是「要去哪」。</p>")
          :fDemo("你選的 alt=\"_blank\"","<a href=\"deer.html\" alt=\"_blank\">鹿島</a>","<p><a href=\"#deer\">鹿島</a> → 照樣在原分頁換過去。<br>alt 是圖片的替代文字，管不到開哪個分頁。</p>"))]};
  const RESULT={core:"<a> 的 href 寫去哪、中間放顯示字；<img> 無結尾標籤，alt 說明圖片（純裝飾寫 alt=\"\"）。",
    life:[{t:"點網頁上的連結",d:"href 決定去哪一頁，404 是伺服器說找不到（中文檔名合法）"},{t:"圖片載不出來",d:"alt 給看不見圖的人聽，破圖時也可能顯示"},{t:"按圖片就換頁",d:"<a href> 包住 <img>，圖就是連結"},{t:"看完還想回原頁",d:"連結加 target=\"_blank\"，會開新分頁"}],
    heading:"剛才學到的其實就是——超連結與替代文字",
    rows:[
      {kind:"self",icon:"self",title:"門楣與門牌＝<a href=\"…\">顯示字</a>",sub:"404 是伺服器找不到檔案",castle:"掛牌的拱門與缺角牌",life:"<a href=\"crow.html\">鴉島</a>；缺字 cro.html 會找不到",mem:"href 寫目標檔名，中間才是給人看的字。"},
      {kind:"far",icon:"far",title:"畫框與描述牌＝<img src=\"…\" alt=\"…\">",sub:"<img> 沒有結尾標籤",castle:"空畫框與守衛聽到的話",life:"alt 讓看不見圖的人聽得懂，純裝飾圖寫 alt=\"\"",mem:"src 指位置，alt 講內容。"}],
    html:`<p class="q-url-note">口訣：<b>href 寫去哪，alt 說圖是什麼，裝飾留 alt=""。</b></p>`};
  const TALK={exit:"回迴廊總圖",keeper:"畫廊看守人",statue:"缺角畫框",boss:"缺角畫框",
    ask:"缺了一角的我，只認得說得清楚的人。先答我！",rule:QUIZ.rule,
    pass:"說得清楚……那就看你打不打得過我！",roar:"畫框動起來了！",
    lost:"不敵缺角畫框…已通過的考驗會保留，這次牠的體力變弱了，再來一次！",help:"看守人會在途中拋進愛心幫你！",
    winTitle:"缺角畫框倒下了！",replayTitle:"再次擊敗缺角畫框！",hint:"想想剛才的門和畫：門看掛的牌，畫看那行小字說它做什麼。",retry:"再想一想",
    tipAsk:"走近缺角畫框，頭上出現符號就按上。",tipPass:"考驗已通過：走近畫框按上，直接開戰。",tipWon:"畫廊安靜了。",
    goalAsk:"目標：通過缺角畫框的考驗",goalFight:"目標：打倒缺角畫框",goalWon:"缺角畫框倒下了",goalBattle:"目標：打倒缺角畫框"};
  const NOTES=["href 寫目標檔名，中文檔名合法；404 是伺服器說找不到","<img> 無結尾標籤；純裝飾圖寫 alt=\"\"","<a> 包住 <img>，按圖就走","target=\"_blank\" 開新分頁，原頁還在"];
  function framesGuardData(){
    const d=guardData("pro-02",{platforms:PLATFORMS,exit:90,startX:190,candles:[1060,110],talk:TALK,quiz:[QUIZ],result:RESULT,scene:{center:null,plinth:null,bossFace:"assets/hd97/portrait/guard-frame-head.webp"},
      guard:{bg:"f-bg-gal-front",exit:["frames-8","to-guard"],after:["回迴廊看看","frames-8","to-guard"],notes:NOTES,doorName:"房"}});
    Object.assign(d,{id:ZID,name:"懸門畫廊",barTitle:"缺角畫框",cluePrefix:"懸門畫廊・"});
    d.boss=ch1GuardBoss("frame",{left:240,right:930}); /* 招式與圖見 quest-foes.js、foes.js */
    return d;
  }
  /* 序章守衛房的存檔與發獎綁著五間序章關（S.quest、S.study、ROOMS），這裡改記在本區存檔 */
  const FramesGuardRoom=typeof GuardRoom==="function"&&GuardRoom?class extends GuardRoom{
    constructor(scene){super(scene,framesGuardData(),"frames-9")}
    buildDecor(){super.buildDecor();dim(this.s,this.data.width)}
    get q(){const w=zoneWorld(ZID);w.puzzle||={};return w.puzzle["frames-guard"]||(w.puzzle["frames-guard"]={pass:false,lose:0})}
    get beaten(){return beaten()}
    fresh(p){return p.id==="statue"&&!beaten()}
    tip(){const t=this.data.talk;if(this.phase!=="explore")return;showTip($("tutorialMsg"),this.q.pass?t.tipPass:beaten()?t.tipWon:t.tipAsk,true)}
    goal(){const t=this.data.talk;if(this.phase==="explore")return this.q.pass?t.goalFight:beaten()?t.goalWon:t.goalAsk;return this.phase==="won"?t.goalWon:t.goalBattle}
    review(done){done()}
    judge(res,qdef){
      if(res.ok){
        if(this.pageCorrect)this.pageCorrect[this.page]=[];
        if(this.pageMissedGroups)this.pageMissedGroups[this.page]=[];
        if(this.page+1<questPages(this.data).length)this.q.answered=this.page+1;else this.q.pass=true;
        save(true);this.advancePage();return;
      }
      const hint=this.fails+1>=(qdef?.hintAt??2),t=this.data.talk;
      this.fails++;playCue("quiz-wrong");
      if(qdef?.keepCorrect){this.pageCorrect||=[];this.pageMissedGroups||=[];this.pageCorrect[this.page]=res.correctItems||[];this.pageMissedGroups[this.page]=res.wrongGroups||[]}
      QuestUi.card(res.title,`${res.body}${hint?`<p class="q-hint"><b>${htmlText(t.keeper)}</b>${htmlText(t.hint)}</p>`:""}`,
        [["再試一次",()=>this.ask()],["先回去看看",()=>{this.lookBoss(false);this.tip()}]]);
    }
    lost(quiet){
      const r=this.data;this.q.lose=Math.min(99,this.q.lose+1);save(true);this.phase="lost";this.unlock();this.perch();
      if(!quiet)QuestUi.card("倒下了…別灰心",`<p>${htmlText(r.talk.lost)}</p>${this.q.lose>=3?`<p class="q-hint">${htmlText(r.talk.help)}</p>`:""}`,this.lostChoices());
    }
    won(){
      if(this.phase==="won")return;
      const s=this.s,r=this.data,b=this.boss,lv0=heroLv(),first=!beaten();
      this.phase="won";s.levelQuiet=true;this.waves=[];this.act=null;this.fx.clear();this.shots.clear();this.top.clear();this.warn.setVisible(false);
      b.setData("dead",true);b.body.enable=false;b.clearTint();this.eye?.setVisible(false);
      const w=zoneWorld(ZID);if(first)w.solved.push(GUARD_WON);this.q.pass=false;this.q.lose=0;delete this.q.answered;
      const xp=HERO_LEVEL.guard+(first?HERO_LEVEL.room:0),list=["戰鬥經驗 +"+xp],up=gainHeroXp(xp);
      if(up)list.push("升到 Lv "+up);
      if(first){grantMoonShards(1,"懸門畫廊守衛",false);list.push("月光碎片 +1")}
      const reward=Chapter1.guardReward(ZID,first);list.push(...reward.list);
      S.jobPass=true;
      s.levelQuiet=false;save(true);refreshChar();updateSkillUI();
      s.cameras.main.setBounds(0,0,r.width,540);this.setPose(this.art?.hurt);
      s.bossFall(b,{keep:!!this.art?.down,floor:this.floorY,fig:this.art?FOE_ART[r.boss.pose]:null,h:r.boss.height,onBurst:()=>{QuestUi.bar(null);this.setPose(this.art?.down);if(reward.drop)s.spawnDrop(reward.drop,b.x,b.y)},
        lines:[first?r.talk.winTitle:"守衛退下了！",...(heroLv()>lv0?["升到 Lv "+heroLv()+"！"]:[])],
        done:()=>this.later(900,()=>{this.unlock();this.result(first,list)})});
    }
    result(first,list){
      const r=this.data;
      if(typeof StoryBeats!=="undefined"&&StoryBeats.guard("ch1-frames",first,r,()=>this.result(first,list)))return; /* v97 倒下的一句 */
      for(const n of NOTES){const t=r.cluePrefix+n;if(!S.clues.includes(t))S.clues.push(t)}
      save();renderClues();
      const done=[["回迴廊看看",()=>Zones.enter("frames-8","to-guard")],["回石骨岔路廳",()=>Zones.enter("ch1-fork","to-frames")]];
      const body=`<ul class="q-got">${[...list,...NOTES.map(n=>"線索　"+n)].map(t=>`<li>${htmlText(t)}</li>`).join("")}</ul>`;
      if(!first){QuestUi.card(r.talk.replayTitle,body,done,"is-result");return}
      QuestUi.card(r.talk.winTitle,body,[["繼續",()=>this.lesson(done)]],"is-result");
      QuestUi.lock=performance.now()+1200;
    }
  }:null;
  if(FramesGuardRoom)ZONES.rooms["frames-9"]={name:"守衛房",width:1170,arena:true,bg:"f-bg-gal-front",ledge:"brass",gaps:[],platforms:PLATFORMS,
    questData:framesGuardData,make:scene=>new FramesGuardRoom(scene),things:[{type:"door",id:"back",x:90}]};

  /* ================= 註冊 ================= */
  for(const [type,part] of [["fr-board",frBoard],["fr-dim",frDim],["fr-keeper",frKeeper],["fr-show",frShow],["fr-crack",frCrack],["fr-chip",frChip],["fr-guard-door",frGuardDoor]])Castle.registerPart(type,part);
  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  /* 盤面畫面（第一次用到才組裝：房間資料比這裡的共用小工具先登記）：zone-frames-board.js */
  function frBoard(...args){
    frBoard.made||=FramesBoard({ LAYOUT, readBoard, ZID, putRecord, writeBoard, V, nameplate, edge, dim }).frBoard;
    return frBoard.made(...args);
  }
  const grid=(x,y,w=1)=>({x,y,w,h:1});
  const X7=LAYOUT["7"].ox,X4=LAYOUT["4"].ox;
  const CELLS={
    "frames-1":["畫廊前廳",grid(3,8)],"frames-2":["掛門牌",grid(4,8)],"frames-3":["空畫框",grid(5,8)],"frames-4":["少一張牌",grid(6,8),{width:LAYOUT["4"].width}],
    "frames-5":["描述對不上",grid(7,8),{width:LAYOUT["5"].width}],"frames-6":["斷頭路",grid(8,8)],"frames-7":["畫中門",grid(7,7,2),{width:LAYOUT["7"].width}],
    "frames-8":["迴廊總圖",grid(5,7,2),{width:LAYOUT["8"].width}],"frames-9":["守衛房",grid(4,7),{kind:"guard",bossId:ZID}],
    "frames-10":["密室",grid(3,7),{kind:"secret",ability:"mist"}]
  };
  const names=Object.fromEntries(Object.entries(CELLS).map(([k,[n]])=>[k,n]));
  Castle.registerZone(ZID,{
    name:"懸門畫廊",prefix:"懸門畫廊",chapter:"ch1",stageId:ZID,gateKey:"懸門畫廊",legacyDefaultOpen:false,built:true,
    start:"frames-1",bgm:"gallery",textures:{...FRAMES_TEX,"z-bridge-chain":"assets/hd82/bridge-chain.webp","z-chest-shut":"assets/hd83/chest-shut.webp","z-chest-open":"assets/hd83/chest-open.webp"},
    chests:["frames-c1"],shorts:["trunk"],
    solved:["frames-2","frames-3","frames-4","frames-5",AMBUSH,"frames-7","frames-8",GUARD_WON,"trunk","frames-blank"],
    map:Object.fromEntries(Object.entries(CELLS).map(([k,[,g]])=>[k,[g.x,g.y]])),
    links:[["frames-1","frames-2"],["frames-2","frames-3"],["frames-3","frames-4"],["frames-4","frames-5"],["frames-5","frames-6"],["frames-6","frames-7"],["frames-7","frames-8"],["frames-8","frames-9"],["frames-1","frames-10"]],
    names,
    rooms:Object.fromEntries(Object.entries(CELLS).map(([k,[name,g,extra]])=>[k,{name,grid:g,bg:"f-bg-gal-front",ledge:"stone",bgm:"gallery",width:ZONES.rooms[k]?.width,...extra}])),
    openings:{
      "frames-1":[edge("to-fork","left","ch1-fork","to-frames"),edge("to-f2","right","frames-2","to-f1"),
        edge("to-f10","up","frames-10","to-f1",{pass:"flight",ability:"mist",x:930,w:95,y:260,land:[830,GROUND_Y],
          needMsg:"一道很細的霧道。變成霧才能飛進去。"})],
      "frames-2":[edge("to-f1","left","frames-1","to-f2"),edge("to-f3","right","frames-3","to-f2",{need:"frames-2"})],
      "frames-3":[edge("to-f2","left","frames-2","to-f3"),edge("to-f4","right","frames-4","to-f3",{need:"frames-3"})],
      "frames-4":[edge("to-f3","left","frames-3","to-f4"),edge("to-f5","right","frames-5","to-f4",{need:"frames-4",grate:true,needMsg:"出口鎖還沒打開，要找鑰匙。"})],
      "frames-5":[edge("to-f4","left","frames-4","to-f5"),edge("to-f6","right","frames-6","to-f5",{need:"frames-5"})],
      "frames-6":[edge("to-f5","left","frames-5","to-f6"),
        edge("to-f7","up","frames-7","to-f6",{pass:"hole",x:1000,w:150,land:[930,GROUND_Y],need:AMBUSH,needMsg:"怪物守著這裡，先把牠們打退。",needRoute:(w,room)=>Ch1Route.behind(room)?"":"frames-gap"})],
      "frames-7":[edge("to-f6","down","frames-6","to-f7",{pass:"hole",x:200,w:100,land:[310,GROUND_Y]}),
        edge("to-f8","right","frames-8","to-f7",{need:"frames-7",grate:true,needMsg:"出口鎖還沒打開，要找鑰匙。"})],
      "frames-8":[edge("to-f7","left","frames-7","to-f8"),
        edge("to-guard","up","frames-9","back",{kind:"door",x:LAYOUT["8"].ox+190,y:230})],
      "frames-9":[edge("back","down","frames-8","to-guard",{kind:"door"})],
      "frames-10":[edge("to-f1","down","frames-1","to-f10",{pass:"hole",x:200,w:100,land:[360,GROUND_Y]})]
    },
    extra:{
      optionalGate:true,
      enter(){
        const z=Castle.zone(ZID),w=zoneWorld(ZID),here=[Castle.world().room,w.here].find(k=>z.rooms[k]?.built);
        const key=here||z.start;Zones.enter(key,key==="frames-9"?"back":w.safe||"");
      }
    }
  });
})();
