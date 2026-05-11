export type ProtectionModeId = "light" | "balanced" | "maximum"
export type RiskLevel = "Low" | "Medium" | "High"
export type DataSourceStatus = "live" | "fallback" | "unconfigured" | "error"

export interface PortfolioAsset {
  symbol: string
  name: string
  venueSymbol: string
  allocation: number
  price: number
  change24h: number
  volatility24h: number
  liquidityUsd: number
  sector: string
  source: string
}

export interface MarketSignals {
  condition: "Constructive" | "Mixed" | "Volatile"
  sodexLiquidityUsd: number
  sodexVolatility: number
  etfNetFlowUsd: number | null
  sentiment: "Positive" | "Neutral" | "Risk-off"
  hotNews: string[]
  sources: {
    sodex: DataSourceStatus
    sosovalue: DataSourceStatus
  }
  message?: string
}

export interface RiskSummary {
  score: number
  healthScore: number
  level: RiskLevel
  activeHedges: number
  protectedFundsPct: number
  notes: string[]
}

export interface ProtectionMode {
  id: ProtectionModeId
  name: string
  shortName: string
  description: string
  stopLossPct: number
  trailingStopPct: number
  hedgePct: number
  stablecoinTargetPct: number
}

export interface ProtectionOrder {
  id: string
  asset: string
  symbol: string
  side: "SELL" | "SHORT" | "TRANSFER"
  venue: "SoDEX Spot" | "SoDEX Perps" | "ValueChain"
  orderType: "STOP_MARKET" | "TRAILING_STOP" | "PERP_HEDGE" | "STABLE_ROTATION"
  quantityPct: number
  triggerPrice?: number
  status: "prepared" | "signed" | "anchored"
  reason: string
}

export interface ProtectionPlan {
  id: string
  mode: ProtectionModeId
  createdAt: string
  risk: RiskSummary
  orders: ProtectionOrder[]
  stablecoinTargetPct: number
  hedgeCount: number
  stopLossCount: number
}

export const PROTECTION_MODES: ProtectionMode[] = [
  {
    id: "light",
    name: "Light Protection",
    shortName: "Light",
    description: "Loose stops and light hedges for bullish traders.",
    stopLossPct: 12,
    trailingStopPct: 9,
    hedgePct: 15,
    stablecoinTargetPct: 10,
  },
  {
    id: "balanced",
    name: "Balanced Protection",
    shortName: "Balanced",
    description: "Moderate stops, hedges, and stablecoin rotation.",
    stopLossPct: 8,
    trailingStopPct: 6,
    hedgePct: 35,
    stablecoinTargetPct: 24,
  },
  {
    id: "maximum",
    name: "Maximum Protection",
    shortName: "Maximum",
    description: "Aggressive downside coverage for volatile markets.",
    stopLossPct: 5,
    trailingStopPct: 4,
    hedgePct: 60,
    stablecoinTargetPct: 42,
  },
]

export const FALLBACK_ASSETS: PortfolioAsset[] = [
  {
    symbol: "BTC",
    name: "Bitcoin",
    venueSymbol: "vBTC_vUSDC",
    allocation: 40,
    price: 79997,
    change24h: 0.22,
    volatility24h: 2.8,
    liquidityUsd: 1_850_000,
    sector: "Store of value",
    source: "Fallback model",
  },
  {
    symbol: "ETH",
    name: "Ethereum",
    venueSymbol: "vETH_vUSDC",
    allocation: 30,
    price: 2290.4,
    change24h: 0.08,
    volatility24h: 3.4,
    liquidityUsd: 1_220_000,
    sector: "Smart contracts",
    source: "Fallback model",
  },
  {
    symbol: "SOL",
    name: "Solana",
    venueSymbol: "vSOL_vUSDC",
    allocation: 20,
    price: 89.5,
    change24h: 1.47,
    volatility24h: 5.6,
    liquidityUsd: 720_000,
    sector: "High beta L1",
    source: "Fallback model",
  },
  {
    symbol: "MEME.ssi",
    name: "Meme Index",
    venueSymbol: "vMEMEssi_vUSDC",
    allocation: 10,
    price: 0.2213,
    change24h: -1.07,
    volatility24h: 8.9,
    liquidityUsd: 65_000,
    sector: "Speculative index",
    source: "Fallback model",
  },
]

export const FALLBACK_SIGNALS: MarketSignals = {
  condition: "Mixed",
  sodexLiquidityUsd: 3_855_000,
  sodexVolatility: 4.2,
  etfNetFlowUsd: null,
  sentiment: "Neutral",
  hotNews: ["SoSoValue API key not configured. Showing production-safe fallback intelligence."],
  sources: {
    sodex: "fallback",
    sosovalue: "unconfigured",
  },
}

