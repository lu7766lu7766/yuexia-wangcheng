/* 課堂互動單元：城門、信使大廳、地圖室（pro-01～03）的動手操作。 */
"use strict";
const LessonRoomsA = ({ makeEl, createFeedbackBox, renderRewardStep, esc, parseUrlParts }) => {

  /* --- pro-01 城門：誰在向遠方要東西 --- */
  function buildPro01(room) {
    const sortItems = [
      { id: "video", label: "看線上影片", icon: "🎬", target: "remote", why: "影片檔太大，平常住在遠方影音伺服器裡，需要上網抓下來播。" },
      { id: "weather", label: "查今天天氣", icon: "🌤️", target: "remote", why: "天氣每秒都在變，手機必須連網向氣象伺服器要最新資料。" },
      { id: "chat", label: "傳即時訊息", icon: "💬", target: "remote", why: "訊息要透過遠方伺服器轉交給朋友的裝置。" },
      { id: "calc", label: "離線計算機", icon: "🧮", target: "local", why: "加減乘除只要手機裡的處理器算就好，完全不必上網！" },
      { id: "torch", label: "手電筒", icon: "🔦", target: "local", why: "直接開關手機自己的閃光燈硬體，不用向遠方要任何資料。" },
      { id: "photo", label: "已下載照片", icon: "🖼️", target: "local", why: "已經存在手機相簿裡了，飛航模式也能隨時打開看。" }
    ];
    const pairs = [
      { id: "map", app: "地圖 App", icon: "🗺️", need: "即時路線", why: "地圖需要向遠方要「即時路線」與路況。" },
      { id: "media", app: "影音 App", icon: "📺", need: "影片檔案", why: "影音 App 要向遠方伺服器領取「影片檔案」串流。" },
      { id: "msg", app: "通訊 App", icon: "✉️", need: "新留言", why: "通訊 App 要向遠方伺服器詢問有沒有「新留言」。" }
    ];

    return {
      renderStep(step, container, ctx) {
        if (step === 0) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-story", room.story));
          const row = makeEl("div", "ls-compare-grid");
          const c1 = makeEl("button", "ls-choice-card");
          c1.type = "button";
          c1.innerHTML = `<div class="ls-big-ico">🧮</div><b>離線計算機</b><span>拔掉網路也能用</span>`;
          const c2 = makeEl("button", "ls-choice-card");
          c2.type = "button";
          c2.innerHTML = `<div class="ls-big-ico">🌤️</div><b>查今天天氣</b><span>得上網問遠方伺服器</span>`;
          row.append(c1, c2);
          wrap.appendChild(makeEl("p", "ls-q", "猜猜看：斷線之夜時，哪一個依然能打開使用？"));
          const fb = createFeedbackBox(room.progressiveHints, on => wrap.classList.toggle("ls-hint-glow", on));
          fb.info("點一張卡片試試看！");
          wrap.appendChild(fb.el);
          wrap.appendChild(row);
          c1.onclick = () => {
            c1.classList.add("is-correct");
            c2.classList.remove("is-correct");
            fb.ok("答對了！計算機靠自己運算就能用；查天氣與看影片才要向遠方伺服器要資料。");
            ctx.markReady(0);
          };
          c2.onclick = () => {
            c2.classList.add("is-wrong");
            setTimeout(() => c2.classList.remove("is-wrong"), 450);
            fb.wrong("天氣資料住在遠方伺服器，斷線就拿不到最新預報！試試看另一張。");
          };
          // 保留教師投影「揭曉」按鈕以相容課堂帶領與既有回歸測試
          wrap.appendChild(ctx.teacherRevealBlock());
          container.appendChild(wrap);
          return;
        }
        if (step === 1) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "點一張卡片，再點「本機自己算」或「向遠方要資料」分類！"));
          const fb = createFeedbackBox(room.progressiveHints, on => wrap.classList.toggle("ls-hint-glow", on));
          const placed = new Map();
          let selected = null;
          const pool = makeEl("div", "ls-chip-pool");
          const buckets = makeEl("div", "ls-bucket-grid");
          const bLocal = makeBucket("local", "📱 本機自己算", "沒網路也能用");
          const bRemote = makeBucket("remote", "🌐 向遠方要資料", "要連網問伺服器");
          function makeBucket(key, title, sub) {
            const b = makeEl("button", "ls-bucket");
            b.type = "button";
            b.dataset.bucket = key;
            b.appendChild(makeEl("b", "", title));
            b.appendChild(makeEl("span", "ls-bucket-sub", sub));
            const list = makeEl("div", "ls-bucket-items");
            b.appendChild(list);
            b.onclick = () => {
              if (!selected) {
                fb.info("先點上方一張卡片，再點這個籃子放入！");
                return;
              }
              const item = sortItems.find(x => x.id === selected);
              if (item.target === key) {
                placed.set(item.id, key);
                selected = null;
                render();
                fb.ok(`「${item.label}」分對了！${item.why}`);
                if (placed.size === sortItems.length) {
                  fb.ok("太棒了！6 張卡片全部歸類正確，可以去點亮城門火炬了。");
                  ctx.markReady(1);
                }
              } else {
                const wrongHint = key === "remote"
                  ? `「${item.label}」不需要連網！${item.why}`
                  : `「${item.label}」只靠手機拿不到最新內容！${item.why}`;
                fb.wrong(wrongHint);
              }
            };
            return { el: b, list };
          }
          function render() {
            pool.textContent = "";
            bLocal.list.textContent = "";
            bRemote.list.textContent = "";
            sortItems.forEach(item => {
              const p = placed.get(item.id);
              if (p) {
                const tag = makeEl("span", "ls-placed-chip", `${item.icon} ${item.label}`);
                (p === "local" ? bLocal.list : bRemote.list).appendChild(tag);
              } else {
                const btn = makeEl("button", "ls-card-btn" + (selected === item.id ? " is-selected" : ""), `${item.icon} ${item.label}`);
                btn.type = "button";
                btn.dataset.item = item.id;
                btn.onclick = () => { selected = item.id; render(); fb.info(`已選「${item.label}」，請點下方對應的籃子！`); };
                pool.appendChild(btn);
              }
            });
          }
          buckets.append(bLocal.el, bRemote.el);
          wrap.append(fb.el, pool, buckets);
          render();
          container.appendChild(wrap);
          return;
        }
        if (step === 2) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "點 App 卡片，再點它向遠方要的東西，點亮 3 支城門火炬！"));
          const torches = makeEl("div", "ls-torch-row");
          const torchEls = [0, 1, 2].map(i => {
            const t = makeEl("div", "ls-torch", "🔥");
            t.appendChild(makeEl("span", "", `火炬 ${i + 1}`));
            torches.appendChild(t);
            return t;
          });
          const fb = createFeedbackBox({
            where: "看 App 平常畫面上顯示的是路線、影片，還是朋友的文字？",
            how: "把 App 與它最主要從伺服器拿回來的「資料種類」連在一起。",
            example: "另一個例子：「天氣 App」向遠方要「氣溫與降雨機率」。"
          }, on => wrap.classList.toggle("ls-hint-glow", on));
          const done = new Set();
          let selApp = null;
          const grid = makeEl("div", "ls-match-grid");
          const leftCol = makeEl("div", "ls-match-col");
          const rightCol = makeEl("div", "ls-match-col");
          const shuffled = [pairs[2], pairs[0], pairs[1]];
          function render() {
            leftCol.textContent = "";
            rightCol.textContent = "";
            torchEls.forEach((t, i) => t.classList.toggle("is-lit", i < done.size));
            pairs.forEach(p => {
              const b = makeEl("button", "ls-card-btn" + (selApp === p.id ? " is-selected" : "") + (done.has(p.id) ? " is-done" : ""), `${p.icon} ${p.app}`);
              b.type = "button";
              b.dataset.app = p.id;
              b.disabled = done.has(p.id);
              b.onclick = () => { selApp = p.id; render(); fb.info(`已選「${p.app}」，請點右邊它要的東西！`); };
              leftCol.appendChild(b);
            });
            shuffled.forEach(n => {
              const b = makeEl("button", "ls-target-btn" + (done.has(n.id) ? " is-done" : ""), `📦 ${n.need}`);
              b.type = "button";
              b.dataset.need = n.id;
              b.disabled = done.has(n.id);
              b.onclick = () => {
                if (!selApp) { fb.info("先點左邊的 App，再點右邊的資料喔！"); return; }
                const picked = pairs.find(x => x.id === selApp);
                if (selApp === n.id) {
                  done.add(n.id);
                  selApp = null;
                  render();
                  fb.ok(`火炬亮起！${n.why}`);
                  if (done.size === pairs.length) {
                    fb.ok("三支城門火炬全數點亮！公告之旅正式出發。");
                    ctx.markReady(2);
                  }
                } else {
                  fb.wrong(`「${picked.app}」主要不是向遠方要「${n.need}」喔！想想打開 ${picked.app} 最想看到什麼？`);
                }
              };
              rightCol.appendChild(b);
            });
          }
          grid.append(leftCol, rightCol);
          wrap.append(fb.el, torches, grid);
          render();
          container.appendChild(wrap);
          return;
        }
        renderRewardStep(room, container, ctx, {
          hasTeacherTasks: true,
          extra: `<details class="ls-details" open><summary>課堂規則備忘（點擊收合）</summary><p>${esc(room.reveal)}</p><p><b>基本任務：</b>${esc(room.basic)}<br><b>挑戰任務：</b>${esc(room.challenge)}</p></details>`
        });
      }
    };
  }

  /* --- pro-02 信使大廳：用戶端與伺服器（不混入 DNS） --- */
  function buildPro02(room) {
    const cards = [
      { id: "req", label: "「請給我今天的公告」", dir: "to-server", why: "這是瀏覽器主動開口向伺服器要公告，屬於「請求」。" },
      { id: "res", label: "「這是公告內容」", dir: "to-client", why: "這是伺服器處理完畢後交回給瀏覽器的資料，屬於「回應」。" }
    ];
    const breaks = [
      { id: "b1", text: "學生按下按鈕，但網路線拔掉了，信封根本沒離開瀏覽器。", ans: "req", opts: [["req", "請求沒寄出"], ["srv", "伺服器沒回應"], ["ok", "回應順利送達"]], why: "斷線時瀏覽器連門都出不去，問題卡在「請求沒寄出」。" },
      { id: "b2", text: "信封順利送到伺服器，但伺服器當機睡著了，一直沒寄回信。", ans: "srv", opts: [["req", "請求沒寄出"], ["srv", "伺服器沒回應"], ["ok", "回應順利送達"]], why: "伺服器有收到但沒有送回答案，卡在「伺服器沒回應」。" },
      { id: "b3", text: "伺服器馬上裝好公告寄回瀏覽器，畫面亮起了今天的公告！", ans: "ok", opts: [["req", "請求沒寄出"], ["srv", "伺服器沒回應"], ["ok", "回應順利送達"]], why: "從請求到回應完整走通，這就是「回應順利送達」。" }
    ];
    return {
      renderStep(step, container, ctx) {
        if (step === 0) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-story", room.story));
          wrap.appendChild(makeEl("p", "ls-q", "外送點餐比喻：點「顧客送出訂單」與「外送員送來餐點」看看哪一步像請求、哪一步像回應！"));
          const row = makeEl("div", "ls-compare-grid");
          const a = makeEl("button", "ls-choice-card");
          a.type = "button";
          a.innerHTML = `<div class="ls-big-ico">📱</div><b>顧客按下點餐</b><span>主動開口要東西</span>`;
          const b = makeEl("button", "ls-choice-card");
          b.type = "button";
          b.innerHTML = `<div class="ls-big-ico">🍱</div><b>外送員送來便當</b><span>把結果交回來</span>`;
          const msg = makeEl("div", "ls-feedback", "兩張都點點看，記住誰問誰答！");
          let seen = 0;
          a.onclick = () => { a.classList.add("is-correct"); seen |= 1; msg.className = "ls-feedback is-ok"; msg.textContent = "✓ 「點餐」＝瀏覽器發出【請求 Request】！"; if (seen === 3) ctx.markReady(0); };
          b.onclick = () => { b.classList.add("is-correct"); seen |= 2; msg.className = "ls-feedback is-ok"; msg.textContent = "✓ 「送餐」＝伺服器送回【回應 Response】！"; if (seen === 3) ctx.markReady(0); };
          row.append(a, b);
          wrap.append(msg, row, ctx.teacherRevealBlock());
          container.appendChild(wrap);
          return;
        }
        if (step === 1) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "把兩封信放到正確方向的箭頭上，讓信封真的飛起來！"));
          const fb = createFeedbackBox(room.progressiveHints, on => wrap.classList.toggle("ls-hint-glow", on));
          const placed = {};
          let selected = null;
          const stage = makeEl("div", "ls-flow-stage");
          const clientBox = makeEl("div", "ls-node", "💻\n瀏覽器\n(用戶端)");
          const lanes = makeEl("div", "ls-lanes");
          const laneReq = makeLane("to-server", "請求 →");
          const laneRes = makeLane("to-client", "← 回應");
          const serverBox = makeEl("div", "ls-node", "🏰\n伺服器\n(公告室)");
          const env = makeEl("div", "ls-envelope hidden", "✉️");
          stage.append(clientBox, lanes, serverBox, env);
          lanes.append(laneReq.el, laneRes.el);

          function makeLane(dir, label) {
            const el = makeEl("button", "ls-lane");
            el.type = "button";
            el.dataset.dir = dir;
            el.appendChild(makeEl("span", "ls-lane-label", label));
            const slot = makeEl("span", "ls-lane-slot", "點此放入信封");
            el.appendChild(slot);
            el.onclick = () => {
              if (!selected) { fb.info("先點下方一封信，再點箭頭方向！"); return; }
              const c = cards.find(x => x.id === selected);
              if (c.dir === dir) {
                placed[c.id] = true;
                slot.textContent = "✓ " + c.label;
                el.classList.add("is-correct");
                selected = null;
                renderPool();
                playEnvelope(dir);
                fb.ok(c.why);
                if (placed.req && placed.res) {
                  fb.ok("雙向溝通打通！信使大廳的請求與回應都順利往返了。");
                  ctx.markReady(1);
                }
              } else {
                const msg = dir === "to-server"
                  ? "去程是瀏覽器「要東西」，但這句已經是公告答案了，應放回程！"
                  : "回程是伺服器「送回答案」，但這句還在開口討公告，應放去程！";
                fb.wrong(msg);
              }
            };
            return { el, slot };
          }
          function playEnvelope(dir) {
            env.classList.remove("hidden", "fly-right", "fly-left");
            void env.offsetWidth;
            env.classList.add(dir === "to-server" ? "fly-right" : "fly-left");
          }
          const pool = makeEl("div", "ls-chip-pool");
          function renderPool() {
            pool.textContent = "";
            cards.forEach(c => {
              if (placed[c.id]) return;
              const b = makeEl("button", "ls-card-btn" + (selected === c.id ? " is-selected" : ""), "✉️ " + c.label);
              b.type = "button";
              b.dataset.msg = c.id;
              b.onclick = () => { selected = c.id; renderPool(); fb.info(`已拿起${c.label}，請點上方正確方向的箭頭！`); };
              pool.appendChild(b);
            });
          }
          wrap.append(fb.el, stage, pool);
          renderPool();
          container.appendChild(wrap);
          return;
        }
        if (step === 2) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "斷點偵測：讀一讀 3 個狀況，判斷卡在哪一段！"));
          const fb = createFeedbackBox({
            where: "看最後是誰沒有把信寄出去，還是已經順利送回畫面？",
            how: "瀏覽器出不去＝請求沒寄出；伺服器沒動靜＝伺服器沒回應；看見公告＝順利送達。",
            example: "另一個例子：手機開了飛航模式按搜尋，連信都寄不出，所以是「請求沒寄出」。"
          }, on => wrap.classList.toggle("ls-hint-glow", on));
          const list = makeEl("div", "ls-quiz-list");
          const solved = new Set();
          breaks.forEach((bk, idx) => {
            const card = makeEl("div", "ls-quiz-card");
            card.dataset.break = bk.id;
            card.appendChild(makeEl("p", "ls-quiz-text", `狀況 ${idx + 1}：${bk.text}`));
            const row = makeEl("div", "ls-btn-row");
            bk.opts.forEach(([val, text]) => {
              const btn = makeEl("button", "ls-opt-btn", text);
              btn.type = "button";
              btn.dataset.val = val;
              btn.onclick = () => {
                if (solved.has(bk.id)) return;
                if (val === bk.ans) {
                  solved.add(bk.id);
                  btn.classList.add("is-correct");
                  card.classList.add("is-done");
                  row.querySelectorAll("button").forEach(x => { x.disabled = true; });
                  fb.ok(bk.why);
                  if (solved.size === breaks.length) {
                    fb.ok("三段斷點全數辨認完成！你已是信使大廳達人。");
                    ctx.markReady(2);
                  }
                } else {
                  btn.classList.add("is-wrong");
                  setTimeout(() => btn.classList.remove("is-wrong"), 400);
                  fb.wrong(`不是「${text}」喔！再讀一次關鍵句，判斷信封究竟停在哪裡。`);
                }
              };
              row.appendChild(btn);
            });
            card.appendChild(row);
            list.appendChild(card);
          });
          wrap.append(fb.el, list);
          container.appendChild(wrap);
          return;
        }
        renderRewardStep(room, container, ctx);
      }
    };
  }

  /* --- pro-03 地圖室：網址結構與 DNS --- */
  function buildPro03(room) {
    const urls = (window.PROLOGUE && window.PROLOGUE.urls) || [
      "https://school.example.org/news",
      "https://library.example.org/books/web.html",
      "https://school.example.org/search?q=castle"
    ];
    return {
      renderStep(step, container, ctx) {
        if (step === 0) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-story", room.story));
          wrap.appendChild(makeEl("p", "ls-q", "信封上只寫「school.example.org」找不到門！點擊模擬通訊錄查出它的 IP 位址。"));
          const dnsBox = makeEl("div", "ls-dns-box");
          const envLine = makeEl("div", "ls-dns-env", "✉️ 收件人：school.example.org（IP：尚未查到 ❓）");
          const btn = makeEl("button", "primary ls-dns-btn", "📖 查詢模擬 DNS 通訊錄");
          btn.type = "button";
          const table = makeEl("div", "ls-dns-result hidden");
          table.innerHTML = `<table class="ls-table"><thead><tr><th>網域名稱（好記名字）</th><th>IP 位址（門牌數字）</th></tr></thead><tbody><tr class="is-hit"><td>school.example.org</td><td><b>203.0.113.10</b></td></tr><tr><td>library.example.org</td><td>203.0.113.20</td></tr></tbody></table>`;
          const msg = makeEl("div", "ls-feedback", "信使不懂英文名字，得靠 DNS 通訊錄翻成門牌 IP！");
          btn.onclick = () => {
            envLine.textContent = "✉️ 收件人：school.example.org → IP：203.0.113.10 ✓";
            envLine.classList.add("is-correct");
            table.classList.remove("hidden");
            btn.disabled = true;
            btn.textContent = "✓ 已取得 IP 位址";
            msg.className = "ls-feedback is-ok";
            msg.textContent = "✓ 查到了！DNS 就像網路世界的通訊錄，把網域翻成 IP 位址 203.0.113.10。";
            ctx.markReady(0);
          };
          dnsBox.append(envLine, btn, table);
          wrap.append(msg, dnsBox, ctx.teacherRevealBlock());
          container.appendChild(wrap);
          return;
        }
        if (step === 1) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "網址解剖檯（免手打！）：先點標籤顏色筆，再點網址對應區塊。"));
          const fb = createFeedbackBox(room.progressiveHints, on => wrap.classList.toggle("ls-hint-glow", on));
          const roles = [
            { key: "protocol", label: "協定", cls: "tok-protocol" },
            { key: "host", label: "網域", cls: "tok-host" },
            { key: "path", label: "路徑", cls: "tok-path" },
            { key: "query", label: "查詢參數", cls: "tok-query" }
          ];
          let brush = "protocol";
          const brushBar = makeEl("div", "ls-brush-bar");
          const brushBtns = roles.map(r => {
            const b = makeEl("button", "ls-brush-btn " + r.cls, r.label);
            b.type = "button";
            b.dataset.brush = r.key;
            b.onclick = () => { brush = r.key; updateBrushes(); fb.info(`已拿起「${r.label}」畫筆，請點網址裡屬於「${r.label}」的區塊！`); };
            brushBar.appendChild(b);
            return b;
          });
          function updateBrushes() {
            brushBtns.forEach(b => b.classList.toggle("is-selected", b.dataset.brush === brush));
          }
          updateBrushes();

          const urlList = makeEl("div", "ls-url-bench");
          let totalParts = 0;
          let solvedParts = 0;
          urls.forEach((raw, ui) => {
            const parts = parseUrlParts(raw);
            totalParts += parts.length;
            const row = makeEl("div", "ls-url-card");
            row.appendChild(makeEl("span", "ls-url-idx", `網址 ${ui + 1}`));
            const line = makeEl("div", "ls-token-line");
            parts.forEach(part => {
              const btn = makeEl("button", "ls-token", part.text);
              btn.type = "button";
              btn.dataset.urlIdx = String(ui);
              btn.dataset.partKey = part.key;
              btn.onclick = () => {
                if (btn.classList.contains("is-colored")) return;
                if (brush === part.key) {
                  solvedParts++;
                  btn.classList.add("is-colored", "tok-" + part.key);
                  btn.title = part.label;
                  const roleName = roles.find(x => x.key === part.key).label;
                  fb.ok(`「${part.text}」就是【${roleName}】！`);
                  if (solvedParts === totalParts) {
                    fb.ok("3 個網址全部解剖完成！連 ?q=castle 查詢參數也抓到了。");
                    ctx.markReady(1);
                  }
                } else {
                  const chosen = roles.find(x => x.key === brush).label;
                  const whyMap = {
                    protocol: "協定在 :// 前面（像是 https://）。",
                    host: "網域在 :// 後面、第一個單斜線 / 之前。",
                    path: "路徑從網域後的 / 開始，到 ? 之前結束。",
                    query: "查詢參數是問號 ? 後面的額外條件。"
                  };
                  fb.wrong(`「${part.text}」不是【${chosen}】喔！提醒：${whyMap[brush]}`);
                }
              };
              line.appendChild(btn);
            });
            row.appendChild(line);
            urlList.appendChild(row);
          });
          wrap.append(fb.el, brushBar, urlList);
          container.appendChild(wrap);
          return;
        }
        if (step === 2) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "識破假網址！這個釣魚連結真正屬於哪一個網域？"));
          wrap.appendChild(makeEl("div", "ls-fake-url", "https://school.example.org.prize.example/login"));
          const fb = createFeedbackBox({
            where: "把視線移到第一個單斜線 / 的「左邊最後兩三段」。",
            how: "真正的主人網域在 / 的緊鄰左邊！前面加上 school.example.org 只是障眼法子網域。",
            example: "另一個例子：https://bank.example.org.fake.example/pay 的真正網域是 fake.example。"
          }, on => wrap.classList.toggle("ls-hint-glow", on));
          const opts = [
            { id: "fake-school", label: "school.example.org（真的學校網站）", ok: false, why: "這是詐騙者故意寫在前面的障眼法子網域！先略過 https://，再看下一條斜線前面：這個網址要從右往左和官方的一段一段比對。" },
            { id: "real-prize", label: "prize.example（陌生中獎網域）", ok: true, why: "識破成功！略過 https:// 後，下一條斜線前的主網域是 prize.example，點下去就會連到陌生網站！" },
            { id: "login", label: "/login（路徑才是網域）", ok: false, why: "/login 在斜線後面，那是「路徑」不是網站主人喔！" }
          ];
          const row = makeEl("div", "ls-opt-stack");
          opts.forEach(o => {
            const b = makeEl("button", "ls-opt-btn", o.label);
            b.type = "button";
            b.dataset.fakeOpt = o.id;
            b.onclick = () => {
              if (o.ok) {
                b.classList.add("is-correct");
                row.querySelectorAll("button").forEach(x => { x.disabled = true; });
                fb.ok(o.why);
                ctx.markReady(2);
              } else {
                b.classList.add("is-wrong");
                setTimeout(() => b.classList.remove("is-wrong"), 400);
                fb.wrong(o.why);
              }
            };
            row.appendChild(b);
          });
          wrap.append(fb.el, row);
          container.appendChild(wrap);
          return;
        }
        renderRewardStep(room, container, ctx);
      }
    };
  }

  return { buildPro01, buildPro02, buildPro03 };
};
