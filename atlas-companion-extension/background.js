/* Atlas Companion — keep armed state across tabs */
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
    chrome.storage.local.set({ atlasCompanionArmed: true, atlasHubUrl: msg.hubUrl || '' }, function () {
      sendResponse({ ok: true, armed: true });
    });
    return true;
  }
  if (msg.type === 'ATLAS_COMPANION_DISARM') {
    chrome.storage.local.set({ atlasCompanionArmed: false }, function () {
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
