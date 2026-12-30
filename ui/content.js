/* What the screens say, short. The long versions stay in app.js (PHASES,
 * INTAKE_ITEMS, the timelines) and are one tap away on the body and items
 * screens. Same content rules: typical, not personal; nothing unproven stated
 * as fact; every live number marked as an estimate.
 */
"use strict";

/* Five stages for the eye. PHASES splits 24+ further, at 36 and 72, and those
   warnings still take over once a fast gets there. */
var STAGES = [
  { from: 0, to: 4, mark: "0", band: "אוכל", hero: "מעכלים את הארוחה", name: "מעכלים",
    head: "נמנום קל", heart: "רגוע", liver: "אוגר סוכר", stomach: "מלאה", muscles: "רגיל", fuel: "סוכר מהאוכל",
    help: "מים. זה הכול.", ayur: "כבדות, קפהה עולה",
    feel: { stomach: ["שובע", "הארוחה מתעכלת"], energy: ["נמנום קל", "אחרי ארוחה גדולה"], head: ["ראש", "כרגיל"] } },
  { from: 4, to: 12, mark: "4", band: "סוכר", hero: "שורפים סוכר מהכבד", name: "שורפים סוכר מהכבד",
    head: "ריכוז יורד מעט", heart: "רגיל", liver: "מפרק מאגרים", stomach: "רעב בגלים", muscles: "רגיל", fuel: "סוכר מהכבד",
    help: "מים, קפה שחור או תה. הגל חולף תוך כ־20 דקות.", ayur: "חום וחדות, פיטה עולה",
    feel: { stomach: ["רעב בגלים", "עובר תוך 20 דק׳"], energy: ["אנרגיה", "לפעמים יורדת קצת"], head: ["ריכוז", "לפעמים יורד קצת"] } },
  { from: 12, to: 16, mark: "12", band: "מעבר", hero: "עוברים לשריפת שומן", name: "עוברים לשומן",
    head: "חד, אולי כאב קל", heart: "דרוך", liver: "כמעט ריק מסוכר", stomach: "רעב בשיא", muscles: "רגיל", fuel: "שומן",
    help: "קורט מלח במים. מתאים גם לכאב ראש.", ayur: "קלילות ויובש, ואטה עולה",
    feel: { stomach: ["רעב בשיא", "עובר תוך 20 דק׳"], energy: ["ערנות", "אצל חלק מהאנשים"], head: ["ראש", "אם כואב, מים ומלח"] } },
  { from: 16, to: 24, mark: "16", band: "שומן", hero: "קטוזיס מוקדם", name: "קטוזיס מוקדם",
    head: "צלול, או סחרחורת", heart: "רגיל", liver: "מייצר קטונים", stomach: "הרעב נחלש", muscles: "אימון קל בלבד", fuel: "שומן וקטונים",
    help: "מים ומלח. אימון כבד יחכה.", ayur: "קלילות ויובש, ואטה עולה",
    feel: { stomach: ["רעב נחלש", "אצל חלק מהאנשים"], energy: ["צלילות", "או עייפות, זה משתנה"], head: ["ראש", "סחרחורת? מים ומלח"] } },
  { from: 24, to: Infinity, mark: "24+", band: "עמוק", hero: "קטוזיס עמוק", name: "קטוזיס עמוק",
    head: "צלול או עייף", heart: "לחץ דם יורד", liver: "קטונים בשיא", stomach: "שקטה", muscles: "קר וחלש", fuel: "קטונים ושומן",
    help: "להתייעץ עם רופא. סחרחורת חזקה, דפיקות לב או בלבול: מפסיקים.", ayur: "קור ויובש, ואטה גבוהה",
    feel: { stomach: ["רעב שקט", "לרוב כבר לא הבעיה"], energy: ["עייפות וקור", "לנוח, לא להתאמץ"], head: ["סחרחורת", "אם היא חזקה, מפסיקים"] } }
];
function stageIndex(hours) {
  var h = isFinite(hours) ? Math.max(0, hours) : 0;
  for (var i = STAGES.length - 1; i > 0; i--) if (h >= STAGES[i].from) return i;
  return 0;
}
/* The stage's name, or the deeper PHASES label past 36 hours. */
function heroName(hours) {
  return hours >= 36 ? FT.getPhase(hours).label : STAGES[stageIndex(hours)].hero;
}

/* How the four items look, and how long each is felt.
   strong / weak are hours after the item, from the same sources as the
   timelines in app.js: caffeine's ~5h half-life and the ~30mg sleep line; one
   drink cleared in about an hour with sleep and recovery felt to ~16h; meat
   4-5h in the stomach; bloating within ~6h. */
