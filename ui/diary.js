/* Diary — one day's meals, tags, weight and items, and the week around it. */
"use strict";

SCREENS.day = { tab: "day", html: function () { return { head: diaryHead("day"), body: dayScreen() }; }, wire: wireDiary };
SCREENS.week = { tab: "day", html: function () { return { head: diaryHead("week"), body: weekScreen() }; }, wire: wireDiary };

function diaryHead(which) {
  return '<header class="head full"><h1 class="screenTitle big">יומן</h1><span class="seg small" role="group" aria-label="תצוגה">' +
    [["day", "יום"], ["week", "שבוע"]].map(function (t) {
      return '<button class="segBtn" data-goto="' + t[0] + '" aria-pressed="' + (t[0] === which) + '">' + t[1] + '</button>';
    }).join("") + '</span></header>';
}

/* ============================================================ *
 *  Day screen — the ruled notepad
 * ============================================================ */
function slotDraftText(date, key, saved) {
  var d = view.drafts.slots[date];
  return d && typeof d[key] === "string" ? d[key] : saved;
}

/* The intake count shown for a date: the staged draft for a past day, else the log. */
function intakeShown(date, key) {
  var saved = Math.max(0, Number(FT.intakeOn(doc.intakeLog, date)[key]) || 0);
  var d = view.drafts.intake[date];
  return d && isFinite(d[key]) ? d[key] : saved;
}

/* Sunday..Saturday strip with a week back / forward on either side. RTL puts
   Sunday on the right, so the "earlier" arrow sits on the right too. */
function dayStripHtml(date, today) {
  var html = '<div class="dayNav">' +
    '<button class="weekArrow" data-goday="' + FT.dayRange(date, 7, 0)[0] + '" aria-label="השבוע הקודם">›</button>' +
    '<div class="dayStrip">';
  FT.weekDays(FT.weekStart(date), 7).forEach(function (d) {
    var dd = new Date(d + "T12:00:00");
    var cls = "dayPill" + (d === date ? " sel" : "") + (dayDirty(d) ? " hasDraft" : "");
    html += '<button class="' + cls + '" data-goday="' + d + '">' +
      '<span class="dp1">' + (d === today ? "היום" : WEEKDAYS[dd.getDay()].replace("יום ", "")) + '</span>' +
      '<span class="dp2 n">' + dd.getDate() + '</span></button>';
  });
  html += '</div><button class="weekArrow" data-goday="' + FT.dayRange(date, 0, 7)[7] + '" aria-label="השבוע הבא">‹</button></div>';
  return html;
}

