/* =====================================================================
   welcome.js
   Handles:
   1. Dual-video crossfade loop for assets/intro.mp4
   2. Interactive circular mouse spotlight (--mouse-x, --mouse-y)
   3. Clean 0.4s fade transition between View 1 and View 2
   ===================================================================== */

(function () {
  "use strict";

  var welcomeView = document.getElementById("welcome-view");
  var calculatorView = document.getElementById("calculator-view");
  var switchToSolarBtn = document.getElementById("switch-to-solar-btn");
  var backWelcomeBtn = document.getElementById("back-welcome-btn");

  var bgVideo1 = document.getElementById("bgVideo1");
  var bgVideo2 = document.getElementById("bgVideo2");

  var CROSSFADE_SECONDS = 1.5;
  var CROSSFADE_MS = 1500;
  var VIEW_FADE_MS = 400;

  var activeVideo = bgVideo1;
  var standbyVideo = bgVideo2;
  var isCrossfading = false;
  var isTransitioning = false;
  var crossfadeTimerId = null;

  // Safely start playing a muted video element
  function safePlayVideo(videoEl) {
    if (!videoEl) {
      return;
    }
    var playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(function () {
        // Ignore autoplay restrictions if any
      });
    }
  }

  // Trigger a smooth 1.5s crossfade from activeVideo to standbyVideo
  function startVideoCrossfade() {
    if (isCrossfading || !activeVideo || !standbyVideo) {
      return;
    }
    if (!welcomeView || !welcomeView.classList.contains("view-active")) {
      return;
    }

    isCrossfading = true;

    standbyVideo.currentTime = 0;
    safePlayVideo(standbyVideo);

    // Crossfade CSS opacity over 1.5 seconds
    standbyVideo.classList.add("video-visible");
    activeVideo.classList.remove("video-visible");

    var previousVideo = activeVideo;
    var nextActiveVideo = standbyVideo;

    crossfadeTimerId = window.setTimeout(function () {
      previousVideo.pause();
      previousVideo.currentTime = 0;

      activeVideo = nextActiveVideo;
      standbyVideo = previousVideo;
      isCrossfading = false;
      crossfadeTimerId = null;
    }, CROSSFADE_MS);
  }

  // Check remaining playback time on the currently active video
  function handleVideoTimeUpdate(event) {
    var currentVideo = event.target;
    if (currentVideo !== activeVideo || isCrossfading) {
      return;
    }

    var duration = currentVideo.duration;
    if (isNaN(duration) || duration <= 0) {
      return;
    }

    var fadeLeadTime = CROSSFADE_SECONDS;
    if (duration < 3.0) {
      fadeLeadTime = duration * 0.4;
    }

    var timeRemaining = duration - currentVideo.currentTime;
    if (timeRemaining <= fadeLeadTime) {
      startVideoCrossfade();
    }
  }

  // Fallback handler if a video reaches its end before crossfade triggers
  function handleVideoEnded(event) {
    if (event.target === activeVideo && !isCrossfading) {
      startVideoCrossfade();
    }
  }

  // Pause both background videos while View 2 is open
  function pauseBackgroundVideos() {
    if (crossfadeTimerId !== null) {
      window.clearTimeout(crossfadeTimerId);
      crossfadeTimerId = null;
    }
    isCrossfading = false;

    if (bgVideo1) {
      bgVideo1.pause();
    }
    if (bgVideo2) {
      bgVideo2.pause();
    }
  }

  // Update CSS variables --mouse-x and --mouse-y on pointer movement
  function handleMouseMove(event) {
    if (!welcomeView || !welcomeView.classList.contains("view-active")) {
      return;
    }

    var rect = welcomeView.getBoundingClientRect();
    var posX = event.clientX - rect.left;
    var posY = event.clientY - rect.top;

    welcomeView.style.setProperty("--mouse-x", posX + "px");
    welcomeView.style.setProperty("--mouse-y", posY + "px");
  }

  // Clean 0.4s fade out of View 1 -> fade in of View 2 scrolled to top
  function goToCalculatorView() {
    if (isTransitioning) {
      return;
    }
    isTransitioning = true;

    welcomeView.classList.add("view-fading-out");

    window.setTimeout(function () {
      pauseBackgroundVideos();

      welcomeView.classList.remove("view-active", "view-fading-out");
      welcomeView.classList.add("view-hidden");

      calculatorView.classList.remove("view-hidden");
      calculatorView.classList.add("view-active");

      if (window.solarDashboard && typeof window.solarDashboard.refreshCharts === "function") {
        window.solarDashboard.refreshCharts();
      }

      window.scrollTo({ top: 0, behavior: "instant" });
      isTransitioning = false;
    }, VIEW_FADE_MS);
  }

  // Clean 0.4s fade out of View 2 -> fade in of View 1
  function returnToWelcomeView() {
    if (isTransitioning) {
      return;
    }
    isTransitioning = true;

    calculatorView.classList.add("view-fading-out");

    window.setTimeout(function () {
      calculatorView.classList.remove("view-active", "view-fading-out");
      calculatorView.classList.add("view-hidden");

      welcomeView.classList.remove("view-hidden");
      welcomeView.classList.add("view-active");

      if (activeVideo) {
        activeVideo.classList.add("video-visible");
        safePlayVideo(activeVideo);
      }
      if (standbyVideo) {
        standbyVideo.classList.remove("video-visible");
        standbyVideo.currentTime = 0;
      }

      window.scrollTo({ top: 0, behavior: "instant" });
      isTransitioning = false;
    }, VIEW_FADE_MS);
  }

  // Set up dual-video crossfade listeners and start initial playback
  if (bgVideo1 && bgVideo2) {
    bgVideo1.addEventListener("timeupdate", handleVideoTimeUpdate);
    bgVideo2.addEventListener("timeupdate", handleVideoTimeUpdate);
    bgVideo1.addEventListener("ended", handleVideoEnded);
    bgVideo2.addEventListener("ended", handleVideoEnded);
    safePlayVideo(bgVideo1);
  }

  // Set default spotlight position near top-center for touch/initial load
  if (welcomeView) {
    welcomeView.style.setProperty("--mouse-x", "50%");
    welcomeView.style.setProperty("--mouse-y", "28%");
    welcomeView.addEventListener("mousemove", handleMouseMove);
  }

  if (switchToSolarBtn) {
    switchToSolarBtn.addEventListener("click", goToCalculatorView);
  }

  if (backWelcomeBtn) {
    backWelcomeBtn.addEventListener("click", returnToWelcomeView);
  }
})();
