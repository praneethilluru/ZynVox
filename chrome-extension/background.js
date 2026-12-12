chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    console.log("ZynVox Live Captions installed.");
  }
});
