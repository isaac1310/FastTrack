/* Trends — weight, waist and thigh on one chart, with what went in under it. */
"use strict";

var TREND_WEEKS = 8;
var METRICS = {
  weight: { name: "משקל", unit: "ק״ג" },
  waist: { name: "מותן", unit: "ס״מ", key: "waistCm" },
  thigh: { name: "ירך", unit: "ס״מ", key: "thighCm" }
};

SCREENS.trends = {
  tab: "trends",
  html: trendsScreen,
  wire: function () {
    each("[data-metric]", function (b) {
      b.onclick = function () { view.metric = b.getAttribute("data-metric"); render(); };
    });
    on("chartRange", function () { view.chartAll = !view.chartAll; render(); });
    on("addGoal", function () { view.showGoalForm = true; navigate("records", "goals"); });
    drawChart();
  },
  resize: drawChart
};

/* Every reading of a metric, oldest first; `on` is false for one that was
   saved as off protocol: drawn hollow, never part of the trend. */
function metricPoints(metric) {
  if (metric === "weight") {
    return doc.weights.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; })
      .map(function (w) { return { date: w.date, v: w.kg, on: true }; });
  }
  var key = METRICS[metric].key;
  return doc.measures.filter(function (m) { return FT.hasCm(m[key]); })
    .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
    .map(function (m) { return { date: m.date, v: m[key], on: !!m.onProtocol }; });
}
function metricChange(metric) {
  if (metric === "weight") {
    var w = FT.weightWeekChange(doc.weights);
    // a week's change from August is not this week's change
    var old = w.date && FT.daysBetween(w.date, FT.todayISO()) > FT.PACE_STALE_DAYS;
    return { date: w.date, value: w.trend, delta: old ? null : w.delta };
  }
  var c = FT.measureWeekChange(doc.measures, METRICS[metric].key);
  if (c.value === null) {
    var pts = metricPoints(metric);
    if (pts.length) return { date: pts[pts.length - 1].date, value: pts[pts.length - 1].v, delta: null };
  }
  return c;
}

/* The dates on the chart: eight calendar weeks, or everything. Falls back to
   everything when the eight weeks hold too little to draw. */
function chartRange(points) {
  var today = FT.todayISO();
  var from = FT.dayRange(FT.weekStart(today), (TREND_WEEKS - 1) * 7, 0)[0];
  var inside = points.filter(function (p) { return p.date >= from; });
  var hasOlder = points.length > inside.length;
  var all = hasOlder && (view.chartAll || inside.length < 2);
  if (all) from = points[0].date;
  return {
    all: all, canToggle: hasOlder && inside.length >= 2, from: from, today: today,
    days: all ? Math.max(1, FT.daysBetween(from, today) + 1) : TREND_WEEKS * 7
  };
}

function weeksWords(days) {
  var w = Math.round(days / 7);
  return w < 2 ? n(Math.max(1, days)) + " ימים" : w === 2 ? "שבועיים" : n(w) + " שבועות";
}

/* One sentence for the chosen metric. States what was measured; a cause is
   only ever "fits", never claimed. */
function trendHeadline(metric, points, range) {
  var on_ = points.filter(function (p) { return p.on && p.date >= range.from; });
  if (on_.length < 2) {
    return metric === "weight" ? "שתי שקילות, ויש מגמה" : "שתי מדידות לפי הפרוטוקול, ויש מגמה";
  }
  if (metric === "weight") {
    var cs = FT.compositionSignal(doc.weights, doc.measures);
    var last = doc.measures.reduce(function (m, x) { return FT.hasCm(x.waistCm) && x.onProtocol && x.date > m ? x.date : m; }, "");
    var fresh = last && FT.daysBetween(last, range.today) <= FT.MEASURE_STALE_DAYS;
    if (fresh && cs.status === "fat") return "גם המותן יורדת. מתאים לירידה בשומן.";
    if (fresh && cs.status === "flag") return "המשקל יורד, המותן כמעט לא. אולי מים, שריר או הסרט.";
    if (fresh && cs.status === "recomp") return "המותן יורדת והמשקל עומד. לרוב סימן טוב.";
  }
  var sm = FT.smoothWeights(on_.map(function (p) { return { date: p.date, kg: p.v }; }));
  var a = sm[0], b = sm[sm.length - 1], d = +(b.trend - a.trend).toFixed(1);
  var span = weeksWords(FT.daysBetween(a.date, b.date)), unit = METRICS[metric].unit;
  var name = { weight: "המשקל", waist: "המותן", thigh: "הירך" }[metric];
  if (Math.abs(d) < 0.5) return name + (metric === "weight" ? " יציב" : " יציבה") + " כבר " + span;
  return (d < 0 ? "פחות " : "עוד ") + n(Math.abs(d).toFixed(1)) + " " + unit +
    (metric === "weight" ? "" : " ב" + METRICS[metric].name) + " ב־" + span;
}

