/* Made-up data for design review, behind ?demo= or the demo pages. */
"use strict";

/* ---------- demo seeding, for design review ---------- */
function seedDemo(kind) {
  var d = FT.emptyDoc();
  d.profile = { heightCm: 169, startWeight: 76, startDate: "2026-07-21", thighSide: "right" };
  d.goals = [
    { id: "g_paris", label: "פריז", date: "2026-09-18", targetKg: 70, deletedAt: null },
    { id: "g_long", label: "יעד ארוך טווח", date: "2026-12-31", targetKg: 66, deletedAt: null }
  ];
  if (kind === "empty") { d.goals = []; d.weights = []; return d; }

  var base = 76, slope = kind === "behind" ? -0.035 : -0.13;
  var noise = [0.4, -0.3, 0.15, 0.6, -0.5, 0.2, -0.1, 0.45, -0.35, 0.05,
               0.3, -0.6, 0.25, 0.1, -0.2, 0.5, -0.45, 0.15, 0.35, -0.25, 0.1, 0.4];
  var start = new Date("2026-07-21T12:00:00");
  for (var i = 0; i < 22; i++) {
    var dt = new Date(start); dt.setDate(dt.getDate() + i);
    if (i === 9 || i === 15) continue;
    d.weights.push({ date: FT.todayISO(dt), kg: +(base + slope * i + noise[i]).toFixed(1) });
  }
  d.measures = [
    { date: "2026-07-21", waistCm: 98.5, thighCm: 58.0, onProtocol: true },
    { date: "2026-07-28", waistCm: 97.4, thighCm: 57.6, onProtocol: true },
    { date: "2026-08-04", waistCm: 96.2, thighCm: 57.5, onProtocol: true },
    { date: "2026-08-09", waistCm: 99.0, thighCm: 57.4, onProtocol: false }
  ];
  // intake: timestamped events. A heavier week in the middle so the weekly
  // table has something in it, plus a few doses in the last couple of hours
  // so the live body-status estimates are non-zero in the demo.
  var intakePattern = [
    [2,0,0,1],[3,1,0,1],[2,0,2,0],[2,0,0,1],[3,0,1,1],[2,1,3,2],[1,0,4,1],
    [2,0,0,1],[3,0,0,0],[2,1,1,1],[2,0,0,1],[3,0,2,1],[2,0,0,0],[2,0,1,1],
    [3,0,0,1],[2,0,0,0],[2,1,0,1],[3,0,1,1],[2,0,0,1],[2,0,0,0],[3,0,1,1],[2,0,0,1]
  ];
  for (var j = 0; j < 22; j++) {
    var idt = new Date(start); idt.setDate(idt.getDate() + j);
    var pat = intakePattern[j];
    var dayISO = FT.todayISO(idt);
    var isToday = dayISO === FT.todayISO();
    [["coffeeBlack", pat[0], 7], ["coffeeMilk", pat[1], 10], ["alcohol", pat[2], 20], ["meat", pat[3], 13]]
      .forEach(function (spec) {
        for (var q = 0; q < spec[1]; q++) {
          var at = new Date(dayISO + "T12:00:00");
          at.setHours(spec[2] + q, 15, 0, 0);
          d.intakeLog.push({ at: at.getTime(), key: spec[0], approx: !isToday });
        }
      });
  }
  var now = Date.now();
  // recent, real-timestamped doses so the live estimates render in the demo
  d.intakeLog.push({ at: now - 70 * 60000, key: "coffeeBlack", approx: false });
  d.intakeLog.push({ at: now - 5.5 * 3600000, key: "coffeeBlack", approx: false });
  if (kind === "behind") d.intakeLog.push({ at: now - 40 * 60000, key: "alcohol", approx: false });
  // multi-day gaps, so the summary has something to say across all three
  d.intakeLog = d.intakeLog.filter(function (e) {
    if (e.key === "meat" && e.at > now - 3 * 86400000) return false;
    if (e.key === "alcohol" && !e.approx === false && e.at > now - 7 * 86400000) return false;
    return true;
  });
  d.intakeLog.sort(function (a, b) { return a.at - b.at; });
  d.fastHistory = [
    { start: now - 4 * 86400000 - 17 * 3600000, end: now - 4 * 86400000, protocolHours: 16 },
    { start: now - 3 * 86400000 - 16.5 * 3600000, end: now - 3 * 86400000, protocolHours: 16 },
    { start: now - 2 * 86400000 - 18.2 * 3600000, end: now - 2 * 86400000, protocolHours: 18 },
    { start: now - 1 * 86400000 - 15.8 * 3600000, end: now - 1 * 86400000, protocolHours: 16 }
  ];
  if (kind !== "idle" && kind !== "behind") {
    d.session = { start: now - 14.4 * 3600000, protocolHours: 18 };
  }
  // day notes for the new screens
  var t0 = FT.todayISO();
  d.days = FT.setSlotText({}, t0, "morning", "יוגורט + אגוזים");
  d.days = FT.setSlotText(d.days, t0, "lunch", "עוף וסלט, אורז");
  d.days = FT.setDayTag(d.days, t0, "lunch", "carb");
  d.days = FT.setSlotText(d.days, t0, "mid2", "גלידה קטנה");
  d.days = FT.setDayTag(d.days, t0, "mid2", "happy");
  d.days = FT.setTraining(d.days, t0, true);
  var t1 = FT.todayISO(new Date(Date.now() + 86400000));
  d.days = FT.setSlotText(d.days, t1, "dinner", "תכנון: דגים וירקות");
  d.lastExportAt = kind === "behind" ? null : new Date(now - 2 * 86400000).toISOString();
  return d;
}
