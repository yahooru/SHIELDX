# ShieldX

**One Click. Total Portfolio Protection.**

ShieldX is an automated crypto portfolio protection app for WaveHack. It combines the hackathon stack in a simple user flow:

- **SoSoValue** for market intelligence, ETF flow, hot news, and token snapshots.
- **SoDEX** for live market data, wallet account state, and prepared execution intents.
- **ValueChain** for wallet login, network switching, and optional on-chain protection proof.

The product goal is simple: users connect a wallet, choose a protection level, click **Protect My Portfolio**, sign the protection intent, and get a clear hedge/stop/stablecoin protection plan before volatility hits.

## What Is Built In Wave 1

Wave 1 is the working MVP currently in this repository.

- Landing page adapted from the v0 template while preserving the original dark visual style, section flow, liquid button animation, cards, animated charts, and carousel motion.
- Separate `/dashboard` app experience instead of putting everything on one page.
- Wallet-connect login through the injected EVM provider.
- Mainnet/testnet ValueChain network setup:
  - Mainnet chain ID: `286623`
  - Testnet chain ID: `138565`
- Live SoDEX market-data integration through:
  - `GET /markets/tickers`
  - `GET /accounts/{userAddress}/state`
  - `GET /accounts/{userAddress}/orders`
- SoSoValue-backed risk intelligence through server-side API proxying:
  - `GET /currencies`
  - `GET /currencies/{currency_id}/market-snapshot`
  - `GET /etfs/IBIT/market-snapshot`
  - `GET /news/hot`
- Portfolio risk score, health score, market condition, protected funds estimate, active hedge count, and risk notes.
- Three protection modes:
  - Light Protection
  - Balanced Protection
  - Maximum Protection
- Prepared stop-loss, hedge, and stablecoin rotation order stack.
- EIP-712 wallet signature for the ShieldX protection intent.
- Optional ValueChain registry contract call that records the protection plan hash, mode, risk score, and wallet signature on-chain.
- Zero-value ValueChain self-transaction fallback when no registry contract address is configured yet.
- Production-safe fallback data if the SoSoValue API key is missing or temporarily unavailable.

Wave 1 does **not** blindly move user funds. It prepares and signs protection intent, reads live exchange/account state, and can anchor a proof on-chain. Real trade submission is intentionally guarded until the user has a funded SoDEX account, exact account IDs, deployed registry/executor addresses, and final execution confirmation.

## Wave 2 Roadmap

Wave 2 turns the MVP into a deeper automated protection system.

- Full SoDEX signed write adapter using official `ExchangeAction` payload hashing and API signature headers.
- Funded-account execution checks for balances, symbol IDs, precision, min notional, and lot-size rules.
- Real stop-loss and trailing-profit automation where supported by SoDEX spot/perps order types.
- Telegram/email alerts for risk-score changes, ETF outflows, and emergency volatility events.
- Protection history with saved profit, prevented loss, and hedge performance tracking.
- Multi-wallet imports and portfolio grouping.
- Strategy backtesting against recent SoSoValue/SoDEX data.
- Risk preset governance so users can share and reuse protection profiles.

## Wave 3 Roadmap

Wave 3 expands ShieldX from a single-wallet app into a protection network.

- DAO treasury protection mode with multisig-friendly approvals.
- Cross-chain position discovery and protection routing.
- Mobile app for overnight protection and emergency approvals.
- Keeper automation for periodic monitoring and trigger execution.
- Copy hedge strategies and public strategy marketplace.
- AI recommendation layer that explains why a protection action is suggested.
- Institutional reporting for risk committees, funds, and treasuries.

## Local Setup

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

Create `.env.local` from `.env.example`:

```bash
SOSOVALUE_API_KEY=your_sosovalue_api_key_here
NEXT_PUBLIC_SHIELDX_REGISTRY_MAINNET=
NEXT_PUBLIC_SHIELDX_REGISTRY_TESTNET=
```

The API key is only read on the server through `/api/market`, so it is not exposed to the browser bundle.

Registry contract source lives at `contracts/ShieldXProtectionRegistry.sol`. Once deployed on ValueChain, add the deployed address to the matching `NEXT_PUBLIC_SHIELDX_REGISTRY_*` value and the dashboard will call `recordProtection(bytes32,uint8,uint256,bytes)`. If the address is blank, ShieldX still anchors the plan hash through a zero-value transaction to the connected wallet.

## Important Routes

- `/` - ShieldX landing page.
- `/dashboard` - working portfolio protection dashboard.
- `/api/market` - SoSoValue + SoDEX market intelligence proxy.
- `/api/sodex/account` - SoDEX account state and open-order proxy.

## Verification

Recommended checks before submission:

```bash
pnpm type-check
pnpm compile:contracts
pnpm build
```

Then connect an EVM wallet, switch to ValueChain mainnet or testnet, sign a ShieldX protection intent, and optionally anchor the plan hash on-chain.
