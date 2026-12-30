/* All measurements — every saved weight, tape reading, fast and goal, to look
 * at, fix or delete. One section at a time: #/records/<section>. */
"use strict";

var RECORD_TABS = [["weights", "משקל"], ["measures", "היקפים"], ["fasts", "צומות"], ["goals", "יעדים"], ["weeks", "שבועות"]];
var RECORD_ROWS = 10;

SCREENS.records = { tab: "trends", html: recordsScreen, wire: wireRecords };

function recordsTab() {
  var arg = parseHash().arg;
  return RECORD_TABS.some(function (t) { return t[0] === arg; }) ? arg : "weights";
}
function recordsScreen() {
  var tab = recordsTab();
  var body = { weights: weightRows, measures: measureRows, fasts: fastRows, goals: goalRows, weeks: weekRows }[tab]();
  return {
    head: backHead("כל המדידות", "trends"),
    body: '<div class="full records"><div class="seg" role="group" aria-label="מה להציג">' + RECORD_TABS.map(function (t) {
      return '<button class="segBtn" data-goto="records" data-arg="' + t[0] + '" aria-pressed="' + (t[0] === tab) + '">' + t[1] + '</button>';
    }).join("") + '</div>' + body + '</div>'
  };
}

/* The first ten, and a button for the rest. */
function rowList(key, rows, words) {
  var all = !!view.showAll[key];
  return '<div class="rows">' + (all ? rows : rows.slice(0, RECORD_ROWS)).join("") + '</div>' +
    (rows.length > RECORD_ROWS ? '<button class="linkBtn tall" data-showall="' + key + '">' +
      (all ? "להציג פחות" : "כל " + n(rows.length) + " " + words) + '</button>' : '');
}
function rowBtns(kind, id) {
  return '<span class="rowBtns"><button class="iconBtn" data-edit' + kind + '="' + id + '" aria-label="עריכה">' + icon("pencil", 18) + '</button>' +
    '<button class="iconBtn x" data-del' + kind + '="' + id + '" aria-label="מחיקה">✕</button></span>';
}
function editBtns(kind, id, cancel) {
  return '<div class="btnRow"><button class="btn primary grow" data-save' + kind + '="' + id + '">שמירה</button>' +
    '<button class="btn quiet" id="' + cancel + '">ביטול</button></div>';
}

function weightRows() {
  var sorted = doc.weights.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  if (!sorted.length) return '<div class="card"><div class="empty">עוד אין שקילות.</div></div>';
  return '<div class="card">' + rowList("weights", sorted.map(function (w, i) {
    if (view.editingWeightDate === w.date) {
      return '<div class="editBox"><div class="fieldPair">' +
        '<input type="date" id="editWeightDate" aria-label="תאריך" value="' + esc(w.date) + '" max="' + FT.todayISO() + '"/>' +
        '<input type="text" inputmode="decimal" id="editWeightKg" aria-label="משקל" value="' + w.kg.toFixed(1) + '"/></div>' +
        editBtns("weight", w.date, "cancelWeightEdit") + '</div>';
    }
    // against the next row down, which is the weigh-in before it
    var prev = sorted[i + 1], d = prev ? +(w.kg - prev.kg).toFixed(1) : null;
    return '<div class="row"><span class="rowDate n">' + fmtDate(w.date) + '</span><span class="rowVal n">' + w.kg.toFixed(1) + '</span>' +
      '<span class="rowSub n">' + (d === null ? "" : signed(d)) + '</span>' + rowBtns("weight", w.date) + '</div>';
  }), "השקילות") + '</div>';
}

function measureRows() {
  var ms = doc.measures.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  if (!ms.length) return '<div class="card"><div class="empty">עוד אין מדידות של היקפים.</div></div>';
  /* Labelled, never "a/b": a bare separator between two isolated numbers gets
     reordered by RTL and swaps waist with thigh. */
  function part(name, v) { return '<span class="pair"><span class="rowSub">' + name + '</span><span class="rowVal n">' + (FT.hasCm(v) ? v.toFixed(1) : "—") + '</span></span>'; }
  return '<div class="card">' + rowList("measures", ms.map(function (m) {
    return '<div class="row"><span class="rowDate"><span class="n">' + fmtDate(m.date) + '</span>' +
      (m.onProtocol ? '' : '<span class="offP">מחוץ למגמה</span>') + '</span>' + part("מותן", m.waistCm) + part("ירך", m.thighCm) +
      '<button class="iconBtn x" data-delmeasure="' + m.date + '" aria-label="מחיקה">✕</button></div>';
  }), "המדידות") + '<div class="note">לתיקון: מדידה חדשה באותו תאריך.</div></div>';
}

