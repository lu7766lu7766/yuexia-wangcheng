/* 地圖編輯器新增的寶箱和道具：裡面可以放什麼、指定的裝備換了職業要給哪一件。
   只管規則（不碰畫面、不寫存檔），編輯器、格式檢查、遊戲零件和測試共用。畫面在 edit-loot.js。 */
"use strict";
const EditLoot={
  SCRAPS:40,  /* 一個寶箱最多幾片鍛造碎片 */
  MOON:3,     /* 一個寶箱最多幾枚月光碎片 */
  ITEMS:{heal:{name:"補血道具",max:1},moon:{name:"月光碎片",max:1},scraps:{name:"鍛造碎片",max:10}},
  CACHE:{scraps:4,moon:0,gear:"",heal:true}, /* 原本跑圖房寶箱給的（zone-city-run.js 的 CITY_CACHE_SCRAPS） */
  /* 怪身上本來就會掉的才能放：章節限定（ch）、一開始就有的（base）、首通房間（room）、里程碑（how）、
     只有守衛和魔王身上才有的，都不行。傳說武器一般怪也會掉，可以放。 */
  eligible(g){
    return !!g&&!g.ch&&!g.base&&!g.room&&!g.how&&!!g.drop&&["skeleton","grimoire","gargoyle","imp"].some(k=>g.drop[k]>0);
  },
  pool(list,rare){return list.filter(g=>this.eligible(g)&&(rare===undefined||g.rare===rare))},
  rares(list){return [...new Set(this.pool(list).map(g=>g.rare))].sort((a,b)=>a-b)},
  randomRare(value){const m=/^any:([0-3])$/.exec(value||"");return m?+m[1]:null},
  /* gear 欄位合不合格：空字、隨機某一階（那一階真的有東西）、或可以放的某一件 */
  gearOk(value,list){
    if(value==="")return true;
    if(typeof value!=="string"||!list)return false;
    const rare=this.randomRare(value);
    return rare===null?list.some(g=>g.id===value&&this.eligible(g)):this.pool(list,rare).length>0;
  },
  /* 內容的格式：四個欄位都要有，而且至少放一樣 */
  lootOk(loot,list){
    const int=(v,hi)=>Number.isInteger(v)&&v>=0&&v<=hi;
    return !!loot&&int(loot.scraps,this.SCRAPS)&&int(loot.moon,this.MOON)&&typeof loot.heal==="boolean"&&this.gearOk(loot.gear,list)
      &&!!(loot.scraps||loot.moon||loot.heal||loot.gear);
  },
  itemOk(item,n){return Object.hasOwn(this.ITEMS,item)&&Number.isInteger(n)&&n>=1&&n<=this.ITEMS[item].max},
  /* 打開的人實際拿到哪一件。指定的別職業武器換成同一階、自己能用的（同款編號優先，先挑還沒有的）；
     隨機的從自己能用、還沒有的裡挑，都有了才重複（重複的會折成碎片，不會是空的）。 */
  pickGear(value,list,job,own=[],random=Math.random){
    if(!value)return null;
    const usable=g=>!g.job||g.job===job,fresh=a=>{const b=a.filter(g=>!own.includes(g.id));return b.length?b:a};
    const take=a=>a.length?a[Math.min(a.length-1,Math.floor(random()*a.length))]:null;
    let rare=this.randomRare(value);
    if(rare===null){
      const g=list.find(g=>g.id===value);
      if(g&&this.eligible(g)){
        if(usable(g))return g;
        const mine=this.pool(list,g.rare).filter(x=>x.slot===g.slot&&x.job===job),tail=g.id.split("-").pop();
        return mine.find(x=>x.id.split("-").pop()===tail&&!own.includes(x.id))||fresh(mine)[0]||take(fresh(this.pool(list,g.rare).filter(usable)));
      }
      rare=g?g.rare:1; /* 後來改成不能掉的那一件：換同一階的隨機一件 */
    }
    for(const r of [rare,2,1]){const got=take(fresh(this.pool(list,r).filter(usable)));if(got)return got}
    return null;
  },
  /* 編輯器與提示用的白話清單 */
  words(loot,list,rareName){
    const out=[];
    if(loot.gear){
      const rare=this.randomRare(loot.gear),g=rare===null&&list.find(g=>g.id===loot.gear);
      out.push(rare!==null?"隨機一件"+rareName(rare)+"裝備":g?rareName(g.rare)+"裝備「"+g.name+"」":"一件裝備");
    }
    if(loot.scraps)out.push("鍛造碎片 "+loot.scraps+" 片");
    if(loot.moon)out.push("月光碎片 "+loot.moon+" 枚");
    if(loot.heal)out.push("補血");
    return out.join("、")||"空的";
  }
};
if(typeof module!=="undefined"&&module.exports)module.exports={EditLoot};
