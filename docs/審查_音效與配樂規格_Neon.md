# 音效情境驗收與配樂規格（Neon 實聽，2026-12-26，聽 v76）

以下為《雲城協奏曲》音訊總監只讀驗收與規格報告（檢視範圍：`/Users/lu7766/.t3/worktrees/yuexia-wangcheng/audio`）。

---

## A. 現用音檔逐一實聽結果

實際啟用共 **74 個 `.wav` 檔**（[game.js:356](../game.js:356) `SFX_FILES`：`sfx58` 61 檔 + `sfx59` 13 檔，全為 32kHz 單聲道 16-bit PCM），已**全部實聽完畢**（無無法聽之檔案）。整體而言 `sfx59` 魔法音色品質明顯優於 `sfx58`；`sfx58` 存在數個嚴重錯置音色、假變體（幾乎重複檔）與響度落差。

### 1. 不合格：嚴重音色錯置／不符情境（必須重做，共 16 檔）

| 檔名 | 實聽問題 | 修改方向 |
|---|---|---|
| `assets/sfx58/mist-1.wav` | 聽起來是**低沉沙啞的怪物喉音低吼**，完全不像冷霧飄散；跳霧與霧攻也播這檔，極度出戲。 | 重做清冷霧氣擴散聲：柔和帶通氣流＋極輕微空靈高頻泛音，濾除 250Hz 以下濁音，約 450–550ms。 |
| `assets/sfx58/wolf-1.wav` | 像悶糊的短促清喉嚨／野獸悶哼，且音量過小（Peak `-10.8dB`），缺乏變身成狼的俐落感。 | 重做短促狼低哮疊加疾風展開聲（450–550ms），Peak 提至 `-4.5dB`，收尾俐落不拖泥。 |
| `assets/sfx58/revert-1.wav` | 僅 `181ms` 的乾扁「噗茲」小雜音，截斷感強，沒有解除變身回歸人形的收束感。 | 重做 260–320ms 柔和下行氣流＋微弱晶鈴收束（與變身形成「開→收」配對）。 |
| `assets/sfx58/blades-1.wav` | 開頭有 **`62ms` 前置靜音**（出招手感延遲），本體是刺耳刮鐵雜訊加卡通式「唧唧」聲，單薄吵耳。 | 零延遲起音，改為厚實的高速金屬鋸刃／齒輪刀輪旋轉切風聲（750–850ms，補 300–800Hz 鋼片厚度）。 |
| `assets/sfx58/crit-1.wav`<br>`assets/sfx58/crit-2.wav` | `crit-2` 聽起來像**空心濕木塊「啵」一聲**，毫無暴擊感；`crit-1` 偏乾薄，疊在武器命中音上幾乎聽不出暴擊。 | 重做 2 版清亮金屬星芒閃斬／高頻晶裂（重心放 2.5–7kHz 避開主命中低頻），約 350–450ms。 |
| `assets/sfx58/kill-1.wav`<br>`assets/sfx58/kill-2.wav`<br>`assets/sfx58/kill-3.wav` | 三版全像**敲空心木魚或搖骰子「喀喀」聲**，且 RMS 僅 `-22.2`～`-23.8dB`，疊在 `-11`～`-15dB` 命中音上幾乎被吃掉。 | 重做 3 版暗影霧散＋短促碎晶收尾（400–500ms，峰值延後主擊 35ms 錯峰，RMS 拉至 `-16dB`）。 |
| `assets/sfx58/charge-1.wav`<br>`assets/sfx58/charge-2.wav`<br>`assets/sfx58/charge-3.wav` | 像老舊日光燈鎮流器／靜電雜訊嗡鳴，不符哥德星輝蓄力；且極小聲（RMS `-25.5dB`），鑑定師前兩段又乘 `gain 0.3 / 0.34`，小喇叭幾乎無聲。 | 重做 3 版澄澈晶鈴／玻璃豎琴吸氣式上揚蓄力，RMS 提至 `-18dB`（並把 `sfxCues` stage 0/1 音量拉到 `0.55 / 0.65`）。 |
| `assets/sfx58/swing-wrench-4.wav` | 起音混入怪異低沉金屬悶哼／刮擦喉音，且 Peak `-9.9dB` 比 1～3 檔（`-5.8dB`）小 4dB，輪播突兀。 | 刪除重做，對齊 `swing-wrench-1..3` 的俐落金屬揮空與 `-5.8dB` Peak。 |
| `assets/sfx58/swing-claw-1.wav`<br>`assets/sfx58/swing-claw-3.wav` | `1` 僅 `138ms` 截斷成乾點一下；`3` Peak `-3.6dB` 比 1/2 暴衝 4.5dB 且前段悶爆；連同 `2`（`296ms`、RMS `-20.7dB`）三版體感完全不統一。 | 三版統一重整為 220–270ms 銳利爪風撕裂，Peak 對齊 `-6dB`、RMS 約 `-18dB`。 |
| `assets/sfx58/hurt-1.wav`<br>`assets/sfx58/hurt-2.wav`<br>`assets/sfx58/hurt-3.wav` | `1` 與 `2` 幾乎重複（波形相關度 `0.94`）；三版都像過炸的沉悶肉搏拳（Peak `-2.2dB`、RMS `-12.6`～`-14.1dB`），像打怪而非「主角挨打」，拿去當答錯題更是太粗暴。 | 重做 3 版差異明確的主角受擊音（鈍擊＋短促金屬護甲微震／下行警示感，RMS 控在 `-15.5dB`），並將答錯題從 `hurt` 拆出。 |

