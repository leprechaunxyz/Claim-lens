const API_BASE_DEFAULT = "https://pro-api.coingecko.com/api/v3";
const METHOD_VERSION = "claimlens-intent-v1";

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
    metric, asset: { network: "solana", address: asset.address.trim(), symbol: asset.symbol || null, name: asset.name || null },
    comparisonAsset: comparisonAsset ? { network: "solana", address: comparisonAsset.address.trim(), symbol: comparisonAsset.symbol || null, name: comparisonAsset.name || null } : null,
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
  let response;
  try {
    response = await fetch(url, {
      headers: { accept: "application/json", "x-cg-pro-api-key": env.COINGECKO_API_KEY },
      signal: AbortSignal.timeout(20_000),
    });
  } catch (cause) {
    const error = new Error("ClaimLens could not establish an outbound connection to CoinGecko while requesting token OHLCV. Retry shortly; if this persists, inspect Worker outbound connectivity. (" + (cause?.name || "network error") + ")");
    error.code = "COINGECKO_NETWORK_ERROR";
    error.status = 502;
    throw error;
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const providerMessage = payload?.status?.error_message || payload?.error || payload?.message;
    const error = new Error(providerMessage ? "CoinGecko OHLCV request failed: " + String(providerMessage).slice(0, 240) : `CoinGecko OHLCV request failed (HTTP ${response.status}).`);
    error.code = response.status === 401 || response.status === 403 ? "COINGECKO_ACCESS_DENIED" : response.status === 429 ? "COINGECKO_RATE_LIMITED" : "COINGECKO_OHLCV_FAILED";
    error.status = response.status === 429 ? 503 : 502;
    error.providerStatus = response.status;
    throw error;
  }
  const rows = payload?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(rows)) {
    const error = new Error("CoinGecko returned a successful OHLCV response without data.attributes.ohlcv_list. The response schema was not recognised.");
    error.code = "COINGECKO_OHLCV_SCHEMA_INVALID";
    error.status = 502;
    throw error;
  }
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

