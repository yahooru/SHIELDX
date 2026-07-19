export type ProtectionModeId = "light" | "balanced" | "maximum"
export type RiskLevel = "Low" | "Medium" | "High" | "Unavailable"
export type RiskConfidence = "High" | "Medium" | "Low" | "Unavailable"
export type DataSourceStatus = "live" | "unconfigured" | "unavailable" | "error"

export interface IndexConstituent {
  symbol: string
  weight: number
}

export interface IndexSignal {
  ticker: string
  name: string
  venueSymbol?: string
  price: number
  change24h: number
  roi7d: number | null
  roi1m: number | null
  roi3m: number | null
  roi1y: number | null
  ytd: number | null
  constituents: IndexConstituent[]
  source: string
}

export interface PerpsSignal {
  symbol: string
  baseSymbol: string
  markPrice: number
  indexPrice: number
  change24h: number
  fundingRatePct: number
  openInterestUsd: number
}

export interface MacroEventSignal {
  date: string
  events: string[]
  daysAway: number
  importance: "high" | "medium" | "low"
}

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
  indexTicker?: string
  roi7d?: number | null
  roi1m?: number | null
  constituents?: IndexConstituent[]
  walletUnits?: number
  walletValueUsd?: number
}

export interface MarketSignals {
  condition: "Constructive" | "Mixed" | "Volatile"
  sodexLiquidityUsd: number
  sodexVolatility: number
  perpsLiquidityUsd: number
  hedgeCoveragePct: number
  ssiDrawdownPct: number
  etfNetFlowUsd: number | null
  sentiment: "Positive" | "Neutral" | "Risk-off"
  hotNews: string[]
  macroEvents: MacroEventSignal[]
  macroRiskLevel: "Elevated" | "Watch" | "Calm" | "Unavailable"
  indices: IndexSignal[]
  perps: PerpsSignal[]
  sources: {
    sodex: DataSourceStatus
    sodexPerps: DataSourceStatus
    sosovalue: DataSourceStatus
    sosovalueIndexes: DataSourceStatus
    sosovalueMacro: DataSourceStatus
  }
  message?: string
  sourceMessages?: string[]
}

export interface RiskContribution {
  id: string
  label: string
  points: number
  weightPct: number
  source: string
  detail: string
}

export interface StressScenario {
  id: string
  name: string
  shock: string
  unprotectedDrawdownPct: number
  protectedDrawdownPct: number
  trigger: string
  evidence: string
}

