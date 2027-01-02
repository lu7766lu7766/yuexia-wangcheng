/* 管拖放選單、物件設定及畫布上的標記，不修改地圖資料。 */
"use strict";
window.MapWorkspaceView=(()=>{
  const esc=v=>String(v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const put=(el,html)=>{if(el._html!==html){el._html=html;el.innerHTML=html}};
  const rect=(cls,b)=>'<rect class="'+cls+'" x="'+b.x1+'" y="'+b.y1+'" width="'+Math.max(0,b.x2-b.x1)+'" height="'+Math.max(0,b.y2-b.y1)+'" rx="3"/>';
  const words=(cls,x,y,label)=>'<text class="'+cls+'" x="'+x+'" y="'+y+'">'+esc(label)+'</text>';
  const CSS=`
#me-workspace{flex-shrink:0;padding:7px 8px!important;background:#090e20!important} /* 不讓面板把它壓扁：放不下就整個面板捲 */
#me-workspace h3{margin-bottom:6px}
#me-tabs,#me-controls{display:flex;gap:4px;flex-wrap:wrap}
#mapedit #me-workspace button{min-height:26px!important;margin:0!important;font-size:13px!important}
#me-tabs button{flex:1 1 auto}
#me-workspace button[aria-pressed=true]{outline:1px solid #f3cd79;outline-offset:-2px}
#me-object-search{margin:6px 0 4px!important}
#me-catalog{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;max-height:clamp(150px,27dvh,290px);overflow:auto;scrollbar-width:thin;padding:1px}
#mapedit #me-catalog button{display:flex;flex-direction:column;gap:2px;align-items:center;justify-content:flex-end;min-height:68px!important;padding:4px 2px 3px!important;cursor:grab;text-align:center}
#me-catalog img,#me-catalog canvas{width:100%;height:42px;border:0;background:radial-gradient(#3a4a78,#1a2340 75%);border-radius:4px;object-fit:contain;pointer-events:none}
#me-catalog span{pointer-events:none;line-height:1.2}
#mapedit #me-catalog button>span:last-child{font-size:12px;letter-spacing:0;white-space:nowrap}
#me-catalog .me-icon{color:#a7d9ff;font-size:30px}
#me-guide,#me-selection{margin-top:6px;color:#eae2cc;background:#151c32;border:1px solid #3c4867;padding:5px 7px;border-radius:4px}
#me-guide-body{display:flex;gap:8px;align-items:center}
#me-guide-body>canvas{width:66px;height:55px;flex:none;background:#0a1022;border-radius:3px}
#me-guide p,#me-selection p{margin:3px 0;font-size:12px}
#me-guide strong,#me-selection strong{color:#f3cd79}
#me-guide label{font-size:12px;display:inline-flex;gap:4px;align-items:center;margin:3px 6px 2px 0}
#mapedit #me-guide input[type=checkbox]{width:auto;min-height:0}
#mapedit #me-guide input[type=number]{width:36px;min-height:24px;padding:0 2px;font-size:12px}
#me-guide select{max-width:133px;background:#10182c;color:#efe6cc}
#me-controls{align-items:center;margin-top:4px}
.me-form{display:flex;flex-direction:column;gap:3px;margin:3px 0;font-size:12px}
.me-form[hidden]{display:none}
#me-guide .me-form label,#me-selection .me-form label{display:flex;gap:6px;align-items:center;justify-content:space-between;margin:0}
#mapedit .me-form input[type=number]{width:64px;min-height:24px;padding:0 4px;font-size:12px}
#mapedit .me-form input[type=checkbox]{width:auto;min-height:0}
#mapedit .me-form label:has(input[type=checkbox]){justify-content:flex-start}
/* 遊戲的表單材質（石紋、48px 高）在窄面板上字會看不清：下拉框改素底 */
#mapedit .me-form select{max-width:190px;min-width:0;min-height:28px;padding:0 4px;color:#efe6cc;font-size:12px;background:#10182c!important;border:1px solid #6a5a36}
.me-gear{display:flex;gap:8px;align-items:center;padding:4px 6px;border:1px solid;border-radius:4px;background:#0a1022;flex:none}
.me-gear img{width:40px;height:40px;object-fit:contain;flex:none}
#me-guide .me-gear-note,#me-selection .me-gear-note{margin:0;color:#b8c3dc}
.me-group{grid-column:1/-1;color:#98a4c2;font-size:11px;margin-top:2px}
#me-edit-alert{min-height:17px;margin-top:3px;color:#ffdc91;font-size:12px}
#me-edit-alert.bad{color:#ff9e97}
#me-direct-layer{position:fixed;z-index:54;touch-action:none;overflow:hidden;user-select:none}
#me-direct-layer>svg{display:block;width:100%;height:100%;pointer-events:none}
#me-direct-layer rect,#me-direct-layer line{vector-effect:non-scaling-stroke}
#me-direct-layer .outline{fill:#b4c3e418;stroke:#d2d6e366;stroke-width:1}
#me-direct-layer .mob{fill:#121a3590;stroke:#adbfda;stroke-width:1.5}
#me-direct-layer .off{fill:#11182755;stroke-dasharray:4 5;opacity:.55}
#me-direct-layer .zone{fill:#57c4fe26;stroke:#6fd1ff99;stroke-dasharray:5 4}
#me-direct-layer .selected{fill:#d7aa3c35;stroke:#ffdb86;stroke-width:2.5}
#me-direct-layer .hover{fill:#d7aa3c17;stroke:#ffe4a3;stroke-width:2}
#me-direct-layer .locked{fill:#a1adbc18;stroke:#d0d7e0;stroke-dasharray:5 4}
#me-direct-layer .ghost-foe{opacity:.68;filter:drop-shadow(0 0 1.5px #a9d4ff) drop-shadow(0 0 5px #5fa8ff)}
#me-direct-layer text.when{font-size:12px;fill:#cfe0ff}
#me-direct-layer .handle{fill:#ffd76a;stroke:#321c08;stroke-width:1}
#me-direct-layer .drop{fill:#d7aa3c40;stroke:#ffdb86;stroke-width:2;stroke-dasharray:5 3}
#me-direct-layer .invalid{fill:#f34d5077;stroke:#ff7373;stroke-width:2;stroke-dasharray:5 3}
#me-direct-layer .entry{fill:#65bded17;stroke:#83d2ff88;stroke-dasharray:7 5}
#me-direct-layer .goto{fill:#50b6dc4a;stroke:#aee9ff;stroke-width:2;stroke-dasharray:5 4}
#me-direct-layer .track{stroke:#aee9ff;stroke-width:1.5;stroke-dasharray:3 5}
#me-direct-layer text{font:600 16px "PingFang TC",sans-serif;fill:#fff1cb;stroke:#111522;stroke-width:4px;paint-order:stroke;text-anchor:middle}
#me-direct-layer .hint{fill:#b8ecff}
#me-direct-layer .danger{fill:#ffd4d0}
#me-direct-layer text.why{font-size:15px;fill:#ffd0a6}
#me-direct-layer image{opacity:.58}
#me-direct-layer .foe image{opacity:1;filter:brightness(1.7)}
#me-catalog canvas,#me-guide canvas{filter:brightness(1.7)}
`;
  const html=`
<h3>物件選單</h3><div id="me-tabs" aria-label="物件分類"></div>
<input id="me-object-search" type="search" placeholder="搜尋物件" autocomplete="off" aria-label="搜尋物件">
<div id="me-catalog"></div>
<div id="me-guide" hidden>
 <div id="me-guide-body"><canvas width="132" height="110"></canvas><div id="me-guide-stats"></div></div>
 <div id="me-guide-form" class="me-form" hidden></div>
 <div id="me-guide-options"><label>數量 <input id="me-count" type="number" min="1" max="7" value="1"></label>
 <label><input id="me-elite" type="checkbox"> 含一隻菁英</label>
 <label>出現在 <select id="me-wave-choice"></select></label></div>
</div>
<div id="me-selection" hidden><div id="me-selection-info"></div>
 <div id="me-selection-form" class="me-form" hidden></div>
 <div id="me-controls">
  <select id="me-direct-kind" aria-label="更換怪種"></select>
  <button id="me-direct-copy">複製一份</button><button id="me-direct-delete">刪除</button>
  <button id="me-direct-elite">菁英</button><button id="me-direct-clear">取消選取</button>
 </div>
</div>
<div id="me-camera-controls"><button id="me-minus" title="縮小">−</button> <span id="me-zoom">100%</span> <button id="me-plus" title="放大">＋</button>
 <button id="me-play">從這裡試玩</button></div>
<div id="me-edit-alert" role="status"></div>
`;
  const imgs=new Map();
  function paint(canvas,art,time){
    if(!art)return;
    let image=imgs.get(art.url);
    if(!image){image=new Image();image.src=art.url;imgs.set(art.url,image)}
    if(!image.complete||!image.naturalWidth)return;
    const p=art.frames[Math.floor(time/155)%art.frames.length]??0,{s,cols}=art.sheet;
    if(canvas.dataset.frame===art.url+p)return;
    canvas.dataset.frame=art.url+p;
    const ctx=canvas.getContext("2d"),scale=Math.min(canvas.width/s.w,canvas.height/s.h),w=s.w*scale,h=s.h*scale;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,p%cols*s.w,Math.floor(p/cols)*s.h,s.w,s.h,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
  }
  return {CSS,html,paint,rect,words,put,esc};
})();
