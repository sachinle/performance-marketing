/* =========================================================
   LEO DIGITAL LABS × ITK PERFUMES — interactions & motion
   Vanilla JS. Libraries (GSAP, Lenis) are enhancement-only;
   everything degrades gracefully if a CDN is blocked.
   ========================================================= */
(function () {
  "use strict";

  var doc = document;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover:hover) and (pointer:fine)").matches;
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /* ---------------------------------------------------------
     1. Scrolling — NATIVE (no JS smooth-scroll library)
     Native scroll runs on the browser's compositor thread:
     hardware-accelerated, zero input latency, no hang. A JS
     library (Lenis) eases scroll on the main thread, which adds
     perceptible delay and can hitch on weaker GPUs — so we use
     the platform's own smooth scroll instead (CSS scroll-behavior
     handles smooth anchor jumps). `lenis` stays null; all the
     `if (lenis)` guards below simply fall back to native paths.
  --------------------------------------------------------- */
  var lenis = null;

  // Anchor links → smooth scroll + close mobile menu
  function scrollToTarget(target) {
    var el = doc.querySelector(target);
    if (!el) return;
    if (lenis) { lenis.scrollTo(el, { offset: -10 }); }
    else { el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" }); }
  }
  doc.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      var href = a.getAttribute("href");
      if (href.length < 2) return;
      var el = doc.querySelector(href);
      if (!el) return;
      e.preventDefault();
      closeMenu();
      scrollToTarget(href);
    });
  });

  /* ---------------------------------------------------------
     2. Reveal on scroll (IntersectionObserver)
  --------------------------------------------------------- */
  var revealEls = Array.prototype.slice.call(doc.querySelectorAll("[data-reveal]"));
  revealEls.forEach(function (el) {
    var d = el.getAttribute("data-reveal-delay");
    if (d) el.style.setProperty("--rd", d + "ms");
  });

  if ("IntersectionObserver" in window && !reduceMotion) {
    var revObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add("is-in");
          revObs.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
    revealEls.forEach(function (el) { revObs.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* ---------------------------------------------------------
     3. Nav scroll state + mobile menu
  --------------------------------------------------------- */
  var nav = doc.getElementById("nav");
  var burger = doc.getElementById("burger");
  var menu = doc.getElementById("mobileMenu");

  function openMenu() {
    menu.classList.add("open"); burger.classList.add("open");
    burger.setAttribute("aria-expanded", "true"); menu.setAttribute("aria-hidden", "false");
    if (lenis) lenis.stop();
    doc.body.style.overflow = "hidden";
  }
  function closeMenu() {
    if (!menu) return;
    menu.classList.remove("open"); burger.classList.remove("open");
    burger.setAttribute("aria-expanded", "false"); menu.setAttribute("aria-hidden", "true");
    if (lenis) lenis.start();
    doc.body.style.overflow = "";
  }
  if (burger) {
    burger.addEventListener("click", function () {
      menu.classList.contains("open") ? closeMenu() : openMenu();
    });
  }

  /* ---------------------------------------------------------
     4. Scroll-driven UI: progress bar, golden thread, timeline
  --------------------------------------------------------- */
  var bar = doc.querySelector(".scrollbar span");
  var threadFill = doc.querySelector(".thread-fill");
  var timeline = doc.querySelector(".timeline");
  var ticking = false;
  var navScrolled = false;

  // Cache layout metrics — measured on load/resize, never read per scroll frame
  // (reading scrollHeight / getBoundingClientRect every frame forces reflow = jank)
  var docH = 1, tlTop = 0, tlH = 1;
  function measure() {
    docH = Math.max(1, doc.documentElement.scrollHeight - window.innerHeight);
    if (timeline) {
      var st = window.pageYOffset || doc.documentElement.scrollTop;
      var r = timeline.getBoundingClientRect();
      tlTop = r.top + st;     // absolute document offset of the roadmap timeline
      tlH = r.height || 1;
    }
  }

  function onScroll() {
    var st = window.pageYOffset || doc.documentElement.scrollTop;
    var p = clamp(st / docH, 0, 1);

    // Compositor-only writes (transform / CSS var) — no layout or paint thrash
    if (bar) bar.style.transform = "scaleX(" + p + ")";
    if (threadFill) threadFill.style.transform = "scaleY(" + p + ")";

    if (nav) {
      var s = st > 40;
      if (s !== navScrolled) { nav.classList.toggle("scrolled", s); navScrolled = s; }
    }

    if (timeline) {
      var tp = clamp((st + window.innerHeight * 0.5 - tlTop) / tlH, 0, 1);
      timeline.style.setProperty("--tl", tp);
    }

    ticking = false;
  }
  function requestTick() {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }
  window.addEventListener("scroll", requestTick, { passive: true });
  window.addEventListener("resize", function () { measure(); requestTick(); });
  window.addEventListener("load", function () { measure(); requestTick(); });
  if (lenis) lenis.on("scroll", requestTick);
  measure();
  onScroll();
  // Re-measure once web fonts settle (line-height shifts can change page height)
  setTimeout(function () { measure(); requestTick(); }, 1200);

  /* ---------------------------------------------------------
     5. Scroll-spy → activate thread nodes
  --------------------------------------------------------- */
  var nodeMap = {};
  doc.querySelectorAll(".t-node").forEach(function (n) {
    var id = n.getAttribute("href").slice(1);
    nodeMap[id] = n;
  });
  var sections = ["about", "services", "challenge", "roadmap", "invest", "why", "next"]
    .map(function (id) { return doc.getElementById(id); })
    .filter(Boolean);

  if ("IntersectionObserver" in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          var id = en.target.id;
          Object.keys(nodeMap).forEach(function (k) {
            nodeMap[k].classList.toggle("is-active", k === id);
          });
        }
      });
    }, { rootMargin: "-45% 0px -50% 0px", threshold: 0 });
    sections.forEach(function (s) { spy.observe(s); });
  }

  /* ---------------------------------------------------------
     6. Animated counters
  --------------------------------------------------------- */
  function animateCount(el) {
    var target = parseFloat(el.getAttribute("data-count")) || 0;
    var dec = parseInt(el.getAttribute("data-decimals") || "0", 10);
    var pre = el.getAttribute("data-prefix") || "";
    var suf = el.getAttribute("data-suffix") || "";
    if (reduceMotion) { el.textContent = pre + target.toFixed(dec) + suf; return; }
    var dur = 1700, start = null;
    function step(ts) {
      if (start === null) start = ts;
      var t = clamp((ts - start) / dur, 0, 1);
      var eased = 1 - Math.pow(1 - t, 3);
      el.textContent = pre + (target * eased).toFixed(dec) + suf;
      if (t < 1) requestAnimationFrame(step);
      else el.textContent = pre + target.toFixed(dec) + suf;
    }
    requestAnimationFrame(step);
  }
  var counters = doc.querySelectorAll("[data-count]");
  if ("IntersectionObserver" in window && counters.length) {
    var cObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { animateCount(en.target); cObs.unobserve(en.target); }
      });
    }, { threshold: 0.5 });
    counters.forEach(function (c) { cObs.observe(c); });
  } else {
    counters.forEach(animateCount);
  }

  /* ---------------------------------------------------------
     7. Custom cursor (fine pointers only)
  --------------------------------------------------------- */
  if (finePointer && !reduceMotion) {
    var cursor = doc.querySelector(".cursor");
    var cx = 0, cy = 0, tx = 0, ty = 0, shown = false, running = false;
    function loop() {
      cx += (tx - cx) * 0.18; cy += (ty - cy) * 0.18;
      cursor.style.transform = "translate(" + cx + "px," + cy + "px) translate(-50%,-50%)";
      // Keep animating only while catching up; stop when settled so the rAF
      // loop isn't competing with scroll on the main thread every frame.
      if (Math.abs(tx - cx) > 0.5 || Math.abs(ty - cy) > 0.5) { requestAnimationFrame(loop); }
      else { running = false; }
    }
    window.addEventListener("mousemove", function (e) {
      tx = e.clientX; ty = e.clientY;
      if (!shown) { shown = true; cursor.classList.add("is-on"); }
      if (!running) { running = true; requestAnimationFrame(loop); }
    });
    doc.querySelectorAll("a, button, .svc-card, .tier, .why-card, .ch-card").forEach(function (el) {
      el.addEventListener("mouseenter", function () { cursor.classList.add("is-hover"); });
      el.addEventListener("mouseleave", function () { cursor.classList.remove("is-hover"); });
    });
  }

  /* ---------------------------------------------------------
     8. Image fallback — hide broken hotlinks, keep gradient
  --------------------------------------------------------- */
  doc.querySelectorAll("[data-img-fallback]").forEach(function (img) {
    img.addEventListener("error", function () { img.style.display = "none"; });
  });

  /* ---------------------------------------------------------
     9. GSAP enhancements (parallax + hero polish) — optional
  --------------------------------------------------------- */
  if (window.gsap && window.ScrollTrigger && !reduceMotion) {
    var gsap = window.gsap;
    gsap.registerPlugin(window.ScrollTrigger);

    doc.querySelectorAll("[data-parallax]").forEach(function (el) {
      var amt = parseFloat(el.getAttribute("data-parallax")) || 0.1;
      gsap.to(el, {
        yPercent: -amt * 100,
        ease: "none",
        scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true }
      });
    });

    // subtle drift on hero glow
    var glow = doc.querySelector(".hero-glow");
    if (glow) {
      gsap.to(glow, { yPercent: 30, ease: "none",
        scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });
    }
  }
})();
