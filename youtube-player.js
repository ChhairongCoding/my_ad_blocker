(() => {
  const adFields = ["adPlacements", "adSlots", "playerAds"];
  const playerPaths = new Set([
    "/youtubei/v1/player", "/youtubei/v1/next", "/youtubei/v1/get_watch",
    "/youtubei/v1/resolve_url", "/youtubei/v1/playlist", "/playlist", "/watch"
  ]);
  const adFieldInJson = /"(?:adPlacements|adSlots|playerAds)"\s*:/;
  const statusAttribute = "data-my-ad-blocker-player-status";
  let filtered = false;

  function publishStatus() {
    document.documentElement?.setAttribute(statusAttribute, filtered ? "filtered" : "ready");
  }

  function removeAdFields(player) {
    if (!player || typeof player !== "object") {
      return player;
    }

    for (const field of adFields) {
      const removed = Object.hasOwn(player, field) && Reflect.deleteProperty(player, field);
      if (removed && !filtered) {
        filtered = true;
        publishStatus();
      }
    }
    return player;
  }

  function isPaused() {
    return document.documentElement?.hasAttribute("data-my-ad-blocker-youtube-paused");
  }

  function filterPlayer(player) {
    return isPaused() ? player : removeAdFields(player);
  }

  const initialResponse = "ytInitialPlayerResponse";
  const initialDescriptor = Object.getOwnPropertyDescriptor(window, initialResponse);
  if (!initialDescriptor) {
    let value;
    Object.defineProperty(window, initialResponse, {
      configurable: true,
      enumerable: true,
      get: () => filterPlayer(value),
      set: response => { value = filterPlayer(response); }
    });
  } else if ("value" in initialDescriptor) {
    filterPlayer(initialDescriptor.value);
  }

  function filterResponse(data) {
    for (const item of Array.isArray(data) ? data : [data]) {
      if (item?.playabilityStatus || item?.videoDetails || item?.streamingData) {
        removeAdFields(item);
      }
    }

    // Autoplay can reuse player data nested inside a watch endpoint.
    const pending = [data];
    while (pending.length) {
      const item = pending.pop();
      if (!item || typeof item !== "object") {
        continue;
      }

      removeAdFields(item.playerResponse);
      for (const value of Object.values(item)) {
        if (value && typeof value === "object") {
          pending.push(value);
        }
      }
    }
    return data;
  }

  function isPlayerUrl(url) {
    const responseUrl = url && new URL(url);
    return responseUrl && responseUrl.origin === location.origin && playerPaths.has(responseUrl.pathname);
  }

  const readJson = Response.prototype.json;
  Response.prototype.json = function json() {
    const body = Reflect.apply(readJson, this, arguments);
    return isPlayerUrl(this.url) ? body.then(data => isPaused() ? data : filterResponse(data)) : body;
  };

  const xhrResponse = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, "response");
  Object.defineProperty(XMLHttpRequest.prototype, "response", {
    ...xhrResponse,
    get() {
      const data = xhrResponse.get.call(this);
      if (this.responseType === "json" && isPlayerUrl(this.responseURL) && !isPaused()) {
        return filterResponse(data);
      }
      return data;
    }
  });

  const parseJson = JSON.parse;
  JSON.parse = function parse(text, reviver) {
    const data = parseJson(text, reviver);
    if (!isPaused() && typeof text === "string" && adFieldInJson.test(text)) {
      if (typeof reviver !== "function") {
        return filterResponse(data);
      }
      if (data?.playabilityStatus && (data.videoDetails || data.streamingData)) {
        removeAdFields(data);
      }
    }
    return data;
  };

  if (document.documentElement) {
    publishStatus();
  } else {
    document.addEventListener("DOMContentLoaded", publishStatus, { once: true });
  }
})();
