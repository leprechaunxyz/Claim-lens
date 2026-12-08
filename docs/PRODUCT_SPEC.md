# ClaimLens

## Full product specification

> **Status:** Approved to begin product definition and implementation. The competitive thesis remains subject to validation. This document does not claim that ClaimLens is already proven novel or superior.

## 1. Product definition

**ClaimLens is a CoinGecko-powered market-claim verification and evidence platform.** It turns quantified statements about crypto assets and markets into reproducible, source-linked assessments.

A user submits a statement such as:

- “SOL gained more than 20% over the last 30 days.”
- “This Solana token’s trading volume tripled week over week.”
- “Token A outperformed Token B over the last quarter.”
- “This asset is in the top 10% of its defined market category by 30-day performance.”
- “The token’s reported liquidity doubled over the past month.”

ClaimLens identifies the asset, metric, timeframe, comparison and scope; retrieves relevant market data; applies explicit calculations and tolerances; and returns a verdict with an inspectable evidence trail.

The product is not a general-purpose fact checker. It is a specialist verification system for **quantitative crypto-market claims**, with Solana assets and onchain market data as a first-class use case.

### Core promise

**Turn “trust this market claim” into “inspect the data and reproduce the calculation.”**

ClaimLens helps users answer:

1. What exactly is being claimed?
2. Is the claim testable with available data?
3. What does the relevant data show?
4. How was the result calculated?
5. What are the data coverage, freshness and methodological limitations?

## 2. Product thesis and differentiation

### Existing landscape

The closest identified implementation is ClaimChain, a Solana-focused claim checker that extracts numerical claims from trading-agent text and adjudicates them against current DEX data. Its documented implementation is a direct competitor for current-snapshot numerical verification.

Adjacent products include crypto research terminals, dashboards, data query platforms and general fact-checking tools. They overlap with individual parts of the workflow.

### Intended differentiation

ClaimLens is intended to move beyond checking whether a number matches a current snapshot. Its target capability is **temporal, comparative and methodology-aware verification**:

- Verify claims about historical periods, not only current market conditions.
- Reconstruct calculations over explicitly aligned time windows.
- Compare assets and benchmarks using the same methodology.
- Distinguish token-wide market data from a particular DEX pool or venue.
- Explain whether a claim is supported, contradicted, partially supported, ambiguous or not verifiable.
- Expose source coverage, data granularity, timestamps, missing intervals and calculation assumptions.
- Produce a durable evidence report that another person or agent can inspect.

This is a product hypothesis, not a proven competitive moat. The team must test it against ClaimChain and relevant research products before claiming a significant advantage. Do not describe the product as “70% novel” or claim negligible competition without evidence.

### Competitive acceptance gate

The differentiation is accepted only if a controlled evaluation demonstrates that ClaimLens can correctly verify a materially broader or more useful class of market claims than the closest alternative, with no increase in false-positive verdicts. A larger feature list alone does not count.

## 3. Target users and jobs to be done

### Primary users

1. **Crypto researchers and analysts** — validate numerical statements before publishing research.
2. **Crypto media and content creators** — substantiate market-performance claims and attach evidence to articles or posts.
3. **Investors and traders** — independently inspect claims made in token promotion, research threads and trading commentary.
4. **Protocol teams and ecosystem analysts** — substantiate performance, liquidity and adoption claims in reports.
5. **AI agents and agent developers** — call a deterministic verification service before repeating market facts or generating market analysis.

### Jobs to be done

- “Before I repeat this market statistic, show me whether the data supports it.”
- “Check whether this token really outperformed its benchmark over the stated period.”
- “Tell me when a claim cannot be verified because the data is incomplete.”
- “Give me a shareable report with the inputs, sources and calculation.”
- “Let my agent verify numerical market claims instead of trusting generated text.”

## 4. Full product experience

### 4.1 Claim intake

**Primary user journey: paste the original claim and verify it.** The default interface is one natural-language text box and one verification action. Users should not have to know metric enums, Solana mint addresses, date boundaries, operators or tolerances.

ClaimLens extracts the asset mention, metric, claimed value, timeframe, comparison and scope; resolves ticker symbols against CoinGecko's Solana onchain search; and automatically constructs the internal structured claim. A confirmation is shown only when the token match is genuinely ambiguous or the statement is underspecified. The structured claim endpoint remains available for API clients and internal testing.

