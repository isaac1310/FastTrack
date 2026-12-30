/* New measurement — steppers that start from the last value. Only what was
 * touched is saved: a greyed number is the last one, not today's. */
"use strict";

var MEASURE_ROWS = [
  { id: "weight", name: "משקל", unit: "ק״ג", min: 20.1, max: 300 },
  { id: "waist", name: "מותן", unit: "ס״מ", key: "waistCm", min: 30, max: 250 },
  { id: "thigh", name: "ירך", unit: "ס״מ", key: "thighCm", min: 20, max: 150 }
];

SCREENS.measure = { tab: "trends", bare: true, html: measureScreen, wire: wireMeasure };

/* The draft survives leaving and reloading. Left over from an earlier day it
   keeps that day's date — yesterday's number must not be saved as today's. */
function measureDraft() {
  var d = view.drafts.measure;
  if (!d || !d.vals || !Object.keys(d.vals).length) {
    d = view.drafts.measure = { madeOn: FT.todayISO(), date: d && d.date && d.madeOn === FT.todayISO() ? d.date : null,
      vals: {}, onProtocol: d && d.onProtocol === false ? false : true };
  } else if (d.madeOn !== FT.todayISO() && !d.date) d.date = d.madeOn;
  return d;
}
function measureDate() { return measureDraft().date || FT.todayISO(); }

/* The last saved value on or before the date, and when. */
function lastMeasured(row, date) {
  var pts = metricPoints(row.id).filter(function (p) { return p.date <= date; });
  return pts.length ? pts[pts.length - 1] : null;
}

function measureScreen() {
  var d = measureDraft(), date = measureDate(), today = FT.todayISO();
  return {
    head: backHead("מדידה חדשה", "trends", '<button class="linkBtn quiet tall" id="toggleMeasureDate" aria-expanded="' + view.showMeasureDate + '">' +
      (date === today ? "היום, " : "") + n(fmtDate(date)) + '</button>'),
    body: '<div class="full measureScreen">' +
      (view.showMeasureDate ? '<div class="card"><label class="fieldRow">תאריך<input type="date" id="measureDate" value="' + date + '" max="' + today + '"/></label></div>' : '') +
      MEASURE_ROWS.map(function (r) { return measureRow(r, d, date); }).join("") +
      '<button class="chk" id="onProtocol" role="checkbox" aria-checked="' + !!d.onProtocol + '"><span class="chkBox"></span>' +
      '<span>היקפים: בבוקר, בצום, לפני שתייה</span></button>' +
      '<p class="note" id="protocolNote"' + (d.onProtocol ? ' hidden' : '') + '>היקפים בלי הסימון נשמרים, אבל לא נכנסים למגמה.</p>' +
      fold("how", "איך מודדים", '<ul class="plain">' + MEASURE_PROTOCOL.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join("") + '</ul>') +
      '<div class="saveBox">' + (view.measureWarn !== null
        ? '<div class="banner warn"><span>המותן זזה ב־' + n(view.measureWarn.toFixed(1)) + ' ס״מ מהפעם הקודמת. נמדד באותו מקום?</span></div>' : '') +
      '<button class="btn primary big" id="saveMeasure"' + (Object.keys(d.vals).length ? "" : " disabled") + '>' +
      (view.measureWarn !== null ? "לשמור בכל זאת" : "שמירה") + '</button></div></div>'
  };
}

function measureRow(r, d, date) {
  var last = lastMeasured(r, date), isOn = typeof d.vals[r.id] === "string";
  var text = isOn ? d.vals[r.id] : last ? last.v.toFixed(1) : "";
  return '<section class="mRow' + (isOn ? " on" : "") + '" id="row_' + r.id + '"><div class="cardHead"><h2 class="cardTitle">' + r.name + '</h2>' +
    '<span class="hint" id="hint_' + r.id + '">' + measureHint(r, isOn, last, date) + '</span></div><div class="mStep">' +
    '<button class="roundBtn" data-step="' + r.id + '|1" aria-label="' + r.name + ', להוסיף">' + icon("plus", 26) + '</button>' +
    '<label class="mNum"><input type="text" inputmode="decimal" autocomplete="off" class="n" id="m_' + r.id + '" data-measure="' + r.id +
    '" aria-label="' + r.name + '" placeholder="0.0" value="' + esc(text) + '"/><span>' + r.unit + '</span></label>' +
    '<button class="roundBtn" data-step="' + r.id + '|-1" aria-label="' + r.name + ', להוריד">' + icon("minus", 26) + '</button></div></section>';
}
function measureHint(r, isOn, last, date) {
  var today = FT.todayISO();
  if (!isOn) {
    var saved = !!last && last.date === date;
    return (saved ? "נשמר" : "לא נמדד") + (date === today ? " היום" : "");
  }
  return (last ? daysAgoLabel(FT.daysBetween(last.date, today)) + " " + n(last.v.toFixed(1)) + " " : "") +
    '<button class="linkBtn" data-unmark="' + r.id + '">ביטול</button>';
}

