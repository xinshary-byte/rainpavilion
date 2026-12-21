/* Rain Pavilion — progressive enhancement only.
   The page is fully readable with JavaScript disabled. */
(function () {
  "use strict";

  // Mark JS availability so CSS can stage reveal animations
  // without ever hiding content from no-JS visitors.
  document.documentElement.classList.add("js");

  // Footer year
  var yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // Reveal elements as they approach the viewport. A plain
  // bounding-rect check run directly on scroll/resize: any element
  // already above the fold line — including ones swept past by a
  // fast scroll or an anchor jump — is revealed, so no section can
  // be left blank waiting for an animation trigger.
  var pending = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
  if (pending.length === 0) { return; }

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) {
    pending.forEach(function (el) { el.classList.add("in"); });
    return;
  }

  function check() {
    var fold = window.innerHeight * 0.94;
    pending = pending.filter(function (el) {
      if (el.getBoundingClientRect().top < fold) {
        el.classList.add("in");
        return false;
      }
      return true;
    });
    if (pending.length === 0) {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    }
  }

  var lastRun = 0;
  function onScroll() {
    var now = Date.now();
    if (now - lastRun < 50) { return; }
    lastRun = now;
    check();
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  window.addEventListener("load", check);
  check();
})();
