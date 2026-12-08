import test from "node:test";
import assert from "node:assert/strict";
import { assessCoverage, evaluateOperator, sumVolume, calculatePriceReturn, calculateVolumeChange, calculateRelativeReturn, extractWindow, extractTextClaims, fetchTopSolanaTokens, sortRanking, getRankingCandleWindow } from "../src/index.js";

const day = 24 * 60 * 60;
const at = (date) => Math.floor(new Date(date + "T00:00:00Z").getTime() / 1000);
const candle = (date, volume = 10) => ({ timestamp: at(date), open: 1, high: 1, low: 1, close: 1, volume });

test("coverage accepts a complete inclusive daily window", () => {
  const candles = [
    candle("2026-12-01"),
    candle("2026-12-02"),
    candle("2026-12-03"),
  ];
  const result = assessCoverage(candles, new Date("2026-12-01T00:00:00Z"), new Date("2026-12-03T00:00:00Z"));
  assert.equal(result.complete, true);
  assert.equal(result.expectedDays, 3);
  assert.deepEqual(result.missingIntervals, []);
});

test("coverage rejects an internal missing candle", () => {
  const candles = [candle("2026-12-01"), candle("2026-12-03")];
  const result = assessCoverage(candles, new Date("2026-12-01T00:00:00Z"), new Date("2026-12-03T00:00:00Z"));
  assert.equal(result.complete, false);
  assert.deepEqual(result.missingIntervals, ["2026-12-02"]);
});

test("coverage rejects a missing boundary candle", () => {
  const candles = [candle("2026-12-02"), candle("2026-12-03")];
  const result = assessCoverage(candles, new Date("2026-12-01T00:00:00Z"), new Date("2026-12-03T00:00:00Z"));
  assert.equal(result.complete, false);
  assert.deepEqual(result.missingIntervals, ["2026-12-01"]);
});

test("volume aggregation sums only supplied daily candles", () => {
  assert.equal(sumVolume([candle("2026-12-01", 12.5), candle("2026-12-02", 7.5)]), 20);
});

test("operator comparisons apply tolerance in percentage points", () => {
  assert.equal(evaluateOperator(10.2, 10, "gte", 0.5), true);
  assert.equal(evaluateOperator(9.4, 10, "gte", 0.5), false);
  assert.equal(evaluateOperator(10.6, 10, "lte", 0.5), false);
  assert.equal(evaluateOperator(10.2, 10, "eq", 0.5), true);
  assert.equal(evaluateOperator(10.6, 10, "eq", 0.5), false);
});

test("price return calculates first-close to last-close percentage change", () => {
  const candles = [{ close: 2 }, { close: 2.5 }];
  assert.equal(calculatePriceReturn(candles), 25);
  assert.equal(calculatePriceReturn([{ close: 0 }, { close: 2 }]), null);
  assert.equal(calculatePriceReturn([{ close: 2 }]), null);
});

test("volume change compares equal-length period totals", () => {
  const previous = [{ volume: 40 }, { volume: 60 }];
  const current = [{ volume: 60 }, { volume: 90 }];
  assert.equal(calculateVolumeChange(previous, current), 50);
  assert.equal(calculateVolumeChange([{ volume: 0 }], current), null);
});

test("relative return is a percentage-point spread over aligned timestamps", () => {
  const asset = [{ timestamp: 1, close: 10 }, { timestamp: 2, close: 12 }];
  const benchmark = [{ timestamp: 1, close: 20 }, { timestamp: 2, close: 22 }];
  const result = calculateRelativeReturn(asset, benchmark);
  assert.ok(Math.abs(result.returnA - 20) < 1e-9);
  assert.ok(Math.abs(result.returnB - 10) < 1e-9);
  assert.ok(Math.abs(result.spread - 10) < 1e-9);
});

test("relative return refuses mismatched or invalid boundaries", () => {
  const asset = [{ timestamp: 1, close: 10 }, { timestamp: 2, close: 12 }];
  const mismatch = [{ timestamp: 1, close: 20 }, { timestamp: 3, close: 22 }];
  const zero = [{ timestamp: 1, close: 0 }, { timestamp: 2, close: 22 }];
  assert.equal(calculateRelativeReturn(asset, mismatch), null);
  assert.equal(calculateRelativeReturn(asset, zero), null);
});

