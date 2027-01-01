/* 管地圖編輯器面板的版型和樣式，不管狀態、遊戲或存檔。 */
"use strict";
window.MapEditView=width=>{
const CSS=`
#mapedit{position:fixed;top:0;right:0;bottom:0;width:${width}px;z-index:60;box-sizing:border-box;display:flex;flex-direction:column;gap:5px;padding:6px 8px;overflow-y:auto;
 color:#efe6cc;font-size:14px;line-height:1.4;border-left:2px solid #8a6d2c;box-shadow:-8px 0 18px #000a;
 background:linear-gradient(180deg,rgba(22,27,46,.93),rgba(9,11,22,.97)),url("assets/hd13/ui-stone.webp") center/300px #12162a}
#mapedit *{box-sizing:border-box}
#mapedit>*{flex:none}
#mapedit [hidden]{display:none!important}
#mapedit h2{margin:0;font-size:18px;letter-spacing:3px}
#mapedit h3{margin:0 0 3px;font-size:13px;letter-spacing:2px;color:#f3d27a;font-family:"Noto Serif TC","PMingLiU",serif;border-bottom:1px solid #c9a22755}
#mapedit section{padding:3px 6px;border:1.5px solid #3a4266;border-radius:4px;background:rgba(5,8,22,.55)}
#mapedit button{min-height:32px!important;margin:2px 1px!important;padding:2px 6px!important;font-size:14px!important;letter-spacing:0!important}
#mapedit button.me-wide{display:block;width:calc(100% - 6px);min-height:36px!important;margin:2px 3px!important;font-size:16px!important}
#mapedit .me-row{display:flex;align-items:center;flex-wrap:wrap;gap:3px 6px}
#mapedit .me-row>button{flex:1 1 0;min-width:0!important}
#mapedit input{width:100%;min-height:30px;margin:0;padding:3px 8px;font-size:14px;user-select:text}
#mapedit input:focus,#me-nudge:focus{outline:2px solid #ffe3a0;outline-offset:1px}
#me-list{max-height:clamp(84px,15dvh,240px);overflow-y:auto;margin-top:3px;border:1px solid #2c3354;background:#070a17}
#me-list b{display:block;position:sticky;top:0;padding:1px 8px;font-size:12px;letter-spacing:2px;color:#f3d27a;background:#141a30}
#mapedit #me-list button{display:block;width:100%;min-height:27px!important;margin:0!important;padding:2px 10px!important;text-align:left;cursor:pointer}
#mapedit #me-list button.here{font-weight:700}
#me-list small{color:#8f9ac4;margin-left:6px}
#me-list i{font-style:normal;color:#ffd76a;margin-left:6px}
#me-walls{max-height:70px;overflow-y:auto}
#me-kept-why ol{margin:3px 0;padding-left:20px}
#me-kept-why{max-height:clamp(96px,22dvh,260px);overflow-y:auto}
#me-changes{max-height:clamp(64px,13dvh,200px);overflow-y:auto}
#me-changes .me-row{flex-wrap:nowrap;border-bottom:1px solid #ffffff12;font-size:12px}
#me-changes .me-row>span{flex:1;min-width:0}
#mapedit #me-changes button,#mapedit #me-issues button{flex:none;min-height:24px!important;margin:1px!important;padding:0 8px!important;font-size:12px!important}
#me-changes em{font-style:normal;color:#ffb8ae}
#me-issues li span{flex:1;min-width:0}
#mapedit #me-walls button{width:calc(100% - 4px);min-height:28px!important;text-align:left}
#me-nudge{margin:2px 0;padding:2px 8px;text-align:center;border:1px dashed #6d5a2a;border-radius:3px;cursor:pointer;color:#b9b6c4}
#me-nudge:focus{color:#fff3cf;background:rgba(214,170,92,.2);border-style:solid}
#me-issues{margin:0;padding:0;list-style:none;max-height:clamp(96px,22dvh,300px);overflow-y:auto}
#me-issues li{display:flex;gap:6px;padding:3px 0;border-bottom:1px solid #ffffff12;cursor:pointer}
#me-issues li em{flex:none;min-width:22px;height:20px;font-style:normal;text-align:center;border-radius:3px;background:#8a6208;color:#fff;font-size:12px;line-height:20px}
#me-issues li.red em{background:#b3232f}
#me-issues li.red span{color:#ffb8ae}
#me-status{min-height:20px;color:#bfe3a8}
#me-dialog{position:fixed;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;background:rgba(2,3,10,.72)}
#me-box{width:min(560px,calc(100vw - 32px));max-height:calc(100dvh - 40px);display:flex;flex-direction:column;gap:8px;padding:14px 16px;border:2px solid #8a6d2c;border-radius:8px;background:#121730;box-shadow:0 12px 40px #000c}
#mapedit #me-box h3{font-size:18px;letter-spacing:2px}
#me-box-body{overflow-y:auto;min-height:0;font-size:15px;line-height:1.6}
#me-box-body b{display:block;margin-top:6px;color:#f3d27a}
#me-box-body ul{margin:2px 0;padding-left:20px}
#me-box-body p{margin:6px 0}
#me-box-body .warn{color:#ffd76a}
#me-box-body .bad{color:#ffb8ae}
#mapedit #me-box button{min-height:40px!important;font-size:16px!important}
#me-where{line-height:1.3}
#me-status.bad{color:#ffb8ae}
#mapedit small.mut{color:#8f9ac4}
#mapedit-open{position:fixed;right:0;top:45%;z-index:60;writing-mode:vertical-rl;margin:0!important;padding:12px 6px!important}
body.mapedit-closed #mapedit,body:not(.mapedit-closed) #mapedit-open{display:none}
body:not(.mapedit-closed) #scr-game{right:${width}px!important;width:auto!important;
 --stage-h:min(100dvh,calc((100vw - ${width}px) / 2.06));background:#0a0c1c url("assets/hd13/ui-stone.webp") center/340px}
body:not(.mapedit-closed) #scr-game #phaser-wrap{top:calc((100dvh - var(--stage-h)) * .4)!important;bottom:auto!important;height:var(--stage-h)!important}
`;
const HTML=`
<div class="me-row"><h2 style="flex:1">地圖編輯器</h2><button id="me-close" style="flex:0 0 92px">收起</button></div>
<small class="mut" id="me-where"></small>
<section><h3>選房間</h3><input id="me-search" placeholder="找房間：打中文名或房號" autocomplete="off"><div id="me-list"></div></section>
<section id="me-workspace"></section>
<section><h3 id="me-title">這一間</h3>
 <button id="me-add" class="primary me-wide">在這裡補牆</button>
 <div id="me-note"><small class="mut"></small></div>
 <div id="me-walls"></div>
 <div id="me-edit" hidden>
  <div id="me-nudge" tabindex="0"></div>
  <div class="me-row"><button id="me-left">◀ 左移</button><button id="me-right">右移 ▶</button><button id="me-delete">刪掉</button></div>
  <div class="me-row"><button id="me-full">整面牆</button><button id="me-part">到某高度</button></div>
  <div class="me-row" id="me-hrow"><button id="me-lower">－ 矮一點</button><button id="me-higher">＋ 高一點</button></div>
 </div>
 <div id="me-terrain"></div>
 <div id="me-things"></div>
 <div id="me-changed" hidden><small class="mut" id="me-changed-title"></small><div id="me-changes"></div><button id="me-reset" class="me-wide">這間回到原樣</button></div>
</section>
<section id="me-kept" hidden><h3>接不回來的草稿</h3><div id="me-kept-why"></div><button id="me-drop-kept" class="me-wide">丟掉這些草稿</button></section>
<div class="me-row"><button id="me-undo">復原</button><button id="me-redo">重做</button><button id="me-save" class="primary">存檔</button></div>
<button id="me-send" class="primary me-wide">送出這次修改</button>
<div id="me-status">遊戲載入中…</div>
<section><h3>檢查</h3><ul id="me-issues"></ul></section>
<section><h3>試走</h3>
 <div class="me-row" id="me-jobs"></div>
 <div class="me-row"><button id="me-solved"></button><button id="me-mobs"></button></div>
 <div class="me-row"><button id="me-powers"></button><button id="me-again">重進這間</button></div>
</section>
<section><h3>這裡有問題</h3><input id="me-problem" maxlength="300" placeholder="一句話寫哪裡怪，例：這裡可以穿牆" autocomplete="off">
 <button id="me-report" class="me-wide">記下這個位置</button></section>
<div id="me-dialog" hidden><div id="me-box" role="dialog" aria-modal="true" aria-labelledby="me-box-title"><h3 id="me-box-title"></h3><div id="me-box-body"></div>
 <div class="me-row"><button id="me-no"></button><button id="me-yes" class="primary"></button></div></div></div>
`;
return {CSS,HTML};
};