/* Sets a value without a render: the field may be the one being typed in. */
function markMeasure(id, text) {
  var d = measureDraft(), r = MEASURE_ROWS.filter(function (x) { return x.id === id; })[0];
  var was = typeof d.vals[id] === "string";
  d.vals[id] = text;
  saveDrafts();
  if (view.measureWarn !== null) {
    view.measureWarn = null;
    var b = document.querySelector(".saveBox .banner"); if (b) b.remove();
  }
  document.getElementById("row_" + id).classList.add("on");
  if (!was) {
    document.getElementById("hint_" + id).innerHTML = measureHint(r, true, lastMeasured(r, measureDate()), measureDate());
    wireUnmark();
  }
  var save = document.getElementById("saveMeasure");
  save.disabled = false; save.textContent = "שמירה";
}
function wireUnmark() {
  each("[data-unmark]", function (b) {
    b.onclick = function () {
      delete measureDraft().vals[b.getAttribute("data-unmark")];
      view.measureWarn = null;
      saveDrafts(); render();
    };
  });
}
function parseNum(text) { return parseFloat(String(text).replace(",", ".")); }

function wireMeasure() {
  each("[data-measure]", function (el) {
    var id = el.getAttribute("data-measure");
    /* Tapping the number says "same as last time": it counts as measured. */
    el.addEventListener("click", function () {
      if (typeof measureDraft().vals[id] === "string") return;
      if (el.value !== "") markMeasure(id, el.value);
      el.select();
    });
    el.oninput = function () { markMeasure(id, el.value); };
    el.onkeydown = function (e) { if (e.key === "Enter") saveMeasure(); };
  });
  each("[data-step]", function (b) {
    var p = b.getAttribute("data-step").split("|"), id = p[0], dir = Number(p[1]), timer = null, held = false;
    function step() {
      var el = document.getElementById("m_" + id);
      if (!el) { clearTimeout(timer); return; }
      var v = parseNum(el.value);
      if (!isFinite(v)) { el.focus(); return; }
      el.value = (Math.round(v * 10 + dir) / 10).toFixed(1);
      markMeasure(id, el.value);
    }
    /* Held down it keeps going, so a kilo is not ten taps. */
    b.onpointerdown = function () {
      held = false; clearTimeout(timer);
      timer = setTimeout(function rep() { held = true; timer = setTimeout(rep, 90); step(); }, 450);
    };
    b.onpointerup = b.onpointercancel = b.onpointerleave = function () { clearTimeout(timer); };
    b.oncontextmenu = function (e) { e.preventDefault(); };
    b.onclick = function () { if (held) { held = false; return; } step(); };
  });
  wireUnmark();
  on("toggleMeasureDate", function () { view.showMeasureDate = !view.showMeasureDate; render(); });
  on("measureDate", function (e) {
    if (!e.target.value || FT.isFutureDate(e.target.value)) { showToast("אי אפשר למדוד בעתיד"); render(); return; }
    measureDraft().date = e.target.value === FT.todayISO() ? null : e.target.value;
    view.measureWarn = null;
    saveDrafts(); render();
  }, "change");
  on("onProtocol", function () { var d = measureDraft(); d.onProtocol = !d.onProtocol; saveDrafts(); render(); });
  on("saveMeasure", saveMeasure);
}

function saveMeasure() {
  var d = measureDraft(), date = measureDate(), vals = {};
  for (var i = 0; i < MEASURE_ROWS.length; i++) {
    var r = MEASURE_ROWS[i];
    if (typeof d.vals[r.id] !== "string") continue;
    var v = parseNum(d.vals[r.id]);
    if (!isFinite(v) || v < r.min || v > r.max) { showToast(r.name + ": המספר לא תקין"); return; }
    vals[r.id] = +v.toFixed(1);
  }
  if (!Object.keys(vals).length) return;

  /* Warn once, never block: bodies do change, but a jump is usually the tape. */
  if (isFinite(vals.waist) && view.measureWarn === null) {
    var prev = FT.measureSeries(doc.measures, "waistCm").filter(function (p) { return p.date < date; }).pop();
    if (prev && FT.implausibleWaistDelta(prev.kg, vals.waist)) {
      view.measureWarn = Math.abs(vals.waist - prev.kg); render(); return;
    }
  }

  var before = { weights: doc.weights.slice(), measures: doc.measures.slice() }, draft = JSON.parse(JSON.stringify(d));
  var replaced = null;
  if (isFinite(vals.weight)) {
    var up = FT.upsertWeight(doc.weights, date, vals.weight);
    doc.weights = up.weights; replaced = up.replaced;
  }
  if (isFinite(vals.waist) || isFinite(vals.thigh)) {
    doc.measures = FT.upsertMeasure(doc.measures, date, { waistCm: vals.waist, thighCm: vals.thigh }, d.onProtocol);
  }
  // confirm only after the write succeeded — a "saved" that can lie is worse than none
  if (!persist()) {
    doc.weights = before.weights; doc.measures = before.measures;
    showToast("לא ניתן לשמור במכשיר הזה. המספרים נשארו כאן."); return;
  }
  view.drafts.measure = {}; view.measureWarn = null; saveDrafts();
  view.metric = isFinite(vals.weight) ? "weight" : isFinite(vals.waist) ? "waist" : "thigh";
  navigate("trends");
  showToast(replaced ? "נשמר במקום " + replaced.kg.toFixed(1) : date === FT.todayISO() ? "נשמר" : "נשמר ל־" + fmtDate(date), function () {
    doc.weights = before.weights; doc.measures = before.measures;
    view.drafts.measure = draft; saveDrafts();
  });
}