test("operator equality uses the configured tolerance", () => {
  assert.equal(evaluateOperator(5.4, 5, "eq", 0.5), true);
  assert.equal(evaluateOperator(5.6, 5, "eq", 0.5), false);
});

import worker from "../src/index.js";

test("coverage rejects duplicate candles even when every calendar day is present", () => {
  const candles = [candle("2026-12-01"), candle("2026-12-02"), candle("2026-12-02"), candle("2026-12-03")];
  const result = assessCoverage(candles, new Date("2026-12-01T00:00:00Z"), new Date("2026-12-03T00:00:00Z"));
  assert.equal(result.complete, false);
  assert.deepEqual(result.duplicateIntervals, ["2026-12-02"]);
});

test("health endpoint reports service status without exposing secrets", async () => {
  const response = await worker.fetch(new Request("https://claimlens.test/health"), {
    COINGECKO_API_KEY: "test-secret",
    DB: {},
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.databaseConfigured, true);
  assert.equal(body.coingeckoKeyConfigured, true);
  assert.equal(JSON.stringify(body).includes("test-secret"), false);
});

test("verification endpoint rejects malformed JSON", async () => {
  const response = await worker.fetch(new Request("https://claimlens.test/v1/claims/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{not-json",
  }), {});
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.error, "INVALID_JSON");
});

test("verification endpoint rejects oversized request bodies", async () => {
  const response = await worker.fetch(new Request("https://claimlens.test/v1/claims/verify", {
    method: "POST",
    headers: { "content-type": "application/json", "content-length": "16385" },
    body: "{}",
  }), {});
  const body = await response.json();
  assert.equal(response.status, 413);
  assert.equal(body.error, "REQUEST_TOO_LARGE");
});

test("verification endpoint rejects malformed claims before contacting CoinGecko", async () => {
  const cases = [
    [{ metric: "unknown" }, /metric must be/],
    [{ metric: "price_return", asset: { network: "solana", address: "not-a-mint" }, from: "2026-12-01", to: "2026-12-03", claimedValue: 1 }, /valid base58 Solana mint/],
    [{ metric: "price_return", asset: { network: "solana", address: "So11111111111111111111111111111111111111112" }, from: "2026-12-03", to: "2026-12-01", claimedValue: 1 }, /to must be later/],
    [{ metric: "price_return", asset: { network: "solana", address: "So11111111111111111111111111111111111111112" }, from: "2026-12-01T12:00:00Z", to: "2026-12-03", claimedValue: 1 }, /aligned to 00:00:00 UTC/],
    [{ metric: "relative_return", asset: { network: "solana", address: "So11111111111111111111111111111111111111112" }, from: "2026-12-01", to: "2026-12-03", claimedValue: 1 }, /comparison mint address/],
  ];
  for (const [claim, expectedMessage] of cases) {
    const response = await worker.fetch(new Request("https://claimlens.test/v1/claims/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(claim),
    }), {});
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.match(body.message, expectedMessage);
  }
});

test("verification endpoint refuses a valid claim when the server key is absent", async () => {
  const claim = {
    metric: "price_return",
    asset: { network: "solana", address: "So11111111111111111111111111111111111111112" },
    from: "2026-12-01",
    to: "2026-12-03",
    claimedValue: 1,
  };
  const response = await worker.fetch(new Request("https://claimlens.test/v1/claims/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(claim),
  }), {});
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.equal(body.error, "COINGECKO_API_KEY_NOT_CONFIGURED");
});


