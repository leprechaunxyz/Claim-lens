# ClaimLens evaluation protocol

## Purpose

Build an auditable evaluation set for the MVP's three supported claim families. This document separates deterministic unit-test fixtures from live CoinGecko observations so synthetic values are never presented as market data.

## Asset universe

The initial candidate universe contains ten Solana mint addresses. Mint identity is address-based; symbols and names are labels only.

| Asset | Mint address |
| --- | --- |
| wSOL | So11111111111111111111111111111111111111112 |
| USDC | EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v |
| USDT | Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB |
| JUP | JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN |
| BONK | DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 |
| PYTH | HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3 |
| JTO | jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL |
| WIF | EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm |
| RAY | 4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R |
| WLFI | WLFinEv6ypjkczcS83FZqFpgFZYwQXutRbxGe7oC16g |

Address reference used for this initial candidate list: [Solscanner's Solana token mint reference](https://solscanner.org/solana-token-addresses). Cross-check token identity against the [Solana Explorer token verification guidance](https://solana.com/developers/docs/tokens/how-to-verify-a-token) and issuer documentation where available before using an asset in a published evaluation result. This list is a candidate universe, not a guarantee that every token has complete CoinGecko OHLCV history.

## Dataset composition target

Minimum target: **30 labelled claim cases across at least 10 distinct Solana assets**.

- 10 price_return cases, distributed across the candidate assets.
- 10 volume_change cases, distributed across the candidate assets.
- 10 relative_return cases, using aligned asset pairs drawn from the candidate universe.
- Include both SUPPORTED and CONTRADICTED outcomes where the selected data supports them.
- Include UNVERIFIABLE cases for genuine missing or sparse coverage; do not relabel these as contradictions.
- Keep the evaluation period to completed UTC daily candles and within the API's 180-day request limit.

## Required fields per live case

Each row in the eventual machine-readable dataset must include:

- Stable case ID and creation timestamp.
- Claim family, Solana mint address(es), UTC window, operator, claimed value and tolerance.
- CoinGecko endpoint family and retrieval timestamp.
- Raw observed value returned by the deployed verifier.
- Expected verdict and independent expected calculation.
- Coverage metadata, including expected and returned candles and missing intervals.
- Selected-pool scope disclosure.
- Label provenance and reviewer notes.

A case is not labelled merely by copying ClaimLens's verdict. The expected value must be independently recomputed from the returned OHLCV candles using the documented formula. Preserve the raw candle response or an appropriately licensed evidence reference so the calculation can be reproduced.

## Labeling rules

- SUPPORTED: independently calculated observation satisfies the submitted operator and tolerance.
- CONTRADICTED: complete, valid data independently demonstrates that the submitted condition is false.
- UNVERIFIABLE: incomplete coverage, invalid boundaries, missing baseline, or other insufficient evidence prevents a defensible determination.
- Do not use synthetic fixtures as live evaluation examples.
- Do not infer a market claim from a token's symbol or narrative; every claim must be quantitative and address-bound.

## Separate test layers

1. **Unit fixtures:** synthetic candle arrays used only to test arithmetic, date coverage, duplicate timestamps, and boundary conditions.
2. **API contract tests:** malformed JSON, oversized bodies, invalid mint addresses, invalid date windows, unsupported metrics, missing comparison assets, and missing server credentials.
3. **Live smoke tests:** a small number of real API calls to confirm provider connectivity and D1 persistence. These are operational checks, not an independent accuracy benchmark.
4. **Held-out evaluation set:** the 30+ independently labelled cases described above. Keep this separate from the unit fixtures and do not tune the methodology to the held-out labels.

## Current status

The asset candidate list and labeling protocol are established. The 30-case independently labelled live set is **not yet complete**. It must not be reported as complete until the raw observations and independent calculations have been collected and reviewed.
