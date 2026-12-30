/* Now — the running fast, or a new one. */
"use strict";

SCREENS.home = {
  tab: "home",
  html: function () {
    return {
      head: brandHead(),
      body: (doc.session ? '<div class="col">' + heroCard() + longFastCard() + '</div><div class="col">' + feelCard()
                         : '<div class="col">' + startCard() + '</div><div class="col">' + lastFastsCard()) +
        addCard() + '<div class="foot">ערכים טיפוסיים, לא מדידה ולא ייעוץ רפואי.</div></div>'
    };
  },
  wire: wireNow,
  tick: tickNow
};

/* ---------- the running fast ---------- */
function heroCard() {
  var h = activeHours();
  return '<section class="hero" aria-label="הצום הנוכחי">' +
    '<div class="heroTop" id="heroTop" style="background:var(--st' + stageIndex(h) + ')">' +
    '<div class="heroLine"><h1 class="screenTitle heroName" id="heroName">' + esc(heroName(h)) + '</h1>' +
    '<button class="btn onStage" id="stopBtn">סיום</button></div>' +
    '<div class="heroTimeRow"><span class="heroTime n" id="heroTime">' + fmtHM(floorMin(h)) + '</span>' +
    '<button class="iconBtn" id="toggleStartEdit" aria-label="עריכת שעת ההתחלה" aria-expanded="' + view.showStartEdit + '">' +
    icon("pencil") + '</button></div>' +
    '<div class="heroGoal" id="heroGoal">' + goalLine(h) + '</div>' +
    (view.showStartEdit
      ? '<label class="heroEdit">התחלתי ב־<input type="datetime-local" id="startEdit" value="' +
        toLocalInput(doc.session.start) + '" max="' + toLocalInput(Date.now()) + '"/></label>'
      : '') +
    '</div><div class="axisBox" dir="ltr" id="axis">' + axisHtml(h, Date.now()) + '</div></section>';
}
/* Whole minutes that have passed: 14:24:50 reads 14:24, never 14:25. */
function floorMin(hours) { return Math.floor(Math.max(0, hours) * 60 + 1e-6) / 60; }

function goalLine(h) {
  var s = doc.session;
  if (!s.protocolHours) return "התחלה " + whenLabel(s.start);
  var goalAt = s.start + s.protocolHours * 3600000;
  var left = s.protocolHours - floorMin(h);
  if (left > 0) return "עוד <b>" + n(fmtHM(left)) + "</b> ליעד, " + whenLabel(goalAt);
  return "היעד הושג. <b>" + n(fmtHM(-left)) + "</b> מעבר ל־" + n(s.protocolHours) + " שעות";
}

/* One time axis from the start of the fast: the stages, and under them what
   went into the body, each bar placed when it was taken and as long as it is
   felt. Left to right, like every chart here. */
function axisHtml(h, now) {
  var s = doc.session, target = s.protocolHours;
  var span = Math.max(16, target ? target * 1.375 : 0, h * 1.25);
  var pc = function (x) { return (Math.max(0, Math.min(span, x)) / span * 100).toFixed(2) + "%"; };

  var band = STAGES.map(function (st, i) {
    if (st.from >= span) return "";
    var w = (Math.min(st.to, span) - st.from) / span * 100;
    return '<div class="bandSeg" style="width:' + w.toFixed(2) + '%;background:var(--st' + i + ')">' +
      (w >= 11 ? esc(st.band) : "") + '</div>';
  }).join("");

  var lanes = FT.INTAKE_ITEMS.map(function (it) {
    var ui = ITEM_UI[it.key];
    var bars = itemSpans(it.key, now).filter(function (sp) { return sp.to > s.start; }).map(function (sp) {
      var a = Math.max(0, (sp.from - s.start) / 3600000), b = Math.min(span, (sp.to - s.start) / 3600000);
      var w = (b - a) / span * 100;
      var text = w >= 42 && sp.to > now ? ui.name + " עד " + estClock(sp.to) : w >= 24 ? ui.name : "";
      return '<div class="lane-bar" style="left:' + pc(a) + ';width:' + w.toFixed(2) + '%;background:var(--' + ui.tone + ')">' +
        icon(ui.icon, 17) + (text ? '<span>' + text + '</span>' : '') + '</div>';
    });
    return bars.length ? '<div class="lane">' + bars.join("") + '</div>' : "";
  }).join("");

  return '<div class="axis"><div class="axisNow" style="left:' + pc(h) + '"></div>' +
    (target ? '<div class="axisGoal" style="left:' + pc(target) + '"></div>' : '') +
    '<div class="band">' + band + '</div><div class="lanes">' + lanes + '</div>' +
    axisLabels(h, target, span) + '</div>';
}

