(() => {
  const adFields = ["adPlacements", "adSlots", "playerAds"];
  const playerPaths = new Set(["/youtubei/v1/player", "/youtubei/v1/next", "/youtubei/v1/get_watch"]);

  function removeAdFields(player) {
    if (!player || typeof player !== "object") {
      return player;
    }

    for (const field of adFields) {
      Reflect.deleteProperty(player, field);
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
      removeAdFields(item?.playerResponse);
    }
    return data;
  }

  const readJson = Response.prototype.json;
  Response.prototype.json = function json() {
    const body = Reflect.apply(readJson, this, arguments);
    const responseUrl = this.url && new URL(this.url);
    if (!responseUrl || responseUrl.origin !== location.origin || !playerPaths.has(responseUrl.pathname)) {
      return body;
    }
    return body.then(data => isPaused() ? data : filterResponse(data));
  };

  const parseJson = JSON.parse;
  JSON.parse = function parse(text, reviver) {
    const data = parseJson(text, reviver);
    if (!isPaused() && data?.playabilityStatus && (data.videoDetails || data.streamingData)) {
      removeAdFields(data);
    }
    return data;
  };
})();
