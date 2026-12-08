# Architecture and Implementation Plan

## System direction

**GPT / coding agent → GitHub source of truth → Cloudflare-first backend development → Vercel frontend deployment.**

Cloudflare is the first implementation and backend platform. Vercel is the intended final frontend deployment target; the API and data orchestration remain on Cloudflare.

## Proposed architecture

### Frontend
- TypeScript web application.
- Claim submission, claim correction, verdict display, evidence explorer and saved reports.
- Responsive desktop/mobile layouts.
- Connects to the Cloudflare Worker API.
- Final production frontend deployed to Vercel.

### Cloudflare Worker API
- API and orchestration layer.
- Server-side CoinGecko client; credentials stored as Worker secrets.
- Request validation, rate limiting, caching and request tracing.
- Deterministic calculation and adjudication modules.
- Stable JSON contract for frontend and future agent/API clients.

### Persistence
- **D1:** claims, structured analyses, report metadata and methodology versions.
- **KV:** short-lived cache entries and low-latency lookups where appropriate.
- **R2:** only if user files or generated artifacts become necessary and permitted.
- **Queues / Workflows:** only when asynchronous batch processing or scheduled monitoring justifies them.

Avoid adding infrastructure before the workload requires it.

## Verification pipeline

1. Parse the submitted statement into a structured claim.
2. Resolve asset identity using CoinGecko ID and/or chain + contract/mint address.
3. Resolve metric, operator, value, timeframe, benchmark and market scope.
4. Validate endpoint support and required historical coverage.
5. Retrieve CoinGecko observations.
6. Validate timestamps, granularity, freshness and missing intervals.
7. Calculate the observed metric with a versioned deterministic formula.
8. Compare the observed result with the claim using a metric-specific tolerance.
9. Return a verdict and evidence metadata.
10. Persist a reproducible report record.

The LLM may extract, classify and explain. It must not be the authority for arithmetic or verdicts.

## Verdicts

- **SUPPORTED:** data satisfies the claim within the declared tolerance and scope.
- **CONTRADICTED:** sufficiently complete data conflicts with the claim beyond tolerance.
- **PARTIALLY SUPPORTED:** only some components or portions of the interval are supported.
- **UNVERIFIABLE:** required data is unavailable, incomplete, unsupported or outside accessible history.
- **AMBIGUOUS:** asset, metric, timeframe, benchmark or scope cannot be uniquely interpreted.
- **STALE:** available data is too old for the stated point-in-time assertion.

Missing data must never be interpreted as evidence of truth or falsity.

## Evidence report contract

Every verdict should expose:
- Original and normalised claim.
- Verdict and explanation.
- Asset identifiers and market scope.
- Provider and endpoint family.
- Retrieval timestamp and source data timestamps.
- Requested versus available coverage.
- Granularity and missing intervals.
- Formula, inputs, output and tolerance.
- Caveats and methodology version.
- Stable report identifier.

Do not redistribute raw CoinGecko datasets beyond the applicable licence. Use allowed derived values, limited supporting excerpts and source metadata.

## Data correctness requirements

- Distinguish aggregated coin-level data from an individual DEX pool.
- Never present one pool's liquidity as total token liquidity.
- Align currencies and time windows before comparisons.
- Normalise timestamps to UTC.
- Disclose actual granularity and missing history.
- Do not claim historical category percentiles without defensible historical cohort membership.
- Do not infer historical executable prices from current quotes.
- Verify endpoint access, rate limits, plan permissions, licensing and attribution before relying on an endpoint.
- Display “Data by CoinGecko API” wherever CoinGecko data appears.

## Security and privacy

- Keep CoinGecko API keys server-side as Cloudflare secrets.
- Never commit .env, credentials, access tokens or production keys.
- Redact secrets from logs.
- Validate inputs and impose size/rate limits.
- Keep submitted content private by default.
- Make public report sharing explicit.
- Minimise retention of source text and uploaded documents.
- No wallet signing, custody or transaction execution is required for the core product.

## Deployment sequence

1. Inspect repository and choose the current Cloudflare-recommended CLI/tooling.
2. Build and test the Worker API and deterministic engine.
3. Configure secrets in Cloudflare; never in Git.
4. Run local tests and Cloudflare preview deployments.
5. Connect the frontend to the stable Worker API.
6. Deploy the frontend to Vercel when ready.
7. Add production monitoring, rate limits and rollback procedures.

For a new Cloudflare project, use current recommended tooling unless repository inspection reveals an existing Wrangler setup. Do not add Wrangler configuration by default.

## Initial implementation order

1. Confirm CoinGecko plan, endpoints, historical coverage and Solana asset resolution.
2. Scaffold the Worker and health endpoint.
3. Implement typed claim schema and deterministic calculation functions.
4. Implement CoinGecko API client and normalised data adapters.
5. Add coverage/freshness validation and verdict engine.
6. Add D1 report persistence.
7. Add API integration tests and labelled test fixtures.
8. Build the minimal frontend and evidence report.
9. Validate against ClaimChain using a fair labelled benchmark.


## Provisioned development resources (2026-12-08)

- Cloudflare Worker: `claimlens-api`
- Worker endpoint: https://claimlens-api.leprechaunxyz.workers.dev
- Cloudflare D1 database: `claimlens-db`
- D1 binding: `DB`
- Worker Logs and Traces: enabled
- CoinGecko credential: not yet configured; add `COINGECKO_API_KEY` as a Worker secret before live verification.

The Worker deployment and D1 schema were created from source committed to GitHub. A direct public HTTP smoke test remains outstanding.
