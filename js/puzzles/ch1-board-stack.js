/* 第 1 章石板：疊石庭的盤面轉成真的 HTML 原始碼與畫面。共用的標籤表在 ch1-board.js。 */
"use strict";
const Ch1BoardStack = ({ detectDiff, itemTag, slotTag, occupant, SOUP_TEXT, esc, diffHighlight, wrapHtml, clip }) => {

  function renderStack(r, st, prev) {
    const at = st.at, on = st.on, seen = st.seen;
    const diff = detectDiff(prev, st);
    const hitSlot = diff?.kind === "put" ? diff.to : diff?.kind === "remove" ? diff.from : "";
    const remTag = (diff?.kind === "remove" && diff.item) ? (itemTag("stack", r, diff.item) || slotTag("stack", r, hitSlot)) : "";
    let file = "stack.html", title = "疊石庭", sourceLines = [], body = "", wallBlocks = [], error = false, solved = false, demoNotice = "", frameHeight = 205;
    let hl = { line: 1, part: "", reason: "等待擺放" };
    let usedDiff = false;

    if (r === "2") {
      file = "curfew.html"; title = "宵禁公告";
      const h1 = occupant(at, "base-slot"), h2 = occupant(at, "mid-slot"), h3 = occupant(at, "top-slot");
      const rem2 = diff?.kind === "remove" ? hitSlot : "";
      solved = !!(h1 && h2 && h3);
      sourceLines = [
        h1 ? "<h1>石骨城宵禁</h1>" : rem2 === "base-slot" ? "<!-- 已移開 <h1> -->" : "<!-- 待放 <h1> -->",
        h2 ? "<h2>城門時辰</h2>" : rem2 === "mid-slot" ? "<!-- 已移開 <h2> -->" : "<!-- 待放 <h2> -->",
        h3 ? "<h3>遲到罰搬磚</h3>" : rem2 === "top-slot" ? "<!-- 已移開 <h3> -->" : "<!-- 待放 <h3> -->",
      ];
      const activeSlot = hitSlot || (solved ? "top-slot" : "");
      const clsOf = slot => activeSlot === slot ? ' class="hl"' : "";
      body = (h1 ? `<h1${clsOf("base-slot")}>石骨城宵禁</h1>` : rem2 === "base-slot" ? '<p class="note hl">（已移開 &lt;h1&gt;）</p>' : '<p class="note">（還沒立主標 h1）</p>') +
        (h2 ? `<h2${clsOf("mid-slot")}>城門時辰</h2>` : rem2 === "mid-slot" ? '<p class="note hl">（已移開 &lt;h2&gt;）</p>' : "") +
        (h3 ? `<h3${clsOf("top-slot")}>遲到罰搬磚</h3>` : rem2 === "top-slot" ? '<p class="note hl">（已移開 &lt;h3&gt;）</p>' : "") +
        '<p class="note">先立主標，次標才有地方掛（建議一頁一個 h1）。</p>';
      wallBlocks = [
        { kind: "h1", text: h1 ? "石骨城宵禁" : "待放 h1", dim: !h1 },
        { kind: "h2", text: h2 ? "城門時辰" : "待放 h2", dim: !h2 },
        { kind: "h3", text: h3 ? "遲到罰搬磚" : "待放 h3", dim: !h3 },
      ];
      const slotLine = { "base-slot": 1, "mid-slot": 2, "top-slot": 3 };
      if (hitSlot && slotLine[hitSlot]) {
        hl = { line: slotLine[hitSlot], part: hitSlot, reason: diff.kind === "put" ? `放入 ${slotTag("stack", r, hitSlot)}` : `移開 ${remTag}` };
        usedDiff = true;
      } else {
        hl = h3 ? { line: 3, part: "top-slot", reason: "三級標題就位" }
          : h2 ? { line: 2, part: "mid-slot", reason: "次標 h2 掛上" }
            : h1 ? { line: 1, part: "base-slot", reason: "主標 h1 立起" }
              : { line: 1, part: "base-slot", reason: "先放主標 h1" };
      }
    } else if (r === "3") {
      file = "lost-found.html"; title = "食堂失物招領";
      const w = occupant(at, "whole"), sl = occupant(at, "split-left"), sr = occupant(at, "split-right");
      const rem3 = diff?.kind === "remove" ? hitSlot : "";
      solved = !!(on.latch);
      if (w) {
        error = true;
        sourceLines = ["<p>", "  掉了一隻鐵鞋", "  誰偷吃滷蛋", "</p>"];
        body = '<p class="err">掉了一隻鐵鞋 誰偷吃滷蛋</p><p class="note">原始碼裡換了行，網頁通常不會跟著換行；只用一個 p 兩件事擠在同一段。</p>';
        wallBlocks = [{ kind: "p", text: "掉鐵鞋 偷吃滷蛋（同段）", err: true }];
        hl = { line: 1, part: "whole", reason: "單 p 兩事擠同段" };
      } else if (sl && sr) {
        const activeSplit = hitSlot === "split-left" || hitSlot === "split-right" ? hitSlot : "split-right";
        sourceLines = ["<p>掉了一隻鐵鞋</p>", "<p>誰偷吃滷蛋</p>"];
        body = `<p${activeSplit === "split-left" ? ' class="hl"' : ""}>掉了一隻鐵鞋</p><p${activeSplit === "split-right" ? ' class="hl"' : ""}>誰偷吃滷蛋</p><p class="note">要變成兩個段落，就用兩個 p。</p>`;
        wallBlocks = [{ kind: "p", text: "掉了一隻鐵鞋" }, { kind: "p", text: "誰偷吃滷蛋" }];
        hl = { line: activeSplit === "split-left" ? 1 : 2, part: activeSplit, reason: "拆兩 p 變兩段" };
        usedDiff = !!hitSlot;
      } else if (sl || sr) {
        sourceLines = [
          sl ? "<p>掉了一隻鐵鞋</p>" : rem3 === "split-left" ? "<!-- 已移開左 <p> -->" : "<!-- 待放左 p -->",
          sr ? "<p>誰偷吃滷蛋</p>" : rem3 === "split-right" ? "<!-- 已移開右 <p> -->" : "<!-- 待放右 p -->",
        ];
        body = (sl ? `<p${!rem3 && hitSlot === "split-left" ? ' class="hl"' : ""}>掉了一隻鐵鞋</p>` : rem3 === "split-left" ? '<p class="note hl">（已移開左段 &lt;p&gt;）</p>' : '<p class="note">（左段待框）</p>') +
          (sr ? `<p${!rem3 && hitSlot === "split-right" ? ' class="hl"' : ""}>誰偷吃滷蛋</p>` : rem3 === "split-right" ? '<p class="note hl">（已移開右段 &lt;p&gt;）</p>' : '<p class="note">（右段待框）</p>');
        wallBlocks = [{ kind: "p", text: sl ? "掉了一隻鐵鞋" : "左段待框", dim: !sl }, { kind: "p", text: sr ? "誰偷吃滷蛋" : "右段待框", dim: !sr }];
        if (rem3 === "split-left") hl = { line: 1, part: "split-left", reason: `移開 ${remTag}` };
        else if (rem3 === "split-right") hl = { line: 2, part: "split-right", reason: `移開 ${remTag}` };
        else hl = { line: hitSlot === "split-right" ? 2 : hitSlot === "split-left" ? 1 : (sl ? 1 : 2), part: sl ? "split-left" : "split-right", reason: "再補另一段 p" };
        usedDiff = !!hitSlot;
      } else if (rem3) {
        sourceLines = ["<!-- 已移開 <p> -->", "掉了一隻鐵鞋", "誰偷吃滷蛋"];
        body = '<div class="raw hl">掉了一隻鐵鞋 誰偷吃滷蛋</div><p class="note">已移開 &lt;p&gt;；原始碼換行，網頁通常不會跟著換行。</p>';
        wallBlocks = [{ kind: "raw", text: "未分段（擠在一起）", dim: true }];
        hl = { line: 1, part: rem3, reason: `移開 ${remTag}` };
        usedDiff = true;
      } else {
        sourceLines = ["掉了一隻鐵鞋", "誰偷吃滷蛋"];
        body = '<div class="raw">掉了一隻鐵鞋 誰偷吃滷蛋</div><p class="note">原始碼換行，網頁通常不會跟著換行；要用兩個 p 分兩段。</p>';
        wallBlocks = [{ kind: "raw", text: "未分段（擠在一起）", dim: true }];
        hl = { line: 1, part: "", reason: "尚未用 p 分段" };
      }
    } else if (r === "4") {
      file = "soup.html"; title = "石匠煮湯";
      const olAll = ["stair-1", "stair-2", "stair-3"];
      const ulAll = ["bridge-1", "bridge-2", "bridge-3"];
      const olSlots = olAll.filter(s => occupant(at, s));
      const ulSlots = ulAll.filter(s => occupant(at, s));
      const olItems = olSlots.map(s => occupant(at, s));
      const ulItems = ulSlots.map(s => occupant(at, s));
      const rem4 = diff?.kind === "remove" ? hitSlot : "";
      const remOl = rem4.startsWith("stair-");
      const remUl = rem4.startsWith("bridge-");
      frameHeight = (remOl || remUl) ? 285 : 260;
      solved = !!(on.latch && ulItems.length === 3);
      const compact = !rem4 && ((olItems.length || 1) + (ulItems.length || 1) + 4 > 8);
      let olLineMap = {}, ulLineMap = {}, olTagLine = 1, ulTagLine = 4;
      if (compact) {
        sourceLines = [
          `<ol>${olItems.map(i => `<li>${SOUP_TEXT[i]}</li>`).join("")}</ol>`,
          `<ul>${ulItems.map(i => `<li>${SOUP_TEXT[i]}</li>`).join("")}</ul>`,
        ];
        olTagLine = 1; ulTagLine = 2;
        olSlots.forEach(s => { olLineMap[s] = 1; });
        ulSlots.forEach(s => { ulLineMap[s] = 2; });
      } else {
        sourceLines = ["<ol>"];
        if (olSlots.length || remOl) {
          for (const s of olAll) {
            const occ = occupant(at, s);
            if (occ) { olLineMap[s] = sourceLines.length + 1; sourceLines.push(`  <li>${SOUP_TEXT[occ]}</li>`); }
            else if (rem4 === s) { olLineMap[s] = sourceLines.length + 1; sourceLines.push("  <!-- 已移開 <li> -->"); }
          }
        } else sourceLines.push("  <!-- 空架 -->");
        sourceLines.push("</ol>");
        ulTagLine = sourceLines.length + 1;
        sourceLines.push("<ul>");
        if (ulSlots.length || remUl) {
          for (const s of ulAll) {
            const occ = occupant(at, s);
            if (occ) { ulLineMap[s] = sourceLines.length + 1; sourceLines.push(`  <li>${SOUP_TEXT[occ]}</li>`); }
            else if (rem4 === s) { ulLineMap[s] = sourceLines.length + 1; sourceLines.push("  <!-- 已移開 <li> -->"); }
          }
        } else sourceLines.push("  <!-- 空架 -->");
        sourceLines.push("</ul>");
      }
      const olHtml = olSlots.length
        ? `<ol>${olSlots.map((s, idx) => `<li${!rem4 && hitSlot === s ? ' class="hl"' : ""}>${SOUP_TEXT[olItems[idx]]}</li>`).join("")}</ol>` +
          (remOl ? '<p class="note hl">（&lt;ol&gt; 已移開一項 &lt;li&gt;）</p>' : "")
        : remOl ? '<p class="note hl">（ol 空著・已移開 &lt;li&gt;）</p>' : '<p class="note">（ol 空著）</p>';
      const ulHtml = ulSlots.length
        ? `<ul>${ulSlots.map((s, idx) => `<li${!rem4 && hitSlot === s ? ' class="hl"' : ""}>${SOUP_TEXT[ulItems[idx]]}</li>`).join("")}</ul>` +
          (remUl ? '<p class="note hl">（&lt;ul&gt; 已移開一項 &lt;li&gt;）</p>' : "")
        : remUl ? '<p class="note hl">（ul 空著・已移開 &lt;li&gt;）</p>' : '<p class="note">（ul 空著）</p>';
      body = `<div class="box"><span class="badge">&lt;ol&gt; 有先後的步驟</span>${olHtml}</div>` +
        `<div class="box"><span class="badge">&lt;ul&gt; 不表示先後</span>${ulHtml}</div>` +
        '<p class="note">換到 ul 仍有排列順序，但不再表示「這是有先後的步驟」。</p>';
      wallBlocks = [
        { kind: "ol", text: olItems.length ? olItems.map((i, idx) => `${idx + 1}.${SOUP_TEXT[i]}`).join(" ") : "ol 空架", dim: !olItems.length },
        { kind: "ul", text: ulItems.length ? ulItems.map(i => `•${SOUP_TEXT[i]}`).join(" ") : "ul 空架", dim: !ulItems.length },
      ];
      if (remOl) {
        hl = { line: olLineMap[rem4] || olTagLine, part: rem4, reason: `移開 ${remTag}` };
        usedDiff = true;
      } else if (remUl) {
        hl = { line: ulLineMap[rem4] || ulTagLine, part: rem4, reason: `移開 ${remTag}` };
        usedDiff = true;
      } else if (hitSlot && olLineMap[hitSlot]) {
        hl = { line: olLineMap[hitSlot], part: hitSlot, reason: `ol 第${olSlots.indexOf(hitSlot) + 1}項` };
        usedDiff = true;
      } else if (hitSlot && ulLineMap[hitSlot]) {
        hl = { line: ulLineMap[hitSlot], part: hitSlot, reason: "ul 不再表先後" };
        usedDiff = true;
      } else if (diff?.kind === "on" && diff.key === "latch") {
        hl = { line: olTagLine, part: "latch", reason: "拉桿扣住開閘" };
        usedDiff = true;
      } else {
        hl = ulItems.length
          ? { line: ulTagLine, part: ulSlots[0] || "bridge-1", reason: "ul 不再表先後" }
          : olItems.length
            ? { line: olLineMap[olSlots[0]] || 2, part: olSlots[0], reason: "ol 照槽序編號" }
            : { line: 1, part: "stair-1", reason: "把石頭放上架" };
      }
    } else if (r === "5") {
      file = "shifts.html"; title = "兩班值夜表";
      const h1 = occupant(at, "base-slot"), ml = occupant(at, "mid-left"), mr = occupant(at, "mid-right");
      const tl = occupant(at, "top-left"), tr = occupant(at, "top-right");
      solved = !!(on.latch && tr);
      const rem5 = diff?.kind === "remove" ? hitSlot : "";
      const leftLabel = ml === "left" ? "白班" : ml === "right" ? "夜班" : "";
      const rightLabel = mr === "left" ? "白班" : mr === "right" ? "夜班" : "";
      const lineMap = {};
      sourceLines = [];
      lineMap["base-slot"] = 1;
      sourceLines.push(h1 ? "<h1>值夜表</h1>" : rem5 === "base-slot" ? "<!-- 已移開 <h1> -->" : "<!-- 待放 <h1> -->");
      lineMap["mid-left"] = sourceLines.length + 1;
      sourceLines.push(ml ? `<h2>${leftLabel}</h2>` : rem5 === "mid-left" ? "<!-- 已移開左 <h2> -->" : "<!-- 待放左 <h2> -->");
      if (tl) { lineMap["top-left"] = sourceLines.length + 1; sourceLines.push("  <h3>點燈</h3>"); }
      else if (rem5 === "top-left") { lineMap["top-left"] = sourceLines.length + 1; sourceLines.push("  <!-- 已移開 <h3> -->"); }
      lineMap["mid-right"] = sourceLines.length + 1;
      sourceLines.push(mr ? `<h2>${rightLabel}</h2>` : rem5 === "mid-right" ? "<!-- 已移開右 <h2> -->" : "<!-- 待放右 <h2> -->");
      if (tr) { lineMap["top-right"] = sourceLines.length + 1; sourceLines.push("  <h3>趕蝙蝠</h3>"); }
      else if (rem5 === "top-right") { lineMap["top-right"] = sourceLines.length + 1; sourceLines.push("  <!-- 已移開 <h3> -->"); }
      const activeSlot5 = hitSlot && lineMap[hitSlot] ? hitSlot : (tr ? "top-right" : tl ? "top-left" : "");
      const c = slot => activeSlot5 === slot ? ' class="hl"' : "";
      body = (h1 ? `<h1${c("base-slot")}>值夜表</h1>` : rem5 === "base-slot" ? '<p class="note hl">（已移開 &lt;h1&gt;）</p>' : '<p class="note">（先立 h1）</p>') +
        (ml ? `<h2${c("mid-left")}>${leftLabel}</h2>` : rem5 === "mid-left" ? '<p class="note hl">（左班已移開 &lt;h2&gt;）</p>' : "") +
        (tl ? `<h3${c("top-left")}>點燈</h3>` : rem5 === "top-left" ? '<p class="note hl">（左班已移開 &lt;h3&gt;）</p>' : "") +
        (mr ? `<h2${c("mid-right")}>${rightLabel}</h2>` : rem5 === "mid-right" ? '<p class="note hl">（右班已移開 &lt;h2&gt;）</p>' : "") +
        (tr ? `<h3${c("top-right")}>趕蝙蝠</h3>` : rem5 === "top-right" ? '<p class="note hl">（右班已移開 &lt;h3&gt;）</p>' : "") +
        '<p class="note">同一顆 h3 放在哪座塔，就掛在哪一班底下。</p>';
      wallBlocks = [
        { kind: "h1", text: h1 ? "值夜表" : "待放 h1", dim: !h1 },
        { kind: "h2", text: ml ? `${leftLabel}${tl ? " › 點燈" : ""}` : "左班空", dim: !ml },
        { kind: "h2", text: mr ? `${rightLabel}${tr ? " › 趕蝙蝠" : ""}` : "右班空", dim: !mr },
      ];
      if (hitSlot && lineMap[hitSlot]) {
        const verb = diff.kind === "remove" ? "移開" : "更新";
        hl = { line: lineMap[hitSlot], part: hitSlot, reason: diff.kind === "remove" ? `移開 ${remTag}` : hitSlot === "top-right" ? "h3 移到右班" : hitSlot === "top-left" ? "h3 掛在左班" : `${verb} ${slotTag("stack", r, hitSlot)}` };
        usedDiff = true;
      } else {
        hl = tr ? { line: lineMap["top-right"] || sourceLines.length, part: "top-right", reason: "h3 移到右班" }
          : tl ? { line: lineMap["top-left"] || 3, part: "top-left", reason: "h3 掛在左班" }
            : { line: 1, part: "base-slot", reason: "先分成兩班" };
      }
    } else if (r === "7") {
      file = "cleanup.html"; title = "大掃除分工";
      const s1 = occupant(at, "stair-1"), s2 = occupant(at, "stair-2"), s3 = occupant(at, "stair-3");
      const m = occupant(at, "mount"), b1 = occupant(at, "bridge-1"), b2 = occupant(at, "bridge-2");
      const gotKey = !!seen.key;
      const thirdItemReason = gotKey ? "拆橋補回第三項" : "放入第三項 <li>";
      solved = !!(gotKey && s3 && !m);
      const rem7 = diff?.kind === "remove" ? hitSlot : "";
      frameHeight = rem7 ? 235 : 205;
      const subPairs = [["bridge-1", b1], ["bridge-2", b2]].filter(([, v]) => v);
      const subItems = subPairs.map(([, i]) => i === "three" ? "掃把" : "水桶");
      const lineMap = {};
      sourceLines = ["<ol>"];
      lineMap["stair-1"] = sourceLines.length + 1;
      sourceLines.push(s1 ? "  <li>搬桌</li>" : rem7 === "stair-1" ? "  <!-- 已移開 <li> -->" : "  <!-- 第一項空 -->");
      lineMap["stair-2"] = sourceLines.length + 1;
      sourceLines.push(s2 ? (m ? "  <li>清溝<ul>" : "  <li>清溝</li>") : rem7 === "stair-2" ? "  <!-- 已移開 <li> -->" : "  <!-- 第二項空 -->");
      if (m) {
        lineMap["mount"] = sourceLines.length + 1;
        let pushedSub = false;
        for (const [slKey, val] of [["bridge-1", b1], ["bridge-2", b2]]) {
          if (val) {
            lineMap[slKey] = sourceLines.length + 1;
            sourceLines.push(`    <li>${val === "three" ? "掃把" : "水桶"}</li>`);
            pushedSub = true;
          } else if (rem7 === slKey) {
            lineMap[slKey] = sourceLines.length + 1;
            sourceLines.push("    <!-- 已移開 <li> -->");
            pushedSub = true;
          }
        }
        if (!pushedSub) {
          lineMap["bridge-1"] = sourceLines.length + 1;
          lineMap["bridge-2"] = sourceLines.length + 1;
          sourceLines.push("    <!-- 子清單空 -->");
        }
        sourceLines.push("  </ul></li>");
      } else if (rem7 === "mount") {
        lineMap["mount"] = sourceLines.length + 1;
        sourceLines.push("    <!-- 已拆下子清單 <ul> -->");
      }
      if (s3) { lineMap["stair-3"] = sourceLines.length + 1; sourceLines.push("  <li>鎖門</li>"); }
      else if (rem7 === "stair-3") { lineMap["stair-3"] = sourceLines.length + 1; sourceLines.push("  <!-- 已移開第三項 <li> -->"); }
      sourceLines.push("</ol>");
      const activeSlot7 = hitSlot || (m ? (subPairs[0]?.[0] || "mount") : s3 ? "stair-3" : "");
      const subRemoved = m && (rem7 === "bridge-1" || rem7 === "bridge-2");
      const inner = m
        ? (subPairs.length
          ? `<ul>${subPairs.map(([sl, i]) => `<li${!rem7 && activeSlot7 === sl ? ' class="hl"' : ""}>${i === "three" ? "掃把" : "水桶"}</li>`).join("")}</ul>`
          : `<p class="note${!rem7 && activeSlot7 === "mount" ? " hl" : ""}">（子清單 &lt;ul&gt; 目前空著）</p>`)
        : "";
      const hasAnyLi = !!(s1 || s2 || s3);
      const remNote7 = hasAnyLi && rem7 === "stair-1" ? '<p class="note hl">（已移開第一項 &lt;li&gt;）</p>'
        : hasAnyLi && rem7 === "stair-2" ? '<p class="note hl">（已移開第二項 &lt;li&gt;）</p>'
          : hasAnyLi && rem7 === "stair-3" ? '<p class="note hl">（已移開第三項 &lt;li&gt;）</p>'
            : rem7 === "mount" && !m ? '<p class="note hl">（已拆下子清單 &lt;ul&gt;）</p>'
              : subRemoved ? '<p class="note hl">（子清單已移開 &lt;li&gt;）</p>' : "";
      body = (hasAnyLi
        ? `<ol>` +
          (s1 ? `<li${!rem7 && activeSlot7 === "stair-1" ? ' class="hl"' : ""}>搬桌</li>` : "") +
          (s2 ? `<li${!rem7 && activeSlot7 === "stair-2" ? ' class="hl"' : ""}>清溝${inner}</li>` : "") +
          (s3 ? `<li${!rem7 && activeSlot7 === "stair-3" ? ' class="hl"' : ""}>鎖門</li>` : "") +
          `</ol>`
        : `<p class="note${rem7 ? " hl" : ""}">（&lt;ol&gt; 清單空著${rem7 ? `・已移開 ${esc(remTag)}` : ""}）</p>`) +
        remNote7 +
        '<p class="note">本章的 li 放在 ol 或 ul 裡；子清單 ul 裝在第二個 li 裡面。</p>';
      wallBlocks = [
        { kind: "ol", text: [s1 && "1.搬桌", s2 && "2.清溝", s3 && "3.鎖門"].filter(Boolean).join(" ") || "清單空著", dim: !s1 && !s2 && !s3 },
        { kind: "ul", text: m ? `子清單：${subItems.join("、") || "空"}` : "無子清單", dim: !m },
      ];
      if (hitSlot && lineMap[hitSlot]) {
        hl = { line: lineMap[hitSlot], part: hitSlot, reason: diff.kind === "remove" ? `移開 ${remTag}` : hitSlot === "mount" ? "子清單在 li 內" : hitSlot === "stair-3" ? thirdItemReason : `更新 ${slotTag("stack", r, hitSlot)}` };
        usedDiff = true;
      } else {
        hl = m
          ? { line: lineMap["mount"] || 4, part: "mount", reason: "子清單在 li 內" }
          : s3
            ? { line: lineMap["stair-3"], part: "stair-3", reason: thirdItemReason }
            : { line: 1, part: "stair-1", reason: "排好主清單" };
      }
    } else if (r === "8") {
      file = "guide.html"; title = "石骨城導覽";
      const wh = occupant(at, "whole");
      const sl = occupant(at, "split-left"), sr = occupant(at, "split-right");
      const h1 = occupant(at, "base-slot"), h2 = occupant(at, "mid-slot"), h3 = occupant(at, "top-slot");
      const m = occupant(at, "bridge-mount"), core = occupant(at, "bridge-core");
      solved = !!(sl && sr && h3 && core);
      const rem8 = diff?.kind === "remove" ? hitSlot : "";
      frameHeight = rem8 ? 245 : 230;
      const lineMap = {};
      sourceLines = [];
      if (wh) {
        lineMap.whole = sourceLines.length + 1;
        sourceLines.push("<!-- 全框壓住石座 -->");
      } else if (rem8 === "whole") {
        lineMap.whole = sourceLines.length + 1;
        sourceLines.push("<!-- 已拆下全框 <p> -->");
      } else {
        if (sl) { lineMap["split-left"] = sourceLines.length + 1; sourceLines.push("<p>城門簡介</p>"); }
        else if (rem8 === "split-left") { lineMap["split-left"] = sourceLines.length + 1; sourceLines.push("<!-- 已移開 <p> -->"); }
        if (sr) { lineMap["split-right"] = sourceLines.length + 1; sourceLines.push("<p>參觀須知</p>"); }
        else if (rem8 === "split-right") { lineMap["split-right"] = sourceLines.length + 1; sourceLines.push("<!-- 已移開 <p> -->"); }
        if (!sl && !sr && rem8 !== "split-left" && rem8 !== "split-right") {
          sourceLines.push("<!-- 待放兩段 <p> -->");
        }
      }
      if (h1) { lineMap["base-slot"] = sourceLines.length + 1; sourceLines.push("<h1>石骨城導覽</h1>"); }
      else if (rem8 === "base-slot") { lineMap["base-slot"] = sourceLines.length + 1; sourceLines.push("<!-- 已移開 <h1> -->"); }
      if (h2) { lineMap["mid-slot"] = sourceLines.length + 1; sourceLines.push("<h2>高塔區</h2>"); }
      else if (rem8 === "mid-slot") { lineMap["mid-slot"] = sourceLines.length + 1; sourceLines.push("<!-- 已移開 <h2> -->"); }
      if (h3) { lineMap["top-slot"] = sourceLines.length + 1; sourceLines.push("<h3>觀景台</h3>"); }
      else if (rem8 === "top-slot") { lineMap["top-slot"] = sourceLines.length + 1; sourceLines.push("<!-- 已移開 <h3> -->"); }
      if (m) {
        lineMap["bridge-mount"] = sourceLines.length + 1;
        lineMap["bridge-core"] = sourceLines.length + 1;
        sourceLines.push(`<ul>${core ? "<li>觀景橋芯</li>" : rem8 === "bridge-core" ? "<!-- 已移開 <li> -->" : "<!-- 待放一項 -->"}</ul>`);
      } else if (rem8 === "bridge-mount") {
        lineMap["bridge-mount"] = sourceLines.length + 1;
        sourceLines.push("<!-- 已移開 <ul> -->");
      }
      if (!sourceLines.length) sourceLines = ["<!-- 拆開整框露出石座 -->"];
      const fallbackSlot8 = core ? "bridge-core"
        : m ? "bridge-mount"
          : h3 ? "top-slot"
            : h2 ? "mid-slot"
              : h1 ? "base-slot"
                : (sl && sr) ? "split-right"
                  : sl ? "split-left"
                    : sr ? "split-right"
                      : "";
      const activeSlot8 = hitSlot && lineMap[hitSlot] ? hitSlot : fallbackSlot8;
      const c = slot => activeSlot8 === slot ? ' class="hl"' : "";
      const pPart8 = wh
        ? `<p class="err${activeSlot8 === "whole" ? " hl" : ""}">全框壓住石座，還沒分成兩段 p。</p>`
        : rem8 === "whole"
          ? '<p class="note hl">（已拆下全框 &lt;p&gt;，可分成兩段 &lt;p&gt;）</p>'
          : (sl ? `<p${c("split-left")}>城門簡介</p>` : rem8 === "split-left" ? '<p class="note hl">（已移開 &lt;p&gt;）</p>' : "") +
            (sr ? `<p${c("split-right")}>參觀須知</p>` : rem8 === "split-right" ? '<p class="note hl">（已移開 &lt;p&gt;）</p>' : "") +
            (!sl && !sr && rem8 !== "split-left" && rem8 !== "split-right" ? '<p class="note">（全框已拆，待分成兩段 &lt;p&gt;）</p>' : "");
      body = pPart8 +
        (h1 ? `<h1${c("base-slot")}>石骨城導覽</h1>` : rem8 === "base-slot" ? '<p class="note hl">（已移開 &lt;h1&gt;）</p>' : "") +
        (h2 ? `<h2${c("mid-slot")}>高塔區</h2>` : rem8 === "mid-slot" ? '<p class="note hl">（已移開 &lt;h2&gt;）</p>' : "") +
        (h3 ? `<h3${c("top-slot")}>觀景台</h3>` : rem8 === "top-slot" ? '<p class="note hl">（已移開 &lt;h3&gt;）</p>' : "") +
        (m ? (core ? `<ul><li${c("bridge-core")}>觀景橋芯</li></ul>` : `<p class="note${(activeSlot8 === "bridge-core" || activeSlot8 === "bridge-mount") ? " hl" : ""}">${rem8 === "bridge-core" ? "（&lt;ul&gt; 已移開 &lt;li&gt;）" : "（&lt;ul&gt; 目前空著，待放一項 &lt;li&gt;）"}</p>`) : rem8 === "bridge-mount" ? '<p class="note hl">（已移開 &lt;ul&gt;）</p>' : "") +
        '<p class="note">本房橋芯只有一顆，ul 裡只列一項景點。</p>';
      wallBlocks = [
        { kind: "p", text: sl && sr ? "兩段簡介已分" : wh ? "全框壓住石座" : sl ? "左段已放・補右段 p" : sr ? "右段已放・補左段 p" : "待放兩段 p", dim: !(sl && sr), err: !!wh },
        { kind: "h1", text: [h1 && "h1", h2 && "h2", h3 && "h3"].filter(Boolean).join(" › ") || "標題待疊", dim: !h1 },
        { kind: "ul", text: core ? "• 觀景橋芯（1項）" : "景點待放", dim: !core },
      ];
      if (hitSlot && lineMap[hitSlot]) {
        hl = { line: lineMap[hitSlot], part: hitSlot, reason: diff.kind === "remove" ? `移開 ${remTag}` : hitSlot === "bridge-core" ? "景點 li 就位" : `更新 ${slotTag("stack", r, hitSlot)}` };
        usedDiff = true;
      } else {
        hl = core ? { line: lineMap["bridge-core"] || sourceLines.length, part: "bridge-core", reason: "景點 li 就位" }
          : m ? { line: lineMap["bridge-mount"] || sourceLines.length, part: "bridge-mount", reason: "已掛<ul>，補<li>" }
            : h3 ? { line: lineMap["top-slot"] || 1, part: "top-slot", reason: "三級標題就位" }
              : h2 ? { line: lineMap["mid-slot"] || 1, part: "mid-slot", reason: "已有<h2>，補<h3>" }
                : h1 ? { line: lineMap["base-slot"] || 1, part: "base-slot", reason: "已有<h1>，補<h2>" }
                  : sl && sr ? { line: lineMap["split-right"] || 2, part: "split-right", reason: "雙 p 露出石座" }
                    : sl ? { line: lineMap["split-left"] || 1, part: "split-left", reason: "左段已放，補右段 p" }
                      : sr ? { line: lineMap["split-right"] || 1, part: "split-right", reason: "右段已放，補左段 p" }
                        : !wh ? { line: 1, part: "split-left", reason: "全框已拆，放入兩段 p" }
                          : { line: 1, part: "whole", reason: "先拆全框成雙 p" };
      }
    }

    const finalHl = (!usedDiff && !error && !solved) ? diffHighlight("stack", r, prev, st, hl) : hl;
    if (finalHl.line === 0) finalHl.line = hl.line;
    return {
      zone: "stack", roomId: r, key: `stack-${r}`, file, title, solved, error,
      sourceLines: sourceLines.slice(0, 8),
      html: wrapHtml(title, body),
      wallBlocks,
      highlight: { ...finalHl, reason: clip(finalHl.reason || hl.reason) },
      demoNotice,
      frameHeight,
    };
  }

  return { renderStack };
};
if (typeof module === "object" && module.exports) module.exports = Ch1BoardStack;
else globalThis.Ch1BoardStack = Ch1BoardStack;