/* Labels sit beside their lines. Each takes the first side that is free, so
   they never print over each other: now first, then the goal, then the start. */
function axisLabels(h, target, span) {
  var W = 320, used = [], html = "";
  function put(x, w, sides, text, cls) {
    for (var i = 0; i < sides.length; i++) {
      var a = sides[i] === "left" ? x - w - 5 : x + (x ? 5 : 0), b = a + w;
      if (a < 0 || b > W + 6) continue;
      if (used.some(function (u) { return a < u[1] + 4 && b > u[0] - 4; })) continue;
      used.push([a, b]);
      html += '<span class="axisLabel ' + cls + '" style="left:' + (x / W * 100).toFixed(2) + '%;' +
        (sides[i] === "left" ? 'transform:translateX(-100%);padding-right:5px' : x ? 'padding-left:5px' : '') + '">' + text + '</span>';
      return;
    }
  }
  var now = h / span * W, goal = target ? target / span * W : null;
  var goalAfter = goal !== null && goal >= now;
  put(now, 38, goalAfter ? ["left", "right"] : ["right", "left"], "עכשיו", "isNow");
  if (goal !== null) {
    put(goal, 66, goalAfter ? ["right", "left"] : ["left", "right"],
      '<span class="n">' + fmtClock(doc.session.start + target * 3600000) + '</span> יעד', "");
  }
  put(0, 36, ["right"], '<span class="n">' + fmtClock(doc.session.start) + '</span>', "");
  return '<div class="axisLabels">' + html + '</div>';
}

/* Past 24 hours the warning is on the first screen, in full. */
function longFastCard() {
  var p = FT.getPhase(activeHours());
  return p.caution ? '<div class="card" id="longFast">' + blk("זהירות", p.caution, "warn") +
    blk("כשמסיימים", REFEED_NOTE) + '</div>' : "";
}

function feelHtml() {
  var f = feelNow();
  return [["stomach", "stomach"], ["energy", "bolt"], ["head", "head"]].map(function (x) {
    return '<span class="feel">' + icon(x[1], 26) + '<span class="feelA">' + esc(f[x[0]][0]) + '</span>' +
      '<span class="feelB">' + numbersIn(f[x[0]][1]) + '</span></span>';
  }).join("");
}
/* Escapes, and isolates any number or clock inside a Hebrew line. */
function numbersIn(text) {
  return esc(text).replace(/~?\d+(?:[:.]\d+)?/g, function (m) { return '<span class="n">' + m + '</span>'; });
}
function feelCard() {
  return '<button class="card feelCard" data-goto="body"><span class="cardHead"><span class="cardTitle">מה הגוף מרגיש</span>' +
    icon("forward", 18) + '</span><span class="feels" id="feels">' + feelHtml() + '</span></button>';
}

/* ---------- what goes in ---------- */
function addCard() {
  var counts = FT.intakeOn(doc.intakeLog, FT.todayISO());
  return '<section class="addBox" aria-label="הוספה"><div class="addHead"><h2 class="cardTitle">מה נכנס לגוף?</h2>' +
    '<button class="linkBtn quiet" data-goto="items">ההשפעה</button></div><div class="addRow">' +
    FT.INTAKE_ITEMS.map(function (it) {
      var ui = ITEM_UI[it.key], c = Number(counts[it.key]) || 0;
      return '<button class="add" data-quick="' + it.key + '">' +
        '<span class="addIcon" style="color:var(--' + ui.tone + '-ink)">' + icon(ui.icon, 24) + '</span>' +
        '<span class="addName">' + ui.name + '</span><span class="addSub">' + (it.breaksFast ? "שובר צום" : "לא שובר") + '</span>' +
        (c ? '<span class="addCount" aria-label="' + c + ' היום">' + n(c) + '</span>' : '') + '</button>';
    }).join("") + '</div></section>';
}

