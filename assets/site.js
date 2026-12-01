/* Mobile menu toggle. Without JavaScript the menu is always shown (see .no-js in site.css). */
(function () {
  "use strict";
  document.documentElement.classList.remove("no-js");
  var btn = document.querySelector(".menu-btn");
  var nav = document.getElementById("site-nav");
  if (!btn || !nav) return;
  btn.addEventListener("click", function () {
    var open = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", String(!open));
    nav.classList.toggle("open", !open);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && btn.getAttribute("aria-expanded") === "true") {
      btn.setAttribute("aria-expanded", "false");
      nav.classList.remove("open");
      btn.focus();
    }
  });
})();

/* Open/closed indicator for the Constituent Services phone line, using Eastern time.
   Hours: Monday to Friday, 8am to 5pm. State holidays are not handled yet. */
(function () {
  "use strict";
  var els = document.querySelectorAll(".open-status");
  if (!els.length || !window.Intl) return;
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  function nowET() {
    var parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(new Date());
    var o = {};
    parts.forEach(function (p) { o[p.type] = p.value; });
    var day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(o.weekday);
    return { day: day, mins: (parseInt(o.hour, 10) % 24) * 60 + parseInt(o.minute, 10) };
  }
  function update() {
    var t = nowET();
    els.forEach(function (el) {
      var open = parseInt(el.getAttribute("data-open"), 10) * 60, close = parseInt(el.getAttribute("data-close"), 10) * 60;
      var weekday = t.day >= 1 && t.day <= 5;
      var isOpen = weekday && t.mins >= open && t.mins < close;
      var msg;
      if (isOpen) msg = "Open now until 5pm";
      else {
        var next;
        if (weekday && t.mins < open) next = "today";
        else if (t.day >= 1 && t.day <= 4) next = "tomorrow";
        else next = "Monday";
        msg = "Closed now. We open " + next + " at 8am";
      }
      el.classList.toggle("is-open", isOpen);
      el.classList.toggle("is-closed", !isOpen);
      el.querySelector(".open-text").textContent = msg;
    });
  }
  update();
  setInterval(update, 60000);
})();

/* Footer "Get updates" signup (prototype). Validates, then swaps in a thank-you in place. Nothing is sent. */
(function () {
  "use strict";
  var form = document.getElementById("sub-form");
  if (!form) return;
  var done = document.getElementById("sub-done"), err = document.getElementById("sub-err");
  var name = document.getElementById("sub-name"), email = document.getElementById("sub-email");
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var msgs = [];
    [name, email].forEach(function (el) { el.removeAttribute("aria-invalid"); });
    if (!name.value.trim()) { msgs.push("Enter your name."); name.setAttribute("aria-invalid", "true"); }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())) { msgs.push("Enter an email address like name@example.com."); email.setAttribute("aria-invalid", "true"); }
    if (msgs.length) {
      err.textContent = msgs.join(" ");
      err.hidden = false;
      form.querySelector("[aria-invalid]").focus();
      return;
    }
    err.hidden = true;
    // Greet by first name: the first word of what they typed ("Scott Freschet" -> "Scott").
    done.querySelector(".sub-name").textContent = name.value.trim().split(/\s+/)[0];
    form.hidden = true;
    done.hidden = false;
    done.focus();
  });
})();

/* Zite (Fillout) embeds: extra room under the form so long dropdowns (e.g. State Agencies)
   aren't cut off by the iframe's bottom edge. Fillout's dynamic resize sets the iframe height
   to fit the form; we keep a min-height of that height plus data-room pixels. */
(function () {
  "use strict";
  if (!window.MutationObserver) return;
  Array.prototype.forEach.call(document.querySelectorAll(".fillout-embed[data-room]"), function (box) {
    var room = parseInt(box.getAttribute("data-room"), 10) || 0;
    function fit(frame) {
      var h = parseInt(frame.style.height, 10);
      if (!h) return;
      var want = (h + room) + "px";
      if (frame.style.minHeight !== want) frame.style.minHeight = want;
    }
    function watch(frame) {
      if (frame._roomWatched) return;
      frame._roomWatched = true;
      fit(frame);
      new MutationObserver(function () { fit(frame); }).observe(frame, { attributes: true, attributeFilter: ["style"] });
    }
    new MutationObserver(function () {
      var f = box.querySelector("iframe");
      if (f) watch(f);
    }).observe(box, { childList: true, subtree: true });
    var f0 = box.querySelector("iframe");
    if (f0) watch(f0);
  });
})();