### 2. 不合格：技術瑕疵／假變體／響度失衡（應修剪或補做，共 10 檔）

| 檔名 | 實聽／量測問題 | 修改方向 |
|---|---|---|
| `assets/sfx58/swing-hammer-3.wav` | 與 `swing-hammer-4` 相關度 `0.96`（近重複），但尾長拖到 `500ms`（1/2/4 皆 `252–292ms`），隨機抽到會讓輕揮節奏變拖。 | 替換為獨立揮錘變體並修至 260–300ms。 |
| `assets/sfx58/hit-hammer-1.wav` | 僅 `269ms` 且 RMS 高達 `-11.3dB`（比 `hit-hammer-2..4` 的 `450ms`、`-14.3dB` 響 3dB 又乾短），連段音量會跳針。 | 降增益 ~2.8dB 並補石質微共鳴尾韻，或換成與 2～4 同結構的變體。 |
| `assets/sfx58/dash-3.wav` | 開頭多出尖銳「啪」爆點，與 `dash-1`、`dash-2` 平順的疾風布料聲不搭。 | 削平起音瞬態或重做平順風聲變體。 |
| `assets/sfx58/door-1.wav` | 生鏽門軸聲偏詭異低吟、起音緩慢且 RMS 偏低（`-21.1dB`），點擊開房／切教材時回饋遲鈍。 | 重做或重剪：前 40ms 給明確門栓「喀嗒」瞬態＋沉穩石木門開合，壓在 650–800ms、RMS 拉至 `-17dB`。 |
| `assets/sfx58/land-hard-2.wav`<br>`assets/sfx58/hit-claw-2.wav`<br>`assets/sfx58/light-2.wav` | 假變體：與各自 `-1` 檔波形相關度分別高達 `0.9997`、`0.9943`、`0.9936`，實聽完全同一聲，失去防膩效果。 | 各重做一版不同質感／泛音的真變體。 |
| `assets/sfx58/jump-1..3.wav` | 音色本身自然耐聽，但 RMS 僅 `-23.8`～`-24.6dB`（再乘 `gain 0.6` 與 `SFX_LEVEL 0.5`），上配樂後在手機喇叭會直接消失。 | 保留原檔音色，整體拉升 `+4.5dB` 至 RMS 約 `-19.5dB`。 |

*(註：`assets/sfx59/stars-1.wav` 開頭有 `25ms` 微靜音，建議裁至 `<8ms` 讓施放更跟手；另兩組合成音 [game.js:595-613](../game.js:595-613) 的 `reveal` 陽春電子大三和弦過度濫用、`heal` 兩音正弦太塑膠，均列入 B 項以實錄／取樣新檔替換。)*

### 3. 合格音檔（共 48 檔，一行帶過）

- **魔法系列（sfx59）**：`cast-bolt-1..4`、`cast-heavy-1..2`、`hit-magic-1..4`、`hit-magic-heavy-1..2`、`stars-1` — 晶透有哥德奇幻層次，全組表現最佳。
- **武器揮擊與命中（sfx58）**：`swing-hammer-1,2,4`、`swing-wrench-1..3`、`throw-wrench-1..2`、`hit-hammer-2..4`、`hit-wrench-1..4`、`hit-claw-1,3`、`light-1,3`、`guard-1..3` — 材質區辨清楚、打擊回饋紮實。
- **移動與大招（sfx58）**：`dash-1,2`、`land-1..3`、`land-hard-1`、`quake-1`、`boom-1`、`crash-1`、`bat-1`（變身合格；當蝙蝠普攻略溫和） — 質感與權重均達標。

---

## B. 情境對照表與新音效規格（上限 24 個，依重要性排序）

### 1. 現況錯置與缺音總覽（對照呼叫位置）

