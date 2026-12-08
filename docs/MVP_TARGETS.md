# MVP Targets — Hackathon Delivery

The MVP is a deliberately narrow, working slice of the full ClaimLens product. It must demonstrate the central product promise end to end. These are targets to validate, not results to claim in advance.

## MVP user journey

1. User pastes one or more quantitative crypto-market claims.
2. User selects or confirms a Solana asset using its mint address.
3. ClaimLens extracts the metric, value, timeframe and comparison.
4. The backend fetches supported CoinGecko market/onchain history.
5. Deterministic code calculates the observed result.
6. The user receives a verdict and evidence report showing formula, timestamps, source, coverage and caveats.

## MVP claim families

Prioritise claims that can be verified reliably with confirmed CoinGecko API access:

- Historical price return over a supported period.
- Historical volume change over comparable periods.
- Asset A versus asset B return over the same interval.
- Current or historical market-cap claims where data is available.
- Selected Solana token/pool volume and liquidity claims where the relevant endpoint supports the asset and timeframe.

Do not include historical category-percentile claims unless historical cohort membership can be reconstructed reliably.

## MVP screens

1. Landing / claim input.
2. Asset and claim confirmation.
3. Verification progress / loading state.
4. Verdict and evidence report.
5. Methodology / limitations view.

## MVP technical scope

- Cloudflare Worker API.
- CoinGecko API integration with server-side secrets.
- Deterministic claim calculation and verdict engine.
- Minimal D1 persistence for reports and metadata.
- KV caching only where appropriate.
- Natural-language extraction and CoinGecko-backed Solana ticker resolution in the Worker.\n- Paste-first frontend connected to the text-verification API; structured inputs remain a programmatic/internal capability.
- Vercel production frontend deployment after the Cloudflare API is stable.
- README, setup instructions, test suite and demo-ready sample claims.

## Acceptance targets

- Support at least **3 clearly defined claim families** end to end.
- Test against a labelled set of at least **30 claims across at least 10 Solana assets**, including correct, incorrect, ambiguous and unsupported examples.
- Target at least **90% correct verdicts** on claims classified as supported by available data; report the denominator and confusion matrix.
- **Zero false SUPPORTED verdicts** in labelled unsupported/missing-data test cases.
- Every verdict includes source, data timestamp, formula, requested/available coverage and caveats.
- Every calculation has automated unit tests and representative integration tests.
- API keys are never exposed to the browser or committed to Git.
- CoinGecko attribution is visible wherever its data is displayed.
- The demo works from claim submission through to a shareable evidence report.
- Solana token/mint and/or onchain market data is central to the workflow.

## Explicit exclusions

- General-purpose web fact checking.
- Unrestricted social-media scraping.
- Partnership, identity, legal or team claims.
- Rug-pull or scam scoring.
- Trading recommendations or execution.
- Wallet custody or transaction signing.
- Full cross-chain coverage.
- Historical category rankings without defensible historical cohort data.
- Full team collaboration, billing and enterprise administration.

## Release gates

### Competitive gate
- Re-test ClaimChain against its current public implementation.
- Compare both products on the same labelled claims.
- Identify historical/comparative claim types the baseline cannot handle.
- Do not claim significant improvement unless the evaluation demonstrates it.

### Data gate
- Confirm endpoint availability for selected Solana assets.
- Confirm historical range and granularity for each claim family.
- Confirm Analyst access, rate limits and licensing/attribution requirements.

### Correctness gate
- Independently label the evaluation claims.
- Include missing history, zero/near-zero denominators, ambiguous symbols, partial periods, outliers, stale observations and pool-vs-token scope mismatch.
- Track false-SUPPORTED and false-CONTRADICTED outcomes separately.

### Submission gate
- Working deployed application.
- Public GitHub repository and clear README.
- Short end-to-end demo video.
- Clear explanation of CoinGecko's central role and the Solana workflow.
- No leaked API keys or fabricated demo data.


## Intent and flexibility requirements

- Do not require every statement to contain a numeric threshold or explicit timeframe.
- Support exploratory questions and superlatives such as “Is SOL the best-performing token on Solana?” by building a ranking analysis plan.
- If timeframe is omitted, use a visibly labelled default (initially the last 7 completed UTC days) and provide timeframe controls.
- For ranking claims, disclose the eligible universe, metric, common period, sample size and exclusions. Say “among eligible tokens analysed” unless comprehensive chain-wide coverage is demonstrated.
- Let users correct entity, metric, timeframe and universe from the result view.
- Keep numerical adjudication deterministic and preserve the exact analysis configuration.
- Test vague, incomplete, comparative, ranking, ambiguous-name, multi-intent and parameter-adjustment prompts.