export interface RiskSummary {
  score: number
  healthScore: number
  level: RiskLevel
  confidence: RiskConfidence
  activeHedges: number
  protectedFundsPct: number
  notes: string[]
  contributions: RiskContribution[]
  stressScenarios: StressScenario[]
  guardrails: string[]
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

export const EMPTY_MARKET_SIGNALS: MarketSignals = {
  condition: "Mixed",
  sodexLiquidityUsd: 0,
  sodexVolatility: 0,
  perpsLiquidityUsd: 0,
  hedgeCoveragePct: 0,
  ssiDrawdownPct: 0,
  etfNetFlowUsd: null,
  sentiment: "Neutral",
  hotNews: [],
  macroEvents: [],
  macroRiskLevel: "Unavailable",
  indices: [],
  perps: [],
  sources: {
    sodex: "unavailable",
    sodexPerps: "unavailable",
    sosovalue: "unconfigured",
    sosovalueIndexes: "unconfigured",
    sosovalueMacro: "unconfigured",
  },
  message: "Live market data is not available yet.",
  sourceMessages: ["Live SoDEX market data is required before ShieldX can prepare a protection plan."],
}

const UNAVAILABLE_GUARDRAILS = [
  "No stale-market activation: protection stays disabled until live SoDEX spot, SoSoValue, and SSI Index data are available.",
  "SoSoValue downtime is shown as a source status instead of being replaced with hidden fallback values.",
  "On-chain proof is separated from custody; the wallet signs intent before any proof transaction.",
]

export function getProtectionMode(mode: ProtectionModeId) {
  return PROTECTION_MODES.find((item) => item.id === mode) ?? PROTECTION_MODES[1]
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function calculateRiskSummary(assets: PortfolioAsset[], signals: MarketSignals, modeId: ProtectionModeId = "balanced"): RiskSummary {
  const mode = getProtectionMode(modeId)

  if (assets.length === 0 || signals.sources.sodex !== "live") {
    return {
      score: 0,
      healthScore: 0,
      level: "Unavailable",
      confidence: "Unavailable",
      activeHedges: 0,
      protectedFundsPct: 0,
      notes: ["Live SoDEX market data is required before ShieldX can prepare a protection plan."],
      contributions: [],
      stressScenarios: [],
      guardrails: UNAVAILABLE_GUARDRAILS,
    }
  }

  const assetMovementPoints = assets.reduce((total, asset) => {
    const drawdown = Math.max(0, -asset.change24h)
    const volatility = clamp(asset.volatility24h, 0, 35)
    return total + (drawdown * 2.2 + volatility * 0.85) * (asset.allocation / 100)
  }, 0)

  const liquidityPoints = assets.reduce((total, asset) => {
    const lowLiquidityPenalty = asset.liquidityUsd > 0 && asset.liquidityUsd < 50_000 ? 5 : asset.liquidityUsd < 150_000 ? 2.5 : 0
    return total + lowLiquidityPenalty * (asset.allocation / 100)
  }, 0)

  const sectorPoints = assets.reduce((total, asset) => {
    const penalty = /meme|speculative|high beta|alt|index/i.test(asset.sector) ? 5 : 1.5
    return total + penalty * (asset.allocation / 100)
  }, 0)

  const etfPoints =
    signals.etfNetFlowUsd === null
      ? 4
      : signals.etfNetFlowUsd < 0
        ? clamp(Math.abs(signals.etfNetFlowUsd) / 25_000_000, 2, 18)
        : -clamp(signals.etfNetFlowUsd / 75_000_000, 1, 8)

  const conditionPoints = signals.condition === "Volatile" ? 14 : signals.condition === "Mixed" ? 7 : -3
  const sentimentPoints = signals.sentiment === "Risk-off" ? 9 : signals.sentiment === "Positive" ? -4 : 2
  const marketVolatilityPoints = clamp(signals.sodexVolatility * 1.25, 0, 18)
  const indexStressPoints = clamp(signals.ssiDrawdownPct * 1.4, 0, 16)
  const hedgeGapPoints = signals.sources.sodexPerps !== "live" ? 8 : signals.hedgeCoveragePct < 50 ? 6 : signals.hedgeCoveragePct < 80 ? 3 : -3
  const macroPoints = getMacroRiskPoints(signals)

  const rawContributions = [
    {
      id: "asset-movement",
      label: "Asset movement",
      points: Number(assetMovementPoints.toFixed(1)),
      source: "SoDEX spot + SoSoValue snapshots",
      detail: "Weighted 24h drawdown and intraday range across wallet-facing markets.",
    },
    {
      id: "liquidity",
      label: "Liquidity depth",
      points: Number(liquidityPoints.toFixed(1)),
      source: "SoDEX spot",
      detail: "Adds risk when selected markets have thin quote volume.",
    },
    {
      id: "sector",
      label: "Sector exposure",
      points: Number(sectorPoints.toFixed(1)),
      source: "SoSoValue Index constituents",
      detail: "Adds pressure for speculative, high-beta, or index-token exposure.",
    },
    {
      id: "market-volatility",
      label: "Market volatility",
      points: Number(marketVolatilityPoints.toFixed(1)),
      source: "SoDEX tickers",
      detail: "Average live volatility from selected tradable markets.",
    },
    {
      id: "ssi-stress",
      label: "SSI index stress",
      points: Number(indexStressPoints.toFixed(1)),
      source: "SoSoValue Indexes",
      detail: "Worst live SSI drawdown across the index signals ShieldX received.",
    },
    {
      id: "etf-flow",
      label: "ETF flow",
      points: Number(etfPoints.toFixed(1)),
      source: "SoSoValue ETF snapshot",
      detail: signals.etfNetFlowUsd === null ? "ETF flow unavailable for this refresh." : "BTC ETF net flow tightens or relaxes downside protection.",
    },
    {
      id: "sentiment",
      label: "News sentiment",
      points: Number(sentimentPoints.toFixed(1)),
      source: "SoSoValue hot news",
      detail: "Hot-news language is classified into positive, neutral, or risk-off pressure.",
    },
    {
      id: "hedge-coverage",
      label: "Hedge coverage",
      points: Number(hedgeGapPoints.toFixed(1)),
      source: "SoDEX perps",
      detail: "Reduces risk when live perps markets exist for the main spot exposures.",
    },
    {
      id: "macro-calendar",
      label: "Macro calendar",
      points: Number(macroPoints.toFixed(1)),
      source: "SoSoValue Macro",
      detail: getMacroRiskDetail(signals),
    },
    {
      id: "market-condition",
      label: "Market condition",
      points: Number(conditionPoints.toFixed(1)),
      source: "Combined live sources",
      detail: `Current condition is ${signals.condition.toLowerCase()}.`,
    },
  ]

  const positiveTotal = rawContributions.reduce((sum, item) => sum + Math.max(0, item.points), 0)
  const contributions = rawContributions.map((item) => ({
    ...item,
    weightPct: positiveTotal > 0 ? Math.round((Math.max(0, item.points) / positiveTotal) * 100) : 0,
  }))

  const score = clamp(
    Math.round(22 + contributions.reduce((sum, item) => sum + item.points, 0)),
    10,
    94,
  )

  const level: RiskLevel = score >= 70 ? "High" : score >= 45 ? "Medium" : "Low"
  const activeHedges = level === "High" ? 3 : level === "Medium" ? 2 : 1
  const protectedFundsPct = clamp(Math.round(mode.stablecoinTargetPct + mode.hedgePct * 0.55 + score * 0.28), 22, 86)
  const confidence = getRiskConfidence(signals)

  const notes = [
    `${level} portfolio risk with ${confidence.toLowerCase()} model confidence.`,
    `${mode.name} targets ${mode.stablecoinTargetPct}% stablecoin rotation with ${mode.hedgePct}% hedge intensity.`,
  ]

  if (signals.etfNetFlowUsd !== null) {
    notes.push(
      signals.etfNetFlowUsd < 0
        ? "BTC ETF flow is negative, so downside protection is tightened."
        : "BTC ETF flow is positive, so protection keeps more upside open.",
    )
  }

  if (signals.hedgeCoveragePct < 80) {
    notes.push("Some spot exposure has no matching live SoDEX perps hedge, so the plan leans more on stops and stable rotation.")
  }

  if (signals.macroRiskLevel !== "Unavailable") {
    notes.push(`${signals.macroRiskLevel} macro calendar risk from ${signals.macroEvents.length} upcoming SoSoValue event group${signals.macroEvents.length === 1 ? "" : "s"}.`)
  }

  return {
    score,
    healthScore: 100 - score,
    level,
    confidence,
    activeHedges,
    protectedFundsPct,
    notes,
    contributions,
    stressScenarios: buildStressScenarios(assets, signals, mode, score),
    guardrails: [
      "Activation is blocked unless SoDEX spot data is live and at least one protection order can be prepared.",
      "Hedge orders are only shown for assets with a matching live SoDEX perps market.",
      "SoSoValue and SSI source states are shown independently, so partial API downtime is visible.",
      "Macro-calendar risk is sourced from SoSoValue and raises risk only when dated events are returned.",
      "Proof anchoring stores the signed plan hash; it does not transfer custody or execute hidden trades.",
    ],
  }
}

export function buildProtectionPlan(
  modeId: ProtectionModeId,
  assets: PortfolioAsset[] = [],
  signals: MarketSignals = EMPTY_MARKET_SIGNALS,
): ProtectionPlan {
  const mode = getProtectionMode(modeId)
  const risk = calculateRiskSummary(assets, signals, modeId)

  if (!hasExecutableProtectionInputs(assets, signals)) {
    return {
      id: `shieldx-${mode.id}-${Date.now()}`,
      mode: mode.id,
      createdAt: new Date().toISOString(),
      risk,
      orders: [],
      stablecoinTargetPct: 0,
      hedgeCount: 0,
      stopLossCount: 0,
    }
  }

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
    reason: `${mode.stopLossPct}% downside trigger from live SoDEX spot price (${asset.source}).`,
  }))

  const perpsByBase = new Map(signals.perps.map((perp) => [perp.baseSymbol.toUpperCase(), perp]))
  const hedgeOrders = volatileAssets
    .flatMap((asset) => {
      const market = perpsByBase.get(toPerpsBaseSymbol(asset.symbol))
      return market ? [{ asset, market }] : []
    })
    .slice(0, risk.activeHedges)
    .map<ProtectionOrder>(({ asset, market }, index) => ({
      id: `hedge-${asset.symbol.toLowerCase().replace(/[^a-z0-9]/g, "")}-${index + 1}`,
      asset: asset.name,
      symbol: market.symbol,
      side: "SHORT",
      venue: "SoDEX Perps",
      orderType: "PERP_HEDGE",
      quantityPct: clamp(Math.round(asset.allocation * (mode.hedgePct / 100)), 3, 45),
      status: "prepared",
      reason: `${mode.hedgePct}% hedge intensity through live ${market.symbol} perps; funding ${formatPct(market.fundingRatePct)}.`,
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

function hasExecutableProtectionInputs(assets: PortfolioAsset[], signals: MarketSignals) {
  return assets.length > 0 && signals.sources.sodex === "live" && signals.sources.sosovalue === "live" && signals.sources.sosovalueIndexes === "live"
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

function getRiskConfidence(signals: MarketSignals): RiskConfidence {
  if (signals.sources.sodex !== "live") return "Unavailable"

  const liveOptionalSources = [
    signals.sources.sodexPerps === "live",
    signals.sources.sosovalue === "live",
    signals.sources.sosovalueIndexes === "live",
    signals.sources.sosovalueMacro === "live",
  ].filter(Boolean).length

  if (liveOptionalSources >= 4) return "High"
  if (liveOptionalSources >= 2) return "Medium"
  return "Low"
}

function getMacroRiskPoints(signals: MarketSignals) {
  if (signals.sources.sosovalueMacro !== "live") return 3
  if (signals.macroRiskLevel === "Elevated") return 9
  if (signals.macroRiskLevel === "Watch") return 5
  return -2
}

function getMacroRiskDetail(signals: MarketSignals) {
  if (signals.sources.sosovalueMacro !== "live") {
    return "Macro events are unavailable for this refresh, so ShieldX keeps a small uncertainty buffer."
  }

  const nextEvent = signals.macroEvents[0]
  if (!nextEvent) return "No near-term macro events were returned by SoSoValue."

  return `${nextEvent.importance} importance event group in ${nextEvent.daysAway} day${nextEvent.daysAway === 1 ? "" : "s"}: ${nextEvent.events.slice(0, 2).join(", ")}.`
}

function buildStressScenarios(
  assets: PortfolioAsset[],
  signals: MarketSignals,
  mode: ProtectionMode,
  riskScore: number,
): StressScenario[] {
  const averageDrawdown = assets.reduce((sum, asset) => sum + Math.max(0, -asset.change24h) * (asset.allocation / 100), 0)
  const worstAsset = assets.reduce<PortfolioAsset | null>((current, asset) => {
    if (!current) return asset
    return asset.volatility24h + Math.max(0, -asset.change24h) > current.volatility24h + Math.max(0, -current.change24h)
      ? asset
      : current
  }, null)

  const hedgeEffect = clamp((mode.hedgePct / 100) * (signals.hedgeCoveragePct / 100), 0.02, 0.55)
  const stableEffect = clamp(mode.stablecoinTargetPct / 160, 0.04, 0.28)
  const protectionEffect = clamp(hedgeEffect + stableEffect, 0.12, 0.72)

  const volatilityShock = clamp(signals.sodexVolatility * 0.75 + averageDrawdown * 0.8 + 4, 5, 32)
  const etfShock = clamp((signals.etfNetFlowUsd && signals.etfNetFlowUsd < 0 ? Math.abs(signals.etfNetFlowUsd) / 60_000_000 : 3) + 5, 5, 26)
  const indexShock = clamp(signals.ssiDrawdownPct * 1.15 + (worstAsset?.volatility24h ?? 6) * 0.35 + 3, 5, 30)
  const nextMacroEvent = signals.macroEvents[0]
  const macroShock = clamp(
    signals.macroRiskLevel === "Elevated" ? signals.sodexVolatility * 0.55 + 9 : signals.macroRiskLevel === "Watch" ? signals.sodexVolatility * 0.35 + 6 : 4,
    4,
    24,
  )

  return [
    {
      id: "volatility-break",
      name: "Spot volatility break",
      shock: `${worstAsset?.symbol ?? "Largest exposure"} follows the current SoDEX volatility band lower.`,
      unprotectedDrawdownPct: roundPct(volatilityShock),
      protectedDrawdownPct: roundPct(volatilityShock * (1 - protectionEffect)),
      trigger: `${mode.stopLossPct}% stop + ${mode.hedgePct}% hedge intensity`,
      evidence: "Uses current SoDEX 24h change, high/low range, and quote liquidity.",
    },
    {
      id: "etf-outflow",
      name: "ETF outflow pressure",
      shock: signals.etfNetFlowUsd === null ? "BTC ETF flow is unavailable, so ShieldX applies a conservative outflow prior." : "BTC ETF outflow continues into the next risk window.",
      unprotectedDrawdownPct: roundPct(etfShock),
      protectedDrawdownPct: roundPct(etfShock * (1 - protectionEffect * 0.85)),
      trigger: "Stable rotation before hedge escalation",
      evidence: "Uses the latest SoSoValue IBIT market snapshot when available.",
    },
    {
      id: "ssi-contagion",
      name: "SSI index contagion",
      shock: signals.indices.length > 0 ? "Worst live SSI index drawdown spills into matching spot exposure." : "SSI index data is unavailable; scenario stays conservative.",
      unprotectedDrawdownPct: roundPct(indexShock),
      protectedDrawdownPct: roundPct(indexShock * (1 - protectionEffect * 0.75)),
      trigger: "Index-aware stops and perps where available",
      evidence: "Uses SoSoValue Index snapshots, constituents, and SoDEX spot prices.",
    },
    {
      id: "macro-event",
      name: "Macro event gap",
      shock: nextMacroEvent
        ? `${nextMacroEvent.events.slice(0, 2).join(", ")} creates a volatility gap around ${nextMacroEvent.date}.`
        : "No near-term macro events are available, so the scenario uses a conservative uncertainty prior.",
      unprotectedDrawdownPct: roundPct(macroShock),
      protectedDrawdownPct: roundPct(macroShock * (1 - protectionEffect * 0.7)),
      trigger: "Macro-aware protection review",
      evidence: "Uses the SoSoValue macro calendar and current SoDEX volatility.",
    },
    {
      id: "false-positive",
      name: "False-positive guard",
      shock: "Market snaps back after a protection trigger.",
      unprotectedDrawdownPct: roundPct(clamp(riskScore / 9, 3, 12)),
      protectedDrawdownPct: roundPct(clamp(riskScore / 12, 2, 9)),
      trigger: `${mode.shortName} mode leaves ${100 - mode.stablecoinTargetPct}% outside the stable buffer`,
      evidence: "Mode selection controls how much upside ShieldX leaves open after a trigger.",
    },
  ]
}

function toPerpsBaseSymbol(symbol: string) {
  return symbol.replace(".ssi", "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase()
}

function roundPct(value: number) {
  return Math.round(value * 10) / 10
}

function roundPrice(value: number) {
  if (value >= 1000) return Math.round(value * 10) / 10
  if (value >= 1) return Math.round(value * 100) / 100
  return Math.round(value * 10000) / 10000
}
