# ShieldX

**Signed portfolio-protection intents for SoSoValue, SoDEX, and ValueChain.**

Production: https://shieldx-liart.vercel.app

ShieldX is a non-custodial crypto protection dashboard. It combines live SoDEX market data, wallet-authorized SoDEX account reads, SoSoValue market intelligence, SoSoValue SSI Index data, SoSoValue Macro events, and ValueChain proof anchoring into one protection workflow.

The app does not fake market data. If a required upstream source is unavailable, the dashboard shows that source state and blocks protection activation until live data is available. Optional Macro data degrades visibly instead of being replaced with stale values.

## Current Wave

ShieldX is now in **Wave 3 final production polish**.

Wave 3 turned the Wave 2 signed-intent demo into a hardened protection surface: macro-aware risk scoring, stricter upstream rate-limit protection, wallet-signed account access, stale-signature prevention, SSI ticker casing hardening, security-header hardening, Vercel deployment config, operator record export, updated docs, and end-to-end verification.

## SoSoValue Docs Checked

Checked on **July 19, 2026** against:

- https://sosovalue-1.gitbook.io/sosovalue-api-doc
- https://sosovalue-1.gitbook.io/sosovalue-api-doc/rate-limit
- https://sosovalue-1.gitbook.io/sosovalue-api-doc/3.-sosovalue-index/index
- https://sosovalue-1.gitbook.io/sosovalue-api-doc/8.-macro/macro

Important confirmed details:

- Base URL: `https://openapi.sosovalue.com/openapi/v1`
- Auth header: `x-soso-api-key`
- Published provider limit: `20` requests per minute per API key
- Unified response wrapper: `{ code, message, data }`
- SSI endpoints: `/indices`, `/indices/{index_ticker}/market-snapshot`, `/indices/{index_ticker}/constituents`
- Macro endpoints: `/macro/events`, `/macro/events/{event}/history`
- Hot news language enum includes `zh` for Simplified Chinese

## What The App Does

- Reads live SoDEX spot markets for tradable `v*_vUSDC` pairs.
- Reads live SoDEX perps markets for hedge availability, funding, and open interest.
- Reads connected-wallet SoDEX spot/perps state, open orders, and perps positions only after a scoped wallet signature.
- Uses SoSoValue currency snapshots for BTC, ETH, and SOL.
- Uses SoSoValue ETF flow and English/Simplified Chinese hot-news sentiment.
- Uses SoSoValue SSI Index snapshots and constituents.
- Uses SoSoValue Macro event groups to raise or relax risk around major dated events.
- Supports configurable SoSoValue headline language through `SOSOVALUE_NEWS_LANGUAGE`; use `zh` for Simplified Chinese headlines.
- Supports configurable ShieldX spot/perps/index target lists without code changes.
- Reweights the protection model by connected-wallet spot balances when SoDEX returns wallet exposure.
- Calculates risk score, health score, confidence, source health, weighted risk contributions, and stress scenarios.
- Prepares reviewable stop-loss, hedge, and stable-rotation intents.
- Signs an EIP-712 protection intent with the connected wallet.
- Anchors proof through `ShieldXProtectionRegistry` when deployed, or through a zero-value proof transaction while registry addresses are blank.
- Stores recent signed/anchored proof records in the browser and lets operators export them as JSON.
- Does not submit live SoDEX trades until the final SoDEX trading credential/signing flow is available.

## Product Flow

1. **Load live intelligence**
   `/api/market` gathers SoDEX spot/perps plus SoSoValue currency, ETF, news, SSI, and Macro data server-side.

2. **Connect wallet**
   The dashboard reads wallet address and chain ID from the injected EVM provider.

3. **Read wallet exposure**
   The wallet signs a short account-access message. `/api/sodex/account` verifies that signature before proxying SoDEX spot/perps account state. When balances are returned, ShieldX uses wallet value instead of market liquidity for allocations.

4. **Choose protection mode**
   Light, Balanced, and Maximum modes adjust stop distance, hedge intensity, and stablecoin rotation. Changing mode, environment, or wallet clears stale signed plans.

5. **Review macro and source health**
   The Macro tab shows upcoming SoSoValue event groups and their live contribution to the risk model.

6. **Sign intent**
   The wallet signs EIP-712 typed data for the selected plan hash, mode, risk score, and timestamp.

7. **Anchor proof**
   If a registry address is configured, the app calls `recordProtection(bytes32,uint8,uint256,uint256,bytes)`. Otherwise it anchors the plan hash with a zero-value self-transaction.

## Live Integrations

SoDEX:

- `GET /markets/tickers`
- `GET /markets/tickers?symbol=...`
- `GET /accounts/{userAddress}/state`
- `GET /accounts/{userAddress}/orders`
- `GET /accounts/{userAddress}/positions`

SoSoValue:

- `GET /currencies`
- `GET /currencies/{currency_id}/market-snapshot`
- `GET /etfs/IBIT/market-snapshot`
- `GET /news/hot`
- `GET /indices`
- `GET /indices/{index_ticker}/market-snapshot`
- `GET /indices/{index_ticker}/constituents`
- `GET /macro/events`