Users can submit:

- Plain text containing one or more market claims.
- A structured claim through the API or an advanced/internal workflow.
- A batch of claims pasted together.
- A URL or supported document containing market claims (future capability; ingestion must respect source access, copyright and platform terms).
- Claims submitted programmatically through the API or agent interface.

The system preserves the original text and shows the extracted claim before adjudication. Users can correct asset identity, timeframe, metric or comparison when extraction is ambiguous.


### 4.1.1 Live analysis experience

The interface exposes the actual verification pipeline rather than a generic spinner. The Worker streams stage events to the browser using Server-Sent Events. The visible stages are:

1. Interpret the pasted statement (asset references, metric, percentage and timeframe).
2. Resolve the ticker to a Solana token identity through CoinGecko Onchain search.
3. Select the metric-specific methodology and comparison window.
4. Retrieve the required CoinGecko daily OHLCV history.
5. Audit coverage, missing intervals, duplicate candles and aligned comparison boundaries.
6. Calculate the observed value and adjudicate it against the claim and tolerance.

A stage is marked complete only when its corresponding backend work has completed. A failed stage is shown as blocked with the actionable diagnostic returned by the Worker. This must not be implemented as a fabricated sequence of client-side loading messages.

### 4.1.2 Analytical result presentation

The completed result should present the original statement and interpreted claim, verdict, claimed value, observed value, difference from the claim, and the calculation-specific breakdown:

- Price return: starting and ending daily close, observed return and formula.
- Volume change: prior equal-length period volume, claim-period volume and percentage change.
- Relative return: both asset returns and the percentage-point spread.

The evidence panel must additionally disclose coverage counts, missing/duplicate intervals where relevant, daily granularity, most-liquid-pool scope, retrieval time and persisted report identifier. Raw JSON remains available as a secondary expandable evidence view rather than the only way to inspect details.

### 4.2 Claim decomposition

Each testable claim is represented as a structured object:

- Subject asset: CoinGecko ID and/or chain + contract/mint address.
- Metric: price, return, market cap, volume, liquidity, supply, rank, pool metric or supported derived metric.
- Operator: greater than, less than, equal to, increased by, decreased by, outperformed, ranked within, etc.
- Claimed value and unit.
- Start and end timestamps, with timezone normalised to UTC.
- Comparison asset, benchmark or cohort, if applicable.
- Market scope: aggregated asset market, a named exchange, a chain, a DEX pool or a specific venue.
- Source timestamp / claim publication time, where known.
- Required data granularity and tolerance.
- Extraction confidence and unresolved ambiguities.

A ticker symbol alone is not sufficient to identify an asset when multiple assets share it. Contract address and chain take precedence when available.

### 4.3 Claim taxonomy

The full product should support these families, subject to source availability:

**A. Point-in-time claims**

- Price, market cap, FDV, circulating/total supply, volume, liquidity and rank at a stated time.

**B. Change-over-time claims**

- Price return, market-cap change, volume change, liquidity change and supply change over a defined interval.

**C. Relative-performance claims**

- Asset A outperformed asset B or a benchmark over the same interval.
- Return spread and, where useful, relative percentage performance.

**D. Ranking and percentile claims**

- Top-N, bottom-N and percentile statements within a defined, reproducible cohort.
- Cohort definition and membership timestamp must be disclosed.

**E. Market-structure claims**

- Token-wide versus pool-specific volume/liquidity.
- Pool-level changes and comparisons across supported pools.
- Venue-specific claims where data is available.

**F. Supply and dilution claims**

- Circulating supply, total supply, supply change and market-cap/FDV relationships, with explicit definitions and source limitations.

**G. Composite claims**

- Statements combining multiple conditions, e.g. “price rose while volume doubled and liquidity remained above $X.”
- Each component receives an individual verdict; the parent claim is supported only if the required components are supported.

### 4.4 Verification engine

The language model is used for extraction, classification and explanation—not as the authority on whether a numeric claim is true.

The adjudication pipeline is deterministic:

1. Parse the statement into a structured claim.
2. Resolve asset identity and market scope.
3. Validate whether the metric and requested time range are supported.
4. Retrieve the required CoinGecko data.
5. Validate timestamps, granularity, coverage and freshness.
6. Calculate the metric using versioned formulas.
7. Compare the result with the claimed value using a metric-specific tolerance.
8. Assign a verdict and confidence/coverage explanation.
9. Save a reproducible evidence record.

All arithmetic and verdict thresholds must be implemented in tested application code. LLM-generated arithmetic must never determine a verdict.

### 4.5 Verdict model

The product must not force every claim into a binary true/false result.

- **SUPPORTED** — observed data satisfies the claim within the declared tolerance and scope.
- **CONTRADICTED** — sufficiently complete data conflicts with the claim beyond the declared tolerance.
- **PARTIALLY SUPPORTED** — some components or parts of the stated interval are supported, but the full claim is not.
- **UNVERIFIABLE** — required data is unavailable, incomplete, unsupported or outside accessible history.
- **AMBIGUOUS** — the asset, metric, timeframe, benchmark or scope cannot be uniquely interpreted.
- **STALE** — the claim may have been true at an earlier time, but the available data is too old for the stated point-in-time assertion.

Every verdict includes a plain-language reason. Missing data must never be interpreted as evidence that a claim is false or true.

### 4.6 Evidence report

Each completed analysis produces a report containing:

- Original claim.
- Normalised structured claim.
- Verdict and concise explanation.
- Asset identifiers and market scope.
- Data provider and endpoint family.
- Retrieval timestamp and data timestamps.
- Requested versus available time coverage.
- Data granularity and missing intervals.
- Calculation formula, inputs and output.
- Tolerance and comparison rule.
- Known caveats and unsupported assumptions.
- Methodology version.
- A stable report identifier and shareable URL.

Where licensing permits, the report may show derived values and limited supporting excerpts. It must not become an unauthorised mirror or redistribution layer for CoinGecko's raw datasets.

### 4.7 Research workspace

The mature product should provide:

- Saved claims and reports.
- Collections and folders for research projects.
- Batch verification and CSV/JSON export of derived results.
- Side-by-side comparison of claims and evidence.
- Methodology version history.
- Re-run analysis when new data becomes available.
- Collaboration, annotations and review states.
- Public/private sharing controls.

### 4.8 Monitoring and alerts

Users can monitor recurring or time-sensitive claims:

- Re-check a claim on a schedule.
- Alert when a previously supported claim becomes contradicted by updated data, or vice versa.
- Track changes in an asset's reported metrics.
- Detect when data coverage or source availability changes.
- Keep each evaluation as a separate time-stamped result rather than silently overwriting the prior verdict.

### 4.9 Developer and agent platform

The full product should expose:

- REST API for single and batch claim verification.
- Structured JSON responses with stable verdict codes.
- An MCP interface for AI agents and research workflows.
- Webhooks or callbacks for completed batch jobs and monitored claims, subject to infrastructure and provider limits.
- SDKs and examples.
- Rate limits, API keys, usage metering and audit logs.

Agents must receive the same deterministic verdict and evidence metadata as human users. The API must clearly distinguish extraction confidence from evidence confidence.

## 5. CoinGecko data strategy

CoinGecko is the primary market-data layer and a core product dependency—not an incidental price lookup.

Relevant API capability families include:

- Coin/token market data and metadata.
- Historical market charts: price, market capitalisation and volume.
- OHLC and OHLCV market data.
- Onchain token and pool data through GeckoTerminal-powered endpoints.
- Historical onchain OHLCV where supported.
- Category lists and category-level market data.
- Supply data and historical supply charts where available.
- Search and asset resolution by name, symbol and contract address.
- Exchange and market information for supported venue-specific claims.

Solana is a first-class chain. The user should be able to identify an asset by its Solana mint address, resolve its supported token/pool records and verify pool- or token-level claims using CoinGecko onchain data.

### Data discipline

- Distinguish aggregated CoinGecko coin-level data from a specific DEX pool's data.
- Never present pool liquidity as total token liquidity.
- Never compare values with mismatched time windows or currencies.
- Use UTC consistently.
- Report the actual data granularity.
- Disclose missing history and unsupported assets.
- Do not claim historical category percentile accuracy unless historical cohort membership can be reconstructed or otherwise justified.
- Do not treat a current category list as proof of historical category membership.
- Do not infer historical executable prices from current quotes.
- Respect plan-specific endpoint access, rate limits, data licensing and attribution requirements.
- All UI surfaces displaying CoinGecko data must carry the required “Data by CoinGecko API” attribution.