function dayScreen() {
  var date = currentDayDate();
  var today = FT.todayISO();
  var day = FT.dayDoc(doc.days, date);
  var flags = FT.dayFlags(day);
  var isToday = date === today;
  var isFuture = date > today;

  var html = '<div class="card dayCard full">';

  // ---- header + the calendar week, Sunday..Saturday ----
  var title = isToday ? "היום" : (date === FT.todayISO(new Date(Date.now() + 86400000)) ? "מחר"
    : (date === FT.todayISO(new Date(Date.now() - 86400000)) ? "אתמול" : WEEKDAYS[new Date(date + "T12:00:00").getDay()]));
  html += '<div class="dayHead"><div class="dayHeadRow">' +
    '<h2 class="cardTitle">' + esc(title) + '</h2>' +
    (isToday ? '' : '<button class="linkBtn" data-goday="' + today + '">חזרה להיום</button>') +
    '<span class="dayHeadDate n">' + fmtDate(date) + '</span></div>';
  html += dayStripHtml(date, today) + '</div>';

  var elsewhere = dirtyDates(date);
  if (elsewhere.length) {
    html += '<div class="banner info"><span>לא נשמר עדיין: ' + elsewhere.map(function (d) {
      return '<button class="linkBtn" data-goday="' + d + '">' + n(fmtDate(d)) + '</button>';
    }).join(" ") + '</span></div>';
  }

  // ---- weight ----
  var wDraft = view.drafts.weight[date];
  var wVal = typeof wDraft === "string" ? wDraft : savedWeightText(date);
  if (!isFuture) {
    html += '<div class="dayRow weightRow">' +
      '<span class="rowLabel">משקל</span>' +
      '<input type="text" inputmode="decimal" id="dayWeight" class="numIn" placeholder="—" value="' +
      esc(wVal) + '"/><span class="unit">ק״ג</span></div>';
  }

  // ---- training ----
  /* An explicit button, NOT a <label><input type=checkbox>. Nesting the input
     inside its own label makes the label forward a second synthetic click back
     to the input, toggling it straight back — one tap, no net change, and no
     change event. It looked correct in code and only showed up on a real tap. */
  html += '<div class="dayRow">' +
    '<button class="chk" id="dayTraining" role="checkbox" aria-checked="' +
    (day.training ? "true" : "false") + '">' +
    '<span class="chkBox"></span><span>אימון</span></button></div>';

  // ---- intake: same date as everything else on this screen ----
  /* Today writes on each tap, like the training box. A past day is staged and
     joins the one save below — so a stray tap on last Tuesday is never silent. */
  if (!isFuture) {
    html += '<div class="dayIntake">';
    FT.INTAKE_ITEMS.forEach(function (it) {
      var c = intakeShown(date, it.key);
      var saved = Math.max(0, Number(FT.intakeOn(doc.intakeLog, date)[it.key]) || 0);
      html += '<div class="diItem"><span class="diLabel">' + ITEM_UI[it.key].name + '</span>' +
        '<span class="stepper' + (!isToday && c !== saved ? ' dirty' : '') + '">' +
        '<button class="stepBtn" data-intake-dec="' + it.key + '" data-intake-date="' + date + '" aria-label="פחות ' + esc(it.label) + '">−</button>' +
        '<span class="stepVal n">' + c + '</span>' +
        '<button class="stepBtn" data-intake-inc="' + it.key + '" data-intake-date="' + date + '" aria-label="עוד ' + esc(it.label) + '">+</button>' +
        '</span></div>';
    });
    html += '</div>';
    if (isToday && todayDiffersFromBaseline()) {
      html += '<button class="linkBtn quiet" id="cancelToday">ביטול מה שנרשם מאז הפתיחה</button>';
    }
  }

  // ---- tag buttons: same flow for all three ----
  html += '<div class="tagBar">';
  FT.DAY_TAGS.forEach(function (t) {
    var c = flags.counts[t.key];
    html += '<button class="tagBtn t-' + t.key + (view.picking === t.key ? " picking" : "") +
      '" data-picktag="' + t.key + '">' + esc(t.label) +
      (c > 0 ? ' <span class="tagCount n">' + c + '</span>' : '') + '</button>';
  });
  html += '</div>';

  if (view.picking) {
    html += '<div class="pickBar">באיזו ארוחה? לחצו על שם הארוחה למטה' +
      '<button class="linkBtn" id="cancelPick">ביטול</button></div>';
  }

  // ---- six ruled rows ----
  html += '<div class="rules">';
  FT.SLOT_KEYS.forEach(function (k) {
    var slot = day.slots[k];
    html += '<div class="ruleRow' + (view.picking ? " picking" : "") + '">' +
      '<button class="slotName" data-slot="' + k + '"' + (view.picking ? '' : ' disabled') + '>' +
      esc(FT.SLOT_LABELS[k]) + '</button>' +
      '<input type="text" class="slotIn" id="slot_' + k + '" data-slottext="' + k +
      '" value="' + esc(slotDraftText(date, k, slot.text)) + '" placeholder="…"/>' +
      '<span class="slotTags">';
    slot.tags.forEach(function (tg) {
      var t = FT.dayTag(tg);
      html += '<button class="tagPill t-' + tg + '" data-untag="' + k + '|' + tg + '">' +
        esc(t.label) + '</button>';
    });
    html += '</span></div>';
  });
  html += '</div>';

  // ---- flags ----
  if (flags.overCarb) {
    html += '<div class="banner warn">פחמימה שנייה היום, מעבר להנחיה.</div>';
  }
  if (flags.overHappy) {
    html += '<div class="banner warn">רגע אושר שני היום, מעבר להנחיה.</div>';
  }
  if (flags.standDown && (flags.carbCount > 1 || flags.happyCount > 1)) {
    html += '<div class="note">יש ארוחת מה שבא לי היום, אז אין התראות על פחמימות.</div>';
  }

  // ---- one explicit save for everything typed (and past-day intake) ----
  var dirty = dayDirty(date);
  html += '<div class="btnRow">' +
    '<button class="btn primary grow" id="saveDay"' + (dirty ? "" : " disabled") + '>' +
    (dirty ? (isToday ? "שמירה" : "שמירה ל־" + fmtDate(date)) : "אין שינוי לשמור") + '</button>' +
    (dirty ? '<button class="btn quiet" id="discardDay">ביטול</button>' : '') + '</div>';

  html += '</div>';
  return html;
}

