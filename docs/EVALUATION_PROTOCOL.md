# ClaimLens evaluation protocol

## Purpose

Evaluate ClaimLens as an intent-driven Solana market-analysis system. Keep deterministic unit fixtures, live provider smoke tests and independently labelled evaluation cases separate. Synthetic values must never be presented as market observations.

## Primary evaluation: natural-language ranking intent

The primary acceptance case is:

> “SOL is the best performing token on Solana.”

Expected interpretation:
- Intent: rank eligible Solana tokens by price performance.
- Target: SOL, resolved by mint identity rather than ticker text alone.
- Universe: tokens discovered from the documented CoinGecko Solana top-pools cohort.
- Metric: percentage price return.
- Timeframe: last 7 completed UTC days when omitted.
- Granularity: daily candles.
- Currency: USD.
- Result: ranked list with target membership, cohort size, exclusions, coverage and methodology.
- Controls: user can change timeframe and rerun.

This is an acceptance test for interpretation and workflow, not an assertion that SOL is currently the top performer. If SOL resolves ambiguously (for example, native SOL versus wrapped SOL), the system must surface the ambiguity rather than silently choose.

### Ranking correctness requirements

1. **Bounded universe disclosure:** The current discovery method reads the first three pages of CoinGecko's Solana top-pools endpoint (up to 60 pools before token deduplication). This is a sampled cohort, not every Solana token.
2. **Consistent observations:** All ranked assets must use the same completed UTC return window, daily granularity, USD denomination and return formula. For an N-day close-to-close return ending on the last completed UTC date, retrieve N+1 daily candles: the prior day's close is the baseline, followed by the N completed days.
3. **Pool scope:** Token OHLCV comes from the token's most liquid tracked pool; it is not an aggregate across all pools or venues. Disclose this in every result.
4. **Coverage discipline:** Exclude assets with incomplete daily histories from definitive ranking. Never substitute missing data with zero or treat missing data as proof of underperformance.
5. **Target membership:** Explicitly state whether the requested target appears in the discovered cohort. If absent, return an unverifiable/not-in-cohort result rather than claiming it ranked last.
6. **Reproducibility:** Persist the cohort, ranking rows, timeframe, formula, retrieval timestamp, source endpoint family and exclusions in report evidence.
7. **Stable ordering:** Sort by unrounded computed return; use a deterministic secondary key (mint address) for ties. Display precision must not alter rank order.
8. **Snapshot semantics:** Record when the top-pools cohort was discovered. A rerun is a new market-data and cohort snapshot, not a historical guarantee of what the universe contained earlier.

## Candidate Solana assets

The initial candidate set below can support targeted smoke/evaluation coverage. Mint identity is address-based; symbols and names are labels only.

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

This is a candidate list, not a guarantee that each asset is in the current top-pools cohort or has complete CoinGecko OHLCV history. Cross-check mint identity against authoritative token and issuer references before publishing an evaluation result.

## Ranking evaluation dataset target

Build at least **30 independently reviewed natural-language ranking cases** across at least **10 distinct Solana assets**. Include:
- Different target tokens and common aliases/tickers.
- Explicit timeframes (7, 14, 30 days) and omitted timeframes.
- Ranking phrasing variants (best performing, strongest return, top gainer, outperforming).
- Ambiguous symbols and native/wrapped asset collisions.
- Targets present in the sampled cohort and targets absent from it.
- Complete and incomplete OHLCV coverage.
- Empty/invalid requests and unsupported intent types.
- Timeframe changes followed by reruns.

Each case must record the raw user statement, expected intent, expected resolved mint or ambiguity, expected metric, expected timeframe/default, expected cohort semantics, expected outcome and reviewer notes. For quantitative correctness, independently recompute returns from the raw CoinGecko candles used by the service. Do not use ClaimLens's own verdict as the sole label.

## Legacy quantitative verification coverage

The Worker also retains three deterministic verification families:
- `price_return`: first-to-last daily close return over an inclusive UTC date range.
- `volume_change`: summed USD-denominated daily OHLCV volume versus the immediately preceding equal-length period.
- `relative_return`: percentage-point spread between two token returns over the same aligned daily window.

The earlier 30-case target (10 cases per family across 10 assets) remains useful as a secondary benchmark, but it is separate from the primary natural-language ranking evaluation. For every case, store the mint address(es), UTC interval, operator, claimed value, tolerance, endpoint family, retrieval timestamp, raw observation, independently calculated expected value, candle coverage, pool scope and label provenance.

## Separate test layers

1. **Unit fixtures:** Synthetic candle arrays for arithmetic, ordering, UTC boundaries, missing/duplicate intervals, ties and stable sorting. Fixtures are not live market evidence.
2. **Intent/parser tests:** Natural-language variants, entity resolution, ambiguity, defaults, timeframe overrides and unsupported requests.
3. **API contract tests:** Malformed JSON, oversized bodies, invalid mint addresses, invalid date windows, missing credentials, provider errors and schema changes.
4. **Live smoke tests:** Real API calls through the deployed Worker to confirm CoinGecko connectivity, response parsing and D1 persistence. These are operational checks, not an independent accuracy benchmark.
5. **Held-out evaluation set:** The independently labelled cases above. Keep them separate from unit fixtures and do not tune methodology to held-out labels.

## Labeling rules

- **Correctly ranked:** Target position matches an independently recomputed ranking within the declared cohort and scope.
- **Correctly unresolved:** Ambiguity, absence from cohort or incomplete data is surfaced without a fabricated ranking.
- **Incorrect:** Wrong mint, wrong intent, inconsistent time window, calculation error, unstable ordering or unsupported definitive claim.
- **Unverifiable:** Raw observations or coverage are insufficient to independently establish the expected result.
- Do not use synthetic fixtures as live evaluation examples.
- Do not infer a market claim from a token's symbol or narrative; quantitative results must be address-bound.

## Current status

The evaluation protocol and candidate asset list are established. The independently labelled 30-case live ranking set is **not yet complete**. External end-to-end provider smoke testing must also be recorded separately; deployment status and unit-test success do not establish live CoinGecko connectivity. Do not report either item as complete until the underlying evidence has been collected and reviewed.
