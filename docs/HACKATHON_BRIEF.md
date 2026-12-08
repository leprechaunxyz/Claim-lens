# CoinGecko × Superteam Long Tail Hackathon — project brief

This file captures the hackathon requirements and project decisions currently available to the ClaimLens build team. Treat the official submission portal and current organizer instructions as authoritative if anything changes.

## Event and deadline

- Hackathon: CoinGecko × Superteam **Long Tail**.
- Submission deadline: **15 December 2026, 23:59 UTC**.
- Submission destination: Superteam Earn.
- ClaimLens is being built as one project for one primary track.

## Tracks and selection

Eligible tracks recorded for this project:
- Analytics, Data & Media
- AI Agents
- Consumer Apps
- Trading & Financial Markets

Sika Mobile Apps is excluded from the eligible track set recorded here.

**Chosen track: Analytics, Data & Media.** This is the current project decision because ClaimLens is fundamentally a market-data analysis, quantitative claim verification and evidence product. Do not submit the same project to multiple tracks unless the organizers explicitly permit it.

## Core hackathon fit requirements

- CoinGecko data must be central to the product, not a decorative or incidental API call.
- Solana must be central through a meaningful Solana token/mint, onchain market-data, wallet, transaction, payment or Solana-program workflow. ClaimLens uses Solana mint addresses and CoinGecko onchain token/pool data as a first-class workflow.
- Every screen that displays CoinGecko data must show the attribution **“Data by CoinGecko API”**.
- Do not expose API credentials in client-side code, public repositories, logs, screenshots or demo recordings.
- Do not fabricate API results, demo data presented as live data, benchmark results or product capabilities.
- Build and submit a working product with a public GitHub repository, clear README and a short end-to-end demo video. Explain how CoinGecko is central and how Solana is used.

## Complimentary Analyst API access

See [docs/COINGECKO_ACCESS.md](./COINGECKO_ACCESS.md) for the full access restrictions recorded from the access email.

Summary:
- Analyst access is complimentary for this team's own hackathon project.
- Access ends **31 December 2026**.
- Do not share, sell, publish or expose the key; do not resell CoinGecko data.
- Do not request multiple keys, abuse access or work around rate limits.
- CoinGecko may revoke access for violations of these terms or its API Terms of Service.
- Keep the key server-side as the Cloudflare Worker secret `COINGECKO_API_KEY`.
- Respect actual plan entitlements, rate limits, attribution and data licensing.

## ClaimLens submission positioning

ClaimLens is a CoinGecko-powered, Solana-first platform for verifying quantitative crypto-market claims. It parses a claim, resolves the asset and scope, retrieves relevant market/onchain data, validates coverage and timestamps, calculates deterministically, and returns an explainable verdict with reproducible evidence.

Current MVP claim families:
1. Historical price return.
2. Historical volume change over equal-length periods.
3. Relative return between two assets over aligned time windows.

The verdict model includes SUPPORTED, CONTRADICTED, PARTIALLY SUPPORTED, UNVERIFIABLE, AMBIGUOUS and STALE. Missing or incomplete data must never be treated as proof that a claim is true or false. LLMs may parse and explain; tested deterministic code decides numerical outcomes.

## Submission and quality gates

- Demonstrate the full user journey from claim submission to evidence report.
- Include source, retrieval/data timestamps, formula, coverage, missing intervals and caveats in evidence.
- Validate endpoint availability and actual Analyst entitlements for the selected Solana assets.
- Test supported, contradicted, ambiguous and missing-data cases; report actual results only.
- Keep CoinGecko attribution visible wherever CoinGecko data appears.
- Ensure the deployed application and repository contain no API key or other secret.
- Clearly disclose limitations, including whether data is token-wide or from a specific pool/venue.

## Build pipeline decision

GPT/coding agent → GitHub source of truth → Cloudflare-first backend development and data services → Vercel frontend deployment once the backend is stable. CoinGecko credentials and data retrieval remain server-side on Cloudflare.

## Source and completeness note

This is a project-side record of the hackathon facts and constraints already available in the working context. It is not represented as a verbatim copy of the complete organizer brief. If the organizers publish additional scoring rubrics, track-specific requirements, eligibility conditions or submission fields, add them here before final submission.