export function getProtectionMode(mode: ProtectionModeId) {
  return PROTECTION_MODES.find((item) => item.id === mode) ?? PROTECTION_MODES[1]
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function calculateRiskSummary(assets: PortfolioAsset[], signals: MarketSignals, modeId: ProtectionModeId = "balanced"): RiskSummary {
  const mode = getProtectionMode(modeId)
  const weightedAssetRisk = assets.reduce((total, asset) => {
    const drawdown = Math.max(0, -asset.change24h)
    const sectorPenalty = /meme|speculative|high beta|alt/i.test(asset.sector) ? 8 : 2
    const liquidityPenalty = asset.liquidityUsd > 0 && asset.liquidityUsd < 100_000 ? 6 : 0
    const assetRisk = drawdown * 2.4 + asset.volatility24h * 1.15 + sectorPenalty + liquidityPenalty

    return total + assetRisk * (asset.allocation / 100)
  }, 0)

  const etfPenalty =
    signals.etfNetFlowUsd === null
      ? 4
      : signals.etfNetFlowUsd < 0
        ? clamp(Math.abs(signals.etfNetFlowUsd) / 25_000_000, 2, 16)
        : -clamp(signals.etfNetFlowUsd / 75_000_000, 1, 8)

  const conditionPenalty = signals.condition === "Volatile" ? 16 : signals.condition === "Mixed" ? 8 : -3
  const sentimentPenalty = signals.sentiment === "Risk-off" ? 10 : signals.sentiment === "Positive" ? -4 : 2
  const marketVolatilityPenalty = clamp(signals.sodexVolatility * 1.35, 0, 18)

  const score = clamp(
    Math.round(24 + weightedAssetRisk + etfPenalty + conditionPenalty + sentimentPenalty + marketVolatilityPenalty),
    10,
    94,
  )

  const level: RiskLevel = score >= 70 ? "High" : score >= 45 ? "Medium" : "Low"
  const activeHedges = level === "High" ? 3 : level === "Medium" ? 2 : 1
  const protectedFundsPct = clamp(Math.round(mode.stablecoinTargetPct + mode.hedgePct * 0.55 + score * 0.28), 22, 86)

  const notes = [
    `${level} portfolio risk based on SoDEX market movement and SoSoValue intelligence.`,
    `${mode.name} targets ${mode.stablecoinTargetPct}% stablecoin rotation with ${mode.hedgePct}% hedge intensity.`,
  ]

  if (signals.etfNetFlowUsd !== null) {
    notes.push(
      signals.etfNetFlowUsd < 0
        ? "BTC ETF flow is negative, so downside protection is tightened."
        : "BTC ETF flow is positive, so protection keeps more upside open.",
    )
  }

  return {
    score,
    healthScore: 100 - score,
    level,
    activeHedges,
    protectedFundsPct,
    notes,
  }
}

export function buildProtectionPlan(
  modeId: ProtectionModeId,
  assets: PortfolioAsset[] = FALLBACK_ASSETS,
  signals: MarketSignals = FALLBACK_SIGNALS,
): ProtectionPlan {
  const mode = getProtectionMode(modeId)
  const risk = calculateRiskSummary(assets, signals, modeId)
  const volatileAssets = assets
    .filter((asset) => !/USDC|USD/i.test(asset.symbol))
    .sort((a, b) => b.volatility24h + Math.max(0, -b.change24h) - (a.volatility24h + Math.max(0, -a.change24h)))

  const stopOrders = volatileAssets.slice(0, 4).map<ProtectionOrder>((asset, index) => ({
    id: `stop-${asset.symbol.toLowerCase().replace(/[^a-z0-9]/g, "")}-${index + 1}`,
    asset: asset.name,
    symbol: asset.venueSymbol,
    side: "SELL",
    venue: "SoDEX Spot",
    orderType: index === 0 && mode.id !== "light" ? "TRAILING_STOP" : "STOP_MARKET",
    quantityPct: clamp(Math.round(asset.allocation * (mode.stablecoinTargetPct / 100 + 0.18)), 4, 38),
    triggerPrice: roundPrice(asset.price * (1 - mode.stopLossPct / 100)),
    status: "prepared",
    reason: `${mode.stopLossPct}% downside trigger from live/reference price.`,
  }))

  const hedgeOrders = volatileAssets.slice(0, risk.activeHedges).map<ProtectionOrder>((asset, index) => ({
    id: `hedge-${asset.symbol.toLowerCase().replace(/[^a-z0-9]/g, "")}-${index + 1}`,
    asset: asset.name,
    symbol: asset.venueSymbol.replace("_vUSDC", "-PERP"),
    side: "SHORT",
    venue: "SoDEX Perps",
    orderType: "PERP_HEDGE",
    quantityPct: clamp(Math.round(asset.allocation * (mode.hedgePct / 100)), 3, 45),
    status: "prepared",
    reason: `${mode.hedgePct}% hedge intensity offsets fast drawdowns.`,
  }))

  const rotationOrder: ProtectionOrder = {
    id: "stable-rotation-usdc",
    asset: "USDC Safety Buffer",
    symbol: "vUSDC",
    side: "TRANSFER",
    venue: "ValueChain",
    orderType: "STABLE_ROTATION",
    quantityPct: mode.stablecoinTargetPct,
    status: "prepared",
    reason: "Moves protected capital into stable exposure after risk triggers.",
  }

  return {
    id: `shieldx-${mode.id}-${Date.now()}`,
    mode: mode.id,
    createdAt: new Date().toISOString(),
    risk,
    orders: [...stopOrders, ...hedgeOrders, rotationOrder],
    stablecoinTargetPct: mode.stablecoinTargetPct,
    hedgeCount: hedgeOrders.length,
    stopLossCount: stopOrders.length,
  }
}

export function formatUsd(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "n/a"

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: Math.abs(value) >= 1_000_000 ? "compact" : "standard",
    maximumFractionDigits: Math.abs(value) >= 1_000 ? 1 : 4,
  }).format(value)
}

export function formatPct(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "n/a"
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`
}

function roundPrice(value: number) {
  if (value >= 1000) return Math.round(value * 10) / 10
  if (value >= 1) return Math.round(value * 100) / 100
  return Math.round(value * 10000) / 10000
}
