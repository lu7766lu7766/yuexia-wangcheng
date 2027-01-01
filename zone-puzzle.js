"use strict";
/* v85 解謎房共用底座：把「純邏輯模組」接進 ZoneRoom。邏輯只管盤面，畫面由各區的 view 畫，兩邊靠 action 名稱對上。
   邏輯模組要提供：start(id,flags)／actions(state)／apply(state,action)／run(state)／solved(state)／save(state)／load(id,record,flags)。
   約定：apply 不改舊 state；跑一趟（球、車）的動作會讓回傳的 state.lastRun 是新物件，run(state) 回傳 {durationMs,stop,...}。
   房間資料：things 第一個放 {type:"puzzle",id:"next",...}，其後每個機關放 {type:"ctl",id:action,x,base}。 */
/* 機關音效：名稱先留好，SFX_FILES 裡還沒有這個檔就安靜跳過 */
/* v94 解開謎題放短句；短句放不了（音樂關掉、還沒抓到）才放原本的音效，兩個不疊 */
function zoneSfx(name,rate){if(name==="puzzle-solved"&&typeof musicJingle==="function"&&musicJingle("solved"))return;if(SFX_FILES[name])playCue(name,rate)}
/* 循環類的聲音：東西停了就收掉（zoneSfxStop），聲音跟畫面同一刻停 */
function zoneSfxHold(name){if(SFX_FILES[name])playSfx(name,{hold:true})}
function zoneSfxStop(name){try{AudioSfx.stop(name)}catch(e){}}

const ZonePuzzle={
  /* 最短解（廣度搜尋）：提示要指哪一個、讀檔補盤面、測試照著走，都用這一份。回傳 action 陣列；已解開回傳 []，解不出回傳 null */
  solve(logic,id,from,flags,limit=30000){
    const start=from||logic.start(id,flags);if(!start)return null;
    if(logic.solved(start))return [];
    const key=state=>JSON.stringify(logic.save(state));
    const seen=new Set([key(start)]),queue=[[start,[]]];
    for(let i=0;i<queue.length&&seen.size<limit;i++){
      const [state,path]=queue[i];
      for(const a of logic.actions(state)){
        const next=logic.apply(state,a);
        if(logic.solved(next))return [...path,a];
        const k=key(next);if(!seen.has(k)){seen.add(k);queue.push([next,[...path,a]])}
      }
    }
    return null;
  },
  /* 讀回存過的盤面；旗標已經解開（密語、兩份進度合併）但盤面沒跟上時，照最短解補成解開的樣子 */
  restore(logic,id,record,solvedFlag,flags){
    let state=logic.load(id,record,flags);
    if(solvedFlag&&!logic.solved(state)){
      const path=this.solve(logic,id,null,flags);
      if(path)state=path.reduce((s,a)=>logic.apply(s,a),logic.start(id,flags));
    }
    return state;
  }
};

/* 盤面本體：保管狀態、存檔、播放、解開後寫旗標。data：
   logic()＝邏輯模組、board＝盤面代號、flag＝解開旗標、view(room,state,data)＝畫面、flags(room)＝start 要的旗標 */
