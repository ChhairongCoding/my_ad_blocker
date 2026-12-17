let blockingEnabled = false;
let skipTimer;
let stateRequest = 0;
let clickedSkip = false;
const interruptionObserver = new MutationObserver(markInterruptionNotices);

function markInterruptionNotices() {
  for (const notice of document.querySelectorAll("snackbar-view-model, tp-yt-paper-toast")) {
    const message = notice.textContent.trim().replace(/\s+/g, " ");
    const isInterruption = /^experiencing interruptions\?/i.test(message)
      || Boolean(notice.querySelector('a[href*="support.google.com/youtube/answer/3037019"]'));
    notice.toggleAttribute("data-my-ad-blocker-interruption", isInterruption);
  }
}

function skipAd() {
  if (location.pathname !== "/watch") {
    return;
  }

  const player = document.querySelector("#movie_player.ad-showing, #movie_player.ad-interrupting");
  const skipButton = player?.querySelector(
    "button.ytp-skip-ad-button, button.ytp-ad-skip-button-modern, button.ytp-ad-skip-button"
  );

  if (skipButton && !skipButton.disabled && skipButton.getAttribute("aria-disabled") !== "true"
      && skipButton.getClientRects().length && getComputedStyle(skipButton).visibility === "visible") {
    skipButton.click();
    clickedSkip = true;
  }
}

function updateWatchPage() {
  const active = blockingEnabled && location.pathname === "/watch";
  document.documentElement.toggleAttribute("data-my-ad-blocker-youtube", active);

  if (active && skipTimer === undefined) {
    markInterruptionNotices();
    interruptionObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: ["href"]
    });
    skipAd();
    skipTimer = setInterval(skipAd, 350);
  } else if (!active && skipTimer !== undefined) {
    interruptionObserver.disconnect();
    clearInterval(skipTimer);
    skipTimer = undefined;
  }
}

async function refreshBlockingState() {
  const request = ++stateRequest;
  const state = await chrome.runtime.sendMessage({ type: "get-blocking-state" }).catch(() => null);
  if (request === stateRequest) {
    blockingEnabled = state?.enabled === true;
    document.documentElement.toggleAttribute("data-my-ad-blocker-youtube-paused", !blockingEnabled);
    updateWatchPage();
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "blocking-state-changed") {
    void refreshBlockingState();
  }
  if (message?.type === "get-youtube-status") {
    const filterStatus = document.documentElement.getAttribute("data-my-ad-blocker-player-status");
    sendResponse({
      watchPage: location.pathname === "/watch",
      filterReady: filterStatus === "ready" || filterStatus === "filtered",
      filtered: filterStatus === "filtered",
      clickedSkip
    });
  }
});
document.addEventListener("yt-navigate-finish", updateWatchPage);
void refreshBlockingState();