function statTile(value, label) {
  return '<div class="stat"><span class="statV n">' + value + '</span><span class="statL">' + label + '</span></div>';
}
function fastRows() {
  var st = FT.fastStats(doc.fastHistory), fasts = pastFasts();
  if (!fasts.length) return '<div class="card"><div class="empty">עוד אין צומות שהסתיימו.</div></div>';
  return '<div class="stats">' + statTile(st.streakDays, "ימים ברצף") + statTile(fmtHM(st.longestHours), "הכי ארוך") +
    statTile(fmtHM(st.avg7Hours), "ממוצע השבוע") + '</div><div class="card">' + rowList("fasts", fasts.map(function (f) {
      /* Keyed on the start timestamp, never on its place in this list. */
      if (view.editingFastStart === f.start) {
        return '<div class="editBox"><label class="fieldRow">התחלה<input type="datetime-local" id="editFastStart" value="' + toLocalInput(f.start) + '"/></label>' +
          '<label class="fieldRow">סיום<input type="datetime-local" id="editFastEnd" value="' + toLocalInput(f.end) + '"/></label>' +
          editBtns("fast", f.start, "cancelFastEdit") + '</div>';
      }
      return '<div class="row"><span class="rowDate n">' + fmtDate(FT.todayISO(new Date(f.start))) + " " + fmtClock(f.start) + '</span>' +
        '<span class="rowVal n">' + fmtHM((f.end - f.start) / 3600000) + '</span>' + rowBtns("fast", f.start) + '</div>';
    }), "הצומות") + '</div>';
}