test("natural-language parser extracts ticker, metric, percentage and seven-day window", () => {
  const parsed = extractTextClaims("$JUP gained 20% over the last 7 days.");
  assert.equal(parsed.metric, "price_return");
  assert.deepEqual(parsed.symbols, ["JUP"]);
  assert.equal(parsed.claimedValue, 20);
  assert.equal(parsed.windowDays, 7);
  assert.equal(parsed.operator, "eq");
  assert.match(parsed.from, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(parsed.to, /^\d{4}-\d{2}-\d{2}$/);
});

test("natural-language parser recognises volume-change claims", () => {
  const parsed = extractTextClaims("$WIF trading volume increased by 35% over the last 30 days.");
  assert.equal(parsed.metric, "volume_change");
  assert.deepEqual(parsed.symbols, ["WIF"]);
  assert.equal(parsed.claimedValue, 35);
  assert.equal(parsed.windowDays, 30);
});

test("natural-language parser recognises relative-performance claims", () => {
  const parsed = extractTextClaims("$JUP outperformed $SOL by 5% over the last 7 days.");
  assert.equal(parsed.metric, "relative_return");
  assert.deepEqual(parsed.symbols, ["JUP", "SOL"]);
  assert.equal(parsed.claimedValue, 5);
});

test("intent interpreter defaults timeframe and understands Sol by name", () => {
  const parsed=extractTextClaims("Sol is the best performing token on Solana.");
  assert.equal(parsed.intent,"rank_assets");
  assert.equal(parsed.metric,"price_return");
  assert.deepEqual(parsed.symbols,["SOL"]);
  assert.equal(parsed.windowDays,7);
  assert.equal(parsed.windowProvenance,"default");
  assert.equal(parsed.claimedValue,null);
  assert.equal(parsed.universe.scope,"top_pools_by_24h_volume");
});
test("ranking intent honours explicit timeframe and worst-performer direction", () => {
  const parsed=extractTextClaims("Is SOL the worst performing token on Solana over the last 30 days?");
  assert.equal(parsed.direction,"asc");
  assert.equal(parsed.windowDays,30);
  assert.equal(parsed.windowProvenance,"explicit");
});
test("numeric claims also receive a disclosed default timeframe", () => {
  const parsed=extractTextClaims("$JUP gained 20%.");
  assert.equal(parsed.intent,"evaluate_claim");
  assert.equal(parsed.windowDays,7);
  assert.equal(parsed.windowProvenance,"default");
});


test("text verification resolves a unique Solana ticker and returns evidence", async () => {
  const originalFetch = globalThis.fetch;
  const today = new Date(); today.setUTCHours(0,0,0,0);
  const to = new Date(today); to.setUTCDate(to.getUTCDate()-1);
  const from = new Date(to); from.setUTCDate(from.getUTCDate()-6);
  const baseline = new Date(from); baseline.setUTCDate(baseline.getUTCDate()-1);
  const rows = Array.from({length:8},(_,i)=>[Math.floor((baseline.getTime()+i*86400000)/1000),1,1,1,1,100]);
  globalThis.fetch = async (url, init) => {
    const parsed = new URL(url);
    assert.equal(new Headers(init.headers).get("x-cg-pro-api-key"), "test-key");
    if (parsed.pathname.endsWith("/onchain/search/pools")) {
      assert.equal(parsed.searchParams.get("network"), "solana");
      return Response.json({data:[{relationships:{base_token:{data:{id:"solana_TestMint111111111111111111111111111111"}}}}],included:[{type:"token",id:"solana_TestMint111111111111111111111111111111",attributes:{address:"TestMint111111111111111111111111111111",symbol:"JUP",name:"Jupiter"}}]});
    }
    if (parsed.pathname.includes("/ohlcv/day")) return Response.json({data:{attributes:{ohlcv_list:rows}}});
    throw new Error("Unexpected provider request: "+parsed.pathname);
  };
  try {
    const response = await worker.fetch(new Request("https://claimlens.test/v1/claims/verify-text", {
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({text:"$JUP gained 0% over the last 7 days."})
    }),{COINGECKO_API_KEY:"test-key"});
    const body = await response.json();
    assert.equal(response.status,200);
    assert.equal(body.status,"verified");
    assert.equal(body.interpretation.assets[0].symbol,"JUP");
    assert.equal(body.result.verdict,"SUPPORTED",JSON.stringify(body.result));
    assert.equal(body.result.evidence.coverage.complete,true);
  } finally { globalThis.fetch = originalFetch; }
});

test("text verification requests confirmation when a ticker maps to multiple Solana mints", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const parsed = new URL(url);
    assert.equal(parsed.pathname.endsWith("/onchain/search/pools"),true);
    return Response.json({data:[
      {relationships:{base_token:{data:{id:"solana_MintOne11111111111111111111111111111"}}}},
      {relationships:{base_token:{data:{id:"solana_MintTwo11111111111111111111111111111"}}}}
    ],included:[
      {type:"token",id:"solana_MintOne11111111111111111111111111111",attributes:{address:"MintOne11111111111111111111111111111",symbol:"ABC",name:"Alpha"}},
      {type:"token",id:"solana_MintTwo11111111111111111111111111111",attributes:{address:"MintTwo11111111111111111111111111111",symbol:"ABC",name:"Beta"}}
    ]});
  };
  try {
    const response=await worker.fetch(new Request("https://claimlens.test/v1/claims/verify-text",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({text:"$ABC gained 12% over the last 7 days."})
    }),{COINGECKO_API_KEY:"test-key"});
    const body=await response.json();
    assert.equal(response.status,200);
    assert.equal(body.status,"needs_confirmation");
    assert.equal(body.candidates[0].matches.length,2);
  } finally { globalThis.fetch=originalFetch; }
});


