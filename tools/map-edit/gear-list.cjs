/* 伺服器端檢查寶箱內容要用的裝備清單：直接讀遊戲的 gear.js，不另外抄一份。 */
"use strict";
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const box={document:{},window:{}};
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(__dirname,"..","..","js","hero","gear.js"),"utf8")+";globalThis.out={GEAR,GEAR_RARE}",box);
/* 轉成這一邊的普通物件（vm 裡的陣列型別不一樣，比對會不過） */
module.exports=JSON.parse(JSON.stringify({GEAR:box.out.GEAR,GEAR_RARE:box.out.GEAR_RARE}));
