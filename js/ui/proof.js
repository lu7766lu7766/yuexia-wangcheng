"use strict";
/* v82 冒險證明：地圖頁打開，一眼看懂、可截圖。只讀 S.study 與點亮的房間；座號展示時自己填、只存在這台裝置。
   只供課堂觀察，不當成績。 */
const PROOF_SEAT="wangcheng-proof-seat";
function proofSeats(){try{const v=JSON.parse(localStorage.getItem(PROOF_SEAT)||"{}");return isRecord(v)?v:{}}catch(e){return {}}}
function saveProofSeat(input){
 input.value=input.value.replace(/\D/g,"").slice(0,3);
 try{localStorage.setItem(PROOF_SEAT,JSON.stringify({...proofSeats(),[S.cls]:input.value}))}catch(e){}
}
/* 分母＝實際作答過的頁數；review（複習題）另計，不混進來 */
function proofData(){
 const pages=ROOMS.flatMap(r=>S.study[r.id].first.map(ok=>({name:r.name,ok}))).filter(p=>p.ok!==null);
 return {total:pages.length,right:pages.filter(p=>p.ok).length,wrong:[...new Set(pages.filter(p=>!p.ok).map(p=>p.name))]};
}
let proofReturnFocus=null;
function openProof(){
 const p=$("proofPanel");if(!p.classList.contains("hidden"))return;
 const d=proofData();
 $("proofCls").textContent=S.cls+" 班";
 $("proofSeat").value=proofSeats()[S.cls]||"";
 /* 燈下面是作答紀錄：按了幾次確認、看了幾次提示；舊紀錄沒記就寫未知，沒作答過的不寫 */
 $("proofLamps").innerHTML=ROOMS.map(r=>{const lit=S.lit.includes(r.id),p=S.study[r.id],asked=lit||p.first.some(ok=>ok!==null);return `<li class="${lit?"is-lit":""}"><i aria-hidden="true"></i><b>${htmlText(r.name)}</b><small>${lit?"已點亮":"未點亮"}</small>${asked?`<em>${p.tries?"作答 "+p.tries+"・提示 "+p.hints:"次數未知"}</em>`:""}</li>`}).join("");
 $("proofRate").textContent=d.total?Math.round(d.right/d.total*100)+"%（"+d.total+" 頁裡一次答對 "+d.right+" 頁）":"無紀錄";
 $("proofWrong").textContent=!d.total?"無紀錄":d.wrong.length?d.wrong.join("、"):"沒有";
 $("proofTime").textContent=new Date().getFullYear()+"/"+slotTime(Date.now());
 proofReturnFocus=document.activeElement;p.classList.remove("hidden");$("proofClose").focus({preventScroll:true});
}
function closeProof(){
 const p=$("proofPanel");if(!p||p.classList.contains("hidden"))return;
 const back=proofReturnFocus;proofReturnFocus=null;
 p.classList.add("hidden");
 if(document.body.dataset.input==="keyboard"&&back&&back!==document.body&&back.isConnected&&back.getClientRects?.().length)back.focus({preventScroll:true});
 else{back?.blur?.();document.activeElement?.blur?.();}
}
