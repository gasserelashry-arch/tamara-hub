(function () {
  var ROOT_ID = 'atlas-ext-root';
  var PANEL_ID = 'atlas-ext-panel';
  var DEFAULT_HUB = 'https://gasserelashry-arch.github.io/tamara-hub/';
  var drag = { active: false, moved: false, ox: 0, oy: 0, startX: 0, startY: 0 };

  // Let the Atlas page detect that the extension is installed
  try {
    document.documentElement.setAttribute('data-atlas-ext', '1');
    window.postMessage({ source: 'atlas-ext', type: 'ready' }, '*');
  } catch (eReady) {}

  function logoUrl() {
    try {
      return chrome.runtime.getURL('icons/atlas-circle.jpg');
    } catch (e) {
      return '';
    }
  }

  function ensureUi() {
    if (document.getElementById(ROOT_ID)) return;
    var root = document.createElement('div');
    root.id = ROOT_ID;
    root.innerHTML =
      '<button type="button" id="atlas-ext-close" title="Close Atlas circle" aria-label="Close">×</button>' +
      '<button type="button" id="atlas-ext-circle" title="Atlas — open workflow" aria-label="Open Atlas">' +
      '<img alt="Atlas" src="' + logoUrl() + '">' +
      '</button>';
    document.documentElement.appendChild(root);

    var panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.innerHTML =
      '<div id="atlas-ext-panel-bar">' +
      '<span>ATLAS</span>' +
      '<button type="button" id="atlas-ext-panel-circle">Circle</button>' +
      '<button type="button" id="atlas-ext-panel-close">Close</button>' +
      '</div>' +
      '<iframe id="atlas-ext-frame" title="Atlas workflow" allow="clipboard-read; clipboard-write"></iframe>';
    document.documentElement.appendChild(panel);

    document.getElementById('atlas-ext-close').addEventListener('click', function (ev) {
      ev.stopPropagation();
      disarm();
    });
    document.getElementById('atlas-ext-panel-close').addEventListener('click', function () {
      disarm();
    });
    document.getElementById('atlas-ext-panel-circle').addEventListener('click', function () {
      collapseToCircle();
    });

    var circle = document.getElementById('atlas-ext-circle');
    circle.addEventListener('pointerdown', onPointerDown);
    circle.addEventListener('pointermove', onPointerMove);
    circle.addEventListener('pointerup', onPointerUp);
    circle.addEventListener('pointercancel', onPointerUp);
  }

  function showCircle(on) {
    ensureUi();
    var root = document.getElementById(ROOT_ID);
    if (!root) return;
    if (on) root.classList.add('atlas-ext-on');
    else root.classList.remove('atlas-ext-on');
    if (!on) collapseToCircle();
  }

  function collapseToCircle() {
    var panel = document.getElementById(PANEL_ID);
    if (panel) panel.classList.remove('atlas-ext-open');
  }

  function expandPanel(hubUrl) {
    ensureUi();
    var panel = document.getElementById(PANEL_ID);
    var frame = document.getElementById('atlas-ext-frame');
    if (!panel || !frame) return;
    var base = (hubUrl || DEFAULT_HUB).replace(/\?.*$/, '').replace(/\/?$/, '/');
    var src = base + '?companion=1&ext=1';
    if (frame.getAttribute('src') !== src) frame.setAttribute('src', src);
    panel.classList.add('atlas-ext-open');
  }

  function disarm() {
    showCircle(false);
    try {
      chrome.runtime.sendMessage({ type: 'ATLAS_COMPANION_DISARM' });
    } catch (e) {}
    try {
      chrome.storage.local.set({ atlasCompanionArmed: false });
    } catch (e2) {}
  }

  function arm(hubUrl) {
    ensureUi();
    showCircle(true);
    try {
      chrome.runtime.sendMessage({
        type: 'ATLAS_COMPANION_ARM',
        hubUrl: hubUrl || DEFAULT_HUB
      });
    } catch (e) {}
    try {
      chrome.storage.local.set({
        atlasCompanionArmed: true,
        atlasHubUrl: hubUrl || DEFAULT_HUB
      });
    } catch (e2) {}
  }

  function onPointerDown(ev) {
    if (ev.button != null && ev.button !== 0) return;
    var circle = document.getElementById('atlas-ext-circle');
    var root = document.getElementById(ROOT_ID);
    if (!circle || !root) return;
    drag.active = true;
    drag.moved = false;
    drag.startX = ev.clientX;
    drag.startY = ev.clientY;
    var rect = root.getBoundingClientRect();
    drag.ox = ev.clientX - rect.left;
    drag.oy = ev.clientY - rect.top;
    try { circle.setPointerCapture(ev.pointerId); } catch (e) {}
  }

  function onPointerMove(ev) {
    if (!drag.active) return;
    if (Math.abs(ev.clientX - drag.startX) + Math.abs(ev.clientY - drag.startY) > 6) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    var root = document.getElementById(ROOT_ID);
    if (!root) return;
    var left = Math.min(window.innerWidth - 80, Math.max(8, ev.clientX - drag.ox));
    var top = Math.min(window.innerHeight - 110, Math.max(8, ev.clientY - drag.oy));
    root.style.left = left + 'px';
    root.style.top = top + 'px';
    root.style.right = 'auto';
    root.style.bottom = 'auto';
  }

  function onPointerUp(ev) {
    if (!drag.active) return;
    drag.active = false;
    var circle = document.getElementById('atlas-ext-circle');
    try { if (circle) circle.releasePointerCapture(ev.pointerId); } catch (e) {}
    if (drag.moved) return;
    chrome.storage.local.get({ atlasHubUrl: DEFAULT_HUB }, function (data) {
      expandPanel(data.atlasHubUrl || DEFAULT_HUB);
    });
  }

  // Messages from the Atlas website page
  window.addEventListener('message', function (ev) {
    var data = ev.data;
    if (!data || data.source !== 'atlas-hub') return;
    if (data.type === 'atlas-companion-arm') {
      arm(data.hubUrl || location.origin + location.pathname.replace(/index\.html.?$/, ''));
      try {
        window.postMessage({ source: 'atlas-ext', type: 'armed' }, '*');
      } catch (e) {}
    }
    if (data.type === 'atlas-companion-disarm') {
      disarm();
      try {
        window.postMessage({ source: 'atlas-ext', type: 'disarmed' }, '*');
      } catch (e2) {}
    }
  });

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local' || !changes.atlasCompanionArmed) return;
    showCircle(!!changes.atlasCompanionArmed.newValue);
  });

  chrome.storage.local.get({ atlasCompanionArmed: false }, function (data) {
    if (data.atlasCompanionArmed) showCircle(true);
  });

  // Hide extension circle on the companion iframe page itself (avoid nested circles)
  if (/[?&]companion=1(?:&|$)/.test(location.search || '')) {
    showCircle(false);
  }
})();
