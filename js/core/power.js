"use strict";
/* v97 省電（使用者 2027-01-01：「現在玩起來好像有點耗電」）。
   量過的原因：手機用 4 倍像素在畫；開選單、看地圖、回主選單時，背後的遊戲照樣每秒畫 60 次；
   高更新率螢幕會畫到 120 次。遊戲邏輯與物理本身花的時間很少，所以只管「畫多細、畫幾次」，手感不變。
   1. 遊戲停住（被選單、地圖、主選單蓋住）：不再重畫，只留每半秒一次保險（轉向、畫布被清掉時補畫）。
   2. 對話、守衛出題：人站著不動，只剩待機動作，改成每兩格畫一次。
   3. 螢幕更新率 105Hz 以上：隔格畫，維持每秒 60～80 格；90Hz 照原樣，硬切會忽快忽慢。
   4. 畫布細緻度的上限由 cap() 決定，sharp.js 會來問。 */
const POWER={store:"wangcheng-power",keep:500,phoneW:1000,modes:["auto","fine","save"],cap:{auto:{phone:1.5,wide:2},fine:{phone:2,wide:2},save:{phone:1.25,wide:1.5}}};
const Power={
  mode:"auto",resting:false,every:1,
  _acc:0,_n:0,_drawn:0,_size:"",_last:0,_gaps:[],
  load(){try{const m=localStorage.getItem(POWER.store);if(POWER.modes.includes(m))this.mode=m}catch(e){}},
  set(m){
    if(!POWER.modes.includes(m))return;
    this.mode=m;try{localStorage.setItem(POWER.store,m)}catch(e){}
    Sharp.cap=2; /* 之前因為跟不上降過級的，換設定時重新試 */
    Sharp.fit();this._drawn=0;this.render();
  },
  /* 畫布最多放大幾倍。手機螢幕小，1.5 倍（每吋約 300 點）跟 2 倍肉眼分不出來，像素少四成多 */
  cap(width){return POWER.cap[this.mode][width<POWER.phoneW?"phone":"wide"]},
  /* 所有場面都停著，而且沒有要換場 */
  still(game){
    const m=game.scene,list=m.scenes;
    return !!list.length&&!game.guardNext&&!m._queue.length&&!m._pending.length&&list.every(s=>s.sys.settings.status>=6);
  },
  /* 對話或出題中、人站定了（物理其實沒停，所以不能看 isPaused）。對戰、過場演出、還在掉落時照常畫 */
  talking(s){
    if(typeof QuestUi==="undefined"||!QuestUi.open||!s?.sys?.isActive())return false;
    const p=s.quest?.phase,b=s.hero?.body;
    return p!=="fight"&&p!=="scene"&&!!b&&b.blocked.down&&Math.abs(b.velocity.x)<1;
  },
  rate(time){
    const gap=time-this._last;this._last=time;
    if(gap>0&&gap<60){this._gaps.push(gap);if(this._gaps.length>24)this._gaps.shift()}
    if(this.mode==="fine"||this._gaps.length<24)return 1;
    const mid=[...this._gaps].sort((a,b)=>a-b)[12];
    return Math.max(1,Math.floor(17.4/mid));
  },
  /* 每一格開始前問一次：回傳這一格要走多少毫秒，0＝這一格不用做 */
  tick(game,time,delta){
    const n=this.rate(time),c=game.canvas,size=c.width+"x"+c.height;
    if(this.still(game)){
      this._acc=this._n=0;this.resting=true;
      if(size===this._size&&time-this._drawn<POWER.keep&&time>=this._drawn)return 0;
      this._drawn=time;this._size=size;return delta;
    }
    this._drawn=0;this._size=size;
    this.resting=this.mode!=="fine"&&this.talking(battleScene);
    this.every=this.resting?n*2:n;
    this._acc+=delta;
    if(++this._n<this.every)return 0;
    const sum=this._acc;this._acc=this._n=0;return sum;
  },
  render(){document.querySelectorAll('input[name="powerMode"]').forEach(r=>{r.checked=r.value===this.mode})}
};
Power.load();
document.getElementById("setPower")?.addEventListener("change",e=>{if(e.target.name==="powerMode")Power.set(e.target.value)});
Power.render();
