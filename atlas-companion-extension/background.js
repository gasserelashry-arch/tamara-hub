/* Atlas Companion — push circle into open tabs immediately (no refresh) */

function isInjectableUrl(url) {
  url = String(url || '');
  if (!url) return true; // try anyway when URL not yet known
  if (!/^https?:\/\//i.test(url)) return false;
  if (/^https?:\/\/chrome\.google\.com\//i.test(url)) return false;
  if (/^https?:\/\/chromewebstore\.google\.com\//i.test(url)) return false;
  return true;
}

function injectForceShow(tabId) {
  return new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: { tabId: tabId, allFrames: false },
        files: ['force-show.js'],
        world: 'ISOLATED'
      },
      function () {
        var err = chrome.runtime.lastError;
        if (err) {
          // Retry once without world (older Chrome)
          chrome.scripting.executeScript(
            { target: { tabId: tabId }, files: ['force-show.js'] },
            function () {
              void chrome.runtime.lastError;
              resolve(false);
            }
          );
          return;
        }
        resolve(true);
      }
    );
  });
}

function syncTab(tabId, armed, hubUrl) {
  try {
    chrome.tabs.sendMessage(
      tabId,
      { type: 'ATLAS_COMPANION_SYNC', armed: !!armed, hubUrl: hubUrl || '' },
      function () {
        void chrome.runtime.lastError;
      }
    );
  } catch (e) {}
}

function pushToTab(tab, armed, hubUrl) {
  if (!tab || tab.id == null) return;
  if (!isInjectableUrl(tab.url)) return;

  var tabId = tab.id;
  if (!armed) {
    // Hide: inject a tiny remover + sync
    chrome.scripting.executeScript(
      {
        target: { tabId: tabId },
        func: function () {
          try {
            if (typeof window.__atlasExtApply === 'function') window.__atlasExtApply(false);
          } catch (e) {}
          var root = document.getElementById('atlas-ext-root');
          if (root && root.parentNode) root.parentNode.removeChild(root);
          var panel = document.getElementById('atlas-ext-panel');
          if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
        }
      },
      function () {
        void chrome.runtime.lastError;
        syncTab(tabId, false, '');
      }
    );
    return;
  }

  injectForceShow(tabId).then(function () {
    syncTab(tabId, true, hubUrl || '');
    // Second pass: call apply directly in case file inject raced
    chrome.scripting.executeScript(
      {
        target: { tabId: tabId },
        func: function () {
          try {
            if (typeof window.__atlasExtRefresh === 'function') window.__atlasExtRefresh();
            else if (typeof window.__atlasExtApply === 'function') window.__atlasExtApply(true);
          } catch (e) {}
        }
      },
      function () {
        void chrome.runtime.lastError;
      }
    );
  });
}

function broadcastArmed(armed, hubUrl) {
  chrome.tabs.query({}, function (tabs) {
    if (!tabs || !tabs.length) return;
    tabs.forEach(function (tab) {
      pushToTab(tab, armed, hubUrl);
    });
  });
}

chrome.runtime.onInstalled.addListener(function () {
  chrome.storage.local.get({ atlasCompanionArmed: false }, function (data) {
    if (typeof data.atlasCompanionArmed === 'undefined') {
      chrome.storage.local.set({ atlasCompanionArmed: false });
    }
  });
});

chrome.runtime.onMessage.addListener(function (msg, _sender, sendResponse) {
  if (!msg || !msg.type) return;
  if (msg.type === 'ATLAS_COMPANION_ARM') {
    var hubUrl = msg.hubUrl || '';
    chrome.storage.local.set({ atlasCompanionArmed: true, atlasHubUrl: hubUrl }, function () {
      broadcastArmed(true, hubUrl);
      sendResponse({ ok: true, armed: true });
    });
    return true;
  }
  if (msg.type === 'ATLAS_COMPANION_DISARM') {
    chrome.storage.local.set({ atlasCompanionArmed: false }, function () {
      broadcastArmed(false, '');
      sendResponse({ ok: true, armed: false });
    });
    return true;
  }
  if (msg.type === 'ATLAS_COMPANION_STATUS') {
    chrome.storage.local.get({ atlasCompanionArmed: false, atlasHubUrl: '' }, function (data) {
      sendResponse(data);
    });
    return true;
  }
  if (msg.type === 'ATLAS_COMPANION_PULSE') {
    chrome.storage.local.get({ atlasCompanionArmed: false, atlasHubUrl: '' }, function (data) {
      if (data.atlasCompanionArmed) broadcastArmed(true, data.atlasHubUrl || '');
      sendResponse({ ok: true });
    });
    return true;
  }
});

chrome.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
  if (changeInfo.status !== 'complete' && changeInfo.status !== 'loading') return;
  if (changeInfo.status === 'loading' && !changeInfo.url) return;
  chrome.storage.local.get({ atlasCompanionArmed: false, atlasHubUrl: '' }, function (data) {
    if (!data.atlasCompanionArmed) return;
    if (tab && tab.id != null) {
      pushToTab(tab, true, data.atlasHubUrl || '');
    } else {
      chrome.tabs.get(tabId, function (full) {
        void chrome.runtime.lastError;
        if (full) pushToTab(full, true, data.atlasHubUrl || '');
      });
    }
  });
});

chrome.tabs.onActivated.addListener(function (activeInfo) {
  chrome.storage.local.get({ atlasCompanionArmed: false, atlasHubUrl: '' }, function (data) {
    if (!data.atlasCompanionArmed) return;
    chrome.tabs.get(activeInfo.tabId, function (tab) {
      void chrome.runtime.lastError;
      if (tab) pushToTab(tab, true, data.atlasHubUrl || '');
    });
  });
});

// When any window focuses, re-push to the active tab
chrome.windows.onFocusChanged.addListener(function (windowId) {
  if (windowId === chrome.windows.WINDOW_ID_NONE) return;
  chrome.storage.local.get({ atlasCompanionArmed: false, atlasHubUrl: '' }, function (data) {
    if (!data.atlasCompanionArmed) return;
    chrome.tabs.query({ active: true, windowId: windowId }, function (tabs) {
      if (tabs && tabs[0]) pushToTab(tabs[0], true, data.atlasHubUrl || '');
    });
  });
});
