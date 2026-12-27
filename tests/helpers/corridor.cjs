/* v84 大地圖上線後，信使長廊只在分區程式缺檔時當備援。require 這支的舊測試，測的是長廊本身（門、寶箱、背景、復活），
   或拿長廊當練功場量角色招式：讓它們照舊在長廊上跑，檢查內容一條不改。
   大地圖上的對應行為看 trunk-v84、journey-v82、slots-v70、resume-v82、load-v82、pass-v82。 */
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const useCorridor = () => addEventListener('DOMContentLoaded', () => { if (typeof CASTLE !== 'undefined') CASTLE.on = false; });
const chromium = playwright.chromium;
const patch = async context => { await context.addInitScript(useCorridor); return context; };
const { launch, launchPersistentContext } = chromium;
chromium.launchPersistentContext = async (...args) => patch(await launchPersistentContext.apply(chromium, args));
chromium.launch = async (...args) => {
  const browser = await launch.apply(chromium, args), newContext = browser.newContext.bind(browser), newPage = browser.newPage.bind(browser);
  browser.newContext = async (...a) => patch(await newContext(...a));
  browser.newPage = async (...a) => { const page = await newPage(...a); await page.addInitScript(useCorridor); return page; };
  return browser;
};
