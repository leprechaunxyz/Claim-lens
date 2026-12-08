const API_BASE_DEFAULT = "https://pro-api.coingecko.com/api/v3";
const METHOD_VERSION = "claimlens-onchain-v2";

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type",
    },
  });
}

function parseUtcMidnight(value, field) {
  if (typeof value !== "string") throw new Error(`${field} must be an ISO date or UTC timestamp.`);
  const normalised = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value;
  const date = new Date(normalised);
  if (!Number.isFinite(date.getTime())) throw new Error(`${field} is not a valid date.`);
  if (date.getUTCHours() || date.getUTCMinutes() || date.getUTCSeconds() || date.getUTCMilliseconds()) {
    throw new Error(`${field} must be aligned to 00:00:00 UTC because MVP verification uses daily candles.`);
  }
  return date;
}

function validateClaim(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Request body must be a JSON object.");
  const { metric, asset, comparisonAsset, from, to, claimedValue, operator = "gte", tolerance = 0.5 } = input;
  if (!["price_return", "volume_change", "relative_return"].includes(metric)) {
    throw new Error("metric must be price_return, volume_change, or relative_return.");
  }
  if (!asset || asset.network !== "solana" || typeof asset.address !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(asset.address.trim())) {
    throw new Error("asset must include network: 'solana' and a valid base58 Solana mint address.");
  }
  if (metric === "relative_return" && (!comparisonAsset || comparisonAsset.network !== "solana" || typeof comparisonAsset.address !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(comparisonAsset.address.trim()))) {
    throw new Error("relative_return requires a valid base58 Solana comparison mint address.");
  }
  if (typeof claimedValue !== "number" || !Number.isFinite(claimedValue)) throw new Error("claimedValue must be a finite number.");
  if (!["gt", "gte", "lt", "lte", "eq"].includes(operator)) throw new Error("operator must be gt, gte, lt, lte, or eq.");
  if (typeof tolerance !== "number" || !Number.isFinite(tolerance) || tolerance < 0 || tolerance > 10) {
    throw new Error("tolerance must be a number between 0 and 10 percentage points.");
  }
  const start = parseUtcMidnight(from, "from");
  const end = parseUtcMidnight(to, "to");
  if (end <= start) throw new Error("to must be later than from.");
  const durationMs = end.getTime() - start.getTime();
  if (durationMs > 179 * 24 * 60 * 60 * 1000) {
    throw new Error("The MVP currently supports up to 180 inclusive daily candles per verification.");
  }
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  if (end.getTime() >= todayUtc.getTime()) throw new Error("to must be a completed UTC date; today's daily candle is not complete.");
  return {
    metric, asset: { network: "solana", address: asset.address.trim() },
    comparisonAsset: comparisonAsset ? { network: "solana", address: comparisonAsset.address.trim() } : null,
    from: start, to: end, claimedValue, operator, tolerance,
  };
}

async function fetchTokenCandles(env, address, from, to) {
  if (!env.COINGECKO_API_KEY) {
    const error = new Error("CoinGecko API key is not configured on this Worker.");
    error.code = "COINGECKO_API_KEY_NOT_CONFIGURED";
    error.status = 503;
    throw error;
  }
  const base = (env.COINGECKO_API_BASE || API_BASE_DEFAULT).replace(/\/$/, "");
  const url = new URL(`${base}/onchain/networks/solana/tokens/${encodeURIComponent(address)}/ohlcv/day`);
  url.searchParams.set("aggregate", "1");
  url.searchParams.set("limit", "1000");
  url.searchParams.set("currency", "usd");
  url.searchParams.set("include_empty_intervals", "true");
  url.searchParams.set("before_timestamp", String(Math.floor((to.getTime() + 24 * 60 * 60 * 1000) / 1000)));
  const response = await fetch(url, {
    headers: { accept: "application/json", "x-cg-pro-api-key": env.COINGECKO_API_KEY },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload?.status?.error_message || `CoinGecko returned HTTP ${response.status}.`);
    error.code = response.status === 401 || response.status === 403 ? "COINGECKO_ACCESS_DENIED" : "COINGECKO_REQUEST_FAILED";
    error.status = response.status === 429 ? 503 : 502;
    error.providerStatus = response.status;
    throw error;
  }
  const rows = payload?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row) => Array.isArray(row) && row.length >= 6 && row.slice(0, 6).every((v) => Number.isFinite(Number(v))))
    .map((row) => ({
      timestamp: Number(row[0]),
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5]),
    }))
    .filter((row) => row.timestamp >= Math.floor(from.getTime() / 1000) && row.timestamp <= Math.floor(to.getTime() / 1000))
    .sort((a, b) => a.timestamp - b.timestamp);
}

