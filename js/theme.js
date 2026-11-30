/* Sets the theme before the first paint: the learner's choice if there is one, otherwise the device setting.
   A plain script (not a module) so it runs before the page is drawn. css/tokens.css reads data-theme. */
(function () {
  var KEY = 'tcm-theme', mq = matchMedia('(prefers-color-scheme: dark)');
  function choice() { try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : null; } catch (e) { return null; } }
  function apply() { document.documentElement.dataset.theme = choice() || (mq.matches ? 'dark' : 'light'); }
  apply();
  mq.addEventListener('change', apply);
  window.TcmTheme = { get: choice, set: function (v) { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) {} apply(); } };
})();