/* ============================================================ *
 *  Week screen
 * ============================================================ */
function weekScreen() {
  var today = FT.todayISO();
  var start = FT.weekStart(view.weekAnchor || today);
  var days = FT.weekDays(start, 7);
  var html = '<div class="weekNav full">' +
    '<button class="weekArrow" data-weekshift="-7" aria-label="השבוע הקודם">›</button>' +
    '<span>' + n(fmtDate(days[0])) + ' עד ' + n(fmtDate(days[6])) + '</span>' +
    '<button class="weekArrow" data-weekshift="7" aria-label="השבוע הבא">‹</button></div>';
  html += '<div class="weekList full">';
  days.forEach(function (d) {
    var day = FT.dayDoc(doc.days, d);
    var dd = new Date(d + "T12:00:00");
    /* One line per meal, matching the day screen's language. A single joined
       string collapsed six separate meals into one run-on sentence. */
    var lines = FT.SLOT_KEYS.filter(function (k) { return day.slots[k].text.trim() !== ""; })
      .map(function (k) {
        return '<span class="wLine"><span class="wSlot">' + esc(FT.SLOT_LABELS[k]) +
          '</span><span class="wText">' + esc(day.slots[k].text.trim()) + '</span>' +
          day.slots[k].tags.map(function (tg) {
            return '<span class="tagPill t-' + tg + '">' + esc(FT.dayTag(tg).label) + '</span>';
          }).join("") + '</span>';
      });
    var past = d < today;
    html += '<button class="weekRow' + (d === today ? " isToday" : "") + (past ? " isPast" : "") + '" data-goday="' + d + '">' +
      '<span class="wDate"><span class="wD1">' + (d === today ? "היום" : WEEKDAYS[dd.getDay()].replace("יום ", "")) +
      '</span><span class="wD2 n">' + dd.getDate() + '</span></span>' +
      '<span class="wBody">' +
      (lines.length ? '<span class="wLines">' + lines.join("") + '</span>'
                    : '<span class="wSum empty">' + (past ? "לא נרשם" : "ריק") + '</span>') +
      '</span>' +
      (day.training ? '<span class="wTrain">✓</span>' : '') + '</button>';
  });
  html += '</div>';
  return html;
}

/* Enables the day screen's save button from an input handler, without a
   render — typing must never be interrupted. */
function enableSaveDay() {
  var save = document.getElementById("saveDay");
  var date = currentDayDate();
  if (save && save.disabled && dayDirty(date)) {
    save.disabled = false;
    save.textContent = date === FT.todayISO() ? "שמירה" : "שמירה ל־" + fmtDate(date);
  }
}

/* One save for the day: meal text, the weight field, and a past day's staged
   intake. All validated first, so a bad weight saves nothing rather than half. */