function assessCoverage(candles, from, to) {
  const day = 24 * 60 * 60;
  const fromSec = Math.floor(from.getTime() / 1000);
  const toSec = Math.floor(to.getTime() / 1000);
  const expectedDays = Math.round((toSec - fromSec) / day) + 1;
  const timestamps = new Set();
  const duplicateIntervals = [];
  for (const candle of candles) {
    if (timestamps.has(candle.timestamp)) {
      duplicateIntervals.push(new Date(candle.timestamp * 1000).toISOString().slice(0, 10));
    }
    timestamps.add(candle.timestamp);
  }
  const missingIntervals = [];
  for (let i = 0; i < expectedDays; i += 1) {
    const expectedTimestamp = fromSec + i * day;
    if (!timestamps.has(expectedTimestamp)) missingIntervals.push(new Date(expectedTimestamp * 1000).toISOString().slice(0, 10));
  }
  if (duplicateIntervals.length) {
    return { complete: false, expectedDays, returnedCandles: candles.length, missingIntervals, duplicateIntervals, reason: "Duplicate daily candles were returned; ambiguous coverage cannot support a definitive verdict." };
  }
  if (missingIntervals.length) {
    return { complete: false, expectedDays, returnedCandles: candles.length, missingIntervals, duplicateIntervals, reason: "One or more requested daily candles are missing; incomplete coverage cannot support a definitive verdict." };
  }
  return { complete: true, expectedDays, returnedCandles: candles.length, missingIntervals, duplicateIntervals };
}

function sumVolume(candles) {
  return candles.reduce((sum, candle) => sum + candle.volume, 0);
}

function calculatePriceReturn(candles) {
  if (!Array.isArray(candles) || candles.length < 2) return null;
  const first = candles[0].close;
  const last = candles[candles.length - 1].close;
  if (!(first > 0) || !(last > 0)) return null;
  return ((last / first) - 1) * 100;
}

function calculateVolumeChange(previous, current) {
  const previousVolume = sumVolume(previous);
  if (!(previousVolume > 0)) return null;
  return ((sumVolume(current) / previousVolume) - 1) * 100;
}

function calculateRelativeReturn(asset, benchmark) {
  if (!Array.isArray(asset) || !Array.isArray(benchmark) || asset.length < 2 || benchmark.length < 2) return null;
  const firstA = asset[0], lastA = asset[asset.length - 1];
  const firstB = benchmark[0], lastB = benchmark[benchmark.length - 1];
  if (firstA.timestamp !== firstB.timestamp || lastA.timestamp !== lastB.timestamp) return null;
  if (!(firstA.close > 0) || !(lastA.close > 0) || !(firstB.close > 0) || !(lastB.close > 0)) return null;
  const returnA = ((lastA.close / firstA.close) - 1) * 100;
  const returnB = ((lastB.close / firstB.close) - 1) * 100;
  return { returnA, returnB, spread: returnA - returnB };
}

function evaluateOperator(observed, claimed, operator, tolerance) {
  if (operator === "gt") return observed > claimed + tolerance;
  if (operator === "gte") return observed >= claimed - tolerance;
  if (operator === "lt") return observed < claimed - tolerance;
  if (operator === "lte") return observed <= claimed + tolerance;
  return Math.abs(observed - claimed) <= tolerance;
}