async function verifyClaim(env, input, onProgress = () => {}) {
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
    onProgress({stage:"market_data",status:"running",label:"Assessing $"+(claim.asset.symbol||"token")+" price history",detail:"Requesting CoinGecko daily OHLCV candles for "+(claim.asset.name||claim.asset.symbol||"the selected Solana token")+". "});
    const candleWindow = getRankingCandleWindow(claim.from.toISOString().slice(0,10), claim.to.toISOString().slice(0,10));
    const candles = await fetchTokenCandles(env, claim.asset.address, candleWindow.from, candleWindow.to);
    onProgress({stage:"market_data",status:"complete",label:"Daily price history retrieved",detail:candles.length+" daily candles returned, including the prior-close baseline."});
    onProgress({stage:"coverage",status:"running",label:"Auditing daily coverage",detail:"Checking the baseline close and every completed UTC day in the requested return window."});
    const coverage = assessCoverage(candles, candleWindow.from, candleWindow.to);
    onProgress({stage:"coverage",status:coverage.complete?"complete":"blocked",label:coverage.complete?"Daily coverage complete":"Daily coverage incomplete",detail:coverage.complete?"Every expected daily candle is present.":coverage.reason});
    if (!coverage.complete) return { verdict: "UNVERIFIABLE", reason: coverage.reason, evidence: { ...evidence, coverage, returnedCandles: candles.length } };
    const first = candles[0], last = candles[candles.length - 1];
    observedValue = calculatePriceReturn(candles);
    if (observedValue === null) return { verdict: "UNVERIFIABLE", reason: "The starting or ending close is zero or invalid; return cannot be calculated.", evidence };
    formula = "((last daily close / first daily close) - 1) × 100";
    evidence = { ...evidence, coverage, assetMint: claim.asset.address, startCloseUsd: first.close, endCloseUsd: last.close, startCandle: first.timestamp, endCandle: last.timestamp, returnWindow: { from: claim.from.toISOString(), to: claim.to.toISOString(), baselineCloseDate: candleWindow.from.toISOString().slice(0,10) } };
  } else if (claim.metric === "volume_change") {
    const previousFrom = new Date(claim.from.getTime() - inclusiveDays * dayMs);
    const previousTo = new Date(claim.from.getTime() - dayMs);
    onProgress({stage:"market_data",status:"running",label:"Assessing $"+(claim.asset.symbol||"token")+" trading volume",detail:"Fetching the claim period and the preceding equal-length comparison period for "+(claim.asset.name||claim.asset.symbol||"the selected token")+". "});
    const [previous, current] = await Promise.all([
      fetchTokenCandles(env, claim.asset.address, previousFrom, previousTo),
      fetchTokenCandles(env, claim.asset.address, claim.from, claim.to),
    ]);
    onProgress({stage:"market_data",status:"complete",label:"Both volume windows retrieved",detail:"Retrieved "+previous.length+" prior-period and "+current.length+" claim-period daily candles."});
    onProgress({stage:"coverage",status:"running",label:"Auditing both volume windows",detail:"Checking complete daily coverage for each equal-length period."});
    const previousCoverage = assessCoverage(previous, previousFrom, previousTo);
    const currentCoverage = assessCoverage(current, claim.from, claim.to);
    onProgress({stage:"coverage",status:previousCoverage.complete&&currentCoverage.complete?"complete":"blocked",label:previousCoverage.complete&&currentCoverage.complete?"Both periods have complete coverage":"Volume comparison coverage incomplete",detail:"Prior period: "+previousCoverage.returnedCandles+"/"+previousCoverage.expectedDays+"; claim period: "+currentCoverage.returnedCandles+"/"+currentCoverage.expectedDays+"."});
    if (!previousCoverage.complete || !currentCoverage.complete) {
      return { verdict: "UNVERIFIABLE", reason: "Both equal-length periods need adequate daily OHLCV coverage.", evidence: { ...evidence, previousCoverage, currentCoverage, assetMint: claim.asset.address } };
    }
    const previousVolume = sumVolume(previous), currentVolume = sumVolume(current);
    observedValue = calculateVolumeChange(previous, current);
    if (observedValue === null) return { verdict: "UNVERIFIABLE", reason: "The comparison period has zero or invalid reported volume.", evidence };
    formula = "((sum of current-period daily OHLCV volume / sum of prior equal-length daily OHLCV volume) - 1) × 100";
    evidence = { ...evidence, assetMint: claim.asset.address, previousVolumeUsd: previousVolume, currentVolumeUsd: currentVolume, previousCoverage, currentCoverage, previousPeriod: { from: previousFrom.toISOString(), to: previousTo.toISOString() }, currentPeriod: { from: claim.from.toISOString(), to: claim.to.toISOString() } };
  } else {
    onProgress({stage:"market_data",status:"running",label:"Assessing $"+(claim.asset.symbol||"asset")+" vs $"+(claim.comparisonAsset.symbol||"benchmark"),detail:"Fetching daily candles for "+(claim.asset.name||claim.asset.symbol||"the first token")+" and "+(claim.comparisonAsset.name||claim.comparisonAsset.symbol||"the comparison token")+" over the same UTC window."});
    const candleWindow = getRankingCandleWindow(claim.from.toISOString().slice(0,10), claim.to.toISOString().slice(0,10));
    const [a, b] = await Promise.all([
      fetchTokenCandles(env, claim.asset.address, candleWindow.from, candleWindow.to),
      fetchTokenCandles(env, claim.comparisonAsset.address, candleWindow.from, candleWindow.to),
    ]);
    onProgress({stage:"market_data",status:"complete",label:"Both asset histories retrieved",detail:"Retrieved "+a.length+" and "+b.length+" daily candles for the same comparison window."});
    onProgress({stage:"coverage",status:"running",label:"Auditing aligned asset coverage",detail:"Checking complete daily candles and matching comparison boundaries."});
    const coverageA = assessCoverage(a, candleWindow.from, candleWindow.to);
    const coverageB = assessCoverage(b, candleWindow.from, candleWindow.to);
    onProgress({stage:"coverage",status:coverageA.complete&&coverageB.complete?"complete":"blocked",label:coverageA.complete&&coverageB.complete?"Both assets have complete coverage":"Asset coverage incomplete",detail:"Asset A: "+coverageA.returnedCandles+"/"+coverageA.expectedDays+"; asset B: "+coverageB.returnedCandles+"/"+coverageB.expectedDays+"."});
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

  onProgress({stage:"adjudication",status:"running",label:"Calculating the observed result",detail:"Applying the documented formula and comparing the result with the submitted threshold."});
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


const STOP_SYMBOLS = new Set(["THE","AND","FOR","OVER","LAST","DAYS","DAY","WEEK","WEEKS","MONTH","MONTHS","WITH","FROM","THAN","THAT","THIS","TOKEN","PRICE","VOLUME","INCREASED","INCREASE","GREW","GAINED","ROSE","UP","DOWN","BY","VS","VERSUS","WHILE","TRADING","MARKET","USD","PERCENT","PCT","OUTPERFORMED"]);
function extractWindow(text) {
  const match = text.match(/(?:last|past|over the last|over the past)\s+(\d{1,3})\s*(day|days|d|week|weeks|w|month|months|mo)\b/i)
    || text.match(/\b(7|14|30|60|90)\s*(day|days|d|week|weeks|w|month|months|mo)\b/i);
  if (!match && !/\b(last|past)\s+(week|month)\b/i.test(text)) return null;
  let days = 7;
  if (match) {
    const n = Number(match[1]);
    const unit = match[2].toLowerCase();
    days = /week|^w$/.test(unit) ? n * 7 : /month|^mo$/.test(unit) ? n * 30 : n;
  } else if (/\b(last|past)\s+week\b/i.test(text)) days = 7;
  else if (/\b(last|past)\s+month\b/i.test(text)) days = 30;
  if (days < 2 || days > 180) return null;
  const end = new Date(); end.setUTCHours(0,0,0,0); end.setUTCDate(end.getUTCDate()-1);
  const start = new Date(end); start.setUTCDate(start.getUTCDate()-(days-1));
  return { from: start.toISOString().slice(0,10), to: end.toISOString().slice(0,10), days };
}
function extractSymbols(text) {
  const found = [...text.matchAll(/\$([A-Za-z][A-Za-z0-9]{1,11})\b/g)].map(m=>m[1].toUpperCase());
  if (found.length) return [...new Set(found)];
  return [...new Set([...text.matchAll(/\b([A-Z][A-Z0-9]{1,9})\b/g)].map(m=>m[1]).filter(s=>!STOP_SYMBOLS.has(s)))];
}
async function searchSolanaToken(env, symbol, onProgress = () => {}) {
  const base = (env.COINGECKO_API_BASE || API_BASE_DEFAULT).replace(/\/$/, "");
  const url = new URL(base + "/onchain/search/pools");
  url.searchParams.set("query", symbol);
  url.searchParams.set("network", "solana");
  url.searchParams.set("include", "base_token,quote_token");
  url.searchParams.set("page", "1");
  onProgress({ stage: "asset_resolution", status: "running", label: "Resolving $" + symbol, detail: "Searching CoinGecko Onchain pool results for matching Solana token identities." });
  let response;
  try {
    response = await fetch(url, {
      headers: { accept: "application/json", "x-cg-pro-api-key": env.COINGECKO_API_KEY },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (cause) {
    const error = new Error("ClaimLens could not connect to CoinGecko token search. (" + (cause?.name || "network error") + ")");
    error.code = "COINGECKO_SEARCH_NETWORK_ERROR";
    error.status = 502;
    throw error;
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const providerMessage = payload?.status?.error_message || payload?.error || payload?.message;
    const error = new Error(providerMessage ? "CoinGecko token search failed: " + String(providerMessage).slice(0, 240) : "CoinGecko token search failed (HTTP " + response.status + ").");
    error.code = response.status === 401 || response.status === 403 ? "COINGECKO_ACCESS_DENIED" : response.status === 429 ? "COINGECKO_RATE_LIMITED" : "COINGECKO_SEARCH_FAILED";
    error.status = response.status === 429 ? 503 : 502;
    error.providerStatus = response.status;
    throw error;
  }
  if (!Array.isArray(payload?.data)) {
    const error = new Error("CoinGecko token search returned an unexpected response: the data array is missing.");
    error.code = "COINGECKO_SEARCH_SCHEMA_INVALID";
    error.status = 502;
    throw error;
  }
  // JSON:API relationships point into the top-level included collection. Index once
  // and tolerate both the canonical JSON:API shape and inline token attributes.
  const included = new Map((Array.isArray(payload.included) ? payload.included : [])
    .filter(item => item && item.id)
    .map(item => [String(item.id), item]));
  const tokens = new Map();
  for (const pool of payload.data) {
    for (const side of ["base_token", "quote_token"]) {
      const relation = pool?.relationships?.[side]?.data;
      const related = relation?.id ? included.get(String(relation.id)) : null;
      const attributes = related?.attributes || pool?.attributes?.[side] || pool?.attributes?.[side + "_attributes"] || {};
      const address = attributes.address || attributes.token_address || relation?.id?.split("_").slice(1).join("_");
      const foundSymbol = String(attributes.symbol || "").trim().toUpperCase();
      const isMintAddress=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(symbol);
      if (address && (isMintAddress ? address === symbol : foundSymbol === symbol.toUpperCase())) {
        tokens.set(address, { address, symbol: foundSymbol, name: attributes.name || symbol });
      }
    }
  }
  return [...tokens.values()];
}
function extractTextClaims(text) {
  if(typeof text!=="string"||text.trim().length<8) throw new Error("Paste a market statement or question to analyse.");
  if(text.length>5000) throw new Error("Keep the statement under 5,000 characters.");
  const originalClaim=text.trim(), lower=originalClaim.toLowerCase();
  const rankingIntent=/\b(best|top|highest|leading|worst|lowest|underperforming|outperforming|number\s+one)\b/.test(lower) && /\b(perform|performing|performer|return|gain|gainer|token|coin|solana|rank|ranking)\b/.test(lower);
  const explicitWindow=extractWindow(originalClaim);
  const window=explicitWindow || (()=>{const end=new Date();end.setUTCHours(0,0,0,0);end.setUTCDate(end.getUTCDate()-1);const start=new Date(end);start.setUTCDate(start.getUTCDate()-6);return {from:start.toISOString().slice(0,10),to:end.toISOString().slice(0,10),days:7};})();
  const mintAddresses=[...originalClaim.matchAll(/\b([1-9A-HJ-NP-Za-km-z]{32,44})\b/g)].map(m=>m[1]);
  const explicit=[...originalClaim.matchAll(/\$([A-Za-z][A-Za-z0-9]{1,11})\b/g)].map(m=>m[1].toUpperCase());
  let symbols=mintAddresses.length?[...new Set(mintAddresses)]:explicit.length?[...new Set(explicit)]:[...new Set([...originalClaim.matchAll(/\b([A-Z][A-Z0-9]{1,9})\b/g)].map(m=>m[1]).filter(x=>!STOP_SYMBOLS.has(x)))];
  if(!symbols.length && /\bsol\b|\bsolana\b/i.test(originalClaim)) symbols=["SOL"];
  const pct=[...originalClaim.matchAll(/(-?\d+(?:\.\d+)?)\s*(?:%|percent|per cent)(?![a-z])/gi)];
  if(pct.length>1) throw new Error("This analysis currently handles one measurable assertion at a time. Separate compound numerical claims.");
  const metric=/volume|trading activity/i.test(originalClaim)?"volume_change":/outperform|outperformed|versus|\bvs\.?\b/i.test(originalClaim)?"relative_return":"price_return";
  if(rankingIntent){
    if(!symbols.length) throw new Error("I understood a token-performance ranking, but could not identify the token.");
    return {version:"1.0",intent:"rank_assets",metric:"price_return",direction:/\b(worst|lowest|underperforming)\b/.test(lower)?"asc":"desc",symbols:symbols.slice(0,1),from:window.from,to:window.to,windowDays:window.days,windowProvenance:explicitWindow?"explicit":"default",claimedValue:null,operator:null,tolerance:null,universe:{network:"solana",scope:"top_pools_by_24h_volume",poolPages:3},originalClaim,assumptions:["The comparison cohort is sampled from CoinGecko Solana top pools, not every Solana token.","Only tokens with complete daily coverage are ranked."]};
  }
  if(!symbols.length) throw new Error("I could not identify a token. Include its name, ticker or Solana mint address.");
  if(!pct.length) throw new Error("I found the asset but could not identify a numeric threshold or a supported ranking intent.");
  const operator=/at least|more than|greater than|over\s+\d/i.test(lower)?"gte":/less than|under\s+\d|at most/i.test(lower)?"lte":"eq";
  const tolerance=operator==="eq"?1:0.5;
  return {version:"1.0",intent:"evaluate_claim",metric,symbols:symbols.slice(0,2),from:window.from,to:window.to,claimedValue:Number(pct[0][1]),operator,tolerance,windowDays:window.days,windowProvenance:explicitWindow?"explicit":"default",originalClaim};
}

async function fetchTopSolanaTokens(env, pages = 3) {
  const base=(env.COINGECKO_API_BASE||API_BASE_DEFAULT).replace(/\/$/,"");
  const tokens=new Map();
  for(let page=1;page<=pages;page+=1){
    const url=new URL(base+"/onchain/networks/solana/pools");
    url.searchParams.set("include","base_token,quote_token");
    url.searchParams.set("sort","h24_volume_usd_desc");
    url.searchParams.set("page",String(page));
    const response=await fetch(url,{headers:{accept:"application/json","x-cg-pro-api-key":env.COINGECKO_API_KEY},signal:AbortSignal.timeout(15000)});
    const payload=await response.json().catch(()=>({}));
    if(!response.ok){const e=new Error("CoinGecko Solana pool discovery failed (HTTP "+response.status+").");e.code=response.status===429?"COINGECKO_RATE_LIMITED":"COINGECKO_UNIVERSE_FAILED";e.status=response.status===429?503:502;throw e;}
    if(!Array.isArray(payload?.data)||!Array.isArray(payload?.included)){if(page===1)throw new Error("CoinGecko pool discovery response did not include token resources.");break;}
    for(const item of payload.included){
      if(item?.type!=="token"||!item.attributes)continue;
      const a=item.attributes,address=a.address||String(item.id||"").split("_").slice(1).join("_");
      if(address&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address))tokens.set(address,{address,symbol:String(a.symbol||"").toUpperCase(),name:a.name||a.symbol||"Unknown"});
    }
    if(!payload.data.length)break;
  }
  return [...tokens.values()];
}
function getRankingCandleWindow(from, to) {
  const baseline = new Date(from + "T00:00:00Z");
  baseline.setUTCDate(baseline.getUTCDate() - 1);
  return { from: baseline, to: new Date(to + "T00:00:00Z") };
}

function sortRanking(rows, direction = "desc") {
  return [...rows].sort((a, b) => {
    const delta = direction === "asc" ? a.returnPct - b.returnPct : b.returnPct - a.returnPct;
    return delta || a.address.localeCompare(b.address);
  });
}

async function runSolanaRanking(env, plan, onProgress=()=>{}) {
  onProgress({stage:"asset_resolution",status:"running",label:"Resolving the named token",detail:"Matching the referenced asset to CoinGecko Solana token records."});
  const matches=await searchSolanaToken(env,plan.symbols[0],()=>{});
  if(matches.length!==1)return {status:"needs_confirmation",originalClaim:plan.originalClaim,interpretation:plan,candidates:[{symbol:plan.symbols[0],matches}],reason:"The named token must resolve to exactly one Solana mint before ranking."};
  const target=matches[0];
  onProgress({stage:"asset_resolution",status:"complete",label:"Target token resolved",detail:target.name+" ($"+target.symbol+") identified."});
  onProgress({stage:"universe",status:"running",label:"Building the comparison universe",detail:"Reading three CoinGecko Solana top-pool pages sorted by 24-hour USD volume."});
  const discovered=await fetchTopSolanaTokens(env,plan.universe.poolPages);
  const map=new Map(discovered.map(t=>[t.address,t]));
  const targetDiscovered=map.has(target.address);
  const universe=[...map.values()];
  onProgress({stage:"universe",status:"complete",label:"Observable universe assembled",detail:universe.length+" unique token identities discovered; this is not a complete Solana token census."});
  const candleWindow=getRankingCandleWindow(plan.from,plan.to),from=candleWindow.from,to=candleWindow.to;
  const ranked=[],excluded=[];let cursor=0,fatalError=null;
  onProgress({stage:"market_data",status:"running",label:"Retrieving comparable price histories",detail:"Checking "+universe.length+" assets with a maximum of five concurrent requests."});
  const workers=Array.from({length:5},async()=>{
    while(cursor<universe.length){
      const token=universe[cursor++];
      try{
        const candles=await fetchTokenCandles(env,token.address,from,to),coverage=assessCoverage(candles,from,to);
        if(!coverage.complete){excluded.push({symbol:token.symbol,address:token.address,reason:"incomplete_coverage",coverage});continue;}
        const value=calculatePriceReturn(candles);
        if(value===null){excluded.push({symbol:token.symbol,address:token.address,reason:"invalid_price"});continue;}
        ranked.push({address:token.address,symbol:token.symbol,name:token.name,returnPct:value,coverage});
      }catch(error){if(["COINGECKO_ACCESS_DENIED","COINGECKO_RATE_LIMITED","COINGECKO_NETWORK_ERROR","COINGECKO_OHLCV_SCHEMA_INVALID"].includes(error.code)||(error.code==="COINGECKO_OHLCV_FAILED"&&error.providerStatus>=500))fatalError=fatalError||error;excluded.push({symbol:token.symbol,address:token.address,reason:error.code||"data_fetch_failed"});}
    }
  });
  await Promise.all(workers);
  if(fatalError)throw fatalError;
  const orderedRanking=sortRanking(ranked,plan.direction);
  const targetIndex=orderedRanking.findIndex(x=>x.address===target.address),targetRow=targetIndex>=0?orderedRanking[targetIndex]:null;
  const universeEvidence={discovery:"CoinGecko Solana top pools sorted by 24-hour USD volume",pages:plan.universe.poolPages,poolsPerPage:20,discoveredTokens:universe.length,targetDiscovered,rankedTokens:ranked.length,excludedTokens:excluded.length,scope:"Tokens returned in the first three pages of CoinGecko Solana top pools; not all Solana tokens."};
  const result={verdict:targetRow?(targetIndex===0?"SUPPORTED":"CONTRADICTED"):"UNVERIFIABLE",reason:targetRow?(targetIndex===0?"The token ranks first within the disclosed eligible cohort.":"The token does not rank first within the disclosed eligible cohort."):!targetDiscovered?"The target token was not present in the sampled top-pool universe and cannot be ranked against that cohort.":"The target token lacks complete daily history and cannot be ranked.",observedRank:targetRow?targetIndex+1:null,cohortSize:ranked.length,targetReturnPct:targetRow?.returnPct??null,unit:"rank",methodologyVersion:METHOD_VERSION,ranking:orderedRanking.map((x,i)=>({rank:i+1,...x})),evidence:{source:"CoinGecko Onchain API",network:"solana",metric:"percentage price return",formula:"((last daily close / first daily close) - 1) × 100",granularity:"1 day",currency:"USD",priceSource:"CoinGecko token OHLCV endpoint; data reflects the tracked most-liquid pool for each token.",requestedWindow:{from:plan.from,to:plan.to,baselineCloseDate:from.toISOString().slice(0,10),candleWindowFrom:from.toISOString().slice(0,10),candleWindowTo:to.toISOString().slice(0,10),expectedCandles:Math.round((to.getTime()-from.getTime())/86400000)+1},universe:universeEvidence,ranking:orderedRanking.map((x,i)=>({rank:i+1,...x})),excluded,retrievedAt:new Date().toISOString()}};
  let reportId=null;try{reportId=await persistReport(env,{intent:plan,asset:target},result);}catch(error){console.error(JSON.stringify({event:"report_persistence_failed",message:error.message}));}
  result.reportId=reportId;
  onProgress({stage:"coverage",status:ranked.length?"complete":"blocked",label:"Cohort coverage audited",detail:ranked.length+" of "+universe.length+" discovered tokens passed coverage checks."});
  onProgress({stage:"adjudication",status:"complete",label:"Ranking calculated",detail:targetRow?"Target rank "+(targetIndex+1)+" of "+ranked.length+".":"Target could not be ranked."});
  return {status:"ranked",originalClaim:plan.originalClaim,interpretation:{...plan,asset:target,defaults:{timeframe:plan.windowProvenance==="default"?"Last 7 completed UTC days":null}},result};
}

async function verifyTextClaim(env,text,onProgress = () => {}) {
  if(!env.COINGECKO_API_KEY) { const e=new Error("CoinGecko API key is not configured."); e.status=503; throw e; }
  onProgress({stage:"interpretation",status:"running",label:"Interpreting the statement",detail:"Extracting token references, metric, claimed percentage and timeframe."});
  const parsed=extractTextClaims(text);
  onProgress({stage:"interpretation",status:"complete",label:"Analysis plan created",detail:parsed.intent+" · "+parsed.metric+" · "+parsed.windowDays+" completed UTC days ("+parsed.windowProvenance+" timeframe)."});
  if(parsed.intent==="rank_assets") return runSolanaRanking(env,parsed,onProgress);
  onProgress({stage:"interpretation",status:"complete",label:"Claim interpreted",detail:parsed.metric.replaceAll("_"," ")+" · "+parsed.windowDays+" daily periods · "+parsed.symbols.map(s=>"$"+s).join(" vs ")});
  onProgress({stage:"asset_resolution",status:"running",label:"Resolving Solana assets",detail:"Checking ticker symbols against CoinGecko token records."});
  const resolved=await Promise.all(parsed.symbols.map(s=>searchSolanaToken(env,s,onProgress)));
  const candidates=resolved.map((items,i)=>({symbol:parsed.symbols[i],matches:items}));
  onProgress({stage:"asset_resolution",status:"complete",label:"Token search complete",detail:candidates.map(c=>"$"+c.symbol+": "+c.matches.length+" candidate(s)").join(" · ")});
  const unresolved=candidates.filter(c=>c.matches.length!==1);
  if(unresolved.length) { onProgress({stage:"asset_resolution",status:"blocked",label:"Token confirmation required",detail:"At least one ticker matches zero or multiple Solana token identities."}); return {status:"needs_confirmation",originalClaim:parsed.originalClaim,interpretation:parsed,candidates,reason:"A ticker must resolve to exactly one Solana token before its market history can be checked. Choose the correct token or provide its mint address."}; }
  const assets=candidates.map(c=>({network:"solana",address:c.matches[0].address,name:c.matches[0].name,symbol:c.matches[0].symbol}));
  const claim={metric:parsed.metric,asset:assets[0],from:parsed.from,to:parsed.to,claimedValue:parsed.claimedValue,operator:parsed.operator,tolerance:parsed.tolerance};
  if(parsed.metric==="relative_return") claim.comparisonAsset=assets[1];
  onProgress({stage:"methodology",status:"complete",label:"Methodology selected",detail:parsed.metric.replaceAll("_"," ")+" · daily UTC candles · "+parsed.operator+" comparison with "+parsed.tolerance+" percentage-point tolerance."});
  const result=await verifyClaim(env,claim,onProgress);
  let reportId=null;
  try { reportId=await persistReport(env,{...claim,originalClaim:parsed.originalClaim},result); } catch(error) { console.error(JSON.stringify({event:"report_persistence_failed",message:error.message})); }
  onProgress({stage:"adjudication",status:"complete",label:"Verdict calculated",detail:"The observed value has been compared with the submitted claim and tolerance."});
  return {status:"verified",originalClaim:parsed.originalClaim,interpretation:{...parsed,assets},result:{...result,reportId}};
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return json({ ok: true });
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "claimlens-api", version: METHOD_VERSION, databaseConfigured: Boolean(env.DB), coingeckoKeyConfigured: Boolean(env.COINGECKO_API_KEY) });
    }
    if (request.method === "POST" && url.pathname === "/v1/claims/verify-text/stream") {
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 8_192) return json({ error: "REQUEST_TOO_LARGE", message: "Claim text must be 8 KB or smaller." }, 413);
      let body; try { body = await request.json(); } catch { return json({ error: "INVALID_JSON", message: "Request body must be valid JSON." }, 400); }
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          const send = (event, data) => controller.enqueue(encoder.encode("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n"));
          (async () => {
            try {
              const result = await verifyTextClaim(env, body.text, (progress) => send("progress", progress));
              send("result", result);
            } catch (error) {
              send("failure", { error: error.code || "CLAIM_PARSING_FAILED", message: error.message, providerStatus: error.providerStatus || null });
            } finally { controller.close(); }
          })();
        }
      });
      return new Response(stream, { headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type",
        "x-accel-buffering": "no"
      }});
    }
    if (request.method === "POST" && url.pathname === "/v1/claims/verify-text") {
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 8_192) return json({ error: "REQUEST_TOO_LARGE", message: "Claim text must be 8 KB or smaller." }, 413);
      let body; try { body = await request.json(); } catch { return json({ error: "INVALID_JSON", message: "Request body must be valid JSON." }, 400); }
      try { return json(await verifyTextClaim(env, body.text)); }
      catch (error) { return json({ error: error.code || "CLAIM_PARSING_FAILED", message: error.message, providerStatus: error.providerStatus || undefined }, error.status || 422); }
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

export { assessCoverage, evaluateOperator, sumVolume, calculatePriceReturn, calculateVolumeChange, calculateRelativeReturn, extractWindow, extractTextClaims, fetchTopSolanaTokens, sortRanking, getRankingCandleWindow };
