/* Settings — theme, reminders, backup. */
"use strict";

SCREENS.settings = { tab: "", html: settingsScreen, wire: wireSettings };

function settingsScreen() {
  var perm = (typeof Notification !== "undefined") ? Notification.permission : "unsupported";
  var theme = doc.profile.theme || "dark", stale = FT.backupStale(doc.lastExportAt);
  return {
    head: backHead("הגדרות", "home"),
    body: '<div class="card"><h2 class="cardTitle">מראה</h2><div class="seg">' +
      [["light", "יום"], ["dark", "לילה"], ["auto", "לפי הטלפון"]].map(function (o) {
        return '<button class="segBtn" data-theme="' + o[0] + '" aria-pressed="' + (theme === o[0]) + '">' + o[1] + '</button>';
      }).join("") + '</div></div>' +

      '<div class="card"><div class="cardHead"><h2 class="cardTitle">תזכורות</h2><span class="hint">' +
      { granted: "פעילות", denied: "חסומות בדפדפן", unsupported: "לא נתמך" , "default": "כבויות" }[perm] + '</span></div>' +
      (perm === "granted"
        ? '<label class="fieldRow">שקילה יומית<input type="time" id="weighTime" value="' + esc(doc.reminders.weighIn) + '"/></label>'
        : '<button class="btn quiet" id="askNotif">הפעלת תזכורות</button><div class="note">עובד רק כשהאפליקציה מותקנת במסך הבית.</div>') + '</div>' +

      '<div class="card"><h2 class="cardTitle">גיבוי</h2><div class="' + (stale ? "warnText" : "note") + '">' +
      (doc.lastExportAt ? "גיבוי אחרון: " + n(fmtDate(FT.todayISO(new Date(doc.lastExportAt)))) + (stale ? ", לפני יותר מ־" + n(10) + " ימים." : "")
                        : "עוד לא גיבית. הנתונים נמצאים רק בטלפון הזה.") + '</div>' +
      '<div class="btnRow"><button class="btn primary grow" id="exportBtn">ייצוא גיבוי</button><button class="btn quiet grow" id="importBtn">ייבוא</button></div>' +
      '<input type="file" id="importFile" accept="application/json" hidden/></div>' +

      '<div class="foot full">גבולות השלבים הם ערכים טיפוסיים ואינם אישיים. לא ייעוץ רפואי. הנתונים נשמרים בטלפון הזה בלבד. ' +
      n("v" + FT.APP_VERSION) + '</div>'
  };
}

function wireSettings() {
  /* button[data-theme], NOT [data-theme]: applyTheme() puts data-theme on
     <html> itself, so the bare attribute selector matched the ROOT element and
     installed this handler on it. Every click anywhere then bubbled to <html>
     and triggered a full render(), which destroyed any open native picker
     within the same click. */
  each("button[data-theme]", function (b) {
    b.onclick = function () {
      doc.profile.theme = b.getAttribute("data-theme");
      persist(); applyTheme(); render();
    };
  });
  on("askNotif", requestNotifications);
  on("weighTime", function (e) { doc.reminders.weighIn = e.target.value; persist(); scheduleReminders(); }, "change");
  on("exportBtn", exportData);
  on("importBtn", function () { document.getElementById("importFile").click(); });
  on("importFile", function (e) { if (e.target.files[0]) importData(e.target.files[0]); }, "change");
}

function exportData() {
  doc.lastExportAt = new Date().toISOString();
  var blob = new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "fasttrack-" + FT.todayISO() + ".json";
  /* In the document, and revoked later: a detached link, or revoking the URL
     straight after click(), can cancel the download on some browsers while
     the app records the backup as done. */
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  persist(); render();
}

function importData(file) {
  var reader = new FileReader();
  reader.onload = function () {
    var parsed;
    try { parsed = JSON.parse(reader.result); }
    catch (e) { showToast("הקובץ אינו JSON תקין"); return; }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) { showToast("הקובץ אינו גיבוי של האפליקציה"); return; }
    if (parsed.schemaVersion > FT.SCHEMA_VERSION) { showToast("הקובץ נשמר בגרסה חדשה יותר, לא ייובא"); return; }
    var r = FT.migrate(JSON.stringify(parsed), null, null);
    if (r.error || !r.doc) { showToast(r.error || "לא ניתן לייבא את הקובץ"); return; }
    var before = doc, beforeBase = view.baselineLog;
    doc = r.doc;
    /* "Cancel today's changes" restores to the open-time snapshot; after an
       import that snapshot belongs to a different doc. */
    view.baselineLog = doc.intakeLog.slice();
    persist(); render(); scheduleReminders();
    showToast("הנתונים יובאו", function () { doc = before; view.baselineLog = beforeBase; });
  };
  reader.readAsText(file);
}

function requestNotifications() {
  if (typeof Notification === "undefined") { showToast("הדפדפן הזה לא תומך בתזכורות"); return; }
  Notification.requestPermission().then(function (p) {
    doc.reminders.permission = p;
    doc.reminders.enabled = (p === "granted");
    persist(); render(); scheduleReminders();
    showToast(p === "granted" ? "תזכורות הופעלו" : "התזכורות לא הופעלו");
  });
}
