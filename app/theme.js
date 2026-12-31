/*
 * ingpad — Schalter für helle und dunkle Ansicht (Mond und Sonne)
 * ---------------------------------------------------------------------------
 * Haengt den Schalter „Dunkle Ansicht“ in den <header> ein, schaltet zwischen
 * Dark- und Light-Theme um und persistiert die Wahl in localStorage.
 * Beim Umschalten breitet sich das Licht vom Schalter ueber die Seite aus oder
 * zieht sich in ihn zurueck (View Transition, 900 ms). Bei
 * prefers-reduced-motion schaltet er sofort, ohne View Transitions blenden
 * die Farben 400 ms ueber. Gleicher Schalter wie in den anderen Apps.
 *
 * Mechanik:
 *   - Light-Mode setzt die Klasse "light" am <body> (zusaetzlich data-theme).
 *   - Die Light-Palette muss im <style> des jeweiligen index.html als
 *       body.light{ --bg:…; --card:…; … }
 *     definiert sein (ueberschreibt die :root-Dark-Variablen).
 *   - Damit auch das Zeichenfeld-Canvas (setupDraw) im Light-Mode hell wird,
 *     definiert die App eine CSS-Variable --paper. Der Canvas-Code liest sie
 *     per getComputedStyle. theme.js loest nach jedem Wechsel ein
 *     'ingpad-theme'-Event aus, damit offene Zeichenfelder neu zeichnen.
 *
 * EINBINDEN (im index.html eines Projekts, am Ende des <body>):
 *     <script src="/app/theme.js"></script>
 *   Kein Init-Aufruf noetig — laeuft selbststaendig bei DOMContentLoaded.
 * ---------------------------------------------------------------------------
 */
