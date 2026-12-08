# ClaimLens

**Verify crypto-market claims against data. Show the evidence.**

ClaimLens is a CoinGecko-powered market-claim verification and evidence platform. It turns quantified statements about crypto assets and markets into reproducible, source-linked assessments.

A user submits a claim such as “SOL gained more than 20% over the last 30 days.” ClaimLens identifies the asset, metric, timeframe and scope; retrieves the relevant market data; applies explicit, deterministic calculations; and returns a verdict with an inspectable evidence trail.

> **Core promise:** Turn “trust this market claim” into “inspect the data and reproduce the calculation.”

## Product status

ClaimLens is in early implementation. The competitive differentiation hypothesis is not yet proven. We will not claim novelty or superiority until a controlled comparison supports it.

## Product documentation

- [Full product specification](docs/PRODUCT_SPEC.md)
- [MVP targets — hackathon delivery](docs/MVP_TARGETS.md)
- [Architecture and implementation plan](docs/ARCHITECTURE.md)

## Core principles

- CoinGecko is the primary market-data provider and a core analytical dependency.
- Solana assets and onchain market data are first-class use cases.
- LLMs may extract and explain claims; deterministic code calculates and adjudicates them.
- Missing or incomplete data must never be treated as proof that a claim is true or false.
- Every verdict must expose its source, timestamps, coverage, formula, tolerance and caveats.
- CoinGecko attribution must appear wherever its data is displayed.
- API keys and credentials must remain server-side and out of Git.

## Planned technology path

**GPT / coding agent → GitHub → Cloudflare-first backend development → Vercel frontend deployment.**

The Cloudflare Worker will own the API, CoinGecko integration and deterministic verification. Vercel is the intended final frontend deployment target.

## Development status

- [x] Full product specification defined in Notion
- [x] Public GitHub repository created
- [x] Product and MVP documentation committed
- [ ] CoinGecko endpoint access and limits validated
- [x] Cloudflare Worker scaffold deployed to Cloudflare
- [x] Initial deterministic claim-verification API implemented (needs live endpoint testing)
- [x] D1 report persistence schema applied
- [ ] Labelled evaluation set and correctness tests
- [ ] Frontend and end-to-end demo

## Security

Never commit .env files, API keys, access tokens or private credentials. Use Cloudflare secrets for server-side credentials.
