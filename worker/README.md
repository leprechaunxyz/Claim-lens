# ClaimLens Cloudflare Worker

## Current scope

The first API slice verifies three structured Solana token claim families using CoinGecko Onchain token OHLCV:

- `price_return`
- `volume_change` (sum of daily OHLCV volume over equal-length periods)
- `relative_return` (percentage-point return spread between two tokens)

The token OHLCV endpoint uses the token's most liquid tracked pool. Results must not be described as aggregate volume or liquidity across every pool.

## Routes

- `GET /health`
- `POST /v1/claims/verify`

## Required bindings and secrets

- D1 binding: `DB` → `claimlens-db`
- Worker secret: `COINGECKO_API_KEY` (Pro API key)
- Optional variable: `COINGECKO_API_BASE` (defaults to `https://pro-api.coingecko.com/api/v3`)

The token-address OHLCV endpoint is documented for Analyst plan and above. Confirm actual account access before relying on it in the demo.

## Example request

```json
{
  "metric": "price_return",
  "asset": {
    "network": "solana",
    "address": "So11111111111111111111111111111111111111112"
  },
  "from": "2026-11-01",
  "to": "2026-12-01",
  "claimedValue": 20,
  "operator": "gte",
  "tolerance": 0.5
}
```

All date boundaries must be UTC midnight because this first implementation uses daily candles. Windows are limited to 180 days per request. The API returns UNVERIFIABLE when required candle coverage is insufficient.

## Methodology caveats

- Price return uses first and last daily close in the requested interval.
- Volume change sums daily candle volume in the current interval and the immediately preceding equal-length interval.
- Relative return compares two token returns over identical dates.
- The OHLCV source is CoinGecko's most-liquid-pool token endpoint; it is not a sum across all pools.
- Daily candles cannot substantiate intraday claims.
- Missing data is never interpreted as a contradiction.


## Deployed development environment

- Worker: https://claimlens-api.leprechaunxyz.workers.dev
- Health route: https://claimlens-api.leprechaunxyz.workers.dev/health
- D1 database: `claimlens-db` (binding name: `DB`)
- Worker name: `claimlens-api`

The Worker is deployed and the D1 binding and schema are configured. The runtime health route still needs a direct HTTP smoke test.

## Add the CoinGecko secret

The verification route requires a CoinGecko Pro API key. Add it in the Cloudflare dashboard:

1. Open **Workers & Pages** → **claimlens-api**.
2. Open **Settings** → **Variables and Secrets**.
3. Add a secret named `COINGECKO_API_KEY` and paste the Pro API key value.
4. Save and redeploy/restart the Worker if the dashboard prompts you.

Do not commit the key or send it in chat. The Worker uses the Pro API base URL by default and sends the key in the `x-cg-pro-api-key` header.