### Data-provider boundaries

Other sources may be added later for corroboration or for claim classes CoinGecko does not cover. CoinGecko remains the primary market-data source and the central analytical dependency. Every report identifies which source actually supports each conclusion.

## 6. Calculation and methodology requirements

All formulas must be explicit, versioned and tested.

Examples:

- Period return: (end_value / start_value - 1) × 100.
- Absolute change: end_value - start_value.
- Percentage change: (end_value / start_value - 1) × 100.
- Relative return spread: asset_A_return - benchmark_return in percentage points.
- Volume multiple: period_B_volume / period_A_volume, only where periods have equal duration and compatible aggregation.
- Liquidity change: calculated only for the same defined scope (e.g. same pool, or a consistently defined set of pools).

The methodology must define:

- Whether start/end values use exact timestamps or nearest available observations.
- How missing candles and market closures are handled.
- Whether volume is quote-currency or USD-denominated.
- How outliers and anomalous data are treated.
- How rounding and tolerance are applied.
- How multiple pools or venues are aggregated.
- Whether a claim refers to a point-in-time value, a period average, a period maximum or a cumulative value.

No calculation may silently substitute one interpretation for another.

## 7. System architecture

### Product pipeline

**GPT / coding agent → GitHub source of truth → Cloudflare backend and data services → Vercel frontend deployment when the application is ready.**

The implementation should be Cloudflare-first during development. Vercel is the intended final frontend deployment target; this does not require moving the data API away from Cloudflare.

### Proposed architecture

**Frontend**

- Modern TypeScript web application.
- Claim submission, correction, verdict display, evidence explorer and saved reports.
- Responsive desktop/mobile layouts.
- Final production frontend deployed on Vercel.
- During early development, use local development and Cloudflare preview environments rather than spending time on deployment polish.

**Cloudflare API**

- Cloudflare Worker as the API and orchestration layer.
- Server-side CoinGecko client; API keys stored as secrets, never in browser code or Git.
- Input validation, rate limiting, caching and request tracing.
- Deterministic calculation and adjudication modules.

**Cloudflare persistence**

- D1 for users, claim records, structured analyses, report metadata, methodology versions and monitoring schedules.
- KV for short-lived cache entries and low-latency lookups where appropriate.
- R2 only for user-provided files or generated artifacts when needed and permitted.
- Queues/Workflows only when asynchronous batch processing or scheduled monitoring requires them; avoid adding infrastructure before the workload justifies it.

**AI**

- LLM extraction produces structured candidate claims and asks for clarification when needed.
- Deterministic validators and calculations decide the verdict.
- Workers AI or another model provider may be used behind a replaceable abstraction; model choice must not change numerical truth adjudication.

**Observability and security**

- Structured logs and request IDs.
- Redaction of API keys and sensitive user data.
- Rate limits and abuse controls.
- Input size and file-type limits.
- Retention and deletion controls for user-submitted content.
- No wallet signing, custody or transaction execution is required for the core product.

### Deployment sequence

1. Develop and test the Cloudflare Worker API and data model first.
2. Run local tests and Cloudflare preview deployments.
3. Connect the frontend to the stable Worker API.
4. Deploy the final frontend to Vercel.
5. Keep CoinGecko secrets and data orchestration server-side on Cloudflare.
6. Add production monitoring, rate limits and rollback procedures.

Use Cloudflare's current recommended CLI for new projects (cf) unless the repository already has a Wrangler configuration. Inspect the actual repository before choosing tooling; do not introduce a Wrangler config by default.

## 8. Security, privacy and licensing

- CoinGecko API keys are server-side secrets.
- No secrets, private credentials or production keys in GitHub.
- User-submitted text and reports are private by default.
- Public report sharing is explicit and revocable where practical.
- Minimise retention of source text and uploaded documents.
- Do not store or publish raw CoinGecko datasets in ways that violate the applicable licence.
- Attribute CoinGecko wherever its data is displayed.
- Record source and methodology metadata for every verdict.
- Never claim that a report is an investment recommendation or proof of fraud.
- A market-data verdict is limited to the exact metric, scope and timeframe tested.

