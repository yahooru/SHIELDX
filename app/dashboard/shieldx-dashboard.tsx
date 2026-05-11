"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import type React from "react"
import { motion } from "framer-motion"
import { encodeFunctionData, isAddress, zeroAddress, type Address, type Hex } from "viem"
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Layers,
  Lock,
  Radio,
  RefreshCw,
  ShieldCheck,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react"
import { LiquidCtaButton } from "@/components/buttons/liquid-cta-button"
import {
  EMPTY_MARKET_SIGNALS,
  PROTECTION_MODES,
  buildProtectionPlan,
  calculateRiskSummary,
  formatPct,
  formatUsd,
  type MarketSignals,
  type PortfolioAsset,
  type ProtectionModeId,
  type ProtectionPlan,
} from "@/lib/shieldx"
import { cn } from "@/lib/utils"

interface EthereumProvider {
  request(args: { method: string; params?: unknown[] | Record<string, unknown> }): Promise<unknown>
  on?(event: "accountsChanged" | "chainChanged", listener: (...args: unknown[]) => void): void
  removeListener?(event: "accountsChanged" | "chainChanged", listener: (...args: unknown[]) => void): void
}

declare global {
  interface Window {
    ethereum?: EthereumProvider
  }
}

interface MarketResponse {
  generatedAt: string
  environment: "mainnet" | "testnet"
  assets: PortfolioAsset[]
  signals: MarketSignals
}

interface WalletState {
  address: string
  chainId: string
}

interface ActivationState {
  plan: ProtectionPlan
  planHash: `0x${string}`
  signature: Hex
  txHash?: Hex
  proofMode?: "registry" | "transaction"
  activatedAt: string
}

interface SoDexAccountState {
  state: unknown
  openOrders: unknown
  errors?: string[]
}

const VALUECHAIN_NETWORKS = {
  mainnet: {
    label: "Mainnet",
    chainId: 286623,
    chainIdHex: "0x45f9f",
    chainName: "ValueChain",
    rpcUrls: ["https://mainnet.valuechain.xyz"],
    blockExplorerUrls: ["https://main-scan.valuechain.xyz"],
  },
  testnet: {
    label: "Testnet",
    chainId: 138565,
    chainIdHex: "0x21d45",
    chainName: "ValuechainStaging",
    rpcUrls: ["https://testnet-v1.valuechain.xyz"],
    blockExplorerUrls: ["https://testnet.sodex.com/explorer"],
  },
}

const SHIELDX_REGISTRY_ABI = [
  {
    type: "function",
    name: "recordProtection",
    stateMutability: "nonpayable",
    inputs: [
      { name: "planHash", type: "bytes32" },
      { name: "mode", type: "uint8" },
      { name: "riskScore", type: "uint256" },
      { name: "signature", type: "bytes" },
    ],
    outputs: [],
  },
] as const

