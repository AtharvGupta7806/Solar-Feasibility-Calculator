"use strict";

var assert = require("assert");
var fs = require("fs");
var path = require("path");
var vm = require("vm");

var ROOT = path.resolve(__dirname, "..");
var html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
var calculatorSrc = fs.readFileSync(path.join(ROOT, "calculator.js"), "utf8");
var welcomeSrc = fs.readFileSync(path.join(ROOT, "welcome.js"), "utf8");

function makeMockElement(id) {
  var attrs = {};
  var listeners = {};
  var classes = new Set();
  return {
    id: id || "",
    value: id === "bill-number" || id === "bill-slider" ? "3000"
      : id === "roof-number" || id === "roof-slider" ? "300"
      : id === "tariff-select" ? "7.5"
      : id === "irradiance-select" ? "4.6"
      : "",
    innerHTML: "",
    textContent: "",
    hidden: true,
    className: "",
    style: {},
    classList: {
      add: function () {
        for (var i = 0; i < arguments.length; i++) classes.add(arguments[i]);
      },
      remove: function () {
        for (var i = 0; i < arguments.length; i++) classes.delete(arguments[i]);
      },
      toggle: function (c) {
        if (classes.has(c)) { classes.delete(c); return false; }
        classes.add(c); return true;
      },
      contains: function (c) { return classes.has(c); }
    },
    children: [],
    firstChild: null,
    appendChild: function (child) { this.children.push(child); return child; },
    removeChild: function () {},
    setAttribute: function (k, v) { attrs[k] = String(v); },
    getAttribute: function (k) { return attrs[k] !== undefined ? attrs[k] : null; },
    removeAttribute: function (k) { delete attrs[k]; },
    addEventListener: function (ev, fn) {
      if (!listeners[ev]) listeners[ev] = [];
      listeners[ev].push(fn);
    },
    trigger: function (ev) {
      (listeners[ev] || []).forEach(function (fn) { fn({ target: this }); }.bind(this));
    },
    querySelectorAll: function () { return []; },
    getBoundingClientRect: function () { return { left: 0, top: 0, width: 100, height: 36 }; },
    getContext: function () { return {}; }
  };
}

function loadCalculatorSandbox() {
  var elements = {};
  function getEl(id) {
    if (!elements[id]) elements[id] = makeMockElement(id);
    return elements[id];
  }

  var bodyAttrs = { "data-theme": "dark" };
  var mockDocument = {
    body: {
      setAttribute: function (k, v) { bodyAttrs[k] = String(v); },
      getAttribute: function (k) { return bodyAttrs[k]; },
      appendChild: function () {}
    },
    getElementById: getEl,
    createElement: function (tag) { return makeMockElement(tag); },
    createElementNS: function (ns, tag) { return makeMockElement(tag); },
    querySelectorAll: function () { return []; },
    addEventListener: function () {},
    readyState: "complete"
  };

  function MockChart() {
    this.data = { datasets: [{ data: [] }, { data: [] }] };
    this.options = {
      scales: {
        x: { ticks: { color: "" }, grid: { color: "" }, title: { color: "" } },
        y: { ticks: { color: "" }, grid: { color: "" }, title: { color: "" } }
      },
      plugins: { legend: { labels: { color: "" } } }
    };
    this.update = function () {};
    this.resize = function () {};
  }

  var sandbox = {
    window: null,
    document: mockDocument,
    Chart: MockChart,
    console: console,
    Math: Math,
    parseFloat: parseFloat,
    isNaN: isNaN,
    String: String,
    Number: Number
  };
  sandbox.window = sandbox;
  sandbox.localStorage = { getItem: function () { return null; }, setItem: function () {} };
  sandbox.addEventListener = function () {};
  sandbox.matchMedia = function () { return { matches: false }; };

  vm.runInNewContext(calculatorSrc, sandbox, { filename: "calculator.js" });
  return { sandbox: sandbox, elements: elements };
}

// ---------------------------------------------------------------------------
// 1. Calculation Parity Tests (Exact Baseline Values Preserved)
// ---------------------------------------------------------------------------
var env = loadCalculatorSandbox();
var compute = env.sandbox.solarDashboard.computeSolarResults;
assert.strictEqual(typeof compute, "function", "computeSolarResults must be exposed");