## 9. Product quality principles

1. **Evidence before explanation.** The report's calculations and source metadata are authoritative; prose is explanatory.
2. **Unverifiable is a valid result.** Never fabricate certainty.
3. **Scope is explicit.** Token-wide, pool-specific, venue-specific and category-relative claims are different.
4. **Reproducibility.** A user should be able to inspect the inputs and reproduce the calculation.
5. **Temporal correctness.** Historical claims require historical observations, not present-day snapshots.
6. **Honest coverage.** Every report shows what data was missing or unavailable.
7. **CoinGecko centrality.** Core product value depends on CoinGecko market-data capabilities.
8. **Solana relevance.** Solana token and onchain market claims are first-class product workflows.
9. **No AI truth oracle.** Models parse and explain; tested code computes and adjudicates.
10. **No unsupported novelty claims.** Competitive differentiation must be demonstrated.

## 10. Full product roadmap (post-hackathon vision)

### Foundation

- Multi-claim parsing and structured claim schema.
- Deterministic market-data verification.
- Historical and comparative analysis.
- Evidence reports with source and methodology metadata.
- Solana mint and onchain pool support.

### Research product

- Saved research workspaces.
- Batch and document-level verification.
- Benchmark and cohort analysis with historically defensible membership.
- Collaborative review and annotations.
- Versioned methodologies and re-evaluation history.

### Intelligence layer

- Monitored claims and alerts.
- Contradiction detection across a collection of sources.
- Cross-market and cross-chain coverage.
- Claim trend analysis across projects, sectors and publishers.
- Evidence quality and coverage scoring.

### Platform layer

- Public API and SDKs.
- MCP server and agent tools.
- Webhooks and scheduled jobs.
- Team accounts, permissions, audit logs and usage plans.
- Embeddable verification cards and shareable evidence links.

These are full-product directions, not commitments to implement every capability in the hackathon.

## 11. MVP targets — hackathon delivery

The MVP is a deliberately narrow, working slice of the full product. It must demonstrate the central product promise end to end.

### MVP user journey

1. User pastes one or more quantitative market claims.
2. User selects or confirms the Solana asset using its mint address.
3. ClaimLens extracts the metric, value, timeframe and comparison.
4. The system fetches supported CoinGecko market/onchain history.
5. Deterministic code calculates the observed result.
6. The user receives a verdict and an evidence report showing the formula, timestamps, source, coverage and caveats.

### MVP claim types

Prioritise claims that can be verified reliably with the available Analyst API access:

- Historical price return over a supported period.
- Historical volume change over comparable periods.
- Asset A versus asset B return over the same interval.
- Current or historical market-cap claims where data is available.
- Selected Solana token/pool volume and liquidity claims where the relevant endpoint supports the asset and timeframe.

Do not include historical category-percentile claims in the MVP unless the cohort and membership history can be reconstructed reliably.

### MVP screens

1. Landing / claim input.
2. Asset and claim confirmation.
3. Verification progress / loading state.
4. Verdict and evidence report.
5. Methodology / limitations view.

### MVP technical scope

- Cloudflare Worker API.
- CoinGecko API integration with server-side secrets.
- Deterministic claim calculation and verdict engine.
- Minimal D1 persistence for reports and metadata.
- KV caching only where appropriate.
- Basic frontend connected to the Worker API.
- Vercel production frontend deployment after the Cloudflare API is stable.
- README, setup instructions, test suite and demo-ready sample claims.

### MVP acceptance targets

- Support at least 3 clearly defined claim families end to end.
- Test against a labelled set of at least 30 claims across at least 10 Solana assets, including correct, incorrect, ambiguous and unsupported examples.
- Target at least 90% correct verdicts on claims classified as supported by the available data; report the denominator and confusion matrix.
- Zero false “SUPPORTED” verdicts in the labelled unsupported/missing-data test cases.
- Every verdict includes the source, data timestamp, formula, requested/available coverage and caveats.
- Every calculation has automated unit tests and representative integration tests.
- API keys are never exposed to the browser or committed to Git.
- CoinGecko attribution is visible wherever its data is displayed.
- The demo works from claim submission through to a shareable evidence report.
- The product uses Solana token/mint and/or onchain market data as a core workflow.