test("natural-language parser refuses compound claims rather than mislabelling them", () => {
  assert.throws(
    () => extractTextClaims("$JUP price rose 20% and volume increased 35% over the last 7 days."),
    /one measurable assertion at a time/
  );
});


test("streaming text verification emits real progress events before the final result", async () => {
  const originalFetch=globalThis.fetch;
  const today=new Date();today.setUTCHours(0,0,0,0);
  const to=new Date(today);to.setUTCDate(to.getUTCDate()-1);
  const from=new Date(to);from.setUTCDate(from.getUTCDate()-6);
  const baseline=new Date(from);baseline.setUTCDate(baseline.getUTCDate()-1);
  const rows=Array.from({length:8},(_,i)=>[Math.floor((baseline.getTime()+i*86400000)/1000),1,1,1,1,100]);
  globalThis.fetch=async(url)=>{
    const parsed=new URL(url);
    if(parsed.pathname.endsWith("/onchain/search/pools"))return Response.json({data:[{relationships:{base_token:{data:{id:"solana_TestMint111111111111111111111111111111"}}}}],included:[{type:"token",id:"solana_TestMint111111111111111111111111111111",attributes:{address:"TestMint111111111111111111111111111111",symbol:"JUP",name:"Jupiter"}}]});
    if(parsed.pathname.includes("/ohlcv/day"))return Response.json({data:{attributes:{ohlcv_list:rows}}});
    throw new Error("Unexpected provider request");
  };
  try{
    const response=await worker.fetch(new Request("https://claimlens.test/v1/claims/verify-text/stream",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({text:"$JUP gained 0% over the last 7 days."})}),{COINGECKO_API_KEY:"test-key"});
    assert.equal(response.status,200);
    assert.match(response.headers.get("content-type"),/text\/event-stream/);
    const body=await response.text();
    assert.match(body,/event: progress\ndata:/);
    assert.match(body,/event: result\ndata:/);
    assert.match(body,/"stage":"interpretation"/);
    assert.match(body,/"stage":"asset_resolution"/);
    assert.match(body,/"stage":"market_data"/);
    assert.match(body,/"stage":"coverage"/);
    assert.match(body,/"stage":"adjudication"/);
    assert.match(body,/"status":"verified"/);
  }finally{globalThis.fetch=originalFetch;}
});


test("CoinGecko search schema errors are explicit instead of appearing as empty token results", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ included: [] });
  try {
    const response = await worker.fetch(new Request("https://claimlens.test/v1/claims/verify-text", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "$JUP gained 12% over the last 7 days." })
    }), { COINGECKO_API_KEY: "test-key" });
    const body = await response.json();
    assert.equal(response.status, 502);
    assert.equal(body.error, "COINGECKO_SEARCH_SCHEMA_INVALID");
    assert.match(body.message, /data array is missing/);
  } finally { globalThis.fetch = originalFetch; }
});

