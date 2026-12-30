"use strict";
/* 第 1 章（v94）牆上石板（248×152）、刻字貼片與 DOM 放大檢視（sandbox="" srcdoc）。
   盤面規則與 HTML 產生全部在 ch1-board.js。 */
const Ch1BoardView = (() => {
  const W = 248, H = 152;
  const AUTO_MS = 2800, LOCK_MS = 800;
  let modal = null;
  let touchRectCache = { at: 0, w: 0, h: 0, rects: [] };

  function getTouchBtnRects() {
    if (typeof document === "undefined") return [];
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const w = window.innerWidth || 0, h = window.innerHeight || 0;
    if (now - touchRectCache.at < 120 && touchRectCache.w === w && touchRectCache.h === h) return touchRectCache.rects;
    const rects = [];
    const els = document.querySelectorAll(".skill-cluster button,#tDash,#tMagic,#tJump,#tAtk,#tGuard,#tSkill,#joyBase,#btnReset,#btnMap,#btnEquip,#btnMenu");
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      let cur = el, vis = true;
      while (cur && cur.nodeType === 1) {
        const cs = getComputedStyle(cur);
        if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) <= 0.01) { vis = false; break; }
        cur = cur.parentElement;
      }
      if (vis) rects.push({ l: r.left, t: r.top, r: r.right, b: r.bottom });
    }
    touchRectCache = { at: now, w, h, rects };
    return rects;
  }

  function hitsTouchRect(s, t, pad = 4) {
    const cam = s.cameras?.main, canvas = s.game?.canvas;
    if (!cam || !canvas || !s.scale?.width || !s.scale?.height) return false;
    const c = canvas.getBoundingClientRect();
    if (c.width <= 0 || c.height <= 0) return false;
    const kx = c.width / s.scale.width, ky = c.height / s.scale.height;
    const b = t.getBounds();
    const box = {
      l: c.left + (b.left - cam.scrollX) * kx - pad,
      t: c.top + (b.top - cam.scrollY) * ky - pad,
      r: c.left + (b.right - cam.scrollX) * kx + pad,
      b: c.top + (b.bottom - cam.scrollY) * ky + pad,
    };
    for (const r of getTouchBtnRects()) {
      if (Math.min(box.r, r.r) - Math.max(box.l, r.l) > 0 && Math.min(box.b, r.b) - Math.max(box.t, r.t) > 0) return true;
    }
    return false;
  }

  /* 物件／槽位上的高對比刻字小貼片（絕不加入 room.plates，避免幹擾原有標題名牌間距檢查） */
  function tag(s, text, opt = {}) {
    if (!text) return null;
    const size = opt.size || 13;
    const bg = opt.bg || "#152036";
    const color = opt.color || "#ffe8a3";
    const t = s.add.text(opt.x || 0, opt.y || 0, text, {
      fontFamily: "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace",
      fontSize: size + "px",
      fontStyle: "bold",
      color,
      backgroundColor: bg,
      stroke: "#090d18",
      strokeThickness: 2,
      align: "center",
      padding: { left: 4, right: 4, top: 2, bottom: 2 },
    }).setOrigin(0.5).setDepth(opt.depth ?? 7.1).setResolution(2);
    return t;
  }

  /* 跟隨目標 sprite 的刻字標籤（在 update 裡 sync） */
  function bindTag(s, sprite, text, opt = {}) {
    if (!text) return null;
    const t = tag(s, text, opt);
    const dy = opt.dy ?? -10;
    const sync = () => {
      if (!t?.scene || !sprite?.scene) return;
      const show = sprite.visible && sprite.alpha > 0.05 && !(opt.hideWhen?.());
      if (!show) { t.setVisible(false); return; }
      const top = sprite.originY === 1 ? sprite.y - sprite.displayHeight : sprite.y - sprite.displayHeight / 2;
      const offY = typeof dy === "function" ? dy(sprite) : dy;
      t.setPosition(sprite.x + (opt.dx || 0), top + offY);
      t.setVisible(opt.avoidTouch ? !hitsTouchRect(s, t) : true);
    };
    sync();
    return { t, sync, destroy: () => t?.destroy() };
  }

  /* ── 牆上小石板（248×152，僅在盤面變化時重繪） ── */
  function mountWall(room, zone, roomId, getState, opt = {}) {
    const s = room.s;
    const x = opt.x ?? (zone === "frames" ? 150 : roomId === "3" ? 740 : 660);
    const y = opt.y ?? (zone === "frames" ? 102 : 112);
    const c = s.add.container(x, y).setDepth(opt.depth ?? 3.18);
    const bg = s.add.graphics();
    const border = s.add.graphics();
    const inner = s.add.graphics();
    const texts = [];
    const hit = s.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.001).setInteractive({ useHandCursor: true });

    const clearTexts = () => {
      while (texts.length) texts.pop().destroy();
    };
    const addTxt = (tx, ty, str, style) => {
      const o = s.add.text(tx, ty, str, style).setResolution(2);
      texts.push(o);
      c.add(o);
      return o;
    };

    const drawFrame = (flashColor = 0xc6a05a, lineW = 3) => {
      bg.clear();
      // 深青石框＋青銅鉚釘＋米白紙底
      bg.fillStyle(0x162233, 0.96).fillRoundedRect(0, 0, W, H, 8);
      bg.fillStyle(0x22334b, 1).fillRoundedRect(4, 4, W - 8, 20, 4);
      bg.fillStyle(0xf5f2e8, 1).fillRoundedRect(10, 26, W - 20, H - 34, 4);
      for (const [rx, ry] of [[8, 8], [W - 8, 8], [8, H - 8], [W - 8, H - 8]]) {
        bg.fillStyle(0xd9b465, 1).fillCircle(rx, ry, 2.5);
      }
      border.clear();
      border.lineStyle(lineW, flashColor, 1).strokeRoundedRect(1, 1, W - 2, H - 2, 8);
    };

    c.add([bg, inner, border, hit]);
    drawFrame();

    let lastSig = "";
    let prevState = null;
    let lastChangedPrev = null;
    let currentView = null;
    let flashTimer = null;

    const clonePlain = st => ({
      at: { ...(st?.at || {}) },
      on: { ...(st?.on || {}) },
      seen: st?.seen ? JSON.parse(JSON.stringify(st.seen)) : {},
    });

    function paint(view) {
      currentView = view;
      clearTexts();
      inner.clear();
      const headColor = view.error ? "#fecaca" : view.solved ? "#bbf7d0" : "#e2e8f0";
      addTxt(12, 6, view.file, {
        fontFamily: "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace",
        fontSize: "11px",
        fontStyle: "bold",
        color: headColor,
      });
      addTxt(W - 12, 6, "點開放大", {
        fontFamily: FLOAT_FONT,
        fontSize: "10px",
        color: "#fde68a",
      }).setOrigin(1, 0);

      // 內容區塊：大字高對比，667×375 仍能辨認結構變化
      let by = 32;
      const blocks = (view.wallBlocks || []).slice(0, 3);
      for (const b of blocks) {
        const bh = b.kind === "h1" ? 28 : 24;
        const fill = b.err ? 0xfee2e2 : b.ok ? 0xdcfce7 : b.dim ? 0xe5e7eb : b.kind === "nav" ? 0xdbeafe : 0xffffff;
        const stroke = b.err ? 0xdc2626 : b.ok ? 0x16a34a : b.kind === "nav" ? 0x2563eb : 0xcbd5e1;
        inner.fillStyle(fill, 1).fillRoundedRect(14, by, W - 28, bh, 4);
        inner.lineStyle(b.err ? 2 : 1, stroke, 1).strokeRoundedRect(14, by, W - 28, bh, 4);
        if (b.kind === "h1") {
          inner.fillStyle(0x35548d, 1).fillRect(14, by, 4, bh);
        }
        const fsize = b.kind === "h1" ? 15 : b.kind === "h2" ? 13 : 12;
        const col = b.err ? "#991b1b" : b.ok ? "#166534" : b.dim ? "#64748b" : "#1e2430";
        addTxt(22, by + bh / 2, b.text, {
          fontFamily: FLOAT_FONT,
          fontSize: fsize + "px",
          fontStyle: b.kind === "h1" || b.kind === "h2" || b.err ? "bold" : "normal",
          color: col,
        }).setOrigin(0, 0.5);
        by += bh + 5;
      }

      // 底部一句原因（≤12 字）
      const rColor = view.error ? "#b91c1c" : view.solved ? "#15803d" : "#27406b";
      addTxt(W / 2, H - 19, view.highlight?.reason || "", {
        fontFamily: FLOAT_FONT,
        fontSize: "12px",
        fontStyle: "bold",
        color: rColor,
        backgroundColor: view.error ? "#fee2e2" : view.solved ? "#dcfce7" : "#ece7da",
        padding: { left: 6, right: 6, top: 2, bottom: 2 },
      }).setOrigin(0.5);

      drawFrame(view.error ? 0xef4444 : view.solved ? 0x22c55e : 0xc6a05a, view.error || view.solved ? 4 : 3);
    }

    function flash(view) {
      if (s.fxReduced || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
      if (flashTimer) { flashTimer.remove(); flashTimer = null; }
      const col = view.error ? 0xef4444 : 0xffdf6b;
      drawFrame(col, 4);
      if (view.error) {
        s.tweens.add({ targets: c, x: { from: x - 3, to: x + 3 }, duration: 75, yoyo: true, repeat: 2, onComplete: () => c.setX(x) });
      }
      flashTimer = s.time.delayedCall(450, () => {
        if (border.scene) drawFrame(view.error ? 0xef4444 : view.solved ? 0x22c55e : 0xc6a05a, view.error || view.solved ? 4 : 3);
      });
    }

    function sync(force = false, opts = {}) {
      if (typeof Ch1Board === "undefined") return null;
      const st = getState();
      if (!st) return null;
      const sig = JSON.stringify([Object.entries(st.at || {}).sort(), Object.entries(st.on || {}).sort(), st.seen]);
      if (!force && sig === lastSig && !opts.solvedJustNow) return currentView;
      const first = !lastSig;
      const sameSig = sig === lastSig;
      const usedPrev = first ? null : (sameSig ? lastChangedPrev : prevState);
      if (!sameSig && !first) lastChangedPrev = prevState;
      lastSig = sig;
      const view = Ch1Board.render(zone, roomId, st, usedPrev);
      prevState = clonePlain(st);
      paint(view);
      if (!first && !sameSig) flash(view);
      if (opts.solvedJustNow) openModal(view, { auto: true });
      return view;
    }

    const onTap = () => {
      if (!currentView || modal) return;
      openModal(currentView, { auto: false });
    };
    hit.on("pointerup", onTap);

    const onKey = e => {
      if (e.code !== "KeyB" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!currentView || modal) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (typeof QuestUi !== "undefined" && QuestUi.open) return;
      if (typeof overlayOpen === "function" && overlayOpen()) return;
      if (!phaserGame?.scene?.isActive?.("Explore")) return;
      e.preventDefault();
      openModal(currentView, { auto: false });
    };
    if (typeof addEventListener === "function") addEventListener("keydown", onKey);

    const api = {
      container: c,
      x, y, w: W, h: H,
      sync,
      getView: () => currentView,
      open: (auto = false) => currentView && openModal(currentView, { auto }),
      dispose() {
        hit.off("pointerup", onTap);
        if (typeof removeEventListener === "function") removeEventListener("keydown", onKey);
        if (flashTimer) { flashTimer.remove(); flashTimer = null; }
        clearTexts();
        c.destroy();
      },
    };
    sync(true);
    return api;
  }

  /* ── 原生 DOM 放大檢視（左原始碼，右 sandbox="" srcdoc 真 HTML） ── */
  function clearGameInput() {
    try { resetBattleInput?.(); } catch (e) {}
    try { resetSceneKeys?.(); } catch (e) {}
  }

  function closeModal() {
    if (!modal) return;
    const m = modal;
    modal = null;
    if (m.timer) clearTimeout(m.timer);
    if (m.keyHandler) removeEventListener("keydown", m.keyHandler, true);
    const panel = $("ch1BoardModal");
    if (panel) {
      panel.classList.add("hidden");
      panel.classList.remove("is-auto", "is-calm");
    }
    $("ch1BoardFrame")?.remove();
    clearGameInput();
    if (m.pausedGame) {
      try { resumeExplore?.(); } catch (e) {}
    }
    try { m.returnFocus?.focus?.(); } catch (e) {}
    m.onClose?.();
  }

  function openModal(view, opt = {}) {
    if (!view || typeof document === "undefined") return false;
    const panel = $("ch1BoardModal");
    if (!panel) return false;
    if (modal) closeModal();

    const auto = !!opt.auto;
    const calm = !!(battleScene?.fxReduced || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    const returnFocus = opt.returnFocus || (document.activeElement instanceof HTMLElement ? document.activeElement : null);

    $("ch1BoardTitle").textContent = view.title || "網頁石板";
    $("ch1BoardFile").textContent = view.file || "";
    const reasonEl = $("ch1BoardReason");
    reasonEl.textContent = view.highlight?.reason || "";
    reasonEl.className = "ch1-board-reason" + (view.error ? " is-err" : view.solved ? " is-ok" : "");

    const codeEl = $("ch1BoardCode");
    const hlLine = view.highlight?.line || 0;
    codeEl.innerHTML = (view.sourceLines || []).map((line, i) => {
      const cls = (i + 1) === hlLine ? (view.error ? " class=\"is-err\"" : " class=\"is-hl\"") : "";
      return `<li${cls}><code>${htmlText(line)}</code></li>`;
    }).join("");

    const demo = $("ch1BoardDemo");
    if (demo) {
      demo.hidden = !view.demoNotice;
      demo.textContent = view.demoNotice ? `（示範）${view.demoNotice}` : "";
    }

    const sr = $("ch1BoardSrText");
    if (sr) {
      sr.textContent = `${view.title}（${view.file}）。原始碼：${(view.sourceLines || []).join(" ")}。目前狀態：${view.highlight?.reason || ""}`;
    }

    const hint = $("ch1BoardHint");
    if (hint) {
      hint.textContent = auto
        ? "解開了！0.8 秒後按任意鍵或點擊關閉（自動收起）"
        : "按 Esc / Enter 或點關閉返回（不會自動收起）";
    }

    const gameVisible = !$("scr-game")?.classList.contains("hidden");
    const pausedGame = gameVisible && !!phaserGame?.scene?.isActive?.("Explore");
    panel.classList.remove("hidden");
    panel.classList.toggle("is-auto", auto);
    panel.classList.toggle("is-calm", calm);
    const host = $("ch1BoardFrameHost");
    if (host) {
      const next = document.createElement("iframe");
      next.id = "ch1BoardFrame";
      next.className = "ch1-board-frame";
      next.title = "網頁預覽";
      next.setAttribute("sandbox", "");
      next.setAttribute("referrerpolicy", "no-referrer");
      next.setAttribute("tabindex", "-1");
      next.style.height = (view.frameHeight || 205) + "px";
      next.srcdoc = view.html || "";
      host.replaceChildren(next);
    }
    clearGameInput();
    if (pausedGame) {
      try { pauseExplore?.(); } catch (e) {}
    }

    const openedAt = performance.now();
    const lockUntil = auto ? openedAt + LOCK_MS : openedAt;
    const keyHandler = e => {
      if (!modal) return;
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      if (performance.now() < modal.lockUntil) {
        if (auto || e.code === "Escape" || e.code === "Enter" || e.code === "Space") {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
        return;
      }
      if (modal.auto || e.code === "Escape" || e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeModal();
      }
    };
    addEventListener("keydown", keyHandler, true);

    modal = {
      auto,
      openedAt,
      lockUntil,
      pausedGame,
      returnFocus,
      onClose: opt.onClose,
      keyHandler,
      timer: auto ? setTimeout(closeModal, AUTO_MS) : null,
      view,
    };

    const closeBtn = $("ch1BoardClose");
    if (closeBtn) {
      closeBtn.onclick = () => {
        if (modal && performance.now() < modal.lockUntil) return;
        closeModal();
      };
      if (!auto) try { closeBtn.focus(); } catch (e) {}
    }
    return true;
  }

  function isOpen() { return !!modal; }
  function getModalState() {
    return modal ? { auto: modal.auto, lockUntil: modal.lockUntil, key: modal.view?.key } : null;
  }

  function openSaved(zone, roomId, triggerEl) {
    if (typeof Ch1Board === "undefined") return false;
    const logic = zone === "stack" ? (typeof PuzzleStack !== "undefined" ? PuzzleStack : null)
      : zone === "frames" ? (typeof PuzzleFrames !== "undefined" ? PuzzleFrames : null)
        : (typeof PuzzleGiant !== "undefined" ? PuzzleGiant : null);
    if (!logic) return false;
    let st = logic.solveState ? logic.solveState(roomId) : null;
    if (!st && typeof ZonePuzzle !== "undefined") {
      const start = logic.start(roomId);
      const path = ZonePuzzle.solve(logic, roomId, start);
      if (path) st = path.reduce((cur, a) => logic.apply(cur, a), start);
    }
    if (!st) st = logic.start(roomId);
    const view = Ch1Board.render(zone, roomId, st, null);
    return openModal(view, { auto: false, returnFocus: triggerEl || null });
  }

  return {
    W, H, AUTO_MS, LOCK_MS,
    tag, bindTag, mountWall, openModal, closeModal, openSaved, isOpen, getModalState,
  };
})();
