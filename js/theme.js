/* Sets the theme before the first paint: the learner's choice if there is one, otherwise the device setting.
   A plain script (not a module) so it runs before the page is drawn. css/tokens.css reads data-theme. */
(function () {
  var KEY = 'tcm-theme', mq = matchMedia('(prefers-color-scheme: dark)');
  function choice() { try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : null; } catch (e) { return null; } }
  function apply() { document.documentElement.dataset.theme = choice() || (mq.matches ? 'dark' : 'light'); }
  /* the phone's status bar follows the chosen theme too: its colour is the bar colour from css/tokens.css */
  function bar() {
    var c = getComputedStyle(document.documentElement).getPropertyValue('--bar-solid').trim();
    if (c) document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) { m.removeAttribute('media'); m.content = c; });
  }
  var applyTheme = apply;
  apply = function () { applyTheme(); if (document.readyState !== 'loading') bar(); };
  apply();
  document.addEventListener('DOMContentLoaded', bar);
  mq.addEventListener('change', function () { apply(); });
  window.TcmTheme = { get: choice, set: function (v) { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) {} apply(); } };
})();
