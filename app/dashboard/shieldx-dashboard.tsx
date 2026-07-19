"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import type React from "react"
import { motion } from "framer-motion"
import { encodeFunctionData, isAddress, zeroAddress, type Address, type Hex } from "viem"
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Gauge,
  History,
  Layers,
  LineChart,
  ListChecks,
  Lock,
  Radio,
  RefreshCw,
  Scale,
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
  clamp,
  formatPct,
  formatUsd,
  type DataSourceStatus,
  type MarketSignals,
  type PortfolioAsset,
  type ProtectionModeId,
  type ProtectionPlan,
  type RiskContribution,
  type StressScenario,
} from "@/lib/shieldx"
import { buildAccountAccessMessage, type ShieldXEnvironment } from "@/lib/shieldx-env"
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
  environment: ShieldXEnvironment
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
  intentTimestamp: number
  txHash?: Hex
  proofMode?: "registry" | "transaction"
  activatedAt: string
}

interface AccountVenueState {
  state: unknown
  openOrders: unknown
  openPositions?: unknown
  errors?: string[]
}

interface SoDexAccountState {
  spot?: AccountVenueState
  perps?: AccountVenueState
  state?: unknown
  openOrders?: unknown
  errors?: string[]
}

interface ProtectionRecord {
  planId: string
  planHash: `0x${string}`
  mode: ProtectionModeId
  riskScore: number
  orderCount: number
  environment: ShieldXEnvironment
  signedAt: string
  anchoredAt?: string
  txHash?: Hex
  proofMode?: "registry" | "transaction"
}

const RECORDS_STORAGE_KEY = "shieldx.protection.records"

const DASHBOARD_VIEWS = [
  { id: "protect", label: "Protect", icon: ShieldCheck },
  { id: "signals", label: "Signals", icon: LineChart },
  { id: "macro", label: "Macro", icon: CalendarClock },
  { id: "validation", label: "Validation", icon: ListChecks },
  { id: "records", label: "Records", icon: History },
] as const

type DashboardViewId = (typeof DASHBOARD_VIEWS)[number]["id"]

const VALUECHAIN_MAINNET_RPC_URL = process.env.NEXT_PUBLIC_VALUECHAIN_MAINNET_RPC_URL?.trim() || "https://mainnet.valuechain.xyz"
const VALUECHAIN_MAINNET_EXPLORER_URL = process.env.NEXT_PUBLIC_VALUECHAIN_MAINNET_EXPLORER_URL?.trim() || "https://main-scan.valuechain.xyz"
const VALUECHAIN_TESTNET_RPC_URL = process.env.NEXT_PUBLIC_VALUECHAIN_TESTNET_RPC_URL?.trim() || "https://testnet-v1.valuechain.xyz"
const VALUECHAIN_TESTNET_EXPLORER_URL = process.env.NEXT_PUBLIC_VALUECHAIN_TESTNET_EXPLORER_URL?.trim() || "https://testnet.sodex.com/explorer"

const VALUECHAIN_NETWORKS = {
  mainnet: {
    label: "Mainnet",
    chainId: 286623,
    chainIdHex: "0x45f9f",
    chainName: "ValueChain",
    rpcUrls: [VALUECHAIN_MAINNET_RPC_URL],
    blockExplorerUrls: [VALUECHAIN_MAINNET_EXPLORER_URL],
  },
  testnet: {
    label: "Testnet",
    chainId: 138565,
    chainIdHex: "0x21d45",
    chainName: "ValuechainStaging",
    rpcUrls: [VALUECHAIN_TESTNET_RPC_URL],
    blockExplorerUrls: [VALUECHAIN_TESTNET_EXPLORER_URL],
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
      { name: "signedAt", type: "uint256" },
      { name: "signature", type: "bytes" },
    ],
    outputs: [],
  },
] as const

