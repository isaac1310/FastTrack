/* What goes in — how long each item is felt, and what it does to the fast. */
"use strict";

var ITEMS_AXIS_H = 16;

SCREENS.items = { tab: "home", html: itemsScreen, wire: wireItems };

/* Four short facts an item. The live ones come from the log and are marked "~";
   the rest are the short form of INTAKE_ITEMS in app.js. */
function itemFacts(key) {
  var log = doc.intakeLog;
  if (key === "coffeeBlack") {
    var caf = FT.caffeineNow(log), s = FT.caffeineSince(log), busy = caf.hoursToThreshold > 0;
    return [
      ["על הצום", "ממשיך כרגיל"],
      ["בגוף עכשיו", caf.mg > 0 ? "כ־" + caf.mg + " מ״ג קפאין" : "אין קפאין"],
      ["מרגישים", s && s.hours >= 10 && s.hours < 51 ? "מי ששותה קבוע: אולי כאב ראש" : "ערנות, ואז נפילה אחרי 5 שעות"],
      ["על השינה", busy ? "חלש מ־" + "~" + fmtClock(Math.round(caf.clearAtMs / 600000) * 600000) : s ? "כבר כמעט לא מפריע" : "מפריע עד 9 שעות אחרי"]
    ];
  }
  if (key === "alcohol") {
    var alc = FT.alcoholNow(log);
    return [
      ["על הצום", "שריפת השומן נעצרת, כשעה למנה"],
      alc.units > 0.05 ? ["בגוף עכשיו", "כ־" + alc.units.toFixed(1) + " מנות, עד ~" + fmtClock(alc.clearAtMs)]
                       : ["על המשקל", "ההשפעה הישירה ביותר מהארבעה"],
      ["מרגישים", "רעב, ומחר עייפות ויובש"],
      ["על השינה", "מקוטעת, גם אם נרדמים מהר"]
    ];
  }
  if (key === "meat") {
    return [
      ["על הצום", "השעון מתחיל מחדש"],
      ["בקיבה", "4 עד 5 שעות"],
      ["מרגישים", "שובע ארוך, לפעמים כובד"],
      ["על המשקל", "משביע. חלק מהקלוריות הולך על העיכול"]
    ];
  }
  return [
    ["על הצום", "נשבר בגלל הקלוריות"],
    ["מרגישים", "אולי נפיחות, עד 6 שעות"],
    ["למה", "לרוב הפחמימות שבחיטה, לא הגלוטן"],
    ["חושדים בצליאק?", "בדיקת דם לפני שמפסיקים"]
  ];
}

/* The longer read: where this item stands now, and what is known about it. */
function itemMore(key) {
  var it = FT.intakeItem(key), ui = ITEM_UI[key], html = "";
  var since = { coffeeBlack: FT.caffeineSince, alcohol: FT.alcoholSince, meat: FT.meatSince, gluten: FT.glutenSince }[key](doc.intakeLog);
  if (since) {
    var st = since.stage, clean = FT.abstinenceDays(doc.intakeLog, FT[ui.keys]);
    html += blk("עכשיו: " + st.label + (clean > 0 ? ", " + (clean === 1 ? "יום אחד בלי" : clean + " ימים בלי") : ""), st.now) +
      blk("מה זה מרגיש", st.feel) + (st.helps !== "—" ? blk("מה עוזר", st.helps) : "");
  }
  html += blk("על הצום", it.fasting) + blk("על הגוף", it.effect) + blk("זמנים", it.timing) +
    (it.caution ? blk("לדעת", it.caution, "warn") : "");
  FT.ayurActiveItems(doc.intakeLog).forEach(function (a) {
    if ((a.id === "coffee" ? "coffeeBlack" : a.id) === key) {
      html += blk("במסורת האיורוודית, לא מדע", a.text + (doc.session ? " " + a.withFasting : ""));
    }
  });
  return html;
}

function itemsScreen() {
  var openKey = view.openItem === null ? "coffeeBlack" : view.openItem;
  return {
    head: backHead("מה נכנס לגוף", "home"),
    body: '<div class="full itemsScreen"><div class="itemsKey"><span>כמה שעות זה משפיע</span><span class="keyR">' +
      '<span class="keyI"><i></i>חזק</span><span class="keyI weak"><i></i>חלש</span></span></div>' +
      FT.INTAKE_ITEMS.map(function (it) { return itemCard(it, it.key === openKey); }).join("") +
      '<div class="foot start">הערכות לפי ערכים טיפוסיים. משתנה בין אנשים. לא ייעוץ רפואי.</div></div>'
  };
}

function itemCard(it, isOpen) {
  var ui = ITEM_UI[it.key], fasting = !!doc.session;
  var w = function (h) { return Math.min(100, h / ITEMS_AXIS_H * 100).toFixed(0) + "%"; };
  var html = '<section class="item"><button class="itemHead" data-item="' + it.key + '" aria-expanded="' + isOpen + '">' +
    '<span class="itemRow"><span class="itemL"><span class="itemIcon" style="color:var(--' + ui.tone + '-ink)">' + icon(ui.icon, 24) + '</span>' +
    '<span class="itemName">' + esc(it.label) + '</span><span class="itemLast">' + lastLabel(it.key) + '</span></span>' +
    '<span class="chipV ' + (it.breaksFast ? "breaks" : "keeps") + '">' + (it.breaksFast ? "שובר צום" : "לא שובר") + '</span></span>' +
    '<span class="effect" dir="ltr"><span class="weak" style="width:' + w(ui.weak) + ';background:var(--' + ui.tone + '-ink)"></span>' +
    '<span style="width:' + w(ui.strong) + ';background:var(--' + ui.tone + '-ink)"></span></span></button>';
  if (!isOpen) return html + '</section>';

  html += '<div class="itemBody"><div class="effectAxis" dir="ltr"><span>0</span><span>4</span><span>8</span><span>12</span>' +
    '<span dir="rtl"><span class="n">16</span> שעות</span></div><div class="facts">' +
    itemFacts(it.key).map(function (f) {
      return '<div class="fact"><span class="factK">' + esc(f[0]) + '</span><span class="factV">' + numbersIn(f[1]) + '</span></div>';
    }).join("") + '</div>';
  if (it.breaksFast && fasting) {
    html += '<button class="btn primary" data-logitem="' + it.key + '" data-end="1">' + ui.did + ', לסיים את הצום</button>' +
      '<button class="linkBtn tall" data-logitem="' + it.key + '">רק לרשום, הצום ממשיך</button>';
  } else {
    html += '<button class="btn primary" data-logitem="' + it.key + '">' + ui.did + ' עכשיו</button>';
  }
  return html + fold("item_" + it.key, "עוד על " + ui.name, view.folds["item_" + it.key] ? itemMore(it.key) : "") + '</div></section>';
}

function wireItems() {
  each("[data-item]", function (b) {
    b.onclick = function () {
      var k = b.getAttribute("data-item"), cur = view.openItem === null ? "coffeeBlack" : view.openItem;
      view.openItem = cur === k ? "" : k;
      render();
    };
  });
  each("[data-logitem]", function (b) {
    b.onclick = function () { logItem(b.getAttribute("data-logitem"), b.getAttribute("data-end") === "1"); };
  });
}
