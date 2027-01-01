/* 第 1 章石板：石巨人之廳的盤面轉成真的 HTML 原始碼與畫面。共用的標籤表在 ch1-board.js。 */
"use strict";
const Ch1BoardGiant = ({ occupant, esc, detectDiff, itemTag, slotTag, clip, diffItemLabel, diffHighlight, wrapHtml }) => {

  const BODY_TAG = { head: "<header>", body: "<main>", foot: "<footer>", bag: "" };

  const BODY_CLOSE = { head: "</header>", body: "</main>", foot: "</footer>" };

  const BODY_TEXT = { head: "石城公所", body: "入廳辦理事項", foot: "頁尾：工務所", bag: "（工具袋・非標籤）" };

  const GIANT_VAL = {
    gauge: "3", gauge_alt: "3", name: "日徽",
    g_1: "1", g_2: "2", g_3: "3", g_4: "4", g_5: "5",
    n_ok: "日徽", n_chip: "日徽(缺)",
  };

  const GIANT_ERR_TEXT = {
    too_high: "合計超過 6（公所規定）",
    too_low: "合計不足 5（公所規定）",
    chipped: "日徽須完整（公所規定）",
    wrong_shape: "型別與槽位不符",
    missing_required: "必填欄不可空",
    wrong_emblem: "徽記不合（公所規定）",
    wrong_mark: "刻痕不合",
  };

  const GIANT_ERR_SHORT = {
    too_high: "合計超6公所規定",
    too_low: "合計不足公所規定",
    chipped: "公所規定徽記缺角",
    wrong_shape: "型別與槽位不符",
    missing_required: "必填欄不可空",
    wrong_emblem: "公所規定徽記不合",
    wrong_mark: "刻痕與槽位不符",
  };

  const isNumItem = id => ["gauge", "gauge_alt", "g_1", "g_2", "g_3", "g_4", "g_5"].includes(id);

  function resolveGiantErrReason(at, errSlot, errReason) {
    if (errReason === "too_low" && errSlot && !occupant(at, errSlot)) return "missing_required";
    return errReason;
  }

  function renderGiantInput(id, label, expectedType, required, occ, activeErrId, hitId, compact = false) {
    const raw = occ ? (GIANT_VAL[occ] || occ) : "";
    const badType = expectedType === "number" && occ && !isNumItem(occ);
    const badText = expectedType === "text" && occ && isNumItem(occ);
    const mismatch = badType || badText;
    const isErr = activeErrId === id;
    const isHl = !isErr && hitId === id;
    const cls = [required ? "req" : "", isErr ? "err" : isHl ? "hl" : ""].filter(Boolean).join(" ");
    const domVal = badType ? "" : raw;
    const extraBadge = isErr && badType
      ? `<span class="badge bad-tag">${compact ? `「${esc(raw)}」非數字` : `放入「${esc(raw)}」非數字`}</span>`
      : isErr && badText
        ? `<span class="badge bad-tag">${compact ? `「${esc(raw)}」非徽記` : `放入數字「${esc(raw)}」非徽記`}</span>`
        : !isErr && mismatch
          ? `<span class="badge">${compact ? `放「${esc(raw)}」` : `目前放入「${esc(raw)}」`}</span>`
          : required
            ? `<span class="badge">${compact ? "必填" : "required"}</span>`
            : '<span class="badge">選填</span>';
    return `<label for="${esc(id)}">${esc(label)} <input tabindex="-1" id="${esc(id)}" type="${expectedType}"${required ? " required" : ""}${cls ? ` class="${cls}"` : ""} readonly value="${esc(domVal)}"> ${extraBadge}</label>`;
  }

  function renderGiant(r, st, prev) {
    const at = st.at, on = st.on, seen = st.seen;
    const diff = detectDiff(prev, st);
    const hitSlot = diff?.kind === "put" ? diff.to : diff?.kind === "remove" ? diff.from : "";
    let file = "hall.html", title = "石巨人之廳", sourceLines = [], body = "", wallBlocks = [], error = false, solved = false, demoNotice = "", tabs = null, frameHeight = 205;
    let hl = { line: 1, part: "", reason: "等待組裝" };
    let usedDiff = false;

    if (r === "2") {
      file = "index.html"; title = "公所首頁";
      const top = occupant(at, "slot_head"), mid = occupant(at, "slot_body"), bot = occupant(at, "slot_foot");
      const orderOk = top === "head" && mid === "body" && bot === "foot";
      const isWrongAt = (slot, occ) => !!occ && ((slot === "slot_head" && occ !== "head") || (slot === "slot_body" && occ !== "body") || (slot === "slot_foot" && occ !== "foot"));
      const firstWrongSlot = seen.wobble?.[0]
        || (hitSlot && isWrongAt(hitSlot, occupant(at, hitSlot)) ? hitSlot : "")
        || [["slot_head", top], ["slot_body", mid], ["slot_foot", bot]].find(([sl, oc]) => isWrongAt(sl, oc))?.[0]
        || "";
      error = !!(seen.wobble?.length) || !!firstWrongSlot;
      solved = !!(seen.awake && orderOk);
      const line = occ => occ ? `${BODY_TAG[occ]}${BODY_TEXT[occ]}${BODY_CLOSE[occ]}` : "<!-- 空槽 -->";
      sourceLines = [line(top), line(mid), line(bot)];
      const el = (occ, pos, slot) => {
        if (!occ) return `<div class="box${hitSlot === slot ? " hl" : ""}" style="color:#94a3b8">（${pos === "top" ? "上槽" : pos === "mid" ? "中槽" : "下槽"}空）</div>`;
        const wrong = isWrongAt(slot, occ);
        const tagName = occ === "head" ? "header" : occ === "body" ? "main" : "footer";
        const cls = wrong ? "err" : hitSlot === slot ? "hl" : "";
        return `<${tagName}${cls ? ` class="${cls}"` : ""}><span class="badge">${esc(BODY_TAG[occ])}</span> ${BODY_TEXT[occ]}</${tagName}>`;
      };
      body = el(top, "top", "slot_head") + el(mid, "mid", "slot_body") + el(bot, "bot", "slot_foot") +
        '<p class="note">沒有另外設定樣式時，寫在前面的先出現，標籤名不會自動排位置。</p>';
      wallBlocks = [
        { kind: "sec", text: top ? `上：${BODY_TAG[top]}` : "上槽空", err: isWrongAt("slot_head", top), dim: !top },
        { kind: "sec", text: mid ? `中：${BODY_TAG[mid]}` : "中槽空", err: isWrongAt("slot_body", mid), dim: !mid },
        { kind: "sec", text: bot ? `下：${BODY_TAG[bot]}` : "下槽空", err: isWrongAt("slot_foot", bot), dim: !bot },
      ];
      const map2 = { slot_head: 1, slot_body: 2, slot_foot: 3 };
      if (!error && hitSlot && map2[hitSlot]) {
        const reason = diff.kind === "remove"
          ? `移開 ${itemTag("giant", r, diff.item) || slotTag("giant", r, hitSlot)}`
          : `放入 ${slotTag("giant", r, hitSlot)}`;
        hl = { line: map2[hitSlot], part: hitSlot, reason };
        usedDiff = true;
      } else {
        hl = solved ? { line: 1, part: "slot_head", reason: "語意順序正確" }
          : error ? { line: map2[firstWrongSlot] || 1, part: firstWrongSlot || "slot_head", reason: "照錯的順序顯示" }
            : { line: 1, part: "slot_head", reason: "放對頭身腳順序" };
      }
    } else if (r === "3") {
      file = "visitor.html"; title = "訪客登記";
      const core = occupant(at, "slot_body"), num = occupant(at, "slot_gold_round"), sq = occupant(at, "slot_square");
      const numVal = num ? (GIANT_VAL[num] || num) : "";
      const sqVal = sq ? (GIANT_VAL[sq] || sq) : "";
      const errSlot = seen.firstError?.slot;
      const dispReason = resolveGiantErrReason(at, errSlot, seen.firstError?.reason);
      const numMismatch = !!(num && !isNumItem(num));
      const sqMismatch = !!(sq && isNumItem(sq));
      const activeErrSlot = errSlot || (numMismatch ? "slot_gold_round" : sqMismatch ? "slot_square" : "");
      const activeErrId = activeErrSlot === "slot_gold_round" ? "qty" : activeErrSlot === "slot_square" ? "seal" : "";
      error = !!activeErrSlot;
      solved = !!(seen.awake && core === "body" && num && isNumItem(num));
      frameHeight = errSlot ? 248 : 205;
      if (errSlot && dispReason === "missing_required") {
        demoNotice = "示範提示：請填寫這一格";
      } else if (errSlot && dispReason) {
        demoNotice = `第一個錯處：${GIANT_ERR_TEXT[dispReason] || "有錯處"}`;
      }
      sourceLines = [
        "<form>",
        `  <label for="qty">人數</label>`,
        `  <input id="qty" type="number" value="${numVal}" required>${numMismatch ? " <!-- 非數字 -->" : ""}`,
        `  <label for="seal">日徽</label>`,
        `  <input id="seal" type="text" value="${sqVal}">`,
        `  <button type="submit">送出</button>`,
        "</form>",
      ];
      if (!error && (hitSlot === "slot_gold_round" || hitSlot === "slot_square")) {
        const isRem = diff.kind === "remove";
        hl = { line: hitSlot === "slot_gold_round" ? 3 : 5, part: hitSlot, reason: isRem ? clip(`移開${diffItemLabel("giant", r, diff.item)}`) : (hitSlot === "slot_gold_round" ? `填入人數 ${numVal || "空"}` : `填入日徽 ${sqVal || "空"}`) };
        usedDiff = true;
      } else {
        hl = errSlot === "slot_gold_round"
          ? { line: 3, part: "slot_gold_round", reason: clip(GIANT_ERR_SHORT[dispReason] || "型別與槽位不符") }
          : errSlot === "slot_square"
            ? { line: 5, part: "slot_square", reason: clip(GIANT_ERR_SHORT[dispReason] || "型別與槽位不符") }
            : numMismatch ? { line: 3, part: "slot_gold_round", reason: "型別與槽位不符" }
              : sqMismatch ? { line: 5, part: "slot_square", reason: "型別與槽位不符" }
                : solved ? { line: 6, part: "wake", reason: "登記送出成功" }
                  : { line: 3, part: "slot_gold_round", reason: "人數必填，日徽可空" };
      }
      const btnHl3 = !error && hl.part === "wake";
      const activeHitId = (!error && !btnHl3) ? (hitSlot === "slot_gold_round" ? "qty" : hitSlot === "slot_square" ? "seal" : "") : "";
      body = `<form>` +
        renderGiantInput("qty", "人數", "number", true, num, activeErrId, activeHitId) +
        renderGiantInput("seal", "日徽", "text", false, sq, activeErrId, activeHitId) +
        `<button tabindex="-1" type="button"${btnHl3 ? ' class="hl"' : ""}>送出</button></form>` +
        (errSlot ? `<p class="err">第一個錯處：${esc(GIANT_ERR_TEXT[dispReason] || "型別與槽位不符")}</p>` : "") +
        '<p class="note">required 只擋沒填；型別由 type 管，number 也收得下負數。</p>';
      wallBlocks = [
        { kind: "inp", text: `人數:${numVal || "未填"} (必填)`, err: activeErrSlot === "slot_gold_round" },
        { kind: "inp", text: `日徽:${sqVal || "略"} (選填)`, err: activeErrSlot === "slot_square", dim: !sq },
      ];
    } else if (r === "4") {
      file = "landmarks.html"; title = "公所地標";
      const s1 = occupant(at, "slot_1"), s2 = occupant(at, "slot_2"), s3 = occupant(at, "slot_3");
      const lit = seen.birdLit || {};
      const litCount = ["slot_1", "slot_2", "slot_3"].filter(id => lit[id]).length;
      solved = litCount === 3;
      error = !!(seen.firstError && seen.firstError.reason !== "empty");
      const tagOf = occ => !occ ? "<!-- 空 -->"
        : occ === "glyph_1" ? "<footer>足紋</footer>"
          : occ === "glyph_2" ? "<main>核心</main>"
            : occ === "glyph_3" ? "<header>冠頂</header>"
              : "<div>素石</div>";
      sourceLines = [tagOf(s1), tagOf(s2), tagOf(s3)];
      const row = (id, occ, expect) => {
        const isLit = !!lit[id];
        const isBlank = occ && occ.startsWith("blank_");
        const tag = !occ ? "div" : occ === "glyph_1" ? "footer" : occ === "glyph_2" ? "main" : occ === "glyph_3" ? "header" : "div";
        const cls = isLit ? "lit" : isBlank ? "err" : hitSlot === id ? "hl" : "skip";
        const txt = !occ ? "空" : occ === "glyph_1" ? "足紋" : occ === "glyph_2" ? "核心" : occ === "glyph_3" ? "冠頂" : "素石";
        return `<${tag} class="${cls}">${expect}：${txt} ${isLit ? "〔地標已亮〕" : isBlank ? "〔鳥飛過・無地標〕" : "〔待拉繩〕"}</${tag}>`;
      };
      body = row("slot_1", s1, "足→footer") + row("slot_2", s2, "核→main") + row("slot_3", s3, "冠→header") +
        '<p class="note">地標讓讀螢幕直接跳區；沒標籤仍可靠標題等找，只是比較慢。</p>';
      wallBlocks = [
        { kind: "sec", text: `footer ${lit.slot_1 ? "已亮" : s1?.startsWith("blank") ? "飛過" : "暗"}`, dim: !lit.slot_1, err: !!s1?.startsWith("blank") },
        { kind: "sec", text: `main ${lit.slot_2 ? "已亮" : s2?.startsWith("blank") ? "飛過" : "暗"}`, dim: !lit.slot_2, err: !!s2?.startsWith("blank") },
        { kind: "sec", text: `header ${lit.slot_3 ? "已亮" : s3?.startsWith("blank") ? "飛過" : "暗"}`, dim: !lit.slot_3, err: !!s3?.startsWith("blank") },
      ];
      const map4 = { slot_1: 1, slot_2: 2, slot_3: 3 };
      if (!error && hitSlot && map4[hitSlot]) {
        const verb = diff.kind === "remove" ? "移開" : "放入";
        hl = { line: map4[hitSlot], part: hitSlot, reason: `${verb} ${itemTag("giant", r, diff.item) || slotTag("giant", r, hitSlot)}` };
        usedDiff = true;
      } else {
        hl = seen.firstError?.reason === "blank_stone"
          ? { line: map4[seen.firstError.slot] || 1, part: seen.firstError.slot, reason: "div 無地標飛過" }
          : litCount ? { line: litCount, part: `slot_${litCount}`, reason: `拉繩亮起 ${litCount} 區` }
            : { line: 1, part: "slot_1", reason: "拉繩才逐一亮起" };
      }
    } else if (r === "5") {
      file = "pass.html"; title = "夜間通行證";
      const s1 = occupant(at, "slot_1"), s2 = occupant(at, "slot_2"), s3 = occupant(at, "slot_3");
      const errSlot = seen.firstError?.slot;
      const dispReason = resolveGiantErrReason(at, errSlot, seen.firstError?.reason);
      const activeErrId = errSlot === "slot_1" ? "l" : errSlot === "slot_2" ? "r" : errSlot === "slot_3" ? "e" : "";
      error = !!errSlot;
      solved = !!seen.awake;
      frameHeight = errSlot ? 255 : 210;
      sourceLines = [
        "<form>",
        `  <label for="l">左爐</label><input id="l" type="number" value="${GIANT_VAL[s1] || ""}" required>`,
        `  <label for="r">右爐</label><input id="r" type="number" value="${GIANT_VAL[s2] || ""}" required>`,
        `  <label for="e">徽記</label><input id="e" type="text" value="${GIANT_VAL[s3] || ""}" required>`,
        "  <button>送出</button>",
        "</form>",
      ];
      const errMsg = seen.firstError ? (GIANT_ERR_TEXT[dispReason] || "有錯處") : "";
      const map5 = { slot_1: 2, slot_2: 3, slot_3: 4 };
      if (!error && hitSlot && map5[hitSlot]) {
        hl = { line: map5[hitSlot], part: hitSlot, reason: diff.kind === "put" ? `填入 ${GIANT_VAL[diff.item] || "物件"}` : clip(`移開${diffItemLabel("giant", r, diff.item)}`) };
        usedDiff = true;
      } else {
        hl = errSlot ? { line: map5[errSlot] || 2, part: errSlot, reason: clip(GIANT_ERR_SHORT[dispReason] || "公所規定先改錯") }
          : solved ? { line: 5, part: "wake", reason: "通行證已核准" }
            : { line: 2, part: "slot_1", reason: "兩爐合計要 5～6" };
      }
      const btnHl5 = !error && hl.part === "wake";
      const activeHitId = (!errSlot && !btnHl5) ? (hitSlot === "slot_1" ? "l" : hitSlot === "slot_2" ? "r" : hitSlot === "slot_3" ? "e" : "") : "";
      body = `<form>` +
        renderGiantInput("l", "左爐", "number", true, s1, activeErrId, activeHitId) +
        renderGiantInput("r", "右爐", "number", true, s2, activeErrId, activeHitId) +
        renderGiantInput("e", "徽記", "text", true, s3, activeErrId, activeHitId) +
        `<button tabindex="-1" type="button"${btnHl5 ? ' class="hl"' : ""}>送出</button></form>` +
        (errMsg ? `<p class="err">第一個錯處：${esc(errMsg)}</p>` : "") +
        '<p class="note">合計 5～6 與完整日徽皆為<b>公所規定</b>，不是 HTML 內建功能。</p>';
      wallBlocks = [
        { kind: "inp", text: `左:${GIANT_VAL[s1] || "空"} 右:${GIANT_VAL[s2] || "空"}`, err: errSlot === "slot_1" || errSlot === "slot_2" },
        { kind: "inp", text: `徽記:${GIANT_VAL[s3] || "空"} (公所規定)`, err: errSlot === "slot_3" },
      ];
      if (errSlot === "slot_1" || errSlot === "slot_2" || errSlot === "slot_3") {
        demoNotice = dispReason === "missing_required" ? "示範提示：請填寫這一格" : `第一個錯處：${errMsg}`;
      }
    } else if (r === "7") {
      file = "two-giants.html"; title = "閘門頁／升空頁";
      const lowAll = occupant(at, "low_foot") === "foot" && occupant(at, "low_body") === "body" && occupant(at, "low_head") === "head";
      const upAll = occupant(at, "up_foot") === "foot" && occupant(at, "up_body") === "body" && occupant(at, "up_head") === "head";
      const latched = !!on.latch_down;
      const bodySlot = /^(low|up)_(foot|body|head)$/;
      const bagIn = bodySlot.test(at.bag);
      const wrongSlot = Object.entries(at).find(([item, slot]) => {
        const expected = bodySlot.exec(slot)?.[2];
        return expected && expected !== item;
      })?.[1];
      solved = !!(latched && upAll && seen.awakeUp);
      error = !!(seen.wobble?.length || wrongSlot);
      const affectedSlot = hitSlot || wrongSlot || seen.wobble?.[0];
      if (affectedSlot) {
        const item = hitSlot ? diff.item : occupant(at, affectedSlot);
        const reason = diff?.kind === "remove" ? `移開 ${diffItemLabel("giant", r, item)}`
          : item === "bag" ? "工具袋非標籤"
            : !item ? "部件尚未就位"
              : `${bodySlot.exec(affectedSlot)?.[2] === item ? "放入" : "錯放"} ${BODY_TAG[item]}`;
        hl = { line: affectedSlot.startsWith("up_") ? 3 : 2, part: affectedSlot, reason };
        usedDiff = true;
      } else if (at.bag === "held" && diff?.item === "bag") {
        hl = { line: 1, part: "bag", reason: "工具袋非標籤" };
        usedDiff = true;
      } else {
        hl = solved ? { line: 3, part: "up_head", reason: "右頁升空完成" }
          : upAll ? { line: 3, part: "up_head", reason: "部件搬至右頁" }
            : latched ? { line: 2, part: "low_head", reason: "左頁蓋門閂已鎖" }
              : { line: 1, part: "", reason: "共用 nav 導覽列" };
      }
      const activeTab = hl.line === 3 ? "lift" : "gate";
      tabs = [
        { id: "gate", label: "閘門頁", active: activeTab === "gate", stamp: latched ? "門閂已鎖" : "", dim: latched && upAll },
        { id: "lift", label: "升空頁", active: activeTab === "lift", stamp: solved ? "已升空" : "", dim: !upAll },
      ];
      sourceLines = [
        '<nav><a href="gate.html">閘門頁</a> <a href="lift.html">升空頁</a></nav>',
        `<section id="gate">${latched ? "門閂已鎖" : lowAll ? "下尊就緒" : "下尊待組"}</section>`,
        `<section id="lift">${upAll ? "上尊就緒" : "上尊待組"}</section>`,
      ];
      body = `<nav${hl.line === 1 ? ' class="hl"' : ""}><a tabindex="-1" href="#gate" class="${activeTab === "gate" ? "on" : "dim"}">閘門頁</a><a tabindex="-1" href="#lift" class="${activeTab === "lift" ? "on" : "dim"}">升空頁</a></nav>` +
        `<div class="grid2">` +
        `<section id="gate" class="${hl.line === 2 ? "hl" : latched && activeTab === "lift" ? "gray" : ""}"><b>閘門頁</b><br>${latched ? '<span class="stamp">門閂已鎖</span>' : lowAll ? "三塊就位" : "待組裝"}</section>` +
        `<section id="lift" class="${hl.line === 3 ? "hl" : "gray"}"><b>升空頁</b><br>${solved ? '<span class="stamp">已升空</span>' : upAll ? "三塊就位" : "待搬部件"}</section></div>` +
        (bagIn ? '<p class="err">工具袋不是 HTML 標籤，裝上去會晃動。</p>' : '<p class="note">&lt;nav&gt; 刻在兩頁共用的導覽列；工具袋不刻字，只是干擾件。</p>');
      wallBlocks = [
        { kind: "nav", text: "<nav> 閘門頁｜升空頁" },
        { kind: "sec", text: `左：${latched ? "門閂已鎖" : lowAll ? "就緒" : "待組"}`, dim: latched && upAll },
        { kind: "sec", text: `右：${solved ? "已升空" : upAll ? "就緒" : "待組"}`, dim: !upAll },
      ];
    } else if (r === "8") {
      file = "activate.html"; title = "巨人啟用單";
      const h = occupant(at, "slot_head"), b = occupant(at, "slot_body"), f = occupant(at, "slot_foot");
      const pf = occupant(at, "pwr_foot"), pb = occupant(at, "pwr_body"), ph = occupant(at, "pwr_head");
      const errSlot = seen.firstError?.slot;
      const dispReason = resolveGiantErrReason(at, errSlot, seen.firstError?.reason);
      const activeErrId = errSlot === "pwr_foot" ? "l" : errSlot === "pwr_body" ? "e" : errSlot === "pwr_head" ? "r" : "";
      error = !!errSlot || !!(seen.wobble?.length);
      solved = !!seen.awake;
      frameHeight = errSlot ? 245 : 206;
      const structLine = [
        h ? `${BODY_TAG[h]}${BODY_TEXT[h]}${BODY_CLOSE[h]}` : "",
        b ? `${BODY_TAG[b]}${BODY_TEXT[b]}${BODY_CLOSE[b]}` : "",
        f ? `${BODY_TAG[f]}${BODY_TEXT[f]}${BODY_CLOSE[f]}` : "",
      ].filter(Boolean).join("") || "<!-- 缺骨架 -->";
      sourceLines = [
        structLine,
        "<form>",
        `  <label for="l">左爐</label><input id="l" type="number" value="${GIANT_VAL[pf] || ""}" required>`,
        `  <label for="e">徽記</label><input id="e" type="text" value="${GIANT_VAL[pb] || ""}" required>`,
        `  <label for="r">右爐</label><input id="r" type="number" value="${GIANT_VAL[ph] || ""}" required>`,
        "  <button>核准起身</button>",
        "</form>",
      ];
      const errMsg = seen.firstError ? (GIANT_ERR_TEXT[dispReason] || "有錯處") : "";
      const map8 = { slot_head: 1, slot_body: 1, slot_foot: 1, pwr_foot: 3, pwr_body: 4, pwr_head: 5 };
      if (!error && hitSlot && map8[hitSlot]) {
        hl = { line: map8[hitSlot], part: hitSlot, reason: map8[hitSlot] === 1 ? "骨架已更新" : diff.kind === "put" ? `填入 ${GIANT_VAL[diff.item] || "物件"}` : clip(`移開${diffItemLabel("giant", r, diff.item)}`) };
        usedDiff = true;
      } else {
        hl = solved ? { line: 6, part: "wake", reason: "核准起身通過" }
          : errSlot ? { line: map8[errSlot] || 3, part: errSlot, reason: clip(GIANT_ERR_SHORT[dispReason] || "先改第一個錯處") }
            : seen.wobble?.length ? { line: 1, part: seen.wobble[0], reason: "骨架順序有誤" }
              : (pf && ph && pb) ? { line: 6, part: "wake", reason: "拉按鈕送出表單" }
                : { line: 1, part: "slot_head", reason: "組骨架填三必填" };
      }
      const btnHl8 = !error && hl.part === "wake";
      const activeHitId = (!errSlot && !btnHl8) ? (hitSlot === "pwr_foot" ? "l" : hitSlot === "pwr_body" ? "e" : hitSlot === "pwr_head" ? "r" : "") : "";
      const secEl = (occ, slot) => {
        if (!occ) return "";
        const tn = occ === "head" ? "header" : occ === "body" ? "main" : "footer";
        return `<${tn}${!btnHl8 && hitSlot === slot ? ' class="hl"' : ""}><span class="badge ok-tag">${esc(BODY_TAG[occ])}</span>${BODY_TEXT[occ]}</${tn}>`;
      };
      body = `<div class="g8-lands">${secEl(h, "slot_head")}${secEl(b, "slot_body")}${secEl(f, "slot_foot")}${(!h && !b && !f) ? '<div class="box">先組三塊骨架</div>' : ""}</div>` +
        `<form class="g8-form"><div class="g8-fields">` +
        renderGiantInput("l", "左爐", "number", true, pf, activeErrId, activeHitId, true) +
        renderGiantInput("e", "徽記", "text", true, pb, activeErrId, activeHitId, true) +
        renderGiantInput("r", "右爐", "number", true, ph, activeErrId, activeHitId, true) +
        `</div><div class="g8-foot"><button tabindex="-1" type="button"${btnHl8 ? ' class="hl"' : ""}>${solved ? "核准起身 ✓" : "核准起身"}</button>` +
        `<p class="note g8-note">合計 5～6 與完整日徽是<b>公所規定</b>。</p></div></form>` +
        (errMsg ? `<p class="err">第一個錯處：${esc(errMsg)}</p>` : "");
      wallBlocks = [
        { kind: "sec", text: `骨架：${[h, b, f].filter(Boolean).length}/3`, dim: !h || !b || !f },
        { kind: "inp", text: `爐:${GIANT_VAL[pf] || "空"}+${GIANT_VAL[ph] || "空"} 徽:${GIANT_VAL[pb] || "空"}`, err: !!errSlot },
      ];
      if (errSlot) demoNotice = dispReason === "missing_required" ? "示範提示：請填寫這一格" : `第一個錯處：${errMsg}`;
    }

    const finalHl = (!usedDiff && !error && !solved) ? diffHighlight("giant", r, prev, st, hl) : hl;
    if (finalHl.line === 0) finalHl.line = hl.line;
    return {
      zone: "giant", roomId: r, key: `giant-${r}`, file, title, solved, error,
      sourceLines: sourceLines.slice(0, 8),
      html: wrapHtml(title, body),
      wallBlocks,
      highlight: { ...finalHl, reason: clip(finalHl.reason || hl.reason) },
      demoNotice,
      tabs,
      frameHeight,
    };
  }

  return { renderGiant };
};
if (typeof module === "object" && module.exports) module.exports = Ch1BoardGiant;
else globalThis.Ch1BoardGiant = Ch1BoardGiant;
