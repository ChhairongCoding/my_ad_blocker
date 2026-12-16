const rulesetId = "ad_networks";
const network = chrome.declarativeNetRequest;
const status = document.querySelector("#status");
const toggle = document.querySelector("#toggle");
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
});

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

refresh().catch(showReadError);
