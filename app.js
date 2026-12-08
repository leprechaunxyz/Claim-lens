const API_URL = "https://claimlens-api.leprechaunxyz.workers.dev/v1/claims/verify";
const form = document.querySelector("#claim-form");
const metric = document.querySelector("#metric");
const asset = document.querySelector("#asset");
const comparisonField = document.querySelector("#comparison-field");
const comparisonAsset = document.querySelector("#comparisonAsset");
const claimedLabel = document.querySelector("#claimed-label");
const resultSection = document.querySelector("#result-section");
const verifyButton = document.querySelector("#verify-button");
const resultContent = document.querySelector("#result-content");
const resultError = document.querySelector("#result-error");
const verdictBadge = document.querySelector("#verdict-badge");

const day = 86400000;
const today = new Date();
const yesterday = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - day);
const weekAgo = new Date(yesterday.getTime() - 6 * day);
const isoDate = (date) => date.toISOString().slice(0, 10);
document.querySelector("#from").value = isoDate(weekAgo);
document.querySelector("#to").value = isoDate(yesterday);

const labels = {
  price_return: "Claimed return (%)",
  volume_change: "Claimed volume change (%)",
  relative_return: "Claimed outperformance (percentage points)"
};

metric.addEventListener("change", () => {
  const relative = metric.value === "relative_return";
  comparisonField.hidden = !relative;
  comparisonAsset.required = relative;
  claimedLabel.textContent = labels[metric.value];
  if (metric.value === "volume_change") document.querySelector("#claimedValue").value = 100;
  if (metric.value === "price_return") document.querySelector("#claimedValue").value = 20;
  if (metric.value === "relative_return") document.querySelector("#claimedValue").value = 5;
});

document.querySelectorAll(".asset-chip").forEach((button) => {
  button.addEventListener("click", () => { asset.value = button.dataset.mint; asset.focus(); });
});

function formatNumber(value, digits = 4) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value);
}
function prettyDate(value) {
  if (!value) return "Not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
}
function setText(id, value) {
  document.getElementById(id).textContent = value ?? "—";
}
function showError(message) {
  resultContent.hidden = true;
  resultError.hidden = false;
  resultError.textContent = message;
  verdictBadge.textContent = "REQUEST ERROR";
  verdictBadge.className = "verdict-badge unverifiable";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  resultSection.hidden = false;
  resultSection.scrollIntoView({ behavior: "smooth", block: "start" });
  resultError.hidden = true;
  resultContent.hidden = true;
  verdictBadge.textContent = "CHECKING";
  verdictBadge.className = "verdict-badge";
  verifyButton.disabled = true;
  verifyButton.querySelector("span:first-child").textContent = "Checking data…";

  const body = {
    metric: metric.value,
    asset: { network: "solana", address: asset.value.trim() },
    from: document.querySelector("#from").value,
    to: document.querySelector("#to").value,
    claimedValue: Number(document.querySelector("#claimedValue").value),
    operator: document.querySelector("#operator").value,
    tolerance: Number(document.querySelector("#tolerance").value)
  };
  if (metric.value === "relative_return") body.comparisonAsset = { network: "solana", address: comparisonAsset.value.trim() };

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "The verification request failed.");
    renderResult(result, body);
  } catch (error) {
    showError(error.message || "Unable to reach ClaimLens. Check your connection and try again.");
  } finally {
    verifyButton.disabled = false;
    verifyButton.querySelector("span:first-child").textContent = "Verify claim";
  }
});

function renderResult(result, claim) {
  resultError.hidden = true;
  resultContent.hidden = false;
  const verdict = result.verdict || "UNVERIFIABLE";
  verdictBadge.textContent = verdict.replaceAll("_", " ");
  verdictBadge.className = "verdict-badge " + verdict.toLowerCase().replaceAll("_", "-");

  const suffix = result.unit === "percentage points" ? " pp" : "%";
  setText("observed-value", result.observedValue === undefined ? "—" : (result.observedValue > 0 ? "+" : "") + formatNumber(result.observedValue) + suffix);
  setText("observed-unit", result.unit || "No numeric result");
  setText("result-reason", result.reason || "No explanation was returned.");
  setText("result-claim", claim.metric.replaceAll("_", " ") + " · " + claim.from + " → " + claim.to + " UTC");
  setText("evidence-formula", result.formula || "No formula returned");
  const evidence = result.evidence || {};
  const coverage = evidence.coverage || evidence.currentCoverage;
  if (coverage) {
    setText("evidence-coverage", coverage.complete ? (coverage.returnedCandles + "/" + coverage.expectedDays + " daily candles · complete") : (coverage.returnedCandles + "/" + coverage.expectedDays + " · incomplete"));
  } else if (evidence.previousCoverage && evidence.currentCoverage) {
    setText("evidence-coverage", "Prior: " + evidence.previousCoverage.returnedCandles + "/" + evidence.previousCoverage.expectedDays + " · Current: " + evidence.currentCoverage.returnedCandles + "/" + evidence.currentCoverage.expectedDays);
  } else if (evidence.coverageA && evidence.coverageB) {
    setText("evidence-coverage", "Asset: " + evidence.coverageA.returnedCandles + "/" + evidence.coverageA.expectedDays + " · Benchmark: " + evidence.coverageB.returnedCandles + "/" + evidence.coverageB.expectedDays);
  } else {
    setText("evidence-coverage", "Coverage metadata unavailable");
  }
  setText("evidence-granularity", evidence.granularity || "—");
  setText("evidence-scope", evidence.scope || "—");
  setText("evidence-retrieved", prettyDate(evidence.retrievedAt));
  setText("evidence-report", result.reportId || "Not persisted");
  document.querySelector("#evidence-json").textContent = JSON.stringify(result, null, 2);
}
