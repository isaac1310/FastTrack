/* Aviente Health Track — shell: state, routing, drafts, theme, focus, render.
 *
 * One file per screen. Each screen adds itself to SCREENS:
 *   SCREENS.name = {
 *     tab:  "home" | "day" | "trends"   which bottom tab is lit
 *     bare: true                        no bottom tabs (a form with its own save)
 *     html: function () -> string
 *     wire: function ()                 listeners, after the HTML is in the page
 *     tick: function ()                 once a second; text and geometry only
 *   }
 *
 * render() rebuilds the DOM on real state changes only.
 * tick() must never touch innerHTML on a container holding an input, or an
 * open date picker closes mid-use. That bug shipped in v1; this split is the fix.
 */
"use strict";

var SCREENS = {};

var doc = null;
var loadError = null;
var migrated = false;

/* transient view state (not persisted) */
var view = {
  route: null,

  // new fast
  protocol: 16,           // hours, null for no target, or "custom"
  customHours: 16,
  showStartEdit: false,
  startEditValue: "",

  // body and items
  bodyStage: null,        // null follows the running fast
  openItem: null,         // which item is expanded

  // trends and records
  metric: "weight",
  chartAll: false,
  measureWarn: null,      // the waist value a save was held back for, once
  showMeasureDate: false,
  showGoalForm: false,
  editingGoalId: null,
  editingWeightDate: null,
  editingFastStart: null,
  showAll: {},            // which long lists are fully open

  // diary
  dayDate: null,
  weekAnchor: null,       // any date inside the week the week screen shows
  picking: null,          // which tag is waiting for a meal to be tapped

  folds: {},
  /* Unsaved typed input. Persisted to its own key on every keystroke, so a day
     switch, an app kill or a service-worker reload cannot lose it — while the
     doc itself still only changes on an explicit save.
     {slots:{date:{slotKey:text}}, weight:{date:text}, intake:{date:{key:n}},
      measure:{madeOn, date, vals:{weight,waist,thigh}, onProtocol}} */
  drafts: { slots: {}, weight: {}, intake: {}, measure: {} },
  pendingReload: false,
  baselineLog: null,
  bannerDismissed: {},
  toastAction: null,
  undoTimer: null,
  toastMsg: null
};

var WEEKDAYS = ["יום ראשון", "יום שני", "יום שלישי", "יום רביעי", "יום חמישי", "יום שישי", "שבת"];
var WEEKDAY_LETTERS = ["א", "ב", "ג", "ד", "ה", "ו", "ש"];

/* ============================================================ *
 *  Routing — hash based, because the standalone build must work from file://
 * ============================================================ */
var ROUTES = ["home", "body", "items", "trends", "measure", "records", "day", "week", "settings"];
/* Hashes from before v4 that may still be open on the phone. */
var OLD_ROUTES = { fasting: "home", intake: "items", tracking: "trends" };

