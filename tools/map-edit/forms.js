/* 物件選單的設定表單：寶箱裡放什麼、道具幾個、機關的寬度與節奏。
   只把值畫成表單、再把表單讀回值；放到地圖上、記進修改檔由 workspace.js 和 objects.js 管。 */
"use strict";
window.MapForms=(()=>{
  const esc=v=>String(v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const rareName=r=>GEAR_RARE[r].name;
  /* 欄位：[名字, 最小, 最大, 一次幾] */
  const NUMBERS={
    w:["寬度",40,400,10],off:["縮回去幾秒",.8,4,.1],on:["伸出來幾秒",.4,2.5,.1],
    dx:["終點往右（負＝往左）",-400,400,10],dy:["終點往下（負＝往上）",-400,400,10],period:["走一趟幾秒",1,8,.1],
    arc:["擺幅（度）",8,35,1],height:["燈離地多高",130,400,10]
  };
  const PERIOD={"run-blade":["盪一個來回幾秒",1.6,5,.1]};
  const number=(key,value,type)=>{
    const [label,min,max,step]=key==="period"&&PERIOD[type]||NUMBERS[key];
    return '<label>'+label+' <input type="number" data-field="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>';
  };
  const option=(value,label,now)=>'<option value="'+esc(value)+'"'+(value===now?" selected":"")+'>'+esc(label)+'</option>';
  const jobName=g=>g.job?JOBS[g.job].name:"";
  function gearOptions(now){
    const pool=EditLoot.pool(GEAR);
    return option("","不放裝備",now)
      +'<optgroup label="隨機一件">'+EditLoot.rares(GEAR).map(r=>option("any:"+r,"隨機一件・"+rareName(r),now)).join("")+'</optgroup>'
      +GEAR_SLOTS.map(([slot,title])=>{
        const list=pool.filter(g=>g.slot===slot).sort((a,b)=>a.rare-b.rare);
        return list.length?'<optgroup label="'+esc(title)+'">'+list.map(g=>option(g.id,rareName(g.rare)+"・"+g.name+(g.job?"（"+jobName(g)+"）":""),now)).join("")+'</optgroup>':"";
      }).join("");
  }
  /* 選了什麼裝備，下面就看得到圖示、名稱、能力 */
  function gearCard(value){
    if(!value)return "";
    const rare=EditLoot.randomRare(value);
    if(rare!==null){
      const names=EditLoot.pool(GEAR,rare).map(g=>g.name);
      return '<p class="me-gear-note">打開的人拿到一件自己能用、還沒有的'+rareName(rare)+'裝備。會從這 '+names.length+' 件裡挑：'+esc(names.slice(0,5).join("、"))+(names.length>5?" 等":"")+'。</p>';
    }
    const g=gearById(value);
    if(!g)return "";
    return '<div class="me-gear" style="border-color:'+GEAR_RARE[g.rare].color+'"><img src="'+gearIcon(g)+'" alt=""><div>'
      +'<strong style="color:'+GEAR_RARE[g.rare].color+'">'+esc(g.name)+'</strong><br>'+rareName(g.rare)+"・"+esc(Object.fromEntries(GEAR_SLOTS)[g.slot])+(g.job?"・"+jobName(g)+"用":"・三種職業都能用")
      +'<br>'+esc(g.good)+(g.bad?"；"+esc(g.bad):"")+'</div></div>'
      +(g.job?'<p class="me-gear-note">別的職業打開，會換成同一階、自己能用的武器。</p>':"");
  }
  const chest=v=>'<label>裝備 <select data-field="gear">'+gearOptions(v.gear)+'</select></label>'+gearCard(v.gear)
    +'<label>鍛造碎片 <input type="number" data-field="scraps" min="0" max="'+EditLoot.SCRAPS+'" step="1" value="'+v.scraps+'"> 片</label>'
    +'<label>月光碎片 <select data-field="moon">'+[0,1,2,3].map(n=>option(String(n),n?n+" 枚":"不放",String(v.moon))).join("")+'</select></label>'
    +'<label><input type="checkbox" data-field="heal"'+(v.heal?" checked":"")+'> 打開時補血</label>';
  function item(v){
    const note={heal:"每次走進這間都在，碰到就回血。",moon:"一個人只撿得到一次。",scraps:"一個人只撿得到一次。"}[v.item];
    return (v.item==="scraps"?'<label>鍛造碎片 <input type="number" data-field="n" min="1" max="'+EditLoot.ITEMS.scraps.max+'" step="1" value="'+v.n+'"> 片</label>':"")+'<p>'+note+'</p>';
  }
  /* 拉桿、壓板：開哪一扇。還沒放下去的可以交給編輯器挑最近的 */
  function link(values,{gates,picked}){
    if(!gates.length)return '<p class="me-gear-note">這間還沒有鐵柵。先放一扇鐵柵，再放這個。</p>';
    const list=gates.map(g=>option(g.id,MapObjects.gateName(g.id)+"（x="+g.x+"）",values.gate)).join("");
    return '<label>開哪一扇 <select data-field="gate">'+(picked?"":option("","最近的那一扇",values.gate||""))+list+'</select></label>';
  }
  /* 鐵柵：目前誰接著它 */
  function linked({gates,things,picked}){
    if(!picked)return gates.length?'<p class="me-gear-note">這間已經有 '+gates.length+' 扇鐵柵。</p>':"";
    const n=type=>things.filter(t=>t.type===type&&t.gate===picked.id).length,lever=n("edit-lever"),plate=n("edit-plate");
    return '<p class="me-gear-note">'+(lever||plate?"接著它的："+[lever&&"拉桿 "+lever+" 支",plate&&"壓板 "+plate+" 塊"].filter(Boolean).join("、"):"還沒有拉桿或壓板接著它。")+'</p>';
  }
  /* type＝物件種類，values＝現在的值（燈的高度叫 height）；more＝{gates 這間的鐵柵, things 這間的東西, picked 選到的那一個} */
  function html(type,values,more={gates:[]}){
    if(type==="edit-lever"||type==="edit-plate")return link(values,more);
    if(type==="edit-gate")return linked(more);
    if(type==="edit-chest"||type==="run-cache")return chest(values);
    if(type==="edit-item")return item(values);
    return Object.entries(values).filter(([key])=>NUMBERS[key]).map(([key,value])=>number(key,value,type)).join("");
  }
  /* 表單上現在填的值（超出範圍的數字拉回範圍裡） */
  function read(root){
    const out={};
    for(const el of root.querySelectorAll("[data-field]")){
      const key=el.dataset.field;
      if(el.type==="checkbox")out[key]=el.checked;
      else if(key==="gear"||key==="gate")out[key]=el.value;
      else if(key==="moon")out[key]=Number(el.value);
      else{
        const lo=Number(el.min),hi=Number(el.max),n=Number(el.value);
        out[key]=el.value===""||!Number.isFinite(n)?Number(el.defaultValue):Math.round(Math.max(lo,Math.min(hi,n))*10)/10;
        if(key!=="off"&&key!=="on"&&key!=="period")out[key]=Math.round(out[key]);
      }
    }
    return out;
  }
  return {html,read};
})();