export function ShieldXDashboard() {
  const [environment, setEnvironment] = useState<"mainnet" | "testnet">("mainnet")
  const [mode, setMode] = useState<ProtectionModeId>("balanced")
  const [market, setMarket] = useState<MarketResponse | null>(null)
  const [wallet, setWallet] = useState<WalletState | null>(null)
  const [activation, setActivation] = useState<ActivationState | null>(null)
  const [account, setAccount] = useState<SoDexAccountState | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isActivating, setIsActivating] = useState(false)
  const [isAnchoring, setIsAnchoring] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadMarket = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch(`/api/market?env=${environment}`, { cache: "no-store" })

      if (!response.ok) {
        throw new Error("Market intelligence is unavailable.")
      }

      setMarket((await response.json()) as MarketResponse)
    } catch (loadError) {
      setMarket(null)
      setError(loadError instanceof Error ? loadError.message : "Unable to load live market data.")
    } finally {
      setIsLoading(false)
    }
  }, [environment])

  useEffect(() => {
    loadMarket()
  }, [loadMarket])

  useEffect(() => {
    if (!wallet?.address) {
      setAccount(null)
      return
    }

    const address = wallet.address
    let cancelled = false

    async function loadAccount() {
      try {
        const response = await fetch(`/api/sodex/account?env=${environment}&address=${address}`, { cache: "no-store" })

        if (!response.ok) {
          return
        }

        const data = (await response.json()) as SoDexAccountState
        if (!cancelled) setAccount(data)
      } catch {
        if (!cancelled) setAccount(null)
      }
    }

    loadAccount()

    return () => {
      cancelled = true
    }
  }, [environment, wallet?.address])

  useEffect(() => {
    if (typeof window === "undefined" || !window.ethereum?.on) return

    const handleAccounts = (accounts: unknown) => {
      const nextAddress = Array.isArray(accounts) && typeof accounts[0] === "string" ? accounts[0] : ""
      setWallet((current) => (nextAddress ? { address: nextAddress, chainId: current?.chainId ?? "" } : null))
    }

    const handleChain = (chainId: unknown) => {
      if (typeof chainId === "string") {
        setWallet((current) => (current ? { ...current, chainId } : current))
      }
    }

    window.ethereum.on("accountsChanged", handleAccounts)
    window.ethereum.on("chainChanged", handleChain)

    return () => {
      window.ethereum?.removeListener?.("accountsChanged", handleAccounts)
      window.ethereum?.removeListener?.("chainChanged", handleChain)
    }
  }, [])

  const assets = useMemo(() => market?.assets ?? [], [market?.assets])
  const signals = useMemo(() => market?.signals ?? EMPTY_MARKET_SIGNALS, [market?.signals])
  const risk = useMemo(() => calculateRiskSummary(assets, signals, mode), [assets, signals, mode])
  const previewPlan = useMemo(() => buildProtectionPlan(mode, assets, signals), [assets, signals, mode])
  const activePlan = activation?.plan ?? previewPlan
  const network = VALUECHAIN_NETWORKS[environment]
  const isOnValueChain = wallet?.chainId?.toLowerCase() === network.chainIdHex.toLowerCase()
  const hasLiveMarketData = assets.length > 0 && signals.sources.sodex === "live"
  const sourceLabel = getSourceLabel(signals.sources.sosovalue)
  const registryAddress = getRegistryAddress(environment)

  async function connectWallet() {
    if (!window.ethereum) {
      setError("No injected wallet found. Install MetaMask or another EVM wallet.")
      return null
    }

    const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[]
    const chainId = (await window.ethereum.request({ method: "eth_chainId" })) as string
    const nextWallet = { address: accounts[0], chainId }
    setWallet(nextWallet)
    setError(null)
    return nextWallet
  }

  async function switchToValueChain() {
    if (!window.ethereum) {
      setError("No injected wallet found. Install MetaMask or another EVM wallet.")
      return
    }

    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: network.chainIdHex }],
      })
    } catch (switchError) {
      if (isProviderError(switchError) && switchError.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: network.chainIdHex,
              chainName: network.chainName,
              nativeCurrency: {
                name: "SOSO",
                symbol: "SOSO",
                decimals: 18,
              },
              rpcUrls: network.rpcUrls,
              blockExplorerUrls: network.blockExplorerUrls,
            },
          ],
        })
      } else {
        throw switchError
      }
    }

    const chainId = (await window.ethereum.request({ method: "eth_chainId" })) as string
    setWallet((current) => (current ? { ...current, chainId } : current))
  }

  async function activateProtection() {
    setIsActivating(true)
    setError(null)

    try {
      const nextWallet = wallet ?? (await connectWallet())
      if (!nextWallet) return

      if (!isOnValueChain) {
        await switchToValueChain()
      }

      const plan = buildProtectionPlan(mode, assets, signals)
      if (plan.orders.length === 0) {
        throw new Error("Live SoDEX market data is required before ShieldX can prepare protection orders.")
      }

      const planHash = await sha256Hex(JSON.stringify({ plan, wallet: nextWallet.address, environment }))
      const signature = await signProtectionIntent(nextWallet.address, planHash, plan)
      const signedPlan: ProtectionPlan = {
        ...plan,
        orders: plan.orders.map((order) => ({ ...order, status: "signed" })),
      }

      setActivation({
        plan: signedPlan,
        planHash,
        signature,
        activatedAt: new Date().toISOString(),
      })
    } catch (activationError) {
      setError(activationError instanceof Error ? activationError.message : "Protection activation was rejected.")
    } finally {
      setIsActivating(false)
    }
  }

  async function signProtectionIntent(address: string, planHash: `0x${string}`, plan: ProtectionPlan) {
    if (!window.ethereum) throw new Error("Wallet provider unavailable.")

    const typedData = {
      domain: {
        name: "ShieldX Protection",
        version: "1",
        chainId: network.chainId,
        verifyingContract: registryAddress ?? zeroAddress,
      },
      types: {
        EIP712Domain: [
          { name: "name", type: "string" },
          { name: "version", type: "string" },
          { name: "chainId", type: "uint256" },
          { name: "verifyingContract", type: "address" },
        ],
        ProtectionIntent: [
          { name: "wallet", type: "address" },
          { name: "mode", type: "string" },
          { name: "riskScore", type: "uint256" },
          { name: "planHash", type: "bytes32" },
          { name: "timestamp", type: "uint256" },
        ],
      },
      primaryType: "ProtectionIntent",
      message: {
        wallet: address,
        mode: plan.mode,
        riskScore: plan.risk.score,
        planHash,
        timestamp: Math.floor(Date.now() / 1000),
      },
    }

    try {
      return (await window.ethereum.request({
        method: "eth_signTypedData_v4",
        params: [address, JSON.stringify(typedData)],
      })) as Hex
    } catch {
      const message = `ShieldX protection intent\nWallet: ${address}\nMode: ${plan.mode}\nRisk: ${plan.risk.score}\nPlan: ${planHash}`
      return (await window.ethereum.request({
        method: "personal_sign",
        params: [textToHex(message), address],
      })) as Hex
    }
  }

  async function anchorProofOnChain() {
    if (!wallet || !activation || !window.ethereum) return
    setIsAnchoring(true)
    setError(null)

    try {
      if (!isOnValueChain) {
        await switchToValueChain()
      }

      const txHash = (await window.ethereum.request({
        method: "eth_sendTransaction",
        params: [
          registryAddress
            ? {
                from: wallet.address,
                to: registryAddress,
                value: "0x0",
                data: encodeFunctionData({
                  abi: SHIELDX_REGISTRY_ABI,
                  functionName: "recordProtection",
                  args: [
                    activation.planHash,
                    modeToContractId(activation.plan.mode),
                    BigInt(activation.plan.risk.score),
                    activation.signature,
                  ],
                }),
              }
            : {
                from: wallet.address,
                to: wallet.address,
                value: "0x0",
                data: activation.planHash,
              },
        ],
      })) as Hex

      setActivation({
        ...activation,
        txHash,
        proofMode: registryAddress ? "registry" : "transaction",
        plan: {
          ...activation.plan,
          orders: activation.plan.orders.map((order) => ({ ...order, status: "anchored" })),
        },
      })
    } catch (anchorError) {
      setError(anchorError instanceof Error ? anchorError.message : "On-chain proof transaction was rejected.")
    } finally {
      setIsAnchoring(false)
    }
  }

  return (
    <section className="px-6 pb-20 pt-28">
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-4 py-2 text-sm text-zinc-400">
              <ShieldCheck className="h-4 w-4" />
              <span>{sourceLabel} + SoDEX {network.label}</span>
            </div>
            <h1 className="font-display text-4xl font-bold tracking-tight text-zinc-100 md:text-6xl">
              Protect your portfolio before the market moves.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-zinc-500">
              Wallet login, live market intelligence, protection modes, SoDEX order intents, and ValueChain proof in one
              operating screen.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row lg:items-center">
            <button
              type="button"
              onClick={() => setEnvironment(environment === "mainnet" ? "testnet" : "mainnet")}
              className="rounded-full border border-zinc-800 bg-zinc-900/70 px-5 py-3 text-sm font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100"
            >
              {network.label}
            </button>
            <button
              type="button"
              onClick={() => (wallet ? switchToValueChain() : connectWallet())}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-zinc-100 px-5 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
            >
              <Wallet className="h-4 w-4" />
              {wallet ? shortAddress(wallet.address) : "Connect Wallet"}
            </button>
          </div>
        </div>

        {error ? (
          <div className="mb-6 flex items-center gap-3 rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-4">
          <MetricCard icon={Activity} label="Portfolio Risk" value={hasLiveMarketData ? `${risk.score}/100` : "n/a"} detail={risk.level} />
          <MetricCard
            icon={ShieldCheck}
            label="Health Score"
            value={hasLiveMarketData ? `${risk.healthScore}/100` : "n/a"}
            detail="Live market model"
          />
          <MetricCard
            icon={Lock}
            label="Protected Funds"
            value={hasLiveMarketData ? `${risk.protectedFundsPct}%` : "n/a"}
            detail={`${modeLabel(mode)} mode`}
          />
          <MetricCard icon={Radio} label="SoDEX Liquidity" value={formatUsd(signals.sodexLiquidityUsd)} detail={signals.condition} />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.55fr_0.9fr]">
          <div className="space-y-6">
            <Panel>
              <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium uppercase tracking-wider text-zinc-500">Portfolio Exposure</p>
                  <h2 className="font-display mt-2 text-3xl font-bold text-zinc-100">Live protection model</h2>
                </div>
                <button
                  type="button"
                  onClick={loadMarket}
                  className="inline-flex items-center gap-2 rounded-full border border-zinc-800 px-4 py-2 text-sm text-zinc-400 transition-colors hover:text-zinc-100"
                >
                  <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
                  Refresh
                </button>
              </div>

              <div className="space-y-4">
                {assets.length > 0 ? assets.map((asset, index) => (
                  <motion.div
                    key={asset.venueSymbol}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: index * 0.04 }}
                    className="rounded-2xl border border-zinc-800/60 bg-zinc-950/70 p-4"
                  >
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-heading font-semibold text-zinc-100">{asset.symbol}</span>
                          <StatusPill>{asset.source}</StatusPill>
                        </div>
                        <p className="mt-1 text-sm text-zinc-500">{asset.name}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-zinc-100">{formatUsd(asset.price)}</p>
                        <p className={cn("text-sm", asset.change24h < 0 ? "text-red-300" : "text-emerald-300")}>
                          {formatPct(asset.change24h)}
                        </p>
                      </div>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-900">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-zinc-600 to-zinc-200"
                        initial={{ width: 0 }}
                        animate={{ width: `${asset.allocation}%` }}
                        transition={{ duration: 0.8, delay: 0.15 + index * 0.04 }}
                      />
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-zinc-500">
                      <span>{asset.allocation}% live risk weight</span>
                      <span>{asset.volatility24h.toFixed(2)}% volatility</span>
                    </div>
                  </motion.div>
                )) : (
                  <EmptyState title="Waiting for live markets" body="ShieldX waits for real SoDEX data before showing a protection model. Refresh once markets are available." />
                )}
              </div>
            </Panel>

            <Panel>
              <div className="mb-6">
                <p className="text-sm font-medium uppercase tracking-wider text-zinc-500">Protection Level</p>
                <h2 className="font-display mt-2 text-3xl font-bold text-zinc-100">Choose the shield intensity</h2>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                {PROTECTION_MODES.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => setMode(item.id)}
                    className={cn(
                      "rounded-2xl border p-4 text-left transition-all",
                      mode === item.id
                        ? "border-zinc-100 bg-zinc-100 text-zinc-950"
                        : "border-zinc-800 bg-zinc-950/70 text-zinc-300 hover:border-zinc-700",
                    )}
                  >
                    <p className="font-heading font-semibold">{item.name}</p>
                    <p className={cn("mt-2 text-sm", mode === item.id ? "text-zinc-600" : "text-zinc-500")}>
                      {item.description}
                    </p>
                    <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                      <span>Stop {item.stopLossPct}%</span>
                      <span>Hedge {item.hedgePct}%</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-heading text-lg font-semibold text-zinc-100">One click protection</p>
                  <p className="mt-1 text-sm text-zinc-500">Signs the ShieldX intent and prepares SoDEX execution orders.</p>
                </div>
                <LiquidCtaButton
                  onClick={activateProtection}
                  disabled={!hasLiveMarketData || isActivating}
                  className={isActivating ? "pointer-events-none opacity-70" : ""}
                >
                  {isActivating ? "Activating" : hasLiveMarketData ? "Protect My Portfolio" : "Waiting for Data"}
                </LiquidCtaButton>
              </div>
            </Panel>

            <Panel>
              <div className="mb-6 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium uppercase tracking-wider text-zinc-500">SoDEX Execution</p>
                  <h2 className="font-display mt-2 text-3xl font-bold text-zinc-100">Prepared order stack</h2>
                </div>
                <StatusPill>{activation ? "Signed" : "Preview"}</StatusPill>
              </div>

              <div className="space-y-3">
                {activePlan.orders.length > 0 ? activePlan.orders.map((order) => (
                  <div
                    key={order.id}
                    className="grid gap-3 rounded-2xl border border-zinc-800/60 bg-zinc-950/70 p-4 md:grid-cols-[1fr_auto]"
                  >
                    <div>
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="font-heading font-semibold text-zinc-100">{order.asset}</span>
                        <StatusPill>{order.venue}</StatusPill>
                        <StatusPill>{order.status}</StatusPill>
                      </div>
                      <p className="text-sm text-zinc-500">{order.reason}</p>
                    </div>
                    <div className="text-left md:text-right">
                      <p className="text-sm font-semibold text-zinc-100">{order.orderType}</p>
                      <p className="text-sm text-zinc-500">
                        {order.quantityPct}% {order.triggerPrice ? `at ${formatUsd(order.triggerPrice)}` : "target"}
                      </p>
                    </div>
                  </div>
                )) : (
                  <EmptyState title="No protection orders yet" body="Orders are prepared only from live SoDEX markets and a signed wallet intent." />
                )}
              </div>
            </Panel>
          </div>

          <aside className="space-y-6">
            <Panel>
              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-heading text-xl font-semibold text-zinc-100">Wallet Login</h2>
                {wallet ? <CheckCircle2 className="h-5 w-5 text-emerald-300" /> : <Wallet className="h-5 w-5 text-zinc-500" />}
              </div>
              <div className="space-y-3 text-sm">
                <InfoRow label="Address" value={wallet ? shortAddress(wallet.address) : "Not connected"} />
                <InfoRow label="Network" value={isOnValueChain ? network.chainName : wallet ? "Wrong network" : network.chainName} />
                <InfoRow label="Chain ID" value={network.chainId.toString()} />
              </div>
              <button
                type="button"
                onClick={() => (wallet ? switchToValueChain() : connectWallet())}
                className="mt-5 w-full rounded-full border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800"
              >
                {wallet ? `Use ${network.chainName}` : "Connect Wallet"}
              </button>
            </Panel>

            <Panel>
              <div className="mb-5 flex items-center gap-3">
                <Zap className="h-5 w-5 text-zinc-400" />
                <h2 className="font-heading text-xl font-semibold text-zinc-100">Activation State</h2>
              </div>
              <div className="space-y-3 text-sm">
                <InfoRow label="Intent" value={activation ? "Signed" : "Waiting"} />
                <InfoRow label="Plan hash" value={activation ? compactHash(activation.planHash) : "Not created"} />
                <InfoRow label="Registry" value={registryAddress ? shortAddress(registryAddress) : "Self-tx proof"} />
                <InfoRow label="Proof" value={activation?.proofMode === "registry" ? "Contract" : activation?.txHash ? "Transaction" : "Pending"} />
                <InfoRow label="Hedges" value={`${activePlan.hedgeCount}`} />
                <InfoRow label="Stops" value={`${activePlan.stopLossCount}`} />
              </div>
              <button
                type="button"
                onClick={anchorProofOnChain}
                disabled={!activation || isAnchoring}
                className="mt-5 w-full rounded-full bg-zinc-100 px-4 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isAnchoring
                  ? "Anchoring"
                  : activation?.txHash
                    ? "Proof Anchored"
                    : registryAddress
                      ? "Anchor Registry Proof"
                      : "Anchor On-Chain Proof"}
              </button>
              {activation?.txHash ? (
                <a
                  href={`${network.blockExplorerUrls[0]}/tx/${activation.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center gap-2 text-sm text-zinc-400 transition-colors hover:text-zinc-100"
                >
                  View transaction <ExternalLink className="h-4 w-4" />
                </a>
              ) : null}
            </Panel>

            <Panel>
              <div className="mb-5 flex items-center gap-3">
                <Layers className="h-5 w-5 text-zinc-400" />
                <h2 className="font-heading text-xl font-semibold text-zinc-100">Market Signals</h2>
              </div>
              <div className="space-y-3 text-sm">
                <InfoRow label="Condition" value={signals.condition} />
                <InfoRow label="Sentiment" value={signals.sentiment} />
                <InfoRow label="ETF flow" value={formatUsd(signals.etfNetFlowUsd)} />
                <InfoRow label="SoSoValue" value={signals.sources.sosovalue} />
              </div>
              <div className="mt-5 space-y-3">
                {signals.hotNews.length > 0 ? signals.hotNews.slice(0, 3).map((item) => (
                  <p key={item} className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-sm text-zinc-500">
                    {item}
                  </p>
                )) : (
                  <p className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-sm text-zinc-500">
                    No live SoSoValue headline returned for this refresh.
                  </p>
                )}
              </div>
            </Panel>

            <Panel>
              <div className="mb-5 flex items-center gap-3">
                <Radio className="h-5 w-5 text-zinc-400" />
                <h2 className="font-heading text-xl font-semibold text-zinc-100">SoDEX Account</h2>
              </div>
              <div className="space-y-3 text-sm">
                <InfoRow label="State" value={account?.state ? "Loaded" : wallet ? "No balance yet" : "Connect wallet"} />
                <InfoRow label="Open orders" value={summarizeCollection(account?.openOrders)} />
                <InfoRow label="Endpoint" value={network.label} />
              </div>
              {account?.errors?.length ? <p className="mt-4 text-sm text-zinc-500">{account.errors[0]}</p> : null}
            </Panel>
          </aside>
        </div>
      </div>
    </section>
  )
}

function MetricCard({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: LucideIcon
  label: string
  value: string
  detail: string
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="rounded-2xl border border-zinc-800/60 bg-zinc-900/50 p-5"
    >
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800">
        <Icon className="h-5 w-5 text-zinc-400" />
      </div>
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="font-display mt-1 text-3xl font-bold text-zinc-100">{value}</p>
      <p className="mt-1 text-sm text-zinc-500">{detail}</p>
    </motion.div>
  )
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-zinc-800/60 bg-zinc-900/50 p-5 md:p-6">{children}</div>
}

function StatusPill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-400">
      {children}
    </span>
  )
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-zinc-800/60 bg-zinc-950/70 p-5">
      <p className="font-heading font-semibold text-zinc-100">{title}</p>
      <p className="mt-2 text-sm leading-6 text-zinc-500">{body}</p>
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-zinc-800/60 pb-3 last:border-b-0 last:pb-0">
      <span className="text-zinc-500">{label}</span>
      <span className="max-w-[12rem] truncate text-right font-medium text-zinc-200">{value}</span>
    </div>
  )
}

function modeLabel(mode: ProtectionModeId) {
  return PROTECTION_MODES.find((item) => item.id === mode)?.shortName ?? "Balanced"
}

function getSourceLabel(status: MarketSignals["sources"]["sosovalue"]) {
  if (status === "live") return "SoSoValue live"
  if (status === "unconfigured") return "SoSoValue key needed"
  if (status === "error") return "SoSoValue unavailable"
  return "SoSoValue unavailable"
}

function modeToContractId(mode: ProtectionModeId) {
  if (mode === "light") return 1
  if (mode === "maximum") return 3
  return 2
}

function getRegistryAddress(environment: "mainnet" | "testnet"): Address | undefined {
  const address =
    environment === "mainnet"
      ? process.env.NEXT_PUBLIC_SHIELDX_REGISTRY_MAINNET
      : process.env.NEXT_PUBLIC_SHIELDX_REGISTRY_TESTNET

  return address && isAddress(address) ? address : undefined
}

function shortAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}

function compactHash(hash: string) {
  return `${hash.slice(0, 10)}...${hash.slice(-6)}`
}

function textToHex(value: string) {
  return `0x${Array.from(new TextEncoder().encode(value))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")}`
}

async function sha256Hex(value: string): Promise<`0x${string}`> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
  const hash = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")

  return `0x${hash}`
}

function summarizeCollection(value: unknown) {
  if (Array.isArray(value)) return `${value.length}`
  if (value && typeof value === "object" && "orders" in value && Array.isArray((value as { orders?: unknown[] }).orders)) {
    return `${(value as { orders: unknown[] }).orders.length}`
  }

  return "0"
}

function isProviderError(error: unknown): error is { code: number } {
  return typeof error === "object" && error !== null && "code" in error && typeof (error as { code: unknown }).code === "number"
}
