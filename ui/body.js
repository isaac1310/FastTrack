/* What the body feels — one figure, five stages, and what helps. */
"use strict";

SCREENS.body = { tab: "home", html: bodyScreen, wire: wireBody, tick: tickBody };

/* What the logged items change in the picture, on the current stage only. */
function bodyTexts(i, isNow) {
  var s = STAGES[i];
  var t = { head: s.head, heart: s.heart, liver: s.liver, stomach: s.stomach, muscles: s.muscles, fuel: s.fuel };
  if (!isNow) return t;
  var log = doc.intakeLog, h = activeHours(), meat = lastEntry("meat");
  if (FT.caffeineNow(log).mg > 60) t.heart = i === 2 ? "דרוך. גם מהקפה" : "אולי מהיר, מהקפה";
  if (FT.alcoholNow(log).units > 0.05) t.liver = "מפנה אלכוהול";
  if (meat && !meat.approx && Date.now() - meat.at < 5 * 3600000) t.stomach = "כבדה, מהבשר";
  if (FT.headacheAmbiguous(log, h)) t.head = "כואב? חסר קפה או מלח";
  return t;
}

function bodyScreen() {
  var h = doc.session ? activeHours() : null;
  var cur = h === null ? -1 : stageIndex(h);
  var i = view.bodyStage === null ? Math.max(0, cur) : view.bodyStage;
  var s = STAGES[i], t = bodyTexts(i, i === cur);
  /* Past 36 hours the stage's own, stronger warning replaces the short line. */
  var deep = i === 4 && h !== null && h >= 36 ? FT.getPhase(h) : null;

  var when = isFinite(s.to) ? "שעות " + n(s.from) + " עד " + n(s.to) : "אחרי " + n(24) + " שעות";
  if (cur >= 0) when += i === cur ? ", עכשיו" : i < cur ? ", עבר" : ", בהמשך";

  function part(cls, name, text) {
    return '<div class="organ ' + cls + '"><span class="organName">' + name + '</span><span class="organText">' + esc(text) + '</span></div>';
  }
  var ph = deep || FT.getPhase(s.from), ay = FT.ayurFastingStage(s.from);
  var more = blk("מה קורה", ph.now) + blk("דלק", ph.fuel) + blk("הורמונים", ph.hormones) + blk("תחושה", ph.feel) +
    blk("מה עוזר", ph.helps) + (ph.caution ? blk("זהירות", ph.caution, "warn") : "") +
    (i === cur && FT.headacheAmbiguous(doc.intakeLog, h) ? blk("אם יש כאב ראש", FT.HEADACHE_NOTE, "warn") : "") +
    FT.bodyNow(doc.intakeLog, h).map(function (b) { return i === cur ? blk(b.k, b.v) : ""; }).join("") +
    blk("במסורת האיורוודית", ay.text + " " + ay.dosha + " " + FT.AYUR_NOTE);

  return {
    head: backHead("מה הגוף מרגיש", "home"),
    body: '<div class="full bodyScreen">' +
      '<div class="stages" role="group" aria-label="שלב בצום" dir="ltr">' + STAGES.map(function (st, k) {
        return '<button class="stageBtn' + (k === i ? " on" : "") + '" data-stage="' + k + '" aria-pressed="' + (k === i) +
          '" style="background:var(--st' + k + ')"><span class="n">' + st.mark + '</span></button>';
      }).join("") + '</div>' +
      '<div class="bodyName"><h2>' + esc(s.name) + '</h2><span class="hint">' + when + '</span></div>' +
      '<div class="figure" id="figure"><div class="figIn">' + figureSvg(i) +
        part("oL a1", "ראש", t.head) + part("oR a2", "לב", t.heart) + part("oL a3", "כבד", t.liver) +
        part("oR a4", "קיבה", t.stomach) + part("oL a5", "שרירים", t.muscles) + part("oR a5", "דלק", t.fuel) +
      '</div></div>' +
      '<section class="helps"><span class="helpsK">מה עוזר עכשיו</span><span class="helpsV">' +
        numbersIn(deep ? deep.caution : s.help) + '</span></section>' +
      '<div class="foot start"><span>איורוודה: ' + esc(s.ayur) + '. מסורת, לא מדע.</span>' +
      '<span>שלבים טיפוסיים, לא מדידה שלך. לא ייעוץ רפואי.</span></div>' +
      fold("body", "עוד על השלב", more) + '</div>'
  };
}

/* The leader lines are the text colour outside the figure and ink inside it,
   because the figure keeps its light tint in both themes. */
function figureSvg(i) {
  var tint = "var(--tint" + i + ")", ink = "var(--ink)";
  return '<svg role="img" aria-label="איור של גוף עם האזורים שמשתנים" width="390" height="384" viewBox="0 0 390 384" fill="none">' +
    '<g transform="translate(110 0)"><g stroke="' + tint + '" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M42 112 L26 180 L30 232" stroke-width="25"></path><path d="M128 112 L144 180 L140 232" stroke-width="25"></path>' +
    '<path d="M66 226 L62 292 L64 358" stroke-width="35"></path><path d="M108 226 L108 292 L106 358" stroke-width="35"></path></g>' +
    '<path d="M40 100 Q85 84 130 100 Q134 150 123 184 Q125 206 125.5 236 L85 246 L48.5 236 Q46 206 47 184 Q36 150 40 100Z" fill="' + tint + '"></path>' +
    '<rect x="74" y="66" width="22" height="34" fill="' + tint + '"></rect><ellipse cx="85" cy="42" rx="29" ry="34" fill="' + tint + '"></ellipse>' +
    '<circle cx="85" cy="34" r="13" fill="' + ink + '"></circle>' +
    '<path d="M85 134 c-5-9-18-5-15 5 2 7 10 11 15 16 5-5 13-9 15-16 3-10-10-14-15-5z" fill="' + ink + '" transform="translate(14 -14)"></path>' +
    '<path d="M50 166 q22-10 40 0 q-4 20-22 22 q-18-2-18-22z" fill="' + ink + '"></path>' +
    '<path d="M96 172 q16-4 16 12 q-2 20-20 20 q-10-2-6-10 q12 0 10-22z" fill="' + ink + '"></path></g>' +
    '<g stroke-width="1.5"><g stroke="var(--text)"><path d="M124 34H166"></path><path d="M284 126H254"></path>' +
    '<path d="M122 174H126"></path><path d="M284 190H266"></path></g>' +
    '<g stroke="' + ink + '"><path d="M166 34H176"></path><path d="M254 126H222"></path><path d="M126 174H166"></path>' +
    '<path d="M266 190H208"></path></g></g></svg>';
}

function wireBody() {
  each("[data-stage]", function (b) {
    b.onclick = function () { view.bodyStage = Number(b.getAttribute("data-stage")); render(); };
  });
}
/* Follows the fast over a stage boundary, unless another stage was picked. */
function tickBody() {
  if (!doc.session || view.bodyStage !== null) return;
  var on_ = document.querySelector(".stageBtn.on");
  if (on_ && Number(on_.getAttribute("data-stage")) !== stageIndex(activeHours())) render();
}
