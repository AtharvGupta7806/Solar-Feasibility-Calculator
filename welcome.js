/* =====================================================================
   welcome.js
   Handles:
   1. Vanta.js DOTS interactive WebGL background on #welcome-view
   2. Interactive circular mouse spotlight (--mouse-x, --mouse-y)
   3. Clean 0.4s fade transition between View 1 and View 2
   ===================================================================== */

(function () {
  "use strict";

  var welcomeView = document.getElementById("welcome-view");
  var calculatorView = document.getElementById("calculator-view");
  var switchToSolarBtn = document.getElementById("switch-to-solar-btn");
  var backWelcomeBtn = document.getElementById("back-welcome-btn");

  var VIEW_FADE_MS = 400;

  var vantaEffect = null;
  var isTransitioning = false;

  // Remove any stray Vanta canvases inside #welcome-view to prevent duplicates
  function cleanupDuplicateCanvases() {
    if (!welcomeView) {
      return;
    }
    var canvases = welcomeView.querySelectorAll("canvas.vanta-canvas");
    for (var i = 0; i < canvases.length; i += 1) {
      if (canvases[i].parentNode === welcomeView) {
        welcomeView.removeChild(canvases[i]);
      }
    }
  }

  // Safely destroy the active Vanta.js DOTS instance
  function destroyVantaBackground() {
    if (vantaEffect) {
      try {
        if (typeof vantaEffect.destroy === "function") {
          vantaEffect.destroy();
        }
      } catch (err) {
        console.warn("Vanta.js cleanup warning:", err);
      }
      vantaEffect = null;
    }
    cleanupDuplicateCanvases();
  }

  // Initialize Vanta.js DOTS once when #welcome-view exists and is active
  function initVantaBackground() {
    if (!welcomeView || !welcomeView.classList.contains("view-active")) {
      return;
    }

    if (vantaEffect) {
      return;
    }

    if (!window.THREE || !window.VANTA || typeof window.VANTA.DOTS !== "function") {
      console.warn("Vanta.js DOTS or Three.js failed to load; using solid fallback background.");
      return;
    }

    cleanupDuplicateCanvases();

    try {
      vantaEffect = window.VANTA.DOTS({
        el: "#welcome-view",
        mouseControls: true,
        touchControls: true,
        gyroControls: false,
        minHeight: 200.00,
        minWidth: 200.00,
        scale: 1.00,
        scaleMobile: 1.00,
        backgroundColor: 0x222222,
        color: 0xff8820,
        color2: 0xff8820,
        size: 3,
        spacing: 35,
        showLines: true
      });
    } catch (err) {
      console.warn("Vanta.js DOTS initialization failed; using solid fallback background.", err);
      vantaEffect = null;
      cleanupDuplicateCanvases();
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
    if (isTransitioning || !welcomeView || !calculatorView) {
      return;
    }
    isTransitioning = true;

    welcomeView.classList.add("view-fading-out");

    window.setTimeout(function () {
      destroyVantaBackground();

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
    if (isTransitioning || !welcomeView || !calculatorView) {
      return;
    }
    isTransitioning = true;

    calculatorView.classList.add("view-fading-out");

    window.setTimeout(function () {
      calculatorView.classList.remove("view-active", "view-fading-out");
      calculatorView.classList.add("view-hidden");

      welcomeView.classList.remove("view-hidden");
      welcomeView.classList.add("view-active");

      initVantaBackground();
      if (vantaEffect && typeof vantaEffect.resize === "function") {
        window.requestAnimationFrame(function () {
          if (vantaEffect && typeof vantaEffect.resize === "function") {
            vantaEffect.resize();
          }
        });
      }

      window.scrollTo({ top: 0, behavior: "instant" });
      isTransitioning = false;
    }, VIEW_FADE_MS);
  }

  // Initialize Vanta.js DOTS once DOM is ready
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initVantaBackground, { once: true });
  } else {
    initVantaBackground();
  }

  window.addEventListener("pagehide", destroyVantaBackground);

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