| 類別 | 畫面實際事件（程式位置） | 目前播什麼 | 問題診斷 | 應改用事件 |
|---|---|---|---|---|
| **守衛出招預警** | 5 位守衛起手 `begin()` ([quest.js:1026](../quest.js:1026))、地圖冊書頁折返閃白 ([quest-foes.js:357](../quest-foes.js:357))、墨影筆槍鎖定 ([quest-foes.js:582](../quest-foes.js:582))、信使起手 `startAttack()` ([boss.js:320](../boss.js:320))、4 菁英怪預警 ([level.js:158](../level.js:158)) | `reveal`（開獎大三和弦！）／菁英怪無聲 | **最嚴重認知衝突**：敵人要攻擊卻播歡樂領獎音，學生無法憑聽覺反射閃躲。 | `foe-warn` |
| **守衛五位招式** | **城門守衛**：俯衝 `dive` ([quest-foes.js:18,25](../quest-foes.js:18))、衝撞 `charge` (`:50,58`)、震波 `slam` (`:84`) | `dash` + `land-hard` | 城門石像重物墜地／衝撞播 `dash`+`land-hard` 基本合理；唯獨**石像破底座覺醒** (`quest.js:986,990`) 與**五位守衛半血吼叫** (`quest.js:1046`) 都播 `land-hard` / `kill`，毫無威壓感。 | 半血／覺醒改 `foe-roar`；其餘維持 `dash`/`land-hard` |
| **守衛五位招式** | **偷信鬼**：連環飛信 `letters` (`:171`)、信雨 `letterRain` (`:209,226`)、撲搶 `pounce` (`:254,262`) | 全播 `dash` + `land-hard` | 紙信飛射聽起來像玩家衝刺風聲，缺乏紙張翻飛辨識度。 | 飛信與信雨起手改 `foe-paper`；撲搶落地維持 `land-hard` |
| **守衛五位招式** | **地圖冊**：墨柱 `inkPillars` (`:300`)、迴旋書頁 `pageBoomerang` (`:341,357,360`)、翻頁衝 `pageRush` (`:387,395`) | 墨柱播 `land-hard`；書頁播 `dash`+`reveal`+`dash`；翻頁衝播 `dash`+`land-hard` | 液態墨柱噴湧竟是砸石頭聲；書頁折返竟然播開獎 `reveal`。 | 墨柱改 `foe-ink`；書頁去回與翻頁衝起手改 `foe-paper`，折返改 `foe-warn` |
| **守衛五位招式** | **骨頭總管**：天降大印 `stampDrop` (`:439,453`)、飛骨 `boneThrow` (`:478,484`)、拖劍突進 `swordDash` (`:530,538,550,561`) | 全播 `dash` + `land` / `land-hard` | 巨大印章砸下像普通重落地；飛骨與重劍橫掃全是 `dash` 風聲，沒有骨響與劍鳴。 | 大印砸落改 `prop-stamp`（降 pitch 0.75）；飛骨與重劍橫掃改 `foe-blade` |
| **守衛五位招式** | **墨影**：筆槍雨 `quillRain` (`:582,612`)、大字墨浪 `inkWave` (`:629,636`)、失控符文 `rogueRune` (`:688`) | 筆槍鎖定播 `reveal`＋插地播 `land`；墨浪播 `dash`；符文大爆播 `boom` | 筆槍鎖定播開獎音；墨浪推湧播風聲。符文大爆用 `boom` 合格。 | 筆槍鎖定改 `foe-warn`、插地改 `foe-blade`（高 pitch 1.25）；墨浪改 `foe-ink` |
| **長廊菁英怪** | 疾衝小鬼衝刺 (`level.js:194`)、咒彈魔書射咒彈 (`:222`)、重甲骷髏重斬 (`:187`)、打斷 `breakElite` (`:132`) | 衝刺與咒彈**無聲**；重斬播 `land-hard`；打斷**無聲** | 攻擊出手沒聲音、重擊打斷沒爽感回饋。 | 咒彈 `foe-spell`、重斬 `foe-blade`、打斷 `shield-break`、衝刺 `dash` |
| **信使 Boss** | 投咒卷／貼地赤焰 (`boss.js:394`)、突進起步 (`:376`)、破盾 `shatter` (`:295`)、階段重創 `complete` (`:775`→`game.js:1460`)、答題對／錯 (`boss.js:637,647,725,733,761`)、封印終章三燈 (`:202`) | 出手、突進、破盾、答題對錯全**無聲**；階段重創竟播 `light` 小叮聲！ | 最終戰高潮嚴重漏氣：破盾與 -30/-40 重創幾乎無聲。 | 出手 `foe-spell`、突進 `dash`、破盾 `shield-break`、重創 `boss-heavy`、答對 `quiz-ok`、答錯 `quiz-wrong`、三燈 `prop-bell`、終章 `stage-clear` |
| **機關與點線索** | 20 個機關 ([quest.js:764-886](../quest.js:764-886))＋火盆竄火 (`:935`)＋長廊撿線索信 (`game.js:3861`) | 亂借 `reveal`/`dash`/`heal`/`hurt`/`jump`/`land`（例：水鏡與送信筒播 `dash`、冒牌招牌與紅印台播 `hurt`、火盆播 `dash`） | 玩家敲機關聽到挨打聲或跳躍聲，故事沉浸感破碎。 | 鐘/櫃台鈴 `prop-bell`；寫信台/名冊/羽毛筆/符文信 `foe-paper`；四色印台 `prop-stamp`（再疊 `quiz-ok`/`prop-spark`/`quiz-wrong`）；火盆/水鏡/石油燈/路標/拓本 `prop-spark`；撐爆石板 `crash` |
| **答對／答錯** | 關卡答題選卡 (`QuestUi.quiz`)、單頁答對 (`quest.js:940,947`)、全過 (`:961`)、答錯 (`:953`)、老師揭曉答案 (`game.js:760`) | 選卡**無聲**；答對全過播 `reveal`；答錯播 `hurt`（挨拳頭！） | 國中生答錯不扣血卻聽到挨重拳，心理壓力與課堂口號衝突。 | 選卡 `ui-click`、單題答對 `quiz-ok`、全過 `stage-clear`、答錯 `quiz-wrong` |
| **拿裝備／升級** | 掉裝 (`gear.js:348`)、撿裝 (`:366`)、換裝 (`game.js:1340`)、鍛造 (`:1343`)、月光碎片 (`:3806`)、主角升級 (`level.js:71`)、遺物解鎖／升階 (`game.js:148,1093`)、知識之力 (`:3853`) | **全部 8 種事件共用同一個陽春 `reveal`！** | 撿裝、換裝、升級、解鎖遺物完全沒區辨，失去成長驚喜感。 | 掉／撿裝與碎片 `loot-get`；換裝／鍛造 `gear-equip`；升級／遺物／知識之力 `level-up` |
| **撿愛心** | 觸碰愛心回血 ([game.js:3572](../game.js:3572)) | 合成雙音 `heal` | 塑膠感重，缺乏治癒感。 | `heart-heal` |
| **NPC／選單／存檔／門／倒下** | NPC 對話 (`QuestUi.say/next`)、選單分頁按鈕 (`openTools`/`openRoomPanel`)、存讀檔 (`slots.js:72,81`)、鎖門 (`lockedMsg`)、主角倒下與重生 (`game.js:7326-7356`)、守衛勝利瓦解 1 秒空窗 (`quest.js:1098`)、職技按住格擋／蓄力起步 (`game.js:4067`) | **全部無聲**（僅格擋起步誤播 `dash`） | 關鍵系統操作與生死轉折完全失聲。 | `npc-talk`、`ui-click`、`save-chime`、`door-locked`、`hero-down`、`hero-revive`、`boss-heavy`（瓦解） |

