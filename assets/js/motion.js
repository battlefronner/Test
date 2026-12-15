/* ==========================================================================
   Bewegung im Seitenaufbau.
   Alles hier ist Zugabe: Ohne JavaScript oder bei reduzierter Bewegung
   bleibt die Seite vollständig lesbar und bedienbar.
   ========================================================================== */
(function () {
  'use strict';

  /* Bewegung folgt der Geräteeinstellung „Bewegung reduzieren", lässt sich
     aber über den Schalter in der Kopfzeile in beide Richtungen übersteuern
     (data-motion auf <html>, gesetzt von boot.js und main.js). */
  var systemRuhig = window.matchMedia('(prefers-reduced-motion: reduce)');
  function aus() {
    var w = document.documentElement.getAttribute('data-motion');
    if (w === 'off') return true;
    if (w === 'on') return false;
    return systemRuhig.matches;
  }
  var reduced = aus();   // Zustand beim Laden — entscheidet über das Einblenden

  /* --- Einblenden beim Scrollen ---------------------------------------- */
  var targets = document.querySelectorAll('.reveal, .line-in');

  if (reduced || !('IntersectionObserver' in window)) {
    targets.forEach(function (el) { el.classList.add('shown'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('shown');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.06 });

    targets.forEach(function (el) { io.observe(el); });

    // Sicherheitsnetz: Inhalt darf nie dauerhaft unsichtbar bleiben — etwa wenn
    // der Beobachter in einem eingebetteten Rahmen nicht auslöst. Eingeblendet
    // wird dabei nur, was der Besucher bereits erreicht hat. Früher schaltete
    // das Netz nach 2,6 Sekunden ALLES sichtbar; beim Scrollen bewegte sich
    // danach nichts mehr, weil alles längst eingeblendet war.
    window.setTimeout(function () {
      var unten = window.innerHeight || document.documentElement.clientHeight;
      targets.forEach(function (el) {
        if (el.classList.contains('shown')) return;
        var r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return;   // gerade nicht angezeigt
        if (r.top < unten) { el.classList.add('shown'); io.unobserve(el); }
      });
    }, 2600);

    // Gedruckt wird immer alles
    window.addEventListener('beforeprint', function () {
      targets.forEach(function (el) { el.classList.add('shown'); });
    });
  }

  /* --- Handlungsleiste auf kleinen Schirmen ------------------------------- */
  var sticky = document.querySelector('[data-sticky-cta]');
  if (sticky && !document.querySelector('[data-funnel]')) {
    var sRaf = false;
    function stickyCheck() {
      if (sRaf) return; sRaf = true;
      requestAnimationFrame(function () {
        var nearEnd = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 320;
        sticky.classList.toggle('is-on', window.scrollY > window.innerHeight * 0.9 && !nearEnd);
        sRaf = false;
      });
    }
    window.addEventListener('scroll', stickyCheck, { passive: true });
    stickyCheck();
  } else if (sticky) {
    sticky.remove();
  }

  /* --- Fortschrittsbalken ---------------------------------------------- */
  var bar = document.querySelector('.scroll-progress');
  if (bar) {
    var ticking = false;
    function progress() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        var max = document.documentElement.scrollHeight - window.innerHeight;
        bar.style.transform = 'scaleX(' + (max > 0 ? window.scrollY / max : 0) + ')';
        ticking = false;
      });
    }
    window.addEventListener('scroll', progress, { passive: true });
    progress();
  }

  /* --- Schalter in der Kopfzeile: beim Anhalten alles zurück in Ruhe ---- */
  window.addEventListener('fw:motionchange', function () {
    if (!aus()) return;
    targets.forEach(function (el) { el.classList.add('shown'); });
  });
})();
