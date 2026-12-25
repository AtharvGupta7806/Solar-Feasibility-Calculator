/* =====================================================================
   calculator.js
   Handles solar feasibility calculations, Chart.js visualizations,
   Light/Dark mode toggle (saved in localStorage), and live methodology.
   ===================================================================== */

(function () {
  "use strict";

  // Engineering & financial constants used across calculations
  var SQFT_PER_KW = 100;
  var EFFICIENCY_FACTOR = 0.80;
  var COST_PER_KW = 58000;
  var CO2_KG_PER_KWH = 0.82;
  var TREES_PER_TON_CO2 = 45;
  var RING_CIRCUMFERENCE = 2 * Math.PI * 58; // Matches r="58" in SVG
  var THEME_STORAGE_KEY = "solar-dashboard-theme";

  // Theme toggle elements
  var themeToggleBtn = document.getElementById("theme-toggle-btn");
  var themeIconEl = document.getElementById("theme-icon");
  var themeLabelEl = document.getElementById("theme-label");

  // Input elements
  var billNumberInput = document.getElementById("bill-number");
  var billSliderInput = document.getElementById("bill-slider");
  var billValidationMsgEl = document.getElementById("bill-validation-msg");
  var roofNumberInput = document.getElementById("roof-number");
  var roofSliderInput = document.getElementById("roof-slider");
  var roofValidationMsgEl = document.getElementById("roof-validation-msg");
  var tariffSelect = document.getElementById("tariff-select");
  var irradianceSelect = document.getElementById("irradiance-select");
  var resetCalculatorBtn = document.getElementById("reset-calculator-btn");

  // Score hero elements
  var scoreRingProgress = document.getElementById("score-ring-progress");
  var scoreValueEl = document.getElementById("score-value");
  var scoreBadgeEl = document.getElementById("score-badge");
  var scoreRecommendationEl = document.getElementById("score-recommendation");
  var miniRoofPtsEl = document.getElementById("mini-roof-pts");
  var miniPaybackPtsEl = document.getElementById("mini-payback-pts");
  var miniOffsetPtsEl = document.getElementById("mini-offset-pts");

  // 6 KPI elements
  var kpiCapacityEl = document.getElementById("kpi-capacity");
  var kpiCapacitySubEl = document.getElementById("kpi-capacity-sub");
  var kpiSubsidyEl = document.getElementById("kpi-subsidy");
  var kpiNetCostEl = document.getElementById("kpi-net-cost");
  var kpiSavingsEl = document.getElementById("kpi-savings");
  var kpiSavingsMonthEl = document.getElementById("kpi-savings-month");
  var kpiPaybackEl = document.getElementById("kpi-payback");
  var kpiGenerationEl = document.getElementById("kpi-generation");
  var kpiGenerationMonthEl = document.getElementById("kpi-generation-month");
  var kpiCo2El = document.getElementById("kpi-co2");
  var kpiTreesEl = document.getElementById("kpi-trees");

  // Live methodology step elements
  var liveStep1El = document.getElementById("live-step-1");
  var liveStep2El = document.getElementById("live-step-2");
  var liveStep3El = document.getElementById("live-step-3");
  var liveStep4El = document.getElementById("live-step-4");
  var liveStep5El = document.getElementById("live-step-5");
  var liveStep6El = document.getElementById("live-step-6");

  // Chart.js instances
  var tierBarChart = null;
  var paybackLineChart = null;
  var isThemeTransitioning = false;

  // Format a number in Indian Rupee grouping (e.g. ₹1,74,000)
  function formatRupees(amount) {
    var rounded = Math.round(amount);
    return "\u20B9" + rounded.toLocaleString("en-IN");
  }

  // Clamp a number safely between minVal and maxVal
  function clampNumber(value, minVal, maxVal) {
    if (isNaN(value)) {
      return minVal;
    }
    if (value < minVal) {
      return minVal;
    }
    if (value > maxVal) {
      return maxVal;
    }
    return value;
  }

  // Apply Light or Dark theme and save preference to localStorage
  function applyTheme(themeName) {
    var safeTheme = "light";
    if (themeName === "dark") {
      safeTheme = "dark";
    }

    document.body.setAttribute("data-theme", safeTheme);

    if (themeIconEl && themeLabelEl) {
      if (safeTheme === "dark") {
        themeIconEl.innerHTML = "&#9728;"; // Sun icon to switch back to Light
        themeLabelEl.textContent = "Light";
      } else {
        themeIconEl.innerHTML = "&#9790;"; // Moon icon to switch to Dark
        themeLabelEl.textContent = "Dark";
      }
    }

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, safeTheme);
    } catch (err) {
      // Ignore storage errors if blocked by browser privacy mode
    }

    updateChartThemeColors(safeTheme);
  }

  // Load saved Light/Dark preference on startup (defaults to dark charcoal studio)
  function initializeTheme() {
    var savedTheme = "dark";
    try {
      var stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === "dark" || stored === "light") {
        savedTheme = stored;
      }
    } catch (err) {
      savedTheme = "dark";
    }
    applyTheme(savedTheme);
  }

  // Check if the user prefers reduced motion
  function prefersReducedMotion() {
    return Boolean(
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  // Generate organic liquid-ink clip-path keyframes expanding from (originX, originY)
  function buildOrganicInkKeyframes(originX, originY, maxRadius) {
    var keyframes = [];
    var stepCount = 30;
    var vertexCount = 144;
    var step;
    var i;

    for (step = 0; step <= stepCount; step++) {
      var t = step / stepCount;
      var eased = 1 - Math.pow(1 - t, 2.35);
      var baseR = Math.max(2, maxRadius * 1.18 * eased);

      // Smoothly ramp organic ink lobes in and taper them cleanly to 0 at completion
      var env;
      if (t < 0.12) {
        env = t / 0.12;
      } else if (t > 0.84) {
        env = Math.max(0, (1 - t) / 0.16);
      } else {
        env = 1;
      }

      var points = [];
      for (i = 0; i < vertexCount; i++) {
        var theta = (i / vertexCount) * Math.PI * 2;
        var wave =
          0.19 * Math.sin(3 * theta + 0.85 + t * 2.4) +
          0.13 * Math.cos(5 * theta - 1.15 - t * 3.1) +
          0.08 * Math.sin(7 * theta + 2.25 + t * 3.8) +
          0.04 * Math.cos(11 * theta + 0.40 - t * 2.7);
        var radius = baseR * (1 + env * wave);
        var px = originX + Math.cos(theta) * radius;
        var py = originY + Math.sin(theta) * radius;
        points.push(px.toFixed(1) + "px " + py.toFixed(1) + "px");
      }

      keyframes.push({
        clipPath: "polygon(" + points.join(",") + ")",
        offset: t
      });
    }

    return keyframes;
  }

  // Fallback organic ink transition for browsers without View Transitions API
  function runFallbackInkTransition(nextTheme, originX, originY, maxRadius) {
    var overlay = document.createElement("div");
    var inkColor = nextTheme === "dark" ? "#1c1b1a" : "#f4efe6";
    var keyframes = buildOrganicInkKeyframes(originX, originY, maxRadius);
    var switched = false;

    overlay.className = "theme-ink-fallback";
    overlay.style.backgroundColor = inkColor;
    overlay.style.clipPath = keyframes[0].clipPath;
    overlay.setAttribute("aria-hidden", "true");
    document.body.appendChild(overlay);

    var switchTimer = window.setTimeout(function () {
      if (!switched) {
        switched = true;
        applyTheme(nextTheme);
      }
    }, 760);

    if (typeof overlay.animate === "function") {
      var anim = overlay.animate(keyframes, {
        duration: 950,
        easing: "cubic-bezier(0.22, 0.82, 0.32, 1)",
        fill: "forwards"
      });
      anim.onfinish = function () {
        window.clearTimeout(switchTimer);
        if (!switched) {
          switched = true;
          applyTheme(nextTheme);
        }
        var fadeOut = overlay.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          { duration: 180, easing: "ease-out", fill: "forwards" }
        );
        fadeOut.onfinish = function () {
          if (overlay.parentNode) {
            overlay.parentNode.removeChild(overlay);
          }
          isThemeTransitioning = false;
        };
      };
    } else {
      window.clearTimeout(switchTimer);
      applyTheme(nextTheme);
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
      isThemeTransitioning = false;
    }
  }

  // Toggle between Light and Dark mode with an organic liquid-ink spread from the toggle button
  function toggleTheme() {
    if (isThemeTransitioning) {
      return;
    }

    var current = document.body.getAttribute("data-theme");
    var nextTheme = current === "dark" ? "light" : "dark";

    if (prefersReducedMotion()) {
      applyTheme(nextTheme);
      return;
    }

    var originX = window.innerWidth - 48;
    var originY = 30;
    if (themeToggleBtn) {
      var rect = themeToggleBtn.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        originX = rect.left + rect.width / 2;
        originY = rect.top + rect.height / 2;
      }
    }

    var maxX = Math.max(originX, window.innerWidth - originX);
    var maxY = Math.max(originY, window.innerHeight - originY);
    var maxRadius = Math.hypot(maxX, maxY);

    isThemeTransitioning = true;

    if (typeof document.startViewTransition === "function") {
      var transition;
      try {
        transition = document.startViewTransition(function () {
          applyTheme(nextTheme);
        });
      } catch (err) {
        isThemeTransitioning = false;
        applyTheme(nextTheme);
        return;
      }

      var keyframes = buildOrganicInkKeyframes(originX, originY, maxRadius);
      var safetyTimer = window.setTimeout(function () {
        isThemeTransitioning = false;
      }, 1300);

      transition.ready.then(function () {
        try {
          document.documentElement.animate(keyframes, {
            duration: 980,
            easing: "linear",
            fill: "forwards",
            pseudoElement: "::view-transition-new(root)"
          });
        } catch (animErr) {
          // Ignore pseudo-element animation errors on partial implementations
        }
      }).catch(function () {
        // Ignore transition readiness errors
      });

      transition.finished.then(function () {
        window.clearTimeout(safetyTimer);
        isThemeTransitioning = false;
      }, function () {
        window.clearTimeout(safetyTimer);
        isThemeTransitioning = false;
      });
    } else {
      runFallbackInkTransition(nextTheme, originX, originY, maxRadius);
    }
  }

  // Get Chart.js label/grid colors for the active architectural theme
  function getChartColors(themeName) {
    if (themeName === "dark") {
      return {
        textColor: "#d6d0c4",
        gridColor: "rgba(245, 242, 235, 0.09)",
        netLineColor: "#e7e2d8"
      };
    }
    return {
      textColor: "#44403c",
      gridColor: "rgba(28, 25, 23, 0.09)",
      netLineColor: "#44403c"
    };
  }

  // Update Chart.js options when theme changes
  function updateChartThemeColors(themeName) {
    var colors = getChartColors(themeName);
    var charts = [tierBarChart, paybackLineChart];
    var i;

    if (paybackLineChart !== null && paybackLineChart.data && paybackLineChart.data.datasets[1]) {
      paybackLineChart.data.datasets[1].borderColor = colors.netLineColor;
    }

    for (i = 0; i < charts.length; i++) {
      var chart = charts[i];
      if (chart !== null) {
        chart.options.plugins.legend.labels.color = colors.textColor;
        chart.options.scales.x.ticks.color = colors.textColor;
        chart.options.scales.y.ticks.color = colors.textColor;
        chart.options.scales.x.grid.color = colors.gridColor;
        chart.options.scales.y.grid.color = colors.gridColor;
        chart.update("none");
      }
    }
  }

  // Calculate PM Surya Ghar subsidy: ₹30,000/kW up to 2 kW + ₹18,000/kW for 2-3 kW (max ₹78,000)
  function calculateSubsidy(capacityKw) {
    if (capacityKw <= 2) {
      return capacityKw * 30000;
    } else if (capacityKw <= 3) {
      return 60000 + (capacityKw - 2) * 18000;
    } else {
      return 78000;
    }
  }

  // Perform all solar sizing, financial, environmental, and suitability score math
  function computeSolarResults(bill, roofArea, tariff, irradiance) {
    // Step 1: Monthly & Daily Energy Demand
    var monthlyUnits = bill / tariff;
    var dailyUnits = monthlyUnits / 30;

    // Step 2: System Sizing (Demand vs. Roof Limit)
    var dailyGenPerKw = irradiance * EFFICIENCY_FACTOR;
    var capacityNeeded = dailyUnits / dailyGenPerKw;
    var maxRoofCapacity = roofArea / SQFT_PER_KW;
    var maxRoofKw = Math.floor(maxRoofCapacity * 2) / 2;
    var roundedNeededKw = Math.round(capacityNeeded * 2) / 2;
    var hasInsufficientRoof = roofArea < SQFT_PER_KW;
    var recommendedKw = Math.min(roundedNeededKw, maxRoofKw);
    if (recommendedKw < 1.0) {
      recommendedKw = 1.0;
    }
    var requiredRoofArea = recommendedKw * SQFT_PER_KW;

    // Step 3: Generation & Annual Savings
    var annualGeneration = recommendedKw * dailyGenPerKw * 365;
    var monthlyGeneration = annualGeneration / 12;
    var annualDemandUnits = monthlyUnits * 12;
    var usableAnnualUnits = Math.min(annualGeneration, annualDemandUnits);
    var annualSavings = usableAnnualUnits * tariff;
    var monthlySavings = annualSavings / 12;

    // Step 4: Cost, PM Surya Ghar Subsidy & Payback
    var grossCost = recommendedKw * COST_PER_KW;
    var subsidy = calculateSubsidy(recommendedKw);
    var netInvestment = Math.max(10000, grossCost - subsidy);
    var paybackYears = netInvestment / annualSavings;

    // Step 5: Environmental Impact (CO2 Mitigation)
    var co2AvoidedTons = (annualGeneration * CO2_KG_PER_KWH) / 1000;
    var equivalentTrees = Math.round(co2AvoidedTons * TREES_PER_TON_CO2);

    // Step 6: Solar Suitability Score Breakdown (max 100, clamped 30 to 98)
    var neededArea = Math.max(1.0, capacityNeeded) * SQFT_PER_KW;
    var roofRatio = roofArea / neededArea;
    if (roofRatio > 1) {
      roofRatio = 1;
    }
    var roofPoints = Math.round(roofRatio * 35);

    var paybackPoints;
    if (paybackYears <= 3.0) {
      paybackPoints = 35;
    } else {
      var rawPaybackPts = 35 - ((paybackYears - 3.0) / 7.0) * 25;
      paybackPoints = Math.round(clampNumber(rawPaybackPts, 5, 35));
    }

    var offsetRatio = annualGeneration / annualDemandUnits;
    if (offsetRatio > 1) {
      offsetRatio = 1;
    }
    var offsetPoints = Math.round(offsetRatio * 30);

    var rawScore = roofPoints + paybackPoints + offsetPoints;
    var finalScore = Math.round(clampNumber(rawScore, 30, 98));
    if (hasInsufficientRoof) {
      finalScore = Math.min(finalScore, Math.round(clampNumber(30 + roofRatio * 19, 30, 49)));
    }

    return {
      bill: bill,
      roofArea: roofArea,
      tariff: tariff,
      irradiance: irradiance,
      monthlyUnits: monthlyUnits,
      dailyUnits: dailyUnits,
      dailyGenPerKw: dailyGenPerKw,
      capacityNeeded: capacityNeeded,
      maxRoofCapacity: maxRoofCapacity,
      hasInsufficientRoof: hasInsufficientRoof,
      recommendedKw: recommendedKw,
      requiredRoofArea: requiredRoofArea,
      annualGeneration: annualGeneration,
      monthlyGeneration: monthlyGeneration,
      annualDemandUnits: annualDemandUnits,
      usableAnnualUnits: usableAnnualUnits,
      annualSavings: annualSavings,
      monthlySavings: monthlySavings,
      grossCost: grossCost,
      subsidy: subsidy,
      netInvestment: netInvestment,
      paybackYears: paybackYears,
      co2AvoidedTons: co2AvoidedTons,
      equivalentTrees: equivalentTrees,
      roofPoints: roofPoints,
      paybackPoints: paybackPoints,
      offsetPoints: offsetPoints,
      finalScore: finalScore
    };
  }

  // Update the Solar Suitability Score ring, badge, and recommendation
  function updateScoreHero(results) {
    var score = results.finalScore;
    var offset = RING_CIRCUMFERENCE * (1 - score / 100);
    scoreRingProgress.style.strokeDashoffset = offset.toFixed(2);
    scoreValueEl.textContent = String(score);

    miniRoofPtsEl.textContent = String(results.roofPoints);
    miniPaybackPtsEl.textContent = String(results.paybackPoints);
    miniOffsetPtsEl.textContent = String(results.offsetPoints);

    scoreBadgeEl.classList.remove("status-high", "status-medium", "status-low");

    if (results.hasInsufficientRoof) {
      scoreBadgeEl.textContent = "Insufficient Roof";
      scoreBadgeEl.classList.add("status-low");
      scoreRingProgress.style.stroke = "#ef4444";
      scoreRecommendationEl.textContent =
        "Not feasible as entered: your available roof space (" + Math.round(results.roofArea).toLocaleString("en-IN") +
        " sq. ft.) is below the ~100 sq. ft. minimum needed for a 1.0 kW system. Expand shade-free space or consult an installer about high-efficiency or elevated mounting.";
      return;
    }

    if (score >= 75) {
      scoreBadgeEl.textContent = "Highly Suitable";
      scoreBadgeEl.classList.add("status-high");
      scoreRingProgress.style.stroke = "#10b981";
    } else if (score >= 55) {
      scoreBadgeEl.textContent = "Suitable";
      scoreBadgeEl.classList.add("status-medium");
      scoreRingProgress.style.stroke = "#f59e0b";
    } else {
      scoreBadgeEl.textContent = "Less Suitable";
      scoreBadgeEl.classList.add("status-low");
      scoreRingProgress.style.stroke = "#ef4444";
    }

    if (score >= 75) {
      scoreRecommendationEl.textContent =
        "Strong match: a " + results.recommendedKw.toFixed(1) + " kW system offsets most of your bill and recovers its net cost in " +
        results.paybackYears.toFixed(1) + " years.";
    } else if (score >= 55) {
      scoreRecommendationEl.textContent =
        "Viable rooftop setup: adding more shadow-free terrace space or leveraging net metering can boost your monthly bill savings.";
    } else {
      scoreRecommendationEl.textContent =
        "Limited feasibility right now due to roof size constraints or lower tariff savings; compare the 1 kW starter tier below.";
    }
  }

  // Update the 6 editorial KPI metrics
  function updateKpiMetrics(results) {
    var roofWarningEl = document.getElementById("roof-insufficient-warning");
    if (roofWarningEl) {
      roofWarningEl.hidden = !results.hasInsufficientRoof;
      if (results.hasInsufficientRoof) {
        roofWarningEl.innerHTML =
          "<strong>Insufficient Roof Space:</strong> A standard minimum 1.0 kW solar system requires ~100 sq. ft. (at 100 sq. ft./kW), which exceeds your entered " +
          Math.round(results.roofArea).toLocaleString("en-IN") +
          " sq. ft. Cost and savings figures below reflect a 1.0 kW reference system only if additional shade-free space is available.";
      }
    }

    if (results.hasInsufficientRoof) {
      kpiCapacityEl.textContent = "Below 1.0 kW Min.";
      kpiCapacitySubEl.textContent =
        "Minimum 1.0 kW system needs ~100 sq. ft. (" + Math.round(results.roofArea).toLocaleString("en-IN") + " sq. ft. entered)";
    } else {
      kpiCapacityEl.textContent = results.recommendedKw.toFixed(1) + " kW";
      kpiCapacitySubEl.textContent = "Requires ~" + Math.round(results.requiredRoofArea).toLocaleString("en-IN") + " sq. ft. of roof space";
    }

    kpiSubsidyEl.textContent = formatRupees(results.subsidy);
    kpiNetCostEl.textContent = formatRupees(results.netInvestment);

    kpiSavingsEl.textContent = formatRupees(results.annualSavings) + "/yr";
    kpiSavingsMonthEl.textContent = "Approx. " + formatRupees(results.monthlySavings) + " / month";

    kpiPaybackEl.textContent = results.paybackYears.toFixed(1) + " Years";

    kpiGenerationEl.textContent = Math.round(results.annualGeneration).toLocaleString("en-IN") + " kWh/yr";
    kpiGenerationMonthEl.textContent = "~" + Math.round(results.monthlyGeneration).toLocaleString("en-IN") + " units / month";

    kpiCo2El.textContent = results.co2AvoidedTons.toFixed(2) + " Tons/yr";
    kpiTreesEl.textContent = "Equivalent to ~" + results.equivalentTrees.toLocaleString("en-IN") + " trees planted";
  }

  // Update the Benchmarks Table (1 kW, 2 kW, 3 kW) and highlight the closest tier
  function updateBenchmarksTable(results) {
    var tiers = [1, 2, 3];
    var i;

    for (i = 0; i < tiers.length; i++) {
      var kw = tiers[i];
      var gross = kw * COST_PER_KW;
      var sub = calculateSubsidy(kw);
      var net = Math.max(10000, gross - sub);
      var tierGen = kw * results.dailyGenPerKw * 365;
      var tierUsable = Math.min(tierGen, results.annualDemandUnits);
      var tierSavings = tierUsable * results.tariff;
      var tierPayback = net / tierSavings;

      var paybackCell = document.getElementById("tier-payback-" + kw);
      if (paybackCell) {
        paybackCell.textContent = tierPayback.toFixed(1) + " Years";
      }

      var rowEl = document.getElementById("tier-row-" + kw);
      if (rowEl) {
        rowEl.classList.remove("tier-recommended");
      }
    }

    var highlightedTier = 3;
    if (results.recommendedKw <= 1.25) {
      highlightedTier = 1;
    } else if (results.recommendedKw <= 2.25) {
      highlightedTier = 2;
    }

    var activeRow = document.getElementById("tier-row-" + highlightedTier);
    if (activeRow) {
      activeRow.classList.add("tier-recommended");
    }

    var benchmarkUserKw = document.getElementById("benchmark-user-kw");
    if (benchmarkUserKw) {
      benchmarkUserKw.textContent = results.hasInsufficientRoof
        ? "below 1.0 kW min."
        : results.recommendedKw.toFixed(1) + " kW";
    }
  }

  // Initialize or update both Chart.js visualizations
  function updateCharts(results) {
    if (typeof Chart === "undefined") {
      return;
    }

    var activeTheme = document.body.getAttribute("data-theme") || "light";
    var colors = getChartColors(activeTheme);

    // 1. Bar Chart comparing 1 kW, 2 kW, and 3 kW tiers
    if (tierBarChart === null) {
      var barCtx = document.getElementById("tier-bar-chart").getContext("2d");
      tierBarChart = new Chart(barCtx, {
        type: "bar",
        data: {
          labels: ["1 kW System", "2 kW System", "3 kW System"],
          datasets: [
            {
              label: "Gross Cost (\u20B9)",
              data: [58000, 116000, 174000],
              backgroundColor: "#78716c",
              borderRadius: 3
            },
            {
              label: "PM Surya Ghar Subsidy (\u20B9)",
              data: [30000, 60000, 78000],
              backgroundColor: "#22c55e",
              borderRadius: 3
            },
            {
              label: "Net Investment (\u20B9)",
              data: [28000, 56000, 96000],
              backgroundColor: "#ff8820",
              borderRadius: 3
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: "bottom",
              labels: { color: colors.textColor }
            }
          },
          scales: {
            x: {
              ticks: { color: colors.textColor },
              grid: { color: colors.gridColor }
            },
            y: {
              beginAtZero: true,
              ticks: {
                color: colors.textColor,
                callback: function (value) {
                  return "\u20B9" + (value / 1000) + "k";
                }
              },
              grid: { color: colors.gridColor }
            }
          }
        }
      });
    }

    // 2. Line Chart showing 25-year Cumulative Savings vs. Net Investment
    var yearLabels = [];
    var cumulativeSavingsSeries = [];
    var netInvestmentSeries = [];
    var year;
    for (year = 0; year <= 25; year++) {
      yearLabels.push("Yr " + year);
      cumulativeSavingsSeries.push(Math.round(year * results.annualSavings));
      netInvestmentSeries.push(Math.round(results.netInvestment));
    }

    if (paybackLineChart === null) {
      var lineCtx = document.getElementById("payback-line-chart").getContext("2d");
      paybackLineChart = new Chart(lineCtx, {
        type: "line",
        data: {
          labels: yearLabels,
          datasets: [
            {
              label: "Cumulative Savings (\u20B9)",
              data: cumulativeSavingsSeries,
              borderColor: "#ff8820",
              backgroundColor: "rgba(255, 136, 32, 0.16)",
              fill: true,
              tension: 0.2,
              pointRadius: 2
            },
            {
              label: "Net Investment (\u20B9)",
              data: netInvestmentSeries,
              borderColor: colors.netLineColor,
              borderDash: [6, 6],
              fill: false,
              pointRadius: 0
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: "bottom",
              labels: { color: colors.textColor }
            }
          },
          scales: {
            x: {
              ticks: { color: colors.textColor },
              grid: { color: colors.gridColor }
            },
            y: {
              beginAtZero: true,
              ticks: {
                color: colors.textColor,
                callback: function (value) {
                  if (value >= 100000) {
                    return "\u20B9" + (value / 100000).toFixed(1) + "L";
                  }
                  return "\u20B9" + (value / 1000) + "k";
                }
              },
              grid: { color: colors.gridColor }
            }
          }
        }
      });
    } else {
      paybackLineChart.data.datasets[0].data = cumulativeSavingsSeries;
      paybackLineChart.data.datasets[1].data = netInvestmentSeries;
      paybackLineChart.update();
    }
  }

  // Resize charts cleanly on view switch or viewport change
  function refreshCharts() {
    if (tierBarChart !== null) {
      tierBarChart.resize();
    }
    if (paybackLineChart !== null) {
      paybackLineChart.resize();
    }
  }

  // Plug current user inputs and outputs into the visual methodology live math strips
  function updateLiveMethodology(r) {
    liveStep1El.innerHTML =
      "Monthly Units = " + formatRupees(r.bill) + " &divide; \u20B9" + r.tariff.toFixed(2) +
      " = <strong>" + r.monthlyUnits.toFixed(1) + " kWh/mo</strong><br>" +
      "Daily Units = " + r.monthlyUnits.toFixed(1) + " &divide; 30 = <strong>" +
      r.dailyUnits.toFixed(2) + " kWh/day</strong>";

    liveStep2El.innerHTML =
      "Daily Gen/kW = " + r.irradiance.toFixed(1) + " &times; 0.80 = <strong>" +
      r.dailyGenPerKw.toFixed(2) + " kWh/day</strong><br>" +
      "Capacity Needed = " + r.dailyUnits.toFixed(2) + " &divide; " + r.dailyGenPerKw.toFixed(2) +
      " = <strong>" + r.capacityNeeded.toFixed(2) + " kW</strong> &bull; Max Roof Capacity = " +
      Math.round(r.roofArea).toLocaleString("en-IN") + " &divide; 100 = <strong>" + r.maxRoofCapacity.toFixed(2) + " kW</strong><br>" +
      (r.hasInsufficientRoof
        ? "Status = <strong>Insufficient Roof Space</strong> (&lt; 100 sq. ft. required for 1.0 kW minimum; 1.0 kW shown as reference only)"
        : "Recommended Capacity = <strong>" + r.recommendedKw.toFixed(1) + " kW</strong> (" +
          Math.round(r.requiredRoofArea).toLocaleString("en-IN") + " sq. ft. usable roof)");

    liveStep3El.innerHTML =
      "Annual Gen = " + r.recommendedKw.toFixed(1) + " &times; " + r.dailyGenPerKw.toFixed(2) +
      " &times; 365 = <strong>" + Math.round(r.annualGeneration).toLocaleString("en-IN") + " kWh/yr</strong><br>" +
      "Annual Demand = " + r.monthlyUnits.toFixed(1) + " &times; 12 = " +
      Math.round(r.annualDemandUnits).toLocaleString("en-IN") + " kWh/yr<br>" +
      "Annual Savings = " + Math.round(r.usableAnnualUnits).toLocaleString("en-IN") +
      " &times; \u20B9" + r.tariff.toFixed(2) + " = <strong>" + formatRupees(r.annualSavings) + "/yr</strong>";

    liveStep4El.innerHTML =
      "Gross Cost = " + r.recommendedKw.toFixed(1) + " &times; \u20B958,000 = <strong>" +
      formatRupees(r.grossCost) + "</strong> &bull; PM Surya Ghar Subsidy = <strong>" +
      formatRupees(r.subsidy) + "</strong><br>" +
      "Net Investment = max(\u20B910,000, " + formatRupees(r.grossCost) + " &minus; " +
      formatRupees(r.subsidy) + ") = <strong>" + formatRupees(r.netInvestment) + "</strong><br>" +
      "Payback Period = " + formatRupees(r.netInvestment) + " &divide; " +
      formatRupees(r.annualSavings) + " = <strong>" + r.paybackYears.toFixed(2) + " Years</strong>";

    liveStep5El.innerHTML =
      "CO&#8322; Avoided = (" + Math.round(r.annualGeneration).toLocaleString("en-IN") +
      " &times; 0.82) &divide; 1000 = <strong>" + r.co2AvoidedTons.toFixed(2) + " Tons/yr</strong><br>" +
      "Tree Equivalent (~45 trees/ton) = <strong>" +
      r.equivalentTrees.toLocaleString("en-IN") + " mature trees</strong>";

    liveStep6El.innerHTML =
      "Roof Adequacy: <strong>" + r.roofPoints + " / 35 pts</strong> &nbsp;|&nbsp; " +
      "Payback Feasibility: <strong>" + r.paybackPoints + " / 35 pts</strong> &nbsp;|&nbsp; " +
      "Bill Offset Potential: <strong>" + r.offsetPoints + " / 30 pts</strong> &nbsp;|&nbsp; " +
      "Final Suitability Score" +
      (r.hasInsufficientRoof ? " (capped &lt; 50 due to &lt; 100 sq. ft. roof)" : " (clamped 30&ndash;98)") +
      ": <strong>" + r.finalScore + " / 100</strong>";
  }

  // Update architectural measurement graphics & dynamic SVG rooftop blueprint
  function updateArchitecturalVisuals(r) {
    // Roof utilization bar
    var rawUtilPct = r.roofArea > 0 ? (r.requiredRoofArea / r.roofArea) * 100 : 100;
    var clampedUtilPct = clampNumber(rawUtilPct, 0, 100);
    var roofUtilBar = document.getElementById("roof-util-bar");
    var roofUtilPctText = document.getElementById("roof-util-pct-text");
    var bpUtilLabel = document.getElementById("bp-utilization-label");
    if (roofUtilBar) {
      roofUtilBar.style.width = clampedUtilPct.toFixed(1) + "%";
    }
    if (roofUtilPctText) {
      roofUtilPctText.textContent = rawUtilPct > 100 ? "100%+ (Tight)" : Math.round(rawUtilPct) + "%";
    }
    if (bpUtilLabel) {
      bpUtilLabel.textContent = r.hasInsufficientRoof
        ? "Insufficient (needs 100 sq. ft.)"
        : (rawUtilPct > 100
          ? "Needs ~" + Math.round(r.requiredRoofArea).toLocaleString("en-IN") + " sq. ft."
          : Math.round(rawUtilPct) + "% of space used");
    }

    // Gross Cost split ruler (Subsidy vs Net Investment)
    var splitTotal = r.subsidy + r.netInvestment;
    var subPct = splitTotal > 0 ? (r.subsidy / splitTotal) * 100 : 0;
    var netPct = 100 - subPct;
    var rulerSubBar = document.getElementById("ruler-subsidy-bar");
    var rulerNetBar = document.getElementById("ruler-net-bar");
    var rulerGrossLabel = document.getElementById("ruler-gross-label");
    var rulerSubPct = document.getElementById("ruler-subsidy-pct");
    var rulerNetPct = document.getElementById("ruler-net-pct");
    if (rulerSubBar) {
      rulerSubBar.style.width = subPct.toFixed(1) + "%";
    }
    if (rulerNetBar) {
      rulerNetBar.style.width = netPct.toFixed(1) + "%";
    }
    if (rulerGrossLabel) {
      rulerGrossLabel.textContent = formatRupees(r.grossCost);
    }
    if (rulerSubPct) {
      rulerSubPct.textContent = "Subsidy " + Math.round(subPct) + "%";
    }
    if (rulerNetPct) {
      rulerNetPct.textContent = "Your cost " + Math.round(netPct) + "%";
    }

    // Bill offset mini-scale
    var offsetPct = r.annualDemandUnits > 0
      ? clampNumber((r.usableAnnualUnits / r.annualDemandUnits) * 100, 0, 100)
      : 0;
    var billOffsetBar = document.getElementById("bill-offset-bar");
    var billOffsetLabel = document.getElementById("bill-offset-label");
    if (billOffsetBar) {
      billOffsetBar.style.width = offsetPct.toFixed(1) + "%";
    }
    if (billOffsetLabel) {
      billOffsetLabel.textContent = "Covers ~" + Math.round(offsetPct) + "% of annual usage";
    }

    // 25-year payback horizon marker
    var paybackPct = clampNumber((r.paybackYears / 25) * 100, 2, 98);
    var paybackMarker = document.getElementById("payback-marker");
    var paybackMarkerLabel = document.getElementById("payback-marker-label");
    if (paybackMarker) {
      paybackMarker.style.left = paybackPct.toFixed(1) + "%";
    }
    if (paybackMarkerLabel) {
      paybackMarkerLabel.textContent = "Yr " + r.paybackYears.toFixed(1);
    }

    // Simplified illustrative rooftop panel diagram
    var bpDimW = document.getElementById("bp-roof-dim-w");
    var bpAreaLabel = document.getElementById("bp-roof-area-label");
    var bpArrayLabel = document.getElementById("bp-array-label");
    var bpPanelsGroup = document.getElementById("bp-panels-group");

    var sideFt = Math.sqrt(r.roofArea);
    var moduleCount = Math.max(2, Math.round(r.recommendedKw * 2));

    if (bpDimW) {
      bpDimW.textContent = "Available Roof Space (~" + sideFt.toFixed(1) + " ft \u00D7 " + sideFt.toFixed(1) + " ft)";
    }
    if (bpAreaLabel) {
      bpAreaLabel.textContent = "Available Roof Space: " + Math.round(r.roofArea).toLocaleString("en-IN") + " sq. ft.";
    }
    if (bpArrayLabel) {
      bpArrayLabel.textContent = r.hasInsufficientRoof
        ? "1.0 kW min. (est. 2 panels) needs ~100 sq. ft. — exceeds " + Math.round(r.roofArea).toLocaleString("en-IN") + " sq. ft."
        : "Recommended System Size: " + r.recommendedKw.toFixed(1) + " kW (est. " + moduleCount + " panels)";
    }

    if (bpPanelsGroup) {
      var svgNs = "http://www.w3.org/2000/svg";
      while (bpPanelsGroup.firstChild) {
        bpPanelsGroup.removeChild(bpPanelsGroup.firstChild);
      }

      var innerX = 44;
      var innerY = 42;
      var innerW = 252;
      var innerH = 102;
      var cols = Math.min(8, Math.max(2, Math.ceil(Math.sqrt(moduleCount * 1.8))));
      var rows = Math.ceil(moduleCount / cols);
      var gap = 4;
      var areaScale = Math.sqrt(clampNumber(r.requiredRoofArea / Math.max(100, r.roofArea), 0.22, 1));
      var usableW = innerW * areaScale;
      var usableH = innerH * areaScale;
      var startX = innerX + (innerW - usableW) / 2;
      var startY = innerY + (innerH - usableH) / 2;
      var cellW = Math.max(8, (usableW - gap * (cols - 1)) / cols);
      var cellH = Math.max(6, (usableH - gap * (rows - 1)) / rows);

      var idx;
      for (idx = 0; idx < moduleCount; idx++) {
        var rowIdx = Math.floor(idx / cols);
        var colIdx = idx % cols;
        var px = startX + colIdx * (cellW + gap);
        var py = startY + rowIdx * (cellH + gap);

        var rect = document.createElementNS(svgNs, "rect");
        rect.setAttribute("x", px.toFixed(1));
        rect.setAttribute("y", py.toFixed(1));
        rect.setAttribute("width", cellW.toFixed(1));
        rect.setAttribute("height", cellH.toFixed(1));
        rect.setAttribute("rx", "1.5");
        rect.setAttribute("class", "bp-pv-module");
        bpPanelsGroup.appendChild(rect);

        var midLine = document.createElementNS(svgNs, "line");
        midLine.setAttribute("x1", (px + cellW / 2).toFixed(1));
        midLine.setAttribute("y1", py.toFixed(1));
        midLine.setAttribute("x2", (px + cellW / 2).toFixed(1));
        midLine.setAttribute("y2", (py + cellH).toFixed(1));
        midLine.setAttribute("class", "bp-pv-gridline");
        bpPanelsGroup.appendChild(midLine);
      }
    }
  }

  // Read inputs, calculate results, and refresh the entire dashboard
  function runDashboardUpdate() {
    var billVal = clampNumber(parseFloat(billNumberInput.value), 500, 25000);
    var roofVal = clampNumber(parseFloat(roofNumberInput.value), 50, 2000);
    var tariffVal = parseFloat(tariffSelect.value);
    var irradianceVal = parseFloat(irradianceSelect.value);

    var results = computeSolarResults(billVal, roofVal, tariffVal, irradianceVal);

    updateScoreHero(results);
    updateKpiMetrics(results);
    updateBenchmarksTable(results);
    updateCharts(results);
    updateLiveMethodology(results);
    updateArchitecturalVisuals(results);
  }

  // Show inline validation message for empty or out-of-range numeric inputs
  function setFieldValidation(msgEl, inputEl, message) {
    if (inputEl) {
      if (message) {
        inputEl.setAttribute("aria-invalid", "true");
      } else {
        inputEl.removeAttribute("aria-invalid");
      }
    }
    if (!msgEl) return;
    if (message) {
      msgEl.textContent = message;
      msgEl.hidden = false;
    } else {
      msgEl.textContent = "";
      msgEl.hidden = true;
    }
  }

  function validateNumericInput(rawValue, minVal, maxVal, msgEl, inputEl, minLabel, maxLabel) {
    var trimmed = String(rawValue || "").trim();
    if (!trimmed) {
      setFieldValidation(msgEl, inputEl, "Enter a value between " + minLabel + " and " + maxLabel + ". Using " + minLabel + " for calculation.");
      return;
    }
    var parsed = parseFloat(trimmed);
    if (isNaN(parsed)) {
      setFieldValidation(msgEl, inputEl, "Please enter a valid number between " + minLabel + " and " + maxLabel + ".");
      return;
    }
    if (parsed < minVal) {
      setFieldValidation(msgEl, inputEl, "Minimum supported value is " + minLabel + ". Adjusted in estimates.");
      return;
    }
    if (parsed > maxVal) {
      setFieldValidation(msgEl, inputEl, "Maximum supported value is " + maxLabel + ". Adjusted in estimates.");
      return;
    }
    setFieldValidation(msgEl, inputEl, "");
  }

  // Bind synchronized number + slider input pairs
  function setupInputListeners() {
    billSliderInput.addEventListener("input", function () {
      billNumberInput.value = billSliderInput.value;
      setFieldValidation(billValidationMsgEl, billNumberInput, "");
      runDashboardUpdate();
    });

    billNumberInput.addEventListener("input", function () {
      validateNumericInput(billNumberInput.value, 500, 25000, billValidationMsgEl, billNumberInput, "\u20B9500", "\u20B925,000");
      var parsed = parseFloat(billNumberInput.value);
      if (!isNaN(parsed)) {
        billSliderInput.value = clampNumber(parsed, 500, 25000);
      }
      runDashboardUpdate();
    });

    billNumberInput.addEventListener("change", function () {
      var clamped = clampNumber(parseFloat(billNumberInput.value), 500, 25000);
      billNumberInput.value = String(clamped);
      billSliderInput.value = String(clamped);
      setFieldValidation(billValidationMsgEl, billNumberInput, "");
      runDashboardUpdate();
    });

    roofSliderInput.addEventListener("input", function () {
      roofNumberInput.value = roofSliderInput.value;
      setFieldValidation(roofValidationMsgEl, roofNumberInput, "");
      runDashboardUpdate();
    });

    roofNumberInput.addEventListener("input", function () {
      validateNumericInput(roofNumberInput.value, 50, 2000, roofValidationMsgEl, roofNumberInput, "50 sq. ft.", "2,000 sq. ft.");
      var parsed = parseFloat(roofNumberInput.value);
      if (!isNaN(parsed)) {
        roofSliderInput.value = clampNumber(parsed, 50, 2000);
      }
      runDashboardUpdate();
    });

    roofNumberInput.addEventListener("change", function () {
      var clamped = clampNumber(parseFloat(roofNumberInput.value), 50, 2000);
      roofNumberInput.value = String(clamped);
      roofSliderInput.value = String(clamped);
      setFieldValidation(roofValidationMsgEl, roofNumberInput, "");
      runDashboardUpdate();
    });

    tariffSelect.addEventListener("change", runDashboardUpdate);
    irradianceSelect.addEventListener("change", runDashboardUpdate);

    if (resetCalculatorBtn) {
      resetCalculatorBtn.addEventListener("click", function () {
        billNumberInput.value = "3000";
        billSliderInput.value = "3000";
        roofNumberInput.value = "300";
        roofSliderInput.value = "300";
        tariffSelect.value = "7.5";
        irradianceSelect.value = "4.6";
        setFieldValidation(billValidationMsgEl, billNumberInput, "");
        setFieldValidation(roofValidationMsgEl, roofNumberInput, "");
        runDashboardUpdate();
      });
    }
  }

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", toggleTheme);
  }

  window.addEventListener("resize", refreshCharts);

  // Expose chart refresh & calculation engine helper for testing and view transition
  window.solarDashboard = {
    refreshCharts: refreshCharts,
    computeSolarResults: computeSolarResults
  };

  // Initialize theme and dashboard on load
  initializeTheme();
  setupInputListeners();
  runDashboardUpdate();
})();