---

### 2. 新音效清單（共 24 個，依優先度排序，可直接投入文字轉音效模型）

> 音量基準：`0 dB` 對齊現有主力武器命中音（`hit-hammer-2..4` / `hit-wrench` / `hit-magic`，約 `-14.5 dBFS RMS`、`-3 dBFS Peak`）。所有檔採 32kHz 或 44.1kHz mono WAV、起音延遲 `<10ms`、尾端自然衰減歸零無爆音。

| # | 事件名 | 對應與共用情境 | 文字轉音效英文 Prompt（可直接貼用） | 建議長度 | 相對音量 |
|---|---|---|---|---|---|
| 1 | `foe-warn` | 5 守衛＋信使＋菁英怪出招預警、書頁折返閃白、筆槍鎖定 | `Dark gothic castle enemy attack telegraph chime, sharp metallic bronze sting rising slightly in pitch with eerie hollow resonance, crisp urgent warning cue, no voice, dry studio` | 260–340 ms | `-1 dB` |
| 2 | `quiz-wrong` | 關卡與 Boss 答錯、冒牌招牌、紅印台機器故障 | `Gentle wooden marimba and muted harp low minor second two-note descending nudge, soft friendly wrong-answer feedback for a fantasy puzzle game, warm non-harsh tone, no buzzer` | 320–420 ms | `-3 dB` |
| 3 | `quiz-ok` | 關卡單頁答對、Boss 單題答對、老師揭曉答案、綠印台 | `Bright crystalline celesta and plucked harp ascending major fifth sparkle chime, clean positive puzzle correct answer sound in a gothic fantasy castle, crisp short decay` | 360–460 ms | `-2 dB` |
| 4 | `stage-clear` | 關卡考驗全通、城門／房間點亮、Boss 封印完成 | `Triumphant gothic fantasy victory fanfare chord, warm harp arpeggio resolving into resonant cathedral bell and bright string swell, uplifting magical restoration chime` | 1400–1800 ms | `+0 dB` |
| 5 | `shield-break` | 信使護盾破裂、菁英怪「打斷！」 | `Magical crystal barrier shattering explosively, crisp glass and arcane energy burst cracking apart with shimmering high-frequency fragments scattering, impactful game SFX` | 550–700 ms | `+1 dB` |
| 6 | `boss-heavy` | 信使階段重創（-30/-40）、守衛擊敗崩解 | `Massive heroic radiant smite impact on a boss, deep resonant cathedral gong thump layered with golden arcane shockwave roar and crumbling stone, dramatic fantasy finisher` | 900–1200 ms | `+2 dB` |
| 7 | `hero-down` | 主角血量歸零倒下、關卡戰敗 | `Soft melancholic hero defeat sound, muted low cello and harp descending three-note sigh with gentle cloth collapse thud, dignified non-harsh game over cue` | 850–1100 ms | `-2 dB` |
| 8 | `level-up` | 主角升級、遺物解鎖／升階、獲得知識之力 | `Magical fantasy level up chime, sparkling harp glissando rising into warm golden bell harmony with subtle airy shimmer, rewarding heroic progression cue` | 900–1200 ms | `+0 dB` |
| 9 | `loot-get` | 掉裝（pitch `0.9`）、撿裝／月光碎片／線索信（pitch `1.1`） | `Crisp treasure pickup sparkle, delicate metallic coin and gemstone chime with bright fairy dust shimmer, clean fantasy RPG item acquire sound` | 380–500 ms | `-2 dB` |
| 10 | `gear-equip` | 換裝、鍛造裝備完成（鍛造可疊輕金屬敲擊或 pitch `0.9`） | `Satisfying fantasy gear equip sound, crisp leather strap buckle click paired with firm forged iron armor clink, clean tactile inventory feedback` | 260–340 ms | `-3 dB` |
| 11 | `heart-heal` | 撿愛心回復生命（取代合成 `heal`） | `Warm magical healing chime, gentle rising harp and soft glass bell chord with soothing airy shimmer, restorative fantasy RPG health pickup sound` | 480–620 ms | `-2 dB` |
| 12 | `foe-roar` | 5 位守衛半血動真格、石像守衛破底座覺醒 | `Gothic castle guardian awakening roar, deep resonant stone and spectral low horn growl with swirling dark energy rumble, menacing boss phase transition, not cartoonish` | 750–950 ms | `+1 dB` |
| 13 | `foe-paper` | 偷信鬼飛信／信雨、地圖冊書頁／翻頁衝、羽毛筆、名冊翻頁、寫信台 | `Fast crisp parchment paper whipping and fluttering sharply through air, snapping envelope swoosh with dry fluttering pages, clean foley for fantasy paper magic` | 260–360 ms | `-2 dB` |
| 14 | `foe-ink` | 地圖冊墨柱噴湧、墨影大字墨浪 | `Thick dark magical ink erupting and surging like a heavy viscous liquid wave, wet bassy splash layered with eerie shadowy whoosh, gothic ink spell SFX` | 450–600 ms | `-1 dB` |
| 15 | `foe-spell` | 信使投咒卷／貼地赤焰、菁英魔書射咒彈 | `Dark arcane fire scroll projectile launch, sharp crackling ember swoosh mixed with eerie purple magic whoosh, crisp hostile spell cast SFX` | 320–420 ms | `-1 dB` |
| 16 | `foe-blade` | 骨頭總管拖劍橫掃／飛骨、重甲骷髏重斬、墨影筆槍插地（pitch `1.25`） | `Heavy gothic steel greatsword sweeping fiercely through air with sharp metallic ring and low bone-chilling whoosh, decisive enemy weapon slash` | 320–420 ms | `+0 dB` |
| 17 | `prop-bell` | 自鳴鐘、遠方櫃台金鈴、信使封印三燈依序點亮 | `Clear antique brass desk bell and gothic clockwork chime, bright resonant single ding with warm metallic sustain, crisp castle prop interaction` | 600–850 ms | `-3 dB` |
| 18 | `prop-stamp` | 分揀室四色印泥台（原 pitch）、骨頭總管天降大印（pitch `0.75`） | `Heavy wooden office seal slamming decisively onto thick parchment desk, solid dense wood thud with crisp ink-pad suction snap, tactile stamp press foley` | 240–340 ms | `-2 dB`（大印 `+1 dB`） |
| 19 | `prop-spark` | 火盆竄火、石油燈點亮、傳訊水鏡、驛馬路標、符文拓本、職技格擋／蓄力起勢 | `Subtle magical castle contraption activating, soft warm ember ignition whoosh paired with tiny crystalline chime, clean interactive prop cue` | 320–420 ms | `-4 dB` |
| 20 | `npc-talk` | 5 位守門 NPC 與守衛對話開啟與翻頁（可微調 pitch `0.95–1.05`） | `Soft quiet parchment page turn paired with delicate wooden quill tap, minimal unobtrusive RPG dialogue advance tick, warm low-volume UI foley` | 90–140 ms | `-9 dB` |
| 21 | `ui-click` | 選單開關、分頁切換、標題按鈕、考驗選卡、Boss 提示 | `Tactile subtle wooden button click with faint antique brass mechanism tick, clean refined gothic castle UI selection sound, crisp and non-fatiguing` | 70–110 ms | `-7 dB` |
| 22 | `save-chime` | 手動存檔成功、讀取紀錄成功 | `Warm antique music box and soft harp two-note reassuring cadence with gentle quill scratch, calm cozy game progress saved chime` | 550–700 ms | `-4 dB` |
| 23 | `door-locked` | 嘗試進入未解鎖房間（`lockedMsg`） | `Heavy iron door latch rattling firmly against locked wooden castle gate, short muffled double clunk, clear locked-door feedback` | 240–320 ms | `-4 dB` |
| 24 | `hero-revive` | 倒下後於原地／城門口重生光柱 | `Gentle uplifting golden light beam rising softly, airy choir-like shimmer and warm harp chord, comforting hero respawn sound` | 650–850 ms | `-3 dB` |

