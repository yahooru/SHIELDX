# ShieldX

**One click portfolio protection for SoSoValue + SoDEX WaveHack.**

ShieldX is a non-custodial crypto protection dashboard built for WaveHack Wave 2. It combines live SoSoValue intelligence, SoDEX market/account data, and ValueChain proof anchoring into one protection workflow: refresh live sources, connect a wallet, review the risk model, choose a protection mode, sign an EIP-712 intent, and anchor a proof on-chain.

Production: https://shieldx-liart.vercel.app

The app does not fake market data. If a required upstream source is unavailable, the dashboard shows that source state and blocks activation until live SoDEX spot data and SoSoValue intelligence are available.

## Current Wave

ShieldX is currently in **Wave 2**.

Wave 2 focused on moving the project from a visual prototype into a verifiable integration demo with live data, transparent risk scoring, wallet proofs, deployment, and better documentation.

## What The App Does

- Reads live SoDEX spot markets for tradable `v*_vUSDC` pairs.
- Reads live SoDEX perps markets for hedge availability, funding, and open interest.
- Reads connected-wallet SoDEX spot/perps account state, open orders, and perps positions.
- Uses SoSoValue token snapshots for BTC, ETH, and SOL.
- Uses SoSoValue ETF flow, hot news, and SSI Index snapshots/constituents.
- Reweights the protection model by connected-wallet spot balances when SoDEX returns wallet exposure.
- Falls back to a live market preview before wallet exposure is available.
- Calculates a transparent risk score, health score, confidence level, source health, weighted risk contributions, and stress scenarios.
- Prepares reviewable stop-loss, hedge, and stable-rotation intents.
- Signs an EIP-712 protection intent with the connected wallet.
- Anchors proof through `ShieldXProtectionRegistry` when deployed, or through a zero-value proof transaction while registry addresses are blank.

## Product Flow

1. **Load live intelligence**
   `/api/market` gathers SoDEX spot/perps and SoSoValue intelligence server-side.

2. **Connect wallet**
   The dashboard reads wallet address and chain ID from the injected EVM provider.

3. **Read wallet exposure**
   `/api/sodex/account` proxies SoDEX spot/perps account state. When spot balances are returned, ShieldX uses wallet value instead of market liquidity for allocations.

4. **Choose protection mode**
   Light, Balanced, and Maximum modes adjust stop distance, hedge intensity, and stablecoin rotation.

5. **Sign intent**
   The wallet signs EIP-712 typed data for the selected plan hash, mode, risk score, and timestamp.

6. **Anchor proof**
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

ValueChain:

- Mainnet chain ID: `286623`
- Testnet chain ID: `138565`
- Registry proof support through `contracts/ShieldXProtectionRegistry.sol`

## Wave 2 Work Completed

- Built the separate `/dashboard` app experience.
- Added SoDEX spot market reads for live portfolio-facing assets.
- Added SoDEX perps market reads for hedge coverage, funding, and open interest.
- Added SoDEX account proxy reads for spot state/orders plus perps state/orders/positions.
- Added SoSoValue server-side API integration so the API key never reaches the browser.
- Added SoSoValue SSI Index support for `ssiMAG7` and `ssiMeme`, including snapshots and constituents.
- Added source health states for SoDEX spot, SoDEX perps, SoSoValue, and SoSoValue Indexes.
- Added wallet-balance weighting when SoDEX returns connected-wallet spot balances.
- Added the `Protect`, `Signals`, `Validation`, and `Records` dashboard views.
- Added transparent risk weight breakdowns for movement, liquidity, sector, SSI stress, ETF flow, sentiment, hedge coverage, volatility, and market condition.
- Added stress scenarios with estimated unprotected vs protected drawdown.
- Added local protection records for signed intents and anchored proof transactions.
- Added API envelope validation for SoSoValue and SoDEX responses.
- Added lightweight API rate limiting for upstream protection.
- Hardened the registry contract with EIP-712 signature verification, mode/risk/timestamp checks, duplicate-plan protection, and malformed-signature rejection.
- Added production security headers and disabled the Next.js powered-by header.
- Updated local and Vercel production/development environment variables with current credentials.
- Deployed the app to Vercel production.
- Rewrote the README with complete setup, verification, deployment, and roadmap details.

## Security And Reliability

- `SOSOVALUE_API_KEY` and `OPENAI_API_KEY` are server-only and must never use the `NEXT_PUBLIC_` prefix.
- API routes validate upstream provider envelopes and reject non-zero provider `code` responses.
- API routes include lightweight per-IP rate limiting to protect the SoSoValue and SoDEX upstreams.
- Next.js disables the powered-by header and adds basic production security headers.
- The registry verifies EIP-712 signatures, validates mode/risk/timestamp, blocks duplicate plan hashes, and rejects malformed signatures.
- Local proof history is stored in browser `localStorage`; durable user-approved storage is Wave 3 work.

## Environment

Create `.env.local` from `.env.example`:

```bash
SOSOVALUE_API_KEY=your_sosovalue_api_key_here
OPENAI_API_KEY=
SOSOVALUE_API_BASE_URL=https://openapi.sosovalue.com/openapi/v1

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
```

Registry addresses can stay blank until the contract is deployed. When blank, the dashboard uses the self-transaction proof fallback.

## Local Setup

```bash
pnpm install
pnpm dev
```

Open:

```text
http://localhost:3000
```

If `pnpm` is not on PATH, the local binaries in `node_modules/.bin` can still run the checks.

## Verification

Run before shipping:

```bash
pnpm lint
pnpm type-check
pnpm compile:contracts
pnpm build
```

Manual smoke test:

- Open `/dashboard`.
- Confirm Source Health shows SoDEX spot, SoDEX perps, SoSoValue, and SoSoValue Indexes as live.
- Connect an EVM wallet.
- Switch to ValueChain mainnet or testnet.
- Confirm wallet/account status loads.
- Sign a protection intent.
- Anchor proof and open the explorer link.

Latest production smoke test:

- `/` returned `200`.
- `/dashboard` returned `200`.
- `/api/market?env=mainnet` returned live SoDEX, SoDEX perps, SoSoValue, and SSI sources.
- `/api/market?env=testnet` returned live SoDEX, SoDEX perps, SoSoValue, and SSI sources.
- `/api/sodex/account` returned spot and perps account state.

## Vercel Deployment

The project is linked to Vercel as `shieldx`.

Required Vercel environment variables:

- `SOSOVALUE_API_KEY`
- `OPENAI_API_KEY`
- `SOSOVALUE_API_BASE_URL`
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

Deploy:

```bash
npx vercel --prod
```

## Wave 3 Roadmap

Wave 3 should turn ShieldX from a signed-intent demo into a deeper protection product.

- Deploy `ShieldXProtectionRegistry` on ValueChain mainnet and testnet, then set `NEXT_PUBLIC_SHIELDX_REGISTRY_MAINNET` and `NEXT_PUBLIC_SHIELDX_REGISTRY_TESTNET`.
- Add authenticated SoDEX order placement once the final trading credential/signing flow is available.
- Add a post-sign review screen that clearly separates prepared actions, signed intent, registry proof, and actual execution.
- Move proof history from `localStorage` to durable user-approved storage.
- Add wallet-level PnL, open-order, and perps-position risk into the score.
- Add alerts for source downtime, high risk, hedge gaps, and large SSI drawdowns.
- Add unit tests for API parsers, wallet exposure mapping, risk scoring, and registry signature verification.
- Add end-to-end dashboard tests with a mocked wallet provider.
- Add an admin/debug source-health page for judges and maintainers.
- Add clearer mobile QA screenshots and a short demo script for judging.