function trendsScreen() {
  var metric = view.metric, points = metricPoints(metric), range = chartRange(points);
  var tiles = Object.keys(METRICS).map(function (k) {
    var c = metricChange(k);
    return '<button class="mTile" data-metric="' + k + '" aria-pressed="' + (k === metric) + '"><span class="mName">' + METRICS[k].name + '</span>' +
      '<span class="mVal n">' + (c.value === null ? "—" : c.value.toFixed(1)) + '</span>' +
      '<span class="mDelta">' + (c.value === null ? "לא נמדד" : c.delta !== null ? n(signed(c.delta)) + " בשבוע"
        : daysAgoLabel(FT.daysBetween(c.date, FT.todayISO()))) + '</span></button>';
  }).join("");

  var chart = '<section class="card chartCard"><h2 class="cardTitle">' + trendHeadline(metric, points, range) + '</h2>' +
    (points.length ? '<div class="plot" id="chart" dir="ltr"></div>' : '<div class="empty">עוד אין מדידות של ' + METRICS[metric].name + '.</div>') +
    '<div class="under" dir="ltr">' + (range.all ? "" : lanesHtml(range)) +
    '<div class="chartDates"><span class="n">' + fmtDate(range.from) + '</span>' +
    (range.canToggle ? '<button class="linkBtn" id="chartRange">' + (view.chartAll ? n(TREND_WEEKS) + ' שבועות' : 'מההתחלה') + '</button>' : '') +
    '<span class="n">' + fmtDate(range.today) + '</span></div></div></section>';

  return {
    head: '<header class="head full"><h1 class="screenTitle big">מגמות</h1><span class="headR">' +
      '<button class="linkBtn quiet tall" data-goto="records">כל המדידות</button>' +
      '<button class="btn primary slim" data-goto="measure">מדידה חדשה</button></span></header>',
    body: '<div class="mTiles full" role="group" aria-label="מה להציג">' + tiles + '</div>' +
      '<div class="full">' + chart + '</div><div class="full">' + goalCard() + '</div>' +
      '<div class="foot full">קצב של ' + n("0.5") + ' עד ' + n("1") + ' ק״ג בשבוע נחשב בר־קיימא לרוב האנשים. לא ייעוץ רפואי.</div>'
  };
}

/* How many times a week each item went in, one column under each week of the
   chart. Counts only: side by side with the weight, not an explanation of it. */
function lanesHtml(range) {
  var weeks = [];
  for (var i = 0; i < TREND_WEEKS; i++) weeks.push(FT.dayRange(range.from, 0, i * 7)[i * 7]);
  return FT.INTAKE_ITEMS.map(function (it) {
    var ui = ITEM_UI[it.key];
    return '<div class="wkLane"><div class="wkCells">' + weeks.map(function (w) {
      var c = FT.intakeTotals(doc.intakeLog, w, FT.dayRange(w, 0, 6)[6])[it.key] || 0;
      return c ? '<span class="wk n" style="background:var(--' + ui.tone + ')">' + c + '</span>' : '<span class="wk none n">0</span>';
    }).join("") + '</div><span class="wkName" dir="rtl">' + ui.name + '</span></div>';
  }).join("");
}

/* ---------- chart ---------- */
var CHART_H = 210, CHART_GUTTER = 50;

