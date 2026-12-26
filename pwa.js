/* 雲城協奏曲 PWA：service worker 註冊、加入主畫面提示、全螢幕強化。
   目的：手機橫向時避開瀏覽器工具列，加入主畫面後以 fullscreen 啟動。 */
(function () {
  "use strict";

  /* ---- service worker（離線可玩） ---- */
  if ("serviceWorker" in navigator) {
    /* v30：不自動 reload（見 index.html 註解），避免遊戲中閃退回主選單 */
    /* 第一次開遊戲時，service worker 接手前抓過的圖和聲音不會進快取；接手後請它補收，下次離線也在 */
    if (!navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener("controllerchange", function () {
      const urls = performance.getEntriesByType("resource").map(function (e) { return e.name; })
        .filter(function (u) { return u.startsWith(location.origin) && u.includes("/assets/"); });
      navigator.serviceWorker.controller?.postMessage({ type: "KEEP", urls: urls });
    }, { once: true });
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

  const offlineBtn=document.getElementById("downloadOffline"),offlineStatus=document.getElementById("downloadProgress");
  if(offlineBtn){
    if(!navigator.serviceWorker){offlineBtn.disabled=true;offlineStatus.textContent="這個瀏覽器無法下載離線素材。";}
    offlineBtn.addEventListener("click",async()=>{
      offlineBtn.disabled=true;offlineStatus.textContent="正在準備離線下載…";
      let channel,timer;
      const ready=()=>{
        const controller=navigator.serviceWorker.controller;
        if(controller)return Promise.resolve(controller);
        return navigator.serviceWorker.ready.then(reg=>reg.active);
      };
      const finish=message=>{
        clearTimeout(timer);channel?.port1.close();offlineBtn.disabled=false;offlineStatus.textContent=message
      };
      const watchdog=()=>{
        clearTimeout(timer);timer=setTimeout(()=>finish("下載暫停，連線後可按一次繼續。"),25000)
      };
      watchdog();
      try{
        const worker=await ready();
        if(!offlineBtn.disabled)return;
        channel=new MessageChannel();
        channel.port1.onmessage=({data})=>{
          if(data.busy){finish("另一個分頁正在下載，稍後可再試。");return}
          if(data.complete){finish("下載完成，離線也能玩。");return}
          if(data.complete===false){finish("有素材未下載，連線後可再按一次。");return}
          offlineStatus.textContent=`下載中 ${data.done}／${data.total}`;watchdog()
        };
        worker.postMessage({type:"DOWNLOAD_OFFLINE"},[channel.port2])
      }catch{finish("無法開始下載，連線後可再按一次。")}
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
    // 已是全螢幕 App 模式就不用再提示安裝
    ["btnInstallIco"].forEach(function (id) {
      var btn = document.getElementById(id);
      if (btn) btn.classList.toggle("hidden", isStandalone);
    });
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
