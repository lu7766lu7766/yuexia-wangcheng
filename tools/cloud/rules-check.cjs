/* 資料庫規則檢查：別人讀不到改不到、不能自己變老師、版次不能倒退、大小有上限。
   套件不放進 repo：先在別的資料夾 npm i firebase-tools firebase @firebase/rules-unit-testing，再
     NODE_PATH=那個資料夾/node_modules firebase emulators:exec --project demo-yuncheng --only firestore "node rules-check.cjs" */
const fs = require('node:fs'), path = require('node:path'), test = require('node:test');
const { initializeTestEnvironment, assertFails: no, assertSucceeds: yes } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, deleteDoc, collection, getDocs, query, where, serverTimestamp, writeBatch } = require('firebase/firestore');
const save = (n, more) => ({ n, run: 'r1', rev: 'a', at: serverTimestamp(), ver: '98', sum: { lv: 3 }, data: '{}', ...more });
const player = (email, more) => ({ cls: '112', seat: 7, name: '同學', email, at: serverTimestamp(), ver: '98', stats: { sec: 60, kills: 3 }, days: { '2027-01-01': 60 }, ...more });

test('資料庫規則', async t => {
  const env = await initializeTestEnvironment({ projectId: 'demo-yuncheng', firestore: { rules: fs.readFileSync(path.join(__dirname, 'firestore.rules'), 'utf8') } });
  t.after(() => env.cleanup());
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'admins/teach'), { on: true }));
  const as = id => env.authenticatedContext(id, { email: id + '@example.test' }).firestore();
  const a = as('amy'), b = as('ben'), teach = as('teach'), guest = env.unauthenticatedContext().firestore();

  await t.test('沒登入什麼都不行', async () => {
    await no(getDoc(doc(guest, 'saves/amy'))); await no(setDoc(doc(guest, 'saves/amy'), save(1))); await no(getDocs(collection(guest, 'players')));
  });
  await t.test('存檔：本人可建、可讀、版次只能加一', async () => {
    await no(setDoc(doc(a, 'saves/amy'), save(5)));
    await yes(setDoc(doc(a, 'saves/amy'), save(1))); await yes(getDoc(doc(a, 'saves/amy')));
    await no(setDoc(doc(a, 'saves/amy'), save(1))); await no(setDoc(doc(a, 'saves/amy'), save(3)));
    await yes(setDoc(doc(a, 'saves/amy'), save(2)));
  });
  await t.test('存檔：別人與老師都讀不到、改不到、刪不掉，也不能列出全部', async () => {
    for (const db of [b, teach]) { await no(getDoc(doc(db, 'saves/amy'))); await no(setDoc(doc(db, 'saves/amy'), save(3))); await no(deleteDoc(doc(db, 'saves/amy'))); await no(getDocs(collection(db, 'saves'))); }
  });
  await t.test('存檔：多塞欄位、太大、型別不對、假時間都不收', async () => {
    await no(setDoc(doc(a, 'saves/amy'), save(3, { extra: 1 }))); await no(setDoc(doc(a, 'saves/amy'), save(3, { data: 'x'.repeat(400001) })));
    await no(setDoc(doc(a, 'saves/amy'), save(3, { data: { a: 1 } }))); await no(setDoc(doc(a, 'saves/amy'), save(3, { at: new Date(0) })));
  });
  await t.test('投入狀況：本人可寫，信箱不能冒用，老師讀得到全班但改不了', async () => {
    await yes(setDoc(doc(a, 'players/amy'), player('amy@example.test'))); await yes(setDoc(doc(b, 'players/ben'), player('ben@example.test', { seat: 8 })));
    await no(setDoc(doc(a, 'players/amy'), player('ben@example.test'))); await no(setDoc(doc(a, 'players/ben'), player('amy@example.test')));
    await no(getDoc(doc(a, 'players/ben'))); await no(getDocs(query(collection(a, 'players'), where('cls', '==', '112'))));
    const all = await yes(getDocs(query(collection(teach, 'players'), where('cls', '==', '112')))); if (all.size !== 2) throw new Error('老師讀到 ' + all.size);
    await no(setDoc(doc(teach, 'players/amy'), player('amy@example.test')));
  });
  await t.test('班級座號格式', async () => {
    await no(setDoc(doc(a, 'players/amy'), player('amy@example.test', { cls: '<b>' }))); await no(setDoc(doc(a, 'players/amy'), player('amy@example.test', { seat: 100 })));
    await no(setDoc(doc(a, 'players/amy'), player('amy@example.test', { seat: '7' })));
  });
  await t.test('不能自己變老師', async () => {
    await no(setDoc(doc(a, 'admins/amy'), { on: true })); await no(getDoc(doc(a, 'admins/teach'))); await no(setDoc(doc(teach, 'admins/amy'), { on: true })); await yes(getDoc(doc(teach, 'admins/teach')));
  });
  await t.test('兩份一起寫、本人可以刪掉自己的', async () => {
    const w = writeBatch(a); w.set(doc(a, 'saves/amy'), save(3)); w.set(doc(a, 'players/amy'), player('amy@example.test')); await yes(w.commit());
    await yes(deleteDoc(doc(a, 'saves/amy'))); await yes(deleteDoc(doc(a, 'players/amy')));
  });
});
