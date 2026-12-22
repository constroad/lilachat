// Watches the opening from the page itself (Test 22/12: a first load stayed on the mark for over 15 s and never asked
// the server). If the app's own script does not load, or nothing replaced the mark in 15 s, it says so and offers to
// try again. External file: the CSP blocks inline scripts. Old browsers too: no arrow functions.
(function () {
  var WAIT_MS = 15000;
  var shown = false;

  function stillOnMark() {
    return Boolean(document.querySelector('#root > .obrix-boot'));
  }

  function show() {
    var root = document.getElementById('root');
    if (shown || !root || !stillOnMark()) return;
    shown = true;
    var box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:0;right:0;bottom:15vh;display:flex;flex-direction:column;align-items:center;gap:12px;font:15px system-ui,sans-serif;color:#71717a';
    var line = document.createElement('p');
    line.textContent = 'Obrix está tardando en abrir.';
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Reintentar';
    button.style.cssText = 'padding:10px 22px;border:0;border-radius:999px;background:#6a45d9;color:#fff;font:600 15px system-ui,sans-serif';
    button.addEventListener('click', function () {
      window.location.reload();
    });
    box.appendChild(line);
    box.appendChild(button);
    root.appendChild(box);
  }

  // Only the app's own files: a script the CDN adds (its analytics) may fail without stopping anything.
  function isOwnScript(target) {
    var src = target && target.tagName === 'SCRIPT' ? target.src || '' : '';
    return src.indexOf(window.location.origin + '/assets/') === 0;
  }

  window.addEventListener(
    'error',
    function (event) {
      if (isOwnScript(event.target)) show();
    },
    true
  );
  setTimeout(show, WAIT_MS);
})();