/* The next goal in numbers, then every goal. */
function goalRows() {
  var ng = FT.nextGoal(doc.goals), pace = FT.paceToGoal(ng, doc.weights), today = FT.todayISO(), html = "";
  if (pace) {
    var a = pace.actualKgPerWeek;
    html += '<div class="stats">' + statTile(pace.requiredKgPerWeek === null ? "—" : signed(-pace.requiredKgPerWeek, 2), "נדרש, ק״ג בשבוע") +
      statTile(a === null ? "—" : signed(a, 2), pace.verdict === "stale" ? "בפועל, לפני ההפסקה" : "בפועל, 3 שבועות") +
      statTile(pace.projectedWeightAtGoal === null ? "—" : pace.projectedWeightAtGoal.toFixed(1), "צפי ליעד") + '</div>';
    if (pace.aggressive) {
      html += '<div class="banner warn"><span>הקצב הנדרש הוא ' + n(pace.requiredKgPerWeek.toFixed(2)) + ' ק״ג בשבוע. ' + n("0.5") + ' עד ' + n("1") +
        ' נחשב בר־קיימא לרוב האנשים. אפשר להזיז את התאריך או את היעד.</span></div>';
    }
    if (pace.verdict === "stale") {
      html += '<div class="banner info"><span>השקילה האחרונה לפני ' + n(pace.staleDays) + ' ימים, ב־' + n(fmtDate(pace.lastDate)) + '. אין צפי עד שקילה חדשה.</span></div>';
    }
  }
  function form(idp, g, buttons) {
    return '<div class="editBox"><input type="text" id="' + idp.label + '" aria-label="שם היעד" placeholder="שם, לא חובה" value="' + esc(g.label || "") + '"/>' +
      '<div class="fieldPair"><input type="date" id="' + idp.date + '" aria-label="תאריך" value="' + esc(g.date || "") + '"/>' +
      '<input type="text" inputmode="decimal" id="' + idp.kg + '" aria-label="משקל יעד" placeholder="ק״ג" value="' + (isFinite(g.targetKg) ? g.targetKg : "") + '"/></div>' + buttons + '</div>';
  }
  html += '<div class="card">';
  if (view.showGoalForm) {
    html += form({ label: "goalLabel", date: "goalDate", kg: "goalKg" }, {},
      '<div class="btnRow"><button class="btn primary grow" id="saveGoal">שמירת יעד</button><button class="btn quiet" id="toggleGoalForm">ביטול</button></div>');
  }
  var live = doc.goals.filter(function (g) { return !g.deletedAt; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  html += '<div class="rows">' + live.map(function (g) {
    if (view.editingGoalId === g.id) return form({ label: "editLabel", date: "editDate", kg: "editKg" }, g, editBtns("goal", g.id, "cancelEdit"));
    var oc = g.date < today ? FT.goalOutcome(g, doc.weights) : null;
    var badge = g.date < today ? (oc ? (oc.hit ? "הושג" : n("+" + oc.delta.toFixed(1))) : "אין שקילה סמוכה") : ng && ng.id === g.id ? "הבא" : "בהמשך";
    return '<div class="row"><span class="rowDate"><span class="goalName">' + esc(g.label || "יעד") + '</span><span class="n rowSub">' + fmtDate(g.date) + '</span></span>' +
      '<span class="rowVal n">' + g.targetKg.toFixed(1) + '</span><span class="rowSub' + (oc && oc.hit ? " good" : "") + '">' + badge + '</span>' + rowBtns("goal", g.id) + '</div>';
  }).join("") + '</div>' + (live.length ? "" : '<div class="empty">יעד הוא תאריך ומשקל.</div>');
  if (!view.showGoalForm) html += '<button class="btn quiet" id="toggleGoalForm">יעד חדש</button>';
  return html + '</div>';
}

/* Weekly intake beside weekly weight change. Deliberately NOT a correlation:
   a few weeks are far too small a sample, and a confident-looking number would
   be worse than none. */
function weekRows() {
  var obs = FT.intakeObservation(doc.weights, doc.intakeLog);
  if (obs.status !== "ok") return '<div class="card"><div class="empty">' + esc(obs.reason) + '</div></div>';
  var thinAny = false;
  var rows = obs.all.slice().reverse().map(function (w) {
    // a week fitted from 2-3 weigh-ins swings wildly; it must not look like a full one
    var thin = w.points < 4;
    thinAny = thinAny || thin;
    return '<tr><td class="n">' + fmtDate(w.week) + '</td><td' + (thin ? ' class="thin"' : '') + '>' + n(signed(w.deltaKg, 1) + (thin ? "*" : "")) + '</td>' +
      FT.INTAKE_ITEMS.map(function (it) { return '<td>' + n(w.totals[it.key]) + '</td>'; }).join("") + '</tr>';
  });
  return '<div class="card"><table class="weeks"><thead><tr><th>שבוע מ־</th><th>ק״ג</th>' + FT.INTAKE_ITEMS.map(function (it) {
    return '<th>' + ITEM_UI[it.key].name + '</th>';
  }).join("") + '</tr></thead><tbody>' + rows.slice(0, 12).join("") + '</tbody></table>' +
    (thinAny ? '<div class="note">' + n("*") + ' פחות מ־' + n(4) + ' שקילות בשבוע, מספר לא יציב.</div>' : '') +
    '<div class="note">המספרים זה לצד זה, לא הוכחה. גם שינה, מלח ופעילות מזיזים את המשקל.</div></div>';
}

/* ---------- listeners ---------- */
function wireRecords() {
  each("[data-showall]", function (b) {
    b.onclick = function () { var k = b.getAttribute("data-showall"); view.showAll[k] = !view.showAll[k]; render(); };
  });
  function editing(sel, attr, set) { each(sel, function (b) { b.onclick = function () { set(b.getAttribute(attr)); render(); }; }); }
  editing("[data-editweight]", "data-editweight", function (v) { view.editingWeightDate = v; });
  editing("[data-editfast]", "data-editfast", function (v) { view.editingFastStart = Number(v); });
  editing("[data-editgoal]", "data-editgoal", function (v) { view.editingGoalId = v; view.showGoalForm = false; });
  on("cancelWeightEdit", function () { view.editingWeightDate = null; render(); });
  on("cancelFastEdit", function () { view.editingFastStart = null; render(); });
  on("cancelEdit", function () { view.editingGoalId = null; render(); });
  each("[data-saveweight]", function (b) { b.onclick = function () { saveEditedWeight(b.getAttribute("data-saveweight")); }; });
  each("[data-savefast]", function (b) { b.onclick = function () { saveEditedFast(Number(b.getAttribute("data-savefast"))); }; });
  each("[data-savegoal]", function (b) { b.onclick = function () { saveEditedGoal(b.getAttribute("data-savegoal")); }; });
  on("toggleGoalForm", function () { view.showGoalForm = !view.showGoalForm; view.editingGoalId = null; render(); });
  on("saveGoal", saveNewGoal);

  each("[data-delweight]", function (b) {
    b.onclick = function () {
      var date = b.getAttribute("data-delweight");
      var removed = doc.weights.filter(function (w) { return w.date === date; });
      doc.weights = doc.weights.filter(function (w) { return w.date !== date; });
      persist(); render();
      showToast("השקילה נמחקה", function () { doc.weights = doc.weights.concat(removed); });
    };
  });
  each("[data-delmeasure]", function (b) {
    b.onclick = function () {
      var date = b.getAttribute("data-delmeasure");
      var removed = doc.measures.filter(function (m) { return m.date === date; });
      doc.measures = doc.measures.filter(function (m) { return m.date !== date; });
      persist(); render();
      showToast("המדידה נמחקה", function () { doc.measures = doc.measures.concat(removed); });
    };
  });
  each("[data-delfast]", function (b) {
    b.onclick = function () {
      var r = FT.removeFast(doc.fastHistory, Number(b.getAttribute("data-delfast")));
      if (!r.removed) return;
      doc.fastHistory = r.history;
      persist(); render();
      showToast("הצום נמחק", function () { doc.fastHistory = doc.fastHistory.concat([r.removed]); });
    };
  });
  each("[data-delgoal]", function (b) {
    b.onclick = function () {
      var id = b.getAttribute("data-delgoal");
      var g = doc.goals.filter(function (x) { return x.id === id; })[0];
      if (!g) return;
      g.deletedAt = new Date().toISOString();
      persist(); render();
      showToast("היעד \"" + (g.label || fmtDate(g.date)) + "\" נמחק", function () { g.deletedAt = null; });
    };
  });
}

/* ---------- saving edits ---------- */
function validWeight(kg) { return isFinite(kg) && kg > 20 && kg <= 300; }

function saveEditedWeight(origDate) {
  var orig = doc.weights.filter(function (w) { return w.date === origDate; })[0];
  if (!orig) return;
  var newDate = document.getElementById("editWeightDate").value;
  var kg = parseFloat(String(document.getElementById("editWeightKg").value).replace(",", "."));
  if (!newDate) { showToast("צריך תאריך"); return; }
  if (FT.isFutureDate(newDate)) { showToast("אי אפשר לרשום שקילה בעתיד"); return; }
  if (!validWeight(kg)) { showToast("משקל לא תקין"); return; }

  var before = doc.weights.slice();
  var r = FT.moveWeight(doc.weights, origDate, newDate, kg);
  doc.weights = r.weights;

  view.editingWeightDate = null;
  var ok = persist();
  render();
  if (!ok) { showToast("לא ניתן לשמור במכשיר הזה"); return; }
  showToast(r.merged ? "מוזג לשקילה הקיימת של " + fmtDate(newDate) : "עודכן",
    function () { doc.weights = before; });
}

function saveEditedFast(origStart) {
  var s = document.getElementById("editFastStart");
  var e = document.getElementById("editFastEnd");
  if (!s || !e) return;
  if (!s.value || !e.value) { showToast("צריך שעת התחלה וסיום"); return; }

  var before = doc.fastHistory.slice();
  var r = FT.editFast(doc.fastHistory, origStart,
    new Date(s.value).getTime(), new Date(e.value).getTime(), Date.now());

  if (!r.ok) {
    showToast(r.error === "order" ? "הסיום חייב להיות אחרי ההתחלה"
      : r.error === "future" ? "אי אפשר לרשום צום שנגמר בעתיד"
      : r.error === "tooLong" ? "צום ארוך מ־30 יום כנראה אינו נכון"
      : r.error === "overlap" ? "הצום חופף לצום אחר"
      : "לא ניתן לעדכן את הצום");
    return;
  }

  doc.fastHistory = r.history;
  view.editingFastStart = null;
  var ok = persist();
  render();
  if (!ok) { showToast("לא ניתן לשמור במכשיר הזה"); return; }
  showToast("הצום עודכן", function () { doc.fastHistory = before; });
}

function saveNewGoal() {
  var label = document.getElementById("goalLabel").value.trim();
  var date = document.getElementById("goalDate").value;
  var kg = parseNum(document.getElementById("goalKg").value);
  if (!date) { showToast("צריך תאריך"); return; }
  if (!FT.validGoalWeight(kg)) { showToast("משקל יעד בין 30 ל־250 ק״ג"); return; }
  var dupe = doc.goals.filter(function (g) { return !g.deletedAt && g.date === date; }).length;
  doc.goals.push({ id: "g_" + Date.now(), label: label, date: date, targetKg: +kg.toFixed(1), deletedAt: null });
  view.showGoalForm = false;
  persist(); render();
  if (dupe) showToast("יש כבר יעד בתאריך הזה, שניהם יוצגו");
}

function saveEditedGoal(id) {
  var g = doc.goals.filter(function (x) { return x.id === id; })[0];
  if (!g) return;
  var date = document.getElementById("editDate").value;
  var kg = parseNum(document.getElementById("editKg").value);
  if (!date) { showToast("צריך תאריך"); return; }
  if (!FT.validGoalWeight(kg)) { showToast("משקל יעד בין 30 ל־250 ק״ג"); return; }
  g.label = document.getElementById("editLabel").value.trim();
  g.date = date; g.targetKg = +kg.toFixed(1);
  view.editingGoalId = null;
  persist(); render();
}