function saveDay() {
  var date = currentDayDate();
  if (!dayDirty(date)) return;
  var wText = view.drafts.weight[date];
  var kg = null;
  if (typeof wText === "string" && wText.trim() !== "" && wText.trim() !== savedWeightText(date)) {
    kg = parseFloat(wText.replace(",", "."));
    if (!validWeight(kg)) { showToast("משקל לא תקין"); return; }
    if (FT.isFutureDate(date)) { showToast("אי אפשר לרשום שקילה בעתיד"); return; }
  }

  var before = { days: doc.days, weights: doc.weights.slice(), intakeLog: doc.intakeLog.slice() };
  var parts = [];
  var t = view.drafts.slots[date];
  if (t) {
    var days = doc.days, changed = false;
    FT.SLOT_KEYS.forEach(function (k) {
      if (typeof t[k] === "string" && t[k] !== FT.dayDoc(days, date).slots[k].text) {
        days = FT.setSlotText(days, date, k, t[k]); changed = true;
      }
    });
    doc.days = days;
    if (changed) parts.push("ארוחות");
  }
  if (kg !== null) {
    doc.weights = FT.upsertWeight(doc.weights, date, kg).weights;
    parts.push("משקל");
  }
  if (intakeDraftDirty(date)) parts = parts.concat(applyIntakeDraft(date));

  var ok = persist();
  if (ok) clearDrafts(date);
  render();
  if (!ok) { showToast("לא ניתן לשמור במכשיר הזה. הטיוטה נשמרה"); return; }
  showToast((date === FT.todayISO() ? "נשמר" : "נשמר ל־" + fmtDate(date)) +
    (parts.length ? ": " + parts.join(", ") : ""), function () {
      doc.days = before.days; doc.weights = before.weights; doc.intakeLog = before.intakeLog;
    });
}

/* One step up or down in the diary: today is written, a past day is staged. */
function bumpIntake(key, delta, dateArg) {
  var date = dateArg || FT.todayISO();
  var isToday = date === FT.todayISO();
  if (FT.isFutureDate(date)) return;

  /* A past day is staged, not written: it joins the day screen's one save. */
  if (!isToday) {
    if (!view.drafts.intake[date]) {
      var counts = FT.intakeOn(doc.intakeLog, date);
      view.drafts.intake[date] = {};
      FT.INTAKE_ITEMS.forEach(function (it) {
        view.drafts.intake[date][it.key] = Math.max(0, Number(counts[it.key]) || 0);
      });
    }
    var cur = view.drafts.intake[date][key] || 0;
    view.drafts.intake[date][key] = Math.max(0, cur + delta);
    saveDrafts();
    render();
    return;
  }

  var have = Math.max(0, Number(FT.intakeOn(doc.intakeLog, date)[key]) || 0);
  if (delta < 0 && have === 0) return;

  if (delta > 0) {
    var r = FT.addIntakeEvent(doc.intakeLog, key, Date.now(), false);
    if (!r.added) return;
    doc.intakeLog = r.log;
  } else {
    var rem = FT.removeIntakeEvent(doc.intakeLog, key, date);
    if (!rem.removed) return;
    doc.intakeLog = rem.log;
  }

  var ok = persist();
  render();
  if (!ok) { showToast("לא ניתן לשמור במכשיר הזה"); return; }

  /* Only prompt for things that actually break a fast — black coffee and
     plain tea don't, and nagging every morning would train you to ignore it.
     Offered, never automatic: a mistap must not destroy a running timer. */
  var item = FT.intakeItem(key);
  if (delta > 0 && doc.session && FT.breaksFast(key)) {
    showToast(item.label + " בזמן צום של " + fmtHM(activeHours()) + " שעות. זה שובר את הצום.", {
      label: "סיים צום",
      fn: function () { stopFast(); }
    });
  }
}

/* Applies a past day's staged counts by adding or removing events until each
   item matches. Backdated events land at noon flagged approx, so they count
   toward totals but never toward the live "circulating now" figures.
   Returns the labels that changed. */
function applyIntakeDraft(date) {
  var draft = view.drafts.intake[date];
  if (!draft) return [];
  var noonMs = new Date(date + "T12:00:00").getTime();
  var changedItems = [];
  FT.INTAKE_ITEMS.forEach(function (it) {
    if (!isFinite(draft[it.key])) return;
    var want = Math.max(0, Number(draft[it.key]) || 0);
    var have = Math.max(0, Number(FT.intakeOn(doc.intakeLog, date)[it.key]) || 0);
    if (want === have) return;
    changedItems.push(it.label);
    var i;
    for (i = have; i < want; i++) {
      doc.intakeLog = FT.addIntakeEvent(doc.intakeLog, it.key, noonMs + i * 60000, true).log;
    }
    for (i = have; i > want; i--) {
      doc.intakeLog = FT.removeIntakeEvent(doc.intakeLog, it.key, date).log;
    }
  });
  return changedItems;
}