var COFFEE_WEAK_H = FT.CAFFEINE_HALF_LIFE_H * Math.log(100 / FT.CAFFEINE_SLEEP_MG) / Math.LN2;
var ITEM_UI = {
  coffeeBlack: { name: "קפה", icon: "cup", tone: "cof", strong: 5, weak: COFFEE_WEAK_H, did: "שתיתי קפה", keys: "CAFFEINE_KEYS" },
  alcohol: { name: "אלכוהול", icon: "glass", tone: "alc", strong: 1, weak: 16, did: "שתיתי", keys: "ALCOHOL_KEYS" },
  meat: { name: "בשר", icon: "steak", tone: "meat", strong: 5, weak: 5, did: "אכלתי", keys: "MEAT_KEYS" },
  gluten: { name: "גלוטן", icon: "wheat", tone: "glu", strong: 0, weak: 6, did: "אכלתי", keys: "GLUTEN_KEYS" }
};

/* The latest entry of an item: when, and whether the hour is known. */
function lastEntry(key, nowMs) {
  var now = isFinite(nowMs) ? nowMs : Date.now();
  var last = null;
  (doc.intakeLog || []).forEach(function (e) {
    if (e && e.key === key && isFinite(e.at) && e.at <= now && (!last || e.at > last.at)) last = e;
  });
  return last;
}
function lastLabel(key) {
  var e = lastEntry(key);
  if (!e) return "";
  /* A backdated entry knows its day, not its hour. */
  return e.approx ? daysAgoLabel(FT.daysBetween(FT.todayISO(new Date(e.at)), FT.todayISO())) : agoLabel(e.at);
}

/* When an item was felt: [{from, to}], overlapping ones joined. Entries with
   no known hour are left out, as in every live estimate. */
function itemSpans(key, nowMs) {
  var ui = ITEM_UI[key], out = [];
  (doc.intakeLog || []).filter(function (e) {
    return e && e.key === key && isFinite(e.at) && !e.approx && e.at <= nowMs;
  }).sort(function (a, b) { return a.at - b.at; }).forEach(function (e) {
    var to = e.at + ui.weak * 3600000, prev = out[out.length - 1];
    if (prev && e.at <= prev.to) prev.to = Math.max(prev.to, to);
    else out.push({ from: e.at, to: to });
  });
  if (key === "coffeeBlack" && out.length) {
    /* Cups add up, so the running one ends when the total is low, not each cup. */
    var caf = FT.caffeineNow(doc.intakeLog, nowMs), end = out[out.length - 1];
    if (caf.clearAtMs && caf.hoursToThreshold > 0 && end.to > nowMs) end.to = Math.max(end.to, caf.clearAtMs);
  }
  return out;
}

/* Three short feelings: the stage of the fast, with whatever is in the body
   taking over the part it changes. Every override needs a logged entry. */
function feelNow(nowMs) {
  var now = isFinite(nowMs) ? nowMs : Date.now();
  var h = doc.session ? activeHours() : null;
  var s = STAGES[h === null ? 0 : stageIndex(h)];
  var out = { stomach: s.feel.stomach, energy: s.feel.energy, head: s.feel.head };
  if (h === null) out = { stomach: ["בטן", "לא בצום"], energy: ["אנרגיה", "כרגיל"], head: ["ראש", "כרגיל"] };

  var log = doc.intakeLog;
  var caf = FT.caffeineNow(log, now), cafS = FT.caffeineSince(log, now);
  var alc = FT.alcoholNow(log, now), alcS = FT.alcoholSince(log, now);
  var meat = lastEntry("meat", now), glu = lastEntry("gluten", now);
  var fresh = function (e, hours) { return e && !e.approx && now - e.at < hours * 3600000; };

  if (fresh(glu, 6)) out.stomach = ["אולי נפיחות", "מהחיטה, עד 6 שעות"];
  if (fresh(meat, 5) && (h === null || h < 5)) out.stomach = ["כובד", "בשר, עד 5 שעות"];

  if (alc.units > 0.05) out.energy = ["אלכוהול בדם", "עד בערך " + fmtClock(alc.clearAtMs)];
  else if (alcS && alcS.hours < 16) out.energy = ["עייפות", "אחרי אלכוהול"];
  else if (caf.mg > 60) out.energy = ["ערנות", h !== null && h >= 12 ? "קפה וצום יחד" : "מהקפה"];
  else if (cafS && cafS.hours >= 5 && cafS.hours < 10) out.energy = ["נפילה", "הקפה יורד"];

  /* Two causes in sight at once: name both rather than blame one. */
  if (FT.headacheAmbiguous(log, h, now)) out.head = ["אם הראש כואב", "חסר קפה, או מלח"];
  return out;
}
