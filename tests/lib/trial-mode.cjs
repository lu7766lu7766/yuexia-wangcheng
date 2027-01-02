/* 測試共用：用真正的規則打開／關閉測試模式（假老師 Cloud 狀態＋Teacher.setTrial），不改遊戲本體規則、不連真正的 Firebase。 */
'use strict';

async function install(page) {
  await page.evaluate(async () => {
    if (window.__testTrial) return;
    if (typeof Cloud === 'undefined' && typeof CloudEntry !== 'undefined') await CloudEntry.load();
    const origInfo = Cloud.info, origStatus = Cloud.status;
    const teacherInfo = () => ({ uid: 'test-teacher', role: 'teacher', signedIn: true, email: 'teacher-fixture@example.test' });
    window.__testTeacher = on => {
      if (on) {
        Cloud.info = teacherInfo;
        Cloud.status = () => 'teacher';
      } else {
        Cloud.info = origInfo;
        Cloud.status = origStatus;
      }
      Teacher.syncSession();
    };
    window.__testTrial = on => {
      if (on) {
        Cloud.info = teacherInfo;
        Cloud.status = () => 'teacher';
        Teacher.syncSession();
        return Teacher.setTrial(true);
      }
      Teacher.setTrial(false);
      Cloud.info = origInfo;
      Cloud.status = origStatus;
      Teacher.syncSession();
      return false;
    };
  });
}

async function set(page, on) {
  await install(page);
  return page.evaluate(v => window.__testTrial(v), !!on);
}

async function setTeacher(page, on) {
  await install(page);
  return page.evaluate(v => window.__testTeacher(v), !!on);
}

module.exports = { install, set, setTeacher };
