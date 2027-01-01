"use strict";
/* v95 選單像遊戲、不像網頁：方向鍵在選單裡移動遊標（往畫面上那個方向最近的一項走，到底會繞回來），
   所有按鈕按下都有聲音。只在面板、主選單、選角、地圖與裝備頁作用；戰鬥、守衛答題、改按鍵時完全不插手。 */
const MenuNav=(()=>{
 const DIRS={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
 const ITEM='button:not(:disabled),a[href],input:not([type=hidden]):not(:disabled),select:not(:disabled),summary,[tabindex="0"]';
 const seen=e=>{const r=e.getBoundingClientRect();return r.width>1&&r.height>1&&getComputedStyle(e).visibility!=="hidden"};
 /* 目前最上面的那一層 */
 function scope(){
  const panels=[...document.querySelectorAll(".help-panel:not(.hidden),.story-layer:not(.hidden)")].filter(seen);
  if(panels.length)return panels.sort((a,b)=>(+getComputedStyle(a).zIndex||0)-(+getComputedStyle(b).zIndex||0)).at(-1);
  for(const id of ["scr-title","scr-select","scr-main"]){const e=document.getElementById(id);if(e&&!e.classList.contains("hidden")&&seen(e))return e}
  return null;
 }
 const busy=t=>t?.matches?.('input:not([type=range]):not([type=radio]):not([type=checkbox]),select,textarea,[contenteditable]')||document.querySelector(".key-slot.capturing");
 function pick(root,from,[dx,dy]){
  /* 教師入口要隱蔽：方向鍵不會走到，用點的或 Tab */
  const items=[...root.querySelectorAll(ITEM)].filter(e=>e!==from&&e.id!=="btnTeacher"&&e.tabIndex>=0&&seen(e)),a=from.getBoundingClientRect();
  const ax=a.left+a.width/2,ay=a.top+a.height/2;let best=null,score=1e9,back=null,far=1e9;
  for(const e of items){
   const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   if(dx&&Math.max(r.top-a.bottom,a.top-r.bottom)>24)continue; /* 左右只在同一排找，不會跳到上面或下面去 */
   const ahead=dx?dx*(dx>0?r.left-a.right:r.right-a.left):dy*(dy>0?r.top-a.bottom:r.bottom-a.top);
   const row=dy&&from.closest(".title-main,.ui-char-nav"),slant=row&&row.contains(e); /* 主選單、暫停選單是斜排的一列：上下只看先後，不看左右差多少 */
   const side=slant?0:dx?Math.max(0,r.top-a.bottom,a.top-r.bottom)*3+Math.abs(y-ay)*.6:Math.max(0,r.left-a.right,a.left-r.right)*2+Math.abs(x-ax)*.3;
   if(ahead>=-6){const s=Math.max(0,ahead)+side;if(s<score){score=s;best=e}}
   else if(dy){const s=dy*y+side*4;if(s<far){far=s;back=e}} /* 上下到底：繞回同一欄的另一頭 */
  }
  return best||back;
 }
 addEventListener("keydown",e=>{
  const dir=DIRS[e.code];if(!dir||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||busy(e.target))return;
  const root=scope();if(!root)return;
  const at=document.activeElement,inside=root.contains(at)&&at!==root&&at.matches(ITEM);
  if(at?.type==="range"&&dir[0])return; /* 滑桿：左右調大小，上下換一項 */
  if(at?.closest?.("#cmView"))return; /* 地圖自己用方向鍵移動畫面 */
  const next=inside?pick(root,at,dir):[...root.querySelectorAll("button.primary:not(:disabled)"),...root.querySelectorAll(ITEM)].find(x=>x.tabIndex>=0&&seen(x));
  if(!next)return;
  e.preventDefault();next.focus({preventScroll:true});next.scrollIntoView({block:"nearest",inline:"nearest"});
  playSfx("ui-click",{rate:1.6,light:true});
 });
 /* 按下的聲音：同一下若按鈕自己已經放過，冷卻會擋掉重複的 */
 addEventListener("click",e=>{const b=e.target.closest?.("button");if(b&&!b.disabled&&!b.matches(".skill"))playCue("ui-click")},true);
 return {scope,pick};
})();

/* v97 暫停選單一排只放一個，放不下的收到第二層：main 第一層、sys 系統、class 課堂工具（老師）。
   樣式在 css/menu-v97.css；這裡只換頁、數出目前看得見幾項，讓斜排的間距跟著項數走。 */
function menuPage(page,focus=true){
 const nav=$("menuNav");if(!nav)return;
 const from=nav.dataset.page;nav.dataset.page=page;menuPage.lay();
 if(!focus)return;
 const entry=page==="main"?$(from==="class"?"menuTeach":"menuSystem"):nav.querySelector(page==="sys"?".menu-sys":".menu-class");
 (page==="main"?entry:[...entry.querySelectorAll("button")].find(b=>b.getClientRects().length))?.focus({preventScroll:true});
}
menuPage.lay=()=>{
 const nav=$("menuNav"),items=[...nav.querySelectorAll("button")].filter(b=>b.getClientRects().length);
 nav.style.setProperty("--n",items.length);items.forEach((b,i)=>b.style.setProperty("--i",i));
};
/* 開著而且在第二層：Esc 先回第一層 */
menuPage.sub=()=>!$("pausePanel").classList.contains("hidden")&&$("menuNav").dataset.page!=="main";