These are targets to test, not results to claim in advance.

### Explicit MVP exclusions

- General-purpose web fact checking.
- Unrestricted social-media scraping.
- Partnership, identity, legal or team claims.
- Rug-pull or scam scoring.
- Trading recommendations or execution.
- Wallet custody or transaction signing.
- Full cross-chain coverage.
- Historical category rankings without defensible historical cohort data.
- Full team collaboration, billing and enterprise administration.

## 12. Validation and release gates

### Competitive gate

- Re-test ClaimChain using its current public implementation and documented capabilities.
- Compare the same labelled claims against ClaimLens.
- Identify which historical/comparative claim types the baseline cannot handle.
- Do not claim a significant improvement unless the evaluation shows it.

### Data gate

- Confirm endpoint availability for selected Solana assets.
- Confirm historical range and granularity for each claim family.
- Confirm Analyst access and actual rate limits.
- Verify attribution and licence requirements.

### Correctness gate

- Label test claims independently.
- Include edge cases: missing history, zero/near-zero denominators, ambiguous symbols, partial periods, outliers, stale observations and pool-vs-token scope mismatch.
- Track false-supported and false-contradicted outcomes separately.

### Submission gate

- Working deployed application.
- Public GitHub repository and clear README.
- Short demo video showing an end-to-end verification.
- Explicit explanation of how CoinGecko data is central.
- Explicit explanation of the Solana workflow.
- No leaked API keys or fabricated demo data.

## 13. Open decisions

- Final product name and domain availability.
- Exact frontend framework and component system.
- Whether claim extraction uses Workers AI or an external model provider.
- Which CoinGecko endpoints and historical granularities are confirmed for the first supported assets.
- Whether shareable reports are public by default or private by default (private is the current recommendation).
- The final comparison dataset and baseline protocol for ClaimChain.
- Whether the first submission targets Analytics, Data & Media only (recommended fit) or another single track.

## 14. Decision log

- Product name: ClaimLens (working name).
- Product category: crypto market-claim verification and evidence.
- Core data provider: CoinGecko API.
- Chain focus: Solana-first.
- Product scope: full product vision described above; MVP targets are a separate section.
- Development pipeline: GPT/coding agent → GitHub → Cloudflare-first development → Vercel frontend deployment.
- Competitive position: promising differentiation hypothesis; not yet proven.
- Implementation status: approved to begin, with competitive and data validation continuing as release gates.

## 15. Intent-driven analysis (product direction)

ClaimLens is an intent-driven market analysis system, not a rigid sentence-template checker. Natural-language input is evidence of user intent; translate it into an analysis plan rather than rejecting it because a timeframe, metric, comparison universe or threshold was omitted.

### Interpretation contract
Every request produces a typed analysis plan containing: user intent (verify, rank, compare, explain, explore or monitor); entities and resolution confidence; metric candidates; universe or benchmark; timeframe; explicit inputs versus inferred/defaulted parameters; data requirements and feasibility; and adjustable controls.

### Missing information and defaults
Missing parameters are not automatic parser errors. Infer a sensible default when safe, disclose it, and let the user change it. Ask only when no defensible default exists or ambiguity materially changes the result. Reports distinguish explicit inputs, inferred values, defaults and unresolved ambiguity.

### Analysis plans, not hard-coded sentence families
Select workflows from intent and available data. Initial workflows include price performance, volume and liquidity analysis, relative performance, top-performer ranking and market-cap comparisons. Ranking requires a disclosed eligible universe, common observation window, consistent metric and coverage policy. Never present a partial eligible universe as all Solana tokens.

### Interactive evidence report
Expose relevant controls (timeframe, universe, metric, benchmark and coverage criteria) and rerun when changed. Show assumptions, methodology, source, timestamps, eligible sample size, exclusions, missing-data coverage and limitations. Each adjusted configuration is reproducible.

### Trust boundary
An LLM may interpret language, propose parameters and explain findings. Deterministic code validates plans, retrieves CoinGecko data, computes metrics, checks coverage and produces numerical outputs. Never invent a result, silently change scope, or equate incomplete data with a negative finding.
