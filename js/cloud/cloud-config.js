"use strict";
/* 線上存檔的專案識別資料（T-93）。都是公開的，不是密鑰；擋人的是資料庫規則（tools/cloud/firestore.rules）。
   管：要連到哪裡。不管：怎麼連（cloud.js）。 */
const CLOUD_CONFIG={
 sdk:"https://www.gstatic.com/firebasejs/13.5.1/", /* 登入元件：按下登入、或這台登入過才載入 */
 signIn:"https://accounts.google.com/o/oauth2/v2/auth",
 google:"982867708642-jjqri4knrlr4vicdooo7mur7jgr22a5m.apps.googleusercontent.com",
 firebase:{apiKey:"AIzaSyCxZlvvutqgnLO3un6pE0UATZaSwecgMzw",authDomain:"yuncheng-e5cd2.firebaseapp.com",projectId:"yuncheng-e5cd2",
  storageBucket:"yuncheng-e5cd2.firebasestorage.app",messagingSenderId:"982867708642",appId:"1:982867708642:web:6474838fc70f4e74eeecbb"}
};
