/* 課堂互動單元：分揀室、回信室（pro-04～05）的動手操作。 */
"use strict";
const LessonRoomsB = ({ makeEl, createFeedbackBox, renderRewardStep, esc, renderSafeDom }) => {

  /* --- pro-04 分揀室：HTTP 狀態碼 --- */
  function buildPro04(room) {
    const letters = [
      { id: "l200", code: "2xx", ans: "200", text: "「公告找到了，完整內容馬上送到！」", why: "成功找到並回傳內容，蓋綠章 200（2xx 成功）。" },
      { id: "l301", code: "3xx", ans: "301", text: "「公告欄搬家了，請改走新走廊轉過去。」", why: "網頁永久搬家轉址，蓋藍章 301（3xx 轉址）。" },
      { id: "l403", code: "4xx", ans: "403", text: "「門存在，但你沒有通行證不准進入！」", why: "伺服器聽懂了但拒絕存取（權限不足），蓋黃章 403（4xx 請求端問題）。" },
      { id: "l404", code: "4xx", ans: "404", text: "「你寫的路徑 /noce 拼錯了，查無這份公告。」", why: "找不到你請求的路徑，先檢查自己打的網址，蓋黃章 404！" },
      { id: "l500", code: "5xx", ans: "500", text: "「伺服器收到信了，但內部程式出錯，回信說處理失敗！」", why: "伺服器有收到也能回信，但內部程式出錯了，蓋紅章 500（5xx）。有收到 500 代表伺服器還能回信；完全沒回信才是斷線或當機。" }
    ];
    const stamps = [
      { code: "200", cls: "st-2xx", label: "200 成功" },
      { code: "301", cls: "st-3xx", label: "301 轉址" },
      { code: "403", cls: "st-4xx", label: "403 沒權限" },
      { code: "404", cls: "st-4xx", label: "404 找不到" },
      { code: "500", cls: "st-5xx", label: "500 內部出錯" }
    ];

    return {
      renderStep(step, container, ctx) {
        if (step === 0) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-story", room.story));
          wrap.appendChild(makeEl("p", "ls-q", "先看郵戳口訣卡，點每一張顏色卡記住它的意思！"));
          const grid = makeEl("div", "ls-stamp-guide");
          const defs = [
            ["st-2xx", "2xx 綠", "成功拿到資料（例：200）"],
            ["st-3xx", "3xx 藍", "這關的 301 表示永久轉址"],
            ["st-4xx", "4xx 黃", "找不到或沒權限（先檢查請求：403/404）"],
            ["st-5xx", "5xx 紅", "伺服器收到但內部出錯（例：500）"]
          ];
          const guideMsg = makeEl("div", "ls-feedback", "請點完 4 張口訣卡（0 / 4），記住顏色意義後解鎖郵局分揀機！");
          let seen = 0;
          defs.forEach(([cls, head, body], i) => {
            const c = makeEl("button", "ls-guide-card " + cls);
            c.type = "button";
            c.appendChild(makeEl("b", "", head));
            c.appendChild(makeEl("span", "", body));
            c.onclick = () => {
              c.classList.add("is-correct");
              seen |= (1 << i);
              const count = ((seen & 1) ? 1 : 0) + ((seen & 2) ? 1 : 0) + ((seen & 4) ? 1 : 0) + ((seen & 8) ? 1 : 0);
              if (count === 4) {
                guideMsg.className = "ls-feedback is-ok";
                guideMsg.textContent = "✓ 4 張口訣卡都讀完了！注意：收到 500 代表伺服器還能回信，完全沒回信才是斷線或當機。";
                ctx.markReady(0);
              } else {
                guideMsg.textContent = `已點選 ${count} / 4 張口訣卡，繼續點完剩下的顏色卡！`;
              }
            };
            grid.appendChild(c);
          });
          wrap.append(guideMsg, grid, ctx.teacherRevealBlock());
          container.appendChild(wrap);
          return;
        }
        if (step === 1) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "信使郵局分揀機：先讀目前這封信，再蓋上正確郵戳！"));
          const fb = createFeedbackBox(room.progressiveHints, on => wrap.classList.toggle("ls-hint-glow", on));
          let idx = 0;
          const letterCard = makeEl("div", "ls-letter-card");
          const prog = makeEl("div", "ls-letter-prog");
          const body = makeEl("p", "ls-letter-text");
          const stampRow = makeEl("div", "ls-stamp-row");
          letterCard.append(prog, body);

          function renderLetter() {
            if (idx >= letters.length) {
              prog.textContent = "分揀完成 5 / 5";
              body.textContent = "🎉 全部 5 封狀況信都蓋好正確郵戳了！";
              stampRow.querySelectorAll("button").forEach(b => { b.disabled = true; });
              ctx.markReady(1);
              return;
            }
            const cur = letters[idx];
            prog.textContent = `信件 ${idx + 1} / ${letters.length}`;
            body.textContent = cur.text;
          }
          stamps.forEach(st => {
            const b = makeEl("button", "ls-stamp-btn " + st.cls, st.label);
            b.type = "button";
            b.dataset.stamp = st.code;
            b.onclick = () => {
              if (idx >= letters.length) return;
              const cur = letters[idx];
              if (st.code === cur.ans) {
                fb.ok(`蓋章 ${st.code} 正確！${cur.why}`);
                idx++;
                renderLetter();
              } else {
                const detail = st.code === "403" ? "403 是「有這個門但沒權限」。"
                  : st.code === "404" ? "404 是「網址或檔案找不到」。"
                  : st.code === "301" ? "301 是「已經搬家要轉去別處」。"
                  : st.code === "500" ? "500 是「伺服器收到請求，但內部程式出錯」。"
                  : "200 是「順利找到並成功送達」。";
                fb.wrong(`蓋 ${st.code} 不太對喔！${detail} 再讀一次信件內容。`);
              }
            };
            stampRow.appendChild(b);
          });
          wrap.append(fb.el, letterCard, stampRow);
          renderLetter();
          container.appendChild(wrap);
          return;
        }
        if (step === 2) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "離線模擬 Network 清單：點黃章 404 失敗請求（瀏覽器工具常標紅），選對修正路徑重送！"));
          const fb = createFeedbackBox({
            where: "看清單裡 404 那一列的路徑：/noce 少打了一個字母。",
            how: "404 通常是我們自己請求的路徑拼錯，改成正確拼字就會變綠 200！",
            example: "另一個例子：/hom 拼錯會 404，修正為 /home 重送就變綠 200。"
          }, on => wrap.classList.toggle("ls-hint-glow", on));
          const net = makeEl("div", "ls-net-table");
          net.innerHTML = `<div class="ls-net-head"><span>請求路徑</span><span>類型</span><span>狀態碼</span></div>
            <div class="ls-net-row is-ok"><span>/style.css</span><span>css</span><span class="badge-200">200</span></div>`;
          const badRow = makeEl("button", "ls-net-row is-err");
          badRow.type = "button";
          badRow.dataset.net = "bad";
          badRow.innerHTML = `<span>/noce</span><span>document</span><span class="badge-404">404</span>`;
          const fixBox = makeEl("div", "ls-fix-box hidden");
          fixBox.appendChild(makeEl("p", "", "找到問題了！路徑 /noce 找不到，要改成哪一個重送？"));
          const opts = [
            ["/noce", false, "還是原本拼錯的 /noce，重送一樣 404 喔！"],
            ["/notice", true, "修正為 /notice 重送成功！狀態碼從 404 變成綠字 200。"],
            ["/500", false, "/500 不是公告路徑，也不需要手動改數字！"]
          ];
          const optRow = makeEl("div", "ls-btn-row");
          opts.forEach(([path, ok, why]) => {
            const b = makeEl("button", "ls-opt-btn", "重送 " + path);
            b.type = "button";
            b.dataset.fixPath = path;
            b.onclick = () => {
              if (ok) {
                badRow.className = "ls-net-row is-ok";
                badRow.innerHTML = `<span>/notice</span><span>document</span><span class="badge-200">200</span>`;
                optRow.querySelectorAll("button").forEach(x => { x.disabled = true; });
                fb.ok(why);
                ctx.markReady(2);
              } else {
                fb.wrong(why);
              }
            };
            optRow.appendChild(b);
          });
          fixBox.appendChild(optRow);
          badRow.onclick = () => {
            fixBox.classList.remove("hidden");
            fb.info("已選取 404 失敗請求，請在下方選正確路徑重送！");
          };
          net.appendChild(badRow);
          wrap.append(fb.el, net, fixBox);
          container.appendChild(wrap);
          return;
        }
        renderRewardStep(room, container, ctx, {
          hasTeacherTasks: true,
          extra: `<details class="ls-details"><summary>電腦教室 F12 加分題（折疊延伸）</summary><p><b>基本：</b>${esc(room.basic)}<br><b>挑戰：</b>${esc(room.challenge)}</p></details>`
        });
      }
    };
  }

  /* --- pro-05 回信室：HTML 文字變畫面（安全白名單預覽沙盒） --- */
  function buildPro05(room) {
    return {
      renderStep(step, container, ctx) {
        if (step === 0) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-story", room.story));
          wrap.appendChild(makeEl("p", "ls-q", "點切換鈕，看看同一段 HTML「純文字」怎麼變成「瀏覽器畫面」！"));
          const toggleRow = makeEl("div", "ls-btn-row");
          const bRaw = makeEl("button", "ls-opt-btn is-selected", "純文字 HTML");
          const bRen = makeEl("button", "ls-opt-btn", "瀏覽器渲染畫面");
          bRaw.type = bRen.type = "button";
          const pair = makeEl("div", "ls-html-compare");
          pair.dataset.focus = "raw";
          const rawPane = makeEl("pre", "ls-code-pane", "<h1>雲城公告</h1>\n<p>信使驛站今天恢復連線！</p>\n<ul>\n  <li>記得檢查網址</li>\n  <li>看到 200 代表成功</li>\n</ul>");
          const renPane = makeEl("div", "ls-parchment-pane");
          renderSafeDom(rawPane.textContent, renPane);
          const msg = makeEl("div", "ls-feedback", "點「瀏覽器渲染畫面」，親眼看看純文字 HTML 怎麼畫成公告板！");
          bRaw.onclick = () => {
            bRaw.classList.add("is-selected"); bRen.classList.remove("is-selected");
            pair.dataset.focus = "raw";
            msg.className = "ls-feedback";
            msg.textContent = "目前對焦在「純文字 HTML」：尖括號只是給瀏覽器讀的指令。";
          };
          bRen.onclick = () => {
            bRen.classList.add("is-selected"); bRaw.classList.remove("is-selected");
            pair.dataset.focus = "render";
            msg.className = "ls-feedback is-ok";
            msg.textContent = "✓ 看到了！瀏覽器依照成對標籤，把 HTML 文字畫成大標題、段落與清單！";
            ctx.markReady(0);
          };
          pair.append(rawPane, renPane);
          toggleRow.append(bRaw, bRen);
          wrap.append(toggleRow, msg, pair, ctx.teacherRevealBlock());
          container.appendChild(wrap);
          return;
        }
        if (step === 1) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "標籤找碴：這行 HTML 哪裡寫錯了，讓整頁都變成大標題？"));
          const fb = createFeedbackBox(room.progressiveHints, on => wrap.classList.toggle("ls-hint-glow", on));
          const codeLine = makeEl("div", "ls-bug-line");
          const p1 = makeBugBtn("<h1>", false, "開頭的 <h1> 寫法正確！要檢查的是結尾那一個標籤。");
          const p2 = makeBugBtn("我的小站", false, "中間是純文字內容，問題不在文字，而在標籤符號喔！");
          const p3 = makeBugBtn("<h1>", true, "抓到蟲了！結尾漏了斜線 /，應該寫成 </h1> 才算把標題關起來！");
          p3.dataset.bug = "closing";
          function makeBugBtn(txt, isBug, why) {
            const b = makeEl("button", "ls-bug-tok", txt);
            b.type = "button";
            b.onclick = () => {
              if (isBug) {
                b.classList.add("is-correct");
                b.textContent = "</h1> ✓";
                p1.disabled = p2.disabled = p3.disabled = true;
                fb.ok(why);
                ctx.markReady(1);
              } else {
                b.classList.add("is-wrong");
                setTimeout(() => b.classList.remove("is-wrong"), 400);
                fb.wrong(why);
              }
            };
            return b;
          }
          codeLine.append(p1, p2, p3);
          wrap.append(fb.el, codeLine);
          container.appendChild(wrap);
          return;
        }
        if (step === 2) {
          const wrap = makeEl("div", "ls-body");
          wrap.appendChild(makeEl("p", "ls-q", "雲城回信工坊：點積木插入或直接修改，右側羊皮紙即時安全預覽！"));
          const fb = createFeedbackBox({
            where: "看下方打勾清單，還缺哪一個標籤還沒亮燈？",
            how: "至少要有一組 <h1>標題</h1> 和一組 <p>說明文字</p>，並填入自己的字。",
            example: "另一個例子：<h1>星光小隊</h1>\n<p>我覺得伺服器像郵局，因為會回信。</p>"
          }, on => wrap.classList.toggle("ls-hint-glow", on));

          const blocks = makeEl("div", "ls-block-bar");
          const area = makeEl("textarea", "ls-editor");
          area.id = ctx.isStudent ? "lessonCode" : "teacherLessonCode";
          area.rows = 5;
          area.setAttribute("aria-label", "回信 HTML 編輯器");
          area.value = "<h1></h1>\n<p>我覺得伺服器像＿＿，因為＿＿。</p>";

          const insertSpecs = [
            ["+ <h1>標題</h1>", "<h1>我的雲城暱稱</h1>"],
            ["+ <p>因為…</p>", "<p>我覺得伺服器像圖書館員，因為會找出我要的資料。</p>"],
            ["+ <ul><li>清單</li></ul>", "<ul>\n  <li>先查 DNS 找地址</li>\n  <li>收到 200 就成功</li>\n</ul>"],
            ["✨ 範例一鍵填入", "<h1>星河見習生</h1>\n<p>我覺得伺服器像郵局櫃檯，因為收到請求就會回信。</p>\n<ul>\n  <li>2xx 代表成功</li>\n  <li>4xx 先檢查自己</li>\n</ul>"]
          ];
          insertSpecs.forEach(([label, snippet]) => {
            const b = makeEl("button", "ls-block-btn", label);
            b.type = "button";
            b.onclick = () => {
              if (label.includes("範例")) area.value = snippet;
              else area.value = (area.value.trim() ? area.value.trim() + "\n" : "") + snippet;
              updatePreview();
            };
            blocks.appendChild(b);
          });

          const grid = makeEl("div", "ls-sandbox-grid");
          const left = makeEl("div", "ls-sandbox-left");
          const right = makeEl("div", "ls-parchment-pane ls-live-preview");
          right.setAttribute("aria-label", "羊皮紙安全預覽");
          const checks = makeEl("div", "ls-check-row");
          const cH1 = makeEl("span", "ls-chk", "☐ 有 <h1> 標題文字");
          const cP = makeEl("span", "ls-chk", "☐ 有 <p> 說明文字");
          const cSafe = makeEl("span", "ls-chk is-ok", "🛡️ 安全白名單過濾中");
          checks.append(cH1, cP, cSafe);

          function updatePreview() {
            const raw = String(area.value || "");
            const info = renderSafeDom(raw, right);
            const hasH1Pair = /<h1(?:\s[^>]*)?>[\s\S]*?<\/h1>/i.test(raw);
            const hasPPair = /<p(?:\s[^>]*)?>[\s\S]*?<\/p>/i.test(raw);
            const hasPlaceholder = /＿＿|__/.test(info.h1Text) || /＿＿|__/.test(info.pText);
            const hasRealH1 = info.hasH1 && hasH1Pair;
            const hasRealP = info.hasP && hasPPair && !hasPlaceholder;
            cH1.textContent = (hasRealH1 ? "☑" : "☐") + " 有成對 <h1>…</h1> 標題";
            cH1.classList.toggle("is-ok", hasRealH1);
            cP.textContent = (hasRealP ? "☑" : "☐") + " 有成對 <p>…</p> 說明（無＿＿）";
            cP.classList.toggle("is-ok", hasRealP);
            if (info.strippedDanger) {
              cSafe.textContent = "🛡️ 已攔截危險標籤或事件（零執行）";
              cSafe.className = "ls-chk is-warn";
              fb.info("已安全攔截 <script> / on* 等危險語法，右側不會執行任何惡意程式。");
            } else {
              cSafe.textContent = "🛡️ 安全白名單過濾中";
              cSafe.className = "ls-chk is-ok";
            }
            if (hasRealH1 && hasRealP) {
              fb.ok("太棒了！成對的標題與說明都寫好了，公告板已重新亮起！");
              ctx.markReady(2);
            } else {
              ctx.clearReady?.(2);
              if (!info.strippedDanger) {
                if (info.hasH1 && !hasH1Pair) fb.info("標題 <h1> 缺少結尾標籤 </h1> 喔！加上斜線 / 才算關起來。");
                else if (info.hasP && !hasPPair) fb.info("說明段落 <p> 缺少結尾標籤 </p> 喔！加上斜線 / 才算關起來。");
                else if (hasPlaceholder) fb.info("還有「＿＿」尚未換成自己寫的句子喔！");
                else fb.info("還缺成對的 <h1>…</h1> 標題或 <p>…</p> 自己寫的說明文字，補齊後才能前往通關領獎。");
              }
            }
          }
          area.oninput = updatePreview;

          const dlBtn = makeEl("button", "ls-opt-btn", "下載我的作品 .html");
          dlBtn.type = "button";
          dlBtn.onclick = () => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob(["\ufeff", area.value], { type: "text/html;charset=utf-8" }));
            a.download = "我的第一封回信.html";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 10000);
          };
          left.append(blocks, area, dlBtn);
          grid.append(left, right);
          wrap.append(fb.el, grid, checks);
          updatePreview();
          container.appendChild(wrap);
          return;
        }
        renderRewardStep(room, container, ctx, {
          extra: `<div class="ls-bulletin-lit">✨ 雲城公告板重新亮起！存檔點完成，可以挑戰「Boss：迷途信使」了！</div>`
        });
      }
    };
  }

  return { buildPro04, buildPro05 };
};
