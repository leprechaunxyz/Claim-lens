# ClaimLens

**Verify crypto-market claims against data. Show the evidence.**

ClaimLens is a CoinGecko-powered, Solana-first market-claim verification and evidence platform. It turns quantified statements about crypto assets and markets into reproducible, source-linked assessments.

A user pastes the original natural-language statement. ClaimLens extracts the metric, percentage, timeframe and token references; resolves ticker symbols against CoinGecko's Solana onchain search; checks ambiguity; retrieves token OHLCV; applies deterministic calculations; and returns a verdict with an inspectable evidence trail. Manual mint entry and metric/date forms are not the primary user journey.

> **Core promise:** Turn “trust this market claim” into “inspect the data and reproduce the calculation.”

## Live application — Cloudflare staging

- Frontend: https://claimlens.pages.dev
- API: https://claimlens-api.leprechaunxyz.workers.dev
- API health: https://claimlens-api.leprechaunxyz.workers.dev/health

The frontend and API remain on Cloudflare during active development. Vercel is reserved for the final product deployment.

## Product documentation

- [Full product specification](docs/PRODUCT_SPEC.md)
- [MVP targets — hackathon delivery](docs/MVP_TARGETS.md)
- [Architecture and implementation plan](docs/ARCHITECTURE.md)
- [CoinGecko × Superteam hackathon brief](docs/HACKATHON_BRIEF.md)
- [CoinGecko Analyst access restrictions](docs/COINGECKO_ACCESS.md)
- [Evaluation protocol and multi-asset test plan](docs/EVALUATION_PROTOCOL.md)

## Current MVP

The live application supports three deterministic claim families:

1. `price_return` — first-to-last daily close return over an inclusive UTC date range.
2. `volume_change` — summed USD-denominated daily OHLCV volume versus the immediately preceding equal-length period.
3. `relative_return` — percentage-point spread between two token returns over the same aligned daily window.

The primary UI is a single paste-claim box. The natural-language parser currently supports percentage-based price-return, volume-change and relative-return statements with explicit daily timeframes. Ticker matches are resolved against Solana tokens; ambiguous matches require confirmation. The structured `/v1/claims/verify` endpoint remains available for programmatic use. Missing daily candles prevent a definitive supported/contradicted result.

Verification uses a streamed Server-Sent Events endpoint (`/v1/claims/verify-text/stream`) so the UI can show actual backend stages: claim interpretation, Solana asset resolution, methodology selection, CoinGecko history retrieval, coverage audit and deterministic adjudication. This is not a simulated loading animation; each stage is emitted by the Worker as it runs. Provider errors include a diagnostic message and HTTP status where available.

### Data scope

The CoinGecko token OHLCV endpoint selects the token's most liquid tracked pool. It is not an aggregate across all pools or venues. This limitation is disclosed in every result. Some mint addresses may have short or incomplete tracked-pool history and will correctly return UNVERIFIABLE.

## Verification and tests

- Live API smoke tests passed for all three claim families using JUP and WIF Solana mint addresses.
- Live tests confirmed complete seven-candle coverage for the tested window and persisted evidence report IDs in D1.
- Baseline Worker methodology tests: 10 passing before the latest coverage/API edge-case additions.
- Six additional coverage and API contract tests have been added; automated CI verification is pending.
- Frontend JavaScript syntax check: passed.

Run the Worker unit tests:

```bash
cd worker
npm test
```

## Architecture

**GitHub source → Cloudflare Pages frontend + Cloudflare Worker API + D1.**

- Cloudflare Pages temporarily hosts the static frontend during development.
- Cloudflare Worker owns the CoinGecko API integration, validation, deterministic calculations and report persistence.
- D1 stores report metadata and evidence.
- The frontend calls the Worker directly using streamed progress events; no CoinGecko credential is sent to the browser.
- Vercel is reserved for the final product deployment.

## Data attribution and security

- The interface displays **“Data by CoinGecko API”**.
- The CoinGecko API key is stored only as the Cloudflare Worker secret `COINGECKO_API_KEY`.
- Never commit, share, publish, resell or expose the key.
- Complimentary Analyst access is for this hackathon project only and ends **31 December 2026**. See [the access terms](docs/COINGECKO_ACCESS.md).
- Respect CoinGecko rate limits, API Terms of Service and data licensing.
- The app is an evidence tool, not an investment recommendation.

## Hackathon

CoinGecko × Superteam Long Tail — submission deadline **15 December 2026, 23:59 UTC**. Current target track: **Analytics, Data & Media**. See [the hackathon brief](docs/HACKATHON_BRIEF.md).
