var DEFAULT_HUB = 'https://gasserelashry-arch.github.io/tamara-hub/';

function refresh() {
  chrome.storage.local.get({ atlasCompanionArmed: false }, function (data) {
    var el = document.getElementById('status');
    el.textContent = data.atlasCompanionArmed ? 'Circle is ON' : 'Circle is OFF';
  });
}

document.getElementById('btn-arm').addEventListener('click', function () {
  chrome.runtime.sendMessage({ type: 'ATLAS_COMPANION_ARM', hubUrl: DEFAULT_HUB }, function () {
    chrome.storage.local.set({ atlasCompanionArmed: true, atlasHubUrl: DEFAULT_HUB }, refresh);
  });
});

document.getElementById('btn-disarm').addEventListener('click', function () {
  chrome.runtime.sendMessage({ type: 'ATLAS_COMPANION_DISARM' }, function () {
    chrome.storage.local.set({ atlasCompanionArmed: false }, refresh);
  });
});

refresh();
