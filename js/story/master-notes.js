"use strict";
/* 師父的字條是撿得起來的東西（使用者 2027-01-02：太多、太大，撿到應該收起來）。
   這裡管：場景裡那張小字條、按上撿起來讀、撿完從場景消失、地圖頁「信紙」裡的收集清單。
   不管：字條寫什麼、放在哪一間（story-beats.js 的 STORY_BEATS，kind 是 note 的那幾筆；一區最多一張）。
   撿過沒有就看 S.told 的 "beat:<id>"，跟其他劇情同一本：舊存檔讀過的直接算撿到，兩台裝置的進度也會合在一起。 */
const MasterNotes={
  NAME:"師父的字條",W:22,H:35,UP:58, /* 大約是主角的拳頭到手肘那麼大，浮在腰的高度 */
  all(){return STORY_BEATS.filter(b=>b.kind==="note")},
  got(){return this.all().filter(b=>StoryBeats.seen(b))},
  count(){return this.got().length+" / "+this.all().length},

  /* ---------- 場景裡 ---------- */
  place(room,b){
    if(StoryBeats.seen(b))return;
    const s=room.s,x=b.x,y=GROUND_Y-this.UP;let im=null,taken=false,beat=0;
    const halo=s.add.image(x,y,StoryBeats.haloTex(s,"note")).setBlendMode(Phaser.BlendModes.ADD).setDepth(5.05).setDisplaySize(84,84).setAlpha(.4);
    StoryBeats.image(room,"note",key=>{if(!taken)im=s.add.image(x,y,key).setDepth(5.1).setDisplaySize(this.W,this.H).setAngle(b.crooked?12:-6)});
    const tick=()=>{
      if(taken)return;beat+=.05;
      const lift=s.fxReduced?0:Math.sin(beat)*3;
      halo.setPosition(x,y+lift).setAlpha(.42+(s.fxReduced?0:Math.sin(beat*1.3)*.1));im?.setPosition(x,y+lift);
    };
    s.events.on("update",tick);
    StoryBeats.fx.push(()=>{s.events.off("update",tick);for(const o of [halo,im])if(o?.scene){s.tweens.killTweensOf(o);o.destroy()}});
    const thing={id:"beat-"+b.id,type:"story-beat",x,base:GROUND_Y,r:44,mark:()=>"new",
      use:()=>{
        taken=true;thing.r=-1;Story.mark(StoryBeats.key(b)); /* 先記下來：讀到一半離開也算撿到 */
        playCue("loot-get");
        const items=[halo,im].filter(Boolean);
        s.tweens.add({targets:items,x:s.hero.x,y:s.hero.body.center.y,alpha:0,duration:s.fxReduced?120:260,ease:"Sine.In",onComplete:()=>items.forEach(o=>o.destroy())});
        StoryBeats.read(room,this.NAME,StoryBeats.ART+"note.webp",b,()=>room.say0("字條收好了（"+this.count()+"）。想再看，打開地圖，按「信紙」。"));
      }};
    room.things.push(thing);
  },

  /* ---------- 地圖頁「信紙」→ 師父的字條 ---------- */
  open(){
    this.close();
    const el=document.createElement("div");el.id="notesPanel";el.className="story-layer";
    const row=b=>{
      const where='<h3>'+htmlText(ZONE_LABELS[b.area]||"雲城")+'</h3>';
      if(!StoryBeats.seen(b))return '<section class="is-missing">'+where+'<p>還沒找到</p></section>';
      return '<section>'+where+'<div class="note-paper">'+b.lines.map(l=>typeof l==="string"?'<p>'+htmlText(l)+'</p>':'<p class="is-aside">'+htmlText(l.text)+'</p>').join("")+'</div></section>';
    };
    el.innerHTML='<div class="story-box ui-frame" role="dialog" aria-modal="true" aria-label="師父的字條"><h2 class="ui-title">師父的字條</h2><div class="replay-list" tabindex="0">'+this.all().map(row).join("")+
      '</div><div class="story-foot"><span class="letter-count">撿到 '+this.count()+' 張</span><button type="button" class="ui-btn primary" data-act="back">回信紙</button></div></div>';
    el.addEventListener("click",e=>{if(e.target===el||e.target.closest("button")){this.close();Story.open()}});
    document.body.appendChild(el);addEventListener("keydown",this.onKey,true);
    el.querySelector("button").focus({preventScroll:true});
  },
  onKey(e){
    if(e.code!=="Escape"){if(!/^(Tab|Enter|Space|Arrow|Page|Home|End)/.test(e.code))e.stopImmediatePropagation();return}
    e.preventDefault();e.stopImmediatePropagation();MasterNotes.close();Story.open();
  },
  close(){const el=$("notesPanel");if(!el)return;removeEventListener("keydown",this.onKey,true);el.remove()}
};