/* Three round values inside the range. */
function niceTicks(lo, hi) {
  var span = hi - lo, step = [0.5, 1, 2, 2.5, 5, 10, 20, 50].filter(function (s) { return span / s <= 4; })[0] || 100;
  var out = [];
  for (var v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(+v.toFixed(1));
  return out.slice(-4);
}

/* Drawn after the page is laid out, at its real width, so dots stay round. */
function drawChart() {
  var el = document.getElementById("chart");
  if (!el) return;
  var metric = view.metric, points = metricPoints(metric), range = chartRange(points);
  var W = el.clientWidth, H = CHART_H, plotW = W - CHART_GUTTER;
  var shown = points.filter(function (p) { return p.date >= range.from && p.date <= range.today; });
  /* Smoothed over every on-protocol reading, then cut to the dates on show, so
     the line does not change shape with the zoom. A little smoother than the
     numbers use: this line is for the eye, and nothing is computed from it. */
  var line = FT.smoothWeights(points.filter(function (p) { return p.on; }).map(function (p) { return { date: p.date, kg: p.v }; }), 0.15)
    .filter(function (p) { return p.date >= range.from; });
  if (!shown.length) { el.innerHTML = '<div class="empty" dir="rtl">אין מדידות בתקופה הזאת.</div>'; return; }

  var vals = shown.map(function (p) { return p.v; }).concat(line.map(function (p) { return p.trend; }));
  var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  var goal = metric === "weight" ? FT.nextGoal(doc.goals) : null;
  /* A goal far below would press the whole curve flat; the goal card has it. */
  var goalIn = goal && goal.targetKg < hi + 3 && goal.targetKg > lo - Math.max(6, (hi - lo) * 1.5);
  if (goalIn) { lo = Math.min(lo, goal.targetKg); hi = Math.max(hi, goal.targetKg); }
  var pad = Math.max(0.5, (hi - lo) * 0.08);
  lo -= pad; hi += pad;

  var X = function (d) { return (FT.daysBetween(range.from, d) + 0.5) / range.days * plotW; };
  var Y = function (v) { return 8 + (hi - v) / (hi - lo) * (H - 16); };
  var f = function (v) { return v.toFixed(1); };

  var svg = '<svg role="img" aria-label="' + METRICS[metric].name + ', ' + fmtDate(range.from) + ' עד ' + fmtDate(range.today) +
    '" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" fill="none">', labels = "";
  var goalY = goalIn ? Y(goal.targetKg) : -99;
  niceTicks(lo, hi).forEach(function (v) {
    var y = Y(v);
    svg += '<path d="M0 ' + f(y) + 'H' + (W - 36) + '" stroke="var(--border)"></path>';
    labels += '<span class="tick n" style="top:' + (y - 9).toFixed(0) + 'px">' + v + '</span>';
  });
  if (goalIn) {
    svg += '<path d="M0 ' + f(goalY) + 'H' + (W - 36) + '" stroke="var(--muted)" stroke-width="2" stroke-dasharray="5 5"></path>';
    labels += '<span class="goalTag" dir="rtl" style="top:' + (goalY < 26 ? goalY + 3 : goalY - 21).toFixed(0) + 'px">יעד ' + n(goal.targetKg) + '</span>';
  }
  var r = shown.length > 90 ? 1.8 : 2.8;
  shown.forEach(function (p) {
    svg += '<circle cx="' + f(X(p.date)) + '" cy="' + f(Y(p.v)) + '" r="' + r + '" ' +
      (p.on ? 'fill="var(--dot)"' : 'stroke="var(--dot)" stroke-width="1.5"') + '></circle>';
  });
  /* The line stops at a long gap instead of being drawn across days nobody measured. */
  var gap = metric === "weight" ? FT.PACE_STALE_DAYS : FT.MEASURE_STALE_DAYS, d = "";
  line.forEach(function (p, i) {
    var joined = i && FT.daysBetween(line[i - 1].date, p.date) <= gap;
    d += (joined ? "L" : "M") + f(X(p.date)) + " " + f(Y(p.trend)) + " ";
  });
  if (d) svg += '<path d="' + d + '" stroke="var(--text)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"></path>';
  if (line.length) {
    var e = line[line.length - 1];
    svg += '<circle cx="' + f(X(e.date)) + '" cy="' + f(Y(e.trend)) + '" r="7" fill="var(--st2)" stroke="var(--text)" stroke-width="3"></circle>';
  }
  el.innerHTML = svg + '</svg>' + labels;
}

/* ---------- the next goal ---------- */
function goalCard() {
  var g = FT.nextGoal(doc.goals), pace = FT.paceToGoal(g, doc.weights);
  if (!g) {
    return '<section class="card goalCard"><div class="cardHead"><h2 class="cardTitle">אין יעד פעיל</h2>' +
      '<button class="linkBtn tall" id="addGoal">הוספת יעד</button></div></section>';
  }
  var html = '<button class="card goalCard" data-goto="records" data-arg="goals"><span class="cardHead">' +
    '<span class="cardTitle">' + esc(g.label || "יעד") + ', ' + n(g.targetKg) + ' ק״ג</span><span class="hint">' + n(fmtDate(g.date)) + '</span></span>';
  if (!pace) return html + '<span class="goalRow">שקילה אחת, ויש קצב.</span></button>';

  /* What is left is counted from the number on the weight tile, so the two agree. */
  var now = +metricChange("weight").value.toFixed(1), left = +(now - g.targetKg).toFixed(1);
  var done = FT.goalProgress(g, doc.weights, now);
  if (done !== null) html += '<span class="bar"><span style="width:' + (done * 100).toFixed(0) + '%"></span></span>';
  var verdict = { ahead: "לפני הקצב", onpace: "בקצב", behind: "מאחורי הקצב" }[pace.verdict];
  html += '<span class="goalRow"><span>' + (left > 0 ? 'נשארו <b>' + n(left.toFixed(1)) + '</b> ק״ג' : 'היעד הושג') + '</span><span>' +
    (verdict ? 'הצפי <b>' + n(pace.projectedWeightAtGoal.toFixed(1)) + '</b>, ' + verdict
      : pace.verdict === "stale" ? 'אין שקילה כבר ' + n(pace.staleDays) + ' ימים' : 'עוד אין מספיק שקילות') + '</span></span>';
  if (pace.aggressive) {
    html += '<span class="goalWarn">הקצב הנדרש ' + n(pace.requiredKgPerWeek.toFixed(1)) + ' ק״ג בשבוע, מהיר מדי לרוב האנשים.</span>';
  }
  return html + '</button>';
}