ValueChain:

- Mainnet chain ID: `286623`
- Testnet chain ID: `138565`
- Registry proof support through `contracts/ShieldXProtectionRegistry.sol`

## Wave 3 Work Completed

1. Added SoSoValue Macro event ingestion through `/macro/events`.
2. Added macro-aware risk contribution and macro stress scenario.
3. Added a dedicated Macro dashboard view with dated event groups and live risk bias.
4. Added SoSoValue Macro source health and a visible uncertainty buffer when Macro is unavailable or rate-limited.
5. Lowered the public market refresh rate limit to protect the published SoSoValue `20/min` per-key quota.
6. Added a server-side SoSoValue provider quota guard that also counts retry attempts.
7. Added configurable SoSoValue headline language with `SOSOVALUE_NEWS_LANGUAGE`; set `zh` for Simplified Chinese.
8. Hardened SSI Index calls to use the exact ticker casing returned by `/indices`.
9. Reset signed activation state when mode, wallet, or environment changes, preventing stale plan anchoring.
10. Fixed source health market counts so wallet filtering does not hide market availability.
11. Added JSON export for local protection records.
12. Removed runtime Google Fonts dependency so the app works more reliably in China and restricted-network environments.
13. Added in-flight SoSoValue request sharing so concurrent refreshes do not double-spend the API-key rate window.
14. Made spot, perps, and SSI target lists environment-configurable.
15. Added focused Vitest coverage for unavailable-source behavior, live order preparation, and Macro risk handling.
16. Migrated smooth scrolling from the deprecated Lenis package path to the maintained `lenis/react` entrypoint.
17. Hardened blank or placeholder environment values so deployment defaults fail cleanly instead of creating invalid upstream URLs.
18. Updated environment, setup, verification, and remaining-work docs.
19. Upgraded Next.js, viem, and vulnerable transitive packages, with pnpm overrides for patched `postcss` and `@babel/core`.
20. Added signed account-access verification before SoDEX account proxy calls.
21. Added strict `mainnet`/`testnet` API environment validation.
22. Added SoSoValue provider cooldown handling when the upstream returns `429`.
23. Added Chinese hot-news sentiment terms for `SOSOVALUE_NEWS_LANGUAGE=zh`.
24. Added production security headers, Vercel build config, and route duration hints.
25. Reworked landing UI copy and feature visuals so static marketing elements do not pretend to be live data.

## Security And Reliability

- `SOSOVALUE_API_KEY` is server-only and must never use the `NEXT_PUBLIC_` prefix.
- SoSoValue requests use the documented `x-soso-api-key` header.
- API routes validate upstream provider envelopes and reject non-zero provider `code` responses.
- `/api/market` is limited to `12` refreshes per minute per client key, and SoSoValue provider calls are guarded at `16` attempts per minute per runtime.
- SoSoValue intelligence is cached briefly server-side to avoid repeated key-level quota hits.
- SoSoValue `429` responses activate a short provider cooldown so the app does not keep spending the same exhausted key window.
- Concurrent SoSoValue refreshes share the same in-flight request in each runtime.
- `/api/sodex/account` requires a fresh wallet signature and rejects mismatched wallet/environment messages.
- Source health is displayed independently for SoDEX spot, SoDEX perps, SoSoValue, SoSoValue Indexes, and SoSoValue Macro.
- Activation is blocked unless SoDEX spot, SoSoValue, and SSI Index sources are live. Macro remains visible and contributes uncertainty when unavailable.
- Next.js disables the powered-by header and adds CSP, HSTS, frame, referrer, permissions, content-type, and cross-origin hardening headers.
- The app uses a system font stack with Chinese-friendly fallbacks instead of a runtime Google Fonts request.
- Blank endpoint environment variables fall back to known live endpoints, and placeholder API keys are treated as unconfigured.
- The registry verifies EIP-712 signatures, validates mode/risk/fresh timestamps, blocks duplicate plan hashes, and rejects malformed signatures.
- Local proof history stays in the browser. Use the Records export action when a judge/operator needs a portable copy.

## Environment

Create `.env.local` from `.env.example`:

