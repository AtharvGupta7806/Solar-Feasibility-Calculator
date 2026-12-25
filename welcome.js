(function () {
  "use strict";

  var welcomeView = document.getElementById("welcome-view");
  var calculatorView = document.getElementById("calculator-view");
  var heroBanner = document.getElementById("welcome-hero-banner");
  var switchToSolarBtn = document.getElementById("switch-to-solar-btn");
  var homeBottomCtaBtn = document.getElementById("home-bottom-cta-btn");
  var heroHowItWorksBtn = document.getElementById("hero-how-it-works-btn");
  var backWelcomeBtn = document.getElementById("back-welcome-btn");
  var navBrandLink = document.getElementById("nav-brand-link");
  var primaryNav = document.getElementById("primary-nav");
  var navMenuToggle = document.getElementById("nav-menu-toggle");
  var navLinks = document.querySelectorAll("[data-nav]");
  var howItWorksSection = document.getElementById("how-it-works");
  var aboutSection = document.getElementById("about-methodology");

  var vantaEffect = null;
  var VIEW_FADE_MS = 280;
  var activeTransitionTimer = null;

  function prefersReducedMotion() {
    return (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function clearVantaCanvases() {
    if (!heroBanner) return;
    var canvases = heroBanner.querySelectorAll("canvas.vanta-canvas");
    for (var i = 0; i < canvases.length; i++) {
      canvases[i].remove();
    }
  }

  function initVantaBackground() {
    if (!heroBanner || !welcomeView) return;
    if (welcomeView.classList.contains("view-hidden")) return;
    if (prefersReducedMotion()) return;
    if (vantaEffect) return;
    if (typeof window.VANTA === "undefined" || typeof window.VANTA.DOTS !== "function") {
      return;
    }
    if (typeof window.THREE === "undefined") {
      return;
    }

    try {
      clearVantaCanvases();
      vantaEffect = window.VANTA.DOTS({
        el: heroBanner,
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
      console.warn("Vanta.js DOTS failed to initialize; falling back to solid background.", err);
      vantaEffect = null;
      clearVantaCanvases();
    }
  }

  function destroyVantaBackground() {
    if (vantaEffect) {
      try {
        if (typeof vantaEffect.destroy === "function") {
          vantaEffect.destroy();
        }
      } catch (err) {
        console.warn("Error while destroying Vanta.js instance:", err);
      }
      vantaEffect = null;
    }
    clearVantaCanvases();
  }

  function closeMobileMenu() {
    if (!primaryNav || !navMenuToggle) return;
    primaryNav.classList.remove("is-open");
    navMenuToggle.setAttribute("aria-expanded", "false");
  }

  function setActiveNav(targetName) {
    for (var i = 0; i < navLinks.length; i++) {
      var btn = navLinks[i];
      if (btn.getAttribute("data-nav") === targetName) {
        btn.classList.add("is-active");
        btn.setAttribute("aria-current", "page");
      } else {
        btn.classList.remove("is-active");
        btn.removeAttribute("aria-current");
      }
    }
  }

  function scrollToElementWithOffset(el) {
    if (!el) {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      return;
    }
    var navbar = document.getElementById("site-navbar");
    var offset = navbar ? navbar.offsetHeight + 16 : 80;
    var rect = el.getBoundingClientRect();
    var targetTop = Math.max(0, window.pageYOffset + rect.top - offset);
    window.scrollTo({
      top: targetTop,
      behavior: prefersReducedMotion() ? "auto" : "smooth"
    });
  }

  function showView(targetView, onShown) {
    if (!welcomeView || !calculatorView) return;

    var leavingView = targetView === calculatorView ? welcomeView : calculatorView;
    var alreadyActive = targetView.classList.contains("view-active") &&
      !targetView.classList.contains("view-hidden");

    if (alreadyActive) {
      if (targetView === calculatorView && window.solarDashboard && typeof window.solarDashboard.refreshCharts === "function") {
        window.solarDashboard.refreshCharts();
      }
      if (typeof onShown === "function") onShown();
      return;
    }

    if (activeTransitionTimer) {
      clearTimeout(activeTransitionTimer);
      activeTransitionTimer = null;
    }

    leavingView.classList.remove("view-active");
    leavingView.classList.add("view-leaving");

    var finalizeSwitch = function () {
      leavingView.classList.remove("view-leaving");
      leavingView.classList.add("view-hidden");

      if (leavingView === welcomeView) {
        destroyVantaBackground();
      }

      targetView.classList.remove("view-hidden");
      targetView.classList.add("view-active");

      if (targetView === welcomeView) {
        initVantaBackground();
      } else if (window.solarDashboard && typeof window.solarDashboard.refreshCharts === "function") {
        window.solarDashboard.refreshCharts();
      }

      if (typeof onShown === "function") {
        onShown();
      }
    };

    if (prefersReducedMotion()) {
      finalizeSwitch();
    } else {
      activeTransitionTimer = setTimeout(function () {
        activeTransitionTimer = null;
        finalizeSwitch();
      }, VIEW_FADE_MS);
    }
  }

  function navigateTo(targetName) {
    closeMobileMenu();

    if (targetName === "home") {
      setActiveNav("home");
      showView(welcomeView, function () {
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      });
      return;
    }

    if (targetName === "how-it-works") {
      setActiveNav("how-it-works");
      showView(welcomeView, function () {
        requestAnimationFrame(function () {
          scrollToElementWithOffset(howItWorksSection);
        });
      });
      return;
    }

    if (targetName === "calculator") {
      setActiveNav("calculator");
      showView(calculatorView, function () {
        window.scrollTo({ top: 0, behavior: "auto" });
      });
      return;
    }

    if (targetName === "about") {
      setActiveNav("about");
      showView(calculatorView, function () {
        requestAnimationFrame(function () {
          scrollToElementWithOffset(aboutSection);
        });
      });
    }
  }

  // Bind navigation controls
  for (var i = 0; i < navLinks.length; i++) {
    (function (btn) {
      btn.addEventListener("click", function () {
        var target = btn.getAttribute("data-nav");
        if (target) navigateTo(target);
      });
    })(navLinks[i]);
  }

  if (navBrandLink) {
    navBrandLink.addEventListener("click", function (event) {
      event.preventDefault();
      navigateTo("home");
    });
  }

  if (switchToSolarBtn) {
    switchToSolarBtn.addEventListener("click", function () {
      navigateTo("calculator");
    });
  }

  if (homeBottomCtaBtn) {
    homeBottomCtaBtn.addEventListener("click", function () {
      navigateTo("calculator");
    });
  }

  if (heroHowItWorksBtn) {
    heroHowItWorksBtn.addEventListener("click", function () {
      navigateTo("how-it-works");
    });
  }

  if (backWelcomeBtn) {
    backWelcomeBtn.addEventListener("click", function () {
      navigateTo("home");
    });
  }

  if (navMenuToggle && primaryNav) {
    navMenuToggle.addEventListener("click", function () {
      var isOpen = primaryNav.classList.toggle("is-open");
      navMenuToggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && primaryNav.classList.contains("is-open")) {
        closeMobileMenu();
        navMenuToggle.focus();
      }
    });
  }

  window.addEventListener("resize", function () {
    if (vantaEffect && typeof vantaEffect.resize === "function") {
      try {
        vantaEffect.resize();
      } catch (e) {
        // Ignore transient resize errors during view swaps
      }
    }
    if (window.innerWidth > 768) {
      closeMobileMenu();
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initVantaBackground);
  } else {
    initVantaBackground();
  }
})();
