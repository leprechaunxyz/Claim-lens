# ClaimLens Cloudflare Worker

## Current scope

The API verifies three structured Solana token claim families using CoinGecko Onchain token OHLCV:

- `price_return`
- `volume_change` (sum of daily OHLCV USD volume over equal-length periods)
- `relative_return` (percentage-point return spread between two tokens)

The token OHLCV endpoint uses the token's most liquid tracked pool. Results must not be described as aggregate volume or liquidity across every pool.

## Routes

- `GET /health`
- `POST /v1/claims/verify`

## Required bindings and secrets

- D1 binding: `DB` → `claimlens-db`
- Worker secret: `COINGECKO_API_KEY` (Pro API key)
- Optional variable: `COINGECKO_API_BASE` (defaults to `https://pro-api.coingecko.com/api/v3`)

The token-address OHLCV endpoint is documented for Analyst plan and above. The deployed Worker has successfully authenticated to the endpoint and returned OHLCV data for several established Solana mints.

## Request example

```json
{
  "metric": "price_return",
  "asset": {
    "network": "solana",
    "address": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"
  },
  "from": "2026-12-01",
  "to": "2026-12-07",
  "claimedValue": 20,
  "operator": "gte",
  "tolerance": 0.5
}
```

Dates are inclusive UTC calendar dates. Both boundaries must be UTC midnight. The `to` date must be complete (not today). The maximum window is 180 inclusive daily candles.

## Methodology

- Price return: `((last daily close / first daily close) - 1) × 100`.
- Volume change: compare the sum of daily USD-denominated OHLCV volume for the current inclusive date range against the immediately preceding equal-length range. The two periods are fetched separately so each provider request stays within the six-month OHLCV history window.
- Relative return: calculate each token's return from the same first and last daily candle timestamps, then subtract benchmark return from asset return in percentage points.
- Coverage: every expected daily timestamp must be present. Missing intervals produce UNVERIFIABLE; the engine does not accept an 80% coverage threshold.
- Scope: token OHLCV comes from the token's most liquid tracked pool, not every pool/venue.
- Daily candles cannot substantiate intraday claims.
- Zero/invalid denominators or unmatched relative-return boundaries produce UNVERIFIABLE.

## Live environment

- Worker: https://claimlens-api.leprechaunxyz.workers.dev
- Health route: https://claimlens-api.leprechaunxyz.workers.dev/health
- D1 database: `claimlens-db` (binding name: `DB`)
- Worker name: `claimlens-api`

Health has been verified: Worker, D1 binding and CoinGecko secret are configured. Live API smoke tests for price return, volume change and relative return all returned valid results for JUP/WIF over the tested seven-day period.

## Tests

Run:

```bash
cd worker
npm test
```

The Node test suite covers price return, volume change, relative-return alignment, complete/incomplete daily coverage, volume summation and tolerance-aware operators (10 tests).

## Credential and access policy

The CoinGecko key must remain a Cloudflare Worker secret named `COINGECKO_API_KEY`. Never put it in the browser, logs, chat or GitHub. The complimentary Analyst access is restricted to this hackathon project, cannot be shared/resold or used to resell CoinGecko data, must not be abused or rate-limit evaded, and expires **31 December 2026**. See [../docs/COINGECKO_ACCESS.md](../docs/COINGECKO_ACCESS.md).
