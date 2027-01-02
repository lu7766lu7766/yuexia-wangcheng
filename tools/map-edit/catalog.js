/* 管物件選單的分類、圖像與圖鑑資料，不管拖曳或存檔。 */
"use strict";
window.MapCatalog=(()=>{
  const propsDir="assets/hd94/props/";
  const categories=["地形","牆","怪","陷阱","機關","寶箱","道具","裝飾"];
  const trap=(type,name,art,props)=>({type:"thing",category:"陷阱",id:type,name,image:propsDir+art+".webp",props:{type,...props}});
  /* 只有這三種道具：能力、獸印、鑰匙和主線道具有固定的取得順序，不放進選單 */
  const item=(kind,name,extra,n=1)=>({type:"thing",category:"道具",id:"item-"+kind,name,...extra,props:{type:"edit-item",item:kind,n}});
  const decor=(id,name)=>({type:"thing",category:"裝飾",id,name,image:propsDir+id+".webp",props:{type:"run-decor",name:id}});
  const entries=[
    {type:"step",category:"地形",id:"step",name:"石台",image:propsDir+"ledge.webp"},
    {type:"gap",category:"地形",id:"gap",name:"缺口",image:propsDir+"pit-dusk.webp"},
    {type:"wall",category:"牆",id:"wall",name:"石牆",image:"assets/hd95/edge-wall.webp"},
    {type:"wave",category:"怪",id:"wave",name:"出現區",icon:"▧"},
    trap("run-spikes","地刺","spikes",{w:80}),
    trap("run-crumble","崩落石台","ledge-broken",{w:120}),
    trap("run-mover","移動台","lift",{w:110,dx:120,dy:0}),
    trap("run-blade","擺錘刀","pendulum",{arc:20}),
    trap("run-lamp","落下吊燈","chandelier",{}),
    /* 自成一套：先立鐵柵，再放拉桿或壓板指定開哪一扇 */
    {type:"thing",category:"機關",id:"edit-gate",name:"鐵柵",image:"assets/hd84/shutter.webp",props:{type:"edit-gate"}},
    {type:"thing",category:"機關",id:"edit-lever",name:"拉桿",image:"assets/hd82/lever-off.webp",props:{type:"edit-lever",gate:""}},
    {type:"thing",category:"機關",id:"edit-plate",name:"壓板",image:"assets/hd82/plate-off.webp",props:{type:"edit-plate",gate:""}},
    {type:"thing",category:"寶箱",id:"edit-chest",name:"寶箱",image:"assets/hd83/chest-shut.webp",props:{type:"edit-chest",scraps:5,moon:0,gear:"any:1",heal:true}},
    item("heal","補血道具",{icon:"♥",color:"#ff6a72"}),
    item("moon","月光碎片",{icon:"☾",color:"#f3d27a"}),
    item("scraps","鍛造碎片",{image:"assets/hd59/fx-shard.webp"},3),
    {type:"thing",category:"裝飾",id:"candle",name:"蠟燭",image:propsDir+"candle-strip.webp",props:{type:"candle"}},
    decor("brazier","火盆"),decor("candelabra","燭台"),decor("banner","旗幟"),
    decor("books","書堆"),decor("big-gear","大齒輪"),decor("sarcophagus","石棺")
  ];
  function art(kind){
    const motion=FOE_MOBS[mobDefinition(kind)?.pre],sheet=FOE_ART[motion?.art];
    if(!sheet?.s)return null;
    const steps=[...motion.walk[0],...["wind","go","rest"].flatMap(act=>motion[act]?.[0]||[])];
    return {url:foeFile(motion.art,true),sheet,frames:steps.map(p=>sheet.names.indexOf(p)).filter(i=>i>=0)};
  }
  /* 遊戲裡站著有多高（跟 game-scene-spawn.js 的 mh 同一組數字） */
  const tall=(kind,elite)=>(MORE_FOES[kind]?.height??STONE_FOES[kind]?.height??{skeleton:128,grimoire:112,gargoyle:124,imp:96}[kind]??110)*(elite?ELITE_RULE.size:1);
  const name=kind=>MORE_FOES[kind]?.name||MapCheck.MOB_NAME[kind]||kind;
  const baseAbout={
    skeleton:"提刀靠近後揮砍。放在有空間交手的平地。",
    grimoire:"保持距離射咒彈，靠近時會合書咬人。適合放在空曠處。",
    gargoyle:"低飛貼近時揮爪。放在開闊處，留出跳起還擊的空間。",
    imp:"飛近後撲向玩家。適合放在可以跳起來交手的地方。"
  };
  const placement={
    archer:"適合放在長石台或直線通道。",merman:"可放在坑中或水道邊。",
    spider:"適合倒掛在有地面可降落的地方。",portrait:"放在畫廊的牆面前。",
    quill:"放在有空間閃過突刺的平地。",rubble:"放在可跳過衝擊波的寬地。"
  };
  /* 這一區原本就有的怪排前面，其他區的排後面並分開標示 */
  function homes(key){
    const zone=Castle.zone(Castle.zoneOf(key));
    return new Set(Object.keys(zone?.rooms||{}).flatMap(k=>ZONES.rooms[k]?MapEdits.original(ZONES.rooms[k]).foes:[]));
  }
  function kinds(key){
    const home=homes(key);
    return [...MapEdits.MOBS].sort((a,b)=>home.has(b)-home.has(a))
      .map(kind=>({type:"mob",category:"怪",id:kind,name:name(kind),art:art(kind),group:home.has(kind)?"這一區本來就有的":"別區的怪"}));
  }
  function stats(kind,key,elite){
    const def=mobDefinition(kind),lv=Math.max(ELITE_FROM,heroLv()),strong=eliteStats(lv),level=battleScene.diffRoom();
    const base=mobBaseHp(def,key),hp=elite?eliteHp(base,strong):base;
    const dmg=def.special?.dmg??MOB_TUNE.dmg;
    const main=elite?(def.more?Math.max(strong.dmg,Math.round(dmg*1.2)):strong.dmg+(ELITES[kind]?.extra||0)):dmg;
    const damage=[main,...(kind==="grimoire"&&!elite?[CASTER.dmg]:[])].sort((a,b)=>a-b);
    const weak=WEAK_TYPES[weakCategory(kind)],flies=EntryCalm.flies(kind);
    const moves={slash:"菁英會蓄力重砍。",dash:"菁英會向前疾衝。",dive:"菁英會高飛後俯衝。",bolt:"菁英會射出可以打碎的咒彈。"};
    return {
      hp:Math.max(1,Math.round(hp*level.hp)),damage:[...new Set(damage.map(n=>Math.max(1,Math.round(n*level.dmg))))].join("～"),
      lv:elite?lv:null, move:flies?"飛行":kind==="portrait"?"伏在牆上":kind==="spider"?"倒掛後落地":"地面",
      weak:weak?weak.tip:"沒有特殊弱點。",
      about:[baseAbout[kind]||def.special?.hint,elite?moves[ELITES[kind]?.move]:null,
        !baseAbout[kind]?(placement[kind]||(flies?"放在能跳起來交手的空曠處。":"放在有空間交手的平地或寬石台。")):null].filter(Boolean).join("")
    };
  }
  return {categories,entries,kinds,name,stats,art,tall};
})();
