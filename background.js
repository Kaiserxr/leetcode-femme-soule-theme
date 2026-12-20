// Femme Soule Theme — background worker
// Only job: reload the extension when asked (used while developing, so files
// changed on disk take effect without clicking reload in chrome://extensions).
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === "fs-reload") chrome.runtime.reload();
});
