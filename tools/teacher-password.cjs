/* 換教師版密碼：node tools/teacher-password.cjs
   輸入新密碼後，會直接把新的雜湊寫進 teacher.js；密碼本身不會存下來。
   只看英文字母與數字，大小寫、空白、連字號都不計較。 */
const fs=require("fs"),path=require("path"),crypto=require("crypto"),readline=require("readline");
const file=path.join(__dirname,"../js/story/teacher.js"),rl=readline.createInterface({input:process.stdin,output:process.stderr});
rl.question("新的教師版密碼（至少 8 個英文字母或數字）：",text=>{
 rl.close();
 const clean=text.toLowerCase().replace(/[^a-z0-9]/g,"");
 if(clean.length<8){console.error("太短了，請至少用 8 個英文字母或數字。");process.exit(1)}
 const salt=crypto.randomBytes(16),rounds=600000,hash=crypto.pbkdf2Sync(clean,salt,rounds,32,"sha256").toString("hex");
 const line=JSON.stringify({salt:salt.toString("hex"),rounds,hash}).replace(/"(\w+)":/g,"$1:");
 const src=fs.readFileSync(file,"utf8"),next=src.replace(/\/\*KEY\*\/.*?\/\*KEY\*\//,()=>"/*KEY*/"+line+"/*KEY*/");
 if(next===src){console.error("teacher.js 裡找不到 KEY，沒有更改。");process.exit(1)}
 fs.writeFileSync(file,next);console.error("已更新 teacher.js。記得把版號加 1 再上線。");
});