/* ---------- today's items, back to how they were when the app opened ---------- */
function todayDiffersFromBaseline() {
  if (!view.baselineLog) return false;
  var today = FT.todayISO();
  var cur = FT.intakeOn(doc.intakeLog, today);
  var base = FT.intakeOn(view.baselineLog, today);
  return FT.INTAKE_ITEMS.some(function (it) { return (cur[it.key] || 0) !== (base[it.key] || 0); });
}

function restoreToday() {
  var b = FT.dayBounds(FT.todayISO());
  doc.intakeLog = doc.intakeLog
    .filter(function (e) { return !e || e.at < b.from || e.at > b.to; })
    .concat((view.baselineLog || []).filter(function (e) { return e && e.at >= b.from && e.at <= b.to; }));
  doc.intakeLog.sort(function (x, y) { return x.at - y.at; });
  persist(); render();
  showToast("מה שנרשם מאז הפתיחה בוטל");
}

/* ---------- listeners ---------- */
function wireDiary() {
  /* Switching day keeps every draft — they are per date and persisted. */
  each("[data-goday]", function (b) {
    b.onclick = function () {
      var d = b.getAttribute("data-goday");
      view.dayDate = d; view.picking = null;
      go("day", d);
    };
  });
  each("[data-weekshift]", function (b) {
    b.onclick = function () {
      var base = view.weekAnchor || FT.todayISO();
      var k = Number(b.getAttribute("data-weekshift"));
      view.weekAnchor = k < 0 ? FT.dayRange(base, -k, 0)[0] : FT.dayRange(base, 0, k)[k];
      render();
    };
  });

  // ---- day screen ----
  on("dayWeight", function (e) {
    view.drafts.weight[currentDayDate()] = e.target.value;
    saveDrafts();
    enableSaveDay();
  }, "input");
  on("dayWeight", function (e) { if (e.key === "Enter") saveDay(); }, "keydown");
  on("dayTraining", function () {
    var date = currentDayDate();
    var now = FT.dayDoc(doc.days, date).training;
    doc.days = FT.setTraining(doc.days, date, !now);
    persist(); render();
  });

  each("[data-picktag]", function (b) {
    b.onclick = function () {
      var k = b.getAttribute("data-picktag");
      view.picking = view.picking === k ? null : k;   // one picker at a time
      render();
    };
  });
  on("cancelPick", function () { view.picking = null; render(); });
  each("[data-slot]", function (b) {
    b.onclick = function () {
      if (!view.picking) return;
      doc.days = FT.setDayTag(doc.days, currentDayDate(), b.getAttribute("data-slot"), view.picking);
      view.picking = null;
      persist(); render();
    };
  });
  each("[data-untag]", function (b) {
    b.onclick = function () {
      var p = b.getAttribute("data-untag").split("|");
      doc.days = FT.clearDayTag(doc.days, currentDayDate(), p[0], p[1]);
      persist(); render();
    };
  });

  /* Slot text goes to a DRAFT, never straight to the doc. Writing through on
     every keystroke would persist and re-render mid-word; see captureFocus(). */
  each("[data-slottext]", function (el) {
    el.oninput = function () {
      var date = currentDayDate();
      if (!view.drafts.slots[date]) view.drafts.slots[date] = {};
      view.drafts.slots[date][el.getAttribute("data-slottext")] = el.value;
      saveDrafts();
      enableSaveDay();
    };
  });
  on("saveDay", function () { saveDay(); });
  on("discardDay", function () { clearDrafts(currentDayDate()); render(); });

  on("cancelToday", restoreToday);
  each("[data-intake-inc]", function (b) {
    b.onclick = function () { bumpIntake(b.getAttribute("data-intake-inc"), 1, b.getAttribute("data-intake-date")); };
  });
  each("[data-intake-dec]", function (b) {
    b.onclick = function () { bumpIntake(b.getAttribute("data-intake-dec"), -1, b.getAttribute("data-intake-date")); };
  });
}