(function () {
  "use strict";

  var KEY = "ingpad-theme";

  // Himmel mit Wolke und Sternen, davor das Gestirn (Sonne oder Mond).
  var SYMBOL = `
    <span class="as-bahn" aria-hidden="true">
      <svg class="as-wolke" viewBox="0 0 72 36"><path d="M44 27a4 4 0 0 1 .6-8 6 6 0 0 1 11.2-1.6A4.9 4.9 0 0 1 61 27Z" fill="#fff" opacity=".92"/></svg>
      <span class="as-nacht"></span>
      <svg class="as-sterne" viewBox="0 0 72 36" fill="#fff"><circle cx="13" cy="12" r="1.3"/><circle cx="22" cy="23" r="1"/><circle cx="30" cy="10" r=".9"/><circle cx="11" cy="25" r=".8"/><path d="M27 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8Z"/></svg>
      <span class="as-glanz"></span>
    </span>
    <svg class="as-gestirn" viewBox="0 0 36 36" aria-hidden="true">
      <mask id="as-maske-kopf" maskUnits="userSpaceOnUse" x="0" y="0" width="36" height="36"><rect width="36" height="36" fill="#fff"/><circle class="as-schatten" cx="23" cy="14" r="9" fill="#000"/></mask>
      <circle class="as-schein" cx="18" cy="16" r="13"/>
      <g transform="translate(0 -2)">
        <g class="as-strahlen"><path d="M18 5.5v2M18 28.5v2M5.5 18h2M28.5 18h2M9.16 9.16l1.42 1.42M25.42 25.42l1.42 1.42M9.16 26.84l1.42-1.42M25.42 10.58l1.42-1.42"/></g>
        <g mask="url(#as-maske-kopf)"><circle class="as-koerper" cx="18" cy="18" r="11"/></g>
      </g>
    </svg>
  `;

  function current() {
    try {
      return localStorage.getItem(KEY) === "light" ? "light" : "dark";
    } catch (e) {
      return "dark";
    }
  }

  function apply(theme) {
    var light = theme === "light";
    document.body.classList.toggle("light", light);
    if (light) {
      document.body.setAttribute("data-theme", "light");
    } else {
      document.body.removeAttribute("data-theme");
    }
    // Offene Zeichenfelder informieren, damit sie den Papier-Hintergrund
    // (CSS-Variable --paper) neu auslesen und neu zeichnen.
    try {
      window.dispatchEvent(new CustomEvent("ingpad-theme", { detail: { theme: theme } }));
    } catch (e) { /* aelterer Browser ohne CustomEvent-Konstruktor */ }
  }

  function updateBtn(btn, theme) {
    btn.setAttribute("aria-checked", String(theme === "dark"));
  }

  var lauf = 0;

  // Lage des Schalters fuer den Uebergang: Mitte des Lichts und Aussparung
  // in Form der Bahn.
  function lageSetzen(btn) {
    var r = btn.querySelector(".as-bahn").getBoundingClientRect();
    var x = r.left + r.width / 2, y = r.top + r.height / 2;
    var ecke = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    var saum = Math.min(420, ecke * 0.45);
    var werte = { x: x, y: y, links: r.left, oben: r.top, breit: r.width, hoch: r.height, saum: saum, weit: ecke + saum };
    Object.keys(werte).forEach(function (name) {
      document.documentElement.style.setProperty("--as-" + name, werte[name] + "px");
    });
  }

  // Mit Uebergang umschalten.
  function wechseln(btn, theme) {
    var html = document.documentElement;
    var nr = ++lauf;
    function setzen() { apply(theme); updateBtn(btn, theme); }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setzen(); return; }
    if (!document.startViewTransition) {
      html.setAttribute("data-ansicht-blende", "");
      setzen();
      setTimeout(function () { if (nr === lauf) html.removeAttribute("data-ansicht-blende"); }, 450);
      return;
    }
    lageSetzen(btn);
    html.setAttribute("data-ansicht-wechsel", theme);
    var uebergang = document.startViewTransition(setzen);
    uebergang.ready.catch(function () { /* uebersprungen, etwa bei schnellem Doppelklick */ });
    uebergang.finished.finally(function () { if (nr === lauf) html.removeAttribute("data-ansicht-wechsel"); });
  }

  function ensureStyles() {
    if (document.getElementById("ingpad-theme-css")) return;
    var s = document.createElement("style");
    s.id = "ingpad-theme-css";
    // Aussehen und Uebergang aus der gemeinsamen Vorlage. Rand oben und unten
    // negativ, damit der 44 px hohe Schalter die Kopfzeile nicht hoeher macht.
    s.textContent = `
      header .ansicht-schalter { align-self: center; margin: -8px 0; color: var(--tx); }

      .ansicht-schalter {
        --weg: 32px;
        --dauer: 900ms;
        --kurve: cubic-bezier(.45, .05, .2, 1);
        position: relative; flex: none; box-sizing: border-box; width: 72px; height: 44px; padding: 4px 0;
        border: 0; background: none; cursor: pointer; -webkit-tap-highlight-color: transparent;
      }
      .as-bahn {
        position: relative; display: block; box-sizing: border-box; width: 72px; height: 36px; border-radius: 18px; overflow: hidden;
        border: 1px solid #5a6b7b;
        background: linear-gradient(100deg, #7fb2ee, #e7eef6);
      }
      .as-nacht, .as-wolke, .as-sterne { position: absolute; inset: 0; transition: opacity var(--dauer) var(--kurve), transform var(--dauer) var(--kurve); }
      .as-nacht { opacity: 0; background: linear-gradient(100deg, #0e1620, #2c4a6b); }
      .as-sterne { opacity: 0; transform: translateX(-10px); }
      .as-glanz { position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 2px 5px rgba(10, 16, 30, .28), inset 0 -1px 1px rgba(255, 255, 255, .35); }
      .as-gestirn { position: absolute; left: 2px; top: calc(50% - 16px); width: 36px; height: 36px; overflow: visible; transition: transform var(--dauer) var(--kurve); }
      .as-gestirn * { transform-box: view-box; transform-origin: 18px 18px; }
      .as-koerper { fill: #ffd257; transform: scale(.72); transition: transform var(--dauer) var(--kurve), fill var(--dauer) var(--kurve); }
      .as-schein { fill: #ffd257; opacity: .3; transition: opacity var(--dauer) var(--kurve); }
      .as-schatten { transform: translate(17px, -13px); transition: transform var(--dauer) var(--kurve); }
      .as-strahlen { stroke: #ffd257; stroke-width: 2.2; stroke-linecap: round; transition: transform var(--dauer) var(--kurve), opacity var(--dauer) var(--kurve); }

      body:not(.light) .ansicht-schalter .as-nacht { opacity: 1; }
      body:not(.light) .ansicht-schalter .as-sterne { opacity: 1; transform: none; }
      body:not(.light) .ansicht-schalter .as-wolke { opacity: 0; transform: translateX(16px); }
      body:not(.light) .ansicht-schalter .as-gestirn { transform: translateX(var(--weg)); }
      body:not(.light) .ansicht-schalter .as-koerper { fill: #e6edf3; transform: none; }
      body:not(.light) .ansicht-schalter .as-schein { opacity: 0; }
      body:not(.light) .ansicht-schalter .as-schatten { transform: none; }
      body:not(.light) .ansicht-schalter .as-strahlen { opacity: 0; transform: rotate(120deg) scale(.4); }

      .ansicht-schalter:hover .as-bahn { border-color: currentColor; }
      .ansicht-schalter:active .as-bahn { transform: scale(.96); }
      .ansicht-schalter:focus-visible { outline: 3px solid var(--acc); outline-offset: 1px; border-radius: 22px; }

      /* Seitenübergang: Beim Hellwerden breitet sich das Licht vom Schalter aus,
         beim Dunkelwerden zieht es sich in ihn zurück. Nur unter [data-ansicht-wechsel],
         damit andere View Transitions der App unberührt bleiben. */
      @property --as-radius { syntax: "<length>"; inherits: true; initial-value: 0px; }
      @keyframes as-licht-auf { from { --as-radius: 0px; } to { --as-radius: var(--as-weit); } }
      @keyframes as-licht-zu { from { --as-radius: var(--as-weit); } to { --as-radius: 0px; } }
      html[data-ansicht-wechsel]::view-transition-old(root),
      html[data-ansicht-wechsel]::view-transition-new(root) { animation: none; mix-blend-mode: normal; }
      html[data-ansicht-wechsel="light"]::view-transition-new(root),
      html[data-ansicht-wechsel="dark"]::view-transition-old(root) {
        z-index: 1;
        /* Zweite Maske in Form des Schalters: Er zeigt immer den neuen, laufenden Stand. */
        mask-image: radial-gradient(circle at var(--as-x) var(--as-y), #000 calc(var(--as-radius) - var(--as-saum)), transparent var(--as-radius)),
          url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 72 36' preserveAspectRatio='none'%3E%3Crect width='72' height='36' rx='18'/%3E%3C/svg%3E");
        mask-repeat: no-repeat; mask-size: 100% 100%, var(--as-breit) var(--as-hoch); mask-position: 0 0, var(--as-links) var(--as-oben);
      }
      html[data-ansicht-wechsel="dark"]::view-transition-old(root) { mask-composite: subtract; }
      html[data-ansicht-wechsel="light"]::view-transition-new(root) { animation: as-licht-auf 900ms cubic-bezier(.45, .05, .35, 1) both; }
      html[data-ansicht-wechsel="dark"]::view-transition-old(root) { animation: as-licht-zu 900ms cubic-bezier(.45, .05, .35, 1) both; }
      /* Rückfall ohne View Transitions: Farben blenden weich über. */
      html[data-ansicht-blende] :not(.ansicht-schalter *) { transition: background-color 400ms ease, color 400ms ease, border-color 400ms ease !important; }
      @media (prefers-reduced-motion: reduce) {
        .ansicht-schalter, .ansicht-schalter * { transition: none !important; }
      }
    `;
    document.head.appendChild(s);
  }

  function mount() {
    var header = document.querySelector("header");
    if (!header || header.querySelector(".ansicht-schalter")) return;
    ensureStyles();

    var theme = current();
    apply(theme);

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ansicht-schalter";
    btn.title = "Dunkle Ansicht";
    btn.setAttribute("role", "switch");
    btn.setAttribute("aria-label", "Dunkle Ansicht");
    btn.innerHTML = SYMBOL;
    updateBtn(btn, theme);

    btn.addEventListener("click", function () {
      theme = theme === "light" ? "dark" : "light";
      try { localStorage.setItem(KEY, theme); } catch (e) { /* private mode */ }
      wechseln(btn, theme);
    });

    header.appendChild(btn);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