async function verifyClaim(env, input) {
  const claim = validateClaim(input);
  const durationMs = claim.to.getTime() - claim.from.getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const inclusiveDays = Math.round(durationMs / dayMs) + 1;
  const source = "CoinGecko Onchain API";
  const scope = "Token OHLCV is sourced from the token's most liquid tracked pool. It is not an aggregation across every pool or venue.";
  let observedValue;
  let formula;
  let evidence = { source, endpointFamily: "onchain token OHLCV", network: "solana", scope, currency: "USD", granularity: "1 day" };

  if (claim.metric === "price_return") {
    const candles = await fetchTokenCandles(env, claim.asset.address, claim.from, claim.to);
    const coverage = assessCoverage(candles, claim.from, claim.to);
    if (!coverage.complete) return { verdict: "UNVERIFIABLE", reason: coverage.reason, evidence: { ...evidence, coverage, returnedCandles: candles.length } };
    const first = candles[0], last = candles[candles.length - 1];
    observedValue = calculatePriceReturn(candles);
    if (observedValue === null) return { verdict: "UNVERIFIABLE", reason: "The starting or ending close is zero or invalid; return cannot be calculated.", evidence };
    formula = "((last daily close / first daily close) - 1) × 100";
    evidence = { ...evidence, coverage, assetMint: claim.asset.address, startCloseUsd: first.close, endCloseUsd: last.close, startCandle: first.timestamp, endCandle: last.timestamp };
  } else if (claim.metric === "volume_change") {
    const previousFrom = new Date(claim.from.getTime() - inclusiveDays * dayMs);
    const previousTo = new Date(claim.from.getTime() - dayMs);
    const [previous, current] = await Promise.all([
      fetchTokenCandles(env, claim.asset.address, previousFrom, previousTo),
      fetchTokenCandles(env, claim.asset.address, claim.from, claim.to),
    ]);
    const previousCoverage = assessCoverage(previous, previousFrom, previousTo);
    const currentCoverage = assessCoverage(current, claim.from, claim.to);
    if (!previousCoverage.complete || !currentCoverage.complete) {
      return { verdict: "UNVERIFIABLE", reason: "Both equal-length periods need adequate daily OHLCV coverage.", evidence: { ...evidence, previousCoverage, currentCoverage, assetMint: claim.asset.address } };
    }
    const previousVolume = sumVolume(previous), currentVolume = sumVolume(current);
    observedValue = calculateVolumeChange(previous, current);
    if (observedValue === null) return { verdict: "UNVERIFIABLE", reason: "The comparison period has zero or invalid reported volume.", evidence };
    formula = "((sum of current-period daily OHLCV volume / sum of prior equal-length daily OHLCV volume) - 1) × 100";
    evidence = { ...evidence, assetMint: claim.asset.address, previousVolumeUsd: previousVolume, currentVolumeUsd: currentVolume, previousCoverage, currentCoverage, previousPeriod: { from: previousFrom.toISOString(), to: previousTo.toISOString() }, currentPeriod: { from: claim.from.toISOString(), to: claim.to.toISOString() } };
  } else {
    const [a, b] = await Promise.all([
      fetchTokenCandles(env, claim.asset.address, claim.from, claim.to),
      fetchTokenCandles(env, claim.comparisonAsset.address, claim.from, claim.to),
    ]);
    const coverageA = assessCoverage(a, claim.from, claim.to);
    const coverageB = assessCoverage(b, claim.from, claim.to);
    if (!coverageA.complete || !coverageB.complete) {
      return { verdict: "UNVERIFIABLE", reason: "Both Solana tokens need adequate OHLCV coverage for the same interval.", evidence: { ...evidence, assetMint: claim.asset.address, comparisonMint: claim.comparisonAsset.address, coverageA, coverageB } };
    }
    const relative = calculateRelativeReturn(a, b);
    if (!relative) {
      return { verdict: "UNVERIFIABLE", reason: "The two assets do not have valid, matching start and end candle timestamps; relative returns cannot be compared safely.", evidence: { ...evidence, coverageA, coverageB, firstTimestampA: a[0]?.timestamp, firstTimestampB: b[0]?.timestamp, lastTimestampA: a[a.length - 1]?.timestamp, lastTimestampB: b[b.length - 1]?.timestamp } };
    }
    const returnA = relative.returnA;
    const returnB = relative.returnB;
    observedValue = relative.spread;
    formula = "asset return (%) - comparison asset return (%)";
    evidence = { ...evidence, assetMint: claim.asset.address, comparisonMint: claim.comparisonAsset.address, assetReturnPct: returnA, comparisonReturnPct: returnB, coverageA, coverageB };
  }

  const supported = evaluateOperator(observedValue, claim.claimedValue, claim.operator, claim.tolerance);
  return {
    verdict: supported ? "SUPPORTED" : "CONTRADICTED",
    reason: supported ? "The observed value satisfies the submitted condition within the declared tolerance." : "The observed value does not satisfy the submitted condition within the declared tolerance.",
    observedValue: Number(observedValue.toFixed(6)),
    claimedValue: claim.claimedValue,
    operator: claim.operator,
    tolerance: claim.tolerance,
    metric: claim.metric,
    unit: claim.metric === "relative_return" ? "percentage points" : "percent",
    formula,
    methodologyVersion: METHOD_VERSION,
    evidence: { ...evidence, requestedWindow: { from: claim.from.toISOString(), to: claim.to.toISOString() }, retrievedAt: new Date().toISOString() },
  };
}

async function persistReport(env, claim, result) {
  if (!env.DB) return null;
  const id = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO claim_reports (id, created_at, claim_json, verdict, evidence_json, methodology_version) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(id, new Date().toISOString(), JSON.stringify(claim), result.verdict, JSON.stringify(result.evidence || {}), result.methodologyVersion || METHOD_VERSION).run();
  return id;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return json({ ok: true });
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "claimlens-api", version: METHOD_VERSION, databaseConfigured: Boolean(env.DB), coingeckoKeyConfigured: Boolean(env.COINGECKO_API_KEY) });
    }
    if (request.method === "POST" && url.pathname === "/v1/claims/verify") {
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 16_384) return json({ error: "REQUEST_TOO_LARGE", message: "Request body must be 16 KB or smaller." }, 413);
      let body;
      try { body = await request.json(); } catch { return json({ error: "INVALID_JSON", message: "Request body must be valid JSON." }, 400); }
      try {
        const result = await verifyClaim(env, body);
        let reportId = null;
        try { reportId = await persistReport(env, body, result); }
        catch (error) { console.error(JSON.stringify({ event: "report_persistence_failed", message: error.message })); }
        return json({ ...result, reportId });
      } catch (error) {
        const status = error.status || 400;
        console.error(JSON.stringify({ event: "claim_verification_error", code: error.code || "INVALID_CLAIM", message: error.message }));
        return json({ error: error.code || "INVALID_CLAIM", message: error.message, providerStatus: error.providerStatus || undefined }, status);
      }
    }
    return json({ error: "NOT_FOUND", message: "Route not found." }, 404);
  },
};

export { assessCoverage, evaluateOperator, sumVolume, calculatePriceReturn, calculateVolumeChange, calculateRelativeReturn };
