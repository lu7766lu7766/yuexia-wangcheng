/* 雲城協奏曲 PWA：service worker 註冊、加入主畫面提示、全螢幕強化。
   目的：手機橫向時避開瀏覽器工具列，加入主畫面後以 fullscreen 啟動。 */
(function () {
  "use strict";

  /* ---- service worker（離線可玩） ---- */
  if ("serviceWorker" in navigator) {
    // 新 SW 接管後自動 reload 一次拿新版；防迴圈：只在原本已有 controller
    // （=更新而非首次安裝）時 reload，且同一版本只 reload 一次
    var hadController = !!navigator.serviceWorker.controller;
    var reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hadController || reloading) return;
      try {
        if (sessionStorage.getItem("yuexia-sw-reloaded-v23")) return;
        sessionStorage.setItem("yuexia-sw-reloaded-v23", "1");
      } catch (e) { /* sessionStorage 不可用時靠 reloading 旗標防迴圈 */ }
      reloading = true;
      window.location.reload();
    });
    window.addEventListener("load", function () {
      // updateViaCache:"none"：SW 腳本本身不吃 HTTP 快取，避免手機卡舊 sw.js 查不到更新
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (reg) {
        reg.update().catch(function () {});
        // 已有 waiting 的新 SW 就叫它立刻接管
        if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
        reg.addEventListener("updatefound", function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener("statechange", function () {
            if (nw.state === "installed" && navigator.serviceWorker.controller) {
              nw.postMessage({ type: "SKIP_WAITING" });
            }
          });
        });
        // 回到前景時再查一次更新（手機切回 App 常見卡舊版情境）
        document.addEventListener("visibilitychange", function () {
          if (document.visibilityState === "visible") reg.update().catch(function () {});
        });
      }).catch(function () {
        /* file:// 或不支援時靜默略過，遊戲照常玩 */
      });
    });
  }

  var isStandalone =
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true; // iOS Safari 加入主畫面後
  var ua = navigator.userAgent || "";
  var isIOS = /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/.test(ua);

  var deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredPrompt = e;
    refreshInstallUI();
  });
  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    closeInstallPanel();
    refreshInstallUI();
  });

  function refreshInstallUI() {
    var btn = document.getElementById("btnInstall");
    if (!btn) return;
    // 已是全螢幕 App 模式就不用再提示安裝
    btn.classList.toggle("hidden", isStandalone);
  }

  function openInstallPanel() {
    var panel = document.getElementById("installPanel");
    if (!panel) return;
    var iosSteps = document.getElementById("installIOS");
    var androidSteps = document.getElementById("installAndroid");
    var genericSteps = document.getElementById("installGeneric");
    if (iosSteps) iosSteps.classList.toggle("hidden", !isIOS);
    if (androidSteps) androidSteps.classList.toggle("hidden", !isAndroid);
    if (genericSteps) genericSteps.classList.toggle("hidden", isIOS || isAndroid);
    var nativeBtn = document.getElementById("btnInstallNative");
    if (nativeBtn) nativeBtn.classList.toggle("hidden", !deferredPrompt);
    panel.classList.remove("hidden");
  }
  function closeInstallPanel() {
    var panel = document.getElementById("installPanel");
    if (panel) panel.classList.add("hidden");
  }

  /* 主選單「加入主畫面」按鈕：Android/Chrome 有原生提示就直接跳，否則開教學面板 */
  window.showInstallHelp = function () {
    if (isStandalone) return;
    if (deferredPrompt && !isIOS) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () { deferredPrompt = null; refreshInstallUI(); });
      return;
    }
    openInstallPanel();
  };
  window.closeInstallHelp = closeInstallPanel;
  window.installNative = function () {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function () {
      deferredPrompt = null;
      closeInstallPanel();
      refreshInstallUI();
    });
  };

  /* ---- 全螢幕強化：切換式、隱藏導覽列、鎖橫向；iPhone Safari 無元素全螢幕時改引導加入主畫面 ---- */
  window.goFullscreen = function () {
    var doc = document;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      var exit = doc.exitFullscreen || doc.webkitExitFullscreen;
      if (exit) exit.call(doc);
      return;
    }
    var el = doc.documentElement;
    var req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) {
      // iPhone Safari：元素全螢幕不可用，加入主畫面才是全螢幕正解
      if (!isStandalone) openInstallPanel();
      return;
    }
    var p;
    try { p = req.call(el, { navigationUI: "hide" }); }
    catch (e) { p = req.call(el); }
    var lockLandscape = function () {
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock("landscape").catch(function () {});
      }
      if (typeof refreshScale === "function") setTimeout(refreshScale, 150);
    };
    if (p && p.then) p.then(lockLandscape).catch(function () {
      // 部分瀏覽器不接受 options，退回無參數再試一次
      try {
        var p2 = req.call(el);
        if (p2 && p2.then) p2.then(lockLandscape).catch(function () {});
      } catch (e) { /* 忽略 */ }
    });
    else lockLandscape();
  };
  document.addEventListener("fullscreenchange", function () {
    if (typeof refreshScale === "function") setTimeout(refreshScale, 120);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", refreshInstallUI);
  } else {
    refreshInstallUI();
  }
})();