var baselineCases = [
  {
    name: "min_insufficient",
    args: [500, 50, 8.5, 4.2],
    expected: {
      recommendedKw: 1,
      hasInsufficientRoof: true,
      grossCost: 58000,
      subsidy: 30000,
      netInvestment: 28000,
      annualSavings: 6000,
      paybackYears: 4.666666666666667,
      annualGeneration: 1226.4,
      co2AvoidedTons: 1.005648,
      equivalentTrees: 45,
      finalScore: 40
    }
  },
  {
    name: "boundary_99",
    args: [3000, 99, 7.5, 4.6],
    expected: {
      recommendedKw: 1,
      hasInsufficientRoof: true,
      grossCost: 58000,
      subsidy: 30000,
      netInvestment: 28000,
      annualSavings: 10074,
      paybackYears: 2.779432201707366,
      annualGeneration: 1343.2,
      co2AvoidedTons: 1.101424,
      equivalentTrees: 50,
      finalScore: 35
    }
  },
  {
    name: "boundary_100",
    args: [3000, 100, 7.5, 4.6],
    expected: {
      recommendedKw: 1,
      hasInsufficientRoof: false,
      grossCost: 58000,
      subsidy: 30000,
      netInvestment: 28000,
      annualSavings: 10074,
      paybackYears: 2.779432201707366,
      annualGeneration: 1343.2,
      co2AvoidedTons: 1.101424,
      equivalentTrees: 50,
      finalScore: 53
    }
  },
  {
    name: "default_300",
    args: [3000, 300, 7.5, 4.6],
    expected: {
      recommendedKw: 3,
      hasInsufficientRoof: false,
      grossCost: 174000,
      subsidy: 78000,
      netInvestment: 96000,
      annualSavings: 30222,
      paybackYears: 3.1764939448084175,
      annualGeneration: 4029.6,
      co2AvoidedTons: 3.304272,
      equivalentTrees: 149,
      finalScore: 88
    }
  },
  {
    name: "mid_600",
    args: [6000, 600, 7.5, 4.6],
    expected: {
      recommendedKw: 6,
      hasInsufficientRoof: false,
      grossCost: 348000,
      subsidy: 78000,
      netInvestment: 270000,
      annualSavings: 60444,
      paybackYears: 4.466944609886838,
      annualGeneration: 8059.2,
      co2AvoidedTons: 6.608544,
      equivalentTrees: 297,
      finalScore: 84
    }
  },
  {
    name: "high_tariff",
    args: [6000, 600, 8.5, 5.2],
    expected: {
      recommendedKw: 5.5,
      hasInsufficientRoof: false,
      grossCost: 319000,
      subsidy: 78000,
      netInvestment: 241000,
      annualSavings: 70985.2,
      paybackYears: 3.395073902729019,
      annualGeneration: 8351.2,
      co2AvoidedTons: 6.847984,
      equivalentTrees: 308,
      finalScore: 98
    }
  },
  {
    name: "max_2000",
    args: [25000, 2000, 5.5, 5.2],
    expected: {
      recommendedKw: 20,
      hasInsufficientRoof: false,
      grossCost: 1160000,
      subsidy: 78000,
      netInvestment: 1082000,
      annualSavings: 167024,
      paybackYears: 6.478110930165725,
      annualGeneration: 30368,
      co2AvoidedTons: 24.90176,
      equivalentTrees: 1121,
      finalScore: 59
    }
  }
];

baselineCases.forEach(function (tc) {
  var actual = compute.apply(null, tc.args);
  Object.keys(tc.expected).forEach(function (key) {
    if (typeof tc.expected[key] === "number") {
      assert(
        Math.abs(actual[key] - tc.expected[key]) < 1e-9,
        tc.name + " -> " + key + " mismatch: expected " + tc.expected[key] + ", got " + actual[key]
      );
    } else {
      assert.strictEqual(actual[key], tc.expected[key], tc.name + " -> " + key);
    }
  });
});

