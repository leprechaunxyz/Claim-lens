import test from "node:test";
import assert from "node:assert/strict";
import { assessCoverage, evaluateOperator, sumVolume } from "../src/index.js";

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
