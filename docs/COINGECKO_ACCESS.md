# CoinGecko Analyst API access — ClaimLens

This file records the complimentary Analyst access rules supplied for the CoinGecko × Superteam Long Tail hackathon. It is part of the project's operational constraints.

## Access terms

- The key is for this team's own hackathon project only.
- Do not share, sell, publish, expose, or otherwise disclose the key.
- Do not use the key or API access to resell CoinGecko data.
- Do not abuse access, including requesting multiple keys or working around rate limits.
- CoinGecko may revoke access at any time if these terms or the CoinGecko API Terms of Service are violated.
- Complimentary Analyst access ends on **31 December 2026**.

## Required implementation controls

- Store the key only as a Cloudflare Worker secret named `COINGECKO_API_KEY`.
- Never commit the key to GitHub, put it in frontend/browser code, include it in logs, or paste it into chat or public issues.
- Use the access only for ClaimLens development and evaluation. Respect the account's actual rate limits and endpoint entitlements.
- Do not create additional keys or evade throttling. Handle rate-limit responses with backoff and transparent errors.
- Reassess access and arrange an appropriately licensed/authorized plan or provider before 31 December 2026. Do not assume access continues after expiry.
- Preserve required CoinGecko attribution wherever its data is displayed and comply with applicable API terms and data licensing.

## Credential handling

**Do not put the API key itself in this repository or this document.** The document records only the access terms and operational restrictions.