---

## C. 配樂規格（「一問一答」協奏曲系統）

### 1. 主題動機架構（給你自寫主旋律用）

- **母調性**：**D Dorian（D–E–F–G–A–B–C）為主，戰鬥切 D Harmonic Minor（升 C#）增強張力，過關轉 D Major（升 F#）解開宿命**。D 調核心音落在 293–880Hz，手機與 iPad 喇叭清晰度最高。
- **「問句（雲城，Call）」**：4～5 音上行核心動機，**停在屬音 A 或九音 E（半終止，懸而未決）**；編曲上置於**近場乾聲**（大鍵琴／魯特琴／鐘琴／中提琴）。
- **「答句（遠方，Response）」**：同節奏型或倒影下行回到主音 D（完全終止）；編曲上置於**遠場殘響**（長 Hall Reverb 1.6s、高頻略滾降，用長笛／單簧管／雙簧管或弦樂群回應）。
- **敘事貫穿**：探索與斷線房間裡，問句播完後「原本該由遠方回答的 2 小節」故意留空，只剩微風或低音長音——讓學生在無意識間聽出「信送出去了，但沒人回」；直到打贏守衛／完成封印，才迎來完整且溫暖的大調回答。

### 2. 八大情境配樂規格表

> 相對音量基準：SFX 主力命中約 `-14 LUFS`（瞬間峰值 `-3 dBFS`）；以下配樂目標值為整合響度（Integrated LUFS）與相對 SFX 的平均落差。所有循環曲（除了「倒下」與「過關」可做 Stinger）皆採**無縫自然尾韻回接（Tail wrapped to bar 1）**。