function zonePuzzlePart(room,d){
  const s=room.s,logic=d.logic(),flags=d.flags?.(room)||{};
  let state=ZonePuzzle.restore(logic,d.board,zoneWorld(room.zoneId).puzzle?.[room.key],room.done(d.flag),flags);
  /* 上一趟剛好送到、還沒寫旗標就離開：進房時補寫 */
  let owed=logic.solved(state)&&!room.done(d.flag);
  const view=d.view(room,state,d);
  const keep=()=>{const w=zoneWorld(room.zoneId);w.puzzle={...w.puzzle,[room.key]:logic.save(state)};save()};
  let asked=null,answer=null;
  /* 盤面長相：拿掉「錯了幾次」這種不影響盤面的數字。提示計時再拿掉人在哪一層、哪一區 */
  const shape=(st,skip)=>{const o={...logic.save(st)};for(const k of skip)delete o[k];return JSON.stringify(o)};
  const sig=st=>shape(st,["ws","fh"]),look=st=>shape(st,["ws","fh","position","p","z"]);
  const futile=new Set(),effects=new WeakMap(); /* futile＝這個盤面試過、什麼都沒變的那一下 */
  /* 按下去會不會有新結果：盤面會變，或是有東西跑給你看（原地擋下不算） */
  const effect=a=>{
    let seen=effects.get(state);if(!seen)effects.set(state,seen={});
    if(a in seen)return seen[a];
    const next=logic.apply(state,a),run=next.lastRun&&next.lastRun!==state.lastRun?next.lastRun:null;
    return seen[a]=sig(next)!==sig(state)||!!run&&!view.stuck?.(run);
  };
  room.progress(look(state));
  const host={
    logic,running:false,
    get state(){return state},
    /* 只改「人在哪一區」（重進房時人已經回到地面，盤面跟著改） */
    place(position){state={...state,position};keep()},
    can:a=>logic.actions(state).includes(a),
    /* 金色驚嘆號、把手發光、靠近時的金圈都問這一個：現在按了有用嗎。
       缺東西、原地擋下、解開以後、同一個盤面試過沒改變的，一律不亮（還是按得到，會說原因） */
    useful:a=>host.can(a)&&!room.done(d.flag)&&!futile.has(sig(state)+"|"+a)&&!view.missing?.(a,state)&&effect(a),
    /* 最短解的下一步（提示用）；同一個盤面只算一次 */
    next(){if(asked!==state){asked=state;answer=ZonePuzzle.solve(logic,d.board,state,flags)?.[0]||null}return answer},
    act(a){
      if(host.running||!host.can(a))return false;
      const before=state,key=sig(state)+"|"+a;state=logic.apply(state,a);keep();
      if(sig(state)===sig(before))futile.add(key);
      room.progress(look(state));
      if(state.lastRun&&state.lastRun!==before.lastRun){
        const run=logic.run(state);host.running=true;room.tried(d.flag);
        /* 球跑完才開門、解鎖；這段時間站定看它走 */
        room.cutscene(view.play(run,state,a)+(d.settle??350),()=>{host.running=false;view.done(run,state);if(logic.solved(state))room.solve(d.flag)});
      }else view.change(a,before,state);
      return true;
    }
  };
  view.bind?.(host);
  return room.puzzle={ /* 零件還在一個個蓋，room.things 要蓋完才有：控制元件從這裡找盤面 */
    r:0,host,view,
    /* 提示要指的位置：下一步的機關；一個 action 有好幾個機關（兩座鈴）或是走路，view.thingFor／view.point 來指 */
    get glowAt(){const a=host.next();if(!a)return [-999,-999];const t=room.thing(view.thingFor?.(a,state)??a);return t?t.glowAt:view.point?.(a,state)??[-999,-999]},
    demo:()=>{const a=host.next();if(a&&!host.running)view.demo(a,state)},
    dirty:()=>look(state)!==look(logic.start(d.board,flags)),
    clear:()=>{state=logic.start(d.board,flags);keep()},
    chasing:()=>view.chasing?.(),
    tangled:()=>host.next()==="reset", /* 最快的下一步是從頭來 */
    sync:()=>{if(owed){owed=false;room.solve(d.flag)}},
    solved:(flag,now)=>{if(flag!==d.flag)return;view.solved();if(!now)zoneSfx("puzzle-solved")},
    dispose:()=>view.dispose?.(),
    update:(time,dt)=>view.update(time,dt,host)
  };
}

/* 一個可操作的機關：id 預設就是邏輯模組的 action；同一個 action 有兩個機關時（例如兩座櫃台鈴）
   用 act 指定 action、at 指定「人在哪個區（邏輯的 position）才算數」。外觀由 view.control(id,資料) 畫。
   act 也可以是函式：同一支桿子看盤面決定現在做哪一件（地圖室的發車／叫車回來）。block(act)：現在不能動的原因 */
function zoneControlPart(room,d){
  const board=room.puzzle,host=board.host,art=board.view.control(d.id,d);
  const actNow=()=>typeof d.act==="function"?d.act(host.state):d.act||d.id;
  const here=()=>!d.at||host.state.position===d.at;
  return {r:d.r??56,glowAt:art.glowAt,...(art.bell&&{upOnly:true}),
    mark:()=>{const act=actNow();return here()&&d.block?.(act)?"shut":here()&&host.useful(act)?"new":"seen"},
    use:()=>{
      if(host.running)return;
      const act=actNow(),block=here()&&d.block?.(act);
      if(block){room.say0(block);return}
      if(here()&&host.can(act)&&board.view.defer?.(act,host.state))return; /* 上一個動作還在演：記下來，演完接著做 */
      const lack=here()&&host.can(act)?board.view.missing?.(act,host.state):null; /* 缺東西：講缺什麼 */
      if(typeof lack==="string")room.say0(lack);
      else if(!(here()&&host.act(act)))room.say0(art.why(host.state));
    },
    update:()=>art.update?.(host.state)};
}

if(typeof Castle!=="undefined"){
  Castle.registerPart("puzzle",zonePuzzlePart);
  Castle.registerPart("ctl",zoneControlPart);
}
