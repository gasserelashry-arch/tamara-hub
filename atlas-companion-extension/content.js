(function () {
  // Allow background to re-inject without duplicating listeners
  if (window.__atlasExtBooted) {
    try {
      if (typeof window.__atlasExtRefresh === 'function') window.__atlasExtRefresh();
    } catch (eRe) {}
    return;
  }
  window.__atlasExtBooted = true;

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

  /** Circle should float on other tools — not on the Atlas hub itself. */
  function isAtlasHubPage() {
    try {
      var host = String(location.hostname || '').toLowerCase();
      var path = String(location.pathname || '').toLowerCase();
      if (/[?&]companion=1(?:&|$)/.test(location.search || '')) return true;
      if (host.indexOf('gasserelashry-arch.github.io') !== -1 && path.indexOf('tamara-hub') !== -1) {
        return true;
      }
    } catch (e) {}
    return false;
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
    // Never draw the floating circle on the Atlas hub page itself
    if (isAtlasHubPage()) on = false;
    ensureUi();
    var root = document.getElementById(ROOT_ID);
    if (!root) return;
    if (on) root.classList.add('atlas-ext-on');
    else root.classList.remove('atlas-ext-on');
    if (!on) collapseToCircle();
  }

  function setPanelOpenClass(on) {
    try {
      document.documentElement.classList.toggle('atlas-ext-panel-open', !!on);
      if (document.body) document.body.classList.toggle('atlas-ext-panel-open', !!on);
    } catch (e) {}
  }

  function collapseToCircle() {
    var panel = document.getElementById(PANEL_ID);
    if (panel) panel.classList.remove('atlas-ext-open');
    setPanelOpenClass(false);
  }

  function expandPanel(hubUrl) {
    ensureUi();
    var panel = document.getElementById(PANEL_ID);
    var frame = document.getElementById('atlas-ext-frame');
    if (!panel || !frame) return;
    var base = (hubUrl || DEFAULT_HUB).replace(/\?.*$/, '').replace(/\/?$/, '/');
    // Always reload with cache-buster so circle panel picks up latest organized layout
    var src = base + '?companion=1&ext=1&cb=' + Date.now();
    frame.setAttribute('src', src);
    panel.classList.add('atlas-ext-open');
    setPanelOpenClass(true);
  }

  function disarm() {
    collapseToCircle();
    showCircle(false);
    try {
      chrome.runtime.sendMessage({ type: 'ATLAS_COMPANION_DISARM' });
    } catch (e) {}
    try {
      chrome.storage.local.set({ atlasCompanionArmed: false });
    } catch (e2) {}
  }

  function arm(hubUrl) {
    var url = hubUrl || DEFAULT_HUB;
    // Persist first, then ask background to inject into EVERY open tab (no refresh)
    try {
      chrome.storage.local.set(
        { atlasCompanionArmed: true, atlasHubUrl: url },
        function () {
          try {
            chrome.runtime.sendMessage({ type: 'ATLAS_COMPANION_ARM', hubUrl: url }, function () {
              void chrome.runtime.lastError;
              try {
                chrome.runtime.sendMessage({ type: 'ATLAS_COMPANION_PULSE' }, function () {
                  void chrome.runtime.lastError;
                });
              } catch (ePulse) {}
            });
          } catch (eArm) {}
        }
      );
    } catch (e2) {
      try {
        chrome.runtime.sendMessage({ type: 'ATLAS_COMPANION_ARM', hubUrl: url });
      } catch (e3) {}
    }
    // Hub page itself stays circle-free; other tabs get the inject from background
    showCircle(false);
  }

  function applyArmedState(armed, hubUrl) {
    if (hubUrl) {
      try {
        chrome.storage.local.set({ atlasHubUrl: hubUrl });
      } catch (e) {}
    }
    showCircle(!!armed);
  }

  function refreshFromStorage() {
    try {
      chrome.storage.local.get({ atlasCompanionArmed: false }, function (data) {
        showCircle(!!data.atlasCompanionArmed);
      });
    } catch (e) {}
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

  // Messages from background (arm from Atlas → show on Contact Center / Salesforce / etc.)
  try {
    chrome.runtime.onMessage.addListener(function (msg) {
      if (!msg || msg.type !== 'ATLAS_COMPANION_SYNC') return;
      applyArmedState(!!msg.armed, msg.hubUrl || '');
    });
  } catch (eMsg) {}

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local' || !changes.atlasCompanionArmed) return;
    showCircle(!!changes.atlasCompanionArmed.newValue);
  });

  // Re-apply when tab becomes visible / restored from bfcache (SPA / tab switch)
  window.addEventListener('pageshow', refreshFromStorage);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') refreshFromStorage();
  });

  window.__atlasExtApply = function (armed) {
    showCircle(!!armed);
  };
  window.__atlasExtRefresh = refreshFromStorage;
  refreshFromStorage();
})();
