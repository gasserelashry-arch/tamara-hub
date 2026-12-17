/* Atlas Companion — arm once on Atlas; inject circle into open tabs (no refresh) */

function canInject(tab) {
  if (!tab || tab.id == null) return false;
  var url = String(tab.url || '');
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (/^https?:\/\/chrome\.google\.com\//i.test(url)) return false;
  if (/^https?:\/\/chromewebstore\.google\.com\//i.test(url)) return false;
  return true;
}

function injectIntoTab(tabId, done) {
  chrome.scripting.insertCSS(
    { target: { tabId: tabId }, files: ['content.css'] },
    function () {
      void chrome.runtime.lastError;
      chrome.scripting.executeScript(
        { target: { tabId: tabId }, files: ['content.js'] },
        function () {
          void chrome.runtime.lastError;
          if (typeof done === 'function') done();
        }
      );
    }
  );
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
  if (!canInject(tab)) return;
  var tabId = tab.id;
  injectIntoTab(tabId, function () {
    // Small delay so the content script can register its listener
    setTimeout(function () {
      syncTab(tabId, armed, hubUrl);
    }, 50);
  });
}

function broadcastArmed(armed, hubUrl) {
  try {
    chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] }, function (tabs) {
      if (!tabs || !tabs.length) return;
      tabs.forEach(function (tab) {
        pushToTab(tab, armed, hubUrl);
      });
    });
  } catch (eQuery) {}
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
});

// New page load while armed → inject + show (no manual refresh)
chrome.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
  if (changeInfo.status !== 'complete') return;
  chrome.storage.local.get({ atlasCompanionArmed: false, atlasHubUrl: '' }, function (data) {
    if (!data.atlasCompanionArmed) return;
    pushToTab(tab || { id: tabId, url: (tab && tab.url) || '' }, true, data.atlasHubUrl || '');
  });
});

// Switching to another tab while armed → show circle immediately
chrome.tabs.onActivated.addListener(function (activeInfo) {
  chrome.storage.local.get({ atlasCompanionArmed: false, atlasHubUrl: '' }, function (data) {
    if (!data.atlasCompanionArmed) return;
    chrome.tabs.get(activeInfo.tabId, function (tab) {
      void chrome.runtime.lastError;
      if (!tab) return;
      pushToTab(tab, true, data.atlasHubUrl || '');
    });
  });
});
