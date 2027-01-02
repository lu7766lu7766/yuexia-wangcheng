/* 地圖編輯器的本機小伺服器：只在自己的電腦開，網站上線版用不到。
     node tools/map-edit/server.cjs [--open] [--port=8791]
   安全：只聽 127.0.0.1；Host 不符就拒絕；寫入要同 Origin、JSON、自訂標頭帶本次啟動的隨機碼；不給任何跨網域許可。
   只寫三樣東西（路徑寫死，不收客戶端給的檔名）：map-edits.js（內容由這裡檢查欄位後自己產生，不收程式碼）、
   tools/map-edit/backups/（存檔前的備份，留 10 份）、tools/map-edit/problems.jsonl（「這裡有問題」回報）。
   「送出這次修改」：把存好的 map-edits.js 收進固定分支 map-edits（submit.cjs）。不切分支、不推上網、不碰 main。 */
"use strict";
const http=require("node:http"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {spawn,execFileSync}=require("node:child_process");
const {createSubmitter,splitEdits,readBlock}=require("./submit.cjs");

const DEFAULT_ROOT=path.resolve(__dirname,"..","..");
const PORT=8791,LIMIT=256*1024,KEEP=10,REPORT_CAP=2*1024*1024;
const TYPES={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",
  ".webmanifest":"application/manifest+json",".webp":"image/webp",".png":"image/png",".jpg":"image/jpeg",".svg":"image/svg+xml",
  ".mp3":"audio/mpeg",".m4a":"audio/mp4",".ogg":"audio/ogg",".wav":"audio/wav",".woff2":"font/woff2",".txt":"text/plain; charset=utf-8",".csv":"text/csv; charset=utf-8"};
/* 編輯器的頁面不可以連到外面 */
const CSP="default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' data: blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

const sha=text=>crypto.createHash("sha1").update(text).digest("hex");
const same=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y)};

const revOf=file=>{const parts=splitEdits(fs.readFileSync(file,"utf8"));return parts?sha(parts.block):""};
/* 只可以寫一般檔案：捷徑檔指到哪裡都有可能 */
const plainFile=file=>{try{return fs.lstatSync(file).isFile()}catch(e){return e.code==="ENOENT"}};

function writeAtomic(file,text){
  const tmp=file+"."+process.pid+"."+crypto.randomBytes(4).toString("hex")+".tmp";
  fs.writeFileSync(tmp,text,{flag:"wx"});
  try{fs.renameSync(tmp,file)}catch(e){fs.rmSync(tmp,{force:true});throw e}
}

