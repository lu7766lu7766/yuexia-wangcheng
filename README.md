# 雲城協奏曲

惡魔城式探索課程遊戲：生活科技網站開發課程，一學期一場長遊戲。
老師帶隊走主線（投影全班同步），學生刷裝備與流派。

- 企劃全文：docs/企劃.md（Google 文件同步版：https://docs.google.com/document/d/1JQ-ESgLi22Xw7Dt42r3ZLoNM3NIomMegb81PBU0R6NA/edit）
- 存檔 Sheets：https://docs.google.com/spreadsheets/d/13NWYtA8Q-Bs7eO6dGXVsHPcdPT3KjgS0V62-oA36uo4/edit
- 概念圖：assets/concept/

## 完整課程規劃
- 城堡分區對課程：序章伺服器原理→HTML→CSS→JS→Git→部署→AI，行銷支線，期末逆城
- 職業：建城師／機關師／鑑定師，男版女版外觀，Boss 後可轉職
- 紙娃娃裝備影響戰鬥，掉落不影響分數
- 變身：狼／蝙蝠／霧對應解題策略
- 問答解鎖 ARPG 戰鬥，學生自選闖關或打怪
- 存檔：Google OAuth＋Sheets＋Apps Script，還原卡環境雲端存檔

## 試玩序章 v33

在專案根目錄執行 `python3 -m http.server 8000 --bind 127.0.0.1`，用瀏覽器開啟 [本機遊戲](http://127.0.0.1:8000/)。進度存在該瀏覽器，可透過 CSV 匯出與還原。首次連網載入並完成快取後可離線遊玩。

- 鍵盤用方向鍵左右移動、空白鍵跳躍、Z 攻擊、↑ 進門。手機橫放，用左側搖桿移動，上推進門。
- 選角時開啟「平靜模式」可直接進第一間房。關閉後可繼續尚未完成的練習。
- 更新後請在連網時重新開啟遊戲。遊戲進行中不會自動重載。

## 老師帶隊

- 投影時按「地圖」進房。切到「命運骰／EXP」記錄發言或線索後，按「回房間」保留原本的頁籤和揭曉狀態。橫放手機可點時間選擇 5 分或 20 分。
- 在命運骰頁按「新的一堂」重新抽籤、重算每人上限，保留原本總分與本區的跳過卡使用紀錄。開口 +2，首次獨立開口另加 1。援軍需輸入另一位座號，確認後各 +2。每人每堂最多 10 EXP。
- 獎勵戰可提早結算。擊殺任一敵人得 1 枚月光碎片，擊退守衛再得 1 枚。這些獎勵供班級升級遺物使用，不計入任何座號。五房點亮後，老師才可替全班進行正式封印。
- 學生連結為 `?mode=student&room=pro-01` 至 `pro-05`。地圖室有網址填空，回信室支援 HTML 預覽、開檔與下載。回信請另存並繳交，瀏覽器不替學生保存作品。
- 只換題時改 [prologue.js](prologue.js) 內的文字，保留房間 id 與順序。執行 `node --check prologue.js` 後連網重開一次確認題目更新，再用離線模式試開。改程式碼或素材時需同步調整快取版號。
- 本版為本機分班存檔，尚未接雲端同步。每堂結束匯出 CSV，舊版記錄照原值保留。若先前第一個座號有「戰鬥獎勵」事件，整理評量時請排除這類紀錄。

## 回歸測試

在有 Google Chrome、Node.js 24 和 Playwright 的環境下執行。測試自帶本機頁面，不必另開伺服器。

```sh
node --check game.js && node --check sw.js && node --check pwa.js && node --check prologue.js
node --test --test-concurrency=1 tests/*.js tests/*.cjs
```

如果 Playwright 位於其他目錄，可將 `PLAYWRIGHT_MODULE` 設為該套件的絕對路徑。移動測試可用 `PW_CHROME` 指定 Chrome 執行檔。測試涵蓋六款角色、變身與素材備援、鍵盤和觸控、音效、平靜模式、門牌與通關狀態。
