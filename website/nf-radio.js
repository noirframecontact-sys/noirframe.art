(function () {
  var audio = new Audio();
  audio.preload = "none";
  audio.setAttribute("playsinline", "");

  var state = {
    tracks: [],
    index: -1,
    open: false,
    mode: "home",
    background: false,
    failed: {},
    loaded: false,
    missingManifest: false
  };

  var engine = document.createElement("div");
  engine.id = "nfRadioEngine";
  engine.className = "nf-radio-engine";
  engine.innerHTML =
    '<div class="nf-radio-sheet" data-nf-radio-sheet hidden></div>' +
    '<button type="button" class="nf-radio-indicator notranslate" data-nf-radio-open="compact" hidden translate="no">' +
    '<img src="images/newspaper/radio.svg" alt="">' +
    '<span data-nf-radio-now></span>' +
    "</button>";
  document.documentElement.appendChild(engine);

  function sheet() {
    return engine.querySelector("[data-nf-radio-sheet]");
  }

  function indicator() {
    return engine.querySelector(".nf-radio-indicator");
  }

  function dock() {
    var node = document.querySelector(".menuWrapper.npaper:not(.is-leaving) [data-nf-radio-dock]");
    return node || null;
  }

  function panel() {
    if (state.open && state.mode === "sheet") {
      return sheet();
    }
    var home = dock();
    return home ? home.querySelector(".nf-radio-back") : null;
  }

  function clock(seconds) {
    if (!isFinite(seconds) || seconds < 0) {
      return "0:00";
    }
    var total = Math.round(seconds);
    var minutes = Math.floor(total / 60);
    var rest = total % 60;
    return minutes + ":" + (rest < 10 ? "0" : "") + rest;
  }

  function current() {
    return state.index >= 0 ? state.tracks[state.index] : null;
  }

  function fileUrl(file) {
    return "audio/radio/" + encodeURIComponent(file);
  }

  var lastDock = null;

  function paint() {
    var host = panel();
    if (host) {
      host.innerHTML = panelHtml();
    }
    syncChrome();
    updateLive();
  }

  function syncChrome() {
    var home = dock();
    if (home) {
      home.classList.toggle("is-open", state.open && state.mode === "home");
      var back = home.querySelector(".nf-radio-back");
      if (back) {
        back.setAttribute("aria-hidden", state.open && state.mode === "home" ? "false" : "true");
      }
    }
    var mobile = sheet();
    if (state.open && state.mode === "sheet") {
      mobile.removeAttribute("hidden");
    } else {
      mobile.setAttribute("hidden", "");
    }
    var mark = indicator();
    var showMark = state.background && !audio.paused && !state.open && current();
    if (showMark) {
      mark.removeAttribute("hidden");
      mark.querySelector("[data-nf-radio-now]").textContent = current().title;
    } else {
      mark.setAttribute("hidden", "");
    }
  }

  function updateLive() {
    var elapsed = clock(audio.currentTime || 0);
    var totalTrack = current();
    var total = clock(totalTrack && isFinite(audio.duration) ? audio.duration : totalTrack ? totalTrack.durationSec : 0);
    document.querySelectorAll("[data-nf-radio-elapsed]").forEach(function (node) {
      node.textContent = elapsed;
    });
    document.querySelectorAll(".nf-radio-time span:last-child").forEach(function (node) {
      node.textContent = total;
    });
    document.querySelectorAll("[data-nf-radio-seek]").forEach(function (seek) {
      if (document.activeElement === seek || !isFinite(audio.duration) || !audio.duration) {
        return;
      }
      seek.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
    });
    document.querySelectorAll('[data-nf-radio-action="play"]').forEach(function (button) {
      button.textContent = audio.paused ? "Play" : "Pause";
    });
  }

  function panelHtml() {
    if (state.missingManifest) {
      return (
        '<div class="nf-radio-head"><p class="nf-radio-brand">NF <span>RADIO</span></p>' +
        '<button type="button" class="nf-radio-x" data-nf-radio-action="close" aria-label="Schließen">X</button></div>' +
        '<p class="nf-radio-empty">NF RADIO ist gerade nicht empfangsbereit.</p>'
      );
    }
    var track = current();
    var rows = state.tracks
      .map(function (item, index) {
        var missing = state.failed[item.id] ? " is-missing" : "";
        var active = index === state.index ? " is-current" : "";
        return (
          '<li><button type="button" class="nf-radio-track notranslate' +
          active +
          missing +
          '" data-nf-radio-action="track" data-nf-radio-index="' +
          index +
          '" translate="no"><b>' +
          String(item.number).padStart(2, "0") +
          "</b><span>" +
          escapeText(item.title) +
          "</span><span>" +
          clock(item.durationSec) +
          "</span></button></li>"
        );
      })
      .join("");
    return (
      '<div class="nf-radio-head"><p class="nf-radio-brand">NF <span>RADIO</span></p>' +
      '<button type="button" class="nf-radio-x" data-nf-radio-action="close" aria-label="Schließen">X</button></div>' +
      '<ol class="nf-radio-list">' +
      rows +
      "</ol>" +
      '<div class="nf-radio-controls">' +
      '<button type="button" data-nf-radio-action="prev" aria-label="Vorheriger Titel">|◀</button>' +
      '<button type="button" data-nf-radio-action="play" aria-label="Wiedergabe">' +
      (audio.paused ? "Play" : "Pause") +
      "</button>" +
      '<button type="button" data-nf-radio-action="next" aria-label="Nächster Titel">▶|</button>' +
      "</div>" +
      '<input class="nf-radio-seek" data-nf-radio-seek type="range" min="0" max="1000" value="0" aria-label="Fortschritt">' +
      '<p class="nf-radio-time"><span data-nf-radio-elapsed>' +
      clock(audio.currentTime || 0) +
      "</span><span>" +
      clock(track && isFinite(audio.duration) ? audio.duration : track ? track.durationSec : 0) +
      "</span></p>" +
      '<label class="nf-radio-bg"><input data-nf-radio-bg type="checkbox"' +
      (state.background ? " checked" : "") +
      "> Im Hintergrund weiter abspielen</label>"
    );
  }

  function escapeText(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function loadManifest() {
    if (state.loaded) {
      return Promise.resolve();
    }
    return fetch("data/radio.json", { cache: "no-store" })
      .then(function (response) {
        if (!response.ok) {
          throw new Error("missing");
        }
        return response.json();
      })
      .then(function (data) {
        var tracks = Array.isArray(data && data.tracks) ? data.tracks.slice() : [];
        tracks = tracks.filter(function (track) {
          return track && typeof track.title === "string" && track.title && track.file;
        });
        tracks.sort(function (a, b) {
          return (a.order || 0) - (b.order || 0);
        });
        state.tracks = tracks;
        state.missingManifest = tracks.length === 0;
        state.loaded = true;
      })
      .catch(function () {
        state.tracks = [];
        state.missingManifest = true;
        state.loaded = true;
      });
  }

  function openPlayer(mode) {
    loadManifest().then(function () {
      state.open = true;
      state.mode = mode === "compact" || !dock() ? "sheet" : "home";
      paint();
    });
  }

  function closePlayer() {
    state.open = false;
    if (!state.background) {
      audio.pause();
    }
    paint();
  }

  function playIndex(index, shouldPlay) {
    var track = state.tracks[index];
    if (!track) {
      return;
    }
    state.index = index;
    if (audio.getAttribute("data-track") !== track.id) {
      audio.src = fileUrl(track.file);
      audio.setAttribute("data-track", track.id);
    }
    paint();
    if (!shouldPlay) {
      return;
    }
    var pending = audio.play();
    if (pending && pending.catch) {
      pending.catch(function () {
        state.failed[track.id] = true;
        paint();
      });
    }
  }

  function togglePlay() {
    if (!state.tracks.length) {
      return;
    }
    if (state.index < 0) {
      playIndex(0, true);
      return;
    }
    if (audio.paused) {
      playIndex(state.index, true);
    } else {
      audio.pause();
      paint();
    }
  }

  function step(direction) {
    if (!state.tracks.length) {
      return;
    }
    var index = state.index < 0 ? 0 : (state.index + direction + state.tracks.length) % state.tracks.length;
    playIndex(index, !audio.paused || state.index < 0);
  }

  document.addEventListener("click", function (event) {
    var opener = event.target.closest("[data-nf-radio-open]");
    if (opener && !opener.classList.contains("nf-radio-indicator")) {
      openPlayer(opener.getAttribute("data-nf-radio-open"));
    }
    if (opener && opener.classList.contains("nf-radio-indicator")) {
      openPlayer("compact");
    }
    var action = event.target.closest("[data-nf-radio-action]");
    if (!action) {
      return;
    }
    var name = action.getAttribute("data-nf-radio-action");
    if (name === "close") {
      closePlayer();
    } else if (name === "play") {
      togglePlay();
    } else if (name === "prev") {
      step(-1);
    } else if (name === "next") {
      step(1);
    } else if (name === "track") {
      playIndex(Number(action.getAttribute("data-nf-radio-index")), true);
    }
  });

  document.addEventListener("change", function (event) {
    if (event.target.matches("[data-nf-radio-bg]")) {
      state.background = event.target.checked;
      paint();
    }
  });

  document.addEventListener("input", function (event) {
    if (!event.target.matches("[data-nf-radio-seek]") || !isFinite(audio.duration)) {
      return;
    }
    audio.currentTime = (Number(event.target.value) / 1000) * audio.duration;
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !state.open) {
      return;
    }
    if (!event.target.closest(".nf-radio-dock, #nfRadioEngine")) {
      return;
    }
    closePlayer();
  });

  audio.addEventListener("timeupdate", updateLive);
  audio.addEventListener("play", paint);
  audio.addEventListener("pause", paint);
  audio.addEventListener("ended", function () {
    if (state.tracks.length > 1) {
      step(1);
      return;
    }
    paint();
  });
  audio.addEventListener("error", function () {
    var track = current();
    if (track) {
      state.failed[track.id] = true;
    }
    audio.pause();
    paint();
  });

  var observer = new MutationObserver(function () {
    var home = dock();
    if (home === lastDock) {
      return;
    }
    lastDock = home;
    if (!home && state.open && state.mode === "home") {
      state.open = false;
      if (!state.background) {
        audio.pause();
      }
    }
    paint();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  lastDock = dock();

  window.nfRadio = {
    audio: audio,
    state: state,
    loadManifest: loadManifest
  };
})();