/* ---------- a new fast ---------- */
function chosenHours() {
  return view.protocol === "custom" ? FT.clampProtocolHours(view.customHours) : view.protocol;
}
function untilLine() {
  var hours = chosenHours();
  if (!hours) return "עד שמחליטים לסיים";
  var start = view.showStartEdit && view.startEditValue ? new Date(view.startEditValue).getTime() : Date.now();
  return "עד " + whenLabel(start + hours * 3600000).replace(/^בשעה /, "");
}
function startCard() {
  var opts = [[16, "16"], [18, "18"], [20, "20"], [null, "בלי יעד"]];
  return '<section class="startCard"><h1 class="screenTitle">צום חדש</h1>' +
    '<div class="opts" role="group" aria-label="אורך הצום בשעות">' + opts.map(function (o) {
      return '<button class="opt' + (o[0] === null ? " words" : "") + '" data-proto="' + (o[0] === null ? "none" : o[0]) +
        '" aria-pressed="' + (view.protocol === o[0]) + '">' + (o[0] === null ? o[1] : n(o[1])) + '</button>';
    }).join("") + '</div>' +
    (view.protocol === "custom"
      ? '<label class="heroEdit"><input type="number" inputmode="numeric" id="customHours" value="' + view.customHours + '" min="1" max="72"/>שעות</label>' : '') +
    (view.showStartEdit
      ? '<label class="heroEdit">התחלתי ב־<input type="datetime-local" id="startEdit" value="' + esc(view.startEditValue) +
        '" max="' + toLocalInput(Date.now()) + '"/></label>' : '') +
    '<div class="until" id="until">' + untilLine() + '</div>' +
    '<button class="btn onStage big" id="startBtn">מתחילים</button>' +
    '<div class="startMore"><button class="linkBtn" id="toggleStartEdit" aria-expanded="' + view.showStartEdit + '">התחלתי קודם</button>' +
    '<button class="linkBtn" id="toggleCustom" aria-expanded="' + (view.protocol === "custom") + '">אורך אחר</button></div></section>';
}

function pastFasts() {
  return doc.fastHistory.filter(function (f) {
    return f && isFinite(f.start) && isFinite(f.end) && f.end > f.start;
  }).sort(function (a, b) { return b.start - a.start; });
}
function lastFastsCard() {
  var last = pastFasts().slice(0, 7).reverse();
  if (!last.length) return "";
  var hours = last.map(function (f) { return (f.end - f.start) / 3600000; });
  var top = Math.max.apply(null, hours.concat([16]));
  var avg = hours.reduce(function (a, b) { return a + b; }, 0) / hours.length;
  return '<button class="card lastFasts" data-goto="records" data-arg="fasts">' +
    '<span class="cardHead"><span class="cardTitle">' + (last.length === 7 ? "שבעה צומות אחרונים" : "הצומות האחרונים") + '</span>' +
    '<span class="hint">ממוצע ' + n(avg.toFixed(1)) + '</span></span>' +
    '<span class="fastBars" dir="ltr">' + last.map(function (f, i) {
      return '<span class="fastBar"><span class="fbVal n">' + hours[i].toFixed(1).replace(/\.0$/, "") + '</span>' +
        '<span class="fbBar" style="height:' + Math.max(8, hours[i] / top * 112).toFixed(0) + 'px;background:var(--st' + stageIndex(hours[i]) + ')"></span>' +
        '<span class="fbDay">' + WEEKDAY_LETTERS[new Date(f.end).getDay()] + '</span></span>';
    }).join("") + '</span></button>';
}

/* ---------- live updates ---------- */
function tickNow() {
  setHtml("feels", feelHtml());
  if (!doc.session) { setHtml("until", untilLine()); return; }
  var h = activeHours();
  var name = document.getElementById("heroName");
  /* A new stage changes the colour and the warnings: draw the screen again,
     unless a field is open in it. */
  if (name && name.textContent !== heroName(h) && !view.showStartEdit) { render(); return; }
  var t = document.getElementById("heroTime"), txt = fmtHM(floorMin(h));
  if (t && t.textContent !== txt) {
    t.textContent = txt;
    setHtml("heroGoal", goalLine(h));
    setHtml("axis", axisHtml(h, Date.now()));
  }
}