```bash
SOSOVALUE_API_KEY=your_sosovalue_api_key_here
SOSOVALUE_API_BASE_URL=https://openapi.sosovalue.com/openapi/v1
SOSOVALUE_NEWS_LANGUAGE=zh
SOSOVALUE_INDEX_TARGETS=ssiMAG7:MAG7.ssi:vMAG7ssi_vUSDC,ssiMeme:MEME.ssi:vMEMEssi_vUSDC
SHIELDX_SPOT_SYMBOLS=vBTC_vUSDC,vETH_vUSDC,vSOL_vUSDC,vMAG7ssi_vUSDC,vMEMEssi_vUSDC
SHIELDX_PERPS_SYMBOLS=BTC-USD,ETH-USD,SOL-USD,DOGE-USD,1000PEPE-USD,LINK-USD,AAVE-USD,XRP-USD

SODEX_MAINNET_SPOT_URL=https://mainnet-gw.sodex.dev/api/v1/spot
SODEX_MAINNET_PERPS_URL=https://mainnet-gw.sodex.dev/api/v1/perps
SODEX_TESTNET_SPOT_URL=https://testnet-gw.sodex.dev/api/v1/spot
SODEX_TESTNET_PERPS_URL=https://testnet-gw.sodex.dev/api/v1/perps

NEXT_PUBLIC_VALUECHAIN_MAINNET_RPC_URL=https://mainnet.valuechain.xyz
NEXT_PUBLIC_VALUECHAIN_MAINNET_EXPLORER_URL=https://main-scan.valuechain.xyz
NEXT_PUBLIC_VALUECHAIN_TESTNET_RPC_URL=https://testnet-v1.valuechain.xyz
NEXT_PUBLIC_VALUECHAIN_TESTNET_EXPLORER_URL=https://testnet.sodex.com/explorer

NEXT_PUBLIC_SHIELDX_REGISTRY_MAINNET=
NEXT_PUBLIC_SHIELDX_REGISTRY_TESTNET=

SHIELDX_TRUST_PROXY_HEADERS=false
```

`SOSOVALUE_NEWS_LANGUAGE=zh` is the recommended China-ready default for Simplified Chinese SoSoValue headlines. Use `en` when English headlines are preferred.

`SOSOVALUE_INDEX_TARGETS` uses comma-separated `ticker:name:venueSymbol` entries. `SHIELDX_SPOT_SYMBOLS` and `SHIELDX_PERPS_SYMBOLS` are comma-separated SoDEX symbols.

Registry addresses can stay blank until the contract is deployed. When blank, the dashboard uses the self-transaction proof fallback.

`SHIELDX_TRUST_PROXY_HEADERS` should stay `false` locally. Vercel sets `VERCEL=1`, so the app trusts Vercel proxy headers automatically in production.

## Local Setup

```bash
corepack pnpm install
corepack pnpm dev
```

Open:

```text
http://localhost:3000
```

If `pnpm` is not on PATH, use `corepack pnpm ...` as shown above.

## Verification

Run before shipping:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm lint
corepack pnpm type-check
corepack pnpm test
corepack pnpm compile:contracts
corepack pnpm build
```

Manual smoke test:

- Open `/dashboard`.
- Confirm Source Health shows SoDEX spot, SoDEX perps, SoSoValue, SoSoValue Indexes, and SoSoValue Macro.
- Confirm the Macro tab renders event groups, a clear empty state, or a source-health rate-limit/error message.
- Connect an EVM wallet.
- Switch to ValueChain mainnet or testnet.
- Confirm the account-access signature prompt appears, then wallet/account status loads or shows a clear account-specific error.
- Change protection mode and confirm any previous signed activation clears.
- Sign a protection intent.
- Anchor proof and open the explorer link.
- Export protection records from the Records tab.

## Vercel Deployment

The project is linked to Vercel as `shieldx`.

`vercel.json` pins the framework, frozen pnpm install command, and production build command.

Required Vercel environment variables:

- `SOSOVALUE_API_KEY`
- `SOSOVALUE_API_BASE_URL`
- `SOSOVALUE_NEWS_LANGUAGE`
- `SOSOVALUE_INDEX_TARGETS`
- `SHIELDX_SPOT_SYMBOLS`
- `SHIELDX_PERPS_SYMBOLS`
- `SODEX_MAINNET_SPOT_URL`
- `SODEX_MAINNET_PERPS_URL`
- `SODEX_TESTNET_SPOT_URL`
- `SODEX_TESTNET_PERPS_URL`
- `NEXT_PUBLIC_VALUECHAIN_MAINNET_RPC_URL`
- `NEXT_PUBLIC_VALUECHAIN_MAINNET_EXPLORER_URL`
- `NEXT_PUBLIC_VALUECHAIN_TESTNET_RPC_URL`
- `NEXT_PUBLIC_VALUECHAIN_TESTNET_EXPLORER_URL`
- `NEXT_PUBLIC_SHIELDX_REGISTRY_MAINNET`
- `NEXT_PUBLIC_SHIELDX_REGISTRY_TESTNET`
- `SHIELDX_TRUST_PROXY_HEADERS` only for non-Vercel reverse-proxy deployments; Vercel can omit it because `VERCEL=1` is automatic.

Deploy:

```bash
npx vercel --prod
```

## Remaining External Work

These items are not hardcoded in the app and need external credentials, addresses, or product decisions:

1. Deploy `ShieldXProtectionRegistry` on ValueChain mainnet and testnet, then set `NEXT_PUBLIC_SHIELDX_REGISTRY_MAINNET` and `NEXT_PUBLIC_SHIELDX_REGISTRY_TESTNET`.
2. Enable authenticated SoDEX order placement after SoDEX publishes the final trading credential/signing flow for this integration.
3. Move proof history from browser storage/export to a user-approved durable backend once the storage provider and auth model are selected.
4. Add full browser E2E tests with a mocked injected wallet provider once the CI target browser is chosen.