export function ShieldXDashboard() {
  const [environment, setEnvironment] = useState<ShieldXEnvironment>("mainnet")
  const [view, setView] = useState<DashboardViewId>("protect")
  const [mode, setMode] = useState<ProtectionModeId>("balanced")
  const [market, setMarket] = useState<MarketResponse | null>(null)
  const [wallet, setWallet] = useState<WalletState | null>(null)
  const [activation, setActivation] = useState<ActivationState | null>(null)
  const [records, setRecords] = useState<ProtectionRecord[]>([])
  const [account, setAccount] = useState<SoDexAccountState | null>(null)
  const [accountError, setAccountError] = useState<string | null>(null)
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
        throw new Error(await readApiError(response, "Market intelligence is unavailable."))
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
    setRecords(readProtectionRecords())
  }, [])

  useEffect(() => {
    setAccount(null)
    setAccountError(null)

    if (!wallet?.address) {
      return
    }

    const address = wallet.address
    let cancelled = false

    async function loadAccount() {
      try {
        const message = buildAccountAccessMessage({
          address,
          environment,
          issuedAt: new Date().toISOString(),
        })
        const signature = await signAccountAccessMessage(window.ethereum, address, message)
        const response = await fetch(`/api/sodex/account?env=${environment}&address=${address}`, {
          cache: "no-store",
          headers: {
            "x-shieldx-account-message": message,
            "x-shieldx-account-signature": signature,
          },
        })

        if (!response.ok) {
          throw new Error(await readApiError(response, "SoDEX account data is unavailable."))
        }

        const data = (await response.json()) as SoDexAccountState
        if (!cancelled) {
          setAccount(data)
          setAccountError(null)
        }
      } catch (loadError) {
        if (!cancelled) {
          setAccount(null)
          setAccountError(loadError instanceof Error ? loadError.message : "SoDEX account data is unavailable.")
        }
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

  const upsertProtectionRecord = useCallback((record: ProtectionRecord) => {
    setRecords((current) => {
      const next = [record, ...current.filter((item) => item.planHash !== record.planHash)].slice(0, 8)
      writeProtectionRecords(next)
      return next
    })
  }, [])

  const marketAssets = useMemo(() => market?.assets ?? [], [market?.assets])
  const walletAssets = useMemo(() => deriveWalletAssets(marketAssets, account), [marketAssets, account])
  const hasWalletExposure = walletAssets.length > 0
  const assets = hasWalletExposure ? walletAssets : marketAssets
  const signals = useMemo(() => market?.signals ?? EMPTY_MARKET_SIGNALS, [market?.signals])
  const risk = useMemo(() => calculateRiskSummary(assets, signals, mode), [assets, signals, mode])
  const previewPlan = useMemo(() => buildProtectionPlan(mode, assets, signals), [assets, signals, mode])
  const activePlan = activation?.plan ?? previewPlan
  const network = VALUECHAIN_NETWORKS[environment]
  const isOnValueChain = wallet?.chainId?.toLowerCase() === network.chainIdHex.toLowerCase()
  const hasLiveSoDexSpot = assets.length > 0 && signals.sources.sodex === "live"
  const hasRequiredIntel = signals.sources.sosovalue === "live" && signals.sources.sosovalueIndexes === "live"
  const canActivate = hasLiveSoDexSpot && hasRequiredIntel && activePlan.orders.length > 0
  const sourceLabel = getSourceLabel(signals)
  const registryAddress = getRegistryAddress(environment)
  const activationCta = !hasLiveSoDexSpot ? "Waiting for SoDEX" : !hasRequiredIntel ? "Waiting for Intel" : "Sign Protection Intent"
  const protectionSnapshotKey = useMemo(() => {
    const assetKey = assets
      .map((asset) => `${asset.venueSymbol}:${asset.allocation}:${asset.price}:${asset.change24h}:${asset.walletValueUsd ?? 0}`)
      .join("|")
    const sourceKey = Object.entries(signals.sources)
      .map(([key, status]) => `${key}:${status}`)
      .join("|")

    return [environment, mode, wallet?.address ?? "no-wallet", market?.generatedAt ?? "no-market", assetKey, sourceKey, signals.macroRiskLevel].join("::")
  }, [assets, environment, market?.generatedAt, mode, signals.macroRiskLevel, signals.sources, wallet?.address])

  useEffect(() => {
    setActivation(null)
  }, [protectionSnapshotKey])

  async function connectWallet() {
    if (!window.ethereum) {
      setError("No injected wallet found. Install MetaMask or another EVM wallet.")
      return null
    }

    const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[]
    const address = accounts[0]
    if (!address) {
      throw new Error("No wallet account was returned by the provider.")
    }

    const chainId = (await window.ethereum.request({ method: "eth_chainId" })) as string
    const nextWallet = { address, chainId }
    setWallet(nextWallet)
    setError(null)
    return nextWallet
  }

  async function switchToValueChain() {
    if (!window.ethereum) {
      setError("No injected wallet found. Install MetaMask or another EVM wallet.")
      throw new Error("No injected wallet found. Install MetaMask or another EVM wallet.")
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
        await window.ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: network.chainIdHex }],
        })
      } else {
        throw switchError
      }
    }

    const chainId = (await window.ethereum.request({ method: "eth_chainId" })) as string
    if (chainId.toLowerCase() !== network.chainIdHex.toLowerCase()) {
      throw new Error(`Switch your wallet to ${network.chainName} before signing.`)
    }

    setWallet((current) => (current ? { ...current, chainId } : current))
    return chainId
  }

  async function activateProtection() {
    setIsActivating(true)
    setError(null)

    try {
      if (!canActivate) {
        throw new Error("Live SoDEX, SoSoValue, and SSI Index data are required before ShieldX can activate protection.")
      }

      const nextWallet = wallet ?? (await connectWallet())
      if (!nextWallet) return
      let activeWallet = nextWallet

      if (activeWallet.chainId.toLowerCase() !== network.chainIdHex.toLowerCase()) {
        const chainId = await switchToValueChain()
        activeWallet = { ...activeWallet, chainId }
      }

      const plan = buildProtectionPlan(mode, assets, signals)
      if (plan.orders.length === 0) {
        throw new Error("Live SoDEX market data is required before ShieldX can prepare protection orders.")
      }

      const intentTimestamp = Math.floor(Date.now() / 1000)
      const planHash = await sha256Hex(JSON.stringify({ plan, wallet: activeWallet.address, environment }))
      const signature = await signProtectionIntent(activeWallet.address, planHash, plan, intentTimestamp)
      const signedPlan: ProtectionPlan = {
        ...plan,
        orders: plan.orders.map((order) => ({ ...order, status: "signed" })),
      }
      const nextActivation = {
        plan: signedPlan,
        planHash,
        signature,
        intentTimestamp,
        activatedAt: new Date(intentTimestamp * 1000).toISOString(),
      }

      setActivation(nextActivation)
      upsertProtectionRecord({
        planId: signedPlan.id,
        planHash,
        mode: signedPlan.mode,
        riskScore: signedPlan.risk.score,
        orderCount: signedPlan.orders.length,
        environment,
        signedAt: nextActivation.activatedAt,
      })
    } catch (activationError) {
      setError(activationError instanceof Error ? activationError.message : "Protection activation was rejected.")
    } finally {
      setIsActivating(false)
    }
  }

  async function signProtectionIntent(address: string, planHash: `0x${string}`, plan: ProtectionPlan, intentTimestamp: number) {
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
          { name: "mode", type: "uint8" },
          { name: "riskScore", type: "uint256" },
          { name: "planHash", type: "bytes32" },
          { name: "timestamp", type: "uint256" },
        ],
      },
      primaryType: "ProtectionIntent",
      message: {
        wallet: address,
        mode: modeToContractId(plan.mode),
        riskScore: plan.risk.score,
        planHash,
        timestamp: intentTimestamp,
      },
    }

    try {
      return (await window.ethereum.request({
        method: "eth_signTypedData_v4",
        params: [address, JSON.stringify(typedData)],
      })) as Hex
    } catch (signError) {
      if (registryAddress) {
        throw signError
      }

      const message = `ShieldX protection intent\nWallet: ${address}\nMode: ${plan.mode}\nRisk: ${plan.risk.score}\nPlan: ${planHash}\nTimestamp: ${intentTimestamp}`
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
      if (wallet.chainId.toLowerCase() !== network.chainIdHex.toLowerCase()) {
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
                    BigInt(activation.intentTimestamp),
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

      const anchoredAt = new Date().toISOString()
      const nextActivation: ActivationState = {
        ...activation,
        txHash,
        proofMode: registryAddress ? "registry" : "transaction",
        activatedAt: activation.activatedAt,
        plan: {
          ...activation.plan,
          orders: activation.plan.orders.map((order) => ({ ...order, status: "anchored" })),
        },
      }

      setActivation(nextActivation)
      upsertProtectionRecord({
        planId: nextActivation.plan.id,
        planHash: nextActivation.planHash,
        mode: nextActivation.plan.mode,
        riskScore: nextActivation.plan.risk.score,
        orderCount: nextActivation.plan.orders.length,
        environment,
        signedAt: nextActivation.activatedAt,
        anchoredAt,
        txHash,
        proofMode: nextActivation.proofMode,
      })
    } catch (anchorError) {
      setError(anchorError instanceof Error ? anchorError.message : "On-chain proof transaction was rejected.")
    } finally {
      setIsAnchoring(false)
    }
  }

  const renderProtectView = () => (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_0.9fr]">
      <div className="space-y-6">
        <Panel>
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium uppercase tracking-wide text-zinc-500">Portfolio Exposure</p>
              <h2 className="font-display mt-2 text-2xl font-bold text-zinc-100 sm:text-3xl">
                {hasWalletExposure ? "Wallet protection model" : "Live market preview"}
              </h2>
            </div>
            <button
              type="button"
              onClick={loadMarket}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 px-4 py-2 text-sm text-zinc-400 transition-colors hover:text-zinc-100 sm:w-auto"
            >
              <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
              Refresh
            </button>
          </div>

          <div className="space-y-3">
            {assets.length > 0 ? (
              assets.map((asset, index) => (
                <motion.div
                  key={asset.venueSymbol}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: index * 0.04 }}
                  className="rounded-xl border border-zinc-800/60 bg-zinc-950/60 p-4"
                >
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-heading font-semibold text-zinc-100">{asset.symbol}</span>
                        <StatusPill>{asset.source}</StatusPill>
                      </div>
                      <p className="mt-1 text-sm text-zinc-500">{asset.name}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-semibold text-zinc-100">{formatUsd(asset.price)}</p>
                      <p className={cn("text-sm", asset.change24h < 0 ? "text-red-300" : "text-emerald-300")}>
                        {formatPct(asset.change24h)}
                      </p>
                    </div>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-zinc-900">
                    <motion.div
                      className="h-full rounded-full bg-zinc-200"
                      initial={{ width: 0 }}
                      animate={{ width: `${clamp(asset.allocation, 0, 100)}%` }}
                      transition={{ duration: 0.7, delay: 0.12 + index * 0.04 }}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                    <span>{asset.allocation}% {hasWalletExposure ? "wallet" : "live"} risk weight</span>
                    {asset.walletValueUsd !== undefined ? <span>Wallet {formatUsd(asset.walletValueUsd)}</span> : null}
                    <span>{asset.volatility24h.toFixed(2)}% volatility</span>
                    {asset.roi7d !== undefined ? <span>SSI 7d {formatPct(asset.roi7d)}</span> : null}
                  </div>
                </motion.div>
              ))
            ) : (
              <EmptyState title="Waiting for live markets" body="ShieldX waits for real SoDEX data before showing a protection model." />
            )}
          </div>
        </Panel>

        <Panel>
          <div className="mb-6">
            <p className="text-sm font-medium uppercase tracking-wide text-zinc-500">Protection Level</p>
            <h2 className="font-display mt-2 text-2xl font-bold text-zinc-100 sm:text-3xl">Choose shield intensity</h2>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {PROTECTION_MODES.map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => setMode(item.id)}
                aria-pressed={mode === item.id}
                className={cn(
                  "rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400",
                  mode === item.id
                    ? "border-zinc-100 bg-zinc-100 text-zinc-950"
                    : "border-zinc-800 bg-zinc-950/70 text-zinc-300 hover:border-zinc-700",
                )}
              >
                <p className="font-heading font-semibold">{item.name}</p>
                <p className={cn("mt-2 text-sm leading-6", mode === item.id ? "text-zinc-600" : "text-zinc-500")}>
                  {item.description}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <span>Stop {item.stopLossPct}%</span>
                  <span>Hedge {item.hedgePct}%</span>
                </div>
              </button>
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-heading text-lg font-semibold text-zinc-100">Protection intent</p>
              <p className="mt-1 text-sm text-zinc-500">Review the SoDEX order stack, sign the EIP-712 intent, then anchor proof on ValueChain.</p>
            </div>
            <LiquidCtaButton
              onClick={activateProtection}
              disabled={!canActivate || isActivating}
              className={cn("w-full sm:w-auto", isActivating && "pointer-events-none opacity-70")}
            >
              {isActivating ? "Activating" : activationCta}
            </LiquidCtaButton>
          </div>
        </Panel>

        <Panel>
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium uppercase tracking-wide text-zinc-500">SoDEX Execution</p>
              <h2 className="font-display mt-2 text-2xl font-bold text-zinc-100 sm:text-3xl">Prepared order stack</h2>
            </div>
            <StatusPill tone={activation ? "good" : "default"}>{activation ? "Signed" : "Preview"}</StatusPill>
          </div>

          <div className="space-y-3">
            {activePlan.orders.length > 0 ? (
              activePlan.orders.map((order) => (
                <div
                  key={order.id}
                  className="grid gap-3 rounded-xl border border-zinc-800/60 bg-zinc-950/60 p-4 md:grid-cols-[1fr_auto]"
                >
                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="font-heading font-semibold text-zinc-100">{order.asset}</span>
                      <StatusPill>{order.venue}</StatusPill>
                      <StatusPill tone={order.status === "anchored" ? "good" : order.status === "signed" ? "warn" : "default"}>
                        {order.status}
                      </StatusPill>
                    </div>
                    <p className="text-sm leading-6 text-zinc-500">{order.reason}</p>
                  </div>
                  <div className="text-left md:text-right">
                    <p className="text-sm font-semibold text-zinc-100">{order.orderType}</p>
                    <p className="text-sm text-zinc-500">
                      {order.quantityPct}% {order.triggerPrice ? `at ${formatUsd(order.triggerPrice)}` : "target"}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <EmptyState title="No protection orders yet" body="Orders are prepared only from live market data and a signed wallet intent." />
            )}
          </div>
        </Panel>
      </div>

      <aside className="space-y-6">
        <WalletPanel
          wallet={wallet}
          network={network}
          isOnValueChain={isOnValueChain}
          onConnect={() => (wallet ? switchToValueChain() : connectWallet())}
        />
        <ActivationPanel
          activation={activation}
          activePlan={activePlan}
          registryAddress={registryAddress}
          network={network}
          isAnchoring={isAnchoring}
          onAnchor={anchorProofOnChain}
        />
        <Panel>
          <div className="mb-5 flex items-center gap-3">
            <Gauge className="h-5 w-5 text-zinc-400" />
            <h2 className="font-heading text-xl font-semibold text-zinc-100">Model Notes</h2>
          </div>
          <div className="space-y-3">
            {risk.notes.map((note) => (
              <p key={note} className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-sm leading-6 text-zinc-500">
                {note}
              </p>
            ))}
          </div>
        </Panel>
      </aside>
    </div>
  )

  const renderSignalsView = () => (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <Panel>
        <div className="mb-5 flex items-center gap-3">
          <Layers className="h-5 w-5 text-zinc-400" />
          <h2 className="font-heading text-xl font-semibold text-zinc-100">SoSoValue Indexes</h2>
        </div>
        <div className="space-y-3">
          {signals.indices.length > 0 ? (
            signals.indices.map((index) => (
              <div key={index.ticker} className="rounded-xl border border-zinc-800/60 bg-zinc-950/60 p-4">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-heading font-semibold text-zinc-100">{index.name}</p>
                    <p className="mt-1 text-xs uppercase tracking-wide text-zinc-600">{index.ticker}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-zinc-100">{formatUsd(index.price)}</p>
                    <p className={cn("text-sm", index.change24h < 0 ? "text-red-300" : "text-emerald-300")}>
                      {formatPct(index.change24h)}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs text-zinc-500">
                  <span>7d {formatPct(index.roi7d)}</span>
                  <span>1m {formatPct(index.roi1m)}</span>
                  <span>YTD {formatPct(index.ytd)}</span>
                </div>
                {index.constituents.length > 0 ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {index.constituents.slice(0, 4).map((item) => (
                      <StatusPill key={`${index.ticker}-${item.symbol}`}>
                        {item.symbol} {Math.round(item.weight * 100)}%
                      </StatusPill>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          ) : (
            <EmptyState title="SSI data unavailable" body="SoSoValue Index status will move to live when index snapshots and constituents return." />
          )}
        </div>
      </Panel>

      <Panel>
        <div className="mb-5 flex items-center gap-3">
          <Radio className="h-5 w-5 text-zinc-400" />
          <h2 className="font-heading text-xl font-semibold text-zinc-100">SoDEX Perps Hedge Markets</h2>
        </div>
        <div className="space-y-3">
          {signals.perps.length > 0 ? (
            signals.perps.map((market) => (
              <div key={market.symbol} className="rounded-xl border border-zinc-800/60 bg-zinc-950/60 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-heading font-semibold text-zinc-100">{market.symbol}</p>
                    <p className="mt-1 text-sm text-zinc-500">Mark {formatUsd(market.markPrice)}</p>
                  </div>
                  <div className="text-right">
                    <p className={cn("font-semibold", market.change24h < 0 ? "text-red-300" : "text-emerald-300")}>
                      {formatPct(market.change24h)}
                    </p>
                    <p className="text-sm text-zinc-500">Funding {formatPct(market.fundingRatePct)}</p>
                  </div>
                </div>
                <div className="mt-3 text-xs text-zinc-500">Open interest {formatUsd(market.openInterestUsd)}</div>
              </div>
            ))
          ) : (
            <EmptyState title="Perps data unavailable" body="Hedges are hidden until matching SoDEX perps markets are live." />
          )}
        </div>
      </Panel>

      <Panel>
        <div className="mb-5 flex items-center gap-3">
          <BarChart3 className="h-5 w-5 text-zinc-400" />
          <h2 className="font-heading text-xl font-semibold text-zinc-100">Market Signals</h2>
        </div>
        <div className="space-y-3 text-sm">
          <InfoRow label="Condition" value={signals.condition} />
          <InfoRow label="Sentiment" value={signals.sentiment} />
          <InfoRow label="ETF flow" value={formatUsd(signals.etfNetFlowUsd)} />
          <InfoRow label="SSI drawdown" value={formatPct(-signals.ssiDrawdownPct)} />
          <InfoRow label="Macro watch" value={signals.macroRiskLevel} />
          <InfoRow label="Hedge coverage" value={`${signals.hedgeCoveragePct}%`} />
        </div>
        <div className="mt-5 space-y-3">
          {signals.hotNews.length > 0 ? (
            signals.hotNews.slice(0, 3).map((item) => (
              <p key={item} className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-sm leading-6 text-zinc-500">
                {item}
              </p>
            ))
          ) : (
            <p className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-sm text-zinc-500">
              No live SoSoValue headline returned for this refresh.
            </p>
          )}
        </div>
      </Panel>

      <Panel>
        <div className="mb-5 flex items-center gap-3">
          <Database className="h-5 w-5 text-zinc-400" />
          <h2 className="font-heading text-xl font-semibold text-zinc-100">Source Health</h2>
        </div>
        <div className="space-y-3">
          <SourceHealthRow label="SoDEX spot" status={signals.sources.sodex} detail={`${marketAssets.length} selected markets`} />
          <SourceHealthRow label="SoDEX perps" status={signals.sources.sodexPerps} detail={`${signals.perps.length} hedge markets`} />
          <SourceHealthRow label="SoSoValue" status={signals.sources.sosovalue} detail={`${signals.hotNews.length} hot-news signals`} />
          <SourceHealthRow label="SoSoValue Indexes" status={signals.sources.sosovalueIndexes} detail={`${signals.indices.length} index snapshots`} />
          <SourceHealthRow label="SoSoValue Macro" status={signals.sources.sosovalueMacro} detail={`${signals.macroEvents.length} upcoming event groups`} />
        </div>
        {signals.sourceMessages?.length ? (
          <div className="mt-5 space-y-2">
            {signals.sourceMessages.slice(0, 3).map((message) => (
              <p key={message} className="text-sm leading-6 text-zinc-500">
                {message}
              </p>
            ))}
          </div>
        ) : null}
      </Panel>
    </div>
  )

  const renderMacroView = () => {
    const macroContribution = risk.contributions.find((contribution) => contribution.id === "macro-calendar")
    const macroSourceMessage = signals.sourceMessages?.find((message) => message.includes("SoSoValue Macro"))

    return (
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_0.9fr]">
        <Panel>
          <div className="mb-5 flex items-center gap-3">
            <CalendarClock className="h-5 w-5 text-zinc-400" />
            <h2 className="font-heading text-xl font-semibold text-zinc-100">Macro Event Watch</h2>
          </div>
          <div className="space-y-3">
            {signals.sources.sosovalueMacro !== "live" ? (
              <EmptyState title="Macro source unavailable" body={macroSourceMessage ?? "SoSoValue Macro did not return live event data for this refresh."} />
            ) : signals.macroEvents.length > 0 ? (
              signals.macroEvents.map((event) => (
                <div key={`${event.date}-${event.events.join("-")}`} className="rounded-xl border border-zinc-800/60 bg-zinc-950/60 p-4">
                  <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-heading font-semibold text-zinc-100">{formatMacroDate(event.date)}</p>
                      <p className="mt-1 text-sm text-zinc-500">{formatDaysAway(event.daysAway)}</p>
                    </div>
                    <StatusPill tone={event.importance === "high" ? "bad" : event.importance === "medium" ? "warn" : "default"}>
                      {event.importance}
                    </StatusPill>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {event.events.slice(0, 4).map((name) => (
                      <StatusPill key={`${event.date}-${name}`}>{name}</StatusPill>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <EmptyState title="No macro events returned" body="The macro watch becomes live when SoSoValue returns dated event groups for the next risk window." />
            )}
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel>
            <div className="mb-5 flex items-center gap-3">
              <Gauge className="h-5 w-5 text-zinc-400" />
              <h2 className="font-heading text-xl font-semibold text-zinc-100">Macro Bias</h2>
            </div>
            <div className="space-y-3 text-sm">
              <InfoRow label="Risk level" value={signals.macroRiskLevel} />
              <InfoRow label="Source" value={signals.sources.sosovalueMacro} />
              <InfoRow label="Next event" value={signals.macroEvents[0] ? formatDaysAway(signals.macroEvents[0].daysAway) : "n/a"} />
              <InfoRow label="Risk points" value={macroContribution ? `${macroContribution.points > 0 ? "+" : ""}${macroContribution.points.toFixed(1)}` : "n/a"} />
            </div>
          </Panel>

          {macroContribution ? (
            <RiskWeightRow contribution={macroContribution} />
          ) : (
            <EmptyState title="Macro weight unavailable" body="Risk contribution appears after live SoDEX and SoSoValue sources return." />
          )}
        </div>
      </div>
    )
  }

  const renderValidationView = () => (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_0.9fr]">
      <Panel>
        <div className="mb-5 flex items-center gap-3">
          <Scale className="h-5 w-5 text-zinc-400" />
          <h2 className="font-heading text-xl font-semibold text-zinc-100">Risk Weight Breakdown</h2>
        </div>
        <div className="space-y-4">
          {risk.contributions.length > 0 ? (
            risk.contributions.map((contribution) => <RiskWeightRow key={contribution.id} contribution={contribution} />)
          ) : (
            <EmptyState title="Risk weights unavailable" body="Weights appear after live SoDEX markets return." />
          )}
        </div>
      </Panel>

      <Panel>
        <div className="mb-5 flex items-center gap-3">
          <ListChecks className="h-5 w-5 text-zinc-400" />
          <h2 className="font-heading text-xl font-semibold text-zinc-100">Guardrails</h2>
        </div>
        <div className="space-y-3">
          {risk.guardrails.map((item) => (
            <div key={item} className="flex gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-sm leading-6 text-zinc-500">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </Panel>

      <Panel className="lg:col-span-2">
        <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Activity className="h-5 w-5 text-zinc-400" />
            <h2 className="font-heading text-xl font-semibold text-zinc-100">Stress Scenarios</h2>
          </div>
          <StatusPill tone={risk.confidence === "High" ? "good" : risk.confidence === "Unavailable" ? "bad" : "warn"}>
            {risk.confidence} confidence
          </StatusPill>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {risk.stressScenarios.length > 0 ? (
            risk.stressScenarios.map((scenario) => <StressScenarioCard key={scenario.id} scenario={scenario} />)
          ) : (
            <EmptyState title="Stress lab waiting" body="Scenario estimates appear when live market sources are ready." />
          )}
        </div>
      </Panel>
    </div>
  )

  const renderRecordsView = () => (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_0.9fr]">
      <Panel>
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <History className="h-5 w-5 text-zinc-400" />
            <h2 className="font-heading text-xl font-semibold text-zinc-100">Protection Records</h2>
          </div>
          <button
            type="button"
            onClick={() => exportProtectionRecords(records)}
            disabled={records.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-800 px-3 py-2 text-sm font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            Export
          </button>
        </div>
        <div className="space-y-3">
          {records.length > 0 ? (
            records.map((record) => <ProtectionRecordCard key={record.planHash} record={record} network={VALUECHAIN_NETWORKS[record.environment]} />)
          ) : (
            <EmptyState title="No records yet" body="Signed intents and anchored proofs are recorded locally after wallet approval." />
          )}
        </div>
      </Panel>

      <div className="space-y-6">
        <ActivationPanel
          activation={activation}
          activePlan={activePlan}
          registryAddress={registryAddress}
          network={network}
          isAnchoring={isAnchoring}
          onAnchor={anchorProofOnChain}
        />
        <Panel>
          <div className="mb-5 flex items-center gap-3">
            <Radio className="h-5 w-5 text-zinc-400" />
            <h2 className="font-heading text-xl font-semibold text-zinc-100">SoDEX Account</h2>
          </div>
          <div className="space-y-3 text-sm">
            <InfoRow label="Spot state" value={account?.spot?.state ? "Loaded" : wallet ? "No spot state" : "Connect wallet"} />
            <InfoRow label="Spot orders" value={summarizeCollection(account?.spot?.openOrders ?? account?.openOrders)} />
            <InfoRow label="Perps state" value={account?.perps?.state ? "Loaded" : wallet ? "No perps state" : "Connect wallet"} />
            <InfoRow label="Perps orders" value={summarizeCollection(account?.perps?.openOrders)} />
            <InfoRow label="Open positions" value={summarizeCollection(account?.perps?.openPositions)} />
          </div>
          {accountError ? (
            <p className="mt-4 text-sm leading-6 text-amber-200">{accountError}</p>
          ) : account?.errors?.length ? (
            <p className="mt-4 text-sm leading-6 text-zinc-500">{account.errors[0]}</p>
          ) : null}
        </Panel>
      </div>
    </div>
  )

  return (
    <section className="px-4 pb-16 pt-24 sm:px-6 sm:pt-28">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="mb-5 inline-flex max-w-full items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/80 px-4 py-2 text-sm text-zinc-400">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span className="truncate">{sourceLabel} + SoDEX {network.label}</span>
            </div>
            <h1 className="font-display max-w-4xl text-3xl font-bold leading-[1.05] tracking-tight text-zinc-100 [overflow-wrap:anywhere] sm:text-5xl lg:text-6xl">
              Protect your portfolio before the market moves.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-zinc-500 sm:text-lg">
              Live intelligence, transparent risk weights, signed protection intents, and ValueChain proof.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row lg:items-center">
            <button
              type="button"
              onClick={() => setEnvironment(environment === "mainnet" ? "testnet" : "mainnet")}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-sm font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100"
            >
              <Database className="h-4 w-4" />
              {network.label}
            </button>
            <button
              type="button"
              onClick={loadMarket}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-sm font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100"
            >
              <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => (wallet ? switchToValueChain() : connectWallet())}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-100 px-4 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
            >
              <Wallet className="h-4 w-4" />
              {wallet ? shortAddress(wallet.address) : "Connect Wallet"}
            </button>
          </div>
        </div>

        {error ? (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm leading-6 text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <MetricCard icon={Activity} label="Portfolio Risk" value={hasLiveSoDexSpot ? `${risk.score}/100` : "n/a"} detail={risk.level} />
          <MetricCard
            icon={ShieldCheck}
            label="Health Score"
            value={hasLiveSoDexSpot ? `${risk.healthScore}/100` : "n/a"}
            detail={risk.confidence === "Unavailable" ? "Confidence unavailable" : `${risk.confidence} confidence`}
          />
          <MetricCard icon={Lock} label="Protected Funds" value={hasLiveSoDexSpot ? `${risk.protectedFundsPct}%` : "n/a"} detail={`${modeLabel(mode)} mode`} />
          <MetricCard icon={Radio} label="Hedge Coverage" value={`${signals.hedgeCoveragePct}%`} detail={formatUsd(signals.perpsLiquidityUsd)} />
          <MetricCard icon={CalendarClock} label="Macro Watch" value={signals.macroRiskLevel} detail={`${signals.macroEvents.length} event groups`} />
        </div>

        <div className="mt-6 flex flex-wrap gap-2 rounded-xl border border-zinc-800/70 bg-zinc-900/50 p-2">
          {DASHBOARD_VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              aria-pressed={view === item.id}
              className={cn(
                "inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 sm:flex-none",
                view === item.id ? "bg-zinc-100 text-zinc-950" : "text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-100",
              )}
            >
              <item.icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {view === "protect"
          ? renderProtectView()
          : view === "signals"
            ? renderSignalsView()
            : view === "macro"
              ? renderMacroView()
              : view === "validation"
                ? renderValidationView()
                : renderRecordsView()}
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
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="rounded-xl border border-zinc-800/60 bg-zinc-900/50 p-5"
    >
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-800">
        <Icon className="h-5 w-5 text-zinc-400" />
      </div>
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="font-display mt-1 text-2xl font-bold text-zinc-100 [overflow-wrap:anywhere] sm:text-3xl">{value}</p>
      <p className="mt-1 text-sm text-zinc-500">{detail}</p>
    </motion.div>
  )
}

function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-zinc-800/60 bg-zinc-900/50 p-5 md:p-6", className)}>{children}</div>
}

function WalletPanel({
  wallet,
  network,
  isOnValueChain,
  onConnect,
}: {
  wallet: WalletState | null
  network: (typeof VALUECHAIN_NETWORKS)["mainnet"]
  isOnValueChain: boolean
  onConnect: () => void
}) {
  return (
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
        onClick={onConnect}
        className="mt-5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800"
      >
        {wallet ? `Use ${network.chainName}` : "Connect Wallet"}
      </button>
    </Panel>
  )
}

function ActivationPanel({
  activation,
  activePlan,
  registryAddress,
  network,
  isAnchoring,
  onAnchor,
}: {
  activation: ActivationState | null
  activePlan: ProtectionPlan
  registryAddress: Address | undefined
  network: (typeof VALUECHAIN_NETWORKS)["mainnet"]
  isAnchoring: boolean
  onAnchor: () => void
}) {
  return (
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
        onClick={onAnchor}
        disabled={!activation || isAnchoring}
        className="mt-5 w-full rounded-xl bg-zinc-100 px-4 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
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
  )
}

function StatusPill({ children, tone = "default" }: { children: React.ReactNode; tone?: "default" | "good" | "warn" | "bad" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium",
        tone === "good"
          ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-200"
          : tone === "warn"
            ? "border-amber-400/20 bg-amber-400/10 text-amber-200"
            : tone === "bad"
              ? "border-red-400/20 bg-red-400/10 text-red-200"
              : "border-zinc-800 bg-zinc-900 text-zinc-400",
      )}
    >
      {children}
    </span>
  )
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-zinc-800/60 bg-zinc-950/70 p-5">
      <p className="font-heading font-semibold text-zinc-100">{title}</p>
      <p className="mt-2 text-sm leading-6 text-zinc-500">{body}</p>
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-4 border-b border-zinc-800/60 pb-3 last:border-b-0 last:pb-0">
      <span className="shrink-0 text-zinc-500">{label}</span>
      <span className="min-w-0 max-w-[14rem] truncate text-right font-medium text-zinc-200">{value}</span>
    </div>
  )
}

function SourceHealthRow({ label, status, detail }: { label: string; status: DataSourceStatus; detail: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/60 bg-zinc-950/60 p-3">
      <div className="min-w-0">
        <p className="font-medium text-zinc-100">{label}</p>
        <p className="mt-1 text-sm text-zinc-500">{detail}</p>
      </div>
      <StatusPill tone={status === "live" ? "good" : status === "error" ? "bad" : status === "unconfigured" ? "warn" : "default"}>
        {status}
      </StatusPill>
    </div>
  )
}

function RiskWeightRow({ contribution }: { contribution: RiskContribution }) {
  const positivePoints = Math.max(0, contribution.points)

  return (
    <div className="rounded-xl border border-zinc-800/60 bg-zinc-950/60 p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-heading font-semibold text-zinc-100">{contribution.label}</p>
          <p className="mt-1 text-sm leading-6 text-zinc-500">{contribution.detail}</p>
        </div>
        <div className={cn("shrink-0 text-right font-semibold", contribution.points < 0 ? "text-emerald-300" : "text-zinc-100")}>
          {contribution.points > 0 ? "+" : ""}
          {contribution.points.toFixed(1)}
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-zinc-900">
        <div className="h-full rounded-full bg-zinc-200" style={{ width: `${clamp(contribution.weightPct, 0, 100)}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span>{contribution.source}</span>
        <span>{positivePoints > 0 ? `${contribution.weightPct}% of positive risk` : "risk reducer"}</span>
      </div>
    </div>
  )
}

function StressScenarioCard({ scenario }: { scenario: StressScenario }) {
  return (
    <div className="rounded-xl border border-zinc-800/60 bg-zinc-950/60 p-4">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-heading font-semibold text-zinc-100">{scenario.name}</p>
          <p className="mt-1 text-sm leading-6 text-zinc-500">{scenario.shock}</p>
        </div>
        <StatusPill>{scenario.trigger}</StatusPill>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3">
          <p className="text-xs text-zinc-500">Unprotected</p>
          <p className="mt-1 text-lg font-semibold text-red-200">-{scenario.unprotectedDrawdownPct.toFixed(1)}%</p>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3">
          <p className="text-xs text-zinc-500">Protected</p>
          <p className="mt-1 text-lg font-semibold text-emerald-200">-{scenario.protectedDrawdownPct.toFixed(1)}%</p>
        </div>
      </div>
      <p className="mt-4 text-xs leading-5 text-zinc-500">{scenario.evidence}</p>
    </div>
  )
}

function ProtectionRecordCard({
  record,
  network,
}: {
  record: ProtectionRecord
  network: (typeof VALUECHAIN_NETWORKS)["mainnet"]
}) {
  return (
    <div className="rounded-xl border border-zinc-800/60 bg-zinc-950/60 p-4">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-heading font-semibold text-zinc-100">{modeLabel(record.mode)} protection</p>
          <p className="mt-1 text-sm text-zinc-500">{formatDate(record.signedAt)}</p>
        </div>
        <StatusPill tone={record.txHash ? "good" : "warn"}>{record.txHash ? "anchored" : "signed"}</StatusPill>
      </div>
      <div className="space-y-2 text-sm">
        <InfoRow label="Plan hash" value={compactHash(record.planHash)} />
        <InfoRow label="Risk score" value={`${record.riskScore}/100`} />
        <InfoRow label="Orders" value={`${record.orderCount}`} />
        <InfoRow label="Proof mode" value={record.proofMode ?? "Pending"} />
      </div>
      {record.txHash ? (
        <a
          href={`${network.blockExplorerUrls[0]}/tx/${record.txHash}`}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-flex items-center gap-2 text-sm text-zinc-400 transition-colors hover:text-zinc-100"
        >
          View proof <ExternalLink className="h-4 w-4" />
        </a>
      ) : null}
    </div>
  )
}

function deriveWalletAssets(assets: PortfolioAsset[], account: SoDexAccountState | null): PortfolioAsset[] {
  const exposureBySymbol = getSpotExposureBySymbol(account)
  if (exposureBySymbol.size === 0) return []

  const walletAssets = assets.flatMap((asset) => {
    const exposure = exposureBySymbol.get(normalizeExposureSymbol(asset.symbol)) ?? exposureBySymbol.get(normalizeExposureSymbol(asset.venueSymbol))
    if (!exposure || exposure.units <= 0 || asset.price <= 0) return []

    return [
      {
        ...asset,
        allocation: 0,
        source: `${asset.source} + SoDEX wallet`,
        walletUnits: exposure.units,
        walletValueUsd: exposure.units * asset.price,
      },
    ]
  })

  const totalWalletValue = walletAssets.reduce((sum, asset) => sum + (asset.walletValueUsd ?? 0), 0)
  if (totalWalletValue <= 0) return []

  return walletAssets.map((asset) => ({
    ...asset,
    allocation: Math.max(1, Math.round(((asset.walletValueUsd ?? 0) / totalWalletValue) * 100)),
  }))
}

function getSpotExposureBySymbol(account: SoDexAccountState | null) {
  const balances = extractArrayField(account?.spot?.state ?? account?.state, "B")
  const exposureBySymbol = new Map<string, { units: number }>()

  for (const item of balances) {
    if (!item || typeof item !== "object") continue
    const record = item as Record<string, unknown>
    const rawSymbol = record.a ?? record.asset ?? record.coin ?? record.symbol
    if (typeof rawSymbol !== "string") continue

    const symbol = normalizeExposureSymbol(rawSymbol)
    if (!symbol || symbol === "USDC" || symbol === "USD") continue

    const units = finiteNumber(record.t ?? record.total ?? record.balance ?? record.walletBalance ?? record.wb)
    if (units <= 0) continue

    const current = exposureBySymbol.get(symbol)?.units ?? 0
    exposureBySymbol.set(symbol, { units: current + units })
  }

  return exposureBySymbol
}

function extractArrayField(source: unknown, key: string): unknown[] {
  if (!source || typeof source !== "object") return []
  const value = (source as Record<string, unknown>)[key]
  return Array.isArray(value) ? value : []
}

function normalizeExposureSymbol(value: string) {
  const base = (value.split("_")[0] ?? value).replace(/^v/i, "")
  return base.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()
}

function finiteNumber(value: unknown) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : 0
}

function modeLabel(mode: ProtectionModeId) {
  return PROTECTION_MODES.find((item) => item.id === mode)?.shortName ?? "Balanced"
}

function getSourceLabel(signals: MarketSignals) {
  const liveCount = [
    signals.sources.sodex === "live",
    signals.sources.sodexPerps === "live",
    signals.sources.sosovalue === "live",
    signals.sources.sosovalueIndexes === "live",
    signals.sources.sosovalueMacro === "live",
  ].filter(Boolean).length

  if (liveCount === 5) return "All sources live"
  if (signals.sources.sodex === "live") return "Partial live intelligence"
  return "Market data unavailable"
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

  const trimmed = address?.trim()
  return trimmed && isAddress(trimmed) ? trimmed : undefined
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

async function signAccountAccessMessage(provider: EthereumProvider | undefined, address: string, message: string) {
  if (!provider) throw new Error("Wallet provider unavailable.")

  return (await provider.request({
    method: "personal_sign",
    params: [textToHex(message), address],
  })) as Hex
}

async function sha256Hex(value: string): Promise<`0x${string}`> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
  const hash = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")

  return `0x${hash}`
}

async function readApiError(response: Response, fallback: string) {
  try {
    const payload = (await response.json()) as { error?: unknown }
    return typeof payload.error === "string" && payload.error.trim().length > 0 ? payload.error : fallback
  } catch {
    return fallback
  }
}

function summarizeCollection(value: unknown) {
  if (Array.isArray(value)) return `${value.length}`
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>
    for (const key of ["orders", "positions", "balances", "list", "data"]) {
      if (Array.isArray(record[key])) return `${record[key].length}`
    }
  }

  return "0"
}

function exportProtectionRecords(records: ProtectionRecord[]) {
  if (typeof window === "undefined" || records.length === 0) return

  const payload = {
    exportedAt: new Date().toISOString(),
    source: "ShieldX local proof records",
    records,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
  const url = window.URL.createObjectURL(blob)
  const anchor = window.document.createElement("a")
  anchor.href = url
  anchor.download = `shieldx-protection-records-${new Date().toISOString().slice(0, 10)}.json`
  window.document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.URL.revokeObjectURL(url)
}

function isProviderError(error: unknown): error is { code: number } {
  return typeof error === "object" && error !== null && "code" in error && typeof (error as { code: unknown }).code === "number"
}

function formatMacroDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(date)
}

function formatDaysAway(daysAway: number) {
  if (daysAway === 0) return "Today"
  if (daysAway === 1) return "Tomorrow"
  return `In ${daysAway} days`
}

function readProtectionRecords(): ProtectionRecord[] {
  if (typeof window === "undefined") return []

  try {
    const raw = window.localStorage.getItem(RECORDS_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter(isProtectionRecord).slice(0, 8) : []
  } catch {
    return []
  }
}

function writeProtectionRecords(records: ProtectionRecord[]) {
  if (typeof window === "undefined") return
  window.localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records))
}

function isProtectionRecord(value: unknown): value is ProtectionRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    "planHash" in value &&
    typeof (value as { planHash?: unknown }).planHash === "string" &&
    "signedAt" in value &&
    typeof (value as { signedAt?: unknown }).signedAt === "string"
  )
}

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(date)
}