function parseHash() {
  var raw = (location.hash || "").replace(/^#\/?/, "");
  var parts = raw.split("/").filter(Boolean);
  var name = parts[0] || "home";
  if (OLD_ROUTES[name]) name = OLD_ROUTES[name];
  if (ROUTES.indexOf(name) === -1) name = "home";   // never a blank screen
  return { name: name, arg: parts[1] || null };
}

function go(route, arg) {
  location.hash = "#/" + route + (arg ? "/" + arg : "");
}

function currentDayDate() {
  var r = parseHash();
  if (r.name === "day" && /^\d{4}-\d{2}-\d{2}$/.test(r.arg || "")) return r.arg;
  return view.dayDate || FT.todayISO();
}

/* Goes to a route even when it is the one already showing. */
function navigate(route, arg) {
  var before = location.hash;
  go(route, arg);
  if (location.hash === before) render();   // same hash: no hashchange fires
}

/* ---------- boot ---------- */
function demoParam() {
  if (window.__DEMO) return window.__DEMO;
  var q = new URLSearchParams(location.search).get("demo");
  if (q) return q;
  return new URLSearchParams(location.hash.replace(/^#/, "")).get("demo") || null;
}

function boot() {
  var demo = demoParam();
  if (demo) {
    doc = seedDemo(demo);
  } else {
    var r = loadDoc();
    if (r.error) { loadError = r.error; doc = null; }
    else { doc = r.doc; migrated = !!r.migrated; if (migrated) saveDoc(doc); }
  }
  /* Snapshot of the log at open, so today's entries can be put back to a known
     state — the same courtesy the past-day draft gets. */
  if (doc) view.baselineLog = doc.intakeLog.slice();
  if (!demo) view.drafts = loadDrafts();
  applyTheme();
  if (!location.hash) location.hash = "#/home";
  window.addEventListener("hashchange", function () {
    view.picking = null;
    var from = view.route;
    render();
    if (view.route !== from) window.scrollTo(0, 0);
  });
  window.addEventListener("resize", function () {
    var s = SCREENS[view.route];
    if (doc && s && s.resize) s.resize();
  });
  render();
  setInterval(tick, 1000);
  registerSW();
}

/* ---------- drafts ---------- */
var DRAFT_KEY = "aviente-drafts";
function loadDrafts() {
  var out = { slots: {}, weight: {}, intake: {}, measure: {} };
  try {
    var d = JSON.parse(FT.lsGet(DRAFT_KEY) || "null");
    if (d && typeof d === "object") {
      ["slots", "weight", "intake", "measure"].forEach(function (k) {
        if (d[k] && typeof d[k] === "object" && !Array.isArray(d[k])) out[k] = d[k];
      });
    }
  } catch (e) { /* a corrupt draft is not worth refusing to start over */ }
  return out;
}

function saveDrafts() {
  if (demoParam()) return;
  FT.lsSet(DRAFT_KEY, JSON.stringify(view.drafts));
}

function clearDrafts(date) {
  delete view.drafts.slots[date];
  delete view.drafts.weight[date];
  delete view.drafts.intake[date];
  saveDrafts();
}

function savedWeightText(date) {
  var w = doc.weights.filter(function (x) { return x.date === date; })[0];
  return w ? w.kg.toFixed(1) : "";
}

function intakeDraftDirty(date) {
  var d = view.drafts.intake[date];
  if (!d) return false;
  var row = FT.intakeOn(doc.intakeLog, date);
  return FT.INTAKE_ITEMS.some(function (it) {
    return isFinite(d[it.key]) && d[it.key] !== Math.max(0, Number(row[it.key]) || 0);
  });
}

function dayDirty(date) {
  var day = FT.dayDoc(doc.days, date);
  var t = view.drafts.slots[date];
  var textDirty = !!t && FT.SLOT_KEYS.some(function (k) {
    return typeof t[k] === "string" && t[k] !== day.slots[k].text;
  });
  var w = view.drafts.weight[date];
  var weightDirty = typeof w === "string" && w.trim() !== "" && w.trim() !== savedWeightText(date);
  return textDirty || weightDirty || intakeDraftDirty(date);
}

/* Dates other than `except` holding unsaved input, oldest first. */
function dirtyDates(except) {
  var all = {};
  ["slots", "weight", "intake"].forEach(function (k) {
    Object.keys(view.drafts[k]).forEach(function (d) { all[d] = true; });
  });
  return Object.keys(all).filter(function (d) {
    return d !== except && /^\d{4}-\d{2}-\d{2}$/.test(d) && dayDirty(d);
  }).sort();
}

/* ---------- PWA + reminders ---------- */
/* ---------- PWA + reminders ---------- */
function registerSW() {
  if (!("serviceWorker" in navigator) || location.protocol === "file:") return;

  /* Whether a worker was already in charge when this page loaded. On a first
     ever visit there is none, and the install that follows is not a version
     change — reloading for it would be a pointless flash. */
  var hadController = !!navigator.serviceWorker.controller;
  var reloading = false;

  /* A new worker taking over means the code on disk changed under us: the
     page is now running a mix of old scripts and a new cache. Reload once so
     the whole app is the new version.
     This is what was missing. sw.js is network-first precisely so a deploy
     lands on the next load, but nothing ever asked the browser to re-check
     sw.js — so an installed PWA kept serving an old worker, and with it old
     app code, indefinitely. Two shipped fixes were invisible on the phone for
     exactly this reason. */
  navigator.serviceWorker.addEventListener("controllerchange", function () {
    if (!hadController || reloading) return;
    /* Never yank the page from under a thumb that is typing. Drafts survive a
       reload now, but the keyboard, the caret and the word in progress do not.
       Wait until the app is backgrounded. */
    var a = document.activeElement;
    if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA")) { view.pendingReload = true; return; }
    reloading = true;
    location.reload();
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden" && view.pendingReload && !reloading) {
      reloading = true;
      location.reload();
    }
  });

  navigator.serviceWorker.register("sw.js").then(function (reg) {
    scheduleReminders();
    // Ask the browser to re-check sw.js now, rather than whenever it feels like it.
    if (reg && typeof reg.update === "function") {
      try { reg.update(); } catch (e) { /* not fatal; the app still runs */ }
    }
  }).catch(function () { /* offline shell simply unavailable; app still works */ });
}

/* A service worker can be killed at any time, so the schedule is re-posted on
   every load rather than assumed to survive. Notifications are best-effort;
   the in-app banner is the floor that does not depend on them. */
function scheduleReminders() {
  if (!navigator.serviceWorker || !navigator.serviceWorker.ready) return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  navigator.serviceWorker.ready.then(function (reg) {
    if (!reg.active) return;
    var fastTargetInMs = null;
    if (doc.session && doc.session.protocolHours) {
      var end = doc.session.start + doc.session.protocolHours * 3600000;
      if (end > Date.now()) fastTargetInMs = end - Date.now();
    }
    reg.active.postMessage({
      type: "schedule",
      enabled: !!doc.reminders.enabled,
      weighIn: doc.reminders.weighIn,
      fastTargetInMs: fastTargetInMs
    });
  });
}

function persist() { if (doc && !demoParam()) return saveDoc(doc); return true; }

/* "auto" leaves the attribute off so the prefers-color-scheme block wins.
   Setting data-theme explicitly must override it in both directions. */
function applyTheme() {
  var t = (doc && doc.profile && doc.profile.theme) || "dark";
  if (t === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", t);
}

/* ============================================================ *
 *  Focus preservation
 *
 *  render() rebuilds innerHTML. The day screen holds six free-text inputs, so
 *  any state change while typing — a tag, a checkbox, the timer crossing a
 *  phase — would destroy the focused field and lose the caret. That is the v1
 *  date-picker bug, except constant instead of occasional.
 *
 *  Text goes to a draft in view state on `input`, never straight to the doc,
 *  and the active element's id plus its selection are restored after the
 *  rebuild. Verified by a selftest check, because it is invisible on a mockup.
 * ============================================================ */
function captureFocus() {
  var el = document.activeElement;
  if (!el || !el.id) return null;
  var isText = el.tagName === "INPUT" || el.tagName === "TEXTAREA";
  var snap = { id: el.id, start: null, end: null };
  if (isText) {
    try { snap.start = el.selectionStart; snap.end = el.selectionEnd; } catch (e) {}
  }
  return snap;
}

function restoreFocus(snap) {
  if (!snap) return;
  var el = document.getElementById(snap.id);
  if (!el) return;
  try {
    el.focus({ preventScroll: true });
    if (snap.start !== null && el.setSelectionRange) {
      el.setSelectionRange(snap.start, snap.end);
    }
  } catch (e) { /* a non-focusable element is not worth throwing over */ }
}

/* ---------- helpers ---------- */
/* ---------- helpers ---------- */
function esc(s) {
  return String(s === null || s === undefined ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/* every number goes through this — see the .n rule in the stylesheet */
function n(v) { return '<span class="n">' + esc(v) + '</span>'; }

/* dd/mm/yy, everywhere a date is read by a person. */
function fmtDate(iso) {
  if (!iso) return "";
  var p = iso.split("-");
  return p[2] + "/" + p[1] + "/" + p[0].slice(2);
}
function fmtClock(ts) {
  var d = new Date(ts);
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}

function latestWeight() {
  if (!doc.weights.length) return null;
  return doc.weights.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).pop();
}

function activeHours() { return doc.session ? (Date.now() - doc.session.start) / 3600000 : 0; }

function toLocalInput(ts) {
  var d = new Date(ts); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

/* ============================================================ *
 *  History + settings
 * ============================================================ */
function fmtHM(hours) {
  if (hours === null || !isFinite(hours)) return "—";
  var h = Math.floor(hours), m = Math.round((hours - h) * 60);
  if (m === 60) { h++; m = 0; }
  return h + ":" + String(m).padStart(2, "0");
}

/* action is either a function (an undo, labelled "ביטול") or
   {label, fn} for anything else — e.g. offering to end a broken fast. */
function showToast(msg, action) {
  view.toastMsg = msg;
  view.toastAction = typeof action === "function"
    ? { label: "ביטול", fn: action }
    : (action || null);
  clearTimeout(view.undoTimer);
  view.undoTimer = setTimeout(function () {
    view.toastMsg = null; view.toastAction = null; renderToast();
  }, 10000);
  renderToast();
}

function renderToast() {
  /* Room under the page, so the last button can be scrolled clear of the message. */
  document.documentElement.toggleAttribute("data-toast", !!view.toastMsg);
  var el = document.getElementById("toast");
  if (!view.toastMsg) { el.innerHTML = ""; return; }
  var a = view.toastAction;
  el.innerHTML = '<div class="toastBox"><div class="toast"><span>' + esc(view.toastMsg) + '</span>' +
    (a ? '<button class="toastBtn" id="toastActionBtn">' + esc(a.label) + '</button>' : '') +
    '</div></div>';
  var b = document.getElementById("toastActionBtn");
  if (b) b.onclick = function () {
    var fn = view.toastAction && view.toastAction.fn;
    view.toastMsg = null; view.toastAction = null; clearTimeout(view.undoTimer);
    if (fn) fn();
    persist(); render();
  };
}

/* ============================================================ *
 *  Events
 * ============================================================ */
function on(id, fn, ev) { var e = document.getElementById(id); if (e) e.addEventListener(ev || "click", fn); }

function each(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }

/* "לפני שעתיים" / "אתמול" / "לפני 3 ימים" — how long ago, the way people say it. */
function agoLabel(ms, nowMs) {
  var now = isFinite(nowMs) ? nowMs : Date.now();
  var hours = (now - ms) / 3600000;
  if (hours < 1) {
    var m = Math.max(0, Math.round(hours * 60));
    return m < 2 ? "עכשיו" : "לפני " + n(m) + " דק׳";
  }
  var days = FT.daysBetween(FT.todayISO(new Date(ms)), FT.todayISO(new Date(now)));
  if (hours < 24) {
    var h = Math.round(hours);
    if (days === 1 && h > 6) return "אתמול";
    return h === 1 ? "לפני שעה" : h === 2 ? "לפני שעתיים" : "לפני " + n(h) + " שעות";
  }
  return daysAgoLabel(days);
}
function daysAgoLabel(days) {
  if (days <= 0) return "היום";
  if (days === 1) return "אתמול";
  if (days === 2) return "לפני יומיים";
  if (days === 7) return "לפני שבוע";
  if (days === 14) return "לפני שבועיים";
  return "לפני " + n(days) + " ימים";
}
/* "בשעה 12:00" / "מחר ב־12:00" / "ביום שלישי ב־12:00" */
function whenLabel(ms) {
  var days = FT.daysBetween(FT.todayISO(), FT.todayISO(new Date(ms)));
  var clock = n(fmtClock(ms));
  if (days === 0) return "בשעה " + clock;
  if (days === 1) return "מחר ב־" + clock;
  if (days === -1) return "אתמול ב־" + clock;
  return "ב" + WEEKDAYS[new Date(ms).getDay()] + " ב־" + clock;
}
/* A live estimate, to the nearest ten minutes and marked as one: "~17:10". */
function estClock(ms) {
  return n("~" + fmtClock(Math.round(ms / 600000) * 600000));
}
function signed(v, digits) { return (v > 0 ? "+" : "") + v.toFixed(isFinite(digits) ? digits : 1); }

/* ============================================================ *
 *  Icons and shared pieces — inline SVG, no icon font.
 * ============================================================ */
var ICON = {
  clock: "M12 7v5l3 2 M12 3a9 9 0 1 0 .01 0",
  book: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M9 9h6 M9 13h4",
  trend: "M4 7l6 6 4-3 6 7 M20 12v5h-5",
  gear: "M12 9a3 3 0 1 0 .01 0 M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.6 5.6l2.1 2.1 M16.3 16.3l2.1 2.1 M18.4 5.6l-2.1 2.1 M7.7 16.3l-2.1 2.1",
  back: "M9 5l7 7-7 7",
  forward: "M15 5l-7 7 7 7",
  pencil: "M4 20h4L19 9l-4-4L4 16z M13 7l4 4",
  plus: "M12 5v14 M5 12h14",
  minus: "M5 12h14",
  cup: "M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z M16 10h2a2 2 0 0 1 0 5h-2 M9 5V3 M12 5V3",
  glass: "M7 3h10l-1 7a4 4 0 0 1-8 0z M12 14v6 M8 21h8",
  steak: "M4 13c0-5 4-8 9-8s7 3 7 6-2 4-4 5-3 4-7 4-5-3-5-7z M13 10h.01 M9 13a2 2 0 1 0 .01 0",
  wheat: "M12 21V9 M12 9c-2-1-2-4 0-6 2 2 2 5 0 6z M12 14c-3 0-4-2-4-4 3 0 4 2 4 4z M12 14c3 0 4-2 4-4-3 0-4 2-4 4z M12 19c-3 0-4-2-4-4 3 0 4 2 4 4z M12 19c3 0 4-2 4-4-3 0-4 2-4 4z",
  stomach: "M8 4v4c0 2-3 3-3 7a5 5 0 0 0 5 5c6 0 9-4 9-9 0-3-2-4-4-4s-3 1-3 1V4",
  bolt: "M13 3L5 14h6l-1 7 8-11h-6z",
  head: "M9 21v-3H7a2 2 0 0 1-2-2v-3l-2-1 2-3a7 7 0 1 1 11 6v6"
};
function icon(name, size, width) {
  return '<svg class="ico" aria-hidden="true" width="' + (size || 22) + '" height="' + (size || 22) +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (width || 1.9) +
    '" stroke-linecap="round" stroke-linejoin="round"><path d="' + ICON[name] + '"></path></svg>';
}

/* Latin display face on the wordmark only: it has no Hebrew glyphs. */
function brandHead() {
  return '<header class="head full"><button class="brand" data-goto="home" aria-label="Aviente, המסך הראשי">' +
    '<span class="brandName">Aviente</span></button>' +
    '<button class="iconBtn" data-goto="settings" aria-label="הגדרות">' + icon("gear") + '</button></header>';
}
function backHead(title, parent, right) {
  return '<header class="head full"><span class="headTitle">' +
    '<button class="iconBtn" data-goto="' + parent + '" aria-label="חזרה">' + icon("back") + '</button>' +
    '<h1 class="screenTitle">' + esc(title) + '</h1></span>' + (right || "") + '</header>';
}
function tabsHtml(active) {
  var t = [["home", "עכשיו", "clock"], ["day", "יומן", "book"], ["trends", "מגמות", "trend"]];
  return '<nav class="tabs" aria-label="ניווט"><div class="tabsIn">' + t.map(function (x) {
    return '<button class="tab' + (x[0] === active ? " on" : "") + '" data-goto="' + x[0] + '"' +
      (x[0] === active ? ' aria-current="page"' : '') + '>' + icon(x[2]) + '<span>' + x[1] + '</span></button>';
  }).join("") + '</div></nav>';
}
/* Closed by default: the screen says it short, and this holds the longer text. */
function fold(key, title, inner) {
  var isOpen = !!view.folds[key];
  return '<div class="foldBox"><button class="fold" data-fold="' + key + '" aria-expanded="' + isOpen + '">' +
    '<span class="foldTitle">' + esc(title) + '</span><span class="foldMark">' + (isOpen ? "−" : "+") + '</span></button>' +
    (isOpen ? '<div class="foldBody">' + inner + '</div>' : '') + '</div>';
}
function blk(k, v, cls) {
  return '<div class="blk' + (cls ? " " + cls : "") + '"><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + '</div></div>';
}

/* ============================================================ *
 *  Banners
 * ============================================================ */
/* Trouble with storage shows on every screen. The rest sits where it belongs:
   the weigh-in gap and the backup live with the data they are about. */
function banners(route) {
  var html = "";
  if (loadError) html += '<div class="banner warn full"><span>' + esc(loadError) + '</span></div>';
  if (!FT.storageState().ok) {
    html += '<div class="banner warn full"><span>לא ניתן לשמור במכשיר הזה. שינויים לא יישמרו. (' +
      esc(FT.storageState().note) + ')</span></div>';
  }
  if (migrated && !view.bannerDismissed.migrated && route === "home") {
    html += '<div class="banner info full"><span>הנתונים מהגרסה הקודמת הועברו.</span>' +
      '<button class="linkBtn" data-dismiss="migrated">סגירה</button></div>';
  }
  if (route !== "trends") return html;

  var lw = latestWeight();
  if (lw) {
    var gap = FT.daysBetween(lw.date, FT.todayISO());
    if (gap >= 3 && !view.bannerDismissed.weigh) {
      html += '<div class="banner info full"><span>אין שקילה כבר ' + n(gap) + ' ימים.</span>' +
        '<button class="linkBtn" data-dismiss="weigh">סגירה</button></div>';
    }
  }
  /* Dismissed for good, not for this page load. The backup status stays in the
     settings, so nothing is hidden; it just stops shouting. */
  var hasData = doc.weights.length + doc.measures.length + doc.fastHistory.length > 0;
  if (hasData && FT.backupStale(doc.lastExportAt) && !doc.dismissed.backup) {
    html += '<div class="banner warn full"><span>הנתונים שמורים רק בטלפון הזה. כדאי לייצא גיבוי בהגדרות.</span>' +
      '<button class="linkBtn" data-dismiss-forever="backup">הבנתי</button></div>';
  }
  return html;
}

/* ============================================================ *
 *  render / tick / wire
 * ============================================================ */
function render() {
  var app = document.getElementById("app");
  if (!doc) {
    app.innerHTML = '<div class="card full"><div class="cardTitle">לא ניתן לטעון את הנתונים</div>' +
      '<div class="note">' + esc(loadError || "שגיאה לא ידועה") + '</div>' +
      '<div class="note">הנתונים המקוריים לא נמחקו ולא שונו.</div></div>';
    return;
  }

  var snap = captureFocus();
  var r = parseHash();
  var screen = SCREENS[r.name];
  if (view.route !== r.name) leaveScreen(view.route);
  view.route = r.name;
  document.documentElement.setAttribute("data-route", r.name);

  var parts = screen.html();
  app.innerHTML = parts.head + banners(r.name) + parts.body + (screen.bare ? "" : tabsHtml(screen.tab));

  wire();
  if (screen.wire) screen.wire();
  renderToast();
  restoreFocus(snap);
}

/* What a screen was showing is forgotten on leaving it; typed input is not. */
function leaveScreen(route) {
  if (route === "body") view.bodyStage = null;
  if (route === "items") view.openItem = null;
  if (route === "body" || route === "items") view.folds = {};
  if (route === "measure") { view.measureWarn = null; view.showMeasureDate = false; }
}

/* Patches text and geometry only, by id. */
function tick() {
  if (!doc) return;
  var s = SCREENS[view.route];
  if (s && s.tick) s.tick();
}
function setHtml(id, html) {
  var e = document.getElementById(id);
  if (e && e.getAttribute("data-was") !== html) { e.innerHTML = html; e.setAttribute("data-was", html); }
}

/* Listeners shared by every screen. */
function wire() {
  /* Android Chrome only opens the picker reliably from the small indicator
     glyph. showPicker() makes the whole field a tap target. It throws when
     unsupported or without user activation, so it is guarded and never
     replaces the native behaviour — it only adds to it.
     Every picker type, not just `date`: scoping this to input[type=date]
     shipped the fasting start editor (a datetime-local) without any of it. */
  each("input[type=date],input[type=datetime-local],input[type=time]", function (el) {
    el.onclick = function () {
      if (typeof el.showPicker !== "function") return;
      try { el.showPicker(); } catch (e) { /* fall back to native */ }
    };
  });

  each("[data-goto]", function (b) {
    b.onclick = function () {
      var r = b.getAttribute("data-goto");
      /* The diary tab means TODAY. Without this, #/day fell back to the last
         pill tapped, so tags and weight landed on last Thursday. */
      if (r === "day") view.dayDate = null;
      if (r === "week") view.weekAnchor = null;
      navigate(r, b.getAttribute("data-arg"));
    };
  });
  each("[data-fold]", function (b) {
    b.onclick = function () {
      var k = b.getAttribute("data-fold");
      view.folds[k] = !view.folds[k];
      render();
    };
  });
  each("[data-dismiss]", function (b) {
    b.onclick = function () { view.bannerDismissed[b.getAttribute("data-dismiss")] = true; render(); };
  });
  each("[data-dismiss-forever]", function (b) {
    b.onclick = function () {
      doc.dismissed[b.getAttribute("data-dismiss-forever")] = new Date().toISOString();
      persist(); render();
    };
  });
}

/* Last script in, first line run: every screen has registered by then. */
document.addEventListener("DOMContentLoaded", boot);
