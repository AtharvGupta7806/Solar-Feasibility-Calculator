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
  var roofNumberInput = document.getElementById("roof-number");
  var roofSliderInput = document.getElementById("roof-slider");
  var tariffSelect = document.getElementById("tariff-select");
  var irradianceSelect = document.getElementById("irradiance-select");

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

    if (safeTheme === "dark") {
      themeIconEl.innerHTML = "&#9728;"; // Sun icon to switch back to Light
      themeLabelEl.textContent = "Light";
    } else {
      themeIconEl.innerHTML = "&#9790;"; // Moon icon to switch to Dark
      themeLabelEl.textContent = "Dark";
    }

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, safeTheme);
    } catch (err) {
      // Ignore storage errors if blocked by browser privacy mode
    }

    updateChartThemeColors(safeTheme);
  }

  // Load saved Light/Dark preference on startup
  function initializeTheme() {
    var savedTheme = "light";
    try {
      var stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === "dark" || stored === "light") {
        savedTheme = stored;
      }
    } catch (err) {
      savedTheme = "light";
    }
    applyTheme(savedTheme);
  }

  // Toggle between Light and Dark mode
  function toggleTheme() {
    var current = document.body.getAttribute("data-theme");
    if (current === "dark") {
      applyTheme("light");
    } else {
      applyTheme("dark");
    }
  }

  // Get Chart.js label/grid colors for the active theme
  function getChartColors(themeName) {
    if (themeName === "dark") {
      return {
        textColor: "#cbd5e1",
        gridColor: "rgba(148, 163, 184, 0.14)"
      };
    }
    return {
      textColor: "#475569",
      gridColor: "rgba(15, 23, 42, 0.08)"
    };
  }

  // Update Chart.js options when theme changes
  function updateChartThemeColors(themeName) {
    var colors = getChartColors(themeName);
    var charts = [tierBarChart, paybackLineChart];
    var i;

    for (i = 0; i < charts.length; i++) {
      var chart = charts[i];
      if (chart !== null) {
        chart.options.plugins.legend.labels.color = colors.textColor;
        chart.options.scales.x.ticks.color = colors.textColor;
        chart.options.scales.y.ticks.color = colors.textColor;
        chart.options.scales.x.grid.color = colors.gridColor;
        chart.options.scales.y.grid.color = colors.gridColor;
        chart.update();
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

    if (results.roofArea < 100) {
      scoreRecommendationEl.textContent =
        "Your usable roof area is under 100 sq. ft. (minimum for 1 kW); consider high-efficiency modules or elevated mounting.";
    } else if (score >= 75) {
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
    kpiCapacityEl.textContent = results.recommendedKw.toFixed(1) + " kW";
    kpiCapacitySubEl.textContent = "Requires ~" + Math.round(results.requiredRoofArea) + " sq. ft. roof space";

    kpiSubsidyEl.textContent = formatRupees(results.subsidy);
    kpiNetCostEl.textContent = "Net Investment: " + formatRupees(results.netInvestment);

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
              backgroundColor: "#94a3b8",
              borderRadius: 6
            },
            {
              label: "PM Surya Ghar Subsidy (\u20B9)",
              data: [30000, 60000, 78000],
              backgroundColor: "#10b981",
              borderRadius: 6
            },
            {
              label: "Net Investment (\u20B9)",
              data: [28000, 56000, 96000],
              backgroundColor: "#0284c7",
              borderRadius: 6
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
              borderColor: "#10b981",
              backgroundColor: "rgba(16, 185, 129, 0.14)",
              fill: true,
              tension: 0.2,
              pointRadius: 2
            },
            {
              label: "Net Investment (\u20B9)",
              data: netInvestmentSeries,
              borderColor: "#ef4444",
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
      r.roofArea + " &divide; 100 = <strong>" + r.maxRoofCapacity.toFixed(2) + " kW</strong><br>" +
      "Recommended Capacity = <strong>" + r.recommendedKw.toFixed(1) + " kW</strong> (" +
      Math.round(r.requiredRoofArea) + " sq. ft.)";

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
      "Final Suitability Score (clamped 30&ndash;98): <strong>" + r.finalScore + " / 100</strong>";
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
  }

  // Bind synchronized number + slider input pairs
  function setupInputListeners() {
    billSliderInput.addEventListener("input", function () {
      billNumberInput.value = billSliderInput.value;
      runDashboardUpdate();
    });

    billNumberInput.addEventListener("input", function () {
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
      runDashboardUpdate();
    });

    roofSliderInput.addEventListener("input", function () {
      roofNumberInput.value = roofSliderInput.value;
      runDashboardUpdate();
    });

    roofNumberInput.addEventListener("input", function () {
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
      runDashboardUpdate();
    });

    tariffSelect.addEventListener("change", runDashboardUpdate);
    irradianceSelect.addEventListener("change", runDashboardUpdate);
  }

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", toggleTheme);
  }

  window.addEventListener("resize", refreshCharts);

  // Expose chart refresh helper for welcome.js view transition
  window.solarDashboard = {
    refreshCharts: refreshCharts
  };

  // Initialize theme and dashboard on load
  initializeTheme();
  setupInputListeners();
  runDashboardUpdate();
})();