| 情境 | 情緒 | 速度／拍號 | 調性 | 主奏樂器（問／答） | 伴奏樂器 | 循環長度 | 該避開什麼 | 相對音量 |
|---|---|---|---|---|---|---|---|---|
| **1. 標題畫面** | 月夜奇幻、帶一點失落與啟程期待；「先有問答，後斷訊留問」 | 82–86 BPM<br>3/4（華爾滋呼吸感） | D Dorian（結尾懸停 A 屬音） | 問：鋼片琴／大鍵琴<br>答：遠景長笛＋柔弦樂（第二遍答句漸隱消失） | 豎琴分解和弦、大提琴長音、極輕風聲鋪底 | 64–75 秒（28–32 小節） | 避開厚重史詩銅管與大鼓；不要讓前 3 秒太小聲像沒聲音 | `-22 LUFS`（比 SFX 低 8 dB） |
| **2. 探索（門與走廊）** | 哥德城堡漫步、好奇但不恐怖；**只剩問句、遠方無答** | 104–110 BPM<br>4/4 | D Dorian | 問：魯特琴／古典吉他＋偶爾中提琴<br>答：空白（僅留遠方微弱豎琴殘響） | 弦樂撥奏（Pizzicato）步行節奏、低音大提琴溫柔支撐、輕手鼓／鈴鼓微點 | 85–105 秒（36–48 小節） | 避開 16 分音符密集尖銳大鍵琴獨奏（聽 10 分鐘會極煩）、避開恐怖片式不協和音 | `-23 LUFS`（比 SFX 低 9 dB） |
| **3. 關卡找線索** | 推理解謎、輕巧專注、機關林立的工坊感 | 96–102 BPM<br>4/4（微搖擺／鐘錶感） | A Minor（與探索五度相鄰，進出無縫） | 問：木琴／撥弦小提琴短句<br>答：留白或輕單簧管半句停頓 | 輕柔鐘錶滴答打擊（Woodblock 切低高頻）、馬林巴木琴低音、弱音大提琴 | 75–90 秒（32–36 小節） | 避開高頻金屬鐘聲連敲（會和線索提示音、機關音效互撞） | `-24 LUFS`（比 SFX 低 10 dB） |
| **4. 守衛出題（專心想）** | 沉靜、清明、像書房沙漏滴答；**讓腦袋能讀字與邏輯推理** | 76–82 BPM<br>4/4 | D Minor / A Aeolian（極簡開放五度） | **無連續主旋律**；每 4 小節僅以極輕豎琴／電鋼琴點出 2–3 音「問句影子」 | 溫暖低通弦樂鋪底（Pad）、極弱低音撥弦脈動 | 60–75 秒（20–24 小節） | **嚴禁**切分鼓點、銅管、人聲合唱、4kHz 以上亮音、突然強弱爆衝 | `-28 LUFS`（比 SFX 低 14 dB；進題 400ms 淡入） |
| **5. 守衛對戰** | 緊湊交鋒、熱血但不暴躁；「問句加速成頑固節奏，守衛低音逼問」 | 132–138 BPM<br>4/4 | D Harmonic Minor | 問：弦樂斷奏（Spiccato）＋大鍵琴節奏句<br>答：低音大提琴／圓號短促反擊 | 定音鼓、框架鼓、中低頻弦樂 Ostinato（八分音符穩定推進） | 60–72 秒（32–40 小節） | 避開電吉他重破音或 EDM 大底鼓（會毀掉哥德統一感並吞掉重擊音效） | `-20 LUFS`（比 SFX 低 6 dB） |
| **6. 信使 Boss** | 協奏曲終局高潮、高速對位追逐；**失控的「一問一答」** | 144–152 BPM<br>4/4（可夾 2 小節 6/8 轉折） | D Minor → G Minor 轉調段落 | 問：獨奏小提琴＋大鍵琴<br>答：教堂管風琴（收斂高頻）＋雙簧管追逐對位 | 完整室內弦樂團短弓、定音鼓＋軍鼓輪奏（避開爆裂大鈸） | 75–95 秒（48–56 小節；另做「安全答題」抽鼓低通版） | 避開管風琴全音栓轟鳴塞滿全頻段（會完全蓋住 `foe-warn` 與咒卷聲） | `-19 LUFS`（破盾進答題時 400ms 壓回 `-27 LUFS`＋LPF 2kHz） |
| **7. 過關** | 豁然開朗、雲霧散去；**終於收到遠方的回答！** | 108–112 BPM<br>4/4 | **D Major**（從 D Minor 豁然轉大調） | 問：豎琴＋鐘琴奏出熟悉問句<br>答：明亮弦樂群＋長笛以大調完整作答 | 溫暖法國號長音、豎琴琶音、輕快鈴鼓 | 主體 8–10 秒結算短曲（若停留結算面板可接 24 秒舒緩尾段循環） | 避開過度浮誇軍樂隊進行曲，保持「城門重亮、信路接通」的澄澈感動 | `-19 LUFS`（結算尾段循環降至 `-24 LUFS`） |
| **8. 倒下** | 溫和惋惜、馬上能站起來（「不扣分」的課堂安全感） | 72 BPM（自由拍漸慢） | D Minor（停在五度或小六和弦，不陰森） | 獨奏大提琴／豎琴奏「問句前 3 音下行休止」 | 極輕弦樂弱音長音 | 3.5–4.5 秒單次 Stinger（不循環） | 避開嘲諷式滑音、喪鐘、驚悚低音重擊（別嚇到或挫敗國中生） | `-22 LUFS` |

