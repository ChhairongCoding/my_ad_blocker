let blockingEnabled = false;
let skipTimer;
let stateRequest = 0;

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
  }
}

function updateWatchPage() {
  const active = blockingEnabled && location.pathname === "/watch";
  document.documentElement.toggleAttribute("data-my-ad-blocker-youtube", active);

  if (active && skipTimer === undefined) {
    skipAd();
    skipTimer = setInterval(skipAd, 350);
  } else if (!active && skipTimer !== undefined) {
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

chrome.runtime.onMessage.addListener(message => {
  if (message?.type === "blocking-state-changed") {
    void refreshBlockingState();
  }
});
document.addEventListener("yt-navigate-finish", updateWatchPage);
void refreshBlockingState();
