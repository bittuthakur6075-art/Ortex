// Decides, before the first paint, whether the logo intro plays (see
// components/layout/IntroLoader.jsx). An external file because the CSP allows
// no inline scripts. It plays once per browser session: it is skipped for a
// repeat view, for people who ask for reduced motion, and for crawlers or speed
// tests (which should read the page, not wait on an overlay).
;(function () {
  var root = document.documentElement
  try {
    var skip =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      /bot|crawl|spider|lighthouse|pagespeed|headless/i.test(navigator.userAgent) ||
      sessionStorage.getItem("ortex_intro")
    if (skip) root.classList.add("intro-skip")
    else sessionStorage.setItem("ortex_intro", "1")
  } catch (e) {
    // Storage blocked: never trap the visitor behind an intro they cannot dismiss.
    root.classList.add("intro-skip")
  }
})()
