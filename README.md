# ClaimLens

**Turn natural-language market statements into inspectable, reproducible market analysis.**

ClaimLens is a CoinGecko-powered, Solana-first market analytics and evidence platform. A user states an idea in ordinary language; ClaimLens interprets the intent, resolves the relevant asset or universe, selects a disclosed methodology and timeframe, retrieves market data, and returns an auditable result.

The product is intent-driven rather than template-driven. For example, “SOL is the best performing token on Solana” is interpreted as a request to rank eligible Solana assets by price return. If no period is supplied, the current default is the last **7 completed UTC days**. The selected period can be changed and rerun.

> **Core promise:** Say what you want to know. Inspect how ClaimLens interpreted it, what data it used, and how it reached the result.

## Live application

- Frontend: https://claimlens.pages.dev
- API: https://claimlens-api.leprechaunxyz.workers.dev
- API health: https://claimlens-api.leprechaunxyz.workers.dev/health

The active development environment is Cloudflare Pages + Workers + D1. Vercel is reserved for final product deployment.

## Current MVP

### Intent-driven Solana ranking

The current primary workflow:
1. Accepts a natural-language market statement.
2. Interprets ranking intent and resolves the target token against CoinGecko Onchain data.
3. Uses the last 7 completed UTC days when no timeframe is specified.
4. Discovers a bounded cohort from the first three pages of CoinGecko's Solana top-pools endpoint (up to 60 pools before token deduplication).
5. Uses daily USD OHLCV from the most-liquid tracked pool per token.
6. Calculates comparable price returns over the same UTC window and ranks eligible tokens.
7. Discloses the cohort scope, target membership, exclusions, data coverage, formula, source and retrieval context.
8. Lets users change the timeframe (7, 14, 30, 60 or 90 days) and rerun.

The cohort is **not the complete Solana token universe**. Results are described as rankings among eligible tokens analysed. Tokens without sufficient daily history are excluded from ranking and disclosed; missing coverage is not treated as evidence of poor performance.

### Other supported analysis

The Worker retains deterministic verification for:
- `price_return` — first-to-last daily close return over an inclusive UTC date range.
- `volume_change` — summed USD-denominated daily OHLCV volume versus the immediately preceding equal-length period.
- `relative_return` — percentage-point spread between two token returns over the same aligned daily window.

The structured `/v1/claims/verify` endpoint remains available. Natural-language analysis is exposed through `/v1/claims/verify-text` and the streamed `/v1/claims/verify-text/stream` endpoint.

## Data scope and methodology

CoinGecko Onchain token OHLCV is sourced from each token's most liquid tracked pool. It is **not** an aggregation across every pool or venue. The ranking universe is discovered from a bounded snapshot of top Solana pools, not every token on Solana. Daily candles are aligned to completed UTC dates. Incomplete histories are excluded from definitive ranking claims.

The language interpreter proposes an analysis plan; deterministic Worker code performs provider retrieval, coverage checks, calculations and ranking. User-visible evidence distinguishes inferred parameters and defaults from known data and limitations.

## Verification and tests

- Frontend JavaScript syntax check passed.
- Worker automated test suite: **32 passed, 0 failed** on the current intent-engine build.
- Cloudflare Worker deployment completed with 100% traffic; the CoinGecko secret and D1 binding were preserved.
- Cloudflare Pages production deployment completed successfully for the same source commit.
- External live end-to-end CoinGecko ranking retrieval has **not yet been independently confirmed** from the connected execution environment. Deployment success and unit tests are not represented as proof of provider connectivity.

Run Worker unit tests:

```bash
cd worker
npm test
```

## Architecture

**GitHub source → Cloudflare Pages frontend + Cloudflare Worker API + D1.**

- Cloudflare Pages hosts the frontend.
- Cloudflare Worker owns intent interpretation, validation, CoinGecko API integration, deterministic calculations and report persistence.
- D1 stores report metadata and evidence, including ranking rows.
- The CoinGecko credential remains server-side as the Worker secret `COINGECKO_API_KEY`; it is never sent to the browser.

## Data attribution and security

- Every screen displaying CoinGecko data must show **“Data by CoinGecko API”**.
- Never commit, share, publish, resell or expose the API key.
- Complimentary Analyst API access for the hackathon ends **31 December 2026**. See [CoinGecko access terms](docs/COINGECKO_ACCESS.md).
- Respect CoinGecko rate limits, API Terms of Service and data licensing.
- ClaimLens is an evidence and analytics tool, not an investment recommendation.

## Product documentation

- [Product specification](docs/PRODUCT_SPEC.md)
- [Intent engine](docs/INTENT_ENGINE.md)
- [MVP targets](docs/MVP_TARGETS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Hackathon brief](docs/HACKATHON_BRIEF.md)
- [Evaluation protocol](docs/EVALUATION_PROTOCOL.md)

## Hackathon

CoinGecko × Superteam Long Tail — submission deadline **15 December 2026, 23:59 UTC**. Target track: **Analytics, Data & Media**.
