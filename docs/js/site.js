/* AEI public preview site - small enhancements only. The page works without JavaScript
   (all content is visible; the Student screenshots are then simply hidden behind the tab). */
(function () {
  'use strict';

  // Mobile menu
  var btn = document.querySelector('.menu-btn'), nav = document.getElementById('site-nav');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.textContent = open ? 'Close' : 'Menu';
    });
    nav.addEventListener('click', function (e) {
      if (e.target.tagName === 'A' && nav.classList.contains('open')) {
        nav.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); btn.textContent = 'Menu';
      }
    });
  }

  // Highlight the section in view
  var links = Array.prototype.slice.call(document.querySelectorAll('.nav a'));
  if ('IntersectionObserver' in window && links.length) {
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove('active'); a.removeAttribute('aria-current'); });
        if (byId[en.target.id]) { byId[en.target.id].classList.add('active'); byId[en.target.id].setAttribute('aria-current', 'true'); }
      });
    }, {rootMargin: '-45% 0px -50% 0px'});
    Object.keys(byId).concat(['top']).forEach(function (id) { var s = document.getElementById(id); if (s) io.observe(s); });   // 'top' = hero: no highlight
  }

  // Administrator / Student screenshot tabs (keyboard: left/right arrows)
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
  function select(tab) {
    tabs.forEach(function (t) {
      var on = t === tab, panel = document.getElementById(t.getAttribute('aria-controls'));
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (panel) panel.hidden = !on;
    });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { select(t); });
    t.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        var n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        select(n); n.focus(); e.preventDefault();
      }
    });
  });

  // Enlarge a screenshot
  var box = document.getElementById('lightbox'), img = document.getElementById('lb-img'), cap = document.getElementById('lb-cap');
  document.querySelectorAll('.shot button').forEach(function (b) {
    b.addEventListener('click', function () {
      var i = b.querySelector('img'), fc = b.parentNode.querySelector('figcaption b');
      if (!box || typeof box.showModal !== 'function') { window.open(i.getAttribute('src'), '_blank', 'noopener'); return; }
      img.src = i.getAttribute('src'); img.alt = i.alt; cap.textContent = fc ? fc.textContent : '';
      box.showModal();
    });
  });
  if (box) {
    document.getElementById('lb-close').addEventListener('click', function () { box.close(); });
    box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
  }

  // Current year in the footer
  var y = document.getElementById('year');
  if (y) y.textContent = String(new Date().getFullYear());
})();