### 3. 好聽、有記憶點、又不搶戲的 4 個實作心法

1. **頻段避讓（讓音樂與音效各住一層樓）**
   - **80–100Hz 以下高通濾波（HPF）**：清出下盤空間給重錘、地裂與落地聲，並防止筆電／手機小喇叭破音。
   - **2.5–5.5kHz 輕切 `-2.5`～`-3 dB`（寬 Q=1.0）**：這個「人耳最敏感區」留給 `foe-warn`、金屬揮擊、魔法晶碎與答題回饋；配樂的主體甜美度放在 `250Hz–2kHz` 就能既溫暖好聽又不打架。
2. **旋律密度與「留白呼吸」**
   - 嚴格採用 **40–50% 旋律佔空比**：2 小節說完「問句」，後 2 小節讓伴奏律動接手或只留遠景回音。每段循環採 **A（主問句）→ B（變奏展開）→ C（純律動降溫 8 小節）** 結構，才有記憶點而不會像電子賀卡一路叫到底。
   - **使用 ACE-Step 1.5 編曲守則**：務必先餵入你自己寫好的單音／雙聲部乾淨動機（取樣樂器渲染），並在 Prompt 明確限定「**4–6 件室內樂編制（Chamber Baroque / Gothic Acoustic）**、無主唱、中等動態、留白空間」；避免讓 AI 吐出「全頻段塞滿的好萊塢大交響音牆」，那種配樂聽 3 分鐘就會疲勞且絕對搶戲。
