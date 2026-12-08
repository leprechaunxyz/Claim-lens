# Intent Engine — Product and Implementation Contract

## Objective
Turn natural-language crypto-market statements and questions into transparent, adjustable, reproducible CoinGecko-backed analyses. Users should not need to know ClaimLens's internal claim taxonomy.

## Example
Input: “Sol is the best performing token on Solana.”

Interpretation proposal:
- Intent: rank / test a superlative.
- Entity: SOL on Solana, resolved to canonical mint; confirm if ambiguous.
- Universe: eligible Solana tokens observable through the selected CoinGecko data scope.
- Metric: percentage price return.
- Window: last 7 completed UTC days as a disclosed default if unspecified.
- Output: rank SOL within the eligible universe, show cohort size and exclusions, and state whether it ranks first.
- Controls: timeframe, universe scope, metric and coverage threshold.

This is an analysis plan, not a claim that SOL is currently first.

## Core architecture
1. Intent interpreter: map natural language to a typed analysis plan validated against a versioned schema.
2. Entity resolver: resolve symbols, names, chains and mint addresses against CoinGecko. Ambiguous entities become candidate choices.
3. Parameter inference: fill safe omissions with labelled defaults. Every parameter records provenance: explicit, inferred, defaulted or unknown.
4. Feasibility planner: check endpoint support, history depth, granularity, cohort availability, rate limits and expected coverage.
5. Data retrieval: server-side CoinGecko calls; preserve source scope and timestamps.
6. Deterministic analysis engine: calculate returns, volume, relative performance and rankings. LLM output never supplies numerical truth.
7. Evidence/report layer: show interpretation, assumptions, methodology, universe, exclusions, coverage and reproducible outputs.
8. Interactive controls: edit parameters and rerun. Each configuration gets its own report identity/configuration hash.

## Analysis-plan contract
A plan contains intent; entities and candidate identities; metric, aggregation and direction; universe/cohort definition; timeframe and granularity; parameter values with provenance; assumptions; data requirements; ambiguities; feasibility status; and user-adjustable controls. Version the schema. Unsupported intents should receive a useful explanation and nearest supported proposal, not a generic parse failure.

## Ranking correctness
- Use the same UTC window and granularity for every asset.
- Apply one consistent metric to all assets.
- Define token eligibility and avoid claiming complete chain-wide coverage unless established.
- Report eligible, analysed, excluded and insufficient-history counts.
- State that CoinGecko search/pool coverage is the observable universe; do not imply it is all Solana tokens.
- Do not silently mix pool-level and token-level scope.
- Apply explicit missing-candle and data-quality policies.
- Show the ranked cohort and evidence supporting SOL's position.

## UX requirements
- Accept ordinary language, incomplete phrasing, questions and superlatives.
- Present what ClaimLens understood, separating facts, inferences and defaults.
- Prefer a useful first result over a blocking questionnaire when safe defaults exist.
- Put timeframe and relevant scope controls on the result view.
- Changing a control reruns the intent and preserves prior configurations.
- Ask a focused clarification only when uncertainty materially changes the answer.

## Trust requirements
- Never invent market data, token coverage or rankings.
- Never present a partial observable cohort as the entire Solana ecosystem.
- LLMs do not determine numerical results or verdicts.
- Preserve CoinGecko attribution wherever data appears.
- Keep API credentials server-side.
- Every output carries retrieval time, methodology version, coverage and assumptions.

## Delivery sequence
1. Replace rigid parse-or-reject behavior with a versioned intent/analysis-plan contract.
2. Implement deterministic defaulting and parameter provenance, starting with timeframe and metric.
3. Add ranking workflow and eligible-universe discovery with explicit coverage disclosure.
4. Add adjustable controls and rerun behavior to the result view.
5. Expand to multi-intent and compound statements as independently reproducible analyses.
6. Evaluate vague prompts, ranking prompts, ambiguity, defaults, unsupported data and adjustment flows.

## Acceptance example
“Sol is the best performing token on Solana” must not fail just because no timeframe or percentage threshold was stated. It should generate a ranking plan, use a labelled default timeframe, evaluate SOL against a disclosed eligible Solana-token universe, and provide controls to change timeframe and scope. If CoinGecko cannot support a defensible ranking, explain why and offer the strongest supportable partial analysis.

## Daily return boundary convention

For an N-completed-day price-return interval ending on the last completed UTC date, the Worker retrieves N+1 daily candles. The candle immediately before the requested interval supplies the baseline close; the final candle supplies the ending close. Coverage checks include this baseline candle. The visible interval remains the N completed UTC dates, and evidence records the baseline-close date and actual candle window. This avoids silently measuring N−1 close-to-close intervals while labelling the result an N-day return.