test("CoinGecko OHLCV provider errors preserve status and actionable error code", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const parsed = new URL(url);
    if (parsed.pathname.endsWith("/onchain/search/pools")) {
      const id = "solana_TestMint111111111111111111111111111111";
      return Response.json({ data: [{ relationships: { base_token: { data: { id } } } }], included: [{ type: "token", id, attributes: { address: "TestMint111111111111111111111111111111", symbol: "JUP", name: "Jupiter" } }] });
    }
    if (parsed.pathname.includes("/ohlcv/day")) return Response.json({ status: { error_code: 429, error_message: "Rate limit exceeded" } }, { status: 429 });
    throw new Error("Unexpected provider request");
  };
  try {
    const response = await worker.fetch(new Request("https://claimlens.test/v1/claims/verify-text", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "$JUP gained 12% over the last 7 days." })
    }), { COINGECKO_API_KEY: "test-key" });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.error, "COINGECKO_RATE_LIMITED");
    assert.match(body.message, /Rate limit exceeded/);
  } finally { globalThis.fetch = originalFetch; }
});


test("Solana ranking universe uses CoinGecko top pools and deduplicates token mints", async () => {
  const originalFetch=globalThis.fetch;
  const mintA="So11111111111111111111111111111111111111112";
  const mintB="11111111111111111111111111111111";
  const calls=[];
  globalThis.fetch=async(url)=>{
    const parsed=new URL(url);calls.push(parsed);
    assert.equal(parsed.pathname,"/api/v3/onchain/networks/solana/pools");
    assert.equal(parsed.searchParams.get("include"),"base_token,quote_token");
    assert.equal(parsed.searchParams.get("sort"),"h24_volume_usd_desc");
    return Response.json({data:[{type:"pool",id:"pool-"+parsed.searchParams.get("page")}],included:[
      {type:"token",id:"solana_"+mintA,attributes:{address:mintA,symbol:"SOL",name:"Wrapped SOL"}},
      {type:"token",id:"solana_"+mintB,attributes:{address:mintB,symbol:"USD",name:"USD Token"}}
    ]});
  };
  try{
    const tokens=await fetchTopSolanaTokens({COINGECKO_API_KEY:"test-key",COINGECKO_API_BASE:"https://example.test/api/v3"},3);
    assert.equal(calls.length,3);
    assert.deepEqual(calls.map(x=>x.searchParams.get("page")),["1","2","3"]);
    assert.equal(tokens.length,2);
    assert.deepEqual(tokens.map(x=>x.symbol),["SOL","USD"]);
  }finally{globalThis.fetch=originalFetch;}
});


test("ranking intent accepts an explicit Solana mint address", () => {
  const mint="So11111111111111111111111111111111111111112";
  const parsed=extractTextClaims(mint+" is the best performing token on Solana.");
  assert.equal(parsed.intent,"rank_assets");
  assert.deepEqual(parsed.symbols,[mint]);
  assert.equal(parsed.windowDays,7);
});


test("ranking uses full-precision returns and deterministic mint-address tie breaks", () => {
  const rows = [
    { address: "MintC", returnPct: 1.0000002 },
    { address: "MintB", returnPct: 1.0000001 },
    { address: "MintA", returnPct: 1.0000001 },
  ];
  assert.deepEqual(sortRanking(rows, "desc").map((row) => row.address), ["MintC", "MintA", "MintB"]);
  assert.deepEqual(sortRanking(rows, "asc").map((row) => row.address), ["MintA", "MintB", "MintC"]);
});


test("ranking return window includes the prior daily close as its baseline", () => {
  const window = getRankingCandleWindow("2026-12-01", "2026-12-07");
  assert.equal(window.from.toISOString(), "2026-11-30T00:00:00.000Z");
  assert.equal(window.to.toISOString(), "2026-12-07T00:00:00.000Z");
  assert.equal(Math.round((window.to - window.from) / 86400000) + 1, 8);
});