// ---------------------------------------------------------------------------
// 2. UI Input Clamping, Validation & Reset Defaults Flow
// ---------------------------------------------------------------------------
var billInput = env.elements["bill-number"];
var roofInput = env.elements["roof-number"];
var billMsg = env.elements["bill-validation-msg"];
var roofMsg = env.elements["roof-validation-msg"];
var resetBtn = env.elements["reset-calculator-btn"];

// Invalid negative / empty input shows validation message & safely clamps DOM output
billInput.value = "-500";
billInput.trigger("input");
assert.strictEqual(billMsg.hidden, false, "Out-of-range bill should surface inline validation hint");
assert.strictEqual(billInput.getAttribute("aria-invalid"), "true");
assert(env.elements["kpi-capacity"].textContent.indexOf("kW") !== -1);

// Change event clamps input field back to 500 and clears warning
billInput.trigger("change");
assert.strictEqual(billInput.value, "500");
assert.strictEqual(billMsg.hidden, true);

// Roof below 100 triggers warning banner + Insufficient Roof score badge
roofInput.value = "99";
roofInput.trigger("input");
assert.strictEqual(env.elements["roof-insufficient-warning"].hidden, false);
assert.strictEqual(env.elements["score-badge"].textContent, "Insufficient Roof");

// Out-of-range roof shows inline hint and change event clamps
roofInput.value = "9999";
roofInput.trigger("input");
assert.strictEqual(roofMsg.hidden, false);
roofInput.trigger("change");
assert.strictEqual(roofInput.value, "2000");
assert.strictEqual(roofMsg.hidden, true);

// Reset button restores defaults cleanly
resetBtn.trigger("click");
assert.strictEqual(billInput.value, "3000");
assert.strictEqual(roofInput.value, "300");
assert.strictEqual(env.elements["tariff-select"].value, "7.5");
assert.strictEqual(env.elements["irradiance-select"].value, "4.6");
assert.strictEqual(env.elements["kpi-capacity"].textContent, "3.0 kW");
assert.strictEqual(env.elements["score-badge"].textContent, "Highly Suitable");

// ---------------------------------------------------------------------------
// 3. HTML <-> JS Selector & Local Asset Integrity
// ---------------------------------------------------------------------------
var idRegex = /document\.getElementById\("([^"]+)"\)/g;
var missingIds = [];
var match;
[calculatorSrc, welcomeSrc].forEach(function (src) {
  while ((match = idRegex.exec(src)) !== null) {
    var idName = match[1];
    if (html.indexOf('id="' + idName + '"') === -1) {
      missingIds.push(idName);
    }
  }
});
assert.strictEqual(missingIds.length, 0, "Missing DOM IDs referenced by JS: " + missingIds.join(", "));

var assetRegex = /(?:src|href)="([^"]+)"/g;
var missingAssets = [];
while ((match = assetRegex.exec(html)) !== null) {
  var target = match[1];
  if (target.indexOf("http") === 0 || target.indexOf("#") === 0) continue;
  if (!fs.existsSync(path.join(ROOT, target))) {
    missingAssets.push(target);
  }
}
assert.strictEqual(missingAssets.length, 0, "Missing local asset files: " + missingAssets.join(", "));

// ---------------------------------------------------------------------------
// 4. External Reference Link Attributes
// ---------------------------------------------------------------------------
var anchorRegex = /<a\s+([^>]*href="https?:\/\/[^"]+"[^>]*)>/gi;
var externalLinkCount = 0;
while ((match = anchorRegex.exec(html)) !== null) {
  externalLinkCount += 1;
  var attrsStr = match[1];
  assert(/target="_blank"/i.test(attrsStr), "External link missing target=_blank: " + attrsStr);
  assert(/rel="[^"]*noopener[^"]*"/i.test(attrsStr), "External link missing rel=noopener: " + attrsStr);
}
assert(externalLinkCount >= 10, "Expected all reference portals and DOIs (>= 10 links), found " + externalLinkCount);

console.log("PASS: All " + baselineCases.length + " calculation parity scenarios, UI clamping/reset checks, DOM ID bindings, local assets, and " + externalLinkCount + " external reference links verified.");
