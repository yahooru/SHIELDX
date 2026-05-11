# ShieldX

**One Click. Total Portfolio Protection.**

ShieldX is a non-custodial crypto portfolio protection app built for the SoSoValue + SoDEX WaveHack stack. The app turns live market intelligence into a clear protection workflow: connect a wallet, inspect risk, choose a protection mode, sign the ShieldX intent, and anchor proof on ValueChain.

ShieldX only shows live market data. If SoDEX or SoSoValue is unavailable, the dashboard shows an honest unavailable state and waits for a real refresh.

## What The App Does

- Reads live SoDEX market data for tradable `v*_vUSDC` markets.
- Reads SoDEX account state and open orders for the connected wallet.
- Uses SoSoValue market intelligence for token snapshots, BTC ETF flow, and hot news.
- Calculates a readable risk score, health score, market condition, live risk weights, and protected-funds estimate.
- Lets the user choose Light, Balanced, or Maximum protection.
- Prepares stop-loss, hedge, and stablecoin safety actions as reviewable SoDEX/ValueChain intents.
- Signs an EIP-712 protection intent through the connected wallet.
- Anchors a protection proof on ValueChain through a registry contract when configured.
- Uses a proof-layer backup only: if no registry address is configured, the app anchors the plan hash through a zero-value self-transaction while still requiring live market data for the protection model.

## How It Works

1. **Connect Wallet**
   The user connects an EVM wallet. ShieldX supports ValueChain mainnet and testnet switching from the dashboard.

2. **Load Live Intelligence**
   The server proxies SoSoValue requests so the API key never reaches the browser. The dashboard combines SoSoValue intelligence with live SoDEX market/account data.

3. **Score Risk**
   ShieldX evaluates live volatility, downside movement, liquidity, ETF flow, sentiment, and sector exposure to produce a portfolio protection score.

4. **Choose Protection**
   The user selects Light, Balanced, or Maximum protection. The mode controls stop distance, hedge intensity, and stablecoin rotation target.

5. **Sign Protection Intent**
   The user signs the protection plan. This proves the wallet approved the plan without giving ShieldX custody.

6. **Anchor On-Chain Proof**
   If a registry address is set in `.env.local`, ShieldX calls `recordProtection(bytes32,uint8,uint256,bytes)` on `ShieldXProtectionRegistry`. If not, it creates a zero-value ValueChain transaction containing the plan hash.

## Current Product

- Landing page customized from the v0 template while preserving its dark UI, liquid CTA animation, animated cards, carousel, and visual flow.
- Separate `/dashboard` app experience.
- Live SoDEX market integration:
  - `GET /markets/tickers`
  - `GET /accounts/{userAddress}/state`
  - `GET /accounts/{userAddress}/orders`
- SoSoValue server-side intelligence integration:
  - `GET /currencies`
  - `GET /currencies/{currency_id}/market-snapshot`
  - `GET /etfs/IBIT/market-snapshot`
  - `GET /news/hot`
- ValueChain network support:
  - Mainnet chain ID: `286623`
  - Testnet chain ID: `138565`
- Contract source and compile check for `ShieldXProtectionRegistry`.

## Environment

Create `.env.local` from `.env.example`:

```bash
SOSOVALUE_API_KEY=your_sosovalue_api_key_here
NEXT_PUBLIC_SHIELDX_REGISTRY_MAINNET=
NEXT_PUBLIC_SHIELDX_REGISTRY_TESTNET=
```

Notes:

- `SOSOVALUE_API_KEY` is server-only and used by `/api/market`.
- `NEXT_PUBLIC_SHIELDX_REGISTRY_MAINNET` is the deployed ValueChain mainnet registry address.
- `NEXT_PUBLIC_SHIELDX_REGISTRY_TESTNET` is the deployed ValueChain testnet registry address.
- Leave registry values blank until the contract is deployed; the dashboard will use the zero-value transaction proof path.

## Contract

Contract source:

```text
contracts/ShieldXProtectionRegistry.sol
```

The registry stores:

- user wallet
- protection plan hash
- protection mode
- risk score
- wallet signature
- timestamp

Compile check:

```bash
pnpm compile:contracts
```

<img width="1258" height="670" alt="Screenshot 2026-05-12 020306" src="https://github.com/user-attachments/assets/19da0249-e634-44e6-a8a6-32393c57d1b7" />



## Routes

- `/` - ShieldX product site.
- `/dashboard` - live protection dashboard.
- `/api/market` - SoSoValue + SoDEX market intelligence proxy.
- `/api/sodex/account` - SoDEX account state and open-order proxy.

## Local Setup

```bash
pnpm install
pnpm dev
```

Open:

```text
http://localhost:3000
```

## Verification

Run the full check before shipping:

```bash
pnpm lint
pnpm type-check
pnpm compile:contracts
pnpm build
```

Then open `/dashboard`, refresh live markets, connect a wallet, switch to ValueChain, sign the protection intent, and anchor the proof.
