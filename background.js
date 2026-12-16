const rulesetId = "ad_networks";
const youtubeFilter = {
  id: "youtube-player-filter",
  matches: ["https://www.youtube.com/*"],
  js: ["youtube-player.js"],
  runAt: "document_start",
  world: "MAIN"
};

async function isBlockingEnabled() {
  const rulesets = await chrome.declarativeNetRequest.getEnabledRulesets();
  return rulesets.includes(rulesetId);
}

async function setYouTubeFilter(enabled) {
  const filter = { ids: [youtubeFilter.id] };
  const registered = await chrome.scripting.getRegisteredContentScripts(filter);
  if (enabled && !registered.length) {
    await chrome.scripting.registerContentScripts([youtubeFilter]);
  } else if (!enabled && registered.length) {
    await chrome.scripting.unregisterContentScripts(filter);
  }
}

async function changeBlocking(enabled) {
  const previous = await isBlockingEnabled();
  await setYouTubeFilter(enabled);
  try {
    const option = enabled ? "enableRulesetIds" : "disableRulesetIds";
    await chrome.declarativeNetRequest.updateEnabledRulesets({ [option]: [rulesetId] });
  } catch (error) {
    await setYouTubeFilter(previous);
    throw error;
  }
}

let pending = Promise.resolve();

function queueUpdate(update) {
  const result = pending.then(update);
  pending = result.catch(error => console.error("Could not update YouTube filtering", error));
  return result;
}

chrome.runtime.onInstalled.addListener(() => {
  void queueUpdate(async () => setYouTubeFilter(await isBlockingEnabled()));
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "get-blocking-state") {
    pending.then(isBlockingEnabled).then(
      enabled => sendResponse({ enabled }),
      () => sendResponse({ enabled: false })
    );
    return true;
  }

  if (message?.type === "set-blocking-state" && typeof message.enabled === "boolean"
      && sender.url === chrome.runtime.getURL("popup.html")) {
    queueUpdate(() => changeBlocking(message.enabled)).then(
      () => sendResponse({ ok: true }),
      () => sendResponse({ ok: false })
    );
    return true;
  }
});
