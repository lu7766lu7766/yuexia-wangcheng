# 雲城協奏曲

惡魔城式探索課程遊戲：生活科技網站開發課程，一學期一場長遊戲。
老師帶隊走主線（投影全班同步），學生刷裝備與流派。

- 企劃全文：docs/企劃.md（Google 文件同步版：https://docs.google.com/document/d/1JQ-ESgLi22Xw7Dt42r3ZLoNM3NIomMegb81PBU0R6NA/edit）
- 存檔 Sheets：https://docs.google.com/spreadsheets/d/13NWYtA8Q-Bs7eO6dGXVsHPcdPT3KjgS0V62-oA36uo4/edit
- 概念圖：assets/concept/

## 核心設計
- 城堡分區對課程：序章伺服器原理→HTML→CSS→JS→Git→部署→AI，行銷支線，期末逆城
- 職業：建城師／機關師／鑑定師，男版女版外觀，Boss 後可轉職
- 紙娃娃裝備影響戰鬥，掉落不影響分數
- 變身：狼／蝙蝠／霧對應解題策略
- 問答解鎖 ARPG 戰鬥，學生自選闖關或打怪
- 存檔：Google OAuth＋Sheets＋Apps Script，還原卡環境雲端存檔

## 試玩序章 v32

在專案根目錄執行 `python3 -m http.server 8000 --bind 127.0.0.1`，用瀏覽器開啟 [本機遊戲](http://127.0.0.1:8000/)。進度存在該瀏覽器，可透過 CSV 匯出與還原。首次連網載入並完成快取後可離線遊玩。

- 鍵盤用方向鍵左右移動、空白鍵跳躍、Z 攻擊、↑ 進門。手機橫放，用左側搖桿移動，上推進門。
- 選角時開啟「平靜模式」可直接進第一間房。關閉後可繼續尚未完成的練習。
- 更新後請在連網時重新開啟遊戲。遊戲進行中不會自動重載。

## 回歸測試

在有 Google Chrome、Node.js 24 和 Playwright 的環境下執行。測試自帶本機頁面，不必另開伺服器。

```sh
node --check game.js && node --check sw.js && node --check pwa.js
node --test --test-concurrency=1 tests/*.js tests/*.cjs
```

如果 Playwright 位於其他目錄，可將 `PLAYWRIGHT_MODULE` 設為該套件的絕對路徑。移動測試可用 `PW_CHROME` 指定 Chrome 執行檔。測試涵蓋六款角色、變身與素材備援、鍵盤和觸控、音效、平靜模式、門牌與通關狀態。
