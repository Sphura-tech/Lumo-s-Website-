/* Lumo Energy – page behaviour: smooth navigation, sub-pages, language switch */
(function () {
  'use strict';
  var doc = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hdr = document.getElementById('hdr');
  var menu = document.getElementById('menu');
  var menuBtn = document.querySelector('.menu-btn');
  var bar = document.querySelector('.progress i');

  document.getElementById('yr').textContent = new Date().getFullYear();
  requestAnimationFrame(function () { document.body.classList.add('ready'); });

  var hero = document.querySelector('.hero');
  var flows = Array.prototype.slice.call(document.querySelectorAll('.flow'));
  // numbered steps light up as they pass the middle of the screen
  function readFlow(f) {
    var r = f.getBoundingClientRect();
    if (!r.height || r.bottom < 0 || r.top > window.innerHeight) return;
    var line = window.innerHeight * 0.62;
    f.style.setProperty('--read', Math.min(1, Math.max(0, (line - r.top) / r.height)).toFixed(3));
    Array.prototype.forEach.call(f.children, function (li) { li.classList.toggle('read', li.getBoundingClientRect().top + 38 < line); });
  }

  /* ---------- Header state + scroll progress ---------- */
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var y = window.scrollY;
      hdr.classList.toggle('scrolled', y > 40);
      var max = doc.scrollHeight - window.innerHeight;
      if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? y / max : 0) + ')';
      if (hero && y < hero.offsetHeight) hero.style.setProperty('--sy', y);
      flows.forEach(readFlow);
      spy();
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- Eased in-page scrolling ---------- */
  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  var anim = null;
  function scrollToEl(el) {
    var offset = hdr.offsetHeight - 1;
    var target = Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset);
    if (reduce) { window.scrollTo(0, target); return; }
    // leaving the opening story: skip straight past it instead of racing through every scene
    var film = document.getElementById('film');
    if (film && window.scrollY < film.offsetHeight - window.innerHeight && target >= film.offsetHeight - offset - 2) window.scrollTo(0, Math.max(window.scrollY, target - window.innerHeight * 0.7));
    var start = window.scrollY, dist = target - start;
    var dur = Math.min(1100, Math.max(450, Math.abs(dist) * 0.35));
    var t0 = null;
    if (anim) cancelAnimationFrame(anim);
    function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / dur);
      window.scrollTo(0, start + dist * ease(p));
      if (p < 1) anim = requestAnimationFrame(step); else anim = null;
    }
    anim = requestAnimationFrame(step);
  }
  ['wheel', 'touchstart', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, function () { if (anim) { cancelAnimationFrame(anim); anim = null; } }, { passive: true });
  });

  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href').slice(1);
    if (!id) return;
    var el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    closeMenu();
    if (el.getAttribute('role') === 'tabpanel') {
      selectTab(document.querySelector('[aria-controls="' + id + '"]'));
      el = document.querySelector('.subnav');
    }
    scrollToEl(id === 'top' ? document.body : el);
    history.replaceState(null, '', '#' + id);
  });

  /* ---------- Mobile menu ---------- */
  function closeMenu() {
    hdr.classList.remove('open');
    menuBtn.setAttribute('aria-expanded', 'false');
  }
  menuBtn.addEventListener('click', function () {
    var open = !hdr.classList.contains('open');
    hdr.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
  });

  /* ---------- Active section indicator in the menu ---------- */
  var navLinks = Array.prototype.slice.call(menu.querySelectorAll('li:not(.nav-cta) > a'));
  var ink = menu.querySelector('.nav-ink');
  var sections = navLinks.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  var current = null;
  function moveInk(a) {
    if (!ink) return;
    if (!a || window.innerWidth <= 1060) { ink.style.opacity = '0'; return; }
    var r = a.getBoundingClientRect(), m = menu.getBoundingClientRect();
    ink.style.opacity = '1';
    ink.style.width = r.width + 'px';
    ink.style.transform = 'translateX(' + (r.left - m.left) + 'px)';
  }
  function spy() {
    var line = window.innerHeight * 0.35, active = null;
    sections.forEach(function (s, i) {
      if (!s) return;
      var r = s.getBoundingClientRect();
      // a tab's area runs until the next tab's section starts
      var next = sections[i + 1];
      var end = next ? next.getBoundingClientRect().top : r.bottom;
      if (r.top <= line && end > line) active = navLinks[i];
    });
    if (active !== current) {
      navLinks.forEach(function (a) { a.classList.toggle('active', a === active); });
      current = active;
    }
    moveInk(current);
  }
  window.addEventListener('resize', function () { moveInk(current); moveTabInk(); moveLangInk(); });

  /* ---------- Reveal on scroll, with staggered children ---------- */
  document.querySelectorAll('.stagger').forEach(function (g) {
    Array.prototype.forEach.call(g.children, function (c, i) { c.style.setProperty('--i', i); });
  });
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: .12, rootMargin: '0px 0px -40px 0px' });
    document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });
  } else {
    document.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------- Residential sub-pages ---------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.subnav [role="tab"]'));
  var tabInk = document.querySelector('.subnav i');
  var panelsBox = document.querySelector('.panels');
  function moveTabInk() {
    var sel = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0];
    if (!sel || !tabInk) return;
    tabInk.style.width = sel.offsetWidth + 'px';
    tabInk.style.transform = 'translateX(' + sel.offsetLeft + 'px)';
  }
  function selectTab(tab) {
    if (!tab || tab.getAttribute('aria-selected') === 'true') return;
    var oldTab = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0];
    var oldP = document.getElementById(oldTab.getAttribute('aria-controls'));
    var newP = document.getElementById(tab.getAttribute('aria-controls'));
    var dir = tabs.indexOf(tab) > tabs.indexOf(oldTab) ? 1 : -1;
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    moveTabInk();
    if (reduce) {
      oldP.hidden = true; oldP.classList.remove('is-active');
      newP.hidden = false; newP.classList.add('is-active');
      return;
    }
    var h0 = panelsBox.offsetHeight;
    panelsBox.style.height = h0 + 'px';
    oldP.style.setProperty('--dir', dir);
    oldP.classList.add('leaving');
    setTimeout(function () {
      oldP.hidden = true;
      oldP.classList.remove('leaving', 'is-active');
      newP.style.setProperty('--dir', dir);
      newP.hidden = false;
      newP.classList.add('entering');
      var h1 = newP.offsetHeight;
      panelsBox.style.height = h1 + 'px';
      requestAnimationFrame(function () {
        newP.classList.add('is-active');
        newP.classList.remove('entering');
      });
      setTimeout(function () { panelsBox.style.height = ''; }, 520);
    }, 220);
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { selectTab(t); });
    t.addEventListener('keydown', function (e) {
      var k = e.key, n = null;
      if (k === 'ArrowRight') n = tabs[(i + 1) % tabs.length];
      if (k === 'ArrowLeft') n = tabs[(i - 1 + tabs.length) % tabs.length];
      if (n) { e.preventDefault(); n.focus(); selectTab(n); }
    });
  });

  /* ---------- Language switch (English / Marathi) ---------- */
  var dict = { mr: window.LUMO_MR || {} };
  var en = {};
  document.querySelectorAll('[data-i18n]').forEach(function (el) {
    var k = el.getAttribute('data-i18n');
    if (!(k in en)) en[k] = el.innerHTML;
  });
  document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
    en['ph:' + el.getAttribute('data-i18n-ph')] = el.getAttribute('placeholder');
  });
  var langBtns = Array.prototype.slice.call(document.querySelectorAll('.lang button'));
  var langInk = document.querySelector('.lang i');
  function moveLangInk() {
    var b = langBtns.filter(function (x) { return x.getAttribute('aria-pressed') === 'true'; })[0];
    if (!b || !langInk) return;
    langInk.style.width = b.offsetWidth + 'px';
    langInk.style.transform = 'translateX(' + b.offsetLeft + 'px)';
  }
  function applyLang(lang) {
    var d = lang === 'mr' ? dict.mr : null;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var k = el.getAttribute('data-i18n');
      var v = d && d[k] != null ? d[k] : en[k];
      if (v != null && el.innerHTML !== v) el.innerHTML = v;
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      var k = el.getAttribute('data-i18n-ph');
      el.setAttribute('placeholder', d && d[k] != null ? d[k] : en['ph:' + k]);
    });
    doc.lang = lang;
    langBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang)); });
    try { localStorage.setItem('lumo-lang', lang); } catch (e) {}
    moveLangInk();
    requestAnimationFrame(function () { moveTabInk(); moveInk(current); });
  }
  langBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      var lang = b.getAttribute('data-lang');
      if (doc.lang === lang) return;
      if (reduce) { applyLang(lang); return; }
      document.body.classList.add('lang-swap');
      setTimeout(function () {
        applyLang(lang);
        document.body.classList.remove('lang-swap');
      }, 200);
    });
  });

  /* ---------- Start ---------- */
  // the city guides are English only and have no language switch, so leave the visitor's choice alone there
  if (langBtns.length || doc.lang === 'mr') applyLang(doc.lang === 'mr' ? 'mr' : 'en');
  var start = location.hash && document.getElementById(location.hash.slice(1));
  if (start && start.getAttribute('role') === 'tabpanel') {
    var t = document.querySelector('[aria-controls="' + start.id + '"]');
    tabs.forEach(function (x) { x.setAttribute('aria-selected', String(x === t)); x.tabIndex = x === t ? 0 : -1; });
    document.querySelectorAll('.panel').forEach(function (p) { var on = p === start; p.hidden = !on; p.classList.toggle('is-active', on); });
  }
  window.addEventListener('load', function () { moveTabInk(); moveLangInk(); onScroll(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { moveTabInk(); moveLangInk(); moveInk(current); });
  moveTabInk(); moveLangInk(); onScroll();
})();
