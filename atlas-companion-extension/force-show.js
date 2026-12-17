/* Injected into every open tab when companion is armed — no page refresh needed.
   Idempotent; safe to run repeatedly. Uses inline styles so CSS file is not required. */
(function () {
  var ROOT_ID = 'atlas-ext-root';
  var PANEL_ID = 'atlas-ext-panel';
  var DEFAULT_HUB = 'https://gasserelashry-arch.github.io/tamara-hub/';

  // If already installed from a prior inject, just re-apply visibility
  if (window.__atlasForceShowReady) {
    try {
      if (typeof window.__atlasExtRefresh === 'function') window.__atlasExtRefresh();
    } catch (eReady) {}
    return;
  }
  window.__atlasForceShowReady = true;

  function isHub() {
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

  function logoUrl() {
    try {
      return chrome.runtime.getURL('icons/atlas-circle.jpg');
    } catch (e) {
      return '';
    }
  }

  function removeUi() {
    var root = document.getElementById(ROOT_ID);
    if (root && root.parentNode) root.parentNode.removeChild(root);
    var panel = document.getElementById(PANEL_ID);
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
  }

  function ensureUi() {
    if (document.getElementById(ROOT_ID)) return;

    var root = document.createElement('div');
    root.id = ROOT_ID;
    root.setAttribute('data-atlas-force', '1');
    root.style.cssText =
      'all:initial;position:fixed!important;right:18px;bottom:18px;z-index:2147483646!important;' +
      'display:flex!important;flex-direction:column;align-items:center;gap:6px;width:72px;' +
      'pointer-events:none;font-family:Segoe UI,system-ui,sans-serif;';

    var closeBtn = document.createElement('button');
    closeBtn.id = 'atlas-ext-close';
    closeBtn.type = 'button';
    closeBtn.title = 'Close Atlas circle';
    closeBtn.textContent = '×';
    closeBtn.style.cssText =
      'pointer-events:auto;width:26px;height:26px;border-radius:50%;' +
      'border:1.5px solid rgba(212,175,55,0.85);background:rgba(12,10,16,0.92);' +
      'color:#f5d061;font-size:14px;font-weight:800;line-height:1;cursor:pointer;' +
      'display:flex;align-items:center;justify-content:center;padding:0;' +
      'box-shadow:0 4px 14px rgba(0,0,0,0.45);';

    var circle = document.createElement('button');
    circle.id = 'atlas-ext-circle';
    circle.type = 'button';
    circle.title = 'Atlas — open workflow';
    circle.style.cssText =
      'pointer-events:auto;width:72px;height:72px;border:none;border-radius:50%;padding:0;' +
      'cursor:grab;overflow:hidden;background:linear-gradient(145deg,#f5d061,#d4af37 45%,#8a6410);' +
      'box-shadow:0 10px 28px rgba(0,0,0,0.55),0 0 0 2px rgba(245,208,97,0.45);touch-action:none;';

    var img = document.createElement('img');
    img.alt = 'Atlas';
    img.src = logoUrl();
    img.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;pointer-events:none;';
    circle.appendChild(img);

    root.appendChild(closeBtn);
    root.appendChild(circle);
    (document.documentElement || document.body).appendChild(root);

    var panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.style.cssText =
      'display:none;flex-direction:column;position:fixed;right:12px;bottom:12px;top:12px;' +
      'width:min(420px,calc(100vw - 24px));height:auto;max-height:calc(100vh - 24px);' +
      'z-index:2147483647!important;border-radius:16px;overflow:hidden;border:2px solid #d4af37;' +
      'box-shadow:0 18px 48px rgba(0,0,0,0.55);background:#120e18;pointer-events:auto;';
    panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;flex:0 0 auto;background:rgba(0,0,0,0.45);' +
      'border-bottom:1px solid rgba(212,175,55,0.35);color:#f5f0e6;font-size:11px;font-weight:800;">' +
      '<span>ATLAS</span>' +
      '<button type="button" id="atlas-ext-panel-circle" style="margin-left:auto;border:1px solid rgba(212,175,55,0.5);' +
      'background:#1a1520;color:#f5d061;border-radius:999px;padding:3px 10px;font-size:10px;font-weight:800;cursor:pointer;">Circle</button>' +
      '<button type="button" id="atlas-ext-panel-close" style="border:1px solid rgba(212,175,55,0.5);' +
      'background:#1a1520;color:#f5d061;border-radius:999px;padding:3px 10px;font-size:10px;font-weight:800;cursor:pointer;">Close</button>' +
      '</div><iframe id="atlas-ext-frame" title="Atlas workflow" allow="clipboard-read; clipboard-write" ' +
      'style="flex:1 1 auto;width:100%;height:100%;min-height:0;border:0;background:#120e18;"></iframe>';
    (document.documentElement || document.body).appendChild(panel);

    closeBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      try { chrome.runtime.sendMessage({ type: 'ATLAS_COMPANION_DISARM' }); } catch (e) {}
      try { chrome.storage.local.set({ atlasCompanionArmed: false }); } catch (e2) {}
      removeUi();
    });
    function setPanelOpen(on) {
      try {
        document.documentElement.classList.toggle('atlas-ext-panel-open', !!on);
        if (document.body) document.body.classList.toggle('atlas-ext-panel-open', !!on);
      } catch (eCls) {}
    }
    panel.querySelector('#atlas-ext-panel-close').addEventListener('click', function () {
      try { chrome.runtime.sendMessage({ type: 'ATLAS_COMPANION_DISARM' }); } catch (e) {}
      try { chrome.storage.local.set({ atlasCompanionArmed: false }); } catch (e2) {}
      setPanelOpen(false);
      removeUi();
    });
    panel.querySelector('#atlas-ext-panel-circle').addEventListener('click', function () {
      panel.style.display = 'none';
      setPanelOpen(false);
    });

    var drag = { active: false, moved: false, ox: 0, oy: 0, startX: 0, startY: 0 };
    circle.addEventListener('pointerdown', function (ev) {
      if (ev.button != null && ev.button !== 0) return;
      drag.active = true;
      drag.moved = false;
      drag.startX = ev.clientX;
      drag.startY = ev.clientY;
      var rect = root.getBoundingClientRect();
      drag.ox = ev.clientX - rect.left;
      drag.oy = ev.clientY - rect.top;
      try { circle.setPointerCapture(ev.pointerId); } catch (e) {}
    });
    circle.addEventListener('pointermove', function (ev) {
      if (!drag.active) return;
      if (Math.abs(ev.clientX - drag.startX) + Math.abs(ev.clientY - drag.startY) > 6) drag.moved = true;
      if (!drag.moved) return;
      var left = Math.min(window.innerWidth - 80, Math.max(8, ev.clientX - drag.ox));
      var top = Math.min(window.innerHeight - 110, Math.max(8, ev.clientY - drag.oy));
      root.style.left = left + 'px';
      root.style.top = top + 'px';
      root.style.right = 'auto';
      root.style.bottom = 'auto';
    });
    circle.addEventListener('pointerup', function (ev) {
      if (!drag.active) return;
      drag.active = false;
      try { circle.releasePointerCapture(ev.pointerId); } catch (e) {}
      if (drag.moved) return;
      chrome.storage.local.get({ atlasHubUrl: DEFAULT_HUB }, function (data) {
        var base = String(data.atlasHubUrl || DEFAULT_HUB).replace(/\?.*$/, '').replace(/\/?$/, '/');
        var frame = document.getElementById('atlas-ext-frame');
        if (frame) frame.src = base + '?companion=1&ext=1&cb=' + Date.now();
        panel.style.display = 'flex';
        setPanelOpen(true);
      });
    });
  }

  function apply(armed) {
    if (isHub()) {
      removeUi();
      return;
    }
    if (!armed) {
      removeUi();
      return;
    }
    ensureUi();
    var root = document.getElementById(ROOT_ID);
    if (root) {
      root.style.display = 'flex';
      root.classList.add('atlas-ext-on');
    }
  }

  window.__atlasExtApply = apply;
  window.__atlasExtRefresh = function () {
    try {
      chrome.storage.local.get({ atlasCompanionArmed: false }, function (data) {
        apply(!!data.atlasCompanionArmed);
      });
    } catch (e) {
      apply(true);
    }
  };

  // Run immediately on inject
  window.__atlasExtRefresh();
})();
