import test from "node:test";
import assert from "node:assert/strict";
import { assessCoverage, evaluateOperator, sumVolume, calculatePriceReturn, calculateVolumeChange, calculateRelativeReturn } from "../src/index.js";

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