/* 寫檔目錄必須落在指定根目錄內，沿路都要是真目錄。 */
function safeDirectory(base,dir){
  const rel=path.relative(base,dir),parts=rel?rel.split(path.sep):[];
  if(parts[0]===".."||path.isAbsolute(rel))return false;
  let current=base;
  for(const part of parts){
    current=path.join(current,part);
    try{if(!fs.lstatSync(current).isDirectory())return false}
    catch(e){if(e.code!=="ENOENT")throw e;fs.mkdirSync(current)}
  }
  return true;
}
/* repo＝「送出」要收進哪個 git 專案。只換了存檔位置（測試）卻沒指定專案時，不准送出，免得動到真的分支 */
function createServer({root=DEFAULT_ROOT,editsFile,dataDir,token=crypto.randomBytes(24).toString("hex"),branch,repo}={}){
  root=fs.realpathSync(root);
  if(repo===undefined)repo=editsFile?null:root;
  editsFile=editsFile||path.join(root,"map-edits.js");
  dataDir=dataDir||path.join(root,"tools","map-edit");
  const storePath=editsFile===path.join(root,"map-edits.js")?root:path.dirname(path.resolve(editsFile));
  const storeRoot=fs.realpathSync(storePath);
  dataDir=path.resolve(storeRoot,path.relative(storePath,path.resolve(dataDir)));
  editsFile=path.join(fs.realpathSync(path.dirname(editsFile)),path.basename(editsFile));
  const backups=path.join(dataDir,"backups"),problems=path.join(dataDir,"problems.jsonl");
  const {MapEdits}=require(path.join(DEFAULT_ROOT,"map-edits.js"));
  MapEdits.gear=require("./gear-list.cjs").GEAR; /* 寶箱指定的裝備要對得上清單 */
  if(branch===undefined){
    try{branch=execFileSync("git",["-C",root,"branch","--show-current"],{stdio:["ignore","pipe","ignore"],timeout:3000}).toString().trim()}catch(e){branch=""}
  }
  const folder=path.basename(root),id=sha(root).slice(0,12),submitter=createSubmitter(repo,MapEdits);
  let backupNo=0;

  const send=(res,status,body,type="application/json",extra={})=>{
    res.writeHead(status,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...extra});
    res.end(typeof body==="string"||Buffer.isBuffer(body)?body:JSON.stringify(body));
  };
  const fail=(res,status,error)=>send(res,status,{ok:false,error});

  /* 首頁多插幾支編輯器程式；正式的 index.html 不動 */
  function editorPage(){
    const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
    const boot=JSON.stringify({token,branch,folder,id,rev:revOf(editsFile)}).replace(/</g,"\\u003c");
    const files=["check-gates","check-things","check","locked","drag","things","panel-view","catalog","objects","workspace-view","forms","clearance","workspace","panel"];
    const add='<script>window.MAPEDIT_BOOT='+boot+'</script>'+
      files.map(name=>'<script src="tools/map-edit/'+name+'.js"></script>').join("");
    const at=/<meta charset="utf-8">/i.exec(html)||/<head[^>]*>/i.exec(html);
    if(!at)throw Error("index.html 找不到插入編輯器的位置");
    return html.slice(0,at.index+at[0].length)+add+html.slice(at.index+at[0].length);
  }

  function serveFile(req,res,pathname){
    let name;
    try{name=decodeURIComponent(pathname)}catch(e){return fail(res,400,"網址不對")}
    if(name.includes("\0")||name.includes("\\"))return fail(res,400,"網址不對");
    if(name==="/"||name==="/index.html")return send(res,200,editorPage(),TYPES[".html"],{"Content-Security-Policy":CSP,"X-Frame-Options":"DENY"});
    const parts=name.split("/").filter(Boolean);
    if(parts.some(p=>p.startsWith(".")))return fail(res,403,"不能讀這個檔");
    if(parts.join("/").toLowerCase()==="sw.js")return fail(res,404,"本機不用離線快取"); /* 免得一直看到舊檔 */
    let file=path.join(root,...parts),real;
    if(parts.join("/")==="map-edits.js"){if(!plainFile(editsFile))return fail(res,403,"不能讀這個檔");real=editsFile;}
    else{
      try{real=fs.realpathSync(file)}catch(e){return fail(res,404,"沒有這個檔")}
      const rel=path.relative(root,real);
      if(!rel||rel.startsWith("..")||path.isAbsolute(rel)||rel.split(path.sep).some(p=>p.startsWith("."))||rel.toLowerCase()==="sw.js")return fail(res,403,"不能讀這個檔");
    }
    let bytes;
    try{bytes=fs.readFileSync(real)}catch(e){return fail(res,404,"沒有這個檔")}
    send(res,200,req.method==="HEAD"?"":bytes,TYPES[path.extname(file).toLowerCase()]||"application/octet-stream");
  }

  function save(res,body){
    const {base,data}=body;
    const errs=MapEdits.validate(data);
    if(errs.length)return fail(res,400,"資料讀不懂，沒有存："+errs.slice(0,3).join("；"));
    if(!plainFile(editsFile))return fail(res,409,"map-edits.js 不是一般檔案，不寫");
    const text=fs.readFileSync(editsFile,"utf8"),parts=splitEdits(text);
    if(!parts)return fail(res,409,"map-edits.js 裡的 MAP_EDITS 記號不見了，沒有存。請找人檢查這個檔。");
    if(base!==sha(parts.block))return fail(res,409,"map-edits.js 在別的地方改過了。請重新整理頁面，再改一次。");
    const block="\nconst MAP_EDITS="+MapEdits.serialize(data)+";\n",next=parts.head+block+parts.tail;
    if(next!==text){
      if(!safeDirectory(storeRoot,backups))return fail(res,409,"備份位置不在編輯器資料夾，沒有存檔。");
      const stamp=new Date().toISOString().replace(/[:.]/g,"-")+"-"+String(++backupNo).padStart(4,"0");
      fs.writeFileSync(path.join(backups,"map-edits-"+stamp+".js"),text,{flag:"wx"});
      const old=fs.readdirSync(backups).filter(f=>/^map-edits-.*\.js$/.test(f)).sort();
      for(const f of old.slice(0,Math.max(0,old.length-KEEP)))fs.rmSync(path.join(backups,f),{force:true});
      writeAtomic(editsFile,next);
    }
    send(res,200,{ok:true,rev:sha(block)});
  }

  function report(res,body){
    const {room,x,y,text}=body,num=v=>Number.isInteger(v)&&v>=-2000&&v<=20000;
    const say=typeof text==="string"?text.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g," ").trim():"";
    if(typeof room!=="string"||!/^[a-z0-9-]{1,40}$/.test(room)||!num(x)||!num(y)||!say||say.length>300)return fail(res,400,"回報內容不對（一句話，300 字以內）");
    if(!safeDirectory(storeRoot,dataDir))return fail(res,409,"回報位置不在編輯器資料夾，沒有寫入。");
    if(!plainFile(problems))return fail(res,409,"回報檔不是一般檔案，不寫");
    if(fs.existsSync(problems)&&fs.statSync(problems).size>REPORT_CAP)return fail(res,409,"回報檔太大了，請先請人處理掉");
    fs.appendFileSync(problems,JSON.stringify({at:new Date().toISOString(),room,x,y,text:say})+"\n");
    send(res,200,{ok:true});
  }

  /* 送出：客戶端只給「我看到的是哪一版」（拿來比對，不會進任何指令） */
  function submit(res,body){
    if(!plainFile(editsFile))return fail(res,409,"map-edits.js 不是一般檔案，沒有送出");
    const text=fs.readFileSync(editsFile,"utf8"),parts=splitEdits(text);
    if(!parts||body.base!==sha(parts.block))return fail(res,409,"存好的內容跟畫面上的不一樣。請重新整理頁面，再送一次。");
    const data=readBlock(text,MapEdits);
    if(!data)return fail(res,409,"map-edits.js 裡有讀不懂的內容，沒有送出。請找人檢查這個檔。");
    const out=submitter.submit(data,text);
    if(out.error)return fail(res,409,out.error);
    send(res,200,{ok:true,...out});
  }

  function write(req,res,handler){
    const origin="http://127.0.0.1:"+server.address().port;
    if(req.headers.origin!==origin)return fail(res,403,"來源不對");
    if(!/^application\/json\s*(;\s*charset=utf-8)?$/i.test(req.headers["content-type"]||""))return fail(res,415,"只收 JSON");
    if(!same(req.headers["x-map-token"]||"",token))return fail(res,403,"隨機碼不對，請重新整理頁面");
    if(+req.headers["content-length"]>LIMIT)return fail(res,413,"內容太大");
    const chunks=[];let size=0,done=false;
    req.on("data",c=>{
      if(done)return;
      size+=c.length;
      if(size>LIMIT){done=true;fail(res,413,"內容太大");req.resume();return}
      chunks.push(c);
    });
    req.on("end",()=>{
      if(done)return;
      let body;
      try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"))}catch(e){return fail(res,400,"不是正確的 JSON")}
      if(!body||typeof body!=="object"||Array.isArray(body))return fail(res,400,"不是正確的 JSON 物件");
      try{handler(res,body)}catch(e){console.error(e);fail(res,500,"伺服器出錯："+e.message)}
    });
  }

  const server=http.createServer((req,res)=>{
    try{
      /* 別的網域就算解析到這台電腦，Host 也對不上 */
      if(req.headers.host!=="127.0.0.1:"+server.address().port)return fail(res,403,"Host 不對");
      const url=new URL(req.url,"http://127.0.0.1");
      /* 網址裡的 .. 在上一行就被收掉了，這裡看原始的要求再擋一次 */
      let raw="";try{raw=decodeURIComponent(req.url.split("?")[0])}catch(e){return fail(res,400,"網址不對")}
      if(raw.split(/[\\/]/).includes(".."))return fail(res,403,"不能讀這個檔");
      if(req.method==="POST"&&url.pathname==="/api/save")return write(req,res,save);
      if(req.method==="POST"&&url.pathname==="/api/report")return write(req,res,report);
      if(req.method==="POST"&&url.pathname==="/api/submit")return write(req,res,submit);
      if(req.method!=="GET"&&req.method!=="HEAD")return fail(res,405,"不支援");
      if(url.pathname==="/api/ping")return send(res,200,{app:"yuexia-map-edit",id});
      if(url.pathname==="/api/submitted"){const out=submitter.submitted();/* ?quiet＝開啟時順手比一下：這個資料夾不能送出不算錯，不要在主控台留紅字 */
        return out.error&&!url.searchParams.has("quiet")?fail(res,409,out.error):send(res,200,{ok:true,data:out.data||{}})}
      return serveFile(req,res,url.pathname);
    }catch(e){console.error(e);if(!res.headersSent)fail(res,500,"伺服器出錯")}
  });
  server.requestTimeout=30000;
  return {server,token,id};
}

