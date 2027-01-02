"use strict";
/* 信鳥帶回信，台階才伸出來（使用者 2027-01-02：鐘樓不要再等平台升到頂，改成等鳥把資料帶回來）。
   這裡管：收信的零件 bird-mail。不管：信鳥怎麼飛、人在不在（bird-post.js），石階的畫面與碰撞（passage-build.js 的 steps）。
   房間這樣寫：
     steps:[{x1,x2,top,mat,post:"post",when:…stepOut("post")}]   這一階等 "post" 那座鳥架的回信（寫法見 zones-rooms-belfry.js 的 belfryStep）
     things:[{type:"bird-mail",id:"mail",flag:"belfry1",say:{post:"…"}},{type:"bird-post",id:"post",gate:"mail",…}]
   每座鳥架的回信到齊，flag 就算解開；解開過的房間，石階一直都在。 */

function birdMailPart(room,d){
  const s=room.s,posts=room.data.things.filter(t=>t.type==="bird-post"&&t.gate===d.id),steps=(room.data.steps||[]).filter(p=>p.post);
  const open=()=>room.done(d.flag),got=new Set(),out=new Set(open()?posts.map(p=>p.id):[]);
  const toneOf=id=>posts.find(p=>p.id===id)?.tone||"white";
  /* 還沒伸出來的石階：牆上的凹槽中間一顆珠子，顏色跟它等的那座鳥架一樣 */
  const orbs=steps.filter(p=>!out.has(p.post)).map(p=>({post:p.post,x:(p.x1+p.x2)/2,y:p.top+13,o:BirdArt.orb(s,(p.x1+p.x2)/2,p.top+13,toneOf(p.post),2.3,7).setAlpha(.55)}));
  return {
    slotLit:id=>got.has(id),isOpen:open,stepOut:id=>out.has(id),
    dirty:()=>got.size>0&&!open(),
    receive(id,x,y,tone){
      if(got.has(id)||open())return;
      got.add(id);
      if(got.size>=posts.length){ /* 先記下來：演到一半走掉也算解開 */
        for(const t of room.things)if(t.type==="bird-post"&&posts.some(p=>p.id===t.id))t.calm();
        room.solve(d.flag);
      }else if(d.say?.[id])room.say0(d.say[id]);
      const mine=orbs.filter(o=>o.post===id),color=BIRD_TONES[tone].color;
      const arrive=()=>{
        if(out.has(id))return;
        out.add(id);playCue("prop-stamp",.7);s.fxShake?.(140,.003);
        for(const o of mine){o.o.setAlpha(1);s.fxRing(o.x,o.y,color,1.2);s.fxDust(o.x,o.y+8,1.1,.6)}
      };
      for(const o of mine){
        const star=s.add.star(x,y,5,5,13,color).setDepth(12);
        s.tweens.add({targets:star,x:o.x,y:o.y,angle:360,duration:520,ease:"Cubic.easeIn",onComplete:()=>{star.destroy();arrive()}});
      }
      if(!mine.length)arrive();
    }};
}
if(typeof Castle!=="undefined"&&Castle.registerPart)Castle.registerPart("bird-mail",birdMailPart);