3. **出題／對話時的動態閃避（Ducking）**
   - 進 `QuestUi.mode === "quiz"` 或 `bossFight.answering`：用 WebAudio `GainNode` 400ms 平滑降至 `-7 dB` 並掛 `BiquadFilter(lowpass, 2000Hz)`（或直接交叉淡入「守衛出題」極簡軌）。
   - 進 `QuestUi.mode === "say"`（NPC 對話）：音量平滑微降 `-3 dB`，保留氣氛但不干擾閱讀。
   - 答完回到戰場：300ms 回復原音量與頻寬，學生立刻進入戰鬥專注狀態。
4. **連聽 20 分鐘不膩＋手機喇叭通關秘訣**
   - 探索與找線索循環絕不短於 **75 秒**；**禁用持續 4kHz 以上的高頻叮噹／三角鐵連敲**（超過 5 分鐘必聽覺疲勞）。
   - **Mono 單聲道相容**：輸出前必按 Mono 鍵試聽，確認「問句」與「答句」沒有因立體聲殘響相消而蒸發；低音大提琴要保留 `180–350Hz` 泛音，手機喇叭才聽得到穩固的低音線。

---

## D. 最終驗收評分表與及格線

每件成品（每首配樂、每組音效分類）依以下 7 維度採 **1～5 分制** 實聽評分；採 **100 分加權制**。

| 維度 | 權重（配樂／音效） | 5 分（優秀） | 3 分（及格底線） | 1 分（淘汰） |
|---|---|---|---|---|
| **1. 情境相符** | 15% / 30% | 閉眼只聽聲音就能精準說出畫面動作／所在關卡；敵我、對錯一目了然 | 方向大致對，無明顯違和，但質感略通用 | 明顯錯置（如霧像怪吼、出招像開獎、答錯像挨拳） |
| **2. 好聽** | 20% / 15% | 音色乾淨細膩、起收自然、和聲與瞬態有質感，無廉價塑膠／AI 雜訊 | 乾淨無破綻、沒有刺耳共振，達商業獨立遊戲基本面 | 乾扁電子音、AI 金屬塗抹感重、起音爆音或生硬截斷 |
| **3. 特色** | 15% / 10% | 「一問一答」動機辨識度高、哥德奇幻氣質一致且原創無抄襲感；聽兩遍就哼得出 | 有風格輪廓，雖不驚豔但與整體城堡世界觀一致 | 罐頭免費素材感、風格割裂（如混進科幻雷射）或高度雷同既有知名作品 |
| **4. 不搶戲** | 15% / 15% | 實機配樂＋連打 SFX＋出題讀字三者層次分明；出題時完全能專心想 | 偶爾些微遮蔽但靠音量微調可解，不影響判斷 | 配樂吞掉預警／打擊音，或出題時吵雜分心、UI 音過亮搶焦點 |
| **5. 循環接縫** | 15% / —（音效改計「**觸發與變體一致**」15%） | 循環過接點閉眼連聽 3 輪完全察覺不到接縫；音效起音 `<10ms`、同組變體響度一致且真有差異 | 接縫僅極細微呼吸變化無喀噠聲；變體差異略小但不跳針 | 明顯喀噠聲／停頓／殘響截斷；前置靜音 `>25ms` 或假重複變體 |
| **6. 耐聽（20 分鐘）** | 10% / 5% | 單曲連播 20 分鐘或高頻動作（跳／揮／點卡）連按 50 次仍舒適不煩 | 聽 15–20 分鐘略感重複，但不致於想按靜音 | 聽不到 5 分鐘就刺耳疲勞、洗腦煩躁，逼學生關聲音 |
| **7. 手機喇叭** | 10% / 10% | 以手機／iPad 外放 60% 音量＋單聲道測試：主旋律與低音輪廓清楚、預警可辨、全場零破音 | 細節略縮水但核心旋律與互動提示仍清楚無破音 | 聲音發糊消失、中低頻消失只剩雜訊、高頻刺耳或喇叭破音 |

### 及格線與一票否決（Blocker）

- **總分及格線**：加權總分 **≥ 80 分**（滿分 100），且**任一單項不得低於 3 分**。
- **核心項硬門檻**：
  - 配樂：**「情境相符」「不搶戲」「循環接縫」三項均須 ≥ 4 分**。
  - 音效：**「情境相符」「觸發與變體一致」兩項均須 ≥ 4 分**。
- **一票否決紅線（觸犯任一條直接退回重做）**：
  1. 任何 True Peak 超過 `-0.5 dBTP` 造成削波爆音，或實機連打疊音壓爆限幅器。
  2. 配樂循環點出現喀噠聲（Click/Pop）、明顯節拍頓挫或尾韻硬切。
  3. 動作音效起音延遲 `> 20ms`，或同組隨機變體 RMS 落差 `> 3 dB`／近重複複製檔。
  4. 「守衛出題」或「Boss 安全答題」時，實測唸一段題目會被配樂主旋律或高頻打斷分心。
  5. 手機外放或 Mono 縮混後，主旋律／核心提示音消失或明顯失真。
  6. 主旋律動機與既有知名哥德遊戲／動漫配樂有可辨識的連續雷同樂句。