function wireNow() {
  on("stopBtn", function () { stopFast(); });
  on("startBtn", function () { startFast(chosenHours()); });
  each("[data-proto]", function (b) {
    b.onclick = function () {
      var v = b.getAttribute("data-proto");
      view.protocol = v === "none" ? null : Number(v);
      render();
    };
  });
  on("toggleCustom", function () { view.protocol = view.protocol === "custom" ? 16 : "custom"; render(); });
  on("customHours", function (e) {
    var v = Number(e.target.value);
    if (v >= 1 && v <= 72) { view.customHours = v; setHtml("until", untilLine()); }
  }, "input");
  /* Never render() here: change fires on the way to a tap on "start", and a
     rebuild would remove that button from under the finger. */
  on("customHours", function (e) {
    view.customHours = FT.clampProtocolHours(e.target.value);
    e.target.value = view.customHours;
    setHtml("until", untilLine());
  }, "change");

  on("toggleStartEdit", function () {
    view.showStartEdit = !view.showStartEdit;
    /* Opened: start from now. Closed: forget it — a value left behind here
       used to start the NEXT fast at the hour the editor was opened. */
    view.startEditValue = view.showStartEdit && !doc.session ? toLocalInput(Date.now()) : "";
    render();
  });
  on("startEdit", function (e) {
    if (!doc.session) { view.startEditValue = e.target.value; setHtml("until", untilLine()); return; }
    if (!e.target.value) return;
    var ms = new Date(e.target.value).getTime();
    var err = FT.checkFastStart(ms, Date.now(), doc.fastHistory);
    if (err) { showToast(fastStartError(err)); render(); return; }
    var was = doc.session.start;
    doc.session.start = ms; view.showStartEdit = false;
    persist(); render(); scheduleReminders();
    showToast("שעת ההתחלה עודכנה", function () { if (doc.session) doc.session.start = was; scheduleReminders(); });
  }, "change");

  each("[data-quick]", function (b) {
    b.onclick = function () {
      var key = b.getAttribute("data-quick");
      /* Something that breaks the running fast is a choice, and both answers
         are on its row in the items screen. Everything else is one tap. */
      if (doc.session && FT.breaksFast(key)) { view.openItem = key; navigate("items"); return; }
      logItem(key, false);
    };
  });
}

/* ---------- actions ---------- */
function fastStartError(err) {
  return err === "future" ? "שעת ההתחלה בעתיד"
    : err === "tooLong" ? "צום ארוך מ־30 יום כנראה אינו נכון"
    : err === "overlap" ? "שעת ההתחלה חופפת לצום קודם"
    : "שעת התחלה לא תקינה";
}

function startFast(hours) {
  /* The editor's value counts only while the editor is open. */
  var start = view.showStartEdit && view.startEditValue ? new Date(view.startEditValue).getTime() : Date.now();
  var err = FT.checkFastStart(start, Date.now(), doc.fastHistory);
  if (err) { showToast(fastStartError(err)); return; }
  doc.session = { start: start, protocolHours: hours };
  view.startEditValue = ""; view.showStartEdit = false;
  persist(); render(); scheduleReminders();
}

function stopFast() {
  if (!doc.session) return;
  var s = doc.session, end = Date.now();
  doc.session = null; view.showStartEdit = false;
  if (end <= s.start) {
    persist(); render(); scheduleReminders();
    showToast("הצום בוטל, לא נשמר", function () { doc.session = s; scheduleReminders(); });
    return;
  }
  var row = { start: s.start, end: end, protocolHours: s.protocolHours };
  doc.fastHistory.push(row);
  persist(); render(); scheduleReminders();
  /* Undo removes THIS fast by its start — pop() removed whatever was last. */
  showToast("צום של " + ((end - s.start) / 3600000).toFixed(1) + " שעות נשמר", function () {
    doc.fastHistory = FT.removeFast(doc.fastHistory, row.start).history;
    doc.session = s;
    scheduleReminders();
  });
}

/* Logs an item as taken now. endFast also closes the running fast at the same
   moment; one undo takes both back. */
function logItem(key, endFast) {
  var beforeLog = doc.intakeLog.slice(), at = Date.now();
  var r = FT.addIntakeEvent(doc.intakeLog, key, at, false);
  if (!r.added) return;
  doc.intakeLog = r.log;

  var s = endFast ? doc.session : null, row = null;
  if (s && at > s.start) {
    row = { start: s.start, end: at, protocolHours: s.protocolHours };
    doc.fastHistory.push(row);
    doc.session = null;
    view.showStartEdit = false;
  }
  var ok = persist();
  if (row) navigate("home"); else render();
  if (!ok) { showToast("לא ניתן לשמור במכשיר הזה"); return; }
  if (row) scheduleReminders();
  var today = FT.intakeOn(doc.intakeLog, FT.todayISO())[key];
  showToast(row ? "נרשם " + ITEM_UI[key].name + ", צום של " + fmtHM((row.end - row.start) / 3600000) + " נשמר"
                : "נרשם " + ITEM_UI[key].name + ", " + today + " היום", function () {
    doc.intakeLog = beforeLog;
    if (row) {
      doc.fastHistory = FT.removeFast(doc.fastHistory, row.start).history;
      doc.session = s;
      scheduleReminders();
    }
  });
}