/* ---------- 直接執行 ---------- */
function openBrowser(url){
  if(process.platform==="darwin")spawn("open",[url],{stdio:"ignore",detached:true}).unref();
}
function ping(port){
  return new Promise(done=>{
    const req=http.get({host:"127.0.0.1",port,path:"/api/ping",timeout:1500},res=>{
      let s="";res.on("data",c=>s+=c);res.on("end",()=>{try{done(JSON.parse(s))}catch(e){done(null)}});
    });
    req.on("error",()=>done(null));req.on("timeout",()=>{req.destroy();done(null)});
  });
}
function main(args){
  const port=+(args.find(a=>a.startsWith("--port="))?.slice(7)||PORT),open=args.includes("--open");
  const {server,id}=createServer(),url="http://127.0.0.1:"+port+"/";
  server.on("error",async e=>{
    if(e.code!=="EADDRINUSE"){console.error("打不開：",e.message);process.exit(1)}
    const other=await ping(port);
    if(other?.app==="yuexia-map-edit"&&other.id===id){
      console.log("編輯器已經開著了："+url);if(open)openBrowser(url);process.exit(0);
    }
    console.error(other?.app==="yuexia-map-edit"?"另一個資料夾的地圖編輯器正開著。請先關掉那個黑色視窗，再開一次。"
      :"編號 "+port+" 的連接埠被別的程式占用了。關掉那個程式（或重開電腦）再試一次。");
    process.exit(1);
  });
  server.listen(port,"127.0.0.1",()=>{
    console.log("地圖編輯器開好了："+url);
    console.log("用完直接關掉這個黑色視窗就好。");
    if(open)openBrowser(url);
  });
}
module.exports={createServer,splitEdits,LIMIT};
if(require.main===module)main(process.argv.slice(2));
