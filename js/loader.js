// Loading indicators for every page (sign-in page and portal pages). Loaded before the other scripts.
// The animations are UI Ball LDRS web components (js/vendor/ldrs, registered by js/vendor/ldrs/register.js).
// Rules followed here:
//  - an indicator is shown only while something is really happening (a request, a page opening);
//  - a busy button is disabled (no double submit) and is always given back if the request fails;
//  - nothing spins forever: the page loader and the top bar have time limits, requests have a timeout (js/app.js);
//  - screen readers hear the status text (aria-live) and busy areas carry aria-busy;
//  - with "reduce motion" turned on in the operating system, a still ring is shown instead of an animation.
(function () {
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Spinner markup. color 'currentColor' = the text colour of the place it is put in (e.g. the button text).
  function spinner(size, color, stroke) {
    size = size || 18;
    stroke = stroke || Math.max(2, Math.round(size / 9));
    if (reduce)
      return '<span class="aei-still-ring" aria-hidden="true" style="width:' + size + 'px;height:' + size + 'px;border-width:' + stroke + 'px"></span>';
    return '<l-ring-2 size="' + size + '" stroke="' + stroke + '" stroke-length="0.25" bg-opacity="0.18" speed="0.8" color="' +
      (color || 'currentColor') + '" aria-hidden="true"></l-ring-2>';
  }

  // Polite status line for screen readers (one per page).
  var live = null;
  function announce(text) {
    if (!live) {
      live = document.createElement('div');
      live.id = 'aei-live';
      live.className = 'visually-hidden';
      live.setAttribute('role', 'status');
      live.setAttribute('aria-live', 'polite');
      document.body.appendChild(live);
    }
    live.textContent = '';
    if (text) setTimeout(function () { live.textContent = text; }, 30);
  }

  function escText(t) {
    var d = document.createElement('div');
    d.textContent = t;
    return d.innerHTML;
  }

  // Puts a button in the busy state: spinner + status text ("Saving..."), disabled, aria-busy.
  // Returns done(ok): it gives the button back. ok === false (failed request) also enables it again;
  // after a success the caller decides (most dialogs close anyway).
  function busy(btn, text) {
    if (!btn || btn.getAttribute('aria-busy') === 'true') return function () {};
    var html = btn.innerHTML, width = btn.offsetWidth;
    btn._aeiHtml = html;
    btn.setAttribute('aria-busy', 'true');
    btn.setAttribute('data-aei-busy', '1');
    btn.disabled = true;
    if (width) btn.style.minWidth = width + 'px';   // keep the button from jumping in size
    btn.innerHTML = '<span class="aei-btn-busy">' + spinner(16) + '<span>' + escText(text || 'Please wait...') + '</span></span>';
    announce(text || 'Please wait...');
    return function (ok) {
      if (!btn.hasAttribute('data-aei-busy')) return;
      btn.innerHTML = html;
      btn.style.minWidth = '';
      btn.removeAttribute('aria-busy');
      btn.removeAttribute('data-aei-busy');
      if (ok === false) btn.disabled = false;
    };
  }

  // Thin LDRS bar at the top while the next page is opening. Shown only after a short delay (fast pages show
  // nothing) and removed after at most 20 seconds or when the page is shown again (Back button).
  var barTimer = null, barStop = null;
  function pageBar(on) {
    clearTimeout(barTimer);
    clearTimeout(barStop);
    var bar = document.getElementById('aei-topbar');
    if (!on) {
      if (bar) bar.remove();
      return;
    }
    barTimer = setTimeout(function () {
      if (!document.getElementById('aei-topbar')) {
        bar = document.createElement('div');
        bar.id = 'aei-topbar';
        bar.setAttribute('role', 'progressbar');
        bar.setAttribute('aria-label', 'Opening page');
        bar.innerHTML = reduce ? '<span class="aei-still-bar"></span>'
          : '<l-line-wobble size="' + Math.max(window.innerWidth, 320) + '" stroke="3" bg-opacity="0.12" speed="1.6" color="#B39661"></l-line-wobble>';
        document.body.appendChild(bar);
      }
      document.documentElement.setAttribute('aria-busy', 'true');
    }, 180);
    barStop = setTimeout(function () { pageBar(false); document.documentElement.removeAttribute('aria-busy'); }, 20000);
  }

  // Page transitions: a normal click on a link to another page of this site.
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target && a.target !== '_self' || a.hasAttribute('download')) return;
    var url;
    try { url = new URL(a.href, location.href); } catch (x) { return; }
    if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return;
    if (url.pathname === location.pathname && url.search === location.search) return;   // same page / #anchor
    if (/\.(csv|pdf|xlsx?|zip)$/i.test(url.pathname)) return;                            // downloads
    pageBar(true);
  });

  // Page shown again from the back/forward cache: nothing is loading any more.
  window.addEventListener('pageshow', function () {
    pageBar(false);
    document.documentElement.removeAttribute('aria-busy');
    document.querySelectorAll('[data-aei-busy]').forEach(function (b) {
      b.removeAttribute('data-aei-busy');
      b.removeAttribute('aria-busy');
      b.disabled = false;
      b.style.minWidth = '';
      if (b._aeiHtml != null) b.innerHTML = b._aeiHtml;
    });
  });

  // First load of a portal page: includes/layout.php puts a loader in #app; js/app.js replaces it with the page.
  // If that has not happened 20 seconds after the page finished loading (for example the scripts could not be
  // downloaded), the loader is replaced by an error message with a Reload button: it never spins forever.
  window.addEventListener('load', function () {
    setTimeout(function () {
      var boot = document.querySelector('.aei-boot');
      if (!boot) return;
      boot.removeAttribute('aria-busy');
      boot.innerHTML = '<div class="aei-boot-error" role="alert"><b>The page could not be loaded.</b>' +
        '<span>Check your internet connection, then reload the page.</span>' +
        '<button type="button" class="btn btn-p btn-sm" onclick="location.reload()">Reload</button></div>';
    }, 20000);
  });

  window.AEI_LOAD = { spinner: spinner, busy: busy, announce: announce, pageBar: pageBar, reducedMotion: reduce };
})();
