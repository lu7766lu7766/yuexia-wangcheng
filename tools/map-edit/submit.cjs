/* 地圖編輯器的「送出這次修改」：把存好的 map-edits.js 收成一個 commit，掛在固定分支 map-edits。
   用 git 的底層指令做：不切分支、不動工作目錄、不推上網、不碰 main。
   指令與參數全部寫死在這裡，不經 shell，客戶端給的字串一個都不會進指令；commit 訊息由這裡產生。
   收進去的只有 MAP_EDITS 那一段資料（照 MapEdits.serialize 重新產生），檔案裡其他程式碼照分支上原本的。 */
"use strict";
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
const {execFileSync}=require("node:child_process");

const BRANCH="map-edits",REF="refs/heads/map-edits",FILE="map-edits.js";
const START="/* MAP_EDITS:START */",END="/* MAP_EDITS:END */";
const WHO={GIT_AUTHOR_NAME:"地圖編輯器",GIT_AUTHOR_EMAIL:"map-editor@localhost",GIT_COMMITTER_NAME:"地圖編輯器",GIT_COMMITTER_EMAIL:"map-editor@localhost"};

/* map-edits.js 拆成「前／資料／後」；記號不見就回 null（寧可不寫，也不把檔案弄壞） */
function splitEdits(text){
  const a=text.indexOf(START),b=text.indexOf(END);
  if(a<0||b<a||text.indexOf(START,a+1)>=0||text.indexOf(END,b+1)>=0)return null;
  return {head:text.slice(0,a+START.length),block:text.slice(a+START.length,b),tail:text.slice(b)};
}
/* 資料段讀成物件：只認「const MAP_EDITS={…};」而且裡面是純資料（JSON），格式也要對 */
function readBlock(text,MapEdits){
  const parts=splitEdits(text),m=parts&&/^\s*const MAP_EDITS=([\s\S]*);\s*$/.exec(parts.block);
  if(!m)return null;
  try{const data=JSON.parse(m[1]);return MapEdits.validate(data,null).length?null:data}catch(e){return null}
}

function createSubmitter(repo,MapEdits){
  /* 別人設的 GIT_* 不可以把指令指到別的專案去 */
  const clean=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^GIT_/.test(k)));
  const git=(args,{input,env}={})=>execFileSync("git",["-C",repo,...args],{input,env:{...clean,...env},timeout:20000,maxBuffer:8*1024*1024,stdio:["pipe","pipe","pipe"]}).toString();
  const ok=args=>{try{git(args);return true}catch(e){return false}};
  const find=ref=>{try{return git(["rev-parse","--verify","--quiet",ref+"^{commit}"]).trim()}catch(e){return ""}};
  const show=commit=>{try{return git(["show",commit+":"+FILE])}catch(e){return ""}};
  const dataText=text=>{const data=readBlock(text,MapEdits);return data?MapEdits.serialize(data):""};

  /* 這次要接在誰後面：上次送出的還沒併進來＝接在它後面；併過了（或從來沒送過）＝接在現在的版本後面 */
  function base(){
    if(!repo)return {error:"這個資料夾不能送出（不是正式的專案資料夾）。"};
    let head,tip;
    try{
      if(fs.realpathSync(git(["rev-parse","--show-toplevel"]).trim())!==fs.realpathSync(repo))throw Error("不是專案最上層");
      head=find("HEAD");tip=find(REF);
    }catch(e){return {error:"這個資料夾不是可以送出的專案（找不到 git）。"}}
    if(!head)return {error:"這個專案還沒有任何版本紀錄，沒有辦法送出。"};
    const pending=tip&&!ok(["merge-base","--is-ancestor",tip,head])&&dataText(show(tip))!==dataText(show(head));
    const parent=pending?tip:head;
    return {parent,tip,text:show(parent)};
  }

  return {
    /* 上次送出（或現在版本）裡的修改：拿來告訴使用者「這次改了哪些」 */
    submitted(){
      const b=base();
      if(b.error)return b;
      return {data:readBlock(b.text,MapEdits)||{}};
    },
    submit(data,fileText){
      const b=base();
      if(b.error)return b;
      /* 分支正被別的資料夾打開著：改它會讓那邊的畫面對不上，請人處理 */
      const top=fs.realpathSync(repo);
      const held=git(["worktree","list","--porcelain"]).split("\n\n").find(w=>w.split("\n").includes("branch "+REF));
      const where=held&&/^worktree (.*)$/m.exec(held)?.[1];
      if(where&&fs.existsSync(where)&&fs.realpathSync(where)!==top)return {error:"map-edits 分支正在別的資料夾打開著。請跟 Claude 說一聲再送。"};
      const next=MapEdits.serialize(data);
      if(dataText(b.text)===next||!dataText(b.text)&&next==="{}")return {error:"沒有新的修改要送出。"};
      const parts=splitEdits(b.text)||splitEdits(fileText); /* 版本裡還沒有這個檔：用現在磁碟上的那一份當外殼 */
      const content=parts.head+"\nconst MAP_EDITS="+next+";\n"+parts.tail;
      const before=readBlock(b.text,MapEdits)||{},keys=[...new Set([...Object.keys(before),...Object.keys(data)])]
        .filter(k=>JSON.stringify(before[k]?.edits)!==JSON.stringify(data[k]?.edits)).sort();
      const index=path.join(os.tmpdir(),"map-edits-index-"+process.pid+"-"+crypto.randomBytes(6).toString("hex"));
      try{
        const blob=git(["hash-object","-w","--stdin"],{input:content}).trim(),env={GIT_INDEX_FILE:index};
        git(["read-tree",b.parent],{env});
        git(["update-index","--add","--cacheinfo","100644",blob,FILE],{env});
        const tree=git(["write-tree"],{env}).trim();
        const message="地圖編輯器：送出修改（"+keys.length+" 間房）\n\n改到的房號："+keys.join("、")+"\n";
        const commit=git(["commit-tree",tree,"-p",b.parent,"-F","-"],{input:message,env:WHO}).trim();
        git(["update-ref",REF,commit,b.tip||"0".repeat(commit.length)]);
        /* 這個資料夾本身就停在 map-edits：暫存區跟上，看起來才不會像改回去了 */
        if(ok(["symbolic-ref","--quiet","HEAD"])&&git(["symbolic-ref","HEAD"]).trim()===REF)git(["update-index","--add","--cacheinfo","100644",blob,FILE]);
        return {rooms:keys,commit:commit.slice(0,8),branch:BRANCH};
      }catch(e){
        console.error(String(e.stderr||e.message));
        return {error:"收進版本紀錄的時候出錯了，沒有送出。請跟 Claude 說一聲。"};
      }finally{fs.rmSync(index,{force:true})}
    }
  };
}
module.exports={createSubmitter,splitEdits,readBlock,BRANCH};
