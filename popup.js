const rulesetId = "ad_networks";
const network = chrome.declarativeNetRequest;
const status = document.querySelector("#status");
const toggle = document.querySelector("#toggle");
const youtubePanel = document.querySelector("#youtube-panel");
const youtubeStatus = document.querySelector("#youtube-status");
const youtubeActivity = document.querySelector("#youtube-activity");
const youtubeFiltered = document.querySelector("#youtube-filtered");
const youtubeSkipped = document.querySelector("#youtube-skipped");
let enabled;

async function refresh() {
  const activeRulesets = await network.getEnabledRulesets();
  enabled = activeRulesets.includes(rulesetId);
  status.textContent = enabled ? "Blocking is on." : "Blocking is paused.";
  toggle.textContent = enabled ? "Pause blocking" : "Resume blocking";
  toggle.disabled = false;
}

toggle.addEventListener("click", async () => {
  toggle.disabled = true;

  try {
    const result = await chrome.runtime.sendMessage({ type: "set-blocking-state", enabled: !enabled });
    if (!result?.ok) {
      throw new Error("Could not update blocking.");
    }
  } catch {
    status.textContent = "Could not change blocking. Try again.";
    toggle.disabled = false;
    return;
  }

  await refresh().catch(showReadError);
  await notifyYouTubeTabs().catch(() => {});
  if (!toggle.disabled) {
    status.textContent += " Refresh YouTube to apply.";
  }
  await refreshYouTubeStatus();
});

async function refreshYouTubeStatus() {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
    url: "https://www.youtube.com/*"
  }).catch(() => []);
  if (!tab) {
    youtubePanel.hidden = true;
    return;
  }

  const details = await chrome.tabs.sendMessage(tab.id, { type: "get-youtube-status" }, { frameId: 0 })
    .catch(() => null);
  youtubePanel.hidden = false;
  youtubeFiltered.hidden = details?.filtered !== true;
  youtubeSkipped.hidden = details?.clickedSkip !== true;
  youtubeActivity.hidden = youtubeFiltered.hidden && youtubeSkipped.hidden;

  if (enabled === undefined) {
    youtubeStatus.textContent = "Could not read blocking status.";
  } else if (!enabled) {
    youtubeStatus.textContent = "Blocking is paused on this tab.";
  } else if (!details) {
    youtubeStatus.textContent = "Refresh this tab to check YouTube status.";
  } else if (!details.watchPage) {
    youtubeStatus.textContent = "Open a video to check player filtering.";
  } else if (!details.filterReady) {
    youtubeStatus.textContent = "Refresh this tab to enable player filtering.";
  } else {
    youtubeStatus.textContent = youtubeActivity.hidden
      ? "Filtering is active. No ad activity detected yet."
      : "Filtering is active.";
  }
}

async function notifyYouTubeTabs() {
  const tabs = await chrome.tabs.query({ url: "https://www.youtube.com/*" });
  await Promise.allSettled(tabs.map(tab =>
    chrome.tabs.sendMessage(tab.id, { type: "blocking-state-changed" })
  ));
}

function showReadError() {
  status.textContent = "Could not read settings. Reopen the popup to retry.";
  toggle.textContent = "Blocking status unavailable";
  toggle.disabled = true;
}

refresh().catch(showReadError).then(refreshYouTubeStatus);
