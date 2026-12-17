/* Atlas Companion — keep armed state across tabs and push to every open page */
function broadcastArmed(armed, hubUrl) {
  try {
    chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] }, function (tabs) {
      if (!tabs || !tabs.length) return;
      tabs.forEach(function (tab) {
        if (!tab || tab.id == null) return;
        try {
          chrome.tabs.sendMessage(
            tab.id,
            { type: 'ATLAS_COMPANION_SYNC', armed: !!armed, hubUrl: hubUrl || '' },
            function () {
              // Ignore tabs without a content script yet
              void chrome.runtime.lastError;
            }
          );
        } catch (eSend) {}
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

// When a tab finishes loading while armed, remind that tab to show the circle
chrome.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
  if (changeInfo.status !== 'complete') return;
  chrome.storage.local.get({ atlasCompanionArmed: false, atlasHubUrl: '' }, function (data) {
    if (!data.atlasCompanionArmed) return;
    try {
      chrome.tabs.sendMessage(
        tabId,
        { type: 'ATLAS_COMPANION_SYNC', armed: true, hubUrl: data.atlasHubUrl || '' },
        function () {
          void chrome.runtime.lastError;
        }
      );
    } catch (e) {}
  });
});
